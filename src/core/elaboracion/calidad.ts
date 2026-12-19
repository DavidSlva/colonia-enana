/**
 * Fase 6g, tramo 1: la calidad con causa (regla 5 de "Elaboración", ficha S1). Puro: sin Sim, sin azar propio (la
 * suerte llega ya tirada). Lo usan el módulo, la tarjeta y la prueba "nunca miente".
 *
 * Puntos de mano (el gusto todavía no: ver la decisión del tramo 2; la costumbre desde el tramo 2): nivel del oficio (0..20), herramienta con
 * que se hace (−4..+3), lugar (−2..+2, `tallerDeOficio(...).lugar` de obras.ts), material (−3, 0, +2), ánimo (−3..+2) y
 * suerte (−2..+2, dos tiradas de 0..2 menos 2). Grado: hasta 2 tosco; 3–8 común; 9–13 bueno; 14–18 fino; desde 19 de
 * maestro si el nivel es al menos 12 (si no, fino y "le falta oficio para más"). La obra no sale de esta cuenta.
 *
 * La línea del porqué nombra las DOS causas que más sumaron y la que más restó, sin contar la suerte (la suerte se dice
 * aparte, solo si movió el grado). Desempate fijo: nivel, herramienta, lugar, material, ánimo.
 */
import {
  CAUSA, FALTA_OFICIO, GRADO_DESDE, Grado, LUGAR_CAUSA, LUGAR_COCER, MAESTRO_NIVEL, MATERIALES, NUM_PTS,
  PTS_ANIMO, PTS_COSTUMBRE, PTS_MANO, PTS_HERR, PTS_LUGAR, PTS_MAT, PTS_NIVEL, PTS_SUERTE, SUERTE, ELAB, Forma, gradoDe,
  COSTUMBRE_DESDE,
} from "../../content/formas";

/** Grado de una suma de puntos con el nivel del autor. */
export function gradoDePuntos(total: number, nivel: number): Grado {
  if (total < GRADO_DESDE[0]) return Grado.Tosco;
  if (total < GRADO_DESDE[1]) return Grado.Comun;
  if (total < GRADO_DESDE[2]) return Grado.Bueno;
  if (total < GRADO_DESDE[3] || nivel < MAESTRO_NIVEL) return Grado.Fino;
  return Grado.Maestro;
}

/** Suma de los puntos (las piezas del tramo 1 traen seis: la costumbre que falta cuenta 0). */
export const sumaPuntos = (pts: ArrayLike<number>, o = 0): number => {
  let s = 0;
  for (let k = 0; k < NUM_PTS; k++) s += pts[o + k] || 0;
  return s;
};

/** Puntos de costumbre (regla 11): piezas de esa familia hechas en la vida. */
export function puntosCostumbre(n: number): number {
  return n >= COSTUMBRE_DESDE[2] ? 3 : n >= COSTUMBRE_DESDE[1] ? 2 : n >= COSTUMBRE_DESDE[0] ? 1 : 0;
}

/** Grado de una pieza (puntos guardados desde `o`). */
export function gradoDe6(pts: ArrayLike<number>, o = 0): Grado {
  return gradoDePuntos(sumaPuntos(pts, o), pts[o + PTS_NIVEL]);
}

/** Puntos de ánimo (regla 5): de −3 en crisis o agotado a +2 contento. `mood` de −100 a 100. */
export function puntosAnimo(mood: number, crisis: boolean): number {
  if (crisis) return -3;
  if (mood >= 40) return 2;
  if (mood >= 10) return 1;
  if (mood > -20) return 0;
  if (mood > -50) return -1;
  return -2;
}

/** Suerte de dos tiradas de 0..2: de −2 a +2 (±2 sale 1 de cada 9). */
export const suerte = (r1: number, r2: number): number => r1 + r2 - 2;

/** Orden fijo de desempate de las causas (la suerte no se nombra: se dice aparte). */
export const ORDEN_CAUSAS: readonly number[] = [PTS_NIVEL, PTS_HERR, PTS_LUGAR, PTS_MAT, PTS_ANIMO, PTS_COSTUMBRE, PTS_MANO];

/** Las causas que se nombran: dos que más sumaron (índices de puntos) y la que más restó (o -1). Sin la suerte. */
export function causas(pts: ArrayLike<number>, o = 0): { suman: number[]; resta: number } {
  const ord = ORDEN_CAUSAS;
  const v = (k: number) => pts[o + k] || 0;
  const suman = ord.filter((k) => v(k) > 0).sort((a, b) => v(b) - v(a) || ord.indexOf(a) - ord.indexOf(b)).slice(0, 2);
  let resta = -1;
  for (const k of ord) if (v(k) < 0 && (resta < 0 || v(k) < v(resta))) resta = k;
  return { suman, resta };
}

/** Lo que hace falta para decir una causa en palabras (la tarjeta lo arma con el nombre del autor). */
export interface CausaCtx {
  forma: number;
  mat: number;
  /** Nombre de pila del autor ("Orla"). */
  autor: string;
  /** Grado del percutor con que se hizo (-1 sin percutor). */
  herrGrado: number;
  /** Piezas de su familia que llevaba hechas el autor al hacerla (la costumbre). */
  costumbre?: number;
}

/** Una causa en palabras. */
export function causaTexto(k: number, v: number, ctx: CausaCtx, nivel: number): string {
  switch (k) {
    case PTS_NIVEL:
      return CAUSA.nivel(ctx.autor, nivel);
    case PTS_HERR:
      return ctx.forma === Forma.Vasija ? (v < 0 ? "sin alisador" : "su alisador") : ctx.forma === Forma.Abrigo || ctx.forma === Forma.Odre ? CAUSA.aguja(v < 0 ? -1 : 1) : CAUSA.herr(ctx.herrGrado);
    case PTS_LUGAR:
      return ctx.forma === Forma.Vasija ? (LUGAR_COCER[v] ?? "su fosa") : (LUGAR_CAUSA[v] ?? "su rincón");
    case PTS_MAT:
      return MATERIALES[ctx.mat]?.causa ?? "el material";
    case PTS_ANIMO:
      return CAUSA.animo(v);
    case PTS_COSTUMBRE:
      return CAUSA.costumbre(ctx.costumbre ?? COSTUMBRE_DESDE[Math.max(0, Math.min(2, v - 1))]);
    case PTS_MANO:
      return CAUSA.mano(ctx.autor);
  }
  return "";
}

/**
 * La línea del porqué de una pieza (ficha §4): "Bueno: las manos de Orla (nivel 7) y cuarcita escogida. Le restó:
 * tallado al aire." Más la suerte si movió el grado, y "le falta oficio" si un fino pudo ser de maestro.
 */
export function porque(pts: ArrayLike<number>, ctx: CausaCtx, o = 0): string {
  const nivel = pts[o + PTS_NIVEL];
  const total = sumaPuntos(pts, o);
  const g = gradoDePuntos(total, nivel);
  const sinSuerte = gradoDePuntos(total - (pts[o + PTS_SUERTE] || 0), nivel);
  const { suman, resta } = causas(pts, o);
  let s = ELAB.porque(
    gradoDe(ctx.forma, g),
    suman.map((k) => causaTexto(k, pts[o + k] || 0, ctx, nivel)),
    resta >= 0 ? causaTexto(resta, pts[o + resta] || 0, ctx, nivel) : "",
  );
  if (g > sinSuerte) s += ` ${SUERTE.sube(ctx.forma)}`;
  else if (g < sinSuerte) s += ` ${SUERTE.baja(ctx.forma, g)}`;
  if (g === Grado.Fino && total >= GRADO_DESDE[3] && nivel < MAESTRO_NIVEL) s += ` ${FALTA_OFICIO}`;
  return s;
}

/** Puntos de un percutor de grado `g` (-1 sin percutor). */
export { HERR_PUNTOS, SIN_HERR } from "../../content/formas";
export { PTS_ANIMO, PTS_HERR, PTS_LUGAR, PTS_MAT, PTS_NIVEL, PTS_SUERTE, PTS_COSTUMBRE, PTS_MANO, NUM_PTS };
