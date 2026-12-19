/**
 * Prueba de "guardar a mitad y seguir = no guardar" (decisión del mismo nombre en docs/decisiones.md; no la usa el
 * juego). Una partida de referencia corre de corrido; en cada punto de guardado se guarda, se carga una copia y la
 * copia sigue en paralelo con las mismas órdenes. La huella de estado (stateHash) tiene que coincidir tick a tick y,
 * al final, el archivo guardado de la copia tiene que ser idéntico byte a byte al de la referencia.
 */
import { Sim, type SimOptions } from "../sim";
import { registerSystems, type RegisterOptions } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY } from "../calendar";
import { Tile, Mark } from "../map";
import { Tier } from "../agents";
import { newStrategy, strategyDay, type StrategyState } from "./estrategia";
import { DETAIL_CAP } from "../people/life";
import { generateWorld } from "../world/gen";
import { siteAt, suggestSites } from "../world/eval";
import { realSite } from "./lugares";
import { SITE_BLOB } from "../lugar";
import { generateMap, LOCAL_GEN_VERSION } from "../worldgen";
import { deflateRaw } from "../deflate";

export interface ResumeCase {
  sim: SimOptions;
  register?: RegisterOptions;
  /** Prepara la partida recién creada (antes del primer tick): órdenes iniciales, mapa de prueba… */
  setup?: (sim: Sim) => void;
  /** Órdenes del jugador al empezar cada día. Recibe su propio estado (se clona al cargar, con JSON). */
  daily?: (sim: Sim, state: unknown) => void;
  newState?: () => unknown;
  /** Ticks totales y ticks en los que se guarda (cada uno da una copia). */
  ticks: number;
  saves: number[];
  /** Cada cuántos ticks se compara la huella (siempre en los 300 ticks después de cargar). */
  every?: number;
}

export interface ResumeResult {
  /** null si todo coincidió; si no, el primer tick distinto, la copia y los bloques que difieren. */
  diverged: null | { tick: number; savedAt: number; parts: string[] };
  /** Bytes del archivo final de la referencia (para ver que la partida hizo algo). */
  saveBytes: number;
  reference: Sim;
}

/** Huella por partes: para decir QUÉ difiere (mapa, colonos, un bloque…). */
export function hashParts(sim: Sim): Record<string, number> {
  const h = (a: ArrayLike<number>, n = a.length) => {
    let x = 0x811c9dc5;
    for (let i = 0; i < n; i++) x = Math.imul(x ^ (a[i] | 0), 0x01000193);
    return x >>> 0;
  };
  const ag = sim.agents;
  const out: Record<string, number> = {
    tick: sim.tick,
    "mapa.casillas": h(sim.map.tiles),
    "mapa.marcas": h(sim.map.marks),
    "mapa.materiales": h(sim.map.mats),
    reservas: h([sim.stock.stone, sim.stock.ore, sim.stock.food]),
    colonos: h([ag.count, ag.alive]),
    cartas: h(new TextEncoder().encode(JSON.stringify(sim.cards))),
  };
  for (const k of ["tier", "activity", "pos", "hunger", "fatigue", "job", "progress", "nameId"] as const) out[`colonos.${k}`] = h(ag[k], ag.count);
  for (const [n, r] of sim.rngs) out[`azar.${n}`] = h(r.s);
  for (const [k, f] of sim.saveHooks) out[`bloque.${k}`] = h(new Uint8Array(f()));
  return out;
}

export function diffParts(a: Sim, b: Sim): string[] {
  const pa = hashParts(a);
  const pb = hashParts(b);
  return [...new Set([...Object.keys(pa), ...Object.keys(pb)])].filter((k) => pa[k] !== pb[k]).sort();
}

const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

export function checkSaveResume(c: ResumeCase): ResumeResult {
  const a = new Sim(c.sim);
  registerSystems(a, c.register);
  c.setup?.(a);
  const players: { sim: Sim; state: unknown; savedAt: number }[] = [{ sim: a, state: c.newState?.(), savedAt: -1 }];
  const saves = [...c.saves].sort((x, y) => x - y);
  const every = c.every ?? 1;
  for (let t = 0; t < c.ticks; t++) {
    if (saves.length && a.tick === saves[0]) {
      saves.shift();
      const b = loadSim(saveSim(a));
      registerSystems(b, c.register === undefined ? undefined : { ...c.register, world: undefined });
      players.push({ sim: b, state: clone(players[0].state), savedAt: a.tick });
      if (stateHash(b) !== stateHash(a)) return { diverged: { tick: a.tick, savedAt: a.tick, parts: diffParts(a, b) }, saveBytes: 0, reference: a };
    }
    for (const p of players) {
      if (p.sim.tick % TICKS_PER_DAY === 0) c.daily?.(p.sim, p.state);
      p.sim.step();
    }
    const h = stateHash(a);
    for (const p of players.slice(1)) {
      if (a.tick - p.savedAt > 300 && a.tick % every !== 0 && t !== c.ticks - 1) continue;
      if (stateHash(p.sim) !== h) return { diverged: { tick: a.tick, savedAt: p.savedAt, parts: diffParts(a, p.sim) }, saveBytes: 0, reference: a };
    }
  }
  const ref = new Uint8Array(saveSim(a));
  for (const p of players.slice(1)) {
    const mine = new Uint8Array(saveSim(p.sim));
    const same = mine.length === ref.length && mine.every((v, i) => v === ref[i]);
    if (!same) return { diverged: { tick: a.tick, savedAt: p.savedAt, parts: ["archivo guardado distinto", ...diffParts(a, p.sim)] }, saveBytes: ref.length, reference: a };
  }
  return { diverged: null, saveBytes: ref.length, reference: a };
}

// ------------------------------------------------------------------ partidas de prueba

/** La estrategia simple de las pruebas largas, en el mapa de 64×64×4 con 10 colonos. */
export function strategyCase(seed: number, ticks: number, saves: number[], every = 1): ResumeCase {
  return {
    sim: { w: 64, h: 64, d: 4, seed, colonists: 10 },
    newState: newStrategy,
    daily: (sim, s) => strategyDay(sim, s as StrategyState),
    ticks,
    saves,
    every,
  };
}

/** Con el cupo de N0 lleno: 500 N0 (la mitad reclutados) y N1 de la cuadrilla, con roca para excavar. */
export function crewCase(seed: number, ticks: number, saves: number[], every = 1): ResumeCase {
  return {
    sim: { w: 64, h: 64, d: 3, seed, colonists: DETAIL_CAP },
    register: { events: false },
    setup: (sim: Sim) => {
      const m = sim.map;
      const spots = sim.freeSpotsNear(32, 32, 0, 600);
      for (let k = 0; k < 40; k++) sim.spawn(spots[(k * 3) % spots.length], Tier.Simple);
      for (let a = 0; a < DETAIL_CAP; a += 2) sim.apply({ type: "draft", agent: a, on: true });
      for (let x = 8; x < 56; x++) for (const y of [8, 9, 54]) if (m.tiles[m.idx(x, y, 0)] === Tile.Open) m.setTile(m.idx(x, y, 0), Tile.Rock);
      sim.apply({ type: "designate", x0: 8, y0: 8, x1: 55, y1: 9, z: 0, mark: Mark.Dig });
      sim.apply({ type: "designate", x0: 8, y0: 54, x1: 55, y1: 54, z: 0, mark: Mark.Dig });
      sim.apply({ type: "designate", x0: 20, y0: 20, x1: 40, y1: 40, z: 1, mark: Mark.Dig });
      sim.apply({ type: "designate", x0: 30, y0: 30, x1: 30, y1: 30, z: 0, mark: Mark.Stair });
      sim.stock.food = 100_000;
    },
    ticks,
    saves,
    every,
  };
}

/** Un lugar del mundo (fase 4) con el módulo del mundo instalado: clanes, visitas, migrantes. */
export function worldCase(seed: number, ticks: number, saves: number[], every = 1): ResumeCase {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  return { ...strategyCase(seed, ticks, saves, every), sim: { w: 64, h: 64, d: 4, seed, colonists: 10, site: siteAt(world, s.x, s.y) } };
}


/** Un lugar que aprieta (desierto del mundo) con la estrategia adaptada: huertos secos, cartas de lugar, fieras (AUD4-13). */
export function hardSiteCase(seed: number, ticks: number, saves: number[], every = 1): ResumeCase {
  return {
    ...strategyCase(seed, ticks, saves, every),
    sim: { w: 64, h: 64, d: 4, seed, colonists: 10, site: realSite("desierto") },
    newState: () => newStrategy(true),
  };
}

// ------------------------------------------------------------------ formatos viejos (pruebas de lectura)

/**
 * Escribe la partida en el formato v4 (sin comprimir, con la capa de materiales entera y los bloques en base64) o v3
 * (además, sin materiales ni bloque "sitio"), como lo hacía el juego antes del guardado v5. Solo para probar que se
 * siguen leyendo.
 */
export function saveLegacy(sim: Sim, version: 3 | 4 | 5, gen = LOCAL_GEN_VERSION): ArrayBuffer {
  if (version === 5) return saveV5(sim, gen);
  const m = sim.map;
  const a = sim.agents;
  const blobs: Record<string, string> = {};
  for (const [k, f] of sim.saveHooks) if (version >= 4 || k !== SITE_BLOB) blobs[k] = toBase64(new Uint8Array(f()));
  const json = new TextEncoder().encode(
    JSON.stringify({ names: sim.names, log: sim.log, rngs: [...sim.rngs].map(([k, r]) => [k, r.getState()]), commandLog: sim.commandLog, cards: sim.cards, nextCardId: sim.nextCardId, blobs }),
  );
  const layers = version >= 4 ? 3 : 2;
  const AGENT = 14;
  const buf = new ArrayBuffer(4 * 5 + 8 * 2 + 4 + 8 * 3 + m.size * layers + 8 + a.count * AGENT + 4 + json.length);
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  let o = 0;
  const u32 = (v: number) => (dv.setUint32(o, v, true), (o += 4));
  const f64 = (v: number) => (dv.setFloat64(o, v, true), (o += 8));
  u32(0x414e4543);
  u32(version);
  u32(m.w);
  u32(m.h);
  u32(m.d);
  f64(sim.seed);
  f64(sim.tick);
  u32(m.version >>> 0);
  f64(sim.stock.stone);
  f64(sim.stock.ore);
  f64(sim.stock.food);
  for (const layer of layers === 3 ? [m.tiles, m.marks, m.mats] : [m.tiles, m.marks]) {
    u8.set(layer, o);
    o += m.size;
  }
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
    o += AGENT;
  }
  u32(json.length);
  u8.set(json, o);
  return buf;
}

/** El guardado v5 tal como lo escribía save.ts antes de la v6 (fase 6c-3): capas enteras en un solo cuerpo comprimido. */
function saveV5(sim: Sim, gen: number): ArrayBuffer {
  const m = sim.map;
  const a = sim.agents;
  const out: number[] = [];
  const u8 = (v: number) => out.push(v & 255);
  const u32 = (v: number) => {
    for (let k = 0; k < 4; k++) out.push((v >>> (8 * k)) & 255);
  };
  const varint = (v: number) => {
    while (v >= 0x80) {
      u8((v & 0x7f) | 0x80);
      v >>>= 7;
    }
    u8(v);
  };
  const bytes = (b: Uint8Array) => {
    for (let i = 0; i < b.length; i++) out.push(b[i]);
  };
  bytes(m.tiles);
  bytes(m.marks);
  const base = generateMap(m.w, m.h, m.d, sim.seed, sim.site).mats;
  let nd = 0;
  for (let i = 0; i < m.size; i++) if (m.mats[i] !== base[i]) nd++;
  varint(nd);
  for (let i = 0, last = 0; i < m.size; i++)
    if (m.mats[i] !== base[i]) {
      varint(i - last);
      u8(m.mats[i]);
      last = i;
    }
  u32(a.count);
  u32(a.alive);
  for (let i = 0; i < a.count; i++) {
    u8(a.tier[i]);
    u8(a.activity[i]);
    u32(a.pos[i]);
    u8(a.hunger[i]);
    u8(a.fatigue[i]);
    u8(a.progress[i]);
    u8(a.progress[i] >>> 8);
    u32(a.nameId[i]);
  }
  const enc = new TextEncoder();
  const json = enc.encode(JSON.stringify({ names: sim.names, log: sim.log, rngs: [...sim.rngs].map(([k, r]) => [k, r.getState()]), commandLog: sim.commandLog, cards: sim.cards, nextCardId: sim.nextCardId }));
  u32(json.length);
  bytes(json);
  u32(sim.saveHooks.size);
  for (const [k, f] of sim.saveHooks) {
    const name = enc.encode(k);
    const blob = new Uint8Array(f());
    u32(name.length);
    bytes(name);
    u32(blob.length);
    bytes(blob);
  }
  const body = new Uint8Array(out);
  const packed = deflateRaw(body);
  const H = 4 * 5 + 8 * 2 + 4 + 8 * 3;
  const buf = new ArrayBuffer(H + 8 + packed.length);
  const dv = new DataView(buf);
  let o = 0;
  const w32 = (v: number) => (dv.setUint32(o, v, true), (o += 4));
  const f64 = (v: number) => (dv.setFloat64(o, v, true), (o += 8));
  w32(0x414e4543);
  w32(5);
  w32(m.w);
  w32(m.h);
  w32(m.d);
  f64(sim.seed);
  f64(sim.tick);
  w32(m.version >>> 0);
  f64(sim.stock.stone);
  f64(sim.stock.ore);
  f64(sim.stock.food);
  w32(gen);
  w32(body.length);
  new Uint8Array(buf).set(packed, o);
  return buf;
}

function toBase64(u: Uint8Array): string {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
