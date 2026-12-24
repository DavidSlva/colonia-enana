import { describe, expect, it } from "vitest";
import { Tile } from "../core/map";
import { Activity } from "../core/agents";
import {
  CONTRAST_RULES, Kind, KIND_COUNT, N, E, S, W, UI, VARIANTS, autoMask, contrast, dwarfLook, dwarfSprite, hex,
  iconSprite, ICON_NAMES, kindOf, paintTile, terrainPalette, tileMask, creatureSprite, CREATURE_KINDS,
} from "./index";
import { SPECIES, NUM_SPECIES_BASE } from "../core/systems/fauna";
import { MATERIAL_TINT, paintMaterialTile, tintSprite } from "./index";
import { pack, unpack, mix, scale } from "./color";
import { Mat, NUM_MATERIALS } from "../core/materials";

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

  it("los niños son más bajos que los adultos y los ancianos tienen canas (F3-VIDA-02)", () => {
    const height = (sp: ReturnType<typeof dwarfSprite>) => {
      let top = -1, bottom = -1;
      for (let y = 0; y < sp.h; y++)
        for (let x = 0; x < sp.w; x++)
          if (sp.alpha(x, y) > 0) {
            if (top < 0) top = y;
            bottom = y;
          }
      return bottom - top + 1;
    };
    for (const seed of [1, 7, 42]) {
      const adult = height(dwarfSprite(seed, Activity.Idle));
      const child = height(dwarfSprite(seed, Activity.Idle, 0, { stage: 0 }));
      expect(child).toBeLessThanOrEqual(adult - 3);
      // Un niño reclutado igual no lleva casco: no se lo puede reclutar.
      expect(dwarfSprite(seed, Activity.Idle, 0, { stage: 0, drafted: true }).px).toEqual(dwarfSprite(seed, Activity.Idle, 0, { stage: 0 }).px);
    }
    expect(dwarfSprite(3, Activity.Idle, 0, { stage: 2 }).px).not.toEqual(dwarfSprite(3, Activity.Idle).px);
  });

  it("hay un dibujo por especie de la fauna", () => {
    // El 2D quedó congelado (cimiento 5): las criaturas de la 8e (índices NUM_SPECIES_BASE en adelante) solo van en 3D.
    expect(CREATURE_KINDS).toBe(NUM_SPECIES_BASE);
    expect(SPECIES.length).toBeGreaterThanOrEqual(CREATURE_KINDS);
  });

  it("los materiales tiñen la casilla y los árboles llevan copa (fase 4)", () => {
    expect(MATERIAL_TINT.length).toBe(NUM_MATERIALS);
    const pal = terrainPalette({ z: 2, maxZ: 9 });
    const plain = paintTile(Kind.Rock, N, 1, 12, pal).px;
    const granito = paintMaterialTile(Kind.Rock, N, 1, 12, pal, Mat.Granito).px;
    const basalto = paintMaterialTile(Kind.Rock, N, 1, 12, pal, Mat.Basalto).px;
    expect(granito).not.toEqual(plain);
    expect(granito).not.toEqual(basalto);
    expect(paintMaterialTile(Kind.Rock, N, 1, 12, pal, Mat.None).px).toEqual(plain);
    const grass = paintTile(Kind.Grass, 0, 1, 12, terrainPalette()).px;
    expect(paintMaterialTile(Kind.Soil, 0, 1, 12, terrainPalette(), Mat.Arbol).px).not.toEqual(grass);
  });

  it("un árbol talado (o un huerto o una escalera donde hubo uno) no se dibuja como árbol (auditoría fase 4, #1)", () => {
    const pal = terrainPalette();
    for (const k of [Kind.Grass, Kind.Farm, Kind.Stair, Kind.Fungus])
      for (const m of [Mat.Arbol, Mat.Matorral]) expect(paintMaterialTile(k, 0, 1, 12, pal, m).px, `${k} ${m}`).toEqual(paintTile(k, 0, 1, 12, pal).px);
  });

  it("tintSprite sin arreglos da lo mismo que la cuenta con colores (auditoría fase 4, #7)", () => {
    const pal = terrainPalette({ z: 3, maxZ: 9 });
    for (const m of [Mat.Granito, Mat.Arenisca, Mat.Cobre, Mat.Nieve]) {
      const sp = paintTile(Kind.Rock, N, 2, 12, pal);
      const ref = sp.px.slice();
      const tint = MATERIAL_TINT[m]!;
      for (let i = 0; i < ref.length; i++) {
        const p = ref[i];
        if (!(p >>> 24)) continue;
        const [r, g, b] = unpack(p);
        const lum = (r * 0.3 + g * 0.59 + b * 0.11) / 160;
        ref[i] = pack(mix([r, g, b], scale(tint, Math.max(0.35, Math.min(1.6, lum))), 0.55));
      }
      tintSprite(sp, tint, 0.55);
      expect(sp.px).toEqual(ref);
    }
  });

  it("los tokens de interfaz cumplen el contraste mínimo", () => {
    for (const r of CONTRAST_RULES) expect(contrast(hex(UI[r.fg]), hex(UI[r.bg])), `${r.fg} sobre ${r.bg}`).toBeGreaterThanOrEqual(r.min);
  });
});
