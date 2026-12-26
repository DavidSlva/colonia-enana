/**
 * CONTRATO de la fase 6 ("Crónica y textos"), entre tres partes que se escriben en paralelo:
 *  - La crónica (src/core/cronica/): registro de hechos consultable, biografías, capítulos y relato, mitos.
 *  - La lengua (src/core/idioma/): un idioma generado por cultura y gramáticas de nombres (personas, lugares,
 *    obras, espíritus, eras, mitos), con su traducción.
 *  - La pantalla (src/client/cronica-ui.ts y lo que haga falta): leer la historia de la colonia como un relato.
 * Cada parte usa SOLO esto para hablar con las otras. Si hace falta algo más, se agrega aquí como campo opcional o
 * función nueva (nunca renombrar) y se anota en docs/decisiones.md.
 * Condición de la fase: el jugador puede leer la historia de su colonia como un relato.
 * Todo en enteros y determinista. Los ids y los valores de los enum se guardan: agregar al final, nunca reordenar.
 */

/** Tipos de hecho. Lo que pasa en la partida se registra como hecho estructurado; el texto se arma al leer. */
export const enum HechoTipo {
  Fundacion = 0,
  Nacimiento = 1, // a = criatura; b = madre; n = padre (-1 si no se sabe)
  Muerte = 2, // a = difunto; n = causa (índice en CAUSAS de la crónica); b = responsable si hay
  Llegada = 3, // migrante o visitante que se queda: a, s = clan, n = LLEGADA_SIN_FUEGO si no había hoguera. Sin a: visita de paso (s = clan, s2 = quiénes, n = cuántos)
  Partida = 4, // visita que se va: s = clan, s2 = quiénes
  Pareja = 5, // a y b; n = 0 si ya llegaron juntos (fundadores)
  Descubrimiento = 6, // a = quien terminó la línea; b = quien tuvo la chispa si es otra persona; s = id del saber; s2 = la chispa (el porqué, escrita con el nombre de b o, si falta, de a); n = 1 si se recordó algo olvidado
  SaberPerdido = 7, // s = id del saber
  Era = 8, // s = era nueva; n = 1 sube, -1 baja; legado en s2
  Crisis = 9, // s = id de crisis; n = opción elegida
  Carta = 10, // evento del director: s = id de plantilla; n = opción
  Encargo = 11, // s = id del encargo
  Hito = 12,
  Obra = 13, // arrebato creador: a = autor; s = id de la plantilla (el nombre de la obra lo da la lengua al leer)
  Espiritu = 14, // s = nombre del espíritu
  Ataque = 15, // fiera o enemigo: a = herido; s = quién ("Un garrón"); n = 1 grave, 0 leve
  Hambre = 16, // hambruna: n = días (0 = empezó); a, b y s2 ("3,8,12") = muertos de hambre en ella
  Lugar = 17, // primera vez en una caverna, una sala grande, etc.: s = qué ("nivel": n = el nivel)
  Otro = 18, // texto libre (s) para lo que todavía no tiene tipo
}

/** Un hecho de la historia. Compacto: los textos se arman al leer, con la lengua y las gramáticas. */
/**
 * Cimiento 16: en una llegada de quien se queda (con `a`), `n` vale esto si al anotarla no había ninguna hoguera
 * encendida; la frase entonces no dice "siguiendo el humo" ni "junto al fuego". Sin `n` (o en una partida vieja), como
 * siempre.
 */
export const LLEGADA_SIN_FUEGO = 0;

export interface Hecho {
  t: number; // tick
  k: HechoTipo;
  i: 1 | 2 | 3; // importancia: 1 menor, 2 notable, 3 de los que se cuentan por generaciones
  a?: number; // persona principal (PersonId)
  b?: number; // otra persona
  s?: string; // id o nombre (saber, plantilla, era, obra…)
  s2?: string;
  n?: number;
  /** Texto ya escrito por quien lo registró (compatibilidad con la crónica de la fase 3: lo de events/director.ts `chronicle`). */
  x?: string;
  /** Ciudad donde pasó (varias ciudades, docs/diseno.md). Ausente = la principal o la única. Se guarda solo si aparece. */
  c?: number;
  /**
   * (Hilos, 2026-12-25) La causa: el "¿Por qué?" que ya sabía la carta del mismo momento (la crónica la toma sola al
   * mostrarse la carta), o la que escribe quien anota. Texto para leer; no cambia la partida. Bloque "cronica" FORMAT 2.
   */
  w?: string;
}

/** Consulta de hechos. Todo opcional; se combinan con Y. */
export interface ConsultaHechos {
  person?: number;
  kinds?: HechoTipo[];
  fromTick?: number;
  toTick?: number;
  minImportance?: 1 | 2 | 3;
  /** Orden: más nuevos primero (por defecto) o cronológico. */
  order?: "nuevos" | "cronologico";
  limit?: number;
  offset?: number;
  /** Solo los hechos de esa ciudad (ausente: todas; 0 = la principal, que incluye los hechos sin ciudad). */
  city?: number;
  /**
   * (DREV-06) Solo los hechos cuyo `s` empieza así. Los hechos sin tipo propio (`HechoTipo.Otro`) llevan su familia
   * como prefijo de `s`, y este es el filtro para pedirlos por familia (en vez de un tipo nuevo por cada una):
   *  - "rareza:"   sucesos raros (events/rarezas): "rareza:<detonante>:<desenlace>", "rareza:<detonante>:senal" y
   *                "rareza:<detonante>:senal:<respuesta>" o "rareza:<detonante>:<desenlace>:<opción>";
   *  - "agua:"     obras del agua (systems/agua-obras): anega, tapada, pozo, acequia, crecida, pez (la pesca más grande);
   *  - "huerto:"   huertos (systems/huertos): bancal, cosecha, semilla, peste, pasado, guardaron, comieron;
   *  - "peste:"    pestes de los bancales: mosquilla, moho;
   *  - "trato:"    comercio (comercio/): primero, bienvenida;
   *  - "obra:"     obras solas (systems/obras): tallado;
  *  - "uso:"      primera vez que se usa un saber (systems/vista): "uso:<saber>";
   *  - "sociedad:" la Voz, los bandos y la ronda (sociedad/);
   *  - "exterior:" lo que pasa fuera (fase 8, exterior/): rumores ("exterior:guerra", "exterior:peste"…), la hueste
   *                ("exterior:hueste:aviso", ":llega", ":regalo", ":tributo", ":saqueo"), refugio y ayuda;
   *  - "criatura:" fauna fantástica y crianza (fase 8e, criaturas/): "criatura:<especie>:<qué>";
   *  - "bestia:"   las Grandes (fase 8e, criaturas/grandes.ts): escalones, ofrenda, cacería, restos;
   *  - "ocurrencia:" ocurrencias de la autonomía (systems/ocurrencias.ts): "ocurrencia:<id>", ":hecha", ":mal", disputa, pelea;
   *  - "campana:"  la guerra en el mundo y los que marchan (fase 9, tramo 9d, campana/): marcha, choque, vuelta,
   *                mundo (choque entre clanes), rodeo, peaje, ayuda, ayuda_negada.
   *  - "guerra:"   la crónica de la guerra (9g, events/rarezas/guerra): "guerra:batalla" (cada choque con nombre),
   *                "guerra:epiteto:heroe" y "guerra:epiteto:cobarde", "guerra:capitulo" (al terminar una guerra);
   *  - "enfermeria:" (tramo E2, enfermeria/tratar.ts): "enfermeria:secuela:<cojera|mano|cara|ojo>", "enfermeria:muleta";
   *  - "sequia:"   las sequías (sequia/): "sequia:empieza", "sequia:sigue", "sequia:fin" (n = tick en que empezó: el hilo);
   * Una familia nueva se agrega a esta lista. Se combina con `kinds` (por lo común `[HechoTipo.Otro]`).
   */
  prefijo?: string;
  /**
   * (REV6-05) En lugar de una lista, una selección para contar:
   *  - "fin": lo que se contará al terminar la partida: la fundación, lo más pesado del medio (era, primera muerte,
   *    obra, saber perdido…) y lo que la terminó (las últimas muertes, la hambruna), sin dos de la misma plantilla,
   *    en orden cronológico (limit, por defecto 4).
   *  - "resumen": lo que pasó desde `fromTick` para "Mientras no estabas": sin rutina ni textos repetidos, con
   *    preferencia por lo que nombra a alguien, en orden cronológico (limit, por defecto 3).
   * `count` con selección devuelve cuántos daría `facts` sin límite.
   */
  seleccion?: "fin" | "resumen";
}

/** Referencia dentro de un texto: la pantalla la vuelve tocable (abre ficha, lápida, saber o capítulo). */
export interface Ref {
  /** Posición del texto citado dentro del párrafo (en caracteres) y su largo. */
  at: number;
  len: number;
  kind: "persona" | "saber" | "lugar" | "capitulo" | "palabra";
  id: number | string;
  /** Para "palabra": la traducción ("Kud Gunuchi": «la Piedra del Cobre»). */
  gloss?: string;
}

export interface Parrafo {
  text: string;
  refs: Ref[];
  tick?: number;
}

/** Línea de la crónica consultable (lista de hechos ya escritos). */
export interface HechoView {
  tick: number;
  date: string; // "Día 4 de verano del año 3"
  kind: HechoTipo;
  importance: 1 | 2 | 3;
  text: Parrafo;
  /** Lápida si es una muerte con tumba. */
  grave?: number;
  /** (Hilos) La causa guardada con el hecho (o, en una muerte, la que dejó su herida), si se sabe. */
  causa?: string;
  /** (Hilos) Quiénes estaban: las personas del hecho (a, b, el padre de un nacimiento, los muertos de una hambruna). */
  personas?: number[];
  /** (Hilos) El hilo al que pertenece ("bestia:Gojok", "persona:12", "hambre:3", "clan:Doku"…), deducido al leer. */
  hilo?: string;
}

/** Capítulo del relato: un tramo de la historia con título propio (por era, generación o gran suceso). */
export interface CapituloView {
  id: number;
  title: string; // "El invierno de las brasas" (generado)
  fromTick: number;
  toTick: number | null; // null = en curso
  /** Una frase de resumen para el índice. */
  summary: string;
}

export interface RelatoView {
  chapter: CapituloView;
  paragraphs: Parrafo[];
}

/** Peleas, parte 7: los `Hecho.s` cuyo `s2` es un apodo que la biografía muestra (los escribe src/core/guerra/fama.ts). */
export const HECHOS_CON_APODO: readonly string[] = ["guerra:epiteto:heroe", "bestia:caza"];

export interface BiografiaView {
  person: number;
  name: string;
  /** Nombre en la lengua del clan con su traducción, si lo tiene ("Hilda «la que guarda el fuego»"). */
  epithet?: { word: string; gloss: string };
  /**
   * Peleas, parte 7 ("Huellas y fama", 2026-12-26): el apodo que le dio una hazaña ("Escudo de Dor", "el de la Maza",
   * "el Tumbabestias") y el hecho que lo cuenta. Sale del `s2` de su hecho más nuevo con apodo (`HECHOS_CON_APODO`).
   */
  apodo?: { texto: string; por: string };
  /** Párrafos de la vida, en pasado si murió. */
  paragraphs: Parrafo[];
  /** Hechos de la vida, cronológicos. */
  facts: HechoView[];
}

/** Mito: un relato de la tradición oral ya muy deformado, contado como leyenda. */
export interface MitoView {
  id: string;
  title: string;
  paragraphs: Parrafo[];
  /** Qué hecho real lo originó (para "lo que de verdad pasó"), si se sabe. */
  origin?: HechoView;
  /**
   * Parte de la memoria del pueblo (lore/mitos.ts, `memoriaDelPueblo`): los orígenes, lo que recuerdan los vivos y lo que
   * se está olvidando. Sin parte: el mito de origen de un espíritu.
   */
  parte?: "origen" | "vivos" | "olvidando";
}

/** API de la crónica (src/core/cronica/index.ts). */
export interface CronicaApi {
  record(h: Hecho): void;
  facts(q: ConsultaHechos): HechoView[];
  count(q: ConsultaHechos): number;
  chapters(): CapituloView[];
  relato(chapterId: number): RelatoView;
  biography(person: number): BiografiaView;
  myths(): MitoView[];
  /** (Caída, 2026-12-25) El último hilo de una colonia que cayó, en frases; null si queda alguien vivo. */
  caida?(): string[] | null;
  /** Sube cuando cambia algo legible (para que el worker no rearme vistas sin necesidad). */
  version(): number;
  /**
   * (AUD6-12) Sube solo con lo que cambia el relato a la vista: un hecho de importancia 2 o más, un año nuevo, la
   * tradición o la lengua. Para el sondeo del lector: con `version()` cambia también por cada hecho menor.
   */
  notableVersion?(): number;
  /**
   * (Agregado por la crónica.) Lo que escribe events/director.ts `chronicle` (id de plantilla, encargo, hito, saber o
   * era; texto; importancia; personas) como hecho con su texto `x` y su tipo. Sin esto, esas líneas no llegan al registro.
   */
  fromChronicle?(id: string, text: string, imp: number, persons: readonly number[]): void;
}

/** Significados del léxico. La lengua da una palabra para cada uno (y la crónica arma nombres con ellos). */
export const SIGNIFICADOS = [
  "piedra", "fuego", "hondo", "agua", "hongo", "raiz", "sombra", "luz", "martillo", "hogar",
  "madre", "padre", "hijo", "viejo", "joven", "valiente", "sabio", "silencio", "canto", "muerte",
  "vida", "frio", "calor", "invierno", "verano", "bestia", "espiritu", "camino", "puerta", "sangre",
  "hierro", "cobre", "oro", "barro", "ceniza", "brasa", "eco", "grieta", "cumbre", "valle",
  "rio", "lago", "bosque", "hambre", "fiesta", "pacto", "guardian", "olvido", "memoria", "primero",
] as const;
export type Significado = (typeof SIGNIFICADOS)[number];

/** Clases de nombre que arma la lengua con sus gramáticas. */
export type ClaseNombre = "persona" | "apellido" | "lugar" | "obra" | "espiritu" | "capitulo" | "mito" | "clan" | "epiteto" | "bestia"; // "bestia": fase 8e (C3), las Grandes

export interface NombreGenerado {
  /** En la lengua ("Kud Gunuchi"). */
  word: string;
  /** Traducción literal ("hondo fuego, piedra"). */
  gloss: string;
  /** Forma en castellano para el texto corrido, si conviene ("el Hondo Fuego"). */
  spanish?: string;
}

/** API de la lengua (src/core/idioma/index.ts). Una lengua por cultura: la de la colonia (0) y la de cada clan vecino. */
export interface LenguaApi {
  /** Palabra de un significado en la lengua de esa cultura. */
  word(culture: number, meaning: Significado): string;
  /** Nombre nuevo de una clase, determinista para (cultura, semilla). */
  name(culture: number, kind: ClaseNombre, seed: number): NombreGenerado;
  /** Traduce una palabra de la lengua si es del léxico (para las Ref "palabra"). */
  gloss(culture: number, word: string): string | null;
  /** Nombre de la lengua ("el habla de las brasas") y una muestra para la pantalla. */
  describe(culture: number): { name: string; sample: NombreGenerado[] };
}

/** Bloques de guardado (sim.saveHooks). La crónica y la lengua no usan el azar de la partida. */
export const CRONICA_BLOB = "cronica";
export const IDIOMA_BLOB = "idioma";

/**
 * Mensajes nuevos (los agrega la pantalla en protocol.ts):
 *  ToSim: { type: "cronica"; q: ConsultaHechos } | { type: "relato"; chapter: number } | { type: "biografia"; person: number } | { type: "mitos" }
 *  FromSim: { type: "cronica"; facts: HechoView[]; total: number } | { type: "relato"; view: RelatoView; chapters: CapituloView[] }
 *           | { type: "biografia"; view: BiografiaView } | { type: "mitos"; list: MitoView[] }
 * (el mensaje viejo "chronicle" ya no existe).
 */

/**
 * "Magia y dioses" (MD0): familias de hechos `HechoTipo.Otro` por prefijo de `s` (se piden con `prefijo`, como las de
 * `ConsultaHechos.prefijo`). Las escriben MD1 a MD4; los actos de importancia 3 nombran el año.
 *  - "dios:"         despierta, senal, favor, aviso, castigo, milagro, avatar, duerme, olvidado (y lo desquiciado:
 *                    antojo, celos, doble_filo, partido): "dios:<acto>:<esfera>";
 *  - "magia:"        primera vez de cada técnica, marca que sostuvo, visión, mezcla fallida, habló con un muerto y los
 *                    desbordes: "magia:<técnica>:<qué>", "magia:desborde:<desborde>";
 *  - "profanacion:"  lo profanado: "profanacion:<altar|templo|reliquia|sierva|santuario>";
 *  - "maldicion:"    cae, se sabe, se levanta, pasa al hijo: "maldicion:<desvelado|seco|mudado>:<qué>".
 */
export const PREFIJOS_ARCANOS = ["dios:", "magia:", "profanacion:", "maldicion:"] as const;
