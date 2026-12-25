/**
 * El saber (fase 5): descubrimientos como datos (src/content/saber.ts), portadores, enseñanza, pérdida, chispa y
 * líneas de indagación. Contrato con las eras y la pantalla: ./api.ts. Decisión del 2026-12-18 en
 * docs/decisiones.md ("Fase 5: el saber").
 *
 *   installSaber(sim, st?)   lo llama registerSystems (después de personas, eventos y mundo). Sin módulo de
 *                            personas no instala nada (sim.saber queda null y todo se da por sabido).
 *   saberOf(sim)             el módulo (SaberApi + órdenes), o undefined.
 *   sim.saber                lo mismo, para que los sistemas consulten `sim.saber?.unlocked(clave) ?? true`
 *                            sin importar este módulo.
 *
 * PORTADORES. Lo que sabe cada persona (PersonId) es un bitset (Uint32 por cada 32 descubrimientos) en arreglos
 * planos; vale igual para N0 y N1 (los N1 son portadores "resumidos": nadie los elige para indagar, pero portan,
 * enseñan y aprenden con la misma regla). Un descubrimiento está Sabido mientras quede un portador vivo.
 *
 * SISTEMA "saber": la pasada del día va en SABER_SLICES tajadas (cada 50 ticks, 1/24 de los colonos cada una, sin
 * crear objetos), como la vida por tajadas: con 50 000 N1 una pasada entera era el peor tick del teléfono. Cada
 * colono, cuando le toca su tajada:
 *  1. Si nadie lo había visto y es adulto, viene de otro clan (migrante) y trae lo común de la Piedra Viva.
 *  2. Si aprende algo, avanza con su maestro (más rápido si es niño en lo común, curioso, si ya tiene el oficio,
 *     o si el maestro es hábil o anciano); al 100 % pasa a portador. Si el maestro murió, toma otro de la bolsa.
 *  3. Si no aprende nada y hay maestro libre para algo que le falta y que no llega a su meta (todos para lo común;
 *     3 + pob/10 para lo demás), se pone a aprenderlo: lo más frágil primero; niños desde 3 años en lo común y
 *     desde 6 en oficios.
 *  4. Se cuenta: portadores y aprendices por descubrimiento, y la carga de cada maestro.
 *  5. Si es adulto, porta algo que hoy busca maestro y no tiene aprendiz, entra en la bolsa de maestros libres
 *     (TEACH_SLOTS por descubrimiento; se revalida al tomarlo).
 * La última tajada cierra el día (a la misma hora que la pasada de antes): las cuentas de la vuelta pasan a ser
 * las del día; Sabido sin portadores → Olvidado (carta y crónica), y con un solo portador de algo que habilita un
 * oficio, una carta de aviso (una vez hasta que vuelva a estar seguro); se fijan las metas de la vuelta siguiente;
 * y avanzan las líneas de indagación (se abren en la tajada siguiente, para no juntar los dos picos):
 *  - las líneas abiertas avanzan con el enano asignado (o, despacio, con quien tuvo la idea); la chispa de una
 *    línea nueva (o de una cuya chispa murió) se sortea entre los N0 que pueden indagar mientras pasan sus tajadas,
 *    y la línea se ve desde el cierre siguiente;
 *     al completarse, el descubrimiento queda Sabido con ese enano como primer portador. Si hay menos de 2 líneas
 *     (o menos de 4, con suerte), se abre otra: un descubrimiento posible (saber previo y condición) y un enano
 *     concreto que tiene la chispa (curiosidad, oficio, haber usado el oficio hace poco). Lo olvidado vuelve
 *     primero, a mitad de costo y con lo que alcanzaron a aprender sus aprendices.
 *
 * Costo de indagar: `cost` días de un enano normal, +25 % por cada sabido del mismo dominio, ÷2 si es recuerdo.
 * Quien indaga trabaja al 70 % en lo demás (gancho de velocidad de los sistemas).
 *
 * Guardado: bloque SABER_BLOB (JSON, en la huella). Azar: solo sim.stream(SABER_STREAM). Todo en enteros.
 */
import { LoadError, NEWER_SAVE } from "../save";
import { HechoTipo } from "../cronica/api";
import type { Sim, Command } from "../sim";
import { Activity, Tier } from "../agents";
import { People } from "../people/people";
import { F, NUM_FACETS } from "../people/data";
import { SKILLS, SKILL_LABEL } from "../people/api";
import { ADULT_AGE, CHILD_WORK_AGE, ELDER_AGE } from "../people/life";
import { TICKS_PER_DAY } from "../calendar";
import { eventsOf } from "../events";
import { chronicle } from "../events/director";
import { erasOf } from "../eras";
import { lenguaOf } from "../idioma";
import { hashString } from "../rng";
import { dormido, noSirve, TALLER_VECES } from "../edades/api";
import { METAL, SABER_METAL, PIDE_LA_FUNDICION } from "../../content/metal";
import { PIDE_EL_PASO } from "../../content/saber-eras";
import type { SystemsState } from "../systems/state";
import { DESCUBRIMIENTOS, LOSS_TEXT } from "../../content/saber";
import {
  ERAS,
  SABER_BLOB,
  SABER_STREAM,
  SaberEstado,
  type DescubrimientoDef,
  type EraId,
  type LineaView,
  type SaberApi,
  type SaberCandidate,
  type SaberCommand,
  type SaberView,
} from "./api";
import { tieneForma } from "../eras/forma";
import { EFECTO_FORMA } from "../../content/eras";

export { SABER_BLOB, SABER_STREAM } from "./api";

// ---------------------------------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------------------------------

/** Tajadas por día de la pasada del saber (cada colono, una vez por día; el día se cierra en la última). */
export const SABER_SLICES = 24;
export const SABER_PERIOD = TICKS_PER_DAY / SABER_SLICES;
/** Tick del día (sim.tick % TICKS_PER_DAY) en que se cierra la pasada: el de la pasada única de antes. */
const CLOSE_TICK = 331;
/** Sim corre un sistema cuando (tick + offset) % period === 0. */
const SABER_OFFSET = (SABER_PERIOD - (CLOSE_TICK % SABER_PERIOD)) % SABER_PERIOD;
/** Tajada (0..SABER_SLICES-1) que corre en `tick`; la última cae en CLOSE_TICK. */
export function sliceAt(tick: number): number {
  const j = Math.floor(tick / SABER_PERIOD) - Math.floor(CLOSE_TICK / SABER_PERIOD) - 1;
  return ((j % SABER_SLICES) + SABER_SLICES) % SABER_SLICES;
}
/** 2: con el estado de la vuelta en curso (tajadas). Un bloque 1 carga y recuenta. */
const FORMAT = 2;
/** Líneas abiertas: mínimo que se repone siempre y máximo. */
export const MIN_LINES = 2;
export const MAX_LINES = 4;
/** % por día de abrir una línea más cuando ya hay MIN_LINES. */
const EXTRA_LINE_PCT = 15;
/** Día en que se ve la primera línea (se abre la víspera; los primeros días son para aprender a jugar). */
export const FIRST_LINE_DAY = 3;
/** Maestros libres en la bolsa de cada descubrimiento. */
const TEACH_SLOTS = 16;
/**
 * Sin nadie asignado, quien tuvo la idea (la chispa) indaga solo, a este % de su velocidad (speedOf): una línea
 * termina sin órdenes en unos 25–45 días (REV5-08: con los costos del Asentamiento al doble); asignar a alguien la lleva a su velocidad entera y elige a quién.
 */
const SPARK_PCT = 35;
/** Lo mínimo que avanza sola (centésimas de día por día), aunque la chispa esté en crisis o le falte oficio. */
const SPARK_MIN = 20;
/** Velocidad de trabajo (%) de quien indaga, en lo demás. */
export const INQUIRY_WORK_PCT = 70;
/** Edad mínima para aprender lo común y los oficios. */
const COMMON_LEARN_AGE = 3;
/** Ticks desde el último uso del oficio que cuentan como "exposición" para la chispa. */
const EXPOSURE_TICKS = 2 * TICKS_PER_DAY;
const NONE = 255;

const DEFS: readonly DescubrimientoDef[] = DESCUBRIMIENTOS;
const D = DEFS.length;
const W = Math.ceil(D / 32);
const INDEX = new Map(DEFS.map((d, i) => [d.id, i]));
const SKILL_OF = DEFS.map((d) => Math.max(0, (SKILLS as readonly string[]).indexOf(d.skill)));
const REQ = DEFS.map((d) => d.requires.map((g) => g.map((id) => INDEX.get(id) ?? -1).filter((i) => i >= 0)));
const ERA_ORDER: readonly EraId[] = ["piedra_viva", "asentamiento", "bronce_runas"];
/** Claves que habilitan algo y qué deja de andar si se pierden. */
const LOSS = DEFS.map((d) => d.unlocks.map((u) => LOSS_TEXT[u]).find(Boolean) ?? null);

type Op = "<" | "<=" | ">" | ">=" | "==";
interface Cond {
  m: string;
  op: Op;
  v: number;
}
/** "huertos>=3; poblacion>=12" → condiciones (métricas del motor de eventos). */
export function parseWhen(s: string | undefined): Cond[] {
  if (!s) return [];
  const out: Cond[] = [];
  for (const part of s.split(/[;,&]/)) {
    const t = part.trim();
    if (!t) continue;
    const m = /^([a-z_]+)\s*(<=|>=|==|<|>|=)\s*(-?\d+)$/.exec(t);
    if (!m) throw new Error(`saber: condición inválida «${t}»`);
    out.push({ m: m[1], op: (m[2] === "=" ? "==" : m[2]) as Op, v: Number(m[3]) });
  }
  return out;
}
const WHEN = DEFS.map((d) => parseWhen(d.when));
// --- Fase 10, tramo 10a: los campos nuevos de DescubrimientoDef (ensena, sirve, concepto, primeraVez) ---
/**
 * Primer descubrimiento del tramo 10a (`SABER_METAL`, al final; los del 10c van antes). Mientras ninguno desde
 * aquí se toque, el bloque se escribe con D_LEGADO descubrimientos: una partida sin las eras guarda lo mismo que antes
 * (mismo `stateHash`), y un bloque de D_LEGADO carga sin recontar.
 */
const SABER_METAL_IDS = new Set(SABER_METAL.map((d) => d.id));
const D_LEGADO = ((k: number) => (k < 0 ? D : k))(DEFS.findIndex((d) => SABER_METAL_IDS.has(d.id)));
const W_LEGADO = Math.max(1, Math.ceil(D_LEGADO / 32));
/** "taller": se aprende ayudando a un portador en su obra (TALLER_VECES), nunca de maestro y aprendiz. */
const TALLER = DEFS.map((d) => d.ensena === "taller");
/** Saber de las eras 3 a 6: no se indaga hasta que la colonia llega a su era. */
const EDAD10 = DEFS.map((d) => d.ensena !== undefined);
const SIRVE = DEFS.map((d) => parseWhen(d.sirve));
/**
 * Los del 10a y los que entraron después (Bronce jugable: 10b, 10d y 10e) no se indagan antes de su era; runas y
 * tablillas siguen su `when`. Lo que pide la prueba de la fundición del paso al Bronce (`PIDE_LA_FUNDICION` de
 * content/metal.ts) se indaga desde la era anterior: la prueba es un hecho del Asentamiento.
 */
const ERA_PUESTA = DEFS.map((_d, i) => i >= D_LEGADO);
const UNA_ERA_ANTES = DEFS.map((d) => PIDE_LA_FUNDICION.includes(d.id) || PIDE_EL_PASO.includes(d.id)); // eras jugables: lo que pide cada paso


const cmp = (a: number, op: Op, b: number) => (op === "<" ? a < b : op === "<=" ? a <= b : op === ">" ? a > b : op === ">=" ? a >= b : a === b);
const idiv = (a: number, b: number) => Math.floor(a / b);

// ---------------------------------------------------------------------------------------------
// Módulo
// ---------------------------------------------------------------------------------------------

const modules = new WeakMap<Sim, SaberModule>();

/** Módulo del saber de una simulación (undefined si no se instaló). */
export function saberOf(sim: Sim): SaberModule | undefined {
  return modules.get(sim);
}

/** Estado guardado (bloque SABER_BLOB). */
interface SaberBlob {
  f: number;
  n: number; // personas guardadas
  state: number[];
  lost: number[];
  warned: number[];
  recover: number[];
  /** Formato 2: llegó a tener 2 o más portadores (REV5-04). */
  wide?: number[];
  known: number[];
  learn: number[];
  pct: number[];
  teacher: number[];
  seen: number[];
  lines: number[][]; // [d, prog, cost, who, spark, why, recovery, opened, wait, sum] (wait y sum desde el formato 2)
  /** Formato 2: la vuelta de tajadas en curso (sin él, se recuenta al cargar). */
  cyc?: CycleBlob;
  /** Fase 8b: el porqué de cada línea que abrió una ruina (exposición), solo si alguna lo tiene. */
  fu?: string[];
  /** MD4: portadores a medias [d, persona, d, persona…], solo si hay alguno. */
  me?: number[];
  /** 10a: ayudas en los saberes "taller" [clave, n, …]; nombres en la lengua [[id, palabra]]; cartas de "no sirve" dadas. */
  ta?: number[];
  co?: [string, string][];
  ns?: string[];
}

/** Estado de la vuelta de tajadas: cuentas del día y de la vuelta, metas, bolsa de maestros y cargas (dispersas). */
interface CycleBlob {
  n: number;
  full: number;
  pop: number;
  apop: number;
  car: number[];
  lea: number[];
  acar: number[];
  one?: number[];
  aone?: number[];
  alea: number[];
  need: number[];
  order: number[];
  ow: number[];
  /** Bolsa: por descubrimiento, los maestros (PersonId) en orden. */
  pool: number[][];
  /** [persona, carga, ...] solo de las cargas no nulas. */
  load: number[];
  aload: number[];
}

export class SaberModule implements SaberApi {
  readonly sim: Sim;
  readonly people: People;
  // --- por descubrimiento (guardado)
  readonly state = new Uint8Array(D);
  /** Veces que se perdió (tope 255). */
  readonly lostTimes = new Uint8Array(D);
  /** Aviso de "solo uno lo sabe" ya dado (se rearma al volver a 3 portadores). */
  readonly warned = new Uint8Array(D);
  /** 1 si llegó a tener 2 o más portadores (REV5-04: quedarse con uno solo después avisa; recién descubierto, no). */
  readonly wide = new Uint8Array(D);
  /** Lo que alcanzaron a aprender los aprendices al perderse (0..100): adelanta el recuerdo. */
  readonly recover = new Uint8Array(D);
  // --- por persona (guardado)
  cap = 0;
  known = new Uint32Array(0);
  /** Descubrimiento que aprende + 1 (0 = nada). */
  learn = new Uint8Array(0);
  pct = new Uint8Array(0);
  /** Maestro (PersonId) o -1. */
  teacher = new Int32Array(0);
  /** 1 = ya se le vio (para saber quién llega de afuera). */
  seen = new Uint8Array(0);
  // --- líneas (guardado)
  readonly lineD = new Int16Array(MAX_LINES).fill(-1);
  readonly lineProg = new Int32Array(MAX_LINES);
  readonly lineCost = new Int32Array(MAX_LINES);
  /** Asignado (PersonId) o -1. */
  readonly lineWho = new Int32Array(MAX_LINES).fill(-1);
  /** Quien tuvo la idea (PersonId) o -1. */
  readonly lineSpark = new Int32Array(MAX_LINES).fill(-1);
  /** Frase de la chispa (índice en def.why; NONE = recuerdo). */
  readonly lineWhy = new Uint8Array(MAX_LINES);
  readonly lineRecovery = new Uint8Array(MAX_LINES);
  readonly lineOpened = new Int32Array(MAX_LINES);
  /**
   * 1 mientras se busca la chispa (línea recién abierta o cuya chispa murió): cada enano N0 que puede indagar entra
   * en un sorteo con peso al pasar su tajada (`lineSum`: peso acumulado); al cerrar el día la línea queda con el
   * elegido, o se cierra si no hubo nadie. Mientras tanto no se ve ni avanza.
   */
  readonly lineWait = new Uint8Array(MAX_LINES);
  readonly lineSum = new Int32Array(MAX_LINES);
  /** Fase 8b: el porqué de la línea cuando la abrió o adelantó una ruina ("Los tiestos de … dicen …"); "" si no. */
  readonly lineFuente: string[] = new Array<string>(MAX_LINES).fill("");
  // --- la vuelta de tajadas (guardado en `cyc`: guardar a mitad del día y seguir = no guardar)
  /** Portadores y aprendices del día (de la última vuelta completa, con los cambios de hoy). */
  readonly carriers = new Int32Array(D);
  readonly learners = new Int32Array(D);
  private pop = 0;
  /** Aprendices de cada maestro (PersonId) en el día. */
  private load = new Uint8Array(0);
  /** Cuentas de la vuelta en curso: al cerrar el día pasan a ser las del día. */
  private readonly accCarriers = new Int32Array(D);
  /** Un portador vivo de cada descubrimiento (el último contado), del día y de la vuelta: el único, si hay uno. */
  private readonly one = new Int32Array(D).fill(-1);
  private readonly accOne = new Int32Array(D).fill(-1);
  private readonly accLearners = new Int32Array(D);
  private accPop = 0;
  private accLoad = new Uint8Array(0);
  /** Ranuras de colonos que recorre la vuelta (las de más allá entran en la siguiente). */
  private cycN = 0;
  /** 1 si la vuelta empezó en la tajada 0 (sus cuentas son completas). */
  private cycFull = 0;
  /** Aprendices que faltan para la meta de cada descubrimiento en esta vuelta, y orden de lo más frágil. */
  private readonly need = new Int32Array(D);
  private needTotal = 0;
  private readonly order = new Int32Array(D);
  /** Bolsa de maestros libres por descubrimiento (PersonId; se revalidan al tomarlos). */
  private readonly freeT = new Int32Array(D * TEACH_SLOTS);
  private readonly freeN = new Int32Array(D);
  /** Bits: descubrimientos con un aprendiz que perdió a su maestro en esta vuelta. */
  private readonly orphanWant = new Uint32Array(W);
  // --- derivados (de lo anterior o de los colonos; no se guardan)
  /** Hace falta maestro (meta sin cubrir o huérfano) / hay meta y alguien en la bolsa. */
  private readonly wantBits = new Uint32Array(W);
  private readonly openBits = new Uint32Array(W);
  /** Persona → ranura de su colono (o -1); se rehace cuando cambian las ranuras (agentOf lo valida). */
  private pAgent = new Int32Array(0);
  private pVer = -1;
  private pCount = -1;
  private pTier: Uint8Array | null = null;
  private readonly weights = new Int32Array(Math.max(D, 1));
  private unlockedSet = new Set<string>();
  /**
   * Sube con cada cambio de lo que muestran las vistas (cierre del día, órdenes, pérdidas, recuerdos y
   * descubrimientos; el avance de cada aprendiz se ve al cerrar el día). La pantalla rearma sus datos solo si cambió (AUD5-01). No se guarda ni entra en la huella.
   */
  version = 0;
  /**
   * "Magia y dioses", MD2: lo arcano (dominio "arcano") no se indaga ni lo saben los fundadores hasta que la colonia lo
   * vio (la magia lo abre al exponerlo: un dios que despierta, un lugar que habla, un grabado de alguien con don). Sin
   * el módulo de la magia, nunca. No se guarda (lo guarda la magia).
   */
  arcanoAbre: ((id: string) => boolean) | null = null;

  constructor(sim: Sim, people: People) {
    this.sim = sim;
    this.people = people;
    this.ensure(people.count);
  }

  // ------------------------------------------------------------------ capacidad y bits

  ensure(n: number): void {
    if (n <= this.cap) return;
    const cap = Math.max(n, this.cap * 2, 16);
    const g = <T extends Uint8Array | Int32Array | Uint32Array>(a: T, len: number, fill = 0): T => {
      const b = new (a.constructor as new (n: number) => T)(len);
      if (fill) b.fill(fill);
      b.set(a);
      return b;
    };
    this.known = g(this.known, cap * W);
    this.learn = g(this.learn, cap);
    this.pct = g(this.pct, cap);
    this.teacher = g(this.teacher, cap, -1);
    this.seen = g(this.seen, cap);
    this.load = g(this.load, cap);
    this.accLoad = g(this.accLoad, cap);
    this.pAgent = new Int32Array(cap).fill(-1);
    this.pVer = -1;
    this.cap = cap;
  }

  knows(p: number, d: number): boolean {
    return p >= 0 && p < this.cap && (this.known[p * W + (d >> 5)] & (1 << (d & 31))) !== 0;
  }
  private setKnown(p: number, d: number): void {
    this.known[p * W + (d >> 5)] |= 1 << (d & 31);
  }
  private clearKnown(p: number, d: number): void {
    this.known[p * W + (d >> 5)] &= ~(1 << (d & 31));
  }

  // ------------------------------------------------------------------ personas

  /** Colono vivo de una persona (cualquier nivel), o -1. */
  agentOf(p: number): number {
    const pe = this.people;
    if (p < 0 || p >= pe.count || pe.dead[p]) return -1;
    const ag = this.sim.agents;
    // Primero el mapa de las personas (al día con nacimientos y llegadas); si no sirve, el propio (O(colonos) al rehacerlo).
    const a0 = p < pe.agentOf.length ? pe.agentOf[p] : -1;
    if (this.slotOf(a0, p)) return a0;
    if (ag.tierVersion !== this.pVer || ag.count !== this.pCount || ag.tier !== this.pTier || p >= this.cap) this.syncAgents();
    const a = this.pAgent[p];
    return this.slotOf(a, p) ? a : -1;
  }
  /** ¿La ranura `a` es el colono vivo de `p`? */
  private slotOf(a: number, p: number): boolean {
    const ag = this.sim.agents;
    return a >= 0 && a < ag.count && ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead && ag.nameId[a] === p;
  }

  /** Persona → ranura, de las ranuras de ahora (solo cuando cambiaron: altas, bajas y niveles). */
  private syncAgents(): void {
    const ag = this.sim.agents;
    this.ensure(this.people.count);
    this.pAgent.fill(-1);
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] === Tier.Free) continue;
      const p = ag.nameId[a];
      if (p >= 0 && p < this.cap) this.pAgent[p] = a;
    }
    this.pVer = ag.tierVersion;
    this.pCount = ag.count;
    this.pTier = ag.tier;
  }
  private isN0(p: number): boolean {
    const a = this.agentOf(p);
    return a >= 0 && this.sim.agents.tier[a] === Tier.Detailed;
  }
  private curiosity(p: number): number {
    return this.people.facet[p * NUM_FACETS + F.curiosidad];
  }
  private name(p: number): string {
    return this.sim.names[p] ?? "Alguien";
  }
  private first(p: number): string {
    return this.name(p).split(" ")[0];
  }

  // ------------------------------------------------------------------ API pública (SaberApi)

  has(id: string): boolean {
    const d = INDEX.get(id);
    return d !== undefined && this.state[d] === SaberEstado.Sabido;
  }

  unlocked(key: string): boolean {
    return this.unlockedSet.has(key);
  }

  keyCount(era: EraId): { known: number; total: number } {
    let known = 0;
    let total = 0;
    for (let d = 0; d < D; d++)
      if (DEFS[d].era === era && DEFS[d].key) {
        total++;
        if (this.state[d] === SaberEstado.Sabido) known++;
      }
    return { known, total };
  }

  eraCount(era: EraId): { known: number; total: number } {
    let known = 0;
    let total = 0;
    for (let d = 0; d < D; d++)
      if (DEFS[d].era === era) {
        total++;
        if (this.state[d] === SaberEstado.Sabido) known++;
      }
    return { known, total };
  }

  counts(): { known: number; lost: number } {
    let known = 0;
    let lost = 0;
    for (let d = 0; d < D; d++) {
      if (this.state[d] === SaberEstado.Sabido) known++;
      if (this.lostTimes[d] > 0) lost++;
    }
    return { known, lost };
  }

  personKnows(person: number): string[] {
    const out: string[] = [];
    for (let d = 0; d < D; d++) if (this.knows(person, d)) out.push(DEFS[d].id);
    return out;
  }

  atRisk(): string[] {
    const out: string[] = [];
    for (let d = 0; d < D; d++) if (this.state[d] === SaberEstado.Sabido && this.riskOf(d, -1, this.carriers[d], this.learners[d]) === 2) out.push(DEFS[d].id);
    return out;
  }

  forget(era: EraId, n: number): string[] {
    const out: string[] = [];
    for (let k = 0; k < n; k++) {
      // Lo más frágil primero; lo común (fuego, hongos, relatos) al final: perderlo de golpe sería injusto.
      let best = -1;
      let bestScore = 0;
      for (let d = 0; d < D; d++) {
        if (DEFS[d].era !== era || this.state[d] !== SaberEstado.Sabido) continue;
        const score = (DEFS[d].common ? 1_000_000 : 0) + this.carriers[d] * 100 + (D - d);
        if (best < 0 || score < bestScore) {
          best = d;
          bestScore = score;
        }
      }
      if (best < 0) break;
      this.lose(best, true);
      out.push(DEFS[best].id);
    }
    return out;
  }

  views(): { known: SaberView[]; lines: LineaView[] } {
    return { known: this.knownViews(), lines: this.lineViews() };
  }

  /**
   * Quién podría indagar una línea (AUD5-05: la única fuente, la pide la pantalla al abrir la lista): los adultos N0
   * que pueden indagar, de más rápido a más lento (speedOf), con la nota y los días que tardarían. Primero los
   * libres; después los que ya indagan otra línea (`busy`, la dejarían). Sin el asignado de esta línea.
   */
  candidates(lineId: string): SaberCandidate[] {
    const d = INDEX.get(lineId);
    const k = d === undefined ? -1 : this.lineD.indexOf(d);
    if (k < 0 || this.lineWait[k]) return [];
    const left = Math.max(0, this.lineCost[k] - this.lineProg[k]);
    const who = this.lineWho[k];
    const ag = this.sim.agents;
    ag.tierLists();
    const out: (SaberCandidate & { v: number })[] = [];
    for (let i = 0; i < ag.n0Count; i++) {
      const a = ag.n0[i];
      const p = ag.nameId[a];
      if (p === who || !this.canInquire(p)) continue;
      const v = this.speedOf(p, d!);
      if (v <= 0) continue;
      const c: SaberCandidate & { v: number } = { id: a, person: p, name: this.name(p), note: this.noteOf(p, d!), etaDays: Math.ceil(left / v), v };
      const busy = this.inquiryOf(p);
      if (busy) c.busy = busy;
      out.push(c);
    }
    out.sort((x, y) => Number(!!x.busy) - Number(!!y.busy) || y.v - x.v || x.id - y.id);
    return out.map(({ v: _v, ...c }) => c);
  }

  /** Lo que aprende una persona ahora (id y avance 0..100), o null: para la ficha. */
  learningOf(person: number): { id: string; pct: number } | null {
    if (person < 0 || person >= this.cap || !this.learn[person]) return null;
    return { id: DEFS[this.learn[person] - 1].id, pct: this.pct[person] };
  }

  // ------------------------------------------------------------------ órdenes

  command(cmd: SaberCommand): void {
    this.version++;
    const ag = this.sim.agents;
    const pOf = (a: number) => (Number.isInteger(a) && a >= 0 && a < ag.count && ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead ? ag.nameId[a] : -1);
    if (cmd.type === "inquiry_assign") {
      const d = INDEX.get(cmd.line);
      const k = d === undefined ? -1 : this.lineD.indexOf(d);
      if (k < 0 || this.lineWait[k]) return;
      if (cmd.agent === -1) {
        this.lineWho[k] = -1;
        return;
      }
      const p = pOf(cmd.agent);
      if (p < 0 || !this.canInquire(p)) return;
      for (let j = 0; j < MAX_LINES; j++) if (this.lineWho[j] === p) this.lineWho[j] = -1; // una línea por enano
      this.lineWho[k] = p;
      this.sim.say(`${this.name(p)} se pone a indagar: ${DEFS[d!].name}.`);
    } else if (cmd.type === "inquiry_teach") {
      const d = INDEX.get(cmd.saber);
      const t = pOf(cmd.teacher);
      const l = pOf(cmd.learner);
      if (d === undefined || t < 0 || l < 0 || t === l) return;
      this.ensure(this.people.count);
      if (!this.knows(t, d) || this.knows(l, d) || this.people.ageOf(t) < ADULT_AGE || !this.canLearn(l, d)) return;
      if (this.learn[l] !== d + 1) this.pct[l] = 0;
      this.learn[l] = d + 1;
      this.teacher[l] = t;
      this.sim.say(`${this.name(t)} empieza a enseñarle a ${this.name(l)}: ${DEFS[d].name}.`);
    }
  }

  /** ¿Puede indagar? Adulto N0 vivo. */
  canInquire(p: number): boolean {
    return this.isN0(p) && this.people.ageOf(p) >= ADULT_AGE;
  }
  private canLearn(p: number, d: number): boolean {
    if (TALLER[d]) return false; // 10a: lo de taller se aprende ayudando
    return this.people.ageOf(p) >= (DEFS[d].common ? COMMON_LEARN_AGE : CHILD_WORK_AGE);
  }

  inquiryOf(person: number): string | null {
    for (let k = 0; k < MAX_LINES; k++) if (this.lineWho[k] === person && this.lineD[k] >= 0) return DEFS[this.lineD[k]].name;
    return null;
  }

  /** ¿Está indagando? (velocidad en lo demás al INQUIRY_WORK_PCT). */
  inquiring(p: number): boolean {
    for (let k = 0; k < MAX_LINES; k++) if (this.lineWho[k] === p && this.lineD[k] >= 0) return true;
    return false;
  }

  // ------------------------------------------------------------------ fundadores

  /** Lo que la expedición sabe al llegar (o al cargar una partida sin bloque): Piedra Viva. */
  seedFounders(): void {
    const pe = this.people;
    this.recount();
    const living: number[] = [];
    for (let p = 0; p < pe.count; p++) {
      if (this.agentOf(p) < 0) continue;
      this.seen[p] = 1;
      living.push(p);
    }
    for (let d = 0; d < D; d++) {
      const def = DEFS[d];
      if (def.era !== "piedra_viva" || def.domain === "arcano") continue; // MD2: lo arcano no lo trae nadie
      const adults = living.filter((p) => pe.ageOf(p) >= ADULT_AGE);
      if (def.common) for (const p of living) {
        if (pe.ageOf(p) >= COMMON_LEARN_AGE) this.setKnown(p, d);
      }
      else {
        const s = SKILL_OF[d];
        const best = adults.slice().sort((a, b) => pe.skillLevel(b, s) - pe.skillLevel(a, s) || a - b);
        for (const p of best.slice(0, def.founders ?? 3)) this.setKnown(p, d);
      }
      if (adults.length || def.common) this.state[d] = SaberEstado.Sabido;
    }
    this.refreshUnlocked();
  }

  // ------------------------------------------------------------------ pasada diaria (por tajadas)

  /**
   * Recuento entero e inmediato (al empezar, al cargar un bloque sin vuelta y en pruebas): cuentas del día, carga
   * de los maestros, metas y orden. No enseña ni toca lo guardado de cada persona. O(colonos).
   */
  recount(): void {
    this.ensure(this.people.count);
    this.startCycle();
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) this.countAgent(a);
    this.closeCounts();
    this.cycFull = 0;
    this.prepDay();
  }

  /** Riesgo 0..2 según portadores, aprendices y edad del mayor. */
  private riskOf(_d: number, oldest: number, c: number, l: number): 0 | 1 | 2 {
    if (c <= 1) return 2;
    if (c === 2 && oldest >= ELDER_AGE) return 2;
    if (c === 2 && l === 0) return 1;
    return 0;
  }

  /** Meta de portadores: todos para lo común; 3 + pob/10 para lo demás. */
  private target(d: number): number {
    return DEFS[d].common ? this.pop : Math.min(this.pop, 3 + idiv(this.pop, 10));
  }

  /** Lo que corre el sistema en `tick`: su tajada de colonos y, en la última, el cierre del día. */
  runSlice(tick: number): void {
    const k = sliceAt(tick);
    this.ensure(this.people.count);
    if (k === 0) {
      this.openLines(); // apertura de líneas, aparte del cierre del día para no juntar los dos picos
      this.startCycle();
    }
    const n = this.cycN;
    const hi = Math.min(this.sim.agents.count, idiv((k + 1) * n, SABER_SLICES));
    for (let a = idiv(k * n, SABER_SLICES); a < hi; a++) this.visitAgent(a);
    if (k === SABER_SLICES - 1) this.endDay();
  }

  /** Una vuelta entera de golpe y el cierre del día (pruebas; el juego usa las tajadas). */
  run(): void {
    this.ensure(this.people.count);
    this.startCycle();
    for (let a = 0; a < this.cycN; a++) this.visitAgent(a);
    this.endDay();
    this.openLines();
  }

  private startCycle(): void {
    this.accCarriers.fill(0);
    this.accOne.fill(-1);
    this.accLearners.fill(0);
    this.accPop = 0;
    this.accLoad.fill(0);
    this.cycN = this.sim.agents.count;
    this.cycFull = 1;
  }

  /** Las cuentas de la vuelta pasan a ser las del día. */
  private closeCounts(): void {
    this.carriers.set(this.accCarriers);
    this.one.set(this.accOne);
    this.learners.set(this.accLearners);
    this.pop = this.accPop;
    this.load.set(this.accLoad);
  }

  /** Persona viva de la ranura `a`, o -1. */
  private livePerson(a: number): number {
    const ag = this.sim.agents;
    if (ag.tier[a] === Tier.Free || ag.activity[a] === Activity.Dead) return -1;
    const p = ag.nameId[a];
    return p < 0 || p >= this.people.count || this.people.dead[p] ? -1 : p;
  }

  /** Paso 4: cuenta a la persona de la ranura `a` en la vuelta. */
  private countAgent(a: number): number {
    const p = this.livePerson(a);
    if (p < 0) return -1;
    this.accPop++;
    const known = this.known;
    for (let w = 0; w < W; w++) {
      let bits = known[p * W + w];
      while (bits) {
        const b = 31 - Math.clz32(bits);
        bits &= ~(1 << b);
        this.accCarriers[w * 32 + b]++;
        this.accOne[w * 32 + b] = p;
      }
    }
    const l = this.learn[p];
    if (l) {
      this.accLearners[l - 1]++;
      const t = this.teacher[p];
      if (t >= 0 && t < this.cap && this.accLoad[t] < 255) this.accLoad[t]++;
    }
    return p;
  }

  /** Pasos 1 a 5 de la persona de la ranura `a` (ver el comentario del archivo). */
  private visitAgent(a: number): void {
    const p = this.livePerson(a);
    if (p < 0) return;
    const pe = this.people;
    const sim = this.sim;
    // 1. Recién llegado: un adulto que nadie había visto viene de otro clan y trae lo común de la Piedra Viva.
    if (!this.seen[p]) {
      this.seen[p] = 1;
      if (pe.ageOf(p) >= ADULT_AGE)
        for (let d = 0; d < D; d++)
          if (DEFS[d].common && DEFS[d].era === "piedra_viva" && !this.knows(p, d)) {
            this.setKnown(p, d);
            if (this.state[d] !== SaberEstado.Sabido) {
              this.carriers[d]++;
              this.regain(d, p, `${this.name(p)}, recién llegado, trajo consigo ${DEFS[d].name.toLowerCase()}.`);
            }
          }
    }
    // 2. Enseñanza en curso.
    let l = this.learn[p];
    if (l) {
      const d = l - 1;
      const t = this.teacher[p];
      if (this.knows(p, d)) {
        this.stopLearning(p);
        l = 0;
      } else if (t < 0 || this.agentOf(t) < 0 || !this.knows(t, d)) {
        // Sin maestro: toma otro de la bolsa (conserva lo aprendido) y sigue mañana; si no hay, lo pide.
        const nt = this.takeTeacher(d);
        this.teacher[p] = nt;
        if (nt >= 0) this.load[nt] = 1;
        else {
          this.orphanWant[d >> 5] |= 1 << (d & 31);
          this.wantBits[d >> 5] |= 1 << (d & 31);
        }
      } else {
        const v = this.pct[p] + (this.medias.length && this.aMedias(t, d) ? Math.max(1, idiv(this.teachRate(t, p, d), 2)) : this.teachRate(t, p, d));
        if (v >= 100) {
          // MD4: quien lo sabía a medias termina de entenderlo al enseñarlo entero.
          if (this.medias.length) this.medias = this.medias.filter((m) => !(m[0] === d && m[1] === t));
          this.setKnown(p, d);
          this.carriers[d]++;
          if (this.learners[d] > 0) this.learners[d]--;
          if (this.load[t] > 0) this.load[t]--;
          this.stopLearning(p);
          l = 0;
          if (this.carriers[d] === 2 && sim.agents.tier[a] === Tier.Detailed) sim.say(`${this.name(p)} ya sabe ${DEFS[d].name.toLowerCase()}: se lo enseñó ${this.first(t)}.`);
        } else this.pct[p] = v;
      }
    }
    // 3. Enseñanza automática: aprende lo más frágil que le falte y tenga maestro libre.
    if (!l && this.needTotal > 0) {
      const age = pe.ageOf(p);
      let any = 0;
      for (let w = 0; w < W; w++) any |= this.openBits[w] & ~this.known[p * W + w];
      if (any && age >= COMMON_LEARN_AGE)
        for (let i = 0; i < D; i++) {
          const d = this.order[i];
          if (this.need[d] <= 0 || this.freeN[d] === 0 || this.knows(p, d)) continue;
          if (age < (DEFS[d].common ? COMMON_LEARN_AGE : CHILD_WORK_AGE)) continue;
          const t = this.takeTeacher(d);
          if (t < 0) continue;
          this.learn[p] = d + 1;
          this.pct[p] = 0;
          this.teacher[p] = t;
          this.load[t] = 1;
          this.need[d]--;
          this.needTotal--;
          this.learners[d]++;
          this.mark(d);
          break;
        }
    }
    // 4. Cuenta (y, si es N0, entra en el sorteo de las chispas pendientes).
    this.countAgent(a);
    if (sim.agents.tier[a] === Tier.Detailed) this.offerSpark(p);
    // 5. Maestro libre: adulto, sin aprendiz, que porta algo que hoy busca maestro.
    if (this.load[p] > 0) return;
    let has = 0;
    for (let w = 0; w < W; w++) has |= this.known[p * W + w] & this.wantBits[w];
    if (!has || pe.ageOf(p) < ADULT_AGE) return;
    for (let w = 0; w < W; w++) {
      let bits = this.known[p * W + w] & this.wantBits[w];
      while (bits) {
        const b = 31 - Math.clz32(bits);
        bits &= ~(1 << b);
        const d = w * 32 + b;
        const n = this.freeN[d];
        if (n >= TEACH_SLOTS) continue;
        let dup = false;
        for (let j = 0; j < n && !dup; j++) dup = this.freeT[d * TEACH_SLOTS + j] === p;
        if (dup) continue;
        this.freeT[d * TEACH_SLOTS + n] = p;
        this.freeN[d] = n + 1;
        this.mark(d);
      }
    }
  }

  /** Un maestro válido de la bolsa de `d` (vivo, adulto, sin aprendiz y que lo sabe), o -1. Descarta los que no. */
  private takeTeacher(d: number): number {
    while (this.freeN[d] > 0) {
      const t = this.freeT[d * TEACH_SLOTS + --this.freeN[d]];
      if (this.load[t] === 0 && this.knows(t, d) && this.agentOf(t) >= 0 && this.people.ageOf(t) >= ADULT_AGE) {
        this.mark(d);
        return t;
      }
    }
    this.mark(d);
    return -1;
  }

  /** Bits derivados de `d`: busca maestro (meta o huérfano) y tiene meta con alguien en la bolsa. */
  private mark(d: number): void {
    const w = d >> 5;
    const bit = 1 << (d & 31);
    if (this.need[d] > 0 || this.orphanWant[w] & bit) this.wantBits[w] |= bit;
    else this.wantBits[w] &= ~bit;
    if (this.need[d] > 0 && this.freeN[d] > 0) this.openBits[w] |= bit;
    else this.openBits[w] &= ~bit;
  }

  /** Metas de la vuelta que empieza: aprendices que faltan por descubrimiento y orden (lo más frágil primero). */
  private prepDay(): void {
    this.needTotal = 0;
    this.orphanWant.fill(0);
    for (let d = 0; d < D; d++) {
      this.need[d] = this.state[d] === SaberEstado.Sabido && !TALLER[d] ? Math.max(0, this.target(d) - this.carriers[d] - this.learners[d]) : 0;
      this.needTotal += this.need[d];
    }
    this.sortOrder();
    for (let d = 0; d < D; d++) this.mark(d);
  }

  /** Orden por portadores (insertion sort sobre D, sin objetos; estable por índice). */
  private sortOrder(): void {
    for (let d = 0; d < D; d++) {
      let j = d;
      while (j > 0 && this.carriers[this.order[j - 1]] > this.carriers[d]) {
        this.order[j] = this.order[j - 1];
        j--;
      }
      this.order[j] = d;
    }
  }

  /** Cierre del día (última tajada): cuentas, pérdidas y avisos, metas de mañana e indagación. */
  private endDay(): void {
    if (this.cycFull) this.closeCounts();
    this.cycFull = 0;
    this.version++;
    if (this.pop === 0) return;
    for (let d = 0; d < D; d++) {
      if (this.state[d] !== SaberEstado.Sabido) continue;
      if (this.carriers[d] === 0) this.lose(d, false);
      else if (this.carriers[d] >= 3) this.warned[d] = 0;
      else if (this.carriers[d] === 1 && !this.warned[d] && (LOSS[d] || DEFS[d].key) && this.pop >= 2) this.warnLast(d);
      if (this.carriers[d] >= 2) this.wide[d] = 1;
    }
    this.prepDay();
    this.finishSparks();
    this.advanceLines();
  }

  /** Puntos por día (0..100) que avanza un aprendiz `p` con el maestro `t`. */
  private teachRate(t: number, p: number, d: number): number {
    const pe = this.people;
    const s = SKILL_OF[d];
    let r = 12 + idiv(pe.skillLevel(t, s), 2) + idiv(this.curiosity(p), 10) + Math.min(10, pe.skillLevel(p, s));
    if (pe.ageOf(t) >= ELDER_AGE) r += 5; // los viejos enseñan mejor
    if (DEFS[d].common) r += pe.ageOf(p) < ADULT_AGE ? 15 : 8; // lo común se aprende mirando
    const b = this.teachBoost();
    if (b.elders && pe.ageOf(t) >= ELDER_AGE) r += 10; // "Que enseñen lo que saben"
    r = idiv(r * b.pct, 100);
    return Math.max(8, Math.min(idiv(50 * b.pct, 100), r));
  }

  /**
   * REV5-09: las decisiones de las crisis cambian cómo se enseña, no solo un número del medidor: aprendices con
   * ración (+50 %), enseñar por obligación (+30 %), respetar el secreto (−25 %), los viejos enseñan (+10 si el
   * maestro es viejo). Se lee de las banderas del director una vez por tick (no se guarda: sale del estado).
   */
  private teachBoost(): { pct: number; elders: boolean } {
    const now = this.sim.tick;
    if (this.boostAt !== now) {
      this.boostAt = now;
      const ctx = eventsOf(this.sim)?.ctx;
      let pct = 100;
      if (ctx?.flag("era_aprendices")) pct += 50;
      if (ctx?.flag("era_ensenanza")) pct += 30;
      if (ctx?.flag("era_secreto")) pct -= 25;
      // Paso de era con sentido (2026-12-24): "Lo de todos" enseña más lento; "La casa de los mayores", los viejos mejor.
      if (tieneForma(this.sim, "comun")) pct = Math.floor((pct * EFECTO_FORMA.ensenaPct) / 100);
      this.boost = { pct, elders: !!ctx?.flag("era_viejos_ensenan") || tieneForma(this.sim, "mayores") };
    }
    return this.boost;
  }
  private boostAt = -1;
  private boost = { pct: 100, elders: false };
  /**
   * Fase 8 (dificultad calmo, src/content/dificultad.ts): % del camino que queda recordado al olvidarse un saber
   * ("semi-recordado"). 0 en clásico y caótico: se pierde del todo, como antes. Lo pone el mundo exterior al instalarse.
   */
  recuerdoPiso = 0;

  private stopLearning(p: number): void {
    this.learn[p] = 0;
    this.pct[p] = 0;
    this.teacher[p] = -1;
  }

  // ------------------------------------------------------------------ pérdida

  /** Se olvida `d`: Olvidado, se borra de todos (forzada) y se guarda lo que alcanzaron sus aprendices. */
  lose(d: number, forced: boolean): void {
    const sim = this.sim;
    const def = DEFS[d];
    this.version++;
    let best = 0;
    for (let p = 0; p < this.cap; p++) {
      if (this.learn[p] === d + 1) {
        if (this.pct[p] > best) best = this.pct[p];
        this.stopLearning(p);
      }
      if (forced) this.clearKnown(p, d);
    }
    this.state[d] = SaberEstado.Olvidado;
    if (this.lostTimes[d] < 255) this.lostTimes[d]++;
    this.recover[d] = Math.max(this.recover[d], best, this.recuerdoPiso);
    this.carriers[d] = 0;
    this.learners[d] = 0;
    this.accLearners[d] = 0;
    if (forced) this.accCarriers[d] = 0;
    this.needTotal -= this.need[d];
    this.need[d] = 0;
    this.mark(d);
    this.warned[d] = 0;
    for (let k = 0; k < MAX_LINES; k++) if (this.lineD[k] === d) this.lineRecovery[k] = 1;
    this.refreshUnlocked();
    sim.say(`Se olvidó ${def.name.toLowerCase()}.`);
    this.chron(`El clan olvidó ${def.name.toLowerCase()}.`, 3, `saber:perdido:${def.id}`, []);
    // REV5-10: una pérdida forzada (fracaso o retroceso de la era) va en la carta de la era, que ya la nombra.
    if (forced) return;
    const loss = LOSS[d] ? ` ${LOSS[d]}` : "";
    // 10a con 10c: lo escrito queda dormido en su tablilla y el descuento lo da `exponer` al leerla (no `costOf`):
    // la carta no promete "a mitad de esfuerzo".
    const back = dormido(sim, def.id)
      ? " Queda dormido en su tablilla: quien la lea podrá recordarlo."
      : best > 0
        ? ` Alguien alcanzó a aprender parte (${best} %): recordarlo costará menos.`
        : " Puede volver a descubrirse, a mitad de esfuerzo.";
    sim.addCard({
      title: `Se perdió: ${def.name}`,
      text: `Murió quien lo sabía y nadie más ${def.common ? "lo sabe" : "aprendió"} ${def.name.toLowerCase()}.${loss}${back}`,
      options: [],
      gravity: "mala",
      cause: "No quedó ningún portador vivo de este saber.",
      source: `saber:perdido:${def.id}`,
    });
  }

  /** Un saber olvidado vuelve (lo trajo un migrante o se recordó). */
  private regain(d: number, p: number, text: string): void {
    this.version++;
    this.state[d] = SaberEstado.Sabido;
    this.recover[d] = 0;
    for (let k = 0; k < MAX_LINES; k++) if (this.lineD[k] === d) this.closeLine(k);
    this.refreshUnlocked();
    this.sim.say(text);
    this.chron(text, 2, `saber:vuelve:${DEFS[d].id}`, [p]);
  }

  /**
   * REV5-04: "Solo X sabe…" solo cuando es verdad que corre peligro: el saber llegó a tener 2 o más portadores y
   * quedó uno (murieron o se fueron los otros), o el único es viejo y nadie lo lleva aprendido a la mitad. Un saber
   * recién descubierto (un solo portador, joven) no avisa: lo enseña solo.
   */
  private warnLast(d: number): void {
    const def = DEFS[d];
    const pe = this.people;
    let p = this.one[d];
    if (p < 0 || !this.knows(p, d) || this.agentOf(p) < 0) {
      p = -1;
      for (let q = 0; q < this.cap && p < 0; q++) if (this.knows(q, d) && this.agentOf(q) >= 0) p = q;
    }
    if (p < 0) return;
    const age = pe.ageOf(p);
    let cause: string;
    if (this.wide[d]) {
      // ¿Quién se fue? El último portador muerto en los últimos 30 días, si lo hay.
      let gone = -1;
      let when = 0;
      const since = this.sim.tick - 30 * TICKS_PER_DAY;
      for (let q = 0; q < pe.count && q < this.cap; q++)
        if (pe.dead[q] && pe.deathTick[q] > when && pe.deathTick[q] - 1 >= since && this.knows(q, d)) {
          gone = q;
          when = pe.deathTick[q];
        }
      cause = gone >= 0 ? `Murió ${this.name(gone)}, que también sabía ${def.name.toLowerCase()}.` : `Ya no está ninguno de los otros que sabían ${def.name.toLowerCase()}.`;
      this.wide[d] = 0;
    } else {
      if (age < ELDER_AGE) return;
      let best = -1;
      for (let q = 0; q < pe.count && q < this.cap; q++) if (this.learn[q] === d + 1 && this.agentOf(q) >= 0) best = Math.max(best, this.pct[q]);
      if (best >= 50) return;
      cause = `${this.first(p)} tiene ${age} años y ${best < 0 ? "nadie lo aprende todavía" : `su aprendiz va por el ${best} %`}.`;
    }
    this.warned[d] = 1;
    this.sim.addCard({
      title: `Solo ${this.first(p)} sabe ${def.name.toLowerCase()}`,
      text: `Si le pasa algo a ${this.name(p)} (${age} años), el clan lo pierde. ${LOSS[d] ?? def.text} En el panel del saber se le puede pedir que enseñe a alguien; también enseña solo, si tiene tiempo.`,
      options: [],
      gravity: "mala",
      personId: p,
      cause,
      source: `saber:peligro:${def.id}`,
    });
  }

  private chron(text: string, imp: number, id: string, persons: number[]): void {
    const ev = eventsOf(this.sim);
    if (ev) chronicle(ev.ctx, text, imp, id, persons);
  }

  private refreshUnlocked(): void {
    const s = new Set<string>();
    for (let d = 0; d < D; d++) if (this.state[d] === SaberEstado.Sabido) for (const u of DEFS[d].unlocks) s.add(u);
    this.unlockedSet = s;
  }

  // ------------------------------------------------------------------ indagación

  /** Velocidad de indagación (centésimas de día por día; 100 = un enano normal) de la persona `p` en `d`. */
  speedOf(p: number, d: number): number {
    const pe = this.people;
    const def = DEFS[d];
    if (pe.inBreak(p)) return 0;
    const lv = pe.skillLevel(p, SKILL_OF[d]);
    let v = 60 + 6 * Math.min(lv, 15) + idiv(this.curiosity(p), 4) + idiv(pe.facet[p * NUM_FACETS + F.imaginacion], 10);
    if (lv < def.minLevel) v = idiv(v, 2);
    if (pe.inspired(p)) v = idiv(v * 3, 2);
    if (tieneForma(this.sim, "mayores")) v = idiv(v * EFECTO_FORMA.indagaPct, 100); // lo nuevo va lento (2026-12-24)
    return v;
  }

  /** Nota corta de la chance de alguien ("curiosa, Artesanía 6: buena mano"). */
  noteOf(p: number, d: number): string {
    const pe = this.people;
    const s = SKILL_OF[d];
    const lv = pe.skillLevel(p, s);
    const female = pe.sex[p] === 0;
    const parts: string[] = [];
    if (this.curiosity(p) >= 75) parts.push(female ? "curiosa" : "curioso");
    parts.push(`${SKILL_LABEL[SKILLS[s]]} ${lv}`);
    const v = this.speedOf(p, d);
    const verdict = lv < DEFS[d].minLevel ? "le falta oficio" : v >= 125 ? "buena mano" : v >= 95 ? "puede" : "le cuesta";
    return `${parts.join(", ")}: ${verdict}`;
  }

  private costOf(d: number, recovery: boolean): number {
    let k = 0;
    for (let e = 0; e < D; e++) if (e !== d && DEFS[e].domain === DEFS[d].domain && this.state[e] === SaberEstado.Sabido) k++;
    const c = idiv(DEFS[d].cost * 100 * (100 + 25 * k), 100);
    return recovery ? Math.max(100, idiv(c, 2)) : c;
  }

  /** ¿Se puede indagar `d` ahora? (no sabido, saber previo y condición). */
  available(d: number): boolean {
    const st = this.state[d];
    if (st === SaberEstado.Sabido) return false;
    if (DEFS[d].domain === "arcano" && !this.arcanoAbre?.(DEFS[d].id)) return false; // MD2: hasta que la colonia lo vio
    if (ERA_PUESTA[d] && !this.enSuEra(d)) return false; // fase 10: solo desde su era (la fundición, desde la anterior; el 10c decide lo suyo)
    for (const g of REQ[d]) {
      let ok = g.length === 0;
      for (const r of g) if (this.state[r] === SaberEstado.Sabido) ok = true;
      if (!ok) return false;
    }
    // Lo olvidado se recuerda sin volver a pedir la condición (ya se dio una vez).
    if (st === SaberEstado.Olvidado) return true;
    if (WHEN[d].length) {
      const ev = eventsOf(this.sim);
      if (!ev) return false;
      const m = ev.ctx.metrics as unknown as { get(k: string): number };
      for (const c of WHEN[d]) if (!cmp(this.metricaExtra.get(c.m)?.() ?? m.get(c.m) ?? 0, c.op, c.v)) return false;
    }
    return true;
  }

  /** Avance de las líneas abiertas (al cerrar el día). */
  private advanceLines(): void {
    const pe = this.people;
    for (let k = 0; k < MAX_LINES; k++) {
      const d = this.lineD[k];
      if (d < 0 || this.lineWait[k]) continue;
      if (this.state[d] === SaberEstado.Sabido) {
        this.closeLine(k);
        continue;
      }
      let who = this.lineWho[k];
      if (who >= 0 && !this.canInquire(who)) who = this.lineWho[k] = -1;
      let gain = 0;
      if (who >= 0) {
        gain = this.speedOf(who, d);
        pe.addXp(who, SKILL_OF[d], 10);
      } else {
        // AUD5-14: si quien tuvo la idea murió (o ya no puede indagar), la idea pasa a otro; sin nadie, se cierra y
        // deja su lugar a otra línea. Así ninguna queda quieta con un dueño que ya no está.
        if (this.lineSpark[k] < 0 || !this.canInquire(this.lineSpark[k])) {
          this.seekSpark(k);
          continue;
        }
        gain = Math.max(SPARK_MIN, idiv(this.speedOf(this.lineSpark[k], d) * SPARK_PCT, 100));
      }
      this.lineProg[k] += gain;
      if (this.lineProg[k] >= this.lineCost[k]) this.complete(k);
    }
  }

  /** Apertura de líneas (en la primera tajada después del cierre del día). */
  private openLines(): void {
    const sim = this.sim;
    if (this.pop === 0) return;
    const day = Math.floor(sim.tick / TICKS_PER_DAY) + 1;
    if (day < FIRST_LINE_DAY - 1) return; // se abre la víspera y se ve al cerrar el día (con su chispa)
    let open = 0;
    for (let k = 0; k < MAX_LINES; k++) if (this.lineD[k] >= 0) open++;
    const rng = sim.stream(SABER_STREAM);
    // Lo olvidado vuelve primero, aunque haya MIN_LINES (hasta MAX_LINES).
    for (let d = 0; d < D && open < MAX_LINES; d++) {
      if (this.state[d] !== SaberEstado.Olvidado || this.lineD.includes(d) || !this.available(d)) continue;
      if (this.openLine(d, true)) open++;
    }
    while (open < MIN_LINES || (open < MAX_LINES && rng.int(100) < EXTRA_LINE_PCT)) {
      const d = this.pickDiscovery();
      if (d < 0 || !this.openLine(d, false)) break;
      open++;
      if (open >= MIN_LINES && rng.int(100) >= EXTRA_LINE_PCT) break;
    }
  }

  /** Mazo de Stellaris: un descubrimiento posible al azar, con peso (dominios poco cubiertos pesan más). */
  private pickDiscovery(): number {
    const w = this.weights;
    const byDomain = new Map<string, number>();
    for (let e = 0; e < D; e++) if (this.state[e] === SaberEstado.Sabido) byDomain.set(DEFS[e].domain, (byDomain.get(DEFS[e].domain) ?? 0) + 1);
    let sum = 0;
    for (let d = 0; d < D; d++) {
      w[d] = 0;
      if (this.state[d] === SaberEstado.Sabido || this.state[d] === SaberEstado.Olvidado || this.lineD.includes(d) || !this.available(d)) continue;
      const known = byDomain.get(DEFS[d].domain) ?? 0;
      w[d] = (DEFS[d].rare ? 6 : 10) + Math.max(0, 6 - 2 * known) + (DEFS[d].key ? 4 : 0);
      sum += w[d];
    }
    if (sum === 0) return -1;
    let r = this.sim.stream(SABER_STREAM).int(sum);
    for (let d = 0; d < D; d++) {
      if (r < w[d]) return d;
      r -= w[d];
    }
    return -1;
  }

  /** Peso de `p` en el sorteo de la chispa de `d` (curiosidad, oficio, imaginación, haberlo usado hace poco). */
  private sparkWeight(p: number, d: number): number {
    const pe = this.people;
    const s = SKILL_OF[d];
    const lv = pe.skillLevel(p, s);
    let w = 5 + idiv(this.curiosity(p), 4) + 3 * Math.min(lv, 15) + idiv(pe.facet[p * NUM_FACETS + F.imaginacion], 10);
    if (lv >= DEFS[d].minLevel) w += 15;
    const used = pe.used[p * SKILLS.length + s];
    if (used > 0 && this.sim.tick - used <= EXPOSURE_TICKS) w += 20;
    return w;
  }

  /** La línea `k` busca chispa durante la vuelta siguiente (sorteo con peso, un enano por vez, en sus tajadas). */
  private seekSpark(k: number): void {
    this.lineSpark[k] = -1;
    this.lineWait[k] = 1;
    this.lineSum[k] = 0;
  }

  /** Paso de la tajada: `p` (N0) entra en el sorteo de cada línea que busca chispa (muestreo con peso en una pasada). */
  private offerSpark(p: number): void {
    let can = -1;
    for (let k = 0; k < MAX_LINES; k++) {
      if (!this.lineWait[k] || this.lineD[k] < 0) continue;
      if (can < 0) can = this.canInquire(p) ? 1 : 0;
      if (!can) return;
      const w = this.sparkWeight(p, this.lineD[k]);
      this.lineSum[k] += w;
      if (this.sim.stream(SABER_STREAM).int(this.lineSum[k]) < w) this.lineSpark[k] = p;
    }
  }

  /** Al cerrar el día: cada línea que buscaba chispa queda con la elegida (si sigue pudiendo) o se cierra. */
  private finishSparks(): void {
    for (let k = 0; k < MAX_LINES; k++) {
      if (!this.lineWait[k]) continue;
      if (this.lineD[k] < 0 || this.lineSpark[k] < 0 || !this.canInquire(this.lineSpark[k])) this.closeLine(k);
      else {
        this.lineWait[k] = 0;
        this.lineSum[k] = 0;
        this.version++;
      }
    }
  }

  private openLine(d: number, recovery: boolean): boolean {
    const k = this.lineD.indexOf(-1);
    if (k < 0) return false;
    const def = DEFS[d];
    this.lineD[k] = d;
    this.lineCost[k] = this.costOf(d, recovery);
    this.lineProg[k] = recovery ? idiv(this.lineCost[k] * this.recover[d], 200) : 0;
    this.lineWho[k] = -1;
    this.seekSpark(k);
    this.lineRecovery[k] = recovery ? 1 : 0;
    this.lineWhy[k] = recovery ? NONE : def.why?.length ? this.sim.stream(SABER_STREAM).int(def.why.length) : NONE;
    this.lineOpened[k] = this.sim.tick;
    if (this.state[d] === SaberEstado.Desconocido) this.state[d] = SaberEstado.Indagando;
    // Sin línea en el registro (8 líneas, lo urgente manda): la pantalla marca el panel del saber con lo nuevo.
    return true;
  }

  private closeLine(k: number): void {
    const d = this.lineD[k];
    if (d >= 0 && this.state[d] === SaberEstado.Indagando) this.state[d] = SaberEstado.Desconocido;
    this.lineD[k] = -1;
    this.lineProg[k] = 0;
    this.lineCost[k] = 0;
    this.lineWho[k] = -1;
    this.lineSpark[k] = -1;
    this.lineWhy[k] = 0;
    this.lineRecovery[k] = 0;
    this.lineOpened[k] = 0;
    this.lineWait[k] = 0;
    this.lineSum[k] = 0;
    this.lineFuente[k] = "";
  }

  private complete(k: number): void {
    const sim = this.sim;
    const d = this.lineD[k];
    const def = DEFS[d];
    const p = this.lineWho[k] >= 0 ? this.lineWho[k] : this.lineSpark[k];
    const recovery = this.state[d] === SaberEstado.Olvidado;
    // La chispa (el porqué) para la crónica, antes de cerrar la línea.
    const spark = this.lineSpark[k];
    const whyIx = this.lineWhy[k];
    const fuente = this.lineFuente[k];
    const why = fuente ? fuente : !recovery && whyIx !== NONE && def.why?.length && spark >= 0 ? (def.why[whyIx] ?? def.why[0]).replace("{n}", this.name(spark)) : undefined;
    this.version++;
    this.closeLine(k);
    this.state[d] = SaberEstado.Sabido;
    this.recover[d] = 0;
    if (p >= 0 && this.agentOf(p) >= 0) {
      this.setKnown(p, d);
      this.carriers[d]++;
      this.people.addThought(p, "creo_algo");
    }
    this.refreshUnlocked();
    if (EDAD10[d]) this.edadAlSaber(d);
    const who = p >= 0 ? this.name(p) : "Alguien";
    const title = recovery ? `Se recordó: ${def.name}` : `Descubrimiento: ${def.name}`;
    sim.addCard({
      title,
      text: `${who} ${recovery ? "volvió a dar con" : "dio con"} ${def.name.toLowerCase()}. ${def.text} Lo irá enseñando a otros.`,
      options: [],
      gravity: "buena",
      personId: p >= 0 ? p : undefined,
      source: `saber:${def.id}`,
    });
    sim.say(`${title}.`);
    const line = `${who} ${recovery ? "recordó" : "descubrió"} ${def.name.toLowerCase()}.`;
    // Quien tuvo la chispa (b) puede no ser quien terminó la línea (a): la crónica nombra a los dos (REV6-01). Si el
    // porqué es una fuente de fuera (el lingote del río, una ruina, un dios: `exponer`), la idea no fue de nadie de la
    // colonia y el porqué no nombra a la chispa: b queda vacío y la frase no dice "la idea fue de" alguien que no sale.
    const sparkB = !fuente && why !== undefined && spark >= 0 && spark !== p ? spark : undefined;
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Descubrimiento, i: 3, a: p >= 0 ? p : undefined, b: sparkB, s: def.id, s2: why, n: recovery ? 1 : undefined, x: line });
    this.chron(line, 3, `saber:${def.id}`, p >= 0 ? [p] : []);
  }

  // ------------------------------------------------------------------ vistas

  /** Con cuentas propias de ahora (no toca las del día, que son estado de la partida). */
  private knownViews(): SaberView[] {
    const pe = this.people;
    const ag = this.sim.agents;
    ag.tierLists();
    const MAXV = 6;
    const carriers: SaberView["carriers"][] = [];
    const learners: SaberView["learners"][] = [];
    const oldest = new Int32Array(D).fill(-1);
    const nc = new Int32Array(D);
    const nl = new Int32Array(D);
    let pop = 0;
    for (let d = 0; d < D; d++) {
      carriers.push([]);
      learners.push([]);
    }
    const visit = (list: Int32Array, n: number) => {
      for (let k = 0; k < n; k++) {
        const a = list[k];
        if (ag.activity[a] === Activity.Dead) continue;
        const p = this.livePerson(a);
        if (p < 0) continue;
        pop++;
        const age = pe.ageOf(p);
        for (let w = 0; w < W; w++) {
          let bits = this.known[p * W + w];
          while (bits) {
            const b = 31 - Math.clz32(bits);
            bits &= ~(1 << b);
            const d = w * 32 + b;
            nc[d]++;
            if (age > oldest[d]) oldest[d] = age;
            if (carriers[d].length < MAXV) carriers[d].push({ id: a, name: this.name(p), teacher: age >= ADULT_AGE, person: p, age });
          }
        }
        const l = this.learn[p];
        if (l) nl[l - 1]++;
        if (l && learners[l - 1].length < MAXV) {
          const t = this.teacher[p];
          learners[l - 1].push({ id: a, name: this.name(p), pct: this.pct[p], person: p, teacher: t >= 0 ? this.name(t) : undefined });
        }
      }
    };
    visit(ag.n0, ag.n0Count);
    visit(ag.n1, ag.n1Count);
    const out: SaberView[] = [];
    for (let d = 0; d < D; d++) {
      const st = this.state[d];
      if (st !== SaberEstado.Sabido && st !== SaberEstado.Olvidado) continue;
      const def = DEFS[d];
      const risk = st === SaberEstado.Olvidado ? 2 : this.riskOf(d, oldest[d], nc[d], nl[d]);
      const v: SaberView = {
        id: def.id,
        name: def.name,
        domain: def.domain,
        state: st,
        text: def.text,
        carriers: carriers[d],
        learners: learners[d],
        risk,
        era: def.era,
        key: !!def.key,
        carrierCount: nc[d],
        learnerCount: nl[d],
      };
      if (LOSS[d]) v.lossText = LOSS[d]!;
      if (EDAD10[d]) {
        // 10a: "no sirve todavía" con su causa, y el nombre en la lengua (concepto).
        const ns = st === SaberEstado.Sabido ? this.sirveCausa(def.id) : null;
        if (ns) v.noSirve = ns;
        const nomL = this.nombreEnLengua(def.id);
        if (nomL) v.lengua = nomL;
        if (TALLER[d]) v.taller = true;
      }
      v.riskText = this.riskText(d, st, carriers[d], learners[d], nc[d], nl[d], pop);
      out.push(v);
    }
    // Lo que corre peligro primero; después por era y orden de los datos.
    return out.sort((a, b) => b.risk - a.risk || ERA_ORDER.indexOf(a.era!) - ERA_ORDER.indexOf(b.era!) || INDEX.get(a.id)! - INDEX.get(b.id)!);
  }

  private riskText(d: number, st: SaberEstado, cs: SaberView["carriers"], ls: SaberView["learners"], c: number, l: number, pop: number): string | undefined {
    if (st === SaberEstado.Olvidado && dormido(this.sim, DEFS[d].id)) return "Dormido en su tablilla: nadie vivo lo sabe, pero quedó escrito.";
    if (st === SaberEstado.Olvidado) return this.recover[d] > 0 ? `Olvidado. Quedó un ${this.recover[d]} % en la memoria de un aprendiz.` : "Olvidado: nadie vivo lo sabe.";
    const learning = ls.length ? ` ${ls[0].name.split(" ")[0]} lo está aprendiendo (${ls[0].pct} %).` : "";
    if (c === 1 && cs.length) return `Solo lo sabe ${cs[0].name}, que tiene ${cs[0].age} años.${learning || " Nadie lo está aprendiendo."}`;
    if (c === 2 && cs.length === 2) return `Lo saben ${cs[0].name.split(" ")[0]} y ${cs[1].name.split(" ")[0]}.${learning}`;
    if (DEFS[d].common) return c >= pop ? "Lo sabe todo el clan." : `Lo saben ${c} de ${pop}; los demás lo aprenden de los mayores.`;
    return `Lo saben ${c}${l ? `; ${l} lo aprenden` : ""}.`;
  }

  private lineViews(): LineaView[] {
    const out: LineaView[] = [];
    for (let k = 0; k < MAX_LINES; k++) {
      const d = this.lineD[k];
      if (d < 0 || this.lineWait[k]) continue;
      const def = DEFS[d];
      const spark = this.lineSpark[k];
      const sparkName = spark >= 0 ? this.name(spark) : "Alguien";
      const why = this.lineFuente[k]
        ? this.lineFuente[k]
        : this.lineRecovery[k] || this.lineWhy[k] === NONE
        ? this.lineRecovery[k]
          ? `${sparkName} intenta recordar lo que sabían los que ya no están.`
          : `${sparkName} le da vueltas a una idea.`
        : (def.why![this.lineWhy[k]] ?? def.why![0]).replace("{n}", sparkName);
      const left = Math.max(0, this.lineCost[k] - this.lineProg[k]);
      const who = this.lineWho[k];
      const wa = who >= 0 ? this.agentOf(who) : -1;
      const spd = who >= 0 ? this.speedOf(who, d) : 0;
      const lv: LineaView = {
        id: def.id,
        name: def.name,
        domain: def.domain,
        text: def.text,
        why,
        progress: this.lineCost[k] > 0 ? Math.min(100, idiv(this.lineProg[k] * 100, this.lineCost[k])) : 0,
        assigned: who >= 0 && wa >= 0 ? { id: wa, name: this.name(who), note: this.noteOf(who, d), person: who } : null,
        etaDays: who >= 0 && spd > 0 ? Math.ceil(left / spd) : null,
      };
      // REV5-05: sin nadie asignado, la chispa indaga sola a su ritmo lento (el mismo cálculo que advanceLines).
      if (who < 0 && spark >= 0) {
        lv.idleEtaDays = Math.ceil(left / Math.max(SPARK_MIN, idiv(this.speedOf(spark, d) * SPARK_PCT, 100)));
        lv.slowBy = sparkName;
      }
      if (def.risk) lv.risk = def.risk;
      if (this.lineRecovery[k]) lv.recovery = true;
      if (def.rare) lv.rare = true;
      out.push(lv);
    }
    return out;
  }

  // ------------------------------------------------------------------ guardado

  serialize(): ArrayBuffer {
    const n = this.people.count;
    this.ensure(n);
    const lines: number[][] = [];
    for (let k = 0; k < MAX_LINES; k++)
      lines.push([this.lineD[k], this.lineProg[k], this.lineCost[k], this.lineWho[k], this.lineSpark[k], this.lineWhy[k], this.lineRecovery[k], this.lineOpened[k], this.lineWait[k], this.lineSum[k]]);
    const ds = this.dGuardar(n);
    const ws = ds === D ? W : W_LEGADO;
    let known: number[];
    if (ws === W) known = Array.from(this.known.subarray(0, n * W));
    else {
      known = new Array<number>(n * ws);
      for (let p = 0; p < n; p++) for (let w = 0; w < ws; w++) known[p * ws + w] = this.known[p * W + w];
    }
    const blob: SaberBlob = {
      f: FORMAT,
      n,
      state: Array.from(this.state.subarray(0, ds)),
      lost: Array.from(this.lostTimes.subarray(0, ds)),
      warned: Array.from(this.warned.subarray(0, ds)),
      recover: Array.from(this.recover.subarray(0, ds)),
      wide: Array.from(this.wide.subarray(0, ds)),
      known,
      learn: Array.from(this.learn.subarray(0, n)),
      pct: Array.from(this.pct.subarray(0, n)),
      teacher: Array.from(this.teacher.subarray(0, n)),
      seen: Array.from(this.seen.subarray(0, n)),
      lines,
      cyc: this.cycleBlob(n, ds),
    };
    this.serializarEdades(blob);
    if (this.lineFuente.some((x) => x)) blob.fu = [...this.lineFuente];
    const me = this.medias.filter((m) => !this.people.dead[m[1]]);
    if (me.length) blob.me = me.flat();
    return new TextEncoder().encode(JSON.stringify(blob)).buffer as ArrayBuffer;
  }

  private cycleBlob(n: number, ds = D): CycleBlob {
    const sparse = (a: Uint8Array) => {
      const out: number[] = [];
      for (let p = 0; p < n; p++) if (a[p]) out.push(p, a[p]);
      return out;
    };
    const pool: number[][] = [];
    for (let d = 0; d < ds; d++) pool.push(Array.from(this.freeT.subarray(d * TEACH_SLOTS, d * TEACH_SLOTS + this.freeN[d])));
    const cut = <T extends Int32Array | Uint32Array>(a: T, k: number) => Array.from(k === a.length ? a : a.subarray(0, k));
    if (ds < D)
      return {
        n: this.cycN,
        full: this.cycFull,
        pop: this.pop,
        apop: this.accPop,
        car: cut(this.carriers, ds),
        lea: cut(this.learners, ds),
        acar: cut(this.accCarriers, ds),
        one: cut(this.one, ds),
        aone: cut(this.accOne, ds),
        alea: cut(this.accLearners, ds),
        need: cut(this.need, ds),
        // Los de las eras sin tocar no tienen portadores: su lugar en el orden no cambia nada (ver dGuardar).
        order: Array.from(this.order).filter((d) => d < ds),
        ow: cut(this.orphanWant, W_LEGADO),
        pool,
        load: sparse(this.load),
        aload: sparse(this.accLoad),
      };
    return {
      n: this.cycN,
      full: this.cycFull,
      pop: this.pop,
      apop: this.accPop,
      car: Array.from(this.carriers),
      lea: Array.from(this.learners),
      acar: Array.from(this.accCarriers),
      one: Array.from(this.one),
      aone: Array.from(this.accOne),
      alea: Array.from(this.accLearners),
      need: Array.from(this.need),
      order: Array.from(this.order),
      ow: Array.from(this.orphanWant),
      pool,
      load: sparse(this.load),
      aload: sparse(this.accLoad),
    };
  }

  /** Vuelta guardada (formato 2, con los mismos descubrimientos); false si hay que recontar. */
  private restoreCycle(c: CycleBlob | undefined, nd = D): boolean {
    // Eras jugables: también un bloque escrito con menos descubrimientos que hoy (de antes de que entraran las eras 4 a 9).
    const nw = nd === D ? W : Math.max(1, Math.ceil(nd / 32));
    if (!c || nd < D_LEGADO || nd > D || c.car.length !== nd || c.order.length !== nd || c.ow.length !== nw || c.pool.length !== nd) return false;
    if (nd < D) {
      // 10a: un bloque sin los descubrimientos de las eras (sin tocar): se completan vacíos y al final del orden.
      const z = (a: number[], v = 0) => [...a, ...new Array<number>(D - nd).fill(v)];
      const ord = [...c.order];
      for (let d = nd; d < D; d++) ord.push(d);
      c = { ...c, car: z(c.car), lea: z(c.lea), acar: z(c.acar), alea: z(c.alea), need: z(c.need), one: c.one ? z(c.one, -1) : c.one, aone: c.aone ? z(c.aone, -1) : c.aone, order: ord, ow: [...c.ow, ...new Array<number>(W - nw).fill(0)], pool: [...c.pool, ...Array.from({ length: D - nd }, () => [] as number[])] };
    }
    this.cycN = c.n;
    this.cycFull = c.full;
    this.pop = c.pop;
    this.accPop = c.apop;
    this.carriers.set(c.car);
    this.learners.set(c.lea);
    this.accCarriers.set(c.acar);
    if (c.one?.length === D) this.one.set(c.one);
    if (c.aone?.length === D) this.accOne.set(c.aone);
    this.accLearners.set(c.alea);
    this.need.set(c.need);
    this.needTotal = 0;
    for (let d = 0; d < D; d++) this.needTotal += this.need[d];
    this.order.set(c.order);
    for (let w = 0; w < W; w++) this.orphanWant[w] = c.ow[w] >>> 0;
    for (let d = 0; d < D; d++) {
      const l = c.pool[d].slice(0, TEACH_SLOTS);
      this.freeT.set(l, d * TEACH_SLOTS);
      this.freeN[d] = l.length;
    }
    this.load.fill(0);
    this.accLoad.fill(0);
    for (let i = 0; i + 1 < c.load.length; i += 2) if (c.load[i] < this.cap) this.load[c.load[i]] = c.load[i + 1];
    for (let i = 0; i + 1 < c.aload.length; i += 2) if (c.aload[i] < this.cap) this.accLoad[c.aload[i]] = c.aload[i + 1];
    for (let d = 0; d < D; d++) this.mark(d);
    return true;
  }

  /** Lo guardado; devuelve false si el bloque no trae la vuelta de tajadas (hay que recontar). */
  restore(b: SaberBlob): boolean {
    this.ensure(Math.max(b.n, this.people.count));
    // Los descubrimientos se agregan al final: un bloque viejo trae menos (los nuevos quedan desconocidos).
    const nd = Math.min(D, b.state.length);
    for (let d = 0; d < nd; d++) {
      this.state[d] = b.state[d];
      this.lostTimes[d] = b.lost[d] ?? 0;
      this.warned[d] = b.warned[d] ?? 0;
      this.recover[d] = b.recover[d] ?? 0;
      this.wide[d] = b.wide?.[d] ?? 0;
    }
    const wOld = Math.max(1, Math.ceil(b.state.length / 32));
    for (let p = 0; p < b.n; p++) {
      for (let w = 0; w < Math.min(W, wOld); w++) this.known[p * W + w] = b.known[p * wOld + w] >>> 0;
      this.learn[p] = b.learn[p];
      this.pct[p] = b.pct[p];
      this.teacher[p] = b.teacher[p];
      this.seen[p] = b.seen[p];
    }
    for (let k = 0; k < MAX_LINES; k++) {
      const l = b.lines[k];
      if (!l) continue;
      [this.lineD[k], this.lineProg[k], this.lineCost[k], this.lineWho[k], this.lineSpark[k], this.lineWhy[k], this.lineRecovery[k], this.lineOpened[k]] = l;
      this.lineWait[k] = l[8] ?? 0;
      this.lineSum[k] = l[9] ?? 0;
      this.lineFuente[k] = typeof b.fu?.[k] === "string" ? b.fu[k] : "";
      if (this.lineD[k] >= D) this.closeLine(k);
    }
    this.medias = [];
    if (Array.isArray(b.me)) for (let k = 0; k + 1 < b.me.length; k += 2) if (Number.isInteger(b.me[k]) && b.me[k] < D) this.medias.push([b.me[k], b.me[k + 1]]);
    this.refreshUnlocked();
    this.restaurarEdades(b);
    return b.state.length >= D_LEGADO && b.state.length <= D && this.restoreCycle(b.cyc, b.state.length);
  }

  // ------------------------------------------------------------------ fase 7b: varias ciudades (src/core/ciudades)

  /**
   * La persona `p` sabe `d` (llegó sabiéndolo de otra ciudad, o lo descubrió mientras la ciudad dormía): queda
   * sabido en esta ciudad. No arma carta ni hecho (lo cuenta quien lo llama).
   */
  darSaber(p: number, d: number): void {
    if (d < 0 || d >= D) return;
    this.ensure(Math.max(this.people.count, p + 1));
    this.setKnown(p, d);
    this.seen[p] = 1;
    if (this.state[d] !== SaberEstado.Sabido) {
      this.state[d] = SaberEstado.Sabido;
      this.recover[d] = 0;
      for (let k = 0; k < MAX_LINES; k++) if (this.lineD[k] === d) this.closeLine(k);
    }
    this.version++;
    this.refreshUnlocked();
    if (EDAD10[d]) this.edadAlSaber(d);
  }

  /**
   * Rehace lo sabido desde los portadores vivos (la aldea recién fundada: solo sabe lo que saben los que llegaron).
   * Lo que nadie sabe y estaba sabido pasa a desconocido (no olvidado: en esta ciudad nunca se supo).
   */
  adoptarPortadores(): void {
    for (let d = 0; d < D; d++) {
      let any = false;
      for (let p = 0; p < this.people.count && !any; p++) if (this.knows(p, d) && this.agentOf(p) >= 0) any = true;
      if (any) this.state[d] = SaberEstado.Sabido;
      else if (this.state[d] === SaberEstado.Sabido) this.state[d] = SaberEstado.Desconocido;
    }
    this.version++;
    this.refreshUnlocked();
    this.recount();
  }

  /**
   * Fase 8b (ruinas): exposición. Lo que se ve en una ruina adelanta el saber que la dejó: si su línea está abierta,
   * avanza `pct` % de su costo (sin terminarla: la termina quien indaga); si no y se puede indagar, abre la línea con
   * ese avance y con `porque` como su ¿Por qué?. "espera" si todavía no se puede (falta lo de antes o no hay lugar).
   */
  exponer(id: string, pct: number, porque: string): "sabido" | "adelanta" | "abierta" | "espera" {
    const d = DEFS.findIndex((x) => x.id === id);
    if (d < 0 || this.state[d] === SaberEstado.Sabido) return "sabido";
    let k = this.lineD.indexOf(d);
    let r: "adelanta" | "abierta" = "adelanta";
    if (k < 0) {
      if (!this.available(d) || this.lineD.indexOf(-1) < 0 || !this.openLine(d, this.state[d] === SaberEstado.Olvidado)) return "espera";
      k = this.lineD.indexOf(d);
      r = "abierta";
    }
    this.lineProg[k] = Math.min(this.lineCost[k] - 1, this.lineProg[k] + idiv(this.lineCost[k] * pct, 100));
    if (!this.lineFuente[k]) this.lineFuente[k] = porque;
    this.version++;
    return r;
  }

  /**
   * "Magia y dioses", MD4 (la Callada): un saber OLVIDADO vuelve a `p` A MEDIAS (se lo dijo un muerto). Queda sabido
   * con `p` de portador, pero lo enseña a la mitad de lo de siempre hasta que alguien lo aprende entero de él (`medias`:
   * [descubrimiento, persona]; en el bloque solo si hay alguno, clave `me`). Devuelve false si no estaba olvidado.
   */
  devolver(id: string, p: number): boolean {
    const d = DEFS.findIndex((x) => x.id === id);
    if (d < 0 || this.state[d] !== SaberEstado.Olvidado || p < 0) return false;
    this.darSaber(p, d);
    this.carriers[d]++;
    this.medias.push([d, p]);
    return true;
  }
  /** Portadores a medias: [descubrimiento, persona] (MD4). */
  medias: [number, number][] = [];
  aMedias(p: number, d: number): boolean {
    return this.medias.some((m) => m[0] === d && m[1] === p);
  }

  /** Lo que se podría indagar ahora (ids), sin las líneas abiertas: lo que una ciudad dormida puede descubrir. */
  posibles(): string[] {
    const out: string[] = [];
    for (let d = 0; d < D; d++) if (this.state[d] !== SaberEstado.Olvidado && !this.lineD.includes(d) && this.available(d)) out.push(DEFS[d].id);
    return out;
  }

  // ------------------------------------------------------------------ fase 10, tramo 10a: los campos nuevos

  /**
   * Métricas de las condiciones (`when`, `sirve`) que el motor de eventos no tiene ("combustible", "mena_cobre",
   * "estano"): las dan los tramos de la fase 10 al instalarse. No se guardan (se leen del estado de cada módulo).
   */
  readonly metricaExtra = new Map<string, () => number>();
  /** Ayudas (TALLER_VECES) de cada persona en la obra de un saber "taller": clave persona · 1024 + descubrimiento. */
  private ayudas = new Map<number, number>();
  /** El nombre en la lengua de la colonia de cada saber con `concepto` (al saberse por primera vez). */
  private conceptos = new Map<string, string>();
  /** Saberes que ya dieron su carta de "no sirve todavía". */
  private noSirveDicho = new Set<string>();

  /** ¿La colonia llegó a la era del descubrimiento `d`? (las eras 3 a 6 se ponen a mano en las pruebas hasta la revisión del paso de era). */
  private enSuEra(d: number): boolean {
    const e = erasOf(this.sim)?.st.era ?? 0;
    return e >= Math.max(0, (ERAS as readonly string[]).indexOf(DEFS[d].era) - (UNA_ERA_ANTES[d] ? 1 : 0));
  }

  /** Cuántos descubrimientos escribe el bloque: D, o D_LEGADO si ninguno de las eras 3 a 6 se tocó (mismo bloque que antes). */
  private dGuardar(n: number): number {
    if (D_LEGADO >= D) return D;
    for (let d = D_LEGADO; d < D; d++) {
      if (this.state[d] || this.lostTimes[d] || this.warned[d] || this.recover[d] || this.wide[d]) return D;
      if (this.carriers[d] || this.learners[d] || this.accCarriers[d] || this.accLearners[d] || this.need[d] || this.freeN[d]) return D;
      if (this.one[d] >= 0 || this.accOne[d] >= 0 || this.orphanWant[d >> 5] & (1 << (d & 31))) return D;
    }
    for (let k = 0; k < MAX_LINES; k++) if (this.lineD[k] >= D_LEGADO) return D;
    for (const m of this.medias) if (m[0] >= D_LEGADO) return D;
    const w0 = D_LEGADO >> 5;
    const bit0 = D_LEGADO & 31;
    const alto = bit0 === 0 ? 0 : ~((1 << bit0) - 1) >>> 0;
    for (let p = 0; p < n; p++) {
      if (this.learn[p] > D_LEGADO) return D;
      for (let w = w0; w < W; w++) {
        const v = this.known[p * W + w];
        if (w === w0 && bit0 ? v & alto : v) return D;
      }
    }
    return D_LEGADO;
  }

  private serializarEdades(b: SaberBlob): void {
    if (this.ayudas.size) b.ta = [...this.ayudas].sort((x, y) => x[0] - y[0]).flat();
    if (this.conceptos.size) b.co = [...this.conceptos].sort((x, y) => (x[0] < y[0] ? -1 : 1));
    if (this.noSirveDicho.size) b.ns = [...this.noSirveDicho].sort();
  }

  private restaurarEdades(b: SaberBlob): void {
    this.ayudas = new Map();
    this.conceptos = new Map();
    this.noSirveDicho = new Set();
    if (Array.isArray(b.ta)) for (let k = 0; k + 1 < b.ta.length; k += 2) if (Number.isInteger(b.ta[k])) this.ayudas.set(b.ta[k], b.ta[k + 1] | 0);
    if (Array.isArray(b.co)) for (const e of b.co) if (Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "string") this.conceptos.set(e[0], e[1]);
    if (Array.isArray(b.ns)) for (const x of b.ns) if (typeof x === "string") this.noSirveDicho.add(x);
  }

  /**
   * `sirve` (regla 2 de "Eras futuras"): la causa por la que un saber sabido NO SIRVE todavía, o null. Primero los
   * ganchos de los tramos (`noSirve` de edades/api.ts, con su causa en palabras); si no, la condición `sirve` del
   * dato con las métricas (la causa genérica). Sin `sirve` ni ganchos, null (sirve como hoy).
   */
  sirveCausa(id: string): string | null {
    const c = noSirve(this.sim, id);
    if (c) return c;
    const d = INDEX.get(id);
    if (d === undefined || !SIRVE[d].length) return null;
    const ev = eventsOf(this.sim);
    const m = ev?.ctx.metrics as unknown as { get(k: string): number } | undefined;
    for (const k of SIRVE[d]) if (!cmp(this.metricaExtra.get(k.m)?.() ?? m?.get(k.m) ?? 0, k.op, k.v)) return `Falta: ${METAL.noSirve.metrica[k.m] ?? k.m.replace(/_/g, " ")}.`;
    return null;
  }

  /** El nombre de un saber en la lengua de la colonia con su concepto ("Durvak, «leña dormida»"), si ya lo tiene. */
  nombreEnLengua(id: string): string | null {
    const w = this.conceptos.get(id);
    const def = DEFS[INDEX.get(id) ?? -1];
    return w && def?.concepto ? METAL.nombreLengua(w, def.concepto) : null;
  }

  /** Se sabe por primera vez un saber de las eras 3 a 6: su nombre en la lengua (`concepto`) y, si no sirve, su carta. */
  private edadAlSaber(d: number): void {
    const def = DEFS[d];
    const sim = this.sim;
    if (def.concepto && !this.conceptos.has(def.id)) {
      const lg = lenguaOf(sim);
      const w = lg ? lg.fresh(0, "obra", hashString(`saber:${def.id}`)).word : "";
      if (w) this.conceptos.set(def.id, w);
    }
    this.mirarSirve(def.id);
  }

  /** Si un saber sabido no sirve todavía, su carta (una vez por partida) con la causa. Lo llaman los tramos al cambiar lo que pide. */
  mirarSirve(id: string): void {
    const d = INDEX.get(id);
    if (d === undefined || this.state[d] !== SaberEstado.Sabido || this.noSirveDicho.has(id)) return;
    const c = this.sirveCausa(id);
    if (!c) return;
    this.noSirveDicho.add(id);
    const def = DEFS[d];
    this.sim.addCard({ title: METAL.noSirve.cartaTitulo(def.name), text: METAL.noSirve.cartaTexto(def.name, c), options: [], gravity: "neutra", cause: c, source: `saber:nosirve:${id}` });
    this.version++;
  }

  /**
   * `ensena: "taller"`: la persona `p` trabajó junto a un portador en la obra del saber `id` (cuidar la carbonera
   * mientras el carbonero abre, soplar el fuelle mientras el fundidor funde). A las TALLER_VECES lo sabe. `de` es el
   * portador (para el aviso). Devuelve true si con esto lo aprendió.
   */
  ayudar(p: number, id: string, de: number): boolean {
    const d = INDEX.get(id);
    if (d === undefined || !TALLER[d] || p < 0 || this.state[d] !== SaberEstado.Sabido) return false;
    this.ensure(Math.max(this.people.count, p + 1));
    if (this.knows(p, d) || this.people.dead[p] || this.people.ageOf(p) < CHILD_WORK_AGE) return false;
    if (de < 0 || !this.knows(de, d)) return false;
    const k = p * 1024 + d;
    const n = (this.ayudas.get(k) ?? 0) + 1;
    if (n < TALLER_VECES) {
      this.ayudas.set(k, n);
      return false;
    }
    this.ayudas.delete(k);
    this.setKnown(p, d);
    this.seen[p] = 1;
    this.version++;
    this.sim.say(METAL.taller.aprendio(this.name(p), DEFS[d].name, this.first(de)));
    return true;
  }

  /** Ayudas que lleva una persona en un saber "taller" (para la ficha y las pruebas). */
  ayudasDe(p: number, id: string): number {
    const d = INDEX.get(id);
    return d === undefined ? 0 : (this.ayudas.get(p * 1024 + d) ?? 0);
  }
}

/** Lee y valida un bloque guardado (lanza Error si está dañado). */
export function parseSaberBlob(buf: ArrayBuffer): SaberBlob {
  const b = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as SaberBlob;
  const arr = (v: unknown) => Array.isArray(v);
  if (b && typeof b.f === "number" && b.f > FORMAT) throw new LoadError(NEWER_SAVE, `saber: formato ${b.f}, este usa el ${FORMAT}`);
  if (!b || (b.f !== FORMAT && b.f !== 1) || !Number.isInteger(b.n) || b.n < 0) throw new Error("saber: bloque dañado");
  if (![b.state, b.lost, b.warned, b.recover, b.known, b.learn, b.pct, b.teacher, b.seen, b.lines].every(arr)) throw new Error("saber: bloque dañado");
  if (b.learn.length !== b.n || b.known.length !== b.n * Math.max(1, Math.ceil(b.state.length / 32))) throw new Error("saber: bloque dañado (personas)");
  return b;
}

/**
 * Instala el saber: lo llama registerSystems después de personas, eventos y mundo. `st`: estado de los sistemas,
 * para que quien indaga trabaje más lento en lo demás (sin él, no hay ese costo).
 */
export function installSaber(sim: Sim, st?: SystemsState): SaberModule | null {
  if (!(sim.people instanceof People)) return null;
  const mod = new SaberModule(sim, sim.people);
  const blob = sim.restoreBlobs?.[SABER_BLOB];
  // Cuentas y metas desde el tick 0; al cargar, las de la vuelta guardada (un bloque 1 o sin vuelta se recuenta).
  let ok = false;
  if (blob) {
    ok = mod.restore(parseSaberBlob(blob));
    delete sim.restoreBlobs![SABER_BLOB];
  } else mod.seedFounders();
  if (!ok) mod.recount();
  modules.set(sim, mod);
  sim.saber = mod;
  sim.onCommand("inquiry_assign", (_s, c: Command) => {
    if (c.type === "inquiry_assign") mod.command(c);
  });
  sim.onCommand("inquiry_teach", (_s, c: Command) => {
    if (c.type === "inquiry_teach") mod.command(c);
  });
  if (st) {
    const prev = st.speedHook;
    st.speedHook = (a, skill, v) => {
      const w = prev ? prev(a, skill, v) : v;
      return mod.inquiring(sim.agents.nameId[a]) ? idiv(w * INQUIRY_WORK_PCT, 100) : w;
    };
  }
  sim.addSystem({ name: "saber", period: SABER_PERIOD, offset: SABER_OFFSET, run: () => mod.runSlice(sim.tick) });
  sim.saveHooks.set(SABER_BLOB, () => mod.serialize());
  return mod;
}
