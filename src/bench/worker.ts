/**
 * Worker de la prueba de rendimiento: corre la simulación real (N0) y agentes N1
 * sintéticos en un hilo aparte, igual que el juego, y mide ms por tick.
 */
import { Sim } from "../core/sim";
import { Mark } from "../core/map";
import { registerSystems } from "../core/systems";
import { N1World } from "./n1";
import { stats, type FromWorker, type SimResult, type N1Result } from "./types";

const ctx = self as unknown as { postMessage(m: FromWorker): void; onmessage: ((e: MessageEvent) => void) | null };
const post = (m: FromWorker) => ctx.postMessage(m);

const WARMUP = 50;
const MEASURE = 200;
// Límites de tiempo por caso, para que la prueba completa dure menos de ~1 minuto aunque algo sea lento.
const WARMUP_BUDGET_MS = 2500;
const MEASURE_BUDGET_MS = 6000;

interface Steppable {
  step(): void;
}

function measure(targets: Steppable[]): number[] {
  const step = () => {
    for (const t of targets) t.step();
  };
  let t0 = performance.now();
  for (let k = 0; k < WARMUP && performance.now() - t0 < WARMUP_BUDGET_MS; k++) step();
  const samples: number[] = [];
  t0 = performance.now();
  for (let k = 0; k < MEASURE; k++) {
    const a = performance.now();
    step();
    const b = performance.now();
    samples.push(b - a);
    if (b - t0 > MEASURE_BUDGET_MS) break;
  }
  return samples;
}

function countMarks(sim: Sim): number {
  const m = sim.map.marks;
  let c = 0;
  for (let i = 0; i < m.length; i++) if (m[i] !== 0) c++;
  return c;
}

function systemCount(sim: Sim): number {
  const s = (sim as unknown as { systems?: unknown[] }).systems;
  return Array.isArray(s) ? s.length : -1;
}

/** Simulación completa con una zona grande designada para excavar, para que haya trabajo y caminos. */
function makeSim(colonists: number): Sim {
  const W = 128, H = 128, D = 10;
  const sim = new Sim({ w: W, h: H, d: D, seed: 1, colonists });
  registerSystems(sim);
  const cx = W >> 1, cy = H >> 1;
  // Superficie: toda la roca del mapa marcada para excavar.
  sim.designate(0, 0, W - 1, H - 1, 0, Mark.Dig);
  // Escaleras hacia abajo en varios puntos y un gran bloque para excavar en los niveles 1 y 2.
  for (const [sx, sy] of [[cx + 6, cy], [cx - 6, cy], [cx, cy + 6], [cx, cy - 6]])
    for (let z = 0; z <= 2; z++) sim.designate(sx, sy, sx, sy, z, Mark.Stair);
  sim.designate(cx - 24, cy - 24, cx + 24, cy + 24, 1, Mark.Dig);
  sim.designate(cx - 16, cy - 16, cx + 16, cy + 16, 2, Mark.Dig);
  return sim;
}

function runSim(label: string, n0: number, n1: number, meta = false): SimResult {
  const t0 = performance.now();
  let sim: Sim | undefined;
  const base: SimResult = { kind: "sim", label, n0, n1, meta, systems: -1, alive: 0, marksStart: 0, marksEnd: 0, setupMs: 0 };
  try {
    sim = makeSim(n0);
    const world = n1 > 0 ? new N1World(n1) : undefined;
    base.systems = systemCount(sim);
    base.marksStart = countMarks(sim);
    base.setupMs = performance.now() - t0;
    const samples = measure(world ? [sim, world] : [sim]);
    base.stats = stats(samples);
    base.alive = sim.agents.alive;
    base.marksEnd = countMarks(sim);
  } catch (e) {
    base.error = e instanceof Error ? e.message : String(e);
    if (sim) {
      base.systems = systemCount(sim);
      base.alive = sim.agents.alive;
    }
  }
  return base;
}

function runN1(n: number): N1Result {
  const world = new N1World(n);
  return { kind: "n1", label: `${n.toLocaleString("es")} N1`, agents: n, stats: stats(measure([world])) };
}

ctx.onmessage = () => {
  const plan: [string, () => SimResult | N1Result][] = [
    ...[100, 250, 500, 1000].map((n): [string, () => SimResult] => [`Sim completa · ${n} N0`, () => runSim(`${n} N0`, n, 0)]),
    ["Meta · 500 N0 + 10 000 N1", () => runSim("500 N0 + 10 000 N1", 500, 10000, true)],
    ...[10000, 50000, 100000].map((n): [string, () => N1Result] => [`N1 · ${n.toLocaleString("es")} agentes`, () => runN1(n)]),
  ];
  try {
    plan.forEach(([label, fn], i) => {
      post({ type: "progress", done: i, total: plan.length, label });
      post({ type: "result", result: fn() });
    });
    post({ type: "progress", done: plan.length, total: plan.length, label: "listo" });
    post({ type: "done" });
  } catch (e) {
    post({ type: "error", message: e instanceof Error ? e.message : String(e) });
  }
};
