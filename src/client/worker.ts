/**
 * Web Worker de la simulación: tick fijo (10 Hz a 1x), órdenes del jugador y fotos del nivel visible.
 * El hilo principal solo dibuja las fotos (Snapshot) y manda órdenes (ToSim).
 */
import { Sim } from "../core/sim";
import { Mark } from "../core/map";
import { registerSystems } from "../core/systems";
import { saveSim, loadSim } from "../core/save";
import { BASE_TPS, type FromSim, type Snapshot, type ToSim } from "../core/protocol";

// Tipos mínimos del ámbito del worker (tsconfig usa la librería DOM, no "webworker").
const scope = self as unknown as {
  postMessage(msg: unknown, transfer: Transferable[]): void;
  onmessage: ((e: MessageEvent<ToSim>) => void) | null;
};

const SNAPSHOT_MS = 100; // ~10 fotos por segundo
const MAX_CATCHUP = 8; // ticks máximos por vuelta del bucle (evita la "espiral de la muerte")
const LOOP_MS = 20;

let sim: Sim | null = null;
let paused = false;
let tps = BASE_TPS;
let viewZ = 0;
let acc = 0;
let last = performance.now();
let lastSnap = 0;
let dirty = true;
let simMs = 0; // media móvil del costo de un tick

function post(msg: FromSim, transfer: Transferable[] = []): void {
  scope.postMessage(msg, transfer);
}

function start(s: Sim): void {
  sim = s;
  registerSystems(s);
  viewZ = Math.min(viewZ, s.map.d - 1);
  acc = 0;
  last = performance.now();
  dirty = true;
  snapshot();
}

function levelCopy(z: number, src: Uint8Array): Uint8Array {
  const m = sim!.map;
  if (z < 0 || z >= m.d) return new Uint8Array(0);
  const n = m.w * m.h;
  return src.slice(z * n, (z + 1) * n);
}

function snapshot(): void {
  if (!sim) return;
  const m = sim.map;
  const a = sim.agents;
  const z = viewZ;
  const n = m.w * m.h;
  const lo = z * n;
  const hi = lo + n;
  let k = 0;
  for (let i = 0; i < a.count; i++) if (a.tier[i] !== 0 && a.pos[i] >= lo && a.pos[i] < hi) k++;
  const ag = new Int16Array(k * 4);
  k = 0;
  for (let i = 0; i < a.count; i++) {
    if (a.tier[i] === 0) continue;
    const p = a.pos[i];
    if (p < lo || p >= hi) continue;
    ag[k++] = m.xOf(p);
    ag[k++] = m.yOf(p);
    ag[k++] = a.activity[i];
    ag[k++] = a.hunger[i];
  }
  const snap: Snapshot = {
    type: "snapshot",
    tick: sim.tick,
    w: m.w,
    h: m.h,
    d: m.d,
    z,
    tiles: levelCopy(z, m.tiles),
    marks: levelCopy(z, m.marks),
    above: levelCopy(z - 1, m.tiles),
    below: levelCopy(z + 1, m.tiles),
    agents: ag,
    alive: a.alive,
    stock: { ...sim.stock },
    log: sim.log.slice(),
    simMs,
    paused,
    ticksPerSecond: tps,
  };
  post(snap, [snap.tiles.buffer, snap.marks.buffer, snap.above.buffer, snap.below.buffer, snap.agents.buffer]);
  dirty = false;
  lastSnap = performance.now();
}

function loop(): void {
  const now = performance.now();
  const dt = now - last;
  last = now;
  if (sim && !paused) {
    acc += (dt * tps) / 1000;
    let n = Math.floor(acc);
    if (n > MAX_CATCHUP) {
      n = MAX_CATCHUP;
      acc = 0; // si no da abasto, se descarta el atraso en vez de acumularlo
    } else acc -= n;
    if (n > 0) {
      const t0 = performance.now();
      for (let i = 0; i < n; i++) sim.step();
      const per = (performance.now() - t0) / n;
      simMs = simMs === 0 ? per : simMs * 0.9 + per * 0.1;
      dirty = true;
    }
  }
  if (sim && (dirty || now - lastSnap > 1000) && now - lastSnap >= SNAPSHOT_MS) snapshot();
}
setInterval(loop, LOOP_MS);

scope.onmessage = (e: MessageEvent<ToSim>) => {
  const msg = e.data;
  switch (msg.type) {
    case "new":
      viewZ = 0;
      start(new Sim({ w: 128, h: 128, d: 10, colonists: 7, seed: msg.seed >>> 0 }));
      break;
    case "load":
      try {
        start(loadSim(msg.data));
      } catch (err) {
        post({ type: "error", message: err instanceof Error ? err.message : String(err) });
      }
      break;
    case "save":
      if (sim) {
        const data = saveSim(sim);
        post({ type: "saved", data, tag: msg.tag }, [data]);
      }
      break;
    case "pause":
      paused = msg.paused;
      last = performance.now();
      acc = 0;
      dirty = true;
      break;
    case "speed":
      tps = Math.max(1, Math.min(BASE_TPS * 8, msg.ticksPerSecond));
      dirty = true;
      break;
    case "view":
      if (sim) viewZ = Math.max(0, Math.min(sim.map.d - 1, msg.z | 0));
      snapshotSoon();
      break;
    case "designate":
      sim?.designate(msg.x0, msg.y0, msg.x1, msg.y1, msg.z, msg.mark as Mark);
      snapshotSoon();
      break;
    case "farm":
      if (sim) {
        let planted = 0;
        for (let y = Math.min(msg.y0, msg.y1); y <= Math.max(msg.y0, msg.y1); y++)
          for (let x = Math.min(msg.x0, msg.x1); x <= Math.max(msg.x0, msg.x1); x++) if (sim.buildFarm(x, y, msg.z)) planted++;
        if (planted === 0) sim.say("No se pudo plantar: hace falta suelo libre y piedra.");
      }
      snapshotSoon();
      break;
  }
};

/** Respuesta inmediata a una orden del jugador (sin esperar al próximo ciclo). */
function snapshotSoon(): void {
  dirty = true;
  lastSnap = 0;
  snapshot();
}
