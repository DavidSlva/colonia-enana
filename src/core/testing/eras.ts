/**
 * Partidas de prueba de las eras (fase 5; no las usa el juego): la estrategia scriptada con el saber y las eras,
 * jugada bien (indaga) o descuidada, con ganchos para forzar desastres. Lo usan eras.test.ts y eras.slow.test.ts.
 */
import { Sim } from "../sim";
import { registerSystems, type RegisterOptions } from "../systems";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { erasOf, type ErasModule } from "../eras";
import { chronicleOf } from "../events";
import { newStrategy, strategyDay, strategyInquiries, SMALL_SITE, ROOM, type SiteSize, type StrategyState } from "./estrategia";
import { Tile } from "../map";
import type { SiteParams } from "../world/site";

export interface ErasPlay {
  /** Indaga (asigna enanos a las líneas del saber, como un jugador atento). */
  inquire?: boolean;
  /** Descuidada: solo las órdenes del primer día (huerto, escalera, sala) y nada más. */
  careless?: boolean;
  size?: SiteSize;
  /** Lugar (testing/lugares.ts); sin él, el de siempre. */
  site?: SiteParams;
  /** Estrategia adaptada al lugar (huertos junto al agua, caza en el frío), como playSite. */
  adapted?: boolean;
  register?: RegisterOptions;
  /**
   * Paso de era con sentido (2026-12-24): qué responde a "¿Nos asentamos?" (id de la forma, o "no" para "Todavía
   * no"). Sin esto, quien indaga elige la primera forma y la descuidada deja que la carta se elija sola ("Todavía no").
   */
  forma?: string;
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
  const sim = new Sim({ ...(opts.size ?? SMALL_SITE), seed, site: opts.site });
  registerSystems(sim, opts.register);
  const eras = erasOf(sim)!;
  const s = newStrategy(opts.adapted);
  let transitionAt: number | null = null;
  let settledAt: number | null = null;
  let extinctAt: number | null = null;
  const days = Math.round((years * TICKS_PER_YEAR) / TICKS_PER_DAY);
  for (let d = 0; d < days; d++) {
    if (!opts.careless || d === 0) strategyDay(sim, s);
    if (opts.inquire) {
      strategyInquiries(sim);
      strategyHearths(sim, s, eras);
      strategyCrisis(sim, eras);
    }
    if (opts.inquire || opts.forma) strategyPaso(sim, eras, opts.forma);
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

/**
 * REV5-02: jugar bien mira los medidores. Las razones de la energía dicen "hogueras encendidas (1 de 2)": una
 * hoguera más en otra sala cuando la colonia pasa de `enanosPorHoguera` por fuego (con piedra para armarla).
 */
export function strategyHearths(sim: Sim, s: StrategyState, eras: ErasModule): void {
  const per = eras.def.metas.enanosPorHoguera;
  const want = Math.max(1, Math.ceil(sim.agents.alive / per));
  const m = sim.map;
  let have = 0;
  for (const [x0, y0] of s.rooms)
    for (let y = y0; y < y0 + ROOM; y++) for (let x = x0; x < x0 + ROOM; x++) if (m.tiles[m.idx(x, y, 1)] === Tile.Hearth) have++;
  // Lugares: el de siempre en las salas nuevas y, en cualquier sala, abajo (lejos de la fila de huerto y la escalera).
  const spots: [number, number][] = [];
  s.rooms.forEach(([x0, y0], k) => {
    if (k > 0) spots.push([x0 + 8, y0 + 6]);
    spots.push([x0 + 8, y0 + 10], [x0 + 3, y0 + 10]);
  });
  for (const [x, y] of spots) {
    if (have >= want || sim.stock.stone < 3) break;
    if (m.tiles[m.idx(x, y, 1)] !== Tile.Open) continue;
    sim.apply({ type: "hearth", x, y, z: 1 });
    if (m.tiles[m.idx(x, y, 1)] === Tile.Hearth) have++;
  }
}

/**
 * REV5-07: jugar bien lee lo que cada opción de una crisis hace a los medidores (`optionEffects`) y elige la que
 * deja más lejos del umbral al medidor más apretado (empate: la primera, la prudente).
 */
export function strategyCrisis(sim: Sim, eras: ErasModule): void {
  const ms = eras.meters();
  for (const c of sim.cards) {
    if (!c.optionEffects || c.options.length === 0) continue;
    let best = 0;
    let bestV = -Infinity;
    c.optionEffects.forEach((list, k) => {
      let worst = Infinity;
      for (const m of ms) {
        let v = m.value - m.threshold;
        for (const e of list) if (e.meter === m.id) v += e.value;
        worst = Math.min(worst, v);
      }
      if (worst > bestV) {
        bestV = worst;
        best = k;
      }
    });
    sim.apply({ type: "choose", card: c.id, option: best });
  }
}

/** Responde la carta de la pregunta del paso de era: la forma pedida (o la primera); "no" dice "Todavía no". */
export function strategyPaso(sim: Sim, eras: ErasModule, forma?: string): void {
  const c = sim.cards.find((x) => x.id === eras.st.pideCard);
  const nx = eras.nextDef;
  if (!c || !nx) return;
  const k = forma === "no" ? nx.formas.length : Math.max(0, nx.formas.findIndex((f) => f.id === forma));
  sim.apply({ type: "choose", card: c.id, option: k });
}
