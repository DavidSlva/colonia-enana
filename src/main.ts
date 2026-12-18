import { newGame, step, designate } from "./sim";
import { draw, Camera } from "./render";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;
const stats = document.getElementById("stats")!;
const logEl = document.getElementById("log")!;
const pauseBtn = document.getElementById("pause")!;

const game = newGame();
const cam: Camera = { x: 0, y: 0, size: 28 };
let tool: "dig" | "cancel" | "pan" = "dig";
let paused = false;

function resize() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = canvas.clientWidth * dpr;
  canvas.height = canvas.clientHeight * dpr;
  cam.size = Math.round(28 * dpr);
}
function centerCamera() {
  cam.x = game.world.w / 2 - canvas.width / cam.size / 2;
  cam.y = game.world.h / 2 - canvas.height / cam.size / 2;
}
window.addEventListener("resize", resize);
resize();
centerCamera();

// --- Herramientas ---
document.querySelectorAll<HTMLButtonElement>("#tools button").forEach((b) =>
  b.addEventListener("click", () => {
    tool = b.dataset.tool as typeof tool;
    document.querySelectorAll("#tools button").forEach((o) => o.classList.toggle("active", o === b));
  })
);
pauseBtn.addEventListener("click", () => {
  paused = !paused;
  pauseBtn.textContent = paused ? "▶" : "⏸";
});

// --- Toques: arrastrar para mover la cámara o pintar designaciones ---
let dragging = false;
let last = { x: 0, y: 0 };
const toTile = (e: PointerEvent) => {
  const r = canvas.getBoundingClientRect();
  const dpr = canvas.width / r.width;
  return {
    x: Math.floor(((e.clientX - r.left) * dpr) / cam.size + cam.x),
    y: Math.floor(((e.clientY - r.top) * dpr) / cam.size + cam.y),
  };
};
const paint = (e: PointerEvent) => {
  const t = toTile(e);
  designate(game, t.x, t.y, tool === "dig");
};
canvas.addEventListener("pointerdown", (e) => {
  dragging = true;
  last = { x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
  if (tool !== "pan") paint(e);
});
canvas.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  if (tool === "pan") {
    const dpr = canvas.width / canvas.getBoundingClientRect().width;
    cam.x -= ((e.clientX - last.x) * dpr) / cam.size;
    cam.y -= ((e.clientY - last.y) * dpr) / cam.size;
    last = { x: e.clientX, y: e.clientY };
  } else paint(e);
});
canvas.addEventListener("pointerup", () => (dragging = false));
canvas.addEventListener("pointercancel", () => (dragging = false));

// --- Bucle principal: 10 pasos de simulación por segundo ---
let acc = 0;
let prev = performance.now();
function frame(now: number) {
  acc += now - prev;
  prev = now;
  while (acc >= 100) {
    if (!paused) step(game);
    acc -= 100;
  }
  draw(ctx, game, cam);
  const alive = game.colonists.filter((c) => c.alive).length;
  stats.textContent = `👥 ${alive}  🍄 ${game.stock.food}  🪨 ${game.stock.stone}  ✨ ${game.stock.ore}`;
  logEl.innerHTML = game.log.map((l) => `<div>${l}</div>`).join("");
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("./sw.js");
}
