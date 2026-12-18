/** Partidas de prueba del saber (pruebas rápidas y lentas). */
import type { Sim } from "../sim";
import { strategyCase, type ResumeCase } from "../testing/guardado";
import { saberOf } from "./index";
import { playEras } from "../testing/eras";
import { DESCUBRIMIENTOS } from "../../content/saber";

/** La estrategia simple de las pruebas largas que además asigna cada día un enano libre a una línea sin asignar. */
export function assigningCase(seed: number, ticks: number, saves: number[], every: number): ResumeCase {
  const base = strategyCase(seed, ticks, saves, every);
  return {
    ...base,
    daily: (sim: Sim, st: unknown) => {
      base.daily?.(sim, st);
      const s = saberOf(sim);
      const l = s?.views().lines.find((x) => !x.assigned);
      const c = l && s!.candidates(l.id).find((k) => !k.busy);
      if (l && c) sim.apply({ type: "inquiry_assign", line: l.id, agent: c.id });
    },
  };
}

export interface UnassignedFind {
  /** Día del descubrimiento, días desde que se vio la línea, chispa de la línea y quién figura en la carta. */
  day: number;
  took: number;
  spark: number;
  by: number | undefined;
  /** Órdenes de indagar o de enseñar en toda la partida (deben ser 0). */
  orders: number;
}

/**
 * Sin ninguna orden de indagar ni de enseñar (la estrategia scriptada sin `inquire`: huertos, sala, caza…), el primer
 * descubrimiento de una línea, o null si no hubo ninguno en `maxDays`.
 */
export function firstUnassigned(seed: number, maxDays: number): UnassignedFind | null {
  const opened = new Map<number, { day: number; spark: number }>();
  let found: Omit<UnassignedFind, "orders"> | null = null;
  const r = playEras(seed, maxDays / 60, {
    daily: (sim, day) => {
      const s = saberOf(sim)!;
      for (let k = 0; k < s.lineD.length; k++) {
        const d = s.lineD[k];
        if (d >= 0 && !s.lineWait[k] && !opened.has(d)) opened.set(d, { day, spark: s.lineSpark[k] });
      }
      for (const c of sim.cards) {
        if (!c.title.startsWith("Descubrimiento: ")) continue;
        const o = opened.get(DESCUBRIMIENTOS.findIndex((x) => c.title === `Descubrimiento: ${x.name}`));
        if (o) found = { day, took: day - o.day, spark: o.spark, by: c.personId };
      }
      return found !== null;
    },
  });
  const orders = r.sim.commandLog.filter((c) => c.cmd.type === "inquiry_assign" || c.cmd.type === "inquiry_teach").length;
  const f = found as Omit<UnassignedFind, "orders"> | null;
  return f ? { ...f, orders } : null;
}
