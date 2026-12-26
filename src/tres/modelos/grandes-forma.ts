/**
 * Peleas y monstruos, parte 2 ("Las ocho Grandes", 2026-12-26): las formas de las ocho Grandes nuevas, por piezas con
 * articulación. Cada pieza se arma con la Forja (geo.ts) y su origen es la articulación: el cuerpo que la lleva
 * (grandes-mueve.ts) la coloca y la gira. Medida "grande" (2 × 2 casillas), frente hacia +Z, la izquierda de la bestia
 * hacia +X, como `armarGrande`. `k` es lo opaco y `b` lo que brilla. Diseño propio guiado por el mito que nombra la
 * propuesta "Peleas y monstruos" (el culebrón, el camahueto, el piuchén, el zaratán, el gusano de Lambton, la tarasca,
 * el cuero del lago y el basilisco); los nombres y las reglas del juego no cambian.
 *
 * En detalle bajo (celular) los tubos llevan un lado menos y lo chico (cerdas, placas, dientes de atrás) se omite: así
 * cada Grande, con su piel y su arma, entra en el tope de `GRANDE_TRIS` sin subirlo (la prueba de modelos.test.ts).
 * El ojo del lado herido (la herida vieja de la leyenda) es una cuenca oscura con su cicatriz.
 */
import * as THREE from "three";
import type { Forja, Op } from "./geo";
import type { Cuerpo } from "../../core/criaturas/api";

const PI = Math.PI;
/** Hueso, colmillo y garra; casi negro. */
export const HUESO = 0xeadfc4, NEGRO = 0x140e0c;
const N: Op = { ao: false };

/** Lo que una pieza sabe al armarse: el lado herido (+1 izquierda, −1 derecha, 0 ninguno). */
export interface OpPieza { herido: number }
export type Pieza = (k: Forja, b: Forja, o: OpPieza) => void;

const geoDe = (tri: number[]): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(tri), 3));
  return g;
};
type Anillo = readonly [number, number, number, number, number];
interface OpTubo { vientre?: number; abierto?: boolean; fase?: number; vari?: number; /** En detalle bajo, solo el primer anillo y el último (patas finas). */ recto?: boolean }
const _a = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);
/** Tubo que pasa por anillos [x, y, z, ancho, alto], de `n` lados (dos menos en detalle bajo, nunca menos de 4). El vientre, otro color. */
export function tubo(k: Forja, A0: readonly Anillo[], n0: number, col: number, o: OpTubo = {}): void {
  const n = k.alto ? n0 : Math.max(4, n0 - 2);
  const A = !k.alto && o.recto && A0.length > 2 ? [A0[0], A0[A0.length - 1]] : A0;
  const fase = o.fase ?? 0.5;
  const an: number[][][] = [];
  for (let i = 0; i < A.length; i++) {
    const p = A[i], a = A[Math.max(0, i - 1)], c = A[Math.min(A.length - 1, i + 1)];
    _t.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize();
    _s.crossVectors(_y, _t);
    if (_s.length() < 0.05) _s.set(1, 0, 0);
    _s.normalize();
    _u.crossVectors(_t, _s);
    const r: number[][] = [];
    for (let j = 0; j < n; j++) {
      const q = ((j + fase) / n) * 2 * PI, cq = Math.cos(q) * p[3], sq = Math.sin(q) * p[4];
      r.push([p[0] + _s.x * cq + _u.x * sq, p[1] + _s.y * cq + _u.y * sq, p[2] + _s.z * cq + _u.z * sq]);
    }
    an.push(r);
  }
  const lomo: number[] = [], panza: number[] = [];
  for (let i = 0; i + 1 < an.length; i++) for (let j = 0; j < n; j++) {
    const j2 = (j + 1) % n, d = o.vientre !== undefined && Math.sin(((j + 0.5 + fase) / n) * 2 * PI) < -0.45 ? panza : lomo;
    d.push(...an[i][j], ...an[i][j2], ...an[i + 1][j2], ...an[i][j], ...an[i + 1][j2], ...an[i + 1][j]);
  }
  const tapa = (r: number[][], inv: boolean) => { for (let j = 1; j + 1 < n; j++) lomo.push(...r[0], ...(inv ? r[j + 1] : r[j]), ...(inv ? r[j] : r[j + 1])); };
  // En detalle bajo, las puntas finas (menos de 0,16 de ancho) quedan sin tapa: no se ven de lejos.
  const fina = (p: Anillo) => !k.alto && Math.max(p[3], p[4]) < 0.16;
  if (!o.abierto) { if (!fina(A[0])) tapa(an[0], true); if (!fina(A[A.length - 1])) tapa(an[an.length - 1], false); }
  k.geo(geoDe(lomo), col, { vari: o.vari ?? 0.12, ao: false });
  if (panza.length && o.vientre !== undefined) k.geo(geoDe(panza), o.vientre, { vari: 0.08, ao: false });
  void _a; void _c;
}
/** Lámina de triángulos sueltos (alas, orejas, cueros), con las dos caras (el material opaco dibuja una sola). */
export function lamina(k: Forja, P: readonly (readonly (readonly [number, number, number])[])[], col: number, o: Op = {}): void {
  const t: number[] = [];
  for (const [a, b, c] of P) t.push(...a, ...b, ...c, ...a, ...c, ...b);
  k.geo(geoDe(t), col, { vari: 0.1, ao: false, ...o });
}
const garra = (k: Forja, x: number, y: number, z: number, r: number, h: number, col = HUESO, rx = 1.75) => k.cono(r, h, col, { x, y, z, rx, lados: 4, ...N });
/** Un ojo del lado `l` (en la pieza que ya puso la cuenca): el del lado herido falta (cuenca oscura y cicatriz). */
function ojo(k: Forja, b: Forja, o: OpPieza, l: number, r: number, col: number, op: Op): void {
  if (l === o.herido) {
    k.caja(r * 2, r * 1.1, r, NEGRO, { ...op, s: undefined, ...N });
    k.caja(0.02, r * 5, 0.02, 0xe8c8b8, { x: (op.x ?? 0) + l * r, y: (op.y ?? 0) - r * 1.5, z: (op.z ?? 0) + 0.01, rz: l * 0.5, ...N });
  } else if (k.alto) b.bola(r, col, { det: 0, vari: 0, ...op, ...N });
  else b.punta(r * 1.15, col, { vari: 0, ...op, ...N }); // en el celular, un rombo (8 triángulos en vez de 20)
}

/** Las piezas de cada Grande, por nombre. `brillo`: el color de los ojos sin piel. */
export const FORMAS: Readonly<Record<Cuerpo, { brillo: number; piezas: Readonly<Record<string, Pieza>> }>> = {
  // ---------------------------------------------------------------- serpentina: el culebrón, con su crin de cerdas
  serpentina: { brillo: 0xffc23a, piezas: {
    anillo: (k) => {
      tubo(k, [[0, 0, -0.17, 0.2, 0.19], [0, 0.01, 0, 0.225, 0.215], [0, 0, 0.17, 0.2, 0.19]], 7, 0x55604a, { vientre: 0xc9b98a, abierto: true });
      // La franja oscura de cada flanco (una lámina, no una caja: son 22 anillos).
      if (k.alto) for (const l of [-1, 1]) lamina(k, [[[l * 0.228, 0.01, -0.03], [l * 0.21, -0.17, -0.03], [l * 0.21, -0.17, 0.03]], [[l * 0.228, 0.01, -0.03], [l * 0.21, -0.17, 0.03], [l * 0.228, 0.01, 0.03]]], 0x3a4334);
    },
    crin: (k) => {
      for (let j = 0; j < (k.alto ? 3 : 2); j++) for (const l of k.alto ? [-1, 0, 1] : [0]) k.cono(0.03, 0.34 - Math.abs(l) * 0.08, l ? 0x2a1c18 : 0x7a2a1e, { x: l * 0.06, y: 0.15, z: -0.12 + j * 0.16, rx: -0.95, rz: -l * 0.5, lados: 3, ...N });
    },
    cabeza: (k, b, o) => {
      tubo(k, [[0, 0.02, -0.12, 0.2, 0.18], [0, 0.08, 0.08, 0.31, 0.19], [0, 0.07, 0.3, 0.25, 0.13], [0, 0.03, 0.56, 0.13, 0.07]], 7, 0x5e6a50, { vientre: 0x7a3a34 });
      for (const l of [-1, 1]) {
        k.caja(0.13, 0.06, 0.3, 0x3c4636, { x: l * 0.18, y: 0.18, z: 0.1, rx: 0.25, rz: -l * 0.35, ...N });
        k.cono(0.05, 0.3, 0x2c2622, { x: l * 0.24, y: 0.17, z: -0.02, rx: -1.15, rz: -l * 0.4, lados: 4, ...N });
        k.cono(0.035, 0.24, HUESO, { x: l * 0.12, y: 0, z: 0.45, rx: PI - 0.12, lados: 4, ...N });
        if (k.alto) k.cono(0.02, 0.1, HUESO, { x: l * 0.18, y: -0.02, z: 0.28, rx: PI, lados: 3, ...N });
        ojo(k, b, o, l, 0.05, 0xffc23a, { x: l * 0.23, y: 0.125, z: 0.235, s: [0.6, 0.75, 1.1] });
      }
      for (let j = 0; j < (k.alto ? 4 : 2); j++) k.cono(0.035, 0.36 - j * 0.04, j & 1 ? 0x2a1c18 : 0x7a2a1e, { y: 0.2, z: 0.08 - j * 0.08, rx: -0.75 - j * 0.12, lados: 3, ...N });
    },
    quijada: (k) => {
      tubo(k, [[0, 0, -0.08, 0.2, 0.07], [0, -0.03, 0.16, 0.24, 0.07], [0, -0.02, 0.48, 0.1, 0.045]], 6, 0x4c5642, { vientre: 0xc9b98a });
      k.caja(0.26, 0.01, 0.36, 0x8a3430, { y: 0.045, z: 0.16, ...N });
      for (const l of [-1, 1]) for (let j = 0; j < (k.alto ? 3 : 1); j++) k.cono(0.018, 0.1 - j * 0.015, HUESO, { x: l * (0.09 + (2 - j) * 0.04), y: 0.02, z: 0.42 - j * 0.12, lados: 3, ...N });
    },
  } },

  // ---------------------------------------------------------------- mole: el camahueto, un cuerno que ara el suelo
  mole: { brillo: 0xff8a3a, piezas: {
    cuerpo: (k) => {
      tubo(k, [[0, 0.72, -0.92, 0.3, 0.3], [0, 0.82, -0.62, 0.5, 0.46], [0, 0.95, -0.1, 0.62, 0.58], [0, 1.12, 0.38, 0.66, 0.66], [0, 1.02, 0.74, 0.44, 0.46]], 8, 0x5c5148, { vientre: 0x41382f });
      const L = [[0, 1.68, 0.42, 0.62, 0.24], [-0.34, 1.5, 0.18, 0.44, 0.5], [0.34, 1.5, 0.2, 0.44, -0.5], [0, 1.5, -0.08, 0.56, 0.2], [-0.24, 1.32, -0.42, 0.42, 0.4], [0.26, 1.3, -0.46, 0.42, -0.4], [0, 1.2, -0.72, 0.4, 0]];
      L.forEach(([x, y, z, w, rz], j) => { if (k.alto || j % 2 === 0) k.caja(w, 0.13, 0.44, j & 1 ? 0x7c8088 : 0x686c76, { x, y: y - 0.06, z, rx: -0.42, rz: -rz, ry: x * 0.6, vari: 0.14, ...N }); });
      for (const l of [-1, 1]) k.cono(0.1, 0.42, 0x8a8e96, { x: l * 0.3, y: 1.55, z: 0.44, rx: -0.6, rz: -l * 0.5, lados: 4, ...N });
      for (let j = 0; j < (k.alto ? 5 : 3); j++) k.cono(0.09, 0.34, 0x2c241e, { x: (j - (k.alto ? 2 : 1)) * 0.17, y: 0.72, z: 0.72, rx: PI + 0.1, lados: 3, ...N }); // la barba de crin del pecho
    },
    cabeza: (k, b, o) => {
      tubo(k, [[0, 0.06, -0.12, 0.34, 0.34], [0, 0.02, 0.18, 0.31, 0.3], [0, -0.1, 0.48, 0.22, 0.2], [0, -0.17, 0.68, 0.2, 0.16]], 7, 0x51473e);
      k.cono(0.15, 0.62, 0xd9cba6, { y: 0.22, z: 0.22, rx: 0.95, lados: 6, vari: 0.05, ...N }); // el cuerno, en dos tramos que suben
      k.cono(0.085, 0.62, 0xf2e8cc, { y: 0.5, z: 0.6, rx: 0.42, lados: 6, vari: 0.04, ...N });
      if (k.alto) k.cil(0.17, 0.19, 0.1, 0x3a322b, { y: 0.2, z: 0.18, rx: 0.95, lados: 6, ...N });
      for (const l of [-1, 1]) {
        k.caja(0.2, 0.08, 0.26, 0x352d27, { x: l * 0.21, y: 0.16, z: 0.3, rx: 0.5, rz: -l * 0.4, ...N });
        k.cono(0.07, 0.3, 0x453b33, { x: l * 0.32, y: 0.12, z: -0.02, rz: -l * 1.9, lados: 4, ...N });
        k.caja(0.07, 0.07, 0.04, NEGRO, { x: l * 0.09, y: -0.18, z: 0.7, ...N });
        ojo(k, b, o, l, 0.048, 0xff8a3a, { x: l * 0.255, y: 0.075, z: 0.385, s: [0.6, 0.7, 1] });
      }
    },
    quijada: (k) => {
      tubo(k, [[0, -0.02, -0.04, 0.2, 0.09], [0, -0.05, 0.24, 0.19, 0.09], [0, -0.03, 0.44, 0.14, 0.06]], 6, 0x463c34);
      k.caja(0.24, 0.01, 0.3, 0x7a3a34, { y: 0.04, z: 0.2, ...N });
      for (const l of [-1, 1]) k.cono(0.04, 0.2, HUESO, { x: l * 0.13, y: 0, z: 0.38, rx: 0.2, rz: -l * 0.3, lados: 4, ...N });
    },
    muslo: (k) => tubo(k, [[0, 0.12, 0, 0.2, 0.24], [0, -0.12, 0.02, 0.18, 0.2], [0, -0.38, 0, 0.12, 0.13]], 6, 0x51473e),
    cana: (k) => {
      tubo(k, [[0, 0.04, 0, 0.12, 0.13], [0, -0.22, 0, 0.11, 0.12], [0, -0.32, 0.02, 0.17, 0.19]], 6, 0x463c34);
      for (const l of k.alto ? [-1, 1] : [0]) k.caja(k.alto ? 0.14 : 0.26, 0.1, 0.24, 0x1e1a18, { x: l * 0.08, y: -0.4, z: 0.07, ...N });
    },
    cola: (k) => { k.cil(0.05, 0.03, 0.6, 0x51473e, { rx: -2.6, lados: 4, ...N }); k.cono(0.1, 0.3, 0x2c241e, { y: -0.5, z: -0.3, rx: -2.8, lados: 4, ...N }); },
  } },

  // ---------------------------------------------------------------- alada: el piuchén, sierpe con alas de cuero
  alada: { brillo: 0xff4a3a, piezas: {
    cuerpo: (k) => {
      tubo(k, [[0, -0.16, -0.5, 0.13, 0.13], [0, -0.04, -0.2, 0.25, 0.27], [0, 0.1, 0.16, 0.32, 0.35], [0, 0.26, 0.42, 0.2, 0.22]], 7, 0x4a3a44, { vientre: 0xa08a78 });
      for (let j = 0; j < (k.alto ? 5 : 3); j++) k.cono(0.045, 0.24, 0x241a20, { y: 0.4 - j * 0.09 * (k.alto ? 1 : 1.6), z: 0.3 - j * 0.17 * (k.alto ? 1 : 1.6), rx: -0.9, lados: 3, ...N });
      for (const l of [-1, 1]) k.bola(0.15, 0x54424e, { x: l * 0.25, y: 0.24, z: 0.2, det: 0, ...N });
    },
    cuello: (k) => {
      tubo(k, [[0, 0, -0.06, 0.18, 0.19], [0, 0.02, 0.16, 0.13, 0.14], [0, 0, 0.36, 0.13, 0.13]], 6, 0x4a3a44, { vientre: 0xa08a78 });
      for (let j = 0; j < 2; j++) k.cono(0.04, 0.2, 0x241a20, { y: 0.13, z: 0.06 + j * 0.16, rx: -0.9, lados: 3, ...N });
    },
    cabeza: (k, b, o) => {
      tubo(k, [[0, 0.03, -0.1, 0.15, 0.15], [0, 0.05, 0.1, 0.2, 0.16], [0, 0, 0.34, 0.11, 0.08], [0, -0.05, 0.56, 0.05, 0.05]], 6, 0x5a4652, { vientre: 0x7a3434 });
      for (const l of [-1, 1]) {
        lamina(k, [[[l * 0.12, 0.12, 0], [l * 0.5, 0.52, -0.22], [l * 0.2, 0.08, -0.16]], [[l * 0.12, 0.12, 0], [l * 0.16, 0.42, 0], [l * 0.5, 0.52, -0.22]]], 0x7a4a4a); // orejas enormes
        k.caja(0.1, 0.04, 0.18, 0x2e2228, { x: l * 0.12, y: 0.13, z: 0.16, rx: 0.35, rz: -l * 0.4, ...N });
        k.cono(0.022, 0.17, HUESO, { x: l * 0.055, y: -0.05, z: 0.44, rx: PI - 0.1, lados: 3, ...N });
        if (k.alto) k.cono(0.018, 0.1, HUESO, { x: l * 0.09, y: -0.04, z: 0.28, rx: PI, lados: 3, ...N });
        ojo(k, b, o, l, 0.04, 0xff4a3a, { x: l * 0.15, y: 0.085, z: 0.215, s: [0.6, 0.8, 1] });
      }
    },
    quijada: (k) => {
      tubo(k, [[0, 0, -0.04, 0.13, 0.05], [0, -0.02, 0.2, 0.09, 0.045], [0, 0, 0.42, 0.035, 0.03]], 5, 0x43343e);
      for (const l of [-1, 1]) for (let j = 0; j < (k.alto ? 2 : 1); j++) k.cono(0.015, 0.09, HUESO, { x: l * (0.05 + j * 0.02), y: 0.02, z: 0.34 - j * 0.13, lados: 3, ...N });
    },
    // El ala izquierda (+X): el brazo y la mano con tres dedos; la derecha es la misma en espejo.
    ala: (k) => {
      k.cil(0.045, 0.065, 0.86, 0x3a2c34, { rz: -PI / 2, lados: 5, ...N });
      lamina(k, [[[0, 0, 0.02], [0.86, 0, 0.02], [0.8, -0.04, -0.72]], [[0, 0, 0.02], [0.8, -0.04, -0.72], [0.36, -0.05, -0.56]], [[0, 0, 0.02], [0.36, -0.05, -0.56], [0, 0, -0.5]]], 0x7e4646);
    },
    alaMano: (k) => {
      const D = [[1.0, 0.1, 0.1], [0.92, 0.04, -0.42], [0.5, 0, -0.86]] as const;
      for (const [x, , z] of D) k.cil(0.012, 0.035, Math.hypot(x, z), 0x3a2c34, { rz: -PI / 2, ry: Math.atan2(-z, x), lados: k.alto ? 4 : 3, ...N });
      lamina(k, [[[0, 0, 0], D[0], [0.8, 0.02, -0.12]], [[0, 0, 0], [0.8, 0.02, -0.12], D[1]], [[0, 0, 0], D[1], [0.6, -0.02, -0.5]], [[0, 0, 0], [0.6, -0.02, -0.5], D[2]], [[0, 0, 0], D[2], [0.16, -0.02, -0.62]], [[0, 0, 0], [0.16, -0.02, -0.62], [-0.06, -0.04, -0.72]]], 0x924e4a);
      k.cono(0.035, 0.2, HUESO, { y: 0.02, rx: 0.9, lados: 4, ...N });
    },
    pata: (k) => {
      tubo(k, [[0, 0.06, 0, 0.11, 0.14], [0, -0.16, 0.08, 0.08, 0.09], [0, -0.38, -0.02, 0.04, 0.045]], 5, 0x43343e);
      for (let j = -1; j <= 1; j++) garra(k, j * 0.06, -0.37, 0.02, 0.028, 0.2, 0x1c1618, 2.0);
      if (k.alto) garra(k, 0, -0.37, -0.06, 0.028, 0.14, 0x1c1618, -2.0);
    },
    cola: (k) => { tubo(k, [[0, 0, 0, 0.1, 0.1], [0, 0, -0.3, 0.07, 0.07]], 5, 0x4a3a44, { abierto: true }); if (k.alto) k.cono(0.03, 0.12, 0x241a20, { y: 0.06, z: -0.12, rx: -0.9, lados: 3, ...N }); },
    punta: (k) => lamina(k, [[[0, 0, 0], [0.2, 0.02, -0.2], [0, 0, -0.4]], [[0, 0, 0], [0, 0, -0.4], [-0.2, 0.02, -0.2]]], 0x924e4a),
  } },

  // ---------------------------------------------------------------- coraza: el zaratán, la loma que se levanta
  coraza: { brillo: 0xffd24a, piezas: {
    caparazon: (k) => {
      tubo(k, [[0, 0.1, -1.0, 0.3, 0.12], [0, 0.18, -0.72, 0.78, 0.3], [0, 0.24, -0.2, 1.02, 0.52], [0, 0.24, 0.34, 0.96, 0.5], [0, 0.18, 0.76, 0.6, 0.28]], 9, 0x6e675e, { vientre: 0x4a3f38, vari: 0.16 });
      // Lajas de roca en capas, con pasto y un arbolito: enterrada es una loma.
      const L = [[0, 0.66, 0.08, 0.7, 0.62, 0], [-0.5, 0.5, 0.3, 0.5, 0.5, 0.45], [0.52, 0.5, 0.24, 0.5, 0.5, -0.45], [-0.5, 0.48, -0.36, 0.52, 0.5, 0.4], [0.48, 0.5, -0.4, 0.52, 0.48, -0.4], [0, 0.6, -0.54, 0.56, 0.44, 0]];
      L.forEach(([x, y, z, w, d, rz], j) => {
        if (!k.alto && (j === 3 || j === 4)) return;
        k.caja(w, 0.2, d, j & 1 ? 0x857d72 : 0x776f66, { x, y: y - 0.08, z, rz: -rz, ry: j * 0.7, vari: 0.15, ...N });
        if (k.alto || j === 0) k.caja(w * 0.8, 0.05, d * 0.8, j & 1 ? 0x6f8f45 : 0x7f9f4c, { x: x + rz * 0.1, y: y + 0.12, z, rz: -rz, ry: j * 0.7, vari: 0.2, ...N });
      });
      for (let j = 0; j < (k.alto ? 7 : 3); j++) { const a = (j / (k.alto ? 7 : 3)) * 2 * PI + 0.3; k.cono(0.12, 0.34, 0x8c857b, { x: Math.cos(a) * 0.9, y: 0.22, z: Math.sin(a) * 0.82, rz: -Math.cos(a) * 1.15, rx: Math.sin(a) * 1.15, lados: k.alto ? 4 : 3, vari: 0.12, ...N }); }
      k.cil(0.035, 0.06, 0.4, 0x5e4226, { x: 0.16, y: 0.76, z: -0.18, rz: -0.15, lados: k.alto ? 5 : 3, ...N });
      if (k.alto) k.bola(0.26, 0x5d8a3c, { x: 0.22, y: 1.26, z: -0.18, s: [1, 0.85, 1], det: 0, vari: 0.15, ...N });
      else k.punta(0.3, 0x5d8a3c, { x: 0.22, y: 1.26, z: -0.18, s: [1, 0.85, 1], vari: 0.15, ...N });
      if (k.alto) k.bola(0.17, 0x6d9c46, { x: 0.02, y: 1.14, z: -0.1, det: 0, vari: 0.15, ...N });
    },
    cara: (k, b, o) => {
      tubo(k, [[0, 0, -0.1, 0.36, 0.2], [0, 0, 0.2, 0.3, 0.17], [0, -0.03, 0.32, 0.18, 0.1]], 7, 0x4e3a32);
      for (const l of [-1, 1]) {
        k.cono(0.05, 0.26, 0x7a4a38, { x: l * 0.1, y: -0.02, z: 0.3, rx: 1.9, rz: l * 0.5, lados: 4, ...N });
        if (k.alto) k.cil(0.035, 0.05, 0.26, 0x5e463c, { x: l * 0.17, y: 0.08, z: 0.16, rx: 0.4, rz: -l * 0.35, lados: 5, ...N });
        ojo(k, b, o, l, 0.075, 0xffd24a, { x: l * 0.26, y: 0.34, z: 0.27 });
        k.caja(0.17, 0.05, 0.17, 0x3a2c26, { x: l * 0.26, y: 0.375, z: 0.26, rz: -l * 0.45, rx: 0.3, ...N });
      }
      b.caja(0.2, 0.02, 0.02, 0xff7a3a, { y: -0.02, z: 0.33, vari: 0, ...N });
    },
    muslo: (k) => tubo(k, [[0, 0, 0, 0.09, 0.1], [0.24, 0.24, 0, 0.1, 0.11], [0.5, 0.36, 0, 0.07, 0.08]], 5, 0x6a4e42, { recto: true }),
    espina: (k) => { tubo(k, [[0, 0, 0, 0.075, 0.08], [0.14, -0.3, 0, 0.07, 0.07], [0.2, -0.72, 0, 0.015, 0.015]], 5, 0x4e3a32); if (k.alto) k.cono(0.04, 0.16, 0x857d72, { x: 0.06, y: -0.08, rz: -1.1, lados: 3, ...N }); },
    brazo: (k) => tubo(k, [[0, 0, 0, 0.13, 0.13], [0.16, 0.06, 0.24, 0.15, 0.15], [0.08, 0.02, 0.52, 0.11, 0.11]], 6, 0x6a4e42),
    pinza: (k) => {
      tubo(k, [[0, 0, -0.04, 0.12, 0.13], [0.06, 0.02, 0.2, 0.25, 0.25], [0.08, 0.03, 0.46, 0.2, 0.2], [0.1, 0, 0.62, 0.1, 0.12]], 6, 0x8a5a44, { vari: 0.14 });
      tubo(k, [[0.16, 0, 0.5, 0.09, 0.13], [0.24, 0, 0.8, 0.06, 0.09], [0.12, 0, 1.06, 0.01, 0.02]], 5, 0x6a4030);
      k.cono(0.07, 0.24, 0x857d72, { x: 0.12, y: 0.2, z: 0.2, rx: -0.4, lados: 4, ...N });
      if (k.alto) k.cono(0.06, 0.2, 0x857d72, { x: 0.1, y: 0.18, z: 0.4, rx: -0.2, lados: 4, ...N });
      for (let j = 0; j < (k.alto ? 3 : 1); j++) k.cono(0.03, 0.09, HUESO, { x: 0.14 + j * 0.02 - (j === 2 ? 0.04 : 0), z: 0.62 + j * 0.13, rz: PI / 2, lados: 3, ...N });
    },
    dedo: (k) => tubo(k, [[0, 0, 0, 0.08, 0.11], [-0.08, 0, 0.26, 0.06, 0.08], [0.02, 0, 0.5, 0.01, 0.02]], 5, 0x7a4c3a, { recto: true }),
  } },

  // ---------------------------------------------------------------- gusano: el de Lambton, que se enrosca y se levanta
  gusano: { brillo: 0xff6a3a, piezas: {
    anillo: (k) => {
      tubo(k, k.alto ? [[0, 0, -0.15, 0.3, 0.29], [0, 0, -0.03, 0.36, 0.35], [0, 0, 0.05, 0.36, 0.35], [0, 0, 0.15, 0.3, 0.29]] : [[0, 0, -0.15, 0.3, 0.29], [0, 0, 0, 0.36, 0.35], [0, 0, 0.15, 0.3, 0.29]], 8, 0x8a6256, { vientre: 0xc79a84, abierto: true, vari: 0.1 });
      if (k.alto) for (const l of [-1, 1]) k.caja(0.025, 0.07, 0.07, 0x2a1a18, { x: l * 0.355, y: 0, z: 0.01, ry: 0.1, ...N }); // el agujero de cada lado
      k.cono(0.05, 0.16, 0x5a3a34, { y: 0.32, rx: -0.6, lados: k.alto ? 4 : 3, ...N });
    },
    cuello: (k, b) => {
      tubo(k, [[0, 0, -0.14, 0.32, 0.31], [0, 0, 0.1, 0.4, 0.39], [0, 0, 0.26, 0.38, 0.37]], 8, 0x7a5248, { vientre: 0xc79a84, abierto: true });
      k.cil(0.33, 0.33, 0.02, 0x3a1614, { z: 0.12, rx: PI / 2, lados: 8, ...N });
      b.cil(0.15, 0.15, 0.02, 0xff6a3a, { z: 0.135, rx: PI / 2, lados: 7, vari: 0, ...N });
      for (let q = 0; q < (k.alto ? 2 : 1); q++) { const n = q ? 7 : k.alto ? 9 : 7; for (let j = 0; j < n; j++) { const a = ((j + q / 2) / n) * 2 * PI, r = q ? 0.18 : 0.29; k.cono(0.035, q ? 0.14 : 0.2, HUESO, { x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0.13 + (q ? 0 : 0.06), rx: PI / 2, lados: 3, ...N }); } }
    },
    // Cinco labios que se abren como una flor: el origen es la bisagra; el labio sale hacia +Z y mira hacia adentro (−Y).
    labio: (k) => {
      tubo(k, [[0, 0, 0, 0.23, 0.05], [0, 0.03, 0.2, 0.2, 0.05], [0, -0.06, 0.42, 0.03, 0.02]], 6, 0x6a443c, { vientre: 0xb0483e });
      k.cono(0.035, 0.16, HUESO, { y: -0.05, z: 0.4, rx: PI / 2 + 0.5, lados: 4, ...N });
      if (k.alto) for (const l of [-1, 1]) k.cono(0.025, 0.12, HUESO, { x: l * 0.09, y: -0.02, z: 0.26, rx: PI - 0.5, lados: 3, ...N });
    },
    cola: (k) => tubo(k, [[0, 0, 0.12, 0.28, 0.27], [0, 0, -0.2, 0.18, 0.17], [0, 0.04, -0.55, 0.03, 0.03]], 7, 0x7a5248, { vientre: 0xc79a84 }),
  } },

  // ---------------------------------------------------------------- seis patas: la tarasca, garras de oso y caparazón
  seis_patas: { brillo: 0x9aff6a, piezas: {
    cuerpo: (k) => {
      tubo(k, [[0, 0.02, -0.92, 0.2, 0.2], [0, 0.06, -0.55, 0.38, 0.34], [0, 0.1, 0, 0.44, 0.4], [0, 0.16, 0.5, 0.42, 0.42], [0, 0.22, 0.8, 0.26, 0.28]], 8, 0x4e5a4a, { vientre: 0x9a8a62 });
      const n = k.alto ? 5 : 3;
      for (let j = 0; j < n; j++) {
        const z = 0.56 - j * (k.alto ? 0.32 : 0.55), s = 1 - Math.abs(j - 1.2) * 0.13;
        k.caja(0.62 * s, 0.09, k.alto ? 0.36 : 0.56, j & 1 ? 0x5a4a38 : 0x6a5842, { y: 0.44 * s + 0.02, z, rx: -0.2, vari: 0.12, ...N });
        k.cono(0.1, 0.42 * s, 0xb0a27e, { y: 0.52 * s, z: z - 0.04, rx: -0.5, lados: 4, ...N });
        if (k.alto) for (const l of [-1, 1]) k.cono(0.075, 0.3 * s, 0xb0a27e, { x: l * 0.3 * s, y: 0.42 * s, z: z - 0.02, rx: -0.4, rz: -l * 0.8, lados: 4, ...N });
      }
    },
    cuello: (k) => {
      tubo(k, [[0, 0, -0.06, 0.24, 0.26], [0, 0, 0.24, 0.18, 0.2], [0, 0, 0.46, 0.16, 0.17]], 7, 0x4e5a4a, { vientre: 0x9a8a62 });
      for (let j = 0; j < (k.alto ? 3 : 1); j++) for (const l of [-1, 1]) k.cono(0.06, 0.3, 0x6a3a22, { x: l * 0.07, y: 0.12, z: j * 0.17, rx: -0.9, rz: -l * 0.7, lados: 3, ...N });
    },
    cabeza: (k, b, o) => {
      tubo(k, [[0, 0.03, -0.1, 0.19, 0.18], [0, 0.05, 0.1, 0.23, 0.18], [0, 0, 0.36, 0.14, 0.11], [0, -0.02, 0.54, 0.12, 0.09]], 7, 0x586654, { vientre: 0x7a3434 });
      for (const l of [-1, 1]) {
        for (let j = 0; j < (k.alto ? 3 : 1); j++) k.cono(0.07, 0.36 - j * 0.05, j & 1 ? 0x7a4426 : 0x5e3420, { x: l * 0.14, y: 0.12 - j * 0.12, z: -0.06, rx: -1.0, rz: -l * (0.6 + j * 0.5), lados: 3, ...N });
        k.caja(0.12, 0.05, 0.2, 0x3a4436, { x: l * 0.13, y: 0.155, z: 0.19, rx: 0.4, rz: -l * 0.4, ...N });
        k.cono(0.028, 0.18, HUESO, { x: l * 0.08, y: -0.07, z: 0.46, rx: PI - 0.1, lados: 4, ...N });
        if (k.alto) k.cono(0.02, 0.09, HUESO, { x: l * 0.11, y: -0.06, z: 0.3, rx: PI, lados: 3, ...N });
        ojo(k, b, o, l, 0.042, 0x9aff6a, { x: l * 0.17, y: 0.095, z: 0.245, s: [0.6, 0.75, 1] });
      }
      k.caja(0.12, 0.05, 0.05, 0x1c1814, { y: 0.03, z: 0.54, ...N });
    },
    quijada: (k) => {
      tubo(k, [[0, 0, -0.04, 0.16, 0.06], [0, -0.02, 0.24, 0.12, 0.055], [0, 0, 0.44, 0.08, 0.04]], 6, 0x465242, { vientre: 0x9a8a62 });
      k.caja(0.16, 0.01, 0.3, 0x8a3430, { y: 0.04, z: 0.16, ...N });
      for (const l of [-1, 1]) for (let j = 0; j < (k.alto ? 2 : 1); j++) k.cono(0.022, 0.13 - j * 0.04, HUESO, { x: l * (0.06 + j * 0.03), y: 0.02, z: 0.38 - j * 0.14, lados: 3, ...N });
    },
    muslo: (k) => tubo(k, [[0, 0.06, 0, 0.13, 0.17], [0.05, -0.12, 0.05, 0.12, 0.14], [0.08, -0.34, 0.02, 0.075, 0.085]], 6, 0x465242, { recto: true }),
    zarpa: (k) => {
      tubo(k, [[0, 0.04, 0, 0.075, 0.08], [0, -0.2, -0.02, 0.06, 0.065], [0, -0.32, 0.06, 0.12, 0.08]], 6, 0x3c463a, { recto: true });
      for (const j of k.alto ? [-1, 0, 1] : [-1, 1]) garra(k, j * 0.075, -0.34, 0.12, 0.032, 0.17, HUESO, 1.9);
    },
    cola: (k) => { tubo(k, [[0, 0, 0.02, 0.15, 0.15], [0, 0, -0.3, 0.11, 0.11]], 6, 0x4e5a4a, { vientre: 0x9a8a62, abierto: true }); if (k.alto) k.cono(0.05, 0.18, 0xb0a27e, { y: 0.1, z: -0.12, rx: -0.6, lados: 3, ...N }); },
    aguijon: (k) => { k.bola(0.13, 0x6a5842, { z: -0.08, s: [1, 1, 1.3], det: 0, ...N }); k.cono(0.06, 0.34, 0x1c1814, { z: -0.18, rx: -1.9, lados: 4, ...N }); },
  } },

  // ---------------------------------------------------------------- raigambre: el cuero del lago hecho raíz
  raigambre: { brillo: 0x7affc0, piezas: {
    masa: (k, b, o) => {
      tubo(k, [[0, 0, 0, 0.52, 0.5], [0, 0.34, 0, 0.5, 0.48], [0.02, 0.78, -0.04, 0.34, 0.34], [0.02, 1.16, 0.02, 0.36, 0.32], [0, 1.44, 0.1, 0.12, 0.12]], 7, 0x5a4632, { vari: 0.18 });
      const nr = k.alto ? 7 : 4;
      for (let j = 0; j < nr; j++) { const a = (j / nr) * 2 * PI; k.cil(0.03, 0.075, 1.0, j & 1 ? 0x48371f : 0x6b5236, { x: Math.cos(a) * 0.45, y: 0.05, z: Math.sin(a) * 0.43, rz: Math.cos(a) * 0.2, rx: -Math.sin(a) * 0.2, lados: k.alto ? 4 : 3, vari: 0.12, ...N }); }
      for (let j = 0; j < (k.alto ? 5 : 3); j++) { const a = -0.5 + j * (k.alto ? 1.05 : 2.1); k.cono(0.05, 0.56 - (j & 1) * 0.16, 0x48371f, { x: Math.sin(a) * 0.2, y: 1.28, z: -0.06 + Math.cos(a) * 0.06, rz: -Math.sin(a) * 0.7, rx: -0.2, lados: k.alto ? 4 : 3, ...N }); }
      k.bola(0.24, 0x5f7a3a, { x: -0.18, y: 1.24, z: -0.16, s: [1.1, 0.5, 1], det: 0, ...N });
      for (const l of [-1, 1]) {
        ojo(k, b, o, l, 0.06, 0x7affc0, { x: l * 0.15, y: 1.16, z: 0.3, s: [1, 0.65, 0.6] });
        k.caja(0.22, 0.09, 0.14, 0x33261a, { x: l * 0.15, y: 1.215, z: 0.3, rz: -l * 0.45, rx: 0.3, ...N });
      }
      tubo(k, [[0, 0.86, 0.26, 0.2, 0.12], [0, 0.5, 0.4, 0.26, 0.14], [0, 0.18, 0.44, 0.22, 0.12]], 6, 0x4e3c28, { vari: 0.16 });
    },
    boca: (k, b) => {
      b.caja(0.17, 0.36, 0.02, 0x17614a, { y: -0.18, z: 0.02, vari: 0, ...N });
      for (const l of [-1, 1]) k.caja(0.09, 0.46, 0.1, 0x33261a, { x: l * 0.13, y: -0.23, z: 0, rz: l * 0.06, ...N });
      for (const l of [-1, 1]) for (let j = 0; j < (k.alto ? 4 : 2); j++) k.cono(0.04, 0.17, HUESO, { x: l * 0.13, y: 0.15 - j * (k.alto ? 0.1 : 0.2), z: 0.06, rz: l * (PI / 2 + 0.2), ry: l * -0.3, lados: 3, ...N });
    },
    raiz: (k) => {
      tubo(k, [[0, 0, 0, 0.11, 0.1], [0, 0.02, 0.26, 0.09, 0.085], [0, 0, 0.5, 0.075, 0.07]], 5, 0x5e4830, { abierto: true, vari: 0.16 });
      if (k.alto) { k.cono(0.03, 0.13, 0x48371f, { x: 0.07, z: 0.2, rz: -1.2, lados: 3, ...N }); k.cono(0.03, 0.12, 0x48371f, { x: -0.06, z: 0.36, rz: 1.3, lados: 3, ...N }); }
    },
    punta: (k) => tubo(k, [[0, 0, 0, 0.08, 0.075], [0, 0, 0.3, 0.05, 0.05], [0, -0.1, 0.56, 0.008, 0.008]], 5, 0x48371f),
    // El faldón de cuero con ojos en el borde.
    faldon: (k, b) => {
      lamina(k, [[[-0.26, 0, 0], [0.26, 0, 0], [0.36, -0.06, 0.42]], [[-0.26, 0, 0], [0.36, -0.06, 0.42], [-0.36, -0.06, 0.42]], [[-0.36, -0.06, 0.42], [0.36, -0.06, 0.42], [0, -0.1, 0.66]]], 0x7a5a44);
      // Un ojo en la punta (en alto; en el celular los de la masa bastan) y las garras del borde.
      if (k.alto) b.bola(0.032, 0x7affc0, { x: 0, y: 0, z: 0.54, s: [1, 0.7, 1], det: 0, vari: 0, ...N });
      for (const l of k.alto ? [-1, 0, 1] : [0]) garra(k, l * 0.3, -0.05, l ? 0.44 : 0.64, 0.03, 0.14, HUESO, 2.0);
    },
  } },

  // ---------------------------------------------------------------- cresta: el basilisco, que abre la cresta y mira
  cresta: { brillo: 0xffe04a, piezas: {
    torso: (k) => {
      tubo(k, [[0, 0, -0.16, 0.28, 0.3], [0, 0.26, 0, 0.33, 0.34], [0, 0.62, 0.16, 0.27, 0.28], [0, 0.86, 0.2, 0.17, 0.18]], 7, 0x2f463f, { vientre: 0x9c8a5c });
      for (let j = 0; j < (k.alto ? 4 : 2); j++) k.caja(0.34 - j * 0.04, 0.05, 0.05, 0x9c8a5c, { y: 0.1 + j * (k.alto ? 0.18 : 0.36), z: 0.31 - Math.abs(j - 1) * 0.02, ...N });
    },
    cabeza: (k, b, o) => {
      tubo(k, [[0, 0.04, -0.12, 0.17, 0.17], [0, 0.08, 0.08, 0.21, 0.17], [0, 0.03, 0.32, 0.12, 0.09], [0, -0.07, 0.5, 0.04, 0.05]], 7, 0x37524a, { vientre: 0x8a3430 });
      for (const l of [-1, 1]) {
        k.caja(0.12, 0.05, 0.2, 0x16241f, { x: l * 0.12, y: 0.185, z: 0.13, rx: 0.4, rz: -l * 0.45, ...N });
        ojo(k, b, o, l, 0.06, 0xffe04a, { x: l * 0.155, y: 0.11, z: 0.17, s: [0.6, 0.9, 1] });
        if (l !== o.herido) k.caja(0.012, 0.09, 0.02, NEGRO, { x: l * 0.193, y: 0.066, z: 0.185, ...N }); // la pupila de rendija
      }
    },
    quijada: (k) => {
      tubo(k, [[0, 0, -0.04, 0.13, 0.05], [0, -0.03, 0.2, 0.09, 0.045], [0, 0, 0.38, 0.03, 0.03]], 6, 0x2f463f, { vientre: 0x9c8a5c });
      k.caja(0.12, 0.01, 0.24, 0x9a3a34, { y: 0.035, z: 0.14, ...N });
      for (const l of [-1, 1]) k.bola(0.07, 0xc23a2c, { x: l * 0.06, y: -0.12, z: 0.1, s: [0.6, 1.5, 0.8], det: 0, ...N });
    },
    // Una varilla de la cresta con su paño hasta la siguiente (el origen es la nuca).
    varilla: (k) => {
      k.cono(0.04, 1.2, 0xe8d9a8, { lados: k.alto ? 4 : 3, ...N });
      lamina(k, [[[0, 0.05, 0], [0, 0.98, 0], [0.36, 0.8, 0]], [[0, 0.05, 0], [0.36, 0.8, 0], [0.12, 0.05, 0]]], 0xa8301f);
      if (k.alto) lamina(k, [[[0, 0.5, 0.006], [0, 0.72, 0.006], [0.26, 0.6, 0.006]]], 0xffc04a);
    },
    muslo: (k) => tubo(k, [[0, 0.08, -0.02, 0.15, 0.2], [0.02, -0.14, 0.1, 0.13, 0.16], [0, -0.36, 0.06, 0.07, 0.08]], 6, 0x2a3f39),
    pie: (k) => {
      tubo(k, [[0, 0.04, 0, 0.07, 0.075], [0, -0.2, -0.1, 0.05, 0.055], [0, -0.36, -0.02, 0.07, 0.05]], 5, 0x22342f);
      for (let j = -1; j <= 1; j++) { if (k.alto) k.cil(0.03, 0.04, 0.22, 0x22342f, { x: j * 0.03, y: -0.36, rx: 1.55, ry: j * 0.45, lados: 4, ...N }); garra(k, j * 0.13, -0.36, 0.18, 0.03, 0.13, HUESO, 1.9); }
    },
    brazo: (k) => {
      tubo(k, [[0, 0, 0, 0.07, 0.07], [0.03, -0.18, 0.08, 0.05, 0.05], [0, -0.26, 0.28, 0.04, 0.04]], 5, 0x2f463f);
      for (let j = -1; j <= 1; j++) if (k.alto || j !== 0) garra(k, j * 0.035, -0.26, 0.28, 0.02, 0.13, HUESO, 1.7);
    },
    cola: (k) => { tubo(k, [[0, 0, 0.03, 0.15, 0.15], [0, 0, -0.32, 0.11, 0.11]], 6, 0x2f463f, { vientre: 0x9c8a5c, abierto: true }); if (k.alto) k.cono(0.04, 0.17, 0xa8301f, { y: 0.1, z: -0.14, rx: -0.6, lados: 3, ...N }); },
  } },
};
