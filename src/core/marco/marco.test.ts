/**
 * Fase 6c-3, tajada 2: "el fondo se abre al bajar" (src/core/marco). La escalera que llega al último nivel abre 6 más
 * en la Piedra Viva (tope 16 de `TOPES_POR_ERA`), de a 2 bloques por tick; el mapa crece sin cambiar un índice, lo
 * nuevo sale de lo hondo de 10f igual que lo que rehace el guardado, los caminos llegan abajo y guardar a mitad (mientras
 * se abre o después) y seguir es igual a no guardar.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile, Mark } from "../map";
import { registerSystems, pathfinderOf } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { marcoOf } from "./index";
import { ganchosEdades } from "../edades/api";
import { mapaBase } from "../worldgen-hondo";
import { generateMap } from "../worldgen";
import { checkSaveResume } from "../testing/guardado";
import { newStrategy, strategyDay, type StrategyState } from "../testing/estrategia";
import { generateWorld } from "../world/gen";
import { siteAt, suggestSites } from "../world/eval";

/** Partida de hoy con una escalera de la superficie al nivel 9 junto al campamento. */
function partida(seed = 3): { sim: Sim; sx: number; sy: number } {
  const sim = new Sim({ seed });
  registerSystems(sim);
  const m = sim.map;
  const sx = (m.w >> 1) + 3, sy = m.h >> 1;
  for (let z = 0; z < m.d; z++) m.setTile(m.idx(sx, sy, z), Tile.Stair);
  return { sim, sx, sy };
}

function correr(sim: Sim, n: number): void {
  for (let t = 0; t < n; t++) sim.step();
}

describe("el fondo se abre al bajar (6c-3)", () => {
  it("sin escalera al fondo, nada cambia: ni el alto, ni el bloque, ni lo hondo", () => {
    const sim = new Sim({ seed: 3 });
    registerSystems(sim);
    correr(sim, 600);
    expect(sim.map.d).toBe(10);
    expect(sim.saveHooks.has("marco")).toBe(false);
    expect(ganchosEdades(sim).hondo).toBeFalsy();
  });

  it("la escalera al nivel 10 abre hasta el 16 de a 2 bloques por tick; lo nuevo es lo hondo de 10f", () => {
    const { sim, sx, sy } = partida();
    const m = sim.map;
    const antes = m.tiles.slice();
    let t = 0;
    while (m.d === 10 && t < 2000) {
      sim.step();
      t++;
    }
    expect(m.d).toBe(16);
    // 64 bloques por nivel × 6 niveles / 2 por tick: unos 192 ticks después de la hora en que se vio la escalera.
    expect(t).toBeGreaterThan(190);
    expect(t).toBeLessThan(300);
    expect(marcoOf(sim)!.aperturas).toBe(1);
    expect(sim.saveHooks.has("marco")).toBe(false);
    expect(ganchosEdades(sim).hondo).toBeTruthy();
    // Ningún índice de arriba cambió de casilla (salvo lo que la colonia tocó en el camino).
    let iguales = 0;
    for (let i = 0; i < antes.length; i++) if (m.tiles[i] === antes[i]) iguales++;
    expect(iguales / antes.length).toBeGreaterThan(0.99);
    // Lo de abajo es lo que rehace el guardado con la semilla (el generador 4).
    const base = mapaBase(m.w, m.h, 16, sim.seed, sim.site);
    const plane = m.w * m.h;
    for (let i = 10 * plane; i < m.size; i++) {
      expect(m.tiles[i]).toBe(base.tiles[i]);
      expect(m.mats[i]).toBe(base.mats[i]);
    }
    // Y lo de arriba del generador 4 es el de siempre.
    const hoy = generateMap(m.w, m.h, 10, sim.seed, sim.site);
    for (let i = 0; i < 10 * plane; i += 97) expect(base.tiles[i]).toBe(hoy.tiles[i]);
    // La era no da para más: la escalera al nuevo fondo no abre otra vez.
    for (let z = 10; z < 16; z++) m.setTile(m.idx(sx, sy, z), Tile.Stair);
    correr(sim, 300);
    expect(m.d).toBe(16);
    // Los caminos llegan de la superficie al nivel 15 por la escalera.
    const pf = pathfinderOf(sim)!;
    expect(pf.reachable(m.idx(sx, sy, 0), m.idx(sx, sy, 15))).toBe(true);
    expect(pf.path(m.idx(sx, sy, 0), m.idx(sx, sy, 15))?.length).toBe(15);
  });

  it("guardar mientras se abre o después y seguir es igual a no guardar", () => {
    const corrida = (cortes: number[]): number[] => {
      let { sim, sx, sy } = partida(5);
      let tick = 0;
      for (const paso of [120, 160, 400, 900, 1500]) {
        correr(sim, paso - tick);
        tick = paso;
        if (paso === 400) {
          // Ya abierto: se cava abajo (escalera y una sala en el nivel 12) para que la colonia use lo nuevo.
          expect(sim.map.d).toBe(16);
          for (let z = 10; z <= 12; z++) sim.designate(sx, sy, sx, sy, z, Mark.Stair);
          sim.designate(sx + 1, sy - 2, sx + 5, sy + 2, 12, Mark.Dig);
        }
        if (cortes.includes(paso)) {
          sim = loadSim(saveSim(sim));
          registerSystems(sim);
        }
      }
      let cavadas = 0;
      for (let x = sx + 1; x <= sx + 5; x++) if (sim.map.walkable(sim.map.idx(x, sy, 12))) cavadas++;
      return [stateHash(sim), sim.map.d, cavadas];
    };
    const sin = corrida([]);
    expect(sin[1]).toBe(16);
    expect(sin[2]).toBeGreaterThan(0);
    // 120: mientras se abre (la escalera se ve en la hora 2 y el búfer tarda unos 192 ticks); 400 y 900: después.
    expect(corrida([120, 400, 900])).toEqual(sin);
    expect(corrida([160])).toEqual(sin);
  }, 120_000);

  it("con mundo y la estrategia de las pruebas: guardar antes, durante y después de abrir sigue igual, tick a tick", () => {
    const world = generateWorld(11);
    const st = suggestSites(world)[0];
    const r = checkSaveResume({
      sim: { seed: 11, colonists: 10, site: siteAt(world, st.x, st.y) },
      setup: (sim) => {
        const m = sim.map;
        const sx = (m.w >> 1) + 3, sy = m.h >> 1;
        for (let z = 0; z < m.d; z++) m.setTile(m.idx(sx, sy, z), Tile.Stair);
      },
      newState: () => ({ s: newStrategy(), hondo: false }),
      daily: (sim, state) => {
        const e = state as { s: StrategyState; hondo: boolean };
        strategyDay(sim, e.s);
        const m = sim.map;
        if (m.d > 10 && !e.hondo) {
          e.hondo = true;
          const sx = (m.w >> 1) + 3, sy = m.h >> 1;
          for (let z = 10; z <= 14; z++) sim.designate(sx, sy, sx, sy, z, Mark.Stair);
          sim.designate(sx + 1, sy - 3, sx + 6, sy + 3, 13, Mark.Dig);
          sim.designate(sx - 6, sy - 1, sx - 1, sy + 1, 14, Mark.Dig);
        }
      },
      ticks: 2 * 1200 + 600,
      saves: [200, 1400],
      every: 60,
    });
    expect(r.diverged).toBeNull();
    const m = r.reference.map;
    expect(m.d).toBe(16);
    // La colonia bajó a lo nuevo: la escalera del nivel 10 al 14 y algo de la sala del 13 están cavadas.
    const sx = (m.w >> 1) + 3, sy = m.h >> 1;
    let abajo = 0;
    for (let z = 10; z <= 14; z++) if (m.tiles[m.idx(sx, sy, z)] === Tile.Stair) abajo++;
    expect(abajo).toBeGreaterThan(1);
  }, 300_000);

  it("{ marco: false } y los mapas chicos no crecen", () => {
    const sim = new Sim({ seed: 3 });
    registerSystems(sim, { marco: false });
    const m = sim.map;
    for (let z = 0; z < m.d; z++) m.setTile(m.idx(70, 64, z), Tile.Stair);
    correr(sim, 600);
    expect(m.d).toBe(10);
    const chico = new Sim({ w: 40, h: 40, d: 5, seed: 3, colonists: 3 });
    registerSystems(chico);
    for (let z = 0; z < 5; z++) chico.map.setTile(chico.map.idx(22, 20, z), Tile.Stair);
    correr(chico, 300);
    expect(chico.map.d).toBe(5);
  });
});
