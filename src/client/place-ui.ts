/**
 * Fase 4, "el lugar importa" y "mapa local" en la pantalla: la tarjeta de una casilla (MAPA-02, LUGAR-02), el
 * peligro del almacén (LUGAR-04) y la carta de la primera caverna (MAPA-05). Sin estado: HTML a partir de los datos
 * que manda el worker (TileMsg, SlowInfo.danger).
 */
import { Tile } from "../core/map";
import type { TileMsg, DangerInfo, WaterTileInfo } from "../core/protocol";
import { esc } from "./colony-ui";
import { obraHtml, noObrasHtml, obraTitulo, cuartoHtml } from "./obras-ui";
import { aguaTileHtml } from "./agua-ui";

const cap = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ","));

/** Nivel en palabras: "superficie" o "nivel −3". */
export function levelName(z: number): string {
  return z === 0 ? "superficie" : `nivel −${z}`;
}

/** Ícono y nombre de la casilla: el material si lo tiene ("Granito"), si no el tipo ("Agua"). */
export function tileTitle(t: TileMsg): { icon: string; name: string } {
  const plant = t.tile === Tile.Soil && t.z === 0 && (t.mat === "árbol" || t.mat === "matorral");
  const icon =
    t.tile === Tile.Rock ? "🪨"
    : t.tile === Tile.Ore ? (t.desc.includes("arde") ? "⚫" : "✨")
    : t.tile === Tile.Soil ? (plant ? (t.mat === "árbol" ? "🌳" : "🌿") : "🟫")
    : t.tile === Tile.Fungus ? "🍄"
    : t.tile === Tile.Water ? "💧"
    : t.tile === Tile.Farm ? "🌱"
    : t.tile === Tile.Stair ? "🪜"
    : t.tile === Tile.Hearth ? "🔥"
    : "👣";
  let name: string;
  if (t.tile === Tile.Open) name = t.mat ? `Suelo de ${t.mat}` : "Suelo";
  else if (t.tile === Tile.Farm) name = "Huerto";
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
  const rows: string[] = [];
  const row = (k: string, v: string) => rows.push(`<li><span class="fk">${k}</span><span class="fv">${v}</span></li>`);
  if (t.dig)
    row(plant ? "🪓 Talar" : "⛏ Excavar", t.dig.label === "como la piedra común" ? `como la piedra común (${t.dig.pct} %)` : `<b>${esc(t.dig.label)}</b>: ${t.dig.pct} % de lo que tarda la piedra común`);
  if (t.gives.length) row("Da",  t.gives.map(esc).join("<br>"));
  if (t.besideWater && !t.agua?.aviso) row("💧 Agua", "Pegada al agua.");
  if (rows.length) h += `<ul class="family tile-facts">${rows.join("")}</ul>`;
  // Fase 6b, segunda parte: agua detrás, nasa, pozo, acequia, vega y limo.
  if (t.agua) h += aguaTileHtml(t.agua);
  const f = t.farm;
  if (f && (f.planted || f.dryPct < 100) && !t.obra) h += farmHtml(f);
  // Fase 6a: la obra sola de la casilla (¿Por qué?, Quitar, No aquí) y la zona "No aquí" (Permitir).
  if (t.objeto) h += `<h4>${esc(t.objeto.titulo)}</h4><p class="card-text">${esc(t.objeto.texto)}</p>`;
  if (t.obra) h += obraHtml(t.obra);
  else if (t.cuarto) h += cuartoHtml(t.cuarto); // fase 6a-2: el suelo de un cuarto dice qué cuarto es
  if (t.noObras) h += noObrasHtml(t.noObras);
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
  if (w.post) h += `<div class="card-opts"><button data-act="fish" data-on="0">Dejar de pescar aquí</button></div>`;
  else if (w.canFish) h += `<p class="hint">Se pesca cuando falta comida y se deja la mitad. Lo pescado se pudre rápido.</p><div class="card-opts"><button data-act="fish" data-on="1">🎣 Pescar aquí</button></div>`;
  return h;
}

/** LUGAR-02: rendimiento de un huerto (o de uno que se plantara en este suelo), con la causa en palabras. */
function farmHtml(f: NonNullable<TileMsg["farm"]>): string {
  const frac = f.dryPct === 25 ? "la cuarta parte" : f.dryPct === 50 ? "la mitad" : `el ${f.dryPct} %`;
  const water = f.dryPct >= 100 ? "" : f.water ? "Hay agua a " + f.radius + " casillas o menos: rinde entero." : `Da ${frac}: no hay agua a ${f.radius} casillas.`;
  let h = `<h4>${f.planted ? "Este huerto" : "Si plantas un huerto aquí"}</h4>`;
  h += `<p class="farm-yield${!f.water && f.dryPct < 100 ? " warn" : ""}"><b>${num(f.perDay)}</b> de comida por día ${f.planted ? "ahora" : "en esta estación"}` +
    `${f.perDay < f.full ? ` <small>(uno entero da ${num(f.full)})</small>` : ""}</p>`;
  if (water) h += `<p class="hint">${esc(water)}${!f.water ? " Junto a una charca o al agua de lo hondo rinde entero." : ""}</p>`;
  if (f.seasonNote) h += `<p class="hint">En ${esc(f.season)}, ${esc(f.seasonNote)}.</p>`;
  if (f.yearPct < 100) h += `<p class="hint">En todo el año, ${f.yearPct} % de uno entero.</p>`;
  return h;
}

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
