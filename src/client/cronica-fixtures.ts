/**
 * Crónica de ejemplo (fase 6, REV6-16): con `?demo=cronica` el lector muestra la crónica de una partida REAL corta,
 * jugada por la estrategia de las pruebas (src/core/testing), escrita por el núcleo tal cual. Nada de prosa a mano:
 * lo que se revisa en la demostración es lo que verá el jugador, con sus errores.
 * Corre en un worker aparte (cronica-demo.worker.ts), fuera del bundle principal y sin tocar la partida en curso.
 */
import { Sim } from "../core/sim";
import { registerSystems } from "../core/systems";
import { newWorldChoice } from "../core/world";
import { siteAt } from "../core/world/eval";
import { erasOf } from "../core/eras";
import { cronicaOf } from "../core/cronica";
import type { CronicaApi } from "../core/cronica/api";
import { newStrategy, strategyDay, strategyInquiries } from "../core/testing/estrategia";
import { strategyCrisis, strategyHearths } from "../core/testing/eras";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../core/calendar";

/** La partida de ejemplo: semilla del mundo, lugar sugerido y años jugados. */
export const DEMO = { seed: 42, sugerencia: 1, years: 4 } as const;

/** Juega la partida de ejemplo y devuelve su simulación y su crónica (la del núcleo). */
export function demoPartida(o: { seed?: number; sugerencia?: number; years?: number } = {}): { sim: Sim; api: CronicaApi } {
  const seed = o.seed ?? DEMO.seed;
  const { world, suggestions } = newWorldChoice(seed);
  const s = suggestions[Math.min(o.sugerencia ?? DEMO.sugerencia, suggestions.length - 1)];
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10, site: siteAt(world, s.x, s.y) });
  registerSystems(sim, { world: { world, x: s.x, y: s.y } });
  const eras = erasOf(sim)!;
  const st = newStrategy(true);
  const days = Math.round(((o.years ?? DEMO.years) * TICKS_PER_YEAR) / TICKS_PER_DAY);
  for (let d = 0; d < days && sim.agents.alive > 0; d++) {
    strategyDay(sim, st);
    strategyInquiries(sim);
    strategyHearths(sim, st, eras);
    strategyCrisis(sim, eras);
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
  }
  return { sim, api: cronicaOf(sim)! };
}
