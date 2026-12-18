/** Mensajes entre la pantalla (hilo principal) y la simulación (Web Worker). */
import type { Mark } from "./map";
import type { Command } from "./sim";
import type { PersonCard, EventCard } from "./people/api";

/** Ticks por segundo a velocidad 1x. */
export const BASE_TPS = 10;

/** Órdenes de la fase 2 que la pantalla reenvía tal cual a Sim.apply. */
export type PlayerCommand = Extract<Command, { type: "priority" | "order" | "draft" | "move" | "choose" }>;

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
  | { type: "farm"; x0: number; y0: number; x1: number; y1: number; z: number }
  | PlayerCommand
  /** Abre (agent) o cierra (null) la ficha de un colono: el worker responde con "person" ~2 veces por segundo. */
  | { type: "inspect"; agent: number | null };

/** Datos por colono visible en `Snapshot.agents` (Int16, AGENT_STRIDE valores por colono). */
export const AGENT_STRIDE = 8;
/** Desplazamientos dentro de cada bloque de AGENT_STRIDE. */
export const A_X = 0, A_Y = 1, A_ACT = 2, A_HUNGER = 3, A_ID = 4, A_PERSON = 5, A_MOOD = 6, A_FLAGS = 7;
/** Valor de A_MOOD cuando el ánimo no se conoce (sin módulo de personas). */
export const MOOD_UNKNOWN = -32768;
/** Bits de A_FLAGS. */
export const FLAG_DRAFTED = 1, FLAG_BREAK = 2;

/** Resumen de un colono para la lista, las prioridades y las alertas (se manda ~2 veces por segundo). */
export interface ColonistSummary {
  agent: number;
  person: number;
  name: string;
  /** -100..100, o null si no hay módulo de personas. */
  mood: number | null;
  task: string;
  drafted: boolean;
  inBreak: boolean;
  dead: boolean;
  x: number;
  y: number;
  z: number;
  /** Prioridad por oficio (orden de SKILLS): 0 = no lo hace, 1..4. */
  priorities: number[];
}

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
  /** Colonos en el nivel visible: AGENT_STRIDE valores por colono (ver A_*). */
  agents: Int16Array;
  alive: number;
  stock: { stone: number; ore: number; food: number };
  log: string[];
  simMs: number; // tiempo medio de simulación por tick (ms)
  paused: boolean;
  ticksPerSecond: number;
  /** Lista de colonos y cartas pendientes: solo en algunas fotos (~2 por segundo); si falta, vale la anterior. */
  colonists?: ColonistSummary[];
  cards?: EventCard[];
}

/** Ficha de un colono inspeccionado. */
export interface PersonMsg {
  type: "person";
  agent: number;
  card: PersonCard;
  priorities: number[];
  drafted: boolean;
  task: string;
}

export type FromSim =
  | Snapshot
  | PersonMsg
  | { type: "saved"; data: ArrayBuffer; tag?: string }
  | { type: "error"; message: string };
