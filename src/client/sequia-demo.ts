/**
 * Sequías, solo con `?demo=sequia` (demoSequia() en la consola, después de fundar en un mundo): empieza de verdad una
 * sequía en la región de la colonia que dura `dias` días (la carta "No llovió", los bancales al 10 % y las charcas que
 * bajan) y al terminar llueve (la lluvia se ve). demoSequia("lluvia") la termina ahora.
 *
 * Por enlace, sin consola (para probar en el teléfono): `?demo=sequia&caso=sequia` (la parte 1, tres días) y
 * `?demo=sequia&caso=irse` (la parte 2: la comida justa para que salga "Poco para tantos" y un grupo quiera irse; la
 * lluvia llega a los ocho días y unos días después vuelven algunos) y `?demo=sequia&caso=region` (la parte 3: al clan
 * más cercano también se le seca la cosecha; piden comida y, medio día después, llega su gente a pedir refugio) y
 * `?demo=sequia&caso=asalto` (la parte 4: al clan vecino se le secó la cosecha, le negamos comida y viene por la
 * despensa: la carta "Pasan hambre; les negamos comida" enseguida y la hueste a la puerta en pocos días) y
 * `?demo=sequia&caso=enfermos` (la parte 5: veinte días de sequía con la media ración desde hace más de una semana; uno
 * ya tose y, con hambre, la tos se pega más y sana más lento; a los vecinos también se les secó la cosecha). La demo
 * por enlace no se autoguarda (worker.ts).
 */
import type { Sim } from "../core/sim";
import { forzarSequia, sequiaOf, terminarSequia, enfermosDeSequia } from "../core/sequia";
import { secarVecino, asaltoDeVecino } from "../core/sequia/vecinos";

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
  if (caso === "region") {
    forzarSequia(sim, 1, 1, 12);
    // Comida de sobra: que la colonia pueda dar y recibir (con hambre los refugiados siguen de largo).
    sim.stock.food = Math.max(sim.stock.food, sim.agents.alive * 40);
    const c = secarVecino(sim);
    return c < 0
      ? "Demo: sequía de doce días, pero no hay ningún clan cerca que pueda pedir."
      : "Demo: sequía de doce días; al clan vecino también se le secaron los campos (piden comida y llega su gente).";
  }
  if (caso === "asalto") {
    forzarSequia(sim, 1, 1, 20);
    // Comida de sobra: que haya despensa que defender (y con qué mandarles algo al camino).
    sim.stock.food = Math.max(sim.stock.food, sim.agents.alive * 40);
    const c = asaltoDeVecino(sim);
    return c < 0
      ? "Demo: sequía de veinte días, pero no hay ningún clan cerca que pueda venir."
      : "Demo: sequía de veinte días; al clan vecino le negamos comida y viene por la despensa.";
  }
  if (caso === "enfermos") {
    forzarSequia(sim, 1, 1, 20);
    // Comida para que la media ración dure (el hambre es la de la ración, no la olla vacía).
    sim.stock.food = Math.max(sim.stock.food, sim.agents.alive * 15);
    const p = enfermosDeSequia(sim, 20);
    secarVecino(sim);
    return p < 0
      ? "Demo: sequía de veinte días a media ración, pero no hay enfermería para mostrar los males."
      : "Demo: sequía de veinte días a media ración; uno ya tose y con hambre la tos se pega más y sana más lento.";
  }
  forzarSequia(sim, 1, 1, 3);
  return "Demo: sequía de tres días (la carta, los huertos quietos y la lluvia al final).";
}
