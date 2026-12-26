/**
 * Vista 3D, modelos: las obras solas (`Snapshot.obras`, de a cuatro: x, y, forma, estado; systems/obras.ts) y las
 * casillas "No aquí" (`Snapshot.noObras`). Formas: 0 hueco cavado, 1 jergón del corro, 2 jergón de rincón o nicho,
 * 3 jergón chico; +4 enrollado ("Aquí dormía"); +16 sobre su cama de madera (salas, parte 3); +64 con la piel de abrigo
 * de la casa encima (muros, parte 6); 8 rincón de tallado; 9 hoguera propuesta; 10 columna que la cava va a
 * levantar (el fuste fantasma). Estado 0 fantasma, 1 en
 * obra, 2 hecha. Lo que todavía no está va al 40 % (material fantasma) con un contorno de puntos color hueso, más
 * tupido si ya trabajan, y la chispa de "obra sola" que flota en la esquina; el hueco por cavar es la sombra del hueco.
 * "No aquí": una lámina ocre rayada, muy tenue, sobre el piso.
 */
import type { Emitir, FotoModelos, Modelo3D } from "./api";
import { Capas, cadaUno, juego, ruidoCasilla } from "./comun";
import type { Forja } from "./geo";

const PI = Math.PI;
const PAJA = 0xc9a55a, PAJA_CLARA = 0xead08c, CUERDA = 0x6b4a1e, PIEL = 0x7a5232, PIEL_CLARA = 0xa47a52;

const jergon = (k: Forja, chico: boolean) => {
  const w = chico ? 0.52 : 0.78, d = chico ? 0.34 : 0.5;
  k.caja(w, 0.1, d, PAJA, { vari: 0.1 });
  k.cil(d / 2, d / 2, w, PAJA, { y: 0.05, rz: PI / 2, s: [1, 0.25, 1], soloAlto: true });
  for (let j = -1; j <= 1; j++) k.caja(w * 0.8, 0.012, 0.015, PAJA_CLARA, { y: 0.1, z: j * d * 0.25, ry: 0.05 * j, ao: false, soloAlto: true });
  k.caja(w * 0.3, 0.06, d * 0.7, 0xd8c08a, { y: 0.1, x: -w * 0.32 }); // almohada de paja
};
// Salas equipadas, parte 3: la cama de madera, un armazón bajo de tablas con cuatro patas y cabecera, debajo del jergón.
const MADERA = 0x9a6a3a, MADERA_OSC = 0x5e3e20;
const marcoCama = (k: Forja) => {
  k.caja(0.86, 0.05, 0.58, MADERA, { y: 0.13 });
  for (const x of [-0.4, 0.4]) for (const z of [-0.26, 0.26]) k.caja(0.06, 0.15, 0.06, MADERA_OSC, { x, z });
  k.caja(0.06, 0.26, 0.58, MADERA_OSC, { x: -0.43, y: 0.12, soloAlto: true });
};
const enrollado = (k: Forja) => {
  k.cil(0.12, 0.12, 0.5, PAJA, { y: 0.12, rz: PI / 2 });
  k.cil(0.125, 0.125, 0.03, CUERDA, { y: 0.12, rz: PI / 2, ao: false });
};
const tallado = (k: Forja) => {
  k.cil(0.26, 0.3, 0.16, 0x8d8a84, { s: [1, 1, 0.7] });
  k.losa(0.3, 0.06, 0xb3b0a8, { y: 0.165, z: 0.0, ao: false });
  for (let j = 0; j < 6; j++) k.cono(0.05, 0.02, 0xe4ddc8, { x: Math.cos(j * 1.9) * 0.36, z: Math.sin(j * 1.9) * 0.32, lados: 3, ao: false });
  k.bola(0.08, 0x6e5a48, { x: 0.32, y: 0.06, z: -0.2, det: 0 });
};
const aro = (k: Forja) => {
  for (let j = 0; j < 6; j++) {
    const a = (j / 6) * 2 * PI;
    k.bola(0.09, 0x8d8a84, { x: Math.cos(a) * 0.3, y: 0.05, z: Math.sin(a) * 0.3, s: [1, 0.7, 1], det: 0 });
  }
};
const contorno = (n: number) => (k: Forja) => {
  // Puntos en el borde de la casilla (4 lados × n).
  for (let s = 0; s < 4; s++)
    for (let j = 0; j < n; j++) {
      const u = -0.42 + (j + 0.5) * (0.84 / n);
      const [x, z] = s === 0 ? [u, -0.42] : s === 1 ? [0.42, u] : s === 2 ? [-u, 0.42] : [-0.42, -u];
      k.caja(0.05, 0.03, 0.05, 0xefe4c8, { x, z, y: 0.01, ao: false, vari: 0 });
    }
};

const J = juego(6, 512, {
  jergon: [(k) => jergon(k, false)],
  jergonChico: [(k) => jergon(k, true)],
  marcoCama: [marcoCama],
  // Salas, parte 5: la cama torneada (+32): cuatro postes con su bulbo en las esquinas y la cabecera más alta.
  postesCama: [(k) => {
    for (const x of [-0.4, 0.4]) for (const z of [-0.26, 0.26]) {
      k.cil(0.025, 0.035, x < 0 ? 0.42 : 0.3, MADERA_OSC, { x, z, lados: k.alto ? 6 : 4 });
      k.bola(0.04, MADERA, { x, y: x < 0 ? 0.42 : 0.3, z, det: 0, soloAlto: true });
    }
  }],
  enrollado: [enrollado],
  tallado: [tallado],
  hueco: [(k) => k.losa(0.76, 0.76, 0x1c1814, { y: 0.012, ao: false, vari: 0 }), { sombra: false }],
  // Lo mismo, para lo que todavía no está (fantasma).
  jergonF: [(k) => jergon(k, false), { mat: "fantasma", sombra: false }],
  jergonChicoF: [(k) => jergon(k, true), { mat: "fantasma", sombra: false }],
  talladoF: [tallado, { mat: "fantasma", sombra: false }],
  aroF: [aro, { mat: "fantasma", sombra: false }],
  llamaF: [(k) => k.cono(0.12, 0.34, 0xff9a3c, { y: 0.05, ao: false, vari: 0 }), { mat: "fantasma", sombra: false }],
  puntos: [contorno(5), { sombra: false }],
  puntosObra: [contorno(9), { sombra: false }],
  columnaF: [(k) => {
    k.cil(0.34, 0.36, 0.1, 0xd8c8a0, { lados: 10 });
    k.cil(0.3, 0.3, 0.8, 0xd8c8a0, { y: 0.1, lados: 10 });
    k.cil(0.36, 0.34, 0.1, 0xd8c8a0, { y: 0.9, lados: 10 });
  }, { mat: "fantasma", sombra: false }],
  chispa: [(k) => k.punta(0.06, 0xefe4c8, { ao: false, vari: 0, s: [0.8, 1.2, 0.8] }), { mat: "brillo", sombra: false }],
  noAqui: [(k) => {
    k.losa(0.98, 0.98, 0xc49646, { y: 0.01, ao: false, vari: 0 });
    for (let j = -2; j <= 2; j++) k.caja(1.3 - Math.abs(j) * 0.4, 0.004, 0.04, 0x7a5a24, { x: j * 0.18, z: -j * 0.18, ry: PI / 4, y: 0.012, ao: false, vari: 0 });
  }, { mat: "tenue", sombra: false, max: 4096 }],
  // Muros, parte 6: la piel de abrigo de la casa, tendida sobre el jergón (al final: no corre las semillas de las otras).
  // En bajo, una lámina; en alto, el borde de pelo más claro y una punta doblada.
  piel: [(k) => {
    k.caja(0.5, 0.03, 0.46, PIEL, { vari: 0.12 });
    k.caja(0.52, 0.012, 0.05, PIEL_CLARA, { y: 0.03, z: 0.22, ao: false, soloAlto: true });
    k.caja(0.14, 0.02, 0.2, PIEL_CLARA, { y: 0.03, x: 0.2, z: -0.1, ry: 0.4, ao: false, soloAlto: true });
  }, { max: 256 }],
});
const I = J.I;
export const PARTES_OBRAS = J.nombres;
const capas = new Capas();

/** Emite una obra (forma, estado) en la casilla. Exportada para la galería. */
export function emitirObra(emitir: Emitir, x: number, y: number, Y: number, forma: number, estado: number, t: number): void {
  const X = x + 0.5, Z = y + 0.5;
  const ghost = estado !== 2;
  const col = forma === 10;
  const tall = forma === 8, hog = forma === 9 || col, f = forma & 3, roll = !hog && !tall && (forma & 4) !== 0;
  const g = (ruidoCasilla(x, y, 21) - 0.5) * 0.3;
  if (col) emitir(I.columnaF, X, Y, Z, 0);
  else if (hog) {
    emitir(I.aroF, X, Y, Z, 0);
    emitir(I.llamaF, X, Y, Z, 0, [1, 0.9 + 0.1 * Math.sin(t * 4), 1]);
  } else if (tall) emitir(ghost ? I.talladoF : I.tallado, X, Y, Z, g);
  else if (f !== 1 && ghost) emitir(I.hueco, X, Y, Z, 0);
  if (roll) emitir(I.enrollado, X - 0.18, Y, Z + 0.22, g);
  else if (f !== 0 && !tall && !hog) {
    const chico = f === 3;
    // Parte 3: sobre su cama de madera, el jergón va levantado.
    const cama = (forma & 16) !== 0 && !ghost;
    if (cama) emitir(I.marcoCama, X, Y, Z + 0.1, g);
    if (cama && (forma & 32) !== 0) emitir(I.postesCama, X, Y, Z + 0.1, g);
    emitir(ghost ? (chico ? I.jergonChicoF : I.jergonF) : chico ? I.jergonChico : I.jergon, X, Y + (cama ? 0.16 : 0), Z + 0.1, g);
    if ((forma & 64) !== 0 && !ghost) emitir(I.piel, X + 0.1, Y + (cama ? 0.16 : 0) + 0.1, Z + 0.1, g);
  }
  if (ghost) {
    emitir(estado === 1 ? I.puntosObra : I.puntos, X, Y, Z, 0, 1 + 0.02 * Math.sin(t * 2.4 + x * 0.7 + y * 0.3));
    emitir(I.chispa, X + 0.32, Y + 0.35 + 0.05 * Math.sin(t * 2 + x), Z - 0.32, t);
  }
}

export const obras: Modelo3D = {
  clave: "obras",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    capas.al(f);
    const Y = -capas.nivel, t = f.ahora / 1000;
    const ob = capas.get("obras");
    cadaUno(ob, 4, (k) => emitirObra(emitir, ob![k], ob![k + 1], Y, ob![k + 2], ob![k + 3], t));
    const no = capas.get("noObras");
    cadaUno(no, 2, (k) => emitir(I.noAqui, no![k] + 0.5, Y, no![k + 1] + 0.5, 0));
  },
};
