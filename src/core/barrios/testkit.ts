/**
 * Fase 11, tramo 11d: partidas armadas para las pruebas de los barrios. Mientras la era del Vapor no esté en ERAS (es
 * de 11h), la colonia no puede descubrir sus saberes: `darBarrios` se los da y queda guardado en el bloque "barrios",
 * así que guardar y seguir es igual a no guardar. `trazar` manda la orden como lo hará la pantalla.
 */
import type { Sim } from "../sim";
import type { UsoBarrio } from "../industria/api";
import { SABERES_BARRIOS } from "../../content/barrios";
import { TICKS_PER_DAY } from "../calendar";
import { barriosOf, type Barrios, type OrdenBarrios } from "./index";

/** La colonia sabe estos saberes del tramo (todos si no se dicen) y, si se dice, vive con esta forma del Vapor. */
export function darBarrios(sim: Sim, ids: readonly string[] = SABERES_BARRIOS, forma = ""): Barrios {
  const b = barriosOf(sim);
  if (!b) throw new Error("Los barrios no están instalados (registerSystems).");
  b.dar(ids);
  if (forma) b.forma = forma;
  return b;
}

/** Manda una orden de barrios (la orden no está todavía en `Command`: la suma 11j). */
export function ordenBarrios(sim: Sim, o: OrdenBarrios): void {
  sim.apply(o as never);
}

/** Traza un barrio y devuelve su id (o −1 si la orden no se cumplió). */
export function trazar(sim: Sim, x0: number, y0: number, x1: number, y1: number, uso: UsoBarrio, prioridad = 1): number {
  const b = barriosOf(sim)!;
  const n = b.barrios.length;
  ordenBarrios(sim, { type: "barrios", act: "trazar", x0, y0, x1, y1, uso, prioridad });
  return b.barrios.length > n ? b.barrios[b.barrios.length - 1].id : -1;
}

/** Corre de a medio día hasta que hay una carta cuya fuente empieza por `src` (o hasta `max` días); la carta o undefined. */
export function hastaCarta(sim: Sim, src: string, max = 30) {
  for (let h = 0; h <= max * 2; h++) {
    const k = sim.cards.find((c) => c.source?.startsWith(src));
    if (k) return k;
    for (let t = 0; t < TICKS_PER_DAY / 2; t++) sim.step();
  }
  return undefined;
}
