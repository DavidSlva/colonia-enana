/**
 * Fase 8b, condición de "lista cuando" (docs/diseno.md, tramo 8b): en 15 de 20 partidas de 30 años se encuentra algo
 * del pasado (una ruina hallada, un artefacto, una tablilla o lo que trae el río, con su hecho en la crónica).
 * Partida como la del teléfono: lugar sugerido del mundo con sus ruinas (`conRuinas`, como el worker), 128×128×10, 7
 * fundadores y la estrategia de siempre. Cada partida para en cuanto encuentra algo (lo que se mide es si llega).
 * Las semillas van de a dos en partes/ruinas.semilla-*.slow.test.ts (src/core/testing/reparto.ts); el total, en el
 * principal.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { newWorldChoice, siteAt } from "../world";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { newStrategy, strategyDay, REAL_SITE } from "../testing/estrategia";
import { parte, principal, compartir, tomar } from "../testing/reparto";
import { historiaDe, conRuinas, ruinasOf } from ".";

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
const YEARS = 30;
const MIN_FOUND = 15;

interface Hallazgo {
  /** Año del primer hallazgo (−1: ninguno en 30 años). */
  anio: number;
  que: string;
  ruinas: number;
  ms: number;
}

function jugar(seed: number): Hallazgo {
  const t0 = performance.now();
  const ch = newWorldChoice(seed);
  const sg = ch.suggestions[seed % ch.suggestions.length];
  const site = conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world));
  const sim = new Sim({ ...REAL_SITE, seed, site });
  registerSystems(sim);
  const s = newStrategy();
  const days = YEARS * (TICKS_PER_YEAR / TICKS_PER_DAY);
  const algo = () => {
    for (const p of ["ruina:hallada", "hallazgo:", "tablilla:"]) if (sim.cronica!.count({ kinds: [HechoTipo.Otro], prefijo: p }) > 0) return p;
    return "";
  };
  for (let d = 0; d < days; d++) {
    strategyDay(sim, s);
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    const q = algo();
    if (q) return { anio: Math.ceil(sim.tick / TICKS_PER_YEAR), que: q, ruinas: ruinasOf(sim)?.ruinas.length ?? 0, ms: performance.now() - t0 };
    if (sim.agents.alive === 0) break;
  }
  return { anio: -1, que: "", ruinas: ruinasOf(sim)?.ruinas.length ?? 0, ms: performance.now() - t0 };
}

describe("8b: en 30 años se encuentra algo del pasado", () => {
  for (const seed of parte("semilla", SEEDS)) {
    it(`semilla ${seed}`, () => {
      const r = jugar(seed);
      console.log(`semilla ${seed}: ${r.anio >= 0 ? `año ${r.anio}: ${r.que}` : "nada en 30 años"} | ruinas en el mapa ${r.ruinas} | ${Math.round(r.ms)} ms`);
      compartir("semilla", seed, r);
    }, 1_800_000);
  }

  if (principal())
    it(`al menos ${MIN_FOUND} de ${SEEDS.length} partidas encuentran algo del pasado`, () => {
      const rs = SEEDS.map((s) => tomar("semilla", s, () => jugar(s)));
      const n = rs.filter((r) => r.anio >= 0).length;
      console.log(`encuentran algo: ${n} de ${SEEDS.length} (años: ${rs.map((r) => r.anio).join(" ")})`);
      expect(n).toBeGreaterThanOrEqual(MIN_FOUND);
    }, 7_200_000);
});
