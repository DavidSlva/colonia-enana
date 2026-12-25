/**
 * Recolección de hongos silvestres (REV2-01; decisión del 2026-12-18 en docs/decisiones.md).
 *
 * Cuando la comida de la colonia no alcanza para FORAGE_TARGET_DAYS días, los enanos salen solos a
 * recolectar las casillas de hongos (Tile.Fungus) que tengan cerca, sin que el jugador marque nada. Es
 * un trabajo de agricultura (JOB_FORAGE, sin marca): la asignación lo reparte según las prioridades como
 * cualquier otro, y con la comida por debajo de FORAGE_URGENT_DAYS días pasa a prioridad 1.
 *
 * Por qué no le quita sentido al huerto: recolectar ocupa a los enanos (caminar y FORAGE_TICKS de trabajo
 * por casilla), cada casilla se agota (queda suelo), rinde poco y menos en otoño e invierno
 * (FORAGE_YIELD), y solo mantiene la colonia al filo (menos de 3 días de comida). Los bancales (fase 6f, huertos.ts)
 * dan más, con trabajo, y con ellos la recolección se detiene sola.
 *
 * Convive con la red de seguridad del director (events/director.ts, mapfx.ts `setas`): esas setas llegan
 * marcadas para excavar (minería). La recolección nunca toma una casilla marcada, cede la suya si el jugador
 * o un evento la marca (validateJobs) y cuenta las setas marcadas como comida en camino.
 *
 * Los trabajos de recolección van con el tablero en el bloque "vivo" (src/core/vivo.ts).
 * Determinismo: colonos y trabajos en orden de id, sin azar.
 */
import { Activity, Tier } from "../agents";
import { Mark, Tile } from "../map";
import type { Sim } from "../sim";
import type { PathFinder } from "../path";
import type { SystemsState } from "./state";
import { cancelJob } from "./jobs";
import { JOB_FORAGE, SKILL_AGRICULTURA } from "./worktypes";
import { dateOf } from "../calendar";
import {
  FORAGE_TARGET_DAYS,
  FORAGE_TARGET_BY_SEASON,
  FORAGE_CAVE_YIELD,
  WILD_REGROW_TRIES,
  FORAGE_URGENT_DAYS,
  FORAGE_JOBS_PER,
  FORAGE_SKILL_BONUS_LEVEL,
  FORAGE_SEARCH_NODES,
  FORAGE_SAY_DAYS,
  FORAGE_PERIOD,
  FUNGUS_FOOD,
} from "./tuning";
import { TICKS_PER_DAY } from "../calendar";
import { climateOf } from "./clima";
import { huertosOf } from "./huertos";

/**
 * Comida que da una recolección hecha por el colono `a` en el tick actual, en la casilla `i` (si se da: los
 * hongos de cueva, z ≥ 1, rinden igual todo el año; los de la superficie, según la estación).
 */
function forageYield(sim: Sim, a: number, i = 0): number {
  // Superficie: según la estación y el clima del lugar (clima.ts).
  let y = i >= sim.map.w * sim.map.h ? FORAGE_CAVE_YIELD : (climateOf(sim).forageYield[dateOf(sim.tick).season] ?? 1);
  if (y <= 0) return 0;
  const people = sim.people;
  if (people && people.skillLevel(sim.agents.nameId[a], SKILL_AGRICULTURA) >= FORAGE_SKILL_BONUS_LEVEL) y++;
  return y;
}

/**
 * Termina una recolección en la casilla `i` (el trabajo ya se quitó del tablero). Devuelve true si había hongos:
 * quien llama suma los tallos al combustible, igual que al excavarlos (AUD3-02).
 */
export function completeForage(sim: Sim, i: number, a: number, extra?: ((a: number) => number) | null): boolean {
  if (sim.map.tiles[i] !== Tile.Fungus) return false;
  sim.map.setTile(i, Tile.Open);
  const y = forageYield(sim, a, i);
  sim.stock.food += y > 0 ? y + (extra?.(a) ?? 0) : 0; // fase 6g: el cesto grande de mimbre (E4)
  huertosOf(sim)?.foraged(); // fase 6f: los hongos silvestres dan esporas de bollo de a poco
  sim.people?.addThought(sim.agents.nameId[a], "termino_trabajo");
  return true;
}

export class Forager {
  /** Casilla de hongos encontrada por la última búsqueda. */
  private found = -1;
  private readonly goal: (i: number) => boolean;
  /** Invierno: los hongos de la superficie están helados y no se recolectan (los de cueva, sí). */
  private frozen = false;

  constructor(private readonly sim: Sim, private readonly st: SystemsState, private readonly pf: PathFinder) {
    const m = sim.map;
    const W = m.w;
    const H = m.h;
    const jobs = st.jobs;
    const self = this;
    const plane = W * H;
    // Las capas y el tablero se leen en cada llamada: el mapa puede crecer hacia abajo (6c-3, src/core/marco).
    const ok = (j: number): boolean => {
      if (m.tiles[j] !== Tile.Fungus || m.marks[j] !== Mark.None || jobs.jobAt[j] >= 0) return false;
      if (self.frozen && j < plane) return false;
      self.found = j;
      return true;
    };
    // Casilla caminable con hongos libres al lado (mismo nivel, 4 vecinos, el mismo orden que la asignación).
    this.goal = (i: number): boolean => {
      const x = i % W;
      const y = ((i - x) / W) % H;
      return (x > 0 && ok(i - 1)) || (x < W - 1 && ok(i + 1)) || (y > 0 && ok(i - W)) || (y < H - 1 && ok(i + W));
    };
  }

  run(): void {
    const sim = this.sim;
    const st = this.st;
    const jobs = st.jobs;
    const ag = sim.agents;
    const alive = sim.agents.livingDetailed();
    const food = sim.stock.food;
    st.forageUrgent = alive > 0 && food < Math.ceil(alive * FORAGE_URGENT_DAYS);
    const season = dateOf(sim.tick).season;
    const fy = climateOf(sim).forageYield;
    this.frozen = (fy[season] ?? 1) <= 0;

    // Recolecciones vivas y cuánta comida prometen.
    // Las setas marcadas para excavar (las del jugador o las de la red de seguridad del director, en
    // events/mapfx.ts) también cuentan como comida en camino: así las dos fuentes no se pisan.
    let open = 0;
    let marked = 0;
    const tiles = sim.map.tiles;
    const plane = sim.map.w * sim.map.h;
    for (let id = 0; id < jobs.high; id++) {
      const t = jobs.target[id];
      if (t < 0) continue;
      // Llegó el invierno: las recolecciones en la superficie se sueltan (los hongos se helaron).
      if (this.frozen && t < plane && jobs.kind[id] === JOB_FORAGE) {
        cancelJob(sim, st, id);
        continue;
      }
      if (jobs.kind[id] === JOB_FORAGE) open++;
      else if (jobs.kind[id] === Mark.Dig && tiles[t] === Tile.Fungus) marked++;
    }
    // Meta según la estación: al filo en primavera e invierno, acopio (parcial) en verano y otoño.
    const target = Math.ceil(alive * forageTargetDays(season, climateOf(sim)));
    const per = Math.max(1, fy[season] ?? 1);

    // Con comida de sobra (huerto, evento), se sueltan las recolecciones que nadie empezó.
    if (food >= target + alive) {
      for (let id = 0; id < jobs.high && open > 0; id++)
        if (jobs.target[id] >= 0 && jobs.kind[id] === JOB_FORAGE && jobs.claim[id] < 0) {
          cancelJob(sim, st, id);
          open--;
        }
      st.forageJobs = open;
      return;
    }
    st.forageJobs = open;
    if (alive === 0 || food + open * per + marked * FUNGUS_FOOD >= target) return;
    const max = Math.max(1, Math.ceil(alive / FORAGE_JOBS_PER));
    if (open >= max) return;

    // Una búsqueda por pasada, desde un colono distinto cada vez (rotación por tick: sin estado guardado).
    const start = Math.floor(sim.tick / FORAGE_PERIOD) % Math.max(1, ag.count);
    for (let k = 0; k < ag.count; k++) {
      const a = (start + k) % ag.count;
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      if (st.extra.drafted[a] === 1) continue;
      this.found = -1;
      const p = this.pf.nearest(ag.pos[a], this.goal, FORAGE_SEARCH_NODES);
      if (p && this.found >= 0) {
        jobs.create(this.found, JOB_FORAGE);
        st.forageJobs = open + 1;
        if (sim.tick - st.forageSaidTick >= FORAGE_SAY_DAYS * TICKS_PER_DAY) {
          st.forageSaidTick = sim.tick;
          if (food < Math.ceil(alive * FORAGE_TARGET_DAYS))
            sim.say("Queda poca comida: los enanos salen a recolectar hongos silvestres. Un huerto 🌱 da más, con alguien que lo cuide.");
          else sim.say("Los enanos juntan hongos silvestres para el frío. Solo no alcanza para el invierno: un huerto 🌱 sí.");
        }
      }
      return; // un intento por pasada aunque no encuentre nada (no se recorre la colonia entera)
    }
  }
}

/**
 * Días de comida que la recolección busca tener en esa estación (0 = primavera … 3 = invierno). Con `clim`: donde
 * el invierno no hiela y la ladera sigue dando (selva, invierno suave), el invierno se acopia como el otoño, porque
 * lo guardado se sigue pudriendo y no hay helada que lo frene (decisión "La despensa llena: no se siembra más", la
 * selva). Sin `clim`, la tabla de siempre.
 */
export function forageTargetDays(season: number, clim?: { cold: readonly boolean[]; forageYield: readonly number[] }): number {
  if (season === 3 && clim && !clim.cold[3] && (clim.forageYield[3] ?? 0) > 0) return FORAGE_TARGET_BY_SEASON[2] ?? FORAGE_TARGET_DAYS;
  return FORAGE_TARGET_BY_SEASON[season] ?? FORAGE_TARGET_DAYS;
}

/** Tope de casillas de hongos silvestres en la superficie (WILD_CAP_PCT % del nivel 0, según el clima del lugar). */
export function wildCap(sim: Sim): number {
  return Math.floor((sim.map.w * sim.map.h * climateOf(sim).wildCapPct) / 100);
}

/**
 * Rebrote diario de los hongos silvestres de la superficie (decisión "Economía de las estaciones"). Los hongos
 * se esparcen: cada brote nace a 1–2 casillas de una mata que todavía existe (sin matas en la ladera, no brota
 * nada: un claro pelado o un mapa sin hongos sigue así). Brotan en casillas de suelo libres, sin marca, sin
 * colonos, sin escalera debajo y con sus 8 vecinos caminables y sin hoguera: una casilla sólida rodeada de suelo
 * nunca corta un camino, y nunca brota un hongo pegado al fuego (el incendio tendría una causa que el jugador no
 * puso). Azar del flujo "silvestre".
 */
export function wildRegrow(sim: Sim): number {
  const pct = climateOf(sim).regrowPct[dateOf(sim.tick).season] ?? 0;
  if (pct <= 0) return 0;
  const m = sim.map;
  const W = m.w;
  const H = m.h;
  const plane = W * H;
  const tiles = m.tiles;
  const cap = wildCap(sim);
  const seeds: number[] = [];
  for (let i = 0; i < plane; i++) if (tiles[i] === Tile.Fungus) seeds.push(i);
  if (seeds.length === 0 || seeds.length >= cap) return 0;
  const want = Math.min(cap - seeds.length, Math.max(1, Math.floor((cap * pct) / 100)));
  const ag = sim.agents;
  const occupied = new Set<number>();
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== Tier.Free && ag.pos[a] < plane) occupied.add(ag.pos[a]);
  const rng = sim.stream("silvestre");
  const fit = (x: number, y: number): boolean => {
    if (x < 1 || y < 1 || x > W - 2 || y > H - 2) return false;
    const i = y * W + x;
    if (tiles[i] !== Tile.Open || m.marks[i] !== Mark.None || occupied.has(i)) return false;
    if (m.d > 1 && tiles[i + plane] === Tile.Stair) return false;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const j = i + dy * W + dx;
        if (tiles[j] === Tile.Hearth || !m.walkable(j)) return false;
      }
    return true;
  };
  let grown = 0;
  for (let k = 0; k < want * WILD_REGROW_TRIES && grown < want; k++) {
    const from = seeds[rng.int(seeds.length)];
    const x = (from % W) + rng.int(5) - 2;
    const y = Math.floor(from / W) + rng.int(5) - 2;
    if (!fit(x, y)) continue;
    m.setTile(y * W + x, Tile.Fungus);
    grown++;
  }
  return grown;
}
