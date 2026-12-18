/** Página de prueba de rendimiento (bench.html). */
import type { FromWorker, N1Result, SimResult, TickStats, WorkerResult } from "./types";
import { runRender, type RenderResult } from "./render";

const BUDGET_MS = 6; // presupuesto por tick (decisión «Escala»)
const DOTS = [1000, 5000, 10000];
const WORKER_STEPS = 8;
const TOTAL_STEPS = WORKER_STEPS + DOTS.length;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const startBtn = $<HTMLButtonElement>("start");
const copyBtn = $<HTMLButtonElement>("copy");
const fill = $("fill");
const status = $("status");
const resultsEl = $("results");
const stage = $("stage");
const stageLabel = $("stagelabel");

let summary = "";

function setProgress(done: number, label: string): void {
  fill.style.width = `${Math.round((done / TOTAL_STEPS) * 100)}%`;
  status.textContent = `${Math.min(done + 1, TOTAL_STEPS)}/${TOTAL_STEPS} · ${label}…`;
}

const f = (v: number) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));

function tickVerdict(s: TickStats | undefined): string {
  if (!s || s.ticks === 0) return "❌";
  if (s.p95 <= BUDGET_MS) return "✅";
  if (s.mean <= BUDGET_MS) return "⚠️";
  return "❌";
}

/** Veredicto de una fila de la sim completa: con 0 sistemas no es representativo (se marca con *). */
function simVerdict(s: SimResult): string {
  return tickVerdict(s.stats) + (s.systems === 0 ? "*" : "");
}

function fpsVerdict(fps: number): string {
  if (fps >= 55) return "✅"; // 60 fps
  if (fps >= 28) return "⚠️"; // 30 fps
  return "❌";
}

function deviceInfo(): [string, string][] {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return [
    ["Navegador", nav.userAgent],
    ["Núcleos (hardwareConcurrency)", String(nav.hardwareConcurrency ?? "?")],
    ["Memoria (deviceMemory)", nav.deviceMemory !== undefined ? `${nav.deviceMemory} GB` : "no disponible"],
    ["devicePixelRatio", String(window.devicePixelRatio)],
    ["Pantalla", `${screen.width}×${screen.height} (ventana ${window.innerWidth}×${window.innerHeight})`],
  ];
}

function esc(s: string): string {
  return s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
}

function render(sims: SimResult[], n1s: N1Result[], draws: RenderResult[], running: boolean): void {
  const systems = sims.find((s) => s.systems >= 0)?.systems ?? -1;
  const meta = sims.find((s) => s.meta);
  let html = "";
  if (meta?.stats) {
    const v = simVerdict(meta);
    html += `<h2>Meta: 500 N0 + 10 000 N1 → ${v} ${f(meta.stats.mean)} ms/tick (p95 ${f(meta.stats.p95)})</h2>`;
  }
  if (systems === 0)
    html += `<p class="warn">⚠️ Sistemas incompletos: la simulación tiene 0 sistemas registrados, así que los tiempos de la sim completa salen artificialmente bajos (marcados con *).</p>`;

  html += `<h2>Simulación en Worker (ms por tick, presupuesto ${BUDGET_MS} ms)</h2>
<table><tr><th>Caso</th><th>media</th><th>p95</th><th>máx</th><th>ticks</th><th></th></tr>`;
  for (const s of sims) {
    if (s.error) {
      html += `<tr${s.meta ? ' class="meta"' : ""}><td>${esc(s.label)}</td><td colspan="4">error: ${esc(s.error)}</td><td>❌</td></tr>`;
      continue;
    }
    const st = s.stats!;
    html += `<tr${s.meta ? ' class="meta"' : ""}><td>${esc(s.label)}</td><td>${f(st.mean)}</td><td>${f(st.p95)}</td><td>${f(st.max)}</td><td>${st.ticks}</td><td>${simVerdict(s)}</td></tr>`;
  }
  for (const r of n1s) {
    const st = r.stats;
    html += `<tr><td>${esc(r.label)} (solo)</td><td>${f(st.mean)}</td><td>${f(st.p95)}</td><td>${f(st.max)}</td><td>${st.ticks}</td><td>${tickVerdict(st)}</td></tr>`;
  }
  html += `</table>`;
  if (sims.length) {
    const s0 = sims[0];
    html += `<p class="note">Sistemas registrados: ${systems >= 0 ? systems : "no se pudo leer"}. Casillas marcadas para excavar (caso ${esc(s0.label)}): ${s0.marksStart} → ${s0.marksEnd} al final. ✅ p95 ≤ ${BUDGET_MS} ms · ⚠️ media ≤ ${BUDGET_MS} ms · ❌ más. La meta oficial es 500 N0; 1000 N0 es para teléfonos potentes. N1 avanza 1/4 de los agentes por tick.</p>`;
  }

  if (draws.length) {
    html += `<h2>Dibujo en canvas (40×80 casillas + puntos)</h2>
<table><tr><th>Puntos</th><th>fps</th><th>p95 cuadro</th><th>dibujo media</th><th>dibujo p95</th><th></th></tr>`;
    for (const d of draws)
      html += `<tr><td>${d.dots.toLocaleString("es")}</td><td>${d.fps.toFixed(0)}</td><td>${f(d.frame.p95)}</td><td>${f(d.draw.mean)}</td><td>${f(d.draw.p95)}</td><td>${fpsVerdict(d.fps)}</td></tr>`;
    html += `</table><p class="note">ms. Canvas de ${draws[0].canvas} px. ✅ ≥ 55 fps (60) · ⚠️ ≥ 28 fps (30) · ❌ menos. «Dibujo» es el tiempo de CPU de cada cuadro.</p>`;
  }

  html += `<h2>Dispositivo</h2><table>`;
  for (const [k, v] of deviceInfo()) html += `<tr><td>${esc(k)}</td><td style="text-align:left;word-break:break-word">${esc(v)}</td></tr>`;
  html += `</table>`;
  if (!running && summary) html += `<h2>Texto para copiar</h2><textarea id="out" readonly>${esc(summary)}</textarea>`;
  resultsEl.innerHTML = html;
}

function makeSummary(sims: SimResult[], n1s: N1Result[], draws: RenderResult[], totalS: number): string {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const systems = sims.find((s) => s.systems >= 0)?.systems ?? -1;
  const L: string[] = [];
  L.push(`**Colonia Enana · bench** (${new Date().toISOString().slice(0, 16)}Z, ${totalS.toFixed(0)} s)`);
  L.push(`Disp: ${nav.userAgent}`);
  L.push(`núcleos ${nav.hardwareConcurrency ?? "?"} · RAM ${nav.deviceMemory ?? "?"} GB · dpr ${window.devicePixelRatio} · pantalla ${screen.width}×${screen.height}`);
  L.push(`Sistemas registrados: ${systems}${systems === 0 ? " (INCOMPLETOS: sim completa no representativa)" : ""}`);
  const meta = sims.find((s) => s.meta);
  if (meta) L.push(`**Meta 500 N0 + 10k N1:** ${meta.stats ? `${simVerdict(meta)} media ${f(meta.stats.mean)} / p95 ${f(meta.stats.p95)} / máx ${f(meta.stats.max)} ms` : `❌ error ${meta.error}`}`);
  L.push(`Sim (ms/tick media/p95/máx, ticks):`);
  for (const s of sims) {
    if (s.meta) continue;
    L.push(s.stats ? `- ${s.label}: ${f(s.stats.mean)}/${f(s.stats.p95)}/${f(s.stats.max)} (${s.stats.ticks}) ${simVerdict(s)}` : `- ${s.label}: error ${s.error} ❌`);
  }
  for (const r of n1s) L.push(`- ${r.label}: ${f(r.stats.mean)}/${f(r.stats.p95)}/${f(r.stats.max)} (${r.stats.ticks}) ${tickVerdict(r.stats)}`);
  if (sims[0]) L.push(`Excavación ${sims[0].label}: marcas ${sims[0].marksStart}→${sims[0].marksEnd}`);
  if (draws.length) {
    L.push(`Dibujo ${draws[0].canvas}px (fps, p95 cuadro ms, dibujo media ms):`);
    for (const d of draws) L.push(`- ${d.dots} puntos: ${d.fps.toFixed(0)} fps, ${f(d.frame.p95)}, ${f(d.draw.mean)} ${fpsVerdict(d.fps)}`);
  }
  return L.join("\n");
}

function runWorker(onResult: (r: WorkerResult) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data;
      if (m.type === "progress") setProgress(m.done, m.label);
      else if (m.type === "result") onResult(m.result);
      else if (m.type === "done") {
        w.terminate();
        resolve();
      } else if (m.type === "error") {
        w.terminate();
        reject(new Error(m.message));
      }
    };
    w.onerror = (e) => {
      w.terminate();
      reject(new Error(e.message || "error en el worker"));
    };
    w.postMessage({ type: "start" });
  });
}

async function start(): Promise<void> {
  startBtn.disabled = true;
  copyBtn.disabled = true;
  summary = "";
  const t0 = performance.now();
  const sims: SimResult[] = [];
  const n1s: N1Result[] = [];
  const draws: RenderResult[] = [];
  render(sims, n1s, draws, true);
  try {
    await runWorker((r) => {
      if (r.kind === "sim") sims.push(r);
      else n1s.push(r);
      render(sims, n1s, draws, true);
    });
    stageLabel.style.display = "block";
    const res = await runRender(stage, DOTS, (i, label) => {
      setProgress(WORKER_STEPS + i, label);
      stageLabel.textContent = `Midiendo dibujo: ${label}`;
    });
    draws.push(...res);
    fill.style.width = "100%";
    const secs = (performance.now() - t0) / 1000;
    status.textContent = `Terminado en ${secs.toFixed(0)} s.`;
    summary = makeSummary(sims, n1s, draws, secs);
    copyBtn.disabled = false;
  } catch (e) {
    status.textContent = `Error: ${e instanceof Error ? e.message : String(e)}`;
  } finally {
    stageLabel.style.display = "none";
    startBtn.disabled = false;
    startBtn.textContent = "Repetir prueba";
    render(sims, n1s, draws, false);
  }
}

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(summary);
  } catch {
    const ta = document.getElementById("out") as HTMLTextAreaElement | null;
    if (ta) {
      ta.focus();
      ta.select();
      document.execCommand("copy");
    }
  }
  copyBtn.textContent = "¡Copiado!";
  setTimeout(() => (copyBtn.textContent = "Copiar resultados"), 2000);
}

startBtn.addEventListener("click", () => void start());
copyBtn.addEventListener("click", () => void copy());
render([], [], [], true);
