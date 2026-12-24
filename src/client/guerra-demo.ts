/**
 * Fase 9a, solo con `?demo=guerra` (demoGuerra(caso) en la consola, después de fundar en un mundo): arma en el worker la
 * escalada con el clan más cercano para revisar las cartas. "afilan" deja la carta de afilan hachas; "enviado" (por
 * defecto) corre hasta que llega el enviado; "paz" declara, choca por defecto y deja la carta de paz. No es parte del
 * juego: cambia la partida.
 */
import type { Sim } from "../core/sim";
import { TICKS_PER_DAY } from "../core/calendar";
import { worldOf, generateWorld, suggestSites } from "../core/world";
import { comercioOf } from "../core/comercio";
import { eventsOf } from "../core/events";
import { guerraOf } from "../core/guerra";

const correr = (sim: Sim, hasta: (s: Sim) => boolean, max = 60) => {
  for (let d = 0; d < max && !hasta(sim); d++) for (let i = 0; i < TICKS_PER_DAY; i++) sim.step();
};

export function demoGuerra(sim: Sim, caso = "enviado"): string {
  const rel = guerraOf(sim);
  const w = worldOf(sim);
  if (!rel || !w) return "Sin mundo: funda en un mundo primero.";
  while (sim.tick < 7 * TICKS_PER_DAY) sim.step();
  const c = w.world.clans.filter((k) => !w.gone[k.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id)[0].id;
  const co = comercioOf(sim);
  for (let k = 0; k < 3; k++) co?.agraviar(c, "deuda");
  rel.agraviar(c, 45, "Por el enviado que no volvió");
  const ev = eventsOf(sim);
  if (ev) ev.ctx.st.lastThreat = -1e9;
  const hay = (src: string) => (s: Sim) => s.cards.some((k) => k.source === src);
  correr(sim, hay("guerra:afilan"));
  if (caso === "afilan") return `Los ${rel.nombre(c)} afilan hachas (${rel.ganas(c)}).`;
  correr(sim, hay("guerra:enviado"));
  if (caso !== "paz") return `Llegó el enviado de los ${rel.nombre(c)}.`;
  const env = sim.cards.find((k) => k.source === "guerra:enviado");
  if (env) sim.apply({ type: "choose", card: env.id, option: 2 });
  correr(sim, hay("exterior:hueste:llega"), 120);
  const llega = sim.cards.find((k) => k.source === "exterior:hueste:llega");
  if (llega) sim.apply({ type: "choose", card: llega.id, option: 1 });
  correr(sim, hay("guerra:paz"));
  return `Guerra con los ${rel.nombre(c)}: carta de paz.`;
}

/** El lugar de la demo cuando la partida no tiene mundo (la demo funda una nueva en el primer lugar sugerido). */
export function lugarDemo(seed = 31): { seed: number; x: number; y: number } {
  const s = suggestSites(generateWorld(seed))[0];
  return { seed, x: s.x, y: s.y };
}
