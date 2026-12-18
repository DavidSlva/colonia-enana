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
 * Órdenes del jugador (control.ts): "priority", "order", "draft" y "move", registradas con sim.onCommand.
 * Las prioridades de cada colono nuevo se inicializan al principio de "movimiento" (cada tick).
 *
 * Determinismo: colonos y trabajos siempre en orden de id; azar solo del flujo sim.stream("trabajos");
 * aritmética entera.
 */
import type { Sim } from "../sim";
import { PathFinder } from "../path";
import { installPeople } from "../people";
import { SystemsState } from "./state";
import { scanMarks, validateJobs } from "./jobs";
import { needsDetailed, needsSimple } from "./needs";
import { Assigner } from "./assign";
import { moveAndWork } from "./work";
import { countAllFarms, countFarmsStep, produceFarms } from "./farms";
import { installCommands, syncAgents, readPriorities, taskLabel, serialize, restore } from "./control";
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
export { SYSTEMS_SAVE_VERSION } from "./control";
export { NUM_SKILLS, SKILL_MINERIA, SKILL_AGRICULTURA, skillOfMark } from "./worktypes";
export * as tuning from "./tuning";

const states = new WeakMap<Sim, SystemsState>();

/** Estado interno de los sistemas de una Sim (para depurar, pruebas y la interfaz). */
export function systemsState(sim: Sim): SystemsState | undefined {
  return states.get(sim);
}

/** Prioridades de trabajo del colono, una por oficio de SKILLS (0 = no lo hace, 1 = máxima … 4 = mínima). */
export function prioritiesOf(sim: Sim, agent: number): number[] {
  const st = states.get(sim);
  if (!st) return [];
  return readPriorities(sim, st, agent);
}

/** ¿Está reclutado? */
export function isDrafted(sim: Sim, agent: number): boolean {
  const st = states.get(sim);
  return !!st && agent >= 0 && agent < st.extra.capacity && st.extra.drafted[agent] === 1;
}

/** Qué está haciendo el colono, en una frase corta ("Excavando roca", "Durmiendo", "Reclutado"…). */
export function currentTaskLabel(sim: Sim, agent: number): string {
  const st = states.get(sim);
  return st ? taskLabel(sim, st, agent) : "";
}

/**
 * Estado propio de los sistemas que no se reconstruye solo: prioridades y reclutados.
 * Formato documentado en control.ts (magia "SIST", SYSTEMS_SAVE_VERSION). Llamar después de registerSystems.
 */
export function serializeSystems(sim: Sim): ArrayBuffer {
  const st = states.get(sim);
  if (!st) throw new Error("registerSystems no se llamó para esta simulación.");
  return serialize(sim, st);
}

/** Restaura lo guardado por serializeSystems (después de registerSystems y de cargar los colonos). */
export function restoreSystems(sim: Sim, buf: ArrayBuffer): void {
  const st = states.get(sim);
  if (!st) throw new Error("registerSystems no se llamó para esta simulación.");
  restore(sim, st, buf);
}

export interface RegisterOptions {
  /** false: no instala el módulo de personas (pruebas con un módulo simulado o sin personas). */
  installPeople?: boolean;
}

export function registerSystems(sim: Sim, opts: RegisterOptions = {}): PathFinder {
  // Personas primero: las prioridades iniciales leen sim.people.skillLevel en el tick 1.
  if (!sim.people && opts.installPeople !== false) {
    const peopleBlob = sim.restoreBlobs?.["personas"];
    const people = installPeople(sim, peopleBlob ? { data: peopleBlob } : undefined);
    if (peopleBlob) delete sim.restoreBlobs!["personas"];
    sim.saveHooks.set("personas", () => people.serialize());
  }
  const pf = new PathFinder(sim.map);
  const st = new SystemsState(sim.map, sim.agents, FARM_COUNT_SLICES);
  states.set(sim, st);
  countAllFarms(sim, st);
  const assigner = new Assigner(sim, st, pf);
  const ensure = () => st.extra.ensure(sim.agents);
  installCommands(sim, st, pf);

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
      syncAgents(s, st);
      moveAndWork(s, st, pf);
    },
  });
  sim.addSystem({ name: "huertos-recuento", period: FARM_COUNT_PERIOD, offset: 6, run: (s) => countFarmsStep(s, st) });
  sim.addSystem({ name: "huertos", period: FARM_PERIOD, offset: 0, run: (s) => produceFarms(s, st) });
  // Guardado: el bloque "sistemas" (prioridades, reclutados) entra en la partida.
  sim.saveHooks.set("sistemas", () => serialize(sim, st));
  const blob = sim.restoreBlobs?.["sistemas"];
  if (blob) {
    restore(sim, st, blob);
    delete sim.restoreBlobs!["sistemas"];
  }
  return pf;
}
