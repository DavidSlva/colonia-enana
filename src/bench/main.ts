/** Página de prueba de rendimiento (bench.html): la colonia real en un Worker y luego el dibujo en canvas. */
import type { ColonyResult, FromWorker, TickStats } from "./types";
import { runRender, type RenderResult } from "./render";
import { runBigMaps, bigHtml, bigSummary, takeCrashNote, memoryCapMB, type BigRun } from "./grande";

/** Presupuesto por tick (decisión «Escala»): 6 ms deja aire a 10 ticks/s y a velocidad ×3. */
const BUDGET_MS = 6;
/** Un tick más largo que un cuadro (16 ms) se nota como un tirón. */
const SPIKE_MS = 16;
const DOTS = [1000, 5000, 10000];
const SIM_SHARE = 0.85; // parte de la barra que corresponde a la simulación

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const startBtn = $<HTMLButtonElement>("start");
const bigBtn = $<HTMLButtonElement>("big");
const copyBtn = $<HTMLButtonElement>("copy");
const fill = $("fill");
const status = $("status");
const resultsEl = $("results");
const stage = $("stage");
const stageLabel = $("stagelabel");

let summary = "";
/** Lo último medido de cada sección (la corrida normal y la de mapas grandes se copian juntas). */
let lastCases: ColonyResult[] = [];
let lastDraws: RenderResult[] = [];
let lastSecs = 0;
let big: BigRun | null = null;
const crashNote = takeCrashNote();
if (crashNote) big = { maps: [], draws: [], crashedBefore: crashNote, capMB: memoryCapMB(), totalS: 0 };

function setProgress(frac: number, label: string): void {
  fill.style.width = `${Math.round(Math.min(1, frac) * 100)}%`;
  status.textContent = `${label}…`;
}

const f = (v: number) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));

/** ✅ el 99 % de los ticks cabe en el presupuesto y ninguno pasa de un cuadro · ⚠️ la media cabe · ❌ no. */
function verdict(s: TickStats | undefined): string {
  if (!s || s.ticks === 0) return "❌";
  if (s.p99 <= BUDGET_MS && s.max <= SPIKE_MS) return "✅";
  if (s.mean <= BUDGET_MS) return "⚠️";
  return "❌";
}

function fpsVerdict(fps: number): string {
  if (fps >= 55) return "✅";
  if (fps >= 28) return "⚠️";
  return "❌";
}

function deviceInfo(): [string, string][] {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return [
    ["Navegador", nav.userAgent],
    ["Núcleos", String(nav.hardwareConcurrency ?? "?")],
    ["Memoria", nav.deviceMemory !== undefined ? `${nav.deviceMemory} GB` : "no disponible"],
    ["Pantalla", `${screen.width}×${screen.height} · dpr ${window.devicePixelRatio}`],
  ];
}

function esc(s: string): string {
  return s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
}

function caseHtml(r: ColonyResult): string {
  let h = `<section class="case${r.meta ? " meta" : ""}"><h2>${r.meta ? "Meta · " : ""}${esc(r.label)} ${r.error ? "❌" : verdict(r.stats)}</h2>`;
  if (r.error || !r.stats) return h + `<p class="warn">Error: ${esc(r.error ?? "sin datos")}</p></section>`;
  const s = r.stats;
  h += `<div class="nums">
<div><b>${f(s.mean)}</b><span>media</span></div><div><b>${f(s.p95)}</b><span>p95</span></div>
<div><b>${f(s.p99)}</b><span>p99</span></div><div><b>${f(s.max)}</b><span>máx</span></div></div>`;
  h += `<p class="note">ms por tick · ${r.days.toFixed(r.days % 1 ? 1 : 0)} ${r.days === 1 ? "día" : "días"} de juego (${s.ticks} ticks) · ${r.over8} ticks de más de 8 ms · armar la colonia ${f(r.setupMs)} ms</p>`;
  if (r.worstTick) h += `<p>Peor tick: <b>${esc(r.worstTick.system)}</b> se llevó ${f(r.worstTick.ms)} ms.</p>`;
  const top = r.systems.slice(0, r.meta ? 6 : 3);
  h += `<table><tr><th>Sistema</th><th>µs/tick</th><th>peor ms</th></tr>`;
  for (const c of top) h += `<tr><td>${esc(c.name)}</td><td>${c.usPerTick.toFixed(0)}</td><td>${f(c.worstMs)}</td></tr>`;
  h += `</table></section>`;
  return h;
}

function render(cases: ColonyResult[], draws: RenderResult[], running: boolean): void {
  let html = cases.map(caseHtml).join("");
  if (draws.length) {
    html += `<section class="case"><h2>Dibujo (40×80 casillas + puntos)</h2>
<table><tr><th>Puntos</th><th>fps</th><th>dibujo ms</th><th></th></tr>`;
    for (const d of draws)
      html += `<tr><td>${d.dots.toLocaleString("es")}</td><td>${d.fps.toFixed(0)}</td><td>${f(d.draw.mean)}</td><td>${fpsVerdict(d.fps)}</td></tr>`;
    html += `</table></section>`;
  }
  html += bigHtml(big, running && !!big && !big.totalS);
  if (!running) {
    html += `<h2>Dispositivo</h2><table class="dev">`;
    for (const [k, v] of deviceInfo()) html += `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`;
    html += `</table>`;
  }
  if (!running && summary) html += `<h2>Texto para copiar</h2><textarea id="out" readonly>${esc(summary)}</textarea>`;
  resultsEl.innerHTML = html;
}

function makeSummary(cases: ColonyResult[], draws: RenderResult[], totalS: number): string {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const L: string[] = [];
  L.push(`**Colonia Enana · bench (colonia real)** ${new Date().toISOString().slice(0, 16)}Z, ${cases.length ? `${totalS.toFixed(0)} s` : "solo mapas grandes"}`);
  L.push(`Disp: ${nav.userAgent}`);
  L.push(`núcleos ${nav.hardwareConcurrency ?? "?"} · RAM ${nav.deviceMemory ?? "?"} GB · dpr ${window.devicePixelRatio} · pantalla ${screen.width}×${screen.height}`);
  if (cases.length) L.push(`ms/tick media/p95/p99/máx · >8ms · días · armar:`);
  for (const r of cases) {
    if (r.error || !r.stats) {
      L.push(`- ${r.label}: error ${r.error} ❌`);
      continue;
    }
    const s = r.stats;
    L.push(`- ${r.meta ? "**META** " : ""}${r.label}: ${f(s.mean)}/${f(s.p95)}/${f(s.p99)}/${f(s.max)} · ${r.over8} · ${r.days.toFixed(1)} d · ${f(r.setupMs)} ms ${verdict(s)}`);
    if (r.worstTick) L.push(`  peor tick: ${r.worstTick.system} ${f(r.worstTick.ms)} ms`);
    L.push(`  sistemas (µs/tick, peor ms): ${r.systems.slice(0, 6).map((c) => `${c.name} ${c.usPerTick.toFixed(0)}/${f(c.worstMs)}`).join(", ")}`);
    L.push(`  vivos ${r.alive} · trabajos de la cuadrilla N1 ${r.crewJobs} · ${r.wallS.toFixed(0)} s`);
  }
  if (draws.length) {
    L.push(`Dibujo ${draws[0].canvas}px (fps, dibujo media ms):`);
    for (const d of draws) L.push(`- ${d.dots} puntos: ${d.fps.toFixed(0)} fps, ${f(d.draw.mean)} ${fpsVerdict(d.fps)}`);
  }
  if (big && (big.maps.length || big.crashedBefore)) L.push(...bigSummary(big));
  return L.join("\n");
}

function runWorker(onResult: (r: ColonyResult) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data;
      if (m.type === "progress") setProgress((m.done / Math.max(1, m.total)) * SIM_SHARE, `Simulando ${m.label}`);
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
  bigBtn.disabled = true;
  copyBtn.disabled = true;
  summary = "";
  const t0 = performance.now();
  const cases: ColonyResult[] = [];
  const draws: RenderResult[] = [];
  render(cases, draws, true);
  try {
    await runWorker((r) => {
      cases.push(r);
      render(cases, draws, true);
    });
    stageLabel.style.display = "block";
    const res = await runRender(stage, DOTS, (i, label) => {
      setProgress(SIM_SHARE + ((1 - SIM_SHARE) * i) / DOTS.length, `Dibujo: ${label}`);
      stageLabel.textContent = `Midiendo dibujo: ${label}`;
    });
    draws.push(...res);
    fill.style.width = "100%";
    const secs = (performance.now() - t0) / 1000;
    status.textContent = `Terminado en ${secs.toFixed(0)} s.`;
    lastCases = cases;
    lastDraws = draws;
    lastSecs = secs;
    summary = makeSummary(cases, draws, secs);
    copyBtn.disabled = false;
  } catch (e) {
    status.textContent = `Error: ${e instanceof Error ? e.message : String(e)}`;
  } finally {
    stageLabel.style.display = "none";
    startBtn.disabled = false;
    bigBtn.disabled = false;
    startBtn.textContent = "Repetir prueba";
    render(cases, draws, false);
  }
}

/** Sección aparte «Mapas grandes (fase 6c)»: no toca la corrida normal; su texto se suma al que se copia. */
async function startBig(): Promise<void> {
  startBtn.disabled = true;
  bigBtn.disabled = true;
  copyBtn.disabled = true;
  const t0 = performance.now();
  big = { maps: [], draws: [], capMB: 0, totalS: 0, crashedBefore: big?.crashedBefore };
  render(lastCases, lastDraws, true);
  try {
    stageLabel.style.display = "block";
    const prevCrash = big.crashedBefore;
    big = await runBigMaps(
      stage,
      (frac, label) => {
        setProgress(frac, label);
        stageLabel.textContent = label;
      },
      (partial) => {
        big = { ...partial, crashedBefore: prevCrash };
        render(lastCases, lastDraws, true);
      },
    );
    big.crashedBefore = prevCrash;
    fill.style.width = "100%";
    status.textContent = `Mapas grandes: terminado en ${((performance.now() - t0) / 1000).toFixed(0)} s.`;
  } catch (e) {
    status.textContent = `Error: ${e instanceof Error ? e.message : String(e)}`;
  } finally {
    if (big && !big.totalS) big.totalS = (performance.now() - t0) / 1000;
    summary = makeSummary(lastCases, lastDraws, lastSecs);
    copyBtn.disabled = false;
    stageLabel.style.display = "none";
    startBtn.disabled = false;
    bigBtn.disabled = false;
    bigBtn.textContent = "Repetir mapas grandes";
    render(lastCases, lastDraws, false);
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
bigBtn.addEventListener("click", () => void startBig());
copyBtn.addEventListener("click", () => void copy());
if (crashNote) summary = makeSummary([], [], 0);
render([], [], !crashNote);
if (crashNote) copyBtn.disabled = false;
