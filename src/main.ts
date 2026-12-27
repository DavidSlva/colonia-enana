/**
 * Hilo principal: dibuja las fotos que manda la simulación (Web Worker) y le envía las órdenes.
 * Nada de la simulación corre aquí.
 */
import type { PuebloView } from "./core/ciudades";
import { Mark, Tile } from "./core/map";
import {
  BASE_TPS, AGENT_STRIDE, A_X, A_Y, A_ID, A_GEAR,
  type FromSim, type Snapshot, type ToSim, type ColonistSummary, type PersonMsg, type PendingItem, type SlowInfo, type UICard,
} from "./core/protocol";
import type { GoalView } from "./core/events/goals";
import type { Ancla, Momento, Pista } from "./content/types";
import { PISTAS, GUIA_FIJA } from "./content/hints";
import { buildPending, foodWarning, cardRead, orderCards, unreadCardCount, type FoodStage } from "./client/pending";
import { HintEngine } from "./client/hints";
import {
  esc, shortDate, renderGoals, renderGoalDetail, renderPendingButton, renderPendingList, renderHitos, renderGuide,
} from "./client/colony-ui";
import type { FiltroRegistro, Marcador } from "./client/cronica-ui";
import type { CronicaMsg, CronicaReq } from "./core/protocol";
import type { CapituloView, ConsultaHechos, HechoView, MitoView, RelatoView } from "./core/cronica/api";
import type { EventCard } from "./core/people/api";
import { formatDate, dateOf, SEASONS, TICKS_PER_DAY, DAYS_PER_SEASON } from "./core/calendar";
import { DEFAULT_AUTOPAUSE, foodPauses, modeOf, type AutoPauseSettings } from "./core/autopause";
import { FARM_COST, MURO_COST, SUELO_COST } from "./core/systems/tuning";
import type { ActConstruir } from "./core/systems/construir";
import type { ConstruirPreviaMsg } from "./core/protocol";
import { Renderer, type Selection, FAR_TILE } from "./client/render";
import { attachInput, type Tool, type Rect } from "./client/input";
import { type Camera, clampRect, screenToTile, snapTile, snapZoom } from "./client/camera";
import type { PrioOrden, Sheet, SheetCallbacks, Tab } from "./client/people-ui";
import {
  readSave, writeSave, clearSave, persistStorage, downloadFile, downloadText, pickFile, backupSave, readBackup, lastSavedAt, type Backup,
} from "./client/storage";
import { caidasDe, guardarCaida } from "./client/storage";
import type { Caida } from "./core/historia/caida";
import { feedback, SnapshotWatcher, settings, type FeedbackType } from "./feel";
// Las tarjetas de animal, hoguera y almacén (stone-ui.ts, con la tabla de especies) van con los paneles.
import { StoneWatcher, animalNear, animalsOf, hearthAt, hearthRisk, HEARTH_STONE, farmCostLabel, type AnimalAt } from "./client/stone-hud";
import { FA_DANGEROUS } from "./core/protocol";
import { winterChip } from "./client/lore-hud";
import type { GraveSummary, VisitorCamp, TierraVista } from "./core/protocol";
import { Kind, terrainPalette, flatColor, toHex } from "./art";
import type { WorldMap } from "./client/world-ui";
import type { DificultadId } from "./content/dificultad";
import { perezoso, conModulo, precargarEnReposo } from "./client/perezoso";
// Vista 3D (2026-12-23): el motor y three se cargan con import() desde vista3d.ts.
import { Vista3DJuego } from "./client/vista3d";
// Celular (2026-12-24): menos botones encima del mapa (columna plegada, niveles que se deslizan, tira de los gestos).
import { esMovil, instalarMovil, tiraGestos } from "./client/movil";
import { CavaMover } from "./client/cava-ui";
import type { Toque } from "./tres/motor";
// Lo que no se ve al arrancar se carga con import() (tope del bundle: scripts/revisar-bundle.mjs).
const worldUi = perezoso(() => import("./client/world-ui"));
const paneles = perezoso(() => import("./client/paneles"));
/** Los paneles ya cargados: solo dentro de un panel abierto (se abre con `conModulo(paneles, …)`). */
const P = () => paneles.m!;
import { aireHint } from "./client/agua-ui";
import type { SiteEval, SiteSuggestion } from "./core/world";
import type { WorldMsg, WorldPick, ClanMembers, TileMsg } from "./core/protocol";
import { cargarElabUi } from "./client/elab-lazy"; // fase 6g, tramo 2 (pantalla cargada aparte)
void cargarElabUi(); // se pide al arrancar para que la repisa y las piezas estén al abrir la primera tarjeta
import { NUNCA, PIEDRA } from "./content/comercio-hud"; // comercio.ts trae formas.ts: va con los paneles
import type { SaberData, Candidate, MomentoMsg } from "./core/protocol";
import { autonomiaIcon } from "./client/obras-hud";
import { pausaHtml } from "./client/pausa-ui";
import { dondePelea } from "./client/seguir-pelea";
import { PAUSA_MODOS } from "./content/pausa";
import { AUTONOMIA, AUTONOMIA_TITULO, PROPUESTA_TALLADO, PROPUESTA_HOGUERA } from "./content/obras";
import { libroHtml, tiraHtml, TIRA_MS } from "./client/vista-ui";
import { heladaEnDias } from "./content/vista";
import type { EraView } from "./core/saber/api";
import { novedadesSinVer, novedadMasNueva, unseenLines, saberBadge, saberChanges } from "./client/saber-hud";
import { SaberEraLoadGate, type SaberEraParts } from "./client/load-gate";
import { Registro } from "./client/registro";
import { eraChip, eraNotices } from "./client/eras-hud";
// Los datos de ejemplo (`?demo=saber`) se cargan aparte, solo si se piden (AUD5-10): no van en el bundle principal.
type Fixtures = typeof import("./client/saber-fixtures");
let fixtures: Fixtures | null = null;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("game");
const renderer = new Renderer(canvas);
/** Lo que llega del saber y la era mientras se carga una partida (REV5-01). */
const loadGate = new SaberEraLoadGate();
/** Desde qué tick la transición flaquea (algún medidor bajo el umbral), contado por la pantalla (REV5-07). */
let weakSince: number | null = null;
const cam: Camera = { cx: 64, cy: 64, tile: 24, vw: 1, vh: 1 };

// --- Registro de diagnóstico (Menú → 🧾 Registro; src/client/registro.ts) ---
const registro = new Registro();
const APP_VERSION = `0.1.0 · ${typeof __APP_COMMIT__ === "string" ? __APP_COMMIT__ : "dev"} · ${typeof __APP_BUILD__ === "string" ? __APP_BUILD__ : "sin compilar"}`;
registro.info("app", `Inicio: versión ${APP_VERSION}; ${navigator.userAgent}; pantalla ${innerWidth}×${innerHeight} a ${devicePixelRatio}x; ${navigator.hardwareConcurrency ?? "?"} núcleos`);
window.addEventListener("error", (e) => registro.error("error", `${e.message}${e.filename ? ` (${e.filename.replace(/^.*\//, "")}:${e.lineno}:${e.colno})` : ""}${e.error?.stack ? ` ⏎ ${String(e.error.stack).split("\n").slice(1, 4).map((l: string) => l.trim()).join(" ⏎ ")}` : ""}`));
window.addEventListener("unhandledrejection", (e) => registro.error("error", `Promesa rechazada: ${e.reason instanceof Error ? `${e.reason.message} ⏎ ${String(e.reason.stack ?? "").split("\n").slice(1, 3).join(" ⏎ ")}` : String(e.reason)}`));

const worker = new Worker(new URL("./client/worker.ts", import.meta.url), { type: "module" });
worker.addEventListener("error", (e) => registro.error("worker", `${e.message || "error en el worker"}${e.filename ? ` (${e.filename.replace(/^.*\//, "")}:${e.lineno})` : ""}`));
worker.addEventListener("messageerror", () => registro.error("worker", "Un mensaje del worker no se pudo leer"));
const send = (m: ToSim, transfer: Transferable[] = []) => worker.postMessage(m, transfer);

let snap: Snapshot | null = null;
/** 10i: la última `Snapshot.edades` (la foto la trae solo cuando cambia; `{}` la borra). */
let edadesUltima: Snapshot["edades"];
/** 11j: la última `Snapshot.industria` (llega solo cuando cambia) y si la lente de la ciudad está abierta (tiñe en 3D). */
let industriaUltima: Snapshot["industria"];
let lenteOn = 0;
let viewZ = 0;
let tool: Tool = "select";
/** La partida siempre abre en pausa (EXP-01): se sigue desde el resumen o la carta de llegada. */
let userPaused = true;
/** Velocidades del botón; la última es ⏩ "Hasta que pase algo" (EXP-05). */
const SPEEDS = [1, 2, 4, 0];
const FF = SPEEDS.length - 1;
const speedLabel = (i: number) => (i === FF ? "⏩" : `${SPEEDS[i]}x`);
let speedIdx = 0;
let selection: Selection | null = null;
let needsDraw = true;
let centered = false;
let booting = true;

/** Tiempo real fuera de la app desde el que se muestra el resumen al volver (EXP-01). */
const AWAY_MS = 2 * 60_000;
/** Carta que se muestra con la próxima foto: llegada (partida nueva) o resumen al volver. */
let pendingIntro: "new" | "resume" | null = null;
/** Copia de la partida guardada mientras se intenta cargar al arrancar (para respaldarla si falla). */
let bootData: ArrayBuffer | null = null;

// --- Sonido, vibración y efectos (src/feel) ---
feedback.start();
/** Mientras medirDibujo() dibuja enanos falsos, las fotos del worker no reemplazan a la de prueba. */
let measuring = false;
/** Últimos eventos de sensación (para depurar con juego()). */
const recentFeel: { t: string; p: unknown; tick: number }[] = [];
const feel = <K extends FeedbackType>(t: K, p: Parameters<typeof feedback.emit<K>>[1]) => {
  recentFeel.push({ t, p, tick: snap?.tick ?? -1 });
  if (recentFeel.length > 30) recentFeel.shift();
  feedback.emit(t, p);
};
let watch = new SnapshotWatcher(feel);

/** Piedra por casilla de huerto (FARM_COST de systems/tuning.ts; REV6C-02: también el texto del menú). */
const FARM_STONE = FARM_COST;
$("farm-cost").textContent = farmCostLabel();
const TOOL_COLOR: Record<Tool, string> = { select: "#f2e3c6", dig: "#ffd36b", stair: "#6bd3ff", farm: "#8fd16b", hearth: "#ffb347", cancel: "#ff7a66", canal: "#5fb4f0", wall: "#c9b49a", polish: "#e8f4ff", demolish: "#ff6f4f", floor: "#d8c9a8", column: "#d9cbb0", chimney: "#b9b4ac", cistern: "#c98a5a", zona: "#d09a3a", barrio: "#8aa070" };

// --- Mensajes de la simulación ---
worker.onmessage = (e: MessageEvent<FromSim>) => {
  const m = e.data;
  if (m.type === "diag") {
    for (const l of m.lines) registro.anotar(l.n, l.tema, l.texto, l.cuando);
    return;
  }
  if (m.type === "snapshot") {
    watch.update(m); // sonido, vibración y efectos (hechos explícitos del worker + deducciones de respaldo)
    stoneWatch.update(m, colonistPosByName);
    snap = m;
    booting = false;
    if (m.world !== undefined) lastWorld = m.world;
    if (m.waterState) {
      waterState = m.waterState.length ? m.waterState : null;
      waterStateZ = m.z;
    }
    if (m.aguaObj) {
      aguaObj = m.aguaObj.length ? m.aguaObj : null;
      aguaObjZ = m.z;
    }
    if (m.sociedad) {
      sociedadMk = m.sociedad.length ? m.sociedad : null;
      sociedadZ = m.z;
    }
    if (m.plano) {
      planoMk = m.plano.length ? m.plano : null;
      planoZ = m.z;
      if (planoVisible) needsDraw = true;
    }
    if (m.pulidas) {
      pulidas = m.pulidas.length ? m.pulidas : null;
      pulidasZ = m.z;
    }
    if (m.plots) {
      plots = m.plots.length ? m.plots : null;
      semillero = m.semillero && m.semillero.length ? m.semillero : null;
      plotsZ = m.z;
    }
    if (m.farmWater) {
      farmWater = m.farmWater.length ? m.farmWater : null;
      farmWaterZ = m.z;
      updateHint();
    }
    cavaMover.inyectar(m); // CAVA-02: el fantasma de la sala que se está moviendo
    if (!measuring) renderer.setSnapshot(m);
    if (!centered) centerOnColony(m);
    criaturasFoto(m); // 8e (C6): la última vista de criaturas (llega solo cuando cambia), para el 3D y el Bestiario
    if (m.edades) edadesUltima = m.edades; // 10i: lo de las eras llega solo cuando cambia: cada foto lleva la última
    else if (edadesUltima) m.edades = edadesUltima;
    if (m.industria) {
      industriaUltima = m.industria; // 11j: lo mismo para las eras 7 a 9; la lente la marca la pantalla
      m.industria.lente = lenteOn;
      if (paneles.m) P().refrescarLente(m.industria, send, ponerLente, trazarBarrio);
    } else if (industriaUltima) m.industria = industriaUltima;
    pcUi.m?.foto(m); // Vista 3D, tramo 3: lo de PC (la línea del ratón lee la foto)
    lluviaFoto(m); // sequías, parte 1: la lluvia que termina una sequía
    visitaFoto(m); // ciudades vecinas, parte 2: el cartel de la llegada y la barra de la ciudad mirada
    zonasFoto(m); // Z2: las zonas del jugador (antes del 3D: con ?demo=zonas les pone las de ejemplo)
    vista3d.foto(m); // vista 3D (src/client/vista3d.ts): elige la calidad con la primera foto
    onGuerraFoto(m); // fase 9, tramo 9f: el aviso del choque y el panel ⚔
    batallaFoto(m); // la guerra, parte 2: estandartes y cartas de las escuadras (batalla-ui.ts, con import())
    seguirBtn.hidden = !dondePelea(m); // peleas, parte 6: «Seguir la pelea» (solo si la hay)
    onEnfermeriaFoto(m); // enfermería E5: el botón 🩹 y la lista de heridos
    updateHud(m);
    if (m.colonists) setColonists(m.colonists);
    if (m.cards) setCards(m.cards);
    const speedBefore = speedIdx;
    syncSimState(m);
    if (m.slow) {
      slow = m.slow;
      updateWallMat();
    }
    if (m.goalsDone) onGoalsDone(m.goalsDone);
    if (m.slow) updateGoals(m.slow);
    onSaberEra(m);
    onPueblo(m);
    if (m.momento) onMomento(m.momento);
    updatePending();
    onSnapshotHints(m);
    onStoneSnapshot(m);
    onLifeSnapshot(m);
    onDeepSnapshot(m);
    if (m.alive === 0 && m.colonists && !chapterShown) showChapterEnd(m);
    if (m.autoPause) onAutoPause(m.autoPause, speedBefore);
    if (pendingIntro && m.colonists) showIntro(pendingIntro, m);
    needsDraw = true;
  } else if (m.type === "pueblo") {
    puebloView = m.view;
    tierraView = m.tierra;
    if (dlgPueblo.open && paneles.m) drawPueblo();
  } else if (m.type === "demo_nueva") {
    // La demo armó su partida (con la era que fija): se empieza a mirar el saber y la era de cero, sin carteles.
    resetSaberEra();
  } else if (m.type === "loaded" && m.tag === "ciudad") {
    // Fase 7b: otra ciudad (otro mapa y otra gente). Como al importar, pero sin "Mientras no estabas": la carta del
    // despertar ya cuenta lo que hizo dormida.
    applySaberEra(loadGate.end());
    resetPeopleUi();
    centered = false;
    autosave();
    dlgPueblo.close();
  } else if (m.type === "loaded") {
    // REV5-01: la foto de la partida cargada llegó antes que "loaded"; se reinicia y se vuelve a aplicar.
    const parts = loadGate.end();
    resetSaberEra();
    applySaberEra(parts);
    if (m.tag === "import") {
      resetPeopleUi();
      centered = false;
      autosave(); // la importada pasa a ser la partida actual
      toast("Partida importada.");
    }
    pendingIntro = "resume";
    send({ type: "caida_pedir" }); // la colonia que cae: una partida que dejaron abre en su caída
  } else if (m.type === "world") {
    onWorld(m);
  } else if (m.type === "site") {
    onSiteEval(m.eval);
  } else if (m.type === "antes") {
    onAntes(m);
  } else if (m.type === "tile") {
    if (!zonasUi.m?.alTile(m)) onTileInfo(m); // Z2: la hoja del cuarto pide lo deducido de la casilla tocada
  } else if (m.type === "construir_previa") {
    onPrevia(m);
  } else if (m.type === "cava_previa") {
    cavaMover.alPrevia(m); // CAVA-02: la prueba de Mover una sala
  } else if (m.type === "demo_agua") {
    // `?demo=agua`: la cámara va a lo armado, de cerca.
    if (m.look) {
      cam.cx = m.look[0] + 0.5;
      cam.cy = m.look[1] + 0.5;
      cam.tile = 40;
      if (m.look[2] !== viewZ) setZ(m.look[2]);
    }
  } else if (m.type === "cronica" || m.type === "relato" || m.type === "biografia" || m.type === "mitos") {
    onCronica(m);
  } else if (m.type === "graves") {
    graves = m.list;
    if (chapterDlg.open) renderChapterEnd(m.list);
    if (dlgColonists.open && paneles.m) drawColonistList();
  } else if (m.type === "grave") {
    if (infoKind === "grave" && gravePerson === m.person) {
      $("info-title").textContent = `Lápida de ${m.name.split(" ")[0]}`;
      const main = $("grave-main");
      if (main) P().renderGrave(main, m);
    }
  } else if (m.type === "hitos") {
    if (infoKind === "hitos") renderHitos(infoBody, m.list);
  } else if (m.type === "tradition") {
    if (infoKind === "tradition") keepScroll(() => P().renderTradition(infoBody, m));
  } else if (m.type === "falta") {
    faltaUltima = m.vista;
    if (dlgAutonomia.open && paneles.m) {
      const b = $("autonomia-body"), top = b.scrollTop;
      b.innerHTML = autonomiaBody(obrasNivel < 0 ? 1 : obrasNivel);
      b.scrollTop = top;
    }
  } else if (m.type === "sociedad") {
    if (infoKind === "sociedad") keepScroll(() => P().renderSociedad(infoBody, m.view));
  } else if (m.type === "pantheon") {
    if (infoKind === "pantheon") {
      keepScroll(() => P().renderDioses(infoBody, m)); // MD1: con un dios despierto, "Dioses y espíritus"
      $("info-title").textContent = P().tituloDioses(m) ?? INFO_TITLE.pantheon;
    }
  } else if (m.type === "person") {
    onPerson(m);
  } else if (m.type === "candidates") {
    onCandidates(m.line, m.list);
  } else if (m.type === "saved") {
    if (m.tag === "export") {
      const d = new Date();
      const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      downloadFile(m.data, `colonia-enana-${stamp}.colonia`);
      toast("Partida exportada.");
    } else {
      const bytes = m.data.byteLength;
      const t0 = performance.now();
      writeSave(m.data)
        .then((escritos) => {
          const ms = performance.now() - t0;
          // Guardar en el teléfono: se anota si tardó, y si no, como mucho una vez cada 10 minutos.
          if (ms > 500 || Date.now() - savedLogAt > 600_000) {
            savedLogAt = Date.now();
            // Fase 6c-3: con el guardado por partes solo se escriben las que cambiaron.
            registro.anotar(ms > 500 ? "aviso" : "info", "guardado", `Guardada en el teléfono (${m.tag ?? "auto"}): ${Math.round(bytes / 1024)} KB (${Math.round(escritos / 1024)} KB escritos) en ${Math.round(ms)} ms`);
          }
        })
        .catch((err) => {
          console.warn("No se pudo guardar", err);
          registro.error("guardado", `No se pudo guardar en el teléfono: ${err instanceof Error ? err.message : String(err)}`);
        });
    }
  } else if (m.type === "caida") {
    onCaida(m);
  } else if (m.type === "error") {
    registro.error("worker", `${m.tag ? `(${m.tag}) ` : ""}${m.message}`);
    if (m.tag === "boot" || m.tag === "import" || m.tag === "ciudad") applySaberEra(loadGate.end()); // sigue la partida de antes
    if (m.tag === "boot") void bootFailed(m.message);
    else if (m.tag === "import") toast(`No se pudo importar: ${m.message} Sigues con tu partida.`);
    else toast(m.message);
  }
};

/**
 * La partida guardada no se pudo cargar (p. ej. cambió SAVE_VERSION): se copia a la ranura de respaldo
 * antes de empezar otra, para que el autoguardado no la pise, y se ofrece exportarla.
 */
async function bootFailed(message: string): Promise<void> {
  registro.error("guardado", `La partida guardada no abrió: ${message}. Se respalda y se elige lugar nuevo.`);
  let b: Backup | undefined;
  if (bootData) b = await backupSave(bootData, message).catch(() => undefined);
  bootData = null;
  openWorldChoice();
  refreshBackupButton();
  if (b) showBackupNotice(b);
  else toast(message);
}

/** Pausa y velocidad tal como las tiene el worker (la pausa automática puede cambiarlas). */
function syncSimState(m: Snapshot): void {
  if (document.hidden) return; // en segundo plano el worker está en pausa a propósito
  const idx = m.fastForward ? FF : SPEEDS.indexOf(Math.round(m.ticksPerSecond / BASE_TPS));
  if (idx >= 0 && idx !== speedIdx) {
    speedIdx = idx;
    hud.speed.textContent = speedLabel(speedIdx);
    hud.speed.classList.toggle("active", speedIdx === FF);
  }
}

/**
 * Velocidad a la que volver cuando se cierra la carta que hizo frenar a 1× (REV3-12); null = nada que restaurar.
 * Se olvida si el jugador cambia la velocidad o pausa mientras tanto.
 */
let speedToRestore: number | null = null;
/** Sin carta que abrir, la velocidad vuelve sola tras SLOWDOWN_MS (lo justo para leer el aviso). */
let restoreTimer = 0;
const SLOWDOWN_MS = 8000;
function restoreSpeedAfterCard(): void {
  if (speedToRestore === null || dlgCard.open) return; // con la carta abierta, espera a que se cierre
  clearTimeout(restoreTimer);
  const idx = speedToRestore;
  speedToRestore = null;
  if (userPaused || speedIdx !== 0 || idx === FF || idx <= 0) return;
  speedIdx = idx;
  hud.speed.textContent = speedLabel(speedIdx);
  hud.speed.classList.toggle("active", false);
  send({ type: "speed", ticksPerSecond: BASE_TPS * SPEEDS[speedIdx] });
  toast(`Sigue a ${speedLabel(speedIdx)}.`);
}

function onAutoPause(a: NonNullable<Snapshot["autoPause"]>, speedBefore: number): void {
  if (a.pause) {
    userPaused = true;
    updatePauseUi();
    feedback.emit("ui.pause", { paused: true }, { fromGesture: false });
    showPauseReason(a.reason);
  } else if (a.slowDown) {
    // "Solo lo importante" (autopause.ts): una muerte no pausa; se dice y, a 4×, frena a 1×.
    const fast = speedBefore !== FF && SPEEDS[speedBefore] >= 4;
    toast(a.reason ? `${a.reason}.${fast ? " Velocidad a 1×." : ""}` : "Velocidad a 1× por una carta importante: al cerrarla, vuelve a la de antes.");
    if (speedBefore > 0 && speedBefore !== FF) {
      speedToRestore = speedBefore;
      clearTimeout(restoreTimer);
      if (!a.card) restoreTimer = window.setTimeout(restoreSpeedAfterCard, SLOWDOWN_MS);
    }
  }
  if (a.pause) speedToRestore = null;
  // El cambio de era (o la caída) tiene su carta especial: la del núcleo no se abre encima (absorbEraCards).
  if (a.card && ERA_MOMENT_SOURCES.has(a.card.source ?? "")) {
    setCards([a.card, ...cards.filter((c) => c.id !== a.card!.id)]);
    if (dlgMoment.open) absorbEraCards();
    return;
  }
  if (a.card) {
    setCards([a.card, ...cards.filter((c) => c.id !== a.card!.id)]);
    openCardById(a.card.id);
  }
}

function centerOnColony(s: Snapshot): void {
  let sx = 0, sy = 0, n = 0;
  for (let k = 0; k < s.agents.length; k += AGENT_STRIDE) {
    sx += s.agents[k + A_X];
    sy += s.agents[k + A_Y];
    n++;
  }
  cam.cx = n ? sx / n + 0.5 : s.w / 2;
  cam.cy = n ? sy / n + 0.5 : s.h / 2;
  centered = true;
}

// --- HUD ---
const hud = {
  alive: $("s-alive"), food: $("s-food"), stone: $("s-stone"), ore: $("s-ore"), perf: $("s-perf"),
  log: $("log"), zLabel: $("z-label"), zUp: $<HTMLButtonElement>("z-up"), zDown: $<HTMLButtonElement>("z-down"),
  pause: $("pause"), speed: $("speed"), pausedTag: $("paused-tag"), date: $("s-date"),
};
const ciudadChip = $<HTMLButtonElement>("s-ciudad");
const obrasHud = { w: $<HTMLButtonElement>("s-obras-w"), n: $("s-obras"), ico: $("s-obras-ico") };
let obrasNivel = -1;
let obrasAsiNo = "";
let lastLog = "";
function updateHud(s: Snapshot): void {
  hud.alive.textContent = String(s.alive);
  hud.food.textContent = String(Math.floor(s.stock.food));
  hud.stone.textContent = String(Math.floor(s.stock.stone));
  hud.ore.textContent = String(Math.floor(s.stock.ore));
  hud.perf.textContent = `${s.simMs.toFixed(2)} ms`;
  // Fase 6a: el ícono "obra sola" dice cuánto hacen solos (vacío, medio, lleno) y cuenta las obras en marcha (oculta
  // en cero); tocarlo abre el ajuste "¿Cuánto hacen solos?".
  const ob6 = s.slow?.obras ?? slow?.obras;
  const om = ob6?.enMarcha ?? 0;
  const txt = om > 0 ? String(om) : "";
  if (obrasHud.n.textContent !== txt) obrasHud.n.textContent = txt;
  const nv = ob6?.nivel ?? 1;
  if (nv !== obrasNivel) {
    obrasNivel = nv;
    obrasHud.ico.innerHTML = autonomiaIcon(nv);
    obrasHud.w.setAttribute("aria-label", `${AUTONOMIA_TITULO} ${AUTONOMIA[nv]?.nombre ?? ""}`);
    if (dlgAutonomia.open) $("autonomia-body").innerHTML = autonomiaBody(nv, ob6?.asiNo);
  }
  const asiKey = (ob6?.asiNo ?? []).join(",");
  if (asiKey !== obrasAsiNo) {
    obrasAsiNo = asiKey;
    if (dlgAutonomia.open) $("autonomia-body").innerHTML = autonomiaBody(nv, ob6?.asiNo);
  }
  obrasHud.w.hidden = !ob6;
  // 11j: el chip de la ciudad (la barra del rayo si hay red, o 🏙 con barrios); tocarlo abre la lente.
  const ri = s.industria?.redRayo, ct = ri && ri.pide > 0 ? `⚡<b>${Math.min(100, Math.floor((ri.da * 100) / ri.pide))}%</b>` : s.industria?.rects?.length ? "🏙" : "";
  if (ciudadChip.innerHTML !== ct) {
    ciudadChip.innerHTML = ct;
    ciudadChip.title = ri && ri.pide > 0 ? `Rayo ${ri.da}/${ri.pide}: la ciudad` : "La ciudad";
    ciudadChip.hidden = !ct;
    ciudadChip.style.color = ri && ri.da < ri.pide ? "#e0a04a" : "";
  }
  // Fecha corta (EXP: 384 px): "D4 · Prim. · A1"; la larga queda en el title y en el lector de pantalla.
  const dk = shortDate(s.tick);
  if (hud.date.textContent !== dk) {
    hud.date.textContent = dk;
    hud.date.title = formatDate(s.tick);
    hud.date.setAttribute("aria-label", formatDate(s.tick));
  }
  // REV6A-10: la línea de las obras solas ("Mañana hacen…") lleva con un toque a lo que anuncia.
  const an = slow?.obras?.anuncio;
  const logKey = s.log.join("\n") + (an ? `\n${an.texto}@${an.x},${an.y},${an.z}` : "");
  if (logKey !== lastLog) {
    lastLog = logKey;
    hud.log.replaceChildren(
      ...s.log.slice(0, 3).map((l) => {
        const el = Object.assign(document.createElement("div"), { textContent: l });
        if (an && l === an.texto) {
          el.className = "log-go";
          el.setAttribute("role", "button");
          el.setAttribute("aria-label", `${l} Ver dónde.`);
          el.addEventListener("click", () => {
            feedback.emit("ui.tap", {});
            goTile(an.x, an.y, an.z);
          });
        }
        return el;
      }),
    );
  }
  viewZ = s.z;
  updateZ(s.d);
}
if (new URLSearchParams(location.search).has("debug")) hud.perf.style.display = "inline";
const levelEl = $("s-level");
function updateZ(d: number): void {
  levelEl.textContent = viewZ === 0 ? "Superficie" : `Nivel −${viewZ}`;
  hud.zLabel.innerHTML = viewZ === 0 ? "<b>Nivel 0</b><small>superficie</small>" : `<b>Nivel −${viewZ}</b><small>bajo tierra</small>`;
  hud.zUp.disabled = viewZ <= 0;
  hud.zDown.disabled = viewZ >= d - 1;
  updateGauge(d);
}

/** Indicador de profundidad: un segmento por nivel con el color de la roca de ese nivel (más frío y oscuro abajo). */
const gauge = $("z-gauge");
let gaugeD = -1;
function updateGauge(d: number): void {
  if (d !== gaugeD) {
    gaugeD = d;
    gauge.replaceChildren(
      ...Array.from({ length: d }, (_, z) => {
        const seg = document.createElement("i");
        seg.style.background = toHex(flatColor(terrainPalette({ z, maxZ: Math.max(1, d - 1) }), z === 0 ? Kind.Grass : Kind.Rock));
        return seg;
      }),
    );
  }
  gauge.querySelectorAll("i").forEach((seg, z) => seg.classList.toggle("on", z === viewZ));
  gauge.setAttribute("aria-label", `Profundidad: nivel ${viewZ} de ${d - 1}`);
}
function updatePauseUi(): void {
  hud.pause.textContent = userPaused ? "▶" : "⏸";
  hud.pause.setAttribute("aria-label", userPaused ? "Seguir" : "Pausar");
  hud.pausedTag.hidden = !userPaused;
  if (!userPaused) hud.pausedTag.textContent = "En pausa";
}
/** Muestra por qué se pausó sola la partida (en la etiqueta de pausa, hasta seguir). */
function showPauseReason(reason: string): void {
  hud.pausedTag.textContent = reason.startsWith("⏩") ? reason : `⏸ ${reason}`;
  hud.pausedTag.hidden = false;
}
function setPaused(p: boolean): void {
  userPaused = p;
  send({ type: "pause", paused: p });
  updatePauseUi();
}

let toastTimer = 0;
let savedLogAt = 0;
function toast(msg: string): void {
  registro.info("aviso", msg);
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (t.hidden = true), 3500);
}

// --- Controles ---
/**
 * Herramientas del menú 🔨 Construir (decisión 2026-12-19 "Menú de construcción"): tres pestañas (Roca, Campo, Hogar)
 * y Demoler siempre abajo. La barra queda en cuatro botones: Elegir, Excavar, Construir y Cancelar.
 */
const BUILD_TOOLS: Record<string, { icon: string; label: string; tab?: string }> = {
  stair: { icon: "🪜", label: "Escalera", tab: "roca" },
  wall: { icon: "🧱", label: "Muro", tab: "roca" },
  floor: { icon: "▦", label: "Suelo", tab: "roca" },
  polish: { icon: "✨", label: "Pulir", tab: "roca" },
  farm: { icon: "🌱", label: "Huerto", tab: "campo" },
  canal: { icon: "〰", label: "Acequia", tab: "campo" },
  hearth: { icon: "🔥", label: "Hoguera", tab: "hogar" },
  chimney: { icon: "🌫", label: "Chimenea", tab: "hogar" },
  cistern: { icon: "🏺", label: "Cisterna", tab: "campo" },
  demolish: { icon: "🗑", label: "Demoler" },
};
const buildBtn = $<HTMLButtonElement>("b-build");
const buildMenu = $("build-menu");
function setTool(t: Tool): void {
  if ((t === "farm") !== (tool === "farm")) {
    send({ type: "farmwater", on: t === "farm" });
    if (t !== "farm") farmWater = null;
  }
  tool = t;
  document.querySelectorAll<HTMLButtonElement>("#tools button[data-tool], #build-menu button").forEach((o) => o.classList.toggle("active", o.dataset.tool === t));
  const b = BUILD_TOOLS[t];
  buildBtn.classList.toggle("active", !!b);
  buildBtn.innerHTML = b ? `<span>${b.icon}</span><em>${b.label}</em>` : `<span>🔨</span><em>Construir</em>`;
  if (b?.tab) showTab(b.tab);
  showBuildMenu(false);
  if (t !== "select") setOrderMode(false);
  updateHint();
  needsDraw = true;
}
function showBuildMenu(on: boolean): void {
  buildMenu.hidden = !on;
  buildBtn.setAttribute("aria-expanded", String(on));
  if (on) {
    const r = buildBtn.getBoundingClientRect();
    const w = buildMenu.offsetWidth, h = buildMenu.offsetHeight;
    if (getComputedStyle($("tools")).flexDirection === "column") {
      // Apaisado: la barra va a la izquierda y el menú sale a la derecha del botón.
      buildMenu.style.left = `${Math.round(r.right + 8)}px`;
      buildMenu.style.top = `${Math.round(Math.max(8, Math.min(window.innerHeight - h - 8, r.top + r.height / 2 - h / 2)))}px`;
      buildMenu.style.bottom = "auto";
    } else {
      buildMenu.style.left = `${Math.round(Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)))}px`;
      buildMenu.style.top = buildMenu.style.bottom = "";
    }
  }
}
document.querySelectorAll<HTMLButtonElement>("#tools button[data-tool], #build-menu button[data-tool]").forEach((b) => b.addEventListener("click", () => pickTool(b.dataset.tool as Tool)));
/** Elegir una herramienta: la que no se puede usar todavía (Pulir sin saber, Muro sin piedra) dice por qué. */
function pickTool(t: Tool): void {
  if (t === "polish" && slow && slow.saberVe && !slow.saberVe.pulir) {
    feedback.emit("ui.denied", {});
    toast("✨ Nadie sabe pulir la piedra: hace falta saber Piedra pulida.");
    return;
  }
  if (t === "wall" && slow && !(slow.piedras ?? []).some((p) => p.n >= MURO_COST)) {
    feedback.emit("ui.denied", {});
    toast(`🧱 Un muro lleva ${MURO_COST} 🪨 de un mismo material: excava roca primero.`);
    return;
  }
  if (t === "column" && slow && !(slow.piedras ?? []).some((p) => p.n >= MURO_COST)) {
    feedback.emit("ui.denied", {});
    toast(`🏛 Una columna lleva ${MURO_COST} 🪨 de un mismo material: excava roca primero.`);
    return;
  }
  if (t === "floor" && slow && !(slow.piedras ?? []).some((p) => p.n >= SUELO_COST)) {
    feedback.emit("ui.denied", {});
    toast("▦ Una losa lleva 1 🪨: excava roca primero.");
    return;
  }
  setTool(t);
}
// Pestañas del menú: Roca (escalera, muro, pulir), Campo (huerto, acequia) y Hogar (hoguera).
function showTab(tab: string): void {
  buildMenu.querySelectorAll<HTMLButtonElement>(".bm-tabs [data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
  buildMenu.querySelectorAll<HTMLElement>(".bm-page").forEach((p) => (p.hidden = p.dataset.page !== tab));
  $("wall-mats").hidden = true;
}
buildMenu.querySelectorAll<HTMLButtonElement>(".bm-tabs [data-tab]").forEach((b) =>
  b.addEventListener("click", () => {
    feedback.emit("ui.tap", {});
    showTab(b.dataset.tab!);
    showBuildMenu(true); // se recoloca con su alto nuevo
  }),
);
/** Material del muro elegido (null: el más abundante, que cambia con la reserva). */
let wallMat: number | null = null;
function wallMatNow(): { mat: number; name: string; n: number } | null {
  const list = slow?.piedras ?? [];
  return list.find((p) => p.mat === wallMat) ?? list[0] ?? null;
}
function updateWallMat(): void {
  const w = wallMatNow();
  $("wall-mat-name").textContent = w ? w.name : "sin piedra";
  $("wall-mat-n").textContent = w ? `${w.n} 🪨` : "excava roca";
  $("wall-cost").textContent = w ? `${MURO_COST} 🪨 de ${w.name} · alcanza para ${Math.floor(w.n / MURO_COST)}` : `${MURO_COST} 🪨 de un material`;
  $("floor-cost").textContent = w ? `${SUELO_COST} 🪨 de ${w.name} por casilla · suelo de piedra` : `${SUELO_COST} 🪨 por casilla · suelo de piedra`;
  buildMenu.querySelector('[data-tool="floor"]')?.classList.toggle("off", !w || w.n < SUELO_COST);
  const pulir = !slow?.saberVe || slow.saberVe.pulir !== false;
  buildMenu.querySelector('[data-tool="polish"]')?.classList.toggle("off", !pulir);
  $("polish-cost").textContent = pulir ? "pared o suelo · sube la calidad · luego se graba" : "hace falta saber Piedra pulida";
  buildMenu.querySelector('[data-tool="wall"]')?.classList.toggle("off", !w || w.n < MURO_COST);
  buildMenu.querySelector('[data-tool="column"]')?.classList.toggle("off", !w || w.n < MURO_COST);
  $("column-cost").textContent = `${MURO_COST} 🪨 de ${w ? w.name : "piedra"} · sostiene el techo a 2 pasos`;
}
$("wall-mat").addEventListener("click", () => {
  const box = $("wall-mats");
  if (!box.hidden) {
    box.hidden = true;
    return;
  }
  const list = slow?.piedras ?? [];
  const cur = wallMatNow()?.mat;
  box.innerHTML = list.length
    ? list.map((p) => `<button role="option" data-mat="${p.mat}" aria-selected="${p.mat === cur}">${p.name} · <b>${p.n}</b></button>`).join("")
    : `<p class="hint">No hay piedra en reserva: excava roca.</p>`;
  box.querySelectorAll<HTMLButtonElement>("[data-mat]").forEach((b) =>
    b.addEventListener("click", () => {
      wallMat = Number(b.dataset.mat);
      box.hidden = true;
      updateWallMat();
      feedback.emit("ui.tap", {});
      setTool(tool === "floor" ? "floor" : tool === "column" ? "column" : "wall");
    }),
  );
  box.hidden = false;
  showBuildMenu(true);
});
buildBtn.addEventListener("click", () => {
  if (buildMenu.hidden && selected !== null) select(null); // la ficha taparía el mapa donde se va a construir
  showBuildMenu(buildMenu.hidden);
});
// Ficha 15: 🗺 Plano prende y apaga la capa del plano de la colonia (su dibujo se carga con import() la primera vez).
const planoBtn = $<HTMLButtonElement>("b-plano");
planoBtn.addEventListener("click", () => {
  feedback.emit("ui.tap", {});
  showBuildMenu(false);
  void import("./client/plano-draw").then(() => {
    planoVisible = !planoVisible;
    planoBtn.classList.toggle("on", planoVisible);
    planoBtn.setAttribute("aria-pressed", String(planoVisible));
    needsDraw = true;
    toast(planoVisible ? "🗺 El plano: dónde irá cada cosa. Toca una zona para ver por qué." : "🗺 Plano oculto.");
  });
});
// Tocar fuera del menú lo cierra (sin elegir nada).
document.addEventListener("pointerdown", (e) => {
  if (!buildMenu.hidden && !buildMenu.contains(e.target as Node) && !buildBtn.contains(e.target as Node)) showBuildMenu(false);
}, true);
function setZ(z: number): void {
  if (!snap) return;
  viewZ = Math.max(0, Math.min(snap.d - 1, z));
  updateZ(snap.d);
  if (viewZ > 0) hintMoment("bajo_nivel");
  send({ type: "view", z: viewZ });
  vista3d.corte(viewZ);
}
hud.zUp.addEventListener("click", () => setZ(viewZ - 1));
hud.zDown.addEventListener("click", () => setZ(viewZ + 1));
instalarMovil({ viewZ: () => viewZ, setZ });
hud.pause.addEventListener("click", () => setPaused(!userPaused));
hud.speed.addEventListener("click", () => ponerVelocidad((speedIdx + 1) % SPEEDS.length));
/** La velocidad `i` de SPEEDS (el botón la pasa a la siguiente; en PC, las teclas 1 a 4 la eligen). */
function ponerVelocidad(i: number): void {
  speedToRestore = null;
  speedIdx = i;
  hud.speed.textContent = speedLabel(speedIdx);
  hud.speed.classList.toggle("active", speedIdx === FF);
  if (speedIdx === FF) {
    // ⏩ arranca aunque esté en pausa: es "avanzar hasta que pase algo".
    send({ type: "fastforward", on: true });
    userPaused = false;
    updatePauseUi();
    toast("⏩ Avanza hasta que pase algo (máximo 2 días).");
  } else send({ type: "speed", ticksPerSecond: BASE_TPS * SPEEDS[speedIdx] });
}

/** Marcar con la herramienta (el arrastre del 2D y el del 3D). */
const designar = {
  preview: (r: Rect | null) => {
    if (tool === "zona") return zonasUi.m?.previa(r); // Z2: la vista previa la dibuja zonas-ui.ts
    // Cada casilla nueva al arrastrar suena (el sonido tiene enfriamiento propio).
    if (r && (!selection || selection.x1 !== r.x1 || selection.y1 !== r.y1) && tool !== "cancel" && tool !== "select")
      feedback.emit("designate", { x: r.x1, y: r.y1, z: viewZ });
    selection = r ? { ...r, color: TOOL_COLOR[tool], ...(tool === "canal" ? { line: true } : {}) } : null;
    needsDraw = true;
  },
  commit: (r: Rect) => {
    if (!snap) return;
    if (tool === "zona") return zonasUi.m?.confirmar(r); // Z2
    const c = clampRect(r.x0, r.y0, r.x1, r.y1, snap.w, snap.h);
    if (!c) return;
    if (tool === "barrio") {
      // 11j: el barrio trazado desde la lente de la ciudad, con el uso elegido allí.
      send({ type: "barrios", act: "trazar", ...c, uso: paneles.m ? P().usoDelTrazo() : "vivienda" });
      setTool("select");
    } else if (tool === "canal") {
      // Fase 6b: la acequia es un trazo en L desde donde empieza el dedo (r.x0, r.y0) hasta donde termina.
      send({ type: "canal", x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, z: viewZ });
    } else if (tool === "farm") {
      send({ type: "farm", ...c, z: viewZ });
      if ((snap.stock.stone ?? 0) < FARM_STONE) hintMoment("huerto_sin_piedra");
    }
    else if (tool === "wall" || tool === "polish" || tool === "demolish" || tool === "floor" || tool === "column") {
      pedirConstruir(tool === "wall" ? "muro" : tool === "polish" ? "pulir" : tool === "floor" ? "suelo" : tool === "column" ? "columna" : "demoler", { ...c, z: viewZ });
    } else if (tool === "cancel") {
      send({ type: "designate", ...c, z: viewZ, mark: Mark.None });
      feedback.emit("designate.cancel", { x: c.x1, y: c.y1, z: viewZ });
    } else if (tool !== "select") {
      const mark = tool === "dig" ? Mark.Dig : tool === "stair" ? Mark.Stair : Mark.None;
      send({ type: "designate", ...c, z: viewZ, mark });
      if (mark === Mark.Stair) hints.done("pista_escalera"); // REV6C-09: ya puso una escalera, no se la explican
    }
  },
};
attachInput(canvas, cam, {
  tool: () => (orderMode ? "select" : tool),
  mapSize: () => (snap ? { w: snap.w, h: snap.h } : null),
  ...designar,
  changed: () => (needsDraw = true),
  tap: (sx, sy) => onMapTap(sx, sy),
  tapMode: () => tool === "zona" && !zonasUi.m?.arrastra(), // Z2: 🗺 Zonas → Cuarto es de un toque
  zoomEnd: (sx, sy) => {
    snapZoom(cam, renderer.dpr, sx, sy);
    needsDraw = true;
  },
});

// --- Menú 🔨: Demoler, Pulir y Muro (vista previa, confirmación ligera y orden) ---
type Area = { x0: number; y0: number; x1: number; y1: number; z: number };
let previaPedida: (Area & { act: ActConstruir; mat?: number }) | null = null;
/** Pide al worker la vista previa: qué se marcaría, qué conviene confirmar y por qué no se puede el resto. */
function pedirConstruir(act: ActConstruir, r: Area): void {
  const mat = act === "muro" || act === "suelo" || act === "columna" ? wallMatNow()?.mat : undefined;
  previaPedida = { act, ...r, ...(mat !== undefined ? { mat } : {}) };
  send({ type: "query", what: "construir", act, ...r, ...(mat !== undefined ? { mat } : {}) });
}
function onPrevia(m: ConstruirPreviaMsg): void {
  const p = previaPedida;
  if (!p || p.act !== m.act || p.x0 !== m.x0 || p.y0 !== m.y0 || p.x1 !== m.x1 || p.y1 !== m.y1 || p.z !== m.z) return;
  previaPedida = null;
  if (m.n === 0) {
    feedback.emit("ui.denied", { x: m.x1, y: m.y1, z: m.z });
    toast(m.no[0] ?? (m.act === "demoler" ? "Aquí no hay nada construido ni puesto." : "Aquí no se puede."));
    return;
  }
  const hacer = () => {
    send({ type: "construir", act: p.act, x0: p.x0, y0: p.y0, x1: p.x1, y1: p.y1, z: p.z, ...(p.mat !== undefined ? { mat: p.mat } : {}) });
    feedback.emit(m.act === "demoler" ? "designate.cancel" : "designate", { x: m.x1, y: m.y1, z: m.z });
    const n = m.n === 1 ? "una casilla" : `${m.n} casillas`;
    const resto = m.no.length ? ` ${m.no[0]}` : "";
    toast(
      m.act === "demoler" ? `🗑 A demoler: ${m.n === 1 ? "una cosa" : `${m.n} cosas`}. Lo hace quien sepa de construcción.${resto}`
      : m.act === "pulir" ? `✨ A pulir: ${n}.${resto}`
      : m.act === "grabar" ? `🖋 A grabar: ${n}. Quien grabe elige el tema de lo que sabe.${resto}`
      : m.act === "suelo" ? `▦ A enlosar: ${n} de ${wallMatNow()?.name ?? "piedra"}.${resto}`
      : m.act === "columna" ? `🏛 ${m.n === 1 ? "Una columna" : `${m.n} columnas`} de ${wallMatNow()?.name ?? "piedra"}: cada una sostiene el techo a 2 pasos.${resto}`
      : `🧱 ${m.n === 1 ? "Un muro" : `${m.n} muros`} de ${wallMatNow()?.name ?? "piedra"}.${resto}`,
    );
  };
  if (m.avisos.length) confirmar(`🗑 ${m.avisos.join(" ")} ¿Demoler igual?`, hacer);
  else hacer();
}
/** Confirmación ligera (sin pausa): una tira con No y Demoler sobre la barra. */
let confirmOk: (() => void) | null = null;
function confirmar(texto: string, ok: () => void): void {
  $("confirm-text").textContent = texto;
  confirmOk = ok;
  $("confirm").hidden = false;
}
$("confirm-yes").addEventListener("click", () => {
  $("confirm").hidden = true;
  const ok = confirmOk;
  confirmOk = null;
  ok?.();
});
$("confirm-no").addEventListener("click", () => {
  $("confirm").hidden = true;
  confirmOk = null;
  feedback.emit("ui.tap", {});
});

// --- Fase 2: colonos, ficha, prioridades, órdenes y cartas ---

let colonists: ColonistSummary[] = [];
let cards: EventCard[] = [];
const seenCards = new Set<number>();
let selected: number | null = null; // id de colono seleccionado
let orderMode = false;

const sheetCb: SheetCallbacks = {
  close: () => select(null),
  order: () => setOrderMode(true),
  draft: (on) => {
    if (selected === null) return;
    send({ type: "draft", agent: selected, on });
    const c = colonists.find((k) => k.agent === selected);
    feedback.emit(on ? "draft" : "undraft", c ? { name: c.name, x: c.x, y: c.y, z: c.z } : {});
    if (!on) toast(`${ficha().name} vuelve a su rutina.`);
  },
  center: () => selected !== null && centerOn(selected),
  priority: (skill, level) => selected !== null && send({ type: "priority", agent: selected, skill, level }),
  openPerson: (person) => openPerson(person),
  openGrave: (person) => openGrave(person),
  biography: (person) => sendCronica({ type: "biografia", person }),
  ref: (el) => onRefTap(el),
  place: (x, y, z) => {
    // Fase 6a: "Su lugar" lleva la cámara al jergón y lo señala.
    goTile(x, y, z);
    ficha().snap("min");
  },
  openAgent: (agent) => {
    select(agent);
    centerOn(agent);
  },
  // Enfermería E1: "Primero a {n}" desde la ficha de salud.
  primero: (person) => {
    feedback.emit("ui.tap", {});
    send({ type: "enfermeria", act: "primero", persona: person });
  },
  // Enfermería E4: "Aislar a {n}" y "Dejar de aislar" desde la ficha de salud.
  aislar: (person, si) => {
    feedback.emit("ui.tap", {});
    send({ type: "enfermeria", act: si ? "aislar" : "noaislar", persona: person });
  },
};
/** La ficha (people-ui.ts) llega con los paneles (import()); hasta entonces, una ficha cerrada que no hace nada. */
type Ficha = Pick<Sheet, "name" | "drafted" | "isOpen" | "open" | "close" | "collapse" | "update" | "setBio" | "showTab" | "targetRect" | "snap">;
const sinFicha: Ficha = {
  name: "", drafted: false, isOpen: () => false, open() {}, close() {}, collapse() {}, update() {}, setBio() {}, showTab() {}, snap() {},
  targetRect: () => ({ left: 0, right: 0, top: 0, bottom: 0 }),
};
let fichaReal: Sheet | null = null;
const ficha = (): Ficha => (fichaReal ??= paneles.m ? new paneles.m.Sheet(sheetCb) : null) ?? sinFicha;

/** Dónde se leía la crónica (pestaña, capítulo, párrafo y desplazamiento), para volver a ese punto (REV6-13). */
interface ReaderSpot {
  tab: ReaderTab;
  chapter: number | null;
  para: number;
  top: number;
}
/** Ficha abierta desde el lector: al cerrarla se vuelve a él (REV6-13). */
let returnFromSheet: ReaderSpot | null = null;

function select(agent: number | null): void {
  if (agent !== null && !paneles.m) return conModulo(paneles, () => select(agent));
  // REV6-13: la ficha abierta desde el lector vuelve a él al cerrarse (aunque se haya pasado a un pariente).
  const back = agent === null ? returnFromSheet : null;
  if (agent === null) returnFromSheet = null;
  selected = agent;
  setOrderMode(false);
  send({ type: "inspect", agent });
  if (agent === null) {
    ficha().close();
    if (back) backToReader(back);
  } else {
    ficha().open();
    keepVisible(agent);
    hintMoment("abrio_ficha");
    if (newDeaths.delete(agent)) updatePending();
  }
  updateHint();
  needsDraw = true;
}

function onPerson(m: PersonMsg): void {
  if (m.agent !== selected) return;
  // Los saberes los arma el worker (saber-data.ts), la única fuente (AUD5-05).
  ficha().update(m);
  updateHint();
}

function openPerson(person: number, tab?: Tab): void {
  const c = colonists.find((k) => k.person === person);
  if (!c) return toast("Esa persona no está en la colonia.");
  closeDialogs();
  setTool("select");
  select(c.agent);
  if (tab) ficha().showTab(tab);
  centerOn(c.agent);
}

function closeDialogs(): void {
  document.querySelectorAll<HTMLDialogElement>("dialog[open]").forEach((d) => d.close());
}

/** Centra la cámara en un colono (cambia de nivel si hace falta). */
function centerOn(agent: number): void {
  const c = colonists.find((k) => k.agent === agent);
  if (!c) return;
  cam.cx = c.x + 0.5;
  cam.cy = c.y + 0.5;
  if (c.z !== viewZ) setZ(c.z);
  else if (ficha().isOpen()) keepVisible(agent);
  needsDraw = true;
}

/** Si la hoja tapa al colono, mueve la cámara para dejarlo en el centro del mapa que queda libre. */
function keepVisible(agent: number): void {
  // En 3D la cámara no se mueve sola al elegir a alguien (2026-12-23: "La cámara la maneja el jugador").
  if (!snap || vista3d.activa) return;
  const ag = snap.agents;
  let k = 0;
  while (k < ag.length && ag[k + A_ID] !== agent) k += AGENT_STRIDE;
  if (k >= ag.length) return; // en otro nivel
  const r = canvas.getBoundingClientRect();
  const sx = (ag[k + A_X] + 0.5 - cam.cx) * cam.tile + cam.vw / 2 + r.left;
  const sy = (ag[k + A_Y] + 0.5 - cam.cy) * cam.tile + cam.vh / 2 + r.top;
  const sh = ficha().targetRect();
  const hudBottom = $("hud").getBoundingClientRect().bottom;
  const side = sh.left > r.left + 40; // apaisado: la hoja va a la derecha
  if (side) {
    if (sx < sh.left - 30) return;
    const toolsRight = $("tools").getBoundingClientRect().right;
    cam.cx += (sx - (toolsRight + sh.left) / 2) / cam.tile;
  } else {
    if (sy < sh.top - 30 && sy > hudBottom + 20) return;
    cam.cy += (sy - (hudBottom + sh.top) / 2) / cam.tile;
  }
  needsDraw = true;
}

function setOrderMode(on: boolean): void {
  orderMode = on && selected !== null;
  if (orderMode) {
    setTool("select");
    orderMode = true;
    ficha().collapse();
  }
  updateHint();
  needsDraw = true;
}

const hint = { el: $("hint"), text: $("hint-text"), btn: $<HTMLButtonElement>("hint-btn") };
function updateHint(): void {
  if (orderMode) {
    hint.text.textContent = `Toca una casilla marcada para que ${ficha().name || "el colono"} la trabaje ya.`;
    hint.btn.textContent = "Cancelar";
    hint.el.hidden = false;
  } else if (tool === "hearth") {
    hint.text.textContent = `🔥 Toca suelo libre para armar una hoguera (${HEARTH_STONE} 🪨). La línea marca hasta dónde llega su luz.`;
    hint.btn.textContent = "Listo";
    hint.el.hidden = false;
  } else if (tool === "chimney" || tool === "cistern") {
    hint.text.textContent = aireHint(tool); // fase 6b-3: el texto viene de aire-draw.ts, cargado aparte por el tope del bundle
    hint.btn.textContent = "Listo";
    hint.el.hidden = false;
  } else if (tool === "demolish") {
    hint.text.textContent = "🗑 Arrastra sobre lo construido o puesto: un colono lo desarma y vuelve la mitad de la piedra. La roca viva se excava.";
    hint.btn.textContent = "Listo";
    hint.el.hidden = false;
  } else if (tool === "polish") {
    hint.text.textContent = "✨ Arrastra sobre las paredes y el suelo de un cuarto: pulidos, el cuarto sube de calidad. Después, toca una pulida para 🖋 Grabar.";
    hint.btn.textContent = "Listo";
    hint.el.hidden = false;
  } else if (tool === "floor") {
    const w = wallMatNow();
    hint.text.textContent = `▦ Arrastra sobre el suelo: cada losa lleva ${SUELO_COST} 🪨 de ${w ? w.name : "piedra"}. Un suelo de piedra sube la calidad del cuarto y se puede pulir.`;
    hint.btn.textContent = "Listo";
    hint.el.hidden = false;
  } else if (tool === "column") {
    const w = wallMatNow();
    hint.text.textContent = `🏛 Toca el suelo para una columna (${MURO_COST} 🪨 de ${w ? w.name : "piedra"}), o arrastra sobre una sala: van cada 5 casillas. Cada una sostiene el techo a 2 pasos.`;
    hint.btn.textContent = "Listo";
    hint.el.hidden = false;
  } else if (tool === "wall") {
    const w = wallMatNow();
    hint.text.textContent = `🧱 Arrastra sobre suelo libre: cada muro lleva ${MURO_COST} 🪨 de ${w ? w.name : "piedra"}.`;
    hint.btn.textContent = "Listo";
    hint.el.hidden = false;
  } else if (tool === "barrio") {
    hint.text.textContent = "🏙 Arrastra un rectángulo sobre el mapa: ese será el barrio.";
    hint.btn.textContent = "Listo";
    hint.el.hidden = false;
  } else if (tool === "canal") {
    hint.text.textContent = "〰 Arrastra desde la orilla de una charca, un río o una bolsa (o bajo el final de otra, para bajar de nivel): el agua nunca sube.";
    hint.btn.textContent = "Listo";
    hint.el.hidden = false;
  } else if (tool === "farm" && farmWater) {
    // LUGAR-01: la franja clara es donde un huerto rinde entero.
    const pr = slow?.pressure;
    hint.text.textContent = `🌱 Claro: agua a ${pr?.waterRadius ?? 3} casillas, el bancal crece entero; ${pr?.farLine || "lejos, menos"}.`;
    hint.btn.textContent = "Listo";
    hint.el.hidden = false;
  } else if (selected !== null && ficha().drafted) {
    hint.text.textContent = `🛡 ${ficha().name} reclutado: toca el mapa para moverlo.`;
    hint.btn.textContent = "Liberar";
    hint.el.hidden = false;
  } else hint.el.hidden = true;
}
hint.btn.addEventListener("click", () => {
  if (orderMode) setOrderMode(false);
  else if (tool === "hearth" || tool === "farm" || tool === "canal" || tool === "demolish" || tool === "polish" || tool === "wall" || tool === "floor" || tool === "column" || tool === "chimney" || tool === "cistern") setTool("select");
  else if (selected !== null) {
    send({ type: "draft", agent: selected, on: false });
    hint.el.hidden = true;
  }
});

/** Colono visible más cercano al punto de pantalla, dentro de un radio cómodo para el dedo. */
function colonistAt(sx: number, sy: number): number | null {
  if (!snap) return null;
  const t = screenToTile(cam, sx, sy);
  const radius = Math.max(0.6, 26 / cam.tile); // ~26 px CSS: tamaño de un dedo
  let best: number | null = null;
  let bestD = radius * radius;
  const ag = snap.agents;
  for (let k = 0; k < ag.length; k += AGENT_STRIDE) {
    const dx = ag[k + A_X] + 0.5 - t.x, dy = ag[k + A_Y] + 0.5 - t.y;
    const d = dx * dx + dy * dy;
    if (d <= bestD) {
      bestD = d;
      best = ag[k + A_ID];
    }
  }
  return best;
}

/**
 * El toque se procesa al levantar el dedo, y el navegador manda después su "click" al punto tocado: si el toque abrió
 * un diálogo (una carta), ese click caería sobre una opción. Se descartan los clicks fuera del mapa por un momento.
 */
let mapTapAt = -1;
document.addEventListener(
  "click",
  (e) => {
    if (performance.now() - mapTapAt < 400 && e.target !== canvas) {
      e.stopPropagation();
      e.preventDefault();
    }
  },
  true,
);
function onMapTap(sx: number, sy: number): void {
  if (!snap) return;
  onMapTapEn(screenToTile(cam, sx, sy), () => colonistAt(sx, sy), Math.max(0.6, 26 / cam.tile));
}
/** El toque en el punto t (en casillas) del nivel visible; `colono` dice qué colono hay ahí; `r`, el radio del dedo. */
function onMapTapEn(t: { x: number; y: number }, colono: () => number | null, r: number): void {
  if (!snap) return;
  mapTapAt = performance.now();
  const x = Math.floor(t.x), y = Math.floor(t.y);
  const inside = x >= 0 && y >= 0 && x < snap.w && y < snap.h;
  if (snap.mapa) return void vUi().then((u) => u.tocar(x, y)); // ciudades vecinas, parte 2: otra ciudad, el toque solo pregunta
  const i = y * snap.w + x;
  const pos = (viewZ * snap.h + y) * snap.w + x;
  // Fase 6a: "Mover" de la carta del rincón de tallado: el próximo toque dice dónde (la barra dice si no sirve).
  // Fase 7c: "Mover" la piedra del trato: el próximo toque dice dónde.
  if (tocarGaleria(x, y, inside)) return; // 8e (C2, vista): la galería de la brasilla
  if (moverPiedra) {
    moverPiedra = false;
    if (inside && viewZ === 0) {
      send({ type: "trato", act: "mover", to: pos });
      feedback.emit("ui.tap", {});
    }
    return;
  }
  // Enfermería E5: "Mover" del rincón del curandero, de la cama de curar libre o de lo pedido.
  if (moverEnf !== null) {
    const from = moverEnf;
    moverEnf = null;
    if (inside) {
      send({ type: "enfermeria", act: "mover", pos: from, to: pos });
      feedback.emit("ui.tap", {});
    }
    return;
  }
  if (cavaMover.activo()) {
    // CAVA-02: cada toque prueba un sitio para la sala; la tira confirma o cancela.
    cavaMover.tocar(inside ? pos : -1);
    if (inside) feedback.emit("ui.tap", {});
    return;
  }
  if (moverObra !== null) {
    const from = moverObra;
    setMoverObra(null);
    if (inside) {
      send({ type: "obra", pos: from, act: "mover", to: pos });
      feedback.emit("ui.tap", {});
    }
    return;
  }
  if (orderMode && selected !== null) {
    if (inside && snap.marks[i]) {
      send({ type: "order", agent: selected, pos });
      toast(`${ficha().name} va para allá.`);
      setOrderMode(false);
    } else {
      feedback.emit("ui.denied", { x, y, z: viewZ });
      toast("Toca una casilla marcada (excavar o escalera).");
    }
    return;
  }
  if (tool === "hearth") return placeHearth(x, y, inside);
  if (tool === "zona") return void (inside && zonasUi.m?.toque(x, y, viewZ)); // Z2
  // Fase 6b-3: chimenea y cisterna, de un toque (el núcleo dice por qué no, si no se puede).
  if (tool === "chimney" || tool === "cistern") {
    if (!inside) return;
    send(tool === "chimney" ? { type: "aire", act: "chimenea", x, y, z: viewZ, on: true } : { type: "agua", act: "cisterna", x, y, z: viewZ, on: true });
    return feedback.emit("designate", { x, y, z: viewZ });
  }
  const hit = colono();
  if (hit !== null && hit !== selected) return select(hit);
  if (hit === null && !(selected !== null && ficha().drafted)) {
    // Animales y hogueras (fase 3): tocar abre su tarjeta.
    const an = animalNear(snap, t.x, t.y, r);
    if (an) return openAnimal(an);
    if (inside && slow?.trato?.piedra && slow.trato.piedra.x === x && slow.trato.piedra.y === y && slow.trato.piedra.z === viewZ) return openPiedra();
    const vis = viewZ === 0 ? visitorNear(t.x, t.y, r + 0.1) : null;
    if (vis) return openVisitor(vis);
    if (inside && hearthAt(snap, x, y)) return openHearth(x, y);
  }
  if (selected !== null && ficha().drafted && inside) {
    const tile = snap.tiles[i];
    if (tile === Tile.Open || tile === Tile.Farm || tile === Tile.Stair) {
      send({ type: "move", agent: selected, pos });
      flashTarget = { x, y, until: performance.now() + 600 };
    } else {
      feedback.emit("ui.denied", { x, y, z: viewZ });
      toast("No se puede caminar ahí.");
    }
    return;
  }
  // Vista 3D, tramo 3: en pantalla ancha la ficha va en la columna y no tapa el mapa: tocar una casilla abre su
  // tarjeta debajo de la ficha (se cierra con ✕ o Esc). En el celular, tocar el mapa cierra la ficha, como siempre.
  if (hit === null && selected !== null && !document.body.classList.contains("pc-col")) select(null);
  else if (hit === null && tool === "select" && inside) tileInfo(i);
}

/** Fase 7c: el próximo toque en el mapa mueve la piedra del trato. */
let moverPiedra = false;
/** Fase 7c: la tarjeta de la piedra del trato (qué es, por qué ahí, quién acampa; Tratar, Mover, No aquí). */
function openPiedra(): void {
  if (!paneles.m) return conModulo(paneles, () => openPiedra());
  const t = slow?.trato;
  if (!t?.piedra) return;
  feedback.emit("ui.tap", {});
  closeDialogs();
  thing = null;
  thingBody.innerHTML = P().piedraCardHtml(t);
  thingBody.querySelector<HTMLButtonElement>("[data-tr-mover]")?.addEventListener("click", () => {
    dlgThing.close();
    moverPiedra = true;
    toast("Toca dónde va la piedra del trato.");
  });
  thingBody.querySelector<HTMLButtonElement>("[data-tr-noaqui]")?.addEventListener("click", () => {
    dlgThing.close();
    send({ type: "trato", act: "noaqui" });
    toast(PIEDRA.noaqui);
  });
  thingBody.querySelectorAll<HTMLButtonElement>("[data-tr-card]").forEach((b) =>
    b.addEventListener("click", () => {
      dlgThing.close();
      openCardById(Number(b.dataset.trCard));
    }),
  );
  thingBody.querySelectorAll<HTMLButtonElement>("[data-tr-nueva]").forEach((b) =>
    b.addEventListener("click", () => {
      dlgThing.close();
      send({ type: "trato", act: "nueva", clan: Number(b.dataset.trNueva) });
      toast("La voz del trato arma otra propuesta.");
    }),
  );
  dlgThing.showModal();
}

/** REV4-11: visita cuya tienda o figura está a `r` casillas o menos del punto tocado. */
function visitorNear(x: number, y: number, r: number): VisitorCamp | null {
  let best: VisitorCamp | null = null;
  let bestD = r;
  for (const v of slow?.visitors ?? []) {
    const pts = [v.tent[0], v.tent[1], ...v.people];
    for (let k = 0; k + 1 < pts.length; k += 2) {
      const d = Math.hypot(pts[k] + 0.5 - x, pts[k + 1] + 0.5 - y);
      if (d <= bestD) {
        bestD = d;
        best = v;
      }
    }
  }
  return best;
}
/** Tocar una visita: su carta si todavía espera respuesta; si no, su clan en el mapa del mundo. */
function openVisitor(v: VisitorCamp): void {
  feedback.emit("ui.tap", {});
  if (v.card >= 0 && cards.some((c) => c.id === v.card)) openCardById(v.card);
  else openWorldMap(v.clan);
}

/** LUGAR-01: casillas del nivel visible con agua cerca (mientras 🌱 está elegida y el lugar tiene huertos secos). */
let farmWater: Uint8Array | null = null;
let farmWaterZ = -1;
/** Fase 6b: estado del agua del nivel visible (llena, baja, seca), del worker cuando cambia. */
let waterState: Uint8Array | null = null;
let waterStateZ = -1;
/** Fase 6b, segunda parte: objetos del agua del nivel visible (nasas, pozos, acequias, avisos), del worker cuando cambian. */
let aguaObj: Int16Array | null = null;
/** Menú 🔨: las casillas pulidas del nivel visible (del worker cuando cambian). */
let pulidas: Int16Array | null = null;
let pulidasZ = -1;
/** Fase 7, tramo 2: las marcas de la sociedad del nivel visible (piedra del habla, rito, lo disputado, turnos). */
let sociedadMk: Int16Array | null = null;
let sociedadZ = -1;
/** Ficha 15: el plano de la colonia del nivel (lo manda el worker al cambiar) y si la capa 🗺 está prendida. */
let planoMk: Int16Array | null = null;
let planoZ = -1;
let planoVisible = false;
let aguaObjZ = -1;
/** Fase 6f: los bancales y el semillero del nivel visible (del worker cuando cambian). */
let plots: Int32Array | null = null;
let semillero: Int32Array | null = null;
let plotsZ = -1;
/** MAPA-02 y LUGAR-02: tocar una casilla con 👆 Elegir abre su tarjeta (el worker dice qué es y qué da). */
let tileAsked: { x: number; y: number; z: number } | null = null;
function tileInfo(i: number): void {
  const x = i % snap!.w, y = Math.floor(i / snap!.w);
  tileAsked = { x, y, z: viewZ };
  send({ type: "query", what: "tile", x, y, z: viewZ });
}
/** Fase 6a, tramo 2: el taller (cocina o borde del fuego) y el cuarto de la hoguera abierta, que llegan aparte. */
let hearthAsked: { x: number; y: number; z: number } | null = null;
let hearthExtra = "";
/** Fase 6a, tramo 2: el suelo del cuarto de la tarjeta abierta, teñido en el mapa (la lente de cuartos de a uno). */
let cuartoTint: { z: number; tiles: number[]; tramo: number } | null = null;
/** Al cerrar la tarjeta, el cuarto queda teñido un momento (hasta este instante, en ms) para verlo sin la tarjeta encima. */
let cuartoTintHasta = 0;
const CUARTO_TINT_MS = 2500;
function onTileInfo(t: TileMsg): void {
  if (!paneles.m) return conModulo(paneles, () => onTileInfo(t));
  const hq = hearthAsked;
  if (hq && hq.x === t.x && hq.y === t.y && hq.z === t.z) {
    hearthAsked = null;
    if (thing?.kind !== "hearth" || thing.x !== t.x || thing.y !== t.y) return;
    hearthExtra = (t.taller ? P().tallerHtml(t.taller) : "") + (t.cuarto ? P().cuartoHtml(t.cuarto) : "");
    const c = t.cuarto;
    cuartoTint = c?.tiles ? { z: t.z, tiles: c.tiles, tramo: c.calidad?.tramo ?? 1 } : null;
    thingKey = "";
    refreshThing();
    needsDraw = true;
    return;
  }
  const a = tileAsked;
  if (!a || a.x !== t.x || a.y !== t.y || a.z !== t.z) return;
  tileAsked = null;
  // Ficha 15: la zona del plano solo se cuenta con la capa 🗺 prendida (si no, la tarjeta de la casilla no cambia).
  if (!planoVisible) delete t.plano;
  // Suelo sin material ni nada que contar: no vale una tarjeta.
  if (t.tile === Tile.Open && !t.plano && !t.mat && !(t.farm && t.farm.dryPct < 100) && !t.obra && !t.noObras && !t.cuarto && !t.agua && !t.taller && !t.sociedad && !t.construir?.marca && t.construir?.demoler !== null && !t.edades && !t.industria) return;
  closeDialogs();
  thing = { kind: "tile", x: t.x, y: t.y, z: t.z };
  const cu = t.cuarto ?? t.obra?.cuarto;
  cuartoTintHasta = 0;
  cuartoTint = cu?.tiles ? { z: t.z, tiles: cu.tiles, tramo: cu.calidad?.tramo ?? 1 } : null;
  needsDraw = true;
  thingKey = "";
  thingBody.innerHTML = P().tileCardHtml(t) + P().edadesTarjetaHtml(t.edades) + P().industriaTarjetaHtml(t.industria); // 10i y 11j: lo de las eras al pie
  P().enlazarEdades(thingBody, send, () => dlgThing.close());
  P().enlazarIndustria(thingBody, send, () => dlgThing.close(), abrirLente);
  // Fase 6b: "Pescar aquí" / "Dejar de pescar aquí" en la tarjeta del agua.
  thingBody.querySelector<HTMLButtonElement>('[data-act="fish"]')?.addEventListener("click", (e) => {
    const on = (e.currentTarget as HTMLButtonElement).dataset.on === "1";
    send({ type: "fish", x: t.x, y: t.y, z: t.z, on });
    feedback.emit("ui.tap", {});
    toast(on ? "🎣 Puesto de pesca: se pesca cuando falta comida." : "Se quitó el puesto de pesca.");
    dlgThing.close();
  });
  // La pesca por su cuenta: ✕ Quitar, ⊘ No aquí y Permitir sobre un puesto que eligieron ellos.
  thingBody.querySelectorAll<HTMLButtonElement>('[data-act="pesca-sola"]').forEach((b) =>
    b.addEventListener("click", () => {
      const act = b.dataset.do as "quitar" | "noaqui" | "permitir";
      send({ type: "fish", x: t.x, y: t.y, z: t.z, on: false, act });
      feedback.emit("ui.tap", {});
      dlgThing.close();
    }),
  );
  // Fase 6b, segunda parte: nasa, pozo, picar con agua detrás, tapar la grieta, quitar o trazar una acequia.
  thingBody.querySelectorAll<HTMLButtonElement>('[data-act="agua"]').forEach((b) =>
    b.addEventListener("click", () => {
      const act = b.dataset.do as "nasa" | "pozo" | "picar" | "tapar" | "canal" | "desague";
      const on = b.dataset.on === "1";
      feedback.emit("ui.tap", {});
      dlgThing.close();
      if (act === "canal") {
        setTool("canal");
        toast("〰 Arrastra desde esta orilla hasta donde quieras llevar el agua.");
        return;
      }
      send({ type: "agua", act, x: t.x, y: t.y, z: t.z, on });
      toast(
        act === "nasa" ? (on ? "🪤 Van a tender una nasa." : "Se levantó la nasa.")
        : act === "pozo" ? (on ? "🪣 Empiezan el pozo." : "Se dejó el pozo.")
        : act === "picar" ? "⛏ Marcada: al picarla, el agua entrará."
        : act === "tapar" ? "🧱 Van a tapar la grieta."
        : "🕳 Van a cavar un desagüe.",
      );
    }),
  );
  // Menú 🔨: Demoler, Pulir o Grabar desde la tarjeta (la misma vista previa que el arrastre), o cancelar la orden.
  // Quitar una obra sola o una acequia también es Demoler (un colono la desarma): un solo camino para lo mismo.
  thingBody.querySelectorAll<HTMLButtonElement>('[data-act="construir"]').forEach((b) =>
    b.addEventListener("click", () => {
      feedback.emit("ui.tap", {});
      dlgThing.close();
      const r = { x0: t.x, y0: t.y, x1: t.x, y1: t.y, z: t.z };
      if (b.dataset.do === "cancelar") {
        send({ type: "designate", ...r, mark: Mark.None });
        toast("✖ Se canceló la orden de esa casilla.");
      } else pedirConstruir(b.dataset.do as "demoler" | "pulir" | "grabar", r);
    }),
  );
  // Fase 7, tramo 2: "Aquí el rito" (el deseo de los creyentes) y "Quitar el rito".
  thingBody.querySelector<HTMLButtonElement>('[data-act="rito"]')?.addEventListener("click", (e) => {
    const poner = (e.currentTarget as HTMLButtonElement).dataset.do === "poner";
    const s = snap;
    if (!s) return;
    feedback.emit("ui.tap", {});
    dlgThing.close();
    send({ type: "sociedad", act: poner ? "rito" : "quitar_rito", pos: (t.z * s.h + t.y) * s.w + t.x });
    toast(poner ? "⛩ Aquí alzarán su lugar del rito." : "Se quitó el lugar del rito.");
  });
  // Fase 6g: el chip de la reserva (poco, lo justo, de sobra) en la repisa y las vasijas.
  thingBody.querySelectorAll<HTMLButtonElement>('[data-act="reserva"]').forEach((b) =>
    b.addEventListener("click", () => {
      const fam = Number(b.dataset.fam), nivel = Number(b.dataset.nivel);
      feedback.emit("ui.tap", {});
      dlgThing.close();
      send({ type: "reserva", fam, nivel });
      toast(`Guardar: ${["poco", "lo justo", "de sobra"][nivel] ?? "lo justo"}.`);
    }),
  );
  // Fase 9, tramo 9c: "Armar a todos" en el estante de armas.
  thingBody.querySelectorAll<HTMLButtonElement>('[data-act="armar"]').forEach((b) =>
    b.addEventListener("click", () => {
      const on = b.dataset.on === "1";
      feedback.emit("ui.tap", {});
      dlgThing.close();
      send({ type: "armar", on });
      toast(on ? "⚔ Todos los adultos se arman." : "Solo se arma la guardia.");
    }),
  );
  // Fase 6g, tramo 2: el encargo de tres toques y el ✖ de cada encargo (src/client/elab-ui.ts).
  void cargarElabUi().then(({ cablearEncargo }) => cablearEncargo(thingBody, (o) => (feedback.emit("ui.tap", {}), send({ type: "encargo", ...o })), (txt) => (dlgThing.close(), toast(txt))));
  // Fase 6f: Cultivo ▾ y "Dejar vacío" en la tarjeta del bancal.
  thingBody.querySelectorAll<HTMLButtonElement>('[data-act="bancal"]').forEach((b) =>
    b.addEventListener("click", () => {
      const bc = t.bancal;
      if (!bc) return;
      feedback.emit("ui.tap", {});
      dlgThing.close();
      if (b.dataset.fallow !== undefined) {
        const fallow = b.dataset.fallow === "1";
        send({ type: "bancal", pos: bc.pos, crop: -1, fallow });
        toast(fallow ? "El bancal queda vacío: descansa hasta que lo vuelvas a sembrar." : "🌱 Lo vuelven a sembrar.");
      } else {
        send({ type: "bancal", pos: bc.pos, crop: Number(b.dataset.crop) });
        toast("🌱 Cultivo cambiado: entra en la próxima siembra.");
      }
    }),
  );
  // Ficha 15: ⊘ Aquí no, Permitir y ↺ Rehacer en la zona del plano.
  thingBody.querySelectorAll<HTMLButtonElement>('[data-act="plano"]').forEach((b) =>
    b.addEventListener("click", () => {
      const act = b.dataset.do as "noaqui" | "permitir" | "rehacer";
      const s = snap;
      if (!s) return;
      if (act === "rehacer" && b.dataset.ok !== "1") {
        b.dataset.ok = "1";
        b.textContent = "↺ ¿Seguro? Toca otra vez";
        return;
      }
      feedback.emit("ui.tap", {});
      dlgThing.close();
      send({ type: "plano", act, pos: (t.z * s.h + t.y) * s.w + t.x });
      toast(act === "noaqui" ? "⊘ Aquí no: el plano pone esa zona en otra parte." : act === "permitir" ? "El plano puede volver a usar esta parcela." : "↺ El plano se rehace con lo de hoy.");
    }),
  );
  // Enfermería E1: Quitar, No aquí, Así no, Sí y No sobre el rincón del curandero, una cama de curar o lo pedido.
  thingBody.querySelectorAll<HTMLButtonElement>('[data-act="enfermeria"]').forEach((b) =>
    b.addEventListener("click", () => {
      const s = snap;
      if (!s) return;
      feedback.emit("ui.tap", {});
      dlgThing.close();
      if (b.dataset.do === "mover") {
        // E5: el próximo toque en el mapa dice dónde (lo valida el núcleo: suelo libre).
        moverEnf = (t.z * s.h + t.y) * s.w + t.x;
        toast("↔ Toca dónde ponerlo.");
        return;
      }
      send({ type: "enfermeria", act: b.dataset.do as "quitar" | "noaqui" | "asino" | "si" | "no", pos: (t.z * s.h + t.y) * s.w + t.x });
    }),
  );
  // Fase 6a: No aquí sobre una obra sola, y Permitir en una zona "No aquí" (quitarla es 🗑 Demoler, arriba).
  thingBody.querySelectorAll<HTMLButtonElement>('[data-act="obra"]').forEach((b) =>
    b.addEventListener("click", () => {
      const act = b.dataset.do as "noaqui" | "permitir" | "si" | "no" | "mover" | "asino" | "solos" | "quitar";
      const s = snap;
      if (!s) return;
      const pos = (t.z * s.h + t.y) * s.w + t.x;
      feedback.emit("ui.tap", {});
      dlgThing.close();
      if (act === "mover" && t.obra?.cava) return cavaMover.empezar(pos, t.obra.moverTxt); // CAVA-02
      if (act === "mover") return setMoverObra(pos, t.obra?.moverTxt);
      send({ type: "obra", pos, act });
      // "Así no" y "Que lo hagan solos" los dice la barra (con el tipo de obra); no hace falta otro aviso.
      if (act === "asino" || act === "solos") return;
      toast(
        act === "noaqui"
            ? "⊘ Aquí no harán obras solas."
            : act === "si"
              ? "Sí: lo empiezan en un rato."
              : act === "no"
                ? "No: no lo harán."
                : act === "quitar"
                  ? "✕ Quitado: no cavarán ahí en un año."
                  : "Aquí pueden volver a hacer obras solas.",
      );
    }),
  );
  dlgThing.showModal();
  needsDraw = true;
}
/** Partida nueva o importada: se olvida la selección y las cartas vistas. */
function resetPeopleUi(): void {
  watch = new SnapshotWatcher(feel); // otra partida: nada de "llegadas" ni "muertes" por comparar con la anterior
  stoneWatch = new StoneWatcher(feel);
  fuelWarned = false;
  growthWarned = false;
  growthSeen = false;
  winterKey = "";
  if (thing) dlgThing.close();
  if (selected !== null) select(null);
  seenCards.clear();
  colonists = [];
  cards = [];
  readCards.clear();
  newDeaths.clear();
  knownDead.clear();
  seededDeaths = false;
  goalsDoneUnseen = [];
  slow = null;
}
let flashTarget: { x: number; y: number; until: number } | null = null;

// Lista de colonos
const dlgColonists = $<HTMLDialogElement>("dlg-colonists");
const listEl = $("colonist-list");
const pickColonist = (c: ColonistSummary) => {
  dlgColonists.close();
  setTool("select");
  select(c.agent);
  centerOn(c.agent);
};
/** Difuntos de la partida (REV3-03): los enterrados siguen en la lista, con un toque hacia su lápida. */
let graves: GraveSummary[] = [];
function drawColonistList(): void {
  const bodies = new Set(colonists.map((c) => c.person));
  P().renderColonistList(listEl, colonists, pickColonist, P().graveRows(graves.filter((g) => !bodies.has(g.person)), openGrave));
}
$("b-colonists").addEventListener("click", () => {
  if (!paneles.m) return conModulo(paneles, () => $("b-colonists").click());
  drawColonistList();
  send({ type: "query", what: "graves" });
  dlgColonists.showModal();
});

// Prioridades
const dlgPrio = $<HTMLDialogElement>("dlg-prio");
const prioEl = $("prio-table");
/** El orden de la tabla (por oficio) se fija al tocar el encabezado y dura hasta cambiarlo o cerrar. */
const prioOrden: PrioOrden = { skill: -1, orden: [] };
dlgPrio.addEventListener("close", () => {
  prioOrden.skill = -1;
  prioOrden.orden = [];
});
const drawPrio = () =>
  P().renderPriorities(
    prioEl,
    colonists,
    (c, skill, level) => send({ type: "priority", agent: c.agent, skill, level }),
    (c) => {
      dlgPrio.close();
      pickColonist(c);
    },
    prioOrden,
  );
// ------------------------------------------------------------------ fase 7b: el pueblo (src/client/pueblo-ui.ts)
const puebloBtn = $<HTMLButtonElement>("b-pueblo");
const dlgPueblo = $<HTMLDialogElement>("dlg-pueblo");
let puebloView: PuebloView | null = null;
/** Fase 6c-3, tajada 3: la tierra del valle (llega con el mensaje "pueblo"). */
let tierraView: TierraVista | undefined;
function onPueblo(m: Snapshot): void {
  const p = m.pueblo;
  puebloBtn.hidden = !p || !p.abre;
  if (!p) return;
  // Con más de una ciudad, el botón dice cuál miras (cortado para que quepa en 60 px).
  $("pueblo-label").textContent = p.n > 1 ? (p.nombre.length > 8 ? `${p.nombre.slice(0, 7)}…` : p.nombre) : "Pueblo";
  const badge = $("pueblo-badge");
  badge.hidden = p.n <= 1;
  badge.textContent = String(p.n);
}
function drawPueblo(): void {
  P().renderPueblo($("pueblo-body"), puebloView, {
    ir: (id) => {
      loadGate.begin();
      send({ type: "ciudad_ir", id });
    },
    fundar: (x, y) => {
      send({ type: "ciudad_exp", x, y });
      dlgPueblo.close();
    },
    orden: (cmd) => send({ type: "ciudad_orden", cmd }),
    tierra: (lado) => send({ type: "tierra", lado }),
  }, tierraView);
}
puebloBtn.addEventListener("click", () => {
  if (!paneles.m) return conModulo(paneles, () => puebloBtn.click());
  drawPueblo();
  dlgPueblo.showModal();
  send({ type: "pueblo" });
});

$("b-prio").addEventListener("click", () => {
  if (!paneles.m) return conModulo(paneles, () => $("b-prio").click());
  hintMoment("abrio_trabajo");
  drawPrio();
  dlgPrio.showModal();
});

document.querySelectorAll<HTMLDialogElement>("dialog.panel").forEach((d) => {
  d.querySelector(".close")?.addEventListener("click", () => d.close());
  d.addEventListener("click", (e) => e.target === d && d.close()); // tocar fuera cierra
});

// --- Pendientes (EXP-04): reemplaza a la alerta de crisis; la alerta de comida vive dentro de la cola ---
const pendingBtn = $<HTMLButtonElement>("pending");
const dlgPending = $<HTMLDialogElement>("dlg-pending");
const pendingListEl = $("pending-list");
let slow: SlowInfo | null = null;
/** Brillo de un día de juego sobre lo que se usó por primera vez (lo dibuja render.ts). */
let brillo: { x: number; y: number; z: number; until: number } | null = null;
let pending: PendingItem[] = [];
/**
 * Cartas informativas que el jugador abrió en esta sesión, mientras la orden "read_card" vuelve en una foto. Lo
 * que vale es la marca `read` de la carta: viene de la simulación y se guarda con la partida (AUD3-01).
 */
const readCards = new Set<number>();
/** Muertes que el jugador todavía no vio (se borran al abrir la ficha). */
const newDeaths = new Set<number>();
const knownDead = new Set<number>();
/** Encargos cumplidos sin ver (se borran al abrir la barra de encargos). */
let goalsDoneUnseen: string[] = [];
/** Cartas que se eligieron solas y todavía no se miraron (Pendientes "Se eligió solo"; como mucho DEFAULTS_KEEP). */
let defaultsUnseen: { title: string; option: string }[] = [];
const DEFAULTS_KEEP = 5;
/** Aviso de comida con histéresis (pending.ts): pausa una vez y otra solo si empeora. */
let foodWarned: FoodStage = 0;
let pendingKey = "";

function updatePending(): void {
  const alive = snap?.alive ?? 0;
  const food = snap?.stock.food ?? 0;
  const hungry = snap?.hungry ?? 0;
  const fw = foodWarning(foodWarned, food, alive, hungry);
  foodWarned = fw.warned;
  if (fw.warn && !userPaused && foodPauses(fw.warned, autoPause)) {
    setPaused(true);
    showPauseReason(fw.warned === 2 ? "Casi sin comida" : "Queda poca comida");
    feedback.emit("need.warning", { need: "queda poca comida" });
  } else if (fw.warn && fw.warned === 1 && (modeOf(autoPause) === "importante" || autoPause.bad)) {
    // "Solo lo importante": poca comida (menos de 3 días) se dice y queda en Pendientes, sin pausar.
    toast("Queda poca comida: mira Pendientes.");
    feedback.emit("need.warning", { need: "queda poca comida" });
  }
  pending = buildPending({
    cards, readCards, colonists, newDeaths, food, alive, hungry, slow, goalsDone: goalsDoneUnseen, saber: saberData, era: eraView, defaults: defaultsUnseen,
    day: snap ? Math.floor(snap.tick / TICKS_PER_DAY) : undefined, eraWeakDays: eraWeakDays(),
  });
  const key = pending.map((p) => `${p.key}:${p.text}`).join("|");
  if (key === pendingKey) return;
  pendingKey = key;
  renderPendingButton(pendingBtn, pending);
  if (dlgPending.open) renderPendingList(pendingListEl, pending, onPendingTap);
  if (pending.some((p) => p.key === "idle")) hintMoment("colono_ocioso");
  if (pending.some((p) => p.key.startsWith("u"))) hintMoment("excavacion_inalcanzable");
}
pendingBtn.addEventListener("click", () => {
  // Con un solo elemento, el toque va directo a donde se arregla.
  if (pending.length === 1) return onPendingTap(pending[0]);
  renderPendingList(pendingListEl, pending, onPendingTap);
  dlgPending.showModal();
});
function onPendingTap(it: PendingItem): void {
  dlgPending.close();
  const a = it.action;
  switch (a.kind) {
    case "card":
      openCardById(a.id);
      break;
    case "person": {
      const c = colonists.find((k) => k.agent === a.agent);
      if (c) pickColonist(c);
      break;
    }
    case "farm":
      setTool("farm");
      toast(`🌱 Pinta un huerto sobre suelo libre: cada casilla cuesta ${FARM_STONE} de piedra.`);
      break;
    case "level":
      closeDialogs();
      cam.cx = a.x + 0.5;
      cam.cy = a.y + 0.5;
      setZ(a.z);
      setTool("stair");
      toast("🪜 Marca una escalera hasta ese nivel para que lleguen.");
      needsDraw = true;
      break;
    case "work":
      $("b-prio").click();
      break;
    case "dig":
      closeDialogs();
      setTool("dig");
      toast("⛏ Arrastra sobre la roca para marcar qué excavar.");
      break;
    case "goals":
      setGoalsFolded(false);
      break;
    case "store":
      openStore();
      break;
    case "saber":
      openSaber(a.line);
      break;
    case "era":
      openEra();
      break;
    case "defaults":
      // Lo que se eligió solo, dicho de una vez; se puede leer entero en el registro del juego (Menú → 🧾).
      toast(defaultsUnseen.map((d) => `«${d.title}»: ${d.option}`).join(" · "));
      defaultsUnseen = [];
      updatePending();
      break;
    case "water_path":
      send({ type: "water_path" });
      feedback.emit("ui.tap", {});
      toast("⛏ Se marcó el camino más corto hasta el agua: mientras lo caven, nadie muere de sed.");
      break;
  }
}

let prioDirtyKey = "";
/** Las muertes que ya estaban al cargar no cuentan como nuevas. */
let seededDeaths = false;
function setColonists(list: ColonistSummary[]): void {
  colonists = list;
  if (dlgColonists.open) drawColonistList();
  // La tabla de prioridades solo se redibuja si cambió quién está, sus prioridades o sus niveles (para no pisar toques en curso; el orden fijado no cambia).
  const key = list.filter((c) => !c.dead).map((c) => `${c.agent}:${c.priorities.join("")}:${c.inBreak}:${c.levels?.join(",")}:${c.passion?.join("")}`).join("|");
  if (dlgPrio.open && paneles.m && key !== prioDirtyKey) drawPrio();
  prioDirtyKey = key;
  for (const c of list)
    if (c.dead && !knownDead.has(c.agent)) {
      knownDead.add(c.agent);
      if (seededDeaths) newDeaths.add(c.agent);
    }
  seededDeaths = true;
  if (list.some((c) => c.inBreak && !c.dead)) hintMoment("primera_crisis");
  if (newDeaths.size) hintMoment("primera_muerte");
  if (selected !== null && !list.some((c) => c.agent === selected)) select(null);
}

// Cartas de evento
const dlgCard = $<HTMLDialogElement>("dlg-card");
dlgCard.addEventListener("close", restoreSpeedAfterCard);
const cardsBtn = $<HTMLButtonElement>("b-cards");
const cardsBadge = $("cards-badge");
const cardBody = $("card-body");
/** Carta a la vista en el diálogo: no cambia de lugar aunque llegue otra más urgente mientras se lee. */
let shownCard: number | null = null;
function setCards(list: EventCard[]): void {
  const ordered = orderCards(list, readCards);
  const pin = dlgCard.open && shownCard !== null ? ordered.findIndex((c) => c.id === shownCard) : -1;
  if (pin > 0) ordered.unshift(...ordered.splice(pin, 1));
  cards = ordered;
  cardsBtn.hidden = list.length === 0;
  updateCardsBadge();
  const fresh = list.filter((c) => !seenCards.has(c.id));
  for (const c of fresh) seenCards.add(c.id);
  if (fresh.length) {
    hintMoment("primera_carta");
    if (fresh.some((c) => c.source?.startsWith("tradicion_"))) hintMoment("primer_relato");
    if (fresh.some((c) => (c as UICard).spirit || c.source?.startsWith("espiritu_"))) hintMoment("primera_senal");
    toast(`📜 ${fresh[fresh.length - 1].title}`);
    cardsBtn.classList.remove("pulse");
    void cardsBtn.offsetWidth; // reinicia la animación
    cardsBtn.classList.add("pulse");
  }
  if (dlgCard.open) showCard();
  updatePending();
}
/** Abre la carta `id` (la pone primera en la pila). */
function openCardById(id: number): void {
  const c = cards.find((k) => k.id === id);
  if (!c) return;
  cards = [c, ...cards.filter((k) => k.id !== id)];
  closeDialogs();
  showCard();
  dlgCard.showModal();
}
/** El número del botón de cartas: solo las que piden algo (con opciones o sin leer); las leídas siguen en la pila. */
function updateCardsBadge(): void {
  const n = unreadCardCount(cards, readCards);
  cardsBadge.textContent = String(n);
  cardsBadge.hidden = n === 0;
}
function showCard(): void {
  if (!paneles.m) return conModulo(paneles, () => showCard());
  const c = cards[0];
  if (!c) return dlgCard.close();
  shownCard = c.id;
  if (c.options.length === 0 && !cardRead(c, readCards)) {
    readCards.add(c.id);
    send({ type: "read_card", card: c.id }); // queda leída en la partida (sobrevive a cerrar la app)
    updateCardsBadge();
    queueMicrotask(updatePending);
  }
  const person = c.personId !== undefined ? colonists.find((k) => k.person === c.personId) : undefined;
  // REV3-03: si ya lo enterraron, "Ver ficha" abre su lápida (el registro de difuntos sigue teniéndolo).
  const gone = c.personId !== undefined && !person ? c.personId : null;
  if (gone !== null && !graves.some((g) => g.person === gone)) send({ type: "query", what: "graves" });
  const buriedName = gone !== null ? graves.find((g) => g.person === gone)?.name ?? (/^Murió /.test(c.title) ? c.title.replace(/^Murió /, "") : null) : null;
  const buried = buriedName !== null ? gone : null;
  // Fase 7c: la carta de trato (Damos / Recibimos, balanza y "¿Por qué este precio?").
  const trato = (c as UICard).trato;
  if (trato) {
    P().renderTrato(cardBody, c as UICard, trato, {
      choose: (option) => {
        send({ type: "choose", card: c.id, option });
        feedback.emit("ui.tap", {});
        if (option === 1) toast(trato.mudo ? "Dejamos lo nuestro junto a la piedra." : "🤝 Trato hecho.");
        shownCard = null;
        setCards(cards.filter((k) => k.id !== c.id));
        if (unreadCardCount(cards, readCards) > 0) showCard();
        else dlgCard.close();
      },
      otra: () => {
        feedback.emit("ui.tap", {});
        send({ type: "trato", act: "otra", card: c.id });
      },
      person: () => person && openPerson(person.person),
      world: (clan) => openWorldMap(clan),
    }, 0, cards.length, snap ? Math.floor((snap.tick - c.tick) / TICKS_PER_DAY) : 0);
    return;
  }
  P().renderCard(
    cardBody,
    c,
    0,
    cards.length,
    person ? person.name : buriedName,
    (option) => {
      send({ type: "choose", card: c.id, option });
      shownCard = null;
      setCards(cards.filter((k) => k.id !== c.id));
      // Fase 6a: "Mover" en la carta del rincón de tallado: el próximo toque en el mapa dice dónde.
      if ((c.source === "obras:tallado" || c.source === "obras:hoguera") && option === 1 && c.lugar !== undefined) {
        dlgCard.close();
        const d = (c as UICard).donde;
        if (d) {
          cam.cx = d.x + 0.5;
          cam.cy = d.y + 0.5;
          if (d.z !== viewZ) setZ(d.z);
        }
        setMoverObra(c.lugar, c.source === "obras:hoguera" ? PROPUESTA_HOGUERA.mover : PROPUESTA_TALLADO.mover);
        return;
      }
      // Sigue con la próxima solo si pide algo; las ya leídas quedan en la pila para releerlas con 📜.
      if (unreadCardCount(cards, readCards) > 0) showCard();
      else dlgCard.close();
    },
    () => {
      if (person) openPerson(person.person);
      else if (buried !== null) {
        dlgCard.close();
        openGrave(buried);
      }
    },
    snap ? Math.floor((snap.tick - c.tick) / TICKS_PER_DAY) : 0,
  );
}
cardsBtn.addEventListener("click", () => {
  if (!cards.length) return;
  showCard();
  dlgCard.showModal();
});

// --- Menú ---
const menu = $<HTMLDialogElement>("menu");
const showConfirm = (on: boolean) => {
  $("menu-main").hidden = on;
  $("menu-confirm").hidden = !on;
  $("menu-settings").hidden = true;
  $("menu-registro").hidden = true;
};
$("menu-btn").addEventListener("click", () => {
  showConfirm(false);
  menu.showModal();
});
$("m-new").addEventListener("click", () => showConfirm(true));
$("m-new-no").addEventListener("click", () => showConfirm(false));
$("m-new-yes").addEventListener("click", () => {
  menu.close();
  // MUNDO-01: la partida nueva empieza eligiendo el lugar. La actual sigue guardada hasta fundar (se puede volver).
  openWorldChoice(undefined, true);
});
$("m-export").addEventListener("click", () => {
  menu.close();
  send({ type: "save", tag: "export" });
});
$("m-import").addEventListener("click", async () => {
  menu.close();
  const data = await pickFile(".colonia,application/octet-stream");
  if (!data) return;
  // La partida actual sigue hasta que el worker confirme la carga ("loaded"); si falla, no se pierde nada.
  loadGate.begin();
  send({ type: "load", data, tag: "import" }, [data]);
});

const randomSeed = () => (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
/** Partida nueva. `world`: el lugar elegido en el mundo (sin él, la montaña templada de siempre). */
/** Fase 8: la dificultad de la última partida creada ("Nueva partida" la repite). */
let lastDif: DificultadId = "clasico";
function newGame(seed?: number, world?: WorldPick | null, dif = lastDif): void {
  lastDif = dif;
  chapterShown = false;
  chapterCaida = null;
  foodWarned = 0;
  slow = null;
  loadGate.clear();
  resetSaberEra();
  goalsDoneUnseen = [];
  defaultsUnseen = [];
  readCards.clear();
  newDeaths.clear();
  knownDead.clear();
  seededDeaths = false;
  pendingKey = "";
  centered = false;
  resetPeopleUi();
  viewZ = 0;
  userPaused = true;
  updatePauseUi();
  pendingIntro = "new";
  lastWorld = world ? { ...world, place: "" } : null;
  const sd = seed ?? randomSeed();
  registro.info("partida", `Partida nueva: semilla ${sd}${world ? `, mundo ${world.seed} en (${world.x}, ${world.y})` : ""}`);
  // La colonia que cae: las caídas guardadas de este mundo entran en su historia antes de la partida nueva.
  const go = () => send({ type: "new", seed: sd, world: world ?? undefined, dificultad: dif });
  if (world) void conCaidas(world.seed).then(go);
  else go();
}

// --- La colonia que cae (src/core/historia/caida.ts; pantalla en src/client/caida-ui.ts) ---
/** La caída que muestra la pantalla de fin (null: el fin de siempre, sin mundo). */
let chapterCaida: Caida | null = null;
/** Manda al worker las caídas guardadas del mundo `seed` (las de esta sesión primero, por si IndexedDB tarda). */
const caidasSesion = new Map<string, Caida>();
async function conCaidas(seed: number): Promise<void> {
  const guardadas = await caidasDe(seed).catch(() => [] as unknown[]);
  const ids = new Set(guardadas.map((c) => (c as Caida)?.id));
  const extra = [...caidasSesion.values()].filter((c) => c.mundo >>> 0 === seed >>> 0 && !ids.has(c.id));
  send({ type: "caida_mundo", seed: seed >>> 0, caidas: [...guardadas, ...extra] });
}
function onCaida(m: Extract<FromSim, { type: "caida" }>): void {
  const c = m.caida;
  if (!caidasSesion.has(c.id)) {
    caidasSesion.set(c.id, c);
    registro.info("partida", `Caída guardada para este mundo: ${c.nombre} (${c.frase}; ${c.piezas.length} piezas con nombre)`);
    void guardarCaida(c).catch((err) => registro.error("guardado", `No se pudo guardar la caída: ${err instanceof Error ? err.message : String(err)}`));
  }
  if (!m.fin) return;
  chapterCaida = c;
  if (!chapterDlg.open && snap) showChapterEnd(snap);
  else if (chapterDlg.open) renderChapterEnd(lastGraves);
}
$("m-dejar").addEventListener("click", () => {
  $("menu-main").hidden = true;
  $("menu-dejar").hidden = false;
  // (El texto vive en content/caida.ts, dejarPregunta; aquí repetido para no sumar ese módulo al primer cuadro.)
  const n = snap?.alive ?? 0;
  $("m-dejar-q").textContent = `¿Se van ${n === 1 ? "la única persona que queda" : `los ${n} que quedan`}? La colonia queda como ruina en el mundo y la partida termina.`;
});
$("m-dejar-no").addEventListener("click", () => {
  $("menu-dejar").hidden = true;
  $("menu-main").hidden = false;
});
$("m-dejar-yes").addEventListener("click", () => {
  $("menu-dejar").hidden = true;
  $("menu-main").hidden = false;
  menu.close();
  send({ type: "caida_dejar" });
});
$("menu-btn").addEventListener("click", () => ($("menu-dejar").hidden = true));

// --- Guardado automático y segundo plano ---
const autosave = () => send({ type: "save", tag: "auto" });
setInterval(() => !document.hidden && snap && autosave(), 30_000);
let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    registro.guardar();
    hiddenAt = Date.now();
    send({ type: "pause", paused: true });
    rememberSeen();
    if (snap) autosave();
  } else if (snap && Date.now() - hiddenAt > AWAY_MS && !summary.open) {
    // Volvió tras un rato: sigue en pausa y ve el resumen (EXP-01).
    setPaused(true);
    showIntro("resume", snap);
    hintMoment("vuelve_a_la_app");
  } else send({ type: "pause", paused: userPaused });
});
window.addEventListener("pagehide", () => {
  registro.guardar();
  if (snap) autosave();
  rememberSeen();
});

// --- Dibujo ---
function resize(): void {
  renderer.resize();
  const r = canvas.getBoundingClientRect();
  cam.vw = r.width;
  cam.vh = r.height;
  cam.tile = snapTile(cam.tile, renderer.dpr); // zoom entero: cada píxel del arte, igual de ancho
  needsDraw = true;
}
window.addEventListener("resize", resize);
resize();
let lastFrame = performance.now();
let lastAnimKey = -1;
let viewKey = "";
function frame(now: number): void {
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  feedback.update(dt);
  const fx = feedback.fx;
  const shaking = feedback.shake.x !== 0 || feedback.shake.y !== 0;
  // Anillo de selección, casillas de orden, crisis, efectos y sacudida: cada cuadro.
  if (cuartoTint && cuartoTintHasta && now > cuartoTintHasta && !dlgThing.open) {
    cuartoTint = null;
    cuartoTintHasta = 0;
    needsDraw = true;
  }
  const animated = (cuartoTintHasta > 0 && cuartoTint !== null) || selected !== null || orderMode || thing?.kind === "animal" || pending.some((p) => p.key.startsWith("b")) || (flashTarget !== null && flashTarget.until > now) || fx.busy || shaking;
  // Sprites (280 ms) y agua (350 ms): solo cuando cambia el cuadro de animación, para gastar poca batería.
  const animKey = cam.tile >= FAR_TILE && snap && (snap.agents.length || renderer.waterVisible || renderer.lifeVisible) ? Math.floor(now / 140) : -1;
  // Con la vista 3D, el 2D no dibuja (src/client/vista3d.ts).
  if (!vista3d.activa && (needsDraw || animated || animKey !== lastAnimKey)) {
    lastAnimKey = animKey;
    renderer.draw(cam, selection, {
      selected, orderMode, time: now, still: settings.reduceMotion(), shakeX: feedback.shake.x, shakeY: feedback.shake.y,
      animal: thing?.kind === "animal" ? thing.id : null, hearthTool: tool === "hearth",
      farmWater: tool === "farm" && farmWaterZ === viewZ ? farmWater : null,
      waterState: waterStateZ === viewZ ? waterState : null,
      aguaObj: aguaObjZ === viewZ ? aguaObj : null,
      pulidas: pulidasZ === viewZ ? pulidas : null,
      sociedad: sociedadZ === viewZ ? sociedadMk : null,
      plano: planoVisible && planoZ === viewZ ? planoMk : null,
      plots: plotsZ === viewZ ? plots : null,
      semillero: plotsZ === viewZ ? semillero : null,
      farmLens: tool === "farm",
      cuarto: cuartoTint && cuartoTint.z === viewZ ? cuartoTint : null,
      visitors: viewZ === 0 ? slow?.visitors : null,
      piedra: viewZ === 0 ? slow?.trato?.piedra ?? null : null,
      brillo,
    });
    fx.drawCanvas2D(renderer.ctx, viewZ, renderer.toScreen, cam.tile);
    if (flashTarget && flashTarget.until > now) drawFlash(flashTarget, now);
    needsDraw = false;
    const drawMs = performance.now() - now;
    if (drawMs > SLOW_DRAW_MS) slowDraw(drawMs);
  }
  // El oyente del sonido sigue a la cámara.
  const vk = `${cam.cx.toFixed(1)}|${cam.cy.toFixed(1)}|${cam.tile.toFixed(1)}|${viewZ}`;
  if (vk !== viewKey) {
    viewKey = vk;
    feedback.setView({ x: cam.cx, y: cam.cy, z: viewZ, halfW: cam.vw / 2 / cam.tile, halfH: cam.vh / 2 / cam.tile });
  }
  requestAnimationFrame(frame);
}
/** Un cuadro que tarda más que esto (ms de CPU en draw) se anota en el registro, espaciado. */
const SLOW_DRAW_MS = 50;
let slowDrawAt = 0;
let slowDrawQuiet = 0;
function slowDraw(ms: number): void {
  if (Date.now() - slowDrawAt < 30_000) {
    slowDrawQuiet++;
    return;
  }
  slowDrawAt = Date.now();
  registro.aviso("pantalla", `Cuadro lento: ${Math.round(ms)} ms (zoom ${cam.tile}, nivel ${viewZ}, ${snap ? snap.agents.length / AGENT_STRIDE : 0} enanos a la vista)${slowDrawQuiet ? `; ${slowDrawQuiet} más desde el anterior` : ""}`);
  slowDrawQuiet = 0;
}
/** Marca breve en la casilla de destino de un colono reclutado. */
function drawFlash(f: { x: number; y: number; until: number }, now: number): void {
  const ctx = renderer.ctx;
  const ts = cam.tile;
  const { x: px, y: py } = renderer.toScreen(f.x, f.y);
  ctx.globalAlpha = Math.max(0, (f.until - now) / 600);
  ctx.strokeStyle = "#d8574a";
  ctx.lineWidth = 3;
  ctx.strokeRect(px + 2, py + 2, ts - 4, ts - 4);
  ctx.globalAlpha = 1;
}
requestAnimationFrame(frame);

// --- Arranque ---
(async () => {
  localStorage.removeItem("colonia-enana:partida"); // guardado del prototipo anterior, incompatible
  persistStorage();
  let data: ArrayBuffer | undefined;
  try {
    data = await readSave();
  } catch (err) {
    console.warn("No se pudo leer la partida guardada", err);
    registro.error("guardado", `No se pudo leer la partida guardada: ${err instanceof Error ? err.message : String(err)}`);
  }
  registro.info("guardado", data ? `Partida guardada encontrada: ${Math.round(data.byteLength / 1024)} KB` : "No hay partida guardada: se elige lugar");
  if (data) {
    bootData = data.slice(0); // copia: si la carga falla, se respalda (la original viaja al worker)
    loadGate.begin();
    send({ type: "load", data, tag: "boot" }, [data]);
  } else openWorldChoice();
  refreshBackupButton();
  // Los paneles y el mapa del mundo se piden cuando el teléfono queda libre: al tocar ya están.
  precargarEnReposo([paneles, worldUi]);
})();
updatePauseUi();

// Para depurar desde la consola: juego() devuelve la última foto de la simulación y la cámara.
(window as unknown as { juego: () => unknown }).juego = () => ({ snapshot: snap, camera: { ...cam }, tool, viewZ, selected, colonists, cards, slow, paused: userPaused, eventos: recentFeel.slice(), sociedad: sociedadMk ? Array.from(sociedadMk) : null });

/**
 * Medición de dibujo desde la consola: medirDibujo(500) dibuja `frames` cuadros con `n` enanos falsos repartidos
 * en la vista y devuelve los ms por cuadro (media y p95). No toca la simulación.
 */
(window as unknown as { medirDibujo: (n?: number, frames?: number, manos?: boolean) => unknown }).medirDibujo = (n = 500, frames = 120, manos = true) => {
  if (!snap) return null;
  const real = snap;
  const ag = new Int16Array(n * AGENT_STRIDE);
  const hw = Math.ceil(cam.vw / cam.tile / 2), hh = Math.ceil(cam.vh / cam.tile / 2);
  for (let i = 0; i < n; i++) {
    const k = i * AGENT_STRIDE;
    ag[k] = Math.max(0, Math.min(real.w - 1, Math.floor(cam.cx - hw + ((i * 7919) % (2 * hw)))));
    ag[k + 1] = Math.max(0, Math.min(real.h - 1, Math.floor(cam.cy - hh + ((i * 104729) % (2 * hh)))));
    ag[k + 2] = i % 5; // actividades vivas
    ag[k + 3] = (i * 37) % 255; // hambre
    ag[k + 4] = 10000 + i;
    ag[k + 5] = i;
    ag[k + 6] = ((i * 13) % 200) - 100;
    ag[k + 7] = i % 17 === 0 ? 2 : i % 11 === 0 ? 1 : 0;
    // Fase 6e: con `manos`, cada enano lleva una mano (lo que cuesta de verdad: una fila más por mano usada). Fase 6g:
    // con tinte, brillo y mella mezclados (claves distintas, hasta el tope de filas por hoja).
    if (manos) ag[k + A_GEAR] = (1 + (i % 19)) | ((i % 9) << 6) | ((i % 3) << 10) | ((i % 4) << 12);
  }
  measuring = true;
  renderer.setSnapshot({ ...real, agents: ag, tiles: real.tiles.slice(), marks: real.marks.slice() });
  // Se mide dentro de requestAnimationFrame: CPU de draw() y tiempo entre cuadros.
  return new Promise((resolve) => {
    const cpu: number[] = [];
    const gaps: number[] = [];
    let prev = 0;
    const step = (now: number) => {
      if (prev) gaps.push(now - prev);
      prev = now;
      const a = performance.now();
      renderer.draw(cam, null, { selected: null, orderMode: false, time: now });
      cpu.push(performance.now() - a);
      if (cpu.length < frames) return requestAnimationFrame(step);
      measuring = false;
      if (snap) renderer.setSnapshot({ ...snap, tiles: snap.tiles.slice(), marks: snap.marks.slice() });
      needsDraw = true;
      const stat = (v: number[]) => {
        const s = [...v].sort((x, y) => x - y);
        return { media: +(s.reduce((x, y) => x + y, 0) / s.length).toFixed(2), p95: +s[Math.floor(s.length * 0.95)].toFixed(2) };
      };
      resolve({ enanos: n, cuadros: frames, tile: cam.tile, drawMs: stat(cpu), entreCuadrosMs: stat(gaps) });
    };
    requestAnimationFrame(step);
  });
};

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("./sw.js").catch((err) => console.warn("Service worker", err));
}


// --- Sesiones: carta de llegada y resumen al volver (EXP-01) ---
const summary = $<HTMLDialogElement>("dlg-summary");
const summaryBody = $("summary-body");
const summaryGo = $<HTMLButtonElement>("summary-go");
function showIntro(kind: "new" | "resume", s: Snapshot): void {
  pendingIntro = null;
  // Una partida guardada sin nadie vivo abre en su fin ("Lo que se contará"), no en el resumen al volver.
  if (kind === "resume" && s.alive === 0 && chapterDlg.open) return;
  const d = dateOf(s.tick);
  if (kind === "new") {
    const b = backupToShow;
    backupToShow = null;
    summaryBody.innerHTML =
      (b
        ? `<div class="backup-box">Tu partida anterior no se pudo abrir en esta versión del juego (${esc(b.reason)}). ` +
          `Quedó a salvo: puedes exportarla ahora o después desde el menú.<button id="backup-export">Exportar la partida anterior</button></div>`
        : "") +
      `<h2>Llegada a ${esc(s.world?.place || "la montaña")}</h2>` +
      `<p class="card-text">Es ${SEASONS[d.season]}. ${s.alive} enanos llegan con poca comida y muchas ganas de cavar.\n` +
      `Marca roca para excavar (⛏) y planta huertos (🌱) antes de que falte comida.</p>`;
    summaryGo.textContent = "Empezar";
    if (b) $("backup-export").addEventListener("click", () => exportBackup(b));
  } else {
    const away = lastSavedAt();
    const mins = away ? Math.round((Date.now() - away) / 60000) : null;
    const pend = cards
      .filter((c) => c.options.length > 0 || !cardRead(c, readCards))
      .slice(0, 2)
      .map((c) => `<li>📜 ${esc(c.title)}</li>`)
      .join("");
    const crisis = colonists.filter((c) => c.inBreak && !c.dead).map((c) => `<li>💢 ${esc(c.name)} está en crisis</li>`).join("");
    summaryBody.innerHTML =
      `<p class="card-meta">${mins !== null && mins >= 2 ? `Guardada hace ${mins < 120 ? `${mins} min` : `${Math.round(mins / 60)} h`}` : "Resumen al volver"}</p>` +
      `<h2>${esc(formatDate(s.tick))}</h2>` +
      `<p class="sum-stats">👥 ${s.alive} · 🍄 ${Math.floor(s.stock.food)} · 🪨 ${Math.floor(s.stock.stone)} · ✨ ${Math.floor(s.stock.ore)}</p>` +
      `<h4 id="sum-last-h">Lo último</h4><ul class="sum-list" id="sum-last">${s.log.slice(0, 3).map((l) => `<li>${esc(l)}</li>`).join("") || "<li>Nada nuevo.</li>"}</ul>` +
      // REV6-17: "Leer la crónica" siempre, aunque no haya hechos nuevos (abre el relato donde quedó el marcador).
      `<p class="sum-more"><button class="link" id="sum-read">📖 Leer la crónica</button></p>` +
      (pend || crisis ? `<h4>Pendiente</h4><ul class="sum-list">${crisis}${pend}</ul>` : "");
    summaryGo.textContent = "Seguir";
    $("sum-read").addEventListener("click", () => {
      summary.close(); // la partida sigue en pausa mientras se lee
      openCronica({ tab: "relato", atMark: true });
    });
    // Fase 6: lo más significativo desde la última vez que se vio la partida (selección del núcleo, REV6-05).
    const seen = lastSeenTick(s.seed);
    sendCronica({ type: "cronica", q: { seleccion: "resumen", limit: 3, ...(seen !== null ? { fromTick: seen + 1 } : {}) }, tag: "resumen" });
  }
  closeDialogs();
  summary.showModal();
}
summaryGo.addEventListener("click", () => {
  summary.close();
  setPaused(false);
  // Celular: la tira de los gestos (una vez por equipo) reemplaza a la pista de bienvenida de esa partida.
  if (tiraGestos(vista3d.pref !== "2d")) {
    const p = PISTAS.find((k) => k.id === "pista_bienvenida");
    if (p) hints.shown(p);
  }
  hintMoment("inicio");
});
summary.addEventListener("cancel", (e) => e.preventDefault()); // se cierra con el botón (y sigue la partida)

// --- Respaldo de una partida que no se pudo cargar (auditoría fase 2, P0 #3) ---
const backupBtn = $<HTMLButtonElement>("m-backup");
function exportBackup(b: Backup): void {
  downloadFile(b.data, `colonia-enana-respaldo-v${b.version}.colonia`);
}
function refreshBackupButton(): void {
  readBackup()
    .then((b) => {
      backupBtn.hidden = !b;
      if (b) backupBtn.textContent = `Exportar partida anterior (versión ${b.version})`;
    })
    .catch(() => (backupBtn.hidden = true));
}
backupBtn.addEventListener("click", async () => {
  const b = await readBackup().catch(() => undefined);
  if (b) exportBackup(b);
});
/** Respaldo que se anuncia en la próxima carta de llegada. */
let backupToShow: Backup | null = null;
function showBackupNotice(b: Backup): void {
  backupToShow = b;
}

// --- Ajustes: sonido, vibración, subtítulos y pausa automática ---
const AUTOPAUSE_KEY = "colonia-enana:pausa-auto";
function loadAutoPause(): AutoPauseSettings {
  try {
    return { ...DEFAULT_AUTOPAUSE, ...JSON.parse(localStorage.getItem(AUTOPAUSE_KEY) ?? "{}") };
  } catch {
    return { ...DEFAULT_AUTOPAUSE };
  }
}
let autoPause = loadAutoPause();
send({ type: "autopause", settings: autoPause });

/** Peleas, parte 6: los interruptores de las peleas en Sonido y avisos (`o-<ajuste>`). */
const PELEA_OPT = ["sonidosPelea", "vibraPelea", "temblor", "marcasGolpe", "peleas"] as const;
const muteBtn = $<HTMLButtonElement>("mute");
function renderSettings(): void {
  const st = settings.get();
  muteBtn.textContent = st.muted ? "🔇" : "🔊";
  muteBtn.setAttribute("aria-label", st.muted ? "Activar sonido" : "Silenciar");
  muteBtn.setAttribute("aria-pressed", String(st.muted));
  const setToggle = (id: string, on: boolean) => {
    const b = $<HTMLButtonElement>(id);
    b.setAttribute("aria-pressed", String(on));
    b.querySelector("b")!.textContent = on ? "Sí" : "No";
  };
  setToggle("o-muted", st.muted);
  setToggle("o-haptics", st.haptics);
  setToggle("o-captions", settings.captions());
  setToggle("o-motion", settings.reduceMotion());
  for (const k of PELEA_OPT) setToggle(`o-${k}`, k === "peleas" ? st.peleas === "cortas" : st[k]);
  $("o-pausa").innerHTML = pausaHtml(modeOf(autoPause));
  $("o-pausa-todo").hidden = modeOf(autoPause) !== "todo";
  setToggle("o-pause-bad", autoPause.bad);
  setToggle("o-pause-crisis", autoPause.crisis);
  setToggle("o-pause-all", autoPause.all);
  setToggle("o-pause-firsts", !!autoPause.firsts);
  $<HTMLInputElement>("o-music").value = String(Math.round(st.music * 100));
  $<HTMLInputElement>("o-sfx").value = String(Math.round(st.sfx * 100));
}
settings.subscribe(renderSettings);
muteBtn.addEventListener("click", () => settings.set({ muted: !settings.get().muted }));
$("o-muted").addEventListener("click", () => settings.set({ muted: !settings.get().muted }));
$("o-haptics").addEventListener("click", () => settings.set({ haptics: !settings.get().haptics }));
$("o-captions").addEventListener("click", () => settings.set({ captions: settings.captions() ? "off" : "on" }));
$("o-motion").addEventListener("click", () => settings.set({ reduceMotion: settings.reduceMotion() ? "off" : "on" }));
for (const k of PELEA_OPT) $(`o-${k}`).addEventListener("click", () => { const st = settings.get(); settings.set(k === "peleas" ? { peleas: st.peleas === "cortas" ? "completas" : "cortas" } : { [k]: !st[k] }); });
$<HTMLInputElement>("o-music").addEventListener("input", (e) => settings.set({ music: Number((e.target as HTMLInputElement).value) / 100 }));
$<HTMLInputElement>("o-sfx").addEventListener("input", (e) => settings.set({ sfx: Number((e.target as HTMLInputElement).value) / 100 }));
const setAutoPause = (patch: Partial<AutoPauseSettings>) => {
  autoPause = { ...autoPause, ...patch };
  try {
    localStorage.setItem(AUTOPAUSE_KEY, JSON.stringify(autoPause));
  } catch {
    /* vale para esta sesión */
  }
  send({ type: "autopause", settings: autoPause });
  renderSettings();
};
$("o-pause-bad").addEventListener("click", () => setAutoPause({ bad: !autoPause.bad }));
$("o-pause-crisis").addEventListener("click", () => setAutoPause({ crisis: !autoPause.crisis }));
$("o-pause-all").addEventListener("click", () => setAutoPause({ all: !autoPause.all }));
$("o-pause-firsts").addEventListener("click", () => setAutoPause({ firsts: !autoPause.firsts }));
// "¿Cuándo paran el juego?" en el panel de autonomía y en Sonido y avisos (los dos se dibujan con pausaHtml).
document.addEventListener("click", (e) => {
  const t = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-pausa-modo]");
  if (!t) return;
  const modo = t.dataset.pausaModo === "todo" ? "todo" : "importante";
  setAutoPause({ modo });
  if (dlgAutonomia.open) $("autonomia-body").innerHTML = autonomiaBody(obrasNivel < 0 ? 1 : obrasNivel);
  feedback.emit("ui.tap", {});
  const m = PAUSA_MODOS.find((k) => k.modo === modo)!;
  toast(`${m.nombre}: ${m.linea}`);
});
const showMenuView = (v: "main" | "confirm" | "settings" | "registro") => {
  $("menu-main").hidden = v !== "main";
  $("menu-confirm").hidden = v !== "confirm";
  $("menu-settings").hidden = v !== "settings";
  $("menu-registro").hidden = v !== "registro";
};
// Menú → 🧾 Registro: las últimas líneas a la vista, y el registro entero para copiar o descargar (.txt).
registro.contexto = () => ({
  Versión: APP_VERSION,
  Navegador: navigator.userAgent,
  Pantalla: `${innerWidth}×${innerHeight} a ${devicePixelRatio}x`,
  Partida: snap ? `semilla ${snap.seed}, ${formatDate(snap.tick)} (tick ${snap.tick}), ${snap.alive} vivos, ${snap.w}×${snap.h}, era ${eraView?.eraName ?? "—"}` : "ninguna abierta",
  Simulación: snap ? `${snap.simMs.toFixed(2)} ms por tick (media móvil), ${snap.ticksPerSecond} ticks/s${snap.paused ? ", en pausa" : ""}` : undefined,
});
$("m-registro").addEventListener("click", () => {
  const v = $("registro-vista");
  v.textContent = registro.ultimas(60).join("\n") || "Todavía no hay nada anotado.";
  showMenuView("registro");
  v.scrollTop = v.scrollHeight;
});
$("m-reg-back").addEventListener("click", () => showMenuView("main"));
$("m-reg-copy").addEventListener("click", async () => {
  const text = registro.texto();
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    // Sin permiso del portapapeles: se copia desde un cuadro de texto oculto.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
  }
  toast(ok ? `Registro copiado (${registro.cantidad} líneas): pégalo en el chat.` : "No se pudo copiar: usa Descargar registro.");
});
$("m-reg-down").addEventListener("click", () => {
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}_${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
  downloadText(registro.texto(), `colonia-enana-registro-${stamp}.txt`);
  toast("Registro descargado.");
});
$("m-settings").addEventListener("click", () => showMenuView("settings"));
$("m-settings-back").addEventListener("click", () => showMenuView("main"));
renderSettings();

// Subtítulos de los sonidos importantes (con el sonido apagado, o si se pidieron).
const captionEl = $("captions");
let captionTimer = 0;
feedback.onCaption((text) => {
  captionEl.textContent = text;
  captionEl.hidden = false;
  clearTimeout(captionTimer);
  captionTimer = window.setTimeout(() => (captionEl.hidden = true), 3500);
});

// Toque, sonido y vibración de cada botón (delegado: vale también para botones creados después).
document.addEventListener(
  "click",
  (e) => {
    const b = (e.target as HTMLElement | null)?.closest?.("button");
    if (!b || b.disabled) return;
    let t: FeedbackType = "ui.tap";
    if (b.id === "z-up" || b.id === "z-down") return; // el cambio de nivel suena al llegar la foto (ui.depth)
    if (b.id === "pause") return feedback.emit("ui.pause", { paused: !userPaused });
    if (b.id === "speed") return feedback.emit("ui.speed", { speed: SPEEDS[(speedIdx + 1) % SPEEDS.length] || 8 });
    if (b.dataset.tool) t = "ui.tool";
    else if (b.classList.contains("close") || b.id === "f-close" || b.id === "m-new-no" || b.id === "m-settings-back" || b.value === "close") t = "ui.back";
    else if (b.hasAttribute("aria-pressed")) t = "ui.toggle";
    feedback.emit(t, {});
  },
  true,
);


// --- Fin de un capítulo (REV2-05, mínimo de EXP-22): sin colonos vivos, no hay "game over" ---
let chapterShown = false;
const chapterDlg = $<HTMLDialogElement>("dlg-chapter");
function showChapterEnd(s: Snapshot): void {
  if (!paneles.m) return conModulo(paneles, () => showChapterEnd(s));
  chapterShown = true;
  chapterSnap = s;
  setPaused(true);
  chapterFacts = [];
  if (!chapterCaida) send({ type: "caida_pedir" });
  renderChapterEnd([]);
  // REV4-12: la lista de difuntos de toda la partida (llega por "graves" y vuelve a dibujar el resumen).
  send({ type: "query", what: "graves" });
  // Fase 6: lo más grande de la crónica, para contar "lo que se recordará" (llega por "cronica", tag "fin").
  // REV6-05: la fundación, lo más pesado del medio y lo que terminó la partida (la selección del núcleo).
  sendCronica({ type: "cronica", q: { seleccion: "fin", limit: 4 }, tag: "fin" });
  closeDialogs();
  chapterDlg.showModal();
}
let chapterSnap: Snapshot | null = null;
/** Los hechos más grandes de la partida, de la crónica (fase 6). */
let chapterFacts: HechoView[] = [];
let lastGraves: GraveSummary[] = [];
function renderChapterEnd(list: GraveSummary[]): void {
  lastGraves = list;
  const s = chapterSnap;
  if (!s) return;
  // La colonia que cae: con mundo, la pantalla de la caída (la cadena del último año y lo que queda).
  if (chapterCaida) {
    $("chapter-body").innerHTML = P().caidaHtml(chapterCaida) + `<button id="chapter-read" class="wide-btn rd-cta">📖 Leer la historia de la colonia</button>`;
    return;
  }
  const sum = P().chapterSummary(list, s.log);
  const top = sum.causes.slice(0, 3);
  const rest = sum.causes.slice(3).reduce((a, [, n]) => a + n, 0);
  const line = ([c, n]: [string, number]) => `<li>${n > 1 ? `${n} murieron` : "Murió uno"} de ${esc(c)}</li>`;
  $("chapter-body").innerHTML =
    `<p class="card-meta">${esc(formatDate(s.tick))}</p><h2>Fin de un capítulo</h2>` +
    `<p class="card-text">No queda nadie en la colonia. La montaña guarda lo que excavaron.</p>` +
    (top.length
      ? `<h4>Por qué</h4><ul class="sum-list">${top.map(line).join("")}${rest ? `<li>${rest > 1 ? `${rest} más` : "Uno más"} por otras causas</li>` : ""}</ul>`
      : "") +
    (chapterFacts.length
      ? `<h4>Lo que se contará</h4><ul class="sum-list">${P().resumenLineas(chapterFacts, 4).map((l) => `<li>${esc(l.replace(/^★ /, ""))}</li>`).join("")}</ul>`
      : `<h4>Crónica</h4><ul class="sum-list">${sum.chronicle.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`) +
    // Fase 6: el final ofrece leer la historia entera, desde el primer capítulo.
    `<button id="chapter-read" class="wide-btn rd-cta">📖 Leer la historia de la colonia</button>`;
}
$("chapter-body").addEventListener("click", (e) => {
  if ((e.target as HTMLElement).closest("#chapter-read")) openCronica({ tab: "relato", fromStart: true });
});
chapterDlg.addEventListener("cancel", (e) => e.preventDefault());
$("chapter-same").addEventListener("click", () => {
  chapterDlg.close();
  // Mismo mapa y mismo lugar del mundo: la semilla de la partida y la celda (MUNDO-01).
  newGame(snap?.seed, lastWorld ? { seed: lastWorld.seed, x: lastWorld.x, y: lastWorld.y } : null);
});
$("chapter-new").addEventListener("click", () => {
  chapterDlg.close();
  // Otro lugar del mismo mundo (o "Otro mundo" desde esa pantalla).
  openWorldChoice(lastWorld?.seed);
});


// --- Borde del HUD: la fecha puede ocupar una o dos líneas; lo de abajo se acomoda (CSS --hud-b) ---
const hudEl = $("hud");
const setHudBottom = () => document.documentElement.style.setProperty("--hud-b", `${Math.ceil(hudEl.getBoundingClientRect().bottom)}px`);
new ResizeObserver(setHudBottom).observe(hudEl);
window.addEventListener("resize", setHudBottom);
setHudBottom();

// --- Encargos (EXP-13): barra plegable con hasta 3 renglones; tocar uno abre su descripción y su pista ---
const goalsEl = $("goals");
const goalsHead = $<HTMLButtonElement>("goals-head");
const goalsList = $("goals-list");
const goalsCount = $("goals-count");
const dlgGoal = $<HTMLDialogElement>("dlg-goal");
const goalBody = $("goal-body");
const GOALS_FOLD_KEY = "colonia-enana:encargos-plegados";
let goals: GoalView[] = [];
let goalsKey = "";
let canDiscard = true;
let openGoal: string | null = null;
function setGoalsFolded(folded: boolean): void {
  goalsEl.classList.toggle("folded", folded);
  goalsHead.setAttribute("aria-expanded", String(!folded));
  try {
    localStorage.setItem(GOALS_FOLD_KEY, folded ? "1" : "0");
  } catch {
    /* vale para esta sesión */
  }
  if (!folded && goalsDoneUnseen.length) {
    goalsDoneUnseen = [];
    updatePending();
  }
}
// En el celular los Encargos empiezan plegados (2026-12-24): una fila de 44 px en vez de tres renglones sobre el mapa.
setGoalsFolded((localStorage.getItem(GOALS_FOLD_KEY) ?? (esMovil() ? "1" : "0")) === "1");
goalsHead.addEventListener("click", () => setGoalsFolded(!goalsEl.classList.contains("folded")));
function updateGoals(s: SlowInfo): void {
  goals = s.goals;
  canDiscard = s.canDiscard;
  goalsCount.textContent = goals.length ? String(goals.length) : "";
  goalsEl.hidden = !goals.length; // sin encargos no ocupa lugar
  const key = goals.map((g) => `${g.id}:${g.progreso}`).join("|");
  if (key !== goalsKey) {
    goalsKey = key;
    renderGoals(goalsList, goals, showGoal);
  }
  if (dlgGoal.open && openGoal) {
    const g = goals.find((k) => k.id === openGoal);
    if (g) showGoal(g, false);
    else dlgGoal.close();
  }
}
function showGoal(g: GoalView, open = true): void {
  openGoal = g.id;
  const pista = g.pista ? hints.get(g.pista) : null;
  renderGoalDetail(goalBody, g, pista, canDiscard);
  goalBody.querySelector('[data-act="discard"]')?.addEventListener("click", () => {
    send({ type: "discard_goal", goal: g.id });
    dlgGoal.close();
    toast("Encargo descartado. La colonia pensará en otro.");
  });
  goalBody.querySelector('[data-act="show"]')?.addEventListener("click", () => {
    dlgGoal.close();
    if (pista) showTip(pista, true);
  });
  if (open) {
    closeDialogs();
    dlgGoal.showModal();
  }
}
dlgGoal.addEventListener("close", () => (openGoal = null));
function onGoalsDone(list: NonNullable<Snapshot["goalsDone"]>): void {
  // REV4-12: con la colonia muerta no se celebra nada (el núcleo todavía puede marcar un encargo "cumplido" con 0 bocas).
  if (snap && snap.alive === 0) return;
  for (const g of list) {
    toast(`${g.clase === "hito" ? "⭐ Hito" : "🎯 Encargo cumplido"}: ${g.titulo}`);
    if (g.clase === "encargo") goalsDoneUnseen.push(g.titulo);
  }
  // Destello en la barra (EXP-26, versión mínima): el momento de alegría se ve donde está el encargo.
  if (!settings.reduceMotion()) {
    goalsEl.classList.remove("flash");
    void goalsEl.offsetWidth;
    goalsEl.classList.add("flash");
  }
  if (!goalsEl.classList.contains("folded")) goalsDoneUnseen = [];
  hintMoment("primer_encargo_cumplido");
}

// --- Pistas contextuales (EXP-06): una burbuja a la vez junto a su ancla, ≥ 40 s entre pistas ---
const hints = new HintEngine(PISTAS);
const tipEl = $("tip");
const tipText = $("tip-text");
let tipPista: Pista | null = null;
let tipTarget: HTMLElement | null = null;
let tipTimer = 0;
/** Celular: si el botón está en la columna plegada, la pista apunta al botón que la despliega. */
const lat = (id: string) => () => {
  const el = $(id);
  return el && !el.hidden && !el.getBoundingClientRect().width ? $("b-lateral") : el;
};
const ANCHOR: Record<Ancla, () => HTMLElement | null> = {
  herramienta_excavar: () => document.querySelector('#tools [data-tool="dig"]'),
  herramienta_escalera: () => buildBtn, // la escalera vive en 🔨 Construir → Roca
  herramienta_huerto: () => buildBtn,
  herramienta_construir: () => buildBtn,
  almacen: () => $("hud-left"),
  herramienta_cancelar: () => document.querySelector('#tools [data-tool="cancel"]'),
  boton_nivel: () => $("z-down"),
  boton_velocidad: () => $("speed"),
  boton_pausa: () => $("pause"),
  boton_colonos: lat("b-colonists"),
  boton_trabajo: lat("b-prio"),
  boton_cartas: () => $("b-cards"),
  pendientes: () => $("pending"),
  encargos: () => goalsEl,
  hud_comida: () => $("s-food"),
  hud_piedra: () => $("s-stone"),
  ficha: () => $("sheet"),
  menu: () => $("menu-btn"),
  boton_saber: lat("b-saber"),
  indicador_era: lat("b-era"),
  mapa: () => null,
};
function hintMoment(m: Momento): void {
  hints.moment(m, performance.now());
}
/** Hay algo abierto que la burbuja no debe tapar ni interrumpir. */
const tipBlocked = () => !!document.querySelector("dialog[open]") || orderMode || document.body.classList.contains("tira-gestos-on");
function showTip(p: Pista, forced = false): void {
  hideTip(false);
  tipPista = p;
  if (!forced) hints.shown(p);
  tipText.textContent = p.texto;
  tipEl.hidden = false;
  const vis = (el: HTMLElement | null) => !!el && !el.hidden && el.getBoundingClientRect().width > 0;
  const target = p.ancla ? ANCHOR[p.ancla]() : null;
  tipTarget = vis(target) ? target : null;
  tipTarget?.classList.add("tip-target");
  placeTip();
  clearTimeout(tipTimer);
  tipTimer = window.setTimeout(() => hideTip(true), 20_000);
}
function placeTip(): void {
  if (tipEl.hidden) return;
  const W = window.innerWidth, H = window.innerHeight;
  tipEl.style.width = "";
  let tw = tipEl.offsetWidth, th = tipEl.offsetHeight;
  tipEl.classList.remove("above", "below", "noarrow");
  let left: number, top: number;
  if (tipTarget) {
    const r = tipTarget.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    left = Math.max(8, Math.min(W - tw - 8, cx - tw / 2));
    if (r.top + r.height / 2 > H / 2) {
      top = r.top - th - 12;
      tipEl.classList.add("above");
    } else {
      top = r.bottom + 12;
      tipEl.classList.add("below");
    }
    tipEl.style.setProperty("--ax", `${Math.max(16, Math.min(tw - 16, cx - left))}px`);
  } else {
    // Sin ancla visible (el mapa): centrada, en el tercio de abajo, para no tapar a la colonia (que va al centro).
    left = (W - tw) / 2;
    top = H * 0.68 - th / 2;
    tipEl.classList.add("noarrow");
    // Con la ficha abierta, la burbuja va al espacio libre del mapa: a su izquierda si la hoja está al costado
    // (apaisado) o por encima si sube desde abajo (vertical). Así no queda tapada (reverificación fase 2, P2).
    const sh = $("sheet");
    if (!sh.hidden) {
      const r = sh.getBoundingClientRect();
      const tools = $("tools").getBoundingClientRect();
      if (r.left > W / 3) {
        const x0 = tools.right < W / 3 && tools.height > H / 2 ? tools.right : 0;
        const room = r.left - x0 - 16;
        if (room < tw && room >= 200) {
          // Angosta la burbuja para que entre entera entre las herramientas y la hoja.
          tipEl.style.width = `${Math.floor(room)}px`;
          tw = tipEl.offsetWidth;
          th = tipEl.offsetHeight;
          top = H * 0.68 - th / 2;
        }
        left = Math.max(x0 + 8, Math.min(r.left - tw - 8, (x0 + r.left - tw) / 2));
        top = Math.min(top, H - th - 8);
      } else top = Math.min(top, r.top - th - 12);
    }
  }
  tipEl.style.left = `${Math.round(left)}px`;
  tipEl.style.top = `${Math.round(Math.max(8, top))}px`;
}
function hideTip(done: boolean): void {
  if (tipEl.hidden) return;
  tipEl.hidden = true;
  tipTarget?.classList.remove("tip-target");
  tipTarget = null;
  clearTimeout(tipTimer);
  if (done) hints.closed(performance.now());
  tipPista = null;
}
$("tip-ok").addEventListener("click", () => hideTip(true));
tipEl.addEventListener("click", (e) => e.target === tipEl || e.target === tipText ? hideTip(true) : undefined);
$("tip-mute").addEventListener("click", () => {
  if (tipPista) hints.mute(tipPista, performance.now());
  hideTip(false);
  toast("Listo: no volverán pistas de ese tema. Puedes reactivarlas en Menú → Guía.");
});
window.addEventListener("resize", placeTip);
// La ficha se abre, se cierra y cambia de alto: la burbuja sin ancla se reubica para no quedar debajo.
new ResizeObserver(() => placeTip()).observe($("sheet"));
let lastSeason = -1;
function onSnapshotHints(m: Snapshot): void {
  if (m.seed !== undefined) hints.setGame(m.seed, m.tick);
  const season = Math.floor(m.tick / (1200 * 15));
  if (lastSeason >= 0 && season !== lastSeason) hintMoment("cambio_estacion");
  lastSeason = season;
  if (m.events?.some((e) => e.type === "dig" && e.ore)) hintMoment("primer_mineral");
  // Una carta abierta tapa la burbuja: se esconde (sin contar como vista cerrada) y vuelve a salir después.
  if (!tipEl.hidden && tipBlocked() && tipPista) {
    const p = tipPista;
    hideTip(false);
    hints.requeue(p);
  }
  if (!m.slow || !tipEl.hidden) return;
  const p = hints.pick(slow?.metrics ?? null, performance.now(), tipBlocked() || booting || !!pendingIntro);
  if (p) showTip(p);
}

// --- Menú: crónica (EXP-18), camino de la era (EXP-19) y guía de pistas (EXP-06) ---
const dlgInfo = $<HTMLDialogElement>("dlg-info");
const infoBody = $("info-body");
type InfoKind = "hitos" | "guide" | "tradition" | "pantheon" | "grave" | "sociedad";
let infoKind: InfoKind | null = null;
const INFO_TITLE: Record<InfoKind, string> = { hitos: "Hitos", guide: "Guía", tradition: "Tradición", pantheon: "Espíritus", grave: "Lápida", sociedad: "Quién habla" };
dlgInfo.addEventListener("close", () => (infoKind = null));
/** Redibuja sin perder el desplazamiento ni los relatos abiertos (Tradición y Espíritus se refrescan solos). */
function keepScroll(draw: () => void): void {
  const top = infoBody.scrollTop;
  const open = new Set(Array.from(infoBody.querySelectorAll<HTMLElement>("details[open][data-sid]")).map((d) => d.dataset.sid));
  draw();
  infoBody.querySelectorAll<HTMLDetailsElement>("details[data-sid]").forEach((d) => (d.open = open.has(d.dataset.sid)));
  infoBody.scrollTop = top;
}
// Tradición y Espíritus abiertos se piden de nuevo cada 3 s (cambian despacio; no viajan en la foto).
setInterval(() => {
  if (dlgInfo.open && (infoKind === "tradition" || infoKind === "pantheon" || infoKind === "sociedad")) send({ type: "query", what: infoKind });
}, 3000);
/** Difunto de la lápida abierta (las respuestas de otra lápida no la pisan). */
let gravePerson = -1;
/**
 * Lápida de un difunto (REV3-03): desde la lista, Familia, la crónica u otra lápida. Fase 6: debajo, su biografía.
 * La crónica y el fin de la partida quedan abiertos debajo: al cerrar la lápida se vuelve a ellos.
 */
function openGrave(person: number): void {
  if (!paneles.m) return conModulo(paneles, () => openGrave(person));
  document.querySelectorAll<HTMLDialogElement>("dialog[open]").forEach((d) => d !== dlgInfo && d !== dlgCronica && d !== chapterDlg && d.close());
  infoKind = "grave";
  gravePerson = person;
  $("info-title").textContent = INFO_TITLE.grave;
  infoBody.innerHTML = `<div id="grave-main"><p class="empty">Cargando…</p></div><h4 class="bio-h">Su vida</h4><div id="grave-bio"><p class="empty">Cargando su historia…</p></div>`;
  // Con la crónica de ejemplo, la persona no es de la partida en curso: solo su vida (sin lápida del juego).
  if (!DEMO_CRONICA) send({ type: "query", what: "grave", person });
  sendCronica({ type: "biografia", person });
  if (dlgInfo.open) dlgInfo.close(); // vuelve a abrirse arriba de todo
  dlgInfo.showModal();
  infoBody.scrollTop = 0;
}
// En una lápida: un difunto abre su lápida; un pariente vivo, su ficha; las referencias de su vida, lo suyo.
infoBody.addEventListener("click", (e) => {
  if (infoKind !== "grave") return;
  const ref = P().refFromTap(infoBody, e); // REV6-12: área de 44 px, la más cercana
  if (ref) return onRefTap(ref);
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-grave],[data-agent],[data-ref],[data-bio-registro]");
  if (!t) return;
  if (t.dataset.ref !== undefined || t.dataset.bioRegistro !== undefined) return onRefTap(t);
  if (t.dataset.grave !== undefined) return openGrave(Number(t.dataset.grave));
  const agent = Number(t.dataset.agent);
  dlgInfo.close();
  setTool("select");
  select(agent);
  centerOn(agent);
});
function openInfo(kind: Exclude<InfoKind, "grave">): void {
  if (!paneles.m) return conModulo(paneles, () => openInfo(kind));
  menu.close();
  infoKind = kind;
  $("info-title").textContent = INFO_TITLE[kind];
  infoBody.innerHTML = `<p class="empty">Cargando…</p>`;
  if (kind === "guide") {
    renderGuide(infoBody, hints.seenList(), hints.mutedCount, GUIA_FIJA);
    $("guide-unmute")?.addEventListener("click", () => {
      hints.unmuteAll();
      renderGuide(infoBody, hints.seenList(), 0, GUIA_FIJA);
      toast("Las pistas silenciadas vuelven a salir.");
    });
  } else send({ type: "query", what: kind });
  dlgInfo.showModal();
}
$("m-chronicle").addEventListener("click", () => {
  menu.close();
  openCronica();
});
$("m-hitos").addEventListener("click", () => openInfo("hitos"));
$("m-guide").addEventListener("click", () => openInfo("guide"));
$("m-tradition").addEventListener("click", () => openInfo("tradition"));
$("m-pantheon").addEventListener("click", () => openInfo("pantheon"));
$("m-sociedad").addEventListener("click", () => openInfo("sociedad"));
// Fase 7: en "Quién habla", un nombre abre la ficha de esa persona.
infoBody.addEventListener("click", (e) => {
  if (infoKind !== "sociedad") return;
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-agent]");
  if (!t) return;
  const agent = Number(t.dataset.agent);
  dlgInfo.close();
  setTool("select");
  select(agent);
  centerOn(agent);
});


// --- Fase 3: animales, hogueras y almacén (F3-CAZA-01/02, F3-FUEGO-01/02/03) ---
let stoneWatch = new StoneWatcher(feel);
const colonistPosByName = (name: string) => {
  const c = colonists.find((k) => k.name === name);
  return c ? { x: c.x, y: c.y, z: c.z } : null;
};
const dlgThing = $<HTMLDialogElement>("dlg-thing");
const thingBody = $("thing-body");
const dlgStore = $<HTMLDialogElement>("dlg-store");
const storeBody = $("store-body");
/** Lo que muestra la tarjeta abierta: un animal (por ranura) o una hoguera (casilla del nivel visible). */
let thing:
  | { kind: "animal"; id: number; species: number }
  | { kind: "hearth"; x: number; y: number; z: number }
  | { kind: "tile"; x: number; y: number; z: number }
  | { kind: "cavern"; z: number }
  | null = null;
let thingKey = "";
dlgThing.addEventListener("close", () => {
  thing = null;
  thingKey = "";
  if (cuartoTint) cuartoTintHasta = performance.now() + CUARTO_TINT_MS;
  needsDraw = true;
});

function openAnimal(a: AnimalAt): void {
  if (!paneles.m) return conModulo(paneles, () => openAnimal(a));
  closeDialogs();
  if (selected !== null) select(null);
  thing = { kind: "animal", id: a.id, species: a.species };
  thingKey = "";
  refreshThing();
  dlgThing.showModal();
  needsDraw = true;
}
function openHearth(x: number, y: number): void {
  if (!paneles.m) return conModulo(paneles, () => openHearth(x, y));
  closeDialogs();
  thing = { kind: "hearth", x, y, z: viewZ };
  thingKey = "";
  hearthExtra = "";
  cuartoTint = null;
  cuartoTintHasta = 0;
  hearthAsked = { x, y, z: viewZ };
  send({ type: "query", what: "tile", x, y, z: viewZ });
  refreshThing();
  dlgThing.showModal();
}
/** Redibuja la tarjeta solo si cambió lo que muestra (para no pisar un toque en curso). */
function refreshThing(): void {
  if (!thing || !snap || !paneles.m) return;
  const st = slow?.stone ?? null;
  if (thing.kind === "tile" || thing.kind === "cavern") return; // tarjetas fijas: se arman al abrirlas
  if (thing.kind === "animal") {
    const th = thing;
    const a = viewZ === snap.z ? animalsOf(snap).find((k) => k.id === th.id && k.species === th.species) ?? null : null;
    const pol = st?.policy[th.species] ?? 0;
    const cria = criaturasUltima?.crianza?.find((c) => c.id === th.id); // 8e (C2)
    const key = `a${th.id}|${a ? a.flags : "x"}|${pol}|${cria ? JSON.stringify(cria) : ""}|${crianzaClave(th.id)}`;
    if (key === thingKey) return;
    thingKey = key;
    P().renderAnimalCard(thingBody, a, th.species, pol, {
      hunt: (on) => {
        send({ type: "hunt", animal: th.id, on });
        feedback.emit(on ? "designate" : "designate.cancel", a ? { x: a.x, y: a.y, z: viewZ } : {});
        toast(on ? "🎯 Marcado: irá a cazarlo quien tenga Combate." : "Ya no se caza ese animal.");
        thingKey = "";
      },
      policy: (level) => setPolicy(th.species, level),
    });
    if (th.species >= SP_CRIATURA0) criaturaEnTarjeta(th.species, a); // 8e (C6): lo que se sabe, vínculos y "¿Por qué?"
    if (cria && a) crianzaEnTarjeta(th.id); // 8e (C2): Criar / Soltar
    crianzaMasEnTarjeta(th.id, th.species, a); // 8e (C2, vista): dueño, hambre, doma, Armar velario y la galería de la brasilla
  } else {
    const th = thing;
    const h = snap.z === th.z ? hearthAt(snap, th.x, th.y) : null;
    if (!h) {
      dlgThing.close();
      return;
    }
    const sabe = slow?.saberVe?.brasa ?? false;
    const key = `h${th.x},${th.y}|${h.lit}|${h.dozing}|${h.vela}|${sabe}|${st?.fuel ?? "-"}`;
    if (key === thingKey) return;
    thingKey = key;
    P().renderHearthCard(thingBody, h.lit, st ? st.fuel : null, () => {
      // Menú 🔨: la hoguera se demuele (la desarma un colono y vuelve la mitad de su piedra).
      dlgThing.close();
      pedirConstruir("demoler", { x0: th.x, y0: th.y, x1: th.x, y1: th.y, z: th.z });
    }, {
      // Fase 6e, brasa dormida: luz o leña, en esta hoguera o en todas.
      sabe, dozing: h.dozing, vela: h.vela,
      onSet: (luz, todas) => {
        send({ type: "brasa", pos: (th.z * snap!.h + th.y) * snap!.w + th.x, luz, todas });
        feel("ui.toggle", { on: luz });
        toast(luz ? (todas ? "🔥 Todas las hogueras alumbran toda la noche." : "🔥 Esta hoguera alumbra toda la noche.") : todas ? "🌙 De noche, todas duermen con la brasa tapada." : "🌙 De noche, esta hoguera duerme con la brasa tapada.");
      },
    });
    if (hearthExtra) thingBody.insertAdjacentHTML("beforeend", hearthExtra);
  }
}
function setPolicy(species: number, level: number): void {
  send({ type: "hunt_species", species, level });
  // Se refleja al momento (la foto lenta lo confirma después).
  if (slow?.stone) slow.stone.policy[species] = level;
  thingKey = "";
  refreshThing();
  if (dlgStore.open) drawStore();
}

/** Herramienta 🔥: un toque en suelo libre arma una hoguera (o abre la tarjeta si ya hay una). */
function placeHearth(x: number, y: number, inside: boolean): void {
  if (!snap || !inside) return;
  const i = y * snap.w + x;
  if (hearthAt(snap, x, y)) return openHearth(x, y);
  const deny = (reason: string) => {
    feedback.emit("ui.denied", { x, y, z: viewZ, reason });
    toast(reason);
  };
  if (snap.tiles[i] !== Tile.Open || snap.marks[i]) return deny("La hoguera va sobre suelo libre, sin marcas.");
  if (snap.stock.stone < HEARTH_STONE) {
    hintMoment("huerto_sin_piedra");
    return deny(`Una hoguera necesita ${HEARTH_STONE} de piedra 🪨.`);
  }
  send({ type: "hearth", x, y, z: viewZ });
  feedback.emit("build.done", { x, y, z: viewZ });
  if (hearthRisk(snap, x, y)) toast("🔥 Ojo: quedó pegada a hongos o a un huerto y las chispas pueden prenderlos.");
}

function drawStore(): void {
  if (!snap) return;
  // Fase 6e: para cuántos días alcanza la comida, en número con "Muescas de cuenta" y en palabras sin ella.
  const w = slow?.winter;
  const cuenta = slow?.saberVe?.cuenta ?? true;
  const eat = w ? w.mouths - w.farmsNow : 0;
  const foodDays = w && w.mouths > 0 ? { days: eat > 0 ? snap.stock.food / eat : Infinity, cuenta } : null;
  P().renderStore(storeBody, { food: snap.stock.food, stone: snap.stock.stone, ore: snap.stock.ore, alive: snap.alive, stone2: slow?.stone, foodDays }, setPolicy);
  // Invierno y familias (F3-VIDA-03 y la cuenta del invierno) van justo después de las reservas.
  const helada = slow?.saberVe?.lunas && slow.cold ? heladaEnDias(snap.tick, slow.cold, TICKS_PER_DAY, DAYS_PER_SEASON) : undefined;
  const life = P().lifeStoreHtml(slow?.winter, slow?.growth, dateOf(snap.tick).season, slow?.cold?.[3] ?? true, cuenta, helada);
  if (life) {
    const anchor = storeBody.querySelector("ul.store");
    if (anchor) anchor.insertAdjacentHTML("afterend", `<div class="store-life">${life}</div>`);
    else storeBody.insertAdjacentHTML("afterbegin", life);
  }
  const place = P().placeStoreHtml(slow?.place, slow?.climate, slow?.mined, slow?.pressure);
  if (place) storeBody.insertAdjacentHTML("beforeend", `<div class="store-place">${place}</div>`);
  const danger = P().dangerStoreHtml(slow?.danger);
  if (danger) storeBody.insertAdjacentHTML("beforeend", `<div class="store-place">${danger}</div>`);
  // Fase 7c: lo apartado para tratar, por qué la reserva y la lista Nunca.
  const trato = P().tratoStoreHtml(slow?.trato);
  if (trato) {
    storeBody.insertAdjacentHTML("beforeend", `<div class="store-place">${trato}</div>`);
    P().bindTratoStore(storeBody, slow?.trato, (cat, on, titulo) => {
      feedback.emit("ui.tap", {});
      send({ type: "trato", act: "nunca", cat, on });
      toast(on ? NUNCA.puesto(titulo) : NUNCA.quitado(titulo));
    });
  }
  // Fase 6g, tramo 3: la pestaña "Hecho a mano" (familias, calidades, reserva, piezas con nombre y oficios).
  const hecho = P().hechoStoreHtml(slow?.hecho);
  if (hecho) {
    storeBody.insertAdjacentHTML("beforeend", hecho);
    P().bindHechoStore(storeBody, (fam, nivel) => {
      feedback.emit("ui.tap", {});
      send({ type: "reserva", fam, nivel });
    });
  }
}
let storeKey = "";
function openStore(): void {
  if (!paneles.m) return conModulo(paneles, () => openStore());
  closeDialogs();
  storeKey = "";
  drawStore();
  dlgStore.showModal();
}
const hudLeft = $("hud-left");
hudLeft.addEventListener("click", () => {
  feedback.emit("ui.tap", {});
  openStore();
});
hudLeft.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && openStore());

/** Aviso de combustible con histéresis: una vez al apagarse por falta, y otra solo tras juntar 4 o más. */
let fuelWarned = false;
const FUEL_REARM = 4;
let seenFierce = false;
function onStoneSnapshot(m: Snapshot): void {
  if (thing) refreshThing();
  const st = m.slow?.stone;
  if (dlgStore.open && m.slow) {
    const k = JSON.stringify([Math.floor(m.stock.food), Math.floor(m.stock.stone), Math.floor(m.stock.ore), st, m.slow.winter, m.slow.growth, m.slow.mined, m.slow.pressure, m.slow.danger, m.slow.trato?.reservas, m.slow.hecho]);
    if (k !== storeKey) {
      storeKey = k;
      drawStore();
    }
  }
  // Pistas de la fase 3 (F3-FUEGO-03).
  const animals = animalsOf(m);
  if (animals.some((a) => a.flags & FA_DANGEROUS)) {
    if (!seenFierce) hintMoment("fiera_a_la_vista");
    seenFierce = true;
  } else if (animals.length) hintMoment("animal_a_la_vista");
  if (m.hearths?.length) hintMoment("primera_hoguera");
  // Fase 4: lo que el lugar aprieta (el almacén dice cuánto y por qué).
  const pr = m.slow?.pressure;
  if (pr && pr.farmsDry > 0 && pr.dryFarmPct < 100) hintMoment("huerto_seco");
  if (pr && pr.spoilPerDay >= 3) hintMoment("comida_se_pudre");
  if (!st) return;
  if (st.hide + st.bone + st.tools + st.toolsInUse + st.cooked > 0) hintMoment("almacen_nuevo");
  // MAPA-04: "hace frío" cuando hiela en este lugar (en la tundra también en otoño; en la selva, nunca).
  const season = dateOf(m.tick).season;
  const cold = m.slow?.cold?.[season] ?? slow?.cold?.[season] ?? season === 3;
  if (cold && st.hearthsLit === 0 && st.coldLevels > 0) hintMoment("invierno_sin_hoguera");
  const out = st.hearths > 0 && st.hearthsLit < st.hearths && st.fuel === 0;
  if (out && !fuelWarned) {
    fuelWarned = true;
    hintMoment("hoguera_sin_combustible");
    toast("🔥 Las hogueras se apagan: falta combustible. Con un huerto 🌱 juntan tallos secos; excavar tierra u hongos también da.");
  } else if (fuelWarned && (st.fuel >= FUEL_REARM || st.hearths === 0)) fuelWarned = false;
}

// --- Fase 3: vida (F3-VIDA-03/04) e invierno junto a la comida ---
const winterEl = $("s-winter");
let winterKey = "";
/** Aviso de crecimiento frenado con histéresis: una vez al frenarse, y otra solo tras volver a haber lugar y comida. */
let growthWarned = false;
function onLifeSnapshot(m: Snapshot): void {
  if (m.events?.some((e) => e.type === "birth")) hintMoment("primer_nacimiento");
  for (const e of m.events ?? []) if (e.type === "default_choice") defaultsUnseen = [...defaultsUnseen, { title: e.title, option: e.option }].slice(-DEFAULTS_KEEP);
  if (!m.slow) return;
  const season = dateOf(m.tick).season;
  const chip = winterChip(m.slow.winter, season, m.slow.saberVe?.cuenta ?? true, m.slow.cold?.[3] ?? true);
  const k = chip ? `${chip.text}|${chip.warn}` : "";
  if (k !== winterKey) {
    winterKey = k;
    winterEl.hidden = !chip;
    if (chip) {
      winterEl.textContent = chip.text;
      winterEl.classList.toggle("warn", chip.warn);
      winterEl.title = chip.label;
      $("hud-left").setAttribute("aria-label", `Almacén: toca para ver todo lo guardado. ${chip.label}.`);
      hintMoment("cuenta_invierno");
    }
  }
  // Solo al pasar de "crece" a "frenado" (no al cargar): el almacén muestra la causa siempre.
  const g = m.slow.growth;
  if (!g) return;
  if (g.reason && !growthWarned) {
    growthWarned = true;
    if (growthSeen && g.alive > 0) toast(`👶 Crecimiento frenado: ${g.reason}`);
  } else if (growthWarned && !g.reason && g.space >= 100 && g.food >= 50) growthWarned = false;
  growthSeen = true;
}
let growthSeen = false;

// --- Fase 4: lo hondo (MAPA-05) y el frío del lugar (MAPA-04) ---
const FINDS_KEY = "colonia-enana:hallazgos";
/** Hallazgos ya mostrados en la partida (por semilla): la carta de la caverna sale una vez. Es del jugador, como las pistas. */
let finds: { seed: number; ids: string[] } = (() => {
  try {
    const o = JSON.parse(localStorage.getItem(FINDS_KEY) ?? "null") as { seed: number; ids: string[] } | null;
    return o && Array.isArray(o.ids) ? o : { seed: -1, ids: [] };
  } catch {
    return { seed: -1, ids: [] };
  }
})();
function findSeen(seed: number, id: string): boolean {
  if (finds.seed !== seed) finds = { seed, ids: [] };
  return finds.ids.includes(id);
}
function markFind(id: string): void {
  if (!finds.ids.includes(id)) finds.ids.push(id);
  try {
    localStorage.setItem(FINDS_KEY, JSON.stringify(finds));
  } catch {
    /* vale para esta sesión */
  }
}
let deepSeed = -1;
function onDeepSnapshot(m: Snapshot): void {
  const sl = m.slow;
  if (!sl || m.seed === undefined) return;
  // En la tundra el otoño ya hiela: una pista el primer día que pasa (la línea del registro la pone el núcleo).
  const season = dateOf(m.tick).season;
  if (season === 2 && sl.cold?.[2]) hintMoment("otono_helado");
  const d = sl.deep;
  if (!d) return;
  // El acuífero: al llegar al nivel de arriba de la roca empapada (o mirarlo con alguien ya bajo tierra).
  if (d.aquiferZ > 0 && d.reachedZ >= 1 && d.reachedZ >= d.aquiferZ - 1) hintMoment("acuifero");
  // La primera caverna abierta: su carta, cuando no hay otra cosa abierta. La primera foto lenta de una partida llega
  // antes que "loaded" (y que su resumen): se espera a la siguiente para no abrirla debajo del resumen.
  const first = deepSeed !== m.seed;
  deepSeed = m.seed;
  if (!first && d.cavernsOpen.length && !findSeen(m.seed, "caverna") && !booting && !pendingIntro && !document.querySelector("dialog[open]") && worldMode === null) {
    const z = d.cavernsOpen[0];
    markFind("caverna");
    openCavern(z);
  }
}
function openCavern(z: number): void {
  if (!paneles.m) return conModulo(paneles, () => openCavern(z));
  closeDialogs();
  thing = { kind: "cavern", z };
  thingKey = "";
  thingBody.innerHTML = P().cavernCardHtml(z);
  thingBody.querySelector('[data-act="go"]')?.addEventListener("click", () => {
    dlgThing.close();
    setZ(z);
  });
  thingBody.querySelector('[data-act="ok"]')?.addEventListener("click", () => dlgThing.close());
  dlgThing.showModal();
  feedback.emit("ui.tap", {});
}


// --- Mundo (fase 4): elegir dónde fundar (MUNDO-01) y el mapa del mundo en la partida (MUNDO-02) ---
// El mundo se genera en el worker y llega como vista compacta (WorldMsg). Tocar o deslizar el dedo sobre el mapa
// elige la celda; la tarjeta de abajo dice qué significa fundar ahí. Decisión en docs/decisiones.md.
const worldScreen = $("world-screen");
const worldBox = $("w-map-box");
const worldCard = $("w-card");
const worldSugs = $("w-sugs");
const worldFound = $<HTMLButtonElement>("w-found");
const worldStatus = $("w-status");
let worldMap: WorldMap | null = null; // llega con world-ui (import()); mientras, "Generando el mundo…"
let worldMode: "choose" | "game" | null = null;
/** Lugar de la partida en curso (llega con las fotos): "Otra colonia en esta montaña" lo reutiliza. */
let lastWorld: Snapshot["world"] = null;
let wSugs: (SiteSuggestion & { eval: SiteEval })[] = [];
let wSel: { x: number; y: number } | null = null;
let wEval: SiteEval | null = null;
let wAspect: string | null = null;
let wFocus: number | null = null;
/** Fase 8a: "Lo que pasó antes" abierta ("pagina") o la ficha de una ruina (su id); null = la lista de siempre. */
let wHist: "pagina" | number | null = null;
const historiaUi = perezoso(() => import("./client/historia-ui"));
/** Fase 8d: el largo del pasado elegido y "Antes de llegar" de la celda elegida (src/client/figuras-ui.ts, con import()). */
let wLargo: "corta" | "media" | "larga" = "media";
let wAntes: Extract<FromSim, { type: "antes" }> | null = null;
const figurasUi = perezoso(() => import("./client/figuras-ui"));
let wGame: { colony: SiteEval | null; members: ClanMembers; tick: number } = { colony: null, members: {}, tick: 0 };
let wWasPaused = true;
let wCanBack = false;
/** Fase 8: la dificultad elegida en la pantalla de elegir lugar. */
let wDif: DificultadId = "clasico";

function showWorld(mode: "choose" | "game", back: boolean): void {
  worldMode = mode;
  wCanBack = back;
  closeDialogs();
  hideTip(false);
  worldScreen.hidden = false;
  $("w-close").hidden = !back;
  $("w-reroll").hidden = mode === "game";
  $("w-title").textContent = mode === "choose" ? "Elige dónde fundar" : "El mundo";
  $("w-foot").hidden = mode === "game";
  worldSugs.innerHTML = "";
  worldCard.innerHTML = "";
  worldStatus.hidden = false;
  worldStatus.textContent = mode === "choose" ? "Generando el mundo…" : "Cargando el mapa…";
  if (worldMap) {
    worldMap.view = null;
    worldMap.canvas.style.visibility = "hidden";
  }
  void worldUi.cargar().catch(() => undefined);
  wSel = null;
  wEval = null;
  wAspect = null;
  worldFound.disabled = true;
  worldFound.textContent = "Fundar aquí";
}

/** Pantalla de elegir lugar. `back`: hay una partida a la que se puede volver sin fundar. */
function openWorldChoice(seed?: number, back = false): void {
  if (snap && back && !worldMode) {
    wWasPaused = userPaused;
    setPaused(true);
  }
  showWorld("choose", back && !!snap);
  const sd = seed ?? randomSeed();
  // La colonia que cae: las caídas de este mundo, para el mapa, lo de antes y la partida nueva.
  void conCaidas(sd).then(() => send({ type: "world", seed: sd }));
}

/** Menú → Mundo: el mapa con la colonia, los clanes y las visitas. `focusClan` resalta un clan y abre su ficha. */
function openWorldMap(focusClan: number | null = null): void {
  if (!snap) return;
  if (!worldMode) wWasPaused = userPaused;
  setPaused(true);
  showWorld("game", true);
  wFocus = focusClan;
  wHist = null;
  send({ type: "query", what: "world" });
}

function closeWorld(): void {
  worldScreen.hidden = true;
  worldMode = null;
  if (snap) setPaused(wWasPaused);
}

function onWorld(m: WorldMsg): void {
  if (m.purpose !== worldMode) return;
  if (!worldMap) {
    // El mapa del mundo se carga con import(): llega mientras el worker genera el mundo.
    conModulo(worldUi, (w) => {
      worldMap ??= new w.WorldMap($<HTMLCanvasElement>("w-map"));
      onWorld(m);
    }, () => (worldStatus.textContent = "No se pudo cargar el mapa (sin conexión). Prueba de nuevo."));
    return;
  }
  worldStatus.hidden = true;
  if (!m.view) {
    worldCard.innerHTML = `<p class="hint">Esta partida empezó antes de que hubiera mundo: su montaña no tiene mapa ni vecinos.</p>`;
    return;
  }
  worldMap.setView(m.view);
  worldMap.canvas.style.visibility = "";
  if (m.purpose === "choose") {
    wSugs = m.suggestions;
    worldSugs.innerHTML = wSugs
      .map((g, i) => `<button data-sug="${i}" aria-label="Sugerencia ${i + 1}: ${esc(g.label)}"><b>${i + 1}</b><span>${esc(g.label)}</span></button>`)
      .join("");
    $("w-dif").innerHTML = worldUi.m!.dificultadHtml(wDif);
    renderLargo(); // fase 8d
    // La primera sugerencia ya elegida: de abrir el juego a fundar alcanza con un toque.
    if (wSugs.length) pickCell(wSugs[0].x, wSugs[0].y);
  } else {
    wGame = { colony: m.colony ?? null, members: m.members ?? {}, tick: m.tick ?? 0 };
    wSel = null;
    renderWorldGame();
  }
  layoutWorld();
}

function layoutWorld(): void {
  if (!worldMode || !worldMap?.view) return;
  const r = worldBox.getBoundingClientRect();
  worldMap.fit(r.width - 12, r.height - 12);
  drawWorld();
}

function drawWorld(): void {
  if (!worldMode || !worldMap) return;
  const ruina = typeof wHist === "number" ? worldMap.view?.historia?.ruinas.find((r) => r.id === wHist) : undefined;
  worldMap.draw({ mode: worldMode, selected: wSel, suggestions: worldMode === "choose" ? wSugs : [], focusClan: wFocus, focusCell: ruina ?? null });
}

/** Elige una celda al elegir lugar: la evaluación de una sugerencia ya está; la de otra celda la pide al worker. */
function pickCell(x: number, y: number): void {
  if (wSel && wSel.x === x && wSel.y === y) return;
  wSel = { x, y };
  pedirAntes(); // fase 8d
  const sug = wSugs.find((g) => g.x === x && g.y === y);
  if (sug) onSiteEval(sug.eval);
  else send({ type: "site", x, y });
  worldSugs.querySelectorAll<HTMLButtonElement>("[data-sug]").forEach((b) => b.classList.toggle("on", wSugs[Number(b.dataset.sug)] === sug));
  drawWorld();
}

function onSiteEval(ev: SiteEval): void {
  if (worldMode !== "choose" || !wSel || ev.x !== wSel.x || ev.y !== wSel.y) return;
  wEval = ev;
  renderSiteCard();
}

function renderSiteCard(): void {
  if (!wEval) return;
  const sug = wSugs.findIndex((g) => g.x === wEval!.x && g.y === wEval!.y);
  const antes = wAntes && wAntes.x === wEval.x && wAntes.y === wEval.y && wAntes.largo === wLargo ? wAntes.resumen : null;
  worldCard.innerHTML = worldUi.m!.siteCardHtml(wEval, sug >= 0 ? `${sug + 1} · ${wSugs[sug].label}` : null, wAspect) + (figurasUi.m ? figurasUi.m.antesHtml(antes) : "");
  worldFound.disabled = !wEval.canSettle;
  worldFound.textContent = wEval.canSettle ? "Fundar aquí" : (wEval.reason ?? "No se puede fundar aquí");
}

function renderWorldGame(): void {
  const v = worldMap?.view;
  if (!v || !worldUi.m) return;
  const { clanCardHtml, worldGameHtml } = worldUi.m;
  const c = wFocus !== null ? v.clans.find((k) => k.id === wFocus) : undefined;
  let html = "";
  if (wSel && !c) {
    // Celda tocada sin clan: dónde queda y a cuántos días.
    const i = wSel.y * v.w + wSel.x;
    const region = v.regions.find((r) => r.id === v.region[i]);
    const dist = v.colony ? Math.max(Math.abs(v.colony.x - wSel.x), Math.abs(v.colony.y - wSel.y)) : -1;
    html += `<p class="asp-note">📍 ${esc(region?.name ?? "Tierras sin nombre")}${dist > 0 ? ` · a ${dist === 1 ? "1 día" : `${dist} días`} de la colonia` : dist === 0 ? " · tu colonia" : ""}</p>`;
  }
  html += c ? clanCardHtml(c, wGame.members[c.id] ?? [], v.historia ? (v.historia.recuerdan?.[c.id] ?? []) : undefined) + worldUi.m.campanaClanHtml(v, c.id) : worldGameHtml(v, wGame.colony, wGame.members, wGame.tick);
  // Fase 8a: la página de la historia previa o la ficha de una ruina (se cargan con import()).
  if (wHist !== null && v.historia && !c) {
    if (!historiaUi.m) return conModulo(historiaUi, () => renderWorldGame());
    const ruina = typeof wHist === "number" ? v.historia.ruinas.find((r) => r.id === wHist) : undefined;
    html = ruina ? historiaUi.m.ruinaHtml(ruina) : historiaUi.m.historiaPaginaHtml(v.historia);
  }
  worldCard.innerHTML = html;
  worldCard.scrollTop = 0;
  drawWorld();
}

// Tocar y deslizar sobre el mapa: al elegir lugar, la selección sigue al dedo (celdas chicas, pulgar grande).
let wDown = false;
let wMoved = 0;
let wStart = { x: 0, y: 0 };
function worldPointer(e: PointerEvent, final: boolean): void {
  const v = worldMap?.view;
  const wm = worldMap;
  if (!v || !worldMode || !wm) return;
  if (worldMode === "choose") {
    // Cerca del círculo de una sugerencia, se toma la sugerencia.
    const rCells = (11 * wm.dpr) / wm.cell;
    const sug = wSugs.find((g) => wm.distanceTo(e.clientX, e.clientY, g.x, g.y) <= rCells);
    const c = sug ?? wm.cellAt(e.clientX, e.clientY);
    if (c) pickCell(c.x, c.y);
    return;
  }
  if (!final || wMoved > 12) return;
  const c = wm.cellAt(e.clientX, e.clientY);
  if (!c) return;
  const near = (x: number, y: number) => wm.distanceTo(e.clientX, e.clientY, x, y) <= Math.max(1.6, (14 * wm.dpr) / wm.cell);
  const clan = v.clans.filter((k) => near(k.x, k.y)).sort((a, b) => wm.distanceTo(e.clientX, e.clientY, a.x, a.y) - wm.distanceTo(e.clientX, e.clientY, b.x, b.y))[0];
  // Fase 8a: una ruina sabida bajo el dedo abre su ficha.
  const ruina = !clan ? v.historia?.ruinas.find((r) => near(r.x, r.y)) : undefined;
  wHist = ruina ? ruina.id : null;
  if (ruina) {
    wFocus = null;
    wSel = null;
  } else if (clan) {
    wFocus = clan.id;
    wSel = null;
  } else {
    wFocus = null;
    wSel = v.colony && near(v.colony.x, v.colony.y) ? null : c;
  }
  feedback.emit("ui.tap", {});
  renderWorldGame();
}
worldBox.addEventListener("pointerdown", (e) => {
  wDown = true;
  wMoved = 0;
  wStart = { x: e.clientX, y: e.clientY };
  worldBox.setPointerCapture(e.pointerId);
  if (worldMode === "choose") worldPointer(e, false);
});
worldBox.addEventListener("pointermove", (e) => {
  if (!wDown) return;
  wMoved = Math.max(wMoved, Math.hypot(e.clientX - wStart.x, e.clientY - wStart.y));
  if (worldMode === "choose") worldPointer(e, false);
});
worldBox.addEventListener("pointerup", (e) => {
  if (!wDown) return;
  wDown = false;
  worldPointer(e, true);
});
worldBox.addEventListener("pointercancel", () => (wDown = false));

worldSugs.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-sug]");
  const g = b ? wSugs[Number(b.dataset.sug)] : undefined;
  if (g) pickCell(g.x, g.y);
});
worldCard.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  const asp = t.closest<HTMLElement>("[data-asp]");
  if (asp) {
    wAspect = wAspect === asp.dataset.asp ? null : asp.dataset.asp!;
    renderSiteCard();
    return;
  }
  // Fase 7c, tramo 2: "Ir a tratar" manda la carta de la caravana propia; se cierra el mundo para verla.
  const ir = t.closest<HTMLButtonElement>("[data-tratar]");
  if (ir) {
    if (!ir.disabled) send({ type: "trato", act: "ir", clan: Number(ir.dataset.tratar) });
    closeWorld();
    return;
  }
  // Fase 9, tramo 9d: "Marchar contra ellos" (sale la carta de quiénes van) y el peaje de guerra.
  const mar = t.closest<HTMLButtonElement>("[data-marchar]");
  if (mar) {
    const objetivo = mar.dataset.objetivo as "cobrar" | "escarmentar" | "liberar";
    if (!mar.disabled) send({ type: "campana", act: "marchar", clan: Number(mar.dataset.marchar), objetivo });
    closeWorld();
    return;
  }
  const pj = t.closest<HTMLButtonElement>("[data-peaje]");
  if (pj) {
    send({ type: "campana", act: "peaje", on: pj.dataset.peaje === "1" });
    return;
  }
  // Fase 8a: "Lo que pasó antes" y la ficha de una ruina.
  const hist = t.closest<HTMLElement>("[data-historia],[data-ruina]");
  if (hist) {
    wHist = hist.dataset.ruina !== undefined ? Number(hist.dataset.ruina) : "pagina";
    wFocus = null;
    wSel = null;
    renderWorldGame();
    return;
  }
  const clan = t.closest<HTMLElement>("[data-clan]");
  if (clan) {
    wFocus = Number(clan.dataset.clan);
    wSel = null;
    renderWorldGame();
    return;
  }
  if (t.closest("#w-back")) {
    wFocus = null;
    wHist = null;
    renderWorldGame();
  }
});
worldFound.addEventListener("click", async () => {
  const v = worldMap?.view;
  if (worldMode !== "choose" || !v || !wEval?.canSettle) return;
  const pick: WorldPick = { seed: v.seed, x: wEval.x, y: wEval.y, ...(wLargo !== "media" ? { largo: wLargo } : {}) };
  worldScreen.hidden = true;
  worldMode = null;
  await clearSave().catch(() => undefined);
  newGame(undefined, pick, wDif);
});
$("w-reroll").addEventListener("click", () => openWorldChoice(undefined, wCanBack));
$("w-dif").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-dif]");
  if (!b || !worldUi.m) return;
  wDif = b.dataset.dif as DificultadId;
  $("w-dif").innerHTML = worldUi.m.dificultadHtml(wDif);
});
// Fase 8d (V8D-4 y V8D-5): el largo del pasado y lo de antes en la tarjeta del lugar.
function renderLargo(): void {
  conModulo(figurasUi, (f) => ($("w-largo").innerHTML = worldMode === "choose" ? f.largoHtml(wLargo) : ""));
}
function pedirAntes(): void {
  if (worldMode !== "choose" || !wSel) return;
  send({ type: "antes", x: wSel.x, y: wSel.y, largo: wLargo });
}
function onAntes(m: Extract<FromSim, { type: "antes" }>): void {
  if (worldMode !== "choose" || !wSel || m.x !== wSel.x || m.y !== wSel.y || m.largo !== wLargo) return;
  wAntes = m;
  conModulo(figurasUi, () => renderSiteCard());
}
$("w-largo").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-largo]");
  if (!b) return;
  wLargo = b.dataset.largo as typeof wLargo;
  renderLargo();
  pedirAntes();
  renderSiteCard();
});
$("w-close").addEventListener("click", closeWorld);
$("m-world").addEventListener("click", () => {
  menu.close();
  openWorldMap();
});
// "Ver en el mapa" desde una carta de visita o la ficha de un migrante (MUNDO-03): abre el mundo con su clan resaltado.
document.addEventListener("click", (e) => {
  const t = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-world-clan]");
  if (t) openWorldMap(Number(t.dataset.worldClan));
});
window.addEventListener("resize", () => worldMode && layoutWorld());
new ResizeObserver(() => worldMode && layoutWorld()).observe(worldBox);


// Las demos (`?demo=…`) salen del bundle principal: un solo cargador con import() (src/client/demos.ts). `?demo=saber`
// y `?demo=cronica` siguen aquí abajo porque se meten en el flujo de los datos (sus datos de ejemplo ya van aparte).
const DEMO_PEDIDA = new URLSearchParams(location.search).get("demo");
if (DEMO_PEDIDA)
  void import("./client/demos").then((d) =>
    d.instalarDemos(DEMO_PEDIDA, {
      send,
      snap: () => snap,
      cam,
      goTile,
      verTarjeta: (x, y, z) => {
        tileAsked = { x, y, z };
        send({ type: "query", what: "tile", x, y, z });
      },
      verEnano: (a) => {
        const c = colonists.find((k) => k.agent === a);
        if (c) openPerson(c.person);
      },
      cargaCiudad: () => loadGate.begin(),
      verMundo: () => openWorldMap(),
    }),
  );

// --- Fase 5: saber, medidores y era (src/client/saber-ui.ts, eras-ui.ts; decisión "Interfaz de la fase 5") ---
/** `?demo=saber`: datos de ejemplo (saber-fixtures.ts) para revisar la pantalla sin jugar; en la consola, demoEra(fase, {near, low, era}). */
const DEMO = new URLSearchParams(location.search).get("demo") === "saber";
if (DEMO)
  void import("./client/saber-fixtures").then((f) => {
    fixtures = f;
    // Cambia la era de ejemplo desde la consola para ver avisos y la carta especial.
    (window as unknown as { demoEra: (phase?: 0 | 1 | 2, o?: Parameters<Fixtures["demoEra"]>[1]) => void }).demoEra = (phase = 0, o = {}) => {
      setEra(f.demoEra(phase, o));
      updatePending();
    };
    // Una crisis de la transición con lo que pesa cada opción (REV5-07): demoCrisis(0..5) o demoCrisis("era_crisis_fuego").
    (window as unknown as { demoCrisis: (k?: number | string) => void }).demoCrisis = (k = 0) => {
      const id = typeof k === "number" ? f.DEMO_CRISES[k] : k;
      const c = id && eraView ? f.demoCrisisCard(id, eraView.meters, snap?.tick ?? 0) : null;
      if (!c) return;
      setCards([c, ...cards.filter((x) => x.id !== c.id)]);
      openCardById(c.id);
    };
    // Paso de era con sentido (2026-12-24): la carta "¿Nos asentamos?" con sus formas.
    (window as unknown as { demoPasoCard: () => void }).demoPasoCard = () => {
      const c = f.demoPasoCard(snap?.tick ?? 0);
      setCards([c, ...cards.filter((x) => x.id !== c.id)]);
      openCardById(c.id);
    };
  });
let saberData: SaberData | null = null;
let eraView: EraView | null = null;
/** La primera vista de la partida no avisa nada (al cargar no "empieza" una era). */
let eraPrimed = false;
let saberPrimed = false;
/** Líneas de indagación ya vistas en el panel, por partida (localStorage): las nuevas llevan "✦ Nueva". */
let seenLines = new Set<string>();
let seenSeed = -1;
/** Las nuevas mientras el panel está abierto (se marcan vistas al abrirlo, pero la marca dura hasta cerrarlo). */
let showNew = new Set<string>();
/** Fase 6e, tajada 3: tick de la novedad más nueva que el jugador ya vio (y el de la vez anterior, para marcar ✦). */
let novVisto = -1;
let novVistoAntes = -1;
const SEEN_KEY = (seed: number) => `colonia-enana:lineas-vistas:${seed}`;
function loadSeen(seed: number): void {
  if (seed === seenSeed) return;
  seenSeed = seed;
  try {
    seenLines = new Set(JSON.parse(localStorage.getItem(SEEN_KEY(seed)) ?? "[]") as string[]);
  } catch {
    seenLines = new Set();
  }
}
function markLinesSeen(): void {
  if (!saberData) return;
  for (const l of saberData.lines) seenLines.add(l.id);
  try {
    localStorage.setItem(SEEN_KEY(seenSeed), JSON.stringify([...seenLines].slice(-60)));
  } catch {
    /* sin almacenamiento: solo en memoria */
  }
}
const eraBtn = $<HTMLButtonElement>("b-era");
const saberBtn = $<HTMLButtonElement>("b-saber");
const saberBadgeEl = $("saber-badge");
const dlgSaber = $<HTMLDialogElement>("dlg-saber");
const saberBody = $("saber-body");
const dlgEra = $<HTMLDialogElement>("dlg-era");
const eraBody = $("era-body");
const dlgMoment = $<HTMLDialogElement>("dlg-era-moment");

function resetSaberEra(): void {
  brillo = null; // fase 6e: el brillo y la tira de la partida anterior
  momentoEl.hidden = true;
  saberData = null;
  eraView = null;
  eraPrimed = false;
  saberPrimed = false;
  weakSince = null;
  saberMode = { kind: "list" };
  seenSeed = -1;
  novVisto = -1;
  novVistoAntes = -1;
  eraBtn.hidden = true;
  saberBtn.hidden = true;
}

function onSaberEra(m: Snapshot): void {
  if (DEMO) {
    // La demostración no se mezcla con el núcleo: solo los datos de ejemplo.
    delete m.saber;
    delete m.era;
    if (m.slow && !saberPrimed && fixtures) {
      m.saber = structuredClone(fixtures.DEMO_SABER);
      m.era = fixtures.demoEra(0);
    }
  }
  applySaberEra(loadGate.take(m));
}

function applySaberEra(p: SaberEraParts): void {
  if (p.saber !== undefined) setSaber(p.saber);
  if (p.era !== undefined) setEra(p.era);
}

function setSaber(d: SaberData | null): void {
  const prev = saberData;
  saberData = d;
  saberBtn.hidden = !d;
  const b = saberBadge(d);
  saberBadgeEl.hidden = b.n === 0;
  saberBadgeEl.textContent = String(b.n);
  saberBadgeEl.classList.toggle("danger", b.tone === "danger");
  saberBtn.setAttribute("aria-label", b.n ? `Saber: ${b.n} ${b.tone === "danger" ? "en peligro" : "sin nadie que indague"}` : "Saber");
  if (saberPrimed && d) {
    const ch = saberChanges(prev, d);
    // Un aviso por descubrimiento (AUD5-13): si el núcleo ya sacó su carta (con su sonido), no hay tostada ni otro sonido.
    const carded = (source: string) => cards.some((c) => c.source === source);
    for (const s of ch.found) {
      if (carded(`saber:${s.id}`)) continue;
      feel("saber.found", { name: s.name });
      toast(`💭 La colonia aprendió: ${s.name}`);
    }
    for (const s of ch.lost) {
      if (carded(`saber:perdido:${s.id}`)) continue;
      feel("saber.lost", { name: s.name });
      toast(`✝ Se perdió: ${s.name}. Se puede recuperar.`);
    }
    if (ch.found.length || ch.lost.length) flash(saberBtn);
  }
  if (snap?.seed !== undefined) loadSeen(snap.seed);
  // Línea nueva: no va al registro (decisión del saber), así que se avisa aquí, sin sonido.
  const fresh = unseenLines(d, seenLines).filter((id) => !prev?.lines.some((l) => l.id === id));
  if (saberPrimed && fresh.length && !dlgSaber.open) {
    const l = d!.lines.find((x) => x.id === fresh[0])!;
    toast(`💭 Nueva idea: ${l.name}${fresh.length > 1 ? ` (y ${fresh.length - 1} más)` : ""}`);
    flash(saberBtn);
  }
  // Al cargar una partida, lo que ya había no es novedad (solo lo que sale desde ahora marca ✦).
  if (!saberPrimed && d) novVisto = Math.max(novVisto, novedadMasNueva(d));
  saberBtn.classList.toggle("nuevo", unseenLines(d, seenLines).length > 0 || novedadesSinVer(d, novVisto));
  // Pistas del saber (REV5-06): la primera idea y el primer saber en peligro.
  if (d?.lines.length) hintMoment("primera_linea");
  if (b.tone === "danger") hintMoment("saber_en_peligro");
  saberPrimed = !!d;
  if (dlgSaber.open) {
    for (const id of fresh) showNew.add(id);
    markLinesSeen();
    drawSaber(true);
  }
  if (ficha().isOpen() && selected !== null) send({ type: "inspect", agent: selected }); // la ficha se rearma con sus saberes
}

function eraWeakDays(): number | null {
  return weakSince === null || !snap ? null : Math.max(0, Math.floor((snap.tick - weakSince) / TICKS_PER_DAY));
}

function setEra(v: EraView | null): void {
  const prev = eraView;
  eraView = v;
  const weak = !!v && v.phase === 1 && v.meters.some((m) => m.value < m.threshold);
  if (!weak) weakSince = null;
  // Al abrir una partida que ya flaqueaba no se sabe desde cuándo: no se inventa la cuenta.
  else if (weakSince === null && eraPrimed && snap) weakSince = snap.tick;
  eraBtn.hidden = !v;
  if (!v) return;
  const c = eraChip(v);
  $("era-icon").textContent = c.icon;
  $("era-label").textContent = c.label;
  $("era-sub").textContent = c.sub;
  eraBtn.className = c.tone;
  eraBtn.setAttribute("aria-label", c.aria);
  const bar = $("era-bar");
  bar.hidden = c.pct === null;
  (bar.firstElementChild as HTMLElement).style.width = `${c.pct ?? 0}%`;
  if (dlgEra.open) drawEra();
  // Pista de la era (REV5-06): con 3 de 5 medidores, o desde el día 10.
  if (c.sub && (v.meters.filter((m) => m.value >= m.threshold).length >= 3 || (snap && snap.tick >= 10 * TICKS_PER_DAY))) hintMoment("era_medidores");
  if (!eraPrimed) {
    eraPrimed = true;
    return;
  }
  for (const n of eraNotices(prev, v)) {
    if (n.big) {
      feel(n.kind === "caida" ? "era.fall" : "era.change", { name: v.eraName });
      showEraMoment(v, n.kind === "caida" ? "caida" : "cambio");
    } else {
      feel("era.warning", { text: n.text });
      toast(`${n.kind === "retroceso" || n.kind === "piso" ? "⚠" : "⏳"} ${n.text}`);
      flash(eraBtn);
      // El comienzo de un período (transición o retroceso) pausa: el jugador debe verlo llegar.
      if ((n.kind === "transicion" || n.kind === "retroceso") && !userPaused) {
        setPaused(true);
        showPauseReason(n.kind === "transicion" ? "Empieza el cambio de era" : "Retroceso de era");
      }
    }
  }
}

// --- Fase 6a: el ajuste "¿Cuánto hacen solos?" (cimiento 13e) y mover la propuesta del rincón de tallado ---
const dlgAutonomia = $<HTMLDialogElement>("dlg-autonomia");
/** El panel de autonomía: cuánto hacen solos y, debajo, cuándo paran el juego (decisión "Solo lo importante pausa"). */
// Autonomía, tramo 4: el panel es la hoja "Lo que falta" (falta-ui.ts); se pide al worker cada segundo mientras está abierta.
let faltaUltima: import("./core/systems/autonomia").FaltaVista | null = null;
function autonomiaBody(nivel: number, asiNo: number[] | undefined = slow?.obras?.asiNo): string {
  return P().faltaHtml(faltaUltima, nivel, asiNo) + pausaHtml(modeOf(autoPause));
}
function openAutonomia(): void {
  if (!paneles.m) return conModulo(paneles, () => openAutonomia());
  closeDialogs();
  $("autonomia-body").innerHTML = autonomiaBody(obrasNivel < 0 ? 1 : obrasNivel, slow?.obras?.asiNo);
  dlgAutonomia.showModal();
  send({ type: "query", what: "falta" });
  feedback.emit("ui.tap", {});
}
setInterval(() => dlgAutonomia.open && send({ type: "query", what: "falta" }), 1000);
// 11j: la lente de la ciudad (industria-ui.ts, con import()).
function ponerLente(on: boolean): void {
  lenteOn = on ? 1 : 0;
  if (industriaUltima) industriaUltima.lente = lenteOn;
  needsDraw = true;
}
function trazarBarrio(): void {
  setTool("barrio");
}
function abrirLente(): void {
  if (!paneles.m) return conModulo(paneles, abrirLente);
  P().abrirLenteCiudad(industriaUltima, send, ponerLente, trazarBarrio);
}
ciudadChip.addEventListener("click", (e) => {
  e.stopPropagation(); // está dentro del almacén de la barra
  abrirLente();
});
obrasHud.w.addEventListener("click", (e) => {
  e.stopPropagation(); // está dentro del almacén de la barra
  openAutonomia();
});
$("m-autonomia").addEventListener("click", () => {
  menu.close();
  openAutonomia();
});
document.addEventListener("click", (e) => {
  const t = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-autonomia],[data-autonomia-abrir],[data-obra-ver],[data-solos],[data-falta]");
  if (!t) return;
  if (t.dataset.falta !== undefined) {
    const aviso = paneles.m ? P().faltaClic(t, faltaUltima, send, (x, y, z) => (dlgAutonomia.close(), goTile(x, y, z))) : null;
    if (aviso === null) return;
    feedback.emit("ui.tap", {});
    if (aviso) toast(aviso);
    return;
  }
  if (t.dataset.autonomiaAbrir !== undefined) return openAutonomia();
  if (t.dataset.solos !== undefined) {
    // Fase 6a-2: "Que lo hagan solos" desde el ajuste (el tipo de obra va en `to`).
    send({ type: "obra", pos: 0, act: "solos", to: Number(t.dataset.solos) });
    feedback.emit("ui.tap", {});
    t.closest("li")?.remove();
    return;
  }
  if (t.dataset.obraVer !== undefined) {
    // "Ver dónde": la cámara va solo porque el jugador lo pidió; la carta queda en la pila.
    const c = cards.find((k) => k.id === shownCard);
    const d = (c as UICard | undefined)?.donde;
    if (!d) return;
    dlgCard.close();
    cam.cx = d.x + 0.5;
    cam.cy = d.y + 0.5;
    if (d.z !== viewZ) setZ(d.z);
    needsDraw = true;
    feedback.emit("ui.tap", {});
    return;
  }
  const n = Number(t.dataset.autonomia);
  if (!Number.isInteger(n)) return;
  send({ type: "autonomia", nivel: n });
  obrasNivel = n;
  obrasHud.ico.innerHTML = autonomiaIcon(n);
  $("autonomia-body").innerHTML = autonomiaBody(n, slow?.obras?.asiNo);
  feedback.emit("ui.tap", {});
  toast(`${AUTONOMIA[n].nombre}: ${AUTONOMIA[n].linea}`);
});
/** Casilla de la obra que se está moviendo (el próximo toque en el mapa dice dónde) o null. */
let moverObra: number | null = null;
/** CAVA-02: Mover una sala de la colonia que cava (fantasma, tira con lo que bloquea y confirmar). */
const cavaMover = new CavaMover((m) => send(m), (t) => toast(t), () => (needsDraw = true));
/** Lleva la cámara a la casilla y la señala un momento ("Su lugar", la línea de las obras de la barra). */
function goTile(x: number, y: number, z: number): void {
  cam.cx = x + 0.5;
  cam.cy = y + 0.5;
  if (z !== viewZ) setZ(z);
  flashTarget = { x, y, until: performance.now() + 1200 };
  needsDraw = true;
}

/** "Mover" (fase 6a-2: para todo lo que hacen solos): el próximo toque en el mapa dice dónde; `ayuda`, qué tocar. */
function setMoverObra(pos: number | null, ayuda: string = PROPUESTA_TALLADO.mover): void {
  moverObra = pos;
  if (pos !== null) toast(ayuda);
}

// --- Fase 6e: la primera vez que se usa un saber (tira con Ver, brillo de un día y sonido; pausa solo si se pidió) ---
const momentoEl = $("momento");
let momentoTimer = 0;
let momentoAt: MomentoMsg | null = null;
function onMomento(m: MomentoMsg): void {
  if (DEMO || !snap) return;
  momentoAt = m;
  brillo = { x: m.x, y: m.y, z: m.z, until: snap.tick + TICKS_PER_DAY };
  momentoEl.innerHTML = tiraHtml(m);
  momentoEl.hidden = false;
  tiraOn(true);
  clearTimeout(momentoTimer);
  momentoTimer = window.setTimeout(() => {
    momentoEl.hidden = true;
    tiraOn(false);
  }, TIRA_MS);
  feel("saber.first", { name: m.name, text: m.text, x: m.x, y: m.y, z: m.z });
  if (m.id === "obra_sola") hintMoment("primera_obra"); // REV6A-04: qué es lo punteado y qué se puede hacer
  if (autoPause.firsts && !userPaused) {
    setPaused(true);
    showPauseReason(`Primera vez: ${m.name}`);
  }
  needsDraw = true;
}
momentoEl.addEventListener("click", (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-ver],[data-cerrar]");
  if (!t) return;
  if (t.dataset.ver !== undefined && momentoAt) {
    // "Ver": la cámara va solo porque el jugador lo pidió. Lo deja un poco por debajo del centro (REV6A-04): arriba
    // están los encargos y la carta, que tapaban el primer fantasma.
    cam.cx = momentoAt.x + 0.5;
    cam.cy = momentoAt.y + 0.5 - (window.innerHeight * 0.1) / Math.max(1, cam.tile);
    if (momentoAt.z !== viewZ) setZ(momentoAt.z);
    needsDraw = true;
    feel("ui.tap", {});
  }
  momentoEl.hidden = true;
  tiraOn(false);
  clearTimeout(momentoTimer);
});
/**
 * REV6C-08: mientras está la tira del momento, la lista de Encargos se pliega (sin guardar el plegado), el registro
 * baja a 2 renglones y sube por encima de la tira, y los avisos salen sobre ella (style.css, `body.tira-on`).
 */
function tiraOn(on: boolean): void {
  document.body.classList.toggle("tira-on", on);
  document.body.style.setProperty("--tira-h", on ? `${momentoEl.offsetHeight + 8}px` : "0px");
}

function flash(el: HTMLElement): void {
  el.classList.remove("flash");
  void el.offsetWidth;
  el.classList.add("flash");
}

// Panel Saber: lista, elegir quién indaga o elegir a quién enseñar.
type SaberMode =
  | { kind: "list"; focus?: string }
  | { kind: "cands"; line: string; list: Candidate[] | null; all: boolean }
  | { kind: "teach"; saber: string }
  | { kind: "libro" };
let saberMode: SaberMode = { kind: "list" };

function openSaber(line?: string): void {
  if (!paneles.m) return conModulo(paneles, () => openSaber(line));
  closeDialogs();
  showNew = new Set(unseenLines(saberData, seenLines));
  markLinesSeen();
  // Fase 6e, tajada 3: las Novedades nuevas se marcan con ✦ esta vez y quedan vistas.
  novVistoAntes = novVisto;
  novVisto = Math.max(novVisto, novedadMasNueva(saberData));
  saberBtn.classList.remove("nuevo");
  saberMode = { kind: "list", focus: line };
  drawSaber(false);
  dlgSaber.showModal();
  saberBody.scrollTop = 0;
  if (line) saberBody.querySelector(`.linea[data-line="${CSS.escape(line)}"]`)?.scrollIntoView({ block: "center" });
}
saberBtn.addEventListener("click", () => openSaber());

/** Redibuja el panel. `keep`: conserva el desplazamiento (actualización de datos, no un toque). */
function drawSaber(keep: boolean): void {
  const top = saberBody.scrollTop;
  const d = saberData;
  if (saberMode.kind === "list") {
    saberBody.innerHTML = P().saberPanelHtml(d, showNew, novVistoAntes);
    if (saberMode.focus) saberBody.querySelector(`.linea[data-line="${CSS.escape(saberMode.focus)}"]`)?.classList.add("focus");
  } else if (saberMode.kind === "cands") {
    const id = saberMode.line;
    const line = d?.lines.find((l) => l.id === id);
    if (!line) {
      saberMode = { kind: "list" };
      return drawSaber(false);
    }
    saberBody.innerHTML = P().candidatesHtml(line, saberMode.list, saberMode.all);
  } else if (saberMode.kind === "libro") {
    saberBody.innerHTML = libroHtml(d?.libro, d?.known);
  } else {
    const id = saberMode.saber;
    const s = d?.known.find((k) => k.id === id);
    if (!s) {
      saberMode = { kind: "list" };
      return drawSaber(false);
    }
    saberBody.innerHTML = P().learnersHtml(s, P().learnerOptions(s, colonists));
  }
  if (keep) saberBody.scrollTop = top;
}

function onCandidates(line: string, list: Candidate[]): void {
  if (saberMode.kind !== "cands" || saberMode.line !== line) return;
  saberMode.list = list;
  drawSaber(true);
}

saberBody.addEventListener("click", (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-assign],[data-cand],[data-teach],[data-learner],[data-agent],[data-back],[data-more],[data-libro],[data-nov]");
  if (!t || !saberData) return;
  const ds = t.dataset;
  if (ds.nov !== undefined) {
    // Fase 6e, tajada 3: "Ver" de una novedad: la cámara va al lugar (solo porque el jugador lo pidió).
    const [x, y, z] = ds.nov.split(",").map(Number);
    dlgSaber.close();
    cam.cx = x + 0.5;
    cam.cy = y + 0.5;
    if (z !== viewZ) setZ(z);
    needsDraw = true;
    feel("ui.tap", {});
  } else if (ds.libro !== undefined) {
    // Fase 6e: el Libro de inventos.
    saberMode = { kind: "libro" };
    drawSaber(false);
    saberBody.scrollTop = 0;
    feel("ui.tap", {});
  } else if (ds.back !== undefined) {
    saberMode = { kind: "list" };
    drawSaber(false);
    feel("ui.back", {});
  } else if (ds.assign !== undefined) {
    // La lista la arma el núcleo al pedirla (AUD5-01 y AUD5-05): "Buscando…" hasta que llega del worker.
    saberMode = { kind: "cands", line: ds.assign, list: null, all: false };
    drawSaber(false);
    saberBody.scrollTop = 0;
    feel("ui.tap", {});
    if (DEMO) onCandidates(ds.assign, fixtures?.DEMO_CANDIDATES ?? []);
    else send({ type: "query", what: "candidates", line: ds.assign });
  } else if (ds.more !== undefined && saberMode.kind === "cands") {
    saberMode.all = true;
    drawSaber(true);
  } else if (ds.cand !== undefined && saberMode.kind === "cands") {
    const agent = Number(ds.cand);
    const lineId = saberMode.line;
    const line = saberData.lines.find((l) => l.id === lineId);
    const c = saberMode.list?.find((k) => k.agent === agent);
    send({ type: "inquiry_assign", line: lineId, agent });
    // Respuesta inmediata: la carta cambia ya (la vista del núcleo llega en la próxima foto lenta y la confirma).
    if (line) {
      line.assigned = agent >= 0 && c ? { id: agent, name: c.name, note: c.note } : null;
      line.assignedAgent = agent;
      line.etaDays = agent >= 0 && c ? c.etaDays : null;
      if (agent >= 0) for (const other of saberData.lines) if (other !== line && other.assignedAgent === agent) (other.assigned = null), (other.assignedAgent = -1);
    }
    feel("ui.toggle", { on: agent >= 0 });
    toast(agent >= 0 && c ? `👤 ${c.name.split(" ")[0]} indaga ${line?.name ?? ""}` : `${line?.name ?? "La línea"} sigue despacio, sin nadie`);
    saberMode = { kind: "list", focus: lineId };
    drawSaber(false);
    saberBody.querySelector(`.linea[data-line="${CSS.escape(lineId)}"]`)?.scrollIntoView({ block: "center" });
    setSaber(saberData);
  } else if (ds.teach !== undefined) {
    saberMode = { kind: "teach", saber: ds.teach };
    drawSaber(false);
    saberBody.scrollTop = 0;
    feel("ui.tap", {});
  } else if (ds.learner !== undefined && saberMode.kind === "teach") {
    const id = saberMode.saber;
    const s = saberData.known.find((k) => k.id === id);
    const learner = Number(ds.learner);
    const teacher = s ? P().teacherOf(s) : -1;
    if (!s || teacher < 0) return toast("Nadie puede enseñarlo ahora.");
    send({ type: "inquiry_teach", saber: s.id, teacher, learner });
    const who = colonists.find((c) => c.agent === learner);
    feel("ui.toggle", { on: true });
    toast(`🧑‍🏫 ${s.carriers.find((c) => c.teacher)?.name.split(" ")[0] ?? "Alguien"} enseñará ${s.name} a ${who?.name.split(" ")[0] ?? "alguien"}`);
    saberMode = { kind: "list" };
    drawSaber(false);
  } else if (ds.agent !== undefined) {
    const c = colonists.find((k) => k.agent === Number(ds.agent));
    if (c) {
      dlgSaber.close();
      pickColonist(c);
    }
  }
});

// Panel de la era.
function drawEra(): void {
  if (!eraView) return;
  const open = new Set(Array.from(eraBody.querySelectorAll<HTMLElement>("details[open][data-m]")).map((d) => d.dataset.m));
  const top = eraBody.scrollTop;
  $("era-title").textContent = "Era y medidores";
  eraBody.innerHTML = P().eraPanelHtml(eraView, eraWeakDays());
  eraBody.querySelectorAll<HTMLDetailsElement>("details[data-m]").forEach((d) => (d.open = open.has(d.dataset.m)));
  eraBody.scrollTop = top;
}
function openEra(): void {
  if (!paneles.m) return conModulo(paneles, () => openEra());
  closeDialogs();
  eraBody.innerHTML = "";
  drawEra();
  dlgEra.showModal();
  eraBody.scrollTop = 0;
}
eraBtn.addEventListener("click", openEra);

/** Cartas del núcleo de eras que la carta especial reemplaza: se marcan leídas (siguen en la pila de cartas). */
const ERA_MOMENT_SOURCES = new Set(["era_cambio", "era_retroceso"]);
function absorbEraCards(): void {
  for (const c of cards)
    if (ERA_MOMENT_SOURCES.has(c.source ?? "") && c.options.length === 0 && !cardRead(c, readCards)) {
      readCards.add(c.id);
      send({ type: "read_card", card: c.id });
    }
  updateCardsBadge();
  updatePending();
}
document.addEventListener("click", (e) => {
  const t = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-open-saber],[data-open-era]");
  if (!t) return;
  if (t.dataset.openSaber !== undefined) openSaber();
  else openEra();
});

/** El cambio de era merece un momento: carta especial, pausa, sonido y vibración (feel "era.change"/"era.fall"). */
let momentResume = false;
function showEraMoment(v: EraView, kind: "cambio" | "caida"): void {
  if (!paneles.m) return conModulo(paneles, () => showEraMoment(v, kind));
  document.body.classList.toggle("reduce-motion", settings.reduceMotion());
  $("era-moment-body").innerHTML = P().eraMomentHtml(v, kind);
  closeDialogs();
  momentResume = !userPaused;
  if (!userPaused) setPaused(true);
  showPauseReason(kind === "cambio" ? "Nueva era" : "La colonia retrocede");
  dlgMoment.showModal();
  absorbEraCards();
}
$("era-moment-go").addEventListener("click", () => {
  dlgMoment.close();
  if (momentResume) setPaused(false);
});
$("era-moment-see").addEventListener("click", () => {
  dlgMoment.close();
  openEra();
});



// --- Fase 6: la crónica como relato (src/client/cronica-ui.ts; decisión "Interfaz de la fase 6: leer la historia") ---
/**
 * `?demo=cronica` (REV6-16): la crónica de una partida de ejemplo REAL (cronica-fixtures.ts), jugada y respondida en un
 * worker aparte (fuera del bundle principal). Los pedidos de la crónica no van al worker del juego, y el lector dice
 * que es un ejemplo. En la consola, demoFin() muestra el fin de la partida con lo que se contaría.
 */
const DEMO_CRONICA = new URLSearchParams(location.search).get("demo") === "cronica";
const demoWorker = DEMO_CRONICA ? new Worker(new URL("./client/cronica-demo.worker.ts", import.meta.url), { type: "module" }) : null;
if (demoWorker) {
  demoWorker.onmessage = (e: MessageEvent<CronicaMsg | { type: "demo"; seed: number; years: number; ms: number }>) => {
    const m = e.data;
    if (m.type === "demo") {
      console.info(`Crónica de ejemplo: partida real de ${m.years} años (semilla ${m.seed}), jugada en ${m.ms} ms.`);
      return;
    }
    onCronica(m);
  };
  (window as unknown as { demoFin: () => void }).demoFin = () => snap && showChapterEnd(snap);
  document.querySelector("#dlg-cronica .panel-head h2")!.innerHTML = `📖 Crónica <small class="rd-demo">de ejemplo</small>`;
}
function sendCronica(m: CronicaReq): void {
  if (demoWorker) return demoWorker.postMessage(m);
  send(m);
}

const dlgCronica = $<HTMLDialogElement>("dlg-cronica");
const cronBody = $("cronica-body");
const glossEl = $("gloss");
type ReaderTab = "relato" | "registro" | "leyendas" | "bestiario"; // 8e (C6): + Bestiario
/** Estado del lector: se conserva al cerrarlo, así al volver sigue donde estaba. */
const reader = {
  tab: "relato" as ReaderTab,
  /** null = índice de capítulos. */
  chapter: null as number | null,
  chapters: [] as CapituloView[],
  view: null as RelatoView | null,
  relatoV: undefined as number | undefined,
  filter: { group: "todo", important: false, person: null, order: "nuevos" } as FiltroRegistro, // = FILTRO_INICIAL (cronica-ui, cargada aparte)
  reg: null as { q: ConsultaHechos; facts: HechoView[] } | null,
  regTotal: 0,
  /** Versión de la crónica de la primera página del registro que se ve (REV6C-01). */
  regV: undefined as number | undefined,
  myths: null as MitoView[] | null,
  mythsV: undefined as number | undefined,
  /** Párrafo al que saltar cuando llegue el capítulo ("Seguir leyendo"). */
  jumpPara: -1,
  seed: -1,
};
const MARK_KEY = (seed: number) => `colonia-enana:marcador:${seed}`;
const READ_KEY = "colonia-enana:lectura";
const SEEN_TICK_KEY = "colonia-enana:visto";
const gameSeed = () => snap?.seed ?? -1;

function loadMark(): Marcador | null {
  try {
    return P().parseMarcador(localStorage.getItem(MARK_KEY(gameSeed())));
  } catch {
    return null;
  }
}
function saveMark(m: Marcador): void {
  try {
    localStorage.setItem(MARK_KEY(gameSeed()), JSON.stringify(m));
  } catch {
    /* sin almacenamiento: el marcador dura lo que la sesión */
  }
}
/** Tick que el jugador vio por última vez (para "Mientras no estabas" en el resumen al volver). */
function rememberSeen(): void {
  if (!snap) return;
  try {
    localStorage.setItem(SEEN_TICK_KEY, JSON.stringify({ seed: snap.seed ?? -1, tick: snap.tick }));
  } catch {
    /* nada */
  }
}
function lastSeenTick(seed: number | undefined): number | null {
  try {
    const o = JSON.parse(localStorage.getItem(SEEN_TICK_KEY) ?? "null") as { seed: number; tick: number } | null;
    return o && o.seed === (seed ?? -1) && Number.isFinite(o.tick) ? o.tick : null;
  } catch {
    return null;
  }
}

// Lectura cómoda: tres tamaños de letra (16, 18, 21 px) y "papel" (fondo claro y letra con serifa).
const READ_SIZES = [16, 18, 21];
let readPrefs = (() => {
  try {
    const o = JSON.parse(localStorage.getItem(READ_KEY) ?? "{}") as { size?: number; paper?: boolean };
    return { size: Math.max(0, Math.min(READ_SIZES.length - 1, o.size ?? 1)), paper: !!o.paper };
  } catch {
    return { size: 1, paper: false };
  }
})();
function applyReadPrefs(): void {
  dlgCronica.style.setProperty("--rd-size", `${READ_SIZES[readPrefs.size]}px`);
  document.documentElement.style.setProperty("--rd-size", `${READ_SIZES[readPrefs.size]}px`);
  dlgCronica.classList.toggle("paper", readPrefs.paper);
  const paper = $("rd-paper");
  paper.setAttribute("aria-pressed", String(readPrefs.paper));
  $("rd-size").setAttribute("aria-label", `Tamaño de letra: ${READ_SIZES[readPrefs.size]} px`);
  try {
    localStorage.setItem(READ_KEY, JSON.stringify(readPrefs));
  } catch {
    /* nada */
  }
}
applyReadPrefs();
$("rd-size").addEventListener("click", () => {
  const para = reader.tab === "relato" && reader.chapter !== null ? currentPara() : -1;
  readPrefs = { ...readPrefs, size: (readPrefs.size + 1) % READ_SIZES.length };
  applyReadPrefs();
  if (para >= 0) scrollToPara(para, false); // no pierde el renglón al cambiar la letra
});
$("rd-paper").addEventListener("click", () => {
  readPrefs = { ...readPrefs, paper: !readPrefs.paper };
  applyReadPrefs();
});

/**
 * Abre el lector. Por defecto, donde quedó; `fromStart` va al índice (fin de la partida); `tab` elige la pestaña;
 * `atMark` abre el capítulo del marcador en su párrafo (resumen al volver, REV6-17).
 */
function openCronica(o: { tab?: ReaderTab; fromStart?: boolean; atMark?: boolean; person?: { id: number; name: string } } = {}): void {
  if (!paneles.m) return conModulo(paneles, () => openCronica(o));
  returnFromSheet = null;
  if (reader.seed !== gameSeed()) {
    // Otra partida: se olvida lo que se estaba leyendo (el marcador guardado es por partida).
    Object.assign(reader, { chapter: null, chapters: [], view: null, relatoV: undefined, reg: null, regTotal: 0, myths: null, mythsV: undefined, filter: { ...P().FILTRO_INICIAL } });
    reader.seed = gameSeed();
  }
  if (o.tab) reader.tab = o.tab;
  if (o.fromStart) reader.chapter = null;
  if (o.person) {
    reader.filter = { ...reader.filter, person: o.person, group: "todo" };
    reader.reg = null;
  }
  hideGloss();
  if (!dlgCronica.open) dlgCronica.showModal();
  const mark = o.atMark && reader.tab === "relato" ? loadMark() : null;
  if (mark) return goChapter(mark.chapter, mark.para);
  showReaderTab(true);
}

/**
 * REV6-13: el lector se cierra para mostrar la ficha (que vive sobre el mapa), recordando dónde se leía; al cerrar la
 * ficha vuelve al lector en el mismo punto (párrafo del capítulo, o desplazamiento del registro y las leyendas).
 */
function readerSpot(): ReaderSpot {
  const inChapter = reader.tab === "relato" && reader.chapter !== null && !!reader.view;
  return { tab: reader.tab, chapter: reader.chapter, para: inChapter ? currentPara() : -1, top: cronBody.scrollTop };
}
function backToReader(spot: ReaderSpot): void {
  if (!paneles.m) return conModulo(paneles, () => backToReader(spot));
  reader.tab = spot.tab;
  if (spot.tab === "relato" && spot.chapter !== null && spot.para >= 0) {
    if (!dlgCronica.open) dlgCronica.showModal();
    hideGloss();
    // El capítulo está en memoria: se dibuja ya en su párrafo (y el pedido solo lo refresca si cambió).
    reader.chapter = spot.chapter;
    setReaderTabs();
    drawRelato(true);
    // Mismo texto: el mismo desplazamiento exacto; si el capítulo cambió de largo, al menos el mismo párrafo.
    cronBody.scrollTop = spot.top;
    if (currentPara() !== spot.para) scrollToPara(spot.para, false);
    reader.jumpPara = -1;
    sendCronica({ type: "relato", chapter: spot.chapter, v: reader.relatoV });
    return;
  }
  openCronica();
  cronBody.scrollTop = spot.top;
}
function setReaderTabs(): void {
  dlgCronica.querySelectorAll<HTMLElement>("[data-rtab]").forEach((b) => {
    const on = b.dataset.rtab === reader.tab;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
  });
}
/** Dibuja la pestaña actual con lo que hay y pide lo que falta. */
function showReaderTab(request: boolean): void {
  setReaderTabs();
  if (reader.tab === "relato") {
    drawRelato(true);
    if (request) sendCronica({ type: "relato", chapter: reader.chapter });
  } else if (reader.tab === "registro") {
    drawRegistro();
    if (request) sendCronica(P().pedidoRegistro(reader.filter, reader.reg, reader.regV));
  } else if (reader.tab === "bestiario") {
    cronBody.innerHTML = P().bestiarioHtml(criaturasUltima); // 8e (C6): V3, con lo que trajo la última foto
    cronBody.scrollTop = 0;
  } else {
    cronBody.innerHTML = reader.myths ? P().mitosHtml(reader.myths) : `<p class="empty">Cargando…</p>`;
    cronBody.scrollTop = 0;
    if (request) sendCronica({ type: "mitos", v: reader.myths ? reader.mythsV : undefined });
  }
}
function drawRelato(top: boolean): void {
  if (reader.chapter === null) {
    cronBody.innerHTML = reader.chapters.length || reader.relatoV !== undefined ? P().indiceHtml(reader.chapters, loadMark()) : `<p class="empty">Cargando…</p>`;
  } else if (reader.view && reader.view.chapter.id === reader.chapter) {
    cronBody.innerHTML = P().relatoHtml(reader.view, reader.chapters);
  } else cronBody.innerHTML = `<p class="empty">Cargando…</p>`;
  if (top) cronBody.scrollTop = 0;
}
function drawRegistro(): void {
  const top = cronBody.scrollTop;
  cronBody.innerHTML = P().registroHtml(reader.filter, reader.reg?.facts ?? null, reader.regTotal);
  cronBody.scrollTop = top;
}
/** Abre un capítulo; `para` salta a ese párrafo cuando llegue. */
function goChapter(id: number, para = 0): void {
  reader.tab = "relato";
  reader.chapter = id;
  reader.jumpPara = para;
  setReaderTabs();
  drawRelato(true);
  sendCronica({ type: "relato", chapter: id });
}

function onCronica(m: CronicaMsg): void {
  if (!paneles.m) return conModulo(paneles, () => onCronica(m));
  if (m.type === "cronica") {
    if (m.tag === "resumen") return onResumen(m.facts);
    if (m.tag === "fin") {
      chapterFacts = m.facts;
      if (chapterDlg.open) renderChapterEnd(lastGraves);
      return;
    }
    // Solo vale si es del filtro de ahora y la página que sigue (o la primera).
    if (!P().mismoFiltro(m.q, P().consultaDe(reader.filter, 0))) return;
    const next = P().juntarPagina(reader.reg, m.q, m.facts);
    if (!next) return;
    reader.reg = next;
    reader.regTotal = m.total;
    if ((m.q.offset ?? 0) === 0) reader.regV = m.v;
    if (dlgCronica.open && reader.tab === "registro") drawRegistro();
  } else if (m.type === "relato") {
    const changed = reader.relatoV !== m.v;
    reader.relatoV = m.v;
    reader.chapters = m.chapters;
    if (m.view) reader.view = m.view;
    if (!dlgCronica.open || reader.tab !== "relato") return;
    if (reader.chapter === null) {
      if (changed || !cronBody.querySelector(".rd-index")) keepReaderScroll(() => drawRelato(false));
    } else if (m.view && m.view.chapter.id === reader.chapter) {
      const jump = reader.jumpPara;
      reader.jumpPara = -1;
      if (jump >= 0) {
        drawRelato(true);
        if (jump > 0) scrollToPara(jump, false);
      } else keepReaderScroll(() => drawRelato(false));
    }
  } else if (m.type === "mitos") {
    reader.myths = m.list;
    reader.mythsV = m.v;
    if (dlgCronica.open && reader.tab === "leyendas") keepReaderScroll(() => (cronBody.innerHTML = P().mitosHtml(m.list)));
  } else if (m.type === "biografia") {
    ficha().setBio(m.view);
    if (dlgInfo.open && infoKind === "grave" && gravePerson === m.person) {
      const bio = $("grave-bio");
      if (bio) bio.innerHTML = P().biografiaHtml(m.view, { registro: true });
      // Sin lápida (persona que se fue o datos de ejemplo): se muestra solo su vida, con su nombre.
      const main = $("grave-main");
      if (main && main.querySelector(".empty")) {
        main.innerHTML = `<p class="grave-name">📖 <b>${esc(m.view.name)}</b></p>`;
        $("info-title").textContent = m.view.name.split(" ")[0];
      }
    }
  }
}
/** Redibuja sin mover lo que se está leyendo ni cerrar los "Lo que de verdad pasó" abiertos. */
function keepReaderScroll(draw: () => void): void {
  const top = cronBody.scrollTop;
  const open = new Set(Array.from(cronBody.querySelectorAll<HTMLElement>("details[open][data-sid]")).map((d) => d.dataset.sid));
  draw();
  cronBody.querySelectorAll<HTMLDetailsElement>("details[data-sid]").forEach((d) => (d.open = open.has(d.dataset.sid)));
  cronBody.scrollTop = top;
}
function paraEls(): HTMLElement[] {
  return Array.from(cronBody.querySelectorAll<HTMLElement>(".rd-article .rd-p"));
}
function currentPara(): number {
  const top = cronBody.getBoundingClientRect().top;
  return P().firstVisible(paraEls().map((p) => p.getBoundingClientRect().bottom), top);
}
function scrollToPara(i: number, smooth: boolean): void {
  const p = paraEls()[i];
  if (!p) return;
  cronBody.scrollTo({ top: cronBody.scrollTop + p.getBoundingClientRect().top - cronBody.getBoundingClientRect().top - 12, behavior: smooth ? "smooth" : "auto" });
}
// El marcador se guarda al leer (con una pausa corta) y al cerrar.
let markTimer = 0;
cronBody.addEventListener("scroll", () => {
  hideGloss();
  if (reader.tab !== "relato" || reader.chapter === null || !reader.view) return;
  clearTimeout(markTimer);
  markTimer = window.setTimeout(() => saveMark({ chapter: reader.chapter!, para: currentPara() }), 250);
}, { passive: true });
dlgCronica.addEventListener("close", () => {
  hideGloss();
  if (reader.tab === "relato" && reader.chapter !== null && reader.view) saveMark({ chapter: reader.chapter, para: currentPara() });
});
// El capítulo en curso y el índice se preguntan cada 4 s mientras se leen: el worker solo responde si cambió algo.
setInterval(() => {
  if (dlgCronica.open && reader.tab === "relato" && reader.relatoV !== undefined) {
    const ch = reader.chapter === null ? null : reader.chapters.find((c) => c.id === reader.chapter);
    if (reader.chapter === null || ch?.toTick === null) sendCronica({ type: "relato", chapter: reader.chapter, v: reader.relatoV });
  }
}, 4000);

dlgCronica.addEventListener("click", (e) => {
  const ref = P().refFromTap(cronBody, e); // REV6-12: área de 44 px, la más cercana al toque
  if (ref) return onRefTap(ref);
  const t = (e.target as HTMLElement).closest<HTMLElement>(
    "[data-rtab],[data-chapter],[data-go],[data-group],[data-opt],[data-more],[data-ref],[data-grave],[data-bio-registro]",
  );
  if (!t) return hideGloss();
  const d = t.dataset;
  if (d.ref !== undefined) return onRefTap(t);
  hideGloss();
  if (d.rtab) {
    reader.tab = d.rtab as ReaderTab;
    showReaderTab(true);
  } else if (d.chapter !== undefined) goChapter(Number(d.chapter), Number(d.para ?? 0));
  else if (d.go === "index") {
    reader.chapter = null;
    drawRelato(true);
    sendCronica({ type: "relato", chapter: null });
  } else if (d.group) setFilter({ group: d.group as FiltroRegistro["group"] });
  else if (d.opt === "important") setFilter({ important: !reader.filter.important });
  else if (d.opt === "order") setFilter({ order: reader.filter.order === "nuevos" ? "cronologico" : "nuevos" });
  else if (d.opt === "person") setFilter({ person: null });
  else if (d.more !== undefined && reader.reg) {
    const pageN = Math.round(reader.reg.facts.length / P().consultaDe(reader.filter, 0).limit!);
    t.setAttribute("disabled", "");
    t.textContent = "Cargando…";
    sendCronica({ type: "cronica", q: { ...P().consultaDe(reader.filter, pageN), offset: reader.reg.facts.length } });
  } else if (d.grave !== undefined) openGrave(Number(d.grave));
});
function setFilter(p: Partial<FiltroRegistro>): void {
  reader.filter = { ...reader.filter, ...p };
  reader.reg = null;
  reader.regTotal = 0;
  drawRegistro();
  cronBody.scrollTop = 0;
  sendCronica({ type: "cronica", q: P().consultaDe(reader.filter, 0) });
}

/**
 * Toque en una referencia (lector, ficha o lápida): persona → su ficha si vive, si no su lápida; saber → panel Saber;
 * palabra o lugar → su traducción en un globo; capítulo → ir a leerlo; "Ver sus hechos" → el registro filtrado.
 */
function onRefTap(t: HTMLElement): void {
  const d = t.dataset;
  if (d.bioRegistro !== undefined) {
    if (dlgInfo.open) dlgInfo.close();
    return openCronica({ tab: "registro", person: { id: Number(d.bioRegistro), name: d.name ?? "" } });
  }
  const id = d.id ?? "";
  switch (d.ref) {
    case "persona": {
      const person = Number(id);
      // Con los datos de ejemplo, los muertos de la demostración abren su lápida aunque la partida tenga a alguien con ese id.
      // Con los datos de ejemplo, nadie es de la partida en curso: se muestra su vida (como una lápida sin tumba).
      const alive = !DEMO_CRONICA && colonists.find((c) => c.person === person && !c.dead);
      if (alive) {
        const spot = dlgCronica.open ? readerSpot() : null;
        openPerson(person, "Historia"); // REV6-14: la ficha abre en su Historia
        if (spot) returnFromSheet = spot;
        return;
      }
      return openGrave(person);
    }
    case "saber":
      if (!saberData) return toast("El saber todavía no se lleva en esta partida.");
      returnToReader = dlgCronica.open ? readerSpot() : null;
      return openSaber();
    case "capitulo":
      if (!dlgCronica.open) openCronica();
      return goChapter(Number(id));
    case "palabra":
    case "lugar":
      return showGloss(t, d.gloss || (d.ref === "lugar" ? `${t.textContent ?? ""}: un lugar de la colonia` : t.textContent ?? ""));
  }
}
/** Al cerrar el Saber abierto desde la crónica se vuelve a ella, donde estaba. */
let returnToReader: ReaderSpot | null = null;
dlgSaber.addEventListener("close", () => {
  const spot = returnToReader;
  if (!spot) return;
  returnToReader = null;
  backToReader(spot);
});

/** Globo con la traducción de una palabra, sobre ella (o debajo si no cabe arriba). */
function showGloss(anchor: HTMLElement, text: string): void {
  const host = anchor.closest("dialog") ?? document.body;
  if (glossEl.parentElement !== host) host.append(glossEl);
  glossEl.textContent = text;
  glossEl.hidden = false;
  const r = anchor.getBoundingClientRect();
  const hostR = host === document.body ? { left: 0, top: 0 } : host.getBoundingClientRect();
  const w = glossEl.offsetWidth, h = glossEl.offsetHeight;
  const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
  const top = r.top - h - 8 > 8 ? r.top - h - 8 : r.bottom + 8;
  glossEl.style.left = `${left - hostR.left}px`;
  glossEl.style.top = `${top - hostR.top}px`;
}
function hideGloss(): void {
  glossEl.hidden = true;
}
document.addEventListener("pointerdown", (e) => {
  if (!glossEl.hidden && !(e.target as HTMLElement).closest?.("[data-ref],#gloss")) hideGloss();
});

/**
 * Resumen al volver: lo más significativo que dejó la crónica desde la última vez (el worker lo elige sin rutina ni
 * repetidos, REV6-05); reemplaza a las últimas líneas del registro si hay. El enlace a la crónica ya está (REV6-17).
 */
function onResumen(facts: HechoView[]): void {
  if (!summary.open || !facts.length) return;
  const ul = document.getElementById("sum-last");
  const h = document.getElementById("sum-last-h");
  if (!ul || !h) return;
  h.textContent = lastSeenTick(snap?.seed) !== null ? "Mientras no estabas" : "Lo último";
  ul.innerHTML = P().resumenLineas(facts).map((l) => `<li>${esc(l)}</li>`).join("");
}

// --- Vista 3D (tramo 2, 2026-12-23): calidad elegida sola, motor con import() y los toques del 3D ---
/** Un toque en el 3D: en el nivel visible hace lo mismo que el del 2D; en un nivel de abajo abre la casilla de ese nivel. */
function tocar3D(t: Toque): void {
  if (!snap) return;
  if (snap.mapa) return void vUi().then((u) => u.tocar(t.x, t.y));
  if (tool === "zona") return void (mapTapAt = performance.now(), zonasUi.m?.toque(t.x, t.y, viewZ)); // Z2
  if (t.z === viewZ) return onMapTapEn({ x: t.x + 0.5, y: t.y + 0.5 }, () => t.agente, 0.6);
  mapTapAt = performance.now();
  if (t.agente !== null) return select(t.agente);
  if (selected !== null) select(null);
  tileAsked = { x: t.x, y: t.y, z: t.z };
  send({ type: "query", what: "tile", x: t.x, y: t.y, z: t.z });
}
const vista3d = new Vista3DJuego({
  canvas2D: canvas,
  canvas3D: $<HTMLCanvasElement>("game3d"),
  send: (m) => send(m),
  viewZ: () => viewZ,
  setZ,
  tocar: tocar3D,
  herramienta: () => (tool === "zona" ? !!zonasUi.m?.arrastra() : !orderMode && tool !== "select" && tool !== "hearth" && tool !== "chimney" && tool !== "cistern"),
  ocultarRect: () => tool === "zona" && !!zonasUi.m?.ocultaRect(),
  colorHerramienta: () => TOOL_COLOR[tool],
  previa: (r) => designar.preview(r),
  confirmar: (r) => designar.commit(r),
  cam,
  seleccionado: () => selected,
  aviso: (t) => registro.aviso("vista", t),
  info: (t) => registro.info("vista", t),
  toast,
  cambio: () => (needsDraw = true),
});
(window as unknown as { vista3d: Vista3DJuego }).vista3d = vista3d;

// Fase 9, tramo 9b: el panel 🛡 Defensa (src/client/defensa-ui.ts, cargado con import()). Datos en `slow.defensa`.
const dlgDefensa = $("dlg-defensa") as HTMLDialogElement;
function openDefensa(): void {
  if (!paneles.m) return conModulo(paneles, () => openDefensa());
  $("defensa-body").innerHTML = P().defensaHtml(slow?.defensa);
  if (!dlgDefensa.open) dlgDefensa.showModal();
  feedback.emit("ui.tap", {});
}
$("m-defensa").addEventListener("click", () => {
  menu.close();
  openDefensa();
});
dlgDefensa.querySelector(".close")?.addEventListener("click", () => dlgDefensa.close());
$("defensa-body").addEventListener("click", (e) => {
  const t = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-defensa]");
  if (!t) return;
  const act = t.dataset.defensa as "nivel" | "armar" | "guardia" | "quitar" | "noaqui" | "techo" | "vega";
  const num = (k: string) => (t.dataset[k] !== undefined ? Number(t.dataset[k]) : undefined);
  send({ type: "defensa", act, n: num("n"), on: act === "armar" ? t.dataset.on === "1" : act === "guardia" ? false : undefined, p: num("p"), pos: num("pos") });
  feedback.emit("ui.tap", {});
  // Se rearma con la próxima foto lenta.
  setTimeout(() => dlgDefensa.open && openDefensa(), 600);
});
// --- Z2: zonas en pantalla y en 3D (src/client/zonas-ui.ts con import(); 🔨 → 🗺 Zonas, tecla N) ---
const zonasUi = perezoso(() => import("./client/zonas-ui"));
const DEMO_ZONAS = DEMO_PEDIDA === "zonas";
function zonasInstalar(m: typeof import("./client/zonas-ui")): typeof import("./client/zonas-ui") {
  m.instalar({
    snap: () => snap,
    viewZ: () => viewZ,
    tool: () => tool,
    setTool,
    send: (o) => send(o), // la orden "zona" la atiende el worker (Z1, src/core/zonas)
    toast,
    redibujar: () => (needsDraw = true),
    vista3D: () => vista3d.vista,
    cam,
    canvas,
    canvas3D: $<HTMLCanvasElement>("game3d"),
    demo: DEMO_ZONAS,
    sonar: (t) => feedback.emit(t === "tap" ? "ui.tap" : "ui.denied", {}),
  });
  return m;
}
/** Cada foto: si trae zonas (o es la demo), carga la parte para dibujar sus postes; si ya está, se la pasa. */
/** Z1: el worker manda `zonas` solo cuando cambian; cada foto lleva la última para que la parte cargada tarde la vea. */
let zonasUltima: Snapshot["zonas"];
/** Sequías, parte 1: la lluvia que termina una sequía, dibujada encima de la vista (con import(): casi nunca hace falta). */
let lluviaUi: Promise<typeof import("./client/lluvia-ui")> | null = null;
/** Ciudades vecinas, parte 2 (src/client/visita-ui.ts, con import() la primera vez que la foto trae `visita`). */
let visitaUi: Promise<typeof import("./client/visita-ui")> | null = null;
const vUi = () => (visitaUi ??= import("./client/visita-ui"));
function visitaFoto(m: Snapshot): void {
  if (m.visita || visitaUi) void vUi().then((u) => u.visitaFoto(m, send, vista3d.modo !== "alta"));
}
function lluviaFoto(m: Snapshot): void {
  if (!m.lluvia && !lluviaUi) return;
  void (lluviaUi ??= import("./client/lluvia-ui")).then((u) => u.lluvia(!!m.lluvia));
}

function zonasFoto(m: Snapshot): void {
  if (m.zonas) zonasUltima = m.zonas;
  else if (zonasUltima) m.zonas = zonasUltima;
  if (zonasUi.m) return zonasUi.m.foto(m);
  if ((m.zonas && m.zonas.zonas.length) || DEMO_ZONAS) void zonasUi.cargar().then(zonasInstalar).then((z) => snap && z.foto(snap));
}
function zonasAbrir(): void {
  showBuildMenu(false);
  if (selected !== null) select(null);
  conModulo(zonasUi, (m) => zonasInstalar(m).abrir());
}
$<HTMLButtonElement>("b-zonas").addEventListener("click", () => {
  feedback.emit("ui.tap", {});
  zonasAbrir();
});
// N abre la tira aunque la parte no haya llegado (después la atiende zonas-ui.ts).
addEventListener("keydown", (e) => {
  if (zonasUi.m || e.ctrlKey || e.metaKey || e.altKey || (e.key !== "n" && e.key !== "N")) return;
  const t = e.target as HTMLElement | null;
  if ((t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) || document.querySelector("dialog[open]:not(.columna)")) return;
  zonasAbrir();
});

// --- Fase 9, tramo 9f: ⚔ Guerra y paz (src/client/guerra-ui.ts, con import()) y el aviso del choque en curso ---
// `Snapshot.guerra` llega con el resumen (se guarda el último); el choque, en cada foto (`Snapshot.guerra3d`).
const dlgGuerra = $("dlg-guerra") as HTMLDialogElement;
// Peleas, parte 6: «Seguir la pelea» lleva la vista allí una vez; la cámara nunca se mueve sola.
const seguirBtn = $("seguir-pelea");
seguirBtn.addEventListener("click", () => { const d = dondePelea(snap); if (d) goTile(d.x, d.y, d.z); });
const elChoque = $("choque");
let guerraVista: Snapshot["guerra"] | undefined;
let choqueClave = "";
let choquePorque = false;
let choqueAhora: NonNullable<Snapshot["guerra3d"]>["choque"] = null;
function onGuerraFoto(m: Snapshot): void {
  if (m.guerra) {
    const cambio = m.guerra.version !== guerraVista?.version;
    guerraVista = m.guerra;
    if (cambio && dlgGuerra.open && paneles.m) drawGuerra();
  }
  choqueAhora = m.guerra3d?.choque ?? null;
  if (!choqueAhora) {
    if (!elChoque.hidden) elChoque.hidden = true;
    choqueClave = "";
    choquePorque = false;
    return;
  }
  drawChoque();
}
// La guerra, parte 2 ("Escuadras con el dedo"): src/client/batalla-ui.ts se carga solo cuando hay una batalla.
let batallaUi: typeof import("./client/batalla-ui") | null = null;
let batallaPide = false;
function batallaFoto(m: Snapshot): void {
  if (batallaUi) return batallaUi.foto(m);
  if (!m.batalla || batallaPide) return;
  batallaPide = true;
  void import("./client/batalla-ui").then((u) => {
    u.instalar({
      send: (o) => send(o),
      vista3D: () => vista3d.vista,
      cam,
      canvas,
      canvas3D: $<HTMLCanvasElement>("game3d"),
      viewZ: () => viewZ,
      toast,
      // Mientras se arrastra un estandarte, el tiempo va lento; al soltar, vuelve a la velocidad elegida.
      lento: (on) => {
        if (userPaused || speedIdx === FF) return;
        send({ type: "speed", ticksPerSecond: on ? 3 : BASE_TPS * SPEEDS[speedIdx] });
      },
      sonar: (t) => feedback.emit(t === "tap" ? "ui.tap" : "ui.denied", {}),
    });
    batallaUi = u;
    if (snap) u.foto(snap);
  });
}
function drawChoque(): void {
  const c = choqueAhora;
  if (!c) return;
  const k = `${c.clave}:${choquePorque}`;
  if (k === choqueClave && !elChoque.hidden) return;
  if (!paneles.m) return conModulo(paneles, () => drawChoque());
  choqueClave = k;
  elChoque.innerHTML = P().choqueHtml(c, choquePorque);
  elChoque.hidden = false;
}
elChoque.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-choque]");
  if (!b) return;
  if (b.dataset.choque === "porque") {
    choquePorque = !choquePorque;
    drawChoque();
  } else if (b.dataset.choque === "ver") {
    // Pedido explícito: lleva el centro al frente (sin cambiar giro, inclinación ni distancia).
    cam.cx = Number(b.dataset.x) + 0.5;
    cam.cy = Number(b.dataset.y) + 0.5;
    const z = Number(b.dataset.z) | 0;
    if (z !== viewZ) setZ(z);
    needsDraw = true;
  }
  feedback.emit("ui.tap", {});
});
function drawGuerra(): void {
  $("guerra-body").innerHTML = P().guerraHtml(guerraVista, snap?.tick ?? 0);
}
function openGuerra(): void {
  if (!paneles.m) return conModulo(paneles, () => openGuerra());
  drawGuerra();
  if (!dlgGuerra.open) dlgGuerra.showModal();
  feedback.emit("ui.tap", {});
}
$("m-guerra").addEventListener("click", () => {
  menu.close();
  openGuerra();
});
dlgGuerra.querySelector(".close")?.addEventListener("click", () => dlgGuerra.close());
$("guerra-body").addEventListener("click", (e) => {
  const t = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-guerra]");
  if (!t) return;
  const act = t.dataset.guerra as "comprar" | "paz" | "prenda" | "boda" | "defensa";
  if (act === "defensa") {
    dlgGuerra.close();
    openDefensa();
    return;
  }
  // Lo que no se deshace (un joven se va años) pide un segundo toque.
  if (t.dataset.confirma === "1" && t.dataset.armado !== "1") {
    t.dataset.armado = "1";
    t.classList.add("gu-confirma");
    const sm = t.querySelector("small");
    if (sm) sm.textContent = "Toca otra vez para mandarlo: no vuelve hasta que venza el plazo.";
    setTimeout(() => dlgGuerra.open && drawGuerra(), 4000);
    return;
  }
  send({ type: "guerra", act, clan: Number(t.dataset.clan) });
  feedback.emit("ui.tap", {});
  setTimeout(() => dlgGuerra.open && drawGuerra(), 600);
});

// --- 8e, tramo C6: criaturas en pantalla (src/client/criaturas-ui.ts, en paneles.ts; datos de criaturas-data.ts) ---
/** Primer índice de las criaturas fantásticas en SPECIES (NUM_SPECIES_BASE de core/systems/fauna.ts; el núcleo no va en el bundle). */
const SP_CRIATURA0 = 8;
let criaturasUltima: Snapshot["criaturas"];
/** El worker manda `criaturas` solo cuando cambia: cada foto lleva la última (el modelo 3D la lee de la foto). */
function criaturasFoto(m: Snapshot): void {
  if (m.criaturas) criaturasUltima = m.criaturas;
  else if (criaturasUltima) m.criaturas = criaturasUltima;
}
/** `?demo=criaturas` (demos.ts) pone la vista de ejemplo. */
(window as unknown as { ponerCriaturas: (v: Snapshot["criaturas"]) => void }).ponerCriaturas = (v) => {
  criaturasUltima = v;
  if (snap) snap.criaturas = v;
  if (dlgCronica.open && reader.tab === "bestiario") showReaderTab(false);
};
/** Suma a la tarjeta de animal lo de la criatura (V1) y engancha sus botones (órdenes de la fauna fantástica). */
function criaturaEnTarjeta(sp: number, a: AnimalAt | null): void {
  // 8e (C2): si la crianza de este animal va en su propia sección (crianzaHtml), la lista no repite "Criarla".
  const sinCriar = a && criaturasUltima?.crianza?.some((c) => c.id === a.id) ? (["criar", "domar"] as const) : [];
  thingBody.insertAdjacentHTML("beforeend", P().tarjetaCriaturaHtml(sp, P().sabeDe(criaturasUltima, sp), !!a, sinCriar));
  thingBody.querySelectorAll<HTMLButtonElement>("[data-cr-act]").forEach((b) =>
    b.addEventListener("click", () => {
      if (!a || !snap) return;
      const act = b.dataset.crAct as "quemar" | "toco" | "sal" | "cebo";
      send({ type: "criatura", act, pos: (viewZ * snap.h + a.y) * snap.w + a.x });
      feedback.emit("ui.tap", {});
      toast(({ quemar: "🔥 Se echará humo a lo de alrededor.", toco: "🪵 Baratijas en el tocón.", sal: "🧂 Piedra de sal puesta.", cebo: "🍖 Cebo de carne vieja puesto." } as const)[act]);
      dlgThing.close();
    }),
  );
}

// --- 8e, tramo C2: Criar y Soltar en la tarjeta de animal (crianzaHtml de criaturas-ui.ts; datos en Snapshot.criaturas.crianza) ---
function crianzaEnTarjeta(id: number): void {
  if (!paneles.m) return;
  thingBody.insertAdjacentHTML("beforeend", P().crianzaHtml(criaturasUltima, id));
  thingBody.querySelectorAll<HTMLButtonElement>("[data-cr-id]").forEach((b) =>
    b.addEventListener("click", () => {
      const act = b.dataset.crAct === "soltar" ? "soltar" : "criar";
      send({ type: "criatura", act, id });
      feedback.emit("ui.tap", {});
      toast(act === "criar" ? "🤝 Alguien irá a amansarlo." : "Se lo deja ir.");
      thingKey = "";
      dlgThing.close();
    }),
  );
}


// --- Enfermería E5: 🩹 Heridos (la lista del triage de un vistazo, src/client/enfermeria-ui.ts con import()) ---
// `Snapshot.enfermeria` llega con el resumen (se guarda el último); el botón aparece solo cuando hay heridos.
const dlgHeridos = $("dlg-heridos") as HTMLDialogElement;
const btnHeridos = $<HTMLButtonElement>("heridos");
let enfermeriaVista: Snapshot["enfermeria"];
/** E5: la casilla de lo que se mueve (rincón, cama de curar o lo pedido); el próximo toque en el mapa dice dónde. */
let moverEnf: number | null = null;
function onEnfermeriaFoto(m: Snapshot): void {
  if (!m.enfermeria) return;
  const cambio = m.enfermeria.version !== enfermeriaVista?.version || m.enfermeria.heridos.length !== enfermeriaVista?.heridos.length;
  enfermeriaVista = m.enfermeria;
  const n = m.enfermeria.heridos.length;
  btnHeridos.hidden = n === 0;
  if (n) {
    const muerte = m.enfermeria.heridos.some((h) => h.tramo === "muerte" || h.tramo === "fiebre");
    $("heridos-n").textContent = String(n);
    btnHeridos.classList.toggle("urge", muerte);
    btnHeridos.setAttribute("aria-label", n === 1 ? "1 herido: ver la fila" : `${n} heridos: ver la fila`);
  }
  if (cambio && dlgHeridos.open && paneles.m) drawHeridos();
}
function drawHeridos(): void {
  $("heridos-body").innerHTML = P().heridosHtml(enfermeriaVista);
}
function openHeridos(): void {
  if (!paneles.m) return conModulo(paneles, () => openHeridos());
  drawHeridos();
  if (!dlgHeridos.open) dlgHeridos.showModal();
  feedback.emit("ui.tap", {});
}
btnHeridos.addEventListener("click", () => openHeridos());
dlgHeridos.querySelector(".close")?.addEventListener("click", () => dlgHeridos.close());
$("heridos-body").addEventListener("click", (e) => {
  const t = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-primero],[data-ficha]");
  if (!t) return;
  feedback.emit("ui.tap", {});
  if (t.dataset.primero) {
    send({ type: "enfermeria", act: "primero", persona: Number(t.dataset.primero) });
    return;
  }
  // "Ficha": abre la ficha del herido sin mover la cámara (para ir hasta él está "Ver" en la ficha).
  const c = colonists.find((k) => k.person === Number(t.dataset.ficha));
  if (!c) return toast("Esa persona no está en la colonia.");
  dlgHeridos.close();
  setTool("select");
  select(c.agent);
});

// --- 8e, tramo C2 (vista de la crianza): lo que suma a la tarjeta del animal (crianzaMasHtml de criaturas-ui.ts) ---
/** SP_BRASILLA (core/systems/fauna.ts; el núcleo no va en el bundle). */
const SP_BRASILLA_UI = 15;
/** "Elegir su galería" de la brasilla: el próximo toque en el mapa dice dónde vivirá (su ranura). */
let galeriaBrasilla: number | null = null;
/** Lo que cambia la parte de crianza en 3D de la tarjeta (para redibujarla solo entonces). */
function crianzaClave(id: number): string {
  const c = criaturasUltima?.crianzaMapa;
  if (!c) return "";
  return JSON.stringify([c.criados.find((x) => x.ranura === id), c.domas.find((x) => x.ranura === id), c.velarioAqui.find((x) => x.ranura === id)]);
}
/** Suma a la tarjeta: el color del dueño y el hambre del criado, la doma en curso, "Armar velario" y la galería de la brasilla. */
function crianzaMasEnTarjeta(id: number, sp: number, a: AnimalAt | null): void {
  const v = criaturasUltima;
  if (!a || !snap || !paneles.m || (!v?.crianzaMapa && !v?.crianza)) return;
  const brasilla = sp === SP_BRASILLA_UI ? v.crianza?.find((c) => c.id === id) : undefined;
  const html = P().crianzaMasHtml(v, id, !!brasilla && (brasilla.criado ? !brasilla.criado.arisco : brasilla.vinculo.puede));
  if (!html) return;
  // Un criado no se caza (la regla de su especie lo salta): el botón de cazar sobra.
  if (v.crianza?.find((c) => c.id === id)?.criado) thingBody.querySelector('[data-act="hunt"]')?.remove();
  // Debajo del nombre y el dueño (o al principio de la sección de crianza), antes de su botón.
  const sec = thingBody.querySelector(".cr-crianza");
  const meta = sec?.querySelector(":scope > .card-meta");
  if (meta) meta.insertAdjacentHTML("afterend", html);
  else if (sec) sec.insertAdjacentHTML("afterbegin", html);
  else thingBody.insertAdjacentHTML("beforeend", html);
  const pos = (viewZ * snap.h + a.y) * snap.w + a.x;
  thingBody.querySelectorAll<HTMLButtonElement>("[data-crz-act]").forEach((b) =>
    b.addEventListener("click", () => {
      if (b.disabled) return;
      feedback.emit("ui.tap", {});
      if (b.dataset.crzAct === "galeria") {
        galeriaBrasilla = id;
        toast("🔥 Toca la galería donde vivirá: su luz viva aparta al tragaluz.");
      } else {
        send({ type: "criatura", act: "velario", pos });
        toast("🕸 Se arma el velario aquí: las velatrices del nivel llegarán solas.");
      }
      thingKey = "";
      dlgThing.close();
    }),
  );
}
/** El toque que sigue a "Elegir su galería": la orden `criar` con la casilla (cría la brasilla o la muda). */
function tocarGaleria(x: number, y: number, inside: boolean): boolean {
  if (galeriaBrasilla === null || !snap) return false;
  const id = galeriaBrasilla;
  galeriaBrasilla = null;
  if (inside) {
    send({ type: "criatura", act: "criar", id, pos: (viewZ * snap.h + y) * snap.w + x });
    feedback.emit("ui.tap", {});
    toast("🔥 La brasilla irá a esa galería.");
  }
  return true;
}
// `?demo=crianza` (y las demás demos): verAnimal(ranura) abre la tarjeta de un animal del nivel visible (capturas).
if (DEMO_PEDIDA)
  (window as unknown as { verAnimal: (id: number) => void }).verAnimal = (id) => {
    const a = animalsOf(snap).find((k) => k.id === id);
    if (a) openAnimal(a);
  };

// --- "Magia y dioses", MD2: los botones de lo arcano (ficha, tarjeta y panel 🗿) llevan su orden en `data-magia`. ---
document.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-magia]");
  if (!b?.dataset.magia) return;
  let cmd: Extract<ToSim, { type: "magia" }>;
  try {
    cmd = JSON.parse(b.dataset.magia) as Extract<ToSim, { type: "magia" }>;
  } catch {
    return;
  }
  if (cmd.type !== "magia") return;
  feedback.emit("ui.tap", {});
  send(cmd);
  if (cmd.act === "borrar") dlgThing.close();
  toast(cmd.act === "vigilia" ? "🕯 Sale su carta: para qué velaría." : cmd.act === "borrar" ? "Se borra la marca." : "✶ Ajuste de lo arcano cambiado.");
  if (cmd.act === "ajuste" && dlgInfo.open) send({ type: "query", what: "pantheon" });
});

// --- "Magia y dioses", MD3: los botones de las reliquias del panel 🗿 llevan su orden en `data-reliquia`. ---
document.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-reliquia]");
  if (!b?.dataset.reliquia) return;
  let cmd: Extract<ToSim, { type: "reliquia" }>;
  try {
    cmd = JSON.parse(b.dataset.reliquia) as Extract<ToSim, { type: "reliquia" }>;
  } catch {
    return;
  }
  if (cmd.type !== "reliquia") return;
  feedback.emit("ui.tap", {});
  send(cmd);
  toast(cmd.act === "sacar" ? "Sale la carta del aviso: sacarla es profanación." : "✦ Sale la carta para consagrar una pieza.");
});

// --- Vista 3D, tramo 3: jugar bien en PC (src/client/pc.ts, con import()): atajos, la línea al pasar el ratón y la
// columna en pantalla ancha. Se pide solo con ratón o pantalla ancha, o con la primera tecla: el celular no la carga.
const pcUi = perezoso(() => import("./client/pc"));
function pcInstalar(m: typeof import("./client/pc")): void {
  m.instalar({
    snap: () => snap,
    colonos: () => colonists,
    viewZ: () => viewZ,
    setZ,
    tool: () => tool,
    herramienta: (t) => (t === "select" ? setTool("select") : pickTool(t)),
    menuConstruir: (on) => {
      if (on && selected !== null && !matchMedia("(min-width: 1200px)").matches) select(null);
      showBuildMenu(on);
    },
    menuAbierto: () => !buildMenu.hidden,
    pausar: () => setPaused(!userPaused),
    velocidad: (i) => ponerVelocidad(i),
    vista3D: () => vista3d.vista,
    cam,
    canvas,
    canvas3D: $<HTMLCanvasElement>("game3d"),
    redibujar: () => (needsDraw = true),
    fichaAbierta: () => selected !== null,
    cerrarFicha: () => select(null),
    tarjeta: dlgThing,
  });
}
function pcCargar(e?: KeyboardEvent): void {
  if (pcUi.m) return;
  void pcUi.cargar().then((m) => {
    pcInstalar(m);
    if (e) m.tecla(e); // la tecla que la pidió también cuenta
  });
}
if (matchMedia("(pointer: fine)").matches || matchMedia("(min-width: 1200px)").matches) pcCargar();
else addEventListener("keydown", function primera(e) {
  if (pcUi.m || e.key === "n" || e.key === "N") return removeEventListener("keydown", primera);
  removeEventListener("keydown", primera);
  pcCargar(e);
});
