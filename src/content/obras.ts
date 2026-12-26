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
  /** El rincón de tallado: la primera obra que se propone con carta (mano "carta"). */
  Tallado = 3,
  /** Fase 6a-2: una hoguera en un nivel donde duermen sin fuego (la segunda carta, mano "carta"). */
  Hoguera = 4,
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
  [ObraTipo.Tallado]: {
    tipo: ObraTipo.Tallado,
    nombre: "Rincón de tallado",
    un: "un rincón de tallado",
    mano: "carta",
    ticks: 80,
    trabajando: "Armando un rincón de tallado",
    yendo: "Va a armar un rincón de tallado",
    texto: "Una piedra plana de yunque con las lascas alrededor y un percutor: aquí se talla con todo a mano.",
  },
  [ObraTipo.Hoguera]: {
    tipo: ObraTipo.Hoguera,
    nombre: "Hoguera nueva",
    un: "una hoguera",
    mano: "carta",
    ticks: 0,
    trabajando: "Armando una hoguera",
    yendo: "Va a armar una hoguera",
    texto: "Un círculo de piedras con brasas: calor y luz para quien duerme cerca. Hay que darle tallos cada día.",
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
  /** Fase 6a-2: el jugador la movió ahí (Mover). */
  Jugador = 6,
  /** Ficha 15 (systems/plano.ts): cae en la zona de dormitorios del plano de la colonia. */
  Plano = 7,
}

export const REGLAS: readonly string[] = [
  "Cerca del calor de la hoguera",
  "Cerca de donde para la colonia",
  "Al abrigo de la roca",
  "Fuera del paso",
  "Lejos del agua",
  "Bajo tierra, lejos del viento",
  "Donde lo pusiste tú",
  "Según el plano: donde se duerme",
];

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
/** Lo mismo, según dónde se buscó (REV6A-12): en la superficie se tienden jergones; bajo tierra, también se cavan rincones. */
export function sinSitio(causa: number, bajo: boolean): string {
  const que = bajo ? "rincones ni jergones" : "jergones";
  const por = [
    "lo cercano está prohibido o marcado",
    "lo cercano es paso o está pegado al fuego",
    "lo cercano está junto al agua",
    bajo ? "no queda suelo libre ni roca sin tocar cerca del fuego" : "no queda suelo libre cerca del fuego",
  ][causa] ?? "no queda sitio";
  return `No hay dónde hacer ${que}: ${por}.`;
}

/**
 * El ajuste "¿Cuánto hacen solos?" (cimiento 13e, ficha 6 de la fase 6a; cuatro desde el tramo 7 de la autonomía) con una línea cada uno. Se
 * guarda el índice en el bloque "obras" (agregar al final, nunca reordenar).
 */
export const enum Autonomia {
  Preguntan = 0,
  Basico = 1,
  Mucho = 2,
  /** Autonomía, tramo 7: además, las obras grandes por todo el terreno sin preguntar (systems/obras-grandes.ts). */
  Libertad = 3,
}
export const AUTONOMIA_TITULO = "¿Cuánto hacen solos?";
export const AUTONOMIA: readonly { nombre: string; linea: string }[] = [
  { nombre: "Preguntan todo", linea: "Reparan, entierran y tallan la bajada; las salas te las piden." },
  { nombre: "Lo básico solos", linea: "Se hacen sus camas, bajan y abren sus salas." },
  { nombre: "Hacen mucho", linea: "También lo que nadie rechazó en un año, salas más grandes, caminos, plaza y casas." },
  { nombre: "Máxima libertad", linea: "Además, sin preguntar, muro de piedra, muralla y templo." },
];

/**
 * La primera carta de propuesta (ficha 5): el rincón de tallado. Título ≤ 32, texto ≤ 230, causa ≤ 120. Opciones en este
 * orden: Sí, Mover, No (la que se elige sola si nadie responde es Sí: nadie se opuso).
 */
export const PROPUESTA_TALLADO = {
  titulo: (a: string) => `${a} pide un rincón de tallado`,
  texto: (a: string) =>
    `${a} quiere tallar en un rincón suyo junto a la hoguera, con las lascas a mano. Lo arman en un día y no cuesta comida.`,
  causa: (a: string, n: number) => `${a} ya talló ${n} herramientas en el borde del fuego, sin un lugar suyo.`,
  opciones: ["Sí", "Mover", "No"] as readonly string[],
  si: (a: string) => `${a} tendrá su rincón de tallado junto a la hoguera.`,
  mover: "Toca dónde lo quieres: suelo libre a 2 a 5 casillas de la hoguera.",
  no: (a: string) => `No habrá rincón de tallado: ${a} seguirá tallando en el borde del fuego. No lo pedirá en un año.`,
  solos: (a: string) => `${a} se arma un rincón de tallado junto a la hoguera: nadie lo rechazó en el último año.`,
  hecho: (a: string) => `${a} ya talla en su rincón, junto a la hoguera.`,
  cronica: (a: string) => `${a} armó su rincón de tallado junto a la hoguera, como había pedido.`,
  /** VIS6-10: la segunda vez (y las siguientes) no se cuenta igual que la primera. */
  cronicaOtra: (a: string) => `${a} volvió a armar un rincón de tallado junto a la hoguera.`,
  /** Por qué no se puede mover ahí (la barra lo dice). */
  ahiNo: {
    suelo: "Ahí no: tiene que ser suelo libre.",
    lejos: "Ahí no: tiene que quedar a 2 a 5 casillas de una hoguera encendida.",
    pegado: "Ahí no: pegado al fuego, las chispas queman las lascas.",
    paso: "Ahí no: es paso y estorbaría.",
    jugador: "Ahí no: ahí marcaste otra cosa.",
    agua: "Ahí no: está junto al agua.",
  },
  movido: "Lo movieron donde dijiste. Empiezan en un rato.",
} as const;

/** Lo que dice una obra que espera tu sí (con "Preguntan todo", o la propuesta de la carta). */
export const PIDEN = {
  tarjeta: "Te lo piden: no lo empiezan sin tu sí.",
  si: "Sí, que lo hagan",
  no: "No",
  hecho: "Lo empiezan en un rato.",
  /** REV6C-09: el "cuándo" de la tarjeta de lo que espera tu sí (no promete un día). */
  cuando: "Empiezan cuando digas que sí.",
  pendiente: (n: number) => (n === 1 ? "Un lugar para dormir espera tu sí." : `${n} lugares para dormir esperan tu sí.`),
  barra: (a: string) => `Piden un lugar para dormir para ${a}: lo harán si dices que sí.`,
} as const;

/**
 * Momentos de primera vez de la fase 6a (tira con Ver, brillo de un día y sonido; uno por día con los del saber, en
 * systems/vista.ts). La tira, ≤ 60 letras con el nombre de pila.
 */
export const MOMENTO = {
  obra: { nombre: "Obra sola", tira: (un: string, a: string) => `La colonia decidió sola su primera obra: ${un} para ${a}.` },
  noche: { nombre: "Lugar propio", tira: (a: string, que: string) => `${a} durmió en su propio ${que}, el primero de la colonia.` },
} as const;

/** Textos de la tarjeta, la barra y la crónica (fichas de la fase 6a en docs/diseno.md). */
export const TEXTOS = {
  conMusgo: "Se tendió con musgo del suelo: no sobraban tallos y el fuego va primero.",
  conTallos: "Lleva 2 tallos que sobraban del fuego.",
  conTallosSecos: "Lleva 2 tallos secos.",
  conMusgoSolo: "Se tendió con musgo del suelo.",
  hueco: "Lo cavado no se tapa: el hueco queda libre.",
  otroSitio: "Buscarán otro sitio mañana.",
  sinSitio: "No hay dónde hacer lugares para dormir: lo cercano está prohibido, es paso o está junto al agua.",
  primeraObra: (a: string) => `La colonia decidió sola su primera obra: un lugar para dormir para ${a}.`,
  primeraNoche: (a: string) => `${a} durmió en su propio lugar, el primero de la colonia.`,
  cronicaObra: (a: string, b: string) => (a === b ? `La colonia empezó a hacerse sus lugares: el primero lo hizo ${a}.` : `Nadie dio la orden: ${a} vio a ${b} dormir en la piedra y le hizo un lugar.`),
  cronicaLlegada: (a: string) => `Nadie dio la orden: el primer día, ${a} tendió un jergón para los que llegaban.`,
  cronicaNoche: (a: string) => `${a} durmió por primera vez en un lugar suyo, el primero de la colonia.`,
  cronicaNicho: (a: string, b: string) => `${a} y ${b} ya no duermen entre todos: tienen su nicho.`,
  // ¿Por qué? (causa, ≤ 120)
  causaSuelo: (a: string, n: number, bajo: boolean) => `${a} durmió ${n} ${n === 1 ? "noche" : "noches"} ${bajo ? "en la piedra pelada" : "en el suelo pelado"}.`,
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

// ------------------------------------------------------------------ fase 6a-2: cuartos y obras de la colonia

/**
 * La habitación deducida (cimiento 13d, regla 4 de "Construcción"): lo que es un cuarto sale de lo que tiene adentro,
 * sin marcar nada. No se guarda: se recalcula de lo que hay (guardar y cargar da lo mismo).
 */
export const enum CuartoFn {
  /** Al raso o en una galería abierta, sin fuego cerca: no es un cuarto. */
  Ninguno = 0,
  /** Cuarto cerrado con las camas de un solo hogar. */
  Familia = 1,
  /** Cuarto cerrado con camas de varios hogares (o con el fuego adentro). */
  Comun = 2,
  /** Al raso o en una galería abierta, en la luz de una hoguera encendida: el corro. */
  Corro = 3,
  /** Cuarto cerrado con el rincón de tallado y sin camas. */
  Taller = 4,
  /** Camas en el taller, sin fuego que lo haga sala común. */
  Revuelto = 5,
  /** Fase 6a, tramo 2: cuarto cerrado sin camas con la hoguera adentro (el fogón de la colonia). */
  Cocina = 6,
  /** Fase 6a, tramo 2: cuarto cerrado sin camas ni fuego con estantes o vasijas: donde se guarda la comida. */
  Despensa = 7,
  /** Z1 ("Enfermería y zonas"): el cuarto de curar (hoy solo por el destino del jugador; E1 lo deduce de sus camas). */
  Curar = 8,
  /** Z1: el cuarto aislado (solo por el destino del jugador; el contagio lo corta E4). */
  Aislar = 9,
  /** Salas equipadas, parte 1 (2026-12-25): el comedor que cavó la colonia (cava.ts), sin camas. */
  Comedor = 10,
}

/** Casillas de suelo que puede tener un cuarto (el relleno se corta ahí: más grande es una galería abierta). */
export const CUARTO_MAX = 64;
/** Bocas (pasos de una casilla hacia afuera) que puede tener un cuarto. */
export const CUARTO_BOCAS = 4;

/** Nombres, porqués y efectos de los cuartos (tarjeta de casilla y ficha). Porqué y efecto ≤ 120. */
export const CUARTO = {
  familia: (quien: string) => `Dormitorio de ${quien}`,
  comun: "Dormitorio común",
  comunFuego: "Dormitorio común, junto al fuego",
  corro: "El corro del fuego",
  taller: (a: string) => `Taller de tallado de ${a}`,
  revuelto: "Cuarto revuelto",
  vacio: "Dormitorio vacío",
  aquiDormia: (a: string) => `Aquí dormía ${a}`,
  porFamilia: (n: number, b: number) =>
    `Cuarto cerrado de ${n} ${n === 1 ? "casilla" : "casillas"} con ${b === 0 ? "la boca tapada" : b === 1 ? "una sola boca" : `${b} bocas`}: solo duermen los suyos.`,
  porComun: (h: number) => `Cuarto cerrado donde duermen ${h} hogares: descansan, pero entre todos.`,
  porComunFuego: "Cuarto cerrado con la hoguera adentro: es de todos, y se duerme entre todos.",
  porCorro: "Sin paredes, en la luz de la hoguera: duermen entre todos.",
  porTaller: "Cuarto cerrado con el rincón de tallado y sin camas.",
  porRevuelto: "Camas en el taller, sin fuego: ni se descansa ni se talla a gusto.",
  porNinguno: "Sin paredes y lejos del fuego: no es un cuarto.",
  efFamilia: "Quien duerme aquí: «Durmió en una buena cama» (+3).",
  efComun: "Quien duerme aquí: «Durmió en el dormitorio común» (+1). Una pareja pide su nicho a las 5 noches.",
  efCorro: "Quien duerme aquí: «Durmió en el corro, entre todos» (+1). Una pareja pide su nicho a las 5 noches.",
  efNinguno: "Quien duerme aquí: «Durmió en su jergón» (+2), menos que en un cuarto propio.",
  efTaller: "Aquí talla quien lo pidió; los demás tallan en el borde del fuego.",
  /** Para "Su lugar" de la ficha: "en el dormitorio común", "en el corro del fuego". */
  en: ["en su jergón, al raso", "en su dormitorio", "en el dormitorio común", "en el corro del fuego", "en el taller", "en un cuarto revuelto", "en la cocina", "en la despensa", "en el cuarto de curar", "en el cuarto aislado", "en el comedor"] as readonly string[],
  cocina: "Cocina",
  despensa: "Despensa",
  porCocina: "Cuarto cerrado con la hoguera adentro y sin camas: aquí se cocina.",
  porDespensa: (que: string) => `Cuarto cerrado sin camas ni fuego, con ${que}: aquí se guarda la comida.`,
  efCocina: "Quien cocina aquí lo hace en su lugar, no al paso.",
  efDespensa: "Lo que se guarda aquí está lejos del calor y del paso.",
} as const;

// ------------------------------------------------------------------ fase 6a, tramo 2: calidad de los cuartos

/**
 * La calidad de un cuarto en cuatro tramos anchos (regla 6 de "Construcción"; decisión "Fase 6a, tramo 2" en
 * docs/decisiones.md). Sale de pocas cosas que se ven y cambian despacio: espacio por cabeza, paredes, luz, lo que hay
 * adentro y lo que estorba. Se suma en puntos enteros; el tramo es un rango ancho de la suma.
 */
export const enum Tramo {
  Pelado = 0,
  Sencillo = 1,
  Cuidado = 2,
  Digno = 3,
}

/** Desde cuántos puntos empieza cada tramo (Sencillo, Cuidado, Digno); por debajo del primero, Pelado. */
export const TRAMO_DESDE = [-1, 2, 4] as const;

/** Lo que suma o resta a la calidad (el porqué del tramo). Textos ≤ 40. */
export const CALIDAD = {
  tramo: ["pelado", "sencillo", "cuidado", "digno"] as readonly string[],
  /** Espacio por cabeza (camas; en un cuarto sin camas, el suelo). */
  estrecho: (n: number, c: number) => `estrecho: ${n} ${n === 1 ? "casilla" : "casillas"} para ${c}`,
  holgado: (n: number, c: number) => `holgado: ${n} casillas para ${c}`,
  amplio: (n: number, c: number) => `amplio: ${n} casillas para ${c}`,
  chico: "chico: menos de 4 casillas",
  tierra: "paredes de tierra que se desgranan",
  agua: "rezuma: hay agua en la pared",
  fuegoAdentro: "la luz del fuego adentro",
  fuegoCerca: "le llega la luz del fuego",
  luzFria: "luz fría de los hongos",
  oscuro: "oscuro: no llega luz",
  objetos: (que: string) => `adentro: ${que}`,
  tumba: "una tumba adentro",
  /** Menú 🔨: la mitad o más de las paredes, o del suelo, pulidos. */
  paredesPulidas: "paredes pulidas",
  sueloPulido: "suelo pulido",
  /** Menú 🔨, tramo 2: suelo de losas y grabados (con el tema del primero). */
  sueloLosas: "suelo de losas",
  grabados: (n: number, tema: string) => (n === 1 ? `grabado${tema ? `: ${tema}` : ""}` : `${n} grabados${tema ? `, uno: ${tema}` : ""}`),
  /** Lo que el tramo hace al despertar (tarjeta). */
  efecto: [
    "Al despertar: «Le pesa vivir entre escombros» (−4).",
    "",
    "",
    "Al despertar: «Una sala digna de los ancestros» (+5).",
  ] as readonly string[],
  /** Lo que más falta para subir un tramo (una línea). */
  sube: (que: string) => `Para subir: ${que}.`,
  subeLuz: "luz (una hoguera cerca u hongos de luz fría)",
  subeEspacio: "más espacio por cabeza",
  subeObjetos: "cosas adentro (estantes, vasijas, el círculo)",
  subeSeco: "alejarlo del agua",
  subePulir: "pulir las paredes (🔨 Construir → Pulir)",
  subeGrabar: "grabar una pared pulida (tócala → 🖋 Grabar)",
} as const;

/** Cosas del saber (objetos de vista.ts) por su tipo: cómo se nombran adentro de un cuarto. */
export const OBJETO_EN_CUARTO: Readonly<Record<number, string>> = {
  1: "la tabla de muescas",
  2: "el ahumadero",
  3: "las vasijas",
  4: "el horno",
  5: "los estantes",
  6: "el círculo de piedras",
};

// ------------------------------------------------------------------ fase 6a, tramo 2: talleres deducidos

/**
 * Talleres deducidos (cimiento 13d; contrato para la 6g, "Elaboración: lo que se hace con las manos", regla 5). Un
 * taller es un PUESTO (donde se trabaja un oficio) y su GRADO sale del lugar: al aire o donde se pueda (−2), rincón de
 * su oficio (0), taller con lo suyo (+1: cuarto cerrado de ese oficio, sin camas) y taller completo (+2: además su
 * pieza, luz y el material a mano). No se guarda: se deduce del mapa, las obras y los objetos.
 * Agregar al final (la 6g suma alfar, costura, cestería...).
 */
export const enum TallerTipo {
  Tallado = 0,
  Cocina = 1,
}

export const enum TallerGrado {
  Aire = 0,
  Rincon = 1,
  Taller = 2,
  Completo = 3,
}

/** Puntos de lugar de cada grado (regla 5 de "Elaboración"). */
export const LUGAR_PUNTOS = [-2, 0, 1, 2] as const;

/** Lo que tiene o le falta a un taller para el grado siguiente. */
export const enum TallerCosa {
  /** Un puesto propio (el rincón): sin él se trabaja donde se pueda. */
  Puesto = 0,
  /** Un cuarto cerrado de su oficio (sin camas). */
  Cuarto = 1,
  /** Su pieza: el banco de trabajo (tallado, lo trae la 6g) o el horno (cocina). */
  Pieza = 2,
  Luz = 3,
  /** El material a mano (piedra para tallar, comida cruda para cocinar). */
  Material = 4,
}

export interface TallerDef {
  id: string;
  /** "Taller de tallado", "Cocina". */
  nombre: string;
  /** Nombre del puesto en cada grado (Aire, Rincón, Taller, Completo). */
  grados: readonly [string, string, string, string];
  /** Oficio (id de SKILLS de people/api) que trabaja aquí. */
  oficio: string;
  /** Nombre de las cosas que le pueden faltar (TallerCosa). */
  cosas: readonly [string, string, string, string, string];
}

export const TALLERES: readonly TallerDef[] = [
  {
    id: "tallado",
    nombre: "Taller de tallado",
    grados: ["Tallan en el borde del fuego", "Rincón de tallado", "Taller de tallado", "Taller de tallado completo"],
    oficio: "artesania",
    cosas: ["un rincón propio", "un cuarto cerrado sin camas", "banco de trabajo", "luz", "piedra a mano"],
  },
  {
    id: "cocina",
    nombre: "Cocina",
    grados: ["Cocinan al paso", "Fogón", "Cocina", "Cocina completa"],
    oficio: "cocina",
    cosas: ["un fuego", "un cuarto cerrado sin camas", "horno", "luz", "comida cruda"],
  },
];

/** Textos de la tarjeta del taller (≤ 120). */
export const TALLER = {
  lugar: (p: number) => `Lugar para la calidad de lo que se hace: ${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p)}.`,
  falta: (que: string) => `Le falta: ${que}.`,
  completo: "No le falta nada.",
  de: (a: string) => `de ${a}`,
  borde: "Sin rincón propio: tallan en el borde de la hoguera, donde haya lugar.",
  revuelto: "Hay camas en el cuarto: ni se trabaja ni se duerme a gusto.",
};

/** Mover (cimiento 13c) una obra que hacen solos: qué se toca y por qué no sirve un sitio (la barra lo dice). */
export const MOVER = {
  ayudaJergon: "Toca dónde lo quieres: suelo libre, fuera del paso y lejos del agua.",
  ayudaNicho: "Toca la roca donde lo quieres: junto a una galería, bajo tierra.",
  movido: "Lo movieron donde dijiste. Empiezan en un rato.",
  ahiNo: {
    suelo: "Ahí no: tiene que ser suelo libre.",
    roca: "Ahí no: tiene que ser roca o tierra junto a una galería, bajo tierra.",
    cabe: "Ahí no cabe: el hueco necesita roca alrededor y una sola boca.",
    paso: "Ahí no: es paso y estorbaría.",
    agua: "Ahí no: está junto al agua.",
    jugador: "Ahí no: ahí marcaste otra cosa o dijiste «No aquí».",
    lejos: "Ahí no: no se llega caminando desde donde viven.",
    cavando: "Ya empezaron a cavar: el hueco no se mueve.",
  },
} as const;

/** "Así no" (cimiento 13c): ese tipo de obra deja de hacerse solo y pasa a pedirse. */
export const ASI_NO = {
  boton: "Así no",
  volver: "Que lo hagan solos",
  plural: ["", "jergones", "rincones y nichos"] as readonly string[],
  hecho: (que: string) => `Ya no hacen ${que} solos: te los pedirán y esperarán tu sí.`,
  vuelve: (que: string) => `Vuelven a hacer ${que} solos.`,
  tarjeta: (que: string) => `Pasaste los ${que} a pedido: no los empiezan sin tu sí.`,
  ayuda: (que: string) => `Que no hagan ${que} solos: te los pedirán.`,
  lista: "Pasaste a pedido",
} as const;

/** REV6A-07: los fundadores llegan sin lugar y la colonia les tiende el corro la primera tarde. */
export const LLEGADA = {
  causa: (n: number) => `Llegaron ${n === 1 ? "sin lugar" : `${n} sin lugar`} para dormir: la colonia les tiende jergones antes de la noche.`,
  barra: "Hoy tienden jergones para los que llegaron: lo punteado es su lugar.",
  dias: 2,
} as const;

/** AUD6A-08: tiene lugar, pero no llega a dormir ahí (lo lejos que trabaja). */
export const LEJOS = {
  noches: 3,
  pendiente: (a: string, que: string) => `${a} no llega a su ${que}: trabaja tan lejos que duerme donde lo agarra el sueño.`,
} as const;

/**
 * Deseos (regla 8 de "Construcción"): lo trascendental lo decide el jugador; ellos solo lo piden, en Pendientes y sin
 * carta que pause. Si nadie responde en DESEO_PESA días, pesa en el ánimo de quienes lo piden.
 */
export const DESEO = {
  /** Días seguidos sin sitio para dormir que hacen pedir una sala nueva. */
  diasSala: 2,
  /** Días que un deseo puede esperar antes de pesar en el ánimo (y cada cuánto vuelve a pesar). */
  pesa: 5,
  sala: (quien: string, n: number) =>
    `${n === 1 ? `${quien} pide` : `${quien} y ${n - 1} más piden`} que caves una sala nueva: ya no cabe nadie más cerca del fuego.`,
  salaCausa: "Lo decides tú: marca dónde excavar y ahí se harán sus lugares.",
  cumplido: "Ya hay dónde dormir: se acabó el pedido de una sala nueva.",
} as const;

/** La carta de una hoguera para un nivel sin fuego (lo intermedio con carta). Título ≤ 32, texto ≤ 230, causa ≤ 120. */
export const PROPUESTA_HOGUERA = {
  /** Adultos que duermen en un nivel sin hoguera encendida, y noches seguidas, para pedirla. */
  minimo: 3,
  noches: 3,
  titulo: (a: string) => `${a} pide fuego en su nivel`,
  /** `nivel`: "el nivel −2" o "la superficie". */
  texto: (a: string, nivel: string, n: number) =>
    `${a} y otros ${n - 1} duermen en ${nivel}, lejos de todo fuego. Quieren una hoguera ahí: calor y luz de noche. Cuesta piedra y hay que darle tallos cada día.`,
  causa: (n: number, nivel: string, d: number) => `${n} durmieron ${d} noches seguidas en ${nivel}, sin hoguera encendida ahí.`,
  /** La primera (caos en tres, 2026-12-25): sin ningún fuego encendido en toda la colonia. */
  tituloPrimera: (a: string) => `${a} pide el primer fuego`,
  textoPrimera: (a: string, nivel: string, n: number) =>
    `${a} y otros ${n - 1} pasan las noches en ${nivel} sin ningún fuego. Quieren una hoguera: calor, luz de noche y dónde guardar la comida cerca. Cuesta piedra y hay que darle tallos cada día.`,
  causaPrimera: (n: number, d: number) => `${n} durmieron ${d} noches seguidas sin ningún fuego encendido en la colonia.`,
  /** Máxima libertad: sin carta, la línea de la barra (la arman al día siguiente). */
  solos: (a: string, nivel: string, causa: string) => `${a} pidió fuego para ${nivel}: mañana arman una hoguera. ${causa}`,
  opciones: ["Sí", "Mover", "No"] as readonly string[],
  si: (a: string) => `Arman la hoguera que pidió ${a}.`,
  sinPiedra: (n: number) => `Falta piedra para la hoguera: la arman cuando haya ${n}.`,
  mover: "Toca dónde la quieres: suelo libre, fuera del paso y lejos del agua.",
  no: (a: string) => `No habrá hoguera ahí. ${a} no la pedirá en un año.`,
  ahiNo: {
    suelo: "Ahí no: tiene que ser suelo libre.",
    nivel: "Ahí no: tiene que ser en el nivel donde duermen.",
    paso: "Ahí no: es paso y estorbaría.",
    agua: "Ahí no: está junto al agua.",
    jugador: "Ahí no: ahí marcaste otra cosa.",
  },
  cronica: (a: string, nivel: string) => `${a} pidió fuego para ${nivel} y la colonia armó allí una hoguera.`,
  nivel: (z: number) => (z === 0 ? "la superficie" : `el nivel −${z}`),
} as const;

/** "Aquí dormía" completo: el jergón de quien murió se enrolla también en un nicho compartido, y queda en su vida. */
export const DORMIA = {
  cama: (a: string) => `Aquí dormía ${a}. Su jergón sigue enrollado unos días.`,
  enrollan: (a: string, b: string) => `Enrollaron el jergón de ${a}; ${b} sigue durmiendo a su lado.`,
  bio: (a: string, que: string, b: string | null, cavado: boolean) =>
    b ? `${a} dormía en el ${que} que ${cavado ? "cavó" : "tendió"} ${b}.` : `${a} dormía en su ${que}.`,
} as const;

/** Z1 ("Enfermería y zonas"): los cuartos que existen por el destino que les dio el jugador. Porqué y efecto ≤ 120. */
export const CUARTO_Z1 = {
  curar: "Cuarto de curar",
  aislar: "Cuarto aislado",
  porTuyo: "Lo marcaste tú: manda aunque le falte algo.",
  efCurar: "Aquí se atiende a los heridos (las camas de curar las pone la colonia cuando sepa).",
  efAislar: "Aquí se aparta al enfermo para que no contagie.",
} as const;

/** Salas equipadas, parte 1 (systems/salas.ts): las líneas de la tarjeta de una sala equipada. */
export const SALA_TARJETA = {
  tiene: "Tiene",
  falta: "Le falta para digno",
  da: "Da",
  completo: "Nada: es digno.",
} as const;

// ------------------------------------------------------------------ Muros de verdad, parte 6: vivir en las casas

/**
 * Muros de verdad, parte 6 ("Vivir en las casas", decisión 3 de David: una familia duerme en cada casa). Las camas de
 * la casa son un lugar más de obras.ts (jergones dentro del 3 × 3); la casa da techo (nadie pasa el frío de la
 * intemperie adentro) y, con su piel, abrigo. Textos ≤ 90.
 */
export const CASA = {
  nombre: "Camas de la casa",
  texto: "Jergones dentro de una casa de piedra, con techo y puerta: duerme una familia.",
  cuarto: (quien: string) => `Casa de ${quien}`,
  vacia: "Casa sin familia",
  porque: "Casa de piedra con techo y una sola puerta: solo duerme su familia.",
  efecto: "Quien duerme aquí: «Durmió en una buena cama» (+3); bajo techo no pasa el frío de afuera.",
  causa: (quien: string) => `${quien} no tenían casa y esta estaba vacía: una familia en cada casa.`,
  manana: (quien: string) => `Mañana tienden camas en la casa vacía para ${quien}.`,
  seMudan: (quien: string, uno: boolean) => `${quien} se ${uno ? "muda" : "mudan"} a su casa: techo, puerta y camas propias.`,
  tendiendo: "Tienden las camas de la casa.",
  piel: (quien: string) => `Llevaron una piel de abrigo a la casa de ${quien}: sobraban pieles.`,
  madera: (quien: string) => `Armaron camas de madera en la casa de ${quien}: sobraba leña.`,
  calidadPiel: "con su piel de abrigo",
  calidadMadera: "camas de madera",
  notaPiel: "Tiene su piel de abrigo: bajo este techo no hace falta otra.",
  notaSinPiel: "Sin piel de abrigo todavía: la llevan cuando sobre una.",
} as const;
