/**
 * Vista 3D, modelos: la forja de geometrías low-poly (con three). Cada modelo se arma con primitivas chicas (caja,
 * cilindro, cono, bola, aro, losa) puestas con su posición, giro y escala, y sale en UNA geometría sin índices (caras
 * planas: se lee mejor de lejos y cuesta lo mismo), con color por vértice:
 *  - el color base (sRGB 0..255 o 0xRRGGBB, como el arte 2D) se pasa a lineal aquí, así el material de three no
 *    necesita trucos;
 *  - cada cara varía un poco su tono (azar fijo por modelo y por cara: nada de texturas, y dos tiestos no son iguales);
 *  - lo que toca el piso se oscurece (sombra de contacto barata, AO falso), salvo en lo que brilla.
 * Detalle "alto" (PC) y "bajo"/"minimo" (celular): menos lados en lo redondo y sin las piezas marcadas `soloAlto`.
 */
import * as THREE from "three";
import type { Detalle } from "./api";

/** Color: 0xRRGGBB o [r, g, b] en 0..255 (sRGB). */
export type Col = number | readonly [number, number, number];

export interface Op {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  /** Escala (uniforme o por eje), después de armar la primitiva. */
  s?: number | readonly [number, number, number];
  /** Variación de tono por cara (0..1). Por defecto 0.08. */
  vari?: number;
  /** Oscurecer lo que toca el piso. Por defecto true (false en lo que brilla). */
  ao?: boolean;
  /** Solo en detalle alto. */
  soloAlto?: boolean;
  /** Lados de lo redondo (por defecto 8 en alto, 5 en bajo). */
  lados?: number;
  /** Cilindro sin tapas (lo que queda tapado por otra parte: mangas, perneras, cintos). */
  abierto?: boolean;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _c = new THREE.Color();

/** Azar fijo 0..1 por (a, b). */
export function azar(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return ((h >>> 0) & 0xffff) / 0xffff;
}

/** sRGB 0..255 → lineal 0..1 en `out` (r, g, b). */
export function lineal(c: Col, out: number[] = [0, 0, 0]): number[] {
  if (typeof c === "number") _c.setHex(c, THREE.SRGBColorSpace);
  else _c.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);
  out[0] = _c.r;
  out[1] = _c.g;
  out[2] = _c.b;
  return out;
}

/** Mezcla dos colores sRGB (t = 0 → a, 1 → b), en 0xRRGGBB. */
export function mezcla(a: number, b: number, t: number): number {
  const r = ((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t;
  const g = ((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t;
  const bl = (a & 255) * (1 - t) + (b & 255) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}

/** [r, g, b] 0..255 → 0xRRGGBB. */
export const hexDe = (c: readonly number[]): number => (Math.round(c[0]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[2]);
/** Multiplica un color 0xRRGGBB (oscurece o aclara, con tope). */
export function tono(c: number, f: number): number {
  const k = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return (k((c >> 16) & 255) << 16) | (k((c >> 8) & 255) << 8) | k(c & 255);
}

/** Arma una geometría a partir de primitivas. */
export class Forja {
  readonly alto: boolean;
  private pos: number[] = [];
  private col: number[] = [];
  private caras = 0;
  private readonly semilla: number;
  private readonly lin = [0, 0, 0];

  constructor(detalle: Detalle, semilla = 1) {
    this.alto = detalle === "alto";
    this.semilla = semilla;
  }

  lados(op?: Op): number {
    return op?.lados ?? (this.alto ? 8 : 5);
  }

  /** Caja con la base en (x, y, z) (centrada en X y Z). */
  caja(w: number, h: number, d: number, c: Col, op?: Op): this {
    if (op?.soloAlto && !this.alto) return this;
    return this.geo(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), c, op);
  }
  /** Cilindro (o tronco de cono) con la base en (x, y, z). */
  cil(rArriba: number, rAbajo: number, h: number, c: Col, op?: Op): this {
    if (op?.soloAlto && !this.alto) return this;
    return this.geo(new THREE.CylinderGeometry(rArriba, rAbajo, h, this.lados(op), 1, op?.abierto ?? false).translate(0, h / 2, 0), c, op);
  }
  /**
   * Torno: el perfil [radio, alto] de abajo arriba girado alrededor de Y, sin tapas (troncos, cuellos, capuchas).
   * Triángulos: lados × (puntos − 1) × 2. Con lados = n, phi = 0 cae en +Z (una arista al frente; ry = π/n pone una cara).
   */
  torno(perfil: readonly (readonly [number, number])[], c: Col, op?: Op): this {
    if (op?.soloAlto && !this.alto) return this;
    return this.geo(new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), this.lados(op)), c, op);
  }
  /**
   * Globo de `u` × `v` (cabezas y casquetes; menos caras que el icosaedro a igual redondez). `hasta` < π corta un
   * casquete desde arriba. Triángulos: u × (2v − 2) entero, u × (2v − 1) casquete.
   */
  globo(r: number, c: Col, op?: Op & { u?: number; v?: number; hasta?: number }): this {
    if (op?.soloAlto && !this.alto) return this;
    return this.geo(new THREE.SphereGeometry(r, op?.u ?? (this.alto ? 10 : 6), op?.v ?? (this.alto ? 6 : 4), 0, Math.PI * 2, 0, op?.hasta ?? Math.PI), c, op);
  }
  /** Placa vertical de w × h que mira a +Z (dos triángulos: ojos, cejas, hebillas), centrada en (x, y, z). */
  placa(w: number, h: number, c: Col, op?: Op): this {
    if (op?.soloAlto && !this.alto) return this;
    return this.geo(new THREE.PlaneGeometry(w, h), c, op);
  }
  /** Cono con la base en (x, y, z). */
  cono(r: number, h: number, c: Col, op?: Op): this {
    if (op?.soloAlto && !this.alto) return this;
    return this.geo(new THREE.ConeGeometry(r, h, this.lados(op), 1).translate(0, h / 2, 0), c, op);
  }
  /** Bola (icosaedro: 80 caras en alto, 20 en bajo), centrada en (x, y, z). */
  bola(r: number, c: Col, op?: Op & { det?: number }): this {
    if (op?.soloAlto && !this.alto) return this;
    return this.geo(new THREE.IcosahedronGeometry(r, op?.det ?? (this.alto ? 1 : 0)), c, op);
  }
  /** Aro acostado (en el plano XZ), centrado en (x, y, z). `arco` < 2π para un trozo. */
  aro(r: number, tubo: number, c: Col, op?: Op & { arco?: number }): this {
    if (op?.soloAlto && !this.alto) return this;
    const g = new THREE.TorusGeometry(r, tubo, this.alto ? 4 : 3, Math.max(5, this.lados(op) + 2), op?.arco ?? Math.PI * 2).rotateX(-Math.PI / 2);
    return this.geo(g, c, op);
  }
  /** Lámina horizontal de w × d (dos triángulos que miran arriba), a la altura y. */
  losa(w: number, d: number, c: Col, op?: Op): this {
    if (op?.soloAlto && !this.alto) return this;
    return this.geo(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), c, op);
  }
  /** Octaedro (chispas, destellos, gemas), centrado. */
  punta(r: number, c: Col, op?: Op): this {
    if (op?.soloAlto && !this.alto) return this;
    return this.geo(new THREE.OctahedronGeometry(r, 0), c, op);
  }
  /** Cualquier geometría de three (se descarta después). */
  geo(g0: THREE.BufferGeometry, c: Col, op?: Op): this {
    if (op?.soloAlto && !this.alto) return this;
    const g = g0.index ? g0.toNonIndexed() : g0;
    _e.set(op?.rx ?? 0, op?.ry ?? 0, op?.rz ?? 0, "YXZ");
    _q.setFromEuler(_e);
    _p.set(op?.x ?? 0, op?.y ?? 0, op?.z ?? 0);
    const s = op?.s ?? 1;
    if (typeof s === "number") _s.set(s, s, s);
    else _s.set(s[0], s[1], s[2]);
    _m.compose(_p, _q, _s);
    g.applyMatrix4(_m);
    const P = g.getAttribute("position").array as ArrayLike<number>;
    lineal(c, this.lin);
    const vari = op?.vari ?? 0.08, ao = op?.ao ?? true;
    for (let v = 0; v < P.length; v += 9) {
      const j = 1 + (azar(this.semilla, this.caras++) - 0.5) * 2 * vari;
      for (let k = 0; k < 9; k += 3) {
        const y = P[v + k + 1];
        const f = j * (ao ? 0.62 + 0.38 * Math.min(1, Math.max(0, y / 0.3)) : 1);
        this.pos.push(P[v + k], y, P[v + k + 2]);
        this.col.push(Math.min(1, this.lin[0] * f), Math.min(1, this.lin[1] * f), Math.min(1, this.lin[2] * f));
      }
    }
    g.dispose();
    if (g !== g0) g0.dispose();
    return this;
  }

  get tris(): number {
    return this.pos.length / 9;
  }

  /** La geometría armada (posición, normal plana y color lineal). Vacía si no se puso nada. */
  hacer(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

/** Triángulos de una geometría (con o sin índices). */
export function trisDe(g: THREE.BufferGeometry): number {
  return g.index ? g.index.count / 3 : g.getAttribute("position").count / 3;
}

/** Atajo: arma una geometría con una función. */
export function forjar(detalle: Detalle, semilla: number, f: (k: Forja) => void): THREE.BufferGeometry {
  const k = new Forja(detalle, semilla);
  f(k);
  return k.hacer();
}
