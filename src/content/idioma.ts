/**
 * Lenguas generadas (fase 6): datos del generador de src/core/idioma. Texto propio.
 *
 * Aquí solo hay datos:
 *  - El alfabeto interno (un carácter por fonema) y cómo se escribe cada fonema para que lo lea un hispanohablante.
 *  - Los grupos de fonemas de los que cada familia de lenguas toma su inventario.
 *  - Los significados en castellano (glosa, sustantivo con género y plural, adjetivo si lo hay) y qué significados
 *    sirven para cada clase de nombre.
 *  - Las gramáticas de cada clase de nombre (patrones con peso).
 *  - El filtro de palabras que no deben salir (groserías e insultos en castellano).
 * Ninguna palabra viene de las lenguas de Dwarf Fortress ni de otro juego: todo lo arma el generador con estas piezas.
 * Decisión y razones: docs/decisiones.md, "Fase 6: una lengua por cultura".
 */
import type { ClaseNombre, Significado } from "../core/cronica/api";

/**
 * Fonemas. Consonantes: p t k b d g m n ñ l r s z f j(x) ch(c) sh(S) y, y R = "rr" (vibrante fuerte).
 * Vocales: a e i o u; en mayúscula, la vocal marcada (larga o tónica), que se escribe con diacrítico.
 */
export const CONSONANTES = ["p", "t", "k", "b", "d", "g", "m", "n", "ñ", "l", "r", "R", "s", "z", "f", "x", "c", "S", "y"] as const;
export const VOCALES = ["a", "e", "i", "o", "u"] as const;

/** Consonantes que toda familia tiene (las que más se oyen en castellano y en las lenguas inventadas de enanos). */
export const CONSONANTES_BASE = ["t", "k", "d", "m", "n", "r"] as const;
/** De estas, cada familia toma algunas más (con su peso: las raras para el oído salen menos). */
export const CONSONANTES_EXTRA: readonly (readonly [string, number])[] = [
  ["p", 6], ["b", 7], ["g", 8], ["l", 8], ["s", 8], ["z", 5], ["f", 4], ["x", 4], ["c", 3], ["S", 3], ["ñ", 2], ["y", 3], ["R", 3],
];
/** Codas posibles (final de sílaba): las que un hispanohablante dice sin esfuerzo. */
export const CODAS_POSIBLES = ["n", "r", "l", "s", "z", "k", "m", "d", "t", "x"] as const;
/** Grupos de inicio (oclusiva o f + líquida), como en castellano: "br", "tr", "gl"… */
export const GRUPOS_POSIBLES = ["br", "dr", "gr", "kr", "tr", "pr", "fr", "bl", "gl", "kl", "fl", "pl"] as const;

/** Formas de sílaba con su peso base (C consonante, V vocal; CC = grupo de inicio). */
export const SILABAS: readonly (readonly [string, number])[] = [
  ["CV", 10], ["CVC", 8], ["V", 2], ["VC", 3], ["CCV", 3], ["CCVC", 2],
];

/** Diacrítico de la vocal marcada. Solo uno por palabra, para que se lea bien en una pantalla chica. */
export const DIACRITICOS = {
  agudo: { a: "á", e: "é", i: "í", o: "ó", u: "ú" },
  circunflejo: { a: "â", e: "ê", i: "î", o: "ô", u: "û" },
  dieresis: { a: "ä", e: "ë", i: "ï", o: "ö", u: "ü" },
} as const;
export type Diacritico = keyof typeof DIACRITICOS;
/** Peso de cada diacrítico al nacer una familia (la diéresis es rara: se lee peor). */
/** Generador 1 (partidas de antes de la fase 6 cerrada): no cambiar. */
export const DIACRITICO_PESO_V1: readonly (readonly [Diacritico, number])[] = [["agudo", 5], ["circunflejo", 4], ["dieresis", 1]];
/**
 * Generador 2 (REV6-09): el circunflejo no cambia cómo se dice en castellano y cuesta escribirlo; queda raro y solo en
 * otras culturas (la colonia nunca lo usa).
 */
export const DIACRITICO_PESO: readonly (readonly [Diacritico, number])[] = [["agudo", 10], ["circunflejo", 1], ["dieresis", 1]];

/**
 * Cambios de sonido de las lenguas hijas (como las leyes fonéticas que separan lenguas hermanas): cada cultura
 * aplica algunos a las raíces de su familia, así que los parientes se parecen pero no son iguales.
 */
export const CAMBIOS = [
  "sonorizar", // p t k entre vocales → b d g
  "apocope", // se cae la vocal final tras n r l s z
  "a>o",
  "o>u",
  "e>i",
  "i>e",
  "palatal", // k ante e/i → ch; s ante i → sh
  "s>z",
  "z>s",
  "l>r",
  "paragoge", // oclusiva final → + e
  "grupos", // br, tr… pierden la líquida
  "f>j",
  "alargar", // la vocal de las raíces de una sílaba se marca
] as const;
export type Cambio = (typeof CAMBIOS)[number];

/** Significados en castellano: glosa corta, sustantivo con género y plural, y adjetivo (m, f) si funciona como tal. */
export interface SignificadoEs {
  glosa: string;
  n: string;
  g: "m" | "f";
  pl: string;
  adj?: readonly [string, string];
}

export const SIGNIFICADO_ES: Readonly<Record<Significado, SignificadoEs>> = {
  piedra: { glosa: "piedra", n: "piedra", g: "f", pl: "piedras" },
  fuego: { glosa: "fuego", n: "fuego", g: "m", pl: "fuegos" },
  hondo: { glosa: "hondo", n: "hondura", g: "f", pl: "honduras", adj: ["hondo", "honda"] },
  agua: { glosa: "agua", n: "agua", g: "f", pl: "aguas" },
  hongo: { glosa: "hongo", n: "hongo", g: "m", pl: "hongos" },
  raiz: { glosa: "raíz", n: "raíz", g: "f", pl: "raíces" },
  sombra: { glosa: "sombra", n: "sombra", g: "f", pl: "sombras" },
  luz: { glosa: "luz", n: "luz", g: "f", pl: "luces" },
  martillo: { glosa: "martillo", n: "martillo", g: "m", pl: "martillos" },
  hogar: { glosa: "hogar", n: "hogar", g: "m", pl: "hogares" },
  madre: { glosa: "madre", n: "madre", g: "f", pl: "madres" },
  padre: { glosa: "padre", n: "padre", g: "m", pl: "padres" },
  hijo: { glosa: "hijo", n: "hijo", g: "m", pl: "hijos" },
  viejo: { glosa: "viejo", n: "anciano", g: "m", pl: "ancianos", adj: ["viejo", "vieja"] },
  joven: { glosa: "joven", n: "joven", g: "m", pl: "jóvenes", adj: ["joven", "joven"] },
  valiente: { glosa: "valiente", n: "valor", g: "m", pl: "valientes", adj: ["valiente", "valiente"] },
  sabio: { glosa: "sabio", n: "sabio", g: "m", pl: "sabios", adj: ["sabio", "sabia"] },
  silencio: { glosa: "silencio", n: "silencio", g: "m", pl: "silencios", adj: ["callado", "callada"] },
  canto: { glosa: "canto", n: "canto", g: "m", pl: "cantos" },
  muerte: { glosa: "muerte", n: "muerte", g: "f", pl: "muertes" },
  vida: { glosa: "vida", n: "vida", g: "f", pl: "vidas" },
  frio: { glosa: "frío", n: "frío", g: "m", pl: "fríos", adj: ["frío", "fría"] },
  calor: { glosa: "calor", n: "calor", g: "m", pl: "calores" },
  invierno: { glosa: "invierno", n: "invierno", g: "m", pl: "inviernos" },
  verano: { glosa: "verano", n: "verano", g: "m", pl: "veranos" },
  bestia: { glosa: "bestia", n: "bestia", g: "f", pl: "bestias" },
  espiritu: { glosa: "espíritu", n: "espíritu", g: "m", pl: "espíritus" },
  camino: { glosa: "camino", n: "camino", g: "m", pl: "caminos" },
  puerta: { glosa: "puerta", n: "puerta", g: "f", pl: "puertas" },
  sangre: { glosa: "sangre", n: "sangre", g: "f", pl: "sangres" },
  hierro: { glosa: "hierro", n: "hierro", g: "m", pl: "hierros" },
  cobre: { glosa: "cobre", n: "cobre", g: "m", pl: "cobres" },
  oro: { glosa: "oro", n: "oro", g: "m", pl: "oros" },
  barro: { glosa: "barro", n: "barro", g: "m", pl: "barros" },
  ceniza: { glosa: "ceniza", n: "ceniza", g: "f", pl: "cenizas" },
  brasa: { glosa: "brasa", n: "brasa", g: "f", pl: "brasas" },
  eco: { glosa: "eco", n: "eco", g: "m", pl: "ecos" },
  grieta: { glosa: "grieta", n: "grieta", g: "f", pl: "grietas" },
  cumbre: { glosa: "cumbre", n: "cumbre", g: "f", pl: "cumbres" },
  valle: { glosa: "valle", n: "valle", g: "m", pl: "valles" },
  rio: { glosa: "río", n: "río", g: "m", pl: "ríos" },
  lago: { glosa: "lago", n: "lago", g: "m", pl: "lagos" },
  bosque: { glosa: "bosque", n: "bosque", g: "m", pl: "bosques" },
  hambre: { glosa: "hambre", n: "hambre", g: "f", pl: "hambres" },
  fiesta: { glosa: "fiesta", n: "fiesta", g: "f", pl: "fiestas" },
  pacto: { glosa: "pacto", n: "pacto", g: "m", pl: "pactos" },
  guardian: { glosa: "guardián", n: "guardián", g: "m", pl: "guardianes" },
  olvido: { glosa: "olvido", n: "olvido", g: "m", pl: "olvidos" },
  memoria: { glosa: "memoria", n: "memoria", g: "f", pl: "memorias" },
  primero: { glosa: "primero", n: "principio", g: "m", pl: "principios", adj: ["primero", "primera"] },
};

/** Significados de una sílaba (los más viejos y usados: suelen ser los más cortos en una lengua). */
export const CORTOS: readonly Significado[] = ["piedra", "fuego", "agua", "luz", "oro", "rio", "madre", "padre", "hijo", "sangre", "eco", "frio", "hondo", "vida", "muerte"];

/** Materias: van sin artículo detrás de "de" ("el Martillo de Piedra"); lo demás lo lleva ("el Hijo de la Grieta"). */
export const MATERIAS: readonly Significado[] = ["piedra", "fuego", "agua", "luz", "sombra", "hierro", "cobre", "oro", "barro", "ceniza", "brasa", "sangre", "raiz", "hongo", "eco", "canto", "silencio", "calor", "frio", "olvido", "memoria", "vida", "muerte", "hambre", "invierno", "verano"];
/** Lo que se cuenta (va en plural en "El invierno de las brasas"). */
export const CONTABLES: readonly Significado[] = ["brasa", "piedra", "grieta", "cumbre", "valle", "rio", "lago", "bosque", "hongo", "raiz", "sombra", "eco", "bestia", "espiritu", "camino", "puerta", "martillo", "madre", "padre", "hijo", "guardian", "canto", "fiesta", "pacto", "fuego"];

/** Significados que hacen de modificador (adjetivo) en los nombres. */
export const CUALIDADES: readonly Significado[] = ["hondo", "viejo", "joven", "valiente", "sabio", "frio", "primero", "silencio"];

/** Núcleos geográficos (lugares): lo que se nombra en un mapa. */
export const NUCLEO_LUGAR: readonly Significado[] = ["grieta", "cumbre", "valle", "rio", "lago", "bosque", "piedra", "hogar", "puerta", "camino", "sombra", "raiz", "agua"];
/** Lo que se pone junto a un lugar ("el valle del eco"). */
export const MOD_LUGAR: readonly Significado[] = ["eco", "silencio", "fuego", "hongo", "raiz", "sombra", "luz", "hierro", "cobre", "oro", "barro", "ceniza", "brasa", "bestia", "espiritu", "agua", "piedra", "invierno", "olvido", "memoria", "sangre"];
/** Obras del arrebato creador: lo que se hace o se canta. */
export const NUCLEO_OBRA: readonly Significado[] = ["canto", "martillo", "memoria", "luz", "fuego", "sangre", "pacto", "puerta", "camino", "eco", "brasa", "piedra"];
/** Espíritus: lo que hay en la roca y en lo hondo. */
export const NUCLEO_ESPIRITU: readonly Significado[] = ["fuego", "piedra", "agua", "sombra", "luz", "raiz", "hongo", "eco", "grieta", "brasa", "ceniza", "bestia", "madre", "padre", "guardian", "silencio", "sangre", "hierro", "oro"];
/** Capítulos y mitos: tiempos y sucesos. */
export const NUCLEO_TIEMPO: readonly Significado[] = ["invierno", "verano", "hambre", "fiesta", "pacto", "silencio", "canto", "muerte", "vida", "memoria", "olvido", "sangre", "fuego", "sombra", "camino"];
/** Fase 8e (C3): las Grandes, lo que trae y lo que deja (núcleo) y de qué son (modificador). */
export const NUCLEO_BESTIA: readonly Significado[] = ["hambre", "sombra", "fuego", "piedra", "agua", "grieta", "muerte", "silencio", "eco", "brasa", "ceniza", "raiz", "lago", "rio", "invierno", "olvido", "hondo", "bestia"];
export const MOD_BESTIA: readonly Significado[] = ["piedra", "sombra", "hambre", "frio", "fuego", "agua", "barro", "ceniza", "hierro", "luz", "olvido", "eco", "silencio", "raiz", "invierno", "brasa"];
/** Apellidos y clanes: tierra, metal y oficio. */
export const NUCLEO_LINAJE: readonly Significado[] = ["piedra", "fuego", "hierro", "cobre", "oro", "martillo", "raiz", "grieta", "cumbre", "valle", "brasa", "ceniza", "barro", "hongo", "hogar", "puerta", "rio", "bosque", "sangre", "eco"];

/**
 * Gramáticas por clase. Cada patrón: forma y peso. Formas:
 *  - "Q+N": compuesto de cualidad y núcleo en una palabra (orden de la lengua) → "el Fuego Hondo".
 *  - "M+N": compuesto de dos sustantivos en una palabra → "el Fuego de Piedra".
 *  - "M-de N": dos palabras con genitivo → "la Grieta del Eco".
 *  - "M+N-ag", "Q+N-ag", "N-ag": con el sufijo de "el de" (epítetos) → "del Fuego Hondo".
 *  - "N-de Npl" (capítulos): "El invierno de las brasas".
 *  - "primer N": "El primer invierno".
 * `nucleo` y `mod` son las listas de significados para el núcleo y el modificador.
 */
export interface PatronNombre {
  forma: "Q+N" | "M+N" | "M-de N" | "M+N-ag" | "Q+N-ag" | "N-ag" | "N-de Npl" | "primer N";
  peso: number;
}
export interface GramaticaClase {
  patrones: readonly PatronNombre[];
  nucleo: readonly Significado[];
  mod: readonly Significado[];
  /** Una sola palabra (se usa como apellido o en frases como sujeto): sin espacios. */
  unaPalabra: boolean;
  /** Largo máximo de cada palabra en la lengua (legible en 384 px). */
  maxLetras: number;
  /** Castellano: "propio" (mayúsculas en cada palabra llena: "la Grieta del Eco") o "titulo" (solo la primera). */
  castellano: "propio" | "titulo";
  /** Con artículo en castellano ("el Valle Hondo") o sin él ("Piedra Honda"). */
  articulo: boolean;
}

const TODOS_SIG = Object.keys(SIGNIFICADO_ES) as Significado[];

export const GRAMATICAS: Readonly<Record<ClaseNombre, GramaticaClase>> = {
  persona: { patrones: [{ forma: "M+N", peso: 3 }, { forma: "Q+N", peso: 2 }], nucleo: TODOS_SIG, mod: TODOS_SIG, unaPalabra: true, maxLetras: 9, castellano: "propio", articulo: false },
  apellido: { patrones: [{ forma: "Q+N", peso: 3 }, { forma: "M+N", peso: 3 }], nucleo: NUCLEO_LINAJE, mod: NUCLEO_LINAJE, unaPalabra: true, maxLetras: 10, castellano: "propio", articulo: false },
  clan: { patrones: [{ forma: "Q+N", peso: 3 }, { forma: "M+N", peso: 3 }], nucleo: NUCLEO_LINAJE, mod: NUCLEO_LINAJE, unaPalabra: true, maxLetras: 10, castellano: "propio", articulo: false },
  lugar: { patrones: [{ forma: "Q+N", peso: 3 }, { forma: "M+N", peso: 3 }, { forma: "M-de N", peso: 3 }], nucleo: NUCLEO_LUGAR, mod: MOD_LUGAR, unaPalabra: false, maxLetras: 10, castellano: "propio", articulo: true },
  obra: { patrones: [{ forma: "M-de N", peso: 4 }, { forma: "Q+N", peso: 2 }, { forma: "M+N", peso: 2 }], nucleo: NUCLEO_OBRA, mod: TODOS_SIG, unaPalabra: false, maxLetras: 10, castellano: "propio", articulo: true },
  espiritu: { patrones: [{ forma: "Q+N", peso: 2 }, { forma: "M+N", peso: 3 }], nucleo: NUCLEO_ESPIRITU, mod: NUCLEO_ESPIRITU, unaPalabra: true, maxLetras: 10, castellano: "propio", articulo: true },
  capitulo: { patrones: [{ forma: "N-de Npl", peso: 4 }, { forma: "M-de N", peso: 2 }, { forma: "primer N", peso: 1 }], nucleo: NUCLEO_TIEMPO, mod: MOD_LUGAR, unaPalabra: false, maxLetras: 10, castellano: "titulo", articulo: true },
  mito: { patrones: [{ forma: "M-de N", peso: 3 }, { forma: "Q+N", peso: 2 }, { forma: "primer N", peso: 1 }], nucleo: NUCLEO_ESPIRITU, mod: NUCLEO_TIEMPO, unaPalabra: false, maxLetras: 10, castellano: "titulo", articulo: true },
  epiteto: { patrones: [{ forma: "N-ag", peso: 3 }, { forma: "Q+N-ag", peso: 2 }, { forma: "M+N-ag", peso: 2 }], nucleo: TODOS_SIG, mod: TODOS_SIG, unaPalabra: true, maxLetras: 11, castellano: "propio", articulo: false },
  // Fase 8e (C3): el nombre de una Grande en la lengua del pueblo que la sufrió ("la del Hambre de Piedra"). Gramática
  // nueva: cada clase tiene su propio flujo de azar, así que no cambia lo que sale de las demás (no sube GEN_VERSION).
  bestia: { patrones: [{ forma: "M+N-ag", peso: 3 }, { forma: "N-ag", peso: 2 }, { forma: "Q+N-ag", peso: 2 }], nucleo: NUCLEO_BESTIA, mod: MOD_BESTIA, unaPalabra: true, maxLetras: 10, castellano: "propio", articulo: false },
};

/** Glosa de los afijos (para la traducción literal). */
export const GLOSA_GENITIVO = "de";
export const GLOSA_AGENTE = "el de";

/** Nombre de una lengua en castellano: "el habla de las brasas". Se elige uno de estos sustantivos. */
export const NOMBRE_LENGUA = ["el habla", "la lengua", "el decir", "la voz"] as const;
export const NOMBRE_LENGUA_DE: readonly Significado[] = ["brasa", "piedra", "raiz", "grieta", "eco", "cumbre", "valle", "rio", "hongo", "ceniza", "martillo", "bosque", "hierro", "lago", "sombra"];

/**
 * Filtro de palabras: groserías, insultos y términos que no deben salir como nombre en castellano. Se comparan con la
 * palabra en minúsculas, sin diacríticos y con k→c, z→s, v→b (así "Kûlo" o "Pûtza" caen igual).
 *  - SUBCADENAS: prohibidas en cualquier parte de la palabra.
 *  - PALABRAS: prohibidas como palabra entera (son cortas y salen dentro de palabras inocentes).
 */
export const PROHIBIDAS_SUBCADENAS = [
  "puta", "puto", "mierd", "culo", "culi", "cojon", "polla", "berga", "caca", "pedo", "joder", "follar", "folla", "nasi",
  "marica", "idiota", "imbecil", "mamon", "chupa", "pija", "pito", "teta", "concha", "orto", "ojete", "sorra", "perra",
  "cabron", "mongol", "huebon", "gilip", "pendej", "caraj", "bolud", "cagar", "cago", "caga", "pajer", "chocho", "cipot",
  "nalga", "mear", "meon", "pene", "bagina", "boludo", "tonto", "estupid", "subnormal", "retrasad", "sudaca", "negrat",
  "maric", "putit", "coño", "cono", "lesbi", "trolo", "faso", "porro", "droga", "cocain", "sida", "cancer", "nazi",
] as const;
export const PROHIBIDAS_PALABRAS = [
  "ano", "pis", "pus", "put", "culo", "paja", "moco", "mocos", "feo", "fea", "gay", "negro", "negra", "indio", "india",
  "judio", "moro", "gitano", "chino", "cholo", "indio", "loco", "loca", "bobo", "boba", "gordo", "gorda", "mama", "papa",
  "teta", "caca", "pedo", "orto", "mear", "cola", "nabo", "huevo", "huevos", "bolas", "cagon", "puta", "puto", "sorra",
] as const;

/**
 * Generador 2 (REV6-09): nombres que ya significan algo (marcas, lugares, pueblos y personajes conocidos, palabras
 * comunes del inglés y del castellano, y nombres que recuerdan a otros juegos). Como palabra entera.
 */
export const NOMBRES_EXISTENTES = [
  "nike", "adidas", "puma", "sony", "nokia", "apple", "google", "amazon", "intel", "tesla", "lego", "ikea", "fanta", "coca",
  "pepsi", "zara", "bimbo", "nestle", "toyota", "honda", "mazda", "fiat", "seat", "audi", "kia", "visa", "rolex", "omega",
  "pamir", "andes", "alpes", "atlas", "tibet", "nepal", "kenia", "peru", "chile", "china", "india", "roma", "paris", "oslo",
  "lima", "quito", "texas", "omot", "inca", "maya", "azteca", "tolteca", "zulu", "masai", "sioux", "hutu", "tutsi", "sami",
  "ainu", "mapuche", "inuit", "apache", "navajo", "tamil", "kurdo", "tartaro", "mean", "love", "hate", "dead", "kill",
  "dick", "cock", "porn", "sex", "kiss", "damn", "hell", "god", "jesus", "allah", "buda", "odin", "thor", "zeus", "mordor",
  "sauron", "gandalf", "moria", "erebor", "durin", "khazad", "karak", "dum", "orco", "elfo", "troll", "goblin", "hobbit",
  "mesa", "casa", "pato", "gato", "perro", "toro", "rata", "mono", "mona", "pera", "pipi", "popo", "cama", "sopa", "taco",
  "tuna", "nada", "todo", "nene", "nena", "bebe", "malo", "mala", "duro", "dura", "caro", "cara", "pelo", "luna", "sol",
  "mar", "rey", "dios", "diablo", "demonio", "papa", "nono", "tata", "coco", "lulu", "kaka", "dodo", "momo", "mimi",
] as const;
/** Generador 2: subcadenas que ya significan algo en inglés y no deben salir dentro de un nombre ("Crapo"). */
export const NOMBRES_SUBCADENAS = ["crap", "shit", "fuck", "cunt", "piss", "bitch", "slut", "whor", "nigg", "fag"] as const;

