/**
 * Textos del menú 🔨 Construir (systems/construir.ts y la pantalla): Demoler, Pulir y Muro. Propios: ninguno viene de
 * otro juego. Las causas de lo que no se puede caben en un aviso (≤ 70 letras).
 */

/** Cómo se nombra lo que se demuele (con artículo, para "Bruni desarmó el huerto"). */
export const COSA = {
  huerto: "el huerto",
  hoguera: "la hoguera",
  escalera: "la escalera",
  acequia: "la acequia",
  muro: "el muro",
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
  },
  /** Lo que conviene confirmar antes (habitado o valioso). */
  aviso: {
    cama: (quien: string) => `Es donde duerme ${quien}.`,
    cosecha: "El huerto tiene algo sembrado: se pierde lo de esas casillas.",
    unicaHoguera: "Es la única hoguera: sin ella no hay luz, calor ni cocina.",
    acequia: (n: number) => `Se quita la acequia entera (${n} ${n === 1 ? "casilla" : "casillas"}).`,
  },
  /** Al terminar (el registro). */
  hecho: {
    demolio: (quien: string, cosa: string, piedra: number) => `${quien} desarmó ${cosa}${piedra > 0 ? `: vuelven ${piedra} 🪨` : ""}.`,
    mudo: (quien: string, cosa: string) => `${quien} llevó ${cosa} a otro lugar junto al fuego.`,
    pulio: (quien: string, que: string) => `${quien} pulió ${que}: brilla como agua quieta.`,
    muro: (quien: string, mat: string) => `${quien} levantó un muro de ${mat}.`,
    faltoMaterial: (mat: string) => `Faltó ${mat} para un muro: se deja la marca.`,
    escaleraNo: "No se desarmó la escalera: se quedó como el único paso entre dos niveles.",
  },
  /** Etiqueta en la ficha (trabajando, o caminando hacia el trabajo). */
  label: {
    demoler: (w: boolean) => (w ? "Desarmando" : "Va a desarmar algo"),
    pulir: (w: boolean) => (w ? "Puliendo la piedra" : "Va a pulir"),
    muro: (w: boolean) => (w ? "Levantando un muro" : "Va a levantar un muro"),
  },
  /** Nombre del material sin nombre (piedra de cuentas viejas, tratos o lo devuelto). */
  piedraSuelta: "piedra suelta",
} as const;
