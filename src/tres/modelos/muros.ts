/**
 * Muros de verdad, parte 1 (2026-12-26; propuesta "Muros y casas" aprobada por David, decisión en docs/decisiones.md):
 * lo que la colonia levanta arriba (nivel 0) deja de dibujarse como peñascos sueltos. Cada casilla de muro levantado
 * (`Mapa3.muro`, que llega de `Construir.muros` por `TresFoto.muros`) se une con sus vecinas en un muro continuo de
 * piedra seca: la casa (anillo de 5 × 5), la muralla con el paso de madera (dos postes, viga y cuernos), la torre de
 * 2 × 2 con su plataforma techada y el monumento como piedra parada. Sin three ni DOM: corre en el worker del mallado y
 * se funde en la malla del terreno (no suma llamadas de dibujo).
 *
 * QUÉ ES CADA COSA. El núcleo no dice qué obra levantó cada muro (las obras terminadas no se recuerdan): se lee de la
 * forma, mirando hasta MURO_MIRA casillas. Un muro sin vecinos es un monumento; un bloque de 2 × 2 suelto, una torre;
 * un anillo de 5 × 5 (12 o más de sus 16 casillas, sin muro adentro), una casa; lo demás, muro o muralla. Una punta de
 * muro con otra punta en la misma línea a 2–4 casillas es un paso de la muralla (los postes los pone la de menor
 * coordenada). Por eso el worker del mallado ensucia MURO_MIRA casillas de borde cuando cambia un bloque del nivel 0.
 *
 * POR ERA (partes 2 y 5). Las medidas van por estilo (`ESTILOS`, índice = valor de `Mapa3.muro` − 1). Hoy todos los
 * muros llegan con el estilo 0 (Piedra Viva) y solo ese tiene dibujo; la parte 5 guarda la era de cada muro y agrega
 * aquí Asentamiento, Bronce, Hierro y Gremios (`estiloDe` cae al 0 mientras tanto). El techo y la puerta de la casa
 * son de la parte 2 (un modelo aparte, el techo que se abre).
 *
 * COSTO. Detalle alto (PC): tres hiladas de piedras con junta y relieve, y lajas de canto encima (~50 triángulos por
 * casilla recta). Bajo y mínimo (celular): dos hiladas sin junta ni relieve y la tapa lisa (~18, menos que el peñasco
 * de antes); las caras de adentro de la casa, lisas en los dos. Juntas fijas en el mundo: una piedra cruza de casilla a
 * casilla y no se nota la cuadrícula.
 */
import type { Armador, CasillaMalla, Mapa3, PiezaMalla } from "./api";
import { Tile } from "../../core/map";
import { colorDe, type C3 } from "../colores";
import { cajaG } from "./piezas";

/** Casillas que mira un muro para saber qué es (la casa entera, el paso más ancho). */
export const MURO_MIRA = 5;

/** Medidas de un estilo de muro (una era). */
export interface EstiloMuro {
  nombre: string;
  /** Grosor del muro (casillas). */
  grosor: number;
  altoCasa: number;
  altoMuralla: number;
  /** Hiladas en alto y en bajo; largo de cada piedra en alto y en bajo. */
  filas: number;
  filasBajo: number;
  piedra: number;
  piedraBajo: number;
  /** Hueco de la junta, relieve de la piedra, esquinas torcidas, corrimiento de las juntas y variación de tono. */
  junta: number;
  salida: number;
  torcida: number;
  jit: number;
  vari: number;
  /** Tono de la junta (lo de atrás de las piedras) respecto de la piedra. */
  oscJunta: number;
  /** Torre: alto e hiladas. */
  altoTorre: number;
  filasTorre: number;
}

/** Los estilos por era (índice = `Mapa3.muro` − 1). Solo la Piedra Viva tiene dibujo (parte 1); el resto, parte 5. */
export const ESTILOS: readonly EstiloMuro[] = [
  {
    nombre: "Piedra Viva: piedra seca",
    grosor: 0.66, altoCasa: 1.4, altoMuralla: 1.3,
    filas: 3, filasBajo: 2, piedra: 0.5, piedraBajo: 1,
    junta: 0.035, salida: 0.04, torcida: 0.035, jit: 0.6, vari: 0.34, oscJunta: 0.42,
    altoTorre: 2.3, filasTorre: 6,
  },
];
export function estiloDe(v: number): EstiloMuro {
  return ESTILOS[v - 1] ?? ESTILOS[0];
}

/** Qué es un muro de arriba, leído de su forma. */
export const enum TipoMuro { Muro = 0, Casa = 1, Torre = 2, Monumento = 3 }

const MADERA: C3 = [134, 92, 54], MADERA_OSC: C3 = [92, 62, 38], PAJA: C3 = [206, 168, 88], HUESO: C3 = [222, 214, 190], RENDIJA: C3 = [34, 28, 26];
const cl = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Azar fijo por punto del mundo (las juntas no dependen de la casilla). */
function rnd(a: number, b: number, c: number, k: number): number {
  let h = Math.imul(Math.round(a * 8) * 73856093 ^ Math.round(b * 8) * 19349663 ^ Math.round(c * 8) * 83492791 ^ k * 2654435761, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) & 1023) / 1023;
}

/** ¿Hay un muro levantado en (x, y) del nivel 0? */
export function esMuro(m: Mapa3, x: number, y: number): boolean {
  if (!m.muro || x < 0 || y < 0 || x >= m.w || y >= m.h) return false;
  const i = y * m.w + x;
  return m.muro[i] !== 0 && m.tiles[i] === Tile.Rock;
}

/** Lo que devuelve `clasificar` (reusado: sin crear objetos por casilla). */
export const forma = { tipo: TipoMuro.Muro as TipoMuro, ox: 0, oy: 0 };

/** Qué es el muro de (x, y): monumento, torre (con su esquina ox, oy), casa (con su esquina) o muro. */
export function clasificar(m: Mapa3, x: number, y: number): typeof forma {
  forma.tipo = TipoMuro.Muro; forma.ox = x; forma.oy = y;
  let vec = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && esMuro(m, x + dx, y + dy)) vec++;
  if (!vec) { forma.tipo = TipoMuro.Monumento; return forma; }
  // Torre: un 2 × 2 entero sin otro muro alrededor.
  for (let sy = y - 1; sy <= y; sy++)
    for (let sx = x - 1; sx <= x; sx++) {
      if (!esMuro(m, sx, sy) || !esMuro(m, sx + 1, sy) || !esMuro(m, sx, sy + 1) || !esMuro(m, sx + 1, sy + 1)) continue;
      let suelta = true;
      for (let yy = sy - 1; yy <= sy + 2 && suelta; yy++)
        for (let xx = sx - 1; xx <= sx + 2; xx++) {
          const borde = xx === sx - 1 || xx === sx + 2 || yy === sy - 1 || yy === sy + 2;
          if (borde && esMuro(m, xx, yy)) { suelta = false; break; }
        }
      if (suelta) { forma.tipo = TipoMuro.Torre; forma.ox = sx; forma.oy = sy; return forma; }
    }
  // Casa: un anillo de 5 × 5 con 12 o más muros y nada adentro.
  for (let y0 = y - 4; y0 <= y; y0++)
    for (let x0 = x - 4; x0 <= x; x0++) {
      if (x !== x0 && x !== x0 + 4 && y !== y0 && y !== y0 + 4) continue;
      let adentro = false;
      for (let yy = y0 + 1; yy <= y0 + 3 && !adentro; yy++) for (let xx = x0 + 1; xx <= x0 + 3; xx++) if (esMuro(m, xx, yy)) { adentro = true; break; }
      if (adentro) continue;
      let n = 0;
      for (let k = 0; k <= 4; k++) {
        if (esMuro(m, x0 + k, y0)) n++;
        if (esMuro(m, x0 + k, y0 + 4)) n++;
        if (k > 0 && k < 4) { if (esMuro(m, x0, y0 + k)) n++; if (esMuro(m, x0 + 4, y0 + k)) n++; }
      }
      if (n >= 12) { forma.tipo = TipoMuro.Casa; forma.ox = x0; forma.oy = y0; return forma; }
    }
  return forma;
}

// ------------------------------------------------------------------------------------------------ cuadriláteros

const cs = new Array<number>(12).fill(0);
const p0 = [0, 0, 0], p1 = [0, 0, 0], p2 = [0, 0, 0], p3 = [0, 0, 0];

/** Cuadrilátero p0 → p3 orientado hacia la normal (n), con los colores de `cs`. Sin quad4, como paralelogramo. */
function q4(a: Armador, A: number[], B: number[], C: number[], D: number[], nx: number, ny: number, nz: number): void {
  const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2];
  const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
  if (cx * nx + cy * ny + cz * nz >= 0) {
    if (a.quad4) a.quad4(A, B, C, D, nx, ny, nz, cs);
    else a.quad(A[0], A[1], A[2], ux, uy, uz, vx, vy, vz, nx, ny, nz, cs);
  } else {
    // Al revés: A, D, C, B (los colores, en el mismo orden de puntos).
    const t0 = cs[3], t1 = cs[4], t2 = cs[5];
    cs[3] = cs[9]; cs[4] = cs[10]; cs[5] = cs[11]; cs[9] = t0; cs[10] = t1; cs[11] = t2;
    if (a.quad4) a.quad4(A, D, C, B, nx, ny, nz, cs);
    else a.quad(A[0], A[1], A[2], vx, vy, vz, ux, uy, uz, nx, ny, nz, cs);
  }
}

/** Color c × f en la esquina k de `cs`. */
function pinta(k: number, c: C3, f: number): void {
  cs[k * 3] = cl(c[0] * f); cs[k * 3 + 1] = cl(c[1] * f); cs[k * 3 + 2] = cl(c[2] * f);
}

/** Punto de un paño vertical: `ax` 0 corre a lo largo de X (cara en Z = f), 1 a lo largo de Z (cara en X = f). */
function pt(o: number[], ax: number, u: number, y: number, f: number, sg: number, dep: number): void {
  if (ax === 0) { o[0] = u; o[1] = y; o[2] = f + sg * dep; } else { o[0] = f + sg * dep; o[1] = y; o[2] = u; }
}

/** Pie oscurecido: del 74 % en el suelo al 100 % a 0,45 de alto. */
const pie = (y: number, Y: number) => 0.74 + 0.26 * Math.min(1, Math.max(0, (y - Y) / 0.45));

/** Paño liso (la cara de adentro de una casa). */
function liso(a: Armador, ax: number, u0: number, u1: number, f: number, sg: number, y0: number, y1: number, c: C3): void {
  pt(p0, ax, u0, y0, f, sg, 0); pt(p1, ax, u1, y0, f, sg, 0); pt(p2, ax, u1, y1, f, sg, 0); pt(p3, ax, u0, y1, f, sg, 0);
  pinta(0, c, 0.8); pinta(1, c, 0.8); pinta(2, c, 1); pinta(3, c, 1);
  q4(a, p0, p1, p2, p3, ax === 0 ? 0 : sg, 0, ax === 0 ? sg : 0);
}

/**
 * Hiladas de piedra seca sobre un paño vertical de u0 a u1 (en el mundo), alto y0–y1. En alto: la junta oscura atrás
 * y cada piedra salida y algo torcida; en bajo, piedras pegadas y planas (sin junta). Las juntas usan coordenadas del
 * mundo; las filas impares van corridas media piedra.
 */
function hiladas(a: Armador, ax: number, u0: number, u1: number, f: number, sg: number, y0: number, y1: number, filas: number, base: C3, e: EstiloMuro, bajo: boolean): void {
  const nx = ax === 0 ? 0 : sg, nz = ax === 0 ? sg : 0;
  const w = bajo ? e.piedraBajo : e.piedra, hueco = bajo ? 0 : e.junta, sal = bajo ? 0 : e.salida, torc = bajo ? 0 : e.torcida;
  if (!bajo) {
    pt(p0, ax, u0, y0, f, sg, 0); pt(p1, ax, u1, y0, f, sg, 0); pt(p2, ax, u1, y1, f, sg, 0); pt(p3, ax, u0, y1, f, sg, 0);
    const j = e.oscJunta;
    pinta(0, base, j * 0.8); pinta(1, base, j * 0.8); pinta(2, base, j); pinta(3, base, j);
    q4(a, p0, p1, p2, p3, nx, 0, nz);
  }
  const H = (y1 - y0) / filas;
  const fk = f * 3.1;
  for (let r = 0; r < filas; r++) {
    const ya = y0 + r * H, yb = ya + H, sh = r & 1 ? 0.5 : 0;
    const J = (k: number) => (k + sh + (rnd(k, r, fk, 5) - 0.5) * e.jit) * w;
    for (let k = Math.floor(u0 / w) - 2; k <= Math.ceil(u1 / w) + 1; k++) {
      let a0 = J(k), a1 = J(k + 1);
      if (a1 <= u0 + 1e-3 || a0 >= u1 - 1e-3) continue;
      let g0 = hueco / 2, g1 = hueco / 2;
      if (a0 < u0) { a0 = u0; g0 = 0; }
      if (a1 > u1) { a1 = u1; g1 = 0; }
      // En alto, la astilla se salta (atrás está la junta); en bajo no hay junta: se pone igual (si no, queda un hueco).
      if (a1 - a0 - g0 - g1 < (bajo ? 1e-4 : 0.03)) continue;
      const t = 1 + (rnd(k, r, f * 2.3, 9) - 0.5) * e.vari, tibia = rnd(k, r, f, 11) < 0.5;
      const c: C3 = tibia ? [base[0] * t * 1.04, base[1] * t, base[2] * t * 0.94] : [base[0] * t * 0.96, base[1] * t * 0.99, base[2] * t * 1.04];
      const jj = (q: number) => (torc ? (rnd(k, r, q + f, 21) - 0.5) * torc * (q % 2 ? 2 : 1) : 0);
      const s = sal * (0.7 + rnd(k, r, f, 14) * 0.7);
      const yA = ya + hueco / 2, yB = yb - hueco / 2;
      const ya0 = yA + Math.max(0, jj(1)) * 0.7, ya1 = yA + Math.max(0, jj(3)) * 0.7;
      const yb1 = yB - Math.max(0, jj(5)) * 0.7, yb0 = yB - Math.max(0, jj(7)) * 0.7;
      pt(p0, ax, a0 + g0, ya0, f, sg, s + jj(2)); pt(p1, ax, a1 - g1, ya1, f, sg, s + jj(4));
      pt(p2, ax, a1 - g1, yb1, f, sg, s + jj(6)); pt(p3, ax, a0 + g0, yb0, f, sg, s + jj(8));
      pinta(0, c, pie(ya0, y0)); pinta(1, c, pie(ya1, y0)); pinta(2, c, pie(yb1, y0)); pinta(3, c, pie(yb0, y0));
      q4(a, p0, p1, p2, p3, nx, 0, nz);
    }
  }
}

/** Tapa del muro sobre el rectángulo x0–x1 × z0–z1: lajas de canto disparejas (alto) o una tapa lisa (bajo). */
function tapa(a: Armador, x0: number, z0: number, x1: number, z1: number, y: number, base: C3, bajo: boolean): void {
  if (bajo) {
    p0[0] = x0; p0[1] = y; p0[2] = z0; p1[0] = x1; p1[1] = y; p1[2] = z0; p2[0] = x1; p2[1] = y; p2[2] = z1; p3[0] = x0; p3[1] = y; p3[2] = z1;
    for (let k = 0; k < 4; k++) pinta(k, base, 1.04);
    q4(a, p0, p1, p2, p3, 0, 1, 0);
    return;
  }
  const lx = x1 - x0, lz = z1 - z0, L = lx >= lz;
  const n = Math.max(1, Math.round((L ? lx : lz) / 0.75));
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) / n;
    const px = L ? x0 + lx * u : (x0 + x1) / 2, pz = L ? (z0 + z1) / 2 : z0 + lz * u;
    const r = rnd(px, pz, 1, 31), f = 0.95 + r * 0.25;
    cajaG(a, px, y - 0.02, pz, (L ? lx / n : lx) * 0.98 + 0.02, 0.09 + r * 0.1, (L ? lz : lz / n) * 0.98 + 0.02, (rnd(px, pz, 2, 32) - 0.5) * 0.22,
      [cl(base[0] * f), cl(base[1] * f), cl(base[2] * f)], 0.8, 0.9);
  }
}

/** Palo de sección cuadrada (lado 2r) de P a Q: cuatro lados y las dos puntas. */
function viga(a: Armador, P: readonly number[], Q: readonly number[], r: number, c: C3): void {
  const dx = Q[0] - P[0], dy = Q[1] - P[1], dz = Q[2] - P[2], L = Math.hypot(dx, dy, dz) || 1;
  const fx = dx / L, fy = dy / L, fz = dz / L;
  const ax = Math.abs(fy) > 0.9 ? 1 : 0, ay = ax ? 0 : 1;
  let ux = fy * 0 - fz * ay, uy = fz * ax - fx * 0, uz = fx * ay - fy * ax;
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux /= ul; uy /= ul; uz /= ul;
  const wx = uy * fz - uz * fy, wy = uz * fx - ux * fz, wz = ux * fy - uy * fx;
  const R = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const e = (o: number[], B: readonly number[], s: number, t: number) => { o[0] = B[0] + (ux * s + wx * t) * r; o[1] = B[1] + (uy * s + wy * t) * r; o[2] = B[2] + (uz * s + wz * t) * r; };
  for (let k = 0; k < 4; k++) {
    const j = (k + 1) % 4, s = R[k][0] + R[j][0], t = R[k][1] + R[j][1];
    e(p0, P, R[k][0], R[k][1]); e(p1, P, R[j][0], R[j][1]); e(p2, Q, R[j][0], R[j][1]); e(p3, Q, R[k][0], R[k][1]);
    for (let q = 0; q < 4; q++) pinta(q, c, k === 0 ? 0.85 : 1);
    q4(a, p0, p1, p2, p3, ux * s + wx * t, uy * s + wy * t, uz * s + wz * t);
  }
  for (const [B, sg] of [[P, -1], [Q, 1]] as const) {
    e(p0, B, -1, -1); e(p1, B, 1, -1); e(p2, B, 1, 1); e(p3, B, -1, 1);
    for (let q = 0; q < 4; q++) pinta(q, c, 0.9);
    q4(a, p0, p1, p2, p3, fx * sg, fy * sg, fz * sg);
  }
}

/** Triángulo (con tri del armador o, si no hay, un cuadrilátero de punta repetida). */
function tri(a: Armador, A: readonly number[], B: readonly number[], C: readonly number[], c: C3, fA: number, fB: number, fC: number): void {
  if (a.tri) {
    const t = [cl(c[0] * fA), cl(c[1] * fA), cl(c[2] * fA), cl(c[0] * fB), cl(c[1] * fB), cl(c[2] * fB), cl(c[0] * fC), cl(c[1] * fC), cl(c[2] * fC)];
    a.tri(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2], t);
    return;
  }
  const nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]);
  const ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
  const nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
  pinta(0, c, fA); pinta(1, c, fB); pinta(2, c, fC); pinta(3, c, fC);
  q4(a, A as number[], B as number[], C as number[], C as number[], nx, ny, nz);
}

// ------------------------------------------------------------------------------------------------ las obras

/** Un muro de una casilla, unido a sus vecinos (el muro delgado centrado del anexo: paños, rincones y tapas). */
function muroCasilla(c: CasillaMalla, a: Armador, e: EstiloMuro, base: C3, casa: boolean, ccx: number, ccz: number): void {
  const m = c.m, x = c.x, y = c.y, Y = c.piso, bajo = c.detalle !== "alto";
  const ve = esMuro(m, x + 1, y), vo = esMuro(m, x - 1, y), vs = esMuro(m, x, y + 1), vn = esMuro(m, x, y - 1);
  const g = e.grosor, mm = g / 2, h = casa ? e.altoCasa : e.altoMuralla, filas = bajo ? e.filasBajo : e.filas;
  const cx = x + 0.5, cz = y + 0.5;
  const E = ve ? x + 1 : cx + mm, O = vo ? x : cx - mm, S = vs ? y + 1 : cz + mm, N = vn ? y : cz - mm;
  const pano = (ax: number, u0: number, u1: number, f: number, sg: number) => {
    // En la casa, lo que mira adentro es liso (2 triángulos por paño).
    if (casa && ((ax === 0 ? ccz : ccx) - f) * sg > 0) liso(a, ax, u0, u1, f, sg, Y, Y + h, [base[0] * 0.86, base[1] * 0.86, base[2] * 0.86]);
    else hiladas(a, ax, u0, u1, f, sg, Y, Y + h, filas, base, e, bajo);
  };
  if (!vs) pano(0, O, E, cz + mm, 1);
  if (!vn) pano(0, O, E, cz - mm, -1);
  if (!ve) pano(1, N, S, cx + mm, 1);
  if (!vo) pano(1, N, S, cx - mm, -1);
  // Rincones de adentro de cada esquina, T o cruce.
  for (const ex of [1, -1]) {
    if (!(ex > 0 ? ve : vo)) continue;
    for (const ez of [1, -1]) {
      if (!(ez > 0 ? vs : vn)) continue;
      pano(0, ex > 0 ? cx + mm : x, ex > 0 ? x + 1 : cx - mm, cz + ez * mm, ez);
      pano(1, ez > 0 ? cz + mm : y, ez > 0 ? y + 1 : cz - mm, cx + ex * mm, ex);
    }
  }
  const yT = Y + h;
  tapa(a, O, cz - mm, E, cz + mm, yT, base, bajo);
  if (vs) tapa(a, cx - mm, cz + mm, cx + mm, y + 1, yT, base, bajo);
  if (vn) tapa(a, cx - mm, y, cx + mm, cz - mm, yT, base, bajo);
}

/**
 * El paso de la muralla: si esta casilla es la punta de un muro y la otra punta está en la misma línea a 2–4
 * casillas, dos postes de madera de 1,9, la viga y, en alto, una calavera de buey con sus cuernos. Lo pone la punta
 * de menor coordenada.
 */
function paso(c: CasillaMalla, a: Armador): void {
  const m = c.m, x = c.x, y = c.y, Y = c.piso, alto = c.detalle === "alto";
  for (const ax of [0, 1]) {
    const dx = ax === 0 ? 1 : 0, dy = ax === 0 ? 0 : 1;
    if (esMuro(m, x + dx, y + dy) || !esMuro(m, x - dx, y - dy)) continue;
    let n = 0;
    for (let k = 2; k <= MURO_MIRA - 1; k++) {
      if (esMuro(m, x + dx * (k - 1), y + dy * (k - 1))) break;
      if (esMuro(m, x + dx * k, y + dy * k)) { if (esMuro(m, x + dx * (k + 1), y + dy * (k + 1))) n = k - 1; break; }
    }
    if (!n) continue;
    const H = 1.9;
    // Coordenadas a lo largo del paso (u) y de través (w).
    const u0 = (ax === 0 ? x : y) + 1, w = (ax === 0 ? y : x) + 0.5;
    const P = (u: number, yy: number, ww: number, o: number[]) => { if (ax === 0) { o[0] = u; o[1] = yy; o[2] = ww; } else { o[0] = ww; o[1] = yy; o[2] = u; } return o; };
    const caja = (u: number, yy: number, ww: number, lu: number, hh: number, lw: number, col: C3, ar = 1) =>
      cajaG(a, ax === 0 ? u : ww, Y + yy, ax === 0 ? ww : u, ax === 0 ? lu : lw, hh, ax === 0 ? lw : lu, 0, col, 0.85, ar);
    for (const pu of [u0 - 0.18, u0 + n + 0.18]) caja(pu, 0, w, 0.3, H, 0.3, MADERA_OSC);
    const mid = u0 + n / 2;
    caja(mid, H - 0.1, w, n + 1.1, 0.2, 0.28, MADERA);
    if (alto) {
      caja(mid, H + 0.1, w, 0.3, 0.34, 0.1, HUESO, 0.7);
      for (const s of [-1, 1]) viga(a, P(mid + s * 0.12, Y + H + 0.38, w, [0, 0, 0]), P(mid + s * 0.55, Y + H + 0.72, w, [0, 0, 0]), 0.045, HUESO);
    }
  }
}

/** La torre de 2 × 2 de piedra seca: cuerpo de 1,8 de lado, rendijas, plataforma de palos, cuatro postes y techo de paja. */
function torre(c: CasillaMalla, a: Armador, e: EstiloMuro, base: C3): void {
  const x = c.x, y = c.y, Y = c.piso, bajo = c.detalle !== "alto";
  const h = e.altoTorre, X0 = x + 0.1, X1 = x + 1.9, Z0 = y + 0.1, Z1 = y + 1.9, cx = x + 1, cz = y + 1;
  const filas = bajo ? Math.ceil(e.filasTorre / 3) : e.filasTorre;
  const caras: [number, number, number, number, number][] = [[0, X0, X1, Z1, 1], [0, X0, X1, Z0, -1], [1, Z0, Z1, X1, 1], [1, Z0, Z1, X0, -1]];
  for (const [ax, u0, u1, f, sg] of caras) {
    hiladas(a, ax, u0, u1, f, sg, Y, Y + h, filas, base, e, bajo);
    if (!bajo) {
      // La rendija del vigía.
      const u = (u0 + u1) / 2;
      pt(p0, ax, u - 0.08, Y + 1.3, f, sg, 0.07); pt(p1, ax, u + 0.08, Y + 1.3, f, sg, 0.07); pt(p2, ax, u + 0.08, Y + 1.7, f, sg, 0.07); pt(p3, ax, u - 0.08, Y + 1.7, f, sg, 0.07);
      for (let k = 0; k < 4; k++) pinta(k, RENDIJA, 1);
      q4(a, p0, p1, p2, p3, ax === 0 ? 0 : sg, 0, ax === 0 ? sg : 0);
    }
  }
  const yP = Y + h;
  // Arriba: la tapa del cuerpo y la plataforma de palos (en bajo, una sola tabla).
  tapa(a, X0, Z0, X1, Z1, yP, [base[0] * 0.7, base[1] * 0.7, base[2] * 0.7], true);
  if (bajo) cajaG(a, cx, yP, cz, 2.2, 0.09, 2.3, 0, MADERA, 0.8);
  else for (let k = 0; k < 6; k++) {
    const f = 0.9 + rnd(k, x, y, 3) * 0.3;
    cajaG(a, X0 - 0.05 + k * 0.38, yP, cz, 0.3, 0.09, 2.3, 0, [cl(MADERA[0] * f), cl(MADERA[1] * f), cl(MADERA[2] * f)], 0.8);
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) cajaG(a, cx + sx * 0.98, yP + 0.05, cz + sz * 0.98, 0.1, 1.15, 0.1, 0, MADERA_OSC, 0.85);
  if (!bajo) {
    // La baranda: cuatro palos de esquina a esquina.
    cajaG(a, cx, yP + 0.5, cz - 0.98, 2, 0.07, 0.07, 0, MADERA_OSC, 0.85);
    cajaG(a, cx, yP + 0.5, cz + 0.98, 2, 0.07, 0.07, 0, MADERA_OSC, 0.85);
    cajaG(a, cx - 0.98, yP + 0.5, cz, 0.07, 0.07, 2, 0, MADERA_OSC, 0.85);
    cajaG(a, cx + 0.98, yP + 0.5, cz, 0.07, 0.07, 2, 0, MADERA_OSC, 0.85);
  }
  // El techo de paja a cuatro aguas (casi una pirámide), con su canto y la cara de abajo.
  const yT = yP + 1.2, vu = 0.28, alto = 0.62, gr = bajo ? 0 : 0.13;
  const b0 = [X0 - vu, yT, Z0 - vu], b1 = [X1 + vu, yT, Z0 - vu], b2 = [X1 + vu, yT, Z1 + vu], b3 = [X0 - vu, yT, Z1 + vu];
  const cima = [cx, yT + gr + alto, cz];
  const B = [b0, b1, b2, b3];
  for (let k = 0; k < 4; k++) {
    const A0 = B[k], A1 = B[(k + 1) % 4];
    const sube = (P: number[]) => [P[0], P[1] + gr, P[2]];
    tri(a, sube(A1), sube(A0), cima, PAJA, 0.86, 0.86, 1.08);
    if (gr) {
      p0[0] = A0[0]; p0[1] = A0[1]; p0[2] = A0[2]; p1[0] = A1[0]; p1[1] = A1[1]; p1[2] = A1[2];
      p2[0] = A1[0]; p2[1] = A1[1] + gr; p2[2] = A1[2]; p3[0] = A0[0]; p3[1] = A0[1] + gr; p3[2] = A0[2];
      for (let q = 0; q < 4; q++) pinta(q, PAJA, 0.66);
      const mx = (A0[0] + A1[0]) / 2 - cx, mz = (A0[2] + A1[2]) / 2 - cz;
      q4(a, p0, p1, p2, p3, mx, 0, mz);
    }
  }
  p0[0] = b0[0]; p0[1] = yT; p0[2] = b0[2]; p1[0] = b1[0]; p1[1] = yT; p1[2] = b1[2]; p2[0] = b2[0]; p2[1] = yT; p2[2] = b2[2]; p3[0] = b3[0]; p3[1] = yT; p3[2] = b3[2];
  for (let q = 0; q < 4; q++) pinta(q, PAJA, 0.5);
  q4(a, p0, p1, p2, p3, 0, -1, 0);
}

/** El monumento de la Piedra Viva: una piedra parada sobre su base. */
function monumento(c: CasillaMalla, a: Armador, base: C3): void {
  const X = c.x + 0.5, Z = c.y + 0.5, Y = c.piso;
  const t = (f: number): C3 => [cl(base[0] * f), cl(base[1] * f), cl(base[2] * f)];
  cajaG(a, X, Y, Z, 0.98, 0.14, 0.9, 0, t(0.86), 0.8);
  cajaG(a, X, Y + 0.14, Z, 0.62, 1.1, 0.42, 0.12, t(0.98), 0.78, 0.9);
  cajaG(a, X + 0.01, Y + 1.24, Z, 0.56, 0.75, 0.38, 0.12, t(1.05), 0.9, 0.6);
}

/** La pieza: toda roca de arriba que sea muro levantado (la natural sigue siendo peñasco, en piezas.ts). */
export const muroLevantado: PiezaMalla = {
  clave: "muro",
  tiles: [Tile.Rock],
  mallar(c, a) {
    if (c.z !== 0 || !c.m.muro || !c.m.muro[c.i]) return false;
    const e = estiloDe(c.m.muro[c.i]);
    const base = colorDe(Tile.Rock, c.mat);
    const f = clasificar(c.m, c.x, c.y);
    if (f.tipo === TipoMuro.Monumento) monumento(c, a, base);
    // La torre entera la pone su esquina (las otras tres casillas no ponen nada).
    else if (f.tipo === TipoMuro.Torre) { if (f.ox === c.x && f.oy === c.y) torre(c, a, e, base); }
    else if (f.tipo === TipoMuro.Casa) muroCasilla(c, a, e, base, true, f.ox + 2.5, f.oy + 2.5);
    else { muroCasilla(c, a, e, base, false, 0, 0); paso(c, a); }
    return true;
  },
};
