/**
 * Vista 3D, modelos: los dioses y lo arcano ("Magia y dioses", tramo MD5; ficha "Ficha de vista MD5" de docs/diseno.md
 * y tabla "Vista 3D (cimientos 5 y 19)" de "Magia y dioses"). Lee `Snapshot.tres.dioses` (`DiosesFoto`, MD1) y
 * `Snapshot.tres.magia` (`MagiaFoto`, MD2), de los niveles pedidos:
 *  - EL ALTAR: dormido (la piedra alta con su surco oscuro, junto a las seis piedras paradas de `senales`), despierto
 *    (la franja de la tinta del dios que late y el aro del suelo), enfriado (la franja gris) y profanado (las piedras
 *    caídas, la del medio partida, el suelo quemado). Con templo y dios despierto, EL SANTUARIO (escalones, columnas,
 *    el muro de los nichos).
 *  - LA COLUMNA DE LUZ (cono aditivo de su tinta, tope 12), LAS PARTÍCULAS DE SU ESFERA (diez estilos, solo en alto;
 *    en bajo un destello) y LA SEÑAL (la nube quieta sobre el altar de la superficie; bajo tierra, el aro que late).
 *  - EL AVATAR: la forma del mito de su esfera, armada por partes, grande y de su tinta; brilla y no echa sombra.
 *  - LAS MARCAS de MD2: la placa de runa en la pared vecina (o en el suelo), con su clase, sus cuatro tramos de desgaste
 *    (brillo y mellas), muerta (el surco oscuro) o latiendo al revés (la runa dada vuelta, violeta y roja).
 *  - LOS LUGARES DE PODER (veta que canta, agua honda, piedra del rayo, grieta que respira; vivo, cansado, apagado), LA
 *    VELA DE LA VIGILIA junto a quien vela y EL DESBORDE (astillas y fogonazo del color de su escuela, por un día).
 *  - Las poses de quien ruega, vela o graba, la hondura, y los huecos de MD3 y MD4 (maldito, brebaje) van en colono.ts:
 *    este archivo le pasa los bits con `fuenteArcano`.
 * Huecos opcionales para MD3 (reliquias y maldiciones) y MD4 (brebaje), que se dibujan solo si la foto los trae, sin
 * inventar sus datos (ver `DiosesFotoMas` y `MagiaFotoMas`). Sin dioses ni magia no hay capa ni instancias: cero llamadas.
 */
import type { ColonoVista, Detalle, Emitir, FotoModelos, Mapa3, Modelo3D, ParteModelo } from "./api";
import type { DiosesFoto } from "../../core/dioses/api";
import type { MagiaFoto } from "../../core/magia";
import { Capas, juego, pared, ruidoCasilla } from "./comun";
import { mezcla, tono, type Forja } from "./geo";
import { tintaHex } from "../../content/tintas";
import { TICKS_PER_DAY } from "../../core/calendar";
import {
  fuenteArcano, ARC_RUEGA, ARC_VELA, ARC_GRABA, ARC_HONDO, ARC_MUY_HONDO, ARC_DESVELADO, ARC_SECO, ARC_OJOS, ARC_CUENCO,
} from "./colono";

/**
 * Huecos para MD3 (todos opcionales; los llena MD3 en su foto, de a tres):
 *  - `reliquias`: casilla del altar, clase de la reliquia (0..7, solo para el color), estado (0 consagrada, 1 robada:
 *    el nicho vacío con su marca).
 *  - `malditos`: agente, clase (1 desvelado: siempre de pie; 2 seco: manos grises; 3 otra: solo el velo gris), 0.
 */
export type DiosesFotoMas = DiosesFoto & { reliquias?: Int32Array; malditos?: Int32Array };
/**
 * Hueco para MD4 (opcional): `brebajes`, de a dos: agente, bits (1 bebió: ojos claros; 2 lleva el cuenco del brebaje).
 * Y el desborde (MD2, `desbordes`, de a tres: casilla, escuela 0..4 de ESCUELAS, ticks que le quedan a la señal).
 */
export type MagiaFotoMas = MagiaFoto & { brebajes?: Int32Array; desbordes?: Int32Array };

const PI = Math.PI;
const PIEDRA = 0x9a948a, PIEDRA_OSC = 0x5a554e, SURCO = 0x2a2622, QUEMADO = 0x1c1712, CERA = 0xefe4c8;
/** Color de cada clase de marca (MARCAS de magia/api.ts: firmeza, frescor, guarda, calma, hallazgo). */
export const MARCA_COL = [0xf0b84a, 0x9fe0ff, 0xff7a5a, 0xc8b0ff, 0xd8f070];
/** Color de cada escuela (ruego, marca, vigilia, mezcla, callada) para el desborde. */
export const ESCUELA_COL = [0xffd36b, 0xf0b84a, 0x9fb8de, 0x8fdc78, 0xb8a8e0];
/** Luz de cada lugar de poder (LUGARES_PODER: veta_canta, agua_honda, piedra_rayo, grieta_respira). */
export const LUGAR_COL = [0x9fe8ff, 0x6fb8ff, 0xfff0a0, 0xd0f0e0];
/** Altura del avatar en casillas (la forma mide ~1 de largo). */
export const AVATAR_ESCALA = 3.5;
/** Las formas del avatar por esfera (ESFERAS de content/types.ts), para la galería y la tabla. */
export const FORMAS_AVATAR = ["topo", "zorro de humo", "murciélago blanco", "gusano", "pez", "hongo que habla", "gato sin ojos", "ave", "tortuga", "polilla"];

// ---------------------------------------------------------------------------------------------- las formas del avatar

/** Las formas, a escala 1 (largo ~1, frente +Z, base en y = 0), en blanco: el color de la instancia es la tinta. */
const FORMA: ((k: Forja) => void)[] = [
  // 0 piedra · topo ciego grande como una colina.
  (k) => {
    k.bola(0.4, 0xffffff, { y: 0.32, s: [1, 0.72, 1.3], vari: 0.12 });
    k.cono(0.13, 0.3, 0xe8e0d8, { y: 0.3, z: 0.5, rx: PI / 2, vari: 0.1 });
    k.bola(0.05, 0xffd0d0, { y: 0.3, z: 0.8, det: 0 });
    for (const x of [-0.3, 0.3]) {
      k.caja(0.22, 0.06, 0.18, 0xd0c8c0, { x, y: 0.02, z: 0.32, ry: x * 0.8 });
      for (let j = -1; j <= 1; j++) k.cono(0.025, 0.1, 0xf0f0f0, { x: x + j * 0.06, y: 0.04, z: 0.43, rx: PI / 2, ao: false, soloAlto: true });
    }
    k.cono(0.05, 0.2, 0xe0d8d0, { y: 0.25, z: -0.5, rx: -PI / 2 - 0.3, soloAlto: true });
  },
  // 1 fuego · zorro de humo.
  (k) => {
    k.bola(0.28, 0xffffff, { y: 0.4, s: [0.75, 0.7, 1.35], vari: 0.14 });
    k.bola(0.17, 0xffffff, { y: 0.62, z: 0.38, vari: 0.1 });
    k.cono(0.07, 0.22, 0xf0f0f0, { y: 0.58, z: 0.56, rx: PI / 2 });
    for (const x of [-0.08, 0.08]) k.cono(0.06, 0.16, 0xffffff, { x, y: 0.74, z: 0.36, rz: -x * 2 });
    for (const [x, z] of [[-0.12, 0.22], [0.12, 0.22], [-0.12, -0.22], [0.12, -0.22]]) k.cil(0.035, 0.03, 0.26, 0xd8d0c8, { x, z, lados: 5 });
    // La cola de humo: bolas que suben y se abren.
    for (let j = 0; j < (k.alto ? 5 : 3); j++) k.bola(0.12 + j * 0.03, 0xe8e8e8, { y: 0.45 + j * 0.12, z: -0.38 - j * 0.08, vari: 0.15, det: 0 });
  },
  // 2 muerte · murciélago blanco.
  (k) => {
    k.bola(0.18, 0xffffff, { y: 0.55, s: [0.9, 1.2, 0.8] });
    k.bola(0.12, 0xffffff, { y: 0.82, z: 0.05 });
    for (const x of [-0.06, 0.06]) k.cono(0.04, 0.14, 0xffffff, { x, y: 0.9, z: 0.04 });
    for (const s of [-1, 1]) {
      k.caja(0.55, 0.02, 0.34, 0xe8e4e0, { x: s * 0.36, y: 0.62, rz: s * 0.35, vari: 0.12 });
      k.caja(0.4, 0.02, 0.24, 0xd8d4d0, { x: s * 0.7, y: 0.82, z: -0.04, rz: s * 0.7, vari: 0.12, soloAlto: true });
    }
    for (const x of [-0.06, 0.06]) k.cil(0.015, 0.015, 0.32, 0xd0d0d0, { x, y: 0.12, lados: 4 });
  },
  // 3 profundidad · gusano pálido que nada en la piedra.
  (k) => {
    const n = k.alto ? 7 : 4;
    for (let j = 0; j < n; j++) {
      const f = j / (n - 1);
      k.bola(0.2 - f * 0.08, 0xffffff, { y: 0.2 + Math.sin(f * PI * 1.5) * 0.12, z: 0.45 - f * 0.95, vari: 0.1 });
    }
    k.aro(0.12, 0.03, 0xffd8d0, { y: 0.22, z: 0.62, rx: PI / 2 });
  },
  // 4 agua · pez blanco que nada en la roca.
  (k) => {
    k.bola(0.34, 0xffffff, { y: 0.45, s: [0.45, 0.62, 1.35], vari: 0.1 });
    k.caja(0.02, 0.36, 0.22, 0xe8f0f8, { y: 0.28, z: -0.52, rx: 0, vari: 0.08 });
    k.cono(0.12, 0.22, 0xf0f0f0, { y: 0.62, z: -0.05, s: [0.2, 1, 1], vari: 0.08 });
    for (const s of [-1, 1]) k.caja(0.16, 0.02, 0.1, 0xe0e8f0, { x: s * 0.17, y: 0.36, z: 0.12, rz: s * 0.5, soloAlto: true });
  },
  // 5 hongos · hongo que habla de noche.
  (k) => {
    k.cil(0.15, 0.2, 0.55, 0xf4f0e6, { lados: k.alto ? 9 : 6 });
    k.bola(0.46, 0xffffff, { y: 0.66, s: [1, 0.42, 1], vari: 0.12 });
    k.cil(0.4, 0.4, 0.02, 0xd8d0c0, { y: 0.6, ao: false, lados: k.alto ? 12 : 7 });
    for (const [x, z, r] of [[0.42, 0.2, 0.12], [-0.38, -0.25, 0.09]]) {
      k.cil(0.03, 0.04, r * 1.6, 0xf0ece0, { x, z, lados: 5 });
      k.bola(r, 0xffffff, { x, y: r * 1.6, z, s: [1, 0.5, 1], det: 0 });
    }
    k.caja(0.12, 0.03, 0.02, 0x3a3028, { y: 0.24, z: 0.17, ao: false, vari: 0 }); // la boca
  },
  // 6 oscuridad · gato sin ojos.
  (k) => {
    k.bola(0.28, 0xffffff, { y: 0.38, s: [0.65, 0.65, 1.3], vari: 0.12 });
    k.bola(0.17, 0xffffff, { y: 0.62, z: 0.36 });
    for (const x of [-0.08, 0.08]) k.cono(0.06, 0.14, 0xffffff, { x, y: 0.74, z: 0.36, lados: 3 });
    for (const [x, z] of [[-0.1, 0.22], [0.1, 0.22], [-0.1, -0.22], [0.1, -0.22]]) k.cil(0.035, 0.03, 0.26, 0xe0e0e0, { x, z, lados: 5 });
    k.cil(0.03, 0.035, 0.4, 0xffffff, { y: 0.45, z: -0.4, rx: -0.5, lados: 5 });
    k.cil(0.025, 0.03, 0.25, 0xffffff, { y: 0.8, z: -0.55, rx: 0.4, lados: 5, soloAlto: true });
  },
  // 7 cielo · ave tan grande que tapa el sol.
  (k) => {
    k.bola(0.24, 0xffffff, { y: 0.55, s: [0.7, 0.7, 1.3] });
    k.bola(0.13, 0xffffff, { y: 0.78, z: 0.3 });
    k.cono(0.05, 0.16, 0xffe0a0, { y: 0.76, z: 0.42, rx: PI / 2 });
    for (const s of [-1, 1]) {
      k.caja(0.6, 0.025, 0.3, 0xf0f0f0, { x: s * 0.42, y: 0.66, rz: -s * 0.3, vari: 0.12 });
      k.caja(0.35, 0.02, 0.22, 0xe0e0e0, { x: s * 0.82, y: 0.85, z: -0.04, rz: -s * 0.6, vari: 0.12, soloAlto: true });
    }
    k.caja(0.3, 0.02, 0.26, 0xe8e8e8, { y: 0.52, z: -0.42, rx: 0.2 });
    for (const x of [-0.06, 0.06]) k.cil(0.015, 0.015, 0.34, 0xe0c080, { x, lados: 4 });
  },
  // 8 montaña · tortuga del tamaño del mundo.
  (k) => {
    k.bola(0.45, 0xffffff, { y: 0.18, s: [1, 0.6, 1.2], vari: 0.12 });
    k.cil(0.46, 0.5, 0.08, 0xd8d0c0, { y: 0.12, s: [1, 1, 1.2], lados: k.alto ? 10 : 6 });
    k.bola(0.14, 0xffffff, { y: 0.26, z: 0.62 });
    for (const [x, z] of [[-0.36, 0.36], [0.36, 0.36], [-0.36, -0.36], [0.36, -0.36]]) k.cil(0.08, 0.09, 0.16, 0xe0d8d0, { x, z, lados: 5 });
    for (let j = 0; j < (k.alto ? 6 : 0); j++) k.caja(0.18, 0.03, 0.18, 0xc8c0b0, { x: Math.cos(j) * 0.22, y: 0.42, z: Math.sin(j) * 0.26, ao: false });
  },
  // 9 sueño · polilla del tamaño de una mano (aquí, de una casa).
  (k) => {
    k.cil(0.06, 0.08, 0.5, 0xffffff, { y: 0.45, z: -0.1, rx: PI / 2 - 0.2, lados: k.alto ? 7 : 5 });
    k.bola(0.09, 0xffffff, { y: 0.52, z: 0.2 });
    for (const s of [-1, 1]) {
      k.caja(0.5, 0.02, 0.36, 0xf4f0ff, { x: s * 0.3, y: 0.6, z: 0.05, rz: -s * 0.25, ry: s * 0.15, vari: 0.14 });
      k.caja(0.34, 0.02, 0.26, 0xe0d8f0, { x: s * 0.22, y: 0.5, z: -0.28, rz: -s * 0.15, ry: -s * 0.3, vari: 0.14 });
      k.caja(0.012, 0.012, 0.22, 0xe0e0e0, { x: s * 0.04, y: 0.62, z: 0.34, rx: -0.6, rz: s * 0.3, ao: false, soloAlto: true });
    }
  },
];
/** Dónde van los ojos de cada forma (x de cada ojo, y, z); null = sin ojos (el gato sin ojos, el topo ciego). */
const OJOS: readonly (readonly [number, number, number] | null)[] = [
  null, [0.07, 0.66, 0.52], [0.05, 0.85, 0.15], [0.07, 0.3, 0.6], [0.11, 0.5, 0.35], [0.06, 0.38, 0.17], null, [0.06, 0.82, 0.4], [0.06, 0.3, 0.74], [0.04, 0.56, 0.28],
];

// ---------------------------------------------------------------------------------------------- las partes

/** Los trazos de la runa (en el plano XY, mirando a +Z). Dada vuelta se emite girada media vuelta sobre su frente. */
const trazos = () => (k: Forja) => {
  const s = 1;
  k.caja(0.05, 0.36, 0.03, 0xffffff, { y: -0.18, ao: false, vari: 0 });
  k.caja(0.04, 0.18, 0.03, 0xffffff, { x: 0.07, y: s * 0.04 - 0.09, rz: s * 0.7, ao: false, vari: 0 });
  k.caja(0.04, 0.18, 0.03, 0xffffff, { x: -0.07, y: s * 0.04 - 0.09, rz: -s * 0.7, ao: false, vari: 0 });
  k.caja(0.04, 0.12, 0.03, 0xffffff, { x: 0.1, y: s * -0.12 - 0.06, rz: -s * 0.5, ao: false, vari: 0, soloAlto: true });
  k.aro(0.2, 0.012, 0xffffff, { rx: PI / 2, ao: false, vari: 0, soloAlto: true });
};

const J = juego(51, 64, {
  // --- el altar
  monolito: [(k) => {
    k.caja(0.2, 0.62, 0.16, PIEDRA, { vari: 0.06 });
    k.cono(0.13, 0.12, PIEDRA, { y: 0.62, lados: 4, ry: PI / 4, s: [1, 1, 0.75] });
    k.caja(0.205, 0.05, 0.165, SURCO, { y: 0.4, ao: false, vari: 0 }); // el surco (se ve oscuro si duerme)
    k.caja(0.28, 0.06, 0.24, PIEDRA_OSC, { soloAlto: true }); // el pie
  }],
  franja: [(k) => k.caja(0.215, 0.06, 0.175, 0xffffff, { y: 0.395, ao: false, vari: 0 }), { mat: "brillo", colorPorInstancia: true, sombra: false }],
  aroAltar: [(k) => k.aro(0.5, 0.022, 0xffffff, { y: 0.02, ao: false, vari: 0 }), { mat: "brilloSuave", colorPorInstancia: true, sombra: false }],
  caida: [(k) => k.caja(0.13, 0.1, 0.42, 0xffffff, { vari: 0.1 }), { colorPorInstancia: true }],
  quemado: [(k) => k.cil(0.5, 0.5, 0.008, QUEMADO, { ao: false, vari: 0.05, lados: k.alto ? 12 : 7 }), { mat: "tenue", sombra: false }],
  // --- el santuario (templo con dios despierto)
  santuario: [(k) => {
    k.caja(1.3, 0.07, 1.1, PIEDRA_OSC, { vari: 0.05 });
    k.caja(1.1, 0.07, 0.9, PIEDRA, { y: 0.07, vari: 0.05 });
    for (const [x, z] of [[-0.5, -0.4], [0.5, -0.4], [-0.5, 0.4], [0.5, 0.4]]) {
      k.cil(0.06, 0.07, 0.7, PIEDRA, { x, y: 0.14, z, lados: k.alto ? 8 : 5 });
      k.caja(0.16, 0.05, 0.16, PIEDRA_OSC, { x, y: 0.84, z, soloAlto: true });
    }
    k.caja(1.1, 0.85, 0.1, PIEDRA_OSC, { y: 0.14, z: -0.5 });
    for (const x of [-0.3, 0.3]) k.caja(0.2, 0.24, 0.04, SURCO, { x, y: 0.5, z: -0.44, ao: false, vari: 0 }); // los nichos
  }],
  reliquia: [(k) => {
    k.punta(0.06, 0xffffff, { y: 0.07, ao: false });
    k.caja(0.1, 0.02, 0.06, 0xd8c8a0, { ao: false, vari: 0 });
  }, { mat: "brillo", colorPorInstancia: true, sombra: false }],
  // --- la luz y la señal
  columna: [(k) => k.cil(0.1, 0.42, 3.4, 0xffffff, { ao: false, vari: 0, lados: k.alto ? 12 : 7 }), { mat: "brilloSuave", colorPorInstancia: true, sombra: false, max: 12 }],
  destello: [(k) => k.punta(0.14, 0xffffff, { ao: false, vari: 0 }), { mat: "brillo", colorPorInstancia: true, sombra: false, max: 12 }],
  nube: [(k) => {
    k.bola(0.9, 0xffffff, { s: [1.6, 0.35, 1], ao: false, vari: 0.04 });
    k.bola(0.6, 0xffffff, { x: 0.8, y: 0.1, s: [1.4, 0.4, 1], ao: false, vari: 0.04, soloAlto: true });
  }, { mat: "velo", colorPorInstancia: true, sombra: false, max: 12 }],
  // --- partículas de la esfera (solo alto)
  mota: [(k) => k.punta(0.035, 0xffffff, { ao: false, vari: 0 }), { mat: "brillo", colorPorInstancia: true, sombra: false, max: 256 }],
  gota: [(k) => k.bola(0.03, 0xffffff, { s: [0.8, 1.4, 0.8], det: 0, ao: false, vari: 0 }), { mat: "brillo", colorPorInstancia: true, sombra: false, max: 128 }],
  polilla: [(k) => {
    k.caja(0.07, 0.006, 0.05, 0xffffff, { x: -0.035, rz: 0.4, ao: false, vari: 0 });
    k.caja(0.07, 0.006, 0.05, 0xffffff, { x: 0.035, rz: -0.4, ao: false, vari: 0 });
  }, { mat: "brillo", colorPorInstancia: true, sombra: false, max: 128 }],
  sombraFx: [(k) => k.bola(0.14, 0xffffff, { s: [1, 1.6, 1], det: 0, ao: false, vari: 0 }), { mat: "velo", colorPorInstancia: true, sombra: false, max: 128 }],
  onda: [(k) => k.aro(0.6, 0.016, 0xffffff, { y: 0.02, ao: false, vari: 0 }), { mat: "brilloSuave", colorPorInstancia: true, sombra: false, max: 64 }],
  // --- el avatar (una parte por forma; los ojos aparte)
  ...Object.fromEntries(FORMA.map((f, n) => [`avatar${n}`, [f, { mat: "brillo", colorPorInstancia: true, sombra: false, max: 4 }]])) as Record<`avatar${number}`, readonly [(k: Forja) => void, { mat: "brillo"; colorPorInstancia: true; sombra: false; max: number }]>,
  ojos: [(k) => {
    k.punta(0.03, 0xffffff, { x: -1, ao: false, vari: 0 });
    k.punta(0.03, 0xffffff, { x: 1, ao: false, vari: 0 });
  }, { mat: "brillo", colorPorInstancia: true, sombra: false, max: 16 }],
  // --- las marcas
  placa: [(k) => k.caja(0.46, 0.46, 0.025, 0x6a645c, { y: -0.23, vari: 0.08, ao: false }), { sombra: false, max: 64 }],
  trazos: [trazos(), { mat: "brillo", colorPorInstancia: true, sombra: false, max: 64 }],
  mella: [(k) => {
    k.caja(0.08, 0.03, 0.035, SURCO, { x: 0.12, y: 0.1, rz: 0.6, ao: false, vari: 0 });
    k.caja(0.06, 0.025, 0.035, SURCO, { x: -0.1, y: -0.14, rz: -0.4, ao: false, vari: 0 });
    k.caja(0.05, 0.02, 0.035, SURCO, { x: 0.02, y: 0.17, rz: 0.1, ao: false, vari: 0, soloAlto: true });
  }, { sombra: false, max: 64 }],
  // --- los lugares de poder (el cuerpo, opaco; su luz, aparte)
  veta: [(k) => {
    k.bola(0.3, 0x6a6058, { y: 0.15, s: [1.3, 0.8, 1], det: 0, vari: 0.12 });
    k.bola(0.16, 0x5a524a, { x: 0.3, y: 0.08, det: 0, vari: 0.12, soloAlto: true });
  }],
  vetaLuz: [(k) => {
    for (const [x, y, z, r] of [[0, 0.38, 0.05, 0.08], [0.14, 0.3, 0.12, 0.06], [-0.16, 0.28, 0.1, 0.07], [0.3, 0.18, 0, 0.05]]) k.punta(r, 0xffffff, { x, y, z, s: [0.6, 1.6, 0.6], ao: false, vari: 0 });
  }, { mat: "brillo", colorPorInstancia: true, sombra: false }],
  pozo: [(k) => {
    const n = k.alto ? 7 : 4;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * 2 * PI;
      k.caja(0.16, 0.1, 0.13, 0x6a645c, { x: Math.cos(a) * 0.4, z: Math.sin(a) * 0.4, ry: -a, vari: 0.15 });
    }
    k.cil(0.36, 0.36, 0.012, 0x0e1a26, { ao: false, vari: 0, lados: k.alto ? 10 : 5 });
  }],
  pozoLuz: [(k) => k.aro(0.3, 0.02, 0xffffff, { y: 0.02, ao: false, vari: 0, lados: k.alto ? 6 : 3 }), { mat: "brilloSuave", colorPorInstancia: true, sombra: false }],
  rayo: [(k) => {
    k.caja(0.22, 0.55, 0.32, 0x8a847a, { x: -0.13, rz: 0.08, vari: 0.08 });
    k.caja(0.22, 0.5, 0.32, 0x7a746a, { x: 0.13, rz: -0.1, vari: 0.08 });
  }],
  rayoLuz: [(k) => {
    k.caja(0.02, 0.5, 0.3, 0xffffff, { y: 0.02, ao: false, vari: 0 });
    k.punta(0.05, 0xffffff, { y: 0.62, ao: false, vari: 0, soloAlto: true });
  }, { mat: "brillo", colorPorInstancia: true, sombra: false }],
  grieta: [(k) => {
    const pts = [[-0.42, -0.1], [-0.15, 0.06], [0.05, -0.04], [0.25, 0.1], [0.42, 0.02]];
    for (let j = 0; j + 1 < pts.length; j++) {
      const [x0, z0] = pts[j], [x1, z1] = pts[j + 1];
      k.caja(Math.hypot(x1 - x0, z1 - z0) + 0.02, 0.012, 0.07, 0x16120e, { x: (x0 + x1) / 2, z: (z0 + z1) / 2, ry: -Math.atan2(z1 - z0, x1 - x0), ao: false, vari: 0 });
    }
  }, { sombra: false }],
  vaho: [(k) => k.bola(0.12, 0xffffff, { s: [1.2, 0.8, 1.2], det: 0, ao: false, vari: 0 }), { mat: "velo", colorPorInstancia: true, sombra: false, max: 24 }],
  // --- la vela de la vigilia y el desborde
  vela: [(k) => {
    k.cil(0.07, 0.08, 0.02, 0x8a6a46, { lados: k.alto ? 8 : 5 }); // el platillo
    k.cil(0.028, 0.03, 0.14, CERA, { y: 0.02, lados: k.alto ? 7 : 5 });
  }, { sombra: false, max: 32 }],
  llama: [(k) => k.cono(0.022, 0.07, 0xffd070, { ao: false, vari: 0, lados: 5 }), { mat: "brillo", colorPorInstancia: true, sombra: false, max: 32 }],
  astilla: [(k) => k.punta(0.06, 0xffffff, { s: [0.5, 1.8, 0.5], ao: false, vari: 0 }), { mat: "brillo", colorPorInstancia: true, sombra: false, max: 64 }],
  fogonazo: [(k) => k.bola(0.45, 0xffffff, { ao: false, vari: 0 }), { mat: "brilloSuave", colorPorInstancia: true, sombra: false, max: 8 }],
});
const I = J.I as Record<string, number>;
export const PARTES_DIOSES = J.nombres;
const AVATAR = FORMA.map((_, n) => I[`avatar${n}`]);

/** Las partes para un detalle (la galería y las pruebas las cuentan). */
export function partesDioses(d: Detalle): ParteModelo[] {
  return J.partes(d);
}

// ---------------------------------------------------------------------------------------------- casillas y colores

let W = 1, PLANO = 1;
const xDe = (i: number) => i % W, yDe = (i: number) => Math.floor((i % PLANO) / W), zDe = (i: number) => Math.floor(i / PLANO);
/** Escala un color 0xRRGGBB por f (0..1+). */
const brillo = (c: number, f: number) => tono(c, f);

// ---------------------------------------------------------------------------------------------- el altar y el santuario

/** La escala que vuelve una piedra caída (0,13 × 0,1 × 0,42) la mitad de la del medio (0,2 × 0,3 × 0,16). */
const MITAD = [1.54, 3, 0.38] as const;

/**
 * Emite el altar de la casilla (x, y) a la altura Y en su `estado` (0 dormido, 1 despierto, 2 enfriado, 3 profanado,
 * 4 caído: el de un santuario de antes en su ruina, MD6).
 */
export function emitirAltar(emitir: Emitir, x: number, y: number, Y: number, tinta: number, estado: number, t: number, santuario: boolean): void {
  const X = x + 0.5, Z = y + 0.5;
  const col = tintaHex(tinta);
  if (estado === 4) {
    // Caído con los años: la mitad de las piedras echadas, las otras en pie, y la del medio inclinada con un resto
    // apagado de la tinta de su dios (sin quemado: nadie lo profanó).
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * 2 * PI + 0.3;
      const r = ruidoCasilla(x + j, y, 9);
      emitir(I.caida, X + Math.cos(a) * 0.38, Y, Z + Math.sin(a) * 0.38, -a + (r - 0.5) * 1.2, 1, PIEDRA, undefined, r < 0.5 ? PI / 2 : 0);
    }
    emitir(I.monolito, X, Y, Z, 0.4, 1, undefined, undefined, 0.35);
    emitir(I.franja, X, Y, Z, 0.4, 1, mezcla(col, 0x5a5650, 0.85), undefined, 0.35);
    return;
  }
  if (estado === 3) {
    emitir(I.quemado, X, Y + 0.006, Z, 0);
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * 2 * PI + 0.3;
      emitir(I.caida, X + Math.cos(a) * 0.38, Y, Z + Math.sin(a) * 0.38, -a + (ruidoCasilla(x + j, y, 4) - 0.5) * 1.2, 1, PIEDRA);
    }
    // La piedra del medio partida: la mitad de abajo en pie y la de arriba echada (la misma parte, escalada).
    emitir(I.caida, X, Y, Z, 0.2, MITAD, PIEDRA_OSC);
    emitir(I.caida, X + 0.2, Y + 0.08, Z + 0.12, 1.1, MITAD, PIEDRA_OSC, undefined, PI / 2);
    return;
  }
  if (santuario && estado === 1) emitir(I.santuario, X, Y, Z, 0);
  const Yb = santuario && estado === 1 ? Y + 0.14 : Y;
  emitir(I.monolito, X, Yb, Z, 0);
  if (estado === 0) return; // dormido: el surco oscuro, sin luz
  if (estado === 2) {
    emitir(I.franja, X, Yb, Z, 0, 1, mezcla(col, 0x6a6660, 0.75));
    return;
  }
  const late = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(t * 1.4 + x));
  emitir(I.franja, X, Yb, Z, 0, 1, brillo(col, late));
  emitir(I.aroAltar, X, Yb + 0.005, Z, 0, 0.95 + 0.08 * Math.sin(t * 1.4 + x), brillo(col, 0.5 * late));
}

/** La reliquia en su nicho (hueco de MD3): `robada` deja el nicho vacío con una marca oscura. */
function emitirReliquia(emitir: Emitir, x: number, y: number, Y: number, clase: number, robada: boolean, nicho: number, santuario: boolean): void {
  const X = x + 0.5 + (nicho & 1 ? 0.3 : -0.3) * (santuario ? 1 : 0.6), Z = y + 0.5 + (santuario ? -0.42 : 0.3);
  const Yr = santuario ? Y + 0.52 : Y;
  if (robada) emitir(I.mella, X, Yr + 0.1, Z + 0.03, 0, 0.6);
  else emitir(I.reliquia, X, Yr, Z, 0, 1, tintaHex(clase + 3));
}

// ---------------------------------------------------------------------------------------------- luz, partículas y señal

/** Las partículas de la esfera `e` (ESFERAS: piedra, fuego, muerte, profundidad, agua, hongos, oscuridad, cielo, montaña, sueño). */
function emitirFx(emitir: Emitir, X: number, Y: number, Z: number, e: number, col: number, t: number, sem: number): void {
  const N = 8;
  for (let j = 0; j < N; j++) {
    const r0 = ruidoCasilla(sem, j, 7), ph = r0 * 2 * PI;
    const ciclo = ((t * (0.25 + r0 * 0.2) + r0) % 1 + 1) % 1; // 0..1 de cada partícula
    const a = ph + t * 0.6, rad = 0.25 + 0.3 * r0;
    switch (e) {
      case 0: emitir(I.mota, X + Math.cos(a) * rad, Y + 0.2 + ciclo * 2.2, Z + Math.sin(a) * rad, a, 1, 0xffe08a); break; // polvo dorado que sube
      case 1: emitir(I.mota, X + Math.cos(ph) * rad * 0.6, Y + 0.3 + ciclo * 3, Z + Math.sin(ph) * rad * 0.6, a * 3, 0.8, 0x7fb8ff); break; // chispas azules
      case 2: emitir(I.mota, X + Math.cos(ph) * rad * 1.4, Y + 2.6 - ciclo * 2.5, Z + Math.sin(ph) * rad * 1.4, a, 1.3, 0xd8d4cc); break; // ceniza que cae
      case 3: if (j < 3) emitir(I.onda, X, Y + 0.01, Z, 0, 0.4 + ((ciclo + j / 3) % 1) * 1.6, brillo(col, 1 - ((ciclo + j / 3) % 1))); break; // el eco, en aros
      case 4: emitir(I.gota, X + Math.cos(ph) * rad, Y + ciclo * 2.4, Z + Math.sin(ph) * rad, 0, 1, 0x9fe0ff); break; // gotas que suben
      case 5: emitir(I.mota, X + Math.cos(a * 0.3) * rad * 2, Y + 0.4 + Math.sin(t + ph) * 0.3 + r0, Z + Math.sin(a * 0.3) * rad * 2, a, 0.7, 0xb8f070); break; // esporas
      case 6: emitir(I.sombraFx, X + Math.cos(ph) * rad * 1.5, Y + 2.2 - ciclo * 2, Z + Math.sin(ph) * rad * 1.5, 0, 1 + r0, 0x201828); break; // sombras que bajan
      case 7: if (j === 0) emitir(I.nube, X, Y + 3.6, Z, t * 0.02, 1, mezcla(col, 0xffffff, 0.5)); break; // la nube quieta
      case 8: if (j < 2) emitir(I.onda, X, Y + 0.01, Z, 0, 0.6 + ((ciclo * 0.5 + j / 2) % 1) * 2.2, brillo(mezcla(col, 0xa08060, 0.5), 0.8)); break; // el piso que ondula
      case 9: emitir(I.polilla, X + Math.cos(a * 1.3) * rad * 1.6, Y + 0.6 + Math.sin(t * 2 + ph) * 0.5 + r0, Z + Math.sin(a * 1.3) * rad * 1.6, -a * 1.3, 1, 0xf0e6ff, undefined, 0.3 * Math.sin(t * 30 + ph)); break; // polillas
    }
  }
}

// ---------------------------------------------------------------------------------------------- el avatar

/** Emite el avatar de forma `forma` (esfera) junto al altar de (x, y): anda despacio en círculo. */
export function emitirAvatar(emitir: Emitir, x: number, y: number, Y: number, tinta: number, forma: number, t: number, detalle: Detalle): void {
  const f = ((forma % FORMA.length) + FORMA.length) % FORMA.length;
  const a = t * 0.12;
  const R = 2.4;
  const X = x + 0.5 + Math.cos(a) * R, Z = y + 0.5 + Math.sin(a) * R;
  const giro = Math.atan2(-Math.sin(a), Math.cos(a)) + PI; // de frente hacia donde anda (tangente)
  const vuela = f === 2 || f === 7 || f === 9;
  const dy = vuela ? 0.6 + 0.25 * Math.sin(t * 1.3) : 0.03 * Math.abs(Math.sin(t * 1.8));
  const col = mezcla(tintaHex(tinta), 0xffffff, 0.25);
  const s = AVATAR_ESCALA;
  emitir(AVATAR[f], X, Y + dy, Z, giro, s, col, undefined, 0.04 * Math.sin(t * 0.9));
  const o = OJOS[f];
  if (o) {
    const cg = Math.cos(giro), sg = Math.sin(giro);
    const ox = 0, oy = o[1] * s, oz = o[2] * s;
    const e = o[0] * s;
    // Los ojos: la parte tiene los dos a ±1 en X; la escala en X es la separación.
    emitir(I.ojos, X + ox * cg + oz * sg, Y + dy + oy, Z - ox * sg + oz * cg, giro, [e, detalle === "alto" ? 1.6 : 1.3, 1.6], 0xfffbe8);
  }
}

// ---------------------------------------------------------------------------------------------- marcas

const caras: number[] = [];
/** Emite la marca de la casilla i (clase k, tramo 1..4 o 5 muerta, invertida 0/1) sobre su pared o en el suelo. */
export function emitirMarca(emitir: Emitir, m: Mapa3 | null, x: number, y: number, z: number, k: number, tramo: number, inv: boolean, t: number, alto: boolean): void {
  const X = x + 0.5, Z = y + 0.5, Y = -z;
  // ¿Hay pared vecina? La placa se apoya en ella mirando al cuarto (giro hacia afuera de la pared).
  let giro = 0, enPared = false;
  if (m) {
    caras.length = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
      if (pared(m, x + dx, y + dy, z)) { giro = Math.atan2(-dx, -dy); enPared = true; break; }
  }
  const muerta = tramo >= 5;
  const base = MARCA_COL[k] ?? 0xffffff;
  const f = muerta ? 0 : [1, 1, 0.8, 0.6, 0.4][Math.max(1, Math.min(4, tramo))];
  let col: number;
  if (muerta) col = SURCO;
  else if (inv) col = mezcla(0xb04ad8, 0xff4a3a, 0.5 + 0.5 * Math.sin(t * 6 + x)); // late al revés, rápido
  else col = brillo(base, f * (0.88 + 0.12 * Math.sin(t * 1.1 + x + y)));
  const rev = inv && !muerta; // late al revés: la runa dada vuelta (inclina π + giro π = media vuelta sobre su frente)
  if (enPared) {
    // Sobre la cara de la pared que da al cuarto: a media altura, pegada.
    const cg = Math.cos(giro), sg = Math.sin(giro), lz = -0.47;
    const px = X + lz * sg, pz = Z + lz * cg, py = Y + 0.55;
    emitir(I.placa, px, py, pz, giro, 1);
    emitir(I.trazos, px + 0.016 * sg, py, pz + 0.016 * cg, rev ? giro + PI : giro, 1, col, undefined, rev ? PI : 0);
    if (tramo >= 3 && alto) emitir(I.mella, px + 0.02 * sg, py, pz + 0.02 * cg, giro, 1);
  } else {
    // En el suelo: echada, mirando arriba.
    emitir(I.placa, X, Y + 0.012, Z, 0, 1, undefined, undefined, -PI / 2);
    emitir(I.trazos, X, Y + 0.03, Z, rev ? PI : 0, 1, col, undefined, -PI / 2);
    if (tramo >= 3 && alto) emitir(I.mella, X, Y + 0.034, Z, 0, 1, undefined, undefined, -PI / 2);
  }
}

// ---------------------------------------------------------------------------------------------- lugares, vela y desborde

/** Emite el lugar de poder de clase k (0..3) en su estado (0 vivo, 1 cansado, 2 apagado). */
export function emitirLugar(emitir: Emitir, x: number, y: number, Y: number, k: number, estado: number, t: number, alto: boolean): void {
  const X = x + 0.5, Z = y + 0.5;
  const g = estado === 2 ? 0 : estado === 1 ? 0.45 : 0.85 + 0.15 * Math.sin(t * 1.7 + x);
  const col = estado === 2 ? 0x4a4844 : brillo(LUGAR_COL[k] ?? 0xffffff, g);
  const giro = (ruidoCasilla(x, y, 9) - 0.5) * PI;
  switch (k) {
    case 0: emitir(I.veta, X, Y, Z, giro); emitir(I.vetaLuz, X, Y, Z, giro, 1, col); break;
    case 1: emitir(I.pozo, X, Y + 0.004, Z, giro); emitir(I.pozoLuz, X, Y + 0.01, Z, 0, estado === 0 ? 1 + 0.12 * Math.sin(t * 1.3) : 1, col); break;
    case 2: emitir(I.rayo, X, Y, Z, giro); emitir(I.rayoLuz, X, Y, Z, giro, 1, col); break;
    case 3:
      emitir(I.grieta, X, Y + 0.006, Z, giro);
      if (estado !== 2) for (let j = 0; j < (alto ? 3 : 1); j++) {
        const c = ((t * 0.3 + j / 3) % 1 + 1) % 1; // el vaho sube y se abre
        emitir(I.vaho, X + (j - 1) * 0.25, Y + 0.05 + c * 0.8, Z, 0, 0.6 + c, brillo(col, 1 - c * 0.6));
      }
      break;
  }
}

/** La vela de la vigilia frente a quien vela (en (X, Y, Z) del mundo, mirando `giro`). */
function emitirVela(emitir: Emitir, X: number, Y: number, Z: number, giro: number, t: number, sem: number): void {
  const lz = 0.42, lx = 0.12;
  const px = X + lx * Math.cos(giro) + lz * Math.sin(giro), pz = Z - lx * Math.sin(giro) + lz * Math.cos(giro);
  emitir(I.vela, px, Y, pz, 0);
  const tiembla = 0.85 + 0.25 * Math.abs(Math.sin(t * 11 + sem) * Math.sin(t * 7.3 + sem * 2));
  emitir(I.llama, px, Y + 0.16, pz, t * 2, [1, tiembla, 1], 0xffd070, undefined, 0.15 * Math.sin(t * 5 + sem));
}

/** El desborde de la casilla: astillas en aro y el fogonazo que se apaga; `vida` 1 recién, 0 se va. */
export function emitirDesborde(emitir: Emitir, x: number, y: number, Y: number, escuela: number, vida: number, t: number, alto: boolean): void {
  const X = x + 0.5, Z = y + 0.5;
  const col = ESCUELA_COL[escuela] ?? 0xffffff;
  const v = Math.max(0.15, Math.min(1, vida));
  for (let j = 0; j < 8; j++) {
    const a = (j / 8) * 2 * PI + t * 0.4;
    const r = 0.35 + 0.08 * Math.sin(t * 5 + j);
    emitir(I.astilla, X + Math.cos(a) * r, Y + 0.15 + 0.12 * (j & 1), Z + Math.sin(a) * r, a, 1, brillo(col, v), undefined, (j & 1 ? 0.5 : -0.5));
  }
  emitir(I.fogonazo, X, Y + 0.4, Z, 0, 0.6 + 0.5 * v + 0.1 * Math.sin(t * 9), brillo(col, 0.35 * v));
  if (alto) for (let j = 0; j < 6; j++) {
    const c = ((t * 0.5 + j / 6) % 1 + 1) % 1;
    emitir(I.mota, X + Math.cos(j * 1.9) * 0.25, Y + 0.3 + c * 1.6, Z + Math.sin(j * 1.9) * 0.25, t, 1, brillo(col, (1 - c) * v + 0.1));
  }
}

// ---------------------------------------------------------------------------------------------- el modelo

const capas = new Capas();
const porId = new Map<number, ColonoVista>();
const templos = new Set<number>();
const DIA = TICKS_PER_DAY;

/** Los colonos visibles por id (solo si hace falta este cuadro). */
function colonosPorId(f: FotoModelos): Map<number, ColonoVista> {
  porId.clear();
  for (const c of f.colonos) porId.set(c.id, c);
  return porId;
}

/** Las casillas (x + y·w) de los templos del nivel del corte (capa "sociedad", tipo 2 con dato ≥ 2). */
function templosDe(f: FotoModelos): Set<number> {
  templos.clear();
  capas.al(f);
  const so = capas.get("sociedad");
  if (!so) return templos;
  for (let k = 0; k + 3 < so.length; k += 4) if (so[k] === 2 && so[k + 3] >= 2) templos.add(so[k + 1] + so[k + 2] * f.mapa.w);
  return templos;
}

export const dioses: Modelo3D = {
  clave: "dioses",
  partes: partesDioses,
  instancias(f: FotoModelos, emitir: Emitir) {
    if (sinMD5()) return;
    const df = f.tres?.dioses as DiosesFotoMas | undefined, mf = f.tres?.magia as MagiaFotoMas | undefined;
    if (!df && !mf) return;
    W = f.mapa.w;
    PLANO = f.mapa.w * f.mapa.h;
    const t = f.ahora / 1000, alto = f.detalle === "alto";
    const ve = (i: number) => {
      const z = zDe(i);
      return i >= 0 && z >= f.corte && z <= f.hasta;
    };
    if (df) {
      const tp = df.altares.length ? templosDe(f) : templos;
      const al = df.altares;
      for (let k = 0; k + 2 < al.length; k += 3) {
        const i = al[k];
        if (!ve(i)) continue;
        const x = xDe(i), y = yDe(i), z = zDe(i);
        emitirAltar(emitir, x, y, -z, al[k + 1], al[k + 2], t, z === f.corte && tp.has(x + y * W));
      }
      const re = df.reliquias;
      if (re) for (let k = 0, n = 0; k + 2 < re.length; k += 3, n++) {
        const i = re[k];
        if (!ve(i)) continue;
        const x = xDe(i), y = yDe(i), z = zDe(i);
        emitirReliquia(emitir, x, y, -z, re[k + 1], re[k + 2] === 1, n, z === f.corte && tp.has(x + y * W));
      }
      const lu = df.luces;
      for (let k = 0, n = 0; k + 2 < lu.length && n < 12; k += 3, n++) {
        const i = lu[k];
        if (!ve(i)) continue;
        const x = xDe(i), y = yDe(i), Y = -zDe(i), X = x + 0.5, Z = y + 0.5;
        const col = tintaHex(lu[k + 1]);
        const resp = 0.75 + 0.25 * Math.sin(t * 2.1 + n);
        emitir(I.columna, X, Y, Z, 0, [1 + 0.06 * Math.sin(t * 1.3 + n), 1, 1 + 0.06 * Math.sin(t * 1.3 + n)], brillo(col, 0.55 * resp));
        if (alto) emitirFx(emitir, X, Y, Z, lu[k + 2], col, t, i);
        else if (Math.sin(t * 3.7 + n * 2) > 0.85) emitir(I.destello, X, Y + 1.2 + 0.6 * Math.sin(t * 0.7 + n), Z, t, 1, brillo(col, 1.2)); // bajo: un destello
        // La señal en el cielo: la nube quieta de su tinta sobre el altar de la superficie (la del cielo ya la pone su fx).
        if (zDe(i) === 0 && !(alto && lu[k + 2] === 7)) emitir(I.nube, X, Y + 3.8, Z, 0, 1, mezcla(col, 0xffffff, 0.45));
      }
      // El avatar: uno a la vez en la partida (la galería pone uno por forma).
      const av = df.avatar;
      for (let k = 0; k + 2 < av.length; k += 3) {
        const i = av[k];
        if (ve(i)) emitirAvatar(emitir, xDe(i), yDe(i), -zDe(i), av[k + 1], av[k + 2], t, f.detalle);
      }
    }
    if (mf) {
      const ma = mf.marcas;
      for (let k = 0; k + 3 < ma.length; k += 4) {
        const i = ma[k];
        if (!ve(i)) continue;
        emitirMarca(emitir, f.mapa, xDe(i), yDe(i), zDe(i), ma[k + 1], ma[k + 2], ma[k + 3] === 1, t, alto);
      }
      const lg = mf.lugares;
      for (let k = 0; k + 2 < lg.length; k += 3) {
        const i = lg[k];
        if (!ve(i)) continue;
        emitirLugar(emitir, xDe(i), yDe(i), -zDe(i), lg[k + 1], lg[k + 2], t, alto);
      }
      const la = mf.lanzadores;
      if (la.length) {
        const ids = colonosPorId(f);
        for (let k = 0; k + 2 < la.length; k += 3) {
          if (la[k + 2] !== 2) continue; // la vela, solo junto a quien vela
          const c = ids.get(la[k]);
          if (!c || c.z < f.corte || c.z > f.hasta || c.act === 1) continue; // andando no lleva la vela
          emitirVela(emitir, c.x + 0.5, -c.z, c.y + 0.5, c.yaw, t, la[k]);
        }
      }
      const de = mf.desbordes;
      if (de) for (let k = 0; k + 2 < de.length; k += 3) {
        const i = de[k];
        if (!ve(i)) continue;
        emitirDesborde(emitir, xDe(i), yDe(i), -zDe(i), de[k + 1], de[k + 2] / DIA, t, alto);
      }
    }
  },
  luces(f, luz) {
    if (sinMD5()) return;
    const df = f.tres?.dioses, mf = f.tres?.magia;
    if (!df && !mf) return;
    W = f.mapa.w;
    PLANO = f.mapa.w * f.mapa.h;
    const ve = (i: number) => i >= 0 && zDe(i) >= f.corte && zDe(i) <= f.hasta;
    const lu = df?.luces;
    if (lu) for (let k = 0; k + 2 < lu.length; k += 3) if (ve(lu[k])) luz(xDe(lu[k]) + 0.5, -zDe(lu[k]) + 1.2, yDe(lu[k]) + 0.5, 5, 0.7);
    const av = df?.avatar;
    if (av && av.length >= 3 && ve(av[0])) luz(xDe(av[0]) + 0.5, -zDe(av[0]) + 1.5, yDe(av[0]) + 0.5, 6, 0.6);
    const lg = mf?.lugares;
    if (lg) for (let k = 0; k + 2 < lg.length; k += 3) if (ve(lg[k]) && lg[k + 2] === 0) luz(xDe(lg[k]) + 0.5, -zDe(lg[k]) + 0.5, yDe(lg[k]) + 0.5, 2.5, 0.35);
  },
};

/** Lo de cada colono que usa lo arcano (pose, hondura) y los huecos de MD3 y MD4, para colono.ts. */
fuenteArcano((f, bits) => {
  if (sinMD5()) return;
  const mf = f.tres?.magia as MagiaFotoMas | undefined, df = f.tres?.dioses as DiosesFotoMas | undefined;
  const la = mf?.lanzadores;
  if (la) for (let k = 0; k + 2 < la.length; k += 3) {
    const h = la[k + 1], pose = la[k + 2];
    let b = pose === 1 ? ARC_RUEGA : pose === 2 ? ARC_VELA : pose === 3 ? ARC_GRABA : 0;
    if (h >= 60) b |= ARC_HONDO;
    if (h > 85) b |= ARC_MUY_HONDO;
    bits.set(la[k], (bits.get(la[k]) ?? 0) | b);
  }
  const ma = df?.malditos;
  if (ma) for (let k = 0; k + 2 < ma.length; k += 3) {
    const b = ma[k + 1] === 1 ? ARC_DESVELADO : ma[k + 1] === 2 ? ARC_SECO : 0;
    if (b) bits.set(ma[k], (bits.get(ma[k]) ?? 0) | b);
  }
  const br = mf?.brebajes;
  if (br) for (let k = 0; k + 1 < br.length; k += 2) {
    const b = (br[k + 1] & 1 ? ARC_OJOS : 0) | (br[k + 1] & 2 ? ARC_CUENCO : 0);
    if (b) bits.set(br[k], (bits.get(br[k]) ?? 0) | b);
  }
});

/**
 * `?sinMD5=1` (o `__sinMD5 = true` en la consola) apaga lo de este tramo (altares, luces, avatar, marcas, lugares, vela,
 * desborde y las poses arcanas), solo para medir el costo en el mismo cuadro con y sin.
 */
const SIN_URL = typeof location !== "undefined" && new URLSearchParams(location.search).has("sinMD5");
export const sinMD5 = (): boolean => SIN_URL || (globalThis as { __sinMD5?: boolean }).__sinMD5 === true;
