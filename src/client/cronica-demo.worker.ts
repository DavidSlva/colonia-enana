/**
 * Worker de `?demo=cronica` (REV6-16): juega la partida de ejemplo (cronica-fixtures.ts) y responde los pedidos de la
 * crónica con el mismo `answerCronica` que el worker del juego. Avisa con "demo" cuando la partida está lista.
 */
import { demoPartida, DEMO } from "./cronica-fixtures";
import { answerCronica } from "./cronica-data";
import type { CronicaReq } from "../core/protocol";
import type { CronicaApi } from "../core/cronica/api";

const scope = self as unknown as {
  postMessage(msg: unknown): void;
  onmessage: ((e: MessageEvent<CronicaReq>) => void) | null;
};
let api: CronicaApi | null = null;
// Los pedidos que llegan mientras se juega la partida quedan en cola (el worker está ocupado) y se responden después.
scope.onmessage = (e) => {
  if (!api) return;
  const r = answerCronica(api, e.data);
  if (r) scope.postMessage(r);
};
const t0 = performance.now();
const { sim, api: a } = demoPartida();
api = a;
scope.postMessage({ type: "demo", seed: DEMO.seed, years: DEMO.years, tick: sim.tick, ms: Math.round(performance.now() - t0) });
