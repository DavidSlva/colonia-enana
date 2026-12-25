/**
 * N1 real y barato: la cuadrilla (decisión "N1 real y barato" en docs/decisiones.md; AUD3 #7).
 *
 * Con el cupo de N0 lleno (DETAIL_CAP = 500), los que nacen o llegan quedan en N1. Antes solo comían y se
 * quedaban quietos donde nacieron. Ahora, como los "pops" de Victoria 3 pero con personas:
 *
 *  1. Trabajo agregado (n1-trabajo, cada N1_WORK_PERIOD ticks): los N1 adultos son una sola fuerza de trabajo.
 *     Tienen hasta N1_MAX_FRONTS "frentes" (uno cada N1_HANDS_PER_FRONT adultos): trabajos libres del tablero
 *     (excavar, escaleras, recolectar, enterrar y las órdenes del menú 🔨; no los de un módulo como cazar o cocinar) que toman en orden de
 *     cola, sin buscar uno por uno ni pedir caminos. Un N1 del frente aparece junto al trabajo (si se puede
 *     llegar caminando: reachable en O(1)) y el frente avanza N1_HANDS_PER_FRONT manos al N1_EFFORT_PCT % por
 *     pasada. El resto recolecta comida menuda según la estación (N1_GATHER_MILLI).
 *  2. Movimiento simplificado (n1-paso, cada tick a 1 de cada N1_MOVE_STRIDE): sin caminos ni A*. Un paso
 *     voraz por eje hacia un destino cercano (alrededor de un frente reciente o de donde está); si se tranca,
 *     suelta el destino.
 *  3. Promoción a N0 cuando importa (n1-importancia): con el cupo lleno, un N1 embarazado, con su pareja en N0
 *     o niño con su madre o padre en N0 sube, y baja el N0 adulto que menos importa (sin pareja, sin embarazo,
 *     sin crisis, no reclutado). Histéresis de N1_MIN_TIER_TICKS. Cuando hay lugar, sube cualquiera (pasada de
 *     vida, people.ts, por promoteHook).
 *
 * Determinismo: N1 en orden de id, aritmética entera; el paseo sortea con un hash de (colono, tick), sin flujo de azar. El estado propio (frentes,
 * destinos, tick del último cambio de nivel) va en el bloque "vivo" (src/core/vivo.ts), como los reclamos de los N0.
 */
import { Activity, Tier } from "../agents";
import { TILE_INFO } from "../map";
import type { Sim } from "../sim";
import type { PathFinder } from "../path";
import type { SystemsState } from "./state";
import { canWorkFrom, completeJob, releaseJob } from "./jobs";
import { worksOnTile } from "./worktypes";
import { TICKS_PER_DAY, dateOf } from "../calendar";
import { climateOf } from "./clima";
import { DETAIL_CAP, DETAIL_HYSTERESIS, Stage } from "../people/life";
import { People } from "../people/people";
import { carrosDe } from "../edades/api";
import { ganchosIndustria, type BarriosHook } from "../industria/api";
import {
  WORK_UNIT,
  N1_MOVE_STRIDE,
  N1_WANDER_RADIUS,
  N1_WANDER_PERCENT,
  N1_WORK_PERIOD,
  N1_EFFORT_PCT,
  N1_HANDS_PER_FRONT,
  N1_MAX_FRONTS,
  N1_JOB_SCAN,
  N1_SWAP_PERIOD,
  N1_SWAP_SLICES,
  N1_MIN_TIER_TICKS,
} from "./tuning";

const SITES = 16;
const SOLID = Uint8Array.from(TILE_INFO.map((t) => (t.solid ? 1 : 0)));

/** Lo que muestra la pantalla y la prueba de rendimiento de la cuadrilla. */
export interface CrewView {
  /** N1 vivos, adultos entre ellos y frentes abiertos. */
  n1: number;
  adults: number;
  fronts: number;
  /** Trabajos terminados, raciones recolectadas y subidas por importancia desde que empezó la partida (o la carga). */
  jobsDone: number;
  food: number;
  swaps: number;
}

export class Crew {
  private cap = 0;
  /** Destino del paseo por colono (-1 = ninguno). */
  private goal = new Int32Array(0);
  /** Tick del último cambio de nivel por colono (histéresis). */
  private since = new Int32Array(0);
  private readonly fronts = new Int32Array(N1_MAX_FRONTS).fill(-1);
  /** Lugares de trabajo recientes (el paseo de los N1 gira alrededor de ellos). */
  private readonly sites = new Int32Array(SITES).fill(-1);
  private siteN = 0;
  private siteK = 0;
  private jobCursor = 0;
  private workerCursor = 0;
  readonly stats: CrewView = { n1: 0, adults: 0, fronts: 0, jobsDone: 0, food: 0, swaps: 0 };

  constructor(
    private readonly sim: Sim,
    private readonly st: SystemsState,
    private readonly pf: PathFinder,
  ) {
  }

  private ensure(): void {
    const n = this.sim.agents.capacity;
    if (n <= this.cap) return;
    const g = new Int32Array(n).fill(-1);
    g.set(this.goal);
    const s = new Int32Array(n).fill(-1_000_000);
    s.set(this.since);
    this.goal = g;
    this.since = s;
    this.cap = n;
  }

  private child(a: number): boolean {
    const people = this.sim.people;
    return !!people?.lifeStage && people.lifeStage(this.sim.agents.nameId[a]) === Stage.Nino;
  }

  // ------------------------------------------------------------------ movimiento

  /** Cada tick: un paso para 1 de cada N1_MOVE_STRIDE N1. */
  step(): void {
    const sim = this.sim;
    const ag = sim.agents;
    ag.tierLists();
    if (ag.n1Count === 0) return;
    this.ensure();
    const jobs = this.st.jobs;
    const m = sim.map;
    const W = m.w;
    const plane = W * m.h;
    const tiles = m.tiles;
    const goal = this.goal;
    const n1 = ag.n1;
    for (let k = sim.tick % N1_MOVE_STRIDE, n = ag.n1Count; k < n; k += N1_MOVE_STRIDE) {
      const a = n1[k];
      if (ag.activity[a] === Activity.Dead) continue;
      const id = ag.job[a];
      if (id >= 0) {
        // En un frente: trabaja ahí. Un reclamo perdido (carga, trabajo cancelado) se suelta.
        if (jobs.target[id] >= 0 && jobs.claim[id] === a) {
          ag.activity[a] = Activity.Working;
          continue;
        }
        ag.job[a] = -1;
        ag.progress[a] = 0;
      }
      const pos = ag.pos[a];
      let g = goal[a];
      if (g < 0 || g === pos) {
        goal[a] = -1;
        ag.activity[a] = Activity.Idle;
        // Sorteo sin flujo de azar: un hash del colono y el tick (barato, sin estado y determinista).
        const h = mix(a, sim.tick);
        if (h % 100 >= N1_WANDER_PERCENT) continue;
        g = this.pickGoal(pos, h);
        if (g < 0) continue;
        goal[a] = g;
      }
      // Paso voraz: primero por el eje más largo, después por el otro; si los dos están tapados, suelta el destino.
      const x = pos % W;
      const y = ((pos / W) | 0) % m.h;
      const ddx = (g % W) - x;
      const ddy = (((g / W) | 0) % m.h) - y;
      const sx = ddx > 0 ? 1 : ddx < 0 ? -1 : 0;
      const sy = ddy > 0 ? W : ddy < 0 ? -W : 0;
      const first = Math.abs(ddx) >= Math.abs(ddy) ? sx : sy;
      const second = first === sx ? sy : sx;
      let next = -1;
      if (first !== 0 && SOLID[tiles[pos + first]] === 0) next = pos + first;
      else if (second !== 0 && SOLID[tiles[pos + second]] === 0) next = pos + second;
      if (next < 0 || ((next / plane) | 0) !== ((pos / plane) | 0)) {
        goal[a] = -1;
        ag.activity[a] = Activity.Idle;
        continue;
      }
      ag.pos[a] = next;
      ag.activity[a] = Activity.Walking;
    }
  }

  /** Destino de paseo: cerca de un frente reciente del mismo nivel (la mitad de las veces) o de donde está. */
  private pickGoal(pos: number, h: number): number {
    const m = this.sim.map;
    const W = m.w;
    const plane = W * m.h;
    const z = (pos / plane) | 0;
    let base = pos;
    h = (h / 100) | 0;
    if (this.siteN > 0 && (h & 1) === 0) {
      const s = this.sites[(h >>> 1) % this.siteN];
      if (((s / plane) | 0) === z) base = s;
    }
    h = ((h >>> 5) ^ Math.imul(h, 0x9e3779b1)) & 0x7fffffff;
    const R = N1_WANDER_RADIUS;
    const span = 2 * R + 1;
    const x = (base % W) + (h % span) - R;
    const y = (((base / W) | 0) % m.h) + ((h >>> 8) % span) - R;
    if (x < 1 || y < 1 || x >= W - 1 || y >= m.h - 1) return -1;
    const i = m.idx(x, y, z);
    return SOLID[m.tiles[i]] === 0 ? i : -1;
  }

  private addSite(i: number): void {
    this.sites[this.siteK] = i;
    this.siteK = (this.siteK + 1) % SITES;
    if (this.siteN < SITES) this.siteN++;
  }

  // ------------------------------------------------------------------ trabajo agregado

  /** Cada N1_WORK_PERIOD ticks: frentes del tablero y recolección menuda. */
  work(): void {
    const sim = this.sim;
    const ag = sim.agents;
    ag.tierLists();
    const s = this.stats;
    s.n1 = 0;
    s.adults = 0;
    if (ag.n1Count === 0 && this.frontCount() === 0) {
      s.fronts = 0;
      return;
    }
    this.ensure();
    const st = this.st;
    const jobs = st.jobs;
    const tick = sim.tick;
    // 1. Fuerza de trabajo: N1 vivos y adultos (los niños no trabajan en la cuadrilla).
    const n1 = ag.n1;
    for (let k = 0, n = ag.n1Count; k < n; k++) {
      const a = n1[k];
      if (ag.activity[a] === Activity.Dead) continue;
      s.n1++;
      if (!this.child(a)) s.adults++;
    }
    // 2. Frentes vigentes (el N1 sigue siendo N1, vivo y con su reclamo).
    let open = 0;
    for (let f = 0; f < N1_MAX_FRONTS; f++) {
      const a = this.fronts[f];
      if (a < 0) continue;
      const id = ag.job[a];
      if (ag.tier[a] !== Tier.Simple || ag.activity[a] === Activity.Dead || id < 0 || jobs.target[id] < 0 || jobs.claim[id] !== a) {
        if (id >= 0 && jobs.claim[id] === a) releaseJob(sim, st, a);
        this.fronts[f] = -1;
        continue;
      }
      open++;
    }
    const want = Math.min(N1_MAX_FRONTS, Math.floor(s.adults / N1_HANDS_PER_FRONT));
    if (open < want && jobs.count > 0) open += this.openFronts(want - open);
    // 3. Avance: N1_HANDS_PER_FRONT manos por frente durante la pasada.
    const perFront = Math.floor((N1_HANDS_PER_FRONT * N1_WORK_PERIOD * WORK_UNIT * N1_EFFORT_PCT) / 100);
    const carrosH = carrosDe(sim);
    const barriosH = ganchosIndustria(sim).barrios; // 11d: la tasa por barrio (sin barrios, nada)
    let busy = 0;
    for (let f = 0; f < N1_MAX_FRONTS; f++) {
      const a = this.fronts[f];
      if (a < 0) continue;
      busy += N1_HANDS_PER_FRONT;
      const id = ag.job[a];
      const need = jobs.workTime(id) * WORK_UNIT;
      // 10b: los vehículos que trabajaron en el barrio del frente ese día (CarrosHook; sin carros, nada).
      const car = carrosH ? Math.floor((perFront * carrosH.enBarrio(jobs.target[id])) / 100) : 0;
      const bar = barriosH ? Math.floor((perFront * tasaBarrio(barriosH, jobs.target[id])) / 100) : 0;
      const pr = Math.min(need, ag.progress[a] + perFront + car + bar);
      ag.progress[a] = pr;
      if (pr < need) continue;
      completeJob(sim, st, id, a);
      ag.activity[a] = Activity.Idle;
      this.fronts[f] = -1;
      this.addSite(ag.pos[a]);
      s.jobsDone++;
    }
    s.fronts = this.frontCount();
    // 4. Recolección menuda de los que no están en un frente. Se reparte por pasada sin guardar restos: la cuenta
    // acumulada hasta esta pasada menos la de la anterior (con la misma cantidad de gente da el total exacto).
    const gatherers = Math.max(0, s.adults - busy);
    const rate0 = climateOf(sim).n1GatherMilli[dateOf(tick).season] ?? 0; // según el clima del lugar (fase 4)
    const rate = Math.floor((rate0 * (100 + (this.st.n1Extra?.() ?? 0))) / 100); // fase 6g: herramientas repartidas a la cuadrilla
    if (gatherers > 0 && rate > 0) {
      const pass = Math.floor(tick / N1_WORK_PERIOD);
      const D = 1000 * (TICKS_PER_DAY / N1_WORK_PERIOD);
      const food = Math.floor((gatherers * rate * (pass + 1)) / D) - Math.floor((gatherers * rate * pass) / D);
      sim.stock.food += food;
      s.food += food;
    }
  }

  private frontCount(): number {
    let n = 0;
    for (let f = 0; f < N1_MAX_FRONTS; f++) if (this.fronts[f] >= 0) n++;
    return n;
  }

  /** Abre hasta `n` frentes con trabajos libres del tablero, en orden de cola. Devuelve cuántos abrió. */
  private openFronts(n: number): number {
    const sim = this.sim;
    const ag = sim.agents;
    const jobs = this.st.jobs;
    const hi = jobs.high;
    const tick = sim.tick;
    let opened = 0;
    for (let scanned = 0; opened < n && scanned < Math.min(N1_JOB_SCAN, hi); scanned++) {
      const id = this.jobCursor % hi;
      this.jobCursor = (id + 1) % hi;
      const t = jobs.target[id];
      if (t < 0 || jobs.claim[id] >= 0 || (jobs.custom[jobs.kind[id]] && !jobs.custom[jobs.kind[id]]!.n1) || jobs.retryAt[id] > tick || !jobs.free(id)) continue;
      const spot = this.spotFor(t, jobs.kind[id]);
      if (spot < 0) continue;
      const a = this.nextWorker();
      if (a < 0) return opened;
      if (!this.pf.reachable(ag.pos[a], spot)) {
        jobs.backoff(id, tick); // nadie de la cuadrilla llega: el trabajo espera, como con los N0
        continue;
      }
      jobs.setClaim(id, a);
      ag.job[a] = id;
      ag.progress[a] = 0;
      ag.pos[a] = spot; // la cuadrilla llega sin camino (movimiento simplificado)
      ag.activity[a] = Activity.Working;
      this.goal[a] = -1;
      this.st.extra.clearPath(a);
      for (let f = 0; f < N1_MAX_FRONTS; f++)
        if (this.fronts[f] < 0) {
          this.fronts[f] = a;
          break;
        }
      opened++;
    }
    return opened;
  }

  /** Casilla caminable desde la que se trabaja `t` (la misma, un vecino del nivel o la escalera de arriba o abajo). */
  private spotFor(t: number, kind: number): number {
    const m = this.sim.map;
    if (worksOnTile(kind)) return SOLID[m.tiles[t]] === 0 ? t : -1;
    const W = m.w;
    const plane = W * m.h;
    const x = t % W;
    const y = ((t / W) | 0) % m.h;
    const cand = [x > 0 ? t - 1 : -1, x < W - 1 ? t + 1 : -1, y > 0 ? t - W : -1, y < m.h - 1 ? t + W : -1, t - plane, t + plane];
    for (const c of cand) if (c >= 0 && c < m.size && SOLID[m.tiles[c]] === 0 && canWorkFrom(m, c, t, kind)) return c;
    return -1;
  }

  /** Próximo N1 adulto, vivo y sin frente (rotación por la lista de N1). */
  private nextWorker(): number {
    const ag = this.sim.agents;
    const n = ag.n1Count;
    for (let k = 0; k < n; k++) {
      const a = ag.n1[(this.workerCursor + k) % n];
      if (ag.activity[a] === Activity.Dead || ag.job[a] >= 0 || this.child(a)) continue;
      this.workerCursor = (this.workerCursor + k + 1) % n;
      return a;
    }
    return -1;
  }

  // ------------------------------------------------------------------ niveles de detalle

  /** Sube un N1 a N0: suelta su frente y su paseo. */
  promote(a: number): void {
    const sim = this.sim;
    const ag = sim.agents;
    this.ensure();
    if (ag.job[a] >= 0) releaseJob(sim, this.st, a);
    for (let f = 0; f < N1_MAX_FRONTS; f++) if (this.fronts[f] === a) this.fronts[f] = -1;
    this.goal[a] = -1;
    if (ag.activity[a] !== Activity.Dead) ag.activity[a] = Activity.Idle;
    ag.setTier(a, Tier.Detailed);
    this.since[a] = sim.tick;
  }

  /** Baja un N0 a N1: suelta trabajo, camino y reclutamiento. */
  demote(a: number): void {
    const sim = this.sim;
    const ag = sim.agents;
    this.ensure();
    releaseJob(sim, this.st, a);
    this.st.extra.clearPath(a);
    this.st.extra.drafted[a] = 0;
    if (ag.activity[a] !== Activity.Dead) ag.activity[a] = Activity.Idle;
    this.goal[a] = -1;
    ag.setTier(a, Tier.Simple);
    this.since[a] = sim.tick;
  }

  /** ¿La persona `p` tiene a alguien que está en N0? (por su colono vivo) */
  private personDetailed(p: number): boolean {
    const people = this.sim.people as People;
    if (p < 0 || p >= people.count) return false;
    const a = people.agentOf[p];
    const ag = this.sim.agents;
    return a >= 0 && ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead;
  }

  /** ¿Importa este N1? Embarazo, pareja en N0, o niño con madre o padre en N0. */
  private matters(a: number): boolean {
    const people = this.sim.people as People;
    const p = this.sim.agents.nameId[a];
    if (p < 0 || p >= people.count) return false;
    if (people.pregUntil[p] > 0) return true;
    if (this.personDetailed(people.livingPartner(p))) return true;
    return this.child(a) && (this.personDetailed(people.mother[p] - 1) || this.personDetailed(people.father[p] - 1));
  }

  /** N0 que menos importa: adulto, sin pareja viva, sin embarazo, sin crisis ni pausa y no reclutado. El último en orden de id. */
  private leastImportant(): number {
    const sim = this.sim;
    const people = sim.people as People;
    const ag = sim.agents;
    const ex = this.st.extra;
    for (let k = ag.n0Count - 1; k >= 0; k--) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead || sim.tick - this.since[a] < N1_MIN_TIER_TICKS || ex.drafted[a] === 1) continue;
      const p = ag.nameId[a];
      if (p < 0 || p >= people.count || this.child(a) || people.pregUntil[p] > 0 || people.livingPartner(p) >= 0) continue;
      if (people.inBreak(p) || people.resting?.(p)) continue;
      return a;
    }
    return -1;
  }

  /** Cada N1_SWAP_PERIOD ticks, con el cupo lleno: sube a lo sumo un N1 que importa (1/N1_SWAP_SLICES de los N1 por vez). */
  swaps(): void {
    const sim = this.sim;
    const ag = sim.agents;
    if (!(sim.people instanceof People)) return;
    ag.tierLists();
    if (ag.n1Count === 0) return;
    this.ensure();
    let n0 = 0;
    for (let k = 0; k < ag.n0Count; k++) if (ag.activity[ag.n0[k]] !== Activity.Dead) n0++;
    if (n0 < DETAIL_CAP - DETAIL_HYSTERESIS) return; // hay lugar: sube cualquiera en la pasada de vida
    const slice = Math.floor(sim.tick / N1_SWAP_PERIOD) % N1_SWAP_SLICES;
    let cand = -1;
    for (let k = slice; k < ag.n1Count; k += N1_SWAP_SLICES) {
      const a = ag.n1[k];
      if (ag.activity[a] === Activity.Dead || sim.tick - this.since[a] < N1_MIN_TIER_TICKS) continue;
      if (this.matters(a)) {
        cand = a;
        break;
      }
    }
    if (cand < 0) return;
    const victim = this.leastImportant();
    if (victim < 0) return;
    this.demote(victim);
    this.promote(cand);
    this.stats.swaps++;
  }
}

/** Hash entero de (colono, tick) para el paseo: determinista y sin estado. */
function mix(a: number, t: number): number {
  let h = Math.imul(a ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(t, 0x165667b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h & 0x7fffffff; // entero pequeño (Smi): no crea números en el montón
}

const crews = new WeakMap<Sim, Crew>();

/** La cuadrilla de una Sim (para la pantalla, la prueba de rendimiento y las pruebas). */
export function crewOf(sim: Sim): Crew | undefined {
  return crews.get(sim);
}

export const N1_WORK_OFFSET = 13; // tick ≡ 37 (mod 50)
export const N1_SWAP_OFFSET = 73; // tick ≡ 77 (mod 150)

export function installCrew(sim: Sim, st: SystemsState, pf: PathFinder): Crew {
  const crew = new Crew(sim, st, pf);
  crews.set(sim, crew);
  if (sim.people instanceof People) sim.people.promoteHook = (a) => crew.promote(a);
  sim.addSystem({ name: "n1-paso", period: 1, offset: 0, run: () => crew.step() });
  sim.addSystem({ name: "n1-trabajo", period: N1_WORK_PERIOD, offset: N1_WORK_OFFSET, run: () => crew.work() });
  sim.addSystem({ name: "n1-importancia", period: N1_SWAP_PERIOD, offset: N1_SWAP_OFFSET, run: () => crew.swaps() });
  return crew;
}

/**
 * Fase 11, tramo 11d (src/core/barrios): la cuadrilla N1 trabaja por barrio. Un frente rinde un 5 % más por cada
 * servicio que tiene su barrio (agua de la fuente, calor, curar, orden): gente que bebe cerca, no pasa frío, se cura y
 * no teme trabaja más. Fuera de los barrios trazados, nada.
 */
const SERVICIOS_N1 = ["agua", "calor", "curar", "orden"] as const;
function tasaBarrio(h: BarriosHook, t: number): number {
  const b = t >= 0 ? h.barrio(t) : -1;
  if (b < 0) return 0;
  let n = 0;
  for (const s of SERVICIOS_N1) if (h.servicio(b, s)) n++;
  return n * 5;
}
