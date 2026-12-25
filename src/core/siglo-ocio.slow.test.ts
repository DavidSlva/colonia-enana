/**
 * Autonomía, tramo 5 ("Puesto del día y rato libre"; diseño "Enanos que trabajan solos (autonomía)" de docs/diseno.md,
 * decisión del 2026-12-25 en docs/decisiones.md): "Se comprueba que en 100 años hay al menos tantas parejas, hijos y
 * saberes como hoy." El riesgo principal del tramo es que menos ocio cambie charlas, parejas, fe y saber (ya pasó con
 * el comedor cavado).
 *  - Las cinco semillas del siglo (2026, 11, 7, 1, 2) y la estrategia de siempre (src/core/testing/estrategia.ts) en
 *    64×64×4 con 10 colonos, como `playCentury`, pero en "Hacen mucho" (`partidaNueva`: el ajuste de una partida nueva).
 *  - Dos casos por semilla: "con" el tramo y "sin" él (`registerSystems(sim, { puestos: false })`, que es main).
 *  - Cuenta las parejas que se formaron (pares distintos vistos con pareja viva, mirando cada 10 días), los hijos
 *    nacidos en el siglo y los saberes que se saben a los 100 años (o al extinguirse).
 *  - Pide, sumando las cinco semillas, al menos tantas parejas, hijos y saberes con el tramo como sin él.
 * Cada caso va en su parte (partes/siglo-ocio.caso-*.slow.test.ts); el nombre lleva "siglo" para correr en el grupo
 * "siglo" de GitHub Actions.
 */
import { describe, it, expect } from "vitest";
import { jugarSiglo, SEEDS, type Siglo, type Variante } from "./testing/siglo-ocio";
import { parte, principal, compartir, tomar } from "./testing/reparto";

const VARIANTES: Variante[] = ["sin", "con"];
const CASOS = VARIANTES.flatMap((v) => SEEDS.map((s) => `${v}-${s}`));

const deCaso = (caso: string): [Variante, number] => {
  const [v, s] = caso.split("-");
  return [v as Variante, Number(s)];
};

describe("Autonomía, tramo 5: un siglo en Hacen mucho con y sin el puesto del día y el rato libre", () => {
  const got = new Map<string, Siglo>();
  for (const caso of parte("caso", CASOS)) {
    it(`caso ${caso}`, () => {
      const [v, seed] = deCaso(caso);
      const r = jugarSiglo(seed, v);
      got.set(caso, r);
      compartir("caso", caso, r);
      expect(r.ms).toBeGreaterThan(0);
    }, 3_600_000);
  }

  if (principal() && VARIANTES.includes("con"))
    it("con el tramo hay al menos tantas parejas, hijos y saberes como sin él (suma de las cinco semillas)", () => {
      const suma = (v: Variante) => {
        const t = { parejas: 0, hijos: 0, saberes: 0 };
        for (const seed of SEEDS) {
          const caso = `${v}-${seed}`;
          const r = got.get(caso) ?? tomar("caso", caso, () => jugarSiglo(seed, v));
          t.parejas += r.parejas;
          t.hijos += r.hijos;
          t.saberes += r.saberes;
        }
        return t;
      };
      const sin = suma("sin");
      const con = suma("con");
      console.log(`sin el tramo: ${JSON.stringify(sin)} | con el tramo: ${JSON.stringify(con)}`);
      expect(con.parejas, "parejas").toBeGreaterThanOrEqual(sin.parejas);
      expect(con.hijos, "hijos").toBeGreaterThanOrEqual(sin.hijos);
      expect(con.saberes, "saberes").toBeGreaterThanOrEqual(sin.saberes);
    }, 7_200_000);
});
