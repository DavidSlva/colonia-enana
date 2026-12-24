/**
 * Vista 3D, modelos: la enfermería (tramo E5; fichas E-V1, E-V2 y E5 de "Enfermería y zonas" en docs/diseno.md).
 *  - EL RINCÓN DEL CURANDERO (`OBJ_CURA` = 21 de `Snapshot.vista`): banco bajo de piedra, una cuerda entre dos estacas
 *    con tres manojos de musgo (verdes si la colonia sabe la Hierba de la herida; pardos y secos si se olvidó) y un cubo
 *    de madera con su agua. Da la espalda a la pared.
 *  - LA CAMA DE CURAR (`Snapshot.enfermeria3d.camas`): jergón con manta clara y cabecera de dos piedras; la manta se
 *    mancha en tres grados (rojo oscuro) y el día que la lavan queda tendida a los pies, mojada, en dos varas. Con el
 *    herido acostado, la manta lo cubre.
 *  - EL CUIDADO DE CADA COLONO (arrodillado, al hombro, acostado, venda, tablilla, fiebre) lo dibuja colono.ts: este
 *    archivo le pasa los bits de `enfermeria3d.cuidado` con `fuenteCuidado`.
 * La muleta y el parche son de secuelas.ts (no se duplican: E2 las pone ahí con `fuenteSecuelas`). Sin enfermería no hay capa ni instancias: cero llamadas.
 */
import type { Emitir, FotoModelos, Modelo3D } from "./api";
import { Capas, cadaUno, giroContraPared, juego } from "./comun";
import { fuenteCuidado } from "./colono";
import { ENF3_CAMA, ENF3_CUIDADO } from "../../core/protocol";

/** Tipo del rincón en `Snapshot.vista` (OBJ_CURA de core/systems/vista.ts: no se importa el núcleo en la vista). */
export const VISTA_CURA = 21;
const PIEDRA = 0x8e887e, PIEDRA_OSC = 0x6a655d, MADERA = 0x8a6236, MADERA_OSC = 0x5a3e22, PAJA = 0xb89a62;
const MANTA = 0xf0ead8, MANTA_MOJADA = 0xc4bdaa, MANCHA = 0x6a1c18, AGUA = 0x6aa6c0;
const MUSGO = 0x6f9a3c, MUSGO_SECO = 0x8a7448, CORTINA = 0x8a6a4a;

const J = juego(41, 32, {
  // E-V1: el banco, las estacas con la cuerda y el cubo (una parte).
  rincon: [(k) => {
    k.caja(0.66, 0.2, 0.28, PIEDRA, { x: -0.08, z: -0.18 });
    k.caja(0.7, 0.04, 0.32, PIEDRA_OSC, { x: -0.08, y: 0.2, z: -0.18, soloAlto: true });
    for (const x of [-0.42, 0.34]) k.cil(0.022, 0.028, 0.78, MADERA_OSC, { x, z: -0.38, lados: 5 });
    k.caja(0.78, 0.012, 0.012, 0xc8b48a, { x: -0.04, y: 0.74, z: -0.38, ao: false, vari: 0 }); // la cuerda
    k.cil(0.12, 0.1, 0.22, MADERA, { x: 0.26, z: 0.2, lados: k.alto ? 9 : 6 }); // el cubo
    k.cil(0.125, 0.125, 0.025, MADERA_OSC, { x: 0.26, y: 0.17, z: 0.2, ao: false, vari: 0, soloAlto: true }); // el aro
    k.caja(0.02, 0.12, 0.02, MADERA_OSC, { x: 0.26, y: 0.26, z: 0.2, rz: 1.2, ao: false, soloAlto: true }); // el asa
  }, { sombra: true }],
  agua: [(k) => k.cil(0.105, 0.105, 0.012, AGUA, { y: 0.205, ao: false, vari: 0, lados: k.alto ? 9 : 6 }), { sombra: false }],
  // Un manojo colgado de la cuerda (el color lo pone la instancia: verde o seco).
  manojo: [(k) => {
    k.caja(0.075, 0.17, 0.06, 0xffffff, { y: -0.17, ao: false });
    k.caja(0.03, 0.03, 0.03, 0xd8c49a, { y: -0.02, ao: false, vari: 0 }); // el nudo
  }, { colorPorInstancia: true, sombra: false, max: 96 }],
  // E-V2: el jergón con la cabecera de dos piedras.
  cama: [(k) => {
    k.caja(0.56, 0.1, 0.84, PAJA, { z: 0.04 });
    k.bola(0.11, PIEDRA, { x: -0.15, y: 0.07, z: -0.4, s: [1, 0.85, 0.8], det: 0 });
    k.bola(0.11, PIEDRA_OSC, { x: 0.15, y: 0.07, z: -0.41, s: [1, 0.85, 0.8], det: 0 });
  }, { sombra: true }],
  // La manta (el color: clara, o la del herido encima; las manchas van aparte).
  manta: [(k) => {
    k.caja(0.54, 0.05, 0.58, 0xffffff, { z: 0.12, ao: false });
    k.caja(0.545, 0.02, 0.06, 0xe6dcc4, { y: 0.045, z: -0.15, ao: false, vari: 0, soloAlto: true }); // el doblez
  }, { colorPorInstancia: true, sombra: false }],
  mancha: [(k) => k.caja(0.12, 0.012, 0.1, MANCHA, { ao: false, vari: 0.12 }), { sombra: false, max: 96 }],
  // La manta tendida a los pies, mojada, en dos varas (el día que la lavaron).
  tendida: [(k) => {
    for (const x of [-0.28, 0.28]) k.cil(0.016, 0.02, 0.5, MADERA_OSC, { x, z: 0.47, lados: 4 });
    k.caja(0.6, 0.016, 0.016, MADERA_OSC, { y: 0.48, z: 0.47, ao: false, vari: 0 });
    k.caja(0.52, 0.34, 0.025, MANTA_MOJADA, { y: 0.14, z: 0.47, ao: false });
    k.caja(0.52, 0.34, 0.025, MANTA_MOJADA, { y: 0.14, z: 0.5, ao: false, soloAlto: true });
  }, { sombra: true }],
  // E4: la cortina del aislado, una tela parda colgada de una vara entre dos estacas, del lado abierto de su lugar.
  cortina: [(k) => {
    for (const x of [-0.4, 0.4]) k.cil(0.018, 0.022, 0.9, MADERA_OSC, { x, lados: 4 });
    k.caja(0.86, 0.016, 0.016, MADERA_OSC, { y: 0.88, ao: false, vari: 0 });
    k.caja(0.76, 0.7, 0.025, CORTINA, { y: 0.5, ao: false });
    k.caja(0.76, 0.05, 0.03, 0x5e4630, { y: 0.84, ao: false, vari: 0, soloAlto: true }); // el doblez de arriba
  }, { sombra: true }],
});
const I = J.I;
export const PARTES_ENFERMERIA = J.nombres;

/** Dónde van las manchas sobre la manta, por grado (1 a 3). */
const MANCHAS: readonly (readonly [number, number, number])[] = [[0.06, 0.1, 1], [-0.12, 0.24, 0.8], [0.14, -0.02, 1.3]];

/** Emite el rincón en la casilla (x, y) a la altura Y, girado `giro`; `musgo`: la Hierba se sabe. */
export function emitirRincon(emitir: Emitir, x: number, y: number, Y: number, giro: number, musgo: boolean, t = 0): void {
  const X = x + 0.5, Z = y + 0.5, cg = Math.cos(giro), sg = Math.sin(giro);
  const en = (lx: number, ly: number, lz: number, p: number, col?: number, inc?: number) =>
    emitir(p, X + lx * cg + lz * sg, Y + ly, Z - lx * sg + lz * cg, giro, 1, col, undefined, inc);
  en(0, 0, 0, I.rincon);
  en(0.26, 0, 0.2, I.agua);
  const col = musgo ? MUSGO : MUSGO_SECO;
  for (let j = 0; j < 3; j++) en(-0.3 + j * 0.27, 0.74, -0.38, I.manojo, j === 1 ? (musgo ? 0x5a8a30 : 0x7a6640) : col, 0.05 * Math.sin(t * 0.9 + j * 2));
}

/** Emite una cama de curar: `mancha` 0..3, `ocupada` (la manta cubre al herido) y `tendida` (la lavaron hoy). */
export function emitirCama(emitir: Emitir, x: number, y: number, Y: number, giro: number, mancha: number, ocupada: boolean, tendida: boolean): void {
  const X = x + 0.5, Z = y + 0.5, cg = Math.cos(giro), sg = Math.sin(giro);
  const en = (lx: number, ly: number, lz: number, p: number, col?: number, esc: number | readonly [number, number, number] = 1) =>
    emitir(p, X + lx * cg + lz * sg, Y + ly, Z - lx * sg + lz * cg, giro, esc, col);
  en(0, 0, 0, I.cama);
  if (tendida && !ocupada) {
    en(0, 0, 0, I.tendida);
    return;
  }
  // Con el herido acostado la manta sube y lo cubre del pecho a los pies.
  const my = ocupada ? 0.34 : 0.1, mz = ocupada ? 0.06 : 0;
  en(0, my, mz, I.manta, MANTA);
  for (let j = 0; j < Math.min(3, Math.max(0, mancha)); j++) {
    const [lx, lz, e] = MANCHAS[j];
    en(lx, my + 0.05, lz + mz, I.mancha, undefined, [e, 1, e]);
  }
}

const capas = new Capas();

export const enfermeria: Modelo3D = {
  clave: "enfermeria",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    if (sinE5()) return;
    const e3 = f.snap.enfermeria3d;
    capas.al(f);
    const z = capas.nivel, t = f.ahora / 1000;
    const vi = capas.get("vista");
    cadaUno(vi, 4, (k) => {
      if (vi![k] !== VISTA_CURA) return;
      const x = vi![k + 1], y = vi![k + 2];
      emitirRincon(emitir, x, y, -z, giroContraPared(f.mapa, x, y, z), (e3?.musgo ?? 1) === 1, t);
    });
    if (!e3) return;
    const c = e3.camas;
    for (let k = 0; k + ENF3_CAMA - 1 < c.length; k += ENF3_CAMA) {
      const cz = c[k + 2];
      if (cz < f.corte || cz > f.hasta) continue;
      emitirCama(emitir, c[k], c[k + 1], -cz, giroContraPared(f.mapa, c[k], c[k + 1], cz), c[k + 3], c[k + 4] === 1, c[k + 5] === 1);
    }
    // E4: la cortina de cada aislado, a medio paso de su lugar hacia el lado abierto (de espaldas a la pared).
    const co = e3.cortinas;
    if (co)
      for (let k = 0; k + 2 < co.length; k += 3) {
        const cz = co[k + 2];
        if (cz < f.corte || cz > f.hasta) continue;
        const g = giroContraPared(f.mapa, co[k], co[k + 1], cz);
        emitir(I.cortina, co[k] + 0.5 + Math.sin(g) * 0.48, -cz, co[k + 1] + 0.5 + Math.cos(g) * 0.48, g, 1);
      }
  },
};

/**
 * `?sinE5=1` (o `__sinE5 = true` en la consola) apaga lo de la E5 (rincón, camas, poses y vendas), solo para medir el
 * costo en el mismo cuadro con y sin la enfermería. El rincón también lo apaga (es tipo 21 de la vista: sin esto,
 * objetos.ts no lo dibuja).
 */
const SIN_URL = typeof location !== "undefined" && new URLSearchParams(location.search).has("sinE5");
export const sinE5 = (): boolean => SIN_URL || (globalThis as { __sinE5?: boolean }).__sinE5 === true;

// El cuidado de cada colono va a colono.ts (las poses y las partes del cuerpo son del colono).
fuenteCuidado((f, bits, otro) => {
  const cu = f.snap.enfermeria3d?.cuidado;
  if (!cu || sinE5()) return;
  for (let k = 0; k + ENF3_CUIDADO - 1 < cu.length; k += ENF3_CUIDADO) {
    bits.set(cu[k], cu[k + 1]);
    if (cu[k + 2] >= 0) otro.set(cu[k], cu[k + 2]);
  }
});
