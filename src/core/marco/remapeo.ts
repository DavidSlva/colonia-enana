/**
 * Fase 6c-3, tajada 3 ("tomar tierra"; decisión "Fase 6c-3, tajada 3" en docs/decisiones.md): renumerar las casillas
 * de una partida cuando el mapa crece a lo ancho.
 *
 * El índice de una casilla es `(z · alto + y) · ancho + x`. Al crecer al este o al sur, ninguna casilla cambia de x, y ni
 * z, pero sí de número: `f(i)` da el número nuevo (pura; conserva el orden y los vecinos). Este archivo tiene la función,
 * los ayudantes para aplicarla a lo guardado y el guardián: un bloque, una clave o una fila que la lista de
 * `remapeo-bloques.ts` no conoce lanza `NoSeMide`, y entonces no se toma tierra (la prueba de la lista lo dice).
 */

import { BARRIO_LADO as BARRIO_64 } from "../industria/api";

/** Lado del bloque de 16 × 16 × 1 (el de path/, el del guardado y el de las métricas). */
const B = 16;

export interface Remapeo {
  /** Ancho, alto y niveles de antes. */
  w: number;
  h: number;
  d: number;
  /** Ancho y alto nuevos (los niveles no cambian). */
  W: number;
  H: number;
}

/** Lo que la lista no conoce: no se toma tierra hasta que alguien lo anote. */
export class NoSeMide extends Error {
  constructor(readonly donde: string) {
    super(`No se sabe renumerar ${donde}`);
    this.name = "NoSeMide";
  }
}

/** Los ayudantes de la lista: renumeran en el lugar (los JSON ya leídos) y vigilan lo que no conocen. */
export class Renumera {
  readonly size: number;
  readonly nuevo: number;
  /** Bloque que se está renumerando (para los mensajes). */
  bloque = "";
  /** La ciudad mirada (lo que es de otra ciudad no se renumera). */
  ciudad = 0;
  /** Los bloques de la partida (lo que un bloque guarda puede depender de que otro exista: los barrios de 11d). */
  hay: ReadonlySet<string> = new Set();
  constructor(readonly r: Remapeo) {
    this.size = r.w * r.h * r.d;
    this.nuevo = r.W * r.H * r.d;
  }

  /** El número nuevo de la casilla `i`; lo que no es una casilla (−1, textos, fuera del mapa) queda igual. */
  i = (v: unknown): unknown => {
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v >= this.size) return v;
    const { w, h, W, H } = this.r;
    const x = v % w;
    const q = (v - x) / w;
    const y = q % h;
    const z = (q - y) / h;
    return (z * H + y) * W + x;
  };

  /** Número de bloque de 16 × 16 × 1 nuevo (bloques en orden de nivel, fila y columna). */
  b = (v: unknown): unknown => {
    const bw = Math.ceil(this.r.w / B), bh = Math.ceil(this.r.h / B);
    const n = bw * bh * this.r.d;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v >= n) return v;
    const BW = Math.ceil(this.r.W / B), BH = Math.ceil(this.r.H / B);
    const bx = v % bw;
    const q = (v - bx) / bw;
    const by = q % bh;
    const z = (q - by) / bh;
    return (z * BH + by) * BW + bx;
  };

  /**
   * Barrio de 64 × 64 de `barrioDe` (industria/api.ts): `fila · ceil(ancho / 64) + columna`. Al crecer el ancho cambia
   * cuántos hay por fila; lo negativo queda igual.
   */
  b64 = (v: unknown): unknown => {
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0) return v;
    const pf = Math.max(1, Math.ceil(this.r.w / BARRIO_64)), PF = Math.max(1, Math.ceil(this.r.W / BARRIO_64));
    const x = v % pf;
    return ((v - x) / pf) * PF + x;
  };

  falla(campo: string): never {
    throw new NoSeMide(`${this.bloque}.${campo}`);
  }

  /** Comprueba que el objeto `o` no traiga claves que la lista no conoce. */
  claves(o: unknown, conocidas: readonly string[], donde = ""): void {
    if (!o || typeof o !== "object" || Array.isArray(o)) return;
    for (const k of Object.keys(o)) if (!conocidas.includes(k)) this.falla(`${donde}${k}`);
  }

  /** Renumera las casillas de una lista (en el lugar). */
  lista(a: unknown): void {
    if (!Array.isArray(a)) return;
    for (let k = 0; k < a.length; k++) a[k] = this.i(a[k]);
  }

  /** Renumera los campos `campos` del objeto (casillas sueltas) y las listas de casillas de `listas`. */
  obj(o: unknown, campos: readonly string[], listas: readonly string[] = [], conocidas?: readonly string[], donde = ""): void {
    if (!o || typeof o !== "object") return;
    const r = o as Record<string, unknown>;
    if (conocidas) this.claves(r, conocidas, donde);
    for (const k of campos) if (k in r) r[k] = this.i(r[k]);
    for (const k of listas) this.lista(r[k]);
  }

  /** `obj` en cada elemento de la lista. */
  objs(a: unknown, campos: readonly string[], listas: readonly string[] = [], conocidas?: readonly string[], donde = ""): void {
    if (!Array.isArray(a)) return;
    for (const o of a) this.obj(o, campos, listas, conocidas, donde);
  }

  /**
   * Filas posicionales (arreglos): las columnas `cols` son casillas y las `listas`, listas de casillas. `largos`: los
   * largos que la lista conoce (una fila más larga trae algo nuevo: falla).
   */
  filas(a: unknown, cols: readonly number[], listas: readonly number[] = [], largoMax?: number, donde = "filas"): void {
    if (!Array.isArray(a)) return;
    for (const f of a) {
      if (!Array.isArray(f)) continue;
      if (largoMax !== undefined && f.length > largoMax) this.falla(`${donde}[${f.length}]`);
      for (const c of cols) if (c < f.length) f[c] = this.i(f[c]);
      for (const c of listas) if (c < f.length) this.lista(f[c]);
    }
  }

  /** Lista plana de pares [clave, valor, clave, valor…] con la clave casilla. */
  paresPlanos(a: unknown): void {
    this.pasos(a, 0, 2);
  }

  /** Lista plana de a `paso`: la casilla va en la posición `desde` de cada grupo. */
  pasos(a: unknown, desde: number, paso: number): void {
    if (!Array.isArray(a)) return;
    for (let k = desde; k < a.length; k += paso) a[k] = this.i(a[k]);
  }

  /** Objeto cuyas claves son casillas (en texto): uno nuevo con las claves renumeradas, en el mismo orden. */
  clavesCasilla(o: unknown): unknown {
    if (!o || typeof o !== "object" || Array.isArray(o)) return o;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) out[String(this.i(Number(k)))] = v;
    return out;
  }

  /** Un arreglo (tipado o no) de una cosa por casilla del mapa: se reacomoda al tamaño nuevo, con `vacio` en lo nuevo. */
  capa<T extends ArrayLike<number>>(a: T, vacio = 0): T {
    if (a.length !== this.size) return a;
    const { w, h, d, W, H } = this.r;
    const C = (a as unknown as { constructor: new (n: number) => T }).constructor;
    const out = Array.isArray(a) ? (new Array(this.nuevo).fill(vacio) as unknown as T) : new C(this.nuevo);
    const o = out as unknown as number[];
    if (!Array.isArray(a) && vacio !== 0) (out as unknown as { fill(v: number): void }).fill(vacio);
    for (let z = 0; z < d; z++)
      for (let y = 0; y < h; y++) {
        const s = (z * h + y) * w, t = (z * H + y) * W;
        for (let x = 0; x < w; x++) o[t + x] = a[s + x];
      }
    return out;
  }

  /** Un arreglo de una cosa por bloque de 16 × 16 × 1: se reacomoda, con `vacio` en los bloques nuevos. */
  capaBloques<T extends ArrayLike<number>>(a: T, vacio = 0): T {
    const bw = Math.ceil(this.r.w / B), bh = Math.ceil(this.r.h / B);
    if (a.length !== bw * bh * this.r.d) return a;
    const BW = Math.ceil(this.r.W / B), BH = Math.ceil(this.r.H / B);
    const n = BW * BH * this.r.d;
    const C = (a as unknown as { constructor: new (n: number) => T }).constructor;
    const out = Array.isArray(a) ? (new Array(n).fill(vacio) as unknown as T) : new C(n);
    if (!Array.isArray(a) && vacio !== 0) (out as unknown as { fill(v: number): void }).fill(vacio);
    const o = out as unknown as number[];
    for (let z = 0; z < this.r.d; z++)
      for (let by = 0; by < bh; by++)
        for (let bx = 0; bx < bw; bx++) o[(z * BH + by) * BW + bx] = a[(z * bh + by) * bw + bx];
    return out;
  }

  /** Arreglo tipado de casillas (en el lugar). */
  tipado(a: unknown): void {
    if (!ArrayBuffer.isView(a)) return;
    const t = a as unknown as number[];
    for (let k = 0; k < t.length; k++) t[k] = this.i(t[k]) as number;
  }
}

/** Lee un bloque JSON. */
export function leerJson(buf: ArrayBuffer): unknown {
  return JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
}
export function bytesJson(o: unknown): ArrayBuffer {
  const u8 = new TextEncoder().encode(JSON.stringify(o));
  return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
}
