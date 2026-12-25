/**
 * Autonomía, tramo 3 ("Comer y sacar piedra solos"; diseño "Enanos que trabajan solos (autonomía)" de docs/diseno.md,
 * decisión del 2026-12-25 en docs/decisiones.md): "Se comprueba en 20 partidas sin órdenes: en clásico, 7 de 10
 * llegan al año."
 *  - 20 semillas (1 a 20), el lugar sugerido del mundo (como `playEcon`), 128×128×10, 7 fundadores, clásico.
 *  - Sin órdenes: la partida nueva del juego (`partidaNueva`: "Hacen mucho") y nada más; nadie llama a `sim.apply`.
 *  - Llega al año la colonia que tiene al menos un enano vivo al final del día 365. Se piden 14 de 20.
 * Las semillas van de a dos en partes/autonomia-comida.semilla-*.slow.test.ts (src/core/testing/reparto.ts); el
 * nombre lleva "comida" para correr en el grupo "partidas-y-comida" de GitHub Actions.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { registerSystems } from "./systems";
import { partidaNueva, autonomiaOf } from "./systems/autonomia";
import { cavaOf } from "./systems/cava";
import { newWorldChoice, siteAt } from "./world";
import { historiaDe, conRuinas } from "./historia";
import { REAL_SITE } from "./testing/estrategia";
import { TICKS_PER_DAY } from "./calendar";
import { SalaTipo } from "../content/cava";
import { parte, principal, compartir, tomar } from "./testing/reparto";

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
const DIAS = 365;
/** "7 de 10 llegan al año". */
const LLEGAN = 14;

interface Anio {
  vivos: number;
  huerto: number;
  cantera: number;
}

function jugar(seed: number): Anio {
  const t0 = performance.now();
  const ch = newWorldChoice(seed);
  const sg = ch.suggestions[seed % ch.suggestions.length];
  const sim = new Sim({ ...REAL_SITE, seed, site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)) });
  registerSystems(sim, { dificultad: "clasico" });
  partidaNueva(sim);
  let huerto = -1,
    cantera = -1;
  for (let d = 0; d < DIAS && sim.agents.alive > 0; d++) {
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    const cv = cavaOf(sim)!;
    if (huerto < 0 && cv.salas.some((s) => s.t === SalaTipo.Huerto)) huerto = d;
    if (cantera < 0 && cv.salas.some((s) => s.t === SalaTipo.Cantera)) cantera = d;
  }
  const r = { vivos: sim.agents.alive, huerto, cantera };
  console.log(
    `semilla ${seed} (${sim.site.placeName}): vivos ${r.vivos} al día ${DIAS} | sala del huerto el día ${huerto} | cantera el día ${cantera} (${autonomiaOf(sim)?.cantera ?? 0} casillas) | ${Math.round(performance.now() - t0)} ms`,
  );
  return r;
}

describe("Autonomía, tramo 3: 20 partidas sin órdenes en clásico (7 de 10 llegan al año)", () => {
  const got = new Map<number, Anio>();
  for (const seed of parte("semilla", SEEDS)) {
    it(`semilla ${seed}`, () => {
      const r = jugar(seed);
      got.set(seed, r);
      compartir("semilla", seed, r);
    }, 900_000);
  }

  if (principal())
    it("llegan al año al menos 14 de 20", () => {
      let llegan = 0;
      for (const seed of SEEDS) if ((got.get(seed) ?? tomar("semilla", seed, () => jugar(seed))).vivos > 0) llegan++;
      console.log(`llegan al año: ${llegan} de ${SEEDS.length}`);
      expect(llegan).toBeGreaterThanOrEqual(LLEGAN);
    }, 3_600_000);
});
