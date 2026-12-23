/**
 * Entierros (auditoría de la fase 2, #8; decisión del 2026-12-18 en docs/decisiones.md).
 *
 * Cada cadáver (colono con Activity.Dead) recibe un trabajo JOB_BURY sobre su casilla, del oficio
 * construcción: un enano va hasta él, cava una tumba simple en el sitio durante BURY_WORK_TICKS y el
 * cuerpo se retira del mapa (su ranura de colono queda libre). Así deja de dar "Pasó junto a un muerto sin sepultura", y
 * quienes están cerca (y el sepulturero) reciben "Le dimos sepultura a {o}".
 *
 * Los trabajos de entierro no salen de marcas ni se guardan: este sistema los vuelve a crear (por
 * ejemplo, después de cargar una partida) para cada cadáver sin trabajo. Recorre los colonos en orden
 * de id (determinista).
 */
import { Activity, Tier } from "../agents";
import type { Sim } from "../sim";
import type { SystemsState } from "./state";
import { JOB_BURY } from "./worktypes";
import { vistaGanchos } from "./vista-ganchos";

/** Ticks de trabajo (a velocidad 100 %) para cavar la tumba. */
export const BURY_WORK_TICKS = 30;
/** Cada cuántos ticks se buscan cadáveres sin trabajo de entierro. */
export const BURY_SCAN_PERIOD = 20;
/** Distancia (Chebyshev, mismo nivel) a la que se recibe "Le dimos sepultura". */
const BURY_THOUGHT_RANGE = 8;

/**
 * El sitio ideal (sitio.ts, 2026-12-23): las tumbas apartadas. `llevar` decide, al terminar el trabajo junto al
 * cadáver, si quien lo entierra lo lleva a un sitio apartado (true: ya salió con él; el entierro queda para allá);
 * `llevando` dice si el cuerpo va en brazos (no se le crea otro entierro donde está).
 */
export interface EntierroGanchos {
  llevar(pos: number, body: number, digger: number): boolean;
  llevando(body: number): boolean;
}
const ganchos = new WeakMap<Sim, EntierroGanchos>();
export function ponerEntierroGanchos(sim: Sim, g: EntierroGanchos): void {
  ganchos.set(sim, g);
}

/** Crea un trabajo de entierro para cada cadáver que no lo tenga (si su casilla está libre de trabajos). */
export function scanCorpses(sim: Sim, st: SystemsState): void {
  const ag = sim.agents;
  const jobs = st.jobs;
  const g = ganchos.get(sim);
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] === Tier.Free || ag.activity[a] !== Activity.Dead) continue;
    if (g?.llevando(a)) continue; // lo llevan a las tumbas: su entierro es allá
    const pos = ag.pos[a];
    if (jobs.jobAt[pos] >= 0) continue; // ya tiene entierro (u otro trabajo en la casilla: espera)
    jobs.create(pos, JOB_BURY);
  }
}

/** Cadáver (colono muerto) en la casilla, el de menor id; -1 si no hay. */
function corpseAt(sim: Sim, pos: number): number {
  const ag = sim.agents;
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== Tier.Free && ag.activity[a] === Activity.Dead && ag.pos[a] === pos) return a;
  return -1;
}

/**
 * Termina un entierro en `pos` hecho por el colono `digger`: retira el cadáver, avisa y da el
 * pensamiento "sepultura" a los vivos cercanos. El trabajo ya se quitó del tablero.
 */
export function buryAt(sim: Sim, pos: number, digger: number): void {
  const ag = sim.agents;
  const body = corpseAt(sim, pos);
  if (body < 0) return;
  if (ganchos.get(sim)?.llevar(pos, body, digger)) return;
  const dead = ag.nameId[body];
  const deadName = sim.names[dead] ?? "un colono";
  const diggerName = sim.names[ag.nameId[digger]] ?? "Un colono";
  // Fase 6e, tajada 3: con el rito, la tumba lleva su piedra (systems/vista.ts) y los cercanos lo despiden con ella.
  const rito = vistaGanchos(sim)?.tumba(pos, dead, digger) ?? false;
  ag.remove(body);
  sim.say(rito ? `${diggerName} enterró a ${deadName} y le puso su piedra.` : `${diggerName} enterró a ${deadName}.`);
  const people = sim.people;
  if (!people) return;
  const m = sim.map;
  const plane = m.w * m.h;
  const z = (pos / plane) | 0;
  const x = pos % m.w;
  const y = ((pos - z * plane) / m.w) | 0;
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] === Tier.Free || ag.activity[a] === Activity.Dead) continue;
    const p = ag.pos[a];
    const pz = (p / plane) | 0;
    const px = p % m.w;
    const py = ((p - pz * plane) / m.w) | 0;
    const near = pz === z && Math.abs(px - x) <= BURY_THOUGHT_RANGE && Math.abs(py - y) <= BURY_THOUGHT_RANGE;
    if (near || a === digger) people.addThought(ag.nameId[a], rito ? "despedida_rito" : "sepultura", dead);
  }
}
