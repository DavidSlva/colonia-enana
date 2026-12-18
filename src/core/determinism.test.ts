import { describe, it, expect } from "vitest";
import { Sim, Command } from "./sim";
import { registerSystems } from "./systems";
import { stateHash } from "./hash";
import { TICKS_PER_YEAR } from "./calendar";
import { Mark } from "./map";

/** Órdenes de prueba: una mina, escaleras y huertos en momentos fijos. */
const SCRIPT: { tick: number; cmd: Command }[] = [
  { tick: 10, cmd: { type: "designate", x0: 10, y0: 10, x1: 20, y1: 14, z: 0, mark: Mark.Dig } },
  { tick: 20, cmd: { type: "designate", x0: 16, y0: 16, x1: 16, y1: 16, z: 0, mark: Mark.Stair } },
  { tick: 25, cmd: { type: "designate", x0: 16, y0: 16, x1: 16, y1: 16, z: 1, mark: Mark.Stair } },
  { tick: 400, cmd: { type: "designate", x0: 12, y0: 14, x1: 22, y1: 22, z: 1, mark: Mark.Dig } },
  { tick: 3000, cmd: { type: "farm", x0: 14, y0: 14, x1: 18, y1: 15, z: 0 } },
  { tick: 9000, cmd: { type: "designate", x0: 5, y0: 5, x1: 28, y1: 28, z: 1, mark: Mark.Dig } },
];

function run(ticks: number, commands: { tick: number; cmd: Command }[]): Sim {
  const sim = new Sim({ w: 32, h: 32, d: 3, seed: 2026, colonists: 5 });
  registerSystems(sim);
  let k = 0;
  const sorted = [...commands].sort((a, b) => a.tick - b.tick);
  for (let t = 0; t < ticks; t++) {
    while (k < sorted.length && sorted[k].tick === sim.tick) sim.apply(sorted[k++].cmd);
    sim.step();
  }
  return sim;
}

describe("determinismo", () => {
  it("la misma semilla y las mismas órdenes dan la misma colonia después de 10 años", () => {
    const ticks = 10 * TICKS_PER_YEAR;
    const a = run(ticks, SCRIPT);
    const b = run(ticks, SCRIPT);
    expect(stateHash(a)).toBe(stateHash(b));
    expect(a.log).toEqual(b.log);
    // La partida tiene que haber hecho algo de verdad.
    expect(a.stock.stone + a.stock.ore).toBeGreaterThan(0);
    expect(a.agents.alive).toBeGreaterThan(0); // la colonia sobrevive 10 años con huertos
  }, 300_000);

  it("repetir el registro de órdenes reproduce la partida", () => {
    const a = run(20_000, SCRIPT);
    const b = run(20_000, a.commandLog);
    expect(stateHash(b)).toBe(stateHash(a));
  }, 60_000);

  it("otra semilla da otra colonia", () => {
    const a = run(2000, SCRIPT);
    const b = new Sim({ w: 32, h: 32, d: 3, seed: 7, colonists: 5 });
    registerSystems(b);
    for (let t = 0; t < 2000; t++) b.step();
    expect(stateHash(b)).not.toBe(stateHash(a));
  });
});

describe("huella de estado (AUD2-02)", () => {
  const play = (cmds: Command[]) => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 2026, colonists: 5 });
    registerSystems(sim);
    sim.step();
    for (const c of cmds) sim.apply(c);
    return stateHash(sim);
  };
  it("una prioridad o un reclutamiento distinto cambia la huella; la misma secuencia da la misma", () => {
    const base = play([{ type: "priority", agent: 0, skill: 0, level: 1 }]);
    expect(play([{ type: "priority", agent: 0, skill: 0, level: 1 }])).toBe(base);
    expect(play([{ type: "priority", agent: 0, skill: 0, level: 4 }])).not.toBe(base);
    expect(play([{ type: "priority", agent: 0, skill: 0, level: 1 }, { type: "draft", agent: 1, on: true }])).not.toBe(base);
  });
  it("las cartas pendientes entran en la huella", () => {
    const a = new Sim({ w: 16, h: 16, d: 2, seed: 1, colonists: 2 });
    const b = new Sim({ w: 16, h: 16, d: 2, seed: 1, colonists: 2 });
    expect(stateHash(a)).toBe(stateHash(b));
    b.addCard({ title: "x", text: "y", options: [] });
    expect(stateHash(b)).not.toBe(stateHash(a));
  });
});
