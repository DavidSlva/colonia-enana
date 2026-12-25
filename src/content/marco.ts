/**
 * Fase 6c-3, el motor del mapa hondo y ancho (docs/diseno.md, "Mapas grandes: bloques que duermen", reglas 1, 2 y 8; y
 * "Tamaño por era y lo que cuesta"): números y textos. El código está en src/core/marco/.
 */

/** Niveles del marco: el mapa nunca pasa de estos (la Era del Vapor y las de después, `TOPES_POR_ERA`). */
export const MARCO_NIVELES = 64;
/** Niveles que se abren de una vez cuando una escalera llega al último nivel abierto (regla 8). */
export const FONDO_PASO = 8;
/** Bloques de 16 × 16 × 1 que el generador arma por tick mientras se abre el fondo (regla 2: nunca más de 2). */
export const BLOQUES_POR_TICK = 2;

export const MARCO_TXT = {
  /** La roca de abajo empieza a abrirse (la escalera llegó al fondo y la era lo permite). */
  seAbre: "La escalera llegó al fondo: la roca de abajo cede y se abre.",
  /** Ya se abrió: `n` niveles más, hasta el nivel `hasta` (1 = superficie). */
  abierto: (n: number, hasta: number, capa: string) => `Bajo la última escalera se abrieron ${n} niveles más: el mapa ya llega al nivel ${hasta} (${capa}).`,
  /** El fondo no se abre porque la era no da para más (la causa que se lee en la tarjeta de la escalera). */
  topeEra: (niveles: number) => `Más abajo no se baja todavía: en esta era la colonia llega hasta el nivel ${niveles}.`,
};
