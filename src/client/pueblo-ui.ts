/**
 * Fase 7b, tramo 1: el panel 🏘 Pueblo (docs/diseno.md, ficha V2 de la 7b). Una fila por ciudad (nombre y su
 * traducción, gente, comida, si duerme y desde cuándo) con "Ir a mirar" en las dormidas, la expedición en camino y,
 * abajo, "Fundar una aldea": hasta tres lugares o la causa de por qué todavía no. Para 384 px y toques de 44 px.
 * Solo arma el DOM con lo que manda el worker (PuebloView): no trae el núcleo.
 */
import type { PuebloView } from "../core/ciudades";

export interface PuebloAcciones {
  ir(id: number): void;
  fundar(x: number, y: number): void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function renderPueblo(body: HTMLElement, v: PuebloView | null, on: PuebloAcciones): void {
  if (!v) {
    body.innerHTML = `<p class="hint">Esta partida no tiene pueblo.</p>`;
    return;
  }
  const filas = v.ciudades
    .map((c) => {
      const ico = c.estado === "aqui" ? "👁" : c.estado === "dormida" ? "💤" : "🚶";
      const gl = c.glosa ? ` <small class="pb-glosa">«${esc(c.glosa)}»</small>` : "";
      const btn =
        c.estado === "dormida"
          ? c.puedeIr
            ? `<button type="button" class="pb-ir" data-ir="${c.id}">Ir a mirar</button>`
            : `<small class="pb-no">${esc(c.porQueNo ?? "")}</small>`
          : "";
      return (
        `<div class="pb-fila pb-${c.estado}"><span class="pb-ico" aria-hidden="true">${ico}</span>` +
        `<div class="pb-txt"><b>${esc(c.nombre)}</b>${gl}<small>👥 ${c.gente} · 🍄 ${c.comida} · ${esc(c.linea)}</small></div>${btn}</div>`
      );
    })
    .join("");
  const f = v.fundar;
  const fundar = f.ok
    ? f.lugares.length
      ? f.lugares
          .map((l) => `<button type="button" class="pb-lugar" data-x="${l.x}" data-y="${l.y}"><b>Fundar en ${esc(l.lugar)}</b><small>${esc(l.linea)}</small></button>`)
          .join("")
      : `<p class="hint">No hay un lugar habitable cerca.</p>`
    : `<p class="hint pb-causa">${esc(f.causa)}</p>`;
  body.innerHTML =
    `<div class="pb-lista">${filas}</div>` +
    `<h3 class="pb-h">🏕 Fundar una aldea <small>(${v.ciudades.filter((c) => c.estado !== "camino").length} de ${v.tope})</small></h3>` +
    (f.ok ? `<p class="hint">${esc(f.causa)} Al tocar un lugar llega la carta con quién va y qué lleva.</p>` : "") +
    fundar;
  body.querySelectorAll<HTMLButtonElement>("[data-ir]").forEach((b) => b.addEventListener("click", () => on.ir(Number(b.dataset.ir))));
  body.querySelectorAll<HTMLButtonElement>(".pb-lugar").forEach((b) => b.addEventListener("click", () => on.fundar(Number(b.dataset.x), Number(b.dataset.y))));
}
