/**
 * Ruido de valor en enteros (sin flotantes ni Math.sin): misma salida en cualquier teléfono.
 * Devuelve 0..255.
 */

/** Hash entero de (semilla, x, y, capa) → 0..2^32−1. */
export function hash3(seed: number, x: number, y: number, layer: number): number {
  let h = (seed ^ Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(layer, 0x85ebca77)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

/** Curva suave entera: t en 0..256 → 0..256 (3t² − 2t³). */
function smooth(t: number): number {
  return (t * t * (768 - 2 * t)) >> 16;
}

/** Ruido de valor de una octava con retícula de lado `s` (entero ≥ 1). */
export function valueNoise(seed: number, layer: number, x: number, y: number, s: number): number {
  const gx = Math.floor(x / s);
  const gy = Math.floor(y / s);
  const tx = smooth(Math.floor(((x - gx * s) * 256) / s));
  const ty = smooth(Math.floor(((y - gy * s) * 256) / s));
  const a = hash3(seed, gx, gy, layer) & 255;
  const b = hash3(seed, gx + 1, gy, layer) & 255;
  const c = hash3(seed, gx, gy + 1, layer) & 255;
  const d = hash3(seed, gx + 1, gy + 1, layer) & 255;
  const top = a * (256 - tx) + b * tx;
  const bot = c * (256 - tx) + d * tx;
  return (top * (256 - ty) + bot * ty) >> 16;
}

/** Tres octavas (lados `s`, `s/2`, `s/4`) con pesos 4, 2, 1. 0..255. */
export function fbm(seed: number, layer: number, x: number, y: number, s: number): number {
  const s2 = Math.max(1, s >> 1);
  const s4 = Math.max(1, s >> 2);
  return Math.floor(
    (valueNoise(seed, layer, x, y, s) * 4 + valueNoise(seed, layer + 101, x, y, s2) * 2 + valueNoise(seed, layer + 202, x, y, s4)) / 7,
  );
}
