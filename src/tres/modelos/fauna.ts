/**
 * Vista 3D, modelos: los animales (core/systems/fauna.ts, `SPECIES`), con la silueta de cada especie de su sprite
 * (art/creatures.ts): el corzuelo de patas largas y cuello alto, el hozador bajo y redondo con colmillos, el garrón
 * gris de lomo erizado, el tragaluz largo y pálido, el lanudo de lana clara con cuernos, la saltarena de orejas
 * largas, el ojoverde manchado y bajo, y el trotahongo con su sombrero de hongo en el lomo. Las fieras llevan ojos
 * rojos que brillan (además de su forma). Cuerpo y cabeza van en una pieza por especie; las cuatro patas son una sola
 * geometría estirada por especie, que se mece al andar. Las crías, a 0,6. La marca de caza flota encima.
 */
import type { AnimalVista, Detalle, Emitir, FotoModelos, Modelo3D, ParteModelo } from "./api";
import { parte, Marco } from "./comun";
import type { Forja } from "./geo";
import { FA_YOUNG, FA_MARKED, FA_HUNTED, FA_DANGEROUS } from "../../core/protocol";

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
];

function partesFauna(d: Detalle): ParteModelo[] {
  const out: ParteModelo[] = ESPECIES_3D.map((e, i) => parte(d, 300 + i, MAX, e.cuerpo, { colorPorInstancia: false, sombra: true, elegible: true }));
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
  // 8e (C1): cuerpo genérico de las criaturas fantásticas hasta que C6 haga sus modelos; el color va por instancia.
  out.push(parte(d, 323, MAX, (k) => {
    k.caja(0.26, 0.22, 0.5, 0xffffff, { y: 0.36 });
    k.caja(0.14, 0.13, 0.18, 0xffffff, { y: 0.44, z: 0.32 });
    k.caja(0.06, 0.05, 0.06, 0x222222, { y: 0.46, z: 0.42, soloAlto: true });
  }, { sombra: true, elegible: true }));
  return out;
}

/**
 * 8e (C1): las criaturas fantásticas (SPECIES 8 a 21) mientras no tengan su modelo (C6, `ESPECIES_3D`): el cuerpo
 * genérico con el color de cada una y su escala (alto, largo), y las patas de una especie parecida.
 */
export const CRIATURA_GENERICA: readonly { color: number; esc: [number, number, number]; patas: number }[] = [
  { color: 0x5a3e28, esc: [1.5, 1.6, 1.6], patas: 4 }, // bramador: pardo, joroba enorme
  { color: 0x7a6248, esc: [1.1, 0.9, 1], patas: 4 }, // riscón
  { color: 0xdfe8f0, esc: [0.9, 0.6, 1.4], patas: 1 }, // escarchón: blanco azulado, largo y bajo
  { color: 0xc8a878, esc: [0.4, 0.4, 0.4], patas: 5 }, // zahorillo
  { color: 0x3c5a34, esc: [1.2, 0.5, 1.6], patas: 3 }, // bocalodo
  { color: 0x8a7a60, esc: [0.5, 0.5, 0.6], patas: 5 }, // mañoso
  { color: 0x4e7a3a, esc: [2, 1.8, 2], patas: 4 }, // cornamusgo
  { color: 0x2e3a30, esc: [0.4, 0.3, 0.7], patas: 3 }, // brasilla
  { color: 0xe6dcc6, esc: [0.8, 0.5, 1.3], patas: 0 }, // velatriz
  { color: 0x8a4a30, esc: [0.8, 0.6, 0.9], patas: 1 }, // tamborilero
  { color: 0x8a8a84, esc: [1.2, 0.8, 1.2], patas: 1 }, // rumiapiedra
  { color: 0x6a5a5a, esc: [1.2, 0.7, 2], patas: 2 }, // oyelejos
  { color: 0x2a1a14, esc: [0.7, 0.4, 1.2], patas: 3 }, // ascuana
  { color: 0xf2eee4, esc: [1.6, 2.2, 1.6], patas: 0 }, // albadón: blanco hueso, altísimo
];
const NUM_BASE_3D = 8;

const PATA = ESPECIES_3D.length, OJOS = PATA + 1, CAZA = PATA + 2, GENERICO = PATA + 3;
const m = new Marco();
/** Para saber si se mueve: última posición y cuándo cambió. */
const previo = new Map<number, { x: number; y: number; t: number }>();

export function emitirAnimal(a: AnimalVista, t: number, detalle: Detalle, emitir: Emitir, anda: boolean): void {
  const g = a.sp >= ESPECIES_3D.length ? CRIATURA_GENERICA[a.sp - NUM_BASE_3D] : undefined;
  const e = g ? ESPECIES_3D[g.patas] : ESPECIES_3D[a.sp];
  if (!e) return;
  const s = a.flags & FA_YOUNG ? 0.6 : 1;
  const fase = (a.id * 1.7) % (2 * PI);
  const w = Math.sin(t * 10 + fase) * (anda ? 0.5 : 0);
  const salto = anda ? Math.abs(Math.cos(t * 10 + fase)) * 0.03 : 0;
  m.fijar(a.x + 0.5, -a.z + salto, a.y + 0.5, a.yaw, 0, s);
  if (g) {
    m.punto(0, 0, 0);
    emitir(GENERICO, m.px, m.py, m.pz, a.yaw, [g.esc[0] * s, g.esc[1] * s, g.esc[2] * s], g.color, a.id);
  } else m.poner(emitir, a.sp, 0, 0, 0, 0, undefined, a.id);
  const esc: [number, number, number] = [e.grueso * s, e.pata * s, e.grueso * s];
  const pata = (x: number, z: number, ang: number) => {
    m.punto(x, e.alto, z);
    emitir(PATA, m.px, m.py, m.pz, a.yaw, esc, e.colorPata, a.id, ang);
  };
  pata(-e.x, e.zDel, w);
  pata(e.x, e.zDel, -w);
  pata(-e.x, e.zTras, -w);
  pata(e.x, e.zTras, w);
  if (e.ojos && a.flags & FA_DANGEROUS) {
    m.punto(0, e.ojos[1], e.ojos[2]);
    emitir(OJOS, m.px, m.py, m.pz, a.yaw, s);
  }
  if (a.flags & (FA_MARKED | FA_HUNTED) && detalle !== "minimo") {
    m.punto(0, 1.1 + 0.05 * Math.sin(t * 3), 0);
    emitir(CAZA, m.px, m.py, m.pz, t * 1.5, 1);
  }
}

export const fauna: Modelo3D = {
  clave: "fauna",
  partes: partesFauna,
  instancias(f: FotoModelos, emitir: Emitir) {
    const t = f.ahora / 1000;
    for (const a of f.animales) {
      if (a.z < f.corte || a.z > f.hasta) continue;
      let p = previo.get(a.id);
      if (!p) previo.set(a.id, (p = { x: a.x, y: a.y, t: -1e9 }));
      if (Math.abs(p.x - a.x) + Math.abs(p.y - a.y) > 0.001) { p.x = a.x; p.y = a.y; p.t = f.ahora; }
      emitirAnimal(a, t, f.detalle, emitir, f.ahora - p.t < 250);
    }
    if (previo.size > 2048) previo.clear();
  },
};
