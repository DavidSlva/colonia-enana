/**
 * Interfaz de la Era de la Piedra Viva (fase 3): tarjeta de animal (caza con un toque y política por especie),
 * tarjeta de hoguera y hoja de almacén (con los paneles); la deducción de hechos y lo que usa el primer cuadro, en
 * stone-hud.ts. Solo dibuja y deduce; main.ts decide qué mandar al worker.
 * Decisión del 2026-12-18 en docs/decisiones.md ("Interfaz de la fase 3: caza, fuego y almacén").
 */
import {
  type StoneInfo, FA_DANGEROUS, FA_HUNTED, FA_YOUNG, FA_STALK, FA_FLEE, FA_MARKED, FA_DEFENSE, FA_LEAVING,
} from "../core/protocol";
import { BRASA, diasEnPalabras } from "../content/vista";
import { SPECIES } from "../core/systems/fauna";
import { esc } from "./colony-ui";
import { FARM_COST, HEARTH_COST, TOOL_STONE } from "../core/systems/tuning";
import type { AnimalAt } from "./stone-hud";
// Lo que usa el primer cuadro vive en stone-hud.ts (bundle principal); aquí solo las tarjetas, que van con los paneles.
export * from "./stone-hud";

/** Nombre con mayúscula. */
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

const POLICY_LABEL = ["Nunca", "Si falta comida", "Siempre"];

function stateLabel(flags: number): string {
  if (flags & FA_LEAVING) return "se está yendo";
  if (flags & FA_STALK) return "acecha a alguien";
  if (flags & FA_FLEE) return "huye";
  return flags & FA_DANGEROUS ? "ronda" : "pasta tranquila";
}

/**
 * Tarjeta de animal (F3-CAZA-02): especie, mansa o fiera, qué hace, "Cazar" / "No cazar" y la política de su
 * especie. `a` null = el animal ya no está a la vista (murió, se fue o cambió de nivel).
 */
export function renderAnimalCard(
  el: HTMLElement,
  a: AnimalAt | null,
  species: number,
  policy: number,
  on: { hunt(on: boolean): void; policy(level: number): void },
): void {
  const def = SPECIES[species];
  if (!def) {
    el.innerHTML = `<p class="empty">Animal desconocido.</p>`;
    return;
  }
  const fierce = def.dangerous;
  const tag = fierce ? `<span class="beast-tag fierce">⚠ Fiera</span>` : `<span class="beast-tag tame">● Mansa</span>`;
  let status: string;
  let huntBtn: string;
  if (!a) {
    status = `<p class="card-meta">Ya no está a la vista.</p>`;
    huntBtn = "";
  } else {
    const young = a.flags & FA_YOUNG ? " · cría" : "";
    status = `<p class="card-meta">${tag} · ${stateLabel(a.flags)}${young}</p>`;
    const marked = (a.flags & (FA_MARKED | FA_DEFENSE)) !== 0;
    const byPolicy = !marked && (a.flags & FA_HUNTED) !== 0;
    huntBtn =
      (a.flags & FA_DEFENSE ? `<p class="beast-note">Atacó a alguien: la colonia la caza para defenderse.</p>` : "") +
      (byPolicy ? `<p class="beast-note">🎯 Se caza por la regla de su especie.</p>` : "") +
      (marked
        ? `<button class="beast-hunt on" data-act="hunt" data-on="0" aria-pressed="true">🎯 Marcado para cazar · Quitar</button>`
        : `<button class="beast-hunt" data-act="hunt" data-on="1" aria-pressed="false">🎯 Cazar ${def.name === "tragaluz" || def.name.endsWith("a") ? "esta" : "este"} ${def.name}</button>`);
  }
  const risk = fierce
    ? `Se defiende: quien la caza puede salir herido. Le teme al fuego.`
    : `Da ${def.meat} de comida${def.hide ? `, ${def.hide} de cuero` : ""}${def.bone ? ` y ${def.bone} de hueso` : ""}.`;
  el.innerHTML =
    `<h2>${esc(cap(def.name))}</h2>` +
    status +
    `<p class="card-text">${esc(def.desc)}</p>` +
    `<p class="beast-risk">${fierce ? "⚠ " : "🍖 "}${esc(risk)}</p>` +
    huntBtn +
    `<h4>Todos los ${esc(def.plural)}</h4>` +
    `<div class="seg" role="radiogroup" aria-label="Cazar ${esc(def.plural)}">` +
    POLICY_LABEL.map((l, i) => `<button role="radio" data-act="policy" data-level="${i}" aria-checked="${policy === i}" class="${policy === i ? "active" : ""}">${l}</button>`).join("") +
    `</div>` +
    `<p class="hint">Cazan quienes tienen Combate en 📋 Trabajo.</p>`;
  el.querySelector<HTMLButtonElement>('[data-act="hunt"]')?.addEventListener("click", (e) => on.hunt((e.currentTarget as HTMLElement).dataset.on === "1"));
  el.querySelectorAll<HTMLButtonElement>('[data-act="policy"]').forEach((b) => b.addEventListener("click", () => on.policy(Number(b.dataset.level))));
}

/** Brasa dormida en la tarjeta de la hoguera (fase 6e): la decisión luz o leña, para esta hoguera o para todas. */
export interface HearthNight {
  /** ¿Alguien sabe "Brasa dormida"? Sin ella no hay decisión (y la tarjeta lo dice). */
  sabe: boolean;
  dozing: boolean;
  vela: boolean;
  /** `luz`: alumbra entera toda la noche; `todas`: para todas las hogueras. */
  onSet: (luz: boolean, todas: boolean) => void;
}

/** Sección "De noche" de la tarjeta de la hoguera (HTML). */
export function hearthNightHtml(n: HearthNight): string {
  if (!n.sabe) return "";
  return (
    `<h4>🌙 ${BRASA.titulo}</h4>` +
    `<p class="card-text">${n.vela ? BRASA.vela : BRASA.duerme}${n.dozing ? ` <b>${BRASA.ahora}</b>` : ""}</p>` +
    `<div class="seg" role="radiogroup" aria-label="De noche">` +
    `<button role="radio" data-brasa="0" aria-checked="${!n.vela}" class="${!n.vela ? "active" : ""}">${BRASA.dormir}</button>` +
    `<button role="radio" data-brasa="1" aria-checked="${n.vela}" class="${n.vela ? "active" : ""}">${BRASA.velar}</button>` +
    `</div>` +
    `<div class="card-opts"><button data-brasa-todas="0">${BRASA.todasDormir}</button><button data-brasa-todas="1">${BRASA.todasVelar}</button></div>`
  );
}

/** Tarjeta de hoguera: qué hace, si está encendida, de noche (brasa dormida, fase 6e) y botón para quitarla. */
export function renderHearthCard(el: HTMLElement, lit: boolean, fuel: number | null, onRemove: () => void, night?: HearthNight): void {
  el.innerHTML =
    `<h2>🔥 Hoguera</h2>` +
    `<p class="card-meta">${lit ? (night?.dozing ? "Encendida: duerme con la brasa tapada" : "Encendida") : "Apagada: falta combustible"}</p>` +
    `<p class="card-text">${
      lit
        ? "Da luz (las fieras no entran a 5 casillas), calor en invierno, y junto a ella se cocina y se tallan herramientas de piedra."
        : "Sin fuego no hay luz, ni calor, ni cocina. Vuelve a prender sola cuando haya combustible: con un huerto 🌱, alguien junta tallos secos; excavar tierra u hongos también da."
    }</p>` +
    (fuel !== null ? `<p class="beast-risk">🪵 Combustible en el almacén: <b>${fuel}</b> · cada hoguera gasta 2 por día${night?.sabe ? " (menos si duerme de noche)" : ""}. Con poco, alguien junta tallos secos de los huertos.</p>` : "") +
    (night ? hearthNightHtml(night) : "") +
    `<div class="card-opts"><button data-act="remove" class="danger">🗑 Demoler hoguera</button></div>`;
  el.querySelector('[data-act="remove"]')!.addEventListener("click", onRemove);
  if (night) {
    el.querySelectorAll<HTMLButtonElement>("[data-brasa]").forEach((b) => b.addEventListener("click", () => night.onSet(b.dataset.brasa === "1", false)));
    el.querySelectorAll<HTMLButtonElement>("[data-brasa-todas]").forEach((b) => b.addEventListener("click", () => night.onSet(b.dataset.brasaTodas === "1", true)));
  }
}

export interface StoreInput {
  food: number;
  stone: number;
  ore: number;
  alive: number;
  stone2: StoneInfo | null | undefined;
  /**
   * Fase 6e, Muescas de cuenta: para cuántos días alcanza la comida (comida ÷ lo que se come de más por día; Infinity si
   * los huertos dan más de lo que se come) y si la colonia cuenta (número exacto) o no (palabras).
   */
  foodDays?: { days: number; cuenta: boolean } | null;
}

/** Para cuántos días alcanza la comida, en número (sabiendo contar) o en palabras (fase 6e). */
export function foodDaysText(days: number, cuenta: boolean): string {
  if (!Number.isFinite(days)) return "Los huertos dan más de lo que se come";
  if (!cuenta) return `Alcanza ${diasEnPalabras(days)}`;
  const d = Math.floor(days);
  return `Alcanza para ${d} ${d === 1 ? "día" : "días"} (cuenta de la tabla de muescas)`;
}

/**
 * Hoja de almacén (F3-FUEGO-02): todo lo guardado, con una línea de para qué sirve. La barra principal no crece;
 * la caza por especie también se ajusta aquí (sin tener que encontrar al animal).
 */
export function renderStore(el: HTMLElement, p: StoreInput, onPolicy: (species: number, level: number) => void): void {
  const st = p.stone2;
  const row = (icon: string, label: string, value: string, note: string) =>
    `<li><span class="si">${icon}</span><span class="sl"><b>${label}</b><small>${note}</small></span><b class="sv">${value}</b></li>`;
  let html =
    `<ul class="store">` +
    row("🍄", "Comida", String(Math.floor(p.food)), (p.foodDays ? `${esc(foodDaysText(p.foodDays.days, p.foodDays.cuenta))} · ` : "") + (st && st.cooked > 0 ? `${st.cooked} raciones cocinadas al fuego (se comen primero)` : "Huertos, recolección y caza")) +
    row("🪨", "Piedra", String(Math.floor(p.stone)), `Huertos (${FARM_COST} por casilla), hogueras (${HEARTH_COST}) y herramientas (${TOOL_STONE})`) +
    row("✨", "Mineral", String(Math.floor(p.ore)), "Se guarda para lo que viene");
  if (st) {
    const lit = st.hearths ? `${st.hearthsLit} de ${st.hearths} hogueras encendidas · ` : "";
    html +=
      row("🪵", "Combustible", String(st.fuel), `${lit}tallos secos de los huertos, tierra y hongos`) +
      row("🟫", "Cuero", String(st.hide), `Cada cuero abriga a un enano en invierno${p.alive ? ` (${Math.min(st.hide, p.alive)} de ${p.alive})` : ""}`) +
      row("🦴", "Hueso", String(st.bone), "Con 1 de piedra hace una herramienta") +
      row("🪓", "Herramientas", `${st.tools}+${st.toolsInUse}`, `${st.tools} guardadas, ${st.toolsInUse} en uso: excavar y cazar rinde más`);
  }
  html += `</ul>`;
  if (st) {
    const seen = SPECIES.map((d, i) => ({ d, i })).filter(({ i }) => (st.animals[i] ?? 0) > 0 || (st.policy[i] ?? 0) > 0);
    html += `<h4>Caza</h4>`;
    if (!seen.length) html += `<p class="hint">No hay animales en la montaña ahora.</p>`;
    for (const { d, i } of seen) {
      const pol = st.policy[i] ?? 0;
      html +=
        `<div class="store-hunt"><span>${d.dangerous ? "⚠ " : ""}${esc(cap(d.plural))} <small>(${st.animals[i] ?? 0})</small></span>` +
        `<div class="seg" role="radiogroup" aria-label="Cazar ${esc(d.plural)}">` +
        POLICY_LABEL.map((l, k) => `<button role="radio" data-sp="${i}" data-level="${k}" aria-checked="${pol === k}" class="${pol === k ? "active" : ""}">${k === 1 ? "Si falta" : l}</button>`).join("") +
        `</div></div>`;
    }
    html += `<p class="hint">Toca un animal en el mapa para cazar solo ese.</p>`;
  }
  el.innerHTML = html;
  el.querySelectorAll<HTMLButtonElement>("[data-sp]").forEach((b) => b.addEventListener("click", () => onPolicy(Number(b.dataset.sp), Number(b.dataset.level))));
}

// ------------------------------------------------------------------ sonido y efectos

