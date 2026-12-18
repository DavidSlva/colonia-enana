/**
 * Hilo principal: dibuja las fotos que manda la simulación (Web Worker) y le envía las órdenes.
 * Nada de la simulación corre aquí.
 */
import { Mark, Tile } from "./core/map";
import {
  BASE_TPS, AGENT_STRIDE, A_X, A_Y, A_ID,
  type FromSim, type Snapshot, type ToSim, type ColonistSummary, type PersonMsg,
} from "./core/protocol";
import type { EventCard } from "./core/people/api";
import { formatDate } from "./core/calendar";
import { Renderer, type Selection } from "./client/render";
import { attachInput, type Tool, type Rect } from "./client/input";
import { type Camera, clampRect, screenToTile } from "./client/camera";
import { Sheet, renderColonistList, renderPriorities, renderCard } from "./client/people-ui";
import { readSave, writeSave, clearSave, persistStorage, downloadFile, pickFile } from "./client/storage";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("game");
const renderer = new Renderer(canvas);
const cam: Camera = { cx: 64, cy: 64, tile: 24, vw: 1, vh: 1 };

const worker = new Worker(new URL("./client/worker.ts", import.meta.url), { type: "module" });
const send = (m: ToSim, transfer: Transferable[] = []) => worker.postMessage(m, transfer);

let snap: Snapshot | null = null;
let viewZ = 0;
let tool: Tool = "select";
let userPaused = false;
const SPEEDS = [1, 2, 4];
let speedIdx = 0;
let selection: Selection | null = null;
let needsDraw = true;
let centered = false;
let booting = true;

const TOOL_COLOR: Record<Tool, string> = { select: "#f2e3c6", dig: "#ffd36b", stair: "#6bd3ff", farm: "#8fd16b", cancel: "#ff7a66" };

// --- Mensajes de la simulación ---
worker.onmessage = (e: MessageEvent<FromSim>) => {
  const m = e.data;
  if (m.type === "snapshot") {
    snap = m;
    booting = false;
    renderer.setSnapshot(m);
    if (!centered) centerOnColony(m);
    updateHud(m);
    if (m.colonists) setColonists(m.colonists);
    if (m.cards) setCards(m.cards);
    needsDraw = true;
  } else if (m.type === "person") {
    onPerson(m);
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
  for (let k = 0; k < s.agents.length; k += AGENT_STRIDE) {
    sx += s.agents[k + A_X];
    sy += s.agents[k + A_Y];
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
  pause: $("pause"), speed: $("speed"), pausedTag: $("paused-tag"), date: $("s-date"),
};
let lastLog = "";
function updateHud(s: Snapshot): void {
  hud.alive.textContent = String(s.alive);
  hud.food.textContent = String(Math.floor(s.stock.food));
  hud.stone.textContent = String(Math.floor(s.stock.stone));
  hud.ore.textContent = String(Math.floor(s.stock.ore));
  hud.perf.textContent = `${s.simMs.toFixed(2)} ms`;
  hud.date.textContent = formatDate(s.tick);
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
function setTool(t: Tool): void {
  tool = t;
  document.querySelectorAll<HTMLButtonElement>("#tools button").forEach((o) => o.classList.toggle("active", o.dataset.tool === t));
  if (t !== "select") setOrderMode(false);
}
document.querySelectorAll<HTMLButtonElement>("#tools button").forEach((b) => b.addEventListener("click", () => setTool(b.dataset.tool as Tool)));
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
  tool: () => (orderMode ? "select" : tool),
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
    else if (tool !== "select") {
      const mark = tool === "dig" ? Mark.Dig : tool === "stair" ? Mark.Stair : Mark.None;
      send({ type: "designate", ...c, z: viewZ, mark });
    }
  },
  changed: () => (needsDraw = true),
  tap: (sx, sy) => onMapTap(sx, sy),
});

// --- Fase 2: colonos, ficha, prioridades, órdenes y cartas ---

let colonists: ColonistSummary[] = [];
let cards: EventCard[] = [];
const seenCards = new Set<number>();
let selected: number | null = null; // id de colono seleccionado
let orderMode = false;

const sheet = new Sheet({
  close: () => select(null),
  order: () => setOrderMode(true),
  draft: (on) => {
    if (selected === null) return;
    send({ type: "draft", agent: selected, on });
    if (!on) toast(`${sheet.name} vuelve a su rutina.`);
  },
  center: () => selected !== null && centerOn(selected),
  priority: (skill, level) => selected !== null && send({ type: "priority", agent: selected, skill, level }),
  openPerson: (person) => openPerson(person),
});

function select(agent: number | null): void {
  selected = agent;
  setOrderMode(false);
  send({ type: "inspect", agent });
  if (agent === null) sheet.close();
  else {
    sheet.open();
    keepVisible(agent);
  }
  updateHint();
  needsDraw = true;
}

function onPerson(m: PersonMsg): void {
  if (m.agent !== selected) return;
  sheet.update(m);
  updateHint();
}

function openPerson(person: number): void {
  const c = colonists.find((k) => k.person === person);
  if (!c) return toast("Esa persona no está en la colonia.");
  closeDialogs();
  setTool("select");
  select(c.agent);
  centerOn(c.agent);
}

function closeDialogs(): void {
  document.querySelectorAll<HTMLDialogElement>("dialog[open]").forEach((d) => d.close());
}

/** Centra la cámara en un colono (cambia de nivel si hace falta). */
function centerOn(agent: number): void {
  const c = colonists.find((k) => k.agent === agent);
  if (!c) return;
  cam.cx = c.x + 0.5;
  cam.cy = c.y + 0.5;
  if (c.z !== viewZ) setZ(c.z);
  else if (sheet.isOpen()) keepVisible(agent);
  needsDraw = true;
}

/** Si la hoja tapa al colono, mueve la cámara para dejarlo en el centro del mapa que queda libre. */
function keepVisible(agent: number): void {
  if (!snap) return;
  const ag = snap.agents;
  let k = 0;
  while (k < ag.length && ag[k + A_ID] !== agent) k += AGENT_STRIDE;
  if (k >= ag.length) return; // en otro nivel
  const r = canvas.getBoundingClientRect();
  const sx = (ag[k + A_X] + 0.5 - cam.cx) * cam.tile + cam.vw / 2 + r.left;
  const sy = (ag[k + A_Y] + 0.5 - cam.cy) * cam.tile + cam.vh / 2 + r.top;
  const sh = sheet.targetRect();
  const hudBottom = $("hud").getBoundingClientRect().bottom;
  const side = sh.left > r.left + 40; // apaisado: la hoja va a la derecha
  if (side) {
    if (sx < sh.left - 30) return;
    const toolsRight = $("tools").getBoundingClientRect().right;
    cam.cx += (sx - (toolsRight + sh.left) / 2) / cam.tile;
  } else {
    if (sy < sh.top - 30 && sy > hudBottom + 20) return;
    cam.cy += (sy - (hudBottom + sh.top) / 2) / cam.tile;
  }
  needsDraw = true;
}

function setOrderMode(on: boolean): void {
  orderMode = on && selected !== null;
  if (orderMode) {
    setTool("select");
    orderMode = true;
    sheet.collapse();
  }
  updateHint();
  needsDraw = true;
}

const hint = { el: $("hint"), text: $("hint-text"), btn: $<HTMLButtonElement>("hint-btn") };
function updateHint(): void {
  if (orderMode) {
    hint.text.textContent = `Toca una casilla marcada para que ${sheet.name || "el colono"} la trabaje ya.`;
    hint.btn.textContent = "Cancelar";
    hint.el.hidden = false;
  } else if (selected !== null && sheet.drafted) {
    hint.text.textContent = `🛡 ${sheet.name} reclutado: toca el mapa para moverlo.`;
    hint.btn.textContent = "Liberar";
    hint.el.hidden = false;
  } else hint.el.hidden = true;
}
hint.btn.addEventListener("click", () => {
  if (orderMode) setOrderMode(false);
  else if (selected !== null) {
    send({ type: "draft", agent: selected, on: false });
    hint.el.hidden = true;
  }
});

/** Colono visible más cercano al punto de pantalla, dentro de un radio cómodo para el dedo. */
function colonistAt(sx: number, sy: number): number | null {
  if (!snap) return null;
  const t = screenToTile(cam, sx, sy);
  const radius = Math.max(0.6, 26 / cam.tile); // ~26 px CSS: tamaño de un dedo
  let best: number | null = null;
  let bestD = radius * radius;
  const ag = snap.agents;
  for (let k = 0; k < ag.length; k += AGENT_STRIDE) {
    const dx = ag[k + A_X] + 0.5 - t.x, dy = ag[k + A_Y] + 0.5 - t.y;
    const d = dx * dx + dy * dy;
    if (d <= bestD) {
      bestD = d;
      best = ag[k + A_ID];
    }
  }
  return best;
}

function onMapTap(sx: number, sy: number): void {
  if (!snap) return;
  const t = screenToTile(cam, sx, sy);
  const x = Math.floor(t.x), y = Math.floor(t.y);
  const inside = x >= 0 && y >= 0 && x < snap.w && y < snap.h;
  const i = y * snap.w + x;
  const pos = (viewZ * snap.h + y) * snap.w + x;
  if (orderMode && selected !== null) {
    if (inside && snap.marks[i]) {
      send({ type: "order", agent: selected, pos });
      toast(`${sheet.name} va para allá.`);
      setOrderMode(false);
    } else toast("Toca una casilla marcada (excavar o escalera).");
    return;
  }
  const hit = colonistAt(sx, sy);
  if (hit !== null && hit !== selected) return select(hit);
  if (selected !== null && sheet.drafted && inside) {
    const tile = snap.tiles[i];
    if (tile === Tile.Open || tile === Tile.Farm || tile === Tile.Stair) {
      send({ type: "move", agent: selected, pos });
      flashTarget = { x, y, until: performance.now() + 600 };
    } else toast("No se puede caminar ahí.");
    return;
  }
  if (hit === null && selected !== null) select(null);
}
/** Partida nueva o importada: se olvida la selección y las cartas vistas. */
function resetPeopleUi(): void {
  if (selected !== null) select(null);
  seenCards.clear();
  colonists = [];
  cards = [];
}
let flashTarget: { x: number; y: number; until: number } | null = null;

// Lista de colonos
const dlgColonists = $<HTMLDialogElement>("dlg-colonists");
const listEl = $("colonist-list");
const pickColonist = (c: ColonistSummary) => {
  dlgColonists.close();
  setTool("select");
  select(c.agent);
  centerOn(c.agent);
};
$("b-colonists").addEventListener("click", () => {
  renderColonistList(listEl, colonists, pickColonist);
  dlgColonists.showModal();
});

// Prioridades
const dlgPrio = $<HTMLDialogElement>("dlg-prio");
const prioEl = $("prio-table");
const drawPrio = () =>
  renderPriorities(
    prioEl,
    colonists,
    (c, skill, level) => send({ type: "priority", agent: c.agent, skill, level }),
    (c) => {
      dlgPrio.close();
      pickColonist(c);
    },
  );
$("b-prio").addEventListener("click", () => {
  drawPrio();
  dlgPrio.showModal();
});

document.querySelectorAll<HTMLDialogElement>("dialog.panel").forEach((d) => {
  d.querySelector(".close")?.addEventListener("click", () => d.close());
  d.addEventListener("click", (e) => e.target === d && d.close()); // tocar fuera cierra
});

// Alerta de crisis
const alertEl = $<HTMLButtonElement>("alert");
alertEl.addEventListener("click", () => {
  const crisis = colonists.filter((c) => c.inBreak && !c.dead);
  if (crisis.length === 1) pickColonist(crisis[0]);
  else $("b-colonists").click();
});

let prioDirtyKey = "";
function setColonists(list: ColonistSummary[]): void {
  colonists = list;
  if (dlgColonists.open) renderColonistList(listEl, colonists, pickColonist);
  // La tabla de prioridades solo se redibuja si cambió quién está (para no pisar toques en curso).
  const key = list.filter((c) => !c.dead).map((c) => `${c.agent}:${c.priorities.join("")}:${c.inBreak}`).join("|");
  if (dlgPrio.open && key !== prioDirtyKey) drawPrio();
  prioDirtyKey = key;
  const crisis = list.filter((c) => c.inBreak && !c.dead);
  alertEl.hidden = crisis.length === 0;
  alertEl.textContent = crisis.length === 1 ? `💢 ${crisis[0].name} está en crisis` : `💢 ${crisis.length} enanos en crisis`;
  if (selected !== null && !list.some((c) => c.agent === selected)) select(null);
}

// Cartas de evento
const dlgCard = $<HTMLDialogElement>("dlg-card");
const cardsBtn = $<HTMLButtonElement>("b-cards");
const cardsBadge = $("cards-badge");
const cardBody = $("card-body");
function setCards(list: EventCard[]): void {
  cards = list;
  cardsBtn.hidden = list.length === 0;
  cardsBadge.textContent = String(list.length);
  const fresh = list.filter((c) => !seenCards.has(c.id));
  for (const c of fresh) seenCards.add(c.id);
  if (fresh.length) {
    toast(`📜 ${fresh[fresh.length - 1].title}`);
    cardsBtn.classList.remove("pulse");
    void cardsBtn.offsetWidth; // reinicia la animación
    cardsBtn.classList.add("pulse");
  }
  if (dlgCard.open) showCard();
}
function showCard(): void {
  const c = cards[0];
  if (!c) return dlgCard.close();
  const person = c.personId !== undefined ? colonists.find((k) => k.person === c.personId) : undefined;
  renderCard(
    cardBody,
    c,
    0,
    cards.length,
    person ? person.name : null,
    (option) => {
      send({ type: "choose", card: c.id, option });
      cards = cards.filter((k) => k.id !== c.id);
      setCards(cards);
      if (cards.length) showCard();
      else dlgCard.close();
    },
    () => person && openPerson(person.person),
  );
}
cardsBtn.addEventListener("click", () => {
  if (!cards.length) return;
  showCard();
  dlgCard.showModal();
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
  resetPeopleUi();
  send({ type: "load", data }, [data]);
  setTimeout(() => send({ type: "save", tag: "auto" }), 500); // guarda la importada como partida actual
});

function newGame(): void {
  centered = false;
  resetPeopleUi();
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
function frame(now: number): void {
  // Anillo de selección, casillas de orden y crisis laten: se redibuja cada cuadro mientras haya algo animado.
  const animated = selected !== null || orderMode || !alertEl.hidden || (flashTarget !== null && flashTarget.until > now);
  if (needsDraw || animated) {
    renderer.draw(cam, selection, { selected, orderMode, time: now });
    if (flashTarget && flashTarget.until > now) drawFlash(flashTarget, now);
    needsDraw = false;
  }
  requestAnimationFrame(frame);
}
/** Marca breve en la casilla de destino de un colono reclutado. */
function drawFlash(f: { x: number; y: number; until: number }, now: number): void {
  const ctx = renderer.ctx;
  const ts = cam.tile;
  const px = (f.x - cam.cx) * ts + cam.vw / 2, py = (f.y - cam.cy) * ts + cam.vh / 2;
  ctx.globalAlpha = Math.max(0, (f.until - now) / 600);
  ctx.strokeStyle = "#d8574a";
  ctx.lineWidth = 3;
  ctx.strokeRect(px + 2, py + 2, ts - 4, ts - 4);
  ctx.globalAlpha = 1;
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
(window as unknown as { juego: () => unknown }).juego = () => ({ snapshot: snap, camera: { ...cam }, tool, viewZ, selected, colonists, cards });

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("./sw.js").catch((err) => console.warn("Service worker", err));
}
