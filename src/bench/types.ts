/** Mensajes entre la página de prueba y su Web Worker. */

export interface TickStats {
  /** Ticks realmente medidos (puede ser menos de lo pedido si se agotó el tiempo). */
  ticks: number;
  mean: number;
  p95: number;
  max: number;
}

export interface SimResult {
  kind: "sim";
  label: string;
  n0: number;
  n1: number;
  /** ¿Es la fila de la meta oficial (500 N0 + 10 000 N1)? */
  meta?: boolean;
  stats?: TickStats;
  /** Número de sistemas registrados en la simulación (-1 si no se pudo leer). */
  systems: number;
  /** Colonos vivos al final de la medición. */
  alive: number;
  /** Casillas marcadas para excavar al inicio y al final (para ver si trabajaron). */
  marksStart: number;
  marksEnd: number;
  setupMs: number;
  error?: string;
}

export interface N1Result {
  kind: "n1";
  label: string;
  agents: number;
  stats: TickStats;
}

export type WorkerResult = SimResult | N1Result;

export type FromWorker =
  | { type: "progress"; done: number; total: number; label: string }
  | { type: "result"; result: WorkerResult }
  | { type: "done" }
  | { type: "error"; message: string };

export function stats(samples: number[]): TickStats {
  const n = samples.length;
  if (n === 0) return { ticks: 0, mean: 0, p95: 0, max: 0 };
  const s = [...samples].sort((a, b) => a - b);
  let sum = 0;
  for (const v of s) sum += v;
  return { ticks: n, mean: sum / n, p95: s[Math.min(n - 1, Math.floor(n * 0.95))], max: s[n - 1] };
}
