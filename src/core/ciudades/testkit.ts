/**
 * Fase 7b: la prueba de fidelidad de la ciudad dormida (docs/diseno.md, regla 5 de "Varias ciudades"). Una colonia con
 * la estrategia de las pruebas largas vive `aprende` años despierta; desde ahí, la misma partida pasa un año despierta
 * (copia guardada y cargada, con la estrategia) y un año dormida (`ensayoSueno`). Se comparan la gente al final y la
 * comida media del año (la comida de un día cualquiera salta mucho de un año a otro también despierta: ver la
 * decisión "Fase 7b, tramo 1").
 *
 * REV7B-01 (decisión "Fidelidad de la ciudad dormida: contra varias partidas"): "jugarla" no da un solo resultado, así
 * que el año despierto se juega `futuros` veces desde la misma partida guardada, cada vez con el azar corrido unos
 * pasos (otro futuro igual de posible), y se compara con la media. Se mide también la persistencia: repetir el año
 * anterior tal cual (la comida media de los últimos `HIST_DIAS` días), la vara de cualquier resumen.
 */
import { Sim } from "../sim";
import { registerSystems, type RegisterOptions } from "../systems";
import { newStrategy, strategyDay, type StrategyState } from "../testing/estrategia";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { ensayoSueno, ciudadesOf, alAlba } from ".";
import { generateWorld } from "../world/gen";
import { siteAt, suggestSites } from "../world/eval";
import { erasOf } from "../eras";
import { saberOf } from "../saber";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { Tier } from "../agents";
import { People } from "../people";
import { ADULT_AGE } from "../people/life";

export interface Fidelidad {
  seed: number;
  /** La media de los futuros despiertos (gente al final y comida media del año). */
  despierta: { pop: number; comidaMedia: number };
  /** Cada futuro despierto: [gente, comida media]. */
  futuros: [number, number][];
  dormida: { pop: number; comidaMedia: number; comidaFin: number };
  /** Comida media del año antes de dormirse (repetirlo tal cual es la persistencia). */
  persistencia: number;
  /** Gente al dormirse, y nacidos y muertos del año antes (lo que aprendió la dormida). */
  gente: { inicio: number; nacidosAntes: number; muertosAntes: number };
  /** Diferencias relativas a la media despierta (0,15 = 15 %). */
  difPop: number;
  difComida: number;
  /** Lo mismo para la persistencia: la comida media del año antes, y la gente de hoy sin cambios. */
  difPersistencia: number;
  difPersistenciaPop: number;
  /** Lo que tardó el despertar (ms). */
  despertarMs: number;
}

/**
 * La regla de cada semilla (REV7B-01), la misma para la gente y para la comida media: a menos de 15 %, o, si la
 * despierta cambió más de lo que su propia historia deja ver (un saber que conserva, una pareja nueva), no peor que la
 * persistencia (repetir el año: la comida media del año antes, la gente de hoy) más 10 puntos; y nunca a más de 30 %.
 * Devuelve la causa si no cumple.
 */
export function fallaFidelidad(f: Fidelidad): string | null {
  const tope = (pers: number) => Math.min(0.3, Math.max(0.15, pers + 0.1));
  const tp = tope(f.difPersistenciaPop);
  if (f.difPop >= tp) return `gente ${f.dormida.pop} dormida contra ${f.despierta.pop.toFixed(1)} despierta (tope ${Math.round(100 * tp)} %; quedarse igual: ${Math.round(100 * f.difPersistenciaPop)} %)`;
  const tc = tope(f.difPersistencia);
  if (f.difComida >= tc) return `comida media ${f.dormida.comidaMedia} dormida contra ${f.despierta.comidaMedia} despierta (tope ${Math.round(100 * tc)} %; repetir el año: ${Math.round(100 * f.difPersistencia)} %)`;
  return null;
}

/** La media del panel de semillas (lo que no puede pasar de 15 %). */
export const FIDELIDAD_MEDIA = 0.15;

const DIAS_AÑO = TICKS_PER_YEAR / TICKS_PER_DAY;

function jugar(s: Sim, st: StrategyState, ticks: number): number {
  let suma = 0;
  for (let t = 0; t < ticks; t++) {
    if (s.tick % TICKS_PER_DAY === 0) {
      strategyDay(s, st);
      suma += s.stock.food;
    }
    s.step();
  }
  return suma / (ticks / TICKS_PER_DAY);
}

/** `reg`: las opciones de `registerSystems` (por ejemplo `{ enfermeria: false }` para medir sin la enfermería). */
export function fidelidad(seed: number, aprende = 2, futuros = 3, reg?: RegisterOptions): Fidelidad {
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10 });
  registerSystems(sim, reg);
  const st = newStrategy();
  jugar(sim, st, aprende * TICKS_PER_YEAR);
  const hist = (ciudadesOf(sim)?.hist ?? []).slice(-DIAS_AÑO);
  const persistencia = Math.round(hist.reduce((a, m) => a + m.food, 0) / Math.max(1, hist.length));
  const nacidosAntes = hist.length ? hist[hist.length - 1].per - hist[0].per : 0;
  const gente = { inicio: sim.agents.alive, nacidosAntes, muertosAntes: hist.length ? hist[0].pop + nacidosAntes - hist[hist.length - 1].pop : 0 };
  const blob = saveSim(sim);
  const fut: [number, number][] = [];
  for (let k = 0; k < futuros; k++) {
    const copia = loadSim(blob);
    registerSystems(copia, reg);
    // Otro futuro igual de posible: cada flujo de azar corrido k pasos (el primero, el de siempre).
    for (const r of copia.rngs.values()) for (let i = 0; i < k; i++) r.nextU32();
    const media = jugar(copia, JSON.parse(JSON.stringify(st)) as StrategyState, TICKS_PER_YEAR);
    fut.push([copia.agents.alive, Math.round(media)]);
  }
  let suma = 0;
  const t0 = performance.now();
  const dormida = ensayoSueno(sim, DIAS_AÑO, (r) => (suma += r.foodM / 1000));
  const ms = performance.now() - t0;
  const d = { pop: fut.reduce((a, x) => a + x[0], 0) / fut.length, comidaMedia: Math.round(fut.reduce((a, x) => a + x[1], 0) / fut.length) };
  const z = { pop: dormida.agents.alive, comidaMedia: Math.round(suma / DIAS_AÑO), comidaFin: Math.floor(dormida.stock.food) };
  const rel = (x: number, ref: number) => Math.abs(x - ref) / Math.max(1, ref);
  return {
    seed,
    despierta: d,
    futuros: fut,
    dormida: z,
    persistencia,
    gente,
    difPop: rel(z.pop, d.pop),
    difComida: rel(z.comidaMedia, d.comidaMedia),
    difPersistencia: rel(persistencia, d.comidaMedia),
    difPersistenciaPop: rel(gente.inicio, d.pop),
    despertarMs: ms,
  };
}

/** Pruebas y `?demo=pueblo`: el adulto de menor id de la ciudad sabe "Marcha larga" (la condición de la expedición). */
export function darMarchaLarga(sim: Sim): void {
  const sab = saberOf(sim);
  const d = DESCUBRIMIENTOS.findIndex((x) => x.id === "marcha_larga");
  if (!sab || d < 0) return;
  for (let a = 0; a < sim.agents.count; a++) {
    const p = sim.agents.nameId[a];
    if (sim.agents.tier[a] === Tier.Detailed && sim.people instanceof People && sim.people.ageOf(p) >= ADULT_AGE) {
      sab.darSaber(p, d);
      return;
    }
  }
}

/** Una principal con más de 40 adultos, comida de sobra, el Asentamiento y "Marcha larga". */
export function principalLista(seed = 3): Sim {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 48, site: siteAt(world, s.x, s.y) });
  registerSystems(sim);
  erasOf(sim)!.st.era = 1;
  sim.stock.food = 3000;
  sim.stock.stone = 200;
  darMarchaLarga(sim);
  return sim;
}

/** Manda la expedición al primer lugar y corre hasta que llegue (y un día más, para poder ir a mirar). */
export function fundarAldea(sim: Sim): void {
  const m = ciudadesOf(sim)!;
  const v = m.view();
  if (!v.fundar.ok) throw new Error(v.fundar.causa);
  const l = v.fundar.lugares[0];
  sim.apply({ type: "ciudad", act: "expedicion", x: l.x, y: l.y });
  const card = sim.cards.find((c) => c.title.startsWith("¿Una aldea"));
  if (!card) throw new Error("sin carta de la expedición");
  sim.apply({ type: "choose", card: card.id, option: 0 });
  const llega = m.exped!.llega;
  while (sim.tick <= llega + TICKS_PER_DAY) sim.step();
  alAlba(sim);
}
