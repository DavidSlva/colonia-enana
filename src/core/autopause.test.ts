import { describe, it, expect } from "vitest";
import { Sim, CARD_TIMEOUT, MAX_EVENTS } from "./sim";
import { registerSystems } from "./systems";
import { stateHash } from "./hash";
import { DEFAULT_AUTOPAUSE, cardPauses, decidePause } from "./autopause";
import type { EventCard } from "./people/api";

const card = (over: Partial<EventCard>): EventCard => ({ id: 1, tick: 0, title: "Carta", text: "", options: [], ...over });

// Las reglas de siempre son las de «Preguntar todo»; «Solo lo importante» (de fábrica) se prueba en pausas.test.ts.
const TODO = { ...DEFAULT_AUTOPAUSE, modo: "todo" as const };

describe("pausa automática (EXP-03), «Preguntar todo»", () => {
  it("una carta roja pausa siempre y se abre", () => {
    const off = { modo: "todo" as const, bad: false, crisis: false, all: false };
    expect(cardPauses(card({ gravity: "amenaza" }), off)).toBe(true);
    const d = decidePause([card({ id: 7, gravity: "amenaza", title: "Derrumbe" })], [], off);
    expect(d).toMatchObject({ pause: true, openCard: 7, slowDown: true, reason: "Derrumbe" });
  });

  it("una carta azul sin opciones no pausa (salvo 'pausar en todo')", () => {
    expect(decidePause([card({ gravity: "buena" })], [], TODO)).toBeNull();
    expect(decidePause([card({ gravity: "buena" })], [], { ...TODO, all: true })?.pause).toBe(true);
  });

  it("una carta con opciones pausa siempre; una ámbar según el ajuste, y frena a 1×", () => {
    expect(cardPauses(card({ gravity: "buena", options: ["a", "b"] }), { modo: "todo" as const, bad: false, crisis: false, all: false })).toBe(true);
    expect(decidePause([card({ gravity: "mala" })], [], TODO)).toMatchObject({ pause: true, slowDown: true });
    expect(decidePause([card({ gravity: "mala" })], [], { ...TODO, bad: false })).toMatchObject({ pause: false, slowDown: true });
  });

  it("la muerte pausa siempre; la crisis según el ajuste", () => {
    const off = { modo: "todo" as const, bad: false, crisis: false, all: false };
    expect(decidePause([], [{ type: "death", agent: 0, cause: "hambre" }], off, () => "Erza")?.reason).toBe("Erza murió de hambre");
    expect(decidePause([], [{ type: "crisis", person: 0, label: "Rabieta" }], off)).toBeNull();
    expect(decidePause([], [{ type: "crisis", person: 0, label: "Rabieta" }], TODO)?.pause).toBe(true);
  });
});

describe("cartas con opciones sin responder", () => {
  function run(): Sim {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 11, colonists: 3 });
    registerSystems(sim);
    for (let t = 0; t < 50; t++) sim.step();
    sim.addCard({ title: "Una decisión", text: "¿Qué hacemos?", options: ["Lo prudente", "Lo arriesgado"], gravity: "neutra" });
    return sim;
  }

  it("se aplica la primera opción a los 2400 ticks y queda en el registro", () => {
    const sim = run();
    const t0 = sim.tick;
    while (sim.tick < t0 + CARD_TIMEOUT - 20) sim.step();
    expect(sim.cards.some((c) => c.title === "Una decisión")).toBe(true);
    while (sim.tick < t0 + CARD_TIMEOUT + 20) sim.step();
    expect(sim.cards.some((c) => c.title === "Una decisión")).toBe(false);
    expect(sim.log.some((l) => l.includes("«Lo prudente»"))).toBe(true);
    expect(CARD_TIMEOUT).toBe(2400);
  });

  it("es determinista y no pasa por el registro de órdenes", () => {
    const a = run(), b = run();
    for (let i = 0; i < CARD_TIMEOUT + 100; i++) {
      a.step();
      b.step();
    }
    expect(stateHash(a)).toBe(stateHash(b));
    expect(a.commandLog.length).toBe(0);
  });
});

describe("hechos para la pantalla (SimEvent)", () => {
  it("no cambian la simulación y tienen tope", () => {
    const a = new Sim({ w: 32, h: 32, d: 3, seed: 5, colonists: 3 });
    const b = new Sim({ w: 32, h: 32, d: 3, seed: 5, colonists: 3 });
    registerSystems(a);
    registerSystems(b);
    for (const s of [a, b]) s.apply({ type: "designate", x0: 0, y0: 0, x1: 31, y1: 31, z: 0, mark: 1 });
    for (let i = 0; i < 3000; i++) {
      a.step();
      b.step();
      if (i % 7 === 0) b.events.length = 0; // b los "lee", a no
    }
    expect(stateHash(a)).toBe(stateHash(b));
    expect(a.events.length).toBeLessThanOrEqual(MAX_EVENTS);
    expect(a.events.some((e) => e.type === "dig")).toBe(true);
  });
});
