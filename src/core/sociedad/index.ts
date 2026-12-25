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
 * TRAMO 2 (decisión "Fase 7, tramo 2" en docs/decisiones.md; reglas y fichas S6 a S11 en docs/diseno.md):
 *  - LA FE: la doctrina nace del espíritu que más pesa entre los creyentes (src/core/lore) y del mito más contado
 *    (lo que manda es su costumbre); la LEJANÍA de cada creyente se arma de causas; el CISMA cuando tres o más que
 *    veneran a otro espíritu se alejan diez días; el LUGAR DEL RITO es un deseo de los creyentes (avisos de las obras)
 *    que el jugador pone con un toque (templo si queda en un cuarto cerrado).
 *  - EL CONSEJO (con la Ronda de los mayores y su círculo): decide pleitos y reconcilia peleas con su carta.
 *  - LO VIEJO QUE SE EXTRAÑA al pasar de era (bando "Los de antes"); EL RANGO en el reparto de camas (`rangoHook` de
 *    las obras) con envidia, codicia y austeridad; FALSOS HEREDEROS (flujo "sociedad-fe") y LO RECLAMADO.
 *  - EN EL MAPA (`nivel`, `tile`): la piedra del habla, el lugar del rito, lo disputado y los turnos en el pozo.
 *
 * COSTO: un sistema por día. Respeto O(adultos × MAX_RELATIONS), lo suyo O(bancales + cosas), ronda O(adultos), bandos
 * cada 5 días O(adultos × valores). El ánimo: una búsqueda en un Map por persona. Azar: solo la ronda y las peleas
 * (flujo "sociedad") y los falsos herederos ("sociedad-fe"). Estado en el bloque "sociedad" (JSON, FORMAT 2; el 1 carga
 * sin lo del tramo 2) que entra en stateHash; una partida vieja sin bloque empieza sin Voz y la elige en su primer día.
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
import { obrasOf, type ObrasPendiente } from "../systems/obras";
import { loreOf, ANGRY } from "../lore";
import { erasOf } from "../eras";
import { vistaGanchos } from "../systems/vista-ganchos";
import { Tile } from "../map";
import { ESFERAS_DEF } from "../../content/tradicion";
import { MK_HABLA, MK_RITO, MK_DISPUTA, MK_TURNO, MK_LEYES } from "./marcas";
export { MK_HABLA, MK_RITO, MK_DISPUTA, MK_TURNO, MK_LEYES };
import { installLeyes } from "./leyes";
import { conCita } from "../people/citas";
import { CLASES } from "../../content/leyes";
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
  DOCTRINA,
  FE,
  CISMA,
  RITO,
  CONSEJO,
  ANTES,
  BANDO_ANTES,
  RANGO,
  FALSO,
  PIDE,
  MARCA,
} from "../../content/sociedad";
import { tieneForma } from "../eras/forma";

export const SOCIEDAD_BLOB = "sociedad";
const FORMAT = 2;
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
/** Lo que se refresca cada día en el ánimo dura un día y un poco (se vuelve a poner en la pasada siguiente). */
const DIARIO = TICKS_PER_DAY + 60;
// ---- tramo 2
/** Día desde el que puede nacer la doctrina, y creyentes que hacen falta. */
export const DOCTRINA_DIA = 10;
export const DOCTRINA_CREYENTES = 3;
/** Lejanía desde la que un creyente se aleja; cuántos y cuántos días seguidos hacen un cisma. */
export const LEJOS_UMBRAL = 40;
export const CISMA_MIN = 3;
export const CISMA_DIAS = 10;
/** Días sin lugar del rito para pedirlo, y días más hasta que pesa. */
export const RITO_PIDE = 5;
export const RITO_PESA = 10;
/** Probabilidad (ppm) de un falso heredero en una herencia con candidato. */
export const FALSO_PPM = 250_000;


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
  | { tipo: "her"; card: number; cosa: number; a: number; b: number; ca: string; cb: string; muerto: number; voz: boolean; cj?: boolean }
  | { tipo: "falso"; card: number; cosa: number; a: number; f: number; muerto: number; dec: number }
  | { tipo: "cisma"; card: number }
  | { tipo: "pide"; card: number; cosa: number; quien: number }
  | { tipo: "pelea"; card: number; a: number; b: number }
  | { tipo: "parte"; card: number; raciones: number }
  | { tipo: "castigo"; card: number; quien: number; victima: number };

/** Un credo: [0] la doctrina, [1] el apartado del cisma. */
interface Credo {
  /** Espíritu (índice de LoreState.spirits). */
  e: number;
  /** Título del relato del que nació y lo que manda (la costumbre de ese mito). */
  fuente: string;
  manda: string;
  desde: number;
  /** Profeta (persona) o -1 en la doctrina. */
  profeta: number;
  /** Fieles del credo apartado (la doctrina: los creyentes que no están en el otro). */
  m: number[];
  /** Fecha en que le quedaron menos de 2 fieles, o -1. */
  flojo: number;
  /** -1 sin decidir, 0 se tolera, 1 se exigió volver. */
  ex: number;
}

interface Rito {
  pos: number;
  /** Credo (0 doctrina, 1 apartado). */
  k: number;
  desde: number;
  templo: boolean;
}

interface LejCtx {
  e: number;
  valor: number;
  enojado: boolean;
  voz: number;
  vozPat: number;
  rito: boolean;
  exigidos: Set<number>;
  cuentas: Map<number, number>;
  /** Tramo 3: lo que la ley del rito resta (≤ 0). */
  ley: number;
  /** "Magia y dioses" (MD1): el dios de la doctrina despierto ("su dios despertó", −10), o null. */
  dios: { n: number; texto: string } | null;
}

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
  doctrinas: number;
  cismas: number;
  ritos: number;
  falsos: number;
  pedidas: number;
  consejos: number;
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
  /** Tramo 2: la fe (S6, S7), el consejo y lo viejo. */
  fe: { credos: CredoView[]; sin?: string; deseo?: string };
  consejo?: string;
  /** Tramo 3: leyes, gobierno y clases (src/core/sociedad/leyes.ts). */
  leyes?: import("./leyes").LeyesView;
}

/**
 * Tramo 3 (src/core/sociedad/leyes.ts): lo que las leyes, las clases y el gobierno le suman a la sociedad sin
 * reescribirla. Sin leyes, cada gancho devuelve lo neutro (lo de los tramos 1 y 2 no cambia).
 */
export interface LeyGanchos {
  respaldo(): CausaView[];
  /** Divide la probabilidad de romper la ronda (1 sin ley). */
  rondaDiv(): number;
  rompioRonda(p: number, victima: number): void;
  /** 0 sin ley de herencias, 1 a la sangre, 2 a quien lo trabaja. */
  herencia(): number;
  porLey(gana: number, pierde: number, cosa: string, muerto: number): void;
  /** ¿La ley de herencias descarta al falso heredero? (y lo juzga). */
  falso(f: number, cosa: string): boolean;
  pleito(a: number, b: number, cosa: string): void;
  /** Lo que la ley del rito suma a la lejanía (≤ 0). */
  lejaniaLey(): number;
  /** Rango por la clase (0 si no suma). */
  rangoClase(p: number): number;
  /** Los de a mano que envidian lo fino, si son bando (o null). */
  bandoMano(adultos: number[]): number[] | null;
  manoContra(): boolean;
  persona(p: number, out: PersonaSociedad): void;
  view(): import("./leyes").LeyesView;
  nivel(push: (t: number, pos: number, d: number) => void): void;
  tile(i: number): SociedadTile | null;
}

export interface CredoView {
  nombre: string;
  lineas: string[];
  creyentes: number;
  lejos: number;
  profeta?: PersonaRef;
  rito?: string;
}

/** Lo que la tarjeta de una casilla sabe de la sociedad (S8, S9). */
export interface SociedadTile {
  titulo: string;
  texto: string;
  /** Botón: poner el lugar del rito aquí, o quitarlo. */
  rito?: "poner" | "quitar";
}

export interface PersonaSociedad {
  rol?: string;
  /** Tramo 3: su clase (lo que tiene en la mano) y lo que piensa de las leyes y las que rompió. */
  clase?: string;
  leyes?: string[];
  suyo: string[];
  bando?: string;
  agravios: string[];
  /** Tramo 2: en qué cree, si se aleja y por qué, y qué extraña. */
  fe?: string;
  lejos?: string;
  extrana?: string;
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
  stats: SociedadStats = {
    herencias: 0, pleitos: 0, sucesiones: 0, disputas: 0, desafios: 0, rondas: 0, rupturas: 0, peleas: 0, bandos: 0, pedidos: 0,
    doctrinas: 0, cismas: 0, ritos: 0, falsos: 0, pedidas: 0, consejos: 0,
  };
  // ---- tramo 2 (se guarda)
  credos: Credo[] = [];
  /** Espíritu del grupo que se aleja y días seguidos. */
  alejaE = -1;
  alejaDias = 0;
  ultimoCisma = -TICKS_PER_YEAR;
  /** Personas a las que se les exigió volver a la doctrina. */
  exigidos: number[] = [];
  ritos: Rito[] = [];
  /** Días sin lugar del rito, por credo. */
  ritoDias: number[] = [0, 0];
  /** Piedra del habla (casilla) o -1. */
  habla = -1;
  /** Era que se vio por última vez (-1 = todavía no se miró). */
  eraVista = -1;
  /** [persona, índice en ANTES[era], era que dejó, hasta]. */
  extranan: [number, number, number, number][] = [];
  /** El consejo de hoy (los tres mayores), vacío sin Ronda de los mayores ni círculo. */
  consejoM: number[] = [];
  ultimoPide = -TICKS_PER_SEASON;
  rangoDicho = false;
  /** Probabilidad de un falso heredero (ppm; las pruebas la cambian). */
  falsoPpm = FALSO_PPM;
  /** Sube con cada cambio que ve la pantalla. */
  version = 0;
  /** Tramo 3: las leyes, las clases y el gobierno (src/core/sociedad/leyes.ts), o null. */
  leyHook: LeyGanchos | null = null;
  /**
   * Fase 10, tramo 10g (src/core/gremios): el gremio como bando ("g{n}"). `bandos` dice los que hay con sus miembros;
   * `nombre`, `porque` y `contra` (si está en contra de quien habla: le abrieron el secreto). null sin gremios.
   */
  gremiosHook: { bandos(adultos: number[]): { k: string; m: number[] }[]; nombre(k: string): string; porque(k: string): string; contra(k: string): boolean } | null = null;
  /** "Magia y dioses" (MD1, src/core/dioses): lo que el dios despierto de un credo suma a la lejanía; null sin dioses. */
  diosLejania: ((espiritu: number) => { n: number; texto: string } | null) | null = null;

  constructor(private readonly sim: Sim) {}

  private get pe(): People | null {
    return this.sim.people instanceof People ? this.sim.people : null;
  }

  name(p: number): string {
    return this.sim.names[p] ?? "Alguien";
  }

  /** ¿Persona viva con colono? */
  vivo(p: number): boolean {
    const pe = this.pe;
    if (!pe || p < 0 || p >= pe.count || pe.dead[p] || pe.deathTick[p] > 0) return false;
    const a = pe.agentOf[p];
    const ag = this.sim.agents;
    return a >= 0 && a < ag.count && ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead && ag.nameId[a] === p;
  }

  adulto(p: number): boolean {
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

  facet(p: number, f: number): number {
    return this.pe!.facet[p * NUM_FACETS + f];
  }

  valor(p: number, v: number): number {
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
    if (this.ritoPesa().length) causas.push({ label: RESPALDO.ritoEspera, value: -3 });
    for (const t of this.temps) if (t.u > sim.tick) causas.push({ label: RESPALDO[t.id] as string, value: t.v });
    if (this.leyHook) causas.push(...this.leyHook.respaldo());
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

  animoAdd(p: number, l: string, v: number, dur: number): void {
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

  agraviar(de: number, contra: number, m: string, op: number): void {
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
    this.consejoDia(adultos);
    this.cosasDia();
    this.vozDia(adultos, resp);
    this.rondaDia(adultos);
    this.feDia(adultos);
    this.viejoDia(adultos);
    this.rangoDia(adultos);
    this.hablaDia();
    const day = Math.floor(tick / TICKS_PER_DAY);
    if (day % BANDO_CADA === 0) this.bandosDia(adultos);
    this.pedidosDia(adultos);
    this.pideDia(adultos);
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
    // Tramo 3: con ley de herencias no hay pleito entre la sangre y quien lo trabajaba: decide la ley.
    const porLey = this.leyHook?.herencia() ?? 0;
    if (a && b && porLey && (porLey === 1 || b.causa === PRETENSION.trabaja)) {
      const gana = porLey === 1 ? a.id : b.id;
      const pierde = gana === a.id ? b.id : a.id;
      c.d = gana;
      c.c = gana === a.id ? Causa.Heredo : Causa.Cuida;
      c.desde = sim.tick;
      this.stats.herencias++;
      this.agraviar(pierde, gana, AGRAVIO.pleito(cosa), -6);
      this.leyHook!.porLey(gana, pierde, cosa, muerto);
      return;
    }
    if (a && b) {
      // Pleito: la carta espera; mientras, la cosa no es de nadie.
      c.d = -1;
      const voz = this.voz >= 0 && this.vivo(this.voz) && this.voz !== a.id && this.voz !== b.id ? this.voz : -1;
      // Tramo 2: con consejo, decide el consejo (y la carta dice qué propone).
      const cj = this.consejoSin([a.id, b.id]).length > 0;
      const opts = [HERENCIA.opcion(first(this.name(a.id)), a.causa), HERENCIA.opcion(first(this.name(b.id)), b.causa)];
      if (cj) opts.push(CONSEJO.opcion);
      else if (voz >= 0) opts.push(HERENCIA.opcionVoz(first(this.name(voz))));
      const propone = cj ? " " + CONSEJO.propone(first(this.name(this.falloConsejo(a.id, b.id, b.causa === PRETENSION.trabaja) ? b.id : a.id))) : "";
      const card = sim.addCard({
        title: HERENCIA.cartaTitulo(cosa),
        text: HERENCIA.cartaTexto(N, cosa, this.name(a.id), a.causa, this.name(b.id), b.causa, cj ? "el consejo" : voz >= 0 ? this.name(voz) : null) + propone,
        options: opts,
        gravity: "neutra",
        cause: HERENCIA.cartaCausa,
        ...conCita(sim, a.id, b.id, HERENCIA.cartaCausa, undefined, true),
        source: "sociedad:pleito",
        personId: a.id,
        auto: cj || voz >= 0 ? 2 : 0,
      });
      this.pend.push({ tipo: "her", card, cosa: c.id, a: a.id, b: b.id, ca: a.causa, cb: b.causa, muerto, voz: voz >= 0 || cj, ...(cj ? { cj: true } : {}) });
      this.stats.pleitos++;
      this.leyHook?.pleito(a.id, b.id, cosa);
      this.version++;
      return;
    }
    // Tramo 2: un falso heredero dice que el muerto se lo prometió.
    const f = this.falsoHeredero(muerto, hs.map((h) => h.id), trab);
    if (f >= 0 && !this.leyHook?.falso(f, cosa)) {
      c.d = -1;
      const ex = a ? [a.id, f] : [f];
      const voz = this.voz >= 0 && this.vivo(this.voz) && !ex.includes(this.voz) ? this.voz : -1;
      const cj = this.consejoSin(ex).length > 0;
      const dec = cj ? 2 : voz >= 0 ? 1 : 0;
      const F = first(this.name(f));
      const opts = a
        ? [HERENCIA.opcion(first(this.name(a.id)), a.causa), HERENCIA.opcion(F, PRETENSION.promesa)]
        : [HERENCIA.opcion(F, PRETENSION.promesa), FALSO.opcionTodos];
      if (dec === 2) opts.push(CONSEJO.opcion);
      else if (dec === 1) opts.push(HERENCIA.opcionVoz(first(this.name(voz))));
      const card = sim.addCard({
        title: HERENCIA.cartaTitulo(cosa),
        text: FALSO.cartaTexto(N, cosa, a ? this.name(a.id) : null, a?.causa ?? "", this.name(f), dec === 2 ? "el consejo" : dec === 1 ? this.name(voz) : null),
        options: opts,
        gravity: "neutra",
        cause: HERENCIA.cartaCausa,
        ...(a ? conCita(sim, f, a.id, HERENCIA.cartaCausa, undefined, true) : {}),
        source: "sociedad:falso",
        personId: f,
        auto: dec ? 2 : a ? 0 : 1,
      });
      this.pend.push({ tipo: "falso", card, cosa: c.id, a: a?.id ?? -1, f, muerto, dec });
      this.stats.pleitos++;
      this.stats.falsos++;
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
      if (k === 2 && pd.cj) {
        k = this.falloConsejo(pd.a, pd.b, pd.cb === PRETENSION.trabaja) ? 1 : 0;
        this.stats.consejos++;
      } else if (k === 2) {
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
    } else if (pd.tipo === "falso") this.resolverFalso(pd, opcion);
    else if (pd.tipo === "cisma") this.resolverCisma(opcion);
    else if (pd.tipo === "pide") this.resolverPide(pd, opcion);
    else if (pd.tipo === "pelea") {
      if ((opcion < 0 ? 0 : opcion) !== 0 || !this.vivo(pd.a) || !this.vivo(pd.b)) return;
      const pe = this.pe!;
      pe.adjustOpinion(pd.a, pd.b, 3);
      pe.adjustOpinion(pd.b, pd.a, 3);
      this.animoAdd(pd.a, ANIMO.reconciliado, 1, TICKS_PER_DAY);
      this.animoAdd(pd.b, ANIMO.reconciliado, 1, TICKS_PER_DAY);
      this.stats.consejos++;
      this.record(1, "sociedad:consejo", CONSEJO.cronica(this.name(pd.a), this.name(pd.b)), pd.a, pd.b);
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
      ...conCita(sim, A.p, B.p, VOZ.cartaCausa, undefined, true),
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
      // Tramo 2: con consejo, la pelea va a su carta.
      if (this.consejoSin([a, b]).length && !this.pend.some((x) => x.tipo === "pelea")) {
        const card = sim.addCard({
          title: CONSEJO.peleaTitulo,
          text: CONSEJO.peleaTexto(first(this.name(a)), first(this.name(b))),
          options: [...CONSEJO.peleaOpciones],
          gravity: "neutra",
          cause: CONSEJO.peleaCausa,
          ...conCita(sim, a, b, CONSEJO.peleaCausa, undefined, true),
          source: "sociedad:pelea",
          personId: a,
          auto: 0,
        });
        this.pend.push({ tipo: "pelea", card, a, b });
      }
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
      if (this.leyHook) ppm = Math.trunc(ppm / this.leyHook.rondaDiv());
      if (rng.int(1_000_000) >= ppm) continue;
      const v = turno[rng.int(turno.length)];
      this.agraviar(v, p, AGRAVIO.turno, -10);
      this.animoAdd(v, ANIMO.sinTurno, -4, 2 * TICKS_PER_DAY);
      r.rotas.push([p, v, sim.tick]);
      this.stats.rupturas++;
      const t = RONDA.rompe(this.name(p), this.name(v));
      this.record(1, "sociedad:rompe", t, p, v);
      sim.say(RONDA.rompe(first(this.name(p)), first(this.name(v))));
      this.leyHook?.rompioRonda(p, v);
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
    if (b.k.startsWith("s") || b.k === "c") return true;
    if (b.k.startsWith("g")) return this.gremiosHook?.contra(b.k) ?? false;
    if (b.k === "m") return this.leyHook?.manoContra() ?? false;
    if (b.k === "a") return this.valor(this.voz, V.tradicion) < VALUE_SHOWN;
    const v = Number(b.k.slice(1, -1));
    const s = b.k.endsWith("+") ? 1 : -1;
    return this.valor(this.voz, v) * s <= -VALUE_SHOWN || b.m.filter((p) => this.contraVoz(p)).length >= 2;
  }

  bandoNombre(b: Bando): string {
    if (b.k.startsWith("s")) return BANDO.deNombre(first(this.name(Number(b.k.slice(1)))));
    if (b.k.startsWith("g")) return this.gremiosHook?.nombre(b.k) ?? "Un gremio";
    if (b.k === "c") return CISMA.bando(this.espNombre(this.credos[1]?.e ?? 0));
    if (b.k === "a") return BANDO_ANTES.nombre;
    if (b.k === "m") return CLASES.bando;
    const v = Number(b.k.slice(1, -1));
    return BANDO_VALOR[v]?.[b.k.endsWith("+") ? 0 : 1] ?? "Un bando";
  }

  bandoPorque(b: Bando): string {
    if (b.k.startsWith("g")) return this.gremiosHook?.porque(b.k) ?? "Los del mismo oficio.";
    if (b.k.startsWith("s")) return BANDO.porqueSucesion(first(this.name(Number(b.k.slice(1)))), this.voz >= 0 ? first(this.name(this.voz)) : "quien habla");
    if (b.k === "c") return CISMA.porqueBando(this.espNombre(this.credos[1]?.e ?? 0), this.espNombre(this.credos[0]?.e ?? 0));
    if (b.k === "a") {
      const x = this.extranan.find((e) => b.m.includes(e[0]));
      return BANDO_ANTES.porque(x ? ANTES[x[2]]?.[x[1]] ?? "lo de antes" : "lo de antes");
    }
    if (b.k === "m") return CLASES.bandoPorque;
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
    // Tramo 2: los del credo apartado y "Los de antes".
    const c1 = this.credos[1];
    const vivos = new Set(adultos);
    if (c1) {
      const m = c1.m.filter((p) => vivos.has(p));
      if (m.length >= BANDO_MIN) want.set("c", m);
    }
    const antes = [...new Set(this.extranan.map((e) => e[0]))].filter((p) => vivos.has(p)).sort((x, y) => x - y);
    if (antes.length >= BANDO_MIN && (this.voz < 0 || (!antes.includes(this.voz) && this.valor(this.voz, V.tradicion) < VALUE_SHOWN))) want.set("a", antes);
    // Tramo 3: los de a mano que envidian lo fino.
    const mano = this.leyHook?.bandoMano(adultos);
    if (mano) want.set("m", mano);
    // Fase 10, tramo 10g: los gremios (solo con gremios formados).
    for (const g of this.gremiosHook?.bandos(adultos) ?? []) if (g.m.length >= BANDO_MIN) want.set(g.k, g.m);
    // Como mucho tres de valor a la vez: los más grandes.
    const val = [...want.entries()].filter(([k]) => k.startsWith("v")).sort((x, y) => y[1].length - x[1].length || x[0].localeCompare(y[0]));
    const keep = new Set([...val.slice(0, 3).map(([k]) => k), ...[...want.keys()].filter((k) => !k.startsWith("v"))]);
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

  // ================================================================ tramo 2

  codicioso(p: number): boolean {
    return this.facet(p, F.generosidad) < TRAIT_LOW || this.valor(p, V.riqueza) >= VALUE_SHOWN;
  }

  private austero(p: number): boolean {
    return this.valor(p, V.riqueza) <= -VALUE_SHOWN || this.facet(p, F.ambicion) < TRAIT_LOW;
  }

  /** Nombre de un espíritu (o "la montaña" sin tradición). */
  espNombre(e: number): string {
    return loreOf(this.sim)?.st.spirits[e]?.n ?? "la montaña";
  }

  // ---------------------------------------------------------------- el consejo

  /** El consejo: con la Ronda de los mayores sabida y su círculo en el mapa, los tres adultos mayores. */
  private consejoDia(adultos: number[]): void {
    const sim = this.sim;
    const pe = this.pe!;
    let m: number[] = [];
    // "La casa de los mayores" (paso de era con sentido, 2026-12-24): el consejo manda desde la llegada, sin más.
    if (tieneForma(sim, "mayores") || (sim.saber?.unlocked("consejo") === true && (vistaGanchos(sim)?.circulo() ?? -1) >= 0))
      m = adultos
        .slice()
        .sort((x, y) => pe.ageOf(y) - pe.ageOf(x) || x - y)
        .slice(0, 3)
        .sort((x, y) => x - y);
    if (m.join() !== this.consejoM.join()) {
      this.consejoM = m;
      this.version++;
    }
  }

  /** Los del consejo que no son parte (vivos). */
  private consejoSin(partes: number[]): number[] {
    return this.consejoM.filter((p) => !partes.includes(p) && this.vivo(p));
  }

  /** ¿El consejo falla para b (en vez de a)? Mayoría: cada uno por sus valores, como la Voz. */
  private falloConsejo(a: number, b: number, bTrabaja: boolean): boolean {
    const m = this.consejoSin([a, b]);
    let n = 0;
    for (const p of m) n += this.falloVoz(p, a, b, bTrabaja);
    return n * 2 > m.length;
  }

  // ---------------------------------------------------------------- falsos herederos

  private falsoHeredero(muerto: number, herederos: number[], trab: number[]): number {
    const cands = this.adultos().filter(
      (q) => q !== muerto && !herederos.includes(q) && !trab.includes(q) && this.codicioso(q) && this.valor(q, V.ley) < VALUE_SHOWN,
    );
    if (!cands.length) return -1;
    const rng = this.sim.stream("sociedad-fe");
    if (rng.int(1_000_000) >= this.falsoPpm) return -1;
    return cands[rng.int(cands.length)];
  }

  /** ¿Quien decide le cree al falso heredero? Si respeta la ley o desconfía, no; si no, si lo aprecia mucho. */
  private creeFalso(p: number, f: number): boolean {
    if (p < 0 || !this.vivo(p)) return false;
    if (this.valor(p, V.ley) >= VALUE_SHOWN || this.facet(p, F.confianza) < TRAIT_LOW) return false;
    return this.pe!.opinion(p, f) >= 30;
  }

  private resolverFalso(pd: Extract<Pendiente, { tipo: "falso" }>, opcion: number): void {
    const sim = this.sim;
    const c = this.cosas.find((k) => k.id === pd.cosa);
    if (!c) return;
    let k = opcion < 0 ? (pd.dec ? 2 : pd.a >= 0 ? 0 : 1) : opcion;
    if (k === 2) {
      let cree: boolean;
      if (pd.dec === 2) {
        const m = this.consejoSin([pd.a, pd.f]);
        cree = m.filter((p) => this.creeFalso(p, pd.f)).length * 2 > m.length;
        this.stats.consejos++;
      } else cree = this.creeFalso(this.voz, pd.f);
      k = cree ? (pd.a >= 0 ? 1 : 0) : pd.a >= 0 ? 0 : 1;
    }
    const alFalso = pd.a >= 0 ? k === 1 : k === 0;
    const cosa = this.cosaNombre(c);
    const N = this.name(pd.muerto);
    const F = this.name(pd.f);
    c.desde = sim.tick;
    if (alFalso && this.vivo(pd.f)) {
      c.d = pd.f;
      c.c = Causa.Promesa;
      if (pd.a >= 0 && this.vivo(pd.a)) {
        this.agraviar(pd.a, pd.f, AGRAVIO.falso(cosa), -12);
        this.animoAdd(pd.a, ANIMO.perdioPleito, -5, 5 * TICKS_PER_DAY);
      }
      this.record(2, "sociedad:falso", FALSO.cronica(F, N, cosa, F), pd.f, pd.a);
      return;
    }
    if (this.vivo(pd.f)) {
      this.animoAdd(pd.f, ANIMO.mentiroso, -3, 5 * TICKS_PER_DAY);
      if (pd.a >= 0 && this.vivo(pd.a)) this.pe!.adjustOpinion(pd.a, pd.f, -8);
      if (this.voz >= 0 && this.voz !== pd.f) this.pe!.adjustOpinion(this.voz, pd.f, -5);
    }
    if (pd.a >= 0 && this.vivo(pd.a)) {
      c.d = pd.a;
      c.c = Causa.Heredo;
      this.record(2, "sociedad:falso", FALSO.cronica(F, N, cosa, this.name(pd.a)), pd.a, pd.f);
    } else {
      c.d = -1;
      this.record(2, "sociedad:falso", FALSO.cronica(F, N, cosa, "todos"), pd.f);
    }
  }

  // ---------------------------------------------------------------- lo reclamado

  private pideDia(adultos: number[]): void {
    const sim = this.sim;
    if (sim.tick - this.ultimoPide < TICKS_PER_SEASON || this.pend.some((p) => p.tipo === "pide")) return;
    const c = this.cosas.find((k) => k.d < 0 && k.desde >= 0 && k.t !== CosaTipo.Bancal && !this.pend.some((p) => (p.tipo === "her" || p.tipo === "falso") && p.cosa === k.id));
    if (!c) return;
    const quien = adultos.find((p) => this.codicioso(p) || this.facet(p, F.ambicion) > TRAIT_HIGH);
    if (quien === undefined) return;
    const voz = this.voz >= 0 && this.vivo(this.voz) && this.voz !== quien ? this.voz : -1;
    const n = first(this.name(quien));
    const cosa = this.cosaNombre(c);
    const porque = this.facet(quien, F.generosidad) < TRAIT_LOW ? PIDE.porque.avaro : this.valor(quien, V.riqueza) >= VALUE_SHOWN ? PIDE.porque.riqueza : PIDE.porque.ambicioso;
    const da = voz >= 0 && (this.valor(voz, V.riqueza) >= VALUE_SHOWN || this.facet(voz, F.ambicion) > TRAIT_HIGH);
    const card = sim.addCard({
      title: PIDE.titulo(n, cosa),
      text: PIDE.texto(n, cosa, porque, voz >= 0 ? first(this.name(voz)) : null),
      options: [...PIDE.opciones],
      gravity: "neutra",
      cause: `${n}: ${porque}.`,
      source: "sociedad:pide",
      personId: quien,
      auto: da ? 0 : 1,
    });
    this.pend.push({ tipo: "pide", card, cosa: c.id, quien });
    this.ultimoPide = sim.tick;
    this.stats.pedidas++;
    this.version++;
  }

  private resolverPide(pd: Extract<Pendiente, { tipo: "pide" }>, opcion: number): void {
    const c = this.cosas.find((k) => k.id === pd.cosa);
    if (!c || c.d >= 0 || !this.vivo(pd.quien)) return;
    const voz = this.voz;
    const k = opcion < 0 ? (voz >= 0 && (this.valor(voz, V.riqueza) >= VALUE_SHOWN || this.facet(voz, F.ambicion) > TRAIT_HIGH) ? 0 : 1) : opcion;
    const cosa = this.cosaNombre(c);
    if (k === 0) {
      c.d = pd.quien;
      c.c = Causa.Pidio;
      c.desde = this.sim.tick;
      this.animoAdd(pd.quien, ANIMO.dado(cosa), 3, 3 * TICKS_PER_DAY);
      for (const q of this.adultos()) if (q !== pd.quien && this.valor(q, V.ley) >= VALUE_SHOWN) this.pe!.adjustOpinion(q, pd.quien, -4);
      this.record(1, "sociedad:pide", PIDE.cronicaSi(this.name(pd.quien), cosa), pd.quien);
    } else {
      this.animoAdd(pd.quien, ANIMO.negado(cosa), -3, 3 * TICKS_PER_DAY);
      this.record(1, "sociedad:pide", PIDE.cronicaNo(this.name(pd.quien), cosa), pd.quien);
    }
  }

  // ---------------------------------------------------------------- la fe

  /** Credo de p: 1 si es fiel del apartado, 0 si cree (la doctrina), -1 si no cree o no hay doctrina. */
  credoDe(p: number): number {
    if (!this.credos.length) return -1;
    if (this.credos[1]?.m.includes(p)) return 1;
    return loreOf(this.sim)?.believer(p) ? 0 : -1;
  }

  /** Cuántos creyentes veneran a cada espíritu (para la lejanía). */
  private cuentas(adultos = this.adultos()): Map<number, number> {
    const lo = loreOf(this.sim);
    const out = new Map<number, number>();
    if (!lo) return out;
    for (const p of adultos) if (lo.believer(p)) out.set(lo.patron(p), (out.get(lo.patron(p)) ?? 0) + 1);
    return out;
  }

  /** Lo que la lejanía de todos comparte en una pasada (se arma una vez: O(creyentes) en total). */
  lejCtx(adultos = this.adultos()): LejCtx | null {
    const lo = loreOf(this.sim);
    const c0 = this.credos[0];
    if (!lo || !c0) return null;
    const sp = lo.st.spirits;
    const voz = this.voz >= 0 && this.vivo(this.voz) && lo.believer(this.voz) ? this.voz : -1;
    return {
      e: c0.e,
      valor: DOCTRINA[sp[c0.e]?.es[0] ?? 0]?.valor ?? 0,
      enojado: (sp[c0.e]?.fa ?? 0) <= ANGRY,
      voz,
      vozPat: voz >= 0 ? lo.patron(voz) : -1,
      rito: this.ritos.some((r) => r.k === 0),
      exigidos: new Set(this.exigidos),
      cuentas: this.cuentas(adultos),
      ley: this.leyHook?.lejaniaLey() ?? 0,
      dios: this.diosLejania?.(c0.e) ?? null,
    };
  }

  /** Lejanía de un creyente de la doctrina (0..100) con sus causas, de mayor a menor. Pura. */
  lejania(p: number, ctx: LejCtx | null = this.lejCtx()): { v: number; causas: string[] } {
    const lo = loreOf(this.sim);
    if (!lo || !ctx) return { v: 0, causas: [] };
    const parts: [number, string][] = [];
    this.lejPartes(lo, p, ctx, (n, c) => parts.push([n, c()]));
    parts.sort((x, y) => y[0] - x[0]);
    let v = 0;
    for (const [n] of parts) v += n;
    return { v: Math.max(0, Math.min(100, v)), causas: parts.filter((x) => x[0] > 0).map((x) => x[1]) };
  }

  /** Solo el número (sin armar textos): para las pasadas. */
  private lejV(lo: NonNullable<ReturnType<typeof loreOf>>, p: number, ctx: LejCtx): number {
    let v = 0;
    this.lejPartes(lo, p, ctx, (n) => (v += n));
    return Math.max(0, Math.min(100, v));
  }

  /** Las causas de la lejanía, una por llamada a `add` (el texto se arma solo si se pide). */
  private lejPartes(lo: NonNullable<ReturnType<typeof loreOf>>, p: number, ctx: LejCtx, add: (n: number, causa: () => string) => void): void {
    const pat = lo.patron(p);
    const sp = lo.st.spirits;
    if (pat !== ctx.e) {
      add(30, () => FE.lejos.otro(this.espNombre(pat)));
      if ((ctx.cuentas.get(pat) ?? 0) >= (ctx.cuentas.get(ctx.e) ?? 0)) add(15, () => FE.lejos.tantos(this.espNombre(pat)));
    }
    if (lo.devotion(p) >= 75) add(15, () => FE.lejos.ferviente);
    const vd = this.valor(p, ctx.valor);
    if (vd <= -VALUE_SHOWN) add(20, () => FE.lejos.valores);
    else if (vd <= -10) add(10, () => FE.lejos.valores);
    if (ctx.enojado && (sp[pat]?.fa ?? 0) > ANGRY) add(20, () => FE.lejos.noResponde(this.espNombre(ctx.e)));
    if (ctx.exigidos.has(p)) add(10, () => FE.lejos.exigieron);
    if (ctx.voz >= 0 && ctx.voz !== p && ctx.vozPat === pat && pat !== ctx.e) add(-15, () => FE.lejos.vozSuya);
    if (ctx.rito) add(-10, () => FE.lejos.rito);
    if (ctx.ley) add(ctx.ley, () => FE.lejos.ley);
    if (ctx.dios) add(ctx.dios.n, () => ctx.dios!.texto);
  }

  /** Mito más contado de un espíritu (el que la gente sabe) y lo que manda su costumbre. */
  private fuenteDe(e: number): { fuente: string; manda: string } {
    const lo = loreOf(this.sim)!;
    let best: { ti: string; x: string; n: number; id: number } | null = null;
    for (const st of lo.st.stories) {
      if (st.s !== e || !st.k.length) continue;
      if (!best || st.n > best.n || (st.n === best.n && st.id < best.id)) best = st;
    }
    const sp = lo.st.spirits[e];
    const m = best ? /(?:Por eso|Desde entonces,)\s+([^.]+)\./.exec(best.x) : null;
    const def = ESFERAS_DEF[sp?.es[0] ?? 0];
    const manda = m ? m[1] : def ? def.costumbre[(this.sim.seed >>> 0) % def.costumbre.length] : "se respeta la roca";
    return { fuente: best?.ti ?? (sp ? `El mito de ${sp.n}` : "lo que cuentan los viejos"), manda };
  }

  private feDia(adultos: number[]): void {
    const sim = this.sim;
    const lo = loreOf(sim);
    if (!lo || !lo.st.spirits.length) return;
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    const cre = adultos.filter((p) => lo.believer(p));
    this.exigidos = this.exigidos.filter((p) => this.vivo(p));
    if (!this.credos.length) {
      if (day < DOCTRINA_DIA || cre.length < DOCTRINA_CREYENTES) return;
      // La doctrina: el espíritu que más pesa entre los creyentes y en los relatos.
      const score = lo.st.spirits.map(() => 0);
      for (const p of cre) score[lo.patron(p)] = (score[lo.patron(p)] ?? 0) + 10;
      for (const st of lo.st.stories) if (st.k.length && st.s >= 0 && st.s < score.length) score[st.s] += st.n;
      let e = 0;
      for (let k = 1; k < score.length; k++) if (score[k] > score[e]) e = k;
      const { fuente, manda } = this.fuenteDe(e);
      this.credos.push({ e, fuente, manda, desde: sim.tick, profeta: -1, m: [], flojo: -1, ex: -1 });
      this.ultimoCisma = sim.tick; // una doctrina recién nacida no se parte antes de un año
      this.stats.doctrinas++;
      this.record(2, "sociedad:doctrina", FE.cronicaNace(fuente, this.espNombre(e), manda));
      sim.say(FE.barraNace(this.espNombre(e)));
      return;
    }
    const c0 = this.credos[0];
    let c1: Credo | undefined = this.credos[1];
    const cx = this.lejCtx(adultos)!;
    // El credo apartado: quedan los que siguen creyendo; se suman los que veneran a su espíritu y se alejan.
    if (c1) {
      const set = new Set(cre);
      const m = c1.m.filter((p) => set.has(p));
      const ya = new Set(m);
      for (const p of cre) if (!ya.has(p) && lo.patron(p) === c1.e && this.lejV(lo, p, cx) >= LEJOS_UMBRAL) m.push(p);
      m.sort((x, y) => x - y);
      if (m.join() !== c1.m.join()) {
        c1.m = m;
        this.version++;
      }
      if (m.length >= 2) c1.flojo = -1;
      else if (c1.flojo < 0) c1.flojo = sim.tick;
      else if (sim.tick - c1.flojo >= CISMA_DIAS * TICKS_PER_DAY) {
        this.record(1, "sociedad:cisma", CISMA.vuelven(this.espNombre(c1.e)));
        sim.say(CISMA.vuelven(this.espNombre(c1.e)));
        this.credos.pop();
        this.ritos = this.ritos.filter((r) => r.k !== 1);
        this.ritoDias[1] = 0;
        this.pend = this.pend.filter((x) => x.tipo !== "cisma");
        c1 = undefined;
        this.version++;
      }
    }
    // Los que se alejan de la doctrina: ¿hay cisma?
    if (!c1 && sim.tick - this.ultimoCisma >= TICKS_PER_YEAR) {
      const grupos = new Map<number, number[]>();
      for (const p of cre) {
        const pat = lo.patron(p);
        if (pat === c0.e || this.lejV(lo, p, cx) < LEJOS_UMBRAL) continue;
        const g = grupos.get(pat) ?? [];
        g.push(p);
        grupos.set(pat, g);
      }
      let e = -1;
      let g: number[] = [];
      for (const [k, v] of [...grupos].sort((x, y) => x[0] - y[0])) if (v.length > g.length) [e, g] = [k, v];
      if (e >= 0 && g.length >= CISMA_MIN && g.length * 3 >= cre.length) {
        this.alejaDias = this.alejaE === e ? this.alejaDias + 1 : 1;
        this.alejaE = e;
      } else {
        this.alejaE = -1;
        this.alejaDias = 0;
      }
      if (this.alejaE >= 0 && this.alejaDias >= CISMA_DIAS) this.cisma(e, g);
    }
    this.ritosDia(adultos);
  }

  private cisma(e: number, g: number[]): void {
    const sim = this.sim;
    const lo = loreOf(sim)!;
    const pe = this.pe!;
    const profeta = g
      .slice()
      .sort((x, y) => lo.devotion(y) - lo.devotion(x) || pe.skillLevel(y, SOCIAL) - pe.skillLevel(x, SOCIAL) || x - y)[0];
    const { fuente, manda } = this.fuenteDe(e);
    const c1: Credo = { e, fuente, manda, desde: sim.tick, profeta, m: g.slice().sort((x, y) => x - y), flojo: -1, ex: -1 };
    this.credos.push(c1);
    this.alejaE = -1;
    this.alejaDias = 0;
    this.ultimoCisma = sim.tick;
    this.stats.cismas++;
    const cs = this.lejania(profeta).causas;
    const causa = cs.length > 1 ? `${cs[0]} y ${cs[1]}` : cs[0] ?? FE.lejos.otro(this.espNombre(e));
    const P = this.name(profeta);
    const E = this.espNombre(e);
    const E0 = this.espNombre(this.credos[0].e);
    this.record(3, "sociedad:cisma", CISMA.cronica(P, E0, E, causa), profeta);
    sim.say(CISMA.barra(first(P), E));
    const voz = this.voz >= 0 && this.vivo(this.voz) && !g.includes(this.voz) ? this.voz : -1;
    const exige = voz >= 0 && (this.valor(voz, V.tradicion) >= VALUE_SHOWN || this.valor(voz, V.fe) >= VALUE_SHOWN);
    const card = sim.addCard({
      title: CISMA.cartaTitulo,
      text: CISMA.cartaTexto(first(P), g.length, E, E0, causa),
      options: [...CISMA.opciones],
      gravity: "neutra",
      cause: CISMA.cartaCausa,
      source: "sociedad:cisma",
      personId: profeta,
      auto: exige ? 1 : 0,
    });
    this.pend.push({ tipo: "cisma", card });
    this.version++;
  }

  private resolverCisma(opcion: number): void {
    const c1 = this.credos[1];
    if (!c1) return;
    const voz = this.voz;
    const exige = voz >= 0 && this.vivo(voz) && (this.valor(voz, V.tradicion) >= VALUE_SHOWN || this.valor(voz, V.fe) >= VALUE_SHOWN);
    const k = opcion < 0 ? (exige ? 1 : 0) : opcion;
    const trad = (this.pe?.culture[V.tradicion] ?? 0) > 0;
    const E = this.espNombre(c1.e);
    if (k === 0) {
      c1.ex = 0;
      for (const p of c1.m) this.animoAdd(p, ANIMO.libres(E), 2, TICKS_PER_SEASON);
      this.temp("tolera", trad ? -2 : 2, TICKS_PER_SEASON);
    } else {
      c1.ex = 1;
      for (const p of c1.m) {
        if (voz >= 0 && this.vivo(voz)) this.agraviar(p, voz, AGRAVIO.exige, -8);
        this.animoAdd(p, ANIMO.exigieron, -4, 10 * TICKS_PER_DAY);
        if (!this.exigidos.includes(p)) this.exigidos.push(p);
      }
      this.exigidos.sort((x, y) => x - y);
      if (trad) this.temp("defendio", 3, TICKS_PER_SEASON);
      else this.temp("persigue", -4, TICKS_PER_SEASON);
    }
  }

  /** Fieles de un credo (adultos de hoy). */
  private fieles(k: number, adultos: number[]): number[] {
    const lo = loreOf(this.sim);
    if (!lo || !this.credos[k]) return [];
    if (k === 1) {
      const set = new Set(adultos);
      return this.credos[1].m.filter((p) => set.has(p));
    }
    const m1 = new Set(this.credos[1]?.m ?? []);
    return adultos.filter((p) => lo.believer(p) && !m1.has(p));
  }

  /** Credos cuyo deseo del lugar del rito ya pesa (RITO_PIDE + RITO_PESA días sin lugar). */
  private ritoPesa(): number[] {
    const out: number[] = [];
    for (let k = 0; k < this.credos.length; k++) if (this.ritoDias[k] >= RITO_PIDE + RITO_PESA) out.push(k);
    return out;
  }

  /** Credos que piden su lugar del rito hoy. */
  ritoPiden(): number[] {
    const out: number[] = [];
    for (let k = 0; k < this.credos.length; k++) if (this.ritoDias[k] >= RITO_PIDE) out.push(k);
    return out;
  }

  private ritosDia(adultos: number[]): void {
    const sim = this.sim;
    const m = sim.map;
    const ob = obrasOf(sim);
    // Lugares que quedaron tapados (se cavó, se inundó, se marcó encima).
    for (const r of this.ritos.slice()) {
      if (m.walkable(r.pos) && m.tiles[r.pos] !== Tile.Water) {
        const templo = ob?.calidad(r.pos) != null;
        if (templo !== r.templo) {
          r.templo = templo;
          this.version++;
        }
        continue;
      }
      this.ritos = this.ritos.filter((x) => x !== r);
      sim.say(RITO.perdido(this.espNombre(this.credos[r.k]?.e ?? 0)));
      this.version++;
    }
    for (let k = 0; k < this.credos.length; k++) {
      const f = this.fieles(k, adultos);
      const rito = this.ritos.find((r) => r.k === k);
      if (rito) {
        this.ritoDias[k] = 0;
        for (const p of f) this.animoAdd(p, rito.templo ? ANIMO.rezaTemplo : ANIMO.reza, rito.templo ? 3 : 2, DIARIO);
        continue;
      }
      const antes = this.ritoDias[k] ?? 0;
      this.ritoDias[k] = f.length >= DOCTRINA_CREYENTES ? Math.min(999, antes + 1) : 0;
      if ((antes >= RITO_PIDE) !== (this.ritoDias[k] >= RITO_PIDE)) this.version++;
      if (this.ritoDias[k] >= RITO_PIDE + RITO_PESA) for (const p of f) this.animoAdd(p, ANIMO.ritoNadie, -2, DIARIO);
    }
  }

  /** Orden "Aquí el rito": el lugar del primer credo que lo pide. */
  ponerRito(pos: number): boolean {
    const sim = this.sim;
    const m = sim.map;
    const k = this.ritoPiden().find((x) => !this.ritos.some((r) => r.k === x));
    if (k === undefined || !this.ritoLibre(pos)) return false;
    const templo = obrasOf(sim)?.calidad(pos) != null;
    this.ritos.push({ pos, k, desde: sim.tick, templo });
    this.ritoDias[k] = 0;
    this.stats.ritos++;
    const E = this.espNombre(this.credos[k].e);
    this.record(2, "sociedad:rito", RITO.cronica(E, templo));
    sim.say(RITO.barra(E));
    void m;
    return true;
  }

  /** ¿Se puede poner el rito en `pos`? Suelo libre, sin agua, sin obra, sin otro rito al lado. */
  private ritoLibre(pos: number): boolean {
    const m = this.sim.map;
    if (pos < 0 || pos >= m.size || !m.walkable(pos) || m.tiles[pos] !== Tile.Open || m.marks[pos]) return false;
    if (obrasOf(this.sim)?.obraAt(pos)) return false;
    for (const r of this.ritos) if (m.zOf(r.pos) === m.zOf(pos) && Math.max(Math.abs(m.xOf(r.pos) - m.xOf(pos)), Math.abs(m.yOf(r.pos) - m.yOf(pos))) < 3) return false;
    return true;
  }

  quitarRito(pos: number): boolean {
    const r = this.ritos.find((x) => x.pos === pos);
    if (!r) return false;
    this.ritos = this.ritos.filter((x) => x !== r);
    for (const p of this.fieles(r.k, this.adultos())) this.animoAdd(p, ANIMO.ritoQuitado, -4, 5 * TICKS_PER_DAY);
    this.sim.say(RITO.quitado(this.espNombre(this.credos[r.k]?.e ?? 0)));
    this.version++;
    return true;
  }

  /** Lo que las obras ponen en Pendientes (deseos): el lugar del rito que piden los creyentes. */
  deseos(): ObrasPendiente[] {
    const m = this.sim.map;
    const out: ObrasPendiente[] = [];
    const adultos = this.adultos();
    for (const k of this.ritoPiden()) {
      if (this.ritos.some((r) => r.k === k)) continue;
      const n = this.fieles(k, adultos).length;
      const p = this.habla;
      out.push({ texto: RITO.deseo(n, this.espNombre(this.credos[k].e)), x: p >= 0 ? m.xOf(p) : -1, y: p >= 0 ? m.yOf(p) : -1, z: p >= 0 ? m.zOf(p) : -1 });
    }
    return out;
  }

  // ---------------------------------------------------------------- lo viejo que se extraña

  private viejoDia(adultos: number[]): void {
    const sim = this.sim;
    const pe = this.pe!;
    const er = erasOf(sim);
    const era = er ? er.st.era : 0;
    if (this.eraVista < 0) this.eraVista = era;
    if (era > this.eraVista) {
      const vieja = Math.min(this.eraVista, ANTES.length - 1);
      const lista = ANTES[vieja];
      // "Lo de todos" y "La casa de los mayores" guardan lo de siempre: los viejos no extrañan (2026-12-24).
      const guarda = tieneForma(sim, "comun") || tieneForma(sim, "mayores");
      if (!guarda)
        for (const p of adultos)
          if (pe.lifeStage(p) === 2 || this.valor(p, V.tradicion) >= 10) this.extranan.push([p, p % lista.length, vieja, sim.tick + 3 * TICKS_PER_YEAR]);
      this.version++;
    }
    this.eraVista = era;
    const n = this.extranan.length;
    this.extranan = this.extranan.filter((e) => e[3] > sim.tick && this.vivo(e[0]));
    if (n !== this.extranan.length) this.version++;
    for (const [p, i, e] of this.extranan) this.animoAdd(p, ANIMO.extrana(ANTES[e]?.[i] ?? "lo de antes"), -2, DIARIO);
  }

  // ---------------------------------------------------------------- el rango

  /** Rango en el reparto de camas (gancho de las obras): la Voz, el consejo, quien codicia; el austero al final. */
  rango(p: number): number {
    if (p < 0 || !this.pe || p >= this.pe.count) return 0;
    if (p === this.voz) return 3;
    if (this.consejoM.includes(p)) return 2;
    const cl = this.leyHook?.rangoClase(p) ?? 0;
    if (cl) return cl;
    if (this.codicioso(p)) return 1;
    if (this.austero(p)) return -1;
    return 0;
  }

  /** Envidia, codicia y austeridad por la cama de cada uno (la calidad del cuarto, una vez por cama). */
  private rangoDia(adultos: number[]): void {
    const sim = this.sim;
    const ob = obrasOf(sim);
    const pe = this.pe!;
    if (!ob) return;
    const cache = new Map<number, number>();
    const q = new Map<number, number>();
    let max = -1;
    let sinCama = false;
    for (const p of adultos) {
      const a = pe.agentOf[p];
      const c = a >= 0 ? ob.camaDe(a) : -1;
      let v = -1;
      if (c >= 0) {
        v = cache.get(c) ?? -2;
        if (v === -2) {
          v = ob.calidad(c)?.tramo ?? 0;
          cache.set(c, v);
        }
      } else sinCama = true;
      q.set(p, v);
      if (v > max) max = v;
    }
    if (!this.rangoDicho && this.voz >= 0 && sinCama && (q.get(this.voz) ?? -1) >= 0 && this.rango(this.voz) > 0) {
      this.rangoDicho = true;
      sim.say(RANGO.barra(first(this.name(this.voz))));
    }
    for (const p of adultos) {
      const v = q.get(p)!;
      if (this.facet(p, F.vanidad) > TRAIT_HIGH && v < max) {
        // Envidia: alguien que no aprecia (de sus relaciones) duerme mejor. O(MAX_RELATIONS).
        let o = -1;
        const base = p * MAX_RELATIONS;
        for (let k = 0; k < MAX_RELATIONS; k++) {
          const x = pe.relO[base + k] - 1;
          if (x < 0 || x === p || pe.relOp[base + k] >= 0) continue;
          const qx = q.get(x);
          if (qx !== undefined && qx > v && (o < 0 || x < o)) o = x;
        }
        if (o >= 0) this.animoAdd(p, ANIMO.envidia(first(this.name(o))), -2, DIARIO);
      }
      if (this.codicioso(p) && v < max) this.animoAdd(p, ANIMO.codicia, -1, DIARIO);
      else if (this.austero(p) && v === 0) this.animoAdd(p, ANIMO.austero, 1, DIARIO);
    }
  }

  // ---------------------------------------------------------------- en el mapa

  /** La piedra del habla: junto al círculo de los mayores, o junto a la hoguera; no se mueve sin motivo. */
  private hablaDia(): void {
    const sim = this.sim;
    const m = sim.map;
    if (this.voz < 0 && !this.pend.some((p) => p.tipo === "suc")) return;
    const circ = vistaGanchos(sim)?.circulo() ?? -1;
    const centro = circ >= 0 ? circ : obrasOf(sim)?.ancla().pos ?? -1;
    if (centro < 0) return;
    const h = this.habla;
    const cheb = (a: number, b: number) => (m.zOf(a) !== m.zOf(b) ? 99 : Math.max(Math.abs(m.xOf(a) - m.xOf(b)), Math.abs(m.yOf(a) - m.yOf(b))));
    if (h >= 0 && m.walkable(h) && m.tiles[h] === Tile.Open && cheb(h, centro) <= (circ >= 0 ? 2 : 8)) return;
    const x0 = m.xOf(centro), y0 = m.yOf(centro), z = m.zOf(centro);
    const ob = obrasOf(sim);
    for (const r of [2, 1, 3]) {
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !m.inBounds(x0 + dx, y0 + dy, z)) continue;
          const i = m.idx(x0 + dx, y0 + dy, z);
          if (!m.walkable(i) || m.tiles[i] !== Tile.Open || m.marks[i] || ob?.obraAt(i) || this.ritos.some((k) => k.pos === i)) continue;
          if (i !== this.habla) {
            this.habla = i;
            this.version++;
          }
          return;
        }
    }
  }

  /** Cosa en pleito (con casilla) y sus dos partes. */
  private disputas(): { pos: number; cosa: string; a: number; b: number }[] {
    const out: { pos: number; cosa: string; a: number; b: number }[] = [];
    for (const pd of this.pend) {
      if (pd.tipo !== "her" && pd.tipo !== "falso") continue;
      const c = this.cosas.find((k) => k.id === pd.cosa);
      if (!c || c.t === CosaTipo.Objeto) continue;
      out.push({ pos: c.pos, cosa: this.cosaNombre(c), a: pd.a, b: pd.tipo === "her" ? pd.b : pd.f });
    }
    return out;
  }

  private pozosHechos(): number[] {
    const ob = aguaOf(this.sim)?.obras;
    return ob ? ob.pozos.filter((p) => p.done >= p.depth).map((p) => p.pos) : [];
  }

  /** Marcas del nivel z para el dibujo, de a cuatro: tipo (MK_*), x, y, dato. */
  nivel(z: number): Int16Array {
    const m = this.sim.map;
    const out: number[] = [];
    const push = (t: number, pos: number, d: number) => {
      if (pos >= 0 && m.zOf(pos) === z) out.push(t, m.xOf(pos), m.yOf(pos), d);
    };
    if (this.habla >= 0) {
      const suc = this.pend.some((p) => p.tipo === "suc") || this.voz < 0;
      const r = suc ? 0 : this.respaldo().total;
      push(MK_HABLA, this.habla, suc ? 3 : r >= 60 ? 2 : r >= 35 ? 1 : 0);
    }
    for (const r of this.ritos) push(MK_RITO, r.pos, r.k + (r.templo ? 2 : 0));
    for (const d of this.disputas()) push(MK_DISPUTA, d.pos, 0);
    if (this.ronda.on) {
      const day = Math.floor(this.sim.tick / TICKS_PER_DAY);
      for (const p of this.pozosHechos()) push(MK_TURNO, p, day % RONDA_TURNOS);
    }
    this.leyHook?.nivel(push);
    return Int16Array.from(out);
  }

  /** Lo que la tarjeta de la casilla dice de la sociedad, o null. */
  tile(i: number): SociedadTile | null {
    const lt = this.leyHook?.tile(i);
    if (lt) return lt;
    const r = this.ritos.find((x) => x.pos === i);
    if (r) {
      const c = this.credos[r.k];
      return { titulo: RITO.titulo(r.templo, this.espNombre(c?.e ?? 0)), texto: RITO.texto(this.fieles(r.k, this.adultos()).length, c?.manda ?? ""), rito: "quitar" };
    }
    if (i === this.habla && this.habla >= 0)
      return this.voz >= 0 ? { titulo: MARCA.habla, texto: MARCA.hablaTexto(this.name(this.voz), this.respaldo().total) } : { titulo: MARCA.habla, texto: MARCA.hablaVacia };
    let turno = "";
    if (this.ronda.on && this.pozosHechos().includes(i)) {
      const t = this.turnoHoy(this.adultos()).map((p) => first(this.name(p)));
      turno = MARCA.turnoTexto(t.length ? t.join(", ") : "nadie");
    }
    const d = this.disputas().find((x) => x.pos === i);
    if (d) return { titulo: MARCA.disputa, texto: MARCA.disputaTexto(d.cosa, d.a >= 0 ? this.name(d.a) : "todos", this.name(d.b)) + (turno ? ` ${turno}` : "") };
    if (turno) return { titulo: MARCA.turno, texto: turno };
    const k = this.ritoPiden().find((x) => !this.ritos.some((q) => q.k === x));
    if (k !== undefined && this.ritoLibre(i)) return { titulo: RITO.boton.replace("⛩ ", ""), texto: RITO.tarjetaDeseo(this.espNombre(this.credos[k].e)), rito: "poner" };
    return null;
  }

  private credoView(k: number, adultos: number[]): CredoView {
    const c = this.credos[k];
    const lo = loreOf(this.sim);
    const sp = lo?.st.spirits[c.e];
    const d = DOCTRINA[sp?.es[0] ?? 0];
    const E = this.espNombre(c.e);
    const f = this.fieles(k, adultos);
    let lejos = 0;
    const causa = new Map<string, number>();
    const cx = this.lejCtx(adultos);
    if (k === 0)
      for (const p of f) {
        const l = this.lejania(p, cx);
        if (l.v < LEJOS_UMBRAL) continue;
        lejos++;
        if (l.causas[0]) causa.set(l.causas[0], (causa.get(l.causas[0]) ?? 0) + 1);
      }
    const top = [...causa].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0];
    const lineas = [FE.nace(c.fuente), FE.manda(c.manda)];
    if (d) lineas.push(FE.permite(d.permite), FE.castiga(d.castiga), FE.promete(d.promete));
    lineas.push(f.length ? FE.creyentes(f.length, lejos) + (top ? ` ${FE.seAleja(top[0])}.` : "") : FE.nadieSigue);
    const rito = this.ritos.find((r) => r.k === k);
    const pe = this.pe;
    return {
      nombre: k === 0 ? FE.doctrina(E) : FE.palabra(E),
      lineas,
      creyentes: f.length,
      lejos,
      ...(c.profeta >= 0 ? { profeta: { id: c.profeta, name: this.name(c.profeta), agent: pe && this.vivo(c.profeta) ? pe.agentOf[c.profeta] : -1 } } : {}),
      ...(rito ? { rito: RITO.titulo(rito.templo, E) } : {}),
    };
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
      fe: this.feView(adultos),
      ...(this.consejoM.length ? { consejo: CONSEJO.panel(joinY(this.consejoM.map((p) => first(this.name(p))))) } : {}),
      ...(this.leyHook ? { leyes: this.leyHook.view() } : {}),
    };
  }

  private feView(adultos: number[]): SociedadView["fe"] {
    if (!loreOf(this.sim)) return { credos: [] };
    if (!this.credos.length) return { credos: [], sin: FE.sinDoctrina };
    const d = this.deseos()[0];
    return { credos: this.credos.map((_, k) => this.credoView(k, adultos)), ...(d ? { deseo: d.texto } : {}) };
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
    // Tramo 2: en qué cree, si se aleja, qué extraña.
    const k = this.credoDe(p);
    if (k >= 0) {
      const E = this.espNombre(this.credos[k].e);
      out.fe = k === 1 ? FE.sigue(E) : FE.cree(this.espNombre(this.credos[0].e));
      if (k === 0) {
        const l = this.lejania(p);
        if (l.v >= LEJOS_UMBRAL && l.causas[0]) out.lejos = FE.seAleja(l.causas[0]);
      }
    }
    const x = this.extranan.find((e) => e[0] === p);
    if (x) out.extrana = ANIMO.extrana(ANTES[x[2]]?.[x[1]] ?? "lo de antes");
    this.leyHook?.persona(p, out);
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
      credos: this.credos,
      alejaE: this.alejaE,
      alejaDias: this.alejaDias,
      ultimoCisma: this.ultimoCisma,
      exigidos: this.exigidos,
      ritos: this.ritos,
      ritoDias: this.ritoDias,
      habla: this.habla,
      eraVista: this.eraVista,
      extranan: this.extranan,
      consejoM: this.consejoM,
      ultimoPide: this.ultimoPide,
      rangoDicho: this.rangoDicho,
    };
    return new TextEncoder().encode(JSON.stringify(data)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
    if (d.v !== FORMAT && d.v !== 1) return; // otro formato: empieza de cero (el 1, del tramo 1, carga sin lo del tramo 2)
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
    if (d.v === 1) return;
    this.credos = d.credos;
    this.alejaE = d.alejaE;
    this.alejaDias = d.alejaDias;
    this.ultimoCisma = d.ultimoCisma;
    this.exigidos = d.exigidos;
    this.ritos = d.ritos;
    this.ritoDias = d.ritoDias;
    this.habla = d.habla;
    this.eraVista = d.eraVista;
    this.extranan = d.extranan;
    this.consejoM = d.consejoM;
    this.ultimoPide = d.ultimoPide;
    this.rangoDicho = d.rangoDicho;
  }
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const joinY = (xs: string[]): string => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}` : xs[0] ?? "");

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
  // Tramo 2: el lugar del rito (deseo de los creyentes: lo pone el jugador con un toque, o lo quita).
  sim.onCommand("sociedad", (_s, c: Command) => {
    if (c.type !== "sociedad") return;
    if (c.act === "rito") mod.ponerRito(c.pos);
    else if (c.act === "quitar_rito") mod.quitarRito(c.pos);
  });
  // Tramo 2, por las obras sin reescribirlas: el rango en el reparto del alba y el deseo del lugar del rito en Pendientes.
  const obr = obrasOf(sim);
  if (obr) {
    obr.rangoHook = (p) => mod.rango(p);
    const prevAv = obr.avisosHook;
    obr.avisosHook = () => [...(prevAv ? prevAv() : []), ...mod.deseos()];
  }
  sim.addSystem({ name: "sociedad", period: PERIOD, offset: OFFSET, run: () => mod.run() });
  sim.saveHooks.set(SOCIEDAD_BLOB, () => mod.serialize());
  // Tramo 3: leyes, clases y gobierno (bloque propio "leyes").
  installLeyes(sim, mod);
  return mod;
}
