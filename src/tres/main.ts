/**
 * Página de prueba de la vista 3D (tres.html): el worker del juego con el mensaje "tres" y el motor (motor.ts), sin
 * el resto de la pantalla del juego. Sirve para medir (?bench=1) y para mirar el motor solo.
 *
 * Parámetros: ?calidad=alta|baja|minima, ?seed=N, ?noche=1, ?bench=1, ?nivel=N, ?cavar=1, ?sombras=0|1, ?aa=0|1,
 * ?escala=0.5, ?debajo=N, ?hora=0..1, ?graficos=efecto:0|1,…
 */
import {
  A_X, A_Y, BASE_TPS, type FromSim, type Snapshot, type ToSim, type TileMsg, type PersonMsg,
} from "../core/protocol";
import { TICKS_PER_DAY } from "../core/calendar";
import { tileCardHtml } from "../client/place-ui";
import { mallarRegion } from "./malla";
import { AJUSTES, type Ajustes, type Modo3D } from "./calidad";
import { LOTE } from "./lotes";
import { Vista3D } from "./motor";
import { MODELOS_PROPIOS } from "./modelos/registro";

const qs = new URLSearchParams(location.search);
const movil = matchMedia("(pointer: coarse)").matches;
const pedida = qs.get("calidad");
const MODO: Modo3D = pedida === "alta" || pedida === "baja" || pedida === "minima" ? pedida : movil ? "baja" : "alta";
const ajustes: Partial<Ajustes> = {};
if (qs.has("sombras")) ajustes.sombras = qs.get("sombras") === "1";
if (ajustes.sombras && !AJUSTES[MODO].sombraMapa) { ajustes.sombraMapa = 2048; ajustes.sombraRadio = 40; }
if (qs.has("aa")) ajustes.aa = qs.get("aa") === "1";
if (qs.has("escala")) ajustes.escala = Number(qs.get("escala"));
if (qs.has("debajo")) ajustes.debajo = Number(qs.get("debajo")) | 0;
const BENCH = qs.has("bench");

const $ = (id: string) => document.getElementById(id)!;
const hud = { nivel: $("nivel"), fecha: $("fecha"), stats: $("stats"), panel: $("panel"), panelIn: $("panel-in"), bench: $("bench") };

const worker = new Worker(new URL("../client/worker.ts", import.meta.url), { type: "module" });
const send = (m: ToSim) => worker.postMessage(m);

let inspeccion: number | null = null;
const vista = new Vista3D({
  canvas: $("c") as HTMLCanvasElement,
  modo: MODO,
  ajustes,
  pedir: (z0, z1, cx, cy) => send({ type: "tres", on: true, z0, z1, cx, cy }),
  alNivel: (d) => cambiarNivel(d),
  alTocar: (t) => {
    if (t.agente !== null) { inspeccion = t.agente; vista.ponerElegido(t.agente); send({ type: "inspect", agent: t.agente }); return; }
    if (inspeccion !== null) { send({ type: "inspect", agent: null }); inspeccion = null; vista.ponerElegido(null); }
    send({ type: "query", what: "tile", x: t.x, y: t.y, z: t.z });
  },
});
vista.corte = Number(qs.get("nivel") ?? 0) | 0;

worker.onmessage = (e: MessageEvent<FromSim>) => {
  const msg = e.data;
  if (msg.type === "snapshot") onFoto(msg);
  else if (msg.type === "tile") mostrarCasilla(msg);
  else if (msg.type === "person") mostrarPersona(msg);
};

let pausa = false, vel = 1, cavado = false;
function onFoto(s: Snapshot): void {
  // La página de prueba no muestra cartas: si la partida se pausó sola, sigue (vencen con su opción por defecto).
  if (s.paused && !pausa && !BENCH) send({ type: "pause", paused: false });
  if (s.ticksPerSecond !== BASE_TPS * vel && !s.fastForward) send({ type: "speed", ticksPerSecond: BASE_TPS * vel });
  hud.fecha.textContent = `día ${Math.floor(s.tick / TICKS_PER_DAY) + 1} · ${s.alive} colonos${s.paused ? " · en pausa" : ""}`;
  vista.foto(s);
  hud.nivel.textContent = vista.corte === 0 ? "Nivel 0 · superficie" : `Nivel ${vista.corte} · ${vista.corte} bajo tierra`;
  if (qs.has("cavar") && !cavado && s.agents.length && vista.mapa) cavar(s.agents[A_X], s.agents[A_Y]);
}

function cambiarNivel(d: number): void {
  if (!vista.mapa) return;
  vista.ponerCorte(vista.corte + d);
  send({ type: "view", z: vista.corte });
  hud.nivel.textContent = vista.corte === 0 ? "Nivel 0 · superficie" : `Nivel ${vista.corte} · ${vista.corte} bajo tierra`;
}

// ?cavar=1 (para las capturas): una escalera hasta el nivel 3 y una sala en cada nivel, a 8× la velocidad.
function cavar(x0: number, y0: number): void {
  const M = vista.mapa!;
  cavado = true;
  const seco = (sx: number, sy: number) => {
    if (sx + 15 >= M.w || sy - 4 < 0 || sy + 4 >= M.h || M.tiles[sy * M.w + sx] !== 0) return false;
    for (let z = 1; z <= 3; z++) for (let y = sy - 4; y <= sy + 4; y++) for (let x = sx - 1; x <= sx + 15; x++) if (M.tiles[(z * M.h + y) * M.w + x] === 5) return false;
    return true;
  };
  let sx = x0 + 4, sy = y0;
  busca: for (let r = 3; r < 40; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]) if (seco(x0 + dx, y0 + dy)) { sx = x0 + dx; sy = y0 + dy; break busca; }
  for (let z = 0; z <= 3; z++) send({ type: "designate", x0: sx, y0: sy, x1: sx, y1: sy, z, mark: 2 });
  for (let z = 1; z <= 3; z++) send({ type: "designate", x0: sx + 1, y0: sy - 3, x1: sx + 8, y1: sy + 3, z, mark: 1 });
  send({ type: "designate", x0: sx + 9, y0: sy - 1, x1: sx + 14, y1: sy + 1, z: 1, mark: 1 });
  vel = 8;
  $("vel").textContent = "8×";
}

// --- Interfaz ---
$("arriba").onclick = () => cambiarNivel(-1);
$("abajo").onclick = () => cambiarNivel(1);
$("cerrar").onclick = () => cerrarPanel();
$("pausa").onclick = () => { pausa = !pausa; send({ type: "pause", paused: pausa }); $("pausa").textContent = pausa ? "▶" : "⏸"; };
$("vel").onclick = () => { vel = vel === 1 ? 3 : vel === 3 ? 8 : 1; send({ type: "speed", ticksPerSecond: BASE_TPS * vel }); $("vel").textContent = `${vel}×`; };
const NOMBRE = { alta: "Calidad alta", baja: "Calidad baja", minima: "Calidad mínima" } as const;
$("calidad").textContent = NOMBRE[MODO];
$("calidad").onclick = () => { qs.set("calidad", MODO === "alta" ? "baja" : MODO === "baja" ? "minima" : "alta"); location.search = qs.toString(); };
addEventListener("keydown", (e) => {
  if (e.key === "Escape") cerrarPanel();
  else if (e.key === " ") $("pausa").click();
});

function cerrarPanel(): void {
  hud.panel.hidden = true;
  if (inspeccion !== null) send({ type: "inspect", agent: null });
  inspeccion = null;
  vista.ponerElegido(null);
}
function mostrarCasilla(t: TileMsg): void {
  hud.panelIn.innerHTML = tileCardHtml(t);
  hud.panel.hidden = false;
}
function mostrarPersona(p: PersonMsg): void {
  if (p.agent !== inspeccion) return;
  const c = p.card;
  const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
  const hab = c.skills.slice().sort((a, b) => b.level - a.level).slice(0, 3).map((s) => `${esc(s.label)} ${s.level}`).join(" · ");
  hud.panelIn.innerHTML = `<h2>${esc(c.name)}</h2><p class="card-meta">${c.age} años · ${esc(c.moodLabel)}</p>`
    + `<p class="card-text">${esc(p.task)}</p>${hab ? `<p class="card-text">${hab}</p>` : ""}`;
  hud.panel.hidden = false;
}

setInterval(() => {
  const i = vista.renderer.info.render;
  hud.stats.textContent = `${vista.fps.toFixed(0)} fps · ${(i.triangles / 1000).toFixed(0)} k triángulos · ${i.calls} llamadas · ${vista.msRender.toFixed(1)} ms`;
}, 1000);

// --- Arranque ---
send({ type: "new", seed: Number(qs.get("seed") ?? 2026) >>> 0 });
if (qs.has("noche")) send({ type: "demo_vista", night: true });
send({ type: "tres", on: true, z0: 0, z1: 0 });
if (!BENCH) send({ type: "pause", paused: false });
vista.activar(true);

// --- ?bench=1: medidas para docs/decisiones.md ---
const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
async function bench(): Promise<void> {
  hud.bench.hidden = false;
  hud.bench.textContent = "Midiendo…";
  while (!vista.listo) await esperar(100);
  await esperar(1500);
  const r = vista.renderer;
  const gl = r.getContext();
  const dbg = gl.getExtension("WEBGL_debug_renderer_info");
  const M = vista.mapa!;
  const out: Record<string, unknown> = {
    motor: "tramo 2", lote: LOTE, calidad: MODO, ajustes: vista.Q, ventana: `${innerWidth}×${innerHeight}`, dpr: devicePixelRatio,
    gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), webgl2: r.capabilities.isWebGL2,
    mapa: `${M.w}×${M.h}×${M.d}`, modelosPropios: MODELOS_PROPIOS,
    mallaPrimera: { lotes: vista.medidas.lotesPrimera, ms: +vista.medidas.msPrimera.toFixed(1) },
  };
  // Un lote (el del centro) 20 veces, y el mapa entero por lotes (en este hilo, solo para medir).
  const t = vista.controls.target;
  const lx = Math.floor(t.x / LOTE) * LOTE, ly = Math.floor(t.z / LOTE) * LOTE;
  let t0 = performance.now();
  for (let k = 0; k < 20; k++) mallarRegion(M, lx, ly, lx + LOTE, ly + LOTE, 0);
  out.msLoteSuperficie = +((performance.now() - t0) / 20).toFixed(2);
  t0 = performance.now();
  for (let k = 0; k < 20; k++) mallarRegion(M, lx, ly, lx + LOTE, ly + LOTE, 3);
  out.msLoteHondo = +((performance.now() - t0) / 20).toFixed(2);
  t0 = performance.now();
  for (let z = 0; z < M.d; z++) for (let y = 0; y < M.h; y += LOTE) for (let x = 0; x < M.w; x += LOTE) mallarRegion(M, x, y, x + LOTE, y + LOTE, z);
  out.msMapaEntero = +(performance.now() - t0).toFixed(1);
  send({ type: "pause", paused: false });
  for (const z of [0, 3]) {
    cambiarNivel(z - vista.corte);
    await esperar(400);
    while (!vista.listo) await esperar(100);
    await esperar(800);
    const m = await vista.medir(5000, true);
    const cpu0 = performance.now();
    for (let k = 0; k < 10; k++) r.render(vista.scene, vista.camera);
    const msCpu = (performance.now() - cpu0) / 10;
    out[`nivel${z}`] = { fps: +m.fps.toFixed(1), p95: +m.p95.toFixed(1), msRender: +vista.msRender.toFixed(1), msRenderCpu: +msCpu.toFixed(1), tris: r.info.render.triangles, calls: r.info.render.calls };
  }
  const fw = vista.medidas;
  out.fotoWorker = { msMedia: +(fw.msFotoWorker / Math.max(1, fw.fotos)).toFixed(2), msMax: +fw.msFotoWorkerMax.toFixed(2), fotos: fw.fotos, bloques: fw.bloques,
    seguir: { msMedia: +(fw.msFotoResto / Math.max(1, fw.fotosResto)).toFixed(3), msMax: +fw.msFotoRestoMax.toFixed(2), fotos: fw.fotosResto } };
  out.memoria = vista.memoria();
  out.lotesHechos = { n: vista.medidas.lotes, msMedia: +(vista.medidas.msLotes / Math.max(1, vista.medidas.lotes)).toFixed(2), msMax: +vista.medidas.msLoteMax.toFixed(2) };
  cambiarNivel(-vista.corte);
  hud.bench.textContent = JSON.stringify(out, null, 1);
  (window as unknown as { __bench: unknown }).__bench = out;
}
if (BENCH) void bench();
(window as unknown as { tres: unknown }).tres = { vista, send };

// Aspecto (2026-12-23): ?hora=0.75 fija la hora de la luz; ?graficos=cielo:0,halos:1 prende o apaga efectos sueltos.
if (qs.has("hora")) vista.horaFija = Number(qs.get("hora"));
if (qs.has("graficos")) vista.ponerGraficos(Object.fromEntries((qs.get("graficos") ?? "").split(",").filter(Boolean).map((p) => { const [k, v] = p.split(":"); return [k, v !== "0"]; })));
