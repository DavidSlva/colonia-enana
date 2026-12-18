/**
 * Worker de la prueba de rendimiento: arma la colonia REAL (todos los sistemas, personas, eventos,
 * tradición, edad de piedra y N1 reales de la cuadrilla) en un hilo aparte, igual que el juego, la
 * calienta un día y mide días completos a máxima velocidad, con el tiempo de cada sistema.
 */
import { Sim } from "../core/sim";
import { Mark } from "../core/map";
import { Tier } from "../core/agents";
import { TICKS_PER_DAY } from "../core/calendar";
import { registerSystems, crewOf } from "../core/systems";
import { stats, type ColonyResult, type FromWorker, type SystemCost } from "./types";

const ctx = self as unknown as { postMessage(m: FromWorker): void; onmessage: ((e: MessageEvent) => void) | null };
const post = (m: FromWorker) => ctx.postMessage(m);

const WARM_DAYS = 1;
/** Tope de tiempo real por caso: si el teléfono es muy lento, se mide lo que alcance. */
const CASE_BUDGET_MS = 90_000;

interface Case {
  label: string;
  n0: number;
  n1: number;
  days: number;
  meta?: boolean;
}

const CASES: Case[] = [
  { label: "500 N0 + 10 000 N1", n0: 500, n1: 10_000, days: 2, meta: true },
  { label: "500 N0 sin N1", n0: 500, n1: 0, days: 1 },
  { label: "500 N0 + 50 000 N1", n0: 500, n1: 50_000, days: 1 },
];

/** Sistema tal como lo guarda Sim (campo privado; aquí solo se envuelve su función para medirla). */
interface SimSystem {
  name: string;
  run(sim: Sim): void;
}

/** Colonia con trabajo de sobra: excavación grande, escaleras, hogueras y caza, y comida para no morir de hambre. */
function makeColony(c: Case): Sim {
  const W = 128, H = 128, D = 10;
  const sim = new Sim({ w: W, h: H, d: D, seed: 1, colonists: c.n0 });
  const free = sim.freeSpotsNear(W >> 1, H >> 1, 0, 4000);
  for (let k = 0; k < c.n1; k++) sim.spawn(free[(k * 7) % free.length], Tier.Simple);
  registerSystems(sim);
  sim.stock.food = 10 * (c.n0 + c.n1) + 10_000;
  sim.stock.stone = 1000;
  const cx = W >> 1, cy = H >> 1;
  sim.designate(0, 0, W - 1, H - 1, 0, Mark.Dig);
  for (const [sx, sy] of [[cx + 6, cy], [cx - 6, cy], [cx, cy + 6], [cx, cy - 6]])
    for (let z = 0; z <= 2; z++) sim.designate(sx, sy, sx, sy, z, Mark.Stair);
  sim.designate(cx - 24, cy - 24, cx + 24, cy + 24, 1, Mark.Dig);
  for (let h = 0; h < 8; h++) sim.apply({ type: "hearth", x: cx - 20 + h * 5, y: cy + 20, z: 0 });
  sim.apply({ type: "hunt_species", species: 0, level: 2 });
  return sim;
}

function runCase(c: Case, onTicks: (ticks: number) => void): ColonyResult {
  const t0 = performance.now();
  const res: ColonyResult = {
    label: c.label, n0: c.n0, n1: c.n1, meta: !!c.meta, setupMs: 0, days: 0,
    over8: 0, systems: [], alive: 0, crewJobs: 0, wallS: 0,
  };
  try {
    const sim = makeColony(c);
    res.setupMs = performance.now() - t0;
    const warm = WARM_DAYS * TICKS_PER_DAY;
    for (let i = 0; i < warm; i++) {
      sim.step();
      if (i % 200 === 199) onTicks(200);
      if (performance.now() - t0 > CASE_BUDGET_MS / 3) break;
    }

    // Envolver cada sistema para medirlo, y anotar cuál se llevó más en cada tick.
    const list = (sim as unknown as { systems: SimSystem[] }).systems;
    const total = new Float64Array(list.length);
    const worst = new Float64Array(list.length);
    let tickTop = -1, tickTopMs = 0;
    list.forEach((s, i) => {
      const run = s.run;
      s.run = (x: Sim) => {
        const a = performance.now();
        run(x);
        const d = performance.now() - a;
        total[i] += d;
        if (d > worst[i]) worst[i] = d;
        if (d > tickTopMs) { tickTopMs = d; tickTop = i; }
      };
    });

    const ticks = c.days * TICKS_PER_DAY;
    const samples = new Float64Array(ticks);
    let n = 0, worstTickMs = 0;
    const m0 = performance.now();
    for (; n < ticks; n++) {
      tickTop = -1; tickTopMs = 0;
      const a = performance.now();
      sim.step();
      const d = performance.now() - a;
      samples[n] = d;
      if (d > 8) res.over8++;
      if (d > worstTickMs && tickTop >= 0) { worstTickMs = d; res.worstTick = { system: list[tickTop].name, ms: tickTopMs }; }
      if (n % 200 === 199) onTicks(200);
      if (performance.now() - m0 > CASE_BUDGET_MS) { n++; break; }
    }
    res.stats = stats(samples, n);
    res.days = n / TICKS_PER_DAY;
    const costs: SystemCost[] = list.map((s, i) => ({ name: s.name, usPerTick: (total[i] / Math.max(1, n)) * 1000, worstMs: worst[i] }));
    res.systems = costs.sort((a, b) => b.usPerTick - a.usPerTick);
    res.alive = sim.agents.alive;
    res.crewJobs = crewOf(sim)?.stats.jobsDone ?? 0;
  } catch (e) {
    res.error = e instanceof Error ? e.message : String(e);
  }
  res.wallS = (performance.now() - t0) / 1000;
  return res;
}

ctx.onmessage = () => {
  const totalTicks = CASES.reduce((s, c) => s + (WARM_DAYS + c.days) * TICKS_PER_DAY, 0);
  let done = 0;
  try {
    for (const c of CASES) {
      post({ type: "progress", done, total: totalTicks, label: c.label });
      const r = runCase(c, (k) => {
        done += k;
        post({ type: "progress", done, total: totalTicks, label: c.label });
      });
      post({ type: "result", result: r });
    }
    post({ type: "progress", done: totalTicks, total: totalTicks, label: "listo" });
    post({ type: "done" });
  } catch (e) {
    post({ type: "error", message: e instanceof Error ? e.message : String(e) });
  }
};
