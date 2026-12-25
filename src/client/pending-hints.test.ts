import { describe, expect, it } from "vitest";
import { buildPending, foodStage, foodWarning, orderCards, unreadCardCount, type PendingInput } from "./pending";
import { HintEngine, GAP_MS, holds, type HintState } from "./hints";
import { PISTAS } from "../content/hints";
import { TICKS_PER_YEAR } from "../core/calendar";
import type { ColonistSummary } from "../core/protocol";
import type { EventCard } from "../core/people/api";
import { DEMO_SABER, demoEra } from "./saber-fixtures";

const col = (agent: number, o: Partial<ColonistSummary> = {}): ColonistSummary => ({
  agent, person: agent, name: `C${agent}`, mood: 0, task: "", drafted: false, inBreak: false, dead: false, x: 0, y: 0, z: 0, priorities: [], ...o,
});
const card = (id: number, o: Partial<EventCard> = {}): EventCard => ({ id, tick: 0, title: `Carta ${id}`, text: "", options: [], ...o });
const base = (o: Partial<PendingInput> = {}): PendingInput => ({
  cards: [], readCards: new Set(), colonists: [], newDeaths: new Set(), food: 100, alive: 7, hungry: 0, slow: null, goalsDone: [], ...o,
});

describe("Pendientes (EXP-04)", () => {
  it("sin comida aparece en rango 3 y lleva al huerto", () => {
    const l = buildPending(base({ food: 0 }));
    expect(l[0]).toMatchObject({ rank: 3, action: { kind: "farm" } });
  });
  it("ordena por urgencia: amenaza, crisis, comida, mala, sin leer", () => {
    const l = buildPending(
      base({
        cards: [card(1), card(2, { gravity: "mala" }), card(3, { gravity: "amenaza" })],
        colonists: [col(0, { inBreak: true })],
        food: 1,
      }),
    );
    expect(l.map((p) => p.rank)).toEqual([1, 2, 3, 5, 9]);
    expect(l[0].action).toEqual({ kind: "card", id: 3 });
  });
  it("una carta leída sin opciones sale de la cola; una con opciones se queda", () => {
    const l = buildPending(base({ cards: [card(1), card(2, { options: ["a", "b"] })], readCards: new Set([1, 2]) }));
    expect(l.map((p) => p.key)).toEqual(["c2"]);
  });
  it("una carta roja o ámbar sin opciones sale de la cola al leerla; la marca `read` de la partida también cuenta (AUD3-01)", () => {
    const cards = [card(1, { gravity: "amenaza" }), card(2, { gravity: "mala" }), card(3, { gravity: "mala", read: true }), card(4, { gravity: "amenaza", options: ["a"] })];
    expect(buildPending(base({ cards })).map((p) => p.key)).toEqual(["c1", "c4", "c2"]);
    expect(buildPending(base({ cards, readCards: new Set([1, 2, 4]) })).map((p) => p.key)).toEqual(["c4"]);
    expect(unreadCardCount(cards, new Set())).toBe(3);
    expect(unreadCardCount(cards, new Set([1, 2]))).toBe(1);
  });
  it("la pila de cartas abre primero amenazas, muertes y lo más nuevo; las leídas al final (REV3-05)", () => {
    const cards = [
      card(1, { tick: 10, gravity: "mala", title: "El invierno está cerca" }),
      card(2, { tick: 20, title: "Cuentos junto al fuego" }),
      card(3, { tick: 30, gravity: "mala", personId: 4, cause: "Murió de hambre." }),
      card(4, { tick: 40, gravity: "amenaza" }),
      card(5, { tick: 50, options: ["a"] }),
      card(6, { tick: 60, read: true }),
      card(7, { tick: 70 }),
    ];
    expect(orderCards(cards, new Set()).map((c) => c.id)).toEqual([4, 3, 5, 7, 2, 1, 6]);
    expect(orderCards(cards, new Set([7])).map((c) => c.id)).toEqual([4, 3, 5, 2, 1, 7, 6]);
  });
  it("muertes nuevas, heridos, marcas inalcanzables, ociosos y encargos", () => {
    const l = buildPending(
      base({
        colonists: [col(0, { dead: true }), col(1, { dead: true })],
        newDeaths: new Set([1]),
        slow: { goals: [], canDiscard: true, metrics: {}, injured: [{ agent: 2, name: "Ana" }], idle: [{ agent: 3, name: "Bo" }], openJobs: 2, unreachable: [{ z: 2, x: 5, y: 6 }] },
        goalsDone: ["Un huerto"],
      }),
    );
    expect(l.map((p) => [p.rank, p.key])).toEqual([[2, "d1"], [4, "h2"], [6, "u2"], [7, "idle"], [8, "goals"]]);
    expect(l[2].action).toEqual({ kind: "level", z: 2, x: 5, y: 6 });
    expect(l[2].text).toBe("Nadie llega al nivel −2");
    expect(l[3].action).toEqual({ kind: "work" });
  });
  it("autonomía, tramo 1: sin trabajo abierto, los ociosos no entran en Pendientes (ya no piden \"marca qué excavar\")", () => {
    const l = buildPending(base({ slow: { goals: [], canDiscard: true, metrics: {}, injured: [], idle: [{ agent: 3, name: "Bo" }], openJobs: 0, unreachable: [] } }));
    expect(l.some((p) => p.key === "idle")).toBe(false);
    expect(l.some((p) => p.text.includes("marca qué excavar"))).toBe(false);
  });
  it("REV6C-09: \"herida grave\" con una persona femenina", () => {
    const l = buildPending(
      base({ slow: { goals: [], canDiscard: true, metrics: {}, injured: [{ agent: 2, name: "Brunilda Hondo", fem: true }, { agent: 4, name: "Olaf" }], idle: [], openJobs: 0, unreachable: [] } }),
    );
    expect(l.filter((p) => p.key.startsWith("h")).map((p) => p.text)).toEqual(["Brunilda Hondo está herida grave", "Olaf está herido grave"]);
  });
});

describe("Aviso de comida con histéresis", () => {
  it("etapas", () => {
    expect(foodStage(30, 7, 0)).toBe(0);
    expect(foodStage(14, 7, 0)).toBe(1);
    expect(foodStage(3, 7, 0)).toBe(2);
    expect(foodStage(30, 7, 1)).toBe(2);
  });
  it("avisa una vez al bajar de 3 días y otra solo si empeora", () => {
    let w = foodWarning(0, 14, 7, 0);
    expect(w).toEqual({ warned: 1, warn: true });
    // Ronda entre 1 y 3 días por la recolección: no vuelve a avisar.
    for (const f of [18, 13, 20, 10, 16]) {
      w = foodWarning(w.warned, f, 7, 0);
      expect(w.warn).toBe(false);
    }
    w = foodWarning(w.warned, 2, 7, 0);
    expect(w).toEqual({ warned: 2, warn: true });
    w = foodWarning(w.warned, 1, 7, 0);
    expect(w.warn).toBe(false);
    // Se recupera a más de 4 días: se rearma.
    w = foodWarning(w.warned, 30, 7, 0);
    expect(w).toEqual({ warned: 0, warn: false });
    expect(foodWarning(w.warned, 14, 7, 0).warn).toBe(true);
  });
});

describe("Pistas (EXP-06)", () => {
  const mem = () => {
    let st: HintState | null = null;
    return { load: () => st, save: (s: HintState) => (st = JSON.parse(JSON.stringify(s))) };
  };
  it("condiciones por métricas (y por colono)", () => {
    expect(holds({ m: "comida", op: "<", v: 3, porColono: true }, { comida: 10, poblacion: 7 })).toBe(true);
    expect(holds({ m: "comida", op: "<", v: 3, porColono: true }, { comida: 30, poblacion: 7 })).toBe(false);
    expect(holds({ estacion: ["verano"] }, {})).toBe(false);
  });
  it("una a la vez, 40 s entre pistas, una vez por partida, la de más prioridad primero", () => {
    const h = new HintEngine(PISTAS, mem());
    h.setGame(1);
    h.moment("inicio", 0);
    const a = h.pick({}, 0, false)!;
    expect(a.id).toBe("pista_bienvenida");
    h.shown(a);
    expect(h.pick({}, 1000, false)).toBeNull(); // ya hay una a la vista
    h.closed(1000);
    expect(h.pick({}, 1000 + GAP_MS - 1, false)).toBeNull();
    const b = h.pick({}, 1000 + GAP_MS, false)!;
    expect(b.id).toBe("pista_encargos");
    expect(h.pick({}, 1000 + GAP_MS, true)).toBeNull(); // con una carta abierta, nunca
  });
  it("una partida importada de más de un año no muestra pistas de primeros pasos (REV3-11)", () => {
    const h = new HintEngine(PISTAS, mem());
    h.setGame(5, 30 * TICKS_PER_YEAR);
    h.moment("inicio", 0);
    h.moment("bajo_nivel", 0);
    h.moment("primera_carta", 0);
    const m = { dia: 1, profundidad_max: 0, huertos: 0, casillas_excavadas: 30, poblacion: 7, comida: 30 };
    expect(h.pick(m, 0, false)).toBeNull();
    h.moment("hoguera_sin_combustible", 0); // un problema concreto sí se explica
    expect(h.pick(m, 0, false)!.id).toBe("pista_sin_combustible");
    const fresh = new HintEngine(PISTAS, mem());
    fresh.setGame(6, 0);
    fresh.moment("inicio", 0);
    expect(fresh.pick({}, 0, false)!.id).toBe("pista_bienvenida");
  });
  it("REV6C-09: el tip de la escalera no sale si ya pusiste una (y no cuenta como vista)", () => {
    const h = new HintEngine(PISTAS, mem());
    h.setGame(3);
    const m = { dia: 1, profundidad_max: 0, huertos: 0, casillas_excavadas: 0, poblacion: 7, comida: 30 };
    h.done("pista_escalera");
    expect(h.pick(m, 0, false)?.id).not.toBe("pista_escalera");
    expect(h.seenList().map((p) => p.id)).not.toContain("pista_escalera");
  });
  it("las condiciones disparan pistas y 'Ya sé esto' silencia el tema", () => {
    const store = mem();
    const h = new HintEngine(PISTAS, store);
    h.setGame(1);
    const m = { dia: 1, profundidad_max: 0, huertos: 0, casillas_excavadas: 0, poblacion: 7, comida: 30 };
    const a = h.pick(m, 0, false)!;
    expect(a.id).toBe("pista_escalera");
    h.shown(a);
    h.mute(a, 0);
    const b = h.pick(m, GAP_MS, false)!;
    expect(b.tema).not.toBe("niveles");
    // Otra partida: las de temas silenciados no vuelven; las otras sí.
    const h2 = new HintEngine(PISTAS, store);
    h2.setGame(2);
    expect(h2.pick(m, 0, false)!.id).toBe("pista_huerto");
    expect(h2.seenList().map((p) => p.id)).toContain("pista_escalera");
  });
});

describe("Pendientes sin ruido de la era y del saber (REV5-14)", () => {
  const idle = { ...DEMO_SABER, lines: DEMO_SABER.lines.map((l) => ({ ...l, assigned: null })) };
  it("en una partida nueva no hay ideas sin nadie antes del día 10", () => {
    expect(buildPending(base({ saber: idle, day: 3 })).some((p) => p.key.startsWith("sl"))).toBe(false);
    expect(buildPending(base({ saber: idle, day: 12 })).some((p) => p.key.startsWith("sl"))).toBe(true);
  });
  it("una crisis ya respondida no queda en Pendientes; sin responder, está una sola vez (su carta)", () => {
    const era = demoEra(1);
    expect(buildPending(base({ era })).length).toBe(0);
    const crisis = card(5, { options: ["a", "b"], source: "era_crisis_fuego", gravity: "mala" });
    const l = buildPending(base({ era, cards: [crisis] }));
    expect(l.map((p) => p.key)).toEqual(["c5"]);
  });
  it("si la transición flaquea, dice los días que quedan", () => {
    const l = buildPending(base({ era: demoEra(1, { weak: true }), eraWeakDays: 1 }));
    expect(l[0].text).toBe("Energía bajo el umbral: 5 días para recuperarlo");
  });
});
