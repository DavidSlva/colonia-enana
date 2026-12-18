import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems, stoneAgeOf, systemsState } from ".";
import { dateOf, TICKS_PER_DAY } from "../calendar";
import { newStrategy, strategyDay } from "../testing/estrategia";
import { Tile } from "../map";
import { JOB_FUEL } from "./worktypes";

describe("combustible para la hoguera (AUD3-02)", () => {
  it("con la estrategia simple la hoguera está encendida ≥ 80 % del tiempo en 2 años (mientras viva la colonia), también en invierno", () => {
    for (const seed of [11, 2026, 7]) {
      const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10 });
      registerSystems(sim);
      const s = newStrategy();
      let lit = 0, all = 0, wLit = 0, wAll = 0;
      for (let d = 0; d < 120; d++) {
        strategyDay(sim, s);
        for (let i = 0; i < TICKS_PER_DAY; i++) {
          sim.step();
          if (i % 100 !== 0 || sim.agents.alive === 0) continue; // sin nadie, nadie junta tallos: no cuenta
          const st = stoneAgeOf(sim)!;
          const winter = dateOf(sim.tick).season === 3;
          for (const f of st.hearthFuel) {
            all++;
            if (winter) wAll++;
            if (f > 0) {
              lit++;
              if (winter) wLit++;
            }
          }
        }
      }
      expect(all, `semilla ${seed}`).toBeGreaterThan(0);
      expect(lit / all, `semilla ${seed}`).toBeGreaterThanOrEqual(0.8);
      expect(wLit / wAll, `semilla ${seed} (invierno)`).toBeGreaterThanOrEqual(0.8);
    }
  }, 120_000);

  it("sin combustible y con un huerto, alguien junta tallos secos y la hoguera se vuelve a prender", () => {
    const sim = new Sim({ w: 24, h: 24, d: 2, seed: 4, colonists: 3 });
    registerSystems(sim);
    const m = sim.map;
    const free: number[] = [];
    for (let y = 8; y < 16 && free.length < 3; y++)
      for (let x = 8; x < 16 && free.length < 3; x++) if (m.tiles[m.idx(x, y, 0)] === Tile.Open) free.push(m.idx(x, y, 0));
    sim.stock.stone = 20;
    sim.apply({ type: "farm", x0: m.xOf(free[0]), y0: m.yOf(free[0]), x1: m.xOf(free[0]), y1: m.yOf(free[0]), z: 0 });
    sim.apply({ type: "hearth", x: m.xOf(free[2]), y: m.yOf(free[2]), z: 0 });
    const st = stoneAgeOf(sim)!;
    st.fuel = 0;
    st.hearthFuel[0] = 0;
    let sawJob = false;
    for (let t = 0; t < TICKS_PER_DAY && st.fuel === 0 && st.hearthFuel[0] === 0; t++) {
      sim.step();
      const jobs = systemsState(sim)!.jobs;
      for (let id = 0; id < jobs.high; id++) if (jobs.target[id] >= 0 && jobs.kind[id] === JOB_FUEL) sawJob = true;
    }
    expect(sawJob).toBe(true);
    for (let t = 0; t < 200; t++) sim.step();
    expect(st.hearthFuel[0]).toBeGreaterThan(0);
    expect(m.tiles[free[0]]).toBe(Tile.Farm); // el huerto sigue ahí
  });
});
