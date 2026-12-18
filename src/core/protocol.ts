/** Mensajes entre la pantalla (hilo principal) y la simulación (Web Worker). */
import type { Mark } from "./map";

export type ToSim =
  | { type: "new"; seed: number }
  | { type: "load"; data: ArrayBuffer }
  | { type: "save" }
  | { type: "pause"; paused: boolean }
  | { type: "speed"; ticksPerSecond: number }
  | { type: "view"; z: number }
  | { type: "designate"; x0: number; y0: number; x1: number; y1: number; z: number; mark: Mark }
  | { type: "farm"; x: number; y: number; z: number };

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
  /** Colonos en el nivel visible: [x, y, actividad, hambre] por colono. */
  agents: Int16Array;
  alive: number;
  stock: { stone: number; ore: number; food: number };
  log: string[];
  simMs: number; // tiempo de simulación del último tick
}

export type FromSim = Snapshot | { type: "saved"; data: ArrayBuffer };
