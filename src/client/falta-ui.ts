/**
 * Autonomía, tramo 4: la hoja "Lo que falta" (decisión "Autonomía, tramo 4" en docs/decisiones.md; boceto en la
 * sección "Cómo se ve y se frena desde el celular" del diseño). Se abre con el ícono de obras de la barra, en el panel
 * de autonomía: arriba los niveles de "¿Cuánto hacen solos?" en una fila, después una fila por lo que falta (causa,
 * lo que hacen, manos, Ver, Primero y Parar o Soltar) y al pie lo que está bien. Sin estado: HTML a partir de la
 * consulta "falta" (`FaltaVista` de systems/autonomia.ts). Va por paneles.ts (import()).
 * Botones de 44 px: data-autonomia="0|1|2" (el de siempre), data-falta="ver|primero|parar|soltar" con data-fila.
 */
import type { FaltaVista, FilaVista } from "../core/systems/autonomia";
import type { PlayerCommand } from "../core/protocol";
import { AUTONOMIA, AUTONOMIA_TITULO, ASI_NO } from "../content/obras";
import { FALTA, FALTA_TITULO, FILA } from "../content/falta";
import { esc } from "./colony-ui";
import { autonomiaIcon } from "./obras-hud";

function filaHtml(f: FilaVista): string {
  const B = FALTA.boton;
  const id = esc(f.id);
  let h = `<li class="lf-fila${f.parada ? " lf-parada" : ""}${f.falta ? " lf-falta" : ""}" data-fila="${id}">`;
  h += `<p class="lf-causa">${f.icono} <b>${esc(f.nombre)}</b>${f.causa ? `: ${esc(f.causa)}` : ""}</p>`;
  if (f.hacen) h += `<p class="lf-hacen">${esc(f.hacen)}${f.manos > 0 ? ` · <span class="lf-manos">${esc(FALTA.manos(f.manos))}</span>` : ""}</p>`;
  if (f.nota) h += `<p class="hint lf-nota">${esc(f.nota)}</p>`;
  h += `<div class="lf-btns">`;
  if (f.donde) h += `<button type="button" class="secondary" data-falta="ver" data-fila="${id}">${B.ver}</button>`;
  h += `<button type="button" class="secondary" data-falta="primero" data-fila="${id}">${B.primero}</button>`;
  if (f.parable)
    h += f.parada
      ? `<button type="button" data-falta="soltar" data-fila="${id}">${B.soltar}</button>`
      : `<button type="button" class="secondary" data-falta="parar" data-fila="${id}">${B.parar}</button>`;
  return h + `</div></li>`;
}

/** La hoja entera (sin la parte de "¿Cuándo paran el juego?", que pone main.ts). `v` null: todavía no llegó. */
export function faltaHtml(v: FaltaVista | null, nivel: number, asiNo: number[] = []): string {
  let h = `<p class="lf-sub">${autonomiaIcon(nivel)} ${esc(AUTONOMIA_TITULO)}</p><div class="lf-niveles">`;
  AUTONOMIA.forEach((a, i) => {
    h += `<button type="button" class="opt" data-autonomia="${i}" aria-pressed="${i === nivel}" title="${esc(a.linea)}">${esc(a.nombre)}</button>`;
  });
  h += `</div><p class="hint lf-linea">${esc(AUTONOMIA[nivel]?.linea ?? "")}</p>`;
  if (v) {
    if (v.filas.length) h += `<ul class="lf-lista">${v.filas.map(filaHtml).join("")}</ul>`;
    h += `<p class="lf-bien">${esc(v.filas.length ? v.bien : FALTA.todoBien)}</p>`;
  }
  if (asiNo.length) {
    h += `<h4>${esc(ASI_NO.lista)}</h4><ul class="family asino-list">`;
    for (const t of asiNo) {
      const n = ASI_NO.plural[t] ?? "";
      h += `<li><span class="fk">${esc(n ? n[0].toUpperCase() + n.slice(1) : n)}</span><button type="button" class="link" data-solos="${t}">${esc(ASI_NO.volver)}</button></li>`;
    }
    h += `</ul>`;
  }
  return h;
}

/**
 * Un toque en la hoja: Ver lleva la cámara (`ir`), los demás mandan la orden "falta". Devuelve el aviso corto que la
 * pantalla muestra, o null si el toque no era de la hoja.
 */
export function faltaClic(
  t: HTMLElement,
  v: FaltaVista | null,
  send: (m: PlayerCommand) => void,
  ir: (x: number, y: number, z: number) => void,
): string | null {
  const act = t.dataset.falta;
  const fila = t.dataset.fila;
  if (!act || !fila || !v) return null;
  const f = v.filas.find((k) => k.id === fila);
  if (act === "ver") {
    if (f?.donde) ir(f.donde.x, f.donde.y, f.donde.z);
    return "";
  }
  if (act !== "parar" && act !== "soltar" && act !== "primero") return null;
  send({ type: "falta", act, fila });
  const nombre = FILA[fila as keyof typeof FILA]?.nombre ?? fila;
  return FALTA.toast[act](nombre);
}

export { FALTA_TITULO };
