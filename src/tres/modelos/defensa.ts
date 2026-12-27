/**
 * Vista 3D, modelos: lo de la defensa (fase 9, tramo 9b; ficha "Fase 9b: cómo se ve la defensa" de docs/diseno.md).
 * Lee `Snapshot.defensa` (de a seis: tipo, x, y, a, b, c; tipos DEF_* de src/core/defensa) sin guardar nada entre
 * cuadros: la capa viene en cada foto mientras haya algo.
 *  - Puerta de la boca: dos postes y tablas de madera; con la tranca, el travesaño; golpeada, se inclina y oscurece
 *    (c = aguante en %). La barricada (a = 3) es un montón de piedras y troncos.
 *  - Mojón del vigía: piedras apiladas con el cuerno; de noche, una tea encendida; con amenaza, el banderín rojo.
 *  - Zanja de puntas: la franja oscura con estacas; recordada (b = 1), las estacas al aire (ya no engaña).
 *  - Humo en la boca: el montón de ramas verdes junto a la boca. Techo suelto: dos puntales bajo la galería.
 *  - Poste de golpes, estandarte (la tela ondea) y la piedra de los caídos (una muesca por muerto, hasta 10).
 *  - Campamento enemigo: tiendas cónicas del color del clan (a), la del jefe más grande y con banderín; la fogata.
 *  - Enemigos: figuras con lanza del color del clan; el jefe con cresta; las bestias, cuadrúpedos oscuros.
 *  - Por colono (a = agente): la guardia con escudo (b: 0 madera, 1 cuero, 2 bronce) y casco (c), el caído con la
 *    manta roja bajo el cuerpo y la marca que late, y los cautivos sentados con su soga. Las secuelas (muleta, parche,
 *    mano vendada, cicatriz) las dibuja secuelas.ts (9f: las comparte la enfermería).
 * Lo que todavía no está (fantasma, en obra) va con el material fantasma, como las obras solas.
 */
import type { Emitir, FotoModelos, Modelo3D } from "./api";
import { juego, ruidoCasilla } from "./comun";
import type { Forja } from "./geo";
import { mezcla } from "./geo";
import { peleaDe, type PeleaFrame } from "./pelea";
import { grandeConCuerpo, grandeEnMapa } from "./criaturas";
import { asaltoDe, puertaCaida, type AsaltoFrame } from "./asalto";
import { KEscudo, kitsDe, ROJO_ELLOS, type Kit } from "../kit-era";

const PI = Math.PI;
const MADERA = 0x8a5a2b, MADERA_OSC = 0x5e3d1c, PIEDRA = 0x8d8a84, PIEDRA_CLARA = 0xb3b0a8, ROJO = 0xb3342a, HUESO = 0xefe4c8;
/** Colores de los clanes (enemigos y tiendas), por número de clan. */
export const CLAN = [0x7a4a8c, 0x3f6f8f, 0x8f3f3f, 0x6f8f3f, 0x8f7a3f, 0x3f8f7a, 0x5a5a8f, 0x4a4038];
/** Escudos por material: madera, cuero, bronce. */
const ESCUDO = [0x8a5a2b, 0xa0703a, 0xc08a3a];

// Tipos de la capa (los mismos números que src/core/defensa/index.ts: no se importa el núcleo en la vista).
const T_PUERTA = 1, T_VIGIA = 2, T_ZANJA = 3, T_HUMO = 4, T_TECHO = 5, T_PATIO = 6, T_ESTANDARTE = 7, T_PIEDRA = 8;
const T_TIENDA = 9, T_FOGATA = 10, T_ENEMIGO = 11, T_GUARDIA = 12, T_CAIDO = 13, T_SECUELA = 14, T_CAUTIVO = 15;
export const DEFENSA_STRIDE = 6;

const puerta = (k: Forja) => {
  k.caja(0.1, 0.95, 0.1, MADERA_OSC, { x: -0.42 });
  k.caja(0.1, 0.95, 0.1, MADERA_OSC, { x: 0.42 });
  for (let j = -3; j <= 3; j++) k.caja(0.12, 0.85, 0.06, MADERA, { x: j * 0.115, y: 0.02, vari: 0.15 });
  k.caja(0.86, 0.06, 0.08, MADERA_OSC, { y: 0.2, z: 0.04 });
  k.caja(0.86, 0.06, 0.08, MADERA_OSC, { y: 0.66, z: 0.04, soloAlto: true });
};
const tranca = (k: Forja) => k.caja(1.0, 0.09, 0.09, 0x4a3018, { y: 0.45, z: 0.1 });
const barricada = (k: Forja) => {
  for (let j = 0; j < 7; j++) k.bola(0.14 + (j % 3) * 0.03, PIEDRA, { x: -0.36 + j * 0.12, y: 0.1 + (j % 2) * 0.12, z: (j % 3) * 0.08 - 0.08, det: 0 });
  k.cil(0.05, 0.05, 0.95, MADERA, { y: 0.32, rz: PI / 2 - 0.2 });
  k.cil(0.05, 0.05, 0.9, MADERA, { y: 0.28, rz: PI / 2 + 0.25, z: 0.1, soloAlto: true });
};
const mojon = (k: Forja) => {
  k.cil(0.26, 0.32, 0.22, PIEDRA, { y: 0, lados: 6 });
  k.cil(0.2, 0.25, 0.22, PIEDRA_CLARA, { y: 0.22, lados: 6 });
  k.cil(0.12, 0.18, 0.2, PIEDRA, { y: 0.44, lados: 6 });
  k.cono(0.05, 0.3, HUESO, { y: 0.66, x: 0.05, rz: -1.1 }); // el cuerno
};
const tea = (k: Forja) => k.cono(0.06, 0.18, 0xffa040, { ao: false, vari: 0 });
const banderin = (k: Forja) => {
  k.cil(0.015, 0.015, 0.5, MADERA_OSC, { y: 0.25 });
  k.caja(0.22, 0.12, 0.01, ROJO, { y: 0.42, x: 0.11, ao: false });
};
const zanja = (k: Forja) => k.losa(0.9, 0.5, 0x2a2018, { y: 0.008, ao: false, vari: 0.05 });
const estacas = (k: Forja) => {
  for (let j = 0; j < 6; j++) k.cono(0.035, 0.22, 0xc8b08a, { x: -0.35 + j * 0.14, z: ((j % 2) - 0.5) * 0.16, rx: ((j % 2) - 0.5) * 0.5 });
};
const ramas = (k: Forja) => {
  for (let j = 0; j < 7; j++) k.cil(0.02, 0.035, 0.5, j % 2 ? 0x5a6a2a : 0x6f5a2a, { y: 0.08 + (j % 3) * 0.05, rz: PI / 2 - 0.3 + j * 0.1, ry: j * 0.9 });
  k.bola(0.18, 0x4f6a2a, { y: 0.15, s: [1.4, 0.6, 1], det: 0, soloAlto: true });
};
const puntales = (k: Forja) => {
  k.cil(0.04, 0.05, 0.98, MADERA, { x: -0.3, y: 0, rz: 0.12 });
  k.cil(0.04, 0.05, 0.98, MADERA, { x: 0.3, y: 0, rz: -0.12 });
  k.caja(0.8, 0.06, 0.12, MADERA_OSC, { y: 0.93 });
};
const poste = (k: Forja) => {
  k.cil(0.07, 0.08, 0.9, MADERA, { y: 0 });
  k.caja(0.5, 0.07, 0.07, MADERA_OSC, { y: 0.62 });
  k.cil(0.12, 0.12, 0.28, 0xa08a5a, { y: 0.3, soloAlto: true }); // el fardo de paja que se golpea
  k.losa(0.8, 0.8, 0x6a5a40, { y: 0.004, ao: false, vari: 0.2 });
};
const asta = (k: Forja) => {
  k.cil(0.025, 0.03, 1.5, MADERA_OSC, { y: 0 });
  k.bola(0.04, 0xc08a3a, { y: 1.52, det: 0 });
};
const tela = (k: Forja) => k.caja(0.42, 0.3, 0.012, 0xffffff, { x: 0.21, ao: false, vari: 0.05 });
const estela = (k: Forja) => {
  k.caja(0.34, 0.8, 0.16, PIEDRA_CLARA, { y: 0 });
  k.cono(0.2, 0.12, PIEDRA_CLARA, { y: 0.8, s: [1, 1, 0.45], lados: 4, ry: PI / 4 });
  k.caja(0.5, 0.08, 0.28, PIEDRA, { y: 0 });
};
const muesca = (k: Forja) => k.caja(0.14, 0.025, 0.01, 0x3a3630, { ao: false, vari: 0 });
const tienda = (k: Forja) => {
  k.cono(0.55, 0.9, 0xffffff, { lados: 7 });
  k.cil(0.02, 0.02, 0.25, MADERA_OSC, { y: 0.85 });
  k.caja(0.18, 0.4, 0.02, 0x2a2018, { y: 0, z: 0.47, ao: false, vari: 0 }); // la abertura
};
const fogata = (k: Forja) => {
  for (let j = 0; j < 5; j++) k.bola(0.07, PIEDRA, { x: Math.cos(j * 1.26) * 0.2, y: 0.03, z: Math.sin(j * 1.26) * 0.2, det: 0 });
  k.cil(0.025, 0.025, 0.3, MADERA_OSC, { y: 0.03, rz: PI / 2, ry: 0.6 });
};
const llama = (k: Forja) => k.cono(0.1, 0.28, 0xff8a30, { ao: false, vari: 0 });
const enemigo = (k: Forja) => {
  enemigoSin(k);
  k.cil(0.015, 0.015, 1.1, MADERA_OSC, { y: 0.0, x: 0.2 }); // la lanza
  k.cono(0.035, 0.12, 0x9aa0a8, { y: 1.1, x: 0.2, ao: false });
};
/** Peleas, parte 4: el que huyó y soltó la lanza. */
const enemigoSin = (k: Forja) => {
  k.cil(0.16, 0.2, 0.42, 0xffffff, { y: 0.14 }); // el cuerpo del color del clan
  k.cil(0.06, 0.07, 0.16, 0x4a3a2a, { y: 0, x: -0.07 });
  k.cil(0.06, 0.07, 0.16, 0x4a3a2a, { y: 0, x: 0.07 });
  k.bola(0.14, 0xd8a880, { y: 0.66, det: 1 });
  k.bola(0.1, 0x6a4a2a, { y: 0.58, z: 0.08, s: [1, 1.2, 0.6], det: 0 }); // la barba
};
const cresta = (k: Forja) => k.caja(0.04, 0.12, 0.26, ROJO, { y: 0.78, ao: false });
const bestia = (k: Forja) => {
  k.caja(0.7, 0.32, 0.3, 0x3a3430, { y: 0.28, vari: 0.1 });
  for (const [x, z] of [[-0.26, -0.1], [-0.26, 0.1], [0.26, -0.1], [0.26, 0.1]] as const) k.caja(0.08, 0.28, 0.08, 0x2a2420, { x, z });
  k.caja(0.24, 0.22, 0.22, 0x3a3430, { x: 0.42, y: 0.38 });
  k.bola(0.025, 0xd03020, { x: 0.55, y: 0.45, z: 0.06, det: 0, ao: false });
  k.bola(0.025, 0xd03020, { x: 0.55, y: 0.45, z: -0.06, det: 0, ao: false });
};
const escudo = (k: Forja) => {
  k.cil(0.17, 0.17, 0.04, 0xffffff, { rx: PI / 2, ao: false });
  k.bola(0.045, 0x9aa0a8, { z: 0.03, det: 0, ao: false });
};
const casco = (k: Forja) => {
  k.bola(0.16, 0x9aa0a8, { s: [1, 0.72, 1], ao: false });
  k.caja(0.03, 0.12, 0.03, 0x7a8088, { y: -0.1, z: 0.15, ao: false });
};
const manta = (k: Forja) => k.losa(0.8, 0.5, 0x9a2a22, { y: 0.006, ao: false, vari: 0.1 });
const marca = (k: Forja) => k.punta(0.07, 0xff4a3a, { ao: false, vari: 0, s: [0.8, 1.3, 0.8] });
const cautivo = (k: Forja) => {
  k.cil(0.16, 0.2, 0.3, 0xffffff, { y: 0.04 });
  k.bola(0.13, 0xd8a880, { y: 0.48, det: 1 });
  k.aro(0.18, 0.02, 0x9a8a5a, { y: 0.2, rx: PI / 2, ao: false });
};

// La guerra, parte 8 (vista): lo de la era en la figura de ellos (kit-era.ts). Cada pieza ya va en su lugar de la
// figura (mira a +Z), así se pone con el mismo origen, giro e inclinación que el cuerpo.
const MAD = 0x6a4a2a, HIERRO = 0x3a3c42, ACERO = 0xc8d0d8;
const fLanza = (k: Forja) => {
  k.cil(0.015, 0.015, 1.1, MADERA_OSC, { x: 0.2 });
  k.cono(0.035, 0.12, ACERO, { y: 1.1, x: 0.2, ao: false });
};
const fPica = (k: Forja) => {
  k.cil(0.013, 0.015, 1.75, MADERA_OSC, { x: 0.2 });
  k.cono(0.028, 0.12, ACERO, { y: 1.75, x: 0.2, ao: false });
};
const fHacha = (k: Forja) => {
  k.cil(0.016, 0.016, 0.62, MAD, { x: 0.22, rx: 0.25 });
  k.caja(0.03, 0.13, 0.11, ACERO, { x: 0.22, y: 0.5, z: 0.18, ao: false });
};
const fEspada = (k: Forja) => {
  k.caja(0.07, 0.025, 0.025, MAD, { x: 0.22, y: 0.28 });
  k.caja(0.03, 0.42, 0.012, ACERO, { x: 0.22, y: 0.3, ao: false });
};
const fBallesta = (k: Forja) => {
  k.caja(0.04, 0.4, 0.04, MAD, { x: 0.18, y: 0.3, z: 0.1, rx: 1.2 });
  k.caja(0.34, 0.025, 0.03, HIERRO, { x: 0.18, y: 0.5, z: 0.42, ao: false });
};
const fFuego = (k: Forja) => {
  k.caja(0.045, 0.24, 0.05, MAD, { x: 0.2, y: 0.12 });
  k.cil(0.016, 0.016, 0.62, HIERRO, { x: 0.2, y: 0.34, rz: -0.08, lados: 4 });
};
const escudoF = (k: Forja) => {
  k.cil(0.19, 0.19, 0.035, 0xffffff, { rx: PI / 2, x: -0.12, y: 0.38, z: 0.2, ao: false });
  k.bola(0.04, 0x9aa0a8, { x: -0.12, y: 0.38, z: 0.23, det: 0, ao: false, soloAlto: true });
};
const escudoFL = (k: Forja) => {
  k.caja(0.3, 0.5, 0.035, 0xffffff, { x: -0.12, y: 0.12, z: 0.2, ao: false });
  k.bola(0.045, 0xc8b070, { x: -0.12, y: 0.37, z: 0.23, det: 0, ao: false });
};
const cascoF = (k: Forja) => {
  k.bola(0.155, 0xffffff, { y: 0.7, s: [1, 0.75, 1], det: 0, ao: false });
  k.cil(0.19, 0.19, 0.015, 0xe0e0e0, { y: 0.68, ao: false, soloAlto: true });
};
const petoF = (k: Forja) => k.cil(0.175, 0.205, 0.24, 0xffffff, { y: 0.32, ao: false, abierto: true });

const F = { mat: "fantasma", sombra: false } as const;
const J = juego(9, 256, {
  puerta: [puerta], puertaF: [puerta, F], tranca: [tranca], barricada: [barricada],
  mojon: [mojon], mojonF: [mojon, F], tea: [tea, { mat: "brillo", sombra: false }], banderin: [banderin],
  zanja: [zanja, { sombra: false }], zanjaF: [zanja, F], estacas: [estacas],
  ramas: [ramas], ramasF: [ramas, F], puntales: [puntales], puntalesF: [puntales, F],
  poste: [poste], posteF: [poste, F], asta: [asta], astaF: [asta, F], tela: [tela, { colorPorInstancia: true }],
  estela: [estela], estelaF: [estela, F], muesca: [muesca, { sombra: false }],
  tienda: [tienda, { colorPorInstancia: true, max: 64 }], fogata: [fogata, { max: 16 }], llama: [llama, { mat: "brillo", sombra: false, max: 16 }],
  enemigo: [enemigo, { colorPorInstancia: true, max: 128 }], cresta: [cresta, { max: 16 }], bestia: [bestia, { max: 64 }],
  escudo: [escudo, { colorPorInstancia: true }], casco: [casco],
  manta: [manta, { sombra: false }], marca: [marca, { mat: "brillo", sombra: false }],
  cautivo: [cautivo, { colorPorInstancia: true, max: 32 }],
  enemigoSin: [enemigoSin, { colorPorInstancia: true, max: 128 }],
  fLanza: [fLanza, { max: 128 }], fPica: [fPica, { max: 128 }], fHacha: [fHacha, { max: 128 }], fEspada: [fEspada, { max: 128 }],
  fBallesta: [fBallesta, { max: 128 }], fFuego: [fFuego, { max: 128 }],
  escudoF: [escudoF, { colorPorInstancia: true, max: 128 }], escudoFL: [escudoFL, { colorPorInstancia: true, max: 128 }],
  cascoF: [cascoF, { colorPorInstancia: true, max: 128 }], petoF: [petoF, { colorPorInstancia: true, max: 128 }],
});
const I = J.I;
export const PARTES_DEFENSA = J.nombres;

/** Dónde se para el enemigo `c >> 5` dentro de su casilla (lo usan también las marcas del choque de guerra.ts). */
export const enemigoDx = (x: number, y: number, c: number): number => (ruidoCasilla(x + (c >> 5), y, 33) - 0.5) * 0.5;
export const enemigoDz = (x: number, y: number, c: number): number => (ruidoCasilla(x, y + (c >> 5), 34) - 0.5) * 0.5;

/** Índice del colono por agente (reusado entre cuadros: sin crear objetos). */
let porAgente = new Int32Array(1024);

/** Emite un registro de la capa (exportada para la galería y las pruebas). */
export function emitirDefensa(f: FotoModelos, emitir: Emitir, d: ArrayLike<number>, k: number, Y: number, t: number): void {
  const tipo = d[k], x = d[k + 1], y = d[k + 2], a = d[k + 3], b = d[k + 4], c = d[k + 5];
  const X = x + 0.5, Z = y + 0.5;
  const g = (ruidoCasilla(x, y, 31) - 0.5) * 0.4;
  const hecho = a === 2;
  switch (tipo) {
    case T_PUERTA: {
      // Peleas, parte 4: en el lance del asalto, el aguante baja golpe a golpe, tiembla con cada uno y cae con el último.
      const pv = asaltoF?.puerta && asaltoF.puerta.x === x && asaltoF.puerta.y === y ? asaltoF.puerta : null;
      const tiembla = pv ? Math.sin(t * 60) * 0.03 * pv.golpe : 0;
      if (a === 3) {
        const k = pv ? pv.cae : 0;
        emitir(I.barricada, X + tiembla, Y, Z, g, k > 0 ? [1 + 0.5 * k, 1 - 0.75 * k, 1 + 0.5 * k] : 1);
        break;
      }
      const hp = pv ? pv.hp : c;
      const lado = pv ? pv.lado : (puertaCaida.get(x + 4096 * y) ?? 1);
      const rota = hecho && (pv ? pv.cae >= 1 : c <= 0);
      const golpe = hecho ? Math.max(0, 1 - hp / 100) * 0.25 + (pv ? pv.golpe * 0.12 + pv.cae * 1.32 : 0) : 0;
      // Rota, queda tendida hacia adentro (del lado contrario al que le pegaron).
      emitir(hecho ? I.puerta : I.puertaF, X + tiembla, Y, Z, 0, 1, undefined, undefined, -lado * (rota ? 1.55 : golpe));
      if (hecho && b && !rota && !(pv && pv.cae > 0)) emitir(I.tranca, X + tiembla, Y, Z, 0);
      break;
    }
    case T_VIGIA:
      emitir(hecho ? I.mojon : I.mojonF, X, Y, Z, g);
      if (hecho && b) emitir(I.tea, X + 0.1, Y + 0.72, Z, 0, [1, 0.85 + 0.15 * Math.sin(t * 9 + x), 1]);
      if (hecho && c) emitir(I.banderin, X - 0.15, Y + 0.64, Z, Math.sin(t * 2) * 0.3);
      break;
    case T_ZANJA:
      emitir(hecho ? I.zanja : I.zanjaF, X, Y, Z, g);
      {
        // Peleas, parte 4: al saltar, las estacas suben mientras cede la tapa.
        const ab = asaltoF?.zanjas.get(x + 4096 * y);
        if (hecho && (b || ab !== undefined)) emitir(I.estacas, X, Y, Z, g, ab !== undefined ? [1, Math.max(0.05, ab), 1] : 1);
      }
      break;
    case T_HUMO:
      emitir(hecho ? I.ramas : I.ramasF, X, Y, Z, g);
      break;
    case T_TECHO:
      emitir(hecho ? I.puntales : I.puntalesF, X, Y, Z, g);
      break;
    case T_PATIO:
      emitir(hecho ? I.poste : I.posteF, X, Y, Z, g);
      break;
    case T_ESTANDARTE:
      emitir(hecho ? I.asta : I.astaF, X, Y, Z, 0);
      if (hecho) emitir(I.tela, X, Y + 1.25, Z, 0.4 * Math.sin(t * 1.7 + x), [1, 1, 1], 0xc8a040);
      break;
    case T_PIEDRA: {
      emitir(hecho ? I.estela : I.estelaF, X, Y, Z, 0);
      if (hecho) for (let j = 0; j < Math.min(10, b); j++) emitir(I.muesca, X, Y + 0.12 + j * 0.06, Z + 0.085, 0);
      break;
    }
    case T_TIENDA:
      emitir(I.tienda, X, Y, Z, g, b ? 1.3 : 1, CLAN[a & 7]);
      if (b) emitir(I.banderin, X, Y + 1.1, Z, Math.sin(t * 2) * 0.4);
      break;
    case T_FOGATA:
      emitir(I.fogata, X, Y, Z, 0);
      emitir(I.llama, X, Y + 0.04, Z, t, [1, 0.8 + 0.25 * Math.sin(t * 8), 1]);
      break;
    case T_ENEMIGO: {
      const bestiaE = (c & 1) !== 0, n = c >> 5;
      if (pelea?.sinFigura.has(n)) break; // Peleas, parte 1: pelea con el cuerpo del enano (colono.ts)
      // Peleas, parte 2: la Grande pelea con su cuerpo (criaturas.ts); fuera del choque, la acampada también.
      if (bestiaE && (conCuerpo(f, pelea, -1 - n) || (!pelea?.grande && grandeEnMapa(f)))) break;
      // Peleas, parte 4: dónde se ve (sigue su casilla sin saltos), su rumbo y si soltó la lanza al huir.
      const ev = asaltoF?.ellos.get(n);
      const ex = ev ? ev.X : X + enemigoDx(x, y, c), ez = ev ? ev.Z : Z + enemigoDz(x, y, c);
      const giro = ev ? ev.yaw : ruidoCasilla(n, 7, 35) * 2 * PI;
      const ac = pelea?.actores.get(-1 - n) ?? asaltoF?.actores.get(-1 - n);
      const kt = bestiaE || ev?.sinArma ? null : (kitsF.get(-1 - n) ?? null);
      if (ac) figuraEnPelea(emitir, ac, ex, Y, ez, bestiaE, a, b !== 0, ev?.sinArma, kt);
      else if (bestiaE) emitir(I.bestia, ex, Y, ez, ev ? giro - PI / 2 : giro);
      else {
        const anda = ev && ev.mov > 0.01;
        const ey = Y + Math.abs(Math.sin(t * (anda ? 9 : 3) + n)) * (anda ? 0.05 : 0.03);
        emitir(ev?.sinArma || kt ? I.enemigoSin : I.enemigo, ex, ey, ez, giro, 1, CLAN[a & 7]);
        if (kt) figuraKit(emitir, kt, ex, ey, ez, giro, 0);
        if (b && !(kt && kt.casco)) emitir(I.cresta, ex, Y, ez, giro);
      }
      break;
    }
    case T_GUARDIA:
    case T_CAIDO: {
      const j = a < porAgente.length ? porAgente[a] : -1;
      if (j < 0) break;
      const co = f.colonos[j];
      const CX = co.x + 0.5, CZ = co.y + 0.5, CY = -co.z;
      const sx = Math.sin(co.yaw), cz = Math.cos(co.yaw);
      if (tipo === T_GUARDIA) {
        emitir(I.escudo, CX - cz * 0.24 + sx * 0.05, CY + 0.42, CZ + sx * 0.24 + cz * 0.05, co.yaw + PI / 2, 1, ESCUDO[Math.min(2, b)]);
        if (c) emitir(I.casco, CX, CY + 0.92, CZ, co.yaw);
      } else {
        emitir(I.manta, CX, CY, CZ, co.yaw);
        emitir(I.marca, CX, CY + 1.25 + 0.05 * Math.sin(t * 4), CZ, t, 0.8 + 0.25 * Math.abs(Math.sin(t * 3)));
      }
      break;
    }
    case T_CAUTIVO:
      emitir(I.cautivo, X, Y, Z, g + a, 1, mezcla(CLAN[b & 7], 0xd8c8a8, 0.4));
      break;
  }
}

/** ¿Es la Grande que criaturas.ts dibuja con su cuerpo en este choque? */
const conCuerpo = (f: FotoModelos, pf: PeleaFrame | null | undefined, clave: number) => !!pf?.grande && pf.grande.clave === clave && grandeConCuerpo(f, pf.grande.id);

export const defensa: Modelo3D = {
  clave: "defensa",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    const d = (f.snap as { defensa?: Int16Array }).defensa;
    // Peleas, parte 1: los que caen en este lance sin cuerpo de enano (la figura de hoy cae donde estaba; también en el
    // último lance, cuando la hueste ya se fue de la capa).
    const pf = peleaDe(f);
    kitsF = kitsDe(f.snap.batalla);
    // Peleas, parte 4: el asalto (la puerta, las trampas, los que huyen; y la demo, con su capa).
    const af = asaltoDe(f);
    for (const fg of pf.figuras) {
      const ac = pf.actores.get(fg.clave);
      if (ac && !(fg.bestia && conCuerpo(f, pf, fg.clave))) figuraEnPelea(emitir, ac, fg.X, fg.Y, fg.Z, fg.bestia, fg.clan, false);
    }
    const t0 = f.ahora / 1000;
    for (const fg of af.figuras) {
      const ac = af.actores.get(fg.clave);
      if (ac && -fg.Y >= f.corte && -fg.Y <= f.hasta) figuraEnPelea(emitir, ac, fg.X, fg.Y, fg.Z, false, fg.clan, false);
    }
    const Pu = af.puntales;
    for (let k = 0; k + 4 < Pu.length; k += 5) emitir(I.puntales, Pu[k], Pu[k + 1], Pu[k + 2], Pu[k + 3], 1, undefined, undefined, Pu[k + 4]);
    asaltoF = af;
    if (af.capaDemo) {
      pelea = null;
      for (let k = 0; k + DEFENSA_STRIDE - 1 < af.capaDemo.length; k += DEFENSA_STRIDE) emitirDefensa(f, emitir, af.capaDemo, k, -f.snap.z, t0);
    }
    // La boca que ya no está en la capa (el núcleo resuelve el lance al empezar: la barricada rota ya se quitó).
    const pv = af.puerta;
    if (pv && !(d && tienePuerta(d, pv.x, pv.y)) && !(af.capaDemo && tienePuerta(af.capaDemo, pv.x, pv.y)) && pv.z >= f.corte && pv.z <= f.hasta)
      emitirDefensa(f, emitir, [T_PUERTA, pv.x, pv.y, pv.barricada ? 3 : 2, 1, Math.round(pv.hp)], 0, -pv.z, t0);
    if (!d || !d.length) { asaltoF = null; return; }
    // Índice de los colonos por agente (solo si hay registros por agente).
    let porColono = false;
    for (let k = 0; k + DEFENSA_STRIDE - 1 < d.length; k += DEFENSA_STRIDE) if (d[k] === T_GUARDIA || d[k] === T_CAIDO) porColono = true;
    if (porColono) {
      let max = 0;
      for (const c of f.colonos) if (c.id > max) max = c.id;
      if (porAgente.length <= max) porAgente = new Int32Array(max * 2 + 1);
      porAgente.fill(-1);
      f.colonos.forEach((c, j) => (porAgente[c.id] = j));
    }
    const Y = -f.snap.z, t = f.ahora / 1000;
    pelea = pf;
    for (let k = 0; k + DEFENSA_STRIDE - 1 < d.length; k += DEFENSA_STRIDE) emitirDefensa(f, emitir, d, k, Y, t);
    pelea = null;
    asaltoF = null;
  },
};

export const DEFENSA_TIPOS = { T_PUERTA, T_VIGIA, T_ZANJA, T_HUMO, T_TECHO, T_PATIO, T_ESTANDARTE, T_PIEDRA, T_TIENDA, T_FOGATA, T_ENEMIGO, T_GUARDIA, T_CAIDO, T_SECUELA, T_CAUTIVO };

// --------------------------------------------------------------------------------------------- peleas, parte 1

let pelea: PeleaFrame | null = null;
/** La guerra, parte 8 (vista): los kits de la batalla de la foto (por −1 − la ranura de cada uno de ellos). */
let kitsF: ReadonlyMap<number, Kit> = new Map();
/** Peleas, parte 4: el cuadro del asalto mientras se emite la capa. */
let asaltoF: AsaltoFrame | null = null;
const tienePuerta = (d: ArrayLike<number>, x: number, y: number): boolean => {
  for (let k = 0; k + DEFENSA_STRIDE - 1 < d.length; k += DEFENSA_STRIDE) if (d[k] === T_PUERTA && d[k + 1] === x && d[k + 2] === y) return true;
  return false;
};
/**
 * La figura de una pieza en la pelea: se mueve entera (se adelanta al pegar, se echa atrás al recibir y cae tendida);
 * la bestia salta encima y, al caer, se aplasta. La figura mira hacia +Z; la bestia, hacia +X.
 */
function figuraEnPelea(emitir: Emitir, ac: { pose: { inc: number; cae: number; dz: number; dx: number; sal: number; dy: number; tw: number }; yaw: number; ox: number; oz: number }, X: number, Y: number, Z: number, bestiaE: boolean, clan: number, jefe: boolean, sinArma = false, kt: Kit | null = null): void {
  const q = ac.pose, yaw = ac.yaw + q.tw * 0.4;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const px = X + ac.ox + (q.dx * cy + q.dz * sy), pz = Z + ac.oz + (-q.dx * sy + q.dz * cy), py = Y + q.sal + Math.min(0, q.dy);
  if (bestiaE) {
    const aplasta = q.cae !== 0 ? Math.min(1, -q.cae / 1.5) : 0;
    emitir(I.bestia, px, py, pz, yaw - PI / 2, [1 + 0.2 * aplasta, 1 - 0.6 * aplasta, 1 + 0.15 * aplasta]);
    return;
  }
  const inc = q.cae !== 0 ? q.cae : q.inc * 0.6;
  emitir(sinArma || kt ? I.enemigoSin : I.enemigo, px, py, pz, yaw, 1, CLAN[clan & 7], undefined, inc);
  if (kt && !sinArma) figuraKit(emitir, kt, px, py, pz, yaw, inc);
  if (jefe && !(kt && kt.casco)) emitir(I.cresta, px, py, pz, yaw, 1, undefined, undefined, inc);
}

/** La guerra, parte 8 (vista): el kit de la era sobre la figura (arma, escudo, casco y peto). */
function figuraKit(emitir: Emitir, k: Kit, x: number, y: number, z: number, giro: number, inc: number): void {
  const arma = ARMA_FIG[k.arma + 1];
  if (arma >= 0) emitir(arma, x, y, z, giro, 1, undefined, undefined, inc);
  if (k.escudo) emitir(k.escudo === KEscudo.Largo ? I.escudoFL : I.escudoF, x, y, z, giro, 1, k.escudoCol < 0 ? ROJO_ELLOS : k.escudoCol, undefined, inc);
  if (k.casco) emitir(I.cascoF, x, y, z, giro, 1, k.cascoCol, undefined, inc);
  if (k.peto) emitir(I.petoF, x, y, z, giro, 1, k.peto, undefined, inc);
}
/** La pieza de la figura por arma de la era (índice = `KArma` + 1; −1 nada: la honda o la de verdad). */
const ARMA_FIG = [I.fLanza, I.fHacha, I.fLanza, I.fHacha, I.fEspada, -1, I.fPica, I.fBallesta, I.fFuego, I.fFuego, I.fHacha];
