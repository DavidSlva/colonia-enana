/**
 * Cola "Pendientes" (EXP-04, jugabilidad.md §3.5): lo que pide atención, de lo más urgente a lo menos.
 * Función pura: la pantalla le pasa lo que sabe (foto, cartas leídas, muertes sin ver…) y recibe la lista.
 *
 * Rangos: 1 carta de amenaza · 2 crisis o muerte nueva · 3 comida casi agotada o hambre · 4 herido grave ·
 * 5 carta mala o con opciones · 6 marcas que nadie alcanza, comida para pocos días y hogueras sin combustible ·
 * 7 colono ocioso ·
 * 8 encargo o hito cumplido · 9 carta sin leer.
 */
import type { EventCard } from "../core/people/api";
import type { ColonistSummary, PendingItem, SlowInfo } from "../core/protocol";

/** Días de comida (un enano come ~1 ración por día). */
export const FOOD_LOW_DAYS = 3;
export const FOOD_CRITICAL_DAYS = 0.5;
/** Desde aquí el aviso de comida se olvida (histéresis: puede volver a pausar si vuelve a bajar). */
export const FOOD_CLEAR_DAYS = 4;

export interface PendingInput {
  cards: readonly EventCard[];
  /** Cartas ya abiertas por el jugador. */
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

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export function buildPending(p: PendingInput): PendingItem[] {
  const out: PendingItem[] = [];
  for (const c of p.cards) {
    const g = c.gravity ?? "neutra";
    if (g === "amenaza") out.push({ rank: 1, key: `c${c.id}`, icon: "⚠", text: c.title, action: { kind: "card", id: c.id } });
    else if (g === "mala" || c.options.length > 0)
      out.push({ rank: 5, key: `c${c.id}`, icon: g === "mala" ? "▲" : "📜", text: c.title, action: { kind: "card", id: c.id } });
    else if (!p.readCards.has(c.id)) out.push({ rank: 9, key: `c${c.id}`, icon: g === "buena" ? "✦" : "📜", text: c.title, action: { kind: "card", id: c.id } });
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
    for (const i of s.injured) out.push({ rank: 4, key: `h${i.agent}`, icon: "🩹", text: `${i.name} está herido grave`, action: { kind: "person", agent: i.agent } });
    for (const u of s.unreachable)
      out.push({
        rank: 6,
        key: `u${u.z}`,
        icon: "🪜",
        text: u.z === 0 ? "Nadie llega a lo marcado arriba" : `Nadie llega al nivel −${u.z}`,
        action: { kind: "level", z: u.z, x: u.x, y: u.y },
      });
    // Hogueras apagadas por falta de combustible (fase 3): la hoja de almacén dice de dónde sale.
    const st = s.stone;
    if (st && st.hearths > 0 && st.hearthsLit < st.hearths && st.fuel === 0)
      out.push({ rank: 6, key: "fuel", icon: "🔥", text: "Las hogueras se apagan: falta combustible", action: { kind: "store" } });
    // Ociosos: si no hay nada marcado, la solución es marcar (⛏); si hay trabajo, son sus prioridades (📋).
    if (s.idle.length) {
      const who = s.idle.length === 1 ? s.idle[0].name : `${s.idle.length} colonos`;
      out.push(
        s.openJobs > 0
          ? { rank: 7, key: "idle", icon: "💤", text: `${who} sin trabajo: revisa 📋`, action: { kind: "work" } }
          : { rank: 7, key: "idle", icon: "💤", text: `${who} sin trabajo: marca qué excavar`, action: { kind: "dig" } },
      );
    }
  }
  if (p.goalsDone.length)
    out.push({
      rank: 8,
      key: "goals",
      icon: "🎯",
      text: p.goalsDone.length === 1 ? `Cumplido: ${p.goalsDone[0]}` : `${p.goalsDone.length} encargos cumplidos`,
      action: { kind: "goals" },
    });
  // Orden estable: por rango y, dentro del rango, como llegaron.
  return out.map((it, i) => ({ it, i })).sort((a, b) => a.it.rank - b.it.rank || a.i - b.i).map((x) => x.it);
}
