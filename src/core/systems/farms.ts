/**
 * Huertos: cada FARM_PERIOD ticks, +FARM_YIELD de comida por huerto (8 por día). En invierno, los huertos de la
 * superficie (z = 0) producen solo 1 de cada FARM_WINTER_SURFACE_EVERY pasadas (la helada); los de abajo, al
 * abrigo de la roca, igual todo el año (decisión "Economía de las estaciones"). Fase 4: el clima del lugar
 * (clima.ts) decide en qué estaciones descansa la superficie y cuánto rinden los huertos donde falta agua.
 * Decisión "El lugar aprieta": un huerto sin agua a FARM_WATER_RADIUS casillas (mismo nivel) es un "huerto seco" y
 * rinde lo que diga la humedad del lugar (`Climate.dryFarmPct`): entero donde llueve o la roca es húmeda, la mitad
 * con poca lluvia, la cuarta parte en tierra seca. Con agua cerca rinde entero en cualquier lugar (y en la
 * superficie, además, según la estación).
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
import { FARM_YIELD, FARM_PERIOD, FARM_COUNT_PERIOD, FARM_WATER_RADIUS } from "./tuning";
import type { GameMap } from "../map";
import { climateOf, type Climate } from "./clima";
import { dateOf, TICKS_PER_DAY } from "../calendar";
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

/**
 * % que rinde la casilla de huerto i en promedio a lo largo del año (para la interfaz y las estrategias de prueba):
 * 100 con agua cerca o lo que diga el lugar; en la superficie, además, el promedio de sus estaciones.
 */
export function farmTilePct(sim: Sim, i: number): number {
  const c = climateOf(sim);
  const water = wetNear(sim, i) ? 100 : c.dryFarmPct;
  if (i >= sim.map.w * sim.map.h) return water;
  let sum = 0;
  for (const e of c.farmSurfaceEvery) sum += e === 0 ? 0 : 1 / e;
  return Math.round((sum / c.farmSurfaceEvery.length) * water);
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

export function produceFarms(sim: Sim, st: SystemsState): void {
  sim.stock.food += farmOutput(sim, st);
}

/** ¿Rinde en la pasada `pass` un huerto que da el `pct` % de las pasadas? (reparto entero y parejo) */
const passHits = (pass: number, pct: number) => pct >= 100 || Math.floor(((pass + 1) * pct) / 100) !== Math.floor((pass * pct) / 100);

/**
 * Comida que dan los huertos en esta pasada. La superficie descansa a ratos según el clima del lugar (clima.ts: la
 * helada del invierno, la sequía del verano); los huertos secos (sin agua cerca) se saltan pasadas según la humedad
 * del lugar.
 */
export function farmOutput(sim: Sim, st: SystemsState): number {
  const c = climateOf(sim);
  const season = dateOf(sim.tick).season;
  const pass = Math.floor(sim.tick / FARM_PERIOD);
  const every = c.farmSurfaceEvery[season] ?? 1;
  const surfaceOn = every !== 0 && pass % every === 0;
  // El saber (fase 5): la acequia recupera la mitad de las pasadas que pierde un huerto seco.
  const dryPct = sim.saber?.unlocked("huerto_riego") ? c.dryFarmPct + Math.floor((100 - c.dryFarmPct) / 2) : c.dryFarmPct;
  const dryOn = passHits(pass, dryPct);
  const underDry = st.farmsDry - st.farmsSurfaceDry;
  let n = st.farms - st.farmsSurface - underDry + (dryOn ? underDry : 0);
  if (surfaceOn) n += st.farmsSurface - st.farmsSurfaceDry + (dryOn ? st.farmsSurfaceDry : 0);
  // Surco de esporas u hongo de la luz fría (saber): un cuarto más, repartido parejo entre pasadas.
  if (sim.saber?.unlocked("huerto_rinde") && passHits(pass, 25)) return n * FARM_YIELD * 2;
  return n * FARM_YIELD;
}

/** Comida por día de los huertos en la estación `season` (para las cuentas del invierno), con el clima del lugar. */
export function farmFoodPerDay(st: SystemsState, season: number, ticksPerDay: number, c: Climate): number {
  const passes = ticksPerDay / FARM_PERIOD;
  const dryK = c.dryFarmPct / 100;
  const underDry = st.farmsDry - st.farmsSurfaceDry;
  const under = st.farms - st.farmsSurface - underDry + underDry * dryK;
  const every = c.farmSurfaceEvery[season] ?? 1;
  const surf = every === 0 ? 0 : (st.farmsSurface - st.farmsSurfaceDry + st.farmsSurfaceDry * dryK) / every;
  return (under + surf) * FARM_YIELD * passes;
}
