/**
 * Fase 11, tramo 11c: partidas armadas para las pruebas del rayo (y una demo). Mientras las eras 7 a 9 no estén en ERAS
 * (11h), la colonia no puede descubrir sus saberes: `darRayo` se los da y queda guardado en el bloque "rayo", así que
 * guardar y seguir es igual a no guardar.
 */
import type { Sim } from "../sim";
import { SABERES_RAYO } from "../../content/rayo";
import { rayoOf, type Rayo } from "./index";

/** La colonia sabe estos saberes del tramo (todos si no se dicen). Abre el módulo. */
export function darRayo(sim: Sim, ids: readonly string[] = SABERES_RAYO): Rayo {
  const r = rayoOf(sim);
  if (!r) throw new Error("El rayo no está instalado (registerSystems con rayo: false).");
  r.dar(ids);
  return r;
}
