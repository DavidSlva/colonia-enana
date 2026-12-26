/**
 * Sequías con historia, parte 1: "Años secos de verdad" (diseño aprobado por David el 2026-12-26, "Sí, las cinco";
 * decisión "Sequías, parte 1" en docs/decisiones.md).
 *
 * Una sequía puede llegar a cualquier región del mundo y durar años. Cada primavera (día 1 del año) se tira, sin azar
 * de la partida, si empieza una en la región de la colonia: la tirada es un hash puro de (semilla, región, año), así que
 * no gasta ningún flujo de `sim.rngs` y una partida sin sequía es exactamente la de antes. Cada cuánto y cuánto dura
 * dependen del modo (`SEQUIA_POR_MODO`); la duración sale en la misma tirada y queda oculta (el bloque la guarda, la
 * pantalla nunca la muestra). Mientras dura:
 *  - el clima de la partida es el de un año de sequía (clima.ts `climaDeSequia`, por `ponerSequiaClima`);
 *  - no llueve en las charcas, el verano es seco y el río corre bajo (agua.ts);
 *  - los bancales casi no crecen, también los de abajo, y el riego a mano no lo anula (huertos.ts `waterPct`, tope de
 *    sitio-huerto.ts `topeSequia`); con un río o un acuífero aprieta menos;
 *  - cada primavera, la carta "No llovió" / "Otro año sin lluvia" con los días de comida (seasons.ts `cartaSequia`).
 * Termina con una lluvia que se ve (`llueve`: la foto lleva `lluvia` y la pantalla la dibuja) y llena las charcas.
 * En la crónica es UN hilo (cronica/hilos.ts): "sequia:empieza", "sequia:sigue" y "sequia:fin", con n = tick de inicio.
 *
 * GANCHOS para las partes 2 a 5: `sequiaOf(sim)` da `activa()`, `estado()` (desde cuándo, cuántos años lleva, región),
 * `diasDeComida()`, los oyentes `alEmpezar`/`alTerminar`, y `enRegion(r)` (la sequía de cualquier otra región, de la
 * misma tirada pura) para los clanes vecinos.
 *
 * Sin mundo (pruebas sin lugar del mundo, partidas viejas) no hay regiones: no se instala y nada cambia.
 *
 * Bloque "sequia" (JSON, SEQUIA_FORMAT), que nace con la primera sequía de la región de la colonia (o con una forzada) y
 * entra en stateHash desde entonces. No tiene casillas: no hace falta remapeo.
 */
import type { Sim } from "../sim";
import { Rng } from "../rng";
import { TICKS_PER_DAY, TICKS_PER_YEAR, dateOf } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { worldOf } from "../world";
import { ponerSequiaClima } from "../systems/clima";
import { ponerSequiaDia, cartaSequia, diasDeComida, SEQUIA_HORIZONTE_DIAS } from "../systems/seasons";
import { aguaOf } from "../systems/agua";
import { dificultadDeSim } from "../enfermeria/muerte";
import { enfermeriaOf } from "../enfermeria";
import type { Mal } from "../enfermeria/api";
import type { HambreMal } from "../enfermeria/males";
import { CRONICA_SEQUIA, LLUVIA, ENFERMOS } from "../../content/sequia";
import { MAL_ART } from "../../content/males";
import { RACION_DEBIL_DIAS } from "../enfermeria/males";
import { Activity, Tier } from "../agents";
import { ADULT_AGE } from "../people/life";
import { People } from "../people/people";
import type { DificultadId } from "../../content/dificultad";
import { Irse, ULTIMO_TRAS_LLUVIA, type IrseSaved } from "./irse";
import { Vecinos, type VecinosSaved } from "./vecinos";

export const SEQUIA_BLOB = "sequia";
/**
 * 2 desde la parte 2 (campo `i`: apretarse e irse); 3 desde la parte 3 (campo `ve`: los vecinos); 4 desde la parte 4
 * (cada trato de `ve` suma las negativas que nadie eligió y el tick de la última elegida); 5 desde la parte 5 (`rd` en
 * `i`: cuándo empezó la media ración; `e5`: el hilo ya contó que el hambre trajo males). Del 1 al 4 cargan.
 */
export const SEQUIA_FORMAT = 5;
/** Fuente de la carta de cada primavera seca (la nueva reemplaza a la vieja). */
export const SEQUIA_CARTA = "sequia:carta";

/** Por modo: tirada por año (milésimas), años mínimos entre el fin de una y el comienzo de la otra, pesos de 1, 2 y 3 años. */
export interface ModoSequia {
  pormil: number;
  pausa: number;
  dur: readonly number[];
}

/**
 * Tabla del diseño (calmo ~15 años y 1; clásico ~8 y 1 o 2; Desquiciado ~5 y 1 a 3), medida con `planSequias` sobre
 * 2000 regiones × 300 años (docs/decisiones.md, "Sequías, parte 1"). "Cada cuánto" es la distancia media entre dos
 * comienzos en la misma región.
 */
export const SEQUIA_POR_MODO: Record<DificultadId, ModoSequia> = {
  calmo: { pormil: 74, pausa: 2, dur: [1] },
  clasico: { pormil: 176, pausa: 2, dur: [60, 40] },
  caotico: { pormil: 314, pausa: 1, dur: [40, 35, 25] },
};

/** La primera sequía posible empieza en la primavera de este año (0 = el primero): dos cosechas antes. */
export const SEQUIA_ANIO_MIN = 2;
/** Día de la primavera del último año en que llega la lluvia: entre 1 y este (sale de la tirada). */
export const SEQUIA_LLUVIA_DIA_MAX = 10;
/** % de lo que le cabe que recibe cada charca con la lluvia que la termina. */
export const SEQUIA_LLUVIA_PCT = 35;
/** Lo que dura la lluvia que se ve (ticks). */
export const SEQUIA_LLUEVE_TICKS = TICKS_PER_DAY;

/** Una tirada: ¿empieza una sequía en la región `r` la primavera del año `anio`? (pura: no toca la partida) */
export function tiradaSequia(seed: number, r: number, anio: number, modo: DificultadId): { empieza: boolean; anios: number; diaLluvia: number } {
  const m = SEQUIA_POR_MODO[modo] ?? SEQUIA_POR_MODO.clasico;
  const g = new Rng((seed ^ 0x5e91a7) >>> 0, `sequia:${r}:${anio}`);
  const empieza = g.nextU32() % 1000 < m.pormil;
  let tot = 0;
  for (const w of m.dur) tot += w;
  let x = g.nextU32() % tot;
  let anios = 1;
  for (let k = 0; k < m.dur.length; k++) {
    if (x < m.dur[k]) {
      anios = k + 1;
      break;
    }
    x -= m.dur[k];
  }
  const diaLluvia = 1 + (g.nextU32() % SEQUIA_LLUVIA_DIA_MAX);
  return { empieza, anios, diaLluvia };
}

/** Una sequía del plan: año de inicio (0 = el primero), años que dura y día de la primavera en que llueve. */
export interface SequiaPlan {
  anio: number;
  anios: number;
  diaLluvia: number;
}

/**
 * Las sequías de la región `r` hasta el año `hasta` (sin incluirlo), con la misma regla que la colonia: desde
 * SEQUIA_ANIO_MIN, nunca dos a la vez y con `pausa` años después de la lluvia. `finPrevio`: año de la última lluvia.
 */
export function planSequias(seed: number, r: number, modo: DificultadId, hasta: number, finPrevio = -1000): SequiaPlan[] {
  const m = SEQUIA_POR_MODO[modo] ?? SEQUIA_POR_MODO.clasico;
  const out: SequiaPlan[] = [];
  let fin = finPrevio;
  for (let y = SEQUIA_ANIO_MIN; y < hasta; y++) {
    if (y < fin + m.pausa) continue;
    const t = tiradaSequia(seed, r, y, modo);
    if (!t.empieza) continue;
    out.push({ anio: y, anios: t.anios, diaLluvia: t.diaLluvia });
    fin = y + t.anios;
  }
  return out;
}

/** La sequía en curso de la colonia. */
export interface SequiaActiva {
  /** Tick en que empezó (día 1 de la primavera). */
  t0: number;
  /** Años que dura (oculto: la pantalla nunca lo dice). */
  anios: number;
  /** Tick en que llueve y termina. */
  fin: number;
  /** Región (−1 si se forzó sin mundo). */
  r: number;
}

/** Lo que las partes 2 a 5 leen de la sequía de la colonia. */
export interface SequiaEstado {
  activa: boolean;
  /** Tick del comienzo (−1 sin sequía). */
  desde: number;
  /** Años que lleva (1 el primero; 0 sin sequía). */
  anio: number;
  region: number;
}

interface Saved {
  v: number;
  a: [number, number, number, number] | null;
  f: number;
  h: [number, number][];
  l: number;
  /** Parte 2 (irse.ts), desde el FORMAT 2. */
  i?: IrseSaved;
  /** Parte 3 (vecinos.ts), desde el FORMAT 3. */
  ve?: VecinosSaved;
  /** Parte 5, desde el FORMAT 5: tick de inicio de la sequía cuyo hilo ya dice que el hambre trajo males (solo si lo hay). */
  e5?: number;
}

const modules = new WeakMap<Sim, Sequia>();

/** La sequía de la partida (undefined sin mundo o con `{ sequia: false }`). */
export function sequiaOf(sim: Sim): Sequia | undefined {
  return modules.get(sim);
}

/** ¿Hay sequía en la región de la colonia? (rápido: lo lee el clima en cada consulta) */
export function sequiaActiva(sim: Sim): boolean {
  return modules.get(sim)?.act != null;
}

export class Sequia {
  act: SequiaActiva | null = null;
  /** Año (0 = el primero) en que llovió por última vez al terminar una sequía. */
  finAnio = -1000;
  /** Sequías pasadas de la colonia: [tick de inicio, tick de la lluvia]. */
  hist: [number, number][] = [];
  /** Tick de la última lluvia que terminó una sequía (−1 = nunca). */
  lluvia = -1;
  /** Oyentes de las partes 2 a 5 (no se guardan: se ponen al instalar). */
  readonly alEmpezar: ((s: SequiaActiva) => void)[] = [];
  readonly alTerminar: ((s: SequiaActiva) => void)[] = [];
  private registrado = false;
  /** Parte 5: tick de inicio de la sequía cuyo hilo ya contó que con el hambre llegaron los males (−1). */
  enf5 = -1;
  /** Parte 2: apretarse, irse y volver (irse.ts). */
  readonly irse: Irse = new Irse(this);
  /** Parte 3: la región también se seca (vecinos.ts). */
  readonly vecinos: Vecinos = new Vecinos(this);

  constructor(
    readonly sim: Sim,
    /** Región de la colonia en el mundo. */
    readonly region: number,
    readonly nombreRegion: string,
  ) {}

  get modo(): DificultadId {
    return dificultadDeSim(this.sim).id;
  }

  activa(): boolean {
    return this.act !== null;
  }

  estado(): SequiaEstado {
    const a = this.act;
    if (!a) return { activa: false, desde: -1, anio: 0, region: this.region };
    return { activa: true, desde: a.t0, anio: Math.floor((this.sim.tick - a.t0) / TICKS_PER_YEAR) + 1, region: this.region };
  }

  /** Días que alcanza la comida guardada con los huertos de hoy (la cuenta de la carta). */
  diasDeComida(horizonte = SEQUIA_HORIZONTE_DIAS, bocasPct = 100): number {
    return diasDeComida(this.sim, horizonte, bocasPct);
  }

  /** ¿La lluvia que terminó la sequía se ve ahora? */
  llueve(): boolean {
    return this.lluvia >= 0 && this.sim.tick - this.lluvia < SEQUIA_LLUEVE_TICKS;
  }

  /** La sequía de otra región este año (de la misma tirada pura). La de la colonia es la guardada. */
  enRegion(r: number): boolean {
    if (r === this.region) return this.activa();
    const y = Math.floor(this.sim.tick / TICKS_PER_YEAR);
    const tick = this.sim.tick;
    for (const p of planSequias(this.sim.seed, r, this.modo, y + 1)) {
      const t0 = p.anio * TICKS_PER_YEAR;
      const t1 = (p.anio + p.anios) * TICKS_PER_YEAR + (p.diaLluvia - 1) * TICKS_PER_DAY;
      if (tick >= t0 && tick < t1) return true;
    }
    return false;
  }

  private registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(SEQUIA_BLOB, () => this.serialize());
  }

  /** Al empezar cada día (desde runSeasons, antes que lo demás de las estaciones). */
  dia(): void {
    if (this.sim.tick % TICKS_PER_DAY !== 0) return;
    this.diaSequia();
    // Parte 2: apretarse, irse y volver (después de la sequía: la lluvia de hoy ya dejó decidido quién vuelve).
    if (this.registrado) this.irse.dia();
  }

  private diaSequia(): void {
    const sim = this.sim;
    const tick = sim.tick;
    const a = this.act;
    if (a && tick >= a.fin) {
      this.terminar();
      return;
    }
    if (tick % TICKS_PER_YEAR !== 0 || tick === 0) return;
    const y = tick / TICKS_PER_YEAR;
    if (a) {
      // Otra primavera sin lluvia: la carta y una línea en la crónica (nunca cuánto falta).
      sim.cronica?.record({ t: tick, k: HechoTipo.Otro, i: 2, s: "sequia:sigue", n: a.t0, x: pick(CRONICA_SEQUIA.sigue, y) });
      cartaSequia(sim, true, this.nombreRegion, SEQUIA_CARTA);
      return;
    }
    const m = SEQUIA_POR_MODO[this.modo] ?? SEQUIA_POR_MODO.clasico;
    if (y < SEQUIA_ANIO_MIN || y < this.finAnio + m.pausa) return;
    const t = tiradaSequia(sim.seed, this.region, y, this.modo);
    if (t.empieza) this.empezar(t.anios, t.diaLluvia);
  }

  /** Empieza una sequía hoy (en la tirada, el día 1 de la primavera; `forzarSequia`, cuando sea). */
  empezar(anios: number, diaLluvia = 1): void {
    const sim = this.sim;
    const t0 = sim.tick - (sim.tick % TICKS_PER_DAY);
    const y = Math.floor(t0 / TICKS_PER_YEAR);
    this.act = { t0, anios, fin: (y + anios) * TICKS_PER_YEAR + (diaLluvia - 1) * TICKS_PER_DAY, r: this.region };
    if (this.act.fin <= t0) this.act.fin = t0 + anios * TICKS_PER_YEAR;
    this.registrar();
    sim.cronica?.record({ t: t0, k: HechoTipo.Otro, i: 3, s: "sequia:empieza", n: t0, x: pick(CRONICA_SEQUIA.empieza, y), w: `No llovió${this.nombreRegion ? ` en ${this.nombreRegion}` : ""}.` });
    cartaSequia(sim, false, this.nombreRegion, SEQUIA_CARTA);
    for (const f of this.alEmpezar) f(this.act);
  }

  /** Llueve: termina la sequía, se llenan las charcas y se ve la lluvia. */
  terminar(): void {
    const a = this.act;
    if (!a) return;
    const sim = this.sim;
    const tick = sim.tick;
    this.act = null;
    this.finAnio = Math.floor(tick / TICKS_PER_YEAR);
    this.hist.push([a.t0, tick]);
    this.lluvia = tick;
    aguaOf(sim)?.aguacero(SEQUIA_LLUVIA_PCT);
    const anios = tick - a.t0 < (TICKS_PER_YEAR * 3) / 4 ? 0 : Math.max(1, Math.round((tick - a.t0) / TICKS_PER_YEAR));
    sim.cronica?.record({ t: tick, k: HechoTipo.Otro, i: 3, s: "sequia:fin", n: a.t0, x: CRONICA_SEQUIA.fin(anios) });
    if (sim.cards.some((c) => c.source === SEQUIA_CARTA)) sim.cards = sim.cards.filter((c) => c.source !== SEQUIA_CARTA);
    if (sim.agents.alive > 0) {
      sim.addCard({ source: "sequia:lluvia", title: LLUVIA.titulo, text: LLUVIA.texto, options: [], gravity: "buena", cause: LLUVIA.causa });
      sim.say(LLUVIA.barra);
    }
    for (const f of this.alTerminar) f(a);
  }

  /**
   * Parte 5: un mal entró con el hambre (`Males.hambreHook`). Mientras dura la sequía o en los días de después de la
   * lluvia (ULTIMO_TRAS_LLUVIA), la primera vez de cada sequía queda una línea en su hilo, en pasado y sin cifras.
   */
  alEnfermarConHambre(p: number, mal: Mal, k: HambreMal): void {
    const sim = this.sim;
    const t0 = this.act ? this.act.t0 : this.lluvia >= 0 && sim.tick - this.lluvia < ULTIMO_TRAS_LLUVIA * TICKS_PER_DAY ? (this.hist[this.hist.length - 1]?.[0] ?? -1) : -1;
    if (t0 < 0 || this.enf5 === t0) return;
    this.enf5 = t0;
    this.registrar();
    const n = (sim.names[p] ?? "Alguien").split(" ")[0];
    let x: string;
    if (k === "llegan") {
      const ap = (sim.names[p] ?? "").split(" ").slice(1).join(" ");
      x = ENFERMOS.cronicaLlegan(ap || "de afuera", MAL_ART[mal]);
    } else x = pick(ENFERMOS.cronica, this.hist.length)(n, MAL_ART[mal]);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: p, s: "sequia:enfermos", n: t0, x });
  }

  serialize(): ArrayBuffer {
    const a = this.act;
    const o: Saved = { v: SEQUIA_FORMAT, a: a ? [a.t0, a.anios, a.fin, a.r] : null, f: this.finAnio, h: this.hist, l: this.lluvia };
    if (!this.irse.vacio()) o.i = this.irse.guardar();
    if (!this.vecinos.vacio()) o.ve = this.vecinos.guardar();
    if (this.enf5 >= 0) o.e5 = this.enf5;
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  load(buf: ArrayBuffer): void {
    const o = parseSequiaBlob(buf);
    this.act = o.a ? { t0: o.a[0], anios: o.a[1], fin: o.a[2], r: o.a[3] } : null;
    this.finAnio = o.f;
    this.hist = o.h.map((x) => [x[0], x[1]]);
    this.lluvia = o.l;
    this.irse.cargar(o.i);
    this.vecinos.cargar(o.ve);
    this.enf5 = typeof o.e5 === "number" ? o.e5 : -1;
    this.registrar();
  }
}

export function parseSequiaBlob(buf: ArrayBuffer): Saved {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Saved;
  if (!o || typeof o !== "object" || (o.v !== 1 && o.v !== 2 && o.v !== 3 && o.v !== 4 && o.v !== SEQUIA_FORMAT) || !Array.isArray(o.h) || typeof o.f !== "number") throw new Error("bloque de la sequía inválido");
  return o;
}

function pick<T>(l: readonly T[], k: number): T {
  return l[((k % l.length) + l.length) % l.length];
}

/**
 * Instala las sequías (lo llama registerSystems, después del mundo). Sin mundo no hace nada. Al cargar, lee su bloque.
 */
export function installSequia(sim: Sim): Sequia | null {
  const w = worldOf(sim);
  const blob = sim.restoreBlobs?.[SEQUIA_BLOB];
  if (!w) {
    if (blob) delete sim.restoreBlobs![SEQUIA_BLOB];
    return null;
  }
  const world = w.world;
  const r = world.region[w.y * world.w + w.x] ?? 0;
  const s = new Sequia(sim, r, w.regionName(w.x, w.y));
  if (blob) {
    s.load(blob);
    delete sim.restoreBlobs![SEQUIA_BLOB];
  }
  modules.set(sim, s);
  ponerSequiaClima(sim, () => s.act !== null);
  ponerSequiaDia(sim, () => s.dia());
  s.alTerminar.push((a) => s.irse.alLlover(a));
  sim.onCommand("choose", (_s, c) => {
    if (c.type === "choose") s.irse.onChoose(c.card, c.option);
  });
  return s;
}

/**
 * Para pruebas y la demo (`?demo=sequia`): empieza una sequía ahora en la región de la colonia, de `anios` años (la
 * lluvia, `diaLluvia` días después del comienzo del último año). Devuelve false sin módulo o si ya hay una.
 */
export function forzarSequia(sim: Sim, anios = 1, diaLluvia = 1, dias?: number): boolean {
  const s = modules.get(sim);
  if (!s || s.act) return false;
  s.empezar(anios, diaLluvia);
  // `dias`: que llueva antes (pruebas y demo; el bloque guarda el tick, así que guardar y seguir da lo mismo).
  const a = s.act as SequiaActiva | null;
  if (dias !== undefined && a) a.fin = a.t0 + Math.max(1, dias) * TICKS_PER_DAY;
  return true;
}

/**
 * Parte 3: engancha la sequía con el mundo exterior, el trato, las llegadas y el director (lo llama registerSystems
 * después de instalar el mundo exterior). Sin sequía instalada no hace nada.
 */
export function enlazarSequia(sim: Sim): void {
  modules.get(sim)?.vecinos.enlazar();
}

/**
 * Parte 5: engancha la sequía con las enfermedades (lo llama registerSystems después de instalar la enfermería). Sin
 * sequía o sin enfermería no hace nada. El gancho solo escribe en el hilo: no cambia la partida.
 */
export function enlazarSequiaEnfermeria(sim: Sim): void {
  const s = modules.get(sim);
  const e = enfermeriaOf(sim);
  if (!s || !e) return;
  const prev = e.males.hambreHook;
  e.males.hambreHook = (p, mal, k, causa) => {
    prev?.(p, mal, k, causa);
    s.alEnfermarConHambre(p, mal, k);
  };
}

/** Para la demo: hace llover ya (termina la sequía en curso). */
export function terminarSequia(sim: Sim): boolean {
  const s = modules.get(sim);
  if (!s?.act) return false;
  s.terminar();
  return true;
}

/** Día del año en que estamos (para los textos de las pruebas). */
export function fechaSequia(t: number): string {
  const d = dateOf(t);
  return `año ${d.year}`;
}

/**
 * Parte 5, para pruebas y la demo (`?demo=sequia&caso=enfermos`): sequía de `dias` días con la media ración desde hace
 * más de RACION_DEBIL_DIAS (todos cuentan como débiles por hambre) y uno de los adultos ya tose. Con el contagio por
 * dos, la tos se pega más; en clásico y Desquiciado el agravado puede morir (en calmo no). Al clan vecino también se le
 * seca la cosecha: su gente llega con hambre y puede traer la tos. Devuelve quién enfermó (persona) o −1.
 */
export function enfermosDeSequia(sim: Sim, dias = 20): number {
  const s = modules.get(sim);
  const e = enfermeriaOf(sim);
  if (!s || !e) return -1;
  if (!s.act) forzarSequia(sim, 1, 1, dias);
  s.irse.forzarRacion(sim.tick - (RACION_DEBIL_DIAS + 1) * TICKS_PER_DAY);
  const ag = sim.agents;
  const pe = sim.people instanceof People ? sim.people : null;
  for (let a = 0; a < ag.count; a++) {
    if (ag.activity[a] === Activity.Dead || ag.tier[a] !== Tier.Detailed) continue;
    const p = ag.nameId[a];
    if (pe && pe.ageOf(p) < ADULT_AGE) continue;
    if (e.males.enfermar(p, "tos", ENFERMOS.causaDemo)) return p;
  }
  return -1;
}
