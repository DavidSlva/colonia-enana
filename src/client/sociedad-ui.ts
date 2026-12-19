/**
 * Fase 7, tramo 1: el panel "Quién habla" (Menú) y los renglones de la ficha (pestaña Familia). Solo dibuja; los datos
 * los arma el núcleo (src/core/sociedad: view y persona). Fichas S1 a S5 en docs/diseno.md.
 */
import type { SociedadView, PersonaSociedad, PersonaRef } from "../core/sociedad";
import { esc } from "./colony-ui";

const signed = (v: number): string => (v > 0 ? `+${v}` : String(v));
const who = (p: PersonaRef): string =>
  p.agent >= 0 ? `<button class="link" data-agent="${p.agent}">${esc(p.name)}</button>` : `<span>${esc(p.name)}</span>`;

export function renderSociedad(el: HTMLElement, v: SociedadView | null): void {
  if (!v) {
    el.innerHTML = `<p class="empty">Esta partida no tiene sociedad todavía.</p>`;
    return;
  }
  let h = `<h4>🗣 Quién habla por todos</h4>`;
  if (v.voz) {
    const r = v.voz.respaldo;
    const color = r >= 60 ? "#7fd36b" : r >= 35 ? "#e8b04a" : "#e0533d";
    h += `<p class="soc-voz"><b>${who(v.voz)}</b><br><small>${esc(v.voz.desde)}</small></p>`;
    h += `<p class="hint">Respaldo: lo que pesa su palabra hoy, y por qué.</p><div class="row goal-prog"><span class="bar"><span style="width:${r}%;background:${color}"></span></span><b>${r} %</b></div>`;
    h += `<ul class="reasons">${v.voz.causas
      .map((c) => `<li><span>${esc(c.label)}</span><b class="${c.value >= 0 ? "pos" : "neg"}">${signed(c.value)}</b></li>`)
      .join("")}</ul>`;
  } else h += `<p class="empty">${esc(v.sinVoz ?? "")}</p>`;
  h += `<h4>El agua</h4><p class="soc-ronda">${esc(v.ronda)}</p>`;
  h += `<h4>Bandos</h4>`;
  h += v.bandos.length
    ? v.bandos
        .map(
          (b) =>
            `<div class="soc-bando"><b>${esc(b.nombre)}</b> <small>(${b.miembros.length})</small><br><small>${esc(b.porque)}</small><br>${b.miembros.map(who).join(" ")}</div>`,
        )
        .join("")
    : `<p class="empty">No hay bandos: nadie se junta contra quien habla.</p>`;
  h += `<h4>Lo de cada uno</h4>`;
  h += `<p class="hint">${v.cosas.conDueno} ${v.cosas.conDueno === 1 ? "cosa tiene" : "cosas tienen"} dueño · ${v.cosas.deTodos} ${v.cosas.deTodos === 1 ? "es" : "son"} de todos · ${v.hechos.herencias} herencias · ${v.hechos.pleitos} pleitos · ${v.hechos.disputas} disputas por la voz.</p>`;
  if (v.cosas.lista.length) h += `<ul class="sum-list">${v.cosas.lista.map((c) => `<li>${esc(c.que)}: ${esc(c.dueno)}</li>`).join("")}</ul>`;
  el.innerHTML = h;
}

/** Renglones de la ficha (pestaña Familia): si habla por todos, su bando, lo suyo y sus agravios. Vacío si no hay nada. */
export function personaSociedadHtml(s: PersonaSociedad | undefined): string {
  if (!s) return "";
  let h = "";
  if (s.rol) h += `<div class="soc-rol">${esc(s.rol)}</div>`;
  if (s.bando) h += `<div class="soc-rol">👥 ${esc(s.bando)}</div>`;
  if (s.suyo.length) h += `<h4>Lo suyo</h4><ul class="sum-list">${s.suyo.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  if (s.agravios.length) h += `<h4>Agravios</h4><ul class="sum-list">${s.agravios.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  return h;
}
