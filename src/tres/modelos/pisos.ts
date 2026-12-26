/**
 * Muros de verdad, parte 3: "Pisos y caminos" (2026-12-26; propuesta "Muros y casas" aprobada por David, decisión en
 * docs/decisiones.md). El suelo de losas (`Construir.losas`) deja de ser cuatro piedras de uno de 8 tonos fijos (un
 * modelo instanciado del nivel del corte) y pasa a la malla del terreno, con el color real de su piedra (caliza
 * clara, granito gris, arenisca dorada, basalto negro…: `colorDe` del material de la casilla, que la losa pone con
 * `setMat`) y el corte de su era:
 *  - Piedra Viva: lajas sueltas, cuatro por casilla, giradas en cuartos y un poco más; en la orilla falta alguna.
 *  - Asentamiento y Bronce: losas en tres cortes distintos, traspuestos al azar por casilla.
 *  - Hierro en adelante: adoquín en hiladas corridas, con cordón más claro en los lados que dan a suelo sin losas.
 *
 * Llega por `Mapa3.muro` (en una casilla abierta, TRES_LOSA + la era; core/protocol.ts) y corre en el worker del
 * mallado: 0 llamadas de dibujo (el modelo instanciado `losa` de construir.ts queda solo para cuando no hay ese dato).
 * La junta es el suelo de debajo, que la malla oscurece bajo una losa (`juntaDe`, malla.ts): no cuesta triángulos.
 *
 * COSTO por casilla (triángulos). Alto: lajas 40, losas 30, adoquín 20 + 10 por cordón (cajas con lados). Bajo y
 * mínimo (celular): solo las caras de arriba: lajas 8, losas 6, adoquín 14 + 4 por cordón (antes, 40 la losa
 * instanciada en bajo).
 */
import type { Armador, CasillaMalla, Mapa3, PiezaMalla } from "./api";
import { Tile } from "../../core/map";
import { TRES_ERA, TRES_LOSA } from "../../core/protocol";
import { MATERIAL_DEFS } from "../../core/materials";
import { colorDe, type C3 } from "../colores";
import { cajaG } from "./piezas";

/** El corte de una losa por su era. */
export const enum Corte { Lajas = 0, Losas = 1, Adoquin = 2 }
export const corteDeEra = (era: number): Corte => (era <= 0 ? Corte.Lajas : era <= 2 ? Corte.Losas : Corte.Adoquin);

/** ¿La casilla i es un suelo de losas? Devuelve 1 + la era, o 0. */
export function losaEn(m: Mapa3, i: number): number {
  const v = m.muro ? m.muro[i] : 0;
  // Muros, parte 4: el bit TRES_MARCO (la boca de una sala) puede ir encima; la era va en los seis bits de abajo.
  return v >= TRES_LOSA && m.tiles[i] === Tile.Open ? 1 + (v & TRES_ERA) : 0;
}

const PIEDRA_SUELTA: C3 = [150, 142, 132], TIERRA: C3 = [96, 76, 56];
const cl = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
const mul = (c: C3, f: number): C3 => [cl(c[0] * f), cl(c[1] * f), cl(c[2] * f)];

/** El color de la piedra de una losa (una losa de "piedra suelta" deja el material de antes: gris neutro). */
export function colorPiedra(mat: number): C3 {
  const k = MATERIAL_DEFS[mat]?.kind;
  return mat > 0 && (k === "roca" || k === "mineral" || k === "gema") ? colorDe(Tile.Rock, mat) : PIEDRA_SUELTA;
}

/** El color del suelo bajo una losa (la junta): tierra entre lajas sueltas, piedra al 55 % entre losas y adoquines. */
export function juntaDe(mat: number, era: number): C3 {
  const c = colorPiedra(mat);
  if (corteDeEra(era) !== Corte.Lajas) return mul(c, 0.55);
  return [c[0] * 0.25 + TIERRA[0] * 0.75, c[1] * 0.25 + TIERRA[1] * 0.75, c[2] * 0.25 + TIERRA[2] * 0.75];
}

const cs = new Array<number>(12).fill(0);
/** Cara de arriba de una piedra de w × d girada g (como `cajaG`) con centro (cx, cz), a la altura y: dos triángulos. */
function cara(a: Armador, cx: number, y: number, cz: number, w: number, d: number, g: number, c: C3): void {
  const co = Math.cos(g), si = Math.sin(g);
  const ux = si * d, uz = co * d, vx = co * w, vz = -si * w;
  for (let k = 0; k < 4; k++) { cs[k * 3] = c[0]; cs[k * 3 + 1] = c[1]; cs[k * 3 + 2] = c[2]; }
  a.quad(cx - ux / 2 - vx / 2, y, cz - uz / 2 - vz / 2, ux, 0, uz, vx, 0, vz, 0, 1, 0, cs);
}

const LAJAS = [[-0.24, -0.22, 0.46, 0.44], [0.25, -0.25, 0.4, 0.4], [-0.2, 0.26, 0.5, 0.36], [0.27, 0.22, 0.36, 0.44]] as const;
const CORTES = [
  [[-0.25, 0, 0.48, 0.98], [0.25, -0.25, 0.48, 0.48], [0.25, 0.25, 0.48, 0.48]],
  [[0, -0.28, 0.98, 0.42], [-0.2, 0.22, 0.56, 0.54], [0.29, 0.22, 0.38, 0.54]],
  [[-0.25, -0.25, 0.48, 0.48], [0.25, -0.25, 0.48, 0.48], [0, 0.25, 0.98, 0.48]],
] as const;
const ALTO_LOSA = 0.045;
/** Las cuatro vecinas (e, o, s, n). */
const V4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** ¿El lado hacia (x+dx, y+dy) lleva cordón? Solo si da a suelo abierto sin losas (no a un muro ni a otra losa). */
function pideCordon(m: Mapa3, x: number, y: number, z: number, dx: number, dy: number): boolean {
  const xx = x + dx, yy = y + dy;
  if (xx < 0 || yy < 0 || xx >= m.w || yy >= m.h) return false;
  const j = (z * m.h + yy) * m.w + xx;
  return m.tiles[j] === Tile.Open && !losaEn(m, j);
}

/** La pieza: el suelo de losas de cualquier nivel. */
export const sueloLosas: PiezaMalla = {
  clave: "losa",
  tiles: [Tile.Open],
  mallar(c: CasillaMalla, a: Armador) {
    const e = losaEn(c.m, c.i);
    if (!e) return false;
    const era = e - 1, base = colorPiedra(c.mat), alto = c.detalle === "alto", Y = c.piso;
    const X0 = c.x, Z0 = c.y;
    const tono = (k: number): C3 => mul(base, 1 + (c.ruido(20 + k) - 0.5) * 0.2);
    const corte = corteDeEra(era);
    if (corte === Corte.Lajas) {
      // Lajas sueltas: el juego de cuatro girado en cuartos, cada una ±0,2 rad; en la orilla falta alguna (12 %).
      const R = Math.floor(c.ruido(1) * 4) * (Math.PI / 2), co = Math.cos(R), si = Math.sin(R);
      let orilla = false;
      for (const [dx, dy] of V4) if (pideCordon(c.m, c.x, c.y, c.z, dx, dy)) orilla = true;
      for (let k = 0; k < 4; k++) {
        if (orilla && c.ruido(10 + k) < 0.12) continue;
        const [px, pz, w, d] = LAJAS[k];
        const cx = X0 + 0.5 + px * co + pz * si, cz = Z0 + 0.5 - px * si + pz * co, g = R + (c.ruido(30 + k) - 0.5) * 0.4;
        const h = 0.035 + c.ruido(40 + k) * 0.02;
        if (alto) cajaG(a, cx, Y, cz, w, h, d, g, tono(k), 0.7, 0.93);
        else cara(a, cx, Y + h, cz, w, d, g, tono(k));
      }
    } else if (corte === Corte.Losas) {
      // Losas: tres cortes, traspuestos al azar.
      const t = Math.floor(c.ruido(2) * 3) % 3, tr = c.ruido(3) < 0.5;
      CORTES[t].forEach(([px0, pz0, w0, d0], k) => {
        const [px, pz, w, d] = tr ? [pz0, px0, d0, w0] : [px0, pz0, w0, d0];
        if (alto) cajaG(a, X0 + 0.5 + px, Y, Z0 + 0.5 + pz, w, ALTO_LOSA, d, 0, tono(k), 0.72, 0.975);
        else cara(a, X0 + 0.5 + px, Y + ALTO_LOSA, Z0 + 0.5 + pz, w, d, 0, tono(k));
      });
    } else {
      // Adoquín en hiladas corridas (en bajo, de a dos por hilada) y el cordón más claro donde no sigue el piso.
      const y = Y + ALTO_LOSA, n = alto ? 3 : 2, L = 1 / n, corr = L / 2;
      for (let r = 0; r < 3; r++) {
        const z0 = Z0 + r / 3 + 0.015, z1 = Z0 + (r + 1) / 3 - 0.015, s = r & 1 ? corr : 0;
        if (s) cara(a, X0 + (s - 0.01) / 2, y, (z0 + z1) / 2, s - 0.01, z1 - z0, 0, tono(r * 4 + 3));
        for (let k = 0; k < n; k++) {
          const u0 = k * L + s + 0.01, u1 = Math.min(1, k * L + s + L - 0.01);
          if (u1 - u0 < 0.05) continue;
          cara(a, X0 + (u0 + u1) / 2, y, (z0 + z1) / 2, u1 - u0, z1 - z0, 0, tono(r * 4 + k));
        }
      }
      const k = mul(base, 1.22);
      V4.forEach(([dx, dy]) => {
        if (!pideCordon(c.m, c.x, c.y, c.z, dx, dy)) return;
        const cx = X0 + 0.5 + dx * 0.45, cz = Z0 + 0.5 + dy * 0.45, w = dx ? 0.1 : 1, d = dx ? 1 : 0.1;
        if (alto) { cajaG(a, cx, Y, cz, w, 0.09, d, 0, k, 0.8); return; }
        // Bajo: la cara de arriba y la de afuera.
        cara(a, cx, Y + 0.09, cz, w, d, 0, k);
        const s = mul(k, 0.8);
        for (let q = 0; q < 4; q++) { cs[q * 3] = s[0]; cs[q * 3 + 1] = s[1]; cs[q * 3 + 2] = s[2]; }
        const ex = cx + dx * 0.05, ez = cz + dy * 0.05;
        if (dx > 0) a.quad(ex, Y, ez - 0.5, 0, 0.09, 0, 0, 0, 1, 1, 0, 0, cs);
        else if (dx < 0) a.quad(ex, Y, ez - 0.5, 0, 0, 1, 0, 0.09, 0, -1, 0, 0, cs);
        else if (dy > 0) a.quad(ex - 0.5, Y, ez, 1, 0, 0, 0, 0.09, 0, 0, 0, 1, cs);
        else a.quad(ex - 0.5, Y, ez, 0, 0.09, 0, 1, 0, 0, 0, 0, -1, cs);
      });
    }
    return true;
  },
};
