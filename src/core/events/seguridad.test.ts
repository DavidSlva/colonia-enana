/**
 * Prueba de seguridad del director (EXP-11 CA 1, EXP-14): 200 semillas × 20 días sin órdenes, en
 * Crónica con Viejo Martillo. Nadie muere en los primeros 5 días (ni por eventos ni de hambre) y
 * ninguna amenaza sale antes del día 8.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Activity } from "../agents";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { EVENTOS_ERA1 } from "../../content/events-era1";
import { eventsOf } from ".";

const THREATS = new Set(EVENTOS_ERA1.filter((t) => t.gravedad === "amenaza").map((t) => t.id));
const SEEDS = 200;
const DAYS = 20;

describe("red de seguridad del director", () => {
  it(`${SEEDS} semillas × ${DAYS} días sin órdenes: sin muertes antes del día 6 ni amenazas antes del día 8`, () => {
    const early: string[] = [];
    let fired = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const sim = new Sim({ w: 40, h: 40, d: 4, seed, colonists: 7 });
      registerSystems(sim, { events: { ritmo: "viejo_martillo", dureza: "cronica" } });
      for (let t = 0; t < DAYS * TICKS_PER_DAY; t++) {
        sim.step();
        if (sim.tick <= 5 * TICKS_PER_DAY && sim.tick % 100 === 0) {
          for (let a = 0; a < sim.agents.count; a++)
            if (sim.agents.activity[a] === Activity.Dead) early.push(`semilla ${seed}: muerte el día ${Math.floor(sim.tick / TICKS_PER_DAY) + 1}`);
          if (early.length) break;
        }
      }
      const st = eventsOf(sim)!.state;
      fired += st.eventsFired;
      for (const c of st.chronicle) {
        const day = Math.floor(c.t / TICKS_PER_DAY) + 1;
        if (THREATS.has(c.e) && day < 8) early.push(`semilla ${seed}: amenaza ${c.e} el día ${day}`);
      }
    }
    expect(early).toEqual([]);
    expect(fired).toBeGreaterThan(SEEDS * 5); // el director trabajó
  }, 600_000);
});
