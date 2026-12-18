/**
 * Tablero de trabajos: alta desde las marcas del mapa, validación, cancelación y
 * finalización (excavar / escalera / enterrar) con sus recursos.
 */
import { GameMap, Tile, TILE_INFO, Mark } from "../map";
import { Activity } from "../agents";
import type { Sim } from "../sim";
import type { SystemsState } from "./state";
import { FUNGUS_FOOD, FUNGUS_FOOD_FROZEN } from "./tuning";
import { climateOf } from "./clima";
import { MATERIAL_DEFS } from "../materials";
import { dateOf } from "../calendar";
import { JOB_BURY, JOB_FORAGE, JOB_HUNT, HUNT_RANGE, worksOnTile } from "./worktypes";
import { completeForage } from "./forage";
import { buryAt } from "./burial";

/** ¿Puede trabajarse la casilla `target` estando parado en `pos`? */
export function canWorkFrom(map: GameMap, pos: number, target: number, kind: number): boolean {
  const W = map.w;
  const plane = W * map.h;
  const d = target - pos;
  if (d === 0) return worksOnTile(kind); // la tumba se cava parado sobre el cadáver; cocinar y tallar, en el puesto
  if (kind === JOB_HUNT) {
    // Se caza a distancia: hasta HUNT_RANGE casillas en el mismo nivel.
    const plane2 = W * map.h;
    if (Math.floor(pos / plane2) !== Math.floor(target / plane2)) return false;
    const dx = Math.abs((pos % W) - (target % W));
    const dy = Math.abs(Math.floor(pos / W) - Math.floor(target / W));
    return dx <= HUNT_RANGE && dy <= HUNT_RANGE;
  }
  if (d === 1 || d === -1) return Math.floor(pos / W) === Math.floor(target / W);
  if (d === W || d === -W) return Math.floor(pos / plane) === Math.floor(target / plane);
  if (kind === Mark.Stair && (d === plane || d === -plane)) return map.tiles[pos] === Tile.Stair;
  return false;
}

/** Suelta el trabajo del colono (sin borrarlo del tablero). */
export function releaseJob(sim: Sim, st: SystemsState, a: number): void {
  const ag = sim.agents;
  const id = ag.job[a];
  if (id >= 0) {
    if (st.jobs.claim[id] === a) st.jobs.unclaim(id);
    ag.job[a] = -1;
  }
  ag.progress[a] = 0;
}

/** Cancela un trabajo: lo borra y deja al colono que lo tenía libre y sin camino. */
export function cancelJob(sim: Sim, st: SystemsState, id: number): void {
  const a = st.jobs.claim[id];
  if (a >= 0 && sim.agents.job[a] === id) {
    sim.agents.job[a] = -1;
    sim.agents.progress[a] = 0;
    st.extra.clearPath(a);
    if (sim.agents.activity[a] === Activity.Working || sim.agents.activity[a] === Activity.Walking)
      sim.agents.activity[a] = Activity.Idle;
  }
  st.jobs.remove(id);
}

/**
 * Barre una fracción del mapa buscando marcas nuevas (o inválidas). Cada tick.
 *
 * Casi todas las casillas no tienen marca: se leen de a 4 (una palabra de 32 bits sobre el mismo buffer) y
 * solo se miran una por una las palabras con alguna marca. Las fracciones empiezan en múltiplos de 4. En un
 * siglo con el mapa de 64×64×4 esto bajó el barrido del 27 % al ~7 % del tiempo de la simulación.
 */
export function scanMarks(sim: Sim, st: SystemsState, slices: number): void {
  const m = sim.map;
  const marks = m.marks;
  const jobAt = st.jobs.jobAt;
  const size = m.size;
  const words = size >> 2;
  let m32 = st.marks32;
  if (!m32 || m32.buffer !== marks.buffer) {
    m32 = st.marks32 = new Uint32Array(marks.buffer, marks.byteOffset, words);
  }
  const per = Math.ceil(words / slices);
  const slice = st.markSlice;
  const w0 = slice * per;
  const w1 = Math.min(words, w0 + per);
  st.markSlice = (slice + 1) % slices;
  for (let w = w0; w < w1; w++) {
    if (m32[w] === 0) continue;
    const base = w << 2;
    for (let i = base; i < base + 4; i++) {
      const mk = marks[i];
      if (mk === 0 || jobAt[i] >= 0) continue;
      if (validMark(m, i, mk)) st.jobs.create(i, mk);
      else marks[i] = Mark.None;
    }
  }
  // Las casillas que no llenan una palabra (tamaño no múltiplo de 4) van con la última fracción.
  if (slice === slices - 1)
    for (let i = words << 2; i < size; i++) {
      const mk = marks[i];
      if (mk === 0 || jobAt[i] >= 0) continue;
      if (validMark(m, i, mk)) st.jobs.create(i, mk);
      else marks[i] = Mark.None;
    }
}

/** ¿La marca describe un trabajo realizable sobre la casilla actual? */
export function validMark(m: GameMap, i: number, mark: number): boolean {
  const t = m.tiles[i];
  const info = TILE_INFO[t];
  if (mark === Mark.Dig) return info.solid && info.digTime > 0;
  if (mark === Mark.Stair) return info.solid ? info.digTime > 0 : t === Tile.Open;
  return false;
}

/** Cancela los trabajos cuya marca se quitó o cambió, o que ya no tienen sentido. */
export function validateJobs(sim: Sim, st: SystemsState): void {
  const jobs = st.jobs;
  const m = sim.map;
  for (let id = 0; id < jobs.high; id++) {
    const i = jobs.target[id];
    if (i < 0 || jobs.kind[id] === JOB_BURY) continue; // los entierros no dependen de marcas
    if (jobs.custom[jobs.kind[id]]) continue; // los valida su propio módulo (stoneage.ts)
    if (jobs.kind[id] === JOB_FORAGE) {
      // Recolección: se cancela si los hongos ya no están o si el jugador marcó la casilla (su marca manda).
      if (m.tiles[i] !== Tile.Fungus || m.marks[i] !== Mark.None) cancelJob(sim, st, id);
      continue;
    }
    const mk = m.marks[i];
    if (mk !== jobs.kind[id]) cancelJob(sim, st, id);
    else if (!validMark(m, i, mk)) {
      m.marks[i] = Mark.None;
      cancelJob(sim, st, id);
    }
  }
}

/** Termina el trabajo `id` hecho por el colono `a`. */
export function completeJob(sim: Sim, st: SystemsState, id: number, a: number): void {
  const m = sim.map;
  const i = st.jobs.target[id];
  const t = m.tiles[i];
  const kind = st.jobs.kind[id];
  if (kind === JOB_BURY) {
    st.jobs.remove(id);
    st.jobs.gen++;
    sim.agents.job[a] = -1;
    sim.agents.progress[a] = 0;
    buryAt(sim, i, a);
    return;
  }
  const custom = st.jobs.custom[kind];
  if (custom) {
    st.jobs.remove(id);
    st.jobs.gen++;
    sim.agents.job[a] = -1;
    sim.agents.progress[a] = 0;
    custom.complete(id, i, a);
    return;
  }
  if (kind === JOB_FORAGE) {
    st.jobs.remove(id);
    st.jobs.gen++;
    sim.agents.job[a] = -1;
    sim.agents.progress[a] = 0;
    const fmat = m.mats[i];
    if (completeForage(sim, i, a)) {
      st.digHook?.(Tile.Fungus, a, i, fmat); // los tallos van al fuego (AUD3-02)
      st.juiceHook?.(a, 1); // fase 6b: lo recolectado trae algo de agua
    }
    return;
  }
  // El material de antes de excavar: un árbol talado pasa a la cubierta del suelo (setTile, AUD4-01), pero cuenta y
  // da leña como árbol.
  const mat = m.mats[i];
  m.setTile(i, kind === Mark.Stair ? Tile.Stair : Tile.Open);
  m.marks[i] = Mark.None;
  if (TILE_INFO[t].solid) sim.emit({ type: "dig", pos: i, tile: t });
  if (TILE_INFO[t].solid) {
    // Cuenta de lo excavado por material (la cubierta del suelo no cuenta: un hongo que brotó sobre la hierba).
    if (mat < sim.mined.length && MATERIAL_DEFS[mat]?.kind !== "cubierta") sim.mined[mat]++;
    if (t === Tile.Rock) sim.stock.stone++;
    else if (t === Tile.Ore) {
      // Fase 4: la mena dice qué es. La hulla no es mineral: da combustible (digHook, stoneage.ts).
      // Una casilla de mineral puesta a mano sobre otro material (pruebas, eventos) es mineral común.
      const named = MATERIAL_DEFS[mat];
      const isOre = !!named && (named.kind === "mineral" || named.kind === "gema" || named.kind === "carbon");
      const def = isOre ? named : MATERIAL_DEFS[0];
      sim.stock.ore += def.ore;
      sim.say(
        !isOre ? "¡Se encontró mineral!" : def.kind === "carbon" ? `Se encontró ${def.name}: arde mejor que la leña.` : def.kind === "gema" ? `¡Una gema: ${def.name}!` : `¡Se encontró ${def.name}!`,
      );
    } else if (t === Tile.Fungus)
      // Hongos de la superficie en invierno: helados, rinden poco (los de cueva, siempre igual).
      sim.stock.food += i < m.w * m.h && (climateOf(sim).forageYield[dateOf(sim.tick).season] ?? 1) <= 0 ? FUNGUS_FOOD_FROZEN : FUNGUS_FOOD;
    st.digHook?.(t, a, i, mat);
  }
  st.jobs.remove(id);
  st.jobs.gen++;
  sim.agents.job[a] = -1;
  sim.agents.progress[a] = 0;
  const people = sim.people;
  if (people) {
    const pid = sim.agents.nameId[a];
    // Excavar roca o mineral da además su propio pensamiento, que se vuelve "material favorito" si le
    // gusta ese tipo de material (roca o mineral).
    if (t === Tile.Ore) people.addThought(pid, "excavo_mineral");
    else if (t === Tile.Rock) people.addThought(pid, "excavo");
    // Fase 4: si la piedra o la mena es justo la que más le gusta ("granito", "plata"…), lo nota más.
    if ((t === Tile.Ore || t === Tile.Rock) && mat !== 0 && people.likesMaterial?.(pid, MATERIAL_DEFS[mat]?.name ?? "")) people.addThought(pid, "material_favorito");
    people.addThought(pid, "termino_trabajo");
  }
}
