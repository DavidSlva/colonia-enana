/**
 * Guardado binario de la partida completa (mapa, colonos, nombres, reservas, tick, semilla, registro).
 *
 * Formato v6, por partes (fase 6c-3, decisión "Guardado v6 por partes" en docs/decisiones.md), little-endian:
 *   cabecera: la misma de la v5 (con versión 6) · u32 versión del generador local · u32 número de partes
 *   partes, cada una: u16 largo + nombre UTF-8 · u32 largo sin comprimir · u32 largo comprimido · bytes (DEFLATE crudo)
 *     "agentes": los colonos (como en la v5) · "meta": el JSON de la v5 · "b:<bloque>": cada bloque de sim.saveHooks
 *     "m:<barrio>": los bloques de 16 × 16 × 1 casillas del barrio (4 × 4 bloques de un nivel) que difieren del mapa
 *       que genera `generateMap(semilla, lugar)` o tienen marcas. Por bloque: u8 bloque dentro del barrio, u8 qué trae
 *       (1 casillas, 2 marcas, 4 materiales) y, por cada cosa, una casilla por byte en el orden del bloque (casillas y
 *       materiales en XOR con el mapa generado: casi todo cero). Un bloque que nadie tocó no se guarda: se rehace de
 *       la semilla. Un barrio sin bloques tocados no tiene parte.
 *   Una parte que pasa de PART_CHUNK_MIN bytes se corta en trozos por su contenido (`chunkCuts`, como rsync): varias
 *   partes seguidas con el mismo nombre se juntan al leer. Así un cambio chico (un día de una ciudad dormida dentro del
 *   bloque "ciudades") cambia uno o dos trozos y no la parte entera, y el autoguardado del teléfono (client/storage.ts)
 *   escribe solo las partes cuyo contenido cambió (`saveParts`).
 *   Con la v6, el generador local de una partida tiene que seguir existiendo: si cambias worldgen.ts, sube
 *   LOCAL_GEN_VERSION y conserva el anterior (los bloques no tocados salen de él al cargar).
 *
 * v5 (se sigue leyendo; AUD4-05):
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
import { Sim, type SimRestoreData } from "./sim";
import { Activity, Agents } from "./agents";
import { GameMap, MARCAS_BLOB } from "./map";
import { LOCAL_GEN_VERSION, MISMO_GEN, generateMap, repairMaterials } from "./worldgen";
import { cavernasHondas } from "./worldgen-hondo";
import { mapaBaseAncho, naceDe, naceDelBlob, ponerNace } from "./marco/afuera";
import { NIVELES_HOY } from "../content/hondo";
import { SITE_BLOB, decodeSiteBlob } from "./lugar";
import { DEFAULT_SITE, type SiteParams } from "./world/site";
import { DEFLATE_CODEC, type SaveCodec } from "./deflate";
import { saveParts, SAVE_HEAD_BYTES } from "./partes";
export { saveParts, joinSaveParts, type SavePart } from "./partes";

export const SAVE_VERSION = 6;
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
/** v6: tras la cabecera, versión del generador local y número de partes (partes.ts: SAVE_HEAD_BYTES en total). */
const V6_EXTRA = 4 + 4;
if (HEADER_BYTES + V6_EXTRA !== SAVE_HEAD_BYTES) throw new Error("save.ts y partes.ts no están de acuerdo en la cabecera");
/** Tope del cuerpo sin comprimir (un archivo dañado no pide memoria sin fin). */
const MAX_BODY = 1 << 28;

/** Compresor del cuerpo v5 (DEFLATE crudo; ver deflate.ts). */
const codec: SaveCodec = DEFLATE_CODEC;

/**
 * Casillas y materiales del mapa recién generado de cada partida (semilla, lugar y tamaño no cambian en una Sim): el
 * guardado v6 solo escribe los bloques que difieren de este. Se genera una vez por Sim (o lo deja la carga).
 */
interface BaseMap {
  tiles: Uint8Array;
  mats: Uint8Array;
}
const baseMaps = new WeakMap<Sim, BaseMap>();
function baseOf(sim: Sim): BaseMap {
  let b = baseMaps.get(sim);
  // Fase 6c-3: si el mapa creció hacia abajo o a lo ancho (src/core/marco), la base se rehace con el tamaño nuevo
  // (lo nacido más lo de afuera, `mapaBaseAncho`).
  if (!b || b.tiles.length !== sim.map.size) {
    const m = sim.map;
    const [w0, h0] = naceDe(sim);
    const g = mapaBaseAncho(m.w, m.h, m.d, w0, h0, sim.seed, sim.site);
    b = { tiles: g.tiles, mats: g.mats };
    baseMaps.set(sim, b);
  }
  return b;
}

/** Lado del bloque del mapa, en casillas (el de la conectividad de path/ y el de Dwarf Fortress). */
export const MAP_BLOCK = 16;
/** Lado del barrio de una parte del mapa, en bloques (un barrio es 64 × 64 casillas de un nivel). */
export const PART_BARRIO = 4;
/** Una parte más larga que esto (sin comprimir) se corta en trozos por su contenido. */
export const PART_CHUNK_MIN = 32 * 1024;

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

/**
 * Colonos de la v6, por columnas (tier, actividad, casilla, hambre, cansancio, progreso, nombre): lo que casi no
 * cambia (tier y nombre) queda en trozos iguales de un autoguardado al siguiente.
 */
function agentColumns(a: Agents): Uint8Array {
  const n = a.count;
  const out = new Uint8Array(8 + n * AGENT_BYTES);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, n, true);
  dv.setUint32(4, a.alive, true);
  let o = 8;
  for (let i = 0; i < n; i++) out[o++] = a.tier[i];
  for (let i = 0; i < n; i++) dv.setInt32(o + 4 * i, a.nameId[i], true);
  o += 4 * n;
  for (let i = 0; i < n; i++) out[o++] = a.activity[i];
  for (let i = 0; i < n; i++) dv.setInt32(o + 4 * i, a.pos[i], true);
  o += 4 * n;
  for (let i = 0; i < n; i++) out[o++] = a.hunger[i];
  for (let i = 0; i < n; i++) out[o++] = a.fatigue[i];
  for (let i = 0; i < n; i++) dv.setUint16(o + 2 * i, a.progress[i], true);
  return out;
}

function readAgentColumns(b: Uint8Array): Agents {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 8) throw new LoadError(DAMAGED_SAVE);
  const n = dv.getUint32(0, true);
  const alive = dv.getUint32(4, true);
  if (b.length !== 8 + n * AGENT_BYTES || alive > n) throw new LoadError(DAMAGED_SAVE, "colonos");
  const agents = new Agents(Math.max(64, n * 2));
  let o = 8;
  for (let i = 0; i < n; i++) agents.tier[i] = b[o++];
  for (let i = 0; i < n; i++) agents.nameId[i] = dv.getInt32(o + 4 * i, true);
  o += 4 * n;
  for (let i = 0; i < n; i++) {
    let act = b[o++];
    // Sin trabajo tras cargar (vivo.ts restaura trabajo, actividad y progreso; partidas sin ese bloque quedan en reposo).
    if (act === Activity.Walking || act === Activity.Working) act = Activity.Idle;
    agents.activity[i] = act;
  }
  for (let i = 0; i < n; i++) agents.pos[i] = dv.getInt32(o + 4 * i, true);
  o += 4 * n;
  for (let i = 0; i < n; i++) agents.hunger[i] = b[o++];
  for (let i = 0; i < n; i++) agents.fatigue[i] = b[o++];
  for (let i = 0; i < n; i++) {
    agents.progress[i] = 0;
    agents.job[i] = -1;
  }
  agents.count = n;
  agents.alive = alive;
  return agents;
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
  const a = sim.agents;
  const enc = new TextEncoder();
  const parts: [string, Uint8Array][] = [];
  parts.push(["agentes", agentColumns(a)]);
  parts.push([
    "meta",
    enc.encode(JSON.stringify({ names: sim.names, log: sim.log, rngs: [...sim.rngs].map(([k, r]) => [k, r.getState()]), commandLog: sim.commandLog, cards: sim.cards, nextCardId: sim.nextCardId })),
  ]);
  // En orden de nombre, como los recorre stateHash: un bloque que se registra a mitad de partida (los dioses desde MD7)
  // queda en otro lugar del Map al cargar, y guardar y seguir debe dar el mismo archivo.
  for (const k of [...sim.saveHooks.keys()].sort()) parts.push([`b:${k}`, new Uint8Array(sim.saveHooks.get(k)!())]);
  for (const p of mapParts(sim.map, baseOf(sim))) parts.push(p);

  // Cada parte comprimida aparte (y las largas, en trozos): el teléfono reescribe solo las que cambian.
  const packed: { name: Uint8Array; raw: number; data: Uint8Array }[] = [];
  let total = HEADER_BYTES + V6_EXTRA;
  for (const [name, raw] of parts) {
    const nb = enc.encode(name);
    let from = 0;
    for (const to of chunkCuts(raw)) {
      const data = codec.compress(raw.subarray(from, to));
      packed.push({ name: nb, raw: to - from, data });
      total += 2 + nb.length + 8 + data.length;
      from = to;
    }
  }
  const buf = new ArrayBuffer(total);
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  let o = writeHeader(dv, sim);
  dv.setUint32(o, LOCAL_GEN_VERSION, true);
  dv.setUint32(o + 4, packed.length, true);
  o += V6_EXTRA;
  for (const p of packed) {
    dv.setUint16(o, p.name.length, true);
    u8.set(p.name, o + 2);
    o += 2 + p.name.length;
    dv.setUint32(o, p.raw, true);
    dv.setUint32(o + 4, p.data.length, true);
    u8.set(p.data, o + 8);
    o += 8 + p.data.length;
  }
  return buf;
}

/** Qué trae un bloque guardado: casillas, marcas y materiales. */
const B_TILES = 1;
const B_MARKS = 2;
const B_MATS = 4;

/**
 * Las partes "m:<barrio>" del mapa: por cada barrio de PART_BARRIO × PART_BARRIO bloques de un nivel, los bloques que
 * difieren del mapa generado o tienen marcas. Recorre el mapa una vez (unos ms en 192 × 192 × 24).
 */
function mapParts(m: GameMap, base: BaseMap): [string, Uint8Array][] {
  const { w, h, d } = m;
  const BW = Math.ceil(w / MAP_BLOCK);
  const BH = Math.ceil(h / MAP_BLOCK);
  const PW = Math.ceil(BW / PART_BARRIO);
  const PH = Math.ceil(BH / PART_BARRIO);
  const tiles = m.tiles, marks = m.marks, mats = m.mats, bt = base.tiles, bm = base.mats;
  const out: [string, Uint8Array][] = [];
  const wr = new ByteWriter();
  for (let z = 0; z < d; z++)
    for (let py = 0; py < PH; py++)
      for (let px = 0; px < PW; px++) {
        wr.len = 0;
        for (let k = 0; k < PART_BARRIO * PART_BARRIO; k++) {
          const bx = px * PART_BARRIO + (k % PART_BARRIO);
          const by = py * PART_BARRIO + ((k / PART_BARRIO) | 0);
          if (bx >= BW || by >= BH) continue;
          const x0 = bx * MAP_BLOCK, y0 = by * MAP_BLOCK;
          const x1 = Math.min(w, x0 + MAP_BLOCK), y1 = Math.min(h, y0 + MAP_BLOCK);
          let flags = 0;
          for (let y = y0; y < y1 && flags !== 7; y++) {
            const row = (z * h + y) * w;
            for (let i = row + x0; i < row + x1; i++) {
              if (tiles[i] !== bt[i]) flags |= B_TILES;
              if (marks[i] !== 0) flags |= B_MARKS;
              if (mats[i] !== bm[i]) flags |= B_MATS;
            }
          }
          if (!flags) continue;
          wr.u8(k);
          wr.u8(flags);
          for (const f of [B_TILES, B_MARKS, B_MATS]) {
            if (!(flags & f)) continue;
            for (let y = y0; y < y1; y++) {
              const row = (z * h + y) * w;
              for (let i = row + x0; i < row + x1; i++) wr.u8(f === B_TILES ? tiles[i] ^ bt[i] : f === B_MARKS ? marks[i] : mats[i] ^ bm[i]);
            }
          }
        }
        if (wr.len) out.push([`m:${(z * PH + py) * PW + px}`, wr.buf.slice(0, wr.len)]);
      }
  return out;
}

/** Aplica una parte "m:<barrio>" sobre las capas (que ya traen el mapa generado). */
/** `markLayer` es la capa nueva de la carga, no `map.marks` (el GameMap que la copia nace con todas sus pistas en 1). */
function applyMapPart(id: number, raw: Uint8Array, w: number, h: number, d: number, tiles: Uint8Array, markLayer: Uint8Array, mats: Uint8Array): void {
  const BW = Math.ceil(w / MAP_BLOCK);
  const BH = Math.ceil(h / MAP_BLOCK);
  const PW = Math.ceil(BW / PART_BARRIO);
  const PH = Math.ceil(BH / PART_BARRIO);
  if (!(id >= 0 && id < PW * PH * d)) throw new LoadError(DAMAGED_SAVE, `barrio ${id} fuera del mapa`);
  const z = Math.floor(id / (PW * PH));
  const py = Math.floor(id / PW) % PH;
  const px = id % PW;
  const r = new ByteReader(raw);
  while (r.o < raw.length) {
    const k = r.u8v();
    const flags = r.u8v();
    const bx = px * PART_BARRIO + (k % PART_BARRIO);
    const by = py * PART_BARRIO + ((k / PART_BARRIO) | 0);
    if (k >= PART_BARRIO * PART_BARRIO || bx >= BW || by >= BH || !flags || flags > 7) throw new LoadError(DAMAGED_SAVE, "bloque del mapa");
    const x0 = bx * MAP_BLOCK, y0 = by * MAP_BLOCK;
    const x1 = Math.min(w, x0 + MAP_BLOCK), y1 = Math.min(h, y0 + MAP_BLOCK);
    for (const f of [B_TILES, B_MARKS, B_MATS]) {
      if (!(flags & f)) continue;
      const src = r.bytes((x1 - x0) * (y1 - y0));
      let s = 0;
      for (let y = y0; y < y1; y++) {
        const row = (z * h + y) * w;
        for (let i = row + x0; i < row + x1; i++, s++) {
          if (f === B_TILES) tiles[i] ^= src[s];
          else if (f === B_MARKS) markLayer[i] = src[s];
          else mats[i] ^= src[s];
        }
      }
    }
  }
}

/** Tabla del corte por contenido (fija: el mismo archivo en cualquier motor). */
const GEAR = (() => {
  const t = new Uint32Array(256);
  let x = 0x9e3779b9;
  for (let i = 0; i < 256; i++) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    t[i] = x >>> 0;
  }
  return t;
})();

/**
 * Dónde cortar una parte larga en trozos (finales exclusivos; el último es su largo): por su contenido, con un hash
 * rodante, para que insertar o cambiar unos bytes mueva solo uno o dos cortes y los trozos de antes y de después
 * queden iguales. Trozos de 8 KB a 64 KB, unos 16 KB de media. Una parte corta es un solo trozo.
 */
export function chunkCuts(raw: Uint8Array): number[] {
  const n = raw.length;
  if (n <= PART_CHUNK_MIN) return [n];
  const MIN = 2 * 1024, MAX = 16 * 1024, MASK = (1 << 12) - 1;
  const cuts: number[] = [];
  let start = 0;
  let hsh = 0;
  for (let i = 0; i < n; i++) {
    hsh = ((hsh << 1) + GEAR[raw[i]]) >>> 0;
    const len = i + 1 - start;
    if ((len >= MIN && (hsh & MASK) === 0) || len >= MAX) {
      cuts.push(i + 1);
      start = i + 1;
      hsh = 0;
    }
  }
  if (start < n) cuts.push(n);
  return cuts;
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
  if (hd.version >= 6) return readV6(buf, hd, size);
  const p = hd.version >= 5 ? parseV5(buf, size) : parseOld(buf, size, hd.version);

  // El lugar (fase 4) se lee antes de crear la Sim: lo necesita el constructor. Sin bloque: DEFAULT_SITE.
  const place = takeSite(p.blobs);
  const { mats, base } = materialsFor(hd, p, place?.site ?? DEFAULT_SITE);
  return buildSim(hd, p, mats, place, base);
}

function takeSite(blobs: Record<string, ArrayBuffer>): ReturnType<typeof decodeSiteBlob> | undefined {
  const siteBuf = blobs[SITE_BLOB];
  delete blobs[SITE_BLOB];
  return siteBuf ? decodeSiteBlob(siteBuf) : undefined;
}

function buildSim(hd: SaveHeader, p: Omit<Parsed, "gen">, mats: Uint8Array, place: ReturnType<typeof decodeSiteBlob> | undefined, base: BaseMap | null): Sim {
  const sim = new Sim({
    restore: {
      w: hd.w, h: hd.h, d: hd.d, seed: hd.seed, tick: hd.tick, mapVersion: p.mapVersion, tiles: p.tiles, marks: p.marks, mats, agents: p.agents,
      names: p.meta.names, log: p.meta.log, rngs: p.meta.rngs, stock: p.stock, site: place?.site, mined: place?.mined,
    },
  });
  if (base) baseMaps.set(sim, base);
  leerDuenos(sim, p.blobs);

  sim.commandLog = p.meta.commandLog ?? [];
  sim.cards = p.meta.cards ?? [];
  sim.nextCardId = Math.max(p.meta.nextCardId ?? 1, ...sim.cards.map((c) => c.id + 1));
  sim.restoreBlobs = p.blobs;
  return sim;
}

/**
 * v6: las partes (comprimidas una por una; los trozos de una misma parte, seguidos). El mapa sale del generador con la
 * semilla y el lugar, y encima van los bloques guardados: queda exactamente como estaba al guardar.
 */
function readV6(buf: ArrayBuffer, hd: SaveHeader, size: number): Sim {
  const dv = new DataView(buf);
  const { mapVersion, stock } = readStock(dv);
  if (buf.byteLength < HEADER_BYTES + V6_EXTRA) throw new LoadError(DAMAGED_SAVE);
  const gen = dv.getUint32(HEADER_BYTES, true);
  // Fase 8b: la 2 da el mismo mapa que la 3 en un lugar sin ruinas (las partidas de antes no las tienen).
  if (!MISMO_GEN.includes(gen)) throw new LoadError(gen > LOCAL_GEN_VERSION ? NEWER_SAVE : DAMAGED_SAVE, `generador local ${gen}, este usa el ${LOCAL_GEN_VERSION}`);
  const split = saveParts(buf);
  if (!split) throw new LoadError(DAMAGED_SAVE);
  const dec = new TextDecoder();
  // Partes por nombre (los trozos se juntan en orden).
  const byName = new Map<string, Uint8Array[]>();
  let rawTotal = 0;
  for (const p of split.parts) {
    const b = p.bytes;
    const pdv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const nl = pdv.getUint16(0, true);
    const raw = pdv.getUint32(2 + nl, true);
    rawTotal += raw;
    if (raw > MAX_BODY || rawTotal > MAX_BODY) throw new LoadError(DAMAGED_SAVE, "parte demasiado grande");
    const data = codec.decompress(b.subarray(2 + nl + 8));
    if (data.length !== raw) throw new LoadError(DAMAGED_SAVE, `largo de la parte ${p.name}`);
    const list = byName.get(p.name);
    if (list) list.push(data);
    else byName.set(p.name, [data]);
  }
  const whole = (name: string): Uint8Array | undefined => {
    const list = byName.get(name);
    if (!list) return undefined;
    if (list.length === 1) return list[0];
    const out = new Uint8Array(list.reduce((n, c) => n + c.length, 0));
    let o = 0;
    for (const c of list) {
      out.set(c, o);
      o += c.length;
    }
    return out;
  };
  const ag = whole("agentes");
  const metaRaw = whole("meta");
  if (!ag || !metaRaw) throw new LoadError(DAMAGED_SAVE, "faltan colonos o meta");
  const agents = readAgentColumns(ag);
  const meta = JSON.parse(dec.decode(metaRaw)) as Parsed["meta"];
  const blobs: Record<string, ArrayBuffer> = {};
  for (const name of byName.keys()) if (name.startsWith("b:")) blobs[name.slice(2)] = whole(name)!.slice().buffer;

  const place = takeSite(blobs);
  // Fase 6c-3: con el generador 4, lo de debajo del nivel 10 sale de lo hondo (`mapaBase`); con el 2 o el 3, el de antes.
  // Tajada 3: un mapa crecido a lo ancho trae en el bloque "marco" el tamaño con que nació (lo de afuera, por posición).
  const nace = naceDelBlob(blobs["marco"]) ?? [hd.w, hd.h];
  const base = mapaBaseAncho(hd.w, hd.h, hd.d, nace[0], nace[1], hd.seed, place?.site ?? DEFAULT_SITE, gen);
  const tiles = base.tiles.slice();
  const marks = new Uint8Array(size);
  const mats = base.mats.slice();
  for (const name of byName.keys()) {
    if (!name.startsWith("m:")) continue;
    const id = Number(name.slice(2));
    if (!Number.isInteger(id)) throw new LoadError(DAMAGED_SAVE, `parte ${name}`);
    applyMapPart(id, whole(name)!, hd.w, hd.h, hd.d, tiles, marks, mats);
  }
  // La base sirve para el próximo guardado solo si es la del generador de hoy (un mapa hondo del generador 3 no; uno del
  // 4 solo si el lugar no tiene celda del mundo: con ella, el 5 talla lo hondo según la celda).
  const site = place?.site ?? DEFAULT_SITE;
  const mismaBase = hd.d <= NIVELES_HOY || gen >= LOCAL_GEN_VERSION || (gen === 4 && cavernasHondas(site, 4) === cavernasHondas(site));
  const sim = buildSim(hd, { mapVersion, stock, tiles, marks, agents, meta, blobs }, mats, place, mismaBase ? { tiles: base.tiles, mats: base.mats } : null);
  ponerNace(sim, nace[0], nace[1]);
  return sim;
}

/**
 * Capa de materiales de una partida cargada. v4: la guardada. v5: la del mapa generado con la semilla y el lugar,
 * más las diferencias guardadas. v3 y v5 de otra versión del generador: la del generador actual, corregida según el
 * tipo de casilla guardado (AUD4-02: sin árboles donde la partida tiene suelo abierto). En todas, ninguna planta
 * leñosa queda fuera de la tierra (partidas v4 guardadas después de cargar una v3 con árboles fantasma).
 */
function materialsFor(hd: SaveHeader, p: Parsed, site: SiteParams): { mats: Uint8Array; base: BaseMap | null } {
  const m = new GameMap(hd.w, hd.h, hd.d);
  m.tiles.set(p.tiles);
  let gen: GameMap | null = null;
  if (p.mats) m.mats.set(p.mats);
  else {
    gen = generateMap(hd.w, hd.h, hd.d, hd.seed, site);
    m.mats.set(gen.mats);
    for (const [i, mat] of p.diff ?? []) m.mats[i] = mat;
  }
  const same = !!gen && p.gen !== undefined && MISMO_GEN.includes(p.gen);
  // Con el mismo generador, `gen` tiene los mismos tipos de casilla de origen; si no, se corrige contra él.
  repairMaterials(m, gen && !same ? gen : m, hd.seed, site);
  // El mapa generado sirve de base para el próximo guardado (no se genera de nuevo).
  return { mats: m.mats, base: same ? { tiles: gen!.tiles, mats: gen!.mats } : null };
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

/**
 * Fase 6c-3, tajada 3 ("tomar tierra", marco/renacer.ts): los colonos como quedan al guardar y cargar (la misma copia
 * que hace el guardado), y la Sim armada con lo que lee una carga (cartas, órdenes y bloques), sin generar nada.
 */
export function colonosComoAlCargar(a: Agents): Agents {
  return readAgentColumns(agentColumns(a));
}

/**
 * De quién es cada marca (autonomía, tramo 1): lee el bloque "marcas" y lo saca de los bloques. Sin bloque (partida
 * anterior), todas son del jugador, como antes. Lo usan la carga y el renacer de "tomar tierra" (`simComoAlCargar`).
 */
function leerDuenos(sim: Sim, blobs: Record<string, ArrayBuffer>): void {
  const duenos = blobs[MARCAS_BLOB];
  if (!duenos) return;
  try {
    sim.map.restoreDuenos(duenos);
  } catch {
    throw new LoadError(DAMAGED_SAVE, "bloque de marcas");
  }
  delete blobs[MARCAS_BLOB];
}

export function simComoAlCargar(restore: SimRestoreData, meta: { commandLog: Sim["commandLog"]; cards: Sim["cards"]; nextCardId: number }, blobs: Record<string, ArrayBuffer>): Sim {
  const sim = new Sim({ restore });
  leerDuenos(sim, blobs);
  sim.commandLog = meta.commandLog;
  sim.cards = meta.cards;
  sim.nextCardId = Math.max(meta.nextCardId, ...sim.cards.map((c) => c.id + 1));
  sim.restoreBlobs = blobs;
  return sim;
}
