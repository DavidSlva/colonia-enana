/**
 * Obras que la colonia hace sola (fase 6a, "Se acomodan solos"; decisión "Construcción: lo hacen ellos, decides tú" en
 * docs/decisiones.md). Cada tipo de obra es un dato: su mano, su necesidad, su trabajo y las reglas de sitio que
 * puntúan dónde va. La primera tajada trae solo los lugares para dormir: el jergón (sobre el suelo) y el nicho (un
 * hueco cavado en la roca desde una galería, con su jergón dentro).
 *
 * Los textos son propios (cimiento 3). Los pesos de las reglas de sitio son enteros (systems/obras.ts los suma).
 */

/** Tipo de obra (se guarda en el bloque "obras": agregar al final, nunca reordenar). */
export const enum ObraTipo {
  Jergon = 1,
  Nicho = 2,
}

/** Mano de una obra: solos (básico), carta (intermedio) o tuya (trascendental). */
export type Mano = "solos" | "carta" | "tuya";

export interface ObraDef {
  tipo: ObraTipo;
  /** Nombre corto ("Jergón") y con artículo para una frase ("un jergón"). */
  nombre: string;
  un: string;
  mano: Mano;
  /** Ticks de trabajo a velocidad 100 % (el nicho suma lo que tarda picar la roca). */
  ticks: number;
  /** Etiquetas del trabajo para la ficha (trabajando, caminando). */
  trabajando: string;
  yendo: string;
  /** Qué es, para la tarjeta de la casilla (≤ 120 caracteres). */
  texto: string;
}

export const OBRAS: Readonly<Record<ObraTipo, ObraDef>> = {
  [ObraTipo.Jergon]: {
    tipo: ObraTipo.Jergon,
    nombre: "Jergón",
    un: "un jergón",
    mano: "solos",
    ticks: 60,
    trabajando: "Tendiendo un jergón",
    yendo: "Va a tender un jergón",
    texto: "Tallos secos y musgo sobre el suelo. Quien duerme en su lugar descansa antes y se levanta de mejor humor.",
  },
  [ObraTipo.Nicho]: {
    tipo: ObraTipo.Nicho,
    nombre: "Rincón para dormir",
    un: "un rincón para dormir",
    mano: "solos",
    ticks: 40,
    trabajando: "Cavando un rincón para dormir",
    yendo: "Va a cavar un rincón",
    texto: "Un hueco picado en la roca, con un jergón adentro. Abrigado y fuera del paso; deja una piedra.",
  },
};

/**
 * Reglas de sitio: cada una suma puntos a una casilla candidata y, si es de las que más pesaron, se dice en la
 * tarjeta ("¿Por qué aquí?"). El orden es estable (se guarda el índice en el bloque).
 */
export const enum Regla {
  Fuego = 0,
  Campamento = 1,
  Abrigo = 2,
  Paso = 3,
  Agua = 4,
  BajoTierra = 5,
}

export const REGLAS: readonly string[] = [
  "Cerca del calor de la hoguera",
  "Cerca de donde para la colonia",
  "Al abrigo de la roca",
  "Fuera del paso",
  "Lejos del agua",
  "Bajo tierra, lejos del viento",
];

/** Por qué se hizo: la necesidad medida (el texto se arma con nombres en systems/obras.ts). */
export const NECESIDAD_DORMIR = "durmió en la piedra pelada";

/** Lo que dice la tarjeta de una zona donde el jugador no quiere obras solas. */
export const ZONA_PROHIBIDA = "Aquí no hacen obras solas: lo marcaste tú.";

/** Tallos (combustible) que lleva un jergón si sobran: el fuego va primero. */
export const TALLOS_JERGON = 2;

/** Nombre de un hueco cavado según su tamaño (1: rincón de 1 × 2, 2: nicho de 2 × 2, 3: nicho de 2 × 3 con hijos). */
export const NICHO_NOMBRE: readonly string[] = ["Rincón para dormir", "Rincón para dormir", "Nicho de pareja", "Nicho de familia"];
export const NICHO_UN: readonly string[] = ["un rincón", "un rincón", "un nicho", "un nicho"];

/** Noches seguidas de una pareja en el corro (jergón común) que piden un nicho propio. */
export const NOCHES_CORRO = 5;
/** Días que un lugar queda vacío cuando muere quien dormía ahí ("Aquí dormía"). */
export const DIAS_VACIO = 10;

/** Por qué no hubo sitio (la causa que más pesó al buscar): Pendientes y la barra la dicen. */
export const enum SinSitio {
  Prohibido = 0,
  Paso = 1,
  Agua = 2,
  Lleno = 3,
}
export const SIN_SITIO: readonly string[] = [
  "No hay dónde hacer rincones: lo cercano está prohibido o marcado.",
  "No hay dónde hacer rincones: lo cercano es paso o está pegado al fuego.",
  "No hay dónde hacer rincones: lo cercano está junto al agua.",
  "No hay dónde hacer rincones: no queda suelo libre ni roca cerca del fuego.",
];

/** Textos de la tarjeta, la barra y la crónica (fichas de la fase 6a en docs/diseno.md). */
export const TEXTOS = {
  sinTallos: "Sin tallos de sobra: el fuego va primero. Lo tienden con musgo del suelo.",
  conMusgo: "Se tendió con musgo del suelo: no sobraban tallos y el fuego va primero.",
  conTallos: "Lleva 2 tallos que sobraban del fuego.",
  hueco: "Lo cavado no se tapa: el hueco queda libre.",
  otroSitio: "Buscarán otro sitio mañana.",
  sinSitio: "No hay dónde hacer lugares para dormir: lo cercano está prohibido, es paso o está junto al agua.",
  primeraObra: (a: string) => `La colonia decidió sola su primera obra: un lugar para dormir para ${a}.`,
  primeraNoche: (a: string) => `${a} durmió en su propio lugar, el primero de la colonia.`,
  cronicaObra: (a: string, b: string) => (a === b ? `La colonia empezó a hacerse sus lugares: el primero lo hizo ${a}.` : `Nadie dio la orden: ${a} vio a ${b} dormir en la piedra y le hizo un lugar.`),
  cronicaNoche: (a: string) => `${a} durmió por primera vez en un lugar suyo, el primero de la colonia.`,
  cronicaNicho: (a: string, b: string) => `${a} y ${b} ya no duermen entre todos: tienen su nicho.`,
  // ¿Por qué? (causa, ≤ 120)
  causaSuelo: (a: string, n: number) => `${a} durmió ${n} ${n === 1 ? "noche" : "noches"} en la piedra pelada.`,
  causaPareja: (a: string, b: string) => `${a} y ${b} duermen entre todos desde que se juntaron.`,
  // La barra (mudanzas, con su motivo)
  pasanNicho: (a: string, b: string) => `${a} y ${b} pasan al nicho nuevo: ya son pareja.`,
  pasaAlDe: (a: string, b: string) => `${a} pasa a dormir con ${b}: ya son pareja.`,
  yaNoNino: (a: string) => `${a} deja el lugar de los suyos: ya no es un niño.`,
  duermeCon: (a: string, b: string) => `${a} ahora duerme con ${b}.`,
  yMas: (n: number) => ` Y ${n === 1 ? "uno más cambia" : `${n} más cambian`} de lugar.`,
  mananaNicho: (a: string) => `Mañana cavan un nicho para ${a}.`,
  // "Aquí dormía"
  aquiDormia: (a: string) => `Aquí dormía ${a}. Queda vacío unos días más.`,
  enrollan: (a: string) => `Enrollaron el jergón de ${a}: su lugar queda vacío unos días.`,
} as const;
