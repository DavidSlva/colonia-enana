/**
 * Vista 3D, modelos: los objetos del saber y de la elaboración (`Snapshot.vista`, de a cuatro: tipo, x, y, n; tipos de
 * core/systems/vista.ts) y lo de los oficios (`Snapshot.oficios`: 17 la manta sobre la cama, 18 las tablas que se secan).
 * Cada uno con la silueta de su dibujo 2D llevada a 3D y lo que muestra su número:
 *  1 tabla de muescas (las muescas en grupos de cinco, hasta 10) · 2 ahumadero (humea: humo bajo, en fuego.ts) ·
 *  3 vasijas (de 1 a 4 panzas; fina: brillo; de maestro: borde claro) · 4 horno (con fuego: boca encendida) ·
 *  5 estantes de la despensa · 6 círculo de los mayores · 7 piedra de rito (la marca del oficio) · 8 fosa de cocción
 *  (cociendo: brasa) · 9 repisa (0 a 4 herramientas; lo que falta, en silueta) · 10 tiestos (más cuantos más) ·
 *  11 banco de piedra pulida (grado ≥ 3: brillo) · 12 lascas · 13 tina de curtir (pieles colgadas) · 14 telar de pesas
 *  (teje: los hilos se mueven) · 15 mueble (mesa, arcón o estante; con su grado) · 16 nicho con la pieza de prueba ·
 *  17 manta doblada · 18 tablas secándose · 19 montón de leña (más troncos cuanto más combustible guardado; vacío: la
 *  base de piedras) · 20 tumba sin piedra (montículo de tierra con piedritas; cabos de la fase 8, sitio.ts; con n = 1, la tumba cavada del cementerio: losa plana, CAVA-03). El motivo de la cultura (`Snapshot.estilo`) va en vasijas, banco, telar,
 *  muebles y manta. Lo que va contra la pared le da la espalda.
 */
import type { Emitir, FotoModelos, Modelo3D } from "./api";
import { Capas, cadaUno, giroContraPared, juego, ruidoCasilla } from "./comun";
import { ESTILO_COLORES } from "../../content/formas";

const PI = Math.PI;
const MADERA = 0x9a6a3a, MADERA_OSC = 0x5e3e20, PIEDRA = 0x8c867c, BARRO = 0xb8683a, BARRO_OSC = 0x6e3a20;

const J = juego(5, 256, {
  tabla: [(k) => {
    k.caja(0.06, 0.32, 0.06, 0x3a2a1c, { y: 0, z: -0.05 });
    k.caja(0.66, 0.4, 0.05, 0xb98c56, { y: 0.28, z: -0.02, rx: -0.12 });
    k.caja(0.7, 0.03, 0.06, 0x3a2a1c, { y: 0.68, z: -0.07, rx: -0.12, soloAlto: true });
  }],
  muesca: [(k) => k.caja(0.018, 0.2, 0.012, 0x2a1c12, { ao: false, vari: 0 }), { max: 2560, sombra: false }],
  ahumadero: [(k) => {
    for (const x of [-0.34, 0.34]) k.cil(0.035, 0.045, 0.9, 0x3a2a1c, { x, lados: 5 });
    k.cil(0.03, 0.03, 0.8, 0x4a3422, { y: 0.86, rz: PI / 2, lados: 5 });
    for (const [x, h] of [[-0.16, 0.36], [0, 0.46], [0.16, 0.32]]) k.caja(0.06, h, 0.025, 0x9c4a34, { x, y: 0.84 - h });
    k.cil(0.16, 0.2, 0.06, 0x2a2420, { ao: false, soloAlto: true }); // brasa tapada debajo
  }],
  vasija: [(k) => {
    k.bola(0.15, BARRO, { y: 0.16, s: [1, 1.05, 1] });
    k.cil(0.07, 0.09, 0.08, BARRO_OSC, { y: 0.28 });
    k.cil(0.085, 0.085, 0.02, BARRO, { y: 0.35, soloAlto: true });
  }, { max: 1024 }],
  vasijaBorde: [(k) => k.aro(0.085, 0.016, 0xfbf3dc, { y: 0.36, ao: false }), { max: 256, sombra: false }],
  horno: [(k) => {
    k.cil(0.46, 0.48, 0.1, 0x3a3430, {});
    k.bola(0.42, 0xd8a070, { y: 0.1, s: [1, 0.95, 1], det: k.alto ? 1 : 0 });
    k.caja(0.24, 0.24, 0.12, 0x2a1a12, { y: 0.1, z: 0.36, ao: false });
    k.cil(0.06, 0.08, 0.16, 0xb88a60, { y: 0.48 });
  }],
  hornoFuego: [(k) => {
    k.caja(0.2, 0.16, 0.04, 0xf08a3a, { y: 0.12, z: 0.43, ao: false, vari: 0 });
    k.bola(0.07, 0xffd060, { y: 0.14, z: 0.4, det: 0, ao: false });
  }, { mat: "brillo", sombra: false }],
  estantes: [(k) => {
    for (const x of [-0.42, 0.42]) k.caja(0.06, 0.95, 0.06, 0x3a2a1c, { x, z: -0.26 });
    for (const y of [0.3, 0.62]) k.caja(0.9, 0.04, 0.3, 0x9a8a72, { y, z: -0.2 });
    for (const [x, y, h] of [[-0.25, 0.34, 0.18], [0.05, 0.34, 0.12], [0.27, 0.34, 0.2], [-0.15, 0.66, 0.16], [0.2, 0.66, 0.12]]) k.caja(0.14, h, 0.14, 0xc08a52, { x, y, z: -0.2 });
    k.bola(0.06, BARRO, { x: 0.0, y: 0.72, z: -0.2, det: 0, soloAlto: true });
  }],
  piedraCirculo: [(k) => k.bola(0.12, PIEDRA, { y: 0.06, s: [1.1, 0.75, 0.95], det: 0 }), { max: 512 }],
  piedraRito: [(k) => {
    k.caja(0.38, 0.5, 0.14, 0x9a948a, { z: -0.1 });
    k.cil(0.19, 0.19, 0.14, 0x9a948a, { y: 0.5, z: -0.1, rx: PI / 2, s: [1, 1, 1] });
    k.caja(0.5, 0.06, 0.26, 0x6e6a62, { z: -0.1 });
  }],
  oficio: [(k) => {
    // Marca tallada (oscura) en la cara de la piedra: un relieve en cruz; el oficio cambia su giro y su forma por escala.
    k.caja(0.16, 0.03, 0.02, 0x3a352e, { ao: false, vari: 0 });
    k.caja(0.03, 0.16, 0.02, 0x3a352e, { y: -0.08, ao: false, vari: 0 });
  }, { sombra: false, colorPorInstancia: true }],
  fosa: [(k) => {
    k.cil(0.36, 0.36, 0.02, 0x2a1e16, { ao: false });
    for (let j = 0; j < (k.alto ? 9 : 6); j++) {
      const a = (j / (k.alto ? 9 : 6)) * 2 * PI;
      k.bola(0.09, j & 1 ? PIEDRA : 0x9a948a, { x: Math.cos(a) * 0.4, y: 0.04, z: Math.sin(a) * 0.4, s: [1, 0.7, 1], det: 0 });
    }
  }],
  fosaBrasa: [(k) => {
    k.cil(0.22, 0.24, 0.04, 0xe0582a, { ao: false });
    k.bola(0.09, 0xa8603e, { y: 0.06, s: [1.2, 0.6, 1], det: 0, ao: false }); // la vasija que se cuece
  }, { mat: "brillo", sombra: false }],
  repisa: [(k) => {
    k.caja(0.86, 0.05, 0.22, 0x5a3e26, { y: 0.42, z: -0.3 });
    for (const x of [-0.38, 0.38]) k.caja(0.05, 0.42, 0.05, 0x5a3e26, { x, z: -0.3 });
    k.caja(0.86, 0.05, 0.22, 0x5a3e26, { y: 0.0, z: -0.3, soloAlto: true });
  }],
  repisaHerr: [(k) => {
    k.cil(0.016, 0.018, 0.34, 0x6e4a2c, { y: 0.0, rx: -0.15, lados: 4 });
    k.caja(0.05, 0.05, 0.18, 0xffffff, { y: 0.32, z: -0.04 });
  }, { max: 1024, colorPorInstancia: true }],
  repisaHueco: [(k) => {
    k.caja(0.14, 0.36, 0.02, 0xd8d4ca, { ao: false, vari: 0 });
  }, { max: 1024, mat: "fantasma", sombra: false }],
  tiesto: [(k) => {
    k.aro(0.09, 0.02, 0xa8603e, { arco: PI * 0.7, s: [1, 2, 1], y: 0.02 });
  }, { max: 1536 }],
  banco: [(k) => {
    for (const x of [-0.28, 0.28]) k.caja(0.14, 0.32, 0.3, 0x6e665c, { x, z: -0.08 });
    k.caja(0.86, 0.09, 0.42, 0xc8c2b6, { y: 0.32, z: -0.08 });
    k.caja(0.86, 0.015, 0.42, 0xf0ece2, { y: 0.41, z: -0.08, soloAlto: true, ao: false });
    k.bola(0.06, PIEDRA, { x: -0.18, y: 0.44, z: -0.04, s: [1.3, 0.6, 1], det: 0 });
  }],
  brillo: [(k) => k.punta(0.04, 0xfff0b4, { ao: false, vari: 0 }), { mat: "brillo", sombra: false, max: 512 }],
  motivo: [(k) => k.caja(1, 0.035, 0.02, 0xffffff, { ao: false, vari: 0 }), { colorPorInstancia: true, sombra: false, max: 1024 }],
  lasca: [(k) => k.cono(0.06, 0.03, 0x9a948a, { lados: 3, s: [1, 1, 0.6] }), { max: 2048, sombra: false }],
  tina: [(k) => {
    for (const x of [-0.24, 0.24]) {
      k.cil(0.2, 0.17, 0.34, 0x8a5a3a, { x, lados: k.alto ? 9 : 6 });
      k.aro(0.2, 0.018, 0x5a3d22, { x, y: 0.3, soloAlto: true });
      k.cil(0.17, 0.17, 0.02, 0x3e3424, { x, y: 0.29, ao: false });
    }
    for (const x of [-0.46, 0.46]) k.cil(0.025, 0.03, 0.8, 0x5a3d22, { x, z: -0.3, lados: 4 });
    k.cil(0.02, 0.02, 0.94, 0x5a3d22, { y: 0.78, z: -0.3, rz: PI / 2, lados: 4 });
  }],
  piel: [(k) => k.caja(0.22, 0.4, 0.02, 0xa07a52, { y: -0.4, vari: 0.12 }), { max: 512 }],
  telar: [(k) => {
    for (const x of [-0.36, 0.36]) k.caja(0.06, 1.1, 0.06, MADERA_OSC, { x, z: -0.32, rx: -0.12 });
    k.caja(0.8, 0.06, 0.06, MADERA_OSC, { y: 1.05, z: -0.45 });
    k.caja(0.66, 0.2, 0.02, 0xd8cfb4, { y: 0.78, z: -0.41, rx: -0.12 }); // lo tejido arriba
  }],
  hilos: [(k) => {
    for (let j = 0; j < (k.alto ? 7 : 4); j++) k.caja(0.012, 0.6, 0.012, 0xe0d4b8, { x: -0.27 + j * (0.54 / (k.alto ? 6 : 3)), y: 0.2, ao: false, vari: 0 });
    for (let j = 0; j < (k.alto ? 7 : 4); j++) k.bola(0.035, 0x8a847a, { x: -0.27 + j * (0.54 / (k.alto ? 6 : 3)), y: 0.17, det: 0 });
  }],
  mesa: [(k) => {
    k.caja(0.84, 0.06, 0.56, MADERA, { y: 0.44 });
    for (const [x, z] of [[-0.36, -0.22], [0.36, -0.22], [-0.36, 0.22], [0.36, 0.22]]) k.caja(0.06, 0.44, 0.06, MADERA_OSC, { x, z });
  }],
  // Salas equipadas, parte 1 (systems/salas.ts, objeto 46): la mesa, el banco y la lámpara de piedra del comedor.
  mesaPiedra: [(k) => {
    k.caja(0.86, 0.1, 0.58, 0xa8a296, { y: 0.4 });
    k.caja(0.86, 0.015, 0.58, 0xd0cabe, { y: 0.5, soloAlto: true, ao: false });
    for (const x of [-0.3, 0.3]) k.caja(0.16, 0.4, 0.4, PIEDRA, { x });
  }],
  asientoPiedra: [(k) => {
    k.caja(0.7, 0.08, 0.3, 0xa8a296, { y: 0.24, z: -0.08 });
    for (const x of [-0.24, 0.24]) k.caja(0.14, 0.24, 0.24, PIEDRA, { x, z: -0.08 });
  }],
  lamparaPiedra: [(k) => {
    k.cil(0.08, 0.1, 0.5, PIEDRA, { y: 0, z: -0.3, lados: k.alto ? 8 : 5 });
    k.cil(0.17, 0.1, 0.12, 0xa8a296, { y: 0.5, z: -0.3, lados: k.alto ? 10 : 6 });
  }],
  // Salas equipadas, parte 2: el arcón de piedra del dormitorio (caja baja con tapa más clara y una banda).
  arconPiedra: [(k) => {
    k.caja(0.74, 0.36, 0.42, PIEDRA, { z: -0.12 });
    k.caja(0.78, 0.07, 0.46, 0xa8a296, { y: 0.36, z: -0.12 });
    k.caja(0.76, 0.05, 0.02, 0xd0cabe, { y: 0.2, z: 0.1, soloAlto: true, ao: false });
  }],
  // Taller y despensa completos (2026-12-25): el tajo del taller (bloque bajo y ancho con la cara de arriba gastada y una
  // muesca) y el anaquel de la despensa (dos losas sobre tres pilares contra la pared, con fardos y un cuenco).
  tajoPiedra: [(k) => {
    k.caja(0.56, 0.42, 0.5, PIEDRA, { vari: 0.08 });
    k.caja(0.6, 0.06, 0.54, 0xa8a296, { y: 0.42 });
    k.caja(0.5, 0.012, 0.44, 0xd0cabe, { y: 0.48, soloAlto: true, ao: false });
    k.caja(0.12, 0.08, 0.2, 0x6e6a62, { x: 0.22, y: 0.44, z: 0.14, soloAlto: true, ao: false });
  }],
  anaquelPiedra: [(k) => {
    for (const x of [-0.38, 0, 0.38]) k.caja(0.1, 0.74, 0.22, PIEDRA, { x, z: -0.32 });
    for (const y of [0.28, 0.72]) k.caja(0.9, 0.06, 0.28, 0xa8a296, { y, z: -0.32 });
    k.bola(0.1, 0xb89a62, { x: -0.2, y: 0.4, z: -0.32, s: [1.2, 0.8, 1], det: 0 });
    k.bola(0.09, 0x8e7a4e, { x: 0.2, y: 0.39, z: -0.32, s: [1.1, 0.8, 1], det: 0, soloAlto: true });
    k.cil(0.09, 0.06, 0.08, BARRO, { x: 0.18, y: 0.78, z: -0.32, lados: k.alto ? 8 : 5 });
  }],
  // Salas equipadas, parte 3 (2026-12-25): el banco y el anaquel de madera (la mesa y el arcón de madera son los de los
  // oficios) y la lámpara de barro cocido (cuenco rojizo con pico, sobre un pie de barro).
  asientoMadera: [(k) => {
    k.caja(0.72, 0.05, 0.28, MADERA, { y: 0.26, z: -0.08 });
    for (const x of [-0.28, 0.28]) for (const z of [-0.18, 0.02]) k.caja(0.05, 0.26, 0.05, MADERA_OSC, { x, z });
  }],
  anaquelMadera: [(k) => {
    for (const x of [-0.4, 0.4]) k.caja(0.05, 0.78, 0.26, MADERA_OSC, { x, z: -0.32 });
    for (const y of [0.26, 0.72]) k.caja(0.84, 0.04, 0.26, MADERA, { y, z: -0.32 });
    k.bola(0.1, 0xb89a62, { x: -0.2, y: 0.37, z: -0.32, s: [1.2, 0.8, 1], det: 0 });
    k.cil(0.09, 0.06, 0.08, BARRO, { x: 0.18, y: 0.78, z: -0.32, lados: k.alto ? 8 : 5 });
  }],
  lamparaBarro: [(k) => {
    k.cil(0.07, 0.11, 0.5, BARRO_OSC, { y: 0, z: -0.3, lados: k.alto ? 8 : 5 });
    k.cil(0.15, 0.08, 0.1, BARRO, { y: 0.5, z: -0.3, lados: k.alto ? 10 : 6 });
    k.cono(0.04, 0.08, BARRO, { x: 0.15, y: 0.55, z: -0.3, rz: -PI / 2, lados: 4, soloAlto: true });
  }],
  llama: [(k) => k.cono(0.06, 0.14, 0xffb050, { ao: false, vari: 0 }), { mat: "brillo", sombra: false, max: 512 }],
  // Salas, parte 5 ("Del Bronce en adelante", 2026-12-26): la mesa y el banco de madera torneada (patas con su bulbo y
  // un travesaño), los herrajes del arcón (bandas de hierro y cerradura), la lámpara de bronce (pie alto con plato y
  // pico), la blanca (pie de piedra con un globo que luce, sin llama), las piezas de metal del tajo (abrazadera y
  // placa, del color del metal) y la vasija de la despensa (vidriada o de vidrio, del color de cada una). Poco detalle.
  mesaTorneada: [(k) => {
    k.caja(0.86, 0.06, 0.58, MADERA, { y: 0.44 });
    k.caja(0.9, 0.02, 0.62, MADERA_OSC, { y: 0.43, soloAlto: true, ao: false });
    for (const [x, z] of [[-0.36, -0.22], [0.36, -0.22], [-0.36, 0.22], [0.36, 0.22]]) {
      k.cil(0.025, 0.035, 0.44, MADERA_OSC, { x, z, lados: k.alto ? 6 : 4 });
      k.bola(0.045, MADERA, { x, y: 0.22, z, det: 0, soloAlto: true });
    }
    k.caja(0.7, 0.03, 0.03, MADERA_OSC, { y: 0.12 });
  }],
  asientoTorneado: [(k) => {
    k.caja(0.72, 0.05, 0.28, MADERA, { y: 0.26, z: -0.08 });
    for (const x of [-0.28, 0.28]) for (const z of [-0.18, 0.02]) k.cil(0.02, 0.028, 0.26, MADERA_OSC, { x, z, lados: k.alto ? 6 : 4 });
    for (const x of [-0.28, 0.28]) k.bola(0.035, MADERA, { x, y: 0.13, z: -0.08, det: 0, soloAlto: true });
  }],
  herrajes: [(k) => {
    for (const x of [-0.26, 0.26]) k.caja(0.05, 0.42, 0.46, 0x4a4c50, { x, z: -0.1 });
    k.caja(0.1, 0.12, 0.02, 0x6a6e74, { y: 0.26, z: 0.13 });
    k.caja(0.8, 0.02, 0.48, 0x3e4044, { y: 0.45, z: -0.1, soloAlto: true, ao: false });
  }],
  lamparaBronce: [(k) => {
    k.cil(0.12, 0.14, 0.04, 0x8a5a2a, { z: -0.3, lados: k.alto ? 8 : 5 });
    k.cil(0.025, 0.035, 0.48, 0xb07a3a, { z: -0.3, lados: k.alto ? 6 : 4 });
    k.cil(0.15, 0.07, 0.1, 0xc08a44, { y: 0.5, z: -0.3, lados: k.alto ? 10 : 6 });
    k.cono(0.035, 0.08, 0xc08a44, { x: 0.15, y: 0.55, z: -0.3, rz: -PI / 2, lados: 4, soloAlto: true });
  }],
  lamparaBlanca: [(k) => {
    k.cil(0.08, 0.1, 0.5, PIEDRA, { z: -0.3, lados: k.alto ? 8 : 5 });
    k.cil(0.06, 0.06, 0.04, 0x9a6a3a, { y: 0.5, z: -0.3, lados: k.alto ? 8 : 5 });
  }],
  luzBlanca: [(k) => k.bola(0.09, 0xf4f6ff, { ao: false, vari: 0, det: k.alto ? 1 : 0 }), { mat: "brillo", sombra: false, max: 256 }],
  piezasTajo: [(k) => {
    k.caja(0.6, 0.06, 0.03, 0xffffff, { y: 0.3, z: 0.26, ao: false, vari: 0 });
    k.caja(0.18, 0.02, 0.18, 0xffffff, { x: -0.16, y: 0.48, z: -0.08, ao: false, vari: 0 });
    k.cil(0.025, 0.025, 0.04, 0xffffff, { x: 0.2, y: 0.48, z: -0.12, lados: 4, soloAlto: true, ao: false, vari: 0 });
  }, { colorPorInstancia: true, max: 256 }],
  vasijaSala: [(k) => {
    k.bola(0.15, 0xffffff, { y: 0.16, s: [1, 1.1, 1], ao: false, vari: 0 });
    k.cil(0.06, 0.08, 0.1, 0xffffff, { y: 0.29, ao: false, vari: 0, lados: k.alto ? 8 : 5 });
    k.aro(0.07, 0.014, 0xffffff, { y: 0.39, ao: false, vari: 0, soloAlto: true });
  }, { colorPorInstancia: true, max: 256 }],
  arcon: [(k) => {
    k.caja(0.76, 0.4, 0.44, MADERA, { z: -0.1 });
    k.caja(0.78, 0.06, 0.46, MADERA_OSC, { y: 0.4, z: -0.1 });
    k.caja(0.08, 0.1, 0.02, 0xc9a43a, { y: 0.3, z: 0.13, soloAlto: true });
  }],
  estanteMueble: [(k) => {
    for (const x of [-0.4, 0.4]) k.caja(0.05, 0.9, 0.24, MADERA_OSC, { x, z: -0.3 });
    for (const y of [0.05, 0.45, 0.85]) k.caja(0.84, 0.04, 0.24, MADERA, { y, z: -0.3 });
    k.bola(0.08, BARRO, { x: -0.2, y: 0.57, z: -0.3, det: 0 });
    k.bola(0.07, BARRO, { x: 0.22, y: 0.17, z: -0.3, det: 0 });
  }],
  nicho: [(k) => {
    k.caja(0.56, 0.7, 0.08, 0x3a342e, { z: -0.46 });
    k.caja(0.62, 0.06, 0.2, 0x6e665c, { y: 0.28, z: -0.4 });
    k.caja(0.06, 0.4, 0.14, 0x6e665c, { x: -0.28, y: 0.3, z: -0.42 });
    k.caja(0.06, 0.4, 0.14, 0x6e665c, { x: 0.28, y: 0.3, z: -0.42 });
    k.caja(0.62, 0.06, 0.18, 0x6e665c, { y: 0.68, z: -0.41 });
  }],
  piezaNicho: [(k) => {
    k.bola(0.08, 0xffffff, { y: 0.08, s: [1, 1.2, 1], det: 0 });
    k.cil(0.012, 0.014, 0.16, MADERA_OSC, { y: 0.1, x: 0.08, lados: 4, soloAlto: true });
  }, { colorPorInstancia: true }],
  manta: [(k) => {
    k.caja(0.7, 0.08, 0.24, 0xd8cfb4, { vari: 0.05 });
    k.caja(0.7, 0.085, 0.05, 0xa89c7e, { z: 0.1, ao: false });
  }],
  lenaBase: [(k) => {
    for (let j = 0; j < (k.alto ? 6 : 4); j++) {
      const a = (j / (k.alto ? 6 : 4)) * 2 * PI;
      k.bola(0.06, PIEDRA, { x: Math.cos(a) * 0.36, y: 0.02, z: Math.sin(a) * 0.22 - 0.05, s: [1, 0.6, 1], det: 0 });
    }
    k.caja(0.7, 0.02, 0.4, 0x3a2e22, { z: -0.05, ao: false, vari: 0.05 });
  }],
  tronco: [(k) => {
    k.cil(0.075, 0.08, 0.64, MADERA, { rz: PI / 2, lados: k.alto ? 7 : 5, vari: 0.12 });
    k.cil(0.06, 0.06, 0.012, 0xc9a06a, { x: 0.325, rz: PI / 2, lados: k.alto ? 7 : 5, ao: false, soloAlto: true }); // el corte claro
  }, { max: 2048 }],
  tumba: [(k) => {
    k.bola(0.36, 0x6e5238, { y: 0, s: [0.85, 0.32, 1.25], det: k.alto ? 1 : 0 });
    k.bola(0.05, PIEDRA, { x: -0.12, y: 0.1, z: 0.18, s: [1, 0.6, 1], det: 0 });
    k.bola(0.04, 0x9a948a, { x: 0.1, y: 0.1, z: -0.12, s: [1, 0.6, 1], det: 0, soloAlto: true });
    k.bola(0.06, PIEDRA, { x: 0.02, y: 0.04, z: 0.46, s: [1.2, 0.7, 1], det: 0 }); // la piedra de la cabecera
  }, { max: 512 }],
  // CAVA-03 (ficha 16b): la tumba del cementerio cavado, una losa plana hundida en el piso con su piedrita a la cabecera.
  tumbaCavada: [(k) => {
    k.caja(0.62, 0.05, 0.86, 0x7d776e, { y: 0, vari: 0.08 });
    k.caja(0.5, 0.012, 0.72, 0x8e887e, { y: 0.05, ao: false, soloAlto: true });
    k.caja(0.3, 0.22, 0.08, 0x9a948a, { y: 0.05, z: -0.42 }); // la piedrita de la cabecera
  }, { max: 512 }],
  tablas: [(k) => {
    for (let j = 0; j < 3; j++) {
      for (const x of [-0.26, 0.26]) k.caja(0.05, 0.04, 0.5, MADERA_OSC, { x, y: j * 0.09, z: 0 });
      k.caja(0.7, 0.04, 0.16, j & 1 ? 0xb88a52 : 0xc9a06a, { y: j * 0.09 + 0.04, z: 0.1 - j * 0.04 });
      k.caja(0.7, 0.04, 0.16, j & 1 ? 0xc9a06a : 0xb88a52, { y: j * 0.09 + 0.04, z: -0.12 + j * 0.02, soloAlto: true });
    }
  }],
});
const I = J.I;
export const PARTES_OBJETOS = J.nombres;

const estiloColor = (e: number): number => (e >= 0 ? parseInt(ESTILO_COLORES[e % ESTILO_COLORES.length].slice(1), 16) : -1);
/** Tinte de la cabeza de cada herramienta de la repisa (común, pulida, obsidiana, hueso). */
const REPISA_TINTE = [0xaaa398, 0xd8d4ca, 0x3c3848, 0xefe4c8];
/** Color de la pieza del nicho por forma (Forma de content/formas.ts: vasija = barro; el resto, piedra o hueso). */
const PIEZA_NICHO = [0xaaa398, 0xc08a52, 0xaaa398, 0xaaa398, 0x8c867c, 0xefe4c8, 0xe2c25a, BARRO, 0x6e4a2c, 0x9a7650, 0xc8c2b6, MADERA, MADERA, MADERA];

const capas = new Capas();
const VASIJA_SITIO = [[-0.2, 0.12], [0.2, 0.12], [0, -0.16], [0, 0.32]] as const;

/** Emite un objeto de vista.ts (o de los oficios) en la casilla. Exportada para la galería. */
export function emitirObjeto(emitir: Emitir, tipo: number, x: number, y: number, Y: number, n: number, giro: number, t: number, estilo: number, alto: boolean): void {
  const X = x + 0.5, Z = y + 0.5;
  const est = estiloColor(estilo);
  const cg = Math.cos(giro), sg = Math.sin(giro);
  /** Punto (lx, lz) del objeto girado. */
  const en = (lx: number, ly: number, lz: number, p: number, g = 0, esc: number | readonly [number, number, number] = 1, col?: number, inc?: number) =>
    emitir(p, X + lx * cg + lz * sg, Y + ly, Z - lx * sg + lz * cg, giro + g, esc, col, undefined, inc);
  const motivo = (ly: number, lz: number, ancho: number) => {
    if (alto && est >= 0) en(0, ly, lz, I.motivo, 0, [ancho, 1, 1], est);
  };
  switch (tipo) {
    case 1: {
      en(0, 0, 0, I.tabla);
      const shown = Math.min(Math.max(0, n), 10);
      for (let j = 0; j < shown; j++) {
        const g = Math.floor(j / 5), q = j % 5;
        const lx = -0.28 + g * 0.3 + q * 0.05;
        if (q < 4) en(lx, 0.38, 0.03, I.muesca, 0, 1, undefined, -0.12);
        else en(lx - 0.1, 0.48, 0.035, I.muesca, 0, [1, 1.4, 1], undefined, -0.12);
        // La cruzada se inclina: el giro alrededor de X no la tumba de lado, así que se ve más larga y baja.
      }
      return;
    }
    case 2: en(0, 0, 0, I.ahumadero); return;
    case 3: {
      const fina = (n & 0x1000) !== 0, maestra = (n & 0x2000) !== 0;
      const c = Math.max(1, Math.min(4, n & 0xfff));
      for (let j = 0; j < c; j++) {
        const [lx, lz] = VASIJA_SITIO[j];
        en(lx, 0, lz, I.vasija, ruidoCasilla(x, y, j) * PI, 0.95 + ruidoCasilla(x, y, j + 9) * 0.15);
      }
      if (maestra) en(VASIJA_SITIO[0][0], 0, VASIJA_SITIO[0][1], I.vasijaBorde);
      if ((fina || maestra) && alto && Math.sin(t * 1.7 + x) > 0.2) en(VASIJA_SITIO[0][0] + 0.06, 0.26, VASIJA_SITIO[0][1] + 0.12, I.brillo);
      motivo(0.18, 0.27, 0.2);
      return;
    }
    case 4:
      en(0, 0, 0, I.horno);
      if (n > 0) en(0, 0, 0, I.hornoFuego, 0, [1, 0.85 + 0.15 * Math.sin(t * 9), 1]);
      return;
    case 5: en(0, 0, 0, I.estantes); return;
    case 6:
      for (let j = 0; j < 7; j++) {
        const a = (j / 7) * 2 * PI;
        en(Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38, I.piedraCirculo, a, 0.9 + ruidoCasilla(x + j, y, 2) * 0.25);
      }
      return;
    case 7: {
      en(0, 0, 0, I.piedraRito);
      // La marca de cada oficio: el mismo relieve girado y estirado distinto (forma propia, no solo color).
      const of = n & 7;
      const esc: readonly [number, number, number][] = [[1, 0.6, 1], [0.6, 1.2, 1], [1, 1, 1], [1.3, 0.5, 1], [1, 1, 1], [0.4, 1.4, 1], [0.8, 0.8, 1], [1, 1, 1]];
      en(0, 0.45, -0.025, I.oficio, of === 4 ? PI / 4 : 0, esc[of], 0xffffff);
      return;
    }
    case 8:
      en(0, 0, 0, I.fosa);
      if (n > 0) en(0, 0, 0, I.fosaBrasa, 0, [1, 0.8 + 0.3 * Math.abs(Math.sin(t * 3)), 1]);
      return;
    case 9: {
      en(0, 0, 0, I.repisa);
      const lleno = Math.max(0, Math.min(4, n));
      for (let j = 0; j < 4; j++) {
        const lx = -0.3 + j * 0.2;
        if (j < lleno) en(lx, 0.47, -0.3, I.repisaHerr, 0, 1, REPISA_TINTE[j]);
        else if (alto) en(lx, 0.47, -0.36, I.repisaHueco);
      }
      return;
    }
    case 10: {
      const c = Math.max(2, Math.min(6, n + 1));
      for (let j = 0; j < c; j++) en(-0.25 + ((j * 5) % 7) * 0.08, 0, -0.2 + ((j * 3) % 5) * 0.1, I.tiesto, j * 1.3, 0.9 + (j % 3) * 0.15);
      return;
    }
    case 11:
      en(0, 0, 0, I.banco);
      if (n >= 3 && alto && Math.sin(t * 1.3 + y) > 0.3) en(0.35, 0.45, 0.06, I.brillo);
      motivo(0.36, 0.14, 0.84);
      return;
    case 12: {
      const c = Math.max(2, Math.min(9, n));
      for (let j = 0; j < c; j++) en(-0.3 + ((j * 4) % 7) * 0.09, 0, -0.15 + ((j * 5) % 4) * 0.1, I.lasca, j * 2.1, 0.8 + (j % 2) * 0.4);
      return;
    }
    case 13: {
      en(0, 0, 0, I.tina);
      for (let j = 0; j < Math.min(3, Math.max(0, n)); j++) en(-0.28 + j * 0.28, 0.78, -0.3, I.piel, 0, 1, undefined, 0.04 * Math.sin(t + j));
      return;
    }
    case 14: {
      en(0, 0, 0, I.telar);
      const mueve = n ? Math.sin(t * 5) * 0.02 : 0;
      en(mueve, 0.15, -0.36, I.hilos, 0, 1, undefined, -0.12);
      motivo(0.62, -0.38, 0.6);
      return;
    }
    case 15: {
      const f = n >> 3, g = n & 7;
      en(0, 0, 0, f === 11 ? I.mesa : f === 12 ? I.arcon : I.estanteMueble);
      motivo(f === 11 ? 0.4 : f === 12 ? 0.3 : 0.86, f === 11 ? 0.29 : f === 12 ? 0.13 : -0.17, 0.7);
      if (g >= 3 && alto && Math.sin(t * 1.5 + x) > 0.3) en(0.34, f === 11 ? 0.5 : 0.48, 0.1, I.brillo);
      return;
    }
    case 46: {
      // Salas equipadas: n = tinte × 256 + forma × 8 + grado (mesa 11, arcón 12, banco 25, lámpara 26, tajo 27,
      // anaquel 28), de piedra, de madera o, la lámpara, de barro cocido.
      // Parte 3: el tinte dice el material (7 madera, 8 barro cocido; lo demás, piedra).
      // Parte 5: n >> 12 son los escalones que el material no dice (1 torneada o con herrajes; la vasija: 1 vidriada, 2 de
      // vidrio); el tinte 10 es el bronce, 12 el cobre de la lámpara blanca y 13 el hierro.
      const f = (n >> 3) & 31, g = n & 7, tinte = (n >> 8) & 15, extra = n >> 12, madera = tinte === 7;
      if (f === 26) {
        if (tinte === 12) {
          en(0, 0, 0, I.lamparaBlanca);
          en(0, 0.62, -0.3, I.luzBlanca);
        } else {
          en(0, 0, 0, tinte === 10 ? I.lamparaBronce : tinte === 8 ? I.lamparaBarro : I.lamparaPiedra);
          en(0, 0.62 + (alto ? Math.sin(t * 7 + x) * 0.015 : 0), -0.3, I.llama);
        }
      } else if (f === 7) en(0, 0, 0, I.vasijaSala, 0, 1, extra >= 2 ? 0x9fd4dc : extra === 1 ? 0x3f8a76 : 0xb8683a);
      else if (madera && extra > 0 && (f === 11 || f === 25)) en(0, 0, 0, f === 11 ? I.mesaTorneada : I.asientoTorneado);
      else if (madera) {
        en(0, 0, 0, f === 11 ? I.mesa : f === 12 ? I.arcon : f === 28 ? I.anaquelMadera : I.asientoMadera);
        if (f === 12 && extra > 0) en(0, 0, 0, I.herrajes);
      } else {
        en(0, 0, 0, f === 11 ? I.mesaPiedra : f === 12 ? I.arconPiedra : f === 27 ? I.tajoPiedra : f === 28 ? I.anaquelPiedra : I.asientoPiedra);
        if (f === 27 && (tinte === 10 || tinte === 13)) en(0, 0, 0, I.piezasTajo, 0, 1, tinte === 10 ? 0xc08a44 : 0x55585e);
      }
      if (g >= 3 && alto && Math.sin(t * 1.5 + y) > 0.3) en(0.3, f === 11 ? 0.52 : f === 28 ? 0.78 : f === 27 ? 0.5 : 0.34, 0.1, I.brillo);
      return;
    }
    case 16:
      en(0, 0, 0, I.nicho);
      en(0, 0.31, -0.4, I.piezaNicho, 0, 1, PIEZA_NICHO[n] ?? 0xaaa398);
      return;
    case 17:
      en(0, 0.1, 0.24, I.manta);
      motivo(0.15, 0.37, 0.6);
      return;
    case 18: en(0, 0, 0, I.tablas); return;
    case 19: {
      // El montón de leña: troncos en capas que se cruzan, más cuanto más combustible guardado (hasta 9).
      en(0, 0, 0, I.lenaBase);
      const c = Math.max(0, Math.min(9, Math.ceil(n / 3)));
      for (let j = 0; j < c; j++) {
        const capa = Math.floor(j / 3), q = j % 3;
        const g = capa & 1 ? PI / 2 : 0;
        const off = (q - 1) * 0.17;
        en(capa & 1 ? off : 0, 0.08 + capa * 0.14, capa & 1 ? -0.05 : off - 0.05, I.tronco, g, 0.95 + ruidoCasilla(x, y, j) * 0.1);
      }
      return;
    }
    case 20: en(0, 0, 0, n === 1 ? I.tumbaCavada : I.tumba); return;
  }
}

/** Los tipos que van contra la pared. */
const CONTRA = new Set([5, 9, 13, 14, 15, 16, 19, 46]);

export const objetos: Modelo3D = {
  clave: "objetos",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    capas.al(f);
    const t = f.ahora / 1000, alto = f.detalle === "alto", estilo = f.snap.estilo ?? -1;
    const z = capas.nivel, Y = -z;
    const vi = capas.get("vista");
    cadaUno(vi, 4, (k) => {
      const tipo = vi![k], x = vi![k + 1], y = vi![k + 2];
      const giro = CONTRA.has(tipo) ? giroContraPared(f.mapa, x, y, z) : (ruidoCasilla(x, y, 11) - 0.5) * 0.6;
      emitirObjeto(emitir, tipo, x, y, Y, vi![k + 3], giro, t, estilo, alto);
    });
    const of = capas.get("oficios");
    cadaUno(of, 3, (k) => emitirObjeto(emitir, of![k + 2], of![k], of![k + 1], Y, 0, 0, t, estilo, alto));
  },
};
