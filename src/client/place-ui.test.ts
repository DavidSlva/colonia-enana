import { describe, it, expect } from "vitest";
import { GameMap, Tile } from "../core/map";
import { waterNear } from "../core/systems/farms";
import { FARM_WATER_RADIUS } from "../core/systems/tuning";
import { waterMask } from "./farm-water";
import { tileCardHtml, plural, dangerStoreHtml } from "./place-ui";
import type { TileMsg } from "../core/protocol";

describe("LUGAR-01: máscara de agua para la herramienta Huerto", () => {
  it("coincide casilla a casilla con farms.ts waterNear", () => {
    const m = new GameMap(40, 30, 3);
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < m.size; i++) m.tiles[i] = rnd() < 0.02 ? Tile.Water : rnd() < 0.5 ? Tile.Rock : Tile.Open;
    for (let z = 0; z < 3; z++) {
      const mask = waterMask(m.tiles, m.w, m.h, z, FARM_WATER_RADIUS);
      for (let y = 0; y < m.h; y++)
        for (let x = 0; x < m.w; x++) expect(mask[y * m.w + x], `${x},${y},${z}`).toBe(waterNear(m, m.idx(x, y, z)) ? 1 : 0);
    }
  });
  it("sin agua en el nivel, nada se aclara", () => {
    const m = new GameMap(16, 16, 1);
    expect(waterMask(m.tiles, 16, 16, 0, 3).some((v) => v)).toBe(false);
  });
});

const base: TileMsg = { type: "tile", x: 1, y: 1, z: 2, tile: Tile.Rock, kind: "roca", mat: "", desc: "", dig: null, gives: [] };

describe("MAPA-02 y LUGAR-02: tarjeta de la casilla", () => {
  it("dos piedras distintas dan frases y durezas distintas", () => {
    const a = tileCardHtml({ ...base, mat: "diorita", desc: "Piedra sal y pimienta, la más dura de todas.", dig: { pct: 150, label: "muy lenta" }, gives: ["🪨 1 de piedra"] });
    const b = tileCardHtml({ ...base, mat: "arenisca", desc: "Piedra de granos de arena apretados. Se pica rápido.", dig: { pct: 70, label: "rápida" }, gives: ["🪨 1 de piedra"] });
    expect(a).toContain("Diorita");
    expect(a).toContain("muy lenta");
    expect(b).toContain("Arenisca");
    expect(b).toContain("rápida");
    expect(a).not.toBe(b);
  });
  it("un huerto seco en tierra seca dice que da la cuarta parte y por qué", () => {
    const h = tileCardHtml({
      ...base, tile: Tile.Farm, kind: "huerto",
      farm: { planted: true, perDay: 2, full: 8, yearPct: 25, water: false, radius: 3, dryPct: 25, season: "primavera", seasonNote: "" },
    });
    expect(h).toContain("Da la cuarta parte: no hay agua a 3 casillas");
    expect(h).toContain("uno entero da 8");
  });
  it("con agua cerca rinde entero", () => {
    const h = tileCardHtml({
      ...base, tile: Tile.Farm, kind: "huerto",
      farm: { planted: true, perDay: 8, full: 8, yearPct: 100, water: true, radius: 3, dryPct: 25, season: "verano", seasonNote: "" },
    });
    expect(h).toContain("rinde entero");
  });
});

describe("LUGAR-04: peligro en el almacén", () => {
  it("plurales de los animales", () => {
    expect(plural("garrón")).toBe("garrones");
    expect(plural("tragaluz")).toBe("tragaluces");
    expect(plural("ojoverde")).toBe("ojoverdes");
  });
  it("cuenta las fieras que rondan", () => {
    const h = dangerStoreHtml({ beasts: [{ name: "garrón", n: 2 }, { name: "ojoverde", n: 1 }], total: 3, hurt: 1, level: 70 });
    expect(h).toContain("<b>3</b> rondan ahora: 2 garrones, 1 ojoverde");
    expect(h).toContain("1 por fieras");
    expect(dangerStoreHtml({ beasts: [], total: 0, hurt: 0, level: 10 })).toBe("");
  });
});
