/**
 * Prueba lenta (no corre con `npm test`; se corre con `npm run test:lento`): un siglo con TODOS los sistemas
 * (personas y vida, trabajos, recolección, huertos, fauna, caza, fuego, tallado, director de eventos,
 * encargos y tradición) en el mapa de 64×64×4 con 10 colonos, jugado por la estrategia simple de
 * src/core/testing/estrategia.ts (huerto al inicio, escalera y sala, hoguera, más huerto bajo tierra y más
 * salas cuando falta lugar). Cada semilla tarda ~50–75 s (la colonia llega a 14–55 enanos). Imprime población, comida, nacimientos y muertes
 * por causa de cada década (los números están en docs/decisiones.md, "Economía de las estaciones" y
 * "Generaciones: migrantes que equilibran al clan").
 */
import { describe, it, expect } from "vitest";
import { playCentury, foodCeiling, type CenturyResult } from "./testing/estrategia";
import { TICKS_PER_YEAR } from "./calendar";
import { parte, principal, compartir, tomar } from "./testing/reparto";

// Cinco semillas (antes tres): desde "El lugar aprieta" la comida tiene techo y las historias cambian; en 2026 y 7 los
// adultos quedan todos en pareja sin hijos y no llegan migrantes (sin_pareja = 0), así que se mide la proporción.
const SEEDS = [2026, 11, 7, 1, 2];
const results = new Map<number, CenturyResult>();
/** El siglo de una semilla: el de este archivo, o el que calculó su parte (partes/siglo.semilla-*.slow.test.ts). */
const resultOf = (seed: number): CenturyResult | undefined => {
  if (!results.has(seed)) results.set(seed, tomar("semilla", seed, () => playCentury(seed, 100)));
  return results.get(seed);
};

function table(seed: number, r: CenturyResult): string {
  const rows = r.decades.map(
    (d) =>
      `  año ${String(d.year).padStart(3)}: ${String(d.alive).padStart(3)} vivos, comida ${String(d.food).padStart(6)}, lugar ${d.housing}, ` +
      `nacimientos ${d.births}, generación máx. ${d.maxGen}, muertes ${JSON.stringify(d.deaths)}, ${d.ms} ms`,
  );
  return `semilla ${seed} (${Math.round(r.ms / 1000)} s${r.extinctAt !== null ? `, extinta en el año ${r.extinctAt.toFixed(1)}` : ""}):\n${rows.join("\n")}`;
}

describe("un siglo con todos los sistemas (estrategia simple)", () => {
  for (const seed of parte("semilla", SEEDS)) {
    it(`semilla ${seed}: corre 100 años sin colgarse y con nacimientos`, () => {
      const r = playCentury(seed, 100);
      results.set(seed, r);
      compartir("semilla", seed, r);
      console.log(table(seed, r));
      let births = 0;
      for (const d of r.decades) births += d.births;
      expect(births).toBeGreaterThan(0); // hay generaciones nuevas
      if (r.extinctAt === null) expect(r.sim.tick).toBe(100 * TICKS_PER_YEAR);
      // La comida tiene techo (decisión "El lugar aprieta": se echa a perder): un año por enano, que el saber que
      // conserva (vasijas, humo, despensa) sube en proporción a lo que deja de pudrirse (foodCeiling).
      for (const d of r.decades) expect(d.food, `año ${d.year}, keepPct ${d.keep}`).toBeLessThanOrEqual(foodCeiling(d.alive, d.keep));
    }, 600_000);
  }

  if (principal()) it("llega a los 100 años en al menos 2 de cada 3 semillas, con hijos de la colonia vivos", () => {
    let ok = 0;
    for (const seed of SEEDS) {
      const r = resultOf(seed);
      if (!r || r.extinctAt !== null) continue;
      const last = r.decades[r.decades.length - 1];
      if (last.alive > 0 && last.maxGen >= 1) ok++;
    }
    expect(ok).toBeGreaterThanOrEqual(Math.ceil((SEEDS.length * 2) / 3));
  });

  if (principal()) it("generación 3 o más entre los vivos a los 100 años en al menos la mitad de las semillas (migrantes que equilibran)", () => {
    let ok = 0;
    for (const seed of SEEDS) {
      const r = resultOf(seed);
      if (r && r.decades[r.decades.length - 1].maxGen >= 3) ok++;
    }
    expect(ok).toBeGreaterThanOrEqual(Math.ceil(SEEDS.length / 2));
  });
});
