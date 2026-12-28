/**
 * Web Worker de la simulación: tick fijo (10 Hz a 1x), órdenes del jugador y fotos del nivel visible.
 * El hilo principal solo dibuja las fotos (Snapshot) y manda órdenes (ToSim).
 */
import { demoExterior } from "./exterior-demo";
import { demoGuerra, lugarDemo } from "./guerra-demo";
import { demoVecinos } from "./vecinos-demo";
import { guerraOf } from "../core/guerra";
import { enfermeriaOf } from "../core/enfermeria";
import { enfermeriaTres } from "./enfermeria-vista"; // E5
import { demoDioses } from "./dioses-demo";
import { demoEnfermeria } from "./enfermeria-demo"; // E5, ?demo=enfermeria
import { guerraTres } from "./guerra-vista";
import { llegadaTres } from "./llegada-vista"; // Peleas, parte 3
import { asaltoTres } from "./asalto-vista"; // Peleas, parte 4
import { cazaTres } from "./caza-vista"; // Peleas, parte 5
import { huellasTres } from "./huellas-vista"; // Peleas, parte 7
import { demoCampana } from "./campana-demo";
import { DIFICULTADES, type DificultadId } from "../content/dificultad";
import { diosesOf } from "../core/dioses";
import { magiaOf } from "../core/magia";
import { maldicionesOf } from "../core/dioses/maldiciones";
import { sociedadOf } from "../core/sociedad";
import { demoSociedad } from "./sociedad-demo";
import { Sim, CARD_TIMEOUT, type SimEvent } from "../core/sim";
import { Mark, Tile } from "../core/map";
import { Activity } from "../core/agents";
import { saveSim, loadSim } from "../core/save";
import { People } from "../core/people";
import { formatDate, dateOf, TICKS_PER_DAY } from "../core/calendar";
import { SKILLS, SKILL_LABEL, type PersonCard, type EventCard } from "../core/people/api";
import { DEFAULT_AUTOPAUSE, cardPauses, decidePause, esCrisisDeEra, type AutoPauseSettings } from "../core/autopause";
import {
  eventsOf, goalsView, hitosView, colonyMetrics, METAS, storiesOf, beliefOf, traditionView, pantheonView, loreOf,
} from "../core/events";
import { partidaNueva, autonomiaOf } from "../core/systems/autonomia";
import {
  registerSystems, prioritiesOf, isDrafted, currentTaskLabel, unreachableLevels, foodLowForHunt, Beast, systemsState, JOB_FORAGE,
  stoneAgeOf, stoneAgeSystemOf, SPECIES, NUM_SPECIES, tuning, winterOutlookOf, vistaOf,
} from "../core/systems";
import {
  BASE_TPS, AGENT_STRIDE, A_ID, MOOD_UNKNOWN, FLAG_DRAFTED, FLAG_BREAK, FLAG_CHILD, FLAG_ELDER, FLAG_VENDA, FLAG_ABRIGO, FLAG_ODRE, FLAG_APRENDIZ, FLAG_JUGUETE, FLAG_HILA, FLAG_AZUELA, FLAG_BED, HEARTH_LIT, HEARTH_DOZING, HEARTH_VELA, HEARTH_R_SHIFT, FAST_FORWARD_X, FAST_FORWARD_MAX_TICKS,
  FA_DANGEROUS, FA_HUNTED, FA_YOUNG, FA_STALK, FA_FLEE, FA_MARKED, FA_DEFENSE, FA_LEAVING, FA_CRIADO,
  type FromSim, type Snapshot, type ToSim, type ColonistSummary, type GameEvent, type SlowInfo, type StoneInfo,
  type UICard, type GrowthInfo, type WorldMsg, type ClanMembers,
} from "../core/protocol";
import { gravesOf, graveOf } from "./graves";
import {
  newWorldChoice, generateWorld, evaluateSite, siteAt, canSettle, worldOf, worldViewOf, evaluateCellOf, type World, type WorldView,
} from "../core/world";
import { surnameOf } from "../core/people/life";
import { MATERIAL_DEFS, Mat } from "../core/materials";
import { climateOf, pctOfPermille } from "../core/systems/clima";
import { spoilageOf } from "../core/systems/lugar";
import { FARM_WATER_RADIUS, FUNGUS_FOOD, FUNGUS_FOOD_FROZEN, FUEL_PER_DIG } from "../core/systems/tuning";
import { wetNear } from "../core/systems/farms";
import { huertosOf } from "../core/systems/huertos";
import { aguaOf } from "../core/systems/agua";
import { aireOf } from "../core/systems/aire";
import { planoOf } from "../core/systems/plano";
import { vistaGanchos } from "../core/systems/vista-ganchos";
import { demoAgua } from "./agua-demo";
import { obrasOf } from "../core/systems/obras";
import { cavaOf } from "../core/systems/cava";
import { SalaTipo } from "../content/cava";
import { demoCava } from "./cava-demo";
import { demoCaos } from "./caos-demo";
import { construirOf, ACTS_CONSTRUIR } from "../core/systems/construir";
import { demoObras } from "./obras-demo";
import { rarezasGuerraOf } from "../core/events/rarezas/guerra";
import { rarezasOf } from "../core/events/rarezas";
import { demoHuertos } from "./huertos-demo";
import { demoHecho } from "./hecho-demo";
import { demoCasas, demoConstruir, demoMuros, demoSalas3d } from "./construir-demo";
import { waterMask } from "./farm-water";
import { SEASONS } from "../core/calendar";
import { TILE_INFO } from "../core/map";
import { Geology } from "../core/world";
import { comercioOf } from "../core/comercio";
import type { PathFinder } from "../core/path";
import type { PlacePressure, TileMsg, DeepInfo, DangerInfo, VisitorCamp, PersonMsg, TierraVista } from "../core/protocol";
import { TresEstado, tresFoto } from "./tres-worker";
import { relacionLabel } from "../content/mundo";
import { saberOf } from "../core/saber";
import { SaberEraFeed, candidatesOf, personSaberesOf } from "./saber-data";
import { crisisOptionNotes } from "./crisis-notes";
import { erasOf } from "../core/eras";
import { ciudadesOf, irA, alAlba, puedeIr } from "../core/ciudades";
import { marcoOf } from "../core/marco";
import { MARCO_TXT } from "../content/marco";
import { armarPueblo } from "./pueblo-demo";
import { armarIndependencia } from "./independencia-demo";
import { armarMercado } from "./mercado-demo";
import type { CronicaApi } from "../core/cronica/api";
import { cronicaOf } from "../core/cronica";
import { answerCronica } from "./cronica-data";
import { gearOf } from "./hand";
import { elaboracionOf } from "../core/elaboracion";
import { oficiosNivel, vestido } from "../core/elaboracion/oficios";
import { defensaOf } from "../core/defensa";
import { ordenLimpia } from "../core/batalla/escuadras";
import { Forma, Grado } from "../content/formas";
import { DiagWorker } from "./diag";
import { historiaVista, historiaDe, conRuinas, ruinasOf, linajeDe, resumenAntes } from "../core/historia";
import { demoCaida } from "./caida-demo";
import { caidaDe, comoCayo, caidasOf, seguirTrasCaida, prepararCaidas, hayCaidas, type Caida } from "../core/historia";
import { zonasOf, ordenZonaValida } from "../core/zonas";
import { ordenCriaturaValida } from "../core/criaturas/api";
import { crianzaOf } from "../core/criaturas/crianza";
import { rarezasEdadesOf } from "../core/edades/rarezas";
import { publicarEdad } from "../core/edades/api";


// Tipos mínimos del ámbito del worker (tsconfig usa la librería DOM, no "webworker").
const scope = self as unknown as {
  postMessage(msg: unknown, transfer: Transferable[]): void;
  onmessage: ((e: MessageEvent<ToSim>) => void) | null;
  addEventListener(type: "error" | "unhandledrejection", fn: (e: { message?: string; filename?: string; lineno?: number; error?: unknown; reason?: unknown }) => void): void;
};

/** Registro de diagnóstico (src/client/diag.ts y registro.ts): líneas que viajan a la pantalla en grupo. */
const diag = new DiagWorker();
const cuando = () => (sim ? formatDate(sim.tick) : undefined) as string;
/** Era y cantidad de agentes de la última foto (para anotar cambios de era y llegadas). */
let diagEra = "";
let diagAgents = 0;
scope.addEventListener("error", (e) => diag.error("worker", e.error ?? `${e.message ?? "error"} (${e.filename ?? "?"}:${e.lineno ?? "?"})`, sim ? cuando() : undefined));
scope.addEventListener("unhandledrejection", (e) => diag.error("worker", e.reason ?? "promesa rechazada", sim ? cuando() : undefined));

const SNAPSHOT_MS = 100; // ~10 fotos por segundo
const SUMMARY_MS = 500; // lista de colonos, cartas y ficha abierta: ~2 por segundo
const MAX_CATCHUP = 8; // ticks máximos por vuelta del bucle (evita la "espiral de la muerte")
const LOOP_MS = 20;

let sim: Sim | null = null;
/** Buscador de caminos de la partida (el de los sistemas): para saber qué cavernas ya alcanza la colonia (MAPA-05). */
let pf: PathFinder | null = null;
/** La partida siempre abre en pausa (EXP-01): la pantalla muestra el resumen o la carta de llegada. */
let paused = true;
/** Sequías, parte 2: una demo abierta por enlace (`?demo=sequia&caso=…`) no se autoguarda (no pisa la partida de verdad). */
let sinAutoguardar = false;
let tps = BASE_TPS;
let viewZ = 0;
/** Prototipo 3D (tres.html): bloques ya enviados a la pantalla 3D, o null si no la hay. */
let tres: TresEstado | null = null;
/**
 * Ciudades vecinas, parte 2: la escena que se mira (src/core/escena; la ciudad de un clan donde está nuestra caravana),
 * o null. No es estado de la partida: no se guarda y la colonia corre igual. `visitaMax`: gente a la vista.
 */
let mirada: Mirada | null = null;
let visitaMax = GENTE_MAX;
/** Muros, parte 4: las bocas de las salas hechas (para su marco en la vista 3D), rehechas cuando cambia la cava. */
let puertasCache: number[] = [];
let puertasVer = -1;
let puertasCava: unknown = null;
/** Salas con marco: todas las de la cava menos la bajada, las columnas, la cantera y la galería (no son cuartos). */
const SIN_MARCO: ReadonlySet<number> = new Set([SalaTipo.Escalera, SalaTipo.Columnas, SalaTipo.Cantera, SalaTipo.Galeria]);
function puertasDeSalas(cv: ReturnType<typeof cavaOf>): number[] {
  if (!cv) return [];
  if (cv === puertasCava && cv.version === puertasVer) return puertasCache;
  puertasCava = cv; puertasVer = cv.version;
  puertasCache = [];
  for (const s of cv.salas) if (!SIN_MARCO.has(s.t) && s.celdas.length && cv.estadoSala(s.id) === "hecha") puertasCache.push(s.celdas[0]);
  return puertasCache;
}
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
function start(s: Sim, registered?: PathFinder, dificultad?: DificultadId): void {
  const p = registered ?? registerSystems(s, dificultad ? { dificultad } : {});
  sim = s;
  pf = p;
  edadesOlvidar(); // 10i: la foto de las eras viaja entera en la partida nueva
  industriaOlvidar(); // 11j: la de las eras 7 a 9 también
  diag.partidaNueva();
  diagEra = erasOf(s)?.current() ?? "";
  diagAgents = s.agents.count;
  diag.anotar(
    "info",
    "partida",
    `Semilla ${s.seed}, mapa ${s.map.w}×${s.map.h}×${s.map.d}, ${s.agents.alive} vivos, lugar ${s.site.placeName || "la montaña"}` +
      `${diagEra ? `, era ${diagEra}` : ""}, tick ${s.tick}, ${s.systemCount} sistemas`,
    cuando(),
  );
  cavernReps = null;
  mirada = null; // ciudades vecinas, parte 2: otra partida, nada que mirar
  farmWaterKey = "";
  waterStateKey = "";
  aguaObjKey = "";
  pulidasKey = "";
  sociedadKey = "";
  planoKey = "";
  plotsKey = "";
  zonasKey = "";
  zonasJs = "";
  criaturasFeed.olvidar(); // 8e (C6)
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
  saberFeed.reset();
  // Fase 6e: el momento que ya salió antes de guardar no vuelve a salir al cargar.
  momentoSeq = vistaOf(s)?.seq ?? -1;
  // La colonia que cae: una partida que los vivos dejaron no sigue; las caídas ya anotadas no se vuelven a mandar.
  if (caidasOf(s)?.terminada()) paused = true;
  caidasVisto = caidasOf(s)?.version ?? 0;
  cronica = null;
  viewZ = Math.min(viewZ, s.map.d - 1);
  acc = 0;
  last = performance.now();
  dirty = true;
  snapshot();
}

/** Fase 6e: último momento de primera vez enviado (seq). */
let momentoSeq = -1;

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

/** Los colonos con casilla en [lo, hi) (un nivel para el 2D; los niveles pedidos para la vista 3D). */
function agentesEntre(lo: number, hi: number): Int16Array {
  const sim_ = sim!;
  const m = sim_.map;
  const a = sim_.agents;
  let k = 0;
  for (let i = 0; i < a.count; i++) if (a.tier[i] !== 0 && a.pos[i] >= lo && a.pos[i] < hi) k++;
  // Fase 6e: quien duerme en su lugar (fase 6a) se dibuja con manta; el resto, acurrucado en la piedra.
  const beds = obrasOf(sim_);
  const elab = elaboracionOf(sim_); // fase 6g, tramo 2: el abrigo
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
    ag[k++] = (drafted(i) ? FLAG_DRAFTED : 0) | (inBreak(person) ? FLAG_BREAK : 0) | (st === 0 ? FLAG_CHILD : st === 2 ? FLAG_ELDER : 0)
      | (vendado(person) ? FLAG_VENDA : 0)
      | (st !== 0 && elab && i < elab.ropa.length && elab.ropa[i] >= 0 ? FLAG_ABRIGO : 0)
      | (st !== 0 && elab && i < elab.cinto.length && elab.cinto[i] >= 0 ? FLAG_ODRE : 0)
      | (elab && elab.maestroDe.size && elab.maestroDe.has(person) ? FLAG_APRENDIZ : 0)
      | (st === 0 && elab && elab.juegaA(person) >= 0 ? FLAG_JUGUETE : 0)
      | (elab && a.activity[i] === Activity.Idle ? (elab.of.hila === person ? FLAG_HILA : 0) | (elab.of.carpintero === person ? FLAG_AZUELA : 0) : 0)
      | (a.activity[i] === Activity.Sleeping && beds && beds.camaDe(i) === p ? FLAG_BED : 0)
      | (st !== 0 && elab ? vestido(elab, i, person) : 0); // ficha G32: delantal, abarcas y abrigo de tela
    // Fase 6g: la mano completa (pieza con tinte, brillo y mella) en A_GEAR.
    ag[k++] = st === 0 ? 0 : gearOf(sim_, i);
  }
  return ag;
}

function snapshot(): void {
  if (!sim) return;
  if (mirada) return snapshotEscena();
  const m = sim.map;
  const a = sim.agents;
  const z = viewZ;
  const n = m.w * m.h;
  const ag = agentesEntre(z * n, z * n + n);
  const now = performance.now();
  const withSummary = now - lastSummary >= SUMMARY_MS;
  if (withSummary) lastSummary = now;
  const pm = ciudadesOf(sim);
  const snap: Snapshot = {
    type: "snapshot",
    ...(pm
      ? { pueblo: { n: pm.ciudades.length + (pm.exped?.estado === 1 ? 1 : 0), nombre: pm.entry(pm.actual)?.nombre ?? "", abre: pm.ciudades.length > 1 || !!pm.exped || (erasOf(sim)?.st.era ?? 0) >= 1 } }
      : {}),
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
  // Fase 6e: objetos que muestran un saber (la tabla de muescas) y el momento de primera vez, si cambió.
  // Fase 6d: las señales de los sucesos raros del nivel visible (marca en el mapa antes del daño).
  if (sequiaOf(sim)?.llueve()) snap.lluvia = true; // sequías, parte 1: la lluvia que la termina se ve
  const vv = visitaView(sim); // ciudades vecinas, parte 2: la caravana llegó y se puede entrar a mirar
  if (vv) snap.visita = vv;
  const rz = rarezasOf(sim)?.marcas(z);
  if (rz) snap.rarezas = rz;
  const vi = vistaOf(sim);
  if (vi) {
    snap.vista = vi.nivel(z);
    const el6 = elaboracionOf(sim);
    if (el6) snap.estilo = el6.estiloIdx();
    // Arreglos f7 (ficha G31): las mantas sobre las camas y las tablas que se secan.
    if (el6) snap.oficios = oficiosNivel(el6, z);
    if (vi.seq !== momentoSeq) {
      momentoSeq = vi.seq;
      const mv = vi.momentoView();
      if (mv && mv.pos >= 0) snap.momento = { seq: mv.seq, id: mv.id, name: mv.name, text: mv.text, tick: mv.tick, x: m.xOf(mv.pos), y: m.yOf(mv.pos), z: m.zOf(mv.pos), agent: mv.agent };
    }
  }
  // Fase 6a: obras solas y zonas "No aquí" del nivel visible (pocas: viajan en cada foto, como las hogueras).
  const ob = obrasOf(sim);
  if (ob) {
    const lv = ob.nivel(z);
    snap.obras = lv.obras;
    snap.noObras = lv.zonas;
  }
  if (withSummary) {
    addSaberEra(snap);
    diagCambios();
  }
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
  const aq = aguaOf(sim);
  const fwKey = wantWater ? `${z}|${m.version}|${aq?.version ?? 0}` : "-";
  if (fwKey !== farmWaterKey) {
    farmWaterKey = fwKey;
    snap.farmWater = wantWater ? farmWaterMask(z) : new Uint8Array(0);
  }
  // Fase 6b: estado de cada casilla de agua del nivel (llena, baja, seca), solo cuando cambia.
  const wsKey = aq ? `${z}|${aq.version}|${m.waterSeq}` : "-";
  if (wsKey !== waterStateKey) {
    waterStateKey = wsKey;
    snap.waterState = aq ? aq.levelStates(z) : new Uint8Array(0);
  }
  // Fase 6b, segunda parte: puestos, nasas, pozos, acequias, gotas de "Detrás hay agua", vega y limo, grietas.
  // Fase 6b-3: con los del aire (chimeneas, velo de humo, plumas de la superficie; systems/aire.ts) en la misma lista.
  const air = aireOf(sim);
  const aoKey = aq ? `${z}|${aq.obras.version}|${aq.version}|${m.waterSeq}|${Math.floor(sim.tick / TICKS_PER_DAY)}|${air ? `${air.version}|${z === 0 ? (stoneAgeOf(sim)?.hearthFuel.map((f) => (f > 0 ? 1 : 0)).join("") ?? "") : ""}` : ""}` : "-";
  if (aoKey !== aguaObjKey) {
    aguaObjKey = aoKey;
    const a = aq ? aq.obras.objetos(z) : new Int16Array(0);
    const b = air ? air.objetos(z) : new Int16Array(0);
    const both = new Int16Array(a.length + b.length);
    both.set(a);
    both.set(b, a.length);
    snap.aguaObj = both;
  }
  // Menú 🔨: los acabados del nivel (pulido, losas, grabados), solo cuando cambian.
  const co = construirOf(sim);
  const puKey = co ? `${z}|${co.version}` : "-";
  if (puKey !== pulidasKey) {
    pulidasKey = puKey;
    snap.pulidas = co ? co.acabadosNivel(z) : new Int16Array(0);
  }
  // Fase 7, tramo 2: la piedra del habla, el lugar del rito, lo disputado y los turnos en el pozo, solo cuando cambian.
  const so = sociedadOf(sim);
  const soKey = so ? `${z}|${so.version}|${Math.floor(sim.tick / TICKS_PER_DAY)}` : "-";
  if (soKey !== sociedadKey) {
    sociedadKey = soKey;
    snap.sociedad = so ? so.nivel(z) : new Int16Array(0);
  }
  // Ficha 15: el plano de la colonia del nivel visible (la pantalla lo dibuja con la capa 🗺), solo cuando cambia.
  const pln = planoOf(sim);
  const pnKey = pln ? `${z}|${pln.version}` : "-";
  if (pnKey !== planoKey) {
    planoKey = pnKey;
    snap.plano = pln ? pln.nivel(z) : new Int16Array(0);
  }
  // Fase 6f: los bancales del nivel visible (etapas, cama, maleza, pestes) y el semillero, solo cuando cambian.
  const hu = huertosOf(sim);
  const plKey = hu ? `${z}|${hu.version}|${m.farmSeq}` : "-";
  if (plKey !== plotsKey) {
    plotsKey = plKey;
    snap.plots = hu ? hu.plots(z) : new Int32Array(0);
    const sv = hu?.seedView();
    const si = sv ? sv.semillero : -1;
    const plane = m.w * m.h;
    snap.semillero = si >= 0 && Math.floor(si / plane) === z ? Int32Array.of(si % m.w, Math.floor((si % plane) / m.w), sv!.fill) : new Int32Array(0);
  }
  // Fase 9, tramo 9b: la defensa del nivel visible (puerta, vigía, trampas, campamento enemigo, guardia, caídos).
  const dfc = defensaOf(sim)?.capa(z);
  if (dfc && dfc.length) snap.defensa = dfc;
  if (tres) {
    // Vista 3D: los colonos de los niveles pedidos van aparte (`tres.agents`); `snap.agents` sigue siendo del nivel visible.
    const tz0 = Math.max(0, tres.z0), tz1 = Math.min(m.d - 1, tres.z1);
    const tAg = agentesEntre(tz0 * n, (tz1 + 1) * n);
    // Muros, parte 4: pulidas, grabados y la boca de cada sala hecha (su marco de madera).
    const cv = cavaOf(sim!);
    snap.tres = tresFoto(tres, m, (id) => sim!.agents.pos[id], tAg, AGENT_STRIDE, A_ID, faunaAt, hearthsAt, co?.muros, co?.eraDe ?? 0, co?.losas, co?.version,
      { pulidas: co?.pulidas, grabados: co?.grabados, puertas: puertasDeSalas(cv) }, cv?.version ?? -1);
    const dz = diosesOf(sim!); // MD1 → MD5: altares, luces y avatar del nivel pedido
    if (dz && dz.st.dioses.length) snap.tres.dioses = dz.foto(tz0, tz1);
    const mgz = magiaOf(sim!); // MD2 → MD5: marcas, lugares de poder y quienes usan lo arcano
    if (mgz?.activo) snap.tres.magia = mgz.foto(tz0, tz1);
    // MD6 → MD5: los altares caídos de los santuarios de antes, en su ruina (estado 4 caído, 3 profanado), en la superficie.
    const caidos = tz0 === 0 ? ruinasOf(sim!)?.altaresCaidos() : undefined;
    if (caidos?.length) {
      const d0 = snap.tres.dioses ?? { altares: new Int32Array(0), luces: new Int32Array(0), avatar: new Int32Array(0) };
      const extra = caidos.flatMap((a) => [a.casilla, a.tinta, a.estado === 2 ? 4 : 3]);
      snap.tres.dioses = { ...d0, altares: Int32Array.from([...d0.altares, ...extra]) };
    }
  }
  // Z1 ("Enfermería y zonas"): las zonas y destinos del jugador (lo dibuja Z2), solo cuando cambian.
  const zon = zonasOf(sim);
  const zoKey = zon ? `${zon.version()}|${ob?.version ?? 0}|${Math.floor(sim.tick / 100)}` : "-";
  if (zon && zoKey !== zonasKey) {
    zonasKey = zoKey;
    const zv = zon.vista();
    const js = JSON.stringify(zv.zonas);
    if (js !== zonasJs) {
      zonasJs = js;
      snap.zonas = { version: ++zonasSeq, zonas: zv.zonas };
    }
  }
  // 8e (C6): rastros, nidos, velos y Bestiario (src/client/criaturas-data.ts), solo cuando cambian.
  const crv = criaturasFeed.foto(sim, z);
  if (crv) snap.criaturas = crv;
  // Fase 9a: guerra y paz para el panel ⚔ (lo dibuja 9f), con el resumen.
  const gu = withSummary ? guerraOf(sim) : undefined;
  if (gu) snap.guerra = gu.vista();
  // Enfermería E1: heridos, fila y cuartos de curar (solo desde la primera herida atendible).
  const enf = withSummary && sim ? enfermeriaOf(sim) : undefined;
  if (enf?.act) snap.enfermeria = enf.vista();
  // Fase 9, tramo 9f: el enviado, las prendas y el choque en curso, en cada foto (src/client/guerra-vista.ts).
  const g3 = guerraTres(sim);
  if (g3) snap.guerra3d = g3;
  // La guerra, parte 2: nuestras escuadras para el panel y los estandartes (solo durante una batalla).
  const btl = sim ? defensaOf(sim)?.vistaBatalla() : null;
  if (btl) snap.batalla = btl;
  // Peleas, parte 3: la Grande que ronda o llega, para las señales y los gestos de la vista 3D (src/client/llegada-vista.ts).
  const ll3 = llegadaTres(sim);
  if (ll3) snap.llegada3d = ll3;
  // Peleas, parte 4: el ariete en la boca, las trampas que saltaron y los que huyen (src/client/asalto-vista.ts).
  const a3 = asaltoTres(sim);
  if (a3) snap.asalto3d = a3;
  // Peleas, parte 5: la caza, las fieras chicas y las riñas (src/client/caza-vista.ts).
  const c3 = cazaTres(sim);
  if (c3) snap.caza3d = c3;
  // Peleas, parte 7: la Grande tendida, sus huesos y las huellas de las peleas (src/client/huellas-vista.ts).
  const h3 = huellasTres(sim);
  if (h3) snap.huellas3d = h3;
  // Enfermería E5: camas de curar y cuidado de cada colono para el 3D (src/client/enfermeria-vista.ts), en cada foto.
  const e3 = enfermeriaTres(sim);
  if (e3) snap.enfermeria3d = e3;
  // Fase 8e, C5c: el abrigo blanco y las placas de escama o quitina sobre cada colono (src/core/criaturas/piezas.ts).
  const pc3 = piezasCriaturaFoto(sim);
  if (pc3) snap.piezasCriatura3d = pc3;
  // Las cadenas (src/core/caos, D1): el fuego que se propaga y la ceniza, solo mientras haya.
  const inc = caosFoto(sim);
  if (inc) snap.incendio = inc;
  // Fase 8e, C5e: los trofeos colgados sobre la repisa del nivel que se mira (src/core/criaturas/piezas.ts).
  const tro3 = trofeosFoto(sim, snap.z);
  if (tro3) snap.trofeos3d = tro3;
  // Fase 10, tramo 10b: vehículos, caminos, montones y el trazo que propone la carta (src/core/carros; null sin el tramo).
  // Fase 10, tramo 10i: todo lo de las eras para la vista (src/client/edades-vista.ts), solo cuando cambia.
  const ed = edadesFoto(sim);
  if (ed) snap.edades = ed;
  // Fase 11, tramo 11j: lo de las eras 7 a 9 para la vista (src/client/industria-vista.ts), solo cuando cambia.
  const ind = industriaFoto(sim);
  if (ind) snap.industria = ind;
  post(snap, [
    ...(snap.tres ? [snap.tres.bloques.buffer, snap.tres.tiles.buffer, snap.tres.mats.buffer, snap.tres.marks.buffer, snap.tres.agentZ.buffer, snap.tres.agents.buffer] : []),
    snap.tiles.buffer, snap.marks.buffer, snap.above.buffer, snap.below.buffer, snap.agents.buffer, snap.forage!.buffer,
    snap.fauna!.buffer, snap.hearths!.buffer, ...(snap.obras ? [snap.obras.buffer] : []), ...(snap.noObras ? [snap.noObras.buffer] : []), ...(snap.mats ? [snap.mats.buffer] : []), ...(snap.farmWater ? [snap.farmWater.buffer] : []),
    ...(snap.waterState ? [snap.waterState.buffer] : []),
    ...(snap.aguaObj ? [snap.aguaObj.buffer] : []),
    ...(snap.pulidas ? [snap.pulidas.buffer] : []),
    ...(snap.sociedad ? [snap.sociedad.buffer] : []),
    ...(snap.plano ? [snap.plano.buffer] : []),
    ...(snap.plots ? [snap.plots.buffer] : []), ...(snap.semillero ? [snap.semillero.buffer] : []),
    ...(snap.vista ? [snap.vista.buffer] : []),
    ...(snap.rarezas ? [snap.rarezas.buffer] : []),
    ...(snap.defensa ? [snap.defensa.buffer] : []),
  ]);
  dirty = false;
  lastSnap = performance.now();
}

function loop(): void {
  try {
    loopBody();
  } catch (err) {
    diag.error("worker", err, sim ? cuando() : undefined);
    console.error(err);
  }
  const lines = diag.sacar();
  if (lines) post({ type: "diag", lines });
}

function loopBody(): void {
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
      let a0 = t0;
      while (done < n) {
        done++;
        diag.antesDelTick();
        const stop = stepAndCheck(); // pausa automática: se detiene justo en este tick
        mirada?.escena.paso(sim.tick); // ciudades vecinas, parte 2: la ciudad mirada sigue el reloj de la colonia
        const a1 = performance.now();
        diag.despuesDelTick(sim, a1 - a0, cuando);
        a0 = a1;
        if (stop) break;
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

/**
 * La colonia que cae: en la pantalla de elegir lugar, las ruinas de las colonias que cayeron en este mundo (las que la
 * pantalla mandó con "caida_mundo"), para que se vean en el mapa antes de fundar. Sin caídas, la vista de siempre.
 */
function conCaidasVista(view: WorldView, w: World): WorldView {
  if (!hayCaidas(w.seed)) return view;
  const h = historiaDe(w);
  const ruinas = h.sitios
    .filter((s) => s.caida && s.cae !== null)
    .map((s) => ({ id: s.id, x: s.x, y: s.y, nombre: s.nombre, glosa: s.glosa, linea: `Los nuestros; hace ${-(s.cae ?? 0)} años ${s.caida!.frase}.`, propio: true, restos: s.caida!.relato ?? s.caida!.lineas.join(" "), saber: [] as string[] }));
  if (!ruinas.length) return view;
  return { ...view, historia: { anios: h.anios, ruinas, siglos: [], pueblos: [], rencores: [], perdido: [], figuras: [], faltan: 0, sabidos: 0, total: 0 } };
}

/** La colonia que cae: versión de las caídas ya mandadas a la pantalla. */
let caidasVisto = 0;

/**
 * La ciudad mirada se quedó sin nadie y hay otras vivas (7b): la partida sigue en la más poblada, en pausa, con la carta
 * de la caída. true si siguió.
 */
function seguirCaida(s: Sim): boolean {
  const t0 = performance.now();
  let r: ReturnType<typeof seguirTrasCaida> = null;
  try {
    r = seguirTrasCaida(s);
  } catch (err) {
    diag.anotar("error", "ciudades", `No se pudo seguir en otra ciudad tras la caída: ${err instanceof Error ? err.message : String(err)}`, cuando());
  }
  if (!r) return false;
  paused = true;
  start(r.sim, r.pf);
  diag.anotar("aviso", "partida", `Cayó ${r.caida.nombre}: la partida sigue en otra ciudad (${Math.round(performance.now() - t0)} ms)`, cuando());
  post({ type: "caida", caida: r.caida, fin: false });
  post({ type: "loaded", tag: "ciudad" });
  return true;
}

/** La caída de la partida terminada (nadie vivo o se fueron), o null si sigue. */
function caidaFin(s: Sim): Caida | null {
  const t = caidasOf(s)?.terminada();
  if (t) return t;
  return s.agents.alive <= 0 && worldOf(s) ? caidaDe(s, comoCayo(s)) : null;
}

/**
 * Fase 6c-3, tajada 3 ("tomar tierra"): al alba con la franja medida, la partida renace en el mapa ancho (como ir a otra
 * ciudad: la pantalla la recibe como una carga). Si algo de lo guardado todavía no se sabe renumerar, sigue como está.
 */
function renacerTierra(s: Sim): boolean {
  const mk = marcoOf(s);
  if (!mk?.debeRenacer()) return false;
  const t0 = performance.now();
  let r: ReturnType<typeof mk.renacer> = null;
  try {
    r = mk.renacer((b) => registerSystems(b));
  } catch (err) {
    diag.anotar("error", "marco", `No se pudo tomar la tierra: ${err instanceof Error ? err.message : String(err)}`, cuando());
  }
  if (!r) return false;
  start(r.sim, r.pf);
  diag.anotar("info", "marco", `Tierra tomada: ${r.sim.map.w}×${r.sim.map.h}×${r.sim.map.d} en ${Math.round(performance.now() - t0)} ms`, cuando());
  post({ type: "loaded", tag: "ciudad" });
  return true;
}

/** Lo que el panel 🏘 Pueblo muestra de la tierra (6c-3, tajada 3), o undefined sin marco. */
function tierraVista(s: Sim): TierraVista | undefined {
  const mk = marcoOf(s);
  if (!mk) return undefined;
  return { w: s.map.w, h: s.map.h, este: mk.porQueNo("este"), sur: mk.porQueNo("sur"), pct: mk.franja ? mk.avance() : -1 };
}

/** Un tick y la pausa automática (EXP-03). Devuelve true si la simulación quedó en pausa. */
function stepAndCheck(): boolean {
  const s = sim!;
  const e0 = s.events.length;
  s.step();
  if (renacerTierra(s)) return true;
  const fresh = s.events.length >= e0 ? s.events.slice(e0) : s.events.slice();
  let newCards: EventCard[] | null = null;
  for (const c of s.cards)
    if (c.id > lastCardId) {
      (newCards ??= []).push(c);
      lastCardId = c.id;
      diag.anotar("info", "carta", `${c.title}${c.options.length ? ` (opciones: ${c.options.join(" / ")})` : ""}`, cuando());
    }
  if (ff && fastForwardCheck(newCards, fresh)) return true;
  if (!newCards && !fresh.some((e) => e.type === "death" || e.type === "crisis")) return false;
  for (const e of fresh) if (e.type === "death" && !deaths.has(e.agent)) deaths.set(e.agent, { cause: e.cause, tick: s.tick });
  // La colonia que cae: una ciudad dormida que quedó sin nadie (su caída va a la pantalla, que la guarda).
  const cm = caidasOf(s);
  if (cm && cm.version !== caidasVisto) {
    caidasVisto = cm.version;
    for (const c of cm.caidas) post({ type: "caida", caida: c, fin: false });
  }
  if (s.agents.alive <= 0 && seguirCaida(s)) return true;
  if (s.agents.alive <= 0) {
    // Fin de un capítulo: no queda nadie. Se pausa y la pantalla muestra la carta de cierre.
    autoPause = { pause: true, reason: "Fin de un capítulo", openCard: null, slowDown: false };
    diag.anotar("aviso", "partida", "No queda nadie vivo: fin de un capítulo.", cuando());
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
  diag.anotar("info", "pausa", `${d.pause ? "Pausa" : "Frena a 1×"} automática: ${d.reason}`, cuando());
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

/** Agentes nacidos desde la última revisión (para no contarlos como llegadas). */
const diagBorn = new Set<number>();
/** Registro de diagnóstico: cambios de era y llegadas (agentes nuevos que no nacieron aquí), dos veces por segundo. */
function diagCambios(): void {
  const s = sim!;
  const era = erasOf(s)?.current() ?? "";
  if (era !== diagEra) {
    diag.anotar("aviso", "era", `Cambio de era: ${diagEra || "—"} → ${era || "—"}`, cuando());
    diagEra = era;
  }
  const a = s.agents;
  if (a.count > diagAgents) {
    const names: string[] = [];
    for (let i = diagAgents; i < a.count; i++) if (a.tier[i] !== 0 && !diagBorn.has(i)) names.push(s.names[a.nameId[i]] ?? `#${i}`);
    if (names.length) diag.anotar("info", "llegada", `${names.length === 1 ? "Llegó" : `Llegaron ${names.length}:`} ${names.slice(0, 8).join(", ")}${names.length > 8 ? "…" : ""}; son ${a.alive}`, cuando());
  }
  diagAgents = a.count;
  diagBorn.clear();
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
        diag.anotar("aviso", "muerte", `${s.names[a.nameId[e.agent]] ?? "Un colono"} (${e.cause}); quedan ${a.alive}`, cuando());
        break;
      case "birth": {
        const parents = [e.mother, e.father].filter((p) => p >= 0).map((p) => s.names[p] ?? "?").join(" y ");
        out.push({ type: "birth", ...at(e.agent), name: s.names[e.person] ?? "Un niño", parents, gen: e.gen });
        diag.anotar("info", "nacimiento", `${s.names[e.person] ?? "Un niño"}, de ${parents || "?"} (generación ${e.gen}); son ${a.alive}`, cuando());
        diagBorn.add(e.agent);
        break;
      }
      case "default_choice":
        // "Solo lo importante" (autopause.ts): lo que se eligió solo queda en el registro del juego.
        diag.anotar("info", "carta", `Se eligió por defecto: «${e.option}» en «${e.title}» (se podía cambiar hasta ${formatDate(e.until).toLowerCase()})`, cuando());
        out.push({ type: "default_choice", x: 0, y: 0, z: 0, title: e.title, option: e.option, until: e.until });
        break;
    }
  }
  return out.reverse();
}

scope.onmessage = (e: MessageEvent<ToSim>) => {
  const msg = e.data;
  // Ciudades vecinas, parte 2: mirando otra ciudad, lo que señala casillas no va a la colonia (son de otro mapa).
  if (mirada) {
    if (msg.type === "query" && msg.what === "tile") return tocarVisita(msg.x, msg.y, msg.z);
    // Parte 3: la barra de niveles baja a la sala honda de la ciudad mirada (no a la colonia).
    if (msg.type === "view") {
      mirada.z = Math.max(0, Math.min(mirada.escena.mapa.d - 1, msg.z | 0));
      return snapshotSoon();
    }
    if (SIN_MIRAR.has(msg.type)) return;
  }
  switch (msg.type) {
    case "visita":
      if (!sim) break;
      if (Number.isInteger(msg.max)) visitaMax = Math.max(8, Math.min(GENTE_MAX, msg.max!));
      if (msg.act === "entrar" && Number.isInteger(msg.clan)) entrarVisita(msg.clan!, false);
      else if (msg.act === "recuerdo" && Number.isInteger(msg.clan)) entrarRecuerdo(msg.clan!);
      else if (msg.act === "salir") salirVisita();
      else if (msg.act === "tocar" && Number.isInteger(msg.x) && Number.isInteger(msg.y)) tocarVisita(msg.x!, msg.y!);
      else if (msg.act === "quedar") {
        const c = mirada?.recuerdo ? -1 : mirada?.clan ?? (Number.isInteger(msg.clan) ? msg.clan! : -1);
        if (c >= 0) {
          sim.apply({ type: "trato", act: "quedar", clan: c });
          afterCommand();
        }
      }
      break;
    case "demo_ciudad":
      // Ciudades vecinas, parte 2 (`?demo=ciudad&era=&estado=`): sin mundo, una partida de demo en un lugar del mapa; no
      // se autoguarda. Arma la ciudad del clan más cercano y entra a mirarla sin caravana.
      if (sim && !worldOf(sim)) scope.onmessage?.({ data: { type: "new", seed: 31, world: lugarDemo() } } as MessageEvent<ToSim>);
      sinAutoguardar = true;
      if (sim) {
        const r = demoCiudad(sim, msg.era, msg.estado, msg.honda, msg.nuestros, msg.recuerdo, msg.caravana);
        sim.say(r.texto);
        // Cabo de las ruinas: con la caravana allá se entra como siempre (la barra con los días y «Que se queden…»).
        if (r.clan >= 0) msg.recuerdo ? entrarRecuerdo(r.clan) : entrarVisita(r.clan, !r.caravana, msg.honda ? 1 : 0);
      }
      dirty = true;
      break;
    case "new": {
      viewZ = 0;
      paused = true;
      // MUNDO-01: el lugar elegido en la pantalla del mundo. El mundo se instala solo desde sim.site.worldSeed.
      const pick = msg.world;
      let site;
      if (pick && Number.isInteger(pick.x) && Number.isInteger(pick.y)) {
        const w = choice && choice.seed === pick.seed >>> 0 ? choice : generateWorld(pick.seed >>> 0);
        if (canSettle(w, pick.x, pick.y)) site = siteAt(w, pick.x, pick.y);
        // Fase 8d: el largo elegido viaja en el lugar (solo si no es media: las partidas de siempre no cambian).
        const largo = pick.largo === "corta" || pick.largo === "larga" ? pick.largo : "media";
        if (site && largo !== "media") site = { ...site, historiaLargo: largo };
        // Fase 8a: el pasado del mundo se genera aquí (queda en caché para registerSystems) y su costo va al registro.
        const t0 = performance.now();
        const h = historiaDe(w, largo);
        diag.anotar("info", "partida", `Historia previa: ${h.anios} años, ${h.pueblos.length} pueblos, ${h.sucesos.length} sucesos en ${Math.round(performance.now() - t0)} ms`);
        // Fase 8b: las ruinas cercanas entran al mapa local (las dibuja el generador).
        if (site) site = conRuinas(site, h);
      }
      choice = null;
      // Fase 8: la dificultad elegida en la pantalla de elegir lugar (sin ella, clásico).
      const dif = DIFICULTADES.some((d) => d.id === msg.dificultad) ? msg.dificultad : undefined;
      // Autonomía, tramo 3: las partidas nuevas empiezan en "Hacen mucho" (una guardada conserva su ajuste).
      const nueva = new Sim({ w: 128, h: 128, d: 10, colonists: FOUNDERS, seed: msg.seed >>> 0, site });
      const pfNueva = registerSystems(nueva, dif ? { dificultad: dif } : {});
      partidaNueva(nueva);
      start(nueva, pfNueva, dif);
      break;
    }
    case "world": {
      // Pantalla de elegir lugar: el mundo se genera aquí (15–30 ms) y viaja como vista compacta.
      const c = newWorldChoice(msg.seed >>> 0);
      choice = c.world;
      postWorld({
        type: "world",
        purpose: "choose",
        view: conCaidasVista(c.view, c.world),
        suggestions: c.suggestions.map((g) => ({ ...g, eval: evaluateSite(c.world, g.x, g.y) })),
      });
      break;
    }
    case "antes": {
      // Fase 8d (V8D-5): lo de antes para la tarjeta del lugar, con el largo elegido (el pasado queda en caché).
      const w = choice;
      const largo = msg.largo === "corta" || msg.largo === "larga" ? msg.largo : "media";
      if (!w || !Number.isInteger(msg.x) || !Number.isInteger(msg.y)) break;
      post({ type: "antes", x: msg.x, y: msg.y, largo, resumen: resumenAntes(historiaDe(w, largo), msg.x, msg.y) });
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
        const t0 = performance.now();
        const bytes = msg.data.byteLength;
        const loaded = loadSim(msg.data);
        paused = true;
        start(loaded);
        diag.anotar("info", "guardado", `Partida cargada (${msg.tag ?? "?"}): ${Math.round(bytes / 1024)} KB en ${Math.round(performance.now() - t0)} ms`, cuando());
        post({ type: "loaded", tag: msg.tag });
      } catch (err) {
        // La partida en curso (si hay) sigue intacta: start no la reemplaza si algo falla.
        diag.anotar("error", "guardado", `No se pudo cargar la partida (${msg.tag ?? "?"}): ${err instanceof Error ? err.message : String(err)}`);
        post({ type: "error", message: err instanceof Error ? err.message : String(err), tag: msg.tag });
      }
      break;
    case "save":
      // Una demo por enlace no pisa la partida guardada (solo exportar guarda).
      if (sinAutoguardar && msg.tag === "auto") break;
      if (sim) {
        const t0 = performance.now();
        let data: ArrayBuffer;
        try {
          data = saveSim(sim);
        } catch (err) {
          diag.anotar("error", "guardado", `No se pudo guardar (${msg.tag ?? "?"}): ${err instanceof Error ? err.message : String(err)}`, cuando());
          throw err;
        }
        const ms = performance.now() - t0;
        // El autoguardado (cada 30 s) solo se anota si tardó; exportar, siempre.
        if (msg.tag !== "auto" || ms > 250) diag.anotar(ms > 250 ? "aviso" : "info", "guardado", `Guardar (${msg.tag ?? "?"}): ${Math.round(data.byteLength / 1024)} KB en ${Math.round(ms)} ms`, cuando());
        post({ type: "saved", data, tag: msg.tag }, [data]);
      }
      break;
    case "pueblo":
      post({ type: "pueblo", view: sim ? (ciudadesOf(sim)?.view() ?? null) : null, tierra: sim ? tierraVista(sim) : undefined });
      break;
    case "ciudad_exp":
      // Fase 7b: la carta de la expedición (lo valida src/core/ciudades).
      if (!sim || !Number.isInteger(msg.x) || !Number.isInteger(msg.y)) break;
      sim.apply({ type: "ciudad", act: "expedicion", x: msg.x, y: msg.y });
      afterCommand();
      post({ type: "pueblo", view: ciudadesOf(sim)?.view() ?? null, tierra: tierraVista(sim) });
      break;
    case "ciudad_orden":
      // Fase 7b, tramo 2: envíos, mudanzas y perillas (las valida src/core/ciudades; la expedición va por ciudad_exp).
      if (!sim || msg.cmd?.type !== "ciudad" || msg.cmd.act === "expedicion") break;
      sim.apply(msg.cmd);
      afterCommand();
      post({ type: "pueblo", view: ciudadesOf(sim)?.view() ?? null, tierra: tierraVista(sim) });
      break;
    case "ciudad_ir": {
      // Fase 7b: ir a mirar otra ciudad. Lo que queda del día corre de golpe (el reloj de la otra salta días enteros).
      if (!sim || !Number.isInteger(msg.id)) break;
      const t0 = performance.now();
      const ok = puedeIr(sim, msg.id);
      if (!ok.ok) {
        post({ type: "error", message: ok.causa, tag: "ciudad" });
        break;
      }
      try {
        const from = ciudadesOf(sim)!.entry(ciudadesOf(sim)!.actual)!.nombre;
        alAlba(sim);
        const r = irA(sim, msg.id);
        paused = true;
        start(r.sim, r.pf);
        diag.anotar("info", "ciudades", `De ${from} a ${ciudadesOf(r.sim)!.entry(msg.id)!.nombre} en ${Math.round(performance.now() - t0)} ms`, cuando());
        post({ type: "loaded", tag: "ciudad" });
        post({ type: "pueblo", view: ciudadesOf(r.sim)?.view() ?? null, tierra: tierraVista(r.sim) });
      } catch (err) {
        diag.anotar("error", "ciudades", `No se pudo ir a la otra ciudad: ${err instanceof Error ? err.message : String(err)}`, cuando());
        post({ type: "error", message: err instanceof Error ? err.message : String(err), tag: "ciudad" });
      }
      break;
    }
    case "tierra": {
      // Fase 6c-3, tajada 3: tomar una franja al este o al sur (si no se puede, la causa va a la pantalla).
      if (!sim || (msg.lado !== "este" && msg.lado !== "sur")) break;
      const no = marcoOf(sim)?.porQueNo(msg.lado) ?? MARCO_TXT.tierraSin;
      if (no) {
        post({ type: "error", message: no, tag: "tierra" });
        break;
      }
      sim.apply({ type: "tierra", lado: msg.lado });
      afterCommand();
      post({ type: "pueblo", view: ciudadesOf(sim)?.view() ?? null, tierra: tierraVista(sim) });
      break;
    }
    case "pause":
      // La colonia que cae: la que dejaron los vivos no sigue.
      paused = msg.paused || !!(sim && caidasOf(sim)?.terminada());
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
      else if (msg.what === "sociedad") post({ type: "sociedad", view: sociedadOf(sim)?.view() ?? null });
      else if (msg.what === "falta") post({ type: "falta", vista: autonomiaOf(sim)?.vista() ?? null });
      else if (msg.what === "pantheon") post({ type: "pantheon", ...pantheonView(sim), ...diosesPanel(sim), ...(magiaOf(sim)?.activo ? { magia: magiaOf(sim)!.vista() } : {}), ...maldicionesPanel(sim) });
      else if (msg.what === "graves") post({ type: "graves", list: gravesOf(sim) });
      else if (msg.what === "world") {
        const mod = worldOf(sim);
        if (!mod) post({ type: "world", purpose: "game", view: null, suggestions: [] });
        else
          postWorld({
            type: "world", purpose: "game", view: { ...worldViewOf(sim)!, historia: historiaVista(sim) }, suggestions: [], colony: evaluateCellOf(sim, mod.x, mod.y),
            members: clanMembers(), tick: sim.tick,
          });
      }
      else if (msg.what === "construir") {
        const c = construirOf(sim);
        if (!c || ![msg.x0, msg.y0, msg.x1, msg.y1, msg.z].every(Number.isInteger) || !ACTS_CONSTRUIR.includes(msg.act)) break;
        const p = c.orden(msg.act, msg.x0, msg.y0, msg.x1, msg.y1, msg.z, Number.isInteger(msg.mat) ? msg.mat : undefined, false);
        post({ type: "construir_previa", ...p, x0: msg.x0, y0: msg.y0, x1: msg.x1, y1: msg.y1, z: msg.z });
      } else if (msg.what === "cava_mover") {
        // CAVA-02: la prueba de Mover una sala (lo valida systems/cava.ts; no cambia la partida).
        const r = Number.isInteger(msg.pos) && Number.isInteger(msg.to) ? cavaOf(sim)?.probarMover(msg.pos, msg.to) : null;
        if (!r) break;
        const xy: number[] = [];
        for (const c of r.celdas) xy.push(sim.map.xOf(c), sim.map.yOf(c));
        const sala = cavaOf(sim)?.salaEn(msg.pos);
        const antes: number[] = [];
        for (const c of sala?.celdas ?? []) antes.push(sim.map.xOf(c), sim.map.yOf(c));
        post({ type: "cava_previa", pos: msg.pos, to: msg.to, ok: r.ok, z: r.z, celdas: xy, texto: r.texto, antes, antesZ: sala ? sala.z : -1 });
        dirty = true;
      } else if (msg.what === "tile") {
        const t = tileInfo(msg.x, msg.y, msg.z);
        if (t) post(t);
      } else if (msg.what === "grave") {
        const g = graveOf(sim, msg.person);
        if (g) post(g);
      } else if (msg.what === "candidates") {
        if (typeof msg.line === "string") post({ type: "candidates", line: msg.line, list: candidatesOf(sim, msg.line) });
      }
      break;
    case "discard_goal":
      if (!sim || typeof msg.goal !== "string" || !goalsView(sim).some((g) => g.id === msg.goal)) break;
      sim.apply({ type: "discard_goal", goal: msg.goal });
      afterCommand();
      break;
    case "demo_sequia":
      // Por enlace (`caso`): sin mundo, una partida de demo en un lugar del mapa; esa partida no se autoguarda.
      if (typeof msg.caso === "string") {
        if (sim && !worldOf(sim)) scope.onmessage?.({ data: { type: "new", seed: 31, world: lugarDemo() } } as MessageEvent<ToSim>);
        sinAutoguardar = true;
        if (sim) sim.say(demoSequiaCaso(sim, msg.caso));
      } else if (sim) sim.say(demoSequia(sim, typeof msg.dias === "number" ? msg.dias : undefined, msg.lluvia === true));
      dirty = true;
      break;
    case "demo_vecinos":
      // Ciudades vecinas, parte 1 (`?demo=vecinos`): sin mundo, una partida de demo en un lugar del mapa; no se autoguarda.
      if (sim && !worldOf(sim)) scope.onmessage?.({ data: { type: "new", seed: 31, world: lugarDemo() } } as MessageEvent<ToSim>);
      sinAutoguardar = true;
      if (sim) sim.say(demoVecinos(sim));
      dirty = true;
      lastSnap = 0;
      break;
    case "demo_batalla":
      // La guerra, parte 1: una partida de demo nueva con la batalla ya empezada; no se autoguarda (desde antes de armarla).
      sinAutoguardar = true;
      scope.onmessage?.({ data: { type: "new", seed: 31, world: lugarDemo() } } as MessageEvent<ToSim>);
      sinAutoguardar = true;
      if (sim && msg.caso === "asalto") {
        // La guerra, parte 5: la batalla en su tierra (la colonia sigue; se mira la ciudad del vecino).
        const r = demoAsalto(sim);
        sim.say(r.texto);
        if (r.clan >= 0) entrarAsalto(r.clan, true);
      } else if (sim) sim.say(demoBatalla(sim, typeof msg.caso === "string" ? msg.caso : "campo"));
      // Asalto a cabos: la era que fija la demo (el asalto sube la colonia al Asentamiento) no es un cambio de era.
      post({ type: "demo_nueva" });
      dirty = true;
      break;
    case "demo_caida":
      if (sim && !worldOf(sim)) scope.onmessage?.({ data: { type: "new", seed: 31, world: lugarDemo() } } as MessageEvent<ToSim>);
      if (sim) {
        sim.say(demoCaida(sim, typeof msg.caso === "string" ? msg.caso : undefined));
        if (sim.agents.alive <= 0) stepAndCheck();
      }
      dirty = true;
      lastSnap = 0;
      break;
    case "caida_mundo":
      // La colonia que cae: las caídas guardadas de este mundo entran a su historia (elegir lugar y partida nueva).
      diag.anotar("info", "partida", `Caídas de este mundo: ${prepararCaidas(msg.seed >>> 0, Array.isArray(msg.caidas) ? msg.caidas : [])}`);
      break;
    case "caida_pedir": {
      const c = sim ? caidaFin(sim) : null;
      if (c) post({ type: "caida", caida: c, fin: true });
      break;
    }
    case "caida_dejar": {
      const m = sim ? caidasOf(sim) : undefined;
      const ok = m?.puedeDejar();
      if (!sim || !m || !ok?.ok) {
        post({ type: "error", message: ok?.causa || "No se puede dejar la colonia ahora.", tag: "caida" });
        break;
      }
      const c = m.dejar()!;
      paused = true;
      ff = null;
      diag.anotar("aviso", "partida", `Los vivos dejaron ${c.nombre}: fin de la partida.`, cuando());
      dirty = true;
      lastSnap = 0;
      post({ type: "caida", caida: c, fin: true });
      break;
    }
    case "demo_guerra":
      // Fase 9a, solo con `?demo=guerra`: la escalada con el clan más cercano (src/client/guerra-demo.ts).
      if (sim && !worldOf(sim)) scope.onmessage?.({ data: { type: "new", seed: 31, world: lugarDemo() } } as MessageEvent<ToSim>);
      if (sim) sim.say(demoGuerra(sim, typeof msg.caso === "string" ? msg.caso : undefined));
      dirty = true;
      break;
    case "guerra":
      // Fase 9a: comprar la paz, pedirla, ofrecer una prenda o una boda (lo valida src/core/guerra).
      if (!sim || !["comprar", "paz", "prenda", "boda"].includes(msg.act) || !Number.isInteger(msg.clan)) break;
      sim.apply({ type: "guerra", act: msg.act, clan: msg.clan });
      afterCommand();
      break;
    case "batalla": {
      // La guerra, parte 2: una orden a las escuadras (la limpia `ordenLimpia`; la valida el núcleo y dice la razón).
      const o = sim ? ordenLimpia(msg.o) : null;
      if (!sim || !o) break;
      sim.apply({ type: "batalla", o });
      afterCommand();
      break;
    }
    case "magia":
      // "Magia y dioses", MD2: el ajuste de lo arcano, borrar una marca, "Que vele" (lo valida src/core/magia).
      if (!sim) break;
      if (msg.act === "ajuste" && Number.isInteger(msg.n)) sim.apply({ type: "magia", act: "ajuste", n: msg.n });
      else if (msg.act === "borrar" && Number.isInteger(msg.pos)) sim.apply({ type: "magia", act: "borrar", pos: msg.pos });
      else if (msg.act === "vigilia" && Number.isInteger(msg.persona)) sim.apply({ type: "magia", act: "vigilia", persona: msg.persona });
      else if (msg.act === "brebaje" && Number.isInteger(msg.persona)) sim.apply({ type: "magia", act: "brebaje", persona: msg.persona }); // MD4
      else if (msg.act === "callada" && Number.isInteger(msg.pos)) sim.apply({ type: "magia", act: "callada", pos: msg.pos }); // MD4
      else if (msg.act === "apartar") sim.apply({ type: "magia", act: "apartar" }); // MD4
      afterCommand();
      if (inspected !== null) sendPerson();
      break;
    case "reliquia":
      // "Magia y dioses", MD3: proponer una reliquia o pedir sacarla (lo valida src/core/dioses/reliquias.ts).
      if (!sim) break;
      if (msg.act === "proponer" && Number.isInteger(msg.dios)) sim.apply({ type: "reliquia", act: "proponer", dios: msg.dios });
      else if (msg.act === "sacar" && Number.isInteger(msg.pieza)) sim.apply({ type: "reliquia", act: "sacar", pieza: msg.pieza });
      afterCommand();
      break;
    case "demo_enfermeria":
      // Enfermería E5, solo con `?demo=enfermeria`: cuatro heridos de verdad con un curandero (src/client/enfermeria-demo.ts).
      if (sim) sim.say(demoEnfermeria(sim, typeof msg.caso === "string" ? msg.caso : undefined));
      dirty = true;
      break;
    case "enfermeria":
      // Enfermería E1: "Primero a {n}" y Quitar, No aquí, Así no, Sí y No del rincón y la cama de curar (lo valida el núcleo).
      if (!sim || typeof msg.act !== "string") break;
      sim.apply({ type: "enfermeria", act: msg.act, pos: msg.pos, to: msg.to, persona: msg.persona });
      afterCommand();
      if (inspected !== null) sendPerson();
      break;
    case "tres":
      // Vista 3D: "tres" otra vez con on solo cambia los niveles pedidos y el centro (no vuelve a mandar todo).
      if (!msg.on) tres = null;
      else (tres ??= new TresEstado()).pedir(msg.z0, msg.z1, msg.cx, msg.cy);
      snapshotSoon();
      break;
    case "view":
      if (sim) viewZ = Math.max(0, Math.min(sim.map.d - 1, msg.z | 0));
      snapshotSoon();
      break;
    case "designate":
      sim?.apply({ type: "designate", x0: msg.x0, y0: msg.y0, x1: msg.x1, y1: msg.y1, z: msg.z, mark: msg.mark as Mark, ...(msg.wet ? { wet: true } : {}) });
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
      // La hoguera se quita con 🗑 Demoler (systems/construir.ts): aquí solo se arma.
      sim.apply({ type: "hearth", x: msg.x, y: msg.y, z: msg.z });
      afterCommand();
      break;
    case "fish":
      if (!sim || ![msg.x, msg.y, msg.z].every(Number.isInteger) || !sim.map.inBounds(msg.x, msg.y, msg.z)) break;
      sim.apply({ type: "fish", x: msg.x, y: msg.y, z: msg.z, on: !!msg.on, ...(msg.act === "quitar" || msg.act === "noaqui" || msg.act === "permitir" ? { act: msg.act } : {}) });
      afterCommand();
      break;
    case "agua":
      // Fase 6b, segunda parte (systems/agua-obras.ts): nasa, pozo, picar con agua detrás, tapar (la acequia se demuele).
      if (!sim || ![msg.x, msg.y, msg.z].every(Number.isInteger) || !sim.map.inBounds(msg.x, msg.y, msg.z)) break;
      if (!["nasa", "pozo", "picar", "tapar", "cisterna", "desague"].includes(msg.act)) break;
      sim.apply({ type: "agua", act: msg.act, x: msg.x, y: msg.y, z: msg.z, on: msg.on !== false });
      afterCommand();
      break;
    case "aire":
      // Fase 6b-3 (systems/aire.ts): abrir una chimenea (quitarla es 🗑 Demoler).
      if (!sim || ![msg.x, msg.y, msg.z].every(Number.isInteger) || !sim.map.inBounds(msg.x, msg.y, msg.z) || msg.act !== "chimenea") break;
      sim.apply({ type: "aire", act: "chimenea", x: msg.x, y: msg.y, z: msg.z, on: msg.on !== false });
      afterCommand();
      break;
    case "construir":
      // Menú 🔨: Demoler, Pulir, Muro, Suelo o Grabar (lo valida systems/construir.ts).
      if (!sim || ![msg.x0, msg.y0, msg.x1, msg.y1, msg.z].every(Number.isInteger) || !ACTS_CONSTRUIR.includes(msg.act)) break;
      if (msg.mat !== undefined && !Number.isInteger(msg.mat)) break;
      sim.apply({ type: "construir", act: msg.act, x0: msg.x0, y0: msg.y0, x1: msg.x1, y1: msg.y1, z: msg.z, ...(msg.mat !== undefined ? { mat: msg.mat } : {}) });
      snapshotSoon();
      break;
    case "sociedad":
      // Fase 7, tramo 2: el lugar del rito (lo valida src/core/sociedad).
      if (!sim || !Number.isInteger(msg.pos) || msg.pos < 0 || msg.pos >= sim.map.size || !["rito", "quitar_rito"].includes(msg.act)) break;
      sim.apply({ type: "sociedad", act: msg.act, pos: msg.pos });
      afterCommand();
      break;
    case "canal":
      if (!sim || ![msg.x0, msg.y0, msg.x1, msg.y1, msg.z].every(Number.isInteger) || !sim.map.inBounds(msg.x0, msg.y0, msg.z) || !sim.map.inBounds(msg.x1, msg.y1, msg.z)) break;
      sim.apply({ type: "canal", x0: msg.x0, y0: msg.y0, x1: msg.x1, y1: msg.y1, z: msg.z });
      afterCommand();
      break;
    case "plano":
      // Ficha 15 (systems/plano.ts): ⊘ Aquí no, Permitir o ↺ Rehacer el plano.
      if (!sim || !["noaqui", "permitir", "rehacer"].includes(msg.act) || !Number.isInteger(msg.pos) || msg.pos < 0 || msg.pos >= sim.map.size) break;
      sim.apply({ type: "plano", act: msg.act, pos: msg.pos });
      afterCommand();
      break;
    case "campana":
      // Fase 9, tramo 9d (src/core/campana): "Marchar contra ellos" o el peaje de guerra (lo valida el núcleo).
      if (!sim) break;
      if (msg.act === "marchar" && Number.isInteger(msg.clan) && ["cobrar", "escarmentar", "liberar"].includes(msg.objetivo)) sim.apply({ type: "campana", act: "marchar", clan: msg.clan, objetivo: msg.objetivo });
      else if (msg.act === "peaje") sim.apply({ type: "campana", act: "peaje", on: !!msg.on });
      afterCommand();
      break;
    case "obra":
      // Fase 6a: No aquí o Permitir sobre una obra sola o una zona (lo valida systems/obras.ts). Quitarla es 🗑 Demoler.
      if (!sim || !Number.isInteger(msg.pos) || msg.pos < 0 || msg.pos >= sim.map.size || !["noaqui", "permitir", "si", "no", "mover", "asino", "solos", "quitar"].includes(msg.act)) break;
      if (msg.act === "mover" && !(Number.isInteger(msg.to) && msg.to! >= 0 && msg.to! < sim.map.size)) break;
      // "solos" desde el ajuste: `to` es el tipo de obra (lo valida systems/obras.ts).
      if (msg.act === "solos" && msg.to !== undefined && !(Number.isInteger(msg.to) && msg.to! >= 0 && msg.to! < 8)) break;
      sim.apply({ type: "obra", pos: msg.pos, act: msg.act, ...(msg.act === "mover" || (msg.act === "solos" && msg.to !== undefined) ? { to: msg.to } : {}) });
      afterCommand();
      break;
    case "trato":
      // Fase 7c: Otra propuesta, tratar otra vez, lista Nunca y la piedra del trato (lo valida src/core/comercio).
      if (!sim || !["otra", "nueva", "nunca", "mover", "noaqui", "ir", "quedar"].includes(msg.act)) break;
      if (msg.act === "mover" && !(Number.isInteger(msg.to) && msg.to! >= 0 && msg.to! < sim.map.size)) break;
      sim.apply({
        type: "trato",
        act: msg.act,
        ...(Number.isInteger(msg.card) ? { card: msg.card } : {}),
        ...(Number.isInteger(msg.clan) ? { clan: msg.clan } : {}),
        ...(Number.isInteger(msg.cat) ? { cat: msg.cat, on: !!msg.on } : {}),
        ...(msg.act === "mover" ? { to: msg.to } : {}),
      });
      afterCommand();
      break;
    case "bancal":
      // Fase 6f: el cultivo de un bancal o "Dejar vacío" (lo valida systems/huertos.ts).
      if (!sim || !Number.isInteger(msg.pos) || msg.pos < 0 || msg.pos >= sim.map.size || !Number.isInteger(msg.crop)) break;
      sim.apply({ type: "bancal", pos: msg.pos, crop: msg.crop, ...(msg.fallow !== undefined ? { fallow: !!msg.fallow } : {}) });
      afterCommand();
      break;
    case "zona":
      // Z1 ("Enfermería y zonas"): zonas del jugador y destinos de cuarto (lo valida src/core/zonas).
      if (!sim || !ordenZonaValida(msg, sim.map)) break;
      sim.apply(msg);
      afterCommand();
      break;
    case "defensa": {
      // Fase 9, tramo 9b: las órdenes del panel 🛡 Defensa (y "Organizar en paz": `mil`); las valida src/core/defensa.
      // Hasta "Organizar en paz" el worker no las atendía: los botones del panel no hacían nada.
      if (!sim || !["nivel", "armar", "guardia", "quitar", "noaqui", "techo", "vega", "mil"].includes(msg.act)) break;
      const num = (v: unknown) => (Number.isInteger(v) ? (v as number) : undefined);
      sim.apply({ type: "defensa", act: msg.act, n: num(msg.n), on: msg.on === undefined ? undefined : !!msg.on, p: num(msg.p), pos: num(msg.pos) });
      afterCommand();
      break;
    }
    case "armar":
      // Fase 9, tramo 9c: "Armar a todos" del estante de armas (src/core/elaboracion/armas.ts).
      if (!sim) break;
      sim.apply({ type: "armar", on: !!msg.on });
      afterCommand();
      break;
    case "reserva":
      // Fase 6g: el ajuste de tres niveles de una reserva (0 herramientas, 1 vasijas, 2 armas; lo valida src/core/elaboracion).
      if (!sim || !Number.isInteger(msg.fam) || !Number.isInteger(msg.nivel) || msg.fam < 0 || msg.fam > 2 || msg.nivel < 0 || msg.nivel > 2) break;
      sim.apply({ type: "reserva", fam: msg.fam, nivel: msg.nivel });
      afterCommand();
      break;
    case "encargo":
      // Fase 6g, tramo 2: el encargo de tres toques (o quitar uno); lo valida src/core/elaboracion.
      if (!sim || !Number.isInteger(msg.f) || !Number.isInteger(msg.mat) || !Number.isInteger(msg.para)) break;
      sim.apply({ type: "encargo", f: msg.f, mat: msg.mat, para: msg.para, mejor: !!msg.mejor, ...(Number.isInteger(msg.quitar) ? { quitar: msg.quitar } : {}) });
      afterCommand();
      break;
    case "autonomia":
      // Fase 6a: "¿Cuánto hacen solos?" (lo valida systems/obras.ts).
      if (!sim || !Number.isInteger(msg.nivel)) break;
      sim.apply({ type: "autonomia", nivel: msg.nivel });
      afterCommand();
      break;
    case "falta":
      // Autonomía, tramo 4: Parar, Soltar o Primero de una fila de "Lo que falta" (lo valida systems/autonomia.ts).
      if (!sim || typeof msg.fila !== "string" || (msg.act !== "parar" && msg.act !== "soltar" && msg.act !== "primero")) break;
      sim.apply({ type: "falta", act: msg.act, fila: msg.fila });
      afterCommand();
      post({ type: "falta", vista: autonomiaOf(sim)?.vista() ?? null });
      break;
    case "demo_vista": {
      if (!sim) break;
      const sab = saberOf(sim);
      if (!sab) break;
      // Tajada 3: también los objetos del saber (vasijas, ahumadero, horno, estantes, círculo, piedra del rito).
      const keys = ["fuego_lento", "conteo", "calendario", "caza_certera", "herramienta_dura", "vasijas", "conserva", "horno", "almacen", "consejo", "ritos", "curar"];
      sim.stock.food = Math.max(sim.stock.food, 160);
      const was = sab.unlocked.bind(sab);
      sab.unlocked = (k: string) => keys.includes(k) || was(k);
      sab.knows = () => true;
      // Una hoguera junto al primero de la colonia si no hay ninguna (la partida nueva empieza sin fuego).
      const st = stoneAgeOf(sim);
      if (st && !st.hearthPos.length && sim.agents.count) {
        const m = sim.map, p0 = sim.agents.pos[0];
        const x0 = m.xOf(p0), y0 = m.yOf(p0), z0 = m.zOf(p0);
        for (let r = 2; r < 6 && !st.hearthPos.length; r++)
          for (let dy = -r; dy <= r && !st.hearthPos.length; dy++)
            for (let dx = -r; dx <= r && !st.hearthPos.length; dx++) {
              if (!m.inBounds(x0 + dx, y0 + dy, z0) || m.tiles[m.idx(x0 + dx, y0 + dy, z0)] !== Tile.Open) continue;
              sim.stock.stone += 10;
              sim.apply({ type: "hearth", x: x0 + dx, y: y0 + dy, z: z0 });
            }
        st.fuel += 40;
      }
      const day = TICKS_PER_DAY;
      const target = msg.night ? day / 2 + 100 : day + 50;
      for (let n = 0; n < 3 * day && (sim.tick % day !== target % day || n < 1); n++) sim.step();
      // Tajada 3: una tumba con su piedra, un herido vendado y, de día, uno que sopla y otro que trae la presa.
      const g = vistaGanchos(sim), ag = sim.agents, hp0 = st?.hearthPos[0] ?? -1;
      if (g && hp0 >= 0) {
        const m = sim.map, hx = m.xOf(hp0), hy = m.yOf(hp0), hz = m.zOf(hp0);
        for (let r = 4; r < 8; r++) {
          const t = m.idx(hx - r, hy + 1, hz);
          if (m.inBounds(hx - r, hy + 1, hz) && m.tiles[t] === Tile.Open && g.tumba(t, ag.nameId[0] ?? 0, -1)) break;
        }
        const ev = eventsOf(sim);
        if (ev && ag.count > 1) ev.state.injuries.set(ag.nameId[1], { g: 1, u: sim.tick + day });
        if (st && !msg.night && ag.count > 3) {
          ag.pos[2] = m.idx(hx + 1, hy, hz);
          st.soplan.push(2, sim.tick + 400);
          st.cargan.push(3, 0, 4, 1, 1, hp0, sim.tick);
          paused = true; // quieto para la captura: sin camino, la presa se entregaría en la próxima vuelta
        }
      }
      // REV6C-10: la cámara va a la hoguera (la que había o la que se acaba de poner), como en `?demo=agua`.
      if (hp0 >= 0) post({ type: "demo_agua", look: [sim.map.xOf(hp0), sim.map.yOf(hp0), sim.map.zOf(hp0)] });
      dirty = true;
      lastSnap = 0;
      break;
    }
    case "demo_pueblo": {
      // Solo con `?demo=pueblo` (main.ts): la principal lista para fundar, o con la aldea ya fundada.
      try {
        paused = true;
        // Fase 9e: los casos "indep…" (la independencia de una hija) se arman aparte.
        // Fase 10e: los casos "mercado…" (la moneda, los mercaderes y la liga) también.
        const d = msg.caso.startsWith("indep") ? armarIndependencia(msg.caso) : msg.caso.startsWith("mercado") ? armarMercado(msg.caso) : armarPueblo(msg.caso);
        // armarPueblo ya instaló los sistemas: se adopta con su buscador de caminos rehecho al cargarla.
        const again = loadSim(saveSim(d));
        start(again);
        post({ type: "loaded", tag: "ciudad" });
        post({ type: "pueblo", view: ciudadesOf(again)?.view() ?? null, tierra: tierraVista(again) });
      } catch (err) {
        post({ type: "error", message: err instanceof Error ? err.message : String(err) });
      }
      break;
    }
    case "demo_exterior": {
      // Fase 8, solo con `?demo=exterior`: rumores, guerras y una hueste en marcha (src/client/exterior-demo.ts).
      if (sim) sim.say(demoExterior(sim));
      dirty = true;
      break;
    }
    case "demo_campana": {
      // Fase 9, tramo 9d, solo con `?demo=campana` (src/client/campana-demo.ts).
      if (sim) sim.say(demoCampana(sim));
      dirty = true;
      break;
    }
    case "demo_trato": {
      // Solo con `?demo=trato` (main.ts): llegan comerciantes del clan más cercano ya. No es parte del juego.
      const co = sim ? comercioOf(sim) : undefined;
      if (!sim || !co) break;
      sim.stock.stone += 80;
      const sa = stoneAgeOf(sim);
      if (sa) {
        const hh = stoneAgeSystemOf(sim)?.herr;
        if (hh) hh.poner(3);
        else sa.tools += 3;
        sa.fuel += 40;
      }
      // Tramo 1 de la 7c: piezas en la repisa (una de obsidiana fina con autor) y vasijas, para ver sus líneas.
      const el = elaboracionOf(sim);
      if (el && sim.agents.count) {
        for (const [f, mat, g] of [[Forma.Pico, 1, Grado.Fino], [Forma.Lanza, 2, Grado.Bueno], [Forma.Azada, 0, Grado.Comun], [Forma.Pico, 0, Grado.Comun]]) {
          const k = el.dar(0, f, mat, g, 0);
          el.autor[k] = sim.agents.nameId[0];
          el.holder[k] = -1;
        }
        el.vasijas[Grado.Comun] += 6;
        el.vasijas[Grado.Fino] += 2;
        el.version++;
      }
      const w = co.world;
      const clan = w.world.clans.filter((k) => !w.gone[k.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id)[0];
      if (!clan) break;
      const v = { c: clan.id, k: 0, n: 3, a: sim.tick, l: sim.tick + 4 * TICKS_PER_DAY, card: -1, o: [0, 0, 0, 0] as [number, number, number, number] };
      w.visitors.push(v);
      v.card = co.llegan(v, clan, 4, w.regionName(clan.x, clan.y));
      afterCommand();
      break;
    }
    case "demo_rareza": {
      // Solo con `?demo=rarezas` (main.ts): no es parte del juego.
      const rz = sim && rarezasOf(sim);
      if (!sim || !rz) break;
      // 9g: demoRareza("guerra") arma un choque parejo, uno perdido y el que volvió (events/rarezas/guerra.ts).
      if (msg.caso === "guerra") {
        rarezasGuerraOf(sim)?.demo();
        afterCommand();
        break;
      }
      // 10h: demoRareza("edades") publica a mano la cadena de la carbonera (src/core/edades/rarezas.ts).
      if (msg.caso === "edades") {
        const s10h = sim;
        rarezasEdadesOf(s10h)?.demo((e) => publicarEdad(s10h, e));
        afterCommand();
        break;
      }
      const mat = msg.caso === "gas" ? Mat.Hulla : msg.caso === "iman" ? Mat.Hierro : -1;
      if (mat >= 0 && sim.agents.count) {
        const m = sim.map, p0 = sim.agents.pos[0];
        const i = m.idx(m.xOf(p0) + 2, m.yOf(p0), 1);
        m.setTile(i, Tile.Open);
        m.mats[i] = mat;
        sim.mined[mat] += 12;
        const ev = eventsOf(sim);
        if (ev) ev.state.maxDepth = Math.max(ev.state.maxDepth, 1);
      }
      const id = msg.caso === "gas" ? "gas_veta" : msg.caso === "iman" ? "piedra_iman" : msg.caso;
      try {
        rz.forzar(id);
      } catch {
        /* id desconocido */
      }
      afterCommand();
      break;
    }
    case "demo_sociedad":
      // Solo con `?demo=sociedad` (main.ts): lo de la sociedad en el mapa y el panel (sociedad-demo.ts).
      if (!sim) break;
      post({ type: "demo_agua", look: demoSociedad(sim) });
      dirty = true;
      lastSnap = 0;
      break;
    case "demo_hecho":
      // Solo con `?demo=hecho` (main.ts): picos de materiales y grados distintos, repisa, fosa y vasijas (hecho-demo.ts).
      if (!sim) break;
      post({ type: "demo_agua", look: demoHecho(sim) });
      dirty = true;
      lastSnap = 0;
      break;
    case "demo_construir":
      // Solo con `?demo=construir` (main.ts): losas, pulido y grabados para revisar el menú 🔨, tramo 2.
      if (!sim) break;
      // Muros, parte 2: `caso` "casas" (cinco casas con su techo; la demo no se autoguarda). Parte 5: `era` es la de cada
      // obra de la demo (solo vista: la partida no cambia de era) y `renovar` las deja viejas para verlas renovarse.
      if (msg.caso === "casas" || msg.caso === "salas3d") sinAutoguardar = true;
      post({ type: "demo_agua", look: msg.caso === "muros" ? demoMuros(sim) : msg.caso === "casas" ? demoCasas(sim, !!msg.pisos, typeof msg.era === "number" ? msg.era : 0, !!msg.renovar, !!msg.muralla, !!msg.familias) : msg.caso === "salas3d" ? demoSalas3d(sim) : demoConstruir(sim) });
      dirty = true;
      lastSnap = 0;
      break;
    case "demo_huertos":
      // Solo con `?demo=huertos` (main.ts): bancales en estados distintos para revisar el dibujo y la tarjeta.
      if (!sim) break;
      demoHuertos(sim);
      dirty = true;
      lastSnap = 0;
      break;
    case "demo_obras": {
      // Solo con `?demo=obras` (main.ts): arma el caso para revisar la pantalla sin jugar días (obras-demo.ts).
      if (!sim) break;
      demoObras(sim, msg.caso);
      dirty = true;
      lastSnap = 0;
      break;
    }
    case "demo_caos": {
      // Solo con `?demo=caos` (main.ts): un huerto que prende (client/caos-demo.ts) y dónde mirar. No es parte del juego.
      if (!sim) break;
      post({ type: "demo_agua", look: demoCaos(sim, String(msg.caso)) });
      dirty = true;
      lastSnap = 0;
      break;
    }
    case "demo_cava": {
      // Solo con `?demo=cava` (main.ts): juega hasta el caso (client/cava-demo.ts) y dice dónde mirar. No es parte del juego.
      if (!sim) break;
      post({ type: "demo_agua", look: demoCava(sim, String(msg.caso)) });
      dirty = true;
      lastSnap = 0;
      break;
    }
    case "demo_agua": {
      // Solo con `?demo=agua` (main.ts): arma el caso para revisar la pantalla del agua. No es parte del juego.
      if (!sim) break;
      post({ type: "demo_agua", look: demoAgua(sim, String(msg.caso)) });
      dirty = true;
      lastSnap = 0;
      break;
    }
    case "brasa":
      // Fase 6e: luz toda la noche o dormir, en una hoguera o en todas (lo valida systems/vista.ts).
      if (!sim || !Number.isInteger(msg.pos) || msg.pos < 0 || msg.pos >= sim.map.size) break;
      sim.apply({ type: "brasa", pos: msg.pos, luz: !!msg.luz, todas: !!msg.todas });
      afterCommand();
      break;
    case "water_path":
      if (!sim) break;
      sim.apply({ type: "water_path" });
      afterCommand();
      break;
    case "inquiry_assign": {
      // Fase 5 (contrato src/core/saber/api.ts): asignar un enano a una línea (−1 = nadie). La valida el saber.
      if (!sim || !saberOf(sim) || typeof msg.line !== "string" || !Number.isInteger(msg.agent) || (msg.agent !== -1 && !validAgent(msg.agent))) break;
      sim.apply({ type: "inquiry_assign", line: msg.line, agent: msg.agent });
      afterCommand();
      break;
    }
    case "inquiry_teach": {
      if (!sim || !saberOf(sim) || typeof msg.saber !== "string" || !validAgent(msg.teacher) || !validAgent(msg.learner) || msg.teacher === msg.learner) break;
      sim.apply({ type: "inquiry_teach", saber: msg.saber, teacher: msg.teacher, learner: msg.learner });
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
    case "cronica":
    case "relato":
    case "biografia":
    case "mitos": {
      const api = cronicaApi();
      const r = api && answerCronica(api, msg);
      if (r) post(r);
      break;
    }
    case "criatura":
      // Fase 8e (C1, C2 y C4): lo que se decide de las criaturas (tocón, sal, cebo, quemar, criar, soltar, velario…,
      // y de las Grandes: lindero, ofrenda, ahuyentar, cacería, restos y nido).
      if (!sim || !ordenCriaturaValida(msg as unknown as Record<string, unknown>)) break;
      sim.apply({ ...msg, type: "criatura" });
      afterCommand();
      break;
    case "demo_metal": {
      // Fase 10, tramo 10a, solo con `?demo=metal`: el Bronce a mano, carbonera y horno de verdad (metal-demo.ts).
      if (!sim) break;
      const r = demoMetal(sim, typeof msg.caso === "string" ? msg.caso : "");
      sim.say(r.dice);
      post({ type: "demo_agua", look: r.look });
      dirty = true;
      lastSnap = 0;
      break;
    }
    case "demo_crianza": {
      // 8e (C2, vista), solo con `?demo=crianza`: una crianza de verdad para revisar el 3D y la tarjeta (crianza-demo.ts).
      if (!sim) break;
      const r = demoCrianza(sim, typeof msg.caso === "string" ? msg.caso : "");
      sim.say(r.dice);
      post({ type: "demo_agua", look: r.look });
      dirty = true;
      lastSnap = 0;
      break;
    }
    case "demo_dioses": {
      // "Magia y dioses", MD5, solo con `?demo=dioses`: un dios despierto de verdad con lo que se ve (dioses-demo.ts).
      // No mueve la cámara: dice dónde está el altar (`verAltar()` de demos.ts la lleva solo si se lo llama).
      if (!sim) break;
      sim.say(demoDioses(sim, typeof msg.caso === "string" ? msg.caso : "").dice);
      dirty = true;
      lastSnap = 0;
      break;
    }
    case "carros":
      // Fase 10, tramo 10b: trazar un camino, vía o rampa en L (lo valida src/core/carros; sin el saber no hace nada).
      if (!sim || ![msg.x0, msg.y0, msg.x1, msg.y1, msg.z].every(Number.isInteger)) break;
      sim.apply({ type: "carros", act: msg.act, x0: msg.x0, y0: msg.y0, x1: msg.x1, y1: msg.y1, z: msg.z });
      afterCommand();
      break;
    case "fuerza":
      // Fase 10, tramo 10i: las órdenes de la tarjeta de una obra de fuerza (las valida src/core/fuerza).
      if (!sim || !Number.isInteger((msg as { pos?: number }).pos)) break;
      sim.apply(msg);
      afterCommand();
      break;
    case "vapor":
    case "sucio":
    case "rayo":
    case "barrios":
    case "sellado": {
      // Fase 11, tramo 11j: las órdenes de las eras 7 a 9 (las valida cada tramo; sin su saber no hacen nada).
      if (!sim) break;
      const nums = Object.entries(msg).filter(([k]) => k !== "type" && k !== "act" && k !== "k" && k !== "uso" && k !== "c");
      if (!nums.every(([, v]) => typeof v === "boolean" || Number.isInteger(v))) break;
      sim.apply(msg);
      afterCommand();
      break;
    }
    case "demo_industria": {
      // 11j, solo con `?demo=industria`: una muestra de cada cosa de las eras 7 a 9 junto al fuego (src/client/industria-demo.ts).
      if (!sim) break;
      const r = demoIndustria(sim, typeof msg.caso === "string" ? msg.caso : "");
      sim.say(r.dice);
      if (r.look) post({ type: "demo_agua", look: r.look });
      dirty = true;
      lastSnap = 0;
      break;
    }
    case "demo_edades": {
      // 10i, solo con `?demo=edades`: una muestra de cada cosa de las eras junto al fuego (src/client/edades-demo.ts).
      if (!sim) break;
      const r = demoEdades(sim, typeof msg.caso === "string" ? msg.caso : "");
      sim.say(r.dice);
      if (r.look) post({ type: "demo_agua", look: r.look });
      dirty = true;
      lastSnap = 0;
      break;
    }
    case "demo_carros": {
      // 10b, solo con `?demo=carros`: carros, cantera y la carta del caso (src/client/carros-demo.ts).
      if (!sim) break;
      const r = demoCarros(sim, typeof msg.caso === "string" ? msg.caso : "");
      sim.say(r.dice);
      if (r.look) post({ type: "demo_agua", look: r.look });
      dirty = true;
      lastSnap = 0;
      break;
    }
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
  // REV5-02: las cartas buenas o neutras sin opciones no detienen ⏩ (quedan en la pila de cartas); sí las que piden
  // decisión, las malas, las amenazas y las que pausan con los ajustes del jugador ("pausar en todo").
  const stop = newCards?.find((c) => c.gravity === "mala" || c.gravity === "amenaza" || cardPauses(c, autoSettings));
  if (stop) {
    reason = `Novedad: ${stop.title}`;
    openCard = stop.id;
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

/**
 * Fase 6e, tajada 3: ¿lleva venda de musgo? Herido grave sin sanar y la colonia sabe "Hierba de la herida" (la hierba es
 * lo que hace que se complique menos: events/heridas.ts). Sin heridos, una lectura.
 */
function vendado(person: number): boolean {
  const s = sim!;
  const inj = eventsOf(s)?.state.injuries;
  if (!inj || inj.size === 0) return false;
  const h = inj.get(person);
  return !!h && h.g > 0 && h.u > s.tick && s.saber?.unlocked("curar") === true;
}

function injuredList(): { agent: number; name: string; fem?: boolean }[] {
  const s = sim!;
  const inj = eventsOf(s)?.state.injuries;
  if (!inj || inj.size === 0) return [];
  const a = s.agents;
  const out: { agent: number; name: string; fem?: boolean }[] = [];
  const pp = s.people instanceof People ? s.people : null;
  for (let i = 0; i < a.count; i++) {
    if (a.tier[i] === 0 || a.activity[i] === Activity.Dead) continue;
    const h = inj.get(a.nameId[i]);
    if (!h || !h.g || h.u <= s.tick) continue;
    // REV6C-09: la concordancia ("herida grave"): el sexo de la persona (0 = mujer, people.ts).
    const fem = pp !== null && a.nameId[i] < pp.count && pp.sex[a.nameId[i]] === 0;
    out.push({ agent: i, name: s.names[a.nameId[i]] ?? "Un colono", ...(fem ? { fem: true } : {}) });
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
    trato: comercioOf(sim!)?.slow() ?? null,
    hecho: elaboracionOf(s)?.hechoVista() ?? null,
    defensa: defensaOf(s)?.slow() ?? null,
    thirst: aguaOf(s)?.thirstView() ?? null,
    obras: obrasSlow(),
    piedras: construirOf(s)?.piedrasView() ?? [],
    saberVe: { cuenta: s.saber?.unlocked("conteo") === true, brasa: s.saber?.unlocked("fuego_lento") === true, lunas: s.saber?.unlocked("calendario") === true, pulir: !s.saber || s.saber.has("piedra_pulida") },
  };
}

/** Fase 6a: obras solas en marcha y el pendiente "no hay sitio" (systems/obras.ts). */
function obrasSlow(): SlowInfo["obras"] {
  const ob = obrasOf(sim!);
  return ob ? ob.slow() : null;
}

// --- REV4-11: los visitantes acampan en la ladera (z = 0), al borde del campamento y del lado de su clan ---
/** Lugar elegido para cada visita (clan:llegada): no se mueve mientras dura, aunque cambien las casillas. */
let campCache: { sim: Sim | null; camps: Map<string, { tent: [number, number]; people: number[]; manta?: [number, number]; from?: [number, number] }> } = { sim: null, camps: new Map() };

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
      // Fase 7c: con la piedra del trato, acampan a su lado (a dos casillas) y tienden la manta junto a ella.
      const clan = mod.world.clans[v.c];
      let dx = Math.sign(clan.x - mod.x), dy = Math.sign(clan.y - mod.y);
      if (!dx && !dy) dx = 1;
      const piedra = comercioOf(s)?.piedra;
      const px = piedra ? m.xOf(piedra.pos) : -1, py = piedra ? m.yOf(piedra.pos) : -1;
      if (piedra) {
        used.add(py * m.w + px);
        for (let yy = py - 1; yy <= py + 1; yy++) for (let xx = px - 1; xx <= px + 1; xx++) used.add(yy * m.w + xx);
      }
      const cx = piedra ? px + dx * 2 : (m.w >> 1) + dx * 7, cy = piedra ? py + dy * 2 : (m.h >> 1) + dy * 7;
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
      // La manta, al pie de la piedra; llegan por el borde del lado de su clan.
      const manta: [number, number] | undefined = piedra && v.k === 0 ? [px, py + 1] : undefined;
      const from: [number, number] = [Math.max(0, Math.min(m.w - 1, (m.w >> 1) + dx * (m.w >> 1))), Math.max(0, Math.min(m.h - 1, (m.h >> 1) + dy * (m.h >> 1)))];
      camp = { tent, people, manta, from };
      campCache.camps.set(key, camp);
    }
    const clan = mod.world.clans[v.c];
    const co = comercioOf(s);
    out.push({
      clan: clan.id,
      name: clan.name,
      kind: v.k === 0 /* comerciantes (world/index.ts) */ ? "comerciantes" : "viajeros",
      card: v.card,
      tent: camp.tent,
      // Fase 7c, tramo 1: en el depósito mudo dejan sus cosas en la piedra y esperan lejos (solo se ve su humo).
      people: v.k === 0 && co?.esMudo(v.c) ? [] : camp.people,
      ...(v.k === 0 && co?.esMudo(v.c) ? { mudo: true } : {}),
      arrived: v.a,
      leaves: v.l,
      ...(camp.from ? { from: camp.from } : {}),
      ...(camp.manta && co ? { manta: camp.manta, goods: co.mantas(v.c) } : {}),
    });
  }
  for (const k of [...campCache.camps.keys()]) if (!alive.has(k)) campCache.camps.delete(k);
  return out;
}

// --- Fase 4: el lugar en la partida (LUGAR-01/02/04, MAPA-02/05) ---

/** ¿La herramienta 🌱 está elegida? (la pantalla lo avisa con "farmwater"). */
let farmWaterOn = false;
/** Nivel y versión del mapa de la última máscara de agua enviada ("-" = sin máscara). */
let farmWaterKey = "";
/** Nivel y versiones del último estado del agua enviado (fase 6b). */
let waterStateKey = "";
/** Nivel y versiones de los últimos objetos del agua enviados (fase 6b, segunda parte). */
let aguaObjKey = "";
let pulidasKey = "";
/** Fase 7, tramo 2: clave de las marcas de la sociedad enviadas (nivel, versión, día). */
let sociedadKey = "";
/** Ficha 15: clave del plano de la colonia enviado (nivel y versión). */
let planoKey = "";
/** Fase 6f: clave de los bancales enviados (nivel, versión de los huertos, cambios de casillas de huerto). */
let plotsKey = "";
/** Z1: la clave de la última vista de zonas, lo que se mandó y su versión (sube cuando cambia lo que se manda). */
let zonasKey = "";
let zonasJs = "";
let zonasSeq = 0;

/** Casillas del nivel z con agua a FARM_WATER_RADIUS o menos (farm-water.ts, la misma regla que farms.ts waterNear). */
function farmWaterMask(z: number): Uint8Array {
  const m = sim!.map;
  const aq = aguaOf(sim!);
  const out = waterMask(m.tiles, m.w, m.h, z, FARM_WATER_RADIUS, aq ? aq.levelStates(z) : undefined);
  // CIE6-06: también lo que riegan la acequia y el pozo (la misma regla que farmBasin).
  aq?.obras.markFarmSources(z, out);
  return out;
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
  // Fase 8b: la casilla es de una ruina de los de antes.
  const ru = ruinasOf(s)?.linea(x, y, z);
  if (ru) out.ruina = ru;
  if (t === Tile.Open && !m.marks[i]) out.farm = farmInfo(i, false);
  if (t === Tile.Farm) {
    // Fase 6f: el bancal (huertos.ts) en lugar del rinde fijo de antes.
    const h = huertosOf(s);
    const v = h?.view(i);
    if (v) out.bancal = { ...v, pos: i };
  }
  // Fase 6e, tajada 3: el objeto del saber de la casilla. Fase 6g: la repisa, la fosa, los tiestos y las vasijas
  // tienen la tarjeta de la elaboración (con la reserva en tres niveles).
  const el = elaboracionOf(s)?.tarjetaEn(i) ?? null;
  if (el) out.elab = el;
  else {
    const obj = vistaOf(s)?.tarjetaEn(i);
    if (obj) out.objeto = obj;
  }
  // Fase 6b: la cuenca del agua (estado, peces, puesto), y el aviso de la roca pegada al agua.
  const aq = aguaOf(s);
  if (t === Tile.Water && aq) {
    const w = aq.info(i);
    if (w) out.water = w;
  } else if (dig && besideWater(m, i)) out.besideWater = true;
  // Fase 6b, segunda parte: filtración con aviso, nasa, pozo, acequia, vega y limo.
  const ag = aq?.obras.tileInfo(i);
  if (ag) out.agua = ag;
  // Fase 6b-3: el humo del cuarto y la chimenea (systems/aire.ts), dentro de lo del agua.
  const air = aireOf(s)?.tileInfo(i);
  if (air) out.agua = { ...(out.agua ?? {}), aire: air };
  // Fase 6a: la obra sola de la casilla (fantasma, en obra o hecha) y la zona "No aquí".
  const ob = obrasOf(s);
  const obra = ob?.info(i);
  if (obra) out.obra = obra;
  else if (ob && m.walkable(i)) {
    // Fase 6a-2: el cuarto deducido también en el suelo del cuarto, sin obra (cimiento 13d).
    const c = ob.cuarto(i);
    if (c) out.cuarto = c;
  }
  // Fase 6a, tramo 2: el taller deducido (el puesto o el cuarto que lo tiene).
  const tl = ob?.tallerDe(i);
  if (tl) out.taller = tl;
  // Fase 6g, tramo 3: la tarjeta del taller de tallado (qué se hace, la reserva y el Encargar), en su puesto.
  if (tl && tl.tipo === 0 && tl.pos === i && !out.elab) {
    const te = elaboracionOf(s)?.tarjetaTaller(i);
    if (te) out.elab = te;
  }
  const co = construirOf(s);
  if (co) out.construir = co.tile(i);
  const sot = sociedadOf(s)?.tile(i); // fase 7, tramo 2
  if (sot) out.sociedad = sot;
  const plt = planoOf(s)?.tile(i); // ficha 15: la zona del plano
  if (plt) out.plano = plt;
  const diosT = diosesOf(s)?.tarjeta(i); // MD1: lo que ofendería a un dios despierto, antes del toque
  if (diosT) out.dios = diosT;
  const mgT = magiaOf(s); // MD2: la marca y el lugar de poder de la casilla
  const mgL = mgT?.tarjeta(i);
  if (mgL?.length) {
    const md4 = mgT!.tarjetaMd4(i); // MD4: la olla que silba y la tumba con quien hablar
    out.magia = { lineas: mgL, marca: mgT!.st.marcas.some((x) => x.i === i), pos: i, ...(md4.apartar ? { apartar: true } : {}), ...(md4.hablar >= 0 ? { hablar: s.names[md4.hablar] ?? "" } : {}) };
  }
  const enfT = enfermeriaOf(s)?.tarjetaEn(i); // enfermería E1: la cama de curar o lo pedido
  if (enfT) out.enfermeria = enfT;
  // Enfermería E5 (E-V7): el cuarto de curar de la casilla, con su grado y lo que le falta.
  const cc = (out.cuarto ?? out.obra?.cuarto)?.fn === 8 ? enfermeriaOf(s)?.cuartos() : undefined;
  if (cc?.length) {
    const tiles = ob?.cuartoCerrado(i);
    const q = tiles ? cc.find((x) => tiles.includes(x.llave)) : undefined;
    if (q) out.cuartoCurar = q;
  }
  const no = ob?.zonaProhibida(i);
  if (no) out.noObras = no;
  const edT = edadesTarjeta(s, i); // 10i: la obra de fuerza con su barra, el camino, los vehículos y el mercado
  if (edT) out.edades = edT;
  const inT = industriaTarjeta(s, i); // 11j: la obra de las eras 7 a 9 con sus botones, la barra del rayo, humo, agua, barrio
  if (inT) out.industria = inT;
  return out;
}

/** ¿La casilla i toca agua (4 vecinos del nivel, arriba o abajo)? */
function besideWater(m: Sim["map"], i: number): boolean {
  const w = m.w;
  const plane = w * m.h;
  const x = i % w;
  const y = Math.floor((i % plane) / w);
  const W: number = Tile.Water;
  return (
    (x > 0 && m.tiles[i - 1] === W) || (x < w - 1 && m.tiles[i + 1] === W) || (y > 0 && m.tiles[i - w] === W) || (y < m.h - 1 && m.tiles[i + w] === W) ||
    (i >= plane && m.tiles[i - plane] === W) || (i + plane < m.size && m.tiles[i + plane] === W)
  );
}

/**
 * Cuánto rendiría por día una casilla de bancal en la casilla i (LUGAR-02, fase 6f: bollo de cueva cuidado por la
 * colonia, menos la semilla): hoy, una entera y en el año.
 */
function farmInfo(i: number, planted: boolean): NonNullable<TileMsg["farm"]> {
  const s = sim!;
  const c = climateOf(s);
  const season = dateOf(s.tick).season;
  const surface = i < s.map.w * s.map.h;
  const h = huertosOf(s);
  const e = h ? h.expectTile(i, season) : { perDay: 0, full: 0, water: wetNear(s, i) };
  const every = surface ? c.farmSurfaceEvery[season] ?? 1 : 1;
  let note = "";
  if (surface && every === 0) note = c.cold[season] ? "la helada lo frena: no da nada hasta que pase" : "la sequía lo frena: no da nada hasta que pase";
  else if (surface && every > 1) note = c.cold[season] || season === 3 ? "el frío lo frena: da la mitad" : season === 1 ? "la sequía del verano lo frena: da la mitad" : "rinde la mitad en esta estación";
  let year = 0;
  if (h) for (let q = 0; q < 4; q++) year += h.expectTile(i, q).perDay;
  return {
    planted, perDay: Math.round(e.perDay * 100) / 100, full: Math.round(e.full * 100) / 100, yearPct: e.full > 0 ? Math.round((year / 4 / e.full) * 100) : 0,
    water: e.water, radius: FARM_WATER_RADIUS, dryPct: c.dryFarmPct, season: SEASONS[season], seasonNote: note,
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
    if (sp < NUM_SPECIES && SPECIES[sp].dangerous && !crianzaOf(s)?.criado(k)) n[sp]++;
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
    ...farmLines(s, st.farms),
    ...seedInfo(s),
  };
}

/** CIE6-03: la fila 🌱 del almacén y lo que crece un bancal lejos del agua, del núcleo (huertos.ts). */
function farmLines(s: Sim, farms: number): { farmsLine?: string; farLine?: string } {
  const h = huertosOf(s);
  if (!h) return {};
  return { farmsLine: farms > 0 ? h.lineaLugar() : undefined, farLine: h.lejosTexto() };
}

/** Fase 6f: la semilla guardada y la línea de "faltan manos" de los bancales, para el almacén. */
function seedInfo(s: Sim): { seed?: string; hands?: string } {
  const h = huertosOf(s);
  if (!h || !h.bancales.length) return {};
  const v = h.seedView();
  const seed = v.byCrop.length ? v.byCrop.map((b) => `${b.name.toLowerCase()} ${b.n}`).join(", ") : "ninguna";
  return { seed, hands: h.handsLine() ?? "" };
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
    const ob = obrasOf(s);
    if (growth && ob) growth.camas = ob.lugaresDormir(); // REV6C-11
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
      (f.mark[k] === 2 ? FA_DEFENSE : 0) |
      (crianzaOf(sim!)?.criado(k) ? FA_CRIADO : 0);
    tmp.push(k, sp, m.xOf(p), m.yOf(p), flags);
  }
  return Int16Array.from(tmp);
}

/** Hogueras del nivel visible: x, y, estado (encendida, dormida ahora con la brasa tapada, luz toda la noche). */
function hearthsAt(z: number): Int16Array {
  const st = sim ? stoneAgeOf(sim) : undefined;
  if (!st || !st.hearthPos.length) return new Int16Array(0);
  const m = sim!.map;
  const sys = stoneAgeSystemOf(sim!);
  const vi = vistaOf(sim!);
  const tmp: number[] = [];
  for (let h = 0; h < st.hearthPos.length; h++) {
    const p = st.hearthPos[h];
    if (m.zOf(p) !== z) continue;
    const r = sys ? sys.lightRadius(h) : 0;
    tmp.push(m.xOf(p), m.yOf(p), (st.hearthFuel[h] > 0 ? HEARTH_LIT : 0) | (sys?.dozing(h) ? HEARTH_DOZING : 0) | (vi?.velando(p) ? HEARTH_VELA : 0) | (r << HEARTH_R_SHIFT));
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
/** Nivel y pasión por oficio para la tabla de prioridades (solo lee: no toca el estado ni el stateHash). */
function oficiosDe(person: number): { levels?: number[]; passion?: number[] } {
  const pp = sim?.people;
  if (!pp) return {};
  return { levels: SKILLS.map((_, i) => pp.skillLevel(person, i)), passion: SKILLS.map((_, i) => pp.passionOf?.(person, i) ?? 0) };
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
      ...oficiosDe(person),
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
    kin: kinAgents(card), origin: originOf(person), saberes: dead ? undefined : personSaberesOf(sim, person, saberFeed.data),
    lugar: dead ? null : lugarOf(agent),
    sociedad: dead ? undefined : sociedadOf(sim)?.persona(person),
    lleva: dead ? null : (elaboracionOf(sim!)?.piezaVista(elaboracionOf(sim!)!.piezaDe(agent)) ?? null),
    manos2: dead ? undefined : elaboracionOf(sim!)?.fichaTramo2(agent), // fase 6g, tramo 2
    linaje: linajeDe(sim, person), // fase 8d
    salud: dead ? undefined : (enfermeriaOf(sim)?.ficha(person) ?? undefined), // enfermería E1
    magia: dead ? undefined : (magiaOf(sim)?.ficha(person) ?? undefined), // MD2: don, hondura y "Que vele"
    maldicion: dead ? undefined : (maldicionesOf(sim)?.ficha(person) ?? undefined), // MD3: maldito, por qué y cómo se levanta
  });
}

/** Fase 6a: "su lugar" para la ficha (frase y casilla para llevar la cámara). */
function lugarOf(agent: number): PersonMsg["lugar"] {
  const ob = sim ? obrasOf(sim) : undefined;
  if (!ob) return null;
  const text = ob.lugarDe(agent);
  if (!text) return null;
  const p = ob.lugarAsignado(agent);
  const m = sim!.map;
  return { text, x: p >= 0 ? m.xOf(p) : -1, y: p >= 0 ? m.yOf(p) : -1, z: p >= 0 ? m.zOf(p) : -1 };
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

// --- Crónica (fase 6): la de src/core/cronica (registerSystems la instala siempre; AUD6-04) ---

let cronica: CronicaApi | null = null;
function cronicaApi(): CronicaApi | null {
  if (!sim) return null;
  if (!cronica) cronica = cronicaOf(sim) ?? null;
  return cronica;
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
  // Historia entre dos: la cita real va en lugar de la causa general (people/citas.ts).
  if (c.cita) {
    out.cause = c.cita.cause;
    if (c.cita.porque) out.porque = c.cita.porque;
    delete out.cita;
  }
  const clan = cardClan(c);
  if (clan) out.clan = clan;
  if (c.lugar !== undefined && c.lugar >= 0) {
    const m = sim!.map;
    out.donde = { x: m.xOf(c.lugar), y: m.yOf(c.lugar), z: m.zOf(c.lugar) };
  }
  if (c.pie === "autonomia") out.autonomia = obrasOf(sim!)?.autonomia ?? 1;
  const tv = c.options.length && c.source === "mundo:comerciantes" ? comercioOf(sim!)?.vista(c.id) : null;
  if (tv) out.trato = tv;
  if (c.options.length) {
    // Lo que se elegirá solo y hasta cuándo (Sim.expireCards). Sin tocar la simulación: el director lo calcula con las
    // métricas que ya tiene (autoOption con refresh = false).
    out.porDefecto = c.auto ?? eventsOf(sim!)?.director.autoOption(c.id, false) ?? 0;
    out.vence = c.tick + CARD_TIMEOUT;
  }
  if (c.options.length && esCrisisDeEra(c.source)) {
    const notes = crisisOptionNotes(c.source, c.options.length, erasOf(sim!)?.view().meters);
    if (notes) out.optionNotes = notes;
  }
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

// --- Fase 5: el saber y la era (contrato src/core/saber/api.ts; datos en saber-data.ts) ---

/** El saber y la era viajan en las fotos lentas solo cuando cambian (AUD5-01). */
const saberFeed = new SaberEraFeed();

/** Agrega `saber` y `era` a la foto lenta si cambiaron desde la última enviada. */
function addSaberEra(snap: Snapshot): void {
  const ch = saberFeed.next(sim!);
  if (ch.saber !== undefined) snap.saber = ch.saber;
  if (ch.era !== undefined) snap.era = ch.era;
}

// ---------------------------------------------------------------- "Magia y dioses" (MD1)

/** El panel 🗿 con los dioses (solo si alguno junta días o despertó: si no, el panel es el de siempre). */
function diosesPanel(s: Sim): { dioses?: import("../core/protocol").DiosesPanel } {
  const mod = diosesOf(s);
  if (!mod || (!mod.st.dioses.length && !mod.st.racha.length)) return {};
  const v = mod.vista();
  const r = v.rezaPorTodos;
  return { dioses: { ...v, rezaNombre: r >= 0 ? (s.names[r] ?? "") : "", faltas: mod.faltas() } };
}

// --- 8e, tramo C6: lo que viaja de las criaturas (src/client/criaturas-data.ts) ---
import { CriaturasFeed } from "./criaturas-data";
const criaturasFeed = new CriaturasFeed();

// --- 8e, tramo C2 (vista de la crianza): `?demo=crianza` ---
import { demoCrianza } from "./crianza-demo";

/** "Magia y dioses", MD3: malditos y reliquias en el panel 🗿 (ausente sin nada de eso). */
function maldicionesPanel(s: Sim): { maldiciones?: import("../core/dioses/maldiciones").MaldicionesPanel } {
  const p = maldicionesOf(s)?.panel();
  return p ? { maldiciones: p } : {};
}

// Fase 8e, tramo C5c: las piezas de criatura sobre cada colono en la vista 3D.
import { piezasCriaturaFoto, trofeosFoto } from "../core/criaturas/piezas";
import { caosFoto } from "../core/caos";

// --- Ciudades vecinas, parte 2: entrar a mirar la ciudad de un clan (la escena, src/core/escena) ---
import { GENTE_MAX, visitaDe, anioDe } from "../core/vecinos/visita";
import { recuerdoDe, RecuerdoCiudad } from "../core/vecinos/recuerdo";
import { nuevaMirada, camposEscena, tresEscena, type Mirada } from "./escena-foto";
import { caravanasOf } from "../core/comercio/caravana";
import { eraCiudad } from "../content/vecinos";
import { vecinosOf } from "../core/vecinos";
import type { VisitaView } from "../core/protocol";
import { VISITA } from "../content/visita";
import { demoCiudad } from "./ciudad-demo";
import { campanaOf } from "../core/campana";
import { EscenaAsalto } from "../core/batalla/afuera-escena";
import { demoAsalto } from "./asalto-demo";
import { tomadaVisitable } from "../core/vecinos/tomada";
import { ASALTO_TX } from "../content/asalto";

/** Mirando otra ciudad, estas órdenes señalan casillas de otro mapa: no van a la colonia. */
const SIN_MIRAR = new Set<string>(["designate", "dig", "farm", "view", "order", "move", "construir", "construir_previa", "cava_previa", "zona", "hearth", "fish", "water_path", "canal", "obra", "bancal", "agua", "aire", "plano", "inspect", "brasa"]);

/** Entra a mirar la ciudad del clan `c` (con nuestra caravana allá; `demo`: sin ella). */
function entrarVisita(c: number, demo: boolean, z = 0): void {
  if (!sim) return;
  // La guerra, parte 5: con un asalto en su ciudad se mira la batalla (no la ciudad en paz).
  if (campanaOf(sim)?.asaltoEn(c)) return entrarAsalto(c, demo);
  // La guerra, parte 5: la ciudad tomada (desde el Vapor) se mira sin caravana: es nuestra.
  if (!demo && !caravanasOf(sim)?.enCiudad(c) && !tomadaVisitable(sim, c)) return sim.say(VISITA.noHay);
  const t0 = performance.now();
  const e = visitaDe(sim, c, visitaMax);
  if (!e) return sim.say(VISITA.noHay);
  // La demo por enlace la muestra a media mañana (solo vista: la colonia sigue con su hora).
  if (demo) e.desfase = (((10 * TICKS_PER_DAY) / 24 - (sim.tick % TICKS_PER_DAY)) % TICKS_PER_DAY + TICKS_PER_DAY) % TICKS_PER_DAY;
  e.paso(sim.tick);
  mirada = nuevaMirada(e, c, demo, z);
  diag.anotar("info", "vista", `Mirando la ciudad de los ${e.nombre}: armada en ${Math.round(performance.now() - t0)} ms, ${e.gente.n} personas a la vista`);
  snapshotSoon();
}

/**
 * El recuerdo (cabo de la parte 3, desde la ficha del clan): la ciudad del clan `c` como la vimos el día que llegó la
 * caravana, quieta (la escena no sigue el reloj). Solo lee la partida: la colonia sigue igual.
 */
function entrarRecuerdo(c: number): void {
  if (!sim) return;
  const t0 = performance.now();
  const e = recuerdoDe(sim, c, visitaMax);
  if (!e) return sim.say(VISITA.sinRecuerdo);
  mirada = nuevaMirada(e, c, false, 0, true);
  diag.anotar("info", "vista", `Recuerdo de la ciudad de los ${e.nombre}: armado en ${Math.round(performance.now() - t0)} ms`);
  snapshotSoon();
}

/** La guerra, parte 5: mira la batalla en la ciudad del clan `c` (la colonia sigue igual; un solo «Volver»). */
function entrarAsalto(c: number, demo = false): void {
  if (!sim || !campanaOf(sim)?.asaltoEn(c)) return;
  const e = new EscenaAsalto(sim, c);
  mirada = nuevaMirada(e, c, demo, 0);
  diag.anotar("info", "vista", `Mirando la batalla en la ciudad de los ${e.nombre}`);
  snapshotSoon();
}

/** ¿Se mira una batalla en su tierra? */
const mirandoAsalto = (): boolean => !!mirada && mirada.escena.id.startsWith("asalto:");

/** Vuelve a la colonia: la pantalla recibe otra vez todo su mapa (bloques 3D y capas) como al abrir. */
function salirVisita(): void {
  if (!mirada) return;
  mirada = null;
  farmWaterKey = waterStateKey = aguaObjKey = pulidasKey = sociedadKey = planoKey = plotsKey = zonasKey = zonasJs = "";
  lastMatsKey = "";
  lastMats = null;
  if (tres) tres.mapa = null;
  snapshotSoon();
}

/** El texto del último toque en la ciudad mirada: va en la próxima foto (`VisitaView.toque`), que sale ya. */
let visitaToque: string | null = null;
function tocarVisita(x: number, y: number, z?: number): void {
  visitaToque = mirada?.escena.tocar(Math.floor(x), Math.floor(y), Number.isInteger(z) ? z : mirada.z) ?? null;
  dirty = true;
}

/** La línea de la visita: la ciudad mirada o la caravana que llegó y se puede entrar. */
function visitaView(s: Sim, toque?: string | null): VisitaView | undefined {
  const car = caravanasOf(s);
  const w = worldOf(s);
  if (!w) return undefined;
  const ver = (c: number, mirando: boolean): VisitaView => {
    const v = car?.enCiudad(c);
    const e = vecinosOf(s)?.ficha(c)?.e ?? 0;
    return { clan: c, nombre: w.world.clans[c]?.name ?? "", era: eraCiudad(e), mirando, quedan: v ? car!.diasAlla(v) : 0, puedeQuedar: !!v && car!.puedeQuedar(v) };
  };
  // La guerra, parte 5: el asalto que corre (el cartel «Ver la batalla» y, mirándolo, su barra).
  const ca = campanaOf(s);
  const asalto = (c: number, mirando: boolean): VisitaView => {
    const v = ver(c, mirando);
    const r = ca?.asaltoEn(c);
    const n = r ? r.a.b.lado.reduce((k, l, u) => (r.a.b.st[u] === 1 || r.a.b.st[u] === 2 ? (k[l]++, k) : k), [0, 0]) : [0, 0];
    v.quedan = 0;
    v.puedeQuedar = false;
    v.guerra = { titulo: ASALTO_TX.llegaronTitulo(v.nombre), barra: ASALTO_TX.barra(v.nombre, v.era, n[0], n[1]), si: ASALTO_TX.opciones[0], no: ASALTO_TX.opciones[1] };
    return v;
  };
  if (mirada?.recuerdo && mirada.escena instanceof RecuerdoCiudad) {
    // El recuerdo: la era y la fecha de ese día (no las de hoy), sin días que quedan ni quedarse.
    const r = mirada.escena;
    const nombre = w.world.clans[mirada.clan]?.name ?? "";
    const era = eraCiudad(r.visita.entrada.era);
    const v: VisitaView = { clan: mirada.clan, nombre, era, mirando: true, quedan: 0, puedeQuedar: false, recuerdo: VISITA.recuerdo(nombre, era, anioDe(r.visto)) };
    if (toque) (v.toque = toque), (visitaToque = null);
    return v;
  }
  if (mirada) {
    const v = mirandoAsalto() ? asalto(mirada.clan, true) : ver(mirada.clan, true);
    if (toque) (v.toque = toque), (visitaToque = null);
    return v;
  }
  const act = ca?.asaltoActivo();
  if (act) return asalto(act.m.c, false);
  if (!car) return undefined;
  for (const v of car.viajes) if (car.enCiudad(v.d) === v) return ver(v.d, false);
  return undefined;
}

/** La foto mientras se mira otra ciudad: el mapa es de la escena; el reloj, el almacén y las cartas, de la colonia. */
function snapshotEscena(): void {
  const s = sim!;
  const mi = mirada!;
  // La caravana se fue (o la ciudad cayó): se vuelve a casa con su causa en la barra. La batalla: al terminar.
  if (mirandoAsalto() ? !campanaOf(s)?.asaltoEn(mi.clan) : !mi.demo && !mi.recuerdo && !caravanasOf(s)?.enCiudad(mi.clan) && !tomadaVisitable(s, mi.clan)) {
    salirVisita();
    return;
  }
  const now = performance.now();
  const withSummary = now - lastSummary >= SUMMARY_MS;
  if (withSummary) lastSummary = now;
  const f = camposEscena(mi.escena, mi.z);
  const vacio16 = new Int16Array(0);
  const snap: Snapshot = {
    type: "snapshot",
    mapa: mi.escena.id,
    visita: visitaView(s, visitaToque),
    tick: s.tick,
    ...f,
    alive: s.agents.alive,
    stock: { ...s.stock },
    log: s.log.slice(),
    simMs,
    paused,
    ticksPerSecond: tps,
    colonists: withSummary ? colonists() : undefined,
    cards: withSummary ? s.cards.map(uiCard) : undefined,
    events: drainEvents(),
    seed: s.seed,
    world: withSummary ? worldPick() : undefined,
    hungry: countHungry(),
    autoPause,
    fastForward: ff !== null,
    slow: withSummary ? slowInfo() : undefined,
    goalsDone: goalsDone(),
    // La guerra, parte 5: las escuadras del asalto (estandartes y órdenes, en el mapa de su ciudad).
    ...(mirandoAsalto() ? { batalla: campanaOf(s)?.vistaAsalto(mi.clan) ?? undefined } : {}),
    // Las capas de la colonia que la pantalla guarda hasta la próxima: vacías mientras se mira.
    farmWater: new Uint8Array(0),
    waterState: new Uint8Array(0),
    aguaObj: vacio16,
    pulidas: vacio16,
    sociedad: vacio16,
    plano: vacio16,
    plots: new Int32Array(0),
    semillero: new Int32Array(0),
  };
  if (withSummary) {
    addSaberEra(snap);
    diagCambios();
  }
  autoPause = undefined;
  if (tres) snap.tres = tresEscena(mi, tres, f.agents.slice(), AGENT_STRIDE, f.hearths);
  post(snap, [
    ...(snap.tres ? [snap.tres.bloques.buffer, snap.tres.tiles.buffer, snap.tres.mats.buffer, snap.tres.marks.buffer, snap.tres.agentZ.buffer, snap.tres.agents.buffer] : []),
    snap.tiles.buffer, snap.marks.buffer, snap.above.buffer, snap.below.buffer, snap.agents.buffer, snap.mats!.buffer,
  ]);
  dirty = false;
  lastSnap = performance.now();
}

// --- Fase 10, tramo 10a: `?demo=metal` ---
import { demoMetal } from "./metal-demo";

// --- Fase 10, tramo 10b: la foto de los carros y caminos para la vista (Snapshot.edades) y `?demo=carros` ---
import { demoCarros } from "./carros-demo";

// --- Fase 10, tramo 10i: la foto y la tarjeta de las eras (src/client/edades-vista.ts) y `?demo=edades` ---
import { edadesFoto, edadesTarjeta, edadesOlvidar } from "./edades-vista";
import { demoEdades } from "./edades-demo";

// --- Fase 11, tramo 11j: la foto y la tarjeta de las eras 7 a 9 (src/client/industria-vista.ts) y `?demo=industria` ---
import { industriaFoto, industriaTarjeta, industriaOlvidar } from "./industria-vista";
import { demoIndustria } from "./industria-demo";
import { sequiaOf } from "../core/sequia";
import { demoSequia, demoSequiaCaso } from "./sequia-demo";
import { demoBatalla } from "./batalla-demo";
