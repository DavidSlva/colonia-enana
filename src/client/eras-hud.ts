// Lo de la era que la pantalla necesita al arrancar (el chip de la barra, los avisos y Pendientes): queda en el bundle
// principal. El panel de la era y la carta del cambio (eras-ui.ts, que lo reexporta) se cargan con import().
import type { EraId, EraView, MedidorView, Medidor } from "../core/saber/api";
import { ERAS } from "../core/saber/api";
import type { PendingItem } from "../core/protocol";
import { RITMO_ERAS } from "../content/eras-ritmo";

/** Fases del contrato (EraFase es `const enum` en el núcleo; aquí sus valores). */
export const ESTABLE = 0, TRANSICION = 1, RETROCESO = 2;

export const ERA_ICON: Record<EraId, string> = {
  piedra_viva: "🪨", asentamiento: "🏘", bronce_runas: "🔔", hierro_reinos: "⚒", gremios: "🏛", polvora_imprenta: "📜",
  vapor: "♨", rayo: "⚡", estrellas_profundas: "✦",
};
export const METER_ICON: Record<Medidor, string> = { energia: "🔥", poblacion: "👥", conocimiento: "💭", instituciones: "⚖", estabilidad: "🛡" };

/** Cuántos medidores pasan el umbral para avisar "se acerca otra era" (de 5). */
export const NEAR_COUNT = 4;

/** Nombre corto: "Era de la Piedra Viva" → "Piedra Viva". */
export function shortEra(name: string): string {
  return name.replace(/^Era\s+(de\s+la|del|de\s+los|de\s+las|de)\s+/i, "");
}

export const eraIndex = (e: EraId) => ERAS.indexOf(e);
export const daysLeft = (v: EraView) => Math.max(0, (v.totalDays ?? 0) - (v.progressDays ?? 0));
export const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const past = (m: MedidorView) => m.value >= m.threshold;
export const belowFloor = (m: MedidorView) => m.floor > 0 && m.value < m.floor;

/**
 * Paso de era con sentido (2026-12-24): con `pruebas` en la vista, la puerta son los hechos ✓/✗ y los medidores son la
 * salud. Sin ellas (vistas viejas, fixtures), todo sigue como antes.
 */
export const conPaso = (v: EraView) => !!v.pruebas && v.paso?.estado !== "sin_salida";
export const hechosOk = (v: EraView) => (v.pruebas ?? []).filter((p) => p.ok).length;
/** En el paso, lo que flaquea: bajo el piso de la era nueva (núcleo nuevo) o bajo el umbral (vistas viejas). */
export const flaquea = (v: EraView, m: MedidorView) => (v.pisoPaso !== undefined ? m.value < m.floor : !past(m));

/** Estado del indicador: forma (ícono) + palabra; el color solo acompaña. */
export type ChipTone = "estable" | "cerca" | "transicion" | "retroceso" | "piso";
export interface EraChip {
  icon: string;
  label: string;
  /** Segunda línea: "→ 12 d", "↓ 8 d", "4/5", "⚠ piso". */
  sub: string;
  tone: ChipTone;
  /** Avance del período (0..100) en transición o retroceso. */
  pct: number | null;
  aria: string;
}

/** Corta con guion suave (U+00AD) las palabras largas para que quepan en el botón de 60 px ("Asenta-miento"). */
export function softHyphen(label: string, max = 9): string {
  return label
    .split(" ")
    .map((w) => (w.length > max ? `${w.slice(0, Math.ceil(w.length / 2))}\u00AD${w.slice(Math.ceil(w.length / 2))}` : w))
    .join(" ");
}

export function eraChip(v: EraView): EraChip {
  const icon = ERA_ICON[v.era] ?? "⏳";
  const label = softHyphen(shortEra(v.eraName));
  const n = v.meters.filter(past).length;
  const total = v.meters.length;
  const pct = v.totalDays ? Math.round((100 * (v.progressDays ?? 0)) / v.totalDays) : null;
  if (v.phase === TRANSICION) {
    const d = daysLeft(v);
    return { icon, label, sub: `→ ${d} d`, tone: "transicion", pct, aria: `${v.eraName}: transición a otra era, faltan ${d} días` };
  }
  if (v.phase === RETROCESO) {
    const d = daysLeft(v);
    return { icon, label, sub: `↓ ${d} d`, tone: "retroceso", pct, aria: `${v.eraName}: retroceso, faltan ${d} días` };
  }
  const low = v.meters.filter(belowFloor);
  if (low.length) return { icon, label, sub: "⚠ piso", tone: "piso", pct: null, aria: `${v.eraName}: ${low.map((m) => m.label).join(", ")} bajo el piso` };
  if (conPaso(v)) {
    const k = hechosOk(v);
    const t = v.pruebas!.length;
    const nx = v.next?.name ?? "la era siguiente";
    if (v.paso?.estado === "carta") return { icon, label, sub: "❓", tone: "cerca", pct: null, aria: `${v.eraName}: preguntan si pasar a la ${nx}` };
    return { icon, label, sub: `${k}/${t} ✓`, tone: k === t ? "cerca" : "estable", pct: null, aria: `${v.eraName}: ${k} de ${t} hechos para la ${nx}` };
  }
  if (n >= NEAR_COUNT) return { icon, label, sub: `${n}/${total} ✦`, tone: "cerca", pct: null, aria: `${v.eraName}: ${n} de ${total} medidores listos` };
  return { icon, label, sub: `${n}/${total}`, tone: "estable", pct: null, aria: `${v.eraName}: ${n} de ${total} medidores pasan el umbral` };
}

/** Días que quedan para recuperar un medidor mientras la transición flaquea: el del núcleo (`weakDaysLeft`) o la cuenta de la pantalla. */
export function weakLeft(v: EraView, weakDays: number | null): number | null {
  const fromCore = (v as EraView & { weakDaysLeft?: number }).weakDaysLeft;
  if (fromCore !== undefined) return Math.max(0, fromCore);
  return weakDays === null ? null : Math.max(1, RITMO_ERAS.flaquea - weakDays);
}

export interface EraNotice {
  kind: "cerca" | "transicion" | "etapa" | "cambio" | "caida" | "retroceso" | "piso" | "frena" | "prueba";
  text: string;
  big?: boolean;
}

/**
 * Avisos entre dos vistas (prev = la anterior; null al cargar, que no avisa nada). La transición y el retroceso se ven
 * llegar: "cerca" (4 de 5 medidores listos) y "piso" (un medidor cae bajo su piso) salen antes de que empiecen.
 */
export function eraNotices(prev: EraView | null, next: EraView): EraNotice[] {
  if (!prev) return [];
  const out: EraNotice[] = [];
  if (prev.era !== next.era) {
    const up = eraIndex(next.era) > eraIndex(prev.era);
    out.push({ kind: up ? "cambio" : "caida", text: up ? `Comienza la ${next.eraName}` : `La colonia volvió a la ${next.eraName}`, big: true });
    return out;
  }
  if (next.phase !== prev.phase) {
    if (next.phase === TRANSICION) out.push({ kind: "transicion", text: `Empieza el cambio de era: ${daysLeft(next)} días con crisis`, big: false });
    else if (next.phase === RETROCESO) out.push({ kind: "retroceso", text: `Retroceso: en ${daysLeft(next)} días la colonia vuelve a la era anterior` });
    else if (prev.phase === RETROCESO) out.push({ kind: "frena", text: "Se frenó el retroceso" });
    else if (prev.phase === TRANSICION) out.push({ kind: "frena", text: "El cambio de era se detuvo" });
  } else if (next.phase === TRANSICION && (next.stage ?? 0) > (prev.stage ?? 0)) {
    out.push({ kind: "etapa", text: next.stageText || `Etapa ${next.stage} de la transición` });
  }
  if (next.phase === ESTABLE && prev.phase === ESTABLE) {
    const nPrev = prev.meters.filter(past).length;
    const nNext = next.meters.filter(past).length;
    if (conPaso(next)) {
      // Cada hecho nuevo del paso, en vez de "se acerca otra era".
      const antes = new Set((prev.pruebas ?? []).filter((p) => p.ok).map((p) => p.id));
      for (const p of next.pruebas!) if (p.ok && !antes.has(p.id)) out.push({ kind: "prueba", text: `✓ ${p.texto}` });
    } else if (nNext >= NEAR_COUNT && nPrev < NEAR_COUNT && nNext < next.meters.length) {
      const miss = next.meters.filter((m) => !past(m)).map((m) => m.label);
      out.push({ kind: "cerca", text: `Se acerca otra era: falta ${miss.join(" y ")}` });
    }
    const lowPrev = new Set(prev.meters.filter(belowFloor).map((m) => m.id));
    const newLow = next.meters.filter((m) => belowFloor(m) && !lowPrev.has(m.id));
    if (newLow.length) out.push({ kind: "piso", text: `${newLow.map((m) => m.label).join(" y ")} bajo el piso: si sigue, retroceso` });
  }
  return out;
}

/**
 * Avisos de la era para Pendientes: retroceso en curso (rango 3), la transición que flaquea (4) y medidor bajo el piso
 * (6). La crisis de cada etapa ya está en Pendientes como carta con opciones mientras no se responde, y después
 * basta el indicador "→ N d" (REV5-14).
 */
export function eraPending(v: EraView | null, weakDays: number | null = null): PendingItem[] {
  if (!v) return [];
  if (v.phase === RETROCESO) {
    const d = daysLeft(v);
    return [{ rank: 3, key: "era:rt", icon: "↓", text: `Retroceso de era: quedan ${d} ${plural(d, "día", "días")}`, action: { kind: "era" } }];
  }
  if (v.phase === TRANSICION) {
    const under = v.meters.filter((m) => flaquea(v, m));
    if (!under.length) return [];
    const left = weakLeft(v, weakDays);
    const names = under.map((m) => m.label).join(" y ");
    return [{ rank: 4, key: "era:weak", icon: "⚠", text: `${names} bajo ${v.pisoPaso !== undefined ? "el piso" : "el umbral"}: ${left !== null ? `${left} ${plural(left, "día", "días")} para recuperar${under.length > 1 ? "los" : "lo"}` : "el cambio flaquea"}`, action: { kind: "era" } }];
  }
  const low = v.meters.filter(belowFloor);
  if (v.phase === ESTABLE && low.length)
    return [{ rank: 6, key: "era:piso", icon: "⚠", text: `${low.map((m) => m.label).join(" y ")} bajo el piso`, action: { kind: "era" } }];
  return [];
}
