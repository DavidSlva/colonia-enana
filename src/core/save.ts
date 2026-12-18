/**
 * Guardado binario de la partida completa (mapa, colonos, nombres, reservas, tick, semilla, registro).
 *
 * Formato (little-endian), versión SAVE_VERSION:
 *   u32 magia "CENA" · u32 versión · u32 w · u32 h · u32 d · f64 semilla · f64 tick · u32 versión del mapa
 *   f64 piedra · f64 mineral · f64 comida
 *   u8[w*h*d] casillas · u8[w*h*d] marcas · u8[w*h*d] materiales (v4, fase 4: GameMap.mats)
 *   u32 count · u32 alive · por colono: u8 tier, u8 actividad, i32 pos, u8 hambre, u8 cansancio, u16 progreso, i32 nombre
 *   u32 bytes + JSON UTF-8 { names, log, rngs: [nombre, [4 × u32]][], commandLog, cards, nextCardId, blobs: { módulo: base64 } }
 *   (v3: cartas pendientes y el contador de ids de carta; bloque "eventos" del director y los encargos)
 *   (estado exacto de cada flujo de azar, registro de órdenes y bloques de módulos de sim.saveHooks)
 *
 * Los trabajos (`job`), caminos, esperas y demás estado de los sistemas van en el bloque "vivo" (src/core/vivo.ts,
 * decisión "Guardar a mitad y seguir = no guardar"): al cargar se restauran tal cual y la partida sigue igual que si
 * no se hubiera guardado. Una partida sin ese bloque (anterior) se carga como antes: los colonos vivos quedan sin
 * trabajo y en reposo.
 *
 * Si cambia el formato, sube SAVE_VERSION. Se leen también las de MIN_SAVE_VERSION en adelante: una partida v3 no
 * tiene materiales (se rehacen con el mapa original de su semilla, DEFAULT_SITE) ni bloque "sitio" (DEFAULT_SITE).
 */
import { Sim } from "./sim";
import { Activity, Agents } from "./agents";
import { generateMap } from "./worldgen";
import { SITE_BLOB, decodeSiteBlob } from "./lugar";

export const SAVE_VERSION = 4;
/** La versión más vieja que todavía se puede leer. */
export const MIN_SAVE_VERSION = 3;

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
  const total = HEADER_BYTES + m.size * 3 + 8 + a.count * AGENT_BYTES + 4 + json.length;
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
  u8.set(m.mats, o);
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
  if (version < MIN_SAVE_VERSION || version > SAVE_VERSION) throw new LoadError(`La partida es de otra versión del juego (${version}); esta usa la ${SAVE_VERSION}.`);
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
  const layers = hd.version >= 4 ? 3 : 2;
  if (buf.byteLength < o + size * layers + 8) throw new LoadError(DAMAGED_SAVE);
  const tiles = u8.subarray(o, o + size);
  o += size;
  const marks = u8.subarray(o, o + size);
  o += size;
  let mats: Uint8Array;
  if (layers === 3) {
    mats = u8.subarray(o, o + size);
    o += size;
  } else mats = generateMap(hd.w, hd.h, hd.d, hd.seed).mats; // v3: la piedra del mapa original de la semilla
  const count = dv.getUint32(o, true);
  const alive = dv.getUint32(o + 4, true);
  o += 8;
  if (buf.byteLength < o + count * AGENT_BYTES + 4) throw new LoadError(DAMAGED_SAVE);
  const agents = new Agents(Math.max(64, count * 2));
  for (let i = 0; i < count; i++) {
    const tier = dv.getUint8(o);
    let act = dv.getUint8(o + 1);
    agents.tier[i] = tier;
    // Sin trabajo tras cargar (partidas sin bloque "vivo"; con él, vivo.ts restaura trabajo, actividad y progreso).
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

  // El lugar (fase 4) se lee antes de crear la Sim: lo necesita el constructor. Sin bloque: DEFAULT_SITE.
  const siteB64 = blobs?.[SITE_BLOB];
  const place = siteB64 ? decodeSiteBlob(fromBase64(siteB64)) : undefined;
  if (blobs) delete blobs[SITE_BLOB];

  const sim = new Sim({
    restore: {
      w: hd.w, h: hd.h, d: hd.d, seed: hd.seed, tick: hd.tick, mapVersion, tiles, marks, mats, agents, names, log, rngs,
      stock: { stone, ore, food }, site: place?.site, mined: place?.mined,
    },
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
