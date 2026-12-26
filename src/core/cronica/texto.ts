/**
 * Lo que se arma para leer (fase 6): hechos escritos, capítulos con título, relato por capítulo, biografías y mitos.
 * Todo bajo pedido y con caché por versión: nada de esto corre por tick. Determinista: el "azar" de las variantes sale
 * de un hash del capítulo y del hecho (nunca de los flujos de la partida), así que leer no cambia la simulación.
 *
 * Gramáticas y textos: src/content/cronica.ts. Nombres propios (el lugar, las obras, los epítetos, algunos títulos)
 * con la lengua de la colonia (LenguaApi, cultura 0) si está; sin ella, en castellano.
 */
import type { Sim } from "../sim";
import { People, DEATH_CAUSES } from "../people/people";
import { TEMPLATES } from "../events/director";
import { METAS } from "../events/goals";
import { ADULT_AGE, CHILD_GROWTH } from "../people/life";
import { SEASONS, TICKS_PER_DAY, TICKS_PER_YEAR, dateOf, formatDate } from "../calendar";
import { hashString } from "../rng";
import { loreOf, spiritFem, memoriaDelPueblo, mitoEnMemoria } from "../lore";
import { ETAPAS } from "../../content/tradicion";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { edadEnAnios } from "../../content/voz";
import { ERAS_DEF } from "../../content/eras";
import * as C from "../../content/cronica";
import * as H from "../../content/cronica-hilos";
import { H_SEQUIA_SIGUE } from "../../content/sequia";
import { CAUSA_TEXTO } from "../../content/historia";
import { ANIO_ESCRITO } from "../../content/escrito";
import {
  HechoTipo,
  LLEGADA_SIN_FUEGO,
  type BiografiaView,
  type CapituloView,
  HECHOS_CON_APODO,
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
import { caidaDatos, contextoDe, hiloDe, hilosDelCapitulo, indiceDe, type CaidaDatos, type ContextoHilos, type Hilo } from "./hilos";

const CAUSA_HAMBRE_N = (DEATH_CAUSES as readonly string[]).indexOf("hambre");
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
/** Las causas de muerte son las de People (AUD6-06): una sola lista. */
const CAUSAS: readonly string[] = DEATH_CAUSES;
const CAUSA_VEJEZ = CAUSAS.indexOf("vejez");
const CAUSA_HAMBRE = CAUSAS.indexOf("hambre");
/** Hitos de población (alcanzar N almas): no se cuentan si la colonia ya llegó con N o más (REV6-06). */
const HITO_POBLACION = new Map<string, number>();
for (const [id, m] of METAS) if (m.meta.tipo === "alcanzar" && m.meta.m === "poblacion") HITO_POBLACION.set(id, m.meta.v);
/** Plantillas cuyas opciones o efectos traen gente: su llegada ya se cuenta con el hecho Llegada (REV6-06). */
const TRAE_GENTE = new Set<string>();
for (const [id, t] of TEMPLATES) {
  const efs = [...(t.efectos ?? []), ...(t.opciones ?? []).flatMap((o) => o.efectos)];
  if (efs.some((e) => e.tipo === "llegaColono" || e.tipo === "llegaMigrantes")) TRAE_GENTE.add(id);
}
/** Títulos de relatos con datos para desempatar ("¡Derrumbe! (Elva, año 3)"): en el texto, solo el título (REV6-10). */
const TITULO_CON_DATOS = /«([^«»]*?) \((?:[^()«»]*?, )?(?:(?:primavera|verano|otoño|invierno) del )?año \d+\)(?: · \d+)?»/g;
export function cleanTitles(x: string): string {
  return x.replace(TITULO_CON_DATOS, "«$1»");
}
/** Título de un relato sin los datos de desempate. */
export function baseTitle(ti: string): string {
  return ti.replace(/ \((?:[^()]*?, )?(?:(?:primavera|verano|otoño|invierno) del )?año \d+\)(?: · \d+)?$/, "");
}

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

/** La frase sin el comienzo que calza con `re` (las referencias se corren), o la misma si no calza. */
function dropLead(tb: TB, re: RegExp): TB {
  const m = re.exec(tb.text);
  if (!m || m.index !== 0) return tb;
  const n = m[0].length;
  const out = new TB();
  out.text = tb.text.slice(n);
  out.refs = tb.refs.filter((r) => r.at >= n).map((r) => ({ ...r, at: r.at - n }));
  return out;
}

/** Fin de la primera frase (después del punto), fuera de «…» (REV6-03), o -1. */
export function sentenceEnd(text: string): number {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "«") depth++;
    else if (ch === "»") depth = Math.max(0, depth - 1);
    else if (depth === 0 && (ch === "." || ch === "!" || ch === "?") && /\s/.test(text[i + 1] ?? "")) return i + 1;
  }
  return -1;
}

/** Solo la primera frase (con sus referencias). */
export function firstSentence(tb: TB): TB {
  const end = sentenceEnd(tb.text);
  if (end < 0) return tb;
  const out = new TB();
  out.text = tb.text.slice(0, end);
  out.refs = tb.refs.filter((r) => r.at + r.len <= end);
  return out;
}

/** Lo que antecede a una elección ("Se decidió así: "), salvo que ya diga que se decidió. */
function eleccion(cx: Ctx, r: number, res: TB): string {
  if (/^(Se decidió|Se resolvió|Se eligió|La colonia (decidió|resolvió|eligió))/.test(res.text)) return "";
  return cx.ch.pick(C.F_ELECCION, r);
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
/** Una cuenta suelta: en letras hasta diez ("uno", "siete"), en cifras desde 11 (REV6-15). */
export function cuenta(n: number): string {
  if (n === 1) return "uno";
  return n >= 0 && n <= 10 ? NUMEROS[n] : String(n);
}
/** "una vez", "dos veces", "doce veces". */
export function veces(n: number): string {
  return n === 1 ? "una vez" : `${numero(n)} veces`;
}

class Chooser {
  private last = new Map<readonly string[], number>();
  /** Veces que salió cada variante de cada lista en esta vista (un capítulo, una biografía…). */
  private used = new Map<readonly string[], number[]>();
  private n = 0;
  constructor(private readonly salt: string) {}
  /**
   * Una variante al azar (determinista), nunca la misma que la última vez y siempre una de las menos usadas
   * en esta vista: una plantilla no vuelve hasta que salieron todas las demás (AUD6-02, decisiones 2026-12-19).
   */
  pick<T extends string>(list: readonly T[], key: string | number = ""): T {
    const h = hashString(`${this.salt}|${key}|${this.n++}`);
    const len = list.length;
    let k = h % len;
    const prev = this.last.get(list as readonly string[]);
    if (len > 1 && prev === k) k = (k + 1 + (h >>> 8) % (len - 1)) % len;
    let counts = this.used.get(list as readonly string[]);
    if (!counts) this.used.set(list as readonly string[], (counts = new Array<number>(len).fill(0)));
    let min = counts[0];
    for (let i = 1; i < len; i++) if (counts[i] < min) min = counts[i];
    if (counts[k] > min) {
      // La siguiente de las menos usadas (sin volver a la última si hay otra).
      for (let d = 1; d < len; d++) {
        const j = (k + d) % len;
        if (counts[j] === min && (j !== prev || len === 2)) {
          k = j;
          break;
        }
      }
    }
    counts[k]++;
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

/** Repeticiones de un capítulo (AUD6-02): frases propias por clave y filas que se juntan al final. */
interface Repeticiones {
  own: Map<string, number>;
  fold: Map<string, number[]>;
  /** Saberes nuevos contados con frase propia en el capítulo, y los que pasaron el tope y se juntan al final. */
  saberes: number;
  saberFold: number[];
}
/**
 * Saberes nuevos con frase propia por capítulo; los demás se juntan en una frase al final. Con cuatro variantes por
 * lista (F_DESCUBRIMIENTO y F_DESCUBRIMIENTO_DOS; seis F_DESCUBRIMIENTO_PORQUE) y el elegidor que rota las menos
 * usadas, doce no repiten ninguna frase más de tres veces en el capítulo (AUD6-02; docs/decisiones.md, "Arreglos de la
 * batería lenta: los saberes de un capítulo se juntan").
 */
const SABERES_POR_CAPITULO = 12;
/** Tipos que se juntan cuando se repiten. */
const GROUPED = new Set<number>([HechoTipo.Carta, HechoTipo.Otro, HechoTipo.Espiritu, HechoTipo.Encargo, HechoTipo.Hito, HechoTipo.Lugar]);
/** Veces que una misma cosa puede contarse como frase propia en todo el libro; después, solo junta (AUD6-02). */
const OWN_IN_BOOK = 4;
/** Desde esta vez en el libro, una repetición ya es costumbre: se junta con las otras en una frase sin nombres. */
const HABITUAL = 12;
const OTRA_VEZ_N = ["", "otra vez", "tercera vez", "cuarta vez", "quinta vez", "sexta vez"];

/** Contexto de una vista: quién ya se nombró (la segunda vez va solo el nombre de pila) y las variantes. */
class Ctx {
  mentioned = new Set<number>();
  /** Causas ya dichas en esta vista (hilos): la misma causa no se repite. */
  causas = new Set<string>();
  constructor(readonly ch: Chooser) {}
}

/** Lo que sale del Relato y va en la línea del final del capítulo (hilos): nacimientos, saberes y obras comunes. */
interface Aparte {
  nacidos: number[];
  sinNombre: number;
  saberes: number[];
  obras: number[];
  /** Filas contadas con frase propia (para medir que lo de importancia 3 no quede fuera). */
  contados: Set<number>;
  /** Hechos que no se cuentan (los hitos del día de la caída). */
  fuera: (r: number) => boolean;
  /** Frases que cada año ya tuvo en los hilos (resta lugar al párrafo del año). */
  enHilo: Map<number, number>;
}

export class Lector {
  private ver = -1;
  private chaptersCache: Chapter[] | null = null;
  /** Relatos armados, con la firma de lo que los define (AUD6-12: los de capítulos cerrados sobreviven a hechos nuevos). */
  private relatos = new Map<number, { sig: string; view: RelatoView; contados: Set<number> }>();
  /** Firma de la tradición y la lengua (si cambia, se rearma todo). */
  private textSig = "";
  private bios = new Map<number, BiografiaView>();
  private mythsCache: MitoView[] | null = null;

  constructor(
    readonly sim: Sim,
    readonly st: HechoStore,
    readonly lengua: () => LenguaApi | null,
  ) {}

  setVersion(ver: number, _rev: number, textSig = ""): void {
    if (ver === this.ver) return;
    this.ver = ver;
    this.chaptersCache = null;
    if (textSig !== this.textSig) {
      this.textSig = textSig;
      this.relatos.clear();
    }
    this.bios.clear();
    this.mythsCache = null;
  }

  /** Firma de un capítulo: si no cambia, su relato tampoco (cerrado y sin respuestas pendientes de sus cartas). */
  private relatoSig(ch: Chapter): string | null {
    if (ch.toTick === null) return null;
    const st = this.st;
    const tail = st.lowerBound(ch.toTick + 4 * TICKS_PER_DAY + 1);
    if (tail >= st.len && this.sim.tick <= ch.toTick + 4 * TICKS_PER_DAY) return null;
    return `${ch.fromTick}|${ch.toTick}|${ch.r0}|${ch.r1}|${tail}|${st.folded}|${ch.title}|${ch.summary}`;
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
    let text = cleanTitles(x);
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
            const fiera = this.fieraDe(st.getStr(st.s[prev]));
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
        if (a < 0) return fill(ch.pick(n === 1 ? C.F_VISITA_UNO : C.F_VISITA, r), { n: cuenta(n !== NONE ? n : 2), quienes: s2 ?? "viajeros", clan: s ?? "lejano" }); // en letras (Una sola voz)
        // Cimiento 16: si al llegar no había hoguera encendida, las frases que no hablan de fuego.
        const sinFuego = n === LLEGADA_SIN_FUEGO;
        return s
          ? fill(ch.pick(sinFuego ? C.F_LLEGADA_SIN_FUEGO : C.F_LLEGADA, r), { a: this.person(a, cx, true), clan: s })
          : fill(ch.pick(sinFuego ? C.F_LLEGADA_SIN_CLAN_SIN_FUEGO : C.F_LLEGADA_SIN_CLAN, r), { ...gender, a: this.person(a, cx, true) });
      }
      case HechoTipo.Partida:
        return fill(ch.pick(C.F_VISITA_SE_VAN, r), { quienes: s2 ?? "viajeros", clan: s ?? "lejano" });
      case HechoTipo.Descubrimiento: {
        if (n === 1) return fill(ch.pick(C.F_RECUERDO, r), { a: a >= 0 ? this.person(a, cx) : "alguien", saber: this.saber(s) });
        if (s2) {
          // La chispa está escrita con quien tuvo la idea (b si es otra persona que a: REV6-01).
          const two = b >= 0 && b !== a;
          const why = this.written(s2, two ? [b, a] : a >= 0 ? [a] : [], cx);
          const min = new TB().add(why);
          min.text = /^[A-ZÁÉÍÓÚ][a-záéíóúñ]+ [a-z]/.test(min.text) && !min.refs.some((q) => q.at === 0) ? lowerFirst(min.text) : min.text;
          const who: Piece = a >= 0 ? this.person(a, cx) : "alguien";
          if (two) return fill(ch.pick(C.F_DESCUBRIMIENTO_DOS, r), { porque: why, porque_min: min, a: who, b: this.person(b, cx), saber: this.saber(s) });
          return fill(ch.pick(C.F_DESCUBRIMIENTO_PORQUE, r), { porque: why, porque_min: min, a: who, saber: this.saber(s) });
        }
        const who: Piece = a >= 0 ? this.person(a, cx) : "alguien";
        return fill(ch.pick(C.F_DESCUBRIMIENTO, r), { a: who, saber: this.saber(s) });
      }
      case HechoTipo.SaberPerdido: {
        const prev = this.priorKind(r, HechoTipo.Muerte, TICKS_PER_DAY);
        if (prev >= 0 && st.a[prev] >= 0) return fill(ch.pick(C.F_SABER_PERDIDO_TRAS, r), { a: this.person(st.a[prev], cx), saber: this.saber(s), el: this.female(st.a[prev]) ? "ella" : "él" });
        return fill(ch.pick(C.F_SABER_PERDIDO, r), { saber: this.saber(s) });
      }
      case HechoTipo.Era:
        // El legado entre paréntesis de eras/ (REV5-13) se cuenta como frase: "(Edad Dorada)" → ", y fue una Edad Dorada".
        if (x) return this.written(x.replace(/\s*\(sin legado especial\)/, "").replace(/\s*\((Edad Dorada|Edad Oscura)\)\./, (_m, e: string) => `: empezaba una ${e}.`), [], cx);
        return fill(n === -1 ? "La colonia volvió a la {era}." : "La colonia entró en la {era}.", { era: ERA_NAME.get(s ?? "") ?? "era nueva" });
      case HechoTipo.Obra: {
        const base = x ? this.written(x, [a, b], cx) : fill("{a} creó una obra.", { a: this.person(a, cx) });
        const o = this.obraName(t, a);
        // Si el texto ya trae el nombre en la lengua ("creó Ruke Drit, «la Piedra de la Madre»"), no se le pone otro.
        if (!o.gen || (x && x.includes("«"))) return base;
        return join([base]).add(fill(ch.pick(C.F_OBRA_NOMBRE, r), { obra: o.piece }));
      }
      case HechoTipo.Ataque: {
        const fiera = this.fieraDe(s);
        return fill(ch.pick(n === 1 ? C.F_ATAQUE_GRAVE : C.F_ATAQUE, r), { ...gender, a: this.person(a, cx), fiera });
      }
      case HechoTipo.Hambre: {
        if (n === 0 || n === NONE) return fill(ch.pick(C.F_HAMBRE_INICIO, r), {});
        const tb = fill(ch.pick(C.F_HAMBRE, r), { dias: n === 1 ? "un día" : `${cuenta(n)} días` });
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
        return fill(ch.pick(C.FUNDACION, r), { n: cuenta(n !== NONE ? n : 7), lugar: this.lugar().intro });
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

  /** ¿La fila r cumple la consulta? (la persona se filtra con el índice: ver `candidates`). */
  private matches(r: number, q: ConsultaHechos): boolean {
    const st = this.st;
    if (q.kinds && q.kinds.length && !q.kinds.includes(st.k[r])) return false;
    if (q.minImportance && st.i[r] < q.minImportance) return false;
    if (q.city !== undefined && Math.max(0, st.c[r]) !== q.city) return false;
    if (q.prefijo !== undefined && !(st.s[r] >= 0 && (st.getStr(st.s[r]) ?? "").startsWith(q.prefijo))) return false;
    return true;
  }

  private range(q: ConsultaHechos): [number, number] {
    const lo = q.fromTick !== undefined ? this.st.lowerBound(q.fromTick) : 0;
    const hi = q.toTick !== undefined ? this.st.lowerBound(q.toTick + 1) : this.st.len;
    return [lo, hi];
  }

  /** Filas candidatas en orden cronológico: las de la persona (índice, AUD6-11) o todas las del rango. */
  private candidates(q: ConsultaHechos): number[] {
    const [lo, hi] = this.range(q);
    const out: number[] = [];
    if (q.person !== undefined) {
      for (const r of this.st.rowsOf(q.person)) if (r >= lo && r < hi && this.matches(r, q)) out.push(r);
    } else for (let r = lo; r < hi; r++) if (this.matches(r, q)) out.push(r);
    return out;
  }

  count(q: ConsultaHechos): number {
    if (q.seleccion) return this.seleccion(q, Infinity).length;
    if (q.person !== undefined) return this.candidates(q).length;
    const [lo, hi] = this.range(q);
    let n = 0;
    for (let r = lo; r < hi; r++) if (this.matches(r, q)) n++;
    return n;
  }

  facts(q: ConsultaHechos): HechoView[] {
    if (q.seleccion) return this.seleccion(q, q.limit ?? (q.seleccion === "fin" ? 4 : 3)).map((r) => this.view(r, true));
    const off = Math.max(0, q.offset ?? 0);
    const lim = q.limit !== undefined ? Math.max(0, q.limit) : Infinity;
    const out: HechoView[] = [];
    const newest = (q.order ?? "nuevos") === "nuevos";
    if (q.person !== undefined) {
      const rows = this.candidates(q);
      if (newest) rows.reverse();
      for (let j = off; j < rows.length && out.length < lim; j++) out.push(this.view(rows[j]));
      return out;
    }
    const [lo, hi] = this.range(q);
    let skipped = 0;
    for (let j = 0; j < hi - lo && out.length < lim; j++) {
      const r = newest ? hi - 1 - j : lo + j;
      if (!this.matches(r, q)) continue;
      if (skipped++ < off) continue;
      out.push(this.view(r));
    }
    return out;
  }

  // ------------------------------------------------------------------ lo que se cuenta (REV6-05)

  /** ¿Es rutina? (no va en el resumen ni en lo que se contará: encargos cumplidos, respuestas sueltas, niveles). */
  private routine(r: number): boolean {
    const st = this.st;
    const k = st.k[r];
    if (k === HechoTipo.Encargo || k === HechoTipo.Partida || k === HechoTipo.Fundacion) return true;
    if (k === HechoTipo.Carta && st.n[r] !== NONE) return true;
    if (k === HechoTipo.Lugar && st.getStr(st.s[r]) === "nivel" && st.i[r] < 2) return true;
    if (k === HechoTipo.Hito && this.foundersCovered(r)) return true;
    return false;
  }

  /** Hito de población que ya cumplían los que fundaron la colonia ("llegó a diez almas" con diez fundadores). */
  private foundersCovered(r: number): boolean {
    const v = HITO_POBLACION.get(this.st.getStr(this.st.s[r]) ?? "");
    if (v === undefined) return false;
    const f = this.st.len > 0 && this.st.k[0] === HechoTipo.Fundacion && this.st.n[0] !== NONE ? this.st.n[0] : 0;
    return f >= v;
  }

  /** Clave de "lo mismo otra vez": la plantilla (o el texto) del hecho. */
  sameKey(r: number): string {
    const st = this.st;
    const k = st.k[r];
    if (k === HechoTipo.Espiritu && st.s2[r] >= 0) return `e|${st.getStr(st.s2[r])}`;
    if ((k === HechoTipo.Carta || k === HechoTipo.Otro || k === HechoTipo.Encargo || k === HechoTipo.Hito || k === HechoTipo.Crisis) && st.s[r] >= 0) return `s|${st.getStr(st.s[r])}`;
    const x = st.getStr(st.x[r]);
    if (x) return `x|${x}`;
    if (k === HechoTipo.Descubrimiento || k === HechoTipo.SaberPerdido) return `${k}|${st.getStr(st.s[r])}`;
    // La misma persona herida dos veces cuenta una en lo que se cuenta suelto (fin, resumen).
    if (k === HechoTipo.Ataque && st.a[r] >= 0) return `${k}|a${st.a[r]}`;
    return `${k}|${r}`;
  }

  /** Peso para contar: importancia, tipo, primeras veces y si nombra a alguien. */
  private weight(r: number): number {
    const st = this.st;
    const k = st.k[r];
    let w = st.i[r] * 100 + KIND_WEIGHT[k];
    if (st.a[r] >= 0) w += 25;
    if (k === HechoTipo.Muerte && st.n[r] !== CAUSA_VEJEZ) w += 20;
    if (this.firstRows().has(r)) w += 15;
    if (k === HechoTipo.Hito || k === HechoTipo.Carta) w -= 30;
    return w;
  }

  /** Filas elegidas para "fin" o "resumen", en orden cronológico. */
  seleccion(q: ConsultaHechos, limit: number): number[] {
    const st = this.st;
    const lim = Math.max(0, Math.min(limit, 50));
    if (lim === 0) return [];
    const [lo, hi] = this.range(q);
    const keys = new Set<string>();
    const texts = new Set<string>();
    const chosen: number[] = [];
    const take = (r: number): boolean => {
      if (chosen.includes(r)) return false;
      const key = this.sameKey(r);
      const text = this.view(r).text.text;
      if (keys.has(key) || texts.has(text)) return false;
      keys.add(key);
      texts.add(text);
      chosen.push(r);
      return true;
    };
    const pool: number[] = [];
    for (let r = lo; r < hi; r++) if (st.i[r] >= 2 && !this.routine(r) && this.matches(r, q)) pool.push(r);
    if (q.seleccion === "fin") {
      // La fundación.
      for (let r = lo; r < hi && chosen.length < 1; r++) if (st.k[r] === HechoTipo.Fundacion) take(r);
      // Lo que terminó la partida: las últimas muertes y la hambruna de los últimos días.
      const endSlots = Math.max(1, Math.min(2, lim - chosen.length - 1));
      const last = hi > lo ? st.t[hi - 1] : 0;
      const ending: number[] = [];
      for (let r = hi - 1; r >= lo && ending.length < endSlots && last - st.t[r] <= Y; r--) {
        const k = st.k[r];
        if (k === HechoTipo.Muerte || k === HechoTipo.Hambre || k === HechoTipo.SaberPerdido || (k === HechoTipo.Era && st.n[r] === -1)) ending.push(r);
      }
      // Sin muertes ni hambre al final: lo último notable.
      if (ending.length === 0) for (let r = hi - 1; r >= lo && ending.length < 1; r--) if (pool.includes(r) && st.k[r] !== HechoTipo.Fundacion) ending.push(r);
      // Lo más pesado del medio, repartido en el tiempo (un año ya contado pesa menos).
      const mid = pool.filter((r) => !ending.includes(r) && st.k[r] !== HechoTipo.Fundacion);
      const room = lim - chosen.length - Math.min(ending.length, endSlots);
      const years = new Set<number>();
      for (const r of ending) years.add(Math.floor(st.t[r] / Y));
      while (chosen.length < 1 + room) {
        let best = -1;
        let bw = -Infinity;
        for (const r of mid) {
          if (chosen.includes(r)) continue;
          const w = this.weight(r) - (years.has(Math.floor(st.t[r] / Y)) ? 60 : 0);
          if (w > bw) {
            bw = w;
            best = r;
          }
        }
        if (best < 0) break;
        mid.splice(mid.indexOf(best), 1);
        if (take(best)) years.add(Math.floor(st.t[best] / Y));
      }
      for (const r of ending) if (chosen.length < lim) take(r);
      for (const r of mid) if (chosen.length < lim) take(r);
    } else {
      const sorted = pool.slice().sort((x, y) => this.weight(y) - this.weight(x) || y - x);
      for (const r of sorted) if (chosen.length < lim) take(r);
      // Sin nada notable: lo que nombra a alguien, aunque sea menor.
      if (chosen.length < lim)
        for (let r = hi - 1; r >= lo && chosen.length < lim; r--) if (st.i[r] === 1 && st.a[r] >= 0 && !this.routine(r) && this.matches(r, q) && st.k[r] !== HechoTipo.Pareja) take(r);
    }
    return chosen.sort((x, y) => x - y);
  }

  /** Un hecho como línea de la crónica. */
  view(r: number, withChoice = false): HechoView {
    const st = this.st;
    const cx = new Ctx(new Chooser(`h${st.t[r]}:${r}`));
    let tb = this.frase(r, cx);
    // En lo que se cuenta suelto (fin, resumen), la carta va con lo que se eligió (REV6-07); en el registro, la elección
    // es su propia línea.
    if (withChoice && (st.k[r] === HechoTipo.Carta || st.k[r] === HechoTipo.Crisis)) {
      const c = this.choiceOf(r);
      const x = c >= 0 ? st.getStr(st.x[c]) : undefined;
      if (x) {
        const res = firstSentence(this.written(x, [st.a[c], st.b[c]], cx));
        tb = join([tb, withPrefix(eleccion(cx, r, res), res, this.proper(), true)]);
      }
    }
    const v: HechoView = { tick: st.t[r], date: formatDate(st.t[r]), kind: st.k[r] as HechoTipo, importance: st.i[r] as 1 | 2 | 3, text: tb.para(st.t[r]) };
    const pe = this.people;
    if (st.k[r] === HechoTipo.Muerte && pe && st.a[r] >= 0 && st.a[r] < pe.count && pe.deathTick[st.a[r]] > 0) v.grave = st.a[r];
    // (Hilos) La causa, quiénes estaban y el hilo: para el Registro y para las cartas que citan lo vivido.
    const causa = this.causaDe(r);
    if (causa) v.causa = causa;
    const ps = this.personasDe(r);
    if (ps.length) v.personas = ps;
    const hilo = this.hiloDe(r);
    if (hilo) v.hilo = hilo;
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
    // Los cortes caen al empezar un año (REV6-15: dos capítulos no comparten año): una era nueva que llega a mitad de
    // año abre el capítulo desde el principio de ese año; una gran hambruna o la muerte del último fundador lo cierran
    // al terminar el año.
    const cuts: { t: number; why: string }[] = [{ t: 0, why: "fundacion" }];
    let start = 0;
    let pendingAfter: { at: number; why: string } | null = null;
    const cut = (t: number, why: string) => {
      cuts.push({ t, why });
      start = t;
      pendingAfter = null;
    };
    for (let r = 0; r < st.len; r++) {
      const t = st.t[r];
      const k = st.k[r];
      if (pendingAfter && t >= pendingAfter.at) cut(pendingAfter.at, pendingAfter.why);
      const yb = Math.floor(t / Y) * Y;
      const age = t - start;
      if (k === HechoTipo.Era && st.n[r] !== 0 && st.n[r] !== NONE && t > 0) {
        const why = st.n[r] > 0 ? "era" : "retroceso";
        if (yb > start) cut(yb, why);
        else if (cuts.length > 1 && cuts[cuts.length - 1].t === start && cuts[cuts.length - 1].why !== "fundacion") cuts[cuts.length - 1].why = why;
      } else if (k === HechoTipo.Crisis && st.getStr(st.s[r]) === "era_transicion_inicio" && age >= CHAPTER_MIN_YEARS * Y && yb > start) cut(yb, "crisis");
      else if (age >= CHAPTER_MAX_YEARS * Y && yb - start >= CHAPTER_MIN_YEARS * Y) cut(yb, "tiempo");
      // Cortes "después de": una gran hambruna o la muerte del último fundador cierran el capítulo con su año.
      if (t - start >= CHAPTER_MIN_YEARS * Y && !pendingAfter) {
        if (k === HechoTipo.Hambre && st.i[r] === 3 && st.n[r] > 0) pendingAfter = { at: yb + Y, why: "hambre" };
        else if (k === HechoTipo.Muerte && t === lastFounder && this.founder(st.a[r])) pendingAfter = { at: yb + Y, why: "generacion" };
      }
    }
    // Capítulo abierto que se pasó de largo sin hechos nuevos: se corta igual por tiempo.
    const now = this.sim.tick;
    const pa = pendingAfter as { at: number; why: string } | null;
    if (pa && now >= pa.at) cut(pa.at, pa.why);
    while (now - start >= CHAPTER_MAX_YEARS * Y + Y) cut(start + CHAPTER_MAX_YEARS * Y, "tiempo");
    // (Caída, 2026-12-25) En una colonia que cayó no hay capítulo después de la última muerte ("la colonia tenía cero
    // almas"): lo que se cortaría después queda en el último capítulo, que cuenta la caída.
    const caida = caidaDatos(pe, this.sim.agents.alive);
    if (caida) for (let c = cuts.length - 1; c > 0 && cuts[c].t > caida.fin; c--) cuts.pop();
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
    let score = -Infinity;
    for (let r = r0; r < r1; r++) {
      if (st.k[r] !== HechoTipo.Fundacion && this.routine(r)) continue;
      // Lo que ya pasó antes (el derrumbe número diez) no define un capítulo si hay otra cosa: suele ir junto, no contado.
      const again = GROUPED.has(st.k[r]) && this.sameOrdinal(r) >= 1 ? 150 : 0;
      const sc = st.i[r] * 100 + KIND_WEIGHT[st.k[r]] + (st.k[r] === HechoTipo.Muerte && st.n[r] !== CAUSA_VEJEZ ? 20 : 0) - again;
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
    const era = this.chapterEra(ch);
    if (ch.why === "fundacion") add(C.T_FUNDACION, { lugar: this.lugar().plain });
    else if (ch.why === "era") add(C.T_ERA, { era: ERA_NAME.get(era) ?? "era nueva" });
    else if (ch.why === "retroceso") add(C.T_RETROCESO, { era_vieja: ERA_NAME.get(this.eraAt(ch.fromTick - 1)) ?? "era" });
    else if (ch.why === "generacion") add(C.T_GENERACION, { n: String(this.maxGenAt(ch.fromTick)) });
    else if (ch.why === "crisis") add(this.hard(ch.r0, ch.r1) ? C.T_CRISIS : C.T_CRISIS_CALMA, {});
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

  /** ¿Hubo hambre, muertes que no fueran de vejez o saber perdido entre esas filas? */
  private hard(r0: number, r1: number): boolean {
    const st = this.st;
    for (let r = r0; r < r1; r++) {
      const k = st.k[r];
      if (k === HechoTipo.Hambre || k === HechoTipo.SaberPerdido || (k === HechoTipo.Era && st.n[r] === -1)) return true;
      if (k === HechoTipo.Muerte && st.n[r] !== CAUSA_VEJEZ) return true;
    }
    return false;
  }

  private summary(ch: Chapter): string {
    const from = dateOf(ch.fromTick).year;
    const to = ch.toTick !== null ? dateOf(Math.max(ch.fromTick, ch.toTick - 1)).year : null;
    let clave = "";
    if (ch.key >= 0) clave = this.frase(ch.key, new Ctx(new Chooser(`s${ch.id}`))).text;
    const tpl = to === null ? C.RESUMEN_EN_CURSO : C.RESUMEN;
    return fill(tpl, { desde: String(from), hasta: String(to ?? from), clave }).text.trim();
  }

  /** La era del capítulo: la que empieza en él si es un capítulo de era (el corte va al principio del año). */
  private chapterEra(ch: Chapter): string {
    const st = this.st;
    if (ch.why === "era" || ch.why === "retroceso")
      for (let r = ch.r0; r < ch.r1; r++) if (st.k[r] === HechoTipo.Era && st.s[r] >= 0) return st.getStr(st.s[r])!;
    return this.eraAt(ch.fromTick);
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
    const sig = this.relatoSig(ch) ?? `v${this.ver}`;
    const cached = this.relatos.get(ch.id);
    if (cached && cached.sig === sig) return cached.view;
    const contados = new Set<number>();
    const view: RelatoView = {
      chapter: { id: ch.id, title: ch.title, fromTick: ch.fromTick, toTick: ch.toTick, summary: ch.summary },
      paragraphs: this.tell(ch, list.length, contados),
    };
    this.relatos.set(ch.id, { sig, view, contados });
    return view;
  }

  /** (Hilos) Filas que el Relato de ese capítulo cuenta con frase propia (no en una lista). Para medir y probar. */
  contados(chapterId: number): Set<number> {
    this.relato(chapterId);
    return this.relatos.get(chapterId)?.contados ?? new Set();
  }

  private tell(ch: Chapter, total: number, contados: Set<number> = new Set()): Parrafo[] {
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
      open.push(fill(pick(C.FUNDACION), { n: cuenta(nf), lugar: lugar.intro }));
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
      if (ch.why === "era") open.push(fill(pick(C.APERTURA_ERA), { era: ERA_NAME.get(this.chapterEra(ch)) ?? "era nueva" }));
      open.push(fill(pick(C.APERTURA), { anio: String(d.year), pop: cuenta(pop), lugar: lugar.piece }));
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

    // --- Hilos (2026-12-25): el grande y uno o dos menores, contados de principio a fin con su causa. En la colonia
    // que cayó, los hitos de los días de la caída no se cuentan (no se celebra nada el día en que mueren los últimos).
    const lastCh = ch.id === total - 1;
    const caida = lastCh && this.sim.tick > 0 ? caidaDatos(pe, this.sim.agents.alive) : null;
    const ap: Aparte = {
      nacidos: [],
      sinNombre: 0,
      saberes: [],
      obras: [],
      contados,
      enHilo: new Map(),
      fuera: (r) => !!caida && (st.k[r] === HechoTipo.Hito || st.k[r] === HechoTipo.Encargo) && st.t[r] >= caida.desde,
    };
    const hilos = this.hilosDe(ch, ap.fuera);
    const hiloParas: { y: number; t: number; p: Parrafo }[] = [];
    for (const h of hilos) {
      const tbs = this.contarHilo(h, ch, cx, contados);
      for (const r of h.rows) used.add(r);
      // Cada hilo va en su lugar del tiempo: antes del párrafo del año en que empieza.
      if (tbs.length) hiloParas.push({ y: Math.floor(st.t[h.rows[0]] / Y), t: st.t[h.rows[0]], p: join(tbs).para(st.t[h.rows[0]]) });
      for (const r of h.rows) if (contados.has(r)) {
        const yy = Math.floor(st.t[r] / Y);
        ap.enHilo.set(yy, (ap.enHilo.get(yy) ?? 0) + 1);
      }
    }
    let mientras = false;
    const soltarHilos = (hasta: number) => {
      while (hiloParas.length && hiloParas[0].y <= hasta) {
        out.push(hiloParas.shift()!.p);
        mientras = true;
      }
    };
    hiloParas.sort((a, b) => a.t - b.t);

    // --- Cuerpo: lo demás, un párrafo por año (o dos si hay mucho)
    const y0 = Math.floor(ch.fromTick / Y);
    const y1 = Math.floor((Math.max(ch.fromTick, end - 1)) / Y);
    let prevYear = -10;
    let quiet = 0;
    const hungerWindows = this.hungerWindows(ch.r0, ch.r1);
    const rep: Repeticiones = { own: new Map(), fold: new Map(), saberes: 0, saberFold: [] };
    for (let yy = y0; yy <= y1; yy++) {
      soltarHilos(yy);
      const ra = Math.max(ch.r0, st.lowerBound(yy * Y));
      const rb = Math.min(ch.r1, st.lowerBound((yy + 1) * Y));
      const sentences = this.yearSentences(ra, rb, yy, used, cx, hungerWindows, rep, ap);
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
      if (quiet >= 2) out.push(fill(pick(C.ANIOS_TRANQUILOS), { n: cuenta(quiet) }).para(yy * Y));
      else if (quiet === 1) out.push(fill(pick(C.ANIO_TRANQUILO), { anio: String(yy) }).para((yy - 1) * Y));
      const consecutive = prevYear === yy - 1 && quiet === 0;
      quiet = 0;
      if (yy !== y0 || ch.why !== "fundacion") {
        // "Al año siguiente" y "Pasó el invierno" solo detrás del año anterior contado (no al abrir un capítulo).
        // Tampoco "Pasó el invierno" si lo primero del año ya habla del invierno (REV6-15: la estación una vez por frase).
        const winter = /\binvierno\b/.test(paras[0]?.tb[0]?.text ?? "");
        const list = aperturasDelAnio(st, yy).filter((x) => (consecutive || !x.startsWith("Al año")) && ((consecutive && !winter) || !x.startsWith("Pasó el invierno")));
        opener = fill(pick(list, yy), { anio }).text;
      }
      prevYear = yy;
      paras.forEach((p, k) => {
        if (k === 0 && opener) {
          // "Ya en el año 45, ese año nacieron…": con la apertura que nombra el año sobra el "Ese año" de la frase.
          const first = dropLead(p.tb[0], /^Ese año /);
          p.tb[0] = withPrefix(opener, first, this.proper());
        }
        if (k === 0 && opener) mientras = false;
        if (k === 0 && mientras) {
          // Después de los hilos, lo demás empieza diciendo que es aparte.
          p.tb[0] = withPrefix(pick(H.H_MIENTRAS), p.tb[0], this.proper());
          mientras = false;
        }
        out.push(join(p.tb).para(p.tick));
      });
    }
    if (quiet >= 2 && ch.toTick !== null) out.push(fill(pick(C.ANIOS_TRANQUILOS), { n: cuenta(quiet) }).para(end));
    // Lo que se repitió en el capítulo, junto al final (AUD6-02).
    soltarHilos(Infinity);
    const folds = this.foldSentences(rep, cx);
    // Nacimientos, saberes y obras comunes: una línea al final (la lista completa está en el Registro).
    const linea = this.lineaFinal(ap, cx);
    if (linea) folds.push(linea);
    if (folds.length) out.push(join(folds).para(end));

    // --- Cierre
    const close: TB[] = [];
    const extinct = !!caida;
    if (extinct) {
      // La caída es el último hilo (mejora 3): de dónde venían, qué se decidió, quién cayó primero y quién fue el último,
      // y qué queda en pie.
      for (const tb of this.contarCaida(caida!, cx)) close.push(tb);
    } else {
      const pop = ch.toTick !== null ? this.popAt(ch.toTick - 1) : this.sim.agents.alive;
      if (ch.toTick !== null && pop > 0) close.push(fill(turn(C.CIERRE), { pop: cuenta(pop), lugar: lugar.piece }));
      const c = this.counts(ch.fromTick, end);
      const vars = {
        nacieron: c.nac === 1 ? "nació una criatura" : `nacieron ${cuenta(c.nac)} criaturas`,
        murieron: c.mue === 1 ? "murió uno" : `murieron ${cuenta(c.mue)}`,
        cunas: c.nac === 1 ? "una cuna" : `${cuenta(c.nac)} cunas`,
        tumbas: c.mue === 1 ? "una tumba" : `${cuenta(c.mue)} tumbas`,
      };
      // Si la línea del final ya nombró a los que nacieron, el cierre cuenta solo las muertes.
      const nombrados = ap.nacidos.length > 0 || ap.sinNombre > 0;
      if (nombrados) {
        if (c.mue > 0) close.push(fill(pick(C.CIERRE_SOLO_MUE), vars));
      } else if (c.nac > 0 && c.mue > 0) close.push(fill(pick(C.CIERRE_CUENTAS), vars));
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
  private yearSentences(ra: number, rb: number, yy: number, used: Set<number>, cx: Ctx, hunger: [number, number][], rep: Repeticiones, ap?: Aparte): { tb: TB; t: number }[] {
    const st = this.st;
    const births: number[] = [];
    const bornMajor: number[] = [];
    const deaths: number[] = [];
    const couples: number[] = [];
    const attacks: number[] = [];
    const minor: number[] = [];
    const major: number[] = [];
    const arrivals = new Map<string, number[]>();
    // Un mismo ataque anotado dos veces (por la fiera y por la carta) se cuenta una vez (REV6-06).
    const hurt = new Map<number, number>();
    const hurtNear = (p: number, t: number) => p >= 0 && hurt.has(p) && Math.abs(t - hurt.get(p)!) <= 2 * TICKS_PER_DAY;
    for (let r = ra; r < rb; r++) if (st.k[r] === HechoTipo.Ataque && st.a[r] >= 0 && !hurtNear(st.a[r], st.t[r])) hurt.set(st.a[r], st.t[r]);
    const seenAttack = new Map<number, number>();
    for (let r = ra; r < rb; r++) {
      if (used.has(r)) continue;
      const k = st.k[r];
      const i = st.i[r];
      if (ap) {
        // (Hilos) Nacimientos, saberes y obras comunes salen del Relato: van a la línea del final del capítulo.
        if (ap.fuera(r)) continue;
        if (i < 3 && k === HechoTipo.Nacimiento) {
          ap.nacidos.push(r);
          continue;
        }
        if (i < 3 && k === HechoTipo.Descubrimiento && st.n[r] !== 1) {
          ap.saberes.push(r);
          continue;
        }
        if (i < 3 && k === HechoTipo.Obra) {
          ap.obras.push(r);
          continue;
        }
      }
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
        case HechoTipo.Ataque: {
          const p = st.a[r];
          const prev = seenAttack.get(p);
          // La misma persona herida dos veces en el año se cuenta una (REV6-06: no "lo dejó malherido" y "quedó malherido").
          if (p >= 0 && prev !== undefined) continue;
          seenAttack.set(p, st.t[r]);
          if (i >= 2) major.push(r);
          else attacks.push(r);
          continue;
        }
        case HechoTipo.Carta:
          if (st.n[r] !== NONE) continue; // la respuesta se cuenta con su carta
          if (this.toldElsewhere(r, hurtNear)) continue;
          (i >= 2 ? major : minor).push(r);
          continue;
        case HechoTipo.Fundacion:
        case HechoTipo.Partida:
          continue;
        case HechoTipo.Espiritu:
          (i >= 2 && st.getStr(st.x[r]) ? major : minor).push(r);
          continue;
        case HechoTipo.Hito:
          if (this.foundersCovered(r)) continue;
          (i >= 2 ? major : minor).push(r);
          continue;
        case HechoTipo.Lugar:
        case HechoTipo.Otro:
        case HechoTipo.Encargo:
          if (this.toldElsewhere(r, hurtNear)) continue;
          if (i >= 2) major.push(r);
          continue;
        default:
          (i >= 2 ? major : minor).push(r);
      }
    }
    // Lo mismo otra vez (la sala que se derrumba, los heridos que vuelven): a lo sumo dos veces como frase propia en el
    // capítulo y solo las primeras veces de la historia; lo demás se junta al final del capítulo (AUD6-02).
    const saberNuevo = (r: number) => st.k[r] === HechoTipo.Descubrimiento && st.n[r] !== 1;
    const own = (r: number): number => {
      if (saberNuevo(r) && rep.saberes >= SABERES_POR_CAPITULO) {
        rep.saberFold.push(r);
        return -1;
      }
      if (!GROUPED.has(st.k[r])) return 0;
      const key = this.sameKey(r);
      const told = rep.own.get(key) ?? 0;
      // (Hilos) Lo de importancia máxima nunca queda fuera del Relato ni en una lista.
      if (st.i[r] >= 3) return Math.min(told, 1);
      if (told >= 2 || this.sameOrdinal(r) >= OWN_IN_BOOK) {
        const l = rep.fold.get(key);
        if (l) l.push(r);
        else rep.fold.set(key, [r]);
        return -1;
      }
      return told;
    };
    const score = (r: number) => {
      const k = st.k[r];
      let sc = st.i[r] * 100 + KIND_WEIGHT[k];
      if (k === HechoTipo.Hito || k === HechoTipo.Encargo) sc -= 60;
      if (k === HechoTipo.Muerte && st.n[r] !== CAUSA_VEJEZ) sc += 20;
      if (st.a[r] >= 0 && cx.mentioned.has(st.a[r])) sc += 8; // personajes recurrentes
      return sc;
    };
    // (Hilos) Lo que ese año ya se contó en un hilo resta lugar: el libro no se alarga, se ordena.
    const enHilo = ap?.enHilo.get(yy) ?? 0;
    const room = Math.max(ap && enHilo ? 2 : 1, MAX_YEAR_SENTENCES - Math.min(2, arrivals.size) - enHilo);
    const again = new Set<number>();
    // Lo más importante primero (se marca al elegir: dos derrumbes del mismo año cuentan).
    const take = (list: number[], max: number, into: number[]) => {
      for (const r of list) {
        if (into.length >= max) break;
        const o = own(r);
        if (o < 0) continue;
        if (GROUPED.has(st.k[r])) {
          const key = this.sameKey(r);
          rep.own.set(key, o + 1);
          if (o === 1) again.add(r);
        }
        if (saberNuevo(r)) rep.saberes++;
        into.push(r);
      }
    };
    let pool: number[] = [];
    take(major.slice().sort((x, y) => score(y) - score(x) || x - y), room, pool);
    // Lo de importancia máxima entra aunque el año ya esté lleno.
    if (ap) for (const r of major) if (st.i[r] >= 3 && !pool.includes(r)) pool.push(r);
    // Año flaco: algunas cartas menores (las de alguien con nombre primero).
    if (pool.length < 3) take(minor.slice().sort((x, y) => (st.a[y] >= 0 ? 1 : 0) - (st.a[x] >= 0 ? 1 : 0) || x - y), 3, pool);
    // Nacimientos notables: de a uno si son pocos.
    if (bornMajor.length <= 3) pool.push(...bornMajor);
    else births.unshift(...bornMajor);
    pool = pool.sort((x, y) => x - y);
    if (ap) for (const r of pool) ap.contados.add(r);
    const out: { tb: TB; t: number; season: number; sad?: boolean }[] = [];
    for (const r of pool) {
      let tb = this.frase(r, cx);
      const t = st.t[r];
      const k = st.k[r];
      // Una carta que ya salió antes en la historia se cuenta corta: solo su primera frase.
      if ((k === HechoTipo.Carta || k === HechoTipo.Espiritu) && !this.firstRows().has(r)) tb = firstSentence(tb);
      if (again.has(r)) tb = withPrefix(cx.ch.pick(C.OTRA_VEZ, r), tb, this.proper());
      if (k === HechoTipo.Muerte && st.n[r] === CAUSA_HAMBRE && hunger.some(([a, b]) => t >= a && t <= b)) tb = withPrefix(cx.ch.pick(C.EN_HAMBRUNA, r), tb, this.proper());
      if (k === HechoTipo.Carta || k === HechoTipo.Crisis) {
        // Lo que se eligió, siempre (REV6-07): entero la primera vez, después su primera frase.
        const c = this.choiceOf(r);
        if (c >= 0) {
          const x = st.getStr(st.x[c]);
          let res = x ? this.written(x, [st.a[c], st.b[c]], cx) : null;
          if (res && !this.firstRows().has(c)) res = firstSentence(res);
          if (res) tb.add(" ").add(withPrefix(eleccion(cx, r, res), res, this.proper(), true));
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
        const lista: Piece = rows.length > 4 ? [...shown.slice(0, 3), `${cuenta(rows.length - 3)} más`] : shown;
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
        const hasDay = /\bun día\b/i.test(tb.text);
        let pre = "";
        if (prevSad && cx.ch.chance(45, s.t)) pre = cx.ch.pick(C.CONECTORES_PENA, s.t);
        else if (s.season !== prevSeason && !tb.text.includes(season) && cx.ch.chance(60, s.t)) pre = cx.ch.pick(C.CONECTORES_ESTACION, s.t);
        else if (cx.ch.chance(45, s.t)) pre = cx.ch.pick(C.CONECTORES, s.t);
        if (pre.includes("{estacion}") && (tb.text.includes(season) || hasDay)) pre = "";
        if (/^(Otra vez|De nuevo|Volvió a pasar|Una vez más|Todo empezó)/.test(tb.text) && pre) pre = "";
        pre = pre.replace("{estacion}", season);
        tb = withPrefix(pre, tb, this.proper());
      }
      prevSeason = s.season;
      prevSad = !!s.sad;
      res.push({ tb, t: s.t });
    });
    // Lo menor, agrupado al final del año (con una sola persona, su frase: REV6-02).
    const folded = (kind: HechoTipo) => this.st.foldedCount(yy, kind);
    if (ap) {
      ap.sinNombre += folded(HechoTipo.Nacimiento);
    }
    const nb = births.length + (ap ? 0 : folded(HechoTipo.Nacimiento));
    if (nb > 0) {
      const names = births.slice(0, 4).map((r) => this.person(st.a[r], cx, true));
      if (nb === 1 && births.length === 1) res.push({ tb: this.frase(births[0], cx), t: st.t[births[0]] });
      else if (nb <= 4 && names.length === nb) res.push({ tb: fill(cx.ch.pick(C.F_NACIMIENTOS_VARIOS, yy), { lista: names }), t: yy * Y });
      else if (names.length) res.push({ tb: fill(cx.ch.pick(C.F_NACIMIENTOS_MUCHOS, yy), { n: cuenta(nb), lista: names.slice(0, 3) }), t: yy * Y });
      else res.push({ tb: fill(cx.ch.pick(nb === 1 ? C.F_NACIO_SIN_NOMBRE : C.F_NACIERON_SIN_NOMBRE, yy), { n: cuenta(nb) }), t: yy * Y });
    }
    const nd = deaths.length + folded(HechoTipo.Muerte);
    if (nd > 0) {
      const names = deaths.slice(0, 4).map((r) => this.person(st.a[r], cx, true));
      if (nd === 1 && deaths.length === 1) res.push({ tb: this.frase(deaths[0], cx), t: st.t[deaths[0]] });
      else if (nd <= 4 && names.length === nd) res.push({ tb: fill(cx.ch.pick(C.F_MUERTES_VARIAS, yy), { lista: names }), t: yy * Y });
      else if (names.length) res.push({ tb: fill(cx.ch.pick(C.F_MUERTES_MUCHAS, yy), { n: cuenta(nd), lista: names.slice(0, 3) }), t: yy * Y });
      else res.push({ tb: fill(cx.ch.pick(nd === 1 ? C.F_MURIO_SIN_NOMBRE : C.F_MURIERON_SIN_NOMBRE, yy), { n: cuenta(nd) }), t: yy * Y });
    }
    if (couples.length === 1) res.push({ tb: this.frase(couples[0], cx), t: st.t[couples[0]] });
    else if (couples.length > 1) {
      const tbs = couples.slice(0, 3).map((r) => new TB().add(this.person(st.a[r], cx)).add(" con ").add(this.person(st.b[r], cx)));
      res.push({ tb: fill(cx.ch.pick(C.F_PAREJAS_VARIAS, yy), { lista: tbs }), t: yy * Y });
    }
    // Ataques menores: cada persona una vez en la lista (REV6-02).
    const byPerson = new Map<number, number>();
    for (const r of attacks) if (!pool.some((q) => st.k[q] === HechoTipo.Ataque && st.a[q] === st.a[r])) byPerson.set(st.a[r], (byPerson.get(st.a[r]) ?? 0) + 1);
    const hurtList = [...byPerson.keys()];
    if (hurtList.length === 1) {
      const p = hurtList[0];
      const n = byPerson.get(p)!;
      res.push({ tb: fill(cx.ch.pick(C.F_ATAQUES_UNO, yy), { a: this.person(p, cx), veces: n > 1 ? ` ${veces(n)}` : "" }), t: yy * Y });
    } else if (hurtList.length > 1) {
      const shown: Piece[] = hurtList.slice(0, 4).map((p) => this.person(p, cx));
      const lista: Piece = hurtList.length > 4 ? [...shown.slice(0, 3), `${cuenta(hurtList.length - 3)} más`] : shown;
      res.push({ tb: fill(cx.ch.pick(C.F_ATAQUES_VARIOS, yy), { lista }), t: yy * Y });
    }
    return res;
  }

  /**
   * ¿El hecho ya se cuenta con otro? (REV6-06) La carta de un forastero que se queda (su llegada es un hecho Llegada
   * con nombre) y la carta que hiere a alguien que ya tiene su ataque contado.
   */
  private toldElsewhere(r: number, hurtNear: (p: number, t: number) => boolean): boolean {
    const st = this.st;
    const s = st.getStr(st.s[r]);
    if (s && TRAE_GENTE.has(s)) {
      for (let q = r + 1; q < st.len && st.t[q] - st.t[r] <= 4 * TICKS_PER_DAY; q++) if (st.k[q] === HechoTipo.Llegada && st.a[q] >= 0) return true;
    }
    if (st.a[r] >= 0 && hurtNear(st.a[r], st.t[r]) && /\b(atac|fiera|garr|zarp|mord)/i.test(st.getStr(st.x[r]) ?? "")) return true;
    return false;
  }

  /** Las repeticiones de un capítulo en frases (las que más se repitieron primero; a lo sumo cuatro). */
  private foldSentences(rep: Repeticiones, cx: Ctx): TB[] {
    const st = this.st;
    const keys = [...rep.fold.entries()].sort((x, y) => y[1].length - x[1].length || x[1][0] - y[1][0]).slice(0, 4);
    const out: TB[] = [];
    // Los saberes nuevos que pasaron el tope del capítulo, en una frase con quienes los trajeron.
    const sf = rep.saberFold;
    if (sf.length) {
      const saberes: Piece[] = [];
      const vistos = new Set<string>();
      for (const r of sf) {
        const id = st.getStr(st.s[r]) ?? "";
        if (vistos.has(id)) continue;
        vistos.add(id);
        saberes.push(this.saber(id || undefined));
      }
      const people: number[] = [];
      for (const r of sf) {
        const p = st.a[r];
        if (p >= 0 && !people.includes(p)) people.push(p);
      }
      const uno = saberes.length === 1;
      let con: Piece = "";
      if (people.length) {
        const shown: Piece[] = people.slice(0, 4).map((p) => this.person(p, cx));
        const lista: Piece = people.length > 4 ? [...shown.slice(0, 3), `${cuenta(people.length - 3)} más`] : shown;
        con = new TB().add(uno ? "; lo trajo " : people.length === 1 ? "; los trajo " : "; los trajeron ").add(lista);
      }
      const lista: Piece = saberes.length > 6 ? [...saberes.slice(0, 5), `${cuenta(saberes.length - 5)} más`] : saberes;
      out.push(fill(cx.ch.pick(uno ? C.F_SABERES_JUNTOS_UNO : C.F_SABERES_JUNTOS, sf[0]), { n: cuenta(saberes.length), lista, con }));
    }
    // Lo que ya se repitió muchas veces en el libro (HABITUAL) va en una sola frase, sin nombres (AUD6-02).
    const habitual: string[] = [];
    for (const [, rows] of keys) {
      const que = this.repetido(rows[0]);
      if (!que) continue;
      if (this.sameOrdinal(rows[0]) >= HABITUAL) {
        habitual.push(`${que} (${veces(rows.length)})`);
        continue;
      }
      const people: number[] = [];
      for (const r of rows) {
        const p = st.a[r];
        if (p >= 0 && !people.includes(p)) people.push(p);
      }
      let con: Piece = "";
      if (people.length === 1) con = new TB().add("; le tocó a ").add(this.person(people[0], cx));
      else if (people.length > 1) {
        const shown: Piece[] = people.slice(0, 4).map((p) => this.person(p, cx));
        const lista: Piece = people.length > 4 ? [...shown.slice(0, 3), `${cuenta(people.length - 3)} más`] : shown;
        con = new TB().add("; les tocó a ").add(lista);
      }
      const n = rows.length;
      const tpl = n === 1 ? C.F_REPETIDO_UNA : C.F_REPETIDO;
      out.push(fill(cx.ch.pick(tpl, rows[0]), { que, veces: veces(n), con }));
    }
    if (habitual.length > 0) out.push(fill(cx.ch.pick(C.F_HABITUAL, keys[0][1][0]), { lista: habitual }));
    return out;
  }

  /** Qué pasó, en minúscula y sin punto, para juntar las repeticiones ("la sala grande se derrumbó"). */
  private repetido(r: number): string {
    const st = this.st;
    const k = st.k[r];
    const id = k === HechoTipo.Espiritu ? st.getStr(st.s2[r]) : st.getStr(st.s[r]);
    if (id && C.REPETIDO[id]) return C.REPETIDO[id];
    let base = id ? TEMPLATES.get(id)?.cronica ?? METAS.get(id)?.cronica : undefined;
    if (base) {
      let first = true;
      base = base
        .replace(/ en \{estacion\}/g, "")
        .replace(/ (?:en|de|del)(?: las galerías del| el)? nivel \{[^{}]*\}/g, "") // sin "en el nivel algo" (Una sola voz)
        .replace(/\{[a-z]\.nombre\}/g, () => (first ? ((first = false), "alguien") : "otro"))
        .replace(/\{espiritu\}/g, "un espíritu")
        .replace(/\{relato\}/g, "un relato")
        .replace(/\{obra\}/g, "una obra")
        .replace(/\{[^{}]*\}/g, "algo");
    } else {
      base = cleanTitles(st.getStr(st.x[r]) ?? "");
      for (const p of [st.a[r], st.b[r]]) if (p >= 0 && this.name(p) !== "alguien") base = base.split(this.name(p)).join("alguien");
    }
    const end = base.search(/[.;:!?]/);
    const que = (end >= 0 ? base.slice(0, end) : base).trim();
    if (!que) return "";
    const w = /^[^\s,]+/.exec(que)?.[0] ?? "";
    return this.proper().has(w) ? que : lowerFirst(que);
  }

  /** Filas que son la primera vez de su plantilla (y opción) en toda la historia. Derivado: caché por versión. */
  private firsts: { ver: number; set: Set<number>; ord: Map<number, number>; same: Map<number, number> } | null = null;
  firstRows(): Set<number> {
    return this.ordinals().set;
  }
  /** Cuántas veces salió antes la misma plantilla y opción (0 = la primera). Solo cartas, espíritus y crisis. */
  ordinal(r: number): number {
    return this.ordinals().ord.get(r) ?? 0;
  }
  private ordinals(): { set: Set<number>; ord: Map<number, number>; same: Map<number, number> } {
    if (this.firsts && this.firsts.ver === this.ver) return this.firsts;
    const st = this.st;
    const seenKeys = new Map<string, number>();
    const seenSame = new Map<string, number>();
    const set = new Set<number>();
    const ord = new Map<number, number>();
    const same = new Map<number, number>();
    for (let r = 0; r < st.len; r++) {
      const key = `${st.k[r]}|${st.s[r]}|${st.n[r]}`;
      const c = seenKeys.get(key) ?? 0;
      seenKeys.set(key, c + 1);
      if (c === 0) set.add(r);
      else ord.set(r, c);
      if (GROUPED.has(st.k[r])) {
        const sk = this.sameKey(r);
        const d = seenSame.get(sk) ?? 0;
        seenSame.set(sk, d + 1);
        if (d > 0) same.set(r, d);
      }
    }
    this.firsts = { ver: this.ver, set, ord, same };
    return this.firsts;
  }

  /** Cuántas veces pasó antes lo mismo (misma plantilla o texto) en toda la historia. */
  sameOrdinal(r: number): number {
    return this.ordinals().same.get(r) ?? 0;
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
    // Las filas de la persona salen del índice (AUD6-11), no de recorrer el registro.
    const rows: readonly number[] = st.rowsOf(p);
    const notable = rows.some((r) => st.i[r] >= 2 && (st.a[r] === p || st.b[r] === p));
    if (notable) {
      const e = this.palabra("epiteto", `epiteto:${this.sim.seed}:${p}`, "");
      // La traducción en castellano ("el Eco del Río"), no la glosa literal palabra por palabra.
      if (e.gen) view.epithet = { word: e.gen.word, gloss: e.gen.spanish ?? e.gen.gloss };
      // Peleas, parte 7: el apodo de su hazaña más nueva (el `s2` del hecho), con lo que cuenta ese hecho.
      for (let j = rows.length - 1; j >= 0 && !view.apodo; j--) {
        const r = rows[j];
        if (st.a[r] !== p || st.s2[r] < 0) continue;
        const s = st.getStr(st.s[r]);
        const ap = st.getStr(st.s2[r]);
        if (s && ap && HECHOS_CON_APODO.includes(s)) view.apodo = { texto: ap, por: st.getStr(st.x[r]) ?? "" };
      }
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
        // Quien vive "es"; a quien murió "se lo recuerda" (REV6-11).
        const alive = pe!.deathTick[p] === 0;
        const traits = card.traits.slice(0, 2).map((t) => (fem ? femenino(t.label) : t.label).toLowerCase());
        if (traits.length) p1.push(fill(pick(alive ? C.BIO_CARACTER_VIVO : C.BIO_CARACTER), { ...g, rasgos: traits }));
        const best = card.skills.slice().sort((x, y) => y.level - x.level)[0];
        const of = best ? C.OFICIO[best.skill] : undefined;
        if (best && best.level >= 5) p1.push(fill(pick(alive ? C.BIO_OFICIO_VIVO : C.BIO_OFICIO), { ...g, oficio: of ? of[fem ? 1 : 0] : best.label.toLowerCase() }));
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
      else if (k === HechoTipo.Carta && st.n[r] !== NONE) continue; // la respuesta va con su carta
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
    // Por año: el año va una vez, al principio de lo de ese año; solo lo que la nombra (REV6-11).
    let prevYear = -1;
    const arrived = valid ? Math.floor(Math.max(0, pe!.born[p]) / Y) : -1;
    for (const r of shown) {
      let tb = this.frase(r, cx);
      if (!tb.refs.some((q) => q.kind === "persona" && q.id === p)) continue;
      if (st.k[r] === HechoTipo.Carta) {
        const c = this.choiceOf(r);
        const x = c >= 0 ? st.getStr(st.x[c]) : undefined;
        if (x) tb = join([tb, firstSentence(this.written(x, [st.a[c], st.b[c]], cx))]);
      }
      const n = again.get(r);
      if (n) {
        const body = tb.text.replace(/[.!?]$/, "");
        const tail = fill(pick(C.BIO_REPITE), { n: n === 1 ? "otra vez" : `${veces(n)} más` });
        tb.text = body;
        tb.add(tail);
      }
      const y = Math.floor(st.t[r] / Y);
      let pre: string;
      if (y === prevYear) pre = pick(C.BIO_MISMO_ANIO);
      else if (y === arrived && prevYear < 0 && !this.founder(p) && pe!.mother[p] === 0) pre = pick(C.BIO_ANIO_PRIMERO);
      else if (prevYear >= 0 && y === prevYear + 1) pre = pick(C.BIO_ANIO_SIGUIENTE);
      else pre = fill(pick(C.BIO_ANIO), { anio: String(y + 1) }).text;
      prevYear = y;
      p2.push(withPrefix(pre, tb, this.proper()));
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
      } else p3.push(fill(pick(C.BIO_VIVE), { edad: edadEnAnios(pe!.ageOf(p)) }));
    }
    const lore = loreOf(this.sim);
    if (lore) {
      const titles = [...new Set(lore.st.stories.filter((s) => s.p.includes(p)).map((s) => `«${baseTitle(s.ti)}»`))];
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
    // Solo lo que pesó de verdad se vuelve leyenda, y el pueblo recuerda como recuerda un pueblo sin escritura: el origen,
    // lo que vieron los vivos y, de lo de en medio, poco y atribuido al héroe del origen (`memoriaDelPueblo` de
    // lore/mitos.ts: la misma regla que usan los hilos del relato). Unas ocho, en ese orden.
    const memoria = memoriaDelPueblo(lore);
    const deformed = (["origen", "vivos", "olvidando"] as const).flatMap((parte) =>
      memoria[parte].map((s) => {
        const fid = lore.maxFidelity(s);
        // Lo que se está olvidando ya solo se cuenta como mito (sin la versión fiel ni la exagerada).
        return { s, fid: parte === "olvidando" ? 0 : fid, stage: parte === "olvidando" ? ETAPAS.length - 1 : lore.stageOf(fid, s), parte };
      }),
    );
    // En una colonia joven todavía no hay viejos que lo cuenten (REV6-10).
    const joven = this.sim.tick < C.MITO_JOVEN_ANIOS * Y;
    const titles = new Map<string, number>();
    const dichos = new Set<string>();
    for (const { s, fid, stage, parte } of deformed) {
      const cx = new Ctx(new Chooser(`m${s.id}`));
      let texto = cleanTitles(lore.storyText(s, fid));
      // Dos leyendas de la misma colonia no cuentan lo mismo con las mismas palabras: otra frase del tema.
      for (let v = 1; v < 4 && stage === ETAPAS.length - 1 && dichos.has(texto); v++) texto = cleanTitles(mitoEnMemoria(lore, s, v)?.texto ?? texto);
      dichos.add(texto);
      if (joven) texto = texto.replace(/Los viejos juran que lo vieron/g, "Hay quien jura haberlo visto").replace(/Los viejos juran/g, "Hay quien jura");
      const tpl = cx.ch.pick(joven ? C.MITO_MARCO_JOVEN : C.MITO_MARCO, s.id);
      const framed = /^(Dicen|Cuentan|En los tiempos)/.test(texto);
      // Minúscula detrás de "que" salvo que empiece con un nombre propio ("Cuentan los viejos que apareció…").
      const w0 = /^[^\s,.;:«»]+/.exec(texto)?.[0] ?? "";
      const keepUpper = this.proper().has(w0) || /^[A-ZÁÉÍÓÚÑ]{2}/.test(w0);
      const body = framed ? new TB().add(texto) : fill(tpl, { texto_min: keepUpper ? texto : lowerFirst(texto) });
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
      const who =
        best < 0
          ? new TB().add(cx.ch.pick(C.MITO_NADIE))
          : s.k.length === 1
            ? fill(cx.ch.pick(C.MITO_QUIEN_UNO, s.id), { a: this.person(best, cx, true) })
            : fill(cx.ch.pick(C.MITO_QUIEN, s.id), { n: cuenta(s.k.length), a: this.person(best, cx, true) });
      paras.push(who.add(` (${ETAPAS[stage]?.label ?? "Mito"}.)`).para());
      // Sin los datos de desempate en el título; el mismo título otra vez se numera (REV6-10).
      const base = baseTitle(s.ti);
      const seen = titles.get(base) ?? 0;
      titles.set(base, seen + 1);
      const title = seen === 0 ? base : `${base} (${OTRA_VEZ_N[seen] ?? `vez ${seen + 1}`})`;
      const mv: MitoView = { id: `relato:${s.id}`, title, paragraphs: paras, parte };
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
      // La verdad siempre al lado (el mito puede decir lo contrario): sin hecho en el registro, el texto que guardó el relato.
      if (!mv.origin && s.x)
        mv.origin = { tick: s.t, date: formatDate(s.t), kind: s.e === "muerte" ? HechoTipo.Muerte : HechoTipo.Otro, importance: (s.i >= 3 ? 3 : 2) as 2 | 3, text: new TB().add(s.x).para(s.t) };
      out.push(mv);
    }
    // Los espíritus: su mito de origen.
    const espiritus: MitoView[] = [];
    lore.st.spirits.forEach((sp, i) => {
      const cx = new Ctx(new Chooser(`e${i}`));
      const paras: Parrafo[] = [new TB().add(sp.mi).para()];
      paras.push(fill(cx.ch.pick(C.MITO_ESPIRITU, i), { forma: sp.fo, lo: spiritFem(sp.ep) ? "la" : "lo" }).para());
      espiritus.push({ id: `espiritu:${i}`, title: `${sp.n}, ${sp.ep}`, paragraphs: paras });
    });
    // Cuáles quedan como leyendas lo decide `memoriaDelPueblo` (arriba): aquí no se corta nada más.
    this.mythsCache = [...out, ...espiritus];
    return this.mythsCache;
  }

  // ------------------------------------------------------------------ hilos (mejoras 1 y 3, 2026-12-25)

  private hilosCache: { ver: number; len: number; cx: ContextoHilos; idx: Map<string, number[]> } | null = null;
  /** El contexto y el índice de los hilos (una vez por versión del registro). */
  hilosCtx(): { cx: ContextoHilos; idx: Map<string, number[]> } {
    const c = this.hilosCache;
    if (c && c.ver === this.ver && c.len === this.st.len) return c;
    const cx = contextoDe(this.st);
    this.hilosCache = { ver: this.ver, len: this.st.len, cx, idx: indiceDe(this.st, cx) };
    return this.hilosCache;
  }

  /** El hilo principal de un hecho ("bestia:Gojok", "persona:12"…), o undefined. */
  hiloDe(r: number): string | undefined {
    return hiloDe(this.st, this.hilosCtx().cx, r);
  }

  /** La causa de un hecho: la guardada (la de su carta) o, en una muerte, la que dejó su herida. */
  causaDe(r: number): string | undefined {
    const w = this.st.getStr(this.st.w[r]);
    if (w) return w;
    if (this.st.k[r] === HechoTipo.Muerte && this.st.a[r] >= 0) return this.people?.deathWhyHook?.(this.st.a[r]) ?? undefined;
    return undefined;
  }

  /** La causa en corto para el Relato: la primera frase que no repite el hecho ("murió de hambre."), o null. */
  private causaCorta(r: number): TB | null {
    const w = this.causaDe(r);
    if (!w) return null;
    const frases = w.trim().split(/(?<=[.!?»])\s+/).filter((f) => f && !/^(murió|se murió|falleció) /i.test(f));
    const f = frases[0];
    if (!f) return null;
    const tb = new TB().add(this.written(f.replace(/([^.!?»])$/, "$1."), [this.st.a[r], this.st.b[r]], new Ctx(new Chooser("causa"))));
    tb.text = upperFirst(tb.text);
    return tb;
  }

  /** El muerto del día anterior a un saber perdido (o -1). */
  private muertoAntes(r: number): number {
    const st = this.st;
    for (let q = r - 1; q >= 0 && st.t[r] - st.t[q] <= TICKS_PER_DAY; q--) if (st.k[q] === HechoTipo.Muerte && st.a[q] >= 0) return st.a[q];
    return -1;
  }

  /** Quiénes estaban en un hecho (a, b, el padre de un nacimiento, los muertos de una hambruna). */
  personasDe(r: number): number[] {
    const st = this.st;
    const out: number[] = [];
    const add = (p: number) => p >= 0 && !out.includes(p) && out.push(p);
    add(st.a[r]);
    add(st.b[r]);
    if (st.k[r] === HechoTipo.Nacimiento && st.n[r] !== NONE) add(st.n[r]);
    if (st.k[r] === HechoTipo.Hambre) for (const v of (st.getStr(st.s2[r]) ?? "").split(",")) if (v) add(Number(v));
    return out;
  }

  /** La fiera o la bestia como se nombra en la frase: una fiera en minúscula ("un garrón"), una con nombre tal cual. */
  fieraDe(s: string | undefined): string {
    if (!s) return "una fiera";
    return this.hilosCtx().cx.bestias.includes(s) ? s : lowerFirst(s);
  }

  private hilosDe(ch: Chapter, fuera: (r: number) => boolean): Hilo[] {
    const { cx, idx } = this.hilosCtx();
    return hilosDelCapitulo(this.st, this.people, cx, idx, ch.r0, ch.r1, ch.toTick !== null, (p) => this.name(p), fuera);
  }

  /** Un hilo en frases: lo de antes, lo que pasó (cada cosa con su causa, lo repetido junto) y cómo terminó. */
  private contarHilo(h: Hilo, ch: Chapter, cx: Ctx, contados: Set<number>): TB[] {
    const st = this.st;
    const pick = <T extends string>(l: readonly T[], k: string | number = "") => cx.ch.pick(l, `${h.key}|${k}`);
    const out: TB[] = [];
    const quien = h.k === "persona" && h.p !== undefined ? this.person(h.p, cx) : h.quien;
    const quienTxt = h.k === "persona" && h.p !== undefined ? this.first(h.p) : h.quien;
    if (h.antes > 0) {
      if (h.k === "bestia") out.push(fill(pick(H.H_BESTIA_ANTES), { quien, veces: veces(h.antes) }));
      else if (h.k === "clan") out.push(fill(pick(H.H_CLAN_ANTES), { quien }));
      else if (h.k === "desgracia") out.push(fill(pick(H.H_DESGRACIA_ANTES), { veces: veces(h.antes) }));
    }
    const contadas = new Set<string>();
    let repetidas = 0;
    let llegadas = 0;
    let prev = -1;
    let muerte = -1;
    // El primer hecho del hilo dice cuándo, si no es del año en que empieza el capítulo.
    let anclado = false;
    const yr0 = Math.floor(ch.fromTick / Y);
    const ancla = (tb: TB, t: number): TB => {
      if (anclado) return tb;
      anclado = true;
      if (Math.floor(t / Y) === yr0) return tb;
      const d = dateOf(t);
      return withPrefix(`${d.season === 0 ? "En la" : "En el"} ${SEASONS[d.season]} del año ${d.year}, `, tb, this.proper());
    };
    const flush = () => {
      if (repetidas > 0) out.push(fill(pick(h.k === "bestia" ? H.H_BESTIA_VUELVE : H.H_OTRA_VEZ, repetidas), { quien, veces: veces(repetidas) }));
      if (llegadas > 0) out.push(fill(pick(H.H_CLAN_LLEGAN, llegadas), { quien, n: numero(llegadas) }));
      repetidas = 0;
      llegadas = 0;
    };
    // Los muertos de hambre seguidos y los saberes que se fueron con un muerto se juntan en una frase.
    const hambreMuerte = (r: number) => st.k[r] === HechoTipo.Muerte && st.n[r] === CAUSA_HAMBRE_N && st.a[r] >= 0;
    let grupo: number[] = [];
    let grupoK = 0;
    const cerrarGrupo = () => {
      if (!grupo.length) return;
      if (grupoK === 1 && grupo.length >= 3) {
        const shown: Piece[] = grupo.slice(0, 4).map((r) => this.person(st.a[r], cx));
        const lista = grupo.length > 4 ? [...shown.slice(0, 3), `${cuenta(grupo.length - 3)} más`] : shown;
        out.push(ancla(fill(pick(H.H_HAMBRE_MUERTOS, grupo[0]), { lista }), st.t[grupo[0]]));
        prev = grupo[grupo.length - 1];
        for (const r of grupo) contados.add(r);
      } else if (grupoK === 2 && grupo.length >= 2) {
        const ids: string[] = [];
        for (const r of grupo) {
          const id = st.getStr(st.s[r]) ?? "";
          if (!ids.includes(id)) ids.push(id);
        }
        const shown: Piece[] = ids.slice(0, 4).map((id) => this.saber(id || undefined));
        const saberes = ids.length > 4 ? [...shown.slice(0, 3), `${cuenta(ids.length - 3)} saberes más`] : shown;
        const muerto = this.muertoAntes(grupo[0]);
        if (muerto >= 0) out.push(ancla(fill(pick(H.H_SABERES_IDOS, grupo[0]), { a: this.first(muerto), saberes }), st.t[grupo[0]]));
        else out.push(ancla(new TB().add("El clan olvidó ").add(saberes).add("."), st.t[grupo[0]]));
        prev = grupo[grupo.length - 1];
        for (const r of grupo) contados.add(r);
      } else {
        const g = grupo;
        grupo = [];
        for (const r of g) uno(r);
      }
      grupo = [];
    };
    const porK = new Map<number, number>();
    const uno = (r: number) => {
      const k = st.k[r];
      // Lo menor de un hilo (la bestia que vuelve sin herir a nadie) y lo mismo otra vez se cuentan juntos.
      const key = h.k === "bestia" && k === HechoTipo.Otro ? `b|${st.getStr(st.s[r])}` : this.sameKey(r);
      const menor = st.i[r] < 2 && k !== HechoTipo.Muerte && k !== HechoTipo.Hambre;
      const nk = (porK.get(k) ?? 0) + 1;
      porK.set(k, nk);
      const muchas = nk > 3 && st.i[r] < 3 && k !== HechoTipo.Muerte && k !== HechoTipo.Ataque && k !== HechoTipo.Hambre;
      if (h.k === "bestia" && st.i[r] < 3 && k === HechoTipo.Otro) {
        // De una bestia se cuentan sus entradas; el rastro, la ronda y lo que hizo la guardia van sin frase propia.
        const sb = st.getStr(st.s[r]) ?? "";
        if (sb.startsWith("defensa:") || (menor && sb !== "bestia:llegada")) return;
        if (menor) {
          repetidas++;
          return;
        }
      }
      if (menor || muchas || (contadas.has(key) && k !== HechoTipo.Muerte && k !== HechoTipo.Ataque)) {
        if (muchas && h.k === "clan" && k === HechoTipo.Llegada) llegadas++;
        else if (h.k === "bestia" || contadas.has(key) || muchas) repetidas++;
        return;
      }
      flush();
      contadas.add(key);
      let tb = this.frase(r, cx);
      if ((k === HechoTipo.Carta || k === HechoTipo.Espiritu) && !this.firstRows().has(r)) tb = firstSentence(tb);
      if (k === HechoTipo.Carta || k === HechoTipo.Crisis) {
        const c = this.choiceOf(r);
        if (c >= 0) {
          const x = st.getStr(st.x[c]);
          let res = x ? this.written(x, [st.a[c], st.b[c]], cx) : null;
          if (res && !this.firstRows().has(c)) res = firstSentence(res);
          if (res) tb.add(" ").add(withPrefix(eleccion(cx, r, res), res, this.proper(), true));
        }
      }
      // Cuándo, respecto de lo anterior del hilo: los días tras una muerte, o el año si cambió.
      const t = st.t[r];
      let pre = "";
      if (muerte >= 0 && t - st.t[muerte] <= 10 * TICKS_PER_DAY && t - st.t[muerte] >= 2 * TICKS_PER_DAY) {
        const d = Math.round((t - st.t[muerte]) / TICKS_PER_DAY);
        pre = fill(pick(H.H_DESPUES, r), { dias: `${numero(d)} días` }).text;
      } else if (prev >= 0 && Math.floor(t / Y) !== Math.floor(st.t[prev] / Y)) {
        const d = dateOf(t);
        if (!tb.text.includes(SEASONS[d.season])) pre = `En el ${SEASONS[d.season]} del año ${d.year}, `.replace("En el primavera", "En la primavera");
      }
      if (pre) {
        tb = withPrefix(pre, tb, this.proper());
        anclado = true;
      } else tb = ancla(tb, t);
      const cw = this.causaCorta(r);
      const ck = k === HechoTipo.Muerte ? `muerte:${st.n[r]}` : cw?.text ?? "";
      if (cw && !cx.causas.has(ck) && !tb.text.includes(cw.text.slice(0, 30))) {
        cx.causas.add(ck);
        tb = join([tb, withPrefix(pick(H.H_CAUSA, r), cw, this.proper(), true)]);
      }
      out.push(tb);
      contados.add(r);
      if (k === HechoTipo.Muerte) muerte = r;
      prev = r;
    };
    for (const r of h.rows) {
      const gk = hambreMuerte(r) ? 1 : st.k[r] === HechoTipo.SaberPerdido ? 2 : 0;
      if (gk && (gk === grupoK || !grupo.length)) {
        if (!grupo.length) flush();
        grupoK = gk;
        grupo.push(r);
        continue;
      }
      cerrarGrupo();
      if (gk) {
        grupoK = gk;
        grupo.push(r);
        continue;
      }
      uno(r);
    }
    cerrarGrupo();
    flush();
    // Cómo terminó: lo cierra un hecho del hilo, o se dice que sigue abierto (o que no volvió a pasar).
    if (!h.cerrado) {
      const abierto = h.despues > 0 || ch.toTick === null;
      const v = { quien: h.k === "persona" ? quienTxt : quien };
      const L =
        h.k === "bestia" ? (h.despues > 0 ? H.H_BESTIA_VOLVERIA : ch.toTick === null ? H.H_BESTIA_SIGUE : H.H_BESTIA_FIN)
        : h.k === "hambre" ? (abierto ? H.H_HAMBRE_SIGUE : null)
        : h.k === "clan" ? (abierto ? H.H_CLAN_SIGUE : H.H_CLAN_FIN)
        : h.k === "desgracia" ? (abierto ? H.H_DESGRACIA_SIGUE : H.H_DESGRACIA_FIN)
        : h.k === "sociedad" ? (abierto ? H.H_SOCIEDAD_SIGUE : H.H_SOCIEDAD_FIN)
        : h.k === "caos" ? (abierto ? H.H_DESGRACIA_SIGUE : null)
        : h.k === "sequia" ? (abierto ? H_SEQUIA_SIGUE : null)
        : abierto ? H.H_PERSONA_SIGUE : H.H_PERSONA_FIN;
      if (L) out.push(fill(pick(L), v));
    }
    return out;
  }

  /** La línea del final del capítulo: los que nacieron, los saberes nuevos y las obras comunes (o null). */
  private lineaFinal(ap: Aparte, cx: Ctx): TB | null {
    const st = this.st;
    const partes: TB[] = [];
    const lista = (items: Piece[], n: number): Piece => (n > items.length ? [...items, `${cuenta(n - items.length)} más`] : items);
    const nn = ap.nacidos.length + ap.sinNombre;
    if (nn > 0) {
      const shown = ap.nacidos.slice(0, 3).map((r) => this.person(st.a[r], cx, true));
      if (shown.length === 0) partes.push(new TB().add(nn === 1 ? "nació una criatura" : `nacieron ${cuenta(nn)} criaturas`));
      else partes.push(new TB().add(nn === 1 ? "nació " : "nacieron ").add(lista(shown, nn)));
    }
    const ids: string[] = [];
    for (const r of ap.saberes) {
      const id = st.getStr(st.s[r]) ?? "";
      if (!ids.includes(id)) ids.push(id);
    }
    if (ids.length) partes.push(new TB().add(ids.length === 1 ? "se aprendió un saber: " : "se aprendieron saberes nuevos: ").add(lista(ids.slice(0, 4).map((id) => this.saber(id || undefined)), ids.length)));
    if (ap.obras.length) {
      const autores: number[] = [];
      for (const r of ap.obras) if (st.a[r] >= 0 && !autores.includes(st.a[r])) autores.push(st.a[r]);
      const n = ap.obras.length;
      const tb = new TB().add(n === 1 ? "se hizo una obra" : `se hicieron ${cuenta(n)} obras`);
      if (autores.length) tb.add(", de manos de ").add(lista(autores.slice(0, 3).map((p) => this.person(p, cx)), autores.length));
      partes.push(tb);
    }
    if (!partes.length) return null;
    const unidas = new TB();
    partes.forEach((p, k) => {
      if (k > 0) unidas.add(k === partes.length - 1 ? " y " : "; ");
      unidas.add(p);
    });
    return fill(cx.ch.pick(H.H_LINEA_FINAL, "linea"), { partes: unidas });
  }

  /** De dónde venían (el hecho `antes:origen`): el pueblo y su causa, si se sabe. */
  private origen(): { pueblo: string; causa: string; clave: string } | null {
    const st = this.st;
    for (let r = 0; r < st.len && st.t[r] <= Y; r++) {
      if (st.k[r] !== HechoTipo.Otro || st.getStr(st.s[r]) !== "antes:origen") continue;
      const m = /fueron los ([^.]+?)\. Se acabaron hace \d+ años, por ([^;.]+)/.exec(st.getStr(st.x[r]) ?? "");
      if (!m) return null;
      const clave = (Object.keys(CAUSA_TEXTO) as (keyof typeof CAUSA_TEXTO)[]).find((k) => CAUSA_TEXTO[k] === m[2] || m[2].startsWith(CAUSA_TEXTO[k])) ?? "";
      return { pueblo: m[1], causa: m[2].replace(/:.*$/, ""), clave };
    }
    return null;
  }

  /** La caída como último hilo (mejora 3): de dónde venían, qué se decidió, quién cayó primero, el último y qué queda. */
  private contarCaida(cd: CaidaDatos, cx: Ctx): TB[] {
    const st = this.st;
    const pe = this.people!;
    const pick = <T extends string>(l: readonly T[], k: string | number = "") => cx.ch.pick(l, `caida|${k}`);
    const out: TB[] = [];
    const cuando = (t: number) => {
      const d = dateOf(t);
      return `${d.season === 0 ? "la" : "el"} ${SEASONS[d.season]} del año ${d.year}`;
    };
    // De dónde venían, y si les pasó lo mismo que a los antepasados.
    const o = this.origen();
    const CAUSA_CLAVE: Record<string, string> = { hambre: "hambre", sed: "hambre", frío: "frio", enfermedad: "peste", "sus heridas": "guerra" };
    if (o) {
      out.push(fill(pick(H.H_ORIGEN), { pueblo: o.pueblo, causa: o.causa }));
      if (o.clave && CAUSA_CLAVE[cd.causa] === o.clave) {
        const d = dateOf(cd.desde);
        const c = (d.year === 1 && d.season === 3) || (d.year === 2 && d.season === 0) ? "En su primer invierno" : upperFirst(cuando(cd.desde));
        out.push(fill(pick(H.H_ORIGEN_OTRA_VEZ), { cuando: c }));
      }
    }
    out.push(new TB().add(pick(H.H_CAIDA_CAUSA[cd.causa] ?? H.H_CAIDA_CAUSA.otra)));
    // Lo que se decidió en el último año (las respuestas a las cartas y lo que la colonia hizo con su semilla).
    const desde = Math.max(0, cd.fin - Y);
    // Solo lo que se decidió sobre lo que la mató: la semilla, el reparto, la comida, el agua, los heridos.
    const TEMA: Record<string, RegExp> = {
      hambre: /semilla|reparti|reparto|raci[oó]n|comida|despensa|hambre|huerto|caza/i,
      sed: /agua|pozo|odre|sed/i,
      frío: /fuego|hoguera|abrigo|frío|leña/i,
      enfermedad: /aisl|enferm|curar|mal |tos|fiebre/i,
      "sus heridas": /herid|curar|defens|guardia|bestia/i,
    };
    const tema = TEMA[cd.causa] ?? /$^/;
    const decis: number[] = [];
    for (let r = st.lowerBound(desde); r < st.len && st.t[r] <= cd.fin; r++) {
      const s = st.getStr(st.s[r]) ?? "";
      const k = st.k[r];
      if (st.x[r] < 0) continue;
      const x = st.getStr(st.x[r]) ?? "";
      if (k === HechoTipo.Otro && /^huerto:(guardaron|comieron)/.test(s)) decis.push(r);
      else if (k === HechoTipo.Carta && st.n[r] !== NONE && tema.test(s + " " + x)) decis.push(r);
    }
    const vistos = new Set<string>();
    const elegidas: TB[] = [];
    for (const r of decis.slice().reverse()) {
      const x = firstSentence(this.written(st.getStr(st.x[r])!, [st.a[r], st.b[r]], cx));
      const key = x.text.replace(/\s+/g, " ");
      if (vistos.has(key) || vistos.size >= 2) continue;
      vistos.add(key);
      const pre = pick(H.H_DECIDIO, r);
      elegidas.unshift(pre ? withPrefix(pre, x, this.proper()) : x);
    }
    out.push(...elegidas);
    // Quién cayó primero (o los que cayeron juntos el primer día), los que siguieron, y el último.
    const ms = cd.muertes;
    if (ms.length) {
      const dia = (t: number) => Math.floor(t / TICKS_PER_DAY);
      const primeros = ms.filter((m) => dia(m.t) === dia(ms[0].t));
      const ultimo = ms[ms.length - 1];
      const fem = this.female(ms[0].p);
      const lista = (l: { p: number }[]): Piece[] => {
        const shown: Piece[] = l.slice(0, 4).map((m) => this.person(m.p, cx, true));
        return l.length > 4 ? [...shown.slice(0, 3), `${cuenta(l.length - 3)} más`] : shown;
      };
      if (primeros.length === 1) {
        if (ms.length > 1) out.push(fill(pick(H.H_PRIMERO), { a: this.person(ms[0].p, cx, true), el_primero: fem ? "la primera" : "el primero", cuando: cuando(ms[0].t) }));
      } else out.push(fill(pick(H.H_PRIMEROS), { lista: lista(primeros.filter((m) => m !== ultimo)), cuando: cuando(ms[0].t) }));
      const medio = ms.filter((m) => !primeros.includes(m) && m !== ultimo);
      if (medio.length) {
        const shown: Piece[] = medio.slice(0, 4).map((m) => this.person(m.p, cx));
        out.push(fill(pick(H.H_SIGUIERON), { lista: medio.length > 4 ? [...shown.slice(0, 3), `${cuenta(medio.length - 3)} más`] : shown }));
      }
      const fu = this.female(ultimo.p);
      out.push(fill(pick(H.H_ULTIMO), { a: this.person(ultimo.p, cx, true), el_ultimo: fu ? "la última" : "el último", el_ultimo_may: fu ? "La última" : "El último" }));
    }
    // Qué queda en pie: las tumbas y las obras con nombre.
    const obras: Piece[] = [];
    for (let r = 0; r < st.len && obras.length < 2; r++) {
      if (st.k[r] !== HechoTipo.Obra || st.a[r] < 0) continue;
      const m = /([A-ZÁÉÍÓÚÑ][\wáéíóúñü]+(?: [A-ZÁÉÍÓÚÑ][\wáéíóúñü]+)?), «([^»]+)»/.exec(st.getStr(st.x[r]) ?? "");
      if (m) obras.push({ text: m[1], ref: { kind: "palabra", id: m[1], gloss: m[2] } });
      else {
        const on = this.obraName(st.t[r], st.a[r]);
        if (on.gen) obras.push(on.piece);
      }
    }
    const tumbas = cd.tumbas === 1 ? "una tumba" : `${cuenta(cd.tumbas)} tumbas`;
    if (obras.length) out.push(fill(pick(H.H_QUEDA_OBRAS), { tumbas, obras: new TB().add(obras.length === 1 ? "la obra " : "las obras ").add(obras) }));
    else out.push(fill(pick(H.H_QUEDA), { tumbas }));
    const fu = ms.length ? this.female(ms[ms.length - 1].p) : false;
    out.push(fill(pick(H.H_FIN), { el_ultimo: fu ? "la última" : "el último" }));
    void pe;
    return out;
  }

  /** (Hilos y caída) La caída contada como texto plano, para la ruina que encuentra la partida siguiente; null si no cayó. */
  caidaTexto(): string[] | null {
    const cd = caidaDatos(this.people, this.sim.agents.alive);
    if (!cd) return null;
    const cx = new Ctx(new Chooser(`caida:${this.sim.seed}`));
    return this.contarCaida(cd, cx).map((tb) => tb.text);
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

// ---------------------------------------------------------------------------------------------
// Fase 10, tramo 10c (src/core/escrito): la voz de lo escrito. Desde el año de la primera tablilla ("Desde aquí, lo
// escrito", hecho `edad:escrito:desde`), la crónica deja de contar como relato que se deforma y abre cada año como
// registro, con su número (ANIO_ESCRITO de content/escrito.ts). Sin ese hecho, las aperturas de siempre.
// ---------------------------------------------------------------------------------------------

/** Año (desde 0) de la primera tablilla, o -1 si la colonia no escribe. */
export function anioEscrito(st: HechoStore): number {
  for (let r = 0; r < st.len; r++) if (st.k[r] === HechoTipo.Otro && st.getStr(st.s[r]) === "edad:escrito:desde") return Math.floor(st.t[r] / Y);
  return -1;
}
/** Las aperturas del año `yy`: las de lo escrito desde el año de la primera tablilla. */
function aperturasDelAnio(st: HechoStore, yy: number): readonly string[] {
  const a = anioEscrito(st);
  return a >= 0 && yy >= a ? ANIO_ESCRITO : C.ANIO_APERTURA;
}
