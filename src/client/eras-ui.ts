/**
 * Interfaz de la fase 5, la era: indicador compacto siempre visible (era actual, transición o retroceso en curso),
 * panel con los cinco medidores (barra con umbral y piso marcados, razones al tocar), etapa de crisis, días que faltan,
 * legado e historial; avisos antes de que llegue la transición o el retroceso, y la carta especial del cambio de era.
 * Funciones puras; main.ts las conecta. Decisión del 2026-12-18 en docs/decisiones.md
 * ("Interfaz de la fase 5: saber, medidores y era").
 */
import type { EraId, EraView, MedidorView, Medidor } from "../core/saber/api";
import { ERAS } from "../core/saber/api";
import type { PendingItem } from "../core/protocol";
import { esc } from "./colony-ui";
import { dateOf, SEASONS } from "../core/calendar";

/** Fases del contrato (EraFase es `const enum` en el núcleo; aquí sus valores). */
const ESTABLE = 0, TRANSICION = 1, RETROCESO = 2;

export const ERA_ICON: Record<EraId, string> = { piedra_viva: "🪨", asentamiento: "🏘", bronce_runas: "🔔" };
export const METER_ICON: Record<Medidor, string> = { energia: "🔥", poblacion: "👥", conocimiento: "💭", instituciones: "⚖", estabilidad: "🛡" };

/** Cuántos medidores pasan el umbral para avisar "se acerca otra era" (de 5). */
export const NEAR_COUNT = 4;

/** Nombre corto: "Era de la Piedra Viva" → "Piedra Viva". */
export function shortEra(name: string): string {
  return name.replace(/^Era\s+(de\s+la|del|de\s+los|de\s+las|de)\s+/i, "");
}

const eraIndex = (e: EraId) => ERAS.indexOf(e);
const daysLeft = (v: EraView) => Math.max(0, (v.totalDays ?? 0) - (v.progressDays ?? 0));
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const past = (m: MedidorView) => m.value >= m.threshold;
export const belowFloor = (m: MedidorView) => m.floor > 0 && m.value < m.floor;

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
  if (n >= NEAR_COUNT) return { icon, label, sub: `${n}/${total} ✦`, tone: "cerca", pct: null, aria: `${v.eraName}: ${n} de ${total} medidores listos` };
  return { icon, label, sub: `${n}/${total}`, tone: "estable", pct: null, aria: `${v.eraName}: ${n} de ${total} medidores pasan el umbral` };
}

/** Fecha corta para el historial: "Año 3, otoño". */
export function shortWhen(tick: number): string {
  const d = dateOf(Math.max(0, tick));
  return `Año ${d.year}, ${SEASONS[d.season]}`;
}

/** Un medidor: barra con umbral (línea gruesa ▲) y piso (línea punteada ▼), valor y estado en palabras; razones al tocar. */
export function meterHtml(m: MedidorView): string {
  const v = Math.max(0, Math.min(100, Math.round(m.value)));
  const st = belowFloor(m)
    ? `<span class="mst low">▼ bajo el piso</span>`
    : past(m)
      ? `<span class="mst ok">✓ listo</span>`
      : `<span class="mst">falta ${Math.max(1, Math.ceil(m.threshold - m.value))}</span>`;
  const cls = belowFloor(m) ? " low" : past(m) ? " ok" : "";
  const icon = METER_ICON[m.id] ?? "•";
  let h = `<details class="medidor${cls}" data-m="${esc(m.id)}"><summary>`;
  h += `<span class="ml">${icon} ${esc(m.label)}</span>${st}`;
  h += `<div class="mbar" role="img" aria-label="${esc(m.label)}: ${v} de 100; umbral ${m.threshold}, piso ${m.floor}">`;
  h += `<i class="fill" style="width:${v}%"></i>${m.floor > 0 ? `<i class="floor" style="left:${m.floor}%"></i>` : ""}<i class="thr" style="left:${m.threshold}%"></i></div>`;
  h += `<span class="mv"><b>${v}</b> / ${m.threshold}</span></summary>`;
  h += m.reasons.length
    ? `<ul class="reasons">${m.reasons.map((r) => `<li><span>${esc(r.label)}</span><b class="${r.value >= 0 ? "pos" : "neg"}">${r.value > 0 ? "+" : r.value < 0 ? "−" : ""}${Math.abs(Math.round(r.value))}</b></li>`).join("")}</ul>`
    : `<p class="empty">Nada lo mueve por ahora.</p>`;
  return h + `</details>`;
}

/** Recuadro de la fase: transición con su etapa de crisis, retroceso o lo que falta. */
export function phaseHtml(v: EraView): string {
  const n = v.meters.filter(past).length;
  if (v.phase === TRANSICION || v.phase === RETROCESO) {
    const d = daysLeft(v);
    const pct = v.totalDays ? Math.round((100 * (v.progressDays ?? 0)) / v.totalDays) : 0;
    const tr = v.phase === TRANSICION;
    let h = `<div class="fase ${tr ? "tr" : "rt"}">`;
    h += `<p class="ft">${tr ? "⏳ Cambio de era en curso" : "↓ Retroceso en curso"}</p>`;
    h += `<div class="fbar"><i style="width:${pct}%"></i>${tr ? [1, 2, 3].map((s) => `<em class="${(v.stage ?? 0) >= s ? "on" : ""}" style="left:${(s * 100) / 4}%">${s}</em>`).join("") : ""}</div>`;
    h += `<p class="fd"><b>${d} ${plural(d, "día", "días")}</b> ${tr ? "para la nueva era" : "para volver a la era anterior"}</p>`;
    if (v.stage) h += `<p class="fs">Etapa ${v.stage} de 3${v.stageText ? `: ${esc(v.stageText)}` : ""}</p>`;
    h += `<p class="hint">${tr ? "Si un medidor cae bajo su umbral, la transición se tambalea." : "Sube los medidores sobre su piso para frenarlo."}</p>`;
    return h + `</div>`;
  }
  const low = v.meters.filter(belowFloor);
  if (low.length)
    return `<div class="fase piso"><p class="ft">⚠ ${low.map((m) => esc(m.label)).join(", ")} bajo el piso</p><p class="hint">Si sigue así mucho tiempo, la colonia retrocede de era y olvida saberes.</p></div>`;
  const missing = v.meters.filter((m) => !past(m));
  if (!missing.length) return `<div class="fase cerca"><p class="ft">✦ Todo listo: la colonia está por cambiar de era</p></div>`;
  return `<div class="fase"><p class="ft">${n} de ${v.meters.length} medidores pasan el umbral</p><p class="hint">Cuando pasen los ${v.meters.length}, empieza el cambio de era (con sus crisis). Falta: ${missing.map((m) => esc(m.label)).join(", ")}.</p></div>`;
}

/** Cuerpo del panel de la era. */
export function eraPanelHtml(v: EraView | null): string {
  if (!v) return `<p class="empty">Sin datos de la era todavía.</p>`;
  let h = `<div class="era-head"><span class="ei">${ERA_ICON[v.era] ?? "⏳"}</span><div><b>${esc(v.eraName)}</b><small>Era ${eraIndex(v.era) + 1}</small></div></div>`;
  h += phaseHtml(v);
  h += `<h3 class="sec">Medidores <small>toca uno para ver qué lo mueve</small></h3>`;
  // En la primera era no hay piso (no hay era a la que volver): la marca y la leyenda solo salen si alguno lo tiene.
  const floors = v.meters.some((m) => m.floor > 0);
  h += `<p class="hint legend"><span class="lg thr"></span> umbral para avanzar${floors ? ` · <span class="lg floor"></span> piso (debajo: retroceso)` : ""}</p>`;
  h += `<div class="medidores">${v.meters.map(meterHtml).join("")}</div>`;
  if (v.legacy) {
    const k = v.legacy.kind === "dorada" ? "☀ Edad Dorada" : v.legacy.kind === "oscura" ? "☾ Edad Oscura" : "◇ Legado";
    h += `<h3 class="sec">Legado</h3><div class="legado ${esc(v.legacy.kind)}"><b>${k}</b><p>${esc(v.legacy.text)}</p></div>`;
  }
  if (v.history.length)
    h += `<h3 class="sec">Historia</h3><ul class="era-hist">${v.history
      .slice()
      .sort((a, b) => b.tick - a.tick)
      .map((e) => `<li><small>${esc(shortWhen(e.tick))}</small><span>${esc(e.text)}</span></li>`)
      .join("")}</ul>`;
  return h;
}

/** Algo que avisar al pasar de una vista de la era a la siguiente. `big` = merece la carta especial. */
export interface EraNotice {
  kind: "cerca" | "transicion" | "etapa" | "cambio" | "caida" | "retroceso" | "piso" | "frena";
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
    out.push({ kind: "etapa", text: next.stageText ? `Etapa ${next.stage}: ${next.stageText}` : `Etapa ${next.stage} de la transición` });
  }
  if (next.phase === ESTABLE && prev.phase === ESTABLE) {
    const nPrev = prev.meters.filter(past).length;
    const nNext = next.meters.filter(past).length;
    if (nNext >= NEAR_COUNT && nPrev < NEAR_COUNT && nNext < next.meters.length) {
      const miss = next.meters.filter((m) => !past(m)).map((m) => m.label);
      out.push({ kind: "cerca", text: `Se acerca otra era: falta ${miss.join(" y ")}` });
    }
    const lowPrev = new Set(prev.meters.filter(belowFloor).map((m) => m.id));
    const newLow = next.meters.filter((m) => belowFloor(m) && !lowPrev.has(m.id));
    if (newLow.length) out.push({ kind: "piso", text: `${newLow.map((m) => m.label).join(" y ")} bajo el piso: si sigue, retroceso` });
  }
  return out;
}

/** Avisos de la era para Pendientes: retroceso en curso (rango 3), crisis de la transición (5) y medidor bajo el piso (6). */
export function eraPending(v: EraView | null): PendingItem[] {
  if (!v) return [];
  if (v.phase === RETROCESO) {
    const d = daysLeft(v);
    return [{ rank: 3, key: "era:rt", icon: "↓", text: `Retroceso de era: quedan ${d} ${plural(d, "día", "días")}`, action: { kind: "era" } }];
  }
  if (v.phase === TRANSICION && v.stage)
    return [{ rank: 5, key: `era:st${v.stage}`, icon: "⏳", text: v.stageText ? `Crisis: ${v.stageText}` : `Cambio de era, etapa ${v.stage}`, action: { kind: "era" } }];
  const low = v.meters.filter(belowFloor);
  if (v.phase === ESTABLE && low.length)
    return [{ rank: 6, key: "era:piso", icon: "⚠", text: `${low.map((m) => m.label).join(" y ")} bajo el piso`, action: { kind: "era" } }];
  return [];
}

/** Carta especial del cambio de era (o de la caída). */
export function eraMomentHtml(v: EraView, kind: "cambio" | "caida"): string {
  const icon = ERA_ICON[v.era] ?? "⏳";
  let h = `<div class="era-moment ${kind}"><div class="em-icon" aria-hidden="true">${icon}</div>`;
  h += `<p class="em-kicker">${kind === "cambio" ? "Una nueva era" : "La colonia retrocede"}</p>`;
  h += `<h2>${esc(v.eraName)}</h2>`;
  if (v.legacy) {
    const k = v.legacy.kind === "dorada" ? "☀ Edad Dorada" : v.legacy.kind === "oscura" ? "☾ Edad Oscura" : "◇ Legado";
    h += `<div class="legado ${esc(v.legacy.kind)}"><b>${k}</b><p>${esc(v.legacy.text)}</p></div>`;
  }
  const last = v.history.slice().sort((a, b) => b.tick - a.tick)[0];
  if (last) h += `<p class="em-hist">${esc(last.text)}</p>`;
  return h + `</div>`;
}
