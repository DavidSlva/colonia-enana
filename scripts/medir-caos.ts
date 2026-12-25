/**
 * Medición (no prueba): partidas sin órdenes con el armado de src/core/autonomia-comida.slow.test.ts, en un modo, y
 * lo que mata o saca a cada enano. No cambia la partida: solo envuelve recordDeath, agents.remove, addCard y la crónica.
 * Uso: npx vite-node scripts/medir-caos.ts -- <calmo|clasico|caotico> <semilla> <años> [hoguera]
 * Escribe una línea JSON por partida en la salida.
 *
 * `diag` (rama caos-errores) junta, sin cambiar la partida, lo que pide cada cadena para dispararse: hogueras y objetos
 * de la despensa, rabietas con lo que pide la furia (cólera, estrés, odio), la opinión más baja, heridas graves y
 * fiebres, males agravados en débiles, y las ganas de guerra más altas. Con `hoguera` (cuarto argumento) el jugador da
 * UNA orden el día 0: la primera hoguera junto al primero de la colonia (la partida nueva empieza sin fuego y, sin
 * ella, no hay hoguera vieja para la despensa ni chispa para el incendio). Esa variante sí cambia la partida.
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
import { stoneAgeOf } from "../src/core/systems/stoneage";
import { vistaOf, OBJ_ESTANTES, OBJ_VASIJAS } from "../src/core/systems/vista";
import { Tile } from "../src/core/map";
import { Break, F, NUM_FACETS } from "../src/core/people/data";
import { FURIA } from "../src/content/caos";
import { enfermeriaOf } from "../src/core/enfermeria";
import { guerraOf } from "../src/core/guerra";

Error.stackTraceLimit = 40;
const args = process.argv.slice(2).filter((a) => a !== "--");
const modo = args[0] as DificultadId;
const seed = Number(args[1]);
const anios = Number(args[2] ?? 1);
const conHoguera = args[3] === "hoguera";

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
if (conHoguera) {
  // La orden del jugador: una hoguera a 2..5 casillas del primero (como el arreglo de la demo en worker.ts).
  const st = stoneAgeOf(sim);
  const m = sim.map, p0 = sim.agents.pos[0];
  const x0 = m.xOf(p0), y0 = m.yOf(p0), z0 = m.zOf(p0);
  for (let r = 2; r < 6 && st && !st.hearthPos.length; r++)
    for (let dy = -r; dy <= r && !st.hearthPos.length; dy++)
      for (let dx = -r; dx <= r && !st.hearthPos.length; dx++)
        if (m.inBounds(x0 + dx, y0 + dy, z0) && m.tiles[m.idx(x0 + dx, y0 + dy, z0)] === Tile.Open) sim.apply({ type: "hearth", x: x0 + dx, y: y0 + dy, z: z0 });
}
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
// ---- diag: lo que pide cada cadena (solo mira; no cambia la partida)
const diag = {
  hogueras: 0, diasHoguera: 0, diasDespensa: 0, diasDespensaHumeda: 0,
  rabietas: 0, rabColera: 0, rabEstres: 0, rabOdio: 0, rabTodo: 0, opinionMin: 0, estresMax: 0,
  graves: 0, fiebres: 0, agravados: 0, agravadosDebiles: 0,
  ganasMax: 0, metaMax: 0, metaRazonMax: 0,
  /** Las partes de la meta más alta (k:p), para ver qué empuja las ganas. */
  partesMax: "" as string,
  /** La riqueza más alta que vieron los clanes (la métrica "riqueza" del director). */
  riquezaMax: 0,
};
const ppAny = pe as unknown as {
  count: number; dead: Uint8Array; facet: Uint8Array; stressOf(p: number): number; opinion(a: number, b: number): number;
  startBreak(p: number, b: number): void;
};
const sbk = ppAny.startBreak.bind(ppAny);
ppAny.startBreak = (p: number, b: number) => {
  if (b === Break.Rabieta) {
    let peor = 999;
    for (let q = 0; q < ppAny.count; q++) if (q !== p && !ppAny.dead[q]) peor = Math.min(peor, ppAny.opinion(p, q));
    const col = ppAny.facet[p * NUM_FACETS + F.colera] >= FURIA.colera, est = ppAny.stressOf(p) >= FURIA.estres, odio = peor <= FURIA.odio;
    diag.rabietas++;
    if (col) diag.rabColera++;
    if (est) diag.rabEstres++;
    if (odio) diag.rabOdio++;
    if (col && est && odio) diag.rabTodo++;
  }
  return sbk(p, b);
};
const males = (enfermeriaOf(sim) as unknown as { males?: { agravar(p: number, x: unknown, deb: string): void } } | undefined)?.males;
if (males) {
  const agv = males.agravar.bind(males);
  males.agravar = (p: number, x: unknown, deb: string) => {
    diag.agravados++;
    if (deb) diag.agravadosDebiles++;
    return agv(p, x, deb);
  };
}
const vistos = new Set<string>();
function mirarDia(): void {
  const sa = stoneAgeOf(sim);
  if (sa) {
    diag.hogueras = Math.max(diag.hogueras, sa.hearthPos.length);
    if (sa.hearthFuel.some((f) => f > 0)) diag.diasHoguera++;
  }
  const vi = vistaOf(sim);
  const o = vi?.objeto(OBJ_ESTANTES) ?? vi?.objeto(OBJ_VASIJAS);
  if (o) {
    diag.diasDespensa++;
    const m = sim.map;
    let hum = false;
    for (let dy = -2; dy <= 2 && !hum; dy++)
      for (let dx = -2; dx <= 2 && !hum; dx++) {
        const x = m.xOf(o.pos) + dx, y = m.yOf(o.pos) + dy, z = m.zOf(o.pos);
        if (m.inBounds(x, y, z) && m.tiles[m.idx(x, y, z)] === Tile.Water) hum = true;
      }
    if (hum) diag.diasDespensaHumeda++;
  }
  for (let p = 0; p < ppAny.count; p++) {
    if (ppAny.dead[p]) continue;
    diag.estresMax = Math.max(diag.estresMax, ppAny.stressOf(p));
  }
  if (day() % 10 === 0)
    for (let p = 0; p < ppAny.count; p++)
      if (!ppAny.dead[p]) for (let q = 0; q < ppAny.count; q++) if (q !== p && !ppAny.dead[q]) diag.opinionMin = Math.min(diag.opinionMin, ppAny.opinion(p, q));
  const inj = eventsOf(sim)?.state.injuries as Map<number, { g: number; u: number; w?: number }> | undefined;
  if (inj)
    for (const [p, h] of inj) {
      const k = `${p}:${h.u}`;
      if (h.g === 1 && !vistos.has(k)) (vistos.add(k), diag.graves++);
      if (h.w !== undefined && !vistos.has(`w${p}:${h.w}`)) (vistos.add(`w${p}:${h.w}`), diag.fiebres++);
    }
  const g = guerraOf(sim) as unknown as { esc: { g: number }[]; partes: Map<number, { k: string; p: number }[]> } | undefined;
  diag.riquezaMax = Math.max(diag.riquezaMax, eventsOf(sim)?.ctx.metrics.get("riqueza") ?? 0);
  if (g) {
    for (const e of g.esc) diag.ganasMax = Math.max(diag.ganasMax, e.g);
    for (const ps of g.partes.values()) {
      const m = Math.max(0, Math.min(100, ps.reduce((a, b) => a + b.p, 0)));
      if (m > diag.metaMax) diag.partesMax = ps.map((x) => `${x.k}:${x.p}`).join(" ");
      diag.metaMax = Math.max(diag.metaMax, m);
      if (ps.some((x) => ["agravio", "sangre", "rencor", "codicia", "fe"].includes(x.k) && x.p >= 10)) diag.metaRazonMax = Math.max(diag.metaRazonMax, m);
    }
  }
}
const vivosAnio: number[] = [];
const serie: [number, number, number][] = [];
let cae = -1;
let maxVivos = ag.alive;
const dias = 365 * anios;
for (let d = 0; d < dias; d++) {
  for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
  if (ag.alive > maxVivos) maxVivos = ag.alive;
  mirarDia();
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
  JSON.stringify({ modo, seed, anios, hoguera: conHoguera, diag, lugar: sim.site.placeName, cae, vivos: ag.alive, maxVivos, vivosAnio, podrido, serie, muertes, idas, hechos, cartas, textos, ms: Math.round(performance.now() - t0) }),
);
