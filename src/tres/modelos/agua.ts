/**
 * Vista 3D, modelos: lo del agua y del aire (`Snapshot.aguaObj`, de a cuatro: tipo, x, y, estado; AguaObj de
 * systems/agua-obras.ts y AireObj de systems/aire.ts) y el nivel de cada cuenca (`Snapshot.waterState`: 1 llena,
 * 2 baja, 3 seca):
 *  1 puesto de pesca (estaca, sedal y corcho que flota; 1 fantasma, 2 la orilla descansa: sin corcho) · 2 nasa (cesto en embudo medio hundido; con peces, el brillo
 *  plateado; en obra, fantasma) · 3 pozo (brocal de piedra; con agua, el espejo oscuro; seco, barro; en obra, el hueco
 *  y piedras sueltas; el travesaño con el pozal de cuero colgado, o la cuerda abierta sin pozal) · 4 acequia (canal de
 *  piedra con agua que corre, seca o embarrada, unido a la casilla de donde viene) · 5 la gota de "Detrás hay agua" ·
 *  6 la vega avisada (rayas que laten) · 7 limo · 8 grieta (con salpicaduras; tapada, piedras) · 9 chimenea (boca de
 *  piedra en el techo; el humo en fuego.ts) · 10 cisterna (barro cocido, el agua a su nivel) · 11 velo de humo del cuarto
 *  (tres grosores) · 12 pluma de la superficie (solo humo) · 13 caída de una acequia que baja de nivel · 14 sumidero
 *  (rejilla; tragando, el remolino).
 * Cuencas: la baja muestra la orilla mojada y el agua más abajo (la superficie fija la pone el terreno; `nivelAgua`
 * dice a qué altura dibujarla); la seca, el barro agrietado encima.
 */
import type { Emitir, FotoModelos, Modelo3D } from "./api";
import { Capas, cadaUno, juego, ruidoCasilla } from "./comun";
import type { Forja } from "./geo";

const PI = Math.PI;
const PIEDRA = 0x8d8a84, PIEDRA_OSC = 0x4e4b47, AGUA = 0x3d86c6, AGUA_OSC = 0x1f4f78, BARRO = 0x6b5236, MIMBRE = 0xa9824a;

/** Altura de la superficie del agua sobre el piso de la casilla según el estado de su cuenca (1 llena, 2 baja, 3 seca). */
export function nivelAgua(estado: number): number {
  return estado === 2 ? 0.42 : estado === 3 ? 0.05 : 0.82;
}

const brocal = (k: Forja) => {
  k.cil(0.4, 0.42, 0.32, PIEDRA, { lados: k.alto ? 10 : 7 });
  k.aro(0.4, 0.04, 0x9a968e, { y: 0.32, soloAlto: true });
};
const nasa = (k: Forja) => {
  k.cono(0.24, 0.5, MIMBRE, { rx: PI / 2, z: -0.25, y: 0.1, lados: k.alto ? 9 : 6 });
  k.cil(0.08, 0.08, 0.02, 0x3a2a14, { rx: PI / 2, z: -0.26, y: 0.1, ao: false });
  for (let j = 0; j < (k.alto ? 4 : 0); j++) k.aro(0.2 - j * 0.045, 0.012, 0x5e4422, { rx: PI / 2, z: -0.2 + j * 0.1, y: 0.1 });
};
const tramo = (k: Forja, agua: number) => {
  k.caja(0.1, 0.16, 1, PIEDRA, { x: -0.2 });
  k.caja(0.1, 0.16, 1, PIEDRA, { x: 0.2 });
  k.caja(0.3, 0.03, 1, 0x5a5650, {});
  if (agua >= 0) k.losa(0.3, 1, agua, { y: 0.1, ao: false, vari: 0.05 });
};

const J = juego(8, 1024, {
  estaca: [(k) => {
    k.cil(0.02, 0.03, 0.7, 0x5a3d22, { x: -0.3, z: -0.3, rx: 0.2, lados: 4 });
    k.caja(0.008, 0.008, 0.6, 0xf0f0e6, { x: -0.3, y: 0.62, z: 0.0, rx: 0.5, ao: false, vari: 0 });
  }],
  corcho: [(k) => k.bola(0.05, 0xd94a3a, { det: 0, ao: false }), { sombra: false }],
  nasa: [nasa],
  nasaF: [nasa, { mat: "fantasma", sombra: false }],
  peces: [(k) => {
    k.punta(0.05, 0xdfe8ee, { s: [1.6, 0.5, 0.6], ao: false });
    k.punta(0.04, 0xcfd8de, { x: 0.08, z: 0.05, s: [1.6, 0.5, 0.6], ao: false, soloAlto: true });
  }, { mat: "brillo", sombra: false }],
  brocal: [brocal],
  brocalF: [brocal, { mat: "fantasma", sombra: false }],
  espejo: [(k) => k.cil(0.3, 0.3, 0.02, 0xffffff, { y: 0.24, ao: false, vari: 0, lados: k.alto ? 10 : 7 }), { colorPorInstancia: true, sombra: false }],
  piedrasSueltas: [(k) => {
    for (let j = 0; j < 4; j++) k.bola(0.08, PIEDRA, { x: Math.cos(j * 1.6) * 0.45, y: 0.04, z: Math.sin(j * 1.6) * 0.45, det: 0 });
  }],
  travesano: [(k) => {
    for (const x of [-0.36, 0.36]) k.cil(0.03, 0.035, 0.75, 0x6e4a2c, { x, lados: 5 });
    k.cil(0.025, 0.025, 0.8, 0x6e4a2c, { y: 0.72, rz: PI / 2, lados: 5 });
  }],
  pozal: [(k) => {
    k.caja(0.008, 0.26, 0.008, 0xc9a860, { y: 0.46, ao: false, vari: 0 });
    k.cil(0.09, 0.07, 0.12, 0x7a5232, { y: 0.34, ao: false });
    k.aro(0.09, 0.012, 0xb08a5a, { y: 0.46, ao: false, soloAlto: true });
  }],
  cuerdaAbierta: [(k) => {
    k.caja(0.008, 0.14, 0.008, 0xc9a860, { y: 0.58, ao: false, vari: 0 });
    for (const a of [-0.5, 0, 0.5]) k.caja(0.006, 0.06, 0.006, 0xc9a860, { y: 0.53, rz: a, ao: false, vari: 0 });
  }],
  acequia: [(k) => tramo(k, AGUA)],
  acequiaSeca: [(k) => tramo(k, BARRO)],
  acequiaBarro: [(k) => tramo(k, 0x5a4026)],
  acequiaF: [(k) => tramo(k, -1), { mat: "fantasma", sombra: false }],
  brilloAgua: [(k) => k.caja(0.06, 0.01, 0.14, 0xbfe0ff, { ao: false, vari: 0 }), { mat: "brillo", sombra: false }],
  gota: [(k) => {
    k.bola(0.1, 0x5aa6e0, { det: k.alto ? 1 : 0, ao: false });
    k.cono(0.07, 0.14, 0x5aa6e0, { y: 0.05, ao: false });
  }, { mat: "brillo", sombra: false }],
  vega: [(k) => {
    for (let j = 0; j < 3; j++) k.caja(0.9, 0.01, 0.08, 0x5aa6e0, { z: -0.3 + j * 0.3, y: 0.02, ao: false, vari: 0 });
  }, { mat: "brilloSuave", sombra: false }],
  limo: [(k) => {
    for (let j = 0; j < 4; j++) k.cil(0.12 + (j % 2) * 0.06, 0.14 + (j % 2) * 0.06, 0.015, 0x3e2e1e, { x: Math.cos(j * 2.3) * 0.25, z: Math.sin(j * 2.3) * 0.25, ao: false, s: [1, 1, 0.7] });
  }, { sombra: false }],
  grieta: [(k) => {
    const pts = [[-0.35, -0.2], [-0.1, 0], [-0.2, 0.2], [0.15, 0.05], [0.35, 0.3]];
    for (let j = 0; j + 1 < pts.length; j++) {
      const [x0, z0] = pts[j], [x1, z1] = pts[j + 1];
      k.caja(Math.hypot(x1 - x0, z1 - z0), 0.012, 0.04, 0xf4f4f0, { x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: 0.01, ry: -Math.atan2(z1 - z0, x1 - x0), ao: false, vari: 0 });
    }
  }, { sombra: false }],
  salpica: [(k) => {
    for (let j = 0; j < 3; j++) k.bola(0.03, 0x8ec8ff, { x: -0.1 + j * 0.1, y: 0.1 + (j % 2) * 0.08, det: 0, ao: false });
  }, { mat: "brillo", sombra: false }],
  tapada: [(k) => {
    for (let j = 0; j < 5; j++) k.bola(0.07, PIEDRA, { x: -0.3 + j * 0.15, y: 0.03, z: (j % 2) * 0.1, det: 0 });
  }],
  chimenea: [(k) => {
    k.aro(0.24, 0.07, PIEDRA, { y: 0.0 });
    k.cil(0.2, 0.2, 0.02, 0x16120e, { y: 0.0, ao: false });
  }, { sombra: false }],
  chimeneaF: [(k) => k.aro(0.24, 0.07, PIEDRA, {}), { mat: "fantasma", sombra: false }],
  cisterna: [(k) => {
    // Pila abierta de barro cocido: cuatro paredes, fondo oscuro y un borde; el agua se ve adentro a su nivel.
    k.caja(0.8, 0.08, 0.8, 0x3e2a1e, {});
    for (const [x, z, w, d] of [[0, -0.36, 0.8, 0.08], [0, 0.36, 0.8, 0.08], [-0.36, 0, 0.08, 0.64], [0.36, 0, 0.08, 0.64]])
      k.caja(w, 0.5, d, 0xa0583a, { x, z });
    k.caja(0.86, 0.04, 0.1, 0x8a4a30, { y: 0.5, z: -0.38, soloAlto: true });
    k.caja(0.86, 0.04, 0.1, 0x8a4a30, { y: 0.5, z: 0.38, soloAlto: true });
  }],
  cisternaF: [(k) => k.caja(0.8, 0.5, 0.8, 0xa0583a, {}), { mat: "fantasma", sombra: false }],
  aguaCisterna: [(k) => k.losa(0.62, 0.62, AGUA, { ao: false, vari: 0.04 }), { mat: "agua", sombra: false }],
  velo: [(k) => k.caja(1, 0.5, 1, 0xa8a49c, { y: 0.3, ao: false, vari: 0.05 }), { mat: "velo", sombra: false, max: 2048 }],
  chorro: [(k) => {
    k.caja(0.18, 1, 0.08, 0x5aa6e0, { z: -0.42, ao: false, vari: 0.08 });
    k.cil(0.16, 0.2, 0.04, 0xbfe0ff, { z: -0.36, ao: false, soloAlto: true });
  }, { mat: "agua", sombra: false }],
  chorroSeco: [(k) => k.caja(0.18, 0.04, 0.3, BARRO, { z: -0.36, y: 0.01 }), { sombra: false }],
  sumidero: [(k) => {
    k.cil(0.3, 0.3, 0.02, 0x16120e, { y: 0.005, ao: false, lados: k.alto ? 10 : 7 });
    for (let j = -1; j <= 1; j++) k.caja(0.66, 0.04, 0.05, PIEDRA_OSC, { z: j * 0.16, y: 0.02 });
  }, { sombra: false }],
  sumideroF: [(k) => k.cil(0.3, 0.3, 0.02, 0x16120e, { y: 0.005, ao: false }), { mat: "fantasma", sombra: false }],
  remolino: [(k) => k.aro(0.18, 0.02, 0x5aa6e0, { y: 0.03, arco: PI * 1.4, ao: false }), { mat: "brillo", sombra: false }],
  orilla: [(k) => {
    // Orilla mojada: una franja oscura a media altura en los cuatro lados (el agua bajó).
    for (const [x, z, w, d] of [[0, -0.48, 1, 0.04], [0, 0.48, 1, 0.04], [-0.48, 0, 0.04, 1], [0.48, 0, 0.04, 1]]) k.caja(w, 0.4, d, 0x3a3026, { x, z, y: 0.42, ao: false, vari: 0.1 });
  }, { sombra: false, max: 4096 }],
  barroSeco: [(k) => {
    k.losa(1, 1, 0x7a6248, { y: 0.0, ao: false, vari: 0.1 });
    for (let j = 0; j < (k.alto ? 5 : 2); j++) k.caja(0.5, 0.008, 0.02, 0x3a2a1c, { x: (j - 2) * 0.15, y: 0.004, ry: j * 1.1, ao: false, vari: 0 });
  }, { sombra: false, max: 4096 }],
  // La pesca por su cuenta: el puesto que eligieron, mañana (fantasma).
  estacaF: [(k) => k.cil(0.02, 0.03, 0.7, 0x5a3d22, { x: -0.3, z: -0.3, rx: 0.2, lados: 4 }), { mat: "fantasma", sombra: false }],
});
const I = J.I;
export const PARTES_AGUA = J.nombres;
const DIR = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]] as const;

/** Emite un objeto del agua o del aire. Exportada para la galería. */
export function emitirAgua(emitir: Emitir, tipo: number, x: number, y: number, Y: number, e: number, t: number, alto: boolean): void {
  const X = x + 0.5, Z = y + 0.5;
  switch (tipo) {
    case 1:
      // La pesca por su cuenta: 1 = fantasma (mañana pescan ahí), 2 = la orilla descansa (sin corcho).
      if (e === 1) {
        emitir(I.estacaF, X, Y, Z, 0);
        return;
      }
      emitir(I.estaca, X, Y, Z, 0);
      if (e !== 2) emitir(I.corcho, X + 0.05, Y + 0.12 + Math.sin(t * 3.3 + x) * 0.025, Z + 0.25, 0);
      return;
    case 2:
      emitir(e === 0 ? I.nasaF : I.nasa, X, Y - 0.05, Z, (ruidoCasilla(x, y, 1) - 0.5) * 1.2);
      if (e === 2 && Math.sin(t * 2 + x) > -0.2) emitir(I.peces, X, Y + 0.12, Z - 0.05, t * 0.4);
      return;
    case 3: {
      const pz = e >> 4, st = e & 15;
      if (st === 0) {
        emitir(I.brocalF, X, Y, Z, 0);
        emitir(I.piedrasSueltas, X, Y, Z, 0);
        return;
      }
      emitir(I.brocal, X, Y, Z, 0);
      emitir(I.espejo, X, Y + (st === 1 ? 0.02 * Math.sin(t * 1.2) : -0.05), Z, 0, 1, st === 1 ? AGUA_OSC : BARRO);
      if (st === 1) {
        emitir(I.travesano, X, Y, Z, 0);
        if (pz === 1) emitir(I.pozal, X, Y + 0.02 * Math.sin(t * 1.5), Z, 0.1 * Math.sin(t * 0.8));
        else if (pz === 2) emitir(I.cuerdaAbierta, X, Y, Z, 0);
      }
      return;
    }
    case 4: {
      const st = e & 7, dir = e >> 3;
      const p = st === 0 ? I.acequiaF : st === 1 ? I.acequia : st === 2 ? I.acequiaSeca : I.acequiaBarro;
      const [dx, dy] = DIR[dir] ?? DIR[0];
      if (dir) {
        // Del centro hacia la casilla de donde viene (medio tramo) y el medio tramo del centro.
        const g = Math.atan2(dx, dy);
        emitir(p, X + dx * 0.25, Y, Z + dy * 0.25, g, [1, 1, 0.5]);
        emitir(p, X - dx * 0.0, Y, Z, g, [1, 1, 0.3]);
        if (st === 1 && alto) {
          const f = (t * 0.8 + x * 0.3) % 1;
          emitir(I.brilloAgua, X + dx * (0.5 - f), Y + 0.11, Z + dy * (0.5 - f), g);
        }
      } else emitir(p, X, Y, Z, 0, [1, 1, 0.3]);
      return;
    }
    case 5: {
      const ch = e === 1;
      emitir(I.gota, ch ? X + 0.22 : X, Y + (ch ? 1.15 : 1.25) + 0.05 * Math.sin(t * 2.5), ch ? Z - 0.4 : Z, 0, ch ? 0.5 : 1);
      return;
    }
    case 6: emitir(I.vega, X, Y, Z, 0, [1, 1 + 0.5 * Math.sin(t * 3), 1]); return;
    case 7: emitir(I.limo, X, Y, Z, ruidoCasilla(x, y, 2) * PI); return;
    case 8:
      if (e === 1) { emitir(I.tapada, X, Y, Z, 0); return; }
      emitir(I.grieta, X, Y, Z, 0);
      if (alto) emitir(I.salpica, X + 0.1, Y + 0.05 * Math.abs(Math.sin(t * 4)), Z, 0);
      return;
    case 9: emitir(e === 0 ? I.chimeneaF : I.chimenea, X, Y + 0.97, Z, 0); return;
    case 10:
      if (e === 0) { emitir(I.cisternaF, X, Y, Z, 0); return; }
      emitir(I.cisterna, X, Y, Z, 0);
      if (e >= 2) emitir(I.aguaCisterna, X, Y + (e === 3 ? 0.44 : 0.24) + 0.01 * Math.sin(t * 1.4), Z, 0);
      return;
    case 11: {
      const n = Math.max(1, Math.min(3, e));
      for (let j = 0; j < n; j++) emitir(I.velo, X, Y + j * 0.12, Z, 0, [1, 1, 1]);
      return;
    }
    case 12: return; // la pluma es solo humo (fuego.ts)
    case 13: emitir(e === 1 ? I.chorro : I.chorroSeco, X, Y, Z, 0, e === 1 ? [1, 1 + 0.03 * Math.sin(t * 9), 1] : 1); return;
    case 14:
      emitir(e === 0 ? I.sumideroF : I.sumidero, X, Y, Z, 0);
      if (e === 1) emitir(I.remolino, X, Y, Z, -t * 4);
      return;
  }
}

/** Emite el estado de la cuenca de una casilla de agua (2 baja: orilla mojada; 3 seca: barro agrietado). */
export function emitirCuenca(emitir: Emitir, x: number, y: number, Y: number, st: number): void {
  if (st === 2) emitir(I.orilla, x + 0.5, Y, y + 0.5, 0);
  else if (st === 3) emitir(I.barroSeco, x + 0.5, Y + 0.84, y + 0.5, ruidoCasilla(x, y, 3) * PI);
}

const capas = new Capas();

export const agua: Modelo3D = {
  clave: "agua",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    capas.al(f);
    const Y = -capas.nivel, t = f.ahora / 1000, alto = f.detalle === "alto";
    const o = capas.get("aguaObj");
    cadaUno(o, 4, (k) => emitirAgua(emitir, o![k], o![k + 1], o![k + 2], Y, o![k + 3], t, alto));
    const ws = capas.get("waterState"), w = f.snap.w;
    if (ws && w) for (let i = 0; i < ws.length; i++) if (ws[i] >= 2) emitirCuenca(emitir, i % w, (i / w) | 0, Y, ws[i]);
  },
};
