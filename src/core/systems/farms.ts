/**
 * Huertos: el agua cerca de cada casilla y el recuento de casillas de huerto. Fase 6f ("Huertos vivos"): la comida ya
 * no sale de aquí (antes, +FARM_YIELD por casilla cada FARM_PERIOD ticks, sin trabajo); la dan los bancales de
 * huertos.ts, que se siembran, se cuidan y se cosechan. Decisión "El lugar aprieta": un huerto sin agua a
 * FARM_WATER_RADIUS casillas (mismo nivel) es un "huerto seco" (`Climate.dryFarmPct`).
 *
 * Fase 6b ("Agua viva", agua.ts): solo cuenta el agua de una cuenca que no está seca, y cada huerto regado se anota en
 * su cuenca (gasta de ella cada día).
 *
 * El número de huertos se mantiene barato con un recuento por fracciones: cada FARM_COUNT_PERIOD
 * ticks se recuenta 1/FARM_COUNT_SLICES del mapa (así un ciclo completo dura 150 ticks). No se usa
 * map.version porque convertir suelo en huerto no cambia la caminabilidad.
 */
import { Tile, TILE_PAGE_SHIFT } from "../map";
import type { Sim } from "../sim";
import type { SystemsState } from "./state";
import { FARM_COUNT_PERIOD, FARM_WATER_RADIUS } from "./tuning";
import type { GameMap } from "../map";
import { climateOf } from "./clima";
import { TICKS_PER_DAY } from "../calendar";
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
 * Fase 6b ("Agua viva", agua.ts): ¿hay agua QUE NO ESTÁ SECA a FARM_WATER_RADIUS casillas de i? Con el módulo del agua
 * cuenta solo el agua de cuencas con agua; sin él, toda el agua (`waterNear`).
 */
export function wetNear(sim: Sim, i: number): boolean {
  const aq = aguaOf(sim);
  return aq ? aq.farmBasin(i) !== -1 : waterNear(sim.map, i);
}

function countSlice(sim: Sim, st: SystemsState, s: number): void {
  const tiles = sim.map.tiles;
  const slices = st.farmSlices.length;
  const per = Math.ceil(tiles.length / slices);
  const from = s * per;
  const to = Math.min(tiles.length, (s + 1) * per);
  const plane = Math.max(from, Math.min(to, sim.map.w * sim.map.h));
  const FARM: number = Tile.Farm;
  const checkDry = climateOf(sim).dryFarmPct < 100;
  // Fase 6b: cada huerto se riega de una cuenca con agua (agua.ts); el agua seca no cuenta.
  const aq = checkDry ? aguaOf(sim) : undefined;
  aq?.beginSlice(s);
  const dryAt = (i: number): boolean => {
    if (!aq) return !waterNear(sim.map, i);
    const b = aq.farmBasin(i);
    if (b >= 0) aq.noteFarm(s, b);
    return b === -1;
  };
  // Fase 6c: se saltan las páginas sin huertos (GameMap.farmPages); el orden de las casillas es el mismo.
  const pages = sim.map.farmPages();
  let cs = 0;
  let dry = 0;
  for (let i = from; i < plane; ) {
    if (pages[i >>> TILE_PAGE_SHIFT] === 0) {
      i = ((i >>> TILE_PAGE_SHIFT) + 1) << TILE_PAGE_SHIFT;
      continue;
    }
    if (tiles[i] === FARM) {
      cs++;
      if (checkDry && dryAt(i)) dry++;
    }
    i++;
  }
  const ds = dry;
  let c = cs;
  for (let i = plane; i < to; ) {
    if (pages[i >>> TILE_PAGE_SHIFT] === 0) {
      i = ((i >>> TILE_PAGE_SHIFT) + 1) << TILE_PAGE_SHIFT;
      continue;
    }
    if (tiles[i] === FARM) {
      c++;
      if (checkDry && dryAt(i)) dry++;
    }
    i++;
  }
  st.farmsSurfaceDry += ds - st.farmSurfaceDrySlices[s];
  st.farmSurfaceDrySlices[s] = ds;
  st.farms += c - st.farmSlices[s];
  st.farmSlices[s] = c;
  st.farmsDry += dry - st.farmDrySlices[s];
  st.farmDrySlices[s] = dry;
  st.farmsSurface += cs - st.farmSurfaceSlices[s];
  st.farmSurfaceSlices[s] = cs;
}

export function countAllFarms(sim: Sim, st: SystemsState): void {
  for (let s = 0; s < st.farmSlices.length; s++) countSlice(sim, st, s);
  st.farmSeq = sim.map.farmSeq;
  st.farmPending = 0;
}

/**
 * Un paso del recuento (cada FARM_COUNT_PERIOD ticks). Solo barre cuando algún `setTile` puso o quitó un
 * huerto (map.farmSeq) y, por las dudas, un ciclo completo por día: en un siglo con el mapa de 64×64×4 el
 * barrido continuo era el 12 % del tiempo de la simulación.
 */
export function countFarmsStep(sim: Sim, st: SystemsState): void {
  const slices = st.farmSlices.length;
  if (sim.map.farmSeq !== st.farmSeq || sim.tick % TICKS_PER_DAY < FARM_COUNT_PERIOD) {
    st.farmSeq = sim.map.farmSeq;
    st.farmPending = slices;
  }
  if (st.farmPending <= 0) return;
  st.farmPending--;
  countSlice(sim, st, st.farmSlice);
  st.farmSlice = (st.farmSlice + 1) % slices;
}
