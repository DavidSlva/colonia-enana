/**
 * Umbrales de las pruebas de rendimiento (AUD6-09). Miden tiempo de reloj: con `npm test` corren junto a otros 50
 * archivos que compiten por la CPU, así que ahí el umbral es holgado (no deben fallar por la carga de la máquina). El
 * umbral estricto, el que pide el diseño, vale con `PERF=1` (por ejemplo `PERF=1 npx vitest run src/core/events/perf`).
 */
const env = (globalThis as unknown as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
export const PERF_STRICT = !!env.PERF;

/** Umbral para comparar: `strict` con PERF=1; si no, `strict × loose` (por defecto 2,5). */
export function perfLimit(strict: number, loose = 2.5): number {
  return PERF_STRICT ? strict : strict * loose;
}
