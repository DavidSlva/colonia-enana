/**
 * Qué objetos de los sistemas tienen estado vivo (src/core/vivo.ts) y cómo se recorren. Lo llama registerSystems
 * al final, con todo instalado.
 *
 * Los campos que no se guardan son referencias (la Sim, el mapa, el buscador de caminos, flujos de azar, que ya se
 * guardan aparte) o derivados que se rehacen idénticos: `jobAt` (sale de `target`), la vista de 32 bits de las
 * marcas y las listas N0/N1 de los colonos.
 */
import { METRIC_CHUNK_FIELDS } from "../events/metrics";
import type { Sim } from "../sim";
import { liveRegister } from "../vivo";
import type { SystemsState } from "./state";
import { NUM_SKILLS, SKILL_AGRICULTURA, SKILL_PESCA, skillOfMark } from "./worktypes";
import { SKILLS_BASE } from "../people/api";
import type { Assigner } from "./assign";
import type { Flight } from "./flight";
import type { Forager } from "./forage";
import type { ReachWatch } from "./reach";
import type { StoneAge } from "./stoneage";
import type { Crew } from "./n1";
import { People, SAVED_COLUMNS } from "../people/people";
import { eventsOf } from "../events";

export interface LiveParts {
  st: SystemsState;
  assigner: Assigner;
  flight: Flight;
  forager: Forager;
  reach: ReachWatch;
  stone: StoneAge;
  crew: Crew;
}

const MODULE_REFS = ["sim", "st", "pf", "rng"];

export function registerLiveState(sim: Sim, p: LiveParts): void {
  const ag = sim.agents as unknown as { listVersion: number };
  // Colonos: lo que el guardado binario no lleva o pisa al cargar (trabajo, actividad, progreso), la lista de
  // ranuras libres (en el orden en que se liberaron: decide en qué ranura cae el próximo que nace) y la capacidad.
  liveRegister(sim, "colonos", sim.agents, { skip: ["n0", "n1", "n0Count", "n1Count", "listVersion", "listTier", "listCount"] }, () => {
    ag.listVersion = -1;
  });
  // Mapa: contadores de cambios (versión, registro circular para el buscador de caminos, huertos). La cubierta sale
  // del lugar y `matsVersion` es solo para la pantalla.
  // Fase 6c: los registros de casillas tocadas y de agua, la pista de marcas y los huertos por página son derivados (los
  // que los leen rehacen todo al cargar; la pista nace en 1 y los huertos por página se cuentan de nuevo). Vista 3D: el
  // registro de marcas y materiales (`vistaLog`, `vistaSeq`) es solo para la pantalla. De quién es cada marca
  // (`deSistema`) va en su propio bloque "marcas" (sim.ts) y `porJugador` solo vale mientras se aplica una orden.
  liveRegister(sim, "mapa", sim.map, { skip: ["tiles", "marks", "mats", "deSistema", "porJugador", "cover", "matsVersion", "tileLog", "waterLog", "markHint", "farmPg", "vistaLog", "vistaSeq"] });
  const st = p.st;
  liveRegister(
    sim,
    "sistemas",
    st,
    {
      deep: ["jobs", "extra"],
      // Enfermería (EZ0): `enfermeria` es un gancho (ENFERMERIA_NULA o el de E1), no estado: su estado va en su bloque.
      skip: ["syncedTier", "syncedTierVersion", "enfermeria", "pasoHook", "puestoHook", "libreHook", "libreLabelHook", "puestoNombreHook", "comerExtra", "racionDesde"], // comerExtra: la media ración de la sequía (parte 2), la pone su bloque "sequia"; pasoHook: gancho del fuego (caos), se rehace desde su bloque; los del tramo 5 (puestos.ts), igual
      nested: { jobs: { refs: ["map"], skip: ["jobAt", "custom"] } },
    },
    () => {
      // Derivados: casilla → trabajo, y las prioridades se vuelven a comparar en el próximo tick.
      const j = st.jobs;
      j.jobAt.fill(-1);
      for (let id = 0; id < j.high; id++) if (j.target[id] >= 0) j.jobAt[j.target[id]] = id;
      st.syncedTierVersion = -1;
      pescaEnLoViejo(st);
    },
  );
  liveRegister(sim, "asignacion", p.assigner, { refs: MODULE_REFS }, () => {
    // La pesca por su cuenta: la máscara por oficio de una partida de antes de la pesca es más corta (se rehace en cada
    // búsqueda: basta con el largo).
    const as = p.assigner as unknown as { mask: Uint8Array };
    if (as.mask.length < NUM_SKILLS) as.mask = new Uint8Array(NUM_SKILLS);
  });
  liveRegister(sim, "huida", p.flight, { refs: MODULE_REFS });
  liveRegister(sim, "recoleccion", p.forager, { refs: MODULE_REFS });
  liveRegister(sim, "acceso", p.reach, { refs: MODULE_REFS });
  liveRegister(sim, "piedra", p.stone, { deep: ["fauna"] });
  liveRegister(sim, "cuadrilla", p.crew, { refs: MODULE_REFS });
  // Personas: lo que no está en su bloque "personas" (cachés por día, la grilla de vecinos, nacimientos en curso).
  // Las columnas y la capacidad van en su bloque; la caché de nombres de pila es por tick y largo exacto.
  if (sim.people instanceof People)
    liveRegister(sim, "personas", sim.people, { refs: ["sim"], skip: [...SAVED_COLUMNS, "capacity", "culture", "count", "firstCache", "firstTick", "firstLen", "charlaTick", "charlaCon"] });
  // Eventos: métricas con sus recuentos por nivel (se recalculan solo los niveles que cambiaron) y el censo del director.
  const ev = eventsOf(sim);
  if (ev) {
    // Las cuentas por bloque (fase 6c) son derivadas del mapa: se recuentan al cargar (los niveles sí se guardan).
    const met = ev.ctx.metrics;
    liveRegister(
      sim,
      "eventos.metricas",
      met,
      { refs: ["sim", "st", "people"], skip: ["stamp", "stampId", "stack", ...METRIC_CHUNK_FIELDS] },
      () => met.recountChunksLater(),
    );
    liveRegister(sim, "eventos.director", ev.director, { refs: ["ctx", "rng"], skip: ["yearTick", "yearLen", "yearCount"] });
    liveRegister(sim, "eventos.encargos", ev.goals, { refs: ["ctx", "rng"] });
  }
}

/**
 * La pesca por su cuenta (2026-12-25): una partida guardada antes de que la pesca fuera oficio trae las prioridades y
 * los trabajos abiertos por oficio con SKILLS_BASE columnas. Las prioridades se ensanchan (la pesca, con la de la
 * agricultura, como en el bloque "sistemas") y los trabajos de pescar y de la nasa pasan a la pesca.
 */
function pescaEnLoViejo(st: SystemsState): void {
  const ex = st.extra;
  if (ex.capacity > 0 && ex.prio.length === ex.capacity * SKILLS_BASE) {
    const prio = new Uint8Array(ex.capacity * NUM_SKILLS);
    for (let a = 0; a < ex.capacity; a++) {
      prio.set(ex.prio.subarray(a * SKILLS_BASE, (a + 1) * SKILLS_BASE), a * NUM_SKILLS);
      prio[a * NUM_SKILLS + SKILL_PESCA] = prio[a * NUM_SKILLS + SKILL_AGRICULTURA];
    }
    ex.prio = prio;
  }
  const j = st.jobs;
  if (j.openBySkill.length < NUM_SKILLS) {
    const open = new Int32Array(NUM_SKILLS);
    for (let id = 0; id < j.high; id++) {
      if (j.target[id] < 0) continue;
      j.skill[id] = skillOfMark(j.kind[id]);
      if (j.claim[id] < 0) open[j.skill[id]]++;
    }
    (j as { openBySkill: Int32Array }).openBySkill = open;
  }
}
