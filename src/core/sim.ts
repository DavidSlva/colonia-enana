import { GameMap, Tile, TILE_INFO, Mark } from "./map";
import { Agents, Tier } from "./agents";
import { rng } from "./rng";
import { generateMap } from "./worldgen";

/** Un sistema se ejecuta cada `period` ticks, desfasado por `offset` (para escalonar la carga). */
export interface System {
  name: string;
  period: number;
  offset: number;
  run(sim: Sim): void;
}

export interface Stock {
  stone: number;
  ore: number;
  food: number;
}

export interface SimOptions {
  w?: number;
  h?: number;
  d?: number;
  seed?: number;
  colonists?: number;
}

const FIRST = ["Brunilda", "Tórvalo", "Erza", "Gundo", "Mirta", "Olaf", "Ruda", "Bastián", "Hilda", "Doran", "Selma", "Ivar"];
const LAST = ["Piedrafría", "Martillo", "Vetaoscura", "Musgo", "Hondo", "Cobrizo", "Brasa", "Raíz"];

export class Sim {
  readonly map: GameMap;
  readonly agents: Agents;
  readonly names: string[] = [];
  readonly stock: Stock = { stone: 0, ore: 0, food: 30 };
  readonly random: () => number;
  readonly seed: number;
  tick = 0;
  log: string[] = [];
  private systems: System[] = [];

  constructor(opts: SimOptions = {}) {
    const { w = 128, h = 128, d = 10, seed = 1, colonists = 7 } = opts;
    this.seed = seed;
    this.random = rng(seed ^ 0x9e3779b9);
    this.map = generateMap(w, h, d, seed);
    this.agents = new Agents(Math.max(64, colonists * 2));
    const cx = w >> 1;
    const cy = h >> 1;
    for (let k = 0; k < colonists; k++) {
      const x = cx - 3 + (k % 7);
      const y = cy - 1 + Math.floor(k / 7);
      this.spawn(this.map.idx(Math.min(w - 1, x), Math.min(h - 1, y), 0));
    }
    this.say("La expedición llega a la montaña.");
  }

  spawn(pos: number, tier: Tier = Tier.Detailed): number {
    const name = `${FIRST[Math.floor(this.random() * FIRST.length)]} ${LAST[Math.floor(this.random() * LAST.length)]}`;
    this.names.push(name);
    return this.agents.add(pos, this.names.length - 1, tier);
  }

  addSystem(s: System): void {
    this.systems.push(s);
  }

  say(msg: string): void {
    this.log.unshift(msg);
    if (this.log.length > 8) this.log.length = 8;
  }

  step(): void {
    this.tick++;
    for (const s of this.systems) if ((this.tick + s.offset) % s.period === 0) s.run(this);
  }

  // --- Órdenes del jugador ---

  /** Marca (o desmarca con Mark.None) un rectángulo en el nivel z. */
  designate(x0: number, y0: number, x1: number, y1: number, z: number, mark: Mark): void {
    const m = this.map;
    for (let y = Math.max(0, Math.min(y0, y1)); y <= Math.min(m.h - 1, Math.max(y0, y1)); y++)
      for (let x = Math.max(0, Math.min(x0, x1)); x <= Math.min(m.w - 1, Math.max(x0, x1)); x++) {
        const i = m.idx(x, y, z);
        if (mark === Mark.None) m.marks[i] = Mark.None;
        else if (mark === Mark.Stair && m.tiles[i] !== Tile.Water && m.tiles[i] !== Tile.Stair) m.marks[i] = Mark.Stair;
        else if (TILE_INFO[m.tiles[i]].digTime > 0) m.marks[i] = mark;
      }
  }

  /** Construye un huerto sobre suelo libre a cambio de piedra. */
  buildFarm(x: number, y: number, z: number): boolean {
    const m = this.map;
    if (!m.inBounds(x, y, z)) return false;
    const i = m.idx(x, y, z);
    if (m.tiles[i] !== Tile.Open || this.stock.stone < FARM_COST) return false;
    this.stock.stone -= FARM_COST;
    m.setTile(i, Tile.Farm);
    this.say("Se plantó un huerto de hongos.");
    return true;
  }
}

export const FARM_COST = 5;
