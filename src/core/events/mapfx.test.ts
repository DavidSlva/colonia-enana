/**
 * Efectos de los eventos sobre el mapa (mapfx.ts): nadie queda emparedado. Un derrumbe que cierra la única salida de
 * un hueco chico saca a quien estaba adentro, y nadie se saca a otro hueco cerrado (lo vio "la sed no frustra").
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { evacuate } from "./mapfx";
import type { EventsCtx } from "./ctx";

describe("derrumbes sin emparedados", () => {
  it("quien queda en un hueco cerrado sale a la galería, no a otro hueco", () => {
    const sim = new Sim({ w: 24, h: 24, d: 3, seed: 1, colonists: 2 });
    const m = sim.map;
    for (let i = m.w * m.h; i < 2 * m.w * m.h; i++) m.tiles[i] = Tile.Rock;
    // Galería ancha (x 1..22, y 10..13) y dos huecos de una casilla al norte, unidos a ella por (8,9) y (10,9).
    for (let y = 10; y <= 13; y++) for (let x = 1; x <= 22; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
    for (const [x, y] of [[8, 9], [8, 8], [10, 9], [10, 8]]) m.tiles[m.idx(x, y, 1)] = Tile.Open;
    m.version++;
    const a = 0;
    sim.agents.pos[a] = m.idx(8, 8, 1);
    // Se derrumba lo que unía los dos huecos con la galería (y el resto de la galería cerca).
    const changed = new Set<number>();
    for (const [x, y] of [[8, 9], [10, 9], [7, 10], [8, 10], [9, 10], [10, 10], [11, 10]]) {
      const i = m.idx(x, y, 1);
      m.setTile(i, Tile.Rock);
      changed.add(i);
    }
    const moved: [number, number][] = [];
    const ctx = { sim, hooks: { relocate: (ag: number, pos: number) => { moved.push([ag, pos]); sim.agents.pos[ag] = pos; } } } as unknown as EventsCtx;
    const out = evacuate(ctx, changed);
    expect(out).toContain(sim.agents.nameId[a]);
    const p = sim.agents.pos[a];
    expect(m.zOf(p)).toBe(1);
    expect(m.yOf(p)).toBeGreaterThanOrEqual(10); // en la galería
    expect([m.idx(8, 8, 1), m.idx(10, 8, 1)]).not.toContain(p);
  });
});
