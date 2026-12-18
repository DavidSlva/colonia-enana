/**
 * Huertos: cada FARM_PERIOD ticks, +FARM_YIELD de comida por huerto.
 *
 * El número de huertos se mantiene barato con un recuento por fracciones: cada FARM_COUNT_PERIOD
 * ticks se recuenta 1/FARM_COUNT_SLICES del mapa (así un ciclo completo dura 150 ticks). No se usa
 * map.version porque convertir suelo en huerto no cambia la caminabilidad.
 */
import { Tile } from "../map";
import type { Sim } from "../sim";
import type { SystemsState } from "./state";
import { FARM_YIELD } from "./tuning";

function countSlice(sim: Sim, st: SystemsState, s: number): void {
  const tiles = sim.map.tiles;
  const slices = st.farmSlices.length;
  const per = Math.ceil(tiles.length / slices);
  const to = Math.min(tiles.length, (s + 1) * per);
  let c = 0;
  for (let i = s * per; i < to; i++) if (tiles[i] === Tile.Farm) c++;
  st.farms += c - st.farmSlices[s];
  st.farmSlices[s] = c;
}

export function countAllFarms(sim: Sim, st: SystemsState): void {
  for (let s = 0; s < st.farmSlices.length; s++) countSlice(sim, st, s);
}

export function countFarmsStep(sim: Sim, st: SystemsState): void {
  countSlice(sim, st, st.farmSlice);
  st.farmSlice = (st.farmSlice + 1) % st.farmSlices.length;
}

export function produceFarms(sim: Sim, st: SystemsState): void {
  sim.stock.food += st.farms * FARM_YIELD;
}
