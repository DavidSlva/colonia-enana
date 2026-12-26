/**
 * Peleas y monstruos, parte 7 ("Huellas y fama", 2026-12-26): el modelo "huellas". Lee `Snapshot.huellas3d`
 * (src/client/huellas-vista.ts), pide al director puro (src/tres/huellas.ts) qué queda en el suelo y lo dibuja:
 * terrones de pasto revuelto, astas partidas, rodelas de ellos, la marca de tierra pisada que se achica con los días y
 * los huesos de la Grande (costillas, cráneo, sueltos; o los restos chicos con el cuero cortado). La Grande tendida
 * (los primeros días) la dibuja criaturas.ts con su propio cuerpo caído: aquí solo se dice cuál (`cuerposTendidos`).
 *
 * No guarda nada de la partida; la cámara no se mueve; no hay pausas. Costo en el celular: nada sin huellas; con
 * huellas, hasta 8 llamadas de dibujo (una por pieza a la vista) y como mucho lo de `TOPE_HUELLAS`.
 *
 * `?demo=huellas` (src/client/demos.ts): un choque y una gran cacería de ejemplo que envejecen un día por segundo (la
 * Grande tendida, sus huesos, la tierra que se borra); `&dia=N` deja la escena quieta en el día N; `&restos=reliquia|
 * pieza|venta|nunca` lo que se eligió con los restos; `&cual=0..7` el cuerpo. Solo vista (`globalThis.__huellasDemo`).
 */
import type { Emitir, FotoModelos, Modelo3D } from "./api";
import type { Forja } from "./geo";
import { juego } from "./comun";
import { TICKS_PER_DAY } from "../../core/calendar";
import { CUERPOS, type Arma, type Piel } from "../../core/criaturas/api";
import { fasesCuerpo, type CuerpoTres, type HuellasTres, type RestosDe } from "../../client/huellas-vista";
import { cosasDe, faseCuerpo, type CosaH } from "../huellas";

const PI = Math.PI;
const terron = (k: Forja) => {
  k.caja(0.22, 0.05, 0.16, 0x5a4630, { vari: 0.15 });
  k.caja(0.1, 0.04, 0.12, 0x6f7a3c, { x: 0.06, y: 0.03, z: 0.02, ry: 0.5, ao: false, soloAlto: true });
};
const marca = (k: Forja) => k.cil(1, 1, 0.012, 0x6a5f3a, { lados: k.alto ? 9 : 6, ao: false, vari: 0.06 });
const asta = (k: Forja) => {
  k.cil(0.028, 0.028, 0.62, 0x7a5432, { rz: PI / 2, x: -0.12, y: 0.03, lados: k.alto ? 5 : 3 });
  k.cono(0.035, 0.12, 0xc9b48a, { rz: -PI / 2, x: 0.25, y: 0.03, ao: false, lados: 3 });
  k.cil(0.028, 0.028, 0.26, 0x7a5432, { rz: PI / 2, ry: 0.7, x: -0.3, y: 0.03, z: 0.26, lados: 3, soloAlto: true });
};
const rodela = (k: Forja) => {
  k.cil(0.26, 0.26, 0.035, 0x8a6238, { lados: k.alto ? 7 : 5, vari: 0.12 });
  k.cil(0.07, 0.07, 0.05, 0x9a948a, { y: 0.02, lados: k.alto ? 5 : 3, ao: false });
};
const costilla = (k: Forja) => k.aro(0.32, 0.03, 0xe6dcc4, { arco: PI, rx: PI / 2, ry: PI / 2, lados: k.alto ? 4 : 3 });
const craneo = (k: Forja) => {
  k.caja(0.32, 0.22, 0.26, 0xe9e0c8, { y: 0.11 });
  k.cono(0.12, 0.3, 0xd8cdb2, { rz: -PI / 2, x: 0.28, y: 0.08, lados: k.alto ? 5 : 3 });
};
const hueso = (k: Forja) => k.cil(0.035, 0.035, 0.5, 0xe3d8bf, { rz: PI / 2, y: 0.03, lados: k.alto ? 5 : 3 });
const cuero = (k: Forja) => k.caja(0.6, 0.025, 0.45, 0x6b4a32, { vari: 0.1 });

const J = juego(71, 32, {
  terron: [terron, { sombra: false, max: 96 }],
  marca: [marca, { sombra: false, max: 36 }],
  asta: [asta, { sombra: false, max: 32 }],
  rodela: [rodela, { sombra: false, max: 32 }],
  costilla: [costilla, { max: 24 }],
  craneo: [craneo, { max: 4 }],
  hueso: [hueso, { max: 16 }],
  cuero: [cuero, { max: 4 }],
});
const I = J.I;

// ------------------------------------------------------------------------------------------------ la demo

interface DemoHuellas { x: number; y: number; z: number; dia?: number; restos?: string; cual?: number; t0?: number }
const demoDe = (): DemoHuellas | null => (globalThis as { __huellasDemo?: DemoHuellas }).__huellasDemo ?? null;
/** Id de la Grande de la demo (lejos de las de la partida y de las otras demos). */
export const DEMO_HUELLAS_G = 900200;
/** Días que dura el ciclo de la demo (un día por segundo). */
export const DEMO_DIAS = 18;
const PIEL_ARMA: [Piel, Arma][] = [["anfibia", "mordida"], ["pizarra", "pisoton"], ["olfato_sangre", "chillido"], ["cavadora", "mordida"], ["con_crias", "mordida"], ["luz_propia", "espinas"], ["dormidora", "abrazo"], ["muchos_ojos", "espinas"]];

/** La escena de la demo en el día `dia` (con fracción): un choque frente a una boca y una gran cacería. */
export function escenaDemo(dm: DemoHuellas, dia: number): { h3: HuellasTres; tick: number } {
  const D = TICKS_PER_DAY;
  const cual = (((dm.cual ?? 1) % 8) + 8) % 8;
  const restos: RestosDe = (["reliquia", "pieza", "venta", "nunca"] as const).find((r) => r === dm.restos) ?? "nunca";
  const tr = restos === "nunca" ? -1 : 1 * D;
  const [piel, arma] = PIEL_ARMA[cual];
  const c: CuerpoTres = { g: DEMO_HUELLAS_G + cual, x: dm.x + 1, y: dm.y + 2, z: dm.z, cuerpo: CUERPOS[cual], piel, arma, tamano: "grande", herido: 0, t: 0, ...fasesCuerpo(0, restos, tr) };
  return {
    tick: Math.floor(dia * D),
    h3: {
      dura: 20 * D,
      cuerpos: [c],
      huellas: [
        { x: dm.x - 1, y: dm.y - 3, z: dm.z, t: 0, donde: 0, golpes: 16, caidos: 2, bajas: 4, cede: 2, bestia: false },
        { x: dm.x + 1, y: dm.y + 2, z: dm.z, t: 0, donde: 0, golpes: 8, caidos: 0, bajas: 0, cede: 2, bestia: true },
      ],
    },
  };
}

let ultFoto: unknown = null, ultAhora = -1;
let cuadro: { h3: HuellasTres | null; tick: number } = { h3: null, tick: 0 };
/** Lo que se dibuja en este cuadro: lo de la partida o lo de la demo, y el tick con que se mira. */
function deCuadro(f: FotoModelos): { h3: HuellasTres | null; tick: number } {
  if (f.snap === ultFoto && f.ahora === ultAhora) return cuadro;
  ultFoto = f.snap;
  ultAhora = f.ahora;
  const dm = demoDe();
  if (dm) {
    dm.t0 ??= f.ahora;
    const dia = dm.dia ?? (((f.ahora - dm.t0) / 1000) % DEMO_DIAS);
    cuadro = escenaDemo(dm, dia);
  } else cuadro = { h3: f.snap.huellas3d ?? null, tick: f.snap.tick };
  return cuadro;
}

/** Las Grandes muertas que este cuadro dibuja tendidas (las dibuja criaturas.ts con su cuerpo caído). */
export function cuerposTendidos(f: FotoModelos): CuerpoTres[] {
  const { h3, tick } = deCuadro(f);
  if (!h3) return [];
  return h3.cuerpos.filter((c) => c.z >= f.corte && c.z <= f.hasta && faseCuerpo(c, tick).fase === "tendida");
}

const PARTE: Record<CosaH["k"], number> = { terron: I.terron, marca: I.marca, asta: I.asta, rodela: I.rodela, costilla: I.costilla, craneo: I.craneo, hueso: I.hueso, cuero: I.cuero };

export const huellas: Modelo3D = {
  clave: "huellas",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    const { h3, tick } = deCuadro(f);
    if (!h3) return;
    for (const c of cosasDe(h3, tick, f.detalle, f.corte, f.hasta)) {
      if (c.s <= 0.02) continue;
      if (c.k === "marca") emitir(PARTE.marca, c.X, c.Y, c.Z, c.giro, [c.s, 1, c.s]);
      else emitir(PARTE[c.k], c.X, c.Y, c.Z, c.giro, c.s, undefined, undefined, 0, c.ladea ?? 0);
    }
  },
};
