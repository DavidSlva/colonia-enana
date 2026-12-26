/**
 * Parte 5: variantes `p4` (sin la parte 5: «hambriento» nunca cuenta y los que llegan con hambre no traen nada) y `p5`;
 * el 3.er argumento `sin` corre la partida sin sequías (`{ sequia: false }`), para ver cuánto cambia el hambre de siempre.
 * Medición (no prueba) de las sequías, parte 4: partidas sin órdenes en un lugar sugerido (el armado de
 * scripts/medir-caos.ts), en un modo y 8 años; "forzada" agrega la sequía más larga del modo desde la primavera del año 3.
 * Variantes: `p3` (sin la parte 4: sin asaltos ni hambre en las ganas), `p1` (peso de la negativa sin respuesta 1) y
 * `p05` (0,5). No cambia la partida salvo la variante: solo envuelve recordDeath y la crónica.
 * Uso: npx vite-node scripts/medir-sequia.ts -- <calmo|clasico|caotico> <semilla> <con|forzada> <p3|p1|p05> [años]
 * Escribe una línea JSON.
 */
import { Sim } from "../src/core/sim";
import { registerSystems } from "../src/core/systems";
import { partidaNueva } from "../src/core/systems/autonomia";
import { newWorldChoice, siteAt } from "../src/core/world";
import { historiaDe, conRuinas } from "../src/core/historia";
import { REAL_SITE } from "../src/core/testing/estrategia";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../src/core/calendar";
import type { DificultadId } from "../src/content/dificultad";
import { forzarSequia, sequiaOf } from "../src/core/sequia";
import { exteriorOf } from "../src/core/exterior";
import { enfermeriaOf } from "../src/core/enfermeria";
import { stateHash } from "../src/core/hash";

const args = process.argv.slice(2).filter((a) => a !== "--");
const modo = args[0] as DificultadId;
const seed = Number(args[1]);
const forzada = args[2] === "forzada";
const sinSequia = args[2] === "sin";
const variante = args[3] ?? "p1";
const anios = Number(args[4] ?? 8);

const ch = newWorldChoice(seed);
const sg = ch.suggestions[seed % ch.suggestions.length];
const sim = new Sim({ ...REAL_SITE, seed, site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)) });
registerSystems(sim, { dificultad: modo, ...(sinSequia ? { sequia: false } : {}) });
partidaNueva(sim);
const sq = sequiaOf(sim);
const ex = exteriorOf(sim);
if (sq && variante === "p05") sq.vecinos.pesoSinRespuesta = 0.5;
if (ex?.sequiaHook && variante === "p3") {
  delete ex.sequiaHook.asalto;
  delete ex.sequiaHook.hambreDe;
}
const enf = enfermeriaOf(sim);
let enfermos = 0;
let enfHambre = 0;
let llegan = 0;
if (enf) {
  const m = enf.males;
  if (variante === "p4") {
    m.hambriento = () => false;
    m.lleganConHambre = () => {};
  }
  const en = m.enfermar.bind(m);
  m.enfermar = (p, mal, causa, de) => {
    const ok = en(p, mal, causa, de);
    if (ok) {
      enfermos++;
      if (m.hambriento(p)) enfHambre++;
      if (/flacos de hambre/.test(causa)) llegan++;
    }
    return ok;
  };
}
let enfermedad = 0;
const day = () => Math.floor(sim.tick / TICKS_PER_DAY);
const hechos: Record<string, number> = {};
let hambre = 0;
const pe = sim.people!;
const rd = pe.recordDeath.bind(pe);
pe.recordDeath = (id: number, cause: string) => {
  if (/hambre/i.test(cause)) hambre++;
  if (cause === "enfermedad") enfermedad++;
  return rd(id, cause);
};
if (sim.cronica) {
  const cr = sim.cronica;
  const rec = cr.record.bind(cr);
  cr.record = (h) => {
    if (h.s && (h.s.startsWith("sequia:") || h.s.startsWith("guerra:declara") || h.s.startsWith("exterior:hueste"))) hechos[h.s] = (hechos[h.s] ?? 0) + 1;
    return rec(h);
  };
}
const DUR: Record<string, number> = { calmo: 1, clasico: 2, caotico: 3 };
let cayo = -1;
const fin = anios * TICKS_PER_YEAR;
while (sim.tick < fin) {
  if (forzada && sim.tick === 2 * TICKS_PER_YEAR + 1 && sq && !sq.act) forzarSequia(sim, DUR[modo] ?? 1, 1);
  sim.step();
  if (sim.agents.alive === 0 && cayo < 0) {
    cayo = day();
    break;
  }
}
let negamos = 0, solas = 0;
if (sq) for (const r of sq.vecinos.guardar()) (negamos += r[2]), (solas += r[6] ?? 0);
console.log(
  JSON.stringify({
    modo, seed, forzada: args[2], variante, cayo, enfermos, enfHambre, llegan, enfermedad, hash: stateHash(sim), vivos: sim.agents.alive, hambre, negamos, solas,
    sequias: (sq?.hist.length ?? 0) + (sq?.act ? 1 : 0),
    asaltos: hechos["sequia:asalto:viene"] ?? 0,
    guerrasSoltadas: hechos["sequia:asalto:guerra"] ?? 0,
    guerras: hechos["guerra:declara"] ?? 0,
    saqueos: hechos["sequia:asalto:saqueo"] ?? 0,
    cerrados: hechos["sequia:asalto:cerrado"] ?? 0,
    dados: (hechos["sequia:asalto:dado"] ?? 0) + (hechos["sequia:asalto:regalo"] ?? 0),
  }),
);
