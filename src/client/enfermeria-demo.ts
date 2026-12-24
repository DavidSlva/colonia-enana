/**
 * Enfermería E5, solo con `?demo=enfermeria` (`demoEnfermeria(caso)` en la consola, en una partida empezada): hiere de
 * verdad a cuatro colonos con `injure` (dos graves, uno que levanta fiebre y uno leve), hace curandero al primero que
 * queda sano y corre la partida en el worker hasta que la colonia arma el rincón y la cama de curar y alguien está
 * atendiendo o llevando a un herido. "armado" se detiene apenas están el rincón y la cama. No es parte del juego:
 * cambia la partida.
 */
import type { Sim } from "../core/sim";
import { TICKS_PER_DAY } from "../core/calendar";
import { eventsOf } from "../core/events";
import { injure } from "../core/events/effects";
import { enfermeriaOf } from "../core/enfermeria";
import { People } from "../core/people";
import { SKILL_MEDICINA } from "../core/systems/worktypes";
import { vistaOf, OBJ_CURA } from "../core/systems/vista";

const WORKING = 2;

export function demoEnfermeria(sim: Sim, caso = "atendiendo"): string {
  const e = enfermeriaOf(sim);
  const ev = eventsOf(sim);
  const people = sim.people instanceof People ? sim.people : null;
  if (!e || !ev || !people) return "Sin enfermería.";
  // La red de seguridad del director vuelve leves las graves los primeros días.
  while (sim.tick < 7 * TICKS_PER_DAY) sim.step();
  const ag = sim.agents;
  const vivos: number[] = [];
  for (let a = 0; a < ag.count && vivos.length < 6; a++) if (ag.activity[a] !== 5 && ag.tier[a] === 1) vivos.push(a);
  if (vivos.length < 4) return "Hacen falta al menos cuatro colonos.";
  const cura = vivos[vivos.length - 1];
  people.addXp(ag.nameId[cura], SKILL_MEDICINA, 5000);
  const p = (k: number) => ag.nameId[vivos[k]];
  if (caso === "males") {
    // E4: tres males con su causa (la tos de una caravana con peste, la fiebre de charca, el mal de tripa); el primero
    // se agrava enseguida (para ver la cama y el plazo) y se corre hasta que alguien lo atiende o pasan dos horas.
    e.males.enfermar(p(0), "tos", "La trajo la caravana que volvió de los Durnak, donde hubo peste");
    e.males.enfermar(p(1), "charca", "Duerme a dos pasos de la Charca Quieta, agua quieta que no corre");
    e.males.enfermar(p(2), "tripa", "Comió de la carne cruda con manchas verdes");
    for (let t = 0; t < TICKS_PER_DAY / 12; t++) sim.step();
    return `${e.males.e.size} enfermos: la ficha de cada uno dice su mal y su causa.`;
  }
  injure(ev.ctx, p(0), true, "Se le cayó una piedra del techo encima.");
  if (vivos.length > 3) injure(ev.ctx, p(1), false, "Se cortó con una lasca.");
  // El rincón y la cama: la colonia los pide y los arma sola.
  for (let d = 0; d < 4 * TICKS_PER_DAY && !(vistaOf(sim)?.objeto(OBJ_CURA) && e.camas.length); d++) sim.step();
  if (caso === "armado") return `Rincón ${vistaOf(sim)?.objeto(OBJ_CURA) ? "armado" : "sin armar"}, ${e.camas.length} cama(s) de curar.`;
  // Dos graves frescos: uno con fiebre (la herida se complicó) y otro que hay que llevar a la cama.
  injure(ev.ctx, p(2), true, "Lo mordió una fiera en la pierna.");
  const i2 = ev.state.injuries.get(p(2));
  if (i2) i2.f = sim.tick; // con fiebre desde ahora (el desenlace llega en días)
  if (vivos.length > 4) injure(ev.ctx, p(3), true, "Se cayó por la escalera.");
  // Correr hasta que alguien atienda (arrodillado) o lleve a un herido al hombro.
  let atiende = false;
  for (let t = 0; t < 3 * TICKS_PER_DAY && !atiende; t++) {
    sim.step();
    const arrodillado = e.env.some((x) => x.k === 0 && ag.activity[x.a] === WORKING);
    const alHombro = [...e.lleva.keys()].some((q) => (e.rec.get(q)?.cama ?? -1) >= 0 && ag.activity[e.lleva.get(q)!] === 1);
    // "llevar": hasta que alguien lleve a un caído al hombro; si no, hasta que alguien atienda.
    atiende = caso === "llevar" ? alHombro : arrodillado;
  }
  const n = [...e.rec.keys()].length;
  return `${n} heridos, ${e.camas.length} cama(s) de curar; ${atiende ? "alguien atiende ahora" : "nadie atiende en este momento"}.`;
}
