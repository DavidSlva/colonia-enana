/**
 * Vista 3D, modelos: el colono por partes (instanciado). Proporciones enanas: cabeza grande, tronco ancho de barril,
 * piernas cortas, barba que tapa el pecho. Cada parte es una geometría para todos los colonos y el color de cada uno
 * (túnica, piel, pelo, gorro de `dwarfLook`, los mismos de su sprite) va por instancia; así 500 colonos cuestan unas
 * 15 llamadas de dibujo. Lo que se sabe se ve (cimiento 19): la herramienta de la mano con el tinte de su material, su
 * desgaste y su atadura; el odre al cinto; el abrigo de piel, de cuero curtido (con abarcas) o de tela, con el motivo de
 * la cultura en el borde; el delantal de quien curte; la chispa de la mano encendida; la venda del herido; el casco y
 * el escudo del reclutado; la pose de hilar con el huso que gira; la azuela; el aprendiz que alcanza; el niño con su
 * vasijita; cargar el bulto o la presa; soplar la brasa de rodillas.
 *
 * Animación por partes y barata (sin esqueleto ni mezclas): cada parte gira alrededor de su articulación (cadera,
 * hombro, cuello) con un seno del reloj; andar (piernas y brazos opuestos y un saltito), trabajar (golpe de la
 * herramienta según cuál sea), comer (sentado, la mano a la boca), dormir (acostado; con manta si tiene cama), muerto
 * (boca abajo y apagado).
 */
import type { ColonoVista, Detalle, Emitir, FotoModelos, Modelo3D, ParteModelo } from "./api";
import { parte as parteComun, Marco, Capas, type ClaseMat } from "./comun";
import type { Forja } from "./geo";
import { azar, hexDe, mezcla, tono } from "./geo";
import { dwarfLook } from "../../art/dwarf";
import {
  FLAG_CHILD, FLAG_ELDER, FLAG_DRAFTED, FLAG_BED, FLAG_VENDA, FLAG_ABRIGO, FLAG_ODRE, GEAR_CHISPA, FLAG_APRENDIZ, FLAG_JUGUETE,
  FLAG_HILA, FLAG_AZUELA, FLAG_CURTE, FLAG_ABARCAS, FLAG_TELA, MANO_ARMA, MANO_ARMA_DESDE, MANO_ARMA_HASTA, escudoDeGear, cascoDeGear,
} from "../../core/protocol";
import { ESTILO_COLORES } from "../../content/formas";
import { vivo } from "../aspecto";
import { secuelasDe, esCojo } from "./secuelas";
import { CLAN } from "./defensa";
import { sin9f } from "./guerra";
import {
  CUI_POSE, CUI_ARRODILLA, CUI_CARGA, CUI_ACOSTADO, CUI_CARGADO, CUI_MANO_SHIFT, CUI_MANO_CUENCO, CUI_MANO_HILO, CUI_MANO_VARAS,
  CUI_VENDA_CABEZA, CUI_VENDA_BRAZO, CUI_VENDA_PIERNA, CUI_TABLILLA_BRAZO, CUI_TABLILLA_PIERNA, CUI_CABESTRILLO, CUI_FIEBRE, CUI_EN_CAMA, CUI_TOS, CUI_MANTA,
} from "../../core/protocol";
import { giroContraPared } from "./comun";
import { peleaDe, type Actor, type Cuerpo } from "./pelea";
import { llegadaDe } from "./llegada";
import { asaltoDe } from "./asalto";
import { cazaDe } from "./caza";
import { gearArma } from "../../core/protocol";
import { KArma, kitsDe, ROJO_ELLOS, type Kit } from "../kit-era";

/** Las partes del enano usan su material (piso de luz y borde cálido) salvo que pidan otro (lo que brilla). */
const parte = (d: Detalle, semilla: number, max: number, f: (k: Forja) => void,
  o: { mat?: ClaseMat; sombra?: boolean; colorPorInstancia?: boolean; elegible?: boolean } = {}): ParteModelo =>
  parteComun(d, semilla, max, f, { mat: "enano", ...o });

const MAX = 1024;
const PI = Math.PI;

/** Actividad (core/agents.ts `Activity`). */
const IDLE = 0, WALK = 1, WORK = 2, EAT = 3, SLEEP = 4, DEAD = 5;
/** Manos (art/dwarf.ts `Hand`). */
const H = {
  None: 0, Bare: 1, PickStone: 2, PickPolished: 3, Spear: 4, SpearHard: 5, SpearWood: 6, Harpoon: 7, HarpoonCord: 8, Skewer: 9,
  Hammer: 10, Basket: 11, Stalks: 12, DigStick: 13, Carry: 14, CarryPrey: 15, Blow: 16, Hoe: 17, Sickle: 18, Clay: 19,
} as const;

/** Tinte de la cabeza de la herramienta por material (Tinte de content/formas.ts; los de art/dwarf.ts, el claro). */
export const TINTE = [0xa8a298, 0x3c3848, 0xd6d4ce, 0xaaa398, 0x8e7c66, 0xefe4c8, 0xd8d4ca, 0xe2c25a, 0xa8603e, 0x9a6a40, 0xc8903c, 0xd0d8e0,
  // Fase 10, tramo 10i (agregados al final): cobre rojizo (12), hierro gris azulado (13) y hierro colado oscuro (14).
  0xc4673a, 0x7c8494, 0x4a4c52];
/** Fase 9, tramo 9c: color de la rodela y del casco por material (escudoDeGear / cascoDeGear de protocol.ts). */
export const RODELA_COL = [0, 0xd8c078, 0x8a5a32, 0xc8903c];
export const CASCO_COL = [0, 0x7a5232, 0x9a6a40, 0x9aa0a8];
const PIEL = 0x7a5232, CUERO = 0x9a6a40, TELA = 0xd8cfb4;
const CANAS = 0xd9d4c8;
/** La cabeza (desde el cuello) y los ojos: de aquí cuelgan las cejas, el velo de los ojos claros, el parche y el sudor. */
const CABEZA_R = 0.152, CABEZA_Y = 0.145, OJO_X = 0.056, OJO_Y = 0.17;
/** La bota oscurece la calza (se multiplica por su color). */
const BOTA = 0xa8704a;
/** Calzas: tonos de tierra, uno por persona (rediseño 2026-12-24: la variedad también de la cintura para abajo). */
const CALZAS = [0xa8743e, 0x8a5a3a, 0x6f8a42, 0x4f74a6, 0x9a5048, 0x7a6a9a, 0x5a9284, 0xb89048];

// --------------------------------------------------------------------------------------------- partes

/** Índices de las partes (el orden de `partes()`). */
const P = {
  tronco: 0, pierna: 1, brazo: 2, mano: 3, cabeza: 4, pelo: 5, barbaLarga: 6, barbaCorta: 7, barbaHorca: 8, barbaTrenzas: 9,
  capucha: 10, gorro: 11, casco: 12, escudo: 13, abrigo: 14, motivo: 15, delantal: 16, abarca: 17, odre: 18, chispa: 19,
  venda: 20, manta: 21, huso: 22, copo: 23, juguete: 24, bulto: 25, presa: 26,
  mangoCorto: 27, mangoMedio: 28, mangoLargo: 29, cabPico: 30, cabPulido: 31, punta: 32, puntaArpon: 33, cuerda: 34,
  espeton: 35, percutor: 36, cesto: 37, haz: 38, hojaAzada: 39, hojaHoz: 40, hojaAzuela: 41, barro: 42, atadura: 43, brillo: 44, banderin: 45,
  // Fase 9, tramo 9c (agregadas al final): las armas y armaduras de verdad.
  rodela: 46, cascoPieza: 47, astaGuerra: 48, tiraGuerra: 49, puntaGuerra: 50, cabMaza: 51, honda: 52, bolsaPiedras: 53, hojaHacha: 54, hojaDura: 55, filo: 56,
  // Fase 9, tramo 9f (agregadas al final): la vara del enviado con sus cintas (W11) y la faja de la prenda (W12).
  vara: 57, cintas: 58, faja: 59,
  // Enfermería E5 (agregadas al final): la venda donde está la herida, la tablilla, el cabestrillo, lo que tiene en la
  // mano quien atiende (cuenco, hilo, vara) y el sudor de la fiebre.
  vendaBrazo: 60, vendaPierna: 61, tablillaPierna: 62, tablillaBrazo: 63, cabestrillo: 64, cuenco: 65, hilo: 66, varaCura: 67, sudor: 68,
  // Enfermería E4 (agregadas al final): la manta parda sobre los hombros del enfermo y el soplo de la tos.
  mantaHombros: 69, soplo: 70,
  // "Magia y dioses", MD5 (agregadas al final): el halo de quien vela, el cincel de quien graba, el temblor de luz en
  // los ojos de lo muy hondo (y los ojos claros del brebaje de MD4) y el cuenco del brebaje.
  halo: 71, cincel: 72, ojosClaros: 73, brebaje: 74,
  // MD5b (las costuras con MD3 y MD4, agregadas al final): la cuchara de quien cuece y el velo gris del maldito.
  cuchara: 75, veloMaldito: 76,
  // Rediseño 2026-12-24 (agregada al final): las cejas de quien no tiene barba (los niños; los adultos las llevan con
  // la barba, del color del pelo).
  cejas: 77,
  // Fase 10, tramo 10i (agregadas al final): la pala de quien palea la carbonera y el martillo de quien rompe el molde.
  palaHoja: 78, martilloCab: 79,
  // La guerra, parte 8, la vista (agregadas al final): lo de cada era en la batalla (`src/tres/kit-era.ts`): pica,
  // ballesta, arcabuz y fusil; el escudo grande del muro y el largo pintado; yelmo con cresta, celada, morrión, casco
  // de plato, de acero y cerrado; el peto y la radio del cabo.
  pica: 80, ballesta: 81, arcabuz: 82, fusil: 83, escudoGrande: 84, escudoLargo: 85,
  yelmoCresta: 86, celada: 87, morrion: 88, cascoPlato: 89, cascoAcero: 90, cascoCerrado: 91, peto: 92, radio: 93,
} as const;
export const PARTES_COLONO = Object.keys(P);

function partesColono(d: Detalle): ParteModelo[] {
  const a = d === "alto";
  const sombra = { sombra: true };
  const fijo = { colorPorInstancia: false, sombra: true };
  const out: ParteModelo[] = [];
  // Rediseño 2026-12-24 ("Me gustaría que los enanos tengan un diseño más bonito", decisión en docs/decisiones.md):
  // el mismo esqueleto (hombros, cadera y cuello en su sitio: todo lo que cuelga del colono sigue donde estaba) con
  // formas que se leen. Lo que da la silueta y la cara va también en bajo, con pocas caras: el tronco es un torno con
  // hombros, la cabeza un globo con nariz, ojos y orejas (los ojos en bajo son placas de dos triángulos), las cejas van
  // con la barba (color del pelo), la capucha cae atrás con su borla y el gorro tiene su vuelta y su borla.
  const nT = a ? 8 : 6, giroT = PI / nT, anchoT: [number, number, number] = [1.06, 1, 0.92];
  // tronco: la túnica con hombros redondos, el cinto (oscuro: lo multiplica el color de la túnica) y la hebilla.
  out[P.tronco] = parte(d, 11, MAX, (k) => {
    k.torno(a
      ? [[0.212, 0.165], [0.21, 0.3], [0.214, 0.44], [0.19, 0.53], [0.135, 0.605], [0.06, 0.645]]
      : [[0.21, 0.165], [0.214, 0.46], [0.165, 0.585], [0.065, 0.645]], 0xffffff, { ry: giroT, s: anchoT, lados: nT, vari: 0.04 });
    k.cil(0.224, 0.224, 0.052, 0x4a3c30, { y: 0.278, ry: giroT, s: anchoT, lados: nT, abierto: true, vari: 0, ao: false });
    const zf = 0.224 * Math.cos(PI / nT) * anchoT[2] + 0.004;
    if (a) k.caja(0.066, 0.048, 0.022, 0xf2dca0, { y: 0.28, z: zf, ao: false, vari: 0 });
    else k.placa(0.066, 0.048, 0xf2dca0, { y: 0.304, z: zf, ao: false, vari: 0 });
  }, { ...sombra, elegible: true });
  // pierna: cuelga de la cadera; la calza más ancha arriba (color de cada uno) y la bota, que la oscurece.
  out[P.pierna] = parte(d, 12, MAX * 2, (k) => {
    k.cil(0.074, 0.058, 0.2, 0xffffff, { y: -0.2, lados: a ? 7 : 5, abierto: true, ao: false, vari: 0.05 });
    if (a) {
      k.caja(0.122, 0.09, 0.15, BOTA, { y: -0.27, z: 0.005, ao: false });
      k.bola(0.062, BOTA, { y: -0.243, z: 0.07, s: [1, 0.6, 1.1], det: 0, ao: false }); // la puntera redonda
    } else k.caja(0.124, 0.09, 0.175, BOTA, { y: -0.27, z: 0.02, ao: false });
  }, sombra);
  // brazo: la manga más ancha en el hombro; en alto, el puño. La mano (abajo) se toca con la manga en los dos detalles.
  out[P.brazo] = parte(d, 13, MAX * 2, (k) => {
    k.cil(0.062, 0.049, 0.25, 0xffffff, { y: -0.215, lados: a ? 6 : 5, vari: 0.04, ao: false });
    k.cil(0.056, 0.056, 0.04, 0xcfc8c0, { y: -0.228, lados: 6, abierto: true, soloAlto: true, ao: false });
  }, sombra);
  // mano: manopla (en alto con el pulgar adelante).
  out[P.mano] = parte(d, 14, MAX * 2, (k) => {
    if (a) k.bola(0.052, 0xffffff, { s: [1, 1.1, 0.85], det: 0, ao: false });
    else k.punta(0.054, 0xffffff, { s: [0.95, 1.15, 0.8], ao: false });
  }, {});
  // cabeza: grande y redonda, con la nariz de papa, los ojos y las orejas (oscuros y rosados: los multiplica la piel).
  // Origen en el cuello.
  out[P.cabeza] = parte(d, 15, MAX, (k) => {
    k.globo(CABEZA_R, 0xffffff, { y: CABEZA_Y, u: a ? 10 : 8, v: a ? 6 : 4, ry: a ? 0 : PI / 8, s: [1.02, 0.96, 0.98], ao: false, vari: 0.03 });
    if (a) k.bola(0.046, 0xf6cbbb, { y: 0.128, z: 0.152, s: [0.9, 0.82, 1], det: 0, ao: false });
    else k.punta(0.05, 0xf6cbbb, { y: 0.128, z: 0.15, s: [0.85, 0.75, 1], ao: false });
    for (const l of [-1, 1]) {
      k.placa(0.034, 0.042, 0x1c1410, { x: l * OJO_X, y: OJO_Y, z: 0.142, ao: false, vari: 0 });
      k.punta(0.042, 0xeed6c8, { x: l * 0.15, y: 0.135, s: [0.5, 1, 0.75], ao: false });
    }
  }, sombra);
  // pelo: la coronilla y la nuca (se ve sin gorro y bajo el gorro; la capucha la tapa y no se dibuja).
  out[P.pelo] = parte(d, 16, MAX, (k) => {
    k.globo(0.163, 0xffffff, { y: 0.15, z: -0.012, rx: -0.9, u: a ? 10 : 7, v: a ? 4 : 2, hasta: 1.85, ao: false, vari: 0.06 });
  }, {});
  // Lo de todas las barbas: las cejas pobladas (un poco caídas hacia adentro: el ceño del enano), el bigote que cae a
  // los lados y la barba que envuelve la quijada.
  const cejas = (k: import("./geo").Forja) => {
    for (const l of [-1, 1]) k.placa(0.064, 0.024, 0xffffff, { x: l * 0.058, y: 0.207, z: 0.136, rz: l * 0.18, ao: false });
  };
  const bigote = (k: import("./geo").Forja) => {
    for (const l of [-1, 1]) k.punta(0.03, 0xf4f4f4, { x: l * 0.05, y: 0.092, z: 0.172, rz: -l * 0.45, s: [2.1, 0.8, 0.9], ao: false });
  };
  const quijada = (k: import("./geo").Forja) => {
    cejas(k);
    bigote(k);
    k.cil(0.158, 0.135, 0.115, 0xffffff, { y: 0, z: 0.055, lados: a ? 10 : 6, ry: a ? PI / 10 : PI / 6, s: [1.02, 1, 0.85], abierto: true, ao: false });
  };
  // Larga: la barba en pala que baja hasta el cinto (en alto, con un bulto más que le da volumen).
  out[P.barbaLarga] = parte(d, 17, MAX, (k) => {
    quijada(k);
    k.torno(a ? [[0.03, -0.33], [0.1, -0.25], [0.145, -0.13], [0.152, 0.0], [0.13, 0.06]] : [[0.035, -0.32], [0.14, -0.14], [0.15, 0.05]], 0xffffff,
      { y: 0.02, z: 0.125, rx: -0.3, s: [1, 1, 0.45], lados: a ? 8 : 5, ao: false });
    k.bola(0.105, 0xececec, { y: -0.05, z: 0.15, s: [1.25, 1, 0.55], det: 0, ao: false, soloAlto: true });
  }, sombra);
  // Corta: redonda en el mentón, con un mechón.
  out[P.barbaCorta] = parte(d, 18, MAX, (k) => {
    quijada(k);
    if (a) k.bola(0.1, 0xffffff, { y: 0.0, z: 0.12, s: [1.3, 0.85, 0.75], det: 0, ao: false });
    else k.punta(0.11, 0xffffff, { y: 0.0, z: 0.12, s: [1.25, 0.8, 0.72], ao: false });
    k.cono(0.06, 0.11, 0xececec, { y: -0.02, z: 0.15, rx: PI - 0.3, lados: a ? 6 : 4, ao: false });
  }, sombra);
  // Horca: dos puntas que se abren.
  out[P.barbaHorca] = parte(d, 19, MAX, (k) => {
    quijada(k);
    for (const l of [-1, 1]) k.cono(0.072, 0.26, 0xffffff, { x: l * 0.058, y: 0.02, z: 0.13, rx: PI - 0.3, rz: -l * 0.18, s: [1, 1, 0.6], lados: a ? 7 : 5, ao: false });
  }, sombra);
  // Trenzas: barba corta al medio y dos trenzas con su cuenta (en alto, atadas con una vuelta).
  out[P.barbaTrenzas] = parte(d, 20, MAX, (k) => {
    quijada(k);
    k.cono(0.12, 0.16, 0xffffff, { y: 0.02, z: 0.12, rx: PI - 0.3, s: [1, 1, 0.55], lados: a ? 7 : 5, ao: false });
    for (const l of [-1, 1]) {
      const x = l * 0.075;
      k.cil(0.026, 0.03, 0.22, 0xffffff, { x, y: -0.22, z: 0.17, rx: -0.15, lados: a ? 6 : 4, abierto: true, ao: false });
      if (a) k.bola(0.033, 0x9a9488, { x, y: -0.225, z: 0.17, det: 0, ao: false }); // cuenta de la trenza
      else k.punta(0.034, 0x9a9488, { x, y: -0.225, z: 0.17, ao: false });
    }
  }, sombra);
  // capucha: el capuchón que enmarca la cara, la punta larga que cae atrás con su borla y la esclavina corta sobre
  // los hombros. La borla es más clara que la tela (la multiplica el color del gorro).
  out[P.capucha] = parte(d, 21, MAX, (k) => {
    // El capuchón es un casquete inclinado hacia atrás: arriba deja ver las cejas, a los lados baja hasta la quijada
    // y atrás cubre la nuca.
    k.globo(0.178, 0xe6e6e6, { y: 0.148, z: -0.008, rx: -1.16, u: a ? 10 : 7, v: a ? 5 : 3, hasta: 2.29, ao: false, vari: 0.05 });
    k.cono(0.072, 0.23, 0xdadada, { y: 0.27, z: -0.12, rx: -1.75, lados: a ? 7 : 5, ao: false });
    if (a) k.bola(0.05, 0xffffff, { y: 0.23, z: -0.345, det: 0, ao: false });
    else k.punta(0.052, 0xffffff, { y: 0.23, z: -0.345, ao: false });
    k.cil(0.17, 0.285, 0.13, 0xd2d2d2, { y: -0.11, lados: a ? 8 : 6, ry: a ? PI / 8 : PI / 6, s: [1.06, 1, 0.95], abierto: true, ao: false });
  }, sombra);
  // gorro: de punto, con la vuelta, la copa un poco ladeada y la borla arriba.
  out[P.gorro] = parte(d, 22, MAX, (k) => {
    const n = a ? 10 : 7;
    k.cil(0.165, 0.167, 0.058, 0xc4c4c4, { y: 0.222, lados: n, abierto: true, ao: false, vari: 0.03 });
    k.globo(0.16, 0xeaeaea, { y: 0.262, u: n, v: a ? 3 : 2, hasta: PI / 2, s: [1, 1.15, 1], rz: 0.1, ao: false });
    if (a) k.bola(0.054, 0xffffff, { x: -0.024, y: 0.465, det: 0, ao: false });
    else k.punta(0.058, 0xffffff, { x: -0.022, y: 0.465, ao: false });
  }, sombra);
  // casco del reclutado: casquete que deja ver los ojos, con el nasal y (en alto) el borde.
  out[P.casco] = parte(d, 23, MAX, (k) => {
    k.globo(0.172, 0x9aa0a8, { y: 0.15, u: a ? 10 : 7, v: a ? 3 : 2, hasta: 1.35, s: [1, 0.95, 1], ao: false });
    k.caja(0.03, 0.08, 0.03, 0x7a8088, { y: 0.125, z: 0.165, ao: false });
    k.cil(0.176, 0.176, 0.022, 0x6a7078, { y: 0.184, lados: 10, abierto: true, ao: false, soloAlto: true });
  }, fijo);
  out[P.escudo] = parte(d, 24, MAX, (k) => {
    k.cil(0.15, 0.15, 0.035, 0xffffff, { rx: PI / 2, z: 0.02, ao: false });
    k.bola(0.04, 0x9aa0a8, { z: 0.06, det: 0, ao: false });
  }, sombra);
  // abrigo: esclavina sobre los hombros y la capa a la espalda, con el cuello de pelo (piel, cuero o tela por instancia).
  out[P.abrigo] = parte(d, 25, MAX, (k) => {
    k.cil(0.17, 0.25, 0.12, 0xffffff, { y: 0.5 });
    k.caja(0.42, 0.34, 0.06, 0xf0f0f0, { y: 0.26, z: -0.17, rx: 0.08 });
    k.aro(0.15, 0.035, 0xffffff, { y: 0.61, soloAlto: true });
  }, sombra);
  out[P.motivo] = parte(d, 26, MAX, (k) => {
    k.caja(0.43, 0.04, 0.065, 0xffffff, { y: 0.27, z: -0.18, ao: false });
    k.aro(0.25, 0.018, 0xffffff, { y: 0.5, ao: false });
  }, {});
  out[P.delantal] = parte(d, 27, MAX, (k) => {
    k.caja(0.27, 0.32, 0.03, 0x6b5a3a, { y: 0.17, z: 0.205 });
    k.caja(0.27, 0.03, 0.032, 0x8f7a52, { y: 0.47, z: 0.205, soloAlto: true });
    k.caja(0.06, 0.04, 0.033, 0x463a24, { x: 0.05, y: 0.3, z: 0.207, soloAlto: true }); // mancha
  }, fijo);
  out[P.abarca] = parte(d, 28, MAX * 2, (k) => {
    k.caja(0.145, 0.025, 0.21, 0xdcbc8a, { y: -0.285, z: 0.022, ao: false });
    k.caja(0.15, 0.022, 0.03, 0x5a3a1e, { y: -0.245, z: 0.06, ao: false });
    k.caja(0.15, 0.022, 0.03, 0x5a3a1e, { y: -0.21, z: 0.0, ao: false, soloAlto: true });
  }, fijo);
  out[P.odre] = parte(d, 29, MAX, (k) => {
    k.bola(0.075, 0x6e4a2c, { s: [0.75, 1, 0.6], ao: false });
    k.cil(0.02, 0.025, 0.05, 0xb08a5a, { y: 0.06, ao: false });
  }, fijo);
  out[P.chispa] = parte(d, 30, MAX, (k) => {
    k.punta(0.05, 0xffd75a, { ao: false, vari: 0 });
    k.punta(0.03, 0xfff6cf, { ry: PI / 4, s: [1, 1.8, 1], ao: false, vari: 0, soloAlto: true });
  }, { mat: "brillo", colorPorInstancia: false });
  out[P.venda] = parte(d, 31, MAX, (k) => {
    k.cil(0.156, 0.156, 0.045, 0xefe6cf, { y: 0.2, ao: false });
    k.caja(0.04, 0.035, 0.02, 0x5f8a3a, { y: 0.205, z: 0.156, ao: false });
  }, fijo);
  out[P.manta] = parte(d, 32, MAX, (k) => k.caja(0.48, 0.06, 0.62, 0xc8b490, { y: 0.36, z: -0.34, ao: false }), fijo);
  // huso: la hebra que baja de la mano, el palo y la tortera (gira con el giro de la instancia).
  out[P.huso] = parte(d, 33, MAX, (k) => {
    k.caja(0.008, 0.2, 0.008, 0xe8dfc6, { y: -0.2, ao: false, vari: 0 });
    k.cil(0.008, 0.008, 0.18, 0x5e3e20, { y: -0.36, ao: false });
    k.cil(0.045, 0.045, 0.018, 0x8a847a, { y: -0.33, lados: a ? 7 : 5, ao: false });
    k.caja(0.09, 0.012, 0.012, 0x6a645a, { y: -0.322, ao: false, soloAlto: true }); // raya que deja ver que gira
  }, fijo);
  out[P.copo] = parte(d, 34, MAX, (k) => k.bola(0.065, 0xe8dfc6, { s: [1, 0.8, 1.2], ao: false }), fijo);
  out[P.juguete] = parte(d, 35, MAX, (k) => {
    k.bola(0.04, 0xb0683a, { ao: false, det: 0 });
    k.cil(0.025, 0.02, 0.025, 0xd89a6a, { y: 0.03, ao: false });
  }, fijo);
  out[P.bulto] = parte(d, 36, MAX, (k) => {
    k.bola(0.15, 0x9a7650, { s: [1.1, 0.85, 0.75], ao: false });
    k.aro(0.14, 0.012, 0xc9a860, { rx: PI / 2, ao: false, soloAlto: true });
  }, fijo);
  out[P.presa] = parte(d, 37, MAX, (k) => {
    k.caja(0.56, 0.11, 0.13, 0x9a7650, { ao: false });
    k.caja(0.1, 0.09, 0.1, 0x9a7650, { x: 0.32, y: 0.01, ao: false });
    for (const x of [-0.22, -0.16, 0.18, 0.24]) k.caja(0.03, 0.14, 0.03, 0x4e3a28, { x, y: -0.13, ao: false, soloAlto: x === -0.16 || x === 0.18 });
  }, fijo);
  // Herramientas: el mango en su largo (madera) y la cabeza por separado (el color de la instancia es su tinte).
  const madera = 0x8a5e36;
  out[P.mangoCorto] = parte(d, 40, MAX, (k) => k.cil(0.018, 0.02, 0.38, madera, { y: -0.06, ao: false, lados: a ? 6 : 4 }), fijo);
  out[P.mangoMedio] = parte(d, 41, MAX, (k) => k.cil(0.018, 0.02, 0.56, madera, { y: -0.1, ao: false, lados: a ? 6 : 4 }), fijo);
  out[P.mangoLargo] = parte(d, 42, MAX, (k) => {
    k.cil(0.017, 0.02, 0.98, madera, { y: -0.42, ao: false, lados: a ? 6 : 4 });
    k.cono(0.02, 0.05, 0x5e3e20, { y: 0.56, ao: false });
  }, fijo);
  out[P.cabPico] = parte(d, 43, MAX, (k) => {
    k.caja(0.05, 0.05, 0.08, 0xffffff, { y: 0.29, ao: false });
    k.cono(0.03, 0.13, 0xf2f2f2, { y: 0.315, z: 0.035, rx: PI / 2, ao: false, lados: 4 });
    k.cono(0.025, 0.08, 0xe6e6e6, { y: 0.315, z: -0.035, rx: -PI / 2, ao: false, lados: 4 });
  }, {});
  out[P.cabPulido] = parte(d, 44, MAX, (k) => {
    k.caja(0.045, 0.045, 0.09, 0xffffff, { y: 0.29, ao: false });
    k.cono(0.026, 0.15, 0xffffff, { y: 0.312, z: 0.04, rx: PI / 2, ao: false });
    k.cono(0.026, 0.1, 0xf6f6f6, { y: 0.312, z: -0.04, rx: -PI / 2, ao: false });
  }, {});
  out[P.punta] = parte(d, 45, MAX, (k) => k.cono(0.032, 0.13, 0xffffff, { y: 0.56, ao: false, lados: a ? 5 : 4 }), {});
  out[P.puntaArpon] = parte(d, 46, MAX, (k) => {
    k.cono(0.026, 0.14, 0xefe4c8, { y: 0.56, ao: false, lados: 4 });
    k.caja(0.012, 0.06, 0.012, 0xefe4c8, { y: 0.56, x: 0.022, rz: -0.6, ao: false });
  }, fijo);
  out[P.cuerda] = parte(d, 47, MAX, (k) => k.aro(0.05, 0.012, 0xc9a860, { y: -0.3, rx: 0.3, ao: false }), fijo);
  out[P.espeton] = parte(d, 48, MAX, (k) => {
    k.cil(0.01, 0.012, 0.5, 0x6e4a2c, { y: -0.05, ao: false, lados: 4 });
    k.bola(0.045, 0xc8743a, { y: 0.32, det: 0, ao: false });
    k.bola(0.04, 0xb04a36, { y: 0.4, det: 0, ao: false });
  }, fijo);
  out[P.percutor] = parte(d, 49, MAX, (k) => k.bola(0.06, 0xffffff, { s: [1, 0.85, 1.1], det: 0, ao: false }), {});
  out[P.cesto] = parte(d, 50, MAX, (k) => {
    k.cil(0.1, 0.075, 0.1, 0xe2c25a, { y: -0.16, ao: false });
    k.aro(0.075, 0.01, 0x9a7a2c, { y: -0.06, rx: PI / 2, arco: PI, ao: false });
    k.bola(0.04, 0xe0b47a, { y: -0.06, x: 0.03, det: 0, ao: false, soloAlto: true });
  }, fijo);
  out[P.haz] = parte(d, 51, MAX, (k) => {
    for (let j = 0; j < (a ? 5 : 3); j++) k.cil(0.012, 0.012, 0.36, j & 1 ? 0xe2c25a : 0xc8a648, { x: (j - 2) * 0.016, y: -0.08, rz: (j - 2) * 0.05, ao: false, lados: 4 });
    k.cil(0.04, 0.04, 0.025, 0x9a7a2c, { y: 0.06, ao: false });
  }, fijo);
  out[P.hojaAzada] = parte(d, 52, MAX, (k) => k.caja(0.11, 0.025, 0.12, 0xffffff, { y: 0.3, z: 0.06, ao: false }), {});
  out[P.hojaHoz] = parte(d, 53, MAX, (k) => k.aro(0.1, 0.014, 0xffffff, { y: 0.3, z: 0.09, arco: PI * 1.1, rx: 0, ao: false }), {});
  out[P.hojaAzuela] = parte(d, 54, MAX, (k) => k.caja(0.07, 0.03, 0.1, 0xffffff, { y: 0.29, z: 0.05, rx: 0.3, ao: false }), {});
  out[P.barro] = parte(d, 55, MAX, (k) => k.bola(0.055, 0xa8603e, { det: 0, ao: false }), fijo);
  out[P.atadura] = parte(d, 56, MAX, (k) => k.cil(0.026, 0.026, 0.05, 0xc9a860, { y: 0.24, ao: false, lados: 5 }), fijo);
  out[P.brillo] = parte(d, 57, MAX, (k) => k.punta(0.025, 0xffffff, { ao: false, vari: 0 }), { mat: "brillo" });
  // Banderín de los de afuera (visitantes): un palito a la espalda con un trapo del color de su tienda.
  out[P.banderin] = parte(d, 58, MAX, (k) => {
    k.cil(0.012, 0.012, 0.5, 0x15100c, { lados: 4, ao: false });
    k.caja(0.16, 0.1, 0.012, 0xffffff, { x: 0.08, y: 0.42, ao: false, vari: 0 });
  }, {});
  out[P.cejas] = parte(d, 91, MAX, cejas, {});
  partesArmas(d, out);
  partesGuerra(d, out);
  partesEnfermeria(d, out);
  partesArcano(d, out);
  partesEdad(d, out);
  partesKit(d, out);
  return out;
}

/**
 * Fase 9, tramo 9c (fichas W1, W2, W3 y W17): la rodela con su borde cosido y su aro, el casco de cuero cocido o de
 * metal (color por instancia: su material), la lanza de guerra (más larga que la de caza, con la tira del color de la
 * colonia), la maza de piedra atada al mango, la honda colgando con la bolsa de piedras al cinto, el hacha de guerra y
 * la hoja de filo duro con su borde claro (eras siguientes: se ven en la galería).
 */
function partesArmas(d: Detalle, out: ParteModelo[]): void {
  const a = d === "alto";
  const sombra = { sombra: true };
  const fijo = { colorPorInstancia: false, sombra: true };
  const madera = 0x8a5e36;
  out[P.rodela] = parte(d, 60, MAX, (k) => {
    k.cil(0.17, 0.17, 0.035, 0xffffff, { rx: PI / 2, z: 0.02, ao: false, lados: a ? 12 : 8 });
    k.aro(0.165, 0.018, 0xd8d0c0, { z: 0.04, ao: false, soloAlto: true }); // borde cosido (lo oscurece el color)
    k.bola(0.045, 0xb0a890, { z: 0.065, det: 0, ao: false });
  }, sombra);
  out[P.cascoPieza] = parte(d, 61, MAX, (k) => {
    k.globo(0.174, 0xffffff, { y: 0.15, u: a ? 10 : 7, v: a ? 3 : 2, hasta: 1.35, s: [1, 0.92, 1], ao: false });
    k.cil(0.18, 0.18, 0.03, 0xd0d0d0, { y: 0.18, lados: a ? 10 : 7, abierto: true, ao: false });
    k.caja(0.03, 0.08, 0.03, 0xc0c0c0, { y: 0.125, z: 0.167, ao: false, soloAlto: true }); // nasal
  }, sombra);
  out[P.astaGuerra] = parte(d, 62, MAX, (k) => {
    k.cil(0.019, 0.022, 1.25, madera, { y: -0.52, ao: false, lados: a ? 6 : 4 });
    k.cono(0.022, 0.05, 0x5e3e20, { y: 0.71, ao: false });
  }, fijo);
  out[P.tiraGuerra] = parte(d, 63, MAX, (k) => k.cil(0.027, 0.027, 0.07, 0xffffff, { y: 0.56, ao: false, lados: 5 }), {});
  out[P.puntaGuerra] = parte(d, 64, MAX, (k) => {
    k.cono(0.04, 0.17, 0xffffff, { y: 0.76, ao: false, lados: a ? 5 : 4 });
    k.caja(0.09, 0.015, 0.015, 0xe6e6e6, { y: 0.69, ao: false, soloAlto: true }); // tope
  }, {});
  out[P.cabMaza] = parte(d, 65, MAX, (k) => {
    k.bola(0.085, 0xffffff, { y: 0.28, s: [1, 0.9, 1], det: a ? 1 : 0, ao: false });
    k.cil(0.03, 0.03, 0.06, 0xc9a860, { y: 0.2, ao: false, lados: 5 }); // atadura
  }, {});
  out[P.honda] = parte(d, 66, MAX, (k) => {
    k.cil(0.006, 0.006, 0.34, 0xc9a860, { x: -0.025, y: -0.17, rz: 0.08, ao: false, lados: 3 });
    k.cil(0.006, 0.006, 0.34, 0xc9a860, { x: 0.025, y: -0.17, rz: -0.08, ao: false, lados: 3 });
    k.bola(0.04, 0x9a7650, { y: -0.35, s: [1.2, 0.7, 1], det: 0, ao: false });
  }, fijo);
  out[P.bolsaPiedras] = parte(d, 67, MAX, (k) => {
    k.bola(0.06, 0x8a6a46, { s: [0.9, 1, 0.7], det: 0, ao: false });
    k.bola(0.025, 0x9a948a, { y: 0.05, x: 0.02, det: 0, ao: false, soloAlto: true });
  }, fijo);
  out[P.hojaHacha] = parte(d, 68, MAX, (k) => {
    k.caja(0.03, 0.16, 0.13, 0xffffff, { y: 0.29, z: 0.08, ao: false });
    k.caja(0.035, 0.05, 0.05, 0xe0e0e0, { y: 0.29, z: -0.02, ao: false });
  }, {});
  out[P.hojaDura] = parte(d, 69, MAX, (k) => {
    k.caja(0.05, 0.06, 0.02, 0x6a5a48, { y: 0.0, ao: false }); // cruz
    k.caja(0.035, 0.5, 0.012, 0xffffff, { y: 0.28, ao: false });
    k.cono(0.018, 0.06, 0xffffff, { y: 0.56, ao: false, lados: 4 });
  }, {});
  out[P.filo] = parte(d, 70, MAX, (k) => k.caja(0.008, 0.48, 0.014, 0xf4f8fc, { x: 0.02, y: 0.28, ao: false, vari: 0 }), { mat: "brillo", colorPorInstancia: false });
}

// --------------------------------------------------------------------------------------------- pose

/** Lo que dura cada pose (ángulos en radianes: + atrás, − adelante, alrededor del eje X de la articulación). */
interface Pose {
  /** Bajada del cuerpo (sentado, de rodillas) y saltito al andar. */
  dy: number;
  /** Inclinación del cuerpo entero (inclinado al cavar o al cargar; acostado = −π/2 boca arriba, +π/2 boca abajo). */
  inc: number;
  piernaI: number; piernaD: number;
  brazoI: number; brazoD: number;
  /** Inclinación de la cabeza (asiente al comer). */
  cabeza: number;
  /** Inclinación de la herramienta respecto del brazo derecho. */
  herr: number;
}
const pose: Pose = { dy: 0, inc: 0, piernaI: 0, piernaD: 0, brazoI: 0, brazoD: 0, cabeza: 0, herr: PI / 2 };

const GOLPE = new Set<number>([H.PickStone, H.PickPolished, H.DigStick, H.Hoe, H.Hammer]);

/** Calcula la pose de este cuadro en `pose`. `t` en segundos, `fase` por colono para que no vayan al paso. */
function posar(c: ColonoVista, mano: number, t: number, fase: number, anda: boolean): void {
  const p = pose;
  p.dy = 0; p.inc = 0; p.piernaI = 0; p.piernaD = 0; p.brazoI = 0.08; p.brazoD = 0.08; p.cabeza = 0; p.herr = PI / 2;
  const viejo = (c.flags & FLAG_ELDER) !== 0;
  const vel = viejo ? 0.75 : 1;
  const act = c.act;
  if (pel && !pel.camina) {
    // Peleas, parte 1: la pose de la pelea (src/tres/pelea.ts) en las articulaciones del colono.
    const q = pel.pose;
    p.inc = q.cae !== 0 ? q.cae + q.inc * 0.3 : q.inc * 0.6;
    p.dy = q.dy * 0.8 + q.sal;
    p.piernaI = q.pI; p.piernaD = q.pD; p.brazoI = q.aI; p.brazoD = q.aD; p.cabeza = q.cab;
    p.herr = q.punta - q.aD - (q.cae !== 0 ? 0 : p.inc);
    if (pel.anda) {
      const s = Math.sin(t * 13 + fase);
      p.piernaI = 0.7 * s; p.piernaD = -0.7 * s; p.dy += Math.abs(Math.cos(t * 13 + fase)) * 0.05;
    }
    return;
  }
  if (act === DEAD) {
    p.inc = PI / 2; p.dy = 0.13; p.brazoI = -2.9; p.brazoD = -2.9;
    return;
  }
  if (cuid && poseCuidado(p, t, fase)) return; // Enfermería E5: arrodillado, acostado o llevado al hombro
  if (arc && poseArcana(p, t, fase, act === WALK || anda)) return; // MD5: ruega, vela o graba (y la espalda curva de lo hondo)
  if (edad && poseEdad(p, t, fase, act === WALK || anda)) return; // 10i: sopla, palea, martilla o empuja la carretilla
  if (act === SLEEP) {
    // Acostado boca arriba; sin cama, encogido (rodillas arriba) y con los brazos cruzados.
    p.inc = -PI / 2; p.dy = c.flags & FLAG_BED ? 0.2 : 0.14;
    if (!(c.flags & FLAG_BED)) { p.piernaI = -0.9; p.piernaD = -0.9; }
    p.brazoI = -0.5; p.brazoD = -0.5;
    p.cabeza = 0.05 * Math.sin(t * 1.3 + fase);
    return;
  }
  const w = (anda || act === WALK ? 9 : 0) * vel;
  if (cojo && (anda || act === WALK)) {
    // Fase 9f (W13, E-V6): el cojo da el paso corto; la pierna mala va casi tiesa y el cuerpo cae sobre la muleta.
    const s = Math.sin(t * 6.3 + fase);
    p.piernaI = 0.5 * s; p.piernaD = -0.12 * s;
    p.brazoI = -0.35 * s; p.brazoD = -0.3;
    p.dy = Math.max(0, s) * 0.05; p.inc += 0.08;
  } else if (anda || act === WALK) {
    const s = Math.sin(t * w + fase);
    p.piernaI = 0.55 * s; p.piernaD = -0.55 * s;
    p.brazoI = -0.45 * s; p.brazoD = 0.45 * s;
    p.dy = Math.abs(Math.cos(t * w + fase)) * 0.035;
  }
  if (viejo) p.inc += 0.14;
  if (mano === H.Carry) { p.inc += 0.35; p.brazoI = -0.6; p.brazoD = -0.6; }
  if (mano === H.CarryPrey) { p.brazoI = -2.7; p.brazoD = -2.7; }
  if (mano === H.Blow) {
    // De rodillas soplando la brasa.
    p.dy = -0.16; p.piernaI = -1.45; p.piernaD = -1.45; p.inc = 0.55; p.brazoI = -1.1; p.brazoD = -1.1;
    p.cabeza = 0.25 + 0.08 * Math.sin(t * 5 + fase);
    return;
  }
  if ((cuid & CUI_POSE) === CUI_CARGA) { p.brazoI = -2.6; p.brazoD = -0.95; p.inc += 0.12; return; } // E5: lleva al hombro
  if (cuid & CUI_CABESTRILLO) p.brazoI = -1.05; // E5: el brazo entablillado, en el cabestrillo
  if (act === EAT) {
    // Sentado en el suelo, la mano derecha a la boca de vez en cuando.
    p.dy = -0.17; p.piernaI = -1.4; p.piernaD = -1.35; p.brazoI = -0.6;
    const k = Math.max(0, Math.sin(t * 2.2 + fase));
    p.brazoD = -0.6 - 1.7 * k; p.cabeza = 0.15 * k;
    return;
  }
  if (act === WORK) {
    const ciclo = t * 4.2 * vel + fase;
    if (GOLPE.has(mano) || mano === H.None) {
      // Golpe: sube despacio y baja de golpe (diente de sierra suavizado).
      const f = (ciclo / (2 * PI)) % 1;
      const k = f < 0.7 ? f / 0.7 : 1 - (f - 0.7) / 0.3;
      p.brazoD = -0.5 - 2.3 * k; p.brazoI = -0.4 - 2.0 * k; p.inc += 0.12 + 0.1 * (1 - k);
      return;
    }
    if (mano === H.Bare) {
      // Cava a mano, agachado.
      p.inc += 0.6; p.dy = -0.05; p.piernaI = -0.5; p.piernaD = -0.5;
      p.brazoD = -1.2 + 0.35 * Math.sin(ciclo * 1.5); p.brazoI = -1.2 - 0.35 * Math.sin(ciclo * 1.5);
      return;
    }
    if (mano === H.Spear || mano === H.SpearHard || mano === H.SpearWood || mano === H.Harpoon || mano === H.HarpoonCord) {
      const k = Math.max(0, Math.sin(ciclo));
      p.brazoD = -1.3 - 0.3 * k; p.herr = PI / 2 + 0.1; p.inc += 0.08 * k;
      return;
    }
    if (mano === H.Sickle) {
      p.inc += 0.3; p.brazoD = -1.0 + 0.5 * Math.sin(ciclo); p.brazoI = -0.8;
      return;
    }
    // Recoger, juntar barro o tallos: las dos manos adelante y abajo.
    p.inc += 0.45; p.brazoD = -0.9 + 0.25 * Math.sin(ciclo); p.brazoI = -0.9 - 0.25 * Math.sin(ciclo);
    return;
  }
  // Quieto: respira y, según lo que hizo hoy, su pose.
  if (!anda) {
    const r = Math.sin(t * 1.6 + fase);
    p.brazoI += 0.04 * r; p.brazoD -= 0.04 * r; p.dy = 0.004 * r;
    if (c.flags & FLAG_HILA) { p.brazoD = -2.75; p.brazoI = -0.55; }
    else if (c.flags & FLAG_AZUELA) { p.brazoD = -1.0 - 0.6 * Math.max(0, Math.sin(t * 2.6 + fase)); p.inc += 0.1; }
    else if (c.flags & FLAG_APRENDIZ) { p.brazoD = -1.45; p.cabeza = 0.1; }
  }
}

// --------------------------------------------------------------------------------------------- el modelo

/** Lo de cada persona: los colores de `dwarfLook` (los del 2D) y, solo en 3D, la calza y el cuerpo (ancho y panza). */
interface Look { tunica: number; piel: number; pelo: number; gorro: number; gorroEstilo: number; barba: number; calza: number; ancho: number; panza: number }
const looks = new Map<number, Look>();
function lookDe(person: number): Look {
  let l = looks.get(person);
  if (!l) {
    const d = dwarfLook(person);
    // Ropa, gorro, barba y piel más vivos y claros que en el arte 2D (que queda igual): con luz y sombra encima la
    // paleta de píxeles se veía casi negra contra el suelo (2026-12-24, "Dales más luz y color").
    l = {
      tunica: vivo(hexDe(d.tunic), 1.6, 0.5), piel: vivo(mezcla(hexDe(d.skin), 0xffb08a, 0.18), 1.15, 0.45), pelo: vivo(hexDe(d.hair), 1.25, 0.3),
      gorro: vivo(hexDe(d.hat), 1.4, 0.52), gorroEstilo: d.hatStyle, barba: d.beard,
      // Sin tocar `dwarfLook` (el 2D queda igual): un azar fijo por persona para la calza y la figura.
      calza: CALZAS[Math.floor(azar(person, 31) * CALZAS.length) % CALZAS.length],
      ancho: 0.96 + 0.08 * azar(person, 32), panza: 0.94 + 0.18 * azar(person, 33),
    };
    if (looks.size > 4096) looks.clear();
    looks.set(person, l);
  }
  return l;
}

const BARBA = [P.barbaLarga, P.barbaCorta, P.barbaHorca, P.barbaTrenzas];
const m = new Marco();
const mb = new Marco();

/**
 * Escala del colono en la vista 3D (2026-12-23, "Vista 3D: gráficos"): a la distancia de juego un enano de 0,8
 * casillas se leía como una mancha; a 1,2 se ven la ropa, el gorro y lo que lleva sin tapar la casilla de al lado.
 */
export const ESCALA_COLONO = 1.2;

/** Hombros, cadera y cuello en el cuerpo (adulto, antes de la escala). */
const HOMBRO_X = 0.215, HOMBRO_Y = 0.56, BRAZO = 0.24, CADERA_X = 0.085, CADERA_Y = 0.27, CUELLO_Y = 0.6;

/** Emite un colono. Exportada para la galería y las medidas. */
export function emitirColono(c: ColonoVista, t: number, detalle: Detalle, estilo: number, emitir: Emitir, tunicaDe?: number, faja?: number, cuidado = 0): void {
  const alto = detalle === "alto";
  cuid = cuidado;
  estiloColor = estilo >= 0 ? parseInt(ESTILO_COLORES[estilo % ESTILO_COLORES.length].slice(1), 16) : 0xb03a2e;
  const nino = (c.flags & FLAG_CHILD) !== 0, viejo = (c.flags & FLAG_ELDER) !== 0;
  const muerto = c.act === DEAD, duerme = c.act === SLEEP;
  const recluta = (c.flags & FLAG_DRAFTED) !== 0 && !nino && !muerto;
  // La guerra, parte 8 (vista): en la batalla, lo de la era de su lado (kit-era.ts); fuera de ella, lo de siempre.
  kitC = nino || muerto ? null : kitForzado !== undefined ? kitForzado : c.id >= 0 && kitsAhora.size ? (kitsAhora.get(c.id) ?? null) : null;
  const kt = kitC;
  const gear = c.gear | 0;
  const mano = nino ? H.None : gear & 63;
  const fase = (c.id * 2.399) % (2 * PI);
  // Se mueve si el motor lo está interpolando (la actividad dice "camina").
  cojo = cojosAhora !== null && esCojo(cojosAhora, c.id);
  posar(c, mano, t, fase, false);
  const l = lookDe(c.person);
  const apaga = (col: number) => (muerto ? mezcla(col, 0x8a8a8a, 0.6) : col);
  const tunica = apaga(tunicaDe === undefined ? l.tunica : tunicaDe), piel = apaga(cuid & CUI_FIEBRE ? mezcla(l.piel, PALIDO, 0.42) : l.piel), pelo = apaga(viejo || arc & ARC_HONDO ? mezcla(l.pelo, CANAS, 0.75) : l.pelo);
  const s = (nino ? 0.72 : 1) * ESCALA_COLONO;
  m.fijar(c.x + 0.5, -c.z + pose.dy * s, c.y + 0.5, c.yaw, pose.inc, s);
  const id = c.id;
  // Piernas (cuelgan de la cadera) y abarcas.
  const abarcas = (c.flags & FLAG_ABARCAS) !== 0 && !nino;
  const calza = apaga(l.calza);
  m.poner(emitir, P.pierna, -CADERA_X, CADERA_Y, 0, pose.piernaI, calza, id);
  if (abarcas && alto) m.aqui(emitir, P.abarca, pose.piernaI);
  m.poner(emitir, P.pierna, CADERA_X, CADERA_Y, 0, pose.piernaD, calza, id);
  if (abarcas && alto) m.aqui(emitir, P.abarca, pose.piernaD);
  // Tronco (el origen del cuerpo), con el ancho y la panza de cada uno (escala por eje: no cuesta nada).
  m.punto(0, 0, 0);
  emitir(P.tronco, m.px, m.py, m.pz, m.giro, [s * l.ancho, s, s * l.panza], tunica, id, m.inclina);
  if (kt && kt.peto) emitir(P.peto, m.px, m.py, m.pz, m.giro, [s * l.ancho, s, s * l.panza], apaga(kt.peto), id, m.inclina);
  if (kt && kt.radio && !duerme) m.poner(emitir, P.radio, 0, 0, 0);
  if (faja !== undefined && !nino) m.poner(emitir, P.faja, 0, 0, 0, 0, apaga(faja));
  if (c.flags & FLAG_CURTE && !nino) m.poner(emitir, P.delantal, 0, 0, 0);
  if (c.flags & FLAG_ODRE) m.poner(emitir, P.odre, 0.2, 0.3, 0.05);
  const abrigo = (c.flags & FLAG_ABRIGO) !== 0 && !duerme;
  if (abrigo) {
    const col = pc & PC_ABRIGO_BLANCO ? PIEL_BLANCA : c.flags & FLAG_TELA ? TELA : c.flags & FLAG_ABARCAS ? CUERO : PIEL; // C5c: la piel blanca
    m.poner(emitir, P.abrigo, 0, 0, 0, 0, apaga(col));
    if (alto && estilo >= 0) m.poner(emitir, P.motivo, 0, 0, 0, 0, parseInt(ESTILO_COLORES[estilo % ESTILO_COLORES.length].slice(1), 16));
  }
  if (duerme && c.flags & FLAG_BED && alto) {
    // La manta va sobre el cuerpo acostado (sin la inclinación: queda plana).
    mb.fijar(c.x + 0.5, -c.z, c.y + 0.5, c.yaw, 0, s);
    mb.poner(emitir, P.manta, 0, 0, 0);
  }
  if (mano === H.Carry) m.poner(emitir, P.bulto, 0, 0.5, -0.22);
  if (mano === H.CarryPrey) m.poner(emitir, P.presa, 0, 0.66, -0.02, 0, undefined, undefined, 1, PI / 2);
  // Brazos y manos.
  const brazo = (lado: number, a: number) => {
    m.poner(emitir, P.brazo, lado * HOMBRO_X, HOMBRO_Y, 0, a, tunica, id);
    // La mano se ve en los dos detalles (rediseño 2026-12-24: antes, en bajo, el brazo terminaba en la manga); las
    // manos grises del Seco (MD3), también.
    m.extremo(lado * HOMBRO_X, HOMBRO_Y, 0, BRAZO + 0.03, a);
    m.aqui(emitir, P.mano, a, arc & ARC_SECO ? 0x9a9690 : piel);
  };
  brazo(-1, pose.brazoI);
  brazo(1, pose.brazoD);
  // Lo de la mano izquierda: escudo, chispa, copo. Fase 9, tramo 9c: si se armó (mano de arma), la rodela de verdad
  // con el color de su material; el reclutado sin armas del estante, el escudo de siempre.
  const armado = !nino && !muerto && mano >= MANO_ARMA_DESDE && mano <= MANO_ARMA_HASTA;
  const rodela = armado ? escudoDeGear(gear) : 0, casco = armado ? cascoDeGear(gear) : 0;
  if (kt) {
    if (kt.escudo && !duerme) {
      m.extremo(-HOMBRO_X - 0.03, HOMBRO_Y, 0, BRAZO * 0.6, pose.brazoI);
      m.aqui(emitir, ESCUDO_KIT[kt.escudo], pose.brazoI * 0.3, apaga(kt.escudoCol < 0 ? colorLado(kt) : kt.escudoCol));
    }
  } else if (rodela && !duerme) {
    m.extremo(-HOMBRO_X - 0.03, HOMBRO_Y, 0, BRAZO * 0.6, pose.brazoI);
    m.aqui(emitir, P.rodela, pose.brazoI * 0.3, apaga(PLACA_COL[(pc >> PC_RODELA_SHIFT) & PC_PLACA] || RODELA_COL[rodela]));
  } else if (recluta && !armado) {
    m.extremo(-HOMBRO_X - 0.03, HOMBRO_Y, 0, BRAZO * 0.6, pose.brazoI);
    m.aqui(emitir, P.escudo, pose.brazoI * 0.3, l.gorro);
  }
  if ((kt && kt.arma !== KArma.Real ? kt.arma === KArma.Honda : armado && mano === MANO_ARMA.honda) && alto) m.poner(emitir, P.bolsaPiedras, -0.2, 0.3, 0.06);
  if (gear & GEAR_CHISPA && !muerto) {
    m.extremo(-HOMBRO_X, HOMBRO_Y, 0.04, BRAZO + 0.06, pose.brazoI);
    const tit = 0.8 + 0.35 * Math.abs(Math.sin(t * 13 + fase));
    m.aqui(emitir, P.chispa, 0, undefined, undefined, tit, t * 3);
  }
  if (c.flags & FLAG_HILA && c.act === IDLE && !nino) {
    m.extremo(-HOMBRO_X, HOMBRO_Y, 0.02, BRAZO * 0.7, pose.brazoI);
    m.aqui(emitir, P.copo);
    // El huso cuelga derecho de la mano en alto (sin inclinación) y gira.
    m.extremo(HOMBRO_X, HOMBRO_Y, 0, BRAZO + 0.04, pose.brazoD);
    emitir(P.huso, m.px, m.py, m.pz, t * 9 + fase, s);
  }
  if (c.flags & FLAG_JUGUETE && nino) {
    m.extremo(HOMBRO_X, HOMBRO_Y, 0.03, BRAZO + 0.05, pose.brazoD);
    m.aqui(emitir, P.juguete);
  }
  // La herramienta de la mano derecha.
  if (!muerto && !duerme && !(c.flags & FLAG_HILA && c.act === IDLE) && !edadConHerramienta(c.act === WALK)) herramienta(c, mano, gear, emitir, t, fase, alto);
  // Cabeza (del cuello) con pelo, barba y lo que lleva encima.
  const ec = nino ? 1.2 : 1;
  const cab = pose.cabeza;
  m.poner(emitir, P.cabeza, 0, CUELLO_Y, 0, cab, piel, id, ec);
  // El pelo solo donde se ve: la capucha y el casco lo tapan. Las cejas van con la barba; el niño, sin barba, las suyas.
  const tapado = (kt && kt.casco) || casco || (recluta && !armado) || l.gorroEstilo === 0;
  if (!tapado) m.aqui(emitir, P.pelo, cab, pelo, undefined, ec);
  if (!nino) m.aqui(emitir, BARBA[l.barba] ?? P.barbaLarga, cab, pelo, undefined, ec);
  else m.aqui(emitir, P.cejas, cab, pelo, undefined, ec);
  if (kt && kt.casco) m.aqui(emitir, CASCO_KIT[kt.casco], cab, apaga(kt.cascoCol), undefined, ec);
  else if (casco) m.aqui(emitir, P.cascoPieza, cab, apaga(PLACA_COL[(pc >> PC_CASCO_SHIFT) & PC_PLACA] || CASCO_COL[casco]), undefined, ec);
  else if (recluta && !armado) m.aqui(emitir, P.casco, cab, undefined, undefined, ec);
  else if (l.gorroEstilo === 0) m.aqui(emitir, P.capucha, cab, apaga(l.gorro), undefined, ec);
  else if (l.gorroEstilo === 1) m.aqui(emitir, P.gorro, cab, apaga(l.gorro), undefined, ec);
  if (c.flags & FLAG_VENDA || cuid & CUI_VENDA_CABEZA) m.aqui(emitir, P.venda, cab, undefined, undefined, ec * 1.02);
  if (cuid) emitirCuidado(emitir, t, fase, alto, cab, ec);
  if (arc && !muerto) emitirArcano(emitir, t, fase, alto, cab, ec, c.act === WALK);
  if (edad && !muerto && !duerme) emitirEdad(emitir, c.act === WALK, gear);
}

function herramienta(c: ColonoVista, mano: number, gear: number, emitir: Emitir, t: number, fase: number, alto: boolean): void {
  if (kitC && kitC.arma !== KArma.Real) return armaKit(kitC, emitir, alto);
  const azuela = (c.flags & FLAG_AZUELA) !== 0 && c.act === IDLE;
  if (mano === H.None && !azuela) return;
  if (mano === H.Bare || mano === H.Carry || mano === H.CarryPrey || mano === H.Blow) return;
  const a = pose.brazoD;
  m.extremo(HOMBRO_X, HOMBRO_Y, 0.02, BRAZO + 0.04, a);
  const inc = a + pose.herr;
  const tinteIdx = (gear >> 6) & 15, brillo = (gear >> 10) & 3, tramo = (gear >> 12) & 3, atada = (gear & (1 << 14)) !== 0;
  const tinte = tono(TINTE[tinteIdx] ?? TINTE[0], 1 - 0.13 * tramo);
  const mella = 1 - 0.07 * tramo;
  if (mano >= MANO_ARMA_DESDE) {
    const gastada = (gear & (1 << 14)) !== 0;
    armaTinte = tono(TINTE[tinteIdx] ?? TINTE[0], gastada ? 0.8 : 1);
    armaMella = gastada ? 0.9 : 1;
  }
  const cabeza = (p: number) => {
    m.aqui(emitir, p, inc, tinte, undefined, mella);
    if (alto && atada) m.aqui(emitir, P.atadura, inc);
    if (alto && brillo > 0 && Math.sin(t * 2 + fase) > 0.3) m.aqui(emitir, P.brillo, inc, brillo >= 2 ? 0xfff2c0 : 0xffffff);
  };
  if (azuela) {
    m.aqui(emitir, P.mangoCorto, inc);
    return cabeza(P.hojaAzuela);
  }
  switch (mano) {
    case H.PickStone: m.aqui(emitir, P.mangoCorto, inc); return cabeza(P.cabPico);
    case H.PickPolished: m.aqui(emitir, P.mangoCorto, inc); return cabeza(P.cabPulido);
    case H.Spear: m.aqui(emitir, P.mangoLargo, inc); return cabeza(P.punta);
    case H.SpearHard: m.aqui(emitir, P.mangoLargo, inc); m.aqui(emitir, P.punta, inc, 0x241c18); return;
    case H.SpearWood: m.aqui(emitir, P.mangoLargo, inc); m.aqui(emitir, P.punta, inc, 0xc08a52); return;
    case H.Harpoon: m.aqui(emitir, P.mangoLargo, inc); m.aqui(emitir, P.puntaArpon, inc); return;
    case H.HarpoonCord: m.aqui(emitir, P.mangoLargo, inc); m.aqui(emitir, P.puntaArpon, inc); m.aqui(emitir, P.cuerda, inc); return;
    case H.Skewer: m.aqui(emitir, P.espeton, inc); return;
    case H.Hammer: m.aqui(emitir, P.percutor, inc, tinte, undefined, mella); return;
    case H.Basket: m.aqui(emitir, P.cesto, a); return;
    case H.Stalks: m.aqui(emitir, P.haz, a + 0.3); return;
    case H.DigStick: m.aqui(emitir, P.mangoMedio, inc); return;
    case H.Hoe: m.aqui(emitir, P.mangoMedio, inc); return cabeza(P.hojaAzada);
    case H.Sickle: m.aqui(emitir, P.mangoCorto, inc); return cabeza(P.hojaHoz);
    case H.Clay: m.aqui(emitir, P.barro, inc); return;
    // Fase 9, tramo 9c: las armas (A_GEAR con MANO_ARMA; el bit 14 es "gastada": la cabeza más oscura y mellada).
    case MANO_ARMA.lanzaGuerra:
      m.aqui(emitir, P.astaGuerra, inc);
      if (estiloColor >= 0) m.aqui(emitir, P.tiraGuerra, inc, estiloColor);
      return void m.aqui(emitir, P.puntaGuerra, inc, armaTinte, undefined, armaMella);
    case MANO_ARMA.maza: m.aqui(emitir, P.mangoMedio, inc); return void m.aqui(emitir, P.cabMaza, inc, armaTinte, undefined, armaMella);
    case MANO_ARMA.honda: return void m.aqui(emitir, P.honda, a);
    case MANO_ARMA.hacha: m.aqui(emitir, P.mangoMedio, inc); return void m.aqui(emitir, P.hojaHacha, inc, armaTinte, undefined, armaMella);
    case MANO_ARMA.hoja:
      m.aqui(emitir, P.hojaDura, inc, armaTinte);
      if (alto) m.aqui(emitir, P.filo, inc);
      return;
  }
}

/** Fase 9, tramo 9c: el tinte del arma de la mano (bits 6–9) y su mella (bit 14), y el color de la colonia para la tira. */
let armaTinte = 0, armaMella = 1, estiloColor = -1;

const capas = new Capas();
const visita: ColonoVista = { id: -1, person: 0, x: 0, y: 0, z: 0, yaw: 0, act: IDLE, flags: 0, gear: 0, mood: 0, hunger: 0 };

export const colono: Modelo3D = {
  clave: "colono",
  partes: partesColono,
  instancias(f: FotoModelos, emitir: Emitir) {
    const t = f.ahora / 1000;
    const estilo = f.snap.estilo ?? -1;
    // Fase 9f: quién cojea (secuelas.ts) y las prendas de otro pueblo (W12: su ropa se va pareciendo a la nuestra).
    cojosAhora = secuelasDe(f);
    const cu = cuidadoDe(f);
    const ar = arcanoDe(f);
    const ed = edadDe(f);
    const pcs = piezasCriaturaDe(f);
    const g3 = f.snap.guerra3d;
    prendas.clear();
    if (g3) for (const p of g3.prendas) prendas.set(p.persona, p);
    const pf = peleaDe(f);
    kitsAhora = kitsDe(f.snap.batalla);
    // Peleas, parte 3: el gesto de la llegada de una Grande (si no pelea ni lo están cuidando).
    const lf = llegadaDe(f);
    // Peleas, parte 5: la caza, la fiera que ataca y la riña (después de la pelea, antes de la llegada).
    const cz = cazaDe(f);
    for (const c00 of f.colonos) {
      if (c00.z < f.corte || c00.z > f.hasta) continue;
      const pa = (pf.actores.size ? pf.actores.get(c00.id) : undefined) ?? (cz.actores.size && !(cu.size && cu.get(c00.id)) ? cz.actores.get(c00.id) : undefined) ?? (lf.actores.size && !(cu.size && cu.get(c00.id)) ? lf.actores.get(c00.id) : undefined);
      const c0 = pa ? conPelea(c00, pa) : c00;
      pel = pa ?? null;
      golpeTun = pa && pa.golpe > 0 && pf.marcas ? pa.golpe : 0;
      arc = ar.size ? (ar.get(c0.id) ?? 0) : 0;
      edad = ed.size ? (ed.get(c0.id) ?? 0) : 0;
      pc = pcs.size ? (pcs.get(c0.id) ?? 0) : 0;
      if (arc & ARC_MUDADO) continue; // MD3: el Mudado en su noche anda como criatura (lo dibuja fauna.ts)
      malK = arc & ARC_MALDITO ? (malditoK.get(c0.id) ?? 0) : 0;
      const c = arc & ARC_DESVELADO && c0.act === SLEEP ? despierto(c0) : c0; // MD3: el desvelado no se acuesta
      const pr = prendas.size ? prendas.get(c.person) : undefined;
      let k = cu.size ? (cu.get(c.id) ?? 0) : 0;
      if ((k & CUI_POSE) === CUI_CARGADO && !porId.has(cuidOtro.get(c.id) ?? -1)) k &= ~CUI_POSE; // sin quien lo lleve a la vista
      if (k) {
        const tu = pr ? mezcla(tono(CLAN[pr.clan & 7], 0.8), lookDe(c.person).tunica, pr.mezcla) : undefined;
        emitirColono(colocarCuidado(f, c, k), t, f.detalle, estilo, emitir, tu, pr ? mezcla(CLAN[pr.clan & 7], 0xf4e6c8, 0.45) : undefined, k);
        continue;
      }
      if (pr) emitirColono(c, t, f.detalle, estilo, emitir, mezcla(tono(CLAN[pr.clan & 7], 0.8), lookDe(c.person).tunica, pr.mezcla), mezcla(CLAN[pr.clan & 7], 0xf4e6c8, 0.45));
      else emitirColono(c, t, f.detalle, estilo, emitir, golpeTun ? mezcla(lookDe(c.person).tunica, DESTELLO, golpeTun * 0.55) : undefined);
    }
    pel = null;
    golpeTun = 0;
    // Peleas, parte 1: la demo (los nuestros de ejemplo) y los de ellos que pelean con cuerpo de enano.
    for (const c of pf.demo) {
      const pa = pf.actores.get(c.id);
      pel = pa ?? null;
      const g = pa && pa.golpe > 0 && pf.marcas ? pa.golpe : 0;
      emitirColono(pa ? conPelea(c, pa) : c, t, f.detalle, estilo, emitir, g ? mezcla(lookDe(c.person).tunica, DESTELLO, g * 0.55) : undefined);
    }
    // Peleas, parte 3: los cuatro de la demo de la llegada.
    for (const c of lf.demo) {
      pel = lf.actores.get(c.id) ?? null;
      emitirColono(pel ? conPelea(c, pel) : c, t, f.detalle, estilo, emitir);
    }
    // Peleas, parte 4: los tres de la demo del asalto, detrás de la boca.
    const af = asaltoDe(f);
    for (const c of af.demo) {
      pel = af.demoActores.get(c.id) ?? null;
      emitirColono(pel ? conPelea(c, pel) : c, t, f.detalle, estilo, emitir);
    }
    // Peleas, parte 5: los de la demo de la caza.
    for (const c of cz.demo) {
      pel = cz.actores.get(c.id) ?? null;
      emitirColono(pel ? conPelea(c, pel) : c, t, f.detalle, estilo, emitir);
    }
    for (const cu of pf.cuerpos) {
      const pa = pf.actores.get(cu.clave);
      if (!pa) continue;
      pel = pa;
      const e = enemigoComoColono(cu);
      const tun = mezcla(CLAN[cu.clan & 7], 0x6a5a48, 0.25);
      kitForzado = kitsAhora.size ? (kitsAhora.get(cu.clave) ?? null) : null;
      emitirColono(conPelea(e, pa), t, f.detalle, -1, emitir, pa.golpe > 0 && pf.marcas ? mezcla(tun, DESTELLO, pa.golpe * 0.55) : tun);
      kitForzado = undefined;
    }
    kitsAhora = VACIO_KITS;
    kitC = null;
    pel = null;
    arc = 0;
    edad = 0;
    pc = 0;
    cojosAhora = null;
    if (g3 && f.corte === 0 && !sin9f()) for (const e of g3.enviados) emitirEnviado(e, t, f.detalle, emitir);
    // Los visitantes acampados (superficie): enanos de afuera, con el banderín de su tienda a la espalda.
    capas.al(f);
    if (f.corte !== 0) return;
    for (const v of capas.visitantes) {
      if (v.mudo) continue;
      const cloth = v.kind === "comerciantes" ? 0xc9873a : 0x6f8fb0;
      for (let k = 0; k + 1 < v.people.length; k += 2) {
        visita.id = -1000 - v.clan * 16 - k;
        visita.person = 100000 + v.clan * 16 + k;
        visita.x = v.people[k]; visita.y = v.people[k + 1];
        visita.yaw = ((k * 1.3) % 2) * Math.PI;
        emitirColono(visita, t, f.detalle, -1, emitir);
        m.fijar(visita.x + 0.5, 0, visita.y + 0.5, visita.yaw, 0, 1);
        m.poner(emitir, P.banderin, 0, 0.5, -0.2, 0, cloth);
      }
    }
  },
};

// --------------------------------------------------------------------------------------------- fase 9, tramo 9f

/** Quién cojea en este cuadro (lo llena `instancias`; la galería no lo usa) y si el colono que se dibuja cojea. */
let cojosAhora: ReadonlyMap<number, number> | null = null;
let cojo = false;
const prendas = new Map<number, { persona: number; clan: number; mezcla: number }>();

/**
 * W11 y W12: la vara alta del enviado (más alta que él, con la punta clara) y sus tres cintas del color de su clan,
 * que se ven de lejos; la faja de la prenda, del color de su pueblo, sobre la túnica.
 */
function partesGuerra(d: Detalle, out: ParteModelo[]): void {
  const a = d === "alto";
  out[P.vara] = parte(d, 71, 16, (k) => {
    k.cil(0.02, 0.024, 1.75, 0x6a4626, { y: -0.35, lados: a ? 6 : 4, ao: false });
    k.bola(0.04, 0xefe4c8, { y: 1.42, det: 0, ao: false }); // la perilla de hueso
  }, { colorPorInstancia: false, sombra: true });
  out[P.cintas] = parte(d, 72, 16, (k) => {
    for (let j = 0; j < 3; j++) k.caja(0.035, 0.34 - j * 0.05, 0.012, 0xffffff, { x: 0.03 + j * 0.035, y: 1.2 - (0.34 - j * 0.05) / 2, rz: -0.12 - j * 0.1, ao: false, vari: 0 });
  }, {});
  out[P.faja] = parte(d, 73, 64, (k) => {
    k.cil(0.23, 0.23, 0.09, 0xffffff, { y: 0.272, ao: false, vari: 0, lados: a ? 10 : 7, s: [1.06, 1, 0.92], abierto: true });
    // La banda cruzada del hombro izquierdo a la cadera derecha, por delante y por detrás: se ve de lejos.
    k.caja(0.075, 0.44, 0.02, 0xffffff, { y: 0.48, z: 0.19, rz: 0.62, ao: false, vari: 0 });
    k.caja(0.075, 0.44, 0.02, 0xffffff, { y: 0.48, z: -0.19, rz: 0.62, ao: false, vari: 0, soloAlto: true });
    k.caja(0.06, 0.16, 0.02, 0xffffff, { x: 0.12, y: 0.2, z: 0.2, rz: 0.2, ao: false, vari: 0, soloAlto: true }); // la punta que cuelga
  }, {});
}

const enviado: ColonoVista = { id: -1, person: 0, x: 0, y: 0, z: 0, yaw: 0, act: IDLE, flags: 0, gear: 0, mood: 0, hunger: 0 };
/** W11: el enviado camina solo y sin armas desde el borde hasta la piedra, con la vara en alto; allí espera. */
function emitirEnviado(e: { clan: number; de: [number, number]; a: [number, number]; p: number }, t: number, detalle: Detalle, emitir: Emitir): void {
  const dx = e.a[0] - e.de[0], dy = e.a[1] - e.de[1];
  enviado.id = -2000 - e.clan;
  enviado.person = 200000 + e.clan * 7;
  enviado.x = e.de[0] + dx * e.p;
  enviado.y = e.de[1] + dy * e.p;
  enviado.act = e.p < 1 ? WALK : IDLE;
  enviado.yaw = Math.atan2(dx, dy); // mira hacia la colonia, también al esperar
  const col = CLAN[e.clan & 7];
  emitirColono(enviado, t, detalle, -1, emitir, col);
  // La vara en la mano derecha, derecha y apenas adelante; sube y baja con el paso.
  const s = ESCALA_COLONO;
  m.fijar(enviado.x + 0.5, 0, enviado.y + 0.5, enviado.yaw, 0, s);
  m.punto(HOMBRO_X + 0.06, HOMBRO_Y - BRAZO, 0.1);
  const paso = enviado.act === WALK ? Math.abs(Math.sin(t * 9)) * 0.03 : 0;
  emitir(P.vara, m.px, m.py + paso, m.pz, enviado.yaw, s);
  emitir(P.cintas, m.px, m.py + paso, m.pz, enviado.yaw + 0.25 * Math.sin(t * 2.2), s, mezcla(col, 0xffffff, 0.25));
}

// --------------------------------------------------------------------------------------------- enfermería, tramo E5

/**
 * E-V3 a E-V5 (ficha E5 de "Enfermería y zonas"): el cuidado de cada colono (bits CUI_* de protocol.ts). Quien atiende,
 * arrodillado con el cuenco, el hilo o las dos varas; quien lleva, con un brazo arriba sosteniendo al llevado, que va
 * cruzado sobre su hombro; el herido grave quieto, acostado (en la cama de curar, derecho y con la cabeza en la
 * cabecera); la venda donde está la herida, la tablilla, el cabestrillo y la fiebre (cara pálida y, en alto, una gota que
 * brilla). Las partes no tienen instancias si no hay heridos: en paz no cuestan llamadas.
 */
const PALIDO = 0xeee8de, VENDA = 0xf2ecdf, MADERA_CURA = 0x8a6236, TELA_CURA = 0xd9cdb0, MANTA_MAL = 0x7d5f42;
function partesEnfermeria(d: Detalle, out: ParteModelo[]): void {
  const fijo = { colorPorInstancia: false, sombra: false };
  const N = 64;
  out[P.vendaBrazo] = parte(d, 74, N, (k) => {
    k.caja(0.11, 0.09, 0.12, VENDA, { y: -0.16, ao: false });
    k.caja(0.112, 0.018, 0.122, 0xd8cdb4, { y: -0.13, ao: false, vari: 0, soloAlto: true });
  }, fijo);
  out[P.vendaPierna] = parte(d, 75, N, (k) => {
    k.caja(0.14, 0.08, 0.15, VENDA, { y: -0.13, ao: false });
    k.caja(0.142, 0.018, 0.152, 0xd8cdb4, { y: -0.1, ao: false, vari: 0, soloAlto: true });
  }, fijo);
  const tablilla = (ancho: number) => (k: import("./geo").Forja) => {
    for (const x of [-ancho, ancho]) k.caja(0.022, 0.25, 0.026, MADERA_CURA, { x, y: -0.15, ao: false });
    for (const y of [-0.07, -0.22]) k.caja(ancho * 2 + 0.03, 0.022, 0.03, VENDA, { y, ao: false, vari: 0 });
  };
  out[P.tablillaPierna] = parte(d, 76, N, tablilla(0.075), fijo);
  out[P.tablillaBrazo] = parte(d, 77, N, tablilla(0.058), fijo);
  out[P.cabestrillo] = parte(d, 78, N, (k) => {
    k.caja(0.06, 0.46, 0.018, TELA_CURA, { x: 0.02, y: 0.44, z: 0.2, rz: -0.62, ao: false, vari: 0 }); // la banda al hombro
    k.caja(0.2, 0.08, 0.1, TELA_CURA, { x: -0.12, y: 0.34, z: 0.17, ao: false }); // donde descansa el brazo
  }, fijo);
  out[P.cuenco] = parte(d, 79, N, (k) => {
    k.cil(0.075, 0.05, 0.06, 0xa8603e, { ao: false, lados: d === "alto" ? 9 : 6 });
    k.cil(0.062, 0.062, 0.01, 0x7fb4c8, { y: 0.05, ao: false, vari: 0 }); // el agua
  }, fijo);
  out[P.hilo] = parte(d, 80, N, (k) => {
    k.caja(0.006, 0.2, 0.006, 0xf6efdc, { y: -0.1, ao: false, vari: 0 });
    k.caja(0.01, 0.05, 0.01, 0xefe4c8, { y: -0.22, ao: false, vari: 0 }); // la aguja de hueso
  }, fijo);
  out[P.varaCura] = parte(d, 81, N * 2, (k) => k.caja(0.024, 0.3, 0.024, MADERA_CURA, { ao: false }), fijo);
  out[P.sudor] = parte(d, 82, N, (k) => {
    k.bola(0.018, 0xe8f6ff, { x: 0.05, y: 0.235, z: 0.13, det: 0, ao: false });
    k.bola(0.013, 0xe8f6ff, { x: -0.075, y: 0.225, z: 0.125, det: 0, ao: false, soloAlto: true });
  }, { mat: "brillo", colorPorInstancia: false });
  // E4: la manta parda sobre los hombros (cae por la espalda) y el soplo de la tos (dos bolitas frente a la boca).
  out[P.mantaHombros] = parte(d, 83, N, (k) => {
    k.caja(0.44, 0.07, 0.3, MANTA_MAL, { y: 0.47, z: -0.02, ao: false });
    k.caja(0.42, 0.3, 0.05, MANTA_MAL, { y: 0.32, z: -0.15, ao: false });
    k.caja(0.08, 0.22, 0.05, 0x6e5238, { x: 0.17, y: 0.34, z: 0.12, ao: false, soloAlto: true }); // la punta que cae al frente
  }, fijo);
  out[P.soplo] = parte(d, 84, N, (k) => {
    k.bola(0.03, 0xf4f4ee, { y: 0.1, z: 0.24, det: 0, ao: false });
    k.bola(0.022, 0xf4f4ee, { x: 0.03, y: 0.12, z: 0.3, det: 0, ao: false, soloAlto: true });
  }, fijo);
}

/** Lo del cuidado del colono que se está dibujando (0: nada). */
let cuid = 0;

/** La pose del cuidado (antes de la de cada actividad): true si la deja completa. */
function poseCuidado(p: Pose, t: number, fase: number): boolean {
  const k = cuid & CUI_POSE;
  if (k === CUI_ACOSTADO) {
    // Boca arriba; en la cama de curar, derecho; en el suelo, con las rodillas un poco arriba.
    p.inc = -PI / 2; p.dy = cuid & CUI_EN_CAMA ? 0.24 : 0.13;
    if (!(cuid & CUI_EN_CAMA)) { p.piernaI = -0.35; p.piernaD = -0.15; }
    p.brazoI = -0.2; p.brazoD = -0.25; p.cabeza = 0.04 * Math.sin(t * 1.1 + fase);
    return true;
  }
  if (k === CUI_CARGADO) {
    // Cruzado sobre el hombro de quien lo lleva, boca abajo, brazos y piernas colgando.
    p.inc = PI / 2; p.dy = 0.6;
    p.piernaI = -1.25 + 0.06 * Math.sin(t * 9 + fase); p.piernaD = -1.35;
    p.brazoI = -1.45 + 0.1 * Math.sin(t * 9 + fase); p.brazoD = -1.4; p.cabeza = -0.3;
    return true;
  }
  if (k === CUI_ARRODILLA) {
    // De rodillas junto al herido, inclinado, las manos trabajando sobre la herida.
    const s = Math.sin(t * 3.1 + fase);
    p.dy = -0.16; p.piernaI = -1.45; p.piernaD = -1.45; p.inc = 0.42;
    p.brazoI = -1.05 - 0.12 * s; p.brazoD = -1.2 + 0.22 * s; p.cabeza = 0.3;
    return true;
  }
  return false;
}

/** Las partes del cuidado sobre el cuerpo ya posado (el marco `m` sigue en el cuerpo). */
function emitirCuidado(emitir: Emitir, t: number, fase: number, alto: boolean, cab: number, ec: number): void {
  if (cuid & CUI_FIEBRE && alto && Math.sin(t * 1.7 + fase) > -0.2) m.aqui(emitir, P.sudor, cab, undefined, undefined, ec);
  if (cuid & CUI_VENDA_BRAZO) m.poner(emitir, P.vendaBrazo, -HOMBRO_X, HOMBRO_Y, 0, pose.brazoI);
  if (cuid & CUI_VENDA_PIERNA) m.poner(emitir, P.vendaPierna, -CADERA_X, CADERA_Y, 0, pose.piernaI);
  if (cuid & CUI_TABLILLA_PIERNA) m.poner(emitir, P.tablillaPierna, -CADERA_X, CADERA_Y, 0, pose.piernaI);
  if (cuid & CUI_TABLILLA_BRAZO) m.poner(emitir, P.tablillaBrazo, -HOMBRO_X, HOMBRO_Y, 0, pose.brazoI);
  if (cuid & CUI_CABESTRILLO && (cuid & CUI_POSE) !== CUI_ACOSTADO) m.poner(emitir, P.cabestrillo, 0, 0, 0);
  // E4: el enfermo con su manta (de pie o sentado) y la tos a golpes, cada tanto.
  if (cuid & CUI_MANTA && (cuid & CUI_POSE) !== CUI_ACOSTADO) m.poner(emitir, P.mantaHombros, 0, 0, 0);
  if (cuid & CUI_TOS && Math.sin(t * 2.3 + fase) > 0.82) m.aqui(emitir, P.soplo, cab, undefined, undefined, ec);
  if ((cuid & CUI_POSE) !== CUI_ARRODILLA) return;
  const mano = (cuid >> CUI_MANO_SHIFT) & 3;
  if (mano === CUI_MANO_CUENCO) {
    m.extremo(-HOMBRO_X, HOMBRO_Y, 0.03, BRAZO + 0.06, pose.brazoI);
    m.aqui(emitir, P.cuenco, 0);
  } else if (mano === CUI_MANO_HILO) {
    m.extremo(HOMBRO_X, HOMBRO_Y, 0.02, BRAZO + 0.05, pose.brazoD);
    m.aqui(emitir, P.hilo, -pose.inc);
  } else if (mano === CUI_MANO_VARAS) {
    for (const [lado, a] of [[-1, pose.brazoI], [1, pose.brazoD]] as const) {
      m.extremo(lado * HOMBRO_X, HOMBRO_Y, 0.02, BRAZO + 0.05, a);
      m.aqui(emitir, P.varaCura, a + PI / 2);
    }
  }
}

/** Otra fuente del cuidado (la enfermería, `src/tres/modelos/enfermeria.ts`): agente → bits CUI_*, y el otro agente. */
export type FuenteCuidado = (f: FotoModelos, bits: Map<number, number>, otro: Map<number, number>) => void;
const fuentesCuidado: FuenteCuidado[] = [];
export function fuenteCuidado(fu: FuenteCuidado): void {
  fuentesCuidado.push(fu);
}
const cuidBits = new Map<number, number>();
const cuidOtro = new Map<number, number>();
const porId = new Map<number, ColonoVista>();
function cuidadoDe(f: FotoModelos): ReadonlyMap<number, number> {
  cuidBits.clear();
  cuidOtro.clear();
  for (const fu of fuentesCuidado) fu(f, cuidBits, cuidOtro);
  porId.clear();
  if (cuidOtro.size) for (const c of f.colonos) porId.set(c.id, c);
  return cuidBits;
}

const llevado: ColonoVista = { id: -1, person: 0, x: 0, y: 0, z: 0, yaw: 0, act: IDLE, flags: 0, gear: 0, mood: 0, hunger: 0 };
/** El colono tal como se dibuja con su cuidado: el llevado, sobre el hombro de quien lo lleva; el de la cama, derecho en ella. */
function colocarCuidado(f: FotoModelos, c: ColonoVista, k: number): ColonoVista {
  const pz = k & CUI_POSE;
  if (pz === CUI_CARGADO) {
    const q = porId.get(cuidOtro.get(c.id) ?? -1);
    if (!q) return c;
    Object.assign(llevado, c);
    const g = q.yaw + PI / 2;
    // El cuerpo va de la cadera (origen) hacia la cabeza por (sin g, cos g): la cintura queda sobre el hombro.
    const s = ESCALA_COLONO * 0.3;
    llevado.x = q.x - Math.sin(g) * s;
    llevado.y = q.y - Math.cos(g) * s;
    llevado.z = q.z;
    llevado.yaw = g;
    llevado.act = IDLE;
    return llevado;
  }
  if (pz === CUI_ACOSTADO && k & CUI_EN_CAMA) {
    Object.assign(llevado, c);
    const x = Math.round(c.x), y = Math.round(c.y);
    const g = giroContraPared(f.mapa, x, y, c.z);
    // Boca arriba la cabeza va hacia −Z local: hacia la cabecera, contra la pared.
    llevado.x = x + Math.sin(g) * 0.38;
    llevado.y = y + Math.cos(g) * 0.38;
    llevado.yaw = g;
    return llevado;
  }
  return c;
}

// --------------------------------------------------------------------------------------------- magia y dioses, MD5

/**
 * Lo arcano de cada colono (ficha MD5 de docs/diseno.md; bits que llena `src/tres/modelos/dioses.ts` con
 * `fuenteArcano` desde `Snapshot.tres.magia` y los huecos de MD3 y MD4). La pose en los dos bits bajos.
 */
export const ARC_POSE = 3, ARC_RUEGA = 1, ARC_VELA = 2, ARC_GRABA = 3;
/** Hondura ≥ 60 (canas y espalda curva) y > 85 (temblor de luz en los ojos). */
export const ARC_HONDO = 4, ARC_MUY_HONDO = 8;
/** MD3: desvelado (siempre de pie) y seco (manos grises); MD4: ojos claros y el cuenco de quien cuece. */
export const ARC_DESVELADO = 16, ARC_SECO = 32, ARC_OJOS = 64, ARC_CUENCO = 128;
/**
 * MD5b: MD4 cuece (en cuclillas, revolviendo con la cuchara) y habla con un muerto (de rodillas, la mano en la tumba);
 * MD3: el velo gris de todo maldito (`ARC_MALDITO`) y el Mudado en su noche (`ARC_MUDADO`: no se dibuja el enano, lo
 * dibuja fauna.ts como la criatura de su esfera con `fuenteFaunaExtra`, desde dioses.ts).
 */
export const ARC_CUECE = 256, ARC_HABLA = 512, ARC_MALDITO = 1024, ARC_MUDADO = 2048;
/** Tono del velo de cada maldición (MALDICIONES de dioses/api.ts: desvelado, seco, mudado). */
const VELO_COL = [0x3e4658, 0x5a4a38, 0x4e3a5e];
/** La maldición del colono que se dibuja (0..2), para el tono de su velo. */
let malK = 0;
/** Lo de cada colono además de los bits: la maldición (agente → índice de MALDICIONES). */
export const malditoK = new Map<number, number>();

/** Lo arcano del colono que se dibuja (0: nada). */
let arc = 0;

function partesArcano(d: Detalle, out: ParteModelo[]): void {
  const N = 64;
  out[P.halo] = parte(d, 85, N, (k) => k.aro(0.15, 0.012, 0xfff2c8, { ao: false, vari: 0 }), { mat: "brilloSuave", colorPorInstancia: false });
  out[P.cincel] = parte(d, 86, N, (k) => {
    k.caja(0.022, 0.16, 0.022, 0x8a6236, { y: -0.04, ao: false });
    k.caja(0.016, 0.06, 0.03, 0xc8c4bc, { y: 0.12, ao: false, vari: 0 });
  }, { colorPorInstancia: false, sombra: true });
  out[P.ojosClaros] = parte(d, 87, N, (k) => {
    for (const x of [-OJO_X, OJO_X]) k.caja(0.038, 0.046, 0.02, 0xffffff, { x, y: OJO_Y - 0.023, z: 0.134, ao: false, vari: 0 });
  }, { mat: "brillo" });
  out[P.brebaje] = parte(d, 88, N, (k) => {
    k.cil(0.07, 0.045, 0.06, 0x6a4a3a, { ao: false, lados: d === "alto" ? 9 : 6 });
    k.cil(0.058, 0.058, 0.01, 0x8fdc78, { y: 0.05, ao: false, vari: 0 });
  }, { colorPorInstancia: false });
  // La cuchara de palo de quien cuece: el mango largo y la pala que entra en la olla.
  out[P.cuchara] = parte(d, 89, N, (k) => {
    k.cil(0.012, 0.014, 0.34, 0x8a6236, { y: -0.04, lados: d === "alto" ? 5 : 4, ao: false });
    k.bola(0.03, 0x7a5430, { y: 0.31, s: [1, 0.5, 1.3], det: 0, ao: false });
  }, { colorPorInstancia: false, sombra: true });
  // El velo del maldito: una nube baja y gris que le cuelga sobre la cabeza y no se va (de su tono por maldición).
  out[P.veloMaldito] = parte(d, 90, N, (k) => {
    k.bola(0.22, 0xffffff, { s: [1.35, 0.45, 1.2], det: 0, ao: false, vari: 0.1 });
    k.bola(0.14, 0xffffff, { x: 0.16, y: -0.04, z: -0.06, s: [1.2, 0.55, 1], det: 0, ao: false, vari: 0.1 });
    // Hilachas que cuelgan del velo (solo alto).
    for (const [x, z] of [[-0.14, 0.08], [0.06, -0.12], [0.18, 0.1]]) k.cono(0.03, 0.16, 0xd8d8d8, { x, y: -0.2, z, rx: PI, ao: false, vari: 0.1, lados: 4, soloAlto: true });
  }, { mat: "humo" });
}

/** La pose de lo arcano (después de la del cuidado): true si la deja completa. Lo hondo curva la espalda igual. */
function poseArcana(p: Pose, t: number, fase: number, andando: boolean): boolean {
  if (arc & ARC_HONDO) { p.inc += 0.16; p.cabeza += 0.1; }
  if (andando) return false; // la pose es de quien está quieto en lo suyo; andando, solo la espalda curva
  if (arc & ARC_DESVELADO) { p.cabeza += 0.22 + 0.06 * Math.sin(t * 0.9 + fase); p.inc += 0.04 * Math.sin(t * 0.7 + fase); } // cabecea de sueño
  if (arc & ARC_CUECE) {
    // En cuclillas frente a la olla: el brazo derecho revuelve en círculo, el izquierdo sostiene el cuenco.
    const g = t * 2.4 + fase;
    p.dy = -0.2; p.piernaI = -1.7; p.piernaD = -1.7; p.inc = 0.22;
    p.brazoD = -1.15 + 0.18 * Math.sin(g); p.brazoI = -0.95; p.cabeza = 0.28;
    return true;
  }
  if (arc & ARC_HABLA) {
    // De rodillas junto a la tumba, la cabeza gacha y la mano derecha puesta en la tierra; casi no se mueve.
    p.dy = -0.16; p.piernaI = -1.45; p.piernaD = -1.45; p.inc = 0.3;
    p.brazoD = -1.05; p.brazoI = -0.35; p.cabeza = 0.42 + 0.03 * Math.sin(t * 0.6 + fase);
    return true;
  }
  const k = arc & ARC_POSE;
  if (k === ARC_RUEGA) {
    // De pie, los brazos alzados; se mece un poco.
    const s = Math.sin(t * 1.2 + fase);
    p.brazoI = -2.75 + 0.08 * s; p.brazoD = -2.75 - 0.08 * s; p.cabeza = -0.35; p.inc -= 0.08;
    return true;
  }
  if (k === ARC_VELA) {
    // Sentado con las piernas cruzadas, las manos en las rodillas; respira lento.
    p.dy = -0.2; p.piernaI = -1.5; p.piernaD = -1.5; p.brazoI = -0.75; p.brazoD = -0.75;
    p.cabeza = 0.12 + 0.03 * Math.sin(t * 0.8 + fase);
    return true;
  }
  if (k === ARC_GRABA) {
    // De rodillas, el brazo derecho adelante con el cincel; golpecitos.
    const g = Math.max(0, Math.sin(t * 6 + fase));
    p.dy = -0.16; p.piernaI = -1.45; p.piernaD = -1.45; p.inc = 0.18;
    p.brazoD = -1.5 - 0.15 * g; p.brazoI = -1.2; p.cabeza = 0.1;
    return true;
  }
  return false;
}

/** Las partes de lo arcano sobre el cuerpo ya posado (el marco `m` sigue en la cabeza). */
function emitirArcano(emitir: Emitir, t: number, fase: number, alto: boolean, cab: number, ec: number, andando: boolean): void {
  if ((arc & ARC_POSE) === ARC_VELA && !andando) {
    m.punto(0, CUELLO_Y + 0.42, 0);
    emitir(P.halo, m.px, m.py + 0.02 * Math.sin(t * 1.3 + fase), m.pz, m.giro, m.s * ec);
  }
  if (arc & ARC_OJOS || (arc & ARC_MUY_HONDO && alto && Math.sin(t * 4.3 + fase) > 0.2)) {
    m.punto(0, CUELLO_Y, 0);
    m.aqui(emitir, P.ojosClaros, cab, undefined, undefined, ec * 1.01);
  }
  if ((arc & ARC_POSE) === ARC_GRABA && !andando) {
    m.extremo(HOMBRO_X, HOMBRO_Y, 0.02, BRAZO + 0.04, pose.brazoD);
    m.aqui(emitir, P.cincel, pose.brazoD + PI / 2);
  }
  if (arc & ARC_CUENCO) {
    m.extremo(-HOMBRO_X, HOMBRO_Y, 0.03, BRAZO + 0.06, pose.brazoI);
    m.aqui(emitir, P.brebaje, 0);
  }
  if (arc & ARC_CUECE && !andando) {
    m.extremo(HOMBRO_X, HOMBRO_Y, 0.02, BRAZO + 0.04, pose.brazoD);
    m.aqui(emitir, P.cuchara, pose.brazoD + PI / 2);
  }
  if (arc & ARC_MALDITO) {
    // Sobre la cabeza, sin la inclinación del cuerpo: baja y sube despacio, y respira (se lee de lejos, también en bajo).
    m.punto(0, CUELLO_Y + 0.62, 0);
    const r = 1 + 0.08 * Math.sin(t * 1.1 + fase);
    emitir(P.veloMaldito, m.px, m.py + 0.03 * Math.sin(t * 0.8 + fase), m.pz, t * 0.15 + fase, [r * ec, ec, r * ec], VELO_COL[malK] ?? VELO_COL[0]);
  }
}

/** Otra fuente de lo arcano (los dioses y la magia, `src/tres/modelos/dioses.ts`): agente → bits ARC_*. */
export type FuenteArcano = (f: FotoModelos, bits: Map<number, number>) => void;
const fuentesArcano: FuenteArcano[] = [];
export function fuenteArcano(fu: FuenteArcano): void {
  fuentesArcano.push(fu);
}
const arcBits = new Map<number, number>();
function arcanoDe(f: FotoModelos): ReadonlyMap<number, number> {
  arcBits.clear();
  malditoK.clear();
  for (const fu of fuentesArcano) fu(f, arcBits);
  return arcBits;
}
const deshora: ColonoVista = { id: -1, person: 0, x: 0, y: 0, z: 0, yaw: 0, act: IDLE, flags: 0, gear: 0, mood: 0, hunger: 0 };
function despierto(c: ColonoVista): ColonoVista {
  Object.assign(deshora, c);
  deshora.act = IDLE;
  return deshora;
}

/** Emite un colono con lo arcano dado (para la galería y las medidas). */
export function emitirColonoArcano(c: ColonoVista, bits: number, t: number, detalle: Detalle, emitir: Emitir, maldicion = 0): void {
  arc = bits;
  malK = maldicion;
  emitirColono(c, t, detalle, 1, emitir);
  arc = 0;
  malK = 0;
}

// --------------------------------------------------------------------------------------------- C5c: piezas de criatura

/**
 * Fase 8e, tramo C5c (ficha V8 de "Criaturas fantásticas" en docs/diseno.md): el abrigo de piel blanca de escarchón (casi blanco, se lee contra
 * la piel parda y la tela cruda) y las placas de la rodela y del casco: quitina parda verdosa y escama en placa gris
 * azulada (PLACA_COL por `placaVista`: 0 nada, 1 quitina, 2 escama). Sin piezas de criatura no se pinta nada distinto.
 */
const PIEL_BLANCA = 0xeeeadf;
export const PLACA_COL = [0, 0x6e6a3c, 0x5e7480];
/** Las piezas de criatura del colono que se dibuja (bits PC_* de protocol.ts; 0 nada). */
let pc = 0;
const pcMapa = new Map<number, number>();
/** Agente → bits PC_* de `Snapshot.piezasCriatura3d` (vacío si nadie lleva ninguna). */
function piezasCriaturaDe(f: FotoModelos): ReadonlyMap<number, number> {
  pcMapa.clear();
  const v = f.snap.piezasCriatura3d;
  if (v) for (let i = 0; i + 1 < v.length; i += 2) pcMapa.set(v[i], v[i + 1]);
  return pcMapa;
}
/** Emite un colono con sus piezas de criatura dadas (para la galería y las medidas). */
export function emitirColonoCriatura(c: ColonoVista, bits: number, t: number, detalle: Detalle, emitir: Emitir): void {
  pc = bits;
  emitirColono(c, t, detalle, 1, emitir);
  pc = 0;
}
import { PC_ABRIGO_BLANCO, PC_RODELA_SHIFT, PC_CASCO_SHIFT, PC_PLACA } from "../../core/protocol";

// --------------------------------------------------------------------------------------------- 10i: las manos de las eras

/**
 * Fase 10, tramo 10i ("Ficha 10i · Vista 3D y pantalla de las eras" de docs/diseno.md): la pose de quien trabaja en lo
 * de las eras, de `Snapshot.edades.poses` (agente → `POSE_EDAD` de protocol.ts, por `fuenteEdad` de edades.ts): pisa el
 * fuelle de olla (soplar), echa tierra a la carbonera con la pala (palear), rompe el molde con el martillo (martillar)
 * y empuja la carretilla (empujar: inclinado, los brazos abajo y adelante en las varas). Los tintes de metal de la
 * herramienta (10 bronce, 12 cobre, 13 hierro, 14 hierro colado) van en `TINTE`.
 */
const EDAD_SOPLAR = 1, EDAD_PALEAR = 2, EDAD_MARTILLAR = 3, EDAD_EMPUJAR = 4;
/** La pose de las eras del colono que se dibuja (0: ninguna). */
let edad = 0;

function partesEdad(d: Detalle, out: ParteModelo[]): void {
  const N = 64;
  out[P.palaHoja] = parte(d, 92, N, (k) => k.caja(0.13, 0.02, 0.16, 0x5a5e66, { y: 0.42, z: 0.05, rx: 0.2, ao: false }), { colorPorInstancia: false });
  out[P.martilloCab] = parte(d, 93, N, (k) => k.caja(0.06, 0.06, 0.13, 0xffffff, { y: 0.24, ao: false }), {});
}

/** La pose de las eras (después de la arcana): true si la deja completa. Andando solo empuja la carretilla. */
function poseEdad(p: Pose, t: number, fase: number, andando: boolean): boolean {
  if (edad === EDAD_EMPUJAR) {
    // Inclinado sobre las varas: los brazos abajo y adelante, quietos; las piernas siguen el paso que ya llevan.
    p.inc += 0.32; p.brazoI = -0.75; p.brazoD = -0.75; p.cabeza = -0.15;
    return !andando;
  }
  if (andando) return false;
  if (edad === EDAD_SOPLAR) {
    // Pisa los dos odres por turno: sube una rodilla y baja la otra, los brazos abiertos para el equilibrio.
    const s = Math.sin(t * 6 + fase);
    p.piernaI = -0.7 * Math.max(0, s); p.piernaD = -0.7 * Math.max(0, -s);
    p.dy = 0.04 * Math.abs(s); p.brazoI = -0.5; p.brazoD = -0.5; p.cabeza = 0.15;
    return true;
  }
  if (edad === EDAD_PALEAR) {
    // Clava la pala abajo y la sube a la carbonera (vaivén lento, el cuerpo acompaña).
    const k = 0.5 + 0.5 * Math.sin(t * 2.6 + fase);
    p.inc += 0.25 + 0.2 * (1 - k); p.brazoD = -0.6 - 1.0 * k; p.brazoI = -0.4 - 0.9 * k; p.piernaI = -0.2; p.piernaD = 0.15;
    p.herr = PI / 2 + 0.4;
    return true;
  }
  if (edad === EDAD_MARTILLAR) {
    // De rodillas junto al molde: golpes cortos y secos.
    const f = ((t * 3.2 + fase) / (2 * PI)) % 1;
    const k = f < 0.75 ? f / 0.75 : 1 - (f - 0.75) / 0.25;
    p.dy = -0.16; p.piernaI = -1.45; p.piernaD = -1.45; p.inc = 0.3;
    p.brazoD = -0.6 - 1.6 * k; p.brazoI = -0.9; p.cabeza = 0.25;
    return true;
  }
  return poseIndustria(p, t, fase); // 11j: manómetro, llave y puerta (al final del archivo)
}

/** ¿La pose de las eras reemplaza la herramienta de siempre? (pala y martillo van en su lugar). */
function edadConHerramienta(andando: boolean): boolean {
  return !andando && (edad === EDAD_PALEAR || edad === EDAD_MARTILLAR || edad === IND_LLAVE);
}

/** La pala o el martillo en la mano derecha (el martillo con el tinte de la herramienta que lleva: metal si es de metal). */
function emitirEdad(emitir: Emitir, andando: boolean, gear: number): void {
  if (andando) return;
  if (edad === EDAD_PALEAR) {
    m.extremo(HOMBRO_X, HOMBRO_Y, 0.02, BRAZO + 0.04, pose.brazoD);
    const inc = pose.brazoD + pose.herr;
    m.aqui(emitir, P.mangoLargo, inc);
    m.aqui(emitir, P.palaHoja, inc);
  } else if (edad === EDAD_MARTILLAR) {
    m.extremo(HOMBRO_X, HOMBRO_Y, 0.02, BRAZO + 0.04, pose.brazoD);
    const inc = pose.brazoD + PI / 2;
    const ti = (gear >> 6) & 15;
    m.aqui(emitir, P.mangoCorto, inc);
    m.aqui(emitir, P.martilloCab, inc, TINTE[ti >= 10 ? ti : 13] ?? TINTE[13]);
  } else if (edad === IND_LLAVE) emitirIndustria(emitir);
}

/** Otra fuente de las poses de las eras (edades.ts): agente → `POSE_EDAD`. */
export type FuenteEdad = (f: FotoModelos, poses: Map<number, number>) => void;
const fuentesEdad: FuenteEdad[] = [];
export function fuenteEdad(fu: FuenteEdad): void {
  fuentesEdad.push(fu);
}
const edPoses = new Map<number, number>();
function edadDe(f: FotoModelos): ReadonlyMap<number, number> {
  edPoses.clear();
  for (const fu of fuentesEdad) fu(f, edPoses);
  return edPoses;
}

/** Emite un colono con la pose de las eras dada (para la galería y las medidas). */
export function emitirColonoEdad(c: ColonoVista, poseEdad: number, t: number, detalle: Detalle, emitir: Emitir): void {
  edad = poseEdad;
  emitirColono(c, t, detalle, 1, emitir);
  edad = 0;
}

/**
 * Fase 11, tramo 11j ("Ficha 11j" de docs/diseno.md): las poses de las eras 7 a 9, de `Snapshot.industria.poses`
 * (`POSE_INDUSTRIA` de protocol.ts, por `fuenteEdad` de industria.ts). El fogonero palea (la pose 2 de la 10i), mira
 * el manómetro (5: la cabeza alta y una mano junto al reloj), golpea la válvula con la llave (6: golpes de pie, la
 * llave de hierro) y quien pasa por la puerta del sello la cierra (7: los dos brazos adelante girando el volante).
 */
const IND_MANOMETRO = 5, IND_LLAVE = 6, IND_PUERTA = 7;

function poseIndustria(p: Pose, t: number, fase: number): boolean {
  if (edad === IND_MANOMETRO) {
    p.cabeza = -0.3; p.brazoD = -1.25 + 0.06 * Math.sin(t * 1.3 + fase); p.brazoI = -0.2; p.inc += 0.08;
    return true;
  }
  if (edad === IND_LLAVE) {
    const f = ((t * 3.6 + fase) / (2 * PI)) % 1;
    const k = f < 0.7 ? f / 0.7 : 1 - (f - 0.7) / 0.3;
    p.inc += 0.15; p.brazoD = -0.9 - 1.3 * k; p.brazoI = -0.5; p.cabeza = 0.1; p.piernaI = -0.15; p.piernaD = 0.15;
    return true;
  }
  if (edad === IND_PUERTA) {
    const s = Math.sin(t * 2.2 + fase);
    p.inc += 0.2; p.brazoI = -1.35 + 0.25 * s; p.brazoD = -1.35 - 0.25 * s; p.piernaI = -0.3; p.piernaD = 0.25;
    return true;
  }
  return false;
}

/** La llave de hierro en la mano derecha (mango corto y cabeza teñida de hierro). */
function emitirIndustria(emitir: Emitir): void {
  m.extremo(HOMBRO_X, HOMBRO_Y, 0.02, BRAZO + 0.04, pose.brazoD);
  const inc = pose.brazoD + PI / 2;
  m.aqui(emitir, P.mangoCorto, inc);
  m.aqui(emitir, P.martilloCab, inc, TINTE[13]);
}

// --------------------------------------------------------------------------------------------- peleas, parte 1

/** La pose de la pelea del colono que se dibuja (null: la de siempre) y su destello al recibir. */
let pel: Actor | null = null;
let golpeTun = 0;
const DESTELLO = 0xfff2dc;
const conPeleaTmp: ColonoVista = { id: -1, person: 0, x: 0, y: 0, z: 0, yaw: 0, act: IDLE, flags: 0, gear: 0, mood: 0, hunger: 0 };
/** El colono corrido y girado por la pelea (una copia de trabajo: no se guarda). */
function conPelea(c: ColonoVista, a: Actor): ColonoVista {
  const o = conPeleaTmp;
  Object.assign(o, c);
  if (a.gear !== undefined) o.gear = a.gear;
  if (a.camina) {
    o.x = c.x + a.ox; o.y = c.y + a.oz; o.yaw = a.yaw; o.act = WALK;
    return o;
  }
  const q = a.pose, yaw = a.yaw + q.tw * 0.6, s = ESCALA_COLONO;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  o.x = c.x + a.ox + (q.dx * cy + q.dz * sy) * s;
  o.y = c.y + a.oz + (-q.dx * sy + q.dz * cy) * s;
  o.yaw = yaw;
  if (o.act === DEAD || o.act === SLEEP || o.act === EAT || o.act === WORK || o.act === WALK) o.act = IDLE;
  return o;
}
const enemigoTmp: ColonoVista = { id: -1, person: 0, x: 0, y: 0, z: 0, yaw: 0, act: IDLE, flags: FLAG_DRAFTED, gear: 0, mood: 0, hunger: 0 };
/** Uno de ellos con el cuerpo del enano: su clan en la ropa, lanza (el jefe, hacha y casco de metal) y rodela de cuero. */
function enemigoComoColono(cu: Cuerpo): ColonoVista {
  const e = enemigoTmp;
  const r = -1 - cu.clave;
  e.id = -2000 - r;
  e.person = 200000 + (cu.clan & 7) * 97 + cu.cara;
  e.x = cu.X - 0.5; e.y = cu.Z - 0.5; e.z = -cu.Y;
  e.act = IDLE;
  e.flags = FLAG_DRAFTED;
  e.gear = cu.jefe ? gearArma(MANO_ARMA.hacha, 13, 2, 3, false) : gearArma(MANO_ARMA.lanzaGuerra, 13, (cu.cara & 1) + 1, cu.cara % 3 === 0 ? 1 : 0, false);
  return e;
}

// --------------------------------------------------------------------------------------------- la guerra de cada era

/**
 * La guerra, parte 8, la vista (2026-12-27): lo que cada uno lleva en la batalla según la era de su lado
 * (`src/tres/kit-era.ts`, de `Snapshot.batalla.kit`). Formas propias: la pica el doble de larga que la lanza, la
 * ballesta con su arco atravesado, el arcabuz de caño grueso con la mecha, el fusil fino con la bayoneta; el escudo
 * grande ovalado del muro, el largo rectangular con su umbo (pintado del color del lado); los cascos de cada era y el
 * peto (color por instancia); la radio a la espalda del cabo. En bajo, sin lo chico (cuerda, mecha, remaches, antena).
 */
function partesKit(d: Detalle, out: ParteModelo[]): void {
  const a = d === "alto";
  const N = 256;
  const fijo = { colorPorInstancia: false, sombra: true };
  const sombra = { sombra: true };
  const madera = 0x8a5e36, hierro = 0x3a3c42, acero = 0xd0d8e0;
  out[P.pica] = parte(d, 94, N, (k) => {
    k.cil(0.016, 0.019, 2.1, madera, { y: -0.95, ao: false, lados: a ? 5 : 4 });
    k.cono(0.026, 0.16, acero, { y: 1.15, ao: false, lados: 4 });
    k.caja(0.012, 0.16, 0.012, hierro, { y: 1.02, ao: false, soloAlto: true }); // las lengüetas
  }, fijo);
  out[P.ballesta] = parte(d, 95, N, (k) => {
    k.caja(0.045, 0.5, 0.05, madera, { y: -0.18, ao: false });
    k.caja(0.42, 0.025, 0.03, hierro, { y: 0.28, ao: false }); // el arco de acero
    k.caja(0.4, 0.006, 0.006, 0xe8e0c8, { y: 0.24, ao: false, soloAlto: true }); // la cuerda
    k.caja(0.02, 0.06, 0.05, hierro, { y: -0.08, z: -0.04, ao: false, soloAlto: true }); // la nuez
  }, fijo);
  out[P.arcabuz] = parte(d, 96, N, (k) => {
    k.caja(0.06, 0.3, 0.07, madera, { y: -0.42, ao: false }); // la culata
    k.caja(0.045, 0.42, 0.05, madera, { y: -0.12, ao: false });
    k.cil(0.022, 0.024, 0.62, hierro, { y: -0.08, z: 0.02, ao: false, lados: a ? 6 : 4 }); // el caño
    k.caja(0.012, 0.08, 0.012, 0xc9a860, { y: -0.2, x: 0.035, ao: false, soloAlto: true }); // la mecha
  }, fijo);
  out[P.fusil] = parte(d, 97, N, (k) => {
    k.caja(0.05, 0.26, 0.06, madera, { y: -0.4, ao: false });
    k.caja(0.035, 0.42, 0.04, madera, { y: -0.14, ao: false });
    k.cil(0.012, 0.014, 0.6, hierro, { y: -0.1, z: 0.018, ao: false, lados: a ? 5 : 3 });
    k.cono(0.012, 0.2, acero, { y: 0.5, z: 0.018, ao: false, lados: 3 }); // la bayoneta
  }, fijo);
  out[P.escudoGrande] = parte(d, 98, N, (k) => {
    k.cil(0.22, 0.22, 0.04, 0xffffff, { rx: PI / 2, z: 0.02, s: [1, 1.35, 1], ao: false, lados: a ? 12 : 8 });
    k.cil(0.228, 0.228, 0.03, 0xd8d0c0, { rx: PI / 2, z: 0.01, s: [1, 1.35, 1], ao: false, lados: 12, abierto: true, soloAlto: true }); // el borde
    k.bola(0.05, 0xb0a890, { z: 0.07, det: 0, ao: false });
  }, sombra);
  out[P.escudoLargo] = parte(d, 99, N, (k) => {
    k.caja(0.3, 0.48, 0.035, 0xffffff, { y: -0.24, z: 0.03, ao: false });
    k.caja(0.06, 0.5, 0.04, 0xd0d0d0, { x: -0.16, y: -0.25, z: 0.01, ry: 0.5, ao: false, soloAlto: true }); // curvado a los lados
    k.caja(0.06, 0.5, 0.04, 0xd0d0d0, { x: 0.16, y: -0.25, z: 0.01, ry: -0.5, ao: false, soloAlto: true });
    k.bola(0.055, 0xc8b070, { z: 0.06, det: 0, ao: false }); // el umbo de bronce
  }, sombra);
  // Los cascos cuelgan de la cabeza como `cascoPieza` (y = 0.15 la frente).
  const casquete = (k: Forja, s: readonly [number, number, number] = [1, 0.92, 1]) => k.globo(0.176, 0xffffff, { y: 0.15, u: a ? 10 : 7, v: a ? 3 : 2, hasta: 1.35, s, ao: false });
  out[P.yelmoCresta] = parte(d, 100, N, (k) => {
    casquete(k);
    k.caja(0.035, 0.1, 0.32, 0xb03a2e, { y: 0.31, ao: false }); // la cresta de crin
    k.caja(0.05, 0.12, 0.08, 0xe0e0e0, { x: -0.15, y: 0.06, z: 0.08, ao: false, soloAlto: true }); // las carrilleras
    k.caja(0.05, 0.12, 0.08, 0xe0e0e0, { x: 0.15, y: 0.06, z: 0.08, ao: false, soloAlto: true });
  }, sombra);
  out[P.celada] = parte(d, 101, N, (k) => {
    casquete(k, [1, 1, 1.08]);
    k.caja(0.3, 0.05, 0.12, 0xe6e6e6, { y: 0.12, z: -0.16, rx: -0.4, ao: false }); // la cola
    k.caja(0.24, 0.02, 0.02, 0x202428, { y: 0.17, z: 0.17, ao: false, vari: 0 }); // la mirilla
  }, sombra);
  out[P.morrion] = parte(d, 102, N, (k) => {
    k.globo(0.17, 0xffffff, { y: 0.18, u: a ? 10 : 7, v: a ? 3 : 2, hasta: 1.3, s: [0.92, 1.15, 1.1], ao: false });
    k.caja(0.02, 0.09, 0.3, 0xe6e6e6, { y: 0.33, ao: false }); // la cresta
    k.cil(0.215, 0.215, 0.018, 0xe0e0e0, { y: 0.17, s: [0.8, 1, 1.22], ao: false, lados: a ? 12 : 8 }); // el ala
  }, sombra);
  out[P.cascoPlato] = parte(d, 103, N, (k) => {
    k.globo(0.16, 0xffffff, { y: 0.17, u: a ? 10 : 7, v: a ? 3 : 2, hasta: 1.25, s: [1, 0.6, 1], ao: false });
    k.cil(0.27, 0.27, 0.014, 0xe0e0e0, { y: 0.17, ao: false, lados: a ? 12 : 8 });
  }, sombra);
  out[P.cascoAcero] = parte(d, 104, N, (k) => {
    casquete(k, [1, 0.95, 1.02]);
    k.cil(0.18, 0.215, 0.07, 0xe0e0e0, { y: 0.11, ao: false, lados: a ? 12 : 8, abierto: true }); // el faldón
  }, sombra);
  out[P.cascoCerrado] = parte(d, 105, N, (k) => {
    k.globo(0.182, 0xffffff, { y: 0.15, u: a ? 10 : 7, v: a ? 5 : 3, s: [1, 1.02, 1.04], ao: false });
    k.caja(0.26, 0.05, 0.04, 0x70c8e8, { y: 0.15, z: 0.165, ao: false, vari: 0 }); // el visor
    k.caja(0.03, 0.12, 0.03, 0x9098a0, { x: 0.12, y: 0.3, ao: false, soloAlto: true }); // el filtro del aire
  }, sombra);
  // El peto, sobre la túnica (como el tronco: el ancho de cada uno va en la escala).
  out[P.peto] = parte(d, 106, N, (k) => {
    k.torno(a ? [[0.222, 0.3], [0.226, 0.42], [0.205, 0.52], [0.15, 0.59]] : [[0.222, 0.3], [0.222, 0.48], [0.15, 0.59]], 0xffffff,
      { ry: PI / (a ? 8 : 6), s: [1.06, 1, 0.94], lados: a ? 8 : 6, ao: false });
    k.bola(0.075, 0xe0e0e0, { x: -0.2, y: 0.56, s: [1, 0.7, 1], det: 0, ao: false, soloAlto: true }); // las hombreras
    k.bola(0.075, 0xe0e0e0, { x: 0.2, y: 0.56, s: [1, 0.7, 1], det: 0, ao: false, soloAlto: true });
  }, sombra);
  out[P.radio] = parte(d, 107, N, (k) => {
    k.caja(0.17, 0.22, 0.09, 0x5a6048, { y: 0.32, z: -0.26 });
    k.caja(0.06, 0.04, 0.02, 0x202020, { x: 0.04, y: 0.48, z: -0.24, ao: false, soloAlto: true });
    k.cil(0.005, 0.005, 0.45, 0x202020, { x: 0.06, y: 0.52, z: -0.27, lados: 3, ao: false, soloAlto: true }); // la antena
  }, fijo);
}

/** El kit de la era del colono que se dibuja (null: lo de siempre) y los kits de la foto. */
let kitC: Kit | null = null;
const VACIO_KITS: ReadonlyMap<number, Kit> = new Map();
let kitsAhora: ReadonlyMap<number, Kit> = VACIO_KITS;
/** Para los de ellos con cuerpo de enano (su clave no es un agente): el kit se pone a mano. */
let kitForzado: Kit | null | undefined;
const ESCUDO_KIT = [-1, P.rodela, P.escudoGrande, P.escudoLargo];
const CASCO_KIT = [-1, P.cascoPieza, P.yelmoCresta, P.cascoPieza, P.celada, P.morrion, P.cascoPlato, P.cascoAcero, P.cascoCerrado];
/** El color del lado: la tira, el escudo pintado (el de la colonia; rojo oscuro el de ellos). */
const colorLado = (k: Kit): number => (k.lado === 0 ? (estiloColor >= 0 ? estiloColor : 0xb03a2e) : ROJO_ELLOS);

/** El arma de la era en la mano derecha (en lugar de la de verdad). */
function armaKit(k: Kit, emitir: Emitir, alto: boolean): void {
  const a = pose.brazoD;
  m.extremo(HOMBRO_X, HOMBRO_Y, 0.02, BRAZO + 0.04, a);
  const inc = a + pose.herr;
  const tin = TINTE[k.tinte] ?? TINTE[0];
  switch (k.arma) {
    case KArma.Maza: m.aqui(emitir, P.mangoMedio, inc); return void m.aqui(emitir, P.cabMaza, inc, tin);
    case KArma.Lanza:
      m.aqui(emitir, P.astaGuerra, inc);
      m.aqui(emitir, P.tiraGuerra, inc, colorLado(k));
      return void m.aqui(emitir, P.puntaGuerra, inc, tin);
    case KArma.Hacha: m.aqui(emitir, P.mangoMedio, inc); return void m.aqui(emitir, P.hojaHacha, inc, tin);
    case KArma.Espada:
      m.aqui(emitir, P.hojaDura, inc, tin);
      if (alto) m.aqui(emitir, P.filo, inc);
      return;
    case KArma.Honda: return void m.aqui(emitir, P.honda, a);
    case KArma.Pica: return void m.aqui(emitir, P.pica, inc);
    case KArma.Ballesta: return void m.aqui(emitir, P.ballesta, inc);
    case KArma.Arcabuz: return void m.aqui(emitir, P.arcabuz, inc);
    case KArma.Fusil: return void m.aqui(emitir, P.fusil, inc);
    case KArma.Pico: m.aqui(emitir, P.mangoCorto, inc); return void m.aqui(emitir, P.cabPico, inc, tin);
  }
}

/** Emite un colono con el kit de una era (para la galería y las pruebas de costo). */
export function emitirColonoKit(c: ColonoVista, k: Kit | null, t: number, detalle: Detalle, estilo: number, emitir: Emitir): void {
  kitForzado = k;
  emitirColono(c, t, detalle, estilo, emitir);
  kitForzado = undefined;
}
