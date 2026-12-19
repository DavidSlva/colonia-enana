/**
 * Agua cerca de un huerto: la regla de "agua a FARM_WATER_RADIUS casillas (mismo nivel)" de la decisión "El lugar
 * aprieta" (un huerto sin agua cerca rinde según la humedad del lugar, `Climate.dryFarmPct`).
 *
 * CIE6-05: aquí ya no se cuentan huertos. El recuento (`SystemsState.farms`, `farmsDry`, `farmsSurface`) y el gasto de
 * agua de las cuencas salen de los bancales de huertos.ts, con una sola idea de "seco": el bancal cuya condición que
 * falta (ley del mínimo) es el agua. Fase 6f: la comida tampoco sale de aquí, sino de las cosechas de los bancales.
 */
import { Tile } from "../map";
import type { Sim } from "../sim";
import { FARM_WATER_RADIUS } from "./tuning";
import type { GameMap } from "../map";
import { aguaOf } from "./agua";

/** ¿Hay agua a FARM_WATER_RADIUS casillas o menos de la casilla i, en su mismo nivel? */
export function waterNear(m: GameMap, i: number): boolean {
  const plane = m.w * m.h;
  const z = Math.floor(i / plane);
  const x = i % m.w;
  const y = Math.floor((i % plane) / m.w);
  const R = FARM_WATER_RADIUS;
  const WATER: number = Tile.Water;
  for (let yy = Math.max(0, y - R); yy <= Math.min(m.h - 1, y + R); yy++) {
    const row = z * plane + yy * m.w;
    for (let xx = Math.max(0, x - R); xx <= Math.min(m.w - 1, x + R); xx++) if (m.tiles[row + xx] === WATER) return true;
  }
  return false;
}

/**
 * Fase 6b ("Agua viva", agua.ts): ¿hay agua QUE NO ESTÁ SECA a FARM_WATER_RADIUS casillas de i (o la trae una acequia
 * o un pozo)? Con el módulo del agua cuenta solo el agua de cuencas con agua; sin él, toda el agua (`waterNear`).
 */
export function wetNear(sim: Sim, i: number): boolean {
  const aq = aguaOf(sim);
  return aq ? aq.farmBasin(i) !== -1 : waterNear(sim.map, i);
}
