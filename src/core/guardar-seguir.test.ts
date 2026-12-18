/**
 * "Guardar a mitad y seguir = no guardar" (docs/decisiones.md): misma semilla y mismas órdenes dan la misma
 * historia aunque la partida se guarde y se cargue por el camino. Versión rápida (npm test); la larga, con años de
 * partida y más semillas, está en guardar-seguir.slow.test.ts.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { checkSaveResume, strategyCase, crewCase, worldCase, hardSiteCase } from "./testing/guardado";
import { crewOf } from "./systems";
import { worldOf } from "./world";
import { liveSerialize, liveNames } from "./vivo";
import { registerSystems } from "./systems";

describe("guardar a mitad y seguir = no guardar", () => {
  for (const seed of [1, 2026]) {
    it(`estrategia simple, semilla ${seed}: tres puntos de guardado`, () => {
      const r = checkSaveResume(strategyCase(seed, 3000, [600, 1777, 2401], 10));
      expect(r.diverged).toBeNull();
      expect(r.reference.stock.stone + r.reference.stock.ore).toBeGreaterThan(0);
    }, 120_000);
  }

  it("cuadrilla N1 con el cupo de N0 lleno", () => {
    const r = checkSaveResume(crewCase(5, 500, [151, 377], 10));
    expect(r.diverged).toBeNull();
    expect(crewOf(r.reference)!.stats.jobsDone).toBeGreaterThan(0);
    expect(r.reference.agents.n1Count).toBeGreaterThan(0);
  }, 120_000);

  it("con el módulo del mundo instalado", () => {
    const r = checkSaveResume(worldCase(21, 2000, [900, 1599], 10));
    expect(worldOf(r.reference)).toBeDefined();
    expect(r.diverged).toBeNull();
  }, 120_000);

  it("en un lugar que aprieta (desierto, estrategia adaptada): huertos secos, cartas de lugar y fieras", () => {
    const r = checkSaveResume(hardSiteCase(4, 10_000, [3100, 7333], 25));
    expect(r.diverged).toBeNull();
    expect(r.reference.stock.food).toBeGreaterThanOrEqual(0);
  }, 120_000);
});

describe("estado vivo (vivo.ts)", () => {
  it("todos los objetos registrados se pueden guardar (ningún campo sin clasificar)", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 3, colonists: 4 });
    registerSystems(sim);
    for (let t = 0; t < 50; t++) sim.step();
    expect(() => liveSerialize(sim)).not.toThrow();
    for (const n of ["colonos", "mapa", "sistemas", "asignacion", "cuadrilla", "piedra", "personas", "eventos.metricas"]) expect(liveNames(sim)).toContain(n);
  });
});
