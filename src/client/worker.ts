/**
 * Web Worker de la simulación: tick fijo (10 Hz a 1x), órdenes del jugador y fotos del nivel visible.
 * El hilo principal solo dibuja las fotos (Snapshot) y manda órdenes (ToSim).
 */
import { Sim } from "../core/sim";
import { Mark } from "../core/map";
import { Activity } from "../core/agents";
import * as systems from "../core/systems";
import { saveSim, loadSim } from "../core/save";
import { SKILLS, SKILL_LABEL, type PersonCard } from "../core/people/api";
import {
  BASE_TPS, AGENT_STRIDE, MOOD_UNKNOWN, FLAG_DRAFTED, FLAG_BREAK,
  type FromSim, type Snapshot, type ToSim, type ColonistSummary,
} from "../core/protocol";

/**
 * Funciones opcionales de los sistemas (fase 2). Se buscan en tiempo de ejecución para que la
 * pantalla funcione aunque el módulo todavía no las exporte.
 */
const sys = systems as unknown as {
  registerSystems: typeof systems.registerSystems;
  prioritiesOf?: (sim: Sim, agent: number) => number[];
  isDrafted?: (sim: Sim, agent: number) => boolean;
  currentTaskLabel?: (sim: Sim, agent: number) => string;
};

// Tipos mínimos del ámbito del worker (tsconfig usa la librería DOM, no "webworker").
const scope = self as unknown as {
  postMessage(msg: unknown, transfer: Transferable[]): void;
  onmessage: ((e: MessageEvent<ToSim>) => void) | null;
};

const SNAPSHOT_MS = 100; // ~10 fotos por segundo
const SUMMARY_MS = 500; // lista de colonos, cartas y ficha abierta: ~2 por segundo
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
let lastSummary = 0;
let inspected: number | null = null;
let lastPerson = 0;
/** Prioridades recordadas aquí solo mientras los sistemas no exporten prioritiesOf. */
const fallbackPrio = new Map<number, number[]>();

function post(msg: FromSim, transfer: Transferable[] = []): void {
  scope.postMessage(msg, transfer);
}

function start(s: Sim): void {
  sim = s;
  sys.registerSystems(s);
  inspected = null;
  fallbackPrio.clear();
  lastSummary = 0;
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
  const ag = new Int16Array(k * AGENT_STRIDE);
  k = 0;
  for (let i = 0; i < a.count; i++) {
    if (a.tier[i] === 0) continue;
    const p = a.pos[i];
    if (p < lo || p >= hi) continue;
    const person = a.nameId[i];
    const mood = moodOf(person);
    ag[k++] = m.xOf(p);
    ag[k++] = m.yOf(p);
    ag[k++] = a.activity[i];
    ag[k++] = a.hunger[i];
    ag[k++] = i;
    ag[k++] = person;
    ag[k++] = mood === null ? MOOD_UNKNOWN : mood;
    ag[k++] = (drafted(i) ? FLAG_DRAFTED : 0) | (inBreak(person) ? FLAG_BREAK : 0);
  }
  const now = performance.now();
  const withSummary = now - lastSummary >= SUMMARY_MS;
  if (withSummary) lastSummary = now;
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
    colonists: withSummary ? colonists() : undefined,
    cards: withSummary ? sim.cards.map((c) => ({ ...c, options: c.options.slice() })) : undefined,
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
  if (sim && inspected !== null && now - lastPerson >= SUMMARY_MS) sendPerson();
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
      sim?.apply({ type: "designate", x0: msg.x0, y0: msg.y0, x1: msg.x1, y1: msg.y1, z: msg.z, mark: msg.mark as Mark });
      snapshotSoon();
      break;
    case "farm":
      sim?.apply({ type: "farm", x0: msg.x0, y0: msg.y0, x1: msg.x1, y1: msg.y1, z: msg.z });
      snapshotSoon();
      break;
    case "priority":
      if (!sim || !validAgent(msg.agent) || msg.skill < 0 || msg.skill >= SKILLS.length) break;
      sim.apply({ type: "priority", agent: msg.agent, skill: msg.skill | 0, level: Math.max(0, Math.min(4, msg.level | 0)) });
      if (!sys.prioritiesOf) {
        const p = fallbackPrio.get(msg.agent) ?? SKILLS.map(() => 3);
        p[msg.skill] = Math.max(0, Math.min(4, msg.level | 0));
        fallbackPrio.set(msg.agent, p);
      }
      afterCommand();
      break;
    case "order":
      if (!sim || !validAgent(msg.agent) || !validPos(msg.pos)) break;
      sim.apply({ type: "order", agent: msg.agent, pos: msg.pos });
      afterCommand();
      break;
    case "draft":
      if (!sim || !validAgent(msg.agent)) break;
      sim.apply({ type: "draft", agent: msg.agent, on: !!msg.on });
      afterCommand();
      break;
    case "move":
      if (!sim || !validAgent(msg.agent) || !validPos(msg.pos)) break;
      sim.apply({ type: "move", agent: msg.agent, pos: msg.pos });
      afterCommand();
      break;
    case "choose":
      if (!sim || !sim.cards.some((c) => c.id === msg.card)) break;
      sim.apply({ type: "choose", card: msg.card, option: msg.option | 0 });
      afterCommand();
      break;
    case "inspect":
      inspected = sim && msg.agent !== null && validAgent(msg.agent) ? msg.agent : null;
      if (inspected !== null) sendPerson();
      break;
  }
};

// --- Fase 2: personas, prioridades y fichas ---

function validAgent(agent: number): boolean {
  return !!sim && Number.isInteger(agent) && agent >= 0 && agent < sim.agents.count && sim.agents.tier[agent] !== 0;
}
function validPos(pos: number): boolean {
  return !!sim && Number.isInteger(pos) && pos >= 0 && pos < sim.map.size;
}

/** Tras una orden: foto, lista y ficha al momento, para que la pantalla responda sin esperar. */
function afterCommand(): void {
  lastSummary = 0;
  snapshotSoon();
  if (inspected !== null) sendPerson();
}

function moodOf(person: number): number | null {
  if (!sim?.people) return null;
  try {
    return Math.round(sim.people.mood(person));
  } catch {
    return null;
  }
}
function inBreak(person: number): boolean {
  if (!sim?.people) return false;
  try {
    return sim.people.inBreak(person);
  } catch {
    return false;
  }
}
function drafted(agent: number): boolean {
  try {
    return sys.isDrafted ? sys.isDrafted(sim!, agent) : false;
  } catch {
    return false;
  }
}
function priorities(agent: number): number[] {
  try {
    if (sys.prioritiesOf) return sys.prioritiesOf(sim!, agent).slice(0, SKILLS.length);
  } catch {
    /* se usa el respaldo */
  }
  return (fallbackPrio.get(agent) ?? SKILLS.map(() => 3)).slice();
}

const ACTIVITY_LABEL: Record<number, string> = {
  [Activity.Idle]: "Sin hacer nada",
  [Activity.Walking]: "Caminando",
  [Activity.Working]: "Trabajando",
  [Activity.Eating]: "Comiendo",
  [Activity.Sleeping]: "Durmiendo",
  [Activity.Dead]: "Muerto",
};
function taskOf(agent: number): string {
  const a = sim!.agents;
  if (a.activity[agent] === Activity.Dead) return ACTIVITY_LABEL[Activity.Dead];
  try {
    if (sys.currentTaskLabel) return sys.currentTaskLabel(sim!, agent);
  } catch {
    /* se usa la actividad */
  }
  return ACTIVITY_LABEL[a.activity[agent]] ?? "—";
}

function colonists(): ColonistSummary[] {
  const s = sim!;
  const a = s.agents;
  const m = s.map;
  const out: ColonistSummary[] = [];
  for (let i = 0; i < a.count; i++) {
    if (a.tier[i] !== 1) continue; // solo colonos con detalle completo (N0)
    const person = a.nameId[i];
    const p = a.pos[i];
    out.push({
      agent: i,
      person,
      name: s.names[person] ?? `Colono ${i}`,
      mood: moodOf(person),
      task: taskOf(i),
      drafted: drafted(i),
      inBreak: inBreak(person),
      dead: a.activity[i] === Activity.Dead,
      x: m.xOf(p),
      y: m.yOf(p),
      z: m.zOf(p),
      priorities: priorities(i),
    });
  }
  return out;
}

/** Ficha mínima cuando el módulo de personas todavía no está instalado. */
function minimalCard(agent: number): PersonCard {
  const s = sim!;
  const a = s.agents;
  const person = a.nameId[agent];
  const pct = (v: number) => Math.round(100 - (v * 100) / 255);
  return {
    id: person,
    name: s.names[person] ?? `Colono ${agent}`,
    age: 0,
    mood: 0,
    moodLabel: "Sin datos",
    stress: 0,
    reasons: [],
    breakState: null,
    traits: [],
    values: [],
    likes: [],
    fears: [],
    skills: SKILLS.map((k) => ({ skill: k, label: SKILL_LABEL[k], level: 0, passion: 0 as const })),
    needs: [
      { label: "Comida", value: pct(a.hunger[agent]) },
      { label: "Descanso", value: pct(a.fatigue[agent]) },
    ],
    relations: [],
    memories: [],
    lifeGoal: "",
  };
}

function sendPerson(): void {
  lastPerson = performance.now();
  if (!sim || inspected === null) return;
  if (!validAgent(inspected)) {
    inspected = null;
    return;
  }
  const agent = inspected;
  let card: PersonCard;
  try {
    card = sim.people ? sim.people.card(sim.agents.nameId[agent]) : minimalCard(agent);
  } catch {
    card = minimalCard(agent);
  }
  post({ type: "person", agent, card, priorities: priorities(agent), drafted: drafted(agent), task: taskOf(agent) });
}

/** Respuesta inmediata a una orden del jugador (sin esperar al próximo ciclo). */
function snapshotSoon(): void {
  dirty = true;
  lastSnap = 0;
  snapshot();
}
