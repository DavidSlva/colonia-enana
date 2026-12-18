/**
 * Piezas de interfaz de la colonia: barra de encargos (EXP-13), cola de pendientes (EXP-04), burbuja de pistas
 * (EXP-06), crónica (EXP-18) y camino de la era (EXP-19). Solo dibujan; main.ts decide qué hacer al tocar.
 */
import type { GoalView } from "../core/events/goals";
import type { PendingItem } from "../core/protocol";
import type { Pista } from "../content/types";
import { SEASONS, dateOf } from "../core/calendar";

/** Escapa texto para meterlo en HTML. La única copia de la interfaz (AUD3-10). */
export const esc = (s: unknown): string =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const SEASON_SHORT = ["Prim.", "Ver.", "Oto.", "Inv."];
/** Fecha corta para el HUD en pantallas chicas: "D4 · Prim. · A1". La larga va en el title. */
export function shortDate(tick: number): string {
  const d = dateOf(tick);
  return `D${d.day} · ${SEASON_SHORT[d.season]} · A${d.year}`;
}

const CAT_ICON: Record<string, string> = { refugio: "🏠", comida: "🍄", excavacion: "⛏", gente: "👥", animo: "🙂", oficio: "🔨", era: "⭐" };
const goalIcon = (g: GoalView) => CAT_ICON[g.categoria] ?? "🎯";
const URGENCY: Record<GoalView["urgencia"], string> = { necesidad: "Necesidad", progreso: "Progreso", curiosidad: "Curiosidad" };

/** Renglones de la barra de encargos (hasta 3). */
export function renderGoals(el: HTMLElement, goals: readonly GoalView[], onTap: (g: GoalView) => void): void {
  el.replaceChildren(
    ...goals.map((g) => {
      const b = document.createElement("button");
      b.className = `goal-row u-${g.urgencia}`;
      b.dataset.goal = g.id;
      b.setAttribute("aria-label", `${g.titulo}, ${g.progreso} %`);
      b.innerHTML =
        `<span class="gi">${goalIcon(g)}</span><span class="gt">${esc(g.titulo)}</span><b class="gp">${g.progreso}%</b>` +
        `<span class="gbar"><span style="width:${g.progreso}%"></span></span>`;
      b.addEventListener("click", () => onTap(g));
      return b;
    }),
  );
  if (!goals.length) el.innerHTML = `<p class="goals-empty">Sin encargos por ahora.</p>`;
}

/** Detalle de un encargo: descripción, progreso, plazo y pista. */
export function renderGoalDetail(el: HTMLElement, g: GoalView, hint: Pista | null, canDiscard: boolean): void {
  el.innerHTML =
    `<p class="card-meta">${goalIcon(g)} ${URGENCY[g.urgencia]}${g.vence !== undefined ? ` · ${g.vence === 0 ? "vence hoy" : `quedan ${g.vence} ${g.vence === 1 ? "día" : "días"}`}` : ""}</p>` +
    `<h2>${esc(g.titulo)}</h2>` +
    `<p class="card-text">${esc(g.descripcion)}</p>` +
    `<div class="row goal-prog"><span class="bar"><span style="width:${g.progreso}%;background:#e8b04a"></span></span><b>${g.progreso}%</b></div>` +
    (hint ? `<p class="goal-hint">💡 ${esc(hint.texto)}</p>` : "") +
    `<div class="card-opts">` +
    (hint?.ancla && hint.ancla !== "mapa" ? `<button data-act="show">👉 Mostrar dónde</button>` : "") +
    `<button data-act="discard" ${canDiscard ? "" : "disabled"}>${canDiscard ? "Descartar (sale otro)" : "Ya descartaste uno hoy"}</button>` +
    `</div>` +
    `<p class="hint">Los encargos son ideas de la colonia, no órdenes. Vencen sin castigo.</p>`;
}

/** Botón de pendientes: lo más urgente y el total. */
export function renderPendingButton(btn: HTMLElement, items: readonly PendingItem[]): void {
  btn.hidden = items.length === 0;
  if (!items.length) return;
  const top = items[0];
  btn.className = `r${Math.min(top.rank, 9)}`;
  btn.innerHTML = `<span class="pi">${top.icon}</span><span class="pt">${esc(top.text)}</span>${items.length > 1 ? `<b class="pn">${items.length}</b>` : ""}`;
  btn.setAttribute("aria-label", `Pendientes: ${top.text}${items.length > 1 ? ` y ${items.length - 1} más` : ""}`);
}

export function renderPendingList(el: HTMLElement, items: readonly PendingItem[], onTap: (it: PendingItem) => void): void {
  if (!items.length) {
    el.innerHTML = `<p class="empty">Nada pendiente. La colonia sigue sola.</p>`;
    return;
  }
  el.replaceChildren(
    ...items.map((it) => {
      const b = document.createElement("button");
      b.className = `pend r${it.rank}`;
      b.innerHTML = `<span class="pi">${it.icon}</span><span class="pt">${esc(it.text)}</span><span class="chev">›</span>`;
      b.addEventListener("click", () => onTap(it));
      return b;
    }),
  );
}

export function renderChronicle(el: HTMLElement, entries: readonly { tick: number; text: string; importance: number; names: string[]; grave?: number }[]): void {
  if (!entries.length) {
    el.innerHTML = `<p class="empty">Todavía no pasó nada digno de contarse.</p>`;
    return;
  }
  let lastSeason = "";
  let h = "";
  for (const e of entries) {
    const d = dateOf(e.tick);
    const season = `${SEASONS[d.season]} del año ${d.year}`;
    if (season !== lastSeason) {
      lastSeason = season;
      h += `<h4>${esc(season[0].toUpperCase() + season.slice(1))}</h4>`;
    }
    // Una muerte lleva a la lápida del difunto (REV3-03).
    const grave = e.grave !== undefined ? ` <button class="link" data-grave="${e.grave}">Lápida</button>` : "";
    h += `<div class="chron i${e.importance}"><small>Día ${d.day}</small><span>${e.importance >= 3 && e.grave === undefined ? "★ " : ""}${esc(e.text)}${grave}</span></div>`;
  }
  el.innerHTML = h;
}

export function renderHitos(el: HTMLElement, list: readonly GoalView[]): void {
  const done = list.filter((g) => g.cumplido).length;
  el.innerHTML =
    `<p class="hint">Era de los fundadores: ${done} de ${list.length} hitos cumplidos. ` +
    `La era termina con <b>Años de abundancia</b> y <b>Un hogar en la roca</b>.</p>` +
    (list.length
      ? list
          .map(
            (g) =>
              `<div class="hito${g.cumplido ? " done" : ""}"><span class="gi">${g.cumplido ? "✔" : goalIcon(g)}</span><div><b>${esc(g.titulo)}</b>` +
              `<small>${esc(g.descripcion)}</small>${g.cumplido ? "" : `<span class="gbar"><span style="width:${g.progreso}%"></span></span>`}</div></div>`,
          )
          .join("")
      : `<p class="empty">Los hitos aparecen cuando tienen sentido.</p>`);
}

export function renderGuide(el: HTMLElement, seen: readonly Pista[], mutedCount: number, fixed: readonly { titulo: string; texto: string }[] = []): void {
  el.innerHTML =
    (fixed.length ? `<ul class="sum-list guia-fija">${fixed.map((f) => `<li><b>${esc(f.titulo)}</b><br>${esc(f.texto)}</li>`).join("")}</ul>` : "") +
    (seen.length
      ? `<ul class="sum-list">${seen.map((p) => `<li>💡 ${esc(p.texto)}</li>`).join("")}</ul>`
      : `<p class="empty">Las pistas que veas quedan aquí para releerlas.</p>`) +
    (mutedCount ? `<button id="guide-unmute" class="wide-btn">Volver a mostrar pistas silenciadas (${mutedCount})</button>` : "");
}
