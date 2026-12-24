/**
 * "Magia y dioses" (MD0): detonantes divinos y arcanos para los sucesos raros (docs/diseno.md, "Lo desquiciado",
 * punto 3). Un acto de un dios o un desborde de la magia deja un gancho en `RarezasState.ganchos` con una de estas
 * claves, y un detonante del catálogo puede pedirlo (`Detonante.gancho`) para que la cadena siga en otro sistema, con
 * su "¿Por qué?" eslabón por eslabón (`Eslabon` de core/dioses/api.ts). Hoy la lista no la usa nadie: ningún
 * detonante la pide y nadie deja estos ganchos hasta MD1 y MD2, así que los sucesos raros salen como antes.
 */
import type { Gancho } from "./estado";

/** Claves de gancho que dejan los dioses y la magia (el resto del texto de `k` es libre: "dios:castigo:agua"). */
export const GANCHOS_ARCANOS = [
  "dios:castigo",
  "dios:milagro",
  "dios:avatar",
  "dios:antojo",
  "dios:doble_filo",
  "dios:partido",
  "magia:desborde",
  "magia:vision",
  "profanacion",
  "maldicion",
] as const;
export type GanchoArcano = (typeof GANCHOS_ARCANOS)[number];

/** El gancho que deja un acto o un desborde (persona, casilla, tick). Puro. */
export function ganchoArcano(k: GanchoArcano, sufijo: string, persona: number, casilla: number, tick: number): Gancho {
  return { k: sufijo ? `${k}:${sufijo}` : k, p: persona, l: casilla, t: tick };
}

/** ¿Este gancho es de los dioses o la magia? */
export function esGanchoArcano(k: string): boolean {
  return GANCHOS_ARCANOS.some((g) => k === g || k.startsWith(g + ":"));
}
