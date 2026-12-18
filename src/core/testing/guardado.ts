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

