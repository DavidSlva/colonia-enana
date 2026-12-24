/**
 * Vista 3D, modelos (fase 8e, tramo C2: domar y criar; ficha de vista C2 de "Criaturas fantásticas" en docs/diseno.md).
 * Lee `Snapshot.criaturas.crianzaMapa` (`CrianzaMapa` de src/core/criaturas/api.ts), que llega solo cuando cambia:
 *  - **El corral:** un cerco bajo de estacas con dos varas alrededor de su casilla (7 × 7: los criados no se alejan
 *    más de 3 de su casa), con la puerta abierta del lado +Z y sin tramo donde hay pared o agua; en la casilla, el
 *    comedero con su pasto (vacío si alguno de ese nivel lleva días sin comer: la causa del aviso se ve).
 *  - **El velario:** dos postes con su cuerda y tres telas tendidas en la galería (claras, se leen en lo oscuro), y
 *    abajo las madejas de seda que esperan al cuidador (hasta seis).
 *  - **La cinta del criado:** la pone fauna.ts (`FA_CRIADO`) con el color que da `colorCinta`: el de la ropa de su
 *    dueño (como en colono.ts), gris si está arisco y ocre si es de todos.
 *  - **La doma en curso:** una estaca con la cuerda hasta el animal quieto y, si la doma pide días (el cornamusgo),
 *    un cuenco por día: lleno el día hecho, vacío el que falta.
 *  - **La luz viva:** un aro tenue y cálido del radio de la luz de cada brasilla criada (lo que el tragaluz no pisa).
 * Todo es poco (≤ 6 criados, un corral por nivel, un velario): ninguna parte cuesta si no hay crianza.
 */
import type { Emitir, FotoModelos, Mapa3, Modelo3D } from "./api";
import { juego, idx, pared, ruidoCasilla } from "./comun";
import { hexDe, type Forja } from "./geo";
import { vivo } from "../aspecto";
import { dwarfLook } from "../../art/dwarf";
import { Tile } from "../../core/map";
import { FA_YOUNG } from "../../core/protocol";
import type { CrianzaMapa, CriaturasVista } from "../../core/criaturas/api";

const PI = Math.PI;
const MADERA = 0x7a5432, MADERA_OSC = 0x5a3c22, PASTO = 0xb8a456, CUERDA = 0xc8b080, BARRO = 0x8a5a3a;
/** Radio del cerco (casillas desde la casa) y de la luz viva (LUZ_VIVA_R de crianza.ts). */
const R_CERCO = 3, R_LUZ = 3;
/** Especie de la brasilla (SP_BRASILLA de core/systems/fauna.ts, sin traer el núcleo a la pantalla). */
const SP_BRASILLA = 15;

// Pocas partes (cada parte con instancias es una llamada de dibujo en el celular): el cerco es un tramo entero (dos
// estacas y dos varas de una casilla), el comedero va lleno o vacío, el velario es su armazón más las telas y las
// madejas, y el lazo es la estaca con su soga (escalada a lo largo).
const estacas = (k: Forja, x: number) => {
  k.cil(0.035, 0.045, 0.46, MADERA, { x, lados: k.alto ? 6 : 4, vari: 0.12 });
  k.cono(0.04, 0.06, MADERA_OSC, { x, y: 0.46, lados: k.alto ? 6 : 4 });
};
const comedero = (k: Forja, lleno: boolean) => {
  k.caja(0.56, 0.05, 0.26, MADERA_OSC);
  k.caja(0.56, 0.12, 0.04, MADERA, { y: 0.05, z: 0.11 });
  k.caja(0.56, 0.12, 0.04, MADERA, { y: 0.05, z: -0.11 });
  k.caja(0.04, 0.12, 0.26, MADERA, { x: 0.26, y: 0.05 });
  k.caja(0.04, 0.12, 0.26, MADERA, { x: -0.26, y: 0.05 });
  if (lleno) {
    k.caja(0.48, 0.07, 0.18, PASTO, { y: 0.07, vari: 0.2 });
    k.bola(0.08, PASTO, { x: 0.12, y: 0.15, s: [1.6, 0.6, 1], det: 0, soloAlto: true });
  }
};
const J = juego(41, 64, {
  // Un tramo del cerco a lo largo de X, de una casilla: estaca en cada punta y dos varas.
  tramo: [(k) => {
    estacas(k, -0.5);
    estacas(k, 0.5);
    k.caja(1, 0.035, 0.035, MADERA, { y: 0.16, vari: 0.1 });
    k.caja(1, 0.035, 0.035, MADERA, { y: 0.34, vari: 0.1 });
  }, { sombra: true, max: 160 }],
  comederoLleno: [(k) => comedero(k, true), { sombra: true, max: 16 }],
  comederoVacio: [(k) => comedero(k, false), { sombra: true, max: 16 }],
  // El velario: dos postes con su cuerda de 1,7 de largo a lo largo de X; las telas cuelgan de ella (color por instancia).
  armazon: [(k) => {
    k.cil(0.04, 0.05, 1.05, MADERA_OSC, { x: -0.85, lados: k.alto ? 6 : 4 });
    k.cil(0.04, 0.05, 1.05, MADERA_OSC, { x: 0.85, lados: k.alto ? 6 : 4 });
    k.caja(1.7, 0.02, 0.02, CUERDA, { y: 0.99, ao: false, vari: 0 });
  }, { sombra: true, max: 4 }],
  tela: [(k) => {
    // Una tela que cae en dos paños, con el borde de abajo suelto.
    k.caja(0.5, 0.62, 0.015, 0xffffff, { y: -0.62, ao: false, vari: 0.05 });
    k.caja(0.42, 0.16, 0.015, 0xeeeeee, { x: 0.03, y: -0.78, z: 0.02, rx: 0.25, ao: false, vari: 0.05, soloAlto: true });
  }, { colorPorInstancia: true, max: 24 }],
  madeja: [(k) => {
    k.bola(0.07, 0xf2ead2, { s: [1, 0.7, 1.4], det: k.alto ? 1 : 0 });
    k.aro(0.06, 0.012, 0xd8ccaa, { y: 0.03, ao: false, soloAlto: true });
  }, { max: 12 }],
  // La doma: la estaca del lazo con su soga de una unidad a lo largo de X (se escala hasta el animal) y los cuencos.
  lazo: [(k) => {
    k.cil(0.03, 0.04, 0.34, MADERA_OSC, { lados: k.alto ? 6 : 4 });
    k.caja(1, 0.016, 0.016, CUERDA, { x: 0.5, y: 0.28, ao: false, vari: 0 });
  }, { sombra: true, max: 12 }],
  cuencoLleno: [(k) => {
    k.cil(0.08, 0.06, 0.05, BARRO, { lados: k.alto ? 8 : 5 });
    k.bola(0.06, PASTO, { y: 0.05, s: [1, 0.5, 1], det: 0 });
  }, { max: 24 }],
  cuencoVacio: [(k) => k.cil(0.08, 0.06, 0.05, BARRO, { lados: k.alto ? 8 : 5 }), { max: 24 }],
  // La luz viva de la brasilla: un aro tenue del radio de su luz.
  luzViva: [(k) => k.aro(1, 0.012, 0xffc070, { lados: k.alto ? 24 : 14, ao: false, vari: 0 }), { mat: "brilloSuave", sombra: false, max: 8 }],
});
const I = J.I;
export const PARTES_CRIANZA = J.nombres;

// ------------------------------------------------------------------------------------------------ la última vista

let ultimaCv: CriaturasVista | undefined;
let ultima: CrianzaMapa | undefined;
/** Color de la cinta por ranura (de la última vista). */
const cinta = new Map<number, number>();
const ropa = new Map<number, number>();
/** Ranuras en doma y su índice en `domas`. */
const enDoma = new Map<number, number>();
/** Brasillas criadas (no ariscas): luz viva. */
const luces = new Set<number>();

const OCRE = 0xc8963c, ARISCO = 0x8c867a;
function colorRopa(persona: number): number {
  let c = ropa.get(persona);
  if (c === undefined) {
    c = vivo(hexDe(dwarfLook(persona).tunic));
    if (ropa.size > 512) ropa.clear();
    ropa.set(persona, c);
  }
  return c;
}

/** Toma la crianza de la foto (llega solo cuando cambia; main.ts la vuelve a poner en cada foto). */
export function tomarCrianza(cv: CriaturasVista | undefined): CrianzaMapa | undefined {
  if (!cv || cv === ultimaCv) return ultima;
  ultimaCv = cv;
  const v = cv.crianzaMapa;
  if (v === ultima) return ultima;
  ultima = v;
  cinta.clear();
  enDoma.clear();
  luces.clear();
  if (v) {
    for (const c of v.criados) {
      cinta.set(c.ranura, c.arisco ? ARISCO : c.persona >= 0 ? colorRopa(c.persona) : OCRE);
      if (c.sp === SP_BRASILLA && !c.arisco) luces.add(c.ranura);
    }
    v.domas.forEach((d, n) => enDoma.set(d.ranura, n));
  }
  return ultima;
}

/** El color de la cinta del criado de la ranura `id` (fauna.ts): su dueño, gris si arisco, ocre si es de todos. */
export function colorCinta(id: number): number {
  return cinta.get(id) ?? OCRE;
}

// ------------------------------------------------------------------------------------------------ el corral

/** ¿Se puede plantar una estaca en la casilla (x, y, z)? Ni pared, ni agua, ni fuera del mapa. */
function suelo(m: Mapa3, x: number, y: number, z: number): boolean {
  if (pared(m, x, y, z)) return false;
  const t = m.tiles[idx(m, x, y, z)];
  return t !== Tile.Water && t !== Tile.Hearth;
}

function corral(emitir: Emitir, m: Mapa3, cx: number, cy: number, z: number, lleno: boolean): void {
  const Y = -z;
  const x0 = cx - R_CERCO, x1 = cx + R_CERCO + 1, y0 = cy - R_CERCO, y1 = cy + R_CERCO + 1;
  // Los cuatro lados, tramo por tramo (de una casilla, con sus dos estacas). La puerta: el tramo del medio del lado +Z.
  const tramo = (mx: number, mz: number, th: number, tx: number, ty: number) => {
    if (!suelo(m, tx, ty, z)) return;
    emitir(I.tramo, mx, Y, mz, th + (ruidoCasilla(tx, ty, 3) - 0.5) * 0.05);
  };
  for (let x = x0; x < x1; x++) {
    tramo(x + 0.5, y0 + 0.05, 0, x, y0);
    if (x !== cx) tramo(x + 0.5, y1 - 0.05, 0, x, y1 - 1);
  }
  for (let y = y0; y < y1; y++) {
    tramo(x0 + 0.05, y + 0.5, PI / 2, x0, y);
    tramo(x1 - 0.05, y + 0.5, PI / 2, x1 - 1, y);
  }
  // El comedero en la casa: lleno, o vacío si alguno de este nivel lleva días sin comer.
  emitir(lleno ? I.comederoLleno : I.comederoVacio, cx + 0.5, Y, cy + 0.5, ruidoCasilla(cx, cy, 9) * 0.6 - 0.3);
}

// ------------------------------------------------------------------------------------------------ el velario

const TELAS = [0xf4eee0, 0xe8dcc8, 0xf0e6f0];
function velario(emitir: Emitir, m: Mapa3, x: number, y: number, z: number, seda: number, t: number): void {
  const Y = -z;
  // La cuerda va a lo largo de la galería: en X si las vecinas de X son abiertas, si no en Z.
  const enX = !pared(m, x - 1, y, z) || !pared(m, x + 1, y, z);
  const th = enX ? 0 : PI / 2;
  const X = x + 0.5, Z = y + 0.5;
  emitir(I.armazon, X, Y, Z, th);
  for (let j = 0; j < 3; j++) {
    const o = (j - 1) * 0.52, mece = Math.sin(t * 0.9 + j * 1.7 + x) * 0.05;
    emitir(I.tela, X + (enX ? o : 0), Y + 1.0, Z + (enX ? 0 : o), th + mece, 1, TELAS[j]);
  }
  const n = Math.min(6, Math.max(0, seda));
  for (let j = 0; j < n; j++) {
    const a = j * 1.1 + 0.4, r = 0.22 + (j & 1) * 0.08;
    emitir(I.madeja, X + Math.cos(a) * r + (enX ? 0 : 0.3), Y + 0.05, Z + Math.sin(a) * r + (enX ? 0.3 : 0), a);
  }
}

// ------------------------------------------------------------------------------------------------ el modelo

export const crianza: Modelo3D = {
  clave: "crianza",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    const v = tomarCrianza(f.snap.criaturas);
    if (!v) return;
    const m = f.mapa, t = f.ahora / 1000;
    // ¿Alguno tiene hambre en su nivel? (el comedero vacío lo dice)
    let hambreZ = 0;
    if (v.criados.length)
      for (const a of f.animales) {
        const c = cinta.has(a.id) ? v.criados.find((x) => x.ranura === a.id) : undefined;
        if (c && c.hambre > 0 && a.z < 31) hambreZ |= 1 << a.z;
      }
    for (let o = 0; o + 2 < v.corrales.length; o += 3) {
      const z = v.corrales[o + 2];
      if (z < f.corte || z > f.hasta) continue;
      corral(emitir, m, v.corrales[o], v.corrales[o + 1], z, !(hambreZ & (1 << z)));
    }
    if (v.velario.length === 4) {
      const z = v.velario[2];
      if (z >= f.corte && z <= f.hasta) velario(emitir, m, v.velario[0], v.velario[1], z, v.velario[3], t);
    }
    if (!enDoma.size && !luces.size) return;
    for (const a of f.animales) {
      if (a.z < f.corte || a.z > f.hasta) continue;
      const Y = -a.z;
      if (luces.has(a.id)) {
        const p = 1 + Math.sin(t * 1.5 + a.id) * 0.03;
        emitir(I.luzViva, a.x + 0.5, Y + 0.03, a.y + 0.5, 0, [R_LUZ * p, 1, R_LUZ * p]);
      }
      const n = enDoma.get(a.id);
      if (n === undefined) continue;
      const d = v.domas[n];
      // La estaca a un lado del animal (de cara a +X del mundo) y la soga hasta su cuello.
      const s = a.flags & FA_YOUNG ? 0.6 : 1;
      const sx = a.x + 0.5 + 0.62, sz = a.y + 0.5 + 0.18;
      const nx = a.x + 0.5 + Math.sin(a.yaw) * 0.22 * s, nz = a.y + 0.5 + Math.cos(a.yaw) * 0.22 * s;
      emitir(I.lazo, sx, Y, sz, Math.atan2(-(nz - sz), nx - sx), [Math.max(0.2, Math.hypot(nx - sx, nz - sz)), 1, 1]);
      if (d.de > 1)
        for (let j = 0; j < d.de; j++) emitir(j < d.dias ? I.cuencoLleno : I.cuencoVacio, sx + 0.02, Y, sz - 0.42 + j * 0.2, j);
    }
  },
};
