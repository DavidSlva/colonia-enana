/**
 * Registro de difuntos (REV3-03), del lado del worker: la lista de muertos (también los ya enterrados), la
 * lápida de cada uno y las muertes como líneas de la crónica. Todo sale de People (deathTick, deathCause,
 * linaje: se guardan con la partida) y de la causa de fondo del módulo de eventos (deathWhy).
 */
import type { Sim } from "../core/sim";
import { Activity } from "../core/agents";
import { People, DEATH_CAUSES } from "../core/people/people";
import { loreOf } from "../core/lore";
import type { GraveMsg, GraveSummary, ChronicleLine } from "../core/protocol";

function peopleOf(sim: Sim): People | null {
  return sim.people instanceof People ? sim.people : null;
}

/** Todos los muertos de la partida, del más reciente al más viejo. */
export function gravesOf(sim: Sim): GraveSummary[] {
  const p = peopleOf(sim);
  if (!p) return [];
  const out: GraveSummary[] = [];
  for (let k = 0; k < p.count; k++) {
    if (p.deathTick[k] <= 0) continue;
    out.push({ person: k, name: sim.names[k] ?? "?", cause: DEATH_CAUSES[p.deathCause[k]] ?? DEATH_CAUSES[0], tick: p.deathTick[k] - 1, age: p.ageOf(k) });
  }
  out.sort((a, b) => b.tick - a.tick || a.person - b.person);
  return out;
}

/** Colono vivo de cada persona pedida (para abrir su ficha desde la lápida). */
function livingAgents(sim: Sim, want: Set<number>): Record<number, number> {
  const out: Record<number, number> = {};
  const a = sim.agents;
  for (let i = 0; i < a.count; i++) if (a.tier[i] === 1 && a.activity[i] !== Activity.Dead && want.has(a.nameId[i])) out[a.nameId[i]] = i;
  return out;
}

/** La lápida de un difunto: fechas, causa y causa de fondo, linaje y relatos que lo nombran. */
export function graveOf(sim: Sim, person: number): GraveMsg | null {
  const p = peopleOf(sim);
  if (!p || person < 0 || person >= p.count || p.deathTick[person] <= 0) return null;
  const card = p.card(person);
  const l = card.lineage;
  const partners = card.relations.filter((r) => r.kind.startsWith("Pareja")).map((r) => ({ id: r.id, name: r.name, dead: p.deathTick[r.id] > 0 }));
  const kin = [l?.mother, l?.father, ...(l?.children ?? []), ...partners].filter((k): k is NonNullable<typeof k> => !!k);
  const lore = loreOf(sim);
  const stories = lore ? lore.st.stories.filter((s) => s.p.includes(person)).map((s) => s.ti) : [];
  return {
    type: "grave",
    person,
    name: card.name,
    age: card.age,
    born: p.born[person],
    death: card.death!,
    mother: l?.mother ?? null,
    father: l?.father ?? null,
    partners,
    children: l?.children ?? [],
    generation: l?.generation ?? 0,
    stories,
    kin: livingAgents(sim, new Set(kin.filter((k) => !k.dead).map((k) => k.id))),
  };
}

/** Las muertes como líneas de la crónica: "🪦 Murió X, de hambre, a los 34 años. <causa de fondo>". */
export function deathEntries(sim: Sim): ChronicleLine[] {
  const p = peopleOf(sim);
  if (!p) return [];
  const out: ChronicleLine[] = [];
  for (const g of gravesOf(sim)) {
    const why = p.deathWhyHook?.(g.person);
    out.push({
      tick: g.tick,
      text: `🪦 Murió ${g.name}, de ${g.cause}, a los ${g.age} años.${why ? ` ${why}` : ""}`,
      importance: g.cause === "vejez" ? 2 : 3,
      names: [g.name],
      grave: g.person,
    });
  }
  return out;
}
