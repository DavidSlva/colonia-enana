/**
 * Vista 3D, modelos (fase 8e, tramo C6): lo que dejan las criaturas en el mapa y las Grandes. Lee `Snapshot.criaturas`
 * (`CriaturasVista` de src/core/criaturas/api.ts), que llega solo cuando cambia: el modelo guarda la última y el nivel
 * de la foto que la trajo (los rastros, nidos y velos son de ese nivel).
 *  - **Rastros (V2):** una pieza por tipo de `RASTROS` (huellas, muda, presa, raspadura, túnel de nieve, burbujas,
 *    piedra caliente, polvo, eco, tamborileo, pasto aplastado, piedras sueltas, velo, árboles tumbados). Las huellas
 *    toman el tamaño de su especie; el eco y el tamborileo son ondas finas que se abren; las burbujas suben.
 *  - **Nidos:** el montículo de roca masticada y cera clara de los tamborileros, en tres tamaños.
 *  - **Velos:** láminas blancas casi transparentes tendidas de pared a pared (material "velo"); el roto, en jirones.
 *  - **Grandes (V7):** `armarGrande` arma una geometría por bestia con sus piezas: cuerpo (8 siluetas) × piel o rasgo
 *    (10) × arma (8) × tamaño (3), con la herida vieja a la vista (el lado que dice la leyenda: un ojo que falta, la
 *    pinza partida, una cicatriz). Se arma una vez y queda en caché; en la escena va en una "ranura" (una parte con su
 *    geometría reservada que se rellena al llegar la bestia): una llamada de dibujo opaca y otra de lo que brilla.
 * Ejes y unidades como en api.ts. Una Grande se arma en la medida de "grande" (2 × 2 casillas, frente hacia +Z, la
 * izquierda de la bestia hacia +X) y se escala por su tamaño (`TAMANO_LADO` / 2).
 */
import * as THREE from "three";
import type { Detalle, Emitir, FotoModelos, Modelo3D, ParteModelo } from "./api";
import { juego, material, cadaUno } from "./comun";
import { Forja, tono, mezcla, type Col } from "./geo";
import {
  CUERPOS, RASTROS, RASTRO_STRIDE, NIDO_STRIDE, VELO_STRIDE, TAMANO_LADO,
  type Arma, type Cuerpo, type CriaturasVista, type GrandeVista, type Piel, type Tamano,
} from "../../core/criaturas/api";
import { ESPECIES_3D } from "./fauna";
import { FORMAS, HUESO } from "./grandes-forma";
import { clave, lim, NEUTRO, nuevaPostura, posar, type Canales } from "./grandes-mueve";
import { llegadaDe } from "./llegada";
import { peleaDe } from "./pelea";
import { cuerposTendidos } from "./huellas";
import { hashH } from "../huellas";

const PI = Math.PI;
const r = (k: (typeof RASTROS)[number]) => RASTROS.indexOf(k);

// ------------------------------------------------------------------------------------------------ rastros, nidos, velos

const { I, partes: partesPiezas } = juego(37, 64, {
  huellas: [(k) => {
    // Tres pares de hendiduras: el tamaño lo pone la especie (escala por instancia).
    for (let j = 0; j < 3; j++) for (const lx of [-1, 1]) k.caja(0.09, 0.012, 0.13, 0x2e241a, { x: lx * 0.1, z: -0.3 + j * 0.3 + (lx > 0 ? 0.1 : 0), vari: 0.15 });
  }, { sombra: false }],
  muda: [(k) => {
    // La piel que dejó: una vaina clara, enroscada.
    k.caja(0.16, 0.05, 0.46, 0xe4dcc4, { ry: 0.5 });
    k.caja(0.12, 0.04, 0.3, 0xd6ccb0, { x: 0.18, z: 0.14, ry: -0.6 });
    k.caja(0.1, 0.06, 0.16, 0xeee6d0, { x: -0.16, z: -0.2, ry: 1.2, soloAlto: true });
  }],
  presa: [(k) => {
    // Un animal a medio comer: huesos y un trozo de cuero (más extraño que sangriento).
    for (let j = 0; j < 3; j++) k.caja(0.3, 0.035, 0.04, 0xe6dec8, { z: -0.08 + j * 0.08, ry: 0.2 * j, vari: 0.1 });
    k.caja(0.24, 0.04, 0.2, 0x7a5236, { x: 0.12, z: 0.12, ry: 0.4 });
    k.caja(0.08, 0.06, 0.08, 0xd8d0ba, { x: -0.18, z: 0.1, soloAlto: true });
  }],
  raspadura: [(k) => {
    // Raspaduras en la roca: surcos claros en diagonal.
    for (let j = 0; j < 3; j++) k.caja(0.035, 0.012, 0.6, 0xc8c0b0, { x: -0.12 + j * 0.12, ry: 0.5, vari: 0.1 });
  }, { sombra: false }],
  tunel_nieve: [(k) => {
    // Montículos en hilera bajo la nieve.
    for (let j = 0; j < 3; j++) k.bola(0.2 - j * 0.03, 0xf2f6fa, { z: 0.36 - j * 0.36, s: [1, 0.45, 1.2], det: 0 });
  }],
  burbujas: [(k) => {
    for (let j = 0; j < 4; j++) k.bola(0.035 + (j & 1) * 0.02, 0xdfeef6, { x: Math.cos(j * 2.1) * 0.16, y: 0.02, z: Math.sin(j * 2.1) * 0.16, det: 0, ao: false, soloAlto: j > 2 });
    k.caja(0.5, 0.004, 0.5, 0xbcd8e4, { ry: 0.78, ao: false });
  }, { sombra: false }],
  piedra_caliente: [(k) => {
    k.caja(0.42, 0.05, 0.36, 0x2e2622, { ry: 0.3 });
    k.caja(0.2, 0.06, 0.18, 0x3a2e28, { x: 0.18, z: -0.12, ry: -0.4 });
  }],
  brasa: [(k) => {
    // La piedra caliente brilla por las grietas.
    k.caja(0.3, 0.01, 0.02, 0xff7a2a, { y: 0.055, ry: 0.5, ao: false, vari: 0 });
    k.caja(0.18, 0.01, 0.02, 0xff9a3a, { y: 0.055, x: 0.05, z: 0.08, ry: -0.6, ao: false, vari: 0 });
  }, { mat: "brillo", sombra: false }],
  polvo: [(k) => {
    for (let j = 0; j < 3; j++) k.bola(0.22 + j * 0.04, 0xc8b490, { x: (j - 1) * 0.22, y: 0.15 + j * 0.05, det: 0, ao: false });
  }, { mat: "humo", sombra: false }],
  onda: [(k) => {
    // Marca de sonido: dos aros finos (el eco y el tamborileo, que se abren). El color va por instancia.
    k.aro(0.32, 0.012, 0xffffff, { lados: k.alto ? 12 : 8, ao: false, vari: 0 });
    k.aro(0.2, 0.01, 0xffffff, { lados: k.alto ? 10 : 6, ao: false, vari: 0, soloAlto: true });
  }, { mat: "brilloSuave", sombra: false, colorPorInstancia: true }],
  pasto_aplastado: [(k) => {
    k.caja(0.96, 0.01, 0.96, 0xb8b070, { vari: 0.12, ao: false });
    for (let j = 0; j < 4; j++) k.caja(0.04, 0.012, 0.36, 0x9a9a5a, { x: -0.3 + j * 0.2, y: 0.01, ry: 0.5, ao: false, soloAlto: j > 1 });
  }, { sombra: false }],
  piedras_sueltas: [(k) => {
    for (let j = 0; j < 4; j++) k.caja(0.12 + (j % 2) * 0.06, 0.08, 0.12, 0x8a827a, { x: Math.cos(j * 1.9) * 0.24, z: Math.sin(j * 1.9) * 0.24, ry: j, soloAlto: j > 2 });
  }],
  veloChico: [(k) => {
    // Un jirón de velo en el suelo y un hilo colgando.
    k.caja(0.4, 0.5, 0.01, 0xf4f2ea, { y: 0.05, ry: 0.6, ao: false });
  }, { mat: "velo", sombra: false }],
  arboles_tumbados: [(k) => {
    k.cil(0.08, 0.1, 0.9, 0x6a4a30, { y: 0.1, rz: PI / 2 + 0.1, ry: 0.4 });
    k.cil(0.12, 0.13, 0.18, 0x5a3e28, { x: 0.45, z: -0.3 });
    k.caja(0.3, 0.2, 0.3, 0x4a7a3a, { x: -0.42, y: 0.04, z: 0.22, soloAlto: true });
  }],
  nido: [(k) => {
    // Montículo de roca masticada y cera clara con bocas redondas (la escala da los tres tamaños).
    k.cono(0.5, 0.6, 0x8a6a4a, { lados: k.alto ? 9 : 6 });
    k.bola(0.3, 0xa07a54, { y: 0.32, s: [1, 0.8, 1], det: 0 });
    for (let j = 0; j < 3; j++) k.caja(0.16, 0.1, 0.05, 0xe8dcb0, { x: Math.cos(j * 2.1) * 0.34, y: 0.12 + j * 0.08, z: Math.sin(j * 2.1) * 0.34, ry: -j * 2.1 + PI / 2 }); // cera
    for (let j = 0; j < 3; j++) k.cil(0.06, 0.06, 0.04, 0x1e1410, { x: Math.cos(j * 2.1 + 1) * 0.36, y: 0.18 + j * 0.06, z: Math.sin(j * 2.1 + 1) * 0.36, rx: PI / 2, ry: -(j * 2.1 + 1) + PI / 2, ao: false, soloAlto: j > 1 }); // bocas
  }],
  velo: [(k) => {
    // La lámina tendida de pared a pared: largo 1 en X (se estira por instancia), casi transparente.
    k.caja(1, 0.9, 0.01, 0xf6f4ee, { y: 0.06, ao: false, vari: 0.05 });
    for (let j = 0; j < 3; j++) k.caja(0.008, 0.9, 0.012, 0xffffff, { x: -0.3 + j * 0.3, y: 0.06, ao: false, vari: 0, soloAlto: j === 1 });
  }, { mat: "velo", sombra: false }],
  veloRoto: [(k) => {
    k.caja(0.34, 0.9, 0.01, 0xf6f4ee, { x: -0.33, y: 0.06, ao: false });
    k.caja(0.26, 0.5, 0.01, 0xf6f4ee, { x: 0.37, y: 0.46, ao: false });
    k.caja(0.01, 0.4, 0.01, 0xffffff, { x: 0.1, y: 0.5, rz: 0.3, ao: false });
  }, { mat: "velo", sombra: false }],
});

/** Parte de cada rastro (índice de RASTROS → parte), y la segunda (brillo) de la piedra caliente. */
const PARTE_RASTRO: readonly number[] = RASTROS.map((k) =>
  k === "eco" || k === "tamborileo" ? I.onda : k === "velo" ? I.veloChico : (I as Record<string, number>)[k]);
/** Color de la onda: el eco, gris azul; el tamborileo, ocre. */
const COLOR_ONDA = { eco: 0x9ab4d8, tamborileo: 0xd8a860 };

/** Tamaño de las huellas por especie (−1: una Grande). */
function escHuella(sp: number): number {
  if (sp < 0) return 2.4;
  const e = ESPECIES_3D[sp];
  return e ? Math.min(1.6, Math.max(0.35, (e.grueso * 4 + e.alto) * 1.1)) : 1;
}

// ------------------------------------------------------------------------------------------------ las Grandes

/** Lo que hace falta para armar una Grande (de `GrandeDef` o de `GrandeVista`). */
export interface FormaGrande {
  cuerpo: Cuerpo;
  piel?: Piel;
  arma?: Arma;
  tamano: Tamano;
  herida?: { lado: "izquierda" | "derecha" | null } | null;
}

/** Topes de "Lo que cuesta" (diseño de criaturas): una Grande ≤ 2500 triángulos en alto y ≤ 800 en bajo. */
export const GRANDE_TRIS: Readonly<Record<Detalle, number>> = { alto: 2500, bajo: 800, minimo: 800 };

/** Colores de cada piel: el cuerpo, su acento y lo que brilla. */
const PIEL_COLOR: Readonly<Record<Piel, { base: number; acento: number; brillo: number }>> = {
  pizarra: { base: 0x565c66, acento: 0x7a828c, brillo: 0xffc860 },
  muchos_ojos: { base: 0x5e4e64, acento: 0x7a6880, brillo: 0xc8ff7a },
  dormidora: { base: 0x6e6a58, acento: 0x8a9a5a, brillo: 0xffd87a },
  anfibia: { base: 0x3a5848, acento: 0x5a8068, brillo: 0xa8ffd8 },
  con_crias: { base: 0x765646, acento: 0xe8dcc0, brillo: 0xffb870 },
  luz_propia: { base: 0x34364e, acento: 0x5a5e86, brillo: 0x9ad8ff },
  cavadora: { base: 0x6a5038, acento: 0x3a2a1e, brillo: 0xffa860 },
  trepadora: { base: 0x5a5048, acento: 0x2e2824, brillo: 0xffc070 },
  olfato_sangre: { base: 0x6a3a34, acento: 0x3e2220, brillo: 0xff6a4a },
  vieja: { base: 0x8a8478, acento: 0xd8d0c0, brillo: 0xd8c890 },
};
const SIN_PIEL = { base: 0x6a6460, acento: 0x8a8480, brillo: 0xffc060 };

/** El armador de una Grande: las dos forjas (lo opaco y lo que brilla), los colores y por dónde va su rasgo. */
class Bestia {
  readonly k: Forja;
  readonly b: Forja;
  readonly alto: boolean;
  readonly c: { base: number; acento: number; brillo: number };
  /** Lado herido: +1 la izquierda de la bestia (+X), −1 la derecha, 0 ninguno. */
  readonly herido: number;
  readonly grandeza: number;
  /** Puntos del lomo (x, y, z), para la piel y las espinas; la cabeza (x, y, z, ancho) y la cola (x, y, z). */
  lomo: [number, number, number][] = [];
  cabeza: [number, number, number, number] = [0, 0.6, 1, 0.3];
  cola: [number, number, number] = [0, 0.3, -1];
  /** Pies (x, z) para el pisotón; boca (x, y, z). */
  pies: [number, number][] = [];
  boca: [number, number, number] = [0, 0.5, 1.1];
  constructor(readonly f: FormaGrande, d: Detalle) {
    this.k = new Forja(d, 7000 + CUERPOS_I[f.cuerpo]);
    this.b = new Forja(d, 7100);
    this.alto = d === "alto";
    this.c = f.piel ? PIEL_COLOR[f.piel] : SIN_PIEL;
    this.herido = f.herida?.lado === "izquierda" ? 1 : f.herida?.lado === "derecha" ? -1 : 0;
    this.grandeza = f.tamano === "colosal" ? 2 : f.tamano === "enorme" ? 1 : 0;
  }
  /** Los ojos de la cabeza: el del lado herido falta (una cuenca oscura con su cicatriz). */
  ojos(x: number, y: number, z: number, r = 0.045, color?: Col): void {
    for (const lx of [-1, 1]) {
      if (lx === this.herido) {
        this.k.caja(r * 2.2, r * 1.2, r, 0x14100e, { x: lx * x, y, z, ao: false });
        this.k.caja(0.02, r * 6, 0.02, 0xe8c8b8, { x: lx * (x + r), y: y - r * 2, z: z + 0.01, rz: lx * 0.5, ao: false });
      } else this.b.bola(r, color ?? this.c.brillo, { x: lx * x, y, z, det: 0, ao: false, vari: 0 });
    }
  }
  /** Una cicatriz larga en el lado herido (la que cuenta la leyenda). */
  cicatriz(y: number, z: number, ancho: number): void {
    if (!this.herido) return;
    this.k.caja(0.03, 0.04, 0.5, 0xe8d0c0, { x: this.herido * ancho, y, z, ry: 0.4, rx: 0.3, ao: false });
  }
}
const CUERPOS_I: Readonly<Record<Cuerpo, number>> = { serpentina: 0, mole: 1, alada: 2, coraza: 3, gusano: 4, seis_patas: 5, raigambre: 6, cresta: 7 };

const PIEL: Readonly<Record<Piel, (g: Bestia) => void>> = {
  pizarra(g) {
    // Losas como pizarra por el lomo (las puntas de piedra resbalan).
    for (const [x, y, z] of g.lomo) g.k.caja(0.34, 0.05, 0.3, tono(g.c.acento, 0.9), { x, y, z, rx: -0.35, ry: x * 0.5 });
  },
  muchos_ojos(g) {
    // Ojos por toda la cabeza y el frente: no se la sorprende.
    const [x, y, z, w] = g.cabeza;
    const n = g.alto ? 10 : 5;
    for (let j = 0; j < n; j++) {
      const a = j * 2.4;
      g.b.bola(0.032, g.c.brillo, { x: x + Math.cos(a) * w * 0.8, y: y + 0.05 + Math.sin(a) * w * 0.5, z: z + 0.08 + (j % 2) * 0.04, det: 0, ao: false, vari: 0 });
    }
    for (let j = 0; j < Math.min(3, g.lomo.length); j++) {
      const [lx, ly, lz] = g.lomo[j];
      g.b.bola(0.028, g.c.brillo, { x: lx + 0.1, y: ly + 0.02, z: lz, det: 0, ao: false, vari: 0, soloAlto: true });
    }
  },
  dormidora(g) {
    // Duerme décadas: liquen y piedritas sobre el lomo.
    for (let j = 0; j < g.lomo.length; j += g.alto ? 1 : 2) {
      const [x, y, z] = g.lomo[j];
      g.k.bola(0.14, j & 1 ? g.c.acento : tono(g.c.acento, 0.8), { x: x + 0.05, y: y - 0.02, z, s: [1.2, 0.4, 1], det: 0 });
    }
  },
  anfibia(g) {
    // Vive en el agua: aleta por el lomo y agallas.
    for (const [x, y, z] of g.lomo) g.k.caja(0.03, 0.2, 0.26, tono(g.c.acento, 1.05), { x, y, z });
    const [x, y, z, w] = g.cabeza;
    for (const lx of [-1, 1]) for (let j = 0; j < (g.alto ? 3 : 2); j++) g.k.caja(0.02, 0.1, 0.03, tono(g.c.base, 0.6), { x: x + lx * (w + 0.02), y: y - 0.1, z: z - 0.18 - j * 0.06, ao: false });
  },
  con_crias(g) {
    // Deja un nido: lleva una bolsa con huevos claros a la espalda.
    const [x, y, z] = g.lomo[Math.floor(g.lomo.length / 2)] ?? [0, 0.8, 0];
    g.k.bola(0.24, tono(g.c.base, 0.8), { x, y: y + 0.08, z, s: [1.2, 0.7, 1.1], det: 0 });
    for (let j = 0; j < (g.alto ? 5 : 3); j++) g.k.bola(0.08, g.c.acento, { x: x + Math.cos(j * 1.3) * 0.16, y: y + 0.18, z: z + Math.sin(j * 1.3) * 0.14, s: [1, 1.25, 1], det: 0 });
  },
  luz_propia(g) {
    // Brilla: manchas de luz por el cuerpo (se ve de lejos).
    for (let j = 0; j < g.lomo.length; j += g.alto ? 1 : 2) {
      const [x, y, z] = g.lomo[j];
      g.b.caja(0.12, 0.02, 0.12, g.c.brillo, { x: x + (j & 1 ? 0.1 : -0.1), y: y + 0.01, z, ry: j, ao: false, vari: 0 });
    }
  },
  cavadora(g) {
    // Llega por la roca: garras de pala adelante.
    const [x, , z] = g.boca;
    for (const lx of [-1, 1]) for (let j = 0; j < (g.alto ? 3 : 2); j++) g.k.caja(0.06, 0.04, 0.3, g.c.acento, { x: x + lx * (0.32 + j * 0.07), y: 0.04, z: z - 0.2, ry: lx * 0.2 });
  },
  trepadora(g) {
    // Entra por arriba: ganchos en el lomo y en los pies.
    for (const [x, y, z] of g.lomo) g.k.cono(0.04, 0.16, g.c.acento, { x, y, z, rx: -0.9 });
    for (let j = 0; j < Math.min(g.pies.length, g.alto ? 8 : 4); j++) g.k.cono(0.03, 0.1, g.c.acento, { x: g.pies[j][0], y: 0, z: g.pies[j][1] + 0.08, rx: PI / 2 });
  },
  olfato_sangre(g) {
    // La caza la despierta: hocico de narinas abiertas.
    const [x, y, z] = g.boca;
    g.k.caja(0.22, 0.12, 0.16, tono(g.c.base, 1.1), { x, y: y + 0.06, z: z - 0.04 });
    for (const lx of [-1, 1]) g.k.caja(0.05, 0.05, 0.02, 0x140c0a, { x: x + lx * 0.06, y: y + 0.13, z: z + 0.04, ao: false });
  },
  vieja(g) {
    // Lenta, con cicatrices viejas por el lomo.
    for (let j = 0; j < g.lomo.length; j += 2) {
      const [x, y, z] = g.lomo[j];
      g.k.caja(0.03, 0.02, 0.24, g.c.acento, { x: x + 0.08, y: y + 0.01, z, ry: 0.6, ao: false });
    }
  },
};

const ARMA: Readonly<Record<Arma, (g: Bestia) => void>> = {
  hiel(g) {
    // Hiel que quema: glándulas verdes que brillan apenas bajo la boca.
    const [x, y, z] = g.boca;
    for (const lx of [-1, 1]) g.b.bola(0.06, 0x8ac040, { x: x + lx * 0.12, y: y - 0.06, z: z - 0.1, det: 0, ao: false, vari: 0 });
  },
  polvo(g) {
    // Aliento de polvo: bolsas grises con bocas en el cuello.
    const [x, y, z, w] = g.cabeza;
    for (const lx of [-1, 1]) {
      g.k.bola(0.1, 0x9a9488, { x: x + lx * (w + 0.06), y: y - 0.16, z: z - 0.22, det: 0 });
      g.k.caja(0.05, 0.05, 0.02, 0x201c18, { x: x + lx * (w + 0.1), y: y - 0.16, z: z - 0.14, ao: false });
    }
  },
  espinas(g) {
    // Espinas de veneno por el lomo.
    for (const [x, y, z] of g.lomo) g.k.cono(0.05, 0.26, 0xd8d0b0, { x, y, z, rx: -0.4 });
  },
  cola(g) {
    // Cola que barre: un mazo de hueso al final.
    const [x, y, z] = g.cola;
    g.k.caja(0.38, 0.3, 0.34, tono(g.c.acento, 0.8), { x, y: Math.max(0, y - 0.15), z: z - 0.1, ry: 0.78 });
    for (const lx of [-1, 1]) g.k.cono(0.05, 0.18, 0xe0d8c0, { x: x + lx * 0.2, y: Math.max(0.05, y), z: z - 0.1, rz: lx * -PI / 2 });
  },
  abrazo(g) {
    // Abrazo: dos brazos largos que cuelgan adelante.
    const [x, y, z, w] = g.cabeza;
    for (const lx of [-1, 1]) {
      g.k.caja(0.08, Math.max(0.3, y * 0.8), 0.08, tono(g.c.base, 0.8), { x: x + lx * (w + 0.18), y: Math.max(0, y * 0.2), z: z - 0.2, rz: lx * 0.25 });
      g.k.caja(0.14, 0.06, 0.18, tono(g.c.base, 0.7), { x: x + lx * (w + 0.22), y: 0, z: z - 0.1 });
    }
  },
  chillido(g) {
    // Chillido: una gola de piel alrededor de la cabeza.
    const [x, y, z, w] = g.cabeza;
    const n = g.alto ? 8 : 5;
    for (let j = 0; j < n; j++) {
      const a = (j / (n - 1)) * PI;
      g.k.caja(0.04, 0.3, 0.02, tono(g.c.acento, 1.1), { x: x + Math.cos(a) * (w + 0.12), y: y + Math.sin(a) * 0.2 - 0.05, z: z - 0.14, rz: a - PI / 2 });
    }
  },
  pisoton(g) {
    // Pisotón: pies enormes y planos.
    for (let j = 0; j < Math.min(g.pies.length, g.alto ? 8 : 4); j++) g.k.caja(0.3, 0.1, 0.34, tono(g.c.base, 0.6), { x: g.pies[j][0], y: 0, z: g.pies[j][1] });
  },
  mordida(g) {
    // Mordida que no suelta: quijada con dientes.
    const [x, y, z] = g.boca;
    const n = g.alto ? 6 : 4;
    for (let j = 0; j < n; j++) g.k.cono(0.03, 0.1, 0xf0eadc, { x: x + (j - (n - 1) / 2) * 0.07, y: y + 0.02, z, rx: PI, lados: 4 });
  },
};

/** Lo que suma el tamaño: la enorme, más piel encima; la colosal, piedras de lo hondo en el lomo. */
function porTamano(g: Bestia): void {
  if (g.grandeza === 0) return;
  for (let j = 0; j < g.lomo.length; j += 3) {
    const [x, y, z] = g.lomo[j];
    if (g.grandeza === 2) g.k.caja(0.22, 0.18, 0.2, 0x4a4844, { x: x - 0.1, y: y - 0.04, z: z + 0.06, ry: j });
    else g.k.caja(0.16, 0.06, 0.2, tono(g.c.base, 0.85), { x: x - 0.12, y: y - 0.02, z, ry: j });
  }
}

// ------------------------------------------------------------------------------------------------ el esqueleto

/*
 * Peleas y monstruos, parte 2 ("Las ocho Grandes", 2026-12-26). Cada Grande es un esqueleto: sus piezas
 * (grandes-forma.ts) puestas por su cuerpo (grandes-mueve.ts), cada una con lo que le suma la piel, el arma, el tamaño y
 * la herida vieja (las mismas funciones PIEL, ARMA y porTamano de siempre, repartidas a la pieza más cercana en la
 * postura de reposo). En cada cuadro se posa y se escribe en su ranura (piel rígida en la CPU): sigue siendo una llamada
 * de dibujo opaca y otra de lo que brilla, y los triángulos son los de la ranura (el tope de `GRANDE_TRIS`).
 */

type Planos = { pos: Float32Array; nor: Float32Array; col: Float32Array };
/** Una pieza puesta del esqueleto: lo opaco y lo que brilla en su marco (con lo que le suma la piel y el arma). */
interface Hueso { pieza: string; op: Planos; br: Planos }
export interface Esqueleto { cuerpo: Cuerpo; alto: boolean; huesos: Hueso[]; trisOp: number; trisBr: number; herido: number }

/** Bocas y lenguas: no se tiñen con la piel. */
const SIN_TINTE = new Set([0x8a3430, 0x7a3a34, 0x9a3a34, 0x7a3434, 0xb0483e, 0x3a1614, 0xc23a2c]);
const luma = (c: number) => (((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11) / 255;
/** La piel tiñe las mismas piezas: los colores del diseño van hacia el de la piel, guardando su luz (hueso, negro y boca, no). */
function tinte(piel: Piel | undefined): (c: Col) => Col {
  if (!piel) return (c) => c;
  const base = PIEL_COLOR[piel].base, lb = Math.max(0.05, luma(base));
  return (c) => {
    if (typeof c !== "number" || c === HUESO || SIN_TINTE.has(c)) return c;
    const l = luma(c);
    if (l > 0.72 || l < 0.09) return c;
    return mezcla(c, tono(base, Math.max(0.45, Math.min(1.8, l / lb))), 0.5);
  };
}
class ForjaTinte extends Forja {
  constructor(d: Detalle, semilla: number, private readonly f: (c: Col) => Col) { super(d, semilla); }
  override geo(g0: THREE.BufferGeometry, c: Col, op?: Parameters<Forja["geo"]>[2]): this { return super.geo(g0, this.f(c), op); }
  // En el celular lo fino (cerdas, dientes, garras, varillas) va de tres lados.
  override cono(r: number, h: number, c: Col, op?: Parameters<Forja["cono"]>[3]): this { return super.cono(r, h, c, this.alto ? op : { ...op, lados: Math.min(3, op?.lados ?? 3) }); }
  override cil(r1: number, r2: number, h: number, c: Col, op?: Parameters<Forja["cil"]>[4]): this { return super.cil(r1, r2, h, c, this.alto ? op : { ...op, lados: Math.min(4, op?.lados ?? 4) }); }
}

/** Dónde lleva cada Grande lo que suma la piel y el arma: el lomo, la cabeza, la cola y los pies (por pieza puesta). */
interface Anclas { lomo: string; lomoDe?: (n: number, alto: boolean) => number[]; cabeza: string; cola: string; colaDe?: (n: number, alto: boolean) => number; pies?: string }
const reparte = (desde: number, hasta: number, k: number) => Array.from({ length: k }, (_, j) => Math.round(desde + ((hasta - desde) * j) / Math.max(1, k - 1)));
const ANCLAS: Readonly<Record<Cuerpo, Anclas>> = {
  serpentina: { lomo: "anillo", lomoDe: (n, A) => reparte(A ? 2 : 1, n - 2, A ? 6 : 4), cabeza: "cabeza", cola: "anillo", colaDe: (_, A) => (A ? 12 : 7) },
  mole: { lomo: "cuerpo", cabeza: "cabeza", cola: "cola", pies: "cana" },
  alada: { lomo: "cuerpo", cabeza: "cabeza", cola: "punta", pies: "pata" },
  coraza: { lomo: "caparazon", cabeza: "cara", cola: "caparazon", pies: "espina" },
  gusano: { lomo: "anillo", lomoDe: (n, A) => reparte(A ? 3 : 2, n - 2, 4), cabeza: "cuello", cola: "cola" },
  seis_patas: { lomo: "cuerpo", cabeza: "cabeza", cola: "aguijon", pies: "zarpa" },
  raigambre: { lomo: "masa", cabeza: "boca", cola: "masa", pies: "punta" },
  cresta: { lomo: "torso", cabeza: "cabeza", cola: "cola", colaDe: (n) => n - 1, pies: "pie" },
};

/** Pone los vértices de `a` (marco local) con la matriz `m` en `dst` desde el triángulo `t0`. Devuelve los triángulos. */
function escribir(a: Planos, m: Float32Array, dst: Planos, t0: number, max: number): number {
  const n = Math.min(a.pos.length / 9, max - t0);
  if (n <= 0) return 0;
  const [m0, m1, m2, m4, m5, m6, m8, m9, m10, tx, ty, tz] = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10], m[12], m[13], m[14]];
  // Normales: la inversa traspuesta (cofactores, con el signo del determinante); en espejo se da vuelta el triángulo.
  const c0 = m5 * m10 - m6 * m9, c1 = m6 * m8 - m4 * m10, c2 = m4 * m9 - m5 * m8;
  const c4 = m9 * m2 - m10 * m1, c5 = m10 * m0 - m8 * m2, c6 = m8 * m1 - m9 * m0;
  const c8 = m1 * m6 - m2 * m5, c9 = m2 * m4 - m0 * m6, c10 = m0 * m5 - m1 * m4;
  const det = m0 * c0 + m1 * c1 + m2 * c2, sg = det < 0 ? -1 : 1;
  const P = a.pos, Nn = a.nor, C = a.col, dp = dst.pos, dn = dst.nor, dc = dst.col;
  for (let t = 0; t < n; t++) for (let v = 0; v < 3; v++) {
    const s = (t * 3 + (sg < 0 && v ? 3 - v : v)) * 3, d = ((t0 + t) * 3 + v) * 3;
    const x = P[s], y = P[s + 1], z = P[s + 2];
    dp[d] = m0 * x + m4 * y + m8 * z + tx; dp[d + 1] = m1 * x + m5 * y + m9 * z + ty; dp[d + 2] = m2 * x + m6 * y + m10 * z + tz;
    const nx = Nn[s], ny = Nn[s + 1], nz = Nn[s + 2];
    const X = (c0 * nx + c4 * ny + c8 * nz) * sg, Y = (c1 * nx + c5 * ny + c9 * nz) * sg, Z = (c2 * nx + c6 * ny + c10 * nz) * sg;
    const l = Math.hypot(X, Y, Z) || 1;
    dn[d] = X / l; dn[d + 1] = Y / l; dn[d + 2] = Z / l;
    if (dc) { dc[d] = C[s]; dc[d + 1] = C[s + 1]; dc[d + 2] = C[s + 2]; }
  }
  return n;
}
/**
 * Lleva una geometría del mundo de reposo al marco de una pieza (la inversa de su matriz). Con `ancla`, lo del lomo:
 * se pega en ese punto con la orientación de la pieza (su z es el largo del cuerpo), no la que tiene en reposo; así la
 * aleta sigue al anillo de la serpiente aunque en reposo esté enroscada.
 */
function aLocal(g: THREE.BufferGeometry, m: Float32Array, ancla?: readonly [number, number, number]): Planos {
  const o = planos(g);
  if (ancla) {
    const sx = Math.hypot(m[0], m[1], m[2]) || 1, sy = Math.hypot(m[4], m[5], m[6]) || 1, sz = Math.hypot(m[8], m[9], m[10]) || 1;
    const c = aLocal(geoPunto(ancla), m).pos;
    const P = o.pos;
    for (let v = 0; v < P.length; v += 3) { P[v] = c[0] + (P[v] - ancla[0]) / sx; P[v + 1] = c[1] + (P[v + 1] - ancla[1]) / sy; P[v + 2] = c[2] + (P[v + 2] - ancla[2]) / sz; }
    return o;
  }
  const a = [m[0], m[1], m[2]], b = [m[4], m[5], m[6]], c = [m[8], m[9], m[10]];
  const cr = (u: number[], v: number[]) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const bc = cr(b, c), ca = cr(c, a), ab = cr(a, b), det = a[0] * bc[0] + a[1] * bc[1] + a[2] * bc[2];
  const P = o.pos, N = o.nor, C = o.col, pos = new Float32Array(P.length), nor = new Float32Array(P.length), col = new Float32Array(P.length);
  for (let t = 0; t < P.length / 9; t++) for (let v = 0; v < 3; v++) {
    const s = (t * 3 + (det < 0 && v ? 3 - v : v)) * 3, d = (t * 3 + v) * 3;
    const x = P[s] - m[12], y = P[s + 1] - m[13], z = P[s + 2] - m[14];
    pos[d] = (bc[0] * x + bc[1] * y + bc[2] * z) / det; pos[d + 1] = (ca[0] * x + ca[1] * y + ca[2] * z) / det; pos[d + 2] = (ab[0] * x + ab[1] * y + ab[2] * z) / det;
    const nx = N[s], ny = N[s + 1], nz = N[s + 2];
    const X = a[0] * nx + a[1] * ny + a[2] * nz, Y = b[0] * nx + b[1] * ny + b[2] * nz, Z = c[0] * nx + c[1] * ny + c[2] * nz, l = Math.hypot(X, Y, Z) || 1;
    nor[d] = X / l; nor[d + 1] = Y / l; nor[d + 2] = Z / l;
    col[d] = C[s]; col[d + 1] = C[s + 1]; col[d + 2] = C[s + 2];
  }
  return { pos, nor, col };
}
/** Un triángulo de un punto (para llevar el ancla al marco de la pieza con la misma cuenta). */
const geoPunto = (p: readonly [number, number, number]): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry(), a = new Float32Array([...p, ...p, ...p]);
  g.setAttribute("position", new THREE.BufferAttribute(a, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(9), 3));
  return g;
};
const juntar = (a: Planos, b: Planos): Planos => {
  if (!b.pos.length) return a;
  const j = (x: Float32Array, y: Float32Array) => { const o = new Float32Array(x.length + y.length); o.set(x); o.set(y, x.length); return o; };
  return { pos: j(a.pos, b.pos), nor: j(a.nor, b.nor), col: j(a.col, b.col) };
};
const VACIO: Planos = { pos: new Float32Array(0), nor: new Float32Array(0), col: new Float32Array(0) };

const cacheEsq = new Map<string, Esqueleto>();
const posturaTmp = nuevaPostura();
/** El esqueleto de una Grande: cuerpo × piel × arma × tamaño × herida, por detalle. Una vez (caché). */
export function esqueleto(f: FormaGrande, d: Detalle): Esqueleto {
  const key = claveGrande(f, d);
  const c = cacheEsq.get(key);
  if (c) return c;
  const alto = d === "alto";
  const herido = f.herida?.lado === "izquierda" ? 1 : f.herida?.lado === "derecha" ? -1 : 0;
  const forma = FORMAS[f.cuerpo], ti = tinte(f.piel), brillo = f.piel ? PIEL_COLOR[f.piel].brillo : forma.brillo;
  // Las piezas, una vez cada una.
  const piezas = new Map<string, { op: Planos; br: Planos }>();
  let sem = 9000;
  for (const [n, p] of Object.entries(forma.piezas)) {
    const k = new ForjaTinte(d, sem++, ti), b = new ForjaTinte(d, 9001, (c) => (typeof c === "number" && luma(c) > 0.3 ? brillo : c));
    p(k, b, { herido });
    piezas.set(n, { op: planos(k.hacer()), br: planos(b.hacer()) });
  }
  // La postura de reposo, y dónde queda cada pieza puesta.
  const pr = posar(f.cuerpo, { ...NEUTRO, herido }, alto, posturaTmp);
  const n = pr.n, mats = pr.m.slice(0, n).map((m) => m.slice()), nombres = pr.pieza.slice(0, n);
  const caja = nombres.map((nm, i) => {
    const pz = piezas.get(nm);
    if (!pz) throw new Error(`Grande ${f.cuerpo}: falta la pieza ${nm}`);
    const tmp: Planos = { pos: new Float32Array(pz.op.pos.length), nor: new Float32Array(pz.op.pos.length), col: new Float32Array(0) };
    escribir(pz.op, mats[i], { ...tmp, col: null as unknown as Float32Array }, 0, Infinity);
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let v = 0; v < tmp.pos.length; v += 3) {
      const x = tmp.pos[v], y = tmp.pos[v + 1], z = tmp.pos[v + 2];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    return { x0, y0, z0, x1, y1, z1, pos: tmp.pos };
  });
  const occ = (nm: string) => nombres.map((x, i) => (x === nm ? i : -1)).filter((i) => i >= 0);
  // Las anclas en el mundo de reposo (lomo, cabeza, boca, cola, pies) y a qué pieza puesta van.
  const A = ANCLAS[f.cuerpo];
  const anclas: { p: [number, number, number]; i: number; lomo?: boolean }[] = [];
  const lomo: [number, number, number][] = [];
  const lo = occ(A.lomo), elegidos = A.lomoDe ? A.lomoDe(lo.length, alto).map((j) => lo[Math.min(lo.length - 1, j)]) : [lo[0]];
  if (elegidos.length === 1) {
    const i = elegidos[0], b = caja[i], cx = (b.x0 + b.x1) / 2, K = alto ? 6 : 4;
    for (let j = 0; j < K; j++) {
      const z = b.z0 + (b.z1 - b.z0) * (0.18 + (0.64 * j) / (K - 1));
      let y = b.y0;
      for (let v = 0; v < b.pos.length; v += 3) if (Math.abs(b.pos[v + 2] - z) < 0.14 && Math.abs(b.pos[v] - cx) < 0.3 && b.pos[v + 1] > y) y = b.pos[v + 1];
      lomo.push([cx, y, z]);
      anclas.push({ p: [cx, y, z], i, lomo: true });
    }
  } else for (const i of elegidos) {
    const b = caja[i], p: [number, number, number] = [(b.x0 + b.x1) / 2, b.y1, (b.z0 + b.z1) / 2];
    lomo.push(p);
    anclas.push({ p, i, lomo: true });
  }
  const ic = occ(A.cabeza)[0], bc = caja[ic];
  const cabeza: [number, number, number, number] = [(bc.x0 + bc.x1) / 2, (bc.y0 + bc.y1) / 2, (bc.z0 + bc.z1) / 2, (bc.x1 - bc.x0) / 2];
  const boca: [number, number, number] = [cabeza[0], bc.y0 + (bc.y1 - bc.y0) * 0.3, bc.z1 - 0.04];
  anclas.push({ p: [cabeza[0], cabeza[1], cabeza[2]], i: ic }, { p: boca, i: ic });
  const co = occ(A.cola), icl = A.colaDe ? co[Math.min(co.length - 1, A.colaDe(co.length, alto))] : co[co.length - 1], bl = caja[icl];
  const cola: [number, number, number] = [(bl.x0 + bl.x1) / 2, (bl.y0 + bl.y1) / 2, bl.z0];
  anclas.push({ p: cola, i: icl });
  const pies: [number, number][] = [];
  if (A.pies) for (const i of occ(A.pies).slice(0, 8)) {
    const b = caja[i], x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
    pies.push([x, z]);
    anclas.push({ p: [x, 0, z], i });
  }
  // Lo que suma la piel, el arma, el tamaño y la herida: lo de siempre, cada cosa a la pieza puesta más cercana.
  // Por pieza y ancla del lomo (cada una con su orientación propia) o -1 (lo demás, con la inversa exacta).
  const extras = new Map<string, { i: number; ancla?: [number, number, number]; k: Forja; b: Forja }>();
  const forjaDe = (an: (typeof anclas)[number]) => {
    const key = `${an.i}|${an.lomo ? anclas.indexOf(an) : -1}`;
    let e = extras.get(key);
    if (!e) extras.set(key, (e = { i: an.i, ancla: an.lomo ? an.p : undefined, k: new Forja(d, 7300 + extras.size), b: new Forja(d, 7400 + extras.size) }));
    return e;
  };
  const despacha = (cual: "k" | "b") => new Proxy({ alto } as Record<string, unknown>, {
    get(t, m: string) {
      if (m === "alto") return alto;
      if (m === "tris") return 0;
      return (...a: unknown[]) => {
        const o = a[a.length - 1];
        const op = o && typeof o === "object" && !Array.isArray(o) ? (o as { x?: number; y?: number; z?: number }) : {};
        const x = op.x ?? 0, y = op.y ?? 0, z = op.z ?? 0;
        let mejor = anclas[0], dm = Infinity;
        for (const an of anclas) { const dd = (an.p[0] - x) ** 2 + (an.p[1] - y) ** 2 + (an.p[2] - z) ** 2; if (dd < dm) { dm = dd; mejor = an; } }
        (forjaDe(mejor)[cual] as unknown as Record<string, (...b: unknown[]) => unknown>)[m](...a);
        return t;
      };
    },
  });
  const g = new Bestia(f, d) as unknown as Bestia & { k: Forja; b: Forja; lomo: typeof lomo; cabeza: typeof cabeza; boca: typeof boca; cola: typeof cola; pies: typeof pies };
  Object.assign(g, { k: despacha("k"), b: despacha("b"), lomo, cabeza, boca, cola, pies });
  if (f.piel) PIEL[f.piel](g);
  if (f.arma) ARMA[f.arma](g);
  porTamano(g);
  if (lomo.length) { const b = caja[elegidos[Math.floor(elegidos.length / 2)]]; g.cicatriz((b.y0 + b.y1) / 2 + 0.1, (b.z0 + b.z1) / 2, (b.x1 - b.x0) / 2); }
  const huesos: Hueso[] = nombres.map((nm, i) => {
    const pz = piezas.get(nm)!;
    let op = pz.op, br = pz.br;
    for (const e of extras.values()) if (e.i === i) { op = juntar(op, aLocal(e.k.hacer(), mats[i], e.ancla)); br = juntar(br, aLocal(e.b.hacer(), mats[i], e.ancla)); }
    return { pieza: nm, op, br };
  });
  void VACIO;
  const out: Esqueleto = { cuerpo: f.cuerpo, alto, huesos, herido, trisOp: huesos.reduce((s, h) => s + h.op.pos.length / 9, 0), trisBr: huesos.reduce((s, h) => s + h.br.pos.length / 9, 0) };
  if (cacheEsq.size > 64) cacheEsq.clear();
  cacheEsq.set(key, out);
  return out;
}

/** Posa un esqueleto con sus canales en dos destinos (lo opaco y lo que brilla). Devuelve los triángulos de cada uno. */
export function posarEsqueleto(e: Esqueleto, c: Canales, op: Planos, br: Planos, conColor = true): [number, number] {
  const p = posar(e.cuerpo, c, e.alto, posturaTmp);
  if (p.n !== e.huesos.length) throw new Error(`Grande ${e.cuerpo}: la postura cambió de piezas`);
  let to = 0, tb = 0;
  const maxO = op.pos.length / 9, maxB = br.pos.length / 9;
  const sinCol = (d: Planos) => (conColor ? d : { pos: d.pos, nor: d.nor, col: null as unknown as Float32Array });
  for (let i = 0; i < p.n; i++) {
    to += escribir(e.huesos[i].op, p.m[i], sinCol(op), to, maxO);
    tb += escribir(e.huesos[i].br, p.m[i], sinCol(br), tb, maxB);
  }
  return [to, tb];
}

/** Una Grande armada: las dos geometrías en arreglos planos (posición, normal y color) y sus triángulos. */
export interface GrandeArmada {
  opaca: Planos;
  brillo: Planos;
  tris: number;
}
const cacheGrandes = new Map<string, GrandeArmada>();
/** Clave de la caché: lo que cambia la forma (no el tamaño de la escala ni el nombre). */
export const claveGrande = (f: FormaGrande, d: Detalle): string => `${d}|${f.cuerpo}|${f.piel ?? "-"}|${f.arma ?? "-"}|${f.tamano}|${f.herida?.lado ?? "-"}`;

const planos = (g: THREE.BufferGeometry): Planos => {
  const o = {
    pos: (g.getAttribute("position").array as Float32Array).slice(),
    nor: (g.getAttribute("normal").array as Float32Array).slice(),
    col: (g.getAttribute("color").array as Float32Array).slice(),
  };
  g.dispose();
  return o;
};

/**
 * Arma una Grande quieta (su postura de reposo): cuerpo × piel × arma × tamaño, con la herida vieja a la vista. Una vez
 * por forma y detalle (caché). Mide como "grande" (2 × 2 casillas); `escalaGrande` da la escala de su tamaño. La
 * galería y las pruebas la usan; en la partida la Grande se mueve (`esqueleto` + `posarEsqueleto`).
 */
export function armarGrande(f: FormaGrande, d: Detalle): GrandeArmada {
  const key = claveGrande(f, d);
  const c = cacheGrandes.get(key);
  if (c) return c;
  const e = esqueleto(f, d);
  const nuevo = (t: number): Planos => ({ pos: new Float32Array(t * 9), nor: new Float32Array(t * 9), col: new Float32Array(t * 9) });
  const op = nuevo(e.trisOp), br = nuevo(e.trisBr);
  posarEsqueleto(e, { ...NEUTRO, herido: e.herido }, op, br);
  const out: GrandeArmada = { opaca: op, brillo: br, tris: e.trisOp + e.trisBr };
  if (cacheGrandes.size > 64) cacheGrandes.clear();
  cacheGrandes.set(key, out);
  return out;
}
/** Escala de una Grande por su tamaño (se arma como "grande", de 2 casillas de lado). */
export const escalaGrande = (t: Tamano): number => TAMANO_LADO[t] / 2;

// ------------------------------------------------------------------------------------------------ ranuras de las Grandes

/**
 * Ranuras: geometrías reservadas (del tope de triángulos del detalle) donde se escribe, cada cuadro, la Grande posada.
 * En la partida hay como mucho una Grande en el mapa (`GRANDES_LOCAL_MAX`): 2 ranuras (una más para el cambio). La
 * galería pide más con `ranurasGrandes(n)` antes de armar los modelos.
 */
let RANURAS = 2;
export function ranurasGrandes(n: number): void {
  RANURAS = Math.max(1, Math.min(64, n | 0));
}
interface Ranura {
  opaca: THREE.BufferGeometry;
  brillo: THREE.BufferGeometry;
  clave: string;
  usada: number;
  /** Peleas, parte 7: posada quieta (la Grande tendida): no se vuelve a posar mientras guarde la misma. */
  quieta?: boolean;
}
/** Las ranuras del último `partes(d)` de cada detalle (el motor y la galería piden uno; las pruebas, varios). */
const ranurasDe: Partial<Record<Detalle, Ranura[]>> = {};

function geoReservada(tris: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const n of ["position", "normal", "color"]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(tris * 9), 3).setUsage(THREE.DynamicDrawUsage));
  g.setDrawRange(0, 0);
  // Alzada, con las alas abiertas o la cresta desplegada, cabe en esta esfera (medida "grande").
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.2, 0), 4);
  return g;
}
const planosDe = (g: THREE.BufferGeometry): Planos => ({
  pos: g.getAttribute("position").array as Float32Array,
  nor: g.getAttribute("normal").array as Float32Array,
  col: g.getAttribute("color").array as Float32Array,
});

/** La ranura de una Grande (la que ya la tiene, o la menos usada hace más tiempo), posada con estos canales. */
function ranuraDe(id: number, f: FormaGrande, d: Detalle, ahora: number, c: Canales, quieta = false): number {
  const ranuras = ranurasDe[d] ?? [];
  const key = `${id}|${claveGrande(f, d)}`;
  let k = -1, libre = 0;
  for (let i = 0; i < ranuras.length; i++) {
    if (ranuras[i].clave === key) { k = i; break; }
    if (ranuras[i].usada < ranuras[libre].usada) libre = i;
  }
  const nueva = k < 0;
  if (nueva) k = libre;
  const rn = ranuras[k];
  if (!rn) return -1;
  if (rn.usada === ahora && !nueva) return k; // ya posada en este cuadro
  // Peleas, parte 7: la que está quieta (la Grande tendida) no se vuelve a posar mientras siga en su ranura.
  if (quieta && !nueva && rn.quieta) { rn.usada = ahora; return k; }
  rn.quieta = quieta;
  const e = esqueleto(f, d);
  const [to, tb] = posarEsqueleto(e, c, planosDe(rn.opaca), planosDe(rn.brillo), nueva);
  for (const [g, t] of [[rn.opaca, to], [rn.brillo, tb]] as const) {
    (g.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute("normal") as THREE.BufferAttribute).needsUpdate = true;
    if (nueva) (g.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
    g.setDrawRange(0, t * 3);
  }
  rn.clave = key;
  rn.usada = ahora;
  return k;
}

// ------------------------------------------------------------------------------------------------ lo que hace cada una

/** Lo que la vista recuerda de cada Grande entre cuadros (solo vista: dónde va, su paso y hacia dónde mira). */
interface Andar { x: number; z: number; y: number; dx: number; dz: number; hx: number; hz: number; t0: number; ms: number; paso: number; anda: number; yaw: number; mira: number; ult: number }
const andares = new Map<number, Andar>();
const canal: Canales = { ...NEUTRO };
const angulo = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Largo del paso (casillas por vuelta de `paso`), por cuerpo: lo que recorre mueve las patas, no el reloj. */
const ZANCADA: Readonly<Record<Cuerpo, number>> = { serpentina: 1.2, mole: 0.9, alada: 0.8, coraza: 0.7, gusano: 1.2, seis_patas: 0.8, raigambre: 1.0, cresta: 0.75 };

/**
 * Los canales de una Grande en la pelea, por lo que el guion le hace hacer (la misma acción que a los demás, traducida
 * a su cuerpo): embiste = su ataque (arma, toca y vuelve), recibe = dolor, de rodillas = dolor y se encoge, cae o sale
 * despedida = se desploma de lado, huye = anda, el que ganó = ruge. Puro: lo prueba grandes.test.ts.
 */
export function canalesPelea(acc: string | undefined, k: number, t: number, sem: number, c: Canales): Canales {
  Object.assign(c, NEUTRO, { t, herido: c.herido });
  c.alza = 0.2 + 0.05 * Math.sin(t * 1.3);
  c.boca = 0.14 + 0.08 * Math.sin(t * 2.1);
  c.mira = Math.sin(t * 0.7) * 0.25;
  c.lado = sem & 1 ? -1 : 1;
  switch (acc) {
    case "embiste":
      c.ataca = lim(k);
      c.alza = clave([[0, 0.2], [0.4, 0.55], [0.6, 0.25], [1, 0.2]], k);
      c.boca = clave([[0, 0.15], [0.45, 0.95], [0.62, 0.95], [0.8, 0.1], [1, 0.14]], k);
      break;
    case "amago":
      c.ataca = lim(k) * 0.48;
      c.boca = 0.15 + 0.6 * Math.sin(lim(k) * Math.PI);
      break;
    case "bloquea": case "esquiva":
      c.alza = 0.2 + 0.3 * Math.sin(lim(k) * Math.PI);
      c.mira = (acc === "esquiva" ? 0.5 : -0.3) * Math.sin(lim(k) * Math.PI);
      break;
    case "recibe":
      c.dolor = clave([[0, 0], [0.12, 1], [0.6, 0.4], [1, 0]], k);
      c.boca = 0.2 + c.dolor * 0.6;
      break;
    case "rodilla":
      c.dolor = clave([[0, 0], [0.15, 1], [0.7, 0.5], [1, 0.35]], k);
      c.cae = clave([[0, 0], [0.3, 0.1], [1, 0.3]], k);
      c.alza = 0;
      c.boca = 0.2 + c.dolor * 0.6;
      break;
    case "cae": case "vuela":
      c.dolor = clave([[0, 0], [0.12, 1], [0.6, 0.4], [1, 0]], k);
      c.cae = clave([[0, 0], [0.2, 0.08], [0.85, 1]], k);
      c.alza = clave([[0, 0.2], [0.2, 0.5], [0.8, 0]], k);
      c.boca = clave([[0, 0.1], [0.3, 0.9], [1, 0.35]], k);
      c.ruge = clave([[0, 0], [0.25, 0.5], [0.6, 0]], k);
      c.mira = 0;
      break;
    case "huye":
      c.anda = 1;
      c.paso = k * 1.4;
      c.alza = 0;
      break;
    case "grito": {
      const r = clave([[0, 0], [0.35, 1], [1.8, 1], [2.3, 0], [3.4, 0]], k % 3.4);
      c.ruge = r; c.alza = Math.max(c.alza, r); c.boca = 0.1 + r * (0.85 + 0.1 * Math.sin(t * 23));
      break;
    }
  }
  return c;
}

/** La demo de una Grande sola (`?demo=grande&cual=n`): anda en círculo, se para y mira, ruge, ataca dos veces, recibe,
 *  cae, queda tendida y se levanta. Ciclo de 24,5 s. Devuelve también dónde está (corrimiento x, z) y su rumbo. */
export const DEMO_CICLO = 24.5;
export function canalesDemo(T: number, c: Canales): { ox: number; oz: number; yaw: number } {
  const q = T % DEMO_CICLO;
  Object.assign(c, NEUTRO, { t: T, herido: c.herido });
  let ox = 0, oz = 0, yaw = 0;
  if (q < 6) {
    // Anda una vuelta de radio 1,8 (hacia atrás de la cámara) y vuelve al centro.
    const a = (q / 6) * 2 * Math.PI;
    ox = Math.sin(a) * 1.8; oz = -1.8 + Math.cos(a) * 1.8;
    yaw = Math.atan2(Math.cos(a), -Math.sin(a));
    c.anda = 1; c.paso = (q * 1.9) / 0.9;
  } else {
    const s = q - 6;
    // Se vuelve hacia la cámara (+Z) en 0,6 s.
    yaw = Math.PI / 2 * (1 - lim(s / 0.6));
    c.anda = 1 - lim(s / 0.6);
    if (s < 2.5) { c.mira = Math.sin(s * 2.4) * 0.8; c.boca = 0.12; }
    else if (s < 5.9) { const r = clave([[0, 0], [0.4, 1], [2.3, 1], [3.0, 0]], s - 2.5); c.ruge = r; c.alza = r; c.boca = 0.08 + r * (0.85 + 0.12 * Math.sin(T * 23)); }
    else if (s < 11.1) { const k = ((s - 5.9) % 2.6) / 2.6; canalesPelea("embiste", lim(k / 0.85), T, s < 8.5 ? 0 : 1, c); }
    else if (s < 12.6) canalesPelea("recibe", (s - 11.1) / 1.5, T, 0, c);
    else if (s < 17.2) canalesPelea("cae", Math.min(1, (s - 12.6) / 1.3), T, 0, c);
    else { const k = (s - 17.2) / 1.3; c.cae = 1 - clave([[0, 0], [1, 1]], k); c.alza = 0.3 * Math.sin(lim(k) * Math.PI); c.boca = 0.2; }
  }
  return { ox, oz, yaw };
}

interface DemoGrande { x: number; y: number; z: number; cual: number; pelea?: boolean; piel?: Piel; arma?: Arma; t0?: number }
const demoGrande = (): DemoGrande | null => (globalThis as { __grandeDemo?: DemoGrande }).__grandeDemo ?? null;
/** Id de las Grandes de la demo (lejos de las de la partida). */
export const DEMO_GRANDE = 900000;

/** ¿Hay cuerpo para la Grande `id` (la vista la conoce, o es la de la demo)? Lo pregunta defensa.ts para esconder el bulto. */
export function grandeConCuerpo(f: FotoModelos, id: number): boolean {
  if (id >= DEMO_GRANDE && demoGrande()) return true;
  return !!f.snap.criaturas?.grandes.some((g) => g.id === id);
}
/** ¿Hay una Grande en el mapa local de esta foto? (la bestia acampada se dibuja ahí con su cuerpo, no con el bulto).
 *  Lee la foto (main.ts le pega siempre la última vista de criaturas), no lo que recuerda este módulo. */
export function grandeEnMapa(f: FotoModelos): boolean {
  return !!f.snap.criaturas?.grandes.some((g) => g.local && g.vida !== "muerta");
}

// ------------------------------------------------------------------------------------------------ el modelo

const N_PIEZAS = Object.keys(I).length;

/** La última vista de criaturas (llega solo cuando cambia) y el nivel de la foto que la trajo. */
let ultima: CriaturasVista | null = null;
let zUltima = 0;

function partes(d: Detalle): ParteModelo[] {
  const out = partesPiezas(d);
  const ranuras: Ranura[] = (ranurasDe[d] = []);
  const tope = GRANDE_TRIS[d];
  for (let i = 0; i < RANURAS; i++) ranuras.push({ opaca: geoReservada(tope), brillo: geoReservada(Math.ceil(tope / 4)), clave: "", usada: -1 });
  for (const rn of ranuras) out.push({ geometria: rn.opaca, material: material("opaca"), max: 1, sombra: true, colorPorInstancia: false, elegible: true });
  for (const rn of ranuras) out.push({ geometria: rn.brillo, material: material("brillo"), max: 1, colorPorInstancia: false });
  return out;
}

/** Dibuja una Grande posada en (X, Y, Z) del mundo (el centro de su lado), con su rumbo y su escala. */
function dibujar(id: number, f: FormaGrande, fm: FotoModelos, emitir: Emitir, X: number, Y: number, Z: number, yaw: number, c: Canales, quieta = false): void {
  const k = ranuraDe(id, f, fm.detalle, fm.ahora, c, quieta);
  if (k < 0) return;
  const s = escalaGrande(f.tamano);
  emitir(N_PIEZAS + k, X, Y, Z, yaw, s, undefined, -1000 - id);
  emitir(N_PIEZAS + (ranurasDe[fm.detalle]?.length ?? 0) + k, X, Y, Z, yaw, s);
}

/** La Grande en el mapa local: interpola el paso entre casillas, mueve las patas según lo recorrido y mira al más cercano. */
function enMapa(gv: GrandeVista, L: NonNullable<GrandeVista["local"]>, fm: FotoModelos, emitir: Emitir): void {
  if (L.z < fm.corte || L.z > fm.hasta) return;
  const lado = TAMANO_LADO[gv.tamano], t = fm.ahora / 1000;
  const hx = L.x + lado / 2, hz = L.y + lado / 2;
  let a = andares.get(gv.id);
  if (!a || fm.ahora - a.ult > 3000) a = { x: hx, z: hz, y: -L.z, dx: hx, dz: hz, hx, hz, t0: fm.ahora, ms: 1, paso: 0, anda: 0, yaw: L.yaw, mira: 0, ult: fm.ahora };
  if (a.hx !== hx || a.hz !== hz) { a.dx = a.x; a.dz = a.z; a.hx = hx; a.hz = hz; a.t0 = fm.ahora; a.ms = Math.min(900, Math.max(250, Math.hypot(hx - a.x, hz - a.z) * 420)); }
  const q = lim((fm.ahora - a.t0) / a.ms), nx = a.dx + (a.hx - a.dx) * q, nz = a.dz + (a.hz - a.dz) * q;
  const dt = Math.max(1, fm.ahora - a.ult) / 1000, dist = Math.hypot(nx - a.x, nz - a.z);
  if (dist > 0.002) a.yaw += angulo(Math.atan2(nx - a.x, nz - a.z) - a.yaw) * Math.min(1, dt * 6);
  else a.yaw += angulo(L.yaw - a.yaw) * Math.min(1, dt * 2);
  a.paso += dist / ZANCADA[gv.cuerpo];
  a.anda += ((dist / dt > 0.3 ? 1 : 0) - a.anda) * Math.min(1, dt * 5);
  a.x = nx; a.z = nz; a.y = -L.z; a.ult = fm.ahora;
  // Mira al colono más cercano (a menos de 8 casillas), si no, alrededor.
  let mira = Math.sin(t * 0.6 + gv.id) * 0.35, dmin = 64;
  for (const c of fm.colonos) {
    if (c.z !== L.z) continue;
    const ddx = c.x + 0.5 - a.x, ddz = c.y + 0.5 - a.z, dd = ddx * ddx + ddz * ddz;
    if (dd < dmin) { dmin = dd; mira = Math.max(-0.9, Math.min(0.9, angulo(Math.atan2(ddx, ddz) - a.yaw))); }
  }
  a.mira += (mira - a.mira) * Math.min(1, dt * 3);
  andares.set(gv.id, a);
  const lento = gv.piel === "vieja" || gv.piel === "dormidora" ? 0.5 : 1;
  Object.assign(canal, NEUTRO, { t: t * lento + gv.id, paso: a.paso, anda: a.anda, mira: a.mira, boca: 0.1 + 0.05 * Math.sin(t * 1.7), herido: gv.herida?.lado === "izquierda" ? 1 : gv.herida?.lado === "derecha" ? -1 : 0 });
  // Peleas, parte 3: al llegar sale de la tierra y ruge (src/tres/llegada.ts).
  const ll = llegadaDe(fm).grande;
  let y = a.y;
  if (ll && ll.id === gv.id) {
    y -= (1 - ll.sube) * ALTO_SALE * escalaGrande(gv.tamano);
    if (ll.ruge > 0) conRugido(canal, ll.ruge, t);
  }
  dibujar(gv.id, formaDe(gv), fm, emitir, a.x, y, a.z, a.yaw, canal);
}
/**
 * Peleas, parte 7 ("Huellas y fama"): la Grande que la colonia mató queda tendida unos días donde cayó, con su cuerpo
 * caído de lado (el canal `cae` de la parte 2, quieto: no se vuelve a posar mientras no cambie). Después la dibujan
 * como huesos src/tres/modelos/huellas.ts y src/tres/huellas.ts.
 */
function tendidas(f: FotoModelos, emitir: Emitir): void {
  for (const c of cuerposTendidos(f)) {
    const yaw = (hashH(c.g, c.t, 3) % 628) / 100;
    Object.assign(canal, NEUTRO, { t: 0, cae: 1, alza: 0, boca: 0.35, herido: c.herido, lado: c.g & 1 ? -1 : 1 });
    dibujar(c.g, { cuerpo: c.cuerpo, piel: c.piel, arma: c.arma, tamano: c.tamano, herida: null }, f, emitir, c.x + 0.5, -c.z, c.y + 0.5, yaw, canal, true);
  }
}
/** Cuánto se hunde una Grande "grande" antes de salir (lo que mide de alto, más o menos). */
const ALTO_SALE = 1.6;
/** El rugido de la llegada sobre lo que estaba haciendo: se alza, abre la boca y deja de andar. */
function conRugido(c: Canales, r: number, t: number): void {
  c.ruge = Math.max(c.ruge, r);
  c.alza = Math.max(c.alza, r);
  c.boca = Math.max(c.boca, 0.1 + r * (0.85 + 0.1 * Math.sin(t * 23)));
  c.anda *= 1 - r;
  c.mira *= 1 - r;
}
const formaDe = (gv: GrandeVista): FormaGrande => ({ cuerpo: gv.cuerpo, piel: gv.piel, arma: gv.arma, tamano: gv.tamano, herida: gv.herida ?? null });
const heridoDe = (gv: GrandeVista) => (gv.herida?.lado === "izquierda" ? 1 : gv.herida?.lado === "derecha" ? -1 : 0);

export const criaturas: Modelo3D = {
  clave: "criaturas",
  partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    const cv = f.snap.criaturas;
    if (cv && cv !== ultima) { ultima = cv; zUltima = f.snap.z; }
    const v = ultima;
    const t = f.ahora / 1000;
    // Peleas, parte 2: la Grande que pelea se dibuja donde pelea, con lo que el guion le hace hacer.
    const pf = peleaDe(f);
    const dm = demoGrande();
    let enPelea = -1;
    if (pf.grande) {
      const gid = pf.grande.id;
      const gv = gid >= DEMO_GRANDE && dm ? grandeDeDemo(dm) : v?.grandes.find((g) => g.id === gid);
      const ac = pf.actores.get(pf.grande.clave);
      if (gv && ac) {
        enPelea = gid;
        canal.herido = heridoDe(gv);
        canalesPelea(ac.acc, ac.k ?? 0, t, ac.sem ?? 0, canal);
        dibujar(gid, formaDe(gv), f, emitir, pf.grande.X + ac.ox, pf.grande.Y, pf.grande.Z + ac.oz, ac.yaw, canal);
      }
    }
    // La demo de una Grande sola.
    if (dm && !dm.pelea) {
      dm.t0 ??= f.ahora;
      const gv = grandeDeDemo(dm);
      canal.herido = heridoDe(gv);
      const p = canalesDemo((f.ahora - dm.t0) / 1000, canal);
      dibujar(gv.id, formaDe(gv), f, emitir, dm.x + 0.5 + p.ox, -dm.z, dm.y + 0.5 + p.oz, p.yaw, canal);
    }
    // Peleas, parte 3: la Grande de la demo de la llegada (`?demo=llegada&cual=n`).
    const gd = llegadaDe(f).grandeDemo;
    if (gd) {
      const gv = grandeDeDemo({ x: 0, y: 0, z: 0, cual: gd.cual, piel: gd.piel, arma: gd.arma });
      Object.assign(canal, NEUTRO, { t: gd.t + gd.cual, herido: heridoDe(gv), boca: 0.1 + 0.05 * Math.sin(gd.t * 1.7), mira: Math.sin(gd.t * 0.6) * 0.3 });
      if (gd.ruge > 0) conRugido(canal, gd.ruge, gd.t);
      if (gd.sube > 0.001) dibujar(gv.id, formaDe(gv), f, emitir, gd.X, gd.Y - (1 - gd.sube) * ALTO_SALE * escalaGrande(gv.tamano), gd.Z, gd.yaw, canal);
    }
    if (!v) return tendidas(f, emitir);
    if (zUltima >= f.corte && zUltima <= f.hasta) {
      const Y = -zUltima;
      cadaUno(v.rastros, RASTRO_STRIDE, (o) => {
        const x = v.rastros[o], y = v.rastros[o + 1], k = v.rastros[o + 2], sp = v.rastros[o + 3], dias = v.rastros[o + 4];
        const p = PARTE_RASTRO[k];
        if (p === undefined) return;
        const giro = ((x * 7 + y * 13) % 8) * 0.78;
        const X = x + 0.5, Z = y + 0.5;
        if (k === r("huellas")) emitir(p, X, Y + 0.005, Z, giro, escHuella(sp) * (dias > 2 ? 0.9 : 1));
        else if (k === r("eco") || k === r("tamborileo")) {
          // La onda se abre y se apaga; el tamborileo, más a menudo (tic, tic, tic).
          const per = k === r("eco") ? 2.2 : 0.9, a = ((t + x * 0.37) % per) / per;
          emitir(p, X, Y + 0.4 + (k === r("tamborileo") ? 0.3 : 0), Z, 0, 0.6 + a * 1.6, k === r("eco") ? COLOR_ONDA.eco : COLOR_ONDA.tamborileo);
        } else if (k === r("burbujas")) emitir(p, X, Y + 0.08 + Math.abs(Math.sin(t * 2 + x)) * 0.04, Z, giro, 1);
        else if (k === r("polvo")) emitir(p, X, Y + Math.sin(t + y) * 0.05, Z, t * 0.2 + giro, 1 + Math.sin(t * 0.7 + x) * 0.1);
        else {
          emitir(p, X, Y + 0.002, Z, giro, 1);
          if (k === r("piedra_caliente")) emitir(I.brasa, X, Y + 0.002, Z, giro, 1);
        }
      });
      cadaUno(v.nidos, NIDO_STRIDE, (o) => {
        const tam = v.nidos[o + 3];
        emitir(I.nido, v.nidos[o] + 0.5, Y, v.nidos[o + 1] + 0.5, (v.nidos[o] * 3) % 6, 0.6 + Math.max(0, Math.min(2, tam)) * 0.28);
      });
      cadaUno(v.velos, VELO_STRIDE, (o) => {
        const x0 = v.velos[o], y0 = v.velos[o + 1], x1 = v.velos[o + 2], y1 = v.velos[o + 3];
        const dx = x1 - x0, dy = y1 - y0, L = Math.max(1, Math.hypot(dx, dy));
        // El eje X de la pieza va de un extremo al otro: con giro θ, X local queda en (cos θ, −sin θ).
        const th = Math.atan2(-dy, dx), mece = Math.sin(t * 0.8 + x0) * 0.02;
        emitir(v.velos[o + 4] ? I.veloRoto : I.velo, (x0 + x1) / 2 + 0.5, Y, (y0 + y1) / 2 + 0.5, th + mece, [L, 1, 1]);
      });
    }
    for (const gv of v.grandes) {
      if (!gv.local || gv.vida === "muerta" || gv.id === enPelea) continue;
      enMapa(gv, gv.local, f, emitir);
    }
    tendidas(f, emitir);
  },
  luces(f, luz) {
    // La piedra caliente da una luz chica en alto (las demás brillan por su color).
    const v = ultima;
    if (!v || f.detalle !== "alto" || zUltima < f.corte || zUltima > f.hasta) return;
    cadaUno(v.rastros, RASTRO_STRIDE, (o) => {
      if (v.rastros[o + 2] === r("piedra_caliente")) luz(v.rastros[o] + 0.5, -zUltima + 0.3, v.rastros[o + 1] + 0.5, 3, 0.3);
    });
    for (const gv of v.grandes) if (gv.local && gv.piel === "luz_propia" && gv.vida !== "muerta") luz(gv.local.x + 1, -gv.local.z + 1.2, gv.local.y + 1, 6, 0.6);
  },
};

/** La Grande de la demo (`?demo=grande&cual=n`): una de las ocho, de tamaño "grande", con la piel y el arma que pida. */
function grandeDeDemo(dm: DemoGrande): GrandeVista {
  const cuerpo = CUERPOS[((dm.cual % 8) + 8) % 8];
  return { id: DEMO_GRANDE + (dm.cual & 7), nombre: "", glosa: "", epiteto: "", otros: [], cuerpo, tamano: "grande", texto: "", escalon: "llegada", vida: "ronda", sabe: "vista", dicen: false, apetito: null, aleja: null, leyenda: [], piel: dm.piel, arma: dm.arma };
}
/** Para la galería y las pruebas: colores de piel (la tarjeta los usa para el dibujo de la silueta). */
export const colorDePiel = (p?: Piel): number => (p ? PIEL_COLOR[p].base : SIN_PIEL.base);
void mezcla;
