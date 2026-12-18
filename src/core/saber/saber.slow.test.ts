/** El saber en partidas largas (npm run test:lento). */
import { describe, it, expect } from "vitest";
import { checkSaveResume } from "../testing/guardado";
import { assigningCase } from "./testkit";
import { saberOf } from "./index";
import { parte } from "../testing/reparto";

describe("saber (lento)", () => {
  for (const seed of parte("semilla", [17, 3])) {
    it(`guardar a mitad y seguir = no guardar con descubrimientos de por medio, semilla ${seed}`, () => {
      const r = checkSaveResume(assigningCase(seed, 40_000, [2500, 17_001, 33_333], 20));
      expect(r.diverged).toBeNull();
      expect(saberOf(r.reference)!.counts().known).toBeGreaterThan(7);
    }, 300_000);
  }
});
