/** Fase 6b: la sed en Pendientes ("Abrir camino al agua" de un toque cuando la carta ya no está). */
import { describe, expect, it } from "vitest";
import { buildPending, type PendingInput } from "./pending";
import type { SlowInfo } from "../core/protocol";
import type { ThirstInfo } from "../core/systems/agua";

const slow = (thirst: ThirstInfo | null): SlowInfo => ({ goals: [], canDiscard: true, metrics: {}, injured: [], idle: [], openJobs: 0, unreachable: [], thirst });
const base = (s: SlowInfo): PendingInput => ({
  cards: [], readCards: new Set(), colonists: [], newDeaths: new Set(), food: 100, alive: 7, hungry: 0, slow: s, goalsDone: [],
});

describe("sed en Pendientes", () => {
  it("con sed y sin la carta abierta: arriba de todo, abre el camino al agua", () => {
    const l = buildPending(base(slow({ thirsty: 3, worst: 9, digging: 0, card: false })));
    expect(l[0]).toMatchObject({ rank: 1, key: "thirst", action: { kind: "water_path" } });
    expect(l[0].text).toContain("3 tienen sed");
  });
  it("sin sed, con la carta abierta o con el camino en obra: no se repite", () => {
    for (const t of [null, { thirsty: 2, worst: 5, digging: 0, card: true }, { thirsty: 2, worst: 5, digging: 4, card: false }])
      expect(buildPending(base(slow(t))).some((p) => p.key === "thirst")).toBe(false);
  });
});
