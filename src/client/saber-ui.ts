/**
 * Interfaz de la fase 5, el saber: panel "Saber" (líneas de indagación como cartas grandes, lo sabido con su riesgo,
 * lo olvidado), elegir quién indaga (lista del núcleo, por velocidad), elegir a quién enseñar, saberes en la ficha y avisos de Pendientes.
 * Solo funciones puras que arman HTML o listas; los datos llegan del worker (protocol.ts: SaberData) y main.ts decide
 * qué hacer al tocar. Decisión del 2026-12-18 en docs/decisiones.md ("Interfaz de la fase 5: saber, medidores y era").
 */
import type { Dominio } from "../core/saber/api";
import type { SaberData, SaberUI, LineaUI, Candidate, PendingItem, ColonistSummary, PersonMsg, NovedadMsg } from "../core/protocol";
import { NOVEDADES } from "../content/vista";
import { formatDate } from "../core/calendar";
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

/**
 * Chance en una sola escala (REV5-11): la nota del núcleo termina en un veredicto ("Medicina 2: puede"); aquí pasa a
 * puntos y palabra ("Medicina 2 · ●●○ regular"). Una nota sin veredicto conocido queda igual.
 */
const VERDICT: Record<string, string> = { "buena mano": "●●● buena", puede: "●●○ regular", "le cuesta": "●○○ poca", "le falta oficio": "○○○ le falta oficio" };
export function chanceNote(note: string): string {
  const m = /^(.*?):\s*(buena mano|puede|le cuesta|le falta oficio)$/.exec(note);
  return m ? `${m[1]} · ${VERDICT[m[2]]}` : note;
}

/** Días estimados sin nadie asignado (el núcleo puede mandarlos como `idleEtaDays`; si no, null). */
export function idleEta(l: LineaUI): number | null {
  const v = (l as LineaUI & { idleEtaDays?: number | null }).idleEtaDays;
  return typeof v === "number" && v > 0 ? v : null;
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
  // REV5-05: sin nadie, la línea avanza despacio (quien tuvo la idea, en sus ratos libres); no está detenida.
  const slow = idleEta(l);
  h += `<p class="lmeta"><b>${pct} %</b>${l.etaDays !== null && l.assigned ? ` · ~${l.etaDays} ${plural(l.etaDays, "día", "días")}` : nobody ? ` · despacio${slow !== null ? ` (~${slow} ${plural(slow, "día", "días")})` : ""}` : ""}</p>`;
  if (l.text) h += `<p class="ltext">Si sale: ${esc(l.text)}</p>`;
  if (l.risk) h += `<p class="lrisk">⚠ ${esc(l.risk)}</p>`;
  h += nobody
    ? `<button class="assign none" data-assign="${esc(l.id)}">＋ Nadie indaga: elegir quién</button>`
    : `<button class="assign" data-assign="${esc(l.id)}"><span>👤 <b>${esc(l.assigned!.name)}</b>${l.assigned!.note ? ` · ${esc(chanceNote(l.assigned!.note))}` : ""}</span><i aria-hidden="true">›</i></button>`;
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
  if (s.falta) h += `<p class="st pf">⏳ ${esc(s.falta)}</p>`;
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

/** Cuántas novedades se muestran arriba del panel. */
export const NOVEDADES_SHOWN = 4;

/** ¿Hay novedades que ya salieron y el jugador no vio? (`visto`: el tick de la última que vio). */
export function novedadesSinVer(data: SaberData | null, visto: number): boolean {
  return !!data?.novedades?.some((n) => !n.espera && n.tick > visto);
}

/** El tick de la novedad más nueva que ya salió (para marcarlas vistas al abrir el panel). */
export function novedadMasNueva(data: SaberData | null): number {
  let t = -1;
  for (const n of data?.novedades ?? []) if (!n.espera) t = Math.max(t, n.tick);
  return t;
}

/**
 * Fase 6e, tajada 3: Novedades (regla 8 de "Descubrimientos que se ven"): las primeras veces de la colonia, la más nueva
 * arriba, con "Ver"; las que esperan su día (sale una por día) dicen "llega pronto". `visto`: marca "✦" en las nuevas.
 */
export function novedadesHtml(list: readonly NovedadMsg[] | undefined, visto = Infinity): string {
  if (!list?.length) return "";
  let h = `<h3 class="sec">${NOVEDADES.titulo}</h3><ul class="novedades">`;
  for (const n of list.slice(0, NOVEDADES_SHOWN)) {
    const nueva = !n.espera && n.tick > visto;
    h += `<li class="novedad${n.espera ? " espera" : ""}${nueva ? " nueva" : ""}"><span class="nt"><small>${nueva ? "✦ " : ""}${esc(n.name)} · ${n.espera ? NOVEDADES.espera : esc(formatDate(n.tick))}</small>${esc(n.text)}</span>`;
    h += `<button type="button" class="nov-ver" data-nov="${n.x},${n.y},${n.z}">Ver</button></li>`;
  }
  return h + `</ul>`;
}

/** Cuerpo del panel Saber. */
export function saberPanelHtml(data: SaberData | null, newLines: ReadonlySet<string> = new Set(), visto = Infinity): string {
  if (!data) return `<p class="empty">La colonia todavía no indaga nada.</p>`;
  const { sabido, olvidado } = sortKnown(data.known);
  // Fase 6e: el Libro de inventos (vista-ui.ts), arriba de todo; debajo, las Novedades (tajada 3).
  const n = data.libro?.length ?? 0;
  let h = n ? `<button type="button" class="libro-btn" data-libro="1">📖 Libro de inventos <small>${n} ${n === 1 ? "página" : "páginas"}</small><i aria-hidden="true">›</i></button>` : "";
  h += novedadesHtml(data.novedades, visto);
  h += `<h3 class="sec">💭 Indagando <small>${data.lines.length}</small></h3>`;
  h += data.lines.length
    ? `<p class="hint">Cada idea es una <b>línea de indagación</b>: si sale, la colonia sabe algo nuevo. Sin nadie, avanza despacio (quien tuvo la idea, en sus ratos libres). Quien indaga la saca antes y deja otros trabajos.</p><div class="lineas">${data.lines.map((l) => lineCardHtml(l, newLines.has(l.id))).join("")}</div>`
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

/** Lista corta para elegir quién indaga una línea (CANDIDATES_SHOWN primero; "Ver más" el resto). */
export const CANDIDATES_SHOWN = 6;
export function candidatesHtml(line: LineaUI, list: readonly Candidate[] | null, all = false): string {
  let h = `<button class="back" data-back="1">‹ Volver</button>`;
  h += `<h3 class="pick-title">¿Quién indaga <b>${esc(line.name)}</b>?</h3>`;
  h += `<p class="hint">Primero los más rápidos, con los días que tardarían. Quien indaga deja otros trabajos.</p>`;
  if (!list) return h + `<p class="empty">Buscando…</p>`;
  if (!list.length) return h + `<p class="empty">No hay nadie libre que pueda indagar.</p>`;
  const cur = line.assignedAgent ?? -1;
  const shown = all ? list : list.slice(0, CANDIDATES_SHOWN);
  h += `<div class="cands">`;
  // El asignado actual va primero, marcado (el núcleo no lo incluye en la lista).
  if (cur >= 0 && line.assigned && !shown.some((c) => c.agent === cur))
    h += `<button class="cand on" data-cand="${cur}"><span class="cn"><b>${esc(line.assigned.name)}</b> ✓ indaga esto<small>${esc(chanceNote(line.assigned.note))}</small></span><span class="cc">${line.etaDays !== null ? `~${line.etaDays} ${plural(line.etaDays, "día", "días")}` : ""}</span></button>`;
  for (const c of shown) {
    const on = c.agent === cur;
    h += `<button class="cand${on ? " on" : ""}" data-cand="${c.agent}"><span class="cn"><b>${esc(c.name)}</b>${on ? " ✓ indaga esto" : ""}<small>${esc(chanceNote(c.note))}${c.busy && !on ? ` · deja «${esc(c.busy)}»` : ""}</small></span><span class="cc">~${c.etaDays} ${plural(c.etaDays, "día", "días")}</span></button>`;
  }
  h += `</div>`;
  if (!all && list.length > shown.length) h += `<button class="more" data-more="1">Ver ${list.length - shown.length} más</button>`;
  if (cur >= 0) h += `<button class="cand stop" data-cand="-1"><span class="cn"><b>Nadie</b><small>Avanza despacio, en los ratos libres de quien tuvo la idea</small></span></button>`;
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

/** Las ideas sin nadie no van a Pendientes antes de este día: los primeros días mandan la llegada y el encargo (REV5-14). */
export const SABER_IDLE_FROM_DAY = 10;

/** Avisos para Pendientes: un saber en peligro (rango 6) y líneas sin nadie asignado (rango 7, desde el día 10). */
export function saberPending(data: SaberData | null, day?: number): PendingItem[] {
  if (!data) return [];
  const out: PendingItem[] = [];
  const danger = sortKnown(data.known).sabido.filter((s) => s.risk === 2);
  if (danger.length === 1) out.push({ rank: 6, key: `sp:${danger[0].id}`, icon: "🕯", text: `${danger[0].name}: ${riskPhrase(danger[0])}`, action: { kind: "saber" } });
  else if (danger.length > 1) out.push({ rank: 6, key: "sp", icon: "🕯", text: `${danger.length} saberes en peligro de perderse`, action: { kind: "saber" } });
  const idle = day !== undefined && day < SABER_IDLE_FROM_DAY ? [] : data.lines.filter((l) => !l.assigned);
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
