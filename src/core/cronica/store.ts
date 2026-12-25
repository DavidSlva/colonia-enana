/**
 * Registro compacto de hechos (fase 6): columnas en arreglos tipados que crecen al doble, textos e ids en una tabla de
 * cadenas sin repetir. Los hechos se agregan en orden de tick (la simulación no retrocede) y nunca se reordenan.
 *
 * Compactar (pensado para 100 años y miles de colonos): los hechos MENORES (importancia 1) de más de MINOR_KEEP_YEARS
 * años se funden en cuentas por año y tipo cuando pasan de MINOR_BUDGET; si aun así quedan más de MINOR_HARD, se funden
 * los menores más viejos aunque sean recientes. Los de importancia 2 y 3 no se compactan nunca. Lo que se pierde de un
 * hecho menor fundido (quién nació, quién murió) se puede rearmar de People: la biografía lo hace.
 *
 * Todo es determinista: compactar depende solo de lo guardado (las cuentas, el orden y los umbrales).
 */
import { TICKS_PER_YEAR } from "../calendar";
import { HechoTipo, type Hecho } from "./api";

export const NONE = -2147483648;
export const MINOR_KEEP_YEARS = 5;
export const MINOR_BUDGET = 4000;
/** Tanda extra antes de compactar (para no compactar a cada hecho). */
export const MINOR_SLACK = 1000;
export const MINOR_HARD = 12000;
/** 2 (2026-12-25, hilos): la causa de cada hecho (`w`, la que conoce su carta). El 1 carga sin causas. */
export const STORE_FORMAT = 2;
const EMPTY: readonly number[] = [];

export interface StoreBlob {
  f: number;
  /** Ticks en diferencias (el primero absoluto). */
  t: number[];
  k: number[];
  i: number[];
  /** Personas +1 (0 = ninguna). */
  a: number[];
  b: number[];
  /** n: el número o null. */
  n: (number | null)[];
  /** Índices en str +1 (0 = ninguno). */
  s: number[];
  s2: number[];
  x: number[];
  str: string[];
  /** Cuentas de hechos menores fundidos: [año, tipo, cuántos]. */
  agg: number[];
  /** Cuántos hechos se fundieron en total. */
  folded: number;
  /** Causa de cada hecho: índice en str +1 (0 = ninguna). Solo si algún hecho la tiene (FORMAT 2). */
  w?: number[];
  /** Umbral de la próxima compactación (AUD6-01; falta en bloques viejos: 0). */
  nc?: number;
  /** Ciudad de cada hecho +1 (0 = la principal). Solo si algún hecho la tiene. */
  c?: number[];
}

export class HechoStore {
  len = 0;
  cap = 0;
  t = new Int32Array(0);
  k = new Uint8Array(0);
  i = new Uint8Array(0);
  a = new Int32Array(0);
  b = new Int32Array(0);
  n = new Int32Array(0);
  s = new Int32Array(0);
  s2 = new Int32Array(0);
  x = new Int32Array(0);
  /** Causa (índice en la tabla de cadenas; -1 = ninguna). */
  w = new Int32Array(0);
  /** Ciudad (-1 = la principal o la única). */
  c = new Int32Array(0);
  strs: string[] = [];
  private strIdx = new Map<string, number>();
  /** Cuentas de lo fundido: clave año * 64 + tipo. */
  agg = new Map<number, number>();
  folded = 0;
  minor = 0;
  /** Sube con cada cambio (agregar o compactar). */
  rev = 0;

  constructor(cap = 256) {
    this.grow(cap);
  }

  private grow(min: number): void {
    let cap = Math.max(16, this.cap);
    while (cap < min) cap *= 2;
    if (cap === this.cap) return;
    const g = <T extends Int32Array | Uint8Array>(old: T, Ctor: new (n: number) => T): T => {
      const nw = new Ctor(cap);
      nw.set(old.subarray(0, this.len));
      return nw;
    };
    this.t = g(this.t, Int32Array);
    this.k = g(this.k, Uint8Array);
    this.i = g(this.i, Uint8Array);
    this.a = g(this.a, Int32Array);
    this.b = g(this.b, Int32Array);
    this.n = g(this.n, Int32Array);
    this.s = g(this.s, Int32Array);
    this.s2 = g(this.s2, Int32Array);
    this.x = g(this.x, Int32Array);
    this.w = g(this.w, Int32Array);
    this.c = g(this.c, Int32Array);
    this.cap = cap;
  }

  str(v: string | undefined): number {
    if (v === undefined) return -1;
    let id = this.strIdx.get(v);
    if (id === undefined) {
      id = this.strs.length;
      this.strs.push(v);
      this.strIdx.set(v, id);
    }
    return id;
  }

  getStr(id: number): string | undefined {
    return id >= 0 ? this.strs[id] : undefined;
  }

  push(h: Hecho): number {
    if (this.len >= this.cap) this.grow(this.len + 1);
    const r = this.len++;
    this.t[r] = h.t | 0;
    this.k[r] = h.k;
    this.i[r] = h.i;
    this.a[r] = h.a !== undefined && h.a >= 0 ? h.a : -1;
    this.b[r] = h.b !== undefined && h.b >= 0 ? h.b : -1;
    this.n[r] = h.n !== undefined ? h.n | 0 : NONE;
    this.s[r] = this.str(h.s);
    this.s2[r] = this.str(h.s2);
    this.x[r] = this.str(h.x);
    this.w[r] = this.str(h.w);
    if (h.w !== undefined) this.hasCause = true;
    this.c[r] = h.c !== undefined && h.c >= 0 ? h.c | 0 : -1;
    if (h.c !== undefined && h.c >= 0) this.hasCity = true;
    if (h.i === 1) this.minor++;
    this.rev++;
    return r;
  }

  get(r: number): Hecho {
    const h: Hecho = { t: this.t[r], k: this.k[r] as HechoTipo, i: this.i[r] as 1 | 2 | 3 };
    if (this.a[r] >= 0) h.a = this.a[r];
    if (this.b[r] >= 0) h.b = this.b[r];
    if (this.n[r] !== NONE) h.n = this.n[r];
    const s = this.getStr(this.s[r]);
    if (s !== undefined) h.s = s;
    const s2 = this.getStr(this.s2[r]);
    if (s2 !== undefined) h.s2 = s2;
    const x = this.getStr(this.x[r]);
    if (x !== undefined) h.x = x;
    const w = this.getStr(this.w[r]);
    if (w !== undefined) h.w = w;
    if (this.c[r] >= 0) h.c = this.c[r];
    return h;
  }

  /** Algún hecho tiene ciudad (si no, el bloque no guarda la columna). */
  hasCity = false;
  /** Algún hecho tiene causa (si no, el bloque no guarda la columna). */
  hasCause = false;

  /**
   * Le pone causa a un hecho ya anotado (la carta que lo explica llegó después, en el mismo tick). Solo si no tenía.
   * No cambia nada de la partida: es texto para leer.
   */
  setCause(r: number, w: string): boolean {
    if (r < 0 || r >= this.len || this.w[r] >= 0 || !w) return false;
    this.w[r] = this.str(w);
    this.hasCause = true;
    this.rev++;
    return true;
  }

  // ------------------------------------------------------------------ índice por persona (AUD6-11)

  /** Filas de cada persona (a, b, el padre de un nacimiento, los muertos de una hambruna). Derivado y perezoso. */
  private idx: Map<number, number[]> | null = null;
  private idxLen = 0;

  /** Filas en que aparece p, en orden. Se extiende con lo nuevo; compactar lo rehace. No modificar el arreglo. */
  rowsOf(p: number): readonly number[] {
    if (!this.idx) {
      this.idx = new Map();
      this.idxLen = 0;
    }
    const idx = this.idx;
    const add = (q: number, r: number) => {
      if (q < 0) return;
      const l = idx.get(q);
      if (!l) idx.set(q, [r]);
      else if (l[l.length - 1] !== r) l.push(r);
    };
    for (let r = this.idxLen; r < this.len; r++) {
      add(this.a[r], r);
      add(this.b[r], r);
      if (this.k[r] === HechoTipo.Nacimiento && this.n[r] !== NONE) add(this.n[r], r);
      if (this.k[r] === HechoTipo.Hambre && this.s2[r] >= 0) for (const v of (this.strs[this.s2[r]] ?? "").split(",")) if (v) add(Number(v), r);
    }
    this.idxLen = this.len;
    return idx.get(p) ?? EMPTY;
  }

  /** ¿Hace falta compactar? (barato: una comparación). */
  needsCompaction(): boolean {
    return this.minor > MINOR_BUDGET + MINOR_SLACK && this.minor >= this.nextCheck;
  }
  /**
   * No se vuelve a intentar hasta que entren MINOR_SLACK menores más (si todos eran recientes, no se pudo fundir).
   * Se guarda (`nc`): si no, una partida cargada compactaría en otro momento que la que no se guardó (AUD6-01).
   */
  nextCheck = 0;

  /**
   * Funde los hechos menores más viejos en cuentas por año y tipo. `now`: tick actual. Devuelve cuántos fundió.
   * Primero los de más de MINOR_KEEP_YEARS años hasta bajar a MINOR_BUDGET; después, si sigue sobre MINOR_HARD, los
   * más viejos aunque sean recientes.
   */
  compact(now: number): number {
    const limit = now - MINOR_KEEP_YEARS * TICKS_PER_YEAR;
    let excess = this.minor - MINOR_BUDGET;
    let hardExcess = this.minor - MINOR_HARD;
    if (excess <= 0) return 0;
    let w = 0;
    let removed = 0;
    for (let r = 0; r < this.len; r++) {
      const minor = this.i[r] === 1;
      const old = this.t[r] < limit;
      if (minor && ((old && excess > 0) || hardExcess > 0)) {
        const key = Math.floor(this.t[r] / TICKS_PER_YEAR) * 64 + this.k[r];
        this.agg.set(key, (this.agg.get(key) ?? 0) + 1);
        excess--;
        hardExcess--;
        removed++;
        continue;
      }
      if (w !== r) {
        this.t[w] = this.t[r];
        this.k[w] = this.k[r];
        this.i[w] = this.i[r];
        this.a[w] = this.a[r];
        this.b[w] = this.b[r];
        this.n[w] = this.n[r];
        this.s[w] = this.s[r];
        this.s2[w] = this.s2[r];
        this.x[w] = this.x[r];
        this.w[w] = this.w[r];
        this.c[w] = this.c[r];
      }
      w++;
    }
    this.len = w;
    this.minor -= removed;
    this.nextCheck = this.minor + MINOR_SLACK;
    this.folded += removed;
    if (removed > 0) {
      this.idx = null;
      this.rev++;
      this.gcStrings();
    }
    return removed;
  }

  /** Rehace la tabla de cadenas con solo las que siguen en uso (en orden de primer uso: determinista). */
  private gcStrings(): void {
    const old = this.strs;
    this.strs = [];
    this.strIdx = new Map();
    // Una sola pasada por fila para que el orden de la tabla sea el de primer uso.
    for (let r = 0; r < this.len; r++) {
      if (this.s[r] >= 0) this.s[r] = this.str(old[this.s[r]]);
      if (this.s2[r] >= 0) this.s2[r] = this.str(old[this.s2[r]]);
      if (this.x[r] >= 0) this.x[r] = this.str(old[this.x[r]]);
      if (this.w[r] >= 0) this.w[r] = this.str(old[this.w[r]]);
    }
  }

  /** Hechos fundidos de un año y tipo (para "ese año nacieron 40 más"). */
  foldedCount(year0: number, kind: HechoTipo): number {
    return this.agg.get(year0 * 64 + kind) ?? 0;
  }

  /** Primera fila con tick >= t (búsqueda binaria: los ticks no bajan). */
  lowerBound(t: number): number {
    let lo = 0;
    let hi = this.len;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (this.t[m] < t) lo = m + 1;
      else hi = m;
    }
    return lo;
  }

  toBlob(): StoreBlob {
    const L = this.len;
    const t: number[] = new Array(L);
    const k: number[] = new Array(L);
    const i: number[] = new Array(L);
    const a: number[] = new Array(L);
    const b: number[] = new Array(L);
    const n: (number | null)[] = new Array(L);
    const s: number[] = new Array(L);
    const s2: number[] = new Array(L);
    const x: number[] = new Array(L);
    let prev = 0;
    for (let r = 0; r < L; r++) {
      t[r] = this.t[r] - prev;
      prev = this.t[r];
      k[r] = this.k[r];
      i[r] = this.i[r];
      a[r] = this.a[r] + 1;
      b[r] = this.b[r] + 1;
      n[r] = this.n[r] === NONE ? null : this.n[r];
      s[r] = this.s[r] + 1;
      s2[r] = this.s2[r] + 1;
      x[r] = this.x[r] + 1;
    }
    const agg: number[] = [];
    for (const key of [...this.agg.keys()].sort((p, q) => p - q)) agg.push(Math.floor(key / 64), key % 64, this.agg.get(key)!);
    const o: StoreBlob = { f: STORE_FORMAT, t, k, i, a, b, n, s, s2, x, str: this.strs.slice(), agg, folded: this.folded };
    if (this.nextCheck > 0) o.nc = this.nextCheck;
    if (this.hasCity) {
      const c: number[] = new Array(L);
      for (let r = 0; r < L; r++) c[r] = this.c[r] + 1;
      o.c = c;
    }
    if (this.hasCause) {
      const w: number[] = new Array(L);
      for (let r = 0; r < L; r++) w[r] = this.w[r] + 1;
      o.w = w;
    }
    return o;
  }

  static fromBlob(o: StoreBlob): HechoStore {
    if (!o || (o.f !== STORE_FORMAT && o.f !== 1) || !Array.isArray(o.t)) throw new Error("Registro de la crónica de otro formato.");
    const L = o.t.length;
    for (const col of [o.k, o.i, o.a, o.b, o.n, o.s, o.s2, o.x]) if (!Array.isArray(col) || col.length !== L) throw new Error("Registro de la crónica incompleto.");
    const st = new HechoStore(L);
    st.strs = o.str.slice();
    st.strs.forEach((v, j) => st.strIdx.set(v, j));
    let tick = 0;
    for (let r = 0; r < L; r++) {
      tick += o.t[r];
      st.t[r] = tick;
      st.k[r] = o.k[r];
      st.i[r] = o.i[r];
      st.a[r] = o.a[r] - 1;
      st.b[r] = o.b[r] - 1;
      st.n[r] = o.n[r] === null ? NONE : o.n[r]!;
      st.s[r] = o.s[r] - 1;
      st.s2[r] = o.s2[r] - 1;
      st.x[r] = o.x[r] - 1;
      if (o.i[r] === 1) st.minor++;
    }
    st.len = L;
    for (let j = 0; j + 2 < o.agg.length; j += 3) st.agg.set(o.agg[j] * 64 + o.agg[j + 1], o.agg[j + 2]);
    st.folded = o.folded | 0;
    st.nextCheck = Number.isInteger(o.nc) && o.nc! > 0 ? o.nc! : 0;
    if (Array.isArray(o.c) && o.c.length === L) {
      for (let r = 0; r < L; r++) st.c[r] = (o.c[r] | 0) - 1;
      st.hasCity = o.c.some((v) => v > 0);
    } else st.c.fill(-1);
    if (o.f >= 2 && Array.isArray(o.w) && o.w.length === L) {
      for (let r = 0; r < L; r++) st.w[r] = (o.w[r] | 0) - 1;
      st.hasCause = o.w.some((v) => v > 0);
    } else st.w.fill(-1);
    return st;
  }
}
