/**
 * Fase 7, tramo 1, "Sociedad" ("Fase 7, tramos: cómo entra la sociedad" en docs/diseno.md; decisión "Fase 7, tramo 1"
 * en docs/decisiones.md). Cuatro cosas que nacen del estado, ninguna programada como evento fijo:
 *
 *  - LO SUYO: bancales (de quien los cuida 10 días), pozos (de quien los cavó) y nasas (de quien las tendió), y las
 *    piezas con nombre de la 6g por el contrato `ObjetosConDueno`. Al morir el dueño se heredan (pareja, hijo mayor
 *    adulto, hermano); si dos tienen causa (la sangre y quien lo trabajaba, o la pareja y un hijo de otra unión) hay
 *    PLEITO: una carta que no pausa, que decide la Voz si el jugador no elige.
 *  - LA VOZ: quien habla por todos sale del respeto (lo que opinan de él los adultos), el Trato social, los años y los
 *    valores parecidos a los del clan. Su RESPALDO se arma de causas que se leen. Al morir, sucesión, con DISPUTA si el
 *    segundo queda cerca; con el respaldo por el suelo, desafío. Pide con causa (su parte, castigar al que rompió la
 *    ronda) como mucho una vez por estación.
 *  - LA RONDA DEL AGUA: si el agua aprieta dos días seguidos (sed, o una cuenca de la que beben baja o seca), la
 *    colonia arma tres turnos; quien no espera el suyo deja agravio. Sin ronda, peleas en la orilla.
 *  - BANDOS: tres o más que comparten un valor fuerte y tienen algo contra la Voz; y "Los de {nombre}" tras una
 *    disputa de sucesión. Restan respaldo.
 *
 * Ganchos (sin reescribir otros módulos): el ánimo suma por `People.moodHook` (encadenado al de los eventos); la
 * opinión cambia con `People.adjustOpinion`; quién cavó el pozo o tendió la nasa se sabe envolviendo
 * `AguaObras.completePozo/completeNasa` de la instancia; los bancales y su cuidador se leen de `huertosOf`.
 *
 * COSTO: un sistema por día. Respeto O(adultos × MAX_RELATIONS), lo suyo O(bancales + cosas), ronda O(adultos), bandos
 * cada 5 días O(adultos × valores). El ánimo: una búsqueda en un Map por persona. Azar: solo la ronda y las peleas
 * (flujo "sociedad"). Estado en el bloque "sociedad" (JSON, FORMAT 1) que entra en stateHash; una partida vieja sin
 * bloque empieza sin Voz y la elige en su primer día.
 */
import type { Sim, Command } from "../sim";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR, SEASONS, dateOf } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { People, MAX_RELATIONS } from "../people/people";
import { F, V, VALUES, NUM_VALUES, NUM_FACETS, VALUE_SHOWN, TRAIT_LOW, TRAIT_HIGH } from "../people/data";
import type { Reason } from "../people/api";
import { aguaOf, LOW_PCT } from "../systems/agua";
import { huertosOf } from "../systems/huertos";
import { obrasOf } from "../systems/obras";
import {
  CosaTipo,
  Causa,
  COSA_NOMBRE,
  causaTexto,
  first,
  PRETENSION,
  VOZ,
  RESPALDO,
  PEDIDO,
  HERENCIA,
  ANIMO,
  AGRAVIO,
  RONDA,
  BANDO_VALOR,
  BANDO,
} from "../../content/sociedad";

export const SOCIEDAD_BLOB = "sociedad";
const FORMAT = 1;
const PERIOD = TICKS_PER_DAY;
const OFFSET = TICKS_PER_DAY - 733;
const SOCIAL = 6;
/** Días de cuidado que hacen suyo un bancal (y que dan causa a otro que lo trabaje). */
export const CUIDA_DIAS = 10;
/** Día desde el que el corro elige a quién escuchar. */
export const VOZ_DIA = 3;
/** El segundo disputa la sucesión si llega a este % del peso del primero (la sangre, al menor). */
export const DISPUTA_PCT = 85;
export const DISPUTA_SANGRE_PCT = 60;
/** Desafío: respaldo bajo este % tantos días seguidos y un rival con DESAFIO_PCT del peso. Uno por año. */
export const DESAFIO_RESPALDO = 30;
export const DESAFIO_DIAS = 5;
export const DESAFIO_PCT = 80;
/** Ronda del agua: días apretando para armarla, días holgados para levantarla, adultos mínimos. */
export const RONDA_APRIETA = 2;
export const RONDA_HOLGADO = 5;
export const RONDA_ADULTOS = 4;
const RONDA_TURNOS = 3;
/** Probabilidad (ppm por persona sin turno y día) de romper la ronda, antes de rasgos y sed. */
export const ROMPE_PPM = 20_000;
/** Probabilidad (ppm por día) de una pelea en la orilla si aprieta y no hay ronda. */
export const PELEA_PPM = 250_000;
const BANDO_MIN = 3;
const BANDO_CADA = 5;
const AGRAVIO_TICKS = 2 * TICKS_PER_YEAR;
const RECIENTE = 5 * TICKS_PER_DAY;

/** Contrato con la elaboración (6g): las piezas con nombre tienen dueño y se heredan. */
export interface ObjetosConDueno {
  /** Nació una pieza con nombre: queda de su autor (persona). `nombre` para la ficha y la crónica. */
  pieza(id: number, autor: number, nombre: string): void;
  /** La pieza se rompió, se vendió o se fundió: deja de tener dueño. */
  quitar(id: number): void;
  /** Dueño actual (persona) o -1 (de todos o no registrada). */
  duenoDe(id: number): number;
}

interface Cosa {
  /** Id estable (las cartas de pleito lo nombran). */
  id: number;
  t: CosaTipo;
  /** Casilla (bancal: una casilla suya; pozo, nasa) o id de la pieza. */
  pos: number;
  /** Dueño (persona) o -1 = de todos. */
  d: number;
  c: Causa;
  desde: number;
  /** Días de cuidado por persona: hasta tres [persona, días] (el que menos, sale). */
  u: [number, number][];
  n?: string;
}

interface Agravio {
  de: number;
  contra: number;
  m: string;
  hasta: number;
}

interface AnimoTemp {
  l: string;
  v: number;
  u: number;
}

interface Temp {
  id: keyof typeof RESPALDO;
  v: number;
  u: number;
}

interface Bando {
  /** "v{valor}{+|-}" o "s{persona}". */
  k: string;
  m: number[];
  desde: number;
  /** Fecha en que dejó de cumplir (para disolverlo con margen) o -1. */
  flojo: number;
}

type Pendiente =
  | { tipo: "suc"; card: number; a: number; b: number; ca: string; cb: string; auto: number; muerto: number }
  | { tipo: "her"; card: number; cosa: number; a: number; b: number; ca: string; cb: string; muerto: number; voz: boolean }
  | { tipo: "parte"; card: number; raciones: number }
  | { tipo: "castigo"; card: number; quien: number; victima: number };

interface Ronda {
  on: boolean;
  desde: number;
  aprieta: number;
  holgado: number;
  /** [quien rompió, víctima, tick]. */
  rotas: [number, number, number][];
  primera: boolean;
}

export interface SociedadStats {
  herencias: number;
  pleitos: number;
  sucesiones: number;
  disputas: number;
  desafios: number;
  rondas: number;
  rupturas: number;
  peleas: number;
  bandos: number;
  pedidos: number;
}

// ------------------------------------------------------------------ lo que ve la pantalla

export interface CausaView {
  label: string;
  value: number;
}

export interface PersonaRef {
  id: number;
  name: string;
  /** Colono (para abrir su ficha) o -1. */
  agent: number;
}

export interface SociedadView {
  voz: (PersonaRef & { desde: string; respaldo: number; causas: CausaView[] }) | null;
  /** Por qué no hay Voz, o que se disputa. */
  sinVoz?: string;
  ronda: string;
  bandos: { nombre: string; porque: string; miembros: PersonaRef[] }[];
  cosas: { conDueno: number; deTodos: number; lista: { que: string; dueno: string }[] };
  hechos: { pleitos: number; disputas: number; herencias: number; rupturas: number };
}

export interface PersonaSociedad {
  rol?: string;
  suyo: string[];
  bando?: string;
  agravios: string[];
}

const modules = new WeakMap<Sim, Sociedad>();

export function sociedadOf(sim: Sim): Sociedad | undefined {
  return modules.get(sim);
}

const fecha = (tick: number): string => {
  const d = dateOf(tick);
  return `el día ${d.day} de ${SEASONS[d.season]}${d.year > 1 ? ` del año ${d.year}` : ""}`;
};

export class Sociedad implements ObjetosConDueno {
  voz = -1;
  vozDesde = -1;
  /** 0 sin pleito, 1 disputa de sucesión, 2 desafío. */
  vozVia = 0;
  vozSuelo = false;
  bajoDias = 0;
  ultimoDesafio = -TICKS_PER_YEAR;
  ultimoPedido = -TICKS_PER_SEASON;
  ultimaParte = -TICKS_PER_YEAR;
  temps: Temp[] = [];
  cosas: Cosa[] = [];
  nextCosa = 1;
  agravios: Agravio[] = [];
  animo = new Map<number, AnimoTemp[]>();
  pend: Pendiente[] = [];
  ronda: Ronda = { on: false, desde: -1, aprieta: 0, holgado: 0, rotas: [], primera: false };
  bandos: Bando[] = [];
  stats: SociedadStats = { herencias: 0, pleitos: 0, sucesiones: 0, disputas: 0, desafios: 0, rondas: 0, rupturas: 0, peleas: 0, bandos: 0, pedidos: 0 };
  /** Sube con cada cambio que ve la pantalla. */
  version = 0;

  constructor(private readonly sim: Sim) {}

  private get pe(): People | null {
    return this.sim.people instanceof People ? this.sim.people : null;
  }

  private name(p: number): string {
    return this.sim.names[p] ?? "Alguien";
  }

  /** ¿Persona viva con colono? */
  private vivo(p: number): boolean {
    const pe = this.pe;
    if (!pe || p < 0 || p >= pe.count || pe.dead[p] || pe.deathTick[p] > 0) return false;
    const a = pe.agentOf[p];
    const ag = this.sim.agents;
    return a >= 0 && a < ag.count && ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead && ag.nameId[a] === p;
  }

  private adulto(p: number): boolean {
    return this.vivo(p) && (this.pe!.lifeStage(p) ?? 1) !== 0;
  }

  /** Adultos N0 vivos, en orden de persona. */
  adultos(): number[] {
    const ag = this.sim.agents;
    const pe = this.pe;
    if (!pe) return [];
    ag.tierLists();
    const out: number[] = [];
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead) continue;
      const p = ag.nameId[a];
      if (p >= 0 && p < pe.count && !pe.dead[p] && pe.deathTick[p] === 0 && pe.lifeStage(p) !== 0) out.push(p);
    }
    return out.sort((x, y) => x - y);
  }

  private facet(p: number, f: number): number {
    return this.pe!.facet[p * NUM_FACETS + f];
  }

  private valor(p: number, v: number): number {
    const pe = this.pe!;
    return pe.value[p * NUM_VALUES + v];
  }

  // ---------------------------------------------------------------- respeto y peso

  /** Respeto medio de los adultos hacia cada uno (−100..100), en un Map. */
  private respetos(adultos: number[]): Map<number, number> {
    const pe = this.pe!;
    const set = new Set(adultos);
    const sum = new Map<number, number>();
    for (const q of adultos) {
      const base = q * MAX_RELATIONS;
      for (let k = 0; k < MAX_RELATIONS; k++) {
        const o = pe.relO[base + k] - 1;
        if (o < 0 || o === q || !set.has(o)) continue;
        sum.set(o, (sum.get(o) ?? 0) + pe.relOp[base + k]);
      }
    }
    const n = Math.max(1, adultos.length - 1);
    const out = new Map<number, number>();
    for (const p of adultos) out.set(p, Math.trunc((sum.get(p) ?? 0) / n));
    return out;
  }

  /** Peso de una persona para hablar por todos, y qué pesa más. Siempre ≥ 1. */
  private peso(p: number, resp: Map<number, number>): { w: number; porque: string } {
    const pe = this.pe!;
    const r = (resp.get(p) ?? 0) * 2;
    const t = pe.skillLevel(p, SOCIAL) * 3;
    const años = pe.ageOf(p) >= 50 ? (pe.culture[V.tradicion] > 0 ? 20 : 10) : 0;
    let af = 0;
    for (let v = 0; v < NUM_VALUES; v++) af += pe.culture[v] * this.valor(p, v);
    af = Math.max(-30, Math.min(30, Math.trunc(af / 100)));
    const parts: [number, string][] = [
      [r, VOZ.porque.respeto],
      [t, VOZ.porque.trato],
      [años, VOZ.porque.años],
      [af, VOZ.porque.valores],
    ];
    parts.sort((x, y) => y[0] - x[0]);
    return { w: Math.max(1, 20 + r + t + años + af), porque: parts[0][1] };
  }

  /** Adultos que prefieren a x sobre y (por su opinión). */
  private apoyos(x: number, y: number, adultos: number[]): number {
    const pe = this.pe!;
    let n = 0;
    for (const q of adultos) if (q !== x && q !== y && pe.opinion(q, x) > pe.opinion(q, y)) n++;
    return n;
  }

  // ---------------------------------------------------------------- respaldo

  /** Respaldo de la Voz (0..100) y sus causas, de mayor a menor peso. Puro: leerlo no cambia la partida. */
  respaldo(): { total: number; causas: CausaView[] } {
    const sim = this.sim;
    const causas: CausaView[] = [{ label: RESPALDO.base, value: 50 }];
    if (this.voz < 0 || !this.pe) return { total: 0, causas: [] };
    const adultos = this.adultos();
    const pe = this.pe;
    let sum = 0;
    let n = 0;
    for (const q of adultos) {
      if (q === this.voz) continue;
      sum += pe.opinion(q, this.voz);
      n++;
    }
    const avg = n ? Math.trunc(sum / n / 2) : 0;
    const ap = Math.max(-25, Math.min(25, avg));
    if (ap) causas.push({ label: ap > 0 ? RESPALDO.aprecian : RESPALDO.noQuieren, value: ap });
    const alive = sim.agents.livingDetailed();
    if (alive > 0 && sim.stock.food < alive * 3) causas.push({ label: RESPALDO.hambre, value: -10 });
    if (aguaOf(sim)?.thirstView()) causas.push({ label: RESPALDO.sed, value: -5 });
    if (this.ronda.on) causas.push({ label: RESPALDO.ronda, value: 8 });
    if (obrasOf(sim)?.piden()) causas.push({ label: RESPALDO.piden, value: -3 });
    for (const b of this.bandos) if (this.enContra(b)) causas.push({ label: RESPALDO.bando(this.bandoNombre(b)), value: -6 });
    for (const t of this.temps) if (t.u > sim.tick) causas.push({ label: RESPALDO[t.id] as string, value: t.v });
    causas.sort((x, y) => Math.abs(y.value) - Math.abs(x.value) || x.label.localeCompare(y.label));
    let total = 0;
    for (const c of causas) total += c.value;
    return { total: Math.max(0, Math.min(100, total)), causas };
  }

  private temp(id: Temp["id"], v: number, dur: number): void {
    this.temps = this.temps.filter((t) => t.id !== id && t.u > this.sim.tick);
    this.temps.push({ id, v, u: this.sim.tick + dur });
  }

  // ---------------------------------------------------------------- ánimo (gancho)

  private animoAdd(p: number, l: string, v: number, dur: number): void {
    const list = (this.animo.get(p) ?? []).filter((x) => x.l !== l && x.u > this.sim.tick);
    list.push({ l, v, u: this.sim.tick + dur });
    this.animo.set(p, list);
  }

  /** Lo que la sociedad suma al ánimo (lo llama People.moodHook). */
  moodOf(p: number, tick: number, out?: Reason[]): number {
    let s = 0;
    const list = this.animo.get(p);
    if (list)
      for (const t of list) {
        if (t.u <= tick) continue;
        s += t.v;
        if (out) out.push({ label: t.l, value: t.v, untilTick: t.u });
      }
    if (p === this.voz && this.vozSuelo) {
      s -= 3;
      if (out) out.push({ label: ANIMO.sueloVoz, value: -3 });
    }
    return s;
  }

  private agraviar(de: number, contra: number, m: string, op: number): void {
    if (de === contra || de < 0 || contra < 0) return;
    this.pe?.adjustOpinion(de, contra, op);
    this.agravios = this.agravios.filter((g) => !(g.de === de && g.contra === contra) && g.hasta > this.sim.tick);
    this.agravios.push({ de, contra, m, hasta: this.sim.tick + AGRAVIO_TICKS });
  }

  private record(i: 1 | 2 | 3, s: string, x: string, a?: number, b?: number): void {
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i, ...(a !== undefined && a >= 0 ? { a } : {}), ...(b !== undefined && b >= 0 ? { b } : {}), s, x });
    this.version++;
  }

  // ---------------------------------------------------------------- el día

  run(): void {
    const sim = this.sim;
    const pe = this.pe;
    if (!pe) return;
    const tick = sim.tick;
    // Limpieza de lo vencido (en orden: el guardado y la huella no ven basura).
    this.temps = this.temps.filter((t) => t.u > tick);
    this.agravios = this.agravios.filter((g) => g.hasta > tick && this.vivo(g.de));
    for (const [p, list] of [...this.animo]) {
      const l = list.filter((x) => x.u > tick);
      if (l.length) this.animo.set(p, l);
      else this.animo.delete(p);
    }
    this.ronda.rotas = this.ronda.rotas.filter((r) => tick - r[2] < RECIENTE);
    // Cartas que se cayeron sin respuesta (tope de cartas): se resuelven solas.
    for (const pd of this.pend.slice()) if (!sim.cards.some((c) => c.id === pd.card)) this.resolver(pd, -1);
    const adultos = this.adultos();
    const resp = this.respetos(adultos);
    this.cosasDia();
    this.vozDia(adultos, resp);
    this.rondaDia(adultos);
    const day = Math.floor(tick / TICKS_PER_DAY);
    if (day % BANDO_CADA === 0) this.bandosDia(adultos);
    this.pedidosDia(adultos);
  }

  // ---------------------------------------------------------------- lo suyo

  private cosasDia(): void {
    const sim = this.sim;
    const hu = huertosOf(sim);
    // Bancales: el cuidador de hoy suma un día.
    if (hu) {
      const porBancal = new Map<number, Cosa>();
      this.cosas = this.cosas.filter((c) => {
        if (c.t !== CosaTipo.Bancal) return true;
        const b = hu.bancalAt(c.pos);
        if (b < 0 || porBancal.has(b)) return false; // ya no es bancal, o dos se juntaron: queda el primero
        porBancal.set(b, c);
        return true;
      });
      for (let b = 0; b < hu.bancales.length; b++) {
        const bc = hu.bancales[b];
        let c = porBancal.get(b);
        const carer = bc.carer;
        if (carer < 0 || bc.fallow || !this.adulto(carer)) continue;
        if (!c) {
          c = { id: this.nextCosa++, t: CosaTipo.Bancal, pos: bc.tiles[0], d: -1, c: Causa.Cuida, desde: -1, u: [] };
          this.cosas.push(c);
        }
        const e = c.u.find((x) => x[0] === carer);
        if (e) e[1]++;
        else {
          if (c.u.length >= 3) {
            c.u.sort((x, y) => y[1] - x[1] || x[0] - y[0]);
            c.u.pop();
          }
          c.u.push([carer, 1]);
        }
        const id = c.id;
        if (c.d < 0 && (e ? e[1] : 1) >= CUIDA_DIAS && !this.pend.some((p) => p.tipo === "her" && p.cosa === id)) {
          c.d = carer;
          c.c = Causa.Cuida;
          c.desde = sim.tick;
          this.version++;
        }
      }
    }
    // Pozos y nasas que ya no están.
    const ob = aguaOf(sim)?.obras;
    if (ob)
      this.cosas = this.cosas.filter(
        (c) => (c.t !== CosaTipo.Pozo || ob.pozos.some((p) => p.pos === c.pos)) && (c.t !== CosaTipo.Nasa || ob.nasas.some((n) => n.pos === c.pos)),
      );
    // Dueños muertos: herencia.
    for (const c of this.cosas.slice()) if (c.d >= 0 && !this.vivo(c.d)) this.heredar(c);
  }

  /** Lo hizo alguien (pozo, nasa, pieza): queda suyo. */
  hecho(t: CosaTipo, pos: number, autor: number, causa: Causa, nombre?: string): void {
    if (this.cosas.some((c) => c.t === t && c.pos === pos)) return;
    this.cosas.push({ id: this.nextCosa++, t, pos, d: autor, c: causa, desde: this.sim.tick, u: [], ...(nombre ? { n: nombre } : {}) });
    this.version++;
  }

  pieza(id: number, autor: number, nombre: string): void {
    this.hecho(CosaTipo.Objeto, id, autor, Causa.Hizo, nombre);
  }

  quitar(id: number): void {
    const n = this.cosas.length;
    this.cosas = this.cosas.filter((c) => !(c.t === CosaTipo.Objeto && c.pos === id));
    if (this.cosas.length !== n) this.version++;
  }

  duenoDe(id: number): number {
    return this.cosas.find((c) => c.t === CosaTipo.Objeto && c.pos === id)?.d ?? -1;
  }

  cosaNombre(c: Cosa): string {
    return c.t === CosaTipo.Objeto && c.n ? c.n : COSA_NOMBRE[c.t];
  }

  /** Herederos de p con su causa: pareja, hijos adultos (mayor primero), hermanos adultos. */
  private herederos(p: number): { id: number; causa: string }[] {
    const pe = this.pe!;
    const out: { id: number; causa: string }[] = [];
    const par = pe.livingPartner(p);
    if (par >= 0 && this.adulto(par)) out.push({ id: par, causa: PRETENSION.pareja });
    const hijos = pe
      .childrenOf(p)
      .filter((c) => this.adulto(c))
      .sort((x, y) => pe.ageOf(y) - pe.ageOf(x) || x - y);
    for (const h of hijos) {
      const deOtra = par >= 0 && pe.mother[h] !== par + 1 && pe.father[h] !== par + 1;
      out.push({ id: h, causa: deOtra ? PRETENSION.otraUnion(pe.sex[h] === 0) : PRETENSION.hijo(pe.sex[h] === 0) });
    }
    if (!out.length) {
      const m = pe.mother[p], f = pe.father[p];
      for (let q = 0; q < pe.count; q++) {
        if (q === p || !this.adulto(q)) continue;
        if ((m !== 0 && (pe.mother[q] === m || pe.father[q] === m)) || (f !== 0 && (pe.mother[q] === f || pe.father[q] === f)))
          out.push({ id: q, causa: PRETENSION.hermano(pe.sex[q] === 0) });
      }
    }
    return out;
  }

  private heredar(c: Cosa): void {
    const sim = this.sim;
    const muerto = c.d;
    const hs = this.herederos(muerto);
    const trab = c.u
      .filter((x) => x[0] !== muerto && x[1] >= CUIDA_DIAS && this.adulto(x[0]))
      .sort((x, y) => y[1] - x[1] || x[0] - y[0])
      .map((x) => x[0]);
    const cosa = this.cosaNombre(c);
    const N = this.name(muerto);
    const a = hs[0];
    let b: { id: number; causa: string } | undefined;
    if (a) {
      const w = trab.find((x) => x !== a.id);
      if (w !== undefined) b = { id: w, causa: PRETENSION.trabaja };
      else if (a.causa === PRETENSION.pareja) b = hs.find((h) => h.causa.includes("otra unión"));
    }
    c.u = c.u.filter((x) => x[0] !== muerto);
    if (a && b) {
      // Pleito: la carta espera; mientras, la cosa no es de nadie.
      c.d = -1;
      const voz = this.voz >= 0 && this.vivo(this.voz) && this.voz !== a.id && this.voz !== b.id ? this.voz : -1;
      const opts = [HERENCIA.opcion(first(this.name(a.id)), a.causa), HERENCIA.opcion(first(this.name(b.id)), b.causa)];
      if (voz >= 0) opts.push(HERENCIA.opcionVoz(first(this.name(voz))));
      const card = sim.addCard({
        title: HERENCIA.cartaTitulo(cosa),
        text: HERENCIA.cartaTexto(N, cosa, this.name(a.id), a.causa, this.name(b.id), b.causa, voz >= 0 ? this.name(voz) : null),
        options: opts,
        gravity: "neutra",
        cause: HERENCIA.cartaCausa,
        source: "sociedad:pleito",
        personId: a.id,
        auto: voz >= 0 ? 2 : 0,
      });
      this.pend.push({ tipo: "her", card, cosa: c.id, a: a.id, b: b.id, ca: a.causa, cb: b.causa, muerto, voz: voz >= 0 });
      this.stats.pleitos++;
      this.version++;
      return;
    }
    const to = a?.id ?? trab[0] ?? -1;
    if (to >= 0) {
      c.d = to;
      c.c = a ? Causa.Heredo : Causa.Cuida;
      c.desde = sim.tick;
      this.stats.herencias++;
      this.record(1, "sociedad:herencia", HERENCIA.cronicaHereda(this.name(to), cosa, N), to, muerto);
    } else {
      c.d = -1;
      c.desde = sim.tick;
      this.record(1, "sociedad:herencia", HERENCIA.cronicaTodos(cosa, N), muerto);
    }
  }

  /** Cómo falla la Voz un pleito entre la sangre (a) y el otro (b): 0 = a, 1 = b. */
  private falloVoz(voz: number, a: number, b: number, bTrabaja: boolean): number {
    if (voz < 0 || !this.vivo(voz)) return 0;
    const pe = this.pe!;
    if (bTrabaja && this.valor(voz, V.trabajo) >= VALUE_SHOWN && this.valor(voz, V.familia) < VALUE_SHOWN) return 1;
    if (this.valor(voz, V.familia) >= VALUE_SHOWN || this.valor(voz, V.tradicion) >= VALUE_SHOWN) return 0;
    return pe.opinion(voz, b) > pe.opinion(voz, a) ? 1 : 0;
  }

  private suyoDe(voz: number, p: number): boolean {
    const pe = this.pe!;
    return voz >= 0 && (pe.isKin(voz, p) || pe.livingPartner(voz) === p);
  }

  // ---------------------------------------------------------------- cartas

  /** Respuesta a una carta (orden "choose"); `opcion` −1 = se cayó sin respuesta (la opción sola). */
  choose(card: number, opcion: number): void {
    const pd = this.pend.find((p) => p.card === card);
    if (pd) this.resolver(pd, opcion);
  }

  private resolver(pd: Pendiente, opcion: number): void {
    const sim = this.sim;
    this.pend = this.pend.filter((p) => p !== pd);
    this.version++;
    if (pd.tipo === "suc") {
      const k = opcion < 0 ? pd.auto : opcion;
      let gana = k === 1 ? pd.b : pd.a;
      let pierde = gana === pd.a ? pd.b : pd.a;
      if (!this.vivo(gana)) [gana, pierde] = [pierde, gana];
      if (!this.vivo(gana)) return; // murieron los dos esperando: mañana se elige de nuevo
      this.ponerVoz(gana, 1);
      const adultos = this.adultos();
      const pe = this.pe!;
      const suyos = adultos.filter((q) => q !== gana && q !== pierde && pe.opinion(q, pierde) > pe.opinion(q, gana));
      for (const q of suyos) this.agraviar(q, gana, AGRAVIO.voz, -8);
      this.agraviar(pierde, gana, AGRAVIO.voz, -12);
      if (this.vivo(pierde)) this.animoAdd(pierde, ANIMO.perdioVoz, -6, 8 * TICKS_PER_DAY);
      if (suyos.length + 1 >= BANDO_MIN && this.vivo(pierde))
        this.nuevoBando({ k: `s${pierde}`, m: [pierde, ...suyos].sort((x, y) => x - y), desde: sim.tick, flojo: -1 });
      this.record(3, "sociedad:disputa", VOZ.cronicaDisputa(this.name(pd.muerto), this.name(pd.a), this.name(pd.b), this.name(gana)), gana, pierde);
      sim.say(VOZ.barra(first(this.name(gana))));
    } else if (pd.tipo === "her") {
      const c = this.cosas.find((k) => k.id === pd.cosa);
      if (!c) return;
      let k = opcion < 0 ? (pd.voz ? 2 : 0) : opcion;
      let porVoz = false;
      if (k === 2) {
        porVoz = true;
        k = this.falloVoz(this.voz, pd.a, pd.b, pd.cb === PRETENSION.trabaja);
      }
      let gana = k === 1 ? pd.b : pd.a;
      let pierde = gana === pd.a ? pd.b : pd.a;
      if (!this.vivo(gana)) [gana, pierde] = [pierde, gana];
      if (!this.vivo(gana)) {
        c.d = -1;
        return;
      }
      c.d = gana;
      c.c = Causa.Pleito;
      c.desde = sim.tick;
      const cosa = this.cosaNombre(c);
      if (this.vivo(pierde)) {
        this.agraviar(pierde, gana, AGRAVIO.pleito(cosa), -12);
        this.animoAdd(pierde, ANIMO.perdioPleito, -5, 5 * TICKS_PER_DAY);
      }
      if (porVoz && this.voz >= 0) {
        if (this.suyoDe(this.voz, gana)) this.temp("nepotismo", -8, TICKS_PER_YEAR);
        else this.temp("falloJusto", 4, TICKS_PER_SEASON);
        if (this.vivo(pierde)) this.agraviar(pierde, this.voz, AGRAVIO.pleito(cosa), -6);
      }
      this.record(2, "sociedad:pleito", HERENCIA.cronicaPleito(this.name(pd.a), this.name(pd.b), cosa, this.name(pd.muerto), this.name(gana)), gana, pierde);
    } else if (pd.tipo === "parte") {
      const voz = this.voz;
      if (voz < 0) return;
      if (opcion === 0 && sim.stock.food >= pd.raciones) {
        sim.stock.food -= pd.raciones;
        this.temp("comeAparte", -4, TICKS_PER_SEASON);
        this.animoAdd(voz, ANIMO.conParte, 4, 3 * TICKS_PER_DAY);
      } else this.animoAdd(voz, ANIMO.sinParte, -4, 3 * TICKS_PER_DAY);
    } else if (pd.tipo === "castigo") {
      const voz = this.voz;
      const k = opcion < 0 ? (voz >= 0 && this.valor(voz, V.ley) >= VALUE_SHOWN ? 0 : 1) : opcion;
      if (k === 0) {
        if (this.vivo(pd.quien)) {
          this.animoAdd(pd.quien, ANIMO.castigado, -6, 3 * TICKS_PER_DAY);
          if (voz >= 0) this.agraviar(pd.quien, voz, AGRAVIO.castigo, -15);
        }
        this.temp("castigo", 5, 15 * TICKS_PER_DAY);
      } else this.temp("rondaRota", -3, 10 * TICKS_PER_DAY);
    }
  }

  // ---------------------------------------------------------------- la Voz

  private ponerVoz(p: number, via: number): void {
    this.voz = p;
    this.vozDesde = this.sim.tick;
    this.vozVia = via;
    this.bajoDias = 0;
    this.temps = this.temps.filter((t) => t.id !== "nepotismo" && t.id !== "falloJusto" && t.id !== "comeAparte");
    this.temp(via === 0 ? "sinPleito" : "conPleito", via === 0 ? 10 : -5, TICKS_PER_YEAR);
    this.version++;
  }

  private vozDia(adultos: number[], resp: Map<number, number>): void {
    const sim = this.sim;
    const pe = this.pe!;
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    if (this.pend.some((p) => p.tipo === "suc")) return;
    if (this.voz >= 0 && !this.vivo(this.voz)) {
      const muerto = this.voz;
      this.voz = -1;
      this.version++;
      this.sucesion(muerto, adultos, resp);
      return;
    }
    if (this.voz < 0) {
      if (day < VOZ_DIA || adultos.length < 3) return;
      let best = -1;
      let bw = 0;
      let porque = "";
      for (const p of adultos) {
        const { w, porque: pq } = this.peso(p, resp);
        if (w > bw) {
          bw = w;
          best = p;
          porque = pq;
        }
      }
      if (best < 0) return;
      const hubo = this.stats.sucesiones > 0;
      this.ponerVoz(best, 0);
      this.stats.sucesiones++;
      this.record(2, "sociedad:voz", hubo ? VOZ.cronicaVacante(this.name(best)) : VOZ.cronicaPrimera(this.name(best), porque), best);
      sim.say(VOZ.barra(first(this.name(best))));
      return;
    }
    // El rango (tramo 1, solo pensamiento): ambicioso o vanidoso, sin lugar propio mientras otros lo tienen.
    const ob = obrasOf(sim);
    const va = pe.agentOf[this.voz];
    const altivo = this.facet(this.voz, F.ambicion) > TRAIT_HIGH || this.facet(this.voz, F.vanidad) > TRAIT_HIGH;
    let suelo = false;
    if (ob && altivo && va >= 0 && ob.camaDe(va) < 0) for (const q of adultos) if (q !== this.voz && pe.agentOf[q] >= 0 && ob.camaDe(pe.agentOf[q]) >= 0) suelo = true;
    if (suelo !== this.vozSuelo) {
      this.vozSuelo = suelo;
      this.version++;
    }
    // Desafío.
    const r = this.respaldo().total;
    this.bajoDias = r < DESAFIO_RESPALDO ? this.bajoDias + 1 : 0;
    // Los años: una Voz anciana con alguien que ya pesa más que ella también se disputa (una vez por año).
    const viejoVoz = pe.lifeStage(this.voz) === 2;
    if ((this.bajoDias < DESAFIO_DIAS && !viejoVoz) || sim.tick - this.ultimoDesafio < TICKS_PER_YEAR) return;
    const wv = this.peso(this.voz, resp).w;
    let rival = -1;
    let rw = 0;
    for (const p of adultos) {
      if (p === this.voz) continue;
      const w = this.peso(p, resp).w;
      if (w > rw) {
        rw = w;
        rival = p;
      }
    }
    if (rival < 0 || rw * 100 < wv * (this.bajoDias >= DESAFIO_DIAS ? DESAFIO_PCT : 100) || (this.bajoDias < DESAFIO_DIAS && rw <= wv)) return;
    this.ultimoDesafio = sim.tick;
    this.stats.desafios++;
    this.stats.disputas++;
    const viejo = this.voz;
    const conRival = this.apoyos(rival, viejo, adultos);
    const conVoz = this.apoyos(viejo, rival, adultos);
    sim.say(VOZ.desafioBarra(first(this.name(rival)), first(this.name(viejo))));
    const gana = conRival > conVoz ? rival : viejo;
    const pierde = gana === rival ? viejo : rival;
    if (gana === rival) {
      this.ponerVoz(rival, 2);
      this.animoAdd(viejo, ANIMO.perdioVoz, -8, 10 * TICKS_PER_DAY);
    } else this.ultimoDesafio = sim.tick + 2 * TICKS_PER_YEAR; // perdió el que desafió: tres años de calma
    this.agraviar(pierde, gana, AGRAVIO.voz, -12);
    this.record(gana === rival ? 3 : 2, "sociedad:desafio", VOZ.cronicaDesafio(this.name(viejo), this.name(rival), this.name(gana)), gana, pierde);
  }

  private sucesion(muerto: number, adultos: number[], resp: Map<number, number>): void {
    const sim = this.sim;
    const pe = this.pe!;
    const ranked = adultos
      .map((p) => ({ p, ...this.peso(p, resp) }))
      .sort((x, y) => y.w - x.w || x.p - y.p);
    if (!ranked.length) return;
    const A = ranked[0];
    // La sangre: si el clan respeta la tradición, el hijo mayor adulto de la Voz también pide hablar.
    let B = ranked[1];
    let sangre = false;
    if (pe.culture[V.tradicion] >= 10) {
      const hijo = pe
        .childrenOf(muerto)
        .filter((c) => this.adulto(c) && c !== A.p)
        .sort((x, y) => pe.ageOf(y) - pe.ageOf(x) || x - y)[0];
      if (hijo !== undefined && !pe.childrenOf(muerto).includes(A.p)) {
        const h = ranked.find((r) => r.p === hijo);
        if (h && h.w * 100 >= A.w * DISPUTA_SANGRE_PCT) {
          B = h;
          sangre = true;
        }
      }
    }
    const disputa = !!B && (sangre || B.w * 100 >= A.w * DISPUTA_PCT) && this.apoyos(B.p, A.p, adultos) >= 1;
    this.stats.sucesiones++;
    if (!disputa) {
      this.ponerVoz(A.p, 0);
      this.record(2, "sociedad:voz", VOZ.cronicaSucede(this.name(A.p), this.name(muerto)), A.p, muerto);
      sim.say(VOZ.barra(first(this.name(A.p))));
      return;
    }
    this.stats.disputas++;
    const ca = VOZ.causaRespeto;
    const cb = sangre ? VOZ.causaSangre(first(this.name(muerto))) : VOZ.causaRespeto;
    const trad = pe.culture[V.tradicion] > 0;
    let auto: number;
    let costumbre: string;
    if (trad && sangre) {
      auto = 1;
      costumbre = VOZ.costumbreSangre;
    } else if (trad) {
      auto = pe.ageOf(B.p) > pe.ageOf(A.p) ? 1 : 0;
      costumbre = VOZ.costumbreMayor;
    } else {
      auto = this.apoyos(B.p, A.p, adultos) > this.apoyos(A.p, B.p, adultos) ? 1 : 0;
      costumbre = VOZ.costumbreApoyo;
    }
    const card = sim.addCard({
      title: VOZ.cartaTitulo,
      text: VOZ.cartaTexto(this.name(muerto), this.name(A.p), ca, this.name(B.p), cb, costumbre),
      options: [VOZ.opcion(first(this.name(A.p)), ca), VOZ.opcion(first(this.name(B.p)), cb)],
      gravity: "neutra",
      cause: VOZ.cartaCausa,
      source: "sociedad:sucesion",
      personId: A.p,
      auto,
    });
    this.pend.push({ tipo: "suc", card, a: A.p, b: B.p, ca, cb, auto, muerto });
  }

  // ---------------------------------------------------------------- pedidos de la Voz

  private pedidosDia(adultos: number[]): void {
    const sim = this.sim;
    const voz = this.voz;
    if (voz < 0 || !this.vivo(voz) || this.pend.some((p) => p.tipo === "parte" || p.tipo === "castigo")) return;
    if (sim.tick - this.ultimoPedido < TICKS_PER_SEASON || sim.tick - this.vozDesde < 5 * TICKS_PER_DAY) return;
    const name = first(this.name(voz));
    const rota = this.ronda.rotas.find((r) => r[0] !== voz && this.vivo(r[0]));
    const ley = this.valor(voz, V.ley) >= VALUE_SHOWN;
    if (rota && (ley || this.facet(voz, F.colera) > TRAIT_HIGH)) {
      const card = sim.addCard({
        title: PEDIDO.castigoTitulo,
        text: PEDIDO.castigoTexto(name, first(this.name(rota[0])), first(this.name(rota[1]))),
        options: [...PEDIDO.castigoOpciones],
        gravity: "neutra",
        cause: PEDIDO.castigoCausa(ley ? PEDIDO.castigoPorque.ley : PEDIDO.castigoPorque.colera),
        source: "sociedad:castigo",
        personId: voz,
        auto: ley ? 0 : 1,
      });
      this.pend.push({ tipo: "castigo", card, quien: rota[0], victima: rota[1] });
      this.ultimoPedido = sim.tick;
      this.stats.pedidos++;
      this.version++;
      return;
    }
    const alive = Math.max(1, adultos.length);
    const avaro = this.facet(voz, F.generosidad) < TRAIT_LOW;
    const amb = this.facet(voz, F.ambicion) > TRAIT_HIGH;
    const rico = this.valor(voz, V.riqueza) >= VALUE_SHOWN;
    if ((avaro || amb || rico) && sim.tick - this.ultimaParte >= 2 * TICKS_PER_YEAR && sim.stock.food >= sim.agents.livingDetailed() * 10) {
      const raciones = Math.max(2, Math.ceil(alive / 2));
      const porque = avaro ? PEDIDO.partePorque.avaro : amb ? PEDIDO.partePorque.ambicioso : PEDIDO.partePorque.riqueza;
      const card = sim.addCard({
        title: PEDIDO.parteTitulo,
        text: PEDIDO.parteTexto(name, raciones, porque),
        options: [...PEDIDO.parteOpciones],
        gravity: "neutra",
        cause: `${name}: ${porque}.`,
        source: "sociedad:parte",
        personId: voz,
        auto: 1,
      });
      this.pend.push({ tipo: "parte", card, raciones });
      this.ultimoPedido = sim.tick;
      this.ultimaParte = sim.tick;
      this.stats.pedidos++;
      this.version++;
    }
  }

  // ---------------------------------------------------------------- la ronda del agua

  /** ¿El agua aprieta? Alguien tiene sed, o una cuenca de la que beben está baja o seca. Puro. */
  aprieta(): boolean {
    const aq = aguaOf(this.sim);
    if (!aq) return false;
    if (aq.thirstView()) return true;
    for (let b = 0; b < aq.n; b++) {
      if (aq.drinkers[b] <= 0 || aq.cap[b] <= 0) continue;
      if (aq.dry[b] || (aq.level[b] * 100) / aq.cap[b] < LOW_PCT) return true;
    }
    return false;
  }

  /** Adultos con turno hoy (de los tres turnos, uno por día). */
  turnoHoy(adultos: number[]): number[] {
    const day = Math.floor(this.sim.tick / TICKS_PER_DAY);
    return adultos.filter((_, i) => i % RONDA_TURNOS === day % RONDA_TURNOS);
  }

  private rondaDia(adultos: number[]): void {
    const sim = this.sim;
    const r = this.ronda;
    const tight = this.aprieta();
    r.aprieta = tight ? r.aprieta + 1 : 0;
    r.holgado = tight ? 0 : r.holgado + 1;
    if (r.on && r.holgado >= RONDA_HOLGADO) {
      r.on = false;
      this.record(1, "sociedad:ronda", RONDA.levanta);
      sim.say(RONDA.levanta);
      return;
    }
    if (!r.on && r.aprieta >= RONDA_APRIETA && adultos.length >= RONDA_ADULTOS) {
      r.on = true;
      r.desde = sim.tick;
      this.stats.rondas++;
      const quien = this.voz >= 0 && this.vivo(this.voz) ? this.name(this.voz) : "";
      if (!r.primera) {
        r.primera = true;
        this.record(2, "sociedad:ronda", quien ? RONDA.cronicaPrimera(quien) : RONDA.cronica, this.voz);
      } else this.record(1, "sociedad:ronda", RONDA.cronica, this.voz);
      sim.say(quien ? RONDA.barra(first(quien)) : RONDA.barraSinVoz);
      return;
    }
    if (!tight || adultos.length < 2) return;
    const rng = sim.stream("sociedad");
    const aq = aguaOf(sim);
    const pe = this.pe!;
    if (!r.on) {
      if (rng.int(1_000_000) >= PELEA_PPM) return;
      const i = rng.int(adultos.length);
      const j = (i + 1 + rng.int(adultos.length - 1)) % adultos.length;
      const a = adultos[i], b = adultos[j];
      pe.adjustOpinion(a, b, -6);
      pe.adjustOpinion(b, a, -6);
      this.animoAdd(a, ANIMO.peleaAgua, -3, TICKS_PER_DAY);
      this.animoAdd(b, ANIMO.peleaAgua, -3, TICKS_PER_DAY);
      this.stats.peleas++;
      sim.say(RONDA.pelea(first(this.name(a)), first(this.name(b))));
      return;
    }
    const turno = this.turnoHoy(adultos);
    if (!turno.length) return;
    const enTurno = new Set(turno);
    for (const p of adultos) {
      if (enTurno.has(p)) continue;
      let ppm = ROMPE_PPM;
      const a = pe.agentOf[p];
      if (aq && a >= 0 && a < aq.thirst.length && aq.thirst[a] > 0) ppm *= 2;
      if (this.facet(p, F.templanza) < TRAIT_LOW) ppm *= 2;
      const ley = this.valor(p, V.ley);
      if (ley <= -VALUE_SHOWN) ppm *= 2;
      else if (ley >= VALUE_SHOWN) ppm = Math.trunc(ppm / 3);
      if (rng.int(1_000_000) >= ppm) continue;
      const v = turno[rng.int(turno.length)];
      this.agraviar(v, p, AGRAVIO.turno, -10);
      this.animoAdd(v, ANIMO.sinTurno, -4, 2 * TICKS_PER_DAY);
      r.rotas.push([p, v, sim.tick]);
      this.stats.rupturas++;
      const t = RONDA.rompe(this.name(p), this.name(v));
      this.record(1, "sociedad:rompe", t, p, v);
      sim.say(RONDA.rompe(first(this.name(p)), first(this.name(v))));
      break; // una por día
    }
  }

  // ---------------------------------------------------------------- bandos

  private contraVoz(p: number): boolean {
    const voz = this.voz;
    if (voz < 0 || p === voz) return false;
    return this.pe!.opinion(p, voz) < -10 || this.agravios.some((g) => g.de === p && g.contra === voz);
  }

  private enContra(b: Bando): boolean {
    if (this.voz < 0 || b.m.includes(this.voz)) return false;
    if (b.k.startsWith("s")) return true;
    const v = Number(b.k.slice(1, -1));
    const s = b.k.endsWith("+") ? 1 : -1;
    return this.valor(this.voz, v) * s <= -VALUE_SHOWN || b.m.filter((p) => this.contraVoz(p)).length >= 2;
  }

  bandoNombre(b: Bando): string {
    if (b.k.startsWith("s")) return BANDO.deNombre(first(this.name(Number(b.k.slice(1)))));
    const v = Number(b.k.slice(1, -1));
    return BANDO_VALOR[v]?.[b.k.endsWith("+") ? 0 : 1] ?? "Un bando";
  }

  bandoPorque(b: Bando): string {
    if (b.k.startsWith("s")) return BANDO.porqueSucesion(first(this.name(Number(b.k.slice(1)))), this.voz >= 0 ? first(this.name(this.voz)) : "quien habla");
    const v = Number(b.k.slice(1, -1));
    const s = b.k.endsWith("+") ? 1 : -1;
    const def = VALUES[v];
    const comparten = s > 0 ? def.pos : def.neg;
    const alreves = this.voz >= 0 && this.valor(this.voz, v) * s <= -VALUE_SHOWN;
    return BANDO.porqueValor(comparten, alreves ? "alreves" : "agravio");
  }

  private nuevoBando(b: Bando): void {
    if (this.bandos.some((x) => x.k === b.k)) return;
    this.bandos.push(b);
    this.stats.bandos++;
    const nombres = b.m.slice(0, 4).map((p) => first(this.name(p)));
    const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}` : nombres[0];
    this.record(2, "sociedad:bando", BANDO.cronicaNace(this.bandoNombre(b), lista + (b.m.length > 4 ? " entre otros" : "")), b.m[0]);
  }

  private bandosDia(adultos: number[]): void {
    const sim = this.sim;
    // Los de valor.
    const want = new Map<string, number[]>();
    for (let v = 0; v < NUM_VALUES; v++)
      for (const s of [1, -1]) {
        const m = adultos.filter((p) => this.valor(p, v) * s >= VALUE_SHOWN);
        if (m.length < BANDO_MIN) continue;
        const k = `v${v}${s > 0 ? "+" : "-"}`;
        const vozAlReves = this.voz >= 0 && !m.includes(this.voz) && this.valor(this.voz, v) * s <= -VALUE_SHOWN;
        if (vozAlReves || m.filter((p) => this.contraVoz(p)).length >= 2) want.set(k, m);
      }
    // Los de una disputa: siguen mientras vive su candidato y le quedan al menos tres.
    for (const b of this.bandos)
      if (b.k.startsWith("s")) {
        const c = Number(b.k.slice(1));
        const m = b.m.filter((p) => adultos.includes(p));
        if (this.vivo(c) && m.length >= BANDO_MIN && c !== this.voz) want.set(b.k, m);
      }
    // Como mucho tres de valor a la vez: los más grandes.
    const val = [...want.entries()].filter(([k]) => k.startsWith("v")).sort((x, y) => y[1].length - x[1].length || x[0].localeCompare(y[0]));
    const keep = new Set([...val.slice(0, 3).map(([k]) => k), ...[...want.keys()].filter((k) => k.startsWith("s"))]);
    for (const b of this.bandos.slice()) {
      if (keep.has(b.k)) {
        b.m = want.get(b.k)!;
        b.flojo = -1;
      } else if (b.flojo < 0) b.flojo = sim.tick;
      else if (sim.tick - b.flojo >= 2 * BANDO_CADA * TICKS_PER_DAY) {
        this.bandos = this.bandos.filter((x) => x !== b);
        this.record(1, "sociedad:bando", BANDO.cronicaFin(this.bandoNombre(b)), b.m[0]);
      }
    }
    for (const k of [...keep].sort()) if (!this.bandos.some((b) => b.k === k)) this.nuevoBando({ k, m: want.get(k)!, desde: sim.tick, flojo: -1 });
    this.version++;
  }

  // ---------------------------------------------------------------- vistas

  view(): SociedadView {
    const sim = this.sim;
    const pe = this.pe;
    const ref = (p: number): PersonaRef => ({ id: p, name: this.name(p), agent: pe && p < pe.count && this.vivo(p) ? pe.agentOf[p] : -1 });
    let voz: SociedadView["voz"] = null;
    let sinVoz: string | undefined;
    if (this.voz >= 0) {
      const r = this.respaldo();
      voz = { ...ref(this.voz), desde: VOZ.desde(fecha(this.vozDesde)), respaldo: r.total, causas: r.causas };
    } else sinVoz = this.pend.some((p) => p.tipo === "suc") ? VOZ.vacante : VOZ.nadie;
    const adultos = this.adultos();
    let ronda: string;
    if (this.ronda.on) {
      const dias = Math.max(1, Math.floor((sim.tick - this.ronda.desde) / TICKS_PER_DAY));
      const t = this.turnoHoy(adultos).map((p) => first(this.name(p)));
      ronda = RONDA.panelActiva(dias, t.length ? t.join(", ") : "nadie");
    } else ronda = this.aprieta() ? RONDA.panelAprieta : RONDA.panelNo;
    const lista = this.cosas
      .filter((c) => c.d >= 0)
      .slice(0, 12)
      .map((c) => ({ que: this.cosaNombre(c), dueno: this.name(c.d) }));
    return {
      voz,
      ...(sinVoz ? { sinVoz } : {}),
      ronda,
      bandos: this.bandos.map((b) => ({ nombre: this.bandoNombre(b), porque: this.bandoPorque(b), miembros: b.m.map(ref) })),
      cosas: { conDueno: this.cosas.filter((c) => c.d >= 0).length, deTodos: this.cosas.filter((c) => c.d < 0 && c.desde >= 0).length, lista },
      hechos: { pleitos: this.stats.pleitos, disputas: this.stats.disputas, herencias: this.stats.herencias, rupturas: this.stats.rupturas },
    };
  }

  persona(p: number): PersonaSociedad {
    const out: PersonaSociedad = { suyo: [], agravios: [] };
    if (p === this.voz) out.rol = VOZ.rol;
    for (const c of this.cosas) if (c.d === p) out.suyo.push(`${cap(this.cosaNombre(c))}: ${causaTexto(c.c, fecha(c.desde))}`);
    const sim = this.sim;
    const pe = this.pe;
    const ob = obrasOf(sim);
    const a = pe && p < pe.count ? pe.agentOf[p] : -1;
    if (ob && a >= 0)
      for (const t of ob.talleres()) if (t.dueno === p) out.suyo.push(t.nombre);
    const bs = this.bandos.filter((x) => x.m.includes(p)).map((x) => this.bandoNombre(x));
    if (bs.length) out.bando = BANDO.miembro(bs.join(" y de "));
    for (const g of this.agravios) if (g.de === p && g.hasta > sim.tick) out.agravios.push(AGRAVIO.texto(first(this.name(g.contra)), g.m));
    return out;
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const data = {
      v: FORMAT,
      voz: this.voz,
      vozDesde: this.vozDesde,
      vozVia: this.vozVia,
      vozSuelo: this.vozSuelo,
      bajoDias: this.bajoDias,
      ultimoDesafio: this.ultimoDesafio,
      ultimoPedido: this.ultimoPedido,
      ultimaParte: this.ultimaParte,
      temps: this.temps,
      cosas: this.cosas,
      nextCosa: this.nextCosa,
      agravios: this.agravios,
      animo: [...this.animo.entries()].sort((x, y) => x[0] - y[0]),
      pend: this.pend,
      ronda: this.ronda,
      bandos: this.bandos,
      stats: this.stats,
    };
    return new TextEncoder().encode(JSON.stringify(data)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
    if (d.v !== FORMAT) return; // otro formato: empieza de cero
    this.voz = d.voz;
    this.vozDesde = d.vozDesde;
    this.vozVia = d.vozVia;
    this.vozSuelo = d.vozSuelo;
    this.bajoDias = d.bajoDias;
    this.ultimoDesafio = d.ultimoDesafio;
    this.ultimoPedido = d.ultimoPedido;
    this.ultimaParte = d.ultimaParte;
    this.temps = d.temps;
    this.cosas = d.cosas;
    this.nextCosa = d.nextCosa;
    this.agravios = d.agravios;
    this.animo = new Map(d.animo);
    this.pend = d.pend;
    this.ronda = d.ronda;
    this.bandos = d.bandos;
    this.stats = { ...this.stats, ...d.stats };
  }
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Instala la sociedad (al final de registerSystems, después de la crónica). */
export function installSociedad(sim: Sim): Sociedad | null {
  if (!(sim.people instanceof People)) return null;
  const mod = new Sociedad(sim);
  const blob = sim.restoreBlobs?.[SOCIEDAD_BLOB];
  if (blob) {
    try {
      mod.restore(blob);
    } catch {
      /* bloque dañado: la sociedad empieza de cero (la partida carga igual) */
    }
    delete sim.restoreBlobs![SOCIEDAD_BLOB];
  }
  modules.set(sim, mod);
  // Ánimo: se encadena al gancho de los eventos.
  const people = sim.people;
  const prev = people.moodHook;
  people.moodHook = (p, tick, out) => (prev ? prev(p, tick, out) : 0) + mod.moodOf(p, tick, out);
  // Quién cavó el pozo o tendió la nasa: se envuelven los métodos de la instancia (agua-obras no cambia).
  const ob = aguaOf(sim)?.obras;
  if (ob) {
    const pozo = ob.completePozo.bind(ob);
    ob.completePozo = (t: number, a: number) => {
      const p = ob.pozos.find((k) => k.pos === t);
      const antes = p ? p.done >= p.depth : true;
      pozo(t, a);
      const q = ob.pozos.find((k) => k.pos === t);
      if (!antes && q && q.done >= q.depth) mod.hecho(CosaTipo.Pozo, t, sim.agents.nameId[a], Causa.Cavo);
    };
    const nasa = ob.completeNasa.bind(ob);
    ob.completeNasa = (t: number, a: number) => {
      const n = ob.nasas.find((k) => k.pos === t);
      const antes = n ? n.built : 1;
      nasa(t, a);
      if (!antes && n?.built) mod.hecho(CosaTipo.Nasa, t, sim.agents.nameId[a], Causa.Tendio);
    };
  }
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") mod.choose(c.card, c.option);
  });
  sim.addSystem({ name: "sociedad", period: PERIOD, offset: OFFSET, run: () => mod.run() });
  sim.saveHooks.set(SOCIEDAD_BLOB, () => mod.serialize());
  return mod;
}
