/**
 * Fase 7b: la prueba de fidelidad de la ciudad dormida (docs/diseno.md, regla 5 de "Varias ciudades"). Una colonia con
 * la estrategia de las pruebas largas vive `aprende` años despierta; desde ahí, la misma partida pasa un año despierta
 * (copia guardada y cargada, con la estrategia) y un año dormida (`ensayoSueno`). Se comparan la gente al final y la
 * comida media del año (la comida de un día cualquiera salta mucho de un año a otro también despierta: ver la
 * decisión "Fase 7b, tramo 1").
 */
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { newStrategy, strategyDay, type StrategyState } from "../testing/estrategia";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { ensayoSueno } from ".";

export interface Fidelidad {
  seed: number;
  despierta: { pop: number; comidaMedia: number; comidaFin: number };
  dormida: { pop: number; comidaMedia: number; comidaFin: number };
  /** Diferencias relativas a la despierta (0,15 = 15 %). */
  difPop: number;
  difComida: number;
  /** Lo que tardó el despertar (ms). */
  despertarMs: number;
}

const DIAS_AÑO = TICKS_PER_YEAR / TICKS_PER_DAY;

function jugar(s: Sim, st: StrategyState, ticks: number): number {
  let suma = 0;
  for (let t = 0; t < ticks; t++) {
    if (s.tick % TICKS_PER_DAY === 0) {
      strategyDay(s, st);
      suma += s.stock.food;
    }
    s.step();
  }
  return suma / (ticks / TICKS_PER_DAY);
}

export function fidelidad(seed: number, aprende = 2): Fidelidad {
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10 });
  registerSystems(sim);
  const st = newStrategy();
  jugar(sim, st, aprende * TICKS_PER_YEAR);
  const copia = loadSim(saveSim(sim));
  registerSystems(copia);
  const media = jugar(copia, JSON.parse(JSON.stringify(st)) as StrategyState, TICKS_PER_YEAR);
  let suma = 0;
  const t0 = performance.now();
  const dormida = ensayoSueno(sim, DIAS_AÑO, (r) => (suma += r.foodM / 1000));
  const ms = performance.now() - t0;
  const d = { pop: copia.agents.alive, comidaMedia: Math.round(media), comidaFin: Math.floor(copia.stock.food) };
  const z = { pop: dormida.agents.alive, comidaMedia: Math.round(suma / DIAS_AÑO), comidaFin: Math.floor(dormida.stock.food) };
  return {
    seed,
    despierta: d,
    dormida: z,
    difPop: Math.abs(z.pop - d.pop) / Math.max(1, d.pop),
    difComida: Math.abs(z.comidaMedia - d.comidaMedia) / Math.max(1, d.comidaMedia),
    despertarMs: ms,
  };
}
