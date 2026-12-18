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

export interface EraDef {
  id: EraId;
  name: string;
  /** Frase corta de la era (panel). */
  text: string;
  /** Umbral (para salir hacia la siguiente) y piso (por debajo, retroceso) de cada medidor. */
  umbral: Record<Medidor, number>;
  piso: Record<Medidor, number>;
  metas: MetasEra;
  /** ¿Se puede pasar de esta era a la siguiente en esta versión? (la Era del Bronce aún no se juega). */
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
    salida: false,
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
    salida: false,
  },
];

export const MEDIDOR_LABEL: Record<Medidor, string> = {
  energia: "Energía",
  poblacion: "Población",
  conocimiento: "Conocimiento",
  instituciones: "Instituciones",
  estabilidad: "Estabilidad",
};

/** Ritmo de las eras (decisión "Fase 5"). Días de juego (1 día = 1200 ticks; 1 año = 60 días). */
export const RITMO_ERAS = {
  /** Días seguidos con todos los medidores sobre el umbral para que empiece la transición. */
  sostener: 5,
  /** Duración de la transición (dos estaciones) y día en que empieza cada etapa de crisis. */
  transicionDias: 30,
  etapas: [2, 12, 22] as readonly number[],
  /** Días seguidos con algún medidor bajo el umbral, durante la transición, para que fracase. */
  flaquea: 6,
  /** Tras un fracaso, días antes de poder intentarlo de nuevo. */
  enfriamiento: 30,
  /** Días seguidos con algún medidor bajo el piso para que empiece la cuenta atrás; día del primer aviso. */
  bajoPiso: 10,
  avisoBajoPiso: 3,
  /** Cuenta atrás del retroceso; días seguidos sobre el piso que la cancelan. */
  retroceso: 30,
  recupera: 5,
  /** Legado: días extra (dorada) o menos (oscura) de cuenta atrás en la era nueva. */
  graciaDorada: 10,
  graciaOscura: -5,
  /** Muertes recientes (no de vejez) que cuentan para la estabilidad: ventana en días. */
  ventanaMuertes: 30,
} as const;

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
};

const ERAS_E = [1, 2];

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
];
