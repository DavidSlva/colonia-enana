/**
 * Sequías, solo con `?demo=sequia` (demoSequia() en la consola, después de fundar en un mundo): empieza de verdad una
 * sequía en la región de la colonia que dura `dias` días (la carta "No llovió", los bancales al 10 % y las charcas que
 * bajan) y al terminar llueve (la lluvia se ve). demoSequia("lluvia") la termina ahora.
 *
 * Por enlace, sin consola (para probar en el teléfono): `?demo=sequia&caso=sequia` (la parte 1, tres días) y
 * `?demo=sequia&caso=irse` (la parte 2: la comida justa para que salga "Poco para tantos" y un grupo quiera irse; la
 * lluvia llega a los ocho días y unos días después vuelven algunos). La demo por enlace no se autoguarda (worker.ts).
 */
import type { Sim } from "../core/sim";
import { forzarSequia, sequiaOf, terminarSequia } from "../core/sequia";

export function demoSequia(sim: Sim, dias = 3, lluvia = false): string {
  if (!sequiaOf(sim)) return "Sin mundo no hay sequías: funda una colonia en un lugar del mapa.";
  if (lluvia) return terminarSequia(sim) ? "Llueve." : "No hay sequía.";
  return forzarSequia(sim, 1, 1, dias) ? `Empezó una sequía (demo: ${dias} días).` : "Ya hay una sequía.";
}

/** Los casos por enlace (y `demoSequia("irse")` en la consola). */
export function demoSequiaCaso(sim: Sim, caso: string): string {
  const s = sequiaOf(sim);
  if (!s) return "Sin mundo no hay sequías: funda una colonia en un lugar del mapa.";
  if (caso === "lluvia") return terminarSequia(sim) ? "Llueve." : "No hay sequía.";
  if (s.act) terminarSequia(sim);
  if (caso === "irse") {
    forzarSequia(sim, 1, 1, 8);
    // Comida para unos tres días: salen la media ración y, al día siguiente, el grupo que quiere irse.
    sim.stock.food = Math.max(1, sim.agents.alive * 3);
    return "Demo: sequía de ocho días con la comida justa (media ración, quién se va y, con la lluvia, quién vuelve).";
  }
  forzarSequia(sim, 1, 1, 3);
  return "Demo: sequía de tres días (la carta, los huertos quietos y la lluvia al final).";
}
