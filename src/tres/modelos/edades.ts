/**
 * Vista 3D, modelos: LO DE LAS ERAS 3 A 6 que ya existe en el núcleo (fase 10, tramo 10i; "Ficha 10i · Vista 3D y
 * pantalla de las eras" de docs/diseno.md). Lee dos fuentes:
 *  - la capa `vista` de siempre (de a cuatro: tipo, x, y, n), los objetos `OBJ_EDADES` que ponen los tramos: 60 torno,
 *    61 carbonera (n = humo: 0 blanco, 1 gris, 2 azul, 3 negro, 4 apagada), 62 horno de fundir (n = 1 funde), 63 molde,
 *    64 fuelle de olla (n = 1 lo pisan), 65 piedra rúnica (n = 0 la primera; si no, de tumba), 66 archivo (n =
 *    tablillas), 85 rueda rajada y 86 escorial (n = tandas);
 *  - `Snapshot.edades` (EdadesFoto + EdadesPantalla, viaja solo cuando cambia: se guarda la última): `maquinas` y
 *    `trazos` de la fuerza (10d), `vehiculos` y `caminos` de los carros (10b), `mercado` (10e) y `archivo` (10c). Las
 *    poses de las manos (`poses`) las dibuja colono.ts.
 * Cada cosa con su silueta: lo que gira gira al % de su red (ruedas por la inclinación, muelas y norias por el giro).
 * Lo de 10f (Mar de Brasa) y 10g (yunque, hornos bajo y alto, prensa, tina) no se dibuja todavía.
 */
import type { Emitir, FotoModelos, Mapa3, Modelo3D } from "./api";
import { Capas, cadaUno, giroContraPared, idx, juego, ruidoCasilla } from "./comun";
import type { Forja } from "./geo";
import { Tile } from "../../core/map";
import { OBJ_EDADES } from "../../core/edades/api";
import type { EdadesFoto } from "../../core/edades/api";
import type { EdadesPantalla } from "../../core/protocol";
import { fuenteEdad } from "./colono";

const PI = Math.PI;
const MADERA = 0x9a6a3a, MADERA_OSC = 0x5e3e20, MADERA_CLARA = 0xc29a62, PIEDRA = 0x8c867c, PIEDRA_CLARA = 0xb4aea4, PIEDRA_OSC = 0x5e5a54;
const BARRO = 0xb8683a, BARRO_OSC = 0x6e3a20, TIERRA = 0x7a5a3a, TIERRA_OSC = 0x4e3824, CUERO = 0x8a5a34, CARBON = 0x262220;
const HIERRO = 0x5a5e66, BRONCE = 0xc8903c, COBRE = 0xc4673a, TELA = 0xd8cfb4, TOLDO = 0xb04a36, AGUA = 0x4a8ec8;
/** Humo de la carbonera por estado (blanco, gris, azulado, negro). */
export const HUMO_CARBONERA = [0xf2f0ea, 0x9c9a96, 0x8ea8c8, 0x2a2624] as const;
/** Tablilla cruda (barro sin cocer) y cocida (rojiza). */
const CRUDA = 0xc8a87a, COCIDA = 0xa8503a, LOMO = 0x4a2a20;

/** Una rueda de carro con su eje a lo largo de X (gira con la inclinación), centrada en el origen. */
function rueda(k: Forja, r: number, ancho: number, rayos: boolean): void {
  const l = k.alto ? 10 : 7;
  if (rayos) {
    k.aro(r, 0.025, MADERA_OSC, { rz: PI / 2, lados: l });
    for (let j = 0; j < (k.alto ? 6 : 4); j++) k.caja(ancho * 0.6, r * 1.9, 0.025, MADERA, { y: -r * 0.95, rx: (j * PI) / (k.alto ? 6 : 4), ao: false });
    k.cil(0.05, 0.05, ancho * 1.3, MADERA_OSC, { rz: PI / 2, x: (ancho * 1.3) / 2, lados: 5, ao: false });
  } else {
    k.cil(r, r, ancho, MADERA, { rz: PI / 2, x: ancho / 2, lados: l, ao: false });
    k.cil(r * 0.35, r * 0.35, ancho * 1.4, MADERA_OSC, { rz: PI / 2, x: ancho * 0.7, lados: 5, ao: false });
    k.caja(ancho * 1.02, 0.03, r * 1.5, MADERA_OSC, { y: -0.015, ao: false, soloAlto: true });
  }
}

/** Montón de piedras (la carga, el montón de la cantera). */
function piedras(k: Forja, n: number, r: number, col = PIEDRA): void {
  for (let j = 0; j < n; j++) {
    const a = j * 2.4, d = (j % 3) * r * 0.35;
    k.bola(r * (0.55 + 0.1 * (j % 3)), j % 2 ? col : PIEDRA_CLARA, { x: Math.cos(a) * d, y: r * 0.4 + Math.floor(j / 4) * r * 0.5, z: Math.sin(a) * d, s: [1.1, 0.75, 1], det: 0 });
  }
}

const J = juego(61, 64, {
  // ------------------------------------------------------------------ 10b: torno y rueda rajada
  torno: [(k) => {
    k.cil(0.24, 0.28, 0.12, PIEDRA, {});
    k.cil(0.03, 0.03, 0.3, MADERA_OSC, { lados: 5 });
    k.caja(0.5, 0.08, 0.14, MADERA, { y: 0.0, z: 0.28, soloAlto: true }); // el banco del alfarero
  }],
  tornoRueda: [(k) => {
    k.cil(0.2, 0.2, 0.04, PIEDRA_CLARA, { y: 0.3 });
    k.torno([[0.06, 0.34], [0.1, 0.38], [0.08, 0.44], [0.05, 0.46]], BARRO, { lados: k.alto ? 8 : 5 });
    k.caja(0.03, 0.01, 0.17, PIEDRA_OSC, { y: 0.34, z: 0.05, ao: false }); // la raya que deja ver que gira
  }],
  ruedaRota: [(k) => {
    k.cil(0.32, 0.32, 0.09, MADERA, { y: 0.045, lados: k.alto ? 10 : 7 });
    k.cil(0.1, 0.1, 0.12, MADERA_OSC, { y: 0.03, lados: 5 });
    k.caja(0.04, 0.02, 0.5, 0x2a1c12, { y: 0.09, ry: 0.4, ao: false }); // la raja
    k.caja(0.3, 0.06, 0.06, MADERA_OSC, { x: 0.3, y: 0.0, z: 0.25, ry: 0.7, soloAlto: true }); // el trozo que saltó
  }],
  // ------------------------------------------------------------------ 10a: carbonera, horno, molde, fuelle, escorial
  carbonera: [(k) => {
    k.globo(0.62, TIERRA, { s: [1, 0.7, 1], hasta: PI / 2, u: k.alto ? 12 : 7, v: k.alto ? 5 : 3 });
    for (let j = 0; j < (k.alto ? 6 : 3); j++) {
      const a = (j / (k.alto ? 6 : 3)) * 2 * PI;
      k.caja(0.09, 0.07, 0.04, CARBON, { x: Math.cos(a) * 0.5, y: 0.2, z: Math.sin(a) * 0.5, ry: -a + PI / 2, ao: false, vari: 0 });
    }
    k.cil(0.07, 0.09, 0.1, TIERRA_OSC, { y: 0.4 }); // la chimenea de arriba
    for (let j = 0; j < (k.alto ? 5 : 3); j++) k.cil(0.035, 0.045, 0.4, MADERA_OSC, { x: -0.55 + j * 0.04, z: 0.42 - j * 0.06, rz: 1.35, y: 0.04, lados: 5 }); // leña al lado
  }, { max: 32 }],
  carboneraAbierta: [(k) => {
    k.cil(0.62, 0.66, 0.1, TIERRA_OSC, {});
    piedras(k, k.alto ? 9 : 5, 0.17, CARBON);
  }, { max: 32 }],
  humo: [(k) => k.bola(0.2, 0xffffff, { det: k.alto ? 1 : 0, ao: false, vari: 0.12 }), { mat: "humo", colorPorInstancia: true, sombra: false, max: 256 }],
  hornoFundir: [(k) => {
    k.cil(0.4, 0.46, 0.12, PIEDRA_OSC, {});
    k.torno([[0.38, 0.1], [0.36, 0.5], [0.26, 0.85], [0.16, 1.05]], BARRO, { lados: k.alto ? 10 : 6 });
    k.cil(0.17, 0.15, 0.12, BARRO_OSC, { y: 1.02 });
    k.caja(0.22, 0.2, 0.12, 0x24140c, { y: 0.12, z: 0.33, ao: false }); // la boca baja
    k.caja(0.12, 0.04, 0.3, PIEDRA_OSC, { y: 0.1, z: 0.5, soloAlto: true }); // la canaleta de la colada
  }, { max: 32 }],
  hornoBoca: [(k) => {
    k.caja(0.18, 0.15, 0.04, 0xf07a2a, { y: 0.14, z: 0.4, ao: false, vari: 0 });
    k.cil(0.12, 0.12, 0.03, 0xffb040, { y: 1.08, ao: false, vari: 0 });
  }, { mat: "brillo", sombra: false, max: 32 }],
  molde: [(k) => {
    k.caja(0.5, 0.1, 0.36, PIEDRA, {});
    k.caja(0.3, 0.02, 0.05, PIEDRA_OSC, { y: 0.09, ao: false, vari: 0 }); // la forma del pico, hundida
    k.caja(0.05, 0.02, 0.16, PIEDRA_OSC, { y: 0.09, x: 0.0, ao: false, vari: 0 });
    k.caja(0.04, 0.02, 0.2, PIEDRA_OSC, { y: 0.09, z: 0.1, ao: false, vari: 0, soloAlto: true });
  }],
  fuelleOdre: [(k) => {
    k.bola(0.16, CUERO, { y: 0.12, s: [1.2, 0.7, 1], det: k.alto ? 1 : 0 });
    k.cil(0.025, 0.03, 0.34, MADERA_OSC, { y: 0.08, z: 0.22, rx: PI / 2, lados: 5 });
  }, { max: 128 }],
  escoria: [(k) => {
    for (let j = 0; j < (k.alto ? 7 : 4); j++) {
      const a = j * 2.1, d = (j % 3) * 0.12;
      k.caja(0.16, 0.12, 0.14, j % 2 ? 0x1e1c22 : 0x3a3440, { x: Math.cos(a) * d, y: Math.floor(j / 4) * 0.08, z: Math.sin(a) * d, ry: a, rx: 0.3 * (j % 2) });
    }
  }],
  // ------------------------------------------------------------------ 10c: piedra rúnica y archivo
  runica: [(k) => {
    k.caja(0.3, 0.8, 0.12, 0x9a948a, { ry: 0.05 });
    k.cono(0.15, 0.12, 0x9a948a, { y: 0.78, lados: 4, ry: PI / 4, s: [1, 1, 0.55] });
    // Las runas: trazos claros en la cara de adelante (rectos, en grupos).
    for (let j = 0; j < (k.alto ? 6 : 3); j++) k.caja(j % 2 ? 0.1 : 0.025, j % 2 ? 0.025 : 0.1, 0.01, 0xece4d2, { x: -0.06 + (j % 3) * 0.06, y: 0.25 + Math.floor(j / 3) * 0.2 + (j % 2) * 0.04, z: 0.062, rz: (j % 3) * 0.4, ao: false, vari: 0 });
    k.caja(0.42, 0.06, 0.24, PIEDRA_OSC, {});
  }],
  estante: [(k) => {
    for (const x of [-0.42, 0.42]) k.caja(0.06, 1.0, 0.3, MADERA_OSC, { x, z: -0.28 });
    for (const y of [0.08, 0.4, 0.72]) k.caja(0.9, 0.04, 0.3, MADERA, { y, z: -0.28 });
    k.caja(0.9, 0.04, 0.3, MADERA_OSC, { y: 1.0, z: -0.28, soloAlto: true });
  }],
  tablillaCruda: [(k) => k.caja(0.09, 0.16, 0.025, CRUDA, { rx: -0.12 }), { max: 256, sombra: false }],
  tablillaCocida: [(k) => k.caja(0.09, 0.16, 0.025, COCIDA, { rx: -0.12 }), { max: 256, sombra: false }],
  libro: [(k) => {
    k.caja(0.06, 0.2, 0.16, LOMO, {});
    k.caja(0.05, 0.18, 0.15, 0xeee2c4, { x: 0.006, y: 0.01, soloAlto: true });
  }, { max: 128, sombra: false }],
  // ------------------------------------------------------------------ 10d: la fuerza
  cigonalPoste: [(k) => {
    k.cil(0.05, 0.06, 1.1, MADERA_OSC, { lados: 5 });
    k.caja(0.12, 0.1, 0.06, MADERA, { y: 1.05 });
    k.cil(0.26, 0.3, 0.3, PIEDRA, { x: 0.55, lados: k.alto ? 8 : 6, soloAlto: false }); // el pozo
    k.cil(0.2, 0.2, 0.02, AGUA, { x: 0.55, y: 0.29, ao: false, vari: 0 });
  }],
  cigonalPertiga: [(k) => {
    // Pivote en el origen; la pértiga a lo largo de Z (sube y baja con la inclinación): la piedra atrás, el balde adelante.
    k.cil(0.025, 0.03, 1.5, MADERA, { rx: PI / 2, z: -0.5, lados: 5 });
    k.bola(0.13, PIEDRA, { z: -0.5, y: -0.04, det: 0 });
    k.caja(0.01, 0.4, 0.01, 0xc9a860, { z: 0.98, y: -0.4, ao: false });
    k.cil(0.07, 0.06, 0.1, MADERA_OSC, { z: 0.98, y: -0.5, lados: 6 });
  }],
  noriaBase: [(k) => {
    k.aro(1.05, 0.06, TIERRA_OSC, { y: 0.01, lados: k.alto ? 14 : 9 });
    k.cil(0.36, 0.4, 0.4, PIEDRA, { lados: k.alto ? 10 : 7 });
    k.cil(0.3, 0.3, 0.02, AGUA, { y: 0.39, ao: false, vari: 0 });
    k.cil(0.05, 0.05, 1.0, MADERA_OSC, { lados: 5 });
  }, { max: 32 }],
  noriaViga: [(k) => {
    k.caja(2.0, 0.06, 0.08, MADERA, { y: 0.86, x: 0.5 });
    k.caja(0.08, 0.3, 0.08, MADERA_OSC, { y: 0.56, x: 1.0, soloAlto: true });
    k.aro(0.32, 0.04, MADERA_OSC, { y: 0.62, rz: PI / 2, lados: 7 }); // la rueda de cangilones, de canto
  }, { max: 32 }],
  ruedaSoporte: [(k) => {
    for (const z of [-0.32, 0.32]) k.caja(0.08, 0.72, 0.08, MADERA_OSC, { z, x: -0.1 });
    k.caja(0.1, 0.06, 0.8, MADERA, { y: 0.7, x: -0.1 });
  }, { max: 32 }],
  ruedaAgua: [(k) => {
    // La rueda vertical de paletas: eje a lo largo de X, centrada (gira con la inclinación).
    const l = k.alto ? 14 : 9;
    for (const x of [-0.14, 0.14]) k.aro(0.62, 0.035, MADERA_OSC, { rz: PI / 2, x, lados: l });
    const n = k.alto ? 10 : 6;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * 2 * PI;
      k.caja(0.34, 0.18, 0.04, MADERA, { y: Math.sin(a) * 0.6 - 0.09, z: Math.cos(a) * 0.6, rx: -a });
    }
    k.cil(0.06, 0.06, 0.5, MADERA_OSC, { rz: PI / 2, x: 0.25, lados: 6 });
  }, { max: 32 }],
  caseta: [(k) => {
    k.caja(0.86, 0.5, 0.86, PIEDRA, {});
    k.cono(0.66, 0.36, 0x7a5a3a, { y: 0.5, lados: 4, ry: PI / 4 });
    k.caja(0.2, 0.32, 0.04, MADERA_OSC, { z: 0.43, ao: false });
    for (const x of [0.5, 0.62]) k.bola(0.11, TELA, { x, y: 0.1, z: 0.32, s: [0.9, 1.1, 0.8], det: 0, soloAlto: x > 0.55 }); // sacos de harina
  }, { max: 32 }],
  muelaPiedra: [(k) => {
    k.cil(0.3, 0.3, 0.1, PIEDRA_CLARA, { lados: k.alto ? 12 : 7 });
    k.cil(0.05, 0.05, 0.14, MADERA_OSC, { lados: 5 });
    k.caja(0.04, 0.012, 0.28, PIEDRA_OSC, { y: 0.1, ao: false, vari: 0 });
  }, { max: 32 }],
  martineteBase: [(k) => {
    k.cil(0.18, 0.2, 0.34, MADERA_OSC, { z: 0.5, lados: 6 }); // el tronco donde golpea
    k.caja(0.18, 0.06, 0.18, HIERRO, { z: 0.5, y: 0.34 }); // la pieza de hierro
    for (const x of [-0.14, 0.14]) k.caja(0.06, 0.62, 0.08, MADERA_OSC, { x, z: -0.2 });
  }, { max: 32 }],
  martineteMazo: [(k) => {
    // Pivote en el origen (el caballete); la viga a lo largo de Z con el mazo en la punta (+Z).
    k.caja(0.07, 0.07, 1.0, MADERA, { z: 0.3 });
    k.caja(0.18, 0.2, 0.18, HIERRO, { z: 0.72, y: -0.17 });
    k.caja(0.1, 0.06, 0.1, MADERA_OSC, { z: -0.24, soloAlto: true });
  }, { max: 32 }],
  tornilloTubo: [(k) => {
    // El tubo inclinado (sube hacia +Z) con su canaleta arriba.
    k.cil(0.16, 0.16, 1.3, MADERA, { rx: PI / 2 - 0.45, y: 0.12, z: -0.5, lados: k.alto ? 8 : 6 });
    k.caja(0.14, 0.06, 0.4, MADERA_OSC, { y: 0.66, z: 0.55 });
    k.caja(0.1, 0.02, 0.36, AGUA, { y: 0.71, z: 0.55, ao: false, vari: 0 });
    for (const z of [-0.4, 0.3]) k.caja(0.3, 0.12 + (z + 0.4) * 0.6, 0.06, MADERA_OSC, { z });
  }, { max: 32 }],
  tornilloEspira: [(k) => k.aro(0.165, 0.02, MADERA_OSC, { lados: 6 }), { max: 256, sombra: false }],
  compuertaPostes: [(k) => {
    for (const x of [-0.36, 0.36]) k.caja(0.08, 0.6, 0.08, MADERA_OSC, { x });
    k.caja(0.8, 0.05, 0.08, MADERA_OSC, { y: 0.58 });
  }, { max: 32 }],
  compuertaTabla: [(k) => k.caja(0.66, 0.3, 0.05, MADERA, {}), { max: 32 }],
  molinoTorre: [(k) => {
    k.cil(0.4, 0.5, 1.4, PIEDRA_CLARA, { lados: k.alto ? 10 : 6 });
    k.cono(0.48, 0.42, 0x6e4a2c, { y: 1.4, lados: k.alto ? 10 : 6 });
    k.caja(0.18, 0.34, 0.04, MADERA_OSC, { z: 0.47, ao: false });
    k.cil(0.04, 0.04, 0.3, MADERA_OSC, { y: 1.35, z: 0.5, rx: PI / 2, lados: 5 });
  }, { max: 32 }],
  aspas: [(k) => {
    // Las cuatro aspas en el plano YZ (giran con la inclinación); el giro −π/2 las pone de frente a +Z.
    for (let j = 0; j < 4; j++) {
      const a = (j * PI) / 2;
      k.caja(0.03, 0.95, 0.05, MADERA_OSC, { rx: a, ao: false });
      k.caja(0.015, 0.7, 0.2, TELA, { rx: a, y: 0, z: 0, s: 1, ao: false, x: 0.02, vari: 0.04 });
    }
  }, { max: 32 }],
  aspasDesnudas: [(k) => {
    for (let j = 0; j < 4; j++) {
      const a = (j * PI) / 2;
      k.caja(0.03, 0.95, 0.05, MADERA_OSC, { rx: a, ao: false });
      k.caja(0.02, 0.7, 0.12, 0xb8ac90, { rx: a, x: 0.02, ao: false, s: [1, 1, 0.3] }); // la vela enrollada
    }
  }, { max: 32 }],
  fuelleGrande: [(k) => {
    k.caja(0.5, 0.04, 0.8, MADERA, { y: 0.06 });
    k.caja(0.46, 0.22, 0.72, CUERO, { y: 0.1, vari: 0.12 });
    k.caja(0.5, 0.04, 0.8, MADERA, { y: 0.32 });
    k.cil(0.04, 0.05, 0.4, HIERRO, { y: 0.15, z: 0.5, rx: PI / 2, lados: 5 });
  }, { max: 32 }],
  biela: [(k) => k.caja(0.05, 0.6, 0.05, MADERA_OSC, {}), { max: 32 }],
  bombaCaja: [(k) => {
    k.caja(0.42, 0.6, 0.42, MADERA, {});
    k.caja(0.46, 0.05, 0.46, MADERA_OSC, { y: 0.6 });
    k.cil(0.05, 0.05, 0.36, HIERRO, { y: 0.42, z: 0.3, rx: PI / 2, lados: 5 });
    k.cil(0.04, 0.05, 0.8, MADERA_OSC, { x: -0.12, lados: 5 });
  }, { max: 32 }],
  bombaPalanca: [(k) => k.caja(0.05, 0.05, 0.8, MADERA_OSC, { z: 0.2 }), { max: 32 }],
  bombaChorro: [(k) => k.caja(0.06, 0.3, 0.06, AGUA, { y: -0.3, ao: false, vari: 0 }), { mat: "agua", max: 32, sombra: false }],
  andamio: [(k) => {
    for (const [x, z] of [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]]) k.caja(0.05, 0.9, 0.05, MADERA_CLARA, { x, z });
    k.caja(0.86, 0.04, 0.05, MADERA_CLARA, { y: 0.6, z: 0.38 });
    k.caja(0.05, 0.04, 0.86, MADERA_CLARA, { y: 0.45, x: -0.38, soloAlto: true });
    piedras(k, k.alto ? 5 : 3, 0.14);
  }, { max: 64 }],
  // ------------------------------------------------------------------ 10d: ejes, acueducto y presa (tramos de trazo, a lo largo de X)
  eje: [(k) => {
    k.cil(0.04, 0.04, 1.0, MADERA_OSC, { rz: PI / 2, x: 0.5, y: 0, lados: 5 });
    k.caja(0.04, 0.03, 0.1, MADERA, { ao: false }); // la cuña que deja ver que gira
  }, { max: 256 }],
  ejeCaballete: [(k) => {
    for (const z of [-0.1, 0.1]) k.caja(0.05, 0.4, 0.05, MADERA, { z, rx: z * 2 });
    k.caja(0.08, 0.04, 0.26, MADERA_OSC, { y: 0.38 });
  }, { max: 256 }],
  acueducto: [(k) => {
    for (const x of [-0.42, 0.42]) k.caja(0.16, 1.25, 0.5, PIEDRA, { x });
    for (const z of k.alto ? [-0.17, 0.17] : [0]) k.aro(0.34, 0.08, PIEDRA, { rx: PI / 2, y: 0.88, z, arco: PI, lados: k.alto ? 9 : 5 });
    k.caja(1.0, 0.14, 0.5, PIEDRA, { y: 1.25 });
    for (const z of [-0.22, 0.22]) k.caja(1.0, 0.14, 0.06, PIEDRA_CLARA, { y: 1.39, z });
  }, { max: 256 }],
  canalAgua: [(k) => k.caja(1.0, 0.04, 0.36, AGUA, { y: 1.44, ao: false, vari: 0.03 }), { mat: "agua", max: 256, sombra: false }],
  presa: [(k) => {
    k.caja(1.0, 0.7, 0.4, PIEDRA, {});
    for (let j = 0; j < (k.alto ? 3 : 1); j++) k.caja(0.3, 0.12, 0.42, PIEDRA_CLARA, { x: -0.33 + j * 0.33, y: 0.3 + (j % 2) * 0.2, ao: false });
    k.caja(1.0, 0.08, 0.46, PIEDRA_OSC, { y: 0.7 });
  }, { max: 256 }],
  presaAgua: [(k) => k.caja(1.0, 1.0, 0.6, AGUA, { z: -0.5, ao: false, vari: 0.03 }), { mat: "agua", max: 256, sombra: false }],
  trazoFantasma: [(k) => k.caja(0.86, 0.3, 0.3, 0xffffff, { ao: false, vari: 0 }), { mat: "fantasma", colorPorInstancia: true, max: 256, sombra: false }],
  // ------------------------------------------------------------------ 10b: vehículos (frente hacia +Z)
  carroCaja: [(k) => {
    k.caja(0.62, 0.06, 0.86, MADERA, { y: 0.32 });
    for (const x of [-0.3, 0.3]) k.caja(0.04, 0.2, 0.86, MADERA_CLARA, { x, y: 0.38 });
    k.caja(0.62, 0.2, 0.04, MADERA_CLARA, { y: 0.38, z: -0.42 });
    k.caja(0.06, 0.05, 0.7, MADERA_OSC, { y: 0.3, z: 0.75, rx: 0.12 }); // la lanza
    k.cil(0.04, 0.04, 0.82, MADERA_OSC, { rz: PI / 2, x: 0.41, y: 0.22, lados: 5 }); // el eje
  }, { max: 64 }],
  ruedaMaciza: [(k) => rueda(k, 0.22, 0.08, false), { max: 256 }],
  ruedaRayos: [(k) => rueda(k, 0.25, 0.06, true), { max: 256 }],
  escudoGuerra: [(k) => {
    k.caja(0.66, 0.4, 0.05, 0x8a5a34, { y: 0.34, z: 0.45 });
    k.cil(0.08, 0.08, 0.04, BRONCE, { y: 0.52, z: 0.48, rx: PI / 2, lados: 6 });
  }, { max: 32 }],
  carga: [(k) => piedras(k, k.alto ? 7 : 4, 0.16), { max: 128 }],
  narria: [(k) => {
    for (const x of [-0.2, 0.2]) k.cil(0.03, 0.03, 1.2, MADERA_OSC, { rx: PI / 2 - 0.25, x, y: 0.15, z: 0.05, lados: 5 });
    k.caja(0.44, 0.03, 0.5, 0xc9a860, { y: 0.06, z: -0.2, vari: 0.15 }); // la red
    k.caja(0.46, 0.04, 0.04, MADERA_OSC, { y: 0.08, z: 0.05 });
  }, { max: 32 }],
  carretilla: [(k) => {
    k.caja(0.4, 0.04, 0.48, MADERA, { y: 0.26, z: 0.02 });
    for (const x of [-0.19, 0.19]) k.caja(0.03, 0.14, 0.48, MADERA_CLARA, { x, y: 0.28, z: 0.02 });
    for (const x of [-0.16, 0.16]) k.caja(0.04, 0.04, 0.9, MADERA_OSC, { x, y: 0.26, z: -0.12, rx: -0.18 }); // las varas
    for (const x of [-0.16, 0.16]) k.caja(0.03, 0.2, 0.03, MADERA_OSC, { x, y: 0.0, z: -0.2 }); // las patas
  }, { max: 64 }],
  ruedaChica: [(k) => rueda(k, 0.12, 0.05, false), { max: 256 }],
  vagoneta: [(k) => {
    k.caja(0.5, 0.3, 0.66, MADERA, { y: 0.16 });
    k.caja(0.54, 0.04, 0.7, HIERRO, { y: 0.45 });
    k.caja(0.54, 0.04, 0.7, HIERRO, { y: 0.16, soloAlto: true });
  }, { max: 32 }],
  // ------------------------------------------------------------------ 10b: caminos
  allanado: [(k) => {
    k.caja(1.0, 0.02, 1.0, 0xb89c74, { ao: false, vari: 0.05 });
    for (let j = 0; j < (k.alto ? 3 : 0); j++) k.caja(0.12, 0.022, 0.08, 0x9a8060, { x: -0.3 + j * 0.3, z: (j % 2) * 0.3 - 0.15, ao: false, vari: 0 });
  }, { max: 512, sombra: false }],
  tablones: [(k) => {
    for (let j = 0; j < 4; j++) k.caja(0.22, 0.04, 0.96, j % 2 ? MADERA : MADERA_CLARA, { x: -0.36 + j * 0.24, ao: false });
    k.caja(1.0, 0.05, 0.08, MADERA_OSC, { y: 0.02, z: 0.3, soloAlto: true });
  }, { max: 256, sombra: false }],
  rampa: [(k) => {
    for (let j = 0; j < 4; j++) k.caja(0.96, 0.04, 0.22, j % 2 ? MADERA : MADERA_CLARA, { y: 0.05 + j * 0.09, z: 0.36 - j * 0.24, rx: -0.35, ao: false });
    for (const x of [-0.45, 0.45]) k.caja(0.06, 0.06, 1.0, MADERA_OSC, { x, y: 0.15, rx: -0.35 });
  }, { max: 128 }],
  via: [(k) => {
    for (let j = 0; j < 3; j++) k.caja(0.86, 0.04, 0.14, MADERA_OSC, { z: -0.33 + j * 0.33, ao: false });
    for (const x of [-0.24, 0.24]) k.caja(0.05, 0.06, 1.0, MADERA_CLARA, { x, y: 0.03, ao: false });
  }, { max: 512, sombra: false }],
  montonCantera: [(k) => piedras(k, k.alto ? 12 : 6, 0.26), { max: 64 }],
  caminoFantasma: [(k) => k.caja(0.9, 0.04, 0.9, 0xd8b878, { ao: false, vari: 0 }), { mat: "fantasma", max: 512, sombra: false }],
  // ------------------------------------------------------------------ 10e: el puesto del mercado
  balanza: [(k) => {
    k.caja(0.3, 0.06, 0.3, PIEDRA, {});
    k.cil(0.03, 0.035, 0.8, MADERA_OSC, { lados: 5 });
    k.bola(0.04, BRONCE, { y: 0.82, det: 0 });
  }, { max: 32 }],
  balanzaBrazo: [(k) => {
    // Pivote en el origen; el brazo a lo largo de Z (se mece con la inclinación) con sus dos platillos colgando.
    k.caja(0.03, 0.03, 0.8, BRONCE, {});
    for (const z of [-0.38, 0.38]) {
      k.caja(0.008, 0.24, 0.008, 0x3a3028, { z, y: -0.24, ao: false });
      k.cil(0.11, 0.08, 0.03, BRONCE, { z, y: -0.27, lados: k.alto ? 8 : 5 });
    }
  }, { max: 32 }],
  puesto: [(k) => {
    k.caja(0.9, 0.42, 0.34, MADERA, { z: 0.2 }); // el mostrador
    for (const [x, z] of [[-0.44, 0.38], [0.44, 0.38], [-0.44, -0.38], [0.44, -0.38]]) k.caja(0.05, 1.05, 0.05, MADERA_OSC, { x, z });
    k.caja(1.04, 0.04, 0.92, TOLDO, { y: 1.05, rx: 0.12, vari: 0.04 }); // el toldo
    for (let j = 0; j < 3; j++) k.caja(0.13, 0.1, 0.06, j % 2 ? TOLDO : TELA, { x: -0.36 + j * 0.36, y: 1.0, z: 0.47, soloAlto: true }); // el fleco
    k.bola(0.1, BARRO, { x: -0.25, y: 0.48, z: 0.2, det: 0 });
    k.caja(0.18, 0.1, 0.14, TELA, { x: 0.2, y: 0.42, z: 0.2 });
  }, { max: 32 }],
  peaje: [(k) => {
    k.cil(0.06, 0.07, 0.9, MADERA_OSC, { x: -0.4, lados: 5 });
    k.caja(0.95, 0.06, 0.06, 0xd8c8a0, { x: 0.05, y: 0.7 });
    for (let j = 0; j < 3; j++) k.caja(0.12, 0.065, 0.065, TOLDO, { x: -0.18 + j * 0.3, y: 0.7, ao: false, vari: 0 });
    k.caja(0.3, 0.3, 0.26, MADERA, { x: -0.4, z: -0.3 }); // el cajón de lo que se cobra
  }, { max: 32 }],
  ceca: [(k) => {
    k.cil(0.16, 0.2, 0.4, MADERA_OSC, { lados: 6 }); // el tronco
    k.caja(0.26, 0.1, 0.14, HIERRO, { y: 0.4 }); // el yunque chico
    for (let j = 0; j < (k.alto ? 5 : 3); j++) k.cil(0.06, 0.06, 0.02, COBRE, { x: 0.32, y: j * 0.022, z: 0.12, lados: k.alto ? 8 : 5 }); // la pila de discos
    k.caja(0.04, 0.04, 0.26, MADERA, { x: -0.05, y: 0.52, z: 0.08, ry: 0.5 }); // el martillo
    k.caja(0.08, 0.06, 0.06, HIERRO, { x: 0.02, y: 0.52, z: 0.2, ry: 0.5 });
  }, { max: 32 }],
});
export const PARTES_EDADES = J.nombres;
const I = J.I;

// ------------------------------------------------------------------ la foto (viaja solo cuando cambia)

export type EdadesVista = EdadesFoto & EdadesPantalla;
let foto: EdadesVista | null = null;
let fotoSnap: unknown = null;
/** La última `Snapshot.edades` (si la foto no la trae, vale la anterior; la galería y las pruebas la traen siempre). */
function edadesDe(f: FotoModelos): EdadesVista | null {
  if (f.snap !== fotoSnap) {
    fotoSnap = f.snap;
    if (f.snap.edades) foto = f.snap.edades;
  }
  return foto;
}

const capas = new Capas();

/** Vehículos: dónde se vio cada uno y hacia dónde va (para que rueden y giren en vez de saltar de casilla). */
interface Paso { x: number; y: number; z: number; tx: number; ty: number; giro: number; vuelta: number; t: number }
const pasos = new Map<number, Paso>();

const dirAgua = (m: Mapa3, x: number, y: number, z: number): [number, number] | null => {
  for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < m.w && ny < m.h && m.tiles[idx(m, nx, ny, z)] === Tile.Water) return [dx, dy];
  }
  return null;
};

/** Lo que tiene un objeto de casilla de las eras (exportada para la galería y las pruebas). */
export function emitirObjetoEdad(emitir: Emitir, tipo: number, x: number, y: number, Y: number, n: number, t: number, alto: boolean, m: Mapa3 | null, z: number, archivo: Int32Array | null): void {
  const X = x + 0.5, Z = y + 0.5;
  const g0 = ruidoCasilla(x, y, 5) * 2 * PI;
  switch (tipo) {
    case OBJ_EDADES.torno:
      emitir(I.torno, X, Y, Z, g0);
      emitir(I.tornoRueda, X, Y, Z, t * 2.2);
      return;
    case OBJ_EDADES.ruedaRota: emitir(I.ruedaRota, X, Y, Z, g0); return;
    case OBJ_EDADES.carbonera: {
      if (n >= 4) return void emitir(I.carboneraAbierta, X, Y, Z, g0);
      emitir(I.carbonera, X, Y, Z, g0);
      const col = HUMO_CARBONERA[Math.max(0, Math.min(3, n))];
      const k = alto ? 4 : 2, espeso = n === 3 ? 1.5 : 1;
      for (let j = 0; j < k; j++) {
        const f = ((t * 0.3 + j / k) % 1);
        emitir(I.humo, X + Math.sin(t * 0.7 + j * 2) * 0.12 * f, Y + 0.5 + f * 1.6, Z + f * 0.25, t * 0.2 + j, (0.5 + f * 1.3) * espeso, col);
      }
      return;
    }
    case OBJ_EDADES.hornoFundir:
      emitir(I.hornoFundir, X, Y, Z, 0);
      if (n > 0) emitir(I.hornoBoca, X, Y, Z, 0, [1, 0.85 + 0.25 * Math.abs(Math.sin(t * 4)), 1]);
      return;
    case OBJ_EDADES.molde: emitir(I.molde, X, Y, Z, g0); return;
    case OBJ_EDADES.fuelle: {
      const s = n > 0 ? 0.6 + 0.4 * Math.abs(Math.sin(t * 3)) : 0.8;
      const s2 = n > 0 ? 0.6 + 0.4 * Math.abs(Math.cos(t * 3)) : 0.8;
      emitir(I.fuelleOdre, X - 0.14, Y, Z, 0, [1, s, 1]);
      emitir(I.fuelleOdre, X + 0.14, Y, Z, 0, [1, s2, 1]);
      return;
    }
    case OBJ_EDADES.escorial: {
      const s = n >= 6 ? 1.35 : n >= 3 ? 1.1 : 0.8;
      emitir(I.escoria, X, Y, Z, g0, s);
      return;
    }
    case OBJ_EDADES.piedraRunica: {
      const g = giroContraPared(m, x, y, z);
      emitir(I.runica, X, Y, Z, g, n === 0 ? 1 : 0.78);
      return;
    }
    case OBJ_EDADES.archivo: {
      const g = giroContraPared(m, x, y, z);
      emitir(I.estante, X, Y, Z, g);
      // Las tablillas paradas en las baldas: crudas, después cocidas y después los libros (4 grados de lleno: hasta 21).
      let cr = n, co = 0, li = 0;
      if (archivo) for (let k = 0; k + 3 < archivo.length; k += 4) if (archivo[k] === idx2(m, x, y, z)) { cr = archivo[k + 1]; co = archivo[k + 2]; li = archivo[k + 3]; }
      const cg = Math.cos(g), sg = Math.sin(g);
      let pos = 0;
      const poner = (p: number) => {
        if (pos >= 21) return;
        const balda = Math.floor(pos / 7), j = pos % 7;
        const lx = -0.33 + j * 0.11, lz = -0.26;
        emitir(p, X + lx * cg + lz * sg, Y + 0.1 + balda * 0.32, Z - lx * sg + lz * cg, g);
        pos++;
      };
      for (let j = 0; j < co; j++) poner(I.tablillaCocida);
      for (let j = 0; j < cr; j++) poner(I.tablillaCruda);
      for (let j = 0; j < li; j++) poner(I.libro);
      return;
    }
  }
}
/** Índice de la casilla para cruzar con `archivo` (la galería pone el nivel 0 con i = y·w + x). */
const idx2 = (m: Mapa3 | null, x: number, y: number, z: number) => (m ? idx(m, x, y, z) : -1);

/** Una máquina de la fuerza (`maquinas`: objeto y % de su red; −1 en obra). Exportada para la galería. */
export function emitirMaquina(emitir: Emitir, obj: number, x: number, y: number, Y: number, pct: number, t: number, m: Mapa3 | null, z: number): void {
  const X = x + 0.5, Z = y + 0.5;
  if (pct < 0) return void emitir(I.andamio, X, Y, Z, ruidoCasilla(x, y, 3) * PI);
  const v = Math.max(0, pct) / 100;
  const g = m ? giroContraPared(m, x, y, z) : 0;
  switch (obj) {
    case OBJ_EDADES.cigonal: {
      emitir(I.cigonalPoste, X - 0.25, Y, Z, 0);
      // La pértiga sube y baja mientras alguien tira hoy; quieta, el balde arriba.
      const a = v > 0 ? 0.35 * Math.sin(t * 1.6) : -0.3;
      // Girada π/2: el balde (+Z local) cae sobre el pozo (+X del mundo).
      return void emitir(I.cigonalPertiga, X - 0.25, Y + 1.1, Z, PI / 2, 1, undefined, undefined, a);
    }
    case OBJ_EDADES.noria:
      emitir(I.noriaBase, X, Y, Z, 0);
      emitir(I.noriaViga, X, Y, Z, t * 0.9 * v);
      return;
    case OBJ_EDADES.ruedaAgua: {
      const d = m ? dirAgua(m, x, y, z) : null;
      const gd = d ? Math.atan2(-d[1], d[0]) : 0;
      const ox = d ? d[0] * 0.55 : 0, oz = d ? d[1] * 0.55 : 0;
      emitir(I.ruedaSoporte, X, Y, Z, gd);
      emitir(I.ruedaAgua, X + ox, Y + 0.4, Z + oz, gd, 1, undefined, undefined, -t * 1.5 * v);
      return;
    }
    case OBJ_EDADES.molino:
      emitir(I.caseta, X, Y, Z, g);
      emitir(I.muelaPiedra, X, Y + 0.86, Z, t * 1.8 * v);
      return;
    case OBJ_EDADES.martinete: {
      emitir(I.martineteBase, X, Y, Z, g);
      const k = v > 0 ? (t * 1.4 * (0.4 + v)) % 1 : 0;
      const a = v > 0 ? (k < 0.75 ? -0.5 * (k / 0.75) : -0.5 * (1 - (k - 0.75) / 0.25)) : 0;
      const cg = Math.cos(g), sg = Math.sin(g);
      emitir(I.martineteMazo, X - 0.2 * sg, Y + 0.62, Z - 0.2 * cg, g, 1, undefined, undefined, a);
      return;
    }
    case OBJ_EDADES.tornillo: {
      emitir(I.tornilloTubo, X, Y, Z, g);
      // La espiral que sube: aros que avanzan por el tubo al ritmo de su red.
      const cg = Math.cos(g), sg = Math.sin(g);
      for (let j = 0; j < 4; j++) {
        const f = (j / 4 + t * 0.4 * v) % 1;
        const lz = -0.5 + f * 1.17, ly = 0.12 + f * 0.565;
        emitir(I.tornilloEspira, X + lz * sg, Y + ly, Z + lz * cg, g, 1, undefined, undefined, PI / 2 - 0.45);
      }
      return;
    }
    case OBJ_EDADES.compuerta: {
      const cg = m && (m.tiles[idx(m, Math.min(m.w - 1, x + 1), y, z)] === Tile.Water || m.tiles[idx(m, Math.max(0, x - 1), y, z)] === Tile.Water) ? PI / 2 : 0;
      emitir(I.compuertaPostes, X, Y, Z, cg);
      emitir(I.compuertaTabla, X, Y + (v > 0 ? 0.3 : 0.0), Z, cg);
      return;
    }
    case OBJ_EDADES.molinoAspas: {
      emitir(I.molinoTorre, X, Y, Z, 0);
      // pct 0 con velas recogidas o sin viento: las aspas desnudas y quietas.
      emitir(v > 0 ? I.aspas : I.aspasDesnudas, X, Y + 1.35, Z + 0.62, -PI / 2, 1, undefined, undefined, -t * 1.6 * v);
      return;
    }
    case OBJ_EDADES.fuelle: {
      const s = v > 0 ? 0.65 + 0.35 * Math.abs(Math.sin(t * 2.5 * v)) : 0.8;
      emitir(I.fuelleGrande, X, Y, Z, g, [1, s, 1]);
      emitir(I.biela, X + 0.2, Y + 0.3 * s, Z, g);
      return;
    }
    case OBJ_EDADES.bomba: {
      emitir(I.bombaCaja, X, Y, Z, g);
      const a = v > 0 ? 0.35 * Math.sin(t * 2.4 * (0.4 + v)) : 0;
      emitir(I.bombaPalanca, X - 0.12 * Math.cos(g), Y + 0.8, Z + 0.12 * Math.sin(g), g, 1, undefined, undefined, a);
      if (v > 0) emitir(I.bombaChorro, X + 0.45 * Math.sin(g), Y + 0.42, Z + 0.45 * Math.cos(g), g, [1, 0.6 + 0.4 * Math.abs(Math.sin(t * 2.4)), 1]);
      return;
    }
  }
}

/** Un tramo de trazo (ejes 0, acueducto 1, presa 2), a lo largo de X o de Z según sus vecinos del mismo trazo. */
export function emitirTrazo(emitir: Emitir, k: number, x: number, y: number, Y: number, hecha: number, agua: number, aLoLargoZ: boolean, t: number): void {
  const X = x + 0.5, Z = y + 0.5;
  const g = aLoLargoZ ? PI / 2 : 0;
  if (!hecha) return void emitir(I.trazoFantasma, X, Y, Z, g, k === 1 ? [1, 4, 1] : k === 2 ? [1, 2, 1] : 1, k === 0 ? 0xc9a46a : k === 1 ? 0x8ec8ff : 0x9a9a9a);
  if (k === 0) {
    emitir(I.ejeCaballete, X, Y, Z, g);
    // El eje centrado en la casilla, a lo largo de X local: gira por la inclinación.
    emitir(I.eje, X, Y + 0.4, Z, g, 1, undefined, undefined, t * 2);
    return;
  }
  if (k === 1) {
    emitir(I.acueducto, X, Y, Z, g);
    if (agua) emitir(I.canalAgua, X, Y, Z, g);
    return;
  }
  emitir(I.presa, X, Y, Z, g);
  // El agua quieta detrás de la presa, en tres alturas (0 baja, 1 media, 2 alta).
  emitir(I.presaAgua, X, Y, Z, g, [1, 0.25 + 0.2 * Math.max(0, Math.min(2, agua)), 1]);
}

/** Un vehículo (índice de VEHICULOS: narria, carro, carro_ligero, carretilla, vagoneta, carro_guerra). Exportada para la galería. */
export function emitirVehiculo(emitir: Emitir, tipo: number, X: number, Y: number, Z: number, giro: number, cargado: boolean, vuelta: number): void {
  const cg = Math.cos(giro), sg = Math.sin(giro);
  const en = (p: number, lx: number, ly: number, lz: number, inc = 0) => emitir(p, X + lx * cg + lz * sg, Y + ly, Z - lx * sg + lz * cg, giro, 1, undefined, undefined, inc);
  switch (tipo) {
    case 0:
      en(I.narria, 0, 0, 0);
      if (cargado) en(I.carga, 0, 0.04, -0.2);
      return;
    case 1: case 2: case 5: {
      en(I.carroCaja, 0, 0, 0);
      const r = tipo === 1 ? I.ruedaMaciza : I.ruedaRayos;
      const ry = tipo === 1 ? 0.22 : 0.25;
      en(r, -0.38, ry, -0.05, vuelta);
      en(r, 0.38, ry, -0.05, vuelta);
      if (tipo === 5) en(I.escudoGuerra, 0, 0, 0);
      else if (cargado) en(I.carga, 0, 0.34, -0.05);
      return;
    }
    case 3:
      en(I.carretilla, 0, 0, 0);
      en(I.ruedaChica, -0.025, 0.12, 0.34, vuelta);
      if (cargado) en(I.carga, 0, 0.28, 0.02);
      return;
    case 4:
      en(I.vagoneta, 0, 0.12, 0);
      for (const lz of [-0.24, 0.24]) {
        en(I.ruedaChica, -0.29, 0.12, lz, vuelta);
        en(I.ruedaChica, 0.24, 0.12, lz, vuelta);
      }
      if (cargado) en(I.carga, 0, 0.45, 0);
      return;
  }
}

/** Un piso de carro (`CaminoTipo`: 1 allanado, 2 tablones, 3 rampa, 4 vía, 8 montón, 9 propuesto). */
export function emitirCamino(emitir: Emitir, tipo: number, x: number, y: number, Y: number, aLoLargoZ: boolean, m: Mapa3 | null, z: number): void {
  const X = x + 0.5, Z = y + 0.5;
  const g = aLoLargoZ ? 0 : PI / 2;
  switch (tipo) {
    case 1: emitir(I.allanado, X, Y + 0.002, Z, 0); return;
    case 2: emitir(I.tablones, X, Y + 0.002, Z, g); return;
    case 3: emitir(I.rampa, X, Y, Z, m ? giroContraPared(m, x, y, z) + PI : 0); return;
    case 4: emitir(I.via, X, Y + 0.004, Z, g); return;
    case 8: emitir(I.montonCantera, X, Y, Z, ruidoCasilla(x, y, 9) * PI); return;
    case 9: emitir(I.caminoFantasma, X, Y + 0.01, Z, 0); return;
  }
}

/** Una cosa del mercado (`OBJ_EDADES` 81 balanza, 82 puesto, 83 peaje, 84 ceca). */
export function emitirMercado(emitir: Emitir, obj: number, x: number, y: number, Y: number, t: number, m: Mapa3 | null, z: number): void {
  const X = x + 0.5, Z = y + 0.5;
  const g = m ? giroContraPared(m, x, y, z) : 0;
  switch (obj) {
    case OBJ_EDADES.balanza:
      emitir(I.balanza, X, Y, Z, g);
      emitir(I.balanzaBrazo, X, Y + 0.84, Z, g, 1, undefined, undefined, 0.08 * Math.sin(t * 1.3 + x));
      return;
    case OBJ_EDADES.puesto: emitir(I.puesto, X, Y, Z, g); return;
    case OBJ_EDADES.peaje: emitir(I.peaje, X, Y, Z, g); return;
    case OBJ_EDADES.ceca: emitir(I.ceca, X, Y, Z, g); return;
  }
}

/** ¿La casilla vecina en X (o en Z) es del mismo trazo o camino? (para orientar ejes, presa, tablones y vías). */
function aLoLargoDeZ(lista: ArrayLike<number>, paso: number, k: number, plano: number, w: number, mismo: (j: number) => boolean): boolean {
  const i = lista[k];
  let enX = false, enZ = false;
  for (let j = 0; j + paso - 1 < lista.length; j += paso) {
    if (j === k || !mismo(j)) continue;
    const d = lista[j] - i;
    if (Math.floor(lista[j] / plano) !== Math.floor(i / plano)) continue;
    if ((d === 1 && (i % w) !== w - 1) || (d === -1 && (i % w) !== 0)) enX = true;
    else if (d === w || d === -w) enZ = true;
    if (enX) return false;
  }
  return enZ;
}

/** Hacia dónde va cada tramo y cada piso (se calcula una vez por foto: la foto viaja solo cuando cambia). */
let orientadaDe: EdadesVista | null = null, orientadaW = 0;
let largoTrazo = new Uint8Array(0), largoCamino = new Uint8Array(0);
function orientar(ed: EdadesVista, w: number, plano: number): void {
  orientadaDe = ed;
  orientadaW = w;
  const tz = ed.trazos, ca = ed.caminos;
  largoTrazo = new Uint8Array(tz ? tz.length >> 2 : 0);
  largoCamino = new Uint8Array(ca ? ca.length >> 1 : 0);
  if (tz) for (let k = 0; k + 3 < tz.length; k += 4) largoTrazo[k >> 2] = aLoLargoDeZ(tz, 4, k, plano, w, (j) => tz[j + 1] === tz[k + 1]) ? 1 : 0;
  if (ca) for (let k = 0; k + 1 < ca.length; k += 2) {
    const t = ca[k + 1];
    largoCamino[k >> 1] = (t === 2 || t === 4) && aLoLargoDeZ(ca, 2, k, plano, w, (j) => ca[j + 1] === t) ? 1 : 0;
  }
}

export const edades: Modelo3D = {
  clave: "edades",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    const t = f.ahora / 1000;
    const alto = f.detalle === "alto";
    const m = f.mapa;
    const ed = edadesDe(f);
    // Los objetos de casilla del nivel que se mira.
    capas.al(f);
    const z = capas.nivel, Y = -z;
    const vi = capas.get("vista");
    const archivo = ed?.archivo ?? null;
    cadaUno(vi, 4, (k) => {
      const tipo = vi![k];
      if (tipo < 60 || tipo > 89) return;
      emitirObjetoEdad(emitir, tipo, vi![k + 1], vi![k + 2], Y, vi![k + 3], t, alto, m, z, archivo);
    });
    if (!ed) return;
    const w = f.snap.w || m.w, h = f.snap.h || m.h, plano = w * h;
    const ver = (i: number) => {
      const zz = Math.floor(i / plano);
      return zz >= f.corte && zz <= f.hasta ? zz : -1;
    };
    const ma = ed.maquinas;
    if (ma) for (let k = 0; k + 2 < ma.length; k += 3) {
      const zz = ver(ma[k]);
      if (zz < 0) continue;
      const r = ma[k] % plano;
      emitirMaquina(emitir, ma[k + 1], r % w, Math.floor(r / w), -zz, ma[k + 2], t, m, zz);
    }
    if (ed !== orientadaDe || w !== orientadaW) orientar(ed, w, plano);
    const tz = ed.trazos;
    if (tz) for (let k = 0; k + 3 < tz.length; k += 4) {
      const zz = ver(tz[k]);
      if (zz < 0) continue;
      const r = tz[k] % plano, kk = tz[k + 1];
      const largoZ = largoTrazo[k >> 2] === 1;
      emitirTrazo(emitir, kk, r % w, Math.floor(r / w), -zz, tz[k + 2], tz[k + 3], largoZ, t);
    }
    const ca = ed.caminos;
    if (ca) for (let k = 0; k + 1 < ca.length; k += 2) {
      const zz = ver(ca[k]);
      if (zz < 0) continue;
      const r = ca[k] % plano, tipo = ca[k + 1];
      const largoZ = largoCamino[k >> 1] === 1;
      emitirCamino(emitir, tipo, r % w, Math.floor(r / w), -zz, largoZ, m, zz);
    }
    const ve = ed.vehiculos;
    if (ve) {
      for (let k = 0; k + 3 < ve.length; k += 4) {
        const id = ve[k], i = ve[k + 2], zz = Math.floor(i / plano);
        const r = i % plano, x = r % w, y = Math.floor(r / w);
        let p = pasos.get(id);
        if (!p) pasos.set(id, (p = { x, y, z: zz, tx: x, ty: y, giro: ruidoCasilla(id, 1, 1) * 2 * PI, vuelta: 0, t }));
        if (p.tx !== x || p.ty !== y || p.z !== zz) {
          if (p.z !== zz) { p.x = x; p.y = y; }
          p.tx = x; p.ty = y; p.z = zz;
        }
        // Rueda hacia su casilla (unas 3 casillas por segundo) y gira hacia donde va.
        const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
        const dt = Math.max(0, Math.min(0.1, t - p.t));
        p.t = t;
        if (d > 2.5) { p.x = p.tx; p.y = p.ty; } // un salto largo (cargó la partida, cambió de nivel): sin deslizarse
        else if (d > 0.01) {
          const s = Math.min(d, dt * 3);
          p.x += (dx / d) * s; p.y += (dy / d) * s;
          p.giro = Math.atan2(dx, dy);
          p.vuelta += s / 0.22;
        }
        if (zz < f.corte || zz > f.hasta) continue;
        emitirVehiculo(emitir, ve[k + 1], p.x + 0.5, -zz, p.y + 0.5, p.giro, ve[k + 3] === 1, p.vuelta);
      }
      if (pasos.size > 256) pasos.clear();
    }
    const me = ed.mercado;
    if (me) for (let k = 0; k + 1 < me.length; k += 2) {
      const zz = ver(me[k]);
      if (zz < 0) continue;
      const r = me[k] % plano;
      emitirMercado(emitir, me[k + 1], r % w, Math.floor(r / w), -zz, t, m, zz);
    }
  },
  luces(f, luz) {
    // El horno que funde da luz (como una hoguera chica).
    capas.al(f);
    const vi = capas.get("vista"), Y = -capas.nivel;
    cadaUno(vi, 4, (k) => {
      if (vi![k] === OBJ_EDADES.hornoFundir && vi![k + 3] > 0) luz(vi![k + 1] + 0.5, Y + 0.6, vi![k + 2] + 0.9, 4, 0.7);
    });
  },
};

// Las poses de las manos (soplar, palear, martillar, empujar) las dibuja colono.ts con lo que trae la última foto.
fuenteEdad((f, poses) => {
  const p = edadesDe(f)?.poses;
  if (p) for (let k = 0; k + 1 < p.length; k += 2) poses.set(p[k], p[k + 1]);
});
