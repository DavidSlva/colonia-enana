/**
 * Fase 10, tramo 10g: partidas armadas para las pruebas del tramo. Mientras las eras 4 a 6 no estén en ERAS (el paso de
 * era se hace después), la colonia no puede descubrir estos saberes: `darGremios` se los da (los de oficio, a los que
 * mejor lo harían) y queda guardado en el bloque "gremios", así que guardar y seguir es igual a no guardar.
 */
import type { Sim } from "../sim";
import { SABERES_GREMIOS } from "../../content/gremios";
import { gremiosOf, type Gremios } from "./index";

export { terminarTrabajo } from "../fuerza/testkit";

/** La colonia sabe estos saberes del tramo (todos si no se dicen). Abre el módulo. */
export function darGremios(sim: Sim, ids: readonly string[] = SABERES_GREMIOS): Gremios {
  const g = gremiosOf(sim);
  if (!g) throw new Error("Los gremios no están instalados (registerSystems con gremios: false).");
  g.dar(ids);
  return g;
}
