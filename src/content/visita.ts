/**
 * Ciudades vecinas, parte 2 ("Entrar a mirar"): los textos de la visita a la ciudad de un clan (src/core/vecinos/visita.ts,
 * src/client/visita-ui.ts) y de la caravana que va solo a mirar (comercio/caravana.ts). Textos propios.
 */

/** Oficio de quien se ve en la calle, por era (índice de ERAS) y por lo que hace. */
const OFICIOS: readonly (readonly string[])[] = [
  ["junta leña", "talla piedra", "busca raíces", "cuida el fuego"],
  ["siembra", "acarrea agua", "talla piedra", "teje"],
  ["siembra", "funde cobre", "acarrea piedra", "trae agua del pozo"],
  ["forja", "siembra", "hace guardia", "carga leña"],
  ["trabaja en su gremio", "comercia", "siembra", "hace guardia"],
];

export const oficioDe = (era: number, k: number): string => {
  const o = OFICIOS[Math.max(0, Math.min(OFICIOS.length - 1, era))];
  return o[k % o.length];
};

export const VISITA = {
  /** El cartel cuando la caravana llega (o está allá). */
  llegaron: (clan: string) => `Los nuestros llegaron a los ${clan}`,
  entrar: "Entrar a mirar",
  seguir: "Seguir",
  volver: "Volver",
  volverCasa: "Volver a casa",
  quedar: "Que se queden un día más",
  /** La barra de arriba mientras se mira: "Los Peñahonda · Era del Bronce · quedan 2 días". */
  barra: (clan: string, era: string, dias: number) =>
    `Los ${clan} · ${era} · ${dias <= 1 ? "se vuelven mañana" : `quedan ${dias} días`}`,
  barraDemo: (clan: string, era: string) => `Los ${clan} · ${era}`,
  /** Lo que se dice al pausar sola la colonia mientras se mira. */
  enCasa: "En casa pasó algo: el juego se pausó.",
  noHay: "No hay nadie de los nuestros en esa ciudad.",
  // Lo que dice un toque.
  casaViva: (era: string, viven: number) => `Una casa de la ${era}. Viven ${viven === 1 ? "una persona" : `unas ${viven}`}.`,
  casaVacia: "Una casa vacía: la dejaron cuando su tierra no dio para todos.",
  casaCaida: "Una casa caída: hace años que nadie vive en ella.",
  fuego: "El fuego de la plaza, donde se juntan al caer la tarde.",
  pozo: "El pozo de la ciudad.",
  huerto: "Un huerto de la ciudad.",
  muralla: (anio: number) => `La muralla: la levantaron el año ${anio}.`,
  torre: "Una torre de guardia junto a la entrada.",
  rito: "La piedra del rito, en medio de la plaza.",
  taller: "Un taller con su fuego: aquí trabajan lo fino.",
  persona: (nombre: string, oficio: string) => `${nombre}: ${oficio}.`,
  nino: (nombre: string) => `${nombre}: un niño de la ciudad.`,
  anciano: (nombre: string) => `${nombre}: de los mayores de la ciudad.`,
  ruina: "Ruinas: aquí ya no vive nadie.",
  /** La ficha del clan cuando ya la vimos (reemplaza "Según cuentan…"). */
  vista: (anio: number, gente: number, casas: number) =>
    `La vimos el año ${anio}: ${gente < 20 ? "poca gente" : `unas ${Math.round(gente / 10) * 10} personas`} en ${casas === 1 ? "una casa" : `${casas} casas`}.`,
};

/** La caravana que va solo a mirar (no hay nada que llevar), en la carta y al volver. */
export const MIRAR = {
  titulo: (destino: string) => `¿Van a mirar a ${destino}?`,
  texto: (quienes: string, comida: number, dias: number) =>
    `No hay nada que llevar, pero ${quienes} pueden ir a conocer su ciudad. Comen ${comida} en el camino; vuelven en ${dias} días.`,
  causa: (riesgo: string, peor: string) => `Ver con nuestros ojos cómo viven. El camino: ${riesgo}${peor ? ` (${peor})` : ""}.`,
  vuelta: "Fueron a mirar: no trajeron nada, pero ahora sabemos cómo viven.",
  /** Barra al pedir un día más. */
  quedan: (n: number) => `Se quedan ${n === 1 ? "un día más" : `${n} días más`} allá.`,
  noQuedan: "Ya no pueden quedarse más.",
  sinComida: "No hay comida para que se queden otro día.",
};
