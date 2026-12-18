/** Registro de sistemas de la simulación. PROVISIONAL: el módulo de sistemas lo completa. */
import type { Sim } from "../sim";
import { PathFinder } from "../path";

export function registerSystems(sim: Sim): PathFinder {
  const pf = new PathFinder(sim.map);
  return pf;
}
