/**
 * «Mapas grandes (fase 6c)» en Node, sin navegador: `npx vite-node src/bench/grande-node.ts [128|192|384 ...]`.
 * Corre la misma medición que bench.html (grande-run.ts) y escribe una tabla y el JSON de cada tamaño. Suma la
 * memoria de arreglos que Node ve de verdad (`process.memoryUsage().arrayBuffers`) al terminar de armar y medir.
 * Para medir cada tamaño en un proceso limpio, conviene uno por llamada.
 */
import { run } from "./grande-run";

declare const process: { argv: string[]; memoryUsage(): { arrayBuffers: number } };
import { BIG_CASES } from "./cases";

const want = process.argv.slice(2);
const cases = BIG_CASES.filter((c) => want.length === 0 || want.includes(String(c.w)));
const MB = 1024 * 1024;
for (const c of cases) {
  const ab0 = process.memoryUsage().arrayBuffers;
  const r = run({ type: "start", c, bytesPerCell: 1, capMB: 100_000 });
  const ab = (process.memoryUsage().arrayBuffers - ab0) / MB;
  const f = (x: number | undefined, d = 1) => (x === undefined ? "—" : x.toFixed(d));
  console.log(`\n== ${r.label} (${(r.cells / 1e6).toFixed(2)} M casillas) ${r.error ?? r.skipped ?? ""}`);
  console.log(`memoria MB: mapa ${f(r.mem.mapMB)} · caminos ${f(r.mem.pathMB)} (al final ${f(r.mem.pathEndMB)}) · sistemas ${f(r.mem.sistemasMB)} · agua ${f(r.mem.aguaMB)} · pedido al armar ${f(r.mem.setupAllocMB)} · ArrayBuffers vivos ${f(ab)}`);
  console.log(`armar ms: generar ${f(r.genMs, 0)} · N1 ${f(r.n1Ms, 0)} · sistemas ${f(r.registerMs, 0)}`);
  if (r.stats) console.log(`tick ms: media ${f(r.stats.mean, 3)} · p95 ${f(r.stats.p95, 2)} · p99 ${f(r.stats.p99, 2)} · máx ${f(r.stats.max, 2)} (${r.worstTick?.system ?? ""})`);
  console.log(`sistemas µs/tick: ${r.systems.slice(0, 8).map((s) => `${s.name} ${s.usPerTick.toFixed(0)} (máx ${s.worstMs.toFixed(1)} ms)`).join(" · ")}`);
  const sw = r.sweeps as Record<string, number>;
  console.log(`barridos ms: ${Object.entries(sw).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(" · ")}`);
  if (r.save) console.log(`guardar: ${f(r.save.firstMs, 0)} / ${f(r.save.ms, 0)} ms, ${(r.save.bytes / 1024).toFixed(0)} KB`);
  console.log(JSON.stringify({ ...r, systems: r.systems.slice(0, 12) }));
}
