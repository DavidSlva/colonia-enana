/**
 * Tablas de datos del módulo de personas: rasgos, valores, gustos, miedos, metas y plantillas de
 * pensamientos. Todo el texto es propio (inspirado en las mecánicas de Dwarf Fortress y RimWorld,
 * sin copiar sus textos).
 *
 * El ORDEN de cada tabla se guarda en las partidas (por índice): agregar al final, nunca reordenar.
 */
import { TICKS_PER_DAY } from "../calendar";

// ---------------------------------------------------------------------------------------------
// Rasgos de personalidad (0..100; 50 = neutro). En la ficha solo se muestran los que salen de
// [TRAIT_LOW, TRAIT_HIGH].
// ---------------------------------------------------------------------------------------------

export interface FacetDef {
  id: string;
  low: string; // etiqueta del extremo bajo
  high: string; // etiqueta del extremo alto
  lowDesc: string;
  highDesc: string;
}

export const TRAIT_LOW = 25;
export const TRAIT_HIGH = 75;

export const FACETS: readonly FacetDef[] = [
  { id: "colera", low: "Sereno", high: "Colérico", lowDesc: "Casi nunca pierde los estribos.", highDesc: "Se enciende por cualquier cosa y tarda en apagarse." },
  { id: "ansiedad", low: "Imperturbable", high: "Ansioso", lowDesc: "Las preocupaciones le resbalan.", highDesc: "Vive esperando la próxima desgracia; el estrés le pesa el doble." },
  { id: "sociabilidad", low: "Solitario", high: "Gregario", lowDesc: "Disfruta de su propia compañía y pide poca conversación.", highDesc: "Necesita gente alrededor; la soledad lo marchita." },
  { id: "curiosidad", low: "Desinteresado", high: "Curioso", lowDesc: "Lo nuevo no le despierta nada.", highDesc: "Quiere saber qué hay detrás de cada pared; aprende rápido." },
  { id: "laboriosidad", low: "Perezoso", high: "Laborioso", lowDesc: "Busca cualquier excusa para un descanso.", highDesc: "El trabajo le da sentido; casi no necesita ocio." },
  { id: "valentia", low: "Temeroso", high: "Valiente", lowDesc: "Se asusta con facilidad y carga con miedos.", highDesc: "Mira el peligro de frente; pocas cosas lo asustan." },
  { id: "alegria", low: "Sombrío", high: "Alegre", lowDesc: "Ve el lado oscuro de todo; su ánimo de base es bajo.", highDesc: "Sonríe hasta en la mina; su ánimo de base es alto." },
  { id: "paciencia", low: "Impaciente", high: "Paciente", lowDesc: "Esperar lo saca de quicio.", highDesc: "Puede tallar la misma piedra durante días sin quejarse." },
  { id: "terquedad", low: "Flexible", high: "Terco", lowDesc: "Cambia de idea sin problema.", highDesc: "Una vez decidido, ni un derrumbe lo mueve." },
  { id: "vanidad", low: "Modesto", high: "Vanidoso", lowDesc: "No le interesa destacar.", highDesc: "Quiere que todos admiren lo que hace." },
  { id: "empatia", low: "Frío", high: "Compasivo", lowDesc: "El dolor ajeno lo toca poco.", highDesc: "Sufre con los demás; las muertes lo golpean fuerte." },
  { id: "confianza", low: "Desconfiado", high: "Confiado", lowDesc: "Sospecha de todos, hasta de su familia.", highDesc: "Cree en la buena fe de los demás." },
  { id: "orden", low: "Desordenado", high: "Ordenado", lowDesc: "El caos no le molesta.", highDesc: "Necesita cada herramienta en su sitio." },
  { id: "imaginacion", low: "Práctico", high: "Soñador", lowDesc: "Piensa en lo que hay, no en lo que podría haber.", highDesc: "Imagina obras que nadie ha visto; necesita crear." },
  { id: "piedad", low: "Descreído", high: "Devoto", lowDesc: "Los dioses le son indiferentes.", highDesc: "Reza a menudo y lo necesita para estar en paz." },
  { id: "energia", low: "Pausado", high: "Enérgico", lowDesc: "Hace todo con calma.", highDesc: "No puede quedarse quieto." },
  { id: "templanza", low: "Impulsivo", high: "Contenido", lowDesc: "Actúa antes de pensar; estalla con facilidad.", highDesc: "Se domina incluso en los peores momentos." },
  { id: "resiliencia", low: "Vulnerable", high: "Resistente", lowDesc: "Las penas se le acumulan y le cuesta soltarlas.", highDesc: "Se repone pronto de los golpes." },
  { id: "ambicion", low: "Conformista", high: "Ambicioso", lowDesc: "Le basta con lo que tiene.", highDesc: "Quiere más: más rango, más fama, más maestría." },
  { id: "generosidad", low: "Avaro", high: "Generoso", lowDesc: "Lo suyo es suyo.", highDesc: "Comparte lo que tiene sin pensarlo." },
  { id: "cortesia", low: "Grosero", high: "Cortés", lowDesc: "Dice lo que piensa sin filtro; ofende sin querer.", highDesc: "Siempre encuentra una palabra amable." },
  { id: "aventura", low: "Hogareño", high: "Aventurero", lowDesc: "Prefiere los túneles que conoce.", highDesc: "Sueña con lo que hay más abajo." },
  { id: "estetica", low: "Tosco", high: "Esteta", lowDesc: "Le da igual si un salón es bonito o feo.", highDesc: "La belleza o la fealdad de un lugar le cambian el día." },
  { id: "humor", low: "Serio", high: "Bromista", lowDesc: "Rara vez se ríe.", highDesc: "Siempre tiene una broma; alivia las charlas." },
];

/** Índices de rasgos usados por el código (deben coincidir con FACETS). */
export const F = {
  colera: 0,
  ansiedad: 1,
  sociabilidad: 2,
  curiosidad: 3,
  laboriosidad: 4,
  valentia: 5,
  alegria: 6,
  paciencia: 7,
  terquedad: 8,
  vanidad: 9,
  empatia: 10,
  confianza: 11,
  orden: 12,
  imaginacion: 13,
  piedad: 14,
  energia: 15,
  templanza: 16,
  resiliencia: 17,
  ambicion: 18,
  generosidad: 19,
  cortesia: 20,
  aventura: 21,
  estetica: 22,
  humor: 23,
} as const;
export const NUM_FACETS = FACETS.length;

/**
 * Rasgos visibles como máximo por persona (REV-P2): con más, la ficha se vuelve una lista que no se lee
 * en 384 px. Los que sobran se suavizan hasta quedar apenas dentro de lo neutro (siguen pesando un poco).
 */
export const MAX_SHOWN_TRAITS = 5;
/**
 * Pares de rasgos extremos que se contradicen en una misma ficha (p. ej. "Colérico" e "Imperturbable").
 * Cada entrada: [rasgo, lado, rasgo, lado], con lado 1 = alto y -1 = bajo. Si aparecen los dos, el menos
 * marcado se lleva hacia lo neutro.
 */
export const FACET_CONFLICTS: readonly (readonly [number, 1 | -1, number, 1 | -1])[] = [
  [F.colera, 1, F.templanza, 1], // Colérico / Contenido
  [F.colera, 1, F.ansiedad, -1], // Colérico / Imperturbable
  [F.colera, -1, F.templanza, -1], // Sereno / Impulsivo
  [F.ansiedad, 1, F.valentia, 1], // Ansioso / Valiente
  [F.ansiedad, -1, F.valentia, -1], // Imperturbable / Temeroso
  [F.ansiedad, -1, F.resiliencia, -1], // Imperturbable / Vulnerable
  [F.alegria, -1, F.humor, 1], // Sombrío / Bromista
  [F.paciencia, 1, F.templanza, -1], // Paciente / Impulsivo
  [F.valentia, -1, F.aventura, 1], // Temeroso / Aventurero
  [F.laboriosidad, -1, F.energia, 1], // Perezoso / Enérgico
];

// ---------------------------------------------------------------------------------------------
// Valores (-50..50). Se muestran los de |v| >= VALUE_SHOWN. Cada colonia tiene una cultura
// (valores medios) y cada enano se aparta de ella.
// ---------------------------------------------------------------------------------------------

export interface ValueDef {
  id: string;
  pos: string;
  neg: string;
}
export const VALUE_SHOWN = 20;

export const VALUES: readonly ValueDef[] = [
  { id: "tradicion", pos: "Respeta la tradición", neg: "Desprecia la tradición" },
  { id: "trabajo", pos: "Valora el trabajo duro", neg: "Cree que trabajar es para tontos" },
  { id: "ley", pos: "Respeta la ley", neg: "Desprecia las normas" },
  { id: "familia", pos: "Pone a la familia primero", neg: "La familia le importa poco" },
  { id: "saber", pos: "Ama el saber", neg: "Desconfía de los sabios" },
  { id: "fe", pos: "Vive para su fe", neg: "Rechaza la fe" },
  { id: "riqueza", pos: "Ansía riquezas", neg: "Desprecia la riqueza" },
  { id: "artesania", pos: "Admira la buena artesanía", neg: "No aprecia la artesanía" },
  { id: "naturaleza", pos: "Ama lo que crece", neg: "Desdeña la naturaleza" },
  { id: "paz", pos: "Busca la paz", neg: "Admira la guerra" },
];
export const V = {
  tradicion: 0,
  trabajo: 1,
  ley: 2,
  familia: 3,
  saber: 4,
  fe: 5,
  riqueza: 6,
  artesania: 7,
  naturaleza: 8,
  paz: 9,
} as const;
export const NUM_VALUES = VALUES.length;

// ---------------------------------------------------------------------------------------------
// Gustos y miedos.
// ---------------------------------------------------------------------------------------------

/** kind: con qué casillas del mapa se relaciona el material ("roca", "mineral" u "otro"). */
export const MATERIALS: readonly { label: string; kind: "roca" | "mineral" | "otro" }[] = [
  { label: "Granito", kind: "roca" },
  { label: "Basalto", kind: "roca" },
  { label: "Pizarra", kind: "roca" },
  { label: "Mármol veteado", kind: "roca" },
  { label: "Obsidiana", kind: "roca" },
  { label: "Cobre", kind: "mineral" },
  { label: "Estaño", kind: "mineral" },
  { label: "Plata", kind: "mineral" },
  { label: "Hierro", kind: "mineral" },
  { label: "Cuarzo ahumado", kind: "otro" },
  { label: "Ámbar", kind: "otro" },
  { label: "Arcilla roja", kind: "otro" },
];
export const FOODS: readonly string[] = [
  "Hongos asados",
  "Sopa de raíces",
  "Pan de liquen",
  "Queso de cabra",
  "Bayas de caverna",
  "Pescado ahumado",
  "Guiso de setas",
  "Miel de roca",
  "Tortas de musgo",
  "Caldo de hueso",
];
export const COLORS: readonly string[] = [
  "Color ocre",
  "Color bermellón",
  "Verde musgo",
  "Azul de profundidad",
  "Gris pizarra",
  "Dorado",
  "Púrpura",
  "Blanco hueso",
];
export const ANIMALS: readonly string[] = [
  "Cabras montesas",
  "Escarabajos de cueva",
  "Murciélagos",
  "Topos",
  "Lagartos de roca",
  "Búhos",
  "Salamandras",
  "Perros pastores",
];

/** Miedos concretos; el sistema de entorno los dispara según dónde está el enano. */
export const FEARS: readonly { id: string; label: string; thought: ThoughtId }[] = [
  { id: "oscuridad", label: "La oscuridad de las profundidades", thought: "miedo_oscuridad" },
  { id: "agua", label: "El agua honda", thought: "miedo_agua" },
  { id: "cielo", label: "El cielo abierto", thought: "miedo_cielo" },
  { id: "muertos", label: "Los muertos", thought: "miedo_cadaver" },
  { id: "soledad", label: "La soledad", thought: "miedo_soledad" },
];
export const FEAR = { oscuridad: 0, agua: 1, cielo: 2, muertos: 3, soledad: 4 } as const;
export const NO_FEAR = 255;
/** Profundidad (z) desde la que se dispara el miedo a la oscuridad. */
export const DARK_DEPTH = 3;

// ---------------------------------------------------------------------------------------------
// Metas de vida. weights: [índice de valor o rasgo, peso]. Algunas se comprueban solas (check).
// ---------------------------------------------------------------------------------------------

export type GoalCheck = "maestro" | "amigos" | "pareja" | "hondo" | "tierra" | null;
export interface GoalDef {
  label: string;
  values: readonly number[]; // valores que la vuelven más probable
  facets: readonly number[]; // rasgos que la vuelven más probable
  check: GoalCheck;
}
export const GOALS: readonly GoalDef[] = [
  { label: "Crear una obra maestra que lo sobreviva", values: [V.artesania], facets: [F.imaginacion, F.vanidad], check: null },
  { label: "Llegar a maestro en su oficio", values: [V.trabajo], facets: [F.ambicion, F.laboriosidad], check: "maestro" },
  { label: "Formar una familia", values: [V.familia], facets: [F.empatia], check: "pareja" },
  { label: "Levantar un templo a sus dioses", values: [V.fe], facets: [F.piedad], check: null },
  { label: "Reunir todo el saber que pueda", values: [V.saber], facets: [F.curiosidad], check: null },
  { label: "Hacerse rico", values: [V.riqueza], facets: [F.ambicion], check: null },
  { label: "Llegar a guiar al clan", values: [V.ley, V.tradicion], facets: [F.ambicion, F.vanidad], check: null },
  { label: "Rodearse de buenos amigos", values: [V.familia], facets: [F.sociabilidad, F.humor], check: "amigos" },
  { label: "Excavar hasta el corazón de la montaña", values: [V.trabajo], facets: [F.aventura, F.curiosidad], check: "hondo" },
  { label: "Vivir en paz con todos", values: [V.paz], facets: [F.cortesia, F.templanza], check: null },
  { label: "Hacer florecer la tierra", values: [V.naturaleza], facets: [F.paciencia], check: "tierra" },
  { label: "Que las costumbres del clan no se pierdan", values: [V.tradicion], facets: [F.terquedad], check: null },
];
/** Amistades necesarias para la meta "amigos"; nivel de agricultura para "tierra". */
export const GOAL_FRIENDS = 4;
export const GOAL_FARM_LEVEL = 12;

// ---------------------------------------------------------------------------------------------
// Relaciones.
// ---------------------------------------------------------------------------------------------

export const enum RelKind {
  Conocido = 0,
  Familia = 1,
  Pareja = 2,
  Amistad = 3,
  Rencor = 4,
}
export const REL_LABEL = ["Conocido", "Familia", "Pareja", "Amistad", "Rencor"] as const;
/** Umbrales de opinión para pasar a amistad / rencor y para volver a conocido (histéresis). */
export const FRIEND_AT = 40;
export const FRIEND_LOST = 20;
export const RIVAL_AT = -40;
export const RIVAL_LOST = -20;

// ---------------------------------------------------------------------------------------------
// Crisis.
// ---------------------------------------------------------------------------------------------

export interface BreakDef {
  label: string;
  duration: number; // ticks
  title: string;
  text: string; // {n} = nombre, {m} = motivo principal
}
/** Índice 0 = sin crisis. */
export const BREAKS: readonly BreakDef[] = [
  { label: "", duration: 0, title: "", text: "" },
  {
    label: "Rabieta",
    duration: TICKS_PER_DAY / 2,
    title: "Rabieta",
    text: "{n} no aguanta más y estalla: deja el trabajo y le grita e insulta a quien se cruce. Lo que más le pesa: {m}.",
  },
  {
    label: "Melancolía",
    duration: TICKS_PER_DAY * 2,
    title: "Melancolía",
    text: "{n} se queda quieto donde está, sin ánimo para nada. Lo que más le pesa: {m}.",
  },
  {
    label: "Huida",
    duration: (TICKS_PER_DAY * 3) / 4,
    title: "Huida",
    text: "{n} deja todo y se aleja de los demás para estar solo; volverá cuando se calme. Lo que más le pesa: {m}.",
  },
  {
    // No es una crisis: es una inspiración (people.inspired). Trabaja y obedece, más rápido de lo normal.
    label: "Ánimo creativo",
    duration: TICKS_PER_DAY,
    title: "Ánimo creativo",
    text: "{n} rebosa de ideas: durante un día trabajará más rápido y, al terminar, dejará una obra propia.",
  },
];
export const enum Break {
  None = 0,
  Rabieta = 1,
  Melancolia = 2,
  Huida = 3,
  Creativo = 4,
}

// ---------------------------------------------------------------------------------------------
// Necesidades extra (además de hambre y cansancio, que viven en agents).
// ---------------------------------------------------------------------------------------------

export const NEEDS = [
  { id: "social", label: "Compañía", mild: "Se siente solo", mildV: -6, severe: "Lleva días sin hablar con nadie", severeV: -14 },
  { id: "ocio", label: "Ocio", mild: "Necesita un respiro", mildV: -5, severe: "Harto de tanto trabajar", severeV: -12 },
  { id: "fe", label: "Fe", mild: "Necesita rezar", mildV: -5, severe: "Siente su fe abandonada", severeV: -12 },
  { id: "crear", label: "Crear", mild: "Quiere hacer algo con sus manos", mildV: -4, severe: "Se ahoga sin crear nada", severeV: -10 },
] as const;
export const N = { social: 0, ocio: 1, fe: 2, crear: 3 } as const;
export const NUM_NEEDS = NEEDS.length;
/** Escala interna de las necesidades: 0..NEED_MAX (en la ficha se muestran 0..100). */
export const NEED_MAX = 1000;
export const NEED_MILD = 250;
export const NEED_SEVERE = 80;

// ---------------------------------------------------------------------------------------------
// Habilidades.
// ---------------------------------------------------------------------------------------------

export const MAX_LEVEL = 20;
/** Porcentaje de aprendizaje según pasión (ninguna, menor, mayor). */
export const PASSION_PCT = [35, 100, 150] as const;
/** Experiencia (en unidades enteras) para pasar del nivel L al L+1. */
export function xpForLevel(level: number): number {
  return 200 + level * level * 30;
}
/** Nombres de rango para los niveles con aviso. */
export const LEVEL_TITLES: Record<number, string> = { 5: "competente", 10: "hábil", 15: "experto", 20: "maestro" };
/** Por encima de este nivel la habilidad se oxida sin uso. */
export const DECAY_FROM_LEVEL = 10;
/** Ticks sin usar una habilidad antes de que empiece a oxidarse. */
export const DECAY_AFTER = TICKS_PER_DAY * 3;
/** Oficios que satisfacen la necesidad de crear. */
export const CREATIVE_SKILLS: readonly number[] = [2, 3, 4]; // construcción, cocina, artesanía

// ---------------------------------------------------------------------------------------------
// Pensamientos. Un pensamiento vive `duration` ticks; si se repite, se acumula (count) y refresca
// su duración. El efecto con n repeticiones (n ≤ stack) es mood × (100 + (n-1)·stackPct) / 100.
// Si |mood| ≥ MEMORY_STRONG o se repite MEMORY_REPEAT veces, pasa a la memoria larga
// (si memory no es null) y puede mover un rasgo (shift).
// Etiquetas: {o} = nombre del otro, {mat} = material favorito, {skill} = oficio.
// ---------------------------------------------------------------------------------------------

export interface ThoughtDef {
  id: string;
  label: string;
  mood: number;
  duration: number;
  stack: number;
  stackPct: number;
  /** Una entrada distinta por cada "otro" (p. ej. una muerte por cada difunto). */
  perOther?: boolean;
  /** Texto en la memoria larga; null = nunca se vuelve recuerdo largo. */
  memory: string | null;
  /** Cambio de rasgo al volverse recuerdo largo: pares [rasgo, delta]. */
  shift?: readonly (readonly [number, number])[];
  /** Si el enano tiene como material favorito uno de este tipo, se convierte en "material_favorito". */
  likeKind?: "roca" | "mineral";
  /**
   * Pendiente: ningún sistema lo emite todavía porque falta lo que lo dispara (se indica qué). Se
   * conserva para no correr los índices guardados. Una prueba comprueba que solo estos quedan sin uso.
   */
  pending?: string;
}

const D = TICKS_PER_DAY;
export const MEMORY_STRONG = 15;
export const MEMORY_REPEAT = 3;

export const THOUGHTS = [
  // Comida y descanso (los llaman los sistemas de necesidades)
  { id: "comio_bien", label: "Comió algo decente", mood: 3, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "comio_favorita", label: "Comió su plato favorito", mood: 8, duration: D, stack: 1, stackPct: 0, memory: null, pending: "comida variada (cocina)" },
  { id: "sin_comida", label: "No había nada que comer", mood: -8, duration: D, stack: 2, stackPct: 50, memory: "Los días de hambre", shift: [[F.generosidad, -2]] },
  { id: "comio_mal", label: "Tuvo que comer algo asqueroso", mood: -4, duration: D, stack: 2, stackPct: 50, memory: null },
  { id: "durmio_en_el_suelo", label: "Durmió en el suelo, sin lugar propio", mood: -4, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "durmio_bien", label: "Durmió en una buena cama", mood: 3, duration: D, stack: 1, stackPct: 0, memory: null },
  // Trabajo
  { id: "termino_trabajo", label: "Terminó un trabajo", mood: 2, duration: D / 2, stack: 3, stackPct: 50, memory: null },
  { id: "excavo", label: "Terminó una excavación", mood: 2, duration: D / 2, stack: 3, stackPct: 50, memory: null, likeKind: "roca" },
  { id: "excavo_mineral", label: "Sacó mineral de la roca", mood: 3, duration: D, stack: 2, stackPct: 50, memory: null, likeKind: "mineral" },
  { id: "material_favorito", label: "Trabajó con {mat}, su material favorito", mood: 8, duration: D, stack: 2, stackPct: 25, memory: null },
  { id: "subio_nivel", label: "Mejoró en {skill}", mood: 3, duration: D, stack: 2, stackPct: 50, memory: null },
  { id: "domino_oficio", label: "Llegó a maestro en {skill}", mood: 15, duration: D * 8, stack: 1, stackPct: 0, memory: "El día en que dominó su oficio", shift: [[F.ambicion, 2], [F.vanidad, 2]] },
  { id: "creo_algo", label: "Creó algo con sus propias manos", mood: 6, duration: D, stack: 2, stackPct: 50, memory: null },
  { id: "reclutado", label: "Lo llamaron a las armas", mood: -3, duration: D / 2, stack: 1, stackPct: 0, memory: null },
  // Muerte
  { id: "vio_cadaver", label: "Pasó junto a un muerto sin sepultura", mood: -6, duration: D * 2, stack: 3, stackPct: 50, memory: "Los cuerpos sin enterrar", shift: [[F.valentia, -1]] },
  { id: "murio_colono", label: "Murió alguien de la colonia", mood: -3, duration: D * 3, stack: 3, stackPct: 50, memory: null },
  { id: "murio_amigo", label: "Murió su amigo {o}", mood: -14, duration: D * 8, stack: 3, stackPct: 70, perOther: true, memory: "La muerte de su amigo {o}", shift: [[F.alegria, -2]] },
  { id: "murio_familiar", label: "Murió {o}, de su sangre", mood: -20, duration: D * 10, stack: 3, stackPct: 70, perOther: true, memory: "La muerte de {o}, de su sangre", shift: [[F.alegria, -3], [F.sociabilidad, -2]] },
  { id: "murio_pareja", label: "Murió su pareja, {o}", mood: -30, duration: D * 15, stack: 1, stackPct: 0, perOther: true, memory: "La muerte de {o}, su pareja", shift: [[F.alegria, -5], [F.sociabilidad, -3], [F.terquedad, 2]] },
  { id: "murio_rival", label: "Murió {o}; no lo extraña", mood: 4, duration: D * 3, stack: 2, stackPct: 50, perOther: true, memory: null },
  // Trato
  { id: "charla_agradable", label: "Charló con {o}", mood: 3, duration: D / 2, stack: 3, stackPct: 50, memory: null },
  { id: "charla_amigo", label: "Pasó un buen rato con {o}", mood: 6, duration: D, stack: 2, stackPct: 50, memory: "Las charlas con {o}", shift: [[F.sociabilidad, 1], [F.confianza, 1]] },
  { id: "discusion", label: "Discutió con {o}", mood: -5, duration: D, stack: 2, stackPct: 50, memory: null },
  { id: "insultado", label: "{o} lo insultó", mood: -8, duration: D * 2, stack: 3, stackPct: 50, memory: "Los insultos de {o}", shift: [[F.colera, 2], [F.confianza, -2]] },
  { id: "pareja_nueva", label: "Se enamoró de {o}", mood: 12, duration: D * 10, stack: 1, stackPct: 0, memory: "Cuando se enamoró de {o}", shift: [[F.alegria, 2]] },
  { id: "rezo", label: "Rezó en calma", mood: 4, duration: D, stack: 1, stackPct: 0, memory: null },
  // Miedos
  { id: "miedo_oscuridad", label: "Le aterra la oscuridad de lo hondo", mood: -8, duration: D / 4, stack: 1, stackPct: 0, memory: null },
  { id: "miedo_agua", label: "Hay agua cerca y le da pánico", mood: -8, duration: D / 4, stack: 1, stackPct: 0, memory: null },
  { id: "miedo_cielo", label: "El cielo abierto lo abruma", mood: -5, duration: D / 4, stack: 1, stackPct: 0, memory: null },
  { id: "miedo_cadaver", label: "No se saca de la cabeza al muerto", mood: -12, duration: D * 2, stack: 2, stackPct: 50, memory: "Los muertos que vio", shift: [[F.ansiedad, 2]] },
  { id: "miedo_soledad", label: "Se quedó solo y tiene miedo", mood: -6, duration: D / 4, stack: 1, stackPct: 0, memory: null },
  // Crisis y metas
  { id: "desahogo", label: "Soltó lo que llevaba adentro", mood: 10, duration: D * 2, stack: 1, stackPct: 0, memory: null },
  { id: "obra_terminada", label: "Terminó la obra que imaginaba", mood: 14, duration: D * 4, stack: 1, stackPct: 0, memory: "La obra que creó en su arrebato", shift: [[F.imaginacion, 2]] },
  { id: "presencio_rabieta", label: "Vio la rabieta de {o}", mood: -3, duration: D / 2, stack: 2, stackPct: 50, memory: null },
  { id: "meta_cumplida", label: "Cumplió la meta de su vida", mood: 20, duration: D * 30, stack: 1, stackPct: 0, memory: "El día en que cumplió su meta", shift: [[F.alegria, 3], [F.ambicion, -2]] },
  // Entorno: la calidad del cuarto donde durmió (fase 6a, tramo 2: systems/obras.ts, al despertar)
  { id: "lugar_hermoso", label: "Una sala digna de los ancestros", mood: 5, duration: D / 2, stack: 1, stackPct: 0, memory: null },
  { id: "lugar_feo", label: "Le pesa vivir entre escombros", mood: -4, duration: D / 2, stack: 1, stackPct: 0, memory: null },
  // Entierros (agregado al final: el orden se guarda)
  { id: "sepultura", label: "Le dimos sepultura a {o}", mood: 3, duration: D, stack: 2, stackPct: 50, memory: null },
  // Fase 3: nacimientos, muertes y generaciones (agregados al final: el orden se guarda)
  { id: "espera_hijo", label: "Espera un hijo con {o}", mood: 8, duration: D * 15, stack: 1, stackPct: 0, perOther: true, memory: null },
  { id: "nacio_hijo", label: "Nació su hijo, {o}", mood: 16, duration: D * 10, stack: 2, stackPct: 50, perOther: true, memory: "El día en que nació {o}", shift: [[F.empatia, 2], [F.alegria, 1]] },
  { id: "nacio_nieto", label: "Nació su nieto, {o}", mood: 8, duration: D * 5, stack: 2, stackPct: 50, perOther: true, memory: null },
  { id: "nacio_en_colonia", label: "Nació un niño en la colonia", mood: 2, duration: D * 2, stack: 2, stackPct: 50, memory: null },
  { id: "murio_hijo", label: "Murió su hijo, {o}", mood: -35, duration: D * 20, stack: 1, stackPct: 0, perOther: true, memory: "La muerte de su hijo {o}", shift: [[F.alegria, -6], [F.ansiedad, 3]] },
  { id: "murio_anciano", label: "Despidió a {o}, que vivió largos años", mood: -6, duration: D * 4, stack: 2, stackPct: 50, perOther: true, memory: "La despedida de {o}" },
  { id: "enseno", label: "Le enseñó lo que sabe a {o}", mood: 2, duration: D / 2, stack: 2, stackPct: 50, memory: null },
  { id: "se_hizo_adulto", label: "Ya es adulto", mood: 10, duration: D * 5, stack: 1, stackPct: 0, memory: "El día en que dejó de ser niño" },
  // Fase 3: caza, fuego y piedra tallada (src/core/systems/stoneage.ts; agregados al final: el orden se guarda)
  { id: "comio_cocinado", label: "Comió algo cocinado al fuego", mood: 5, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "paso_frio", label: "Pasó frío: no había un fuego cerca", mood: -6, duration: D / 2, stack: 2, stackPct: 50, memory: "Los inviernos sin fuego", shift: [[F.alegria, -1]] },
  { id: "calor_hoguera", label: "Se calentó junto al fuego", mood: 3, duration: D / 2, stack: 1, stackPct: 0, memory: null },
  { id: "cazo_presa", label: "Volvió de cazar con una presa", mood: 5, duration: D, stack: 2, stackPct: 50, memory: null },
  { id: "ataque_fiera", label: "Lo atacó una fiera", mood: -8, duration: D * 2, stack: 2, stackPct: 50, memory: "El día en que lo atacó una fiera", shift: [[F.valentia, -1]] },
  { id: "vio_incendio", label: "Vio el fuego escaparse de la hoguera", mood: -5, duration: D, stack: 1, stackPct: 0, memory: null },
  // Fase 6b: agua viva (src/core/systems/agua.ts; agregado al final: el orden se guarda)
  { id: "sed", label: "Tiene sed: no hay agua a su alcance", mood: -7, duration: D, stack: 3, stackPct: 50, memory: "Los días de sed", shift: [[F.ansiedad, 1]] },
  // Fase 6a: el corro del fuego (systems/obras.ts; agregado al final: el orden se guarda)
  { id: "durmio_en_corro", label: "Durmió en el corro, entre todos", mood: 1, duration: D, stack: 1, stackPct: 0, memory: null },
  // Fase 6a: la carta del rincón de tallado (systems/obras.ts; agregado al final: el orden se guarda)
  { id: "le_dieron_rincon", label: "Le dieron el rincón que pidió", mood: 4, duration: (D * 3) / 2, stack: 1, stackPct: 0, memory: null },
  { id: "le_negaron_rincon", label: "Le negaron el rincón que pidió", mood: -2, duration: D, stack: 1, stackPct: 0, memory: null },
  // REV6A-06: un jergón propio lejos del fuego no es el corro (agregado al final: el orden se guarda)
  { id: "durmio_en_su_jergon", label: "Durmió en su jergón", mood: 2, duration: D, stack: 1, stackPct: 0, memory: null },
  // Fase 6e, tajada 3: el rito de la última piedra (systems/burial.ts y vista.ts; agregado al final: el orden se guarda)
  { id: "despedida_rito", label: "Despidió a {o} con su piedra", mood: 5, duration: D, stack: 2, stackPct: 50, memory: null },
  // Fase 6a-2: el cuarto deducido, quien no llega a su lugar y los deseos (systems/obras.ts; agregado al final: el orden se guarda)
  { id: "durmio_en_comun", label: "Durmió en el dormitorio común", mood: 1, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "durmio_lejos", label: "No llegó a su lugar: durmió lejos", mood: -2, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "pidio_sala_nadie", label: "Pidió una sala y nadie la cavó", mood: -2, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "le_dieron_lo_pedido", label: "Le dieron lo que pidió", mood: 3, duration: (D * 3) / 2, stack: 1, stackPct: 0, memory: null },
  // Fase 6g, tramo 2 (src/core/elaboracion): la ropa, el encargo y las piezas con nombre.
  { id: "abrigado", label: "Pasó la helada bien abrigado", mood: 2, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "frio_sin_abrigo", label: "Pasó frío sin abrigo", mood: -3, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "abrigo_raido", label: "Lleva el abrigo raído", mood: -2, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "encargo_recibido", label: "Le hicieron una pieza por encargo", mood: 5, duration: D * 2, stack: 1, stackPct: 0, memory: null },
  { id: "pieza_perdida", label: "Se rompió una pieza con nombre que era suya", mood: -6, duration: D * 3, stack: 2, stackPct: 50, memory: null },
  // Fase 6b-3: el humo de un cuarto cerrado (systems/aire.ts; agregados al final: el orden se guarda)
  { id: "humo", label: "Respira humo: el cuarto no tiene tiro", mood: -3, duration: D / 2, stack: 1, stackPct: 0, memory: null },
  { id: "tos_humo", label: "Tose por el humo del cuarto", mood: -6, duration: D / 2, stack: 1, stackPct: 0, memory: "Las noches de humo", shift: [[F.ansiedad, 1]] },
  // Fase 6g, tramo 3 (src/core/elaboracion): la mano encendida (agregado al final: el orden se guarda)
  { id: "mano_encendida", label: "Tiene la mano encendida", mood: 6, duration: D * 3, stack: 1, stackPct: 0, memory: null },
  // Fase 6g, tramo 3 (E5): duerme cerca de la tina de curtir (agregado al final: el orden se guarda)
  { id: "olor_tina", label: "Duerme cerca de la tina de curtir: huele fuerte", mood: -2, duration: D, stack: 1, stackPct: 0, memory: null },
  // Ficha G32: las abarcas del abrigo de cuero curtido, en la estación fría (agregado al final: el orden se guarda)
  { id: "pies_secos", label: "Pies secos en sus abarcas", mood: 1, duration: D, stack: 1, stackPct: 0, memory: null },
  // Cabos de la fase 8 (sitio.ts, tumbas apartadas): duerme o come junto a las tumbas (agregado al final: el orden se guarda)
  { id: "tumbas_cerca", label: "Duerme o come junto a las tumbas", mood: -1, duration: D, stack: 1, stackPct: 0, memory: null },
  // Fase 9, tramo 9c (src/core/elaboracion/armas.ts; agregados al final: el orden se guarda)
  { id: "todos_armados", label: "Todos andan armados: se nota la tensión", mood: -2, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "corte_arma", label: "Se cortó con un arma", mood: -3, duration: D * 2, stack: 1, stackPct: 0, memory: null },
  { id: "rodela_salvo", label: "Su rodela le paró un golpe de muerte", mood: 4, duration: D * 6, stack: 1, stackPct: 0, memory: "El golpe que paró la rodela" },
  // Fase 8e, tramo C1 (criaturas/fauna.ts): lo que se ve y se oye de la fauna fantástica (agregados al final: el orden se guarda)
  { id: "tierra_tiembla", label: "Sintió temblar la tierra de lejos", mood: -1, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "vio_rastro", label: "Vio el rastro de una criatura", mood: -1, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "golpe_pared", label: "Algo golpea dentro de la pared", mood: -2, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "responde_pico", label: "Algo responde al pico en lo hondo", mood: -3, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "enredado_velo", label: "Quedó enredado en un velo", mood: -3, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "susto_bestia", label: "Se llevó un susto con una criatura", mood: -4, duration: D * 2, stack: 1, stackPct: 0, memory: "El susto de la criatura" },
  // Fase 8e, tramo C4: las Grandes en la partida.
  { id: "huella_enorme", label: "Vio una huella del tamaño de una casa", mood: -3, duration: D * 2, stack: 1, stackPct: 0, memory: "La huella enorme" },
  { id: "vio_grande", label: "Vio a la Grande entrar", mood: -6, duration: D * 3, stack: 1, stackPct: 0, memory: "El día que entró la bestia" },
  { id: "nadie_durmio", label: "Nadie durmió con ese chillido", mood: -4, duration: D, stack: 1, stackPct: 0, memory: "La noche del chillido" },
  { id: "cazo_grande", label: "Estuvo en la caída de una Grande", mood: 12, duration: D * 10, stack: 1, stackPct: 0, memory: "La gran cacería" },
  // CAVA-03 (cava.ts, ficha 16b): el comedor cavado (agregados al final: el orden se guarda)
  { id: "comio_en_comedor", label: "Comió en el comedor, bajo la roca", mood: 3, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "comio_con_los_suyos", label: "Comió con los suyos en el comedor", mood: 2, duration: D, stack: 1, stackPct: 0, memory: null },
  // Fase 8e, tramos C5c y C5d (criaturas/piezas.ts y elaboracion): el abrigo de piel blanca y el trofeo propio.
  { id: "abrigo_blanco", label: "Pasó la helada en su abrigo de piel blanca", mood: 4, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "trofeo_propio", label: "Su trofeo cuelga en la repisa", mood: 6, duration: D * 8, stack: 1, stackPct: 0, memory: "El trofeo de su caza" },
  // Las cadenas entre sistemas (src/core/caos, 2026-12-24; agregado al final: el orden se guarda).
  { id: "fuego_su_cama", label: "El fuego quemó su cama", mood: -8, duration: D * 3, stack: 1, stackPct: 0, memory: "La noche del incendio" },
  { id: "rompieron_su_obra", label: "Rompieron su obra en una rabieta", mood: -15, duration: D * 6, stack: 2, stackPct: 50, memory: "El día que rompieron su obra" },
  { id: "vio_rabieta", label: "Vio una rabieta de cerca", mood: -3, duration: D, stack: 2, stackPct: 50, memory: null },
  { id: "vio_golpe", label: "Vio cómo golpeaban a alguien", mood: -6, duration: D * 2, stack: 2, stackPct: 50, memory: null },
  { id: "le_robaron", label: "Robaron de la despensa de todos", mood: -4, duration: D * 2, stack: 1, stackPct: 0, memory: null },
  { id: "castigado", label: "Lo castigaron por robar", mood: -10, duration: D * 5, stack: 1, stackPct: 0, memory: "El día que lo castigaron" },
  { id: "perdonado", label: "Lo perdonaron por robar", mood: 4, duration: D * 3, stack: 1, stackPct: 0, memory: null },
  // Fase 10, tramo 10a (src/core/metal): la carbonera, la fundición y el bronce.
  { id: "vio_correr_cobre", label: "Vio correr el cobre del horno", mood: 6, duration: D * 3, stack: 1, stackPct: 0, memory: "El primer cobre" },
  { id: "quemo_colada", label: "Se quemó las manos con la colada", mood: -6, duration: D * 3, stack: 1, stackPct: 0, memory: "La colada que saltó" },
  { id: "carbonera_ardio", label: "Se le quemó la carbonera", mood: -3, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "manos_tiemblan", label: "Le tiemblan las manos por el humo blanco", mood: -4, duration: D * 6, stack: 1, stackPct: 0, memory: "El humo que huele a ajo" },
  // Fase 10, tramo 10d (src/core/fuerza): quien duerme cerca del martillo del río.
  { id: "martillo_noche", label: "Durmió con el golpe del martillo del río", mood: -3, duration: D / 2, stack: 1, stackPct: 0, memory: null },
  // Salas equipadas, parte 1 (systems/salas.ts, 2026-12-25; agregados al final: el orden se guarda): comer en un
  // comedor cuidado o digno (sobre el +3 de comio_en_comedor; cuenta solo la mejor sala del día).
  { id: "comio_a_la_mesa", label: "Comió sentado a la mesa, con luz", mood: 1, duration: D, stack: 1, stackPct: 0, memory: null },
  { id: "comio_en_sala_digna", label: "Comió en un comedor digno de los ancestros", mood: 3, duration: D, stack: 1, stackPct: 0, memory: null },
  // Salas equipadas, parte 2 (2026-12-25): despertar en un dormitorio cuidado (+2; en uno digno, el lugar_hermoso de
  // siempre, +5). Cuenta solo la mejor sala del día (comedor o dormitorio).
  { id: "desperto_en_cuarto_cuidado", label: "Despertó en un dormitorio cuidado, con su lámpara", mood: 2, duration: D / 2, stack: 1, stackPct: 0, memory: null },
  // Obras sin piedra (2026-12-25, systems/cuidados.ts): pisar una losa floja o un pasillo ahondado que nadie repuso.
  { id: "tropezo_en_lo_gastado", label: "Tropezó en un paso gastado que nadie repuso", mood: -1, duration: D / 4, stack: 1, stackPct: 0, memory: null },
  // Salas equipadas, parte 4 (2026-12-26, "Perder y recordar"): perder lo que tenía su sala, con su causa (lo vacío no
  // castiga; perder sí).
  { id: "sala_quemada", label: "El fuego quemó lo que tenía su sala", mood: -3, duration: D * 2, stack: 1, stackPct: 0, memory: null },
  { id: "sala_anegada", label: "El agua se llevó lo que tenía su sala", mood: -3, duration: D * 2, stack: 1, stackPct: 0, memory: null },
  { id: "sala_robada", label: "Los de fuera se llevaron lo mejor de su sala", mood: -4, duration: D * 3, stack: 1, stackPct: 0, memory: "El día que entraron" },
  { id: "arcon_roto", label: "Le rompieron el arcón en una pelea", mood: -5, duration: D * 3, stack: 1, stackPct: 0, memory: "El arcón que le rompieron" },
  // Muros de verdad, parte 6 (2026-12-26, systems/obras.ts; agregado al final: el orden se guarda): despertar en su casa
  // cuidada (+2, como el dormitorio cuidado; en una digna, el lugar_hermoso de siempre).
  { id: "desperto_en_su_casa", label: "Despertó en su casa, bajo techo y abrigado", mood: 2, duration: D / 2, stack: 1, stackPct: 0, memory: null },
] as const satisfies readonly ThoughtDef[];

export type ThoughtId = (typeof THOUGHTS)[number]["id"];
/** Índice de una plantilla por su id. */
export const THOUGHT_INDEX: ReadonlyMap<string, number> = new Map(THOUGHTS.map((t, i) => [t.id, i]));
export const thoughtDef = (i: number): ThoughtDef => THOUGHTS[i] as ThoughtDef;

// ---------------------------------------------------------------------------------------------
// Ánimo.
// ---------------------------------------------------------------------------------------------

/** Ánimo base: MOOD_BASE + (alegría - 50) / 5. */
export const MOOD_BASE = 12;
/** Cuánto se mueve el ánimo hacia su objetivo por pasada (cada 10 ticks). */
export const MOOD_STEP = 2;

export function moodLabel(mood: number, stress: number): string {
  if (stress >= 75) return "Al borde de una crisis";
  if (stress >= 45) return "Estresado";
  if (mood >= 60) return "Radiante";
  if (mood >= 30) return "Contento";
  if (mood >= 5) return "Tranquilo";
  if (mood >= -15) return "Inquieto";
  if (mood >= -40) return "Descontento";
  return "Desdichado";
}
