/**
 * LUGAR-01: dónde rinde entero un huerto. Casillas del nivel z con agua (Tile.Water) a `r` casillas o menos en el
 * mismo nivel: la regla de farms.ts `waterNear` (un cuadrado de lado 2r+1), para todo el nivel de una vez.
 * Dos pasadas (filas y columnas) con la distancia al agua más cercana: O(w·h) aunque haya mucha agua.
 * Fase 6b ("Agua viva"): `states` (estados del nivel, WaterState de systems/agua.ts) descarta el agua seca (3), como
 * `farmBasin` en el núcleo.
 */
import { Tile } from "../core/map";

/** WaterState.Dry de systems/agua.ts (agua seca: no riega). */
const DRY = 3;

export function waterMask(tiles: Uint8Array, w: number, h: number, z: number, r: number, states?: Uint8Array): Uint8Array {
  const base = z * w * h;
  const WATER: number = Tile.Water;
  const rows = new Uint8Array(w * h);
  const left = new Int32Array(Math.max(w, h));
  for (let y = 0; y < h; y++) {
    const row = base + y * w;
    let last = -1e9;
    for (let x = 0; x < w; x++) {
      if (tiles[row + x] === WATER && !(states && states[y * w + x] === DRY)) last = x;
      left[x] = x - last;
    }
    last = 1e9;
    for (let x = w - 1; x >= 0; x--) {
      if (tiles[row + x] === WATER && !(states && states[y * w + x] === DRY)) last = x;
      rows[y * w + x] = Math.min(left[x], last - x) <= r ? 1 : 0;
    }
  }
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let last = -1e9;
    for (let y = 0; y < h; y++) {
      if (rows[y * w + x]) last = y;
      left[y] = y - last;
    }
    last = 1e9;
    for (let y = h - 1; y >= 0; y--) {
      if (rows[y * w + x]) last = y;
      out[y * w + x] = Math.min(left[y], last - y) <= r ? 1 : 0;
    }
  }
  return out;
}
