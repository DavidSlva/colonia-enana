/**
 * N1 real y barato (systems/n1.ts): la cuadrilla se mueve, trabaja el tablero, recolecta, sube a N0 cuando hay
 * lugar o cuando importa, y todo es determinista.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile, Mark } from "../map";
import { Activity, Tier } from "../agents";
import { registerSystems, crewOf } from ".";
import { stateHash } from "../hash";
import { People } from "../people";
import { DETAIL_CAP } from "../people/life";
import { TICKS_PER_DAY } from "../calendar";

/** 500 N0 reclutados (no toman trabajos) y `n1` N1 en un campamento abierto. */
function camp(n1: number, seed = 5) {
  const sim = new Sim({ w: 64, h: 64, d: 3, seed, colonists: DETAIL_CAP });
  const m = sim.map;
  for (let y = 1; y < 63; y++) for (let x = 1; x < 63; x++) m.tiles[m.idx(x, y, 0)] = Tile.Open;
  for (let y = 1; y < 63; y++) for (let x = 1; x < 63; x++) m.tiles[m.idx(x, y, 1)] = Tile.Rock;
  const spots = sim.freeSpotsNear(32, 32, 0, 600);
  for (let k = 0; k < n1; k++) sim.spawn(spots[(k * 3) % spots.length], Tier.Simple);
  registerSystems(sim, { events: false });
  for (let a = 0; a < DETAIL_CAP; a++) sim.apply({ type: "draft", agent: a, on: true });
  sim.stock.food = 100_000;
  return { sim, m, people: sim.people as People };
}

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};

describe("N1: la cuadrilla", () => {
  it("se mueven sin caminos, trabajan el tablero y recolectan", () => {
    const { sim, m } = camp(60);
    const first = DETAIL_CAP;
    const before = Array.from(sim.agents.pos.slice(first, first + 60));
    // Una franja de roca en la superficie para excavar.
    for (let x = 10; x < 20; x++) m.tiles[m.idx(x, 10, 0)] = Tile.Rock;
    sim.designate(10, 10, 19, 10, 0, Mark.Dig);
    const stone = sim.stock.stone;
    const food = sim.stock.food;
    run(sim, TICKS_PER_DAY);
    const moved = Array.from(sim.agents.pos.slice(first, first + 60)).filter((p, k) => p !== before[k]).length;
    expect(moved).toBeGreaterThan(30);
    let dug = 0;
    for (let x = 10; x < 20; x++) if (m.tiles[m.idx(x, 10, 0)] === Tile.Open) dug++;
    expect(dug).toBe(10);
    expect(sim.stock.stone).toBeGreaterThanOrEqual(stone + 10);
    const crew = crewOf(sim)!;
    expect(crew.stats.jobsDone).toBeGreaterThanOrEqual(10);
    expect(crew.stats.food).toBeGreaterThan(0);
    // Los N0 reclutados no hicieron nada: lo cavó la cuadrilla. Siguen siendo N1.
    for (let a = first; a < first + 60; a++) expect(sim.agents.tier[a]).toBe(Tier.Simple);
    // Comen: 560 bocas, menos lo recolectado (la cuadrilla no cubre lo que come).
    expect(sim.stock.food).toBeLessThan(food);
  }, 60_000);

  it("con el cupo lleno, un N1 embarazado sube a N0 y baja el N0 que menos importa", () => {
    const { sim, people } = camp(20);
    const ag = sim.agents;
    // Los reclutados importan (no bajan): se liberan los últimos 50.
    for (let a = DETAIL_CAP - 50; a < DETAIL_CAP; a++) sim.apply({ type: "draft", agent: a, on: false });
    // Pasan los 2 días de histéresis.
    run(sim, 2 * TICKS_PER_DAY + 10);
    let w = -1;
    for (let a = DETAIL_CAP; a < DETAIL_CAP + 20; a++) if (people.sex[ag.nameId[a]] === 0 && ag.tier[a] === Tier.Simple) w = a;
    expect(w).toBeGreaterThanOrEqual(0);
    people.pregUntil[ag.nameId[w]] = sim.tick + 10 * TICKS_PER_DAY;
    run(sim, TICKS_PER_DAY);
    expect(ag.tier[w]).toBe(Tier.Detailed);
    ag.tierLists();
    let n0 = 0;
    for (let k = 0; k < ag.n0Count; k++) if (ag.activity[ag.n0[k]] !== Activity.Dead) n0++;
    expect(n0).toBe(DETAIL_CAP);
    expect(crewOf(sim)!.stats.swaps).toBeGreaterThanOrEqual(1);
  }, 60_000);

  it("con lugar en N0, los N1 suben en la pasada de vida", () => {
    const sim = new Sim({ w: 32, h: 32, d: 2, seed: 3, colonists: 4 });
    const spots = sim.freeSpotsNear(16, 16, 0, 10);
    const a = sim.spawn(spots[8], Tier.Simple);
    registerSystems(sim, { events: false });
    run(sim, TICKS_PER_DAY);
    expect(sim.agents.tier[a]).toBe(Tier.Detailed);
  });

  it("es determinista: misma semilla, misma huella", () => {
    const one = () => {
      const { sim, m } = camp(80, 9);
      for (let x = 5; x < 30; x++) m.tiles[m.idx(x, 5, 0)] = Tile.Rock;
      sim.designate(5, 5, 29, 5, 0, Mark.Dig);
      run(sim, TICKS_PER_DAY);
      return stateHash(sim);
    };
    expect(one()).toBe(one());
  }, 60_000);
});
