/**
 * CAVA-02 y CAVA-03 (ficha 16b): `?demo=cava` → `demoCava(caso)` en la consola, para revisar la pantalla sin jugar a
 * mano. Corre la partida de verdad en el worker y devuelve dónde mirar. Casos: "mover" (el fantasma del primer
 * dormitorio, antes de picar), "comedor" (el comedor abierto con gente comiendo), "cementerio" (dos muertes: la segunda
 * va a una tumba cavada), "salas" (salas equipadas: el comedor con su mesa, su lámpara y sus bancos), "dormitorio" (el dormitorio con su lámpara y su arcón). No es parte del juego.
 */
import type { Sim } from "../core/sim";
import { TICKS_PER_DAY } from "../core/calendar";
import { cavaOf } from "../core/systems/cava";
import { systemsState } from "../core/systems";
import { kill } from "../core/systems/needs";
import { vistaOf, OBJ_TUMBA } from "../core/systems/vista";
import { Activity } from "../core/agents";
import { SalaTipo } from "../content/cava";
import { salasOf } from "../core/systems/salas";

const hasta = (sim: Sim, tick: number, alto?: () => boolean) => {
  while (sim.tick < tick && !(alto && alto())) sim.step();
};

export function demoCava(sim: Sim, caso: string): [number, number, number] | null {
  const cv = cavaOf(sim);
  if (!cv) return null;
  const m = sim.map;
  const mira = (i: number): [number, number, number] => [m.xOf(i), m.yOf(i), m.zOf(i)];
  if (caso === "mover") {
    hasta(sim, sim.tick + 30 * TICKS_PER_DAY, () => cv.salas.some((s) => s.t !== SalaTipo.Escalera && cv.movible(s)));
    const s = cv.salas.find((x) => x.t !== SalaTipo.Escalera && cv.movible(x));
    return s ? mira(s.celdas[2] ?? s.celdas[0]) : null;
  }
  if (caso === "comedor") {
    hasta(sim, sim.tick + 30 * TICKS_PER_DAY, () => cv.hechas(SalaTipo.Comedor).length > 0 && cv.enComedor >= 2);
    const s = cv.hechas(SalaTipo.Comedor)[0];
    return s ? mira(s.celdas[2]) : null;
  }
  // Salas equipadas, parte 1: el comedor con su mesa, su lámpara y sus bancos (toca la sala para ver su tarjeta).
  if (caso === "salas") {
    const sa = salasOf(sim);
    hasta(sim, sim.tick + 40 * TICKS_PER_DAY, () => {
      const s = cv.hechas(SalaTipo.Comedor)[0];
      return !!s && !!sa && sa.piezasDe(s.id).length >= 4;
    });
    const s = cv.hechas(SalaTipo.Comedor)[0];
    return s ? mira(s.celdas[2]) : null;
  }
  // Salas equipadas, parte 2: el dormitorio con su lámpara y su arcón (toca una casilla libre de la sala).
  if (caso === "dormitorio") {
    const sa = salasOf(sim);
    const listo = () => cv.hechas(SalaTipo.Dormir).find((s) => !!sa && sa.piezasDe(s.id).length >= 2);
    hasta(sim, sim.tick + 40 * TICKS_PER_DAY, () => !!listo());
    const s = listo();
    if (!s) return null;
    const p = sa!.piezasDe(s.id)[0];
    return mira(p.pos);
  }
  if (caso === "cementerio") {
    const st = systemsState(sim);
    if (!st) return null;
    const matar = () => {
      for (let a = sim.agents.count - 1; a >= 0; a--)
        if (sim.agents.activity[a] !== Activity.Dead) return kill(sim, st, a, "vejez");
    };
    hasta(sim, sim.tick + 30 * TICKS_PER_DAY, () => cv.hechas(SalaTipo.Dormir).length > 0);
    matar();
    hasta(sim, sim.tick + 40 * TICKS_PER_DAY, () => cv.hechas(SalaTipo.Cementerio).length > 0);
    matar();
    const vi = vistaOf(sim);
    hasta(sim, sim.tick + 4 * TICKS_PER_DAY, () => !!vi?.objs.some((o) => o.t === OBJ_TUMBA && o.n === 1));
    const t = vi?.objs.find((o) => o.t === OBJ_TUMBA && o.n === 1);
    return t ? mira(t.pos) : null;
  }
  return null;
}
