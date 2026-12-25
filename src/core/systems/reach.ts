/**
 * Aviso de marcas que nadie alcanza (REV2-04; decisión del 2026-12-18 en docs/decisiones.md).
 *
 * Cada REACH_CHECK_PERIOD ticks se revisa, nivel por nivel, si hay trabajos de marcas (excavar o escalera)
 * sin reclamar y ninguno de ellos tiene una casilla de acceso a la que pueda llegar algún colono vivo. Si un
 * nivel sigue así durante REACH_WARN_AFTER ticks, el registro avisa "Nadie puede llegar a lo marcado en el
 * nivel −N: falta una escalera." (y lo repite como mucho cada REACH_WARN_REPEAT ticks mientras dure).
 *
 * Un nivel con al menos un trabajo alcanzable o reclamado no cuenta: las casillas interiores de una sala se
 * vuelven accesibles a medida que se cava. Su estado va en el bloque "vivo" ("acceso", systems/vivo.ts).
 * Determinista: colonos y trabajos en orden de id; `reachable` es O(1).
 */
import { Activity, Tier } from "../agents";
import { Mark, Tile, type GameMap } from "../map";
import type { Sim } from "../sim";
import type { PathFinder } from "../path";
import type { SystemsState } from "./state";
import { isMarkJob, onOrBeside } from "./worktypes";
import { TICKS_PER_DAY } from "../calendar";

export const REACH_CHECK_PERIOD = 100;
/** Ticks seguidos sin acceso antes de avisar (algo menos de 1 día de juego). */
const REACH_WARN_AFTER = TICKS_PER_DAY - 2 * REACH_CHECK_PERIOD;
/** Ticks mínimos entre dos avisos del mismo nivel. */
const REACH_WARN_REPEAT = 2 * TICKS_PER_DAY;

/** Nombre del nivel para los textos: "la superficie" o "el nivel −3". */
function levelName(z: number): string {
  return z === 0 ? "la superficie" : `el nivel −${z}`;
}

/** Casilla caminable desde la que se trabaja la marca `t` de tipo `kind` (la misma regla que la asignación), o -1. */
export function accesoMarca(m: GameMap, t: number, kind: number): number {
  const W = m.w;
  const plane = W * m.h;
  const x = t % W;
  const y = ((t - x) / W) % m.h;
  if (x > 0 && m.walkable(t - 1)) return t - 1;
  if (x < W - 1 && m.walkable(t + 1)) return t + 1;
  if (y > 0 && m.walkable(t - W)) return t - W;
  if (y < m.h - 1 && m.walkable(t + W)) return t + W;
  if (kind === Mark.Stair) {
    if (t >= plane && m.tiles[t - plane] === Tile.Stair) return t - plane;
    if (t + plane < m.size && m.tiles[t + plane] === Tile.Stair) return t + plane;
  }
  if (onOrBeside(kind) && m.walkable(t)) return t;
  return -1;
}

/**
 * Quiénes pueden llegar a dónde, armado una vez por pasada (autonomía, tramo 1: las marcas tuyas que nadie alcanza no
 * frenan a la colonia y a los 2 días se quitan; systems/cava.ts). Junta las componentes del buscador de caminos donde hay
 * un colono N0 vivo; el que está sobre una casilla no caminable (se le cerró encima) se prueba aparte con `reachable`.
 */
export class Alcance {
  private readonly comps = new Set<number>();
  private readonly sueltos: number[] = [];
  constructor(private readonly sim: Sim, private readonly pf: PathFinder) {
    const ag = sim.agents;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const c = pf.componentOf(ag.pos[a]);
      if (c >= 0) this.comps.add(c);
      else this.sueltos.push(ag.pos[a]);
    }
  }

  /** ¿Algún colono vivo llega a trabajar la marca `t` de tipo `kind`? */
  marca(t: number, kind: number): boolean {
    const acc = accesoMarca(this.sim.map, t, kind);
    if (acc < 0) return false;
    if (this.comps.has(this.pf.componentOf(acc))) return true;
    for (const p of this.sueltos) if (this.pf.reachable(p, acc)) return true;
    return false;
  }
}

export class ReachWatch {
  /** Por nivel: tick desde el que está sin acceso (-1 = tiene acceso o no hay marcas). */
  since: Int32Array;
  /** Por nivel: tick del último aviso. */
  warned: Int32Array;
  /** Por nivel: una casilla marcada (la del primer trabajo de marca), para llevar la cámara; -1 sin marcas. */
  sample: Int32Array;
  private hasJobs: Uint8Array;
  private reach: Uint8Array;
  private readonly alive: number[] = [];

  constructor(private readonly sim: Sim, private readonly st: SystemsState, private readonly pf: PathFinder) {
    const d = sim.map.d;
    this.since = new Int32Array(d).fill(-1);
    this.warned = new Int32Array(d).fill(-1_000_000);
    this.sample = new Int32Array(d).fill(-1);
    this.hasJobs = new Uint8Array(d);
    this.reach = new Uint8Array(d);
  }

  /** Casilla caminable desde la que se trabaja la marca `t` (la misma regla que la asignación), o -1. */
  private access(t: number, kind: number): number {
    return accesoMarca(this.sim.map, t, kind);
  }

  /**
   * Niveles con marcas que nadie alcanza desde hace al menos `minTicks` (para Pendientes y ⏩, antes que el aviso
   * del registro), con una casilla marcada de cada uno. Solo lee: no cambia la partida.
   */
  unreachable(minTicks: number): { z: number; x: number; y: number }[] {
    const m = this.sim.map;
    const out: { z: number; x: number; y: number }[] = [];
    for (let z = 0; z < m.d; z++)
      if (this.since[z] >= 0 && this.sample[z] >= 0 && this.sim.tick - this.since[z] >= minTicks)
        out.push({ z, x: m.xOf(this.sample[z]), y: m.yOf(this.sample[z]) });
    return out;
  }

  /** Fase 6c-3: el mapa creció hacia abajo (src/core/marco); los niveles nuevos empiezan sin marcas. */
  private crecer(d: number): void {
    const g = <T extends Int32Array | Uint8Array>(a: T, fill: number): T => {
      const b = new (a.constructor as { new (n: number): T })(d).fill(fill) as T;
      b.set(a);
      return b;
    };
    this.since = g(this.since, -1);
    this.warned = g(this.warned, -1_000_000);
    this.sample = g(this.sample, -1);
    this.hasJobs = g(this.hasJobs, 0);
    this.reach = g(this.reach, 0);
  }

  run(): void {
    const sim = this.sim;
    const ag = sim.agents;
    const jobs = this.st.jobs;
    const m = sim.map;
    if (this.since.length < m.d) this.crecer(m.d);
    const plane = m.w * m.h;
    const alive = this.alive;
    alive.length = 0;
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) alive.push(ag.pos[a]);
    this.hasJobs.fill(0);
    this.sample.fill(-1);
    this.reach.fill(0);
    if (alive.length > 0)
      for (let id = 0; id < jobs.high; id++) {
        const t = jobs.target[id];
        if (t < 0 || !isMarkJob(jobs.kind[id])) continue;
        const z = (t / plane) | 0;
        this.hasJobs[z] = 1;
        if (this.sample[z] < 0) this.sample[z] = t;
        if (this.reach[z]) continue;
        if (jobs.claim[id] >= 0) {
          this.reach[z] = 1;
          continue;
        }
        const acc = this.access(t, jobs.kind[id]);
        if (acc < 0) continue;
        for (const p of alive)
          if (this.pf.reachable(p, acc)) {
            this.reach[z] = 1;
            break;
          }
      }
    for (let z = 0; z < m.d; z++) {
      if (!this.hasJobs[z] || this.reach[z]) {
        this.since[z] = -1;
        continue;
      }
      if (this.since[z] < 0) this.since[z] = sim.tick;
      if (sim.tick - this.since[z] >= REACH_WARN_AFTER && sim.tick - this.warned[z] >= REACH_WARN_REPEAT) {
        this.warned[z] = sim.tick;
        sim.say(`Nadie puede llegar a lo marcado en ${levelName(z)}: falta una escalera.`);
      }
    }
  }
}
