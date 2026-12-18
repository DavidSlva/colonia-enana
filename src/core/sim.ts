import { GameMap, Tile, TILE_INFO, Mark } from "./map";
import { Agents, Tier } from "./agents";
import { Rng } from "./rng";
import { generateMap } from "./worldgen";
import type { PeopleAPI, EventCard } from "./people/api";

/** Un sistema se ejecuta cada `period` ticks, desfasado por `offset` (para escalonar la carga). */
export interface System {
  name: string;
  period: number;
  offset: number;
  run(sim: Sim): void;
}

/** Órdenes del jugador. Todas pasan por Sim.apply y quedan registradas para poder repetir la partida. */
export type Command =
  | { type: "designate"; x0: number; y0: number; x1: number; y1: number; z: number; mark: Mark }
  | { type: "farm"; x0: number; y0: number; x1: number; y1: number; z: number }
  /** Prioridad de un oficio para un colono: 0 = no lo hace, 1 = máxima … 4 = mínima. */
  | { type: "priority"; agent: number; skill: number; level: number }
  /** Orden directa: el colono va a hacer el trabajo de esa casilla ya. */
  | { type: "order"; agent: number; pos: number }
  /** Reclutar / liberar: un colono reclutado no toma trabajos y obedece "move". */
  | { type: "draft"; agent: number; on: boolean }
  | { type: "move"; agent: number; pos: number }
  /** Respuesta a una carta de evento. */
  | { type: "choose"; card: number; option: number };

/** Manejador de una orden, registrado por un módulo (sistemas, personas, eventos…). */
export type CommandHandler = (sim: Sim, cmd: Command) => void;

export interface LoggedCommand {
  tick: number; // se aplicó justo antes del tick `tick + 1`
  cmd: Command;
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
  readonly stock: Stock = { stone: 10, ore: 0, food: 30 };
  /** Azar general de la simulación (flujo "general"). Para subsistemas, usar stream(nombre). */
  readonly random: () => number;
  readonly seed: number;
  /** Flujos de azar con nombre; su estado se guarda con la partida. */
  readonly rngs = new Map<string, Rng>();
  tick = 0;
  log: string[] = [];
  /** Registro de órdenes del jugador (para repetir la partida exactamente). */
  commandLog: LoggedCommand[] = [];
  /** Módulo de personas (lo instala registerSystems). Null hasta entonces. */
  people: PeopleAPI | null = null;
  /**
   * Bloques de estado de módulos (sistemas, personas…) leídos de una partida guardada.
   * Cada módulo restaura el suyo al instalarse y lo borra. Null en partidas nuevas.
   */
  restoreBlobs: Record<string, ArrayBuffer> | null = null;
  /** Serializadores de módulos para el guardado: nombre → función que devuelve su bloque. */
  readonly saveHooks = new Map<string, () => ArrayBuffer>();
  /** Cartas de evento pendientes de respuesta del jugador. */
  cards: EventCard[] = [];
  private nextCardId = 1;
  private handlers = new Map<Command["type"], CommandHandler[]>();
  private systems: System[] = [];

  constructor(opts: SimOptions = {}) {
    const { w = 128, h = 128, d = 10, seed = 1, colonists = 7 } = opts;
    this.seed = seed;
    const general = this.stream("general");
    this.random = () => general.float();
    this.map = generateMap(w, h, d, seed);
    this.agents = new Agents(Math.max(64, colonists * 2));
    const spots = this.freeSpotsNear(w >> 1, h >> 1, 0, colonists);
    for (const p of spots) this.spawn(p);
    this.say("La expedición llega a la montaña.");
  }

  /** Casillas caminables en espiral alrededor de (cx, cy) en el nivel z, hasta `n`. */
  freeSpotsNear(cx: number, cy: number, z: number, n: number): number[] {
    const m = this.map;
    const out: number[] = [];
    for (let r = 0; out.length < n && r < Math.max(m.w, m.h); r++)
      for (let y = cy - r; y <= cy + r && out.length < n; y++)
        for (let x = cx - r; x <= cx + r && out.length < n; x++) {
          if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r || !m.inBounds(x, y, z)) continue;
          const i = m.idx(x, y, z);
          if (m.walkable(i)) out.push(i);
        }
    return out;
  }

  /** Flujo de azar determinista con nombre estable (se crea la primera vez). */
  stream(name: string): Rng {
    let r = this.rngs.get(name);
    if (!r) {
      r = new Rng(this.seed, name);
      this.rngs.set(name, r);
    }
    return r;
  }

  spawn(pos: number, tier: Tier = Tier.Detailed): number {
    // Nombre sin repetir mientras queden combinaciones (evita dos "Olaf Musgo" en la misma colonia).
    let name = "";
    for (let tries = 0; tries < 20; tries++) {
      name = `${FIRST[Math.floor(this.random() * FIRST.length)]} ${LAST[Math.floor(this.random() * LAST.length)]}`;
      if (!this.names.includes(name)) break;
    }
    this.names.push(name);
    const id = this.agents.add(pos, this.names.length - 1, tier);
    this.people?.create(this.names.length - 1);
    return id;
  }

  /** Registra un manejador para un tipo de orden. */
  onCommand(type: Command["type"], h: CommandHandler): void {
    const list = this.handlers.get(type) ?? [];
    list.push(h);
    this.handlers.set(type, list);
  }

  /** Muestra una carta de evento al jugador. Devuelve su id. */
  addCard(card: Omit<EventCard, "id" | "tick">): number {
    const id = this.nextCardId++;
    this.cards.push({ ...card, id, tick: this.tick });
    if (this.cards.length > 20) this.cards.shift();
    return id;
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

  /** Número de sistemas registrados (lo usa la página de rendimiento). */
  get systemCount(): number {
    return this.systems.length;
  }

  // --- Órdenes del jugador ---

  /** Aplica y registra una orden del jugador. Se llama siempre entre ticks. */
  apply(cmd: Command): void {
    this.commandLog.push({ tick: this.tick, cmd });
    if (cmd.type === "designate") this.designate(cmd.x0, cmd.y0, cmd.x1, cmd.y1, cmd.z, cmd.mark);
    else if (cmd.type === "farm") {
      let planted = 0;
      for (let y = Math.min(cmd.y0, cmd.y1); y <= Math.max(cmd.y0, cmd.y1); y++)
        for (let x = Math.min(cmd.x0, cmd.x1); x <= Math.max(cmd.x0, cmd.x1); x++) if (this.buildFarm(x, y, cmd.z)) planted++;
      if (planted === 0) this.say("No se pudo plantar: hace falta suelo libre y piedra.");
    }
    for (const h of this.handlers.get(cmd.type) ?? []) h(this, cmd);
    // Una carta respondida se cierra después de que los módulos reaccionen a la elección.
    if (cmd.type === "choose") this.cards = this.cards.filter((c) => c.id !== cmd.card);
  }

  /** Marca (o desmarca con Mark.None) un rectángulo en el nivel z. */
  designate(x0: number, y0: number, x1: number, y1: number, z: number, mark: Mark): void {
    const m = this.map;
    for (let y = Math.max(0, Math.min(y0, y1)); y <= Math.min(m.h - 1, Math.max(y0, y1)); y++)
      for (let x = Math.max(0, Math.min(x0, x1)); x <= Math.min(m.w - 1, Math.max(x0, x1)); x++) {
        const i = m.idx(x, y, z);
        if (mark === Mark.None) m.marks[i] = Mark.None;
        else if (mark === Mark.Stair && (m.tiles[i] === Tile.Open || TILE_INFO[m.tiles[i]].digTime > 0)) m.marks[i] = Mark.Stair;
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
