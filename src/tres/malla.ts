/**
 * Prototipo 3D: mallado de un bloque de 16×16×1 casillas por caras visibles (sin three: arreglos tipados, para medirlo
 * y llevarlo a un worker después). Ejes: X = x del mapa, Z = y del mapa, Y = -z (z crece hacia abajo). La casilla
 * (x, y, z) ocupa X∈[x,x+1], Z∈[y,y+1], Y∈[-z,-z+1]; el suelo de un nivel abierto es la cara de arriba de la casilla de
 * abajo. Cada bloque da cuatro mallas: lo opaco, el agua (transparente), "arriba" (las caras de arriba de lo macizo
 * bajo lo abierto: el suelo del nivel de encima, que se ve si ese nivel se ve) y las "tapas" (todas las caras de arriba
 * en color de piedra cortada, que solo se ven cuando ese nivel es el del corte).
 */
import { Tile } from "../core/map";
import { TRES_B } from "../core/protocol";
import { colorDe, CULTIVO, HOJA, HOJA_OSCURA, type C3 } from "./colores";
import { manchas } from "./aspecto";
import { MATERIAL_DEFS } from "../core/materials";
import type { Armador as ArmadorApi, CasillaMalla, Detalle, Mapa3, PiezaMalla } from "./modelos/api";
import { juntaDe, losaEn } from "./modelos/pisos";
import { caraMuro, caraPulida, caraRoca, colorBloque, esGrabada, esLevantado, esPulida, type CaraPared } from "./modelos/paredes";

export type { Mapa3 };

export interface Malla {
  pos: Float32Array;
  nor: Int8Array;
  col: Uint8Array;
  /** Tramo 2: 32 bits (un lote de 32×32 pasa de 65 536 vértices). */
  idx: Uint32Array;
}
export interface MallaBloque {
  opaca: Malla;
  agua: Malla;
  tapa: Malla;
  /** Caras de arriba de lo macizo bajo un nivel abierto: el suelo del nivel de encima (se ve si ese nivel se ve). */
  arriba: Malla;
}

const ARBOL = 33, MATORRAL = 34;

/** Cubos que tapan lo de al lado (los árboles y matorrales son tierra para la simulación, pero no tapan). */
export function maciza(m: Mapa3, x: number, y: number, z: number): boolean {
  if (x < 0 || y < 0 || z < 0 || x >= m.w || y >= m.h || z >= m.d) return false;
  const i = (z * m.h + y) * m.w + x;
  const t = m.tiles[i];
  // En la superficie, la roca son peñascos sueltos y los "hongos" plantas comestibles: objetos, no cubos.
  if (z === 0 && (t === Tile.Rock || t === Tile.Fungus)) return false;
  if (t === Tile.Rock || t === Tile.Ore || t === Tile.Fungus) return true;
  if (t === Tile.Soil) return m.mats[i] !== ARBOL && m.mats[i] !== MATORRAL;
  return false;
}

/** Arreglo creciente de vértices de una malla. */
class Armador implements ArmadorApi {
  pos: Float32Array;
  nor: Int8Array;
  col: Uint8Array;
  idx: Uint32Array;
  nv = 0;
  ni = 0;
  constructor(cap: number) {
    this.pos = new Float32Array(cap * 3);
    this.nor = new Int8Array(cap * 3);
    this.col = new Uint8Array(cap * 3);
    this.idx = new Uint32Array(cap * 1.5);
  }
  reset(): void {
    this.nv = this.ni = 0;
  }
  private crecer(): void {
    const g = <T extends Float32Array | Int8Array | Uint8Array | Uint32Array>(a: T): T => {
      const b = new (a.constructor as new (n: number) => T)(a.length * 2);
      b.set(a);
      return b;
    };
    this.pos = g(this.pos); this.nor = g(this.nor); this.col = g(this.col); this.idx = g(this.idx);
  }
  /** Cuadrilátero p, p+u, p+u+v, p+v (u×v apunta hacia afuera) con un color por esquina. */
  quad(px: number, py: number, pz: number, ux: number, uy: number, uz: number, vx: number, vy: number, vz: number,
    nx: number, ny: number, nz: number, c: readonly number[]): void {
    if ((this.nv + 4) * 3 > this.pos.length || this.ni + 6 > this.idx.length) this.crecer();
    const v = this.nv, P = this.pos, N = this.nor, C = this.col;
    const xs = [px, px + ux, px + ux + vx, px + vx], ys = [py, py + uy, py + uy + vy, py + vy], zs = [pz, pz + uz, pz + uz + vz, pz + vz];
    for (let k = 0; k < 4; k++) {
      const o = (v + k) * 3;
      P[o] = xs[k]; P[o + 1] = ys[k]; P[o + 2] = zs[k];
      N[o] = nx * 127; N[o + 1] = ny * 127; N[o + 2] = nz * 127;
      C[o] = c[k * 3]; C[o + 1] = c[k * 3 + 1]; C[o + 2] = c[k * 3 + 2];
    }
    const I = this.idx;
    // Diagonal según el sombreado (evita el "pliegue" del AO en una sola dirección).
    const a0 = c[0] + c[6], a1 = c[3] + c[9];
    if (a0 >= a1) { I[this.ni++] = v; I[this.ni++] = v + 1; I[this.ni++] = v + 2; I[this.ni++] = v; I[this.ni++] = v + 2; I[this.ni++] = v + 3; }
    else { I[this.ni++] = v + 1; I[this.ni++] = v + 2; I[this.ni++] = v + 3; I[this.ni++] = v + 1; I[this.ni++] = v + 3; I[this.ni++] = v; }
    this.nv += 4;
  }
  /** Cuadrilátero de cuatro puntos cualesquiera (p0 → p3 en orden), con la normal dada. */
  quad4(p0: readonly number[], p1: readonly number[], p2: readonly number[], p3: readonly number[], nx: number, ny: number, nz: number, c: readonly number[]): void {
    if ((this.nv + 4) * 3 > this.pos.length || this.ni + 6 > this.idx.length) this.crecer();
    const v = this.nv, P = this.pos, N = this.nor, C = this.col, ps = [p0, p1, p2, p3];
    for (let k = 0; k < 4; k++) {
      const o = (v + k) * 3;
      P[o] = ps[k][0]; P[o + 1] = ps[k][1]; P[o + 2] = ps[k][2];
      N[o] = nx * 127; N[o + 1] = ny * 127; N[o + 2] = nz * 127;
      C[o] = c[k * 3]; C[o + 1] = c[k * 3 + 1]; C[o + 2] = c[k * 3 + 2];
    }
    const I = this.idx;
    I[this.ni++] = v; I[this.ni++] = v + 1; I[this.ni++] = v + 2; I[this.ni++] = v; I[this.ni++] = v + 2; I[this.ni++] = v + 3;
    this.nv += 4;
  }
  /** Triángulo a, b, c (antihorario visto desde afuera) con un color por vértice. */
  tri(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, c: readonly number[]): void {
    if ((this.nv + 3) * 3 > this.pos.length || this.ni + 3 > this.idx.length) this.crecer();
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const L = Math.hypot(nx, ny, nz) || 1;
    nx /= L; ny /= L; nz /= L;
    const v = this.nv, P = this.pos, N = this.nor, C = this.col;
    const xs = [ax, bx, cx], ys = [ay, by, cy], zs = [az, bz, cz];
    for (let k = 0; k < 3; k++) {
      const o = (v + k) * 3;
      P[o] = xs[k]; P[o + 1] = ys[k]; P[o + 2] = zs[k];
      N[o] = nx * 127; N[o + 1] = ny * 127; N[o + 2] = nz * 127;
      C[o] = c[k * 3]; C[o + 1] = c[k * 3 + 1]; C[o + 2] = c[k * 3 + 2];
    }
    this.idx[this.ni++] = v; this.idx[this.ni++] = v + 1; this.idx[this.ni++] = v + 2;
    this.nv += 3;
  }
  /** Caja con las caras que pide `caras` (bits: 1 arriba, 2 -X, 4 +X, 8 -Z, 16 +Z). */
  caja(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: readonly [number, number, number], caras = 31, oscuro = 0.8): void {
    const top = [c[0], c[1], c[2], c[0], c[1], c[2], c[0], c[1], c[2], c[0], c[1], c[2]];
    const s = c.map((v) => v * oscuro);
    const lado = [s[0], s[1], s[2], c[0], c[1], c[2], c[0], c[1], c[2], s[0], s[1], s[2]];
    const ladoV = [s[0], s[1], s[2], s[0], s[1], s[2], c[0], c[1], c[2], c[0], c[1], c[2]];
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    if (caras & 1) this.quad(x0, y1, z0, 0, 0, dz, dx, 0, 0, 0, 1, 0, top);
    if (caras & 2) this.quad(x0, y0, z0, 0, 0, dz, 0, dy, 0, -1, 0, 0, ladoV);
    if (caras & 4) this.quad(x1, y0, z0, 0, dy, 0, 0, 0, dz, 1, 0, 0, lado);
    if (caras & 8) this.quad(x0, y0, z0, 0, dy, 0, dx, 0, 0, 0, 0, -1, lado);
    if (caras & 16) this.quad(x0, y0, z1, dx, 0, 0, 0, dy, 0, 0, 0, 1, ladoV);
  }
  sacar(): Malla {
    return { pos: this.pos.slice(0, this.nv * 3), nor: this.nor.slice(0, this.nv * 3), col: this.col.slice(0, this.nv * 3), idx: this.idx.slice(0, this.ni) };
  }
}

/** Muros, parte 4: la cara vertical k (0 −X, 1 +X, 2 −Z, 3 +Z) de la casilla (x, y, z), reusada. */
const cara: CaraPared = { sx: 0, sz: 0, hx: 0, hz: 0, nx: 0, nz: 0, Y: 0, z: 0 };
function caraDe(f: CaraPared, k: number, x: number, y: number, z: number): void {
  f.Y = -z; f.z = z;
  if (k < 2) { f.sx = k === 0 ? x : x + 1; f.sz = y; f.hx = 0; f.hz = 1; f.nx = k === 0 ? -1 : 1; f.nz = 0; }
  else { f.sx = x; f.sz = k === 2 ? y : y + 1; f.hx = 1; f.hz = 0; f.nx = 0; f.nz = k === 2 ? -1 : 1; }
}

const opaca = new Armador(32768), agua = new Armador(4096), tapa = new Armador(8192), arriba = new Armador(8192);

/** Azar fijo por punto (para la variación por vértice y por casilla). */
function ruido(x: number, y: number, z: number, k: number): number {
  let h = Math.imul(x * 73856093 ^ y * 19349663 ^ z * 83492791 ^ k * 2654435761, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) & 1023) / 1023;
}

const VECINOS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [2, 0], [-2, 0]] as const;
const AO = [0.52, 0.68, 0.84, 1];
const MARCA: C3 = [235, 200, 70];
const cl = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Color de una esquina: base × variación de la casilla × variación del vértice × sombra. */
function esquina(out: number[], o: number, c: C3, f: number, vx: number, vy: number, vz: number, var_: number): void {
  const j = 1 + (ruido(vx, vy, vz, 7) - 0.5) * var_;
  out[o] = cl(c[0] * f * j); out[o + 1] = cl(c[1] * f * j); out[o + 2] = cl(c[2] * f * j);
}

/** Malla de un bloque (bx, by en bloques; z nivel). */
export function mallarBloque(m: Mapa3, bx: number, by: number, z: number): MallaBloque {
  return mallarRegion(m, bx * TRES_B, by * TRES_B, (bx + 1) * TRES_B, (by + 1) * TRES_B, z);
}

/** Piezas por tipo de casilla (las del registro de modelos), armadas una vez por lista. */
let piezasLista: readonly PiezaMalla[] | null = null;
let piezasPorTile: (PiezaMalla[] | undefined)[] = [];
function piezasDe(lista: readonly PiezaMalla[]): (PiezaMalla[] | undefined)[] {
  if (lista === piezasLista) return piezasPorTile;
  piezasLista = lista;
  piezasPorTile = [];
  for (const p of lista) for (const t of p.tiles) (piezasPorTile[t] ??= []).push(p);
  return piezasPorTile;
}
const casilla: CasillaMalla = { m: null as unknown as Mapa3, x: 0, y: 0, z: 0, i: 0, tile: 0, mat: 0, mark: 0, piso: 0, ruido: (k) => ruido(casilla.x, casilla.y, casilla.z, k + 100), detalle: "alto" };

// --- Suelo y tapa sin damero (decisión "Vista 3D: gráficos", 2026-12-23) ---

/** El color del suelo (cara de arriba) de la casilla maciza (x, y, z) bajo un nivel abierto, o null si no es suelo. */
function sueloDe(m: Mapa3, x: number, y: number, z: number): C3 | null {
  if (!maciza(m, x, y, z) || maciza(m, x, y, z - 1)) return null;
  const W = m.w, H = m.h, i = (z * H + y) * W + x;
  const c = colorDe(m.tiles[i], m.mats[i]);
  if (z === 0) return c;
  const ia = i - W * H, ta = m.tiles[ia];
  if (ta === Tile.Farm) return colorDe(Tile.Farm, 0);
  // Muros, parte 3: bajo un suelo de losas, la junta (lo que se ve entre piedra y piedra; pisos.ts).
  const lo = ta === Tile.Open ? losaEn(m, ia) : 0;
  if (lo) return juntaDe(m.mats[ia], lo - 1);
  if (ta === Tile.Water || !m.mats[ia]) return c;
  // Bajo un árbol, una mata o un peñasco, el suelo de al lado (la cubierta del bioma).
  let ma = m.mats[ia];
  if (ta !== Tile.Open) for (const [dx, dy] of VECINOS) {
    const xx = x + dx, yy = y + dy;
    if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
    const k = ia + dy * W + dx;
    if (m.tiles[k] === Tile.Open && m.mats[k]) { ma = m.mats[k]; break; }
  }
  return colorDe(Tile.Open, ma);
}

/** Caché del suelo de la región que se malla (la casilla y su borde de una): cada suelo se calcula una vez. */
const cacheSuelo = { x0: 0, y0: 0, z: -1, ancho: 0, alto: 0, m: null as Mapa3 | null, est: new Uint8Array(0), col: new Float32Array(0) };
function prepararSuelo(m: Mapa3, x0: number, y0: number, x1: number, y1: number, z: number): void {
  const C = cacheSuelo;
  C.m = m; C.x0 = x0 - 1; C.y0 = y0 - 1; C.z = z; C.ancho = x1 - x0 + 2; C.alto = y1 - y0 + 2;
  const n = C.ancho * C.alto;
  if (C.est.length < n) { C.est = new Uint8Array(n); C.col = new Float32Array(n * 3); }
  C.est.fill(0, 0, n);
}
/** El suelo de (x, y) del nivel z desde la caché (null si no es suelo). */
function sueloEn(m: Mapa3, x: number, y: number, z: number, _x0: number, _y0: number, _z: number): C3 | null {
  const C = cacheSuelo;
  const lx = x - C.x0, ly = y - C.y0;
  if (C.m !== m || z !== C.z || lx < 0 || ly < 0 || lx >= C.ancho || ly >= C.alto) return sueloDe(m, x, y, z);
  const k = ly * C.ancho + lx;
  if (C.est[k] === 0) {
    const c = x >= 0 && y >= 0 && x < m.w && y < m.h ? sueloDe(m, x, y, z) : null;
    C.est[k] = c ? 1 : 2;
    if (c) { C.col[k * 3] = c[0]; C.col[k * 3 + 1] = c[1]; C.col[k * 3 + 2] = c[2]; }
  }
  return C.est[k] === 1 ? [C.col[k * 3], C.col[k * 3 + 1], C.col[k * 3 + 2]] : null;
}

/** Esquina (vx, vy) de una cara de suelo: promedio de los suelos que la tocan, manchas suaves, AO y un pelo de azar. */
function esquinaSuelo(out: number[], o: number, m: Mapa3, vx: number, vy: number, z: number, x0: number, y0: number, propio: C3, ao: number): void {
  let r = 0, g = 0, b = 0, n = 0;
  for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) {
    const s = sueloEn(m, vx + dx, vy + dy, z, x0, y0, z);
    if (s) { r += s[0]; g += s[1]; b += s[2]; n++; }
  }
  if (!n) { r = propio[0]; g = propio[1]; b = propio[2]; n = 1; }
  r /= n; g /= n; b /= n;
  // Pasto: manchas más secas (amarillentas) y más frescas, de varias casillas de ancho.
  if (g > r * 1.12 && g > b * 1.2) {
    const seco = manchas(vx, vy, 3) * 0.75;
    r += (r * 1.2 + 8 - r) * seco; b += (b * 0.8 - b) * seco;
  }
  const br = (0.84 + 0.26 * manchas(vx, vy, 1)) * ao * (1 + (ruido(vx, vy, z, 7) - 0.5) * 0.05);
  out[o] = cl(r * br); out[o + 1] = cl(g * br); out[o + 2] = cl(b * br);
}

const PIZARRA: C3 = [100, 97, 104];
/**
 * Esquina de la tapa del corte: pizarra tibia con un poco del color de su roca y mucho del de las menas y gemas (que
 * importan), sin promediar con las vecinas (las menas quedan nítidas), con manchas suaves continuas (sin damero).
 */
function esquinaTapa(out: number[], o: number, m: Mapa3, x: number, y: number, z: number, vx: number, vy: number): void {
  const i = (z * m.h + y) * m.w + x, t = m.tiles[i], mat = m.mats[i];
  const c = colorDe(t, mat), d = MATERIAL_DEFS[mat];
  // Muros, parte 4: la tapa de un muro levantado bajo tierra es de su piedra clara (no pizarra): se ve desde arriba.
  if (t === Tile.Rock && m.muro && esLevantado(m.muro[i])) {
    const b = colorBloque(c), br = 0.9 + 0.12 * manchas(vx, vy, 11 + z);
    out[o] = cl(b[0] * br); out[o + 1] = cl(b[1] * br); out[o + 2] = cl(b[2] * br);
    return;
  }
  // Las menas y gemas se leen nítidas; los hongos (comida) un poco; roca y tierra casi iguales (no es damero).
  const k = t === Tile.Ore || d?.kind === "mineral" || d?.kind === "gema" ? 0.62 : t === Tile.Fungus ? 0.4 : 0.1;
  const br = 0.84 + 0.2 * manchas(vx, vy, 11 + z);
  out[o] = cl((PIZARRA[0] + (c[0] - PIZARRA[0]) * k) * br);
  out[o + 1] = cl((PIZARRA[1] + (c[1] - PIZARRA[1]) * k) * br);
  out[o + 2] = cl((PIZARRA[2] + (c[2] - PIZARRA[2]) * k) * br);
}

const HIERBA = 29;
const mata = new Array<number>(9).fill(0);
/** Matas de hierba (detalle alto): 1 o 2 por casilla en la mitad del pasto, tres hojas de tres caras cada una. */
function matas(a: Armador, m: Mapa3, x: number, y: number, ia: number, Y: number, ct: C3): void {
  if (m.tiles[ia] !== Tile.Open || m.mats[ia] !== HIERBA) return;
  const r = ruido(x, y, 0, 40);
  if (r > 0.5) return;
  const n = r < 0.18 ? 2 : 1;
  for (let j = 0; j < n; j++) {
    const bx = x + 0.18 + ruido(x, y, j, 41) * 0.64, bz = y + 0.18 + ruido(x, y, j, 42) * 0.64;
    for (let h = 0; h < 3; h++) {
      const a0 = ruido(x, y, j * 3 + h, 43) * 6.283, alto = 0.1 + ruido(x, y, j * 3 + h, 44) * 0.13, w = 0.035;
      const lx = Math.cos(a0) * 0.07, lz = Math.sin(a0) * 0.07;
      const ox = bx + Math.cos(a0) * 0.05, oz = bz + Math.sin(a0) * 0.05;
      const tx = ox + lx, ty = Y + alto, tz = oz + lz;
      for (let f = 0; f < 3; f++) {
        const p = a0 + (f * 2.0944), q = a0 + ((f + 1) * 2.0944);
        const ax = ox + Math.cos(p) * w, az = oz + Math.sin(p) * w, bx2 = ox + Math.cos(q) * w, bz2 = oz + Math.sin(q) * w;
        for (let k = 0; k < 2; k++) { mata[k * 3] = ct[0] * 0.8; mata[k * 3 + 1] = ct[1] * 0.84; mata[k * 3 + 2] = ct[2] * 0.76; }
        mata[6] = cl(ct[0] * 1.18 + 14); mata[7] = cl(ct[1] * 1.12 + 10); mata[8] = cl(ct[2] * 0.85);
        // Afuera: (b − a) × (t − a) apunta hacia afuera si el giro es horario visto desde arriba.
        a.tri(bx2, Y, bz2, ax, Y, az, tx, ty, tz, mata);
      }
    }
  }
}

/**
 * Tramo 2: malla de la región [x0, x1) × [y0, y1) del nivel z (un lote de varios bloques: menos llamadas de dibujo).
 * `piezas` (del registro de modelos) dibujan las casillas que les toca en vez de la forma por defecto.
 */
export function mallarRegion(m: Mapa3, x0: number, y0: number, x1: number, y1: number, z: number, piezas: readonly PiezaMalla[] = [], detalle: Detalle = "alto"): MallaBloque {
  opaca.reset(); agua.reset(); tapa.reset(); arriba.reset();
  const W = m.w, H = m.h;
  const cs = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const Y0 = -z, Y1 = -z + 1;
  const pz = piezas.length ? piezasDe(piezas) : null;
  prepararSuelo(m, x0, y0, x1, y1, z);
  for (let y = y0; y < y1 && y < H; y++)
    for (let x = x0; x < x1 && x < W; x++) {
      const i = (z * H + y) * W + x;
      const t = m.tiles[i], mat = m.mats[i];
      const marcada = m.marks[i] !== 0;
      if (maciza(m, x, y, z)) {
        let c = colorDe(t, mat);
        // Variación por bloque solo en las paredes (la piedra cambia de bloque a bloque); arriba, el ruido suave.
        const jc = 0.95 + ruido(x, y, z, 1) * 0.1;
        c = [c[0] * jc, c[1] * jc, c[2] * jc];
        if (t === Tile.Ore && ruido(x, y, z, 2) < 0.5) c = [c[0] * 1.25, c[1] * 1.2, c[2] * 1.1];
        if (marcada) c = [c[0] * 0.6 + MARCA[0] * 0.4, c[1] * 0.6 + MARCA[1] * 0.4, c[2] * 0.6 + MARCA[2] * 0.4];
        const arribaMaciza = maciza(m, x, y, z - 1);
        // Cara de arriba con sombra de esquina (AO) según lo macizo del nivel de encima.
        const zu = z - 1;
        const aoDe = (cx: number, cy: number) => {
          const sx = cx ? 1 : -1, sy = cy ? 1 : -1;
          const a = maciza(m, x + sx, y, zu) ? 1 : 0, b = maciza(m, x, y + sy, zu) ? 1 : 0, k = maciza(m, x + sx, y + sy, zu) ? 1 : 0;
          return AO[a && b ? 0 : 3 - (a + b + k)];
        };
        if (!arribaMaciza) {
          // Arriba: el suelo del nivel de encima. Cada esquina promedia el suelo de las casillas que la comparten
          // (transición suave entre tipos de suelo, sin damero) y lleva manchas de ruido suave.
          const marcaArriba = z > 0 ? m.marks[i - W * H] !== 0 : marcada;
          const ct = sueloEn(m, x, y, z, x0, y0, z) ?? c;
          for (let k = 0; k < 4; k++) {
            const cx = k === 2 || k === 3 ? 1 : 0, cy = k === 1 || k === 2 ? 1 : 0;
            esquinaSuelo(cs, k * 3, m, x + cx, y + cy, z, x0, y0, ct, aoDe(cx, cy));
            if (marcaArriba) for (let j = 0; j < 3; j++) cs[k * 3 + j] = cs[k * 3 + j] * 0.6 + MARCA[j] * 0.4;
          }
          const dest = z === 0 ? opaca : arriba;
          dest.quad(x, Y1, y, 0, 0, 1, 1, 0, 0, 0, 1, 0, cs);
          if (detalle === "alto" && z === 1 && !marcaArriba) matas(dest, m, x, y, i - W * H, Y1, ct);
        }
        if (z > 0) {
          // Tapa del corte: piedra de tono propio (pizarra tibia) con un poco del color del material (más en las menas),
          // promediada por esquina y con manchas suaves: se lee como un plano, y lo excavado y lo abierto resaltan.
          for (let k = 0; k < 4; k++) {
            const cx = k === 2 || k === 3 ? 1 : 0, cy = k === 1 || k === 2 ? 1 : 0;
            esquinaTapa(cs, k * 3, m, x, y, z, x + cx, y + cy);
            if (marcada) for (let j = 0; j < 3; j++) cs[k * 3 + j] = cs[k * 3 + j] * 0.6 + MARCA[j] * 0.4;
          }
          tapa.quad(x, Y1, y, 0, 0, 1, 1, 0, 0, 0, 1, 0, cs);
        }
        // Lados hacia lo abierto (y en el borde del mapa: el corte de la maqueta). Abajo más oscuro y con estratos.
        const lado = (bbtt: boolean, px: number, pz: number, ux: number, uy: number, uz: number, vx: number, vy: number, vz: number, nx: number, nz: number) => {
          const f = bbtt ? [0.66, 0.66, 0.9, 0.9] : [0.66, 0.9, 0.9, 0.66];
          const vxs = [px, px + ux, px + ux + vx, px + vx], vzs = [pz, pz + uz, pz + uz + vz, pz + vz], vys = [0, uy, uy + vy, vy];
          for (let k = 0; k < 4; k++) {
            const hondo = z + 1 - vys[k];
            const estrato = 0.9 + 0.1 * Math.sin(hondo * 2.3 + manchas(vxs[k], vzs[k], 5) * 7);
            esquina(cs, k * 3, c, f[k] * estrato, vxs[k], vzs[k], hondo, 0.08);
          }
          opaca.quad(px, Y0, pz, ux, uy, uz, vx, vy, vz, nx, 0, nz, cs);
        };
        // Muros, parte 4 ("Salas bajo tierra", paredes.ts): bajo tierra, la roca viva va en facetas, el muro levantado en
        // bloques claros y lo pulido con zócalo y cornisa (y su friso si está grabado). El borde del mapa y la superficie,
        // como siempre.
        const bp = z > 0 && m.muro ? m.muro[i] : 0;
        const roca = t === Tile.Rock || t === Tile.Ore;
        const trabajada = z > 0 && roca && (esPulida(bp) || t === Tile.Rock && esLevantado(bp));
        const viva = z > 0 && roca && !trabajada;
        const alto = detalle === "alto";
        for (let k = 0; k < 4; k++) {
          const dx = k === 0 ? -1 : k === 1 ? 1 : 0, dy = k === 2 ? -1 : k === 3 ? 1 : 0;
          if (maciza(m, x + dx, y + dy, z)) continue;
          const dentro = x + dx >= 0 && y + dy >= 0 && x + dx < W && y + dy < H;
          if (dentro && (trabajada || viva)) {
            caraDe(cara, k, x, y, z);
            if (!trabajada) caraRoca(opaca, cara, c, alto);
            else if (esPulida(bp)) {
              // Esquina de afuera en la punta u = 0 / u = 1: la cara de al lado de la misma casilla también da a lo abierto.
              const ex = cara.hx, ez = cara.hz;
              caraPulida(opaca, cara, colorDe(t, mat), alto, !maciza(m, x - ex, y - ez, z), !maciza(m, x + ex, y + ez, z), esGrabada(bp));
            } else caraMuro(opaca, cara, colorDe(t, mat), alto);
            continue;
          }
          if (k === 0) lado(true, x, y, 0, 0, 1, 0, 1, 0, -1, 0);
          else if (k === 1) lado(false, x + 1, y, 0, 1, 0, 0, 0, 1, 1, 0);
          else if (k === 2) lado(false, x, y, 0, 1, 0, 1, 0, 0, 0, -1);
          else lado(true, x, y + 1, 1, 0, 0, 0, 1, 0, 0, 1);
        }
        continue;
      }
      // Lo que no tapa: suelo propio si abajo no hay macizo, y los objetos de la casilla.
      const abajo = maciza(m, x, y, z + 1);
      if (!abajo && t !== Tile.Water) {
        const c = colorDe(Tile.Open, mat);
        opaca.caja(x, Y0 - 0.12, y, x + 1, Y0, y + 1, c, 31);
      }
      const ps = pz?.[t];
      if (ps) {
        casilla.m = m; casilla.x = x; casilla.y = y; casilla.z = z; casilla.i = i; casilla.tile = t; casilla.mat = mat;
        casilla.mark = m.marks[i]; casilla.piso = Y0; casilla.detalle = detalle;
        let hecha = false;
        for (const p of ps) if (p.mallar(casilla, opaca)) { hecha = true; break; }
        if (hecha) continue;
      }
      if (t === Tile.Water) {
        const c = colorDe(Tile.Water, 0);
        const lvl = Y0 + 0.82;
        const arriba = z > 0 && m.tiles[i - W * H] === Tile.Water;
        const top = arriba ? Y1 : lvl;
        if (!arriba) {
          for (let k = 0; k < 4; k++) esquina(cs, k * 3, c, 1, x + k, y, z, 0.12);
          agua.quad(x, top, y, 0, 0, 1, 1, 0, 0, 0, 1, 0, cs);
        }
        const vecinoAbre = (xx: number, yy: number) => xx >= 0 && yy >= 0 && xx < W && yy < H ? !maciza(m, xx, yy, z) && m.tiles[(z * H + yy) * W + xx] !== Tile.Water : true;
        for (let k = 0; k < 12; k++) cs[k] = c[k % 3] * 0.8;
        const alto = top - Y0;
        if (vecinoAbre(x - 1, y)) agua.quad(x, Y0, y, 0, 0, 1, 0, alto, 0, -1, 0, 0, cs);
        if (vecinoAbre(x + 1, y)) agua.quad(x + 1, Y0, y, 0, alto, 0, 0, 0, 1, 1, 0, 0, cs);
        if (vecinoAbre(x, y - 1)) agua.quad(x, Y0, y, 0, alto, 0, 1, 0, 0, 0, 0, -1, cs);
        if (vecinoAbre(x, y + 1)) agua.quad(x, Y0, y + 1, 1, 0, 0, 0, alto, 0, 0, 0, 1, cs);
        continue;
      }
      if (t === Tile.Soil && mat === ARBOL) {
        const h = 1.4 + ruido(x, y, z, 3) * 0.9;
        const ox = x + 0.5, oz = y + 0.5;
        opaca.caja(ox - 0.12, Y0, oz - 0.12, ox + 0.12, Y0 + h * 0.55, oz + 0.12, [96, 70, 44]);
        const r = 0.42 + ruido(x, y, z, 4) * 0.12;
        opaca.caja(ox - r, Y0 + h * 0.45, oz - r, ox + r, Y0 + h, oz + r, ruido(x, y, z, 5) < 0.5 ? HOJA : HOJA_OSCURA, 31, 0.7);
        opaca.caja(ox - r * 0.6, Y0 + h, oz - r * 0.6, ox + r * 0.6, Y0 + h + 0.3, oz + r * 0.6, HOJA, 31, 0.7);
      } else if (t === Tile.Soil && mat === MATORRAL) {
        const ox = x + 0.3 + ruido(x, y, z, 3) * 0.4, oz = y + 0.3 + ruido(x, y, z, 4) * 0.4;
        opaca.caja(ox - 0.25, Y0, oz - 0.25, ox + 0.25, Y0 + 0.35, oz + 0.25, [88, 120, 60], 31, 0.7);
      } else if (t === Tile.Rock) {
        // Peñasco de la superficie: dos cajas irregulares.
        const c = colorDe(t, mat), j = 0.9 + ruido(x, y, z, 1) * 0.2;
        const cc: C3 = [c[0] * j, c[1] * j, c[2] * j];
        const h = 0.55 + ruido(x, y, z, 3) * 0.35, a = 0.06 + ruido(x, y, z, 4) * 0.08;
        opaca.caja(x + a, Y0, y + 0.1, x + 1 - a, Y0 + h, y + 0.92, cc, 31, 0.75);
        opaca.caja(x + 0.2, Y0 + h, y + 0.25 + a, x + 0.8, Y0 + h + 0.18, y + 0.8, cc, 31, 0.8);
      } else if (t === Tile.Fungus) {
        // Planta comestible: mata con frutos.
        const c = colorDe(Tile.Open, mat);
        const ox = x + 0.5, oz = y + 0.5;
        opaca.caja(ox - 0.34, Y0, oz - 0.3, ox + 0.34, Y0 + 0.42, oz + 0.3, [70, 118, 56], 31, 0.7);
        for (let k = 0; k < 3; k++) {
          const fx = ox - 0.25 + ruido(x, y, k, 8) * 0.5, fz = oz - 0.25 + ruido(x, y, k, 9) * 0.5;
          opaca.caja(fx - 0.06, Y0 + 0.4, fz - 0.06, fx + 0.06, Y0 + 0.5, fz + 0.06, c);
        }
      } else if (t === Tile.Farm) {
        for (let r = 0; r < 3; r++) {
          const zz = y + 0.2 + r * 0.3;
          opaca.caja(x + 0.1, Y0, zz, x + 0.9, Y0 + 0.12 + ruido(x, y, r, 6) * 0.12, zz + 0.12, CULTIVO, 31, 0.7);
        }
      } else if (t === Tile.Stair) {
        const c = colorDe(Tile.Rock, mat);
        for (let s = 0; s < 4; s++) opaca.caja(x + 0.1, Y0, y + s * 0.25, x + 0.9, Y0 + 0.25 * (4 - s), y + (s + 1) * 0.25, c);
      } else if (t === Tile.Hearth) {
        const c: C3 = [110, 104, 98];
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const ox = x + 0.5 + Math.cos(a) * 0.32, oz = y + 0.5 + Math.sin(a) * 0.32;
          opaca.caja(ox - 0.09, Y0, oz - 0.09, ox + 0.09, Y0 + 0.14, oz + 0.09, c);
        }
      }
    }
  return { opaca: opaca.sacar(), agua: agua.sacar(), tapa: tapa.sacar(), arriba: arriba.sacar() };
}

export const trisDe = (b: MallaBloque) => (b.opaca.idx.length + b.agua.idx.length + b.tapa.idx.length + b.arriba.idx.length) / 3;
export const bytesDe = (mm: Malla) => mm.pos.byteLength + mm.nor.byteLength + mm.col.byteLength + mm.idx.byteLength;
