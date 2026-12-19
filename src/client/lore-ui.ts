/**
 * Interfaz de la fase 3 "tradición, espíritus y vida": relatos y familia en la ficha, Menú → Tradición,
 * Menú → Espíritus, la línea del espíritu en las cartas y las filas de invierno y crecimiento del almacén.
 * Solo arma HTML; los datos llegan del worker (protocol.ts) y main.ts decide qué hacer al tocar.
 * Decisión del 2026-12-18 en docs/decisiones.md ("Interfaz de la fase 3: vida, tradición y espíritus").
 */
import { personaSociedadHtml } from "./sociedad-ui";
import type { PersonCard, KinRef } from "../core/people/api";
import type { PersonMsg, TraditionMsg, PantheonMsg, GrowthInfo } from "../core/protocol";
import type { StoryView, SpiritView } from "../core/lore";
import type { WinterOutlook } from "../core/systems/seasons";
import { esc } from "./colony-ui";
import { dateOf } from "../core/calendar";
import { heladaTexto, inviernoEnPalabras } from "../content/vista";

/** Tono del relato: ícono + palabra (se distingue sin color). */
const TONO: Record<string, { icon: string; label: string }> = {
  orgullo: { icon: "⭐", label: "orgullo" },
  miedo: { icon: "🌑", label: "miedo" },
  pena: { icon: "💧", label: "pena" },
  asombro: { icon: "✨", label: "asombro" },
};
const tono = (t: string) => TONO[t] ?? { icon: "📜", label: t };

/** Etapa de deformación: forma + palabra (Fiel ●, Exagerado ◐, Confuso ◌, Mito ✶). */
const ETAPA_MARK: Record<string, string> = { Fiel: "●", Exagerado: "◐", Confuso: "◌", Mito: "✶" };
const etapaChip = (e: string) => `<span class="etapa e-${esc(e.toLowerCase())}">${ETAPA_MARK[e] ?? "·"} ${esc(e)}</span>`;

/** Edad y etapa para la cabecera de la ficha: "12 años · Adulta". */
export function ageLine(c: PersonCard): string {
  const parts: string[] = [];
  if (c.age || c.stage) parts.push(`${c.age} ${c.age === 1 ? "año" : "años"}`);
  if (c.stage) parts.push(c.stage.label);
  return parts.join(" · ");
}

/** Enlace a un pariente: abre su ficha si tiene colono; un difunto ya enterrado abre su lápida (REV3-03). */
function kinLink(k: KinRef, agents: Record<number, number> | undefined): string {
  const label = `${esc(k.name)}${k.dead ? " †" : ""}`;
  const a = agents?.[k.id];
  if (a !== undefined) return `<button class="link kin" data-agent="${a}">${label}</button>`;
  if (k.dead) return `<button class="link kin" data-grave="${k.id}">${label}</button>`;
  return `<span class="kin plain">${label}</span>`;
}

/** Pestaña "Familia": etapa, embarazo, padres, pareja, hijos, generación, herencia y el resto de las relaciones. */
export function familyHtml(c: PersonCard, m: PersonMsg, signed: (v: number) => string): string {
  let h = "";
  if (c.stage) h += `<p class="stage-text"><b>${esc(c.stage.label)}.</b> ${esc(c.stage.text)}</p>`;
  if (c.pregnancy) h += `<div class="preg">🤰 ${esc(c.pregnancy.text)}</div>`;
  const l = c.lineage;
  const rows: string[] = [];
  const row = (k: string, v: string) => rows.push(`<li><span class="fk">${k}</span><span class="fv">${v}</span></li>`);
  if (l) {
    const parents = [l.mother, l.father].filter((x): x is KinRef => !!x);
    row(
      "Padres",
      parents.length
        ? parents.map((p) => kinLink(p, m.kin)).join(" ")
        : m.origin
          ? `<span class="kin plain">${c.sex === "mujer" ? "Llegada" : "Llegado"} de afuera</span>`
          : `<span class="kin plain">${c.sex === "mujer" ? "Fundadora" : "Fundador"} del clan</span>`,
    );
  }
  // MUNDO-03: el migrante dice de qué clan del mundo llegó (con su cultura); el enlace resalta el clan en el mapa.
  if (m.origin) row("Origen", `<span class="kin plain">Llegó del clan ${esc(m.origin.name)}</span><button class="link" data-world-clan="${m.origin.clan}">🗺 Ver</button>`);
  const partners = c.relations.filter((r) => r.kind.startsWith("Pareja"));
  if (partners.length)
    row(
      "Pareja",
      partners
        .map((r) => kinLink({ id: r.id, name: r.name, dead: r.kind.includes("difunt") }, m.kin))
        .join(" "),
    );
  if (l) {
    if (l.children.length || c.stage?.id !== "niño")
      row("Hijos", l.children.length ? l.children.map((k) => kinLink(k, m.kin)).join(" ") : `<span class="kin plain">—</span>`);
    row("Generación", l.generation === 0 ? "Fundadores (0)" : `${l.generation}.ª del clan`);
  }
  if (rows.length) h += `<ul class="family">${rows.join("")}</ul>`;
  h += personaSociedadHtml(m.sociedad); // fase 7, tramo 1
  if (c.inherited?.length) h += `<p class="inherited"><b>Heredó:</b> ${c.inherited.map(esc).join(" · ")}</p>`;
  const others = c.relations.filter((r) => !r.kind.startsWith("Pareja"));
  h += `<h4>Relaciones</h4>`;
  h += others.length
    ? `<ul class="rels">${others
        .map(
          (r) =>
            `<li><button class="link" data-person="${r.id}">${esc(r.name)}</button><small>${esc(r.kind)}</small><b class="${r.opinion >= 0 ? "pos" : "neg"}">${signed(r.opinion)}</b></li>`,
        )
        .join("")}</ul>`
    : `<p class="empty">Todavía no tiene relaciones importantes.</p>`;
  return h;
}

/** Un relato plegable: título con tono y etapa; el texto al tocar. */
function storyItem(s: StoryView, extra = ""): string {
  const t = tono(s.tono);
  return (
    `<details class="story${s.enPeligro ? " danger" : ""}" data-sid="${s.id}"><summary><span class="st-icon" aria-hidden="true">${t.icon}</span>` +
    `<span class="st-title">${esc(s.titulo)}</span>${etapaChip(s.etapa)}</summary>` +
    `<div class="st-body"><p class="st-text">${esc(s.texto)}</p>` +
    `<p class="st-meta">Tono: ${esc(t.label)} · fidelidad ${s.fidelidad} %${s.espiritu ? ` · lo atribuyen a ${esc(s.espiritu)}` : ""}</p>${extra}</div></details>`
  );
}

/** Pestaña "Relatos": su creencia y los relatos que sabe (su versión). */
export function storiesHtml(m: PersonMsg): string {
  let h = "";
  if (m.belief) h += `<div class="belief">🗿 <b>${esc(m.belief.etiqueta)}</b> <small>devoción ${m.belief.devocion}</small></div>`;
  const list = m.stories ?? [];
  if (!list.length) return h + `<p class="empty">No sabe relatos todavía.</p>`;
  h += `<p class="hint">${list.length} ${list.length === 1 ? "relato" : "relatos"} · toca uno para oír su versión.</p>`;
  return h + `<div class="stories">${list.map((s) => storyItem(s)).join("")}</div>`;
}

/** Menú → Tradición: relatos vivos (los más sabidos primero), en peligro y perdidos. */
export function renderTradition(el: HTMLElement, t: TraditionMsg): void {
  const danger = t.relatos.filter((s) => s.enPeligro).length;
  let h = `<p class="hint">Los relatos pasan de boca en boca: los mayores se los cuentan a los jóvenes y cada versión cambia un poco.</p>`;
  if (!t.relatos.length) h += `<p class="empty">Nadie recuerda relatos todavía.</p>`;
  else {
    h += `<p class="trad-sum">📜 ${t.relatos.length} vivos${danger ? ` · <b class="warn">⚠ ${danger} en peligro</b>` : ""}</p>`;
    h += `<div class="stories">`;
    for (const s of t.relatos) {
      const meta =
        (s.enPeligro ? `<p class="st-know warn">⚠ En peligro: si nadie más lo aprende, se pierde.</p>` : "") +
        (s.ensena ? `<p class="st-teach">Enseña: ${esc(s.ensena)}</p>` : "");
      h += storyItem(s, meta).replace(
        "</summary>",
        `<small class="st-sub">👥 ${s.saben === 1 ? "lo sabe 1" : `lo saben ${s.saben}`} · año ${dateOf(s.tick).year}${s.enPeligro ? ` · <b class="warn">⚠ en peligro</b>` : ""}</small></summary>`,
      );
    }
    h += `</div>`;
  }
  h += `<h4>Relatos perdidos: ${t.perdidos}</h4>`;
  h += t.ultimosPerdidos.length
    ? `<ul class="lost">${t.ultimosPerdidos.slice().reverse().map((x) => `<li>«${esc(x)}»</li>`).join("")}</ul>`
    : `<p class="empty">Ninguno, por ahora.</p>`;
  el.innerHTML = h;
}

/** Estado de un espíritu: forma + palabra (se lee en gris). */
const ESTADO_MARK: Record<string, string> = { Enojado: "▼▼", Molesto: "▼", Indiferente: "●", Conforme: "▲", Complacido: "▲▲" };
const favorColor = (f: number) => (f <= -40 ? "#ff6f4f" : f < -10 ? "#ffb347" : f >= 40 ? "#8fdc78" : f > 10 ? "#b8e08a" : "#cdbb9c");

function spiritCard(sp: SpiritView): string {
  const pos = Math.round((sp.favor + 100) / 2);
  return (
    `<article class="spirit">` +
    `<header><b>${esc(sp.nombre)}</b><small>${esc(sp.epiteto)}</small></header>` +
    `<p class="sp-forma">${esc(sp.forma)}</p>` +
    `<div class="chips">${sp.esferas.map((e) => `<span class="chip">${esc(e)}</span>`).join("")}</div>` +
    `<div class="favor" role="img" aria-label="Favor ${sp.favor}: ${esc(sp.estado)}">` +
    `<span class="favor-bar"><i style="left:${pos}%;background:${favorColor(sp.favor)}"></i></span>` +
    `<span class="favor-label" style="color:${favorColor(sp.favor)}">${ESTADO_MARK[sp.estado] ?? "●"} ${esc(sp.estado)}</span></div>` +
    `<p class="sp-line">👥 ${sp.creyentes} ${sp.creyentes === 1 ? "lo venera" : "lo veneran"} · ${esc(sp.temperamento)}</p>` +
    (sp.ultimaSenal ? `<p class="sp-line">Última señal: «${esc(sp.ultimaSenal)}»</p>` : "") +
    `<details class="sp-myth" data-sid="sp${sp.id}"><summary>Mito y carácter</summary><p>${esc(sp.mito)}</p><p class="hint">${esc(sp.temperamentoDesc)}</p></details>` +
    `</article>`
  );
}

/** Menú → Espíritus: creyentes y escépticos, y una tarjeta por espíritu. */
export function renderPantheon(el: HTMLElement, p: PantheonMsg): void {
  if (!p.espiritus.length) {
    el.innerHTML = `<p class="empty">La colonia todavía no habla de espíritus.</p>`;
    return;
  }
  el.innerHTML =
    `<p class="trad-sum">🗿 ${p.creyentes} ${p.creyentes === 1 ? "creyente" : "creyentes"} · ${p.escepticos} ${p.escepticos === 1 ? "escéptico" : "escépticos"}</p>` +
    `<p class="hint">Es lo que creen tus enanos: el favor sube y baja con señales y ofrendas, y solo cambia el ánimo de los devotos.</p>` +
    p.espiritus.map(spiritCard).join("");
}

/** Línea de la carta de evento: el espíritu al que los devotos atribuyen el hecho (F3-TRAD-04). */
export function spiritLine(spirit: string | undefined, believers: number | undefined): string {
  if (!spirit) return "";
  return `<p class="card-spirit">🗿 ${believers ? `Los devotos lo leen como una señal de <b>${esc(spirit)}</b>.` : `Sería una señal de <b>${esc(spirit)}</b>, pero hoy nadie en la colonia cree en los espíritus.`}</p>`;
}

/**
 * Texto corto del invierno para el HUD: "❄ 8/15" (días de invierno cubiertos), o "" si no hace falta. `coldWinter`
 * false (el invierno no hiela en este lugar): sin aviso de invierno (REV6C-09); la falta de comida la avisa Pendientes.
 */
export function winterChip(w: WinterOutlook | null | undefined, season: number, cuenta = true, coldWinter = true): { text: string; warn: boolean; label: string } | null {
  if (!w || w.mouths <= 0 || !coldWinter) return null;
  // Solo cuando importa (poca información a la vez): desde el verano, si la comida no alcanza para el invierno.
  // Si alcanza, la cuenta queda en el almacén.
  if (season === 0 || w.enough) return null;
  const cover = Math.floor(Math.min(w.coverDays, w.winterDays));
  // Fase 6e: sin "Muescas de cuenta" el aviso sale igual (cimiento 16), pero sin el número de días.
  if (!cuenta) return { text: "❄ falta", warn: true, label: `Invierno: la comida cubrirá ${inviernoEnPalabras(cover, w.winterDays)}` };
  const label = `Invierno: la comida alcanza para ${cover} de ${w.winterDays} días`;
  return { text: `❄${cover}/${w.winterDays}`, warn: !w.enough, label };
}

/** Filas del almacén: la cuenta del invierno y el crecimiento de la colonia. */
export function lifeStoreHtml(
  w: WinterOutlook | null | undefined, g: GrowthInfo | null | undefined, season: number, coldWinter = true, cuenta = true,
  /** Fase 6e, Cuenta de las lunas: días hasta la primera helada (undefined = nadie cuenta las lunas). */
  helada?: number | null,
): string {
  let h = helada !== undefined ? `<p class="hint helada">${esc(heladaTexto(helada))}</p>` : "";
  // REV6C-09: donde el invierno no hiela no hay cuenta del invierno ("en este lugar no hiela" y "⚠ No alcanza: …
  // días de invierno" se contradecían). Que la comida no alcance lo avisa Pendientes, como en cualquier estación.
  if (!coldWinter) w = null;
  if (w && w.mouths > 0 && !cuenta) {
    const cover = Math.floor(Math.min(w.coverDays, w.winterDays));
    h += `<h4>Invierno</h4><div class="winter${w.enough ? "" : " warn"}">`;
    {
      // Fase 6e: sin "Muescas de cuenta", la colonia no cuenta los días: el veredicto sale igual, en palabras.
      h += `<p><b>${w.enough ? "✔ Alcanza" : "⚠ No alcanza"}:</b> la comida cubrirá ${inviernoEnPalabras(cover, w.winterDays)}.</p>`;
      h += `<p class="hint">${season === 3 ? "Es invierno." : w.daysToWinter <= 7 ? "El invierno está cerca." : "El invierno llegará."} Sin las muescas de cuenta nadie sabe decir cuántos días.</p>`;
      if (!w.enough) h += `<p class="hint">${coldWinter ? "Huertos 🌱 bajo tierra (no se hielan)" : "Más huertos 🌱"}, caza y cocina en una hoguera 🔥.</p>`;
      h += `</div>`;
    }
  }
  if (w && w.mouths > 0 && cuenta) {
    const cover = Math.floor(Math.min(w.coverDays, w.winterDays));
    const when = season === 3 ? `Quedan ${w.winterDays} días de invierno.` : `Faltan ${w.daysToWinter} días para el invierno.`;
    h += `<h4>Invierno</h4><div class="winter${w.enough ? "" : " warn"}">`;
    h += `<p><b>${w.enough ? "✔ Alcanza" : "⚠ No alcanza"}:</b> la comida cubrirá ${cover} de ${w.winterDays} días de invierno.</p>`;
    h += `<p class="hint">${when} Al llegar habrá unos ${Math.round(w.atWinter)} de comida y hacen falta ${Math.round(w.need)} para ${w.mouths} ${w.mouths === 1 ? "enano" : "enanos"}.`;
    // MAPA-04: donde el invierno no hiela (selva, desierto cálido) no se habla de helada.
    if (w.farmsNow > 0) h += ` Los huertos dan ${fmt(w.farmsNow)} por día${coldWinter && w.farmsWinter !== w.farmsNow ? ` (${fmt(w.farmsWinter)} con la helada)` : ""}.`;
    h += `</p>`;
    if (!w.enough) h += `<p class="hint">${coldWinter ? "Huertos 🌱 bajo tierra (no se hielan)" : "Más huertos 🌱"}, caza y cocina en una hoguera 🔥.</p>`;
    h += `</div>`;
  }
  if (g) {
    h += `<h4>Familias</h4><div class="growth${g.reason ? " warn" : ""}">`;
    // REV6C-11: "Lugar para" cuenta camas (jergones, corro y nichos); el espacio cavado frena o no los embarazos (abajo).
    h += g.camas !== undefined ? `<p>Lugar para dormir: <b>${g.camas}</b> (vivos ${g.alive})</p>` : `<p>Vivos: <b>${g.alive}</b></p>`;
    if (g.reason) h += `<p class="growth-why">⚠ Crecimiento frenado: ${esc(g.reason)}</p>`;
    else if (g.space < 100) h += `<p class="hint">Queda poco lugar: los embarazos se vuelven raros. Excavar salas bajo tierra da más (1 por cada 8 casillas).</p>`;
    else h += `<p class="hint">Hay lugar y comida para que las parejas tengan hijos.</p>`;
    h += `</div>`;
  }
  return h;
}
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
