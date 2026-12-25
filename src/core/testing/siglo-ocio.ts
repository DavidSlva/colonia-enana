/**
 * El siglo de la prueba del tramo 5 de la autonomía (src/core/siglo-ocio.slow.test.ts): la estrategia de siempre en
 * 64×64×4 con 10 colonos, en "Hacen mucho", con o sin el puesto del día y el rato libre. Aparte para poder correr un
 * tramo corto sin las pruebas del siglo.
 */
import { Sim } from "../sim";
import { registerSystems, type RegisterOptions } from "../systems";
import { partidaNueva } from "../systems/autonomia";
import { newStrategy, strategyDay } from "./estrategia";
import { People } from "../people";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";

/** Las cinco semillas del siglo (siglo.slow.test.ts). */
export const SEEDS = [2026, 11, 7, 1, 2];
export const ANIOS = 100;
/** "con" el tramo 5 o "sin" él (`{ puestos: false }`: main). */
export type Variante = "con" | "sin";

export interface Siglo {
  parejas: number;
  hijos: number;
  saberes: number;
  vivos: number;
  extinta: number | null;
  ms: number;
}

export function jugarSiglo(seed: number, v: Variante, anios = ANIOS): Siglo {
  const t0 = performance.now();
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10 });
  const opts: RegisterOptions = v === "sin" ? { puestos: false } : {};
  registerSystems(sim, opts);
  partidaNueva(sim);
  const s = newStrategy();
  const people = sim.people as People;
  const vistas = new Set<number>();
  const dias = anios * (TICKS_PER_YEAR / TICKS_PER_DAY);
  let extinta: number | null = null;
  for (let d = 0; d < dias; d++) {
    strategyDay(sim, s);
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    if (d % 10 === 0 || sim.agents.alive === 0)
      for (let p = 0; p < people.count; p++) {
        if (people.dead[p]) continue;
        const q = people.livingPartner(p);
        if (q > p) vistas.add(p * 65536 + q);
      }
    if (sim.agents.alive === 0) {
      extinta = sim.tick / TICKS_PER_YEAR;
      break;
    }
  }
  let hijos = 0;
  for (let p = 0; p < people.count; p++) if (people.mother[p] > 0 && people.born[p] > 0) hijos++;
  const r: Siglo = {
    parejas: vistas.size,
    hijos,
    saberes: sim.saber?.counts().known ?? 0,
    vivos: sim.agents.alive,
    extinta,
    ms: Math.round(performance.now() - t0),
  };
  console.log(
    `${v} semilla ${seed}: parejas ${r.parejas} | hijos ${r.hijos} | saberes ${r.saberes} | vivos ${r.vivos}` +
      `${extinta !== null ? ` (extinta en el año ${extinta.toFixed(1)})` : ""} | ${Math.round(r.ms / 1000)} s`,
  );
  return r;
}

