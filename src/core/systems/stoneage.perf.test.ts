/**
 * Rendimiento de la Era de la Piedra Viva con 500 colonos: fauna llena (FAUNA_CAP), caza de todas las especies,
 * 16 hogueras encendidas con cocina y tallado. Mide solo los sistemas de stoneage.ts.
 */
import { describe, it, expect } from "vitest";
import { perfLimit } from "../testing/perf";
import { Sim } from "../sim";
import { Tile } from "../map";
import { registerSystems } from "./index";
import { stoneAgeOf, stoneAgeSystemOf } from "./stoneage";
import { NUM_SPECIES } from "./fauna";

import { FAUNA_CAP, FAUNA_GROWN_TICKS } from "./tuning";
import { TICKS_PER_DAY } from "../calendar";

describe("rendimiento: fauna, caza y fuego", () => {
  it("500 colonos, 48 animales cazados, 16 hogueras", () => {
    const sim = new Sim({ w: 128, h: 128, d: 10, seed: 7, colonists: 0 });
    const m = sim.map;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, 0)] = Tile.Open;
    for (let k = 0; k < 500; k++) sim.spawn(m.idx(39 + (k % 25) * 2, 44 + Math.floor(k / 25) * 2, 0));
    registerSystems(sim);
    sim.tick = 50 * TICKS_PER_DAY; // invierno: los garrones se quedan
    const s = stoneAgeOf(sim)!;
    const sys = stoneAgeSystemOf(sim)!;
    sim.stock.stone = 1000;
    sim.stock.food = 2000;
    s.fuel = 1000;
    for (let h = 0; h < 16; h++) sim.apply({ type: "hearth", x: 10 + (h % 4) * 30, y: 10 + Math.floor(h / 4) * 30, z: 0 });
    for (let sp = 0; sp < NUM_SPECIES; sp++) sim.apply({ type: "hunt_species", species: sp, level: 2 });
    let seq = 0;
    const refill = () => {
      for (let k = s.fauna.live; k < FAUNA_CAP; k++, seq++) s.fauna.add(seq % 2 === 0 ? 1 : 2, m.idx((seq * 37) % 128, (seq * 53) % 128, 0), -FAUNA_GROWN_TICKS);
    };
    refill();
    // Cronometrar solo los sistemas propios.
    let own = 0;
    for (const name of ["moveFauna", "runHunts", "lifeFauna", "runFire"] as const) {
      const f = sys[name].bind(sys);
      sys[name] = () => {
        const t = performance.now();
        f();
        own += performance.now() - t;
      };
    }
    const t0 = performance.now();
    const N = 1200;
    let live = 0;
    for (let k = 0; k < N; k++) {
      if (k % 50 === 0) refill(); // fauna siempre llena (fuera del cronómetro propio)
      sim.step();
      live += s.fauna.live;
    }
    const total = (performance.now() - t0) / N;
    const per = own / N;
    console.log(`[perf piedra] 500 N0: total ${total.toFixed(3)} ms/tick, fauna+caza+fuego ${per.toFixed(4)} ms/tick; animales (media) ${(live / N).toFixed(1)}, herramientas ${s.tools}, cocinadas ${s.cooked}`);
    expect(per).toBeLessThan(perfLimit(0.5));
  }, 120_000);
});
