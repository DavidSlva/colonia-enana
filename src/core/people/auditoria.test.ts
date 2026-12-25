/**
 * Arreglos de la auditoría de la fase 2 en el módulo de personas: la necesidad de compañía (#5),
 * "Creó algo" en los ratos libres y la lista de pensamientos sin uso (#11).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Activity } from "../agents";
import { installPeople } from "./index";
import { N, NUM_NEEDS, THOUGHTS, type ThoughtDef } from "./data";
import { CREATE_SATISFIED } from "./people";

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};

describe("auditoría fase 2: personas", () => {
  it("un colono aislado pierde compañía con el tiempo (#5)", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 7, colonists: 1 });
    const people = installPeople(sim);
    const k = 0 * NUM_NEEDS + N.social;
    people.need[k] = 500;
    run(sim, 2000);
    expect(people.need[k]).toBeLessThan(500 - 50);
  });

  it("en ratos libres llena la necesidad de crear y 'Creó algo con sus propias manos' (#11)", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 7, colonists: 1 });
    const people = installPeople(sim);
    sim.agents.activity[0] = Activity.Idle;
    const k = 0 * NUM_NEEDS + N.crear;
    people.needRate[k] = 1;
    people.need[k] = CREATE_SATISFIED - 30;
    run(sim, 200);
    expect(people.card(0).reasons.map((r) => r.label)).toContain("Creó algo con sus propias manos");
  });

  it("solo quedan sin emitir los pensamientos marcados como pendientes (#11)", () => {
    // Código fuente de src (sin pruebas ni la tabla de datos), como texto.
    const mods = import.meta.glob(["../../**/*.ts", "!../../**/*.test.ts", "!./data.ts"], { query: "?raw", import: "default", eager: true });
    const src = Object.values(mods).join("\n");
    // Pensamientos que se emiten de forma indirecta (por id en una tabla o por conversión).
    const indirect = new Set<string>(["material_favorito", "miedo_cadaver", "miedo_oscuridad", "miedo_agua", "miedo_cielo", "miedo_soledad"]);
    const unused = (THOUGHTS as readonly ThoughtDef[])
      .filter((t) => !indirect.has(t.id) && !src.includes(`"${t.id}"`))
      .map((t) => t.id)
      .sort();
    const pending = (THOUGHTS as readonly ThoughtDef[])
      .filter((t) => t.pending)
      .map((t) => t.id)
      .sort();
    expect(unused).toEqual(pending);
    // "comio_mal" ya lo emite 11d (barrios: obreros sin comedor), así que dejó de estar pendiente (2026-12-25).
    expect(pending).toEqual(["comio_favorita"]);
  });
});
