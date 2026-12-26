/**
 * Textos del menú 🔨 Construir (systems/construir.ts y la pantalla): Demoler, Pulir, Muro, Suelo, Grabar y Columna. Propios: ninguno viene de
 * otro juego. Las causas de lo que no se puede caben en un aviso (≤ 70 letras).
 */

/** Cómo se nombra lo que se demuele (con artículo, para "Bruni desarmó el huerto"). */
export const COSA = {
  huerto: "el huerto",
  hoguera: "la hoguera",
  escalera: "la escalera",
  acequia: "la acequia",
  muro: "el muro",
  columna: "la columna",
  losa: "la losa",
} as const;

export const CONSTRUIR = {
  /** Por qué no se puede (una línea; la pantalla la muestra en un aviso o en la tarjeta). */
  no: {
    nada: "Aquí no hay nada construido ni puesto.",
    roca: "Es roca viva: se abre con ⛏ Excavar.",
    escalera: (a: number, b: number) => `Es el único paso entre el nivel −${a} y el −${b}: haz otra escalera antes.`,
    escaleraSup: (b: number) => `Es el único paso entre la superficie y el nivel −${b}: haz otra escalera antes.`,
    yaMarcada: "Ya está marcada.",
    pulirSaber: "Nadie sabe pulir la piedra: hace falta Piedra pulida.",
    pulirQue: "Se pule una pared de roca o un suelo de piedra.",
    pulirArriba: "En la superficie no hay cuarto que mejorar.",
    pulida: "Ya está pulida.",
    pulirLlegar: "Ninguna pared de esta roca da a un lugar donde pararse.",
    muroSuelo: "El muro va sobre suelo libre, sin nada encima.",
    muroMaterial: (mat: string, n: number) => `No queda ${mat} para muros (cada uno lleva ${n}).`,
    otraMarca: "Ya tiene otra orden: cancélala antes.",
    muroPiedra: "No hay piedra para muros: excava roca primero.",
    muroAlguien: "Hay alguien parado ahí.",
    sueloQue: "La losa va sobre suelo libre, sin nada encima.",
    enlosado: "Ya está enlosado.",
    sueloMaterial: (mat: string) => `No queda ${mat} para losas.`,
    sueloPiedra: "No hay piedra para losas: excava roca primero.",
    grabarPulir: "Se graba sobre piedra pulida: púlela antes (✨ Pulir).",
    grabado: "Ya tiene un grabado.",
    columnaSuelo: "La columna va sobre suelo libre, sin nada encima.",
    columnaSuelta: "La columna va suelta: con suelo libre alrededor.",
  },
  /** Lo que conviene confirmar antes (habitado o valioso). */
  aviso: {
    cama: (quien: string) => `Es donde duerme ${quien}.`,
    cosecha: "El huerto tiene algo sembrado: se pierde lo de esas casillas.",
    unicaHoguera: "Es la única hoguera: sin ella no hay luz, calor ni cocina.",
    acequia: (n: number) => `Se quita la acequia entera (${n} ${n === 1 ? "casilla" : "casillas"}).`,
    grabado: "Tiene un grabado: se pierde con la losa.",
    columna: (n: number) => `Sostiene el techo: sin ella, ${n === 1 ? "una casilla queda" : `${n} casillas quedan`} sin apoyo.`,
  },
  /** Al terminar (el registro). */
  hecho: {
    demolio: (quien: string, cosa: string, piedra: number, tallos = 0) => {
      const vuelve = [piedra > 0 ? `${piedra} 🪨` : "", tallos > 0 ? `${tallos} 🪵` : ""].filter(Boolean).join(" y ");
      return `${quien} desarmó ${cosa}${vuelve ? `: vuelven ${vuelve}` : ""}.`;
    },
    mudo: (quien: string, cosa: string) => `${quien} llevó ${cosa} a otro lugar junto al fuego.`,
    pulio: (quien: string, que: string) => `${quien} pulió ${que}: brilla como agua quieta.`,
    muro: (quien: string, mat: string) => `${quien} levantó un muro de ${mat}.`,
    columna: (quien: string, mat: string) => `${quien} levantó una columna de ${mat}: el techo ya tiene dónde apoyarse.`,
    columnaNo: "No levantaron la columna: ya no quedaba suelta, con suelo libre alrededor.",
    faltoMaterial: (mat: string) => `Faltó ${mat} para un muro: se deja la marca.`,
    suelo: (quien: string, mat: string) => `${quien} enlosó el suelo con ${mat}.`,
    faltoSuelo: (mat: string) => `Faltó ${mat} para una losa: se deja la marca.`,
    grabo: (quien: string, donde: string, tema: string) => `${quien} grabó en ${donde}: ${tema}.`,
    escaleraNo: "No se desarmó la escalera: se quedó como el único paso entre dos niveles.",
  },
  /** Etiqueta en la ficha (trabajando, o caminando hacia el trabajo). */
  label: {
    demoler: (w: boolean) => (w ? "Desarmando" : "Va a desarmar algo"),
    pulir: (w: boolean) => (w ? "Puliendo la piedra" : "Va a pulir"),
    muro: (w: boolean) => (w ? "Levantando un muro" : "Va a levantar un muro"),
    suelo: (w: boolean) => (w ? "Enlosando el suelo" : "Va a enlosar"),
    grabar: (w: boolean) => (w ? "Grabando la piedra" : "Va a grabar"),
  },
  /** El grabado en la tarjeta: quién, cuándo y qué cuenta (de: 0 vetas, 1 relato de la tradición, 2 la crónica). */
  grabado: {
    vetas: "vetas y espirales que siguen la roca",
    tarjeta: (quien: string, anio: number, tema: string, de: number) =>
      `🖋 Grabado por ${quien} el año ${anio}: ${tema}${de === 1 ? ", un relato de la tradición" : de === 2 ? ", de la crónica" : ""}.`,
  },
  /** Nombre del material sin nombre (piedra de cuentas viejas, tratos o lo devuelto). */
  piedraSuelta: "piedra suelta",
} as const;

/** Columnas que sostienen (autonomía, tramo 2): lo que dice la tarjeta (el menú y la ayuda están en main.ts). */
export const COLUMNA = {
  tarjeta: (mat: string) => `🏛 Columna de ${mat}: sostiene el techo a 2 pasos a la redonda. Sin columnas ni paredes cerca, un techo ancho puede caer.`,
  marcada: "🏛 Marcada para levantar una columna.",
} as const;

/**
 * Muros de verdad, parte 5 (2026-12-26; decisión 2 de David en "Muros y casas"): los enanos renuevan solos lo viejo al
 * cambiar de era (systems/renovar.ts). El estilo con dibujo de cada era: hasta los Gremios, uno por era; de la Pólvora
 * en adelante, el más cercano de antes. Los suelos cambian de corte solo en el Asentamiento (losas) y el Hierro
 * (adoquín). Lo leen el núcleo (qué vale renovar) y la vista (con qué se dibuja).
 */
export const ERA_DIBUJO_MAX = 4;
export const dibujoMuro = (era: number): number => Math.max(0, Math.min(ERA_DIBUJO_MAX, era | 0));
export const dibujoLosa = (era: number): number => (era >= 3 ? 3 : era >= 1 ? 1 : 0);

export const RENOVAR = {
  /** "al estilo …" de cada dibujo. */
  estilo: ["de la Piedra Viva", "del Asentamiento", "del Bronce", "del Hierro", "de los Gremios"] as readonly string[],
  cosa: { casa: "una casa", muro: "un tramo de muro", camino: "un tramo de suelo" } as const,
  /** La ficha: lo que hace quien renueva. */
  label: (w: boolean, losa: boolean) => (losa ? (w ? "Renovando las losas" : "Va a renovar las losas") : w ? "Renovando un muro viejo" : "Va a renovar un muro viejo"),
  /** La barra, al terminar un grupo (en pasado, con la causa). */
  hecha: (cosa: string, estilo: string) => `Renovaron ${cosa} al estilo ${estilo}: sobraban piedra y manos.`,
} as const;
