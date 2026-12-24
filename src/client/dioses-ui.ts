/**
 * "Magia y dioses", MD1: el panel 🗿 "Dioses y espíritus" (docs/diseno.md, "Pantalla" de "Magia y dioses" y la ficha
 * MD1 del panel). Cada dios despierto con su poder en renglones, su favor, lo que lo ofende en una línea, lo que dio
 * y lo que cobró, sus votos con plazo, sus ofensas pendientes (con los días que quedan si ya avisó) y sus creyentes;
 * lo que les falta a los que juntan días; debajo, los espíritus de siempre (`renderPantheon` de lore-ui.ts).
 * Se carga con `import()` (reexportado en paneles.ts).
 */
import type { PantheonMsg, DiosesPanel } from "../core/protocol";
import type { DiosVista } from "../core/dioses/api";
import { DIOSES_MD1, CARTAS_DIOSES } from "../content/dioses";
import { renderPantheon } from "./lore-ui";
import { esc } from "./colony-ui";
import { magiaPanelHtml } from "./magia-ui";
import { maldicionesPanelHtml } from "./maldiciones-ui";
import { TINTAS_DIOS } from "../content/tintas";

/** Tintas de los dioses (0..9): la del nombre, la misma en el mapa, las cartas y la vista 3D (MD5: una sola tabla). */
const TINTAS = TINTAS_DIOS;
const fill = (s: string, v: Record<string, string | number>): string => s.replace(/\{([a-z.]+)\}/g, (m, k) => (k in v ? String(v[k]) : m));
const favorColor = (f: number) => (f <= -40 ? "#ff6f4f" : f < -10 ? "#ffb347" : f >= 40 ? "#8fdc78" : f > 10 ? "#b8e08a" : "#cdbb9c");
const favorPalabra = (f: number) => (f <= -30 ? "▼▼ Enojado" : f < -10 ? "▼ Molesto" : f >= 30 ? "▲▲ Complacido" : f > 10 ? "▲ Conforme" : "● Quieto");

function diosCard(d: DiosVista): string {
  const P = DIOSES_MD1.panel;
  const tinta = TINTAS[d.tinta % TINTAS.length];
  const pos = Math.round((d.favor + 100) / 2);
  let h = `<article class="spirit dios" style="border-left:4px solid ${tinta}">`;
  h += `<header><b><i class="dios-punto" style="background:${tinta}" aria-hidden="true"></i>${esc(d.nombre)}</b><small>${esc(d.epiteto)} · despierto</small></header>`;
  h += `<p class="dios-ofende"><b>${esc(P.ofende)}:</b> ${esc(d.ofende)}</p>`;
  h += `<div class="favor" role="img" aria-label="${esc(P.favor)} ${d.favor}">`;
  h += `<span class="favor-bar"><i style="left:${pos}%;background:${favorColor(d.favor)}"></i></span>`;
  h += `<span class="favor-label" style="color:${favorColor(d.favor)}">${favorPalabra(d.favor)}</span></div>`;
  h += `<details class="sp-myth dios-poder"><summary>${esc(P.poder)} ${d.poder} · 👥 ${d.creyentes} ${esc(P.creyentes.toLowerCase())}</summary><ul class="dios-renglones">`;
  for (const r of d.poderCausas) h += `<li><span>${esc(r.texto)}</span><b>${r.n >= 0 ? "+" : ""}${r.n}</b></li>`;
  h += `</ul></details>`;
  if (d.ofensas.length) {
    h += `<p class="sp-line warn"><b>${esc(P.ofensas)}:</b></p><ul class="dios-lista">`;
    for (const o of d.ofensas) h += `<li class="warn">${esc(o.causa)} <small>(${esc(o.avisoEn >= 0 ? fill(P.avisoEn, { d: o.avisoEn }) : P.sinAviso)})</small></li>`;
    h += `</ul>`;
  }
  if (d.votos.length) {
    h += `<p class="sp-line"><b>${esc(P.votos)}:</b></p><ul class="dios-lista">`;
    for (const v of d.votos) h += `<li>${esc(fill(CARTAS_DIOSES.voto, { dios: d.nombre, que: v.que, d: v.quedan }))}</li>`;
    h += `</ul>`;
  }
  if (d.dio) h += `<p class="sp-line">${esc(P.dio)}: ${esc(d.dio)}</p>`;
  if (d.cobro) h += `<p class="sp-line">${esc(P.cobro)}: ${esc(d.cobro)}</p>`;
  return h + `</article>`;
}

/** Lo que falta a un espíritu que junta días para despertar. */
function faltaCard(f: DiosesPanel["faltas"][number]): string {
  const P = DIOSES_MD1.panel;
  return `<div class="dios-falta"><b>${esc(f.nombre)}</b> · ${esc(P.despierta)}: ${f.falta.map(esc).join(", ")}.</div>`;
}

/** Menú → 🗿: con dioses, "Dioses y espíritus"; sin ellos, el panel de siempre. */
export function renderDioses(el: HTMLElement, p: PantheonMsg): void {
  const d = p.dioses;
  if (!d) {
    renderPantheon(el, p);
    if (p.magia) el.insertAdjacentHTML("afterbegin", magiaPanelHtml(p)); // MD2: lo arcano, desde el primer uso
    if (p.maldiciones) el.insertAdjacentHTML("afterbegin", maldicionesPanelHtml(p)); // MD3
    return;
  }
  const P = DIOSES_MD1.panel;
  let h = "";
  if (d.dioses.length) {
    h += `<p class="trad-sum">${esc(d.rezaNombre ? `🙏 ${P.reza}: ${d.rezaNombre}` : P.nadieReza)}</p>`;
    h += d.dioses.map(diosCard).join("");
  }
  if (d.faltas.length) h += d.faltas.map(faltaCard).join("");
  h += maldicionesPanelHtml(p); // MD3: reliquias y malditos (vacío sin nada de eso)
  h += magiaPanelHtml(p); // MD2: lo arcano (vacío antes del primer uso)
  h += `<h4>${esc(d.dioses.length ? P.dormidos : "Espíritus")}</h4><div class="dioses-esp"></div>`;
  el.innerHTML = h;
  // Los despiertos ya están arriba: abajo, solo los que duermen.
  const arriba = new Set(d.dioses.map((x) => x.espiritu));
  renderPantheon(el.querySelector(".dioses-esp") as HTMLElement, { ...p, espiritus: p.espiritus.filter((x) => !arriba.has(x.id)) });
}

/** El título del panel 🗿. */
export function tituloDioses(p: PantheonMsg): string | null {
  return p.dioses?.alguno ? CARTAS_DIOSES.panel : null;
}

/** La línea de la tarjeta de casilla: lo que ofendería a un dios tocarla (antes del toque). */
export function diosTileHtml(t: string): string {
  return `<p class="dios-aviso">⚠ ${esc(t)}</p>`;
}
