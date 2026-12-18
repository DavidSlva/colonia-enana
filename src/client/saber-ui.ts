/**
 * Interfaz de la fase 5, el saber: panel "Saber" (líneas de indagación como cartas grandes, lo sabido con su riesgo,
 * lo olvidado), elegir quién indaga (por chance), elegir a quién enseñar, saberes en la ficha y avisos de Pendientes.
 * Solo funciones puras que arman HTML o listas; los datos llegan del worker (protocol.ts: SaberData) y main.ts decide
 * qué hacer al tocar. Decisión del 2026-12-18 en docs/decisiones.md ("Interfaz de la fase 5: saber, medidores y era").
 */
import type { Dominio } from "../core/saber/api";
import type { SaberData, SaberUI, LineaUI, Candidate, PendingItem, ColonistSummary, PersonMsg } from "../core/protocol";
import { esc } from "./colony-ui";

/** Estados del contrato (SaberEstado es `const enum` en el núcleo; aquí sus valores). */
const SABIDO = 2;
const OLVIDADO = 3;

/** Dominio: ícono + palabra (se distingue sin color). */
export const DOMINIO: Record<Dominio, { icon: string; label: string }> = {
  subsistencia: { icon: "🌾", label: "Subsistencia" },
  materiales: { icon: "🪨", label: "Materiales" },
  energia: { icon: "🔥", label: "Energía" },
  construccion: { icon: "🧱", label: "Construcción" },
  salud: { icon: "🌿", label: "Salud" },
  transporte: { icon: "🛷", label: "Transporte" },
  guerra: { icon: "🗡", label: "Guerra" },
  instituciones: { icon: "⚖", label: "Instituciones" },
  pensamiento: { icon: "💭", label: "Pensamiento" },
};
const dom = (d: Dominio) => DOMINIO[d] ?? { icon: "•", label: String(d) };

/** Riesgo de perder un saber: forma + palabra (● seguro, ◐ frágil, ⚠ en peligro). */
export const RIESGO = [
  { icon: "●", label: "Seguro", cls: "r0" },
  { icon: "◐", label: "Frágil", cls: "r1" },
  { icon: "⚠", label: "En peligro", cls: "r2" },
] as const;

/** Oficio que más ayuda a indagar cada dominio (cuando el núcleo no da su propia lista de candidatos). */
export const DOMINIO_OFICIO: Record<Dominio, string> = {
  subsistencia: "agricultura",
  materiales: "artesania",
  energia: "artesania",
  construccion: "construccion",
  salud: "medicina",
  transporte: "construccion",
  guerra: "combate",
  instituciones: "social",
  pensamiento: "social",
};

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

const count = (s: SaberUI) => (s.carrierCount ?? s.carriers.length) + (s.learnerCount ?? s.learners.length);

/** Lo sabido, de lo más frágil a lo más seguro (a igual riesgo, menos portadores primero), y lo olvidado aparte. */
export function sortKnown(known: readonly SaberUI[]): { sabido: SaberUI[]; olvidado: SaberUI[] } {
  const sabido = known
    .filter((s) => s.state !== OLVIDADO)
    .sort((a, b) => b.risk - a.risk || count(a) - count(b) || a.name.localeCompare(b.name));
  const olvidado = known.filter((s) => s.state === OLVIDADO).sort((a, b) => a.name.localeCompare(b.name));
  return { sabido, olvidado };
}

/** Frase del riesgo: la del núcleo, o una armada con los portadores ("Solo lo sabe Hilda."). */
export function riskPhrase(s: SaberUI): string {
  if (s.riskText) return s.riskText;
  const n = s.carrierCount ?? s.carriers.length;
  if (n === 0) return "Nadie lo domina: se perderá si nadie lo aprende.";
  if (n === 1) return `Solo lo sabe ${s.carriers[0].name}.`;
  if (s.risk === 1) return `Lo saben ${s.carriers.map((c) => c.name).join(" y ")}.`;
  return `Lo saben ${n} enanos.`;
}

/** Línea de indagación como carta grande: nombre, por qué, progreso, quién y su chance, riesgo. */
export function lineCardHtml(l: LineaUI, isNew = false): string {
  const d = dom(l.domain);
  const pct = Math.max(0, Math.min(100, Math.round(l.progress)));
  const nobody = !l.assigned;
  let h = `<article class="linea${nobody ? " sin-nadie" : ""}${l.recovery ? " recuerdo" : ""}" data-line="${esc(l.id)}">`;
  const tags = (isNew ? `<span class="tag nueva">✦ Nueva</span>` : "") + (l.recovery ? `<span class="tag">↺ Recuerdo</span>` : "") + (l.rare ? `<span class="tag rara">◆ Rara</span>` : "");
  h += `<header><span class="dom">${d.icon} ${esc(d.label)}</span>${tags ? `<span class="tags">${tags}</span>` : ""}</header>`;
  h += `<h3>${esc(l.name)}</h3>`;
  if (l.why) h += `<p class="why">${esc(l.why)}</p>`;
  h += `<div class="lprog" role="img" aria-label="Progreso ${pct} %"><i style="width:${pct}%"></i></div>`;
  h += `<p class="lmeta"><b>${pct} %</b>${l.etaDays !== null && l.assigned ? ` · ~${l.etaDays} ${plural(l.etaDays, "día", "días")}` : nobody ? " · detenida" : ""}</p>`;
  if (l.text) h += `<p class="ltext">Si sale: ${esc(l.text)}</p>`;
  if (l.risk) h += `<p class="lrisk">⚠ ${esc(l.risk)}</p>`;
  h += nobody
    ? `<button class="assign none" data-assign="${esc(l.id)}">＋ Nadie indaga: elegir quién</button>`
    : `<button class="assign" data-assign="${esc(l.id)}"><span>👤 <b>${esc(l.assigned!.name)}</b>${l.assigned!.note ? ` · ${esc(l.assigned!.note)}` : ""}</span><i aria-hidden="true">›</i></button>`;
  return h + `</article>`;
}

/** Un saber de la lista: riesgo bien visible, portadores (abren su ficha), aprendices y "Enseñar" si es frágil. */
export function knownHtml(s: SaberUI): string {
  const d = dom(s.domain);
  const r = RIESGO[s.risk] ?? RIESGO[0];
  let h = `<li class="saber ${r.cls}" data-saber="${esc(s.id)}">`;
  h += `<div class="sh"><span class="rk">${r.icon} ${r.label}</span><b>${esc(s.name)}</b><span class="dom" title="${esc(d.label)}">${d.icon}</span></div>`;
  if (s.risk > 0) h += `<p class="rt">${esc(riskPhrase(s))}</p>`;
  if (s.text) h += `<p class="st">${esc(s.text)}</p>`;
  if (s.risk > 0 && s.lossText) h += `<p class="st loss">Si se pierde: ${esc(s.lossText)}</p>`;
  const people: string[] = s.carriers.map((c, i) => {
    const a = s.carrierAgents?.[i] ?? -1;
    const label = `${esc(c.name)}${c.age !== undefined ? ` (${c.age})` : ""}${c.teacher ? " 🧑‍🏫" : ""}`;
    return a >= 0 ? `<button class="link who" data-agent="${a}">${label}</button>` : `<span class="who">${label}</span>`;
  });
  const moreC = (s.carrierCount ?? s.carriers.length) - s.carriers.length;
  if (moreC > 0) people.push(`<span class="who more">y ${moreC} más</span>`);
  if (people.length) h += `<p class="carriers"><span class="fk">Lo saben</span> ${people.join(" ")}</p>`;
  if (s.learners.length)
    h += `<p class="carriers"><span class="fk">Aprenden</span> ${s.learners
      .map((l, i) => {
        const a = s.learnerAgents?.[i] ?? -1;
        const label = `${esc(l.name)} ${Math.round(l.pct)} %`;
        return a >= 0 ? `<button class="link who" data-agent="${a}">${label}</button>` : `<span class="who">${label}</span>`;
      })
      .join(" ")}</p>`;
  if (s.risk > 0 && s.carriers.length) h += `<button class="teach" data-teach="${esc(s.id)}">🧑‍🏫 Que lo enseñe a alguien</button>`;
  return h + `</li>`;
}

/** Lo olvidado, apagado, con "se puede recuperar" (y si ya hay una línea para recordarlo). */
export function forgottenHtml(s: SaberUI, lines: readonly LineaUI[]): string {
  const d = dom(s.domain);
  const line = lines.find((l) => l.id === s.id);
  return (
    `<li class="saber olvidado" data-saber="${esc(s.id)}"><div class="sh"><span class="rk">✝ Olvidado</span><b>${esc(s.name)}</b><span class="dom">${d.icon}</span></div>` +
    `<p class="st">${line ? "↺ Ya hay una línea para recordarlo (arriba)." : "Se puede recuperar: volverá como línea, más fácil que la primera vez."}</p></li>`
  );
}

/** Cuerpo del panel Saber. */
export function saberPanelHtml(data: SaberData | null, newLines: ReadonlySet<string> = new Set()): string {
  if (!data) return `<p class="empty">La colonia todavía no indaga nada.</p>`;
  const { sabido, olvidado } = sortKnown(data.known);
  let h = `<h3 class="sec">💭 Indagando <small>${data.lines.length}</small></h3>`;
  h += data.lines.length
    ? `<p class="hint">Toca quién indaga para cambiarlo. Sin nadie, la línea no avanza.</p><div class="lineas">${data.lines.map((l) => lineCardHtml(l, newLines.has(l.id))).join("")}</div>`
    : `<p class="empty">Ninguna idea abierta por ahora. Las líneas nacen de lo que la colonia vive y hace.</p>`;
  const danger = sabido.filter((s) => s.risk === 2).length;
  h += `<h3 class="sec">📚 Lo que sabemos <small>${sabido.length}${danger ? ` · <span class="r2t">⚠ ${danger} en peligro</span>` : ""}</small></h3>`;
  h += sabido.length ? `<ul class="saberes">${sabido.map(knownHtml).join("")}</ul>` : `<p class="empty">Aún nada propio.</p>`;
  if (olvidado.length) {
    h += `<h3 class="sec">✝ Olvidado <small>${olvidado.length}</small></h3>`;
    h += `<ul class="saberes">${olvidado.map((s) => forgottenHtml(s, data.lines)).join("")}</ul>`;
  }
  return h;
}

// --- Elegir quién indaga ---

export interface CandidateInput {
  agent: number;
  name: string;
  /** Niveles por oficio (nombre de SKILLS → nivel 0..20). */
  skills: Record<string, number>;
  /** Etiquetas de rasgos ("Curiosa", "Tozudo"…). */
  traits: string[];
  /** Nombre de la línea que ya indaga, si alguna. */
  busy?: string;
}

const SKILL_WORD: Record<string, string> = {
  mineria: "Minería", agricultura: "Agricultura", construccion: "Construcción", cocina: "Cocina",
  artesania: "Artesanía", combate: "Combate", social: "Trato", medicina: "Medicina",
};

/**
 * Orden de respaldo cuando el núcleo no da candidatos: el oficio del dominio (nivel × 4) y la curiosidad (+25);
 * un rasgo cerrado ("tradicional", "tozudo") resta. Devuelve de más a menos chance.
 */
export function rankCandidates(people: readonly CandidateInput[], domain: Dominio): Candidate[] {
  const skill = DOMINIO_OFICIO[domain] ?? "social";
  return people
    .map((p) => {
      const lvl = p.skills[skill] ?? 0;
      const curious = p.traits.find((t) => /curios|inventiv|creativ/i.test(t));
      const closed = p.traits.find((t) => /tradicional|tozud|testarud/i.test(t));
      const chance = Math.max(0, Math.min(100, 10 + lvl * 4 + (curious ? 25 : 0) - (closed ? 15 : 0)));
      const note = [`${SKILL_WORD[skill] ?? skill} ${lvl}`, curious?.toLowerCase(), closed?.toLowerCase()].filter(Boolean).join(" · ");
      const c: Candidate = { agent: p.agent, name: p.name, chance, note };
      if (p.busy) c.busy = p.busy;
      return c;
    })
    .sort((a, b) => b.chance - a.chance || a.name.localeCompare(b.name));
}

/**
 * Sugeridos del núcleo (LineaView.candidates, hasta 3, ya ordenados) como candidatos: la chance sale de los días
 * estimados (el más rápido = 100). Null si el núcleo no los da.
 */
export function lineCandidates(line: LineaUI): Candidate[] | null {
  const cs = line.candidates;
  if (!cs) return null;
  const best = Math.max(1, Math.min(...cs.map((c) => c.etaDays || 1)));
  return cs.map((c) => ({ agent: c.id, name: c.name, note: c.note, etaDays: c.etaDays, chance: Math.round((100 * best) / Math.max(1, c.etaDays)) }));
}

/**
 * Lista completa: primero los sugeridos del núcleo (con sus días), después el resto por el orden de respaldo, sin
 * repetir, sin el asignado actual y siempre por debajo de los sugeridos.
 */
export function mergeCandidates(core: readonly Candidate[], rest: readonly Candidate[], exclude: number): Candidate[] {
  const seen = new Set(core.map((c) => c.agent));
  seen.add(exclude);
  const floor = core.length ? Math.min(...core.map((c) => c.chance)) : 101;
  const tail = rest.filter((c) => !seen.has(c.agent)).map((c) => ({ ...c, chance: Math.min(c.chance, floor - 1) }));
  return [...core.filter((c) => c.agent !== exclude), ...tail];
}

/** Palabra de la chance (forma + palabra: ●●● buena, ●●○ regular, ●○○ poca). */
export function chanceWord(chance: number): string {
  return chance >= 55 ? "●●● buena" : chance >= 30 ? "●●○ regular" : "●○○ poca";
}

/** Lista corta para elegir quién indaga una línea (CANDIDATES_SHOWN primero; "Ver más" el resto). */
export const CANDIDATES_SHOWN = 6;
export function candidatesHtml(line: LineaUI, list: readonly Candidate[] | null, all = false): string {
  let h = `<button class="back" data-back="1">‹ Volver</button>`;
  h += `<h3 class="pick-title">¿Quién indaga <b>${esc(line.name)}</b>?</h3>`;
  h += `<p class="hint">Primero los de mejor chance, con los días que tardarían. Quien indaga deja otros trabajos.</p>`;
  if (!list) return h + `<p class="empty">Buscando…</p>`;
  if (!list.length) return h + `<p class="empty">No hay nadie libre que pueda indagar.</p>`;
  const cur = line.assignedAgent ?? -1;
  const shown = all ? list : list.slice(0, CANDIDATES_SHOWN);
  h += `<div class="cands">`;
  // El asignado actual va primero, marcado (el núcleo no lo incluye entre los sugeridos).
  if (cur >= 0 && line.assigned && !shown.some((c) => c.agent === cur))
    h += `<button class="cand on" data-cand="${cur}"><span class="cn"><b>${esc(line.assigned.name)}</b> ✓ indaga esto<small>${esc(line.assigned.note)}</small></span><span class="cc">${line.etaDays !== null ? `~${line.etaDays} ${plural(line.etaDays, "día", "días")}` : ""}</span></button>`;
  for (const c of shown) {
    const on = c.agent === cur;
    h += `<button class="cand${on ? " on" : ""}" data-cand="${c.agent}"><span class="cn"><b>${esc(c.name)}</b>${on ? " ✓ indaga esto" : ""}<small>${esc(c.note)}${c.busy && !on ? ` · deja «${esc(c.busy)}»` : ""}</small></span><span class="cc">${c.etaDays !== undefined ? `~${c.etaDays} ${plural(c.etaDays, "día", "días")}` : chanceWord(Math.max(0, c.chance))}</span></button>`;
  }
  h += `</div>`;
  if (!all && list.length > shown.length) h += `<button class="more" data-more="1">Ver ${list.length - shown.length} más</button>`;
  if (cur >= 0) h += `<button class="cand stop" data-cand="-1"><span class="cn"><b>Nadie</b><small>La línea queda detenida</small></span></button>`;
  return h;
}

// --- Enseñar ---

/** Quién puede aprender un saber: vivos no niños que no lo saben ni lo aprenden, los más jóvenes primero (lo guardan más años). */
export function learnerOptions(s: SaberUI, colonists: readonly ColonistSummary[]): ColonistSummary[] {
  const taken = new Set([...(s.carrierAgents ?? []), ...(s.learnerAgents ?? [])]);
  const names = new Set([...s.carriers.map((c) => c.name), ...s.learners.map((l) => l.name)]);
  return colonists
    .filter((c) => !c.dead && c.stage !== 0 && !taken.has(c.agent) && !names.has(c.name))
    .sort((a, b) => (a.age ?? 99) - (b.age ?? 99) || a.name.localeCompare(b.name));
}

/** Maestro para la orden: el primer portador que puede enseñar (o el primero). */
export function teacherOf(s: SaberUI): number {
  const i = Math.max(0, s.carriers.findIndex((c) => c.teacher));
  return s.carrierAgents?.[i] ?? -1;
}

export function learnersHtml(s: SaberUI, list: readonly ColonistSummary[]): string {
  const t = s.carriers[Math.max(0, s.carriers.findIndex((c) => c.teacher))];
  let h = `<button class="back" data-back="1">‹ Volver</button>`;
  h += `<h3 class="pick-title">¿A quién le enseña ${esc(t?.name ?? "")} <b>${esc(s.name)}</b>?</h3>`;
  h += `<p class="hint">Los más jóvenes primero: lo guardarán más años.</p>`;
  if (!list.length) return h + `<p class="empty">No queda nadie que pueda aprenderlo.</p>`;
  h += `<div class="cands">`;
  for (const c of list.slice(0, 10))
    h += `<button class="cand" data-learner="${c.agent}"><span class="cn"><b>${esc(c.name)}</b><small>${c.age !== undefined ? `${c.age} ${plural(c.age, "año", "años")}` : ""}${c.task ? ` · ${esc(c.task)}` : ""}</small></span></button>`;
  return h + `</div>`;
}

// --- Ficha, botón y Pendientes ---

/** Saberes que porta o aprende un colono (para su ficha). */
export function personSaberes(data: SaberData | null, agent: number): NonNullable<PersonMsg["saberes"]> {
  if (!data) return [];
  const out: NonNullable<PersonMsg["saberes"]> = [];
  for (const s of data.known) {
    if (s.state === OLVIDADO) continue;
    const ci = (s.carrierAgents ?? []).indexOf(agent);
    if (ci >= 0) out.push({ id: s.id, name: s.name, role: "porta", only: s.carriers.length === 1, risk: s.risk });
    const li = (s.learnerAgents ?? []).indexOf(agent);
    if (li >= 0) out.push({ id: s.id, name: s.name, role: "aprende", pct: Math.round(s.learners[li].pct), only: false, risk: s.risk });
  }
  return out.sort((a, b) => Number(b.only) - Number(a.only) || b.risk - a.risk || a.name.localeCompare(b.name));
}

export function personSaberesHtml(list: NonNullable<PersonMsg["saberes"]>): string {
  if (!list.length) return "";
  const items = list.map((s) => {
    if (s.role === "aprende") return `<li><span>📖 ${esc(s.name)}</span><small>aprende · ${s.pct ?? 0} %</small></li>`;
    const r = RIESGO[s.risk] ?? RIESGO[0];
    return `<li class="${r.cls}"><span>📚 ${esc(s.name)}</span><small>${s.only ? "⚠ nadie más lo sabe" : `${r.icon} ${r.label.toLowerCase()}`}</small></li>`;
  });
  return `<h4>Saberes</h4><ul class="psaberes">${items.join("")}</ul>`;
}

/** Número y tono del botón Saber: saberes en peligro (rojo) o líneas sin nadie (ámbar). */
export function saberBadge(data: SaberData | null): { n: number; tone: "" | "warn" | "danger" } {
  if (!data) return { n: 0, tone: "" };
  const danger = data.known.filter((s) => s.state !== OLVIDADO && s.risk === 2).length;
  if (danger) return { n: danger, tone: "danger" };
  const idle = data.lines.filter((l) => !l.assigned).length;
  return idle ? { n: idle, tone: "warn" } : { n: 0, tone: "" };
}

/** Avisos para Pendientes: un saber en peligro (rango 6) y líneas sin nadie asignado (rango 7). */
export function saberPending(data: SaberData | null): PendingItem[] {
  if (!data) return [];
  const out: PendingItem[] = [];
  const danger = sortKnown(data.known).sabido.filter((s) => s.risk === 2);
  if (danger.length === 1) out.push({ rank: 6, key: `sp:${danger[0].id}`, icon: "🕯", text: `${danger[0].name}: ${riskPhrase(danger[0])}`, action: { kind: "saber" } });
  else if (danger.length > 1) out.push({ rank: 6, key: "sp", icon: "🕯", text: `${danger.length} saberes en peligro de perderse`, action: { kind: "saber" } });
  const idle = data.lines.filter((l) => !l.assigned);
  if (idle.length === 1) out.push({ rank: 7, key: `sl:${idle[0].id}`, icon: "💭", text: `Nadie indaga «${idle[0].name}»`, action: { kind: "saber", line: idle[0].id } });
  else if (idle.length > 1) out.push({ rank: 7, key: "sl", icon: "💭", text: `${idle.length} ideas sin nadie que las indague`, action: { kind: "saber" } });
  return out;
}

/** Cambios para avisar al jugador: descubrimientos nuevos y saberes perdidos (por id, entre dos vistas). */
export function saberChanges(prev: SaberData | null, next: SaberData | null): { found: SaberUI[]; lost: SaberUI[] } {
  if (!prev || !next) return { found: [], lost: [] };
  const before = new Map(prev.known.map((s) => [s.id, s.state]));
  const found: SaberUI[] = [];
  const lost: SaberUI[] = [];
  for (const s of next.known) {
    const was = before.get(s.id);
    if (s.state === SABIDO && was !== SABIDO) found.push(s);
    else if (s.state === OLVIDADO && was === SABIDO) lost.push(s);
  }
  return { found, lost };
}

/** Líneas que el jugador todavía no vio en el panel (las nuevas no van al registro: se marcan aquí). */
export function unseenLines(data: SaberData | null, seen: ReadonlySet<string>): string[] {
  return data ? data.lines.filter((l) => !seen.has(l.id)).map((l) => l.id) : [];
}
