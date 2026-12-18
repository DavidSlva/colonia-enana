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
import { ERAS_DEF, RITMO_ERAS } from "../content/eras";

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
  const rs = sortedReasons(m);
  h += rs.length ? `<ul class="reasons">${rs.map(reasonHtml).join("")}</ul>` : `<p class="empty">Nada lo mueve por ahora.</p>`;
  return h + `</details>`;
}

/** Una parte del medidor. `max` (si el núcleo lo manda): lo más que puede sumar; con él se ve lo que falta (REV5-03). */
export type ReasonUI = MedidorView["reasons"][number] & { max?: number };
const gap = (r: ReasonUI) => (r.max !== undefined ? Math.max(0, r.max - r.value) : r.value === 0 ? 1 : 0);

/** Las partes: primero las incompletas (la que más puede sumar arriba), después las que suman y al final las que restan. */
export function sortedReasons(m: MedidorView): ReasonUI[] {
  const rs = m.reasons as ReasonUI[];
  const open = rs.filter((r) => r.value >= 0 && gap(r) > 0).sort((a, b) => gap(b) - gap(a));
  const rest = rs.filter((r) => !open.includes(r));
  return [...open, ...rest];
}

function reasonHtml(r: ReasonUI): string {
  const v = Math.round(r.value);
  const num = `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}`;
  if (r.value >= 0 && gap(r) > 0) {
    // Lo que falta: "→ nacidos en la colonia (0 de 2)  0 / 30 · falta 30".
    const of = r.max !== undefined ? `${v} / ${Math.round(r.max)}` : num;
    const miss = r.max !== undefined ? ` <small>falta ${Math.round(gap(r))}</small>` : "";
    return `<li class="falta"><span>→ ${esc(r.label)}</span><b>${of}${miss}</b></li>`;
  }
  const of = r.max !== undefined && r.value >= 0 ? ` <small>/ ${Math.round(r.max)}</small>` : "";
  return `<li><span>${esc(r.label)}</span><b class="${r.value >= 0 ? "pos" : "neg"}">${num}${of}</b></li>`;
}

/** Lo que más falta de un medidor: "nacidos en la colonia (0 de 2): hasta +30", o null si el núcleo no manda partes con máximo. */
export function biggestGap(m: MedidorView): string | null {
  const r = sortedReasons(m)[0];
  if (!r || !(r.value >= 0 && gap(r) > 0)) return null;
  return r.max !== undefined ? `${r.label}: hasta +${Math.round(gap(r))}` : r.label;
}

/** Recuadro de la fase: transición con su etapa de crisis, retroceso o lo que falta. */
export function phaseHtml(v: EraView, weakDays: number | null = null): string {
  const n = v.meters.filter(past).length;
  if (v.phase === TRANSICION || v.phase === RETROCESO) {
    const d = daysLeft(v);
    const pct = v.totalDays ? Math.round((100 * (v.progressDays ?? 0)) / v.totalDays) : 0;
    const tr = v.phase === TRANSICION;
    let h = `<div class="fase ${tr ? "tr" : "rt"}">`;
    h += `<p class="ft">${tr ? "⏳ Cambio de era en curso" : "↓ Retroceso en curso"}</p>`;
    h += `<div class="fbar"><i style="width:${pct}%"></i>${tr ? [1, 2, 3].map((s) => `<em class="${(v.stage ?? 0) >= s ? "on" : ""}" style="left:${(s * 100) / 4}%">${s}</em>`).join("") : ""}</div>`;
    h += `<p class="fd"><b>${d} ${plural(d, "día", "días")}</b> ${tr ? "para la nueva era" : "para volver a la era anterior"}</p>`;
    // REV5-16: el texto ya dice "Primera crisis: …"; "Etapa N de 3" queda en la barra.
    if (v.stageText) h += `<p class="fs">${esc(v.stageText)}</p>`;
    const under = tr ? v.meters.filter((m) => !past(m)) : [];
    if (under.length) {
      // REV5-07: el cambio flaquea; cuántos días quedan para recuperarlo.
      const names = under.map((m) => esc(m.label)).join(" y ");
      const left = weakLeft(v, weakDays);
      h += `<p class="fweak">⚠ ${names} bajo el umbral: ${left !== null ? `<b>${left} ${plural(left, "día", "días")}</b> para recuperar${under.length > 1 ? "los" : "lo"}` : `recupéra${under.length > 1 ? "los" : "lo"} en menos de ${RITMO_ERAS.flaquea} días`} o el cambio fracasa.</p>`;
    } else h += `<p class="hint">${tr ? `Si un medidor cae bajo su umbral ${RITMO_ERAS.flaquea} días seguidos, el cambio fracasa.` : "Sube los medidores sobre su piso para frenarlo."}</p>`;
    return h + `</div>`;
  }
  const low = v.meters.filter(belowFloor);
  if (low.length)
    return `<div class="fase piso"><p class="ft">⚠ ${low.map((m) => esc(m.label)).join(", ")} bajo el piso</p><p class="hint">Si sigue así mucho tiempo, la colonia retrocede de era y olvida saberes.</p></div>`;
  const missing = v.meters.filter((m) => !past(m));
  if (!missing.length) return `<div class="fase cerca"><p class="ft">✦ Todo listo: la colonia está por cambiar de era</p><p class="hint">Si los cinco se sostienen ${RITMO_ERAS.sostener} días, empieza el cambio.</p></div>`;
  // REV5-03: qué falta, medidor por medidor, con la parte que más puede sumar.
  const rows = missing
    .map((m) => {
      const g = biggestGap(m);
      return `<li><b>${METER_ICON[m.id] ?? "•"} ${esc(m.label)}</b> falta ${Math.max(1, Math.ceil(m.threshold - m.value))}${g ? `<small>→ ${esc(g)}</small>` : ""}</li>`;
    })
    .join("");
  return `<div class="fase"><p class="ft">${n} de ${v.meters.length} medidores pasan el umbral</p><p class="hint">Cuando pasen los ${v.meters.length}, empieza el cambio de era (con sus crisis). Qué falta:</p><ul class="falta-list">${rows}</ul></div>`;
}

/** Días que quedan para recuperar un medidor mientras la transición flaquea: el del núcleo (`weakDaysLeft`) o la cuenta de la pantalla. */
export function weakLeft(v: EraView, weakDays: number | null): number | null {
  const fromCore = (v as EraView & { weakDaysLeft?: number }).weakDaysLeft;
  if (fromCore !== undefined) return Math.max(0, fromCore);
  return weakDays === null ? null : Math.max(1, RITMO_ERAS.flaquea - weakDays);
}

/** Cuerpo del panel de la era. */
export function eraPanelHtml(v: EraView | null, weakDays: number | null = null): string {
  if (!v) return `<p class="empty">Sin datos de la era todavía.</p>`;
  let h = `<div class="era-head"><span class="ei">${ERA_ICON[v.era] ?? "⏳"}</span><div><b>${esc(v.eraName)}</b><small>Era ${eraIndex(v.era) + 1}</small></div></div>`;
  h += phaseHtml(v, weakDays);
  h += `<h3 class="sec">Medidores <small>toca uno para ver qué lo mueve</small></h3>`;
  // En la primera era no hay piso (no hay era a la que volver): la marca y la leyenda solo salen si alguno lo tiene.
  const floors = v.meters.some((m) => m.floor > 0);
  h += `<p class="hint legend"><span class="lg thr"></span> umbral para avanzar${floors ? ` · <span class="lg floor"></span> piso (debajo: retroceso)` : ""}</p>`;
  h += `<div class="medidores">${v.meters.map(meterHtml).join("")}</div>`;
  if (v.legacy) h += `<h3 class="sec">Legado</h3>${legacyHtml(v.legacy)}`;
  if (v.history.length)
    h += `<h3 class="sec">Historia</h3><ul class="era-hist">${v.history
      .slice()
      .sort((a, b) => b.tick - a.tick)
      .map((e) => `<li><small>${esc(shortWhen(e.tick))}</small><span>${esc(cleanHist(e.text))}</span></li>`)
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
    out.push({ kind: "etapa", text: next.stageText || `Etapa ${next.stage} de la transición` });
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
    const under = v.meters.filter((m) => !past(m));
    if (!under.length) return [];
    const left = weakLeft(v, weakDays);
    const names = under.map((m) => m.label).join(" y ");
    return [{ rank: 4, key: "era:weak", icon: "⚠", text: `${names} bajo el umbral: ${left !== null ? `${left} ${plural(left, "día", "días")} para recuperar${under.length > 1 ? "los" : "lo"}` : "el cambio flaquea"}`, action: { kind: "era" } }];
  }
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
  if (kind === "cambio" && v.legacy) h += legacyHtml(v.legacy);
  if (kind === "cambio") {
    // REV5-13: qué cambia con la era nueva.
    const thr = v.meters[0]?.threshold;
    const floor = v.meters[0]?.floor ?? 0;
    const def = ERAS_DEF.find((d) => d.id === v.era);
    const items: string[] = [];
    if (def?.text) items.push(`Llega lo nuevo de la era: ${esc(def.text.charAt(0).toLowerCase() + def.text.slice(1))}`);
    if (thr !== undefined) items.push(`Las metas suben: cada medidor ahora pide <b>${thr}</b>.`);
    if (floor > 0) items.push(`Si un medidor cae bajo <b>${floor}</b> (el piso) ${RITMO_ERAS.bajoPiso} días seguidos, empieza un retroceso de ${RITMO_ERAS.retroceso} días hacia la era anterior.`);
    if (def && !def.salida) items.push("Por ahora es la última era del juego: el reto es sostenerla.");
    if (items.length) h += `<ul class="em-new">${items.map((t) => `<li>${t}</li>`).join("")}</ul>`;
  } else {
    const last = v.history.slice().sort((a, b) => b.tick - a.tick)[0];
    if (last) h += `<p class="em-hist">${esc(cleanHist(last.text))}</p>`;
  }
  return h + `</div>`;
}

/** Legado: título y texto. El normal no se anuncia como un legado (REV5-13). */
export function legacyHtml(l: NonNullable<EraView["legacy"]>): string {
  if (l.kind === "normal") return `<div class="legado normal"><b>◇ ${esc(l.text || "Un cambio con costos, sin heridas hondas.")}</b></div>`;
  const k = l.kind === "dorada" ? "☀ Edad Dorada" : "☾ Edad Oscura";
  // El texto del núcleo empieza con el mismo nombre ("Edad Dorada: …"): no se repite.
  const text = l.text.replace(/^Edad (Dorada|Oscura):\s*/i, "");
  return `<div class="legado ${esc(l.kind)}"><b>${k}</b><p>${esc(text.charAt(0).toUpperCase() + text.slice(1))}</p></div>`;
}

/** Línea del historial sin "(sin legado especial)" (REV5-13). */
export function cleanHist(t: string): string {
  return t.replace(/\s*\(sin legado especial\)/, "");
}
