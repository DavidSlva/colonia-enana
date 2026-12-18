/**
 * CONTRATO de la fase 2 ("enanos como personas"). El módulo src/core/people lo implementa;
 * los sistemas (src/core/systems) y la interfaz (src/client) solo usan esta API.
 *
 * Una persona se identifica por su PersonId = agents.nameId[agentId] (índice en sim.names).
 * Los datos ricos (rasgos, valores, gustos, habilidades, recuerdos, relaciones) solo existen
 * para personas con nombre; los colonos N1 los conservan pero no los actualizan a menudo.
 */

/** Oficios. El orden es estable (se guarda en partidas): agregar al final, nunca reordenar. */
export const SKILLS = ["mineria", "agricultura", "construccion", "cocina", "artesania", "combate", "social", "medicina"] as const;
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
};

export interface Reason {
  label: string; // "Comió algo decente", "Durmió en el suelo"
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
}

/** Lo que el módulo de personas expone a la simulación. */
export interface PeopleAPI {
  /** Crea los datos de una persona nueva (determinista: usa sim.stream(`persona:${id}`)). */
  create(id: number): void;
  /** Nivel de habilidad 0..20. */
  skillLevel(id: number, skill: number): number;
  /** Suma experiencia (puede subir de nivel y avisar con sim.say). */
  addXp(id: number, skill: number, xp: number): void;
  /** Multiplicador de velocidad de trabajo en porcentaje entero (50..200), según habilidad y ánimo. */
  workSpeed(id: number, skill: number): number;
  /** ¿Está en crisis y no acepta trabajos? */
  inBreak(id: number): boolean;
  /** Registra un recuerdo/pensamiento que afecta el ánimo (por id de plantilla de people/data). */
  addThought(id: number, thought: string, otherId?: number): void;
  /** Ánimo actual -100..100. */
  mood(id: number): number;
  /** Ficha completa para la interfaz. */
  card(id: number): PersonCard;
}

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
}
