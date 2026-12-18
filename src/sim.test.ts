import { describe, it, expect } from "vitest";
import { newGame, step, designate } from "./sim";
import { Tile, idx } from "./world";
import { findPath } from "./path";

describe("simulación", () => {
  it("los colonos excavan una casilla designada junto a la cueva", () => {
    const g = newGame(42);
    const w = g.world;
    const x = Math.floor(w.w / 2) + 4; // justo fuera de la cueva inicial
    const y = Math.floor(w.h / 2);
    w.tiles[idx(w, x, y)] = Tile.Rock;
    designate(g, x, y, true);
    for (let i = 0; i < 300; i++) step(g);
    expect(w.tiles[idx(w, x, y)]).toBe(Tile.Floor);
    expect(g.stock.stone).toBeGreaterThan(0);
  });

  it("encuentra un camino dentro de la cueva", () => {
    const g = newGame(1);
    const cx = Math.floor(g.world.w / 2);
    const cy = Math.floor(g.world.h / 2);
    const p = findPath(g.world, { x: cx - 3, y: cy }, (x, y) => x === cx + 3 && y === cy);
    expect(p).not.toBeNull();
    expect(p!.length).toBe(6);
  });
});
