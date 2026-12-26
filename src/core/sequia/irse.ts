/**
 * Sequías con historia, parte 2: "Apretarse y después irse" (diseño aprobado por David el 2026-12-26, "Sí, las cinco";
 * decisión "Sequías, parte 2" en docs/decisiones.md). Lo que hace la gente cuando la sequía sigue, por pasos, como en
 * las hambrunas de verdad (Malí 1983-85, México 1452-54): primero comen menos, después algunos se van por un tiempo con
 * quien todavía tiene comida, y con la lluvia muchos vuelven, no todos.
 *
 *  1. Apretarse. Si la comida guardada alcanza para menos de `racion` días (comiendo como siempre), la carta "Poco para
 *     tantos" propone media ración hasta que llueva (sola, si nadie contesta). Con media ración cada enano aguanta
 *     RACION_EXTRA de hambre más antes de comer (needs.ts `comerExtra`): come cada día y medio o dos, y anda de peor
 *     ánimo. La lluvia la termina.
 *  2. Irse. Si sigue y la comida alcanza para menos de `irse` días, un grupo (unos jóvenes o una familia, por turnos)
 *     decide irse con un clan amigo (decisión 2: se van solos). La carta lo dice con su plazo y deja pedirles que se
 *     queden; si se quedan siguen comiendo de lo guardado y no se vuelve a pedir en `quedan` días. Entre un grupo y
 *     otro pasan `pausa` días. Si el que queda no es ningún adulto, se van todos: la colonia se vacía ("se_fueron" en
 *     historia/caida.ts, con la sequía como motivo).
 *     - Calmo: además, con la olla vacía, quien ya lleva días sin comer se va con los suyos antes de morir de hambre
 *       (`ultimo`): lo normal es vaciarse, no morir.
 *     - Clásico: no hay salida de último momento: quien espera demasiado puede morir de hambre.
 *     - Desquiciado: igual que clásico, con menos tiempo para decidir (el plazo es de un día y se van más tarde).
 *  3. Volver. Con la lluvia, cada grupo decide: vuelve siempre si dejó parientes en la colonia; si no, la mitad más o
 *     menos (hash puro). Vuelven unos días después, con su carta; los que no, quedan en la crónica.
 *
 * Todo en el hilo de la sequía de la crónica ("sequia:racion", "sequia:se_fue", "sequia:quedan", "sequia:volvio",
 * "sequia:no_volvio", con n = tick de inicio). Sin azar de la partida (hashes puros). El estado va en el bloque
 * "sequia" (FORMAT 2, campo `i`), que nace con la primera sequía: sin sequía nada cambia.
 */
import type { Sim } from "../sim";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { worldOf } from "../world";
import { systemsState } from "../systems";
import { eventsOf } from "../events";
import { addMoodThought } from "../events/effects";
import { sacarDelMapa } from "../eras";
import { People } from "../people/people";
import { ADULT_AGE, DETAIL_CAP } from "../people/life";
import { SEQUIA_HORIZONTE_DIAS } from "../systems/seasons";
import { IRSE, RACION, VOLVER, nombresGrupo, duraTexto, type Grupo } from "../../content/sequia";
import type { DificultadId } from "../../content/dificultad";
import type { Sequia, SequiaActiva } from ".";

const DAY = TICKS_PER_DAY;

/** Hambre de más que se aguanta antes de comer con media ración (HUNGER_EAT = 120 por día): come cada 1,5 a 2 días. */
export const RACION_EXTRA = 30;
/** Lo que come cada uno con media ración, para la cuenta de los días (% de una ración por día). */
export const RACION_BOCAS_PCT = 60;
/** Ánimo de la media ración (se renueva cada día mientras dura). */
export const RACION_ANIMO = -3;
/** Días hasta volver a proponer la media ración si se dijo que no. */
export const RACION_REPREGUNTA = 15;
/** Calmo: hambre desde la que alguien con la olla vacía se va con los suyos (muere a 255; sube +1 cada 2 a 4 pasadas). */
export const ULTIMO_HAMBRE = 160;
/** Calmo: la salida de último momento sigue estos días después de la lluvia (los huertos tardan en volver). */
export const ULTIMO_TRAS_LLUVIA = 30;
/** Días después de la lluvia en que vuelve cada grupo: desde, más hasta (hash). */
export const VUELTA_DIAS = [3, 8] as const;
/** % de los grupos sin parientes en la colonia que vuelven (los que dejaron parientes vuelven siempre). */
export const VUELVE_PCT = 50;

/** Por modo: días de comida para la media ración y para irse, plazo de la carta, pausa entre grupos, días tras quedarse. */
export interface ModoIrse {
  racion: number;
  irse: number;
  plazo: number;
  pausa: number;
  quedan: number;
  /** ¿Con la olla vacía se van antes de morir de hambre? (solo calmo) */
  ultimo: boolean;
}

export const IRSE_POR_MODO: Record<DificultadId, ModoIrse> = {
  calmo: { racion: 40, irse: 20, plazo: 2, pausa: 5, quedan: 6, ultimo: true },
  clasico: { racion: 30, irse: 12, plazo: 2, pausa: 6, quedan: 8, ultimo: false },
  caotico: { racion: 25, irse: 8, plazo: 1, pausa: 5, quedan: 8, ultimo: false },
};

/** Un grupo que se fue: personas, clan, cuándo, de qué sequía, cuándo decide volver, si vuelve y en qué quedó. */
interface Ida {
  p: number[];
  c: number;
  t: number;
  t0: number;
  /** Tick en que vuelve (o en que se sabe que no vuelve); −1 mientras no llueve. */
  v: number;
  /** 1: vuelve; 0: se queda allá. */
  r: 0 | 1;
  /** 0: afuera; 1: volvió; 2: se quedó allá. */
  e: 0 | 1 | 2;
}

/** El grupo que quiere irse, con su carta y el tick en que se va si nadie lo detiene. */
interface Pend {
  p: number[];
  c: number;
  card: number;
  t: number;
}

/** Lo que se guarda (campo `i` del bloque "sequia"). */
export interface IrseSaved {
  r: number;
  rc: number;
  rn: number;
  u: number;
  q: number;
  n: number;
  pe: [number[], number, number, number] | null;
  id: [number[], number, number, number, number, number, number][];
  /** Parte 5 (FORMAT 5): tick en que empezó la media ración en curso (−1). */
  rd?: number;
}

export class Irse {
  /** 1 mientras dura la media ración. */
  racion = 0;
  /** Parte 5: tick en que empezó la media ración en curso (−1: no hay). Lo lee `Males.hambriento`. */
  racionDesde = -1;
  /** Carta de la media ración sin contestar (−1: ninguna). */
  racionCard = -1;
  /** Tick en que se dijo que no a la media ración (−1: nunca). */
  racionNo = -1;
  /** Tick en que se fue el último grupo. */
  ultIda = -1;
  /** Hasta este tick no se vuelve a pedir irse (se quedaron cuando se lo pidieron). */
  quedanHasta = -1;
  /** Grupos que quisieron irse (turno: jóvenes primero, después una familia). */
  n = 0;
  pend: Pend | null = null;
  idas: Ida[] = [];

  constructor(readonly sq: Sequia) {}

  private get sim(): Sim {
    return this.sq.sim;
  }

  get modo(): ModoIrse {
    return IRSE_POR_MODO[this.sq.modo] ?? IRSE_POR_MODO.clasico;
  }

  /** ¿Hay algo que guardar? (sin nada, el bloque es el de la parte 1 con el FORMAT nuevo) */
  vacio(): boolean {
    return !this.racion && this.racionCard < 0 && this.racionNo < 0 && this.ultIda < 0 && this.quedanHasta < 0 && !this.n && !this.pend && !this.idas.length;
  }

  /** Personas afuera por la sequía (para la pantalla y las pruebas). */
  afuera(): number[] {
    return this.idas.filter((i) => i.e === 0).flatMap((i) => i.p);
  }

  /** Pone el hambre de la media ración en los sistemas (al empezar, al terminar y al cargar). */
  private aplicarRacion(): void {
    const st = systemsState(this.sim);
    if (st) {
      st.comerExtra = this.racion ? RACION_EXTRA : 0;
      st.racionDesde = this.racion ? this.racionDesde : -1;
    }
  }

  /** Parte 5, para pruebas y la demo: la colonia va a media ración desde el tick `desde` (como si se hubiera elegido). */
  forzarRacion(desde: number): void {
    this.racion = 1;
    this.racionDesde = desde;
    this.aplicarRacion();
  }

  /** Días de comida al ritmo de hoy (con media ración, si la hay). */
  dias(conRacion = !!this.racion): number {
    return this.sq.diasDeComida(SEQUIA_HORIZONTE_DIAS, conRacion ? RACION_BOCAS_PCT : 100);
  }

  /** Cada día, al empezar (desde Sequia.dia, después de la sequía). */
  dia(): void {
    const sim = this.sim;
    const tick = sim.tick;
    if (sim.agents.alive > 0) this.volver();
    if (sim.agents.alive <= 0) return;
    const act = this.sq.act;
    const m = this.modo;
    if (m.ultimo && sim.stock.food <= 0 && (act || (this.sq.lluvia >= 0 && tick - this.sq.lluvia < ULTIMO_TRAS_LLUVIA * DAY))) this.ultimos();
    if (!act || sim.agents.alive <= 0) return;
    if (this.racion) this.animoRacion();
    // 1. Apretarse.
    if (!this.racion && this.racionCard < 0 && (this.racionNo < 0 || tick - this.racionNo >= RACION_REPREGUNTA * DAY)) {
      const d = this.dias(false);
      if (d < m.racion) this.proponerRacion(d, d >= SEQUIA_HORIZONTE_DIAS);
    }
    // 2. Irse: el que ya dijo, se va al cumplirse el plazo.
    const pe = this.pend;
    if (pe) {
      if (tick >= pe.t) this.irDelPend();
      return;
    }
    if (this.ultIda >= 0 && tick - this.ultIda < m.pausa * DAY) return;
    if (tick < this.quedanHasta) return;
    const d = this.dias();
    if (d >= m.irse) return;
    const g = this.grupo(this.n % 2 === 0 ? "jovenes" : "familia");
    if (!g.length) return;
    this.n++;
    const clan = this.clanAmigo();
    const gr = this.nombrar(g);
    const card = sim.addCard({
      source: "sequia:irse",
      title: IRSE.titulo(gr),
      text: IRSE.texto(gr, clan.nombre, duraTexto(d, false), m.plazo <= 1),
      options: [...IRSE.opciones],
      auto: 0,
      gravity: "mala",
      cause: IRSE.causa(duraTexto(d, false)),
      personId: g[0],
    });
    this.pend = { p: g, c: clan.c, card, t: tick + m.plazo * DAY };
  }

  private proponerRacion(d: number, mas: boolean): void {
    const dura = duraTexto(d, mas);
    this.racionCard = this.sim.addCard({
      source: "sequia:racion",
      title: RACION.titulo,
      text: RACION.texto(dura),
      options: [...RACION.opciones],
      auto: 0,
      gravity: "mala",
      cause: RACION.causa(dura),
    });
  }

  /** Respuesta a una carta (o la que se eligió sola). */
  onChoose(card: number, option: number): void {
    const sim = this.sim;
    const t0 = this.sq.act?.t0 ?? -1;
    if (card === this.racionCard) {
      this.racionCard = -1;
      if (!this.sq.act) return;
      if (option === 0) {
        this.racion = 1;
        this.racionDesde = sim.tick;
        this.aplicarRacion();
        this.animoRacion();
        sim.say(RACION.si);
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "sequia:racion", n: t0, x: RACION.cronica[this.sq.hist.length % RACION.cronica.length] });
      } else {
        this.racionNo = sim.tick;
        sim.say(RACION.no);
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "sequia:racion_no", n: t0, x: RACION.cronicaNo });
      }
      return;
    }
    const pe = this.pend;
    if (!pe || card !== pe.card) return;
    if (option === 0) {
      this.irDelPend();
      return;
    }
    // Se quedan: siguen comiendo de lo guardado; no se vuelve a pedir en unos días.
    this.pend = null;
    this.quedanHasta = sim.tick + this.modo.quedan * DAY;
    const quedan = this.enMapa(pe.p);
    if (!quedan.length) return;
    const g = this.nombrar(quedan);
    sim.say(IRSE.quedan(g));
    const ctx = eventsOf(sim)?.ctx;
    if (ctx) for (const p of quedan) addMoodThought(ctx, p, IRSE.animoQuedan, -3, this.modo.quedan * DAY);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: quedan[0], s: "sequia:quedan", n: t0, x: IRSE.cronicaQuedan(g) });
  }

  private irDelPend(): void {
    const pe = this.pend;
    if (!pe) return;
    this.pend = null;
    if (pe.card >= 0) this.sim.cards = this.sim.cards.filter((c) => c.id !== pe.card);
    const g = this.enMapa(pe.p);
    if (g.length) this.irse(this.completar(g), pe.c, false);
  }

  /** Calmo: con la olla vacía, quien ya lleva días sin comer se va con los suyos antes de morir de hambre. */
  private ultimos(): void {
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count && ag.alive > 0; a++) {
      if (ag.tier[a] === Tier.Free || ag.activity[a] === Activity.Dead || ag.hunger[a] < ULTIMO_HAMBRE) continue;
      const g = this.completar(this.familiaDe(ag.nameId[a]));
      if (g.length) this.irse(g, this.clanAmigo().c, true);
    }
  }

  /** Se van: salen del mapa con el clan, con su carta y su hecho en el hilo de la sequía. */
  private irse(g: number[], clan: number, ultimo: boolean): void {
    const sim = this.sim;
    const pe = sim.people instanceof People ? sim.people : null;
    const ag = sim.agents;
    const idos: number[] = [];
    const gr = this.nombrar(g);
    for (const p of g) {
      const a = this.agenteDe(p);
      const co = pe ? pe.lifeStage(p) : 1;
      if (sacarDelMapa(sim, a, clan, co === 0 ? 0 : co === 2 ? 2 : 1)) idos.push(p);
    }
    if (!idos.length) return;
    // Si hay un grupo pendiente con alguno de estos, se cae.
    if (this.pend && this.pend.p.some((p) => idos.includes(p))) {
      const c = this.pend.card;
      this.pend = null;
      sim.cards = sim.cards.filter((k) => k.id !== c);
    }
    const t0 = this.sq.act?.t0 ?? this.sq.hist[this.sq.hist.length - 1]?.[0] ?? sim.tick;
    this.idas.push({ p: idos, c: clan, t: sim.tick, t0, v: -1, r: 0, e: 0 });
    this.ultIda = sim.tick;
    eventsOf(sim)?.ctx.metrics.refresh(true);
    const nombre = this.clanNombre(clan);
    const todos = ag.alive <= 0;
    const x = todos ? IRSE.cronicaTodos(nombre) : ultimo ? IRSE.cronicaUltimos(gr, nombre) : IRSE.cronica[this.idas.length % IRSE.cronica.length](gr, nombre);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: todos ? 3 : 2, a: idos[0], s: "sequia:se_fue", n: t0, x });
    sim.say(IRSE.barra(gr, nombre));
    sim.addCard({
      source: "sequia:se_fue",
      title: todos ? IRSE.todosTitulo : IRSE.seVanTitulo(nombre),
      text: todos ? IRSE.todos(nombre) : ultimo ? IRSE.ultimos(gr, nombre) : IRSE.seVan(gr, nombre),
      options: [],
      gravity: todos ? "amenaza" : "mala",
      cause: ultimo ? IRSE.ultimosCausa : IRSE.seVanCausa,
      personId: idos[0],
    });
  }

  /** Con la lluvia (oyente de Sequia.alTerminar): se cae la media ración y cada grupo decide si vuelve. */
  alLlover(_a: SequiaActiva): void {
    const sim = this.sim;
    if (this.racion) {
      this.racion = 0;
      this.racionDesde = -1;
      this.aplicarRacion();
    }
    for (const c of [this.racionCard, this.pend?.card ?? -1]) if (c >= 0) sim.cards = sim.cards.filter((k) => k.id !== c);
    this.racionCard = -1;
    this.pend = null;
    this.quedanHasta = -1;
    for (const i of this.idas) {
      if (i.e !== 0 || i.v >= 0) continue;
      const h = hash(sim.seed, i.p[0], i.t);
      i.r = this.parientesEnMapa(i.p) || h % 100 < VUELVE_PCT ? 1 : 0;
      i.v = sim.tick + (VUELTA_DIAS[0] + ((h >>> 8) % (VUELTA_DIAS[1] + 1))) * DAY;
    }
  }

  /** Los que vuelven, el día que les toca; los que no, quedan en la crónica ese mismo día. */
  private volver(): void {
    const sim = this.sim;
    const tick = sim.tick;
    for (const i of this.idas) {
      if (i.e !== 0 || i.v < 0 || tick < i.v) continue;
      const pe = sim.people instanceof People ? sim.people : null;
      const vivos = i.p.filter((p) => !pe || !pe.dead[p]);
      const nombre = this.clanNombre(i.c);
      const gr = this.nombrar(vivos);
      if (!i.r || !vivos.length) {
        i.e = 2;
        if (vivos.length) sim.cronica?.record({ t: tick, k: HechoTipo.Otro, i: 2, a: vivos[0], s: "sequia:no_volvio", n: i.t0, x: VOLVER.cronicaNo(gr, nombre) });
        continue;
      }
      i.e = 1;
      const spots = sim.freeSpotsNear(sim.map.w >> 1, 1, 0, vivos.length);
      const w = worldOf(sim);
      const ctx = eventsOf(sim)?.ctx;
      let n0 = 0;
      for (let a = 0; a < sim.agents.count; a++) if (sim.agents.tier[a] === Tier.Detailed && sim.agents.activity[a] !== Activity.Dead) n0++;
      vivos.forEach((p, k) => {
        sim.agents.add(spots[k % Math.max(1, spots.length)] ?? 0, p, n0++ >= DETAIL_CAP ? Tier.Simple : Tier.Detailed);
        const co = pe ? pe.lifeStage(p) : 1;
        const b = i.c * 3 + (co === 0 ? 0 : co === 2 ? 2 : 1);
        if (w && i.c >= 0 && w.pop[b] > 0) w.pop[b]--;
        if (ctx) addMoodThought(ctx, p, VOLVER.animo, 4, 8 * DAY);
      });
      ctx?.metrics.refresh(true);
      sim.cronica?.record({ t: tick, k: HechoTipo.Otro, i: 2, a: vivos[0], s: "sequia:volvio", n: i.t0, x: VOLVER.cronica(gr, nombre) });
      sim.say(VOLVER.barra(gr));
      sim.addCard({ source: "sequia:volvio", title: VOLVER.titulo(gr), text: VOLVER.texto(gr, nombre), options: [], gravity: "buena", cause: VOLVER.causa, personId: vivos[0] });
    }
  }

  private animoRacion(): void {
    const ctx = eventsOf(this.sim)?.ctx;
    if (!ctx) return;
    for (const p of this.enMapaTodos()) addMoodThought(ctx, p, RACION.animo, RACION_ANIMO, 2 * DAY);
  }

  // ------------------------------------------------------------------ quiénes

  private agenteDe(p: number): number {
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) if (ag.nameId[a] === p && ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) return a;
    return -1;
  }

  /** Personas en el mapa (vivas), en orden de agente. */
  private enMapaTodos(): number[] {
    const ag = this.sim.agents;
    const out: number[] = [];
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) out.push(ag.nameId[a]);
    return out;
  }

  private enMapa(ps: readonly number[]): number[] {
    const s = new Set(this.enMapaTodos());
    return ps.filter((p) => s.has(p));
  }

  private edad(p: number): number {
    const pe = this.sim.people instanceof People ? this.sim.people : null;
    return pe ? pe.ageOf(p) : 30;
  }

  /** Una persona con su pareja y sus hijos niños que están en el mapa (si es niño, la familia de sus padres). */
  private familiaDe(p: number): number[] {
    const pe = this.sim.people instanceof People ? this.sim.people : null;
    if (!pe) return [p];
    const mapa = new Set(this.enMapaTodos());
    let cab = p;
    if (this.edad(p) < ADULT_AGE) {
      const l = pe.lineage(p);
      cab = [l.mother, l.father].find((q) => q >= 0 && mapa.has(q)) ?? p;
    }
    const out = new Set<number>([cab, p]);
    const par = pe.livingPartner(cab);
    if (par >= 0 && mapa.has(par)) out.add(par);
    for (const q of [cab, par]) if (q >= 0) for (const h of pe.childrenOf(q)) if (mapa.has(h) && this.edad(h) < ADULT_AGE) out.add(h);
    return [...out].sort((a, b) => a - b);
  }

  /**
   * El grupo que se va: "jovenes" (dos o tres adultos jóvenes sin hijos niños en el mapa) o "familia" (la más grande con
   * hijos niños). Si no hay del tipo pedido, el otro; si no, los dos adultos más jóvenes.
   */
  private grupo(tipo: "jovenes" | "familia"): number[] {
    const pe = this.sim.people instanceof People ? this.sim.people : null;
    const todos = this.enMapaTodos();
    const adultos = todos.filter((p) => this.edad(p) >= ADULT_AGE).sort((a, b) => this.edad(a) - this.edad(b) || a - b);
    const conHijos = (p: number) => this.familiaDe(p).some((q) => this.edad(q) < ADULT_AGE);
    const jovenes = () => {
      const libres = adultos.filter((p) => (!pe || pe.lifeStage(p) === 1) && !conHijos(p));
      return libres.slice(0, todos.length > 12 ? 3 : 2).sort((a, b) => a - b);
    };
    const familia = () => {
      let best: number[] = [];
      for (const p of adultos) {
        if (!conHijos(p)) continue;
        const f = this.familiaDe(p);
        if (f.length > best.length || (f.length === best.length && f[0] < (best[0] ?? Infinity))) best = f;
      }
      return best;
    };
    let g = tipo === "jovenes" ? jovenes() : familia();
    if (!g.length) g = tipo === "jovenes" ? familia() : jovenes();
    if (!g.length) g = adultos.slice(0, 2).sort((a, b) => a - b);
    return this.completar(g);
  }

  /** Si después de irse no queda ningún adulto en el mapa, se van todos (nadie deja solos a los niños). */
  private completar(g: number[]): number[] {
    const set = new Set(g);
    const quedan = this.enMapaTodos().filter((p) => !set.has(p));
    if (!quedan.some((p) => this.edad(p) >= ADULT_AGE)) return [...g, ...quedan].sort((a, b) => a - b);
    return g;
  }

  /** ¿Alguno del grupo dejó en el mapa a su pareja, un padre o un hijo? */
  private parientesEnMapa(ps: readonly number[]): boolean {
    const pe = this.sim.people instanceof People ? this.sim.people : null;
    if (!pe) return false;
    const mapa = this.enMapaTodos();
    return ps.some((p) => mapa.some((q) => q !== p && (pe.livingPartner(p) === q || pe.isKin(p, q))));
  }

  private nombrar(ps: readonly number[]): Grupo {
    const ad: string[] = [];
    let ninos = 0;
    for (const p of ps) {
      if (this.edad(p) < ADULT_AGE) ninos++;
      else ad.push((this.sim.names[p] ?? "Alguien").split(" ")[0]);
    }
    return nombresGrupo(ad, ninos);
  }

  /**
   * El clan con el que se van: vivo, no enemistado y cerca, mejor si es amigo y si en su región no hay sequía (la gente
   * va adonde todavía hay comida). Sin mundo o sin clanes, "otro clan".
   */
  private clanAmigo(): { c: number; nombre: string } {
    const w = worldOf(this.sim);
    if (!w) return { c: -1, nombre: IRSE.aOtroLado };
    const world = w.world;
    let best = -1;
    let bs = -Infinity;
    for (const c of world.clans) {
      if (w.gone[c.id]) continue;
      const rel = w.relation[c.id];
      const d = w.distance(c);
      const seco = this.sq.enRegion(world.region[c.y * world.w + c.x] ?? -1);
      const s = (rel < -30 ? -1000 : 0) + rel - 4 * d - (seco ? 200 : 0);
      if (s > bs) (bs = s), (best = c.id);
    }
    return best < 0 ? { c: -1, nombre: IRSE.aOtroLado } : { c: best, nombre: this.clanNombre(best) };
  }

  private clanNombre(c: number): string {
    const w = worldOf(this.sim);
    const k = c >= 0 ? w?.world.clans[c] : undefined;
    return k ? `los ${k.name}` : IRSE.aOtroLado;
  }

  // ------------------------------------------------------------------ guardado

  guardar(): IrseSaved {
    return {
      r: this.racion,
      rc: this.racionCard,
      rn: this.racionNo,
      u: this.ultIda,
      q: this.quedanHasta,
      n: this.n,
      pe: this.pend ? [this.pend.p.slice(), this.pend.c, this.pend.card, this.pend.t] : null,
      id: this.idas.map((i) => [i.p.slice(), i.c, i.t, i.t0, i.v, i.r, i.e]),
      ...(this.racion ? { rd: this.racionDesde } : {}),
    };
  }

  cargar(o: IrseSaved | undefined): void {
    if (o) {
      this.racion = o.r ? 1 : 0;
      // Antes del FORMAT 5 no se guardaba cuándo empezó: cuenta desde que se carga.
      this.racionDesde = this.racion ? (typeof o.rd === "number" ? o.rd : this.sim.tick) : -1;
      this.racionCard = o.rc;
      this.racionNo = o.rn;
      this.ultIda = o.u;
      this.quedanHasta = o.q;
      this.n = o.n;
      this.pend = o.pe ? { p: o.pe[0].slice(), c: o.pe[1], card: o.pe[2], t: o.pe[3] } : null;
      this.idas = o.id.map((x) => ({ p: x[0].slice(), c: x[1], t: x[2], t0: x[3], v: x[4], r: x[5] ? 1 : 0, e: (x[6] === 1 ? 1 : x[6] === 2 ? 2 : 0) as 0 | 1 | 2 }));
    }
    this.aplicarRacion();
  }
}

function hash(seed: number, a: number, b: number): number {
  let h = Math.imul((seed ^ 0x1e5e7) >>> 0, 0x9e3779b1) ^ Math.imul(a + 1, 0x85ebca6b) ^ Math.imul(b + 7, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}
