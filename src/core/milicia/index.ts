/**
 * La guerra, "Organizar en paz" (decisión en `docs/decisiones.md`; números y textos en `src/content/milicia.ts`).
 *
 * En tiempo de paz el jugador organiza la milicia: el papel de cada escuadra (escudos, lanzas, honderos, golpe,
 * zapadores, cuidadores: las armas se toman solas según el papel), lo que practican (cerrar la fila, tirar juntos,
 * relevarse, andar callados: horas de trabajo por un efecto medible en la batalla), dónde esperan con una amenaza
 * (reserva, de puesto en la boca o de ronda arriba), cómo se paran y pelean (forma, modo, perseguir), cuándo vuelven,
 * quién se queda en casa y dónde van los niños, y quién va con quién (los lazos dentro de la escuadra sostienen al
 * empezar y duelen cuando cae uno).
 *
 * VALORES POR DEFECTO: todo empieza con lo que ponen los cabos (−1 en cada ajuste). Mientras el jugador no dé una orden
 * de milicia, nada existe: las escuadras se calculan al vuelo (puras, con el mismo algoritmo que la batalla: trozos de
 * `tamEscuadra` de la guardia, los de honda al final) y la batalla es idéntica a la de antes (mismo `stateHash`). La
 * primera orden congela esas escuadras como estado (campo `mil` del bloque "defensa", FORMAT 3).
 *
 * Es un submódulo de la defensa (como `MemoriaGuerra`): no importa `defensa/index.ts`; lo que necesita de ella llega por
 * `MiliciaCtx`. Guarda personas (no agentes) y ninguna casilla: el puesto y la ronda salen de la boca principal.
 */
import type { Sim } from "../sim";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY } from "../calendar";
import { TICKS_POR_HORA } from "../guerra/api";
import type { SystemsState } from "../systems/state";
import { tamEscuadra } from "../batalla/motor";
import type { AjusteMil } from "../batalla/escuadras";
import { Papel } from "../../content/batalla";
import { MILICIA, MILICIA_TX, CampoMil, Espera, MODOS_MIL } from "../../content/milicia";
import { Arma } from "../../content/formas";
import { pathfinderOf } from "../systems/index";

const HORA = TICKS_POR_HORA;
const DAY = TICKS_PER_DAY;

/** Lo que la milicia pide a la defensa (sin importarla). */
export interface MiliciaCtx {
  /** La guardia de hoy (personas). */
  guardia(): number[];
  /** ¿Hay una hueste a la vista (llegan, acampan, asedian o chocan)? */
  amenaza(): boolean;
  /** ¿Hay un choque en curso? */
  choque(): boolean;
  /** La boca principal (casilla de la superficie, −1 sin boca) y si está cerrada. */
  boca(): number;
  cerrada(): boolean;
  herido(p: number): boolean;
  /** El arma de un agente (`Tiro`: 0 mano, 1 lanza, 2 honda). */
  tiro(a: number): number;
  /** Lo que pone el descanso (st.rests) y mueve a alguien de golpe (los niños al fondo). */
  descansa(p: number, horas: number, m: string): void;
  reubicar(a: number, pos: number): void;
}

/** Una escuadra de la milicia (−1 en cada ajuste: lo del cabo). */
export interface EscMil {
  /** Personas, en orden (la primera es el cabo). */
  g: number[];
  pa: number;
  pr: number;
  es: number;
  fo: number;
  mo: number;
  si: number;
  vu: number;
  /** Días practicados de cada práctica (cerrar, tirar, relevo, callados). */
  d: number[];
}

/** Lo que se guarda (campo `mil` del bloque "defensa"). */
export interface MiliciaBlob {
  esc: EscMil[];
  q: number[];
  n: number;
  dr: number[];
}

/** La vista de una escuadra para el panel 🛡 (DefensaSlow.milicia). */
export interface EscMilVista {
  cabo: string;
  gente: { p: number; nombre: string; lazos: number }[];
  pa: number;
  paCabo: number;
  pr: number;
  es: number;
  fo: number;
  foCabo: number;
  mo: number;
  si: number;
  vu: number;
  vuCabo: number;
  grados: number[];
  lazos: number;
  propia: boolean;
}

export interface MiliciaVista {
  activa: boolean;
  esc: EscMilVista[];
  casa: { p: number; nombre: string }[];
  ninos: number;
  costo: string;
}

const nueva = (g: number[]): EscMil => ({ g, pa: -1, pr: -1, es: -1, fo: -1, mo: -1, si: -1, vu: -1, d: [0, 0, 0, 0] });

/** El grado (0..3) que dan los días practicados. */
export function gradoDeDias(d: number): number {
  let g = 0;
  for (const u of MILICIA.gradoDias) if (d >= u) g++;
  return g;
}

/** Los dos son pareja, familia o amigos (los lazos que sostienen). */
function hayLazo(sim: Sim, a: number, b: number): boolean {
  const k = (sim.people as unknown as { relationKind?: (a: number, b: number) => number } | null)?.relationKind?.(a, b) ?? 0;
  return k === 1 || k === 2 || k === 3;
}

export class Milicia {
  /** ¿Dio el jugador alguna orden de milicia? Hasta entonces nada se guarda y la batalla es la de antes. */
  activa = false;
  esc: EscMil[] = [];
  /** Los que se quedan en casa (no salen al campo). */
  q: number[] = [];
  /** Los niños: 0 adentro (como siempre), 1 al fondo. */
  n = 0;
  /** Los agentes que la milicia reclutó para el puesto o la ronda (se sueltan al pasar la amenaza). */
  dr: number[] = [];

  constructor(
    readonly sim: Sim,
    readonly st: SystemsState,
    readonly ctx: MiliciaCtx,
  ) {}

  private agenteDe(p: number): number {
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && ag.nameId[a] === p) return a;
    return -1;
  }

  /** Personas → agente vivo (una pasada). */
  private agentes(): Map<number, number> {
    const ag = this.sim.agents;
    const out = new Map<number, number>();
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) out.set(ag.nameId[a], a);
    return out;
  }

  /**
   * Lo que proponen los cabos con la guardia de hoy (puro): trozos de `tamEscuadra` en el orden de la guardia, los de
   * honda al final y en escuadra propia (como arma la batalla), hasta `MILICIA.escuadras`.
   */
  propuesta(): EscMil[] {
    const pa = this.agentes();
    const g = this.ctx.guardia().filter((p) => pa.has(p) && !this.q.includes(p));
    const honda = (p: number) => this.ctx.tiro(pa.get(p)!) === 2;
    const orden = [...g.filter((p) => !honda(p)), ...g.filter(honda)];
    const tam = Math.min(MILICIA.tamMax, tamEscuadra(orden.length, true));
    const out: EscMil[] = [];
    let cur: number[] = [];
    for (const p of orden) {
      if (cur.length >= tam || (honda(p) && cur.length && !honda(cur[0]))) {
        out.push(nueva(cur));
        cur = [];
      }
      cur.push(p);
    }
    if (cur.length) out.push(nueva(cur));
    // Más de las que caben: los últimos se suman a la más chica.
    while (out.length > MILICIA.escuadras) {
      const x = out.pop()!;
      for (const p of x.g) out.reduce((a, b) => (b.g.length < a.g.length ? b : a)).g.push(p);
    }
    return out;
  }

  /** Las escuadras de hoy: las guardadas o, sin milicia, las que propondrían los cabos. */
  escuadras(): EscMil[] {
    return this.activa ? this.esc : this.propuesta();
  }

  /** La primera orden: congela lo que proponen los cabos. */
  activar(): void {
    if (this.activa) return;
    this.esc = this.propuesta();
    this.activa = true;
  }

  /**
   * Cuadra las escuadras con la guardia (una vez por día y en cada orden): fuera los muertos y los que dejaron la
   * guardia; los nuevos de la guardia, a la escuadra más chica con lugar (o a una nueva).
   */
  cuadrar(): void {
    if (!this.activa) return;
    const pa = this.agentes();
    const g = new Set(this.ctx.guardia());
    for (const e of this.esc) e.g = e.g.filter((p) => pa.has(p) && g.has(p));
    this.q = this.q.filter((p) => pa.has(p) && g.has(p));
    const ya = new Set<number>([...this.q, ...this.esc.flatMap((e) => e.g)]);
    for (const p of this.ctx.guardia()) {
      if (ya.has(p) || !pa.has(p)) continue;
      let dest = this.esc.filter((e) => e.g.length < MILICIA.tamMax).sort((a, b) => a.g.length - b.g.length)[0];
      if (!dest && this.esc.length < MILICIA.escuadras) this.esc.push((dest = nueva([])));
      if (!dest) dest = this.esc.reduce((a, b) => (b.g.length < a.g.length ? b : a));
      dest.g.push(p);
      ya.add(p);
    }
    // Las vacías sin ajustes se van (las con ajustes quedan: el jugador puso algo en ellas).
    this.esc = this.esc.filter((e) => e.g.length || e.pa >= 0 || e.pr >= 0 || e.es >= 0 || e.fo >= 0 || e.mo >= 0 || e.si >= 0 || e.vu >= 0);
  }

  /** La orden `{type:"defensa", act:"mil", n, p, pos}`. Devuelve true si cambió algo. */
  orden(n: number | undefined, p: number | undefined, pos: number | undefined): boolean {
    if (typeof p !== "number" || !Number.isInteger(p)) return false;
    this.activar();
    this.cuadrar();
    const v = typeof pos === "number" && Number.isInteger(pos) ? pos : -1;
    if (p === CampoMil.Ninos) {
      this.n = v === 1 ? 1 : 0;
      return true;
    }
    if (p === CampoMil.Pasa) {
      // `pos`: la persona; `n`: la escuadra adonde va (−1: se queda en casa).
      const esta = this.esc.some((e) => e.g.includes(v)) || this.q.includes(v);
      if (!esta) return false;
      const dest = typeof n === "number" && n >= 0 && n < MILICIA.escuadras ? n : -1;
      if (dest >= 0 && dest >= this.esc.length) {
        if (dest !== this.esc.length) return false;
        this.esc.push(nueva([]));
      }
      for (const e of this.esc) e.g = e.g.filter((x) => x !== v);
      this.q = this.q.filter((x) => x !== v);
      if (dest < 0) this.q.push(v);
      else this.esc[dest].g.push(v);
      return true;
    }
    if (typeof n !== "number" || n < 0 || n >= this.esc.length) return false;
    const e = this.esc[n];
    switch (p) {
      case CampoMil.Papel:
        e.pa = v >= 0 && v <= Papel.Cuidadores ? v : -1;
        if (e.pa === Papel.Cuidadores) e.mo = -1;
        return true;
      case CampoMil.Practica:
        e.pr = v >= 0 && v <= 3 ? v : -1;
        return true;
      case CampoMil.Espera:
        e.es = v >= 0 && v <= Espera.Ronda ? v : -1;
        return true;
      case CampoMil.Forma:
        e.fo = v === 0 || v === 1 ? v : -1;
        return true;
      case CampoMil.Modo:
        e.mo = v >= 0 && v < MODOS_MIL ? v : -1;
        return true;
      case CampoMil.Sigue:
        e.si = v === 0 || v === 1 ? v : -1;
        return true;
      case CampoMil.Vuelve:
        e.vu = v >= 10 && v <= 100 ? v : -1;
        return true;
      case CampoMil.Cabo:
        Object.assign(e, { pa: -1, pr: -1, es: -1, fo: -1, mo: -1, si: -1, vu: -1 });
        return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ el día y la hora

  /** Una vez por día (después de la práctica de la guardia): lo que practica cada escuadra y lo que se olvida. */
  dia(): void {
    if (!this.activa) return;
    this.cuadrar();
    const sim = this.sim;
    const dia = Math.floor(sim.tick / DAY);
    const pa = this.agentes();
    for (const e of this.esc) {
      if (e.pr >= 0 && e.g.length) {
        const pres = e.g.filter((p) => pa.has(p) && !this.ctx.herido(p));
        if (pres.length * 2 >= e.g.length) {
          const antes = gradoDeDias(e.d[e.pr]);
          e.d[e.pr]++;
          for (const p of pres) this.ctx.descansa(p, MILICIA.practicaHoras, MILICIA_TX.descanso(MILICIA_TX.practica[e.pr]));
          const g = gradoDeDias(e.d[e.pr]);
          if (g > antes) sim.say(MILICIA_TX.practicaron(sim.names[e.g[0]] ?? "?", MILICIA_TX.practica[e.pr], g));
        }
      }
      // Lo que no se practica se olvida de a poco.
      if (dia % MILICIA.olvidoDias === 0) for (let k = 0; k < 4; k++) if (k !== e.pr && e.d[k] > 0) e.d[k]--;
    }
  }

  /** Las casillas de la ronda: cuatro puntos a `rondaRadio` de la boca, en la superficie (caminables). */
  private puntosRonda(boca: number): number[] {
    const m = this.sim.map;
    const x = m.xOf(boca), y = m.yOf(boca), r = MILICIA.rondaRadio;
    const out: number[] = [];
    for (const [dx, dy] of [[r, 0], [0, r], [-r, 0], [0, -r]]) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= m.w || yy >= m.h) continue;
      const s = this.sim.freeSpotsNear(xx, yy, 0, 1);
      if (s.length) out.push(s[0]);
    }
    return out;
  }

  /**
   * Una vez por hora: con una amenaza a la vista y sin choque, las escuadras de puesto esperan al pie de la boca y las
   * de ronda dan vueltas arriba (con la boca cerrada, también al pie). Sin amenaza, vuelven a lo suyo.
   */
  hora(): void {
    if (!this.activa) return;
    const sim = this.sim;
    const ex = this.st.extra;
    const ag = sim.agents;
    const amenaza = this.ctx.amenaza() && !this.ctx.choque();
    const boca = this.ctx.boca();
    if (!amenaza || boca < 0) {
      if (!this.ctx.choque()) this.soltar();
      return;
    }
    const m = sim.map;
    const P = m.w * m.h;
    const pie = boca % P + P < m.size ? (boca % P) + P : boca;
    const ronda = this.ctx.cerrada() ? [] : this.puntosRonda(boca);
    const pf = pathfinderOf(sim);
    const pa = this.agentes();
    const quieren = new Set<number>();
    const hora = Math.floor(sim.tick / HORA);
    for (const e of this.esc) {
      if (e.es !== Espera.Puesto && e.es !== Espera.Ronda) continue;
      e.g.forEach((p, k) => {
        const a = pa.get(p);
        if (a === undefined || this.ctx.herido(p)) return;
        quieren.add(a);
        if (ex.drafted[a] !== 1) {
          ex.drafted[a] = 1;
          if (!this.dr.includes(a)) this.dr.push(a);
        }
        if (!this.dr.includes(a)) return; // reclutado por otro (el jugador): no se toca
        const dest = e.es === Espera.Ronda && ronda.length ? ronda[(hora + k) % ronda.length] : pie;
        if (ag.activity[a] === Activity.Walking || ag.pos[a] === dest || dest < 0 || !m.walkable(dest)) return;
        if (e.es === Espera.Puesto && Math.abs(m.xOf(ag.pos[a]) - m.xOf(dest)) + Math.abs(m.yOf(ag.pos[a]) - m.yOf(dest)) <= 2 && m.zOf(ag.pos[a]) === m.zOf(dest)) return;
        if (ag.activity[a] === Activity.Sleeping) ag.activity[a] = Activity.Idle;
        const camino = pf ? pf.path(ag.pos[a], dest, 20000) : null;
        if (camino && camino.length) {
          ex.setPath(a, camino, dest);
          ag.activity[a] = Activity.Walking;
        }
      });
    }
    // Los que ya no esperan (cambió el ajuste o dejaron la escuadra) vuelven a lo suyo.
    for (const a of [...this.dr]) if (!quieren.has(a)) this.soltarUno(a);
  }

  private soltarUno(a: number): void {
    const ex = this.st.extra;
    if (a < this.sim.agents.count) {
      ex.drafted[a] = 0;
      if (this.sim.agents.activity[a] !== Activity.Dead) ex.clearPath(a);
    }
    this.dr = this.dr.filter((x) => x !== a);
  }

  /** Suelta a todos los que la milicia reclutó. */
  soltar(): void {
    for (const a of [...this.dr]) this.soltarUno(a);
  }

  /**
   * Los niños al fondo (al cerrar las bocas y al empezar una batalla): a la casilla caminable más honda y lejos de la
   * boca a la que lleguen; descansan allí mientras dura (no los mueve nada más).
   */
  ninosAlFondo(): number {
    if (!this.activa || this.n !== 1) return 0;
    const sim = this.sim;
    const m = sim.map;
    const boca = this.ctx.boca();
    if (boca < 0 || m.d < 2) return 0;
    const pf = pathfinderOf(sim);
    const bx = m.xOf(boca), by = m.yOf(boca);
    const ag = sim.agents;
    const pe = sim.people;
    const ninos: number[] = [];
    for (let a = 0; a < ag.count; a++)
      if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && (pe?.lifeStage?.(ag.nameId[a]) ?? 1) === 0) ninos.push(a);
    if (!ninos.length) return 0;
    // La casilla: del nivel más hondo con algo caminable que alcancen, la más lejos de la boca (en el plano).
    const P = m.w * m.h;
    let dest = -1;
    for (let z = m.d - 1; z >= 1 && dest < 0; z--) {
      let best = -1, bd = -1;
      for (let i = z * P; i < (z + 1) * P; i++) {
        if (!m.walkable(i)) continue;
        const d = Math.abs(m.xOf(i) - bx) + Math.abs(m.yOf(i) - by);
        if (d > bd && (!pf || pf.reachable(ag.pos[ninos[0]], i))) {
          bd = d;
          best = i;
        }
      }
      dest = best;
    }
    if (dest < 0) return 0;
    const spots = sim.freeSpotsNear(m.xOf(dest), m.yOf(dest), m.zOf(dest), ninos.length);
    let k = 0;
    for (const a of ninos) {
      const s = spots.length ? spots[k++ % spots.length] : dest;
      if (pf && !pf.reachable(ag.pos[a], s)) continue;
      this.ctx.reubicar(a, s);
      this.ctx.descansa(ag.nameId[a], 12, MILICIA_TX.ninosFondo);
    }
    sim.say(MILICIA_TX.ninosFondo);
    return ninos.length;
  }

  // ------------------------------------------------------------------ la batalla

  /** ¿Se queda en casa esta persona (no sale al campo)? */
  seQueda(p: number): boolean {
    return this.activa && this.q.includes(p);
  }

  /** La escuadra de cada persona (para armar la batalla); null sin milicia. */
  grupos(): number[][] | null {
    return this.activa ? this.esc.map((e) => e.g) : null;
  }

  /** El ajuste de la escuadra `k` de la milicia para el motor. */
  ajuste(k: number): AjusteMil {
    const e = this.esc[k];
    return { pa: e.pa, fo: e.fo, mo: e.mo, vu: e.vu, si: e.si, g: e.d.map(gradoDeDias) };
  }

  /** Los lazos (pareja, familia, amistad) entre dos personas de la misma lista, de a dos (índices de la lista). */
  lazos(personas: readonly number[]): number[] {
    const out: number[] = [];
    for (let i = 0; i < personas.length; i++)
      for (let j = i + 1; j < personas.length; j++) if (personas[i] >= 0 && personas[j] >= 0 && hayLazo(this.sim, personas[i], personas[j])) out.push(i, j);
    return out;
  }

  /** Lo que el arma que prefiere un agente según el papel de su escuadra (forma de `Arma`, −1 ninguna). */
  prefiere(a: number): number {
    if (!this.activa || a < 0 || a >= this.sim.agents.count) return -1;
    const p = this.sim.agents.nameId[a];
    const e = this.esc.find((x) => x.g.includes(p));
    if (!e) return -1;
    switch (e.pa) {
      case Papel.Lanzas:
        return Arma.LanzaGuerra;
      case Papel.Honderos:
        return Arma.Honda;
      case Papel.Golpe:
      case Papel.Zapadores:
        return Arma.Maza;
    }
    return -1;
  }

  // ------------------------------------------------------------------ vista y guardado

  /** Horas de trabajo por día que se lleva la práctica propia y cuántos practican. */
  costo(): { horas: number; gente: number } {
    let gente = 0;
    for (const e of this.escuadras()) if (e.pr >= 0) gente += e.g.length;
    return { horas: gente * MILICIA.practicaHoras, gente };
  }

  /** Lo que muestra el panel 🛡 (solo lee). */
  vista(): MiliciaVista {
    const sim = this.sim;
    const pa = this.agentes();
    const nom = (p: number) => sim.names[p] ?? "Alguien";
    const esc = this.escuadras().map((e): EscMilVista => {
      // Lo del cabo: el papel por las armas de la mayoría (como el plan de la batalla).
      let hon = 0, lan = 0;
      for (const p of e.g) {
        const a = pa.get(p);
        const t = a === undefined ? 0 : this.ctx.tiro(a);
        if (t === 2) hon++;
        else if (t === 1) lan++;
      }
      const tot = Math.max(1, e.g.length);
      const paCabo = hon * 2 >= tot ? Papel.Honderos : lan * 2 >= tot ? Papel.Lanzas : Papel.Escudos;
      const pap = e.pa >= 0 ? e.pa : paCabo;
      const lz = this.lazos(e.g);
      const cuenta = new Map<number, number>();
      for (const i of lz) cuenta.set(e.g[i], (cuenta.get(e.g[i]) ?? 0) + 1);
      return {
        cabo: e.g.length ? nom(e.g[0]) : "—",
        gente: e.g.map((p) => ({ p, nombre: nom(p), lazos: cuenta.get(p) ?? 0 })),
        pa: e.pa,
        paCabo,
        pr: e.pr,
        es: e.es,
        fo: e.fo,
        foCabo: pap === Papel.Escudos || pap === Papel.Lanzas ? 1 : 0,
        mo: e.mo,
        si: e.si,
        vu: e.vu,
        vuCabo: -1,
        grados: e.d.map(gradoDeDias),
        lazos: lz.length / 2,
        propia: e.pa >= 0 || e.pr >= 0 || e.es >= 0 || e.fo >= 0 || e.mo >= 0 || e.si >= 0 || e.vu >= 0,
      };
    });
    const c = this.costo();
    return { activa: this.activa, esc, casa: this.q.map((p) => ({ p, nombre: nom(p) })), ninos: this.n, costo: MILICIA_TX.costo(c.horas, c.gente) };
  }

  blob(): MiliciaBlob | null {
    if (!this.activa) return null;
    return { esc: this.esc, q: this.q, n: this.n, dr: this.dr.map((a) => this.sim.agents.nameId[a]) };
  }

  restore(d: MiliciaBlob | null | undefined): void {
    if (!d || !Array.isArray(d.esc)) return;
    this.activa = true;
    this.esc = d.esc.map((e) => ({ ...nueva([]), ...e, d: Array.isArray(e.d) && e.d.length === 4 ? e.d.slice() : [0, 0, 0, 0] }));
    this.q = Array.isArray(d.q) ? d.q.slice() : [];
    this.n = d.n === 1 ? 1 : 0;
    this.dr = [];
    for (const p of Array.isArray(d.dr) ? d.dr : []) {
      const a = this.agenteDe(p);
      if (a >= 0) this.dr.push(a);
    }
  }
}
