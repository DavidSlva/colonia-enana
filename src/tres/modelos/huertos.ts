/**
 * Vista 3D, modelos: los bancales (`Snapshot.plots`, PLOT_STRIDE valores por casilla: x, y, aspecto LOOK_*, %, falta;
 * systems/huertos.ts) y el semillero (`Snapshot.semillero`: x, y, llenado 0..2). Como en art/huerto.ts, cada estado con
 * forma propia (el color solo refuerza):
 *  - la cama: fresca (tierra oscura con grumos), gastada (gris) o sin cama (barro con charquitos);
 *  - el cultivo en 5 etapas (puntos, alfileres, sombreritos, sombreros grandes, sombreros caídos pardos) y con la forma
 *    de cada cultivo: bollo de cueva (cabeza redonda de pan), barba de roca (hebras), oreja de charca (oreja rosada
 *    inclinada) y luz fría (azul que brilla de noche);
 *  - la maleza (1 o 2 matas), el moho (señal: manchas blancas; brote: la cama verde) y la mosquilla (puntos que
 *    revolotean; brote: más);
 *  - lo que falta, un solo ícono 3D sobre la casilla del centro del bancal (gota, sol, copo, cama, maleza, moho,
 *    mosquilla), si crece a menos del 75 % o hay peste.
 */
import type { Emitir, FotoModelos, Modelo3D } from "./api";
import { Capas, cadaUno, juego, ruidoCasilla } from "./comun";
import { LOOK_STAGE, LOOK_CROP, LOOK_PEST, LOOK_PSTAGE, LOOK_BED, LOOK_WEED, LOOK_SOWN, LOOK_CENTER, PLOT_STRIDE } from "../../core/protocol";
import { FALTAS } from "../../content/huertos";

const PI = Math.PI;
export const CAMA_COLOR = [0x3b2a1c, 0x5c5650, 0x4a4640];
export const CULTIVO_COLOR = [0xd9b98a, 0x9a8a6e, 0xc98f6a, 0x7fd0e8];
const PASADO = 0x6e5232;

const J = juego(9, 8192, {
  cama: [(k) => {
    k.caja(0.92, 0.06, 0.92, 0xffffff, { vari: 0.05 });
    for (let j = 0; j < (k.alto ? 6 : 2); j++) k.bola(0.05, 0xc8c8c8, { x: Math.cos(j * 2.4) * 0.3, y: 0.06, z: Math.sin(j * 2.4) * 0.3, s: [1, 0.5, 1], det: 0 });
  }, { colorPorInstancia: true, sombra: false }],
  charco: [(k) => {
    k.losa(0.18, 0.12, 0x8d8a84, { x: -0.2, y: 0.065, z: -0.15, ao: false });
    k.losa(0.14, 0.1, 0x8d8a84, { x: 0.22, y: 0.065, z: 0.18, ao: false });
  }, { sombra: false }],
  bollo: [(k) => {
    k.cil(0.025, 0.03, 0.1, 0xf1e6cf, {});
    k.bola(0.07, 0xffffff, { y: 0.11, s: [1, 0.7, 1], det: 0 });
  }, { colorPorInstancia: true, max: 49152 }],
  barba: [(k) => {
    for (let j = 0; j < (k.alto ? 5 : 3); j++) k.cono(0.018, 0.17, 0xffffff, { x: Math.cos(j * 1.3) * 0.03, z: Math.sin(j * 1.3) * 0.03, rz: (j - 2) * 0.18, lados: 3 });
  }, { colorPorInstancia: true, max: 49152 }],
  oreja: [(k) => {
    k.cil(0.02, 0.025, 0.08, 0xe8cdb6, {});
    k.cil(0.08, 0.04, 0.03, 0xffffff, { y: 0.08, rz: 0.5, s: [1, 1, 0.7] });
  }, { colorPorInstancia: true, max: 49152 }],
  luz: [(k) => {
    k.cil(0.02, 0.025, 0.09, 0xd8f4ff, { ao: false });
    k.bola(0.06, 0xffffff, { y: 0.1, s: [1, 0.75, 1], det: 0, ao: false });
  }, { mat: "brillo", colorPorInstancia: true, max: 49152, sombra: false }],
  maleza: [(k) => {
    for (let j = 0; j < (k.alto ? 5 : 3); j++) k.cono(0.03, 0.16, 0x9fd36b, { x: Math.cos(j * 1.9) * 0.05, z: Math.sin(j * 1.9) * 0.05, rx: Math.sin(j) * 0.4, rz: Math.cos(j) * 0.4, lados: 3 });
  }],
  moho: [(k) => {
    for (let j = 0; j < 4; j++) k.cil(0.05, 0.06, 0.012, 0xf4f1e6, { x: Math.cos(j * 1.7) * 0.25, y: 0.06, z: Math.sin(j * 1.7) * 0.22, ao: false });
  }, { sombra: false }],
  brote: [(k) => k.losa(0.9, 0.9, 0x5f9a5a, { y: 0.064, ao: false, vari: 0.1 }), { sombra: false }],
  mosca: [(k) => k.bola(0.018, 0x1a1612, { det: 0, ao: false }), { sombra: false, max: 16384 }],
  // Íconos de lo que falta (flotan sobre el bancal).
  iGota: [(k) => { k.bola(0.09, 0x5aa6e0, { ao: false }); k.cono(0.065, 0.12, 0x5aa6e0, { y: 0.04, ao: false }); }, { mat: "brillo", sombra: false }],
  iSol: [(k) => {
    k.cil(0.08, 0.08, 0.03, 0xffd75a, { rx: PI / 2, ao: false });
    for (let j = 0; j < 8; j++) k.caja(0.025, 0.06, 0.02, 0xffb347, { x: Math.cos(j * PI / 4) * 0.13, y: Math.sin(j * PI / 4) * 0.13, rz: j * PI / 4 - PI / 2, ao: false });
  }, { mat: "brillo", sombra: false }],
  iCopo: [(k) => {
    for (let j = 0; j < 3; j++) k.caja(0.26, 0.025, 0.025, 0xd8f0ff, { rz: (j * PI) / 3, ao: false, vari: 0 });
  }, { mat: "brillo", sombra: false }],
  iCama: [(k) => { k.caja(0.24, 0.05, 0.14, 0x9a6a3a, { ao: false }); k.caja(0.08, 0.05, 0.12, 0xead08c, { x: -0.08, y: 0.05, ao: false }); }, { mat: "brillo", sombra: false }],
  iMaleza: [(k) => { for (let j = -1; j <= 1; j++) k.cono(0.03, 0.2, 0x9fd36b, { x: j * 0.05, rz: -j * 0.3, ao: false, lados: 3 }); }, { mat: "brillo", sombra: false }],
  iMoho: [(k) => { k.bola(0.09, 0xf4f1e6, { s: [1, 0.6, 1], ao: false, det: 0 }); k.bola(0.04, 0x5f9a5a, { x: 0.05, y: 0.04, ao: false, det: 0 }); }, { mat: "brillo", sombra: false }],
  iMosca: [(k) => { k.bola(0.05, 0x2a2420, { ao: false, det: 0 }); k.caja(0.16, 0.01, 0.06, 0xd0d8e0, { y: 0.04, ao: false }); }, { mat: "brillo", sombra: false }],
  iFondo: [(k) => k.cil(0.17, 0.17, 0.02, 0x14100c, { rx: PI / 2, z: -0.03, ao: false, lados: 10 }), { sombra: false }],
  // Semillero: cesto con 0, 1 o 2 de llenado y la marca del bollo.
  semillero: [(k) => {
    k.cil(0.26, 0.2, 0.3, 0xe2c25a, { lados: k.alto ? 10 : 7 });
    k.aro(0.26, 0.02, 0x9a7a2c, { y: 0.3, soloAlto: true });
    k.bola(0.05, 0xd9b98a, { y: 0.18, z: 0.25, s: [1, 0.7, 0.5], det: 0 });
  }],
  semillas: [(k) => k.cil(0.22, 0.22, 0.02, 0x9a7a4a, { ao: false, vari: 0.1 }), { sombra: false }],
});
const I = J.I;
export const PARTES_HUERTOS = J.nombres;
const CULT = [I.bollo, I.barba, I.oreja, I.luz];
const ICONO: Record<string, number> = { gota: I.iGota, sol: I.iSol, copo: I.iCopo, cama: I.iCama, maleza: I.iMaleza, moho: I.iMoho, mosquilla: I.iMosca };
/** Escala de cada etapa (1 recién sembrado … 5 se pasa). */
const ETAPA = [0, 0.3, 0.55, 0.8, 1.05, 0.95];
const SITIOS = [[-0.25, -0.22], [0.05, -0.27], [0.3, -0.18], [-0.3, 0.12], [0.0, 0.05], [0.27, 0.2], [-0.1, 0.3]] as const;

/** Emite una casilla de bancal. Exportada para la galería. */
export function emitirBancal(emitir: Emitir, x: number, y: number, Y: number, look: number, pct: number, lack: number, t: number, alto: boolean): void {
  const X = x + 0.5, Z = y + 0.5;
  const stage = (look >> LOOK_STAGE) & 7, crop = (look >> LOOK_CROP) & 3, pest = (look >> LOOK_PEST) & 3, pstage = (look >> LOOK_PSTAGE) & 3;
  const bed = (look >> LOOK_BED) & 3, weed = (look >> LOOK_WEED) & 3, sown = (look >> LOOK_SOWN) & 1, center = (look >> LOOK_CENTER) & 1;
  emitir(I.cama, X, Y, Z, 0, 1, CAMA_COLOR[Math.min(2, bed)]);
  if (bed === 2) emitir(I.charco, X, Y, Z, 0);
  if (pest === 1 && pstage === 2) emitir(I.brote, X, Y, Z, 0);
  if (sown && stage > 0) {
    const n = alto ? SITIOS.length : 4;
    const pasado = stage >= 5;
    for (let j = 0; j < n; j++) {
      const [lx, lz] = SITIOS[j];
      const r = ruidoCasilla(x * 7 + j, y, 4);
      const s = ETAPA[stage] * (0.85 + r * 0.3);
      emitir(CULT[crop], X + lx, Y + 0.06, Z + lz, r * 6.28, s, pasado ? PASADO : CULTIVO_COLOR[crop], undefined, pasado ? 0.7 : (r - 0.5) * 0.2);
    }
  }
  if (weed) {
    emitir(I.maleza, X + 0.3, Y + 0.06, Z - 0.3, x, 0.9);
    if (weed >= 2) emitir(I.maleza, X - 0.3, Y + 0.06, Z + 0.25, y, 1.1);
  }
  if (pest === 1 && pstage !== 2) emitir(I.moho, X, Y, Z, 0);
  if (pest === 2 && alto) {
    const n = pstage === 2 ? 9 : 4;
    for (let j = 0; j < n; j++) {
      const a = t * (3 + j * 0.3) + j * 1.9;
      emitir(I.mosca, X + Math.cos(a) * 0.3, Y + 0.25 + 0.1 * Math.sin(a * 1.7), Z + Math.sin(a * 1.3) * 0.3, 0);
    }
  }
  if (center) {
    const id = pest === 1 ? "moho" : pest === 2 ? "mosquilla" : pct < 75 ? (FALTAS[lack]?.id ?? "") : "";
    const icono = id === "moho" ? "moho" : id === "mosquilla" ? "mosquilla" : (FALTAS.find((q) => q.id === id)?.icono ?? "");
    const p = ICONO[icono];
    if (p !== undefined) {
      const h = Y + 0.85 + 0.05 * Math.sin(t * 2 + x);
      const g = t * 0.6;
      emitir(I.iFondo, X, h, Z, g);
      emitir(p, X, h - (p === I.iMaleza ? 0.08 : 0), Z, g);
    }
  }
}

export function emitirSemillero(emitir: Emitir, x: number, y: number, Y: number, fill: number): void {
  emitir(I.semillero, x + 0.5, Y, y + 0.5, 0);
  if (fill > 0) emitir(I.semillas, x + 0.5, Y + (fill >= 2 ? 0.28 : 0.15), y + 0.5, 0);
}

const capas = new Capas();
export const huertos: Modelo3D = {
  clave: "huertos",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    capas.al(f);
    const Y = -capas.nivel, t = f.ahora / 1000, alto = f.detalle === "alto";
    const pl = capas.get("plots");
    cadaUno(pl, PLOT_STRIDE, (k) => emitirBancal(emitir, pl![k], pl![k + 1], Y, pl![k + 2], pl![k + 3], pl![k + 4], t, alto));
    const sm = capas.get("semillero");
    if (sm && sm.length >= 3) emitirSemillero(emitir, sm[0], sm[1], Y, sm[2]);
  },
};
