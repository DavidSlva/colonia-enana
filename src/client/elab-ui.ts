/**
 * Fase 6g, tramo 1 ("Hecho a mano"): la tarjeta de una pieza (en la ficha de la persona) y la de los objetos de la
 * elaboración (repisa, fosa, tiestos, vasijas) con el chip de la reserva en tres niveles. Solo arma HTML: los datos
 * los arma el worker con src/core/elaboracion (`piezaVista`, `tarjeta`).
 */
import type { ElabCard, PiezaCard } from "../core/protocol";
import { ELAB } from "../content/formas";
import { esc } from "./colony-ui";

/** Colores de los cuatro tramos (nuevo, usado, gastado, por romperse). */
const TRAMO_COLOR = ["#7fd36b", "#b8d36b", "#e8b04a", "#e0533d"] as const;

/** Barra de cuatro tramos: lo que le queda, con las tres marcas de los cortes (75, 40 y 15 %). */
export function tramosBar(pct: number, tramo: number): string {
  const p = Math.max(0, Math.min(100, pct));
  return `<span class="tramos" role="img" aria-label="Le queda ${p} %"><span class="tramos-fill" style="width:${p}%;background:${TRAMO_COLOR[tramo] ?? TRAMO_COLOR[0]}"></span><i style="left:15%"></i><i style="left:40%"></i><i style="left:75%"></i></span>`;
}

/** "🛠 Lleva: …" plegado; abierto, las tres líneas de la tarjeta y la barra. */
export function piezaHtml(p: PiezaCard): string {
  return (
    `<details class="fold pieza" data-sid="pieza"><summary>🛠 ${esc(p.lleva)}</summary>` +
    `<p class="card-text pieza-l1">${esc(p.l1)}</p>` +
    `<div class="row"><span>Le queda</span>${tramosBar(p.pct, p.tramo)}<b>${p.pct} %</b></div>` +
    `<p class="card-text pieza-porque">${esc(p.porque)}</p>` +
    `<p class="hint pieza-hecho">${esc(p.hecho)}</p></details>`
  );
}

/** La tarjeta de la repisa, la fosa, los tiestos o las vasijas, con el chip de la reserva (data-act="reserva"). */
export function elabCardHtml(c: ElabCard): string {
  let h = `<h4>${esc(c.titulo)}</h4>`;
  for (const l of c.lineas) h += `<p class="card-text">${esc(l)}</p>`;
  if (c.aviso) h += `<p class="card-text warn">${esc(c.aviso)}</p>`;
  if (c.mejor) h += `<p class="hint">${esc(c.mejor)}</p>`;
  const r = c.reserva;
  if (r) {
    h += `<p class="hint">Cuántas guardar:</p><div class="card-opts reserva-chip" role="group" aria-label="Cuántas guardar">`;
    for (let n = 0; n < 3; n++)
      h += `<button data-act="reserva" data-fam="${r.fam}" data-nivel="${n}"${n === r.nivel ? ' class="on" aria-pressed="true"' : ' class="secondary" aria-pressed="false"'}>${esc(cap(ELAB.reserva[n]))}</button>`;
    h += `</div><p class="hint">${esc(r.porque)}</p>`;
  }
  return h;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
