/**
 * Control del jugador al estilo RimWorld: prioridades de trabajo por colono y oficio, órdenes
 * directas, reclutar y mover. También las etiquetas de tarea para la interfaz y la persistencia
 * del estado propio de los sistemas.
 *
 * Todo pasa por órdenes (`sim.apply`) para que la partida se pueda repetir. Las funciones de lectura
 * (`prioritiesOf`, `isDrafted`, `currentTaskLabel`) no cambian el estado.
 */
import { PUESTOS } from "../../content/puestos";
import { Activity, Tier } from "../agents";
import { Mark, TILE_INFO } from "../map";
import { MATERIAL_DEFS } from "../materials";
import type { Sim, Command } from "../sim";
import type { PathFinder } from "../path";
import type { SystemsState } from "./state";
import { canWorkFrom, releaseJob, validMark } from "./jobs";
import { NUM_SKILLS, JOB_BURY, JOB_FORAGE, SKILL_AGRICULTURA, SKILL_PESCA, jobDeMarca } from "./worktypes";
import { DEFAULT_PRIORITY, BEST_SKILL_PRIORITY, BEST_SKILL_COUNT, BEST_SKILL_MARGIN, HUNGER_EAT } from "./tuning";

// ------------------------------------------------------------------ prioridades

/** Prioridades iniciales de un colono: todo en 3 y sus mejores oficios en 2. */
function defaultPriorities(sim: Sim, a: number, out: Uint8Array, at = 0): void {
  for (let s = 0; s < NUM_SKILLS; s++) out[at + s] = DEFAULT_PRIORITY;
  const people = sim.people;
  if (!people) return;
  const pid = sim.agents.nameId[a];
  let best = 0;
  // La pesca no compite por los mejores oficios: va con la agricultura, de la que nace (decisión "La pesca por su cuenta").
  for (let s = 0; s < NUM_SKILLS; s++) if (s !== SKILL_PESCA) best = Math.max(best, people.skillLevel(pid, s) | 0);
  if (best > 0) {
    const floor = Math.max(1, best - BEST_SKILL_MARGIN);
    // Los de mayor nivel primero; a igual nivel, el de menor índice (determinista).
    for (let picked = 0, lvl = best; lvl >= floor && picked < BEST_SKILL_COUNT; lvl--)
      for (let s = 0; s < NUM_SKILLS && picked < BEST_SKILL_COUNT; s++)
        if (s !== SKILL_PESCA && (people.skillLevel(pid, s) | 0) === lvl) {
          out[at + s] = BEST_SKILL_PRIORITY;
          picked++;
        }
  }
  out[at + SKILL_PESCA] = out[at + SKILL_AGRICULTURA];
}

/** Inicializa la fila de prioridades si el colono es nuevo (o la ranura se reutilizó). */
function ensurePriorities(sim: Sim, st: SystemsState, a: number): void {
  const ex = st.extra;
  const nid = sim.agents.nameId[a];
  if (ex.prioName[a] === nid) return;
  defaultPriorities(sim, a, ex.prio, a * NUM_SKILLS);
  ex.prioName[a] = nid;
  ex.drafted[a] = 0;
  ex.speed[a] = 100;
}

/**
 * Inicializa las prioridades de los colonos nuevos. Corre cada tick, pero solo recorre a todos si se creó
 * alguien o cambió un nivel de detalle (Agents.tierVersion): con 10 000 N1, recorrerlos en cada tick costaba
 * unos 120 µs por tick sin hacer nada.
 */
export function syncAgents(sim: Sim, st: SystemsState): void {
  const ag = sim.agents;
  if (st.syncedTierVersion === ag.tierVersion && st.syncedTier === ag.tier) return;
  st.syncedTierVersion = ag.tierVersion;
  st.syncedTier = ag.tier;
  const ex = st.extra;
  for (let a = 0; a < ag.count; a++)
    if (ag.tier[a] !== Tier.Free && ex.prioName[a] !== ag.nameId[a]) ensurePriorities(sim, st, a);
}

function setPriority(sim: Sim, st: SystemsState, a: number, skill: number, level: number): void {
  if (!validAgent(sim, a) || !(skill >= 0 && skill < NUM_SKILLS)) return;
  ensurePriorities(sim, st, a);
  const lv = Math.max(0, Math.min(4, Math.floor(level) || 0));
  st.extra.prio[a * NUM_SKILLS + skill] = lv;
  // Desactivar un oficio hace soltar el trabajo de ese oficio que tenga en curso.
  const id = sim.agents.job[a];
  if (lv === 0 && id >= 0 && st.jobs.skill[id] === skill) dropTask(sim, st, a);
}

// ------------------------------------------------------------------ utilidades

function validAgent(sim: Sim, a: number): boolean {
  const ag = sim.agents;
  return Number.isInteger(a) && a >= 0 && a < ag.count && ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead;
}

const nameOf = (sim: Sim, a: number) => sim.names[sim.agents.nameId[a]] ?? "El colono";

/** Suelta trabajo y camino; si estaba caminando, trabajando o durmiendo, queda en reposo. */
function dropTask(sim: Sim, st: SystemsState, a: number): void {
  const ag = sim.agents;
  releaseJob(sim, st, a);
  st.extra.clearPath(a);
  const act = ag.activity[a];
  if (act === Activity.Walking || act === Activity.Working || act === Activity.Sleeping) ag.activity[a] = Activity.Idle;
}

/** Fija el camino y la actividad sin cortar una comida en curso. */
function startPath(sim: Sim, st: SystemsState, a: number, p: Int32Array, goal: number): void {
  const ag = sim.agents;
  st.extra.setPath(a, p, goal);
  if (ag.activity[a] !== Activity.Eating) ag.activity[a] = p.length > 0 ? Activity.Walking : Activity.Idle;
}

// ------------------------------------------------------------------ reclutar, mover, ordenar

function setDrafted(sim: Sim, st: SystemsState, a: number, on: boolean): void {
  if (!validAgent(sim, a)) return;
  ensurePriorities(sim, st, a);
  if (on && sim.people?.inBreak(sim.agents.nameId[a])) {
    sim.say(`${nameOf(sim, a)} está en crisis y no responde.`);
    return;
  }
  if (on && sim.people?.lifeStage?.(sim.agents.nameId[a]) === 0) {
    sim.say(`${nameOf(sim, a)} es un niño: no se recluta.`);
    return;
  }
  const was = st.extra.drafted[a] === 1;
  st.extra.drafted[a] = on ? 1 : 0;
  // Reclutar despierta y corta el trabajo; liberar lo detiene para que vuelva a su rutina.
  if (on || was) dropTask(sim, st, a);
  if (on && !was) sim.people?.addThought(sim.agents.nameId[a], "reclutado");
}

function moveDrafted(sim: Sim, st: SystemsState, pf: PathFinder, a: number, pos: number): void {
  if (!validAgent(sim, a)) return;
  const m = sim.map;
  if (!Number.isInteger(pos) || pos < 0 || pos >= m.size) return;
  if (st.extra.drafted[a] !== 1) setDrafted(sim, st, a, true); // mover recluta (en el celular, un toque menos)
  if (st.extra.drafted[a] !== 1) return;
  const from = sim.agents.pos[a];
  const p = m.walkable(pos) ? pf.path(from, pos) : null;
  if (!p) {
    sim.say(`${nameOf(sim, a)} no puede llegar ahí.`);
    return;
  }
  if (sim.agents.activity[a] === Activity.Sleeping) sim.agents.activity[a] = Activity.Idle; // se desplomó: lo despiertan
  startPath(sim, st, a, p, pos);
}

/** Orden directa: el colono toma el trabajo de la casilla (quitándoselo a otro si hace falta) y va. */
function orderJob(sim: Sim, st: SystemsState, pf: PathFinder, a: number, pos: number): void {
  if (!validAgent(sim, a)) return;
  const m = sim.map;
  const ag = sim.agents;
  const jobs = st.jobs;
  if (!Number.isInteger(pos) || pos < 0 || pos >= m.size) return;
  ensurePriorities(sim, st, a);
  if (sim.people?.inBreak(ag.nameId[a])) {
    sim.say(`${nameOf(sim, a)} está en crisis y no obedece.`);
    return;
  }
  if (sim.people?.lifeStage?.(ag.nameId[a]) === 0) {
    sim.say(`${nameOf(sim, a)} es un niño: juega y aprende, no recibe órdenes.`);
    return;
  }
  let id = jobs.jobAt[pos];
  // Casilla marcada que el barrido todavía no convirtió en trabajo.
  if (id < 0 && m.marks[pos] !== Mark.None && validMark(m, pos, m.marks[pos], st)) id = jobs.create(pos, jobDeMarca(m.marks[pos]));
  if (id < 0) {
    sim.say("No hay trabajo en esa casilla.");
    return;
  }
  const kind = jobs.kind[id];
  const p = pf.nearest(ag.pos[a], (i) => canWorkFrom(m, i, pos, kind), m.size);
  if (!p) {
    sim.say(`${nameOf(sim, a)} no puede llegar ahí.`);
    return;
  }
  // Una orden directa saca al colono del reclutamiento (como soltarlo y darle la orden).
  st.extra.drafted[a] = 0;
  const other = jobs.claim[id];
  if (other >= 0 && other !== a) {
    if (ag.job[other] === id) {
      ag.job[other] = -1;
      ag.progress[other] = 0;
      st.extra.clearPath(other);
      if (ag.activity[other] === Activity.Walking || ag.activity[other] === Activity.Working) ag.activity[other] = Activity.Idle;
    }
    jobs.unclaim(id);
  }
  if (ag.job[a] !== id) releaseJob(sim, st, a);
  if (ag.activity[a] === Activity.Sleeping || ag.activity[a] === Activity.Working) ag.activity[a] = Activity.Idle;
  jobs.retryAt[id] = 0;
  jobs.setClaim(id, a);
  ag.job[a] = id;
  ag.progress[a] = 0;
  st.extra.searchFails[a] = 0;
  refreshSpeed(sim, st, a);
  startPath(sim, st, a, p, p.length ? p[p.length - 1] : ag.pos[a]);
}

/** Actualiza la velocidad de trabajo en caché (people.workSpeed, 100 sin módulo de personas). */
export function refreshSpeed(sim: Sim, st: SystemsState, a: number): void {
  const id = sim.agents.job[a];
  const people = sim.people;
  let v = 100;
  if (people && id >= 0) v = people.workSpeed(sim.agents.nameId[a], st.jobs.skill[id]) | 0;
  if (st.speedHook && id >= 0) v = st.speedHook(a, st.jobs.skill[id], v) | 0;
  st.extra.speed[a] = Math.max(1, Math.min(1000, v));
}

/** Registra los manejadores de órdenes de los sistemas. */
export function installCommands(sim: Sim, st: SystemsState, pf: PathFinder): void {
  const ensure = () => st.extra.ensure(sim.agents);
  sim.onCommand("priority", (s, c: Command) => {
    if (c.type !== "priority") return;
    ensure();
    setPriority(s, st, c.agent, c.skill, c.level);
  });
  sim.onCommand("draft", (s, c: Command) => {
    if (c.type !== "draft") return;
    ensure();
    setDrafted(s, st, c.agent, c.on);
  });
  sim.onCommand("move", (s, c: Command) => {
    if (c.type !== "move") return;
    ensure();
    moveDrafted(s, st, pf, c.agent, c.pos);
  });
  sim.onCommand("order", (s, c: Command) => {
    if (c.type !== "order") return;
    ensure();
    orderJob(s, st, pf, c.agent, c.pos);
  });
}

// ------------------------------------------------------------------ lectura para la interfaz

/** Prioridades del colono (una por oficio de SKILLS). No cambia el estado. */
export function readPriorities(sim: Sim, st: SystemsState, a: number): number[] {
  const out = new Uint8Array(NUM_SKILLS);
  if (a >= 0 && a < st.extra.capacity && st.extra.prioName[a] === sim.agents.nameId[a])
    out.set(st.extra.prio.subarray(a * NUM_SKILLS, (a + 1) * NUM_SKILLS));
  else if (a >= 0 && a < sim.agents.count) defaultPriorities(sim, a, out);
  else out.fill(DEFAULT_PRIORITY);
  return Array.from(out);
}

const NOUN: Record<string, string> = { roca: "la roca", tierra: "la tierra", mineral: "el mineral", hongos: "los hongos" };

export function taskLabel(sim: Sim, st: SystemsState, a: number): string {
  const ag = sim.agents;
  if (a < 0 || a >= ag.count || ag.tier[a] === Tier.Free) return "";
  const act = ag.activity[a];
  if (act === Activity.Dead) return "Muerto";
  const people = sim.people;
  if (people?.inBreak(ag.nameId[a])) return `En crisis: ${people.card(ag.nameId[a]).breakState ?? "fuera de sí"}`;
  if (act === Activity.Sleeping) return "Durmiendo";
  const rest = people?.resting?.(ag.nameId[a]);
  if (rest && act !== Activity.Eating && !(a < st.extra.capacity && st.extra.drafted[a] === 1)) return rest;
  if (act === Activity.Eating) return "Comiendo";
  if (a < st.extra.capacity && st.extra.drafted[a] === 1) return st.extra.hasPath(a) ? "Reclutado: moviéndose" : "Reclutado";
  const id = ag.job[a];
  if (id >= 0 && st.jobs.target[id] >= 0) {
    if (st.jobs.kind[id] === JOB_BURY) return act === Activity.Working ? "Cavando una tumba" : (st.llevaLabel?.(a) ?? "Caminando hacia el difunto");
    if (st.jobs.kind[id] === JOB_FORAGE) return act === Activity.Working ? "Recolectando hongos silvestres" : "Buscando comida";
    const custom = st.jobs.custom[st.jobs.kind[id]];
    if (custom) return custom.labelAt ? custom.labelAt(act === Activity.Working, st.jobs.target[id]) : custom.label(act === Activity.Working);
    const name = TILE_INFO[sim.map.tiles[st.jobs.target[id]]].name;
    const stair = st.jobs.kind[id] === Mark.Stair;
    if (act === Activity.Working && !stair) {
      // Fase 4: dice qué piedra o qué planta (materials.ts).
      const md = MATERIAL_DEFS[sim.map.mats[st.jobs.target[id]]];
      if (md?.kind === "planta") return md.name === "árbol" ? "Talando un árbol" : `Cortando ${md.name}`;
      if (md && md.kind !== "ninguno" && md.kind !== "comida" && md.kind !== "cubierta") return `Excavando ${md.name}`;
    }
    if (act === Activity.Working) return stair ? "Tallando escalera" : `Excavando ${name}`;
    return `Caminando hacia ${stair ? "la escalera" : (NOUN[name] ?? name)}`;
  }
  // Con hambre y el almacén vacío no está "sin hacer nada": busca qué comer (REV2-01).
  if (ag.hunger[a] >= HUNGER_EAT && sim.stock.food <= 0) return "Buscando comida";
  if (people?.lifeStage?.(ag.nameId[a]) === 0) return act === Activity.Walking ? "Siguiendo a los mayores" : "Jugando y aprendiendo";
  // El saber (fase 5): quien está asignado a una línea, en sus ratos libres, indaga.
  const inquiry = sim.saber?.inquiryOf?.(ag.nameId[a]);
  if (inquiry) return `Indagando: ${inquiry.charAt(0).toLowerCase()}${inquiry.slice(1)}`;
  // Autonomía, tramo 5 (puestos.ts): en el rato libre camina al lugar de reunión ("Rato libre: va al fuego").
  const libre = st.libreLabelHook ? st.libreLabelHook(a, act === Activity.Walking) : null;
  if (libre && act === Activity.Walking) return libre;
  if (act === Activity.Walking) return "Paseando";
  // Autonomía, tramo 1: en el rato libre, lo que people/ ya calcula (charla, rezo, tallar) en vez de "Sin hacer nada".
  const ocio = act === Activity.Idle ? people?.ocio?.(ag.nameId[a]) : null;
  if (ocio) return ocio;
  if (libre) return libre;
  // Tramo 5: quien tiene puesto y nada que hacer lo dice ("Sin trabajo en su puesto: obras").
  const puesto = st.puestoNombreHook ? st.puestoNombreHook(a) : null;
  if (puesto) return PUESTOS.sinTrabajo(puesto);
  return "Sin hacer nada";
}

// ------------------------------------------------------------------ persistencia

/**
 * Formato de serializeSystems (little-endian), versión SYSTEMS_SAVE_VERSION:
 *   u32 magia "SIST" · u16 versión · u16 nSkills · u32 count
 *   por colono (count): i32 prioName · u8 reclutado · u8[nSkills] prioridades
 * Los reclamos de trabajos, caminos y esperas van en el bloque "vivo" (src/core/vivo.ts, systems/vivo.ts).
 * Si al cargar hay más oficios que en la partida, los nuevos quedan en DEFAULT_PRIORITY (la pesca, en la de la
 * agricultura: antes era de ella).
 */
export const SYSTEMS_SAVE_VERSION = 1;
const SYS_MAGIC = 0x54534953; // "SIST"

export function serialize(sim: Sim, st: SystemsState): ArrayBuffer {
  st.extra.ensure(sim.agents);
  const n = sim.agents.count;
  const per = 4 + 1 + NUM_SKILLS;
  const buf = new ArrayBuffer(12 + n * per);
  const dv = new DataView(buf);
  dv.setUint32(0, SYS_MAGIC, true);
  dv.setUint16(4, SYSTEMS_SAVE_VERSION, true);
  dv.setUint16(6, NUM_SKILLS, true);
  dv.setUint32(8, n, true);
  const ex = st.extra;
  let o = 12;
  for (let a = 0; a < n; a++) {
    dv.setInt32(o, ex.prioName[a], true);
    dv.setUint8(o + 4, ex.drafted[a]);
    for (let s = 0; s < NUM_SKILLS; s++) dv.setUint8(o + 5 + s, ex.prio[a * NUM_SKILLS + s]);
    o += per;
  }
  return buf;
}

/** Comprueba un bloque de serialize() sin aplicarlo. Lanza Error si está dañado. */
export function validateBlob(buf: ArrayBuffer): void {
  const dv = new DataView(buf);
  if (buf.byteLength < 12 || dv.getUint32(0, true) !== SYS_MAGIC) throw new Error("Estado de sistemas inválido.");
  const ver = dv.getUint16(4, true);
  if (ver !== SYSTEMS_SAVE_VERSION) throw new Error(`Versión de estado de sistemas no soportada: ${ver}.`);
  if (buf.byteLength < 12 + dv.getUint32(8, true) * (4 + 1 + dv.getUint16(6, true))) throw new Error("Estado de sistemas truncado.");
}

export function restore(sim: Sim, st: SystemsState, buf: ArrayBuffer): void {
  const dv = new DataView(buf);
  if (buf.byteLength < 12 || dv.getUint32(0, true) !== SYS_MAGIC) throw new Error("Estado de sistemas inválido.");
  const ver = dv.getUint16(4, true);
  if (ver !== SYSTEMS_SAVE_VERSION) throw new Error(`Versión de estado de sistemas no soportada: ${ver}.`);
  const ns = dv.getUint16(6, true);
  const n = dv.getUint32(8, true);
  const per = 4 + 1 + ns;
  if (buf.byteLength < 12 + n * per) throw new Error("Estado de sistemas truncado.");
  const ex = st.extra;
  ex.ensure(sim.agents);
  st.syncedTierVersion = -1; // las filas cargadas se vuelven a comparar en el próximo tick
  const lim = Math.min(n, ex.capacity);
  let o = 12;
  for (let a = 0; a < lim; a++) {
    ex.prioName[a] = dv.getInt32(o, true);
    ex.drafted[a] = dv.getUint8(o + 4) ? 1 : 0;
    for (let s = 0; s < NUM_SKILLS; s++) ex.prio[a * NUM_SKILLS + s] = s < ns ? Math.min(4, dv.getUint8(o + 5 + s)) : DEFAULT_PRIORITY;
    // Partida de antes de la pesca: su prioridad es la que tenía la agricultura (pescar era de ella).
    if (ns <= SKILL_PESCA) ex.prio[a * NUM_SKILLS + SKILL_PESCA] = ex.prio[a * NUM_SKILLS + SKILL_AGRICULTURA];
    ex.speed[a] = 100;
    o += per;
  }
}
