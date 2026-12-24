/**
 * Interfaz de la fase 5, la era: indicador compacto siempre visible (era actual, transición o retroceso en curso),
 * panel con los cinco medidores (barra con umbral y piso marcados, razones al tocar), etapa de crisis, días que faltan,
 * legado e historial; avisos antes de que llegue la transición o el retroceso, y la carta especial del cambio de era.
 * Funciones puras; main.ts las conecta. Decisión del 2026-12-18 en docs/decisiones.md
 * ("Interfaz de la fase 5: saber, medidores y era").
 */
import type { EraView, MedidorView } from "../core/saber/api";
import { esc } from "./colony-ui";
import { dateOf, SEASONS } from "../core/calendar";
import { ERAS_DEF, RITMO_ERAS } from "../content/eras";
import { TRANSICION, RETROCESO, ERA_ICON, METER_ICON, eraIndex, daysLeft, plural, past, belowFloor, weakLeft, conPaso, flaquea } from "./eras-hud";
export * from "./eras-hud";

/** Fecha corta para el historial: "Año 3, otoño". */
export function shortWhen(tick: number): string {
  const d = dateOf(Math.max(0, tick));
  return `Año ${d.year}, ${SEASONS[d.season]}`;
}

/** Un medidor: barra con umbral (línea gruesa ▲) y piso (línea punteada ▼), valor y estado en palabras; razones al tocar. */
export function meterHtml(m: MedidorView, pisoPaso?: number): string {
  if (pisoPaso !== undefined) return saludHtml(m, pisoPaso);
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

/**
 * Paso de era con sentido (2026-12-24): el medidor como salud de la era. La barra marca el piso (debajo, retroceso) y
 * lo que pide el paso; las palabras: bajo el piso, sana o lo que falta para el paso.
 */
export function saludHtml(m: MedidorView, pisoPaso: number): string {
  const v = Math.max(0, Math.min(100, Math.round(m.value)));
  const pide = Math.max(pisoPaso, m.floor);
  const st = belowFloor(m)
    ? `<span class="mst low">▼ bajo el piso</span>`
    : m.value >= pide
      ? `<span class="mst ok">✓ sana</span>`
      : `<span class="mst">falta ${Math.max(1, Math.ceil(pide - m.value))} para el paso</span>`;
  const cls = belowFloor(m) ? " low" : m.value >= pide ? " ok" : "";
  const icon = METER_ICON[m.id] ?? "•";
  let h = `<details class="medidor salud${cls}" data-m="${esc(m.id)}"><summary>`;
  h += `<span class="ml">${icon} ${esc(m.label)}</span>${st}`;
  h += `<div class="mbar" role="img" aria-label="${esc(m.label)}: ${v} de 100; el paso pide ${pide}${m.floor > 0 ? `, piso ${m.floor}` : ""}">`;
  h += `<i class="fill" style="width:${v}%"></i>${m.floor > 0 ? `<i class="floor" style="left:${m.floor}%"></i>` : ""}<i class="thr pide" style="left:${pide}%"></i></div>`;
  h += `<span class="mv"><b>${v}</b></span></summary>`;
  const rs = sortedReasons(m);
  h += rs.length ? `<ul class="reasons">${rs.map(reasonHtml).join("")}</ul>` : `<p class="empty">Nada lo mueve por ahora.</p>`;
  return h + `</details>`;
}

/** Los hechos del paso, ✓/✗ con su línea, y dónde está la pregunta. */
export function pasoHtml(v: EraView): string {
  if (!v.pruebas || !v.next) return "";
  let h = `<div class="paso"><p class="ft">Para la ${esc(v.next.name)}</p><ul class="hechos">`;
  for (const p of v.pruebas)
    h += `<li class="${p.ok ? "ok" : "no"}"><span class="hm" aria-hidden="true">${p.ok ? "✓" : "✗"}</span><span><b>${esc(p.texto)}</b><small>${esc(p.linea)}</small></span><span class="sr">${p.ok ? "cumplido" : "falta"}</span></li>`;
  h += `</ul>`;
  if (v.paso) h += `<p class="paso-est ${esc(v.paso.estado)}">${esc(v.paso.texto)}</p>`;
  return h + `</div>`;
}

/** La forma de la era: nombre y sus tres líneas. */
export function formaHtml(f: NonNullable<EraView["forma"]>, titulo = "Cómo vivimos"): string {
  return `<div class="forma"><p class="ft">${esc(titulo)}: <b>${esc(f.nombre)}</b></p><ul><li class="abre">＋ ${esc(f.abre)}</li><li class="cuesta">− ${esc(f.cuesta)}</li><li class="pierde">✗ ${esc(f.pierde)}</li></ul></div>`;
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
  // Cabos de la fase 8: la nota de cómo se cuenta una parte (los años con excedente, al cerrar el año).
  const nota = r.nota ? `<small class="nota">${esc(r.nota)}</small>` : "";
  const num = `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}`;
  if (r.value >= 0 && gap(r) > 0) {
    // Lo que falta: "→ nacidos en la colonia (0 de 2)  0 / 30 · falta 30".
    const of = r.max !== undefined ? `${v} / ${Math.round(r.max)}` : num;
    const miss = r.max !== undefined ? ` <small>falta ${Math.round(gap(r))}</small>` : "";
    return `<li class="falta"><span>→ ${esc(r.label)}${nota}</span><b>${of}${miss}</b></li>`;
  }
  const of = r.max !== undefined && r.value >= 0 ? ` <small>/ ${Math.round(r.max)}</small>` : "";
  return `<li><span>${esc(r.label)}${nota}</span><b class="${r.value >= 0 ? "pos" : "neg"}">${num}${of}</b></li>`;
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
    if (tr && v.elegida) h += formaHtml(v.elegida, "Se eligió");
    const under = tr ? v.meters.filter((m) => flaquea(v, m)) : [];
    const nuevo = v.pisoPaso !== undefined;
    if (under.length) {
      // REV5-07: el cambio flaquea; cuántos días quedan para recuperarlo.
      const names = under.map((m) => esc(m.label)).join(" y ");
      const left = weakLeft(v, weakDays);
      h += `<p class="fweak">⚠ ${names} bajo ${nuevo ? "el piso de la era nueva" : "el umbral"}: ${left !== null ? `<b>${left} ${plural(left, "día", "días")}</b> para recuperar${under.length > 1 ? "los" : "lo"}` : `recupéra${under.length > 1 ? "los" : "lo"} en menos de ${RITMO_ERAS.flaquea} días`} o el cambio fracasa.</p>`;
    } else h += `<p class="hint">${tr ? `Si un medidor cae bajo ${nuevo ? `el piso de la era nueva (${v.pisoPaso})` : "su umbral"} ${RITMO_ERAS.flaquea} días seguidos, el cambio fracasa.` : "Sube los medidores sobre su piso para frenarlo."}</p>`;
    return h + `</div>`;
  }
  const low = v.meters.filter(belowFloor);
  if (low.length)
    return `<div class="fase piso"><p class="ft">⚠ ${low.map((m) => esc(m.label)).join(", ")} bajo el piso</p><p class="hint">Si sigue así mucho tiempo, la colonia retrocede de era y olvida saberes.</p></div>${conPaso(v) ? pasoHtml(v) : ""}`;
  if (conPaso(v)) return pasoHtml(v);
  if (v.paso?.estado === "sin_salida") return `<div class="fase"><p class="ft">${esc(v.paso.texto)}</p><p class="hint">Por ahora, el reto es sostener la era: que ningún medidor caiga bajo el piso.</p></div>`;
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

/** Cuerpo del panel de la era. */
export function eraPanelHtml(v: EraView | null, weakDays: number | null = null): string {
  if (!v) return `<p class="empty">Sin datos de la era todavía.</p>`;
  let h = `<div class="era-head"><span class="ei">${ERA_ICON[v.era] ?? "⏳"}</span><div><b>${esc(v.eraName)}</b><small>Era ${eraIndex(v.era) + 1}</small></div></div>`;
  h += phaseHtml(v, weakDays);
  if (v.forma) h += formaHtml(v.forma);
  // En la primera era no hay piso (no hay era a la que volver): la marca y la leyenda solo salen si alguno lo tiene.
  const floors = v.meters.some((m) => m.floor > 0);
  if (v.pisoPaso !== undefined) {
    // Paso de era con sentido: los medidores son la salud de la era, no la puerta.
    h += `<h3 class="sec">Salud de la era <small>toca uno para ver qué lo mueve</small></h3>`;
    h += `<p class="hint legend"><span class="lg thr"></span> lo que pide el paso${floors ? ` · <span class="lg floor"></span> piso (debajo: retroceso)` : ""}</p>`;
    h += `<div class="medidores">${v.meters.map((m) => meterHtml(m, v.pisoPaso)).join("")}</div>`;
  } else {
    h += `<h3 class="sec">Medidores <small>toca uno para ver qué lo mueve</small></h3>`;
    h += `<p class="hint legend"><span class="lg thr"></span> umbral para avanzar${floors ? ` · <span class="lg floor"></span> piso (debajo: retroceso)` : ""}</p>`;
    h += `<div class="medidores">${v.meters.map((m) => meterHtml(m)).join("")}</div>`;
  }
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
    // Paso de era con sentido (2026-12-24): la forma, lo que abre la era y quién nos mira, en vez de "las metas suben".
    if (v.forma) h += formaHtml(v.forma, "Con");
    if (v.abre?.length) items.push(`Ahora se puede: ${v.abre.slice(0, 4).map(esc).join("; ")}.`);
    if (v.nosMiran) items.push(`<b>Quién nos mira.</b> ${esc(v.nosMiran)}`);
    if (thr !== undefined && !v.forma) items.push(`Las metas suben: cada medidor ahora pide <b>${thr}</b>.`);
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
