import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile, Mark } from "../map";
import { Activity } from "../agents";
import { registerSystems, systemsState } from "./index";

describe("rendimiento", () => {
  it("500 colonos N0 en 128×128×10 con muchas designaciones", () => {
    const sim = new Sim({ w: 128, h: 128, d: 10, seed: 7, colonists: 0 });
    const m = sim.map;
    // 500 colonos repartidos en una rejilla de 25×20 (cada 2 casillas) en la superficie.
    for (let k = 0; k < 500; k++) {
      const x = 39 + (k % 25) * 2;
      const y = 44 + Math.floor(k / 25) * 2;
      const i = m.idx(x, y, 0);
      m.tiles[i] = Tile.Open;
      sim.spawn(i);
    }
    // Excavar toda la roca de la superficie y 16 pozos con escalera hasta z = 3, con salas de 7×7.
    sim.designate(0, 0, 127, 127, 0, Mark.Dig);
    for (let sy = 0; sy < 4; sy++)
      for (let sx = 0; sx < 4; sx++) {
        const x = 24 + sx * 26;
        const y = 24 + sy * 26;
        for (let z = 0; z <= 3; z++) {
          if (z > 0) sim.designate(x - 3, y - 3, x + 3, y + 3, z, Mark.Dig);
          m.marks[m.idx(x, y, z)] = Mark.None;
          sim.designate(x, y, x, y, z, Mark.Stair);
        }
      }
    registerSystems(sim);
    const st = systemsState(sim)!;
    for (let k = 0; k < 10; k++) sim.step(); // el barrido de marcas crea los trabajos
    const jobs0 = st.jobs.count;

    let worst = 0;
    const measure = (n: number) => {
      const t0 = performance.now();
      for (let k = 0; k < n; k++) {
        const t = performance.now();
        sim.step();
        worst = Math.max(worst, performance.now() - t);
      }
      return (performance.now() - t0) / n;
    };
    const first = measure(200);
    const second = measure(200);
    let working = 0;
    for (let a = 0; a < sim.agents.count; a++) if (sim.agents.job[a] >= 0) working++;
    console.log(
      `[perf] 500 N0, 128x128x10, ${jobs0} trabajos: ticks 10-210 ${first.toFixed(3)} ms/tick, ` +
        `ticks 210-410 ${second.toFixed(3)} ms/tick (peor tick ${worst.toFixed(2)} ms); con trabajo ${working}, trabajos restantes ${st.jobs.count}, ` +
        `piedra ${sim.stock.stone}, mineral ${sim.stock.ore}`,
    );
    expect(sim.agents.alive).toBe(500);
    expect(st.jobs.count).toBeLessThan(jobs0);
    expect(sim.agents.activity.subarray(0, 500).some((v) => v === Activity.Working)).toBe(true);
  }, 120_000);
});
