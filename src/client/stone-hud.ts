/**
 * Lo de la Era de la Piedra Viva que usa el primer cuadro (bundle principal): animales y hogueras de la foto, el costo
 * de la hoguera y del huerto, y la deducción de hechos para sonido y efectos (caza, heridas, fuego). Las tarjetas
 * (animal, hoguera, almacén) van en stone-ui.ts, que se carga con los paneles (src/client/paneles.ts). bundle-1,
 * 2026-12-26: aparte para que la tabla de especies (core/systems/fauna.ts) no entre al bundle principal.
 */
import {
  type Snapshot, FAUNA_STRIDE, F_ID, F_SPECIES, F_X, F_Y, F_FLAGS, FA_HUNTED, HEARTH_LIT, HEARTH_DOZING, HEARTH_VELA,
} from "../core/protocol";
import type { FeedbackEvents, FeedbackType } from "../feel";
import { FARM_COST, HEARTH_COST } from "../core/systems/tuning";

/** Piedra que cuesta una hoguera (HEARTH_COST de systems/tuning.ts). */
export const HEARTH_STONE = HEARTH_COST;

/** REV6C-02: lo que dice el menú Construir del huerto, armado con FARM_COST (antes decía 5 y cuesta 2). */
export function farmCostLabel(): string {
  return `${FARM_COST} 🪨 por casilla · da hongos`;
}

export interface AnimalAt {
  id: number;
  species: number;
  x: number;
  y: number;
  flags: number;
}

/** Animales de la foto (nivel visible). */
export function animalsOf(s: Snapshot | null): AnimalAt[] {
  const fa = s?.fauna;
  const out: AnimalAt[] = [];
  if (!fa) return out;
  for (let k = 0; k + FAUNA_STRIDE <= fa.length; k += FAUNA_STRIDE)
    out.push({ id: fa[k + F_ID], species: fa[k + F_SPECIES], x: fa[k + F_X], y: fa[k + F_Y], flags: fa[k + F_FLAGS] });
  return out;
}

/** Animal más cercano a la casilla (fraccionaria) dentro de `radius` casillas, o null. */
export function animalNear(s: Snapshot | null, tx: number, ty: number, radius: number): AnimalAt | null {
  let best: AnimalAt | null = null;
  let bd = radius * radius;
  for (const a of animalsOf(s)) {
    const dx = a.x + 0.5 - tx, dy = a.y + 0.5 - ty;
    const d = dx * dx + dy * dy;
    if (d <= bd) {
      bd = d;
      best = a;
    }
  }
  return best;
}

/**
 * Hoguera del nivel visible en (x, y): encendida o no, dormida ahora (brasa tapada, fase 6e) y con luz toda la noche;
 * null si no hay.
 */
export function hearthAt(s: Snapshot | null, x: number, y: number): { lit: boolean; dozing: boolean; vela: boolean } | null {
  const h = s?.hearths;
  if (!h) return null;
  for (let k = 0; k + 2 < h.length; k += 3)
    if (h[k] === x && h[k + 1] === y) return { lit: (h[k + 2] & HEARTH_LIT) !== 0, dozing: (h[k + 2] & HEARTH_DOZING) !== 0, vela: (h[k + 2] & HEARTH_VELA) !== 0 };
  return null;
}

/** ¿Una hoguera en (x, y) quedaría pegada (8 vecinos) a hongos o a un huerto? (riesgo de chispas). */
export function hearthRisk(s: Snapshot, x: number, y: number): boolean {
  const FUNGUS = 4, FARM = 6;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= s.w || ny >= s.h) continue;
      const t = s.tiles[ny * s.w + nx];
      if (t === FUNGUS || t === FARM) return true;
    }
  return false;
}

type Emit = <K extends FeedbackType>(type: K, payload: FeedbackEvents[K]) => void;

/**
 * Deduce hechos de la edad de piedra comparando fotos (el núcleo no los anota como SimEvent): presa abatida
 * (línea "X cazó un …" + el animal marcado que desapareció), heridas (línea "hirió levemente" o carta "hirió a")
 * y hogueras que prenden o se apagan en el nivel visible.
 */
export class StoneWatcher {
  private prev: Snapshot | null = null;
  private seenCards = new Set<number>();
  private primed = false;

  constructor(private readonly emit: Emit) {}

  update(s: Snapshot, colonistPos: (name: string) => { x: number; y: number; z: number } | null): void {
    const p = this.prev;
    if (p && p.z === s.z && p.tick !== s.tick) {
      // Hogueras del nivel visible: prende o se apaga.
      const was = new Map<number, number>();
      const ph = p.hearths ?? new Int16Array(0);
      for (let k = 0; k + 2 < ph.length; k += 3) was.set(ph[k + 1] * s.w + ph[k], ph[k + 2]);
      const h = s.hearths ?? new Int16Array(0);
      for (let k = 0; k + 2 < h.length; k += 3) {
        const before = was.get(h[k + 1] * s.w + h[k]);
        const pos = { x: h[k], y: h[k + 1], z: s.z };
        // Dormir o despertar la brasa no es prender ni apagar (fase 6e): solo cuenta el bit de encendida.
        const on = (h[k + 2] & HEARTH_LIT) !== 0, wasOn = before !== undefined && (before & HEARTH_LIT) !== 0;
        if (on && !wasOn) this.emit("hearth.lit", pos);
        else if (!on && wasOn) this.emit("hearth.out", pos);
      }
    }
    if (p && p.tick !== s.tick) {
      const fresh = newLines(p.log, s.log);
      for (const line of fresh) {
        let m: RegExpMatchArray | null;
        if ((m = line.match(/^(.+?) cazó (?:un|una) (.+?): \+(\d+) de comida/))) {
          const pos = p.z === s.z ? vanishedHunted(p, s) : null;
          this.emit("hunt.kill", { name: m[1], species: m[2], meat: Number(m[3]), ...(pos ?? {}) });
        } else if ((m = line.match(/^(.+?) hirió levemente a (.+?)\.$/))) {
          this.emit("injury", { by: m[1], name: m[2], grave: false, ...(colonistPos(m[2]) ?? {}) });
        }
      }
    }
    if (s.cards) {
      for (const c of s.cards) {
        if (this.seenCards.has(c.id)) continue;
        this.seenCards.add(c.id);
        const m = this.primed ? c.title.match(/^(.+?) hirió a (.+)$/) : null;
        if (m) this.emit("injury", { by: m[1], name: m[2], grave: true, ...(colonistPos(m[2]) ?? {}) });
      }
      this.primed = true;
    }
    this.prev = s;
  }
}

/** Líneas nuevas del registro (se agregan al principio). */
function newLines(prev: readonly string[], next: readonly string[]): string[] {
  if (!prev.length) return [];
  const i = next.indexOf(prev[0]);
  return i < 0 ? next.slice(0, 3) : next.slice(0, i);
}

/** Posición de un animal marcado para cazar que estaba en la foto anterior y ya no está. */
function vanishedHunted(p: Snapshot, s: Snapshot): { x: number; y: number; z: number } | null {
  const now = new Set(animalsOf(s).map((a) => a.id));
  for (const a of animalsOf(p)) if (a.flags & FA_HUNTED && !now.has(a.id)) return { x: a.x, y: a.y, z: p.z };
  return null;
}
