/**
 * Hilo principal: dibuja las fotos que manda la simulación (Web Worker) y le envía las órdenes.
 * Nada de la simulación corre aquí.
 */
import { Mark } from "./core/map";
import { BASE_TPS, type FromSim, type Snapshot, type ToSim } from "./core/protocol";
import { Renderer, type Selection } from "./client/render";
import { attachInput, type Tool, type Rect } from "./client/input";
import { type Camera, clampRect } from "./client/camera";
import { readSave, writeSave, clearSave, persistStorage, downloadFile, pickFile } from "./client/storage";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("game");
const renderer = new Renderer(canvas);
const cam: Camera = { cx: 64, cy: 64, tile: 24, vw: 1, vh: 1 };

const worker = new Worker(new URL("./client/worker.ts", import.meta.url), { type: "module" });
const send = (m: ToSim, transfer: Transferable[] = []) => worker.postMessage(m, transfer);

let snap: Snapshot | null = null;
let viewZ = 0;
let tool: Tool = "dig";
let userPaused = false;
const SPEEDS = [1, 2, 4];
let speedIdx = 0;
let selection: Selection | null = null;
let needsDraw = true;
let centered = false;
let booting = true;

const TOOL_COLOR: Record<Tool, string> = { pan: "#f2e3c6", dig: "#ffd36b", stair: "#6bd3ff", farm: "#8fd16b", cancel: "#ff7a66" };

// --- Mensajes de la simulación ---
worker.onmessage = (e: MessageEvent<FromSim>) => {
  const m = e.data;
  if (m.type === "snapshot") {
    snap = m;
    booting = false;
    renderer.setSnapshot(m);
    if (!centered) centerOnColony(m);
    updateHud(m);
    needsDraw = true;
  } else if (m.type === "saved") {
    if (m.tag === "export") {
      const d = new Date();
      const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      downloadFile(m.data, `colonia-enana-${stamp}.colonia`);
      toast("Partida exportada.");
    } else {
      writeSave(m.data).catch((err) => console.warn("No se pudo guardar", err));
    }
  } else if (m.type === "error") {
    toast(m.message);
    if (booting) newGame(); // la partida guardada no sirve: se empieza una nueva
  }
};

function centerOnColony(s: Snapshot): void {
  let sx = 0, sy = 0, n = 0;
  for (let k = 0; k < s.agents.length; k += 4) {
    sx += s.agents[k];
    sy += s.agents[k + 1];
    n++;
  }
  cam.cx = n ? sx / n + 0.5 : s.w / 2;
  cam.cy = n ? sy / n + 0.5 : s.h / 2;
  centered = true;
}

// --- HUD ---
const hud = {
  alive: $("s-alive"), food: $("s-food"), stone: $("s-stone"), ore: $("s-ore"), perf: $("s-perf"),
  log: $("log"), zLabel: $("z-label"), zUp: $<HTMLButtonElement>("z-up"), zDown: $<HTMLButtonElement>("z-down"),
  pause: $("pause"), speed: $("speed"), pausedTag: $("paused-tag"),
};
let lastLog = "";
function updateHud(s: Snapshot): void {
  hud.alive.textContent = String(s.alive);
  hud.food.textContent = String(Math.floor(s.stock.food));
  hud.stone.textContent = String(Math.floor(s.stock.stone));
  hud.ore.textContent = String(Math.floor(s.stock.ore));
  hud.perf.textContent = `${s.simMs.toFixed(2)} ms`;
  const logKey = s.log.join("\n");
  if (logKey !== lastLog) {
    lastLog = logKey;
    hud.log.replaceChildren(...s.log.slice(0, 3).map((l) => Object.assign(document.createElement("div"), { textContent: l })));
  }
  viewZ = s.z;
  updateZ(s.d);
}
function updateZ(d: number): void {
  hud.zLabel.innerHTML = viewZ === 0 ? "<b>Nivel 0</b><small>superficie</small>" : `<b>Nivel −${viewZ}</b><small>bajo tierra</small>`;
  hud.zUp.disabled = viewZ <= 0;
  hud.zDown.disabled = viewZ >= d - 1;
}
function updatePauseUi(): void {
  hud.pause.textContent = userPaused ? "▶" : "⏸";
  hud.pause.setAttribute("aria-label", userPaused ? "Seguir" : "Pausar");
  hud.pausedTag.hidden = !userPaused;
}

let toastTimer = 0;
function toast(msg: string): void {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (t.hidden = true), 3500);
}

// --- Controles ---
document.querySelectorAll<HTMLButtonElement>("#tools button").forEach((b) =>
  b.addEventListener("click", () => {
    tool = b.dataset.tool as Tool;
    document.querySelectorAll("#tools button").forEach((o) => o.classList.toggle("active", o === b));
  }),
);
function setZ(z: number): void {
  if (!snap) return;
  viewZ = Math.max(0, Math.min(snap.d - 1, z));
  updateZ(snap.d);
  send({ type: "view", z: viewZ });
}
hud.zUp.addEventListener("click", () => setZ(viewZ - 1));
hud.zDown.addEventListener("click", () => setZ(viewZ + 1));
hud.pause.addEventListener("click", () => {
  userPaused = !userPaused;
  send({ type: "pause", paused: userPaused });
  updatePauseUi();
});
hud.speed.addEventListener("click", () => {
  speedIdx = (speedIdx + 1) % SPEEDS.length;
  hud.speed.textContent = `${SPEEDS[speedIdx]}x`;
  send({ type: "speed", ticksPerSecond: BASE_TPS * SPEEDS[speedIdx] });
});

attachInput(canvas, cam, {
  tool: () => tool,
  mapSize: () => (snap ? { w: snap.w, h: snap.h } : null),
  preview: (r: Rect | null) => {
    selection = r ? { ...r, color: TOOL_COLOR[tool] } : null;
    needsDraw = true;
  },
  commit: (r: Rect) => {
    if (!snap) return;
    const c = clampRect(r.x0, r.y0, r.x1, r.y1, snap.w, snap.h);
    if (!c) return;
    if (tool === "farm") send({ type: "farm", ...c, z: viewZ });
    else if (tool !== "pan") {
      const mark = tool === "dig" ? Mark.Dig : tool === "stair" ? Mark.Stair : Mark.None;
      send({ type: "designate", ...c, z: viewZ, mark });
    }
  },
  changed: () => (needsDraw = true),
});

// --- Menú ---
const menu = $<HTMLDialogElement>("menu");
const showConfirm = (on: boolean) => {
  $("menu-main").hidden = on;
  $("menu-confirm").hidden = !on;
};
$("menu-btn").addEventListener("click", () => {
  showConfirm(false);
  menu.showModal();
});
$("m-new").addEventListener("click", () => showConfirm(true));
$("m-new-no").addEventListener("click", () => showConfirm(false));
$("m-new-yes").addEventListener("click", async () => {
  menu.close();
  await clearSave().catch(() => undefined);
  newGame();
  toast("Partida nueva.");
});
$("m-export").addEventListener("click", () => {
  menu.close();
  send({ type: "save", tag: "export" });
});
$("m-import").addEventListener("click", async () => {
  menu.close();
  const data = await pickFile(".colonia,application/octet-stream");
  if (!data) return;
  centered = false;
  send({ type: "load", data }, [data]);
  setTimeout(() => send({ type: "save", tag: "auto" }), 500); // guarda la importada como partida actual
});

function newGame(): void {
  centered = false;
  viewZ = 0;
  send({ type: "new", seed: (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0 });
}

// --- Guardado automático y segundo plano ---
const autosave = () => send({ type: "save", tag: "auto" });
setInterval(() => !document.hidden && snap && autosave(), 30_000);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    send({ type: "pause", paused: true });
    if (snap) autosave();
  } else send({ type: "pause", paused: userPaused });
});
window.addEventListener("pagehide", () => snap && autosave());

// --- Dibujo ---
function resize(): void {
  renderer.resize();
  const r = canvas.getBoundingClientRect();
  cam.vw = r.width;
  cam.vh = r.height;
  needsDraw = true;
}
window.addEventListener("resize", resize);
resize();
function frame(): void {
  if (needsDraw) {
    renderer.draw(cam, selection);
    needsDraw = false;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// --- Arranque ---
(async () => {
  localStorage.removeItem("colonia-enana:partida"); // guardado del prototipo anterior, incompatible
  persistStorage();
  let data: ArrayBuffer | undefined;
  try {
    data = await readSave();
  } catch (err) {
    console.warn("No se pudo leer la partida guardada", err);
  }
  if (data) send({ type: "load", data }, [data]);
  else newGame();
})();
updatePauseUi();

// Para depurar desde la consola: juego() devuelve la última foto de la simulación y la cámara.
(window as unknown as { juego: () => unknown }).juego = () => ({ snapshot: snap, camera: { ...cam }, tool, viewZ });

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("./sw.js").catch((err) => console.warn("Service worker", err));
}
