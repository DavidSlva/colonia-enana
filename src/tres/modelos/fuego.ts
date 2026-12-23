/**
 * Vista 3D, modelos: la hoguera y el humo.
 *
 * Hoguera (`Snapshot.hearths`, y `TresFoto.hearths` por nivel): la leña cruzada siempre; encendida, la llama de tres
 * lenguas que titila (brilla de noche: material sin luz) y su luz puntual con el radio que manda el núcleo
 * (`estado >> HEARTH_R_SHIFT`); dormida (brasa, HEARTH_DOZING), solo las brasas rojas que laten y una luz chica; con
 * "luz toda la noche" (HEARTH_VELA) la llama sigue de noche; apagada, la ceniza gris. El aro de piedras va fundido en
 * el terreno (piezas.ts, casilla Hoguera).
 *
 * Humo (partículas baratas, sin estado): bocanadas que nacen, suben, crecen y se achican según el reloj, de cada fuente
 * que humea en la foto: hoguera encendida (sube recto y se abre), ahumadero (bajo y gris, de lado), horno (recto),
 * fosa de cocción (torcido), tina de curtir (el olor: jirones verde pálido que se alejan), chimenea tirando (un hilo
 * que sale del techo), la pluma de la superficie (se tuerce con el viento) y la fogata de los visitantes. Solo en
 * detalle alto: en el celular no hay partículas.
 */
import type { Detalle, Emitir, FotoModelos, Modelo3D, ParteModelo } from "./api";
import { parte, Capas, cadaUno, ruidoCasilla } from "./comun";
import { HEARTH_LIT, HEARTH_DOZING, HEARTH_R_SHIFT } from "../../core/protocol";

const MAXH = 256;
const PI = Math.PI;

/** Hogueras de los niveles visibles: llama a `f(x, y, z, estado)`. */
export function cadaHoguera(fm: FotoModelos, f: (x: number, y: number, z: number, st: number) => void): void {
  const tr = fm.tres?.hearths;
  if (tr && tr.length) {
    for (let z = fm.corte; z <= fm.hasta && z < tr.length; z++) {
      const h = tr[z];
      if (h) for (let k = 0; k + 2 < h.length; k += 3) f(h[k], h[k + 1], z, h[k + 2]);
    }
    return;
  }
  const h = fm.snap.hearths;
  if (h) for (let k = 0; k + 2 < h.length; k += 3) f(h[k], h[k + 1], fm.snap.z, h[k + 2]);
}

const H_LENA = 0, H_LLAMA = 1, H_BRASA = 2, H_CENIZA = 3;

function partesHoguera(d: Detalle): ParteModelo[] {
  const out: ParteModelo[] = [];
  out[H_LENA] = parte(d, 401, MAXH, (k) => {
    for (let j = 0; j < (k.alto ? 4 : 3); j++) {
      const a = (j / (k.alto ? 4 : 3)) * PI;
      k.cil(0.035, 0.04, 0.46, j & 1 ? 0x5e3e22 : 0x6e4a2c, { y: 0.05, ry: a, rz: PI / 2 - 0.25, x: 0, lados: 5 });
    }
    k.cil(0.12, 0.14, 0.03, 0x241c18, { ao: false }); // carbón del fondo
  }, { colorPorInstancia: false, sombra: true });
  out[H_LLAMA] = parte(d, 402, MAXH, (k) => {
    k.cono(0.15, 0.5, 0xff7a20, { y: 0.06, ao: false, vari: 0.05 });
    k.cono(0.09, 0.38, 0xffb347, { y: 0.06, x: 0.07, z: 0.02, ao: false, vari: 0.05, soloAlto: true });
    k.cono(0.08, 0.34, 0xffb347, { y: 0.06, x: -0.06, z: -0.03, ao: false, vari: 0.05, soloAlto: true });
    k.cono(0.06, 0.22, 0xfff0b0, { y: 0.06, ao: false, vari: 0 });
  }, { mat: "brillo" });
  out[H_BRASA] = parte(d, 403, MAXH, (k) => {
    for (let j = 0; j < (k.alto ? 6 : 3); j++) k.bola(0.04, j & 1 ? 0xe0582a : 0xff8a3a, { x: Math.cos(j * 2.1) * 0.08, y: 0.05, z: Math.sin(j * 2.1) * 0.08, det: 0, ao: false });
  }, { mat: "brillo" });
  out[H_CENIZA] = parte(d, 404, MAXH, (k) => {
    k.cil(0.17, 0.2, 0.03, 0x8a8680, { ao: false });
    k.bola(0.05, 0x6a6660, { y: 0.03, x: 0.05, s: [1, 0.4, 1], det: 0, ao: false, soloAlto: true });
  }, { colorPorInstancia: false });
  return out;
}

export const hoguera: Modelo3D = {
  clave: "hoguera",
  partes: partesHoguera,
  instancias(f, emitir) {
    const t = f.ahora / 1000;
    cadaHoguera(f, (x, y, z, st) => {
      const X = x + 0.5, Y = -z, Z = y + 0.5;
      const lit = (st & HEARTH_LIT) !== 0, brasa = (st & HEARTH_DOZING) !== 0;
      if (!lit && !brasa) {
        emitir(H_CENIZA, X, Y, Z, ruidoCasilla(x, y, 1) * PI);
        return;
      }
      emitir(H_LENA, X, Y, Z, ruidoCasilla(x, y, 2) * PI);
      if (lit && !brasa) {
        const ti = 0.85 + 0.2 * Math.sin(t * 11 + x) + 0.1 * Math.sin(t * 23 + y);
        emitir(H_LLAMA, X, Y, Z, t * 0.7, [0.95 + 0.1 * Math.sin(t * 7), ti, 0.95 + 0.1 * Math.cos(t * 9)]);
        emitir(H_BRASA, X, Y, Z, 0);
      } else {
        const late = 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2.2 + x));
        emitir(H_BRASA, X, Y, Z, 0, 1, (Math.round(255 * late) << 16) | (Math.round(150 * late) << 8) | Math.round(110 * late));
      }
    });
  },
  luces(f, luz) {
    const t = f.ahora / 1000;
    cadaHoguera(f, (x, y, z, st) => {
      const lit = (st & HEARTH_LIT) !== 0, brasa = (st & HEARTH_DOZING) !== 0;
      if (!lit && !brasa) return;
      const r = Math.max(3, st >> HEARTH_R_SHIFT) + 1;
      if (lit && !brasa) luz(x + 0.5, -z + 0.6, y + 0.5, r, 0.85 + 0.15 * Math.sin(t * 12 + x * 3));
      else luz(x + 0.5, -z + 0.3, y + 0.5, 2.5, 0.3 + 0.1 * Math.sin(t * 2.2 + x));
    });
  },
};

// ------------------------------------------------------------------------------------------------ humo

const MAXP = 2048;
/** Clases de humo: color, subida (casillas), ancho, deriva de lado, torcido, período (s), bocanadas. */
interface Clase { c: number; sube: number; r: number; lado: number; tuerce: number; per: number; n: number }
export const HUMOS: Record<string, Clase> = {
  hoguera: { c: 0xb8b4ae, sube: 2.4, r: 0.22, lado: 0.3, tuerce: 0.2, per: 3.2, n: 6 },
  ahumadero: { c: 0xaaa69e, sube: 0.6, r: 0.2, lado: 0.9, tuerce: 0, per: 3.6, n: 5 },
  horno: { c: 0xc8c4bc, sube: 1.8, r: 0.14, lado: 0.05, tuerce: 0, per: 2.6, n: 4 },
  fosa: { c: 0x96928c, sube: 1.4, r: 0.16, lado: 0.2, tuerce: 0.5, per: 3.0, n: 4 },
  tina: { c: 0xd6e4a0, sube: 0.5, r: 0.18, lado: 2.4, tuerce: 0, per: 4.0, n: 7 },
  chimenea: { c: 0xc0bcb4, sube: 1.6, r: 0.12, lado: 0.1, tuerce: 0.1, per: 2.2, n: 4 },
  pluma: { c: 0xb0aca4, sube: 2.8, r: 0.3, lado: 1.6, tuerce: 0.2, per: 4.2, n: 6 },
  fogata: { c: 0xb8b4ae, sube: 2.2, r: 0.2, lado: 0.3, tuerce: 0.3, per: 3.4, n: 5 },
};
const RUMBO = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;
const capas = new Capas();

function bocanadas(emitir: Emitir, cl: Clase, X: number, Y: number, Z: number, t: number, sem: number, dx: number, dz: number, fuerza = 1): void {
  for (let j = 0; j < cl.n; j++) {
    const f = (t / cl.per + j / cl.n + sem) % 1;
    // Nace chica, crece y al final se achica (no hay opacidad por instancia: se apaga encogiendo).
    const r = cl.r * fuerza * (0.4 + f * 1.2) * Math.min(1, (1 - f) * 3.5);
    if (r <= 0.01) continue;
    let ax = dx, az = dz;
    if (cl === HUMOS.tina) {
      const a = (j * 0.8976 + 0.4) % (2 * PI);
      ax = Math.cos(a); az = Math.sin(a);
    }
    const ld = cl.lado * f;
    const tw = cl.tuerce * Math.sin(f * 6 + j);
    emitir(0, X + ax * ld + tw, Y + 0.25 + cl.sube * f, Z + az * ld + tw * 0.5, f * 3, r, cl.c);
  }
}

export const humo: Modelo3D = {
  clave: "humo",
  partes(d) {
    if (d !== "alto") return [];
    return [parte(d, 450, MAXP, (k) => k.bola(1, 0xffffff, { det: 0, ao: false, vari: 0.12 }), { mat: "humo" })];
  },
  instancias(f, emitir) {
    if (f.detalle !== "alto") return;
    const t = f.ahora / 1000;
    capas.al(f);
    cadaHoguera(f, (x, y, z, st) => {
      if (st & HEARTH_LIT && !(st & HEARTH_DOZING)) bocanadas(emitir, HUMOS.hoguera, x + 0.5, -z + 0.3, y + 0.5, t, ruidoCasilla(x, y, 3), 0.3, 0.2);
    });
    const Y = -capas.nivel;
    cadaUno(capas.get("vista"), 4, (k) => {
      const a = capas.get("vista")!;
      const tipo = a[k], x = a[k + 1], y = a[k + 2], n = a[k + 3];
      if (n <= 0) return;
      const cl = tipo === 2 ? HUMOS.ahumadero : tipo === 4 ? HUMOS.horno : tipo === 8 ? HUMOS.fosa : tipo === 13 ? HUMOS.tina : null;
      if (cl) bocanadas(emitir, cl, x + 0.5, Y + (tipo === 4 ? 0.5 : 0.1), y + 0.5, t, ruidoCasilla(x, y, 4), 1, 0);
    });
    cadaUno(capas.get("aguaObj"), 4, (k) => {
      const a = capas.get("aguaObj")!;
      const tipo = a[k], x = a[k + 1], y = a[k + 2], e = a[k + 3];
      if (tipo === 9 && e === 2) bocanadas(emitir, HUMOS.chimenea, x + 0.5, Y + 0.8, y + 0.5, t, ruidoCasilla(x, y, 5), 0, 0);
      else if (tipo === 12) {
        const [dx, dz] = RUMBO[(e >> 2) & 7];
        bocanadas(emitir, HUMOS.pluma, x + 0.5, Y + 0.5, y + 0.5, t, ruidoCasilla(x, y, 6), dx, dz, (e & 3) >= 2 ? 1.3 : 1);
      }
    });
    if (capas.nivel === 0)
      for (const v of capas.visitantes) if (v.mudo) bocanadas(emitir, HUMOS.fogata, v.tent[0] + 1.5, 0.2, v.tent[1] + 0.5, t, ruidoCasilla(v.tent[0], v.tent[1], 7), 0.2, 0.3);
  },
};
