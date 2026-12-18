/**
 * Lo que lleva cada enano en la mano (fase 6e, cimiento 19: "lo que se sabe se ve"). Corre en el worker al armar la
 * foto: sale del trabajo que hace (o al que va), de si tiene una herramienta de piedra (stoneage.ts: `toolDur`) y de
 * lo que sabe ESA persona (saber: `knows`). Solo lee el núcleo; el núcleo no sabe nada de esto.
 *
 * Costo: por colono visible, una lectura del tablero de trabajos y como mucho dos bits del saber. Sin listas nuevas.
 */
import { Activity } from "../core/agents";
import { Mark } from "../core/map";
import type { Sim } from "../core/sim";
import { saberOf } from "../core/saber";
import { stoneAgeOf, systemsState } from "../core/systems";
import { JOB_BURY, JOB_CARVE, JOB_COOK, JOB_FISH, JOB_FORAGE, JOB_FUEL, JOB_HUNT } from "../core/systems/worktypes";
import { DESCUBRIMIENTOS } from "../content/saber";
import { Hand } from "../art/dwarf";

/** Índice de cada descubrimiento en el saber (el mismo orden que DESCUBRIMIENTOS). */
const IDX: Record<string, number> = Object.fromEntries(DESCUBRIMIENTOS.map((d, i) => [d.id, i]));

/**
 * La mano según el trabajo (`kind` de JobBoard; -1 sin trabajo), la actividad, si tiene herramienta de piedra y lo
 * que sabe la persona. Pura: la usan el worker y las pruebas.
 */
export function handFor(kind: number, activity: number, hasTool: boolean, knows: (id: string) => boolean): Hand {
  if (kind < 0 || (activity !== Activity.Working && activity !== Activity.Walking && activity !== Activity.Idle)) return Hand.None;
  switch (kind) {
    case Mark.Dig:
    case Mark.Stair:
      // Lasca y filo: sin herramienta tallada se cava a mano. Piedra pulida: la cabeza del pico brilla.
      return !hasTool ? Hand.Bare : knows("piedra_pulida") ? Hand.PickPolished : Hand.PickStone;
    case JOB_HUNT:
      // Punta endurecida al fuego (se ve negra); si no, punta de lasca con herramienta o palo aguzado sin ella.
      return knows("punta_endurecida") ? Hand.SpearHard : hasTool ? Hand.Spear : Hand.SpearWood;
    case JOB_FISH:
      // Tajada 3: el arpón necesita su punta (la herramienta tallada); sin ella, a mano (agua.ts: Agua.arpon).
      return knows("arpon") && hasTool ? (knows("trenzado") ? Hand.HarpoonCord : Hand.Harpoon) : Hand.Bare;
    case JOB_COOK:
      // Rumbo a la hoguera lleva lo crudo a la espalda; junto al fuego, el espetón.
      return activity === Activity.Walking ? Hand.Carry : Hand.Skewer;
    case JOB_CARVE:
      return Hand.Hammer;
    case JOB_FORAGE:
      return knows("recoleccion") ? Hand.Basket : Hand.Bare;
    case JOB_FUEL:
      return Hand.Stalks;
    case JOB_BURY:
      return Hand.DigStick;
  }
  return Hand.None;
}

/** La mano del colono `a` (0 = sin dato). */
export function handOf(sim: Sim, a: number): Hand {
  const ag = sim.agents;
  const stone = stoneAgeOf(sim);
  // Tajada 3 (stoneage.ts): soplando la brasa al alba, o trayendo la presa al fuego.
  if (stone && (stone.soplan.length || stone.cargan.length)) {
    const act = ag.activity[a];
    if (act !== Activity.Sleeping && act !== Activity.Eating && act !== Activity.Dead) {
      if (stone.soplando(a, sim.tick)) return Hand.Blow;
      if (stone.presaDe(a) >= 0) return Hand.CarryPrey;
    }
  }
  const job = ag.job[a];
  if (job < 0) return Hand.None;
  const st = systemsState(sim);
  if (!st) return Hand.None;
  const kind = st.jobs.kind[job];
  const hasTool = !!stone && a < stone.toolDur.length && stone.toolDur[a] > 0;
  cur = saberOf(sim);
  curPerson = ag.nameId[a];
  return handFor(kind, ag.activity[a], hasTool, knowsCur);
}

// Sin cierres por colono: la consulta usa la persona del último handOf.
let cur: ReturnType<typeof saberOf>;
let curPerson = -1;
/** Sin módulo del saber (pruebas viejas) se dibuja como si supiera lo de la Piedra Viva y nada más. */
const knowsCur = (id: string): boolean => (cur ? cur.knows(curPerson, IDX[id]) : DESCUBRIMIENTOS[IDX[id]]?.era === "piedra_viva");
