/**
 * Vista 3D, modelos: las señales del mapa que no son obras ni objetos.
 *  - Sociedad (`Snapshot.sociedad`, de a cuatro: tipo, x, y, dato; sociedad/marcas.ts): la piedra del habla (laja alta
 *    con la franja del respaldo: rojo, ámbar, verde; morada si se disputa la voz), el lugar del rito (seis piedras
 *    paradas y la del espíritu, ámbar la doctrina y violeta el credo apartado, con el suelo pisado del color; el templo
 *    con su dintel), lo disputado (estaca con el trapo rojo que flamea), los turnos de la ronda (tablita con tres
 *    muescas, la de hoy encendida) y la piedra de las leyes (losa echada con una muesca por ley; escrita, renglones y
 *    borde dorado).
 *  - Plano de la colonia (`Snapshot.plano`): cada parcela, una lámina tenue del color de su zona con su borde; la
 *    reserva ("lo próximo"), el borde a trazos y un "+"; los ejes de pasillo, una hilera de puntos desde el núcleo. Los
 *    nombres de las zonas son texto: los pone la capa HTML del motor.
 *  - Sucesos raros (`Snapshot.rarezas`, de a tres: x, y, marca): el anillo violeta que late, y el aire dulce (ondas
 *    verdes que suben), la antorcha de quien se perdió, las grietas del huerto, el moho de lo guardado y la carne mala.
 *  - Comercio (`slow.trato.piedra` y `slow.visitors`): la piedra del trato (losa con las dos manos talladas; fantasma
 *    mientras no la levantan), la tienda de los visitantes (con su banderín) y la manta con un bulto por categoría.
 */
import type { Emitir, FotoModelos, Modelo3D } from "./api";
import { Capas, cadaUno, juego, ruidoCasilla } from "./comun";
import type { Forja } from "./geo";

const PI = Math.PI;
const PIEDRA = 0x9a948a, PIEDRA_OSC = 0x5a554e;
/** Colores de las zonas del plano (los de client/plano-draw.ts, que no se importa: trae el dibujo 2D). */
export const PLANO_COLOR: Readonly<Record<number, number>> = { 1: 0xffb347, 2: 0x7fb2ff, 3: 0xd8a657, 4: 0xb0aaa0, 5: 0x8fd16b, 6: 0x6fd3e8, 7: 0xb39ddb };
const RESPALDO = [0xe0533d, 0xe8b04a, 0x7fd36b, 0xb77ce0];
const CREDO = [0xf0b545, 0xa77be8];

const piedraTrato = (k: Forja) => {
  k.caja(0.84, 0.14, 0.6, 0xa7a196, { vari: 0.06 });
  k.caja(0.04, 0.012, 0.24, 0x2f2b26, { x: -0.1, y: 0.14, rz: 0, ry: 0.5, ao: false });
  k.caja(0.04, 0.012, 0.24, 0x2f2b26, { x: 0.1, y: 0.14, ry: -0.5, ao: false });
};

const J = juego(10, 512, {
  laja: [(k) => {
    k.caja(0.3, 0.8, 0.16, PIEDRA, { vari: 0.06 });
    k.cono(0.16, 0.12, PIEDRA, { y: 0.8, lados: 4, s: [1, 1, 0.55] });
  }],
  franja: [(k) => k.caja(0.31, 0.08, 0.17, 0xffffff, { y: 0.55, ao: false, vari: 0 }), { colorPorInstancia: true, sombra: false }],
  piedraParada: [(k) => k.caja(0.13, 0.42, 0.1, PIEDRA, { vari: 0.1 })],
  espiritu: [(k) => k.bola(0.13, 0xffffff, { y: 0.15, s: [0.8, 1.2, 0.8], det: 0, ao: false })],
  pisado: [(k) => k.cil(0.48, 0.48, 0.01, 0xffffff, { ao: false, vari: 0, lados: 12 }), { mat: "tenue", colorPorInstancia: true, sombra: false }],
  dintel: [(k) => {
    for (const x of [-0.4, 0.4]) k.caja(0.1, 0.9, 0.1, PIEDRA_OSC, { x });
    k.caja(1.0, 0.1, 0.14, PIEDRA_OSC, { y: 0.9 });
  }],
  estaca: [(k) => k.cil(0.025, 0.03, 0.8, 0x6e4a2c, { lados: 5 })],
  trapo: [(k) => k.caja(0.28, 0.16, 0.012, 0xd94a3a, { x: 0.15, y: -0.16, ao: false, vari: 0.05 }), { sombra: false }],
  tablita: [(k) => {
    k.caja(0.3, 0.2, 0.04, 0xb98c56, { y: 0.25 });
    k.cil(0.02, 0.02, 0.26, 0x3a2a1c, { lados: 4 });
  }],
  muescaTurno: [(k) => k.caja(0.05, 0.12, 0.012, 0xffffff, { ao: false, vari: 0 }), { mat: "brillo", colorPorInstancia: true, sombra: false }],
  leyes: [(k) => k.caja(0.86, 0.18, 0.5, 0xa7a196, { vari: 0.06 })],
  muescaLey: [(k) => k.caja(0.04, 0.01, 0.2, 0xf4f0e6, { ao: false, vari: 0 }), { sombra: false }],
  renglon: [(k) => {
    for (let j = 0; j < 4; j++) k.caja(0.05, 0.01, 0.04, 0x2f2b26, { x: -0.12 + j * 0.08, ao: false, vari: 0 });
  }, { sombra: false }],
  bordeOro: [(k) => {
    for (const [x, z, w, d] of [[0, -0.25, 0.88, 0.03], [0, 0.25, 0.88, 0.03], [-0.43, 0, 0.03, 0.5], [0.43, 0, 0.03, 0.5]]) k.caja(w, 0.02, d, 0xe6c25a, { x, z, ao: false, vari: 0 });
  }, { mat: "brillo", sombra: false }],
  // Plano.
  zona: [(k) => k.losa(1, 1, 0xffffff, { ao: false, vari: 0 }), { mat: "tenue", colorPorInstancia: true, sombra: false, max: 2048 }],
  bordeZona: [(k) => {
    for (const [x, z, w, d] of [[0, -0.49, 1, 0.02], [0, 0.49, 1, 0.02], [-0.49, 0, 0.02, 1], [0.49, 0, 0.02, 1]]) k.caja(w, 0.004, d, 0xffffff, { x, z, ao: false, vari: 0 });
  }, { colorPorInstancia: true, sombra: false, max: 2048 }],
  trazo: [(k) => k.caja(0.5, 0.01, 0.06, 0xffffff, { ao: false, vari: 0 }), { colorPorInstancia: true, sombra: false, max: 8192 }],
  mas: [(k) => {
    k.caja(1.6, 0.02, 0.18, 0xffffff, { ao: false, vari: 0 });
    k.caja(0.18, 0.02, 1.6, 0xffffff, { ao: false, vari: 0 });
  }, { colorPorInstancia: true, sombra: false }],
  punto: [(k) => k.cil(0.06, 0.06, 0.01, 0xf2e6c9, { ao: false, vari: 0, lados: 6 }), { sombra: false, max: 4096 }],
  // Sucesos raros.
  anillo: [(k) => k.aro(0.6, 0.025, 0xbea0ff, { y: 0.03, ao: false, vari: 0 }), { mat: "brillo", sombra: false }],
  onda: [(k) => {
    for (let j = 0; j < 4; j++) k.caja(0.04, 0.12, 0.04, 0x9be07a, { x: Math.sin(j * 1.4) * 0.05, y: j * 0.11, rz: Math.cos(j * 1.4) * 0.4, ao: false, vari: 0 });
  }, { mat: "brillo", sombra: false }],
  antorcha: [(k) => k.cil(0.025, 0.03, 0.45, 0x6e4a2a, { lados: 5 })],
  llamita: [(k) => k.cono(0.06, 0.16, 0xffb347, { ao: false, vari: 0 }), { mat: "brillo", sombra: false }],
  grietas: [(k) => {
    const pts = [[-0.35, -0.2], [-0.1, 0], [-0.2, 0.2], [0.15, 0.05], [0.35, 0.3]];
    for (let j = 0; j + 1 < pts.length; j++) {
      const [x0, z0] = pts[j], [x1, z1] = pts[j + 1];
      k.caja(Math.hypot(x1 - x0, z1 - z0), 0.015, 0.05, 0x2a1a10, { x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: 0.07, ry: -Math.atan2(z1 - z0, x1 - x0), ao: false, vari: 0 });
    }
  }, { sombra: false }],
  bulto: [(k) => {
    k.bola(0.24, 0xffffff, { y: 0.08, s: [1.2, 0.6, 0.9] });
    for (const [x, z] of [[-0.1, 0.05], [0.08, 0.12], [0.15, -0.02]]) k.bola(0.04, 0x1a1410, { x, y: 0.2, z, s: [1, 0.4, 1], det: 0, ao: false });
  }, { colorPorInstancia: true }],
  // Comercio.
  piedraTrato: [piedraTrato],
  piedraTratoF: [piedraTrato, { mat: "fantasma", sombra: false }],
  tienda: [(k) => {
    k.cono(0.75, 1.15, 0xffffff, { lados: k.alto ? 6 : 4, ry: PI / 4 });
    k.caja(0.3, 0.45, 0.02, 0x2a1d12, { z: 0.5, ao: false });
    k.cil(0.02, 0.02, 0.35, 0x15100c, { y: 1.1, lados: 4 });
  }, { colorPorInstancia: true }],
  banderin: [(k) => k.caja(0.22, 0.12, 0.012, 0xffffff, { x: 0.12, ao: false, vari: 0 }), { colorPorInstancia: true, sombra: false }],
  manta: [(k) => k.losa(0.92, 0.92, 0xa0442e, { y: 0.01, vari: 0.04 }), { sombra: false }],
  bHongo: [(k) => { k.cil(0.03, 0.03, 0.06, 0xf1e6cf, {}); k.bola(0.06, 0xd8b878, { y: 0.06, s: [1, 0.6, 1], det: 0 }); }],
  bLosa: [(k) => k.caja(0.18, 0.05, 0.14, 0x9a958c, {})],
  bBrillo: [(k) => k.punta(0.07, 0xe6c84a, { y: 0.07, ao: false }), { mat: "brillo" }],
  bPiel: [(k) => k.caja(0.22, 0.025, 0.16, 0x8a5a32, { vari: 0.12 })],
  bHueso: [(k) => { k.cil(0.02, 0.02, 0.2, 0xefe8d6, { y: 0.03, rz: PI / 2, lados: 4 }); k.bola(0.03, 0xefe8d6, { x: 0.1, y: 0.03, det: 0 }); k.bola(0.03, 0xefe8d6, { x: -0.1, y: 0.03, det: 0 }); }],
  bAtado: [(k) => { k.cil(0.06, 0.06, 0.2, 0x7a5530, { y: 0.06, rz: PI / 2 }); k.cil(0.065, 0.065, 0.02, 0xc9a860, { y: 0.06, rz: PI / 2, ao: false }); }],
  bHacha: [(k) => { k.cil(0.012, 0.012, 0.22, 0x7a5530, { y: 0.02, rz: PI / 2, lados: 4 }); k.caja(0.05, 0.03, 0.09, 0xb9b4aa, { x: 0.1, y: 0.02 }); }],
  bVasija: [(k) => { k.bola(0.07, 0xb8653a, { y: 0.07, det: 0 }); k.cil(0.03, 0.04, 0.04, 0x6e3a20, { y: 0.12 }); }],
});
const I = J.I;
export const PARTES_SENALES = J.nombres;
const BULTO = [I.bHongo, I.bLosa, I.bBrillo, I.bPiel, I.bHueso, I.bAtado, I.bHacha, I.bVasija];

export function emitirSociedad(emitir: Emitir, tipo: number, x: number, y: number, Y: number, d: number, t: number): void {
  const X = x + 0.5, Z = y + 0.5;
  switch (tipo) {
    case 1:
      emitir(I.laja, X, Y, Z, (ruidoCasilla(x, y, 1) - 0.5) * 0.4);
      emitir(I.franja, X, Y, Z, (ruidoCasilla(x, y, 1) - 0.5) * 0.4, 1, RESPALDO[Math.min(3, Math.max(0, d))]);
      return;
    case 2: {
      const col = CREDO[d & 1], templo = d >= 2;
      emitir(I.pisado, X, Y + 0.008, Z, 0, 1, col);
      for (let j = 0; j < 6; j++) {
        const a = (j / 6) * 2 * PI;
        emitir(I.piedraParada, X + Math.cos(a) * 0.38, Y, Z + Math.sin(a) * 0.38, -a + PI / 2, 0.9 + ruidoCasilla(x + j, y, 2) * 0.3);
      }
      const g = 0.75 + 0.25 * Math.sin(t * 1.6);
      emitir(I.espiritu, X, Y, Z, 0, 1, col === CREDO[0] ? (Math.round(240 * g) << 16) | (Math.round(181 * g) << 8) | Math.round(69 * g) : (Math.round(167 * g) << 16) | (Math.round(123 * g) << 8) | Math.round(232 * g));
      if (templo) emitir(I.dintel, X, Y, Z, 0);
      return;
    }
    case 3:
      emitir(I.estaca, X, Y, Z, 0);
      emitir(I.trapo, X, Y + 0.8, Z, 0.3 * Math.sin(t * 3.3 + x), 1);
      return;
    case 4: {
      emitir(I.tablita, X + 0.38, Y, Z + 0.38, 0);
      for (let j = 0; j < 3; j++) emitir(I.muescaTurno, X + 0.28 + j * 0.1, Y + 0.29, Z + 0.405, 0, 1, j === d ? 0xffd75a : 0x3a2a1c);
      return;
    }
    case 5: {
      const n = Math.max(1, Math.min(6, d & 7)), escrita = (d & 8) !== 0;
      emitir(I.leyes, X, Y, Z, 0);
      if (escrita) {
        for (let j = 0; j < Math.min(4, n); j++) emitir(I.renglon, X, Y + 0.18, Z - 0.15 + j * 0.1, 0);
        emitir(I.bordeOro, X, Y + 0.18, Z, 0);
      } else for (let j = 0; j < n; j++) emitir(I.muescaLey, X - 0.3 + j * 0.12, Y + 0.18, Z, 0);
      return;
    }
  }
}

export function emitirRareza(emitir: Emitir, x: number, y: number, Y: number, marca: number, t: number): void {
  const X = x + 0.5, Z = y + 0.5;
  emitir(I.anillo, X, Y, Z, 0, 0.95 + 0.1 * Math.sin(t * 3.3));
  switch (marca) {
    case 1:
      for (let j = 0; j < 3; j++) {
        const f = (t * 0.5 + j / 3) % 1;
        emitir(I.onda, X - 0.25 + j * 0.25, Y + f * 0.6, Z, 0, Math.min(1, (1 - f) * 3));
      }
      return;
    case 2:
      emitir(I.antorcha, X, Y, Z, 0, 1, undefined, undefined, 0.15);
      emitir(I.llamita, X, Y + 0.44, Z + 0.07, t, [1, 0.85 + 0.25 * Math.sin(t * 11), 1]);
      return;
    case 3: emitir(I.grietas, X, Y, Z, 0); return;
    default: emitir(I.bulto, X, Y, Z, 0, 1, marca === 5 ? 0xb0574a : 0xc9a55a);
  }
}

const capas = new Capas();
const AZUL = 0x6f8fb0, OCRE = 0xc9873a;

export const senales: Modelo3D = {
  clave: "senales",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    capas.al(f);
    const Y = -capas.nivel, t = f.ahora / 1000;
    const so = capas.get("sociedad");
    cadaUno(so, 4, (k) => emitirSociedad(emitir, so![k], so![k + 1], so![k + 2], Y, so![k + 3], t));
    const rz = capas.get("rarezas");
    cadaUno(rz, 3, (k) => emitirRareza(emitir, rz![k], rz![k + 1], Y, rz![k + 2], t));
    const pl = capas.get("plano");
    if (pl && pl.length >= 5) emitirPlano(emitir, pl, Y);
    if (capas.nivel === 0) {
      const pd = capas.piedra;
      if (pd) emitir(pd.estado === 0 ? I.piedraTratoF : I.piedraTrato, pd.x + 0.5, 0, pd.y + 0.5, 0);
      for (const v of capas.visitantes) {
        if (v.manta && v.goods) emitirManta(emitir, v.manta[0], v.manta[1], v.goods);
        if (v.mudo) continue;
        const cloth = v.kind === "comerciantes" ? OCRE : AZUL;
        emitir(I.tienda, v.tent[0] + 0.5, 0, v.tent[1] + 0.5, 0, 1, cloth);
        emitir(I.banderin, v.tent[0] + 0.5, 1.38, v.tent[1] + 0.5, 0.3 * Math.sin(t * 2.5), 1, 0xfff4c2);
      }
    }
  },
};

export function emitirManta(emitir: Emitir, x: number, y: number, goods: readonly number[]): void {
  emitir(I.manta, x + 0.5, 0, y + 0.5, 0);
  const n = Math.min(goods.length, 6);
  for (let j = 0; j < n; j++) {
    const p = BULTO[goods[j]];
    if (p !== undefined) emitir(p, x + 0.2 + (j % 3) * 0.3, 0.01, y + 0.3 + Math.floor(j / 3) * 0.4, j * 0.7);
  }
}

/** El plano: [nx, ny, enNivel, P, R] y por parcela [x0, y0, tipo, flags]. */
export function emitirPlano(emitir: Emitir, d: ArrayLike<number>, Y: number): void {
  const nx = d[0], ny = d[1], enNivel = d[2] === 1, P = d[3], R = d[4];
  for (let k = 5; k + 3 < d.length; k += 4) {
    const x0 = d[k], y0 = d[k + 1], tipo = d[k + 2], res = (d[k + 3] & 1) === 1;
    const col = PLANO_COLOR[tipo] ?? 0xffffff;
    const cx = x0 + P / 2, cz = y0 + P / 2;
    // Z2: lo que deduce la colonia va tenue y a trazos (lo que marca el jugador, lleno: modelos/zonas.ts).
    if (!res) emitir(I.zona, cx, Y + 0.02, cz, 0, [P, 1, P], col);
    {
      // Borde a trazos (y el "+" en la reserva).
      for (let j = 0; j < P; j++) {
        if (j & 1) continue;
        emitir(I.trazo, x0 + j + 0.5, Y + 0.02, y0 + 0.05, 0, 1, col);
        emitir(I.trazo, x0 + j + 0.5, Y + 0.02, y0 + P - 0.05, 0, 1, col);
        emitir(I.trazo, x0 + 0.05, Y + 0.02, y0 + j + 0.5, PI / 2, 1, col);
        emitir(I.trazo, x0 + P - 0.05, Y + 0.02, y0 + j + 0.5, PI / 2, 1, col);
      }
      if (res) emitir(I.mas, cx, Y + 0.03, cz, 0, 1, col);
    }
  }
  if (enNivel) {
    const L = R * P + 2;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
      for (let s = 3; s < L; s += 1.5) emitir(I.punto, nx + 0.5 + dx * s, Y + 0.03, ny + 0.5 + dy * s, 0);
  }
}
