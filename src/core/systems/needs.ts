/**
 * Necesidades: hambre y fatiga.
 *
 * N0 (Tier.Detailed), cada NEEDS_PERIOD ticks:
 *  - hambre +1 por pasada; desde HUNGER_EAT come de sim.stock.food (Eating durante EAT_TICKS, hambre a 0);
 *    sin comida, sigue subiendo más lento (+1 cada STARVE_SLOWDOWN pasadas) y a 255 muere.
 *  - fatiga +1 por pasada; desde FATIGUE_SLEEP duerme donde está (suelta su trabajo) y recupera
 *    SLEEP_RECOVERY por pasada hasta 0.
 *
 * N1 (Tier.Simple, cada SIMPLE_NEEDS_PERIOD ticks) — MARCADOR DE POSICIÓN hasta tener la simulación N1 real:
 *  solo hambre, procesada cada SIMPLE_NEEDS_PERIOD ticks con incrementos escalados para conservar la
 *  misma escala de tiempo; come al instante del almacén (sin actividad) y muere de hambre igual.
 *  No duermen ni trabajan todavía.
 */
import { Activity, Tier } from "../agents";
import type { Sim } from "../sim";
import type { SystemsState } from "./state";
import { releaseJob } from "./jobs";
import {
  HUNGER_EAT,
  STARVE_SLOWDOWN,
  EAT_TICKS,
  FATIGUE_SLEEP,
  SLEEP_RECOVERY,
  NEEDS_PERIOD,
  SIMPLE_NEEDS_SCALE,
} from "./tuning";

export function kill(sim: Sim, st: SystemsState, a: number, cause: string): void {
  const ag = sim.agents;
  releaseJob(sim, st, a);
  st.extra.clearPath(a);
  ag.activity[a] = Activity.Dead;
  ag.alive--; // el cuerpo conserva su ranura (tier) con actividad Dead
  sim.say(`${sim.names[ag.nameId[a]] ?? "Un colono"} murió de ${cause}.`);
}

export function needsDetailed(sim: Sim, st: SystemsState): void {
  const ag = sim.agents;
  const ex = st.extra;
  const pass = Math.floor(sim.tick / NEEDS_PERIOD);
  const slowTurn = pass % STARVE_SLOWDOWN === 0;
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] !== Tier.Detailed) continue;
    const act = ag.activity[a];
    if (act === Activity.Dead) continue;

    // Hambre
    let h = ag.hunger[a];
    if (h < HUNGER_EAT || slowTurn) h++;
    if (h >= 255) {
      ag.hunger[a] = 255;
      kill(sim, st, a, "hambre");
      continue;
    }
    ag.hunger[a] = h;

    // Fatiga
    if (act === Activity.Sleeping) {
      const f = ag.fatigue[a] - SLEEP_RECOVERY;
      ag.fatigue[a] = f > 0 ? f : 0;
      if (f <= 0) ag.activity[a] = Activity.Idle;
      continue;
    }
    if (ag.fatigue[a] < 255) ag.fatigue[a]++;

    if (act === Activity.Eating) continue;
    if (h >= HUNGER_EAT && sim.stock.food > 0) {
      sim.stock.food--;
      ag.hunger[a] = 0;
      ag.activity[a] = Activity.Eating; // conserva trabajo y camino; los retoma al terminar
      ex.busyUntil[a] = sim.tick + EAT_TICKS;
      continue;
    }
    if (ag.fatigue[a] >= FATIGUE_SLEEP) {
      releaseJob(sim, st, a);
      ex.clearPath(a);
      ag.activity[a] = Activity.Sleeping;
    }
  }
}

export function needsSimple(sim: Sim, st: SystemsState): void {
  const ag = sim.agents;
  // Equivalente a SIMPLE_NEEDS_SCALE pasadas N0: bajo el umbral +scale; sobre él, +scale/STARVE_SLOWDOWN.
  const starveInc = Math.max(1, Math.floor(SIMPLE_NEEDS_SCALE / STARVE_SLOWDOWN)) | 0;
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] !== Tier.Simple || ag.activity[a] === Activity.Dead) continue;
    let h = ag.hunger[a];
    h += h < HUNGER_EAT ? SIMPLE_NEEDS_SCALE : starveInc;
    if (h >= HUNGER_EAT && sim.stock.food > 0) {
      sim.stock.food--;
      h = 0;
    }
    if (h >= 255) {
      ag.hunger[a] = 255;
      kill(sim, st, a, "hambre");
      continue;
    }
    ag.hunger[a] = h;
  }
}
