/**
 * Fase 9, tramo 9d, solo con `?demo=campana` (demoCampana() en la consola, después de fundar en un mundo): arma en el
 * worker lo que se ve de la guerra en el mapa del mundo para revisar la pantalla. Dos clanes cercanos entran en guerra
 * (sale su hueste, que ya marcha), se sabe de ella, hay un camino nuestro hecho, el clan más cercano está en guerra con
 * nosotros (9a: `Relaciones.abrir`) y salen los nuestros a cobrar. No es parte del juego: cambia la
 * partida.
 */
import type { Sim } from "../core/sim";
import { TICKS_PER_DAY } from "../core/calendar";
import { worldOf } from "../core/world";
import { exteriorOf } from "../core/exterior";
import { erasOf } from "../core/eras";
import { campanaOf } from "../core/campana";
import { guerraOf } from "../core/guerra";
import { caravanasOf } from "../core/comercio/caravana";
import { Clase, CAUSA } from "../content/exterior";
import { CAMINO_DESDE } from "../content/caravanas";

export function demoCampana(sim: Sim): string {
  const ex = exteriorOf(sim);
  const w = worldOf(sim);
  const ca = campanaOf(sim);
  if (!ex || !w || !ca) return "Sin mundo: funda en un mundo primero.";
  const er = erasOf(sim);
  if (er && er.st.era < 1) er.st.era = 1;
  sim.stock.food = Math.max(sim.stock.food, 800);
  const vivos = w.world.clans.filter((c) => !w.gone[c.id]).sort((p, q) => w.distance(p) - w.distance(q) || p.id - q.id);
  if (vivos.length < 3) return "Faltan clanes vecinos.";
  const enemigo = vivos[0];
  // La guerra con nosotros es de 9a; sin ella (partida sin guerra), un enlace de prueba.
  const rel = guerraOf(sim);
  if (rel) {
    if (!rel.guerraCon(enemigo.id)) rel.abrir(enemigo.id, { k: "agravio", frase: "Por la demo", t: sim.tick, peso: 40 }, "cobrar", false, true);
  } else ca.enlace = { guerraCon: (b) => (b.k === "clan" && b.clan === enemigo.id ? 1 : -1) };
  // Una guerra del mundo entre dos clanes lejos entre sí, para que la hueste cruce el mapa.
  const [a, b] = [vivos[1], vivos.slice(2).sort((p, q) => Math.abs(q.x - vivos[1].x) + Math.abs(q.y - vivos[1].y) - (Math.abs(p.x - vivos[1].x) + Math.abs(p.y - vivos[1].y)) || p.id - q.id)[0]];
  w.pop[a.id * 3 + 1] = Math.max(w.pop[a.id * 3 + 1], 50);
  const g = ex.nuevoHecho(Clase.Guerra, a.id, b.id, 23, "codicia", CAUSA.codicia(a.name, b.name), 2);
  ex.saber(g.id, 0 as never, -1, 90);
  // Un camino nuestro hecho hacia el clan que ataca (su hueste lo corta al salir) y el peaje.
  const car = caravanasOf(sim);
  if (car && !car.rutas.some((r) => r.d === a.id)) car.rutas.push({ o: 0, k: 0, d: a.id, viajes: CAMINO_DESDE, mala: 0, nombre: `Camino de los ${a.name}` });
  for (let d = 0; d < 3; d++) for (let i = 0; i < TICKS_PER_DAY; i++) sim.step();
  sim.apply({ type: "campana", act: "marchar", clan: enemigo.id, objetivo: "cobrar" });
  const card = sim.cards.find((c) => c.source === "campana:marchar");
  if (card) sim.apply({ type: "choose", card: card.id, option: 1 });
  else {
    // La colonia recién fundada es chica ("Somos pocos"): para la demo marchan tres igual.
    const { aptos } = ca.aptos();
    if (aptos.length >= 3) ca.enviar(1, { k: "colonia", ciudad: 0 }, { k: "clan", clan: enemigo.id }, "cobrar", aptos.slice(0, 3), 9);
  }
  sim.step();
  return `${ca.huestes.filter((h) => h.e < 3).length} huestes, ${ca.marchas.length} marchas (contra los ${enemigo.name})`;
}
