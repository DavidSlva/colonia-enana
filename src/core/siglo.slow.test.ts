/**
 * Prueba lenta (no corre con `npm test`; se corre con `npm run test:lento`): un siglo con TODOS los sistemas
 * (personas y vida, trabajos, recolección, huertos, fauna, caza, fuego, tallado, director de eventos,
 * encargos y tradición) en el mapa de 64×64×4 con 10 colonos, jugado por la estrategia simple de
 * src/core/testing/estrategia.ts (huerto al inicio, escalera y sala, hoguera, más huerto bajo tierra y más
 * salas cuando falta lugar). Cada semilla tarda ~85–150 s (la colonia llega a 34–84 enanos). Imprime población, comida, nacimientos y muertes
 * por causa de cada década (los números están en docs/decisiones.md, "Economía de las estaciones" y
 * "Generaciones: migrantes que equilibran al clan").
 */
import { describe, it, expect } from "vitest";
import { playCentury, type CenturyResult } from "./testing/estrategia";
import { TICKS_PER_YEAR } from "./calendar";

const SEEDS = [2026, 11, 7];
const results = new Map<number, CenturyResult>();

function table(seed: number, r: CenturyResult): string {
  const rows = r.decades.map(
    (d) =>
      `  año ${String(d.year).padStart(3)}: ${String(d.alive).padStart(3)} vivos, comida ${String(d.food).padStart(6)}, lugar ${d.housing}, ` +
      `nacimientos ${d.births}, generación máx. ${d.maxGen}, muertes ${JSON.stringify(d.deaths)}, ${d.ms} ms`,
  );
  return `semilla ${seed} (${Math.round(r.ms / 1000)} s${r.extinctAt !== null ? `, extinta en el año ${r.extinctAt.toFixed(1)}` : ""}):\n${rows.join("\n")}`;
}

describe("un siglo con todos los sistemas (estrategia simple)", () => {
  for (const seed of SEEDS) {
    it(`semilla ${seed}: corre 100 años sin colgarse y con nacimientos`, () => {
      const r = playCentury(seed, 100);
      results.set(seed, r);
      console.log(table(seed, r));
      let births = 0;
      for (const d of r.decades) births += d.births;
      expect(births).toBeGreaterThan(0); // hay generaciones nuevas
      if (r.extinctAt === null) expect(r.sim.tick).toBe(100 * TICKS_PER_YEAR);
    }, 600_000);
  }

  it("llega a los 100 años en al menos 2 de 3 semillas, con hijos de la colonia vivos", () => {
    let ok = 0;
    for (const seed of SEEDS) {
      const r = results.get(seed);
      if (!r || r.extinctAt !== null) continue;
      const last = r.decades[r.decades.length - 1];
      if (last.alive > 0 && last.maxGen >= 1) ok++;
    }
    expect(ok).toBeGreaterThanOrEqual(2);
  });

  it("generación 3 o más entre los vivos a los 100 años en al menos 2 de 3 semillas (migrantes que equilibran)", () => {
    let ok = 0;
    for (const seed of SEEDS) {
      const r = results.get(seed);
      if (r && r.decades[r.decades.length - 1].maxGen >= 3) ok++;
    }
    expect(ok).toBeGreaterThanOrEqual(2);
  });
});
