/**
 * Tipos del contenido jugable (eventos, encargos, hitos y pistas).
 *
 * Son datos puros: no dependen de la simulación ni del DOM. El director de eventos, el sistema de
 * encargos y las pistas del motor los leen y evalúan; este módulo solo define el formato.
 * Diseño y razones: docs/experiencia/jugabilidad.md.
 *
 * Reglas del formato:
 *  - Los textos usan variables entre llaves: {a.nombre}, {b.oficio}, {cantidad}… (ver VARIABLES).
 *  - Un rol (a, b, c) solo se puede usar en el texto si el evento lo declara en `actores`.
 *  - Los ids son estables: se guardan en las partidas y en la crónica. No se renombran.
 */

// ---------------------------------------------------------------------------------------------
// Medidas del estado de la colonia que el contenido puede consultar.
// El motor las calcula una vez por pasada del director (son baratas: contadores ya existentes).
// ---------------------------------------------------------------------------------------------

export type Metrica =
  | "dia" // días desde la llegada (1 = primer día)
  | "anio"
  | "comida"
  | "piedra"
  | "mineral"
  | "poblacion"
  | "huertos"
  | "escaleras"
  | "profundidad_max" // nivel z más hondo que la colonia alcanzó (0 = superficie)
  | "casillas_excavadas" // casillas excavadas bajo tierra desde el inicio
  | "sala_mayor" // casillas abiertas de la sala más grande bajo tierra (las columnas no la parten; los derrumbes miran vano_mayor)
  | "agua_expuesta" // casillas excavadas junto a agua
  | "animo_medio" // -100..100
  | "animo_min" // ánimo del colono más triste
  | "en_crisis" // colonos en crisis ahora
  | "heridos"
  | "muertes" // muertes totales de la partida
  | "muertes_recientes" // muertes en los últimos 5 días
  | "dias_sin_hambre" // días seguidos sin que nadie pasara hambre
  | "anios_con_excedente" // años seguidos cerrados con comida >= 10 por colono
  | "artefactos" // obras de arrebatos creadores
  | "duermen_bajo_tierra" // % de colonos que durmieron la última noche en z >= 1
  | "riqueza" // ver jugabilidad.md, "Riqueza"
  | "tension" // 0..100, la mide el director
  | "lugar_libre" // enanos que todavía caben según lo excavado (cupo de lugar − población)
  | "sin_pareja" // adultos jóvenes sin pareja que no tienen en la colonia con quién formar familia
  | "familias_posibles" // parejas en edad fértil + parejas que podrían formarse entre solteros en edad fértil
  | "faltan_familias" // sin_pareja + lo que le falta a familias_posibles para llegar a 2 (gente que haría crecer la colonia)
  | "faltan_manos" // faltan_familias, y al menos 2 mientras la colonia tiene menos de 36 habitantes (el empujón de las llegadas)
  | "vano_mayor"; // casillas del mayor vano sin apoyo bajo tierra: suelo a más de 2 pasos de roca, muro o columna (derrumbes)

export type Op = "<" | "<=" | ">" | ">=" | "==";

const ESTACIONES = ["primavera", "verano", "otoño", "invierno"] as const;
export type Estacion = (typeof ESTACIONES)[number];

/** Una condición sobre la colonia. Todas las condiciones de una lista deben cumplirse (Y). */
export type Condicion =
  /** Compara una métrica. Con `porColono` el valor se multiplica por la población. */
  | { m: Metrica; op: Op; v: number; porColono?: boolean }
  | { estacion: Estacion[] }
  /** Hiela (o no) en el lugar en la estación de hoy (clima del lugar, systems/clima.ts): la selva no tiene heladas. */
  | { hiela: boolean }
  /** La ladera da comida silvestre hoy (ni helada ni sequía; `forageYield` de la estación > 0). */
  | { brota: boolean }
  /** El lugar tiene verano seco (lluvia < 25). */
  | { seco: boolean }
  /** Una bandera puesta por un efecto (cadenas, tradiciones, decisiones del consejo). */
  | { bandera: string; es: boolean }
  /** Un evento ya ocurrió (en los últimos `dias`, si se indica). */
  | { ocurrio: string; dias?: number }
  | { noOcurrio: string; dias?: number }
  /** Un encargo o hito ya se cumplió. */
  | { cumplido: string }
  | { noCumplido: string }
  /** Hay al menos un colono que cumple el filtro. */
  | { hayColono: FiltroActor }
  /**
   * Tradición oral (src/core/lore): hay al menos `min` relatos vivos de ese tono. Con `estado`,
   * solo cuentan los "deformado" (dos versiones muy distintas) o "en_peligro" (casi nadie lo sabe).
   */
  | { relatos: Tono | "cualquiera"; min: number; estado?: "deformado" | "en_peligro" }
  /** Algún espíritu de la roca está así según lo que cree la colonia (favor <= -30 o >= 30). */
  | { espiritu: "enojado" | "complacido" | "cualquiera" };

/** Multiplica el peso de una plantilla mientras se cumple la condición. */
export interface ModPeso {
  si: Condicion[];
  x: number;
}

// ---------------------------------------------------------------------------------------------
// Actores
// ---------------------------------------------------------------------------------------------

/** Roles de actor que puede declarar un evento. */
export const ROLES = ["a", "b", "c"] as const;
export type Rol = (typeof ROLES)[number];

/** Oficios: deben coincidir con SKILLS de src/core/people/api.ts (lo comprueba la prueba). */
export type Oficio = "mineria" | "agricultura" | "construccion" | "cocina" | "artesania" | "combate" | "social" | "medicina" | "pesca";

export interface FiltroActor {
  /** Nivel mínimo de un oficio (0..20). */
  oficio?: { id: Oficio; min: number };
  /** Rasgo de FACETS (src/core/people/data.ts): "alto" >= 75, "bajo" <= 25. */
  rasgo?: { id: string; es: "alto" | "bajo" };
  /** Rango de ánimo. */
  animo?: { op: Op; v: number };
  /** Excluye a los que están en crisis, heridos o reclutados (por defecto: true). */
  disponible?: boolean;
  /** Relación con otro rol ya elegido. */
  relacion?: { con: Rol; tipo: "amistad" | "rencor" | "familia" | "pareja" | "cualquiera" };
  /** Está ahora bajo tierra a esta profundidad o más. */
  profundidad?: number;
  /** Tiene ese miedo (FEARS de people/data.ts). */
  miedo?: string;
  /** true: cree en los espíritus (devoción >= 50); false: escéptico (devoción < 25). */
  creyente?: boolean;
  /** Sabe al menos tantos relatos. */
  sabeRelatos?: number;
  /** Es de los pocos que guardan un relato en peligro de perderse. */
  custodio?: boolean;
  /** Edad en años. */
  edad?: { op: Op; v: number };
  /**
   * Puede tener un arrebato creador (REV3-01): todavía no hizo su obra, perdió menos de ARREBATO_MAX_PERDIDAS
   * y el último arrebato perdido fue hace ARREBATO_ENTRE_DIAS días o más (src/core/events/conditions.ts).
   */
  arrebato?: true;
}

export interface Actor {
  rol: Rol;
  filtro: FiltroActor;
  /** Cómo elegir entre los candidatos. Por defecto, al azar (flujo "director"). */
  elegir?: "azar" | "mas_habil" | "mas_triste" | "mas_feliz" | "mas_viejo" | "mas_joven";
  /** Oficio que usa "mas_habil" y que se muestra en {rol.oficio}. */
  oficioClave?: Oficio;
}

// ---------------------------------------------------------------------------------------------
// Efectos
// ---------------------------------------------------------------------------------------------

export type Recurso = "comida" | "piedra" | "mineral";
export type Objetivo = Rol | "todos" | "otros"; // "otros" = todos menos los actores

export type Efecto =
  | { tipo: "recurso"; recurso: Recurso; cantidad: number }
  /** Cantidad al azar en [min, max]; se muestra como {cantidad}. */
  | { tipo: "recursoAzar"; recurso: Recurso; min: number; max: number }
  /** Pensamiento nuevo con su motivo visible en la ficha (como los de people/data.ts). */
  | { tipo: "animo"; a: Objetivo; etiqueta: string; valor: number; dias: number; recuerdo?: string }
  /** Pensamiento ya definido en people/data.ts (THOUGHTS), por id. */
  | { tipo: "pensamiento"; a: Objetivo; id: string; otro?: Rol }
  | { tipo: "experiencia"; a: Rol; oficio: Oficio; xp: number }
  | { tipo: "herida"; a: Rol; gravedad: "leve" | "grave" }
  | { tipo: "relacion"; a: Rol; b: Rol; cambio: number }
  /** El colono deja de trabajar unos días (descanso, encierro, convalecencia). */
  | { tipo: "pausa"; a: Rol; dias: number; motivo: string }
  /** Enfermería E4: `a` enferma de un mal con su causa en una frase (sin la enfermería, nada). */
  | { tipo: "mal"; a: Rol; mal: "tos" | "charca" | "tripa"; causa: string }
  | { tipo: "crisis"; a: Rol }
  /** Cambios en el mapa, siempre cerca de una causa real. */
  | { tipo: "mapa"; cambio: "derrumbe" | "inundacion" | "veta" | "hueco" | "setas"; radio: number }
  | { tipo: "llegaColono"; cantidad: number }
  /**
   * Llegan migrantes de un clan vecino: tantos como manos le falten a la colonia (faltan_manos), al menos 1,
   * como mucho `max` y nunca más que el lugar libre. Cada uno equilibra el sexo y es adulto joven. {cantidad}.
   */
  | { tipo: "llegaMigrantes"; max: number }
  | { tipo: "bandera"; nombre: string; valor: boolean; dias?: number }
  | { tipo: "encadenar"; evento: string; enDias: [number, number]; prob?: number }
  | { tipo: "tension"; cambio: number }
  | { tipo: "artefacto"; a: Rol }
  /** `a` perdió la obra de su arrebato: cuenta para el tope de arrebatos por vida (filtro `arrebato`). */
  | { tipo: "obraPerdida"; a: Rol }
  /** Ofrece un encargo concreto (lo agrega a la lista si hay lugar). */
  | { tipo: "encargo"; id: string }
  // --- Tradición oral y espíritus (src/core/lore). "El relato" y "el espíritu" son los de la carta. ---
  /** `a` cuenta el relato de la carta (o sus mejores relatos) a toda la colonia. */
  | { tipo: "contarRelatos"; a: Rol }
  /** La versión más fiel del relato de la carta pasa a ser la de todos. */
  | { tipo: "fijarRelato" }
  /** Ofrenda al espíritu de la carta: sube su favor, la devoción y la fe de los creyentes. */
  | { tipo: "ofrenda"; favor: number }
  /** Cambia la devoción (0..100) de los objetivos. */
  | { tipo: "devocion"; a: Objetivo; cambio: number }
  /** Empuja un valor de la cultura (id de VALUES) y el de cada colono, poco a poco. */
  | { tipo: "valorCultura"; valor: string; cambio: number }
  /** `a` sueña con el espíritu de la carta: nace un relato con su mito. */
  | { tipo: "mito"; a: Rol };

// ---------------------------------------------------------------------------------------------
// Eventos
// ---------------------------------------------------------------------------------------------

/** Dominios de los espíritus de la roca (datos y gramáticas en tradicion.ts). */
export const ESFERAS = ["piedra", "fuego", "muerte", "profundidad", "agua", "hongos", "oscuridad", "cielo", "montana", "sueno",
  // MD7 (esferas por era): crecen al final, los índices viejos no cambian. No se reparten al nacer la colonia: cada
  // una nace con su era (src/core/dioses/eras.ts), con su propio flujo de azar.
  "fragua", "juramento", "oficio", "letra"] as const;
export type Esfera = (typeof ESFERAS)[number];
/**
 * Cuántas esferas (las primeras de ESFERAS) se reparten al nacer la colonia, en la historia previa y en los clanes:
 * las diez de siempre. Las demás son de las eras (MD7) y así la tradición de una semilla de hoy es la misma.
 */
export const ESFERAS_BASE = 10;
/** Las esferas de las eras (MD7) y las de siempre, como tipos. */
export type EsferaDeEra = "fragua" | "juramento" | "oficio" | "letra";
export type EsferaDeSiempre = Exclude<Esfera, EsferaDeEra>;
/** Las diez de siempre, en su orden (las que se reparten al nacer y las que sortean la historia previa y los clanes). */
export const ESFERAS_DE_SIEMPRE: readonly Esfera[] = ESFERAS.slice(0, ESFERAS_BASE);

/** Tono de un relato de la tradición oral: decide el pensamiento que deja y el valor que enseña. */
export type Tono = "orgullo" | "miedo" | "pena" | "asombro";

export type Familia = "personal" | "natural" | "subsuelo" | "social" | "arrebato";

/**
 * Gravedad: decide el color de la carta, la pausa automática y el presupuesto del director.
 *  - buena:   azul, nunca pausa.
 *  - neutra:  gris, nunca pausa (salvo que tenga opciones).
 *  - mala:    ámbar, pausa si el ajuste "pausar en malas" está activo (por defecto sí).
 *  - amenaza: rojo, siempre pausa.
 */
export type Gravedad = "buena" | "neutra" | "mala" | "amenaza";

export interface Opcion {
  /** Verbo en infinitivo + costo visible si lo hay: "Apuntalar (−8 piedra)". */
  texto: string;
  /** La opción solo aparece si se cumplen (por ejemplo, tener piedra). */
  requiere?: Condicion[];
  efectos: Efecto[];
  /** Línea que queda en el registro al elegir (en presente, como la carta). */
  resultado: string;
  /**
   * La misma línea en pasado, para la crónica (REV6-07): el relato se cuenta en pasado. Sin ella se usa `resultado`,
   * que entonces debe estar en pasado (content.test lo revisa).
   */
  cronica?: string;
}

export interface EventoPlantilla {
  id: string;
  familia: Familia;
  gravedad: Gravedad;
  /** Eras en que puede salir (1 = Edad de Piedra Viva). */
  eras: number[];
  /** Peso base para el sorteo entre candidatos (1..10). */
  peso: number;
  modPeso?: ModPeso[];
  /** Precondiciones: causa real en el mundo. Sin ellas el evento no puede salir. */
  condiciones: Condicion[];
  actores?: Actor[];
  /** Días mínimos antes de que esta misma plantilla vuelva a salir. */
  enfriamiento: number;
  /** Solo por cadena (efecto "encadenar"), nunca por sorteo. */
  soloEncadenado?: boolean;
  /** Costo en el presupuesto de amenaza del director (0 para buenas/neutras). */
  costo: number;
  titulo: string;
  texto: string;
  /** Respuesta a "¿por qué pasó esto?": la causa en el mundo, en una frase. */
  causa: string;
  /** Sin opciones: efectos directos y un botón "Entendido". */
  efectos?: Efecto[];
  opciones?: Opcion[];
  /** Línea para la crónica (en pasado) y su importancia: 1 menor, 2 notable, 3 memorable. */
  cronica: string;
  importancia: 1 | 2 | 3;
  /**
   * Textos de la primera vez que sale en la partida ("la primera figura de la colonia"). Las siguientes usan
   * los de siempre, que no deben decir "primera". Lo que falte, igual que siempre.
   */
  primeraVez?: { titulo?: string; texto?: string; cronica?: string };
  /**
   * Textos para cuando la colonia no tiene ninguna hoguera encendida (cimiento 16: el texto no habla de un fuego que no
   * existe). Lo que falte, igual que siempre. `primeraVez` manda sobre esto. `opciones`, por índice de la opción en
   * `opciones` (su texto se elige al salir la carta; su resultado y su crónica, al elegirla, con la hoguera de ese
   * momento). `etiquetas`: el ánimo que dice "junto al fuego" cambia de etiqueta (misma cifra y días: solo el texto).
   */
  sinFuego?: {
    titulo?: string;
    texto?: string;
    causa?: string;
    cronica?: string;
    opciones?: Readonly<Record<number, { texto?: string; resultado?: string; cronica?: string }>>;
    etiquetas?: Readonly<Record<string, string>>;
  };
}

// ---------------------------------------------------------------------------------------------
// Encargos e hitos
// ---------------------------------------------------------------------------------------------

/** Lo que hay que lograr. */
export type Meta =
  /** Alcanzar un valor (con `relativo`, sobre el valor que tenía al ofrecerse). */
  | { tipo: "alcanzar"; m: Metrica; op: Op; v: number; porColono?: boolean; relativo?: boolean }
  /** Mantener todas las condiciones durante `dias` seguidos. */
  | { tipo: "sostener"; si: Condicion[]; dias: number };

export type CategoriaMeta = "refugio" | "comida" | "excavacion" | "gente" | "animo" | "oficio" | "era";

export interface MetaPlantilla {
  id: string;
  /** encargo: corto, elegido según el estado. hito: permanente, de la era, queda en la crónica. */
  clase: "encargo" | "hito";
  categoria: CategoriaMeta;
  eras: number[];
  /** Cuándo se puede ofrecer (los hitos están siempre a la vista; esto los oculta hasta tener sentido). */
  disponible: Condicion[];
  /** Peso para elegir entre encargos disponibles (los hitos no se sortean). */
  peso: number;
  modPeso?: ModPeso[];
  /** Urgencia: los encargos de necesidad se muestran primero. */
  urgencia: "necesidad" | "progreso" | "curiosidad";
  meta: Meta;
  /** Días que dura ofrecido antes de retirarse sin castigo (solo encargos). */
  plazoDias?: number;
  titulo: string;
  /** Qué hacer, en una línea accionable. */
  descripcion: string;
  /** Pista de cómo, ligada a la interfaz (id de pista de hints.ts). */
  pista?: string;
  recompensa: Efecto[];
  /** Línea de crónica al cumplirse. */
  cronica: string;
}

// ---------------------------------------------------------------------------------------------
// Pistas contextuales
// ---------------------------------------------------------------------------------------------

/** Momentos de la interfaz que pueden disparar una pista (además de las condiciones). */
export const MOMENTOS = [
  "inicio", // primera vez que se ve el mapa
  "primera_carta",
  "primera_crisis",
  "primera_muerte",
  "primer_mineral",
  "primer_encargo_cumplido",
  "excavacion_inalcanzable",
  "colono_ocioso",
  "abrio_ficha",
  "abrio_trabajo",
  "bajo_nivel",
  "vuelve_a_la_app",
  "cambio_estacion",
  "velocidad_maxima",
  "huerto_sin_piedra",
  // Fase 3: caza y fuego (los dispara main.ts con los datos de la foto)
  "invierno_sin_hoguera",
  "fiera_a_la_vista",
  "animal_a_la_vista",
  "primera_hoguera",
  "hoguera_sin_combustible",
  "almacen_nuevo",
  // Fase 3: tradición, espíritus y vida (los dispara main.ts)
  "primer_relato",
  "primera_senal",
  "primer_nacimiento",
  "cuenta_invierno",
  // Fase 4: lo que el lugar aprieta (los dispara main.ts con el almacén de la foto lenta)
  "comida_se_pudre",
  "huerto_seco",
  // Fase 4: el clima y lo hondo del lugar (MAPA-04, MAPA-05)
  "otono_helado",
  "acuifero",
  // Fase 5: el saber y la era (REV5-06; los dispara main.ts con la vista del saber y de la era)
  "primera_linea",
  "saber_en_peligro",
  "era_medidores",
  // Fase 6a: obras solas (main.ts, con el momento de la primera obra sola)
  "primera_obra",
] as const;
export type Momento = (typeof MOMENTOS)[number];

/** Elemento de la interfaz al que apunta la pista (flecha o resaltado). */
export type Ancla =
  | "herramienta_excavar"
  | "herramienta_escalera"
  | "herramienta_huerto"
  | "herramienta_cancelar"
  | "herramienta_construir"
  | "almacen"
  | "boton_nivel"
  | "boton_velocidad"
  | "boton_pausa"
  | "boton_colonos"
  | "boton_trabajo"
  | "boton_cartas"
  | "pendientes"
  | "encargos"
  | "hud_comida"
  | "hud_piedra"
  | "ficha"
  | "menu"
  | "boton_saber"
  | "indicador_era"
  | "mapa";

export interface Pista {
  id: string;
  /** Agrupa pistas para "ya sé esto" (silencia la categoría). */
  tema: "camara" | "excavar" | "niveles" | "comida" | "trabajo" | "colonos" | "cartas" | "ritmo" | "encargos" | "peligro" | "fuego" | "caza" | "tradicion" | "vida" | "saber" | "obras";
  /** Se dispara en este momento… */
  momento?: Momento;
  /** …o cuando se cumplen estas condiciones (se comprueba con el director). */
  si?: Condicion[];
  /** Mayor = se muestra antes si compiten. */
  prioridad: number;
  ancla?: Ancla;
  texto: string;
}

// ---------------------------------------------------------------------------------------------
// Límites de texto (pensados para 384 px de ancho; ver la guía de estilo en jugabilidad.md)
// ---------------------------------------------------------------------------------------------

export const LIMITES = {
  titulo: 32,
  texto: 230,
  causa: 120,
  opcion: 40,
  resultado: 120,
  cronica: 100,
  etiquetaAnimo: 40,
  metaTitulo: 32,
  metaDescripcion: 90,
  pista: 120,
} as const;

/**
 * Variables admitidas en los textos. Las de rol ({a.…}, {b.…}, {c.…}) exigen que el rol exista.
 *  - nombre: nombre del colono.
 *  - oficio: su mejor oficio, o el `oficioClave` del actor ("minería").
 *  - o: terminación de género ("o"/"a") para los pocos adjetivos inevitables. Prefiera evitarla.
 */
export const VARIABLES_ROL = ["nombre", "oficio", "o"] as const;
/**
 *  - espiritu: nombre del espíritu de la carta (el de la señal, el enojado o complacido de la condición,
 *    o el que venera el actor a).
 *  - relato: título entre comillas del relato de la carta (el de la condición `relatos`, preferido si
 *    el actor a lo sabe).
 */
export const VARIABLES_LIBRES = ["llegaron", "cantidad", "material", "nivel", "estacion", "colonia", "dias", "poblacion", "espiritu", "relato", "obra"] as const;
