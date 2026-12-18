/**
 * Partidas de prueba de las eras (fase 5; no las usa el juego): la estrategia scriptada con el saber y las eras,
 * jugada bien (indaga) o descuidada, con ganchos para forzar desastres. Lo usan eras.test.ts y eras.slow.test.ts.
 */
import { Sim } from "../sim";
import { registerSystems, systemsState, type RegisterOptions } from "../systems";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { installSaber } from "../saber";
import { erasOf, type ErasModule } from "../eras";
import { chronicleOf } from "../events";
import { newStrategy, strategyDay, strategyInquiries, SMALL_SITE, type SiteSize } from "./estrategia";

export interface ErasPlay {
  /** Indaga (asigna enanos a las líneas del saber, como un jugador atento). */
  inquire?: boolean;
  /** Descuidada: solo las órdenes del primer día (huerto, escalera, sala) y nada más. */
  careless?: boolean;
  size?: SiteSize;
  register?: RegisterOptions;
  /** Cada día, después de la estrategia (desastres forzados, cortes). Devuelve true para terminar. */
  daily?: (sim: Sim, day: number, eras: ErasModule) => boolean | void;
}

export interface ErasRun {
  sim: Sim;
  eras: ErasModule;
  /** Año (con decimales) en que empezó la primera transición y en que se entró en la Era del Asentamiento. */
  transitionAt: number | null;
  settledAt: number | null;
  /** Ids de la crónica de las eras, en orden ("era_transicion_inicio", "era_crisis_hambre", "era_cambio"…). */
  log: string[];
  extinctAt: number | null;
  ms: number;
}

export function playEras(seed: number, years: number, opts: ErasPlay = {}): ErasRun {
  const t0 = performance.now();
  const sim = new Sim({ ...(opts.size ?? SMALL_SITE), seed });
  registerSystems(sim, opts.register);
  // El saber lo instala registerSystems cuando está conectado; si no, aquí (mismo orden: al final).
  if (!sim.saber) installSaber(sim, systemsState(sim));
  const eras = erasOf(sim)!;
  const s = newStrategy();
  let transitionAt: number | null = null;
  let settledAt: number | null = null;
  let extinctAt: number | null = null;
  const days = Math.round((years * TICKS_PER_YEAR) / TICKS_PER_DAY);
  for (let d = 0; d < days; d++) {
    if (!opts.careless || d === 0) strategyDay(sim, s);
    if (opts.inquire) strategyInquiries(sim);
    if (opts.daily?.(sim, d, eras)) break;
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    if (transitionAt === null && eras.st.phase === 1) transitionAt = sim.tick / TICKS_PER_YEAR;
    if (settledAt === null && eras.current() === "asentamiento") settledAt = sim.tick / TICKS_PER_YEAR;
    if (sim.agents.alive === 0) {
      extinctAt = sim.tick / TICKS_PER_YEAR;
      break;
    }
  }
  const log = chronicleOf(sim)
    .filter((c) => c.e.startsWith("era_"))
    .map((c) => c.e);
  return { sim, eras, transitionAt, settledAt, log, extinctAt, ms: performance.now() - t0 };
}
