/**
 * Filtro de palabras (fase 6): una palabra generada no puede sonar a grosería o insulto en castellano.
 * Las listas están en src/content/idioma.ts. Se compara sin diacríticos y con k→c, z→s, v→b, y→i, "qu"→c.
 */
import { NOMBRES_EXISTENTES, NOMBRES_SUBCADENAS, PROHIBIDAS_PALABRAS, PROHIBIDAS_SUBCADENAS } from "../../content/idioma";

/** Forma para comparar con las listas. */
export function normalizar(w: string): string {
  return w
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/qu(?=[ei])/g, "c")
    .replace(/k/g, "c")
    .replace(/z/g, "s")
    .replace(/v/g, "b")
    .replace(/rr/g, "r")
    .replace(/sh/g, "s");
}

const SUB = PROHIBIDAS_SUBCADENAS.map(normalizar);
const WHOLE = new Set(PROHIBIDAS_PALABRAS.map(normalizar));
/** Generador 2 en adelante: también nombres que ya existen (REV6-09). */
const SUB2 = [...SUB, ...NOMBRES_SUBCADENAS.map(normalizar)];
const WHOLE2 = new Set([...WHOLE, ...NOMBRES_EXISTENTES.map(normalizar)]);

/**
 * ¿Alguna palabra del texto suena a grosería (o, desde el generador 2, a un nombre que ya existe)? `version`: la del
 * generador de lenguas (las listas de cada versión no cambian: cambiarlas renombra partidas guardadas, ver gen.ts).
 */
export function prohibida(text: string, version = 2): boolean {
  const whole = version >= 2 ? WHOLE2 : WHOLE;
  const sub = version >= 2 ? SUB2 : SUB;
  for (const raw of text.split(/[\s-]+/)) {
    if (!raw) continue;
    const w = normalizar(raw);
    if (whole.has(w)) return true;
    // "y" como vocal (al final o entre consonantes) se lee "i".
    const wi = w.replace(/y(?![aeiou])/g, "i");
    if (whole.has(wi)) return true;
    for (const s of sub) if (w.includes(s) || wi.includes(s)) return true;
  }
  return false;
}

/**
 * Generador 2 (REV6-09): ¿se puede decir? Sin tres consonantes seguidas (contando "ch", "sh", "qu", "gu", "rr" y "ll"
 * como una) ni un grupo que repite su líquida en la misma sílaba ("Trur", "Drir", "Glol").
 */
export function legible(word: string): boolean {
  const w = normalizar(word).replace(/ch|sh|qu|gu(?=[ei])|ll/g, "X");
  for (const part of w.split(/\s+/)) {
    if (/[^aeiou\s]{3,}/.test(part)) return false;
    if (/[bcdfgkpt]([rl])[aeiou]\1/.test(part)) return false;
  }
  return true;
}
