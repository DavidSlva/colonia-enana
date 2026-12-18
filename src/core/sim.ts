import { GameMap, Tile, TILE_INFO, Mark } from "./map";
import { Agents, Tier } from "./agents";
import { Rng } from "./rng";
import { generateMap } from "./worldgen";
import type { PeopleAPI, EventCard } from "./people/api";
import { TICKS_PER_DAY } from "./calendar";
import { FOUNDER_SEX } from "./people/life";

/**
 * Hechos puntuales para la pantalla (sonido, vibración, efectos). Se anotan donde ocurren, salen del
 * estado (nunca del azar) y no cambian la simulación: no se guardan ni entran en la huella de estado.
 * El worker los vacía con cada foto; si nadie los lee, se guardan solo los últimos MAX_EVENTS.
 */
export type SimEvent =
  /** Casilla sólida excavada: `pos` es el índice 3D y `tile` lo que había (Tile.Ore = mineral). */
  | { type: "dig"; pos: number; tile: number }
  /** Subida a un nivel con título (5, 10, 15, 20). `skill` es el índice en SKILLS. */
  | { type: "levelup"; person: number; skill: number; level: number }
  | { type: "crisis"; person: number; label: string }
  | { type: "crisis.end"; person: number }
  | { type: "death"; agent: number; cause: string }
  /**
   * Nacimiento (people/life.ts): `agent` y `person` del recién nacido; `mother` y `father` son personas
   * (father = -1 si no se conoce); `gen` es su generación en el clan.
   */
  | { type: "birth"; agent: number; person: number; mother: number; father: number; gen: number };

export const MAX_EVENTS = 256;
/** Una carta con opciones sin responder se resuelve sola (con la primera opción, la prudente) tras 2 días. */
export const CARD_TIMEOUT = 2 * TICKS_PER_DAY;
const CARD_CHECK_EVERY = 20;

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
  | { type: "choose"; card: number; option: number }
  /** Descartar un encargo a la vista (uno por día; sale otro). Ver src/core/events/goals.ts. */
  | { type: "discard_goal"; goal: string }
  /** Caza (systems/stoneage.ts): marcar (on) o desmarcar un animal por su ranura en la fauna. */
  | { type: "hunt"; animal: number; on: boolean }
  /** Política de caza de una especie: 0 = nunca, 1 = cuando falta comida, 2 = siempre. */
  | { type: "hunt_species"; species: number; level: number }
  /** Hoguera (systems/stoneage.ts): construir sobre suelo libre (cuesta piedra) o quitarla (remove). */
  | { type: "hearth"; x: number; y: number; z: number; remove?: boolean };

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
  /** Hechos para la pantalla desde la última foto (ver SimEvent). */
  events: SimEvent[] = [];
  /** Id de la próxima carta (se guarda con la partida para no repetir ids). */
  nextCardId = 1;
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

  /** Crea un colono. `given`: nombre ya elegido (recién nacidos, people/life.ts); si falta, se sortea. */
  spawn(pos: number, tier: Tier = Tier.Detailed, given?: string): number {
    const name = given ?? this.founderName();
    this.names.push(name);
    const id = this.agents.add(pos, this.names.length - 1, tier);
    this.people?.create(this.names.length - 1);
    return id;
  }

  /**
   * Nombre de un fundador (o de un colono creado sin módulo de personas): un nombre de pila que nadie lleve
   * todavía (REV-P2: nada de tres "Hilda"), del sexo que menos hay entre los nombrados, para que la expedición
   * llegue pareja en hombres y mujeres (fase 3: si no, hay clanes sin parejas con hijos). Apellido al azar.
   */
  private founderName(): string {
    const used = new Set(this.names.map((n) => n.split(" ")[0]));
    const bySex = [0, 0];
    for (const f of used) if (FOUNDER_SEX[f] !== undefined) bySex[FOUNDER_SEX[f]]++;
    const want = bySex[0] === bySex[1] ? -1 : bySex[0] < bySex[1] ? 0 : 1;
    let pool = FIRST.filter((f) => !used.has(f) && (want < 0 || FOUNDER_SEX[f] === want));
    if (pool.length === 0) pool = FIRST.filter((f) => !used.has(f));
    if (pool.length === 0) pool = FIRST;
    let name = "";
    for (let tries = 0; tries < 20; tries++) {
      name = `${pool[Math.floor(this.random() * pool.length)]} ${LAST[Math.floor(this.random() * LAST.length)]}`;
      if (!this.names.includes(name)) break;
    }
    return name;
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

  /** Anota un hecho para la pantalla (no afecta la simulación). */
  emit(e: SimEvent): void {
    this.events.push(e);
    if (this.events.length > MAX_EVENTS) this.events.splice(0, this.events.length - MAX_EVENTS);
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
    if (this.cards.length && this.tick % CARD_CHECK_EVERY === 0) this.expireCards();
  }

  /**
   * Cartas con opciones sin responder tras CARD_TIMEOUT: se aplica la primera opción y se anota en el registro.
   * No pasa por el registro de órdenes: al repetir la partida se vuelve a resolver igual, en el mismo tick.
   */
  private expireCards(): void {
    for (const c of this.cards.slice()) {
      if (c.options.length === 0 || this.tick - c.tick < CARD_TIMEOUT) continue;
      this.say(`Sin respuesta a «${c.title}»: se eligió «${c.options[0]}».`);
      this.resolve({ type: "choose", card: c.id, option: 0 });
    }
  }

  /** Número de sistemas registrados (lo usa la página de rendimiento). */
  get systemCount(): number {
    return this.systems.length;
  }

  // --- Órdenes del jugador ---

  /** Aplica y registra una orden del jugador. Se llama siempre entre ticks. */
  apply(cmd: Command): void {
    this.commandLog.push({ tick: this.tick, cmd });
    this.resolve(cmd);
  }

  /** Ejecuta una orden sin registrarla (la usan apply y las cartas que se resuelven solas). */
  private resolve(cmd: Command): void {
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

  /** Marca (o desmarca con Mark.None) un rectángulo en el nivel z. Excavar conserva las escaleras marcadas. */
  designate(x0: number, y0: number, x1: number, y1: number, z: number, mark: Mark): void {
    const m = this.map;
    for (let y = Math.max(0, Math.min(y0, y1)); y <= Math.min(m.h - 1, Math.max(y0, y1)); y++)
      for (let x = Math.max(0, Math.min(x0, x1)); x <= Math.min(m.w - 1, Math.max(x0, x1)); x++) {
        const i = m.idx(x, y, z);
        if (mark === Mark.None) m.marks[i] = Mark.None;
        else if (mark === Mark.Stair && (m.tiles[i] === Tile.Open || TILE_INFO[m.tiles[i]].digTime > 0)) m.marks[i] = Mark.Stair;
        // Excavar no pisa una escalera marcada: la escalera ya incluye excavar (REV2-04).
        else if (TILE_INFO[m.tiles[i]].digTime > 0 && !(mark === Mark.Dig && m.marks[i] === Mark.Stair)) m.marks[i] = mark;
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
