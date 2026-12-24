/**
 * El plano en frío (decisión "El plano en frío" en docs/decisiones.md; cimiento 7). La pasada del plano corre una vez
 * por día: en el juego casi siempre corre sin optimizar, y la primera de una partida es la más cara (el intérprete, la
 * compilación perezosa y el compilador de fondo que todavía no terminó). La prueba de costo de plano.test.ts mide la
 * pasada ya caliente; esta mide la PRIMERA pasada en un proceso nuevo, que es lo que paga el juego.
 *
 * Va en su propio archivo a propósito: vitest corre cada archivo en un proceso aparte, así que aquí nada calentó el
 * plano antes. No agregues pruebas antes de esta que llamen a `generar()`: dejaría de medir en frío.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { registerSystems } from "./systems";
import { planoOf } from "./systems/plano";
import { stoneAgeOf } from "./systems/stoneage";
import { saveSim, loadSim } from "./save";
import { Mat } from "./materials";
import { HEARTH_COST } from "./systems/tuning";
import { perfLimit } from "./testing/perf";

/** La escena de la prueba de costo de plano.test.ts: 160 × 160, la sala con la hoguera en el nivel 1 y 500 enanos. */
function escena() {
  const w = 160;
  const sim0 = new Sim({ w, h: w, d: 3, seed: 1, colonists: 6 });
  const m0 = sim0.map;
  const c = w >> 1;
  for (let z = 0; z < m0.d; z++)
    for (let y = 0; y < m0.h; y++)
      for (let x = 0; x < m0.w; x++) {
        const i = m0.idx(x, y, z);
        const sala = z === 1 && Math.abs(x - c) <= 4 && Math.abs(y - c) <= 4;
        const galeria = z === 1 && ((x === c && y >= 6 && y <= w - 6) || (y === c && x >= 6 && x <= w - 6));
        const charco = z === 1 && x >= c + 12 && x <= c + 15 && y >= c - 12 && y <= c - 9;
        m0.tiles[i] = charco ? Tile.Water : z === 0 || sala || galeria ? Tile.Open : Tile.Rock;
        if (z > 0) m0.mats[i] = Mat.Granito;
      }
  for (let a = 0; a < sim0.agents.count; a++) sim0.agents.pos[a] = m0.idx(c - 3 + (a % 6), c + 2, 1);
  const sim = loadSim(saveSim(sim0));
  registerSystems(sim, { events: { director: false, goals: false } });
  const s = stoneAgeOf(sim)!;
  for (let k = 0; k < s.fauna.cap; k++) s.fauna.remove(k);
  sim.stock.stone = HEARTH_COST + 20;
  s.fuel = 200;
  sim.apply({ type: "hearth", x: c, y: c, z: 1 });
  const m = sim.map;
  for (let k = 0; k < 494; k++) sim.spawn(m.idx(c - 4 + (k % 9), c - 4 + (Math.floor(k / 9) % 9), 1));
  for (let k = 0; k < 2; k++) sim.step();
  return { sim, pl: planoOf(sim)! };
}

describe("el plano en frío (cimiento 7)", () => {
  it("la primera pasada de la partida, sin calentar, con 500 enanos y la ventana más grande, cuesta poco", () => {
    const { pl } = escena();
    const t = performance.now();
    pl.generar();
    const frio = performance.now() - t;
    // Las cuatro siguientes (los primeros días de la partida), todavía tibias.
    const t2 = performance.now();
    for (let k = 0; k < 4; k++) pl.generar();
    const tibias = (performance.now() - t2) / 4;
    console.log(`plano en frío: R = ${pl.radio()}, primera pasada ${frio.toFixed(3)} ms, las 4 siguientes ${tibias.toFixed(3)} ms (media)`);
    expect(pl.radio()).toBe(12);
    // Antes del arreglo la primera pasada costaba 15 a 35 ms con la máquina cargada (unos 11 ms solo en el intérprete);
    // ahora unos 6 ms de trabajo (8 ms solo en el intérprete), 11 a 27 ms con la máquina muy cargada.
    expect(frio).toBeLessThan(perfLimit(12));
    expect(tibias).toBeLessThan(perfLimit(4));
  });
});
