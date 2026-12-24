/**
 * Textos del plano de la colonia (systems/plano.ts; ficha 15 de Construcción en docs/diseno.md). Respetan los límites
 * de las cartas (título 32, texto 230, causa 120).
 */

/** Tipos de zona del plano (se guardan: no cambiar los números). */
export const enum Zona {
  Nucleo = 1,
  Dormir = 2,
  Despensa = 3,
  Taller = 4,
  Huerto = 5,
  Agua = 6,
  Tumbas = 7,
  /** Enfermería, tramo E1 (2026-12-24): el cuarto de curar, pegado al núcleo, seco y sin humo, lejos de las tumbas. */
  Curar = 8,
}

export const ZONA_NOMBRE: Readonly<Record<number, string>> = {
  1: "Núcleo",
  2: "Dormitorios",
  3: "Despensa y leña",
  4: "Talleres",
  5: "Huertos",
  6: "Agua",
  7: "Tumbas",
  8: "Curar",
};

/** "zona de dormitorios", para la causa de las obras ("Según el plano: zona de dormitorios"). */
export const ZONA_DE: Readonly<Record<number, string>> = {
  1: "el núcleo, junto al fuego",
  2: "zona de dormitorios",
  3: "zona de despensa y leña",
  4: "zona de talleres",
  5: "zona de huertos",
  6: "zona del agua",
  7: "zona de tumbas",
  8: "zona de curar",
};

/** Qué va en cada zona (la tarjeta). */
export const ZONA_QUE: Readonly<Record<number, string>> = {
  1: "La hoguera y el comedor: lo de todos va al centro.",
  2: "Jergones y nichos para dormir, a un paso del fuego.",
  3: "Lo que se guarda: comida fresca contra la roca y la leña a mano.",
  4: "Los puestos de oficio, con espacio y piedra cerca.",
  5: "Bancales donde el agua llega.",
  6: "Pozo, nasa y acequias.",
  7: "Donde descansan los muertos, lejos de camas y comida.",
  8: "El rincón del curandero y las camas de curar: seco, sin humo, con agua cerca y lejos de las tumbas.",
};

/** Causas de un sitio del plano (se guardan por número: agregar al final). */
export const enum Causa {
  Ninguna = 0,
  CercaNucleo = 1,
  Luz = 2,
  Seco = 3,
  Roca = 4,
  Hecho = 5,
  LejosRuido = 6,
  Fresco = 7,
  Piedra = 8,
  Espacio = 9,
  HayAgua = 10,
  Apartado = 11,
  OtroNivel = 12,
  HuertoHecho = 13,
  AguaCerca = 14,
  Centro = 15,
  SinHumo = 16,
  Campamento = 17,
}

export const CAUSA: readonly string[] = [
  "",
  "Cerca del núcleo",
  "En la luz de la hoguera",
  "Lejos del agua: seco",
  "Al abrigo de la roca",
  "Ya hay lo suyo hecho aquí",
  "Lejos del ruido de los talleres",
  "Fresco: bajo tierra y sin fuego adentro",
  "Junto a la piedra",
  "Con espacio abierto",
  "Aquí hay agua",
  "Apartado de camas, comida y agua",
  "En otro nivel",
  "Ya hay huertos",
  "El agua llega",
  "Donde arde el primer fuego",
  "Sin humo",
  "Donde para la colonia (todavía sin hoguera)",
];

export const PLANO = {
  boton: "🗺 Plano",
  causaObra: (zona: number) => `Según el plano: ${ZONA_DE[zona] ?? "zona"}`,
  /** La barra, cuando el plano crece. */
  crece: (zona: number, n: number) => (n > 1 ? `El plano crece: ${n} parcelas nuevas (${ZONA_NOMBRE[zona] ?? "zona"} y más).` : `El plano crece: una parcela nueva de ${(ZONA_NOMBRE[zona] ?? "zona").toLowerCase()}.`),
  nivel: (z: number) => `El plano baja al nivel −${z}: allí sigue creciendo la colonia.`,
  agua: (zona: number) => `El agua llegó a la ${(ZONA_NOMBRE[zona] ?? "zona").toLowerCase()} del plano: la pasan a un lugar seco.`,
  primero: "La colonia ya tiene plano: 🗺 en el menú 🔨 muestra dónde irá cada cosa.",
  vetada: "⊘ Aquí no: el plano pone esa zona en otra parte.",
  permitida: "El plano puede volver a usar esta parcela.",
  rehecho: "↺ El plano se rehízo con lo de hoy.",
  proxima: "Lo próximo: aquí crecerá la colonia.",
  vetoTarjeta: "⊘ Aquí no va ninguna zona del plano: lo dijiste tú.",
  nucleo: {
    titulo: "¿Mudar el centro del plano?",
    texto: (nivel: string) => `El fuego del centro del plano ya no está. Hay otro encendido en ${nivel}: el plano puede crecer desde ahí. Lo hecho se queda donde está.`,
    causa: "Se apagó o se quitó la hoguera del núcleo del plano.",
    opciones: ["Sí, el centro pasa ahí", "No, sigue donde estaba"],
    cronica: (nivel: string) => `El centro de la colonia pasó al fuego de ${nivel}.`,
  },
};

export const nivelNombre = (z: number) => (z === 0 ? "la superficie" : `el nivel −${z}`);
