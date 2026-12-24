/**
 * Las lenguas de un mundo (fase 6): implementa LenguaApi (src/core/cronica/api.ts) y agrega lo que hace falta para
 * nombrar sin repetir dentro de una partida (`fresh`, `reserve`) y saber qué lenguas son parientes.
 *
 * - Una lengua por cultura: 0 = la colonia; c ≥ 1 = el clan vecino c − 1 de src/core/world (su `lang` dice de qué
 *   familia es; sin mundo, la familia sale de la semilla). Todo se deriva de (semilla del mundo, cultura, familia):
 *   no se guarda ninguna lengua, solo el registro de nombres ya dados (para no repetirlos y poder traducirlos).
 * - `name` es puro: (cultura, clase, semilla) → siempre el mismo nombre. `fresh` es el que usa la partida: prueba
 *   semillas hasta dar con un nombre que nadie lleva y lo anota en el registro (se guarda en el bloque "idioma").
 * - Ortografía legible en el celular: a lo sumo un diacrítico por palabra; cada palabra de 3 a 11 letras.
 */
import { Rng, hashString } from "../rng";
import { SIGNIFICADOS, type ClaseNombre, type LenguaApi, type NombreGenerado, type Significado } from "../cronica/api";
import {
  CONTABLES,
  CUALIDADES,
  MATERIAS,
  GLOSA_AGENTE,
  GLOSA_GENITIVO,
  GRAMATICAS,
  NOMBRE_LENGUA,
  NOMBRE_LENGUA_DE,
  SIGNIFICADO_ES,
  type PatronNombre,
} from "../../content/idioma";
import { GEN_VERSION, GEN_VERSIONS, NUM_FAMILIAS, STREAM, join, makeLengua, makeProto, normForm, spell, unspell, type LenguaDef } from "./gen";
import { legible, prohibida } from "./filtro";

export const CLASES: readonly ClaseNombre[] = ["persona", "apellido", "lugar", "obra", "espiritu", "capitulo", "mito", "clan", "epiteto", "bestia"]; // se guarda por índice (bloque "idioma"): agregar al final

/** Lo que la partida necesita además del contrato. */
export interface Lengua extends LenguaApi {
  /** Semilla del mundo de la que salen todas las lenguas. */
  readonly seed: number;
  /** Versión del generador con la que nació esta partida (GEN_VERSION al empezarla). */
  readonly genVersion: number;
  /** Nombre nuevo que nadie lleva en la partida (lo anota en el registro). Determinista según el orden de llamadas. */
  fresh(culture: number, kind: ClaseNombre, seed: number): NombreGenerado;
  /** Marca una palabra como usada (nombres que vienen de otro lado). */
  reserve(word: string): void;
  isUsed(word: string): boolean;
  /** Nombre del lugar de la colonia en su propia lengua (puro; queda reservado al instalarse). */
  colonia(): NombreGenerado;
  /** Familia de lenguas de una cultura; dos culturas de la misma familia son parientes. */
  family(culture: number): number;
  related(a: number, b: number): boolean;
  /** Sube cuando cambia el registro (para no rearmar vistas sin necesidad). */
  version(): number;
  /** Palabras que `fresh` no da aunque nadie las lleve (los clanes del mundo y sus espíritus: AUD6-15). */
  blocked: ((word: string) => boolean) | null;
}

type Entry = [word: string, culture: number, kind: number, seed: number];

/** Núcleos que nombran bien una montaña (generador 2). */
const MONTANA = new Set(["cumbre", "piedra", "grieta"]);
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function pickW(r: Rng, ps: readonly PatronNombre[]): PatronNombre {
  let total = 0;
  for (const p of ps) total += p.peso;
  let x = r.int(total);
  for (const p of ps) if ((x -= p.peso) < 0) return p;
  return ps[ps.length - 1];
}

// ---------------------------------------------------------------------------------------------
// Castellano
// ---------------------------------------------------------------------------------------------

/** Femeninos que llevan "el" (a tónica): "el agua", "el hambre". */
const EL_FEM = new Set(["agua", "hambre"]);
const art = (m: Significado) => (SIGNIFICADO_ES[m].g === "m" || EL_FEM.has(SIGNIFICADO_ES[m].n) ? "el" : "la");
const artPl = (m: Significado) => (SIGNIFICADO_ES[m].g === "m" ? "los" : "las");
const adj = (q: Significado, n: Significado) => {
  const a = SIGNIFICADO_ES[q].adj;
  return a ? a[SIGNIFICADO_ES[n].g === "f" ? 1 : 0] : SIGNIFICADO_ES[q].n;
};
/** Frase nominal sin artículo: "fuego hondo", "primer fuego", "fuego de piedra". */
function npQ(q: Significado, n: Significado): string {
  if (q === "primero") return `${SIGNIFICADO_ES[n].g === "f" ? "primera" : "primer"} ${SIGNIFICADO_ES[n].n}`;
  return `${SIGNIFICADO_ES[n].n} ${adj(q, n)}`;
}
function npM(m: Significado, n: Significado): string {
  if (SIGNIFICADO_ES[m].adj) return npQ(m, n);
  return `${SIGNIFICADO_ES[n].n} ${MATERIAS.includes(m) ? `de ${SIGNIFICADO_ES[m].n}` : de(m, SIGNIFICADO_ES[m].n)}`;
}
/** "del eco", "de la grieta", "del agua". */
function de(m: Significado, np: string): string {
  const a = art(m);
  return a === "el" ? `del ${np}` : `de la ${np}`;
}

// ---------------------------------------------------------------------------------------------
// Lenguas
// ---------------------------------------------------------------------------------------------

/** Fase 7b: cultura del dialecto de la ciudad hija `id` = DIALECTO_BASE + id (familia de la lengua del pueblo). */
export const DIALECTO_BASE = 1000;

export class Lenguas implements Lengua {
  readonly genVersion: number;
  private protos = new Map<number, ReturnType<typeof makeProto>>();
  private defs = new Map<string, LenguaDef>();
  private lexRev = new Map<string, Map<string, string>>();
  private used = new Map<string, Entry>();
  private order: Entry[] = [];
  private seen = new Map<number, Map<string, string>>();
  private ver = 0;

  /**
   * @param seed semilla del mundo (o de la partida si no hay mundo).
   * @param familyOf familia de una cultura c ≥ 1 (el `lang` de su clan); undefined → sale de la semilla.
   */
  /** Palabras que no se dan aunque nadie las lleve en la partida (los clanes del mundo y sus espíritus: AUD6-15). */
  blocked: ((word: string) => boolean) | null = null;

  constructor(
    readonly seed: number,
    private familyOf?: (culture: number) => number | undefined,
    genVersion = GEN_VERSION,
  ) {
    if (!GEN_VERSIONS.includes(genVersion)) throw new Error(`idioma: generador ${genVersion}, este usa el ${GEN_VERSION}`);
    this.genVersion = genVersion;
  }

  family(culture: number): number {
    if (culture <= 0) return 0;
    // Fase 7b: el dialecto de una ciudad hija es una lengua hermana de la del pueblo (misma familia, otra lengua).
    if (culture >= DIALECTO_BASE) return 0;
    const f = this.familyOf?.(culture);
    if (f !== undefined && f >= 0) return f;
    return (hashString(`familia:${this.seed}:${culture}`) % NUM_FAMILIAS) >>> 0;
  }

  related(a: number, b: number): boolean {
    return this.family(a) === this.family(b);
  }

  /** Definición de la lengua de una cultura (se arma una vez y queda en caché). */
  def(culture: number): LenguaDef {
    const f = this.family(culture);
    const key = `${culture}:${f}`;
    let d = this.defs.get(key);
    if (!d) {
      let p = this.protos.get(f);
      if (!p) this.protos.set(f, (p = makeProto(this.seed, f, this.genVersion)));
      d = makeLengua(this.seed, culture, f, p, this.genVersion);
      this.defs.set(key, d);
    }
    return d;
  }

  word(culture: number, meaning: Significado): string {
    const L = this.def(culture);
    return spell(L.lex[meaning], L);
  }

  name(culture: number, kind: ClaseNombre, seed: number): NombreGenerado {
    const L = this.def(culture);
    const g = GRAMATICAS[kind];
    const r = new Rng(this.seed, `${STREAM}:nombre:${culture}:${kind}:${seed >>> 0}`);
    const minLen = g.unaPalabra && kind !== "persona" ? 4 : 3;
    const v = this.genVersion;
    let out: NombreGenerado | null = null;
    for (let attempt = 0; attempt < 30; attempt++) {
      const n = this.build(L, kind, r);
      const words = n.word.split(" ");
      const ok =
        words.every((w) => w.length >= minLen && w.length <= g.maxLetras) && !prohibida(n.word, v) && (!g.unaPalabra || words.length === 1) && (v < 2 || legible(n.word));
      out = n;
      if (ok) break;
    }
    this.remember(culture, out!);
    return out!;
  }

  private remember(culture: number, n: NombreGenerado): void {
    let m = this.seen.get(culture);
    if (!m) this.seen.set(culture, (m = new Map()));
    if (m.size < 4000) m.set(n.word.toLowerCase(), n.gloss);
  }

  private build(L: LenguaDef, kind: ClaseNombre, r: Rng): NombreGenerado {
    const g = GRAMATICAS[kind];
    const p = pickW(r, g.patrones);
    const N = g.nucleo[r.int(g.nucleo.length)];
    const mods = p.forma === "N-de Npl" ? CONTABLES : g.mod;
    let M = mods[r.int(mods.length)];
    if (M === N) M = mods[(mods.indexOf(M) + 1) % mods.length];
    let Q = CUALIDADES[r.int(CUALIDADES.length)];
    if (Q === N) Q = CUALIDADES[(CUALIDADES.indexOf(Q) + 1) % CUALIDADES.length];
    const lex = L.lex;
    const gl = (m: Significado) => SIGNIFICADO_ES[m].glosa;
    const lw = (ph: string) => cap(spell(ph, L));
    const comp = (mod: Significado, head: Significado) => (L.orden === "mh" ? join(lex[mod], lex[head], L.link) : join(lex[head], lex[mod], L.link));
    const compGl = (mod: Significado, head: Significado) => (L.orden === "mh" ? `${gl(mod)}-${gl(head)}` : `${gl(head)}-${gl(mod)}`);
    const genW = (mod: Significado) => join(lex[mod], L.gen, L.link);
    const twoWords = (modW: string, modGl: string, headW: string, headGl: string) =>
      L.orden === "mh" ? { word: `${lw(modW)} ${lw(headW)}`, gloss: `${modGl} ${headGl}` } : { word: `${lw(headW)} ${lw(modW)}`, gloss: `${headGl} ${modGl}` };
    let word: string;
    let gloss: string;
    let es: string; // castellano en minúsculas, sin artículo
    let head: Significado = N; // de quién es el artículo
    switch (p.forma) {
      case "Q+N":
        word = lw(comp(Q, N));
        gloss = compGl(Q, N);
        es = npQ(Q, N);
        break;
      case "M+N":
        word = lw(comp(M, N));
        gloss = compGl(M, N);
        es = npM(M, N);
        break;
      case "M-de N":
      case "N-de Npl": {
        const t = twoWords(genW(M), `${gl(M)}-${GLOSA_GENITIVO}`, lex[N], gl(N));
        word = t.word;
        gloss = t.gloss;
        es = p.forma === "M-de N" ? `${SIGNIFICADO_ES[N].n} ${de(M, SIGNIFICADO_ES[M].n)}` : `${SIGNIFICADO_ES[N].n} de ${artPl(M)} ${SIGNIFICADO_ES[M].pl}`;
        break;
      }
      case "primer N":
        word = lw(comp("primero", N));
        gloss = compGl("primero", N);
        es = npQ("primero", N);
        break;
      case "N-ag":
        word = lw(join(lex[N], L.ag, L.link));
        gloss = `${gl(N)}-${GLOSA_AGENTE}`;
        es = de(N, SIGNIFICADO_ES[N].n);
        break;
      case "Q+N-ag":
        word = lw(join(comp(Q, N), L.ag, L.link));
        gloss = `${compGl(Q, N)}-${GLOSA_AGENTE}`;
        es = de(N, npQ(Q, N));
        break;
      case "M+N-ag":
        word = lw(join(comp(M, N), L.ag, L.link));
        gloss = `${compGl(M, N)}-${GLOSA_AGENTE}`;
        es = de(N, npM(M, N));
        break;
    }
    head = N;
    let spanish: string;
    if (g.castellano === "titulo") spanish = cap(g.articulo ? `${art(head)} ${es}` : es);
    else {
      // Nombre propio: mayúscula en las palabras llenas ("la Grieta del Eco", "del Fuego Hondo").
      const body = es
        .split(" ")
        .map((w) => (["de", "del", "la", "el", "los", "las"].includes(w) ? w : cap(w)))
        .join(" ");
      spanish = g.articulo ? `${art(head)} ${body}` : body;
    }
    return { word, gloss, spanish };
  }

  fresh(culture: number, kind: ClaseNombre, seed: number): NombreGenerado {
    let n: NombreGenerado | null = null;
    let s = seed >>> 0;
    for (let k = 0; k < 64; k++) {
      s = (seed + Math.imul(k, 0x9e3779b1)) >>> 0;
      n = this.name(culture, kind, s);
      if (!this.used.has(n.word.toLowerCase()) && !this.blocked?.(n.word)) break;
    }
    this.record([n!.word, culture, CLASES.indexOf(kind), s]);
    return n!;
  }

  private record(e: Entry): void {
    const key = e[0].toLowerCase();
    if (this.used.has(key)) return;
    this.used.set(key, e);
    this.order.push(e);
    this.ver++;
  }

  reserve(word: string): void {
    for (const w of [word]) if (w) this.record([w, -1, -1, 0]);
  }

  isUsed(word: string): boolean {
    return this.used.has(word.toLowerCase());
  }

  colonia(): NombreGenerado {
    const base = hashString(`colonia:${this.seed}`);
    if (this.genVersion < 2) return this.name(0, "lugar", base);
    // Generador 2: la montaña se traduce como algo de montaña ("la Cumbre Honda"), no como un camino o un bosque.
    for (let k = 0; k < 64; k++) {
      const n = this.name(0, "lugar", (base + Math.imul(k, 0x9e3779b1)) >>> 0);
      const words = (n.spanish ?? "").split(" ").filter((w) => !["el", "la", "los", "las"].includes(w));
      const head = /^primer/i.test(words[0] ?? "") ? words[1] : words[0];
      if (head && MONTANA.has(head.toLowerCase())) return n;
    }
    return this.name(0, "lugar", base);
  }

  gloss(culture: number, word: string): string | null {
    const key = word.trim().toLowerCase();
    if (!key) return null;
    const L = this.def(culture);
    let rev = this.lexRev.get(L.culture + ":" + L.family);
    if (!rev) {
      rev = new Map();
      for (const m of SIGNIFICADOS) rev.set(spell(L.lex[m], L), SIGNIFICADO_ES[m].glosa);
      this.lexRev.set(L.culture + ":" + L.family, rev);
    }
    const direct = rev.get(key);
    if (direct) return direct;
    const e = this.used.get(key);
    if (e && e[1] === culture && e[2] >= 0) return this.name(culture, CLASES[e[2]], e[3]).gloss;
    const seen = this.seen.get(culture)?.get(key);
    if (seen) return seen;
    // Segmentación: raíces, genitivo, agente y vocal de enlace.
    const parts: string[] = [];
    for (const w of key.split(/\s+/)) {
      const g = this.segment(L, unspell(w, L));
      if (!g) return null;
      parts.push(g);
    }
    return parts.join(" ");
  }

  private segment(L: LenguaDef, p: string): string | null {
    const morphs: { f: string; g: string; root: boolean }[] = SIGNIFICADOS.map((m) => ({ f: normForm(L.lex[m]), g: SIGNIFICADO_ES[m].glosa, root: true }));
    morphs.push({ f: normForm(L.gen), g: GLOSA_GENITIVO, root: false }, { f: normForm(L.ag), g: GLOSA_AGENTE, root: false });
    const n = p.length;
    const cost = new Array<number>(n + 1).fill(Infinity);
    const back: { from: number; g: string | null; root: boolean }[] = new Array(n + 1);
    cost[0] = 0;
    for (let i = 0; i < n; i++) {
      if (cost[i] === Infinity) continue;
      const step = (to: number, c: number, g: string | null, root: boolean) => {
        if (to <= n && cost[i] + c < cost[to]) {
          cost[to] = cost[i] + c;
          back[to] = { from: i, g, root };
        }
      };
      if (i > 0 && p[i] === L.link) step(i + 1, 1.5, null, false);
      for (const m of morphs) {
        if (!m.f) continue;
        if (p.startsWith(m.f, i)) step(i + m.f.length, 1, m.g, m.root);
        else if (i > 0 && m.f.length >= 2 && p[i - 1] === m.f[0] && p.startsWith(m.f.slice(1), i)) step(i + m.f.length - 1, 1.2, m.g, m.root);
      }
    }
    if (cost[n] === Infinity) return null;
    const gs: string[] = [];
    let roots = 0;
    for (let at = n; at > 0; at = back[at].from) {
      const b = back[at];
      if (b.g) gs.push(b.g);
      if (b.root) roots++;
    }
    return roots > 0 ? gs.reverse().join("-") : null;
  }

  describe(culture: number): { name: string; sample: NombreGenerado[] } {
    const L = this.def(culture);
    const of = NOMBRE_LENGUA_DE[L.nombreDe % NOMBRE_LENGUA_DE.length];
    const name = `${NOMBRE_LENGUA[L.nombre % NOMBRE_LENGUA.length]} de ${artPl(of)} ${SIGNIFICADO_ES[of].pl}`;
    const kinds: ClaseNombre[] = ["persona", "lugar", "espiritu", "obra", "clan", "epiteto"];
    return { name, sample: kinds.map((k, i) => this.name(culture, k, 1000 + i)) };
  }

  version(): number {
    return this.ver;
  }

  // ---------------------------------------------------------------------------------------------
  // Guardado: solo el registro de nombres dados (las lenguas se rehacen de la semilla).
  // ---------------------------------------------------------------------------------------------

  entries(): readonly Entry[] {
    return this.order;
  }

  restoreEntries(list: readonly Entry[]): void {
    this.used.clear();
    this.order = [];
    for (const e of list) this.record([e[0], e[1], e[2], e[3]]);
    this.ver = 0;
  }
}
