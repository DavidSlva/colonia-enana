/**
 * Fase 10, tramo 10d: lo que cada obra de fuerza mira del lugar, sin estado propio: de dónde sube agua una obra que la
 * sube, cuánto rinde un molino de aspas según lo que lo tapa, cuántas camas quedan cerca del martillo, si hay horno
 * que soplar y cómo se traza una L. Lo usan `index.ts` (la prueba antes de Poner, la pasada de cada hora) y las pruebas.
 */
import { Tile, type GameMap } from "../map";
import type { Sim } from "../sim";
import { Activity, Tier } from "../agents";
import { aguaOf, BasinKind } from "../systems/agua";
import { obrasOf } from "../systems/obras";
import { vistaOf, OBJ_HORNO } from "../systems/vista";
import { climateOf } from "../systems/clima";
import { dateOf } from "../calendar";

/** Radio (casillas, en su nivel) al que moja una obra que sube agua o una casilla de acueducto con agua. */
export const MOJA_R = 3;
/** Radio del ruido del martillo: quien duerme a esta distancia duerme mal. */
export const MARTILLO_RUIDO = 6;
/** Dos ruedas en el mismo río a esta distancia (o menos) están en el mismo tramo: cada una da la mitad. */
export const TRAMO_DIST = 6;
/** La bomba trabaja sobre las filtraciones a esta distancia. */
export const BOMBA_R = 6;
/** El fuelle de rueda sopla un horno a esta distancia. */
export const FUELLE_R = 2;
/** Largo máximo de un trazo. */
export const TRAZO_MAX = 40;

const cheb = (m: GameMap, a: number, b: number) => (m.zOf(a) !== m.zOf(b) ? Infinity : Math.max(Math.abs(m.xOf(a) - m.xOf(b)), Math.abs(m.yOf(a) - m.yOf(b))));

/** Casillas a `r` (Chebyshev) de `i` en el nivel `dz` relativo (0 = el mismo, 1 = el de abajo, −1 = el de arriba). */
export function alrededor(m: GameMap, i: number, r: number, dz = 0): number[] {
  const z = m.zOf(i) + dz;
  if (z < 0 || z >= m.d) return [];
  const x = m.xOf(i), y = m.yOf(i);
  const out: number[] = [];
  for (let yy = Math.max(0, y - r); yy <= Math.min(m.h - 1, y + r); yy++) for (let xx = Math.max(0, x - r); xx <= Math.min(m.w - 1, x + r); xx++) out.push(m.idx(xx, yy, z));
  return out;
}

/** ¿Es agua viva (con cuenca y no seca, ni helada si es de la superficie en la estación helada)? Devuelve la cuenca o −1. */
export function aguaViva(sim: Sim, j: number): number {
  const aq = aguaOf(sim);
  if (!aq || sim.map.tiles[j] !== Tile.Water) return -1;
  const b = aq.basinAt(j);
  if (b < 0 || aq.dry[b]) return -1;
  if (aq.zOf[b] === 0 && climateOf(sim).cold[dateOf(sim.tick).season]) return -1;
  return b;
}

/**
 * De dónde sube agua una obra en `pos` (cigoñal, noria, tornillo): un pozo hecho pegado, agua viva un nivel más abajo
 * (debajo o en diagonal) o agua viva pegada en su nivel. La cuenca, o −1.
 */
export function aguaParaSubir(sim: Sim, pos: number): number {
  const m = sim.map;
  const ob = aguaOf(sim)?.obras;
  if (!ob) return -1;
  for (const p of ob.pozos) {
    if (cheb(m, p.pos, pos) > 1) continue;
    const b = ob.pozoBasin(p);
    if (b >= 0) return b;
  }
  for (const j of alrededor(m, pos, 1, 1)) {
    const b = aguaViva(sim, j);
    if (b >= 0) return b;
  }
  for (const j of vecinas4(m, pos)) {
    const b = aguaViva(sim, j);
    if (b >= 0) return b;
  }
  return -1;
}

export function vecinas4(m: GameMap, i: number): number[] {
  const x = m.xOf(i), y = m.yOf(i);
  const out: number[] = [];
  if (x > 0) out.push(i - 1);
  if (x < m.w - 1) out.push(i + 1);
  if (y > 0) out.push(i - m.w);
  if (y < m.h - 1) out.push(i + m.w);
  return out;
}

/** ¿La casilla de agua `pos` es de un río? Devuelve su cuenca o −1 (agua quieta: charca, bolsa, caverna o acuífero). */
export function cuencaDeRio(sim: Sim, pos: number): number {
  const aq = aguaOf(sim);
  if (!aq || sim.map.tiles[pos] !== Tile.Water) return -1;
  const b = aq.basinAt(pos);
  return b >= 0 && aq.kind[b] === BasinKind.Rio ? b : -1;
}

/** Cuánto rinde un molino de aspas en `pos` (100, 70 o 40) y su palabra (0 bien, 1 regular, 2 poco): lo que lo tapa alrededor. */
export function rindeAspas(m: GameMap, pos: number): { pct: number; palabra: number } {
  let tapa = 0;
  for (const j of alrededor(m, pos, 3)) {
    if (j === pos) continue;
    const t = m.tiles[j];
    if (t === Tile.Rock || t === Tile.Soil || t === Tile.Ore) tapa++;
  }
  if (tapa <= 6) return { pct: 100, palabra: 0 };
  if (tapa <= 16) return { pct: 70, palabra: 1 };
  return { pct: 40, palabra: 2 };
}

/** Las camas (de obras.ts) de los que viven, a `r` casillas de `pos` en su nivel. */
export function camasCerca(sim: Sim, pos: number, r = MARTILLO_RUIDO): number {
  const ob = obrasOf(sim);
  if (!ob) return 0;
  const ag = sim.agents;
  const vistas = new Set<number>();
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
    const c = ob.camaDe(a);
    if (c >= 0 && cheb(sim.map, c, pos) <= r) vistas.add(c);
  }
  return vistas.size;
}

/** ¿Hay un horno (el objeto de la 6g) a FUELLE_R casillas? */
export function hornoCerca(sim: Sim, pos: number): boolean {
  const v = vistaOf(sim);
  return !!v && v.objs.some((o) => o.t === OBJ_HORNO && cheb(sim.map, o.pos, pos) <= FUELLE_R);
}

/** Las casillas de un trazo en L de (x0, y0) a (x1, y1) en el nivel z: primero en x, después en y (como la acequia). */
export function trazoL(m: GameMap, x0: number, y0: number, x1: number, y1: number, z: number): number[] {
  const out: number[] = [];
  const sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0);
  for (let x = x0; ; x += sx) {
    out.push(m.idx(x, y0, z));
    if (x === x1) break;
  }
  for (let y = y0 + sy; sy !== 0; y += sy) {
    out.push(m.idx(x1, y, z));
    if (y === y1) break;
  }
  return out;
}

/** ¿Está en la vega que la crecida cubre este año (marcada o cubierta)? */
export function enVega(sim: Sim, pos: number): boolean {
  const cr = aguaOf(sim)?.obras.crecida;
  return !!cr && cr.state >= 1 && cr.tiles.includes(pos);
}

export { cheb as chebDe };
