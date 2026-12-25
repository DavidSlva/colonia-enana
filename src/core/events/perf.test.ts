/**
 * Rendimiento del módulo de eventos con 500 colonos en 128×128×10 (EXP-08 CA): la parte de eventos
 * (métricas, encargos y director) cuesta en promedio mucho menos de 0,1 ms por tick.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile, Mark } from "../map";
import { registerSystems } from "../systems";
import { eventsOf } from ".";
import { perfLimit, mejorDe } from "../testing/perf";

describe("eventos: rendimiento", () => {
  it("500 colonos: métricas + encargos + director < 0,1 ms por tick de media, mientras se excava", () => {
    // La partida es determinista: si la máquina cargada frena la corrida, se juega otra igual (hasta tres) y cuenta la
    // mejor media (COSTO-01). 0,1 ms con PERF=1; con la suite en paralelo, holgado (AUD6-09: sola mide ~40 µs, con
    // carga hasta ~120 µs).
    const tope = perfLimit(0.1);
    let fired = 0;
    const { perTick } = mejorDe({ perTick: tope }, () => {
      const sim = new Sim({ w: 128, h: 128, d: 10, seed: 7, colonists: 0 });
      const m = sim.map;
      for (let k = 0; k < 500; k++) {
        const i = m.idx(39 + (k % 25) * 2, 44 + Math.floor(k / 25) * 2, 0);
        m.tiles[i] = Tile.Open;
        sim.spawn(i);
      }
      for (let s = 0; s < 16; s++) {
        const x = 24 + (s % 4) * 26;
        const y = 24 + Math.floor(s / 4) * 26;
        for (let z = 0; z <= 3; z++) {
          if (z > 0) sim.designate(x - 3, y - 3, x + 3, y + 3, z, Mark.Dig);
          m.marks[m.idx(x, y, z)] = Mark.None;
          sim.designate(x, y, x, y, z, Mark.Stair);
        }
      }
      registerSystems(sim);
      sim.stock.food = 100000;
      const ev = eventsOf(sim)!;
      let spent = 0;
      const wrap = (o: { run(): void }) => {
        const run = o.run.bind(o);
        o.run = () => {
          const t = performance.now();
          run();
          spent += performance.now() - t;
        };
      };
      wrap(ev.goals);
      wrap(ev.director);
      const TICKS = 3000;
      for (let k = 0; k < TICKS; k++) sim.step();
      fired = ev.state.eventsFired;
      return { perTick: spent / TICKS };
    });
    console.log(`eventos: ${(perTick * 1000).toFixed(1)} µs por tick de media; ${fired} eventos`);
    expect(perTick).toBeLessThan(tope);
  }, 120_000);
});
