/**
 * Medición (no prueba): partidas sin órdenes con el armado de src/core/autonomia-comida.slow.test.ts, en un modo, y
 * lo que mata o saca a cada enano. No cambia la partida: solo envuelve recordDeath, agents.remove, addCard y la crónica.
 * Uso: npx vite-node scripts/medir-caos.ts -- <calmo|clasico|caotico> <semilla> <años>
 * Escribe una línea JSON por partida en la salida.
 */
import { Sim } from "../src/core/sim";
import { registerSystems } from "../src/core/systems";
import { partidaNueva } from "../src/core/systems/autonomia";
import { newWorldChoice, siteAt } from "../src/core/world";
import { historiaDe, conRuinas } from "../src/core/historia";
import { REAL_SITE } from "../src/core/testing/estrategia";
import { TICKS_PER_DAY } from "../src/core/calendar";
import { eventsOf } from "../src/core/events";
import { huertosOf } from "../src/core/systems/huertos";
import { Activity, Tier } from "../src/core/agents";
import type { DificultadId } from "../src/content/dificultad";

Error.stackTraceLimit = 40;
const args = process.argv.slice(2).filter((a) => a !== "--");
const modo = args[0] as DificultadId;
const seed = Number(args[1]);
const anios = Number(args[2] ?? 1);

function origen(stack: string): string[] {
  return stack
    .split("\n")
    .slice(1)
    .map((l) => l.match(/src\/core\/([^?:)]+)/)?.[1])
    .filter((f): f is string => !!f && !f.startsWith("people/people") && !f.startsWith("agents") && !f.startsWith("systems/needs") && !f.startsWith("sim.ts"))
    .filter((f, i, a) => a.indexOf(f) === i)
    .slice(0, 4);
}

const t0 = performance.now();
const ch = newWorldChoice(seed);
const sg = ch.suggestions[seed % ch.suggestions.length];
const sim = new Sim({ ...REAL_SITE, seed, site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)) });
registerSystems(sim, { dificultad: modo });
partidaNueva(sim);
const day = () => Math.floor(sim.tick / TICKS_PER_DAY);

const muertes: { d: number; causa: string; why?: string; de: string[]; edad?: number }[] = [];
const idas: { d: number; de: string[] }[] = [];
const hechos: Record<string, number> = {};
const cartas: Record<string, number> = {};
const textos: { d: number; s: string; x?: string }[] = [];

const pe = sim.people!;
const rd = pe.recordDeath.bind(pe);
pe.recordDeath = (id: number, cause: string) => {
  muertes.push({ d: day(), causa: cause, de: origen(new Error().stack ?? ""), edad: pe.ageOf(id), pid: id } as never);
  return rd(id, cause);
};
const ag = sim.agents;
const rm = ag.remove.bind(ag);
ag.remove = (a: number) => {
  if (isAlive(a)) idas.push({ d: day(), de: origen(new Error().stack ?? "") });
  rm(a);
};
function isAlive(a: number): boolean {
  return ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead;
}
const ac = sim.addCard.bind(sim);
sim.addCard = (c) => {
  const k = `${(c as { tone?: string }).tone ?? ""}|${c.title}`;
  cartas[k] = (cartas[k] ?? 0) + 1;
  return ac(c);
};
if (sim.cronica) {
  const cr = sim.cronica;
  const rec = cr.record.bind(cr);
  cr.record = (h) => {
    const s = h.s ? h.s.split(":").slice(0, 3).join(":") : "";
    const key = `${h.k}${s ? "|" + s : ""}`;
    hechos[key] = (hechos[key] ?? 0) + 1;
    if (h.k !== 1 && h.k !== 5 && h.k !== 6 && h.k !== 12 && h.k !== 13 && h.k !== 17 && h.k !== 11 && textos.length < (process.env.TEXTOS ? 100000 : 400))
      textos.push({ d: day(), s: key, ...(h.x ? { x: h.x.slice(0, 140) } : {}) });
    return rec(h);
  };
}

let podrido = 0;
const hu = huertosOf(sim);
if (hu) {
  const ro = hu.rotted.bind(hu);
  hu.rotted = (n: number) => {
    podrido += n;
    ro(n);
  };
}
const vivosAnio: number[] = [];
const serie: [number, number, number][] = [];
let cae = -1;
let maxVivos = ag.alive;
const dias = 365 * anios;
for (let d = 0; d < dias; d++) {
  for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
  if (ag.alive > maxVivos) maxVivos = ag.alive;
  if (d % 5 === 0) serie.push([d, ag.alive, sim.stock.food]);
  if ((d + 1) % 365 === 0) vivosAnio.push(ag.alive);
  if (ag.alive <= 0) {
    cae = d + 1;
    break;
  }
}
const ev = eventsOf(sim);
for (const m of muertes as (typeof muertes[number] & { pid?: number })[]) {
  if (m.pid !== undefined) m.why = ev?.state.deathWhy.get(m.pid);
}
console.log(
  JSON.stringify({ modo, seed, anios, lugar: sim.site.placeName, cae, vivos: ag.alive, maxVivos, vivosAnio, podrido, serie, muertes, idas, hechos, cartas, textos, ms: Math.round(performance.now() - t0) }),
);
