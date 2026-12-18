/** Mensajes entre la pantalla (hilo principal) y la simulación (Web Worker). */
import type { Mark } from "./map";

/** Ticks por segundo a velocidad 1x. */
export const BASE_TPS = 10;

export type ToSim =
  | { type: "new"; seed: number }
  | { type: "load"; data: ArrayBuffer }
  /** Pide una copia binaria de la partida. `tag` vuelve en la respuesta para saber quién la pidió. */
  | { type: "save"; tag?: string }
  | { type: "pause"; paused: boolean }
  | { type: "speed"; ticksPerSecond: number }
  | { type: "view"; z: number }
  | { type: "designate"; x0: number; y0: number; x1: number; y1: number; z: number; mark: Mark }
  /** Huertos en un rectángulo (cada casilla cuesta piedra; se plantan mientras alcance). */
  | { type: "farm"; x0: number; y0: number; x1: number; y1: number; z: number };

export interface Snapshot {
  type: "snapshot";
  tick: number;
  w: number;
  h: number;
  d: number;
  z: number;
  /** Casillas y marcas del nivel z visible (copias; se transfieren). */
  tiles: Uint8Array;
  marks: Uint8Array;
  /** Casillas de los niveles z-1 y z+1 (vacíos si no existen), para escaleras y la pista del nivel de abajo. */
  above: Uint8Array;
  below: Uint8Array;
  /** Colonos en el nivel visible: [x, y, actividad, hambre] por colono. */
  agents: Int16Array;
  alive: number;
  stock: { stone: number; ore: number; food: number };
  log: string[];
  simMs: number; // tiempo medio de simulación por tick (ms)
  paused: boolean;
  ticksPerSecond: number;
}

export type FromSim =
  | Snapshot
  | { type: "saved"; data: ArrayBuffer; tag?: string }
  | { type: "error"; message: string };
