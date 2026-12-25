/**
 * Cimiento 16 (rama fuego-texto): "Cuentos junto al fuego" y "Un forastero llegó siguiendo el humo" salían en colonias
 * sin ninguna hoguera. Sin hoguera encendida salen los textos `sinFuego`; con una encendida, los de siempre.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { People } from "../people";
import { stoneAgeOf } from "../systems/stoneage";
import { eventsOf } from ".";

/** Colonia de 8 el día 14 con comida de sobra, sin director automático; con `fuego`, una hoguera con leña (o apagada). */
function colony(fuego: "ninguna" | "encendida" | "apagada") {
  const sim = new Sim({ w: 40, h: 40, d: 4, seed: 7, colonists: 8 });
  registerSystems(sim, { events: { director: false, goals: false } });
  sim.tick = 13 * TICKS_PER_DAY + 600;
  sim.stock.food = 200;
  const people = sim.people as People;
  for (let p = 0; p < people.count; p++) people.agentOf[p] = p;
  const sa = stoneAgeOf(sim)!;
  sa.hearthPos.length = 0;
  sa.hearthFuel.length = 0;
  if (fuego !== "ninguna") {
    sa.hearthPos.push(sim.agents.pos[0]);
    sa.hearthFuel.push(fuego === "encendida" ? 500 : 0);
  }
  const ev = eventsOf(sim)!;
  ev.ctx.metrics.markDirty();
  ev.ctx.metrics.refresh(true);
  return { sim, ev };
}

function salen(fuego: "ninguna" | "encendida" | "apagada", id: string) {
  const { sim, ev } = colony(fuego);
  const card = ev.director.trigger(id);
  expect(card).toBeGreaterThan(0);
  const c = sim.cards.find((k) => k.id === card)!;
  const cronica = ev.ctx.st.chronicle.filter((e) => e.e === id).map((e) => e.x);
  return { fuego: !!ev.ctx.hooks.litHearth?.(), title: c.title, text: c.text, cause: c.cause ?? "", cronica: cronica.join(" ") };
}

const FUEGO = /fuego|humo|hoguera/i;

describe("cimiento 16: los textos de fuego exigen una hoguera encendida", () => {
  for (const id of ["social_noche_de_cuentos", "social_forastero"]) {
    it(`${id}: sin hoguera (o con la hoguera apagada) no habla de fuego`, () => {
      for (const f of ["ninguna", "apagada"] as const) {
        const r = salen(f, id);
        expect(r.fuego).toBe(false);
        for (const t of [r.title, r.text, r.cause, r.cronica]) expect(t.replace("No había fuego", "")).not.toMatch(FUEGO);
      }
    });

    it(`${id}: con una hoguera encendida sale el texto de siempre`, () => {
      const r = salen("encendida", id);
      expect(r.fuego).toBe(true);
      expect(`${r.title} ${r.text} ${r.cronica}`).toMatch(FUEGO);
    });
  }

  it("los títulos: «Cuentos junto al fuego» solo con fuego", () => {
    expect(salen("ninguna", "social_noche_de_cuentos").title).toBe("Cuentos en la oscuridad");
    expect(salen("encendida", "social_noche_de_cuentos").title).toBe("Cuentos junto al fuego");
    expect(salen("ninguna", "social_forastero").cronica).not.toContain("siguiendo el humo");
    expect(salen("encendida", "social_forastero").cronica).toContain("Un forastero llegó siguiendo el humo.");
  });
});
