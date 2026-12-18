/**
 * Lo que viaja de la crónica a la pantalla (fase 6). Corre en el worker (y con `?demo=cronica`, en la pantalla con los
 * datos de ejemplo). Todo bajo pedido: nada de la crónica va en la foto. Las páginas se cortan en MAX_LIMIT y el relato
 * no se rearma si la `version` de la crónica no cambió.
 *
 * `legacyCronica` arma una crónica mínima con lo que había antes de la fase 6 (la crónica del director, los nacimientos
 * y los difuntos): la usa el worker mientras la partida no tenga el núcleo de src/core/cronica.
 */
import { HechoTipo, type BiografiaView, type CapituloView, type ConsultaHechos, type CronicaApi, type HechoView, type MitoView, type Parrafo, type Ref, type RelatoView } from "../core/cronica/api";
import type { ChronicleLine, CronicaReq, FromSim } from "../core/protocol";
import { dateOf, formatDate, SEASONS, TICKS_PER_YEAR } from "../core/calendar";
import { MAX_LIMIT } from "./cronica-ui";

/** Ajusta una consulta que llega de la pantalla: límites y desplazamiento acotados, sin campos raros. */
export function sanitize(q: ConsultaHechos | undefined): ConsultaHechos {
  const o: ConsultaHechos = {};
  if (!q || typeof q !== "object") return { limit: 25, offset: 0 };
  if (Number.isInteger(q.person)) o.person = q.person;
  if (Array.isArray(q.kinds)) o.kinds = q.kinds.filter((k) => Number.isInteger(k) && k >= 0 && k <= HechoTipo.Otro);
  if (Number.isFinite(q.fromTick)) o.fromTick = q.fromTick;
  if (Number.isFinite(q.toTick)) o.toTick = q.toTick;
  if (q.minImportance === 2 || q.minImportance === 3) o.minImportance = q.minImportance;
  o.order = q.order === "cronologico" ? "cronologico" : "nuevos";
  o.limit = Math.max(1, Math.min(MAX_LIMIT, Number.isFinite(q.limit) ? Math.floor(q.limit!) : 25));
  o.offset = Math.max(0, Number.isFinite(q.offset) ? Math.floor(q.offset!) : 0);
  return o;
}

/**
 * Responde un pedido de la pantalla. Un pedido con `v` igual a la versión actual (la pantalla ya lo tiene) no se
 * responde (null): así el lector abierto puede preguntar cada tanto sin que se rearme nada.
 */
export function answerCronica(api: CronicaApi, msg: CronicaReq): FromSim | null {
  const v = api.version();
  switch (msg.type) {
    case "cronica": {
      const q = sanitize(msg.q);
      if (msg.v === v && (q.offset ?? 0) === 0) return null;
      return { type: "cronica", q, facts: api.facts(q), total: api.count(q), v, tag: msg.tag };
    }
    case "relato": {
      if (msg.v === v) return null;
      const chapters = api.chapters();
      const want = msg.chapter === null ? null : msg.chapter < 0 ? (chapters[chapters.length - 1]?.id ?? null) : msg.chapter;
      const view = want !== null && chapters.some((c) => c.id === want) ? api.relato(want) : null;
      return { type: "relato", view, chapters, v };
    }
    case "biografia":
      if (!Number.isInteger(msg.person)) return null;
      if (msg.v === v) return null;
      return { type: "biografia", person: msg.person, view: api.biography(msg.person), v };
    case "mitos":
      if (msg.v === v) return null;
      return { type: "mitos", list: api.myths(), v };
  }
}

// --- Filtrado y paginado genérico (lo usan la crónica de respaldo y los datos de ejemplo) ---

export function matches(h: { tick: number; kind: HechoTipo; importance: number; persons?: readonly number[] }, q: ConsultaHechos): boolean {
  if (q.kinds && q.kinds.length && !q.kinds.includes(h.kind)) return false;
  if (q.minImportance && h.importance < q.minImportance) return false;
  if (q.fromTick !== undefined && h.tick < q.fromTick) return false;
  if (q.toTick !== undefined && h.tick > q.toTick) return false;
  if (q.person !== undefined && !(h.persons ?? []).includes(q.person)) return false;
  return true;
}

/** Filtra, ordena y pagina una lista cronológica de hechos. */
export function page<T extends { tick: number; kind: HechoTipo; importance: number; persons?: readonly number[] }>(all: readonly T[], q: ConsultaHechos): { items: T[]; total: number } {
  const f = all.filter((h) => matches(h, q));
  if ((q.order ?? "nuevos") === "nuevos") f.reverse();
  const off = q.offset ?? 0;
  return { items: f.slice(off, off + (q.limit ?? 25)), total: f.length };
}

/** Busca nombres dentro de un texto y los vuelve referencias a personas (la primera vez que sale cada uno). */
export function refsDeNombres(text: string, people: readonly { id: number; name: string }[]): Ref[] {
  const refs: Ref[] = [];
  const taken: [number, number][] = [];
  // Los nombres largos primero ("Agna Piedrahonda" antes que "Agna").
  for (const p of [...people].sort((a, b) => b.name.length - a.name.length)) {
    if (!p.name) continue;
    let at = text.indexOf(p.name);
    while (at >= 0 && taken.some(([a, b]) => at < b && at + p.name.length > a)) at = text.indexOf(p.name, at + 1);
    if (at < 0) continue;
    taken.push([at, at + p.name.length]);
    refs.push({ at, len: p.name.length, kind: "persona", id: p.id });
  }
  return refs.sort((a, b) => a.at - b.at);
}

// --- Crónica de respaldo (antes del núcleo de la fase 6) ---

/** Una línea de la crónica vieja con las personas que nombra. */
export interface LegacyLine extends ChronicleLine {
  persons: number[];
  kind?: HechoTipo;
}

const kindOfLine = (l: LegacyLine): HechoTipo =>
  l.kind ?? (l.grave !== undefined ? HechoTipo.Muerte : /^👶|Nació /.test(l.text) ? HechoTipo.Nacimiento : /^(Encargo|Hito) cumplido/.test(l.text) ? HechoTipo.Hito : HechoTipo.Otro);

/**
 * Crónica de solo lectura armada con las líneas de antes: un capítulo por año, el relato junta las líneas notables de
 * cada estación en un párrafo y la biografía junta las líneas que nombran a la persona.
 */
export function legacyCronica(lines: () => readonly LegacyLine[], nameOf: (person: number) => string): CronicaApi {
  let cacheKey = "";
  let facts: (HechoView & { persons: number[] })[] = [];
  const all = () => {
    const ls = lines();
    const key = `${ls.length}:${ls.length ? ls[ls.length - 1].tick : 0}`;
    if (key !== cacheKey) {
      cacheKey = key;
      facts = [...ls]
        .sort((a, b) => a.tick - b.tick)
        .map((l) => {
          const persons = l.persons.filter((p) => p >= 0);
          return {
            tick: l.tick, date: formatDate(Math.max(0, l.tick)), kind: kindOfLine(l), importance: Math.max(1, Math.min(3, l.importance)) as 1 | 2 | 3,
            text: { text: l.text, refs: refsDeNombres(l.text, persons.map((id) => ({ id, name: nameOf(id) }))), tick: l.tick },
            grave: l.grave, persons,
          };
        });
    }
    return facts;
  };
  const version = () => {
    all();
    let h = 0;
    for (let i = 0; i < cacheKey.length; i++) h = (h * 31 + cacheKey.charCodeAt(i)) | 0;
    return h >>> 0;
  };
  const strip = ({ persons: _p, ...h }: HechoView & { persons: number[] }): HechoView => h;
  const chapters = (): CapituloView[] => {
    const f = all();
    if (!f.length) return [];
    const last = dateOf(Math.max(0, f[f.length - 1].tick)).year;
    const out: CapituloView[] = [];
    for (let y = 1; y <= last; y++) {
      const inYear = f.filter((h) => dateOf(Math.max(0, h.tick)).year === y);
      const top = [...inYear].sort((a, b) => b.importance - a.importance || a.tick - b.tick)[0];
      const from = (y - 1) * TICKS_PER_YEAR;
      out.push({
        id: y, title: y === 1 ? "Los primeros días" : `El año ${y}`, fromTick: from, toTick: y === last ? null : from + TICKS_PER_YEAR - 1,
        summary: top ? top.text.text.replace(/^\p{Extended_Pictographic}\s*/u, "") : "Un año tranquilo.",
      });
    }
    return out;
  };
  const relato = (id: number): RelatoView => {
    const ch = chapters().find((c) => c.id === id) ?? chapters()[0];
    const f = all().filter((h) => h.tick >= ch.fromTick && (ch.toTick === null || h.tick <= ch.toTick) && h.importance >= 2);
    const paragraphs: Parrafo[] = [];
    for (let s = 0; s < 4; s++) {
      const inS = f.filter((h) => dateOf(Math.max(0, h.tick)).season === s);
      if (!inS.length) continue;
      const lead = `En ${SEASONS[s]}, `;
      let text = lead;
      const refs: Ref[] = [];
      inS.forEach((h, i) => {
        const t = h.text.text.replace(/^\p{Extended_Pictographic}\s*/u, "");
        const shift = h.text.text.length - t.length;
        // Minúscula después de "En verano, " salvo que empiece con un nombre.
        const startsWithName = h.text.refs.some((r) => r.at === shift);
        const sentence = (i === 0 && !startsWithName ? t[0].toLowerCase() + t.slice(1) : t).replace(/([^.!?…»])$/, "$1.");
        if (i) text += " ";
        for (const r of h.text.refs) if (r.at >= shift) refs.push({ ...r, at: text.length + r.at - shift });
        text += sentence;
      });
      paragraphs.push({ text, refs, tick: inS[0].tick });
    }
    return { chapter: ch, paragraphs };
  };
  return {
    record: () => undefined,
    facts: (q) => page(all(), q).items.map(strip),
    count: (q) => page(all(), { ...q, offset: 0, limit: Number.MAX_SAFE_INTEGER }).total,
    chapters,
    relato,
    biography: (person): BiografiaView => {
      const f = all().filter((h) => h.persons.includes(person));
      const name = nameOf(person);
      return {
        person, name,
        paragraphs: f.length ? [{ text: `${name} aparece ${f.length === 1 ? "una vez" : `${f.length} veces`} en la crónica de la colonia.`, refs: [] }] : [],
        facts: f.map(strip),
      };
    },
    myths: (): MitoView[] => [],
    version,
  };
}
