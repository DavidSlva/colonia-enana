/**
 * Lo que lleva cada enano en la mano (fase 6e, cimiento 19: "lo que se sabe se ve"). Corre en el worker al armar la
 * foto: sale del trabajo que hace (o al que va), de la pieza que lleva (fase 6g: src/core/elaboracion, con su tinte,
 * brillo, mella y vuelta de cuerda; en partidas sin ese módulo, `toolDur` de stoneage.ts) y de lo que sabe ESA persona
 * (saber: `knows`, para lo que no es pieza: la punta endurecida, la cuerda del arpón, el cesto sin pieza). Solo lee el
 * núcleo; el núcleo no sabe nada de esto.
 *
 * Costo: por colono visible, una lectura del tablero de trabajos y como mucho dos bits del saber. Sin listas nuevas.
 */
import { Activity } from "../core/agents";
import { Mark } from "../core/map";
import type { Sim } from "../core/sim";
import { saberOf } from "../core/saber";
import { stoneAgeOf, systemsState, isDrafted } from "../core/systems";
import {
  JOB_BURY, JOB_CARVE, JOB_COCER, JOB_COOK, JOB_COSECHAR, JOB_ESCARDAR, JOB_FISH, JOB_FORAGE, JOB_FUEL, JOB_HUNT, JOB_SEMBRAR,
  JOB_POZO, JOB_ACEQUIA, JOB_CAMA, JOB_NASA, JOB_TAPAR, JOB_ACARREO,
} from "../core/systems/worktypes";
import { elaboracionOf, formaDeTrabajo } from "../core/elaboracion";
import { DESCUBRIMIENTOS } from "../content/saber";
import { Forma } from "../content/formas";
import { Hand, gearKey } from "../art/dwarf";

/** Índice de cada descubrimiento en el saber (el mismo orden que DESCUBRIMIENTOS). */
const IDX: Record<string, number> = Object.fromEntries(DESCUBRIMIENTOS.map((d, i) => [d.id, i]));

/**
 * La mano según el trabajo (`kind` de JobBoard; -1 sin trabajo), la actividad, si tiene herramienta de piedra y lo
 * que sabe la persona. Pura: la usan el worker y las pruebas.
 */
export function handFor(kind: number, activity: number, hasTool: boolean, knows: (id: string) => boolean, pulida?: boolean): Hand {
  if (kind < 0 || (activity !== Activity.Working && activity !== Activity.Walking && activity !== Activity.Idle)) return Hand.None;
  switch (kind) {
    case Mark.Dig:
    case Mark.Stair:
    case JOB_POZO:
    case JOB_ACEQUIA:
      // Lasca y filo: sin herramienta tallada se cava a mano. Piedra pulida: la cabeza del pico brilla (6g: si el pico
      // que lleva es pulido; sin elaboración, si la persona lo sabe).
      if (!hasTool) return kind === JOB_POZO || kind === JOB_ACEQUIA ? Hand.DigStick : Hand.Bare;
      return (pulida ?? knows("piedra_pulida")) ? Hand.PickPolished : Hand.PickStone;
    case JOB_SEMBRAR:
    case JOB_ESCARDAR:
      // Fase 6g (G4): la azada; sin ella, a mano.
      return hasTool ? Hand.Hoe : Hand.Bare;
    case JOB_COSECHAR:
      return hasTool ? Hand.Sickle : Hand.Bare;
    case JOB_COCER:
      return Hand.Clay;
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
    // CIE6-15: rehacer la cama del bancal es cargar tierra y estiércol; la nasa es un cesto que se tiende en el agua;
    // tapar una filtración es echar barro (y piedra). Regar espera el odre o la vasija de la 6g (ficha G4).
    case JOB_CAMA:
    case JOB_ACARREO: // zona de cantera: la piedra a la despensa
      return Hand.Carry;
    case JOB_NASA:
      return Hand.Basket;
    case JOB_TAPAR:
      return Hand.Clay;
  }
  return Hand.None;
}

/**
 * Fase 6g: la clave completa de la mano del colono `a` (A_GEAR: `gearKey` de src/art/dwarf.ts): la mano y, si la
 * herramienta es una pieza de la elaboración, su tinte, su brillo, su mella y su vuelta de cuerda.
 */
export function gearOf(sim: Sim, a: number): number {
  const h = handOf(sim, a);
  // Fase 9, tramo 9c: quien se arma lleva el arma, la rodela y el casco (src/core/elaboracion/armas.ts): el reclutado
  // siempre; la guardia y los demás armados cuando no tienen herramienta en la mano (vigilan, caminan, descansan).
  const ar = elaboracionOf(sim)?.armas;
  if (ar && (h === Hand.None || isDrafted(sim, a))) {
    const g = ar.gear(a);
    if (g) {
      lastGear = null;
      return g;
    }
  }
  if (h === Hand.None || !lastGear) return h;
  const g = lastGear;
  lastGear = null;
  // Tramo 3: la mano encendida va en el bit de arriba (GEAR_CHISPA de protocol.ts); la hoja no la usa.
  return gearKey(h, g.tinte, g.brillo, g.tramo, g.atada) | (g.encendida ? 0x8000 : 0);
}
let lastGear: ReturnType<NonNullable<ReturnType<typeof elaboracionOf>>["gear"]> = null;

/** La mano del colono `a` (0 = sin dato). */
export function handOf(sim: Sim, a: number): Hand {
  lastGear = null;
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
  cur = saberOf(sim);
  curPerson = ag.nameId[a];
  const el = elaboracionOf(sim);
  if (el) {
    // Fase 6g: la mano sale de lo que lleva. El percutor del tallador es su pieza; las poses (cocinar, haz, tumba) no.
    const f = kind === JOB_CARVE ? Forma.Percutor : formaDeTrabajo(kind);
    const g = f >= 0 ? el.gear(a) : null;
    const has = !!g && g.forma === f;
    const h = handFor(kind, ag.activity[a], has, knowsCur, has ? g.pulida : false);
    // El cesto de la recolección: con pieza, el cesto teñido; sin ella y sabiendo, el de siempre (lo que junta en la falda).
    if (has && h !== Hand.Bare && h !== Hand.None) lastGear = g;
    return h;
  }
  const hasTool = !!stone && a < stone.toolDur.length && stone.toolDur[a] > 0;
  return handFor(kind, ag.activity[a], hasTool, knowsCur);
}

// Sin cierres por colono: la consulta usa la persona del último handOf.
let cur: ReturnType<typeof saberOf>;
let curPerson = -1;
/** Sin módulo del saber (pruebas viejas) se dibuja como si supiera lo de la Piedra Viva y nada más. */
const knowsCur = (id: string): boolean => (cur ? cur.knows(curPerson, IDX[id]) : DESCUBRIMIENTOS[IDX[id]]?.era === "piedra_viva");
