/**
 * Azar determinista: xoshiro128** con estado serializable y flujos separados.
 * Nunca usar Math.random() en la simulación.
 *
 * Cada subsistema pide su propio flujo con un nombre estable (por ejemplo "terreno",
 * "eventos", "enano:42"), derivado de la semilla del mundo. Así, agregar un sistema
 * nuevo no cambia lo que generaban las semillas antiguas.
 */

/** Hash FNV-1a de 32 bits para convertir nombres de flujo en números. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** splitmix32: expande una semilla en palabras de estado bien mezcladas. */
function splitmix32(state: { v: number }): number {
  state.v = (state.v + 0x9e3779b9) >>> 0;
  let z = state.v;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
  return (z ^ (z >>> 16)) >>> 0;
}

const rotl = (x: number, k: number) => ((x << k) | (x >>> (32 - k))) >>> 0;

export class Rng {
  readonly s = new Uint32Array(4);

  constructor(seed: number, stream: number | string = 0) {
    const st = { v: (seed ^ Math.imul(typeof stream === "string" ? hashString(stream) : stream >>> 0, 0x9e3779b1)) >>> 0 };
    for (let i = 0; i < 4; i++) this.s[i] = splitmix32(st);
    if ((this.s[0] | this.s[1] | this.s[2] | this.s[3]) === 0) this.s[0] = 1;
  }

  /** Entero sin signo de 32 bits. */
  nextU32(): number {
    const s = this.s;
    const result = Math.imul(rotl(Math.imul(s[1], 5) >>> 0, 7), 9) >>> 0;
    const t = (s[1] << 9) >>> 0;
    s[2] ^= s[0];
    s[3] ^= s[1];
    s[1] ^= s[2];
    s[0] ^= s[3];
    s[2] ^= t;
    s[3] = rotl(s[3], 11);
    return result;
  }

  /** Número en [0, 1). */
  float(): number {
    return this.nextU32() / 4294967296;
  }

  /** Entero en [0, n). */
  int(n: number): number {
    return Math.floor(this.float() * n);
  }

  /** Estado para guardar la partida. */
  getState(): number[] {
    return Array.from(this.s);
  }
  setState(st: ArrayLike<number>): void {
    for (let i = 0; i < 4; i++) this.s[i] = st[i] >>> 0;
  }
}

/** Atajo compatible: función que devuelve números en [0, 1) para una semilla y un flujo. */
export function rng(seed: number, stream: number | string = 0): () => number {
  const r = new Rng(seed, stream);
  return () => r.float();
}
