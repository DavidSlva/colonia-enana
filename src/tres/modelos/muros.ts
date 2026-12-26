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
import { TRES_ERA } from "../../core/protocol";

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
  /** Asentamiento (parte 2): la piedra llega solo hasta este alto (el zócalo, una hilada) y arriba va barro liso. */
  zocalo?: number;
  /** Color del barro (con un 12 % del color de la piedra). */
  barro?: C3;
  /** Tapa de madera (Asentamiento) en vez de lajas de piedra. */
  tapaMadera?: boolean;
  // ---- Muros de verdad, parte 5 (Bronce, Hierro y Gremios)
  /** Índice del estilo (el de `ESTILOS`). */
  n: number;
  /** Bronce: tres fajas de piedra con dos vigas de madera entremedio. */
  vigas?: boolean;
  /** Coronación de sillares (una tapa de 0,10 que sobresale) en vez de lajas. */
  coronacion?: boolean;
  /** Muralla con almenas (una casilla sí y otra no) y portón de piedra en el paso. */
  almenas?: boolean;
  /** La muralla, la torre y el monumento de este estilo se dibujan como los de este otro (Gremios → Hierro). */
  obrasDe?: number;
  /** La puerta: hoja, herrajes, jambas de piedra y runas en el dintel. */
  hoja?: C3;
  herraje?: C3;
  jambaPiedra?: boolean;
  runas?: boolean;
  /** Ventanas: dos más al frente (a cada lado de la puerta), postigos (alto) y vidrio. */
  ventanasFrente?: boolean;
  postigo?: C3;
  vidrio?: C3;
  /** Hastial de piedra (sobre los muros de las puntas, bajo el techo): su alto. */
  hastial?: number;
}

/** Los estilos por era (índice = `Mapa3.muro` − 1): Piedra Viva y Asentamiento (partes 1 y 2), Bronce, Hierro y Gremios (parte 5). */
export const ESTILOS: readonly EstiloMuro[] = [
  {
    nombre: "Piedra Viva: piedra seca", n: 0,
    grosor: 0.66, altoCasa: 1.4, altoMuralla: 1.3,
    filas: 3, filasBajo: 2, piedra: 0.5, piedraBajo: 1,
    junta: 0.035, salida: 0.04, torcida: 0.035, jit: 0.6, vari: 0.34, oscJunta: 0.42,
    altoTorre: 2.3, filasTorre: 6,
  },
  {
    nombre: "Asentamiento: pie de piedra y barro", n: 1, hoja: [150, 104, 62],
    grosor: 0.56, altoCasa: 1.5, altoMuralla: 1.6,
    filas: 1, filasBajo: 1, piedra: 0.44, piedraBajo: 1,
    junta: 0.035, salida: 0.05, torcida: 0.03, jit: 0.5, vari: 0.3, oscJunta: 0.45,
    altoTorre: 2.3, filasTorre: 6,
    zocalo: 0.36, barro: [216, 180, 136], tapaMadera: true,
  },
  {
    // Parte 5: piedra con vigas de madera entremedio, techo de tablas y runas de bronce en el dintel.
    nombre: "Bronce y Runas: piedra y vigas", n: 2,
    grosor: 0.6, altoCasa: 1.55, altoMuralla: 1.6,
    filas: 1, filasBajo: 1, piedra: 0.85, piedraBajo: 1,
    junta: 0.028, salida: 0.03, torcida: 0.014, jit: 0.3, vari: 0.22, oscJunta: 0.5,
    altoTorre: 2.3, filasTorre: 6,
    vigas: true, coronacion: true, hoja: [128, 84, 50], herraje: [196, 138, 66], runas: true, postigo: [150, 86, 54], hastial: 1.22,
  },
  {
    // Parte 5: sillería pareja, techo de pizarra con chimenea, herrajes de hierro; muralla con almenas y portón.
    nombre: "Hierro y Reinos: sillería", n: 3,
    grosor: 0.62, altoCasa: 1.6, altoMuralla: 1.8,
    filas: 3, filasBajo: 2, piedra: 0.5, piedraBajo: 1,
    junta: 0.018, salida: 0.02, torcida: 0, jit: 0, vari: 0.13, oscJunta: 0.62,
    altoTorre: 3, filasTorre: 7,
    coronacion: true, almenas: true, hoja: [112, 72, 44], herraje: [74, 78, 88], jambaPiedra: true, ventanasFrente: true, postigo: [96, 72, 60], hastial: 1.58,
  },
  {
    // Parte 5: planta baja de piedra pareja; el segundo piso de madera y cal, los vidrios y la teja van en el techo.
    nombre: "Gremios: piedra pareja y entramado", n: 4,
    grosor: 0.56, altoCasa: 1.45, altoMuralla: 1.8,
    filas: 3, filasBajo: 2, piedra: 0.5, piedraBajo: 1,
    junta: 0.02, salida: 0.02, torcida: 0.004, jit: 0.15, vari: 0.15, oscJunta: 0.6,
    altoTorre: 3, filasTorre: 7,
    coronacion: true, obrasDe: 3, hoja: [72, 104, 92], herraje: [74, 78, 88], ventanasFrente: true, postigo: [72, 104, 92], vidrio: [150, 190, 205],
  },
];
/**
 * El estilo de un muro por su valor en `Mapa3.muro` (1 + la era con que se dibuja). Las eras sin dibujo propio toman
 * el más cercano de antes (de la Pólvora en adelante, como los Gremios).
 */
export function estiloDe(v: number): EstiloMuro {
  return ESTILOS[Math.max(0, Math.min(ESTILOS.length - 1, v - 1))];
}
/** Índice del estilo (para los techos, que van por estilo). */
export const indiceEstilo = (v: number): number => Math.max(0, Math.min(ESTILOS.length - 1, v - 1));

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
  return (m.muro[i] & TRES_ERA) !== 0 && m.tiles[i] === Tile.Rock;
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

/** Paño liso (la cara de adentro de una casa, el barro): abajo al `fb` del color. */
function liso(a: Armador, ax: number, u0: number, u1: number, f: number, sg: number, y0: number, y1: number, c: C3, fb = 0.8): void {
  pt(p0, ax, u0, y0, f, sg, 0); pt(p1, ax, u1, y0, f, sg, 0); pt(p2, ax, u1, y1, f, sg, 0); pt(p3, ax, u0, y1, f, sg, 0);
  pinta(0, c, fb); pinta(1, c, fb); pinta(2, c, 1); pinta(3, c, 1);
  q4(a, p0, p1, p2, p3, ax === 0 ? 0 : sg, 0, ax === 0 ? sg : 0);
}

/**
 * Hiladas de piedra seca sobre un paño vertical de u0 a u1 (en el mundo), alto y0–y1. En alto: la junta oscura atrás
 * y cada piedra salida y algo torcida; en bajo, piedras pegadas y planas (sin junta). Las juntas usan coordenadas del
 * mundo; las filas impares van corridas media piedra.
 */
function hiladas(a: Armador, ax: number, u0: number, u1: number, f: number, sg: number, y0: number, y1: number, filas: number, base: C3, e: EstiloMuro, bajo: boolean, conJunta = true, suelo = y0): void {
  const nx = ax === 0 ? 0 : sg, nz = ax === 0 ? sg : 0;
  const w = bajo ? e.piedraBajo : e.piedra, hueco = bajo ? 0 : e.junta, sal = bajo ? 0 : e.salida, torc = bajo ? 0 : e.torcida;
  if (!bajo && conJunta) {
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
      pinta(0, c, pie(ya0, suelo)); pinta(1, c, pie(ya1, suelo)); pinta(2, c, pie(yb1, suelo)); pinta(3, c, pie(yb0, suelo));
      q4(a, p0, p1, p2, p3, nx, 0, nz);
    }
  }
}

/** Una hilada de piedras sin la junta de atrás (las fajas del Bronce: la junta va una sola para todo el paño). */
function hiladasSinJunta(a: Armador, ax: number, u0: number, u1: number, f: number, sg: number, y0: number, y1: number, suelo: number, base: C3, e: EstiloMuro): void {
  hiladas(a, ax, u0, u1, f, sg, y0, y1, 1, base, e, false, false, suelo);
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

/**
 * Lados de la puerta de una casa, desde su esquina (ox, oy): 0 norte, 1 sur, 2 oeste, 3 este (el medio de cada lado).
 */
export const PUERTAS: readonly (readonly [number, number])[] = [[2, 0], [2, 4], [0, 2], [4, 2]];

/**
 * La puerta de la casa de esquina (ox, oy): el lado (índice de PUERTAS) si la casa está entera (15 muros, el hueco en
 * el medio de un lado y nada adentro), o -1 (a medio levantar, o no es casa). Solo una casa entera lleva puerta y techo.
 */
export function puertaDe(m: Mapa3, ox: number, oy: number): number {
  let falta = -1;
  for (let k = 0; k <= 4; k++)
    for (const [x, y] of [[ox + k, oy], [ox + k, oy + 4], [ox, oy + k], [ox + 4, oy + k]]) {
      if (esMuro(m, x, y)) continue;
      const p = PUERTAS.findIndex(([px, py]) => ox + px === x && oy + py === y);
      if (p < 0 || (falta >= 0 && falta !== p)) return -1;
      falta = p;
    }
  if (falta < 0) return -1;
  for (let yy = oy + 1; yy <= oy + 3; yy++) for (let xx = ox + 1; xx <= ox + 3; xx++) if (esMuro(m, xx, yy)) return -1;
  return falta;
}

/** Medio ancho del vano de la puerta hasta el medio de cada jamba: el muro de al lado llega hasta ahí. */
const JAMBA = 0.47;
const CUERO: C3 = [132, 90, 58], HOJA: C3 = [150, 104, 62], VENTANA: C3 = [44, 36, 32], BRONCE: C3 = [196, 138, 66], HOJA_HIERRO: C3 = [112, 72, 44], BANDERA: C3 = [190, 58, 52];

/**
 * Un marco local sobre un muro recto (puerta, ventana): `ax` 0 si el muro corre a lo largo de X; `so` el lado de
 * afuera (±1); (lx, lz) el centro de la casilla. u corre a lo largo del muro, d hacia afuera desde su eje.
 * Caras locales: 1 arriba, 2 hacia −u, 4 hacia +u, 8 hacia adentro, 16 hacia afuera.
 */
const ml = { ax: 0, so: 1, lx: 0, lz: 0, Y: 0 };
function carasLocal(k: number): number {
  const { ax, so } = ml;
  let r = k & 1;
  const uN = ax === 0 ? 2 : 8, uP = ax === 0 ? 4 : 16, dO = ax === 0 ? (so > 0 ? 16 : 8) : (so > 0 ? 4 : 2), dI = ax === 0 ? (so > 0 ? 8 : 16) : (so > 0 ? 2 : 4);
  if (k & 2) r |= uN;
  if (k & 4) r |= uP;
  if (k & 8) r |= dI;
  if (k & 16) r |= dO;
  return r;
}
function cajaL(a: Armador, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, c: C3, k = 31, osc = 0.8): void {
  const { ax, so, lx, lz, Y } = ml;
  const e0 = so * d0, e1 = so * d1, dmin = Math.min(e0, e1), dmax = Math.max(e0, e1);
  const kk = carasLocal(k);
  if (ax === 0) a.caja(lx + u0, Y + y0, lz + dmin, lx + u1, Y + y1, lz + dmax, c, kk, osc);
  else a.caja(lx + dmin, Y + y0, lz + u0, lx + dmax, Y + y1, lz + u1, c, kk, osc);
}
function ptL(o: number[], u: number, y: number, d: number): void {
  const { ax, so, lx, lz, Y } = ml;
  if (ax === 0) { o[0] = lx + u; o[1] = Y + y; o[2] = lz + so * d; } else { o[0] = lx + so * d; o[1] = Y + y; o[2] = lz + u; }
}
/** Paño local vertical en d (mirando hacia afuera si `fuera`), de u0 a u1 y de y0 a y1, con un color por esquina. */
function panoL(a: Armador, u0: number, u1: number, y0: number, y1: number, d: number, fuera: boolean, c: C3, f0: number, f1: number): void {
  ptL(p0, u0, y0, d); ptL(p1, u1, y0, d); ptL(p2, u1, y1, d); ptL(p3, u0, y1, d);
  pinta(0, c, f0); pinta(1, c, f0); pinta(2, c, f1); pinta(3, c, f1);
  const n = fuera ? ml.so : -ml.so;
  q4(a, p0, p1, p2, p3, ml.ax === 0 ? 0 : n, 0, ml.ax === 0 ? n : 0);
}

/**
 * La puerta de la casa (la pone el muro de antes del hueco). Piedra Viva: dos piedras paradas, dintel de piedra y un
 * cuero colgado. Del Asentamiento en adelante: jambas y dintel, la hoja de tablas (su color por era, con herrajes de
 * bronce o hierro y las runas del dintel en el Bronce), el umbral de piedra y lo que llena hasta el alto del muro. El
 * muro de cada lado llega hasta el medio de la jamba, que tapa su punta.
 */
function puerta(c: CasillaMalla, a: Armador, e: EstiloMuro, base: C3, ax: number, so: number, dcx: number, dcz: number): void {
  const bajo = c.detalle !== "alto", g = e.grosor, mm = g / 2, h = e.altoCasa;
  ml.ax = ax; ml.so = so; ml.lx = dcx; ml.lz = dcz; ml.Y = c.piso;
  const t = (f: number): C3 => [cl(base[0] * f), cl(base[1] * f), cl(base[2] * f)];
  if (e.n === 0) {
    const dj = (g + 0.06) / 2;
    cajaL(a, -0.55, -0.39, 0, 1.2, -dj, dj, t(0.98), 4 | 8 | 16);
    cajaL(a, 0.39, 0.55, 0, 1.2, -dj, dj, t(1.05), 2 | 8 | 16);
    cajaL(a, -0.62, 0.62, 1.18, h, -(g + 0.12) / 2, (g + 0.12) / 2, t(1.1), 1 | 8 | 16); // las puntas, dentro del muro
    // El cuero colgado, por fuera y por dentro (se ve también con el techo abierto).
    for (const fuera of [true, false]) panoL(a, -0.38, 0.38, 0.05, 1.18, fuera ? mm - 0.08 : mm - 0.1, fuera, CUERO, 0.8, 1);
    return;
  }
  // Asentamiento en adelante: jambas y dintel (de madera; en el Hierro, de piedra clara), la hoja, el umbral y lo que
  // llena hasta el alto del muro.
  const dj = (g + 0.08) / 2, jp = !!e.jambaPiedra, jw = jp ? 0.18 : 0.12;
  const jamba = jp ? t(1.16) : MADERA_OSC;
  cajaL(a, -0.4 - jw, -0.4, 0, 1.24, -dj, dj, jamba, 4 | 8 | 16, 0.85);
  cajaL(a, 0.4, 0.4 + jw, 0, 1.24, -dj, dj, jp ? t(1.1) : MADERA_OSC, 2 | 8 | 16, 0.85);
  cajaL(a, -0.58, 0.58, 1.22, 1.38, -(g + 0.1) / 2, (g + 0.1) / 2, jp ? t(1.2) : MADERA, 31, 0.85);
  if (h > 1.38) cajaL(a, -0.48, 0.48, 1.38, h, -(g - 0.02) / 2, (g - 0.02) / 2, e.barro ? mezcla(e.barro, base, 0.12) : t(jp ? 1.05 : 1), 1 | 8 | 16, 0.92);
  const hoja = e.hoja ?? HOJA;
  cajaL(a, -0.37, 0.37, 0, 1.2, mm - 0.16, mm - 0.08, hoja, 1 | 8 | 16, 0.85);
  if (!bajo) {
    for (const u of [-0.12, 0.13]) panoL(a, u - 0.012, u + 0.012, 0.02, 1.18, mm - 0.075, true, hoja, 0.55, 0.62);
    // Herrajes (bronce o hierro): dos bandas; si no, el tirador de madera.
    if (e.herraje) for (const y of [0.24, 0.88]) panoL(a, -0.36, 0.36, y, y + 0.07, mm - 0.07, true, e.herraje, 0.95, 1);
    else cajaL(a, 0.22, 0.29, 0.54, 0.6, mm - 0.08, mm - 0.04, MADERA_OSC, 1 | 2 | 4 | 16, 0.8);
    // Runas de bronce en el dintel (Bronce).
    if (e.runas) for (const u of [-0.3, -0.1, 0.1, 0.3]) panoL(a, u - 0.015, u + 0.015, 1.25, 1.35, (g + 0.1) / 2 + 0.006, true, BRONCE, 1, 1);
  } else if (e.herraje) panoL(a, -0.36, 0.36, 0.56, 0.64, mm - 0.07, true, e.herraje, 1, 1);
  cajaL(a, -0.45, 0.45, 0, 0.06, mm, mm + 0.32, t(1.08), bajo ? 1 : 1 | 2 | 4 | 16, 0.8);
}

/**
 * Ventana (desde el Asentamiento): el vano oscuro (en los Gremios, el vidrio) por fuera y por dentro; en alto, el
 * alféizar y el dintel (de madera; en el Hierro, de piedra clara), los postigos desde el Bronce y el parteluz del vidrio.
 * `u0`: corrimiento a lo largo del muro.
 */
function ventana(c: CasillaMalla, a: Armador, e: EstiloMuro, base: C3, ax: number, so: number, lx: number, lz: number): void {
  const mm = e.grosor / 2;
  ml.ax = ax; ml.so = so; ml.lx = lx; ml.lz = lz; ml.Y = c.piso;
  const vano = e.vidrio ?? VENTANA;
  panoL(a, -0.2, 0.2, 0.66, 1.08, mm + 0.012, true, vano, 1, 1);
  panoL(a, -0.2, 0.2, 0.66, 1.08, -mm - 0.012, false, VENTANA, 1, 1);
  if (c.detalle !== "alto") return;
  const marco: C3 = e.jambaPiedra ? [cl(base[0] * 1.2), cl(base[1] * 1.2), cl(base[2] * 1.2)] : MADERA_OSC;
  cajaL(a, -0.28, 0.28, 0.59, 0.66, mm - 0.02, mm + 0.08, marco, 31, 0.8);
  cajaL(a, -0.28, 0.28, 1.08, 1.16, mm - 0.02, mm + 0.06, marco, 31, 0.8);
  if (e.vidrio) {
    panoL(a, -0.015, 0.015, 0.66, 1.08, mm + 0.02, true, MADERA_OSC, 1, 1);
    panoL(a, -0.2, 0.2, 0.855, 0.885, mm + 0.02, true, MADERA_OSC, 1, 1);
  }
  if (e.postigo) for (const s of [-1, 1]) panoL(a, s * 0.21, s * 0.39, 0.66, 1.08, mm + 0.03, true, e.postigo, 0.85, 1);
}

/** Mezcla de dos colores (t = 0 → a). */
const mezcla = (a: C3, b: C3, t: number): C3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Paño liso de madera corrido `dep` hacia afuera (la viga del Bronce). */
function viga2(a: Armador, ax: number, u0: number, u1: number, f: number, sg: number, y0: number, y1: number, dep: number): void {
  pt(p0, ax, u0, y0, f, sg, dep); pt(p1, ax, u1, y0, f, sg, dep); pt(p2, ax, u1, y1, f, sg, dep); pt(p3, ax, u0, y1, f, sg, dep);
  pinta(0, MADERA, 0.8); pinta(1, MADERA, 0.8); pinta(2, MADERA, 1); pinta(3, MADERA, 1);
  q4(a, p0, p1, p2, p3, ax === 0 ? 0 : sg, 0, ax === 0 ? sg : 0);
}

/** Triángulo de color liso orientado hacia la normal (nx, ny, nz). */
function triN(a: Armador, A: number[], B: number[], C: number[], nx: number, ny: number, nz: number, c: C3, fA: number, fB: number, fC: number): void {
  const cx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]);
  const cy = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
  const cz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
  if (cx * nx + cy * ny + cz * nz < 0) tri(a, A, C, B, c, fA, fC, fB);
  else tri(a, A, B, C, c, fA, fB, fC);
}

/**
 * Un muro de una casilla, unido a sus vecinos (el muro delgado centrado del anexo: paños, rincones y tapas). En una
 * casa (esquina ox, oy; `pu` el lado de la puerta o -1), lo que mira adentro es liso, el muro de al lado de la puerta
 * llega a su jamba, y desde el Asentamiento lleva ventana en el medio de cada lado (desde el Hierro, también a los lados
 * de la puerta) y postes en las esquinas (Asentamiento); desde el Bronce, el hastial de piedra en las puntas.
 */
function muroCasilla(c: CasillaMalla, a: Armador, e: EstiloMuro, base: C3, casa: boolean, ox: number, oy: number, pu: number): void {
  const m = c.m, x = c.x, y = c.y, Y = c.piso, bajo = c.detalle !== "alto";
  const ve = esMuro(m, x + 1, y), vo = esMuro(m, x - 1, y), vs = esMuro(m, x, y + 1), vn = esMuro(m, x, y - 1);
  const g = e.grosor, mm = g / 2, h = casa ? e.altoCasa : e.altoMuralla, filas = bajo ? e.filasBajo : e.filas;
  const cx = x + 0.5, cz = y + 0.5, ccx = ox + 2.5, ccz = oy + 2.5;
  let E = ve ? x + 1 : cx + mm, O = vo ? x : cx - mm, S = vs ? y + 1 : cz + mm, N = vn ? y : cz - mm;
  // Junto a la puerta: hasta el medio de la jamba, sin la cara de la punta (la tapa la jamba).
  let jE = false, jO = false, jS = false, jN = false;
  if (casa && pu >= 0) {
    const dx = ox + PUERTAS[pu][0], dy = oy + PUERTAS[pu][1];
    if (dy === y && dx === x + 1) { E = dx + 0.5 - JAMBA; jE = true; }
    if (dy === y && dx === x - 1) { O = dx + 0.5 + JAMBA; jO = true; }
    if (dx === x && dy === y + 1) { S = dy + 0.5 - JAMBA; jS = true; }
    if (dx === x && dy === y - 1) { N = dy + 0.5 + JAMBA; jN = true; }
  }
  const barro = e.barro ? mezcla(e.barro, base, 0.12) : base;
  const tb = 1 + (rnd(x, y, 0, 3) - 0.5) * 0.05;
  const barroT: C3 = [barro[0] * tb, barro[1] * tb, barro[2] * tb];
  // El Hierro y los Gremios, piedra cortada algo más clara.
  const piedra: C3 = e.coronacion && !e.vigas ? [cl(base[0] * 1.06), cl(base[1] * 1.06), cl(base[2] * 1.06)] : base;
  const pano = (ax: number, u0: number, u1: number, f: number, sg: number) => {
    // En la casa, lo que mira adentro es liso (2 triángulos por paño).
    if (casa && ((ax === 0 ? ccz : ccx) - f) * sg > 0) liso(a, ax, u0, u1, f, sg, Y, Y + h, e.zocalo ? [barroT[0] * 0.92, barroT[1] * 0.92, barroT[2] * 0.92] : [base[0] * 0.86, base[1] * 0.86, base[2] * 0.86]);
    else if (e.zocalo) {
      // Asentamiento: una hilada de piedra (en bajo, una franja lisa) y el barro liso hasta arriba.
      if (bajo) liso(a, ax, u0, u1, f, sg, Y, Y + e.zocalo, [base[0] * 0.9, base[1] * 0.9, base[2] * 0.9], 0.74);
      else hiladas(a, ax, u0, u1, f, sg, Y, Y + e.zocalo, 1, base, e, false);
      liso(a, ax, u0, u1, f, sg, Y + e.zocalo, Y + h, barroT, 0.86);
    } else if (e.vigas) {
      // Bronce: tres fajas de piedra con dos vigas de madera entremedio (en alto, salidas 0,045; sin cara de arriba, por el tope). La
      // junta va una sola, atrás de todo el paño (las vigas tapan el corte entre fajas).
      const VG = 0.09, fa = h / 3;
      if (!bajo) {
        pt(p0, ax, u0, Y, f, sg, 0); pt(p1, ax, u1, Y, f, sg, 0); pt(p2, ax, u1, Y + h, f, sg, 0); pt(p3, ax, u0, Y + h, f, sg, 0);
        pinta(0, base, e.oscJunta * 0.8); pinta(1, base, e.oscJunta * 0.8); pinta(2, base, e.oscJunta); pinta(3, base, e.oscJunta);
        q4(a, p0, p1, p2, p3, ax === 0 ? 0 : sg, 0, ax === 0 ? sg : 0);
      }
      for (let k = 0; k < 3; k++) {
        const ya = Y + k * fa, yb = ya + fa - (k < 2 ? VG : 0);
        if (bajo) liso(a, ax, u0, u1, f, sg, ya, yb, k ? base : [base[0] * 0.92, base[1] * 0.92, base[2] * 0.92], k ? 0.94 : 0.8);
        else hiladasSinJunta(a, ax, u0, u1, f, sg, ya, yb, Y, base, e);
        if (k < 2) viga2(a, ax, u0, u1, f, sg, yb, yb + VG, bajo ? 0 : 0.045);
      }
    } else hiladas(a, ax, u0, u1, f, sg, Y, Y + h, filas, piedra, e, bajo);
  };
  if (!vs && !jS) pano(0, O, E, cz + mm, 1);
  if (!vn && !jN) pano(0, O, E, cz - mm, -1);
  if (!ve && !jE) pano(1, N, S, cx + mm, 1);
  if (!vo && !jO) pano(1, N, S, cx - mm, -1);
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
  const tapaDe = (x0: number, z0: number, x1: number, z1: number) => {
    if (e.coronacion) {
      // Coronación de sillares: en alto una tapa de 0,10 que sobresale a los lados; en bajo, lisa.
      const cc: C3 = [cl(piedra[0] * 1.12), cl(piedra[1] * 1.12), cl(piedra[2] * 1.12)];
      if (bajo) { tapa(a, x0, z0, x1, z1, yT, cc, true); return; }
      const lx = x1 - x0 >= z1 - z0, o = 0.04;
      a.caja(lx ? x0 : x0 - o, yT, lx ? z0 - o : z0, lx ? x1 : x1 + o, yT + 0.1, lx ? z1 + o : z1, cc, lx ? 1 | 8 | 16 : 1 | 2 | 4, 0.85);
      return;
    }
    if (!e.tapaMadera) { tapa(a, x0, z0, x1, z1, yT, base, bajo); return; }
    // Tapa de madera, fina y del ancho del muro (se lee con el techo abierto).
    if (bajo) {
      p0[0] = x0; p0[1] = yT; p0[2] = z0; p1[0] = x1; p1[1] = yT; p1[2] = z0; p2[0] = x1; p2[1] = yT; p2[2] = z1; p3[0] = x0; p3[1] = yT; p3[2] = z1;
      for (let k = 0; k < 4; k++) pinta(k, MADERA_OSC, 1);
      q4(a, p0, p1, p2, p3, 0, 1, 0);
    } else a.caja(x0, yT, z0, x1, yT + 0.05, z1, MADERA_OSC, 31, 0.8);
  };
  // Un muro que corre a lo largo de Z lleva una sola tapa de punta a punta (como el que corre a lo largo de X); en las
  // esquinas y tes, la de X y las tiras que faltan hacia el norte o el sur.
  if (!ve && !vo) tapaDe(cx - mm, N, cx + mm, S);
  else {
    tapaDe(O, cz - mm, E, cz + mm);
    if (vs || jS) tapaDe(cx - mm, cz + mm, cx + mm, S);
    if (vn || jN) tapaDe(cx - mm, N, cx + mm, cz - mm);
  }
  // La muralla con almenas (Hierro): una casilla sí y otra no, sobre la coronación.
  if (!casa && e.almenas && ((x + y) & 1) === 0) {
    const lx = ve || vo, ly = vs || vn;
    const wx = lx || !ly ? 0.31 : mm + 0.05, wz = ly && !lx ? 0.31 : mm + 0.05;
    const cc: C3 = [cl(piedra[0] * 1.05), cl(piedra[1] * 1.05), cl(piedra[2] * 1.05)];
    a.caja(cx - wx, yT + 0.1, cz - wz, cx + wx, yT + 0.44, cz + wz, cc, bajo ? 1 | 8 | 16 | 2 | 4 : 31, 0.86);
  }
  if (!casa || pu < 0) return;
  // La puerta la pone el muro de antes del hueco (oeste o norte de él).
  const dx = ox + PUERTAS[pu][0], dy = oy + PUERTAS[pu][1];
  if (pu < 2 && dx === x + 1 && dy === y) puerta(c, a, e, base, 0, pu === 1 ? 1 : -1, dx + 0.5, dy + 0.5);
  else if (pu >= 2 && dx === x && dy === y + 1) puerta(c, a, e, base, 1, pu === 3 ? 1 : -1, dx + 0.5, dy + 0.5);
  if (e.n === 0) return;
  // Desde el Asentamiento: la ventana en el medio de cada lado sin puerta (desde el Hierro, también a los lados de la
  // puerta).
  if (x === ox + 2 && (y === oy || y === oy + 4)) ventana(c, a, e, base, 0, y === oy ? -1 : 1, cx, cz);
  else if (y === oy + 2 && (x === ox || x === ox + 4)) ventana(c, a, e, base, 1, x === ox ? -1 : 1, cx, cz);
  else if (e.ventanasFrente) {
    const lado = pu === 0 ? y === oy : pu === 1 ? y === oy + 4 : pu === 2 ? x === ox : x === ox + 4;
    const junto = pu < 2 ? x === ox + 1 || x === ox + 3 : y === oy + 1 || y === oy + 3;
    if (lado && junto) ventana(c, a, e, base, pu < 2 ? 0 : 1, pu === 0 || pu === 2 ? -1 : 1, cx, cz);
  }
  // El hastial de piedra (Bronce, Hierro): sobre el muro del medio de cada punta (la cumbrera corre a lo largo del lado
  // de la puerta), por fuera y por dentro; el techo lo tapa por arriba y queda cuando el techo se abre.
  if (e.hastial) {
    const W = 2 + mm, H = e.hastial;
    const hc: C3 = [cl(piedra[0] * 0.97), cl(piedra[1] * 0.97), cl(piedra[2] * 0.97)];
    if (pu < 2 && y === oy + 2 && (x === ox || x === ox + 4)) {
      const sx = x === ox ? -1 : 1;
      for (const [f, s] of [[cx + sx * mm, sx], [cx - sx * mm, -sx]] as const)
        triN(a, [f, yT, ccz - W], [f, yT, ccz + W], [f, yT + H, ccz], s, 0, 0, hc, 0.95, 0.95, 1);
    } else if (pu >= 2 && x === ox + 2 && (y === oy || y === oy + 4)) {
      const sz = y === oy ? -1 : 1;
      for (const [f, s] of [[cz + sz * mm, sz], [cz - sz * mm, -sz]] as const)
        triN(a, [ccx - W, yT, f], [ccx + W, yT, f], [ccx, yT + H, f], 0, 0, s, hc, 0.95, 0.95, 1);
    }
  }
  if (!e.zocalo) return;
  // Asentamiento: los postes de las esquinas.
  if ((x === ox || x === ox + 4) && (y === oy || y === oy + 4)) {
    const px = x === ox ? cx - mm : cx + mm, pz = y === oy ? cz - mm : cz + mm;
    const caras = bajo ? 1 | (x === ox ? 2 : 4) | (y === oy ? 8 : 16) : 31;
    a.caja(px - 0.08, Y, pz - 0.08, px + 0.08, yT + 0.02, pz + 0.08, MADERA_OSC, caras, 0.85);
  }
}

/**
 * El paso de la muralla: si esta casilla es la punta de un muro y la otra punta está en la misma línea a 2–4
 * casillas, dos postes de madera de 1,9, la viga y, en alto, una calavera de buey con sus cuernos. Lo pone la punta
 * de menor coordenada.
 */
function paso(c: CasillaMalla, a: Armador, e: EstiloMuro = ESTILOS[0], base: C3 = MADERA): void {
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
    const mid = u0 + n / 2;
    if (e.almenas) {
      // Hierro: el portón. Pilares de sillería de 2,5 con su tapa y dos almenas, el dintel de piedra y las dos hojas
      // abiertas hacia afuera (en bajo, sin tapa ni almenas).
      const HP = 2.5, t = (f: number): C3 => [cl(base[0] * f), cl(base[1] * f), cl(base[2] * f)];
      for (const pu of [u0 - 0.18, u0 + n + 0.18]) {
        caja(pu, 0, w, 0.75, HP, 1, t(1.04));
        if (alto) {
          caja(pu, HP, w, 0.88, 0.14, 1.12, t(1.18));
          for (const s of [-1, 1]) caja(pu, HP + 0.14, w + s * 0.38, 0.7, 0.3, 0.24, t(1.08));
        }
      }
      caja(mid, HP - 0.55, w, n + 0.1, 0.55, 0.7, t(1.08));
      // Las hojas, colgadas de la cara de adentro de cada pilar y abiertas 0,9 hacia el lado de +w.
      const L = n / 2 - 0.1, th = 0.9;
      for (const s of [-1, 1]) {
        const hu = s < 0 ? u0 + 0.2 : u0 + n - 0.2;
        const du = -s * Math.cos(th), dw = Math.sin(th);
        const pu = hu + (du * L) / 2, pw = w + (dw * L) / 2;
        const dX = ax === 0 ? du : dw, dZ = ax === 0 ? dw : du;
        cajaG(a, ax === 0 ? pu : pw, Y, ax === 0 ? pw : pu, L, 1.85, 0.08, -Math.atan2(dZ, dX), HOJA_HIERRO, 0.85);
      }
      continue;
    }
    for (const pu of [u0 - 0.18, u0 + n + 0.18]) caja(pu, 0, w, 0.3, H, 0.3, MADERA_OSC);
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
    if (!bajo)
      for (const yr of e.almenas ? [1, 2] : [1.3]) {
        // La rendija del vigía (en el Hierro, dos).
        const u = (u0 + u1) / 2, sr = e.almenas ? 0.03 : 0.07;
        pt(p0, ax, u - 0.08, Y + yr, f, sg, sr); pt(p1, ax, u + 0.08, Y + yr, f, sg, sr); pt(p2, ax, u + 0.08, Y + yr + 0.4, f, sg, sr); pt(p3, ax, u - 0.08, Y + yr + 0.4, f, sg, sr);
        for (let k = 0; k < 4; k++) pinta(k, RENDIJA, 1);
        q4(a, p0, p1, p2, p3, ax === 0 ? 0 : sg, 0, ax === 0 ? sg : 0);
      }
  }
  const yP = Y + h;
  if (e.almenas) {
    // Hierro: la tapa de sillares que sobresale, doce almenas y el asta con la bandera.
    const t = (f: number): C3 => [cl(base[0] * f), cl(base[1] * f), cl(base[2] * f)];
    cajaG(a, cx, yP, cz, 2.1, 0.14, 2.1, 0, t(1.16), 0.85);
    const yA = yP + 0.14, al = t(1.08);
    for (let k = 0; k < 4; k++)
      for (const s of [-1, 1]) {
        const u = X0 + 0.12 + k * 0.52;
        a.caja(u - 0.15, yA, cz + s * 0.93 - 0.11, u + 0.15, yA + 0.36, cz + s * 0.93 + 0.11, al, bajo ? 1 | (s > 0 ? 16 : 8) : 31, 0.86);
        if (k && k < 3) a.caja(cx + s * 0.93 - 0.11, yA, u - 0.15, cx + s * 0.93 + 0.11, yA + 0.36, u + 0.15, al, bajo ? 1 | (s > 0 ? 4 : 2) : 31, 0.86);
      }
    a.caja(cx - 0.035, yA, cz - 0.035, cx + 0.035, yA + 1.5, cz + 0.035, MADERA_OSC, bajo ? 1 | 4 | 16 : 31, 0.85);
    // La bandera, por los dos lados.
    const yb = yA + 1.5;
    for (const s of [1, -1]) {
      p0[0] = cx; p0[1] = yb - 0.55; p0[2] = cz; p1[0] = cx + 0.85; p1[1] = yb - 0.38; p1[2] = cz + 0.1;
      p2[0] = cx + 0.85; p2[1] = yb - 0.02; p2[2] = cz + 0.1; p3[0] = cx; p3[1] = yb + 0.06; p3[2] = cz;
      for (let k = 0; k < 4; k++) pinta(k, BANDERA, s > 0 ? 1 : 0.88);
      q4(a, p0, p1, p2, p3, 0, 0, s);
    }
    return;
  }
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

/**
 * El monumento: la piedra parada sobre su base (Piedra Viva y Asentamiento; en el Bronce, con tres runas de bronce) o,
 * desde el Hierro, la estela de sillería con su punta y lo grabado (en alto: líneas hondas y marcas de bronce).
 */
function monumento(c: CasillaMalla, a: Armador, e: EstiloMuro, base: C3): void {
  const X = c.x + 0.5, Z = c.y + 0.5, Y = c.piso, alto = c.detalle === "alto";
  const t = (f: number): C3 => [cl(base[0] * f), cl(base[1] * f), cl(base[2] * f)];
  cajaG(a, X, Y, Z, 0.98, 0.14, 0.9, 0, t(0.86), 0.8);
  const grabe = (u: number, y: number, w: number, hh: number, d: number, col: C3) => {
    p0[0] = X + u - w / 2; p0[1] = Y + y; p0[2] = Z + d; p1[0] = X + u + w / 2; p1[1] = Y + y; p1[2] = Z + d;
    p2[0] = X + u + w / 2; p2[1] = Y + y + hh; p2[2] = Z + d; p3[0] = X + u - w / 2; p3[1] = Y + y + hh; p3[2] = Z + d;
    for (let k = 0; k < 4; k++) pinta(k, col, 1);
    q4(a, p0, p1, p2, p3, 0, 0, 1);
  };
  if (!e.almenas) {
    cajaG(a, X, Y + 0.14, Z, 0.62, 1.1, 0.42, 0.12, t(0.98), 0.78, 0.9);
    cajaG(a, X + 0.01, Y + 1.24, Z, 0.56, 0.75, 0.38, 0.12, t(1.05), 0.9, 0.6);
    // Bronce: tres runas en la cara de adelante (la piedra está girada 0,12: van apenas afuera).
    if (e.runas && alto) for (let k = 0; k < 3; k++) grabe(-0.02 + (k - 1) * 0.04, 0.45 + k * 0.24, 0.05, 0.16, 0.235, BRONCE);
    return;
  }
  cajaG(a, X, Y + 0.14, Z, 0.8, 0.16, 0.7, 0, t(1), 0.8);
  cajaG(a, X, Y + 0.3, Z, 0.56, 1.8, 0.34, 0, t(1.08), 0.85, 0.94);
  cajaG(a, X, Y + 2.1, Z, 0.52, 0.3, 0.32, 0, t(1.14), 0.85, 0.25);
  if (alto) {
    for (let k = 0; k < 5; k++) grabe(k % 2 ? 0.06 : -0.05, 0.62 + k * 0.28, 0.24, 0.05, 0.172 - k * 0.002, t(0.45));
    for (let k = 0; k < 4; k++) grabe(k % 2 ? -0.13 : 0.13, 0.66 + k * 0.32, 0.05, 0.2, 0.173 - k * 0.002, BRONCE);
  }
}

/** La pieza: toda roca de arriba que sea muro levantado (la natural sigue siendo peñasco, en piezas.ts). */
export const muroLevantado: PiezaMalla = {
  clave: "muro",
  tiles: [Tile.Rock],
  mallar(c, a) {
    if (c.z !== 0 || !c.m.muro || !(c.m.muro[c.i] & TRES_ERA)) return false;
    const e = estiloDe(c.m.muro[c.i] & TRES_ERA);
    // La muralla, la torre y el monumento de los Gremios son los del Hierro (parte 5).
    const eo = e.obrasDe !== undefined ? ESTILOS[e.obrasDe] : e;
    const base = colorDe(Tile.Rock, c.mat);
    const f = clasificar(c.m, c.x, c.y);
    if (f.tipo === TipoMuro.Monumento) monumento(c, a, eo, base);
    // La torre entera la pone su esquina (las otras tres casillas no ponen nada): la de piedra seca con su plataforma
    // techada hasta el Bronce; desde el Hierro, la de sillería con almenas y bandera.
    else if (f.tipo === TipoMuro.Torre) { if (f.ox === c.x && f.oy === c.y) torre(c, a, eo.almenas ? eo : ESTILOS[0], base); }
    else if (f.tipo === TipoMuro.Casa) muroCasilla(c, a, e, base, true, f.ox, f.oy, puertaDe(c.m, f.ox, f.oy));
    else { muroCasilla(c, a, eo, base, false, 0, 0, -1); paso(c, a, eo, base); }
    return true;
  },
};

// ------------------------------------------------------------------------------------------------ techos (parte 2)

const PASTO: C3 = [132, 132, 74], CABALLETE: C3 = [176, 136, 66], HUMO_BOCA: C3 = [84, 66, 46], HOLLIN: C3 = [30, 26, 24];
const MATA: C3 = [126, 160, 66], FLOR: C3 = [236, 196, 84];
// Parte 5: tablas, pizarra, teja, cal, vidrio, ladrillo y la piedra de la chimenea (el techo no sabe de qué piedra es la casa).
const TABLA: C3 = [140, 98, 62], PIZARRA: C3 = [92, 100, 118], PIZARRA_CUMBRE: C3 = [70, 76, 92], TEJA: C3 = [184, 88, 58], TEJA_CUMBRE: C3 = [150, 70, 48];
const CAL: C3 = [232, 222, 200], VIDRIO: C3 = [150, 190, 205], LADRILLO: C3 = [158, 86, 64], CHIMENEA_PIEDRA: C3 = [150, 142, 132];
const pp0 = [0, 0, 0], pp1 = [0, 0, 0], pp2 = [0, 0, 0], pp3 = [0, 0, 0];

interface OpAguas { vuelo: number; tiras: number; color: C3; vari: number; grosor: number; hip: number; quiebre: number; dientes: number }

/**
 * Un techo a dos aguas (hip 0) o a cuatro (hip: cuánto se mete la cumbrera en cada punta) sobre −W..W × −W..W, con la
 * cumbrera a lo largo de X, el alero en `y` y la cumbrera `h` más arriba. Cada tira se parte en paños con tono propio
 * (`dientes`: su largo; las tiras impares corridas medio paño), con su canto oscuro y la cara de abajo. `quiebre`
 * curva el perfil (el pasto). Devuelve el perfil (alto en t = 0 alero … 1 cumbrera) y el medio ancho con alero.
 */
function aguas(a: Armador, W: number, y: number, h: number, o: OpAguas): { perf: (t: number) => number; D: number; L: number } {
  const a0 = -W - o.vuelo, a1 = W + o.vuelo, D = W + o.vuelo, L = a1 - a0;
  const yb = y - (o.vuelo * h) / D, H = h + (o.vuelo * h) / D;
  const perf = (t: number) => yb + H * (o.quiebre ? t + o.quiebre * Math.sin(t * Math.PI) : t);
  const P = (out: number[], u: number, w: number, yy: number) => { out[0] = u; out[1] = yy; out[2] = w; return out; };
  const g = o.tiras > 1 ? o.grosor : 0, hip = o.hip;
  for (const s of [-1, 1]) {
    for (let k = 0; k < o.tiras; k++) {
      const t0 = k / o.tiras, t1 = (k + 1) / o.tiras, w0 = s * D * (1 - t0), w1 = s * D * (1 - t1), i0 = hip * t0, i1 = hip * t1;
      const n = o.dientes ? Math.max(1, Math.round(L / o.dientes)) : 1, corre = o.dientes && k & 1 ? 0.5 : 0;
      const q0 = perf(t0), q1 = perf(t1);
      const f = (q: number, i: number) => a0 + i + (L - 2 * i) * q;
      for (let j = 0; j < n; j++) {
        const u = j === 0 ? 0 : (j + corre) / n, uu = j === n - 1 ? 1 : Math.min(1, (j + 1 + corre) / n);
        const tn = 1 + (rnd(j, k, s, 61) - 0.5) * o.vari * 2;
        const c: C3 = [o.color[0] * tn, o.color[1] * tn, o.color[2] * tn];
        P(pp0, f(u, i0), w0, q0 + g); P(pp1, f(uu, i0), w0, q0 + g); P(pp2, f(uu, i1), w1, q1 + g * 0.25); P(pp3, f(u, i1), w1, q1 + g * 0.25);
        pinta(0, c, 0.86); pinta(1, c, 0.86); pinta(2, c, 1.06); pinta(3, c, 1.06);
        q4(a, pp0, pp1, pp2, pp3, 0, 1, s);
      }
      if (g) {
        // El canto de la tira (oscuro).
        P(pp0, a0 + i0, w0, q0); P(pp1, a1 - i0, w0, q0); P(pp2, a1 - i0, w0, q0 + g); P(pp3, a0 + i0, w0, q0 + g);
        for (let q = 0; q < 4; q++) pinta(q, o.color, k ? 0.7 : 0.62);
        q4(a, pp0, pp1, pp2, pp3, 0, 0, s);
      }
    }
    // La cara de abajo del alero.
    P(pp0, a0, s * D, perf(0) - 0.01); P(pp1, a1, s * D, perf(0) - 0.01); P(pp2, a1 - hip, 0, perf(1) - 0.01); P(pp3, a0 + hip, 0, perf(1) - 0.01);
    for (let q = 0; q < 4; q++) pinta(q, o.color, 0.5);
    q4(a, pp0, pp1, pp2, pp3, 0, -1, -s * 0.5);
  }
  for (const s of [-1, 1]) {
    const e0 = s < 0 ? a0 : a1;
    for (let k = 0; k < o.tiras; k++) {
      const t0 = k / o.tiras, t1 = (k + 1) / o.tiras, q0 = perf(t0), q1 = perf(t1);
      if (hip) {
        // Las puntas a cuatro aguas: un trapecio por tira (la de arriba, un triángulo) y su canto.
        const tn = 0.97 + (rnd(k, s, 0, 62) - 0.5) * o.vari, c: C3 = [o.color[0] * tn, o.color[1] * tn, o.color[2] * tn];
        const u0 = e0 - s * hip * t0, u1 = e0 - s * hip * t1;
        P(pp0, u0, -D * (1 - t0), q0 + g); P(pp1, u0, D * (1 - t0), q0 + g); P(pp2, u1, D * (1 - t1), q1 + g * 0.25); P(pp3, u1, -D * (1 - t1), q1 + g * 0.25);
        pinta(0, c, 0.86); pinta(1, c, 0.86); pinta(2, c, 1.04); pinta(3, c, 1.04);
        if (k === o.tiras - 1) tri(a, s > 0 ? pp1 : pp0, s > 0 ? pp0 : pp1, pp2, c, 0.86, 0.86, 1.04);
        else q4(a, pp0, pp1, pp2, pp3, s, 0.6, 0);
        if (g) {
          P(pp0, u0, -D * (1 - t0), q0); P(pp1, u0, D * (1 - t0), q0); P(pp2, u0, D * (1 - t0), q0 + g); P(pp3, u0, -D * (1 - t0), q0 + g);
          for (let q = 0; q < 4; q++) pinta(q, o.color, k ? 0.7 : 0.62);
          q4(a, pp0, pp1, pp2, pp3, s, 0, 0);
        }
      } else if (g) {
        // El canto del alero en la punta (sobre el hastial).
        for (const q of [-1, 1]) {
          P(pp0, e0, q * D * (1 - t0), q0 - 0.02); P(pp1, e0, q * D * (1 - t1), q1 - 0.02); P(pp2, e0, q * D * (1 - t1), q1 + g * 0.25); P(pp3, e0, q * D * (1 - t0), q0 + g);
          for (let r = 0; r < 4; r++) pinta(r, o.color, 0.66);
          q4(a, pp0, pp1, pp2, pp3, s, 0, 0);
        }
      }
    }
  }
  return { perf, D, L };
}

/**
 * El techo de la casa de 5 × 5 en el estilo `est`, centrado en el medio de la casa, con el piso en Y = 0 y la cumbrera
 * a lo largo de X. Va aparte de los muros (un modelo instanciado: techos.ts) para poder quitarlo al acercarse.
 * Piedra Viva: pasto sobre ramas a cuatro aguas, bajo y redondeado, con los palos del alero, la boca del humo y matas.
 * Asentamiento: paja a dos aguas con sus hastiales de barro, el caballete y los palos cruzados de la cumbrera.
 * Bronce: tablas; Hierro: pizarra y chimenea; Gremios: el segundo piso de entramado con vidrios, teja y chimenea de
 * ladrillo (parte 5). En bajo (celular): dos tiras lisas por agua, sin palos, matas ni entramado.
 */
export function armarTecho(a: Armador, est: number, detalle: string): void {
  const e = ESTILOS[est] ?? ESTILOS[0], alto = detalle === "alto";
  const W = 2 + e.grosor / 2, yT = e.altoCasa;
  if (est === 0) {
    if (alto) for (let k = 0; k < 9; k++) {
      const u = -W - 0.3 + (k * (2 * W + 0.6)) / 8;
      for (const s of [-1, 1]) viga(a, [u, yT - 0.08, s * (W + 0.42)], [u, yT + 0.06, s * (W - 0.2)], 0.035, MADERA_OSC);
    }
    const r = aguas(a, W, yT + 0.04, 1.05, { vuelo: 0.3, tiras: alto ? 3 : 2, color: PASTO, vari: alto ? 0.2 : 0.12, grosor: 0.13, hip: 1.55, quiebre: 0.13, dientes: alto ? 0.9 : 0 });
    cajaG(a, 0, yT + 1.13, 0, 0.5, 0.12, 0.4, 0, HUMO_BOCA, 0.8);
    if (alto) {
      cajaG(a, 0, yT + 1.2, 0, 0.3, 0.08, 0.22, 0, HOLLIN, 1);
      for (let k = 0; k < 14; k++) {
        const px = -W + 0.2 + rnd(k, 1, 2, 71) * (2 * W - 0.4), s = rnd(k, 2, 1, 72) < 0.5 ? -1 : 1, t = 0.15 + rnd(k, 1, 3, 73) * 0.5;
        cajaG(a, px, r.perf(t) + 0.08, s * r.D * (1 - t), 0.09, 0.2, 0.09, k, k % 3 ? MATA : FLOR, 0.8, 0.25);
      }
    }
    return;
  }
  if (est === 1) {
    // Asentamiento: los hastiales de barro en las puntas (X = ±W).
    const barro = e.barro ?? MADERA;
    for (const s of [-1, 1]) {
      tri(a, [s * W, yT, s * W], [s * W, yT, -s * W], [s * W, yT + 1.5, 0], barro, 0.95, 0.95, 1);
    }
    const r = aguas(a, W, yT, 1.55, { vuelo: 0.42, tiras: alto ? 3 : 2, color: PAJA, vari: 0.1, grosor: 0.17, hip: 0, quiebre: 0, dientes: alto ? 1.1 : 0 });
    const p = r.perf(1);
    cajaG(a, 0, p - 0.05, 0, r.L, 0.16, 0.34, 0, CABALLETE, 0.8, 0.8);
    if (alto) for (let k = 0; k < 4; k++) {
      const u = -r.L / 2 + 0.5 + (k * (r.L - 1)) / 3;
      viga(a, [u, p - 0.22, -0.34], [u, p + 0.2, 0.1], 0.03, MADERA_OSC);
      viga(a, [u, p - 0.22, 0.34], [u, p + 0.2, -0.1], 0.03, MADERA_OSC);
    }
    return;
  }
  if (est === 2) {
    // Bronce: tablas a dos aguas (los hastiales son de piedra, en los muros), la cumbrera de madera y los palos cruzados
    // de las puntas.
    const r = aguas(a, W, yT, 1.3, { vuelo: 0.36, tiras: alto ? 4 : 2, color: TABLA, vari: 0.2, grosor: 0.07, hip: 0, quiebre: 0, dientes: alto ? 0.55 : 0 });
    const p = r.perf(1);
    cajaG(a, 0, p - 0.04, 0, r.L + 0.04, 0.13, 0.22, 0, MADERA_OSC, 0.8, 0.96);
    if (alto) for (const s of [-1, 1]) {
      const x = (s * r.L) / 2;
      viga(a, [x, r.perf(0.62), -r.D * 0.38], [x, p + 0.42, 0.2], 0.045, MADERA_OSC);
      viga(a, [x, r.perf(0.62), r.D * 0.38], [x, p + 0.42, -0.2], 0.045, MADERA_OSC);
    }
    return;
  }
  if (est === 3) {
    // Hierro: pizarra a dos aguas con su cumbrera y la chimenea de piedra (los hastiales, de piedra, en los muros).
    const r = aguas(a, W, yT, 1.65, { vuelo: 0.24, tiras: alto ? 5 : 2, color: PIZARRA, vari: 0.16, grosor: 0.055, hip: 0, quiebre: 0, dientes: alto ? 0.5 : 0 });
    cajaG(a, 0, r.perf(1) - 0.04, 0, r.L + 0.04, 0.13, 0.22, 0, PIZARRA_CUMBRE, 0.8, 0.96);
    chimenea(a, -W + 0.75, yT + 0.5, -0.75, 0.5, 1.7, CHIMENEA_PIEDRA, alto);
    return;
  }
  // Gremios: el segundo piso de madera y cal que sobresale (con su entramado y dos ventanas de vidrio por lado), los
  // hastiales de cal, la teja y la chimenea de ladrillo. En bajo, el entramado se reduce a dos vigas por lado.
  const v = 0.2, y2 = yT + 0.1, H = 1.15, A = W + v;
  cajaG(a, 0, yT, 0, 2 * A + 0.04, 0.1, 2 * A + 0.04, 0, MADERA_OSC, 0.8);
  for (let lado = 0; lado < 4; lado++) {
    const ax = lado < 2 ? 0 : 1, sg = lado % 2 ? -1 : 1;
    liso(a, ax, -A, A, sg * A, sg, y2, y2 + H, CAL, 0.9);
    const V = (u0: number, ya: number, u1: number, yb: number, w: number) => {
      const dx = u1 - u0, dy = yb - ya, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * w / 2, ny = (dx / l) * w / 2;
      pt(pp0, ax, u0 + nx, ya + ny, sg * A, sg, 0.025); pt(pp1, ax, u1 + nx, yb + ny, sg * A, sg, 0.025);
      pt(pp2, ax, u1 - nx, yb - ny, sg * A, sg, 0.025); pt(pp3, ax, u0 - nx, ya - ny, sg * A, sg, 0.025);
      for (let k = 0; k < 4; k++) pinta(k, MADERA_OSC, 1);
      q4(a, pp0, pp1, pp2, pp3, ax === 0 ? 0 : sg, 0, ax === 0 ? sg : 0);
    };
    V(-A, y2 + 0.05, A, y2 + 0.05, 0.1);
    V(-A, y2 + H - 0.05, A, y2 + H - 0.05, 0.1);
    if (alto) {
      const n = 4, w = (2 * A - 0.1) / n;
      for (let k = 0; k <= n; k++) { const u = -A + 0.05 + w * k; V(u, y2, u, y2 + H, 0.11); }
      V(-A, y2 + H * 0.52, A, y2 + H * 0.52, 0.07);
      V(-A + 0.05, y2 + 0.05, -A + 0.05 + w, y2 + H * 0.52, 0.08);
      V(A - 0.05, y2 + 0.05, A - 0.05 - w, y2 + H * 0.52, 0.08);
    }
    ventanasArriba(a, ax, sg, A, y2, H, VIDRIO, alto);
  }
  const yy = y2 + H;
  for (const s of [-1, 1]) {
    tri(a, [s * A, yy, s * A], [s * A, yy, -s * A], [s * A, yy + 1.75, 0], CAL, 1, 1, 1);
    if (alto) viga(a, [s * (A + 0.02), yy, 0], [s * (A + 0.02), yy + 1.7, 0], 0.05, MADERA_OSC);
  }
  const r = aguas(a, A, yy, 1.8, { vuelo: 0.26, tiras: alto ? 5 : 2, color: TEJA, vari: 0.17, grosor: 0.07, hip: 0, quiebre: 0, dientes: alto ? 0.5 : 0 });
  cajaG(a, 0, r.perf(1) - 0.04, 0, r.L + 0.04, 0.13, 0.22, 0, TEJA_CUMBRE, 0.8, 0.96);
  chimenea(a, A - 0.8, yy + 0.4, -0.8, 0.46, 1.8, LADRILLO, alto);
}

/**
 * Las dos ventanas de vidrio de un lado del segundo piso de los Gremios (lado `ax`, `sg`, a `A` del centro), del color
 * `c`: el vidrio del techo de día y el amarillo de la noche (techos.ts: `ventanasNoche`). En alto, con su parteluz.
 */
export function ventanasArriba(a: Armador, ax: number, sg: number, A: number, y2: number, H: number, c: C3, alto: boolean, dep = 0.02): void {
  const w = (2 * A - 0.1) / 4;
  for (const k of [1, 2]) {
    const u = -A + 0.05 + w * (k + 0.5);
    pt(pp0, ax, u - w * 0.3, y2 + H * 0.56, sg * A, sg, dep); pt(pp1, ax, u + w * 0.3, y2 + H * 0.56, sg * A, sg, dep);
    pt(pp2, ax, u + w * 0.3, y2 + H * 0.9, sg * A, sg, dep); pt(pp3, ax, u - w * 0.3, y2 + H * 0.9, sg * A, sg, dep);
    for (let q = 0; q < 4; q++) pinta(q, c, 1);
    q4(a, pp0, pp1, pp2, pp3, ax === 0 ? 0 : sg, 0, ax === 0 ? sg : 0);
    if (!alto) continue;
    pt(pp0, ax, u - 0.0125, y2 + H * 0.56, sg * A, sg, 0.03); pt(pp1, ax, u + 0.0125, y2 + H * 0.56, sg * A, sg, 0.03);
    pt(pp2, ax, u + 0.0125, y2 + H * 0.9, sg * A, sg, 0.03); pt(pp3, ax, u - 0.0125, y2 + H * 0.9, sg * A, sg, 0.03);
    for (let q = 0; q < 4; q++) pinta(q, MADERA_OSC, 1);
    q4(a, pp0, pp1, pp2, pp3, ax === 0 ? 0 : sg, 0, ax === 0 ? sg : 0);
  }
}

/** El amarillo de una ventana encendida de noche. */
export const LUZ_VENTANA: C3 = [255, 206, 110];

/**
 * Las ventanas encendidas de noche de una casa de estilo `est` (desde el Asentamiento), en el marco del techo (centro de
 * la casa, piso en Y = 0) con la puerta al sur (+Z): las de los muros (`arriba` false; también con el techo abierto) o
 * las del segundo piso de los Gremios (`arriba`; se van con el techo). Un paño amarillo apenas delante del vano.
 */
export function armarVentanasNoche(a: Armador, est: number, arriba: boolean, d: string): void {
  const e = ESTILOS[Math.max(1, Math.min(ESTILOS.length - 1, est))], alto = d === "alto";
  if (arriba) {
    const { A, y2, H } = segundoPiso();
    for (let lado = 0; lado < 4; lado++) ventanasArriba(a, lado < 2 ? 0 : 1, lado % 2 ? -1 : 1, A, y2, H, LUZ_VENTANA, false, alto ? 0.022 : 0.024);
    return;
  }
  const dd = e.grosor / 2 + 0.016;
  const una = (ax: number, so: number, lx: number, lz: number) => {
    ml.ax = ax; ml.so = so; ml.lx = lx; ml.lz = lz; ml.Y = 0;
    panoL(a, -0.2, 0.2, 0.66, 1.08, dd, true, LUZ_VENTANA, 1, 1);
  };
  una(0, -1, 0, -2);
  una(1, -1, -2, 0);
  una(1, 1, 2, 0);
  if (e.ventanasFrente) { una(0, 1, -1, 2); una(0, 1, 1, 2); }
}

/** El segundo piso de los Gremios: su medio ancho, el alto de su piso y su alto (para `ventanasArriba`). */
export function segundoPiso(): { A: number; y2: number; H: number } {
  const e = ESTILOS[4];
  return { A: 2 + e.grosor / 2 + 0.2, y2: e.altoCasa + 0.1, H: 1.15 };
}

/** Chimenea de lado `l` y alto `h` con su tapa y la boca negra (en bajo, solo el cuerpo y la tapa). */
function chimenea(a: Armador, x: number, y: number, z: number, l: number, h: number, c: C3, alto: boolean): void {
  cajaG(a, x, y, z, l, h, l, 0, c, 0.85);
  cajaG(a, x, y + h, z, l + 0.12, 0.12, l + 0.12, 0, [cl(c[0] * 1.15), cl(c[1] * 1.15), cl(c[2] * 1.15)], 0.85);
  if (alto) cajaG(a, x, y + h + 0.12, z, l - 0.16, 0.05, l - 0.16, 0, HOLLIN, 1);
}

/** Una casa entera de arriba: su esquina, el lado de la puerta y el estilo (índice de ESTILOS). */
export interface CasaArriba { ox: number; oy: number; puerta: number; estilo: number }

/**
 * Las casas enteras del nivel 0 (con puerta: `puertaDe`), en `out`. Recorre las casillas de muro (no el mapa: el
 * arreglo `muro` es del tamaño del mapa, pero se salta lo que no es muro en un byte).
 */
export function casasArriba(m: Mapa3, out: CasaArriba[]): CasaArriba[] {
  out.length = 0;
  const mu = m.muro;
  if (!mu) return out;
  const n = m.w * m.h;
  for (let i = 0; i < n; i++) {
    if (!mu[i]) continue;
    const x = i % m.w, y = (i / m.w) | 0;
    // La esquina noroeste: muro, sin muro al oeste ni al norte que siga la casa.
    if (x + 4 >= m.w || y + 4 >= m.h || !esMuro(m, x, y) || !esMuro(m, x + 4, y + 4)) continue;
    const p = puertaDe(m, x, y);
    if (p < 0) continue;
    // Parte 5: el techo es el del muro más viejo de la casa (mientras la renuevan, el techo nuevo va al terminar).
    let est = ESTILOS.length - 1;
    for (let k = 0; k <= 4; k++)
      for (const j of [i + k, i + 4 * m.w + k, i + k * m.w, i + k * m.w + 4]) if (mu[j] & TRES_ERA && m.tiles[j] === Tile.Rock) est = Math.min(est, indiceEstilo(mu[j] & TRES_ERA));
    out.push({ ox: x, oy: y, puerta: p, estilo: est });
  }
  return out;
}
