/**
 * Guardado binario de la partida completa (mapa, colonos, nombres, reservas, tick, semilla, registro).
 *
 * Formato v5 (little-endian; AUD4-05):
 *   cabecera: u32 magia "CENA" · u32 versión · u32 w · u32 h · u32 d · f64 semilla · f64 tick · u32 versión del mapa
 *             f64 piedra · f64 mineral · f64 comida
 *   u32 versión del generador local (worldgen.ts, LOCAL_GEN_VERSION) · u32 largo del cuerpo sin comprimir
 *   cuerpo, comprimido con DEFLATE crudo (deflate.ts):
 *     u8[w*h*d] casillas · u8[w*h*d] marcas
 *     materiales: varint n · n × (varint salto de índice, u8 material): solo donde difieren del mapa que genera
 *       `generateMap(semilla, lugar)` (árboles talados, eventos); el resto se rehace al cargar
 *     u32 count · u32 alive · por colono: u8 tier, u8 actividad, i32 pos, u8 hambre, u8 cansancio, u16 progreso, i32 nombre
 *     u32 bytes + JSON UTF-8 { names, log, rngs: [nombre, [4 × u32]][], commandLog, cards, nextCardId }
 *     u32 n · n × (u32 largo + nombre UTF-8, u32 largo + bytes): bloques de los módulos (sim.saveHooks)
 *
 * v4 (se sigue leyendo): sin comprimir; tras la cabecera, casillas, marcas y la capa de materiales entera, colonos y el
 * JSON con los bloques en base64 (`blobs`). v3: como la v4 sin materiales ni bloque "sitio": los materiales salen
 * del generador con DEFAULT_SITE y se corrigen según el tipo de casilla guardado (AUD4-02).
 *
 * Si el generador local cambió desde que se guardó una v5, los materiales se rehacen con el actual y se corrigen
 * igual que en la v3: la partida carga y sigue, con la piedra que da el generador nuevo donde no se tocó.
 *
 * Los trabajos (`job`), caminos, esperas y demás estado de los sistemas van en el bloque "vivo" (src/core/vivo.ts,
 * decisión "Guardar a mitad y seguir = no guardar"): al cargar se restauran tal cual y la partida sigue igual que si
 * no se hubiera guardado. Una partida sin ese bloque (anterior) se carga como antes: los colonos vivos quedan sin
 * trabajo y en reposo.
 *
 * Si cambia el formato, sube SAVE_VERSION. Se leen también las de MIN_SAVE_VERSION en adelante.
 */
import { Sim } from "./sim";
import { Activity, Agents } from "./agents";
import { GameMap } from "./map";
import { LOCAL_GEN_VERSION, generateMap, repairMaterials } from "./worldgen";
import { SITE_BLOB, decodeSiteBlob } from "./lugar";
import { DEFAULT_SITE, type SiteParams } from "./world/site";
import { DEFLATE_CODEC, type SaveCodec } from "./deflate";

export const SAVE_VERSION = 5;
/** La versión más vieja que todavía se puede leer. */
export const MIN_SAVE_VERSION = 3;

/** Mensaje para el jugador cuando una partida no se puede leer (REV-P2: nada de "Unterminated string in JSON…"). */
export const DAMAGED_SAVE = "El archivo está dañado o incompleto.";
/** Mensaje para una partida guardada con una versión más nueva del juego (un bloque de un formato que esta no conoce). */
export const NEWER_SAVE = "Esta partida se guardó con una versión más nueva del juego. Recarga la página para actualizar.";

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
/** v5: tras la cabecera, versión del generador local y largo del cuerpo sin comprimir. */
const V5_EXTRA = 4 + 4;
/** Tope del cuerpo sin comprimir (un archivo dañado no pide memoria sin fin). */
const MAX_BODY = 1 << 28;

/** Compresor del cuerpo v5 (DEFLATE crudo; ver deflate.ts). */
const codec: SaveCodec = DEFLATE_CODEC;

/**
 * Materiales del mapa recién generado de cada partida (semilla, lugar y tamaño no cambian en una Sim): el guardado v5
 * solo escribe las casillas cuyo material difiere de este (árboles talados, eventos). Se genera una vez por Sim.
 */
const baseMats = new WeakMap<Sim, Uint8Array>();
function baseMatsOf(sim: Sim): Uint8Array {
  let b = baseMats.get(sim);
  if (!b) {
    const m = sim.map;
    b = generateMap(m.w, m.h, m.d, sim.seed, sim.site).mats;
    baseMats.set(sim, b);
  }
  return b;
}

/** Bytes que crecen solos (cuerpo del guardado v5). */
class ByteWriter {
  buf = new Uint8Array(1 << 18);
  len = 0;
  private room(n: number): void {
    if (this.len + n <= this.buf.length) return;
    let size = this.buf.length * 2;
    while (size < this.len + n) size *= 2;
    const nb = new Uint8Array(size);
    nb.set(this.buf.subarray(0, this.len));
    this.buf = nb;
  }
  u8(v: number): void {
    this.room(1);
    this.buf[this.len++] = v;
  }
  u32(v: number): void {
    this.room(4);
    new DataView(this.buf.buffer).setUint32(this.len, v >>> 0, true);
    this.len += 4;
  }
  /** Entero sin signo de largo variable (7 bits por byte). */
  varint(v: number): void {
    while (v >= 0x80) {
      this.u8((v & 0x7f) | 0x80);
      v >>>= 7;
    }
    this.u8(v);
  }
  bytes(b: Uint8Array): void {
    this.room(b.length);
    this.buf.set(b, this.len);
    this.len += b.length;
  }
}

class ByteReader {
  o = 0;
  private dv: DataView;
  constructor(readonly u8: Uint8Array) {
    this.dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  }
  private need(n: number): void {
    if (this.o + n > this.u8.length) throw new LoadError(DAMAGED_SAVE, "cuerpo corto");
  }
  u8v(): number {
    this.need(1);
    return this.u8[this.o++];
  }
  u32(): number {
    this.need(4);
    const v = this.dv.getUint32(this.o, true);
    this.o += 4;
    return v;
  }
  varint(): number {
    let v = 0;
    for (let shift = 0; shift < 35; shift += 7) {
      const b = this.u8v();
      v += (b & 0x7f) * 2 ** shift;
      if (b < 0x80) return v;
    }
    throw new LoadError(DAMAGED_SAVE, "varint dañado");
  }
  bytes(n: number): Uint8Array {
    this.need(n);
    const b = this.u8.subarray(this.o, this.o + n);
    this.o += n;
    return b;
  }
}

function writeAgents(a: Agents, dv: DataView, o: number): number {
  dv.setUint32(o, a.count, true);
  dv.setUint32(o + 4, a.alive, true);
  o += 8;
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
  return o;
}

function readAgents(dv: DataView, o: number, end: number): { agents: Agents; o: number } {
  if (end < o + 8) throw new LoadError(DAMAGED_SAVE);
  const count = dv.getUint32(o, true);
  const alive = dv.getUint32(o + 4, true);
  o += 8;
  if (end < o + count * AGENT_BYTES) throw new LoadError(DAMAGED_SAVE);
  const agents = new Agents(Math.max(64, count * 2));
  for (let i = 0; i < count; i++) {
    agents.tier[i] = dv.getUint8(o);
    let act = dv.getUint8(o + 1);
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
  return { agents, o };
}

function writeHeader(dv: DataView, sim: Sim): number {
  const m = sim.map;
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
  return o;
}

export function saveSim(sim: Sim): ArrayBuffer {
  const m = sim.map;
  const a = sim.agents;
  const json = new TextEncoder().encode(
    JSON.stringify({ names: sim.names, log: sim.log, rngs: [...sim.rngs].map(([k, r]) => [k, r.getState()]), commandLog: sim.commandLog, cards: sim.cards, nextCardId: sim.nextCardId }),
  );
  const body = new ByteWriter();
  body.bytes(m.tiles);
  body.bytes(m.marks);
  // Materiales: solo lo que difiere del mapa recién generado (índice relativo al anterior y material).
  const base = baseMatsOf(sim);
  const mats = m.mats;
  let nd = 0;
  for (let i = 0; i < m.size; i++) if (mats[i] !== base[i]) nd++;
  body.varint(nd);
  for (let i = 0, last = 0; i < m.size; i++)
    if (mats[i] !== base[i]) {
      body.varint(i - last);
      body.u8(mats[i]);
      last = i;
    }
  const agentBuf = new Uint8Array(8 + a.count * AGENT_BYTES);
  writeAgents(a, new DataView(agentBuf.buffer), 0);
  body.bytes(agentBuf);
  body.u32(json.length);
  body.bytes(json);
  // Bloques de los módulos, en binario (antes, base64 dentro del JSON: un tercio más).
  const keys = [...sim.saveHooks.keys()];
  body.u32(keys.length);
  const enc = new TextEncoder();
  for (const k of keys) {
    const name = enc.encode(k);
    const blob = new Uint8Array(sim.saveHooks.get(k)!());
    body.u32(name.length);
    body.bytes(name);
    body.u32(blob.length);
    body.bytes(blob);
  }
  const packed = codec.compress(body.buf.subarray(0, body.len));
  const buf = new ArrayBuffer(HEADER_BYTES + V5_EXTRA + packed.length);
  const dv = new DataView(buf);
  let o = writeHeader(dv, sim);
  dv.setUint32(o, LOCAL_GEN_VERSION, true);
  dv.setUint32(o + 4, body.len, true);
  o += V5_EXTRA;
  new Uint8Array(buf).set(packed, o);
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

/** Lo que hay en una partida además de la cabecera, en cualquier versión. */
interface Parsed {
  mapVersion: number;
  stock: { stone: number; ore: number; food: number };
  tiles: Uint8Array;
  marks: Uint8Array;
  agents: Agents;
  meta: {
    names: string[];
    log: string[];
    rngs: [string, number[]][];
    commandLog?: Sim["commandLog"];
    cards?: Sim["cards"];
    nextCardId?: number;
  };
  blobs: Record<string, ArrayBuffer>;
  /** Materiales: la capa entera (v4), las diferencias con el mapa generado (v5) o nada (v3). */
  mats?: Uint8Array;
  diff?: [number, number][];
  /** Versión del generador local con que se guardó (v5); 0 en v3 y v4 (no se usa: v4 trae la capa entera). */
  gen: number;
}

function readSim(buf: ArrayBuffer): Sim {
  const hd = readHeader(buf);
  const size = hd.w * hd.h * hd.d;
  if (!(size > 0) || size > MAX_BODY) throw new LoadError(DAMAGED_SAVE, "tamaño del mapa");
  const p = hd.version >= 5 ? parseV5(buf, size) : parseOld(buf, size, hd.version);

  // El lugar (fase 4) se lee antes de crear la Sim: lo necesita el constructor. Sin bloque: DEFAULT_SITE.
  const siteBuf = p.blobs[SITE_BLOB];
  const place = siteBuf ? decodeSiteBlob(siteBuf) : undefined;
  delete p.blobs[SITE_BLOB];
  const { mats, base } = materialsFor(hd, p, place?.site ?? DEFAULT_SITE);

  const sim = new Sim({
    restore: {
      w: hd.w, h: hd.h, d: hd.d, seed: hd.seed, tick: hd.tick, mapVersion: p.mapVersion, tiles: p.tiles, marks: p.marks, mats, agents: p.agents,
      names: p.meta.names, log: p.meta.log, rngs: p.meta.rngs, stock: p.stock, site: place?.site, mined: place?.mined,
    },
  });
  if (base) baseMats.set(sim, base);

  sim.commandLog = p.meta.commandLog ?? [];
  sim.cards = p.meta.cards ?? [];
  sim.nextCardId = Math.max(p.meta.nextCardId ?? 1, ...sim.cards.map((c) => c.id + 1));
  sim.restoreBlobs = p.blobs;
  return sim;
}

/**
 * Capa de materiales de una partida cargada. v4: la guardada. v5: la del mapa generado con la semilla y el lugar,
 * más las diferencias guardadas. v3 y v5 de otra versión del generador: la del generador actual, corregida según el
 * tipo de casilla guardado (AUD4-02: sin árboles donde la partida tiene suelo abierto). En todas, ninguna planta
 * leñosa queda fuera de la tierra (partidas v4 guardadas después de cargar una v3 con árboles fantasma).
 */
function materialsFor(hd: SaveHeader, p: Parsed, site: SiteParams): { mats: Uint8Array; base: Uint8Array | null } {
  const m = new GameMap(hd.w, hd.h, hd.d);
  m.tiles.set(p.tiles);
  let gen: GameMap | null = null;
  if (p.mats) m.mats.set(p.mats);
  else {
    gen = generateMap(hd.w, hd.h, hd.d, hd.seed, site);
    m.mats.set(gen.mats);
    for (const [i, mat] of p.diff ?? []) m.mats[i] = mat;
  }
  const same = !!gen && p.gen === LOCAL_GEN_VERSION;
  // Con el mismo generador, `gen` tiene los mismos tipos de casilla de origen; si no, se corrige contra él.
  repairMaterials(m, gen && !same ? gen : m, hd.seed, site);
  // El mapa generado sirve de base para el próximo guardado (no se genera de nuevo).
  return { mats: m.mats, base: same ? gen!.mats : null };
}

/** v5: cabecera, versión del generador, largo del cuerpo y cuerpo comprimido. */
function parseV5(buf: ArrayBuffer, size: number): Parsed {
  const dv = new DataView(buf);
  const { mapVersion, stock } = readStock(dv);
  if (buf.byteLength < HEADER_BYTES + V5_EXTRA) throw new LoadError(DAMAGED_SAVE);
  const gen = dv.getUint32(HEADER_BYTES, true);
  const rawLen = dv.getUint32(HEADER_BYTES + 4, true);
  if (rawLen > MAX_BODY) throw new LoadError(DAMAGED_SAVE, "cuerpo demasiado grande");
  const body = codec.decompress(new Uint8Array(buf, HEADER_BYTES + V5_EXTRA));
  if (body.length !== rawLen) throw new LoadError(DAMAGED_SAVE, "largo del cuerpo");
  const r = new ByteReader(body);
  const tiles = r.bytes(size);
  const marks = r.bytes(size);
  const nd = r.varint();
  if (nd > size) throw new LoadError(DAMAGED_SAVE, "materiales");
  const diff: [number, number][] = [];
  for (let k = 0, i = 0; k < nd; k++) {
    i += r.varint();
    const mat = r.u8v();
    if (i >= size) throw new LoadError(DAMAGED_SAVE, "materiales fuera del mapa");
    diff.push([i, mat]);
  }
  const bdv = new DataView(body.buffer, body.byteOffset, body.byteLength);
  const ag = readAgents(bdv, r.o, body.length);
  r.o = ag.o;
  const jlen = r.u32();
  const meta = JSON.parse(new TextDecoder().decode(r.bytes(jlen))) as Parsed["meta"];
  const nb = r.u32();
  const blobs: Record<string, ArrayBuffer> = {};
  const dec = new TextDecoder();
  for (let k = 0; k < nb; k++) {
    const name = dec.decode(r.bytes(r.u32()));
    const b = r.bytes(r.u32());
    blobs[name] = b.slice().buffer;
  }
  return { mapVersion, stock, tiles, marks, agents: ag.agents, meta, blobs, diff, gen };
}

function readStock(dv: DataView): { mapVersion: number; stock: Parsed["stock"] } {
  let o = HEADER_BYTES - 8 * 3 - 4;
  const mapVersion = dv.getUint32(o, true);
  o += 4;
  return { mapVersion, stock: { stone: dv.getFloat64(o, true), ore: dv.getFloat64(o + 8, true), food: dv.getFloat64(o + 16, true) } };
}

/** v3 y v4: capas sin comprimir (v4 con materiales), colonos y JSON con los bloques en base64. */
function parseOld(buf: ArrayBuffer, size: number, version: number): Parsed {
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  const { mapVersion, stock } = readStock(dv);
  let o = HEADER_BYTES;
  const layers = version >= 4 ? 3 : 2;
  if (buf.byteLength < o + size * layers + 8) throw new LoadError(DAMAGED_SAVE);
  const tiles = u8.subarray(o, o + size);
  o += size;
  const marks = u8.subarray(o, o + size);
  o += size;
  let mats: Uint8Array | undefined;
  if (layers === 3) {
    mats = u8.subarray(o, o + size);
    o += size;
  }
  const ag = readAgents(dv, o, buf.byteLength);
  o = ag.o;
  if (buf.byteLength < o + 4) throw new LoadError(DAMAGED_SAVE);
  const jlen = dv.getUint32(o, true);
  o += 4;
  const { blobs: b64, ...meta } = JSON.parse(new TextDecoder().decode(u8.subarray(o, o + jlen))) as Parsed["meta"] & { blobs?: Record<string, string> };
  const blobs: Record<string, ArrayBuffer> = {};
  for (const [k, v] of Object.entries(b64 ?? {})) blobs[k] = fromBase64(v);
  return { mapVersion, stock, tiles, marks, agents: ag.agents, meta, blobs, mats, gen: 0 };
}

function fromBase64(b64: string): ArrayBuffer {
  const s = atob(b64);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u.buffer;
}
