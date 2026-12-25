/**
 * Interfaz de la fase 2 ("enanos como personas"): ficha del colono (hoja inferior con pestañas),
 * lista de colonos, tabla de prioridades y cartas de evento. Solo DOM; los datos llegan del worker.
 */
import { FICHA, CLASE_NOMBRE, CLASE_PIDE, TRIAGE, GRADO_NOMBRE, SALUD, MAL_NOMBRE } from "../content/enfermeria";
import { MALES_T } from "../content/males";
import { personSaberesHtml } from "./saber-ui";
import { SKILLS, SKILL_LABEL, type PersonCard, type EventCard } from "../core/people/api";
import type { ColonistSummary, PersonMsg, UICard } from "../core/protocol";
import { formatDate, dateOf, SEASONS, TICKS_PER_DAY } from "../core/calendar";
import { moodColor } from "./render";
import { ACTIVE_SKILLS } from "../core/systems/worktypes";
import { ageLine, familyHtml, storiesHtml, spiritLine } from "./lore-ui";
import { tintaDe } from "../core/dioses/api";
import { TINTAS_DIOS } from "../content/tintas";
import { esc } from "./colony-ui";
import { magiaFichaHtml } from "./magia-ui";
import { maldicionFichaHtml } from "./maldiciones-ui";
import { biografiaHtml, refFromTap } from "./cronica-ui";
import type { BiografiaView } from "../core/cronica/api";
import { autonomiaPie } from "./obras-ui";
import { elabUi } from "./elab-lazy";

/**
 * Oficios con trabajos existentes (decisión 2026-12-18 en docs/decisiones.md): solo estos llevan botón
 * de prioridad. Los demás muestran su nivel y "aún sin trabajos"; su columna aparece sola cuando se
 * agregue un trabajo de ese oficio a ACTIVE_SKILLS.
 */
const ACTIVE = new Set(ACTIVE_SKILLS);
const INACTIVE_LABELS = () =>
  SKILLS.filter((_, i) => !ACTIVE.has(i))
    .map((k) => SKILL_LABEL[k])
    .join(", ");

const signed = (v: number) => (v > 0 ? `+${Math.round(v)}` : v < 0 ? `−${Math.abs(Math.round(v))}` : "0");

/** Ciclo al tocar una prioridad: 3 → 2 → 1 → no → 4 → 3 (como bajar/subir un dial). */
function nextPriority(level: number): number {
  return ({ 3: 2, 2: 1, 1: 0, 0: 4, 4: 3 } as Record<number, number>)[level] ?? 3;
}

function moodEmoji(mood: number | null, inBreak: boolean, dead = false): string {
  if (dead) return "🪦";
  if (inBreak) return "💢";
  if (mood === null) return "🙂";
  return mood >= 40 ? "😄" : mood >= 10 ? "🙂" : mood > -10 ? "😐" : mood > -40 ? "😟" : "😣";
}

function bar(value: number, max: number, color: string): string {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return `<span class="bar"><span style="width:${pct.toFixed(1)}%;background:${color}"></span></span>`;
}
const needColor = (v: number) => (v >= 60 ? "#7fd36b" : v >= 30 ? "#e8b04a" : "#e0533d");
const prioClass = (p: number) => `prio p${p}`;
const prioText = (p: number) => (p === 0 ? "–" : String(p));

/**
 * AUD6-16: seis pestañas (antes ocho). Los recuerdos van plegados en Ánimo (explican cómo se siente) y los relatos que
 * cuenta, plegados en Historia (su pasado en un solo lugar). Historia va tercera: en 384 px se ve sin desplazar la tira.
 */
const TABS = ["Ánimo", "Necesidades", "Historia", "Familia", "Habilidades", "Personalidad"] as const;
export type Tab = (typeof TABS)[number];

export interface SheetCallbacks {
  close(): void;
  order(): void;
  draft(on: boolean): void;
  center(): void;
  priority(skill: number, level: number): void;
  /** Abrir la ficha de otra persona (por PersonId). */
  openPerson(person: number): void;
  /** Abrir la ficha de un colono (padres, pareja e hijos, aunque hayan muerto). */
  openAgent(agent: number): void;
  /** Abrir la lápida de un difunto ya enterrado (REV3-03). */
  openGrave(person: number): void;
  /** Fase 6: pedir la biografía de una persona (llega por setBio). */
  biography(person: number): void;
  /** Fase 6: tocar una referencia de la biografía (persona, saber, palabra, capítulo) o "Ver sus hechos". */
  ref(el: HTMLElement): void;
  /** Fase 6a: tocar "Su lugar" lleva la cámara a su jergón. */
  place?(x: number, y: number, z: number): void;
  /** Enfermería E1: "Primero a {n}" (orden "enfermeria"). */
  primero?(person: number): void;
  /** Enfermería E4: "Aislar a {n}" (si) y "Dejar de aislar" (no). */
  aislar?(person: number, si: boolean): void;
}

/**
 * La ficha de salud (E-V9; E1 la dejó mínima y E5 la completa): la herida con su clase y lo que pide, lo que se hizo, la
 * atención con su grado (etiqueta de color) y sus dos causas, lo que faltó, la secuela que va a quedar (E2), el riesgo
 * en palabras (con el porcentaje solo si se sabe), el plazo de la herida de muerte (E3) y el lugar en la fila con
 * "Primero a {n}". Lo que no viene (clase, tratamiento, secuela, plazo) no se muestra.
 */
export function saludHtml(v: NonNullable<PersonMsg["salud"]>): string {
  const que = v.tramo === "muerte" ? FICHA.muerte : v.tramo === "fiebre" ? FICHA.fiebre : v.gravedad >= 1 ? FICHA.grave : FICHA.leve;
  const clase = v.clase ? ` · ${CLASE_NOMBRE[v.clase]}` : "";
  let h = `<div class="salud salud-${v.tramo}">`;
  if (!v.soloMal) h += `<b>🩹 ${esc(que)}${esc(clase)}</b>`;
  if (v.clase) h += `<p class="hint">${esc(CLASE_PIDE[v.clase])}.</p>`;
  if (v.enfermo) h += malHtml(v.enfermo, v.persona, v.nombre);
  if (v.hecho?.length) h += `<p class="card-text">${esc(SALUD.hecho(juntarY(v.hecho)))}.</p>`;
  // La atención: el grado como etiqueta y sus dos causas (sin repetir el grado ni lo que faltó, que va en su línea).
  h += `<p class="salud-at"><span class="grado ${v.grado ? `grado-${v.grado}` : "grado-nada"}">${esc(v.grado ? SALUD.atencion(GRADO_NOMBRE[v.grado]) : SALUD.sinAtencion)}</span>`;
  const causas = v.causas.map((c) => causaSola(c)).filter(Boolean);
  if (causas.length) h += ` ${causas.map(esc).join(" · ")}`;
  h += `</p>`;
  if (v.falto) h += `<p class="card-text salud-falto"><b>${esc(SALUD.falto)}:</b> ${esc(v.falto)}</p>`;
  if (v.secuela) h += `<p class="hint">${esc(SALUD.secuela(v.secuela))}</p>`;
  const riesgo = v.pct >= 0 ? `${v.riesgo} (${SALUD.pct(v.pct)})` : v.riesgo;
  // E4: con solo un mal, "cómo va" ya lo dijo el bloque del mal (el número, si se sabe, sí va).
  if (!v.soloMal) h += `<p class="hint salud-riesgo">${esc(riesgo)}</p>`;
  else if (v.pct >= 0) h += `<p class="hint salud-riesgo">${esc(SALUD.pct(v.pct))}</p>`;
  const horas = v.plazoHoras ?? (v.quedan >= 0 ? Math.max(0, Math.round(v.quedan / TICKS_HORA)) : -1);
  if (horas >= 0) h += `<p class="card-text salud-plazo">⏳ ${esc(SALUD.plazo(horas))}</p>`;
  if (v.pide) h += `<p class="hint">${esc(v.pide)}</p>`; // E2: con Mirar antes de tocar
  if (v.atiende >= 0 && v.atiendeNombre) h += `<p class="hint">${esc(FICHA.atiende(v.atiendeNombre))}</p>`;
  else if (v.primero) h += `<p class="hint">${esc(FICHA.primeroHecho)}</p>`;
  else if (v.lugar >= 0) {
    h += `<p class="hint">${esc(TRIAGE[v.tramo])} · ${esc(FICHA.espera(v.lugar))}</p>`;
    if (v.lugar > 0) h += `<button class="lugar" data-primero="${v.persona}">${esc(TRIAGE.primero.replace("{n}", v.nombre.split(" ")[0]))}</button>`;
  }
  return h + `</div>`;
}

/**
 * Enfermería E4 (ficha E4): el bloque del mal. El nombre, la causa en una frase, cómo va, si se pega y dónde está
 * aislado, con "Aislar a {n}" o "Dejar de aislar" (≥ 44 px, clase `lugar`) o por qué no hay dónde.
 */
export function malHtml(e: NonNullable<NonNullable<PersonMsg["salud"]>["enfermo"]>, persona: number, nombre: string): string {
  const n = nombre.split(" ")[0];
  let h = `<b>🤒 ${esc(MAL_NOMBRE[e.mal])}${e.contagia ? " · se pega" : ""}</b>`;
  h += `<p class="card-text salud-causa">${esc(e.causa)}.</p>`;
  h += `<p class="hint">${esc(e.como)}.</p>`;
  if (e.aislado) {
    h += `<p class="hint">${esc(`Aislado ${e.aislado}`)}.</p>`;
    if (e.pedido) h += `<button class="lugar" data-aislar="0" data-persona="${persona}">${esc(MALES_T.botonSoltar)}</button>`;
  } else if (e.puedeAislar) h += `<button class="lugar" data-aislar="1" data-persona="${persona}">${esc(MALES_T.botonAislar(n))}</button>`;
  else if (e.sinDonde) h += `<p class="hint">${esc(e.sinDonde)}.</p>`;
  return h;
}

/** Horas de juego en ticks (la ficha dice el plazo en horas). */
const TICKS_HORA = TICKS_PER_DAY / 24;
/** "lavó, apretó y puso musgo". */
export function juntarY(xs: readonly string[]): string {
  return xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`;
}
/** La causa sin el "Atención {g}: " del principio ni el "; faltó …" del final (los dos ya tienen su lugar). */
export function causaSola(c: string): string {
  let x = c;
  if (x.startsWith("Atención ") && x.includes(": ")) x = x.slice(x.indexOf(": ") + 2);
  const k = x.indexOf("; faltó ");
  if (k >= 0) x = x.slice(0, k);
  return x ? x[0].toUpperCase() + x.slice(1) : x;
}

/** Hoja inferior con la ficha de un colono. Se arrastra entre plegada, media y completa. */
export class Sheet {
  readonly el: HTMLElement;
  private body: HTMLElement;
  private tab: Tab = "Ánimo";
  private msg: PersonMsg | null = null;
  /** Biografía de la persona de la ficha (pestaña Historia), y para quién se pidió la última. */
  private bio: BiografiaView | null = null;
  private bioAsked = -1;
  private lastKey = "";
  private height = 0;
  private state: "min" | "half" | "full" = "half";

  constructor(private cb: SheetCallbacks) {
    this.el = document.getElementById("sheet")!;
    this.body = document.getElementById("f-body")!;
    const tabs = document.getElementById("f-tabs")!;
    tabs.replaceChildren(
      ...TABS.map((t) => {
        const b = document.createElement("button");
        b.textContent = t;
        b.setAttribute("role", "tab");
        b.dataset.tab = t;
        b.addEventListener("click", () => this.setTab(t));
        return b;
      }),
    );
    document.getElementById("f-close")!.addEventListener("click", () => cb.close());
    document.getElementById("f-order")!.addEventListener("click", () => cb.order());
    document.getElementById("f-draft")!.addEventListener("click", () => this.msg && cb.draft(!this.msg.drafted));
    document.getElementById("f-center")!.addEventListener("click", () => cb.center());
    this.body.addEventListener("click", (e) => {
      // REV6-12: las referencias de la biografía con su área de 44 px (la más cercana al toque).
      const ref = refFromTap(this.body, e);
      if (ref) return cb.ref(ref);
      const t = (e.target as HTMLElement).closest<HTMLElement>("[data-skill],[data-person],[data-agent],[data-grave],[data-ref],[data-bio-registro],[data-lugar],[data-primero],[data-aislar]");
      if (!t) return;
      if (t.dataset.primero !== undefined) return cb.primero?.(Number(t.dataset.primero));
      if (t.dataset.aislar !== undefined) return cb.aislar?.(Number(t.dataset.persona), t.dataset.aislar === "1");
      if (t.dataset.lugar !== undefined) {
        const [x, y, z] = t.dataset.lugar.split(",").map(Number);
        return cb.place?.(x, y, z);
      }
      if (t.dataset.ref !== undefined || t.dataset.bioRegistro !== undefined) return cb.ref(t);
      if (t.dataset.agent !== undefined) return cb.openAgent(Number(t.dataset.agent));
      if (t.dataset.grave !== undefined) return cb.openGrave(Number(t.dataset.grave));
      if (t.dataset.skill !== undefined && this.msg) {
        const k = Number(t.dataset.skill);
        const lvl = nextPriority(this.msg.priorities[k] ?? 3);
        this.msg.priorities[k] = lvl;
        t.className = prioClass(lvl);
        t.textContent = prioText(lvl);
        cb.priority(k, lvl);
      } else if (t.dataset.person !== undefined) cb.openPerson(Number(t.dataset.person));
    });
    this.setupDrag();
    this.setTab(this.tab);
    window.addEventListener("resize", () => this.isOpen() && this.snap(this.state));
  }

  isOpen(): boolean {
    return !this.el.hidden;
  }

  open(): void {
    if (this.isOpen()) return;
    this.el.hidden = false;
    document.body.classList.add("sheet-open");
    this.snap("half");
  }

  close(): void {
    this.el.hidden = true;
    this.msg = null;
    this.bio = null;
    this.bioAsked = -1;
    this.lastKey = "";
    document.body.classList.remove("sheet-open");
  }

  /** Pliega la hoja para dejar ver el mapa (al elegir un objetivo). */
  collapse(): void {
    if (this.isOpen()) this.snap("min");
  }

  get drafted(): boolean {
    return !!this.msg?.drafted;
  }

  /** Nombre en la ficha actual (o vacío). */
  get name(): string {
    return this.msg?.card.name ?? "";
  }

  update(m: PersonMsg): void {
    const changedPerson = this.msg?.agent !== m.agent;
    this.msg = m;
    const c = m.card;
    document.getElementById("f-name")!.textContent = c.name;
    const al = ageLine(c);
    document.getElementById("f-sub")!.textContent = `${al ? `${al}${c.pregnancy ? " 🤰" : ""} · ` : ""}${m.task}`;
    const fill = document.getElementById("f-moodfill")!;
    fill.style.width = `${(c.mood + 100) / 2}%`;
    fill.style.background = c.breakState ? "#ff3b2f" : moodColor(c.mood);
    document.getElementById("f-moodlabel")!.textContent = c.breakState ? `Crisis: ${c.breakState}` : `${c.moodLabel} (${signed(c.mood)})`;
    const draft = document.getElementById("f-draft")!;
    draft.classList.toggle("active", m.drafted);
    draft.innerHTML = m.drafted ? "🛡 <span>Liberar</span>" : "🛡 <span>Reclutar</span>";
    // Un muerto no recibe órdenes: solo queda "Ver" y su ficha dice de qué murió.
    // Los niños no reciben órdenes directas ni se reclutan (decisión "nacimientos, muertes y generaciones").
    const child = c.stage?.id === "niño";
    document.getElementById("f-order")!.hidden = !!m.dead || child;
    draft.hidden = !!m.dead || child;
    // El muerto no tiene ánimo: sin barra (solo queda la causa en su lugar).
    fill.hidden = !!m.dead;
    fill.parentElement!.classList.toggle("dead", !!m.dead);
    if (m.dead) document.getElementById("f-moodlabel")!.textContent = c.death ? `🪦 Murió de ${c.death.cause}` : m.task;
    if (changedPerson) this.body.scrollTop = 0;
    this.render();
  }

  /** Llega la biografía pedida (solo se muestra si es de la persona de la ficha). */
  setBio(b: BiografiaView): void {
    if (!this.msg || b.person !== this.msg.card.id) return;
    this.bio = b;
    if (this.tab === "Historia") {
      this.lastKey = "";
      this.render();
    }
  }

  /** Abre una pestaña y la deja a la vista en la tira (REV6-14: desde la crónica, la Historia). */
  showTab(t: Tab): void {
    this.setTab(t);
    document.querySelector<HTMLElement>(`#f-tabs button[data-tab="${t}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  setTab(t: Tab): void {
    if (t === "Historia") this.bioAsked = -1; // al volver a la pestaña se pide de nuevo (puede haber cambiado)
    this.tab = t;
    document.querySelectorAll<HTMLElement>("#f-tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === t));
    this.lastKey = "";
    this.body.scrollTop = 0;
    this.render();
    if (this.state === "min") this.snap("half");
  }

  private render(): void {
    if (!this.msg) return;
    // Historia: solo cuentan su vida, los relatos y la creencia (el ánimo cambia seguido y cerraría el relato abierto).
    const { stories, belief, ...rest } = this.msg;
    const person = this.msg.card.id;
    if (this.bio && this.bio.person !== person) this.bio = null;
    // Historia: se pide al abrir la pestaña (una vez por persona; el worker no responde si no cambió nada).
    if (this.tab === "Historia" && this.bioAsked !== person) {
      this.bioAsked = person;
      this.cb.biography(person);
    }
    const key =
      this.tab +
      (this.tab === "Historia" ? JSON.stringify([person, this.bio, stories, belief]) : JSON.stringify(rest));
    if (key === this.lastKey) return; // sin cambios: no se toca el DOM (conserva el desplazamiento)
    this.lastKey = key;
    const top = this.body.scrollTop;
    const open = new Set(Array.from(this.body.querySelectorAll<HTMLElement>("details[open][data-sid]")).map((d) => d.dataset.sid));
    this.body.innerHTML = this.tabHtml(this.tab, this.msg.card, this.msg);
    if (open.size) this.body.querySelectorAll<HTMLDetailsElement>("details[data-sid]").forEach((d) => (d.open = open.has(d.dataset.sid)));
    this.body.scrollTop = top;
  }

  private tabHtml(tab: Tab, c: PersonCard, m: PersonMsg): string {
    const empty = (t: string) => `<p class="empty">${esc(t)}</p>`;
    switch (tab) {
      case "Ánimo": {
        let h = "";
        if (c.death || m.dead) {
          // Ficha de un muerto: ni ánimo ni estrés ni motivos, solo cómo murió.
          return `<div class="crisis">🪦 ${esc(c.death?.text ?? m.task)}</div>`;
        }
        if (c.breakState) h += `<div class="crisis">💢 En crisis: <b>${esc(c.breakState)}</b>. No acepta trabajos.</div>`;
        if (m.salud) h += saludHtml(m.salud); // enfermería E1: la ficha de salud y "Primero a"
        if (m.magia) h += magiaFichaHtml(m.magia, c.id); // MD2: don, hondura y "Que vele"
        if (m.maldicion) h += maldicionFichaHtml(m.maldicion); // MD3: maldito, por qué y cómo se levanta
        // Fase 6a: su lugar para dormir (tocarlo lleva la cámara al jergón).
        const lg = m.lugar;
        if (lg)
          h += lg.x >= 0
            ? `<button class="lugar" data-lugar="${lg.x},${lg.y},${lg.z}">🛏 <span>${esc(lg.text)}</span></button>`
            : `<div class="lugar">🛏 <span>${esc(lg.text)}</span></div>`;
        // Fase 6g (G1): lo que lleva; tocarlo abre la tarjeta de la pieza (tres líneas y la barra de cuatro tramos).
        const pz = m.lleva;
        if (pz && elabUi) h += elabUi.piezaHtml(pz);
        if (elabUi) h += elabUi.manos2Html(m.manos2); // fase 6g, tramo 2
        h += `<div class="row"><span>Ánimo</span>${bar(c.mood + 100, 200, moodColor(c.mood))}<b>${signed(c.mood)}</b></div>`;
        h += `<div class="row"><span>Estrés</span>${bar(c.stress, 100, c.stress > 60 ? "#e0533d" : c.stress > 30 ? "#e8b04a" : "#7fd36b")}<b>${Math.round(c.stress)}</b></div>`;
        h += `<h4>Por qué se siente así</h4>`;
        h += c.reasons.length
          ? `<ul class="reasons">${c.reasons
              .map((r) => `<li><span>${esc(r.label)}</span><b class="${r.value >= 0 ? "pos" : "neg"}">${signed(r.value)}</b></li>`)
              .join("")}</ul>`
          : empty("Nada en particular.");
        // AUD6-16: lo que recuerda, plegado (antes era una pestaña aparte).
        h += c.memories.length
          ? `<details class="fold" data-sid="recuerdos"><summary>Lo que recuerda (${c.memories.length})</summary>` +
            `<ul class="mems">${c.memories.map((r) => `<li><span>${esc(r.label)}</span><small>${esc(formatDate(r.tick))}</small></li>`).join("")}</ul></details>`
          : "";
        return h;
      }
      case "Necesidades":
        return c.needs.length
          ? c.needs.map((n) => `<div class="row"><span>${esc(n.label)}</span>${bar(n.value, 100, needColor(n.value))}<b>${Math.round(n.value)}</b></div>`).join("")
          : empty("Sin datos.");
      case "Personalidad": {
        let h = "";
        if (c.lifeGoal) h += `<div class="goal">🎯 Meta de vida: <b>${esc(c.lifeGoal)}</b></div>`;
        h += `<h4>Rasgos</h4>`;
        h += c.traits.length
          ? `<ul class="traits">${c.traits.map((t) => `<li><b>${esc(t.label)}</b><small>${esc(t.description)}</small></li>`).join("")}</ul>`
          : empty("Nada fuera de lo común.");
        h += `<h4>Valores</h4>`;
        h += c.values.length
          ? `<div class="chips">${c.values.map((v) => `<span class="chip ${v.value >= 0 ? "pos" : "neg"}">${esc(v.label)} ${signed(v.value)}</span>`).join("")}</div>`
          : empty("Sin valores marcados.");
        h += `<h4>Le gusta</h4>`;
        h += c.likes.length ? `<div class="chips">${c.likes.map((l) => `<span class="chip pos">${esc(l)}</span>`).join("")}</div>` : empty("—");
        h += `<h4>Le da miedo</h4>`;
        h += c.fears.length ? `<div class="chips">${c.fears.map((l) => `<span class="chip neg">${esc(l)}</span>`).join("")}</div>` : empty("—");
        return h;
      }
      case "Habilidades": {
        const byName = new Map(c.skills.map((s) => [s.skill, s]));
        // Fase 5: los saberes que porta van primero (si es el único portador, se nota).
        let h = m.saberes?.length ? personSaberesHtml(m.saberes) + `<h4>Oficios</h4>` : "";
        h += `<p class="hint">Nivel 0–20 · 🔥 pasión · toca la prioridad para cambiarla (1 primero, 4 último, – no lo hace).</p>`;
        h += `<ul class="skills">`;
        SKILLS.forEach((k, i) => {
          const s = byName.get(k);
          const lvl = s?.level ?? 0;
          const fl = s?.passion === 2 ? "🔥🔥" : s?.passion === 1 ? "🔥" : "";
          const p = m.priorities[i] ?? 3;
          h += `<li><span class="sk">${esc(s?.label ?? SKILL_LABEL[k])} <span class="fl">${fl}</span></span>${bar(lvl, 20, "#e8b04a")}<b>${lvl}</b>`;
          h += ACTIVE.has(i)
            ? `<button class="${prioClass(p)}" data-skill="${i}" aria-label="Prioridad de ${esc(SKILL_LABEL[k])}">${prioText(p)}</button></li>`
            : `<small class="hint" style="font-size:12px;text-align:right">aún sin<br>trabajos</small></li>`;
        });
        return h + `</ul>`;
      }
      case "Familia":
        return familyHtml(c, m, signed);
      case "Historia": {
        const bio = this.bio && this.bio.person === c.id ? biografiaHtml(this.bio, { registro: true }) : `<p class="empty">Cargando su historia…</p>`;
        // AUD6-16: los relatos que cuenta (y su creencia), plegados debajo de su vida.
        const n = m.stories?.length ?? 0;
        return (
          bio +
          (n || m.belief
            ? `<details class="fold" data-sid="relatos"><summary>Relatos que cuenta (${n})</summary>${storiesHtml(m)}</details>`
            : "")
        );
      }
    }
  }

  // --- Altura: plegada (cabecera), media y completa; se arrastra desde la cabecera. ---

  private heights(): Record<"min" | "half" | "full", number> {
    const tabs = document.getElementById("f-tabs")!;
    const min = tabs.offsetTop + 4;
    const rect = this.el.getBoundingClientRect();
    const hud = document.getElementById("hud")!.getBoundingClientRect().bottom;
    const full = Math.max(min, rect.bottom - hud - 8);
    // Apaisado y bajo: la hoja va al costado, así que "media" ocupa todo el alto disponible.
    const side = window.innerWidth > window.innerHeight && window.innerHeight <= 560;
    const half = side ? full : Math.max(min, Math.min(full, Math.round(window.innerHeight * 0.46)));
    return { min, half, full };
  }

  private setHeight(h: number): void {
    this.height = h;
    this.el.style.height = `${Math.round(h)}px`;
  }

  /** Rectángulo que ocupará la hoja una vez asentada (sin esperar la transición). */
  targetRect(): { left: number; right: number; top: number; bottom: number } {
    const r = this.el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.bottom - this.height, bottom: r.bottom };
  }

  snap(state: "min" | "half" | "full"): void {
    this.state = state;
    this.setHeight(this.heights()[state]);
  }

  private setupDrag(): void {
    const handle = document.getElementById("sheet-drag")!;
    let startY = 0, startH = 0, dragging = false, moved = 0;
    handle.addEventListener("pointerdown", (e) => {
      if ((e.target as HTMLElement).closest("button")) return;
      dragging = true;
      moved = 0;
      startY = e.clientY;
      startH = this.height;
      handle.setPointerCapture(e.pointerId);
      this.el.classList.add("dragging");
    });
    handle.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      moved = Math.max(moved, Math.abs(e.clientY - startY));
      const hs = this.heights();
      this.setHeight(Math.max(hs.min, Math.min(hs.full, startH + (startY - e.clientY))));
    });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      this.el.classList.remove("dragging");
      const hs = this.heights();
      if (moved < 8) {
        // Toque en la cabecera: alterna plegada / media.
        this.snap(this.state === "min" ? "half" : "min");
        return;
      }
      const best = (Object.keys(hs) as (keyof typeof hs)[]).reduce((a, b) => (Math.abs(hs[a] - this.height) <= Math.abs(hs[b] - this.height) ? a : b));
      this.snap(best);
    };
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  }
}

// --- Lista de colonos ---

export function renderColonistList(el: HTMLElement, list: ColonistSummary[], onPick: (c: ColonistSummary) => void, graves: HTMLElement[] = []): void {
  if (!list.length && !graves.length) {
    el.innerHTML = `<p class="empty">No hay colonos.</p>`;
    return;
  }
  const row = (c: ColonistSummary) => {
    const b = document.createElement("button");
    b.className = "colonist" + (c.inBreak ? " crisis" : "") + (c.dead ? " dead" : "") + (c.stage === 0 ? " child" : "");
    const age = c.age !== undefined && !c.dead ? `${c.age} años${c.stage === 2 ? " · mayor" : ""} · ` : "";
    b.innerHTML =
      `<span class="mood" style="${c.mood !== null ? `border-color:${moodColor(c.mood)}` : ""}">${moodEmoji(c.mood, c.inBreak, c.dead)}</span>` +
      `<span class="who"><b>${esc(c.name)}</b><small>${age}${c.drafted && c.stage !== 0 ? "🛡 Reclutado · " : ""}${esc(c.task)}</small></span>` +
      `<span class="lvl">${c.z === 0 ? "sup." : `−${c.z}`}</span>`;
    b.addEventListener("click", () => onPick(c));
    return b;
  };
  const sorted = list
    .slice()
    .sort((a, b) => Number(a.dead) - Number(b.dead) || Number(b.inBreak) - Number(a.inBreak) || a.name.localeCompare(b.name));
  // F3-VIDA-02: los niños vivos van aparte ("Niños (3)"): no trabajan ni se reclutan, así que no se mezclan con
  // quienes reciben órdenes. Sin niños, la lista queda como siempre (sin encabezados).
  const kids = sorted.filter((c) => c.stage === 0 && !c.dead);
  const head = (t: string) => {
    const h = document.createElement("h4");
    h.className = "list-group";
    h.textContent = t;
    return h;
  };
  // REV3-03: los ya enterrados siguen al final ("Difuntos (N)"), con un toque hacia su lápida.
  const buried = graves.length ? [head(`Difuntos (${graves.length})`), ...graves] : [];
  if (!kids.length) {
    el.replaceChildren(...sorted.map(row), ...buried);
    return;
  }
  const adults = sorted.filter((c) => c.stage !== 0 && !c.dead);
  const dead = sorted.filter((c) => c.dead);
  const note = document.createElement("p");
  note.className = "hint";
  note.textContent = "Juegan y aprenden de los mayores; desde los 6 años ayudan a recolectar. No se los puede reclutar ni ordenar.";
  el.replaceChildren(
    head(`Adultos (${adults.length})`),
    ...adults.map(row),
    head(`Niños (${kids.length})`),
    note,
    ...kids.map(row),
    ...(dead.length ? [head(`Muertos (${dead.length})`), ...dead.map(row)] : []),
    ...buried,
  );
}

// --- Tabla de prioridades ---

/**
 * Orden de la tabla (decisión 2026-12-25 "Prioridades con nivel"): al tocar un oficio se fija una vez el orden del
 * mejor al peor en ese oficio y se guarda como lista de agentes; no se recalcula aunque suban niveles o lleguen fotos,
 * para que las filas no salten bajo el dedo. `skill` -1 es el orden de siempre. Quien llama lo vacía al cerrar.
 */
export interface PrioOrden {
  skill: number;
  orden: number[];
}

const pasionTxt = (p: number | undefined) => (p === 2 ? "🔥<i>🔥</i>" : p === 1 ? "🔥" : "");

/** Contenido de una casilla: la prioridad grande al centro; el nivel chico arriba, la pasión y la barra del nivel abajo. */
function prioCelda(p: number, lvl: number | undefined, pas: number | undefined): string {
  if (lvl === undefined) return prioText(p);
  const w = Math.round((Math.max(0, Math.min(20, lvl)) / 20) * 100);
  return `<span class="niv">${lvl}</span><span class="fl">${pasionTxt(pas)}</span><span class="pv">${prioText(p)}</span><span class="nb" style="width:${w}%"></span>`;
}

/** Del mejor al peor en un oficio: nivel, luego pasión; el empate conserva el orden de la colonia. */
function ordenPorOficio(list: ColonistSummary[], skill: number): number[] {
  return list
    .map((c, idx) => ({ c, idx }))
    .sort((a, b) => (b.c.levels?.[skill] ?? 0) - (a.c.levels?.[skill] ?? 0) || (b.c.passion?.[skill] ?? 0) - (a.c.passion?.[skill] ?? 0) || a.idx - b.idx)
    .map(({ c }) => c.agent);
}

export function renderPriorities(
  el: HTMLElement,
  list: ColonistSummary[],
  onSet: (c: ColonistSummary, skill: number, level: number) => void,
  onName: (c: ColonistSummary) => void,
  orden: PrioOrden = { skill: -1, orden: [] },
): void {
  // Los niños no tienen prioridades (no trabajan; los de 6 a 11 solo recolectan solos): no van en la tabla.
  let alive = list.filter((c) => !c.dead && c.stage !== 0);
  const kids = list.filter((c) => !c.dead && c.stage === 0).length;
  if (orden.skill >= 0) {
    // El orden fijado al tocar; quien llegó después va al final, en el orden de la colonia.
    const pos = new Map(orden.orden.map((a, i) => [a, i]));
    alive = alive.map((c, idx) => ({ c, idx })).sort((a, b) => (pos.get(a.c.agent) ?? 1e9 + a.idx) - (pos.get(b.c.agent) ?? 1e9 + b.idx)).map(({ c }) => c);
  }
  const conNivel = alive.some((c) => c.levels);
  const table = document.createElement("table");
  if (conNivel) table.className = "niveles";
  // En el orden de ACTIVE_SKILLS: la pesca (al final de SKILLS) va junto a la agricultura.
  const cols = ACTIVE_SKILLS.map((i) => [SKILLS[i], i] as const);
  const thead = document.createElement("thead");
  const hr = document.createElement("tr");
  const corner = document.createElement("th");
  corner.className = "corner";
  if (conNivel) {
    const cb = document.createElement("button");
    cb.className = "orden";
    cb.textContent = "Enano";
    cb.setAttribute("aria-label", "Orden de siempre");
    cb.addEventListener("click", () => {
      orden.skill = -1;
      orden.orden = [];
      renderPriorities(el, list, onSet, onName, orden);
    });
    corner.append(cb);
  } else corner.textContent = "Enano";
  hr.append(corner);
  for (const [k, i] of cols) {
    const th = document.createElement("th");
    if (conNivel) {
      const b = document.createElement("button");
      const on = orden.skill === i;
      b.className = "orden" + (on ? " on" : "");
      b.dataset.sort = String(i);
      b.innerHTML = `<span>${esc(SKILL_LABEL[k])}</span>${on ? `<b class="flecha" aria-hidden="true">▼</b>` : ""}`;
      b.setAttribute("aria-label", on ? `${SKILL_LABEL[k]}: ordenado del mejor al peor; toca para volver al orden de siempre` : `Ordenar por ${SKILL_LABEL[k]}, del mejor al peor`);
      b.addEventListener("click", () => {
        // Tocar el oficio ya ordenado vuelve al orden de siempre.
        if (orden.skill === i) {
          orden.skill = -1;
          orden.orden = [];
        } else {
          orden.skill = i;
          orden.orden = ordenPorOficio(list.filter((c) => !c.dead && c.stage !== 0), i);
        }
        renderPriorities(el, list, onSet, onName, orden);
      });
      th.append(b);
    } else th.innerHTML = `<span>${esc(SKILL_LABEL[k])}</span>`;
    hr.append(th);
  }
  thead.append(hr);
  table.append(thead);
  const tb = document.createElement("tbody");
  for (const c of alive) {
    const tr = document.createElement("tr");
    const th = document.createElement("th");
    const nb = document.createElement("button");
    nb.className = "link";
    const [first, ...rest] = c.name.split(" ");
    nb.innerHTML = `<span class="pm">${moodEmoji(c.mood, c.inBreak)}</span><span class="pn"><b>${esc(first)}</b><small>${esc(rest.join(" "))}</small></span>`;
    nb.title = c.name;
    nb.addEventListener("click", () => onName(c));
    th.append(nb);
    tr.append(th);
    cols.forEach(([k, i]) => {
      const td = document.createElement("td");
      if (orden.skill === i) td.className = "ord";
      const b = document.createElement("button");
      const p = c.priorities[i] ?? 3;
      const lvl = c.levels?.[i];
      const pas = c.passion?.[i];
      const label = (pr: number) =>
        `${c.name}, ${SKILL_LABEL[k]}: prioridad ${pr === 0 ? "no lo hace" : pr}` +
        (lvl === undefined ? "" : `, nivel ${lvl}${pas === 2 ? ", pasión mayor" : pas === 1 ? ", pasión" : ""}`);
      b.className = prioClass(p);
      b.innerHTML = prioCelda(p, lvl, pas);
      b.setAttribute("aria-label", label(p));
      b.addEventListener("click", () => {
        const nv = nextPriority(c.priorities[i] ?? 3);
        c.priorities[i] = nv;
        b.className = prioClass(nv);
        b.innerHTML = prioCelda(nv, lvl, pas);
        b.setAttribute("aria-label", label(nv));
        onSet(c, i, nv);
      });
      td.append(b);
      tr.append(td);
    });
    tb.append(tr);
  }
  table.append(tb);
  const note = document.createElement("p");
  note.className = "hint";
  note.textContent = `Aún sin trabajos: ${INACTIVE_LABELS()}.${kids ? ` Los niños (${kids}) no tienen prioridades: juegan y aprenden.` : ""}`;
  el.replaceChildren(table, note);
}

// --- Cartas de evento ---

/** Gravedad de la carta: forma + palabra (no solo color). */
const GRAVITY_TAG: Record<string, string> = { buena: "✦ Buena", neutra: "● Aviso", mala: "▲ Mala", amenaza: "⚠ Amenaza" };

/** Ícono de las visitas del mundo (MUNDO-03): caravana de bueyes (comerciantes) o morral (viajeros). */
function visitIcon(source: string | undefined): string {
  return source === "mundo:comerciantes" ? "🐂 " : source === "mundo:viajeros" ? "🎒 " : "";
}

/** De dónde vienen los visitantes: clan, relación y camino, con un enlace al mapa del mundo que lo resalta. */
function clanLine(c: UICard["clan"]): string {
  if (!c) return "";
  return (
    `<p class="card-clan">Del clan <b>${esc(c.name)}</b>, de ${esc(c.region)} · a ${c.distance === 1 ? "1 día" : `${c.distance} días`} · trato: ${esc(c.relation.toLowerCase())}` +
    `<button class="link" data-world-clan="${c.id}">🗺 Ver en el mapa</button></p>`
  );
}

/** "Si no respondes, el día 12 de verano se elige «Recibirlo»." (la fecha corta, sin año). */
export function defaultLine(option: string, until: number): string {
  const d = dateOf(until);
  return `Si no respondes, el día ${d.day} de ${SEASONS[d.season]} se elige «${option}».`;
}

export function renderCard(
  el: HTMLElement,
  card: EventCard,
  index: number,
  total: number,
  personName: string | null,
  onChoose: (option: number) => void,
  onPerson: () => void,
  /** Días desde que llegó la carta: desde 1, la fecha dice "hace N días" (REV3-05: se nota que es vieja). */
  ageDays = 0,
): void {
  const opts = card.options.length ? card.options : ["Entendido"];
  const g = card.gravity ?? "neutra";
  // La lista de cartas llega ~2 veces por segundo: si es la misma carta, no se redibuja (no se cierra "¿Por qué?").
  const notes = (card as UICard).optionNotes;
  const au = (card as UICard).autonomia;
  const def = (card as UICard).porDefecto;
  const vence = (card as UICard).vence;
  const key = `${card.id}|${index}|${total}|${personName ?? ""}|${ageDays}|${notes?.join("/") ?? ""}|${au ?? ""}|${def ?? ""}`;
  if (el.dataset.key === key && el.isConnected && el.childElementCount) return;
  el.dataset.key = key;
  el.dataset.gravity = g;
  // Fase 6d: los sucesos raros tienen marco propio, cuán raro son y su sello de suerte; el "¿Por qué?" va por piezas.
  const rz = card.rareza;
  if (rz) el.dataset.rareza = rz.senal ? "senal" : (rz.suerte ?? "si");
  else delete el.dataset.rareza;
  const whyHtml = card.porque?.length
    ? `<ul class="card-cause rz-why" hidden>${card.porque.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>`
    : `<p class="card-cause" hidden>${esc(card.cause ?? "")}</p>`;
  el.innerHTML =
    (rz ? `<p class="rz-band">✧ ${esc(rz.grado)}${rz.senal ? " · señal" : ""}</p>` : "") +
    `<p class="card-meta"><span class="card-grav">${GRAVITY_TAG[g]}</span> · ${esc(formatDate(card.tick))}${ageDays >= 1 ? ` · <b>${ageDays === 1 ? "de ayer" : `de hace ${ageDays} días`}</b>` : ""}${total > 1 ? ` · carta ${index + 1} de ${total}` : ""}</p>` +
    `<h2>${visitIcon(card.source)}${esc(card.title)}</h2><p class="card-text">${esc(card.text)}</p>` +
    clanLine((card as UICard).clan) +
    (rz ? `<p class="rz-line">${esc(rz.linea)}${rz.sello ? `<br><b class="rz-sello">${esc(rz.sello)}</b>` : ""}</p>` : "") +
    (card.cause ? `<button class="link card-why" aria-expanded="false">¿Por qué?</button>${whyHtml}` : "") +
    arcanoBand(card.source, (card as UICard).spirit) +
    spiritLine((card as UICard).spirit, (card as UICard).spiritBelievers) +
    (personName !== null ? `<button class="link person">👤 Ver ficha de ${esc(personName)}</button>` : "") +
    // Fase 5: las cartas del saber y de la era llevan a su panel.
    (card.source?.startsWith("saber:") ? `<button class="link" data-open-saber="1">💭 Ver en Saber</button>` : "") +
    (/^era\d*_/.test(card.source ?? "") ? `<button class="link" data-open-era="1">⏳ Ver la era y sus medidores</button>` : "") +
    // Fase 6a: la carta de propuesta muestra dónde (sin mover la cámara a la fuerza) y la primera lleva el ajuste al pie.
    ((card as UICard).donde ? `<button class="link" data-obra-ver="1">👁 Ver dónde</button>` : "") +
    `<div class="card-opts">${opts.map((o, i) => `<button data-opt="${i}">${esc(o)}${notes?.[i] ? `<small class="opt-note">${esc(notes[i])}</small>` : ""}${card.options.length && i === def ? `<small class="opt-note">por defecto</small>` : ""}</button>`).join("")}</div>` +
    // "Solo lo importante pausa": la carta dice qué se elige solo y hasta cuándo se puede cambiar.
    (card.options.length && def !== undefined && vence !== undefined ? `<p class="card-default">${esc(defaultLine(card.options[def] ?? card.options[0], vence))}</p>` : "") +
    (au !== undefined ? autonomiaPie(au) : "");
  el.querySelector(".person")?.addEventListener("click", onPerson);
  const why = el.querySelector<HTMLButtonElement>(".card-why");
  why?.addEventListener("click", () => {
    const cause = el.querySelector<HTMLElement>(".card-cause")!;
    cause.hidden = !cause.hidden;
    why.setAttribute("aria-expanded", String(!cause.hidden));
    why.textContent = cause.hidden ? "¿Por qué?" : "Ocultar la causa";
  });
  el.querySelectorAll<HTMLButtonElement>("[data-opt]").forEach((b) => b.addEventListener("click", () => onChoose(Number(b.dataset.opt))));
}

/**
 * "Magia y dioses", MD5: la franja de las cartas de un dios (`source` "dios:…") con su tinta, la misma del panel 🗿 y
 * de la vista 3D, y su nombre; las de lo arcano ("magia:…"), la franja azul de lo arcano.
 */
function arcanoBand(source: string | undefined, dios: string | undefined): string {
  if (source?.startsWith("dios:") && dios) {
    const c = TINTAS_DIOS[tintaDe(dios)];
    return `<p class="arcano-band" style="border-color:${c};color:${c}">🗿 ${esc(dios)}</p>`;
  }
  if (source?.startsWith("magia:")) return `<p class="arcano-band magia">✶ Lo arcano</p>`;
  return "";
}
