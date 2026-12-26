/**
 * Vista 3D, modelos: los animales (core/systems/fauna.ts, `SPECIES`), con la silueta de cada especie de su sprite
 * (art/creatures.ts): el corzuelo de patas largas y cuello alto, el hozador bajo y redondo con colmillos, el garrón
 * gris de lomo erizado, el tragaluz largo y pálido, el lanudo de lana clara con cuernos, la saltarena de orejas
 * largas, el ojoverde manchado y bajo, y el trotahongo con su sombrero de hongo en el lomo. Las fieras llevan ojos
 * rojos que brillan (además de su forma). Cuerpo y cabeza van en una pieza por especie; las cuatro patas son una sola
 * geometría estirada por especie, que se mece al andar. Las crías, a 0,6. La marca de caza flota encima.
 * 8e (tramo C6): las 14 criaturas fantásticas siguen en el mismo arreglo (índices 8 a 21 de `SPECIES`), con sus pies
 * (dos o seis), lo que brilla por sí mismo (una parte con material sin luz) y la cinta de lo criado (`FA_CRIADO`).
 */
import type { AnimalVista, Detalle, Emitir, FotoModelos, Modelo3D, ParteModelo } from "./api";
import { cazaDe, type Gesto } from "./caza";
import { parte, Marco } from "./comun";
import type { Forja } from "./geo";
import { FA_YOUNG, FA_MARKED, FA_HUNTED, FA_DANGEROUS, FA_CRIADO } from "../../core/protocol";
import { colorCinta, tomarCrianza } from "./crianza";
import { SP_BRASILLA, SP_ASCUANA } from "../../core/systems/fauna";

const MAX = 384;
const PI = Math.PI;

interface Especie {
  nombre: string;
  /** Cuerpo y cabeza (frente +Z), con la base de las patas en y = `alto`. */
  cuerpo: (k: Forja) => void;
  /** Alto de la cadera, largo de pata, grueso y color; pies delanteros y traseros (z) y separación (x). */
  alto: number; pata: number; grueso: number; colorPata: number; zDel: number; zTras: number; x: number;
  /** Ojos que brillan (fieras): posición del par. */
  ojos?: [number, number, number];
  /** 8e (C6): pies (x, z) si no son los cuatro de siempre (dos del zahorillo, seis de la velatriz y el tamborilero). */
  pies?: readonly (readonly [number, number])[];
  /** 8e (C6): lo que brilla por sí mismo (puntos de la brasilla, grietas de la ascuana, abanicos del oyelejos): material sin luz. */
  brillo?: (k: Forja) => void;
  /** 8e (C6): alto del lomo, donde va la marca de lo criado (cinta ocre). */
  lomo?: number;
}

export const ESPECIES_3D: readonly Especie[] = [
  {
    nombre: "corzuelo", alto: 0.44, pata: 0.44, grueso: 0.05, colorPata: 0x5e3e22, zDel: 0.2, zTras: -0.2, x: 0.08,
    cuerpo: (k) => {
      k.caja(0.24, 0.22, 0.56, 0x9a6a3e, { y: 0.42 });
      k.caja(0.2, 0.06, 0.5, 0xd8b88a, { y: 0.4, soloAlto: true });
      k.caja(0.1, 0.26, 0.1, 0x9a6a3e, { y: 0.58, z: 0.26, rx: 0.35 });
      k.caja(0.12, 0.11, 0.2, 0x9a6a3e, { y: 0.8, z: 0.34 });
      k.caja(0.07, 0.06, 0.06, 0x2a1a10, { y: 0.81, z: 0.45, soloAlto: true });
      k.cono(0.035, 0.12, 0x9a6a3e, { x: -0.06, y: 0.9, z: 0.28, rz: 0.5 });
      k.cono(0.035, 0.12, 0x9a6a3e, { x: 0.06, y: 0.9, z: 0.28, rz: -0.5 });
      k.cil(0.012, 0.015, 0.16, 0xe8dcc8, { x: -0.04, y: 0.9, z: 0.33, rz: 0.3, soloAlto: true });
      k.cil(0.012, 0.015, 0.16, 0xe8dcc8, { x: 0.04, y: 0.9, z: 0.33, rz: -0.3, soloAlto: true });
      k.bola(0.05, 0xe8dcc8, { y: 0.58, z: -0.3, det: 0 });
    },
  },
  {
    nombre: "hozador", alto: 0.18, pata: 0.18, grueso: 0.07, colorPata: 0x3a2a20, zDel: 0.16, zTras: -0.16, x: 0.11,
    cuerpo: (k) => {
      k.bola(0.3, 0x5a4030, { y: 0.34, s: [0.85, 0.75, 1.15] });
      k.caja(0.24, 0.06, 0.44, 0x3a2a1c, { y: 0.55, soloAlto: true }); // cerdas del lomo
      k.cil(0.08, 0.1, 0.14, 0x6e5040, { y: 0.32, z: 0.36, rx: PI / 2 });
      k.cil(0.07, 0.07, 0.02, 0x2a1e16, { y: 0.32, z: 0.5, rx: PI / 2, soloAlto: true });
      k.cono(0.02, 0.1, 0xefe4c8, { x: -0.07, y: 0.28, z: 0.44, rx: -0.4 });
      k.cono(0.02, 0.1, 0xefe4c8, { x: 0.07, y: 0.28, z: 0.44, rx: -0.4 });
      k.cono(0.04, 0.08, 0x5a4030, { x: -0.1, y: 0.5, z: 0.24 });
      k.cono(0.04, 0.08, 0x5a4030, { x: 0.1, y: 0.5, z: 0.24 });
    },
  },
  {
    nombre: "garrón", alto: 0.32, pata: 0.32, grueso: 0.06, colorPata: 0x5a5a60, zDel: 0.2, zTras: -0.2, x: 0.08, ojos: [0.045, 0.5, 0.46],
    cuerpo: (k) => {
      k.caja(0.24, 0.24, 0.58, 0x8a8a90, { y: 0.3 });
      for (let j = 0; j < 5; j++) k.cono(0.04, 0.12, 0x5a5a60, { y: 0.53, z: -0.2 + j * 0.1, rx: -0.3 });
      k.caja(0.18, 0.16, 0.24, 0x8a8a90, { y: 0.4, z: 0.36, rx: 0.15 });
      k.caja(0.12, 0.06, 0.12, 0x6a6a70, { y: 0.38, z: 0.5 });
      k.caja(0.1, 0.02, 0.06, 0xefe4c8, { y: 0.37, z: 0.55, soloAlto: true });
      k.cono(0.04, 0.1, 0x6a6a70, { x: -0.06, y: 0.55, z: 0.32 });
      k.cono(0.04, 0.1, 0x6a6a70, { x: 0.06, y: 0.55, z: 0.32 });
      k.cil(0.03, 0.05, 0.32, 0x7a7a80, { y: 0.4, z: -0.3, rx: -2.2 });
    },
  },
  {
    nombre: "tragaluz", alto: 0.08, pata: 0.08, grueso: 0.05, colorPata: 0xa8a49a, zDel: 0.25, zTras: -0.2, x: 0.12, ojos: [0.05, 0.2, 0.47],
    cuerpo: (k) => {
      for (let j = 0; j < 4; j++) k.bola(0.12 - j * 0.015, j & 1 ? 0xc8c4ba : 0xb8b4aa, { y: 0.14, z: 0.3 - j * 0.2, s: [1.1, 0.75, 1.2] });
      k.cono(0.05, 0.3, 0xb8b4aa, { y: 0.12, z: -0.42, rx: -PI / 2 });
      k.bola(0.11, 0xd0ccc2, { y: 0.16, z: 0.42, s: [1, 0.7, 1] });
    },
  },
  {
    nombre: "lanudo", alto: 0.36, pata: 0.36, grueso: 0.1, colorPata: 0x3c3028, zDel: 0.24, zTras: -0.24, x: 0.14,
    cuerpo: (k) => {
      k.bola(0.42, 0xe0d6c0, { y: 0.62, s: [0.95, 0.85, 1.15] });
      k.bola(0.2, 0xd2c8b0, { y: 0.78, z: -0.1, det: 0, soloAlto: true });
      k.caja(0.2, 0.22, 0.22, 0x3c3028, { y: 0.56, z: 0.5 });
      k.aro(0.09, 0.03, 0x8a7a64, { x: -0.13, y: 0.74, z: 0.5, rz: PI / 2, arco: PI * 1.3 });
      k.aro(0.09, 0.03, 0x8a7a64, { x: 0.13, y: 0.74, z: 0.5, rz: PI / 2, arco: PI * 1.3 });
    },
  },
  {
    nombre: "saltarena", alto: 0.1, pata: 0.1, grueso: 0.05, colorPata: 0xb89a6a, zDel: 0.1, zTras: -0.08, x: 0.06,
    cuerpo: (k) => {
      k.bola(0.15, 0xd6be8c, { y: 0.2, s: [0.9, 0.85, 1.3] });
      k.caja(0.1, 0.18, 0.18, 0xc8ac7a, { x: -0.1, y: 0.07, z: -0.08 }); // ancas
      k.caja(0.1, 0.18, 0.18, 0xc8ac7a, { x: 0.1, y: 0.07, z: -0.08 });
      k.bola(0.09, 0xd6be8c, { y: 0.33, z: 0.17, det: 0 });
      k.caja(0.035, 0.22, 0.05, 0xd6be8c, { x: -0.035, y: 0.38, z: 0.13, rx: -0.3 });
      k.caja(0.035, 0.22, 0.05, 0xd6be8c, { x: 0.035, y: 0.38, z: 0.13, rx: -0.3 });
      k.bola(0.05, 0xf4ecd8, { y: 0.24, z: -0.2, det: 0 });
    },
  },
  {
    nombre: "ojoverde", alto: 0.2, pata: 0.2, grueso: 0.06, colorPata: 0x8a7040, zDel: 0.2, zTras: -0.2, x: 0.08, ojos: [0.045, 0.34, 0.46],
    cuerpo: (k) => {
      k.caja(0.24, 0.2, 0.6, 0xb0964f, { y: 0.2 });
      for (let j = 0; j < 6; j++) k.caja(0.06, 0.02, 0.07, 0x463820, { x: ((j * 5) % 3 - 1) * 0.06, y: 0.4, z: -0.22 + j * 0.09, soloAlto: true });
      k.caja(0.18, 0.14, 0.18, 0xb0964f, { y: 0.27, z: 0.38 });
      k.caja(0.12, 0.03, 0.05, 0xefe4c8, { y: 0.26, z: 0.48 });
      k.cono(0.035, 0.07, 0x8a7040, { x: -0.06, y: 0.41, z: 0.34 });
      k.cono(0.035, 0.07, 0x8a7040, { x: 0.06, y: 0.41, z: 0.34 });
      k.cil(0.025, 0.03, 0.45, 0x8a7040, { y: 0.32, z: -0.3, rx: -1.9 });
    },
  },
  {
    nombre: "trotahongo", alto: 0.18, pata: 0.18, grueso: 0.06, colorPata: 0xb0aa9a, zDel: 0.13, zTras: -0.13, x: 0.09,
    cuerpo: (k) => {
      k.bola(0.24, 0xdcd6c8, { y: 0.3, s: [0.9, 0.8, 1.2] });
      k.cil(0.06, 0.3, 0.13, 0xb45a3c, { y: 0.44 });
      for (let j = 0; j < 4; j++) k.bola(0.035, 0xf4f0e6, { x: Math.cos(j * 1.7) * 0.16, y: 0.53, z: Math.sin(j * 1.7) * 0.16, det: 0, soloAlto: true });
      k.bola(0.12, 0xe6e0d2, { y: 0.3, z: 0.26, det: 0 });
      k.caja(0.14, 0.02, 0.02, 0x8a8478, { y: 0.34, z: 0.36, soloAlto: true }); // ciego: una raya en vez de ojos
    },
  },
  // ─── 8e, tramo C6: las criaturas fantásticas (SPECIES 8 a 21, en el orden de "El bestiario base" de docs/diseno.md).
  // Cada una se lee primero por su silueta (fichas "En 3D"); lo que brilla va en `brillo`. Topes: ≤ 400 triángulos en
  // alto y ≤ 160 en bajo con las patas (lo mide modelos.test.ts). Las fieras llevan sus ojos que brillan (FA_DANGEROUS).
  {
    // 1. Bramador: lomo enorme en joroba, crin oscura en cortina, cabeza baja con dos cuernos en arco hacia adelante.
    nombre: "bramador", alto: 0.28, pata: 0.28, grueso: 0.13, colorPata: 0x3a2818, zDel: 0.26, zTras: -0.26, x: 0.16, lomo: 0.95,
    cuerpo: (k) => {
      k.caja(0.52, 0.4, 0.86, 0x5a3e28, { y: 0.24 });
      k.bola(0.34, 0x5e4230, { y: 0.66, z: 0.14, s: [0.85, 0.8, 1.1] }); // la joroba
      k.caja(0.56, 0.34, 0.26, 0x2e2016, { y: 0.3, z: 0.32 }); // la crin en cortina
      k.caja(0.5, 0.12, 0.5, 0x2e2016, { y: 0.78, z: 0.12, soloAlto: true });
      k.caja(0.26, 0.24, 0.3, 0x4a3220, { y: 0.16, z: 0.56, rx: 0.35 }); // cabeza baja
      k.caja(0.14, 0.08, 0.08, 0x1e140c, { y: 0.14, z: 0.72, soloAlto: true }); // morro
      k.cono(0.045, 0.26, 0xd8ccb0, { x: -0.14, y: 0.36, z: 0.58, rz: 1.25, rx: 0.7 });
      k.cono(0.045, 0.26, 0xd8ccb0, { x: 0.14, y: 0.36, z: 0.58, rz: -1.25, rx: 0.7 });
      k.caja(0.05, 0.3, 0.05, 0x2e2016, { y: 0.3, z: -0.44, rx: -0.4, soloAlto: true }); // cola
    },
  },
  {
    // 2. Riscón: bajo y ancho, pelo en mechones, cuernos en capas planas como pizarra hacia atrás; pezuñas claras.
    nombre: "riscón", alto: 0.22, pata: 0.22, grueso: 0.085, colorPata: 0xb8ac94, zDel: 0.2, zTras: -0.2, x: 0.12, lomo: 0.52,
    cuerpo: (k) => {
      k.caja(0.38, 0.28, 0.62, 0x7a6248, { y: 0.2 });
      for (let j = 0; j < 3; j++) k.caja(0.42, 0.06, 0.12, 0x5e4a36, { y: 0.24, z: -0.2 + j * 0.2, soloAlto: true }); // mechones
      k.caja(0.2, 0.2, 0.24, 0x6a5440, { y: 0.34, z: 0.36 });
      for (let j = 0; j < 3; j++)
        for (const lx of [-1, 1])
          k.caja(0.09, 0.035, 0.24 - j * 0.05, j & 1 ? 0x6a7078 : 0x545a62, { x: lx * (0.1 + j * 0.02), y: 0.53 + j * 0.045, z: 0.32 - j * 0.09, rx: -0.45, soloAlto: j === 2 });
    },
  },
  {
    // 3. Escarchón: largo y bajo, blanco azulado, púas romas en el lomo, patas delanteras como palas, cabeza estrecha.
    nombre: "escarchón", alto: 0.13, pata: 0.13, grueso: 0.07, colorPata: 0xc8d4dc, zDel: 0.28, zTras: -0.26, x: 0.13, ojos: [0.045, 0.27, 0.62], lomo: 0.36,
    cuerpo: (k) => {
      k.caja(0.3, 0.2, 0.82, 0xdfe8f0, { y: 0.11 });
      for (let j = 0; j < 4; j++) k.cono(0.05, 0.1, 0xf4f8fc, { y: 0.29, z: -0.27 + j * 0.18, soloAlto: j & 1 ? true : false });
      k.caja(0.14, 0.12, 0.26, 0xd2dce6, { y: 0.17, z: 0.52 });
      k.caja(0.02, 0.03, 0.03, 0x10141a, { x: -0.05, y: 0.25, z: 0.6, soloAlto: true });
      k.caja(0.02, 0.03, 0.03, 0x10141a, { x: 0.05, y: 0.25, z: 0.6, soloAlto: true });
      k.caja(0.14, 0.03, 0.12, 0xaebcc6, { x: -0.16, y: 0, z: 0.32 }); // palas
      k.caja(0.14, 0.03, 0.12, 0xaebcc6, { x: 0.16, y: 0, z: 0.32 });
    },
  },
  {
    // 4. Zahorillo: pájaro chico de patas largas y pico curvo largo, pardo arena. Se lee por el corro.
    nombre: "zahorillo", alto: 0.16, pata: 0.16, grueso: 0.02, colorPata: 0x6a5236, zDel: 0, zTras: 0, x: 0.04, lomo: 0.36,
    pies: [[-0.035, 0], [0.035, 0]],
    cuerpo: (k) => {
      k.bola(0.09, 0xc8a878, { y: 0.24, s: [0.85, 0.8, 1.3] });
      k.bola(0.055, 0xd2b488, { y: 0.34, z: 0.1, det: 0 });
      k.cono(0.014, 0.16, 0x3a2a1a, { y: 0.33, z: 0.14, rx: 1.95 }); // pico curvo
      k.caja(0.04, 0.02, 0.16, 0x9a7e56, { x: -0.08, y: 0.25, z: -0.02, rz: 0.3 }); // alas
      k.caja(0.04, 0.02, 0.16, 0x9a7e56, { x: 0.08, y: 0.25, z: -0.02, rz: -0.3 });
      k.caja(0.06, 0.02, 0.12, 0x8a6e48, { y: 0.24, z: -0.15, rx: 0.4, soloAlto: true }); // cola
    },
  },
  {
    // 5. Bocalodo: a ras del agua, dos bultos de ojos y una fila de escamas; cabeza ancha y chata, cola gruesa.
    nombre: "bocalodo", alto: 0.07, pata: 0.07, grueso: 0.07, colorPata: 0x2a4024, zDel: 0.16, zTras: -0.14, x: 0.17, ojos: [0.1, 0.2, 0.4], lomo: 0.24,
    cuerpo: (k) => {
      k.caja(0.38, 0.15, 0.5, 0x3c5a34, { y: 0.03 });
      k.caja(0.44, 0.1, 0.36, 0x34502e, { y: 0.05, z: 0.4 }); // cabeza ancha y chata
      k.caja(0.42, 0.02, 0.02, 0x10180e, { y: 0.07, z: 0.58, soloAlto: true }); // la boca enorme
      k.bola(0.05, 0x4a6a40, { x: -0.1, y: 0.16, z: 0.36, det: 0 }); // los dos bultos de ojos
      k.bola(0.05, 0x4a6a40, { x: 0.1, y: 0.16, z: 0.36, det: 0 });
      for (let j = 0; j < 4; j++) k.caja(0.1, 0.05, 0.1, 0x55744a, { y: 0.17, z: 0.16 - j * 0.14, ry: 0.78, soloAlto: j > 1 }); // escamas en placas
      k.cono(0.11, 0.5, 0x34502e, { y: 0.1, z: -0.24, rx: -PI / 2 });
    },
  },
  {
    // 6. Mañoso: trepador chico de brazos largos, cola en espiral, cara clara con anillos oscuros; algo robado en la mano.
    nombre: "mañoso", alto: 0.14, pata: 0.14, grueso: 0.04, colorPata: 0x5a4a36, zDel: 0.06, zTras: -0.08, x: 0.07, lomo: 0.48,
    cuerpo: (k) => {
      k.bola(0.12, 0x8a7a60, { y: 0.26, s: [0.9, 1.1, 0.9] });
      k.bola(0.085, 0x8a7a60, { y: 0.44, z: 0.05, det: 0 });
      k.caja(0.11, 0.07, 0.02, 0xe8dcc0, { y: 0.41, z: 0.13 }); // cara clara
      k.caja(0.035, 0.035, 0.01, 0x2a2018, { x: -0.03, y: 0.44, z: 0.14, soloAlto: true }); // anillos de los ojos
      k.caja(0.035, 0.035, 0.01, 0x2a2018, { x: 0.03, y: 0.44, z: 0.14, soloAlto: true });
      k.caja(0.035, 0.3, 0.035, 0x7a6a50, { x: -0.12, y: 0.06, z: 0.1, rx: -0.3 }); // brazos largos
      k.caja(0.035, 0.3, 0.035, 0x7a6a50, { x: 0.12, y: 0.06, z: 0.1, rx: -0.3 });
      k.punta(0.04, 0xe0b040, { x: 0.12, y: 0.06, z: 0.2, vari: 0, ao: false }); // lo robado (brilla al sol)
      k.caja(0.03, 0.03, 0.22, 0x6a5a40, { y: 0.2, z: -0.18, rx: -0.6 }); // cola
      k.caja(0.03, 0.12, 0.03, 0x6a5a40, { y: 0.3, z: -0.3, soloAlto: true }); // la espiral
      k.caja(0.03, 0.03, 0.08, 0x6a5a40, { y: 0.42, z: -0.27, soloAlto: true });
    },
  },
  {
    // 7. Cornamusgo: el más grande de la superficie: lomo alto cubierto de musgo y helechos, patas como troncos,
    // cabeza chica y baja con cuernos ramificados como raíces. Quieto, parece un montículo.
    nombre: "cornamusgo", alto: 0.42, pata: 0.42, grueso: 0.17, colorPata: 0x4e4030, zDel: 0.38, zTras: -0.38, x: 0.24, lomo: 1.25,
    cuerpo: (k) => {
      k.caja(0.72, 0.5, 1.2, 0x5e5038, { y: 0.36 });
      k.bola(0.52, 0x4e7a3a, { y: 0.86, s: [1.05, 0.62, 1.35] }); // el musgo del lomo
      for (let j = 0; j < 4; j++) k.cono(0.08, 0.26, j & 1 ? 0x6a9a48 : 0x5a8a3c, { x: (j - 1.5) * 0.15, y: 1.05, z: 0.28 - j * 0.2, rz: (j - 1.5) * 0.25, soloAlto: true }); // helechos
      k.caja(0.22, 0.2, 0.28, 0x4e4030, { y: 0.32, z: 0.72 });
      for (const lx of [-1, 1]) {
        k.caja(0.04, 0.32, 0.04, 0x6a5238, { x: lx * 0.1, y: 0.48, z: 0.7, rz: lx * -0.5 }); // cuernos de raíz
        k.caja(0.03, 0.18, 0.03, 0x6a5238, { x: lx * 0.22, y: 0.66, z: 0.66, rz: lx * 0.4, soloAlto: true });
        k.caja(0.03, 0.14, 0.03, 0x6a5238, { x: lx * 0.2, y: 0.62, z: 0.8, rx: 0.6, soloAlto: true });
      }
    },
  },
  {
    // 8. Brasilla: lagartija oscura del largo de un antebrazo con puntos que brillan en el lomo (verde frío).
    nombre: "brasilla", alto: 0.045, pata: 0.045, grueso: 0.03, colorPata: 0x1e241c, zDel: 0.08, zTras: -0.07, x: 0.07, lomo: 0.12,
    cuerpo: (k) => {
      k.caja(0.1, 0.06, 0.28, 0x2e3a30, { y: 0.02 });
      k.caja(0.08, 0.05, 0.09, 0x263028, { y: 0.03, z: 0.18 });
      k.cono(0.03, 0.24, 0x263028, { y: 0.05, z: -0.14, rx: -PI / 2 });
    },
    brillo: (k) => {
      for (let j = 0; j < 5; j++) k.punta(0.018, 0x7affb0, { x: (j & 1 ? 1 : -1) * 0.025, y: 0.085, z: 0.16 - j * 0.08, soloAlto: j > 2, ao: false, vari: 0 });
    },
  },
  {
    // 9. Velatriz: cuerpo largo segmentado color hueso, seis patas finas y altas, abdomen claro. Se lee por sus velos.
    nombre: "velatriz", alto: 0.3, pata: 0.32, grueso: 0.022, colorPata: 0xcfc4ac, zDel: 0.18, zTras: -0.18, x: 0.17, lomo: 0.48,
    pies: [[-0.17, 0.18], [0.17, 0.18], [-0.19, 0], [0.19, 0], [-0.17, -0.18], [0.17, -0.18]],
    cuerpo: (k) => {
      k.caja(0.16, 0.11, 0.18, 0xd8ccb2, { y: 0.27, z: 0.18 });
      k.caja(0.14, 0.1, 0.16, 0xccc0a6, { y: 0.29 });
      k.bola(0.14, 0xf0e8d6, { y: 0.34, z: -0.26, s: [1, 0.8, 1.45] }); // abdomen claro
      k.caja(0.1, 0.08, 0.1, 0xc0b49a, { y: 0.27, z: 0.32 });
      k.caja(0.02, 0.02, 0.08, 0x8a7e66, { x: -0.03, y: 0.26, z: 0.4, rx: 0.3, soloAlto: true }); // quelíceros
      k.caja(0.02, 0.02, 0.08, 0x8a7e66, { x: 0.03, y: 0.26, z: 0.4, rx: 0.3, soloAlto: true });
      k.caja(0.17, 0.015, 0.02, 0xa89c84, { y: 0.4, z: -0.18, soloAlto: true }); // segmentos del abdomen
      k.caja(0.19, 0.015, 0.02, 0xa89c84, { y: 0.42, z: -0.3, soloAlto: true });
    },
  },
  {
    // 10. Tamborilero: escarabajo del tamaño de un perro, caparazón pardo rojizo en anillos y un cuerno corto.
    nombre: "tamborilero", alto: 0.1, pata: 0.1, grueso: 0.035, colorPata: 0x3a2214, zDel: 0.14, zTras: -0.14, x: 0.16, lomo: 0.3,
    pies: [[-0.16, 0.14], [0.16, 0.14], [-0.18, 0], [0.18, 0], [-0.16, -0.14], [0.16, -0.14]],
    cuerpo: (k) => {
      k.bola(0.25, 0x8a4a30, { y: 0.13, s: [0.85, 0.62, 1.2] });
      k.caja(0.38, 0.02, 0.03, 0x5a2e1c, { y: 0.25, z: 0.05, soloAlto: true }); // los anillos del caparazón
      k.caja(0.4, 0.02, 0.03, 0x5a2e1c, { y: 0.25, z: -0.1, soloAlto: true });
      k.caja(0.16, 0.1, 0.12, 0x5a3020, { y: 0.1, z: 0.3 });
      k.cono(0.035, 0.15, 0x2e1c10, { y: 0.16, z: 0.36, rx: 0.9 }); // el cuerno con el que golpean la roca
    },
  },
  {
    // 11. Rumiapiedra: bulto lento de piel gris con placas como lajas, sin ojos, boca ancha de dientes planos.
    nombre: "rumiapiedra", alto: 0.17, pata: 0.17, grueso: 0.1, colorPata: 0x5e5e58, zDel: 0.22, zTras: -0.22, x: 0.16, lomo: 0.6,
    cuerpo: (k) => {
      k.caja(0.46, 0.34, 0.7, 0x8a8a84, { y: 0.15 });
      for (let j = 0; j < 5; j++) k.caja(0.3 - (j & 1) * 0.08, 0.05, 0.2, j & 1 ? 0xa4a29a : 0x9a9890, { x: (j & 1 ? 0.06 : -0.04), y: 0.48, z: 0.24 - j * 0.12, rx: -0.3, rz: (j & 1 ? 0.2 : -0.15), soloAlto: j > 2 });
      k.caja(0.32, 0.2, 0.22, 0x7e7e78, { y: 0.17, z: 0.44 });
      k.caja(0.3, 0.03, 0.02, 0x2a2a28, { y: 0.21, z: 0.55, soloAlto: true }); // boca ancha
      k.caja(0.24, 0.04, 0.02, 0xe0dccc, { y: 0.17, z: 0.56 }); // dientes planos
    },
  },
  {
    // 12. Oyelejos: cazador ciego de dos casillas, bajo y largo, con dos abanicos de piel fina como orejas enormes y
    // patas de garfio. Los abanicos se iluminan apenas (brillo tenue, sin ojos que brillen).
    nombre: "oyelejos", alto: 0.22, pata: 0.22, grueso: 0.06, colorPata: 0x3a2e2e, zDel: 0.55, zTras: -0.5, x: 0.2, lomo: 0.6,
    cuerpo: (k) => {
      k.caja(0.42, 0.28, 1.5, 0x6a5a5a, { y: 0.16 });
      k.caja(0.26, 0.2, 0.34, 0x5a4a4a, { y: 0.22, z: 0.9 });
      k.caja(0.02, 0.48, 0.46, 0xb48a7e, { x: -0.18, y: 0.34, z: 0.86, rz: 0.55 }); // abanicos de piel
      k.caja(0.02, 0.48, 0.46, 0xb48a7e, { x: 0.18, y: 0.34, z: 0.86, rz: -0.55 });
      k.cono(0.12, 0.6, 0x5a4a4a, { y: 0.26, z: -0.74, rx: -PI / 2 });
      for (let j = 0; j < 3; j++) k.caja(0.06, 0.06, 0.1, 0x4a3c3c, { y: 0.44, z: 0.4 - j * 0.4, soloAlto: true }); // espinazo
      for (const lx of [-1, 1]) for (const z of [0.55, -0.5]) k.cono(0.03, 0.1, 0x201818, { x: lx * 0.2, y: -0.04, z: z + 0.06, rx: 2.2, soloAlto: true }); // garfios
    },
    brillo: (k) => {
      for (const lx of [-1, 1]) for (let j = 0; j < 3; j++) k.caja(0.008, 0.4, 0.012, 0x6a3a30, { x: lx * (0.2 + j * 0.01), y: 0.36, z: 0.7 + j * 0.14, rz: lx * -0.55, soloAlto: j === 1, ao: false, vari: 0 });
    },
  },
  {
    // 13. Ascuana: salamandra larga, negra con grietas naranjas que brillan como brasa, cola gruesa, patas abiertas.
    nombre: "ascuana", alto: 0.06, pata: 0.07, grueso: 0.05, colorPata: 0x1e1410, zDel: 0.18, zTras: -0.16, x: 0.17, ojos: [0.06, 0.15, 0.48], lomo: 0.2,
    cuerpo: (k) => {
      k.caja(0.24, 0.12, 0.62, 0x2a1a14, { y: 0.03 });
      k.caja(0.18, 0.09, 0.2, 0x24160f, { y: 0.05, z: 0.4 });
      k.cono(0.1, 0.52, 0x24160f, { y: 0.08, z: -0.3, rx: -PI / 2 });
    },
    brillo: (k) => {
      for (let j = 0; j < 5; j++) k.caja(j & 1 ? 0.16 : 0.1, 0.012, 0.02, 0xff8a2a, { x: (j & 1 ? 0.02 : -0.03), y: 0.152, z: 0.24 - j * 0.11, ry: (j & 1 ? 0.5 : -0.4), soloAlto: j > 2, ao: false, vari: 0 });
      k.caja(0.02, 0.012, 0.26, 0xff6a1a, { y: 0.15, z: -0.42, soloAlto: true, ao: false, vari: 0 });
    },
  },
  {
    // 14. Albadón: el más alto de los no Grandes: blanco hueso, cuello largo, cabeza chica con un cuerno único en
    // espiral hacia atrás y una crin larga. Se lee por el blanco y la altura.
    nombre: "albadón", alto: 0.95, pata: 0.95, grueso: 0.08, colorPata: 0xe2dccc, zDel: 0.3, zTras: -0.32, x: 0.15, lomo: 1.42,
    cuerpo: (k) => {
      k.caja(0.42, 0.44, 0.92, 0xf2eee4, { y: 0.9 });
      k.caja(0.16, 0.82, 0.2, 0xf2eee4, { y: 1.12, z: 0.4, rx: 0.4 });
      k.caja(0.14, 0.15, 0.3, 0xece6d8, { y: 1.82, z: 0.74 });
      k.cono(0.04, 0.46, 0xd8c890, { y: 1.95, z: 0.66, rx: -1.15 }); // el cuerno en espiral, hacia atrás
      k.caja(0.06, 0.02, 0.02, 0xb8a870, { y: 2.05, z: 0.56, soloAlto: true });
      k.caja(0.06, 0.02, 0.02, 0xb8a870, { y: 2.12, z: 0.46, soloAlto: true });
      k.caja(0.05, 0.78, 0.12, 0xfcfaf4, { y: 1.2, z: 0.3, rx: 0.4 }); // crin larga
      k.caja(0.05, 0.6, 0.06, 0xfcfaf4, { y: 0.5, z: -0.48, rx: -0.15, soloAlto: true }); // cola
      k.caja(0.06, 0.04, 0.06, 0x2a2620, { x: -0.06, y: 1.88, z: 0.82, soloAlto: true }); // ojos
      k.caja(0.06, 0.04, 0.06, 0x2a2620, { x: 0.06, y: 1.88, z: 0.82, soloAlto: true });
    },
  },
];

function partesFauna(d: Detalle): ParteModelo[] {
  const out: ParteModelo[] = ESPECIES_3D.map((e, i) => parte(d, i < NUM_BASE_3D ? 300 + i : 340 + i, MAX, e.cuerpo, { colorPorInstancia: false, sombra: true, elegible: true }));
  // Pata: una unidad de alto que cuelga; la escala por especie la estira.
  out.push(parte(d, 320, MAX * 4, (k) => k.caja(1, 1, 1, 0xffffff, { y: -1, vari: 0.04 }), { sombra: true }));
  // Ojos de fiera.
  out.push(parte(d, 321, MAX, (k) => {
    k.bola(0.03, 0xff4a3a, { x: -0.05, det: 0, ao: false, vari: 0 });
    k.bola(0.03, 0xff4a3a, { x: 0.05, det: 0, ao: false, vari: 0 });
  }, { mat: "brillo", colorPorInstancia: false }));
  // Marca de caza: un chevrón rojo que flota.
  out.push(parte(d, 322, MAX, (k) => {
    k.caja(0.05, 0.2, 0.05, 0xe0533d, { x: -0.06, rz: 0.6, ao: false });
    k.caja(0.05, 0.2, 0.05, 0xe0533d, { x: 0.06, rz: -0.6, ao: false });
  }, { mat: "brillo", colorPorInstancia: false }));
  // 8e (C6): la marca de lo criado (FA_CRIADO): una cinta con su borla sobre el lomo. C2 (vista de la crianza): del
  // color de la ropa de su dueño (`colorCinta` de crianza.ts; ocre si es de todos, gris si está arisco).
  out.push(parte(d, 323, MAX, (k) => {
    k.caja(0.24, 0.035, 0.09, 0xffffff, { ao: false });
    k.caja(0.04, 0.11, 0.04, 0xd0d0d0, { x: 0.1, y: -0.1, ao: false });
  }, { colorPorInstancia: true }));
  // 8e (C6): lo que brilla de cada criatura (una parte por especie que lo tiene).
  for (const i of CON_BRILLO) out.push(parte(d, 360 + i, MAX, ESPECIES_3D[i].brillo!, { mat: "brillo", colorPorInstancia: false }));
  return out;
}

const NUM_BASE_3D = 8;
/** Pies de siempre: dos delante y dos detrás. */
const pies4 = (e: Especie): readonly (readonly [number, number])[] => [[-e.x, e.zDel], [e.x, e.zDel], [-e.x, e.zTras], [e.x, e.zTras]];
const PIES: readonly (readonly (readonly [number, number])[])[] = ESPECIES_3D.map((e) => e.pies ?? pies4(e));
/** Especies con brillo propio, en el orden de sus partes. */
const CON_BRILLO = ESPECIES_3D.map((e, i) => (e.brillo ? i : -1)).filter((i) => i >= 0);
const PATA = ESPECIES_3D.length, OJOS = PATA + 1, CAZA = PATA + 2, MARCA = PATA + 3, BRILLO0 = PATA + 4;
const BRILLO_DE = ESPECIES_3D.map((_, i) => (CON_BRILLO.indexOf(i) >= 0 ? BRILLO0 + CON_BRILLO.indexOf(i) : -1));
/** Triángulos de una especie con sus patas (para los topes de "Lo que cuesta" y las medidas). */
export function trisEspecie(sp: number, ps: readonly ParteModelo[], tris: (p: ParteModelo) => number): number {
  const b = BRILLO_DE[sp];
  return tris(ps[sp]) + PIES[sp].length * tris(ps[PATA]) + (b >= 0 ? tris(ps[b]) : 0);
}
const m = new Marco();
/** Para saber si se mueve: última posición y cuándo cambió. */
const previo = new Map<number, { x: number; y: number; t: number }>();

export function emitirAnimal(a: AnimalVista, t: number, detalle: Detalle, emitir: Emitir, anda: boolean, g?: Gesto | null): void {
  const e = ESPECIES_3D[a.sp];
  if (!e) return;
  const s = a.flags & FA_YOUNG ? 0.6 : 1;
  const fase = (a.id * 1.7) % (2 * PI);
  const w = Math.sin(t * 10 + fase) * (anda ? 0.5 : 0);
  const salto = anda ? Math.abs(Math.cos(t * 10 + fase)) * 0.03 : 0;
  // Peleas, parte 5 (caza.ts): el gesto. Agachada baja el cuerpo y encoge las patas; de lado cae sobre un costado (gira
  // sobre un eje a media altura y baja hasta apoyar el flanco).
  const ag = g ? g.agacha : 0, lad = g ? g.ladea : 0;
  const yaw = g && g.yaw !== undefined ? g.yaw : a.yaw;
  const piv = e.alto * 0.6 * s;
  const baja = ag * e.alto * 0.35 * s + (lad ? Math.abs(Math.sin(lad)) * Math.max(0, piv - (e.x + 0.06) * s) : 0);
  m.fijar(a.x + 0.5 + (g ? g.ox : 0), -a.z + salto + (g ? g.sube : 0) - baja, a.y + 0.5 + (g ? g.oz : 0), yaw, 0, s, lad, lad ? e.alto * 0.6 : 0);
  m.poner(emitir, a.sp, 0, 0, 0, 0, undefined, a.id);
  const b = BRILLO_DE[a.sp];
  if (b >= 0) m.poner(emitir, b, 0, 0, 0);
  const esc: [number, number, number] = [e.grueso * s, e.pata * s * (1 - ag * 0.35), e.grueso * s];
  const pies = PIES[a.sp];
  for (let j = 0; j < pies.length; j++) {
    // Las patas van en diagonal: la delantera izquierda con la trasera derecha.
    const sg = (j & 1 ? -1 : 1) * ((j >> 1) & 1 ? -1 : 1);
    m.punto(pies[j][0], e.alto * (1 - ag * 0.35), pies[j][1]);
    if (lad) emitir(PATA, m.px, m.py, m.pz, yaw, esc, e.colorPata, a.id, sg * w, lad);
    else emitir(PATA, m.px, m.py, m.pz, yaw, esc, e.colorPata, a.id, sg * w);
  }
  if (e.ojos && a.flags & FA_DANGEROUS) {
    m.punto(0, e.ojos[1], e.ojos[2]);
    emitir(OJOS, m.px, m.py, m.pz, yaw, s);
  }
  if (a.flags & FA_CRIADO) m.poner(emitir, MARCA, 0, (e.lomo ?? e.alto + 0.3) + 0.02, 0, 0, colorCinta(a.id));
  if (a.flags & (FA_MARKED | FA_HUNTED) && detalle !== "minimo") {
    m.punto(0, Math.max(1.1, (e.lomo ?? 0) + 0.4) + 0.05 * Math.sin(t * 3), 0);
    emitir(CAZA, m.px, m.py, m.pz, t * 1.5, 1);
  }
}

export const fauna: Modelo3D = {
  clave: "fauna",
  partes: partesFauna,
  instancias(f: FotoModelos, emitir: Emitir) {
    const t = f.ahora / 1000;
    tomarCrianza(f.snap.criaturas); // C2: los colores de las cintas
    // Peleas, parte 5: los gestos de la caza, las fieras y el ganado, y la presa que cayó (caza.ts).
    const cz = cazaDe(f);
    const ges = cz.gestos.size ? cz.gestos : null;
    for (const a of f.animales) {
      if (a.z < f.corte || a.z > f.hasta) continue;
      let p = previo.get(a.id);
      if (!p) previo.set(a.id, (p = { x: a.x, y: a.y, t: -1e9 }));
      if (Math.abs(p.x - a.x) + Math.abs(p.y - a.y) > 0.001) { p.x = a.x; p.y = a.y; p.t = f.ahora; }
      emitirAnimal(a, t, f.detalle, emitir, f.ahora - p.t < 250, ges ? ges.get(a.id) : null);
    }
    for (const { a, g } of cz.presas) {
      if (a.z < f.corte || a.z > f.hasta) continue;
      let p = previo.get(a.id);
      if (!p) previo.set(a.id, (p = { x: a.x, y: a.y, t: -1e9 }));
      if (Math.abs(p.x - a.x) + Math.abs(p.y - a.y) > 0.001) { p.x = a.x; p.y = a.y; p.t = f.ahora; }
      emitirAnimal(a, t, f.detalle, emitir, f.ahora - p.t < 250, g);
    }
    if (extras.length) {
      // MD5b: lo que otros modelos piden dibujar como animal (el Mudado de MD3 en su noche, desde dioses.ts).
      lista.length = 0;
      for (const fu of extras) fu(f, lista);
      for (const a of lista) {
        if (a.z < f.corte || a.z > f.hasta) continue;
        let p = previo.get(a.id);
        if (!p) previo.set(a.id, (p = { x: a.x, y: a.y, t: -1e9 }));
        if (Math.abs(p.x - a.x) + Math.abs(p.y - a.y) > 0.001) { p.x = a.x; p.y = a.y; p.t = f.ahora; }
        emitirAnimal(a, t, f.detalle, emitir, f.ahora - p.t < 250);
      }
    }
    if (previo.size > 2048) previo.clear();
  },
  // 8e (C6): luces reales solo en alto (ficha 8 y 13): una de cada cuatro brasillas da una luz chica, y la ascuana la
  // suya; el motor se queda con las más cercanas (su tope de luces).
  luces(f, luz) {
    if (f.detalle !== "alto") return;
    for (const a of f.animales) {
      if (a.z < f.corte || a.z > f.hasta) continue;
      if (a.sp === SP_BRASILLA && a.id % 4 === 0) luz(a.x + 0.5, -a.z + 0.3, a.y + 0.5, 3, 0.18);
      else if (a.sp === SP_ASCUANA) luz(a.x + 0.5, -a.z + 0.3, a.y + 0.5, 4, 0.35);
    }
  },
};

/**
 * MD5b: otra fuente de animales que no vienen en `f.animales` (el Mudado de MD3 anda en su noche como la criatura de su
 * esfera: lo agrega `src/tres/modelos/dioses.ts` en la casilla del colono). Se dibujan con las mismas partes, sin costo
 * de llamadas si la especie ya está a la vista.
 */
export type FuenteFauna = (f: FotoModelos, out: AnimalVista[]) => void;
const extras: FuenteFauna[] = [];
const lista: AnimalVista[] = [];
export function fuenteFaunaExtra(fu: FuenteFauna): void {
  extras.push(fu);
}
