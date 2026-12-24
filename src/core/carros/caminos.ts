/**
 * Fase 10, tramo 10b: los caminos de carro (puro, sin estado propio). El trazo en L como la acequia, el barrio de
 * 16 × 16 de una casilla (atascos y cuadrilla N1) y el camino que un carro puede pisar (BFS acotado, sin escaleras salvo
 * las rampas). Lo usa src/core/carros/index.ts.
 */
import { Tile, TILE_INFO, type GameMap } from "../map";

/** Tipo de casilla de camino (también en `EdadesFoto.caminos`). */
export const enum CaminoTipo {
  Allanado = 1,
  Tablones = 2,
  Rampa = 3,
  Via = 4,
  Monton = 8,
  Fantasma = 9,
}

/** Casillas de un trazo en L (primero a lo ancho, después a lo alto), como la acequia. */
export function trazoL(m: GameMap, x0: number, y0: number, x1: number, y1: number, z: number): number[] {
  if (!m.inBounds(x0, y0, z) || !m.inBounds(x1, y1, z)) return [];
  const out: number[] = [];
  const sx = x1 >= x0 ? 1 : -1, sy = y1 >= y0 ? 1 : -1;
  for (let x = x0; x !== x1 + sx; x += sx) out.push(m.idx(x, y0, z));
  for (let y = y0 + sy; y !== y1 + sy; y += sy) out.push(m.idx(x1, y, z));
  return out;
}

/** Barrio de 16 × 16 de una casilla (un número por nivel y bloque). */
export function barrioDe(m: GameMap, i: number): number {
  const z = m.zOf(i), y = m.yOf(i), x = m.xOf(i);
  return z * 65536 + (y >> 4) * 256 + (x >> 4);
}

/** Distancia de cantera: Chebyshev en el plano más 8 por nivel de diferencia. */
export function distCantera(m: GameMap, a: number, b: number): number {
  return Math.max(Math.abs(m.xOf(a) - m.xOf(b)), Math.abs(m.yOf(a) - m.yOf(b))) + 8 * Math.abs(m.zOf(a) - m.zOf(b));
}

/** ¿Hay agua al lado (mismo nivel)? Ahí el camino es de tablones. */
export function junto(m: GameMap, i: number, t: Tile): boolean {
  const x = m.xOf(i), y = m.yOf(i), z = m.zOf(i);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (m.inBounds(x + dx, y + dy, z) && m.tiles[m.idx(x + dx, y + dy, z)] === t) return true;
  return false;
}

/** Nodos que mira como mucho la búsqueda de un camino de carro (costo acotado). */
export const BUSCA_MAX = 12000;

/**
 * Camino que un vehículo puede pisar de `from` a `to` (sin `from`, con `to`), o null. Pisa lo caminable que no es
 * escalera; una rampa (`rampa(i)`) sí, y entre dos rampas una encima de otra sube o baja. BFS en orden fijo (O, E, N, S,
 * arriba, abajo): mismo mapa, mismo camino.
 */
export function caminoDeCarro(m: GameMap, from: number, to: number, rampa: (i: number) => boolean): number[] | null {
  if (from === to) return [];
  const pisa = (i: number) => !TILE_INFO[m.tiles[i]].solid && (m.tiles[i] !== Tile.Stair || rampa(i));
  if (!pisa(to)) return null;
  const W = m.w, P = m.w * m.h;
  const prev = new Map<number, number>([[from, -1]]);
  const q: number[] = [from];
  for (let h = 0; h < q.length && prev.size < BUSCA_MAX; h++) {
    const i = q[h];
    const x = i % W, y = Math.floor((i % P) / W), z = Math.floor(i / P);
    const vec: number[] = [];
    if (x > 0) vec.push(i - 1);
    if (x < W - 1) vec.push(i + 1);
    if (y > 0) vec.push(i - W);
    if (y < m.h - 1) vec.push(i + W);
    if (rampa(i)) {
      if (z > 0 && rampa(i - P)) vec.push(i - P);
      if (z < m.d - 1 && rampa(i + P)) vec.push(i + P);
    }
    for (const j of vec) {
      if (prev.has(j) || !pisa(j)) continue;
      prev.set(j, i);
      if (j === to) {
        const out: number[] = [];
        for (let k = j; k !== from; k = prev.get(k)!) out.push(k);
        return out.reverse();
      }
      q.push(j);
    }
  }
  return null;
}
