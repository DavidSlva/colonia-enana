/**
 * Fase 4, "el lugar importa" y "mapa local" en la pantalla: la tarjeta de una casilla (MAPA-02, LUGAR-02), el
 * peligro del almacén (LUGAR-04) y la carta de la primera caverna (MAPA-05). Sin estado: HTML a partir de los datos
 * que manda el worker (TileMsg, SlowInfo.danger).
 */
import { Tile } from "../core/map";
import type { TileMsg, DangerInfo, WaterTileInfo } from "../core/protocol";
import { PESCA } from "../content/pesca";
import { esc } from "./colony-ui";
import { obraHtml, noObrasHtml, obraTitulo, cuartoHtml, tallerHtml } from "./obras-ui";
import { aguaTileHtml } from "./agua-ui";
import { elabUi } from "./elab-lazy";
import { CONSTRUIR, COLUMNA } from "../content/construir";
import { sociedadTileHtml } from "./sociedad-ui";
import { diosTileHtml } from "./dioses-ui";
import { magiaTileHtml } from "./magia-ui";
import { cuartoCurarHtml } from "./enfermeria-ui"; // Enfermería E5

/** Color de la lente 🌱 según el % (el mismo que `lensColor` de render.ts, sin cargar el dibujante). */
const lensColor = (pct: number) => (pct >= 100 ? "#8fd16b" : pct >= 75 ? "#d6d36b" : pct >= 50 ? "#ffb347" : "#ff7a66");
const cap = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);

/** Nivel en palabras: "superficie" o "nivel −3". */
export function levelName(z: number): string {
  return z === 0 ? "superficie" : `nivel −${z}`;
}

/** Ícono y nombre de la casilla: el material si lo tiene ("Granito"), si no el tipo ("Agua"). */
export function tileTitle(t: TileMsg): { icon: string; name: string } {
  const plant = t.tile === Tile.Soil && t.z === 0 && (t.mat === "árbol" || t.mat === "matorral");
  let icon =
    t.tile === Tile.Rock ? "🪨"
    : t.tile === Tile.Ore ? (t.desc.includes("arde") ? "⚫" : "✨")
    : t.tile === Tile.Soil ? (plant ? (t.mat === "árbol" ? "🌳" : "🌿") : "🟫")
    : t.tile === Tile.Fungus ? "🍄"
    : t.tile === Tile.Water ? "💧"
    : t.tile === Tile.Farm ? "🌱"
    : t.tile === Tile.Stair ? "🪜"
    : t.tile === Tile.Hearth ? "🔥"
    : "👣";
  if (t.ruina) icon = "🏚";
  let name: string;
  if (t.tile === Tile.Open) name = t.ruina && t.mat ? cap(t.mat) : t.mat ? `Suelo de ${t.mat}` : "Suelo";
  else if (t.tile === Tile.Farm) name = t.bancal ? "Bancal" : "Huerto";
  else if (t.tile === Tile.Water) name = "Agua";
  else if (t.tile === Tile.Stair) name = "Escalera";
  else name = cap(t.mat || t.kind);
  return { icon, name };
}

/**
 * Tarjeta de la casilla: qué es, cuánto cuesta excavarla comparada con la piedra común y qué da; si es huerto (o
 * suelo libre donde la falta de agua importa), cuánto rinde y por qué.
 */
export function tileCardHtml(t: TileMsg): string {
  const { icon, name } = tileTitle(t);
  const plant = t.tile === Tile.Soil && t.z === 0 && (t.mat === "árbol" || t.mat === "matorral");
  const kind = plant ? "Planta · " : t.tile === Tile.Open || t.tile === Tile.Farm || t.tile === Tile.Stair || t.tile === Tile.Water || !t.mat ? "" : `${cap(t.kind)} · `;
  // REV6A-11: con obra, el título es la obra y la casilla va de subtítulo.
  let h = t.obra
    ? `<h2>${obraTitulo(t.obra)}</h2><p class="card-meta">${icon} ${esc(name)} · ${esc(kind)}${levelName(t.z)}</p>`
    : `<h2>${icon} ${esc(name)}</h2><p class="card-meta">${esc(kind)}${levelName(t.z)}</p>`;
  if (t.tile === Tile.Water) h += t.water ? waterHtml(t.water) : `<p class="card-text">No se excava. Un huerto a ${t.farm?.radius ?? 3} casillas o menos del agua, en este nivel, rinde entero.</p>`;
  else if (t.desc && t.tile !== Tile.Open && t.tile !== Tile.Farm) h += `<p class="card-text">${esc(t.desc)}</p>`;
  // Fase 8b: lo que dice el resto y de qué ruina es.
  if (t.ruina) h += `${t.tile === Tile.Open && t.desc ? `<p class="card-text">${esc(t.desc)}</p>` : ""}<p class="card-text">🏚 ${esc(t.ruina)}</p>`;
  const rows: string[] = [];
  const row = (k: string, v: string) => rows.push(`<li><span class="fk">${k}</span><span class="fv">${v}</span></li>`);
  if (t.dig)
    row(plant ? "🪓 Talar" : "⛏ Excavar", t.dig.label === "como la piedra común" ? `como la piedra común (${t.dig.pct} %)` : `<b>${esc(t.dig.label)}</b>: ${t.dig.pct} % de lo que tarda la piedra común`);
  if (t.gives.length) row("Da",  t.gives.map(esc).join("<br>"));
  if (t.besideWater && !t.agua?.aviso) row("💧 Agua", "Pegada al agua.");
  if (rows.length) h += `<ul class="family tile-facts">${rows.join("")}</ul>`;
  // Fase 6b, segunda parte: agua detrás, nasa, pozo, acequia, vega y limo.
  if (t.agua) h += aguaTileHtml(t.agua);
  if (t.bancal) h += bancalHtml(t.bancal);
  const f = t.farm;
  if (f && !t.bancal && f.dryPct < 100 && !t.obra) h += farmHtml(f);
  // Fase 6a: la obra sola de la casilla (¿Por qué?, Quitar, No aquí) y la zona "No aquí" (Permitir).
  if (t.objeto && !(t.enfermeria && t.enfermeria.titulo === t.objeto.titulo)) h += `<h4>${esc(t.objeto.titulo)}</h4><p class="card-text">${esc(t.objeto.texto)}</p>`;
  if (t.elab && elabUi) h += elabUi.elabCardHtml(t.elab); // fase 6g: repisa, fosa, tiestos y vasijas, con la reserva
  if (t.obra) h += obraHtml(t.obra);
  else if (t.cuarto) h += cuartoHtml(t.cuarto); // fase 6a-2: el suelo de un cuarto dice qué cuarto es
  if (t.taller) h += tallerHtml(t.taller); // fase 6a, tramo 2: el taller deducido
  if (t.noObras) h += noObrasHtml(t.noObras);
  if (t.construir) h += construirHtml(t);
  if (t.sociedad) h += sociedadTileHtml(t.sociedad); // fase 7, tramo 2
  if (t.plano) h += planoTileHtml(t.plano); // ficha 15
  if (t.dios) h += diosTileHtml(t.dios); // MD1: lo que ofendería a un dios despierto, antes del toque
  if (t.enfermeria) h += enfermeriaTileHtml(t.enfermeria); // enfermería E1
  if (t.cuartoCurar) h += cuartoCurarHtml(t.cuartoCurar); // enfermería E5 (E-V7): el cuarto de curar
  if (t.magia) h += magiaTileHtml(t.magia, t.magia.pos); // MD2: la marca y el lugar de poder
  return h;
}

/** Enfermería E1: el rincón del curandero, una cama de curar o lo pedido (fantasma), con Quitar, No aquí, Así no, Sí y No. */
const ENF_BOTON: Record<string, string> = { mover: "↔ Mover", quitar: "🗑 Quitar", noaqui: "⊘ No aquí", asino: "✋ Así no (pregúntame)", si: "✔ Sí, que lo armen", no: "✖ No" };
export function enfermeriaTileHtml(e: NonNullable<TileMsg["enfermeria"]>): string {
  const btns = e.acciones.filter((a) => ENF_BOTON[a]).map((a) => `<button data-act="enfermeria" data-do="${a}">${ENF_BOTON[a]}</button>`);
  return `<h4>${esc(e.titulo)}</h4><p class="card-text">${esc(e.texto)}</p>${btns.length ? `<div class="card-opts">${btns.join("")}</div>` : ""}`;
}

/**
 * Ficha 15 (systems/plano.ts): la zona del plano de la colonia en la tarjeta (solo con la capa 🗺): qué va ahí, por qué
 * aquí (dos causas), ⊘ Aquí no o Permitir y ↺ Rehacer el plano (con un segundo toque de confirmación).
 */
export function planoTileHtml(p: NonNullable<TileMsg["plano"]>): string {
  const titulo = p.nucleo ? "Núcleo del plano" : p.proxima ? "Lo próximo: dormitorios" : p.zona ? `Zona de ${p.zona.toLowerCase()}` : "Plano";
  let h = `<h4>🗺 ${esc(titulo)}</h4>`;
  h += `<p class="card-text">${esc(p.que)}</p>`;
  if (p.porque.length) h += `<p class="hint">¿Por qué aquí? ${p.porque.map(esc).join(" · ")}.</p>`;
  const btns: string[] = [];
  if (p.veto) btns.push(`<button data-act="plano" data-do="permitir">Permitir</button>`);
  else if (!p.nucleo) btns.push(`<button data-act="plano" data-do="noaqui">⊘ Aquí no</button>`);
  btns.push(`<button data-act="plano" data-do="rehacer">↺ Rehacer el plano</button>`);
  return h + `<div class="card-opts">${btns.join("")}</div>`;
}

/**
 * Menú 🔨 en la tarjeta: la orden pendiente (con Cancelar), si es un muro hecho, un suelo de losas, está pulida o
 * grabada (con su tema), y los botones Demoler, Pulir y Grabar cuando se puede (la obra sola lleva su Demoler en su
 * parte). Lo bloqueado dice por qué; lo vacío o la roca no.
 */
function construirHtml(t: TileMsg): string {
  const c = t.construir!;
  let h = "";
  if (c.columna) h += `<p class="card-text">${esc(COLUMNA.tarjeta(c.columna))}</p>`;
  if (c.muro) h += `<p class="card-text">🧱 Muro de ${esc(c.muro)}, levantado por la colonia. Demolerlo devuelve la mitad.</p>`;
  if (c.losa) h += `<p class="card-text">▦ Suelo de losas de ${esc(c.losa)}: suma a la calidad del cuarto y se puede pulir.</p>`;
  if (c.grabado) h += `<p class="card-text">${esc(c.grabado)}</p>`;
  else if (c.pulida) h += `<p class="card-text">✨ Pulida: suma a la calidad del cuarto.${c.grabar === null ? " Se puede grabar." : ""}</p>`;
  const MARCA: Record<string, string> = {
    demoler: "🗑 Marcada para demoler.",
    pulir: "✨ Marcada para pulir.",
    muro: "🧱 Marcada para levantar un muro.",
    columna: COLUMNA.marcada,
    suelo: "▦ Marcada para enlosar.",
    grabar: "🖋 Marcada para grabar: el tema lo elige quien grabe.",
    excavar: "🗑 Marcada para demoler.",
  };
  if (c.marca) return `${h}<p class="hint">${MARCA[c.marca]} La hará un colono.</p><div class="card-opts"><button data-act="construir" data-do="cancelar">✖ Cancelar la orden</button></div>`;
  const btns: string[] = [];
  if (c.demoler === null && !t.obra) btns.push(`<button data-act="construir" data-do="demoler" class="danger">🗑 Demoler</button>`);
  if (c.pulir === null) btns.push(`<button data-act="construir" data-do="pulir">✨ Pulir</button>`);
  if (c.grabar === null) btns.push(`<button data-act="construir" data-do="grabar">🖋 Grabar</button>`);
  if (c.demoler && c.demoler !== CONSTRUIR.no.nada && c.demoler !== CONSTRUIR.no.roca) h += `<p class="hint">🗑 ${esc(c.demoler)}</p>`;
  else if (c.demolerAviso && btns.length) h += `<p class="hint">${esc(c.demolerAviso)}</p>`;
  if (btns.length) h += `<div class="card-opts">${btns.join("")}</div>`;
  return h;
}

/**
 * Fase 6b ("Agua viva"): la tarjeta de una cuenca en tres líneas (estado y cuándo se seca; quién la usa; peces) y el
 * botón del puesto de pesca (data-act="fish", con data-on="1" para poner y "0" para quitar).
 */
export function waterHtml(w: WaterTileInfo): string {
  const state = w.state === "seca" ? "<b>seca</b>" : w.state === "baja" ? `<b>baja</b> (${w.pct} %)` : `llena${w.pct < 100 ? ` (${w.pct} %)` : ""}`;
  const when = w.endless ? (w.kind === "río" ? " · corre todo el año: no se agota" : " · no se acaba") : w.dryInDays !== null ? ` · se seca en ~${w.dryInDays} ${w.dryInDays === 1 ? "día" : "días"} si no llueve` : "";
  let h = `<p class="card-text${w.state !== "llena" ? " warn" : ""}">${esc(cap(w.kind))} · ${state}${esc(when)}</p>`;
  const uses: string[] = [];
  if (w.drinkers) uses.push(`beben ${w.drinkers}`);
  if (w.farms) uses.push(`riega ${w.farms} ${w.farms === 1 ? "huerto" : "huertos"}`);
  h += `<p class="hint">${uses.length ? cap(uses.join(", ")) : "Nadie bebe ni riega de aquí"}. ${w.state === "seca" ? "Seca, no riega ni se bebe." : "Un huerto a 3 casillas o menos, en este nivel, rinde entero."}</p>`;
  h += `<p class="hint">${w.fish ? `🐟 ${esc(cap(w.fish))}.` : esc(w.noFish)}</p>`;
  // La pesca por su cuenta: el puesto que eligieron (fantasma o no), con su causa, Quitar y No aquí; la orilla cansada.
  const so = w.sola;
  if (so?.cansada) h += `<p class="hint warn">🎣 ${esc(so.cansada)}.</p>`;
  if (so?.suyo) {
    h += `<p class="card-text">🎣 ${esc(so.fantasma ? PESCA.fantasma : PESCA.suyo)} ${esc(so.causa)}.</p>`;
    h += `<div class="card-opts"><button data-act="pesca-sola" data-do="quitar">${PESCA.boton.quitar}</button><button data-act="pesca-sola" data-do="noaqui">${PESCA.boton.noaqui}</button></div>`;
    return h;
  }
  if (w.post) h += `<div class="card-opts"><button data-act="fish" data-on="0">Dejar de pescar aquí</button></div>`;
  else if (w.canFish) h += `<p class="hint">Se pesca cuando falta comida y se deja la mitad. Lo pescado se pudre rápido.</p><div class="card-opts"><button data-act="fish" data-on="1">🎣 Pescar aquí</button></div>`;
  if (so?.vedada) h += `<p class="hint">⊘ ${esc(PESCA.toast.noaqui)}</p><div class="card-opts"><button data-act="pesca-sola" data-do="permitir">${PESCA.boton.permitir}</button></div>`;
  return h;
}

/**
 * Fase 6f ("Huertos vivos"): la tarjeta del bancal en tres líneas (qué es y cuándo madura; cuánto crece y lo que le
 * falta; quién lo cuida o la peste), el "¿Por qué?" plegado, Cultivo ▾ (data-act="bancal" data-crop) y "Dejar vacío"
 * (data-act="bancal" data-fallow).
 */
export function bancalHtml(b: NonNullable<TileMsg["bancal"]>): string {
  let h = `<p class="card-text bancal-l1">${esc(b.line1)}</p>`;
  h += `<p class="card-text bancal-l2" style="color:${lensColor(b.pct)}">${esc(b.line2)}</p>`;
  h += `<p class="hint bancal-l3">${esc(b.line3)}</p>`;
  h += `<details class="why"><summary>¿Por qué?</summary><ul class="bancal-why">${b.why.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></details>`;
  if (b.crops.length > 1) {
    h += `<details class="crops"><summary>Cultivo ▾</summary><div class="card-opts">`;
    for (const c of b.crops) h += `<button data-act="bancal" data-crop="${c.id}"${c.id === b.cropId ? " disabled" : ""}>${esc(c.text)}</button>`;
    h += `</div></details>`;
  }
  h += `<div class="card-opts"><button data-act="bancal" data-fallow="${b.fallow ? 0 : 1}">${b.fallow ? "🌱 Volver a sembrar" : "Dejar vacío"}</button></div>`;
  return h;
}

/** LUGAR-02 y fase 6f: lo que daría un bancal en este suelo libre (bollo de cueva, cuidado por la colonia). */
function farmHtml(f: NonNullable<TileMsg["farm"]>): string {
  const frac = f.dryPct === 25 ? "la cuarta parte" : f.dryPct === 50 ? "la mitad" : `el ${f.dryPct} %`;
  const water = f.dryPct >= 100 ? "" : f.water ? "Hay agua a " + f.radius + " casillas o menos: crece entero." : `Sin agua a ${f.radius} casillas: la roca da ${frac}, y regando a mano, tres cuartos.`;
  let h = `<h4>Si haces un bancal aquí</h4>`;
  h += `<p class="farm-yield${f.perDay < f.full ? " warn" : ""}"><b>${num2(f.perDay)}</b> de comida por casilla y día en esta estación` +
    `${f.perDay < f.full ? ` <small>(una entera da ${num2(f.full)})</small>` : ""}</p>`;
  h += `<p class="hint">Cada boca pide unas 3 casillas, y alguien que siembre, escarde y coseche.</p>`;
  if (water) h += `<p class="hint">${esc(water)}</p>`;
  if (f.seasonNote) h += `<p class="hint">En ${esc(f.season)}, ${esc(f.seasonNote)}.</p>`;
  if (f.yearPct < 100) h += `<p class="hint">En todo el año, ${f.yearPct} % de una entera.</p>`;
  return h;
}

const num2 = (n: number) => n.toFixed(2).replace(".", ",");

/** Plural simple de un nombre de animal ("garrón" → "garrones", "tragaluz" → "tragaluces"). */
export function plural(name: string): string {
  if (name.endsWith("ón")) return `${name.slice(0, -2)}ones`;
  if (name.endsWith("z")) return `${name.slice(0, -1)}ces`;
  if (/[aeiouáéó]$/.test(name)) return `${name}s`;
  return `${name}es`;
}

/** LUGAR-04: el peligro del lugar en el almacén (fieras que rondan ahora y heridos por ellas). */
export function dangerStoreHtml(d: DangerInfo | null | undefined): string {
  if (!d || (d.total === 0 && d.hurt === 0 && d.level < 34)) return "";
  const list = d.beasts.map((b) => `${b.n} ${esc(b.n === 1 ? b.name : plural(b.name))}`).join(", ");
  let h = `<h4>Peligro</h4><ul class="family">`;
  h += `<li><span class="fk">🐾 Fieras</span><span class="fv"><span>${d.total ? `<b>${d.total}</b> rondan ahora: ${list}` : "Ninguna ronda ahora"}</span></span></li>`;
  if (d.hurt) h += `<li><span class="fk">🩹 Heridos</span><span class="fv">${d.hurt} por fieras, todavía sanando</span></li>`;
  h += `</ul><p class="hint">Atacan lejos de la luz de una 🔥 hoguera. Toca una fiera para cazarla.</p>`;
  return h;
}

/** MAPA-05: la primera caverna abierta (una carta de la pantalla, una vez por partida). */
export function cavernCardHtml(z: number): string {
  return (
    `<h2>🕳 Una caverna</h2><p class="card-meta">${levelName(z)}</p>` +
    `<p class="card-text">Se abrió una caverna. Hay setas de caverna para comer y charcas que riegan huertos. ` +
    `Rondan trotahongos, mansos, y tragaluces, que atacan en lo oscuro: una 🔥 hoguera en la entrada los aleja.</p>` +
    `<div class="card-opts"><button data-act="go">Ir a verla</button><button data-act="ok">Entendido</button></div>`
  );
}
