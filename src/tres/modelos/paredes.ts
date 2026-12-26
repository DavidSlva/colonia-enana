/**
 * Muros de verdad, parte 4 ("Salas bajo tierra", 2026-12-26; propuesta "Muros y casas" aprobada por David, decisión en
 * docs/decisiones.md): las paredes de lo cavado dejan de ser un plano liso. Sin three ni DOM: corre en el worker del
 * mallado y se funde en la malla del terreno (cero llamadas de dibujo nuevas).
 *
 *  - ROCA VIVA (roca y mena bajo tierra, sin trabajar): cada cara en facetas. Las esquinas no se mueven y los puntos del
 *    borde solo corren a lo largo de su borde (por posición del mundo: la cara de al lado los pone en el mismo lugar), así
 *    que no se abren rendijas; el centro se hunde en la roca y se corre, y cada faceta lleva su propia normal y su tono.
 *    Alto: 2 × 2 cuadros (8 triángulos; antes 2). Bajo y mínimo: solo el centro (4 triángulos).
 *  - MURO LEVANTADO bajo tierra (`Mapa3.muro`, 1 + era en los seis bits de abajo): bloques claros en hiladas corridas,
 *    con juntas fijas en el mundo (una piedra cruza de casilla a casilla) y su tapa del color de su piedra (malla.ts), no
 *    pizarra: se distingue de la roca viva desde arriba. Alto: fondo de junta y bloques salidos; bajo: tres hiladas lisas.
 *  - PULIDA (bit TRES_PULIDA): paño liso aclarado, zócalo abajo y cornisa arriba que sale de la pared (en una esquina de
 *    afuera se alargan hasta cerrarla). GRABADA (TRES_GRABADA): un friso con signos de bronce sobre el paño, cada casilla
 *    con sus signos (por posición), sin copiar nada.
 *  - MARCO (pieza `marcoSala`, bit TRES_MARCO en la boca abierta de una sala de la colonia): dos postes y una viga de
 *    madera contra la roca de los lados.
 */
import type { Armador, CasillaMalla, Mapa3, PiezaMalla } from "./api";
import { Tile } from "../../core/map";
import { TRES_ERA, TRES_GRABADA, TRES_MARCO, TRES_PULIDA } from "../../core/protocol";
import { manchas } from "../aspecto";
import type { C3 } from "../colores";

/** El armador del mallador, que además arma triángulos sueltos (las facetas). */
export type ArmadorTri = Armador & {
  tri(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, c: readonly number[]): void;
};

/** Una cara vertical de casilla: origen (u = 0) en (sx, sz), dirección a lo largo (hx, hz), normal hacia afuera (nx, nz). */
export interface CaraPared {
  sx: number;
  sz: number;
  hx: number;
  hz: number;
  nx: number;
  nz: number;
  /** Piso de la casilla (Y) y nivel z (para el tono por hondura). */
  Y: number;
  z: number;
}

const cl = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
const CREMA: C3 = [236, 228, 212], CLARO: C3 = [236, 232, 226], BRONCE: C3 = [196, 138, 66];
const MADERA: C3 = [134, 92, 54], MADERA_OSC: C3 = [100, 68, 42];

/** Azar fijo por punto del mundo (como `ruido` de malla.ts, con coordenadas en octavos de casilla). */
function rnd(a: number, b: number, c: number, k: number): number {
  let h = Math.imul(Math.round(a * 8) * 73856093 ^ Math.round(b * 8) * 19349663 ^ Math.round(c * 8) * 83492791 ^ k * 2654435761, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) & 1023) / 1023;
}

/** Bits de la pared de la casilla i (roca o mena bajo tierra): muro levantado (1 + era), pulida, grabada. */
export function bitsPared(m: Mapa3, i: number): number {
  return m.muro ? m.muro[i] : 0;
}
export const esPulida = (b: number): boolean => (b & TRES_PULIDA) !== 0;
export const esLevantado = (b: number): boolean => (b & TRES_ERA) !== 0;
export const esGrabada = (b: number): boolean => (b & TRES_GRABADA) !== 0;

// --- Puntos de una cara: (u a lo largo, v hacia arriba, d hacia afuera) → mundo ---

const P = new Float64Array(3);
function punto(f: CaraPared, u: number, v: number, d: number): Float64Array {
  P[0] = f.sx + f.hx * u + f.nx * d; P[1] = f.Y + v; P[2] = f.sz + f.hz * u + f.nz * d;
  return P;
}
const cs = new Array<number>(12).fill(0);
const ct = new Array<number>(9).fill(0);
/** Triángulo con la normal hacia afuera de la cara (corrige el giro si hace falta). */
function tri(a: ArmadorTri, f: CaraPared, p: readonly number[], q: readonly number[], r: readonly number[], c: readonly number[]): void {
  const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
  const nx = uy * vz - uz * vy, nz = ux * vy - uy * vx;
  if (nx * f.nx + nz * f.nz >= 0) a.tri(p[0], p[1], p[2], q[0], q[1], q[2], r[0], r[1], r[2], c);
  else {
    ct[0] = c[0]; ct[1] = c[1]; ct[2] = c[2]; ct[3] = c[6]; ct[4] = c[7]; ct[5] = c[8]; ct[6] = c[3]; ct[7] = c[4]; ct[8] = c[5];
    a.tri(p[0], p[1], p[2], r[0], r[1], r[2], q[0], q[1], q[2], ct);
  }
}
/** Cuadrilátero plano de la cara entre u0..u1 y v0..v1 a la salida d, con un color abajo y otro arriba. */
function panio(a: Armador, f: CaraPared, u0: number, u1: number, v0: number, v1: number, d: number, abajo: C3, arriba: C3): void {
  for (let k = 0; k < 2; k++) { cs[k * 3] = abajo[0]; cs[k * 3 + 1] = abajo[1]; cs[k * 3 + 2] = abajo[2]; }
  for (let k = 2; k < 4; k++) { cs[k * 3] = arriba[0]; cs[k * 3 + 1] = arriba[1]; cs[k * 3 + 2] = arriba[2]; }
  // p, p + u (a lo largo), p + u + v (arriba), p + v: u × v debe apuntar afuera.
  const ux = f.hx * (u1 - u0), uz = f.hz * (u1 - u0), h = v1 - v0;
  const px = f.sx + f.hx * u0 + f.nx * d, pz = f.sz + f.hz * u0 + f.nz * d, py = f.Y + v0;
  // (u, 0, uz) × (0, h, 0) = (−uz·h, 0, ux·h): afuera si coincide con la normal; si no, se arma al revés.
  if (-uz * f.nx + ux * f.nz >= 0) a.quad(px, py, pz, ux, 0, uz, 0, h, 0, f.nx, 0, f.nz, cs);
  else {
    // Al revés (p, v, u): esquinas p, p + v, p + v + u, p + u → abajo, arriba, arriba, abajo.
    cs[3] = arriba[0]; cs[4] = arriba[1]; cs[5] = arriba[2];
    cs[9] = abajo[0]; cs[10] = abajo[1]; cs[11] = abajo[2];
    a.quad(px, py, pz, 0, h, 0, ux, 0, uz, f.nx, 0, f.nz, cs);
  }
}
/** Cuadrilátero horizontal (arriba o abajo) entre u0..u1 y la salida d0..d1, a la altura v. */
function plano(a: Armador, f: CaraPared, u0: number, u1: number, d0: number, d1: number, v: number, haciaArriba: boolean, c: C3): void {
  for (let k = 0; k < 4; k++) { cs[k * 3] = c[0]; cs[k * 3 + 1] = c[1]; cs[k * 3 + 2] = c[2]; }
  const ux = f.hx * (u1 - u0), uz = f.hz * (u1 - u0), dx = f.nx * (d1 - d0), dz = f.nz * (d1 - d0);
  const px = f.sx + f.hx * u0 + f.nx * d0, pz = f.sz + f.hz * u0 + f.nz * d0, py = f.Y + v;
  // (dx, 0, dz) × (ux, 0, uz) = (0, dz·ux − dx·uz, 0).
  const y = dz * ux - dx * uz;
  if ((y > 0) === haciaArriba) a.quad(px, py, pz, dx, 0, dz, ux, 0, uz, 0, haciaArriba ? 1 : -1, 0, cs);
  else a.quad(px, py, pz, ux, 0, uz, dx, 0, dz, 0, haciaArriba ? 1 : -1, 0, cs);
}

// --- Roca viva: facetas ---

const G = [new Array<number>(3), new Array<number>(3), new Array<number>(3), new Array<number>(3), new Array<number>(3), new Array<number>(3), new Array<number>(3), new Array<number>(3), new Array<number>(3)];
const GC = [new Array<number>(3), new Array<number>(3), new Array<number>(3), new Array<number>(3), new Array<number>(3), new Array<number>(3), new Array<number>(3), new Array<number>(3), new Array<number>(3)];
/** Tono de un punto de la pared como `lado` de malla.ts: abajo más oscuro, estratos por hondura, un pelo de azar. */
function tonoRoca(out: number[], c: C3, f: CaraPared, x: number, y: number, z: number): void {
  const v = y - f.Y, hondo = f.z + 1 - v;
  const base = 0.66 + 0.24 * v;
  const estrato = 0.9 + 0.1 * Math.sin(hondo * 2.3 + manchas(x, z, 5) * 7);
  const j = 1 + (rnd(x, y, z, 7) - 0.5) * 0.08;
  const k = base * estrato * j;
  out[0] = cl(c[0] * k); out[1] = cl(c[1] * k); out[2] = cl(c[2] * k);
}
const tc = new Array<number>(9).fill(0);
function facetaTri(a: ArmadorTri, f: CaraPared, p: number, q: number, r: number, tono: number): void {
  for (let k = 0; k < 3; k++) {
    const g = GC[[p, q, r][k]];
    tc[k * 3] = cl(g[0] * tono); tc[k * 3 + 1] = cl(g[1] * tono); tc[k * 3 + 2] = cl(g[2] * tono);
  }
  tri(a, f, G[p], G[q], G[r], tc);
}
/** Hundimiento máximo del centro de una cara (casillas). */
export const FACETA_HONDO = 0.12;
/**
 * La cara de roca viva en facetas. Alto: rejilla de 3 × 3 puntos (8 triángulos); bajo: las cuatro esquinas y el centro
 * (4). Las esquinas quedan fijas; los puntos de borde corren solo a lo largo de su borde; el centro se hunde.
 */
export function caraRoca(a: ArmadorTri, f: CaraPared, c: C3, alto: boolean): void {
  // Rejilla: índice j * 3 + i (i a lo largo, j hacia arriba).
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 3; i++) {
      if (!alto && (i === 1) !== (j === 1)) continue; // en bajo, sin los medios de los bordes
      let u = i / 2, v = j / 2, d = 0;
      const wx = f.sx + f.hx * u, wz = f.sz + f.hz * u, wy = f.Y + v;
      if (i === 1 && j === 1) {
        u += (rnd(wx, wy, wz, 61) - 0.5) * 0.3;
        v += (rnd(wx, wy, wz, 62) - 0.5) * 0.3;
        d = -(0.03 + rnd(wx, wy, wz, 63) * (FACETA_HONDO - 0.03));
      } else if (i === 1) u += (rnd(wx, wy, wz, 64) - 0.5) * 0.36; // borde de arriba o de abajo: corre a lo largo
      else if (j === 1) v += (rnd(wx, wy, wz, 65) - 0.5) * 0.36; // borde de un lado: corre hacia arriba o abajo
      const p = punto(f, u, v, d), g = G[j * 3 + i];
      g[0] = p[0]; g[1] = p[1]; g[2] = p[2];
      tonoRoca(GC[j * 3 + i], c, f, p[0], p[1], p[2]);
    }
  const T = (k: number) => 0.92 + rnd(f.sx + f.hx * 0.5, f.Y + k * 0.13, f.sz + f.hz * 0.5, 66 + k) * 0.16;
  if (!alto) {
    // Cuatro triángulos alrededor del centro (4): abajo, derecha, arriba, izquierda.
    facetaTri(a, f, 0, 2, 4, T(0)); facetaTri(a, f, 2, 8, 4, T(1)); facetaTri(a, f, 8, 6, 4, T(2)); facetaTri(a, f, 6, 0, 4, T(3));
    return;
  }
  // Ocho: cada cuadro de la rejilla en dos, con la diagonal que pasa por el centro (se lee como facetas de un golpe).
  facetaTri(a, f, 0, 1, 4, T(0)); facetaTri(a, f, 0, 4, 3, T(1));
  facetaTri(a, f, 1, 2, 4, T(2)); facetaTri(a, f, 2, 5, 4, T(3));
  facetaTri(a, f, 4, 5, 8, T(4)); facetaTri(a, f, 4, 8, 7, T(5));
  facetaTri(a, f, 3, 4, 6, T(6)); facetaTri(a, f, 4, 7, 6, T(7));
}

// --- Muro levantado bajo tierra: sillería clara ---

const mix = (a: C3, b: C3, t: number): C3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (c: C3, k: number): C3 => [cl(c[0] * k), cl(c[1] * k), cl(c[2] * k)];
/** El color claro de los bloques de un muro levantado (su piedra, aclarada hacia la crema). */
export const colorBloque = (piedra: C3): C3 => mix(mul(piedra, 1.08), CREMA, 0.3);
const FILAS = 3, LARGO = 0.5, JUNTA = 0.022, SALE = 0.018;
/**
 * La cara de un muro levantado bajo tierra. Alto: fondo de junta y bloques salidos en tres hiladas corridas (las juntas
 * van fijas en el mundo); bajo: tres hiladas lisas, cada una con su tono y el pie más oscuro.
 */
export function caraMuro(a: Armador, f: CaraPared, piedra: C3, alto: boolean): void {
  const base = colorBloque(piedra), H = 1 / FILAS;
  const w0 = f.hx ? f.sx : f.sz; // coordenada del mundo a lo largo de la cara en u = 0 (h siempre es +X o +Z)
  const otra = f.hx ? f.sz : f.sx;
  const ao = (v: number) => 0.76 + 0.24 * Math.min(1, v / 0.45);
  if (!alto) {
    for (let r = 0; r < FILAS; r++) {
      const t = 1 + (rnd(w0, r, otra, 71) - 0.5) * 0.12, v0 = r * H, v1 = v0 + H;
      panio(a, f, 0, 1, v0, v1, 0, mul(base, t * ao(v0) * 0.84), mul(base, t * ao(v1)));
    }
    return;
  }
  panio(a, f, 0, 1, 0, 1, 0, mul(base, 0.4), mul(base, 0.5));
  for (let r = 0; r < FILAS; r++) {
    const corr = r & 1 ? LARGO / 2 : 0, v0 = r * H + JUNTA / 2, v1 = (r + 1) * H - JUNTA / 2;
    for (let k = Math.floor((w0 - corr) / LARGO); k * LARGO + corr < w0 + 1; k++) {
      const a0 = k * LARGO + corr, a1 = a0 + LARGO;
      let u0 = a0 - w0 + JUNTA / 2, u1 = a1 - w0 - JUNTA / 2;
      // En las puntas de la cara, sin junta (sigue en la cara de al lado o en la esquina).
      if (a0 <= w0 + 1e-6) u0 = 0;
      if (a1 >= w0 + 1 - 1e-6) u1 = 1;
      if (u1 - u0 < 0.04) continue;
      const t = 1 + (rnd(a0, r, otra, 72) - 0.5) * 0.14;
      panio(a, f, u0, u1, v0, v1, SALE, mul(base, t * ao(v0)), mul(base, t * ao(v1) * 1.03));
    }
  }
}

// --- Pulida: zócalo, paño y cornisa; grabada: el friso ---

const ZOCALO = 0.15, ZOC_SALE = 0.07, CORNISA = 0.13, COR_SALE = 0.12, PANIO_SALE = 0.015;
/** El color del paño pulido (su piedra aclarada un cuarto). */
export const colorPulido = (piedra: C3): C3 => mul(mix(piedra, CLARO, 0.25), 1.02);
/**
 * La cara pulida. `extA`/`extB`: la punta u = 0 / u = 1 es una esquina de afuera (la cara de al lado también da a lo
 * abierto): zócalo y cornisa se alargan su salida para cerrarla. Alto: paño, zócalo (frente y tapa) y cornisa (abajo,
 * frente y tapa): 12 triángulos. Bajo: paño, frente del zócalo, frente y tapa de la cornisa: 8.
 */
export function caraPulida(a: Armador, f: CaraPared, piedra: C3, alto: boolean, extA: boolean, extB: boolean, grabada: boolean): void {
  const c = colorPulido(piedra), zc = mul(piedra, 0.8), cc = mul(c, 1.08);
  panio(a, f, 0, 1, ZOCALO, 1 - CORNISA, PANIO_SALE, mul(c, 0.86), c);
  const za = extA ? -ZOC_SALE : 0, zb = extB ? 1 + ZOC_SALE : 1, ca = extA ? -COR_SALE : 0, cb = extB ? 1 + COR_SALE : 1;
  panio(a, f, za, zb, 0, ZOCALO, ZOC_SALE, mul(zc, 0.8), zc);
  if (alto) plano(a, f, za, zb, 0, ZOC_SALE, ZOCALO, true, mul(zc, 1.08));
  if (alto) plano(a, f, ca, cb, 0, COR_SALE, 1 - CORNISA, false, mul(cc, 0.6));
  panio(a, f, ca, cb, 1 - CORNISA, 1, COR_SALE, mul(cc, 0.9), cc);
  plano(a, f, ca, cb, 0, COR_SALE, 1, true, mul(cc, 0.96));
  if (grabada) friso(a, f, piedra, alto);
}
const FRISO_Y = 0.42, FRISO_H = 0.24, FRISO_SALE = 0.025;
/**
 * El friso grabado: dos filetes (alto) o una franja (bajo) y tres signos de bronce por casilla, cada uno con su forma
 * (un trazo largo y uno corto, por posición del mundo). Alto 16 triángulos, bajo 8.
 */
function friso(a: Armador, f: CaraPared, piedra: C3, alto: boolean): void {
  const osc = mul(piedra, 0.55), br = BRONCE, brO = mul(BRONCE, 0.8);
  if (alto) {
    panio(a, f, 0.03, 0.97, FRISO_Y - 0.03, FRISO_Y - 0.01, FRISO_SALE, osc, osc);
    panio(a, f, 0.03, 0.97, FRISO_Y + FRISO_H + 0.01, FRISO_Y + FRISO_H + 0.03, FRISO_SALE, osc, osc);
  } else panio(a, f, 0.03, 0.97, FRISO_Y - 0.03, FRISO_Y + FRISO_H + 0.03, FRISO_SALE * 0.6, mul(osc, 1.25), mul(osc, 1.25));
  const wx = f.sx + f.hx * 0.5, wz = f.sz + f.hz * 0.5;
  for (let k = 0; k < 3; k++) {
    const u = 0.2 + k * 0.3, r = rnd(wx, f.Y + k, wz, 81 + k);
    // El trazo largo: vertical o inclinado según el signo.
    panio(a, f, u - 0.018, u + 0.018, FRISO_Y + 0.02, FRISO_Y + FRISO_H - 0.02, FRISO_SALE + 0.004, brO, br);
    if (!alto) continue;
    // El corto: arriba, al medio o abajo, a un lado o al otro.
    const vy = FRISO_Y + 0.04 + Math.floor(r * 3) * 0.075, lado = rnd(wx, f.Y + k, wz, 91 + k) < 0.5 ? -1 : 1;
    const u0 = lado < 0 ? u - 0.085 : u + 0.018, u1 = lado < 0 ? u - 0.018 : u + 0.085;
    panio(a, f, u0, u1, vy, vy + 0.035, FRISO_SALE + 0.004, brO, br);
  }
}

// --- Marco de la boca de una sala ---

/** ¿La casilla abierta i es la boca de una sala de la colonia? */
export function esBoca(m: Mapa3, i: number): boolean {
  return !!m.muro && (m.muro[i] & TRES_MARCO) !== 0 && m.tiles[i] === Tile.Open;
}
const macizaEn = (m: Mapa3, x: number, y: number, z: number): boolean => {
  if (x < 0 || y < 0 || x >= m.w || y >= m.h) return false;
  const t = m.tiles[(z * m.h + y) * m.w + x];
  return t === Tile.Rock || t === Tile.Ore || t === Tile.Soil;
};
/** La cara de abajo de la viga (mira hacia abajo): (dx, 0, 0) × (0, 0, dz) apunta a −Y. */
function abajoDe(a: Armador, x0: number, y: number, z0: number, dx: number, dz: number, c: C3): void {
  for (let k = 0; k < 4; k++) { cs[k * 3] = c[0]; cs[k * 3 + 1] = c[1]; cs[k * 3 + 2] = c[2]; }
  a.quad(x0, y, z0, dx, 0, 0, 0, 0, dz, 0, -1, 0, cs);
}
const POSTE = 0.14, ALTO_POSTE = 0.86, VIGA = 0.14, ANCHO_VIGA = 0.2;
/**
 * La pieza: dos postes contra la roca de los lados y la viga encima, de madera. Se SUMA al suelo (devuelve false: el
 * mallador o la losa ponen el piso). Bajo: postes con sus tres caras a la vista y viga con tapa y frentes (18
 * triángulos); alto, además la cara de abajo de la viga (20).
 */
export const marcoSala: PiezaMalla = {
  clave: "marco",
  tiles: [Tile.Open],
  mallar(c: CasillaMalla, a: Armador) {
    if (!esBoca(c.m, c.i)) return false;
    const m = c.m, x = c.x, y = c.y, z = c.z, Y = c.piso;
    const enX = macizaEn(m, x - 1, y, z) && macizaEn(m, x + 1, y, z); // roca al oeste y al este: se pasa a lo largo de Z
    const enZ = !enX && macizaEn(m, x, y - 1, z) && macizaEn(m, x, y + 1, z);
    if (!enX && !enZ) return false;
    const t = 0.92 + c.ruido(70) * 0.16;
    const poste = mul(MADERA_OSC, t), viga = mul(MADERA, t);
    const h0 = (1 - POSTE) / 2, Yv = Y + ALTO_POSTE;
    if (enX) {
      // Postes en x y x + 1 − POSTE; caras: −Z, +Z y la de adentro.
      a.caja(x, Y, y + h0, x + POSTE, Yv, y + h0 + POSTE, poste, 8 | 16 | 4, 0.75);
      a.caja(x + 1 - POSTE, Y, y + h0, x + 1, Yv, y + h0 + POSTE, poste, 8 | 16 | 2, 0.75);
      const v0 = y + 0.5 - ANCHO_VIGA / 2;
      a.caja(x, Yv, v0, x + 1, Yv + VIGA, v0 + ANCHO_VIGA, viga, 1 | 8 | 16, 0.8);
      if (c.detalle === "alto") abajoDe(a, x, Yv, v0, 1, ANCHO_VIGA, mul(viga, 0.55));
    } else {
      a.caja(x + h0, Y, y, x + h0 + POSTE, Yv, y + POSTE, poste, 2 | 4 | 16, 0.75);
      a.caja(x + h0, Y, y + 1 - POSTE, x + h0 + POSTE, Yv, y + 1, poste, 2 | 4 | 8, 0.75);
      const v0 = x + 0.5 - ANCHO_VIGA / 2;
      a.caja(v0, Yv, y, v0 + ANCHO_VIGA, Yv + VIGA, y + 1, viga, 1 | 2 | 4, 0.8);
      if (c.detalle === "alto") abajoDe(a, v0, Yv, y, ANCHO_VIGA, 1, mul(viga, 0.55));
    }
    return false;
  },
};
