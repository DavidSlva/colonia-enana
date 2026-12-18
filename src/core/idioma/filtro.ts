/**
 * Filtro de palabras (fase 6): una palabra generada no puede sonar a grosería o insulto en castellano.
 * Las listas están en src/content/idioma.ts. Se compara sin diacríticos y con k→c, z→s, v→b, y→i, "qu"→c.
 */
import { PROHIBIDAS_PALABRAS, PROHIBIDAS_SUBCADENAS } from "../../content/idioma";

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

/** ¿Alguna palabra del texto suena a grosería? */
export function prohibida(text: string): boolean {
  for (const raw of text.split(/[\s-]+/)) {
    if (!raw) continue;
    const w = normalizar(raw);
    if (WHOLE.has(w)) return true;
    // "y" como vocal (al final o entre consonantes) se lee "i".
    const wi = w.replace(/y(?![aeiou])/g, "i");
    if (WHOLE.has(wi)) return true;
    for (const s of SUB) if (w.includes(s) || wi.includes(s)) return true;
  }
  return false;
}
