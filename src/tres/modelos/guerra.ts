/**
 * Vista 3D, modelos: el choque que se lee de un vistazo (fase 9, tramo 9f; "Fase 9: guerra y diplomacia" de
 * docs/diseno.md, ficha "9f · El choque de un vistazo"). Lee `Snapshot.guerra3d.choque` (src/client/guerra-vista.ts) y
 * los enemigos de `Snapshot.defensa`; no guarda nada entre cuadros. Solo dibuja mientras hay un choque (fuera de él,
 * cero instancias: no cuesta llamadas de dibujo).
 *  - QUIÉN ES QUIÉN, por forma y no solo por color: los nuestros que pelean llevan un ARO dorado a los pies; los de
 *    enfrente, un ROMBO rojo con el color de su clan. Se ven igual de día, de noche y bajo tierra (sin luz).
 *  - QUIÉN CAE: sobre el nuestro que cayó en el choque, una PUNTA naranja que late (la herida de muerte ya tiene su
 *    manta roja en defensa.ts); sobre el que recibió un golpe leve en el último lance, una punta amarilla chica. Los
 *    suyos que cayeron quedan TENDIDOS frente a la línea, apagados (hasta 12).
 *  - POR QUÉ: lo dice el aviso del choque de la pantalla (src/client/guerra-ui.ts), con las causas y los golpes.
 * Las secuelas van en secuelas.ts; el enviado y la prenda, en colono.ts.
 */
import type { Emitir, FotoModelos, Modelo3D } from "./api";
import { juego, ruidoCasilla } from "./comun";
import type { Forja } from "./geo";
import { mezcla } from "./geo";
import { CLAN, enemigoDx, enemigoDz } from "./defensa";
import { peleaDe } from "./pelea";

const PI = Math.PI;
const T_ENEMIGO = 11, STRIDE = 6;
export const COLOR_NUESTROS = 0xffd040, COLOR_ELLOS = 0xff2a18;
export const COLOR_GOLPE = { leve: 0xffe060, grave: 0xff8a20, muerte: 0xff3020 } as const;

// Cada marca lleva su borde oscuro (no lo tiñe el color de la instancia): se lee igual sobre pasto claro, nieve o roca.
const aro = (k: Forja) => {
  k.aro(0.42, 0.09, 0x241608, { y: -0.05, lados: 12, ao: false, vari: 0 }); // el borde asoma apenas sobre el suelo
  k.aro(0.42, 0.05, 0xffffff, { y: 0.035, lados: 12, ao: false, vari: 0 });
};
const rombo = (k: Forja) => {
  k.aro(0.48, 0.095, 0x200a06, { y: -0.055, lados: 2, ao: false, vari: 0 });
  k.aro(0.48, 0.055, 0xffffff, { y: 0.035, lados: 2, ao: false, vari: 0 });
};
const golpe = (k: Forja) => k.cono(0.13, 0.28, 0xffffff, { rx: PI, y: 0.28, lados: 4, ao: false, vari: 0 });
const tendido = (k: Forja) => {
  k.cil(0.15, 0.18, 0.42, 0xffffff, { y: 0.0 });
  k.bola(0.13, 0xb8a090, { y: 0.52, det: 0 });
  k.cil(0.012, 0.012, 0.9, 0x4a3018, { x: 0.22, y: -0.1, rz: 0.3, ao: false }); // la lanza caída
};

// Peleas, parte 1: la chispa del contacto (cuatro puntas que se abren y se apagan en 0,25 s). Bajo: una pirámide.
const chispa = (k: Forja) => {
  k.cono(0.05, 0.3, 0xffffff, { rz: PI / 2, x: 0.15, lados: 3, ao: false, vari: 0 });
  k.cono(0.05, 0.3, 0xffffff, { rz: -PI / 2, x: -0.15, lados: 3, ao: false, vari: 0, soloAlto: true });
  k.cono(0.05, 0.26, 0xffffff, { y: 0.13, lados: 3, ao: false, vari: 0, soloAlto: true });
};

const J = juego(23, 128, {
  aro: [aro, { mat: "brillo", colorPorInstancia: true, sombra: false }],
  rombo: [rombo, { mat: "brillo", colorPorInstancia: true, sombra: false }],
  golpe: [golpe, { mat: "brillo", colorPorInstancia: true, sombra: false, max: 64 }],
  tendido: [tendido, { colorPorInstancia: true, sombra: true, max: 16 }],
  chispa: [chispa, { mat: "brillo", colorPorInstancia: true, sombra: false, max: 32 }],
});
const COLOR_CHISPA = 0xfff0b0, COLOR_PARADA = 0xd8e8ff;
const I = J.I;
export const PARTES_GUERRA = J.nombres;

/**
 * `?sin9f=1` (o `__sin9f = true` en la consola) apaga lo nuevo de la 9f (marcas del choque y el enviado), solo para
 * medir lo que cuesta en la misma escena: antes y después.
 */
const SIN_URL = typeof location !== "undefined" && new URLSearchParams(location.search).has("sin9f");
export const sin9f = (): boolean => SIN_URL || (globalThis as { __sin9f?: boolean }).__sin9f === true;

const enFrente = new Set<number>();
const caidos = new Set<number>();
const leves = new Set<number>();

export const guerra: Modelo3D = {
  clave: "guerra",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    if (sin9f()) return;
    const pf = peleaDe(f);
    // Peleas, parte 1: las chispas (también en el último lance, que llega por `peleaFin`, y en la demo).
    for (const c of pf.chispas) {
      const k = c.k, s = c.para ? 0.7 + k * 0.8 : 0.5 + k * 1.1;
      emitir(I.chispa, c.X, c.Y, c.Z, k * 2.2, [s, s * (1 - k * 0.7), s], c.para ? COLOR_PARADA : COLOR_CHISPA);
    }
    const ch = f.snap.guerra3d?.choque;
    if (!ch) return;
    const t = f.ahora / 1000;
    enFrente.clear(); caidos.clear(); leves.clear();
    for (const a of ch.caidos) caidos.add(a);
    for (const a of ch.nos) if (!caidos.has(a)) enFrente.add(a);
    for (const g of ch.golpes) if (g.bando === 0 && g.a >= 0 && g.grado === "leve") leves.add(g.a);
    const late = 1 + 0.18 * Math.sin(t * 6);
    // Los nuestros.
    for (const c of f.colonos) {
      if (c.z < f.corte || c.z > f.hasta) continue;
      const X = c.x + 0.5, Y = -c.z, Z = c.y + 0.5;
      if (caidos.has(c.id) && !pf.pendiente.has(c.id)) {
        emitir(I.golpe, X, Y + 1.35 + 0.06 * Math.sin(t * 4), Z, t * 1.5, 1.2 * late, COLOR_GOLPE.grave);
        continue;
      }
      if (!enFrente.has(c.id) && !pf.pendiente.has(c.id)) continue;
      emitir(I.aro, X, Y, Z, 0, 1, COLOR_NUESTROS);
      if (leves.has(c.id) && pf.marcas) emitir(I.golpe, X, Y + 1.3, Z, t * 1.5, 0.7, COLOR_GOLPE.leve);
    }
    // Los de enfrente (superficie): el rombo bajo cada uno, del color de su clan tirado al rojo.
    const d = f.snap.defensa;
    if (d && f.corte === 0) {
      const col = mezcla(CLAN[ch.ellos.clan & 7], COLOR_ELLOS, 0.8);
      for (let k = 0; k + STRIDE - 1 < d.length; k += STRIDE) {
        if (d[k] !== T_ENEMIGO) continue;
        const x = d[k + 1], y = d[k + 2], c = d[k + 5];
        emitir(I.rombo, x + 0.5 + enemigoDx(x, y, c), 0, y + 0.5 + enemigoDz(x, y, c), PI / 4, (c & 1) !== 0 ? 1.4 : 1, col);
      }
    }
    // Los suyos que cayeron, tendidos frente a la línea.
    const [fx, fy, fz] = ch.frente;
    if (fz >= f.corte && fz <= f.hasta) {
      const tela = mezcla(CLAN[ch.ellos.clan & 7], 0x6a6a6a, 0.55);
      for (let j = 0; j < Math.min(12, ch.ellos.bajas); j++) {
        if (pf.tendidoOculto.has(j)) continue; // lo dibuja pelea.ts donde cayó (cayendo o con cuerpo)
        const dx = (ruidoCasilla(fx + j, fy, 41) - 0.5) * 4, dz = (ruidoCasilla(fx, fy + j, 42) - 0.5) * 4;
        emitir(I.tendido, fx + 0.5 + dx, -fz + 0.12, fy + 0.5 + dz, ruidoCasilla(j, 3, 43) * 2 * PI, 1.1, tela, undefined, -PI / 2);
      }
    }
  },
};
