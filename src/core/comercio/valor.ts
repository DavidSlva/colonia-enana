/**
 * Fase 7c, tramos 0 y 1: el valor de lo que se da y se recibe y lo que piden por encima de parejo. Puro (sin estado de la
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
  TRABAJO,
  materialValor,
  DESGASTE_VALOR,
  FAMA_POR_HECHO,
  FAMA_TOPE,
  LEJOS_PCT,
  TRADICION_MIN,
  APRECIA_PCT,
  APRECIAN,
  AGRAVIO_PIDE_TOPE,
  MUDO_DEJAMOS,
  ESTACION_PCT,
  APRECIAN_VIEJOS,
  TABUES,
  TABUES_VIEJOS,
  MATERIA_LOTE,
  rarezaDe,
  type Bien,
  type Clausula,
  type PideClausula,
} from "../../content/comercio";
import { GRADOS } from "../../content/formas";

/** Valor de cultura que pesa en cada categoría (id de VALUES en people/data), o −1. */
const GUSTO_VALOR: readonly number[] = [-1, -1, 6, 8, 8, -1, 7, 7];

/** Una línea de la propuesta: un lote (o varios de la misma cosa) con su valor y sus cláusulas. */
export interface Linea {
  cat: Cat;
  /** Unidades. */
  n: number;
  /** Valor final para el clan (la medida sin nombre). */
  v: number;
  cl: Clausula[];
  /** Tramo 1: la pieza (o las piezas iguales) de la elaboración que es esta línea. */
  pz?: PiezaBien;
  /** Fase 8e, tramo C5b: la materia de criatura (índice de MATERIALES) que es esta línea, de a `n` unidades. */
  mt?: number;
}

/**
 * Tramo 1: una pieza de la elaboración (6g) tal como la mira el comercio. Se guarda con la propuesta, así que dice todo
 * lo que la línea muestra; la pieza de verdad se busca por su firma (día de hecha, forma, material, grado) al dar.
 */
export interface PiezaBien {
  cat: Cat;
  /** Forma, material y grado (formas.ts). */
  f: number;
  m: number;
  g: number;
  /** Tramo de desgaste (0 nueva … 3 por romperse). */
  w: number;
  /** Autor (PersonId) o −1. */
  a: number;
  /** Tick en que se hizo (firma). */
  t: number;
  /** Pulida (1) y de afuera (1). */
  p: number;
  aj: number;
}

/** Lo que un clan aprecia y sus tabúes (índices en APRECIAN y TABUES de content/comercio). */
export interface Cultura {
  aprecian: readonly number[];
  tabues: readonly number[];
}

/** El bien de una línea para mirar gustos y tabúes (`mt`: la materia de criatura de la línea, C5b). */
export function bienDe(cat: Cat, pz?: PiezaBien, mt?: number): Bien {
  if (mt !== undefined) return { cat, forma: -1, mat: mt, pulida: false };
  return pz ? { cat, forma: pz.f, mat: pz.m, pulida: pz.p === 1 } : { cat, forma: -1, mat: -1, pulida: false };
}
/** El bien de una línea ya armada. */
export const bienDeLinea = (l: Linea): Bien => bienDe(l.cat, l.pz, l.mt);

/** Lo que aprecian, si la cosa es de eso (el primero que toca). */
export function aprecian(cul: Cultura | undefined, b: Bien): Clausula | null {
  if (!cul) return null;
  for (const i of cul.aprecian) if (APRECIAN[i]?.toca(b)) return { k: "aprecian", p: APRECIA_PCT, n: i };
  return null;
}

/** Renombre del autor por sus hechos en la crónica (null si no tiene ninguno). */
export function autor(fama: number): Clausula | null {
  if (fama <= 0) return null;
  return { k: "autor", p: 100 + Math.min(FAMA_TOPE, FAMA_POR_HECHO * fama), n: fama };
}

/** Lo que la pieza es: trabajo (base, por `n` piezas iguales), material, grado y desgaste. */
function loQueEs(pz: PiezaBien, n: number): Clausula[] {
  const cl: Clausula[] = [{ k: "base", p: n * (TRABAJO[pz.f] ?? CATS[pz.cat].valor) }];
  // C5b: la materia de criatura dice lo raro en lugar de lo escogido.
  const rz = rareza(pz.m);
  const mv = materialValor(pz.m);
  if (rz) cl.push(rz);
  else if (mv !== 100) cl.push({ k: "material", p: mv, n: pz.m });
  const gv = GRADOS[pz.g]?.valor ?? 100;
  if (gv !== 100) cl.push({ k: "grado", p: gv, n: pz.g });
  const dv = DESGASTE_VALOR[pz.w] ?? 100;
  if (dv !== 100) cl.push({ k: "desgaste", p: dv, n: pz.w });
  return cl;
}

/**
 * Lo que vale para el clan una pieza nuestra que le damos: lo que es, el renombre de su autor (`fama` = hechos de la
 * crónica que lo nombran), el estilo (otra lengua lo aprecia; la tradición alta lo desdeña), lo que aprecian, la
 * escasez de su tierra, el gusto de su cultura y el hartazgo.
 */
export function lineaPieza(pz: PiezaBien, clan: { values: readonly number[]; lang: number }, bioma: number, cul: Cultura | undefined, fama: number, h: number, m = 0): Linea {
  const cl = loQueEs(pz, 1);
  const extra: (Clausula | null)[] = [autor(pz.aj ? 0 : fama)];
  if (!pz.aj && clan.lang !== 0) extra.push({ k: "lejos", p: 100 + LEJOS_PCT });
  const trad = clan.values[0] ?? 0;
  if (!pz.aj && trad >= TRADICION_MIN) extra.push({ k: "tradicion", p: 100 - (trad >> 1), n: trad });
  extra.push(aprecian(cul, bienDe(pz.cat, pz)), escasez(bioma, pz.cat), gusto(clan.values, pz.cat), hartazgo(h, m));
  for (const c of extra) if (c) cl.push(c);
  return { cat: pz.cat, n: 1, v: aplicar(cl), cl, pz };
}

/** Lo que vale para el clan las `n` piezas iguales que nos trae (su tierra las da: baratas; el viaje las encarece). */
export function lineaPiezaRecibimos(pz: PiezaBien, n: number, dias: number): Linea {
  const cl = loQueEs(pz, n);
  cl.push({ k: "sobra", p: SOBRA_TRAEN });
  if (dias > 0) cl.push({ k: "distancia", p: 100 + DISTANCIA_POR_DIA * dias, n: dias });
  return { cat: pz.cat, n, v: aplicar(cl), cl, pz };
}

/** Sequías, parte 3: la comida que trae un clan seco vale el doble; la que le damos, la mitad más. */
export const SEQUIA_TRAEN_PCT = 200;
export const SEQUIA_DAMOS_PCT = 150;

/** Sequías, parte 3: suma a una línea de comida la cláusula de la sequía del clan (n = 1 si se la damos). */
export function conSequia(l: Linea, damos: boolean): Linea {
  const cl: Clausula[] = [...l.cl, { k: "sequia", p: damos ? SEQUIA_DAMOS_PCT : SEQUIA_TRAEN_PCT, n: damos ? 1 : 0 }];
  return { ...l, v: aplicar(cl), cl };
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

/**
 * Tramo 2: el precio de la estación (`est` 0..3; −1 sin estación) para la comida, la leña y el cuero (null si no pesa).
 * Va justo después de la base: es lo que la cosa vale ese día en cualquier parte.
 */
export function estacion(cat: Cat, est: number): Clausula | null {
  const t = ESTACION_PCT[cat];
  if (!t || est < 0 || est > 3 || t[est] === 100) return null;
  return { k: "estacion", p: t[est], n: est };
}

/** Lo que vale para el clan un lote que le damos (`est`: la estación, tramo 2). */
export function lineaDamos(cat: Cat, n: number, bioma: number, values: readonly number[], h: number, m = 0, cul?: Cultura, est = -1): Linea {
  const cl: Clausula[] = [base(cat, n)];
  for (const c of [estacion(cat, est), aprecian(cul, bienDe(cat)), escasez(bioma, cat), gusto(values, cat), hartazgo(h, m)]) if (c) cl.push(c);
  return { cat, n, v: aplicar(cl), cl };
}

/** Lo que vale para el clan lo que nos trae (su tierra lo da: barato; el viaje lo encarece; `est`: la estación). */
export function lineaRecibimos(cat: Cat, n: number, dias: number, est = -1): Linea {
  const cl: Clausula[] = [base(cat, n)];
  const e = estacion(cat, est);
  if (e) cl.push(e);
  cl.push({ k: "sobra", p: SOBRA_TRAEN });
  if (dias > 0) cl.push({ k: "distancia", p: 100 + DISTANCIA_POR_DIA * dias, n: dias });
  return { cat, n, v: aplicar(cl), cl };
}

/** Lo que piden por encima de parejo, una cláusula por causa. */
/** Los agravios vivos de un clan tal como pesan en lo que piden (el más pesado da la frase). */
export interface AgravioPide {
  /** Peso sumado. */
  p: number;
  n: number;
  x: string;
  y: number;
}

/** El depósito mudo: sin lengua, la colonia no sabe lo que piden y deja lo parejo y un poco más. */
export function pideMudo(): PideClausula[] {
  return [{ k: "mudo", p: MUDO_DEJAMOS }];
}

export function pideDe(rel: number, fav: number, nivel: number, hacerAmigos: boolean, agr?: AgravioPide | null): PideClausula[] {
  const out: PideClausula[] = [{ k: "base", p: PIDE_BASE }];
  const nv = Math.max(0, Math.min(PIDE_NIVEL_MAX, nivel));
  out.push({ k: "voz", p: -PIDE_POR_NIVEL * nv, n: nivel });
  if (rel >= 50) out.push({ k: "amigos", p: PIDE_AMIGOS });
  else if (rel <= -15) out.push({ k: "desconfian", p: PIDE_DESCONFIAN });
  if (fav >= FAVOR_UMBRAL) out.push({ k: "nos_deben", p: -PIDE_FAVOR });
  else if (fav <= -FAVOR_UMBRAL) out.push({ k: "les_debemos", p: PIDE_FAVOR });
  if (hacerAmigos) out.push({ k: "hacer_amigos", p: AMIGOS_EXTRA });
  if (agr && agr.n > 0 && agr.p > 0) out.push({ k: "agravios", p: Math.min(AGRAVIO_PIDE_TOPE, Math.ceil(agr.p / 2)), n: agr.n, x: agr.x, y: agr.y });
  return out;
}

/** El porcentaje que tiene que alcanzar lo que damos sobre lo que recibimos (100 = parejo). */
export function meta(cl: readonly PideClausula[]): number {
  if (cl.length === 1 && cl[0].k === "mudo") return cl[0].p;
  let s = 0;
  let amigos = 0;
  // Hacer amigos y los agravios van fuera del tope: lo que dice su línea es lo que suman.
  for (const c of cl) {
    if (c.k === "hacer_amigos" || c.k === "agravios") amigos += c.p;
    else s += c.p;
  }
  return Math.max(PIDE_MIN, Math.min(PIDE_MAX, s)) + amigos;
}

// ------------------------------------------------------------------ fase 8e, tramo C5b: el precio de lo raro

/** Lo raro de la materia de criatura: ninguna tierra la da (null si el material no es de criatura). */
export function rareza(mat: number): Clausula | null {
  const r = rarezaDe(mat);
  return r ? { k: "rareza", p: r.pct, n: mat } : null;
}

/**
 * Lo que un clan aprecia de las bestias y el tabú que les tiene (índices de APRECIAN y TABUES desde los de antes; −1
 * nada), de sus valores y una suerte fija `h` (la del clan). No se guarda: sale igual cada vez, y no toca los dos
 * gustos y los tabúes de siempre (así la cultura de un clan sin bestias no cambia).
 */
export function gustoBestia(values: readonly number[], h: number): { aprecia: number; tabu: number } {
  let aprecia = -1, wa = 0;
  for (let i = APRECIAN_VIEJOS; i < APRECIAN.length; i++) {
    const p = APRECIAN[i].peso(values);
    const w = p * 4 + ((h >>> ((i - APRECIAN_VIEJOS) * 4)) & 15);
    if (p > 0 && w > wa) (aprecia = i), (wa = w);
  }
  let tabu = -1, wt = 0;
  for (let i = TABUES_VIEJOS; i < TABUES.length; i++) {
    const p = TABUES[i].peso(values);
    const w = p * 4 + ((h >>> (16 + (i - TABUES_VIEJOS) * 4)) & 15);
    if (p > 0 && w > wt) (tabu = i), (wt = w);
  }
  if (tabu >= 0 && aprecia >= 0 && TABUES[tabu].id === "bestia") aprecia = -1; // no aprecian lo que les da miedo
  return { aprecia, tabu };
}

/**
 * Lo que vale para el clan `n` unidades de materia de criatura que le damos: lo común de su categoría, lo raro (ninguna
 * tierra la da), lo que aprecian, el gusto de su cultura y el hartazgo. Sin escasez ni sobra: su tierra no la da.
 */
export function lineaMateria(mt: number, cat: Cat, values: readonly number[], h: number, m = 0, cul?: Cultura, n = MATERIA_LOTE): Linea {
  const cl: Clausula[] = [base(cat, n)];
  for (const c of [rareza(mt), aprecian(cul, bienDe(cat, undefined, mt)), gusto(values, cat), hartazgo(h, m)]) if (c) cl.push(c);
  return { cat, n, v: aplicar(cl), cl, mt };
}

// ---------------------------------------------------------------------------------------------
// Fase 10, tramo 10e (src/core/mercado): la moneda como cláusula del precio del mercader por su cuenta
// ---------------------------------------------------------------------------------------------

/** Una cláusula del precio de un mercader (10e): su clase, el % (en "base", el valor) y su línea del "¿Por qué?". */
export interface ClausulaMercado {
  k: "base" | "escasez" | "liviana" | "sin_hoja";
  p: number;
}

/** Lo que entra a calcular el precio de un mercader, puro. */
export interface PrecioMercader {
  /** Unidades y valor de cada una (la medida del trato). */
  n: number;
  valorUnidad: number;
  /** Nos falta lo que trae (cláusula de escasez). */
  falta: boolean;
  escasezPct: number;
  /** Ley de la moneda (o −1 sin moneda: se paga al peso) y el umbral de la dificultad bajo el que es liviana. */
  ley: number;
  umbral: number;
  /** Una ciudad libre acuña aparte: la moneda es liviana aunque tenga ley (Gresham). */
  aparte: boolean;
  /** Hay hoja de precios (sin ella, `sinHojaPct`). */
  hoja: boolean;
  sinHojaPct: number;
}

/** % de la cláusula de la moneda liviana: sube un punto por cada punto de ley bajo el umbral (o 10 si acuñan aparte). */
export function livianaPct(ley: number, umbral: number, aparte: boolean): number {
  if (ley < 0) return 100;
  const falta = Math.max(0, umbral - ley);
  return 100 + Math.max(falta, aparte ? 10 : 0);
}

/** El precio del mercader en la medida del trato, con cada cláusula en orden (en enteros, con piso 1). */
export function precioMercader(e: PrecioMercader): { v: number; cl: ClausulaMercado[] } {
  let v = Math.max(1, Math.floor(e.n * e.valorUnidad));
  const cl: ClausulaMercado[] = [{ k: "base", p: v }];
  const aplicar = (k: ClausulaMercado["k"], p: number) => {
    if (p === 100) return;
    v = Math.max(1, Math.floor((v * p) / 100));
    cl.push({ k, p });
  };
  if (e.falta) aplicar("escasez", e.escasezPct);
  aplicar("liviana", livianaPct(e.ley, e.umbral, e.aparte));
  if (!e.hoja) aplicar("sin_hoja", e.sinHojaPct);
  return { v, cl };
}

/** Lo que vale en monedas (o en pesos de cobre) un precio en la medida del trato: hacia arriba. */
export function enMonedas(v: number, valorMoneda: number): number {
  return Math.max(1, Math.ceil(v / Math.max(1, valorMoneda)));
}
