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
import { ensayoSueno, ciudadesOf, alAlba } from ".";
import { generateWorld } from "../world/gen";
import { siteAt, suggestSites } from "../world/eval";
import { erasOf } from "../eras";
import { saberOf } from "../saber";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { Tier } from "../agents";
import { People } from "../people";
import { ADULT_AGE } from "../people/life";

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

/** Pruebas y `?demo=pueblo`: el adulto de menor id de la ciudad sabe "Marcha larga" (la condición de la expedición). */
export function darMarchaLarga(sim: Sim): void {
  const sab = saberOf(sim);
  const d = DESCUBRIMIENTOS.findIndex((x) => x.id === "marcha_larga");
  if (!sab || d < 0) return;
  for (let a = 0; a < sim.agents.count; a++) {
    const p = sim.agents.nameId[a];
    if (sim.agents.tier[a] === Tier.Detailed && sim.people instanceof People && sim.people.ageOf(p) >= ADULT_AGE) {
      sab.darSaber(p, d);
      return;
    }
  }
}

/** Una principal con más de 40 adultos, comida de sobra, el Asentamiento y "Marcha larga". */
export function principalLista(seed = 3): Sim {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 48, site: siteAt(world, s.x, s.y) });
  registerSystems(sim);
  erasOf(sim)!.st.era = 1;
  sim.stock.food = 3000;
  sim.stock.stone = 200;
  darMarchaLarga(sim);
  return sim;
}

/** Manda la expedición al primer lugar y corre hasta que llegue (y un día más, para poder ir a mirar). */
export function fundarAldea(sim: Sim): void {
  const m = ciudadesOf(sim)!;
  const v = m.view();
  if (!v.fundar.ok) throw new Error(v.fundar.causa);
  const l = v.fundar.lugares[0];
  sim.apply({ type: "ciudad", act: "expedicion", x: l.x, y: l.y });
  const card = sim.cards.find((c) => c.title.startsWith("¿Una aldea"));
  if (!card) throw new Error("sin carta de la expedición");
  sim.apply({ type: "choose", card: card.id, option: 0 });
  const llega = m.exped!.llega;
  while (sim.tick <= llega + TICKS_PER_DAY) sim.step();
  alAlba(sim);
}
