/**
 * Textos base de la enfermería (src/core/enfermeria; docs/diseno.md, "Enfermería y zonas", reglas E1 a E11 y fichas
 * E-V1 a E-V9). Tramo EZ0: solo los textos; los usan E1 a E5. Textos propios. Topes: título 32, texto 230, causa 120,
 * opción 40 letras (LIMITES de content/types.ts). Variables entre llaves: {n} quien sufre, {c} quien cura, {d} qué
 * hirió, {x} lo que falta, {h} horas.
 */
import type { ClaseHerida, GradoAtencion, Mal, Tratamiento, TramoTriage } from "../core/enfermeria/api";

/** Nombre de cada clase de herida en la ficha de salud. */
export const CLASE_NOMBRE: Readonly<Record<ClaseHerida, string>> = {
  corte: "Corte",
  hueso: "Hueso roto",
  golpe: "Golpe",
  quemadura: "Quemadura",
  mordida: "Mordida",
  punta: "Punta clavada",
};

/** Lo que pide cada clase, dicho en la ficha ("Pide: coser"). */
export const CLASE_PIDE: Readonly<Record<ClaseHerida, string>> = {
  corte: "Pide coser",
  hueso: "Pide entablillar",
  golpe: "Pide reposo",
  quemadura: "Pide agua fría y musgo",
  mordida: "Pide lavarla bien: se pudre el doble",
  punta: "Pide sacar la punta",
};

/** Grado de la atención. */
export const GRADO_NOMBRE: Readonly<Record<GradoAtencion, string>> = {
  torpe: "torpe",
  sencilla: "sencilla",
  buena: "buena",
  maestro: "de maestro",
};

/** Lo que se hizo, en pasado ("Ovo le cosió la herida"). */
export const HECHO: Readonly<Record<Tratamiento, string>> = {
  lavar: "lavó",
  apretar: "apretó",
  coser: "cosió",
  entablillar: "entablilló",
  reposo: "dejó en reposo",
  musgo: "puso musgo",
  hervida: "lavó con agua hervida",
  sacar: "sacó la punta",
  amputar: "cortó",
  sangrar: "sangró",
};

/** Las causas de la atención (las dos que más pesaron) y lo que faltó (E5). */
export const CAUSA_ATENCION = {
  mano: "{c} tiene buena mano",
  manoPoca: "{c} sabe poco de curar",
  saber: "{c} sabe hacer lo que pedía",
  soloLava: "{c} solo supo lavar y apretar",
  cama: "la cama estaba limpia",
  agua: "había agua a mano",
  luz: "había buena luz",
  limpio: "el cuarto estaba limpio",
  remedio: "tenía remedio",
  cansado: "{c} estaba agotado",
  suerteMas: "le salió mejor que nunca",
  suerteMenos: "le tembló la mano",
} as const;

export const FALTO = {
  cama: "cama de curar",
  sucia: "una cama limpia",
  agua: "agua cerca",
  luz: "luz",
  limpio: "un lugar limpio",
  remedio: "remedio",
  saber: "alguien que supiera {x}",
} as const;

/** Línea de la tarjeta de la herida (E5): grado, dos causas y lo que faltó. */
export const LINEA_ATENCION = "Atención {g}: {a} y {b}; faltó {x}";
export const LINEA_ATENCION_NADA = "Atención {g}: {a} y {b}";
export const SIN_ATENDER = "Nadie la atendió todavía";
export const SIN_ATENDER_HOY = "Nadie la atendió hoy";

/** El riesgo en palabras (E-V9). Sin Mirar antes de tocar, solo `esta_mal`. */
export const RIESGO = {
  esta_mal: "Está mal",
  sana: "Va sanando",
  vigilar: "Hay que vigilarla",
  fiebre: "La fiebre puede llevárselo",
  noche: "Puede morir esta noche",
  horas: "Le quedan unas {h} horas",
} as const;

/** El tramo del triage, en la ficha ("Lo atiende Ovo después de Durna"). */
export const TRIAGE: Readonly<Record<TramoTriage, string>> & { lugar: string; primero: string; nadie: string; grupo: string } = {
  muerte: "Herida de muerte: primero",
  fiebre: "Con fiebre sin atender hoy",
  grave: "Grave sin atender",
  leve: "Leve: cuando haya tiempo",
  lugar: "Lo atiende {c} después de {n}",
  primero: "Primero a {n}",
  nadie: "No hay quien cure",
  grupo: "{k} heridos tras {d}: {c} atiende primero a {n}",
};

/** Nombre de las enfermedades (E11). */
export const MAL_NOMBRE: Readonly<Record<Mal, string>> = {
  tos: "Tos",
  charca: "Fiebre de charca",
  tripa: "Mal de tripa",
};

/** Por qué llegó cada mal (la causa que se lee después). */
export const MAL_CAUSA: Readonly<Record<Mal, string>> = {
  tos: "La trajo {d}; se pega en los cuartos llenos",
  charca: "Agua quieta cerca de las camas",
  tripa: "Comida podrida o agua sucia",
};

/** La carta de muerte por herida: qué lo hirió, qué se hizo, qué faltó y a quién se atendió antes. */
export const CARTA_MUERTE = {
  titulo: "Murió {n}",
  hirio: "Lo hirió {d}",
  hizo: "{c} le {h}",
  nadie: "Nadie llegó a atenderlo",
  falto: "Faltó {x}",
  antes: "{c} estaba con {n}, que vivió",
} as const;

/** La carta de la herida de muerte (lo que ayudaría, regla 10 de la guerra y la tabla de la muerte). */
export const CARTA_HERIDA_MUERTE = {
  titulo: "{n} está muy mal herido",
  texto: "Le quedan unas {h} horas. Llevarlo a una cama de curar y que lo atienda quien sepa curar puede salvarlo.",
} as const;

/** Momentos de primera vez (fichas E-V1 y E-V3). */
export const MOMENTO = {
  rincon: "{c} cuelga el primer musgo",
  cosida: "{c} cose su primera herida",
  tablilla: "{c} pone su primera tablilla",
} as const;

/** El pedido de la colonia (E3): fantasma con su causa. */
export const PIDE_RINCON = "{c} pidió un rincón para curar: {n} se hirió y no había dónde atenderlo";

/** Nombres de los objetos y del cuarto (E-V1, E-V2, E-V7). */
export const NOMBRE = {
  rincon: "Rincón del curandero",
  cama: "Cama de curar",
  cuarto: "Cuarto de curar",
} as const;
