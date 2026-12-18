/**
 * Sustitución de variables en los textos del contenido (jugabilidad.md §6.3).
 * {a.nombre}, {a.oficio}, {a.o}, {cantidad}, {material}, {nivel}, {estacion}, {colonia}, {dias}, {poblacion}.
 */
import { SKILLS, SKILL_LABEL } from "../people/api";
import { SEASONS, dateOf } from "../calendar";
import type { Actor } from "../../content/types";
import type { EventsCtx } from "./ctx";
import { ROLE_INDEX, skillIndex } from "./conditions";

const VAR_RE = /\{([a-z]+)(?:\.([a-z]+))?\}/g;

/** Variables libres del momento (las de rol se resuelven con los actores). */
export function baseVars(ctx: EventsCtx, actors: readonly number[]): Record<string, string> {
  const sim = ctx.sim;
  const a = actors[0] >= 0 ? ctx.agentOf(actors[0]) : -1;
  const nivel = a >= 0 ? sim.map.zOf(sim.agents.pos[a]) : ctx.metrics.get("profundidad_max");
  return {
    nivel: String(nivel),
    estacion: SEASONS[dateOf(sim.tick).season],
    colonia: "la colonia",
    material: "piedra",
    poblacion: String(ctx.metrics.get("poblacion")),
  };
}

/** Mejor oficio de una persona (o el oficio clave del actor), en minúscula. */
function oficio(ctx: EventsCtx, p: number, actor: Actor | undefined): string {
  const people = ctx.people;
  let s = actor?.oficioClave ? skillIndex(actor.oficioClave) : -1;
  if (s < 0 && people) {
    let best = -1;
    for (let k = 0; k < SKILLS.length; k++) {
      const l = people.skillLevel(p, k);
      if (l > best) {
        best = l;
        s = k;
      }
    }
  }
  return s >= 0 ? SKILL_LABEL[SKILLS[s]].toLowerCase() : "su oficio";
}

export function fillText(ctx: EventsCtx, text: string, actors: readonly number[], vars: Record<string, string>, decl?: readonly Actor[]): string {
  if (!text.includes("{")) return text;
  return text.replace(VAR_RE, (all, a: string, b?: string) => {
    if (b !== undefined) {
      const ri = (ROLE_INDEX as Record<string, number>)[a];
      const p = ri === undefined ? -1 : actors[ri];
      if (p === undefined || p < 0) return "alguien";
      if (b === "nombre") return ctx.sim.names[p] ?? "alguien";
      if (b === "oficio") return oficio(ctx, p, decl?.find((d) => d.rol === a));
      if (b === "o") return "o"; // el módulo de personas no guarda género todavía
      return all;
    }
    return vars[a] ?? "";
  });
}
