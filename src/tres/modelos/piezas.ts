/**
 * Vista 3D, modelos: las piezas que se funden en la malla del terreno (`PiezaMalla` de api.ts). Cosas fijas de una
 * casilla que cambian solo cuando cambia la casilla: árboles, matorrales, peñascos, plantas comestibles de la
 * superficie, escaleras, el aro de piedras de la hoguera, el marco del bancal y las ruinas (materiales 41–48 de
 * core/materials.ts: el muro de mampuesto y los restos en el suelo: tiestos, escoria, pesas de telar, tabla de
 * muescas caída, huesos, la tumba y la ceniza). Sin three ni DOM (corre en el worker del mallado): solo cajas,
 * giradas o no, armadas con el `Armador` del motor. La variación sale de `ruido(k)` de la casilla.
 *
 * Contrato: `mallar` devuelve true cuando dibujó la casilla entera (el mallador no pone su versión por defecto); los
 * restos de ruina devuelven false porque se SUMAN al piso de siempre (el mallador pone el suelo).
 */
import type { Armador, CasillaMalla, PiezaMalla } from "./api";
import { Tile } from "../../core/map";
import { colorDe, type C3 } from "../colores";

const ARBOL = 33, MATORRAL = 34;
const BAYAS = 36, LIQUEN = 37, CARDO = 38, HONGO_LADERA = 40;
const MAMPUESTO = 41, TIESTOS = 42, ESCORIA = 43, PESAS = 44, MUESCAS = 45, HUESOS = 46, TUMBA = 47, CENIZA = 48;
/** 8e (C3/C6): marcas de garras de la bestia que hizo caer el lugar (Mat.Garras). */
const GARRAS = 49;

const cl = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
const col = (c: C3, f: number): C3 => [cl(c[0] * f), cl(c[1] * f), cl(c[2] * f)];
const cs = new Array<number>(12).fill(0);

/**
 * Caja girada `g` alrededor de Y, con la base en (cx, y0, cz): cara de arriba y cuatro lados (sin la de abajo); los
 * lados más oscuros abajo (`oscuro`). Diez triángulos. `ar` < 1 achica la cara de arriba (tronco de pirámide: copas,
 * pinos y peñascos con forma, con los mismos triángulos; "Vista 3D: gráficos", 2026-12-23).
 */
export function cajaG(a: Armador, cx: number, y0: number, cz: number, w: number, h: number, d: number, g: number, c: C3, oscuro = 0.75, ar = 1): void {
  const ex0 = Math.cos(g), ex2 = -Math.sin(g), ez0 = Math.sin(g), ez2 = Math.cos(g);
  const hw = w / 2, hd = d / 2, y1 = y0 + h;
  // Esquinas: abajo (b) y arriba (t), en el orden (-,-), (+,-), (+,+), (-,+).
  const S = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const pb: number[][] = [], pt: number[][] = [];
  for (const [sx, sz] of S) {
    pb.push([cx + ex0 * sx * hw + ez0 * sz * hd, y0, cz + ex2 * sx * hw + ez2 * sz * hd]);
    pt.push([cx + (ex0 * sx * hw + ez0 * sz * hd) * ar, y1, cz + (ex2 * sx * hw + ez2 * sz * hd) * ar]);
  }
  // Cara p0, p1, p2, p3 (p3 = p0 + (p2 − p1) en un tronco de pirámide no vale: se pasan como quad p0, u, v con
  // la normal del triángulo p0 p1 p2; el cuarto punto se corrige con el lado opuesto).
  const cara = (p0: number[], p1: number[], p2: number[], p3: number[]) => {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const L = Math.hypot(nx, ny, nz) || 1;
    const ys = [p0[1], p1[1], p2[1], p3[1]];
    for (let k = 0; k < 4; k++) {
      const f = ny / L > 0.5 ? 1 : ys[k] <= y0 + 1e-6 ? oscuro : 1;
      cs[k * 3] = cl(c[0] * f); cs[k * 3 + 1] = cl(c[1] * f); cs[k * 3 + 2] = cl(c[2] * f);
    }
    if (a.quad4) a.quad4(p0, p1, p2, p3, nx / L, ny / L, nz / L, cs);
    else a.quad(p0[0], p0[1], p0[2], ux, uy, uz, vx, vy, vz, nx / L, ny / L, nz / L, cs);
  };
  cara(pt[0], pt[3], pt[2], pt[1]); // arriba
  for (let k = 0; k < 4; k++) {
    const j = (k + 1) % 4;
    cara(pb[k], pt[k], pt[j], pb[j]);
  }
}

/** Variación de tono de una casilla. */
const vari = (c: CasillaMalla, k: number, base: C3, amp = 0.16): C3 => col(base, 1 + (c.ruido(k) - 0.5) * amp);
const alto = (c: CasillaMalla) => c.detalle === "alto";

// ------------------------------------------------------------------------------------------------ plantas

const TRONCO: C3 = [96, 70, 44], HOJA: C3 = [64, 120, 52], HOJA_OSC: C3 = [46, 96, 44], PINO: C3 = [44, 92, 60];

const arbol: PiezaMalla = {
  clave: "arbol",
  tiles: [Tile.Soil],
  mallar(c, a) {
    if (c.mat !== ARBOL) return false;
    const X = c.x + 0.5 + (c.ruido(1) - 0.5) * 0.2, Z = c.y + 0.5 + (c.ruido(2) - 0.5) * 0.2, Y = c.piso;
    const h = 1.5 + c.ruido(3) * 0.9, g = c.ruido(4) * 1.57;
    const conifera = c.ruido(5) < 0.45;
    cajaG(a, X, Y, Z, 0.2, h * 0.5, 0.2, g, TRONCO, 0.7);
    if (conifera) {
      const n = alto(c) ? 4 : 2;
      for (let j = 0; j < n; j++) {
        const f = 1 - j / n, y = Y + h * 0.32 + j * (h * 0.7 / n);
        cajaG(a, X, y, Z, 1.0 * f + 0.15, h * 0.32, 1.0 * f + 0.15, g + j * 0.4, vari(c, 10 + j, PINO), 0.7, 0.38);
      }
    } else {
      const r = 0.85 + c.ruido(6) * 0.25;
      cajaG(a, X, Y + h * 0.42, Z, r, h * 0.42, r, g, vari(c, 11, c.ruido(7) < 0.5 ? HOJA : HOJA_OSC), 0.72, 0.78);
      cajaG(a, X + 0.05, Y + h * 0.84, Z - 0.04, r * 0.7, h * 0.22, r * 0.7, g + 0.5, vari(c, 12, HOJA), 0.75, 0.6);
      if (alto(c)) {
        cajaG(a, X - r * 0.38, Y + h * 0.55, Z + 0.1, r * 0.45, h * 0.26, r * 0.45, g + 0.9, vari(c, 13, HOJA_OSC), 0.75);
        cajaG(a, X + r * 0.35, Y + h * 0.5, Z - 0.15, r * 0.4, h * 0.24, r * 0.4, g + 1.3, vari(c, 14, HOJA), 0.75);
      }
    }
    return true;
  },
};

const matorral: PiezaMalla = {
  clave: "matorral",
  tiles: [Tile.Soil],
  mallar(c, a) {
    if (c.mat !== MATORRAL) return false;
    const n = alto(c) ? 3 : 2;
    for (let j = 0; j < n; j++) {
      const X = c.x + 0.3 + c.ruido(20 + j) * 0.4, Z = c.y + 0.3 + c.ruido(30 + j) * 0.4, s = 0.32 + c.ruido(40 + j) * 0.2;
      cajaG(a, X, c.piso, Z, s, s * 0.9, s, c.ruido(50 + j) * 1.5, vari(c, 60 + j, [88, 120, 60]), 0.7);
    }
    return true;
  },
};

/** Plantas comestibles de la superficie (Tile.Fungus en z = 0): bayas, liquen, cardo dulce, hongo de ladera, setas. */
const comestible: PiezaMalla = {
  clave: "comestible",
  tiles: [Tile.Fungus],
  mallar(c, a) {
    if (c.z !== 0) return false;
    const X = c.x + 0.5, Z = c.y + 0.5, Y = c.piso;
    const fruto = colorDe(Tile.Open, c.mat);
    if (c.mat === LIQUEN) {
      for (let j = 0; j < 4; j++) cajaG(a, c.x + 0.2 + c.ruido(j) * 0.6, Y, c.y + 0.2 + c.ruido(j + 9) * 0.6, 0.3, 0.04, 0.22, c.ruido(j + 4) * 3, vari(c, j, [150, 168, 110]), 0.85);
      return true;
    }
    if (c.mat === CARDO) {
      for (let j = 0; j < (alto(c) ? 3 : 2); j++) {
        const x = c.x + 0.3 + c.ruido(j) * 0.4, z = c.y + 0.3 + c.ruido(j + 5) * 0.4, h = 0.35 + c.ruido(j + 7) * 0.2;
        cajaG(a, x, Y, z, 0.05, h, 0.05, 0, [90, 130, 70]);
        cajaG(a, x, Y + h, z, 0.13, 0.11, 0.13, c.ruido(j) * 2, vari(c, j, [176, 110, 190]), 0.8);
      }
      return true;
    }
    if (c.mat === HONGO_LADERA || c.mat === 35) {
      for (let j = 0; j < (alto(c) ? 4 : 2); j++) {
        const x = c.x + 0.25 + c.ruido(j) * 0.5, z = c.y + 0.25 + c.ruido(j + 5) * 0.5, h = 0.12 + c.ruido(j + 7) * 0.14;
        cajaG(a, x, Y, z, 0.06, h, 0.06, 0, [230, 220, 200]);
        cajaG(a, x, Y + h, z, 0.2, 0.07, 0.2, c.ruido(j) * 2, vari(c, j, c.mat === 35 ? [176, 140, 200] : [190, 140, 90]), 0.8);
      }
      return true;
    }
    // Bayas (y lo demás): la mata con sus frutos.
    cajaG(a, X, Y, Z, 0.66, 0.42, 0.58, c.ruido(1) * 1.5, vari(c, 2, [70, 118, 56]), 0.7);
    for (let j = 0; j < (alto(c) ? 5 : 3); j++) {
      const fx = X - 0.25 + c.ruido(j + 8) * 0.5, fz = Z - 0.22 + c.ruido(j + 12) * 0.44;
      cajaG(a, fx, Y + 0.38, fz, 0.1, 0.1, 0.1, 0.4, c.mat === BAYAS ? [196, 52, 70] : fruto, 0.85);
    }
    return true;
  },
};

// ------------------------------------------------------------------------------------------------ piedra

const penasco: PiezaMalla = {
  clave: "penasco",
  tiles: [Tile.Rock],
  mallar(c, a) {
    if (c.z !== 0 || c.mat === MAMPUESTO) return false;
    const base = colorDe(Tile.Rock, c.mat), g = c.ruido(4) * 1.5;
    const h = 0.5 + c.ruido(3) * 0.35;
    cajaG(a, c.x + 0.5, c.piso, c.y + 0.5, 0.86, h, 0.78, g, vari(c, 1, base), 0.72, 0.72);
    cajaG(a, c.x + 0.48 + (c.ruido(5) - 0.5) * 0.2, c.piso + h, c.y + 0.5, 0.56, 0.2, 0.5, g + 0.4, vari(c, 2, base, 0.2), 0.8, 0.55);
    if (alto(c)) cajaG(a, c.x + 0.15 + c.ruido(6) * 0.2, c.piso, c.y + 0.8, 0.26, 0.2, 0.22, g + 1.1, vari(c, 3, base, 0.25), 0.75);
    return true;
  },
};

/** El muro de mampuesto de una ruina: piedras de canto disparejas en hiladas, de todo el alto de la casilla. */
const mampuesto: PiezaMalla = {
  clave: "mampuesto",
  tiles: [Tile.Rock],
  mallar(c, a) {
    if (c.mat !== MAMPUESTO) return false;
    const base: C3 = [150, 140, 124];
    const filas = alto(c) ? 4 : 2, hy = 1 / filas;
    for (let r = 0; r < filas; r++) {
      const n = alto(c) ? (r & 1 ? 3 : 2) : 1, w = 1 / n;
      for (let j = 0; j < n; j++) {
        const k = r * 4 + j;
        const enc = 0.02 + c.ruido(k) * 0.05;
        a.caja(c.x + j * w + enc * 0.5, c.piso + r * hy, c.y + enc, c.x + (j + 1) * w - enc * 0.5, c.piso + (r + 1) * hy - 0.015, c.y + 1 - enc, vari(c, 70 + k, base, 0.3), 31, 0.78);
      }
    }
    return true;
  },
};

const escalera: PiezaMalla = {
  clave: "escalera",
  tiles: [Tile.Stair],
  mallar(c, a) {
    const base = colorDe(Tile.Rock, c.mat);
    const n = alto(c) ? 5 : 3;
    for (let s = 0; s < n; s++) a.caja(c.x + 0.1, c.piso, c.y + s / n, c.x + 0.9, c.piso + (n - s) / n, c.y + (s + 1) / n, vari(c, s, base, 0.12), 31, 0.75);
    if (alto(c)) {
      a.caja(c.x + 0.04, c.piso, c.y, c.x + 0.1, c.piso + 0.3, c.y + 1, col(base, 0.7), 31, 0.8);
      a.caja(c.x + 0.9, c.piso, c.y, c.x + 0.96, c.piso + 0.3, c.y + 1, col(base, 0.7), 31, 0.8);
    }
    return true;
  },
};

const aroHoguera: PiezaMalla = {
  clave: "aro-hoguera",
  tiles: [Tile.Hearth],
  mallar(c, a) {
    const n = alto(c) ? 8 : 6;
    for (let k = 0; k < n; k++) {
      const ang = (k / n) * Math.PI * 2 + c.ruido(1) * 0.5;
      const s = 0.15 + c.ruido(k + 2) * 0.06;
      cajaG(a, c.x + 0.5 + Math.cos(ang) * 0.34, c.piso, c.y + 0.5 + Math.sin(ang) * 0.34, s, 0.13 + c.ruido(k + 12) * 0.05, s * 0.8, -ang, vari(c, k, [118, 110, 102], 0.22), 0.7);
    }
    cajaG(a, c.x + 0.5, c.piso, c.y + 0.5, 0.5, 0.012, 0.5, 0.3, [58, 50, 44], 1);
    return true;
  },
};

const bancal: PiezaMalla = {
  clave: "bancal",
  tiles: [Tile.Farm],
  mallar(c, a) {
    // El marco del bancal (palos bajos); la cama, el cultivo y lo que falta los pone el modelo de huertos.
    const m: C3 = [120, 88, 56], e = 0.06, h = 0.09, x0 = c.x, z0 = c.y;
    a.caja(x0, c.piso, z0, x0 + 1, c.piso + h, z0 + e, vari(c, 1, m), 31, 0.75);
    a.caja(x0, c.piso, z0 + 1 - e, x0 + 1, c.piso + h, z0 + 1, vari(c, 2, m), 31, 0.75);
    if (alto(c)) {
      a.caja(x0, c.piso, z0 + e, x0 + e, c.piso + h, z0 + 1 - e, vari(c, 3, m), 31, 0.75);
      a.caja(x0 + 1 - e, c.piso, z0 + e, x0 + 1, c.piso + h, z0 + 1 - e, vari(c, 4, m), 31, 0.75);
    }
    a.caja(x0 + e, c.piso, z0 + e, x0 + 1 - e, c.piso + 0.04, z0 + 1 - e, [72, 52, 36], 1, 0.8);
    return true;
  },
};

// ------------------------------------------------------------------------------------------------ restos de ruina

const restos: PiezaMalla = {
  clave: "restos",
  tiles: [Tile.Open],
  mallar(c, a) {
    if ((c.mat < TIESTOS || c.mat > CENIZA) && c.mat !== GARRAS) return false;
    const Y = c.piso, n = alto(c) ? 1 : 0.5;
    const pon = (k: number, w: number, h: number, d: number, col3: C3, osc = 0.75) =>
      cajaG(a, c.x + 0.2 + c.ruido(k) * 0.6, Y, c.y + 0.2 + c.ruido(k + 50) * 0.6, w, h, d, c.ruido(k + 90) * 3, vari(c, k, col3, 0.25), osc);
    switch (c.mat) {
      case TIESTOS: for (let k = 0; k < 6 * n; k++) pon(k, 0.12, 0.025, 0.08, [168, 96, 62]); break;
      case ESCORIA: for (let k = 0; k < 5 * n; k++) pon(k, 0.12, 0.08, 0.1, [44, 40, 48], 0.6); break;
      case PESAS:
        for (let k = 0; k < 4 * n; k++) {
          pon(k, 0.11, 0.12, 0.05, [150, 120, 92]);
        }
        break;
      case MUESCAS:
        cajaG(a, c.x + 0.5, Y, c.y + 0.5, 0.56, 0.04, 0.24, c.ruido(1) * 2, [140, 110, 72], 0.8);
        for (let k = 0; k < 5; k++) cajaG(a, c.x + 0.32 + k * 0.08, Y + 0.04, c.y + 0.5, 0.02, 0.006, 0.16, c.ruido(1) * 2, [50, 36, 24], 1);
        break;
      case HUESOS:
        for (let k = 0; k < 3 * n + 1; k++) pon(k, 0.32, 0.04, 0.05, [230, 222, 200], 0.85);
        if (alto(c)) cajaG(a, c.x + 0.6, Y, c.y + 0.35, 0.14, 0.12, 0.16, 0.3, [222, 214, 192], 0.8);
        break;
      case TUMBA:
        cajaG(a, c.x + 0.5, Y, c.y + 0.55, 0.5, 0.12, 0.7, c.ruido(1) * 0.4, [110, 92, 70], 0.8);
        cajaG(a, c.x + 0.5, Y, c.y + 0.18, 0.34, 0.5, 0.1, c.ruido(1) * 0.4, vari(c, 2, [140, 134, 124]), 0.75);
        break;
      case GARRAS:
        // Tres surcos hondos en diagonal y un hueso largo.
        for (let k = 0; k < 3; k++) cajaG(a, c.x + 0.3 + k * 0.18, Y, c.y + 0.5, 0.05, 0.012, 0.8, 0.6, [74, 62, 50], 1);
        cajaG(a, c.x + 0.5, Y, c.y + 0.2, 0.6, 0.05, 0.06, c.ruido(3) * 0.6, [226, 216, 190], 0.85);
        if (alto(c)) cajaG(a, c.x + 0.78, Y, c.y + 0.22, 0.1, 0.08, 0.1, 0.2, [216, 206, 180], 0.85);
        break;
      case CENIZA:
        cajaG(a, c.x + 0.5, Y, c.y + 0.5, 0.8, 0.015, 0.7, c.ruido(1) * 3, [92, 88, 84], 1);
        for (let k = 0; k < 3 * n; k++) pon(k, 0.12, 0.04, 0.06, [30, 26, 24], 0.8);
        break;
    }
    return false;
  },
};

export const PIEZAS_MALLA: PiezaMalla[] = [arbol, matorral, comestible, penasco, mampuesto, escalera, aroHoguera, bancal, restos];
