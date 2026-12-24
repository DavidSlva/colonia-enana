/**
 * Estado guardado de la magia (MD2, bloque "magia", JSON, FORMAT 1). Ver magia/index.ts.
 *
 * El bloque existe solo desde el primer uso de lo arcano (una exposición que abre una técnica, el ajuste tocado por el
 * jugador): mientras tanto la partida es la de antes. Todo en enteros; días de la partida (1 = primero).
 */
import { MAGIA_FORMAT, type AjusteArcano, type Marca, type LugarPoderK, type DesbordeK, type Escuela } from "./api";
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
    };
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  static deserialize(buf: ArrayBuffer): MagiaEstado {
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Record<string, unknown>;
    if (o.f !== MAGIA_FORMAT) throw new Error(`magia: formato ${String(o.f)} desconocido`);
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
    return s;
  }
}
