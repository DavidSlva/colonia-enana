/**
 * Generador de lenguas (fase 6), versión 1. Puro y determinista: (semilla del mundo, familia, cultura) → lengua.
 *
 * Cómo nace una lengua (ver docs/decisiones.md, "Fase 6: una lengua por cultura"):
 *  1. Cada FAMILIA (protolengua) elige su fonología: consonantes (6 fijas + 3 a 7 más), vocales (3 a 5), codas,
 *     grupos de inicio, formas de sílaba con su peso y la frecuencia de cada fonema (como en la ley de Zipf: unos
 *     pocos se oyen mucho, y eso es lo que da "sabor"). También el orden modificador-núcleo, el sufijo genitivo, el
 *     sufijo de "el de" (agente), la vocal de enlace, el diacrítico y cómo se escribe /k/. Y una raíz para cada
 *     significado.
 *  2. Cada CULTURA es una hija de su familia: aplica de 1 a 3 cambios de sonido regulares a todas las raíces y
 *     afijos, reemplaza ~1 de cada 5 raíces por otras nuevas y a veces cambia de ortografía u orden. Así dos clanes
 *     parientes comparten la mayoría de las palabras "deformadas" y dos lenguas de familias distintas no se parecen.
 * Los fonemas se guardan como cadenas de un carácter por fonema (ver CONSONANTES y VOCALES en content/idioma.ts);
 * la ortografía se aplica al final (spell), pensada para que un hispanohablante lo lea sin dudar.
 *
 * Versión: GEN_VERSION. Si cambia lo que sale de una semilla, se agrega un generador nuevo y se conserva este
 * (el bloque "idioma" de cada partida dice cuál usa), para que una partida vieja siga mostrando sus mismos nombres.
 * Lo que sale depende también de src/content/idioma.ts (sílabas, cambios, gramáticas) y de las listas de filtro.ts: un
 * cambio ahí también pide versión nueva. idioma.test.ts compara contra valores fijos y avisa (AUD6-07).
 *  - 1: la de la fase 6 al publicarse.
 *  - 2 (REV6-09): circunflejo raro y nunca en la lengua de la colonia; filtro de nombres que ya existen; nombres que se
 *    pueden decir (filtro.ts `legible`); el lugar de la colonia se traduce como algo de montaña. Los flujos de azar se
 *    llaman igual que en la 1 ("idioma1:…"), así que casi todo lo demás coincide.
 */
import { Rng } from "../rng";
import { SIGNIFICADOS, type Significado } from "../cronica/api";
import {
  DIACRITICO_PESO_V1,
  CAMBIOS,
  CODAS_POSIBLES,
  CONSONANTES_BASE,
  CONSONANTES_EXTRA,
  CORTOS,
  DIACRITICOS,
  DIACRITICO_PESO,
  GRUPOS_POSIBLES,
  SILABAS,
  type Cambio,
  type Diacritico,
} from "../../content/idioma";
import { prohibida } from "./filtro";

export const GEN_VERSION = 2;
/** Generadores que este juego sabe armar (nunca se quita uno: las partidas guardadas lo usan). */
export const GEN_VERSIONS: readonly number[] = [1, 2];
/** Prefijo de los flujos de azar (el mismo en todas las versiones). */
export const STREAM = "idioma1";
/** Familias de lenguas por mundo (los clanes se reparten entre ellas por cercanía; la colonia es de la 0). */
export const NUM_FAMILIAS = 3;

const VOW = "aeiouAEIOU";
export const isVowel = (ch: string) => VOW.includes(ch);
const lowerV = (ch: string) => (ch >= "A" && ch <= "Z" ? ch.toLowerCase() : ch);

export interface Fonologia {
  cons: string[];
  consW: number[];
  vows: string[];
  vowW: number[];
  codas: string[];
  codaW: number[];
  grupos: string[];
  /** Formas de sílaba con peso. */
  sil: [string, number][];
  /** Probabilidad (en %) de que una raíz lleve su vocal marcada. */
  marca: number;
}

export interface LenguaDef {
  culture: number;
  family: number;
  fon: Fonologia;
  /** Raíz de cada significado, en fonemas. */
  lex: Record<Significado, string>;
  gen: string;
  ag: string;
  link: string;
  /** "mh": modificador-núcleo ("hondo-fuego"); "hm": núcleo-modificador. */
  orden: "mh" | "hm";
  diac: Diacritico;
  /** Cómo se escribe /k/: siempre "k", o "c"/"qu" como en castellano. */
  k: "k" | "c";
  cambios: Cambio[];
  /** Índice del nombre de la lengua (NOMBRE_LENGUA) y de qué es ("el habla de las brasas"). */
  nombre: number;
  nombreDe: number;
}

// ---------------------------------------------------------------------------------------------
// Azar con peso
// ---------------------------------------------------------------------------------------------

function pickW<T>(r: Rng, items: readonly T[], w: readonly number[]): T {
  let total = 0;
  for (const x of w) total += x;
  let x = r.int(total);
  for (let i = 0; i < items.length; i++) if ((x -= w[i]) < 0) return items[i];
  return items[items.length - 1];
}

function shuffle<T>(r: Rng, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = r.int(i + 1);
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}

/** Pesos de Zipf (enteros) para una lista ya barajada: el primero se oye mucho más que el último. */
const zipf = (n: number, s: number) => Array.from({ length: n }, (_, i) => Math.floor((s * 12) / (i + 1)) + 3);

// ---------------------------------------------------------------------------------------------
// Fonotáctica: sílabas, raíces y unión de morfemas
// ---------------------------------------------------------------------------------------------

/** Arregla una cadena de fonemas: sin consonantes dobles, nasal asimilada, sin tres consonantes seguidas. */
export function sanitize(p: string, link: string): string {
  let s = p;
  // "l" + "r" o "r" + "r" → vibrante fuerte; consonantes iguales seguidas → una.
  s = s.replace(/r[rR]|R[rR]|[r]R/g, "R");
  s = s.replace(/([^aeiouAEIOU])\1+/g, "$1");
  s = s.replace(/n(?=[pb])/g, "m").replace(/m(?=[tdkgszxc])/g, "n");
  // Tres consonantes seguidas (o una que no sea coda antes de un grupo): vocal de enlace.
  for (let guard = 0; guard < 6; guard++) {
    const m = /[^aeiouAEIOU]{3,}/.exec(s);
    if (!m) break;
    const at = m.index + 1;
    s = s.slice(0, at) + link + s.slice(at);
  }
  // Una sola vocal marcada por palabra (la primera).
  let seen = false;
  s = s.replace(/[AEIOU]/g, (v) => {
    if (seen) return v.toLowerCase();
    seen = true;
    return v;
  });
  return s;
}

function syllable(r: Rng, f: Fonologia, first: boolean, last: boolean): string {
  let shape = pickW(r, f.sil.map((x) => x[0]), f.sil.map((x) => x[1]));
  if (!first && shape.startsWith("V")) shape = "C" + shape; // sin hiato dentro de la raíz
  let s = "";
  if (shape.startsWith("CC") && f.grupos.length > 0) s += f.grupos[r.int(f.grupos.length)];
  else if (shape.startsWith("C")) s += pickW(r, f.cons, f.consW);
  s += pickW(r, f.vows, f.vowW);
  if (shape.endsWith("C") && f.codas.length > 0) s += pickW(r, f.codas, f.codaW);
  else if (last && f.codas.length > 0 && r.int(100) < 30) s += pickW(r, f.codas, f.codaW);
  return s;
}

function makeRoot(r: Rng, f: Fonologia, syl: number, link: string): string {
  let s = "";
  for (let k = 0; k < syl; k++) s += syllable(r, f, k === 0, k === syl - 1);
  if (r.int(100) < f.marca) {
    const v = [...s].findIndex(isVowel);
    if (v >= 0) s = s.slice(0, v) + s[v].toUpperCase() + s.slice(v + 1);
  }
  return sanitize(s, link);
}

/** Une dos morfemas: sin consonantes dobles; vocal de enlace si el choque no se dice bien. */
export function join(a: string, b: string, link: string): string {
  if (!a) return b;
  if (!b) return a;
  const x = a[a.length - 1];
  const y = b[0];
  let s: string;
  if (!isVowel(x) && !isVowel(y)) {
    if (x === y) s = a + b.slice(1);
    else if ("nrlszm".includes(x) && b.length > 1 && isVowel(b[1])) s = a + b;
    else s = a + link + b;
  } else if (isVowel(x) && isVowel(y)) {
    if (lowerV(x) === lowerV(y)) s = a.slice(0, -1) + (x === x.toUpperCase() ? x : y) + b.slice(1);
    else s = a + b;
  } else s = a + b;
  return sanitize(s, link);
}

// ---------------------------------------------------------------------------------------------
// Ortografía
// ---------------------------------------------------------------------------------------------

/** Escribe una cadena de fonemas (minúsculas; sin mayúscula inicial). */
export function spell(p: string, L: Pick<LenguaDef, "diac" | "k">): string {
  const marks = DIACRITICOS[L.diac] as Record<string, string>;
  let out = "";
  for (let i = 0; i < p.length; i++) {
    const ch = p[i];
    const next = p[i + 1] ?? "";
    const front = next === "e" || next === "i" || next === "E" || next === "I";
    if (ch >= "A" && ch <= "Z" && isVowel(ch)) out += marks[ch.toLowerCase()];
    else if (ch === "k") out += L.k === "k" ? "k" : front ? "qu" : "c";
    else if (ch === "g") out += front ? "gu" : "g";
    else if (ch === "x") out += "j";
    else if (ch === "c") out += "ch";
    else if (ch === "S") out += "sh";
    else if (ch === "R") out += i > 0 && isVowel(p[i - 1]) && isVowel(next) ? "rr" : "r";
    else out += ch;
  }
  return out;
}

/** Inversa de spell (para reconocer palabras al traducir). Normaliza: vocales sin marca, m = n. */
export function unspell(w: string, L: Pick<LenguaDef, "diac" | "k">): string {
  const marks = DIACRITICOS[L.diac] as Record<string, string>;
  const back = new Map<string, string>();
  for (const v of "aeiou") back.set(marks[v], v);
  let s = w.toLowerCase();
  s = s.replace(/qu(?=[eiéíêîëï])/g, "k").replace(/gu(?=[eiéíêîëï])/g, "g");
  s = s.replace(/ch/g, "ç").replace(/sh/g, "S").replace(/rr/g, "R").replace(/j/g, "x");
  if (L.k === "c") s = s.replace(/c/g, "k");
  s = s.replace(/ç/g, "c");
  let out = "";
  for (const ch of s) out += back.get(ch) ?? ch;
  return normForm(out);
}

/** Forma normalizada para comparar morfemas: minúsculas, m = n, R = r. */
export function normForm(p: string): string {
  return p.toLowerCase().replace(/m/g, "n").replace(/R/g, "r");
}

// ---------------------------------------------------------------------------------------------
// Familias y culturas
// ---------------------------------------------------------------------------------------------

interface Proto {
  fon: Fonologia;
  lex: Record<Significado, string>;
  gen: string;
  ag: string;
  link: string;
  orden: "mh" | "hm";
  diac: Diacritico;
  k: "k" | "c";
  nombre: number;
  nombreDe: number;
}

function morpheme(r: Rng, f: Fonologia, link: string, avoid: Set<string>): string {
  for (let t = 0; t < 30; t++) {
    const shape = r.int(3);
    const v = pickW(r, f.vows, f.vowW);
    const c = f.codas.length > 0 ? pickW(r, f.codas, f.codaW) : pickW(r, f.cons, f.consW);
    const o = pickW(r, f.cons, f.consW);
    const m = sanitize(shape === 0 ? v + c : shape === 1 ? o + v : o + v + c, link);
    if (!avoid.has(m)) return m;
  }
  return pickW(r, f.vows, f.vowW) + "n";
}

function fillLexicon(r: Rng, fon: Fonologia, link: string, L: Pick<LenguaDef, "diac" | "k">, keep: Partial<Record<Significado, string>> | undefined, version: number): Record<Significado, string> {
  const lex = {} as Record<Significado, string>;
  const used = new Set<string>();
  for (const m of SIGNIFICADOS) {
    const old = keep?.[m];
    if (old !== undefined && !used.has(normForm(old))) {
      lex[m] = old;
      used.add(normForm(old));
      continue;
    }
    let root = "";
    for (let t = 0; t < 40; t++) {
      const syl = CORTOS.includes(m) ? 1 : r.int(100) < 65 ? 2 : 1;
      root = makeRoot(r, fon, syl, link);
      const w = spell(root, L);
      if (w.length >= 2 && w.length <= 7 && !used.has(normForm(root)) && !prohibida(w, version) && [...root].some(isVowel)) break;
    }
    lex[m] = root;
    used.add(normForm(root));
  }
  return lex;
}

const diacPeso = (version: number) => (version >= 2 ? DIACRITICO_PESO : DIACRITICO_PESO_V1);

export function makeProto(seed: number, family: number, version = GEN_VERSION): Proto {
  const r = new Rng(seed, `${STREAM}:familia:${family}`);
  // Consonantes: las de base + 3 a 7 de las otras (por peso).
  const cons: string[] = [...CONSONANTES_BASE];
  const extra = CONSONANTES_EXTRA.map((x) => [...x] as [string, number]);
  const nExtra = 3 + r.int(5);
  for (let k = 0; k < nExtra && extra.length > 0; k++) {
    const c = pickW(r, extra.map((x) => x[0]), extra.map((x) => x[1]));
    cons.push(c);
    extra.splice(extra.findIndex((x) => x[0] === c), 1);
  }
  shuffle(r, cons);
  // Vocales: casi siempre a e i o u; a veces cuatro o tres.
  const vv = r.int(10);
  const vows = shuffle(r, vv < 6 ? ["a", "e", "i", "o", "u"] : vv < 8 ? ["a", "e", "i", "o"] : vv < 9 ? ["a", "i", "o", "u"] : ["a", "i", "u"]);
  // Codas: 2 a 5 de las posibles que tenga la lengua.
  const codaPool = shuffle(r, CODAS_POSIBLES.filter((c) => cons.includes(c)));
  const codas = codaPool.slice(0, Math.min(codaPool.length, 2 + r.int(4)));
  // Grupos: 0 a 4 de los posibles con sus dos sonidos.
  const gruPool = shuffle(r, GRUPOS_POSIBLES.filter((g) => cons.includes(g[0]) && cons.includes(g[1])));
  const grupos = gruPool.slice(0, Math.min(gruPool.length, r.int(5)));
  const sil = SILABAS.map(([s, w]) => [s, s.startsWith("CC") && grupos.length === 0 ? 0 : s.endsWith("C") && codas.length === 0 ? 0 : w * (1 + r.int(3))] as [string, number]);
  const fon: Fonologia = {
    cons,
    consW: zipf(cons.length, 2 + r.int(3)),
    vows,
    vowW: zipf(vows.length, 2 + r.int(3)),
    codas,
    codaW: zipf(codas.length, 2),
    grupos,
    sil,
    marca: 6 + r.int(15),
  };
  const DP = diacPeso(version);
  const diac = pickW(r, DP.map((d) => d[0]), DP.map((d) => d[1]));
  const k = r.int(10) < 6 ? "k" : "c";
  const link = vows[r.int(Math.min(2, vows.length))];
  const lex = fillLexicon(r, fon, link, { diac, k }, undefined, version);
  const roots = new Set(Object.values(lex));
  const gen = morpheme(r, fon, link, roots);
  const ag = morpheme(r, fon, link, new Set([...roots, gen]));
  return { fon, lex, gen, ag, link, orden: r.int(10) < 6 ? "mh" : "hm", diac, k, nombre: r.int(4), nombreDe: r.int(1000) };
}

/** Aplica un cambio de sonido a una cadena de fonemas. */
export function applyCambio(p: string, c: Cambio, root: boolean): string {
  switch (c) {
    case "sonorizar":
      return p.replace(/([aeiouAEIOU])([ptk])(?=[aeiouAEIOU])/g, (_, v: string, s: string) => v + ({ p: "b", t: "d", k: "g" } as Record<string, string>)[s]);
    case "apocope":
      return root && p.length >= 4 && /[aeiou]$/.test(p) && /[aeiouAEIOU][nrlsz][aeiou]$/.test(p) ? p.slice(0, -1) : p;
    case "a>o":
      return p.replace(/a/g, "o").replace(/A/g, "O");
    case "o>u":
      return p.replace(/o/g, "u").replace(/O/g, "U");
    case "e>i":
      return p.replace(/e/g, "i").replace(/E/g, "I");
    case "i>e":
      return p.replace(/i/g, "e").replace(/I/g, "E");
    case "palatal":
      return p.replace(/k(?=[eiEI])/g, "c").replace(/s(?=[iI])/g, "S");
    case "s>z":
      return p.replace(/s/g, "z");
    case "z>s":
      return p.replace(/z/g, "s");
    case "l>r":
      return p.replace(/l/g, "r");
    case "paragoge":
      return root && /[ptkbdg]$/.test(p) ? p + "e" : p;
    case "grupos":
      return p.replace(/([ptkbdgf])[rl]/g, "$1");
    case "f>j":
      return p.replace(/f/g, "x");
    case "alargar": {
      if (!root) return p;
      const vs = [...p].filter(isVowel);
      return vs.length === 1 && !/[AEIOU]/.test(p) ? p.replace(/[aeiou]/, (v) => v.toUpperCase()) : p;
    }
  }
}

const CONFLICTOS: [Cambio, Cambio][] = [["e>i", "i>e"], ["s>z", "z>s"]];

/** Lengua de una cultura: hija de su familia con sus cambios de sonido. */
export function makeLengua(seed: number, culture: number, family: number, proto?: Proto, version = GEN_VERSION): LenguaDef {
  const P = proto ?? makeProto(seed, family, version);
  const r = new Rng(seed, `${STREAM}:cultura:${culture}`);
  const cambios: Cambio[] = [];
  const n = 1 + r.int(3);
  for (let t = 0; t < 20 && cambios.length < n; t++) {
    const c = CAMBIOS[r.int(CAMBIOS.length)];
    if (cambios.includes(c) || CONFLICTOS.some(([a, b]) => (c === a && cambios.includes(b)) || (c === b && cambios.includes(a)))) continue;
    cambios.push(c);
  }
  const DP = diacPeso(version);
  let diac = r.int(100) < 20 ? pickW(r, DP.map((d) => d[0]), DP.map((d) => d[1])) : P.diac;
  // Generador 2: la lengua de la colonia no usa circunflejo (REV6-09).
  if (version >= 2 && culture === 0 && diac === "circunflejo") diac = "agudo";
  const k: "k" | "c" = r.int(100) < 20 ? (P.k === "k" ? "c" : "k") : P.k;
  const orden = r.int(100) < 10 ? (P.orden === "mh" ? "hm" : "mh") : P.orden;
  const L = { diac, k };
  // Inventario de la hija: el de la familia, con lo que agregan sus cambios.
  const fon: Fonologia = { ...P.fon, cons: P.fon.cons.slice(), consW: P.fon.consW.slice() };
  const change = (p: string, root: boolean) => {
    let s = p;
    for (const c of cambios) s = applyCambio(s, c, root);
    return sanitize(s, P.link);
  };
  // ~1 de cada 5 raíces es nueva (préstamo o palabra propia); las demás heredan con los cambios de sonido.
  const keep: Partial<Record<Significado, string>> = {};
  for (const m of SIGNIFICADOS) if (r.int(100) >= 20) keep[m] = change(P.lex[m], true);
  const fresh = fillLexicon(r, fon, P.link, L, keep, version);
  const lex = {} as Record<Significado, string>;
  for (const m of SIGNIFICADOS) lex[m] = m in keep && keep[m] === fresh[m] ? fresh[m] : change(fresh[m], true);
  // Si un cambio juntó dos raíces en la misma forma, la segunda se rehace.
  const seen = new Set<string>();
  for (const m of SIGNIFICADOS) {
    for (let t = 0; t < 20 && (seen.has(normForm(lex[m])) || prohibida(spell(lex[m], L), version)); t++) lex[m] = change(makeRoot(r, fon, 1 + r.int(2), P.link), true);
    seen.add(normForm(lex[m]));
  }
  const gen = r.int(100) < 15 ? morpheme(r, fon, P.link, seen) : change(P.gen, false);
  let ag = change(P.ag, false);
  if (ag === gen || seen.has(ag)) ag = morpheme(r, fon, P.link, new Set([...seen, gen]));
  return {
    culture,
    family,
    fon,
    lex,
    gen,
    ag,
    link: P.link,
    orden,
    diac,
    k,
    cambios,
    nombre: r.int(100) < 30 ? r.int(4) : P.nombre,
    nombreDe: r.int(100) < 50 ? r.int(1000) : P.nombreDe,
  };
}
