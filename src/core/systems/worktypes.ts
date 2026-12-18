/**
 * Tipos de trabajo → oficios de SKILLS (src/core/people/api.ts).
 *  - Excavar y tallar escaleras → minería.
 *  - Enterrar un cadáver (cavar su tumba) → construcción.
 *  - Recolectar hongos silvestres (automático cuando falta comida, forage.ts) → agricultura.
 *  - Cosechar y plantar (cuando existan como trabajos) → agricultura.
 *  - Acarrear: todavía no existe.
 */
import { SKILLS, type SkillName } from "../people/api";
import { Mark } from "../map";

export const NUM_SKILLS = SKILLS.length;
export const skillIndex = (s: SkillName): number => SKILLS.indexOf(s);
export const SKILL_MINERIA = skillIndex("mineria");
export const SKILL_AGRICULTURA = skillIndex("agricultura");
export const SKILL_CONSTRUCCION = skillIndex("construccion");

/**
 * Tipo de trabajo que no sale de una marca del mapa: enterrar el cadáver que yace en la casilla.
 * Comparte `JobBoard.kind` con las marcas (Mark.Dig, Mark.Stair), así que no puede coincidir con
 * ningún valor de Mark.
 */
export const JOB_BURY = 16;

/**
 * Tipo de trabajo sin marca: recolectar los hongos silvestres de la casilla (REV2-01). Lo crea el
 * sistema de recolección (forage.ts) cuando la comida de la colonia baja; tampoco coincide con Mark.
 */
export const JOB_FORAGE = 17;

/** ¿El trabajo sale de una marca del mapa (Mark.Dig o Mark.Stair) y depende de ella? */
export function isMarkJob(kind: number): boolean {
  return kind === Mark.Dig || kind === Mark.Stair;
}

/** Oficio de un tipo de trabajo (marca del mapa o JOB_BURY). */
export function skillOfMark(mark: Mark | number): number {
  if (mark === JOB_BURY) return SKILL_CONSTRUCCION;
  if (mark === JOB_FORAGE) return SKILL_AGRICULTURA;
  return SKILL_MINERIA;
}

/**
 * Oficios que tienen al menos un tipo de trabajo hoy. La interfaz muestra botones de prioridad solo
 * para estos (decisión 2026-12-18 en docs/decisiones.md); al agregar un trabajo de otro oficio, hay que
 * sumarlo aquí y su columna aparece sola.
 */
export const ACTIVE_SKILLS: readonly number[] = [SKILL_MINERIA, SKILL_AGRICULTURA, SKILL_CONSTRUCCION];
