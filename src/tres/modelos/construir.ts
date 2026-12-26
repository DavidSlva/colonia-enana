/**
 * Vista 3D, modelos: las marcas del jugador (`Mapa3.marks` del nivel del corte; Mark de core/map.ts) y los acabados
 * (`Snapshot.pulidas`, de a cuatro: x, y, bits 1 pulida / 2 losa / 4 grabado, material de la losa). Cada marca con
 * forma propia además del color (se leen con daltonismo), como en construir-draw.ts:
 *  - Picar: una jaula de aristas ámbar alrededor del bloque, con el pico encima. Escalera: la jaula y tres peldaños.
 *  - Demoler: el aspa rojo anaranjado que flota y el borde en el piso.
 *  - Pulir: tres destellos blanco azulados que giran.
 *  - Muro: el muro fantasma de piedra con sus hiladas (lo que va a haber). Suelo: las losas fantasma con sus juntas.
 *  - Grabar: el cincel en diagonal con una chispa de oro.
 * Acabados: la losa (cuatro piedras con juntas, del tono de su material), lo pulido (un velo claro y brillante en la
 * cara que da al cuarto, o en el piso) y el grabado (la espiral en relieve en esa cara).
 * Columna (autonomía, tramo 2; bit 8 de los acabados): basa y capitel que sobresalen del bloque de roca y cuatro
 * estrías por cara, del tono de su material; marcada (bit 16), el fuste fantasma.
 */
import type { Emitir, FotoModelos, Modelo3D } from "./api";
import { Capas, cadaUno, carasAbiertas, idx, juego, pared } from "./comun";
import { colorDe } from "../colores";
import { hexDe } from "./geo";
import { Tile } from "../../core/map";
import { losaEn } from "./pisos";
import { esPulida } from "./paredes";

const PI = Math.PI;
const AMBAR = 0xebc846, ROJO = 0xe0623a, AZUL = 0xe8f2ff, ORO = 0xe6c25a;

const J = juego(7, 4096, {
  jaula: [(k) => {
    const e = 0.035, L = 1.04;
    for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) k.caja(e, L, e, 0xffffff, { x: x * L, z: z * L, y: -0.02, ao: false, vari: 0 });
    for (const y of [-0.02, 1.0]) {
      k.caja(L, e, e, 0xffffff, { y, z: -0.52, ao: false, vari: 0 });
      k.caja(L, e, e, 0xffffff, { y, z: 0.52, ao: false, vari: 0 });
      k.caja(e, e, L, 0xffffff, { y, x: -0.52, ao: false, vari: 0 });
      k.caja(e, e, L, 0xffffff, { y, x: 0.52, ao: false, vari: 0 });
    }
  }, { mat: "brillo", colorPorInstancia: true, sombra: false }],
  pico: [(k) => {
    k.cil(0.02, 0.02, 0.36, 0x8a5e36, { rz: 0.4, lados: 4 });
    k.caja(0.26, 0.05, 0.05, 0xd8d4ca, { y: 0.32, x: -0.13, rz: 0.4 });
  }, { sombra: false }],
  peldanos: [(k) => {
    for (let s = 0; s < 3; s++) k.caja(0.5, 0.06 * (3 - s), 0.16, AMBAR, { z: -0.16 + s * 0.16, ao: false, vari: 0 });
  }, { mat: "fantasma", sombra: false }],
  aspa: [(k) => {
    k.caja(0.86, 0.07, 0.07, ROJO, { ry: PI / 4, ao: false, vari: 0 });
    k.caja(0.86, 0.07, 0.07, ROJO, { ry: -PI / 4, ao: false, vari: 0 });
  }, { mat: "brillo", sombra: false }],
  borde: [(k) => {
    for (const [x, z, w, d] of [[0, -0.46, 0.96, 0.05], [0, 0.46, 0.96, 0.05], [-0.46, 0, 0.05, 0.96], [0.46, 0, 0.05, 0.96]]) k.caja(w, 0.02, d, 0xffffff, { x, z, ao: false, vari: 0 });
  }, { colorPorInstancia: true, sombra: false }],
  destello: [(k) => k.punta(0.07, AZUL, { s: [0.5, 1.4, 0.5], ao: false, vari: 0 }), { mat: "brillo", sombra: false }],
  muro: [(k) => {
    for (let r = 0; r < 4; r++) {
      const filas = r & 1 ? [[-0.375, 0.24], [0, 0.48], [0.375, 0.24]] : [[-0.25, 0.48], [0.25, 0.48]];
      for (const [x, w] of filas) k.caja(w - 0.02, 0.235, 0.96, 0x9a948a, { x, y: r * 0.25, vari: 0.12 });
    }
  }, { mat: "fantasma", sombra: false }],
  losaF: [(k) => {
    for (const [x, z] of [[-0.25, -0.25], [0.25, -0.25], [0, 0.25]]) k.caja(x === 0 ? 0.96 : 0.47, 0.06, 0.47, 0xd8c8a0, { x, z, vari: 0.1 });
  }, { mat: "fantasma", sombra: false }],
  cincel: [(k) => {
    k.cil(0.025, 0.025, 0.4, 0x8a847a, { rz: 0.7, lados: 4 });
    k.punta(0.05, ORO, { x: -0.26, y: 0.32, ao: false, soloAlto: true });
  }, { sombra: false }],
  // Acabados.
  losa: [(k) => {
    for (const [x, z, w] of [[-0.25, -0.25, 0.47], [0.25, -0.25, 0.47], [-0.375, 0.25, 0.22], [0.125, 0.25, 0.72]]) k.caja(w, 0.035, 0.47, 0xffffff, { x, z, vari: 0.09 });
  }, { colorPorInstancia: true, sombra: false }],
  pulidoPiso: [(k) => k.losa(0.98, 0.98, 0xf4f8ff, { y: 0.004, ao: false, vari: 0 }), { mat: "tenue", colorPorInstancia: false, sombra: false }],
  pulidoCara: [(k) => k.caja(0.98, 0.98, 0.01, 0xf4f8ff, { y: 0.01, z: 0.505, ao: false, vari: 0 }), { mat: "tenue", sombra: false }],
  grabado: [(k) => {
    // Espiral en relieve: trocitos a lo largo de la espiral (menos en bajo).
    const n = k.alto ? 22 : 9;
    for (let j = 0; j < n; j++) {
      const a = j * 0.62, r = 0.04 + j * (0.32 / n);
      k.caja(0.06, 0.06, 0.03, 0x3a3026, { x: Math.cos(a) * r, y: 0.5 + Math.sin(a) * r, z: 0.51, rz: a, ao: false, vari: 0.05 });
    }
  }, { sombra: false }],
  // Columna: basa y capitel algo más anchos que el bloque, y estrías verticales en las cuatro caras.
  columna: [(k) => {
    k.caja(1.06, 0.12, 1.06, 0xffffff, { y: 0, vari: 0.05 });
    k.caja(1.08, 0.1, 1.08, 0xffffff, { y: 0.9, vari: 0.05 });
    const n = k.alto ? 4 : 2;
    for (let j = 0; j < n; j++) {
      const o = -0.36 + (j * 0.72) / Math.max(1, n - 1);
      k.caja(0.05, 0.76, 0.02, 0x2a241c, { x: o, y: 0.13, z: 0.505, ao: false, vari: 0 });
      k.caja(0.05, 0.76, 0.02, 0x2a241c, { x: o, y: 0.13, z: -0.505, ao: false, vari: 0 });
      k.caja(0.02, 0.76, 0.05, 0x2a241c, { z: o, y: 0.13, x: 0.505, ao: false, vari: 0 });
      k.caja(0.02, 0.76, 0.05, 0x2a241c, { z: o, y: 0.13, x: -0.505, ao: false, vari: 0 });
    }
  }, { colorPorInstancia: true }],
  columnaF: [(k) => k.cil(0.32, 0.32, 1, 0xd8c8a0, { lados: 10 }), { mat: "fantasma", sombra: false }],
  grabadoPiso: [(k) => {
    const n = k.alto ? 22 : 9;
    for (let j = 0; j < n; j++) {
      const a = j * 0.62, r = 0.04 + j * (0.32 / n);
      k.caja(0.06, 0.03, 0.06, 0x3a3026, { x: Math.cos(a) * r, z: Math.sin(a) * r, ry: -a, ao: false, vari: 0.05 });
    }
  }, { sombra: false }],
});
const I = J.I;
export const PARTES_CONSTRUIR = J.nombres;
export const LOSA_TONOS = [0xb9ab93, 0xa89a86, 0xc4b8a2, 0x9d9384, 0xb3a58a, 0xc9bfae, 0xa39079, 0x8f8a80];

/** Emite la marca `mk` en la casilla (Y = piso del nivel). `macizo`: la casilla es pared (la marca la envuelve). */
export function emitirMarca(emitir: Emitir, mk: number, x: number, y: number, Y: number, t: number): void {
  const X = x + 0.5, Z = y + 0.5;
  switch (mk) {
    case 1: emitir(I.jaula, X, Y, Z, 0, 1, AMBAR); emitir(I.pico, X, Y + 1.08 + 0.04 * Math.sin(t * 3 + x), Z, t * 0.8); return;
    case 2: emitir(I.jaula, X, Y, Z, 0, 1, 0x8ec8ff); emitir(I.peldanos, X, Y + 1.04, Z, 0); return;
    case 3: emitir(I.aspa, X, Y + 0.6 + 0.04 * Math.sin(t * 2.5), Z, 0); emitir(I.borde, X, Y + 0.01, Z, 0, 1, ROJO); return;
    case 4:
      for (let j = 0; j < 3; j++) emitir(I.destello, X - 0.25 + j * 0.25, Y + 0.3 + 0.25 * ((j * 2) % 3), Z + 0.3 - j * 0.3, t * 2 + j, 0.7 + 0.4 * Math.abs(Math.sin(t * 3 + j * 2)));
      return;
    case 5: emitir(I.muro, X, Y, Z, 0); return;
    case 6: emitir(I.losaF, X, Y, Z, 0); return;
    case 7: emitir(I.cincel, X, Y + 0.45, Z, PI / 4); return;
    // Fase 10, tramo 10b (src/core/carros): el trazo pendiente de camino allanado, tablones, rampa y vía (el borde de su
    // color; el camino hecho y los vehículos los dibuja 10i con `Snapshot.edades`).
    case 20: emitir(I.borde, X, Y + 0.01, Z, 0, 1, 0xc9a46a); return;
    case 21: emitir(I.borde, X, Y + 0.01, Z, 0, 1, 0x9a9a9a); return;
    case 22: emitir(I.borde, X, Y + 0.01, Z, 0, 1, 0x8a5a2b); return;
    case 23: emitir(I.borde, X, Y + 0.01, Z, 0, 1, 0x5c6670); return;
  }
}

const caras: number[] = [];
/** Emite los acabados (bits) de una casilla. */
export function emitirAcabado(emitir: Emitir, f: FotoModelos | null, x: number, y: number, z: number, bits: number, mat: number): void {
  const X = x + 0.5, Z = y + 0.5, Y = -z;
  const esPared = f ? pared(f.mapa, x, y, z) : false;
  if (bits & 8) emitir(I.columna, X, Y, Z, 0, 1, LOSA_TONOS[mat % LOSA_TONOS.length]);
  if (bits & 16) emitir(I.columnaF, X, Y, Z, 0);
  // Muros, parte 3: la losa va en la malla del terreno (pisos.ts) cuando llega su dato; esta queda de respaldo.
  const enMalla = !!f && losaEn(f.mapa, idx(f.mapa, x, y, z)) > 0;
  if (bits & 2 && !enMalla) emitir(I.losa, X, Y, Z, 0, 1, LOSA_TONOS[mat % LOSA_TONOS.length] ?? hexDe(colorDe(Tile.Rock, mat)));
  // Muros, parte 4: la pared pulida (y su grabado) va en la malla del terreno (paredes.ts) cuando llega su dato.
  if (esPared && f!.mapa.muro && esPulida(f!.mapa.muro[idx(f!.mapa, x, y, z)])) return;
  if (esPared) {
    carasAbiertas(f!.mapa, x, y, z, caras);
    for (const g of caras) {
      if (bits & 1) emitir(I.pulidoCara, X, Y, Z, g);
      if (bits & 4) emitir(I.grabado, X, Y, Z, g);
    }
  } else {
    if (bits & 1 && !(bits & 2)) emitir(I.pulidoPiso, X, Y, Z, 0);
    if (bits & 4) emitir(I.grabadoPiso, X, Y + (bits & 2 ? (enMalla ? 0.05 : 0.035) : 0.005), Z, 0);
  }
}

const capas = new Capas();
/** Marcas del corte (x, y, marca), rehechas como mucho 4 veces por segundo. */
let lista: number[] = [];
let cuando = -1e9, deNivel = -1;

export const construir: Modelo3D = {
  clave: "construir",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    capas.al(f);
    const t = f.ahora / 1000;
    const m = f.mapa, z = f.corte;
    if (m && (f.ahora - cuando > 250 || deNivel !== z)) {
      cuando = f.ahora; deNivel = z;
      lista = [];
      if (z >= 0 && z < m.d) {
        const base = idx(m, 0, 0, z), n = m.w * m.h;
        for (let i = 0; i < n; i++) {
          const mk = m.marks[base + i];
          if (mk) lista.push(i % m.w, (i / m.w) | 0, mk);
        }
      }
    }
    for (let k = 0; k + 2 < lista.length; k += 3) emitirMarca(emitir, lista[k + 2], lista[k], lista[k + 1], -z, t);
    const pu = capas.get("pulidas");
    cadaUno(pu, 4, (k) => emitirAcabado(emitir, f, pu![k], pu![k + 1], capas.nivel, pu![k + 2], pu![k + 3]));
  },
};
