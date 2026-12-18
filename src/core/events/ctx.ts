/**
 * Contexto compartido por el director, los encargos y los efectos: la simulación, el módulo de
 * personas (si está), el estado guardado, las métricas y los ganchos hacia los sistemas.
 */
import type { Sim } from "../sim";
import { People } from "../people";
import { TICKS_PER_DAY } from "../calendar";
import { DIRECTOR_PRESETS, DUREZAS, RITMOS, type Dureza, type Ritmo } from "../../content/director";
import { ColonyMetrics } from "./metrics";
import { EventsState } from "./state";
import type { Lore } from "../lore";

/** Lo que el módulo de eventos necesita de los sistemas (lo arma registerSystems). */
export interface EventHooks {
  /** Mueve a un colono a otra casilla y le corta el trabajo y el camino (derrumbes, inundaciones). */
  relocate(agent: number, pos: number): void;
  /** ¿Está reclutado? */
  drafted(agent: number): boolean;
  /**
   * ¿Hay pronóstico de invierno con déficit (systems/seasons.ts, desde el aviso del verano; con `fromSummerStart`,
   * desde el primer día del verano)? Sin el gancho, no se sabe (false).
   */
  winterShort?(fromSummerStart?: boolean): boolean;
  /** Mata al colono (systems/needs.ts kill) con su causa y la causa de fondo (REV3-07: heridas y frío). */
  kill?(agent: number, cause: string, why: string): void;
  /** ¿Hay alguna hoguera encendida? (calor para un herido con fiebre; REV3-07). */
  litHearth?(): boolean;
}

export const NO_HOOKS: EventHooks = {
  relocate: () => {},
  drafted: () => false,
};

export class EventsCtx {
  readonly people: People | null;
  readonly metrics: ColonyMetrics;
  /** Escuchas del efecto "encargo" (los instala el sistema de encargos). */
  offerGoal: (id: string) => void = () => {};
  /** Tradición oral y espíritus (src/core/lore). Lo instala installEvents; null en pruebas sin él. */
  lore: Lore | null = null;
  /**
   * Era actual, 1 = Piedra Viva (la de `eras` en plantillas, encargos e hitos). La conecta installEras; sin módulo de
   * eras, siempre 1 (AUD5-07).
   */
  eraNum: () => number = () => 1;

  constructor(
    readonly sim: Sim,
    readonly st: EventsState,
    readonly hooks: EventHooks,
  ) {
    this.people = sim.people instanceof People ? sim.people : null;
    this.metrics = new ColonyMetrics(sim, st, this.people);
  }

  get ritmo(): Ritmo {
    return RITMOS.find((r) => r.id === this.st.ritmo) ?? RITMOS.find((r) => r.id === DIRECTOR_PRESETS.ritmoPorDefecto)!;
  }

  get dureza(): Dureza {
    return DUREZAS.find((r) => r.id === this.st.dureza) ?? DUREZAS.find((r) => r.id === DIRECTOR_PRESETS.durezaPorDefecto)!;
  }

  get tick(): number {
    return this.sim.tick;
  }

  get day(): number {
    return Math.floor(this.sim.tick / TICKS_PER_DAY) + 1;
  }

  /** ¿Estamos dentro de la red de seguridad de la dureza? */
  get safetyNet(): boolean {
    return this.day <= this.dureza.redSeguridad;
  }

  flag(name: string): boolean {
    const u = this.st.flags.get(name);
    return u !== undefined && (u < 0 || u > this.sim.tick);
  }

  /** Agente vivo de la persona (-1 si no hay). Requiere metrics.refresh() reciente. */
  agentOf(p: number): number {
    return p >= 0 && p < this.metrics.personAgent.length ? this.metrics.personAgent[p] : -1;
  }

  injured(p: number): boolean {
    const i = this.st.injuries.get(p);
    return !!i && i.u > this.sim.tick;
  }

  resting(p: number): string | null {
    const r = this.st.rests.get(p);
    if (r && r.u > this.sim.tick) return r.m;
    const i = this.st.injuries.get(p);
    if (i && i.g === 1 && i.u > this.sim.tick) return "Convalece de una herida";
    return null;
  }
}
