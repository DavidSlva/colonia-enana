/**
 * Fase 10, tramo 10b, solo con `?demo=carros` (demoCarros() en la consola, después de fundar): una colonia que sabe la
 * rueda y allanar, con un rumiapiedra criado y una cantera marcada lejos del fuego; juega hasta el caso y dice dónde
 * mirar. `caso`: "atasco" (por defecto: la carta de los atascos con el trazo propuesto), "carro" (el primer carro llega
 * con su piedra), "juguete" (sin animal: la carta de la rueda que es un juguete), "cuna" (el carro que baja solo por la
 * rampa). No es parte del juego: cambia la partida (los saberes se abren con `abrirCarros`, como en las pruebas).
 */
import type { Sim } from "../core/sim";
import { Tile, Mark } from "../core/map";
import { TICKS_PER_DAY } from "../core/calendar";
import { stoneAgeOf } from "../core/systems/stoneage";
import { FAUNA_GROWN_TICKS } from "../core/systems/tuning";
import { SP_RUMIAPIEDRA } from "../core/systems/fauna";
import { crianzaOf } from "../core/criaturas/crianza";
import { saberOf } from "../core/saber";
import { abrirCarros, carrosOf, CaminoTipo } from "../core/carros";
import { CARTA_ATASCO, CARTA_JUGUETE, CARTA_CUNA } from "../content/carros";

export function demoCarros(sim: Sim, caso = ""): { look: [number, number, number] | null; dice: string } {
  const st = stoneAgeOf(sim);
  const cr = crianzaOf(sim);
  if (!st || !carrosOf(sim)) return { look: null, dice: "Sin colonia: funda una primero." };
  const m = sim.map;
  // Como `?demo=crianza`: se sabe Amansar sin guardarlo (si no, el animal se vuelve arisco y no tira).
  const sb = saberOf(sim);
  if (sb) {
    const was = sb.unlocked.bind(sb);
    sb.unlocked = (k: string) => k === "amansar" || was(k);
  }
  if (caso !== "juguete" && cr) {
    const k = st.fauna.add(SP_RUMIAPIEDRA, sim.agents.pos[0], sim.tick - 2 * FAUNA_GROWN_TICKS);
    if (k >= 0) cr.criar(k, -1, -1, -1);
  }
  const car = abrirCarros(sim, caso === "juguete" ? ["rueda"] : ["rueda", "allanar"]);
  st.fuel += 40;
  sim.stock.food = Math.max(sim.stock.food, 400);
  const dep = car.dep;
  const look = (i: number): [number, number, number] => [m.xOf(i), m.yOf(i), m.zOf(i)];
  if (caso === "cuna") {
    // Una escalera con rampa junto al fuego y un carro cargado que su carretero suelta en ella.
    const P = m.w * m.h;
    const arriba = m.idx(Math.min(m.w - 2, m.xOf(dep) + 3), m.yOf(dep), 0);
    if (m.d < 2) return { look: null, dice: "El mapa no tiene nivel de abajo." };
    m.setTile(arriba, Tile.Stair);
    m.setTile(arriba + P, Tile.Stair);
    car.caminos.set(arriba, CaminoTipo.Rampa);
    car.caminos.set(arriba + P, CaminoTipo.Rampa);
    car.vehs.push({ id: car.next++, k: "carro", i: arriba, rueda: 10, d: 0, quien: 0, tiro: -1, carga: 6, job: -1, dest: -1, fase: 2, acc: 0, trab: 0, rota: false, via: -1, vi: 0, esp: 0 });
    sim.step();
    const c = sim.cards.find((x) => x.source === CARTA_CUNA.source);
    return { look: look(arriba + P), dice: c ? "El carro bajó solo: mira la carta." : "No pasó." };
  }
  // La cantera: una franja de roca lejos del fuego, marcada para picar.
  const dx = m.xOf(dep), dy = m.yOf(dep);
  const x0 = Math.max(1, Math.min(m.w - 14, dx + (dx > m.w / 2 ? -26 : 14))), y = Math.max(1, Math.min(m.h - 3, dy + (dy > m.h / 2 ? -16 : 16)));
  for (let x = x0; x <= x0 + 12; x++) for (const yy of [y, y + 1]) m.setTile(m.idx(x, yy, 0), Tile.Rock);
  sim.apply({ type: "designate", x0, y0: y, x1: x0 + 12, y1: y + 1, z: 0, mark: Mark.Dig });
  const fuente = caso === "juguete" ? CARTA_JUGUETE.source : caso === "carro" ? "" : CARTA_ATASCO.source;
  for (let t = 0; t < 20 * TICKS_PER_DAY; t++) {
    sim.step();
    if (fuente && sim.cards.some((c) => c.source === fuente)) break;
    if (!fuente && car.traidas > 0) break;
  }
  const v = car.vehs[0];
  const c = fuente ? sim.cards.find((x) => x.source === fuente) : null;
  const donde = c?.lugar ?? v?.i ?? dep;
  return { look: look(donde), dice: c ? `Salió la carta: ${c.title}.` : car.traidas ? `El carro trajo ${car.traidas} cargas.` : "Todavía no pasó: sigue jugando." };
}
