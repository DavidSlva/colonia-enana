import { describe, it, expect } from "vitest";
import { perfLimit } from "../testing/perf";
import { Sim } from "../sim";
import { Tile } from "../map";
import { installPeople } from "./index";

describe("personas: rendimiento", () => {
  it("500 personas detalladas cuestan mucho menos de 1 ms por tick", () => {
    const sim = new Sim({ w: 128, h: 128, d: 10, seed: 7, colonists: 0 });
    const m = sim.map;
    // 500 colonos en grupos densos (lo peor para el sistema social), repartidos en 3 niveles.
    for (let k = 0; k < 500; k++) {
      const x = 30 + (k % 25) * 2;
      const y = 30 + Math.floor(k / 25) * 2;
      const i = m.idx(x, y, k % 3);
      m.tiles[i] = Tile.Open;
      sim.spawn(i);
    }
    const people = installPeople(sim);
    expect(people.count).toBe(500);
    // Movimiento barato para que cambien los vecinos.
    const move = () => {
      for (let a = 0; a < 500; a++) if ((sim.tick + a) % 7 === 0) sim.agents.pos[a] += sim.tick % 2 ? 1 : -1;
    };
    for (let k = 0; k < 400; k++) sim.step(); // calentamiento
    const N = 4000;
    let worst = 0;
    const t0 = performance.now();
    for (let k = 0; k < N; k++) {
      const t = performance.now();
      sim.step();
      if (k >= 200) worst = Math.max(worst, performance.now() - t);
      move();
    }
    const avg = (performance.now() - t0) / N;
    let rel = 0;
    for (let p = 0; p < 500; p++) rel += people.card(p).relations.length;
    console.log(`[perf personas] 500 N0: ${avg.toFixed(4)} ms/tick de media (peor tick tras 200, ${worst.toFixed(2)} ms), ${rel} relaciones, ${sim.cards.length} cartas`);
    expect(avg).toBeLessThan(perfLimit(1));
  }, 60_000);
});
