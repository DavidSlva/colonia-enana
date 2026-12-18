/**
 * Pistas contextuales v1 (EXP-06): elige qué pista de src/content/hints.ts mostrar y cuándo.
 * Sin DOM: la pantalla le avisa los momentos, le pasa las métricas y dibuja la burbuja.
 *
 *  - Una a la vez; al menos GAP_MS reales entre el cierre de una y la siguiente.
 *  - Cada pista sale una sola vez por partida (por semilla). "Ya sé esto" silencia su tema para siempre.
 *  - Las vistas alguna vez quedan para Menú → Guía.
 *  - Los momentos esperan MOMENT_TTL_MS; si no hubo hueco, se olvidan (una pista vieja confunde más que ayuda).
 * El estado va en localStorage (es del jugador, no de la partida).
 */
import type { Condicion, Momento, Pista } from "../content/types";

export const GAP_MS = 40_000;
export const MOMENT_TTL_MS = 180_000;

export interface HintState {
  /** Pistas vistas alguna vez (para la guía), en orden. */
  seen: string[];
  /** Temas silenciados con "Ya sé esto". */
  muted: string[];
  /** Pistas vistas en la partida actual. */
  game: { seed: number; ids: string[] };
}

export interface HintStorage {
  load(): HintState | null;
  save(s: HintState): void;
}

export const HINTS_KEY = "colonia-enana:pistas";

export const localHintStorage: HintStorage = {
  load() {
    try {
      const raw = localStorage.getItem(HINTS_KEY);
      return raw ? (JSON.parse(raw) as HintState) : null;
    } catch {
      return null;
    }
  },
  save(s) {
    try {
      localStorage.setItem(HINTS_KEY, JSON.stringify(s));
    } catch {
      /* vale para esta sesión */
    }
  },
};

/** Evalúa una condición de pista con las métricas de la colonia. Las condiciones que no son de métricas no se cumplen. */
export function holds(c: Condicion, m: Record<string, number>): boolean {
  if (!("m" in c)) return false;
  const cur = m[c.m];
  if (cur === undefined) return false;
  const v = c.porColono ? c.v * (m.poblacion ?? 0) : c.v;
  switch (c.op) {
    case "<":
      return cur < v;
    case "<=":
      return cur <= v;
    case ">":
      return cur > v;
    case ">=":
      return cur >= v;
    case "==":
      return cur === v;
  }
  return false;
}

export class HintEngine {
  private st: HintState;
  private moments = new Map<Momento, number>();
  /** Pista a la vista (id) o null. */
  current: string | null = null;
  private lastClosed = -Infinity;

  constructor(
    private readonly pistas: readonly Pista[],
    private readonly store: HintStorage = localHintStorage,
  ) {
    const s = store.load();
    this.st = {
      seen: Array.isArray(s?.seen) ? s!.seen : [],
      muted: Array.isArray(s?.muted) ? s!.muted : [],
      game: s?.game && Array.isArray(s.game.ids) ? s.game : { seed: -1, ids: [] },
    };
  }

  /** Partida actual (otra semilla = las pistas vuelven a salir, salvo los temas silenciados). */
  setGame(seed: number): void {
    if (this.st.game.seed === seed) return;
    this.st.game = { seed, ids: [] };
    this.moments.clear();
    this.save();
  }

  moment(m: Momento, now: number): void {
    this.moments.set(m, now);
  }

  /** Pista que toca mostrar ahora, o null. `blocked`: hay una carta, un panel o la ficha abiertos. */
  pick(metrics: Record<string, number> | null, now: number, blocked: boolean): Pista | null {
    if (this.current || blocked || now - this.lastClosed < GAP_MS) return null;
    for (const [m, t] of this.moments) if (now - t > MOMENT_TTL_MS) this.moments.delete(m);
    let best: Pista | null = null;
    for (const p of this.pistas) {
      if (best && p.prioridad <= best.prioridad) continue;
      if (this.st.game.ids.includes(p.id) || this.st.muted.includes(p.tema)) continue;
      const ok = p.momento ? this.moments.has(p.momento) : !!p.si && !!metrics && p.si.every((c) => holds(c, metrics));
      if (ok) best = p;
    }
    return best;
  }

  /** Pista pedida a propósito (al tocar un encargo): ignora el intervalo y los temas silenciados. */
  get(id: string): Pista | null {
    return this.pistas.find((p) => p.id === id) ?? null;
  }

  shown(p: Pista): void {
    this.current = p.id;
    if (!this.st.game.ids.includes(p.id)) this.st.game.ids.push(p.id);
    if (!this.st.seen.includes(p.id)) this.st.seen.push(p.id);
    this.save();
  }

  closed(now: number): void {
    if (!this.current) return;
    this.current = null;
    this.lastClosed = now;
  }

  /** Se tapó antes de leerla (se abrió una carta): vuelve a la fila sin contar el intervalo. */
  requeue(p: Pista): void {
    if (this.current === p.id) this.current = null;
    this.st.game.ids = this.st.game.ids.filter((id) => id !== p.id);
    this.save();
  }

  /** "Ya sé esto": silencia el tema de la pista. */
  mute(p: Pista, now: number): void {
    if (!this.st.muted.includes(p.tema)) this.st.muted.push(p.tema);
    this.save();
    this.closed(now);
  }

  /** Vuelve a activar todos los temas silenciados. */
  unmuteAll(): void {
    this.st.muted = [];
    this.save();
  }

  /** Pistas vistas alguna vez, en orden, para Menú → Guía. */
  seenList(): Pista[] {
    return this.st.seen.map((id) => this.get(id)).filter((p): p is Pista => !!p);
  }

  get mutedCount(): number {
    return this.st.muted.length;
  }

  private save(): void {
    this.store.save(this.st);
  }
}
