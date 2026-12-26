/**
 * Peleas y monstruos, parte 7 ("Huellas y fama", 2026-12-26): lo que la crónica necesita para contar con qué arma
 * peleó alguien y a quién cubrió. SOLO LEE (las armas de la 9c y los golpes del choque ya decididos); no pide azar ni
 * cambia nada de la partida. Lo usan el epíteto de quien sostuvo la boca (events/rarezas/guerra.ts) y la muerte de una
 * Grande en la gran cacería (criaturas/grandes.ts): cambia solo el texto de esos hechos y su apodo (`Hecho.s2`), que lee
 * la biografía (cronica/texto.ts). Textos en src/content/fama.ts.
 */
import type { Sim } from "../sim";
import { MANO_ARMA } from "../protocol";
import { armasOf } from "../elaboracion/armas";
import { People } from "../people";
import type { ArmaFama } from "../../content/fama";
import type { Golpe } from "./api";

export { HECHOS_CON_APODO } from "../cronica/api";

const POR_MANO: Record<number, ArmaFama> = {
  [MANO_ARMA.lanzaGuerra]: "lanza", [MANO_ARMA.maza]: "maza", [MANO_ARMA.hacha]: "hacha", [MANO_ARMA.hoja]: "espada", [MANO_ARMA.honda]: "honda",
};

/** Con qué pelea la persona `p`: su arma de la 9c; sin arma, la herramienta del trabajo (si pesa como arma) o los puños. */
export function armaDeFama(sim: Sim, p: number): ArmaFama {
  const pe = sim.people instanceof People ? sim.people : null;
  const a = pe && p >= 0 ? (pe.agentOf[p] ?? -1) : -1;
  if (a < 0) return "mano";
  const ar = armasOf(sim);
  const k = ar ? POR_MANO[ar.gear(a) & 63] : undefined;
  if (k) return k;
  return ar && ar.fuerza(a).arma > 0 ? "herramienta" : "mano";
}

/**
 * A quién cubrió `p` en el choque: el primero de los nuestros (en el orden de los golpes, que es estable) que recibió
 * un golpe grave o de muerte, sin ser `p`. Null si nadie de los suyos cayó.
 */
export function cubiertoEn(golpes: readonly Golpe[], p: number, entre?: readonly number[]): number {
  for (const g of golpes) {
    if (g.bando !== 0 || g.grado === "leve" || g.persona < 0 || g.persona === p) continue;
    if (entre && !entre.includes(g.persona)) continue;
    return g.persona;
  }
  return -1;
}

/** ¿Es mujer? (para el artículo del apodo). */
export function esMujer(sim: Sim, p: number): boolean {
  const pe = sim.people instanceof People ? sim.people : null;
  return !!pe && p >= 0 && p < pe.count && pe.sex[p] === 0;
}
