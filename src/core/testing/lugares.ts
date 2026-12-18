/**
 * Lugares para las pruebas que comparan sitios (fase 4; decisiones "Mapa local según el lugar" y "El lugar aprieta").
 *
 *  - CONTRAST_SITES: cuatro lugares armados a mano, extremos y estables (no dependen del generador del mundo).
 *  - REAL_SITES: celdas de mundos generados (generateWorld + siteAt), como las elegiría un jugador. Si el generador
 *    del mundo cambia, `realSite` avisa cuando la celda ya no tiene el bioma esperado.
 */
import { Biome, Geology, DEFAULT_SITE, type SiteParams } from "../world/site";
import { generateWorld, siteAt } from "../world";

export const CONTRAST_SITES: Record<string, SiteParams> = {
  bosque: DEFAULT_SITE,
  tundra: { ...DEFAULT_SITE, seed: 101, biome: Biome.Tundra, geology: Geology.Ignea, temperature: -8, rainfall: 30, elevation: 65, life: 30, danger: 45 },
  desierto: { ...DEFAULT_SITE, seed: 202, biome: Biome.Desierto, geology: Geology.Sedimentaria, temperature: 27, rainfall: 10, elevation: 30, life: 25, danger: 30, cavernDepths: [3] },
  selva: { ...DEFAULT_SITE, seed: 303, biome: Biome.Selva, geology: Geology.Caliza, temperature: 26, rainfall: 90, elevation: 20, life: 85, danger: 65, cavernDepths: [3], surfaceWater: true },
};

/** Celdas reales: [semilla del mundo, x, y, bioma esperado]. */
export const REAL_CELLS: Record<string, [number, number, number, Biome]> = {
  desierto: [777, 11, 40, Biome.Desierto], // 18 °C, lluvia 10: tierra seca
  pradera_seca: [1, 5, 39, Biome.Pradera], // 9 °C, lluvia 10, mucha piedra y mineral
  montaña: [2026, 24, 18, Biome.Montaña], // −11 °C, ígnea, lluvia 41
  tundra: [777, 38, 6, Biome.Tundra], // −8 °C, lluvia 38
  selva: [777, 3, 52, Biome.Selva], // 31 °C, lluvia 81: fieras todo el año
  bosque: [2026, 10, 20, Biome.Bosque], // 4 °C, caliza húmeda
};

const worlds = new Map<number, ReturnType<typeof generateWorld>>();

/** El lugar de una celda real (el mundo se genera una vez por semilla). */
export function realSite(name: keyof typeof REAL_CELLS): SiteParams {
  const [ws, x, y, biome] = REAL_CELLS[name];
  let w = worlds.get(ws);
  if (!w) worlds.set(ws, (w = generateWorld(ws)));
  const s = siteAt(w, x, y);
  if (s.biome !== biome) throw new Error(`La celda ${name} (${ws}: ${x},${y}) ya no es del bioma esperado: ¿cambió el generador del mundo?`);
  return s;
}
