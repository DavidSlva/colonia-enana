/**
 * "Lo que pasó antes" (fase 8a): la página de la historia previa y la ficha de una ruina, dentro del mapa del mundo.
 * Se carga con import() al tocar el botón o una ruina (tope del bundle). Datos: `HistoriaVista` (core/historia/api.ts),
 * que manda el worker con la vista del mundo. Solo muestra lo que la colonia sabe; lo demás lo cuentan las visitas.
 */
import type { HistoriaVista } from "../core/historia/api";
import { esc } from "./colony-ui";

type Ruina = HistoriaVista["ruinas"][number];

/** Tintas de los dioses (0..9), las mismas que usa el panel de los dioses para el borde. */
const TINTAS = ["#e0a458", "#c9a0dc", "#7fc8f8", "#9fd88f", "#f28f6b", "#d8c27a", "#8fb8de", "#e6a0b4", "#b0d0a0", "#c8b0f0"];

/** Línea de una ruina en la lista (botón de 44 px). */
function ruinaRow(r: Ruina): string {
  return (
    `<button class="clan-row" data-ruina="${r.id}" style="--rel:${r.propio ? "#ffd36b" : "#9c8a70"}"><span class="ci">🏚</span>` +
    `<span class="cw"><b>${esc(r.nombre)}</b><small>«${esc(r.glosa)}»${(r.estudio ?? -1) >= 0 ? ` · estudiada ${r.estudio} %` : ""} · ${esc(r.linea)}</small></span><span class="chev">›</span></button>`
  );
}

/** La página: resumen, pueblos, lo que pasó por siglos, ruinas, rencores, saber perdido y figuras. */
export function historiaPaginaHtml(v: HistoriaVista): string {
  const pct = v.total ? Math.round((v.sabidos * 100) / v.total) : 100;
  let h =
    `<button class="link" id="w-back">‹ El mundo</button>` +
    `<div class="site-head"><span class="site-tag">📜 Historia previa</span><h2>Lo que pasó antes</h2>` +
    `<p class="site-sum">Antes de nosotros pasaron ${v.anios} años. Se sabe de ${v.pueblos.length} ${v.pueblos.length === 1 ? "pueblo" : "pueblos"} y de ${v.ruinas.length} ${v.ruinas.length === 1 ? "ruina" : "ruinas"}.</p></div>` +
    `<div class="hist-bar" role="img" aria-label="Se sabe ${v.sabidos} de ${v.total}"><i style="width:${pct}%"></i></div>` +
    `<p class="hint">${v.faltan === 0 ? "Ya se sabe todo lo que se cuenta del pasado." : `Quedan ${v.faltan} cosas por saber: las cuentan los viajeros y las guardan las ruinas.`}</p>`;
  if (v.pueblos.length)
    h += `<h4>Pueblos</h4><ul class="family">${v.pueblos
      .map((p) => `<li${p.propio ? ' class="hist-propio"' : ""}><span class="fk">${esc(p.nombre)}</span><span class="fv">${p.glosa ? `«${esc(p.glosa)}». ` : ""}${esc(p.linea)}</span></li>`)
      .join("")}</ul>`;
  // MD6: los dioses de los pueblos que se conocen (borde de su tinta; los olvidados, apagados).
  if (v.dioses?.length)
    h += `<h4>Dioses de los de antes</h4><ul class="site-list">${v.dioses
      .map((d) => `<li class="visit hist-dios${d.vive ? "" : " olvidado"}" style="--tinta:${TINTAS[d.tinta % TINTAS.length]}"><b>${d.vive ? "✶" : "🕯"}</b>${esc(d.linea)}${d.hechos.map((x) => `<small>${esc(x)}</small>`).join("")}</li>`)
      .join("")}</ul>`;
  if (v.ruinas.length) h += `<h4>Ruinas</h4><div class="clan-list">${v.ruinas.map(ruinaRow).join("")}</div>`;
  if (v.hallado?.length) h += `<h4>Lo hallado</h4><ul class="site-list">${v.hallado.map((t) => `<li class="visit"><b>🏺</b>${esc(t)}</li>`).join("")}</ul>`;
  if (v.rencores.length) h += `<h4>Rencores que siguen</h4><ul class="site-list">${v.rencores.map((t) => `<li class="visit"><b>⚡</b>${esc(t)}</li>`).join("")}</ul>`;
  if (v.perdido.length) h += `<h4>Saber perdido</h4><ul class="site-list">${v.perdido.map((t) => `<li class="visit"><b>🕯</b>${esc(t)}</li>`).join("")}</ul>`;
  if (v.figuras.length) h += `<h4>Nombres que quedaron</h4><ul class="site-list">${v.figuras.map((t) => `<li class="visit"><b>👤</b>${esc(t)}</li>`).join("")}</ul>`;
  if (v.siglos.length)
    h += `<h4>Lo que se cuenta</h4>${v.siglos
      .map((g) => `<div class="hist-siglo"><b>${esc(g.titulo)}</b>${g.lineas.map((l) => `<p>${esc(l.replace(/^Hace \d+ años: /, ""))}</p>`).join("")}</div>`)
      .join("")}`;
  return h;
}

/** Ficha de una ruina: de quién fue, cómo cayó, lo que queda a la vista y el saber que guarda. */
export function ruinaHtml(r: Ruina): string {
  const rows: string[] = [];
  const row = (k: string, val: string) => rows.push(`<li><span class="fk">${k}</span><span class="fv">${val}</span></li>`);
  row("Qué fue", esc(r.linea));
  if (r.dios) row("Su dios", esc(r.dios));
  if (r.restos) row("Se ve", esc(r.restos));
  if ((r.estudio ?? -1) >= 0) row("Estudiada", `${r.estudio} %: sus restos enseñan lo que sabían`);
  if (r.saber.length) row("Se perdió", r.saber.map((s) => `«${esc(s)}»`).join(", "));
  if (r.propio) row("Es nuestra", "Fue de nuestros antepasados: una expedición puede reclamarla");
  return (
    `<button class="link" id="w-historia-back" data-historia>‹ Lo que pasó antes</button>` +
    `<div class="site-head"><span class="site-tag">🏚 Ruina${r.propio ? " de los nuestros" : ""}</span><h2>${esc(r.nombre)}</h2><p class="site-sum">«${esc(r.glosa)}»</p></div>` +
    `<ul class="family">${rows.join("")}</ul>`
  );
}
