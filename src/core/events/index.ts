/**
 * Módulo de eventos: métricas de la colonia, director de eventos v1, encargos e hitos, efectos con
 * duración (pensamientos de eventos, heridas, pausas) y crónica. Ejecuta el contenido de src/content.
 *
 *   installEvents(sim, opts, hooks)   lo instala registerSystems (src/core/systems/index.ts), después
 *                                     del módulo de personas. Restaura el bloque "eventos" si lo hay.
 *
 * Sistemas (escalonados; tick mod 10 = 1, donde no corre ningún otro sistema de período 10):
 *   eventos-encargos   cada GOALS_PERIOD (10)    encargos e hitos (cumplidos, vencidos, relleno)
 *   eventos-director   cada periodoTicks (300)   director (ritmo, gravedad, candidatos, cartas)
 *   tradicion          cada 300 (tick % 300 = 2)  relatos que se cuentan y olvidan, espíritus (src/core/lore)
 * Órdenes: "choose" (respuesta a una carta del director), "discard_goal" (descartar un encargo),
 * "farm" (solo marca el mapa como cambiado para las métricas).
 *
 * Determinismo: azar solo de sim.stream("director"), sim.stream("director-dado") (clásico y Desquiciado) y sim.stream("encargos"); colonos en orden de id;
 * enteros. El estado completo entra en el guardado (bloque "eventos") y en stateHash.
 */
import type { Sim } from "../sim";
import type { Reason } from "../people/api";
import { DIRECTOR_PRESETS, DUREZAS, RITMOS } from "../../content/director";
import type { Metrica } from "../../content/types";
import { EventsCtx, NO_HOOKS, type EventHooks } from "./ctx";
import { Director } from "./director";
import { Goals, GOALS_PERIOD, type GoalView } from "./goals";
import { EventsState, type ChronicleEntry } from "./state";
import { METRICAS } from "./metrics";
import { installLore } from "../lore";
import { runWounds, WOUNDS_PERIOD } from "./heridas";

export { EventsState, EVENTS_FORMAT } from "./state";
export { Director, TEMPLATES, phaseOf, budget } from "./director";
export { Goals, METAS, MAX_OFFERED, type GoalView } from "./goals";
export { METRICAS, ColonyMetrics } from "./metrics";
export { cumple, cumpleTodas, elegirActores, matches } from "./conditions";
export { applyEffects, applyEffect } from "./effects";
export { fillText } from "./text";
export type { EventHooks } from "./ctx";
export { LORE_BLOB, parseLoreBlob, loreOf, storiesOf, traditionView, pantheonView, beliefOf, type StoryView, type SpiritView } from "../lore";

export const EVENTS_BLOB = "eventos";
/** Desfase de los sistemas de eventos: corren cuando tick % 10 === 5. */
const GOALS_OFFSET = 9;
const DIRECTOR_OFFSET = DIRECTOR_PRESETS.periodoTicks - 1;

export interface EventsOptions {
  /** Ritmo del director (id de RITMOS). Por defecto, Viejo Martillo. Se ignora al restaurar. */
  ritmo?: string;
  /** Dureza (id de DUREZAS). Por defecto, Crónica. Se ignora al restaurar. */
  dureza?: string;
  /** false: no hay director (solo métricas, encargos y efectos). */
  director?: boolean;
  /** false: no hay encargos. */
  goals?: boolean;
}

export class EventsModule {
  readonly director: Director;
  readonly goals: Goals;
  constructor(
    readonly sim: Sim,
    readonly ctx: EventsCtx,
  ) {
    this.director = new Director(ctx, sim.stream("director"));
    sim.autoOption = (cardId) => this.director.autoOption(cardId);
    this.goals = new Goals(ctx, sim.stream("encargos"));
  }
  get state(): EventsState {
    return this.ctx.st;
  }
}

const modules = new WeakMap<Sim, EventsModule>();

/** Módulo de eventos de una simulación (undefined si no se instaló). */
export function eventsOf(sim: Sim): EventsModule | undefined {
  return modules.get(sim);
}

/** Lee y valida un bloque guardado sin instalar nada (lanza Error si está dañado). */
export function parseEventsBlob(buf: ArrayBuffer): EventsState {
  return EventsState.deserialize(buf);
}

export function installEvents(sim: Sim, opts: EventsOptions = {}, hooks: EventHooks = NO_HOOKS, restored?: EventsState): EventsModule {
  let st = restored;
  const blob = sim.restoreBlobs?.[EVENTS_BLOB];
  if (!st && blob) st = EventsState.deserialize(blob);
  if (blob) delete sim.restoreBlobs![EVENTS_BLOB];
  if (!st) {
    st = new EventsState();
    if (opts.ritmo && RITMOS.some((r) => r.id === opts.ritmo)) st.ritmo = opts.ritmo;
    if (opts.dureza && DUREZAS.some((d) => d.id === opts.dureza)) st.dureza = opts.dureza;
  }
  const ctx = new EventsCtx(sim, st, hooks);
  const mod = new EventsModule(sim, ctx);
  modules.set(sim, mod);
  // Tradición oral y espíritus (bloque "tradicion"): ve la crónica y completa {espiritu} y {relato}.
  ctx.lore = installLore(ctx);
  const people = ctx.people;
  if (people) {
    people.moodHook = (p: number, tick: number, out?: Reason[]) => {
      let s = 0;
      const list = st!.thoughts.get(p);
      if (list)
        for (const t of list) {
          if (t.u <= tick) continue;
          s += t.v;
          if (out) out.push({ label: t.l, value: t.v, untilTick: t.u });
        }
      const inj = st!.injuries.get(p);
      if (inj && inj.u > tick) {
        const v = inj.g ? -10 : -4;
        s += v;
        const label = inj.f !== undefined ? "Tiene fiebre: la herida empeoró" : inj.g ? "Herida grave: necesita reposo" : "Está herido";
        if (out) out.push({ label, value: v, untilTick: inj.u });
      }
      return s;
    };
    people.restHook = (p: number) => ctx.resting(p);
    people.deathWhyHook = (p: number) => st!.deathWhy.get(p);
  }
  sim.onCommand("choose", (_s, cmd) => {
    if (cmd.type === "choose") mod.director.choose(cmd.card, cmd.option);
  });
  sim.onCommand("discard_goal", (_s, cmd) => {
    if (cmd.type === "discard_goal") mod.goals.discard(cmd.goal);
  });
  sim.onCommand("farm", (_s, cmd) => {
    if (cmd.type === "farm") ctx.metrics.markDirty(cmd.z);
  });
  // Sin nadie vivo no se cumplen encargos ni hay eventos ("Un huerto por boca" con 0 bocas; REV4-12). La carta de
  // "Fin de un capítulo" sale de needs.ts.
  if (opts.goals !== false)
    sim.addSystem({ name: "eventos-encargos", period: GOALS_PERIOD, offset: GOALS_OFFSET, run: () => sim.agents.alive > 0 && mod.goals.run() });
  if (opts.director !== false)
    sim.addSystem({
      name: "eventos-director",
      period: DIRECTOR_PRESETS.periodoTicks,
      offset: DIRECTOR_OFFSET,
      run: () => sim.agents.alive > 0 && mod.director.run(),
    });
  // Heridas que se complican (fiebre) y su desenlace (REV3-07, heridas.ts).
  sim.addSystem({ name: "eventos-heridas", period: WOUNDS_PERIOD, offset: 37, run: () => runWounds(ctx) });
  sim.saveHooks.set(EVENTS_BLOB, () => st!.serialize());
  return mod;
}

// ---------------------------------------------------------------------------------------------
// Vistas para la interfaz (datos simples, se pueden mandar por postMessage)
// ---------------------------------------------------------------------------------------------

/** Encargos a la vista (hasta 3), en orden de urgencia. */
export function goalsView(sim: Sim): GoalView[] {
  return modules.get(sim)?.goals.offeredView() ?? [];
}

/** Hitos de la era: cumplidos y a la vista. */
export function hitosView(sim: Sim): GoalView[] {
  return modules.get(sim)?.goals.hitosView() ?? [];
}

/** Crónica (de la más vieja a la más nueva). */
export function chronicleOf(sim: Sim): readonly ChronicleEntry[] {
  return modules.get(sim)?.state.chronicle ?? [];
}

/** Todas las métricas de la colonia (para pistas y depuración). */
export function colonyMetrics(sim: Sim): Record<Metrica, number> {
  const mod = modules.get(sim);
  const out = {} as Record<Metrica, number>;
  if (!mod) return out;
  mod.ctx.metrics.refresh();
  for (const m of METRICAS) out[m] = mod.ctx.metrics.get(m);
  return out;
}

