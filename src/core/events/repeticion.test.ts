/**
 * REV3-08 (menos repetición) y REV3-09 (hambruna): tope anual por plantilla, nadie protagoniza dos veces la misma
 * plantilla en un año, y en una hambruna ni llega gente ni la respuesta automática gasta comida.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { People } from "../people";
import { eventsOf } from ".";
import { TEMPLATES, MAX_PER_YEAR, REPEAT_WINDOW_DAYS } from "./director";

/** Colonia de 8 el día 14 (primavera del año 1: sin pronóstico de invierno), sin director automático. */
function colony(food: number) {
  const sim = new Sim({ w: 40, h: 40, d: 4, seed: 7, colonists: 8 });
  registerSystems(sim, { events: { director: false, goals: false } });
  sim.tick = 13 * TICKS_PER_DAY + 600;
  sim.stock.food = food;
  const people = sim.people as People;
  for (let p = 0; p < people.count; p++) people.agentOf[p] = p;
  const ev = eventsOf(sim)!;
  ev.ctx.metrics.markDirty();
  ev.ctx.metrics.refresh(true);
  return { sim, ev };
}

describe("REV3-08: menos repetición", () => {
  it(`una plantilla que salió ${MAX_PER_YEAR} veces en ${REPEAT_WINDOW_DAYS} días descansa; después vuelve`, () => {
    const { sim, ev } = colony(200);
    const t = TEMPLATES.get("social_forastero")!;
    expect(ev.director.candidate(t)).toBe(true);
    const st = ev.ctx.st;
    const now = sim.tick;
    st.lastFired.set(t.id, now - t.enfriamiento * TICKS_PER_DAY);
    for (let k = 0; k < MAX_PER_YEAR; k++) st.chronicle.push({ t: now - (MAX_PER_YEAR - k) * 1000, x: "", i: 1, e: t.id, p: [] });
    sim.tick++;
    ev.ctx.metrics.refresh(true);
    expect(ev.director.candidate(t)).toBe(false);
    // Fuera de la ventana ya no cuentan.
    for (const c of st.chronicle) if (c.e === t.id) c.t = now - (REPEAT_WINDOW_DAYS + 1) * TICKS_PER_DAY;
    sim.tick++;
    expect(ev.director.candidate(t)).toBe(true);
  });
});

describe("REV3-09: hambruna (en calmo; un juego desquiciado, 2026-12-24: clásico y Desquiciado no frenan)", () => {
  it("con comida de sobra la respuesta automática es la primera; en hambruna, la que menos comida cuesta", () => {
    const { sim, ev } = colony(200);
    ev.ctx.st.dureza = "refugio";
    const card = ev.director.trigger("social_forastero");
    expect(card).toBeGreaterThan(0);
    expect(ev.director.autoOption(card)).toBe(0); // Recibirlo
    sim.stock.food = 5; // menos de 3 raciones por colono
    sim.tick++;
    expect(ev.director.autoOption(card)).toBe(1); // darle 3 raciones cuesta menos que una boca más todo el invierno
  });

  it("en hambruna no llega nadie, y la carta sin respuesta no gasta comida si hay una opción gratis", () => {
    const { sim, ev } = colony(5);
    ev.ctx.st.dureza = "refugio";
    expect(ev.director.candidate(TEMPLATES.get("social_forastero")!)).toBe(false);
    for (const id of ["social_migrantes"]) expect(ev.director.candidate(TEMPLATES.get(id)!)).toBe(false);
    // Toda carta con opciones que gastan comida: la elegida sola no gasta (si alguna opción no gasta).
    for (const t of TEMPLATES.values()) {
      const ops = t.opciones ?? [];
      const spends = (k: number) => (ops[k]?.efectos ?? []).some((e) => e.tipo === "recurso" && e.recurso === "comida" && e.cantidad < 0);
      if (!ops.length || !spends(0) || ops.every((_, k) => spends(k))) continue;
      const pend = ev.ctx.st.pending;
      const id = 900000 + pend.size;
      pend.set(id, { t: t.id, a: [], o: ops.map((_, k) => k) } as never);
      const k = ev.director.autoOption(id);
      expect(spends(k), `${t.id}: elige «${ops[k].texto}»`).toBe(false);
    }
    void sim;
  });

  it("C3 en clásico: en hambruna la carta sola elige la primera (la prudente) aunque gaste comida", () => {
    const { ev } = colony(5);
    expect(ev.ctx.frenos.hambreFrena).toBe(false);
    let vistas = 0;
    for (const t of TEMPLATES.values()) {
      const ops = t.opciones ?? [];
      const spends = (k: number) => (ops[k]?.efectos ?? []).some((e) => e.tipo === "recurso" && e.recurso === "comida" && e.cantidad < 0);
      if (!ops.length || !spends(0) || ops.every((_, k) => spends(k))) continue;
      const pend = ev.ctx.st.pending;
      const id = 900000 + pend.size;
      pend.set(id, { t: t.id, a: [], o: ops.map((_, k) => k) } as never);
      expect(ev.director.autoOption(id), t.id).toBe(0);
      vistas++;
    }
    expect(vistas).toBeGreaterThan(0);
  });
});
