/**
 * Movimiento (una casilla por tick siguiendo el camino) y trabajo en el sitio.
 * Si la siguiente casilla del camino se volvió sólida, se descarta el camino y se replanifica.
 * El progreso avanza `extra.speed[a]` (velocidad de trabajo en %, de people.workSpeed) por tick;
 * el trabajo termina en workTime × WORK_UNIT.
 * Recorre los colonos en orden de id (determinismo).
 */
import { Activity } from "../agents";
import type { Sim } from "../sim";
import type { PathFinder } from "../path";
import type { SystemsState } from "./state";
import { canWorkFrom, cancelJob, completeJob, releaseJob } from "./jobs";
import { WORK_UNIT } from "./tuning";
import { isMarkJob } from "./worktypes";

function replan(sim: Sim, st: SystemsState, pf: PathFinder, a: number): void {
  const ag = sim.agents;
  const ex = st.extra;
  const goal = ex.pathGoal[a];
  ex.clearPath(a);
  ag.activity[a] = Activity.Idle;
  const id = ag.job[a];
  const drafted = ex.drafted[a] === 1;
  if (id < 0 && !drafted) return; // deambulando: simplemente se detiene
  const p = goal >= 0 && sim.map.walkable(goal) ? pf.path(ag.pos[a], goal) : null;
  if (p) {
    ex.setPath(a, p, goal);
    ag.activity[a] = Activity.Walking;
  } else if (id >= 0) {
    releaseJob(sim, st, a);
    st.jobs.backoff(id, sim.tick);
  }
}

export function moveAndWork(sim: Sim, st: SystemsState, pf: PathFinder): void {
  const ag = sim.agents;
  const ex = st.extra;
  const jobs = st.jobs;
  const m = sim.map;
  const tick = sim.tick;
  const paso = PASO_CARROS.get(sim);
  ag.tierLists();
  const n0 = ag.n0;
  for (let q = 0, n = ag.n0Count; q < n; q++) {
    const a = n0[q]; // solo N0, en orden de id (los N1 los mueve systems/n1.ts)
    const act = ag.activity[a];
    if (act === Activity.Dead || act === Activity.Sleeping) continue;
    if (act === Activity.Eating) {
      if (tick < ex.busyUntil[a]) continue;
      ag.activity[a] = Activity.Idle;
    }

    // Movimiento
    const k = ex.pathIdx[a];
    if (k < ex.pathLen[a]) {
      const next = ex.paths[a][k];
      if (!m.walkable(next)) {
        replan(sim, st, pf, a);
        continue;
      }
      if (st.pasoHook !== null && !st.pasoHook(a, ag.pos[a], next)) continue; // el fuego (caos): espera al borde
      // 10b (src/core/carros): quien lleva un carro va a su paso (0 = espera este tick); en camino allanado, un paso más.
      const r = paso ? paso(a, next) : 1;
      if (r === 0) {
        ag.activity[a] = Activity.Walking;
        continue;
      }
      ag.pos[a] = next;
      ex.pathIdx[a] = k + 1;
      ag.activity[a] = Activity.Walking;
      if (r === 2 && k + 1 < ex.pathLen[a] && m.walkable(ex.paths[a][k + 1]) && (st.pasoHook === null || st.pasoHook(a, next, ex.paths[a][k + 1])) && paso!(a, ex.paths[a][k + 1]) === 2) {
        ag.pos[a] = ex.paths[a][k + 1];
        ex.pathIdx[a] = k + 2;
      }
      continue;
    }

    // Trabajo
    const id = ag.job[a];
    if (id < 0) {
      ag.activity[a] = Activity.Idle;
      continue;
    }
    const target = jobs.target[id];
    if (target < 0 || jobs.claim[id] !== a) {
      // trabajo borrado o reasignado
      ag.job[a] = -1;
      ag.progress[a] = 0;
      ag.activity[a] = Activity.Idle;
      continue;
    }
    if (isMarkJob(jobs.kind[id]) && m.marks[target] !== jobs.kind[id]) {
      cancelJob(sim, st, id); // marca quitada: se cancela al instante
      continue;
    }
    if (!canWorkFrom(m, ag.pos[a], target, jobs.kind[id])) {
      releaseJob(sim, st, a);
      ag.activity[a] = Activity.Idle;
      continue;
    }
    ag.activity[a] = Activity.Working;
    // Progreso en centésimas de tick de trabajo: velocidad 100% = WORK_UNIT por tick.
    const need = jobs.workTime(id) * WORK_UNIT;
    const pr = Math.min(need, ag.progress[a] + ex.speed[a]);
    ag.progress[a] = pr;
    if (pr >= need) {
      completeJob(sim, st, id, a);
      ag.activity[a] = Activity.Idle;
    }
  }
}

/**
 * Fase 10, tramo 10b (src/core/carros): el paso de cada N0 cuando la partida tiene carros o caminos (sin ellos no hay
 * entrada y nada cambia). Devuelve 0 si espera este tick, 1 si da su paso y 2 si da su paso y puede dar otro (camino
 * allanado). No se guarda: lo pone el módulo de carros al encenderse.
 */
export const PASO_CARROS = new WeakMap<Sim, (a: number, next: number) => number>();
