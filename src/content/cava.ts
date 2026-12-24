/**
 * Textos de la colonia que cava sola (systems/cava.ts; ficha 16 de "Construcción: lo hacen ellos, decides tú" en
 * docs/diseno.md; decisión "La colonia baja y abre sus salas", 2026-12-24). Respetan los límites de siempre: la barra
 * en una línea, la causa ≤ 120.
 */

/** Tipos de sala (se guardan por número: agregar al final). */
export const enum SalaTipo {
  Escalera = 1,
  Dormir = 2,
  Despensa = 3,
  Taller = 4,
  Curar = 5,
}

/** Nombre de la sala (la tarjeta) y "el dormitorio" (la barra: "Vamos a abrir el dormitorio aquí"). */
export const SALA_NOMBRE: Readonly<Record<number, string>> = {
  1: "Bajada al nivel de abajo",
  2: "Dormitorio bajo la roca",
  3: "Despensa bajo la roca",
  4: "Taller bajo la roca",
  5: "Cuarto de curar",
};
export const SALA_EL: Readonly<Record<number, string>> = {
  1: "la bajada",
  2: "el dormitorio",
  3: "la despensa",
  4: "el taller",
  5: "el cuarto de curar",
};
/** Para "Así no": qué deja de hacerse solo. */
export const SALA_PLURAL: Readonly<Record<number, string>> = {
  1: "bajadas",
  2: "dormitorios",
  3: "despensas",
  4: "talleres",
  5: "cuartos de curar",
};
/** El tipo de sala como lo lee el plano (`planoHook(tipo, i)`). */
export const SALA_PLANO: Readonly<Record<number, string>> = {
  1: "",
  2: "dormir",
  3: "despensa",
  4: "taller",
  5: "curar",
};

/** Por qué ahí (las dos que más pesaron, en la tarjeta). Se guardan por número: agregar al final. */
export const enum SalaRegla {
  Ninguna = 0,
  CercaBajada = 1,
  Plano = 2,
  Seco = 3,
  LejosTaller = 4,
  CercaNucleo = 5,
  Paso = 6,
  RocaSana = 7,
}
export const SALA_REGLA: readonly string[] = [
  "",
  "A pocos pasos de la bajada",
  "Según el plano de la colonia",
  "Lejos del agua: seco",
  "Lejos del ruido de los talleres",
  "Cerca del fuego del centro",
  "Sobre el eje de paso del plano",
  "Roca sana alrededor, sin agua encima",
];

/** La causa después de dos puntos, con minúscula. */
const min = (c: string) => (c ? c[0].toLowerCase() + c.slice(1) : c);

export const CAVA = {
  /** La barra al poner el fantasma: "Vamos a abrir el dormitorio aquí: 7 de 7 duermen a la intemperie." */
  vamos: (t: number, causa: string) => (t === 1 ? `Vamos a bajar aquí: ${min(causa)}` : `Vamos a abrir ${SALA_EL[t] ?? "una sala"} aquí: ${min(causa)}`),
  /** La primera bajada con su dormitorio, en una sola línea. */
  vamosPrimera: (causa: string) => `Vamos a bajar y abrir el dormitorio aquí: ${min(causa)}`,
  /** Con "Preguntan todo" o "Así no": la sala espera tu sí. */
  piden: (t: number, causa: string) => `Quieren abrir ${SALA_EL[t] ?? "una sala"} aquí (toca lo punteado para decir sí): ${min(causa)}`,
  hecha: (t: number) => (t === 1 ? "Ya hay bajada al nivel de abajo." : `Abrieron ${SALA_EL[t] ?? "la sala"} bajo la roca.`),
  muda: (quien: string) => `${quien} se muda al dormitorio bajo la roca: allí no llueve ni entran las fieras.`,
  mudan: (n: number) => `${n} se mudan al dormitorio bajo la roca: allí no llueve ni entran las fieras.`,
  pausa: "Paran de cavar sus salas: primero la comida y el agua.",
  esperan: "Tus excavaciones (y la del agua) van primero: sus salas esperan.",
  quitada: (t: number) => `Quitaron ${SALA_EL[t] ?? "la sala"}: no cavarán ahí en un año.`,
  dejan: (t: number, por: string) => `Dejan de cavar ${SALA_EL[t] ?? "la sala"}: ${por}.`,
  porJugador: "lo marcaste tú",
  porAgua: "apareció agua cerca",
  porBorrado: "borraste su marca",
  si: "Sí: la empiezan en un rato.",
  asiNo: (t: number) => `Ya no abren ${SALA_PLURAL[t] ?? "salas"} solos: te los pedirán y esperarán tu sí.`,
  solos: (t: number) => `Vuelven a abrir ${SALA_PLURAL[t] ?? "salas"} solos.`,
  /** Causas (≤ 120). */
  causa: {
    arriba: (n: number, de: number) => `${n === de ? `Los ${n}` : `${n} de ${de}`} duermen a la intemperie, sin roca encima.`,
    lleno: (n: number) => `${n === 1 ? "Uno duerme" : `${n} duermen`} arriba: el dormitorio de abajo ya está lleno.`,
    despensa: (n: number) => `La comida (${n}) se guarda al raso: bajo la roca está fresca y a salvo.`,
    taller: (n: number) => (n > 0 ? `Tallaron ${n} herramientas al borde del fuego, sin un lugar para el oficio.` : "Ya son muchos y no hay un lugar para el oficio."),
    curar: "Hay heridos y nadie tiene un cuarto seco donde curarlos.",
    hondo: "El nivel de abajo ya no da más salas secas: bajan uno más.",
  },
  /** La tarjeta. */
  tarjeta: {
    para: "Para todos",
    cuandoFantasma: "Empiezan en un día: lo punteado es lo que van a cavar.",
    cuandoPide: "Espera tu sí.",
    cuandoCavando: (hechas: number, de: number) => `Cavando: ${hechas} de ${de} casillas.`,
    cuandoEspera: "Esperan: tus excavaciones o la comida van primero.",
    hecha: "Ya está abierta.",
    texto: "La colonia la cava sola siguiendo el plano. ✕ Quitar la deshace (lo cavado queda como hueco), ⊘ No aquí veda el lugar y Así no hace que te la pidan.",
  },
  /** Crónica: la primera bajada y la primera sala. */
  cronicaBajada: "La colonia talló sola su primera bajada hacia la roca.",
  cronicaSala: (t: number) => `La colonia abrió sola ${SALA_EL[t] ?? "su primera sala"} bajo la roca: empezó a vivir abajo.`,
};
