/**
 * Eras (fase 5): cómo se mide cada era, cuánto hay que sostener para salir de ella y las crisis de la transición.
 * Datos puros, texto propio. El motor está en src/core/eras/ (decisión "Fase 5: eras, medidores, transición y
 * retroceso" en docs/decisiones.md).
 *
 *  - ERAS_DEF: una entrada por era de ERAS (src/core/saber/api.ts), en el mismo orden. Cada medidor de la era
 *    se normaliza 0..100 con sus propias metas: la misma colonia vale menos en una era más alta (rendimientos
 *    decrecientes de Tainter: sostener la complejidad cuesta más).
 *  - EVENTOS_ERAS: las cartas de crisis de la transición, en el formato del motor de eventos (types.ts). Son
 *    `soloEncadenado`: el director nunca las sortea; las dispara el módulo de eras, una por etapa.
 *  - MODIFICADORES: lo que pesan las decisiones de las crisis sobre los medidores (por bandera, unos días).
 *
 * Los ids de crisis y banderas se guardan en partidas: no se renombran.
 */
import type { EventoPlantilla } from "./types";
import type { EraId, Medidor } from "../core/saber/api";
import type { EraFutura, FormaDef, PasoDeEra, PruebaDef } from "../core/edades/api";

/** Metas de normalización de una era: lo que vale "lleno" en cada parte de cada medidor. */
export interface MetasEra {
  /** Energía: días de comida guardada por enano, enanos por hoguera encendida, combustible por enano, años con excedente. */
  diasComida: number;
  enanosPorHoguera: number;
  combustiblePorEnano: number;
  aniosExcedente: number;
  /** Población: enanos, nacidos en la colonia vivos. */
  poblacion: number;
  nacidos: number;
  /** Conocimiento: peso (%) de los descubrimientos clave de cada era (suman 100). */
  claves: Partial<Record<EraId, number>>;
  /** Sin módulo del saber: maestros de oficio (nivel >= 10) que valen "lleno". */
  maestros: number;
  /** Instituciones: % de adultos especialistas, relatos vivos, saberes de instituciones o pensamiento. */
  especialistasPct: number;
  relatos: number;
  saberInstitucional: number;
  /** Estabilidad: días sin hambre que valen "lleno". */
  diasSinHambre: number;
}

/**
 * Una era. Desde el 24 de diciembre de 2026 (decisión "Propuesta: el paso de era con sentido", alternativa A) lleva
 * también CÓMO SE ENTRA en ella (`PasoDeEra` de src/core/edades/api.ts): `pruebas` (los hechos), `formas` (lo que se
 * elige al pasar), la `pregunta` y lo que `abre` y `pierde`. La primera era no tiene paso (listas vacías).
 */
export interface EraDef extends PasoDeEra {
  id: EraId;
  name: string;
  /** Frase corta de la era (panel). */
  text: string;
  /**
   * Umbral: ya no es la puerta (lo son las pruebas de la era siguiente). Queda como "buena salud": la Edad Dorada pide
   * cada medidor `DORADA_MARGEN` sobre él al terminar el paso, y el panel lo usa de referencia.
   */
  umbral: Record<Medidor, number>;
  /** Piso: por debajo, retroceso (desde la segunda era). El de la era siguiente es la salud que pide su paso. */
  piso: Record<Medidor, number>;
  metas: MetasEra;
  /** ¿Se puede pasar de esta era a la siguiente en esta versión? (desde el Bronce todavía no: el Hierro no está en ERAS). */
  salida: boolean;
}

const M5 = (v: number): Record<Medidor, number> => ({ energia: v, poblacion: v, conocimiento: v, instituciones: v, estabilidad: v });

export const ERAS_DEF: readonly EraDef[] = [
  {
    id: "piedra_viva",
    name: "Era de la Piedra Viva",
    text: "Clanes que cazan, recolectan y guardan el fuego.",
    umbral: M5(60),
    // Sin era anterior: no hay retroceso (el piso se muestra en 0).
    piso: M5(0),
    metas: {
      diasComida: 30,
      enanosPorHoguera: 8,
      combustiblePorEnano: 2,
      aniosExcedente: 3,
      // REV5-02: crecer de 7 a 10 enanos, o un hijo nacido en la colonia (antes 16 y 2: con fundadores viejos no
      // nace nadie y la era dependía de la suerte de los nacimientos).
      poblacion: 10,
      nacidos: 1,
      // Para salir de la Piedra Viva hay que conservar lo de siempre y descubrir parte de lo nuevo.
      // (con 30/70 y umbral 60 hacen falta 5 de las 10 claves del Asentamiento).
      claves: { piedra_viva: 30, asentamiento: 70 },
      maestros: 3,
      especialistasPct: 40,
      relatos: 15,
      saberInstitucional: 2,
      diasSinHambre: 20,
    },
    salida: true,
    // La primera era: nadie entra en ella.
    pruebas: [],
    formas: [],
    pregunta: { titulo: "", texto: "" },
    abre: [],
    pierde: [],
  },
  {
    id: "asentamiento",
    name: "Era del Asentamiento",
    text: "Huertos con dueño, almacenes, oficios y ritos.",
    umbral: M5(75),
    piso: M5(30),
    metas: {
      diasComida: 50,
      enanosPorHoguera: 6,
      combustiblePorEnano: 4,
      aniosExcedente: 5,
      poblacion: 40,
      nacidos: 10,
      claves: { piedra_viva: 40, asentamiento: 60 },
      maestros: 6,
      especialistasPct: 50,
      relatos: 25,
      saberInstitucional: 5,
      diasSinHambre: 30,
    },
    // Bronce jugable (2026-12-25): 10a mide la fundición y 10c lo escrito (`ganchosEdades(sim).pruebas`); el paso se juega.
    salida: true,
    ...PASO_ASENTAMIENTO(),
  },
  {
    id: "bronce_runas",
    name: "Era del Bronce y las Runas",
    text: "Fundición, escritura y ciudades-fortaleza.",
    umbral: M5(80),
    piso: M5(30),
    metas: {
      diasComida: 60,
      enanosPorHoguera: 5,
      combustiblePorEnano: 6,
      aniosExcedente: 6,
      poblacion: 120,
      nacidos: 30,
      claves: { piedra_viva: 30, asentamiento: 40, bronce_runas: 30 },
      maestros: 15,
      especialistasPct: 55,
      relatos: 20,
      saberInstitucional: 10,
      diasSinHambre: 40,
    },
    // La era del Hierro todavía no está en ERAS (10g): el Bronce es la última era de esta versión.
    salida: false,
    ...PASO_BRONCE(),
  },
];

/**
 * Cabos de la fase 8 (2026-12-23): cómo se cuentan los años con excedente (el director los suma al cerrar cada año,
 * `events/director.ts`), para que el panel de la era no deje adivinarlo.
 */
export const NOTA_EXCEDENTE = (raciones: number, hoy: number, dias: number): string =>
  `Se cuentan al cerrar cada año: cuenta si termina con ${raciones} raciones guardadas por enano (hoy ${hoy}; el año cierra en ${dias === 1 ? "1 día" : `${dias} días`}). Un año que cierra con menos vuelve la cuenta a 0.`;
/** Raciones guardadas por enano al cerrar el año para que cuente como año con excedente (lo que mira el director). */
export const RACIONES_EXCEDENTE = 10;

export const MEDIDOR_LABEL: Record<Medidor, string> = {
  energia: "Energía",
  poblacion: "Población",
  conocimiento: "Conocimiento",
  instituciones: "Instituciones",
  estabilidad: "Estabilidad",
};

export { RITMO_ERAS } from "./eras-ritmo";

/** Bandera que pone el módulo de eras mientras una carta de crisis está por salir: el director no saca malas ni amenazas. */
export const BANDERA_CRISIS_CERCA = "era_crisis_cerca";
/** Bandera permanente mientras dura una transición (el contenido puede usarla como condición). */
export const BANDERA_TRANSICION = "era_transicion";

/** Lo que una bandera puesta por una decisión suma o resta a un medidor mientras dura. */
export interface Modificador {
  bandera: string;
  medidor: Medidor;
  valor: number;
  etiqueta: string;
}

export const MODIFICADORES: readonly Modificador[] = [
  // Hambre de los que ya no cazan
  { bandera: "era_racionan", medidor: "estabilidad", valor: 8, etiqueta: "se reparte parejo" },
  { bandera: "era_vuelven_cazar", medidor: "energia", valor: 10, etiqueta: "los jóvenes volvieron a cazar" },
  { bandera: "era_vuelven_cazar", medidor: "instituciones", valor: -15, etiqueta: "los oficios se vaciaron" },
  { bandera: "era_cada_cual", medidor: "estabilidad", valor: -15, etiqueta: "cada familia por su lado" },
  // Disputas por los huertos
  { bandera: "era_huerto_comun", medidor: "estabilidad", valor: 6, etiqueta: "el huerto es de todos" },
  { bandera: "era_huerto_comun", medidor: "instituciones", valor: -6, etiqueta: "nadie cuida lo de nadie" },
  { bandera: "era_parcelas", medidor: "instituciones", valor: 12, etiqueta: "parcelas con dueño" },
  { bandera: "era_parcelas", medidor: "estabilidad", valor: -10, etiqueta: "rencillas por las lindes" },
  { bandera: "era_consejo", medidor: "instituciones", valor: 10, etiqueta: "un consejo de viejos decide" },
  // Fiebre de galería
  { bandera: "era_aislados", medidor: "estabilidad", valor: -4, etiqueta: "enfermos apartados" },
  { bandera: "era_dormideros", medidor: "poblacion", valor: 6, etiqueta: "dormideros separados" },
  { bandera: "era_fiebre", medidor: "poblacion", valor: -10, etiqueta: "la fiebre ronda" },
  { bandera: "era_fiebre", medidor: "estabilidad", valor: -10, etiqueta: "miedo a contagiarse" },
  // Los viejos y la tradición
  { bandera: "era_tradicion", medidor: "estabilidad", valor: 8, etiqueta: "se escuchó a los viejos" },
  { bandera: "era_tradicion", medidor: "instituciones", valor: -6, etiqueta: "lo nuevo espera" },
  { bandera: "era_ruptura", medidor: "estabilidad", valor: -12, etiqueta: "los viejos, ofendidos" },
  { bandera: "era_ruptura", medidor: "instituciones", valor: 8, etiqueta: "costumbres nuevas" },
  { bandera: "era_viejos_ensenan", medidor: "conocimiento", valor: 8, etiqueta: "los viejos enseñan" },
  // El fuego no alcanza
  { bandera: "era_talan", medidor: "energia", valor: 8, etiqueta: "jornadas de leña" },
  { bandera: "era_talan", medidor: "estabilidad", valor: -4, etiqueta: "jornadas de leña" },
  { bandera: "era_una_hoguera", medidor: "energia", valor: 4, etiqueta: "todos en una hoguera" },
  { bandera: "era_una_hoguera", medidor: "estabilidad", valor: -6, etiqueta: "apiñados junto al fuego" },
  { bandera: "era_frio", medidor: "energia", valor: -10, etiqueta: "se aguanta el frío" },
  // El saber en pocas manos
  { bandera: "era_ensenanza", medidor: "conocimiento", valor: 10, etiqueta: "enseñar es obligación" },
  { bandera: "era_ensenanza", medidor: "estabilidad", valor: -5, etiqueta: "maestros a la fuerza" },
  { bandera: "era_secreto", medidor: "conocimiento", valor: -8, etiqueta: "el saber sigue en pocas manos" },
  { bandera: "era_aprendices", medidor: "conocimiento", valor: 10, etiqueta: "aprendices con ración" },
  { bandera: "era_aprendices", medidor: "energia", valor: -4, etiqueta: "raciones para aprendices" },
  // Legados (los pone el módulo de eras al cambiar de era)
  { bandera: "era_legado_dorado", medidor: "estabilidad", valor: 10, etiqueta: "orgullo de la Edad Dorada" },
  { bandera: "era_legado_oscuro", medidor: "estabilidad", valor: -10, etiqueta: "heridas de la Edad Oscura" },
  // Formas de la era (paso de era con sentido, 2026-12-24): banderas permanentes que pone el módulo de eras al entrar
  // en la era con esa forma y quita si la era se pierde. Lo mismo que dice la carta de la forma.
  { bandera: "era_forma_surcos", medidor: "estabilidad", valor: -5, etiqueta: "rencillas por las lindes" },
  { bandera: "era_forma_mayores", medidor: "instituciones", valor: 6, etiqueta: "el consejo de los mayores manda" },
  // Crisis del paso al Bronce (Bronce jugable, 2026-12-25): las de lo que rompe cada forma de PASO_BRONCE.
  // El humo que huele a ajo (Metal propio)
  { bandera: "era3_horno_afuera", medidor: "energia", valor: -6, etiqueta: "el horno lejos, al viento" },
  { bandera: "era3_horno_afuera", medidor: "estabilidad", valor: 6, etiqueta: "el humo ya no entra" },
  { bandera: "era3_fundidor_descansa", medidor: "conocimiento", valor: -4, etiqueta: "el fundidor descansa" },
  { bandera: "era3_fundidor_descansa", medidor: "estabilidad", valor: 4, etiqueta: "se cuidó al que funde" },
  { bandera: "era3_humo", medidor: "energia", valor: 6, etiqueta: "el horno no para" },
  { bandera: "era3_humo", medidor: "estabilidad", valor: -10, etiqueta: "humo del horno en las galerías" },
  // Algo huele la cantera (Metal propio)
  { bandera: "era3_tapiada", medidor: "energia", valor: -6, etiqueta: "la veta honda quedó tapiada" },
  { bandera: "era3_tapiada", medidor: "estabilidad", valor: 6, etiqueta: "la roca, cerrada" },
  { bandera: "era3_guardia", medidor: "energia", valor: 4, etiqueta: "la veta sigue dando" },
  { bandera: "era3_guardia", medidor: "estabilidad", valor: -6, etiqueta: "picar con miedo" },
  { bandera: "era3_ofrenda_roca", medidor: "estabilidad", valor: 8, etiqueta: "se le dejó lo suyo a la roca" },
  { bandera: "era3_ofrenda_roca", medidor: "energia", valor: -4, etiqueta: "metal dado a la roca" },
  // La Voz y la ley escrita (las tres formas)
  { bandera: "era3_voz_lee", medidor: "instituciones", valor: 6, etiqueta: "la Voz lee la ley" },
  { bandera: "era3_voz_lee", medidor: "conocimiento", valor: -4, etiqueta: "lo escrito pasa por una boca" },
  { bandera: "era3_ley", medidor: "instituciones", valor: 10, etiqueta: "la ley escrita manda" },
  { bandera: "era3_ley", medidor: "estabilidad", valor: -8, etiqueta: "la Voz, ofendida" },
  { bandera: "era3_voz_escribe", medidor: "instituciones", valor: 4, etiqueta: "la Voz escribe la ley" },
  { bandera: "era3_voz_escribe", medidor: "estabilidad", valor: 4, etiqueta: "nadie quedó afuera" },
  // La caravana no volvió (Estaño del trato)
  { bandera: "era3_estano_guardado", medidor: "energia", valor: -4, etiqueta: "el estaño, bajo llave" },
  { bandera: "era3_estano_guardado", medidor: "estabilidad", valor: 4, etiqueta: "queda reserva de estaño" },
  { bandera: "era3_otra_ruta", medidor: "instituciones", valor: 6, etiqueta: "se busca otro paso" },
  { bandera: "era3_otra_ruta", medidor: "energia", valor: -4, etiqueta: "comida para el viaje" },
  { bandera: "era3_veta_gris", medidor: "energia", valor: 6, etiqueta: "la veta gris en vez del estaño" },
  { bandera: "era3_veta_gris", medidor: "estabilidad", valor: -6, etiqueta: "humo blanco en el horno" },
  // Lo que pide el clan (Estaño del trato)
  { bandera: "era3_paga", medidor: "energia", valor: -6, etiqueta: "el estaño se paga al doble" },
  { bandera: "era3_paga", medidor: "estabilidad", valor: 4, etiqueta: "el estaño sigue llegando" },
  { bandera: "era3_ensena_clan", medidor: "conocimiento", valor: -6, etiqueta: "el mejor artesano, lejos" },
  { bandera: "era3_ensena_clan", medidor: "instituciones", valor: 6, etiqueta: "un trato con el clan" },
  { bandera: "era3_no_paga", medidor: "energia", valor: -10, etiqueta: "el estaño dejó de llegar" },
  { bandera: "era3_no_paga", medidor: "estabilidad", valor: 6, etiqueta: "nadie nos pone precio" },
  // Los celos de un dios (Las runas del templo)
  { bandera: "era3_dos_altares", medidor: "estabilidad", valor: 6, etiqueta: "dos altares, dos dioses" },
  { bandera: "era3_dos_altares", medidor: "instituciones", valor: -4, etiqueta: "el templo comparte" },
  { bandera: "era3_templo_manda", medidor: "instituciones", valor: 8, etiqueta: "el templo guarda las runas" },
  { bandera: "era3_templo_manda", medidor: "estabilidad", valor: -8, etiqueta: "celos entre altares" },
  { bandera: "era3_tablillas_todos", medidor: "conocimiento", valor: 6, etiqueta: "las tablillas, fuera del templo" },
  { bandera: "era3_tablillas_todos", medidor: "instituciones", valor: -6, etiqueta: "el templo, ofendido" },
];

/**
 * Crisis de la transición. `etapa` es la etapa (1..3) en la que encaja mejor (el comienzo material, la tensión
 * social, el choque de costumbres), como las tres etapas de las crisis de fin de edad; la gravedad real sale del
 * estado (src/core/eras/crisis.ts) y la que más aprieta es la que sale.
 */
export const CRISIS_ETAPA: Readonly<Record<string, number>> = {
  era_crisis_hambre: 1,
  era_crisis_fuego: 1,
  era_crisis_propiedad: 2,
  era_crisis_densidad: 2,
  era_crisis_viejos: 3,
  era_crisis_saber: 3,
  // Del paso al Bronce (las ponen las formas de PASO_BRONCE).
  era3_crisis_humo: 1,
  era3_crisis_ruta: 1,
  era3_crisis_cantera: 2,
  era3_crisis_precio: 2,
  era3_crisis_celos: 2,
  era3_crisis_voz: 3,
};

const ERAS_E = [1, 2];
/** Las del paso al Bronce: salen en la transición desde el Asentamiento (era 2 del director). */
const ERAS_E3 = [2];

/** Una crisis del paso (solo encadenada, sin costo de amenaza: la pone el módulo de eras). */
function crisisPaso(c: Pick<EventoPlantilla, "id" | "titulo" | "texto" | "causa" | "opciones" | "cronica" | "actores">): EventoPlantilla {
  return { familia: "social", gravedad: "mala", eras: ERAS_E3, peso: 1, soloEncadenado: true, condiciones: [], enfriamiento: 0, costo: 0, importancia: 2, ...c };
}

export const EVENTOS_ERAS: readonly EventoPlantilla[] = [
  {
    id: "era_crisis_hambre",
    familia: "social",
    gravedad: "mala",
    eras: ERAS_E,
    peso: 1,
    soloEncadenado: true,
    condiciones: [],
    enfriamiento: 0,
    costo: 0,
    titulo: "El hambre de los que no cazan",
    texto: "Ahora hay quien talla, cava o cuida el fuego todo el día y no sale a buscar comida. Los que sí salen dicen que cargan con bocas ajenas.",
    causa: "La colonia cambia: cada vez más enanos tienen oficio y no producen comida.",
    opciones: [
      {
        texto: "Racionar para todos por igual",
        efectos: [
          { tipo: "animo", a: "todos", etiqueta: "Raciones cortas para todos", valor: -4, dias: 5 },
          { tipo: "bandera", nombre: "era_racionan", valor: true, dias: 15 },
        ],
        resultado: "Se raciona parejo: nadie come bien, pero nadie se queja de los demás.",
        cronica: "Se racionó parejo: nadie comió bien, pero nadie se quejó de los demás.",
      },
      {
        texto: "Que los jóvenes vuelvan a cazar",
        efectos: [
          { tipo: "bandera", nombre: "era_vuelven_cazar", valor: true, dias: 20 },
          { tipo: "recursoAzar", recurso: "comida", min: 15, max: 30 },
          { tipo: "tension", cambio: 5 },
        ],
        resultado: "Los jóvenes dejan los oficios y vuelven al monte: traen {cantidad} de comida, y los talleres quedan a medias.",
        cronica: "Los jóvenes dejaron los oficios y volvieron al monte; trajeron comida, y los talleres quedaron a medias.",
      },
      {
        texto: "Que cada familia se arregle",
        efectos: [
          { tipo: "animo", a: "todos", etiqueta: "Cada cual con su hambre", valor: -8, dias: 6 },
          { tipo: "bandera", nombre: "era_cada_cual", valor: true, dias: 20 },
        ],
        resultado: "Cada familia guarda lo suyo. Las miradas en la mesa se vuelven frías.",
        cronica: "Se decidió que cada familia guardara lo suyo, y las miradas en la mesa se volvieron frías.",
      },
    ],
    cronica: "Los que ya no cazaban pasaron hambre, y la colonia discutió quién debía alimentarlos.",
    importancia: 2,
  },
  {
    id: "era_crisis_fuego",
    familia: "social",
    gravedad: "mala",
    eras: ERAS_E,
    peso: 1,
    soloEncadenado: true,
    condiciones: [],
    enfriamiento: 0,
    costo: 0,
    titulo: "El fuego no alcanza",
    texto: "Hay más bocas, más hornos y más talleres, y el combustible se va antes de que llegue el siguiente fardo. Alguien tiene que decidir quién se calienta.",
    causa: "Las hogueras y el combustible no crecen tan rápido como la colonia.",
    opciones: [
      {
        texto: "Todos a juntar combustible",
        efectos: [
          { tipo: "bandera", nombre: "era_talan", valor: true, dias: 15 },
          { tipo: "animo", a: "todos", etiqueta: "Cargó leña después del trabajo", valor: -2, dias: 4 },
        ],
        resultado: "Se arman jornadas de leña después del trabajo: cansan, pero el fuego dura más.",
        cronica: "Se armaron jornadas de leña después del trabajo; cansaron, pero el fuego duró más.",
      },
      {
        texto: "Una sola hoguera para todos",
        efectos: [
          { tipo: "bandera", nombre: "era_una_hoguera", valor: true, dias: 20 },
          { tipo: "animo", a: "todos", etiqueta: "Duerme apiñado junto al fuego", valor: -3, dias: 4 },
        ],
        resultado: "La colonia duerme apiñada junto al fuego grande para ahorrar leña.",
        cronica: "La colonia durmió apiñada junto al fuego grande para ahorrar leña.",
      },
      {
        texto: "Aguantar el frío",
        efectos: [
          { tipo: "animo", a: "todos", etiqueta: "Pasó frío por ahorrar fuego", valor: -6, dias: 6 },
          { tipo: "bandera", nombre: "era_frio", valor: true, dias: 15 },
        ],
        resultado: "Se ahorra cada brasa. Las noches se hacen largas.",
        cronica: "Se ahorró cada brasa, y las noches se hicieron largas.",
      },
    ],
    cronica: "El combustible no alcanzó para todos, y el fuego se repartió.",
    importancia: 2,
  },
  {
    id: "era_crisis_propiedad",
    familia: "social",
    gravedad: "mala",
    eras: ERAS_E,
    peso: 1,
    soloEncadenado: true,
    condiciones: [],
    actores: [
      { rol: "a", filtro: { disponible: false }, elegir: "mas_habil", oficioClave: "agricultura" },
      { rol: "b", filtro: { disponible: false } },
    ],
    enfriamiento: 0,
    costo: 0,
    titulo: "¿De quién es el huerto?",
    texto: "{a.nombre} cuida los mismos huertos desde hace años y ya los llama suyos. {b.nombre} cosechó allí sin pedir permiso y la discusión llegó a los empujones.",
    causa: "Con huertos fijos y almacén, aparece la idea de que algo es de alguien.",
    opciones: [
      {
        texto: "El huerto es de todos",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Le quitaron su huerto", valor: -6, dias: 8 },
          { tipo: "bandera", nombre: "era_huerto_comun", valor: true, dias: 20 },
        ],
        resultado: "Los huertos siguen siendo de todos. {a.nombre} no lo olvida.",
        cronica: "Los huertos siguieron siendo de todos, y {a.nombre} no lo olvidó.",
      },
      {
        texto: "Cada familia, su parcela",
        efectos: [
          { tipo: "bandera", nombre: "era_parcelas", valor: true, dias: 30 },
          { tipo: "relacion", a: "a", b: "b", cambio: -20 },
        ],
        resultado: "Se marcan lindes con piedras. Las primeras peleas por una piedra movida no tardan.",
        cronica: "Se marcaron lindes con piedras, y las primeras peleas por una piedra movida no tardaron.",
      },
      {
        texto: "Que decida un consejo de viejos",
        requiere: [{ hayColono: { edad: { op: ">=", v: 45 } } }],
        efectos: [
          { tipo: "bandera", nombre: "era_consejo", valor: true, dias: 30 },
          { tipo: "animo", a: "b", etiqueta: "El consejo falló en su contra", valor: -4, dias: 5 },
        ],
        resultado: "Los mayores escuchan a los dos y reparten. Nace la costumbre de preguntarles.",
        cronica: "Los mayores escucharon a los dos y repartieron; así nació la costumbre de preguntarles.",
      },
    ],
    cronica: "{a.nombre} y {b.nombre} se pelearon por un huerto: la colonia tuvo que decidir de quién era.",
    importancia: 2,
  },
  {
    id: "era_crisis_densidad",
    familia: "social",
    gravedad: "mala",
    eras: ERAS_E,
    peso: 1,
    soloEncadenado: true,
    condiciones: [],
    actores: [{ rol: "a", filtro: { disponible: false } }],
    enfriamiento: 0,
    costo: 0,
    titulo: "Fiebre de galería",
    texto: "Las galerías están llenas y el aire no corre. {a.nombre} amaneció ardiendo de fiebre, y dos más tosen en los dormideros.",
    causa: "Mucha gente en poco lugar: la colonia creció más rápido que lo cavado.",
    opciones: [
      {
        texto: "Apartar a los enfermos",
        efectos: [
          { tipo: "pausa", a: "a", dias: 4, motivo: "Enfermo, apartado del resto" },
          { tipo: "bandera", nombre: "era_aislados", valor: true, dias: 10 },
        ],
        resultado: "{a.nombre} pasa la fiebre lejos de los demás. Nadie más cae.",
        cronica: "{a.nombre} pasó la fiebre lejos de los demás, y nadie más cayó.",
      },
      {
        texto: "Separar los dormideros",
        efectos: [
          { tipo: "pausa", a: "a", dias: 2, motivo: "Convalece de la fiebre" },
          { tipo: "animo", a: "todos", etiqueta: "Duerme lejos de los suyos", valor: -3, dias: 5 },
          { tipo: "bandera", nombre: "era_dormideros", valor: true, dias: 20 },
        ],
        resultado: "Cada familia duerme en su rincón. El aire corre mejor.",
        cronica: "Cada familia pasó a dormir en su rincón, y el aire corrió mejor.",
      },
      {
        texto: "Que la fiebre pase sola",
        efectos: [
          { tipo: "herida", a: "a", gravedad: "grave" },
          { tipo: "bandera", nombre: "era_fiebre", valor: true, dias: 15 },
        ],
        resultado: "Nadie hace nada. La fiebre se queda en las galerías.",
        cronica: "Nadie hizo nada, y la fiebre se quedó en las galerías.",
      },
    ],
    cronica: "Una fiebre recorrió las galerías llenas; {a.nombre} fue de los primeros en caer.",
    importancia: 2,
  },
  {
    id: "era_crisis_viejos",
    familia: "social",
    gravedad: "mala",
    eras: ERAS_E,
    peso: 1,
    soloEncadenado: true,
    condiciones: [],
    actores: [{ rol: "a", filtro: { disponible: false }, elegir: "mas_viejo" }],
    enfriamiento: 0,
    costo: 0,
    titulo: "Los viejos no quieren",
    texto: "{a.nombre} reúne a los mayores junto al fuego: dicen que el clan siempre anduvo, cazó y contó sus relatos, y que quedarse quietos lo va a ablandar.",
    causa: "La forma de vivir cambia y los mayores defienden la de siempre.",
    opciones: [
      {
        texto: "Escuchar a los viejos",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Lo escucharon", valor: 5, dias: 5 },
          { tipo: "bandera", nombre: "era_tradicion", valor: true, dias: 30 },
        ],
        resultado: "Se hace como siempre se hizo, por un tiempo. Los mayores asienten.",
        cronica: "Se siguió haciendo como siempre, por un tiempo, y los mayores asintieron.",
      },
      {
        texto: "Seguir adelante sin ellos",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Lo dejaron de lado", valor: -10, dias: 10 },
          { tipo: "bandera", nombre: "era_ruptura", valor: true, dias: 20 },
        ],
        resultado: "La colonia no espera. {a.nombre} deja de hablar en las comidas.",
        cronica: "La colonia no esperó, y {a.nombre} dejó de hablar en las comidas.",
      },
      {
        texto: "Que enseñen lo que saben",
        efectos: [
          { tipo: "pausa", a: "a", dias: 3, motivo: "Enseña a los jóvenes" },
          { tipo: "bandera", nombre: "era_viejos_ensenan", valor: true, dias: 30 },
        ],
        resultado: "{a.nombre} pasa los días contando y mostrando. Mientras dure, los viejos enseñan más rápido.",
        cronica: "{a.nombre} pasó los días contando y mostrando, y los viejos enseñaron más rápido.",
      },
    ],
    cronica: "{a.nombre} y los mayores se opusieron a la nueva forma de vivir.",
    importancia: 2,
  },
  {
    id: "era_crisis_saber",
    familia: "social",
    gravedad: "mala",
    eras: ERAS_E,
    peso: 1,
    soloEncadenado: true,
    condiciones: [],
    actores: [{ rol: "a", filtro: { disponible: false }, elegir: "mas_viejo" }],
    enfriamiento: 0,
    costo: 0,
    titulo: "El saber en pocas manos",
    texto: "Lo que sostiene a la colonia lo saben pocos, y {a.nombre} es de ellos. Si falta, se pierde. Pide algo a cambio de enseñarlo.",
    causa: "Hay saberes clave con muy pocos portadores vivos.",
    opciones: [
      {
        texto: "Darle aprendices y ración extra",
        efectos: [
          { tipo: "recurso", recurso: "comida", cantidad: -10 },
          { tipo: "animo", a: "a", etiqueta: "Su saber vale algo", valor: 6, dias: 6 },
          { tipo: "bandera", nombre: "era_aprendices", valor: true, dias: 30 },
        ],
        resultado: "{a.nombre} tiene aprendices y mejor ración. Por un mes, los aprendices avanzan la mitad más rápido.",
        cronica: "{a.nombre} tuvo aprendices y mejor ración, y los aprendices avanzaron rápido.",
      },
      {
        texto: "Obligarle a enseñar",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Le obligaron a enseñar", valor: -8, dias: 8 },
          { tipo: "bandera", nombre: "era_ensenanza", valor: true, dias: 30 },
        ],
        resultado: "{a.nombre} enseña de mala gana, y los demás que saben, también. Por un mes se aprende algo más rápido.",
        cronica: "{a.nombre} enseñó de mala gana, y los demás que sabían, también.",
      },
      {
        texto: "Respetar su secreto",
        efectos: [{ tipo: "bandera", nombre: "era_secreto", valor: true, dias: 30 }],
        resultado: "{a.nombre} se guarda lo que sabe. Por un mes, se aprende más lento.",
        cronica: "{a.nombre} se guardó lo que sabía, y por un tiempo se aprendió más lento.",
      },
    ],
    cronica: "La colonia descubrió que su saber colgaba de pocas cabezas, como la de {a.nombre}.",
    importancia: 2,
  },
  // ------------------------------------------------------------------------------------------
  // El paso al Bronce (Bronce jugable, 2026-12-25): lo que rompe cada forma de PASO_BRONCE.
  // ------------------------------------------------------------------------------------------
  crisisPaso({
    id: "era3_crisis_humo",
    actores: [{ rol: "a", filtro: { disponible: false }, elegir: "mas_habil", oficioClave: "artesania" }],
    titulo: "El humo que huele a ajo",
    texto: "El horno de fundir echa un humo blanco que huele a ajo. {a.nombre}, que funde, tiene las manos temblando, y en las galerías de al lado se tose de noche.",
    causa: "Se eligió el metal propio: la fundición en casa echa su humo donde vive la colonia.",
    opciones: [
      {
        texto: "Llevar el horno afuera, al viento",
        efectos: [
          { tipo: "bandera", nombre: "era3_horno_afuera", valor: true, dias: 20 },
          { tipo: "animo", a: "todos", etiqueta: "Cargó mena hasta el horno de afuera", valor: -2, dias: 4 },
        ],
        resultado: "El horno se alza afuera, donde el viento se lleva el humo. Cargar la mena hasta allá cansa.",
        cronica: "El horno se alzó afuera, donde el viento se llevaba el humo; cargar la mena hasta allá cansó.",
      },
      {
        texto: "Que {a.nombre} descanse y otro funda",
        efectos: [
          { tipo: "pausa", a: "a", dias: 4, motivo: "Descansa del humo del horno" },
          { tipo: "bandera", nombre: "era3_fundidor_descansa", valor: true, dias: 15 },
        ],
        resultado: "{a.nombre} deja el horno unos días y las manos se le calman. Otro funde, más despacio.",
        cronica: "{a.nombre} dejó el horno unos días y las manos se le calmaron; otro fundió, más despacio.",
      },
      {
        texto: "El metal no espera",
        efectos: [
          { tipo: "mal", a: "a", mal: "tos", causa: "Respiró días enteros el humo del horno de fundir." },
          { tipo: "bandera", nombre: "era3_humo", valor: true, dias: 15 },
        ],
        resultado: "El horno no para. {a.nombre} tose, y no es el único.",
        cronica: "El horno no paró; {a.nombre} tosió, y no fue el único.",
      },
    ],
    cronica: "El humo del horno de fundir enfermó las galerías, y a {a.nombre} le temblaron las manos.",
  }),
  crisisPaso({
    id: "era3_crisis_cantera",
    actores: [{ rol: "a", filtro: { disponible: false }, elegir: "mas_habil", oficioClave: "mineria" }],
    titulo: "Algo huele la cantera",
    texto: "Desde que se pica la veta y se funde de noche, algo grande escarba al otro lado de la roca de la cantera. {a.nombre} lo oyó de cerca y no quiere volver a bajar.",
    causa: "Se eligió el metal propio: la mina honda y el humo de la fundición se huelen desde lo hondo.",
    opciones: [
      {
        texto: "Tapiar la galería honda",
        efectos: [
          { tipo: "recurso", recurso: "piedra", cantidad: -6 },
          { tipo: "bandera", nombre: "era3_tapiada", valor: true, dias: 30 },
        ],
        resultado: "Se tapia la galería con piedra. Lo que escarbaba calla; la mejor veta queda del otro lado.",
        cronica: "Se tapió la galería honda; lo que escarbaba calló, y la mejor veta quedó del otro lado.",
      },
      {
        texto: "Picar con guardia y antorchas",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Picó con el miedo en la nuca", valor: -5, dias: 6 },
          { tipo: "bandera", nombre: "era3_guardia", valor: true, dias: 20 },
        ],
        resultado: "Se pica con dos de guardia y fuego en la boca. {a.nombre} baja, pero no pega un ojo.",
        cronica: "Se picó con dos de guardia y fuego en la boca; {a.nombre} bajó, pero no pegó un ojo.",
      },
      {
        texto: "Dejarle metal a la roca",
        efectos: [
          { tipo: "recurso", recurso: "mineral", cantidad: -3 },
          { tipo: "bandera", nombre: "era3_ofrenda_roca", valor: true, dias: 20 },
        ],
        resultado: "Se deja metal fundido en la grieta. El escarbar se aleja, y la colonia respira.",
        cronica: "Se dejó metal fundido en la grieta; el escarbar se alejó, y la colonia respiró.",
      },
    ],
    cronica: "Algo grande escarbó junto a la cantera, y la colonia tuvo que decidir si seguía picando.",
  }),
  crisisPaso({
    id: "era3_crisis_voz",
    actores: [{ rol: "a", filtro: { disponible: false }, elegir: "mas_habil", oficioClave: "social" }],
    titulo: "La palabra y el barro",
    texto: "{a.nombre} habló por todos desde siempre. Ahora lo que se decide queda en barro y lo puede leer cualquiera que sepa runas. Dice que una piedra no sabe escuchar.",
    causa: "La era del Bronce trae la ley escrita: la palabra de quien habla por todos ya no es la última.",
    opciones: [
      {
        texto: "Que {a.nombre} lea la ley en voz alta",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Sigue hablando por todos", valor: 4, dias: 6 },
          { tipo: "bandera", nombre: "era3_voz_lee", valor: true, dias: 30 },
        ],
        resultado: "{a.nombre} lee en voz alta lo que dice el barro. La ley es escrita; la voz, suya.",
        cronica: "{a.nombre} leyó en voz alta lo que decía el barro: la ley fue escrita, y la voz, suya.",
      },
      {
        texto: "La ley manda, y basta",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Lo dejaron sin palabra", valor: -10, dias: 10 },
          { tipo: "bandera", nombre: "era3_ley", valor: true, dias: 30 },
        ],
        resultado: "Lo escrito manda. {a.nombre} calla en las juntas y mira el barro de reojo.",
        cronica: "Lo escrito mandó; {a.nombre} calló en las juntas y miró el barro de reojo.",
      },
      {
        texto: "Que {a.nombre} escriba la ley",
        efectos: [
          { tipo: "pausa", a: "a", dias: 3, motivo: "Escribe la ley con los escribas" },
          { tipo: "bandera", nombre: "era3_voz_escribe", valor: true, dias: 30 },
        ],
        resultado: "{a.nombre} pasa días con los escribas, y la ley sale con sus palabras.",
        cronica: "{a.nombre} pasó días con los escribas, y la ley salió con sus palabras.",
      },
    ],
    cronica: "{a.nombre}, que hablaba por todos, se enfrentó a la ley escrita.",
  }),
  crisisPaso({
    id: "era3_crisis_ruta",
    actores: [{ rol: "a", filtro: { disponible: false }, elegir: "mas_habil", oficioClave: "artesania" }],
    titulo: "La caravana no volvió",
    texto: "La caravana del estaño tenía que estar de vuelta hace diez días. Del camino llegan noticias de un paso cerrado. Sin estaño no hay bronce, y {a.nombre} ya mira la veta gris.",
    causa: "Se eligió el estaño del trato: el bronce depende de una ruta que otros pueden cortar.",
    opciones: [
      {
        texto: "Guardar el estaño que queda",
        efectos: [{ tipo: "bandera", nombre: "era3_estano_guardado", valor: true, dias: 20 }],
        resultado: "Lo que queda de estaño se guarda bajo llave. Se cuela menos, pero se cuela.",
        cronica: "Lo que quedaba de estaño se guardó bajo llave; se coló menos, pero se coló.",
      },
      {
        texto: "Mandar a buscar otro paso",
        efectos: [
          { tipo: "recurso", recurso: "comida", cantidad: -10 },
          { tipo: "bandera", nombre: "era3_otra_ruta", valor: true, dias: 25 },
        ],
        resultado: "Dos salen con comida para un mes a buscar otro paso hacia el estaño.",
        cronica: "Dos salieron con comida para un mes a buscar otro paso hacia el estaño.",
      },
      {
        texto: "Probar la veta gris",
        efectos: [
          { tipo: "mal", a: "a", mal: "tos", causa: "Fundió la veta gris sin estaño: humo blanco con ajo." },
          { tipo: "bandera", nombre: "era3_veta_gris", valor: true, dias: 15 },
        ],
        resultado: "{a.nombre} funde la veta gris. Sale metal, y un humo blanco que hace toser.",
        cronica: "{a.nombre} fundió la veta gris; salió metal, y un humo blanco que hizo toser.",
      },
    ],
    cronica: "La caravana del estaño no volvió a tiempo, y la colonia supo de quién dependía.",
  }),
  crisisPaso({
    id: "era3_crisis_precio",
    actores: [{ rol: "a", filtro: { disponible: false }, elegir: "mas_habil", oficioClave: "artesania" }],
    titulo: "Lo que pide el clan",
    texto: "El clan que trae el estaño manda decir que el precio sube: quieren el doble de comida, y que {a.nombre}, quien mejor trabaja con las manos, les enseñe su oficio.",
    causa: "Se eligió el estaño del trato: quien tiene lo que falta pone el precio.",
    opciones: [
      {
        texto: "Pagar el doble",
        efectos: [
          { tipo: "recurso", recurso: "comida", cantidad: -20 },
          { tipo: "bandera", nombre: "era3_paga", valor: true, dias: 20 },
        ],
        resultado: "Se paga el doble. Los fardos de estaño siguen llegando, y la despensa lo nota.",
        cronica: "Se pagó el doble; los fardos de estaño siguieron llegando, y la despensa lo notó.",
      },
      {
        texto: "Que {a.nombre} vaya a enseñarles",
        efectos: [
          { tipo: "pausa", a: "a", dias: 8, motivo: "Enseña su oficio al clan del estaño" },
          { tipo: "bandera", nombre: "era3_ensena_clan", valor: true, dias: 30 },
        ],
        resultado: "{a.nombre} parte a enseñar al clan del estaño. Los talleres lo extrañan.",
        cronica: "{a.nombre} partió a enseñar al clan del estaño, y los talleres lo extrañaron.",
      },
      {
        texto: "Decir que no",
        efectos: [
          { tipo: "tension", cambio: 5 },
          { tipo: "bandera", nombre: "era3_no_paga", valor: true, dias: 20 },
        ],
        resultado: "Nadie nos pone precio. Los fardos de estaño dejan de llegar.",
        cronica: "Se dijo que no al clan del estaño, y los fardos dejaron de llegar.",
      },
    ],
    cronica: "El clan del estaño subió el precio, y la colonia tuvo que pagarlo de algún modo.",
  }),
  crisisPaso({
    id: "era3_crisis_celos",
    actores: [{ rol: "a", filtro: { disponible: false }, elegir: "mas_viejo" }],
    titulo: "Los celos de un dios",
    texto: "Las runas se guardan en el templo y su dios crece. {a.nombre}, que sirve a otro altar, dice que el suyo se enfrió y que las tablillas no son de nadie.",
    causa: "Se eligió que el templo guarde las runas: un dios gana poder y los otros lo sienten.",
    opciones: [
      {
        texto: "Un altar también para el otro dios",
        efectos: [
          { tipo: "recurso", recurso: "piedra", cantidad: -8 },
          { tipo: "bandera", nombre: "era3_dos_altares", valor: true, dias: 30 },
        ],
        resultado: "Se levanta otro altar junto al templo. Dos dioses, dos humos, y menos rencor.",
        cronica: "Se levantó otro altar junto al templo: dos dioses, dos humos, y menos rencor.",
      },
      {
        texto: "El templo guarda las runas",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Su dios quedó de lado", valor: -8, dias: 8 },
          { tipo: "bandera", nombre: "era3_templo_manda", valor: true, dias: 30 },
        ],
        resultado: "El templo guarda lo escrito. {a.nombre} reza solo, y el rencor crece.",
        cronica: "El templo guardó lo escrito; {a.nombre} rezó solo, y el rencor creció.",
      },
      {
        texto: "Las tablillas, para quien sepa leer",
        efectos: [{ tipo: "bandera", nombre: "era3_tablillas_todos", valor: true, dias: 30 }],
        resultado: "Las tablillas salen del templo: las lee quien sabe. Los del templo no lo perdonan.",
        cronica: "Las tablillas salieron del templo y las leyó quien sabía; los del templo no lo perdonaron.",
      },
    ],
    cronica: "Las runas del templo despertaron celos entre los altares, y {a.nombre} habló por el dios olvidado.",
  }),
];


// ---------------------------------------------------------------------------------------------
// El paso de era con sentido (decisión "Propuesta: el paso de era con sentido", alternativa A, 24 de diciembre de
// 2026). Pruebas, formas, la pregunta y lo que abre cada era. El motor está en src/core/eras/index.ts.
// ---------------------------------------------------------------------------------------------

/** Ids de las formas del Asentamiento (se guardan en `ErasState.formas`: no se renombran). */
export const FORMA_SURCOS = "surcos";
export const FORMA_COMUN = "comun";
export const FORMA_MAYORES = "mayores";
/** Forma que recibe una partida guardada que ya estaba en el Asentamiento antes de que hubiera formas. */
export const FORMA_POR_DEFECTO: Readonly<Record<number, string>> = { 1: FORMA_COMUN };

/** Lo que cada forma del Asentamiento cambia en el juego (lo leen huertos, lugar, saber y sociedad). */
export const EFECTO_FORMA = {
  /** Los surcos con dueño: % de la cosecha (100 = igual). */
  cosechaPct: 120,
  /** Lo de todos: % de lo crudo que se sigue pudriendo con la ronda del almacén común. */
  pudrePct: 75,
  /** Lo de todos: % de la velocidad de enseñar un oficio. */
  ensenaPct: 80,
  /** La casa de los mayores: % de la velocidad de indagar. */
  indagaPct: 75,
  /** La casa de los mayores: lo que suma a enseñar un maestro viejo (como "Que enseñen lo que saben"). */
  viejoEnsena: 10,
} as const;

// Funciones (no constantes): ERAS_DEF, más arriba, las llama al cargarse el módulo.
function prueba(id: string, texto: string, medida: PruebaDef["medida"]): PruebaDef {
  return { id, texto, medida };
}

/** Entrar en el Asentamiento (desde la Piedra Viva). */
function PASO_ASENTAMIENTO(): PasoDeEra {
  return {
    pruebas: [
      prueba("excedente", "Un año cerrado con la despensa llena", { k: "excedente", anios: 1 }),
      prueba("fuego", "El fuego en el mismo lugar todo un año", { k: "fuego", dias: 60 }),
      prueba("cosecha", "Huertos que rinden", { k: "cosecha", comida: 30 }),
      prueba("gente", "Diez enanos o uno nacido aquí", { k: "gente", enanos: 10, nacidos: 1 }),
    ],
    formas: [
      {
        id: "surcos", // FORMA_SURCOS
        nombre: "Los surcos con dueño",
        abre: "cada familia, su parcela: la cosecha rinde un quinto más",
        cuesta: "rencillas por las lindes: estabilidad −5",
        pierde: "el reparto de siempre: los mayores pueden irse",
        crisis: [["era_crisis_hambre", "era_crisis_fuego"], ["era_crisis_propiedad"], ["era_crisis_viejos", "era_crisis_saber"]],
        caos: "se_van_mayores",
      },
      {
        id: "comun", // FORMA_COMUN
        nombre: "Lo de todos",
        abre: "almacén común con ronda: lo crudo se pudre un cuarto menos y los mayores no extrañan",
        cuesta: "nadie es dueño de su oficio: se enseña un quinto más lento",
        pierde: "la mano propia: el mejor artesano puede irse",
        crisis: [["era_crisis_hambre"], ["era_crisis_densidad", "era_crisis_propiedad"], ["era_crisis_saber", "era_crisis_viejos"]],
        caos: "se_va_artesano",
      },
      {
        id: "mayores", // FORMA_MAYORES
        nombre: "La casa de los mayores",
        abre: "el consejo de los tres mayores manda desde ya (instituciones +6); los viejos enseñan mejor y no extrañan",
        cuesta: "lo nuevo va lento: indagar cuesta un cuarto más",
        pierde: "las ganas de los jóvenes: uno puede irse",
        crisis: [["era_crisis_fuego", "era_crisis_hambre"], ["era_crisis_densidad"], ["era_crisis_saber"]],
        caos: "se_va_joven",
      },
    ],
    pregunta: {
      titulo: "¿Nos asentamos?",
      texto: "«Cerramos un año con la despensa llena, el fuego no se movió y los huertos dan. Podemos quedarnos aquí para siempre. ¿Cómo vamos a vivir?»",
    },
    abre: [
      "fundar una aldea hija (🏘 Pueblo, con la Marcha larga)",
      "marchar a la guerra con la hueste",
      "bodas entre linajes con los clanes",
      "un consejo puede gobernar en vez de la Voz",
      "el plano pide un taller más",
      "el humo y la despensa fija atraen al tamborilero y al rumiapiedra",
      "un dios puede tomar forma",
      "cartas, encargos e hitos propios del Asentamiento",
    ],
    pierde: [
      "algunas cartas y encargos de la Piedra Viva dejan de salir",
      "desde aquí se puede retroceder: un medidor bajo el piso 10 días empieza la cuenta atrás",
    ],
  };
}

/** Entrar en la Era del Bronce y las Runas (desde el Asentamiento). Se juega desde el 2026-12-25 (Bronce jugable). */
function PASO_BRONCE(): PasoDeEra {
  return {
    pruebas: [
      prueba("caravana", "Una caravana que fue y volvió", { k: "caravana", viajes: 1 }),
      prueba("fundicion", "Mena de cobre vista y una fundición", { k: "gancho", tramo: "10a" }),
      prueba("escrito", "Una tablilla o veinte muescas", { k: "gancho", tramo: "10c" }),
      prueba("ciudades", "Dos ciudades", { k: "ciudades", n: 2 }),
    ],
    formas: [
      {
        id: "metal",
        nombre: "Metal propio",
        abre: "mina y fundición en casa: el bronce no depende de nadie",
        cuesta: "humo con ajo en la fundición y una Grande que huele la cantera",
        pierde: "la paz de la cantera: lo hondo se entera",
        crisis: [["era3_crisis_humo", "era_crisis_fuego"], ["era3_crisis_cantera"], ["era3_crisis_voz"]],
        caos: "humo_enferma",
      },
      {
        id: "estano",
        nombre: "Estaño del trato",
        abre: "el estaño llega de un clan: menos humo y más trato",
        cuesta: "dependemos de ellos: la ruta se puede cortar",
        pierde: "la mano libre: lo que pidan, hay que darlo",
        crisis: [["era3_crisis_ruta", "era_crisis_hambre"], ["era3_crisis_precio"], ["era3_crisis_voz"]],
        caos: "ruta_cortada",
      },
      {
        id: "runas",
        nombre: "Las runas del templo",
        abre: "el templo guarda lo escrito: el saber duerme en tablillas y no se pierde",
        cuesta: "el dios gana poder y pide",
        pierde: "el saber de todos: leer es del templo",
        crisis: [["era_crisis_saber"], ["era3_crisis_celos"], ["era3_crisis_voz"]],
        caos: "celos_de_dios",
      },
    ],
    pregunta: {
      titulo: "¿Levantamos la ciudad?",
      texto: "«Ya volvió la caravana, el cobre corre y lo escrito queda. Si nos volvemos ciudad, hay que decidir de dónde sale el metal y quién guarda las runas.»",
    },
    abre: [
      "la ley escrita en vez de la Voz",
      "tributo de las hijas",
      "hasta cuatro ciudades",
      "el saber escrito duerme en tablillas en vez de perderse",
      "el carro y el camino",
      "el oyelejos y la ascuana; criar ascuanas",
      "la técnica Las runas sostienen",
    ],
    pierde: ["la Voz pierde ante la ley escrita, y quien la tenía se resiente"],
  };
}

/**
 * El paso de las eras 4 a 6, listo para cuando 10g las agregue a `ERAS` (en el orden de `ERAS_FUTURAS`). Sus pruebas
 * las miden los tramos con `ganchosEdades(sim).pruebas` (salvo las ciudades). Solo datos: nada los lee todavía.
 */
export const PASOS_FUTUROS: Readonly<Record<EraFutura, PasoDeEra>> = {
  hierro_reinos: {
    pruebas: [
      prueba("hierro", "Hierro en esponja, o la ruta del estaño cortada", { k: "gancho", tramo: "10g" }),
      prueba("rueda_agua", "Una rueda del agua", { k: "gancho", tramo: "10d" }),
      prueba("ciudades", "Tres ciudades", { k: "ciudades", n: 3 }),
    ],
    formas: [
      forma("reino", "Reino", "una ciudad manda: vasallaje y tributo", "las hijas se rebelan más", "las hijas iguales: la independencia se acerca", [["era4_crisis_tributo"], ["era4_crisis_hija"], ["era4_crisis_bronce"]], "hija_rebelde"),
      forma("liga", "Liga", "ciudades iguales: el comercio pesa más", "la guerra va lenta: hay que ponerse de acuerdo", "la mano firme: la ciudad más rica pide más voto", [["era4_crisis_voto"], ["era4_crisis_camino"], ["era4_crisis_bronce"]], "rica_pide"),
    ],
    pregunta: { titulo: "¿Quién manda en el pueblo?", texto: "«El hierro ya es de todos y el río trabaja. Las ciudades preguntan si una manda o si se juntan como iguales.»" },
    abre: ["vasallaje", "caminos de túnel trazados", "burocracia: decidir por trazo y zona", "hasta seis ciudades"],
    pierde: ["el bronce como prestigio: los broncistas se quedan sin oficio"],
  },
  gremios: {
    pruebas: [
      prueba("gremio_archivo", "Un gremio formado o un archivo de veinte tablillas", { k: "gancho", tramo: "10g" }),
      prueba("molino", "Un molino", { k: "gancho", tramo: "10d" }),
      prueba("bosque", "El bosque que empieza a faltar", { k: "gancho", tramo: "10a" }),
    ],
    formas: [
      forma("cerrados", "Gremios cerrados", "maestros de calidad que guardan su secreto", "el saber se pierde fácil", "el aprendiz que ayuda: solo enseña el gremio", [["era5_crisis_secreto"], ["era5_crisis_maestro"], ["era5_crisis_monte"]], "secreto_perdido"),
      forma("abiertos", "Gremios abiertos", "aprende quien ayuda: el oficio corre rápido", "menos maestros de calidad", "el orgullo de los maestros: pueden parar", [["era5_crisis_huelga"], ["era5_crisis_maestro"], ["era5_crisis_monte"]], "huelga"),
      forma("senorio", "Señorío", "el señor manda y los gremios pagan", "los talleres se resienten", "la voz de los talleres: puede haber revuelta", [["era5_crisis_tributo"], ["era5_crisis_revuelta"], ["era5_crisis_monte"]], "revuelta_talleres"),
    ],
    pregunta: { titulo: "¿Cómo se guarda el oficio?", texto: "«Los talleres crecen, el molino muele y el monte ya no alcanza. Hay que decidir quién enseña y quién manda en el oficio.»" },
    abre: ["el gremio como actor que pide y veta", "el monte que rebrota con turnos", "las vías", "hasta ocho ciudades"],
    pierde: ["el taller de cada casa: lo que se hace bien lo hace el gremio"],
  },
  polvora_imprenta: {
    pruebas: [
      prueba("prensa", "La prensa", { k: "gancho", tramo: "10c" }),
      prueba("academia", "Una academia", { k: "gancho", tramo: "10g" }),
      prueba("papel", "Papel", { k: "gancho", tramo: "10c" }),
    ],
    formas: [
      forma("libre", "Imprenta libre", "libros que enseñan sin maestro, para todos", "la hoja contra el que manda", "el silencio: todo se dice", [["era6_crisis_hoja"], ["era6_crisis_copistas"], ["era6_crisis_errata"]], "hoja_contra"),
      forma("censura", "Imprenta del templo o del señor", "libros que enseñan lo que se aprueba", "el libro prohibido que circula igual", "la palabra libre", [["era6_crisis_prohibido"], ["era6_crisis_copistas"], ["era6_crisis_errata"]], "libro_prohibido"),
      forma("copistas", "Solo copistas", "el saber sigue en maestros: nadie queda sin pan", "lo nuevo llega tarde", "los libros baratos", [["era6_crisis_lento"], ["era6_crisis_vecino"], ["era6_crisis_saber"]], "vecino_imprime"),
    ],
    pregunta: { titulo: "¿Quién imprime?", texto: "«La prensa anda y el papel alcanza. Si los libros enseñan solos, hay que decidir quién los imprime y qué dicen.»" },
    abre: ["libros que enseñan sin maestro", "hojas de noticias con el sesgo de quien imprime", "hasta diez ciudades"],
    pierde: ["los copistas sin pan"],
  },
};

function forma(id: string, nombre: string, abre: string, cuesta: string, pierde: string, crisis: FormaDef["crisis"], caos: string): FormaDef {
  return { id, nombre, abre, cuesta, pierde, crisis, caos };
}

/** La opción que no cambia nada (siempre la última de la carta, y la que se elige sola si nadie responde). */
export const TODAVIA_NO = "Todavía no";
/** El precio de "Todavía no" (decisión de David, pregunta 3): días hasta el primer joven que se va y entre uno y otro. */
export const PRECIO_NO = {
  primero: 40,
  cada: 60,
  /** Días de aviso antes de que se vaya, en calmo. */
  avisoCalmo: 5,
  /** Adultos que tienen que quedar para que alguien se vaya. */
  quedanAdultos: 6,
  /** Escalones de armas que ganan los clanes vecinos que se asientan sin nosotros (tope). */
  vecinosTope: 2,
  /** Días hasta que la Voz vuelve a preguntar (la primera vez; después, ×2, ×3… hasta `repreguntaTope` veces). */
  repregunta: 60,
  repreguntaTope: 4,
  /**
   * "Algunos jóvenes se van" (respuesta 3 de David): como mucho estos se van por "Todavía no" en toda la partida; después
   * solo crecen los vecinos. Sin tope, una colonia que nunca responde perdía un adulto por año durante un siglo.
   */
  seVanTope: 3,
} as const;

/** El paso fracasa si el clan se parte: quedan menos de estos adultos (en %) de los que había al empezarlo. */
export const PASO_PARTE_PCT = 67;

/** Lo que la forma rompe a mitad del paso: día de la transición en que pasa y días de aviso en calmo. */
export const CAOS_PASO = { dia: 16, avisoCalmo: 5 } as const;

/** Textos del paso de era (el módulo pone nombres y clanes). */
export const PASO_TX = {
  quien: (nombre: string, rol: "voz" | "consejo" | "mayor") =>
    rol === "voz" ? `${nombre}, que habla por todos, junta a la colonia junto al fuego:` : rol === "consejo" ? `${nombre}, del consejo, junta a la colonia junto al fuego:` : `${nombre}, la voz más vieja del clan, junta a todos junto al fuego:`,
  notaForma: (f: FormaDef) => `＋ ${f.abre} · − ${f.cuesta} · ✗ ${f.pierde}`,
  notaNo: "Se sigue como siempre. Cada año un joven se va con un clan que se asentó, y los clanes vecinos se arman más.",
  causaPregunta: (hechos: string[]) => `La colonia cumplió lo que pide la era: ${hechos.join("; ").toLowerCase()}.`,
  noTitulo: "Todavía no",
  noTexto: (quien: string, veces: number) =>
    veces > 1
      ? `${quien} asiente y se calla. La colonia sigue andando como siempre. Volverá a preguntar dentro de un año.`
      : `${quien} asiente. La colonia sigue como siempre, sin lindes ni despensa fija. Algunos jóvenes miran a los clanes que ya se asentaron. Volverá a preguntar dentro de un año.`,
  noCausa: "Se eligió «Todavía no»: la colonia no se asienta, y eso tiene su precio.",
  seVaAvisoTitulo: (n: string) => `${n} quiere irse`,
  seVaAvisoTexto: (n: string, clan: string, dias: number) => `${n} dice que si no nos asentamos se irá con ${clan}, que ya tienen huertos fijos. Faltan ${dias} días.`,
  seVaTitulo: (n: string) => `${n} se fue`,
  seVaTexto: (n: string, clan: string) => `${n} juntó lo suyo y se fue a vivir con ${clan}, que ya se asentaron. Allá crecen; aquí somos uno menos.`,
  seVaCausa: "Se dijo «Todavía no» a asentarse: los jóvenes que quieren una vida fija se van con los clanes que ya la tienen.",
  vecinosCronica: (clan: string) => `${clan} se asentaron sin nosotros y se arman mejor.`,
  aOtroLado: "un clan de más allá",
  /** "Ahora somos alguien": la escalada de los clanes, dicha al llegar (y su causa en el choque). */
  nosMiran: (clanes: string[]) => (clanes.length ? `Ahora somos alguien: ${clanes.join(" y ")} nos miran y se arman como un pueblo asentado.` : "Ahora somos alguien: los clanes de la región nos miran y se arman como un pueblo asentado."),
  armados: (escalon: number) => (escalon >= 2 ? "armados como una ciudad" : "armados como un pueblo asentado"),
  parte: "El clan se partió: se fue o murió más de un tercio de los adultos que empezaron el paso.",
  migrada: (forma: string) => `La colonia se había asentado antes de que se eligiera cómo: quedó con ${forma}.`,
} as const;

/** Lo que rompe cada forma a mitad del paso: quién se va, el aviso (calmo) y la carta después (con su causa). */
export const CAOS_TX: Readonly<Record<string, { aviso: (n: string) => string; titulo: string; texto: (n: string, clan: string) => string; causa: string }>> = {
  se_van_mayores: {
    aviso: (n) => `${n} y los más viejos murmuran que la tierra no es de nadie. Si siguen las lindes, se irán.`,
    titulo: "Los mayores se fueron",
    texto: (n, clan) => `${n} no quiso lindes: «la tierra no es de nadie». Se fue${n.includes(" y ") ? "ron" : ""} con lo suyo a vivir con ${clan}, y lo que sabía${n.includes(" y ") ? "n" : ""} se fue con ell${n.includes(" y ") ? "os" : "o"}.`,
    causa: "Se eligió «Los surcos con dueño»: las parcelas rompen el reparto de siempre que defendían los mayores.",
  },
  se_va_artesano: {
    aviso: (n) => `${n} dice que si lo que hace con sus manos es de todos, se irá a donde sea suyo.`,
    titulo: "El mejor artesano se fue",
    texto: (n, clan) => `${n} se cansó de que su trabajo fuera de todos y se fue con ${clan}, donde lo suyo es suyo.`,
    causa: "Se eligió «Lo de todos»: nadie es dueño de su oficio, y quien mejor trabaja lo siente primero.",
  },
  se_va_joven: {
    aviso: (n) => `${n} dice que en la casa de los mayores nadie escucha a los jóvenes. Si sigue así, se irá.`,
    titulo: "Un joven se fue",
    texto: (n, clan) => `${n} se cansó de esperar su turno para hablar y se fue con ${clan}, donde los jóvenes también deciden.`,
    causa: "Se eligió «La casa de los mayores»: lo nuevo va lento y los jóvenes con ganas no tienen voz.",
  },
  // El paso al Bronce (Bronce jugable, 2026-12-25).
  humo_enferma: {
    aviso: (n) => `${n} tose desde que funde el horno y dice que, si sigue el humo, se irá a respirar a otra parte.`,
    titulo: "El fundidor se fue",
    texto: (n, clan) => `${n} no aguantó más el humo con ajo del horno y se fue a vivir con ${clan}, lejos de la fundición.`,
    causa: "Se eligió el metal propio: la fundición en casa enferma a quien la trabaja.",
  },
  ruta_cortada: {
    aviso: (n) => `${n}, que trata con el clan del estaño, dice que allá lo quieren y que, si la ruta se corta, se irá con ellos.`,
    titulo: "Quien trataba se fue",
    texto: (n, clan) => `${n} se fue a vivir con ${clan}: lo que pedían por abrir el camino del estaño era una persona, y fue quien mejor trataba.`,
    causa: "Se eligió el estaño del trato: lo que pidan, hay que darlo.",
  },
  celos_de_dios: {
    aviso: (n) => `${n} dice que el templo dejó solo a su dios y que, si sigue así, se irá a servirlo a otra parte.`,
    titulo: "El del altar viejo se fue",
    texto: (n, clan) => `${n} juntó lo de su altar y se fue con ${clan}, donde su dios no le pide permiso al templo.`,
    causa: "Se eligió que el templo guarde las runas: los otros altares quedaron de lado.",
  },
};
