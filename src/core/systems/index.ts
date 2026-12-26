/**
 * Registro de sistemas de la simulación (10 Hz, escalonados con period/offset).
 *
 * Orden dentro de un tick (orden de registro):
 *  1. marcas      (cada tick)   barre 1/MARK_SCAN_SLICES del mapa (solo las páginas con marcas: marcas.ts) y crea
 *                               trabajos de marcas nuevas.
 *  2. trabajos    (cada 10)     cancela trabajos cuya marca se quitó o que ya no son válidos.
 *  3. necesidades (cada 10)     hambre, fatiga, comer, dormir, morir (N0).
 *  4. necesidadesN1 (cada 40)   hambre gruesa de los N1 (comen del almacén al instante).
 *  5. asignación  (cada 5)      round-robin acotado sobre colonos ociosos.
 *  6. movimiento  (cada tick)   seguir el camino una casilla, trabajar en el sitio.
 *  7. (huertos)   la comida sale de los bancales (huertos.ts, fase 6f: una tajada cada 50 ticks, el día de cada
 *                               bancal y sus trabajos; se instala al final). CIE6-05: ahí sale también el recuento.
 *  8. entierros   (cada 20)     trabajo de entierro (construcción) para cada cadáver sin uno (burial.ts).
 *  9. huida       (cada 10)     el enano en crisis de huida se aleja del grupo y vuelve al terminar (flight.ts).
 * 10. recoleccion (cada 50)     con poca comida, trabajos de recolección de hongos silvestres (forage.ts).
 *     estaciones  (cada día)    rebrote de hongos silvestres y aviso "Se acerca el invierno" (seasons.ts).
 * 11. acceso      (cada 100)    avisa si lo marcado en un nivel lleva 1 día sin que nadie pueda llegar (reach.ts).
 * 12. fauna, caza, fauna-vida, fuego (cada 5 / 10 / 300 / 100): Era de la Piedra Viva (stoneage.ts).
 * 13. n1-paso (cada tick, 1/8 de los N1), n1-trabajo (cada 50) y n1-importancia (cada 150): la cuadrilla N1 (n1.ts).
 * 14. agua (cada día) y pesca (cada 50): cuencas con nivel, beber, sed ligera y puestos de pesca (agua.ts, fase 6b).
 * 15. obras-reparto y obras-plan (cada día, en ticks distintos) y obras-validar (cada 50): lugares para dormir que la
 *     colonia hace sola y el reparto diario (obras.ts, fase 6a).
 *
 * Órdenes del jugador (control.ts): "priority", "order", "draft" y "move", registradas con sim.onCommand.
 * Las prioridades de cada colono nuevo se inicializan al principio de "movimiento" (cada tick).
 *
 * Determinismo: colonos y trabajos siempre en orden de id; azar solo del flujo sim.stream("trabajos");
 * aritmética entera.
 */
import { installCaos } from "../caos";
import { installSorpresas } from "../caos/sorpresas";
import { installCarros } from "../carros";
import { installExterior, EXTERIOR_BLOB, parseExteriorBlob } from "../exterior";
import { installVecinos, VECINOS_BLOB, parseVecinosBlob } from "../vecinos";
import { installGuerra, GUERRA_BLOB, parseGuerraBlob } from "../guerra";
import { installEnfermeria, parseEnfermeriaBlob } from "../enfermeria";
import { ENFERMERIA_BLOB } from "../enfermeria/api";
import { installCampana } from "../campana";
import { installDefensa } from "../defensa";
import { installHuellas } from "../defensa/huellas";
import { dificultadDe, type DificultadId } from "../../content/dificultad";
import type { Sim } from "../sim";
import { PathFinder } from "../path";
import { installPeople } from "../people";
import { SystemsState } from "./state";
import { validateJobs } from "./jobs";
import { scanMarkPages } from "./marcas";
import { needsDetailed, needsSimple, kill } from "./needs";
import { Assigner } from "./assign";
import { moveAndWork } from "./work";
import { scanCorpses, BURY_SCAN_PERIOD } from "./burial";
import { Flight, FLIGHT_PERIOD } from "./flight";
import { Forager } from "./forage";
import { runSeasons, winterOutlook, winterShortNow, SEASONS_PERIOD, type WinterOutlook } from "./seasons";
import { ReachWatch, REACH_CHECK_PERIOD } from "./reach";
import { checkCaverns } from "./cavernas";
import { TICKS_PER_DAY } from "../calendar";
import { installStoneAge, stoneAgeOf, StoneAge, STONE_BLOB } from "./stoneage";
import { installCrew } from "./n1";
import { installAgua, parseAguaBlob, AGUA_BLOB } from "./agua";
import { parseAguaObrasBlob, AGUA_OBRAS_BLOB } from "./agua-obras";
import { installObras, parseObrasBlob, OBRAS_BLOB } from "./obras";
import { installVista, parseVistaBlob, VISTA_BLOB } from "./vista";
import { installHuertos, parseHuertosBlob, HUERTOS_BLOB } from "./huertos";
import { installElaboracion, parseElabBlob, ELAB_BLOB, elaboracionOf } from "../elaboracion";
import { installConstruir, parseConstruirBlob, CONSTRUIR_BLOB } from "./construir";
import { installAire, parseAireBlob, AIRE_BLOB } from "./aire";
import { installSitio, parseSitioBlob, SITIO_BLOB } from "./sitio";
import { installZonas, parseZonasBlob } from "../zonas";
import { installCanteraZona } from "../zonas/cantera";
import { ZONAS_BLOB } from "../zonas/api";
import { installPlano, parsePlanoBlob, PLANO_BLOB } from "./plano";
import { installCava, parseCavaBlob, CAVA_BLOB } from "./cava";
import { installAutonomia } from "./autonomia";
import { installPescaSola } from "./pesca-sola";
import { installPuestos } from "./puestos";
import { installQuehaceres } from "./quehaceres";
import { installCuidados } from "./cuidados";
import { installRenovar } from "./renovar";
import { installObrasGrandes } from "./obras-grandes";
import { installSalas, salasOf } from "./salas";
import { installOcurrencias } from "./ocurrencias";
import { installCommands, syncAgents, readPriorities, taskLabel, serialize, restore, validateBlob } from "./control";
import { releaseJob } from "./jobs";
import { installWorld, parseWorldBlob, WORLD_BLOB, type WorldChoice } from "../world";
import { installComercio } from "../comercio";
import { installSequia, enlazarSequia, enlazarSequiaEnfermeria } from "../sequia";
import { People } from "../people";
import { Activity } from "../agents";
import { friendlyLoadError } from "../save";
import { liveRestore, parseLiveBlob, LIVE_BLOB } from "../vivo";
import { registerLiveState } from "./vivo";
import { installEvents, parseEventsBlob, parseLoreBlob, eventsOf, EVENTS_BLOB, LORE_BLOB, type EventsOptions } from "../events";
import { installRarezas, parseRarezasBlob, RAREZAS_BLOB } from "../events/rarezas";
import { installSaber, parseSaberBlob, SABER_BLOB } from "../saber";
import { installEscrito } from "../escrito";
import { installEras, parseErasBlob, type ErasOptions } from "../eras";
import { ERAS_BLOB } from "../saber/api";
import { installLengua, parseIdiomaBlob } from "../idioma";
import { installCronica, parseCronicaBlob } from "../cronica";
import { installCaravanas } from "../comercio/caravana";
import { installCiudades, parseCiudadesBlob, CIUDADES_BLOB } from "../ciudades";
import { installIndependencia } from "../ciudades/independencia";
import { CRONICA_BLOB } from "../cronica/api";
import { installSociedad } from "../sociedad";
import { installDioses } from "../dioses";
import { installMaldiciones } from "../dioses/maldiciones";
import { installMagia } from "../magia";
import { installRarezasGuerra } from "../events/rarezas/guerra";
import { IDIOMA_BLOB } from "../cronica/api";
import { installFaunaFantastica, faunaFantasticaAlCargar, parseCriaturasBlob } from "../criaturas/fauna";
import { CRIATURAS_BLOB, GRANDES_BLOB } from "../criaturas/api";
import { installGrandes, parseGrandesBlob } from "../criaturas/grandes";
import { installCrianza } from "../criaturas/crianza";
import { installPiezasCriatura } from "../criaturas/piezas";
import { installMetal } from "../metal";
import { installRarezasEdades } from "../edades/rarezas";
import { installSucio } from "../sucio";
import { installConquista } from "../conquista";
import { installFuerza } from "../fuerza/index";
import { installRayo } from "../rayo/index";
import { installGremios } from "../gremios/index";
import { installVapor } from "../vapor/index";
import { installSellado } from "../sellado/index";
import { installOficiosCriaturas } from "../criaturas/oficios";
import { installRarezasIndustria } from "../industria/rarezas";
import { installHistoria, parseHistoriaBlob, parseSabeBlob, HISTORIA_BLOB, HISTORIA_SABE_BLOB, parseRuinasBlob, RUINAS_BLOB } from "../historia";
import {
  MARK_SCAN_SLICES,
  JOB_VALIDATE_PERIOD,
  NEEDS_PERIOD,
  SIMPLE_NEEDS_PERIOD,
  ASSIGN_PERIOD,
  FORAGE_PERIOD,
} from "./tuning";

import { installMercado } from "../mercado";
import { installHondo } from "../hondo";
import { installMarco } from "../marco";
import { installLiga } from "../mercado/liga";
import { installTren } from "../tren";
import { installBarrios } from "../barrios";
export { SystemsState } from "./state";
export { SYSTEMS_SAVE_VERSION } from "./control";
export { NUM_SKILLS, SKILL_MINERIA, SKILL_AGRICULTURA, SKILL_CONSTRUCCION, ACTIVE_SKILLS, JOB_BURY, JOB_FORAGE, skillOfMark } from "./worktypes";
export * as tuning from "./tuning";
export { stoneAgeOf, stoneAgeSystemOf, foodLowForHunt, stoneAgeView, type StoneAgeView, type AnimalView, HUNT_NEVER, HUNT_WHEN_HUNGRY, HUNT_ALWAYS } from "./stoneage";
export { SPECIES, NUM_SPECIES, Beast } from "./fauna";
export { crewOf, type CrewView } from "./n1";
export { aguaOf, type BasinInfo } from "./agua";
export { obrasOf, type ObraInfo } from "./obras";
export { vistaOf, type MomentoView } from "./vista";
export { huertosOf, type BancalView } from "./huertos";
export { type WinterOutlook } from "./seasons";

const states = new WeakMap<Sim, SystemsState>();
/** El buscador de caminos de cada partida (para los módulos que se instalan fuera de aquí: las ruinas de la 8b). */
const pathfinders = new WeakMap<Sim, PathFinder>();
export function pathfinderOf(sim: Sim): PathFinder | undefined {
  return pathfinders.get(sim);
}
const reaches = new WeakMap<Sim, ReachWatch>();

/**
 * Niveles con marcas que nadie alcanza desde hace `minTicks` o más, con una casilla marcada de cada uno (la regla
 * de reach.ts: la misma para el aviso del registro y para Pendientes, AUD3-10).
 */
export function unreachableLevels(sim: Sim, minTicks: number): { z: number; x: number; y: number }[] {
  return reaches.get(sim)?.unreachable(minTicks) ?? [];
}

/** Estado interno de los sistemas de una Sim (para depurar, pruebas y la interfaz). */
export function systemsState(sim: Sim): SystemsState | undefined {
  return states.get(sim);
}

/** Prioridades de trabajo del colono, una por oficio de SKILLS (0 = no lo hace, 1 = máxima … 4 = mínima). */
export function prioritiesOf(sim: Sim, agent: number): number[] {
  const st = states.get(sim);
  if (!st) return [];
  return readPriorities(sim, st, agent);
}

/** La cuenta del invierno (seasons.ts): comida prevista, días de invierno cubiertos y si alcanza. */
export function winterOutlookOf(sim: Sim): WinterOutlook | null {
  const st = states.get(sim);
  return st ? winterOutlook(sim, st) : null;
}

/** ¿Está reclutado? */
export function isDrafted(sim: Sim, agent: number): boolean {
  const st = states.get(sim);
  return !!st && agent >= 0 && agent < st.extra.capacity && st.extra.drafted[agent] === 1;
}

/** Qué está haciendo el colono, en una frase corta ("Excavando roca", "Durmiendo", "Reclutado"…). */
export function currentTaskLabel(sim: Sim, agent: number): string {
  const st = states.get(sim);
  return st ? taskLabel(sim, st, agent) : "";
}

/**
 * Estado propio de los sistemas que no se reconstruye solo: prioridades y reclutados.
 * Formato documentado en control.ts (magia "SIST", SYSTEMS_SAVE_VERSION). Llamar después de registerSystems.
 */
export function serializeSystems(sim: Sim): ArrayBuffer {
  const st = states.get(sim);
  if (!st) throw new Error("registerSystems no se llamó para esta simulación.");
  return serialize(sim, st);
}

/** Restaura lo guardado por serializeSystems (después de registerSystems y de cargar los colonos). */
export function restoreSystems(sim: Sim, buf: ArrayBuffer): void {
  const st = states.get(sim);
  if (!st) throw new Error("registerSystems no se llamó para esta simulación.");
  restore(sim, st, buf);
}

export interface RegisterOptions {
  /** false: sin la autonomía del tramo 3 (systems/autonomia.ts: comer y sacar piedra solos): todo como antes. */
  autonomia?: false;
  /** false: sin el tramo 5 (systems/puestos.ts: puesto del día y rato libre): todo como antes. */
  puestos?: false;
  /** Autonomía, tramo 6 (obras-grandes.ts): la obra larga desde "Hacen mucho". `false` la apaga. */
  obrasGrandes?: false;
  /** La pesca por su cuenta (pesca-sola.ts): eligen solos dónde pescar desde "Hacen mucho". `false` la apaga. */
  pescaSola?: false;
  /** Salas equipadas, parte 1 (systems/salas.ts): el comedor con mesa y el confort. false lo apaga. */
  salas?: false;
  /** false: sin el marco de la 6c-3 (src/core/marco): el mapa no crece hacia abajo. */
  marco?: false;
  /** false: sin el tramo 10b (src/core/carros; para comparar la huella con y sin él). */
  carros?: false;
  /** false: no instala el módulo de personas (pruebas con un módulo simulado o sin personas). */
  installPeople?: boolean;
  /** false: sin módulo de eventos (director, encargos). Un objeto elige ritmo, dureza o apaga partes. */
  events?: false | EventsOptions;
  /**
   * Mundo (fase 4, src/core/world): la elección del jugador (mundo y celda). Si falta, se rehace del bloque "mundo"
   * de la partida o de `sim.site.worldSeed`; sin nada de eso, no hay mundo (partidas viejas). false: sin mundo.
   */
  world?: false | WorldChoice;
  /** Eras (fase 5, src/core/eras): false las apaga; un objeto pasa opciones (saber de prueba, ajustes de prueba). */
  eras?: false | ErasOptions;
  /** Sucesos raros (fase 6d): false los apaga (pruebas que miden solo las cartas de siempre). */
  rarezas?: false;
  /**
   * Fase 8: dificultad elegida al crear la partida (calmo, clásico, caótico; src/content/dificultad.ts). Pone el ritmo y la
   * dureza del director si `events` no los trae; al cargar manda lo guardado. Sin ella, clásico (lo de antes).
   */
  dificultad?: DificultadId;
  /** Fase 10, tramo 10a: `false` apaga el metal (src/core/metal). */
  metal?: boolean;
  /** "Magia y dioses" (MD1): false = sin dioses (las pruebas que comparan con la partida de antes, T2). */
  dioses?: boolean;
  /** "Magia y dioses" (MD2): false = sin magia (la prueba de que, sin uso, la partida es la de antes). */
  magia?: false;
  /** Fase 8: false apaga el mundo exterior (rumores, huestes, refugiados). */
  exterior?: false;
  /** Enfermería E1 (src/core/enfermeria): false = sin enfermería (las heridas como antes: la prueba "sin enfermería, nada cambia"). */
  enfermeria?: false;
  /** Fase 9, tramo 9d: false apaga la campaña (huestes del mundo y los que marchan; las pruebas que comparan sin ella). */
  campana?: false;
  /** Fase 8e (C1): false apaga la fauna fantástica (pruebas que miden la fauna de antes en un lugar del mundo). */
  criaturas?: false;
  /** Fase 8e (C4): false apaga las Grandes en la partida (con `criaturas: false` también se apagan). */
  grandes?: false;
  /** Fase 8e (C2): false apaga la crianza (la prueba de que sin criados la huella es la de antes). */
  crianza?: false;
  /** Las cadenas entre sistemas (src/core/caos): false las apaga (todo como antes). */
  caos?: false;
  /** Las sorpresas del agua y del comercio (caos/sorpresas.ts, D4 y D6): false las apaga (la prueba de "sin ellas, la de hoy"). */
  caosSorpresas?: false;
  /** Fase 8e (C5): false apaga los oficios, el foso y los ganchos de sucesos raros de las criaturas. */
  oficiosCriaturas?: false;
  /** La colonia que cava sola (cava.ts, 2026-12-24): false = no baja ni abre salas sola (pruebas que miden lo de antes). */
  cava?: false;
  /** Zona de cantera (zonas/cantera.ts): false no la instala (la prueba de "sin zona, la partida de hoy" lo compara). */
  canteraZona?: false;
  /** Los quehaceres (quehaceres.ts, trabajo diario): false no los instala (barrer y ordenar desde "Hacen mucho"). */
  quehaceres?: false;
  /** Obras sin piedra (cuidados.ts): false no las instala (suelos, piezas de sala, jergones y filos, desde "Hacen mucho"). */
  cuidados?: false;
  /** Muros de verdad, parte 5 (renovar.ts): false no la instala (renovar lo viejo al cambiar de era, desde "Hacen mucho"). */
  renovar?: false;
  /** Fase 11, tramo 11e: false no instala el tren ni el telégrafo (src/core/tren; la prueba de la huella lo compara). */
  tren?: false;
  /** Fase 10, tramo 10e: false apaga la moneda, los mercaderes y la liga (la prueba de que sin ellos la huella es la de antes). */
  mercado?: false;
  /** Fase 10, tramo 10h: false apaga los sucesos raros y las cadenas de las eras (la prueba de que sin ellos la huella es la misma). */
  rarezasEdades?: false;
  /** Fase 10, tramo 10c: false no instala el escrito (src/core/escrito; las pruebas de la huella lo comparan). */
  escrito?: false;
  /** Fase 10, tramo 10d (src/core/fuerza): false apaga la fuerza y el agua (pruebas que miden la huella de antes). */
  fuerza?: false;
  /** Fase 10, tramo 10f (src/core/hondo): false apaga lo hondo (sin niveles hondos en el mapa no se instala de todos modos). */
  hondo?: false;
  /** Fase 10, tramo 10g (src/core/gremios): false apaga el hierro, los gremios, el horno alto, el monte y el polvo. */
  gremios?: false;
  /** Fase 11, tramo 11d (src/core/barrios): false apaga los barrios y servicios (pruebas que miden la huella de antes). */
  barrios?: false;
  /** Fase 11, tramo 11i (src/core/industria/rarezas.ts): false apaga los sucesos raros y las cadenas de las eras 7 a 9. */
  industriaRarezas?: false;
  /** Sequías, parte 1 (src/core/sequia): false sin sequías (las pruebas que no tratan de ellas y miden años). */
  sequia?: false;
  /** Autonomía, tramo 8 (systems/ocurrencias.ts): false no instala las ocurrencias (la partida es la de antes). */
  ocurrencias?: false;
  /** Peleas, parte 7 (src/core/defensa/huellas.ts): false no anota dónde hubo choque (la prueba de "todo lo demás igual"). */
  huellas?: false;
  /** Ciudades vecinas, parte 1 (src/core/vecinos): false = los clanes sin era ni ciudad (como antes; para medir). */
  vecinos?: false;
}

export function registerSystems(sim: Sim, opts: RegisterOptions = {}): PathFinder {
  // Partida cargada: se validan todos los bloques ANTES de tocar la simulación, para que un bloque
  // dañado lance aquí y nada quede a medio instalar (AUD2 #4).
  // El error que sale de aquí tiene un mensaje simple para el jugador (LoadError); el técnico va en `detail`.
  const blobs = sim.restoreBlobs;
  let eventsState: ReturnType<typeof parseEventsBlob> | undefined;
  let live: ReturnType<typeof parseLiveBlob> | undefined;
  try {
    if (blobs?.[LIVE_BLOB]) live = parseLiveBlob(blobs[LIVE_BLOB]);
    if (blobs?.["personas"] && !sim.people && opts.installPeople !== false) People.deserialize(blobs["personas"], sim);
    if (blobs?.["sistemas"]) validateBlob(blobs["sistemas"]);
    if (blobs?.[STONE_BLOB]) StoneAge.deserialize(blobs[STONE_BLOB], sim.map.size); // AUD3-03: "piedra" también
    eventsState = blobs?.[EVENTS_BLOB] && opts.events !== false ? parseEventsBlob(blobs[EVENTS_BLOB]) : undefined;
    if (blobs?.[LORE_BLOB] && opts.events !== false) parseLoreBlob(blobs[LORE_BLOB]);
    if (blobs?.[WORLD_BLOB] && opts.world !== false) parseWorldBlob(blobs[WORLD_BLOB]);
    if (blobs?.[SABER_BLOB]) parseSaberBlob(blobs[SABER_BLOB]);
    if (blobs?.[IDIOMA_BLOB]) parseIdiomaBlob(blobs[IDIOMA_BLOB]);
    if (blobs?.[ERAS_BLOB] && opts.events !== false && opts.eras !== false) parseErasBlob(blobs[ERAS_BLOB]);
    if (blobs?.[CRONICA_BLOB]) parseCronicaBlob(blobs[CRONICA_BLOB]);
    if (blobs?.[AGUA_BLOB]) parseAguaBlob(blobs[AGUA_BLOB]);
    if (blobs?.[AGUA_OBRAS_BLOB]) parseAguaObrasBlob(blobs[AGUA_OBRAS_BLOB]);
    if (blobs?.[OBRAS_BLOB]) parseObrasBlob(blobs[OBRAS_BLOB]);
    if (blobs?.[VISTA_BLOB]) parseVistaBlob(blobs[VISTA_BLOB]);
    if (blobs?.[RAREZAS_BLOB] && opts.events !== false) parseRarezasBlob(blobs[RAREZAS_BLOB]);
    if (blobs?.[HUERTOS_BLOB]) parseHuertosBlob(blobs[HUERTOS_BLOB]);
    if (blobs?.[ELAB_BLOB]) parseElabBlob(blobs[ELAB_BLOB]);
    if (blobs?.[CONSTRUIR_BLOB]) parseConstruirBlob(blobs[CONSTRUIR_BLOB]);
    if (blobs?.[AIRE_BLOB]) parseAireBlob(blobs[AIRE_BLOB]);
    if (blobs?.[SITIO_BLOB]) parseSitioBlob(blobs[SITIO_BLOB]);
    if (blobs?.[PLANO_BLOB]) parsePlanoBlob(blobs[PLANO_BLOB]);
    if (blobs?.[CAVA_BLOB]) parseCavaBlob(blobs[CAVA_BLOB]);
    if (blobs?.[ZONAS_BLOB]) parseZonasBlob(blobs[ZONAS_BLOB]);
    if (blobs?.[CIUDADES_BLOB]) parseCiudadesBlob(blobs[CIUDADES_BLOB]);
    if (blobs?.[HISTORIA_BLOB]) parseHistoriaBlob(blobs[HISTORIA_BLOB]);
    if (blobs?.[HISTORIA_SABE_BLOB]) parseSabeBlob(blobs[HISTORIA_SABE_BLOB]);
    if (blobs?.[EXTERIOR_BLOB]) parseExteriorBlob(blobs[EXTERIOR_BLOB]);
    if (blobs?.[VECINOS_BLOB]) parseVecinosBlob(blobs[VECINOS_BLOB]);
    if (blobs?.[RUINAS_BLOB]) parseRuinasBlob(blobs[RUINAS_BLOB]);
    if (blobs?.[GUERRA_BLOB]) parseGuerraBlob(blobs[GUERRA_BLOB]);
    if (blobs?.[ENFERMERIA_BLOB] && opts.enfermeria !== false) parseEnfermeriaBlob(blobs[ENFERMERIA_BLOB]);
    if (blobs?.[CRIATURAS_BLOB]) parseCriaturasBlob(blobs[CRIATURAS_BLOB]);
    if (blobs?.[GRANDES_BLOB]) parseGrandesBlob(blobs[GRANDES_BLOB]);
  } catch (err) {
    throw friendlyLoadError(err);
  }
  // Personas primero: las prioridades iniciales leen sim.people.skillLevel en el tick 1.
  if (!sim.people && opts.installPeople !== false) {
    const peopleBlob = sim.restoreBlobs?.["personas"];
    const people = installPeople(sim, peopleBlob ? { data: peopleBlob } : undefined);
    if (peopleBlob) delete sim.restoreBlobs!["personas"];
    sim.saveHooks.set("personas", () => people.serialize());
  }
  const pf = new PathFinder(sim.map);
  const st = new SystemsState(sim.map, sim.agents);
  states.set(sim, st);
  pathfinders.set(sim, pf);
  const assigner = new Assigner(sim, st, pf);
  const ensure = () => st.extra.ensure(sim.agents);
  installCommands(sim, st, pf);
  // Fase 3: la muerte de vejez pasa por kill (suelta el trabajo, anota la causa y abre la carta).
  if (sim.people instanceof People) sim.people.killHook = (a, cause, why) => kill(sim, st, a, cause, why);

  sim.addSystem({ name: "marcas", period: 1, offset: 0, run: (s) => scanMarkPages(s, st, MARK_SCAN_SLICES) });
  sim.addSystem({ name: "trabajos", period: JOB_VALIDATE_PERIOD, offset: 4, run: (s) => validateJobs(s, st) });
  sim.addSystem({
    name: "necesidades",
    period: NEEDS_PERIOD,
    offset: 1,
    run: (s) => {
      ensure();
      needsDetailed(s, st);
    },
  });
  sim.addSystem({ name: "necesidadesN1", period: SIMPLE_NEEDS_PERIOD, offset: 7, run: (s) => needsSimple(s, st) });
  sim.addSystem({
    name: "asignacion",
    period: ASSIGN_PERIOD,
    offset: 2,
    run: () => {
      ensure();
      assigner.run();
    },
  });
  sim.addSystem({
    name: "movimiento",
    period: 1,
    offset: 0,
    run: (s) => {
      ensure();
      syncAgents(s, st);
      moveAndWork(s, st, pf);
    },
  });
  // Fase 6f, huertos vivos (huertos.ts, se instala abajo): la comida ya no sale sola de cada casilla; la siembran, cuidan
  // y cosechan. CIE6-05: el recuento de huertos (st.farms, farmsDry) también sale de sus bancales.
  // Entierros (trabajo de construcción por cada cadáver) y huidas con efecto visible.
  sim.addSystem({ name: "entierros", period: BURY_SCAN_PERIOD, offset: 3, run: (s) => scanCorpses(s, st) });
  const flight = new Flight(sim, st, pf);
  sim.addSystem({ name: "huida", period: FLIGHT_PERIOD, offset: 5, run: () => flight.run() });
  const forager = new Forager(sim, st, pf);
  sim.addSystem({ name: "recoleccion", period: FORAGE_PERIOD, offset: 8, run: () => forager.run() });
  // Economía de las estaciones (seasons.ts): rebrote de hongos silvestres y la cuenta del invierno, al empezar cada día.
  sim.addSystem({ name: "estaciones", period: SEASONS_PERIOD, offset: 0, run: (s) => runSeasons(s, st) });
  const reach = new ReachWatch(sim, st, pf);
  reaches.set(sim, reach);
  sim.addSystem({ name: "acceso", period: REACH_CHECK_PERIOD, offset: 9, run: () => reach.run() });
  // Fase 4: la primera vez que se llega a un estrato de cavernas queda en la crónica (MAPA-05).
  if (sim.site.cavernDepths.length > 0) sim.addSystem({ name: "cavernas", period: TICKS_PER_DAY, offset: 11, run: (s) => checkCaverns(s, pf) });
  // Fase 3: fauna y caza, fuego y piedra tallada (bloque de guardado "piedra").
  const stone = installStoneAge(sim, st, pf);
  // N1 real y barato (n1.ts): paso, trabajo agregado de la cuadrilla y subidas por importancia.
  const crew = installCrew(sim, st, pf);
  // Fase 6b, agua viva (agua.ts): cuencas con nivel, beber y sed ligera, pesca (bloque "agua").
  installAgua(sim, st, pf);
  // Fase 6a, se acomodan solos (obras.ts): lugares para dormir hechos solos y reparto diario (bloque "obras").
  installObras(sim, st, pf);
  // Fase 6e, lo que se sabe se ve (vista.ts): brasa dormida, primeras veces y tabla de muescas (bloque "vista").
  installVista(sim);
  // Fase 6f, huertos vivos (huertos.ts): bancales con ciclo, granjero, semilla y pestes con señal (bloque "huertos").
  installHuertos(sim, st);
  // Fase 6g, tramo 1 (src/core/elaboracion): herramientas con material, grado y desgaste; repisa, fosa y vasijas.
  installElaboracion(sim, st);
  // Menú 🔨 (construir.ts): Demoler, Pulir y Muro con material; la reserva de piedra por material (bloque "construir").
  installConstruir(sim, st);
  // Fase 6b-3 (aire.ts): humo por cuarto, chimeneas y el viento del día (bloque "aire").
  installAire(sim, st);
  // El sitio ideal (sitio.ts, Ficha 14 de "Construcción"): el evaluador de sitio, la tina que quedó junto a las camas (bloque "sitio-ideal").
  installSitio(sim, st, pf);
  // El plano de la colonia (plano.ts, ficha 15 de Construcción): zonas que crecen con las condiciones (bloque "plano").
  installPlano(sim, st);
  // "Enfermería y zonas", Z1 (src/core/zonas): zonas y destinos del jugador, que el plano, las obras y los caminos
  // respetan. Después del plano y las obras (les pone sus ganchos); su bloque "zonas" nace con la primera zona.
  installZonas(sim, st, pf);
  // La colonia baja y abre sus salas (cava.ts, decisión del 2026-12-24): la bajada y las salas del plano, con fantasma,
  // causa y veto (bloque "cava"). Después del plano, las obras y las zonas (las lee todas). `{ cava: false }` la apaga.
  if (opts.cava !== false) installCava(sim, st, pf);
  // Autonomía, tramo 3 (autonomia.ts): comer y sacar piedra solos desde "Hacen mucho" (la sala del huerto y la cantera
  // las cava la cava; la siembra, buildFarm). Después de la cava (le pone `pedirSala`). `{ autonomia: false }` lo apaga.
  if (opts.autonomia !== false) installAutonomia(sim, st, opts.dificultad);
  // La pesca por su cuenta (pesca-sola.ts, 2026-12-25): desde "Hacen mucho" eligen dónde pescar, con fantasma, causa y
  // veto, y la orilla pescada todos los días se cansa. Después de la autonomía (fila Comer). `{ pescaSola: false }`.
  if (opts.autonomia !== false && opts.pescaSola !== false) installPescaSola(sim, pf);
  // Autonomía, tramo 5 (puestos.ts): el puesto del día y el rato libre desde "Hacen mucho" (ganchos de la asignación y
  // de la ficha). `{ puestos: false }` (o `{ autonomia: false }`) lo apaga.
  if (opts.autonomia !== false && opts.puestos !== false) installPuestos(sim, st, pf);
  // Autonomía, tramo 6 (obras-grandes.ts): el motor de obras (la obra larga; Máxima libertad, el tramo 7). Después de
  // la cava, construir y la autonomía (envuelve sus trabajos y ganchos). `{ obrasGrandes: false }` lo apaga.
  if (opts.autonomia !== false && opts.obrasGrandes !== false && opts.cava !== false) installObrasGrandes(sim, st);
  // Zona de cantera (zonas/cantera.ts, 2026-12-25): la cantera que abren solos va en tu zona de cantera y la piedra se
  // lleva a la despensa. Después de la cava y construir (encadena el digHook). Sin zona de cantera no hace nada.
  if (opts.cava !== false && opts.canteraZona !== false) installCanteraZona(sim, st, pf);
  if (opts.salas !== false && opts.cava !== false) installSalas(sim, st, pf);
  // Trabajo diario (quehaceres.ts, 2026-12-25): barrer el polvo de las salas y las losas y ordenar el almacén, desde
  // "Hacen mucho" y solo para quien está libre. Después de la cava, construir y los puestos (encadena el digHook).
  if (opts.autonomia !== false && opts.quehaceres !== false && opts.cava !== false) installQuehaceres(sim, st);
  // Obras sin piedra (cuidados.ts, 2026-12-25): lo que se gasta con el uso (suelos, piezas de sala, jergones, filos) y
  // lo reponen los libres, con el cupo y el freno de los quehaceres. Después de las salas y los quehaceres.
  if (opts.autonomia !== false && opts.quehaceres !== false && opts.cuidados !== false && opts.cava !== false) installCuidados(sim, st);
  // Muros de verdad, parte 5 (renovar.ts, 2026-12-26): al cambiar de era renuevan solos lo viejo, una obra por vez,
  // cuando sobran piedra y manos (el cupo y el freno de los quehaceres). Después de construir, los quehaceres y las salas.
  if (opts.autonomia !== false && opts.quehaceres !== false && opts.renovar !== false && opts.cava !== false) installRenovar(sim, st);
  // Guardado: el bloque "sistemas" (prioridades, reclutados) entra en la partida.
  sim.saveHooks.set("sistemas", () => serialize(sim, st));
  const blob = sim.restoreBlobs?.["sistemas"];
  if (blob) {
    restore(sim, st, blob);
    delete sim.restoreBlobs!["sistemas"];
  }
  // Lenguas (fase 6, src/core/idioma): antes de los eventos, que ya nombran espíritus, obras y cavernas con ella.
  installLengua(sim, opts.world ? opts.world.world : null);
  // Eventos (director, encargos, métricas): al final, para que vean personas y sistemas instalados.
  if (opts.events !== false) {
    const dif = opts.dificultad ? dificultadDe(opts.dificultad) : null;
    installEvents(sim, { ...(dif ? { ritmo: dif.ritmo, dureza: dif.dureza } : {}), ...(opts.events ?? {}) }, {
      relocate: (a, pos) => {
        const ag = sim.agents;
        releaseJob(sim, st, a);
        st.extra.clearPath(a);
        ag.pos[a] = pos;
        if (ag.activity[a] === Activity.Walking || ag.activity[a] === Activity.Working) ag.activity[a] = Activity.Idle;
      },
      drafted: (a) => a < st.extra.capacity && st.extra.drafted[a] === 1,
      winterShort: (fromSummerStart) => winterShortNow(sim, st, fromSummerStart),
      kill: (a, cause, why) => kill(sim, st, a, cause, why),
      litHearth: () => {
        const sa = stoneAgeOf(sim);
        if (sa) for (let h = 0; h < sa.hearthPos.length; h++) if (sa.hearthFuel[h] > 0) return true;
        return false;
      },
    }, eventsState);
  }
  // Mundo (fase 4): clanes vecinos, migrantes con origen y visitantes. Después de personas y eventos.
  if (opts.world !== false) {
    try {
      installWorld(sim, opts.world);
      // Fase 7c, tratos (src/core/comercio): la carta de trato, la cuenta de favores y la piedra del trato.
      installComercio(sim, () => winterOutlook(sim, st).need);
    } catch (err) {
      throw friendlyLoadError(err);
    }
  }
  // Sequías, parte 1 (src/core/sequia): por región del mundo; sin mundo no se instala. Bloque "sequia" desde la primera.
  if (opts.sequia !== false) installSequia(sim);
  else if (sim.restoreBlobs?.["sequia"]) delete sim.restoreBlobs["sequia"];
  // El saber (fase 5, src/core/saber): portadores, enseñanza, pérdida y líneas de indagación. Después de personas y eventos.
  installSaber(sim, st);
  // Eras (fase 5, src/core/eras): medidores, transición con crisis y retroceso. Después del saber (sim.saber) y de
  // los eventos (métricas, director y crónica).
  if (opts.events !== false && opts.eras !== false) installEras(sim, opts.eras ?? {});
  // Sucesos raros (fase 6d, src/core/events/rarezas): con el director, después de las eras (la era decide el catálogo).
  const ev = opts.events !== false && opts.events?.director !== false ? eventsOf(sim) : undefined;
  if (ev && opts.rarezas !== false) installRarezas(sim, ev.ctx);
  // La crónica (fase 6, src/core/cronica): al final, cuando ya están todas las fuentes. Una partida vieja sin bloque
  // la siembra con la crónica del director, People, la tradición y las eras.
  installCronica(sim);
  // Fase 7, tramo 1 (src/core/sociedad): lo suyo y la herencia, la Voz, la ronda del agua y los bandos. Después de la
  // crónica (anota sus hechos) y de los eventos (encadena su gancho de ánimo). Bloque "sociedad".
  installSociedad(sim);
  // Fase 7b (src/core/ciudades): el pueblo (las otras ciudades dormidas, la expedición). Después de la crónica: le dice
  // de qué ciudad son los hechos de esta partida.
  installCiudades(sim, st, registerSystems);
  // Fase 7c, tramo 2 (src/core/comercio/caravana.ts): caravanas propias, rutas y la deuda que se hereda. Bloque "comercio-rutas".
  installCaravanas(sim, st);
  // Fase 8a (src/core/historia): la historia previa del mundo y lo que la colonia sabe de ella. Después del mundo, el
  // comercio, la tradición y la crónica (deja en ellos el pasado al empezar). Bloques "historia" e "historia-sabe".
  if (opts.world !== false) installHistoria(sim);
  // Fase 8 (src/core/exterior): lo que pasa fuera, los rumores, las huestes y la dificultad (bloque "exterior").
  if (opts.world !== false && opts.exterior !== false) installExterior(sim, opts.dificultad);
  // Sequías, parte 3: la región también se seca (los vecinos pierden la cosecha, piden, la cambian cara, y no llegan
  // los que venían por gusto). Después del mundo exterior y del comercio.
  enlazarSequia(sim);
  // Ciudades vecinas, parte 1 (src/core/vecinos): la era, la tierra cansada, las crisis, las caídas y las hijas de cada
  // clan (bloque "vecinos", del pueblo). Después del exterior (cuenta sus hechos como rumores), el comercio y las caravanas.
  if (opts.world !== false && opts.exterior !== false && opts.vecinos !== false) installVecinos(sim);
  else if (sim.restoreBlobs?.[VECINOS_BLOB]) delete sim.restoreBlobs[VECINOS_BLOB];
  // Enfermería E1 (src/core/enfermeria): atender y llevar, el rincón y la cama de curar, la atención en los dos momentos
  // de las heridas, el triage y la ficha de salud (bloque "enfermeria", solo desde la primera herida). Después de obras,
  // vista, plano y eventos; antes de la guerra (que le pide el desenlace) y del estado vivo (sus trabajos).
  if (opts.enfermeria !== false && opts.events !== false) installEnfermeria(sim, st, pf);
  enlazarSequiaEnfermeria(sim); // Sequías, parte 5: el hambre que trae males, en el hilo de la sequía
  salasOf(sim)?.engancharEnfermeria(); // salas equipadas, parte 2: la lámpara del cuarto de curar y su sala
  // Fase 9a (src/core/guerra): ganas de guerra, enviado, guerra y paz (bloque "guerra"). Después del mundo exterior.
  if (opts.world !== false && opts.exterior !== false) installGuerra(sim, st);
  // Fase 9, tramo 9d (src/core/campana): huestes del mundo, los que marchan y el choque resumido (bloque "campana").
  if (opts.world !== false && opts.exterior !== false && opts.campana !== false) installCampana(sim, st);
  // Fase 8e, tramo C1 (src/core/criaturas/fauna.ts): la fauna fantástica, solo con mundo (bloque "criaturas").
  if (opts.world !== false && opts.criaturas !== false) installFaunaFantastica(sim, st);
  // Fase 8e, tramo C4 (src/core/criaturas/grandes.ts): las Grandes en la partida (bloque y flujo "grandes" solo si las hay).
  if (opts.world !== false && opts.criaturas !== false && opts.grandes !== false) installGrandes(sim, st);
  // Fase 9, tramo 9b (src/core/defensa): la guardia, la defensa que se prepara sola y el choque en la ciudad (bloque
  // "defensa", flujo "choque"). Antes del estado vivo: su trabajo JOB_DEFENSA tiene que existir al restaurarlo.
  installDefensa(sim, st);
  // Peleas, parte 7 (src/core/defensa/huellas.ts): dónde hubo choque, para las huellas de la vista (bloque "huellas"
  // solo desde el primer choque; nadie lo lee para decidir).
  if (opts.huellas !== false) installHuellas(sim);
  // Estado vivo (vivo.ts): trabajos, caminos, cursores, cuadrilla… Guardar a mitad y seguir = no guardar.
  registerLiveState(sim, { st, assigner, flight, forager, reach, stone, crew });
  if (live) {
    delete sim.restoreBlobs![LIVE_BLOB];
    liveRestore(sim, live);
  }
  // Fase 6g: una partida vieja migra sus herramientas a piezas cuando ya está todo cargado (también el estado vivo).
  elaboracionOf(sim)?.alCargar();
  // 8e (C1): la política de caza llega a todas las especies después de liveRestore (el bloque "vivo" la deja del largo guardado).
  faunaFantasticaAlCargar(sim);
  // "Magia y dioses", MD1 (src/core/dioses): los espíritus que despiertan. Al final de todo (después del estado vivo):
  // su bloque "dioses" nace solo cuando hay algo que guardar y así queda en el mismo lugar del archivo al cargarlo.
  const diosesMod = opts.events !== false && opts.dioses !== false ? installDioses(sim, st, opts.dificultad) : null;
  // MD3 (src/core/dioses/maldiciones.ts y reliquias.ts): profanación, maldiciones y reliquias, justo después de los
  // dioses; su bloque "maldiciones" nace con la primera maldición o reliquia.
  if (diosesMod) installMaldiciones(sim, st, diosesMod);
  // "Magia y dioses", MD2 (src/core/magia): Ruego, Marcas y Vigilia. Después de los dioses (el Ruego los usa); su
  // bloque "magia" nace con el primer uso de lo arcano.
  if (opts.events !== false && opts.magia !== false) installMagia(sim, opts.dificultad, st);
  // Fase 8e, tramo C2 (src/core/criaturas/crianza.ts): domar y criar. Al final de todo: su bloque "crianza" nace con el
  // primer criado y así queda en el mismo lugar del archivo al cargarlo. Sin criados no corre ni se guarda.
  if (opts.criaturas !== false && opts.crianza !== false) installCrianza(sim, st);
  // Fase 9, tramo 9g (src/core/events/rarezas/guerra.ts): sucesos raros de guerra y la crónica de la guerra. Al final:
  // lee la guerra, la defensa, la campaña, la fauna y los dioses; su estado va dentro del bloque "rarezas".
  installRarezasGuerra(sim, st);
  // Fase 9, tramo 9e (src/core/ciudades/independencia.ts): la independencia de las hijas y la guerra civil. Al final:
  // envuelve el enlace de la campaña; su bloque "independencia" nace con la primera declaración.
  installIndependencia(sim, st);
  // Fase 8e, tramo C5 (src/core/criaturas/oficios.ts): materia, oficios, foso, campana y ganchos de sucesos raros de
  // las criaturas. Después de la crianza (encadena su abatidaHook; sin crianza no hay materia, lo demás corre); su
  // bloque nace con lo primero que guarda.
  if (opts.criaturas !== false && opts.oficiosCriaturas !== false) installOficiosCriaturas(sim);
  // Fase 8e, tramos C5b, C5c y C5d (src/core/criaturas/piezas.ts): la materia de criatura en el trato, el abrigo y las
  // armaduras, y los trofeos con nombre. Sin bloque propio; sin crianza no hace nada.
  if (opts.criaturas !== false) installPiezasCriatura(sim);
  // Fase 10, tramo 10a (src/core/metal): carbonera, fundición, bronce y fuego contra la roca. Al final, después de la
  // crianza y de los oficios de las criaturas; su bloque "metal" nace con lo primero que la colonia sabe del Bronce.
  if (opts.metal !== false) installMetal(sim, st, opts.dificultad);
  // Fase 10, tramo 10c (src/core/escrito): runas, archivo, saber dormido y libros. Sin runas sabidas no hace nada ni
  // guarda; su bloque "escrito" nace con la primera piedra. Orden de la fase 10: metal, carros, escrito, fuerza…
  if (opts.escrito !== false) installEscrito(sim);
  // Fase 10, tramo 10d (src/core/fuerza): ruedas, molinos, norias, tornillos, presas, compuertas, bomba y redes de
  // fuerza. Al final: envuelve AguaObras.farmSource en la instancia; sin un saber del tramo no corre ni guarda nada.
  if (opts.fuerza !== false) installFuerza(sim, st, opts.dificultad);
  // Fase 10, tramo 10e (src/core/mercado): la moneda, los mercaderes, las ciudades libres y los caminos de túnel. En el
  // orden de la fase 10 (metal, carros, escrito, fuerza, mercado, hondo, gremios, rarezas) y después de la
  // independencia (encadena su línea del 🏘 Pueblo). Sus bloques nacen con lo primero que pasa.
  if (opts.mercado !== false) {
    installMercado(sim);
    installLiga(sim);
  }
  // Fase 10, tramo 10f (src/core/hondo): capas hondas, roca tibia, bocas del Mar de Brasa y la mina que cruje. En el
  // orden de la fase 10, después del mercado. Perezoso: sin niveles hondos en el mapa (hoy 128 × 128 × 10) no se instala.
  if (opts.hondo !== false) installHondo(sim, st, opts.dificultad);
  // Fase 6c-3 (src/core/marco): "el fondo se abre al bajar" (la escalera que llega al último nivel abre 8 más si la era
  // lo permite). Solo en mapas de 10 niveles o más; `{ marco: false }` lo apaga.
  if (opts.marco !== false) installMarco(sim);
  // Las cadenas entre sistemas (src/core/caos, 2026-12-24): fuego que se propaga, crisis que hacen cosas, comida que se
  // pudre y llama, robo y criados sueltos. Al final: lee a casi todos; su bloque "caos" nace con la primera cadena.
  if (opts.caos !== false) installCaos(sim, st, pf);
  // D4 y D6 (caos/sorpresas.ts, 2026-12-25): el agua que revienta, la gran crecida, la caravana atacada y la pieza que
  // vuelve. Después del caos: envuelve el dig, la crecida, las visitas, los tratos y las huestes; bloque desde el primer uso.
  if (opts.caos !== false && opts.caosSorpresas !== false) installSorpresas(sim, st);
  // Fase 10, tramo 10b (src/core/carros): rueda, carro y caminos. Al final, antes de 10h (que oye lo que publica): su bloque "carros" nace con el primer
  // saber del tramo y así queda en el mismo lugar del archivo al cargarlo. Sin ese saber no corre, no guarda ni toca nada.
  if (opts.carros !== false) installCarros(sim, st, opts.dificultad);
  // Fase 10, tramo 10g (src/core/gremios): hierro, horno que no duerme, monte de turnos, gremios y secretos, polvo que
  // truena. En el orden de la fase 10 (…, gremios, rarezas): sin un saber del tramo no guarda, no sortea ni toca nada.
  if (opts.gremios !== false) installGremios(sim, st, opts.dificultad);
  // Fase 10, tramo 10h (src/core/edades/rarezas.ts): sucesos raros y cadenas de las eras. Al final de todo: solo oye lo
  // que publican los tramos 10a a 10g (`oirEdades`); su bloque "edades-rarezas" nace con el primer hecho oído.
  if (opts.events !== false && opts.rarezasEdades !== false) installRarezasEdades(sim, opts.dificultad);
  // Fase 11, tramo 11a (src/core/vapor): calderas, bomba de fuego, coque, torno, gran rueda, boca de vapor; perezoso. `{ vapor: false }` lo apaga.
  if ((opts as { vapor?: false }).vapor !== false) installVapor(sim, st, opts.dificultad);
  installSucio(sim, st, opts.dificultad); // Fase 11, tramo 11b (src/core/sucio): humo y agua sucia; perezoso, sin bloque hasta un saber o un hecho de 11a
  if ((opts as { rayo?: false }).rayo !== false) installRayo(sim, st, opts.dificultad); // Fase 11, tramo 11c (src/core/rayo): dinamo, barrios con luz, jarras, cortes con causa; perezoso
  // Fase 11 (en el orden vapor, sucio, rayo, barrios, tren, conquista, sellado, rarezas), 11d: barrios y servicios (src/core/barrios); perezoso.
  if (opts.barrios !== false) installBarrios(sim, st);
  // Fase 11, tramo 11e (src/core/tren): tren, túneles de vapor y telégrafo; encadena los ganchos de la liga. Bloque "tren" solo con su saber.
  if (opts.tren !== false) installTren(sim);
  // Fase 11, tramo 11f (src/core/conquista): tomar, ocupar y sostener la ciudad de un clan; desde el Vapor (o `darConquista`), si no, ni bloque ni flujo.
  if (opts.world !== false && opts.exterior !== false) installConquista(sim, st);
  // Fase 11, tramo 11g (src/core/sellado): cuartos sellados, aire, agua cerrada, tanques, pozo de calor y sol de abajo; perezoso. `{ sellado: false }` lo apaga.
  if ((opts as { sellado?: false }).sellado !== false) installSellado(sim, st, opts.dificultad);
  // Fase 11, tramo 11i (src/core/industria/rarezas.ts): sucesos raros y cadenas de las eras 7 a 9. Al final de todo: solo
  // oye lo que publican 11a a 11g (`oirIndustria`); su bloque "industria-rarezas" nace con el primer hecho oído.
  if (opts.events !== false && opts.industriaRarezas !== false) installRarezasIndustria(sim, opts.dificultad);
  // Autonomía, tramo 8 (systems/ocurrencias.ts): alguien con carácter empieza algo sin preguntar (calmo lo propone,
  // clásico sin daño, Desquiciado puede salir mal) y las peleas por un lugar. Al final de todo: lee la cava, construir,
  // la defensa y las personas; su bloque "ocurrencias" nace con la primera. `{ ocurrencias: false }` lo apaga.
  if (opts.ocurrencias !== false) installOcurrencias(sim, st, pf);
  return pf;
}
