/**
 * Solo con `?demo=pueblo` (main.ts: demoPueblo() en la consola): una principal del Asentamiento con más de 40 adultos
 * y comida de sobra. `caso` "carta": queda la carta de la expedición; "aldea": la expedición ya llegó y la aldea
 * duerme desde ayer (se puede ir a mirar). No es parte del juego: corre en el worker.
 */
import { Sim } from "../core/sim";
import { registerSystems } from "../core/systems";
import { generateWorld } from "../core/world/gen";
import { siteAt, suggestSites } from "../core/world/eval";
import { erasOf } from "../core/eras";
import { ciudadesOf, alAlba } from "../core/ciudades";
import { TICKS_PER_DAY } from "../core/calendar";

export function armarPueblo(caso: string, seed = 3): Sim {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 128, h: 128, d: 10, seed, colonists: 48, site: siteAt(world, s.x, s.y) });
  registerSystems(sim);
  erasOf(sim)!.st.era = 1;
  sim.stock.food = 3000;
  sim.stock.stone = 200;
  const m = ciudadesOf(sim)!;
  const l = m.view().fundar.lugares[0];
  if (!l) return sim;
  sim.apply({ type: "ciudad", act: "expedicion", x: l.x, y: l.y });
  if (caso === "carta") return sim;
  const card = sim.cards.find((c) => c.title.startsWith("¿Una aldea"));
  if (card) sim.apply({ type: "choose", card: card.id, option: 0 });
  const llega = m.exped?.llega ?? sim.tick;
  while (sim.tick <= llega + TICKS_PER_DAY) sim.step();
  alAlba(sim);
  return sim;
}
