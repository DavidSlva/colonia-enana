/**
 * Director de eventos v1 (EXP-11), según docs/experiencia/jugabilidad.md §5 y src/content/director.ts.
 *
 * Cada DIRECTOR_PRESETS.periodoTicks (300 = un cuarto de día), con el flujo de azar "director":
 *  1. Mide la colonia (métricas) y lleva las cuentas del día (hambre, adaptación, tensión, banderas).
 *  2. Lanza los eventos encadenados que vencieron (sin mirar el ciclo; con su causa y sus actores).
 *  3. Red de seguridad: en los primeros días, sin comida para todos, salen las setas.
 *  4. Tira si toca un evento (eventosPorDia de la fase ÷ 4), elige la gravedad con los pesos de la
 *     fase filtrados (red de seguridad, primera amenaza, separación entre malas y amenazas, tensión,
 *     cartas que pausan) y junta candidatos; si no hay, baja de gravedad.
 *  5. Sortea con peso × modPeso × afinidad con el clan × sabor de la semilla × novedad (y "nada" compite),
 *     elige actores, muestra la carta (con "¿Por qué?") y aplica los
 *     efectos directos o espera la respuesta (orden "choose").
 */
import { TICKS_PER_DAY, DAYS_PER_SEASON } from "../calendar";
import type { Rng } from "../rng";
import type { Efecto, EventoPlantilla, Gravedad } from "../../content/types";
import { EVENTOS_ERA1 } from "../../content/events-era1";
import { EVENTOS_ASENTAMIENTO } from "../../content/asentamiento";
import { EVENTOS_ERAS, BANDERA_CRISIS_CERCA, MODIFICADORES, RACIONES_EXCEDENTE } from "../../content/eras";
import { AFINIDAD, DIRECTOR_PRESETS, VARIEDAD } from "../../content/director";
import { SENALES, TEMPERAMENTOS } from "../../content/tradicion";
import { FACETS, NUM_FACETS, TRAIT_HIGH, TRAIT_LOW, VALUES } from "../people/data";
import { hashString } from "../rng";
import type { Fase } from "../../content/director";
import type { EventsCtx } from "./ctx";
import { cumpleTodas, elegirActores, hayActores, pesoCon } from "./conditions";
import { applyEffects } from "./effects";
import { baseVars, fillText } from "./text";
import { MAX_CHRONICLE, NEVER } from "./state";
import { conCita } from "../people/citas";
import { HechoTipo } from "../cronica/api";
import { isNightTick } from "../systems/tuning";
import { ARRIVALS_SMALL_POP } from "./metrics";

/**
 * Plantillas que salen por sorteo, de todas las eras: cada una dice en cuáles (`eras`) y el director compara con la
 * era actual (ctx.eraNum, AUD5-07). Las del Asentamiento van al final: no cambian el sorteo de la era 1.
 */
export const SORTEABLES: readonly EventoPlantilla[] = [...EVENTOS_ERA1, ...EVENTOS_ASENTAMIENTO];
/** Plantillas que el director sabe disparar y resolver: las sorteables y las crisis de las eras (solo encadenadas, fase 5). */
export const TEMPLATES: ReadonlyMap<string, EventoPlantilla> = new Map([...SORTEABLES, ...EVENTOS_ERAS].map((t) => [t.id, t]));
const ORDER: readonly Gravedad[] = ["amenaza", "mala", "neutra", "buena"];
const P = DIRECTOR_PRESETS;
const SAFETY_FOOD_EVENT = "natural_setas_tras_lluvia";
const V = VARIEDAD;
const VALUE_IDX = new Map<string, number>(VALUES.map((v, i) => [v.id, i]));
const FACET_IDX = new Map<string, number>(FACETS.map((f, i) => [f.id, i]));
const TEMPER_IDX = new Map<string, number>(TEMPERAMENTOS.map((t, i) => [t.id, i]));
const idiv = (a: number, b: number) => Math.trunc(a / b);

/**
 * REV3-08 (menos repetición): ninguna plantilla sale por sorteo más de MAX_PER_YEAR veces en REPEAT_WINDOW_DAYS
 * días (un año): con enfriamientos de 5 o 6 días y un sabor de semilla alto, "La voz de los viejos" y "Amistad de
 * pico y pala" salían unas 6 veces por año. Y nadie protagoniza la misma plantilla dos veces en ese lapso. Las dos
 * cuentas salen de la crónica (sin estado nuevo en la partida).
 */
export const MAX_PER_YEAR = 2;
export const REPEAT_WINDOW_DAYS = 60;
/**
 * Dieciseisavos del peso de una plantilla en descanso que pasan a "Nada". Con 0, el tope empuja a las demás y
 * todas las colonias terminan viendo las mismas (Jaccard entre semillas 0,67); con 16, salen menos eventos y
 * alguna semilla baja de 15 plantillas distintas. Con 3: 16 a 24 plantillas por semilla y Jaccard 0,55.
 */
const CAPPED_REST_16 = 3;
/**
 * REV3-09: en una hambruna (comida por debajo de FAMINE_FOOD_DAYS raciones por colono, alguien con hambre o la
 * cuenta del invierno en déficit) la respuesta automática de una carta no gasta comida y nadie llega a la colonia.
 */
export const FAMINE_FOOD_DAYS = 3;
/** Plantillas que traen gente (efecto llegaColono o llegaMigrantes, directo o en una opción). */
export const BRINGS_PEOPLE = new Set(
  SORTEABLES.filter((t) =>
    [...(t.efectos ?? []), ...(t.opciones ?? []).flatMap((o) => o.efectos)].some((e) => e.tipo === "llegaColono" || e.tipo === "llegaMigrantes"),
  ).map((t) => t.id),
);
/** La llegada prometida del primer año (promisedArrival): desde qué día y con qué tirada por pasada (4 por día). */
export const REZAGADOS_EVENT = "social_rezagados";
export const REZAGADOS_DESDE_DIA = 16;
const REZAGADOS_TIRADA = 6;
/** Hasta esta población, las plantillas que traen gente pesan al menos lo normal (sin el sabor bajo de la semilla). */
export { ARRIVALS_SMALL_POP };
/**
 * Comida que gasta una lista de efectos: los efectos "recurso" de comida con cantidad negativa, y cada boca que
 * llega cuenta como lo que come en un invierno (DAYS_PER_SEASON raciones). En una hambruna, recibir a alguien
 * cuesta más que darle unas raciones y despedirlo.
 */
function foodCost(efectos: EventoPlantilla["efectos"]): number {
  let c = 0;
  for (const e of efectos ?? []) {
    if (e.tipo === "recurso" && e.recurso === "comida" && e.cantidad < 0) c -= e.cantidad;
    else if (e.tipo === "llegaColono") c += e.cantidad * DAYS_PER_SEASON;
    else if (e.tipo === "llegaMigrantes") c += DAYS_PER_SEASON;
  }
  return c;
}
const clampI = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/**
 * Sabor de la semilla (%): cada plantilla pesa distinto en cada partida, fijo para toda la partida. Sale de la
 * semilla y del id (no consume azar ni se guarda), así dos colonias no comparten el mismo "carácter".
 */
export function seedFlavor(seed: number, id: string): number {
  const h = hashString(`${seed >>> 0}:${id}`);
  const list = AFINIDAD[id] ? V.sabores : V.saboresMundo;
  return list[h % list.length];
}

export function chronicle(ctx: EventsCtx, text: string, imp: number, id: string, persons: readonly number[]): void {
  const list = ctx.st.chronicle;
  const entry = { t: ctx.tick, x: text, i: imp, e: id, p: persons.filter((p) => p >= 0) };
  list.push(entry);
  if (list.length > MAX_CHRONICLE) {
    const k = list.findIndex((c) => c.i === 1);
    list.splice(k >= 0 ? k : 0, 1);
  }
  // Tradición oral: los hechos notables se vuelven relatos; algunos se leen como señales (src/core/lore).
  ctx.lore?.onChronicle(entry);
  // La crónica de la fase 6 (src/core/cronica): sin tope, como hecho con su tipo.
  ctx.sim.cronica?.fromChronicle?.(id, text, imp, entry.p);
}

/** ¿La carta de esta plantilla pausaría el juego? (mala, amenaza o con opciones). */
export function pauses(t: EventoPlantilla): boolean {
  return t.gravedad === "mala" || t.gravedad === "amenaza" || (t.opciones?.length ?? 0) > 0;
}

/** Fase del ciclo del ritmo para el día dado. */
export function phaseOf(ctx: EventsCtx, day: number): { fase: Fase; index: number } {
  const r = ctx.ritmo;
  if (r.ciclo.length === 0) return { fase: r.plana!, index: 0 };
  const len = r.ciclo.reduce((s, f) => s + f.dias, 0);
  let d = (day - 1) % len;
  for (let k = 0; k < r.ciclo.length; k++) {
    if (d < r.ciclo[k].dias) return { fase: r.ciclo[k], index: k };
    d -= r.ciclo[k].dias;
  }
  return { fase: r.ciclo[0], index: 0 };
}

/** Presupuesto de amenaza (jugabilidad.md §5.3). */
export function budget(ctx: EventsCtx): number {
  const riq = ctx.metrics.get("riqueza");
  return Math.floor(((P.presupuestoBase + riq / P.presupuestoDivisor) * ctx.dureza.multAmenaza * ctx.st.adapt) / 1000);
}

export class Director {
  /** Por rasgo: (% de colonos con el rasgo alto − % con el bajo), medido una vez por pasada. */
  private traitScore = new Int16Array(NUM_FACETS);
  private traitTick = -1;
  private believersPct = 0;
  /** Caché de firedThisYear: tick, largo de la crónica y veces por plantilla. */
  private yearTick = -1;
  private yearLen = -1;
  private readonly yearCount = new Map<string, number>();

  constructor(
    readonly ctx: EventsCtx,
    readonly rng: Rng,
  ) {}

  /** Cuenta, una vez por tick, cuántos colonos tienen cada rasgo extremo y cuántos son creyentes. */
  private census(): void {
    const ctx = this.ctx;
    if (this.traitTick === ctx.tick) return;
    this.traitTick = ctx.tick;
    const ts = this.traitScore;
    ts.fill(0);
    this.believersPct = 0;
    const people = ctx.people;
    const m = ctx.metrics;
    if (!people || m.rosterN === 0) return;
    let believers = 0;
    for (let k = 0; k < m.rosterN; k++) {
      const p = m.rosterPerson[k];
      if (p < 0 || p >= people.count) continue;
      const fb = p * NUM_FACETS;
      for (let f = 0; f < NUM_FACETS; f++) {
        const v = people.facet[fb + f];
        if (v >= TRAIT_HIGH) ts[f]++;
        else if (v <= TRAIT_LOW) ts[f]--;
      }
      if (ctx.lore?.believer(p)) believers++;
    }
    for (let f = 0; f < NUM_FACETS; f++) ts[f] = idiv(ts[f] * 100, m.rosterN);
    this.believersPct = idiv(believers * 100, m.rosterN);
  }

  /**
   * Afinidad (%) de una plantilla con este clan: su cultura (valores), su gente (rasgos que abundan), cuántos
   * creen en los espíritus y el temperamento de estos (src/content/director.ts, AFINIDAD).
   */
  affinity(t: EventoPlantilla): number {
    const af = AFINIDAD[t.id];
    if (!af) return 100;
    const ctx = this.ctx;
    this.census();
    let pct = 100;
    const people = ctx.people;
    if (af.valores && people) {
      let s = 0;
      for (const [id, w] of Object.entries(af.valores)) {
        const vi = VALUE_IDX.get(id);
        if (vi !== undefined) s += people.culture[vi] * w;
      }
      pct = idiv(pct * clampI(100 + s * V.pctPorPuntoValor, V.multMin, V.multMax), 100);
    }
    if (af.rasgos) {
      let s = 0;
      for (const [id, w] of Object.entries(af.rasgos)) {
        const fi = FACET_IDX.get(id);
        if (fi !== undefined) s += this.traitScore[fi] * w;
      }
      pct = idiv(pct * clampI(100 + idiv(s * V.decimasPorPuntoRasgo, 10), V.multMin, V.multMax), 100);
    }
    if (af.fe) pct = idiv(pct * (50 + idiv(this.believersPct * 3, 2)), 100);
    if (af.temperamento && ctx.lore) {
      const ti = TEMPER_IDX.get(af.temperamento);
      if (ctx.lore.st.spirits.some((sp) => sp.te === ti)) pct = idiv(pct * 3, 2);
    }
    return pct;
  }

  /** Novedad (%): lo que nunca salió atrae; lo que salió hace poco pesa menos y recupera su peso con los días. */
  novelty(t: EventoPlantilla): number {
    const last = this.ctx.st.lastFired.get(t.id);
    if (last === undefined) return V.primeraVez;
    const days = idiv(this.ctx.tick - last, TICKS_PER_DAY);
    return clampI(V.novedadBase + days * V.novedadPorDia, V.novedadBase, V.novedadMax);
  }

  /** Peso de sorteo (entero): el del contenido (con modPeso) × afinidad × sabor de la semilla × novedad. */
  weightOf(t: EventoPlantilla): number {
    const ctx = this.ctx;
    let w = pesoCon(t.peso, t.modPeso, ctx);
    if (w <= 0) return 0;
    w = idiv(w * this.affinity(t), 100);
    let flavor = seedFlavor(ctx.sim.seed, t.id);
    // Las llegadas no dependen de la suerte de la semilla mientras la colonia es chica (como la "intención de población"
    // del narrador de RimWorld): con un sabor de 5 %, una colonia de 7 no veía a nadie en años.
    if (BRINGS_PEOPLE.has(t.id) && ctx.metrics.get("poblacion") < ARRIVALS_SMALL_POP) flavor = Math.max(flavor, 100);
    w = idiv(w * flavor, 100);
    w = idiv(w * this.novelty(t), 100);
    // Antiespiral aflojado (C2, clásico): con el ánimo bajo, lo personal y social malo pesa la mitad en vez de cortar.
    const fr = ctx.frenos;
    if (fr.espiralPct > 0 && fr.espiralPct < 100 && this.espiral(t)) w = idiv(w * fr.espiralPct, 100);
    return Math.max(1, w);
  }

  /** ¿Es un evento personal o social malo con el ánimo medio bajo el umbral? (C2) */
  private espiral(t: EventoPlantilla): boolean {
    const bad = t.gravedad === "mala" || t.gravedad === "amenaza";
    return bad && (t.familia === "personal" || t.familia === "social") && this.ctx.metrics.get("animo_medio") < P.animoEspiral;
  }

  /**
   * C1 (clásico y Desquiciado): el dado de esta pasada sobre el presupuesto de amenaza, de 50 a 150 % (como el
   * narrador al azar de RimWorld). 100 en calmo (sin tirada: su azar queda como antes).
   */
  private dado = 100;

  /** Pasada del director (cada periodoTicks). */
  run(): void {
    const ctx = this.ctx;
    ctx.metrics.refresh(true);
    this.bookkeeping();
    this.resolveOrphans();
    this.fireChains();
    if (this.safetyFood()) return;
    if (this.promisedArrival()) return;
    // Flujo propio ("director-dado"): tirar el dado no corre el azar del director (las cartas de antes salen igual
    // mientras los golpes no cambien) y calmo ni lo crea.
    this.dado = ctx.frenos.dados ? 50 + ctx.sim.stream("director-dado").int(101) : 100;
    const { fase } = phaseOf(ctx, ctx.day);
    if (this.rng.int(1000) >= Math.round(fase.eventosPorDia * 250)) return;
    const g = this.pickGravity(fase);
    if (!g) return;
    for (let k = ORDER.indexOf(g); k < ORDER.length; k++) {
      const t = this.pick(ORDER[k]);
      if (t && this.fire(t, null, false)) return;
    }
  }

  /** Cuentas que cambian al pasar el día o el año. */
  private bookkeeping(): void {
    const ctx = this.ctx;
    const st = ctx.st;
    const d = ctx.dureza;
    const day = ctx.day;
    while (st.lastDay < day) {
      st.lastDay++;
      st.daysNoHunger = st.hungryToday ? 0 : st.daysNoHunger + 1;
      st.hungryToday = ctx.metrics.hungry > 0;
      if (!st.dayLoss) st.adapt += Math.round(P.adaptacion.porDiaSinPerdidas * 1000);
      st.dayLoss = false;
      st.tensionExtra = Math.floor((st.tensionExtra * 9) / 10);
    }
    const year = ctx.metrics.get("anio");
    while (st.lastYear < year) {
      st.lastYear++;
      const pop = ctx.metrics.get("poblacion");
      st.surplusYears = pop > 0 && ctx.metrics.get("comida") >= RACIONES_EXCEDENTE * pop ? st.surplusYears + 1 : 0;
    }
    st.adapt = Math.max(Math.round(d.adaptMin * 1000), Math.min(Math.round(d.adaptMax * 1000), st.adapt));
    const now = ctx.tick;
    // forEach y no for…of: no crea un par [clave, valor] por entrada (menos basura con muchos colonos).
    st.flags.forEach((u, k) => {
      if (u >= 0 && u <= now) st.flags.delete(k);
    });
    st.thoughts.forEach((list, p) => {
      for (let k = list.length - 1; k >= 0; k--) if (list[k].u <= now) list.splice(k, 1);
      if (list.length === 0) st.thoughts.delete(p);
    });
    st.rests.forEach((r, p) => {
      if (r.u <= now) st.rests.delete(p);
    });
    st.injuries.forEach((i, p) => {
      if (i.u <= now) st.injuries.delete(p);
    });
    ctx.metrics.refresh(true);
  }

  /** Cartas pendientes que ya no están en sim.cards (se cayeron de la lista): se aplica la opción prudente. */
  private resolveOrphans(): void {
    const ctx = this.ctx;
    for (const id of [...ctx.st.pending.keys()]) if (!ctx.sim.cards.some((c) => c.id === id)) this.choose(id, this.autoOption(id));
  }

  private fireChains(): void {
    const st = this.ctx.st;
    if (st.chains.length === 0) return;
    const due = st.chains.filter((c) => c.t <= this.ctx.tick);
    if (due.length === 0) return;
    st.chains = st.chains.filter((c) => c.t > this.ctx.tick);
    for (const c of due) {
      const t = TEMPLATES.get(c.e);
      if (!t || !cumpleTodas(t.condiciones, this.ctx)) continue;
      const actors = elegirActores(this.ctx, t.actores, this.rng, c.a, 0);
      if (actors) this.fire(t, actors, true);
    }
  }

  /** Red de seguridad de comida (jugabilidad.md §2.4): sin una ración por colono, setas. */
  private safetyFood(): boolean {
    const ctx = this.ctx;
    // C3: la red de setas solo en calmo.
    if (!ctx.safetyNet || !ctx.frenos.setas) return false;
    const pop = ctx.metrics.get("poblacion");
    if (pop === 0 || ctx.metrics.get("comida") >= pop) return false;
    const t = TEMPLATES.get(SAFETY_FOOD_EVENT);
    if (!t || !this.candidate(t, true)) return false;
    return this.fire(t, null, false);
  }

  /**
   * La llegada prometida (decisión "La colonia no crecía"): desde el día REZAGADOS_DESDE_DIA, los rezagados de la
   * expedición llegan una vez, sin sorteo de ritmo ni de "Nada", cuando la plantilla puede salir (sus condiciones, sin
   * hambruna y respetando la separación entre cartas que pausan). Una tirada de 1 en REZAGADOS_TIRADA por pasada la
   * reparte en unos días. Como las dos primeras olas de migrantes de Dwarf Fortress, no depende de la suerte.
   */
  private promisedArrival(): boolean {
    const ctx = this.ctx;
    if (ctx.day < REZAGADOS_DESDE_DIA || ctx.st.lastFired.has(REZAGADOS_EVENT)) return false;
    const t = TEMPLATES.get(REZAGADOS_EVENT);
    if (!t || !this.candidate(t)) return false;
    if (this.rng.int(REZAGADOS_TIRADA) !== 0) return false;
    return this.fire(t, null, false);
  }

  private pickGravity(fase: Fase): Gravedad | null {
    const ctx = this.ctx;
    const r = ctx.ritmo;
    const now = ctx.tick;
    const tension = ctx.metrics.get("tension");
    const fr = ctx.frenos;
    const w: Record<Gravedad, number> = { ...fase.pesos };
    const firstThreat = Math.max(r.primeraAmenaza, ctx.dureza.redSeguridad + 1);
    // C1 (un juego desquiciado): umbrales de tensión y separación entre golpes por dificultad (calmo: los de antes;
    // clásico 70/85 y la mitad de la separación; Desquiciado sin respiros: pueden llegar juntos).
    const sepAmenaza = (r.minEntreAmenazas * TICKS_PER_DAY * fr.separacionPct) / 100;
    const sepMala = (r.minEntreMalas * TICKS_PER_DAY * fr.separacionPct) / 100;
    const crisis = ctx.flag(BANDERA_CRISIS_CERCA);
    if (ctx.day < firstThreat || now - ctx.st.lastThreat < sepAmenaza || tension >= fr.tensionSinAmenazas || (crisis && fr.eraFrenaAmenazas)) w.amenaza = 0;
    // Fase 5: una crisis de cambio de era espera su turno (src/core/eras). C4: en clásico solo frena las amenazas.
    if (now - ctx.st.lastBad < sepMala || tension >= fr.tensionSoloBuenas || (crisis && fr.eraFrenaMalas)) {
      w.mala = 0;
      w.amenaza = 0;
    }
    const total = Math.round((w.buena + w.neutra + w.mala + w.amenaza) * 100);
    if (total <= 0) return null;
    let x = this.rng.int(total);
    for (const g of ["buena", "neutra", "mala", "amenaza"] as const) {
      x -= Math.round(w[g] * 100);
      if (x < 0) return g;
    }
    return null;
  }

  /** ¿Puede salir esta plantilla ahora por sorteo? (`ignoreCooldowns` solo para la red de seguridad). */
  candidate(t: EventoPlantilla, ignoreGlobal = false): boolean {
    const ctx = this.ctx;
    const st = ctx.st;
    const now = ctx.tick;
    if (t.soloEncadenado || !t.eras.includes(ctx.eraNum())) return false;
    const last = st.lastFired.get(t.id);
    if (last !== undefined && now - last < t.enfriamiento * TICKS_PER_DAY) return false;
    const bad = t.gravedad === "mala" || t.gravedad === "amenaza";
    // Sequías, parte 3 (decisión 4): a la tierra seca no llega gente a quedarse por gusto, en ningún modo.
    if (BRINGS_PEOPLE.has(t.id) && t.id !== REZAGADOS_EVENT && ctx.sinLlegadas()) return false;
    if (!ignoreGlobal) {
      // C3: en clásico y Desquiciado llegan aunque haya hambre (los que llegan en la peor estación).
      if (BRINGS_PEOPLE.has(t.id) && ctx.frenos.hambreFrena && (this.famine() || ctx.hooks.winterShort?.(true))) return false;
      const lf = st.lastFamily.get(t.familia);
      if (lf !== undefined && now - lf < P.enfriamientoFamilia * TICKS_PER_DAY) return false;
      if (pauses(t) && now - st.lastPause < P.minEntreCartasConPausa * TICKS_PER_DAY) return false;
      if (bad && t.costo > idiv(budget(ctx) * this.dado, 100)) return false;
      // C2: el antiespiral corta solo en calmo (en clásico pesa la mitad: weightOf; en Desquiciado no existe).
      if (ctx.frenos.espiralPct === 0 && this.espiral(t)) return false;
      if (t.gravedad === "amenaza" && ctx.safetyNet) return false;
    }
    if (!cumpleTodas(t.condiciones, ctx)) return false;
    if (!hayActores(ctx, t.actores, P.enfriamientoActor * TICKS_PER_DAY, this.recentActors(t))) return false;
    // El tope anual va al final: pick() solo pasa a "Nada" el peso de las que de verdad podían salir.
    if (!ignoreGlobal && last !== undefined && this.firedThisYear(t.id) >= MAX_PER_YEAR) {
      this.capped = true;
      return false;
    }
    return true;
  }

  /** La última llamada a candidate() la rechazó solo por el tope anual (lo lee pick). */
  private capped = false;

  /** Veces que salió la plantilla en los últimos REPEAT_WINDOW_DAYS días (según la crónica; se cuenta una vez por tick). */
  firedThisYear(id: string): number {
    const ctx = this.ctx;
    if (this.yearTick !== ctx.tick || this.yearLen !== ctx.st.chronicle.length) {
      this.yearTick = ctx.tick;
      this.yearLen = ctx.st.chronicle.length;
      this.yearCount.clear();
      const since = ctx.tick - REPEAT_WINDOW_DAYS * TICKS_PER_DAY;
      const list = ctx.st.chronicle;
      for (let k = list.length - 1; k >= 0 && list[k].t >= since; k--) this.yearCount.set(list[k].e, (this.yearCount.get(list[k].e) ?? 0) + 1);
    }
    return this.yearCount.get(id) ?? 0;
  }

  /** Personas que protagonizaron esta plantilla en los últimos REPEAT_WINDOW_DAYS días (según la crónica). */
  recentActors(t: EventoPlantilla): ReadonlySet<number> | null {
    if (!t.actores) return null;
    const ctx = this.ctx;
    const since = ctx.tick - REPEAT_WINDOW_DAYS * TICKS_PER_DAY;
    let out: Set<number> | null = null;
    const list = ctx.st.chronicle;
    for (let k = list.length - 1; k >= 0 && list[k].t >= since; k--) {
      const c = list[k];
      if (c.e !== t.id) continue;
      for (const p of c.p) (out ??= new Set()).add(p);
    }
    return out;
  }

  /** ¿Hambruna? Menos de FAMINE_FOOD_DAYS raciones por colono, alguien con hambre o el invierno no alcanza. */
  famine(): boolean {
    const m = this.ctx.metrics;
    return m.hungry > 0 || m.get("comida") < FAMINE_FOOD_DAYS * m.get("poblacion") || !!this.ctx.hooks.winterShort?.();
  }

  /**
   * Opción que se elige sola (carta sin respuesta o caída de la lista): la primera, la prudente, salvo que en una
   * hambruna gaste comida; entonces la primera visible que no gasta (o la que menos gasta). Índice visible.
   * `refresh` = false: solo para mostrarla en la pantalla ("se elegirá…"), con las métricas que ya hay, sin tocar nada.
   */
  autoOption(cardId: number, refresh = true): number {
    const pend = this.ctx.st.pending.get(cardId);
    const t = pend ? TEMPLATES.get(pend.t) : undefined;
    if (!pend || !t?.opciones || pend.o.length === 0) return 0;
    const cost = (k: number) => foodCost(t.opciones![pend.o[k]]?.efectos);
    // C3 (un juego desquiciado): en clásico y Desquiciado llegan aunque haya hambre, pero la respuesta sola sigue siendo
    // la prudente en las tres: la que menos comida cuesta (no recibir una boca más en plena hambruna).
    if (cost(0) === 0) return 0;
    if (refresh) this.ctx.metrics.refresh();
    if (!this.famine()) return 0;
    let best = 0;
    for (let k = 1; k < pend.o.length; k++) if (cost(k) < cost(best)) best = k;
    return best;
  }

  /** Sortea una plantilla de esa gravedad entre las candidatas. */
  private pick(g: Gravedad): EventoPlantilla | null {
    const cands: EventoPlantilla[] = [];
    const weights: number[] = [];
    let total = 0;
    let resting = 0;
    for (const t of SORTEABLES) {
      if (t.gravedad !== g) continue;
      this.capped = false;
      if (!this.candidate(t)) {
        // La que ya salió MAX_PER_YEAR veces descansa, y parte de su peso (CAPPED_REST_16/16) va a "Nada": así no
        // empuja todo su peso a las demás de la gravedad y cada clan conserva sus plantillas propias.
        if (this.capped) resting += (Math.max(0, this.weightOf(t)) * CAPPED_REST_16) >> 4;
        continue;
      }
      const w = this.weightOf(t);
      if (w <= 0) continue;
      cands.push(t);
      weights.push(w);
      total += w;
    }
    if (total === 0) return null;
    // "Nada" también compite: lo que es ajeno a este clan no sale solo por ser lo único posible.
    let x = this.rng.int(total + V.pesoNada + resting);
    for (let k = 0; k < cands.length; k++) if ((x -= weights[k]) < 0) return cands[k];
    return null;
  }

  /**
   * Dispara una plantilla: elige actores (si no vienen), crea la carta y aplica los efectos directos.
   * Devuelve false si no hubo actores.
   */
  fire(t: EventoPlantilla, actors: number[] | null, chained: boolean): boolean {
    const ctx = this.ctx;
    const st = ctx.st;
    const sim = ctx.sim;
    if (!actors) actors = elegirActores(ctx, t.actores, this.rng, null, chained ? 0 : P.enfriamientoActor * TICKS_PER_DAY, chained ? null : this.recentActors(t));
    if (!actors) return false;
    const now = ctx.tick;
    // "Primeras veces" (la primera figura, la primera canción): su texto propio solo la primera vez.
    const pv = !st.lastFired.has(t.id) ? t.primeraVez : undefined;
    // Sin hoguera encendida, el texto que no habla de fuego (cimiento 16).
    const sf = t.sinFuego && !ctx.hooks.litHearth?.() ? t.sinFuego : undefined;
    const titulo = pv?.titulo ?? sf?.titulo ?? t.titulo;
    const texto = pv?.texto ?? sf?.texto ?? t.texto;
    const cronica = pv?.cronica ?? sf?.cronica ?? t.cronica;
    const causa = sf?.causa ?? t.causa;
    const vars = baseVars(ctx, actors);
    ctx.lore?.cardVars(t, actors, vars);
    const run = { actors, vars, rng: this.rng };
    // Visibles: las opciones cuyo requisito se cumple (la primera, la prudente, siempre que se pueda).
    const optIdx: number[] = [];
    t.opciones?.forEach((o, k) => {
      if (!o.requiere || cumpleTodas(o.requiere, ctx)) optIdx.push(k);
    });
    if (t.opciones && optIdx.length === 0) optIdx.push(t.opciones.length - 1);
    // Los efectos directos van antes de armar los textos ({cantidad} sale de ellos).
    if (!t.opciones) applyEffects(ctx, sinFuegoEtiquetas(t.efectos, sf), run);
    const fill = (s: string) => fillText(ctx, s, actors!, vars, t.actores);
    const junta = this.juntaCon(t);
    const cardId = sim.addCard({
      title: junta === undefined ? fill(titulo) : this.malaNoche(fill(titulo)),
      ...(junta !== undefined ? { junta } : {}),
      text: fill(texto),
      options: t.opciones ? optIdx.map((k) => fill(sf?.opciones?.[k]?.texto ?? t.opciones![k].texto)) : [],
      personId: actors[0] >= 0 ? actors[0] : undefined,
      gravity: t.gravedad,
      cause: fill(causa),
      // Historia entre dos: con dos actores, la cita real de lo que pasó entre ellos va después de la causa.
      ...(actors.length >= 2 && actors[0] >= 0 && actors[1] >= 0 ? conCita(sim, actors[0], actors[1], fill(causa), undefined, false) : {}),
      source: t.id,
      spiritId: this.spiritOf(t, vars),
      optionEffects: t.opciones ? meterEffects(t, optIdx) : undefined,
    });
    if (t.opciones) st.pending.set(cardId, { t: t.id, a: actors.slice(), o: optIdx, v: { ...vars } });
    st.eventsFired++;
    st.lastFired.set(t.id, now);
    st.lastFamily.set(t.familia, now);
    if (!chained) for (const p of actors) if (p >= 0) st.lastActor.set(p, now);
    if (t.gravedad === "mala" || t.gravedad === "amenaza") st.lastBad = now;
    if (t.gravedad === "amenaza") st.lastThreat = now;
    if (pauses(t)) st.lastPause = now;
    const line = fill(cronica);
    chronicle(ctx, line, t.importancia, t.id, actors);
    if (!t.opciones) sim.say(line);
    ctx.metrics.refresh(true);
    return true;
  }

  /**
   * "Mala noche" (un juego desquiciado, 2026-12-24): sin separación entre golpes pueden llegar dos en pocas horas. Si
   * esta carta es un golpe (mala o amenaza) y hay otro golpe del director de menos de `agruparHoras` todavía en la
   * lista, va pegada a él: título "Mala noche: …" y sin pausa propia ("Solo lo importante pausa": la meta de 6 pausas
   * por hora). Devuelve el id de la carta a la que se junta.
   */
  private juntaCon(t: EventoPlantilla): number | undefined {
    const h = this.ctx.frenos.agruparHoras;
    if (h <= 0 || (t.gravedad !== "mala" && t.gravedad !== "amenaza")) return undefined;
    const desde = this.ctx.tick - Math.round((h * TICKS_PER_DAY) / 24);
    const cards = this.ctx.sim.cards;
    for (let k = cards.length - 1; k >= 0; k--) {
      const c = cards[k];
      if (c.tick < desde) break;
      if (c.junta !== undefined || c.read || (c.gravity !== "mala" && c.gravity !== "amenaza")) continue;
      if (c.source && TEMPLATES.has(c.source)) return c.id;
    }
    return undefined;
  }

  /** "Mala noche: …" de noche (`isNightTick`) y "Mal día: …" de día, dentro de las 32 letras del título. */
  private malaNoche(titulo: string): string {
    const pre = isNightTick(this.ctx.tick) ? "Mala noche: " : "Mal día: ";
    const s = pre + titulo.charAt(0).toLowerCase() + titulo.slice(1);
    return s.length <= 32 ? s : `${s.slice(0, 31)}…`;
  }

  /** Espíritu de la carta: el dueño de la esfera si es una señal; si no, el nombrado en {espiritu}. */
  private spiritOf(t: EventoPlantilla, vars: Record<string, string>): number | undefined {
    const lore = this.ctx.lore;
    if (!lore || lore.st.spirits.length === 0) return undefined;
    const sph = SENALES[t.id];
    if (sph) return lore.ownerOf(sph);
    const k = vars.espiritu ? lore.st.spirits.findIndex((sp) => sp.n === vars.espiritu) : -1;
    return k >= 0 ? k : undefined;
  }

  /** Respuesta del jugador (o resolución automática) a una carta del director. */
  choose(cardId: number, option: number): void {
    const ctx = this.ctx;
    const pend = ctx.st.pending.get(cardId);
    if (!pend) return;
    ctx.st.pending.delete(cardId);
    const t = TEMPLATES.get(pend.t);
    if (!t?.opciones) return;
    const orig = pend.o[option] ?? pend.o[0];
    const opt = t.opciones[orig];
    if (!opt) return;
    ctx.metrics.refresh(true);
    const vars = { ...pend.v };
    // Sin hoguera encendida al elegir, el resultado que no habla de fuego (cimiento 16).
    const sf = t.sinFuego && !ctx.hooks.litHearth?.() ? t.sinFuego : undefined;
    const so = sf?.opciones?.[orig];
    applyEffects(ctx, sinFuegoEtiquetas(opt.efectos, sf), { actors: pend.a, vars, rng: this.rng });
    const result = fillText(ctx, so?.resultado ?? opt.resultado, pend.a, vars, t.actores);
    ctx.sim.say(result);
    // La crónica (fase 6): lo que se eligió, pegado a la carta (Carta con n = opción), en pasado (REV6-07).
    const [ca, cb] = pend.a.filter((p) => p >= 0);
    const cron = so?.cronica ?? opt.cronica;
    const past = cron ? fillText(ctx, cron, pend.a, vars, t.actores) : result;
    ctx.sim.cronica?.record({ t: ctx.tick, k: HechoTipo.Carta, i: t.importancia, s: t.id, n: orig, a: ca, b: cb, x: past });
    ctx.metrics.refresh(true);
  }

  /**
   * Fuerza una plantilla si su causa existe (condiciones y actores), sin mirar ciclo, presupuesto ni
   * enfriamientos. Para pruebas y depuración. Devuelve el id de la carta o -1.
   */
  trigger(id: string): number {
    const ctx = this.ctx;
    const t = TEMPLATES.get(id);
    if (!t) throw new Error(`Evento desconocido: ${id}`);
    ctx.metrics.refresh(true);
    if (!cumpleTodas(t.condiciones, ctx)) return -1;
    const actors = elegirActores(ctx, t.actores, this.rng, null, 0);
    if (!actors || !this.fire(t, actors, true)) return -1;
    return ctx.sim.cards.length ? ctx.sim.cards[ctx.sim.cards.length - 1].id : -1;
  }
}

export { NEVER };

/**
 * Cimiento 16: los ánimos de la plantilla con la etiqueta de `sinFuego.etiquetas` (sin hoguera). Mismo efecto, misma
 * cifra y días; solo cambia el texto. Sin nada que cambiar devuelve la lista tal cual.
 */
export function sinFuegoEtiquetas(efectos: readonly Efecto[] | undefined, sf: EventoPlantilla["sinFuego"] | undefined): readonly Efecto[] | undefined {
  const et = sf?.etiquetas;
  if (!efectos || !et || !efectos.some((e) => e.tipo === "animo" && et[e.etiqueta] !== undefined)) return efectos;
  return efectos.map((e) => (e.tipo === "animo" && et[e.etiqueta] !== undefined ? { ...e, etiqueta: et[e.etiqueta] } : e));
}

/**
 * REV5-07: lo que cada opción visible hace a los medidores de la era (sus banderas en MODIFICADORES, con sus días).
 * Undefined si ninguna los toca (cartas de siempre).
 */
function meterEffects(t: EventoPlantilla, optIdx: number[]): { meter: string; label: string; value: number; days: number }[][] | undefined {
  let any = false;
  const out = optIdx.map((k) => {
    const list: { meter: string; label: string; value: number; days: number }[] = [];
    for (const e of t.opciones![k].efectos) {
      if (e.tipo !== "bandera" || !e.valor) continue;
      for (const m of MODIFICADORES) if (m.bandera === e.nombre) list.push({ meter: m.medidor, label: m.etiqueta, value: m.valor, days: e.dias ?? 0 });
    }
    if (list.length) any = true;
    return list;
  });
  return any ? out : undefined;
}
