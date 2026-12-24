/**
 * Estado guardado de la magia (MD2, bloque "magia", JSON, FORMAT 1). Ver magia/index.ts.
 *
 * El bloque existe solo desde el primer uso de lo arcano (una exposición que abre una técnica, el ajuste tocado por el
 * jugador): mientras tanto la partida es la de antes. Todo en enteros; días de la partida (1 = primero).
 */
import { MAGIA_FORMAT, type AjusteArcano, type Marca, type LugarPoderK, type DesbordeK, type Escuela, type BrebajeK } from "./api";
import type { Eslabon } from "../dioses/api";

/** Lo que se guarda de quien usa lo arcano: hondura y lo que la subió (para la causa de la ficha). */
export interface LanzadorG {
  p: number;
  h: number;
  /** Último uso: día y de qué ("ruego" | "marca" | "vela" | "larga"), con el nombre del dios o del lugar. */
  dia: number;
  que: string;
  de: string;
  /** Marcas grabadas o repasadas en los últimos 7 días (días de cada una). */
  marcas: number[];
  /** Día de su última vela sola. */
  vela: number;
}

/** Una marca con su id (para la carta de la vuelta), la vuelta pendiente y lo que ya obró. */
export interface MarcaG extends Marca {
  id: number;
  /** Día en que la vuelta obra (la señal se ve antes); -1 = no hay vuelta pendiente. */
  vuelta: number;
}

/** Lo que el lugar de poder guarda de su vida (el resto sale de la semilla: lugares.ts). */
export interface LugarG {
  /** Índice en la lista de la semilla. */
  n: number;
  /** Clase nueva tras un desborde ("el lugar despierta"), o "" (la de la semilla). */
  k: LugarPoderK | "";
  nombre: string;
  /** Día hasta el que está cansado (-1 = no). */
  cansado: number;
  /** Velas de esta estación y la estación. */
  velas: number;
  est: number;
  apagado: boolean;
  /** Alguien veló aquí alguna vez. */
  velado: boolean;
  /** Lo mostró una visión (se sabe dónde está aunque nadie cavó a su lado). */
  revelado?: boolean;
}

/** Una propuesta de marca esperando respuesta. */
export interface PropuestaG {
  card: number;
  k: Marca["k"];
  i: number;
  autor: number;
}

/** Una vigilia larga pedida esperando que se elija para qué. */
export interface VigiliaG {
  card: number;
  p: number;
  lugar: number;
  /** Opciones de la carta, en orden: "linea" | "vision" | "dios:{e}" | "no". */
  ops: string[];
}

/** Un desborde en el registro (para el "¿Por qué?", T10 y T11). Tope DESBORDES_LOG. */
export interface DesbordeG {
  dia: number;
  escuela: Escuela;
  k: DesbordeK;
  p: number;
  que: string;
  cadena: Eslabon[];
}
export const DESBORDES_LOG = 40;

/** MD4: una vasija hecha (ungüento guardado): clase, grado (0 tosco..4 maestro), autor, día y material. */
export interface VasijaG {
  k: BrebajeK;
  g: number;
  autor: number;
  dia: number;
  mat: string;
}
/** MD4: un brebaje que obra en `p` hasta el día `hasta`. */
export interface TomaG {
  p: number;
  k: BrebajeK;
  g: number;
  autor: number;
  hasta: number;
}
/** MD4: la olla que silba (señal del desborde "estalla"): estalla el día `dia` si nadie la aparta. */
export interface OllaG {
  autor: number;
  pos: number;
  dia: number;
  k: BrebajeK;
}
/** MD4: la carta de un brebaje pedido, o la de una Callada. */
export interface PedidoG {
  card: number;
  p: number;
  k: BrebajeK;
  mat: string;
  autor: number;
}
export interface CharlaG {
  card: number;
  h: number;
  m: number;
  pos: number;
  /** "saber:{id}" | "dejar" | "vio" | "no". */
  ops: string[];
}
/** MD4: lo que se guarda de la Mezcla y la Callada (todo opcional en el bloque: sin uso, no se escribe). */
export interface Md4G {
  vasijas: VasijaG[];
  tomas: TomaG[];
  /** Días en que tomó un brebaje cada persona (los últimos), [p, día]. */
  ultimas: [number, number][];
  /** Lo piden: [p, hasta]. Mudados por un desborde: [p, hasta]. */
  piden: [number, number][];
  mudados: [number, number][];
  olla: OllaG | null;
  pedidos: PedidoG[];
  charlas: CharlaG[];
  /** Muertos con quienes se habló: [muerto, día]. Muertos que no se van: [muerto, casilla, hasta]. */
  hablaron: [number, number][];
  noSeVan: [number, number, number][];
  /** Años que envejeció cada quien por hablar: [p, años]. */
  envejecio: [number, number][];
}
export function md4Vacio(): Md4G {
  return { vasijas: [], tomas: [], ultimas: [], piden: [], mudados: [], olla: null, pedidos: [], charlas: [], hablaron: [], noSeVan: [], envejecio: [] };
}

export interface StatsMagia {
  ruegos: number;
  respondidos: number;
  marcas: number;
  repasos: number;
  sostuvo: number;
  velas: number;
  largas: number;
  desbordes: number;
  /** Lo que la magia ahorró (T4): comida que no se pudrió, derrumbes que no cayeron. */
  ahorroComida: number;
  /** MD4: mezclas hechas, ungüentos usados, brebajes tomados y Calladas. */
  mezclas?: number;
  unguentos?: number;
  brebajes?: number;
  calladas?: number;
}

export function statsVacias(): StatsMagia {
  return { ruegos: 0, respondidos: 0, marcas: 0, repasos: 0, sostuvo: 0, velas: 0, largas: 0, desbordes: 0, ahorroComida: 0 };
}

export class MagiaEstado {
  ajuste: AjusteArcano = "siempre";
  /** Técnicas que la colonia ya vio (las abre a la indagación: `Saber.arcanoAbre`). */
  abiertos: string[] = [];
  lanzadores: LanzadorG[] = [];
  marcas: MarcaG[] = [];
  lugares: LugarG[] = [];
  props: PropuestaG[] = [];
  vigilias: VigiliaG[] = [];
  /** Casillas vetadas para marcas ("Aquí no"), con el día hasta el que valen. */
  noAqui: [number, number][] = [];
  /** Último día de una propuesta, del ruego de la colonia a cada dios ([espíritu, día]) y de una visión. */
  propDia = -1;
  ruegoDia: [number, number][] = [];
  visionDia = -1;
  /** Efectos que obran unos días: la visión (avisoExtra "director"). [clase, hasta (tick)]. */
  efectos: [string, number][] = [];
  /** Momentos de la primera vez ya dados (ids). */
  primeras: string[] = [];
  desbordes: DesbordeG[] = [];
  nextId = 1;
  stats: StatsMagia = statsVacias();
  /** MD4 (FORMAT 2). */
  md4: Md4G = md4Vacio();

  serialize(): ArrayBuffer {
    const o = {
      f: MAGIA_FORMAT,
      aj: this.ajuste,
      ab: this.abiertos,
      la: this.lanzadores,
      ma: this.marcas,
      lu: this.lugares,
      pr: this.props,
      vi: this.vigilias,
      na: this.noAqui,
      pd: this.propDia,
      rd: this.ruegoDia,
      vd: this.visionDia,
      ef: this.efectos,
      pm: this.primeras,
      de: this.desbordes,
      id: this.nextId,
      st: this.stats,
      ...(Object.values(this.md4).some((v) => (Array.isArray(v) ? v.length > 0 : v !== null)) ? { m4: this.md4 } : {}),
    };
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  static deserialize(buf: ArrayBuffer): MagiaEstado {
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Record<string, unknown>;
    // FORMAT 1 (MD2) carga: no trae la Mezcla ni la Callada.
    if (o.f !== MAGIA_FORMAT && o.f !== 1) throw new Error(`magia: formato ${String(o.f)} desconocido`);
    const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
    const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
    const s = new MagiaEstado();
    s.ajuste = o.aj === "nada" || o.aj === "aprieta" ? o.aj : "siempre";
    s.abiertos = arr<string>(o.ab).filter((x) => typeof x === "string");
    s.lanzadores = arr<LanzadorG>(o.la);
    s.marcas = arr<MarcaG>(o.ma);
    s.lugares = arr<LugarG>(o.lu);
    s.props = arr<PropuestaG>(o.pr);
    s.vigilias = arr<VigiliaG>(o.vi);
    s.noAqui = arr<[number, number]>(o.na);
    s.propDia = num(o.pd, -1);
    s.ruegoDia = arr<[number, number]>(o.rd);
    s.visionDia = num(o.vd, -1);
    s.efectos = arr<[string, number]>(o.ef);
    s.primeras = arr<string>(o.pm);
    s.desbordes = arr<DesbordeG>(o.de);
    s.nextId = num(o.id, 1);
    s.stats = { ...statsVacias(), ...((o.st as StatsMagia) ?? {}) };
    const m4 = (o.m4 ?? {}) as Partial<Md4G>;
    const v = md4Vacio();
    s.md4 = {
      vasijas: arr<VasijaG>(m4.vasijas),
      tomas: arr<TomaG>(m4.tomas),
      ultimas: arr<[number, number]>(m4.ultimas),
      piden: arr<[number, number]>(m4.piden),
      mudados: arr<[number, number]>(m4.mudados),
      olla: m4.olla && typeof m4.olla === "object" ? m4.olla : v.olla,
      pedidos: arr<PedidoG>(m4.pedidos),
      charlas: arr<CharlaG>(m4.charlas),
      hablaron: arr<[number, number]>(m4.hablaron),
      noSeVan: arr<[number, number, number]>(m4.noSeVan),
      envejecio: arr<[number, number]>(m4.envejecio),
    };
    return s;
  }
}
