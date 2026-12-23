/**
 * Fase 9, tramo 9b: el panel 🛡 Defensa (Menú → 🛡 Defensa). La guardia con su ajuste de tres niveles y lo que cuesta,
 * armar a todos, el techo suelto y anegar la vega (decisiones del jugador, cada una con lo que pierde), las obras de
 * defensa que la colonia puso sola (con Quitar y No aquí) y los que están a la puerta. Datos: `SlowInfo.defensa`
 * (src/core/defensa, `slow()`). Se carga con import() desde paneles.ts. Los botones dicen su acción con
 * `data-defensa`; main.ts manda la orden `{type: "defensa"}`.
 */
import type { DefensaSlow } from "../core/defensa";
import { esc } from "./colony-ui";

export function defensaHtml(d: DefensaSlow | null | undefined): string {
  if (!d) return `<p>No hay nada que defender todavía.</p>`;
  const h: string[] = [];
  if (d.amenaza) h.push(`<p class="def-amenaza">⚠ ${esc(d.amenaza)}</p>`);
  for (const x of d.hostiles)
    h.push(`<p class="def-hostil">🏕 <b>${esc(x.nombre)}</b>: ${x.n}, ${esc(x.fase)}${x.postura ? ` (${esc(x.postura)})` : ""}${x.comida ? `; les queda comida para ${x.comida} día${x.comida === 1 ? "" : "s"}` : ""}.</p>`);
  h.push(`<h3>Guardia</h3><div class="def-niveles" role="radiogroup">`);
  d.niveles.forEach((n, i) =>
    h.push(`<button type="button" role="radio" aria-checked="${i === d.nivel}" class="${i === d.nivel ? "on" : ""}" data-defensa="nivel" data-n="${i}">${esc(n.nombre)}<small>${n.n}</small></button>`));
  h.push(`</div><p class="def-costo">${esc(d.costo.charAt(0).toUpperCase() + d.costo.slice(1))}${d.practica ? ". Practican unas horas por día." : ". En paz no practican."}</p>`);
  if (d.guardia.length)
    h.push(`<ul class="def-guardia">${d.guardia.map((g) => `<li>${esc(g.nombre)} <small>Combate ${g.combate}${g.secuela ? `, ${esc(g.secuela)}` : ""}</small><button type="button" data-defensa="guardia" data-p="${g.p}" aria-label="Sacar de la guardia">Sacar</button></li>`).join("")}</ul>`);
  h.push(`<h3>Lo que decides tú</h3>`);
  h.push(`<button type="button" class="def-dec${d.armar ? " on" : ""}" data-defensa="armar" data-on="${d.armar ? 0 : 1}">🗡 Armar a todos: ${d.armar ? "sí" : "no"}<small>Cada adulto pelea con un palo aguzado; los niños quedan adentro.</small></button>`);
  if (d.techo) h.push(`<button type="button" class="def-dec" data-defensa="techo">🪨 Techo suelto en la galería<small>Cae una sola vez sobre los que entren; la galería se pierde.</small></button>`);
  if (d.vega) h.push(`<button type="button" class="def-dec" data-defensa="vega">🌊 Anegar la vega<small>Barro para el que venga un mes; se pierde la cosecha de arriba.</small></button>`);
  if (d.obras.length) {
    h.push(`<h3>Obras de defensa</h3><ul class="def-obras">`);
    for (const o of d.obras)
      h.push(`<li>${o.icono} ${esc(o.nombre)} <small>${esc(o.estado)}. ${esc(o.causa)}</small><span><button type="button" data-defensa="quitar" data-pos="${o.pos}">Quitar</button><button type="button" data-defensa="noaqui" data-pos="${o.pos}">No aquí</button></span></li>`);
    h.push(`</ul>`);
  }
  if (d.cautivos) h.push(`<p>Tenemos ${d.cautivos} cautivo${d.cautivos === 1 ? "" : "s"}, vigilados; vuelven con la paz.</p>`);
  if (d.fuerza.length) h.push(`<h3>Lo que ven de nosotros</h3><p class="def-fuerza">${d.fuerza.map(esc).join(" · ")}</p>`);
  return h.join("");
}
