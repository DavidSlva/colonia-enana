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

/**
 * Una recolección menor (con `--expose-gc`, vitest.config.ts), fuera de la medida: una pausa del recolector por lo que
 * asignó otra parte de la prueba no es del sistema (AUD6A-04). Sin la bandera, nada.
 */
export const gcMinor: () => void = (() => {
  const g = (globalThis as unknown as { gc?: (o?: { type: string }) => void }).gc;
  return g ? () => g({ type: "minor" }) : () => {};
})();

/**
 * La mejor de varias corridas iguales (COSTO-01): `medir` arma su escena y devuelve sus cifras en ms; de cada cifra
 * cuenta la menor de hasta `veces` corridas. Una corrida es determinista: lo que cambia entre corridas es cuánta CPU
 * le dejó la máquina, no el sistema (como `obras.test.ts`, AUD6A-04). Si la primera ya queda bajo todos los `topes`,
 * no repite (la mínima de 3 tampoco pasaría de ahí): en una máquina quieta cuesta lo mismo que antes. Los topes y lo
 * que se mide no cambian: la prueba compara la cifra devuelta contra el mismo `perfLimit` de siempre.
 */
export function mejorDe<K extends string>(topes: Record<K, number>, medir: (corrida: number) => Record<K, number>, veces = 3): Record<K, number> {
  let mejor: Record<K, number> | null = null;
  for (let c = 0; c < veces; c++) {
    gcMinor();
    const r = medir(c);
    if (!mejor) mejor = { ...r };
    else for (const k in r) mejor[k] = Math.min(mejor[k], r[k]);
    let ok = true;
    for (const k in topes) if (!(mejor[k] < topes[k])) ok = false;
    if (ok) break;
  }
  return mejor!;
}
