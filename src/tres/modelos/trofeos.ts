/**
 * Vista 3D, modelos: LOS TROFEOS colgados en la pared sobre la repisa (fase 8e, tramo C5e; ficha V9 de "Criaturas
 * fantásticas" en docs/diseno.md). Lee `Snapshot.trofeos3d` (de a TROFEO_STRIDE: x e y de la repisa, la forma con los
 * bits TRO_* de protocol.ts y las raspaduras), que manda src/core/criaturas/piezas.ts solo con trofeos en el nivel.
 *  - Cada trofeo va sobre su tabla de madera oscura, contra la roca que respalda la repisa: tres por casilla (a lo
 *    ancho), los tres siguientes en la casilla vecina si da a la misma pared; más de seis no se cuelgan.
 *  - **El cuerno espiral** del albadón: largo, marfil, retorcido en espiral y hacia arriba (se lee por la espiral).
 *  - **La crin blanca**: una trenza larga de tres cabos que cuelga de una clavija, atada con cuero.
 *  - **Los restos de una Grande**: el cráneo con la forma de su cuerpo (8), la tira de su piel colgando con su color
 *    (10), lo de su arma (8), su tamaño (la colosal sobresale de la tabla) y la cuenca vacía de su herida vieja.
 *  - **Las raspaduras** para la olla: una marca clara por cada una (hasta tres); el cuerno se ve más corto y la crin
 *    más rala.
 * Silueta propia: nada más en el juego cuelga de la pared con su tabla. Pocas partes por llamada: los cráneos y las
 * armas son una parte cada uno (solo se dibujan las que hay).
 */
import type { Emitir, FotoModelos, Mapa3, Modelo3D } from "./api";
import { juego, giroContraPared, pared } from "./comun";
import type { Forja } from "./geo";
import {
  TRO_TIPO, TRO_CUERNO, TRO_CRIN, TRO_CUERPO_SHIFT, TRO_PIEL_SHIFT, TRO_ARMA_SHIFT, TRO_TAMANO_SHIFT, TRO_HERIDA_SHIFT, TROFEO_STRIDE,
} from "../../core/protocol";
import { CUERPOS, ARMAS, PIELES } from "../../core/criaturas/api";
import { colorDePiel } from "./criaturas";

const PI = Math.PI;
const MADERA = 0x4e3420, MADERA_CLARA = 0x6e4e30, MARFIL = 0xeee4cc, MARFIL_OSC = 0xd2c6a8, CRIN = 0xf4f1e8, CUERO = 0x5e3e24;
const HUESO = 0xe2d8c0, HUESO_OSC = 0xbcae90, CUENCA = 0x1a1410, RASPA = 0xfff8e8;
/** Por casilla, a lo ancho; y casillas como mucho (la de la repisa y una vecina). */
export const TROFEOS_POR_CASILLA = 3, TROFEOS_MAX = 6;
/** Alto de la tabla sobre el piso (encima de las herramientas de la repisa) y su separación de la roca. */
const ALTO = 0.66, PARED_Z = -0.47, ANCHO = 0.31;
/** Todo el trofeo, un poco más grande que lo modelado: que se lea de lejos sobre las herramientas. */
const ESC = 1.2;
/** El primero va al centro de la pared; el segundo a la izquierda y el tercero a la derecha. */
const LUGAR = [0, -1, 1] as const;

/** Un cráneo: caja de la testuz con sus cuencas; `largo` adelante (+Z). */
const cuencas = (k: Forja, x: number, y: number, z: number, r = 0.022) => {
  for (const lx of [-1, 1]) k.caja(r * 2, r * 1.4, 0.01, CUENCA, { x: lx * x, y, z, ao: false, vari: 0 });
};

const CRANEO: Readonly<Record<(typeof CUERPOS)[number], (k: Forja) => void>> = {
  serpentina(k) {
    // Quijada larga y angosta; el cráneo chato detrás.
    k.bola(0.06, HUESO, { y: 0.12, z: 0.05, s: [1, 0.7, 1.1], det: k.alto ? 1 : 0 });
    k.caja(0.08, 0.04, 0.22, HUESO, { y: 0.07, z: 0.16 });
    k.caja(0.07, 0.03, 0.2, HUESO_OSC, { y: 0.03, z: 0.15, rx: 0.12 });
    cuencas(k, 0.035, 0.14, 0.1);
  },
  mole(k) {
    // Testuz ancha y pesada, de frente casi plana.
    k.caja(0.2, 0.13, 0.12, HUESO, { y: 0.06, z: 0.06 });
    k.caja(0.16, 0.06, 0.08, HUESO_OSC, { y: 0.02, z: 0.14 });
    k.bola(0.05, HUESO, { x: -0.08, y: 0.16, z: 0.05, det: 0, soloAlto: true });
    k.bola(0.05, HUESO, { x: 0.08, y: 0.16, z: 0.05, det: 0, soloAlto: true });
    cuencas(k, 0.055, 0.13, 0.121, 0.026);
  },
  alada(k) {
    // Pico largo hacia adelante y una cresta corta atrás.
    k.bola(0.065, HUESO, { y: 0.12, z: 0.05, det: k.alto ? 1 : 0 });
    k.cono(0.04, 0.2, HUESO_OSC, { y: 0.11, z: 0.1, rx: PI / 2, lados: 4 });
    k.caja(0.015, 0.1, 0.08, HUESO, { y: 0.17, z: 0.02, rx: -0.4 });
    cuencas(k, 0.04, 0.14, 0.1);
  },
  coraza(k) {
    // Cráneo cubierto de placas, como tejas.
    k.caja(0.15, 0.1, 0.14, HUESO, { y: 0.05, z: 0.07 });
    for (let j = 0; j < (k.alto ? 3 : 2); j++) k.caja(0.17, 0.025, 0.07, HUESO_OSC, { y: 0.15 - j * 0.012, z: 0.03 + j * 0.05, rx: 0.25 });
    cuencas(k, 0.04, 0.1, 0.141);
  },
  gusano(k) {
    // Un tubo de hueso con la boca en aro de dientes.
    k.cil(0.08, 0.08, 0.14, HUESO, { y: 0.12, z: 0.0, rx: PI / 2, lados: k.alto ? 8 : 6 });
    k.aro(0.07, 0.018, HUESO_OSC, { y: 0.12, z: 0.14, rx: PI / 2 });
    if (k.alto) for (let j = 0; j < 6; j++) k.cono(0.012, 0.04, MARFIL, { x: Math.cos(j * 1.05) * 0.05, y: 0.12 + Math.sin(j * 1.05) * 0.05, z: 0.13, rx: PI / 2, lados: 3 });
  },
  seis_patas(k) {
    // Cabeza de insecto: redonda, con dos mandíbulas curvas.
    k.bola(0.07, HUESO, { y: 0.11, z: 0.06, s: [1.2, 0.9, 1], det: k.alto ? 1 : 0 });
    for (const lx of [-1, 1]) k.cono(0.02, 0.14, HUESO_OSC, { x: lx * 0.05, y: 0.06, z: 0.12, rx: PI / 2, rz: lx * 0.5, lados: 4 });
    for (const lx of [-1, 1]) k.bola(0.025, CUENCA, { x: lx * 0.06, y: 0.14, z: 0.11, det: 0, ao: false });
  },
  raigambre(k) {
    // Hueso nudoso con raíces que le cuelgan.
    k.caja(0.13, 0.1, 0.12, HUESO_OSC, { y: 0.07, z: 0.06, ry: 0.2 });
    k.bola(0.05, HUESO, { x: 0.04, y: 0.15, z: 0.05, det: 0 });
    for (let j = 0; j < (k.alto ? 4 : 2); j++) k.caja(0.012, 0.16, 0.012, 0x6a5038, { x: -0.06 + j * 0.04, y: -0.08, z: 0.08, rz: (j - 1.5) * 0.15 });
    cuencas(k, 0.035, 0.11, 0.121);
  },
  cresta(k) {
    // Cráneo con una aleta alta encima.
    k.bola(0.065, HUESO, { y: 0.1, z: 0.06, s: [1, 0.8, 1.2], det: k.alto ? 1 : 0 });
    k.caja(0.018, 0.16, 0.14, HUESO_OSC, { y: 0.14, z: 0.02, rx: -0.3 });
    k.caja(0.06, 0.03, 0.1, HUESO, { y: 0.05, z: 0.13 });
    cuencas(k, 0.035, 0.11, 0.12);
  },
};

const ARMA_T: Readonly<Record<(typeof ARMAS)[number], readonly [(k: Forja) => void, { mat?: "brillo" }?]>> = {
  // La bolsa de hiel, verde, que brilla apenas bajo la quijada.
  hiel: [(k) => k.bola(0.035, 0x8ac040, { y: -0.01, z: 0.12, s: [1.3, 0.8, 1], det: 0, ao: false, vari: 0 }), { mat: "brillo" }],
  // Las bolsas grises del polvo a los lados.
  polvo: [(k) => { for (const lx of [-1, 1]) k.bola(0.04, 0x9a9488, { x: lx * 0.11, y: 0.05, z: 0.06, det: 0 }); }],
  // Espinas sobre el cráneo.
  espinas: [(k) => { for (let j = 0; j < 3; j++) k.cono(0.015, 0.09, MARFIL, { x: (j - 1) * 0.045, y: 0.17, z: 0.05, rx: -0.3, lados: 4 }); }],
  // El mazo de la cola, cruzado detrás.
  cola: [(k) => {
    k.cil(0.015, 0.015, 0.3, HUESO_OSC, { x: -0.13, y: -0.03, z: 0.01, rz: -1.1, lados: 4 });
    k.caja(0.06, 0.06, 0.05, HUESO, { x: 0.12, y: 0.15, z: 0.02, ry: 0.78 });
  }],
  // Los huesos largos del brazo, en cruz detrás del cráneo.
  abrazo: [(k) => { for (const s of [-1, 1]) k.cil(0.012, 0.016, 0.34, HUESO, { x: s * 0.12, y: -0.04, z: 0.0, rz: s * 0.7, lados: 4 }); }],
  // La gola: un abanico de varillas detrás del cráneo.
  chillido: [(k) => {
    const n = k.alto ? 7 : 4;
    for (let j = 0; j < n; j++) {
      const a = (j / (n - 1)) * PI;
      k.caja(0.012, 0.12, 0.008, 0xd8c8a8, { x: Math.cos(a) * 0.1, y: 0.1 + Math.sin(a) * 0.06, z: -0.005, rz: a - PI / 2 });
    }
  }],
  // La pezuña plana que colgaba del pisotón, debajo.
  pisoton: [(k) => k.caja(0.12, 0.03, 0.08, HUESO_OSC, { y: -0.06, z: 0.05 })],
  // Los dientes de la mordida que no suelta.
  mordida: [(k) => { for (let j = 0; j < 4; j++) k.cono(0.012, 0.05, MARFIL, { x: (j - 1.5) * 0.03, y: 0.03, z: 0.2, rx: PI, lados: 3 }); }],
};

const J = juego(47, 64, {
  // La tabla: un escudo de madera con su canto y la clavija de arriba.
  tabla: [(k) => {
    k.caja(0.24, 0.22, 0.025, MADERA, { y: -0.02 });
    k.caja(0.18, 0.04, 0.03, MADERA_CLARA, { y: 0.2, soloAlto: true });
    k.cono(0.06, 0.06, MADERA, { y: -0.06, rx: PI, lados: 4, s: [1.6, 1, 0.3] });
  }, { sombra: true }],
  // El cuerno espiral: tramos que se afinan girando sobre una hélice, y la estría en espiral.
  cuerno: [(k) => {
    const n = k.alto ? 6 : 3;
    k.cil(0.05, 0.055, 0.04, MARFIL_OSC, { y: 0.07, z: 0.02, lados: 6 });
    for (let j = 0; j < n; j++) {
      const t = j / n;
      k.cil(0.04 * (1 - t) + 0.008, 0.045 * (1 - t) + 0.01, 0.34 / n + 0.01, j % 2 ? MARFIL : MARFIL_OSC, {
        x: Math.sin(t * PI * 2) * 0.012, y: 0.1 + t * 0.26, z: 0.03 + t * 0.12, rx: 0.42, lados: k.alto ? 6 : 5,
      });
    }
    if (k.alto) for (let j = 0; j < 5; j++) k.caja(0.06 * (1 - j / 6), 0.008, 0.01, MARFIL_OSC, { y: 0.14 + j * 0.05, z: 0.05 + j * 0.025, rz: 0.6, rx: 0.42 });
    k.cono(0.012, 0.06, MARFIL, { y: 0.36, z: 0.15, rx: 0.42, lados: 4 });
  }, { sombra: true }],
  // La crin: la clavija, la atadura de cuero y tres cabos trenzados que cuelgan.
  crin: [(k) => {
    k.cil(0.012, 0.012, 0.05, CUERO, { y: 0.17, z: 0.0, rx: PI / 2, lados: 4 });
    k.caja(0.06, 0.03, 0.03, CUERO, { y: 0.12, z: 0.04 });
    const n = k.alto ? 5 : 3;
    for (let j = 0; j < n; j++) for (const c of k.alto ? [-1, 0, 1] : [-0.5, 0.5]) k.caja(0.022, 0.07, 0.02, CRIN, { x: c * 0.016 + (j % 2 ? 0.006 : -0.006), y: 0.07 - j * 0.065, z: 0.045, rz: c * 0.25 * (j % 2 ? 1 : -1) });
    k.bola(0.03, CRIN, { y: 0.07 - n * 0.065, z: 0.045, s: [1, 1.4, 0.7], det: 0 });
  }, { sombra: true }],
  // La tira de piel de la Grande: cuelga bajo el cráneo con su color (por instancia).
  pielTira: [(k) => {
    k.caja(0.14, 0.14, 0.012, 0xffffff, { y: -0.14, z: 0.03, vari: 0.15 });
    k.cono(0.05, 0.05, 0xffffff, { y: -0.15, z: 0.03, rx: PI, lados: 3, s: [1.4, 1, 0.24] });
  }, { colorPorInstancia: true }],
  // La cuenca vacía de la herida vieja, con su grieta.
  herida: [(k) => {
    k.bola(0.026, CUENCA, { det: 0, ao: false });
    k.caja(0.008, 0.06, 0.008, 0xc8b8a0, { y: -0.04, rz: 0.4, ao: false });
  }],
  // Una raspadura: la marca clara de la piedra que raspó.
  raspa: [(k) => {
    for (let j = 0; j < 2; j++) k.caja(0.04, 0.005, 0.006, RASPA, { x: j * 0.012, y: j * 0.012, rz: 0.5, ao: false, vari: 0 });
  }, { max: 256 }],
  ...Object.fromEntries(CUERPOS.map((c) => [`craneo_${c}`, [CRANEO[c], { sombra: true }] as const])),
  ...Object.fromEntries(ARMAS.map((a) => [`arma_${a}`, ARMA_T[a]] as const)),
} as Record<string, readonly [(k: Forja) => void, { mat?: "brillo"; sombra?: boolean; colorPorInstancia?: boolean; max?: number }?]>);
export const PARTES_TROFEOS = J.nombres;
const I = J.I as Record<string, number>;

/** Escala por tamaño de la Grande (grande, enorme, colosal): la colosal sobresale de su tabla. */
const ESC_TAMANO = [0.9, 1.05, 1.25] as const;

/**
 * Emite un trofeo en el lugar `j` de la pared de la casilla (x, y) del nivel de alto Y, con el giro de la repisa
 * (exportada para la galería y las pruebas). `forma`: bits TRO_*; `r`: raspaduras (0 a 3).
 */
export function emitirTrofeo(emitir: Emitir, x: number, y: number, Y: number, giro: number, j: number, forma: number, r: number): void {
  const X = x + 0.5, Z = y + 0.5;
  const cg = Math.cos(giro), sg = Math.sin(giro);
  const lx0 = (LUGAR[j] ?? 0) * ANCHO;
  const en = (lx: number, ly: number, lz: number, p: number, esc: number | readonly [number, number, number] = 1, col?: number) => {
    // Lo que sale de la tabla crece con ESC; la tabla queda pegada a la roca.
    const dz = (lz - PARED_Z) * ESC + PARED_Z;
    lx *= ESC;
    ly *= ESC;
    emitir(p, X + (lx0 + lx) * cg + dz * sg, Y + ALTO + ly, Z - (lx0 + lx) * sg + dz * cg, giro, typeof esc === "number" ? esc * ESC : [esc[0] * ESC, esc[1] * ESC, esc[2] * ESC], col);
  };
  en(0, 0, PARED_Z, I.tabla);
  const tipo = forma & TRO_TIPO;
  const rasp = Math.max(0, Math.min(3, r));
  if (tipo === TRO_CUERNO) {
    // Raspado, se ve más corto (cada raspadura le quita un poco de la punta).
    en(0, 0, PARED_Z + 0.012, I.cuerno, [1, 1 - rasp * 0.12, 1]);
    for (let q = 0; q < rasp; q++) en(0.025, 0.12 + q * 0.06, PARED_Z + 0.07 + q * 0.025, I.raspa);
    return;
  }
  if (tipo === TRO_CRIN) {
    // Raspada, más rala (más angosta).
    en(0, 0, PARED_Z + 0.012, I.crin, [1 - rasp * 0.18, 1, 1]);
    for (let q = 0; q < rasp; q++) en(0, 0.12 - q * 0.05, PARED_Z + 0.08, I.raspa);
    return;
  }
  // Los restos de una Grande.
  const cuerpo = CUERPOS[(forma >> TRO_CUERPO_SHIFT) & 7] ?? CUERPOS[0];
  const piel = PIELES[((forma >> TRO_PIEL_SHIFT) & 15) - 1];
  const arma = ARMAS[((forma >> TRO_ARMA_SHIFT) & 15) - 1];
  const s = ESC_TAMANO[(forma >> TRO_TAMANO_SHIFT) & 3] ?? 1;
  const her = (forma >> TRO_HERIDA_SHIFT) & 3;
  en(0, 0.02, PARED_Z + 0.012, I.pielTira, s, colorDePiel(piel));
  en(0, 0.02, PARED_Z + 0.012, I[`craneo_${cuerpo}`], s);
  if (arma) en(0, 0.02, PARED_Z + 0.012, I[`arma_${arma}`], s);
  // La herida vieja: del lado de la bestia (su izquierda hacia +X, como en armarGrande).
  if (her) en((her === 1 ? 0.05 : -0.05) * s, 0.02 + 0.13 * s, PARED_Z + 0.012 + 0.12 * s, I.herida, s);
  for (let q = 0; q < rasp; q++) en((q - 1) * 0.035 * s, 0.02 + 0.09 * s, PARED_Z + 0.012 + 0.13 * s, I.raspa);
}

/**
 * Dónde va el lugar `j`: la casilla de la repisa para los tres primeros; los tres siguientes, la vecina de un lado
 * (o del otro) si está abierta y tiene la misma pared detrás. Null si no cabe.
 */
export function casillaTrofeo(m: Mapa3 | null, x: number, y: number, z: number, giro: number, j: number): { x: number; y: number; j: number } | null {
  if (j < TROFEOS_POR_CASILLA) return { x, y, j };
  if (j >= TROFEOS_MAX) return null;
  const cg = Math.round(Math.cos(giro)), sg = Math.round(Math.sin(giro));
  // La pared está hacia −Z local: (−sg, −cg) en el mundo; a lo ancho, +X local: (cg, −sg).
  for (const lado of [1, -1]) {
    const nx = x + lado * cg, ny = y - lado * sg;
    if (!m || pared(m, nx, ny, z) || !pared(m, nx - sg, ny - cg, z)) continue;
    return { x: nx, y: ny, j: j - TROFEOS_POR_CASILLA };
  }
  return null;
}

export const trofeos: Modelo3D = {
  clave: "trofeos",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    const v = f.snap.trofeos3d;
    if (!v || !v.length) return;
    const z = f.snap.z, Y = -z;
    let giro = 0, gx = -1, gy = -1;
    for (let k = 0, j = 0; k + TROFEO_STRIDE - 1 < v.length; k += TROFEO_STRIDE, j++) {
      const x = v[k], y = v[k + 1];
      // Cada repisa cuenta sus lugares desde cero (en la partida hay una por nivel; en la galería, una por muestra).
      if (x !== gx || y !== gy) (gx = x), (gy = y), (giro = giroContraPared(f.mapa, x, y, z)), (j = 0);
      const c = casillaTrofeo(f.mapa, x, y, z, giro, j);
      if (!c) continue;
      emitirTrofeo(emitir, c.x, c.y, Y, giro, c.j, v[k + 2], v[k + 3]);
    }
  },
};
