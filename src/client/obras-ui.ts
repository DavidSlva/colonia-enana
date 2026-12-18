/**
 * Fase 6a ("Se acomodan solos"): la parte de la tarjeta de casilla que habla de una obra que la colonia hizo (o va a
 * hacer) sola, y de una zona "No aquí". Sin estado: HTML a partir de TileMsg.obra / TileMsg.noObras (systems/obras.ts).
 * Botones de 44 px: data-act="obra" con data-do="quitar" | "noaqui" | "permitir".
 */
import type { ObraInfo } from "../core/systems/obras";
import { esc } from "./colony-ui";

/** Tarjeta de la obra sola: qué es, para quién, cuándo, ¿Por qué? y ¿Por qué aquí?, con Quitar y No aquí. */
export function obraHtml(o: ObraInfo): string {
  const tag = o.estado === "fantasma" ? "Lo harán solos" : o.estado === "en obra" ? "Lo están haciendo solos" : "Lo hicieron solos";
  let h = `<h4>🛏 ${esc(o.nombre)} <small>· ${tag}</small></h4>`;
  h += `<p class="card-text">${esc(o.para)}. ${esc(o.cuando)}</p>`;
  h += `<ul class="family tile-facts">`;
  h += `<li><span class="fk">¿Por qué?</span><span class="fv">${esc(o.causa)}</span></li>`;
  if (o.porque.length) h += `<li><span class="fk">¿Por qué aquí?</span><span class="fv">${o.porque.map(esc).join(" · ")}</span></li>`;
  h += `</ul>`;
  h += `<p class="hint">${esc(o.texto)}${o.nota ? ` ${esc(o.nota)}` : ""}</p>`;
  h +=
    `<div class="card-opts"><button data-act="obra" data-do="quitar">Quitar</button>` +
    `<button data-act="obra" data-do="noaqui">⊘ No aquí</button></div>`;
  return h;
}

/** Zona "No aquí": el porqué y Permitir. */
export function noObrasHtml(text: string): string {
  return `<p class="hint">⊘ ${esc(text)}</p><div class="card-opts"><button data-act="obra" data-do="permitir">Permitir</button></div>`;
}
