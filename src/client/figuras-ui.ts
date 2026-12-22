/**
 * Fase 8d (fichas V8D-4 y V8D-5): en la pantalla de elegir lugar, el largo del pasado (corto, medio, largo) y "Antes de
 * llegar" en la tarjeta del lugar. Se carga con import() junto al mapa del mundo (tope del bundle).
 */
import type { Largo } from "../core/historia/api";
import type { ResumenAntes } from "../core/historia/resumen";
import { ANTES_DE_LLEGAR, LARGO_TEXTO } from "../content/figuras";
import { esc } from "./colony-ui";

const LARGOS: readonly Largo[] = ["corta", "media", "larga"];

/** El selector: "📜 Pasado" y tres botones de 44 px, con la línea del elegido. */
export function largoHtml(sel: Largo): string {
  return (
    `<span class="w-largo-k">📜 Pasado</span>` +
    LARGOS.map(
      (l) =>
        `<button type="button" role="radio" aria-checked="${l === sel}" data-largo="${l}"${l === sel ? ' class="on"' : ""}>${esc(LARGO_TEXTO[l].nombre)}</button>`,
    ).join("") +
    `<p>${esc(LARGO_TEXTO[sel].linea)}</p>`
  );
}

/** "Antes de llegar" en la tarjeta del lugar (null: todavía se está leyendo). */
export function antesHtml(r: ResumenAntes | null): string {
  if (!r) return `<div class="w-antes"><h4>${ANTES_DE_LLEGAR.titulo}</h4><p class="hint">${esc(ANTES_DE_LLEGAR.cargando)}</p></div>`;
  return (
    `<div class="w-antes"><h4>${ANTES_DE_LLEGAR.titulo}</h4>` +
    r.lineas.map((l) => `<p>${esc(l)}</p>`).join("") +
    (r.ruinas.length ? `<ul class="site-list">${r.ruinas.map((x) => `<li class="ruina"><b aria-hidden="true">🏚</b>${esc(x)}</li>`).join("")}</ul>` : "") +
    (r.rencores.length ? `<ul class="site-list">${r.rencores.map((x) => `<li class="risk"><b aria-label="Rencor">⚡</b>${esc(x)}</li>`).join("")}</ul>` : "") +
    `</div>`
  );
}
