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
  // Fase 6f: el suelo libre dice cuánto daría una casilla de bancal; el huerto ya hecho es un bancal con su tarjeta.
  it("suelo seco en tierra seca: dice que la roca da la cuarta parte, y regando a mano tres cuartos", () => {
    const h = tileCardHtml({
      ...base, tile: Tile.Open, kind: "suelo",
      farm: { planted: false, perDay: 0.23, full: 0.31, yearPct: 75, water: false, radius: 3, dryPct: 25, season: "primavera", seasonNote: "" },
    });
    expect(h).toContain("Si haces un bancal aquí");
    expect(h).toContain("Sin agua a 3 casillas: la roca da la cuarta parte, y regando a mano, tres cuartos.");
    expect(h).toContain("una entera da 0,31");
    expect(h).toContain("unas 3 casillas");
  });
  it("suelo con agua cerca: crece entero", () => {
    const h = tileCardHtml({
      ...base, tile: Tile.Open, kind: "suelo",
      farm: { planted: false, perDay: 0.31, full: 0.31, yearPct: 100, water: true, radius: 3, dryPct: 25, season: "verano", seasonNote: "" },
    });
    expect(h).toContain("crece entero");
  });
  it("el bancal: tres líneas, ¿Por qué?, Cultivo ▾ y Dejar vacío", () => {
    const h = tileCardHtml({
      ...base, tile: Tile.Farm, kind: "huerto",
      bancal: {
        pos: 5, line1: "Bollo de cueva · crece · madura en ~3 días", line2: "Crece al 50 %: le falta agua", line3: "Lo cuida Orla (Cultivar 3) · cama para 2 cosechas",
        pct: 50, icon: "agua", why: ["💧 Agua: mal.", "Arreglar otra cosa no lo hace crecer: manda la que falta."],
        crops: [{ id: 0, text: "Bollo de cueva · 50 % (agua)" }, { id: 1, text: "Barba de roca · 75 % (agua)" }], cropId: 0, fixed: false, fallow: false,
      },
    });
    expect(h).toContain("🌱 Bancal");
    expect(h).toContain("Crece al 50 %: le falta agua");
    expect(h).toContain("¿Por qué?");
    expect(h).toContain("manda la que falta");
    expect(h).toContain('data-crop="1"');
    expect(h).toContain('data-fallow="1"');
    expect(h).not.toContain("Si haces un bancal aquí");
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
