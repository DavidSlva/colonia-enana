/**
 * El sitio del huerto: UN SOLO evaluador (autonomía, tramo 3; decisión "Autonomía, tramo 3 …" en docs/decisiones.md).
 *
 * Lo leen tres cosas que antes tenían su propia regla:
 *  - la colonia que planta sola (systems/autonomia.ts y la sala del huerto de systems/cava.ts);
 *  - la tarjeta del suelo libre ("si haces un bancal aquí", `Huertos.expectTile`);
 *  - la estrategia adaptada de las pruebas (`StrategyState.deep` de testing/estrategia.ts, decisión mapa-local-13: con
 *    ❄ 3 planta debajo de la roca que hiela).
 *
 * Es la ley del mínimo de huertos.ts para una casilla de bollo que todavía no es bancal: agua (cerca: entero; a mano o
 * con la humedad del lugar: 75 % o lo que dé el lugar), luz (al sol, la mitad), el frío de la superficie según la
 * estación y la roca somera que hiela en una tierra de helada larga (`Climate.rocaHiela`, niveles 1..COLD_MAX_Z en las
 * estaciones frías). Puro: no cambia nada ni usa azar.
 */
import type { Sim } from "../sim";
import { climateOf } from "./clima";
import { aguaOf } from "./agua";
import { waterNear } from "./farms";
import { COLD_MAX_Z, HELADA_SOMERA_PCT, TOPE_SEQUIA_PCT, TOPE_SEQUIA_RIO_PCT, TOPE_SEQUIA_RIO_SECO_PCT } from "./tuning";

/** Tope del tick en curso por bancal (mismo tick, mismo agua: la caché no depende de cuándo se guardó la partida). */
const topeCache = new WeakMap<readonly number[], { t: number; v: number }>();

/**
 * Sequías, parte 1 (src/core/sequia): el agua más alta (%) que puede tener un bancal con estas casillas. Sin sequía, 100
 * (nada cambia). En una sequía, TOPE_SEQUIA_PCT; si a la mitad de sus casillas les llega un río o un acuífero
 * (agua.ts `fuenteDurable`), TOPE_SEQUIA_RIO_PCT (TOPE_SEQUIA_RIO_SECO_PCT en un lugar seco). Arriba y abajo.
 */
export function topeSequia(sim: Sim, tiles: readonly number[]): number {
  if (!climateOf(sim).sequia) return 100;
  const c = topeCache.get(tiles);
  if (c && c.t === sim.tick) return c.v;
  const aq = aguaOf(sim);
  const half = Math.ceil(tiles.length / 2);
  let n = 0;
  if (aq)
    for (const t of tiles) {
      if (aq.fuenteDurable(t)) n++;
      if (n >= half) break;
    }
  const v = aq && n >= half ? (sim.site.rainfall < 25 ? TOPE_SEQUIA_RIO_SECO_PCT : TOPE_SEQUIA_RIO_PCT) : TOPE_SEQUIA_PCT;
  topeCache.set(tiles, { t: sim.tick, v });
  return v;
}

/**
 * El nivel donde plantar para que la helada no lo alcance: en una tierra de helada larga (❄ 3), el primero debajo de
 * la roca que hiela (COLD_MAX_Z + 1) si el mapa llega; si no, 0 (cualquier nivel bajo la roca sirve).
 */
export function nivelSinHelada(sim: Sim): number {
  return climateOf(sim).rocaHiela && COLD_MAX_Z + 1 < sim.map.d ? COLD_MAX_Z + 1 : 0;
}

/** ¿El huerto del nivel z siente la helada en la estación? (la superficie que no da; la roca somera que hiela) */
export function hielaEn(sim: Sim, z: number, season: number): boolean {
  const clim = climateOf(sim);
  if (z === 0) return (clim.farmSurfaceEvery[season] ?? 1) === 0;
  return z <= COLD_MAX_Z && clim.rocaHiela && !!clim.cold[season];
}

/** ¿Hay agua viva a FARM_WATER_RADIUS de la casilla (o la trae una acequia o un pozo)? */
export function aguaCerca(sim: Sim, i: number): boolean {
  const aq = aguaOf(sim);
  return aq ? aq.farmBasin(i) !== -1 : waterNear(sim.map, i);
}

/**
 * Lo que crecería (0..100) una casilla de bollo en `i` en la estación, con el cuidado que la colonia da sola (riego a
 * mano, escarda). `agua`: ya se sabe si hay agua cerca (evita buscarla dos veces).
 */
export function pctHuerto(sim: Sim, i: number, season: number, agua?: boolean): number {
  const m = sim.map;
  const clim = climateOf(sim);
  const water = agua ?? aguaCerca(sim, i);
  let pct = water ? 100 : Math.max(75, sim.saber?.unlocked("huerto_riego") ? clim.dryFarmPct + Math.floor((100 - clim.dryFarmPct) / 2) : clim.dryFarmPct);
  if (clim.sequia) pct = Math.min(pct, topeSequia(sim, [i])); // sequías, parte 1: casi no crece
  const z = Math.floor(i / (m.w * m.h));
  if (z === 0) {
    pct = Math.min(pct, 50);
    const e = clim.farmSurfaceEvery[season] ?? 1;
    pct = Math.min(pct, e === 0 ? 0 : Math.floor(100 / e));
  } else if (hielaEn(sim, z, season)) pct = Math.min(pct, HELADA_SOMERA_PCT);
  return pct;
}

/** Lo que crecería en el año (la media de las cuatro estaciones): lo que hiela medio año rinde la mitad. */
export function pctHuertoAnio(sim: Sim, i: number): number {
  const agua = aguaCerca(sim, i);
  let s = 0;
  for (let q = 0; q < 4; q++) s += pctHuerto(sim, i, q, agua);
  return Math.floor(s / 4);
}
