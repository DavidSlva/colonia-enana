/**
 * Vista 3D, modelos: el ESTANTE DE ARMAS (fase 9, tramo 9c; ficha "Estante de armas" de "Fase 9" en docs/diseno.md).
 * Es el objeto OBJ_ARMERO (40) de core/systems/vista.ts, en `Snapshot.vista` (tipo, x, y, n); lo pone
 * src/core/elaboracion/armas.ts junto a la repisa cuando hay alguna arma. Su número dice lo que cuelga: lanzas de
 * guerra (bits 0–1, hasta 3), mazas (2–3), rodelas (4–5), cascos (6–7), una honda (8) y el material de la mejor rodela
 * (9–10) y del mejor casco (11–12); fase 8e, C5c: la placa de criatura de la mejor rodela (13–14, PLACA_COL). Lo que falta no se dibuja: un estante vacío es un estante con las clavijas libres.
 * Silueta propia: dos postes con travesaño contra la pared, las lanzas paradas con su tira del color de la colonia, las
 * rodelas colgadas en fila y los cascos sobre el travesaño.
 */
import type { Emitir, FotoModelos, Modelo3D } from "./api";
import { Capas, cadaUno, giroContraPared, juego } from "./comun";
import { ESTILO_COLORES } from "../../content/formas";
import { RODELA_COL, CASCO_COL } from "./colono";

/** Tipo del estante de armas en `Snapshot.vista` (OBJ_ARMERO de core/systems/vista.ts; sin importar el núcleo). */
export const TIPO_ARMERO = 40;
const PI = Math.PI;
const MADERA = 0x8a5e36, MADERA_OSC = 0x5e3e20, PIEDRA = 0xa8a298;

const J = juego(41, 256, {
  marco: [(k) => {
    for (const x of [-0.36, 0.36]) k.cil(0.03, 0.035, 0.92, MADERA_OSC, { x, z: -0.3, lados: 5 });
    k.caja(0.8, 0.05, 0.06, MADERA, { y: 0.78, z: -0.3 });
    k.caja(0.8, 0.04, 0.12, MADERA, { y: 0.16, z: -0.26 });
    for (let j = 0; j < 4; j++) k.cil(0.012, 0.012, 0.08, MADERA_OSC, { x: -0.27 + j * 0.18, y: 0.62, z: -0.3, rx: PI / 2, lados: 4, soloAlto: true });
  }],
  lanza: [(k) => {
    k.cil(0.016, 0.018, 1.0, MADERA, { lados: 5 });
    k.cono(0.03, 0.13, PIEDRA, { y: 1.06, lados: 4 });
  }, { max: 512 }],
  tira: [(k) => k.cil(0.024, 0.024, 0.06, 0xffffff, { y: 0.82, lados: 5 }), { max: 512, colorPorInstancia: true }],
  maza: [(k) => {
    k.cil(0.016, 0.018, 0.42, MADERA, { y: -0.2, lados: 5 });
    k.bola(0.07, PIEDRA, { y: -0.42, det: 0 });
  }, { max: 512 }],
  rodela: [(k) => {
    k.cil(0.15, 0.15, 0.03, 0xffffff, { rx: PI / 2, lados: 10 });
    k.bola(0.04, 0xb0a890, { z: 0.03, det: 0 });
  }, { max: 512, colorPorInstancia: true }],
  casco: [(k) => {
    k.bola(0.12, 0xffffff, { s: [1, 0.72, 1] });
    k.cil(0.13, 0.13, 0.025, 0xd8d8d8, { y: -0.01 });
  }, { max: 512, colorPorInstancia: true }],
  honda: [(k) => {
    k.cil(0.005, 0.005, 0.3, 0xc9a860, { y: -0.15, lados: 3 });
    k.bola(0.035, 0x9a7650, { y: -0.31, s: [1.2, 0.7, 1], det: 0 });
  }],
});
export const PARTES_ARMAS = J.nombres;
const I = J.I;

/** Emite el estante de armas en la casilla (exportada para la galería y las pruebas). */
export function emitirArmero(emitir: Emitir, x: number, y: number, Y: number, n: number, giro: number, estilo: number): void {
  const X = x + 0.5, Z = y + 0.5;
  const cg = Math.cos(giro), sg = Math.sin(giro);
  const en = (lx: number, ly: number, lz: number, p: number, g = 0, esc: number | readonly [number, number, number] = 1, col?: number, inc?: number) =>
    emitir(p, X + lx * cg + lz * sg, Y + ly, Z - lx * sg + lz * cg, giro + g, esc, col, undefined, inc);
  const tira = estilo >= 0 ? parseInt(ESTILO_COLORES[estilo % ESTILO_COLORES.length].slice(1), 16) : 0xb03a2e;
  en(0, 0, 0, I.marco);
  const lanzas = n & 3, mazas = (n >> 2) & 3, rodelas = (n >> 4) & 3, cascos = (n >> 6) & 3, honda = (n >> 8) & 1;
  const rodCol = PLACA_COL[(n >> 13) & 3] || RODELA_COL[(n >> 9) & 3] || RODELA_COL[1], casCol = CASCO_COL[(n >> 11) & 3] || CASCO_COL[1];
  // Las lanzas paradas a la izquierda, apoyadas en el travesaño.
  for (let j = 0; j < lanzas; j++) {
    en(-0.3 + j * 0.09, 0.12, -0.2, I.lanza, 0, 1, undefined, -0.12);
    en(-0.3 + j * 0.09, 0.12, -0.2, I.tira, 0, 1, tira, -0.12);
  }
  // Las mazas colgando del travesaño, a la derecha.
  for (let j = 0; j < mazas; j++) en(0.12 + j * 0.1, 0.76, -0.24, I.maza);
  // Las rodelas en fila contra la pared; los cascos, arriba.
  for (let j = 0; j < rodelas; j++) en(-0.2 + j * 0.2, 0.42, -0.31, I.rodela, 0, 0.95, rodCol);
  for (let j = 0; j < cascos; j++) en(-0.1 + j * 0.16, 0.87, -0.28, I.casco, 0, 0.8, casCol); // sobre el travesaño
  if (honda) en(0.32, 0.7, -0.24, I.honda);
}

const capas = new Capas();

export const armas: Modelo3D = {
  clave: "armas",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    capas.al(f);
    const z = capas.nivel, Y = -z;
    const vi = capas.get("vista");
    const estilo = f.snap.estilo ?? -1;
    cadaUno(vi, 4, (k) => {
      if (vi![k] !== TIPO_ARMERO) return;
      const x = vi![k + 1], y = vi![k + 2];
      emitirArmero(emitir, x, y, Y, vi![k + 3], giroContraPared(f.mapa, x, y, z), estilo);
    });
  },
};

// Fase 8e, tramo C5c: la rodela de placas de quitina o de escama cuelga con su color (bits 13–14 del número).
import { PLACA_COL } from "./colono";
