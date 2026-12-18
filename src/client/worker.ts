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
import { FARM_WATER_RADIUS } from "../core/systems/tuning";
import type { PlacePressure } from "../core/protocol";
import { relacionLabel } from "../content/mundo";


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
  registerSystems(s);
  sim = s;
  ff = null;
  idleSince.clear();
  doneSeen = eventsOf(s)?.state.done.length ?? 0;
  inspected = null;
  deaths.clear();
  s.events.length = 0;
  lastCardId = s.cards.reduce((m, c) => Math.max(m, c.id), 0);
  lifeCache = null;
  lastMatsKey = "";
  autoPause = undefined;
  lastSummary = -Infinity;
  viewZ = Math.min(viewZ, s.map.d - 1);
  acc = 0;
  last = performance.now();
  dirty = true;
  snapshot();
}

/** Nivel y versión del mapa de los últimos materiales enviados (MAPA-01). */
let lastMatsKey = "";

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
  autoPause = undefined;
  // MAPA-01: materiales del nivel visible, solo si cambió el nivel o el mapa (una copia de w·h bytes).
  const matsKey = `${z}|${m.version}`;
  if (matsKey !== lastMatsKey) {
    lastMatsKey = matsKey;
    snap.mats = levelCopy(z, m.mats);
  }
  post(snap, [
    snap.tiles.buffer, snap.marks.buffer, snap.above.buffer, snap.below.buffer, snap.agents.buffer, snap.forage!.buffer,
    snap.fauna!.buffer, snap.hearths!.buffer, ...(snap.mats ? [snap.mats.buffer] : []),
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
      else if (msg.what === "grave") {
        const g = graveOf(sim, msg.person);
        if (g) post(g);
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
  };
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
    kin: kinAgents(card), origin: originOf(person),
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
