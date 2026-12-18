import { describe, expect, it } from "vitest";
import { Tile } from "../core/map";
import { Activity } from "../core/agents";
import {
  CONTRAST_RULES, Kind, KIND_COUNT, N, E, S, W, UI, VARIANTS, autoMask, contrast, dwarfLook, dwarfSprite, hex,
  iconSprite, ICON_NAMES, kindOf, paintTile, terrainPalette, tileMask, creatureSprite, CREATURE_KINDS,
} from "./index";
import { SPECIES } from "../core/systems/fauna";

describe("arte procedural", () => {
  it("es determinista", () => {
    const pal = terrainPalette({ z: 3, maxZ: 9 });
    for (let k = 0; k < KIND_COUNT; k++)
      for (let v = 0; v < VARIANTS; v++)
        expect(paintTile(k as Kind, 5, v, 12, pal).px).toEqual(paintTile(k as Kind, 5, v, 12, terrainPalette({ z: 3, maxZ: 9 })).px);
    expect(dwarfSprite(42, Activity.Working, 1).px).toEqual(dwarfSprite(42, Activity.Working, 1).px);
    expect(dwarfLook(7)).toEqual(dwarfLook(7));
  });

  it("calcula máscaras de autotiling", () => {
    expect(autoMask(Kind.Rock, Kind.Floor, Kind.Rock, Kind.Floor, Kind.Rock)).toBe(N | S);
    expect(autoMask(Kind.Floor, Kind.Rock, Kind.Floor, Kind.Floor, Kind.Ore)).toBe(N | W);
    expect(autoMask(Kind.Water, Kind.Water, Kind.Floor, Kind.Void, Kind.Water)).toBe(E);
    // Fuera del mapa cuenta como roca maciza.
    const at = (x: number, y: number) => (x === 0 && y === 0 ? Tile.Rock : -1);
    expect(tileMask(at, 0, 0, 1)).toBe(0);
    expect(kindOf(Tile.Open, 0)).toBe(Kind.Grass);
    expect(kindOf(Tile.Open, 2)).toBe(Kind.Floor);
  });

  it("las paredes expuestas no son transparentes y los enanos tienen contorno", () => {
    const pal = terrainPalette();
    const t = paintTile(Kind.Rock, N | E | S | W, 0, 12, pal);
    expect(t.px.every((p) => p >>> 24 === 255)).toBe(true);
    const d = dwarfSprite(1, Activity.Idle);
    expect(d.px.some((p) => p >>> 24 === 0)).toBe(true);
    expect(d.px.some((p) => p >>> 24 === 255)).toBe(true);
    for (const n of ICON_NAMES) expect(iconSprite(n).px.some((p) => p >>> 24)).toBe(true);
    for (let s = 0; s < CREATURE_KINDS; s++)
      for (const f of [0, 1]) {
        const sp = creatureSprite(s, f);
        expect(sp.px.some((p) => p >>> 24 === 255)).toBe(true);
        expect(sp.px.some((p) => p >>> 24 === 0)).toBe(true);
      }
    expect(kindOf(Tile.Hearth, 2)).toBe(Kind.Hearth);
    expect(paintTile(Kind.Hearth, 0, 1, 12, pal).px.every((p) => p >>> 24 === 255)).toBe(true);
  });

  it("hay un dibujo por especie de la fauna", () => {
    expect(CREATURE_KINDS).toBe(SPECIES.length);
  });

  it("los tokens de interfaz cumplen el contraste mínimo", () => {
    for (const r of CONTRAST_RULES) expect(contrast(hex(UI[r.fg]), hex(UI[r.bg])), `${r.fg} sobre ${r.bg}`).toBeGreaterThanOrEqual(r.min);
  });
});
