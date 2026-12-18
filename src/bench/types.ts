/** Mensajes entre la página de prueba y su Web Worker. */

export interface TickStats {
  /** Ticks realmente medidos (puede ser menos de lo pedido si se agotó el tiempo). */
  ticks: number;
  mean: number;
  p95: number;
  p99: number;
  max: number;
}

/** Costo de un sistema de la simulación durante la medición. */
export interface SystemCost {
  name: string;
  /** Microsegundos por tick, promediados sobre todos los ticks medidos. */
  usPerTick: number;
  /** Su peor ejecución, en ms. */
  worstMs: number;
}

/** Un caso medido: la colonia real con todos sus sistemas, días completos a máxima velocidad. */
export interface ColonyResult {
  label: string;
  n0: number;
  n1: number;
  /** ¿Es la fila de la meta oficial (500 N0 + 10 000 N1)? */
  meta: boolean;
  /** Crear la colonia (colonos, mapa) e instalar los sistemas, en ms. */
  setupMs: number;
  /** Días de juego medidos (sin contar el calentamiento). */
  days: number;
  stats?: TickStats;
  /** Ticks de más de 8 ms (los que se notarían como un tirón a velocidad máxima). */
  over8: number;
  /** Sistemas ordenados de más caro a más barato (µs por tick). */
  systems: SystemCost[];
  /** El sistema que más tiempo se llevó en el peor tick, y cuánto. */
  worstTick?: { system: string; ms: number };
  /** Colonos vivos al final y trabajo de la cuadrilla N1 (trabajos terminados). */
  alive: number;
  crewJobs: number;
  /** Duración real del caso, en s. */
  wallS: number;
  error?: string;
}

export type FromWorker =
  | { type: "progress"; done: number; total: number; label: string }
  | { type: "result"; result: ColonyResult }
  | { type: "done" }
  | { type: "error"; message: string };

export function stats(samples: ArrayLike<number>, n = samples.length): TickStats {
  if (n === 0) return { ticks: 0, mean: 0, p95: 0, p99: 0, max: 0 };
  const s = Float64Array.from({ length: n }, (_, i) => samples[i]).sort();
  let sum = 0;
  for (let i = 0; i < n; i++) sum += s[i];
  const q = (p: number) => s[Math.min(n - 1, Math.floor(n * p))];
  return { ticks: n, mean: sum / n, p95: q(0.95), p99: q(0.99), max: s[n - 1] };
}
