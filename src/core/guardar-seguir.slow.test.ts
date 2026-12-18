/**
 * "Guardar a mitad y seguir = no guardar", versión larga (npm run test:lento): dos años de la estrategia simple con
 * tres semillas y guardados en momentos irregulares (de noche, de día, en invierno, con la colonia ya grande), un
 * año con el módulo del mundo y dos días de la cuadrilla N1 con el cupo de N0 lleno. La rápida está en
 * guardar-seguir.test.ts.
 */
import { describe, it, expect } from "vitest";
import { checkSaveResume, strategyCase, crewCase, worldCase } from "./testing/guardado";
import { TICKS_PER_YEAR, TICKS_PER_DAY } from "./calendar";
import { parte } from "./testing/reparto";

describe("guardar a mitad y seguir = no guardar (largo)", () => {
  for (const seed of parte("semilla", [2026, 11, 7])) {
    it(`estrategia simple, semilla ${seed}: dos años, cinco guardados`, () => {
      const r = checkSaveResume(strategyCase(seed, 2 * TICKS_PER_YEAR, [5_003, 36_001, 61_234, 108_777, 130_000], 100));
      expect(r.diverged).toBeNull();
    });
  }

  for (const _ of parte("caso", ["mundo"])) it("con el módulo del mundo instalado: un año, tres guardados", () => {
    const r = checkSaveResume(worldCase(21, TICKS_PER_YEAR, [7_777, 30_001, 55_555], 50));
    expect(r.diverged).toBeNull();
  });

  for (const _ of parte("caso", ["cuadrilla"])) it("cuadrilla N1 con el cupo de N0 lleno: dos días, tres guardados", () => {
    const r = checkSaveResume(crewCase(9, 2 * TICKS_PER_DAY, [301, 1_111, 1_900], 10));
    expect(r.diverged).toBeNull();
  });
});
