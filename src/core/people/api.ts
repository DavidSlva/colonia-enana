/**
 * CONTRATO de la fase 2 ("enanos como personas"). El módulo src/core/people lo implementa;
 * los sistemas (src/core/systems) y la interfaz (src/client) solo usan esta API.
 *
 * Una persona se identifica por su PersonId = agents.nameId[agentId] (índice en sim.names).
 * Los datos ricos (rasgos, valores, gustos, habilidades, recuerdos, relaciones) solo existen
 * para personas con nombre; los colonos N1 los conservan pero no los actualizan a menudo.
 */

/** Oficios. El orden es estable (se guarda en partidas): agregar al final, nunca reordenar. */
/**
 * Oficios. El ORDEN se guarda (columnas de personas y prioridades): se agrega al final. "pesca" (25 de diciembre de
 * 2026, decisión "La pesca por su cuenta"): antes pescar contaba como agricultura; el nivel de una partida vieja nace
 * del de agricultura (ver `People.deserialize`). Los oficios de antes de la pesca son `SKILLS_BASE`: solo ellos tiran
 * el azar de la persona al nacer, así las partidas de siempre salen iguales.
 */
export const SKILLS = ["mineria", "agricultura", "construccion", "cocina", "artesania", "combate", "social", "medicina", "pesca"] as const;
/** Oficios que existían antes de la pesca (los que tiran el azar al crear o nacer una persona). */
export const SKILLS_BASE = 8;
export type SkillName = (typeof SKILLS)[number];
export const SKILL_LABEL: Record<SkillName, string> = {
  mineria: "Minería",
  agricultura: "Agricultura",
  construccion: "Construcción",
  cocina: "Cocina",
  artesania: "Artesanía",
  combate: "Combate",
  social: "Trato social",
  medicina: "Medicina",
  pesca: "Pesca",
};

export interface Reason {
  label: string; // "Comió algo decente", "Durmió sobre la piedra pelada"
  value: number; // aporte al ánimo, por ejemplo -10 o +5
  untilTick?: number; // cuándo se olvida (si es temporal)
}

/** Ficha para la interfaz: todo en datos simples (se envía por postMessage). */
export interface PersonCard {
  id: number;
  name: string;
  age: number;
  mood: number; // -100..100
  moodLabel: string; // "Contento", "Estresado", "Al borde de una crisis"…
  stress: number; // 0..100
  reasons: Reason[]; // motivos del ánimo, de mayor a menor impacto
  breakState: string | null; // "Rabieta", "Melancolía"… o null
  traits: { label: string; value: number; description: string }[]; // solo los que se salen de lo neutro
  values: { label: string; value: number }[]; // solo los marcados
  likes: string[];
  fears: string[];
  skills: { skill: SkillName; label: string; level: number; passion: 0 | 1 | 2 }[];
  needs: { label: string; value: number }[]; // 0..100 (100 = satisfecha)
  relations: { id: number; name: string; opinion: number; kind: string }[];
  memories: { label: string; tick: number }[];
  lifeGoal: string;
  /** Solo si murió (REV2-05): causa ("hambre"), tick y frase para la ficha ("Murió de hambre el día 8 de primavera."). */
  /** Muerte: causa, tick, frase para la ficha y la causa de fondo si se sabe (REV3-04). */
  death?: { cause: string; tick: number; text: string; why?: string };
  // --- Fase 3: vida, linaje y generaciones (opcionales: la interfaz puede ignorarlos) ---
  /** "mujer" u "hombre" (solo importa para el embarazo). */
  sex?: "mujer" | "hombre";
  /** Etapa de la vida y qué puede hacer en ella ("Niña: juega y aprende de los adultos; no trabaja."). */
  stage?: { id: "niño" | "adulto" | "anciano"; label: string; text: string };
  /** Padres, hijos y generación (0 = fundadores). text: "Hija de Hilda Musgo y Olaf Brasa. Tiene 2 hijos." */
  lineage?: { mother: KinRef | null; father: KinRef | null; children: KinRef[]; generation: number; text: string };
  /** Embarazo en curso: el otro progenitor, el tick del parto y una frase ("Espera un hijo de Olaf para el día 4 de verano."). */
  pregnancy?: { father: string; dueTick: number; text: string };
  /** Lo heredado de sus padres, en frases ("El carácter colérico de su madre, Hilda Musgo"). */
  inherited?: string[];
}

/** Referencia a un pariente para la ficha y la crónica. */
export interface KinRef {
  id: number;
  name: string;
  dead: boolean;
}

/** Linaje de una persona para la crónica (ids de persona; -1 = desconocido o fundador). */
export interface Lineage {
  mother: number;
  father: number;
  children: number[];
  generation: number;
}

/** Lo que el módulo de personas expone a la simulación. */
export interface PeopleAPI {
  /** Crea los datos de una persona nueva (determinista: usa sim.stream(`persona:${id}`)). */
  create(id: number): void;
  /** Nivel de habilidad 0..20. */
  skillLevel(id: number, skill: number): number;
  /** Pasión por un oficio: 0 ninguna, 1 menor, 2 mayor (la tabla de prioridades la muestra). Opcional, solo lee. */
  passionOf?(id: number, skill: number): number;
  /** Suma experiencia (puede subir de nivel y avisar con sim.say). */
  addXp(id: number, skill: number, xp: number): void;
  /** Multiplicador de velocidad de trabajo en porcentaje entero (50..250), según habilidad, ánimo e inspiración. */
  workSpeed(id: number, skill: number): number;
  /** ¿Está en crisis (rabieta, melancolía, huida) y no acepta trabajos? El ánimo creativo no cuenta. */
  inBreak(id: number): boolean;
  /** Tipo de crisis o inspiración en curso (Break de people/data; 0 = ninguna). Opcional. */
  breakKind?(id: number): number;
  /** ¿Tiene un ánimo creativo (estado bueno: trabaja más rápido)? Opcional. */
  inspired?(id: number): boolean;
  /** Registra un recuerdo/pensamiento que afecta el ánimo (por id de plantilla de people/data). */
  addThought(id: number, thought: string, otherId?: number): void;
  /** Salas equipadas (2026-12-25): olvida ya un pensamiento (cuenta solo la mejor sala del día). Opcional. */
  olvidarThought?(id: number, thought: string): void;
  /** ¿Es `name` (nombre de material de src/core/materials.ts, "granito") su material favorito? Opcional (fase 4). */
  likesMaterial?(id: number, name: string): boolean;
  /** Ánimo actual -100..100. */
  mood(id: number): number;
  /** Ficha completa para la interfaz. */
  card(id: number): PersonCard;
  /**
   * Anota la muerte con su causa (para la ficha) y devuelve quiénes la lloran (nombres de pareja, familia y
   * amigos vivos). Lo llama systems/needs.ts (kill). Opcional.
   */
  recordDeath?(id: number, cause: string): string[];
  /** Motivo por el que no acepta trabajos (pausa de un evento, herida) o null. Opcional. */
  resting?(id: number): string | null;
  /** Qué hace en su rato libre si se ve ("Rezando", "Charlando con Ana", "Tallando una figurita") o null. Solo lee. */
  ocio?(id: number): string | null;
  // --- Fase 3: vida (opcionales) ---
  /** Etapa de la vida: 0 niño, 1 adulto, 2 anciano. */
  lifeStage?(id: number): number;
  /** ¿Puede hacer trabajos de este oficio a su edad? (los niños pequeños no trabajan; los mayores solo recolectan) */
  canWork?(id: number, skill: number): boolean;
  /** Colono que cuida a este niño (madre, padre u otro pariente adulto vivo), o -1. */
  guardianAgent?(id: number): number;
  /** Padres, hijos y generación, para la crónica. */
  lineage?(id: number): Lineage;
  /**
   * Carta propia para una muerte (la de vejez es neutra y cuenta su descendencia). null = la carta por defecto
   * de kill; false = sin carta (colonia grande: solo el registro). Lo llama systems/needs.ts (kill).
   */
  deathCard?(id: number, cause: string, mourners: string[]): Omit<EventCard, "id" | "tick"> | null | false;
}

/**
 * Gravedad de una carta (EXP-02/EXP-03): decide el color, el ícono y si la carta pausa el juego.
 * buena = azul, neutra = gris, mala = ámbar, amenaza = roja. Si falta, vale "neutra".
 */
export type CardGravity = "buena" | "neutra" | "mala" | "amenaza";

/** Carta de evento: una notificación con opciones, al estilo de RimWorld. */
export interface EventCard {
  id: number;
  tick: number;
  title: string;
  text: string;
  /** Opciones (vacío = solo "Entendido"). Elegir una manda la orden { type: "choose" }. */
  options: string[];
  /** Persona relacionada (para abrir su ficha), si aplica. */
  personId?: number;
  /** Gravedad (por defecto "neutra"). */
  gravity?: CardGravity;
  /** Respuesta a "¿Por qué pasó esto?": la causa en el mundo, en una frase (cartas del director). */
  cause?: string;
  /** Id de la plantilla de evento o meta que generó la carta (src/content), si aplica. */
  source?: string;
  /**
   * Espíritu de la roca de la carta (índice en el panteón de src/core/lore, pantheonView), si aplica: el dueño
   * de la esfera en las cartas que son señales (SENALES) y el espíritu nombrado en las de espíritus.
   */
  spiritId?: number;
  /** Carta informativa ya leída (orden "read_card", AUD3-01): no pide atención y se va sola a los 2 días. */
  read?: boolean;
  /**
   * REV5-07: lo que cada opción (mismo orden que `options`) le hace a los medidores de la era, por unos días
   * (crisis de la transición). `meter` es el id del medidor (Medidor de saber/api). Vacío si la opción no los toca.
   */
  optionEffects?: { meter: string; label: string; value: number; days: number }[][];
  /** Opción que se elige sola si nadie responde (índice; por defecto la que diga el director, o la primera). */
  auto?: number;
  /** Fase 6a: casilla de la obra que propone la carta (para "Ver dónde", sin mover la cámara a la fuerza). */
  lugar?: number;
  /** Fase 6a: la primera carta de propuesta lleva al pie el ajuste "¿Cuánto hacen solos?". */
  pie?: "autonomia";
  /**
   * Fase 6d (sucesos raros, src/core/events/rarezas): las cláusulas del "¿Por qué?", una por pieza (causa, lugar,
   * persona, desenlace), todas verdaderas al salir la carta. `cause` las trae juntas para las pantallas viejas.
   */
  porque?: string[];
  /** Fase 6d: grado de rareza, cuán raro es en palabras, sello de suerte y si es la señal (todavía no pasó nada). */
  rareza?: { grado: string; linea: string; sello?: string; suerte?: "buena" | "mala"; senal?: boolean };
  /**
   * Un juego desquiciado (2026-12-24, director): esta carta llegó pegada a otro golpe de pocas horas antes (id de la
   * carta que ya paró el juego) y va como "Mala noche: …" en la misma pausa: no vuelve a parar (autopause.ts).
   */
  junta?: number;
  /** Paso de era (2026-12-24): una línea bajo cada opción (lo que abre, cuesta y pierde cada forma). Viaja como `UICard.optionNotes`. */
  optionNotes?: string[];
  /**
   * Historia entre dos (2026-12-25, src/core/people/citas.ts): la causa con la cita real de lo que pasó entre las dos
   * personas de la carta. La pantalla la pone en lugar de `cause`/`porque`; es solo texto y `stateHash` no la cuenta.
   */
  cita?: { cause: string; porque?: string[] };
}
