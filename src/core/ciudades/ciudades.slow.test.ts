/**
 * Fase 7b (lenta): la prueba de fidelidad en más semillas (la de la semilla 1 corre con npm test, en
 * ciudades.test.ts). Cada semilla va en su parte (src/core/ciudades/partes/), ver src/core/testing/reparto.ts.
 */
import { describe, it, expect } from "vitest";
import { parte } from "../testing/reparto";
import { fidelidad } from "./testkit";

describe("ciudad dormida: fidelidad (lento)", () => {
  for (const seed of parte("semilla", [2026, 7, 42])) {
    it(`semilla ${seed}: un año dormida y uno despierta quedan a menos de 15 % en gente y comida`, () => {
      const f = fidelidad(seed);
      console.log(`fidelidad ${seed}: ${JSON.stringify(f)}`);
      expect(f.difPop).toBeLessThan(0.15);
      expect(f.difComida).toBeLessThan(0.15);
    }, 300_000);
  }
});
