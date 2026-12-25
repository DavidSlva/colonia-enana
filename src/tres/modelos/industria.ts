/**
 * Vista 3D, modelos: LO DE LAS ERAS 7 A 9 que ya existe en el núcleo (fase 11, tramo 11j; "Ficha 11j · Vista 3D y
 * pantalla de las eras 7 a 9" de docs/diseno.md). Lee dos fuentes:
 *  - la capa `vista` de siempre (de a cuatro: tipo, x, y, n), los objetos `OBJ_INDUSTRIA` que ponen los tramos: 90 a 96
 *    (11a; n 0 quieta, 1 trabaja, 2 silba o tiembla, 3 rota), 100 a 104 (11c; n encendida) y 112 a 117 (11g; n de
 *    `Sellado.nObjeto`);
 *  - `Snapshot.industria` (IndustriaFoto + IndustriaPantalla, viaja solo cuando cambia: se guarda la última): la presión
 *    de las calderas, lo que está en obra, la línea de vapor, el velo de humo, la chimenea alta, el filtro, la jaula,
 *    las cuencas turbias, los barrios oscuros, las obras de barrio (105 a 107), la estación, el telégrafo y la boca del
 *    túnel (108 a 110) y, con la lente de la ciudad abierta, el piso de cada barrio teñido con su uso. Las poses de las
 *    manos (`poses`) las dibuja colono.ts.
 * El mojón de la ciudad tomada (111) solo va en la galería: la ciudad tomada no está en el mapa local.
 */
import type { Emitir, FotoModelos, Mapa3, Modelo3D } from "./api";
import { Capas, cadaUno, giroContraPared, idx, juego, ruidoCasilla } from "./comun";
import type { Forja } from "./geo";
import { Tile } from "../../core/map";
import { OBJ_INDUSTRIA as O } from "../../core/industria/api";
import type { IndustriaFoto } from "../../core/industria/api";
import type { IndustriaPantalla } from "../../core/protocol";
import { fuenteEdad } from "./colono";

const PI = Math.PI;
const LADRILLO = 0xa4503a, LADRILLO_OSC = 0x6e3426, HIERRO = 0x4e535c, HIERRO_CLARO = 0x7a808a, HIERRO_OSC = 0x30333a;
const COBRE = 0xc4673a, LATON = 0xc8a248, MADERA = 0x9a6a3a, MADERA_OSC = 0x5e3e20, PIEDRA = 0x8c867c, PIEDRA_OSC = 0x5e5a54;
const VIDRIO = 0xbfe0e8, ARENA = 0xd8c08a, GRAVA = 0x8a8278, AGUA = 0x4a8ec8, TELA = 0xd8cfb4, PIZARRA = 0x2e3a34;
/** Colores del uso de cada barrio con la lente (`USOS_BARRIO`: vivienda, talleres, almacenes, fábricas, mixto). */
export const COLOR_USO = [0x6a8fc0, 0xa0784a, 0xb0a060, 0x8a5a5a, 0x8aa070] as const;
/** Humo del velo (gris claro → casi negro desde 60, cielo negro). */
export const colorVelo = (h: number) => (h >= 60 ? 0x4a4744 : h >= 40 ? 0x7a7672 : 0xa8a49e);
/** Tanque de cultivo: algas, hongos, peces; enfermo (n ≥ 4). */
const CULTIVO = [0x3e8a3a, 0xc8b490, 0x3a6aa8] as const, ENFERMO = 0x6e5a36;

/** El andamio de lo que está en obra. */
function andamio(k: Forja): void {
  for (const [x, z] of [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]]) k.caja(0.05, 1.0, 0.05, MADERA_OSC, { x, z });
  for (const y of [0.35, 0.8]) {
    k.caja(0.82, 0.04, 0.05, MADERA, { y, z: 0.38 });
    k.caja(0.82, 0.04, 0.05, MADERA, { y, z: -0.38, soloAlto: true });
    k.caja(0.05, 0.04, 0.82, MADERA, { y, x: 0.38 });
  }
  k.caja(0.86, 0.04, 0.3, MADERA, { y: 0.8, rx: 0.02 });
}

function fabrica(k: Forja): void {
  k.caja(1.2, 0.7, 0.9, LADRILLO, {});
  for (let j = 0; j < 3; j++) k.caja(0.4, 0.3, 0.92, 0x5a4a44, { x: -0.4 + j * 0.4, y: 0.7, rz: 0.6, s: [1, 1, 1] }); // dientes de sierra
  for (let j = 0; j < 3; j++) k.caja(0.04, 0.24, 0.9, VIDRIO, { x: -0.52 + j * 0.4, y: 0.72, ao: false, soloAlto: true });
  k.cil(0.09, 0.11, 0.9, LADRILLO_OSC, { x: 0.45, z: -0.3, y: 0.6 });
  k.caja(0.28, 0.42, 0.04, MADERA_OSC, { z: 0.46, ao: false });
}
function fuente(k: Forja): void {
  k.cil(0.42, 0.46, 0.28, PIEDRA, { lados: k.alto ? 12 : 7 });
  k.cil(0.36, 0.36, 0.02, AGUA, { y: 0.26, lados: k.alto ? 12 : 7, ao: false, vari: 0 });
  k.cil(0.07, 0.09, 0.7, PIEDRA_OSC, { y: 0.2 });
  k.bola(0.1, PIEDRA, { y: 0.92, det: 0 });
  k.caja(0.03, 0.03, 0.18, HIERRO, { y: 0.78, z: 0.1 });
}
function escuela(k: Forja): void {
  k.caja(0.9, 0.55, 0.8, 0xc8b48a, {});
  k.cono(0.72, 0.36, 0x7a3a2a, { y: 0.55, lados: 4, ry: PI / 4 });
  k.caja(0.12, 0.2, 0.12, MADERA_OSC, { y: 0.88 }); // la espadaña
  k.bola(0.06, LATON, { y: 0.98, det: 0 });
  k.caja(0.4, 0.28, 0.03, PIZARRA, { y: 0.15, z: 0.42, ao: false }); // la pizarra
  k.caja(0.2, 0.36, 0.03, MADERA_OSC, { x: 0.28, z: 0.41, ao: false });
}

const J = juego(91, 32, {
  // ------------------------------------------------------------------ 11a: vapor
  calderaHogar: [(k) => {
    k.caja(1.0, 0.32, 0.62, LADRILLO, {});
    k.caja(0.26, 0.18, 0.04, 0x1a0e08, { z: 0.31, y: 0.05, ao: false });
  }],
  calderaCuerpo: [(k) => {
    k.cil(0.28, 0.28, 0.92, HIERRO, { rz: PI / 2, x: 0.46, y: 0.6, lados: k.alto ? 12 : 7 });
    for (const x of [-0.3, 0, 0.3]) k.cil(0.295, 0.295, 0.04, HIERRO_OSC, { rz: PI / 2, x: x + 0.02, y: 0.6, lados: k.alto ? 12 : 7, soloAlto: x !== 0 });
    k.cil(0.04, 0.05, 0.16, LATON, { y: 0.86, x: 0.2 }); // la válvula
    k.bola(0.05, LATON, { y: 1.04, x: 0.2, det: 0 });
    k.cil(0.025, 0.025, 0.2, HIERRO_OSC, { y: 0.86, x: -0.2 }); // el caño del reloj
    k.cil(0.1, 0.1, 0.03, TELA, { y: 1.05, x: -0.2, lados: k.alto ? 10 : 6 }); // el reloj de la presión (mira arriba)
    k.cil(0.04, 0.05, 0.5, HIERRO_OSC, { x: -0.38, y: 0.8, soloAlto: true }); // la chimenea chica
  }],
  calderaBoca: [(k) => k.caja(0.22, 0.14, 0.02, 0xff8a2a, { z: 0.33, y: 0.07, ao: false, vari: 0 }), { mat: "brillo", sombra: false }],
  aguja: [(k) => k.caja(0.012, 0.01, 0.085, 0xb02a1a, { z: 0.035, ao: false, vari: 0 }), { sombra: false }],
  grieta: [(k) => {
    k.caja(0.06, 0.5, 0.3, 0x140c08, { rz: 0.3, y: 0.38, z: 0.1, ao: false });
    for (let j = 0; j < 3; j++) k.caja(0.14, 0.03, 0.1, HIERRO_OSC, { x: 0.5 + j * 0.1, y: 0.02, z: 0.3 - j * 0.2, ry: j });
  }],
  vapor: [(k) => k.bola(0.16, 0xffffff, { det: k.alto ? 1 : 0, ao: false, vari: 0.1 }), { mat: "humo", colorPorInstancia: true, sombra: false, max: 256 }],
  balancinTorre: [(k) => {
    k.caja(0.42, 1.25, 0.42, LADRILLO, { x: -0.2 });
    k.caja(0.5, 0.06, 0.5, PIEDRA_OSC, { x: -0.2, y: 1.25 });
    k.cil(0.18, 0.2, 0.18, PIEDRA, { x: 0.45, lados: k.alto ? 8 : 6 }); // la boca del pozo
  }],
  balancinViga: [(k) => {
    // Pivote en el origen; la viga a lo largo de Z (cabecea con `inclina`) con la cabeza de arco sobre el pozo (+Z).
    k.caja(0.1, 0.08, 1.4, MADERA_OSC, { z: 0.1 });
    k.cil(0.16, 0.16, 0.1, HIERRO, { rz: PI / 2, z: 0.76, x: -0.05, lados: k.alto ? 8 : 5, soloAlto: true });
  }],
  hornoCoque: [(k) => {
    k.globo(0.5, LADRILLO, { s: [1, 0.75, 1], hasta: PI / 2, u: k.alto ? 12 : 7, v: k.alto ? 5 : 3 });
    k.caja(0.24, 0.24, 0.12, 0x1a0e08, { z: 0.44, ao: false });
    k.cil(0.06, 0.07, 0.14, LADRILLO_OSC, { y: 0.36 });
  }],
  hornoCoqueBoca: [(k) => k.caja(0.2, 0.18, 0.02, 0xff7a20, { z: 0.5, y: 0.02, ao: false, vari: 0 }), { mat: "brillo", sombra: false }],
  tornoCastillete: [(k) => {
    for (const z of [-0.3, 0.3]) {
      k.caja(0.07, 1.6, 0.07, MADERA_OSC, { x: -0.3, z, rz: -0.18 });
      k.caja(0.07, 1.6, 0.07, MADERA_OSC, { x: 0.3, z, rz: 0.18 });
    }
    k.caja(0.1, 0.08, 0.7, MADERA, { y: 1.55 });
    k.caja(0.5, 0.06, 0.5, HIERRO_OSC, {}); // la boca del pozo
  }],
  tornoPolea: [(k) => {
    k.aro(0.3, 0.03, HIERRO, { rz: PI / 2, lados: k.alto ? 12 : 7 });
    for (let j = 0; j < (k.alto ? 4 : 2); j++) k.caja(0.03, 0.58, 0.03, HIERRO_OSC, { y: -0.29, rx: (j * PI) / (k.alto ? 4 : 2), ao: false });
  }],
  cable: [(k) => k.caja(0.015, 1.6, 0.015, 0x2a2622, { y: -1.6, ao: false }), { sombra: false }],
  granRuedaPilar: [(k) => {
    for (const z of [-0.45, 0.45]) k.caja(0.22, 1.1, 0.22, PIEDRA, { z });
    k.cil(0.07, 0.07, 1.1, HIERRO_OSC, { rx: PI / 2, y: 1.05, z: -0.55, lados: 6 });
  }],
  granRueda: [(k) => {
    const l = k.alto ? 16 : 10;
    for (const x of [-0.2, 0.2]) k.aro(0.95, 0.04, HIERRO, { rz: PI / 2, x, lados: l });
    const n = k.alto ? 12 : 8;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * 2 * PI;
      k.caja(0.46, 0.22, 0.04, MADERA, { y: Math.sin(a) * 0.92 - 0.11, z: Math.cos(a) * 0.92, rx: -a });
      if (j % 2 === 0 || k.alto) k.caja(0.03, 0.9, 0.03, HIERRO_OSC, { y: -0.45, rx: a, ao: false });
    }
  }, { max: 16 }],
  bocaAro: [(k) => {
    k.cil(0.42, 0.48, 0.22, PIEDRA_OSC, { lados: k.alto ? 10 : 7 });
    k.cil(0.3, 0.3, 0.02, 0x2a1e18, { y: 0.21, ao: false, vari: 0 });
  }],
  bocaTapa: [(k) => {
    k.cil(0.34, 0.34, 0.05, HIERRO, { y: 0.22, lados: k.alto ? 10 : 7 });
    k.caja(0.3, 0.06, 0.05, HIERRO_OSC, { y: 0.27 });
  }],
  maquinaCil: [(k) => {
    k.caja(1.0, 0.18, 0.5, PIEDRA_OSC, {});
    k.cil(0.16, 0.16, 0.5, HIERRO, { rz: PI / 2, x: -0.05, y: 0.36, lados: k.alto ? 10 : 6 });
    k.caja(0.4, 0.04, 0.04, HIERRO_CLARO, { x: 0.15, y: 0.36 }); // el vástago
    k.caja(0.08, 0.4, 0.08, HIERRO_OSC, { x: 0.38, y: 0.18, z: -0.18 });
  }],
  volante: [(k) => {
    k.aro(0.42, 0.05, HIERRO_OSC, { rz: PI / 2, lados: k.alto ? 14 : 8 });
    for (let j = 0; j < (k.alto ? 6 : 4); j++) k.caja(0.03, 0.82, 0.03, HIERRO, { y: -0.41, rx: (j * PI) / (k.alto ? 6 : 4), ao: false });
    k.cil(0.06, 0.06, 0.16, HIERRO, { rz: PI / 2, x: 0.08, lados: 6 });
  }],
  tubo: [(k) => {
    k.cil(0.06, 0.06, 1.0, HIERRO, { rz: PI / 2, x: 0.5, y: 0.32, lados: k.alto ? 7 : 5 });
    k.caja(0.05, 0.32, 0.05, HIERRO_OSC, {});
    k.caja(0.04, 0.04, 0.04, LATON, { y: 0.32, x: 0.48, soloAlto: true });
  }, { max: 256 }],
  tuboFantasma: [(k) => k.cil(0.06, 0.06, 1.0, 0xc8d0d8, { rz: PI / 2, x: 0.5, y: 0.32, lados: 5, ao: false }), { mat: "fantasma", sombra: false, max: 256 }],
  andamio: [andamio, { max: 64 }],
  // ------------------------------------------------------------------ 11b: humo y agua sucia
  chimeneaAlta: [(k) => {
    k.torno([[0.3, 0], [0.26, 1.2], [0.2, 2.6], [0.22, 2.75], [0.2, 2.8]], LADRILLO, { lados: k.alto ? 10 : 6 });
    k.cil(0.36, 0.38, 0.2, PIEDRA_OSC, { lados: k.alto ? 10 : 6 });
    for (const y of [0.9, 1.8]) k.cil(0.27 - y * 0.03, 0.27 - y * 0.03, 0.06, LADRILLO_OSC, { y, lados: k.alto ? 10 : 6, soloAlto: true });
  }],
  chimeneaObra: [(k) => {
    k.torno([[0.3, 0], [0.26, 1.2]], LADRILLO, { lados: k.alto ? 10 : 6 });
    andamio(k);
  }],
  filtro: [(k) => {
    k.cil(0.32, 0.28, 0.5, MADERA, { lados: k.alto ? 10 : 7 });
    for (const y of [0.1, 0.25, 0.4]) k.cil(0.33, 0.33, 0.03, MADERA_OSC, { y, lados: k.alto ? 10 : 7, soloAlto: y !== 0.25 });
    k.cil(0.29, 0.29, 0.03, ARENA, { y: 0.48, lados: k.alto ? 10 : 7, ao: false });
    k.cil(0.04, 0.04, 0.2, MADERA_OSC, { rx: PI / 2, y: 0.08, z: 0.3, lados: 5 });
    k.cil(0.15, 0.13, 0.08, GRAVA, { z: 0.5, lados: 6, soloAlto: true }); // el balde que recibe
  }],
  jaula: [(k) => {
    k.cil(0.025, 0.03, 0.9, MADERA_OSC, { lados: 5 });
    k.cil(0.14, 0.14, 0.02, LATON, { y: 0.9, lados: k.alto ? 10 : 6 });
    for (let j = 0; j < (k.alto ? 8 : 5); j++) {
      const a = (j / (k.alto ? 8 : 5)) * 2 * PI;
      k.caja(0.01, 0.26, 0.01, LATON, { y: 0.9, x: Math.cos(a) * 0.13, z: Math.sin(a) * 0.13, ao: false, vari: 0 });
    }
    k.cono(0.15, 0.1, LATON, { y: 1.16, lados: k.alto ? 10 : 6 });
  }],
  pajaro: [(k) => {
    k.bola(0.045, 0xffffff, { det: 0, s: [1, 0.9, 1.3] });
    k.cono(0.015, 0.04, 0xe09030, { rx: PI / 2, z: 0.06, lados: 4, ao: false });
  }, { colorPorInstancia: true, sombra: false }],
  velo: [(k) => k.caja(1, 0.04, 1, 0xffffff, { ao: false, vari: 0 }), { mat: "velo", colorPorInstancia: true, sombra: false, max: 64 }],
  humoAlto: [(k) => k.bola(0.3, 0xffffff, { det: k.alto ? 1 : 0, ao: false, vari: 0.12 }), { mat: "humo", colorPorInstancia: true, sombra: false, max: 128 }],
  turbia: [(k) => k.cil(0.5, 0.5, 0.01, 0xffffff, { lados: k.alto ? 9 : 6, ao: false, vari: 0.15 }), { mat: "tenue", colorPorInstancia: true, sombra: false, max: 128 }],
  // ------------------------------------------------------------------ 11c: rayo
  dinamoBase: [(k) => {
    k.caja(0.7, 0.16, 0.5, PIEDRA_OSC, {});
    for (const x of [-0.3, 0.3]) k.caja(0.06, 0.32, 0.4, HIERRO_OSC, { x, y: 0.16 });
    k.caja(0.04, 0.5, 0.06, 0x2a2622, { x: 0.36, y: 0.2, z: 0.24, rz: -0.6, ao: false }); // la correa
  }],
  dinamoTambor: [(k) => {
    k.cil(0.18, 0.18, 0.56, HIERRO, { rz: PI / 2, x: 0.28, lados: k.alto ? 10 : 6 });
    for (const x of [-0.16, 0, 0.16]) k.cil(0.195, 0.195, 0.08, COBRE, { rz: PI / 2, x: x + 0.04, lados: k.alto ? 10 : 6, soloAlto: x !== 0 });
    k.caja(0.04, 0.38, 0.04, HIERRO_CLARO, { y: -0.19, ao: false }); // la raya que deja ver que gira
  }],
  chispa: [(k) => k.punta(0.05, 0x9ad8ff, { ao: false, vari: 0 }), { mat: "brillo", sombra: false }],
  jarras: [(k) => {
    k.caja(0.86, 0.06, 0.36, MADERA_OSC, {});
    for (let j = 0; j < 4; j++) {
      k.torno([[0.08, 0.06], [0.1, 0.2], [0.07, 0.36], [0.05, 0.4]], 0x9a8a6a, { x: -0.3 + j * 0.2, lados: k.alto ? 8 : 5 });
      k.cil(0.055, 0.055, 0.04, COBRE, { x: -0.3 + j * 0.2, y: 0.4, lados: 5 });
    }
    k.caja(0.66, 0.015, 0.015, COBRE, { y: 0.47, ao: false });
  }],
  jarrasBrillo: [(k) => { for (let j = 0; j < 4; j++) k.bola(0.03, 0x9ad8ff, { x: -0.3 + j * 0.2, y: 0.46, det: 0, ao: false, vari: 0 }); }, { mat: "brilloSuave", sombra: false }],
  casetaRayo: [(k) => {
    k.caja(0.7, 0.62, 0.62, LADRILLO, {});
    k.caja(0.8, 0.06, 0.72, PIEDRA_OSC, { y: 0.62 });
    for (const x of [-0.22, 0, 0.22]) {
      k.cil(0.015, 0.015, 0.22, HIERRO_OSC, { x, y: 0.68, lados: 4 });
      k.cil(0.035, 0.035, 0.05, 0xe8e4d8, { x, y: 0.88, lados: 5 }); // aisladores
    }
    k.caja(0.22, 0.36, 0.03, MADERA_OSC, { z: 0.32, ao: false });
    k.caja(0.05, 0.05, 0.12, HIERRO_OSC, { y: 0.5, z: 0.36 });
  }],
  farol: [(k) => k.bola(0.06, 0xfff2b0, { y: 0.47, z: 0.42, det: 0, ao: false, vari: 0 }), { mat: "brillo", sombra: false }],
  farolApagado: [(k) => k.bola(0.06, 0x5a5e66, { y: 0.47, z: 0.42, det: 0, ao: false }), { sombra: false }],
  lamparaPoste: [(k) => {
    k.cil(0.03, 0.045, 1.2, HIERRO_OSC, { lados: 5 });
    k.cil(0.1, 0.12, 0.06, HIERRO_OSC, { lados: 6 });
    k.cono(0.1, 0.06, HIERRO_OSC, { y: 1.38, lados: 6 });
  }, { max: 64 }],
  lamparaGlobo: [(k) => k.bola(0.1, 0xfffbea, { y: 1.28, det: k.alto ? 1 : 0, ao: false, vari: 0 }), { mat: "brillo", sombra: false, max: 64 }],
  lamparaApagada: [(k) => k.bola(0.1, 0x6a7078, { y: 1.28, det: 0, ao: false }), { sombra: false, max: 64 }],
  ventiladorMarco: [(k) => {
    for (const z of [-0.06, 0.06]) k.aro(0.34, 0.025, HIERRO_OSC, { rz: PI / 2, y: 0.4, z, lados: k.alto ? 10 : 6, soloAlto: z > 0 });
    k.caja(0.06, 0.4, 0.3, HIERRO_OSC, {});
  }],
  ventiladorAspas: [(k) => {
    for (let j = 0; j < 4; j++) k.caja(0.02, 0.28, 0.11, HIERRO_CLARO, { y: 0.02, rx: (j * PI) / 2, ao: false });
    k.cil(0.05, 0.05, 0.06, HIERRO, { rz: PI / 2, x: 0.03, lados: 5 });
  }],
  oscuro: [(k) => k.caja(1, 0.02, 1, 0xffffff, { ao: false, vari: 0 }), { mat: "tenue", colorPorInstancia: true, sombra: false, max: 64 }],
  // ------------------------------------------------------------------ 11d: barrios
  fabrica: [fabrica],
  fabricaFantasma: [fabrica, { mat: "fantasma", sombra: false }],
  fuente: [fuente],
  fuenteFantasma: [fuente, { mat: "fantasma", sombra: false }],
  escuela: [escuela],
  escuelaFantasma: [escuela, { mat: "fantasma", sombra: false }],
  lente: [(k) => k.caja(1, 0.015, 1, 0xffffff, { ao: false, vari: 0 }), { mat: "tenue", colorPorInstancia: true, sombra: false, max: 64 }],
  falta: [(k) => {
    k.cil(0.03, 0.03, 0.9, 0xe8e0d0, { lados: 4 });
    k.caja(0.24, 0.16, 0.02, 0xc03a2a, { x: 0.12, y: 0.72, ao: false, vari: 0 });
  }, { max: 64 }],
  // ------------------------------------------------------------------ 11e: tren
  estacion: [(k) => {
    k.caja(1.6, 0.22, 0.7, PIEDRA, {});
    for (const x of [-0.65, 0, 0.65]) k.caja(0.06, 1.1, 0.06, HIERRO_OSC, { x, y: 0.22, z: -0.2 });
    k.caja(1.7, 0.05, 0.7, 0x6a3a2a, { y: 1.32, z: 0.0, rx: -0.12 });
    k.caja(0.6, 0.2, 0.03, 0xe8d8a8, { y: 1.0, z: -0.18, ao: false }); // el cartel
    k.caja(0.5, 0.12, 0.16, MADERA, { y: 0.22, z: -0.1, x: 0.3, soloAlto: true }); // el banco
  }, { max: 8 }],
  telegrafo: [(k) => {
    k.cil(0.04, 0.05, 1.6, MADERA_OSC, { lados: 5 });
    k.caja(0.7, 0.06, 0.06, MADERA, { y: 1.45 });
    for (const x of [-0.3, 0.3]) k.cil(0.03, 0.03, 0.06, 0xe8e4d8, { x, y: 1.51, lados: 5 });
    for (const x of [-0.3, 0.3]) k.caja(0.01, 0.01, 1.0, 0x2a2622, { x, y: 1.55, ao: false, soloAlto: true }); // el hilo
    k.caja(0.3, 0.36, 0.22, MADERA, { x: 0.32, z: 0.2 }); // la caja de la llave
    k.caja(0.12, 0.03, 0.05, LATON, { x: 0.32, z: 0.2, y: 0.36 });
  }, { max: 8 }],
  bocaTunel: [(k) => {
    for (const x of [-0.55, 0.55]) k.caja(0.3, 1.1, 0.5, PIEDRA, { x });
    k.cil(0.85, 0.85, 0.5, PIEDRA, { rx: PI / 2, y: 1.0, z: -0.25, lados: k.alto ? 10 : 6 });
    k.caja(0.8, 1.0, 0.04, 0x141210, { z: 0.0, y: 0.0, ao: false });
    for (const x of [-0.22, 0.22]) k.caja(0.05, 0.04, 1.0, HIERRO_CLARO, { x, z: 0.5, ao: false });
    for (let j = 0; j < 3; j++) k.caja(0.7, 0.03, 0.08, MADERA_OSC, { z: 0.2 + j * 0.3, ao: false, soloAlto: j !== 1 });
  }, { max: 8 }],
  locomotora: [(k) => {
    k.caja(0.5, 0.12, 1.1, HIERRO_OSC, { y: 0.12 });
    k.cil(0.2, 0.2, 0.7, 0x2a3a30, { rx: PI / 2, y: 0.44, z: 0.0, lados: k.alto ? 10 : 6 });
    k.caja(0.48, 0.5, 0.36, 0x3a2a22, { y: 0.24, z: -0.5 }); // la cabina
    k.caja(0.54, 0.04, 0.42, HIERRO_OSC, { y: 0.74, z: -0.5 });
    k.cil(0.06, 0.08, 0.26, HIERRO_OSC, { y: 0.6, z: 0.5 }); // la chimenea
    for (const z of [-0.35, 0.05, 0.4]) for (const x of [-0.27, 0.27]) k.cil(0.12, 0.12, 0.05, HIERRO, { rz: PI / 2, x: x + (x > 0 ? 0.025 : 0.025), y: 0.12, z, lados: k.alto ? 8 : 5, soloAlto: z === 0.05 });
  }, { max: 8 }],
  vagon: [(k) => {
    k.caja(0.5, 0.12, 0.9, HIERRO_OSC, { y: 0.12 });
    k.caja(0.5, 0.4, 0.86, MADERA, { y: 0.24 });
    for (const z of [-0.3, 0.3]) for (const x of [-0.27, 0.27]) k.cil(0.1, 0.1, 0.05, HIERRO, { rz: PI / 2, x: x + 0.025, y: 0.1, z, lados: 5 });
  }, { max: 8 }],
  // ------------------------------------------------------------------ 11f: el mojón
  mojon: [(k) => {
    k.caja(0.5, 0.55, 0.32, 0x8a8478, { rz: 0.03 });
    k.cono(0.28, 0.15, 0x8a8478, { y: 0.55, lados: 4, ry: PI / 4, s: [1, 1, 0.6] });
    k.caja(0.16, 0.16, 0.01, 0x3a2a20, { y: 0.24, z: 0.162, ry: 0, ao: false, vari: 0 }); // la marca
    k.caja(0.04, 0.24, 0.01, 0x3a2a20, { y: 0.2, z: 0.163, rz: 0.8, ao: false, vari: 0, soloAlto: true });
  }, { max: 8 }],
  // ------------------------------------------------------------------ 11g: estrellas profundas
  tanqueAgua: [(k) => {
    k.cil(0.36, 0.36, 1.3, HIERRO, { lados: k.alto ? 12 : 7 });
    for (const y of [0.3, 0.9]) k.cil(0.375, 0.375, 0.05, HIERRO_OSC, { y, lados: k.alto ? 12 : 7, soloAlto: y > 0.5 });
    k.caja(0.14, 1.0, 0.03, VIDRIO, { y: 0.15, z: 0.36, ao: false }); // la ventana del nivel
    k.cono(0.38, 0.14, HIERRO_OSC, { y: 1.3, lados: k.alto ? 12 : 7 });
  }],
  tanqueNivel: [(k) => k.caja(0.1, 1.0, 0.02, AGUA, { z: 0.38, ao: false, vari: 0 }), { sombra: false }],
  tanqueVidrio: [(k) => {
    k.caja(0.9, 0.12, 0.6, PIEDRA_OSC, {});
    for (const [x, z] of [[-0.43, -0.28], [0.43, -0.28], [-0.43, 0.28], [0.43, 0.28]]) k.caja(0.04, 0.6, 0.04, LATON, { x, z, y: 0.12 });
    k.caja(0.9, 0.04, 0.6, LATON, { y: 0.72, soloAlto: true });
  }],
  tanqueAguaVidrio: [(k) => k.caja(0.84, 0.5, 0.54, 0xd8f0f4, { y: 0.12, ao: false, vari: 0 }), { mat: "agua", sombra: false }],
  tanqueDentro: [(k) => {
    for (let j = 0; j < (k.alto ? 6 : 3); j++) k.caja(0.1, 0.3 + (j % 3) * 0.08, 0.06, 0xffffff, { x: -0.3 + j * 0.12, z: (j % 2) * 0.16 - 0.08, y: 0.12, ao: false });
  }, { colorPorInstancia: true, sombra: false }],
  pez: [(k) => {
    k.bola(0.04, 0xe0a040, { det: 0, s: [1.6, 0.8, 0.6] });
    k.cono(0.03, 0.04, 0xe0a040, { rz: PI / 2, x: -0.08, lados: 3, ao: false });
  }, { sombra: false, max: 128 }],
  plantaCaja: [(k) => {
    k.caja(0.86, 0.8, 0.6, HIERRO_CLARO, {});
    k.caja(0.6, 0.5, 0.02, 0x3e7a3a, { y: 0.15, x: 0.0, z: -0.31, ao: false }); // la placa de hojas
    for (const x of [-0.3, 0.3]) k.cil(0.04, 0.04, 0.5, HIERRO_OSC, { x, y: 0.8, lados: 5 });
    k.aro(0.24, 0.025, HIERRO_OSC, { rx: PI / 2, y: 0.42, z: 0.31, lados: k.alto ? 10 : 6 });
  }],
  plantaAspas: [(k) => { for (let j = 0; j < 3; j++) k.caja(0.02, 0.2, 0.06, HIERRO, { rx: (j * 2 * PI) / 3, ao: false }); }],
  luzEstado: [(k) => k.bola(0.05, 0xffffff, { det: 0, ao: false, vari: 0 }), { mat: "brillo", colorPorInstancia: true, sombra: false, max: 64 }],
  puertaMarco: [(k) => {
    for (const x of [-0.42, 0.42]) k.caja(0.14, 1.0, 0.24, HIERRO_OSC, { x });
    k.caja(0.98, 0.16, 0.24, HIERRO_OSC, { y: 1.0 });
    k.caja(0.16, 0.06, 0.1, HIERRO, { y: 1.16 });
  }],
  puertaHoja: [(k) => {
    // Pivote en la bisagra (−X); la hoja redonda hacia +X.
    k.cil(0.36, 0.36, 0.08, HIERRO, { rx: PI / 2, x: 0.36, y: 0.5, z: -0.04, lados: k.alto ? 12 : 7 });
    k.aro(0.2, 0.025, LATON, { rx: PI / 2, x: 0.36, y: 0.5, z: 0.05, lados: k.alto ? 10 : 6, soloAlto: true }); // el volante
    k.caja(0.04, 0.3, 0.03, LATON, { x: 0.36, y: 0.35, z: 0.06, ao: false });
  }],
  pozoBrocal: [(k) => {
    k.cil(0.44, 0.48, 0.3, HIERRO_OSC, { lados: k.alto ? 10 : 7 });
    k.cil(0.3, 0.3, 0.02, 0x1a0e08, { y: 0.29, ao: false, vari: 0 });
    for (const a of [0.4, 2.5, 4.4]) k.cil(0.05, 0.05, 0.7, COBRE, { x: Math.cos(a) * 0.42, z: Math.sin(a) * 0.42, y: 0.1, lados: 5, soloAlto: a > 4 });
  }],
  pozoBrillo: [(k) => k.cil(0.28, 0.28, 0.02, 0xff7a20, { y: 0.3, ao: false, vari: 0 }), { mat: "brillo", colorPorInstancia: true, sombra: false }],
  solTripode: [(k) => {
    for (let j = 0; j < 3; j++) {
      const a = (j / 3) * 2 * PI;
      k.caja(0.05, 1.2, 0.05, HIERRO_OSC, { x: Math.cos(a) * 0.3, z: Math.sin(a) * 0.3, rx: Math.sin(a) * 0.25, rz: -Math.cos(a) * 0.25 });
    }
    k.aro(0.32, 0.03, LATON, { y: 1.15, lados: k.alto ? 10 : 6 });
  }],
  solEsfera: [(k) => k.bola(0.34, 0xfff8e0, { y: 1.45, det: k.alto ? 2 : 1, ao: false, vari: 0 }), { mat: "brillo", colorPorInstancia: true, sombra: false }],
});
export const PARTES_INDUSTRIA = J.nombres;
const I = J.I;

// ------------------------------------------------------------------ la foto (viaja solo cuando cambia)

export type IndustriaVista = IndustriaFoto & IndustriaPantalla;
let foto: IndustriaVista | null = null;
let fotoSnap: unknown = null;
/** La última `Snapshot.industria` (si la foto no la trae, vale la anterior; la galería y las pruebas la traen siempre). */
function industriaDe(f: FotoModelos): IndustriaVista | null {
  if (f.snap !== fotoSnap) {
    fotoSnap = f.snap;
    if (f.snap.industria) foto = f.snap.industria;
  }
  return foto;
}

const capas = new Capas();

/** La presión de la caldera de la casilla i (de `calderas`; −1 sin dato). */
function presionDe(c: Int32Array | undefined, i: number): number {
  if (c) for (let k = 0; k + 2 < c.length; k += 3) if (c[k] === i) return c[k + 1];
  return -1;
}

/** Bocanadas que suben desde (X, Y, Z): `k` en el aire, de `col`, del tamaño `s`. */
function bocanadas(emitir: Emitir, p: number, X: number, Y: number, Z: number, t: number, k: number, col: number, s = 1, sube = 1.4): void {
  for (let j = 0; j < k; j++) {
    const f = (t * 0.35 + j / k) % 1;
    emitir(p, X + Math.sin(t * 0.7 + j * 2.1) * 0.1 * f, Y + f * sube, Z + f * 0.2, t * 0.2 + j, (0.5 + f * 1.2) * s, col);
  }
}

/** Un objeto de casilla de las eras 7 a 9 (exportada para la galería y las pruebas). `p`: presión de la caldera (−1 sin dato). */
export function emitirObjetoIndustria(emitir: Emitir, tipo: number, x: number, y: number, Y: number, n: number, t: number, alto: boolean, m: Mapa3 | null, z: number, p = -1): void {
  const X = x + 0.5, Z = y + 0.5;
  const g = m ? giroContraPared(m, x, y, z) : 0;
  switch (tipo) {
    case O.caldera: {
      const tiembla = n === 2 ? Math.sin(t * 38) * 0.015 : 0;
      emitir(I.calderaHogar, X, Y, Z, g);
      if (n === 3) {
        emitir(I.calderaCuerpo, X, Y - 0.12, Z, g + 0.2, 1, undefined, undefined, 0.25);
        emitir(I.grieta, X, Y, Z, g);
        return;
      }
      emitir(I.calderaCuerpo, X + tiembla, Y, Z, g);
      if (n >= 1) emitir(I.calderaBoca, X, Y, Z, g, [1, 0.8 + 0.25 * Math.abs(Math.sin(t * 5)), 1]);
      // La aguja del reloj (arriba, a −0,2 en X local): de 0 a 100 recorre tres cuartos de vuelta.
      const pr = p >= 0 ? p : n === 2 ? 90 : n === 1 ? 45 : 0;
      const cg = Math.cos(g), sg = Math.sin(g);
      emitir(I.aguja, X - 0.2 * cg, Y + 1.085, Z + 0.2 * sg, g + PI * 0.75 - (pr / 100) * PI * 1.5);
      // El chorro blanco por la válvula (silba) o el vapor quieto de una caldera viva.
      if (n === 2) bocanadas(emitir, I.vapor, X + 0.2 * cg, Y + 1.1, Z - 0.2 * sg, t * 2.2, alto ? 4 : 3, 0xf4f4f2, 1.1, 1.8);
      else if (n === 1 && alto) bocanadas(emitir, I.vapor, X - 0.38 * cg, Y + 1.3, Z + 0.38 * sg, t, 2, 0x8a8884, 0.7);
      return;
    }
    case O.balancin: {
      emitir(I.balancinTorre, X, Y, Z, g);
      const a = n === 1 ? 0.22 * Math.sin(t * 1.5) : 0;
      // La viga cabecea: gira alrededor de Z local; con giro + π/2 la inclinación (eje X local) hace de Z.
      emitir(I.balancinViga, X - 0.2 * Math.cos(g), Y + 1.33, Z + 0.2 * Math.sin(g), g + PI / 2, 1, undefined, undefined, a);
      emitir(I.cable, X + 0.6 * Math.cos(g), Y + 1.33 - 0.76 * Math.sin(a), Z - 0.6 * Math.sin(g), g, [1, 0.55, 1]);
      return;
    }
    case O.hornoCoque:
      emitir(I.hornoCoque, X, Y, Z, g);
      if (n >= 1) {
        emitir(I.hornoCoqueBoca, X, Y, Z, g, [1, 0.8 + 0.3 * Math.abs(Math.sin(t * 4)), 1]);
        bocanadas(emitir, I.vapor, X, Y + 0.5, Z, t, alto ? 3 : 2, 0x6a6864, 1.2);
      }
      return;
    case O.tornoCable:
      emitir(I.tornoCastillete, X, Y, Z, g);
      emitir(I.tornoPolea, X, Y + 1.5, Z, g + PI / 2, 1, undefined, undefined, n === 1 ? t * 2.5 : 0);
      if (n !== 3) emitir(I.cable, X + 0.3 * Math.sin(g), Y + 1.5, Z + 0.3 * Math.cos(g), g);
      return;
    case O.granRueda:
      emitir(I.granRuedaPilar, X, Y, Z, g);
      emitir(I.granRueda, X, Y + 1.05, Z, g + PI / 2, 1, undefined, undefined, n === 1 ? -t * 1.1 : 0);
      return;
    case O.bocaVapor:
      emitir(I.bocaAro, X, Y, Z, g);
      if (n === 1) bocanadas(emitir, I.vapor, X, Y + 0.3, Z, t * 1.6, alto ? 4 : 3, 0xfafaf8, 1.5, 2.4);
      else emitir(I.bocaTapa, X, Y, Z, g);
      return;
    case O.maquinaVapor: {
      emitir(I.maquinaCil, X, Y, Z, g);
      const cg = Math.cos(g), sg = Math.sin(g);
      emitir(I.volante, X + 0.45 * cg, Y + 0.48, Z - 0.45 * sg, g, 1, undefined, undefined, n === 1 ? t * 3 : 0);
      if (n === 1 && alto) bocanadas(emitir, I.vapor, X - 0.3 * cg, Y + 0.5, Z + 0.3 * sg, t * 1.4, 2, 0xeeeeea, 0.6);
      return;
    }
    case O.dinamo:
      emitir(I.dinamoBase, X, Y, Z, g);
      emitir(I.dinamoTambor, X, Y + 0.34, Z, g, 1, undefined, undefined, n ? t * 6 : 0);
      if (n && Math.sin(t * 9 + x) > 0.6) emitir(I.chispa, X + 0.3 * Math.cos(g), Y + 0.5, Z - 0.3 * Math.sin(g), t * 3);
      return;
    case O.acumulador:
      emitir(I.jarras, X, Y, Z, g);
      if (n) emitir(I.jarrasBrillo, X, Y, Z, g);
      return;
    case O.casetaBarrio:
      emitir(I.casetaRayo, X, Y, Z, g);
      emitir(n ? I.farol : I.farolApagado, X, Y, Z, g);
      return;
    case O.lampara:
      emitir(I.lamparaPoste, X, Y, Z, 0);
      emitir(n ? I.lamparaGlobo : I.lamparaApagada, X, Y, Z, 0);
      return;
    case O.ventilador:
      emitir(I.ventiladorMarco, X, Y, Z, g);
      emitir(I.ventiladorAspas, X, Y + 0.4, Z, g, 1, undefined, undefined, n ? t * 8 : 0);
      return;
    case O.tanqueAgua:
      emitir(I.tanqueAgua, X, Y, Z, g);
      if (n > 0) emitir(I.tanqueNivel, X, Y + 0.15, Z, g, [1, Math.min(10, n) / 10, 1]);
      return;
    case O.tanqueCultivo: {
      const c = n % 4, enfermo = n >= 4;
      emitir(I.tanqueVidrio, X, Y, Z, g);
      emitir(I.tanqueAguaVidrio, X, Y, Z, g);
      if (c < 2) emitir(I.tanqueDentro, X, Y, Z, g, 1, enfermo ? ENFERMO : CULTIVO[c]);
      else for (let j = 0; j < (alto ? 3 : 2); j++) {
        const a = t * (0.8 + j * 0.2) + j * 2;
        emitir(I.pez, X + Math.cos(a) * 0.28, Y + 0.3 + j * 0.1, Z + Math.sin(a) * 0.16, -a - PI / 2);
      }
      return;
    }
    case O.plantaAire:
      emitir(I.plantaCaja, X, Y, Z, g);
      // Las aspas giran mientras trabaja (0 y 1; avisada, más lento; parada, quietas).
      emitir(I.plantaAspas, X + 0.32 * Math.sin(g), Y + 0.42, Z + 0.32 * Math.cos(g), g - PI / 2, 1, undefined, undefined, n === 3 ? 0 : t * (n === 2 ? 1.5 : 5));
      if (n >= 2) emitir(I.luzEstado, X - 0.3 * Math.cos(g), Y + 0.88, Z + 0.3 * Math.sin(g), 0, 1, n === 2 ? 0xffb020 : 0xff3020);
      return;
    case O.puertaSello: {
      emitir(I.puertaMarco, X, Y, Z, g);
      const cg = Math.cos(g), sg = Math.sin(g);
      emitir(I.puertaHoja, X - 0.36 * cg, Y, Z + 0.36 * sg, g + (n === 2 ? -1.4 : 0));
      const roja = n === 1 && Math.sin(t * 6) > -0.2;
      emitir(I.luzEstado, X, Y + 1.2, Z, 0, n === 1 ? (roja ? 1.3 : 0.8) : 1, n === 0 ? 0x40e060 : n === 1 ? 0xff2a1a : 0xffc040);
      return;
    }
    case O.pozoCalor: {
      emitir(I.pozoBrocal, X, Y, Z, 0);
      const f = n >= 2 ? 0.75 + 0.25 * Math.sin(t * 5) : 0.6;
      emitir(I.pozoBrillo, X, Y, Z, 0, [1, 1, 1], n >= 2 ? (f > 0.8 ? 0xffa040 : 0xff6a20) : 0xc04a18);
      if (n >= 2 && alto) bocanadas(emitir, I.vapor, X, Y + 0.3, Z, t * 1.2, 2, 0xd8b090, 0.6, 1.0);
      return;
    }
    case O.solDeAbajo: {
      emitir(I.solTripode, X, Y, Z, 0);
      const c = n === 0 ? 0x5a5852 : n === 2 && Math.sin(t * 4) < 0 ? 0xffd070 : 0xfff6d8;
      emitir(I.solEsfera, X, Y, Z, 0, 1, c);
      return;
    }
  }
}

/** Una obra de barrio (105 fábrica, 106 fuente, 107 escuela), hecha o en fantasma. */
export function emitirObraBarrio(emitir: Emitir, obj: number, x: number, y: number, Y: number, fantasma: boolean, t: number, m: Mapa3 | null, z: number, alto: boolean): void {
  const X = x + 0.5, Z = y + 0.5;
  const g = m ? giroContraPared(m, x, y, z) : 0;
  if (obj === O.fabrica) {
    emitir(fantasma ? I.fabricaFantasma : I.fabrica, X, Y, Z, g);
    if (!fantasma && alto) bocanadas(emitir, I.vapor, X + 0.45 * Math.cos(g) - 0.3 * Math.sin(g), Y + 1.5, Z - 0.45 * Math.sin(g) - 0.3 * Math.cos(g), t, 2, 0x7a7874, 0.9);
  } else if (obj === O.fuentePublica) emitir(fantasma ? I.fuenteFantasma : I.fuente, X, Y, Z, g);
  else emitir(fantasma ? I.escuelaFantasma : I.escuela, X, Y, Z, g);
}

/** La estación (con la locomotora y el vagón esperando), el telégrafo o la boca del túnel. */
export function emitirTren(emitir: Emitir, obj: number, x: number, y: number, Y: number, t: number, alto: boolean): void {
  const X = x + 0.5, Z = y + 0.5;
  if (obj === O.estacion) {
    emitir(I.estacion, X, Y, Z, 0);
    emitir(I.locomotora, X - 0.35, Y, Z + 0.75, PI / 2);
    emitir(I.vagon, X + 0.7, Y, Z + 0.75, PI / 2);
    bocanadas(emitir, I.vapor, X + 0.15, Y + 0.9, Z + 0.75, t, alto ? 3 : 2, 0xdedcd8, 0.8);
  } else if (obj === O.telegrafo) emitir(I.telegrafo, X, Y, Z, 0.3);
  else if (obj === O.bocaTunel) emitir(I.bocaTunel, X, Y, Z, 0);
  else if (obj === O.mojonTomado) emitir(I.mojon, X, Y, Z, 0.2);
}

/** Lo de 11b que viaja en la foto: chimenea alta (hecha o en obra, con humo si su barrio humea), filtro y jaula. */
export function emitirSucio(emitir: Emitir, k: "chimenea" | "filtro" | "jaula", x: number, y: number, Y: number, estado: number, t: number, alto: boolean, humea: boolean): void {
  const X = x + 0.5, Z = y + 0.5;
  if (k === "chimenea") {
    if (!estado) return void emitir(I.chimeneaObra, X, Y, Z, 0);
    emitir(I.chimeneaAlta, X, Y, Z, 0);
    if (humea) bocanadas(emitir, I.humoAlto, X, Y + 2.85, Z, t * 0.6, alto ? 3 : 2, 0x6a6864, 1, 1.6);
    return;
  }
  if (k === "filtro") return void emitir(I.filtro, X, Y, Z, ruidoCasilla(x, y, 4) * PI);
  emitir(I.jaula, X, Y, Z, 0);
  // Canta: de pie en la percha, salta; calla: caído en el piso de la jaula, gris.
  if (estado) emitir(I.pajaro, X, Y + 0.95, Z, 0.4, 1, 0x8a8a86, undefined, PI / 2);
  else emitir(I.pajaro, X, Y + 1.0 + 0.02 * Math.abs(Math.sin(t * 7 + x)), Z, Math.sin(t * 0.9) * 0.8, 1, 0xf0d030);
}

/** La orientación de cada tubo de la línea (1: a lo largo de Z), calculada una vez por foto. */
let largosDe: Int32Array | null = null;
let largosV = new Uint8Array(0);
function largos(li: Int32Array, w: number): Uint8Array {
  if (li === largosDe) return largosV;
  largosDe = li;
  largosV = new Uint8Array(li.length >> 1);
  for (let k = 0; k + 1 < li.length; k += 2) largosV[k >> 1] = tuboAlLargo(li, k, w) ? 1 : 0;
  return largosV;
}

/** Tubo de la línea de vapor (a lo largo de X o de Z). */
function tuboAlLargo(lista: Int32Array, k: number, w: number): boolean {
  const i = lista[k];
  for (let j = 0; j + 1 < lista.length; j += 2) {
    if (j === k) continue;
    const d = lista[j] - i;
    if (d === w || d === -w) return true;
    if (d === 1 || d === -1) return false;
  }
  return false;
}

export const industria: Modelo3D = {
  clave: "industria",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    const t = f.ahora / 1000;
    const alto = f.detalle === "alto";
    const m = f.mapa;
    const ind = industriaDe(f);
    capas.al(f);
    const z = capas.nivel, Y = -z;
    const vi = capas.get("vista");
    const w = f.snap.w || m.w, h = f.snap.h || m.h, plano = w * h;
    const cal = ind?.calderas;
    cadaUno(vi, 4, (k) => {
      const tipo = vi![k];
      if (tipo < 90 || tipo > 119) return;
      const x = vi![k + 1], y = vi![k + 2];
      emitirObjetoIndustria(emitir, tipo, x, y, Y, vi![k + 3], t, alto, m, z, tipo === O.caldera ? presionDe(cal, (z * h + y) * w + x) : -1);
    });
    if (!ind) return;
    const ver = (i: number) => {
      const zz = Math.floor(i / plano);
      return zz >= f.corte && zz <= f.hasta ? zz : -1;
    };
    const cx = (i: number) => (i % plano) % w, cy = (i: number) => Math.floor((i % plano) / w);
    // Lo que está en obra (11a, 11g) y la línea de vapor.
    const eo = ind.enObra;
    if (eo) for (let k = 0; k + 1 < eo.length; k += 2) {
      const zz = ver(eo[k]);
      if (zz < 0) continue;
      const x = cx(eo[k]), y = cy(eo[k]);
      emitir(I.andamio, x + 0.5, -zz, y + 0.5, ruidoCasilla(x, y, 3) * PI);
    }
    const li = ind.lineaVapor;
    if (li) for (let k = 0; k + 1 < li.length; k += 2) {
      const zz = ver(li[k]);
      if (zz < 0) continue;
      const x = cx(li[k]), y = cy(li[k]);
      const largoZ = largos(li, w)[k >> 1] === 1;
      // El tubo va de −0,5 a +0,5 a lo largo de X local (armado de 0 a 1 y corrido).
      emitir(li[k + 1] ? I.tubo : I.tuboFantasma, x + 0.5 + (largoZ ? 0 : -0.5), -zz, y + 0.5 + (largoZ ? 0.5 : 0), largoZ ? PI / 2 : 0);
    }
    // 11b: el velo de humo sobre cada barrio (al nivel que se mira: alto afuera, bajo el techo adentro).
    const ve = ind.velos;
    const enVelo = (x: number, y: number) => {
      if (ve) for (let k = 0; k + 4 < ve.length; k += 5) if (x >= ve[k] && x <= ve[k + 2] && y >= ve[k + 1] && y <= ve[k + 3] && ve[k + 4] > 0) return true;
      return false;
    };
    if (ve) for (let k = 0; k + 4 < ve.length; k += 5) {
      const hu = ve[k + 4];
      if (hu <= 0) continue;
      const x0 = ve[k], y0 = ve[k + 1], x1 = Math.min(w - 1, ve[k + 2]), y1 = Math.min(h - 1, ve[k + 3]);
      const sx = x1 - x0 + 1, sz = y1 - y0 + 1;
      const alt = f.corte === 0 ? 2.2 : 0.88;
      const capasVelo = hu >= 40 ? 2 : 1; // dos capas como mucho: el velo se nota sin tapar lo de abajo
      for (let c = 0; c < capasVelo; c++) {
        const mece = Math.sin(t * 0.25 + c * 1.7) * 0.06;
        emitir(I.velo, x0 + sx / 2 + mece, -f.corte + alt - c * (f.corte === 0 ? 0.35 : 0.12), y0 + sz / 2 - mece, 0, [sx, 1, sz], colorVelo(hu));
      }
    }
    const ch = ind.chimeneas;
    if (ch) for (let k = 0; k + 1 < ch.length; k += 2) {
      const zz = ver(ch[k]);
      if (zz < 0) continue;
      const x = cx(ch[k]), y = cy(ch[k]);
      emitirSucio(emitir, "chimenea", x, y, -zz, ch[k + 1], t, alto, enVelo(x, y));
    }
    const fi = ind.filtros;
    if (fi) for (let k = 0; k < fi.length; k++) {
      const zz = ver(fi[k]);
      if (zz < 0) continue;
      const x = cx(fi[k]), y = cy(fi[k]);
      emitirSucio(emitir, "filtro", x, y, -zz, 1, t, alto, false);
    }
    const ja = ind.jaulas;
    if (ja) for (let k = 0; k + 1 < ja.length; k += 2) {
      const zz = ver(ja[k]);
      if (zz < 0) continue;
      const x = cx(ja[k]), y = cy(ja[k]);
      emitirSucio(emitir, "jaula", x, y, -zz, ja[k + 1], t, alto, false);
    }
    // Las cuencas turbias: manchas pardas sobre el agua cerca de su casilla (hasta 3 casillas, en su nivel).
    const cu = ind.cuencas;
    if (cu) for (let k = 0; k + 1 < cu.length; k += 2) {
      const zz = ver(cu[k]);
      if (zz < 0) continue;
      const ccx = cx(cu[k]), ccy = cy(cu[k]);
      const s = cu[k + 1], col = s >= 50 ? 0x5a4020 : s >= 30 ? 0x7a6038 : 0x9a8a5a;
      let n = 0;
      for (let dy = -3; dy <= 3 && n < 16; dy++) for (let dx = -3; dx <= 3 && n < 16; dx++) {
        const x = ccx + dx, y = ccy + dy;
        if (x < 0 || y < 0 || x >= m.w || y >= m.h || m.tiles[idx(m, x, y, zz)] !== Tile.Water) continue;
        if (ruidoCasilla(x, y, 11) > 0.35 + s / 200) continue;
        emitir(I.turbia, x + 0.5, -zz + 0.62, y + 0.5, ruidoCasilla(x, y, 12) * PI, 0.6 + ruidoCasilla(x, y, 13) * 0.6, col);
        n++;
      }
    }
    // 11c: los barrios con red y sin luz, una sombra azul oscura en el piso del nivel que se mira.
    const os = ind.oscuros;
    if (os) for (let k = 0; k + 5 < os.length; k += 6) {
      if (os[k + 4]) continue;
      const x0 = os[k], y0 = os[k + 1], x1 = Math.min(w - 1, os[k + 2]), y1 = Math.min(h - 1, os[k + 3]);
      emitir(I.oscuro, (x0 + x1 + 1) / 2, -f.corte + 0.03, (y0 + y1 + 1) / 2, 0, [x1 - x0 + 1, 1, y1 - y0 + 1], 0x1a2448);
    }
    // 11d: las obras de barrio y, con la lente, el piso teñido por su uso y un poste rojo si falta algo.
    const ob = ind.obrasBarrio;
    if (ob) for (let k = 0; k + 2 < ob.length; k += 3) {
      const zz = ver(ob[k]);
      if (zz < 0) continue;
      const x = cx(ob[k]), y = cy(ob[k]);
      emitirObraBarrio(emitir, ob[k + 1], x, y, -zz, ob[k + 2] === 1, t, m, zz, alto);
    }
    const rs = ind.rects;
    if (rs && ind.lente) for (let k = 0; k + 5 < rs.length; k += 6) {
      const x0 = rs[k], y0 = rs[k + 1], x1 = Math.min(w - 1, rs[k + 2]), y1 = Math.min(h - 1, rs[k + 3]);
      emitir(I.lente, (x0 + x1 + 1) / 2, -f.corte + 0.02, (y0 + y1 + 1) / 2, 0, [x1 - x0 + 1, 1, y1 - y0 + 1], COLOR_USO[rs[k + 4]] ?? COLOR_USO[4]);
      if (rs[k + 5]) emitir(I.falta, x0 + 0.5, -f.corte, y0 + 0.5, 0);
    }
    // 11e: la estación, el telégrafo y la boca del túnel.
    const tr = ind.tren;
    if (tr) for (let k = 0; k + 1 < tr.length; k += 2) {
      const zz = ver(tr[k]);
      if (zz < 0) continue;
      const x = cx(tr[k]), y = cy(tr[k]);
      emitirTren(emitir, tr[k + 1], x, y, -zz, t, alto);
    }
  },
  luces(f, luz) {
    capas.al(f);
    const vi = capas.get("vista"), Y = -capas.nivel;
    cadaUno(vi, 4, (k) => {
      const tipo = vi![k], n = vi![k + 3], x = vi![k + 1] + 0.5, z = vi![k + 2] + 0.5;
      if (tipo === O.lampara && n) luz(x, Y + 1.3, z, 5, 0.8);
      else if (tipo === O.solDeAbajo && n) luz(x, Y + 1.5, z, 9, 1);
      else if ((tipo === O.caldera && (n === 1 || n === 2)) || (tipo === O.hornoCoque && n)) luz(x, Y + 0.3, z + 0.3, 3, 0.6);
      else if (tipo === O.pozoCalor) luz(x, Y + 0.4, z, 3, n >= 2 ? 0.8 : 0.4);
    });
  },
};

// Las poses de las manos (palear, mirar el manómetro, golpear la llave, cerrar la puerta) las dibuja colono.ts.
fuenteEdad((f, poses) => {
  const p = industriaDe(f)?.poses;
  if (p) for (let k = 0; k + 1 < p.length; k += 2) poses.set(p[k], p[k + 1]);
});
