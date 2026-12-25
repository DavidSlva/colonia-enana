/**
 * Asignación de trabajos (round-robin sobre los colonos N0 ociosos). Fase 6c, tramo 2 (PERF-MAPA-01): corre en cada
 * tick; los ASSIGN_SCAN colonos de una ventana de ASSIGN_WINDOW ticks se reparten entre sus ticks (cada colono se
 * visita tan seguido como cuando había una pasada cada 5 ticks), y cada tick hace como máximo ASSIGN_SEARCHES
 * búsquedas `nearest` acotadas a ASSIGN_MAX_NODES nodos, sin pasar de ASSIGN_NODE_BUDGET nodos expandidos en total
 * (la quinta parte de la pasada de antes: el pico de un tick con muchos ociosos en un mapa grande baja otro tanto).
 * Al agotar el presupuesto el tick se corta y el siguiente retoma desde el
 * mismo colono. La meta de la búsqueda es una casilla
 * caminable desde la que se puede trabajar un trabajo libre (vecino en el mismo nivel, o la escalera
 * justo encima/debajo para trabajos de escalera).
 *
 * La búsqueda acotada ofrece cualquier trabajo libre (también los que están en back-off: es barata y
 * así un trabajo que se volvió accesible se toma enseguida). Si no encuentra nada, se sondea un trabajo libre cualquiera con `reachable()`
 * (O(1) en la versión final de caminos) antes de pedir un camino completo; si es inalcanzable, el
 * trabajo queda en espera (back-off exponencial) y no se reintenta en cada tick. El colono que no
 * encontró nada también espera (back-off exponencial; si el tablero cambia, solo la espera base) y,
 * mientras, a veces deambula.
 *
 * Prioridades (estilo RimWorld): para cada colono se recorren los niveles 1 → 4; en cada nivel se busca
 * el trabajo libre más cercano entre los oficios con esa prioridad (y con trabajos abiertos). El primer
 * nivel que encuentra algo gana, aunque un nivel peor tenga un trabajo más cerca. El sondeo lejano acepta
 * cualquier oficio activado (prioridad > 0). No toman trabajos ni deambulan los reclutados ni los que
 * están en crisis (people.inBreak).
 */
import { Activity, Tier } from "../agents";
import { Mark, Tile } from "../map";
import type { Sim } from "../sim";
import type { PathFinder } from "../path";
import type { Rng } from "../rng";
import type { SystemsState } from "./state";
import { NUM_SKILLS, SKILL_AGRICULTURA, SKILL_PESCA, worksOnTile, onOrBeside } from "./worktypes";
import { refreshSpeed } from "./control";
import { FOLLOW_RANGE } from "../people/life";
import {
  ASSIGN_SCAN,
  ASSIGN_SEARCHES,
  ASSIGN_MAX_NODES,
  ASSIGN_PROBE_EVERY,
  ASSIGN_WINDOW,
  ASSIGN_NODE_BUDGET,
  AGENT_BACKOFF_TICKS,
  WANDER_PERCENT,
  FATIGUE_SLEEP,
} from "./tuning";

/** Trabajos del pool que mira un sondeo como máximo. */
const PROBE_SCAN = 64;
/** Niños (fase 3): probabilidad (%) de ir a buscar a quien los cuida en cada visita, y nodos del camino. */
const FOLLOW_PERCENT = 25;
const FOLLOW_MAX_NODES = 2000;

export class Assigner {
  private tick = 0;
  /** Trabajo encontrado por la última llamada a `goal` que devolvió true. */
  private found = -1;
  private probeCursor = 0;
  /** Tick del último sondeo lejano (uno cada ASSIGN_PROBE_EVERY ticks). */
  private probeTick = -ASSIGN_PROBE_EVERY;
  /** Nodos expandidos por el último sondeo (camino completo). */
  private probeSpent = 0;
  private readonly one = new Int32Array(1);
  /** Oficios aceptados por la búsqueda en curso (1 = sí). */
  private readonly mask = new Uint8Array(NUM_SKILLS);
  private readonly rng: Rng;
  /** Meta para PathFinder.nearest: creada una sola vez (sin cierres por búsqueda). */
  readonly goal: (i: number) => boolean;

  constructor(private readonly sim: Sim, private readonly st: SystemsState, private readonly pf: PathFinder) {
    this.rng = sim.stream("trabajos");
    const m = sim.map;
    const W = m.w;
    const H = m.h;
    const plane = W * H;
    const jobs = st.jobs;
    const self = this;
    const check = (j: number, stairOnly: boolean): boolean => {
      const id = jobs.jobAt[j];
      if (id < 0 || !jobs.free(id)) return false;
      if (stairOnly && jobs.kind[id] !== Mark.Stair) return false;
      if (self.mask[jobs.skill[id]] === 0) return false;
      self.found = id;
      return true;
    };
    this.goal = (i: number): boolean => {
      const x = i % W;
      const y = ((i - x) / W) % H;
      // Entierro, cocinar y tallar: se trabajan también parados sobre la casilla.
      const own = jobs.jobAt[i];
      if (own >= 0 && (worksOnTile(jobs.kind[own]) || onOrBeside(jobs.kind[own])) && check(i, false)) return true;
      if (x > 0 && check(i - 1, false)) return true;
      if (x < W - 1 && check(i + 1, false)) return true;
      if (y > 0 && check(i - W, false)) return true;
      if (y < H - 1 && check(i + W, false)) return true;
      // El mapa puede crecer hacia abajo (6c-3, src/core/marco): capas y tamaño se leen en cada llamada.
      if (m.tiles[i] === Tile.Stair) {
        if (i >= plane && check(i - plane, true)) return true;
        if (i + plane < m.size && check(i + plane, true)) return true;
      }
      return false;
    };
  }

  private claim(a: number, id: number, p: Int32Array, goal: number): void {
    const ag = this.sim.agents;
    const ex = this.st.extra;
    this.st.jobs.setClaim(id, a);
    ag.job[a] = id;
    ag.progress[a] = 0;
    ex.setPath(a, p, goal);
    ex.searchFails[a] = 0;
    ag.activity[a] = p.length > 0 ? Activity.Walking : Activity.Idle;
    refreshSpeed(this.sim, this.st, a);
  }

  /** Casilla caminable desde la que se puede trabajar el trabajo, o -1. */
  private access(id: number): number {
    const m = this.sim.map;
    const W = m.w;
    const plane = W * m.h;
    const t = this.st.jobs.target[id];
    if (worksOnTile(this.st.jobs.kind[id])) return m.walkable(t) ? t : -1;
    const x = t % W;
    const y = ((t - x) / W) % m.h;
    if (x > 0 && m.walkable(t - 1)) return t - 1;
    if (x < m.w - 1 && m.walkable(t + 1)) return t + 1;
    if (y > 0 && m.walkable(t - W)) return t - W;
    if (y < m.h - 1 && m.walkable(t + W)) return t + W;
    if (this.st.jobs.kind[id] === Mark.Stair) {
      if (t >= plane && m.tiles[t - plane] === Tile.Stair) return t - plane;
      if (t + plane < m.size && m.tiles[t + plane] === Tile.Stair) return t + plane;
    }
    if (onOrBeside(this.st.jobs.kind[id]) && m.walkable(t)) return t; // Demoler o pulir parado encima
    return -1;
  }

  /** Sondea trabajos libres lejanos con reachable(); true si asignó uno. */
  private probe(a: number): boolean {
    const jobs = this.st.jobs;
    const from = this.sim.agents.pos[a];
    const prio = this.st.extra.prio;
    const row = a * NUM_SKILLS;
    const n = jobs.high;
    this.probeSpent = 0;
    if (n === 0) return false;
    for (let k = 0; k < PROBE_SCAN && k < n; k++) {
      const id = this.probeCursor;
      this.probeCursor = (this.probeCursor + 1) % n;
      if (jobs.target[id] < 0 || !jobs.available(id, this.tick)) continue;
      if (prio[row + jobs.skill[id]] === 0) continue; // oficio desactivado para este colono
      if (this.sim.people?.canWork && !this.sim.people.canWork(this.sim.agents.nameId[a], jobs.skill[id])) continue; // niño
      const acc = this.access(id);
      if (acc < 0) {
        jobs.backoff(id, this.tick); // encerrado: sin casilla desde donde trabajarlo
        continue;
      }
      // Un solo sondeo caro por llamada.
      if (this.pf.reachable(from, acc)) {
        const p = acc === from ? new Int32Array(0) : this.pf.path(from, acc);
        if (acc !== from) this.probeSpent = this.pf.stats.lastExpanded;
        if (p) {
          this.claim(a, id, p, acc);
          return true;
        }
      }
      jobs.backoff(id, this.tick);
      return false;
    }
    return false;
  }

  private wander(a: number): void {
    if (this.rng.int(100) >= WANDER_PERCENT) return;
    const m = this.sim.map;
    const pos = this.sim.agents.pos[a];
    const W = m.w;
    const x = pos % W;
    const y = ((pos - x) / W) % m.h;
    let n = -1;
    switch (this.rng.int(4)) {
      case 0: if (x > 0) n = pos - 1; break;
      case 1: if (x < W - 1) n = pos + 1; break;
      case 2: if (y > 0) n = pos - W; break;
      default: if (y < m.h - 1) n = pos + W;
    }
    if (n < 0 || !m.walkable(n)) return;
    this.one[0] = n;
    this.st.extra.setPath(a, this.one, n);
  }

  /**
   * Prepara `mask` con los oficios de prioridad `level` que tienen trabajos abiertos (level 0 = todos los
   * activados). Devuelve si hay alguno.
   */
  /** Niño: si quien lo cuida está lejos (u en otro nivel), a veces camina hasta él. true si salió. */
  private follow(a: number): boolean {
    const sim = this.sim;
    const ag = sim.agents;
    const g = sim.people?.guardianAgent?.(ag.nameId[a]) ?? -1;
    if (g < 0 || this.rng.int(100) >= FOLLOW_PERCENT) return false;
    const m = sim.map;
    const from = ag.pos[a];
    const to = ag.pos[g];
    const plane = m.w * m.h;
    const fx = from % m.w, tx = to % m.w;
    const fy = ((from / m.w) | 0) % m.h, ty = ((to / m.w) | 0) % m.h;
    if (((from / plane) | 0) === ((to / plane) | 0) && Math.abs(fx - tx) <= FOLLOW_RANGE && Math.abs(fy - ty) <= FOLLOW_RANGE) return false;
    if (!m.walkable(to) || !this.pf.reachable(from, to)) return false;
    const p = this.pf.path(from, to, FOLLOW_MAX_NODES);
    if (!p || p.length === 0) return false;
    this.st.extra.setPath(a, p, to);
    ag.activity[a] = Activity.Walking;
    return true;
  }

  private setMask(a: number, level: number): boolean {
    const prio = this.st.extra.prio;
    const people = this.sim.people;
    const pid = this.sim.agents.nameId[a];
    const open = this.st.jobs.openBySkill;
    const row = a * NUM_SKILLS;
    let any = false;
    // Comida casi agotada (forage.ts): recolectar vale como prioridad 1 para quien tenga agricultura activada (y pescar,
    // para quien tenga la pesca: antes era de la agricultura).
    const urgent = this.st.forageUrgent;
    // Autonomía, tramo 5 (puestos.ts): el oficio del puesto del día vale como prioridad 1; si el jugador le puso un 1 a
    // algún oficio, sus unos ganan y el puesto vale 2. Con 0 no se toca.
    const pu = this.st.puestoHook ? this.st.puestoHook(a) : -1;
    let uno = false;
    if (pu >= 0) for (let s = 0; s < NUM_SKILLS; s++) if (prio[row + s] === 1) uno = true;
    for (let s = 0; s < NUM_SKILLS; s++) {
      let p = prio[row + s];
      if (urgent && (s === SKILL_AGRICULTURA || s === SKILL_PESCA) && p > 0) p = 1;
      if (s === pu && p > 1) p = uno ? Math.min(p, 2) : 1;
      const ok = open[s] > 0 && (level === 0 ? p > 0 : p === level) && (!people?.canWork || people.canWork(pid, s));
      this.mask[s] = ok ? 1 : 0;
      if (ok) any = true;
    }
    return any;
  }

  run(): void {
    const sim = this.sim;
    const ag = sim.agents;
    const ex = this.st.extra;
    const jobs = this.st.jobs;
    const people = sim.people;
    const n = ag.count;
    if (n === 0) return;
    this.tick = sim.tick;
    let searches = 0;
    // Presupuesto de nodos expandidos por pasada: al agotarse, la pasada termina y la siguiente
    // retoma desde este mismo colono (todo se cuenta en nodos: determinista).
    let spent = 0;
    // ASSIGN_SCAN colonos por ventana de ASSIGN_WINDOW ticks, repartidos entre sus ticks: cada colono se visita tan
    // seguido como cuando la pasada era una sola cada ASSIGN_WINDOW ticks (deambular y seguir a quien lo cuida son
    // por visita).
    const all = Math.min(n, ASSIGN_SCAN);
    const k0 = this.tick % ASSIGN_WINDOW;
    const scan = Math.floor(((k0 + 1) * all) / ASSIGN_WINDOW) - Math.floor((k0 * all) / ASSIGN_WINDOW);
    for (let k = 0; k < scan; k++) {
      const a = this.st.assignCursor % n;
      this.st.assignCursor = a + 1;
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] !== Activity.Idle) continue;
      if (ag.job[a] >= 0 || ex.hasPath(a)) continue;
      if (ex.drafted[a] === 1) continue; // reclutado: ni trabaja ni deambula
      if (ag.fatigue[a] >= FATIGUE_SLEEP) continue; // con sueño no toma trabajo: va a dormir (fase 6a, obras.ts)
      if (people && (people.inBreak(ag.nameId[a]) || people.resting?.(ag.nameId[a]))) continue;
      // Autonomía, tramo 5 (puestos.ts): en su rato libre no toma trabajo; camina al lugar de reunión y se queda ahí.
      if (this.st.libreHook !== null && this.st.libreHook(a)) continue;
      // Fase 3: un niño lejos de quien lo cuida va a buscarlo (y así aprende de él: people/life.ts).
      if (people?.lifeStage?.(ag.nameId[a]) === 0 && this.follow(a)) continue;
      // Espera tras fallar; si el tablero cambió desde el fallo, solo la espera base.
      if (ex.nextSearch[a] > this.tick && (ex.failGen[a] === jobs.gen || this.tick < ex.failTick[a] + AGENT_BACKOFF_TICKS))
        continue;
      if (jobs.open > 0 && this.setMask(a, 0)) {
        if (searches >= ASSIGN_SEARCHES || spent >= ASSIGN_NODE_BUDGET) {
          this.st.assignCursor = a; // sin presupuesto: la próxima pasada empieza por este colono
          break;
        }
        let done = false;
        let starved = false;
        const pos = ag.pos[a];
        for (let level = 1; level <= 4 && !done; level++) {
          if (!this.setMask(a, level)) continue;
          if (searches >= ASSIGN_SEARCHES || spent >= ASSIGN_NODE_BUDGET) {
            starved = true;
            break;
          }
          searches++;
          this.found = -1;
          const p = this.pf.nearest(pos, this.goal, ASSIGN_MAX_NODES);
          spent += this.pf.stats.lastExpanded;
          if (p && this.found >= 0) {
            this.claim(a, this.found, p, p.length ? p[p.length - 1] : pos);
            done = true;
          }
        }
        if (done) continue;
        if (starved) {
          this.st.assignCursor = a;
          break;
        }
        // Un sondeo lejano cada ASSIGN_PROBE_EVERY ticks, si la pasada no gastó su presupuesto en las búsquedas.
        if (this.tick - this.probeTick >= ASSIGN_PROBE_EVERY && spent < ASSIGN_NODE_BUDGET) {
          this.probeTick = this.tick;
          const ok = this.probe(a);
          spent += this.probeSpent;
          if (ok) continue;
        }
        const f = Math.min(ex.searchFails[a], 3);
        ex.nextSearch[a] = this.tick + AGENT_BACKOFF_TICKS * (1 << f);
        ex.failTick[a] = this.tick;
        ex.failGen[a] = jobs.gen;
        if (ex.searchFails[a] < 255) ex.searchFails[a]++;
      }
      this.wander(a);
    }
  }
}
