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
 * SISTEMA "saber" (una vez por día, O(colonos), sin crear objetos):
 *  1. Recuento: portadores y aprendices por descubrimiento; maestros libres (adultos portadores sin aprendiz).
 *     Un adulto que aparece por primera vez después de empezar (migrante) trae lo común de la Piedra Viva.
 *  2. Enseñanza: cada aprendiz avanza con su maestro (más rápido si es niño en lo común, curioso, si ya tiene el
 *     oficio, o si el maestro es hábil o anciano). Al 100 % pasa a portador. Si el maestro muere, busca otro.
 *  3. Pérdida: Sabido sin portadores → Olvidado (carta y crónica). Antes, con un solo portador de algo que
 *     habilita un oficio, una carta de aviso (una vez hasta que vuelva a estar seguro).
 *  4. Enseñanza automática: lo que tiene menos portadores que su meta (todos para lo común; 3 + pob/10 para lo
 *     demás) busca aprendices: primero N0, en orden de id; niños desde 3 años en lo común y desde 6 en oficios.
 *  5. Indagación: las líneas abiertas avanzan con el enano asignado (o, despacio, con quien tuvo la idea);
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
import type { Sim, Command } from "../sim";
import { Activity, Tier } from "../agents";
import { People } from "../people/people";
import { F, NUM_FACETS } from "../people/data";
import { SKILLS, SKILL_LABEL } from "../people/api";
import { ADULT_AGE, CHILD_WORK_AGE, ELDER_AGE } from "../people/life";
import { TICKS_PER_DAY } from "../calendar";
import { eventsOf } from "../events";
import { chronicle } from "../events/director";
import type { SystemsState } from "../systems/state";
import { DESCUBRIMIENTOS, LOSS_TEXT } from "../../content/saber";
import {
  SABER_BLOB,
  SABER_STREAM,
  SaberEstado,
  type DescubrimientoDef,
  type EraId,
  type LineaView,
  type SaberApi,
  type SaberCommand,
  type SaberView,
} from "./api";

export { SABER_BLOB, SABER_STREAM } from "./api";

// ---------------------------------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------------------------------

export const SABER_PERIOD = TICKS_PER_DAY;
const SABER_OFFSET = TICKS_PER_DAY - 331;
const FORMAT = 1;
/** Líneas abiertas: mínimo que se repone siempre y máximo. */
export const MIN_LINES = 2;
export const MAX_LINES = 4;
/** % por día de abrir una línea más cuando ya hay MIN_LINES. */
const EXTRA_LINE_PCT = 15;
/** Día desde el que se abren líneas (el primer día es para aprender a jugar). */
export const FIRST_LINE_DAY = 3;
/** Maestros libres que se recuerdan por descubrimiento en cada pasada. */
const TEACH_SLOTS = 16;
/** Avance por día sin asignado (quien tuvo la idea lo piensa en sus ratos libres), en centésimas de día. */
const IDLE_PROGRESS = 15;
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
  known: number[];
  learn: number[];
  pct: number[];
  teacher: number[];
  seen: number[];
  lines: number[][]; // [d, prog, cost, who, spark, why, recovery, opened]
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
  // --- derivados (se rehacen en cada pasada y al cargar)
  readonly carriers = new Int32Array(D);
  readonly learners = new Int32Array(D);
  private readonly freeT = new Int32Array(D * TEACH_SLOTS);
  private readonly freeN = new Int32Array(D);
  private readonly need = new Int32Array(D);
  private readonly order = new Int32Array(D);
  private load = new Uint8Array(0);
  private alive = new Uint8Array(0);
  /** Persona → colono vivo (o -1), del último recuento. */
  private pAgent = new Int32Array(0);
  private readonly weights = new Int32Array(Math.max(D, 1));
  private unlockedSet = new Set<string>();
  private pop = 0;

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
    this.load = new Uint8Array(cap);
    this.alive = new Uint8Array(cap);
    this.pAgent = new Int32Array(cap).fill(-1);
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
    if (p < 0 || p >= pe.count || p >= this.cap || pe.dead[p]) return -1;
    const a = this.pAgent[p];
    const ag = this.sim.agents;
    return a >= 0 && a < ag.count && ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead && ag.nameId[a] === p ? a : -1;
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
    this.recount();
    const out: string[] = [];
    for (let d = 0; d < D; d++) if (this.state[d] === SaberEstado.Sabido && this.riskOf(d) === 2) out.push(DEFS[d].id);
    return out;
  }

  forget(era: EraId, n: number): string[] {
    this.recount();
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

  // ------------------------------------------------------------------ órdenes

  command(cmd: SaberCommand): void {
    this.recount();
    const ag = this.sim.agents;
    const pOf = (a: number) => (Number.isInteger(a) && a >= 0 && a < ag.count && ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead ? ag.nameId[a] : -1);
    if (cmd.type === "inquiry_assign") {
      const d = INDEX.get(cmd.line);
      const k = d === undefined ? -1 : this.lineD.indexOf(d);
      if (k < 0) return;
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
      if (def.era !== "piedra_viva") continue;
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

  // ------------------------------------------------------------------ pasada diaria

  /** Recuento: vivos, portadores, aprendices y carga de cada maestro. O(colonos). */
  recount(): void {
    const pe = this.people;
    this.ensure(pe.count);
    const ag = this.sim.agents;
    const alive = this.alive;
    alive.fill(0);
    this.pAgent.fill(-1);
    this.load.fill(0);
    this.carriers.fill(0);
    this.learners.fill(0);
    let pop = 0;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] === Tier.Free || ag.activity[a] === Activity.Dead) continue;
      const p = ag.nameId[a];
      if (p < 0 || p >= pe.count || pe.dead[p]) continue;
      alive[p] = 1;
      this.pAgent[p] = a;
      pop++;
    }
    this.pop = pop;
    const known = this.known;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] === Tier.Free || ag.activity[a] === Activity.Dead) continue;
      const p = ag.nameId[a];
      if (p < 0 || p >= pe.count || !alive[p]) continue;
      for (let w = 0; w < W; w++) {
        let bits = known[p * W + w];
        while (bits) {
          const b = 31 - Math.clz32(bits);
          bits &= ~(1 << b);
          this.carriers[w * 32 + b]++;
        }
      }
      const l = this.learn[p];
      if (l) {
        this.learners[l - 1]++;
        const t = this.teacher[p];
        if (t >= 0 && t < this.cap && alive[t] && this.load[t] < 255) this.load[t]++;
      }
    }
  }

  /** Riesgo 0..2 según portadores, aprendices y edad (después de recount). */
  private riskOf(d: number, oldest = -1): 0 | 1 | 2 {
    const c = this.carriers[d];
    const l = this.learners[d];
    if (c <= 1) return 2;
    if (c === 2 && oldest >= ELDER_AGE) return 2;
    if (c === 2 && l === 0) return 1;
    return 0;
  }

  /** Meta de portadores: todos para lo común; 3 + pob/10 para lo demás. */
  private target(d: number): number {
    return DEFS[d].common ? this.pop : Math.min(this.pop, 3 + idiv(this.pop, 10));
  }

  run(): void {
    const sim = this.sim;
    const pe = this.people;
    this.recount();
    if (this.pop === 0) return;
    const ag = sim.agents;
    const alive = this.alive;
    // 1. Recién llegados: un adulto que nadie había visto viene de otro clan y trae lo común de la Piedra Viva.
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] === Tier.Free || ag.activity[a] === Activity.Dead) continue;
      const p = ag.nameId[a];
      if (p < 0 || p >= pe.count || !alive[p] || this.seen[p]) continue;
      this.seen[p] = 1;
      if (pe.ageOf(p) < ADULT_AGE) continue;
      for (let d = 0; d < D; d++)
        if (DEFS[d].common && DEFS[d].era === "piedra_viva" && !this.knows(p, d)) {
          this.setKnown(p, d);
          this.carriers[d]++;
          if (this.state[d] !== SaberEstado.Sabido) this.regain(d, p, `${this.name(p)}, recién llegado, trajo consigo ${DEFS[d].name.toLowerCase()}.`);
        }
    }
    // 2. Enseñanza en curso.
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] === Tier.Free || ag.activity[a] === Activity.Dead) continue;
      const p = ag.nameId[a];
      if (p < 0 || p >= pe.count || !alive[p] || !this.learn[p]) continue;
      const d = this.learn[p] - 1;
      if (this.knows(p, d)) {
        this.stopLearning(p);
        continue;
      }
      const t = this.teacher[p];
      if (t < 0 || t >= this.cap || !alive[t] || !this.knows(t, d)) {
        this.teacher[p] = -1; // sin maestro: espera a que la enseñanza automática le dé otro (conserva lo aprendido)
        continue;
      }
      const v = this.pct[p] + this.teachRate(t, p, d);
      if (v >= 100) {
        this.setKnown(p, d);
        this.carriers[d]++;
        this.learners[d]--;
        if (this.load[t] > 0) this.load[t]--;
        this.stopLearning(p);
        if (this.carriers[d] === 2 && ag.tier[a] === Tier.Detailed) sim.say(`${this.name(p)} ya sabe ${DEFS[d].name.toLowerCase()}: se lo enseñó ${this.first(t)}.`);
      } else this.pct[p] = v;
    }
    // 3. Pérdidas y avisos.
    for (let d = 0; d < D; d++) {
      if (this.state[d] !== SaberEstado.Sabido) continue;
      if (this.carriers[d] === 0) this.lose(d, false);
      else if (this.carriers[d] >= 3) this.warned[d] = 0;
      else if (this.carriers[d] === 1 && !this.warned[d] && (LOSS[d] || DEFS[d].key) && this.pop >= 2) this.warnLast(d);
    }
    // 4. Enseñanza automática.
    this.autoTeach();
    // 5. Indagación.
    this.runLines();
  }

  /** Puntos por día (0..100) que avanza un aprendiz `p` con el maestro `t`. */
  private teachRate(t: number, p: number, d: number): number {
    const pe = this.people;
    const s = SKILL_OF[d];
    let r = 12 + idiv(pe.skillLevel(t, s), 2) + idiv(this.curiosity(p), 10) + Math.min(10, pe.skillLevel(p, s));
    if (pe.ageOf(t) >= ELDER_AGE) r += 5; // los viejos enseñan mejor
    if (DEFS[d].common) r += pe.ageOf(p) < ADULT_AGE ? 15 : 8; // lo común se aprende mirando
    return Math.max(8, Math.min(50, r));
  }

  private stopLearning(p: number): void {
    this.learn[p] = 0;
    this.pct[p] = 0;
    this.teacher[p] = -1;
  }

  private autoTeach(): void {
    const pe = this.people;
    const ag = this.sim.agents;
    const alive = this.alive;
    let total = 0;
    for (let d = 0; d < D; d++) {
      this.freeN[d] = 0;
      this.need[d] = this.state[d] === SaberEstado.Sabido ? Math.max(0, this.target(d) - this.carriers[d] - this.learners[d]) : 0;
      total += this.need[d];
    }
    // Aprendices que perdieron a su maestro: también buscan otro aunque la meta esté cubierta.
    let orphans = 0;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] === Tier.Free || ag.activity[a] === Activity.Dead) continue;
      const p = ag.nameId[a];
      if (p >= 0 && p < pe.count && alive[p] && this.learn[p] && this.teacher[p] < 0) orphans++;
    }
    if (total === 0 && orphans === 0) return;
    // Maestros libres: adultos vivos portadores sin aprendiz (primero N0).
    ag.tierLists();
    const collect = (list: Int32Array, n: number) => {
      for (let k = 0; k < n; k++) {
        const a = list[k];
        if (ag.activity[a] === Activity.Dead) continue;
        const p = ag.nameId[a];
        if (p < 0 || p >= pe.count || !alive[p] || this.load[p] > 0 || pe.ageOf(p) < ADULT_AGE) continue;
        for (let w = 0; w < W; w++) {
          let bits = this.known[p * W + w];
          while (bits) {
            const b = 31 - Math.clz32(bits);
            bits &= ~(1 << b);
            const d = w * 32 + b;
            if (this.freeN[d] < TEACH_SLOTS) this.freeT[d * TEACH_SLOTS + this.freeN[d]++] = p;
          }
        }
      }
    };
    collect(ag.n0, ag.n0Count);
    collect(ag.n1, ag.n1Count);
    // Orden: lo más frágil primero (insertion sort sobre D, sin objetos).
    for (let d = 0; d < D; d++) {
      let j = d;
      while (j > 0 && this.carriers[this.order[j - 1]] > this.carriers[d]) {
        this.order[j] = this.order[j - 1];
        j--;
      }
      this.order[j] = d;
    }
    const takeTeacher = (d: number): number => {
      while (this.freeN[d] > 0) {
        const t = this.freeT[d * TEACH_SLOTS + --this.freeN[d]];
        if (this.load[t] === 0) return t;
      }
      return -1;
    };
    const visit = (list: Int32Array, n: number) => {
      for (let k = 0; k < n; k++) {
        const a = list[k];
        if (ag.activity[a] === Activity.Dead) continue;
        const p = ag.nameId[a];
        if (p < 0 || p >= pe.count || !alive[p]) continue;
        if (this.learn[p]) {
          if (this.teacher[p] >= 0) continue;
          const t = takeTeacher(this.learn[p] - 1);
          if (t >= 0) {
            this.teacher[p] = t;
            this.load[t] = 1;
          }
          continue;
        }
        if (total === 0) continue;
        const age = pe.ageOf(p);
        if (age < COMMON_LEARN_AGE) continue;
        for (let i = 0; i < D; i++) {
          const d = this.order[i];
          if (this.need[d] <= 0 || this.freeN[d] === 0 || this.knows(p, d)) continue;
          if (age < (DEFS[d].common ? COMMON_LEARN_AGE : CHILD_WORK_AGE)) continue;
          const t = takeTeacher(d);
          if (t < 0 || t === p) continue;
          this.learn[p] = d + 1;
          this.pct[p] = 0;
          this.teacher[p] = t;
          this.load[t] = 1;
          this.need[d]--;
          this.learners[d]++;
          total--;
          break;
        }
      }
    };
    visit(ag.n0, ag.n0Count);
    visit(ag.n1, ag.n1Count);
  }

  // ------------------------------------------------------------------ pérdida

  /** Se olvida `d`: Olvidado, se borra de todos (forzada) y se guarda lo que alcanzaron sus aprendices. */
  lose(d: number, forced: boolean): void {
    const sim = this.sim;
    const def = DEFS[d];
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
    this.recover[d] = Math.max(this.recover[d], best);
    this.carriers[d] = 0;
    this.learners[d] = 0;
    this.warned[d] = 0;
    for (let k = 0; k < MAX_LINES; k++) if (this.lineD[k] === d) this.lineRecovery[k] = 1;
    this.refreshUnlocked();
    const loss = LOSS[d] ? ` ${LOSS[d]}` : "";
    const back = best > 0 ? ` Alguien alcanzó a aprender parte (${best} %): recordarlo costará menos.` : " Puede volver a descubrirse, a mitad de esfuerzo.";
    sim.addCard({
      title: `Se perdió: ${def.name}`,
      text: `${forced ? "En el desorden de estos días" : "Murió quien lo sabía"} y nadie más ${def.common ? "lo sabe" : "aprendió"} ${def.name.toLowerCase()}.${loss}${back}`,
      options: [],
      gravity: "mala",
      cause: forced ? "La colonia perdió complejidad." : "No quedó ningún portador vivo de este saber.",
      source: `saber:perdido:${def.id}`,
    });
    sim.say(`Se olvidó ${def.name.toLowerCase()}.`);
    this.chron(`El clan olvidó ${def.name.toLowerCase()}.`, 3, `saber:perdido:${def.id}`, []);
  }

  /** Un saber olvidado vuelve (lo trajo un migrante o se recordó). */
  private regain(d: number, p: number, text: string): void {
    this.state[d] = SaberEstado.Sabido;
    this.recover[d] = 0;
    for (let k = 0; k < MAX_LINES; k++) if (this.lineD[k] === d) this.closeLine(k);
    this.refreshUnlocked();
    this.sim.say(text);
    this.chron(text, 2, `saber:vuelve:${DEFS[d].id}`, [p]);
  }

  private warnLast(d: number): void {
    const def = DEFS[d];
    let p = -1;
    for (let q = 0; q < this.cap && p < 0; q++) if (this.alive[q] && this.knows(q, d)) p = q;
    if (p < 0) return;
    this.warned[d] = 1;
    const age = this.people.ageOf(p);
    this.sim.addCard({
      title: `Solo ${this.first(p)} sabe ${def.name.toLowerCase()}`,
      text: `Si le pasa algo a ${this.name(p)} (${age} años), el clan lo pierde. ${LOSS[d] ?? def.text} En el panel del saber se le puede pedir que enseñe a alguien; también enseña solo, si tiene tiempo.`,
      options: [],
      gravity: "mala",
      personId: p,
      cause: `Murieron o se fueron los demás que sabían ${def.name.toLowerCase()}.`,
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
      for (const c of WHEN[d]) if (!cmp(m.get(c.m) ?? 0, c.op, c.v)) return false;
    }
    return true;
  }

  private runLines(): void {
    const sim = this.sim;
    const pe = this.people;
    // Avance.
    for (let k = 0; k < MAX_LINES; k++) {
      const d = this.lineD[k];
      if (d < 0) continue;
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
      } else if (this.lineSpark[k] >= 0 && this.canInquire(this.lineSpark[k])) gain = IDLE_PROGRESS;
      this.lineProg[k] += gain;
      if (this.lineProg[k] >= this.lineCost[k]) this.complete(k);
    }
    // Apertura.
    const day = Math.floor(sim.tick / TICKS_PER_DAY) + 1;
    if (day < FIRST_LINE_DAY) return;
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
    let sum = 0;
    for (let d = 0; d < D; d++) {
      w[d] = 0;
      if (this.state[d] === SaberEstado.Sabido || this.state[d] === SaberEstado.Olvidado || this.lineD.includes(d) || !this.available(d)) continue;
      let known = 0;
      for (let e = 0; e < D; e++) if (DEFS[e].domain === DEFS[d].domain && this.state[e] === SaberEstado.Sabido) known++;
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

  /** La chispa: el enano que tiene la idea (curiosidad, oficio, exposición). -1 si no hay nadie. */
  private pickSpark(d: number): number {
    const pe = this.people;
    const ag = this.sim.agents;
    ag.tierLists();
    const s = SKILL_OF[d];
    let sum = 0;
    const weightOf = (p: number) => {
      const lv = pe.skillLevel(p, s);
      let w = 5 + idiv(this.curiosity(p), 4) + 3 * Math.min(lv, 15) + idiv(pe.facet[p * NUM_FACETS + F.imaginacion], 10);
      if (lv >= DEFS[d].minLevel) w += 15;
      if (this.sim.tick - pe.used[p * SKILLS.length + s] <= EXPOSURE_TICKS && pe.used[p * SKILLS.length + s] > 0) w += 20;
      return w;
    };
    for (let k = 0; k < ag.n0Count; k++) {
      const p = ag.nameId[ag.n0[k]];
      if (this.canInquire(p)) sum += weightOf(p);
    }
    if (sum === 0) return -1;
    let r = this.sim.stream(SABER_STREAM).int(sum);
    for (let k = 0; k < ag.n0Count; k++) {
      const p = ag.nameId[ag.n0[k]];
      if (!this.canInquire(p)) continue;
      const w = weightOf(p);
      if (r < w) return p;
      r -= w;
    }
    return -1;
  }

  private openLine(d: number, recovery: boolean): boolean {
    const k = this.lineD.indexOf(-1);
    if (k < 0) return false;
    const spark = this.pickSpark(d);
    if (spark < 0) return false;
    const def = DEFS[d];
    this.lineD[k] = d;
    this.lineCost[k] = this.costOf(d, recovery);
    this.lineProg[k] = recovery ? idiv(this.lineCost[k] * this.recover[d], 200) : 0;
    this.lineWho[k] = -1;
    this.lineSpark[k] = spark;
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
  }

  private complete(k: number): void {
    const sim = this.sim;
    const d = this.lineD[k];
    const def = DEFS[d];
    const p = this.lineWho[k] >= 0 ? this.lineWho[k] : this.lineSpark[k];
    const recovery = this.state[d] === SaberEstado.Olvidado;
    this.closeLine(k);
    this.state[d] = SaberEstado.Sabido;
    this.recover[d] = 0;
    if (p >= 0 && this.agentOf(p) >= 0) {
      this.setKnown(p, d);
      this.carriers[d]++;
      this.people.addThought(p, "creo_algo");
    }
    this.refreshUnlocked();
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
    this.chron(`${who} ${recovery ? "recordó" : "descubrió"} ${def.name.toLowerCase()}.`, 3, `saber:${def.id}`, p >= 0 ? [p] : []);
  }

  // ------------------------------------------------------------------ vistas

  private knownViews(): SaberView[] {
    this.recount();
    const pe = this.people;
    const ag = this.sim.agents;
    ag.tierLists();
    const MAXV = 6;
    const carriers: SaberView["carriers"][] = [];
    const learners: SaberView["learners"][] = [];
    const oldest = new Int32Array(D).fill(-1);
    for (let d = 0; d < D; d++) {
      carriers.push([]);
      learners.push([]);
    }
    const visit = (list: Int32Array, n: number) => {
      for (let k = 0; k < n; k++) {
        const a = list[k];
        if (ag.activity[a] === Activity.Dead) continue;
        const p = ag.nameId[a];
        if (p < 0 || p >= pe.count || !this.alive[p]) continue;
        const age = pe.ageOf(p);
        for (let w = 0; w < W; w++) {
          let bits = this.known[p * W + w];
          while (bits) {
            const b = 31 - Math.clz32(bits);
            bits &= ~(1 << b);
            const d = w * 32 + b;
            if (age > oldest[d]) oldest[d] = age;
            if (carriers[d].length < MAXV) carriers[d].push({ id: a, name: this.name(p), teacher: age >= ADULT_AGE, person: p, age });
          }
        }
        const l = this.learn[p];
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
      const risk = st === SaberEstado.Olvidado ? 2 : this.riskOf(d, oldest[d]);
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
        carrierCount: this.carriers[d],
        learnerCount: this.learners[d],
      };
      if (LOSS[d]) v.lossText = LOSS[d]!;
      v.riskText = this.riskText(d, st, carriers[d], learners[d]);
      out.push(v);
    }
    // Lo que corre peligro primero; después por era y orden de los datos.
    return out.sort((a, b) => b.risk - a.risk || ERA_ORDER.indexOf(a.era!) - ERA_ORDER.indexOf(b.era!) || INDEX.get(a.id)! - INDEX.get(b.id)!);
  }

  private riskText(d: number, st: SaberEstado, cs: SaberView["carriers"], ls: SaberView["learners"]): string | undefined {
    if (st === SaberEstado.Olvidado) return this.recover[d] > 0 ? `Olvidado. Quedó un ${this.recover[d]} % en la memoria de un aprendiz.` : "Olvidado: nadie vivo lo sabe.";
    const c = this.carriers[d];
    const l = this.learners[d];
    const learning = ls.length ? ` ${ls[0].name.split(" ")[0]} lo está aprendiendo (${ls[0].pct} %).` : "";
    if (c === 1 && cs.length) return `Solo lo sabe ${cs[0].name}, que tiene ${cs[0].age} años.${learning || " Nadie lo está aprendiendo."}`;
    if (c === 2 && cs.length === 2) return `Lo saben ${cs[0].name.split(" ")[0]} y ${cs[1].name.split(" ")[0]}.${learning}`;
    if (DEFS[d].common) return c >= this.pop ? "Lo sabe todo el clan." : `Lo saben ${c} de ${this.pop}; los demás lo aprenden de los mayores.`;
    return `Lo saben ${c}${l ? `; ${l} lo aprenden` : ""}.`;
  }

  private lineViews(): LineaView[] {
    const out: LineaView[] = [];
    const pe = this.people;
    for (let k = 0; k < MAX_LINES; k++) {
      const d = this.lineD[k];
      if (d < 0) continue;
      const def = DEFS[d];
      const spark = this.lineSpark[k];
      const sparkName = spark >= 0 ? this.name(spark) : "Alguien";
      const why = this.lineRecovery[k] || this.lineWhy[k] === NONE
        ? this.lineRecovery[k]
          ? `${sparkName} intenta recordar lo que sabían los que ya no están.`
          : `${sparkName} le da vueltas a una idea.`
        : (def.why![this.lineWhy[k]] ?? def.why![0]).replace("{n}", sparkName);
      const left = Math.max(0, this.lineCost[k] - this.lineProg[k]);
      const who = this.lineWho[k];
      const wa = who >= 0 ? this.agentOf(who) : -1;
      const spd = who >= 0 ? this.speedOf(who, d) : 0;
      // Sugeridos: los 3 adultos N0 de mejor velocidad (sin el asignado).
      const cands: { id: number; name: string; note: string; etaDays: number; v: number }[] = [];
      const ag = this.sim.agents;
      ag.tierLists();
      for (let i = 0; i < ag.n0Count; i++) {
        const a = ag.n0[i];
        const p = ag.nameId[a];
        if (p === who || !this.canInquire(p) || this.inquiring(p)) continue; // sugeridos: libres
        const v = this.speedOf(p, d);
        if (v <= 0) continue;
        cands.push({ id: a, name: this.name(p), note: this.noteOf(p, d), etaDays: Math.ceil(left / v), v });
      }
      cands.sort((x, y) => y.v - x.v || x.id - y.id);
      const lv: LineaView = {
        id: def.id,
        name: def.name,
        domain: def.domain,
        text: def.text,
        why,
        progress: this.lineCost[k] > 0 ? Math.min(100, idiv(this.lineProg[k] * 100, this.lineCost[k])) : 0,
        assigned: who >= 0 && wa >= 0 ? { id: wa, name: this.name(who), note: this.noteOf(who, d), person: who } : null,
        etaDays: who >= 0 && spd > 0 ? Math.ceil(left / spd) : null,
        candidates: cands.slice(0, 3).map(({ id, name, note, etaDays }) => ({ id, name, note, etaDays })),
      };
      if (def.risk) lv.risk = def.risk;
      if (this.lineRecovery[k]) lv.recovery = true;
      if (def.rare) lv.rare = true;
      out.push(lv);
    }
    void pe;
    return out;
  }

  // ------------------------------------------------------------------ guardado

  serialize(): ArrayBuffer {
    const n = this.people.count;
    this.ensure(n);
    const lines: number[][] = [];
    for (let k = 0; k < MAX_LINES; k++)
      lines.push([this.lineD[k], this.lineProg[k], this.lineCost[k], this.lineWho[k], this.lineSpark[k], this.lineWhy[k], this.lineRecovery[k], this.lineOpened[k]]);
    const blob: SaberBlob = {
      f: FORMAT,
      n,
      state: Array.from(this.state),
      lost: Array.from(this.lostTimes),
      warned: Array.from(this.warned),
      recover: Array.from(this.recover),
      known: Array.from(this.known.subarray(0, n * W)),
      learn: Array.from(this.learn.subarray(0, n)),
      pct: Array.from(this.pct.subarray(0, n)),
      teacher: Array.from(this.teacher.subarray(0, n)),
      seen: Array.from(this.seen.subarray(0, n)),
      lines,
    };
    return new TextEncoder().encode(JSON.stringify(blob)).buffer as ArrayBuffer;
  }

  restore(b: SaberBlob): void {
    this.ensure(Math.max(b.n, this.people.count));
    // Los descubrimientos se agregan al final: un bloque viejo trae menos (los nuevos quedan desconocidos).
    const nd = Math.min(D, b.state.length);
    for (let d = 0; d < nd; d++) {
      this.state[d] = b.state[d];
      this.lostTimes[d] = b.lost[d] ?? 0;
      this.warned[d] = b.warned[d] ?? 0;
      this.recover[d] = b.recover[d] ?? 0;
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
      if (this.lineD[k] >= D) this.closeLine(k);
    }
    this.refreshUnlocked();
  }
}

/** Lee y valida un bloque guardado (lanza Error si está dañado). */
export function parseSaberBlob(buf: ArrayBuffer): SaberBlob {
  const b = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as SaberBlob;
  const arr = (v: unknown) => Array.isArray(v);
  if (!b || b.f !== FORMAT || !Number.isInteger(b.n) || b.n < 0) throw new Error("saber: bloque dañado");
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
  if (blob) {
    mod.restore(parseSaberBlob(blob));
    delete sim.restoreBlobs![SABER_BLOB];
  } else mod.seedFounders();
  mod.recount(); // vistas correctas desde el tick 0 (y al cargar), antes de la primera pasada diaria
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
  sim.addSystem({ name: "saber", period: SABER_PERIOD, offset: SABER_OFFSET, run: () => mod.run() });
  sim.saveHooks.set(SABER_BLOB, () => mod.serialize());
  return mod;
}
