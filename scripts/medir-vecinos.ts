/**
 * Medición (no prueba) de las ciudades vecinas, parte 1: partida sin órdenes en un lugar sugerido (el armado de
 * scripts/medir-sequia.ts), en un modo y N años. Cuenta, de los vecinos: eras al final, pasos de era, quiebras (crisis),
 * caídas (ruinas), ruinas repobladas, ciudades nuevas, olvidos, cuántas veces un vecino nos adelanta (sube a una era
 * más alta que la nuestra) y cuántos van adelante al final; de la colonia: si cayó (día) y los vivos.
 * `sin` como 3.er argumento corre la misma partida con `{ vecinos: false }` (para ver si cambia la caída de la colonia).
 * Uso: npx vite-node scripts/medir-vecinos.ts -- <calmo|clasico|caotico> <semilla> [con|sin] [años]
 * Escribe una línea JSON.
 */
import { Sim } from "../src/core/sim";
import { registerSystems } from "../src/core/systems";
import { partidaNueva } from "../src/core/systems/autonomia";
import { newWorldChoice, siteAt, worldOf } from "../src/core/world";
import { historiaDe, conRuinas } from "../src/core/historia";
import { REAL_SITE } from "../src/core/testing/estrategia";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../src/core/calendar";
import type { DificultadId } from "../src/content/dificultad";
import { vecinosOf } from "../src/core/vecinos";
import { erasOf } from "../src/core/eras";
import { Hito } from "../src/content/vecinos";

const args = process.argv.slice(2).filter((a) => a !== "--");
const modo = args[0] as DificultadId;
const seed = Number(args[1]);
const sin = args[2] === "sin";
const anios = Number(args[3] ?? 8);

const ch = newWorldChoice(seed);
const sg = ch.suggestions[seed % ch.suggestions.length];
const sim = new Sim({
  ...REAL_SITE,
  seed,
  site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)),
});
registerSystems(sim, { dificultad: modo, ...(sin ? { vecinos: false } : {}) });
partidaNueva(sim);
const v = vecinosOf(sim);
const w = worldOf(sim)!;
const eras0 = v ? v.fichas.map((f) => f.e) : [];
let adelantan = 0;
let costo = 0;
if (v) {
  const est = v.estacion.bind(v);
  v.estacion = () => {
    const antes = v.fichas.map((f) => f.e);
    const t0 = performance.now();
    est();
    costo = Math.max(costo, performance.now() - t0);
    const col = erasOf(sim)?.st.era ?? 0;
    v.fichas.forEach((f, i) => {
      if (i < antes.length && f.e > antes[i] && f.e > col) adelantan++;
    });
  };
}
let cayo = -1;
const fin = anios * TICKS_PER_YEAR;
while (sim.tick < fin) {
  sim.step();
  if (sim.agents.alive === 0 && cayo < 0) {
    cayo = Math.floor(sim.tick / TICKS_PER_DAY);
    break;
  }
}
const cuenta = (k: Hito) =>
  v
    ? v.fichas.reduce((n, f) => n + f.h.filter((x) => x[1] === k).length, 0)
    : 0;
const col = erasOf(sim)?.st.era ?? 0;
const vivosC = w.world.clans.filter((c) => !w.gone[c.id]);
console.log(
  JSON.stringify({
    modo,
    seed,
    sin,
    cayo,
    vivos: sim.agents.alive,
    eraColonia: col,
    eras0,
    eras: v ? vivosC.map((c) => v.fichas[c.id].e) : [],
    clanes: vivosC.length,
    pasos: cuenta(Hito.SubeEra),
    quiebras: cuenta(Hito.Quiebra),
    caen: cuenta(Hito.Cae),
    repobladas: cuenta(Hito.Refundada),
    nacen: cuenta(Hito.Nace),
    olvidan: cuenta(Hito.Olvida),
    murallas: cuenta(Hito.Muralla),
    adelantan,
    adelanteAlFinal: v
      ? vivosC.filter((c) => v.fichas[c.id].e > col).length
      : 0,
    costoMs: Math.round(costo * 1000) / 1000,
  }),
);
