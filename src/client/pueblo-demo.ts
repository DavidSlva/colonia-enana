/**
 * Solo con `?demo=pueblo` (main.ts: demoPueblo() en la consola): una principal del Asentamiento con más de 40 adultos
 * y comida de sobra. `caso` "carta": queda la carta de la expedición; "aldea": la expedición ya llegó y la aldea
 * duerme desde ayer (se puede ir a mirar); "tramo2": además con tributo, un envío fijo, un envío en camino y su
 * apego bajando (la carta de lo que pide puede estar puesta). No es parte del juego: corre en el worker.
 */
import { Sim } from "../core/sim";
import { registerSystems } from "../core/systems";
import { generateWorld } from "../core/world/gen";
import { siteAt, suggestSites } from "../core/world/eval";
import { erasOf } from "../core/eras";
import { ciudadesOf, alAlba } from "../core/ciudades";
import { TICKS_PER_DAY } from "../core/calendar";
import { darMarchaLarga } from "../core/ciudades/testkit";
import { saberOf } from "../core/saber";
import { worldOf } from "../core/world";
import { Tier } from "../core/agents";
import { DESCUBRIMIENTOS } from "../content/saber";
import { caravanasOf } from "../core/comercio/caravana";

export function armarPueblo(caso: string, seed = 3): Sim {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 128, h: 128, d: 10, seed, colonists: 48, site: siteAt(world, s.x, s.y) });
  registerSystems(sim);
  erasOf(sim)!.st.era = 1;
  sim.stock.food = 3000;
  sim.stock.stone = 200;
  darMarchaLarga(sim);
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
  if (caso === "tramo2") {
    // Tramo 2: la aldea con mucho tributo y su habla que se aleja, un envío en camino y unos días para que pida.
    sim.apply({ type: "ciudad", act: "tributo", id: 1, n: 2 });
    sim.apply({ type: "ciudad", act: "fijo", id: 1, a: 0, comida: 20, piedra: 0 });
    const h = m.entry(1);
    if (h) h.deriva = 600;
    for (let d = 0; d < 4; d++) for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    sim.apply({ type: "ciudad", act: "envio", id: 0, a: 1, comida: 20, piedra: 0 });
  }
  if (caso === "caravana") {
    // Fase 7c, tramo 2: "Los que van" sabido, algo apartado, una ruta ya andada (camino) y una caravana en camino.
    const sab = saberOf(sim)!;
    const d = DESCUBRIMIENTOS.findIndex((x) => x.id === "los_que_van");
    for (let a = 0; a < sim.agents.count; a++)
      if (sim.agents.tier[a] === Tier.Detailed) {
        sab.darSaber(sim.agents.nameId[a], d);
        sab.recount(); // la cuenta del día ya lo incluye (si no, al cerrar el día se pierde)
        break;
      }
    sim.stock.stone = 400;
    const car = caravanasOf(sim);
    const w = worldOf(sim)!;
    const cs = w.world.clans.filter((c) => !w.gone[c.id]).sort((a, b) => w.distance(a) - w.distance(b));
    const o = car?.origen();
    if (car && o && cs.length > 1) {
      car.rutas.push({ o: o.id, k: 0, d: cs[1].id, viajes: 3, mala: 0, nombre: "el Camino del cuero" });
      sim.apply({ type: "trato", act: "ir", clan: cs[0].id });
      const card = sim.cards.find((k) => k.source === "comercio:caravana" && k.options.length === 2);
      if (card) sim.apply({ type: "choose", card: card.id, option: 1 });
      for (let t = 0; t < TICKS_PER_DAY + 10; t++) sim.step();
    }
  }
  return sim;
}
