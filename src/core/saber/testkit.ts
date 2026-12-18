/** Partidas de prueba del saber (pruebas rápidas y lentas). */
import type { Sim } from "../sim";
import { strategyCase, type ResumeCase } from "../testing/guardado";
import { saberOf } from "./index";

/** La estrategia simple de las pruebas largas que además asigna cada día un enano libre a una línea sin asignar. */
export function assigningCase(seed: number, ticks: number, saves: number[], every: number): ResumeCase {
  const base = strategyCase(seed, ticks, saves, every);
  return {
    ...base,
    daily: (sim: Sim, st: unknown) => {
      base.daily?.(sim, st);
      const l = saberOf(sim)?.views().lines.find((x) => !x.assigned);
      if (l?.candidates?.length) sim.apply({ type: "inquiry_assign", line: l.id, agent: l.candidates[0].id });
    },
  };
}
