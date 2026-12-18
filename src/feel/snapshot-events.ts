/**
 * Traduce las instantáneas del worker a eventos de "sensación".
 *
 * Si la instantánea trae `events` (hechos explícitos del núcleo: excavación, mineral, nivel, crisis y
 * muerte, con posición exacta en cualquier nivel), se usan esos y no se deducen. El resto se sigue
 * deduciendo comparando dos instantáneas seguidas (y todo, como respaldo, si `events` falta).
 *
 * Qué deduce:
 * - Casillas sólidas que pasan a abiertas en el nivel visible → "dig.done" (con material).
 * - Colonos trabajando junto a una casilla marcada para excavar → "dig" (golpe), ~1 cada 0,7 s.
 * - Casillas que pasan a huerto → "farm.planted".
 * - Mensajes nuevos del registro (mineral, muerte, nivel, "no puede") → eventos.
 * - Colonos que entran o salen de crisis, que mueren o que pasan hambre crítica.
 * - Cartas nuevas → "card" (con tono adivinado por palabras).
 * - Amanecer, anochecer y cambio de estación según el tick.
 * - Estado de la colonia → "colony" (música), como mucho 1 vez por segundo.
 */
import type { Snapshot, ColonistSummary } from "../core/protocol";
import type { EventCard } from "../core/people/api";
import { AGENT_STRIDE, A_X, A_Y, A_ACT, A_HUNGER, A_FLAGS, FLAG_DRAFTED } from "../core/protocol";
import { TICKS_PER_DAY, TICKS_PER_SEASON, SEASONS } from "../core/calendar";
import { materialOfTile, type FeedbackEvents, type FeedbackType } from "./feedback";

export type Emit = <K extends FeedbackType>(type: K, payload: FeedbackEvents[K]) => void;

/** Valores de src/core/map.ts y agents.ts (const enum: se repiten aquí para no depender del orden). */
const T_OPEN = 0, T_FARM = 6, T_STAIR = 7;
const ACT_WORKING = 2;
const MARK_DIG = 1, MARK_STAIR = 2;
/** Hambre (0..255) desde la que se avisa; con histéresis para no repetir. */
export const HUNGER_WARN = 200;
const HUNGER_CLEAR = 150;
/** Máximo de eventos ubicados por instantánea (el resto se resume en uno). */
const MAX_POS_EVENTS = 6;

const BAD_WORDS = /incursi|ataque|muri|muerte|enferm|plaga|derrumb|hambre|incendio|crisis|robo|pelea|herid/i;
const GOOD_WORDS = /llega|naci|boda|regalo|cosecha|descubr|inspir|tesoro|mineral|celebr|amist/i;

/**
 * Tono del sonido de una carta. Manda la gravedad que pone la simulación (EXP-02); las palabras solo se usan
 * con cartas viejas o de módulos que todavía no la ponen.
 */
export function cardTone(c: Pick<EventCard, "title" | "text" | "gravity">): "good" | "bad" | "neutral" {
  if (c.gravity === "buena") return "good";
  if (c.gravity === "mala" || c.gravity === "amenaza") return "bad";
  if (c.gravity === "neutra") return "neutral";
  const s = `${c.title} ${c.text}`;
  if (BAD_WORDS.test(s)) return "bad";
  if (GOOD_WORDS.test(s)) return "good";
  return "neutral";
}

/** Mensajes nuevos: los que están antes del primer mensaje que ya conocíamos (log con unshift). */
export function newLogLines(prev: readonly string[], next: readonly string[]): string[] {
  if (!prev.length) return [];
  const head = prev[0];
  const i = next.indexOf(head);
  if (i === 0) {
    // ¿Se repitió el mismo mensaje? Comparar el desplazamiento del resto.
    return [];
  }
  return i < 0 ? next.slice() : next.slice(0, i);
}

export class SnapshotWatcher {
  private prev: Snapshot | null = null;
  private colonists = new Map<number, ColonistSummary>();
  private seenCards = new Set<number>();
  private hungry = new Set<number>();
  private lastHit = new Map<number, number>();
  private lastColonyMs = -Infinity;
  private recentDeathTick = -Infinity;
  private primed = false;
  private oreSeenThisSnap = false;
  /** La instantánea trae hechos explícitos: no deducir excavación, mineral, nivel, crisis ni muerte. */
  private explicit = false;

  constructor(private readonly emit: Emit, private readonly now: () => number = () => performance.now()) {}

  /** Llamar con cada instantánea recibida del worker, antes de dibujar. */
  update(s: Snapshot): void {
    const p = this.prev;
    const nowMs = this.now();
    this.oreSeenThisSnap = false;
    this.explicit = s.events !== undefined;
    if (s.events) this.explicitEvents(s);
    if (p && p.z !== s.z) this.emit("ui.depth", { z: s.z, from: p.z });
    if (p && p.z === s.z && p.w === s.w && p.h === s.h && p.tiles.length === s.tiles.length) this.diffTiles(p, s);
    this.digHits(s, nowMs);
    if (p) this.time(p.tick, s.tick);
    if (p) this.log(p.log, s.log, s);
    if (s.colonists) this.people(s, s.colonists);
    if (s.cards) this.cards(s.cards);
    this.hunger(s);
    if (nowMs - this.lastColonyMs >= 1000 && s.colonists) {
      this.lastColonyMs = nowMs;
      this.colony(s, s.colonists);
    }
    this.prev = s;
    this.primed = true;
  }

  /** Hechos explícitos del núcleo (con posición exacta, también en otros niveles). */
  private explicitEvents(s: Snapshot): void {
    let n = 0;
    for (const e of s.events!) {
      const pos = { x: e.x, y: e.y, z: e.z };
      switch (e.type) {
        case "dig": {
          const m = materialOfTile(e.tile) ?? "rock";
          if (n++ < MAX_POS_EVENTS) this.emit("dig.done", { material: m, ...pos });
          if (e.ore) this.emit("ore.found", pos);
          break;
        }
        case "levelup":
          this.emit("levelup", { ...pos, name: e.name, skill: e.skill, level: e.level });
          break;
        case "crisis":
          this.emit("crisis", { ...pos, name: e.name, kind: e.kind.toLowerCase() });
          break;
        case "crisis.end":
          this.emit("crisis.end", { ...pos, name: e.name });
          break;
        case "death":
          this.recentDeathTick = s.tick;
          if (e.cause === "vejez") this.emit("death.old", { ...pos, name: e.name });
          else this.emit("death", { ...pos, name: e.name, cause: e.cause });
          break;
        case "birth":
          this.emit("birth", { ...pos, name: e.name, parents: e.parents, gen: e.gen });
          break;
      }
    }
  }

  private diffTiles(p: Snapshot, s: Snapshot): void {
    let n = 0;
    const w = s.w;
    for (let i = 0; i < s.tiles.length; i++) {
      const a = p.tiles[i];
      const b = s.tiles[i];
      if (a === b) continue;
      const x = i % w;
      const y = (i / w) | 0;
      const m = materialOfTile(a);
      if (m && (b === T_OPEN || b === T_STAIR)) {
        if (this.explicit) continue;
        if (n++ < MAX_POS_EVENTS) this.emit("dig.done", { material: m, x, y, z: s.z });
        if (m === "ore") {
          this.oreSeenThisSnap = true;
          this.emit("ore.found", { x, y, z: s.z });
        }
      } else if (b === T_FARM && a !== T_FARM) {
        if (n++ < MAX_POS_EVENTS) this.emit("farm.planted", { x, y, z: s.z });
      }
    }
  }

  /** Golpes de pico: colono trabajando al lado de una casilla sólida marcada. */
  private digHits(s: Snapshot, nowMs: number): void {
    const ag = s.agents;
    const w = s.w;
    let n = 0;
    for (let k = 0; k + AGENT_STRIDE <= ag.length && n < MAX_POS_EVENTS; k += AGENT_STRIDE) {
      if (ag[k + A_ACT] !== ACT_WORKING) continue;
      const x = ag[k + A_X];
      const y = ag[k + A_Y];
      const id = k / AGENT_STRIDE + 100000 * s.z;
      const last = this.lastHit.get(id) ?? -Infinity;
      if (nowMs - last < 700) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]]) {
        const tx = x + dx;
        const ty = y + dy;
        if (tx < 0 || ty < 0 || tx >= w || ty >= s.h) continue;
        const i = ty * w + tx;
        const mk = s.marks[i];
        const mat = materialOfTile(s.tiles[i]);
        if (mat && (mk & (MARK_DIG | MARK_STAIR))) {
          this.lastHit.set(id, nowMs);
          this.emit("dig", { material: mat, x: tx, y: ty, z: s.z });
          n++;
          break;
        }
      }
    }
  }

  private time(a: number, b: number): void {
    if (b <= a) return;
    const half = TICKS_PER_DAY / 2;
    if (Math.floor(b / TICKS_PER_SEASON) > Math.floor(a / TICKS_PER_SEASON)) {
      const season = Math.floor(b / TICKS_PER_SEASON) % SEASONS.length;
      this.emit("season", { season, name: SEASONS[season] });
    } else if (Math.floor(b / TICKS_PER_DAY) > Math.floor(a / TICKS_PER_DAY)) {
      this.emit("day", { day: Math.floor(b / TICKS_PER_DAY) });
    } else if (Math.floor((b + half) / TICKS_PER_DAY) > Math.floor((a + half) / TICKS_PER_DAY)) {
      this.emit("dusk", {});
    }
  }

  private log(prev: readonly string[], next: readonly string[], s: Snapshot): void {
    for (const line of newLogLines(prev, next)) {
      let m: RegExpMatchArray | null;
      if (this.explicit) {
        if (/no puede|no se pudo|no hay trabajo|no obedece|no responde/i.test(line)) this.emit("ui.denied", { reason: line });
        continue;
      }
      if (/mineral/i.test(line)) {
        // Si se excavó en el nivel visible ya salió con posición (diffTiles); si no, sin posición.
        if (!this.oreSeenThisSnap) this.emit("ore.found", {});
      } else if ((m = line.match(/^(.+?) murió de (.+?)\.?$/)) && !s.colonists && !this.colonists.size) {
        this.emit("death", { name: m[1], cause: m[2] });
      } else if ((m = line.match(/^(.+?) (?:es ahora maestro|ya es .+?) en (.+?)\.?$/))) {
        const c = [...this.colonists.values()].find((k) => k.name === m![1]);
        this.emit("levelup", { name: m[1], skill: m[2], ...(c ? { x: c.x, y: c.y, z: c.z } : {}) });
      } else if (/no puede|no se pudo|no hay trabajo|no obedece|no responde/i.test(line)) {
        this.emit("ui.denied", { reason: line });
      }
    }
  }

  private people(s: Snapshot, list: ColonistSummary[]): void {
    // Llegadas solo si ya se conocía la lista (la primera lista de una partida no es una llegada).
    const known = this.colonists.size > 0;
    for (const c of list) {
      const old = this.colonists.get(c.agent);
      if (old && this.primed && !this.explicit) {
        const pos = { x: c.x, y: c.y, z: c.z };
        if (!old.dead && c.dead) {
          this.recentDeathTick = s.tick;
          this.emit("death", { ...pos, name: c.name });
        } else if (!old.inBreak && c.inBreak) this.emit("crisis", { ...pos, name: c.name });
        else if (old.inBreak && !c.inBreak && !c.dead) this.emit("crisis.end", { ...pos, name: c.name });
      } else if (!old && known && !c.dead) {
        this.emit("arrival", { x: c.x, y: c.y, z: c.z, name: c.name });
      }
      this.colonists.set(c.agent, c);
    }
  }

  private hunger(s: Snapshot): void {
    const ag = s.agents;
    for (let k = 0; k + AGENT_STRIDE <= ag.length; k += AGENT_STRIDE) {
      const id = k / AGENT_STRIDE;
      const h = ag[k + A_HUNGER];
      if (h >= HUNGER_WARN && !this.hungry.has(id)) {
        this.hungry.add(id);
        if (this.primed) this.emit("need.warning", { x: ag[k + A_X], y: ag[k + A_Y], z: s.z, need: "tiene mucha hambre" });
      } else if (h < HUNGER_CLEAR) this.hungry.delete(id);
    }
  }

  private cards(list: EventCard[]): void {
    for (const c of list) {
      if (this.seenCards.has(c.id)) continue;
      this.seenCards.add(c.id);
      if (this.primed) this.emit("card", { tone: cardTone(c), title: c.title });
    }
  }

  private colony(s: Snapshot, list: ColonistSummary[]): void {
    const living = list.filter((c) => !c.dead);
    const moods = living.map((c) => c.mood).filter((m): m is number => m !== null);
    let drafted = 0;
    for (let k = 0; k + AGENT_STRIDE <= s.agents.length; k += AGENT_STRIDE) if (s.agents[k + A_FLAGS] & FLAG_DRAFTED) drafted++;
    this.emit("colony", {
      avgMood: moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null,
      alive: s.alive,
      inBreak: living.filter((c) => c.inBreak).length,
      hungry: this.hungry.size,
      drafted: Math.max(drafted, living.filter((c) => c.drafted).length),
      recentDeath: s.tick - this.recentDeathTick < TICKS_PER_DAY,
      food: s.stock.food,
    });
  }
}
