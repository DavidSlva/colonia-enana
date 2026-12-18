/**
 * Huertos: cada FARM_PERIOD ticks, +FARM_YIELD de comida por huerto (8 por día). En invierno, los huertos de la
 * superficie (z = 0) producen solo 1 de cada FARM_WINTER_SURFACE_EVERY pasadas (la helada); los de abajo, al
 * abrigo de la roca, igual todo el año (decisión "Economía de las estaciones"). Fase 4: el clima del lugar
 * (clima.ts) decide en qué estaciones descansa la superficie y cuánto rinden los huertos donde falta agua.
 *
 * El número de huertos se mantiene barato con un recuento por fracciones: cada FARM_COUNT_PERIOD
 * ticks se recuenta 1/FARM_COUNT_SLICES del mapa (así un ciclo completo dura 150 ticks). No se usa
 * map.version porque convertir suelo en huerto no cambia la caminabilidad.
 */
import { Tile } from "../map";
import type { Sim } from "../sim";
import type { SystemsState } from "./state";
import { FARM_YIELD, FARM_PERIOD, FARM_COUNT_PERIOD } from "./tuning";
import { climateOf, type Climate } from "./clima";
import { dateOf, TICKS_PER_DAY } from "../calendar";

function countSlice(sim: Sim, st: SystemsState, s: number): void {
  const tiles = sim.map.tiles;
  const slices = st.farmSlices.length;
  const per = Math.ceil(tiles.length / slices);
  const from = s * per;
  const to = Math.min(tiles.length, (s + 1) * per);
  const plane = Math.max(from, Math.min(to, sim.map.w * sim.map.h));
  const FARM: number = Tile.Farm;
  let cs = 0;
  for (let i = from; i < plane; i++) if (tiles[i] === FARM) cs++;
  let c = cs;
  for (let i = plane; i < to; i++) if (tiles[i] === FARM) c++;
  st.farms += c - st.farmSlices[s];
  st.farmSlices[s] = c;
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

export function produceFarms(sim: Sim, st: SystemsState): void {
  sim.stock.food += farmOutput(sim, st);
}

/**
 * Comida que dan los huertos en esta pasada. La superficie descansa a ratos según el clima del lugar (clima.ts: la
 * helada del invierno, la sequía del verano); donde falta agua, todos los huertos se saltan algunas pasadas.
 */
export function farmOutput(sim: Sim, st: SystemsState): number {
  const c = climateOf(sim);
  const season = dateOf(sim.tick).season;
  const pass = Math.floor(sim.tick / FARM_PERIOD);
  const every = c.farmSurfaceEvery[season] ?? 1;
  const surface = every === 0 || pass % every !== 0 ? 0 : st.farmsSurface;
  if (c.farmPct < 100 && Math.floor(((pass + 1) * c.farmPct) / 100) === Math.floor((pass * c.farmPct) / 100)) return 0;
  return (st.farms - st.farmsSurface + surface) * FARM_YIELD;
}

/** Comida por día de los huertos en la estación `season` (para las cuentas del invierno), con el clima del lugar. */
export function farmFoodPerDay(st: SystemsState, season: number, ticksPerDay: number, c: Climate): number {
  const passes = ticksPerDay / FARM_PERIOD;
  const under = st.farms - st.farmsSurface;
  const every = c.farmSurfaceEvery[season] ?? 1;
  const surf = every === 0 ? 0 : st.farmsSurface / every;
  return ((under + surf) * FARM_YIELD * passes * c.farmPct) / 100;
}
