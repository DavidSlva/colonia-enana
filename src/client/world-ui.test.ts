import { describe, expect, it } from "vitest";
import { siteCardHtml, worldGameHtml, clanCardHtml, placeStoreHtml, relationMark } from "./world-ui";
import { familyHtml } from "./lore-ui";
import { newWorldChoice, evaluateSite, worldView } from "../core/world";
import type { PersonCard } from "../core/people/api";

describe("interfaz del mundo (MUNDO-01/02/03)", () => {
  const c = newWorldChoice(31);

  it("la tarjeta del lugar tiene seis aspectos, a lo sumo 3 ventajas y 3 riesgos, y explica el aspecto tocado", () => {
    const g = c.suggestions[0];
    const ev = evaluateSite(c.world, g.x, g.y);
    const h = siteCardHtml(ev, "1 · Lugar tranquilo", "peligro");
    expect(h.match(/data-asp=/g)).toHaveLength(6);
    expect((h.match(/class="adv"/g) ?? []).length).toBeLessThanOrEqual(3);
    expect((h.match(/class="risk"/g) ?? []).length).toBeLessThanOrEqual(3);
    expect(h).toContain("asp-note");
    expect(h).toContain("Lugar tranquilo");
  });

  it("el mapa de la partida lista los clanes con relación por signo y palabra, y la ficha del clan sus migrantes", () => {
    const v = worldView(c.world);
    v.clans[0].relation = 60;
    v.clans[0].relationLabel = "Amigos";
    const h = worldGameHtml(v, null, { [v.clans[0].id]: ["Quira " + v.clans[0].name] }, 0);
    expect(h.match(/data-clan=/g)).toHaveLength(v.clans.length);
    expect(h).toContain("♥ Amigos");
    expect(h).toContain("1 vino de aquí");
    const k = clanCardHtml({ ...v.clans[0], migrants: 1 }, ["Quira " + v.clans[0].name]);
    expect(k).toContain(`Clan ${v.clans[0].name}`);
    expect(k).toContain("1 llegaron a la colonia: Quira");
    expect(relationMark(-70)).toBe("✕");
  });

  it("la ficha de un migrante dice de qué clan llegó y enlaza al mapa", () => {
    const card: PersonCard = {
      id: 9, name: "Quira Peñaseca", age: 24, mood: 0, moodLabel: "", stress: 0, reasons: [], breakState: null, traits: [], values: [], likes: [],
      fears: [], skills: [], needs: [], relations: [], memories: [], lifeGoal: "", sex: "mujer",
      lineage: { mother: null, father: null, children: [], generation: 0, text: "" },
    };
    const h = familyHtml(card, { type: "person", agent: 2, card, priorities: [], drafted: false, task: "", origin: { clan: 4, name: "Peñaseca" } }, String);
    expect(h).toContain("Llegó del clan Peñaseca");
    expect(h).toContain('data-world-clan="4"');
    expect(h).not.toContain("Fundadora");
  });

  it("el almacén nombra lo excavado por tipo y el clima del lugar", () => {
    const h = placeStoreHtml("Bosque Callado", "frío: otoño helado", [
      { name: "granito", kind: "roca", n: 30 },
      { name: "cobre", kind: "mineral", n: 7 },
    ]);
    expect(h).toContain("Clima frío");
    expect(h).toContain("cobre 7");
    expect(h).toContain("granito 30");
  });
});
