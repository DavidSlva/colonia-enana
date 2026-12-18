import { World, Tile, TILE_INFO, idx, tileAt, inBounds, generateWorld } from "./world";
import { findPath, neighbors4, Pt } from "./path";
import { rng } from "./rng";

const NAMES = ["Brunilda", "Tórvalo", "Erza", "Gundo", "Mirta", "Olaf", "Ruda", "Bastián"];

export interface Colonist {
  id: number;
  name: string;
  x: number;
  y: number;
  hunger: number; // 0 = lleno, 100 = hambriento
  path: Pt[];
  job: { kind: "dig"; target: number; progress: number } | null;
  alive: boolean;
}

export interface Game {
  world: World;
  colonists: Colonist[];
  stock: { stone: number; ore: number; food: number };
  tick: number;
  log: string[];
  random: () => number;
}

export function newGame(seed = Date.now()): Game {
  const world = generateWorld(48, 32, seed);
  const random = rng(seed ^ 0x9e3779b9);
  const cx = Math.floor(world.w / 2);
  const cy = Math.floor(world.h / 2);
  const colonists: Colonist[] = [];
  for (let i = 0; i < 3; i++) {
    colonists.push({
      id: i,
      name: NAMES[Math.floor(random() * NAMES.length)],
      x: cx - 1 + i,
      y: cy,
      hunger: 20,
      path: [],
      job: null,
      alive: true,
    });
  }
  return { world, colonists, stock: { stone: 0, ore: 0, food: 10 }, tick: 0, log: ["La expedición llega a la montaña."], random };
}

const say = (g: Game, msg: string) => {
  g.log.unshift(msg);
  g.log.length = Math.min(g.log.length, 6);
};

/** Marca o desmarca una casilla para excavar. */
export function designate(g: Game, x: number, y: number, on: boolean) {
  const w = g.world;
  if (!inBounds(w, x, y)) return;
  const t = tileAt(w, x, y);
  const i = idx(w, x, y);
  if (on && TILE_INFO[t].solid && t !== Tile.Water) w.designated.add(i);
  if (!on) w.designated.delete(i);
}

const claimed = (g: Game, target: number) => g.colonists.some((c) => c.job?.target === target);

function finishDig(g: Game, target: number) {
  const w = g.world;
  const t = w.tiles[target];
  w.tiles[target] = Tile.Floor;
  w.designated.delete(target);
  if (t === Tile.Rock) g.stock.stone++;
  if (t === Tile.Ore) {
    g.stock.ore++;
    say(g, "¡Se encontró mineral!");
  }
  if (t === Tile.Fungus) g.stock.food += 3;
}

function tryTakeJob(g: Game, c: Colonist) {
  const w = g.world;
  // Busca la casilla designada más cercana que tenga un vecino alcanzable.
  const path = findPath(w, c, (x, y) =>
    neighbors4(x, y).some(
      (n) => inBounds(w, n.x, n.y) && w.designated.has(idx(w, n.x, n.y)) && !claimed(g, idx(w, n.x, n.y))
    )
  );
  if (!path) return;
  const end = path.length ? path[path.length - 1] : { x: c.x, y: c.y };
  const n = neighbors4(end.x, end.y).find(
    (n) => inBounds(w, n.x, n.y) && w.designated.has(idx(w, n.x, n.y)) && !claimed(g, idx(w, n.x, n.y))
  )!;
  c.path = path;
  c.job = { kind: "dig", target: idx(w, n.x, n.y), progress: 0 };
}

export const FARM_COST = 5;
const FARM_PERIOD = 150;

/** Construye un huerto de hongos sobre suelo libre, a cambio de piedra. */
export function buildFarm(g: Game, x: number, y: number): boolean {
  const w = g.world;
  if (!inBounds(w, x, y) || tileAt(w, x, y) !== Tile.Floor) return false;
  if (g.stock.stone < FARM_COST) return false;
  g.stock.stone -= FARM_COST;
  w.tiles[idx(w, x, y)] = Tile.Farm;
  say(g, "Se plantó un huerto de hongos.");
  return true;
}

/** Avanza la simulación un paso. */
export function step(g: Game) {
  g.tick++;
  const w = g.world;
  if (g.tick % FARM_PERIOD === 0) {
    const farms = w.tiles.reduce((n, t) => n + (t === Tile.Farm ? 1 : 0), 0);
    g.stock.food += farms;
  }
  for (const c of g.colonists) {
    if (!c.alive) continue;
    if (g.tick % 10 === 0) c.hunger += 1;
    if (c.hunger >= 60 && g.stock.food > 0) {
      g.stock.food--;
      c.hunger = Math.max(0, c.hunger - 40);
    }
    if (c.hunger >= 100) {
      c.alive = false;
      c.job = null;
      say(g, `${c.name} murió de hambre.`);
      continue;
    }
    if (c.job && !w.designated.has(c.job.target)) c.job = null;
    if (!c.job) {
      if (g.tick % 5 === c.id % 5) tryTakeJob(g, c);
      if (!c.job && g.random() < 0.05) {
        const n = neighbors4(c.x, c.y)[Math.floor(g.random() * 4)];
        if (inBounds(w, n.x, n.y) && !TILE_INFO[tileAt(w, n.x, n.y)].solid) c.path = [n];
      }
    }
    if (c.path.length) {
      const next = c.path.shift()!;
      if (!TILE_INFO[tileAt(w, next.x, next.y)].solid) {
        c.x = next.x;
        c.y = next.y;
      } else {
        c.path = [];
      }
    } else if (c.job) {
      c.job.progress++;
      const t = w.tiles[c.job.target];
      if (c.job.progress >= TILE_INFO[t].digTime) {
        finishDig(g, c.job.target);
        c.job = null;
      }
    }
  }
}

const SAVE_KEY = "colonia-enana:partida";

export function save(g: Game) {
  const data = {
    v: 1,
    world: { w: g.world.w, h: g.world.h, tiles: g.world.tiles, designated: [...g.world.designated] },
    colonists: g.colonists.map((c) => ({ ...c, path: [], job: null })),
    stock: g.stock,
    tick: g.tick,
    log: g.log,
  };
  localStorage.setItem(SAVE_KEY, JSON.stringify(data));
}

export function load(): Game | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (d.v !== 1) return null;
    return {
      world: { w: d.world.w, h: d.world.h, tiles: d.world.tiles, designated: new Set(d.world.designated) },
      colonists: d.colonists,
      stock: d.stock,
      tick: d.tick,
      log: d.log,
      random: rng(Date.now()),
    };
  } catch {
    return null;
  }
}

export function clearSave() {
  localStorage.removeItem(SAVE_KEY);
}
