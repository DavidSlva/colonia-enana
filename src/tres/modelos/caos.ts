/**
 * Vista 3D, modelos: el fuego que se propaga y la ceniza (las cadenas, src/core/caos, D1; Ficha 19 de docs/diseno.md).
 * Lee `Snapshot.incendio` (de a cinco: x, y, z, tipo 1 fuego o 2 ceniza, fuerza 0..3), solo del nivel mirado y los
 * visibles debajo del corte.
 *  - Fuego: lenguas anaranjadas sin aro de piedras (lo que la separa de una hoguera), más altas con más fuerza, que
 *    titilan; en detalle alto, humo negro que sube (no el gris de la hoguera). Luz puntual chica.
 *  - Ceniza: una mancha gris oscura chata con dos grumos (dura tres días).
 */
import type { Detalle, Emitir, FotoModelos, Modelo3D, ParteModelo } from "./api";
import { parte, ruidoCasilla } from "./comun";

const MAX = 512;
const PI = Math.PI;
const P_LLAMA = 0, P_CORAZON = 1, P_HUMO = 2, P_CENIZA = 3;

function partes(d: Detalle): ParteModelo[] {
  const out: ParteModelo[] = [];
  out[P_LLAMA] = parte(d, 1901, MAX, (k) => {
    k.cono(0.22, 0.6, 0xff6a18, { y: 0.0, ao: false, vari: 0.05 });
    k.cono(0.14, 0.45, 0xff9a30, { y: 0.0, x: 0.16, z: 0.08, ao: false, vari: 0.05, soloAlto: true });
    k.cono(0.12, 0.4, 0xff9a30, { y: 0.0, x: -0.14, z: -0.1, ao: false, vari: 0.05, soloAlto: true });
  }, { mat: "brillo" });
  out[P_CORAZON] = parte(d, 1902, MAX, (k) => {
    k.cono(0.1, 0.28, 0xffe6a0, { y: 0.0, ao: false, vari: 0 });
  }, { mat: "brillo" });
  out[P_HUMO] = parte(d, 1903, MAX * 4, (k) => {
    k.bola(0.2, 0x2a2622, { det: 0, ao: false });
  }, { colorPorInstancia: false, sombra: false });
  out[P_CENIZA] = parte(d, 1904, MAX, (k) => {
    k.cil(0.4, 0.44, 0.02, 0x45423e, { ao: false, lados: 7 });
    k.bola(0.06, 0x2c2a28, { y: 0.02, x: 0.12, s: [1, 0.4, 1], det: 0, ao: false, soloAlto: true });
    k.bola(0.05, 0x5a5650, { y: 0.02, x: -0.1, z: 0.1, s: [1, 0.4, 1], det: 0, ao: false, soloAlto: true });
  }, { colorPorInstancia: false });
  return out;
}

/** Recorre lo que se ve: `f(x, y, z, tipo, fuerza)`. */
export function cadaIncendio(fm: FotoModelos, f: (x: number, y: number, z: number, tipo: number, fuerza: number) => void): void {
  const v = (fm.snap as { incendio?: Int16Array }).incendio;
  if (!v) return;
  for (let k = 0; k + 4 < v.length; k += 5) {
    const z = v[k + 2];
    if (z < fm.corte || z > fm.hasta) continue;
    f(v[k], v[k + 1], z, v[k + 3], v[k + 4]);
  }
}

/** Emite una casilla encendida (exportada para la galería y las pruebas). */
export function emitirFuego(emitir: Emitir, x: number, y: number, Y: number, fuerza: number, t: number, alto: boolean): void {
  const X = x + 0.5, Z = y + 0.5;
  const s = 0.7 + 0.15 * Math.max(1, fuerza);
  const ti = s * (0.85 + 0.2 * Math.sin(t * 10 + x * 1.3) + 0.1 * Math.sin(t * 21 + y));
  emitir(P_LLAMA, X, Y, Z, t * 0.6 + ruidoCasilla(x, y, 5) * PI, [s, ti, s]);
  emitir(P_CORAZON, X, Y, Z, 0, [1, ti, 1]);
  if (!alto) return;
  for (let j = 0; j < 4; j++) {
    const fr = (t / 2.6 + j / 4 + ruidoCasilla(x, y, 9)) % 1;
    const r = 0.5 + 1.2 * Math.sin(fr * PI);
    emitir(P_HUMO, X + 0.2 * Math.sin(fr * 5 + x), Y + 0.6 + fr * 2.6, Z + 0.2 * Math.cos(fr * 4 + y), 0, r);
  }
}

export const caos: Modelo3D = {
  clave: "caos",
  partes,
  instancias(f, emitir) {
    const t = f.ahora / 1000;
    const alto = f.detalle === "alto";
    cadaIncendio(f, (x, y, z, tipo, fuerza) => {
      if (tipo === 1) emitirFuego(emitir, x, y, -z, fuerza, t, alto);
      else emitir(P_CENIZA, x + 0.5, -z, y + 0.5, ruidoCasilla(x, y, 3) * PI);
    });
  },
  luces(f, luz) {
    const t = f.ahora / 1000;
    let n = 0;
    cadaIncendio(f, (x, y, z, tipo) => {
      if (tipo !== 1 || n++ % 4) return; // una luz por cada cuatro casillas: el costo no crece con el incendio
      luz(x + 0.5, -z + 0.6, y + 0.5, 4, 0.8 + 0.2 * Math.sin(t * 13 + x * 3));
    });
  },
};
