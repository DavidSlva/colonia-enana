/**
 * Textos del puesto del día y del rato libre (autonomía, tramo 5: systems/puestos.ts; decisión "Autonomía, tramo 5"
 * en docs/decisiones.md). Cada línea, corta: va en la ficha y en la lista de colonos (384 px).
 */
import type { SkillName } from "../core/people/api";

/** El nombre de cada puesto, por oficio ("Sin trabajo en su puesto: obras"). */
export const PUESTO_NOMBRE: Partial<Record<SkillName, string>> = {
  mineria: "pica",
  agricultura: "comida",
  pesca: "pesca",
  construccion: "obras",
  cocina: "cocina",
  artesania: "oficio",
  combate: "guardia",
  medicina: "curar",
};

/** El lugar de reunión del rato libre. */
export const enum LugarReunion {
  Ninguno = 0,
  Comedor = 1,
  Fuego = 2,
  Centro = 3,
}

export const PUESTOS = {
  /** Con puesto y nada que hacer (en vez de "Sin hacer nada"). */
  sinTrabajo: (puesto: string) => `Sin trabajo en su puesto: ${puesto}`,
  /** Camina al lugar de reunión en su rato libre. */
  vaA: (l: LugarReunion) => `Rato libre: va ${l === LugarReunion.Comedor ? "al comedor" : l === LugarReunion.Fuego ? "al fuego" : "con los suyos"}`,
  /** Llegó y no charla, ni reza, ni talla. */
  descansa: (l: LugarReunion) => `Descansa ${l === LugarReunion.Comedor ? "en el comedor" : l === LugarReunion.Fuego ? "junto al fuego" : "con los suyos"}`,
};
