/**
 * Fase 11, tramo 11e: partidas armadas para las pruebas del tren y el telégrafo. Mientras sus saberes sigan en
 * `SABER_FUTURO` (las eras 7 a 9 no se juegan hasta 11h), lo que abre cada parte se da a mano con `darTren` (queda en
 * el bloque "tren", así que guardar y seguir lo conserva).
 */
import type { Sim } from "../sim";
import { TICKS_PER_DAY } from "../calendar";
import { worldOf } from "../world";
import { ciudadesOf, type Ciudad } from "../ciudades";
import { principalLista, fundarAldea } from "../ciudades/testkit";
import { trenOf, type ClaveTren } from ".";

/** La colonia sabe estas claves (testkit). */
export function darTren(sim: Sim, ...ks: ClaveTren[]): void {
  const t = trenOf(sim);
  if (!t) throw new Error("sin tren");
  t.dar(...ks);
}

/** Una principal con una aldea hija a 4 días o más (se corre la celda para medir) y piedra y mena de sobra. */
export function pueblo(seed = 3): { sim: Sim; h: Ciudad } {
  const sim = principalLista(seed);
  fundarAldea(sim);
  const m = ciudadesOf(sim)!;
  const h = m.entry(1)!;
  const p = m.entry(0)!;
  if (m.diasEntre(0, 1) < 4) h.x = Math.min(worldOf(sim)!.world.w - 1, p.x + 6);
  if (m.diasEntre(0, 1) < 4) h.x = Math.max(0, p.x - 6);
  sim.stock.stone = 3000;
  sim.stock.ore = 300;
  return { sim, h };
}

/** Corre `n` días. */
export function dias(sim: Sim, n: number): void {
  for (let t = 0; t < n * TICKS_PER_DAY; t++) sim.step();
}
