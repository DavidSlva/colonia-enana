/**
 * Cola "Pendientes" (EXP-04, jugabilidad.md §3.5): lo que pide atención, de lo más urgente a lo menos.
 * Función pura: la pantalla le pasa lo que sabe (foto, cartas leídas, muertes sin ver…) y recibe la lista.
 *
 * Rangos: 1 carta de amenaza · 2 crisis o muerte nueva · 3 comida casi agotada o hambre · 4 herido grave ·
 * 5 carta mala o con opciones · 6 marcas que nadie alcanza, comida para pocos días, hogueras sin combustible y
 * "no hay dónde hacer rincones" (fase 6a) ·
 * 7 colono ocioso y por qué no nacen niños ("Sin hijos: …", desde el día 15) ·
 * (fase 5: 3 retroceso de era en curso · 5 crisis de la transición · 6 saber en peligro o medidor bajo el piso ·
 *  7 línea de indagación sin nadie) ·
 * 8 encargo o hito cumplido · 9 carta sin leer.
 * Una carta informativa (sin opciones) sale de la cola en cuanto se lee, aunque sea roja o ámbar (AUD3-01).
 */
import type { EventCard } from "../core/people/api";
import type { ColonistSummary, PendingItem, SlowInfo, SaberData } from "../core/protocol";
import type { EraView } from "../core/saber/api";
import { saberPending } from "./saber-hud";
import { eraPending } from "./eras-hud";

/** "Sin hijos: …" entra en Pendientes desde este día de la partida. */
export const GROWTH_FROM_DAY = 15;
/** Días de comida (un enano come ~1 ración por día). */
const FOOD_LOW_DAYS = 3;
const FOOD_CRITICAL_DAYS = 0.5;
/** Desde aquí el aviso de comida se olvida (histéresis: puede volver a pausar si vuelve a bajar). */
const FOOD_CLEAR_DAYS = 4;

export interface PendingInput {
  cards: readonly EventCard[];
  /** Cartas ya abiertas por el jugador en esta sesión (las de partidas guardadas traen `read`). */
  readCards: ReadonlySet<number>;
  colonists: readonly ColonistSummary[];
  /** Agentes muertos que el jugador todavía no vio (su ficha no se abrió). */
  newDeaths: ReadonlySet<number>;
  food: number;
  alive: number;
  hungry: number;
  slow: SlowInfo | null;
  /** Encargos e hitos cumplidos que el jugador no vio (títulos). */
  goalsDone: readonly string[];
  /** Fase 5: el saber y la era (si la partida los tiene). */
  saber?: SaberData | null;
  era?: EraView | null;
  /** Día de la partida (las ideas sin nadie no salen antes del día SABER_IDLE_FROM_DAY: REV5-14). */
  day?: number;
  /** Días seguidos que la transición lleva flaqueando, contados por la pantalla (null: no se sabe). */
  eraWeakDays?: number | null;
  /** Cartas que se eligieron solas y el jugador todavía no miró ("Solo lo importante pausa"). */
  defaults?: readonly { title: string; option: string }[];
}

export type FoodStage = 0 | 1 | 2;

/** 0 = bien, 1 = poca comida (< 3 días), 2 = casi nada (< medio día) o alguien con hambre crítica. */
export function foodStage(food: number, alive: number, hungry: number): FoodStage {
  if (alive <= 0) return 0;
  const days = food / alive;
  if (hungry > 0 || days < FOOD_CRITICAL_DAYS) return 2;
  return days < FOOD_LOW_DAYS ? 1 : 0;
}

/**
 * Histéresis del aviso de comida: avisa (y pausa) una vez al bajar de 3 días y otra vez solo si empeora
 * (medio día o hambre crítica). Se rearma al subir de FOOD_CLEAR_DAYS, o al salir del estado crítico.
 * Devuelve el nuevo nivel avisado y si hay que avisar ahora.
 */
export function foodWarning(warned: FoodStage, food: number, alive: number, hungry: number): { warned: FoodStage; warn: boolean } {
  const stage = foodStage(food, alive, hungry);
  if (stage > warned) return { warned: stage, warn: true };
  const days = alive > 0 ? food / alive : Infinity;
  if (stage === 0 && days >= FOOD_CLEAR_DAYS) return { warned: 0, warn: false };
  if (warned === 2 && stage === 1 && days >= 1.5) return { warned: 1, warn: false };
  return { warned, warn: false };
}

/**
 * ¿Ya se leyó? La marca `read` viene de la simulación (orden "read_card": se guarda con la partida); `readCards`
 * es lo que la pantalla abrió y todavía no volvió en una foto.
 */
export function cardRead(c: EventCard, readCards: ReadonlySet<number>): boolean {
  return !!c.read || readCards.has(c.id);
}

/** Cartas que piden atención (el número del botón de cartas): con opciones o informativas sin leer. */
export function unreadCardCount(cards: readonly EventCard[], readCards: ReadonlySet<number>): number {
  let n = 0;
  for (const c of cards) if (c.options.length > 0 || !cardRead(c, readCards)) n++;
  return n;
}

/** ¿Carta de una muerte? (needs.ts y la vejez de people.ts: con persona y causa "Murió …"). */
const isDeathCard = (c: EventCard) => c.personId !== undefined && !!c.cause?.startsWith("Murió");

/**
 * Orden de la pila de cartas (REV3-05): primero lo que pide atención y, dentro de cada grupo, LA MÁS NUEVA, para
 * que al volver no se abra un pronóstico viejo antes que lo que pasa ahora. Grupos: amenazas, muertes, cartas con
 * opciones, informativas sin leer y, al final, las ya leídas.
 */
export function orderCards<T extends EventCard>(cards: readonly T[], readCards: ReadonlySet<number>): T[] {
  const group = (c: EventCard): number => {
    const open = c.options.length > 0 || !cardRead(c, readCards);
    if (!open) return 4;
    if (c.gravity === "amenaza") return 0;
    if (isDeathCard(c)) return 1;
    return c.options.length > 0 ? 2 : 3;
  };
  return cards
    .map((c) => ({ c, g: group(c) }))
    .sort((a, b) => a.g - b.g || b.c.tick - a.c.tick || b.c.id - a.c.id)
    .map((x) => x.c);
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/**
 * Texto de una carta con opciones en Pendientes: el título y lo que se elige solo si nadie responde (la pantalla
 * recibe `porDefecto` del worker; sin él, solo el título).
 */
function optionsText(c: EventCard): string {
  const k = (c as { porDefecto?: number }).porDefecto;
  if (!c.options.length || k === undefined) return c.title;
  return `${c.title} · si no, «${c.options[k] ?? c.options[0]}»`;
}

export function buildPending(p: PendingInput): PendingItem[] {
  const out: PendingItem[] = [];
  for (const c of p.cards) {
    // Una carta informativa leída ya no pide nada, sea del color que sea (AUD3-01): su causa ya se vio.
    if (c.options.length === 0 && cardRead(c, p.readCards)) continue;
    const g = c.gravity ?? "neutra";
    if (g === "amenaza") out.push({ rank: 1, key: `c${c.id}`, icon: "⚠", text: c.title, action: { kind: "card", id: c.id } });
    else if (g === "mala" || c.options.length > 0)
      out.push({ rank: 5, key: `c${c.id}`, icon: g === "mala" ? "▲" : "📜", text: optionsText(c), action: { kind: "card", id: c.id } });
    else out.push({ rank: 9, key: `c${c.id}`, icon: g === "buena" ? "✦" : "📜", text: c.title, action: { kind: "card", id: c.id } });
  }
  for (const c of p.colonists) {
    if (c.dead && p.newDeaths.has(c.agent)) out.push({ rank: 2, key: `d${c.agent}`, icon: "🪦", text: `Murió ${c.name}`, action: { kind: "person", agent: c.agent } });
    else if (!c.dead && c.inBreak) out.push({ rank: 2, key: `b${c.agent}`, icon: "💢", text: `${c.name} está en crisis`, action: { kind: "person", agent: c.agent } });
  }
  const stage = foodStage(p.food, p.alive, p.hungry);
  if (stage === 2)
    out.push({
      rank: 3,
      key: "food",
      icon: "🍽",
      text: p.hungry > 0 ? `${p.hungry} ${plural(p.hungry, "pasa", "pasan")} hambre: planta huertos` : "Casi sin comida: planta huertos",
      action: { kind: "farm" },
    });
  else if (stage === 1) {
    const d = Math.max(1, Math.floor(p.food / p.alive));
    out.push({ rank: 6, key: "food", icon: "🍄", text: `Comida para ~${d} ${plural(d, "día", "días")}`, action: { kind: "farm" } });
  }
  const s = p.slow;
  if (s) {
    for (const i of s.injured) out.push({ rank: 4, key: `h${i.agent}`, icon: "🩹", text: `${i.name} está ${i.fem ? "herida" : "herido"} grave`, action: { kind: "person", agent: i.agent } });
    for (const u of s.unreachable)
      out.push({
        rank: 6,
        key: `u${u.z}`,
        icon: "🪜",
        text: u.z === 0 ? "Nadie llega a lo marcado arriba" : `Nadie llega al nivel −${u.z}`,
        action: { kind: "level", z: u.z, x: u.x, y: u.y },
      });
    // Fase 6b: sed sin la carta abierta (se respondió "Ahora no"): un toque abre el camino al agua.
    const th = s.thirst;
    if (th && !th.card && th.digging === 0)
      out.push({
        rank: 1,
        key: "thirst",
        icon: "💧",
        text: `${th.thirsty} ${plural(th.thirsty, "tiene", "tienen")} sed: abrir camino al agua`,
        action: { kind: "water_path" },
      });
    // Fase 6a: la colonia no encontró dónde hacer un lugar para dormir; la causa y, al tocar, dónde buscó.
    const ob = s.obras?.pendiente;
    if (ob) out.push({ rank: 6, key: "obras-sitio", icon: "🛏", text: ob.texto, action: ob.z >= 0 ? { kind: "level", z: ob.z, x: ob.x, y: ob.y } : { kind: "dig" } });
    // "Preguntan todo": lugares para dormir que esperan tu sí; al tocar, el primero.
    const pd = s.obras?.piden;
    if (pd) out.push({ rank: 5, key: "obras-piden", icon: "🛏", text: pd.texto, action: { kind: "level", z: pd.z, x: pd.x, y: pd.y } });
    // Fase 6a-2: el deseo de una sala nueva (lo trascendental lo decide el jugador) y quien no llega a su lugar.
    (s.obras?.avisos ?? []).forEach((av, k) =>
      out.push({ rank: 6, key: `obras-aviso-${k}`, icon: "🛏", text: av.texto, action: av.z >= 0 ? { kind: "level", z: av.z, x: av.x, y: av.y } : { kind: "dig" } }),
    );
    // Hogueras apagadas por falta de combustible (fase 3): la hoja de almacén dice de dónde sale.
    const st = s.stone;
    if (st && st.hearths > 0 && st.hearthsLit < st.hearths && st.fuel === 0)
      out.push({ rank: 6, key: "fuel", icon: "🔥", text: "Las hogueras se apagan: falta combustible", action: { kind: "store" } });
    // Por qué no crece (decisión "La colonia no crecía"): la causa corta; al tocar, el almacén dice la larga (Familias).
    // No antes del día GROWTH_FROM_DAY: los primeros días mandan la llegada y el primer encargo.
    const g = s.growth;
    if (g?.short && g.alive > 0 && (p.day ?? GROWTH_FROM_DAY) >= GROWTH_FROM_DAY)
      out.push({ rank: 7, key: "growth", icon: "👶", text: g.short, action: { kind: "store" } });
    // Ociosos con trabajo abierto: lo que los frena son tus prioridades (📋), y eso lo decides tú. Sin trabajo abierto
    // ya no entra (autonomía, tramo 1: "marca qué excavar" pasaba a ti lo que la colonia se da sola; en Pendientes
    // solo entra lo que de verdad necesita que decidas).
    if (s.idle.length && s.openJobs > 0) {
      const who = s.idle.length === 1 ? s.idle[0].name : `${s.idle.length} colonos`;
      out.push({ rank: 7, key: "idle", icon: "💤", text: `${who} sin trabajo: revisa 📋`, action: { kind: "work" } });
    }
  }
  // "Solo lo importante pausa": lo que se eligió solo queda para revisarlo sin pausar.
  const df = p.defaults ?? [];
  if (df.length)
    out.push({
      rank: 8,
      key: "defaults",
      icon: "⏳",
      text: df.length === 1 ? `Se eligió solo: «${df[0].option}»` : `${df.length} cartas se eligieron solas`,
      action: { kind: "defaults" },
    });
  if (p.goalsDone.length)
    out.push({
      rank: 8,
      key: "goals",
      icon: "🎯",
      text: p.goalsDone.length === 1 ? `Cumplido: ${p.goalsDone[0]}` : `${p.goalsDone.length} encargos cumplidos`,
      action: { kind: "goals" },
    });
  out.push(...eraPending(p.era ?? null, p.eraWeakDays ?? null), ...saberPending(p.saber ?? null, p.day));
  // Orden estable: por rango y, dentro del rango, como llegaron.
  return out.map((it, i) => ({ it, i })).sort((a, b) => a.it.rank - b.it.rank || a.i - b.i).map((x) => x.it);
}
