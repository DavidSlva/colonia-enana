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

/** Lado del marco en casillas: el mapa nunca pasa de esto a lo ancho (la Pólvora y las de después, `TOPES_POR_ERA`). */
export const MARCO_ANCHO = 384;
/** Casillas de ancho de la franja que se toma de una vez ("tomar tierra", regla 7): múltiplo del bloque de 16. */
export const FRANJA = 64;

export const MARCO_TXT = {
  /** La roca de abajo empieza a abrirse (la escalera llegó al fondo y la era lo permite). */
  seAbre: "La escalera llegó al fondo: la roca de abajo cede y se abre.",
  /** Ya se abrió: `n` niveles más, hasta el nivel `hasta` (1 = superficie). */
  abierto: (n: number, hasta: number, capa: string) => `Bajo la última escalera se abrieron ${n} niveles más: el mapa ya llega al nivel ${hasta} (${capa}).`,
  /** El fondo no se abre porque la era no da para más (la causa que se lee en la tarjeta de la escalera). */
  topeEra: (niveles: number) => `Más abajo no se baja todavía: en esta era la colonia llega hasta el nivel ${niveles}.`,

  // Tomar tierra (6c-3, tajada 3).
  /** La orden se dio: la franja se mide. */
  tierraSeMide: (lado: string, n: number) => `Se mide la tierra ${lado === "este" ? "al este" : "al sur"}: una franja de ${n} pasos. Al alba siguiente a tenerla medida, será de la colonia.`,
  /** La franja ya es de la colonia (al alba). */
  tierraTomada: (lado: string, w: number, h: number) => `La colonia tomó la tierra ${lado === "este" ? "del este" : "del sur"}: el valle ya mide ${w} × ${h} pasos.`,
  /** Por qué no se puede (la causa que se lee al pedirla). */
  tierraTope: (ancho: number) => `En esta era la colonia no se extiende más allá de ${ancho} pasos por lado.`,
  tierraYa: "Ya se está midiendo una franja.",
  tierraFondo: "Primero tiene que terminar de abrirse el fondo.",
  tierraNoMide: "Todavía no se puede medir la tierra nueva.",
  /** Mapas sin marco (los de prueba, de menos de 10 niveles). */
  tierraSin: "Este valle no se puede extender.",
  /** El panel 🏘 Pueblo. */
  tierraTitulo: "Tierra",
  tierraMide: (w: number, h: number) => `El valle mide ${w} × ${h} pasos.`,
  tierraBoton: (lado: string) => (lado === "este" ? "Tomar tierra al este" : "Tomar tierra al sur"),
  tierraMidiendo: (pct: number) => `Se mide la franja: ${pct} %. Será de la colonia al alba siguiente a terminar.`,
};
