/** El saber y la era hacia la pantalla (saber-data.ts): solo viajan cuando cambian y no cambian la partida (AUD5-01). */
import { describe, it, expect } from "vitest";
import { Sim } from "../core/sim";
import { registerSystems } from "../core/systems";
import { stateHash } from "../core/hash";
import { TICKS_PER_DAY } from "../core/calendar";
import { saberOf } from "../core/saber";
import { SaberEraFeed, candidatesOf, personSaberesOf } from "./saber-data";

const game = () => {
  const sim = new Sim({ w: 48, h: 48, d: 3, seed: 8, colonists: 8 });
  registerSystems(sim);
  return sim;
};
const steps = (sim: Sim, n: number) => {
  for (let t = 0; t < n; t++) sim.step();
};

describe("saber-data: el saber y la era viajan solo cuando cambian", () => {
  it("la primera foto lleva todo; las siguientes, nada hasta la pasada diaria o una orden", () => {
    const sim = game();
    const feed = new SaberEraFeed();
    const first = feed.next(sim);
    expect(first.saber).toBeTruthy();
    expect(first.era).toBeTruthy();
    steps(sim, 40);
    expect(feed.next(sim)).toEqual({});
    steps(sim, 3 * TICKS_PER_DAY);
    const later = feed.next(sim);
    expect(later.saber).toBeTruthy(); // pasó la pasada diaria del saber
    expect(later.era).toBeTruthy(); // y la de las eras
    expect(feed.next(sim)).toEqual({});
    // Una orden sube la versión: la foto siguiente lleva el saber.
    const line = feed.data!.lines[0];
    const c = candidatesOf(sim, line.id)[0];
    sim.apply({ type: "inquiry_assign", line: line.id, agent: c.agent });
    const after = feed.next(sim);
    expect(after.saber!.lines.find((l) => l.id === line.id)!.assignedAgent).toBe(c.agent);
    expect(after.era).toBeUndefined();
    feed.reset();
    expect(feed.next(sim).saber).toBeTruthy();
  });

  it("armar las vistas no cambia la partida", () => {
    const a = game();
    const b = game();
    const feed = new SaberEraFeed();
    for (let t = 0; t < 4 * TICKS_PER_DAY; t++) {
      a.step();
      b.step();
      if (t % 37 === 0) {
        feed.next(b);
        const d = feed.data!;
        if (d.lines[0]) candidatesOf(b, d.lines[0].id);
        personSaberesOf(b, b.agents.nameId[0], d);
      }
    }
    expect(stateHash(b)).toBe(stateHash(a));
  });

  it("la ficha dice qué porta y qué aprende, con el riesgo de la vista", () => {
    const sim = game();
    steps(sim, 2 * TICKS_PER_DAY);
    const feed = new SaberEraFeed();
    feed.next(sim);
    const s = saberOf(sim)!;
    const p = sim.agents.nameId[0];
    const list = personSaberesOf(sim, p, feed.data)!;
    expect(list.filter((x) => x.role === "porta").map((x) => x.id).sort()).toEqual(s.personKnows(p).sort());
    const learning = s.learningOf(p);
    expect(list.some((x) => x.role === "aprende")).toBe(!!learning);
  });
});
