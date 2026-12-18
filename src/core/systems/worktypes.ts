/**
 * Tipos de trabajo → oficios de SKILLS (src/core/people/api.ts).
 *  - Excavar y tallar escaleras → minería.
 *  - Cosechar y plantar (cuando existan como trabajos) → agricultura.
 *  - Acarrear: todavía no existe.
 */
import { SKILLS, type SkillName } from "../people/api";
import { Mark } from "../map";

export const NUM_SKILLS = SKILLS.length;
export const skillIndex = (s: SkillName): number => SKILLS.indexOf(s);
export const SKILL_MINERIA = skillIndex("mineria");
export const SKILL_AGRICULTURA = skillIndex("agricultura");

/** Oficio de un trabajo según su marca (hoy solo hay marcas de excavación: Dig y Stair). */
export function skillOfMark(_mark: Mark | number): number {
  return SKILL_MINERIA;
}
