/**
 * Fase 7, tramo 3: la piedra de las leyes (dibujo) y la parte del panel "Quién habla" con el gobierno, las leyes y las
 * clases (fichas S12 a S15 en docs/diseno.md). Se carga con import() desde sociedad-draw.ts la primera vez que hace
 * falta, para no pesar en el bundle de la pantalla.
 */
import type { SociedadView, PersonaRef, PersonaSociedad } from "../core/sociedad";
import { esc } from "./colony-ui";

/** Losa ancha y baja, echada, con una muesca blanca por ley; con la ley escrita (d >= 8), renglones de runas y borde dorado. */
export function dibujarPiedraLeyes(ctx: CanvasRenderingContext2D, px: number, py: number, cx: number, ts: number, lw: number, d: number): void {
  const n = d & 7;
  const escrita = d >= 8;
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath();
  ctx.ellipse(cx, py + ts * 0.84, ts * 0.42, ts * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#a59d8f";
  ctx.strokeStyle = escrita ? "#d8b04a" : "#3b3833";
  ctx.lineWidth = escrita ? lw * 1.6 : lw;
  ctx.beginPath();
  ctx.moveTo(px + ts * 0.1, py + ts * 0.82);
  ctx.lineTo(px + ts * 0.16, py + ts * 0.36);
  ctx.lineTo(px + ts * 0.84, py + ts * 0.32);
  ctx.lineTo(px + ts * 0.9, py + ts * 0.82);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f4efe2";
  if (escrita)
    for (let j = 0; j < Math.min(4, n); j++) {
      const yy = py + ts * (0.44 + j * 0.09);
      for (let q = 0; q < 5; q++) ctx.fillRect(px + ts * (0.24 + q * 0.11), yy, ts * 0.06, Math.max(1, ts * 0.04));
    }
  else
    for (let j = 0; j < n; j++) ctx.fillRect(px + ts * (0.24 + j * 0.1), py + ts * 0.46, Math.max(1, ts * 0.05), ts * 0.24);
}

/** Fase 7, tramo 3: el gobierno de hoy, cada ley con su porqué (pidió, efecto, quién la aprueba, rupturas) y las clases. */
export function leyesHtml(l: NonNullable<SociedadView["leyes"]>, who: (p: PersonaRef) => string): string {
  let h = `<h4>🏛 ${esc(l.gobierno.nombre)}</h4><p class="hint">${esc(l.gobierno.texto)}</p><p class="soc-ronda">${esc(l.gobierno.juez)}</p>`;
  h += `<h4>📜 ${esc(l.titulos.leyes)}</h4>`;
  if (l.espera) h += `<p class="hint">✉ ${esc(l.espera)}</p>`;
  if (l.vacio) h += `<p class="empty">${esc(l.vacio)}</p>`;
  for (const x of l.lista) {
    h += `<div class="soc-bando soc-ley"><b>${esc(x.nombre)}</b><br><span>${esc(x.dice)}</span>`;
    h += `<details data-sid="ley-${esc(x.nombre)}"><summary>¿Por qué?</summary><ul class="sum-list"><li>${esc(x.desde)}</li><li>${esc(x.efecto)}</li><li>${esc(x.opinan)}</li><li>${esc(x.rompe)} ${esc(x.rotas)}</li></ul></details></div>`;
  }
  if (l.lista.length) h += `<p class="hint">${esc(l.gobierno.cupo)}</p>`;
  if (l.pueblo) h += `<p class="hint">🏘 ${esc(l.pueblo)}</p>`;
  h += `<h4>⚒ ${esc(l.titulos.clases)}</h4>`;
  if (!l.clases.length) h += `<p class="empty">${esc(l.titulos.clasesVacio)}</p>`;
  for (const c of l.clases) h += `<div class="soc-bando"><b>${esc(c.nombre)}</b> <small>(${c.miembros.length})</small><br>${c.miembros.slice(0, 12).map(who).join(" ")}${c.miembros.length > 12 ? ` <small>y ${c.miembros.length - 12} más</small>` : ""}</div>`;
  h += `<p class="hint">${esc(l.envidia)}</p>`;
  return h;
}

/** Renglones de la ficha (pestaña Familia): su clase y lo que piensa de cada ley, y las que rompió. */
export function personaLeyesHtml(s: PersonaSociedad): string {
  let h = s.clase ? `<div class="soc-rol">⚒ ${esc(s.clase)}</div>` : "";
  if (s.leyes?.length) h += `<h4>📜 Las leyes</h4><ul class="sum-list">${s.leyes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  return h;
}
