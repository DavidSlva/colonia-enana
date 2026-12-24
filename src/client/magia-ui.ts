/**
 * "Magia y dioses", MD2: lo mínimo de la pantalla para que lo arcano se lea (ficha "Ficha de vista MD2" de
 * docs/diseno.md): la franja de la ficha (don, hondura con su barra y su causa, lo que sabe, "Que vele"), las líneas de
 * la tarjeta de casilla (marca con firma, tramo y si late al revés, con "Borrar la marca"; el lugar de poder) y la
 * sección del panel 🗿 (el ajuste "¿Cuánto usan lo arcano?", quienes lo usan, marcas y lugares). El 3D es de MD5.
 * Los botones llevan `data-magia` con la orden en JSON: main.ts la manda tal cual (un solo manejador al final).
 * Se carga con `import()` (reexportado en paneles.ts por people-ui, place-ui y dioses-ui).
 */
import type { PersonMsg, TileMsg, PantheonMsg } from "../core/protocol";
import { MAGIA_MD2, MAGIA_MD4, AJUSTE_ARCANO, MARCAS_DEF } from "../content/magia";
import { HONDURA_PESA, HONDURA_CRISIS } from "../core/magia/api";
import { esc } from "./colony-ui";

const fill = (s: string, v: Record<string, string | number>): string => s.replace(/\{([a-z.]+)\}/g, (m, k) => (k in v ? String(v[k]) : m));
const dato = (o: unknown) => esc(JSON.stringify(o));
const colorH = (h: number) => (h > HONDURA_CRISIS ? "#ff6f4f" : h > HONDURA_PESA ? "#ffb347" : "#9fb8de");

/** La franja de la ficha. */
export function magiaFichaHtml(m: NonNullable<PersonMsg["magia"]>, persona: number): string {
  const F = MAGIA_MD2.ficha;
  let h = `<div class="magia-ficha"><b>✶ ${esc(F.titulo)}</b> · ${esc(fill(F.don, { n: m.don }))} (${esc(m.conDon ? F.conDon : F.sinDon)})`;
  if (m.hondura > 0 || m.causa) {
    h += `<div class="favor" role="img" aria-label="${esc(fill(F.hondura, { n: m.hondura }))}"><span class="favor-bar"><i style="left:${m.hondura}%;background:${colorH(m.hondura)}"></i></span>`;
    h += `<span class="favor-label" style="color:${colorH(m.hondura)}">${esc(fill(F.hondura, { n: m.hondura }))}</span></div>`;
    if (m.causa) h += `<p class="hint">${esc(m.causa)} ${esc(F.descansa)}</p>`;
    if (m.hondura > HONDURA_PESA) h += `<p class="card-text warn">${esc(MAGIA_MD2.pesa)}</p>`;
  }
  if (m.sabe.length) h += `<p class="hint">${esc(fill(F.sabe, { lista: m.sabe.join(", ") }))}</p>`;
  if (m.velar) h += `<button class="magia-btn" data-magia="${dato({ type: "magia", act: "vigilia", persona })}">🕯 ${esc(F.velar)}</button>`;
  // MD4: lo que obra (brebaje, si lo piden, lo que sabe a medias, los años) y "Darle un brebaje".
  for (const l of m.obra ?? []) h += `<p class="hint${l.startsWith("Pide") ? " warn" : ""}">${esc(l)}</p>`;
  if (m.brebaje) h += `<button class="magia-btn" data-magia="${dato({ type: "magia", act: "brebaje", persona })}">${esc(MAGIA_MD4.mezcla.darle)}</button>`;
  return h + `</div>`;
}

/** Las líneas de la tarjeta de casilla (y el botón de borrar la marca). */
export function magiaTileHtml(t: NonNullable<TileMsg["magia"]>, pos: number): string {
  let h = `<div class="magia-tarjeta">`;
  for (const l of t.lineas) h += `<p class="card-text">✶ ${esc(l)}</p>`;
  if (t.marca) h += `<button class="magia-btn" data-magia="${dato({ type: "magia", act: "borrar", pos })}">${esc(MAGIA_MD2.marca.borrar)}</button>`;
  if (t.apartar) h += `<button class="magia-btn" data-magia="${dato({ type: "magia", act: "apartar" })}">${esc(MAGIA_MD4.mezcla.apartar)}</button>`;
  if (t.hablar !== undefined) h += `<button class="magia-btn" data-magia="${dato({ type: "magia", act: "callada", pos })}">${esc(fill(MAGIA_MD4.callada.hablar, { "b.nombre": t.hablar.split(" ")[0] }))}</button>`;
  return h + `</div>`;
}

/** La sección de lo arcano del panel 🗿 (solo desde el primer uso). */
export function magiaPanelHtml(p: PantheonMsg): string {
  const v = p.magia;
  if (!v) return "";
  const A = MAGIA_MD2.ajuste;
  let h = `<section class="magia-panel"><h4>✶ ${esc(A.titulo)}</h4><div class="magia-ajuste" role="group">`;
  (["nada", "siempre", "aprieta"] as const).forEach((k, n) => {
    h += `<button class="magia-btn${v.ajuste === k ? " on" : ""}" aria-pressed="${v.ajuste === k}" data-magia="${dato({ type: "magia", act: "ajuste", n })}">${esc(AJUSTE_ARCANO[k].label)}</button>`;
  });
  h += `</div><p class="hint">${esc(AJUSTE_ARCANO[v.ajuste].texto)}</p>`;
  if (v.lanzadores.length) {
    h += `<p class="sp-line"><b>${esc(A.lanzadores)}:</b></p><ul class="dios-lista">`;
    for (const l of v.lanzadores) h += `<li>${esc((v.nombres[l.persona] ?? "").split(" ")[0])}: ${esc(fill(MAGIA_MD2.ficha.hondura, { n: l.hondura }))}${l.causa ? ` · ${esc(l.causa)}` : ""}</li>`;
    h += `</ul>`;
  }
  if (v.marcas.length) {
    h += `<p class="sp-line"><b>${esc(A.marcas)}:</b></p><ul class="dios-lista">`;
    for (const m of v.marcas) h += `<li${m.invertida ? ' class="warn"' : ""}>${esc(MARCAS_DEF[m.k].nombre)} · ${esc((v.nombres[m.autor] ?? "").split(" ")[0])} · ${m.tramo > 4 ? "apagada" : esc(fill(MAGIA_MD2.marca.tramo, { n: m.tramo }))}</li>`;
    h += `</ul>`;
  }
  if (v.lugares.length) {
    h += `<p class="sp-line"><b>${esc(A.lugares)}:</b></p><ul class="dios-lista">`;
    for (const l of v.lugares) h += `<li>${esc(l.nombre)}${l.cansado ? " · cansado" : ""}</li>`;
    h += `</ul>`;
  }
  return h + `</section>`;
}
