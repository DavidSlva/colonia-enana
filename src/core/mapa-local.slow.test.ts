/**
 * Prueba lenta (`npm run test:lento`): el lugar cambia de verdad qué se puede hacer (condición de la fase 4).
 *
 * Cuatro lugares que contrastan, jugados 5 años por la misma estrategia simple (src/core/testing/estrategia.ts) con
 * dos semillas cada uno. Se mide comida, muertes y mineral, y se exige:
 *  - que los lugares difieran de forma clara (comida silvestre, mineral, qué se excava, cuánto aprieta el invierno);
 *  - que ninguno sea imposible: con la estrategia, la colonia sigue viva a los 5 años en todos.
 * Los números de una corrida están en docs/decisiones.md ("Mapa local según el lugar").
 */
import { describe, it, expect } from "vitest";
import { playSite, type SiteRun } from "./testing/estrategia";
import { Biome, Geology, DEFAULT_SITE, type SiteParams } from "./world/site";

export const CONTRAST_SITES: Record<string, SiteParams> = {
  bosque: DEFAULT_SITE,
  tundra: { ...DEFAULT_SITE, seed: 101, biome: Biome.Tundra, geology: Geology.Ignea, temperature: -8, rainfall: 30, elevation: 65, life: 30, danger: 45 },
  desierto: { ...DEFAULT_SITE, seed: 202, biome: Biome.Desierto, geology: Geology.Sedimentaria, temperature: 27, rainfall: 10, elevation: 30, life: 25, danger: 30, cavernDepths: [3] },
  selva: { ...DEFAULT_SITE, seed: 303, biome: Biome.Selva, geology: Geology.Caliza, temperature: 26, rainfall: 90, elevation: 20, life: 85, danger: 65, cavernDepths: [3], surfaceWater: true },
};

const SEEDS = [5, 2026];
const YEARS = 5;
const runs = new Map<string, SiteRun[]>();

function line(name: string, seed: number, r: SiteRun): string {
  return (
    `${name.padEnd(8)} semilla ${String(seed).padStart(4)}: ${r.alive} vivos, ${r.births} nacidos, muertes ${JSON.stringify(r.deaths)}, ` +
    `comida ${r.food} (por año ${r.foodByYear.join("/")}; mínima en invierno ${r.minWinterFood}), piedra ${r.stone}, mineral ${r.ore}, ` +
    `excavado ${JSON.stringify(r.mined)}${r.extinctAt !== null ? `, EXTINTA en el año ${r.extinctAt.toFixed(2)}` : ""} (${Math.round(r.ms / 1000)} s)`
  );
}

const sum = (rs: SiteRun[], f: (r: SiteRun) => number) => rs.reduce((a, r) => a + f(r), 0);

describe("el lugar cambia qué se puede hacer (5 años, estrategia simple)", () => {
  for (const [name, site] of Object.entries(CONTRAST_SITES))
    it(`${name}: la colonia sigue viva a los ${YEARS} años`, () => {
      const rs: SiteRun[] = [];
      for (const seed of SEEDS) {
        const r = playSite(seed, site, YEARS);
        console.log(line(name, seed, r));
        rs.push(r);
        expect(r.extinctAt, `${name} semilla ${seed}`).toBeNull();
        expect(r.alive).toBeGreaterThanOrEqual(5);
      }
      runs.set(name, rs);
    }, 900_000);

  it("los lugares difieren de forma significativa", () => {
    const g = (n: string) => runs.get(n)!;
    for (const n of Object.keys(CONTRAST_SITES)) expect(runs.has(n), n).toBe(true);
    const mined = (n: string, mat: string) => sum(g(n), (r) => r.mined[mat] ?? 0);
    // Geología: cada lugar excava su propia piedra; la tundra ígnea no tiene esquisto, el bosque no tiene basalto.
    expect(mined("tundra", "basalto") + mined("tundra", "obsidiana") + mined("tundra", "granito")).toBeGreaterThan(0);
    expect(mined("bosque", "basalto")).toBe(0);
    expect(mined("desierto", "arenisca") + mined("desierto", "lutita")).toBeGreaterThan(0);
    expect(mined("selva", "toba") + mined("selva", "caliza")).toBeGreaterThan(0);
    // El mineral sigue a la geología: la roca ígnea da más que la sedimentaria (que da hulla, no mineral).
    expect(sum(g("tundra"), (r) => r.ore)).toBeGreaterThan(sum(g("desierto"), (r) => r.ore));
    // El clima: el invierno aprieta más en la tundra que en la selva (sin invierno).
    expect(sum(g("selva"), (r) => r.minWinterFood)).toBeGreaterThan(sum(g("tundra"), (r) => r.minWinterFood));
    // La comida silvestre: la selva rica guarda más que el desierto seco.
    expect(sum(g("selva"), (r) => r.food)).toBeGreaterThan(sum(g("desierto"), (r) => r.food));
  });
});
