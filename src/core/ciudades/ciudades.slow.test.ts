/**
 * Fase 7b (lenta): la prueba de fidelidad en un panel de semillas (la de la semilla 1 corre con npm test, en
 * ciudades.test.ts). Cada semilla va en su parte (src/core/ciudades/partes/), ver src/core/testing/reparto.ts.
 *
 * REV7B-01 (decisión "Fidelidad de la ciudad dormida: contra varias partidas"): cada semilla compara el año dormido
 * con la media de tres futuros despiertos y cumple `fallaFidelidad` (gente a menos de 15 %; comida a menos de 15 % o
 * no peor que repetir el año más 10 puntos, nunca más de 30 %); el principal pide que la comida del panel quede, en
 * media, a menos de 15 %. Las semillas 3, 11 y 13 son de las que más cambian de un año al siguiente despiertas.
 */
import { describe, it, expect } from "vitest";
import { parte, principal, compartir, tomar } from "../testing/reparto";
import { fidelidad, fallaFidelidad, FIDELIDAD_MEDIA, type Fidelidad } from "./testkit";

const SEEDS = [2026, 7, 42, 3, 11, 13];
const hechas = new Map<number, Fidelidad>();

function medir(seed: number): Fidelidad {
  const f = fidelidad(seed);
  console.log(`fidelidad ${seed}: ${JSON.stringify(f)}`);
  return f;
}

describe("ciudad dormida: fidelidad (lento)", () => {
  for (const seed of parte("semilla", SEEDS)) {
    it(`semilla ${seed}: un año dormida se parece a jugarlo (gente, y comida contra la persistencia)`, () => {
      const f = medir(seed);
      hechas.set(seed, f);
      compartir("semilla", seed, f);
      expect(fallaFidelidad(f), `semilla ${seed}`).toBeNull();
    }, 300_000);
  }

  if (principal())
    it("el panel: la comida dormida queda, en media, a menos de 15 % de la despierta", () => {
      const fs = SEEDS.map((s) => hechas.get(s) ?? tomar("semilla", s, () => medir(s)));
      const media = fs.reduce((a, f) => a + f.difComida, 0) / fs.length;
      const pers = fs.reduce((a, f) => a + f.difPersistencia, 0) / fs.length;
      console.log(`fidelidad del panel: comida dormida ${(100 * media).toFixed(1)} %, repetir el año ${(100 * pers).toFixed(1)} %`);
      expect(media).toBeLessThan(FIDELIDAD_MEDIA);
    }, 1_800_000);
});
