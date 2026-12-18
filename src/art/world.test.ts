import { describe, expect, it } from "vitest";
import { WORLD_KINDS, worldCellSprite, worldIconSprite, type WorldIconName } from "./world";
import { unpack, gray } from "./color";

/** Máscara de forma en gris: píxeles que se apartan del valor de base de la tesela. */
function shapeMask(kind: number): boolean[] {
  const sp = worldCellSprite(kind, 0, 1);
  const g = (p: number) => {
    const [r, gg, b] = unpack(p);
    return gray([r, gg, b])[0];
  };
  const counts = new Map<number, number>();
  for (const p of sp.px) counts.set(Math.round(g(p)), (counts.get(Math.round(g(p))) ?? 0) + 1);
  const base = [...counts].sort((a, b) => b[1] - a[1])[0][0];
  return Array.from(sp.px, (p) => Math.abs(g(p) - base) > 12);
}

describe("arte del mapa del mundo", () => {
  it("cada bioma tiene una forma propia que se ve en gris", () => {
    const masks = Array.from({ length: WORLD_KINDS }, (_, k) => shapeMask(k));
    for (const m of masks) expect(m.filter(Boolean).length).toBeGreaterThanOrEqual(5);
    for (let a = 0; a < WORLD_KINDS; a++)
      for (let b = a + 1; b < WORLD_KINDS; b++) {
        const diff = masks[a].reduce((n, v, i) => n + (v !== masks[b][i] ? 1 : 0), 0);
        expect(diff, `biomas ${a} y ${b}`).toBeGreaterThanOrEqual(6);
      }
  });

  it("es determinista y las bandas de altura cambian el valor", () => {
    expect(worldCellSprite(3, 1, 2).px).toEqual(worldCellSprite(3, 1, 2).px);
    const lum = (b: number) => {
      const [r, g, bb] = unpack(worldCellSprite(1, 0, b).px[0]);
      return gray([r, g, bb])[0];
    };
    expect(lum(0)).toBeLessThan(lum(1));
    expect(lum(1)).toBeLessThan(lum(2));
  });

  it("los íconos del mapa tienen siluetas distintas", () => {
    const names: WorldIconName[] = ["clan", "fort", "ruin", "colony", "camp"];
    const sil = names.map((n) => Array.from(worldIconSprite(n).px, (p) => p >>> 24 > 0));
    for (let a = 0; a < sil.length; a++)
      for (let b = a + 1; b < sil.length; b++) expect(sil[a].some((v, i) => v !== sil[b][i]), `${names[a]} y ${names[b]}`).toBe(true);
  });
});
