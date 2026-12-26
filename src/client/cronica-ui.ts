/**
 * Lector de la historia de la colonia (fase 6, decisión "Interfaz de la fase 6: leer la historia").
 * Solo arma HTML a partir de las vistas del contrato (src/core/cronica/api.ts); main.ts decide qué hacer al tocar.
 * Lo puro (párrafos con referencias, paginado, filtros, marcador) se prueba en cronica-ui.test.ts.
 */
import { HechoTipo, type BiografiaView, type CapituloView, type ConsultaHechos, type HechoView, type MitoView, type Parrafo, type Ref, type RelatoView } from "../core/cronica/api";
import { dateOf, SEASONS } from "../core/calendar";
import { esc } from "./colony-ui";
import type { CronicaReq } from "../core/protocol";

// --- Párrafos con referencias tocables ---

/**
 * Referencias válidas de un párrafo, en orden y sin solaparse: se descartan las que se salen del texto, las vacías y
 * las que pisan a otra anterior (la crónica no debería mandarlas, pero la pantalla no se rompe si llegan).
 */
export function cleanRefs(text: string, refs: readonly Ref[]): Ref[] {
  const out: Ref[] = [];
  let end = 0;
  for (const r of [...refs].sort((a, b) => a.at - b.at || b.len - a.len)) {
    if (!(r.len > 0) || r.at < end || r.at < 0 || r.at + r.len > text.length) continue;
    out.push(r);
    end = r.at + r.len;
  }
  return out;
}

const REF_ICON: Partial<Record<Ref["kind"], string>> = { saber: "💭" };

/** Un párrafo en HTML: el texto escapado y cada referencia como botón (`data-ref`, `data-id`, `data-gloss`). */
export function parrafoHtml(p: Parrafo, tag = "p", cls = ""): string {
  const refs = cleanRefs(p.text, p.refs ?? []);
  let h = "";
  let pos = 0;
  for (const r of refs) {
    h += esc(p.text.slice(pos, r.at));
    const label = p.text.slice(r.at, r.at + r.len);
    const gloss = r.gloss ? ` data-gloss="${esc(r.gloss)}"` : "";
    const icon = REF_ICON[r.kind] ? `<span aria-hidden="true">${REF_ICON[r.kind]}</span>` : "";
    h += `<button class="ref r-${r.kind}" data-ref="${r.kind}" data-id="${esc(r.id)}"${gloss}>${icon}${esc(label)}</button>`;
    pos = r.at + r.len;
  }
  h += esc(p.text.slice(pos));
  return `<${tag}${cls ? ` class="${cls}"` : ""}${p.tick !== undefined ? ` data-tick="${p.tick}"` : ""}>${h}</${tag}>`;
}

/** Alto y ancho mínimos del área de toque de una referencia (px). */
export const REF_HIT = 44;

/**
 * REV6-12: la referencia que recibe un toque en (x, y). Cada referencia (cada renglón suyo, si se parte) tiene un área
 * de al menos REF_HIT × REF_HIT centrada en su texto; si dos se pisan (renglones juntos), gana la más cercana al toque.
 * Así el renglón no cambia y ningún toque cae en la del renglón de al lado.
 */
export function refNear(root: ParentNode, x: number, y: number, size = REF_HIT): HTMLElement | null {
  let best: HTMLElement | null = null;
  let bestD = Infinity;
  root.querySelectorAll<HTMLElement>("[data-ref]").forEach((el) => {
    for (const r of Array.from(el.getClientRects())) {
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const ax = Math.abs(x - cx);
      const ay = Math.abs(y - cy);
      if (ax > Math.max(r.width, size) / 2 || ay > Math.max(r.height, size) / 2) continue;
      const dx = Math.max(0, ax - r.width / 2);
      const dy = Math.max(0, ay - r.height / 2);
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = el;
      }
    }
  });
  return best;
}

/**
 * La referencia de un toque dentro de `root`, o null: si se tocó otro botón (filtros, plegables, enlaces) no se roba
 * el toque; si se tocó una referencia o el texto, gana la referencia más cercana.
 */
export function refFromTap(root: ParentNode, e: MouseEvent): HTMLElement | null {
  const t = e.target as HTMLElement | null;
  if (t?.closest?.("#gloss")) return null;
  const other = t?.closest?.("button, summary, a, input, select, label");
  if (other && !(other as HTMLElement).dataset?.ref) return null;
  const el = refNear(root, e.clientX, e.clientY);
  if (el) {
    el.classList.add("hit");
    setTimeout(() => el.classList.remove("hit"), 180);
  }
  return el;
}

// --- Fechas y años ---

export function yearOf(tick: number): number {
  return dateOf(Math.max(0, tick)).year;
}

/** "Año 2", "Años 1–3", "Año 4 · sigue" para el índice. */
export function yearsLabel(c: Pick<CapituloView, "fromTick" | "toTick">): string {
  const a = yearOf(c.fromTick);
  if (c.toTick === null) return `Desde el año ${a} · sigue`;
  const b = yearOf(c.toTick);
  return a === b ? `Año ${a}` : `Años ${a}–${b}`;
}

function seasonTitle(tick: number): string {
  const d = dateOf(Math.max(0, tick));
  const s = `${SEASONS[d.season]} del año ${d.year}`;
  return s[0].toUpperCase() + s.slice(1);
}

// --- Marcador ("Seguir leyendo") ---

export interface Marcador {
  chapter: number;
  /** Párrafo que estaba arriba de la pantalla. */
  para: number;
}

export function parseMarcador(raw: string | null): Marcador | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<Marcador>;
    if (typeof o.chapter === "number" && Number.isFinite(o.chapter)) return { chapter: o.chapter, para: Math.max(0, Number(o.para) | 0) };
  } catch {
    /* marcador dañado: se empieza del principio */
  }
  return null;
}

/** Índice del primer párrafo visible: el primero cuyo borde de abajo pasa la parte de arriba de la vista. */
export function firstVisible(bottoms: readonly number[], top: number): number {
  for (let i = 0; i < bottoms.length; i++) if (bottoms[i] > top + 8) return i;
  return Math.max(0, bottoms.length - 1);
}

// --- Índice de capítulos ---

export function indiceHtml(chapters: readonly CapituloView[], mark: Marcador | null): string {
  if (!chapters.length) return `<p class="empty">Todavía no hay nada que contar. La historia empieza al fundar la colonia.</p>`;
  const marked = mark && chapters.find((c) => c.id === mark.chapter);
  const cont = marked
    ? `<button class="rd-continue" data-chapter="${marked.id}" data-para="${mark!.para}"><span>🔖 Seguir leyendo</span><small>${esc(marked.title)}</small></button>`
    : `<button class="rd-continue" data-chapter="${chapters[0].id}" data-para="0"><span>📖 Leer desde el principio</span><small>${esc(chapters[0].title)}</small></button>`;
  const rows = chapters
    .map(
      (c, i) =>
        `<button class="rd-chap${c.toTick === null ? " open" : ""}${marked && marked.id === c.id ? " marked" : ""}" data-chapter="${c.id}">` +
        `<span class="rd-n">${roman(i + 1)}</span><span class="rd-ct"><b>${esc(c.title)}</b><small>${esc(yearsLabel(c))}${marked && marked.id === c.id ? " · 🔖 aquí quedaste" : ""}</small>` +
        `<em>${esc(c.summary)}</em></span></button>`,
    )
    .join("");
  return cont + `<h4>Capítulos</h4><div class="rd-index">${rows}</div>`;
}

/** Numerales romanos para los capítulos (hasta 3999). */
export function roman(n: number): string {
  const v = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1];
  const s = ["M", "CM", "D", "CD", "C", "XC", "L", "XL", "X", "IX", "V", "IV", "I"];
  let out = "";
  for (let i = 0; i < v.length && n > 0; i++) while (n >= v[i]) (out += s[i]), (n -= v[i]);
  return out;
}

// --- Un capítulo ---

export function relatoHtml(view: RelatoView, chapters: readonly CapituloView[]): string {
  const c = view.chapter;
  const i = chapters.findIndex((k) => k.id === c.id);
  const prev = i > 0 ? chapters[i - 1] : null;
  const next = i >= 0 && i < chapters.length - 1 ? chapters[i + 1] : null;
  const paras = view.paragraphs.length
    ? view.paragraphs.map((p, k) => parrafoHtml(p, "p", k === 0 ? "rd-p first" : "rd-p")).join("")
    : `<p class="empty">Este capítulo recién empieza.</p>`;
  return (
    `<article class="rd-article"><p class="rd-kicker">Capítulo ${i >= 0 ? roman(i + 1) : ""} · ${esc(yearsLabel(c))}</p>` +
    `<h3 class="rd-title">${esc(c.title)}</h3>${paras}` +
    `<p class="rd-end" aria-hidden="true">❦</p>` +
    `</article><nav class="rd-nav">` +
    (prev ? `<button data-chapter="${prev.id}">‹ ${esc(prev.title)}</button>` : `<span></span>`) +
    (next ? `<button data-chapter="${next.id}" class="next">${esc(next.title)} ›</button>` : `<button data-go="index">Capítulos</button>`) +
    `</nav>`
  );
}

// --- Registro: hechos consultables, por filtros y bajo pedido ---

/** Grupos de tipos para los filtros del registro (chips con ícono y palabra). */
export const GRUPOS = [
  { id: "todo", label: "Todo", icon: "📜", kinds: null },
  { id: "gente", label: "Gente", icon: "👥", kinds: [HechoTipo.Nacimiento, HechoTipo.Llegada, HechoTipo.Partida, HechoTipo.Pareja] },
  { id: "muertes", label: "Muertes", icon: "🪦", kinds: [HechoTipo.Muerte] },
  { id: "saber", label: "Saber", icon: "💭", kinds: [HechoTipo.Descubrimiento, HechoTipo.SaberPerdido] },
  { id: "eras", label: "Eras y crisis", icon: "⏳", kinds: [HechoTipo.Era, HechoTipo.Crisis, HechoTipo.Hito, HechoTipo.Encargo, HechoTipo.Carta] },
  { id: "peligro", label: "Peligros", icon: "⚔", kinds: [HechoTipo.Ataque, HechoTipo.Hambre] },
  {
    id: "obras", label: "Obras y lugares", icon: "✦",
    kinds: [HechoTipo.Fundacion, HechoTipo.Obra, HechoTipo.Espiritu, HechoTipo.Lugar, HechoTipo.Otro],
  },
] as const;
export type GrupoId = (typeof GRUPOS)[number]["id"];

export interface FiltroRegistro {
  group: GrupoId;
  /** Solo lo notable (importancia 2 y 3). */
  important: boolean;
  person: { id: number; name: string } | null;
  order: "nuevos" | "cronologico";
}
export const FILTRO_INICIAL: FiltroRegistro = { group: "todo", important: false, person: null, order: "nuevos" };

/** Hechos por página: lo que se lee de una pasada en el teléfono. El worker no manda más de MAX_LIMIT. */
export const PAGE = 25;
export const MAX_LIMIT = 50;

/** Consulta para la página `page` (desde 0) de un filtro. */
export function consultaDe(f: FiltroRegistro, page: number): ConsultaHechos {
  const g = GRUPOS.find((x) => x.id === f.group) ?? GRUPOS[0];
  const q: ConsultaHechos = { order: f.order, limit: PAGE, offset: Math.max(0, page) * PAGE };
  if (g.kinds) q.kinds = [...g.kinds];
  if (f.important) q.minImportance = 2;
  if (f.person) q.person = f.person.id;
  return q;
}

/** Misma consulta salvo el desplazamiento (para saber si una respuesta sigue valiendo). */
export function mismoFiltro(a: ConsultaHechos, b: ConsultaHechos): boolean {
  const k = (q: ConsultaHechos) =>
    JSON.stringify([q.person ?? null, q.kinds ?? null, q.minImportance ?? 1, q.order ?? "nuevos", q.fromTick ?? null, q.toTick ?? null, q.city ?? null, q.seleccion ?? null]);
  return k(a) === k(b);
}

/**
 * REV6C-01: lo que se pide al abrir el lector o la pestaña Registro. Se pide siempre: con la versión de lo que ya se
 * ve (el worker no responde si no cambió nada) o sin ella si no hay nada (filtro nuevo, otra partida). Antes se pedía
 * solo si no había nada, y el registro quedaba congelado en lo que se vio la primera vez.
 */
export function pedidoRegistro(f: FiltroRegistro, reg: { facts: HechoView[] } | null, regV: number | undefined): CronicaReq {
  return { type: "cronica", q: consultaDe(f, 0), v: reg ? regV : undefined };
}

/**
 * Suma una página a lo que ya se ve: si es la primera (offset 0) reemplaza; si es la que sigue, se agrega;
 * si llega desordenada o de otro filtro, se descarta (null).
 */
export function juntarPagina(
  have: { q: ConsultaHechos; facts: HechoView[] } | null,
  q: ConsultaHechos,
  facts: HechoView[],
): { q: ConsultaHechos; facts: HechoView[] } | null {
  const off = q.offset ?? 0;
  if (off === 0) return { q, facts: facts.slice() };
  if (!have || !mismoFiltro(have.q, q) || off !== have.facts.length) return null;
  return { q, facts: have.facts.concat(facts) };
}

export function filtrosHtml(f: FiltroRegistro): string {
  const chips = GRUPOS.map(
    (g) => `<button class="rd-chip${g.id === f.group ? " active" : ""}" data-group="${g.id}" aria-pressed="${g.id === f.group}"><span>${g.icon}</span>${esc(g.label)}</button>`,
  ).join("");
  return (
    `<div class="rd-chips" role="toolbar" aria-label="Filtrar el registro">${chips}</div>` +
    `<div class="rd-opts">` +
    `<button class="opt" data-opt="important" aria-pressed="${f.important}" aria-label="Solo lo notable">★ Notable <b>${f.important ? "Sí" : "No"}</b></button>` +
    `<button class="opt" data-opt="order" aria-pressed="${f.order === "cronologico"}">${f.order === "nuevos" ? "⬇ Lo nuevo arriba" : "⬆ Desde el inicio"}</button>` +
    (f.person ? `<button class="rd-chip active" data-opt="person">👤 ${esc(f.person.name)} <b aria-label="Quitar">✕</b></button>` : "") +
    `</div>`
  );
}

export function hechoHtml(h: HechoView): string {
  const d = dateOf(Math.max(0, h.tick));
  const grave = h.grave !== undefined ? `<button class="link" data-grave="${h.grave}">🪦 Lápida</button>` : "";
  const star = h.importance >= 3 ? `<span class="rd-star" aria-label="Muy importante">★</span>` : "";
  // (Hilos, 2026-12-25) La causa que la carta ya conocía, plegada: un toque la abre.
  const porque = h.causa ? `<details class="rd-porque"><summary>¿Por qué?</summary>${esc(h.causa)}</details>` : "";
  return `<div class="chron i${h.importance}"><small>Día ${d.day}</small><div>${star}${parrafoHtml(h.text, "span")}${grave}${porque}</div></div>`;
}

/** Lista de hechos con un título por estación (cambia al cambiar la estación, en el orden que vengan). */
export function hechosHtml(facts: readonly HechoView[]): string {
  let last = "";
  let h = "";
  for (const f of facts) {
    const s = seasonTitle(f.tick);
    if (s !== last) {
      last = s;
      h += `<h4>${esc(s)}</h4>`;
    }
    h += hechoHtml(f);
  }
  return h;
}

export function registroHtml(f: FiltroRegistro, facts: readonly HechoView[] | null, total: number): string {
  const list =
    facts === null
      ? `<p class="empty">Cargando…</p>`
      : facts.length
        ? hechosHtml(facts)
        : `<p class="empty">${f.person || f.group !== "todo" || f.important ? "Nada con este filtro." : "Todavía no pasó nada digno de contarse."}</p>`;
  const more =
    facts && facts.length < total ? `<button class="wide-btn" data-more="1">Ver ${Math.min(PAGE, total - facts.length)} más · quedan ${total - facts.length}</button>` : "";
  const count = facts ? `<p class="hint rd-count">${total === 1 ? "1 hecho" : `${total} hechos`}</p>` : "";
  return filtrosHtml(f) + count + `<div class="rd-facts">${list}</div>` + more;
}

// --- Leyendas ---

/** Las partes de Leyendas: cómo recuerda un pueblo sin escritura (lore/mitos.ts, `memoriaDelPueblo`). */
const PARTE_LEYENDA: Readonly<Record<string, string>> = {
  origen: "Los orígenes",
  vivos: "Lo que recuerdan los vivos",
  olvidando: "Lo que se está olvidando",
  espiritus: "Los espíritus",
};

export function mitosHtml(list: readonly MitoView[]): string {
  if (!list.length)
    return `<p class="empty">Todavía no hay leyendas. Los relatos que se cuentan por generaciones se vuelven mito.</p>`;
  return (
    `<p class="hint">Lo que se cuenta junto al fuego. Con los años, el relato se aleja de lo que pasó.</p>` +
    list
      .map(
        (m, i) =>
          (m.parte !== list[i - 1]?.parte ? `<h2 class="rd-parte">${esc(PARTE_LEYENDA[m.parte ?? "espiritus"])}</h2>` : "") +
          `<article class="rd-myth"><h3 class="rd-title">${esc(m.title)}</h3>` +
          m.paragraphs.map((p) => parrafoHtml(p, "p", "rd-p")).join("") +
          (m.origin
            ? `<details class="rd-truth" data-sid="mito-${esc(m.id)}"><summary>🔎 Lo que de verdad pasó</summary>` +
              `<p class="rd-date">${esc(m.origin.date)}</p>${parrafoHtml(m.origin.text, "p", "rd-p")}` +
              (m.origin.grave !== undefined ? `<button class="link" data-grave="${m.origin.grave}">🪦 Lápida</button>` : "") +
              `</details>`
            : `<p class="hint">Nadie recuerda ya qué pasó de verdad.</p>`) +
          `</article>`,
      )
      .join("")
  );
}

// --- Biografía (ficha y lápida) ---

/** Biografía: epíteto en la lengua del clan, párrafos de la vida y sus hechos (plegados). */
export function biografiaHtml(b: BiografiaView, opts: { registro?: boolean } = {}): string {
  const ep = b.epithet
    ? `<p class="bio-ep"><button class="ref r-palabra" data-ref="palabra" data-id="${esc(b.epithet.word)}" data-gloss="${esc(b.epithet.gloss)}">${esc(b.epithet.word)}</button> <small>«${esc(b.epithet.gloss)}»</small></p>`
    : "";
  // Peleas, parte 7: el apodo que le dio una hazaña, con lo que la crónica cuenta de ella.
  const apodo = b.apodo ? `<p class="bio-ep bio-apodo">Le dicen <b>${esc(b.apodo.texto)}</b>${b.apodo.por ? ` <small>${esc(b.apodo.por)}</small>` : ""}</p>` : "";
  const paras = b.paragraphs.length
    ? b.paragraphs.map((p) => parrafoHtml(p, "p", "rd-p")).join("")
    : `<p class="empty">Su historia todavía no tiene nada que contar.</p>`;
  const facts = b.facts.length
    ? `<details class="bio-facts" data-sid="bio-facts"><summary>Su vida, hecho por hecho (${b.facts.length})</summary>` +
      b.facts.map((f) => `<div class="chron i${f.importance}"><small>${esc(f.date)}</small><div>${parrafoHtml(f.text, "span")}</div></div>`).join("") +
      `</details>`
    : "";
  const reg = opts.registro ? `<button class="wide-btn" data-bio-registro="${b.person}" data-name="${esc(b.name)}">📜 Ver sus hechos en la Crónica</button>` : "";
  return `<div class="bio reading">${ep}${apodo}${paras}${facts}${reg}</div>`;
}

// --- Resumen al volver y fin de la partida ---

/** Renglones del resumen al volver: los hechos notables más nuevos (texto plano, con ★ si son muy importantes). */
export function resumenLineas(facts: readonly HechoView[], max = 3): string[] {
  return facts.slice(0, max).map((f) => `${f.importance >= 3 ? "★ " : ""}${f.text.text}`);
}
