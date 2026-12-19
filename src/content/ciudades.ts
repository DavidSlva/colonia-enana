/**
 * Fase 7b, tramo 1 (src/core/ciudades): textos de la expedición, la aldea hija, la ciudad dormida y el despertar.
 * Propios del juego. Las cifras las pone el núcleo; aquí solo las frases.
 */

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** "A", "A y B", "A, B y 5 más". */
export function listaNombres(ns: readonly string[], max = 2): string {
  if (ns.length === 0) return "";
  if (ns.length === 1) return ns[0];
  if (ns.length <= max + 1) return `${ns.slice(0, -1).join(", ")} y ${ns[ns.length - 1]}`;
  return `${ns.slice(0, max).join(", ")} y ${ns.length - max} más`;
}

export const CIUDADES_TXT = {
  /** Por qué todavía no se puede fundar (la primera que falla). */
  noEra: "En la Piedra Viva el clan es uno solo: una aldea hija pide el Asentamiento.",
  noTope: (tope: number) => `El pueblo ya tiene ${plural(tope, "ciudad", "ciudades")}, lo más que se puede sostener en esta era.`,
  noPrincipal: "Las expediciones salen de la ciudad principal.",
  noMundo: "Sin mapa del mundo no hay adónde ir.",
  enCamino: "Ya hay una expedición en camino.",
  propuesta: "Ya hay una expedición esperando tu respuesta.",
  pocosAdultos: (hay: number, pide: number) => `Faltan adultos: hay ${hay} y una aldea pide que queden al menos ${pide} aquí.`,
  pocaComida: (hay: number, pide: number) => `Falta comida: hay ${hay} y para que salgan y aquí no falte hacen falta ${pide}.`,
  sinGente: "No hay adultos sanos y jóvenes que puedan irse sin dejar a nadie solo.",
  lugarMalo: "Ahí no se puede vivir (agua, otro clan o ciudad propia muy cerca).",
  lejos: (d: number, max: number) => `Queda a ${d} días de marcha; más de ${max} y la gente no llega entera.`,
  puede: (adultos: number, comida: number) => `Hay ${adultos} adultos y ${comida} de comida: alcanza para que una parte se vaya.`,

  cartaTitulo: (lugar: string) => `¿Una aldea en ${lugar}?`,
  cartaTexto: (quienes: string, ninos: number, lugar: string, dias: number, comida: number, piedra: number, quedan: number) =>
    `${quienes}${ninos > 0 ? ` (y ${plural(ninos, "niño", "niños")})` : ""} quieren fundar en ${lugar}, a ${plural(dias, "día", "días")} de marcha. ` +
    `Llevan ${comida} 🍄 y ${piedra} 🪨. Aquí quedan ${quedan}.`,
  cartaSi: "Sí, que vayan",
  cartaNo: "No",
  cartaPorque: (adultos: number, comida: number, gente: string) => `Hay ${adultos} adultos y ${comida} de comida. Van ${gente}: parejas juntas, con sus hijos, y alguien que sabe sembrar.`,
  noSale: (causa: string) => `La expedición no sale: ${causa}`,
  sale: (n: number, lugar: string, dias: number) => `${plural(n, "enano parte", "enanos parten")} hacia ${lugar}; llegan en ${plural(dias, "día", "días")}.`,
  cronicaSale: (n: number, lugar: string) => `${plural(n, "de los nuestros partió", "de los nuestros partieron")} a fundar en ${lugar}.`,

  llegoTitulo: (nombre: string) => `Nace ${nombre}`,
  llegoTexto: (n: number, nombre: string, glosa: string, lugar: string) =>
    `La expedición llegó a ${lugar}. ${plural(n, "enano fundó", "enanos fundaron")} ${nombre}${glosa ? ` («${glosa}»)` : ""}. ` +
    `Duerme mientras miras otra ciudad; tócala en 🏘 Pueblo para ir a verla.`,
  llegoPorque: (dias: number) => `La marcha duró ${plural(dias, "día", "días")} y nadie se perdió.`,
  cronicaFunda: (n: number, nombre: string) => `${n === 1 ? "Uno" : String(n)} de los nuestros ${n === 1 ? "fundó" : "fundaron"} ${nombre}.`,

  /** El despertar: lo que hizo mientras dormía. */
  suenoTitulo: (nombre: string) => `Llegas a ${nombre}`,
  suenoNada: (dias: number) => `En ${plural(dias, "día", "días")} sin mirarla no pasó nada que contar.`,
  suenoCavo: (n: number) => `cavaron ${plural(n, "casilla", "casillas")}`,
  suenoHuertos: (n: number) => `pusieron ${plural(n, "bancal", "bancales")}`,
  suenoNacio: (n: number) => (n === 1 ? "nació uno" : `nacieron ${n}`),
  suenoMurio: (n: number) => (n === 1 ? "murió uno, de viejo" : `murieron ${n}, de viejos`),
  suenoHambre: (n: number) => (n === 1 ? "uno murió de hambre" : `${n} murieron de hambre`),
  suenoTexto: (dias: number, partes: string) => `En ${plural(dias, "día", "días")} sin mirarla ${partes}.`,
  suenoPorque: "Lo que hizo dormida sale de lo que de verdad le pasó en su último año despierta, estación por estación.",
  cronicaSueno: (nombre: string, partes: string) => `Mientras nadie miraba, en ${nombre} ${partes}.`,

  /** Filas del Pueblo. */
  aqui: "Aquí estás",
  dormida: (dias: number) => (dias <= 0 ? "Duerme desde hoy" : `Duerme hace ${plural(dias, "día", "días")}`),
  enCaminoFila: (dias: number) => `En camino: llegan en ${plural(dias, "día", "días")}`,
  irAMirar: "Ir a mirar",
  muyPronto: "Se durmió hoy: se puede ir mañana.",
  fundar: "Fundar una aldea",
} as const;

/** Lista "a, b y c" de partes de una frase. */
export function partesFrase(ps: readonly string[]): string {
  if (ps.length <= 1) return ps[0] ?? "";
  return `${ps.slice(0, -1).join(", ")} y ${ps[ps.length - 1]}`;
}
