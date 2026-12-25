/**
 * Fase 7b, tramo 2: el apego de una ciudad hija a la principal (docs/diseno.md, "Varias ciudades", reglas 9 y 10).
 *
 * Puro y en enteros: recibe lo que se sabe de la ciudad (distancia, tributo, cultura, lengua, gobernador, hambre, lo
 * que dio y recibió, parientes, el favor de las peticiones) y devuelve el apego al que tiende con cada causa por
 * separado (lo que dice "¿Por qué?"). El módulo mueve el apego hacia ahí de a poco (un número que se ve moverse) y,
 * en el tramo tibio, la causa que más pesa decide qué pide la ciudad: nada de esto es un evento fijo.
 */
import { NUM_VALUES } from "../people/data";
import { CIUDADES_TXT as T } from "../../content/ciudades";
import { APEGO_LEYES } from "../../content/leyes";

/** Desde dónde parte el apego de una ciudad hija sin nada a favor ni en contra. */
export const APEGO_BASE = 72;
export const FIEL = 60;
export const TIBIA = 30;
export const DISCOLA = 10;
/** Deriva de la lengua desde la que la ciudad se nombra en su dialecto (ver `CiudadesModule.derivar`). */
export const DIALECTO_UMBRAL = 1000;

export type Tramo = "fiel" | "tibia" | "discola" | "ruptura";

export function tramoDe(apego: number): Tramo {
  return apego >= FIEL ? "fiel" : apego >= TIBIA ? "tibia" : apego >= DISCOLA ? "discola" : "ruptura";
}

/** Una causa del apego: `k` es su clase (decide qué pide la ciudad), `v` lo que suma o resta. */
export interface CausaApego {
  k: "distancia" | "tributo" | "cultura" | "lengua" | "gobernador" | "hambre" | "recibe" | "cuenta" | "parientes" | "favor" | "leyes";
  label: string;
  v: number;
}

export interface EntradaApego {
  dias: number;
  tributo: number;
  /** Valores medios (cultura) de la ciudad y de la principal (NUM_VALUES cada uno, −50..50). */
  vals: readonly number[];
  valsP: readonly number[];
  deriva: number;
  dialecto: boolean;
  /** Ambición (faceta 0..100) y valores del gobernador, o null sin gobernador. */
  gob: { nombre: string; amb: number; vals: readonly number[] } | null;
  hambre: boolean;
  /** Muertes de hambre recientes (decaen). */
  hambreRec: number;
  recibioRec: number;
  dio: number;
  recibio: number;
  parientes: number;
  favor: number;
  /** Fase 7, tramo 3: cuántas leyes de la ciudad difieren de las de la principal (`leyesDistintas`). */
  leyes?: number;
}

const idiv = (a: number, b: number) => Math.trunc(a / b);

/** Distancia media entre dos culturas (0..100): la suma de las diferencias de sus valores, por valor. */
export function distanciaCultura(a: readonly number[], b: readonly number[]): number {
  if (a.length < NUM_VALUES || b.length < NUM_VALUES) return 0;
  let d = 0;
  for (let i = 0; i < NUM_VALUES; i++) d += Math.abs(a[i] - b[i]);
  return idiv(d, NUM_VALUES);
}

/** Las causas del apego de hoy (sin las que valen 0), de la que más pesa a la que menos. */
export function causasApego(e: EntradaApego, extra: readonly CausaApego[] = []): CausaApego[] {
  const out: CausaApego[] = [];
  // Fase 9e: lo que suma otro módulo (el rencor de una guerra civil), con su etiqueta.
  for (const x of extra) if (x.v !== 0) out.push({ ...x });
  const add = (k: CausaApego["k"], label: string, v: number) => {
    if (v !== 0) out.push({ k, label, v });
  };
  add("distancia", T.cDistancia(e.dias), -Math.min(16, 2 * Math.max(0, e.dias - 2)));
  add("tributo", T.cTributo(e.tributo), [0, -8, -18][e.tributo] ?? 0);
  const dc = distanciaCultura(e.vals, e.valsP);
  add("cultura", T.cCultura, -Math.min(15, idiv(dc, 3)));
  add("lengua", e.dialecto ? T.cDialecto : T.cLengua, -Math.min(10, idiv(e.deriva, 100)) - (e.dialecto ? 4 : 0));
  if (e.gob) {
    let g = 0;
    if (e.gob.amb > 60) g -= Math.min(8, idiv(e.gob.amb - 60, 5));
    g -= Math.min(8, idiv(distanciaCultura(e.gob.vals, e.valsP), 4));
    add("gobernador", T.cGobernador(e.gob.nombre, e.gob.amb > 60), g);
  }
  add("hambre", T.cHambre, (e.hambre ? -14 : 0) - Math.min(10, 3 * e.hambreRec));
  add("recibe", T.cRecibe, Math.min(15, idiv(e.recibioRec, 20)));
  if (e.dio > 2 * e.recibio + 100) add("cuenta", T.cCuenta(e.dio, e.recibio), -Math.min(12, idiv(e.dio - 2 * e.recibio, 50)));
  add("parientes", T.cParientes(e.parientes), Math.min(12, 2 * e.parientes));
  add("favor", e.favor >= 0 ? T.cFavor : T.cDesaire, e.favor);
  add("leyes", APEGO_LEYES(e.leyes ?? 0), -Math.min(6, 2 * (e.leyes ?? 0)));
  out.sort((a, b) => Math.abs(b.v) - Math.abs(a.v) || (a.k < b.k ? -1 : 1));
  return out;
}

/** El apego al que tiende la ciudad hoy (0..100). */
export function metaApego(causas: readonly CausaApego[]): number {
  let v = APEGO_BASE;
  for (const c of causas) v += c.v;
  return Math.max(0, Math.min(100, v));
}

/** Lo que puede pedir una ciudad tibia, según la causa que más le pesa. */
export type PeticionTipo = "menos_tributo" | "comida" | "devolver" | "familias" | "gobernador" | "fiesta";

/**
 * Qué pide la ciudad: la causa en contra que más pesa y tiene un pedido posible. `principalDespierta`: las familias
 * solo se pueden mandar desde la ciudad que se mira (son personas con nombre).
 */
export function elegirPeticion(causas: readonly CausaApego[], tributo: number, principalDespierta: boolean): PeticionTipo {
  for (const c of causas) {
    if (c.v >= 0) continue;
    if (c.k === "tributo" && tributo > 0) return "menos_tributo";
    if (c.k === "hambre") return "comida";
    if (c.k === "cuenta") return "devolver";
    if (c.k === "distancia" && principalDespierta) return "familias";
    if (c.k === "gobernador") return "gobernador";
    if (c.k === "cultura" || c.k === "lengua") return "fiesta";
  }
  return "fiesta";
}

/** Fase 7, tramo 3: cuántas leyes ("ronda:0", id y forma) rigen en una ciudad y no en la otra, o al revés. */
export function leyesDistintas(a: readonly string[] | undefined, b: readonly string[] | undefined): number {
  const sa = new Set(a ?? []);
  const sb = new Set(b ?? []);
  let n = 0;
  for (const x of sa) if (!sb.has(x)) n++;
  for (const x of sb) if (!sa.has(x)) n++;
  return n;
}

/**
 * Fase 10, tramo 10e (src/core/mercado/liga.ts): causas del apego que suma la red de ciudades (las cartas rúnicas que
 * achican la distancia, la ciudad libre). Lo registra la liga por partida; sin él, nada cambia.
 */
export const apegoExtra = new WeakMap<object, (ciudad: number, dias: number) => CausaApego[]>();

/** Lo que resta la distancia en días (la misma cuenta de `causasApego`). */
export function pesoDistancia(dias: number): number {
  return Math.min(16, 2 * Math.max(0, dias - 2));
}

/** Las cartas rúnicas (Bronce, con 10c) devuelven la mitad de lo que resta la distancia; si en la ciudad leen, 2 más. */
export function causaCartas(dias: number, leen: boolean, label: string): CausaApego | null {
  const d = pesoDistancia(dias);
  if (d <= 0) return null;
  return { k: "distancia", label, v: Math.min(d, Math.trunc(d / 2) + (leen ? 2 : 0)) };
}

/**
 * Fase 11, tramo 11e (src/core/tren): encadena otras causas del apego sobre las que ya hay (las de la liga de la 10e),
 * sin romperlas: `f` recibe las causas del anterior y devuelve las suyas, que se suman.
 */
export function encadenarApego(sim: object, f: (ciudad: number, dias: number, antes: readonly CausaApego[]) => CausaApego[]): void {
  const base = apegoExtra.get(sim);
  apegoExtra.set(sim, (c, dias) => {
    const antes = base ? base(c, dias) : [];
    return [...antes, ...f(c, dias, antes)];
  });
}

/** El telégrafo devuelve lo que todavía resta la distancia (después de lo que ya devolvieron las cartas). */
export function causaTelegrafo(dias: number, antes: readonly CausaApego[], label: string): CausaApego | null {
  let ya = 0;
  for (const x of antes) if (x.k === "distancia" && x.v > 0) ya += x.v;
  const v = pesoDistancia(dias) - ya;
  return v > 0 ? { k: "distancia", label, v } : null;
}
