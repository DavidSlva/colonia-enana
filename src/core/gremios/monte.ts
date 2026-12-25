/**
 * Fase 10, tramo 10g: G4 "Monte que rebrota" (ficha G4 de docs/diseno.md). El jugador traza con el dedo un rectángulo
 * de bosque en la superficie (lo trascendental: cimiento 13) y la colonia lo parte en MONTE_PARCELAS franjas de edades
 * distintas (tocón, rebrote, monte joven, listo). Cuando hace falta leña (el horno que no duerme con hambre) se corta
 * solo la parcela lista, de a una por estación; cada estación las demás crecen un paso y al llegar a monte joven los
 * árboles vuelven a sus casillas. Da menos leña que talar todo, pero para siempre. Sin monte, la tala es libre y se
 * come el bosque (horno-alto.ts). Costo: una pasada por estación y, al talar, solo las casillas de una parcela.
 */
import type { Gremios } from "./index";
import { Mark, Tile, TILE_INFO } from "../map";
import { Mat } from "../materials";
import { TICKS_PER_SEASON } from "../calendar";
import { MONTE_PARCELAS, MONTE_LISTO, MONTE_MAX, MONTE_MIN_ARBOLES, GREMIOS_TXT as T } from "../../content/gremios";

/** El monte de turnos: el rectángulo, las casillas que eran árbol al trazarlo, la edad de cada franja y la que se corta. */
export interface Monte {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  arboles: number[];
  edades: number[];
  cortando: number;
  /** Estación (número desde el comienzo) en que se empezó a cortar la última parcela. */
  ultima: number;
  /** Veces que se cortó una parcela (la crónica cuenta "por octava vez"). */
  cortes: number;
}

/** Franja (0..MONTE_PARCELAS-1) de una columna x del monte. */
export function parcelaDe(mo: Monte, x: number): number {
  const ancho = mo.x1 - mo.x0 + 1;
  return Math.min(MONTE_PARCELAS - 1, Math.floor(((x - mo.x0) * MONTE_PARCELAS) / Math.max(1, ancho)));
}

/** ¿La casilla i (de la superficie) es un árbol en pie? */
export function esArbol(g: Gremios, i: number): boolean {
  const m = g.sim.map;
  return m.mats[i] === Mat.Arbol && TILE_INFO[m.tiles[i]].solid;
}

/** Trazar el monte (orden del jugador). Devuelve la causa si no se puede. */
export function trazarMonte(g: Gremios, x0: number, y0: number, x1: number, y1: number): string | null {
  const m = g.sim.map;
  if (![x0, y0, x1, y1].every(Number.isInteger)) return T.ordenes.nada;
  const ax = Math.max(0, Math.min(x0, x1)), bx = Math.min(m.w - 1, Math.max(x0, x1));
  const ay = Math.max(0, Math.min(y0, y1)), by = Math.min(m.h - 1, Math.max(y0, y1));
  if ((bx - ax + 1) * (by - ay + 1) > MONTE_MAX) return T.monte.grande(MONTE_MAX);
  const arboles: number[] = [];
  for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) if (esArbol(g, m.idx(x, y, 0))) arboles.push(m.idx(x, y, 0));
  if (arboles.length < MONTE_MIN_ARBOLES) return T.monte.pocos;
  g.monte = { x0: ax, y0: ay, x1: bx, y1: by, arboles, edades: Array(MONTE_PARCELAS).fill(MONTE_LISTO), cortando: -1, ultima: -1, cortes: 0 };
  g.sim.say(T.monte.trazado((bx - ax + 1) * (by - ay + 1), arboles.length));
  g.version++;
  return null;
}

/** ¿La casilla i está dentro del monte? */
export function enMonte(g: Gremios, i: number): boolean {
  const mo = g.monte;
  if (!mo) return false;
  const m = g.sim.map;
  if (m.zOf(i) !== 0) return false;
  const x = m.xOf(i), y = m.yOf(i);
  return x >= mo.x0 && x <= mo.x1 && y >= mo.y0 && y <= mo.y1;
}

/**
 * Hace falta leña: marca hasta `n` árboles de la parcela que se corta (o empieza la lista, una por estación).
 * Devuelve cuántos marcó (−1 si no hay parcela lista: el horno espera).
 */
export function talarMonte(g: Gremios, n: number): number {
  const mo = g.monte!;
  const m = g.sim.map;
  const estacion = Math.floor(g.sim.tick / TICKS_PER_SEASON);
  if (mo.cortando < 0) {
    if (mo.ultima === estacion) return -1;
    const k = mo.edades.findIndex((e) => e >= MONTE_LISTO);
    if (k < 0) return -1;
    mo.cortando = k;
    mo.ultima = estacion;
    mo.cortes++;
    g.sim.say(T.monte.corta(k));
    g.version++;
  }
  const k = mo.cortando;
  let quedan = 0, marcados = 0, nuevos = 0;
  for (const i of mo.arboles) {
    if (parcelaDe(mo, m.xOf(i)) !== k || !esArbol(g, i)) continue;
    quedan++;
    if (m.marks[i] === Mark.Dig) marcados++;
  }
  if (quedan === 0) {
    // La parcela quedó en tocones: vuelve a empezar su edad.
    mo.edades[k] = 0;
    mo.cortando = -1;
    g.primeraVez("monte_rebrote", -1, mo.arboles[0] ?? -1, T.monte.cronica("Alguien"));
    g.version++;
    return 0;
  }
  for (const i of mo.arboles) {
    if (marcados + nuevos >= n) break;
    if (parcelaDe(mo, m.xOf(i)) !== k || !esArbol(g, i) || m.marks[i] !== Mark.None) continue;
    m.setMark(i, Mark.Dig);
    nuevos++;
  }
  return nuevos;
}

/** Una vez por estación: las parcelas que no se cortan crecen un paso; al llegar a monte joven, los árboles vuelven. */
export function monteEstacion(g: Gremios): void {
  const mo = g.monte;
  if (!mo) return;
  const m = g.sim.map;
  const ocupadas = g.ocupadas();
  for (let k = 0; k < MONTE_PARCELAS; k++) {
    if (k === mo.cortando || mo.edades[k] >= MONTE_LISTO) continue;
    mo.edades[k]++;
    if (mo.edades[k] !== 2) continue;
    let n = 0;
    for (const i of mo.arboles) {
      if (parcelaDe(mo, m.xOf(i)) !== k || m.tiles[i] !== Tile.Open || m.marks[i] !== Mark.None || ocupadas.has(i)) continue;
      m.setTile(i, Tile.Soil);
      m.setMat(i, Mat.Arbol);
      n++;
    }
    if (n > 0) g.sim.say(T.monte.rebrota(k));
  }
  g.version++;
}

/** Para la vista (EdadesFoto.monte): de a dos, casilla y edad de su parcela, solo las casillas que eran árbol. */
export function fotoMonte(g: Gremios): Int32Array | undefined {
  const mo = g.monte;
  if (!mo) return undefined;
  const m = g.sim.map;
  const out = new Int32Array(mo.arboles.length * 2);
  mo.arboles.forEach((i, n) => {
    out[n * 2] = i;
    out[n * 2 + 1] = mo.edades[parcelaDe(mo, m.xOf(i))];
  });
  return out;
}
