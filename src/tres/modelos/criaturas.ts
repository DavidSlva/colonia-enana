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
import { juego, material, Marco, cadaUno } from "./comun";
import { Forja, tono, mezcla, type Col } from "./geo";
import {
  RASTROS, RASTRO_STRIDE, NIDO_STRIDE, VELO_STRIDE, TAMANO_LADO,
  type Arma, type Cuerpo, type CriaturasVista, type GrandeVista, type Piel, type Tamano,
} from "../../core/criaturas/api";
import { ESPECIES_3D } from "./fauna";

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

/** Pata de dos tramos (muslo y caña) que baja de (x, y, z) al suelo, abierta `abre` hacia afuera. */
function pata(g: Bestia, x: number, y: number, z: number, grueso: number, color: number, abre = 0.3): void {
  const s = Math.sign(x) || 1;
  const h = y * 0.55;
  g.k.caja(grueso, h + 0.04, grueso, color, { x, y: y - h, z, rz: -s * abre });
  g.k.caja(grueso * 0.85, y - h + 0.02, grueso * 0.85, tono(color, 0.85), { x: x + s * Math.sin(abre) * h, y: 0, z });
  g.pies.push([x + s * Math.sin(abre) * h, z]);
}

const CUERPO: Readonly<Record<Cuerpo, (g: Bestia) => void>> = {
  serpentina(g) {
    // Larga, de muchas costillas que se marcan bajo la piel, cabeza de quijada ancha.
    const { k, c } = g;
    const n = (g.alto ? 9 : 6) + g.grandeza * 2;
    for (let j = 0; j < n; j++) {
      const t = j / (n - 1), z = -1.1 + t * 1.9, x = Math.sin(t * PI * 1.6) * 0.28, w = 0.42 - Math.abs(t - 0.6) * 0.25;
      k.caja(w, w * 0.8, 2.1 / n + 0.06, j & 1 ? c.base : tono(c.base, 1.08), { x, y: 0, z, ry: Math.cos(t * PI * 1.6) * 0.5 });
      if (g.alto || j % 2 === 0) k.caja(w + 0.04, 0.03, 0.04, tono(c.base, 0.72), { x, y: w * 0.45, z, ry: Math.cos(t * PI * 1.6) * 0.5, soloAlto: j % 2 === 1 }); // costillas
      g.lomo.push([x, w * 0.8, z]);
    }
    k.caja(0.56, 0.22, 0.5, tono(c.base, 0.95), { y: 0.14, z: 0.98 }); // quijada ancha
    k.caja(0.5, 0.1, 0.46, tono(c.base, 0.75), { y: 0.04, z: 1.0 });
    g.cabeza = [0, 0.36, 1.0, 0.28];
    g.boca = [0, 0.12, 1.24];
    g.cola = [Math.sin(0) * 0.28, 0.1, -1.2];
    g.ojos(0.18, 0.34, 1.12);
    g.cicatriz(0.3, 0.6, 0.2);
  },
  mole(g) {
    // Bulto de cuatro patas cortas con el lomo cubierto de losas.
    const { k, c } = g;
    k.caja(1.2, 0.8, 1.7, c.base, { y: 0.26 });
    k.bola(0.62, tono(c.base, 1.05), { y: 0.8, s: [1, 0.55, 1.3], det: g.alto ? 1 : 0 });
    for (const lx of [-1, 1]) for (const z of [0.55, -0.55]) {
      k.caja(0.3, 0.32, 0.32, tono(c.base, 0.85), { x: lx * 0.48, y: 0, z });
      g.pies.push([lx * 0.48, z]);
    }
    k.caja(0.5, 0.38, 0.42, tono(c.base, 0.9), { y: 0.3, z: 1.0 });
    for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) g.lomo.push([(i - 0.5) * 0.5, 1.12 - Math.abs(j - 1) * 0.06, 0.5 - j * 0.5]);
    g.cabeza = [0, 0.56, 1.1, 0.24];
    g.boca = [0, 0.36, 1.24];
    g.cola = [0, 0.4, -0.9];
    g.ojos(0.16, 0.56, 1.22, 0.04);
    g.cicatriz(0.7, 0.3, 0.6);
  },
  alada(g) {
    // Alas de cuero sin plumas, patas de garfio, cuello corto; anida en lo alto.
    const { k, c } = g;
    k.caja(0.56, 0.5, 1.0, c.base, { y: 0.62 });
    k.caja(0.3, 0.3, 0.36, tono(c.base, 1.05), { y: 0.96, z: 0.6, rx: -0.3 }); // cuello corto
    k.caja(0.32, 0.24, 0.42, tono(c.base, 0.95), { y: 1.2, z: 0.82 });
    for (const lx of [-1, 1]) {
      const roto = lx === g.herido;
      // Dos varillas y la membrana (dos losas inclinadas); la del lado herido, rasgada.
      k.caja(1.2, 0.05, 0.06, tono(c.base, 0.7), { x: lx * 0.84, y: 1.08, z: 0.1, rz: lx * 0.35 });
      k.caja(1.1, 0.03, roto ? 0.4 : 0.9, tono(c.acento, 0.9), { x: lx * 0.82, y: 1.0, z: roto ? 0.1 : -0.25, rz: lx * 0.35 });
      if (g.alto) k.caja(0.9, 0.03, 0.5, tono(c.acento, 0.8), { x: lx * 0.6, y: 0.86, z: -0.6, rz: lx * 0.25 });
      pata(g, lx * 0.2, 0.42, -0.1, 0.1, tono(c.base, 0.8), 0.15);
      for (let j = 0; j < (g.alto ? 3 : 2); j++) k.cono(0.03, 0.12, 0x1e1814, { x: lx * 0.24 + (j - 1) * 0.04, y: 0, z: 0.0, rx: PI / 2 }); // garfios
    }
    k.cono(0.12, 0.7, tono(c.base, 0.85), { y: 0.66, z: -0.5, rx: -PI / 2 - 0.2 });
    g.lomo.push([0, 1.12, 0.2], [0, 1.1, -0.1], [0, 1.06, -0.4]);
    g.cabeza = [0, 1.32, 0.86, 0.2];
    g.boca = [0, 1.22, 1.06];
    g.cola = [0, 0.5, -1.15];
    g.ojos(0.13, 1.32, 0.98, 0.04);
    g.cicatriz(0.8, 0, 0.3);
  },
  coraza(g) {
    // Caparazón de roca, ocho patas, dos pinzas desiguales (la del lado herido, partida).
    const { k, c } = g;
    k.bola(0.8, c.base, { y: 0.4, s: [1.05, 0.55, 1.15], det: g.alto ? 1 : 0 });
    for (let j = 0; j < (g.alto ? 6 : 3); j++) k.caja(0.34, 0.14, 0.3, tono(c.acento, 0.9 + (j % 3) * 0.06), { x: Math.cos(j * 2.4) * 0.4, y: 0.76, z: Math.sin(j * 2.4) * 0.45, ry: j }); // roca del caparazón
    for (const lx of [-1, 1]) for (let j = 0; j < 4; j++) {
      const z = 0.45 - j * 0.3;
      k.caja(0.5, 0.06, 0.07, tono(c.base, 0.75), { x: lx * 0.82, y: 0.32, z, rz: lx * -0.5, ry: lx * (j - 1.5) * 0.25 });
      if (g.alto || j % 2 === 0) k.caja(0.05, 0.36, 0.05, tono(c.base, 0.65), { x: lx * 1.06, y: 0, z, rz: lx * 0.2 });
      g.pies.push([lx * 1.06, z]);
    }
    // Pinzas desiguales: la derecha (−X) más grande. La del lado herido queda partida (sin la punta).
    for (const lx of [-1, 1]) {
      const gr = lx < 0 ? 1.25 : 0.85, partida = lx === g.herido;
      k.caja(0.12 * gr, 0.12 * gr, 0.5, tono(c.base, 0.9), { x: lx * 0.45, y: 0.32, z: 0.82, ry: lx * -0.3 });
      k.caja(0.22 * gr, 0.18 * gr, 0.3, tono(c.acento, 0.85), { x: lx * 0.56, y: 0.3, z: 1.1 });
      if (!partida) {
        k.caja(0.08 * gr, 0.06 * gr, 0.36 * gr, tono(c.acento, 0.7), { x: lx * 0.6 - 0.05, y: 0.42, z: 1.28 + 0.1 * gr, ry: 0.2 });
        k.caja(0.08 * gr, 0.06 * gr, 0.3 * gr, tono(c.acento, 0.7), { x: lx * 0.6 + 0.05, y: 0.3, z: 1.26 + 0.08 * gr, ry: -0.2 });
      } else k.caja(0.2 * gr, 0.04, 0.04, 0xe8d8c8, { x: lx * 0.56, y: 0.48, z: 1.25, ao: false }); // el muñón claro
    }
    for (let j = 0; j < 4; j++) g.lomo.push([(j - 1.5) * 0.3, 0.84, (j & 1) * 0.3 - 0.15]);
    g.cabeza = [0, 0.5, 0.86, 0.3];
    g.boca = [0, 0.36, 0.96];
    g.cola = [0, 0.3, -0.9];
    g.ojos(0.14, 0.62, 0.92, 0.05);
  },
  gusano(g) {
    // Tubo sin patas con la boca redonda de dientes en anillos.
    const { k, c } = g;
    const n = (g.alto ? 7 : 5) + g.grandeza;
    for (let j = 0; j < n; j++) {
      const t = j / (n - 1), z = -1.1 + t * 1.8, y = 0.3 + Math.sin(t * PI) * 0.25, rr = 0.36 + Math.sin(t * PI) * 0.06;
      k.cil(rr, rr, 2.0 / n + 0.04, j & 1 ? c.base : tono(c.base, 0.9), { y: y - rr, z, rx: PI / 2 + (t - 0.5) * 0.5, lados: g.alto ? 8 : 6 });
      g.lomo.push([0, y + rr * 0.9, z]);
    }
    // La boca: un aro de dientes que mira hacia adelante.
    k.cil(0.42, 0.38, 0.14, tono(c.base, 0.7), { y: 0.62, z: 0.78, rx: PI / 2 + 0.4, lados: g.alto ? 10 : 6 });
    k.cil(0.3, 0.3, 0.02, 0x14100e, { y: 0.64, z: 0.86, rx: PI / 2 + 0.4, lados: g.alto ? 10 : 6, ao: false });
    const dn = g.alto ? 10 : 6;
    for (let j = 0; j < dn; j++) {
      const a = (j / dn) * 2 * PI;
      k.cono(0.04, 0.14, 0xeee6d2, { x: Math.cos(a) * 0.32, y: 0.66 + Math.sin(a) * 0.3, z: 0.86, rx: PI / 2 + 0.4, lados: 4 });
    }
    g.cabeza = [0, 0.7, 0.8, 0.38];
    g.boca = [0, 0.7, 0.92];
    g.cola = [0, 0.3, -1.2];
    // Ciega: sin ojos. La herida, un tajo en el lado.
    g.cicatriz(0.6, 0.2, 0.36);
  },
  seis_patas(g) {
    // Fiera de seis patas, cuello largo y cabeza estrecha.
    const { k, c } = g;
    k.caja(0.62, 0.46, 1.5, c.base, { y: 0.66 });
    for (const lx of [-1, 1]) for (const z of [0.55, 0, -0.55]) pata(g, lx * 0.3, 0.72, z, 0.12, tono(c.base, 0.82), 0.35);
    k.caja(0.22, 0.9, 0.24, tono(c.base, 1.05), { y: 0.9, z: 0.78, rx: 0.65 });
    k.caja(0.18, 0.16, 0.5, tono(c.base, 0.95), { y: 1.56, z: 1.24 });
    k.cono(0.12, 0.6, tono(c.base, 0.85), { y: 0.86, z: -0.76, rx: -PI / 2 - 0.3 });
    for (let j = 0; j < 4; j++) g.lomo.push([0, 1.12, 0.6 - j * 0.38]);
    g.cabeza = [0, 1.66, 1.3, 0.16];
    g.boca = [0, 1.56, 1.5];
    g.cola = [0, 0.7, -1.2];
    g.ojos(0.09, 1.68, 1.36, 0.035);
    g.cicatriz(0.86, 0.2, 0.31);
  },
  raigambre(g) {
    // Masa de raíces y carne que se arrastra y se planta.
    const { k, c } = g;
    k.bola(0.7, c.base, { y: 0.56, s: [1.1, 0.75, 1.1], det: g.alto ? 1 : 0 });
    k.bola(0.36, tono(c.base, 1.1), { x: 0.3, y: 0.98, z: 0.2, det: 0 });
    if (g.alto) k.bola(0.3, tono(c.base, 0.9), { x: -0.34, y: 0.9, z: -0.24, det: 0 });
    const n = g.alto ? 12 : 7;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * 2 * PI + 0.3;
      // Raíces que bajan al suelo y se hunden (se plantan).
      k.caja(0.09, 0.08, 0.9, 0x5a4630, { x: Math.cos(a) * 0.7, y: 0.18, z: Math.sin(a) * 0.7, ry: -a + PI / 2, rx: 0.35 });
      if (g.alto && j % 2 === 0) k.caja(0.05, 0.05, 0.5, 0x4a3a26, { x: Math.cos(a) * 1.08, y: 0, z: Math.sin(a) * 1.08, ry: -a + PI / 2 + 0.4 });
      g.pies.push([Math.cos(a) * 0.9, Math.sin(a) * 0.9]);
    }
    for (let j = 0; j < 4; j++) g.lomo.push([Math.cos(j * 1.6) * 0.4, 1.0, Math.sin(j * 1.6) * 0.4]);
    g.cabeza = [0, 0.8, 0.62, 0.3];
    g.boca = [0, 0.6, 0.76];
    g.cola = [0, 0.4, -0.7];
    g.ojos(0.2, 0.86, 0.66, 0.05);
    g.cicatriz(0.6, 0, 0.6);
  },
  cresta(g) {
    // Lagarto erguido sobre dos patas, con una cresta de espinas que se abre.
    const { k, c } = g;
    k.caja(0.5, 0.9, 0.5, c.base, { y: 0.66, rx: 0.35 });
    for (const lx of [-1, 1]) {
      pata(g, lx * 0.24, 0.74, -0.15, 0.16, tono(c.base, 0.85), 0.2);
      k.caja(0.06, 0.3, 0.06, tono(c.base, 0.8), { x: lx * 0.3, y: 1.02, z: 0.4, rx: -0.9 }); // brazos chicos
    }
    k.caja(0.3, 0.3, 0.5, tono(c.base, 0.95), { y: 1.5, z: 0.46 });
    k.cono(0.16, 1.1, tono(c.base, 0.85), { y: 0.4, z: -0.4, rx: -PI / 2 - 0.35 });
    // La cresta: espinas en abanico de la cabeza a la espalda.
    const n = g.alto ? 7 : 4;
    for (let j = 0; j < n; j++) k.cono(0.05, 0.36 - Math.abs(j - n / 2) * 0.03, tono(c.acento, 1), { y: 1.78 - j * 0.16, z: 0.36 - j * 0.12, rx: -0.5 - j * 0.12 });
    for (let j = 0; j < 3; j++) g.lomo.push([0, 1.4 - j * 0.3, 0.1 - j * 0.15]);
    g.cabeza = [0, 1.6, 0.6, 0.18];
    g.boca = [0, 1.52, 0.74];
    g.cola = [0, 0.2, -1.4];
    g.ojos(0.13, 1.66, 0.66, 0.035);
    g.cicatriz(1.0, 0.1, 0.26);
  },
};

const PIEL: Readonly<Record<Piel, (g: Bestia) => void>> = {
  pizarra(g) {
    // Losas como pizarra por el lomo (las puntas de piedra resbalan).
    for (const [x, y, z] of g.lomo) g.k.caja(0.34, 0.05, 0.3, tono(g.c.acento, 0.9), { x, y, z, rx: -0.35, ry: x * 0.5 });
  },
  muchos_ojos(g) {
    // Ojos por toda la cabeza y el frente: no se la sorprende.
    const [x, y, z, w] = g.cabeza;
    const n = g.alto ? 10 : 6;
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

/** Una Grande armada: las dos geometrías en arreglos planos (posición, normal y color) y sus triángulos. */
export interface GrandeArmada {
  opaca: { pos: Float32Array; nor: Float32Array; col: Float32Array };
  brillo: { pos: Float32Array; nor: Float32Array; col: Float32Array };
  tris: number;
}
const cacheGrandes = new Map<string, GrandeArmada>();
/** Clave de la caché: lo que cambia la forma (no el tamaño de la escala ni el nombre). */
export const claveGrande = (f: FormaGrande, d: Detalle): string => `${d}|${f.cuerpo}|${f.piel ?? "-"}|${f.arma ?? "-"}|${f.tamano}|${f.herida?.lado ?? "-"}`;

const planos = (g: THREE.BufferGeometry) => {
  const o = {
    pos: (g.getAttribute("position").array as Float32Array).slice(),
    nor: (g.getAttribute("normal").array as Float32Array).slice(),
    col: (g.getAttribute("color").array as Float32Array).slice(),
  };
  g.dispose();
  return o;
};

/**
 * Arma una Grande: cuerpo × piel × arma × tamaño, con la herida vieja a la vista. Una vez por forma y detalle (caché).
 * Mide como "grande" (2 × 2 casillas); `escalaGrande` da la escala de su tamaño.
 */
export function armarGrande(f: FormaGrande, d: Detalle): GrandeArmada {
  const key = claveGrande(f, d);
  const c = cacheGrandes.get(key);
  if (c) return c;
  const g = new Bestia(f, d);
  CUERPO[f.cuerpo](g);
  if (f.piel) PIEL[f.piel](g);
  if (f.arma) ARMA[f.arma](g);
  porTamano(g);
  const tris = g.k.tris + g.b.tris;
  const out: GrandeArmada = { opaca: planos(g.k.hacer()), brillo: planos(g.b.hacer()), tris };
  if (cacheGrandes.size > 64) cacheGrandes.clear();
  cacheGrandes.set(key, out);
  return out;
}
/** Escala de una Grande por su tamaño (se arma como "grande", de 2 casillas de lado). */
export const escalaGrande = (t: Tamano): number => TAMANO_LADO[t] / 2;

// ------------------------------------------------------------------------------------------------ ranuras de las Grandes

/**
 * Ranuras: geometrías reservadas (del tope de triángulos del detalle) que se rellenan con la Grande que toca. En la
 * partida hay como mucho una Grande en el mapa (`GRANDES_LOCAL_MAX`): 2 ranuras (una más para el cambio). La galería
 * pide más con `ranurasGrandes(n)` antes de armar los modelos.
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
}
/** Las ranuras del último `partes(d)` de cada detalle (el motor y la galería piden uno; las pruebas, varios). */
const ranurasDe: Partial<Record<Detalle, Ranura[]>> = {};

function geoReservada(tris: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const n of ["position", "normal", "color"]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(tris * 9), 3).setUsage(THREE.DynamicDrawUsage));
  g.setDrawRange(0, 0);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3);
  return g;
}
function rellenar(g: THREE.BufferGeometry, a: { pos: Float32Array; nor: Float32Array; col: Float32Array }): void {
  const max = (g.getAttribute("position").array as Float32Array).length;
  const n = Math.min(max, a.pos.length);
  for (const [k, v] of [["position", a.pos], ["normal", a.nor], ["color", a.col]] as const) {
    const at = g.getAttribute(k) as THREE.BufferAttribute;
    (at.array as Float32Array).set(v.subarray(0, n));
    at.needsUpdate = true;
  }
  g.setDrawRange(0, n / 3);
}

/** La ranura de una Grande (la que ya la tiene, o la menos usada hace más tiempo). */
function ranuraDe(f: FormaGrande, d: Detalle, ahora: number): number {
  const ranuras = ranurasDe[d] ?? [];
  const key = claveGrande(f, d);
  let libre = 0;
  for (let i = 0; i < ranuras.length; i++) {
    if (ranuras[i].clave === key) { ranuras[i].usada = ahora; return i; }
    if (ranuras[i].usada < ranuras[libre].usada) libre = i;
  }
  const rn = ranuras[libre];
  if (!rn) return -1;
  const a = armarGrande(f, d);
  rellenar(rn.opaca, a.opaca);
  rellenar(rn.brillo, a.brillo);
  rn.clave = key;
  rn.usada = ahora;
  return libre;
}

// ------------------------------------------------------------------------------------------------ el modelo

const N_PIEZAS = Object.keys(I).length;
const mc = new Marco();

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

function grandes(f: FormaGrande & { local: NonNullable<GrandeVista["local"]> }, fm: FotoModelos, emitir: Emitir, id: number): void {
  const L = f.local;
  if (L.z < fm.corte || L.z > fm.hasta) return;
  const k = ranuraDe(f, fm.detalle, fm.ahora);
  if (k < 0) return;
  const lado = TAMANO_LADO[f.tamano];
  const s = escalaGrande(f.tamano);
  // Respira despacio (más despacio la vieja y la dormidora).
  const lento = f.piel === "vieja" || f.piel === "dormidora" ? 0.5 : 1;
  const resp = 1 + Math.sin((fm.ahora / 1000) * 1.3 * lento + id) * 0.012;
  mc.fijar(L.x + lado / 2, -L.z, L.y + lado / 2, L.yaw, 0, s);
  emitir(N_PIEZAS + k, mc.X, mc.Y, mc.Z, L.yaw, [s, s * resp, s], undefined, -1000 - id);
  emitir(N_PIEZAS + (ranurasDe[fm.detalle]?.length ?? 0) + k, mc.X, mc.Y, mc.Z, L.yaw, [s, s * resp, s]);
}

export const criaturas: Modelo3D = {
  clave: "criaturas",
  partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    const cv = f.snap.criaturas;
    if (cv && cv !== ultima) { ultima = cv; zUltima = f.snap.z; }
    const v = ultima;
    if (!v) return;
    const t = f.ahora / 1000;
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
      if (!gv.local || gv.vida === "muerta") continue;
      grandes({ cuerpo: gv.cuerpo, piel: gv.piel, arma: gv.arma, tamano: gv.tamano, herida: gv.herida ?? null, local: gv.local }, f, emitir, gv.id);
    }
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

/** Para la galería y las pruebas: colores de piel (la tarjeta los usa para el dibujo de la silueta). */
export const colorDePiel = (p?: Piel): number => (p ? PIEL_COLOR[p].base : SIN_PIEL.base);
void mezcla;
