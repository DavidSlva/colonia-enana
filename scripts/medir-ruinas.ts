/**
 * Medición (no prueba) del cabo «entrar a las ruinas con la caravana»: cuántas ruinas de clanes caídos quedan al
 * alcance de una caravana (`DIAS_MAX` celdas) y qué se hallaría en cada una. Solo el mundo de fuera, estación por
 * estación, 30 años (como medir-vecinos, medir-huellas y medir-aprender), con la colonia pasando de era en los años 2,
 * 10 y 20. Cada año se cuentan las ruinas que se pueden visitar (caídas, sin repoblar, a `DIAS_MAX` o menos); al final,
 * de cada una: si tenía algo que mirar (lo que sabía al caer, con la regla real), si deja pieza con nombre (la regla
 * real `piezaDeRuina`, y si es el artefacto de su pueblo en la historia) y cuántas se volvieron a poblar.
 * Uso: npx vite-node scripts/medir-ruinas.ts -- <calmo|clasico|caotico> <semilla>
 * Escribe una línea JSON.
 */
import { Sim } from "../src/core/sim";
import { registerSystems } from "../src/core/systems";
import { newWorldChoice, siteAt, worldOf, cellDistance } from "../src/core/world";
import { historiaDe, conRuinas } from "../src/core/historia";
import { REAL_SITE } from "../src/core/testing/estrategia";
import { TICKS_PER_SEASON } from "../src/core/calendar";
import type { DificultadId } from "../src/content/dificultad";
import { vecinosOf } from "../src/core/vecinos";
import { exteriorOf } from "../src/core/exterior";
import { erasOf } from "../src/core/eras";
import { DIAS_MAX } from "../src/content/caravanas";
import { piezaDeRuina, artefactoDelPueblo } from "../src/core/vecinos/ruinas";

const args = process.argv.slice(2).filter((a) => a !== "--");
const modo = args[0] as DificultadId;
const seed = Number(args[1]);
const COL = [0, 2, 10, 20];
const ANIOS = 30;

const ch = newWorldChoice(seed);
const sg = ch.suggestions[seed % ch.suggestions.length];
const sim = new Sim({ ...REAL_SITE, seed, site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)) });
registerSystems(sim, { dificultad: modo });
const v = vecinosOf(sim)!;
const w = worldOf(sim)!;
const ex = exteriorOf(sim)!;
const cerca = (c: number) => {
  const k = w.world.clans[c];
  return !!k && cellDistance(sg.x, sg.y, k.x, k.y) <= DIAS_MAX;
};
const visitables = () => w.world.clans.filter((k) => w.gone[k.id] && v.fichas[k.id]?.ru === undefined && cerca(k.id)).map((k) => k.id);
let primerAnio = -1;
let maxVisitables = 0;
const porAnio: number[] = [];
for (let q = 1; q <= ANIOS * 4; q++) {
  sim.tick = q * TICKS_PER_SEASON;
  const anio = Math.floor((q - 1) / 4);
  erasOf(sim)!.st.era = COL.filter((a) => a <= anio).length - 1;
  w.runSeason();
  ex.estacion();
  v.estacion();
  sim.cards = [];
  if (q % 4 === 0) {
    const n = visitables().length;
    porAnio.push(n);
    maxVisitables = Math.max(maxVisitables, n);
    if (n && primerAnio < 0) primerAnio = anio + 1;
  }
}
const ruinas = visitables();
const cayeronCerca = w.world.clans.filter((k) => w.gone[k.id] && cerca(k.id)).length;
let conSaber = 0, conPieza = 0, deHistoria = 0, sabiaEra = 0;
for (const c of ruinas) {
  const f = v.fichas[c];
  if (v.saberesDe(c).length) conSaber++;
  sabiaEra += f.e;
  const art = artefactoDelPueblo(sim, c);
  const p = piezaDeRuina(w.world.seed, c, f, w.world.clans[c].values[7] ?? 0, art);
  if (p) conPieza++;
  if (p && p.art >= 0) deHistoria++;
}
console.log(
  JSON.stringify({
    modo, seed, ruinas: ruinas.length, cayeronCerca, repobladasCerca: cayeronCerca - ruinas.length, primerAnio, maxVisitables, porAnio: porAnio.join(","),
    conSaber, conPieza, deHistoria, eraMediaAlCaer: ruinas.length ? +(sabiaEra / ruinas.length).toFixed(1) : 0,
  }),
);
