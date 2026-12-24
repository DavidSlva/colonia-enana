/**
 * Fase 8, solo con `?demo=exterior` (demoExterior() en la consola, después de fundar en un mundo): arma en el worker lo
 * que se ve del mundo exterior para revisar la pantalla. Los clanes se apiñan (guerras y pestes con su causa), lo que
 * pasó se corre un mes atrás para que se sepa, y el clan más cercano, agraviado, manda una hueste que ya marcha. No es
 * parte del juego: cambia la partida.
 */
import type { Sim } from "../core/sim";
import { TICKS_PER_DAY } from "../core/calendar";
import { worldOf } from "../core/world";
import { comercioOf } from "../core/comercio";
import { exteriorOf } from "../core/exterior";
import { eventsOf } from "../core/events";
import { Clase, CAUSA } from "../content/exterior";

export function demoExterior(sim: Sim): string {
  const ex = exteriorOf(sim);
  const w = worldOf(sim);
  if (!ex || !w) return "Sin mundo: funda en un mundo primero.";
  // Fuera de la red de seguridad del director (la hueste no sale en los primeros días).
  while (sim.tick < 7 * TICKS_PER_DAY) sim.step();
  for (const c of w.world.clans) w.pop[c.id * 3 + 1] = Math.max(w.pop[c.id * 3 + 1], c.capacity);
  for (let k = 0; k < 4; k++) ex.estacion();
  // Una guerra por codicia entre los dos clanes más cercanos entre sí (en un mundo tranquilo puede no haber ninguna).
  const vivos = w.world.clans.filter((c) => !w.gone[c.id]);
  if (!ex.hechos.some((h) => h.k === Clase.Guerra) && vivos.length >= 2) {
    const [a, b] = vivos.sort((p, q) => w.distance(p) - w.distance(q) || p.id - q.id).slice(1, 3);
    const g = ex.nuevoHecho(Clase.Guerra, a.id, b.id, 23, "codicia", CAUSA.codicia(a.name, b.name), 2);
    g.x = (a.x + b.x) >> 1;
    g.y = (a.y + b.y) >> 1;
  }
  // MD6: que obre el dios de un clan grande y viejo (castigo o bendición), para ver su rumor.
  for (let k = 0; k < 60 && !ex.hechos.some((h) => h.k === Clase.Dios) && w.world.clans.some((c) => ex.diosDeClan(c.id)); k++) {
    ex.diosesDeClanes();
    if (!ex.hechos.some((h) => h.k === Clase.Dios)) ex.diosActo = [];
  }
  for (const h of ex.hechos) h.t -= 40 * TICKS_PER_DAY;
  const near = w.world.clans.filter((c) => !w.gone[c.id]).sort((a, b) => w.distance(b) - w.distance(a) || a.id - b.id);
  // El más lejano de los cercanos (a 4 celdas o más) para que la marcha se vea en el mapa.
  const c = near.find((k) => w.distance(k) >= 4 && w.distance(k) <= 10) ?? near[near.length - 1];
  const co = comercioOf(sim);
  co?.agraviar(c.id, "deuda");
  co?.agraviar(c.id, "deuda");
  // La colonia rica y el director libre: la hueste puede salir (su motivo es el agravio de arriba).
  sim.stock.stone += 1500;
  const ev = eventsOf(sim);
  if (ev) ev.ctx.st.lastThreat = -1e9;
  const q = ex.planearHueste(true);
  // Se corre hasta que la colonia sabe de ella (el aviso llega días antes de que esté a la vista).
  for (let d = 0; q && q.aviso < 0 && q.e < 3 && d < 30; d++) for (let i = 0; i < TICKS_PER_DAY; i++) sim.step();
  ex.run();
  return `${ex.hechos.length} hechos, ${ex.rumores.length} rumores${q ? `, hueste del clan ${c.name}` : ""}`;
}
