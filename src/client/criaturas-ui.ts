/**
 * Fase 8e, tramo C6: la pantalla de las criaturas (fichas V1 y V3 de "Criaturas fantásticas", docs/diseno.md).
 *  - **Tarjeta de criatura (V1):** se suma a la tarjeta de animal (stone-ui.ts) al tocar una criatura: lo que la atrae,
 *    lo que la aleja y lo que deja (solo lo que se sabe: "¿?" si no), su riesgo, los vínculos con su botón (los que la
 *    colonia ya atiende: quemar velos o nido, tocón, sal, cebo; los demás dicen qué falta) y su "¿Por qué?".
 *  - **Bestiario (V3):** pestaña del lector de la crónica: cada criatura vista u oída y cada Grande, con cuánto se sabe;
 *    cada entrada se abre (toque de 44 px o más) con su tarjeta; la de una Grande trae su leyenda y su escalón.
 * Lee `Snapshot.criaturas` (`CriaturasVista`); arma la tarjeta con `CRIATURA[sp]` y `PORQUE` de content/criaturas.ts.
 * Se carga con `import()` (reexportado en paneles.ts). Solo dibuja: main.ts manda las órdenes.
 */
import type { CriaturaTarjeta, CriaturasVista, Conocimiento, EntradaBestiario, GrandeVista, Vinculo, VinculoVista } from "../core/criaturas/api";
import { CRIATURA, PORQUE, MATERIALES_CRIATURA } from "../content/criaturas";
import { SPECIES } from "../core/systems/fauna";
import {
  ALEJA_TXT, ATRAE_TXT, CRIANZA_UI as TC, CRIATURAS_UI as T, CUERPO_TXT, DEJA_TXT, ESCALON_TXT, SABE_TXT, TAMANO_TXT, VIDA_TXT, VINCULO_TXT,
} from "../content/criaturas-vista";
import { esc } from "./colony-ui";
import { dwarfLook } from "../art/dwarf";
import { vivo } from "../tres/aspecto";

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const matTxt = (id: string) => MATERIALES_CRIATURA.find((m) => m.id === id)?.nombre ?? DEJA_TXT[id] ?? id.replace(/_/g, " ");
const saberTxt = (id: string) => id.replace(/_/g, " ");

/** Las órdenes de la fauna (C1) que la tarjeta ofrece, por conducta: quemar, tocón, sal, cebo. */
export type ActoTarjeta = "quemar" | "toco" | "sal" | "cebo";
function actosDe(sp: number): { act: ActoTarjeta; boton: string; aviso?: string }[] {
  const c = CRIATURA[sp];
  if (!c) return [];
  switch (c.conducta) {
    case "velos": return [{ act: "quemar", boton: T.quemarVelos }];
    case "nido": return [{ act: "quemar", boton: T.quemarNido, aviso: T.quemarNidoAviso }];
    case "roba": return [{ act: "toco", boton: T.toco }];
    case "derriba": return [{ act: "sal", boton: T.sal }];
    case "bajo_nieve": return [{ act: "cebo", boton: T.cebo }];
    default: return [];
  }
}

/**
 * La tarjeta de una especie con lo que se sabe (forma `CriaturaTarjeta` del contrato). Oída: ni lo que la atrae ni lo
 * que la aleja (null = "¿?"); vista: lo que la atrae y lo que la aleja; estudiada, lo mismo (el saber lo afinará).
 */
export function tarjetaDe(sp: number, sabe: Conocimiento): CriaturaTarjeta | null {
  const c = CRIATURA[sp], s = SPECIES[sp];
  if (!c || !s) return null;
  const visto = sabe === "vista" || sabe === "estudiada";
  const conBoton = new Set<Vinculo>(["cazar", "evitar", "ahuyentar"]);
  const vinculos: VinculoVista[] = c.vinculos.map((v) => {
    if (conBoton.has(v)) return { v, boton: VINCULO_TXT[v], puede: true };
    const falta = c.saberes[0];
    return { v, boton: VINCULO_TXT[v], puede: false, porque: falta ? T.falta(saberTxt(falta)) : undefined };
  });
  const riesgo = c.hiere
    ? s.dangerous ? "Fiera: ataca si la provocan o si tiene hambre. Avisa antes con su rastro." : "Se defiende si la acorralan o la cazan."
    : "No hace daño a nadie.";
  return {
    sp, nombre: s.name, sabe,
    atrae: visto ? c.atrae.map((a) => ATRAE_TXT[a]) : [null],
    aleja: visto ? c.aleja.map((a) => ALEJA_TXT[a]) : [null],
    deja: c.deja.map((d) => matTxt(d.mat)),
    vinculos, riesgo,
  };
}

const lista = (xs: (string | null)[]) => (xs.length ? xs.map((x) => (x === null ? T.noSe : esc(x))).join(", ") : esc(T.nada));

/** El "¿Por qué?" de una especie: qué la trae y qué la aleja (si se la vio). */
function porQueHtml(sp: number, sabe: Conocimiento): string {
  const id = SPECIES[sp]?.id;
  const p = id ? PORQUE[id] : undefined;
  if (!p) return "";
  const cuerpo = sabe === "oida" || sabe === "nada" ? `<p>${esc(T.porQueOida)}</p>` : `<p>${esc(p.trae)}</p><p>${esc(p.aleja)}</p>`;
  return `<details class="cr-porque"><summary>${esc(T.porQue)}</summary>${cuerpo}</details>`;
}

/**
 * La parte de criatura de la tarjeta de animal (V1). Los botones llevan `data-cr-act` (main.ts manda la orden
 * `{type:"criatura", act, pos}` con la casilla del animal).
 */
export function tarjetaCriaturaHtml(sp: number, sabe: Conocimiento, conBotones = true, ocultar: readonly Vinculo[] = []): string {
  const t = tarjetaDe(sp, sabe);
  if (!t) return "";
  const vin = t.vinculos.filter((v) => !v.puede && !ocultar.includes(v.v)).map((v) => `<li>${esc(v.boton)}${v.porque ? ` · <span class="cr-falta">${esc(v.porque)}</span>` : ""}</li>`).join("");
  const actos = conBotones
    ? actosDe(sp).map((a) => `<button class="cr-act" data-cr-act="${a.act}">${esc(a.boton)}</button>${a.aviso ? `<p class="beast-note">${esc(a.aviso)}</p>` : ""}`).join("")
    : "";
  return `<section class="cr-tarjeta">` +
    `<h4>${esc(T.loSabido)} <span class="cr-sabe">· ${esc(SABE_TXT[t.sabe])}</span></h4>` +
    `<dl class="cr-dl"><dt>${esc(T.atrae)}</dt><dd>${lista(t.atrae)}</dd><dt>${esc(T.aleja)}</dt><dd>${lista(t.aleja)}</dd><dt>${esc(T.deja)}</dt><dd>${lista(t.deja)}</dd></dl>` +
    `<p class="beast-risk">${esc(t.riesgo)}</p>` +
    actos +
    (vin ? `<ul class="cr-vinculos">${vin}</ul>` : "") +
    porQueHtml(sp, t.sabe) +
    `</section>`;
}

/** La tarjeta de una Grande (V1 y V3): nombre en la lengua de quien cuenta, texto, leyenda, escalón, lo que la trae. */
export function grandeHtml(g: GrandeVista): string {
  const dicen = g.dicen ? `<p class="cr-dicen">${esc(T.dicen)}</p>` : "";
  const otros = g.otros.length ? `<p class="card-meta">${g.otros.map((o) => `${esc(o.pueblo)}: ${esc(o.nombre)}`).join(" · ")}</p>` : "";
  const ley = g.leyenda.length
    ? `<h4>${esc(T.leyenda)}</h4><ul class="cr-leyenda">${g.leyenda.map((l) => `<li><b>${l.anio < 0 ? `${-l.anio} años antes` : `Año ${l.anio}`}</b> · ${esc(l.texto)}</li>`).join("")}</ul>`
    : "";
  return `<section class="cr-tarjeta cr-grande">` +
    `<p class="card-meta">${esc(cap(CUERPO_TXT[g.cuerpo]))} ${esc(TAMANO_TXT[g.tamano])} · ${esc(SABE_TXT[g.sabe])}${g.glosa ? ` · «${esc(g.glosa)}»` : ""}</p>` +
    otros + dicen +
    `<p class="card-text">${esc(g.texto)}</p>` +
    `<p class="cr-escalon"><b>${esc(T.escalon)}:</b> ${esc(ESCALON_TXT[g.escalon])} · ${esc(VIDA_TXT[g.vida])}</p>` +
    `<dl class="cr-dl"><dt>${esc(T.atrae)}</dt><dd>${g.apetito ? esc(g.apetito) : T.noSe}</dd><dt>${esc(T.aleja)}</dt><dd>${g.aleja ? esc(g.aleja) : T.noSe}</dd></dl>` +
    (g.herida ? `<p class="beast-note">${esc(cap(g.herida.texto))}.</p>` : "") +
    (g.dios ? `<p class="card-meta">Es de ${esc(g.dios)}.</p>` : "") +
    ley +
    (g.guarida ? `<p class="card-meta">${esc(T.guarida)}</p>` : "") +
    `</section>`;
}

function entradaHtml(e: EntradaBestiario, v: CriaturasVista): string {
  const g = e.grande >= 0 ? v.grandes.find((x) => x.id === e.grande) : undefined;
  const titulo = g ? `${esc(g.nombre)}${g.epiteto ? `, ${esc(g.epiteto)}` : ""}` : esc(cap(e.nombre));
  const cuerpo = g ? grandeHtml(g) : e.sp >= 0 ? tarjetaCriaturaHtml(e.sp, e.sabe, false) : "";
  return `<details class="cr-entrada" data-cr-sp="${e.sp}" data-cr-grande="${e.grande}">` +
    `<summary><span class="cr-nombre">${titulo}</span><span class="cr-sabe">${esc(SABE_TXT[e.sabe])}</span><span class="cr-linea">${esc(e.linea)}</span></summary>` +
    cuerpo + (e.hecho >= 0 ? `<p class="card-meta">${esc(T.primerHecho)}</p>` : "") +
    `</details>`;
}

/** La pestaña Bestiario del lector (V3). */
export function bestiarioHtml(v: CriaturasVista | null | undefined): string {
  if (!v || !v.bestiario.length) return `<p class="empty">${esc(T.vacio)}</p>`;
  const fauna = v.bestiario.filter((e) => e.grande < 0), grandes = v.bestiario.filter((e) => e.grande >= 0);
  return `<div class="cr-bestiario">` +
    (grandes.length ? `<h3>${esc(T.seccionGrandes)}</h3>${grandes.map((e) => entradaHtml(e, v)).join("")}` : "") +
    (fauna.length ? `<h3>${esc(T.seccionFauna)}</h3>${fauna.map((e) => entradaHtml(e, v)).join("")}` : "") +
    `</div>`;
}

/** Cuánto se sabe de una especie según el Bestiario (si se la está tocando, al menos "vista"). */
export function sabeDe(v: CriaturasVista | null | undefined, sp: number): Conocimiento {
  const e = v?.bestiario.find((x) => x.sp === sp);
  return e && e.sabe === "estudiada" ? "estudiada" : "vista";
}

/**
 * 8e (C2): la crianza en la tarjeta de animal (V1): "Criar" (o "Soltar" si ya es criado) con `data-cr-act`, apagado con
 * su porqué si no se puede, y lo del criado (nombre, dueño y su "¿Por qué?"). Vacío si el animal no se cría.
 */
export function crianzaHtml(v: CriaturasVista | null | undefined, id: number): string {
  const c = v?.crianza?.find((x) => x.id === id);
  if (!c) return "";
  const cr = c.criado;
  const act = cr ? "soltar" : "criar";
  const quien = cr ? `<p class="card-meta">${esc(cap(cr.nombre))} · ${esc(cr.dueno === "de todos" ? "de todos" : `de ${cr.dueno}`)}${cr.arisco ? ` · ${esc(T.arisco)}` : ""}</p>` : "";
  const boton = `<button class="cr-act" data-cr-act="${act}" data-cr-id="${id}"${c.vinculo.puede ? "" : " disabled"}>${esc(c.vinculo.boton)}</button>`;
  const no = !c.vinculo.puede && c.vinculo.porque ? `<p class="beast-note">${esc(c.vinculo.porque)}</p>` : "";
  const porque = cr?.porque ? `<details class="cr-porque"><summary>${esc(T.porQue)}</summary><p>${esc(cr.porque)}</p></details>` : "";
  return `<section class="cr-tarjeta cr-crianza">${quien}${boton}${no}${porque}</section>`;
}

// ---------------------------------------------------------------- C2, vista: lo que suma a la tarjeta del animal

/** El color de la cinta del criado (el mismo que en 3D, src/tres/modelos/crianza.ts: la ropa del dueño, más viva). */
function colorCinta(persona: number, arisco: boolean): string {
  if (arisco) return "#8c867a";
  if (persona < 0) return "#c8963c";
  const t = dwarfLook(persona).tunic;
  const hex = vivo((Math.round(t[0]) << 16) | (Math.round(t[1]) << 8) | Math.round(t[2]));
  return `#${hex.toString(16).padStart(6, "0")}`;
}

/**
 * Lo que la vista de la crianza suma a la sección de `crianzaHtml`: el color del dueño (el de su cinta en 3D) y los
 * días sin comer del criado, la doma en curso (con los días del cornamusgo), "Armar velario" junto a una velatriz o a
 * una brasilla criada (apagado con su causa si no se puede) y, para la brasilla, "Elegir su galería" (el segundo
 * toque). Los botones llevan `data-crz-act` ("velario" o "galeria"); main.ts manda la orden.
 */
export function crianzaMasHtml(v: CriaturasVista | null | undefined, id: number, galeria: boolean): string {
  const m = v?.crianzaMapa;
  const c = m?.criados.find((x) => x.ranura === id);
  const d = m?.domas.find((x) => x.ranura === id);
  const ve = m?.velarioAqui.find((x) => x.ranura === id);
  const cr = v?.crianza?.find((x) => x.id === id)?.criado;
  let h = "";
  if (c) {
    // La cinta (del color de su dueño, como en 3D) y para qué sirve; el nombre y el dueño ya los dice crianzaHtml.
    h += `<p class="card-meta"><span class="crz-cinta" style="background:${colorCinta(c.persona, c.arisco)}" aria-hidden="true"></span>${esc(TC.cinta)}${cr ? ` · <b>${esc(TC.uso[cr.uso] ?? cr.uso)}</b>` : ""}</p>`;
    if (c.hambre > 0) h += `<p class="beast-note crz-mal">${esc(TC.hambre(c.hambre))}</p>`;
  }
  if (d) h += `<p class="beast-note">${esc(TC.doma(d.dias, d.de))}</p>`;
  if (galeria) h += `<button class="cr-act" data-crz-act="galeria">${esc(c ? TC.otraGaleria : TC.criarGaleria)}</button>`;
  if (ve)
    h += `<button class="cr-act" data-crz-act="velario"${ve.puede ? "" : " disabled"}>${esc(TC.velario)}</button>` +
      (!ve.puede && ve.porque ? `<p class="beast-note">${esc(ve.porque)}</p>` : "");
  return h;
}
