/**
 * Worker de «Mapas grandes (fase 6c)»: corre la medición de grande-run.ts para un tamaño. Un worker por tamaño: si uno
 * revienta, la página sigue y lo informa.
 */
import type { FromBigWorker } from "./types";
import { run, type BigStart } from "./grande-run";

export type { BigStart } from "./grande-run";

const ctx = self as unknown as { postMessage(m: FromBigWorker): void; onmessage: ((e: MessageEvent) => void) | null };
const post = (m: FromBigWorker) => ctx.postMessage(m);

ctx.onmessage = (e: MessageEvent<BigStart>) => {
  if (e.data?.type !== "start") return;
  post({ type: "result", result: run(e.data, post) });
};
