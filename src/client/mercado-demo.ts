/**
 * Solo con `?demo=pueblo` (demoPueblo("mercado…") en la consola): fase 10, tramo 10e. La principal con su aldea y lo
 * que abre la moneda y la liga dado a mano (testkit), corrida hasta que queda puesta la carta del caso:
 * "mercado" (Disco con marca), "mercado-mercader", "mercado-libre", "mercado-pide", "mercado-tunel". No es parte del
 * juego: corre en el worker.
 */
import type { Sim } from "../core/sim";
import { armarPueblo } from "./pueblo-demo";
import { ciudadesOf } from "../core/ciudades";
import { mercadoOf } from "../core/mercado";
import { darMercado, hastaCarta, elegir, clanesAmigos, proximaEstacion } from "../core/mercado/testkit";

export function armarMercado(caso: string): Sim {
  const sim = armarPueblo("aldea");
  sim.stock.ore = 60;
  const h = ciudadesOf(sim)?.entry(1);
  if (caso === "mercado") {
    darMercado(sim, "moneda", "balanza");
    hastaCarta(sim, "mercado:moneda", 3);
    return sim;
  }
  if (caso === "mercado-mercader") {
    darMercado(sim, "moneda", "balanza", "tablilla_deuda");
    elegir(sim, hastaCarta(sim, "mercado:moneda", 3), "Ley plena");
    mercadoOf(sim)!.monedas = 120;
    for (let k = 0; k < 16 && !sim.cards.some((c) => c.source === "mercado:mercader"); k++) {
      clanesAmigos(sim, 30);
      proximaEstacion(sim);
    }
    return sim;
  }
  if (caso === "mercado-libre" || caso === "mercado-pide") {
    darMercado(sim, "ciudad_libre");
    for (let k = 0; k < 3 && !sim.cards.some((c) => c.source === "liga:libre"); k++) {
      if (h) h.apego = 40;
      proximaEstacion(sim);
    }
    if (caso === "mercado-libre") return sim;
    const c = sim.cards.find((x) => x.source === "liga:libre");
    if (c) elegir(sim, c.id, "Que sea libre");
    for (let k = 0; k < 3 && !sim.cards.some((x) => x.source === "liga:pide"); k++) proximaEstacion(sim);
    return sim;
  }
  if (caso === "mercado-tunel") {
    darMercado(sim, "camino_tunel", "cartas");
    sim.stock.stone = 2000;
    for (let k = 0; k < 3 && !sim.cards.some((c) => c.source === "liga:tunel"); k++) proximaEstacion(sim);
    return sim;
  }
  return sim;
}
