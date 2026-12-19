/**
 * «Mapas grandes (fase 6c)»: sección aparte y opcional de bench.html (botón propio). Mide, con el mapa de HOY, la
 * colonia de la meta en 128 × 128 × 10 (referencia), 192 × 192 × 24 y 384 × 384 × 56: memoria, generación, ms por
 * tick, barridos del mapa entero, guardado y el dibujo con la imagen del nivel entero que hornea src/client/render.ts.
 *
 * Cada tamaño corre en su propio Worker con un vigilante: si se cuelga o revienta, se informa y se sigue. Antes de
 * generar se corta por memoria estimada; y se anota en localStorage qué tamaño se está midiendo, por si el teléfono
 * cierra la pestaña entera (eso no se puede atrapar): al volver a abrir la página se informa.
 */
import { stats, type BigCase, type BigMapResult, type FromBigWorker, type TickStats } from "./types";
import type { BigStart } from "./grande-worker";
import { BIG_CASES } from "./cases";

export { BIG_CASES };

/** Metas de la fase 6c (docs/diseno.md): media ≤ 0,5 ms y máximo ≤ 4 ms por tick con 500 N0 + 10 000 N1. */
const GOAL_MEAN = 0.5;
const GOAL_MAX = 4;
/** Píxeles por casilla de la imagen horneada del nivel (T de src/client/render.ts). */
const T = 12;
const MB = 1024 * 1024;
/** Sin noticias del worker durante este tiempo: se da por colgado. */
const WATCHDOG_MS = 90_000;
/**
 * Bytes por casilla para estimar antes de medir la referencia. Antes de la fase 6c eran unos 60 vivos (90 con lo
 * temporal); con los caminos por páginas son unos 20 en 128 y 10 en 384 (mapa, trabajos por casilla y agua).
 */
const DEFAULT_EST_BPC = 30;
/** Lo temporal de generar, guardar y medir sobre lo que queda vivo. */
const EST_FACTOR = 1.5;
const RUNNING_KEY = "colonia-bench-grande-en-curso";

export interface LevelDraw {
  label: string;
  /** Tamaño de la imagen del nivel (px) y lo que pesa en memoria (ImageData + lienzo, MB). */
  img: string;
  imgMB: number;
  skipped?: string;
  error?: string;
  /** Hornear el nivel entero (copiar las piezas de 12 × 12) y subirlo al lienzo (putImageData). */
  bakeMs: number;
  putMs: number;
  /** El lienzo devolvió el color puesto en su última casilla (si no, el navegador lo dejó en blanco). */
  ok: boolean;
  fps: number;
  draw?: TickStats;
}

export interface BigRun {
  maps: BigMapResult[];
  draws: LevelDraw[];
  /** La corrida anterior se cerró sin terminar mientras medía esto. */
  crashedBefore?: string;
  capMB: number;
  totalS: number;
}

/**
 * Tope de memoria para un tamaño: 15 % de la RAM que dice el navegador (Chrome dice a lo sumo 8 GB), o 600 MB.
 * `bench.html?tope=300` lo fija a mano (por si el teléfono cierra la página con el tope de siempre).
 */
export function memoryCapMB(): number {
  const forced = Number(new URLSearchParams(location.search).get("tope"));
  if (forced > 0) return forced;
  const dm = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return dm ? dm * 1024 * 0.15 : 600;
}

/** Lo que quedó anotado de una corrida que el navegador cerró (y se borra). */
export function takeCrashNote(): string | undefined {
  try {
    const v = localStorage.getItem(RUNNING_KEY) ?? undefined;
    localStorage.removeItem(RUNNING_KEY);
    return v;
  } catch {
    return undefined;
  }
}

function note(v: string | null): void {
  try {
    if (v === null) localStorage.removeItem(RUNNING_KEY);
    else localStorage.setItem(RUNNING_KEY, v);
  } catch {
    /* sin almacenamiento: no pasa nada */
  }
}

function emptyResult(c: BigCase, capMB: number, estMB: number, error: string): BigMapResult {
  return {
    label: c.label, w: c.w, h: c.h, d: c.d, cells: c.w * c.h * c.d, estMB, capMB, error,
    genMs: 0, n1Ms: 0, registerMs: 0,
    mem: { mapMB: 0, pathMB: 0, sistemasMB: 0, aguaMB: 0, setupAllocMB: 0 },
    bytesPerCell: 0, over8: 0, days: 0, systems: [], sweeps: { huertos: 0, metricas: 0, agua: 0 },
    snapshotKB: (4 * c.w * c.h) / 1024, wallS: 0,
  };
}

function runOne(c: BigCase, bpc: number, capMB: number, onProgress: (frac: number, label: string) => void): Promise<BigMapResult> {
  const estMB = (c.w * c.h * c.d * bpc) / MB;
  return new Promise((resolve) => {
    let w: Worker;
    try {
      w = new Worker(new URL("./grande-worker.ts", import.meta.url), { type: "module" });
    } catch (e) {
      resolve(emptyResult(c, capMB, estMB, `no se pudo abrir el worker: ${e instanceof Error ? e.message : String(e)}`));
      return;
    }
    const t0 = performance.now();
    let timer = 0;
    const finish = (r: BigMapResult) => {
      clearTimeout(timer);
      w.terminate();
      resolve(r);
    };
    const arm = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        const r = emptyResult(c, capMB, estMB, `se colgó: ${WATCHDOG_MS / 1000} s sin noticias (¿sin memoria?)`);
        r.wallS = (performance.now() - t0) / 1000;
        finish(r);
      }, WATCHDOG_MS);
    };
    w.onmessage = (e: MessageEvent<FromBigWorker>) => {
      arm();
      const m = e.data;
      if (m.type === "progress") onProgress(m.frac, m.label);
      else finish(m.result);
    };
    w.onerror = (e) => {
      e.preventDefault();
      const r = emptyResult(c, capMB, estMB, `reventó: ${e.message || "error en el worker"}`);
      r.wallS = (performance.now() - t0) / 1000;
      finish(r);
    };
    arm();
    const msg: BigStart = { type: "start", c, bytesPerCell: bpc, capMB };
    w.postMessage(msg);
  });
}

// ---------------------------------------------------------------- dibujo con la imagen del nivel entero

const nextFrame = () => new Promise<number>((r) => requestAnimationFrame(r));

/**
 * Lo que hace hoy src/client/render.ts con un nivel: una ImageData de (w·12) × (h·12), cada casilla copiada fila por
 * fila de una pieza de 12 × 12, subida al lienzo fuera de pantalla; y cada cuadro, copiar de ese lienzo el pedazo
 * visible (40 casillas de ancho) a la pantalla, moviendo la cámara, con 10 000 puntos encima.
 */
async function levelDraw(stage: HTMLElement, c: BigCase, capMB: number, dots: number, measureMs: number): Promise<LevelDraw> {
  const iw = c.w * T, ih = c.h * T;
  const imgMB = (2 * iw * ih * 4) / MB;
  const r: LevelDraw = { label: c.label, img: `${iw}×${ih}`, imgMB, bakeMs: 0, putMs: 0, ok: false, fps: 0 };
  if (imgMB > capMB / 2) {
    r.skipped = `no cabe: la imagen pesaría ${imgMB.toFixed(0)} MB (tope ${(capMB / 2).toFixed(0)} MB)`;
    return r;
  }
  const off = document.createElement("canvas");
  const screenCv = document.createElement("canvas");
  try {
    off.width = iw;
    off.height = ih;
    const og = off.getContext("2d");
    if (!og) throw new Error(`el navegador no dio un lienzo de ${iw}×${ih}`);
    // Atlas de 16 piezas de 12 × 12 con un poco de textura (como las piezas del arte).
    const PIECES = 16;
    const atlas = new Uint32Array(PIECES * T * T);
    for (let p = 0; p < PIECES; p++)
      for (let k = 0; k < T * T; k++) {
        const v = 40 + ((p * 37 + (k % 7) * 9 + ((k / T) | 0) * 5) % 140);
        atlas[p * T * T + k] = 0xff000000 | (((v * 0.6) | 0) << 16) | (((v * 0.8) | 0) << 8) | v;
      }
    let t = performance.now();
    const img = og.createImageData(iw, ih);
    const pix = new Uint32Array(img.data.buffer);
    for (let y = 0; y < c.h; y++)
      for (let x = 0; x < c.w; x++) {
        const p = ((x >> 3) * 3 + (y >> 3) * 5 + ((x * y) & 3)) % PIECES;
        for (let py = 0; py < T; py++) pix.set(atlas.subarray((p * T + py) * T, (p * T + py) * T + T), (y * T + py) * iw + x * T);
      }
    r.bakeMs = performance.now() - t;
    t = performance.now();
    og.putImageData(img, 0, 0);
    const back = og.getImageData(iw - 1, ih - 1, 1, 1).data;
    r.putMs = performance.now() - t;
    const want = pix[pix.length - 1];
    r.ok = back[0] === (want & 0xff) && back[1] === ((want >>> 8) & 0xff) && back[2] === ((want >>> 16) & 0xff);

    // Pantalla del teléfono (como runRender): 40 casillas visibles de ancho.
    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.floor(Math.min(window.innerWidth, window.innerHeight / 2));
    const cssH = cssW * 2;
    screenCv.style.width = `${cssW}px`;
    screenCv.style.height = `${cssH}px`;
    screenCv.width = Math.round(cssW * dpr);
    screenCv.height = Math.round(cssH * dpr);
    stage.replaceChildren(screenCv);
    stage.style.display = "block";
    const g = screenCv.getContext("2d", { alpha: false })!;
    const W = screenCv.width, H = screenCv.height;
    const cols = 40, ts = W / cols, rows = Math.ceil(H / ts);
    const sw = Math.min(iw, cols * T), sh = Math.min(ih, rows * T);
    const px = new Float32Array(dots), py = new Float32Array(dots), vx = new Float32Array(dots), vy = new Float32Array(dots);
    for (let i = 0; i < dots; i++) {
      px[i] = Math.random() * W;
      py[i] = Math.random() * H;
      vx[i] = (Math.random() - 0.5) * ts * 0.2;
      vy[i] = (Math.random() - 0.5) * ts * 0.2;
    }
    const ds = Math.max(2, ts * 0.4);
    let cam = 0;
    const draw = () => {
      cam++;
      const sx = (cam * 3) % Math.max(1, iw - sw), sy = (cam * 5) % Math.max(1, ih - sh);
      g.drawImage(off, sx, sy, sw, sh, 0, 0, W, H);
      g.fillStyle = "#e8b04a";
      for (let i = 0; i < dots; i++) {
        let x = px[i] + vx[i], y = py[i] + vy[i];
        if (x < 0 || x > W) { vx[i] = -vx[i]; x = px[i]; }
        if (y < 0 || y > H) { vy[i] = -vy[i]; y = py[i]; }
        px[i] = x;
        py[i] = y;
        g.fillRect(x, y, ds, ds);
      }
    };
    const frames: number[] = [], draws: number[] = [];
    let prev = await nextFrame();
    for (let k = 0; k < 20; k++) {
      draw();
      prev = await nextFrame();
    }
    const start = prev;
    while (prev - start < measureMs) {
      const a = performance.now();
      draw();
      draws.push(performance.now() - a);
      const now = await nextFrame();
      frames.push(now - prev);
      prev = now;
    }
    const total = frames.reduce((s, v) => s + v, 0);
    r.fps = total > 0 ? (frames.length * 1000) / total : 0;
    r.draw = stats(draws);
  } catch (e) {
    r.error = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  } finally {
    stage.style.display = "none";
    stage.replaceChildren();
    off.width = off.height = 0; // soltar la memoria del lienzo ya
    screenCv.width = screenCv.height = 0;
  }
  return r;
}

// ---------------------------------------------------------------- corrida

export async function runBigMaps(
  stage: HTMLElement,
  onProgress: (frac: number, label: string) => void,
  onPartial: (run: BigRun) => void,
): Promise<BigRun> {
  const t0 = performance.now();
  const capMB = memoryCapMB();
  const run: BigRun = { maps: [], draws: [], capMB, totalS: 0 };
  const share = 0.8 / BIG_CASES.length;
  let bpc = DEFAULT_EST_BPC;
  for (let k = 0; k < BIG_CASES.length; k++) {
    const c = BIG_CASES[k];
    note(`la simulación de ${c.label}`);
    const r = await runOne(c, bpc, capMB, (f, label) => onProgress(k * share + f * share, label));
    run.maps.push(r);
    // La referencia da los bytes por casilla reales con los que se estiman los otros tamaños.
    if (k === 0 && r.bytesPerCell > 0) bpc = Math.max(DEFAULT_EST_BPC, r.bytesPerCell * EST_FACTOR);
    onPartial(run);
  }
  for (let k = 0; k < BIG_CASES.length; k++) {
    const c = BIG_CASES[k];
    note(`el dibujo de ${c.label}`);
    onProgress(0.8 + (0.2 * k) / BIG_CASES.length, `Dibujo del nivel ${c.label}`);
    run.draws.push(await levelDraw(stage, c, capMB, 10_000, 2500));
    onPartial(run);
  }
  note(null);
  run.totalS = (performance.now() - t0) / 1000;
  return run;
}

// ---------------------------------------------------------------- texto y tabla

const f = (v: number) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));
const mb = (v: number) => (v >= 10 ? v.toFixed(0) : v.toFixed(1));
const kb = (bytes: number) => (bytes >= MB ? `${(bytes / MB).toFixed(2)} MB` : `${(bytes / 1024).toFixed(0)} KB`);

/** ✅ cumple la meta de la fase 6c (media ≤ 0,5 y máx ≤ 4) · ⚠️ cabe en el presupuesto de 6 ms de media · ❌ no. */
function goal(s: TickStats | undefined): string {
  if (!s || s.ticks === 0) return "❌";
  if (s.mean <= GOAL_MEAN && s.max <= GOAL_MAX) return "✅";
  if (s.mean <= 6) return "⚠️";
  return "❌";
}

function fpsMark(d: LevelDraw): string {
  if (d.skipped || d.error || !d.ok) return "❌";
  return d.fps >= 55 ? "✅" : d.fps >= 28 ? "⚠️" : "❌";
}

function esc(s: string): string {
  return s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
}

const DAILY = ["marcas", "huertos-recuento", "agua", "eventos-director", "cavernas"];

export function bigHtml(run: BigRun | null, running: boolean): string {
  if (!run) return "";
  let h = `<section class="case"><h2>Mapas grandes (fase 6c)</h2>`;
  if (run.crashedBefore) h += `<p class="warn">La corrida anterior se cerró sin terminar mientras medía ${esc(run.crashedBefore)}: probablemente no cabe en la memoria. Vuelve a tocar «Mapas grandes»: si se cierra otra vez, abre <b>bench.html?tope=300</b> para que los tamaños que no quepan en 300 MB se salten.</p>`;
  h += `<p class="note">500 N0 + 10 000 N1 con el mapa de hoy · meta 6c: media ≤ ${GOAL_MEAN} ms y máx ≤ ${GOAL_MAX} ms · tope de memoria ${mb(run.capMB)} MB</p>`;
  for (const r of run.maps) {
    const bad = r.skipped ?? r.error;
    h += `<h2>${esc(r.label)} ${bad ? "❌" : goal(r.stats)}</h2>`;
    if (bad) {
      h += `<p class="warn">${esc(bad)}</p>`;
      continue;
    }
    const s = r.stats!;
    h += `<div class="nums">
<div><b>${f(s.mean)}</b><span>media</span></div><div><b>${f(s.p95)}</b><span>p95</span></div>
<div><b>${f(s.p99)}</b><span>p99</span></div><div><b>${f(s.max)}</b><span>máx</span></div></div>`;
    h += `<p class="note">ms por tick · ${s.ticks} ticks · ${r.over8} de más de 8 ms${r.worstTick ? ` · peor: ${esc(r.worstTick.system)} ${f(r.worstTick.ms)} ms` : ""}</p>`;
    h += `<table>
<tr><td>Casillas</td><td>${(r.cells / 1e6).toFixed(2)} M</td></tr>
<tr><td>Memoria: mapa (map.ts)</td><td>${mb(r.mem.mapMB)} MB</td></tr>
<tr><td>Memoria: caminos (path/), al armar · al final</td><td>${mb(r.mem.pathMB)} · ${mb(r.mem.pathEndMB ?? r.mem.pathMB)} MB</td></tr>
<tr><td>Memoria: trabajos y agua</td><td>${mb(r.mem.sistemasMB + r.mem.aguaMB)} MB</td></tr>
<tr><td>Por casilla (vivo)</td><td>${r.bytesPerCell.toFixed(0)} B</td></tr>
<tr><td>Arreglos pedidos al armar</td><td>${mb(r.mem.setupAllocMB)} MB</td></tr>
${r.mem.heapMB !== undefined ? `<tr><td>Montón JS (performance.memory)</td><td>${mb(r.mem.heapMB)} MB</td></tr>` : ""}
<tr><td>Generar · N1 · sistemas</td><td>${f(r.genMs)} · ${f(r.n1Ms)} · ${f(r.registerMs)} ms</td></tr>
<tr><td>Barrido huertos · métricas · agua (enteros)</td><td>${f(r.sweeps.huertos)} · ${f(r.sweeps.metricas)} · ${f(r.sweeps.agua)} ms</td></tr>
<tr><td>Métricas · agua tras cambiar 1 casilla</td><td>${f(r.sweeps.metricas1 ?? 0)} · ${f(r.sweeps.agua1 ?? 0)} ms</td></tr>
${r.save ? `<tr><td>Guardar (1.ª · 2.ª) · tamaño</td><td>${f(r.save.firstMs)} · ${f(r.save.ms)} ms · ${kb(r.save.bytes)}</td></tr>` : ""}
${r.save?.mapBytes !== undefined ? `<tr><td>Guardado v6: mapa · cargar · autoguardado</td><td>${kb(r.save.mapBytes)} · ${f(r.save.loadMs ?? 0)} ms · ${kb(r.save.autoBytes ?? 0)} ${(r.save.autoBytes ?? 0) < 150_000 ? "✅" : "❌"}</td></tr>` : ""}
<tr><td>Foto a la pantalla (hoy)</td><td>${r.snapshotKB.toFixed(0)} KB</td></tr>
</table>`;
    const top = r.systems.slice(0, 4);
    const daily = r.systems.filter((c) => DAILY.includes(c.name) && !top.includes(c));
    h += `<table><tr><th>Sistema</th><th>µs/tick</th><th>peor ms</th></tr>`;
    for (const c of [...top, ...daily]) h += `<tr><td>${esc(c.name)}</td><td>${c.usPerTick.toFixed(0)}</td><td>${f(c.worstMs)}</td></tr>`;
    h += `</table>`;
  }
  if (run.draws.length) {
    h += `<h2>Dibujo con la imagen del nivel entero (10 000 puntos)</h2><table><tr><th>Mapa</th><th>imagen</th><th>MB</th><th>hornear ms</th><th>fps</th><th></th></tr>`;
    for (const d of run.draws)
      h += `<tr><td>${esc(d.label)}</td><td>${d.img}</td><td>${mb(d.imgMB)}</td><td>${d.skipped || d.error ? "—" : f(d.bakeMs + d.putMs)}</td><td>${d.skipped || d.error ? "—" : d.fps.toFixed(0)}</td><td>${fpsMark(d)}</td></tr>`;
    h += `</table>`;
    for (const d of run.draws) {
      const why = d.skipped ?? d.error ?? (!d.ok && d.fps > 0 ? "el lienzo quedó en blanco (demasiado grande para el navegador)" : "");
      if (why) h += `<p class="warn">${esc(d.label)}: ${esc(why)}</p>`;
    }
  }
  if (running) h += `<p class="note">Midiendo…</p>`;
  return h + `</section>`;
}

export function bigSummary(run: BigRun): string[] {
  const L: string[] = [];
  L.push(`**Mapas grandes (fase 6c)**, 500 N0 + 10k N1, mapa de hoy, ${run.totalS.toFixed(0)} s, tope ${mb(run.capMB)} MB`);
  if (run.crashedBefore) L.push(`⚠️ la corrida anterior se cerró midiendo ${run.crashedBefore}`);
  if (run.maps.length) L.push(`ms/tick media/p95/p99/máx · >8ms · mem mapa/caminos/trabajos+agua MB · B/casilla · armado MB · generar/N1/sistemas ms · barridos huertos/métricas/agua ms · guardar 1.ª/2.ª ms, tamaño:`);
  for (const r of run.maps) {
    const bad = r.skipped ?? r.error;
    if (bad) {
      L.push(`- ${r.label}: ${bad}${r.skipped ? "" : ` (estimado ${mb(r.estMB)} MB)`} ❌`);
      continue;
    }
    const s = r.stats!;
    L.push(
      `- ${r.label}: ${f(s.mean)}/${f(s.p95)}/${f(s.p99)}/${f(s.max)} · ${r.over8} · ${mb(r.mem.mapMB)}/${mb(r.mem.pathEndMB ?? r.mem.pathMB)}/${mb(r.mem.sistemasMB + r.mem.aguaMB)} · ${r.bytesPerCell.toFixed(0)} B · ${mb(r.mem.setupAllocMB)} MB${r.mem.heapMB !== undefined ? ` (montón ${mb(r.mem.heapMB)})` : ""} · ${f(r.genMs)}/${f(r.n1Ms)}/${f(r.registerMs)} · ${f(r.sweeps.huertos)}/${f(r.sweeps.metricas)}/${f(r.sweeps.agua)} (1 casilla: ${f(r.sweeps.metricas1 ?? 0)}/${f(r.sweeps.agua1 ?? 0)}) · ${r.save ? `${f(r.save.firstMs)}/${f(r.save.ms)} ms, ${kb(r.save.bytes)}${r.save.mapBytes !== undefined ? ` (mapa ${kb(r.save.mapBytes)}, cargar ${f(r.save.loadMs ?? 0)} ms, autoguardado ${kb(r.save.autoBytes ?? 0)})` : ""}` : "—"} ${goal(s)}`,
    );
    if (r.worstTick) L.push(`  peor tick: ${r.worstTick.system} ${f(r.worstTick.ms)} ms`);
    const shown = r.systems.slice(0, 5);
    for (const c of r.systems) if (DAILY.includes(c.name) && !shown.includes(c)) shown.push(c);
    L.push(`  sistemas (µs/tick, peor ms): ${shown.map((c) => `${c.name} ${c.usPerTick.toFixed(0)}/${f(c.worstMs)}`).join(", ")}`);
    L.push(`  foto ${r.snapshotKB.toFixed(0)} KB · ${r.wallS.toFixed(0)} s`);
  }
  if (run.draws.length) {
    L.push(`Dibujo con la imagen del nivel entero (imagen, MB, hornear+subir ms, fps, dibujo ms):`);
    for (const d of run.draws) {
      const why = d.skipped ?? d.error;
      if (why) L.push(`- ${d.label} ${d.img}: ${why} ❌`);
      else L.push(`- ${d.label} ${d.img}, ${mb(d.imgMB)} MB: ${f(d.bakeMs)}+${f(d.putMs)} ms, ${d.fps.toFixed(0)} fps, ${f(d.draw?.mean ?? 0)} ms${d.ok ? "" : " (lienzo en blanco)"} ${fpsMark(d)}`);
    }
  }
  return L;
}
