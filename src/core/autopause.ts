/**
 * Pausa automática (EXP-03, tabla de docs/experiencia/jugabilidad.md §3.4; decisión "Solo lo importante pausa",
 * 2026-12-18). Funciones puras: el worker las aplica después de cada tick con las cartas nuevas y los hechos (SimEvent)
 * de ese tick. No tocan la simulación: la pausa es de la pantalla, así que el modo no cambia la partida.
 *
 * Dos modos (en el ajuste de autonomía, "¿Cuándo paran el juego?"):
 *
 *  - **Solo lo importante** (de fábrica). Pausa solo lo de `importantCard` (abajo: amenazas, peligro de muerte,
 *    ataques, la era) y la comida casi agotada (`foodPauses`). Una muerte no pausa: frena a 1× y lo dice. Lo demás
 *    (cartas con opciones, malas, crisis) no pausa: la carta espera en Pendientes y, si nadie responde en
 *    CARD_TIMEOUT, la simulación elige la opción por defecto (`Sim.expireCards`) y lo anota.
 *  - **Preguntar todo** (lo de antes, más lo importante):
 *
 * | Qué pasa                              | Pausa                         |
 * |---------------------------------------|-------------------------------|
 * | Carta roja (amenaza) o importante     | Siempre, y abre la carta      |
 * | Muerte de un colono                   | Siempre                       |
 * | Carta ámbar (mala)                    | Ajuste "pausar en malas" (sí) |
 * | Crisis de un colono                   | Ajuste "pausar en crisis" (sí)|
 * | Carta con opciones                    | Siempre                       |
 * | Carta azul o gris sin opciones        | Ajuste "pausar en todo" (no)  |
 *
 * Además, a 4× o más una carta ámbar o roja (en "Solo lo importante": una importante o una muerte) vuelve a 1×.
 */
import type { EventCard, CardGravity } from "./people/api";
import type { SimEvent } from "./sim";

/** "importante": solo lo que no puede esperar; "todo": cada carta con opciones o mala, como antes. */
export type PauseMode = "importante" | "todo";

export interface AutoPauseSettings {
  /** Modo (sin él, "importante": así lo reciben también los ajustes guardados antes de que existiera). */
  modo?: PauseMode;
  /** "Preguntar todo": pausar con cartas malas (ámbar). */
  bad: boolean;
  /** "Preguntar todo": pausar cuando un colono entra en crisis. */
  crisis: boolean;
  /** "Preguntar todo": pausar con cualquier carta, también las buenas y neutras. */
  all: boolean;
  /**
   * Fase 6e: pausar cuando algo se usa por primera vez (la tira de abajo). No por defecto (cimiento 19: el momento es
   * corto y sin pausa salvo que el jugador lo pida). Lo aplica la pantalla al mostrar la tira. Vale en los dos modos.
   */
  firsts?: boolean;
}

export const DEFAULT_AUTOPAUSE: Readonly<AutoPauseSettings> = { modo: "importante", bad: true, crisis: true, all: false, firsts: false };

export const modeOf = (s: AutoPauseSettings): PauseMode => (s.modo === "todo" ? "todo" : "importante");

/**
 * Cartas sin opciones ni color rojo que igual son de vida o muerte (su `source`): el frío y la fiebre que matan si
 * nadie hace nada (events/heridas.ts) y el ataque de una fiera que deja a alguien malherido (systems/stoneage.ts).
 */
export const DANGER_SOURCES: ReadonlySet<string> = new Set(["herida:frio", "herida:fiebre", "fauna:ataque", "criatura:albadon", "herida:muerte", "enfermeria:amputar"]); // E6: cortar para salvar

/** La era: empieza el paso, se gana, fracasa o se pierde (eras/index.ts). Las crisis del paso son `era_crisis_*`. */
export const ERA_SOURCES: ReadonlySet<string> = new Set(["era_transicion_inicio", "era_cambio", "era_fracaso", "era_retroceso"]);

/** ¿Es una crisis del paso de era? `era_crisis_*` (al Asentamiento), `era3_crisis_*`… (Bronce jugable) y `era7_*` a `era9_*` (eras jugables). */
export function esCrisisDeEra(src: string | undefined): boolean {
  return !!src && (src.startsWith("era_crisis") || /^era\d+_/.test(src));
}

/** Por qué una carta pausa en "Solo lo importante" (null: no pausa). Es la lista que se lee en decisiones.md. */
export type ImportantWhy = "amenaza" | "peligro" | "era" | "crisis_era";

/**
 * ¿Es de lo que pausa en "Solo lo importante"? En orden:
 *  1. amenaza (roja): derrumbe, crecida, sed sin agua a mano, el invierno o la sequía que no alcanzan, la era que se
 *     pierde, "Fin de un capítulo": un ataque o la última comida o el último agua;
 *  2. peligro de muerte inminente o un ataque que deja a alguien malherido (DANGER_SOURCES);
 *  3. la era: empieza el paso, se gana, fracasa o se pierde (ERA_SOURCES);
 *  4. las crisis del paso de era (`era_crisis_*`, `era3_crisis_*`…): deciden si la colonia pasa o no, y su opción por defecto no
 *     mira los medidores, así que no se eligen solas sin preguntar.
 * Todo lo demás tiene una opción por defecto sensata (content.test.ts lo revisa) y se resuelve sola.
 */
export function importantCard(c: Pick<EventCard, "gravity" | "source" | "options">): ImportantWhy | null {
  if (gravityOf(c) === "amenaza") return "amenaza";
  const src = c.source ?? "";
  if (DANGER_SOURCES.has(src)) return "peligro";
  if (ERA_SOURCES.has(src)) return "era";
  if (esCrisisDeEra(src)) return "crisis_era";
  return null;
}

export interface PauseDecision {
  /** Pausar (puede ser false si solo hay que frenar a 1× o avisar). */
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
export function cardPauses(c: Pick<EventCard, "gravity" | "options" | "source" | "junta">, s: AutoPauseSettings): boolean {
  // Un juego desquiciado: el golpe que llegó pegado a otro ("Mala noche: …") va en la pausa del primero.
  if (c.junta !== undefined) return false;
  if (importantCard(c)) return true;
  if (modeOf(s) === "importante") return false;
  const g = gravityOf(c);
  if (c.options.length > 0) return true;
  if (g === "mala") return s.bad;
  return s.all;
}

/**
 * ¿Pausa el aviso de comida de la pantalla (pending.ts, `foodWarning`)? Etapa 1: quedan menos de 3 días; etapa 2:
 * menos de medio día o alguien con hambre crítica. En "Solo lo importante", solo la 2 (la última comida); la 1 queda
 * en Pendientes y en un aviso corto.
 */
export function foodPauses(stage: number, s: AutoPauseSettings): boolean {
  if (stage >= 2) return true;
  return modeOf(s) === "todo" && s.bad && stage >= 1;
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
  const todo = modeOf(s) === "todo";
  let openCard: number | null = null;
  let slowDown = false;
  const best = { rank: 99, reason: "" }; // lo más grave da el texto
  const quiet = { rank: 99, reason: "" }; // lo que solo frena (una muerte en "Solo lo importante")
  const take = (b: typeof best, r: number, text: string) => {
    if (r < b.rank) {
      b.rank = r;
      b.reason = text;
    }
  };
  for (const c of newCards) {
    const g = gravityOf(c);
    const imp = importantCard(c);
    if (imp || (todo && (g === "amenaza" || g === "mala"))) slowDown = true;
    if (!cardPauses(c, s)) continue;
    if (g === "amenaza" || imp) {
      if (openCard === null) openCard = c.id;
      take(best, 0, c.title);
    } else take(best, g === "mala" ? 3 : c.options.length ? 2 : 5, c.title);
  }
  for (const e of events) {
    if (e.type === "death") {
      const text = `${nameOfAgent(e.agent)} murió de ${e.cause}`;
      if (todo) take(best, 1, text);
      else {
        take(quiet, 1, text);
        slowDown = true;
      }
    } else if (e.type === "crisis" && s.crisis && todo) take(best, 4, `${nameOfPerson(e.person)} está en crisis`);
  }
  const pause = best.rank !== 99;
  const reason = pause ? best.reason : quiet.reason;
  return pause || slowDown ? { pause, reason, openCard, slowDown } : null;
}
