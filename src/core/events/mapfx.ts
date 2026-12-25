/**
 * Efectos de los eventos sobre el mapa (EXP-15, versión 1): derrumbe, inundación, veta, hueco y setas.
 * Siempre cerca de una causa real (la sala mayor, el agua expuesta, el actor), deterministas (azar del
 * flujo del director) y con `setTile` (sube `map.version`, la conectividad se recalcula sola).
 * Nunca tocan escaleras. Un colono que queda dentro de una casilla sólida se mueve a la casilla libre
 * más cercana del mismo nivel y queda herido (no "dentro de la roca").
 */
import { Mark, Tile, TILE_INFO } from "../map";
import { Activity } from "../agents";
import type { Rng } from "../rng";
import type { EventsCtx } from "./ctx";
import { vistaGanchos } from "../systems/vista-ganchos";

/** Casillas que pasaron a ser sólidas: mueve a los colonos que estaban ahí. Devuelve las personas movidas. */
export function evacuate(ctx: EventsCtx, changed: Set<number>): number[] {
  const sim = ctx.sim;
  const ag = sim.agents;
  const map = sim.map;
  const moved: number[] = [];
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] === 0 || ag.activity[a] === Activity.Dead || !changed.has(ag.pos[a])) continue;
    const i = ag.pos[a];
    const spot = salida(ctx, i, null);
    if (spot >= 0) ctx.hooks.relocate(a, spot);
    moved.push(ag.nameId[a]);
  }
  // Quien quedó junto a lo que cayó, en un hueco cerrado (sin salida ni escalera), también queda atrapado: lo sacan
  // a la casilla libre más cercana de fuera, herido como los demás. Sin esto, un derrumbe podía dejar a alguien emparedado
  // en un nicho de una casilla, sin llegar al agua ni a la comida (lo vio "la sed no frustra", desierto 2026).
  if (changed.size === 0) return moved;
  let x0 = 1 << 30,
    x1 = -1,
    y0 = 1 << 30,
    y1 = -1;
  const zs = new Set<number>();
  for (const i of changed) {
    x0 = Math.min(x0, map.xOf(i));
    x1 = Math.max(x1, map.xOf(i));
    y0 = Math.min(y0, map.yOf(i));
    y1 = Math.max(y1, map.yOf(i));
    zs.add(map.zOf(i));
  }
  const PAD = 3;
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] === 0 || ag.activity[a] === Activity.Dead) continue;
    const i = ag.pos[a];
    const x = map.xOf(i),
      y = map.yOf(i);
    if (!zs.has(map.zOf(i)) || x < x0 - PAD || x > x1 + PAD || y < y0 - PAD || y > y1 + PAD || !map.walkable(i)) continue;
    const hole = pocket(map, i);
    if (!hole) continue;
    const spot = salida(ctx, i, hole);
    if (spot < 0) continue;
    ctx.hooks.relocate(a, spot);
    if (!moved.includes(ag.nameId[a])) moved.push(ag.nameId[a]);
  }
  return moved;
}

/** La casilla libre más cercana a `i` en su nivel que no queda en un hueco cerrado (ni en `hole`), o -1. */
function salida(ctx: EventsCtx, i: number, hole: Set<number> | null): number {
  const map = ctx.sim.map;
  const spots = ctx.sim.freeSpotsNear(map.xOf(i), map.yOf(i), map.zOf(i), (hole?.size ?? 0) + 96);
  for (const j of spots) if (!hole?.has(j) && !pocket(map, j)) return j;
  return spots.find((j) => !hole?.has(j)) ?? -1;
}

/** Hueco cerrado alrededor de `start`: las casillas caminables de su nivel unidas a ella, si son POCKET_MAX o menos y ninguna es escalera; si no, null. */
const POCKET_MAX = 64;
function pocket(map: EventsCtx["sim"]["map"], start: number): Set<number> | null {
  const w = map.w,
    h = map.h;
  const seen = new Set<number>([start]);
  const q = [start];
  for (let k = 0; k < q.length; k++) {
    const i = q[k];
    if (map.tiles[i] === Tile.Stair) return null;
    const x = map.xOf(i),
      y = map.yOf(i);
    const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
    for (const j of nb) {
      if (j < 0 || seen.has(j) || !map.walkable(j)) continue;
      if (seen.size >= POCKET_MAX) return null;
      seen.add(j);
      q.push(j);
    }
  }
  return seen;
}

function setSolid(ctx: EventsCtx, i: number, t: Tile, changed: Set<number>): void {
  ctx.sim.map.setTile(i, t);
  ctx.sim.map.clearMark(i);
  changed.add(i);
}

function actorPos(ctx: EventsCtx, p: number): number {
  const a = p >= 0 ? ctx.agentOf(p) : -1;
  return a >= 0 ? ctx.sim.agents.pos[a] : -1;
}

export interface MapFxResult {
  /** Casillas cambiadas. */
  tiles: number;
  /** Personas atrapadas (se movieron y deben quedar heridas). */
  trapped: number[];
}

/** Derrumbe: roca suelta en un círculo de la sala mayor (centrado en el actor si está en ella). */
export function derrumbe(ctx: EventsCtx, actor: number, r: number, rng: Rng): MapFxResult {
  const m = ctx.metrics;
  m.markDirty();
  m.refresh(true);
  // Autonomía, tramo 2: cae el techo del mayor vano sin apoyo (columnas.ts), no cualquier rincón de la sala. Sin
  // vano (un temblor que encadena el derrumbe) cae donde siempre: en la sala mayor.
  const vano = m.vanoTiles();
  const room = m.roomTiles(vano.length ? vano[0] : m.bigRoomSeed);
  const pool = vano.length ? vano : room;
  if (pool.length === 0) return { tiles: 0, trapped: [] };
  const map = ctx.sim.map;
  const ap = actorPos(ctx, actor);
  const center = ap >= 0 && pool.includes(ap) ? ap : pool[rng.int(pool.length)];
  // "Magia y dioses": lo que sostiene la roca (la montaña quieta de un dios; las marcas de firmeza de MD2).
  const sostiene = ctx.st.arcano.derrumbe(center);
  if (sostiene) {
    ctx.sim.say(sostiene);
    return { tiles: 0, trapped: [] };
  }
  const cx = map.xOf(center);
  const cy = map.yOf(center);
  const changed = new Set<number>();
  for (const i of room) {
    const dx = map.xOf(i) - cx;
    const dy = map.yOf(i) - cy;
    if (dx * dx + dy * dy <= r * r) setSolid(ctx, i, Tile.Rock, changed);
  }
  m.markDirty();
  return { tiles: changed.size, trapped: evacuate(ctx, changed) };
}

/** Inundación: casillas abiertas junto al agua (desde la más cercana al actor) pasan a ser agua. */
export function inundacion(ctx: EventsCtx, actor: number, r: number, rng: Rng): MapFxResult {
  const sim = ctx.sim;
  const map = sim.map;
  const { w, h } = map;
  const plane = w * h;
  const exposed: number[] = [];
  const isWaterNb = (i: number) => {
    const x = i % w;
    const y = Math.floor(i / w) % h;
    const t = map.tiles;
    return (x > 0 && t[i - 1] === Tile.Water) || (x < w - 1 && t[i + 1] === Tile.Water) || (y > 0 && t[i - w] === Tile.Water) || (y < h - 1 && t[i + w] === Tile.Water);
  };
  for (let i = plane; i < map.size; i++) if (map.tiles[i] === Tile.Open && isWaterNb(i)) exposed.push(i);
  if (exposed.length === 0) return { tiles: 0, trapped: [] };
  const ap = actorPos(ctx, actor);
  let seed = exposed[rng.int(exposed.length)];
  if (ap >= 0) {
    let best = 1 << 30;
    for (const i of exposed) {
      if (map.zOf(i) !== map.zOf(ap)) continue;
      const d = Math.abs(map.xOf(i) - map.xOf(ap)) + Math.abs(map.yOf(i) - map.yOf(ap));
      if (d < best) {
        best = d;
        seed = i;
      }
    }
  }
  const sx = map.xOf(seed);
  const sy = map.yOf(seed);
  const limit = Math.max(1, r * 4);
  const changed = new Set<number>();
  const seen = new Set<number>([seed]);
  const q = [seed];
  for (let k = 0; k < q.length && changed.size < limit; k++) {
    const i = q[k];
    setSolid(ctx, i, Tile.Water, changed);
    const x = i % w;
    const y = Math.floor(i / w) % h;
    const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
    for (const j of nb) {
      if (j < 0 || seen.has(j) || map.tiles[j] !== Tile.Open) continue;
      if (Math.max(Math.abs(map.xOf(j) - sx), Math.abs(map.yOf(j) - sy)) > r) continue;
      seen.add(j);
      q.push(j);
    }
  }
  ctx.metrics.markDirty();
  return { tiles: changed.size, trapped: evacuate(ctx, changed) };
}

/** Veta: roca alrededor del actor que pasa a ser mineral (45 % de las casillas). */
export function veta(ctx: EventsCtx, actor: number, r: number, rng: Rng): MapFxResult {
  const map = ctx.sim.map;
  const ap = actorPos(ctx, actor);
  if (ap < 0) return { tiles: 0, trapped: [] };
  const cx = map.xOf(ap);
  const cy = map.yOf(ap);
  const z = map.zOf(ap);
  let n = 0;
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      if (!map.inBounds(x, y, z) || (x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      const i = map.idx(x, y, z);
      if (map.tiles[i] !== Tile.Rock) continue;
      if (rng.int(100) < 45) {
        map.setTile(i, Tile.Ore);
        n++;
      }
    }
  return { tiles: n, trapped: [] };
}

/** Hueco: una caverna de radio r junto al actor, unida a él por un pasillo, con hongos en el borde. */
export function hueco(ctx: EventsCtx, actor: number, r: number, rng: Rng): MapFxResult {
  const map = ctx.sim.map;
  const ap = actorPos(ctx, actor);
  if (ap < 0) return { tiles: 0, trapped: [] };
  const z = map.zOf(ap);
  if (z < 1) return { tiles: 0, trapped: [] };
  const ax = map.xOf(ap);
  const ay = map.yOf(ap);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const [dx, dy] = dirs[rng.int(4)];
  const clampX = (v: number) => Math.max(r, Math.min(map.w - 1 - r, v));
  const clampY = (v: number) => Math.max(r, Math.min(map.h - 1 - r, v));
  const cx = clampX(ax + dx * (r + 1));
  const cy = clampY(ay + dy * (r + 1));
  let opened = 0;
  const open = (x: number, y: number, t: Tile) => {
    if (!map.inBounds(x, y, z)) return;
    const i = map.idx(x, y, z);
    const cur = map.tiles[i];
    if (!TILE_INFO[cur].solid || cur === Tile.Water) return;
    map.setTile(i, t);
    map.clearMark(i);
    if (t === Tile.Open) opened++;
  };
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      const d2 = (x - cx) ** 2 + (y - cy) ** 2;
      if (d2 > r * r) continue;
      const edge = d2 > (r - 1) * (r - 1);
      open(x, y, edge && rng.int(100) < 30 ? Tile.Fungus : Tile.Open);
    }
  // Pasillo del actor al centro (primero en x, luego en y).
  let x = ax;
  let y = ay;
  while (x !== cx) {
    x += Math.sign(cx - x);
    open(x, y, Tile.Open);
  }
  while (y !== cy) {
    y += Math.sign(cy - y);
    open(x, y, Tile.Open);
  }
  ctx.st.natural += opened;
  ctx.metrics.markDirty();
  return { tiles: opened, trapped: [] };
}

/**
 * Setas: hasta 12 matas de hongos en la superficie, cerca de la llegada, ya marcadas para cosechar. Nunca en la casilla de
 * un objeto del saber (vista.ts): al dejar de ser suelo el objeto se perdía (decisión de David del 25 dic, autonomía
 * tramo 1, en docs/decisiones.md). Se pregunta por el gancho de vista, sin importarla (ciclo de imports).
 */
const SETAS_MAX = 12;
export function setas(ctx: EventsCtx, r: number, rng: Rng): MapFxResult {
  const sim = ctx.sim;
  const map = sim.map;
  const cx = map.w >> 1;
  const cy = map.h >> 1;
  const occupied = new Set<number>();
  for (let a = 0; a < sim.agents.count; a++) if (sim.agents.tier[a] !== 0) occupied.add(sim.agents.pos[a]);
  const vg = vistaGanchos(sim);
  const cand: number[] = [];
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      if (!map.inBounds(x, y, 0) || (x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      const i = map.idx(x, y, 0);
      if (map.tiles[i] === Tile.Open && map.marks[i] === Mark.None && !occupied.has(i) && map.tiles[i + map.w * map.h] !== Tile.Stair && !vg?.hayObjeto(i)) cand.push(i);
    }
  let n = 0;
  while (n < SETAS_MAX && cand.length > 0) {
    const k = rng.int(cand.length);
    const i = cand[k];
    cand[k] = cand[cand.length - 1];
    cand.pop();
    map.setTile(i, Tile.Fungus);
    map.setMark(i, Mark.Dig);
    n++;
  }
  ctx.metrics.markDirty();
  return { tiles: n, trapped: [] };
}
