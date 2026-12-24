/**
 * Esquivar el fuego y salir a apagarlo (D1, Ficha 19b de docs/diseno.md; decisión "2026-12-24 · Esquivar el fuego y
 * salir a apagarlo" en docs/decisiones.md). Lo usa `Caos` (index.ts) desde su pasada del fuego.
 *
 *  - La capa del fuego del buscador de caminos (`PathFinder.fuego`): la llama cuesta LLAMA y su anillo (las ocho
 *    vecinas del mismo nivel) ANILLO. Se rehace al cambiar la lista de casillas encendidas (≤ 256, ≤ 2304 con el anillo).
 *  - El paso (`SystemsState.pasoHook`): nadie entra al anillo desde afuera (salvo quien va a apagar) ni pisa la llama;
 *    quien no puede pasar espera al borde.
 *  - Cada hora (`despejar`): quien tiene un trabajo en la llama o que se hace desde el anillo lo deja (vuelve al tablero)
 *    con su causa en la carta; quien camina por un camino que cruza el fuego busca otro.
 *  - Quien quedó junto a la llama (`junto`): sale caminando (despierta si dormía); solo se quema si no tiene salida o si
 *    no se movió en una hora (atrapado). Quien va a apagar no se quema así: se arriesga en cada tanda (`apagado`).
 *  - Apagar (`JOB_APAGAR`): hasta `apagadores` colonos despiertos con odre lleno, cántaro (una vasija en la mano) o una
 *    charca a AGUA_R del fuego van a trabajar junto a una casilla que arde; cada tanda la apaga con `apagaPct`. Son los
 *    que cuentan en "quién lo apagó".
 *
 * Todo derivado de la lista del fuego y del tablero de trabajos (que guarda vivo.ts): no agrega nada al guardado salvo
 * las listas del incendio (`es`, `dj`, `qa`, `hq`) en el bloque "caos". Sin fuego, la capa y el gancho son null.
 */
import { Activity, Tier } from "../agents";
import { Tile } from "../map";
import { PagedI32 } from "../path/paged";
import { injure } from "../events/effects";
import { eventsOf } from "../events";
import { releaseJob, cancelJob } from "../systems/jobs";
import { refreshSpeed } from "../systems/control";
import { JOB_APAGAR, JOB_ATENDER, JOB_LLEVAR, skillOfMark } from "../systems/worktypes";
import { elaboracionOf } from "../elaboracion";
import { Forma } from "../../content/formas";
import { CAOS_TEXTO as T, type CaosDif } from "../../content/caos";
import type { Caos, Incendio } from ".";

/** Costo de pisar la llama y de entrar a su anillo (los pasos normales cuestan 1). */
export const LLAMA = 40;
export const ANILLO = 12;
/** Nodos de la búsqueda de la salida y de los caminos de quien va a apagar. */
const SALIDA_NODOS = 400;
const CAMINO_NODOS = 4000;
/** Pasos del camino que se revisan por hora. */
const MIRA_PASOS = 200;
/** Hasta dónde se va a apagar (Chebyshev; cada nivel de diferencia cuenta 8). */
const APAGA_VA = 24;
/** Charca a cuántas casillas de la llama sirve para apagar. */
const AGUA_R = 6;

type Medio = "odre" | "cantaro" | "charca";
const SKILL_APAGAR = skillOfMark(JOB_APAGAR);

export class Esquivar {
  /** La capa (se reusa entre incendios). */
  private capa: PagedI32 | null = null;
  private readonly paso: (a: number, desde: number, hacia: number) => boolean;

  constructor(private readonly c: Caos) {
    this.paso = (a, desde, hacia) => {
      const k = this.capa!;
      const f = k.get(hacia);
      if (f === 0 || f <= k.get(desde)) return true; // afuera, o no más adentro
      if (f === ANILLO && this.apagador(a)) return true; // quien va a apagar llega al borde de la llama
      return false;
    };
  }

  private get sim() {
    return this.c.sim;
  }

  /** ¿El colono `a` tiene el trabajo de apagar? */
  apagador(a: number): boolean {
    const id = this.sim.agents.job[a];
    return id >= 0 && this.c.st.jobs.kind[id] === JOB_APAGAR && this.c.st.jobs.claim[id] === a;
  }

  /** El costo del fuego en la casilla (0 afuera). */
  en(i: number): number {
    return this.capa && this.c.pf.fuego ? this.capa.get(i) : 0;
  }

  /** Rehace la capa desde la lista del fuego (o la quita si no hay fuego). */
  zona(): void {
    const c = this.c;
    const st = c.st;
    if (c.ar.length === 0) {
      c.pf.fuego = null;
      st.pasoHook = null;
      return;
    }
    const m = this.sim.map;
    const k = this.capa ?? (this.capa = new PagedI32(m.size, 0));
    k.reset();
    const W = m.w, H = m.h, plane = W * H;
    for (let q = 0; q < c.ar.length; q += 2) {
      const i = c.ar[q];
      const z = Math.floor(i / plane), r = i % plane, x = r % W, y = (r - x) / W;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const j = z * plane + ny * W + nx;
          if (k.get(j) === 0) k.set(j, ANILLO);
        }
    }
    for (let q = 0; q < c.ar.length; q += 2) k.set(c.ar[q], LLAMA);
    c.pf.fuego = k;
    st.pasoHook = this.paso;
  }

  /** Sin fuego: la capa y el gancho fuera, y los trabajos de apagar que quedaron, cancelados. */
  limpiar(): void {
    this.c.pf.fuego = null;
    this.c.st.pasoHook = null;
    const jobs = this.c.st.jobs;
    for (let id = 0; id < jobs.high; id++) if (jobs.target[id] >= 0 && jobs.kind[id] === JOB_APAGAR) cancelJob(this.sim, this.c.st, id);
  }

  /** Colonos N0 vivos y despiertos, en orden de id. */
  private despiertos(): number[] {
    const ag = this.sim.agents;
    const out: number[] = [];
    for (let a = 0; a < ag.count; a++)
      if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && ag.activity[a] !== Activity.Sleeping) out.push(a);
    return out;
  }

  // ---------------------------------------------------------------- cada hora

  /** Quien tiene su trabajo en el fuego lo deja; quien camina a través del fuego busca otro camino. */
  despejar(inc: Incendio): void {
    const sim = this.sim;
    const ag = sim.agents;
    const st = this.c.st;
    const ex = st.extra;
    const jobs = st.jobs;
    for (const a of this.despiertos()) {
      const pos = ag.pos[a];
      if (this.en(pos) !== 0) continue; // ya está adentro: lo ve `junto`
      const id = ag.job[a];
      const goal = ex.hasPath(a) ? ex.pathGoal[a] : -1;
      if (id >= 0 && jobs.kind[id] !== JOB_APAGAR && jobs.claim[id] === a) {
        const t = jobs.target[id];
        if ((t >= 0 && this.en(t) === LLAMA) || (goal >= 0 && this.en(goal) !== 0)) {
          releaseJob(sim, st, a);
          jobs.backoff(id, sim.tick);
          ex.clearPath(a);
          if (ag.activity[a] === Activity.Walking || ag.activity[a] === Activity.Working) ag.activity[a] = Activity.Idle;
          const p = ag.nameId[a];
          inc.dj ??= [];
          if (!inc.dj.includes(p)) inc.dj.push(p);
          continue;
        }
      }
      if (!ex.hasPath(a) || this.apagador(a)) continue;
      const path = ex.paths[a];
      let cruza = false;
      for (let k = ex.pathIdx[a], n = Math.min(ex.pathLen[a], k + MIRA_PASOS); k < n && !cruza; k++) if (this.en(path[k]) !== 0) cruza = true;
      if (!cruza) continue;
      if (goal < 0 || this.en(goal) !== 0) {
        ex.clearPath(a);
        if (ag.activity[a] === Activity.Walking) ag.activity[a] = Activity.Idle;
        continue;
      }
      const p = this.c.pf.path(pos, goal, CAMINO_NODOS);
      if (p) ex.setPath(a, p, goal); // si todavía cruza, el paso lo hace esperar al borde
    }
  }

  /** El colono `a` (persona `p`) está junto a la llama: sale caminando, o queda atrapado y se quema. */
  junto(a: number, p: number, inc: Incendio): void {
    const sim = this.sim;
    const ag = sim.agents;
    const st = this.c.st;
    if (this.apagador(a)) return; // se arriesga en cada tanda, no aquí
    const pos = ag.pos[a];
    inc.es ??= [];
    let antes = -1;
    for (let k = 0; k < inc.es.length; k += 2) if (inc.es[k] === p) antes = k;
    let salida: Int32Array | null = null;
    if (antes < 0 || inc.es[antes + 1] !== pos) {
      const k = this.capa!;
      salida = this.c.pf.nearest(pos, (i) => k.get(i) === 0, SALIDA_NODOS);
    }
    if (!salida || salida.length === 0) {
      // Atrapado: sin salida, o una hora entera sin poder moverse.
      const ctx = eventsOf(sim)?.ctx;
      if (ctx) injure(ctx, p, false, T.fuego.atrapadoOrigen, "quemadura");
      inc.h.push(p);
      if (antes >= 0) inc.es.splice(antes, 2);
      return;
    }
    if (ag.activity[a] === Activity.Sleeping) ag.activity[a] = Activity.Idle; // el calor lo despierta
    if (ag.job[a] >= 0) releaseJob(sim, st, a);
    st.extra.setPath(a, salida, salida[salida.length - 1]);
    if (ag.activity[a] !== Activity.Eating) ag.activity[a] = Activity.Walking;
    if (antes >= 0) inc.es[antes + 1] = pos;
    else inc.es.push(p, pos);
  }

  /** Ya no está junto a la llama: se olvida su salida. */
  lejos(p: number, inc: Incendio): void {
    if (!inc.es) return;
    for (let k = inc.es.length - 2; k >= 0; k -= 2) if (inc.es[k] === p) inc.es.splice(k, 2);
  }

  /** ¿Sale de una crisis o duerme? Quien va saliendo del fuego no se echa a dormir en el camino (gancho del sueño). */
  saliendo(a: number): boolean {
    const inc = this.c.inc;
    if (!inc?.es || !this.c.st.extra.hasPath(a)) return false;
    const p = this.sim.agents.nameId[a];
    for (let k = 0; k < inc.es.length; k += 2) if (inc.es[k] === p) return true;
    return false;
  }

  // ---------------------------------------------------------------- apagar

  /** ¿Con qué apagaría `a` la casilla `t`? (null: con nada). */
  private medio(a: number, t: number): Medio | null {
    const el = elaboracionOf(this.sim);
    if (el && a < el.odreLleno.length && el.odreLleno[a] === 1) return "odre";
    if (!this.aguaA(t, AGUA_R)) return null;
    const h = el && a < el.mano.length ? el.mano[a] : -1;
    return h >= 0 && el!.viva(h) && el!.forma[h] === Forma.Vasija ? "cantaro" : "charca";
  }

  private aguaA(i: number, r: number): boolean {
    const m = this.sim.map;
    const W = m.w, H = m.h, plane = W * H;
    const z = Math.floor(i / plane), q = i % plane, x = q % W, y = (q - x) / W;
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H && m.tiles[z * plane + ny * W + nx] === Tile.Water) return true;
      }
    return false;
  }

  private puede(a: number): boolean {
    const sim = this.sim;
    const ag = sim.agents;
    const pp = sim.people;
    const p = ag.nameId[a];
    if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead || ag.activity[a] === Activity.Sleeping) return false;
    if (this.c.st.extra.drafted[a] === 1) return false;
    if (pp?.inBreak(p) || pp?.resting?.(p)) return false;
    if (pp?.canWork && !pp.canWork(p, SKILL_APAGAR)) return false;
    return true;
  }

  /** Quita los trabajos de apagar que ya no sirven y manda a quien tiene con qué, hasta `apagadores`. */
  mandar(d: CaosDif): void {
    const sim = this.sim;
    const st = this.c.st;
    const jobs = st.jobs;
    let van = 0;
    for (let id = 0; id < jobs.high; id++) {
      if (jobs.target[id] < 0 || jobs.kind[id] !== JOB_APAGAR) continue;
      const a = jobs.claim[id];
      const ok = a >= 0 && sim.agents.job[a] === id && this.c.ardiendo(jobs.target[id]) && this.puede(a) && this.medio(a, jobs.target[id]) !== null;
      if (ok) van++;
      else cancelJob(sim, st, id);
    }
    if (d.apagaPct <= 0 || d.apagadores <= 0) return;
    const ag = sim.agents;
    const tried = new Set<number>();
    while (van < d.apagadores) {
      let best = -1, bd = APAGA_VA + 1;
      for (const a of this.despiertos()) {
        if (tried.has(a) || !this.puede(a)) continue;
        const id = ag.job[a];
        if (id >= 0 && (jobs.kind[id] === JOB_APAGAR || jobs.kind[id] === JOB_ATENDER || jobs.kind[id] === JOB_LLEVAR)) continue;
        const dd = this.cerca(ag.pos[a]);
        if (dd < bd) (bd = dd), (best = a);
      }
      if (best < 0) return;
      tried.add(best);
      if (this.mandarUno(best)) van++;
    }
  }

  /** Distancia a la llama más cercana (Chebyshev; un nivel cuenta 8). */
  private cerca(pos: number): number {
    const m = this.sim.map;
    let b = 1e9;
    for (let q = 0; q < this.c.ar.length; q += 2) b = Math.min(b, this.distZ(pos, this.c.ar[q], m.w, m.w * m.h));
    return b;
  }

  private distZ(i: number, j: number, W: number, plane: number): number {
    const zi = Math.floor(i / plane), zj = Math.floor(j / plane);
    const ri = i % plane, rj = j % plane;
    return Math.max(Math.abs((ri % W) - (rj % W)), Math.abs(Math.floor(ri / W) - Math.floor(rj / W))) + 8 * Math.abs(zi - zj);
  }

  /** Manda a `a` a apagar la casilla que arde más cercana que pueda trabajar. ¿Salió? */
  mandarUno(a: number): boolean {
    const sim = this.sim;
    const st = this.c.st;
    const ag = sim.agents;
    const m = sim.map;
    const W = m.w, plane = W * m.h;
    const pos = ag.pos[a];
    const cand: [number, number][] = [];
    for (let q = 0; q < this.c.ar.length; q += 2) {
      const t = this.c.ar[q];
      if (st.jobs.jobAt[t] >= 0) continue;
      const dd = this.distZ(pos, t, W, plane);
      if (dd <= APAGA_VA) cand.push([dd, t]);
    }
    cand.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    for (const [, t] of cand.slice(0, 4)) {
      if (this.medio(a, t) === null) continue;
      const x = (t % plane) % W, y = Math.floor((t % plane) / W);
      const vec = [x > 0 ? t - 1 : -1, x < W - 1 ? t + 1 : -1, y > 0 ? t - W : -1, y < m.h - 1 ? t + W : -1];
      for (const acc of vec) {
        if (acc < 0 || !m.walkable(acc) || this.en(acc) === LLAMA) continue;
        if (acc !== pos && !this.c.pf.reachable(pos, acc)) continue;
        const path = acc === pos ? new Int32Array(0) : this.c.pf.path(pos, acc, CAMINO_NODOS);
        if (!path) continue;
        if (ag.job[a] >= 0) releaseJob(sim, st, a);
        st.extra.clearPath(a);
        const id = st.jobs.create(t, JOB_APAGAR);
        st.jobs.setClaim(id, a);
        ag.job[a] = id;
        ag.progress[a] = 0;
        st.extra.setPath(a, path, acc);
        ag.activity[a] = path.length ? Activity.Walking : Activity.Idle;
        refreshSpeed(sim, st, a);
        return true;
      }
    }
    return false;
  }

  /** Ticks de una tanda (con cántaro, la mitad). */
  tanda(t: number): number {
    const d = this.c.dif();
    const id = this.c.st.jobs.jobAt[t];
    const a = id >= 0 ? this.c.st.jobs.claim[id] : -1;
    return a >= 0 && this.medio(a, t) === "cantaro" ? Math.max(1, d.apagaTicks >> 1) : d.apagaTicks;
  }

  /** Terminó una tanda de agua en `t` (el trabajo ya salió del tablero). */
  apagado(t: number, a: number): void {
    const c = this.c;
    const inc = c.inc;
    if (!inc || !c.ardiendo(t)) return;
    const sim = this.sim;
    const d = c.dif();
    const medio = this.medio(a, t);
    if (!medio) return;
    const p = sim.agents.nameId[a];
    const r = c.rngFuego();
    if (medio === "odre") {
      const el = elaboracionOf(sim)!;
      el.odreLleno[a] = 0;
      el.version++;
    }
    if (!inc.h.includes(p) && r.int(100) < d.apagaQuemaPct) {
      const ctx = eventsOf(sim)?.ctx;
      if (ctx) injure(ctx, p, false, T.fuego.quemoApagandoOrigen, "quemadura");
      inc.h.push(p);
      (inc.hq ??= []).push(p);
    }
    if (r.int(100) < d.apagaPct) {
      inc.qa ??= [];
      if (!inc.qa.includes(p)) inc.qa.push(p);
      const con = medio === "odre" ? T.fuego.conOdre : medio === "cantaro" ? T.fuego.conCantaro : T.fuego.conCharca;
      if (!inc.ap) inc.ap = T.fuego.apago(c.primer(p), con);
      inc.qc ??= con;
      c.apagar(t);
      if (!c.inc) return; // era la última: terminó
    }
    if (sim.agents.activity[a] !== Activity.Dead && this.puede(a) && this.cerca(sim.agents.pos[a]) <= APAGA_VA) this.mandarUno(a);
  }
}
