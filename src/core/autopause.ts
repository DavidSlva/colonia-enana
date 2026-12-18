/**
 * Pausa automática (EXP-03, tabla de docs/experiencia/jugabilidad.md §3.4). Funciones puras: el worker
 * las aplica después de cada tick con las cartas nuevas y los hechos (SimEvent) de ese tick.
 *
 * | Qué pasa                              | Pausa                         |
 * |---------------------------------------|-------------------------------|
 * | Carta roja (amenaza)                  | Siempre, y abre la carta      |
 * | Muerte de un colono                   | Siempre                       |
 * | Carta ámbar (mala)                    | Ajuste "pausar en malas" (sí) |
 * | Crisis de un colono                   | Ajuste "pausar en crisis" (sí)|
 * | Carta con opciones                    | Siempre                       |
 * | Carta azul o gris sin opciones        | Ajuste "pausar en todo" (no)  |
 *
 * Además, a 4× o más una carta ámbar o roja vuelve la velocidad a 1×.
 */
import type { EventCard, CardGravity } from "./people/api";
import type { SimEvent } from "./sim";

export interface AutoPauseSettings {
  /** Pausar con cartas malas (ámbar). */
  bad: boolean;
  /** Pausar cuando un colono entra en crisis. */
  crisis: boolean;
  /** Pausar con cualquier carta, también las buenas y neutras. */
  all: boolean;
  /**
   * Fase 6e: pausar cuando algo se usa por primera vez (la tira de abajo). No por defecto (cimiento 19: el momento es
   * corto y sin pausa salvo que el jugador lo pida). Lo aplica la pantalla al mostrar la tira.
   */
  firsts?: boolean;
}

export const DEFAULT_AUTOPAUSE: Readonly<AutoPauseSettings> = { bad: true, crisis: true, all: false, firsts: false };

export interface PauseDecision {
  /** Pausar (puede ser false si solo hay que frenar a 1×). */
  pause: boolean;
  /** Texto corto para la pantalla ("Murió Erza Musgo", "Carta: …"). */
  reason: string;
  /** Carta que hay que abrir al pausar (amenazas). */
  openCard: number | null;
  /** Volver a 1× (carta ámbar o roja). */
  slowDown: boolean;
}

function gravityOf(c: Pick<EventCard, "gravity">): CardGravity {
  return c.gravity ?? "neutra";
}

/** ¿Pausa esta carta con estos ajustes? */
export function cardPauses(c: Pick<EventCard, "gravity" | "options">, s: AutoPauseSettings): boolean {
  const g = gravityOf(c);
  if (g === "amenaza" || c.options.length > 0) return true;
  if (g === "mala") return s.bad;
  return s.all;
}

/**
 * Decide si hay que pausar (o frenar) tras un tick. `nameOfAgent` y `nameOfPerson` dan los nombres del texto.
 * Devuelve null si nada lo pide.
 */
export function decidePause(
  newCards: readonly EventCard[],
  events: readonly SimEvent[],
  s: AutoPauseSettings,
  nameOfAgent: (agent: number) => string = () => "Un colono",
  nameOfPerson: (person: number) => string = () => "Un colono",
): PauseDecision | null {
  let openCard: number | null = null;
  let slowDown = false;
  const best = { rank: 99, reason: "" }; // lo más grave da el texto
  const take = (r: number, text: string) => {
    if (r < best.rank) {
      best.rank = r;
      best.reason = text;
    }
  };
  for (const c of newCards) {
    const g = gravityOf(c);
    if (g === "amenaza" || g === "mala") slowDown = true;
    if (!cardPauses(c, s)) continue;
    if (g === "amenaza") {
      if (openCard === null) openCard = c.id;
      take(0, c.title);
    } else take(g === "mala" ? 3 : c.options.length ? 2 : 5, c.title);
  }
  for (const e of events) {
    if (e.type === "death") take(1, `${nameOfAgent(e.agent)} murió de ${e.cause}`);
    else if (e.type === "crisis" && s.crisis) take(4, `${nameOfPerson(e.person)} está en crisis`);
  }
  const pause = best.rank !== 99;
  return pause || slowDown ? { pause, reason: best.reason, openCard, slowDown } : null;
}
