import { describe, expect, it } from "vitest";
import { Activity } from "../core/agents";
import { Mark } from "../core/map";
import {
  JOB_BURY, JOB_CARVE, JOB_COOK, JOB_FISH, JOB_FORAGE, JOB_FUEL, JOB_HUNT, JOB_SEMBRAR, JOB_COSECHAR, JOB_ESCARDAR, JOB_CAMA,
  JOB_NASA, JOB_POZO, JOB_ACEQUIA, JOB_TAPAR,
} from "../core/systems/worktypes";
import { Hand, HAND_COUNT, dwarfSprite } from "../art/dwarf";
import { handFor } from "./hand";
import { FLAG_CHILD, FLAG_DRAFTED, FLAG_ELDER, FLAG_HAND_MASK, FLAG_HAND_SHIFT, FLAG_BREAK, FLAG_BED, FLAG_HAND_HI, FLAG_VENDA, handFlags, handOfFlags } from "../core/protocol";

const knowsOf = (...ids: string[]) => (id: string) => ids.includes(id);

describe("lo que llevan en la mano (fase 6e)", () => {
  it("sale del trabajo, de la herramienta y de lo que sabe la persona", () => {
    const W = Activity.Working;
    expect(handFor(-1, W, true, knowsOf())).toBe(Hand.None);
    expect(handFor(Mark.Dig, Activity.Eating, true, knowsOf())).toBe(Hand.None);
    expect(handFor(Mark.Dig, W, false, knowsOf("piedra_pulida"))).toBe(Hand.Bare);
    expect(handFor(Mark.Dig, W, true, knowsOf())).toBe(Hand.PickStone);
    expect(handFor(Mark.Stair, W, true, knowsOf("piedra_pulida"))).toBe(Hand.PickPolished);
    expect(handFor(JOB_HUNT, W, false, knowsOf())).toBe(Hand.SpearWood);
    expect(handFor(JOB_HUNT, W, true, knowsOf())).toBe(Hand.Spear);
    expect(handFor(JOB_HUNT, Activity.Walking, true, knowsOf("punta_endurecida"))).toBe(Hand.SpearHard);
    expect(handFor(JOB_FISH, W, false, knowsOf())).toBe(Hand.Bare);
    expect(handFor(JOB_FISH, W, false, knowsOf("arpon"))).toBe(Hand.Bare); // sin punta tallada, a mano
    expect(handFor(JOB_FISH, W, true, knowsOf("arpon"))).toBe(Hand.Harpoon);
    expect(handFor(JOB_FISH, W, true, knowsOf("arpon", "trenzado"))).toBe(Hand.HarpoonCord);
    expect(handFor(JOB_COOK, Activity.Walking, false, knowsOf())).toBe(Hand.Carry);
    expect(handFor(JOB_COOK, W, false, knowsOf())).toBe(Hand.Skewer);
    expect(handFor(JOB_CARVE, W, false, knowsOf())).toBe(Hand.Hammer);
    expect(handFor(JOB_FORAGE, W, false, knowsOf())).toBe(Hand.Bare);
    expect(handFor(JOB_FORAGE, W, false, knowsOf("recoleccion"))).toBe(Hand.Basket);
    expect(handFor(JOB_FUEL, W, false, knowsOf())).toBe(Hand.Stalks);
    expect(handFor(JOB_BURY, W, false, knowsOf())).toBe(Hand.DigStick);
  });

  it("CIE6-15: el granjero y las obras del agua llevan su mano", () => {
    const W = Activity.Working;
    expect(handFor(JOB_SEMBRAR, W, true, knowsOf())).toBe(Hand.Hoe);
    expect(handFor(JOB_ESCARDAR, W, true, knowsOf())).toBe(Hand.Hoe);
    expect(handFor(JOB_SEMBRAR, W, false, knowsOf())).toBe(Hand.Bare);
    expect(handFor(JOB_COSECHAR, W, true, knowsOf())).toBe(Hand.Sickle);
    expect(handFor(JOB_CAMA, W, false, knowsOf())).toBe(Hand.Carry);
    expect(handFor(JOB_NASA, W, false, knowsOf())).toBe(Hand.Basket);
    expect(handFor(JOB_POZO, W, false, knowsOf())).toBe(Hand.DigStick);
    expect(handFor(JOB_ACEQUIA, W, true, knowsOf())).toBe(Hand.PickStone);
    expect(handFor(JOB_TAPAR, W, false, knowsOf())).toBe(Hand.Clay);
  });

  it("cabe en los bits libres de A_FLAGS", () => {
    // Cinco bits (tajada 3): los cuatro de abajo y FLAG_HAND_HI.
    expect(HAND_COUNT - 1).toBeLessThanOrEqual(31);
    const low = FLAG_DRAFTED | FLAG_BREAK | FLAG_CHILD | FLAG_ELDER | FLAG_BED | FLAG_VENDA;
    for (let h = 0; h < HAND_COUNT; h++) {
      expect(handOfFlags(handFlags(h) | low)).toBe(h);
      expect(handFlags(h) & low).toBe(0);
    }
    // Int16: el bit más alto usado no llega al signo.
    expect(Math.max(FLAG_HAND_MASK << FLAG_HAND_SHIFT, FLAG_HAND_HI, FLAG_VENDA) < 1 << 15).toBe(true);
  });

  it("cada mano se distingue de las demás y de la hoja base, al picar y al caminar", () => {
    for (const act of [Activity.Working, Activity.Walking])
      for (const f of [0, 1]) {
        const seen = new Map<string, number>();
        const grays = new Map<string, number>();
        const base = dwarfSprite(9, act, f).px.join();
        for (let h = 1; h < HAND_COUNT; h++) {
          if (h === Hand.Carry && act !== Activity.Walking) continue;
          // En gris también (tajada 3): la forma, no solo el color, distingue cada mano.
          const g = dwarfSprite(9, act, f, { hand: h as Hand });
          g.map((c) => { const v = Math.round(0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]); return [v, v, v]; });
          const gk = g.px.join();
          if (h !== Hand.Bare || act === Activity.Working) {
            expect(grays.has(gk), `mano ${h} igual en gris a ${grays.get(gk)} (act ${act}, cuadro ${f})`).toBe(false);
            grays.set(gk, h);
          }
          const px = dwarfSprite(9, act, f, { hand: h as Hand }).px.join();
          if (h !== Hand.Bare || act === Activity.Working) expect(px, `mano ${h}`).not.toBe(base);
          if (h === Hand.Bare && act === Activity.Walking) continue; // a mano y caminando: como siempre
          expect(seen.has(px), `mano ${h} igual a ${seen.get(px)} (act ${act}, cuadro ${f})`).toBe(false);
          seen.set(px, h);
        }
      }
  });

  it("reclutado, comiendo o niño: sin herramienta", () => {
    expect(dwarfSprite(5, Activity.Working, 0, { hand: Hand.Spear, drafted: true }).px).toEqual(dwarfSprite(5, Activity.Working, 0, { drafted: true }).px);
    expect(dwarfSprite(5, Activity.Eating, 1, { hand: Hand.Spear }).px).toEqual(dwarfSprite(5, Activity.Eating, 1).px);
  });
});
