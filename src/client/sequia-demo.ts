/**
 * Sequías, parte 1, solo con `?demo=sequia` (demoSequia() en la consola, después de fundar en un mundo): empieza de
 * verdad una sequía en la región de la colonia que dura `dias` días (la carta "No llovió", los bancales al 10 % y las
 * charcas que bajan) y al terminar llueve (la lluvia se ve). demoSequia("lluvia") la termina ahora.
 */
import type { Sim } from "../core/sim";
import { forzarSequia, sequiaOf, terminarSequia } from "../core/sequia";

export function demoSequia(sim: Sim, dias = 3, lluvia = false): string {
  if (!sequiaOf(sim)) return "Sin mundo no hay sequías: funda una colonia en un lugar del mapa.";
  if (lluvia) return terminarSequia(sim) ? "Llueve." : "No hay sequía.";
  return forzarSequia(sim, 1, 1, dias) ? `Empezó una sequía (demo: ${dias} días).` : "Ya hay una sequía.";
}
