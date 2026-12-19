/**
 * Fase 7, tramo 1: el panel "Quién habla" (Menú) y los renglones de la ficha (pestaña Familia). Solo dibuja; los datos
 * los arma el núcleo (src/core/sociedad: view y persona). Fichas S1 a S5 en docs/diseno.md.
 * Tramo 2 (fichas S6 a S11): "La fe" (doctrina, credo apartado, lugar del rito), el consejo, y la tarjeta de casilla
 * de la piedra del habla, el rito, lo disputado y los turnos del pozo (con "Aquí el rito" / "Quitar el rito").
 */
import type { SociedadView, PersonaSociedad, PersonaRef, SociedadTile } from "../core/sociedad";
import { RITO, FE } from "../content/sociedad";
import { LEY, CLASES } from "../content/leyes";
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
  if (v.consejo) h += `<p class="hint">${esc(v.consejo)}</p>`;
  h += `<h4>El agua</h4><p class="soc-ronda">${esc(v.ronda)}</p>`;
  // Tramo 2: la fe.
  if (v.fe && (v.fe.credos.length || v.fe.sin)) {
    h += `<h4>🕯 ${esc(FE.titulo)}</h4>`;
    if (!v.fe.credos.length) h += `<p class="empty">${esc(v.fe.sin ?? "")}</p>`;
    for (const c of v.fe.credos) {
      h += `<div class="soc-bando"><b>${esc(c.nombre)}</b>${c.profeta ? ` <small>· ${esc(FE.suProfeta)}: ${who(c.profeta)}</small>` : ""}`;
      h += `<ul class="sum-list">${c.lineas.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`;
      if (c.rito) h += `<small>⛩ ${esc(c.rito)}</small>`;
      h += `</div>`;
    }
    if (v.fe.deseo) h += `<p class="hint">⛩ ${esc(v.fe.deseo)}</p>`;
  }
  // Tramo 3: gobierno, leyes y clases (fichas S12 a S15).
  if (v.leyes) h += leyesHtml(v.leyes);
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
  if (s.fe) h += `<div class="soc-rol">${esc(s.fe)}</div>`;
  if (s.lejos) h += `<div class="hint">${esc(s.lejos)}</div>`;
  if (s.extrana) h += `<div class="hint">🍂 ${esc(s.extrana)}</div>`;
  if (s.clase) h += `<div class="soc-rol">⚒ ${esc(s.clase)}</div>`;
  if (s.leyes?.length) h += `<h4>📜 Las leyes</h4><ul class="sum-list">${s.leyes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  if (s.suyo.length) h += `<h4>Lo suyo</h4><ul class="sum-list">${s.suyo.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  if (s.agravios.length) h += `<h4>Agravios</h4><ul class="sum-list">${s.agravios.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  return h;
}

/** Tarjeta de casilla (fase 7, tramo 2): la piedra del habla, el lugar del rito, lo disputado, los turnos del pozo. */
export function sociedadTileHtml(t: SociedadTile): string {
  let h = `<h4>${esc(t.titulo)}</h4><p class="card-text">${esc(t.texto)}</p>`;
  if (t.rito === "poner") h += `<div class="card-opts"><button data-act="rito" data-do="poner">${esc(RITO.boton)}</button></div>`;
  else if (t.rito === "quitar") h += `<div class="card-opts"><button data-act="rito" data-do="quitar" class="secondary">${esc(RITO.quitar)}</button></div>`;
  return h;
}

/** Fase 7, tramo 3: el gobierno de hoy, cada ley con su porqué (pidió, efecto, quién la aprueba, rupturas) y las clases. */
function leyesHtml(l: NonNullable<SociedadView["leyes"]>): string {
  let h = `<h4>🏛 ${esc(l.gobierno.nombre)}</h4><p class="hint">${esc(l.gobierno.texto)}</p><p class="soc-ronda">${esc(l.gobierno.juez)}</p>`;
  h += `<h4>📜 ${esc(LEY.titulo)}</h4>`;
  if (l.espera) h += `<p class="hint">✉ ${esc(l.espera)}</p>`;
  if (l.vacio) h += `<p class="empty">${esc(l.vacio)}</p>`;
  for (const x of l.lista) {
    h += `<div class="soc-bando soc-ley"><b>${esc(x.nombre)}</b><br><span>${esc(x.dice)}</span>`;
    h += `<details><summary>¿Por qué?</summary><ul class="sum-list"><li>${esc(x.desde)}</li><li>${esc(x.efecto)}</li><li>${esc(x.opinan)}</li><li>${esc(x.rompe)} ${esc(x.rotas)}</li></ul></details></div>`;
  }
  if (l.lista.length) h += `<p class="hint">${esc(l.gobierno.cupo)}</p>`;
  if (l.pueblo) h += `<p class="hint">🏘 ${esc(l.pueblo)}</p>`;
  h += `<h4>⚒ ${esc(CLASES.titulo)}</h4>`;
  if (!l.clases.length) h += `<p class="empty">${esc(CLASES.vacio)}</p>`;
  for (const c of l.clases) h += `<div class="soc-bando"><b>${esc(c.nombre)}</b> <small>(${c.miembros.length})</small><br>${c.miembros.slice(0, 12).map(who).join(" ")}${c.miembros.length > 12 ? ` <small>y ${c.miembros.length - 12} más</small>` : ""}</div>`;
  h += `<p class="hint">${esc(l.envidia)}</p>`;
  return h;
}
