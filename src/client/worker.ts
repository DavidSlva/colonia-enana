/**
 * Web Worker de la simulación: tick fijo (10 Hz a 1x), órdenes del jugador y fotos del nivel visible.
 * El hilo principal solo dibuja las fotos (Snapshot) y manda órdenes (ToSim).
 */
import { Sim, type SimEvent } from "../core/sim";
import { Mark, Tile } from "../core/map";
import { Activity } from "../core/agents";
import { saveSim, loadSim } from "../core/save";
import { People } from "../core/people";
import { formatDate, dateOf, TICKS_PER_DAY } from "../core/calendar";
import { SKILLS, SKILL_LABEL, type PersonCard, type EventCard } from "../core/people/api";
import { DEFAULT_AUTOPAUSE, decidePause, type AutoPauseSettings } from "../core/autopause";
import {
  eventsOf, goalsView, hitosView, chronicleOf, colonyMetrics, METAS, storiesOf, beliefOf, traditionView, pantheonView, loreOf,
} from "../core/events";
import {
  registerSystems, prioritiesOf, isDrafted, currentTaskLabel, unreachableLevels, foodLowForHunt, Beast, systemsState, JOB_FORAGE,
  stoneAgeOf, SPECIES, NUM_SPECIES, tuning, winterOutlookOf,
} from "../core/systems";
import {
  BASE_TPS, AGENT_STRIDE, MOOD_UNKNOWN, FLAG_DRAFTED, FLAG_BREAK, FLAG_CHILD, FLAG_ELDER, FAST_FORWARD_X, FAST_FORWARD_MAX_TICKS,
  FA_DANGEROUS, FA_HUNTED, FA_YOUNG, FA_STALK, FA_FLEE, FA_MARKED, FA_DEFENSE, FA_LEAVING,
  type FromSim, type Snapshot, type ToSim, type ColonistSummary, type GameEvent, type SlowInfo, type StoneInfo,
  type UICard, type GrowthInfo, type ChronicleLine, type WorldMsg, type ClanMembers,
} from "../core/protocol";
import { gravesOf, graveOf, deathEntries } from "./graves";
import {
  newWorldChoice, generateWorld, evaluateSite, siteAt, canSettle, worldOf, worldViewOf, evaluateCellOf, type World, type WorldView,
} from "../core/world";
import { surnameOf } from "../core/people/life";
import { MATERIAL_DEFS } from "../core/materials";
import { climateOf, pctOfPermille } from "../core/systems/clima";
import { spoilageOf } from "../core/systems/lugar";
import { FARM_WATER_RADIUS, FARM_YIELD, FARM_PERIOD, FUNGUS_FOOD, FUNGUS_FOOD_FROZEN, FUEL_PER_DIG } from "../core/systems/tuning";
import { waterNear, farmTilePct } from "../core/systems/farms";
import { waterMask } from "./farm-water";
import { SEASONS } from "../core/calendar";
import { TILE_INFO } from "../core/map";
import { Geology } from "../core/world";
import type { PathFinder } from "../core/path";
import type { PlacePressure, TileMsg, DeepInfo, DangerInfo, VisitorCamp } from "../core/protocol";
import { relacionLabel } from "../content/mundo";
import type { Command } from "../core/sim";
import type { EraView } from "../core/saber/api";
import type { SaberData, Candidate, PersonMsg } from "../core/protocol";
import { saberApi, erasApi } from "./saber-bridge";
import { rankCandidates, lineCandidates, mergeCandidates, type CandidateInput } from "./saber-ui";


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
/** Buscador de caminos de la partida (el de los sistemas): para saber qué cavernas ya alcanza la colonia (MAPA-05). */
let pf: PathFinder | null = null;
/** La partida siempre abre en pausa (EXP-01): la pantalla muestra el resumen o la carta de llegada. */
let paused = true;
let tps = BASE_TPS;
let viewZ = 0;
let acc = 0;
let last = performance.now();
let lastSnap = 0;
let dirty = true;
let simMs = 0; // media móvil del costo de un tick
let lastSummary = -Infinity;
let inspected: number | null = null;
let lastPerson = 0;
let autoSettings: AutoPauseSettings = { ...DEFAULT_AUTOPAUSE };
/** Id de la última carta ya vista por la pausa automática. */
let lastCardId = 0;
/** Pausa automática pendiente de avisar en la próxima foto. */
let autoPause: Snapshot["autoPause"] = undefined;
/** Máximo de excavaciones por foto (a 8× con cientos de colonos serían demasiadas). */
const MAX_DIG_EVENTS = 48;
/**
 * ⏩ "Hasta que pase algo" (EXP-05): tick de inicio y lo que había al empezar cada pasada, para detectar novedades.
 * null = apagado.
 */
let ff: { start: number; injured: number; unreach: number; foodLow: boolean } | null = null;
/** Encargos e hitos cumplidos ya avisados a la pantalla. */
let doneSeen = 0;
/** Colono → tick desde el que no hace nada (para "sin nada que hacer por más de medio día"). */
const idleSince = new Map<number, number>();
const IDLE_PENDING_TICKS = 600, UNREACH_PENDING_TICKS = 600;

function post(msg: FromSim, transfer: Transferable[] = []): void {
  scope.postMessage(msg, transfer);
}

/**
 * Adopta una simulación. Los sistemas se instalan antes de adoptarla: si la partida cargada está dañada
 * (registerSystems lanza al restaurar un bloque), se conserva la partida actual (AUD2 #4).
 */
function start(s: Sim): void {
  const p = registerSystems(s);
  sim = s;
  pf = p;
  cavernReps = null;
  farmWaterKey = "";
  ff = null;
  idleSince.clear();
  doneSeen = eventsOf(s)?.state.done.length ?? 0;
  inspected = null;
  deaths.clear();
  s.events.length = 0;
  lastCardId = s.cards.reduce((m, c) => Math.max(m, c.id), 0);
  lifeCache = null;
  lastMatsKey = "";
  lastMats = null;
  autoPause = undefined;
  lastSummary = -Infinity;
  lastSaberKey = "";
  lastEraKey = "";
  viewZ = Math.min(viewZ, s.map.d - 1);
  acc = 0;
  last = performance.now();
  dirty = true;
  snapshot();
}

/** Nivel y versión del mapa de los últimos materiales enviados (MAPA-01), y una copia de ellos. */
let lastMatsKey = "";
let lastMats: Uint8Array | null = null;

/** ¿Los materiales del nivel z siguen siendo los últimos enviados? */
function sameLevelMats(z: number, prev: Uint8Array): boolean {
  const m = sim!.map;
  const n = m.w * m.h;
  if (prev.length !== n) return false;
  const src = m.mats;
  for (let i = 0, j = z * n; i < n; i++, j++) if (src[j] !== prev[i]) return false;
  return true;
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
    const st = stageOf(person);
    ag[k++] = (drafted(i) ? FLAG_DRAFTED : 0) | (inBreak(person) ? FLAG_BREAK : 0) | (st === 0 ? FLAG_CHILD : st === 2 ? FLAG_ELDER : 0);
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
    cards: withSummary ? sim.cards.map(uiCard) : undefined,
    events: drainEvents(),
    seed: sim.seed,
    world: withSummary ? worldPick() : undefined,
    hungry: countHungry(),
    autoPause,
    fastForward: ff !== null,
    slow: withSummary ? slowInfo() : undefined,
    goalsDone: goalsDone(),
    forage: forageAt(z),
    fauna: faunaAt(z),
    hearths: hearthsAt(z),
  };
  if (withSummary) addSaberEra(snap);
  autoPause = undefined;
  // MAPA-01: materiales del nivel visible. Al cambiar el mapa se comparan con los últimos enviados y solo viajan si
  // cambió alguno (auditoría fase 4, P3 #12: excavar no cambia materiales; talar sí podría).
  const matsKey = `${z}|${m.version}`;
  if (matsKey !== lastMatsKey) {
    const sameLevel = lastMatsKey.startsWith(`${z}|`) && lastMats !== null;
    lastMatsKey = matsKey;
    if (!sameLevel || !sameLevelMats(z, lastMats!)) {
      snap.mats = levelCopy(z, m.mats);
      lastMats = snap.mats.slice();
    }
  }
  // LUGAR-01: dónde rinde entero un huerto, solo con 🌱 elegida y donde la falta de agua importa.
  const wantWater = farmWaterOn && climateOf(sim).dryFarmPct < 100;
  const fwKey = wantWater ? `${z}|${m.version}` : "-";
  if (fwKey !== farmWaterKey) {
    farmWaterKey = fwKey;
    snap.farmWater = wantWater ? farmWaterMask(z) : new Uint8Array(0);
  }
  post(snap, [
    snap.tiles.buffer, snap.marks.buffer, snap.above.buffer, snap.below.buffer, snap.agents.buffer, snap.forage!.buffer,
    snap.fauna!.buffer, snap.hearths!.buffer, ...(snap.mats ? [snap.mats.buffer] : []), ...(snap.farmWater ? [snap.farmWater.buffer] : []),
  ]);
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
      let done = 0;
      while (done < n) {
        done++;
        if (stepAndCheck()) break; // pausa automática: se detiene justo en este tick
      }
      const per = (performance.now() - t0) / done;
      simMs = simMs === 0 ? per : simMs * 0.9 + per * 0.1;
      dirty = true;
    }
  }
  if (sim && (dirty || now - lastSnap > 1000) && now - lastSnap >= SNAPSHOT_MS) snapshot();
  if (sim && inspected !== null && now - lastPerson >= SUMMARY_MS) sendPerson();
}
setInterval(loop, LOOP_MS);

/** Un tick y la pausa automática (EXP-03). Devuelve true si la simulación quedó en pausa. */
function stepAndCheck(): boolean {
  const s = sim!;
  const e0 = s.events.length;
  s.step();
  const fresh = s.events.length >= e0 ? s.events.slice(e0) : s.events.slice();
  let newCards: EventCard[] | null = null;
  for (const c of s.cards)
    if (c.id > lastCardId) {
      (newCards ??= []).push(c);
      lastCardId = c.id;
    }
  if (ff && fastForwardCheck(newCards, fresh)) return true;
  if (!newCards && !fresh.some((e) => e.type === "death" || e.type === "crisis")) return false;
  for (const e of fresh) if (e.type === "death" && !deaths.has(e.agent)) deaths.set(e.agent, { cause: e.cause, tick: s.tick });
  if (s.agents.alive <= 0) {
    // Fin de un capítulo: no queda nadie. Se pausa y la pantalla muestra la carta de cierre.
    autoPause = { pause: true, reason: "Fin de un capítulo", openCard: null, slowDown: false };
    paused = true;
    acc = 0;
    lastSummary = -Infinity;
    dirty = true;
    lastSnap = 0;
    return true;
  }
  const d = decidePause(newCards ?? [], fresh, autoSettings, (a) => s.names[s.agents.nameId[a]] ?? "Un colono", (p) => s.names[p] ?? "Un colono");
  if (!d) return false;
  if (d.slowDown && tps >= BASE_TPS * 4) tps = BASE_TPS;
  if (d.pause || d.slowDown) ff = null;
  const card = d.openCard !== null ? s.cards.find((c) => c.id === d.openCard) : undefined;
  autoPause = { ...d, card: card ? uiCard(card) : undefined };
  if (d.pause) {
    paused = true;
    acc = 0;
  }
  lastSummary = -Infinity; // lista y cartas al día en la próxima foto
  dirty = true;
  lastSnap = 0;
  return d.pause;
}

function countHungry(): number {
  const a = sim!.agents;
  let n = 0;
  for (let i = 0; i < a.count; i++) if (a.tier[i] !== 0 && a.activity[i] !== Activity.Dead && a.hunger[i] >= HUNGER_CRITICAL) n++;
  return n;
}

/** Vacía los hechos de la simulación y les pone posición y nombre para la pantalla. */
function drainEvents(): GameEvent[] {
  const s = sim!;
  if (!s.events.length) return [];
  const list: SimEvent[] = s.events.splice(0);
  const m = s.map;
  const a = s.agents;
  const out: GameEvent[] = [];
  let digs = 0;
  const agentOf = (person: number) => {
    for (let i = 0; i < a.count; i++) if (a.tier[i] !== 0 && a.nameId[i] === person) return i;
    return -1;
  };
  const at = (i: number) => (i < 0 ? { x: 0, y: 0, z: 0 } : { x: m.xOf(a.pos[i]), y: m.yOf(a.pos[i]), z: m.zOf(a.pos[i]) });
  for (let k = list.length - 1; k >= 0; k--) {
    const e = list[k];
    switch (e.type) {
      case "dig":
        if (digs++ >= MAX_DIG_EVENTS && e.tile !== Tile.Ore) break;
        out.push({ type: "dig", x: m.xOf(e.pos), y: m.yOf(e.pos), z: m.zOf(e.pos), tile: e.tile, ore: e.tile === Tile.Ore });
        break;
      case "levelup":
        out.push({ type: "levelup", ...at(agentOf(e.person)), name: s.names[e.person] ?? "Alguien", skill: SKILL_LABEL[SKILLS[e.skill]] ?? "", level: e.level });
        break;
      case "crisis":
        out.push({ type: "crisis", ...at(agentOf(e.person)), name: s.names[e.person] ?? "Alguien", kind: e.label });
        break;
      case "crisis.end":
        out.push({ type: "crisis.end", ...at(agentOf(e.person)), name: s.names[e.person] ?? "Alguien" });
        break;
      case "death":
        if (!deaths.has(e.agent)) deaths.set(e.agent, { cause: e.cause, tick: s.tick });
        out.push({ type: "death", ...at(e.agent), name: s.names[a.nameId[e.agent]] ?? "Un colono", cause: e.cause });
        break;
      case "birth": {
        const parents = [e.mother, e.father].filter((p) => p >= 0).map((p) => s.names[p] ?? "?").join(" y ");
        out.push({ type: "birth", ...at(e.agent), name: s.names[e.person] ?? "Un niño", parents, gen: e.gen });
        break;
      }
    }
  }
  return out.reverse();
}

scope.onmessage = (e: MessageEvent<ToSim>) => {
  const msg = e.data;
  switch (msg.type) {
    case "new": {
      viewZ = 0;
      paused = true;
      // MUNDO-01: el lugar elegido en la pantalla del mundo. El mundo se instala solo desde sim.site.worldSeed.
      const pick = msg.world;
      let site;
      if (pick && Number.isInteger(pick.x) && Number.isInteger(pick.y)) {
        const w = choice && choice.seed === pick.seed >>> 0 ? choice : generateWorld(pick.seed >>> 0);
        if (canSettle(w, pick.x, pick.y)) site = siteAt(w, pick.x, pick.y);
      }
      choice = null;
      start(new Sim({ w: 128, h: 128, d: 10, colonists: FOUNDERS, seed: msg.seed >>> 0, site }));
      break;
    }
    case "world": {
      // Pantalla de elegir lugar: el mundo se genera aquí (15–30 ms) y viaja como vista compacta.
      const c = newWorldChoice(msg.seed >>> 0);
      choice = c.world;
      postWorld({
        type: "world",
        purpose: "choose",
        view: c.view,
        suggestions: c.suggestions.map((g) => ({ ...g, eval: evaluateSite(c.world, g.x, g.y) })),
      });
      break;
    }
    case "site": {
      const w: World | undefined = choice ?? (sim ? worldOf(sim)?.world : undefined);
      if (!w || !Number.isInteger(msg.x) || !Number.isInteger(msg.y) || msg.x < 0 || msg.y < 0 || msg.x >= w.w || msg.y >= w.h) break;
      post({ type: "site", eval: evaluateSite(w, msg.x, msg.y) });
      break;
    }
    case "load":
      try {
        const loaded = loadSim(msg.data);
        paused = true;
        start(loaded);
        post({ type: "loaded", tag: msg.tag });
      } catch (err) {
        // La partida en curso (si hay) sigue intacta: start no la reemplaza si algo falla.
        post({ type: "error", message: err instanceof Error ? err.message : String(err), tag: msg.tag });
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
      // Pausar (a mano, por el aviso de comida o al ir a segundo plano) termina el ⏩: al seguir, va a 1×.
      if (paused && ff) {
        ff = null;
        tps = BASE_TPS;
        lastSnap = 0;
      }
      last = performance.now();
      acc = 0;
      dirty = true;
      break;
    case "autopause":
      autoSettings = { ...DEFAULT_AUTOPAUSE, ...msg.settings };
      break;
    case "speed":
      tps = Math.max(1, Math.min(BASE_TPS * FAST_FORWARD_X, msg.ticksPerSecond));
      ff = null;
      dirty = true;
      break;
    case "fastforward":
      if (!sim) break;
      if (msg.on) {
        ff = fastForwardBase();
        tps = BASE_TPS * FAST_FORWARD_X;
        paused = false;
        last = performance.now();
        acc = 0;
      } else if (ff) {
        ff = null;
        tps = BASE_TPS;
      }
      dirty = true;
      lastSnap = 0;
      break;
    case "query":
      if (!sim) break;
      if (msg.what === "hitos") post({ type: "hitos", list: hitosView(sim) });
      else if (msg.what === "tradition") post({ type: "tradition", ...traditionView(sim) });
      else if (msg.what === "pantheon") post({ type: "pantheon", ...pantheonView(sim) });
      else if (msg.what === "graves") post({ type: "graves", list: gravesOf(sim) });
      else if (msg.what === "world") {
        const mod = worldOf(sim);
        if (!mod) post({ type: "world", purpose: "game", view: null, suggestions: [] });
        else
          postWorld({
            type: "world", purpose: "game", view: worldViewOf(sim), suggestions: [], colony: evaluateCellOf(sim, mod.x, mod.y),
            members: clanMembers(), tick: sim.tick,
          });
      }
      else if (msg.what === "tile") {
        const t = tileInfo(msg.x, msg.y, msg.z);
        if (t) post(t);
      } else if (msg.what === "grave") {
        const g = graveOf(sim, msg.person);
        if (g) post(g);
      } else if (msg.what === "candidates") {
        if (typeof msg.line === "string") post({ type: "candidates", line: msg.line, list: candidatesFor(msg.line) });
      } else {
        const names = sim.names;
        const entries: ChronicleLine[] = chronicleOf(sim).map((c) => ({ tick: c.t, text: c.x, importance: c.i, names: c.p.map((p) => names[p] ?? "").filter(Boolean) }));
        // Los nacimientos no pasan por la crónica del núcleo: se arman aquí con el linaje (F3-VIDA-04).
        entries.push(...birthEntries());
        // Las muertes tampoco: salen del registro de difuntos, con su causa de fondo (REV3-03).
        entries.push(...deathEntries(sim));
        entries.sort((x, y) => x.tick - y.tick);
        post({ type: "chronicle", entries: entries.slice(-120).reverse() });
      }
      break;
    case "discard_goal":
      if (!sim || typeof msg.goal !== "string" || !goalsView(sim).some((g) => g.id === msg.goal)) break;
      sim.apply({ type: "discard_goal", goal: msg.goal });
      afterCommand();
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
    case "read_card":
      // Solo cartas informativas sin leer: no se llena el registro de órdenes con lecturas repetidas.
      if (!sim || !sim.cards.some((c) => c.id === msg.card && c.options.length === 0 && !c.read)) break;
      sim.apply({ type: "read_card", card: msg.card });
      afterCommand();
      break;
    case "hunt":
      if (!sim || !Number.isInteger(msg.animal) || msg.animal < 0) break;
      sim.apply({ type: "hunt", animal: msg.animal, on: !!msg.on });
      afterCommand();
      break;
    case "hunt_species":
      if (!sim || !Number.isInteger(msg.species) || msg.species < 0 || msg.species >= NUM_SPECIES) break;
      sim.apply({ type: "hunt_species", species: msg.species, level: Math.max(0, Math.min(2, msg.level | 0)) });
      afterCommand();
      break;
    case "hearth":
      if (!sim || ![msg.x, msg.y, msg.z].every(Number.isInteger) || !sim.map.inBounds(msg.x, msg.y, msg.z)) break;
      sim.apply({ type: "hearth", x: msg.x, y: msg.y, z: msg.z, remove: !!msg.remove });
      afterCommand();
      break;
    case "inquiry_assign": {
      // Fase 5 (contrato src/core/saber/api.ts): asignar un enano a una línea (−1 = nadie). La valida el saber.
      if (!sim || !saberApi(sim) || typeof msg.line !== "string" || !Number.isInteger(msg.agent) || (msg.agent !== -1 && !validAgent(msg.agent))) break;
      sim.apply({ type: "inquiry_assign", line: msg.line, agent: msg.agent } as unknown as Command);
      lastSaberKey = "";
      afterCommand();
      break;
    }
    case "inquiry_teach": {
      if (!sim || !saberApi(sim) || typeof msg.saber !== "string" || !validAgent(msg.teacher) || !validAgent(msg.learner) || msg.teacher === msg.learner) break;
      sim.apply({ type: "inquiry_teach", saber: msg.saber, teacher: msg.teacher, learner: msg.learner } as unknown as Command);
      lastSaberKey = "";
      afterCommand();
      break;
    }
    case "farmwater":
      farmWaterOn = !!msg.on;
      snapshotSoon();
      break;
    case "inspect":
      inspected = sim && msg.agent !== null && validAgent(msg.agent) ? msg.agent : null;
      if (inspected !== null) sendPerson();
      break;
  }
};

// --- ⏩, pendientes, encargos y pistas (EXP-04, EXP-05, EXP-06, EXP-13) ---

function foodLow(s: Sim): boolean {
  return s.agents.alive > 0 && s.stock.food < s.agents.alive;
}

function fastForwardBase(): NonNullable<typeof ff> {
  const s = sim!;
  return { start: s.tick, injured: injuredList().length, unreach: unreachableList().length, foodLow: foodLow(s) };
}

/**
 * ⏩: se detiene ante cualquier novedad (carta, muerte, crisis, encargo cumplido, herida grave, comida para menos
 * de un día, marcas que nadie alcanza) o tras FAST_FORWARD_MAX_TICKS. Devuelve true si pausó.
 */
function fastForwardCheck(newCards: EventCard[] | null, fresh: SimEvent[]): boolean {
  const s = sim!;
  const f = ff!;
  let reason: string | null = null;
  let openCard: number | null = null;
  if (newCards) {
    reason = `Novedad: ${newCards[0].title}`;
    openCard = newCards[0].id;
  } else if (fresh.some((e) => e.type === "death")) reason = "Murió un colono";
  else if (fresh.some((e) => e.type === "crisis")) reason = "Un enano entró en crisis";
  else if ((eventsOf(s)?.state.done.length ?? 0) > doneSeen) reason = "Encargo cumplido";
  else if (s.tick % 50 === 0) {
    // Lo más caro se mira cada 50 ticks (5 s de juego).
    const low = foodLow(s);
    if (low && !f.foodLow) reason = "Queda comida para menos de un día";
    f.foodLow = low;
    if (!reason) {
      const inj = injuredList().length;
      if (inj > f.injured) reason = "Hay un herido grave";
      f.injured = inj;
    }
    if (!reason && s.tick % 100 === 0) {
      const un = unreachableList().length;
      if (un > f.unreach) reason = "Nadie llega a lo marcado";
      f.unreach = un;
    }
  }
  if (!reason && s.tick - f.start >= FAST_FORWARD_MAX_TICKS) reason = "Pasaron 2 días";
  if (!reason) return false;
  ff = null;
  tps = BASE_TPS;
  paused = true;
  acc = 0;
  const card = openCard !== null ? s.cards.find((c) => c.id === openCard) : undefined;
  autoPause = { pause: true, reason: `⏩ ${reason}`, openCard, slowDown: false, card: card ? uiCard(card) : undefined };
  lastSummary = -Infinity;
  dirty = true;
  lastSnap = 0;
  return true;
}

function injuredList(): { agent: number; name: string }[] {
  const s = sim!;
  const inj = eventsOf(s)?.state.injuries;
  if (!inj || inj.size === 0) return [];
  const a = s.agents;
  const out: { agent: number; name: string }[] = [];
  for (let i = 0; i < a.count; i++) {
    if (a.tier[i] === 0 || a.activity[i] === Activity.Dead) continue;
    const h = inj.get(a.nameId[i]);
    if (h && h.g && h.u > s.tick) out.push({ agent: i, name: s.names[a.nameId[i]] ?? "Un colono" });
  }
  return out;
}

/** Niveles con marcas que nadie alcanza desde hace UNREACH_PENDING_TICKS (regla de reach.ts, en el núcleo). */
function unreachableList(): { z: number; x: number; y: number }[] {
  return unreachableLevels(sim!, UNREACH_PENDING_TICKS);
}

function idleList(): { agent: number; name: string }[] {
  const s = sim!;
  const a = s.agents;
  const out: { agent: number; name: string }[] = [];
  for (let i = 0; i < a.count; i++) {
    if (a.tier[i] !== 1) continue;
    const idle = a.activity[i] === Activity.Idle && !drafted(i) && !inBreak(a.nameId[i]) && a.hunger[i] < HUNGER_SEEK;
    if (!idle) {
      idleSince.delete(i);
      continue;
    }
    const since = idleSince.get(i);
    if (since === undefined) idleSince.set(i, s.tick);
    else if (s.tick - since >= IDLE_PENDING_TICKS) out.push({ agent: i, name: s.names[a.nameId[i]] ?? "Un colono" });
  }
  return out;
}

function slowInfo(): SlowInfo {
  const s = sim!;
  const st = eventsOf(s)?.state;
  const day = Math.floor(s.tick / TICKS_PER_DAY) + 1;
  return {
    goals: goalsView(s),
    canDiscard: !!st && st.lastDiscardDay !== day,
    metrics: colonyMetrics(s),
    injured: injuredList(),
    idle: idleList(),
    openJobs: systemsState(s)?.jobs.open ?? 0,
    unreachable: unreachableList(),
    stone: stoneInfo(),
    ...lifeInfo(),
    mined: minedList(),
    climate: climateOf(s).label,
    place: s.site.placeName,
    pressure: pressureInfo(),
    cold: climateOf(s).cold.slice(),
    deep: deepInfo(),
    danger: dangerInfo(),
    visitors: visitorCamps(),
  };
}

// --- REV4-11: los visitantes acampan en la ladera (z = 0), al borde del campamento y del lado de su clan ---
/** Lugar elegido para cada visita (clan:llegada): no se mueve mientras dura, aunque cambien las casillas. */
let campCache: { sim: Sim | null; camps: Map<string, { tent: [number, number]; people: number[] }> } = { sim: null, camps: new Map() };

function visitorCamps(): VisitorCamp[] {
  const s = sim!;
  const mod = worldOf(s);
  if (!mod || !mod.visitors.length) return [];
  if (campCache.sim !== s) campCache = { sim: s, camps: new Map() };
  const m = s.map;
  const free = (x: number, y: number, used: Set<number>) =>
    x >= 1 && y >= 1 && x < m.w - 1 && y < m.h - 1 && m.tiles[m.idx(x, y, 0)] === Tile.Open && !used.has(y * m.w + x);
  const out: VisitorCamp[] = [];
  const used = new Set<number>();
  for (const c of campCache.camps.values()) {
    used.add(c.tent[1] * m.w + c.tent[0]);
    for (let k = 0; k + 1 < c.people.length; k += 2) used.add(c.people[k + 1] * m.w + c.people[k]);
  }
  const alive = new Set<string>();
  for (const v of mod.visitors) {
    const key = `${v.c}:${v.a}`;
    alive.add(key);
    let camp = campCache.camps.get(key);
    if (!camp) {
      // Hacia el clan, a 7 casillas del centro (el borde del campamento de worldgen.ts); si está ocupado, la casilla libre más cercana.
      const clan = mod.world.clans[v.c];
      let dx = Math.sign(clan.x - mod.x), dy = Math.sign(clan.y - mod.y);
      if (!dx && !dy) dx = 1;
      const cx = (m.w >> 1) + dx * 7, cy = (m.h >> 1) + dy * 7;
      let tent: [number, number] | null = null;
      for (let r = 0; r <= 6 && !tent; r++)
        for (let yy = cy - r; yy <= cy + r && !tent; yy++)
          for (let xx = cx - r; xx <= cx + r && !tent; xx++)
            if (Math.max(Math.abs(xx - cx), Math.abs(yy - cy)) === r && free(xx, yy, used)) tent = [xx, yy];
      if (!tent) continue;
      used.add(tent[1] * m.w + tent[0]);
      const people: number[] = [];
      const around = [[1, 1], [-1, 1], [1, 0], [-1, 0], [0, 1], [2, 1], [-2, 1], [0, 2]];
      for (const [ax, ay] of around) {
        if (people.length >= Math.min(4, v.n) * 2) break;
        const x = tent[0] + ax, y = tent[1] + ay;
        if (!free(x, y, used)) continue;
        used.add(y * m.w + x);
        people.push(x, y);
      }
      camp = { tent, people };
      campCache.camps.set(key, camp);
    }
    const clan = mod.world.clans[v.c];
    out.push({ clan: clan.id, name: clan.name, kind: v.k === 0 /* comerciantes (world/index.ts) */ ? "comerciantes" : "viajeros", card: v.card, tent: camp.tent, people: camp.people });
  }
  for (const k of [...campCache.camps.keys()]) if (!alive.has(k)) campCache.camps.delete(k);
  return out;
}

// --- Fase 4: el lugar en la partida (LUGAR-01/02/04, MAPA-02/05) ---

/** ¿La herramienta 🌱 está elegida? (la pantalla lo avisa con "farmwater"). */
let farmWaterOn = false;
/** Nivel y versión del mapa de la última máscara de agua enviada ("-" = sin máscara). */
let farmWaterKey = "";

/** Casillas del nivel z con agua a FARM_WATER_RADIUS o menos (farm-water.ts, la misma regla que farms.ts waterNear). */
function farmWaterMask(z: number): Uint8Array {
  const m = sim!.map;
  return waterMask(m.tiles, m.w, m.h, z, FARM_WATER_RADIUS);
}

const DIG_BASE = TILE_INFO[Tile.Rock].digTime;
/** Palabra para el tiempo de excavar comparado con la piedra común (100 %). */
function digLabel(pct: number): string {
  return pct <= 45 ? "muy rápida" : pct <= 85 ? "rápida" : pct < 115 ? "como la piedra común" : pct < 140 ? "lenta" : "muy lenta";
}

/** Qué es la casilla (x, y, z): tipo, material, dureza, qué da y, si es huerto o suelo libre, cuánto rinde. */
function tileInfo(x: number, y: number, z: number): TileMsg | null {
  const s = sim;
  if (!s || ![x, y, z].every(Number.isInteger) || !s.map.inBounds(x, y, z)) return null;
  const m = s.map;
  const i = m.idx(x, y, z);
  const t = m.tiles[i];
  const matId = m.mats[i];
  const def = MATERIAL_DEFS[matId];
  // Un árbol o una mata solo existen sobre tierra: talados (o bajo un huerto o una escalera) no se nombran (auditoría #1).
  const named = !!def?.name && !(def.kind === "planta" && t !== Tile.Soil);
  const dt = m.digTimeAt(i);
  const dig = TILE_INFO[t]?.solid && dt > 0 ? { pct: Math.round((dt * 100) / DIG_BASE), label: "" } : null;
  if (dig) dig.label = digLabel(dig.pct);
  const fuelOf = (base: number) => base + (named ? def.fuel : 0);
  const gives: string[] = [];
  const stone = !!stoneAgeOf(s);
  if (t === Tile.Rock) gives.push("🪨 1 de piedra");
  else if (t === Tile.Ore) {
    if (named && def.kind === "carbon") gives.push(`🪵 ${fuelOf(0)} de combustible (no es mineral)`);
    else gives.push(named && def.kind === "gema" ? "✨ 1 de mineral: una gema" : "✨ 1 de mineral");
  } else if (t === Tile.Soil) {
    if (stone) gives.push(named && def.kind === "planta" ? `🪵 ${fuelOf(FUEL_PER_DIG)} de leña` : `🪵 ${fuelOf(FUEL_PER_DIG)} de combustible (raíces)`);
  } else if (t === Tile.Fungus) {
    const frozen = z === 0 && (climateOf(s).forageYield[dateOf(s.tick).season] ?? 1) <= 0;
    gives.push(`🍄 ${frozen ? FUNGUS_FOOD_FROZEN : FUNGUS_FOOD} de comida${frozen ? " (helada: rinde poco)" : ""}`);
    if (stone) gives.push(`🪵 ${fuelOf(FUEL_PER_DIG)} de combustible (tallos)`);
  }
  const out: TileMsg = {
    type: "tile", x, y, z, tile: t, kind: TILE_INFO[t]?.name ?? "", mat: named ? def.name : "", desc: named ? def.desc : "", dig, gives,
  };
  if (t === Tile.Farm || (t === Tile.Open && !m.marks[i])) out.farm = farmInfo(i, t === Tile.Farm);
  return out;
}

/** Cuánto rinde (o rendiría) un huerto en la casilla i: hoy, entero y en el año (LUGAR-02). */
function farmInfo(i: number, planted: boolean): NonNullable<TileMsg["farm"]> {
  const s = sim!;
  const c = climateOf(s);
  const season = dateOf(s.tick).season;
  const surface = i < s.map.w * s.map.h;
  const water = waterNear(s.map, i);
  const full = (FARM_YIELD * TICKS_PER_DAY) / FARM_PERIOD;
  const every = surface ? c.farmSurfaceEvery[season] ?? 1 : 1;
  const waterK = water ? 1 : c.dryFarmPct / 100;
  const perDay = every === 0 ? 0 : (full / every) * waterK;
  let note = "";
  if (surface && every === 0) note = c.cold[season] ? "la helada lo frena: no da nada hasta que pase" : "la sequía lo frena: no da nada hasta que pase";
  else if (surface && every > 1) note = c.cold[season] || season === 3 ? "el frío lo frena: da la mitad" : season === 1 ? "la sequía del verano lo frena: da la mitad" : "rinde la mitad en esta estación";
  return {
    planted, perDay: Math.round(perDay * 10) / 10, full, yearPct: farmTilePct(s, i), water, radius: FARM_WATER_RADIUS, dryPct: c.dryFarmPct,
    season: SEASONS[season], seasonNote: note,
  };
}

/** Casilla de cada estrato de cavernas (en su componente caminable más grande), calculada una vez por partida. */
let cavernReps: { z: number; i: number }[] | null = null;
function cavernRepsOf(s: Sim): { z: number; i: number }[] {
  if (cavernReps) return cavernReps;
  const out: { z: number; i: number }[] = [];
  const m = s.map;
  const plane = m.w * m.h;
  for (const z of s.site.cavernDepths) {
    if (!pf || z < 1 || z >= m.d) continue;
    const count = new Map<number, { n: number; i: number }>();
    for (let i = z * plane; i < (z + 1) * plane; i++) {
      if (m.tiles[i] !== Tile.Open) continue;
      const c = pf.componentOf(i);
      if (c < 0) continue;
      const e = count.get(c);
      if (e) e.n++;
      else count.set(c, { n: 1, i });
    }
    let best: { n: number; i: number } | null = null;
    for (const e of count.values()) if (!best || e.n > best.n) best = e;
    if (best && best.n >= 20) out.push({ z, i: best.i });
  }
  cavernReps = out;
  return out;
}

/** MAPA-05: cavernas a las que ya se llega caminando, nivel del acuífero y lo más hondo que pisa un colono. */
function deepInfo(): DeepInfo | null {
  const s = sim!;
  if (!pf) return null;
  const a = s.agents;
  const plane = s.map.w * s.map.h;
  const comps = new Set<number>();
  let reached = 0;
  for (let k = 0; k < a.count; k++) {
    if (a.tier[k] !== 1 || a.activity[k] === Activity.Dead) continue;
    comps.add(pf.componentOf(a.pos[k]));
    reached = Math.max(reached, Math.floor(a.pos[k] / plane));
  }
  const site = s.site;
  const aquiferZ = site.geology === Geology.Caliza && s.map.d >= 4 && site.rainfall >= 40 ? 2 : -1;
  const open = cavernRepsOf(s).filter((c) => comps.has(pf!.componentOf(c.i))).map((c) => c.z);
  return { cavernsOpen: open, aquiferZ, reachedZ: reached };
}

/** LUGAR-04: fieras vivas (todos los niveles) y heridos graves por fieras que todavía sanan. */
function dangerInfo(): DangerInfo | null {
  const s = sim!;
  const st = stoneAgeOf(s);
  if (!st) return null;
  const n = new Array<number>(NUM_SPECIES).fill(0);
  for (let k = 0; k < st.fauna.cap; k++) {
    const sp = st.fauna.species[k];
    if (sp < NUM_SPECIES && SPECIES[sp].dangerous) n[sp]++;
  }
  const beasts = SPECIES.map((d, k) => ({ name: d.name, n: n[k] })).filter((b) => b.n > 0);
  let hurt = 0;
  const inj = eventsOf(s)?.state.injuries;
  if (inj) for (const h of inj.values()) if (h.g && h.u > s.tick && h.o?.startsWith("Fue el ataque")) hurt++;
  return { beasts, total: beasts.reduce((t, b) => t + b.n, 0), hurt, level: s.site.danger };
}

/** Lo que el lugar aprieta: comida que se pudre hoy y huertos secos (systems/lugar.ts, farms.ts). */
function pressureInfo(): PlacePressure | null {
  const s = sim!;
  const st = systemsState(s);
  if (!st) return null;
  const sp = spoilageOf(s);
  const c = climateOf(s);
  return {
    spoilPerDay: sp.loss,
    spoilPct: pctOfPermille(sp.permille),
    frozen: c.cold[dateOf(s.tick).season] ?? false,
    farms: st.farms,
    farmsDry: st.farmsDry,
    dryFarmPct: c.dryFarmPct,
    waterRadius: FARM_WATER_RADIUS,
  };
}

/** MAPA-03: lo excavado por material. */
function minedList(): NonNullable<SlowInfo["mined"]> {
  const out: NonNullable<SlowInfo["mined"]> = [];
  const m = sim!.mined;
  for (let k = 1; k < m.length && k < MATERIAL_DEFS.length; k++)
    if (m[k] > 0 && MATERIAL_DEFS[k].name) out.push({ name: MATERIAL_DEFS[k].name, kind: MATERIAL_DEFS[k].kind, n: m[k] });
  return out.sort((a, b) => b.n - a.n);
}

/** Invierno y crecimiento: se recalculan como mucho cada 50 ticks (growthStatus recorre el mapa). */
let lifeCache: { tick: number; seed: number; winter: SlowInfo["winter"]; growth: GrowthInfo | null } | null = null;
function lifeInfo(): Pick<SlowInfo, "winter" | "growth"> {
  const s = sim!;
  if (!lifeCache || lifeCache.seed !== s.seed || Math.abs(s.tick - lifeCache.tick) >= 50) {
    const winter = winterOutlookOf(s);
    const growth: GrowthInfo | null = s.people instanceof People ? s.people.growthStatus() : null;
    lifeCache = { tick: s.tick, seed: s.seed, winter, growth };
  }
  return { winter: lifeCache.winter, growth: lifeCache.growth };
}

// --- Era de la Piedra Viva (fase 3): fauna, hogueras y almacén propio ---

/** Animales del nivel visible: FAUNA_STRIDE valores por animal. */
function faunaAt(z: number): Int16Array {
  const st = sim ? stoneAgeOf(sim) : undefined;
  if (!st) return new Int16Array(0);
  const f = st.fauna;
  const m = sim!.map;
  const plane = m.w * m.h;
  const lo = z * plane, hi = lo + plane;
  let hungry: boolean | null = null;
  const tmp: number[] = [];
  for (let k = 0; k < f.cap; k++) {
    const sp = f.species[k];
    if (sp >= NUM_SPECIES) continue;
    const p = f.pos[k];
    if (p < lo || p >= hi) continue;
    const def = SPECIES[sp];
    const pol = st.policy[sp];
    let hunted = f.mark[k] > 0 || pol === 2;
    if (!hunted && pol === 1) hunted = hungry ??= foodLowForHunt(sim!);
    const state = f.state[k];
    const flags =
      (def.dangerous ? FA_DANGEROUS : 0) |
      (hunted ? FA_HUNTED : 0) |
      (sim!.tick - f.born[k] < tuning.FAUNA_GROWN_TICKS ? FA_YOUNG : 0) |
      (state === Beast.Stalk ? FA_STALK : 0) |
      (state === Beast.Flee ? FA_FLEE : 0) |
      (state === Beast.Leave ? FA_LEAVING : 0) |
      (f.mark[k] === 1 ? FA_MARKED : 0) |
      (f.mark[k] === 2 ? FA_DEFENSE : 0);
    tmp.push(k, sp, m.xOf(p), m.yOf(p), flags);
  }
  return Int16Array.from(tmp);
}

/** Hogueras del nivel visible: x, y, encendida. */
function hearthsAt(z: number): Int16Array {
  const st = sim ? stoneAgeOf(sim) : undefined;
  if (!st || !st.hearthPos.length) return new Int16Array(0);
  const m = sim!.map;
  const tmp: number[] = [];
  for (let h = 0; h < st.hearthPos.length; h++) {
    const p = st.hearthPos[h];
    if (m.zOf(p) !== z) continue;
    tmp.push(m.xOf(p), m.yOf(p), st.hearthFuel[h] > 0 ? 1 : 0);
  }
  return Int16Array.from(tmp);
}

function stoneInfo(): StoneInfo | null {
  const s = sim!;
  const st = stoneAgeOf(s);
  if (!st) return null;
  const animals = new Array<number>(NUM_SPECIES).fill(0);
  for (let k = 0; k < st.fauna.cap; k++) if (st.fauna.species[k] < NUM_SPECIES) animals[st.fauna.species[k]]++;
  const a = s.agents;
  const plane = s.map.w * s.map.h;
  let cold = 0;
  for (let i = 0; i < a.count; i++)
    if (a.tier[i] === 1 && a.activity[i] !== Activity.Dead && Math.floor(a.pos[i] / plane) <= tuning.COLD_MAX_Z) cold++;
  let lit = 0;
  for (const f of st.hearthFuel) if (f > 0) lit++;
  return {
    hide: st.hide,
    bone: st.bone,
    fuel: st.fuel,
    tools: st.tools,
    toolsInUse: st.toolsInUse(s),
    cooked: Math.min(st.cooked, Math.floor(s.stock.food)),
    hearths: st.hearthPos.length,
    hearthsLit: lit,
    policy: Array.from(st.policy),
    animals,
    coldLevels: cold,
  };
}

/** Encargos e hitos cumplidos desde la última foto. */
function goalsDone(): Snapshot["goalsDone"] {
  const done = eventsOf(sim!)?.state.done;
  if (!done || done.length <= doneSeen) return undefined;
  const out = done.slice(doneSeen).map((id) => {
    const g = METAS.get(id);
    return { id, titulo: g?.titulo ?? id, clase: g?.clase ?? ("encargo" as const) };
  });
  doneSeen = done.length;
  return out;
}

/** Recolecciones automáticas pendientes del nivel visible (sin marca en el mapa): x, y alternados. */
function forageAt(z: number): Int16Array {
  const st = systemsState(sim!);
  if (!st) return new Int16Array(0);
  const m = sim!.map;
  const plane = m.w * m.h;
  const jobs = st.jobs;
  const tmp: number[] = [];
  for (let id = 0; id < jobs.high && tmp.length < 400; id++) {
    const t = jobs.target[id];
    if (t < 0 || jobs.kind[id] !== JOB_FORAGE || ((t / plane) | 0) !== z) continue;
    tmp.push(m.xOf(t), m.yOf(t));
  }
  return Int16Array.from(tmp);
}

// --- Fase 2: personas, prioridades y fichas ---

function validAgent(agent: number): boolean {
  return !!sim && Number.isInteger(agent) && agent >= 0 && agent < sim.agents.count && sim.agents.tier[agent] !== 0;
}
function validPos(pos: number): boolean {
  return !!sim && Number.isInteger(pos) && pos >= 0 && pos < sim.map.size;
}

/** Tras una orden: foto, lista y ficha al momento, para que la pantalla responda sin esperar. */
function afterCommand(): void {
  lastSummary = -Infinity;
  snapshotSoon();
  if (inspected !== null) sendPerson();
}

function moodOf(person: number): number | null {
  return sim?.people ? Math.round(sim.people.mood(person)) : null;
}
/** Etapa de la vida (0 niño, 1 adulto, 2 anciano) o null sin módulo de personas (F3-VIDA-02). */
function stageOf(person: number): number | null {
  return sim?.people instanceof People ? sim.people.lifeStage(person) : null;
}
function ageOf(person: number): number | undefined {
  if (!(sim?.people instanceof People)) return undefined;
  const v = sim.people.ageOf(person);
  return Number.isFinite(v) ? v : undefined;
}
function inBreak(person: number): boolean {
  return sim?.people ? sim.people.inBreak(person) : false;
}
function drafted(agent: number): boolean {
  return isDrafted(sim!, agent);
}
function priorities(agent: number): number[] {
  return prioritiesOf(sim!, agent).slice(0, SKILLS.length);
}

/** Causa y día de cada muerte vista en esta sesión (para la ficha: "Murió de hambre, día 8 de primavera"). */
const deaths = new Map<number, { cause: string; tick: number }>();
/** Hambre desde la que la ficha dice "Buscando comida" y desde la que cuenta como hambre crítica. */
const HUNGER_SEEK = 120, HUNGER_CRITICAL = 200;

function taskOf(agent: number): string {
  const a = sim!.agents;
  if (a.activity[agent] === Activity.Dead) {
    const d = deaths.get(agent);
    return d ? `Murió de ${d.cause}, ${formatDate(d.tick).replace(/^D/, "d")}` : "Murió";
  }
  if (a.activity[agent] === Activity.Idle && a.hunger[agent] >= HUNGER_SEEK)
    return sim!.stock.food < 1 ? "Hambriento: no hay comida" : "Buscando comida";
  return currentTaskLabel(sim!, agent) || "—";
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
      stage: stageOf(person) ?? undefined,
      age: ageOf(person),
    });
  }
  return out;
}


function sendPerson(): void {
  lastPerson = performance.now();
  if (!sim || inspected === null) return;
  if (!validAgent(inspected)) {
    inspected = null;
    return;
  }
  const agent = inspected;
  if (!sim.people) return; // registerSystems siempre instala el módulo de personas
  const card = sim.people.card(sim.agents.nameId[agent]);
  const dead = sim.agents.activity[agent] === Activity.Dead;
  const person = sim.agents.nameId[agent];
  const stories = storiesOf(sim, person);
  const belief = dead ? null : beliefOf(sim, person);
  post({
    type: "person", agent, card, priorities: priorities(agent), drafted: drafted(agent), task: taskOf(agent), dead, stories, belief,
    kin: kinAgents(card), origin: originOf(person), saberes: dead ? undefined : personSaberesOf(person, agent),
  });
}

/** Colono de cada pariente de la ficha (padres, hijos y pareja), para abrir su ficha con un toque. */
function kinAgents(card: PersonCard): Record<number, number> {
  const want = new Set<number>();
  const l = card.lineage;
  if (l) {
    if (l.mother) want.add(l.mother.id);
    if (l.father) want.add(l.father.id);
    for (const c of l.children) want.add(c.id);
  }
  for (const r of card.relations) if (r.kind.startsWith("Pareja") || r.kind.startsWith("Familia")) want.add(r.id);
  const out: Record<number, number> = {};
  if (!want.size) return out;
  const a = sim!.agents;
  for (let i = 0; i < a.count; i++) if (a.tier[i] === 1 && want.has(a.nameId[i])) out[a.nameId[i]] = i;
  return out;
}

/** Nacimientos en la colonia como líneas de la crónica: "Nació Runa Musgo, hija de … (2.ª generación)". */
function birthEntries(): { tick: number; text: string; importance: number; names: string[] }[] {
  const p = sim?.people;
  if (!(p instanceof People)) return [];
  const names = sim!.names;
  const out: { tick: number; text: string; importance: number; names: string[] }[] = [];
  for (let k = 0; k < p.count; k++) {
    const m = p.mother[k] - 1, f = p.father[k] - 1;
    if (m < 0 || !names[k]) continue;
    const fem = p.sex[k] === 0;
    const parents = [m, f].filter((q) => q >= 0).map((q) => names[q] ?? "?");
    out.push({
      tick: p.born[k],
      text: `👶 Nació ${names[k]}, ${fem ? "hija" : "hijo"} de ${parents.join(" y ")}. Generación ${p.gen[k]} del clan.`,
      importance: 2,
      names: [names[k], ...parents],
    });
  }
  return out;
}

// --- Mundo (fase 4: MUNDO-01/02/03) ---

/** Colonos con que empieza cada partida (los primeros FOUNDERS nombres son los fundadores). */
const FOUNDERS = 7;
/** Mundo de la pantalla de elegir lugar (antes de fundar). */
let choice: World | null = null;

function postWorld(m: WorldMsg): void {
  const v: WorldView | null = m.view;
  post(m, v ? [v.biome.buffer, v.elevation.buffer, v.water.buffer, v.region.buffer, v.river.buffer] : []);
}

/** Lugar del mundo de la partida, para "Otra colonia en esta montaña" (null sin mundo). */
function worldPick(): Snapshot["world"] {
  const st = sim!.site;
  if (st.worldSeed === undefined || st.worldX < 0 || st.worldY < 0) return null;
  return { seed: st.worldSeed, x: st.worldX, y: st.worldY, place: st.placeName ?? "" };
}

/**
 * Clan de origen de una persona: llegó de afuera (no es fundadora ni nació en la colonia) y lleva el apellido de un
 * clan del mundo (People.newcomer le da el apellido de su clan). Null si no.
 */
function originOf(person: number): { clan: number; name: string } | null {
  const s = sim!;
  const mod = worldOf(s);
  const p = s.people;
  if (!mod || !(p instanceof People) || person < FOUNDERS || person >= p.count) return null;
  if (p.mother[person] > 0 || p.father[person] > 0) return null;
  const sur = surnameOf(s.names[person] ?? "");
  const c = mod.world.clans.find((k) => k.name === sur);
  return c ? { clan: c.id, name: c.name } : null;
}

/** Colonos vivos que llegaron de cada clan. */
function clanMembers(): ClanMembers {
  const s = sim!;
  const a = s.agents;
  const out: ClanMembers = {};
  for (let i = 0; i < a.count; i++) {
    if (a.tier[i] === 0 || a.activity[i] === Activity.Dead) continue;
    const o = originOf(a.nameId[i]);
    if (o) (out[o.clan] ??= []).push(s.names[a.nameId[i]]);
  }
  return out;
}

/** Clan de una carta de visita (MUNDO-03): por la visita que la mandó o, si ya se respondió, por el título. */
function cardClan(c: EventCard): UICard["clan"] {
  if (!c.source?.startsWith("mundo:")) return undefined;
  const mod = worldOf(sim!);
  if (!mod) return undefined;
  const v = mod.visitors.find((k) => k.card === c.id);
  const clan = v ? mod.world.clans[v.c] : mod.world.clans.find((k) => c.title.endsWith(`clan ${k.name}`));
  if (!clan) return undefined;
  return { id: clan.id, name: clan.name, relation: relacionLabel(mod.relation[clan.id]), distance: mod.distance(clan), region: mod.regionName(clan.x, clan.y) };
}

/** Carta para la pantalla: con el espíritu al que se atribuye el hecho (F3-TRAD-04), si el evento fue una señal. */
function uiCard(c: EventCard): UICard {
  const out: UICard = { ...c, options: c.options.slice() };
  const clan = cardClan(c);
  if (clan) out.clan = clan;
  const l = c.source ? loreOf(sim!) : undefined;
  if (l) {
    const sp =
      c.spiritId !== undefined
        ? l.st.spirits[c.spiritId]
        : l.st.spirits.find((k) => k.ue === c.source && k.ut === c.tick);
    if (sp) {
      out.spirit = sp.n;
      out.spiritBelievers = pantheonView(sim!).creyentes;
    }
  }
  return out;
}

/** Respuesta inmediata a una orden del jugador (sin esperar al próximo ciclo). */
function snapshotSoon(): void {
  dirty = true;
  lastSnap = 0;
  snapshot();
}

// --- Fase 5: el saber y la era (contrato src/core/saber/api.ts; puente en saber-bridge.ts) ---

/** Últimas vistas enviadas (JSON): el saber y la era viajan solo cuando cambian, en las fotos lentas. */
let lastSaberKey = "";
let lastEraKey = "";

/** Colono vivo con detalle de una persona del saber: el id puede ser de colono o de persona; si no, por nombre. */
function agentResolver(): (id: number, name: string) => number {
  const s = sim!;
  const a = s.agents;
  const byPerson = new Map<number, number>();
  const byName = new Map<string, number>();
  for (let i = 0; i < a.count; i++) {
    if (a.tier[i] !== 1 || a.activity[i] === Activity.Dead) continue;
    byPerson.set(a.nameId[i], i);
    byName.set(s.names[a.nameId[i]] ?? "", i);
  }
  return (id, name) => {
    if (validAgent(id) && s.names[a.nameId[id]] === name) return id;
    return byPerson.get(id) ?? byName.get(name) ?? -1;
  };
}

function saberData(): SaberData | null {
  const api = sim && saberApi(sim);
  if (!api) return null;
  const v = api.views();
  const ag = agentResolver();
  return {
    known: v.known.map((k) => ({ ...k, carrierAgents: k.carriers.map((c) => ag(c.id, c.name)), learnerAgents: k.learners.map((l) => ag(l.id, l.name)) })),
    lines: v.lines.map((l) => ({
      ...l,
      assignedAgent: l.assigned ? ag(l.assigned.id, l.assigned.name) : -1,
      ...(l.candidates ? { candidates: l.candidates.map((c) => ({ ...c, id: ag(c.id, c.name) })).filter((c) => c.id >= 0) } : {}),
    })),
  };
}

function eraView(): EraView | null {
  const api = sim && erasApi(sim);
  return api ? api.view() : null;
}

/** Agrega `saber` y `era` a la foto lenta si cambiaron desde la última enviada. */
function addSaberEra(snap: Snapshot): void {
  const sd = saberData();
  const sk = JSON.stringify(sd);
  if (sk !== lastSaberKey) {
    lastSaberKey = sk;
    snap.saber = sd;
  }
  const ev = eraView();
  const ek = JSON.stringify(ev);
  if (ek !== lastEraKey) {
    lastEraKey = ek;
    snap.era = ev;
  }
}

/**
 * Quién podría indagar una línea: los sugeridos del núcleo (LineaView.candidates, con días) y después el resto de los
 * adultos por el orden de respaldo (oficio del dominio y curiosidad, saber-ui.ts).
 */
function candidatesFor(lineId: string): Candidate[] {
  const s = sim!;
  const data = saberData();
  const line = data?.lines.find((l) => l.id === lineId);
  if (!data || !line) return [];
  const busy = new Map<number, string>();
  for (const l of data.lines) if (l.assignedAgent !== undefined && l.assignedAgent >= 0 && l.id !== lineId) busy.set(l.assignedAgent, l.name);
  const core = (lineCandidates(line) ?? []).filter((c) => validAgent(c.agent));
  const people = s.people;
  const input: CandidateInput[] = [];
  if (people)
    for (const c of colonists()) {
      if (c.dead || c.stage === 0) continue;
      const card = people.card(c.person);
      const skills: Record<string, number> = {};
      for (const k of card.skills) skills[k.skill] = k.level;
      input.push({ agent: c.agent, name: c.name, skills, traits: card.traits.map((t) => t.label) });
    }
  const list = mergeCandidates(core, rankCandidates(input, line.domain), line.assignedAgent ?? -1);
  for (const c of list) {
    const b = busy.get(c.agent);
    if (b) c.busy = b;
  }
  return list;
}

/** Saberes de una persona para su ficha: lo que porta (SaberApi.personKnows) y lo que aprende (vistas). */
function personSaberesOf(person: number, agent: number): PersonMsg["saberes"] {
  const api = sim && saberApi(sim);
  if (!api) return undefined;
  const v = api.views();
  const byId = new Map(v.known.map((k) => [k.id, k]));
  const out: NonNullable<PersonMsg["saberes"]> = [];
  const ids = api.personKnows ? api.personKnows(person) : v.known.filter((k) => k.carriers.some((c) => c.id === agent)).map((k) => k.id);
  for (const id of ids) {
    const k = byId.get(id);
    if (!k) continue;
    out.push({ id, name: k.name, role: "porta", only: (k.carrierCount ?? k.carriers.length) === 1, risk: k.risk });
  }
  for (const k of v.known) {
    const l = k.learners.find((x) => x.id === agent || x.person === person);
    if (l && !ids.includes(k.id)) out.push({ id: k.id, name: k.name, role: "aprende", pct: Math.round(l.pct), only: false, risk: k.risk });
  }
  return out.sort((a, b) => Number(b.only) - Number(a.only) || b.risk - a.risk || a.name.localeCompare(b.name));
}
