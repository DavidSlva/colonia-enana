/**
 * Calendario del juego. La simulación corre a 10 ticks por segundo a velocidad 1x.
 * 1 día = 1200 ticks (2 minutos reales a 1x), 15 días por estación, 4 estaciones por año.
 */
export const TICKS_PER_DAY = 1200;
export const DAYS_PER_SEASON = 15;
export const SEASONS = ["primavera", "verano", "otoño", "invierno"] as const;
export const TICKS_PER_SEASON = TICKS_PER_DAY * DAYS_PER_SEASON;
export const TICKS_PER_YEAR = TICKS_PER_SEASON * SEASONS.length;

export interface GameDate {
  year: number; // desde 1
  season: number; // 0..3
  day: number; // desde 1
}

export function dateOf(tick: number): GameDate {
  const year = Math.floor(tick / TICKS_PER_YEAR) + 1;
  const inYear = tick % TICKS_PER_YEAR;
  const season = Math.floor(inYear / TICKS_PER_SEASON);
  const day = Math.floor((inYear % TICKS_PER_SEASON) / TICKS_PER_DAY) + 1;
  return { year, season, day };
}

export function formatDate(tick: number): string {
  const d = dateOf(tick);
  return `Día ${d.day} de ${SEASONS[d.season]}, año ${d.year}`;
}
