/**
 * Vista 3D, modelos: las secuelas que deja una herida (fase 9, tramo 9f; ficha W13 de "Fase 9" y E-V6 de "Enfermería y
 * zonas" en docs/diseno.md). Un archivo propio para que la guerra y la enfermería usen las mismas partes:
 *  - la MULETA bajo el brazo derecho, que va y viene con el paso corto del cojo (el colono cojea: `esCojo`, colono.ts);
 *  - el PARCHE sobre el ojo izquierdo con su cinta alrededor de la cabeza;
 *  - la MANO VENDADA (la izquierda, envuelta y más gruesa);
 *  - la CICATRIZ, una franja más clara en la mejilla.
 * De dónde sale quién tiene qué: `Snapshot.defensa` (registros DEF_SECUELA = 14: a agente, b tipo, de la 9b) y lo que
 * agregue otro tramo con `fuenteSecuelas` (la enfermería, E5: pata de roble, mano de bronce…). Se lee una vez por cuadro.
 */
import type { ColonoVista, Emitir, FotoModelos, Modelo3D } from "./api";
import { juego, Marco } from "./comun";
import type { Forja } from "./geo";
import { FLAG_CHILD } from "../../core/protocol";

/** La escala del colono (ESCALA_COLONO de colono.ts, que importa este archivo: se repite para no hacer un ciclo). */
const ESCALA = 1.2;

/** Tipos de secuela (el orden de SECUELAS de src/core/defensa: cojera, ojo, mano, cara). */
export const SEC_MULETA = 0, SEC_PARCHE = 1, SEC_MANO = 2, SEC_CICATRIZ = 3;
/** E6 (los de `SEC_PATA`/`SEC_MANO_BRONCE` de core/enfermeria/tratar.ts): la pata de roble y la mano de bronce. */
export const SEC_PATA = 4, SEC_MANO_BRONCE = 5;
const T_SECUELA = 14, STRIDE = 6;

const MADERA = 0x8a5a2b, MADERA_OSC = 0x5e3d1c;
const muleta = (k: Forja) => {
  k.cil(0.026, 0.03, 0.58, MADERA, { y: 0, lados: 5 });
  k.caja(0.05, 0.03, 0.03, MADERA_OSC, { y: 0.34, z: 0.02 }); // el agarre
  k.caja(0.05, 0.035, 0.16, MADERA_OSC, { y: 0.6 }); // la horquilla bajo el sobaco
};
const parche = (k: Forja) => {
  k.caja(0.065, 0.058, 0.025, 0x1a1614, { x: -0.056, y: 0.04, z: 0.146, ao: false, vari: 0 });
  k.cil(0.158, 0.158, 0.014, 0x2a2420, { y: 0.05, rz: 0.35, ao: false, lados: 10, soloAlto: true }); // la cinta
};
const manoVendada = (k: Forja) => {
  k.bola(0.065, 0xf4f0e8, { s: [1, 1.25, 1], det: 0, ao: false });
  k.cil(0.05, 0.05, 0.04, 0xd8cfb8, { y: 0.06, ao: false, lados: 6, soloAlto: true }); // la vuelta de la muñeca
};
// E6 (enfermería por era): la pata de roble bajo la rodilla derecha y la mano de bronce con brillo cálido.
const pata = (k: Forja) => {
  k.cil(0.03, 0.022, 0.2, 0x7a4a22, { y: 0, lados: 6 }); // la pata, más fina abajo
  k.cil(0.055, 0.05, 0.05, MADERA_OSC, { y: 0.2, lados: 6 }); // la copa donde encaja
};
const manoBronce = (k: Forja) => k.bola(0.06, 0xc8893a, { s: [1, 1.2, 0.9], det: 0 });
const cicatriz = (k: Forja) => k.caja(0.022, 0.12, 0.014, 0xf6e2d0, { x: 0.075, y: 0.01, z: 0.133, rz: 0.5, ao: false, vari: 0 });

const J = juego(19, 128, {
  muleta: [muleta, { sombra: true, colorPorInstancia: false }],
  parche: [parche, { colorPorInstancia: false }],
  manoVendada: [manoVendada, { colorPorInstancia: false }],
  cicatriz: [cicatriz, { colorPorInstancia: false }],
  pata: [pata, { sombra: true, colorPorInstancia: false }],
  manoBronce: [manoBronce, { colorPorInstancia: false }],
});
const I = J.I;
export const PARTES_SECUELAS = J.nombres;

/** Otra fuente de secuelas (la enfermería): agrega agente → tipo en `out`. */
export type FuenteSecuelas = (f: FotoModelos, out: Map<number, number>) => void;
const fuentes: FuenteSecuelas[] = [];
export function fuenteSecuelas(f: FuenteSecuelas): void {
  fuentes.push(f);
}

const porAgente = new Map<number, number>();
let marca = -1;
let fotoMarca: unknown = null;
/** Agente → tipo de secuela de este cuadro (se arma una vez por cuadro y foto). */
export function secuelasDe(f: FotoModelos): ReadonlyMap<number, number> {
  if (marca === f.ahora && fotoMarca === f.snap) return porAgente;
  marca = f.ahora;
  fotoMarca = f.snap;
  porAgente.clear();
  const d = (f.snap as { defensa?: Int16Array }).defensa;
  if (d) for (let k = 0; k + STRIDE - 1 < d.length; k += STRIDE) if (d[k] === T_SECUELA) porAgente.set(d[k + 3], d[k + 4]);
  for (const fu of fuentes) fu(f, porAgente);
  return porAgente;
}

/** ¿Cojea? (lo pregunta colono.ts para el paso corto). */
export const esCojo = (s: ReadonlyMap<number, number>, id: number): boolean => s.get(id) === SEC_MULETA;

const m = new Marco();
/** Emite la secuela `tipo` sobre el colono `c` (exportada para la galería y la enfermería). */
export function emitirSecuela(c: ColonoVista, tipo: number, t: number, emitir: Emitir): void {
  if (c.act === 4 || c.act === 5) return; // durmiendo o muerto: acostado, no se ve
  const s = ESCALA * ((c.flags & FLAG_CHILD) !== 0 ? 0.72 : 1);
  m.fijar(c.x + 0.5, -c.z, c.y + 0.5, c.yaw, 0, s);
  if (tipo === SEC_MULETA) {
    // Bajo el brazo derecho; al andar se adelanta con el paso de la pierna mala.
    const anda = c.act === 1;
    const fase = (c.id * 2.399) % (2 * Math.PI);
    const vaiven = anda ? 0.28 * Math.sin(t * 6.3 + fase) : 0.05;
    m.poner(emitir, I.muleta, 0.27, 0, 0.02, -vaiven);
  } else if (tipo === SEC_PARCHE) m.poner(emitir, I.parche, 0, 0.73, 0);
  else if (tipo === SEC_MANO) m.poner(emitir, I.manoVendada, -0.225, 0.3, 0.02);
  else if (tipo === SEC_CICATRIZ) m.poner(emitir, I.cicatriz, 0, 0.73, 0);
  else if (tipo === SEC_PATA) m.poner(emitir, I.pata, 0.08, 0, 0);
  else if (tipo === SEC_MANO_BRONCE) m.poner(emitir, I.manoBronce, -0.225, 0.3, 0.02);
}

export const secuelas: Modelo3D = {
  clave: "secuelas",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    const sec = secuelasDe(f);
    if (!sec.size) return;
    const t = f.ahora / 1000;
    for (const c of f.colonos) {
      if (c.z < f.corte || c.z > f.hasta) continue;
      const k = sec.get(c.id);
      if (k !== undefined) emitirSecuela(c, k, t, emitir);
    }
  },
};

// ─── Enfermería E2 (2026-12-24): las secuelas que dejó la enfermería (`Snapshot.enfermeria.secuelas`) ─────────────────
// La vista de la enfermería llega solo con el resumen: se guarda la última que trajo algo. La de la 9b gana (va antes).
let secEnf: readonly number[] = [];
let secEnfVista: unknown = null;
fuenteSecuelas((f, out) => {
  const v = (f.snap as { enfermeria?: { secuelas?: number[] } }).enfermeria;
  if (v && v !== secEnfVista) {
    secEnfVista = v;
    secEnf = v.secuelas ?? [];
  }
  for (let k = 0; k + 1 < secEnf.length; k += 2) if (!out.has(secEnf[k])) out.set(secEnf[k], secEnf[k + 1]);
});
