/**
 * Fase 7c, tramo 0: el valor de lo que se da y se recibe y lo que piden por encima de parejo. Puro (sin estado de la
 * partida): lo usan el módulo, la vista y las pruebas, que vuelven a calcular cada cláusula desde el estado.
 *
 * Valor = lo que la cosa es (unidades × valor de su categoría; la 6g sumará material, calidad, trabajo y autor) por quién
 * la mira (escasez o sobra de su tierra, gusto de su cultura, hartazgo, distancia). Cada factor es una cláusula en
 * porcentaje y se aplica en orden, en enteros, con piso: `v = floor(v · p / 100)`, nunca menos de 1.
 */
import {
  Cat,
  CATS,
  LE_FALTA,
  TIENE,
  SOBRA_PAGAN,
  SOBRA_TRAEN,
  DISTANCIA_POR_DIA,
  HARTAZGO_PCT,
  HARTAZGO_PISO,
  GUSTO_MIN,
  PIDE_BASE,
  PIDE_POR_NIVEL,
  PIDE_NIVEL_MAX,
  PIDE_AMIGOS,
  PIDE_DESCONFIAN,
  PIDE_FAVOR,
  FAVOR_UMBRAL,
  PIDE_MIN,
  PIDE_MAX,
  AMIGOS_EXTRA,
  type Clausula,
  type PideClausula,
} from "../../content/comercio";

/** Valor de cultura que pesa en cada categoría (id de VALUES en people/data), o −1. */
const GUSTO_VALOR: readonly number[] = [-1, -1, 6, 8, 8, -1, 7];

/** Una línea de la propuesta: un lote (o varios de la misma cosa) con su valor y sus cláusulas. */
export interface Linea {
  cat: Cat;
  /** Unidades. */
  n: number;
  /** Valor final para el clan (la medida sin nombre). */
  v: number;
  cl: Clausula[];
}

/** Aplica las cláusulas en orden (la primera es la base). */
export function aplicar(cl: readonly Clausula[]): number {
  let v = cl[0]?.k === "base" ? cl[0].p : 0;
  for (let k = 1; k < cl.length; k++) v = Math.max(1, Math.floor((v * cl[k].p) / 100));
  return v;
}

/** Lo que vale `n` unidades por lo que son (la cláusula base). */
export function base(cat: Cat, n: number): Clausula {
  return { k: "base", p: n * CATS[cat].valor };
}

/** ¿La tierra de ese bioma da esa categoría? */
export function tiene(bioma: number, cat: Cat): boolean {
  return (TIENE[bioma] ?? []).includes(cat);
}

/** Escasez o sobra en la tierra del clan para lo que le damos (null si no pesa). */
export function escasez(bioma: number, cat: Cat): Clausula | null {
  const f = (LE_FALTA[bioma] ?? []).find((e) => e[0] === cat);
  if (f) return { k: "escasez", p: f[1] };
  if (tiene(bioma, cat)) return { k: "sobra", p: SOBRA_PAGAN };
  return null;
}

/** Gusto de su cultura (valores −50..50 del clan), si el valor que pesa en esa categoría está marcado. */
export function gusto(values: readonly number[], cat: Cat): Clausula | null {
  const id = GUSTO_VALOR[cat];
  if (id < 0) return null;
  const v = values[id] ?? 0;
  if (Math.abs(v) < GUSTO_MIN) return null;
  // La naturaleza solo resta (desdeñan lo que sale de matar); las demás suman o restan.
  if (id === 8) return v > 0 ? { k: "gusto", p: 100 - v, n: id } : null;
  return { k: "gusto", p: 100 + v, n: id };
}

/** Hartazgo: `h` lotes de esa categoría ya dados a ese clan (sin recuperar) y `m` antes en este mismo trato. */
export function hartazgo(h: number, m = 0): Clausula | null {
  if (h + m <= 0) return null;
  return { k: "hartazgo", p: Math.max(HARTAZGO_PISO, 100 - HARTAZGO_PCT * (h + m)), n: h, m };
}

/** Lo que vale para el clan un lote que le damos. */
export function lineaDamos(cat: Cat, n: number, bioma: number, values: readonly number[], h: number, m = 0): Linea {
  const cl: Clausula[] = [base(cat, n)];
  for (const c of [escasez(bioma, cat), gusto(values, cat), hartazgo(h, m)]) if (c) cl.push(c);
  return { cat, n, v: aplicar(cl), cl };
}

/** Lo que vale para el clan lo que nos trae (su tierra lo da: barato; el viaje lo encarece). */
export function lineaRecibimos(cat: Cat, n: number, dias: number): Linea {
  const cl: Clausula[] = [base(cat, n), { k: "sobra", p: SOBRA_TRAEN }];
  if (dias > 0) cl.push({ k: "distancia", p: 100 + DISTANCIA_POR_DIA * dias, n: dias });
  return { cat, n, v: aplicar(cl), cl };
}

/** Lo que piden por encima de parejo, una cláusula por causa. */
export function pideDe(rel: number, fav: number, nivel: number, hacerAmigos: boolean): PideClausula[] {
  const out: PideClausula[] = [{ k: "base", p: PIDE_BASE }];
  const nv = Math.max(0, Math.min(PIDE_NIVEL_MAX, nivel));
  out.push({ k: "voz", p: -PIDE_POR_NIVEL * nv, n: nivel });
  if (rel >= 50) out.push({ k: "amigos", p: PIDE_AMIGOS });
  else if (rel <= -15) out.push({ k: "desconfian", p: PIDE_DESCONFIAN });
  if (fav >= FAVOR_UMBRAL) out.push({ k: "nos_deben", p: -PIDE_FAVOR });
  else if (fav <= -FAVOR_UMBRAL) out.push({ k: "les_debemos", p: PIDE_FAVOR });
  if (hacerAmigos) out.push({ k: "hacer_amigos", p: AMIGOS_EXTRA });
  return out;
}

/** El porcentaje que tiene que alcanzar lo que damos sobre lo que recibimos (100 = parejo). */
export function meta(cl: readonly PideClausula[]): number {
  let s = 0;
  let amigos = 0;
  for (const c of cl) {
    if (c.k === "hacer_amigos") amigos += c.p;
    else s += c.p;
  }
  return Math.max(PIDE_MIN, Math.min(PIDE_MAX, s)) + amigos;
}
