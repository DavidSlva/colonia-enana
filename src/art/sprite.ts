/**
 * Búfer de píxeles sin DOM (RGBA empaquetado en Uint32Array, el mismo formato que ImageData) y azar determinista.
 * Los generadores de casillas, enanos e íconos escriben aquí; atlas.ts lo vuelca a un lienzo.
 */
import { type RGB, pack, unpack } from "./color";

export class Sprite {
  readonly px: Uint32Array;
  constructor(readonly w: number, readonly h: number) {
    this.px = new Uint32Array(w * h);
  }
  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  set(x: number, y: number, c: RGB, a = 255): void {
    if (!this.inside(x, y)) return;
    this.px[y * this.w + x] = pack(c, a);
  }
  setRaw(x: number, y: number, p: number): void {
    if (this.inside(x, y)) this.px[y * this.w + x] = p;
  }
  get(x: number, y: number): number {
    return this.inside(x, y) ? this.px[y * this.w + x] : 0;
  }
  alpha(x: number, y: number): number {
    return this.get(x, y) >>> 24;
  }
  fill(c: RGB, a = 255): void {
    this.px.fill(pack(c, a));
  }
  rect(x: number, y: number, w: number, h: number, c: RGB, a = 255): void {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c, a);
  }
  /** Mezcla un color encima con opacidad `t` (0..1) sobre un píxel opaco o transparente. */
  blend(x: number, y: number, c: RGB, t: number): void {
    if (!this.inside(x, y)) return;
    const [r, g, b, a] = unpack(this.get(x, y));
    if (a === 0) {
      this.set(x, y, c, Math.round(255 * t));
      return;
    }
    this.set(x, y, [r + (c[0] - r) * t, g + (c[1] - g) * t, b + (c[2] - b) * t], a);
  }
  /** Copia otro sprite encima (respeta transparencia binaria). */
  draw(src: Sprite, dx: number, dy: number): void {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const p = src.px[y * src.w + x];
        if (p >>> 24) this.setRaw(x + dx, y + dy, p);
      }
  }
  /** Contorno de 1 píxel alrededor de lo opaco (4 vecinos): da silueta legible sobre cualquier fondo. */
  outline(c: RGB): void {
    const add: number[] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.alpha(x, y)) continue;
        if (this.alpha(x - 1, y) > 128 || this.alpha(x + 1, y) > 128 || this.alpha(x, y - 1) > 128 || this.alpha(x, y + 1) > 128)
          add.push(y * this.w + x);
      }
    const p = pack(c);
    for (const i of add) this.px[i] = p;
  }
  /** Gira 90° en sentido horario (cuadrado). */
  rotateCW(): Sprite {
    const out = new Sprite(this.h, this.w);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) out.px[x * out.w + (this.h - 1 - y)] = this.px[y * this.w + x];
    return out;
  }
  flipX(): Sprite {
    const out = new Sprite(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) out.px[y * this.w + (this.w - 1 - x)] = this.px[y * this.w + x];
    return out;
  }
  /** Aplica una transformación de color a cada píxel opaco. */
  map(f: (c: RGB) => RGB): void {
    for (let i = 0; i < this.px.length; i++) {
      const [r, g, b, a] = unpack(this.px[i]);
      if (a) this.px[i] = pack(f([r, g, b]), a);
    }
  }
}

/** Hash entero de 2 a 4 enteros (estable entre plataformas). */
export function hash4(a: number, b: number, c = 0, d = 0): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177) ^ Math.imul(d | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return (h ^ (h >>> 15)) >>> 0;
}

/** Generador pequeño (mulberry32) para decidir rasgos a partir de una semilla. Nunca Math.random. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ruido de valor 2D suave en [0,1), periodo libre. */
export function valueNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const r = (a: number, b: number) => hash4(a, b, seed) / 4294967296;
  const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
  const top = r(xi, yi) + (r(xi + 1, yi) - r(xi, yi)) * sx;
  const bot = r(xi, yi + 1) + (r(xi + 1, yi + 1) - r(xi, yi + 1)) * sx;
  return top + (bot - top) * sy;
}
