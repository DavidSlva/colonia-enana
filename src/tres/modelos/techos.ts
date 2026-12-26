/**
 * Muros de verdad, parte 2 ("Casas con techo y puerta", 2026-12-26; propuesta "Muros y casas" aprobada por David):
 * el techo de cada casa entera del nivel 0 (muros.ts lee la casa de su forma: `casasArriba`), un modelo instanciado
 * aparte de los muros (que van fundidos en la malla del terreno) para poder quitarlo: una parte por estilo (Piedra
 * Viva, pasto a cuatro aguas; Asentamiento, paja a dos aguas con hastiales de barro), una llamada de dibujo por estilo
 * a la vista (y su sombra en calidad alta), sea cual sea el número de casas.
 *
 * EL TECHO QUE SE ABRE (decisión 1 de David). Con la cámara cerca (`TECHO.abre` casillas o menos; se vuelve a cerrar
 * pasadas `TECHO.cierra`, para que no parpadee en el borde) se quita el techo de la casa más cercana al punto mirado
 * (si ese punto cae en ella o a su lado), y el de la casa donde está el colono elegido, esté donde esté la cámara.
 * Abierta, se ven la tapa de los muros, el piso y quién está adentro. Nada mueve la cámara.
 *
 * La cumbrera va a lo largo del lado de la puerta (la puerta queda bajo el alero). Solo vista: no toca la partida.
 */
import * as THREE from "three";
import type { Armador, Detalle, FotoModelos, Mapa3, Modelo3D, ParteModelo } from "./api";
import { material } from "./comun";
import { lineal } from "./geo";
import { armarTecho, armarVentanasNoche, casasArriba, ESTILOS, type CasaArriba } from "./muros";
import { ventanasEncendidas } from "../aspecto";

/**
 * Distancia de la cámara (casillas) bajo la cual se abre el techo (`abre`), y sobre la cual se vuelve a cerrar
 * (`cierra`). Se pueden probar otras desde la consola con `__techos` (solo para medir; no se guardan).
 */
export const TECHO = { abre: 20, cierra: 24 };
(globalThis as { __techos?: typeof TECHO }).__techos = TECHO;
/** El punto mirado abre la casa más cercana si su centro está a lo sumo a esto (la casa y una casilla y media alrededor). */
export const TECHO_RADIO = 4;

/** Armador que junta triángulos sueltos (sin índices) con color lineal, para una geometría de three. */
class Juntador implements Armador {
  pos: number[] = [];
  col: number[] = [];
  private readonly l = [0, 0, 0];
  private v(x: number, y: number, z: number, c: readonly number[], k: number): void {
    this.pos.push(x, y, z);
    lineal([c[k], c[k + 1], c[k + 2]], this.l);
    this.col.push(Math.min(1, this.l[0]), Math.min(1, this.l[1]), Math.min(1, this.l[2]));
  }
  private t(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, c: readonly number[], ka: number, kb: number, kc: number): void {
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-7) return; // degenerado: fuera
    this.v(ax, ay, az, c, ka); this.v(bx, by, bz, c, kb); this.v(cx, cy, cz, c, kc);
  }
  quad(px: number, py: number, pz: number, ux: number, uy: number, uz: number, vx: number, vy: number, vz: number, _nx: number, _ny: number, _nz: number, c: readonly number[]): void {
    this.t(px, py, pz, px + ux, py + uy, pz + uz, px + ux + vx, py + uy + vy, pz + uz + vz, c, 0, 3, 6);
    this.t(px, py, pz, px + ux + vx, py + uy + vy, pz + uz + vz, px + vx, py + vy, pz + vz, c, 0, 6, 9);
  }
  quad4(p0: readonly number[], p1: readonly number[], p2: readonly number[], p3: readonly number[], _nx: number, _ny: number, _nz: number, c: readonly number[]): void {
    this.t(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], c, 0, 3, 6);
    this.t(p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2], c, 0, 6, 9);
  }
  tri(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, c: readonly number[]): void {
    this.t(ax, ay, az, bx, by, bz, cx, cy, cz, c, 0, 3, 6);
  }
  /** Como la caja de malla.ts (sin la cara de abajo). */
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
}

/** La geometría del techo de un estilo (centrada en el medio de la casa, piso en Y = 0). */
export function geometriaTecho(est: number, d: Detalle): THREE.BufferGeometry {
  return geometriaDe((j) => armarTecho(j, est, d));
}

/** Parte 5: las ventanas encendidas de un estilo (`arriba`: las del segundo piso de los Gremios), con la puerta al sur. */
export function geometriaVentanas(est: number, arriba: boolean, d: Detalle): THREE.BufferGeometry {
  return geometriaDe((j) => armarVentanasNoche(j, est, arriba, d));
}

function geometriaDe(armar: (j: Juntador) => void): THREE.BufferGeometry {
  const j = new Juntador();
  armar(j);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(j.pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(j.col, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

const lista: CasaArriba[] = [];
let mapaVisto: Mapa3 | null = null;
let verVisto = -1;
/** Estado del acercamiento (con su margen): true si la cámara está cerca. */
let cerca = false;

/** ¿La casilla (x, y) cae en la casa (con sus muros)? */
const enCasa = (c: CasaArriba, x: number, y: number) => x >= c.ox && x <= c.ox + 4 && y >= c.oy && y <= c.oy + 4;

/**
 * Qué casas tienen el techo abierto en esta foto (índices en `out`, a lo sumo dos): la más cercana al punto mirado con
 * la cámara cerca y la del colono elegido. Puro salvo el margen de `cerca` (exportado para probarlo).
 */
export function casasAbiertas(f: FotoModelos, casas: readonly CasaArriba[], out: number[]): number[] {
  out.length = 0;
  const cam = f.camara;
  if (!cam) cerca = false;
  else if (cam.dist <= TECHO.abre) cerca = true;
  else if (cam.dist > TECHO.cierra) cerca = false;
  if (cerca && cam) {
    let mejor = -1, md = TECHO_RADIO * TECHO_RADIO;
    for (let k = 0; k < casas.length; k++) {
      const dx = casas[k].ox + 2.5 - cam.x, dy = casas[k].oy + 2.5 - cam.y, d2 = dx * dx + dy * dy;
      if (d2 <= md) { md = d2; mejor = k; }
    }
    if (mejor >= 0) out.push(mejor);
  }
  if (f.elegido !== undefined && f.elegido !== null) {
    for (const c of f.colonos) {
      if (c.id !== f.elegido) continue;
      if (Math.round(c.z) !== 0) break;
      const x = Math.round(c.x), y = Math.round(c.y);
      for (let k = 0; k < casas.length; k++) if (enCasa(casas[k], x, y) && !out.includes(k)) out.push(k);
      break;
    }
  }
  return out;
}

const abiertas: number[] = [];

/** Parte 5: la parte de las ventanas de los muros del estilo `est` (detrás de los techos) y la del segundo piso. */
export const PARTE_VENTANAS = ESTILOS.length, PARTE_VENTANAS_ARRIBA = 2 * ESTILOS.length;
/** El giro de las ventanas (hechas con la puerta al sur) según el lado de la puerta (índice de `PUERTAS`). */
const GIRO_PUERTA = [Math.PI, 0, -Math.PI / 2, Math.PI / 2];

/** ¿Hay alguien adentro de la casa (en las 3 × 3 de adentro, nivel 0)? */
function alguienAdentro(f: FotoModelos, c: CasaArriba): boolean {
  for (const p of f.colonos) {
    if (Math.round(p.z) !== 0) continue;
    const x = Math.floor(p.x), y = Math.floor(p.y);
    if (x > c.ox && x < c.ox + 4 && y > c.oy && y < c.oy + 4) return true;
  }
  return false;
}

export const techos: Modelo3D = {
  clave: "techo",
  partes(d: Detalle): ParteModelo[] {
    const techo = ESTILOS.map((_, k) => ({ geometria: geometriaTecho(k, d), material: material("opaca"), max: 256, sombra: true, colorPorInstancia: false }));
    // Parte 5: las ventanas encendidas de noche (sin luz ni sombra: brillan solas). Solo se emiten de noche y con alguien
    // adentro: de día no suman llamadas de dibujo.
    const ventanas = ESTILOS.map((_, k) => ({ geometria: geometriaVentanas(k, false, d), material: material("brillo"), max: 256, sombra: false, colorPorInstancia: false }));
    const arriba = { geometria: geometriaVentanas(4, true, d), material: material("brillo"), max: 256, sombra: false, colorPorInstancia: false };
    return [...techo, ...ventanas, arriba];
  },
  instancias(f, emitir) {
    // Solo con el nivel de arriba a la vista (bajo el corte, lo de arriba no se dibuja).
    if (f.corte !== 0) return;
    const m = f.mapa;
    if (!m.muro) return;
    if (m !== mapaVisto || m.murosVer === undefined || m.murosVer !== verVisto) {
      casasArriba(m, lista);
      mapaVisto = m;
      verVisto = m.murosVer ?? -1;
    }
    if (!lista.length) return;
    casasAbiertas(f, lista, abiertas);
    const noche = ventanasEncendidas(f.noche);
    for (let k = 0; k < lista.length; k++) {
      const c = lista[k], abierta = abiertas.includes(k);
      if (!abierta) emitir(c.estilo, c.ox + 2.5, 0, c.oy + 2.5, c.puerta >= 2 ? Math.PI / 2 : 0);
      // Parte 5: de noche, las ventanas de la casa con alguien adentro (desde el Asentamiento).
      if (!noche || c.estilo < 1 || !alguienAdentro(f, c)) continue;
      const giro = GIRO_PUERTA[c.puerta];
      emitir(PARTE_VENTANAS + c.estilo, c.ox + 2.5, 0, c.oy + 2.5, giro);
      if (c.estilo === 4 && !abierta) emitir(PARTE_VENTANAS_ARRIBA, c.ox + 2.5, 0, c.oy + 2.5, giro);
    }
  },
};
