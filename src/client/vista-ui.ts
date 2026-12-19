/**
 * Fase 6e, "Lo que se sabe se ve" (cimiento 19), en la pantalla: la tira de primera vez y el Libro de inventos.
 * Los datos llegan del worker (protocol.ts: MomentoMsg y SaberData.libro); main.ts decide qué hacer al tocar.
 *
 *  - LA TIRA: una línea corta abajo ("Hilda tapa la brasa con ceniza: la hoguera duerme") con "Ver" (lleva la cámara
 *    solo si el jugador toca) y una cruz. Se va sola a los TIRA_MS. No pausa salvo que el jugador lo pida en los
 *    ajustes ("algo se usa por primera vez"). El núcleo ya garantiza como mucho un momento por día.
 *  - EL LIBRO: una página por saber sabido u olvidado, con su nombre en la lengua de la colonia, quién tuvo la idea y
 *    quién la terminó, la primera vez que se usó (lo que quedó en la crónica) y lo que se ve de él. Lo olvidado, en
 *    gris con el año en que se perdió.
 */
import type { LibroPagina, MomentoMsg, SaberUI } from "../core/protocol";
import { esc } from "./colony-ui";
import { DOMINIO } from "./saber-hud";

/** Lo que dura la tira en pantalla (ms reales). */
export const TIRA_MS = 9000;

/** HTML de la tira de primera vez. */
export function tiraHtml(m: Pick<MomentoMsg, "text" | "name">): string {
  return (
    `<span class="mt-ico" aria-hidden="true">✦</span>` +
    `<span class="mt-txt"><small>Primera vez · ${esc(m.name)}</small>${esc(m.text)}</span>` +
    `<button type="button" class="mt-ver" data-ver="1">Ver</button>` +
    `<button type="button" class="mt-x" data-cerrar="1" aria-label="Cerrar">✕</button>`
  );
}

/** Una página del libro. */
function libroPaginaHtml(p: LibroPagina, k?: SaberUI): string {
  const lost = p.state === 3;
  const d = k ? DOMINIO[k.domain] : undefined;
  let h = `<li class="pagina${lost ? " olvidado" : ""}" data-saber="${esc(p.id)}">`;
  h += `<div class="ph">${d ? `<span class="dom" title="${esc(d.label)}">${d.icon}</span>` : ""}<b>${esc(p.name)}</b>`;
  if (p.word) h += `<span class="palabra">${esc(p.word)}${p.gloss ? ` <small>«${esc(p.gloss)}»</small>` : ""}</span>`;
  h += `</div>`;
  if (p.idea) {
    const two = p.hecho && p.hecho !== p.idea;
    h += `<p class="pq"><span class="fk">Idea</span> ${esc(p.idea)}${two ? ` · <span class="fk">la terminó</span> ${esc(p.hecho!)}` : ""}${p.year ? ` · año ${p.year}` : ""}</p>`;
    if (p.why) h += `<p class="why">${esc(p.why)}</p>`;
  } else h += `<p class="pq">Lo sabían los fundadores al llegar.</p>`;
  if (p.primera) h += `<p class="pp">📜 ${esc(p.primera)}</p>`;
  if (p.vista) h += `<p class="pv">👁 ${esc(p.vista)}</p>`;
  if (p.objeto) h += `<p class="pp">🏺 ${esc(p.objeto)}</p>`;
  if (p.falta && !lost) h += `<p class="pf">⏳ ${esc(p.falta)}</p>`;
  h += lost
    ? `<p class="pl">✝ Se olvidó${p.lostYear ? ` en el año ${p.lostYear}` : ""}: lo que se hizo queda, pero nadie sabe hacerlo de nuevo.</p>`
    : `<p class="pc">${p.carriers} ${p.carriers === 1 ? "lo sabe" : "lo saben"}</p>`;
  return h + `</li>`;
}

/** El Libro de inventos: lo descubierto en la partida primero (más nuevo arriba), luego lo de los fundadores y lo olvidado. */
export function libroHtml(paginas: readonly LibroPagina[] | undefined, known: readonly SaberUI[] = []): string {
  let h = `<button class="back" data-back="1">‹ Volver</button>`;
  h += `<h3 class="pick-title">📖 Libro de inventos</h3>`;
  if (!paginas?.length) return h + `<p class="empty">Todavía no hay nada escrito.</p>`;
  h += `<p class="hint">Quién tuvo cada idea, cómo la nombra la colonia y lo que dejó en la crónica.</p>`;
  const byId = new Map(known.map((k) => [k.id, k]));
  const order = [...paginas].sort(
    (a, b) => Number(a.state === 3) - Number(b.state === 3) || (b.year ?? 0) - (a.year ?? 0) || Number(!!b.primera) - Number(!!a.primera) || a.name.localeCompare(b.name),
  );
  return h + `<ul class="libro">${order.map((p) => libroPaginaHtml(p, byId.get(p.id))).join("")}</ul>`;
}
