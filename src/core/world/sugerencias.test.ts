import { describe, expect, it } from "vitest";
import { generateWorld } from "./gen";
import { suggestSites, siteAt, aspectLevels, cellDistance } from "./eval";

// REV4-09: el desafío alterna entre frío, seco y salvaje, y "tranquilo" no tiene belicosos a menos de 6 días.
describe("sugerencias variadas (REV4-09)", () => {
  it("en 30 mundos el desafío es seco en 5 o más y salvaje en 5 o más; ningún tranquilo junto a un belicoso", () => {
    let seco = 0;
    let salvaje = 0;
    for (let k = 1; k <= 30; k++) {
      const w = generateWorld(k * 7919 + 777);
      const [tranquilo, , duro] = suggestSites(w);
      expect(w.clans.some((c) => c.warlike && cellDistance(c.x, c.y, tranquilo.x, tranquilo.y) < 6)).toBe(false);
      const s = siteAt(w, duro.x, duro.y);
      const l = aspectLevels(s);
      if (s.rainfall < 25) seco++;
      else if (l.peligro >= 2 && l.frio <= 1) salvaje++;
    }
    expect(seco).toBeGreaterThanOrEqual(5);
    expect(salvaje).toBeGreaterThanOrEqual(5);
  });
});
