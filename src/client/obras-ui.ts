/**
 * Fase 6a ("Se acomodan solos"): la parte de la tarjeta de casilla que habla de una obra que la colonia hizo (o va a
 * hacer) sola, de una zona "No aquí" y de lo que espera tu sí; y el ajuste "¿Cuánto hacen solos?" (cimiento 13e) con su
 * ícono de la barra. Sin estado: HTML a partir de TileMsg.obra / TileMsg.noObras (systems/obras.ts).
 * Botones de 44 px: data-act="obra" con data-do="quitar" | "noaqui" | "permitir" | "si" | "no" | "mover";
 * data-autonomia="0" | "1" | "2".
 */
import type { ObraInfo } from "../core/systems/obras";
import { AUTONOMIA, AUTONOMIA_TITULO, PIDEN } from "../content/obras";
import { esc } from "./colony-ui";

/** Tarjeta de la obra sola: qué es, para quién, cuándo, ¿Por qué? y ¿Por qué aquí?, con Quitar y No aquí (o Sí / No). */
export function obraHtml(o: ObraInfo): string {
  const tag = o.pide
    ? "Te lo piden"
    : o.estado === "fantasma"
      ? "Lo harán solos"
      : o.estado === "en obra"
        ? "Lo están haciendo solos"
        : "Lo hicieron solos";
  let h = `<h4>${o.icono ?? "🛏"} ${esc(o.nombre)} <small>· ${tag}</small></h4>`;
  h += `<p class="card-text">${esc(o.para)}. ${esc(o.cuando)}</p>`;
  h += `<ul class="family tile-facts">`;
  h += `<li><span class="fk">¿Por qué?</span><span class="fv">${esc(o.causa)}</span></li>`;
  if (o.porque.length) h += `<li><span class="fk">¿Por qué aquí?</span><span class="fv">${o.porque.map(esc).join(" · ")}</span></li>`;
  h += `</ul>`;
  h += `<p class="hint">${esc(o.texto)}${o.nota ? ` ${esc(o.nota)}` : ""}</p>`;
  if (o.pide)
    h +=
      `<div class="card-opts"><button data-act="obra" data-do="si">${o.mover ? "Sí" : PIDEN.si}</button>` +
      (o.mover ? `<button data-act="obra" data-do="mover">Mover</button>` : "") +
      `<button data-act="obra" data-do="no">${PIDEN.no}</button></div>`;
  else
    h +=
      `<div class="card-opts"><button data-act="obra" data-do="quitar">Quitar</button>` +
      `<button data-act="obra" data-do="noaqui">⊘ No aquí</button></div>`;
  return h;
}

/** Zona "No aquí": el porqué y Permitir. */
export function noObrasHtml(text: string): string {
  return `<p class="hint">⊘ ${esc(text)}</p><div class="card-opts"><button data-act="obra" data-do="permitir">Permitir</button></div>`;
}

/**
 * Ícono "obra sola" de la barra (9 × 9 en arte, dibujado en SVG): un jergón visto de lado con una chispa encima,
 * vacío, a medias o lleno según el ajuste (0 preguntan todo, 1 lo básico solos, 2 hacen mucho).
 */
export function autonomiaIcon(nivel: number): string {
  const fill = nivel <= 0 ? 0 : nivel === 1 ? 4 : 8;
  return (
    `<svg class="au-ico" viewBox="0 0 9 9" width="18" height="18" aria-hidden="true" shape-rendering="crispEdges">` +
    `<rect x="0.5" y="4.5" width="8" height="3" fill="none" stroke="#c9a55a"/>` +
    (fill ? `<rect x="1" y="5" width="${fill * 0.875}" height="2" fill="#c9a55a"/>` : "") +
    `<path d="M4.5 0.5 L5.5 2 L4.5 3.5 L3.5 2 Z" fill="${nivel >= 2 ? "#ffd27a" : nivel === 1 ? "#efe4c8" : "none"}" stroke="#efe4c8" stroke-width="0.6"/>` +
    `</svg>`
  );
}

/** El ajuste "¿Cuánto hacen solos?": tres botones de 44 px con su línea; el elegido, marcado. */
export function autonomiaHtml(nivel: number): string {
  let h = `<h3 class="au-title">${autonomiaIcon(nivel)} ${esc(AUTONOMIA_TITULO)}</h3><div class="au-opts">`;
  AUTONOMIA.forEach((a, i) => {
    h += `<button type="button" class="opt au-opt" data-autonomia="${i}" aria-pressed="${i === nivel}">${autonomiaIcon(i)}<span><b>${esc(a.nombre)}</b><small>${esc(a.linea)}</small></span></button>`;
  });
  return h + `</div><p class="hint">Lo grande lo decides siempre tú: ellos solo pueden pedirlo.</p>`;
}

/** El pie de la primera carta de propuesta: el ajuste, con el nivel de ahora. */
export function autonomiaPie(nivel: number): string {
  return `<button type="button" class="link card-pie" data-autonomia-abrir="1">${autonomiaIcon(nivel)} ${esc(AUTONOMIA_TITULO)} <b>${esc(AUTONOMIA[nivel]?.nombre ?? "")}</b> ▸</button>`;
}
