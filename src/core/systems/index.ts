/**
 * Registro de sistemas de la simulación (10 Hz, escalonados con period/offset).
 *
 * Orden dentro de un tick (orden de registro):
 *  1. marcas      (cada tick)   barre 1/MARK_SCAN_SLICES del mapa y crea trabajos de marcas nuevas.
 *  2. trabajos    (cada 10)     cancela trabajos cuya marca se quitó o que ya no son válidos.
 *  3. necesidades (cada 10)     hambre, fatiga, comer, dormir, morir (N0).
 *  4. necesidadesN1 (cada 40)   marcador de posición para N1: solo hambre gruesa.
 *  5. asignación  (cada 5)      round-robin acotado sobre colonos ociosos.
 *  6. movimiento  (cada tick)   seguir el camino una casilla, trabajar en el sitio.
 *  7. huertos     (cada 10 / 150) recuento por fracciones y producción.
 *
 * Determinismo: colonos y trabajos siempre en orden de id; azar solo del flujo sim.stream("trabajos");
 * aritmética entera.
 */
import type { Sim } from "../sim";
import { PathFinder } from "../path";
import { SystemsState } from "./state";
import { scanMarks, validateJobs } from "./jobs";
import { needsDetailed, needsSimple } from "./needs";
import { Assigner } from "./assign";
import { moveAndWork } from "./work";
import { countAllFarms, countFarmsStep, produceFarms } from "./farms";
import {
  MARK_SCAN_SLICES,
  JOB_VALIDATE_PERIOD,
  NEEDS_PERIOD,
  SIMPLE_NEEDS_PERIOD,
  ASSIGN_PERIOD,
  FARM_PERIOD,
  FARM_COUNT_PERIOD,
  FARM_COUNT_SLICES,
} from "./tuning";

export { SystemsState } from "./state";
export * as tuning from "./tuning";

const states = new WeakMap<Sim, SystemsState>();

/** Estado interno de los sistemas de una Sim (para depurar, pruebas y la interfaz). */
export function systemsState(sim: Sim): SystemsState | undefined {
  return states.get(sim);
}

export function registerSystems(sim: Sim): PathFinder {
  const pf = new PathFinder(sim.map);
  const st = new SystemsState(sim.map, sim.agents, FARM_COUNT_SLICES);
  states.set(sim, st);
  countAllFarms(sim, st);
  const assigner = new Assigner(sim, st, pf);
  const ensure = () => st.extra.ensure(sim.agents);

  sim.addSystem({ name: "marcas", period: 1, offset: 0, run: (s) => scanMarks(s, st, MARK_SCAN_SLICES) });
  sim.addSystem({ name: "trabajos", period: JOB_VALIDATE_PERIOD, offset: 4, run: (s) => validateJobs(s, st) });
  sim.addSystem({
    name: "necesidades",
    period: NEEDS_PERIOD,
    offset: 1,
    run: (s) => {
      ensure();
      needsDetailed(s, st);
    },
  });
  sim.addSystem({ name: "necesidadesN1", period: SIMPLE_NEEDS_PERIOD, offset: 7, run: (s) => needsSimple(s, st) });
  sim.addSystem({
    name: "asignacion",
    period: ASSIGN_PERIOD,
    offset: 2,
    run: () => {
      ensure();
      assigner.run();
    },
  });
  sim.addSystem({
    name: "movimiento",
    period: 1,
    offset: 0,
    run: (s) => {
      ensure();
      moveAndWork(s, st, pf);
    },
  });
  sim.addSystem({ name: "huertos-recuento", period: FARM_COUNT_PERIOD, offset: 6, run: (s) => countFarmsStep(s, st) });
  sim.addSystem({ name: "huertos", period: FARM_PERIOD, offset: 0, run: (s) => produceFarms(s, st) });
  return pf;
}
