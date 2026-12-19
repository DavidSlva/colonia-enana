/**
 * Interfaz de la Era de la Piedra Viva (fase 3): tarjeta de animal (caza con un toque y política por especie),
 * tarjeta de hoguera, hoja de almacén y deducción de hechos para sonido y efectos (caza, heridas, fuego).
 * Solo dibuja y deduce; main.ts decide qué mandar al worker.
 * Decisión del 2026-12-18 en docs/decisiones.md ("Interfaz de la fase 3: caza, fuego y almacén").
 */
import {
  type Snapshot, type StoneInfo, FAUNA_STRIDE, F_ID, F_SPECIES, F_X, F_Y, F_FLAGS,
  FA_DANGEROUS, FA_HUNTED, FA_YOUNG, FA_STALK, FA_FLEE, FA_MARKED, FA_DEFENSE, FA_LEAVING, HEARTH_LIT, HEARTH_DOZING, HEARTH_VELA,
} from "../core/protocol";
import { BRASA, diasEnPalabras } from "../content/vista";
import type { FeedbackEvents, FeedbackType } from "../feel";
import { SPECIES } from "../core/systems/fauna";
import { esc } from "./colony-ui";
import { FARM_COST, HEARTH_COST, TOOL_STONE } from "../core/systems/tuning";

/** Piedra que cuesta una hoguera (HEARTH_COST de systems/tuning.ts). */
export const HEARTH_STONE = HEARTH_COST;

/** REV6C-02: lo que dice el menú Construir del huerto, armado con FARM_COST (antes decía 5 y cuesta 2). */
export function farmCostLabel(): string {
  return `${FARM_COST} 🪨 por casilla · da hongos`;
}

/** Nombre con mayúscula. */
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export interface AnimalAt {
  id: number;
  species: number;
  x: number;
  y: number;
  flags: number;
}

/** Animales de la foto (nivel visible). */
export function animalsOf(s: Snapshot | null): AnimalAt[] {
  const fa = s?.fauna;
  const out: AnimalAt[] = [];
  if (!fa) return out;
  for (let k = 0; k + FAUNA_STRIDE <= fa.length; k += FAUNA_STRIDE)
    out.push({ id: fa[k + F_ID], species: fa[k + F_SPECIES], x: fa[k + F_X], y: fa[k + F_Y], flags: fa[k + F_FLAGS] });
  return out;
}

/** Animal más cercano a la casilla (fraccionaria) dentro de `radius` casillas, o null. */
export function animalNear(s: Snapshot | null, tx: number, ty: number, radius: number): AnimalAt | null {
  let best: AnimalAt | null = null;
  let bd = radius * radius;
  for (const a of animalsOf(s)) {
    const dx = a.x + 0.5 - tx, dy = a.y + 0.5 - ty;
    const d = dx * dx + dy * dy;
    if (d <= bd) {
      bd = d;
      best = a;
    }
  }
  return best;
}

/**
 * Hoguera del nivel visible en (x, y): encendida o no, dormida ahora (brasa tapada, fase 6e) y con luz toda la noche;
 * null si no hay.
 */
export function hearthAt(s: Snapshot | null, x: number, y: number): { lit: boolean; dozing: boolean; vela: boolean } | null {
  const h = s?.hearths;
  if (!h) return null;
  for (let k = 0; k + 2 < h.length; k += 3)
    if (h[k] === x && h[k + 1] === y) return { lit: (h[k + 2] & HEARTH_LIT) !== 0, dozing: (h[k + 2] & HEARTH_DOZING) !== 0, vela: (h[k + 2] & HEARTH_VELA) !== 0 };
  return null;
}

/** ¿Una hoguera en (x, y) quedaría pegada (8 vecinos) a hongos o a un huerto? (riesgo de chispas). */
export function hearthRisk(s: Snapshot, x: number, y: number): boolean {
  const FUNGUS = 4, FARM = 6;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= s.w || ny >= s.h) continue;
      const t = s.tiles[ny * s.w + nx];
      if (t === FUNGUS || t === FARM) return true;
    }
  return false;
}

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

type Emit = <K extends FeedbackType>(type: K, payload: FeedbackEvents[K]) => void;

/**
 * Deduce hechos de la edad de piedra comparando fotos (el núcleo no los anota como SimEvent): presa abatida
 * (línea "X cazó un …" + el animal marcado que desapareció), heridas (línea "hirió levemente" o carta "hirió a")
 * y hogueras que prenden o se apagan en el nivel visible.
 */
export class StoneWatcher {
  private prev: Snapshot | null = null;
  private seenCards = new Set<number>();
  private primed = false;

  constructor(private readonly emit: Emit) {}

  update(s: Snapshot, colonistPos: (name: string) => { x: number; y: number; z: number } | null): void {
    const p = this.prev;
    if (p && p.z === s.z && p.tick !== s.tick) {
      // Hogueras del nivel visible: prende o se apaga.
      const was = new Map<number, number>();
      const ph = p.hearths ?? new Int16Array(0);
      for (let k = 0; k + 2 < ph.length; k += 3) was.set(ph[k + 1] * s.w + ph[k], ph[k + 2]);
      const h = s.hearths ?? new Int16Array(0);
      for (let k = 0; k + 2 < h.length; k += 3) {
        const before = was.get(h[k + 1] * s.w + h[k]);
        const pos = { x: h[k], y: h[k + 1], z: s.z };
        // Dormir o despertar la brasa no es prender ni apagar (fase 6e): solo cuenta el bit de encendida.
        const on = (h[k + 2] & HEARTH_LIT) !== 0, wasOn = before !== undefined && (before & HEARTH_LIT) !== 0;
        if (on && !wasOn) this.emit("hearth.lit", pos);
        else if (!on && wasOn) this.emit("hearth.out", pos);
      }
    }
    if (p && p.tick !== s.tick) {
      const fresh = newLines(p.log, s.log);
      for (const line of fresh) {
        let m: RegExpMatchArray | null;
        if ((m = line.match(/^(.+?) cazó (?:un|una) (.+?): \+(\d+) de comida/))) {
          const pos = p.z === s.z ? vanishedHunted(p, s) : null;
          this.emit("hunt.kill", { name: m[1], species: m[2], meat: Number(m[3]), ...(pos ?? {}) });
        } else if ((m = line.match(/^(.+?) hirió levemente a (.+?)\.$/))) {
          this.emit("injury", { by: m[1], name: m[2], grave: false, ...(colonistPos(m[2]) ?? {}) });
        }
      }
    }
    if (s.cards) {
      for (const c of s.cards) {
        if (this.seenCards.has(c.id)) continue;
        this.seenCards.add(c.id);
        const m = this.primed ? c.title.match(/^(.+?) hirió a (.+)$/) : null;
        if (m) this.emit("injury", { by: m[1], name: m[2], grave: true, ...(colonistPos(m[2]) ?? {}) });
      }
      this.primed = true;
    }
    this.prev = s;
  }
}

/** Líneas nuevas del registro (se agregan al principio). */
function newLines(prev: readonly string[], next: readonly string[]): string[] {
  if (!prev.length) return [];
  const i = next.indexOf(prev[0]);
  return i < 0 ? next.slice(0, 3) : next.slice(0, i);
}

/** Posición de un animal marcado para cazar que estaba en la foto anterior y ya no está. */
function vanishedHunted(p: Snapshot, s: Snapshot): { x: number; y: number; z: number } | null {
  const now = new Set(animalsOf(s).map((a) => a.id));
  for (const a of animalsOf(p)) if (a.flags & FA_HUNTED && !now.has(a.id)) return { x: a.x, y: a.y, z: p.z };
  return null;
}
