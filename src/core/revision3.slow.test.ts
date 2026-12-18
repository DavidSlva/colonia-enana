/**
 * Prueba lenta de la revisión de la fase 3 (`npm run test:lento`): 100 años con la estrategia simple en 3 semillas.
 *  - REV3-01: ninguna carta de arrebato sale con una sola opción y nadie pierde su obra más de 2 veces.
 *  - REV3-02: en cada década, ningún hecho (plantilla) ni protagonista ocupa más de ~15 % de los relatos vivos.
 *  - REV3-07: la mayoría muere de vejez, pero hay muertes por otras causas, cada una con su causa de fondo, y
 *    ninguna semilla se extingue.
 * Los números de cada semilla quedan en docs/decisiones.md ("Morir de otra cosa que de viejo").
 */
import { describe, it, expect } from "vitest";
import { playCentury } from "./testing/estrategia";
import { eventsOf } from "./events";
import { loreOf } from "./lore";
import { People, DEATH_CAUSES } from "./people/people";
import type { Sim } from "./sim";
import { parte, principal, compartir, tomar } from "./testing/reparto";

const SEEDS = [777, 42, 3];

/** Lo más que puede ocupar un hecho o un protagonista: 15 % de los relatos vivos (al menos 3). */
const cap = (n: number) => Math.max(3, Math.ceil(n * 0.15));

function storyShares(sim: Sim): { n: number; e: [string, number]; p: [string, number] } {
  const lore = loreOf(sim)!;
  const byE = new Map<string, number>();
  const byP = new Map<string, number>();
  for (const s of lore.st.stories) {
    byE.set(s.e, (byE.get(s.e) ?? 0) + 1);
    for (const q of new Set(s.p)) byP.set(sim.names[q] ?? "?", (byP.get(sim.names[q] ?? "?") ?? 0) + 1);
  }
  const top = (m: Map<string, number>): [string, number] => [...m].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  return { n: lore.st.stories.length, e: top(byE), p: top(byP) };
}

const totals: Record<string, number> = {};
/** Muertes por causa de cada semilla (las de este archivo o las de su parte, partes/revision3.semilla-*.slow.test.ts). */
const bySeed = new Map<number, Record<string, number>>();
function deathCauses(sim: Sim): Record<string, number> {
  const people = sim.people as People;
  const causes: Record<string, number> = {};
  for (let p = 0; p < people.count; p++) if (people.deathTick[p] > 0) causes[DEATH_CAUSES[people.deathCause[p]]] = (causes[DEATH_CAUSES[people.deathCause[p]]] ?? 0) + 1;
  return causes;
}

describe("revisión fase 3: arrebatos, relatos y causas de muerte en un siglo", () => {
  for (const seed of parte("semilla", SEEDS)) {
    it(`semilla ${seed}`, () => {
      let sim: Sim | null = null;
      const lonely: string[] = [];
      const lost = new Map<number, number>();
      const shares: string[] = [];
      const bad: string[] = [];
      const r = playCentury(
        seed,
        100,
        (d) => {
          const s = storyShares(sim!);
          shares.push(`año ${d.year}: ${s.n} relatos; más repetido ${s.e.join(" ×")}; protagonista ${s.p.join(" ×")}`);
          if (s.e[1] > cap(s.n)) bad.push(`año ${d.year}: hecho ${s.e[0]} ×${s.e[1]} de ${s.n}`);
          if (s.p[1] > cap(s.n)) bad.push(`año ${d.year}: protagonista ${s.p[0]} ×${s.p[1]} de ${s.n}`);
        },
        (s) => {
          sim = s;
          const add = s.addCard.bind(s);
          s.addCard = (c) => {
            if (/^(Un fuego en las manos|La cara de)/.test(c.title) && c.options.length < 2) lonely.push(c.title);
            if (c.title === "Manos vacías" && c.personId !== undefined) lost.set(c.personId, (lost.get(c.personId) ?? 0) + 1);
            return add(c);
          };
        },
      );
      const people = r.sim.people as People;
      const why = eventsOf(r.sim)!.state.deathWhy;
      const causes: Record<string, number> = {};
      const noWhy: string[] = [];
      for (let p = 0; p < people.count; p++) {
        if (people.deathTick[p] <= 0) continue;
        const c = DEATH_CAUSES[people.deathCause[p]];
        causes[c] = (causes[c] ?? 0) + 1;
        totals[c] = (totals[c] ?? 0) + 1;
        if (!why.get(p)) noWhy.push(`${r.sim.names[p]} (${c})`);
      }
      bySeed.set(seed, causes);
      compartir("semilla", seed, causes);
      console.log(
        `semilla ${seed}: ${r.sim.agents.alive} vivos, muertes ${JSON.stringify(causes)}, obras perdidas máx. por persona ${Math.max(0, ...lost.values())}\n  ${shares.join("\n  ")}`,
      );
      expect(r.extinctAt).toBeNull();
      expect(lonely).toEqual([]);
      expect(Math.max(0, ...lost.values())).toBeLessThanOrEqual(2);
      expect(bad).toEqual([]);
      expect(noWhy).toEqual([]);
    }, 900_000);
  }

  if (principal()) it("la mayoría muere de vejez, pero hay muertes por otras causas", () => {
    // Las semillas que corrieron en sus partes suman aquí lo que dejaron (o se juegan aquí si no corrieron).
    for (const seed of SEEDS)
      if (!bySeed.has(seed)) for (const [c, n] of Object.entries(tomar("semilla", seed, () => deathCauses(playCentury(seed, 100).sim)))) totals[c] = (totals[c] ?? 0) + n;
    const old = totals["vejez"] ?? 0;
    const other = Object.entries(totals).reduce((s, [k, v]) => (k === "vejez" ? s : s + v), 0);
    console.log(`totales: ${JSON.stringify(totals)}`);
    expect(other).toBeGreaterThan(0);
    expect(old).toBeGreaterThan(other);
  });
});
