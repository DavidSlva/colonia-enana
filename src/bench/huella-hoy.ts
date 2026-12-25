/** Huella de partidas de hoy (128 × 128 × 10) para comparar antes y después de un cambio del motor del mapa. */
import { Sim } from "../core/sim";
import { registerSystems } from "../core/systems";
import { stateHash } from "../core/hash";
import { saveSim, loadSim } from "../core/save";
import { TICKS_PER_DAY } from "../core/calendar";
declare const process: { argv: string[] };
const dias = Number(process.argv[2] ?? 3);
for (const seed of [1, 7, 2026]) {
  const sim = new Sim({ seed });
  registerSystems(sim, JSON.parse((globalThis as unknown as { process: { env: Record<string, string> } }).process.env.OPTS ?? "{}"));
  const out: string[] = [];
  for (let d = 0; d < dias; d++) {
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    out.push(stateHash(sim).toString(16));
  }
  const b = loadSim(saveSim(sim));
  registerSystems(b);
  console.log(seed, out.join(" "), "carga", stateHash(b).toString(16));
}
