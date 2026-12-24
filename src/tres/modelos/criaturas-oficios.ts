/**
 * Vista 3D, modelos: lo que la colonia arma con lo que sabe de las criaturas (fase 8e, tramo C5; ficha "C5 · Lo que se
 * ve" de "Criaturas fantásticas" en docs/diseno.md). Son los objetos OBJ_FOSO (41) y OBJ_CAMPANA (42) de
 * core/systems/vista.ts, en `Snapshot.vista` (tipo, x, y, n); los pone src/core/criaturas/oficios.ts junto a la boca.
 *  - Foso: un hoyo oscuro tapado a medias con ramas cruzadas y cuatro estacas en las esquinas. n = cuántos cayeron
 *    (0 a 9): desde el primero, una rama rota cuelga hacia dentro (se ve que ya sirvió).
 *  - Campana de hueso: un poste con un travesaño del que cuelgan tres huesos largos y claros. n = 1 si sonó hoy: los
 *    huesos se ven torcidos, como movidos.
 * Silueta propia: nada más en el juego es un hoyo con estacas ni un poste con huesos colgados.
 */
import type { Emitir, FotoModelos, Modelo3D } from "./api";
import { Capas, cadaUno, juego, ruidoCasilla } from "./comun";

/** Tipos en `Snapshot.vista` (OBJ_FOSO y OBJ_CAMPANA de core/systems/vista.ts; sin importar el núcleo). */
export const TIPO_FOSO = 41, TIPO_CAMPANA = 42;
const PI = Math.PI;
const RAMA = 0x6e4a2a, RAMA_SECA = 0x9a7a4e, HOYO = 0x1c1612, ESTACA = 0x7a5530, HUESO = 0xe6dcc4, POSTE = 0x5e3e20;

const J = juego(43, 256, {
  hoyo: [(k) => k.cil(0.42, 0.36, 0.03, HOYO, { y: 0.005, lados: 8 }), { sombra: false }],
  rama: [(k) => k.cil(0.018, 0.022, 0.86, RAMA, { rz: PI / 2, lados: 4 }), { max: 1024 }],
  ramaRota: [(k) => k.cil(0.016, 0.02, 0.4, RAMA_SECA, { rz: PI / 2, lados: 4 })],
  estaca: [(k) => {
    k.cono(0.035, 0.42, ESTACA, { lados: 4 });
    k.cil(0.012, 0.012, 0.06, RAMA_SECA, { y: 0.12, lados: 3, soloAlto: true }); // la atadura
  }, { max: 1024 }],
  poste: [(k) => {
    k.cil(0.035, 0.04, 1.05, POSTE, { lados: 5 });
    k.caja(0.5, 0.04, 0.04, POSTE, { y: 1.02 });
  }],
  hueso: [(k) => {
    k.cil(0.026, 0.02, 0.42, HUESO, { y: -0.21, lados: 5 });
    k.bola(0.036, HUESO, { y: -0.43, det: 0, soloAlto: true });
  }, { max: 1024 }],
});
export const PARTES_CRIATURAS_OFICIOS = J.nombres;
const I = J.I;

/** Emite el foso (exportada para la galería y las pruebas). */
export function emitirFoso(emitir: Emitir, x: number, y: number, Y: number, n: number): void {
  const X = x + 0.5, Z = y + 0.5;
  const giro = (ruidoCasilla(x, y, 13) - 0.5) * 0.8;
  emitir(I.hoyo, X, Y, Z, giro);
  // Las ramas cruzadas que lo tapan (tres a lo largo, dos a lo ancho).
  for (let j = 0; j < 3; j++) emitir(I.rama, X, Y + 0.05, Z - 0.2 + j * 0.2, giro + (j - 1) * 0.12);
  for (let j = 0; j < 2; j++) emitir(I.rama, X - 0.12 + j * 0.24, Y + 0.07, Z, giro + PI / 2 + (j ? 0.1 : -0.1));
  if (n > 0) emitir(I.ramaRota, X + 0.08, Y - 0.04, Z + 0.05, giro + 0.6, 1, undefined, undefined, 0.5);
  // Las estacas paradas en las esquinas (el cerco que avisa a los nuestros).
  for (const [dx, dz] of [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]]) emitir(I.estaca, X + dx, Y, Z + dz, giro);
}

/** Emite la campana de hueso (exportada para la galería y las pruebas). */
export function emitirCampana(emitir: Emitir, x: number, y: number, Y: number, n: number): void {
  const X = x + 0.5, Z = y + 0.5;
  const giro = (ruidoCasilla(x, y, 17) - 0.5) * 0.8;
  emitir(I.poste, X, Y, Z, giro);
  const cg = Math.cos(giro), sg = Math.sin(giro);
  for (let j = 0; j < 3; j++) {
    const lx = -0.16 + j * 0.16;
    const inc = n ? (j - 1) * 0.35 + 0.15 : 0;
    emitir(I.hueso, X + lx * cg, Y + 1.0, Z - lx * sg, giro, 1, undefined, undefined, inc);
  }
}

const capas = new Capas();

export const criaturasOficios: Modelo3D = {
  clave: "criaturas-oficios",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    capas.al(f);
    const Y = -capas.nivel;
    const vi = capas.get("vista");
    cadaUno(vi, 4, (k) => {
      const t = vi![k];
      if (t === TIPO_FOSO) emitirFoso(emitir, vi![k + 1], vi![k + 2], Y, vi![k + 3]);
      else if (t === TIPO_CAMPANA) emitirCampana(emitir, vi![k + 1], vi![k + 2], Y, vi![k + 3]);
    });
  },
};
