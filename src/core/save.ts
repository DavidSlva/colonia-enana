/**
 * Guardado binario de la partida completa (mapa, colonos, nombres, reservas, tick, semilla, registro).
 *
 * Formato (little-endian), versión SAVE_VERSION:
 *   u32 magia "CENA" · u32 versión · u32 w · u32 h · u32 d · f64 semilla · f64 tick · u32 versión del mapa
 *   f64 piedra · f64 mineral · f64 comida
 *   u8[w*h*d] casillas · u8[w*h*d] marcas
 *   u32 count · u32 alive · por colono: u8 tier, u8 actividad, i32 pos, u8 hambre, u8 cansancio, u16 progreso, i32 nombre
 *   u32 bytes + JSON UTF-8 { names, log, rngs: [nombre, [4 × u32]][], commandLog, cards, nextCardId, blobs: { módulo: base64 } }
 *   (v3: cartas pendientes y el contador de ids de carta; bloque "eventos" del director y los encargos)
 *   (estado exacto de cada flujo de azar, registro de órdenes y bloques de módulos de sim.saveHooks)
 *
 * Los trabajos (`job`) no se guardan: son índices en tablas internas de los sistemas, que se
 * reconstruyen al cargar. Al restaurar, todos los colonos vivos quedan sin trabajo y en reposo.
 *
 * Si cambia el formato, sube SAVE_VERSION: las partidas de otra versión se rechazan.
 */
import { Sim } from "./sim";
import { Activity, Agents, Tier } from "./agents";

export const SAVE_VERSION = 3;

/** Mensaje para el jugador cuando una partida no se puede leer (REV-P2: nada de "Unterminated string in JSON…"). */
export const DAMAGED_SAVE = "El archivo está dañado o incompleto.";

/**
 * Error al cargar una partida: `message` es una frase simple para mostrar tal cual en la pantalla; el detalle
 * técnico (para depurar) queda en `detail`.
 */
export class LoadError extends Error {
  constructor(
    message: string,
    readonly detail = "",
  ) {
    super(message);
    this.name = "LoadError";
  }
}

/** Convierte cualquier error de lectura en un LoadError con mensaje simple (los LoadError pasan tal cual). */
export function friendlyLoadError(err: unknown): LoadError {
  if (err instanceof LoadError) return err;
  return new LoadError(DAMAGED_SAVE, err instanceof Error ? err.message : String(err));
}
const MAGIC = 0x414e4543; // "CENA" en little-endian

export interface SaveHeader {
  version: number;
  w: number;
  h: number;
  d: number;
  seed: number;
  tick: number;
}

const AGENT_BYTES = 1 + 1 + 4 + 1 + 1 + 2 + 4;
const HEADER_BYTES = 4 * 5 + 8 * 2 + 4 + 8 * 3;

export function saveSim(sim: Sim): ArrayBuffer {
  const m = sim.map;
  const a = sim.agents;
  const blobs: Record<string, string> = {};
  for (const [k, f] of sim.saveHooks) blobs[k] = toBase64(f());
  const json = new TextEncoder().encode(
    JSON.stringify({ names: sim.names, log: sim.log, rngs: [...sim.rngs].map(([k, r]) => [k, r.getState()]), commandLog: sim.commandLog, cards: sim.cards, nextCardId: sim.nextCardId, blobs })
  );
  const total = HEADER_BYTES + m.size * 2 + 8 + a.count * AGENT_BYTES + 4 + json.length;
  const buf = new ArrayBuffer(total);
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  let o = 0;
  const u32 = (v: number) => (dv.setUint32(o, v, true), (o += 4));
  const f64 = (v: number) => (dv.setFloat64(o, v, true), (o += 8));

  u32(MAGIC);
  u32(SAVE_VERSION);
  u32(m.w);
  u32(m.h);
  u32(m.d);
  f64(sim.seed);
  f64(sim.tick);
  u32(m.version >>> 0);
  f64(sim.stock.stone);
  f64(sim.stock.ore);
  f64(sim.stock.food);
  u8.set(m.tiles, o);
  o += m.size;
  u8.set(m.marks, o);
  o += m.size;
  u32(a.count);
  u32(a.alive);
  for (let i = 0; i < a.count; i++) {
    dv.setUint8(o, a.tier[i]);
    dv.setUint8(o + 1, a.activity[i]);
    dv.setInt32(o + 2, a.pos[i], true);
    dv.setUint8(o + 6, a.hunger[i]);
    dv.setUint8(o + 7, a.fatigue[i]);
    dv.setUint16(o + 8, a.progress[i], true);
    dv.setInt32(o + 10, a.nameId[i], true);
    o += AGENT_BYTES;
  }
  u32(json.length);
  u8.set(json, o);
  return buf;
}

/** Lee solo la cabecera (para validar antes de crear la simulación). Lanza Error si no es una partida válida. */
export function readHeader(buf: ArrayBuffer): SaveHeader {
  if (buf.byteLength < HEADER_BYTES) throw new LoadError("El archivo no es una partida de Colonia Enana.");
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== MAGIC) throw new LoadError("El archivo no es una partida de Colonia Enana.");
  const version = dv.getUint32(4, true);
  if (version !== SAVE_VERSION) throw new LoadError(`La partida es de otra versión del juego (${version}); esta usa la ${SAVE_VERSION}.`);
  return {
    version,
    w: dv.getUint32(8, true),
    h: dv.getUint32(12, true),
    d: dv.getUint32(16, true),
    seed: dv.getFloat64(20, true),
    tick: dv.getFloat64(28, true),
  };
}

/**
 * Construye una simulación a partir de una partida guardada.
 * Llamar ANTES de registerSystems(sim), para que los sistemas vean el estado restaurado.
 */
export function loadSim(buf: ArrayBuffer): Sim {
  try {
    return readSim(buf);
  } catch (err) {
    throw friendlyLoadError(err);
  }
}

function readSim(buf: ArrayBuffer): Sim {
  const hd = readHeader(buf);
  const size = hd.w * hd.h * hd.d;
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  let o = HEADER_BYTES - 8 * 3 - 4;
  const mapVersion = dv.getUint32(o, true);
  o += 4;
  const stone = dv.getFloat64(o, true);
  const ore = dv.getFloat64(o + 8, true);
  const food = dv.getFloat64(o + 16, true);
  o += 24;
  if (buf.byteLength < o + size * 2 + 8) throw new LoadError(DAMAGED_SAVE);
  const tiles = u8.subarray(o, o + size);
  o += size;
  const marks = u8.subarray(o, o + size);
  o += size;
  const count = dv.getUint32(o, true);
  const alive = dv.getUint32(o + 4, true);
  o += 8;
  if (buf.byteLength < o + count * AGENT_BYTES + 4) throw new LoadError(DAMAGED_SAVE);
  const agents = new Agents(Math.max(64, count * 2));
  for (let i = 0; i < count; i++) {
    const tier = dv.getUint8(o);
    let act = dv.getUint8(o + 1);
    agents.tier[i] = tier;
    // Sin trabajo tras cargar: quien caminaba o trabajaba vuelve a reposo.
    if (act === Activity.Walking || act === Activity.Working) act = Activity.Idle;
    agents.activity[i] = act;
    agents.pos[i] = dv.getInt32(o + 2, true);
    agents.hunger[i] = dv.getUint8(o + 6);
    agents.fatigue[i] = dv.getUint8(o + 7);
    agents.progress[i] = 0;
    agents.nameId[i] = dv.getInt32(o + 10, true);
    agents.job[i] = -1;
    o += AGENT_BYTES;
  }
  agents.count = count;
  agents.alive = alive;
  const jlen = dv.getUint32(o, true);
  o += 4;
  const { names, log, rngs, commandLog, cards, nextCardId, blobs } = JSON.parse(new TextDecoder().decode(u8.subarray(o, o + jlen))) as {
    names: string[];
    log: string[];
    rngs: [string, number[]][];
    commandLog?: Sim["commandLog"];
    cards?: Sim["cards"];
    nextCardId?: number;
    blobs?: Record<string, string>;
  };

  const sim = restoreSimAdapter({
    w: hd.w,
    h: hd.h,
    d: hd.d,
    seed: hd.seed,
    tick: hd.tick,
    mapVersion,
    tiles,
    marks,
    agents,
    names,
    log,
    rngs,
    stock: { stone, ore, food },
  });
  sim.commandLog = commandLog ?? [];
  sim.cards = cards ?? [];
  sim.nextCardId = Math.max(nextCardId ?? 1, ...sim.cards.map((c) => c.id + 1));
  sim.restoreBlobs = {};
  for (const [k, v] of Object.entries(blobs ?? {})) sim.restoreBlobs[k] = fromBase64(v);
  return sim;
}

function toBase64(buf: ArrayBuffer): string {
  const u = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(b64: string): ArrayBuffer {
  const s = atob(b64);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u.buffer;
}

export interface SimRestoreData {
  w: number;
  h: number;
  d: number;
  seed: number;
  tick: number;
  mapVersion: number;
  tiles: Uint8Array;
  marks: Uint8Array;
  agents: Agents;
  names: string[];
  log: string[];
  /** Estado de cada flujo de azar (nombre, 4 palabras de xoshiro128**). */
  rngs: [string, number[]][];
  stock: { stone: number; ore: number; food: number };
}

/**
 * ===================== ADAPTADOR: cablear con src/core/sim.ts =====================
 * Hoy `Sim` siempre genera un mapa nuevo y sus campos `map`/`agents` son readonly.
 * Cambio mínimo propuesto en sim.ts:
 *
 *   export interface SimOptions { ...; restore?: SimRestoreData }
 *   constructor(opts) {
 *     if (opts.restore) {
 *       const r = opts.restore;
 *       this.seed = r.seed;
 *       this.map = new GameMap(r.w, r.h, r.d); this.map.tiles.set(r.tiles); this.map.marks.set(r.marks);
 *       this.map.version = r.mapVersion;
 *       this.agents = r.agents; this.agents.rebuildFreeList();   // agents.ts: freeList = ranuras Tier.Free
 *       this.names.push(...r.names); Object.assign(this.stock, r.stock);
 *       this.tick = r.tick; this.log = r.log.slice();
 *       for (const [k, st] of r.rngs) this.stream(k).setState(st);  // azar exacto, sin re-sembrar
 *       return;                                                   // sin generación ni colonos nuevos
 *     }
 *     ...
 *   }
 *
 * Cuando exista, reemplazar el cuerpo de esta función por `return new Sim({ restore: r });`.
 *
 * Mientras tanto, la versión de abajo funciona con la API actual SIN reemplazar campos readonly:
 * crea una Sim de las mismas dimensiones y 0 colonos (genera un mapa que se sobrescribe, costo
 * de unos ms) y copia el contenido en los arreglos existentes; el estado de cada flujo de azar
 * se restaura exacto con stream(nombre).setState(). Limitación: la lista de ranuras libres de
 * Agents (privada) se reconstruye con un cast. Se guardan todos los flujos de sim.rngs, así que
 * los creados al generar el mapa de relleno quedan sobrescritos con el estado guardado.
 * ==================================================================================
 */
export function restoreSimAdapter(r: SimRestoreData): Sim {
  const sim = new Sim({ w: r.w, h: r.h, d: r.d, seed: r.seed, colonists: 0 });
  sim.map.tiles.set(r.tiles);
  sim.map.marks.set(r.marks);
  sim.map.version = r.mapVersion + 1; // distinto del generado: invalida cachés
  const dst = sim.agents;
  const src = r.agents;
  dst.capacity = src.capacity;
  dst.tier = src.tier;
  dst.activity = src.activity;
  dst.pos = src.pos;
  dst.hunger = src.hunger;
  dst.fatigue = src.fatigue;
  dst.job = src.job;
  dst.progress = src.progress;
  dst.nameId = src.nameId;
  dst.count = src.count;
  dst.alive = src.alive;
  const free: number[] = [];
  for (let i = src.count - 1; i >= 0; i--) if (src.tier[i] === Tier.Free) free.push(i);
  (dst as unknown as { freeList: number[] }).freeList = free;
  sim.names.length = 0;
  sim.names.push(...r.names);
  Object.assign(sim.stock, r.stock);
  sim.tick = r.tick;
  sim.log = r.log.slice();
  for (const [k, st] of r.rngs) sim.stream(k).setState(st);
  return sim;
}
