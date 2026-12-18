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
 * (FORAGE_YIELD), y solo mantiene la colonia al filo (menos de 3 días de comida). Un huerto da 8 de comida
 * por día sin trabajo y, con él, la recolección se detiene sola.
 *
 * Convive con la red de seguridad del director (events/director.ts, mapfx.ts `setas`): esas setas llegan
 * marcadas para excavar (minería). La recolección nunca toma una casilla marcada, cede la suya si el jugador
 * o un evento la marca (validateJobs) y cuenta las setas marcadas como comida en camino.
 *
 * Los trabajos de recolección no se guardan: este sistema los vuelve a crear tras cargar una partida.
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
  FORAGE_URGENT_DAYS,
  FORAGE_JOBS_PER,
  FORAGE_YIELD,
  FORAGE_SKILL_BONUS_LEVEL,
  FORAGE_SEARCH_NODES,
  FORAGE_SAY_DAYS,
  FORAGE_PERIOD,
  FUNGUS_FOOD,
} from "./tuning";
import { TICKS_PER_DAY } from "../calendar";

/** Comida que da una recolección hecha por el colono `a` en el tick actual. */
export function forageYield(sim: Sim, a: number): number {
  let y = FORAGE_YIELD[dateOf(sim.tick).season] ?? 1;
  const people = sim.people;
  if (people && people.skillLevel(sim.agents.nameId[a], SKILL_AGRICULTURA) >= FORAGE_SKILL_BONUS_LEVEL) y++;
  return y;
}

/** Termina una recolección en la casilla `i` (el trabajo ya se quitó del tablero). */
export function completeForage(sim: Sim, i: number, a: number): void {
  if (sim.map.tiles[i] !== Tile.Fungus) return;
  sim.map.setTile(i, Tile.Open);
  sim.stock.food += forageYield(sim, a);
  sim.people?.addThought(sim.agents.nameId[a], "termino_trabajo");
}

/** Colonos N0 vivos. */
function livingDetailed(sim: Sim): number {
  const ag = sim.agents;
  let n = 0;
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) n++;
  return n;
}

export class Forager {
  /** Casilla de hongos encontrada por la última búsqueda. */
  private found = -1;
  private readonly goal: (i: number) => boolean;

  constructor(private readonly sim: Sim, private readonly st: SystemsState, private readonly pf: PathFinder) {
    const m = sim.map;
    const W = m.w;
    const H = m.h;
    const tiles = m.tiles;
    const marks = m.marks;
    const jobAt = st.jobs.jobAt;
    const self = this;
    const ok = (j: number): boolean => {
      if (tiles[j] !== Tile.Fungus || marks[j] !== Mark.None || jobAt[j] >= 0) return false;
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
    const alive = livingDetailed(sim);
    const food = sim.stock.food;
    st.forageUrgent = alive > 0 && food < Math.ceil(alive * FORAGE_URGENT_DAYS);

    // Recolecciones vivas y cuánta comida prometen.
    // Las setas marcadas para excavar (las del jugador o las de la red de seguridad del director, en
    // events/mapfx.ts) también cuentan como comida en camino: así las dos fuentes no se pisan.
    let open = 0;
    let marked = 0;
    const tiles = sim.map.tiles;
    for (let id = 0; id < jobs.high; id++) {
      const t = jobs.target[id];
      if (t < 0) continue;
      if (jobs.kind[id] === JOB_FORAGE) open++;
      else if (jobs.kind[id] === Mark.Dig && tiles[t] === Tile.Fungus) marked++;
    }
    const target = Math.ceil(alive * FORAGE_TARGET_DAYS);
    const per = FORAGE_YIELD[dateOf(sim.tick).season] ?? 1;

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
          sim.say("Queda poca comida: los enanos salen a recolectar hongos silvestres. Un huerto 🌱 da más y sin trabajo.");
        }
      }
      return; // un intento por pasada aunque no encuentre nada (no se recorre la colonia entera)
    }
  }
}
