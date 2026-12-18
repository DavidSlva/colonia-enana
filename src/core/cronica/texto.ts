/**
 * Lo que se arma para leer (fase 6): hechos escritos, capítulos con título, relato por capítulo, biografías y mitos.
 * Todo bajo pedido y con caché por versión: nada de esto corre por tick. Determinista: el "azar" de las variantes sale
 * de un hash del capítulo y del hecho (nunca de los flujos de la partida), así que leer no cambia la simulación.
 *
 * Gramáticas y textos: src/content/cronica.ts. Nombres propios (el lugar, las obras, los epítetos, algunos títulos)
 * con la lengua de la colonia (LenguaApi, cultura 0) si está; sin ella, en castellano.
 */
import type { Sim } from "../sim";
import { People } from "../people/people";
import { ADULT_AGE, CHILD_GROWTH } from "../people/life";
import { SEASONS, TICKS_PER_DAY, TICKS_PER_YEAR, dateOf, formatDate } from "../calendar";
import { hashString } from "../rng";
import { loreOf } from "../lore";
import { ETAPAS } from "../../content/tradicion";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { ERAS_DEF } from "../../content/eras";
import * as C from "../../content/cronica";
import {
  HechoTipo,
  type BiografiaView,
  type CapituloView,
  type ClaseNombre,
  type ConsultaHechos,
  type HechoView,
  type LenguaApi,
  type MitoView,
  type NombreGenerado,
  type Parrafo,
  type Ref,
  type RelatoView,
} from "./api";
import { NONE, type HechoStore } from "./store";

const Y = TICKS_PER_YEAR;
/** Largo máximo y mínimo de un capítulo (años). */
export const CHAPTER_MAX_YEARS = 10;
export const CHAPTER_MIN_YEARS = 2;
/** Frases por párrafo antes de partirlo. */
const MAX_SENTENCES = 6;
/** Frases sueltas por año (lo demás se agrupa o queda en la lista de hechos). */
const MAX_YEAR_SENTENCES = 6;
const SABER_NAME = new Map(DESCUBRIMIENTOS.map((d) => [d.id, d.name]));
const ERA_NAME = new Map(ERAS_DEF.map((e) => [e.id as string, e.name]));
const CAUSAS: readonly string[] = ["causas desconocidas", "hambre", "sus heridas", "un accidente", "vejez", "enfermedad", "frío", "una prueba"];

// ---------------------------------------------------------------------------------------------
// Armado de textos con referencias
// ---------------------------------------------------------------------------------------------

/** Un trozo de texto: plano, con referencia, o una lista ("A, B y C"). */
type Piece = string | { text: string; ref?: Omit<Ref, "at" | "len"> } | Piece[] | TB;

/** Texto con referencias. */
export class TB {
  text = "";
  refs: Ref[] = [];
  add(p: Piece): this {
    if (typeof p === "string") this.text += p;
    else if (p instanceof TB) {
      const off = this.text.length;
      this.text += p.text;
      for (const r of p.refs) this.refs.push({ ...r, at: r.at + off });
    } else if (Array.isArray(p)) {
      p.forEach((q, k) => {
        if (k > 0) this.text += k === p.length - 1 ? " y " : ", ";
        this.add(q);
      });
    } else {
      if (p.ref) this.refs.push({ ...p.ref, at: this.text.length, len: p.text.length } as Ref);
      this.text += p.text;
    }
    return this;
  }
  get empty(): boolean {
    return this.text.length === 0;
  }
  para(tick?: number): Parrafo {
    const out: Parrafo = { text: this.text, refs: this.refs };
    if (tick !== undefined) out.tick = tick;
    return out;
  }
}

/** Rellena una plantilla: {clave} con su trozo; {Clave} con la primera letra en mayúscula. */
function fill(tpl: string, vars: Record<string, Piece>): TB {
  const tb = new TB();
  const re = /\{([A-Za-z_][A-Za-z_0-9]*)\}/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tpl))) {
    tb.add(tpl.slice(last, m.index));
    const key = m[1];
    const low = key[0].toLowerCase() + key.slice(1);
    const v = vars[key] ?? vars[low];
    if (v === undefined) tb.add(m[0]);
    else if (key !== low) {
      const sub = new TB().add(v);
      sub.text = upperFirst(sub.text);
      tb.add(sub);
    } else tb.add(v);
    last = m.index + m[0].length;
  }
  tb.add(tpl.slice(last));
  return tb;
}

/** Adjetivo de carácter en femenino ("Soñador" → "Soñadora", "Laborioso" → "Laboriosa"; "Valiente" queda igual). */
export function femenino(adj: string): string {
  if (/[^aeiouáéíóú]or$/i.test(adj) || /dor$/i.test(adj)) return adj + "a";
  if (/o$/.test(adj)) return adj.slice(0, -1) + "a";
  return adj;
}

export const upperFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const lowerFirst = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);

/**
 * Antepone un conector. La frase pasa a minúscula salvo que empiece con un nombre propio (una referencia o una palabra de
 * `proper`). Con `colon`, el conector termina en ": " y lo que sigue también va en minúscula.
 */
function withPrefix(prefix: string, tb: TB, proper?: Set<string>, colon = false): TB {
  if (!prefix) return tb;
  const out = new TB();
  const first = /^[^\s,.;:«»]+/.exec(tb.text)?.[0] ?? "";
  const isProper = tb.refs.some((r) => r.at === 0) || (proper ? proper.has(first) : !C.MINUSCULA.has(first.toLowerCase())) || /^[A-ZÁÉÍÓÚÑ]{2}/.test(first);
  out.add(prefix);
  const sub = new TB().add(tb);
  if (!isProper && (prefix.endsWith(", ") || prefix.endsWith(": ") || colon || prefix.endsWith(" "))) sub.text = lowerFirst(sub.text);
  out.add(sub);
  out.text = upperFirst(out.text);
  return out;
}

/** Solo la primera frase (con sus referencias). */
function firstSentence(tb: TB): TB {
  const m = /[.!?](\s)/.exec(tb.text);
  if (!m) return tb;
  const end = m.index + 1;
  const out = new TB();
  out.text = tb.text.slice(0, end);
  out.refs = tb.refs.filter((r) => r.at + r.len <= end);
  return out;
}

/** Une frases en un párrafo. */
function join(list: TB[]): TB {
  const out = new TB();
  list.forEach((s, k) => {
    if (k > 0) out.add(" ");
    out.add(s);
  });
  return out;
}

/** Elige variantes sin repetir la última de cada lista (por capítulo o vista). */
const NUMEROS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce"];
/** Número en letras hasta doce (como se escribe en un relato); "una" si es femenino. */
export function numero(n: number, fem = false): string {
  if (n === 1) return fem ? "una" : "un";
  return n >= 0 && n < NUMEROS.length ? NUMEROS[n] : String(n);
}

class Chooser {
  private last = new Map<readonly string[], number>();
  private n = 0;
  constructor(private readonly salt: string) {}
  pick<T extends string>(list: readonly T[], key: string | number = ""): T {
    const h = hashString(`${this.salt}|${key}|${this.n++}`);
    let k = h % list.length;
    const prev = this.last.get(list as readonly string[]);
    if (list.length > 1 && prev === k) k = (k + 1 + (h >>> 8) % (list.length - 1)) % list.length;
    this.last.set(list as readonly string[], k);
    return list[k];
  }
  chance(pct: number, key: string | number = ""): boolean {
    return hashString(`${this.salt}|c|${key}|${this.n++}`) % 100 < pct;
  }
}

// ---------------------------------------------------------------------------------------------
// El lector
// ---------------------------------------------------------------------------------------------

interface Chapter extends CapituloView {
  /** Primera fila y fila siguiente a la última (en el registro). */
  r0: number;
  r1: number;
  /** Por qué empieza: "fundacion", "era", "generacion", "crisis", "hambre", "tiempo". */
  why: string;
  key: number;
}

/** Contexto de una vista: quién ya se nombró (la segunda vez va solo el nombre de pila) y las variantes. */
class Ctx {
  mentioned = new Set<number>();
  constructor(readonly ch: Chooser) {}
}

export class Lector {
  private ver = -1;
  private chaptersCache: Chapter[] | null = null;
  private relatos = new Map<number, RelatoView>();
  private bios = new Map<number, BiografiaView>();
  private mythsCache: MitoView[] | null = null;

  constructor(
    readonly sim: Sim,
    readonly st: HechoStore,
    readonly lengua: () => LenguaApi | null,
  ) {}

  setVersion(ver: number, _rev: number): void {
    if (ver === this.ver) return;
    this.ver = ver;
    this.chaptersCache = null;
    this.relatos.clear();
    this.bios.clear();
    this.mythsCache = null;
  }

  get people(): People | null {
    return this.sim.people instanceof People ? this.sim.people : null;
  }

  // ------------------------------------------------------------------ nombres

  name(p: number): string {
    return this.sim.names[p] ?? "alguien";
  }
  first(p: number): string {
    return this.name(p).split(" ")[0];
  }
  female(p: number): boolean {
    const pe = this.people;
    return !!pe && p >= 0 && p < pe.count && pe.sex[p] === 0;
  }
  /** Una persona como trozo con referencia: nombre completo la primera vez, de pila después. */
  person(p: number, cx: Ctx, full = false): Piece {
    if (p < 0) return "alguien";
    const text = full || !cx.mentioned.has(p) ? this.name(p) : this.first(p);
    cx.mentioned.add(p);
    return { text, ref: { kind: "persona", id: p } };
  }
  saber(id: string | undefined): Piece {
    const n = id ? SABER_NAME.get(id) : undefined;
    return n ? { text: n.toLowerCase(), ref: { kind: "saber", id: id! } } : "un saber";
  }
  /** Nombre propio en la lengua (cultura 0) como referencia "palabra"; sin lengua, `fallback`. */
  palabra(kind: ClaseNombre, seed: string, fallback: string): { piece: Piece; plain: string; gen: NombreGenerado | null } {
    const L = this.lengua();
    if (!L) return { piece: fallback, plain: fallback, gen: null };
    let g: NombreGenerado;
    try {
      g = L.name(0, kind, hashString(seed));
    } catch {
      return { piece: fallback, plain: fallback, gen: null };
    }
    if (!g || !g.word) return { piece: fallback, plain: fallback, gen: null };
    return { piece: { text: g.word, ref: { kind: "palabra", id: g.word, gloss: g.spanish ?? g.gloss } }, plain: g.word, gen: g };
  }
  /** El lugar de la colonia: su nombre en la lengua (el mismo que usa el resto del juego) o "la montaña". */
  lugar(): { piece: Piece; plain: string; intro: Piece } {
    const L = this.lengua() as (LenguaApi & { colonia?: () => NombreGenerado }) | null;
    let g: NombreGenerado | null = null;
    try {
      g = L?.colonia ? L.colonia() : L ? L.name(0, "lugar", hashString(`lugar:${this.sim.seed}`)) : null;
    } catch {
      g = null;
    }
    if (!g || !g.word) return { piece: "la montaña", plain: "la montaña", intro: "la montaña" };
    const piece: Piece = { text: g.word, ref: { kind: "palabra", id: g.word, gloss: g.spanish ?? g.gloss } };
    return { piece, plain: g.word, intro: new TB().add("la montaña que llamaron ").add(piece) };
  }

  /** Edad aproximada de p en el tick t (misma regla que People.ageOf). */
  ageAt(p: number, t: number): number {
    const pe = this.people;
    if (!pe) return 0;
    const dt = Math.max(0, t - pe.born[p]);
    if (pe.age0[p] >= ADULT_AGE) return pe.age0[p] + Math.floor(dt / Y);
    const fast = pe.age0[p] + Math.floor((dt * CHILD_GROWTH) / Y);
    if (fast < ADULT_AGE) return fast;
    const used = Math.ceil(((ADULT_AGE - pe.age0[p]) * Y) / CHILD_GROWTH);
    return ADULT_AGE + Math.floor(Math.max(0, dt - used) / Y);
  }
  aliveAt(p: number, t: number): boolean {
    const pe = this.people;
    if (!pe) return false;
    return pe.born[p] <= t && (pe.deathTick[p] === 0 || pe.deathTick[p] - 1 > t);
  }
  popAt(t: number): number {
    const pe = this.people;
    if (!pe) return this.sim.agents.alive;
    let n = 0;
    for (let p = 0; p < pe.count; p++) if (this.aliveAt(p, t)) n++;
    return n;
  }
  founder(p: number): boolean {
    const pe = this.people;
    return !!pe && pe.mother[p] === 0 && pe.born[p] <= 0;
  }

  // ------------------------------------------------------------------ hechos como frases

  /** Texto ya escrito por quien lo registró, con referencias a las personas que nombra. */
  private written(x: string, persons: number[], cx: Ctx): TB {
    let text = x;
    const hits: { at: number; len: number; p: number }[] = [];
    for (const p of persons) {
      if (p < 0) continue;
      const full = this.name(p);
      if (!full || full === "alguien") continue;
      let at = text.indexOf(full);
      if (at < 0) continue;
      // Personaje recurrente: si ya se nombró, solo el nombre de pila.
      if (cx.mentioned.has(p)) {
        const f = this.first(p);
        text = text.slice(0, at) + f + text.slice(at + full.length);
        for (const h of hits) if (h.at > at) h.at -= full.length - f.length;
        hits.push({ at, len: f.length, p });
      } else hits.push({ at, len: full.length, p });
      cx.mentioned.add(p);
      at = -1;
    }
    const tb = new TB();
    tb.text = text;
    tb.refs = hits.sort((a, b) => a.at - b.at).map((h) => ({ at: h.at, len: h.len, kind: "persona", id: h.p }));
    // Nombres en la lengua con su traducción ("Ruke Drit, «la Piedra de la Madre»"): palabra tocable.
    const re = /([A-ZÁÉÍÓÚÑ][\wáéíóúñü]+(?: [A-ZÁÉÍÓÚÑ][\wáéíóúñü]+)?), «([^»]+)»/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const at = m.index;
      if (tb.refs.some((r) => at < r.at + r.len && r.at < at + m![1].length)) continue;
      tb.refs.push({ at, len: m[1].length, kind: "palabra", id: m[1], gloss: m[2] });
    }
    tb.refs.sort((a, b) => a.at - b.at);
    return tb;
  }

  /** Nombre de la obra de un arrebato (en la lengua; sin ella, ninguno). */
  obraName(t: number, a: number): { piece: Piece; gen: NombreGenerado | null } {
    const p = this.palabra("obra", `obra:${t}:${a}`, "");
    return { piece: p.piece, gen: p.gen };
  }

  /** Un hecho como frase (sin conector). `r`: fila del registro. */
  frase(r: number, cx: Ctx): TB {
    const st = this.st;
    const k = st.k[r] as HechoTipo;
    const a = st.a[r];
    const b = st.b[r];
    const n = st.n[r];
    const s = st.getStr(st.s[r]);
    const s2 = st.getStr(st.s2[r]);
    const x = st.getStr(st.x[r]);
    const t = st.t[r];
    const ch = cx.ch;
    const fem = this.female(a);
    const gender = {
      hijo: fem ? "hija" : "hijo",
      una_criatura: fem ? "una hija" : "un hijo",
      viejo: fem ? "vieja" : "viejo",
      herido: fem ? "herida" : "herido",
      malherido: fem ? "malherida" : "malherido",
      enfermo: fem ? "enferma" : "enfermo",
      lo: fem ? "la" : "lo",
      el: fem ? "la" : "el",
    };
    switch (k) {
      case HechoTipo.Nacimiento: {
        const vars: Record<string, Piece> = { ...gender, b: this.person(b, cx), a: this.person(a, cx, true) };
        vars.p = n !== NONE && n >= 0 ? new TB().add(" y ").add(this.person(n, cx)) : "";
        // Orden: los padres van antes que la criatura en las plantillas que empiezan por ellos.
        const tpl = ch.pick(C.F_NACIMIENTO, r);
        return fill(tpl, vars);
      }
      case HechoTipo.Muerte: {
        const causa = CAUSAS[n !== NONE ? n : 0] ?? CAUSAS[0];
        const pe = this.people;
        const edad = pe && a >= 0 && a < pe.count ? String(pe.ageOf(a)) : "?";
        // ¿Lo hirió una fiera hace poco? Entonces la causa es esa.
        if (causa === "sus heridas") {
          const prev = this.prior(r, a, [HechoTipo.Ataque], 40 * TICKS_PER_DAY);
          if (prev >= 0) {
            const fiera = lowerFirst(st.getStr(st.s[prev]) ?? "una fiera");
            return fill(ch.pick(["{a} no se recuperó del ataque de {fiera} y murió a los {edad} años.", "El zarpazo de {fiera} fue demasiado para {a}, que murió días después."], r), { a: this.person(a, cx), fiera, edad });
          }
        }
        const list = C.F_MUERTE[causa] ?? C.F_MUERTE.otra;
        return fill(ch.pick(list, r), { ...gender, a: this.person(a, cx), edad, causa });
      }
      case HechoTipo.Pareja:
        if (n === 0) return fill("{a} y {b} ya llegaron como pareja.", { a: this.person(a, cx), b: this.person(b, cx) });
        return fill(ch.pick(C.F_PAREJA, r), { a: this.person(a, cx), b: this.person(b, cx) });
      case HechoTipo.Llegada: {
        if (a < 0) return fill(ch.pick(C.F_VISITA, r), { n: String(n !== NONE ? n : 2), quienes: s2 ?? "viajeros", clan: s ?? "lejano" });
        return s ? fill(ch.pick(C.F_LLEGADA, r), { a: this.person(a, cx, true), clan: s }) : fill(ch.pick(C.F_LLEGADA_SIN_CLAN, r), { a: this.person(a, cx, true) });
      }
      case HechoTipo.Partida:
        return fill(ch.pick(C.F_VISITA_SE_VAN, r), { quienes: s2 ?? "viajeros", clan: s ?? "lejano" });
      case HechoTipo.Descubrimiento: {
        const who: Piece = a >= 0 ? this.person(a, cx) : "alguien";
        if (n === 1) return fill(ch.pick(C.F_RECUERDO, r), { a: who, saber: this.saber(s) });
        if (s2) {
          const why = this.written(s2, a >= 0 ? [a] : [], cx);
          const min = new TB().add(why);
          min.text = /^[A-ZÁÉÍÓÚ][a-záéíóúñ]+ [a-z]/.test(min.text) && !min.refs.some((q) => q.at === 0) ? lowerFirst(min.text) : min.text;
          return fill(ch.pick(C.F_DESCUBRIMIENTO_PORQUE, r), { porque: why, porque_min: min, a: who, saber: this.saber(s) });
        }
        return fill(ch.pick(C.F_DESCUBRIMIENTO, r), { a: who, saber: this.saber(s) });
      }
      case HechoTipo.SaberPerdido: {
        const prev = this.priorKind(r, HechoTipo.Muerte, TICKS_PER_DAY);
        if (prev >= 0 && st.a[prev] >= 0) return fill(ch.pick(C.F_SABER_PERDIDO_TRAS, r), { a: this.person(st.a[prev], cx), saber: this.saber(s), el: this.female(st.a[prev]) ? "ella" : "él" });
        return fill(ch.pick(C.F_SABER_PERDIDO, r), { saber: this.saber(s) });
      }
      case HechoTipo.Era:
        if (x) return this.written(x, [], cx);
        return fill(n === -1 ? "La colonia volvió a la {era}." : "La colonia entró en la {era}.", { era: ERA_NAME.get(s ?? "") ?? "era nueva" });
      case HechoTipo.Obra: {
        const base = x ? this.written(x, [a, b], cx) : fill("{a} creó una obra.", { a: this.person(a, cx) });
        const o = this.obraName(t, a);
        // Si el texto ya trae el nombre en la lengua ("creó Ruke Drit, «la Piedra de la Madre»"), no se le pone otro.
        if (!o.gen || (x && x.includes("«"))) return base;
        return join([base]).add(fill(ch.pick(C.F_OBRA_NOMBRE, r), { obra: o.piece }));
      }
      case HechoTipo.Ataque: {
        const fiera = lowerFirst(s ?? "una fiera");
        return fill(ch.pick(n === 1 ? C.F_ATAQUE_GRAVE : C.F_ATAQUE, r), { ...gender, a: this.person(a, cx), fiera });
      }
      case HechoTipo.Hambre: {
        if (n === 0 || n === NONE) return fill(ch.pick(C.F_HAMBRE_INICIO, r), {});
        const tb = fill(ch.pick(C.F_HAMBRE, r), { dias: `${n} ${n === 1 ? "día" : "días"}` });
        const dead = (s2 ?? "").split(",").filter(Boolean).map(Number);
        if (dead.length) tb.add(fill(ch.pick(C.F_HAMBRE_MUERTOS, r), { lista: dead.map((p) => this.person(p, cx)) }));
        return tb;
      }
      case HechoTipo.Lugar:
        if (s === "nivel") return fill(ch.pick(C.F_NIVEL, r), { n: String(n) });
        return x ? this.written(x, [a, b], cx) : new TB().add("La colonia llegó a un lugar nuevo.");
      case HechoTipo.Espiritu:
        if (x) return this.written(x, [a, b], cx);
        return fill("Se hablaba de {s}, {s2}.", { s: s ?? "un espíritu", s2: s2 ?? "" });
      case HechoTipo.Fundacion:
        return fill(ch.pick(C.FUNDACION, r), { n: String(n !== NONE ? n : 7), lugar: this.lugar().intro });
      default:
        if (x) return this.written(x, [a, b], cx);
        return new TB().add(s ?? "Pasó algo que nadie anotó bien.");
    }
  }

  /** Fila anterior a r (dentro de `span` ticks) de uno de esos tipos que nombra a p. */
  private prior(r: number, p: number, kinds: HechoTipo[], span: number): number {
    const st = this.st;
    for (let q = r - 1; q >= 0 && st.t[r] - st.t[q] <= span; q--) if ((st.a[q] === p || st.b[q] === p) && kinds.includes(st.k[q])) return q;
    return -1;
  }
  private priorKind(r: number, kind: HechoTipo, span: number): number {
    const st = this.st;
    for (let q = r - 1; q >= 0 && st.t[r] - st.t[q] <= span; q--) if (st.k[q] === kind) return q;
    return -1;
  }

  // ------------------------------------------------------------------ consultas

  private matches(r: number, q: ConsultaHechos): boolean {
    const st = this.st;
    if (q.kinds && q.kinds.length && !q.kinds.includes(st.k[r])) return false;
    if (q.minImportance && st.i[r] < q.minImportance) return false;
    if (q.person !== undefined) {
      const p = q.person;
      if (st.a[r] !== p && st.b[r] !== p && !(st.k[r] === HechoTipo.Nacimiento && st.n[r] === p)) {
        if (!(st.k[r] === HechoTipo.Hambre && (st.getStr(st.s2[r]) ?? "").split(",").includes(String(p)))) return false;
      }
    }
    return true;
  }

  private range(q: ConsultaHechos): [number, number] {
    const lo = q.fromTick !== undefined ? this.st.lowerBound(q.fromTick) : 0;
    const hi = q.toTick !== undefined ? this.st.lowerBound(q.toTick + 1) : this.st.len;
    return [lo, hi];
  }

  count(q: ConsultaHechos): number {
    const [lo, hi] = this.range(q);
    let n = 0;
    for (let r = lo; r < hi; r++) if (this.matches(r, q)) n++;
    return n;
  }

  facts(q: ConsultaHechos): HechoView[] {
    const [lo, hi] = this.range(q);
    const off = Math.max(0, q.offset ?? 0);
    const lim = q.limit !== undefined ? Math.max(0, q.limit) : Infinity;
    const out: HechoView[] = [];
    let skipped = 0;
    const newest = (q.order ?? "nuevos") === "nuevos";
    for (let j = 0; j < hi - lo && out.length < lim; j++) {
      const r = newest ? hi - 1 - j : lo + j;
      if (!this.matches(r, q)) continue;
      if (skipped++ < off) continue;
      out.push(this.view(r));
    }
    return out;
  }

  /** Un hecho como línea de la crónica. */
  view(r: number): HechoView {
    const st = this.st;
    const cx = new Ctx(new Chooser(`h${st.t[r]}:${r}`));
    const tb = this.frase(r, cx);
    const v: HechoView = { tick: st.t[r], date: formatDate(st.t[r]), kind: st.k[r] as HechoTipo, importance: st.i[r] as 1 | 2 | 3, text: tb.para(st.t[r]) };
    const pe = this.people;
    if (st.k[r] === HechoTipo.Muerte && pe && st.a[r] >= 0 && st.a[r] < pe.count && pe.deathTick[st.a[r]] > 0) v.grave = st.a[r];
    return v;
  }

  // ------------------------------------------------------------------ capítulos

  chapters(): CapituloView[] {
    return this.chapterList().map((c) => ({ id: c.id, title: c.title, fromTick: c.fromTick, toTick: c.toTick, summary: c.summary }));
  }

  private chapterList(): Chapter[] {
    if (this.chaptersCache) return this.chaptersCache;
    const st = this.st;
    const pe = this.people;
    // Tick de la muerte del último fundador (si murieron todos): cambia la generación.
    let lastFounder = -1;
    if (pe) {
      let any = false;
      let alive = false;
      for (let p = 0; p < pe.count; p++) {
        if (!this.founder(p)) continue;
        any = true;
        if (pe.deathTick[p] === 0) alive = true;
        else lastFounder = Math.max(lastFounder, pe.deathTick[p] - 1);
      }
      if (!any || alive) lastFounder = -1;
    }
    const cuts: { t: number; r: number; why: string }[] = [{ t: 0, r: 0, why: "fundacion" }];
    let start = 0;
    let pendingAfter: string | null = null;
    for (let r = 0; r < st.len; r++) {
      const t = st.t[r];
      const k = st.k[r];
      const age = t - start;
      let why: string | null = null;
      if (pendingAfter && t > start) why = pendingAfter;
      else if (k === HechoTipo.Era && st.n[r] !== 0 && st.n[r] !== NONE && t > start) why = st.n[r] > 0 ? "era" : "retroceso";
      else if (k === HechoTipo.Crisis && st.getStr(st.s[r]) === "era_transicion_inicio" && age >= CHAPTER_MIN_YEARS * Y) why = "crisis";
      else if (age >= CHAPTER_MAX_YEARS * Y) {
        const yb = Math.floor(t / Y) * Y;
        if (yb - start >= CHAPTER_MIN_YEARS * Y) {
          cuts.push({ t: yb, r, why: "tiempo" });
          start = yb;
          pendingAfter = null;
        }
      }
      if (why) {
        cuts.push({ t, r, why });
        start = t;
        pendingAfter = null;
      }
      // Cortes "después de": una gran hambruna o la muerte del último fundador cierran el capítulo.
      if (t - start >= CHAPTER_MIN_YEARS * Y) {
        if (k === HechoTipo.Hambre && st.i[r] === 3 && st.n[r] > 0) pendingAfter = "hambre";
        else if (k === HechoTipo.Muerte && t === lastFounder && this.founder(st.a[r])) pendingAfter = "generacion";
      }
    }
    // Capítulo abierto que se pasó de largo sin hechos nuevos: se corta igual por tiempo.
    const now = this.sim.tick;
    while (now - start >= CHAPTER_MAX_YEARS * Y + Y) {
      const yb = start + CHAPTER_MAX_YEARS * Y;
      cuts.push({ t: yb, r: st.lowerBound(yb), why: "tiempo" });
      start = yb;
    }
    const out: Chapter[] = [];
    const titles = new Set<string>();
    for (let c = 0; c < cuts.length; c++) {
      const from = cuts[c].t;
      const next = cuts[c + 1];
      const r0 = st.lowerBound(from);
      const r1 = next ? st.lowerBound(next.t) : st.len;
      const ch: Chapter = { id: c, title: "", fromTick: from, toTick: next ? next.t : null, summary: "", r0, r1, why: cuts[c].why, key: this.keyRow(r0, r1) };
      ch.title = this.title(ch, titles);
      titles.add(ch.title);
      ch.summary = this.summary(ch);
      out.push(ch);
    }
    this.chaptersCache = out;
    return out;
  }

  /** El hecho que define el capítulo (la fila), o -1. */
  private keyRow(r0: number, r1: number): number {
    const st = this.st;
    let best = -1;
    let score = -1;
    for (let r = r0; r < r1; r++) {
      const sc = st.i[r] * 100 + KIND_WEIGHT[st.k[r]] + (st.k[r] === HechoTipo.Muerte && st.n[r] !== 4 ? 20 : 0);
      if (sc > score) {
        score = sc;
        best = r;
      }
    }
    return best;
  }

  /** Personas que más pesan en el capítulo (hasta 3). */
  protagonists(r0: number, r1: number, min = 2): number[] {
    const st = this.st;
    const score = new Map<number, number>();
    for (let r = r0; r < r1; r++) {
      if (st.i[r] < 2) continue;
      const w = st.i[r] * st.i[r];
      for (const p of [st.a[r], st.b[r]]) if (p >= 0) score.set(p, (score.get(p) ?? 0) + w);
    }
    return [...score.entries()]
      .filter((e) => e[1] >= min * 4)
      .sort((x, y) => y[1] - x[1] || x[0] - y[0])
      .slice(0, 3)
      .map((e) => e[0]);
  }

  private title(ch: Chapter, taken: Set<string>): string {
    const st = this.st;
    const chooser = new Chooser(`t${ch.id}:${ch.fromTick}`);
    const r = ch.key;
    const d = dateOf(r >= 0 ? st.t[r] : ch.fromTick);
    const plain = (tb: TB) => tb.text;
    const opts: string[] = [];
    const add = (list: readonly string[], vars: Record<string, Piece>) => {
      for (let k = 0; k < list.length; k++) opts.push(plain(fill(chooser.pick(list, k), vars)));
    };
    const era = this.eraAt(ch.fromTick);
    if (ch.why === "fundacion") add(C.T_FUNDACION, { lugar: this.lugar().plain });
    else if (ch.why === "era") add(C.T_ERA, { era: ERA_NAME.get(era) ?? "era nueva" });
    else if (ch.why === "retroceso") add(C.T_RETROCESO, { era_vieja: ERA_NAME.get(this.eraAt(ch.fromTick - 1)) ?? "era" });
    else if (ch.why === "generacion") add(C.T_GENERACION, { n: String(this.maxGenAt(ch.fromTick)) });
    else if (ch.why === "crisis") add(C.T_CRISIS, {});
    if (r >= 0 && st.i[r] >= 2) {
      const k = st.k[r];
      const a = st.a[r];
      const nm = a >= 0 ? this.name(a) : "";
      if (k === HechoTipo.Hambre) add(C.T_HAMBRE, { estacion: SEASONS[d.season], anio: String(d.year) });
      else if (k === HechoTipo.Muerte && a >= 0) add(C.T_MUERTE, { a: nm });
      else if (k === HechoTipo.Descubrimiento && a >= 0) add(C.T_DESCUBRIMIENTO, { a: nm, saber: (SABER_NAME.get(st.getStr(st.s[r]) ?? "") ?? "lo nuevo").toLowerCase() });
      else if (k === HechoTipo.Obra && a >= 0) {
        const m = /, «([^»]+)»/.exec(st.getStr(st.x[r]) ?? "");
        if (m) opts.push(upperFirst(m[1]));
        else {
          const o = this.obraName(st.t[r], a);
          if (o.gen) opts.push(o.gen.spanish ? upperFirst(o.gen.spanish) : o.gen.word);
        }
        add(C.T_OBRA.slice(1), { a: nm });
      } else if (k === HechoTipo.Lugar && st.getStr(st.s[r]) === "nivel") add(C.T_LUGAR, { n: String(st.n[r]) });
      else if (k === HechoTipo.Era) add(C.T_ERA, { era: ERA_NAME.get(st.getStr(st.s[r]) ?? "") ?? "era nueva" });
    }
    const prot = this.protagonists(ch.r0, ch.r1);
    if (prot.length) add(C.T_PERSONA, { a: this.name(prot[0]) });
    const L = this.palabra("capitulo", `capitulo:${this.sim.seed}:${ch.id}`, "");
    if (L.gen) opts.push(upperFirst(L.gen.spanish ?? L.gen.word));
    add(C.T_TRANQUILO, {});
    for (const o of opts) if (o && !taken.has(o)) return o;
    const base = opts[0] || "Un tiempo";
    return `${base} (año ${dateOf(ch.fromTick).year})`;
  }

  private summary(ch: Chapter): string {
    const from = dateOf(ch.fromTick).year;
    const to = ch.toTick !== null ? dateOf(Math.max(ch.fromTick, ch.toTick - 1)).year : null;
    let clave = "";
    if (ch.key >= 0) clave = this.frase(ch.key, new Ctx(new Chooser(`s${ch.id}`))).text;
    const tpl = to === null ? C.RESUMEN_EN_CURSO : C.RESUMEN;
    return fill(tpl, { desde: String(from), hasta: String(to ?? from), clave }).text.trim();
  }

  /** Era vigente en el tick t (según los hechos Era del registro). */
  eraAt(t: number): string {
    const st = this.st;
    let era = ERAS_DEF[0].id as string;
    for (let r = 0; r < st.len && st.t[r] <= t; r++) if (st.k[r] === HechoTipo.Era) era = st.getStr(st.s[r]) ?? era;
    return era;
  }
  private maxGenAt(t: number): number {
    const pe = this.people;
    if (!pe) return 1;
    let g = 0;
    for (let p = 0; p < pe.count; p++) if (pe.born[p] <= t) g = Math.max(g, pe.gen[p]);
    return Math.max(1, g);
  }

  // ------------------------------------------------------------------ relato

  relato(chapterId: number): RelatoView {
    const list = this.chapterList();
    const ch = list.find((c) => c.id === chapterId) ?? list[list.length - 1];
    const cached = this.relatos.get(ch.id);
    if (cached) return cached;
    const view: RelatoView = {
      chapter: { id: ch.id, title: ch.title, fromTick: ch.fromTick, toTick: ch.toTick, summary: ch.summary },
      paragraphs: this.tell(ch, list.length),
    };
    this.relatos.set(ch.id, view);
    return view;
  }

  private tell(ch: Chapter, total: number): Parrafo[] {
    const st = this.st;
    const pe = this.people;
    const cx = new Ctx(new Chooser(`c${this.sim.seed}:${ch.id}`));
    const pick = <T extends string>(l: readonly T[], k: string | number = "") => cx.ch.pick(l, k);
    // Las frases que salen una vez por capítulo rotan de capítulo en capítulo (no se repiten seguidas en el libro).
    const turn = <T extends string>(l: readonly T[]) => l[(hashString(`${this.sim.seed}|${l[0]}`) + ch.id) % l.length];
    const out: Parrafo[] = [];
    const end = ch.toTick ?? this.sim.tick;
    const lugar = this.lugar();
    // Filas que ya se contaron en la apertura.
    const used = new Set<number>();

    // --- Apertura
    const open: TB[] = [];
    if (ch.why === "fundacion") {
      const fund = st.len > 0 && st.k[0] === HechoTipo.Fundacion ? 0 : -1;
      const founders: number[] = [];
      if (pe) for (let p = 0; p < pe.count && founders.length < 64; p++) if (this.founder(p)) founders.push(p);
      const nf = fund >= 0 && st.n[fund] !== NONE ? st.n[fund] : founders.length;
      if (fund >= 0) used.add(fund);
      open.push(fill(pick(C.FUNDACION), { n: String(nf), lugar: lugar.intro }));
      if (founders.length) {
        const shown = founders.slice(0, 4).map((p) => this.person(p, cx, true));
        open.push(fill(pick(C.FUNDADORES), { lista: shown }));
      }
      const couples: TB[] = [];
      const spirits: string[] = [];
      for (let r = ch.r0; r < ch.r1 && st.t[r] === 0; r++) {
        if (st.k[r] === HechoTipo.Pareja && st.n[r] === 0 && couples.length < 2) {
          couples.push(fill(pick(["{a} y {b} ya llegaron como pareja.", "{a} venía con {b}, su pareja."]), { a: this.person(st.a[r], cx), b: this.person(st.b[r], cx) }));
          used.add(r);
        } else if (st.k[r] === HechoTipo.Pareja && st.n[r] === 0) used.add(r);
        else if (st.k[r] === HechoTipo.Espiritu && !st.getStr(st.x[r])) {
          spirits.push(st.getStr(st.s[r]) ?? "");
          used.add(r);
        }
      }
      open.push(...couples);
      if (spirits.length) open.push(fill(pick(C.F_ESPIRITUS), { lista: spirits.filter(Boolean) }));
    } else {
      const d = dateOf(ch.fromTick);
      const pop = this.popAt(ch.fromTick);
      if (ch.why === "era") open.push(fill(pick(C.APERTURA_ERA), { era: ERA_NAME.get(this.eraAt(ch.fromTick)) ?? "era nueva" }));
      open.push(fill(pick(C.APERTURA), { anio: String(d.year), pop: String(pop), lugar: lugar.piece }));
      if (pe) {
        const elders: { p: number; age: number }[] = [];
        for (let p = 0; p < pe.count; p++) if (this.aliveAt(p, ch.fromTick)) elders.push({ p, age: this.ageAt(p, ch.fromTick) });
        elders.sort((x, y) => y.age - x.age || x.p - y.p);
        const top = elders.slice(0, 2).filter((e) => e.age >= 50);
        if (top.length) open.push(fill(turn(C.MAYORES), { lista: top.map((e) => this.person(e.p, cx, true)) }));
      }
    }
    const prot = this.protagonists(ch.r0, ch.r1);
    if (prot.length >= 2) open.push(fill(turn(C.PROTAGONISTAS), { lista: prot.map((p) => this.person(p, cx)) }));
    out.push(join(open).para(ch.fromTick));

    // --- Cuerpo: un párrafo por año (o dos si hay mucho)
    const y0 = Math.floor(ch.fromTick / Y);
    const y1 = Math.floor((Math.max(ch.fromTick, end - 1)) / Y);
    let prevYear = -10;
    let quiet = 0;
    const hungerWindows = this.hungerWindows(ch.r0, ch.r1);
    const seen = new Map<string, number>();
    for (let yy = y0; yy <= y1; yy++) {
      const ra = Math.max(ch.r0, st.lowerBound(yy * Y));
      const rb = Math.min(ch.r1, st.lowerBound((yy + 1) * Y));
      const sentences = this.yearSentences(ra, rb, yy, used, cx, hungerWindows, seen);
      if (sentences.length === 0) {
        quiet++;
        continue;
      }
      const anio = String(yy + 1);
      const paras: { tb: TB[]; tick: number }[] = [];
      let cur: TB[] = [];
      for (const s of sentences) {
        if (cur.length >= MAX_SENTENCES) {
          paras.push({ tb: cur, tick: yy * Y });
          cur = [];
        }
        cur.push(s.tb);
      }
      if (cur.length) paras.push({ tb: cur, tick: yy * Y });
      // Apertura del año, con los años tranquilos de antes.
      let opener = "";
      if (quiet >= 2) out.push(fill(pick(C.ANIOS_TRANQUILOS), { n: String(quiet) }).para(yy * Y));
      else if (quiet === 1) out.push(fill(pick(C.ANIO_TRANQUILO), { anio: String(yy) }).para((yy - 1) * Y));
      quiet = 0;
      if (yy !== y0 || ch.why !== "fundacion") {
        const list = prevYear === yy - 1 ? C.ANIO_APERTURA : C.ANIO_APERTURA.filter((x) => !x.startsWith("Al año"));
        opener = fill(pick(list, yy), { anio }).text;
      }
      prevYear = yy;
      paras.forEach((p, k) => {
        if (k === 0 && opener) {
          const first = p.tb[0];
          p.tb[0] = withPrefix(opener, first, this.proper());
        }
        out.push(join(p.tb).para(p.tick));
      });
    }
    if (quiet >= 2 && ch.toTick !== null) out.push(fill(pick(C.ANIOS_TRANQUILOS), { n: String(quiet) }).para(end));

    // --- Cierre
    const close: TB[] = [];
    const last = ch.id === total - 1;
    const extinct = last && this.sim.agents.alive === 0 && this.sim.tick > 0;
    if (extinct) close.push(new TB().add(pick(C.EXTINTA)));
    else {
      const pop = ch.toTick !== null ? this.popAt(ch.toTick - 1) : this.sim.agents.alive;
      if (ch.toTick !== null) close.push(fill(turn(C.CIERRE), { pop: String(pop), lugar: lugar.piece }));
      const c = this.counts(ch.fromTick, end);
      const vars = {
        nacieron: c.nac === 1 ? "nació una criatura" : `nacieron ${c.nac} criaturas`,
        murieron: c.mue === 1 ? "murió uno" : `murieron ${c.mue}`,
        cunas: c.nac === 1 ? "una cuna" : `${c.nac} cunas`,
        tumbas: c.mue === 1 ? "una tumba" : `${c.mue} tumbas`,
      };
      if (c.nac > 0 && c.mue > 0) close.push(fill(pick(C.CIERRE_CUENTAS), vars));
      else if (c.nac > 0) close.push(fill(pick(C.CIERRE_SOLO_NAC), vars));
      else if (c.mue > 0) close.push(fill(pick(C.CIERRE_SOLO_MUE), vars));
      if (ch.toTick !== null && pe && this.lastFounderIn(ch.fromTick, ch.toTick)) close.push(new TB().add(pick(C.CIERRE_FUNDADORES)));
      if (ch.toTick === null) close.push(new TB().add(pick(C.EN_CURSO)));
    }
    if (close.length) out.push(join(close).para(end));
    return out;
  }

  /** Nacimientos y muertes en [from, to) (de People si está: exacto aunque se hayan compactado hechos). */
  counts(from: number, to: number): { nac: number; mue: number } {
    const pe = this.people;
    let nac = 0;
    let mue = 0;
    if (pe) {
      for (let p = 0; p < pe.count; p++) {
        if (pe.mother[p] > 0 && pe.born[p] >= from && pe.born[p] < to) nac++;
        const dt = pe.deathTick[p] - 1;
        if (pe.deathTick[p] > 0 && dt >= from && dt < to) mue++;
      }
      return { nac, mue };
    }
    const st = this.st;
    for (let r = st.lowerBound(from); r < st.len && st.t[r] < to; r++) {
      if (st.k[r] === HechoTipo.Nacimiento) nac++;
      if (st.k[r] === HechoTipo.Muerte) mue++;
    }
    return { nac, mue };
  }

  private lastFounderIn(from: number, to: number): boolean {
    const pe = this.people;
    if (!pe) return false;
    let last = -1;
    for (let p = 0; p < pe.count; p++) {
      if (!this.founder(p)) continue;
      if (pe.deathTick[p] === 0) return false;
      last = Math.max(last, pe.deathTick[p] - 1);
    }
    return last >= from && last < to;
  }

  private hungerWindows(r0: number, r1: number): [number, number][] {
    const st = this.st;
    const out: [number, number][] = [];
    let open = -1;
    for (let r = r0; r < r1; r++) {
      if (st.k[r] !== HechoTipo.Hambre) continue;
      if (st.n[r] === 0) open = st.t[r] - 3 * TICKS_PER_DAY;
      else {
        out.push([open >= 0 ? open : st.t[r] - st.n[r] * TICKS_PER_DAY, st.t[r]]);
        open = -1;
      }
    }
    if (open >= 0) out.push([open, Infinity]);
    return out;
  }

  /** Frases de un año: lo notable una por una (lo más importante primero, sin repetir lo mismo), lo menor agrupado. */
  private yearSentences(ra: number, rb: number, yy: number, used: Set<number>, cx: Ctx, hunger: [number, number][], seen: Map<string, number>): { tb: TB; t: number }[] {
    const st = this.st;
    const births: number[] = [];
    const bornMajor: number[] = [];
    const deaths: number[] = [];
    const couples: number[] = [];
    const attacks: number[] = [];
    const minor: number[] = [];
    const major: number[] = [];
    const arrivals = new Map<string, number[]>();
    for (let r = ra; r < rb; r++) {
      if (used.has(r)) continue;
      const k = st.k[r];
      const i = st.i[r];
      switch (k) {
        case HechoTipo.Nacimiento:
          (i >= 2 ? bornMajor : births).push(r);
          continue;
        case HechoTipo.Muerte:
          if (i >= 2) major.push(r);
          else deaths.push(r);
          continue;
        case HechoTipo.Pareja:
          if (st.n[r] === 0) continue; // las que ya llegaron juntas se cuentan en la fundación
          if (i >= 2) major.push(r);
          else couples.push(r);
          continue;
        case HechoTipo.Llegada:
          if (st.a[r] >= 0) {
            const key = `${st.t[r]}|${st.getStr(st.s[r]) ?? ""}`;
            if (!arrivals.has(key)) arrivals.set(key, []);
            arrivals.get(key)!.push(r);
          } else if (i >= 2) major.push(r);
          continue;
        case HechoTipo.Ataque:
          if (i >= 2) major.push(r);
          else attacks.push(r);
          continue;
        case HechoTipo.Carta:
          if (st.n[r] !== NONE) continue; // la respuesta se cuenta con su carta
          (i >= 2 ? major : minor).push(r);
          continue;
        case HechoTipo.Fundacion:
        case HechoTipo.Partida:
          continue;
        case HechoTipo.Espiritu:
          (i >= 2 && st.getStr(st.x[r]) ? major : minor).push(r);
          continue;
        case HechoTipo.Lugar:
        case HechoTipo.Otro:
        case HechoTipo.Encargo:
          if (i >= 2) major.push(r);
          continue;
        default:
          (i >= 2 ? major : minor).push(r);
      }
    }
    // Lo mismo dos veces (la sala que se derrumba, los heridos que vuelven) no se vuelve a contar en el capítulo; una
    // plantilla, a lo sumo dos veces.
    const fresh = (r: number) => {
      const x = st.getStr(st.x[r]);
      const s = st.getStr(st.s[r]);
      if (x && seen.has(`x|${x}`)) return false;
      if (s && st.k[r] !== HechoTipo.Descubrimiento && st.k[r] !== HechoTipo.SaberPerdido && (seen.get(`s|${s}`) ?? 0) >= 2) return false;
      return true;
    };
    const mark = (r: number) => {
      const x = st.getStr(st.x[r]);
      const s = st.getStr(st.s[r]);
      if (x) seen.set(`x|${x}`, 1);
      if (s) seen.set(`s|${s}`, (seen.get(`s|${s}`) ?? 0) + 1);
    };
    const score = (r: number) => {
      const k = st.k[r];
      let sc = st.i[r] * 100 + KIND_WEIGHT[k];
      if (k === HechoTipo.Hito || k === HechoTipo.Encargo) sc -= 60;
      if (k === HechoTipo.Muerte && st.n[r] !== 4) sc += 20;
      if (st.a[r] >= 0 && cx.mentioned.has(st.a[r])) sc += 8; // personajes recurrentes
      return sc;
    };
    const room = Math.max(1, MAX_YEAR_SENTENCES - Math.min(2, arrivals.size));
    // Lo más importante primero, sin repetir lo ya contado (se marca al elegir: dos derrumbes del mismo año cuentan).
    const take = (list: number[], max: number, into: number[]) => {
      for (const r of list) {
        if (into.length >= max) break;
        if (!fresh(r)) continue;
        mark(r);
        into.push(r);
      }
    };
    let pool: number[] = [];
    take(major.slice().sort((x, y) => score(y) - score(x) || x - y), room, pool);
    // Año flaco: algunas cartas menores (las de alguien con nombre primero).
    if (pool.length < 3) take(minor.slice().sort((x, y) => (st.a[y] >= 0 ? 1 : 0) - (st.a[x] >= 0 ? 1 : 0) || x - y), 3, pool);
    // Nacimientos notables: de a uno si son pocos.
    if (bornMajor.length <= 3) pool.push(...bornMajor);
    else births.unshift(...bornMajor);
    pool = pool.sort((x, y) => x - y);
    const out: { tb: TB; t: number; season: number; sad?: boolean }[] = [];
    for (const r of pool) {
      let tb = this.frase(r, cx);
      const t = st.t[r];
      const k = st.k[r];
      // Una carta que ya salió antes en la historia se cuenta corta: solo su primera frase.
      if ((k === HechoTipo.Carta || k === HechoTipo.Espiritu) && !this.firstRows().has(r)) tb = firstSentence(tb);
      if (k === HechoTipo.Muerte && st.n[r] === 1 && hunger.some(([a, b]) => t >= a && t <= b)) tb = withPrefix(cx.ch.pick(C.EN_HAMBRUNA, r), tb, this.proper());
      if (k === HechoTipo.Carta || k === HechoTipo.Crisis) {
        const c = this.choiceOf(r);
        if (c >= 0) {
          const x = st.getStr(st.x[c]);
          // La primera vez, la respuesta entera.
          let res = x ? this.written(x, [st.a[c], st.b[c]], cx) : null;
          // Las siguientes (hasta la tercera), solo si nombra a alguien y en una frase; después, nada.
          if (res && !this.firstRows().has(c)) res = this.ordinal(c) < 3 && res.refs.some((q) => q.kind === "persona") ? firstSentence(res) : null;
          if (res) tb.add(" ").add(withPrefix(cx.ch.pick(C.F_ELECCION, r), res, this.proper(), true));
        }
      }
      out.push({ tb, t, season: dateOf(t).season, sad: k === HechoTipo.Muerte });
    }
    // Llegadas: de a grupos por clan.
    for (const [, rows] of arrivals) {
      const r = rows[0];
      const clan = st.getStr(st.s[r]);
      if (rows.length === 1) out.push({ tb: this.frase(r, cx), t: st.t[r], season: dateOf(st.t[r]).season });
      else {
        const shown = rows.slice(0, 4).map((q) => this.person(st.a[q], cx, true));
        const lista: Piece = rows.length > 4 ? [...shown.slice(0, 3), `${rows.length - 3} más`] : shown;
        out.push({ tb: fill(cx.ch.pick(C.F_LLEGADA_GRUPO, r), { lista, clan: clan ?? "lejano" }), t: st.t[r], season: dateOf(st.t[r]).season });
      }
    }
    out.sort((x, y) => x.t - y.t);
    // Conectores entre frases.
    const res: { tb: TB; t: number }[] = [];
    let prevSeason = -1;
    let prevSad = false;
    out.forEach((s, k) => {
      let tb = s.tb;
      if (k > 0) {
        const season = SEASONS[s.season];
        let pre = "";
        if (prevSad && cx.ch.chance(45, s.t)) pre = cx.ch.pick(C.CONECTORES_PENA, s.t);
        else if (s.season !== prevSeason && !tb.text.includes(season) && cx.ch.chance(60, s.t)) pre = cx.ch.pick(C.CONECTORES_ESTACION, s.t);
        else if (cx.ch.chance(45, s.t)) pre = cx.ch.pick(C.CONECTORES, s.t);
        if (pre.includes("{estacion}") && tb.text.includes(season)) pre = "";
        pre = pre.replace("{estacion}", season);
        tb = withPrefix(pre, tb, this.proper());
      }
      prevSeason = s.season;
      prevSad = !!s.sad;
      res.push({ tb, t: s.t });
    });
    // Lo menor, agrupado al final del año.
    const folded = (kind: HechoTipo) => this.st.foldedCount(yy, kind);
    const nb = births.length + folded(HechoTipo.Nacimiento);
    if (nb > 0) {
      const names = births.slice(0, 4).map((r) => this.person(st.a[r], cx, true));
      if (nb <= 4 && names.length === nb) res.push({ tb: fill(cx.ch.pick(C.F_NACIMIENTOS_VARIOS, yy), { lista: names }), t: yy * Y });
      else if (names.length) res.push({ tb: fill(cx.ch.pick(C.F_NACIMIENTOS_MUCHOS, yy), { n: String(nb), lista: names.slice(0, 3) }), t: yy * Y });
      else res.push({ tb: new TB().add(`Nacieron ${nb} criaturas.`), t: yy * Y });
    }
    const nd = deaths.length + folded(HechoTipo.Muerte);
    if (nd > 0) {
      const names = deaths.slice(0, 4).map((r) => this.person(st.a[r], cx, true));
      if (nd <= 4 && names.length === nd) res.push({ tb: fill(cx.ch.pick(C.F_MUERTES_VARIAS, yy), { lista: names }), t: yy * Y });
      else if (names.length) res.push({ tb: fill(cx.ch.pick(C.F_MUERTES_MUCHAS, yy), { n: String(nd), lista: names.slice(0, 3) }), t: yy * Y });
      else res.push({ tb: new TB().add(`Murieron ${nd}.`), t: yy * Y });
    }
    if (couples.length === 1) res.push({ tb: this.frase(couples[0], cx), t: st.t[couples[0]] });
    else if (couples.length > 1) {
      const tbs = couples.slice(0, 3).map((r) => new TB().add(this.person(st.a[r], cx)).add(" con ").add(this.person(st.b[r], cx)));
      res.push({ tb: fill(cx.ch.pick(C.F_PAREJAS_VARIAS, yy), { lista: tbs }), t: yy * Y });
    }
    if (attacks.length > 0) res.push({ tb: fill(cx.ch.pick(C.F_ATAQUES_VARIOS, yy), { lista: attacks.slice(0, 4).map((r) => this.person(st.a[r], cx)) }), t: yy * Y });
    return res;
  }

  /** Filas que son la primera vez de su plantilla (y opción) en toda la historia. Derivado: caché por versión. */
  private firsts: { ver: number; set: Set<number>; ord: Map<number, number> } | null = null;
  firstRows(): Set<number> {
    return this.ordinals().set;
  }
  /** Cuántas veces salió antes la misma plantilla y opción (0 = la primera). Solo cartas, espíritus y crisis. */
  ordinal(r: number): number {
    return this.ordinals().ord.get(r) ?? 0;
  }
  private ordinals(): { set: Set<number>; ord: Map<number, number> } {
    if (this.firsts && this.firsts.ver === this.ver) return this.firsts;
    const st = this.st;
    const seenKeys = new Map<string, number>();
    const set = new Set<number>();
    const ord = new Map<number, number>();
    for (let r = 0; r < st.len; r++) {
      const key = `${st.k[r]}|${st.s[r]}|${st.n[r]}`;
      const c = seenKeys.get(key) ?? 0;
      seenKeys.set(key, c + 1);
      if (c === 0) set.add(r);
      else ord.set(r, c);
    }
    this.firsts = { ver: this.ver, set, ord };
    return this.firsts;
  }

  /** La respuesta elegida para la carta de la fila r (fila Carta con n, misma plantilla, en los días siguientes), o -1. */
  private choiceOf(r: number): number {
    const st = this.st;
    const s = st.s[r];
    for (let q = r + 1; q < st.len && st.t[q] - st.t[r] <= 4 * TICKS_PER_DAY; q++) if (st.k[q] === HechoTipo.Carta && st.n[q] !== NONE && st.s[q] === s) return q;
    return -1;
  }

  /** Primeras palabras que son nombres propios (no se pasan a minúscula detrás de un conector). */
  private properCache: { n: number; set: Set<string> } | null = null;
  proper(): Set<string> {
    const names = this.sim.names;
    if (this.properCache && this.properCache.n === names.length) return this.properCache.set;
    const set = new Set<string>();
    for (const n of names) set.add(n.split(" ")[0]);
    const lore = loreOf(this.sim);
    if (lore) for (const sp of lore.st.spirits) set.add(sp.n.split(" ")[0]);
    this.properCache = { n: names.length, set };
    return set;
  }

  // ------------------------------------------------------------------ biografía

  biography(person: number): BiografiaView {
    const cached = this.bios.get(person);
    if (cached) return cached;
    const v = this.bio(person);
    if (this.bios.size > 64) this.bios.clear();
    this.bios.set(person, v);
    return v;
  }

  private bio(p: number): BiografiaView {
    const st = this.st;
    const pe = this.people;
    const cx = new Ctx(new Chooser(`b${p}`));
    const pick = <T extends string>(l: readonly T[], k: string | number = "") => cx.ch.pick(l, k);
    const name = this.name(p);
    const view: BiografiaView = { person: p, name, paragraphs: [], facts: [] };
    const rows: number[] = [];
    for (let r = 0; r < st.len; r++) if (this.matches(r, { person: p })) rows.push(r);
    const notable = rows.some((r) => st.i[r] >= 2 && (st.a[r] === p || st.b[r] === p));
    if (notable) {
      const e = this.palabra("epiteto", `epiteto:${this.sim.seed}:${p}`, "");
      // La traducción en castellano ("el Eco del Río"), no la glosa literal palabra por palabra.
      if (e.gen) view.epithet = { word: e.gen.word, gloss: e.gen.spanish ?? e.gen.gloss };
    }
    const valid = !!pe && p >= 0 && p < pe.count;
    const fem = this.female(p);
    const g = { hijo: fem ? "hija" : "hijo", lo: fem ? "la" : "lo", el_ella: fem ? "ella" : "él", su_madre: "su madre" };
    // --- Origen y carácter
    const p1: TB[] = [];
    if (valid) {
      const fecha = formatDate(Math.max(0, pe!.born[p])).replace(/^Día/, "el día");
      const mother = pe!.mother[p] - 1;
      const father = pe!.father[p] - 1;
      if (mother >= 0) {
        const vars: Record<string, Piece> = { ...g, a: this.person(p, cx, true), b: this.person(mother, cx, true), fecha };
        vars.p = father >= 0 ? new TB().add(" y ").add(this.person(father, cx, true)) : "";
        vars.y_padre_bio = father >= 0 ? new TB().add(", y su padre, ").add(this.person(father, cx, true)) : "";
        p1.push(fill(pick(C.BIO_NACIO), vars));
      } else if (pe!.born[p] <= 0) p1.push(fill(pick(C.BIO_FUNDADOR), { a: this.person(p, cx, true), edad_lleg: String(pe!.age0[p]) }));
      else {
        const arr = rows.find((r) => st.k[r] === HechoTipo.Llegada && st.a[r] === p);
        const clan = arr !== undefined ? st.getStr(st.s[arr]) : undefined;
        p1.push(fill(pick(C.BIO_LLEGO), { a: this.person(p, cx, true), fecha, edad_lleg: String(pe!.age0[p]), de_clan: clan ? `, del clan ${clan}` : "" }));
      }
      try {
        const card = pe!.card(p);
        const traits = card.traits.slice(0, 2).map((t) => (fem ? femenino(t.label) : t.label).toLowerCase());
        if (traits.length) p1.push(fill(pick(C.BIO_CARACTER), { ...g, rasgos: traits }));
        const best = card.skills.slice().sort((x, y) => y.level - x.level)[0];
        const of = best ? C.OFICIO[best.skill] : undefined;
        if (best && best.level >= 5) p1.push(fill(pick(C.BIO_OFICIO), { ...g, oficio: of ? of[fem ? 1 : 0] : best.label.toLowerCase() }));
      } catch {
        /* ficha no disponible */
      }
    } else p1.push(new TB().add(`${name}.`));
    view.paragraphs.push(join(p1).para());
    // --- Vida
    const p2: TB[] = [];
    const deeds: number[] = [];
    for (const r of rows) {
      const k = st.k[r];
      if (k === HechoTipo.Pareja && st.n[r] !== 0) {
        const other = st.a[r] === p ? st.b[r] : st.a[r];
        p2.push(fill(pick(C.BIO_PAREJA), { b: this.person(other, cx, true), fecha: formatDate(st.t[r]).replace(/^Día/, "el día") }));
      } else if (k === HechoTipo.Nacimiento && st.a[r] !== p) continue;
      else if (k === HechoTipo.Muerte || k === HechoTipo.Nacimiento || k === HechoTipo.Llegada || k === HechoTipo.Fundacion) continue;
      else if (k === HechoTipo.Pareja) continue;
      else deeds.push(r);
    }
    if (valid) {
      const kids = pe!.childrenOf(p);
      if (kids.length) {
        const shown = kids.slice(0, 5).map((c) => this.person(c, cx, true));
        const lista: Piece = kids.length > 5 ? [...shown.slice(0, 4), `${numero(kids.length - 4)} más`] : shown;
        p2.push(fill(pick(C.BIO_HIJOS), { n: numero(kids.length, this.female(kids[0]) && kids.length === 1), hijos: kids.length === 1 ? (this.female(kids[0]) ? "hija" : "hijo") : "hijos", lista }));
      }
    }
    // Lo que se repite (el mismo derrumbe, la misma carta) se cuenta una vez, con cuántas veces más pasó.
    const reps = new Map<string, number[]>();
    for (const r of deeds) {
      const x = st.getStr(st.x[r]);
      const key = st.k[r] === HechoTipo.Carta || !x ? `${st.k[r]}|${st.s[r]}|${st.n[r]}|${x}` : x;
      const l = reps.get(key);
      if (l) l.push(r);
      else reps.set(key, [r]);
    }
    const uniq = [...reps.values()].map((l) => l[0]);
    const again = new Map<number, number>();
    for (const l of reps.values()) if (l.length > 1) again.set(l[0], l.length - 1);
    uniq.sort((x, y) => st.i[y] - st.i[x] || x - y);
    const shown = uniq.slice(0, 8).sort((x, y) => x - y);
    for (const r of shown) {
      const tb = this.frase(r, cx);
      p2.push(withPrefix(`En el año ${dateOf(st.t[r]).year}, `, tb, this.proper()));
      const n = again.get(r);
      if (n) p2.push(fill(pick(C.BIO_REPITE), { n: n === 1 ? "otra vez" : `otras ${numero(n, true)} veces`, m: numero(n, true) }));
    }
    const rest = deeds.length - shown.reduce((acc, r) => acc + 1 + (again.get(r) ?? 0), 0);
    if (rest > 0) p2.push(new TB().add(`Y ${rest === 1 ? "una cosa" : `${numero(rest, true)} cosas`} más que la crónica guarda.`));
    if (p2.length) view.paragraphs.push(join(p2).para());
    // --- Final
    const p3: TB[] = [];
    if (valid) {
      if (pe!.deathTick[p] > 0) {
        const fecha = formatDate(pe!.deathTick[p] - 1).replace(/^Día/, "el día");
        p3.push(fill(pick(C.BIO_MURIO), { causa: CAUSAS[pe!.deathCause[p]] ?? CAUSAS[0], fecha, edad: String(pe!.ageOf(p)) }));
        const why = pe!.deathWhyHook?.(p);
        if (why) p3.push(new TB().add(why));
      } else p3.push(fill(pick(C.BIO_VIVE), { edad: String(pe!.ageOf(p)) }));
    }
    const lore = loreOf(this.sim);
    if (lore) {
      const titles = lore.st.stories.filter((s) => s.p.includes(p)).map((s) => `«${s.ti}»`);
      if (titles.length) p3.push(fill(pick(C.BIO_RELATOS), { ...g, lista: titles.slice(0, 3) }));
    }
    if (p3.length) view.paragraphs.push(join(p3).para());
    // --- Hechos (los del registro y, si se compactaron, los rearmados de People)
    const facts = rows.map((r) => this.view(r));
    if (valid) {
      const has = (k: HechoTipo) => rows.some((r) => st.k[r] === k && st.a[r] === p);
      const fx = new Ctx(new Chooser(`bf${p}`));
      if (pe!.mother[p] > 0 && !has(HechoTipo.Nacimiento)) {
        const t = pe!.born[p];
        const tb = fill("Nació {a}, {hijo} de {b}.", { ...g, a: this.person(p, fx, true), b: this.person(pe!.mother[p] - 1, fx, true) });
        facts.push({ tick: t, date: formatDate(t), kind: HechoTipo.Nacimiento, importance: 1, text: tb.para(t) });
      }
      if (pe!.deathTick[p] > 0 && !has(HechoTipo.Muerte)) {
        const t = pe!.deathTick[p] - 1;
        const tb = fill("{a} murió de {causa}.", { a: this.person(p, fx, true), causa: CAUSAS[pe!.deathCause[p]] ?? CAUSAS[0] });
        facts.push({ tick: t, date: formatDate(t), kind: HechoTipo.Muerte, importance: 1, text: tb.para(t), grave: p });
      }
    }
    facts.sort((x, y) => x.tick - y.tick);
    view.facts = facts;
    return view;
  }

  // ------------------------------------------------------------------ mitos

  myths(): MitoView[] {
    if (this.mythsCache) return this.mythsCache;
    const lore = loreOf(this.sim);
    const out: MitoView[] = [];
    if (!lore) return (this.mythsCache = out);
    const st = this.st;
    // Los relatos que nacieron como mito (el de cada espíritu) van con su espíritu, más abajo.
    const deformed = lore.st.stories
      .filter((s) => !s.m)
      .map((s) => ({ s, fid: lore.maxFidelity(s) }))
      .map((e) => ({ ...e, stage: lore.stageOf(e.fid, e.s) }))
      .filter((e) => e.stage >= 1)
      .sort((x, y) => y.stage - x.stage || x.s.t - y.s.t || x.s.id - y.s.id);
    for (const { s, fid, stage } of deformed) {
      const cx = new Ctx(new Chooser(`m${s.id}`));
      const texto = lore.storyText(s, fid);
      const tpl = cx.ch.pick(C.MITO_MARCO, s.id);
      const framed = /^(Dicen|Cuentan|En los tiempos)/.test(texto);
      const body = framed ? new TB().add(texto) : fill(tpl, { texto_min: /^(En|Un|Una|La|El|Los|Las|Se|Ya)\b/.test(texto) ? lowerFirst(texto) : texto });
      const paras: Parrafo[] = [body.para(s.t)];
      // Quién lo cuenta todavía.
      let best = -1;
      let bf = -1;
      s.k.forEach((q, j) => {
        if (s.f[j] > bf || (s.f[j] === bf && q < best)) {
          bf = s.f[j];
          best = q;
        }
      });
      const who = best >= 0 ? fill(cx.ch.pick(C.MITO_QUIEN, s.id), { n: String(s.k.length), a: this.person(best, cx, true) }) : new TB().add(cx.ch.pick(C.MITO_NADIE));
      paras.push(who.add(` (${ETAPAS[stage]?.label ?? "Mito"}.)`).para());
      const mv: MitoView = { id: `relato:${s.id}`, title: s.ti, paragraphs: paras };
      // El hecho real: el del registro con el mismo texto y tick.
      const r0 = st.lowerBound(s.t);
      for (let r = r0; r < st.len && st.t[r] === s.t; r++) {
        if (st.getStr(st.x[r]) === s.x || (s.e === "muerte" && st.k[r] === HechoTipo.Muerte && s.p.includes(st.a[r]))) {
          mv.origin = this.view(r);
          break;
        }
      }
      if (!mv.origin && s.e === "muerte") {
        const p = s.p[0];
        const r = this.st.len ? this.findDeath(p) : -1;
        if (r >= 0) mv.origin = this.view(r);
      }
      out.push(mv);
    }
    // Los espíritus: su mito de origen.
    lore.st.spirits.forEach((sp, i) => {
      const cx = new Ctx(new Chooser(`e${i}`));
      const paras: Parrafo[] = [new TB().add(sp.mi).para()];
      paras.push(fill(cx.ch.pick(C.MITO_ESPIRITU, i), { forma: sp.fo }).para());
      out.push({ id: `espiritu:${i}`, title: `${sp.n}, ${sp.ep}`, paragraphs: paras });
    });
    this.mythsCache = out;
    return out;
  }

  private findDeath(p: number): number {
    const st = this.st;
    for (let r = st.len - 1; r >= 0; r--) if (st.k[r] === HechoTipo.Muerte && st.a[r] === p) return r;
    return -1;
  }
}

/** Peso de cada tipo para elegir el hecho que define un capítulo. */
const KIND_WEIGHT: Record<number, number> = {
  [HechoTipo.Fundacion]: 60,
  [HechoTipo.Era]: 55,
  [HechoTipo.Hambre]: 45,
  [HechoTipo.Muerte]: 20,
  [HechoTipo.Obra]: 35,
  [HechoTipo.Descubrimiento]: 30,
  [HechoTipo.Crisis]: 25,
  [HechoTipo.Hito]: 22,
  [HechoTipo.SaberPerdido]: 28,
  [HechoTipo.Lugar]: 15,
  [HechoTipo.Llegada]: 8,
  [HechoTipo.Nacimiento]: 6,
  [HechoTipo.Pareja]: 5,
  [HechoTipo.Carta]: 10,
  [HechoTipo.Encargo]: 4,
  [HechoTipo.Espiritu]: 3,
  [HechoTipo.Ataque]: 12,
  [HechoTipo.Partida]: 1,
  [HechoTipo.Otro]: 0,
};
