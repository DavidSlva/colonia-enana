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
      skip: ["syncedTier", "syncedTierVersion", "enfermeria", "pasoHook", "puestoHook", "libreHook", "libreLabelHook", "puestoNombreHook"], // pasoHook: gancho del fuego (caos), se rehace desde su bloque; los del tramo 5 (puestos.ts), igual
      nested: { jobs: { refs: ["map"], skip: ["jobAt", "custom"] } },
    },
    () => {
      // Derivados: casilla → trabajo, y las prioridades se vuelven a comparar en el próximo tick.
      const j = st.jobs;
      j.jobAt.fill(-1);
      for (let id = 0; id < j.high; id++) if (j.target[id] >= 0) j.jobAt[j.target[id]] = id;
      st.syncedTierVersion = -1;
    },
  );
  liveRegister(sim, "asignacion", p.assigner, { refs: MODULE_REFS });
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
