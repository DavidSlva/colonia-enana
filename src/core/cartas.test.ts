import { describe, it, expect } from "vitest";
import { Sim, CARD_TIMEOUT, INFO_CARD_MAX_AGE } from "./sim";
import { registerSystems } from "./systems";
import { saveSim, loadSim } from "./save";
import { Mark } from "./map";
import { TICKS_PER_DAY } from "./calendar";
import { newStrategy, strategyDay } from "./testing/estrategia";
import { buildPending } from "../client/pending";

const info = (sim: Sim, title: string, gravity: "mala" | "amenaza" | "neutra" = "mala") => sim.addCard({ title, text: "", options: [], gravity });

describe("cartas informativas que se cierran (AUD3-01)", () => {
  it("read_card marca la carta leída, queda en el registro y no toca las cartas con opciones", () => {
    const sim = new Sim({ w: 16, h: 16, d: 2, seed: 1, colonists: 2 });
    const a = info(sim, "¡Derrumbe!");
    const b = sim.addCard({ title: "¿Qué hacemos?", text: "", options: ["x", "y"] });
    sim.apply({ type: "read_card", card: a });
    sim.apply({ type: "read_card", card: b });
    expect(sim.cards.find((c) => c.id === a)!.read).toBe(true);
    expect(sim.cards.find((c) => c.id === b)!.read).toBeUndefined();
    expect(sim.commandLog.map((c) => c.cmd.type)).toEqual(["read_card", "read_card"]);
  });

  it("una informativa leída se va a los 2 días; una sin leer, a los 4; la leída se guarda con la partida", () => {
    const sim = new Sim({ w: 16, h: 16, d: 2, seed: 1, colonists: 2 });
    const read = info(sim, "Leída");
    const unread = info(sim, "Sin leer");
    sim.apply({ type: "read_card", card: read });
    const loaded = loadSim(saveSim(sim));
    expect(loaded.cards.find((c) => c.id === read)!.read).toBe(true);
    expect(loaded.cards.find((c) => c.id === unread)!.read).toBeUndefined();
    for (let t = 0; t < CARD_TIMEOUT + 20; t++) sim.step();
    expect(sim.cards.map((c) => c.id)).toEqual([unread]);
    for (let t = CARD_TIMEOUT + 20; t < INFO_CARD_MAX_AGE + 20; t++) sim.step();
    expect(sim.cards).toEqual([]);
  });

  it("al pasar el tope se descartan primero las informativas leídas y luego las sin leer", () => {
    const sim = new Sim({ w: 16, h: 16, d: 2, seed: 1, colonists: 2 });
    const opt = sim.addCard({ title: "Con opciones", text: "", options: ["x"] });
    const first = info(sim, "Primera");
    const second = info(sim, "Segunda");
    sim.apply({ type: "read_card", card: second });
    for (let k = 0; k < 18; k++) info(sim, `Relleno ${k}`);
    expect(sim.cards.length).toBe(20);
    expect(sim.cards.some((c) => c.id === second)).toBe(false); // la leída, aunque es más nueva que "Primera"
    info(sim, "Otra");
    expect(sim.cards.some((c) => c.id === first)).toBe(false);
    expect(sim.cards.some((c) => c.id === opt)).toBe(true);
  });

  it("leyendo todas las cartas cada día, Pendientes no guarda ninguna informativa (240 días, 3 semillas)", () => {
    for (const seed of [11, 2026, 7]) {
      const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10 });
      registerSystems(sim);
      const s = newStrategy();
      let maxCards = 0;
      for (let d = 0; d < 240; d++) {
        strategyDay(sim, s);
        for (const c of sim.cards) if (c.options.length === 0 && !c.read) sim.apply({ type: "read_card", card: c.id });
        for (let i = 0; i < TICKS_PER_DAY; i++) sim.step();
        maxCards = Math.max(maxCards, sim.cards.length);
      }
      for (const c of sim.cards) if (c.options.length === 0 && !c.read) sim.apply({ type: "read_card", card: c.id });
      const p = buildPending({ cards: sim.cards, readCards: new Set(), colonists: [], newDeaths: new Set(), food: sim.stock.food, alive: sim.agents.alive, hungry: 0, slow: null, goalsDone: [] });
      expect(p.filter((it) => it.action.kind === "card").every((it) => sim.cards.find((c) => it.action.kind === "card" && c.id === it.action.id)!.options.length > 0), `semilla ${seed}`).toBe(true);
      expect(sim.cards.filter((c) => c.options.length === 0 && TICKS_PER_DAY * 2 < sim.tick - c.tick).length, `semilla ${seed}`).toBe(0);
      expect(maxCards, `semilla ${seed}`).toBeLessThan(20);
    }
  }, 120_000);
});

describe("órdenes con un nivel fuera del mapa (AUD3-14)", () => {
  it("designate y farm con z fuera del mapa o coordenadas raras no lanzan ni quedan en el registro", () => {
    const sim = new Sim({ w: 16, h: 16, d: 2, seed: 1, colonists: 2 });
    registerSystems(sim);
    expect(() => {
      sim.apply({ type: "designate", x0: 1, y0: 1, x1: 3, y1: 3, z: -1, mark: Mark.Dig });
      sim.apply({ type: "designate", x0: 1, y0: 1, x1: 3, y1: 3, z: 2, mark: Mark.Dig });
      sim.apply({ type: "designate", x0: 1.5, y0: 1, x1: 3, y1: 3, z: 0, mark: Mark.Dig });
      sim.apply({ type: "farm", x0: 1, y0: 1, x1: 3, y1: 3, z: 9 });
      sim.designate(0, 0, 3, 3, 7, Mark.Dig);
      for (let t = 0; t < 50; t++) sim.step();
    }).not.toThrow();
    expect(sim.commandLog).toEqual([]);
    sim.apply({ type: "designate", x0: 1, y0: 1, x1: 3, y1: 3, z: 1, mark: Mark.Dig });
    expect(sim.commandLog.length).toBe(1);
  });
});

describe("lugar libre del director = cupo de la ficha (AUD3-14 #21)", () => {
  it("con una hoguera bajo tierra, lugar_libre + población es el cupo de growthStatus", async () => {
    const { colonyMetrics } = await import("./events");
    const { People } = await import("./people");
    const sim = new Sim({ w: 64, h: 64, d: 4, seed: 11, colonists: 10 });
    registerSystems(sim);
    const s = newStrategy();
    for (let d = 1; d <= 60; d++) {
      strategyDay(sim, s);
      for (let i = 0; i < TICKS_PER_DAY; i++) sim.step();
      if (d % 15 !== 0) continue;
      const m = colonyMetrics(sim);
      expect(m.lugar_libre + m.poblacion, `día ${d}`).toBe((sim.people as InstanceType<typeof People>).growthStatus().housing);
    }
  }, 60_000);
});
