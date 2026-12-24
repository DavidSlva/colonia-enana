/**
 * `?demo=caida` (worker): una caída de verdad para mirar la pantalla de la caída y, después, la ruina en otra partida del
 * mismo mundo. demoCaida() en la consola: Orla hace una jarra de maestra, la leña se prende y el fuego llega a las camas,
 * dos mueren de sus heridas al día siguiente y el resto, de hambre. Corre la partida de verdad (los días pasan).
 */
import type { Sim } from "../core/sim";
import { Activity } from "../core/agents";
import { systemsState } from "../core/systems";
import { kill } from "../core/systems/needs";
import { elaboracionOf } from "../core/elaboracion";
import { HechoTipo } from "../core/cronica/api";
import { TICKS_PER_DAY } from "../core/calendar";
import { Forma, Grado, MAT_ARCILLA } from "../content/formas";
import { ruinasOf, historiaOf } from "../core/historia";

/**
 * demoCaida("estudiar"): en la partida que siguió en el mismo mundo, lleva el estudio de la ruina caída hallada hasta el
 * final (lo que tardaría días), para ver qué sale de entre la ceniza.
 */
export function demoEstudiar(sim: Sim): string {
  const ru = ruinasOf(sim) as unknown as { ruinas: { s: number }[]; est: { v: number; e: number }[]; umbrales(k: number): void } | undefined;
  const h = historiaOf(sim)?.h;
  if (!ru || !h) return "No hay ruinas.";
  const k = ru.ruinas.findIndex((r, i) => h.sitios[r.s]?.caida && ru.est[i].v >= 0);
  if (k < 0) return "Todavía nadie halló la ruina de la colonia caída.";
  ru.est[k].e = Math.max(ru.est[k].e, 40);
  ru.umbrales(k);
  return "Terminaron de estudiar la ruina.";
}

export function demoCaida(sim: Sim, caso?: string): string {
  if (caso === "estudiar") return demoEstudiar(sim);
  const st = systemsState(sim);
  if (!st || sim.agents.alive <= 0) return "No hay a quién.";
  const el = elaboracionOf(sim);
  const orla = sim.agents.nameId[0];
  if (el) {
    const k = el.nueva(Forma.Vasija, MAT_ARCILLA, Grado.Maestro, null, orla, 0, -1);
    el.nombrar(k, "maestro", -1, { w: "Duvagul", g: "la jarra del alba" });
  }
  sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: "fuego:demo", x: "La leña acopiada se prendió y el viento llevó el fuego a las camas." });
  for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
  let n = 0;
  for (let a = 1; a < sim.agents.count && n < 2; a++) if (sim.agents.activity[a] !== Activity.Dead) (kill(sim, st, a, "sus heridas"), n++);
  for (let t = 0; t < 4 * TICKS_PER_DAY; t++) sim.step();
  for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] !== Activity.Dead && sim.agents.alive > 0) kill(sim, st, a, "hambre");
  return "Cayó la colonia.";
}
