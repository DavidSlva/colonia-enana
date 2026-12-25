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
import type { RawState } from "../core/eras/meters";
import { armarCrisis, faltaComida, lim, type ActorCrisis, type CaosDef, type CrisisDef } from "./eras-crisis";
import { CAOS_7_9, CRISIS_7_9, ERAS_DEF_7_9 } from "./eras-industria";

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
  /**
   * Eras jugables (regla 12 de "Agua, viento y energía"): desde el Vapor, la potencia de la red por enano que vale
   * "lleno" en el medidor de energía (`potenciaDe(sim)` de industria/api.ts; una rueda del agua a pleno = 100).
   */
  potenciaPorEnano?: number;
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
    // Eras jugables (2026-12-25): el Hierro está en ERAS; el paso se juega (10g, 10d y las ciudades miden sus pruebas).
    salida: true,
    ...PASO_BRONCE(),
  },
  // ------------------------------------------------------------------------------------------
  // Eras jugables (2026-12-25, rama `eras-jugables`): las eras 4 a 6 (`ERAS_FUTURAS`) con su paso de `PASOS_FUTUROS`
  // y las 7 a 9 (`ERAS_INDUSTRIA`) con el suyo de `PASOS_INDUSTRIA` (src/content/eras-industria.ts). Cada una pide un
  // poco más que la anterior; el piso queda en 30 como en el Bronce (el paso pide salud, no perfección).
  // ------------------------------------------------------------------------------------------
  {
    id: "hierro_reinos",
    name: "Era del Hierro y los Reinos",
    text: "Esponja y yunque, el río que trabaja y ciudades que se juntan o se mandan.",
    umbral: M5(80),
    piso: M5(30),
    metas: {
      diasComida: 60, enanosPorHoguera: 5, combustiblePorEnano: 6, aniosExcedente: 6, poblacion: 160, nacidos: 40,
      claves: { bronce_runas: 50, hierro_reinos: 50 }, maestros: 18, especialistasPct: 55, relatos: 20, saberInstitucional: 5, diasSinHambre: 40,
    },
    salida: true,
    ...pasosFuturos().hierro_reinos,
  },
  {
    id: "gremios",
    name: "Era de los Gremios",
    text: "Talleres con secreto, el viento que muele, el horno que no duerme y el monte por turnos.",
    umbral: M5(80),
    piso: M5(30),
    metas: {
      diasComida: 60, enanosPorHoguera: 5, combustiblePorEnano: 7, aniosExcedente: 7, poblacion: 220, nacidos: 60,
      claves: { hierro_reinos: 50, gremios: 50 }, maestros: 22, especialistasPct: 60, relatos: 22, saberInstitucional: 5, diasSinHambre: 45,
    },
    salida: true,
    ...pasosFuturos().gremios,
  },
  {
    id: "polvora_imprenta",
    name: "Era de la Pólvora y la Imprenta",
    text: "Libros que enseñan sin maestro, hojas con su sesgo y la roca que truena.",
    umbral: M5(80),
    piso: M5(30),
    metas: {
      diasComida: 60, enanosPorHoguera: 6, combustiblePorEnano: 8, aniosExcedente: 7, poblacion: 300, nacidos: 80,
      claves: { gremios: 50, polvora_imprenta: 50 }, maestros: 26, especialistasPct: 60, relatos: 25, saberInstitucional: 5, diasSinHambre: 45,
    },
    salida: true,
    ...pasosFuturos().polvora_imprenta,
  },
  ...ERAS_DEF_7_9,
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

/**
 * Eras jugables: las crisis del paso a las eras 4 a 9, armadas (plantillas, modificadores, etapa y gravedad) desde sus
 * datos: las de 4 a 6 al final de este archivo y las de 7 a 9 en eras-industria.ts. El número es el índice en `ERAS`
 * de la era a la que se va (el `eras` de la plantilla: la era del director durante esa transición).
 */
const C_MAS = [armarCrisis(CRISIS_HIERRO(), 3), armarCrisis(CRISIS_GREMIOS(), 4), armarCrisis(CRISIS_POLVORA(), 5), ...CRISIS_7_9];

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
  // Eras jugables: las de las crisis de las eras 4 a 9 (cada opción dice lo suyo en su dato).
  ...C_MAS.flatMap((c) => c.modificadores),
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
  // Eras jugables: las de las eras 4 a 9.
  ...Object.assign({}, ...C_MAS.map((c) => c.etapas)),
};

/** Eras jugables: cuánto aprieta cada crisis de las eras 4 a 9 (lo lee `crisisSeverity` de src/core/eras/index.ts). */
export const CRISIS_GRAVEDAD: Readonly<Record<string, (r: RawState, g: MetasEra) => number>> = Object.assign({}, ...C_MAS.map((c) => c.gravedad));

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
    sinFuego: {
      texto: "Ahora hay quien talla, cava o cuida la casa todo el día y no sale a buscar comida. Los que sí salen dicen que cargan con bocas ajenas.",
    },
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
    sinFuego: {
      texto: "{a.nombre} reúne a los mayores: dicen que el clan siempre anduvo, cazó y contó sus relatos, y que quedarse quietos lo va a ablandar.",
    },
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
  // Eras jugables (2026-12-25): las del paso a las eras 4 a 9 (datos en este archivo y en eras-industria.ts).
  ...C_MAS.flatMap((c) => c.plantillas),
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
export const PASOS_FUTUROS: Readonly<Record<EraFutura, PasoDeEra>> = pasosFuturos();
/** Como función (eras jugables): `ERAS_DEF`, más arriba, la llama al cargarse el módulo. */
function pasosFuturos(): Record<EraFutura, PasoDeEra> {
  return {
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
}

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
  // Eras jugables: lo que rompen las formas de las eras 4 a 9.
  ...CAOS_MAS(),
};

/** Eras jugables: lo que rompe cada forma de las eras 4 a 9, con quién se va (lo lee `quienesCaos` de eras/index.ts). */
function CAOS_MAS(): Record<string, CaosDef> {
  return { ...CAOS_ERAS_4_6(), ...CAOS_7_9 };
}
export const CAOS_QUIEN: Readonly<Record<string, ActorCrisis>> = Object.fromEntries(Object.entries(CAOS_MAS()).map(([k, v]) => [k, v.quien]));

// ---------------------------------------------------------------------------------------------
// Eras jugables (2026-12-25, rama `eras-jugables`): las crisis del paso a las eras 4 a 6 y lo que rompe cada forma.
// Como funciones (no constantes): `C_MAS`, más arriba, las arma al cargarse el módulo. Formato en eras-crisis.ts.
// ---------------------------------------------------------------------------------------------

/** Las del paso al Hierro (las ponen las formas Reino y Liga de `PASOS_FUTUROS.hierro_reinos`). */
function CRISIS_HIERRO(): CrisisDef[] {
  return [
    {
      id: "era4_crisis_tributo",
      etapa: 1,
      actor: { elegir: "mas_habil", oficio: "social" },
      titulo: "El tributo de las hijas",
      texto: "La ciudad que manda pide a las otras su parte de grano y de hierro. {a.nombre}, que lleva las cuentas, dice que las hijas pagan tarde y de mala gana.",
      causa: "Se eligió el reino: una ciudad manda y las demás le deben tributo.",
      cronica: "Las ciudades hijas pagaron su primer tributo, y lo pagaron de mala gana.",
      opciones: [
        { texto: "Cobrar todo, a tiempo", bandera: "era4_cobra", dias: 25, mods: [["energia", 8, "el tributo llega entero"], ["estabilidad", -8, "las hijas pagan con rabia"]], resultado: "El grano llega a tiempo. En las hijas se habla mal de la ciudad que manda.", cronica: "Se cobró todo el tributo a tiempo y las hijas hablaron mal de la ciudad que mandaba." },
        { texto: "Perdonar la mitad este año", bandera: "era4_perdona", dias: 25, mods: [["energia", -6, "medio tributo"], ["estabilidad", 6, "las hijas agradecen"]], resultado: "Llega la mitad. Las hijas lo recuerdan y pagan sin quejarse.", cronica: "Se perdonó la mitad del tributo y las hijas lo agradecieron." },
        { texto: "Que paguen en gente, no en grano", bandera: "era4_paga_gente", dias: 25, mods: [["poblacion", 6, "vienen brazos de las hijas"], ["instituciones", -4, "el tributo sin cuenta"]], mas: [{ tipo: "tension", cambio: 3 }], resultado: "Vienen jóvenes de las hijas a trabajar un tiempo. Algunos no querían venir.", cronica: "Las hijas pagaron con brazos: vinieron jóvenes a trabajar, y no todos de buena gana." },
      ],
      grave: (r, g) => lim(15 + faltaComida(r, g, 25) + Math.min(20, (r.pueblo?.ciudades ?? 0) * 5)),
    },
    {
      id: "era4_crisis_hija",
      etapa: 2,
      actor: { elegir: "mas_joven" },
      titulo: "La hija que no se arrodilla",
      texto: "Una ciudad hija dice que no es vasalla de nadie. {a.nombre} trae su mensaje: quieren su propio consejo y no pagar más que los demás.",
      causa: "En un reino una ciudad manda, y las hijas que crecen lo sienten como un yugo.",
      cronica: "Una ciudad hija dijo que no se arrodillaba ante nadie.",
      opciones: [
        { texto: "Darle su consejo", bandera: "era4_hija_consejo", dias: 30, mods: [["instituciones", 6, "cada ciudad con su consejo"], ["energia", -4, "menos tributo de la hija"]], resultado: "La hija tiene su consejo. Paga menos, pero ya no grita.", cronica: "A la hija díscola se le dio su propio consejo y dejó de gritar." },
        { texto: "Mandar a la guardia", bandera: "era4_hija_guardia", dias: 30, mods: [["instituciones", 8, "la ciudad que manda, manda"], ["estabilidad", -10, "guardias en la hija"]], mas: [{ tipo: "tension", cambio: 6 }], resultado: "La guardia llega a la hija. Callan, pero no olvidan.", cronica: "La guardia fue a la ciudad hija; callaron, pero no lo olvidaron." },
        { texto: "Casar a sus hijos con los nuestros", bandera: "era4_hija_bodas", dias: 30, mods: [["estabilidad", 6, "bodas entre ciudades"], ["poblacion", -4, "se van a la hija"]], resultado: "Hay bodas entre las dos ciudades. Algunos de aquí se van a vivir allá.", cronica: "Se casaron hijos de las dos ciudades y algunos se fueron a vivir a la hija." },
      ],
      grave: (r) => lim(10 + Math.min(30, (r.pueblo?.ciudades ?? 0) * 8) + Math.min(15, Math.floor(r.adults / 10))),
    },
    {
      id: "era4_crisis_bronce",
      etapa: 3,
      actor: { elegir: "mas_habil", oficio: "artesania" },
      titulo: "El bronce ya no vale",
      texto: "Con el hierro de todos, nadie quiere pagar por una hoja de bronce. {a.nombre}, el mejor broncista, dice que su oficio se muere y que los suyos no tienen qué hacer.",
      causa: "El hierro se hace sin estaño y en cualquier casa: el bronce deja de ser prestigio.",
      cronica: "Los broncistas vieron que su oficio ya no valía lo que antes.",
      opciones: [
        { texto: "Que aprendan el hierro", bandera: "era4_broncistas_hierro", dias: 25, mods: [["conocimiento", 6, "los broncistas aprenden el hierro"], ["estabilidad", -4, "el orgullo herido"]], mas: [{ tipo: "pausa", a: "a", dias: 6, motivo: "Aprende a martillar el hierro" }], resultado: "{a.nombre} se pone delante del yunque como un aprendiz. Le cuesta.", cronica: "{a.nombre} aprendió el hierro como un aprendiz, y le costó." },
        { texto: "El bronce para los ritos", bandera: "era4_bronce_rito", dias: 30, mods: [["instituciones", 6, "el bronce de los ritos"], ["energia", -4, "metal para el templo"]], resultado: "El bronce queda para las campanas y los altares. Los broncistas tienen trabajo, poco.", cronica: "El bronce quedó para las campanas y los altares." },
        { texto: "Que se las arreglen", bandera: "era4_broncistas_solos", dias: 25, mods: [["estabilidad", -8, "broncistas sin oficio"], ["energia", 4, "nadie pierde tiempo en el bronce"]], mas: [{ tipo: "animo", a: "a", etiqueta: "Su oficio ya no vale nada", valor: -8, dias: 10 }], resultado: "{a.nombre} guarda sus moldes en un rincón y no vuelve a hablar del bronce.", cronica: "{a.nombre} guardó sus moldes en un rincón y nadie le pidió más bronce." },
      ],
      grave: (r) => lim(15 + Math.min(30, r.specialists * 2) + Math.min(10, r.elders * 2)),
    },
    {
      id: "era4_crisis_voto",
      etapa: 1,
      actor: { elegir: "mas_habil", oficio: "social" },
      titulo: "Un voto por ciudad",
      texto: "En la junta de la liga, la ciudad más rica pide que su voto valga el doble. {a.nombre}, que habla por nosotros, dice que si no se lo dan se irá de la liga.",
      causa: "Se eligió la liga: ciudades iguales, y la más rica no se siente igual.",
      cronica: "La ciudad más rica de la liga pidió que su voto valiera el doble.",
      opciones: [
        { texto: "Un voto por ciudad, siempre", bandera: "era4_voto_igual", dias: 25, mods: [["estabilidad", 6, "todas votan igual"], ["energia", -6, "la rica comercia menos"]], resultado: "La rica se queda, pero manda menos grano a la junta.", cronica: "Se sostuvo un voto por ciudad y la rica mandó menos grano a la junta." },
        { texto: "Que valga por lo que paga", bandera: "era4_voto_rico", dias: 25, mods: [["energia", 6, "la rica pone más"], ["estabilidad", -8, "las pobres se sienten de menos"]], resultado: "La rica vota doble y paga doble. Las pequeñas murmuran.", cronica: "El voto pasó a valer por lo que cada ciudad pagaba, y las pequeñas murmuraron." },
        { texto: "Turnarse para presidir", bandera: "era4_voto_turno", dias: 30, mods: [["instituciones", 8, "la junta se turna"], ["conocimiento", -4, "cada año otra mano"]], resultado: "Cada año preside otra ciudad. Lo que una empieza, la otra lo deja.", cronica: "Las ciudades se turnaron para presidir la junta de la liga." },
      ],
      grave: (r) => lim(15 + Math.min(30, (r.pueblo?.ciudades ?? 0) * 7)),
    },
    {
      id: "era4_crisis_camino",
      etapa: 2,
      actor: { elegir: "mas_habil", oficio: "construccion" },
      titulo: "El camino de todos",
      texto: "La liga quiere un camino de túnel entre las ciudades, pero ninguna quiere poner la gente. {a.nombre}, que sabe trazar, dice que sin camino la liga es de palabra.",
      causa: "En la liga todo se decide entre todos, y lo de todos tarda.",
      cronica: "La liga discutió quién ponía la gente para el camino de túnel.",
      opciones: [
        { texto: "Lo ponemos nosotros", bandera: "era4_camino_nuestro", dias: 25, mods: [["instituciones", 6, "el camino es obra nuestra"], ["energia", -8, "brazos al camino"]], mas: [{ tipo: "recurso", recurso: "piedra", cantidad: -10 }], resultado: "Nuestra gente cava el túnel. Las otras ciudades lo usan sin dar las gracias.", cronica: "Nuestra gente cavó el camino de túnel y las otras ciudades lo usaron." },
        { texto: "Cada ciudad su tramo", bandera: "era4_camino_tramos", dias: 30, mods: [["instituciones", 4, "cada una su tramo"], ["estabilidad", -4, "tramos a medio hacer"]], resultado: "Cada ciudad cava lo suyo. Hay tramos buenos y tramos que se caen.", cronica: "Cada ciudad cavó su tramo del camino, unos buenos y otros que se cayeron." },
        { texto: "Sin camino, por ahora", bandera: "era4_sin_camino", dias: 25, mods: [["energia", 4, "nadie se va a cavar"], ["instituciones", -6, "la liga, de palabra"]], resultado: "No se cava nada. Las caravanas siguen tardando lo de siempre.", cronica: "La liga no cavó su camino y las caravanas siguieron tardando." },
      ],
      grave: (r) => lim(15 + Math.min(20, (r.pueblo?.ciudades ?? 0) * 5) + (r.free < 3 ? 10 : 0)),
    },
  ];
}

/** Las del paso a los Gremios (formas cerrados, abiertos y señorío de `PASOS_FUTUROS.gremios`). */
function CRISIS_GREMIOS(): CrisisDef[] {
  return [
    {
      id: "era5_crisis_secreto",
      etapa: 1,
      actor: { elegir: "mas_habil", oficio: "artesania" },
      titulo: "El secreto del gremio",
      texto: "El gremio no quiere enseñar su temple a nadie de afuera. {a.nombre}, maestro del gremio, dice que el secreto es lo único que los hace distintos.",
      causa: "Se eligieron los gremios cerrados: los maestros guardan su secreto.",
      cronica: "El gremio se negó a enseñar su secreto a los de afuera.",
      opciones: [
        { texto: "Respetar el secreto", bandera: "era5_secreto_guardado", dias: 30, mods: [["instituciones", 8, "el gremio guarda lo suyo"], ["conocimiento", -6, "el saber en pocas manos"]], resultado: "El secreto queda en el gremio. Si sus maestros mueren, se pierde con ellos.", cronica: "El secreto quedó en el gremio, en pocas manos." },
        { texto: "Que lo escriban en el archivo", bandera: "era5_secreto_escrito", dias: 30, mods: [["conocimiento", 6, "el secreto, escrito"], ["estabilidad", -6, "el gremio, ofendido"]], resultado: "{a.nombre} lo escribe de mala gana. Queda en una tablilla bajo llave.", cronica: "{a.nombre} escribió el secreto en una tablilla, de mala gana." },
        { texto: "Un aprendiz de afuera por año", bandera: "era5_secreto_aprendiz", dias: 30, mods: [["conocimiento", 4, "un aprendiz de afuera"], ["instituciones", 2, "el gremio pone la regla"]], resultado: "El gremio acepta un aprendiz de afuera por año, elegido por ellos.", cronica: "El gremio aceptó un aprendiz de afuera por año, elegido por sus maestros." },
      ],
      grave: (r) => lim(15 + Math.min(30, r.fragile * 10) + Math.min(10, r.specialists)),
    },
    {
      id: "era5_crisis_maestro",
      etapa: 2,
      actor: { elegir: "mas_viejo" },
      titulo: "La pieza del maestro",
      texto: "{a.nombre} presentó su pieza para ser maestro y el gremio dice que no alcanza. Los suyos dicen que es la mejor que se vio en años y que la rechazan por envidia.",
      causa: "Con el gremio, ser maestro lo decide la mesa del oficio, no el pueblo.",
      cronica: "La mesa del oficio rechazó la pieza de {a.nombre} y los suyos lo tomaron como envidia.",
      opciones: [
        { texto: "Lo que diga la mesa", bandera: "era5_mesa_manda", dias: 25, mods: [["instituciones", 6, "la mesa del oficio decide"], ["estabilidad", -6, "un rechazo que duele"]], mas: [{ tipo: "animo", a: "a", etiqueta: "Le rechazaron la pieza", valor: -8, dias: 10 }], resultado: "{a.nombre} vuelve a su banco sin el título. Lo intentará otra vez, dice.", cronica: "{a.nombre} volvió a su banco sin el título de maestro." },
        { texto: "Que lo juzgue el pueblo", bandera: "era5_pueblo_juzga", dias: 25, mods: [["estabilidad", 6, "el pueblo juzga la pieza"], ["instituciones", -6, "la mesa desautorizada"]], resultado: "La pieza se expone en la plaza y el pueblo la aplaude. La mesa se ofende.", cronica: "La pieza se expuso en la plaza, el pueblo la aplaudió y la mesa se ofendió." },
        { texto: "Otra prueba, más dura", bandera: "era5_otra_prueba", dias: 30, mods: [["conocimiento", 6, "la vara del maestro, alta"], ["energia", -4, "material para pruebas"]], mas: [{ tipo: "pausa", a: "a", dias: 6, motivo: "Prepara otra pieza de prueba" }], resultado: "{a.nombre} se encierra a hacer otra pieza. Esta vez nadie podrá decir que no.", cronica: "{a.nombre} hizo otra pieza de prueba, más dura que la primera." },
      ],
      grave: (r) => lim(15 + Math.min(30, r.specialists * 2)),
    },
    {
      id: "era5_crisis_monte",
      etapa: 3,
      actor: { elegir: "mas_habil", oficio: "agricultura" },
      titulo: "El monte ya no alcanza",
      texto: "Los hornos se comen el bosque más rápido de lo que crece. {a.nombre}, que cuida el monte, dice que en pocos años no habrá leña para nadie.",
      causa: "Los hornos que no duermen comen leña día y noche: el monte se ralea.",
      cronica: "La colonia vio que sus hornos se comían el monte más rápido de lo que crecía.",
      opciones: [
        { texto: "Monte por turnos, sin excepción", bandera: "era5_turnos", dias: 30, mods: [["estabilidad", 4, "el monte se cuida"], ["energia", -8, "menos leña por ahora"]], resultado: "Se corta solo la parcela de turno. Los hornos trabajan a medias un tiempo.", cronica: "Se cortó solo la parcela de turno y los hornos trabajaron a medias." },
        { texto: "Traer leña de afuera", bandera: "era5_lena_afuera", dias: 25, mods: [["energia", 6, "leña de otras tierras"], ["instituciones", -4, "dependemos del trato"]], mas: [{ tipo: "recurso", recurso: "comida", cantidad: -15 }], resultado: "La leña llega en carros de otras tierras, a cambio de grano.", cronica: "La leña llegó en carros de otras tierras, pagada con grano." },
        { texto: "Que los hornos no paren", bandera: "era5_hornos_siguen", dias: 25, mods: [["energia", 8, "los hornos no paran"], ["estabilidad", -10, "el monte pelado"]], resultado: "Los hornos siguen. Donde había bosque quedan tocones.", cronica: "Los hornos siguieron y donde había bosque quedaron tocones." },
      ],
      grave: (r, g) => lim(15 + Math.max(0, 20 - Math.floor((r.fuel * 20) / Math.max(1, r.pop * g.combustiblePorEnano)))),
    },
    {
      id: "era5_crisis_huelga",
      etapa: 1,
      actor: { elegir: "mas_habil", oficio: "artesania" },
      titulo: "Los maestros paran",
      texto: "Con los gremios abiertos cualquiera aprende ayudando, y los maestros dicen que así su oficio no vale nada. {a.nombre} anuncia que paran los talleres.",
      causa: "Se eligieron los gremios abiertos: aprende quien ayuda, y los maestros pierden su orgullo.",
      cronica: "Los maestros pararon los talleres porque cualquiera aprendía su oficio.",
      opciones: [
        { texto: "Pagarles más", bandera: "era5_paga_maestros", dias: 25, mods: [["instituciones", 4, "los maestros, mejor pagados"], ["energia", -8, "raciones para los maestros"]], mas: [{ tipo: "recurso", recurso: "comida", cantidad: -15 }], resultado: "Los maestros vuelven con ración doble. Los aprendices miran.", cronica: "Los maestros volvieron a los talleres con ración doble." },
        { texto: "Un título para los mejores", bandera: "era5_titulo", dias: 30, mods: [["instituciones", 6, "el título del maestro"], ["conocimiento", -4, "se enseña menos"]], resultado: "Los mejores llevan un título y una marca. Enseñan un poco menos.", cronica: "Los mejores maestros recibieron un título y una marca propia." },
        { texto: "Que paren: aprenderemos solos", bandera: "era5_sin_maestros", dias: 25, mods: [["conocimiento", -8, "los talleres sin maestro"], ["estabilidad", -4, "talleres vacíos"]], mas: [{ tipo: "tension", cambio: 5 }], resultado: "Los talleres siguen con los que quedan. Sale peor, pero sale.", cronica: "Los talleres siguieron sin sus maestros: salió peor, pero salió." },
      ],
      grave: (r) => lim(15 + Math.min(30, r.specialists * 2)),
    },
    {
      id: "era5_crisis_tributo",
      etapa: 1,
      actor: { elegir: "mas_habil", oficio: "social" },
      titulo: "Lo que pide el señor",
      texto: "El señor pide a cada gremio una parte de lo que hace. {a.nombre}, que habla por los talleres, dice que con lo que queda no les alcanza para el material.",
      causa: "Se eligió el señorío: el señor manda y los gremios pagan.",
      cronica: "El señor pidió a cada gremio una parte de lo que hacía.",
      opciones: [
        { texto: "Pagar lo que pide", bandera: "era5_pagan_senor", dias: 25, mods: [["instituciones", 8, "el señor recibe lo suyo"], ["estabilidad", -6, "los talleres ahogados"]], resultado: "Los gremios pagan. Hacen menos, y más barato.", cronica: "Los gremios pagaron lo que pedía el señor e hicieron menos." },
        { texto: "Pagar en obras, no en piezas", bandera: "era5_obras_senor", dias: 25, mods: [["instituciones", 4, "obras para el señor"], ["energia", -4, "manos en las obras"]], mas: [{ tipo: "recurso", recurso: "piedra", cantidad: -10 }], resultado: "Los gremios levantan una obra para el señor en vez de darle piezas.", cronica: "Los gremios levantaron una obra para el señor en lugar de darle piezas." },
        { texto: "Rebajar el tributo", bandera: "era5_rebaja", dias: 25, mods: [["estabilidad", 6, "el tributo rebajado"], ["instituciones", -6, "el señor, burlado"]], mas: [{ tipo: "tension", cambio: 4 }], resultado: "El señor acepta menos, pero se lo anota.", cronica: "El señor aceptó menos tributo, y se lo anotó." },
      ],
      grave: (r, g) => lim(15 + faltaComida(r, g, 20) + Math.min(15, r.specialists)),
    },
    {
      id: "era5_crisis_revuelta",
      etapa: 2,
      actor: { elegir: "mas_joven" },
      titulo: "Los talleres se alzan",
      texto: "Los aprendices de los talleres cierran la calle del señor. {a.nombre} grita que trabajan para que otro coma y que no vuelven sin una voz en el consejo.",
      causa: "En el señorío los talleres pagan y no deciden: la rabia se junta.",
      cronica: "Los aprendices cerraron la calle del señor y pidieron una voz en el consejo.",
      opciones: [
        { texto: "Darles una voz", bandera: "era5_voz_talleres", dias: 30, mods: [["estabilidad", 8, "los talleres tienen voz"], ["instituciones", -6, "el señor manda menos"]], resultado: "Un maestro de los talleres se sienta en el consejo. El señor lo mira de reojo.", cronica: "Un maestro de los talleres se sentó en el consejo del señor." },
        { texto: "La guardia despeja la calle", bandera: "era5_guardia_calle", dias: 30, mods: [["instituciones", 6, "el orden del señor"], ["estabilidad", -12, "la calle despejada a palos"]], mas: [{ tipo: "herida", a: "a", gravedad: "leve" }], resultado: "La guardia despeja la calle. {a.nombre} vuelve a casa con un golpe en la cabeza.", cronica: "La guardia despejó la calle y {a.nombre} volvió a casa golpeado." },
        { texto: "Prometer y esperar", bandera: "era5_promesa", dias: 25, mods: [["estabilidad", 4, "una promesa"], ["instituciones", -4, "nadie cree al señor"]], mas: [{ tipo: "tension", cambio: 4 }], resultado: "Se promete una voz para el año que viene. Los aprendices vuelven, desconfiados.", cronica: "Se les prometió una voz para el año siguiente y volvieron desconfiados." },
      ],
      grave: (r) => lim(10 + Math.min(30, Math.max(0, -r.mood) * 2) + Math.min(15, r.crisis * 5)),
    },
  ];
}

/** Las del paso a la Pólvora (formas imprenta libre, del templo o del señor, y solo copistas de `PASOS_FUTUROS.polvora_imprenta`). */
function CRISIS_POLVORA(): CrisisDef[] {
  return [
    {
      id: "era6_crisis_hoja",
      etapa: 1,
      actor: { elegir: "mas_habil", oficio: "social" },
      titulo: "La hoja contra el que manda",
      texto: "Aparece pegada en las paredes una hoja que se burla de quien gobierna. {a.nombre} la trae arrancada y pregunta qué se hace con quien la imprimió.",
      causa: "Se eligió la imprenta libre: todo se dice, también contra el que manda.",
      cronica: "Una hoja impresa se burló de quien gobernaba, pegada en todas las paredes.",
      opciones: [
        { texto: "Que se diga: es libre", bandera: "era6_hoja_libre", dias: 25, mods: [["conocimiento", 6, "se lee de todo"], ["instituciones", -6, "el que manda, burlado"]], resultado: "La hoja sigue en las paredes. Al que manda le cuesta más que lo obedezcan.", cronica: "La hoja siguió en las paredes y al que mandaba le costó más que lo obedecieran." },
        { texto: "Responder con otra hoja", bandera: "era6_hoja_responde", dias: 25, mods: [["instituciones", 4, "el que manda responde"], ["energia", -4, "papel para responder"]], resultado: "El que manda imprime su respuesta. La gente lee las dos y discute.", cronica: "El que mandaba imprimió su respuesta y la gente leyó las dos." },
        { texto: "Buscar al que la imprimió", bandera: "era6_hoja_busca", dias: 25, mods: [["instituciones", 6, "nadie se burla del que manda"], ["estabilidad", -8, "se busca al impresor"]], mas: [{ tipo: "tension", cambio: 5 }], resultado: "Se busca al impresor casa por casa. Nadie dice nada.", cronica: "Se buscó al impresor casa por casa y nadie dijo nada." },
      ],
      grave: (r) => lim(15 + Math.min(30, r.stories) + Math.min(10, r.crisis * 3)),
    },
    {
      id: "era6_crisis_copistas",
      etapa: 2,
      actor: { elegir: "mas_viejo" },
      titulo: "Los copistas sin pan",
      texto: "Con la prensa, los copistas ya no tienen qué copiar. {a.nombre}, que copió tablillas toda la vida, pide que se le dé otro trabajo o una ración.",
      causa: "La prensa hace en un día lo que un copista en un año.",
      cronica: "Los copistas se quedaron sin qué copiar cuando llegó la prensa.",
      opciones: [
        { texto: "Que enseñen a leer", bandera: "era6_copistas_ensenan", dias: 30, mods: [["conocimiento", 6, "los copistas enseñan a leer"], ["energia", -4, "raciones para maestros"]], resultado: "Los copistas enseñan a leer a los niños. Les cuesta, pero tienen pan.", cronica: "Los copistas enseñaron a leer a los niños y tuvieron su pan." },
        { texto: "Una ración por lo que hicieron", bandera: "era6_copistas_racion", dias: 25, mods: [["estabilidad", 6, "nadie queda sin pan"], ["energia", -6, "raciones sin trabajo"]], mas: [{ tipo: "recurso", recurso: "comida", cantidad: -10 }], resultado: "Los copistas reciben su ración. Algunos dicen que es caridad.", cronica: "Los copistas recibieron una ración por lo que habían hecho." },
        { texto: "Que busquen otro oficio", bandera: "era6_copistas_solos", dias: 25, mods: [["estabilidad", -8, "copistas sin pan"], ["energia", 4, "nadie mantiene a nadie"]], mas: [{ tipo: "animo", a: "a", etiqueta: "Su oficio ya no sirve", valor: -8, dias: 10 }], resultado: "{a.nombre} deja sus plumas en un cajón y va a ver si sirve para otra cosa.", cronica: "{a.nombre} dejó sus plumas en un cajón y buscó otro oficio." },
      ],
      grave: (r) => lim(15 + Math.min(30, r.elders * 6)),
    },
    {
      id: "era6_crisis_errata",
      etapa: 3,
      actor: { elegir: "mas_habil", oficio: "artesania" },
      titulo: "La errata",
      texto: "Mil hojas salieron con un error: la dosis del remedio dice diez donde debía decir uno. {a.nombre}, el impresor, lo vio tarde y las hojas ya corren por la ciudad.",
      causa: "Lo impreso llega a todos a la vez, y su error también.",
      cronica: "Mil hojas salieron con un error en la dosis de un remedio.",
      opciones: [
        { texto: "Recogerlas casa por casa", bandera: "era6_errata_recoge", dias: 20, mods: [["estabilidad", 4, "las hojas malas, recogidas"], ["energia", -6, "días recogiendo hojas"]], resultado: "Se recogen casa por casa. Algunas no aparecen.", cronica: "Se recogieron las hojas malas casa por casa, y algunas no aparecieron." },
        { texto: "Imprimir la corrección", bandera: "era6_errata_corrige", dias: 20, mods: [["conocimiento", 4, "la corrección impresa"], ["instituciones", -4, "lo impreso puede mentir"]], resultado: "Sale una hoja que corrige la otra. Ahora nadie sabe cuál creer.", cronica: "Salió una hoja que corregía la otra, y no todos supieron cuál creer." },
        { texto: "Que el impresor responda", bandera: "era6_errata_castigo", dias: 25, mods: [["instituciones", 6, "el impresor responde"], ["conocimiento", -6, "la prensa con miedo"]], mas: [{ tipo: "animo", a: "a", etiqueta: "Lo culparon de la errata", valor: -10, dias: 10 }], resultado: "{a.nombre} paga la errata. Los demás impresores miran cada letra tres veces.", cronica: "{a.nombre} pagó la errata y los impresores miraron cada letra tres veces." },
      ],
      grave: (r) => lim(15 + Math.min(20, r.specialists) + Math.min(15, r.fragile * 5)),
    },
    {
      id: "era6_crisis_prohibido",
      etapa: 1,
      actor: { elegir: "mas_joven" },
      titulo: "El libro prohibido",
      texto: "Circula un libro que no aprobó nadie. {a.nombre} lo tiene escondido bajo la cama y lo presta de noche. Dicen que enseña lo que el templo calla.",
      causa: "Se eligió la imprenta del templo o del señor: lo que no se aprueba circula igual.",
      cronica: "Circuló de noche un libro que nadie había aprobado.",
      opciones: [
        { texto: "Quemar los que aparezcan", bandera: "era6_quema", dias: 25, mods: [["instituciones", 6, "lo aprobado manda"], ["conocimiento", -8, "libros quemados"]], resultado: "Se queman los que aparecen. Los que no aparecen se leen con más ganas.", cronica: "Se quemaron los libros prohibidos que aparecieron; los otros se leyeron con más ganas." },
        { texto: "Aprobarlo, con cambios", bandera: "era6_aprobado", dias: 25, mods: [["conocimiento", 4, "el libro, aprobado"], ["instituciones", -4, "el censor cede"]], resultado: "El libro sale aprobado, sin sus páginas más duras.", cronica: "El libro salió aprobado, sin sus páginas más duras." },
        { texto: "Mirar para otro lado", bandera: "era6_otro_lado", dias: 25, mods: [["estabilidad", 4, "nadie busca libros"], ["instituciones", -6, "la censura, de palabra"]], resultado: "Nadie busca el libro. Todos saben que nadie lo busca.", cronica: "Nadie buscó el libro, y todos supieron que nadie lo buscaba." },
      ],
      grave: (r) => lim(15 + Math.min(30, r.stories)),
    },
    {
      id: "era6_crisis_lento",
      etapa: 1,
      actor: { elegir: "mas_habil", oficio: "social" },
      titulo: "Lo nuevo llega tarde",
      texto: "Una ciudad vecina ya tiene libros de todo y nosotros seguimos copiando a mano. {a.nombre} dice que los jóvenes se van a leer allá.",
      causa: "Se eligió quedarse con los copistas: el saber sigue en los maestros y lo nuevo tarda.",
      cronica: "Los jóvenes miraron los libros de la ciudad vecina mientras aquí se copiaba a mano.",
      opciones: [
        { texto: "Comprar sus libros", bandera: "era6_compra_libros", dias: 25, mods: [["conocimiento", 6, "libros de afuera"], ["energia", -6, "lo que cuestan"]], mas: [{ tipo: "recurso", recurso: "comida", cantidad: -10 }], resultado: "Llegan libros de la vecina, caros. Los copistas los copian.", cronica: "Llegaron libros de la ciudad vecina, caros, y los copistas los copiaron." },
        { texto: "Más copistas", bandera: "era6_mas_copistas", dias: 30, mods: [["instituciones", 4, "más copistas"], ["energia", -4, "manos en la copia"]], resultado: "Más manos copian. Lo nuevo sigue llegando tarde, pero llega.", cronica: "Más manos se pusieron a copiar, y lo nuevo llegó tarde pero llegó." },
        { texto: "Que se vayan si quieren", bandera: "era6_se_van", dias: 25, mods: [["poblacion", -6, "jóvenes que se van a leer"], ["estabilidad", 4, "la costumbre se queda"]], resultado: "Algunos jóvenes se van a leer a la vecina. Los viejos asienten.", cronica: "Algunos jóvenes se fueron a leer a la ciudad vecina." },
      ],
      grave: (r) => lim(15 + Math.min(30, Math.floor(r.adults / 5))),
    },
    {
      id: "era6_crisis_vecino",
      etapa: 2,
      actor: { elegir: "mas_habil", oficio: "combate" },
      titulo: "El vecino imprime",
      texto: "El clan vecino imprime hojas que dicen que somos atrasados y que nuestras ciudades le deberían pagar. {a.nombre} dice que las leen hasta en nuestras calles.",
      causa: "Quien no imprime deja que otro cuente su historia.",
      cronica: "El clan vecino imprimió hojas que decían que éramos atrasados.",
      opciones: [
        { texto: "Contestar a mano", bandera: "era6_contesta", dias: 25, mods: [["instituciones", 4, "contestamos como podemos"], ["energia", -4, "copistas contestando"]], resultado: "Se contesta con copias a mano. Llegan a pocos.", cronica: "Se contestó con copias a mano, que llegaron a pocos." },
        { texto: "Prohibir sus hojas", bandera: "era6_prohibe_vecino", dias: 25, mods: [["instituciones", 6, "sus hojas, prohibidas"], ["estabilidad", -6, "se esconden hojas"]], mas: [{ tipo: "tension", cambio: 4 }], resultado: "Sus hojas se prohíben. Se leen escondidas.", cronica: "Las hojas del vecino se prohibieron y se leyeron escondidas." },
        { texto: "Ignorarlas", bandera: "era6_ignora", dias: 25, mods: [["estabilidad", -4, "dudas de lo propio"], ["energia", 2, "nadie pierde tiempo"]], resultado: "Nadie contesta. Algunos empiezan a creerles.", cronica: "Nadie contestó las hojas del vecino y algunos empezaron a creerles." },
      ],
      grave: (r) => lim(15 + Math.min(20, r.stories) + Math.min(15, r.recentDeaths * 5)),
    },
    {
      id: "era6_crisis_saber",
      etapa: 3,
      actor: { elegir: "mas_viejo" },
      titulo: "El maestro que se apaga",
      texto: "{a.nombre} es el único que sabe lo que sabe, y está viejo. Sin libros, lo suyo se va con él.",
      causa: "Con solo copistas el saber sigue en los maestros, y los maestros mueren.",
      cronica: "La colonia vio que lo que sabía {a.nombre} se iría con él.",
      opciones: [
        { texto: "Que dicte todo a un copista", bandera: "era6_dicta", dias: 30, mods: [["conocimiento", 8, "el maestro dicta"], ["energia", -4, "días de dictado"]], mas: [{ tipo: "pausa", a: "a", dias: 6, motivo: "Dicta lo que sabe a un copista" }], resultado: "{a.nombre} dicta lo que sabe durante días. Queda escrito, a mano.", cronica: "{a.nombre} dictó lo que sabía durante días y quedó escrito a mano." },
        { texto: "Dos aprendices a su lado", bandera: "era6_dos_aprendices", dias: 30, mods: [["conocimiento", 6, "dos aprendices"], ["energia", -4, "manos que aprenden"]], resultado: "Dos jóvenes siguen a {a.nombre} a todas partes.", cronica: "Dos jóvenes siguieron a {a.nombre} a todas partes para aprender." },
        { texto: "Lo que se pierda, se pierde", bandera: "era6_se_pierde", dias: 25, mods: [["conocimiento", -8, "el saber se apaga"], ["estabilidad", 4, "se respeta su descanso"]], resultado: "Se deja descansar a {a.nombre}. Lo que sabe, lo sabe solo.", cronica: "Se dejó descansar a {a.nombre}, y lo que sabía lo siguió sabiendo solo." },
      ],
      grave: (r) => (r.fragile > 0 ? lim(15 + r.fragile * 15) : 5),
    },
  ];
}

/** Lo que rompe cada forma de las eras 4 a 6 a mitad del paso (texto de `CAOS_TX` y quién se va). */
function CAOS_ERAS_4_6(): Record<string, CaosDef> {
  return {
    hija_rebelde: {
      aviso: (n) => `${n} dice que la ciudad que manda los trata como siervos y que, si sigue así, se irá a otra tierra.`,
      titulo: "Se fue el de la hija",
      texto: (n, clan) => `${n} no quiso ser vasallo de nadie y se fue a vivir con ${clan}.`,
      causa: "Se eligió el reino: las ciudades hijas sienten el yugo.",
      quien: { elegir: "mas_joven" },
    },
    rica_pide: {
      aviso: (n) => `${n}, que trata con la ciudad más rica, dice que allá le dan más voto y que se irá con ellos.`,
      titulo: "El tratante se fue",
      texto: (n, clan) => `${n} se cansó de las juntas y se fue a tratar con ${clan}.`,
      causa: "Se eligió la liga: la ciudad más rica pide más voto y se lleva a los suyos.",
      quien: { elegir: "mas_habil", oficio: "social" },
    },
    secreto_perdido: {
      aviso: (n) => `${n} dice que el gremio no le enseña nada y que, si sigue así, se irá a aprender a otra parte.`,
      titulo: "El aprendiz se fue",
      texto: (n, clan) => `${n} se cansó de esperar que el gremio le enseñara y se fue con ${clan}.`,
      causa: "Se eligieron los gremios cerrados: el aprendiz que no entra se va.",
      quien: { elegir: "mas_joven" },
    },
    huelga: {
      aviso: (n) => `${n} dice que si cualquiera aprende su oficio, se irá a donde lo respeten.`,
      titulo: "El maestro se fue",
      texto: (n, clan) => `${n} no quiso enseñar a cualquiera y se fue a trabajar con ${clan}.`,
      causa: "Se eligieron los gremios abiertos: los maestros pierden su orgullo.",
      quien: { elegir: "mas_habil", oficio: "artesania" },
    },
    revuelta_talleres: {
      aviso: (n) => `${n} dice que trabaja para que el señor coma y que, si sigue así, se irá.`,
      titulo: "El del taller se fue",
      texto: (n, clan) => `${n} se cansó de pagarle al señor y se fue a vivir con ${clan}.`,
      causa: "Se eligió el señorío: los talleres pagan y no deciden.",
      quien: { elegir: "mas_habil", oficio: "construccion" },
    },
    hoja_contra: {
      aviso: (n) => `${n} dice que las hojas se burlan de todos y que, si sigue así, se irá a vivir tranquilo.`,
      titulo: "El viejo se fue",
      texto: (n, clan) => `${n} no aguantó las hojas que se burlaban de todo y se fue con ${clan}.`,
      causa: "Se eligió la imprenta libre: todo se dice, y no a todos les gusta.",
      quien: { elegir: "mas_viejo" },
    },
    libro_prohibido: {
      aviso: (n) => `${n} dice que aquí no se puede leer lo que uno quiere y que se irá a donde se pueda.`,
      titulo: "La lectora se fue",
      texto: (n, clan) => `${n} se llevó sus libros escondidos y se fue a vivir con ${clan}.`,
      causa: "Se eligió la imprenta del templo o del señor: quien quiere leer lo prohibido se va.",
      quien: { elegir: "mas_joven" },
    },
    vecino_imprime: {
      aviso: (n) => `${n} dice que el vecino tiene libros de todo y que se irá a leer allá.`,
      titulo: "El curioso se fue",
      texto: (n, clan) => `${n} se fue a leer los libros de ${clan}.`,
      causa: "Se eligió quedarse con los copistas: lo nuevo está en otra parte.",
      quien: { elegir: "mas_joven" },
    },
  };
}
