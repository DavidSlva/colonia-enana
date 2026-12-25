/**
 * Fase 11, tramo 11b: partidas armadas para las pruebas del humo y el agua sucia. Mientras la era del Vapor no esté en
 * ERAS (11h), la colonia no puede descubrir los saberes del tramo: `darSucio` se los da (queda en el bloque "sucio", así
 * que guardar y seguir es igual a no guardar). 11a todavía no publica: `humear` hace lo que hará una caldera, un horno
 * o una fábrica que arde un día (un `coque:humo` en su casilla, por `publicarIndustria`).
 */
import type { Sim } from "../sim";
import { publicarIndustria } from "../industria/api";
import { SABERES_SUCIO } from "../../content/sucio";
import { sucioOf, type Sucio } from "./index";

/** La colonia sabe estos saberes del tramo (todos si no se dicen). Abre el módulo. */
export function darSucio(sim: Sim, ids: readonly string[] = SABERES_SUCIO): Sucio {
  const s = sucioOf(sim);
  if (!s) throw new Error("El humo y el agua sucia no están instalados.");
  s.dar(ids);
  return s;
}

/** Lo que publica 11a: arde hoy un fuego en `i` (`causa`: "caldera", "horno de coque", "fábrica de tintes"…). */
export function humear(sim: Sim, i: number, causa = "caldera"): void {
  publicarIndustria(sim, { k: "coque:humo", tick: sim.tick, persona: -1, casilla: i, ciudad: 0, causa });
}
