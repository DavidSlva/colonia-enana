/**
 * Fase 8e, tramo C2: domar y criar (docs/diseno.md, "Criaturas fantásticas": brasilla, velatriz, riscón, rumiapiedra,
 * cornamusgo, bramador y la ficha 15, el garrón de cachorro; decisión "Fase 8e, tramo C2: domar y criar" en
 * docs/decisiones.md).
 *
 * Un criado es un animal de los arreglos de siempre (`Fauna` de stoneage.ts) con una ranura marcada aquí: dueño,
 * nombre en la lengua de la colonia, uso y casa (el corral de su nivel, la galería de la brasilla o el velario). Los
 * criados no migran, no se cazan, no atacan ni se van: stoneage.ts y criaturas/fauna.ts los saltan por `criado(k)`, y
 * este módulo los mueve (cerca de su casa, o detrás de quien los lleva).
 *
 * Lo decide el jugador (cimiento 13 y 17, tres toques como mucho): "Criar" en la tarjeta del animal (orden
 * `{type:"criatura", act:"criar", id: ranura, pos?}`), "Soltar", "Armar velario" en una galería y las dos cartas (la
 * cría de garrón que quedó sin madre, los criados ariscos). Lo cotidiano lo hacen solos: amansar (JOB_AMANSAR, junto
 * al animal; el cornamusgo pide varios días de comida), llevarlo a su casa, darles de comer, ordeñar y juntar la seda
 * (JOB_CUIDAR, en la casa). La comida no sale sola (cimiento 20): los criados comen de la despensa y lo que dan sale
 * del trabajo del cuidador.
 *
 * Usos (lo que cambia en el juego, siempre con algo que se ve):
 *  - luz (brasilla): `luzViva(i)`, la casilla está en la luz de una brasilla criada: el tragaluz y lo que huye de la
 *    luz no la pisan (stoneage.ts `canStep`, criaturas/fauna.ts `puedePisar`).
 *  - guardián (garrón de cachorro): `guarda(i)`, ninguna fiera ataca a quien está cerca de él (como la luz del fuego)
 *    y ladra cuando una se acerca.
 *  - carga (bramador, rumiapiedra): `carga(a)`, quien construye en el nivel de un animal de carga avanza un décimo más.
 *  - leche y lana (riscón), musgo (cornamusgo), gastrolitos (rumiapiedra), seda (velatriz en el velario): comida o
 *    materia (`materia`, que C5 lleva a las piezas).
 *  - pelea: los que pelean entran a la 9 por `LuchadoresHook` (`ganchosDe(sim).luchadores`).
 * Si se olvida "Amansar" (cimiento 14), los criados se vuelven ariscos: no trabajan ni se van (carta para soltarlos).
 * Las heridas no existen aquí: ningún criado hiere ni muere por nadie; mueren de viejos (a la crónica).
 *
 * Estado perezoso: nada corre ni se guarda hasta el primer criado (o la primera doma, el velario o la carta de la
 * cría). Sin criados, el flujo FLUJO_CRIANZA no se pide y el bloque CRIANZA_BLOB no existe: la huella y el archivo
 * son los de antes (crianza.test.ts). Bloque "crianza" JSON FORMAT 1 (≤ 1 KB con seis criados).
 *
 * Costo: una pasada cada PERIOD ticks por los criados (≤ CRIADOS_MAX) y una al día.
 */
import { CRIANZA, CRIANZA_TEXTO as T, type CrianzaDef } from "../../content/criaturas";
import { Activity } from "../agents";
import { TICKS_PER_DAY, TICKS_PER_YEAR, dateOf } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { eventsOf } from "../events";
import { ganchosDe, type Luchador } from "../guerra/api";
import { Tile } from "../map";
import type { Rng } from "../rng";
import type { Command, Sim } from "../sim";
import type { SystemsState } from "../systems/state";
import { cancelJob } from "../systems/jobs";
import { JOB_HUNT, JOB_AMANSAR, JOB_CUIDAR } from "../systems/worktypes";
import { Beast, NO_SPECIES, SPECIES, SP_GARRON, SP_BRASILLA, SP_VELATRIZ, SP_RISCON, SP_BRAMADOR } from "../systems/fauna";
import { stoneAgeOf, stoneAgeSystemOf, type StoneAge } from "../systems/stoneage";
import { pathfinderOf } from "../systems";
import { FAUNA_GROWN_TICKS } from "../systems/tuning";
import { CRIANZA_BLOB, FLUJO_CRIANZA, PREFIJO_CRIATURA, type Criado, type CrianzaAnimal, type CrianzaMapa, type UsoCriado, type VinculoVista } from "./api";
import { faunaFantasticaOf } from "./fauna";

export const CRIANZA_FORMAT = 1;
/** Cada cuántos ticks se mueven los criados (y quien los lleva). */
export const PERIOD = 10;
const OFFSET = 4;
const DIA_OFFSET = 90;
/** Criados (y domas) a la vez: lo que una colonia chica puede cuidar. */
export const CRIADOS_MAX = 6;
/** Radio de la luz viva de una brasilla criada y de la guarda del garrón. */
export const LUZ_VIVA_R = 3;
export const GUARDA_R = 6;
/** Hasta dónde ve el guardián una fiera (ladra). */
const LADRA_R = 10;
/** Días sin comer: al segundo se avisa, al tercero se va. */
const HAMBRE_AVISO = 2;
const HAMBRE_SE_VA = 3;
/** Comida por día de doma del cornamusgo. */
const DOMA_COMIDA = 2;
/** Ticks de trabajo: amansar junto al animal; cuidar en la casa. */
export const AMANSAR_TICKS = 200;
export const CUIDAR_TICKS = 100;
/** Leche por riscón ordeñado y día (como mucho LECHE_MAX riscones). */
const LECHE_MAX = 3;
/** Días por madeja de seda de cada velatriz del velario (como mucho VELARIO_MAX velatrices). */
const SEDA_DIAS = 4;
export const VELARIO_MAX = 3;
/** Carga: un décimo más rápido al construir en su nivel. */
export const CARGA_PCT = 10;

/** Usos, por índice en el bloque (agregar al final). */
export const USOS: readonly UsoCriado[] = ["carga", "leche", "lana", "luz", "seda", "guardian", "arado", "calor", "pelea", "ninguno"];

/** Un criado como lo lleva el módulo: lo del contrato más su casa y su comida. */
export interface CriadoVivo extends Criado {
  /** Tick de nacimiento del animal (`Fauna.born`): si la ranura cambió de animal, el criado se perdió. */
  nace: number;
  /** Casilla de su casa (corral, galería o velario). */
  casa: number;
  /** Día de la última vez que comió y en que se pagó su ración (cada dos días). */
  comio: number;
  pago: number;
  /** Día en que ladró por última vez (guardián). */
  ladra: number;
}

/** Un animal que se está amansando (queda quieto: los demás sistemas lo saltan). */
interface Doma {
  k: number;
  sp: number;
  /** Días de doma hechos (cornamusgo: DOMA_COMIDA de comida por día). */
  dias: number;
  job: number;
  /** Tick desde el que se vuelve a ofrecer el trabajo (el día siguiente, en la doma larga). */
  prox: number;
  /** Casa pedida (la galería de la brasilla) o −1. */
  destino: number;
  /** La cría se aparta junto a este adulto (riscón, rumiapiedra): la doma es del adulto, el criado es la cría. */
  cria: boolean;
}

interface CrianzaBlob {
  f: number;
  cr: number[][];
  nm: string[];
  co: number[];
  ve: number[];
  dm: number[][];
  ll: number[];
  jc: number[];
  ma: [string, number][];
  pr: number;
  ca: number;
  cg: number[];
}

export function parseCrianzaBlob(buf: ArrayBuffer): CrianzaBlob | null {
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as CrianzaBlob;
  if (d.f !== CRIANZA_FORMAT) return null;
  const ints = (v: unknown) => Array.isArray(v) && v.every((x) => Number.isInteger(x));
  if (!Array.isArray(d.cr) || !d.cr.every((c) => ints(c) && c.length === 12)) throw new Error("crianza: bloque dañado");
  if (!Array.isArray(d.nm) || d.nm.length !== d.cr.length || !d.nm.every((s) => typeof s === "string")) throw new Error("crianza: nombres dañados");
  if (![d.co, d.ve, d.ll, d.jc, d.cg].every(ints) || !Array.isArray(d.dm) || !d.dm.every((x) => ints(x) && x.length === 7)) throw new Error("crianza: bloque dañado");
  if (!Array.isArray(d.ma) || !d.ma.every((e) => Array.isArray(e) && typeof e[0] === "string" && Number.isInteger(e[1]))) throw new Error("crianza: materia dañada");
  if (!Number.isInteger(d.pr) || !Number.isInteger(d.ca) || d.co.length % 2 || d.ll.length % 3 || d.jc.length % 2 || d.ve.length !== 3) throw new Error("crianza: bloque dañado");
  return d;
}

const art = (name: string) => (name.endsWith("a") || name.endsWith("triz") ? "una" : "un");
const deLa = (sp: number) => `${art(SPECIES[sp].name)} ${SPECIES[sp].name}`;

export class Crianza {
  readonly W: number;
  readonly H: number;
  readonly plane: number;
  criados: CriadoVivo[] = [];
  /** Por ranura de Fauna: 0 libre, 1 criado, 2 en doma. */
  marca: Uint8Array;
  domas: Doma[] = [];
  /** Quien lleva a un criado a su casa: de a 3 [ranura, colono, hasta]. */
  lleva: number[] = [];
  /** Corrales: de a 2 [z, casilla]. */
  corrales: number[] = [];
  /** El velario: [casilla (−1), seda que espera, tick de la última madeja]. */
  velario: number[] = [-1, 0, 0];
  /** Trabajos de cuidar por casa: de a 2 [casilla, id]. */
  jc: number[] = [];
  /** Lo que dieron (seda, lana, musgo_vivo, gastrolito): C5 lo lleva a las piezas. */
  materia = new Map<string, number>();
  /** Primeras veces (bit por especie; bit 30: el velario). */
  pr = 0;
  /** Carta de los ariscos (−1) y la de la cría de garrón [carta, casilla, persona] (vacía). */
  cartaArisco = -1;
  cartaCria: number[] = [];
  /** Ya hay algo que guardar: el bloque y el flujo existen desde entonces. */
  activa = false;
  private rng_: Rng | null = null;
  /** De la pasada: casillas de las brasillas que alumbran, de los guardianes y niveles con carga (bits). */
  private luces: number[] = [];
  private guardias: number[] = [];
  private cargaZ = 0;

  constructor(readonly sim: Sim, readonly st: SystemsState, readonly stone: StoneAge) {
    this.W = sim.map.w;
    this.H = sim.map.h;
    this.plane = this.W * this.H;
    this.marca = new Uint8Array(stone.fauna.cap);
  }

  private get rng(): Rng {
    return (this.rng_ ??= this.sim.stream(FLUJO_CRIANZA));
  }
  /** Desde aquí hay bloque (se llama antes de cambiar nada que se guarde). */
  activar(): void {
    if (this.activa) return;
    this.activa = true;
    this.sim.saveHooks.set(CRIANZA_BLOB, () => this.serialize());
  }

  // ---------------------------------------------------------------- consultas (los ganchos de los demás)

  /** ¿La ranura es de un criado o de un animal que se está amansando? (stoneage.ts y fauna.ts lo saltan). */
  criado(k: number): boolean {
    return k >= 0 && k < this.marca.length && this.marca[k] !== 0;
  }
  /** ¿La casilla está en la luz viva de una brasilla criada? */
  luzViva(i: number): boolean {
    const l = this.luces;
    if (l.length === 0) return false;
    const z = Math.floor(i / this.plane), x = i % this.W, y = Math.floor(i / this.W) % this.H;
    for (const p of l) {
      if (Math.floor(p / this.plane) !== z) continue;
      if (Math.abs((p % this.W) - x) <= LUZ_VIVA_R && Math.abs((Math.floor(p / this.W) % this.H) - y) <= LUZ_VIVA_R) return true;
    }
    return false;
  }
  /** ¿Hay un guardián criado cerca? (ninguna fiera ataca a quien está ahí). */
  guarda(i: number): boolean {
    const g = this.guardias;
    if (g.length === 0) return false;
    const z = Math.floor(i / this.plane), x = i % this.W, y = Math.floor(i / this.W) % this.H;
    for (const p of g) {
      if (Math.floor(p / this.plane) !== z) continue;
      if (Math.abs((p % this.W) - x) <= GUARDA_R && Math.abs((Math.floor(p / this.W) % this.H) - y) <= GUARDA_R) return true;
    }
    return false;
  }
  /** ¿Hay un animal de carga en el nivel del colono a? */
  carga(a: number): boolean {
    if (this.cargaZ === 0) return false;
    const z = Math.floor(this.sim.agents.pos[a] / this.plane);
    return z < 31 && ((this.cargaZ >> z) & 1) === 1;
  }
  de(k: number): CriadoVivo | undefined {
    return this.criados.find((c) => c.ranura === k);
  }

  // ---------------------------------------------------------------- utilidades

  private era(): number {
    return (eventsOf(this.sim)?.ctx.eraNum() ?? 1) - 1;
  }
  private sabe(key: string): boolean {
    return !key || (this.sim.saber?.unlocked(key) ?? true);
  }
  private dia(): number {
    return Math.floor(this.sim.tick / TICKS_PER_DAY);
  }
  private z(i: number): number {
    return Math.floor(i / this.plane);
  }
  private dist(i: number, j: number): number {
    if (this.z(i) !== this.z(j)) return 1e9;
    return Math.max(Math.abs((i % this.W) - (j % this.W)), Math.abs((Math.floor(i / this.W) % this.H) - (Math.floor(j / this.W) % this.H)));
  }
  private vecina(i: number, dir: number): number {
    const x = i % this.W, y = Math.floor(i / this.W) % this.H;
    if (dir === 0) return x > 0 ? i - 1 : -1;
    if (dir === 1) return x < this.W - 1 ? i + 1 : -1;
    if (dir === 2) return y > 0 ? i - this.W : -1;
    return y < this.H - 1 ? i + this.W : -1;
  }
  private pisable(i: number): boolean {
    const m = this.sim.map;
    return i >= 0 && m.walkable(i) && m.tiles[i] !== Tile.Hearth && m.tiles[i] !== Tile.Water;
  }
  private nombre(a: number): string {
    return this.sim.names[this.sim.agents.nameId[a]] ?? "Alguien";
  }
  private persona(pid: number): string {
    return pid >= 0 ? (this.sim.names[pid] ?? "alguien") : "la colonia";
  }
  /** Colono vivo de una persona (−1 si ya no está). */
  private agenteDe(pid: number): number {
    if (pid < 0) return -1;
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) if (ag.nameId[a] === pid && ag.activity[a] !== Activity.Dead) return a;
    return -1;
  }
  private def(sp: number): CrianzaDef | null {
    return CRIANZA[sp] ?? null;
  }
  private joven(k: number): boolean {
    return this.sim.tick - this.stone.fauna.born[k] < FAUNA_GROWN_TICKS;
  }
  private invierno(): boolean {
    return dateOf(this.sim.tick).season === 3;
  }
  private hecho(sp: number, que: string, x: string, i: 1 | 2 = 1, a = -1): void {
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i, s: `${PREFIJO_CRIATURA}${SPECIES[sp].id}:${que}`, x, ...(a >= 0 ? { a } : {}) });
  }
  /** Casilla pisable libre junto a i (o i). */
  private junto(i: number): number {
    const s0 = this.rng.int(4);
    for (let t = 0; t < 4; t++) {
      const j = this.vecina(i, (s0 + t) % 4);
      if (j >= 0 && this.pisable(j) && this.sim.map.tiles[j] === Tile.Open) return j;
    }
    return i;
  }
  /** Un paso que acerca de i a meta (−1 si no hay). */
  private paso(i: number, meta: number): number {
    const tx = meta % this.W, ty = Math.floor(meta / this.W) % this.H;
    const d0 = (j: number) => Math.abs((j % this.W) - tx) + Math.abs((Math.floor(j / this.W) % this.H) - ty);
    let best = -1, bd = d0(i);
    for (let dir = 0; dir < 4; dir++) {
      const j = this.vecina(i, dir);
      if (j < 0 || !this.pisable(j)) continue;
      const d = d0(j);
      if (d < bd) {
        bd = d;
        best = j;
      }
    }
    return best;
  }
  private quitarCaza(k: number): void {
    const f = this.stone.fauna;
    const id = f.job[k];
    const jobs = this.st.jobs;
    if (id >= 0 && jobs.target[id] >= 0 && jobs.kind[id] === JOB_HUNT) cancelJob(this.sim, this.st, id);
    f.job[k] = -1;
    f.mark[k] = 0;
    f.state[k] = Beast.Wander;
  }
  private cancelar(id: number, kind: number): void {
    const jobs = this.st.jobs;
    if (id >= 0 && jobs.target[id] >= 0 && jobs.kind[id] === kind) cancelJob(this.sim, this.st, id);
  }

  // ---------------------------------------------------------------- ¿se puede criar? (la tarjeta y la orden)

  /** null si se puede criar la ranura k; si no, el porqué en palabras. */
  porQueNo(k: number): string | null {
    const f = this.stone.fauna;
    if (!f.alive(k)) return T.noSePuede.especie;
    const sp = f.species[k];
    const d = this.def(sp);
    if (!d) return T.noSePuede.especie;
    if (this.marca[k] === 1) return T.noSePuede.yaEs;
    if (this.marca[k] === 2) return T.noSePuede.enDoma;
    if (this.era() < d.era) return T.noSePuede.era(d.era);
    if (d.como === "velario") return this.velario[0] < 0 ? T.noSePuede.velario : null;
    if (d.saber && !this.sabe(d.saber)) return T.noSePuede.saber(d.saber);
    if (this.criados.length + this.domas.length >= CRIADOS_MAX) return T.noSePuede.tope;
    const joven = this.joven(k);
    if (d.como === "cria" && !joven && sp === SP_GARRON) return T.noSePuede.cria;
    if (d.como === "rezagado" && !joven && k !== (faunaFantasticaOf(this.sim)?.paso[5] ?? -1)) return T.noSePuede.rezagado;
    if (f.state[k] === Beast.Stalk) return T.noSePuede.fiera;
    return null;
  }
  /** Los vínculos de crianza de un animal para su tarjeta (V1): "Criar" o "Soltar", con el porqué si no se puede. */
  vinculos(k: number): VinculoVista[] {
    const f = this.stone.fauna;
    if (!f.alive(k) || !this.def(f.species[k])) return [];
    if (this.marca[k] === 1) return [{ v: "criar", boton: T.boton.soltar, puede: true }];
    // C2, vista: la velatriz no se cría a mano; con velario llega sola (si es de su nivel).
    if (f.species[k] === SP_VELATRIZ && this.marca[k] === 0 && this.velario[0] >= 0)
      return [{ v: "criar", boton: T.boton.criar, puede: false, porque: this.z(this.velario[0]) === this.z(f.pos[k]) ? T.vista.llegaSola : T.vista.otroNivel }];
    const no = this.porQueNo(k);
    return [{ v: "criar", boton: T.boton.criar, puede: no === null, ...(no ? { porque: no } : {}) }];
  }
  /** Lo que dice la tarjeta de un criado (V1) y su "¿Por qué?". */
  tarjeta(k: number): { nombre: string; dueno: string; uso: UsoCriado; arisco: boolean; porque: string } | null {
    const c = this.de(k);
    if (!c) return null;
    const d = this.def(c.sp)!;
    const dueno = this.agenteDe(c.dueno) >= 0 ? this.persona(c.dueno) : "";
    const partes = [
      dueno ? T.porque.criado(dueno, `el año ${dateOf(c.desde).year}`) : T.porque.deTodos,
      T.uso[c.uso] ?? "",
      d.daEstacion === "lana" ? T.uso.lana : "",
      T.come(d.come, d.soloInvierno, d.piedra),
      c.arisco ? T.porque.arisco : "",
      this.dia() - c.comio >= 1 ? T.porque.hambre(this.dia() - c.comio) : "",
    ];
    return { nombre: c.nombre, dueno: dueno || "de todos", uso: c.uso, arisco: c.arisco, porque: partes.filter(Boolean).join(" ") };
  }

  // ---------------------------------------------------------------- órdenes

  orden(c: { act: string; id?: number; pos?: number }): void {
    const f = this.stone.fauna;
    const k = c.id ?? -1;
    switch (c.act) {
      case "criar": {
        if (!Number.isInteger(k) || k < 0 || k >= f.cap) return;
        const pos = c.pos ?? -1;
        // Un criado que ya es: la brasilla se lleva a otra galería.
        if (this.marca[k] === 1) {
          const cr = this.de(k);
          if (cr && cr.sp === SP_BRASILLA && Number.isInteger(pos) && this.pisable(pos)) cr.casa = pos;
          return;
        }
        const no = this.porQueNo(k);
        if (no) {
          this.sim.say(no);
          return;
        }
        const sp = f.species[k];
        const d = this.def(sp)!;
        if (d.como === "velario") return; // vienen solas al velario
        this.activar();
        this.quitarCaza(k);
        this.marca[k] = 2;
        this.domas.push({ k, sp, dias: 0, job: -1, prox: 0, destino: Number.isInteger(pos) && this.pisable(pos) ? pos : -1, cria: d.como === "cria" && !this.joven(k) });
        this.sim.say(T.pedido(deLa(sp)));
        break;
      }
      case "soltar": {
        const cr = this.de(k);
        if (cr) this.soltar(cr);
        break;
      }
      case "velario": {
        const pos = c.pos ?? -1;
        this.armarVelario(pos);
        break;
      }
    }
  }

  private armarVelario(pos: number): void {
    const m = this.sim.map;
    if (!Number.isInteger(pos) || pos < 0 || pos >= m.size) return;
    const no = this.porQueNoVelario(pos);
    if (no) {
      this.sim.say(no);
      return;
    }
    this.activar();
    const antes = this.velario[0];
    this.velario = [pos, this.velario[1], this.sim.tick];
    for (const c of this.criados) if (c.sp === SP_VELATRIZ && c.casa === antes) c.casa = pos;
    this.sim.say(T.velario.puesto);
    if (!(this.pr & (1 << 30))) {
      this.pr |= 1 << 30;
      this.hecho(SP_VELATRIZ, "velario", T.cronica.velario, 2);
    }
  }

  /** null si se puede armar el velario en pos; si no, el porqué en palabras (la orden y la tarjeta). */
  porQueNoVelario(pos: number): string | null {
    if (!Number.isInteger(pos) || pos < 0 || pos >= this.sim.map.size) return T.velario.lugar;
    if (!this.sabe("velario")) return T.noSePuede.saber("velario");
    if (this.z(pos) < 1 || !this.pisable(pos)) return T.velario.lugar;
    const luz = this.criados.some((c) => c.sp === SP_BRASILLA && !c.arisco && this.dist(this.stone.fauna.pos[c.ranura], pos) <= 6) || (this.sim.saber?.has("hongo_luz") ?? true);
    return luz ? null : T.velario.sinLuz;
  }

  private soltar(c: CriadoVivo): void {
    const f = this.stone.fauna;
    const k = c.ranura;
    this.criados = this.criados.filter((x) => x !== c);
    this.marca[k] = 0;
    this.sinLleva(k);
    if (f.alive(k)) f.state[k] = Beast.Leave;
    this.sim.say(T.suelto(c.nombre));
    this.hecho(c.sp, "suelto", T.cronica.suelto(c.nombre));
  }
  private sinLleva(k: number): void {
    const l: number[] = [];
    for (let i = 0; i < this.lleva.length; i += 3) if (this.lleva[i] !== k) l.push(this.lleva[i], this.lleva[i + 1], this.lleva[i + 2]);
    this.lleva = l;
  }

  /** Las cartas: la cría de garrón y los ariscos. */
  elegir(card: number, option: number): void {
    if (card >= 0 && card === this.cartaArisco) {
      this.cartaArisco = -1;
      if (option === 1) for (const c of [...this.criados]) if (c.arisco) this.soltar(c);
      return;
    }
    if (this.cartaCria.length === 3 && card === this.cartaCria[0]) {
      const [, pos, pid] = this.cartaCria;
      this.cartaCria = [];
      if (option !== 1 || this.criados.length + this.domas.length >= CRIADOS_MAX) return;
      const f = this.stone.fauna;
      const p = this.pisable(pos) ? pos : -1;
      if (p < 0) return;
      const k = f.add(SP_GARRON, this.junto(p), this.sim.tick, Math.max(1, SPECIES[SP_GARRON].hp >> 1));
      if (k < 0) return;
      this.criar(k, this.agenteDe(pid), -1, pid);
    }
  }

  // ---------------------------------------------------------------- amansar y criar

  /** Termina un día (o toda) la doma de `id`, hecha por el colono a. */
  domado(id: number, a: number): void {
    const n = this.domas.findIndex((d) => d.job === id);
    if (n < 0) return;
    const d = this.domas[n];
    d.job = -1;
    const f = this.stone.fauna;
    if (f.species[d.k] !== d.sp) {
      this.domas.splice(n, 1);
      this.marca[d.k] = 0;
      return;
    }
    const def = this.def(d.sp)!;
    if (def.domaDias > 1) {
      if (this.sim.stock.food < DOMA_COMIDA) {
        d.prox = this.sim.tick + TICKS_PER_DAY;
        return;
      }
      this.sim.stock.food -= DOMA_COMIDA;
      d.dias++;
      if (d.dias < def.domaDias) {
        this.sim.say(T.domaDia(this.nombre(a), d.dias, def.domaDias));
        d.prox = (Math.floor(this.sim.tick / TICKS_PER_DAY) + 1) * TICKS_PER_DAY + 300;
        return;
      }
    }
    this.domas.splice(n, 1);
    this.marca[d.k] = 0;
    let k = d.k;
    if (d.cria) {
      // La cría se aparta del grupo junto a su madre.
      k = f.add(d.sp, this.junto(f.pos[d.k]), this.sim.tick, Math.max(1, SPECIES[d.sp].hp >> 1));
      f.state[d.k] = Beast.Wander;
      if (k < 0) return;
    }
    this.criar(k, a, d.destino, this.sim.agents.nameId[a]);
  }

  /** La ranura k pasa a ser un criado de la persona pid (llevado por el colono a, si hay). */
  criar(k: number, a: number, destino: number, pid: number): CriadoVivo {
    this.activar();
    const f = this.stone.fauna;
    const sp = f.species[k];
    const def = this.def(sp)!;
    this.quitarCaza(k);
    const nm = this.sim.lengua?.fresh(0, "persona", this.rng.nextU32());
    const nombre = nm?.word ?? T.nombres[this.rng.int(T.nombres.length)];
    const glosa = nm?.gloss ?? "";
    const pos = f.pos[k];
    const casa = sp === SP_VELATRIZ && this.velario[0] >= 0 ? this.velario[0] : sp === SP_BRASILLA ? (destino >= 0 ? destino : pos) : this.corralDe(this.z(pos), pos);
    const dia = this.dia();
    const c: CriadoVivo = { ranura: k, sp, dueno: pid, nombre, uso: def.uso, arisco: false, madre: -1, desde: this.sim.tick, nace: f.born[k], casa, comio: dia, pago: dia, ladra: -1 };
    this.criados.push(c);
    this.marca[k] = 1;
    const quien = pid >= 0 ? this.persona(pid) : "La colonia";
    this.sim.say(T.criado(quien, deLa(sp), nombre, glosa));
    if (!(this.pr & (1 << sp))) {
      this.pr |= 1 << sp;
      this.hecho(sp, "primera", T.cronica.primera(deLa(sp), nombre), 2, pid);
      this.sim.addCard({ title: T.primera.title(deLa(sp)), text: T.primera.text(deLa(sp), nombre, T.uso[def.uso] ?? ""), options: [], gravity: "buena", source: `criatura:${SPECIES[sp].id}:criado`, ...(pid >= 0 ? { personId: pid } : {}) });
    } else this.hecho(sp, "criado", T.cronica.criado(quien, deLa(sp), nombre), 1, pid);
    // Quien lo amansó lo lleva a su casa.
    if (a >= 0 && this.dist(pos, casa) > 2) {
      const pf = pathfinderOf(this.sim);
      const p = pf?.path(this.sim.agents.pos[a], casa, 6000);
      if (p && p.length > 0) {
        this.st.extra.setPath(a, p, casa);
        this.sim.agents.activity[a] = Activity.Walking;
        this.lleva.push(k, a, this.sim.tick + TICKS_PER_DAY);
        this.sim.say(T.lleva(this.nombre(a), nombre, sp === SP_BRASILLA ? T.aGaleria : sp === SP_VELATRIZ ? T.aVelario : T.aCorral));
      }
    }
    this.calcular();
    return c;
  }

  /** El corral del nivel z (lo elige la colonia junto al fuego de ese nivel, o junto a `cerca`). */
  corralDe(z: number, cerca: number): number {
    for (let i = 0; i < this.corrales.length; i += 2) if (this.corrales[i] === z) return this.corrales[i + 1];
    const s = this.stone;
    let fuego = -1, bd = 1e9;
    for (const h of s.hearthPos) {
      const d = this.dist(h, cerca);
      if (d < bd) {
        bd = d;
        fuego = h;
      }
    }
    const centro = fuego >= 0 ? fuego : cerca;
    let elegido = centro;
    const m = this.sim.map;
    const cx = centro % this.W, cy = Math.floor(centro / this.W) % this.H;
    buscar: for (let r = 3; r <= 7; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !m.inBounds(cx + dx, cy + dy, z)) continue;
          const i = m.idx(cx + dx, cy + dy, z);
          if (m.tiles[i] !== Tile.Open || !this.pisable(i) || this.st.jobs.jobAt[i] >= 0) continue;
          elegido = i;
          break buscar;
        }
    if (!this.pisable(elegido)) elegido = cerca;
    this.corrales.push(z, elegido);
    this.sim.say(T.corral(faunaFantasticaOf(this.sim)?.donde(elegido) ?? ""));
    return elegido;
  }

  // ---------------------------------------------------------------- trabajos

  /** El cuidador terminó en la casa: comen, se ordeña y se junta la seda. */
  cuidado(id: number, target: number, a: number): void {
    for (let i = 0; i < this.jc.length; i += 2) if (this.jc[i + 1] === id) this.jc[i + 1] = -1;
    const dia = this.dia();
    const inv = this.invierno();
    let leche = 0;
    for (const c of this.criados) {
      if (c.casa !== target) continue;
      const d = this.def(c.sp)!;
      const pide = d.come > 0 && (!d.soloInvierno || inv);
      if (pide && dia - c.pago >= 2) {
        if (d.piedra ? this.sim.stock.stone >= d.come : this.sim.stock.food >= d.come) {
          if (d.piedra) this.sim.stock.stone -= d.come;
          else this.sim.stock.food -= d.come;
          c.pago = dia;
          c.comio = dia;
        }
      } else c.comio = dia;
      if (c.sp === SP_RISCON && !inv && !c.arisco && !this.joven(c.ranura) && leche < LECHE_MAX) leche++;
    }
    if (leche > 0) {
      this.sim.stock.food += leche;
      this.sim.say(T.leche(leche));
    }
    if (target === this.velario[0] && this.velario[1] > 0) {
      this.sumar("seda_velo", this.velario[1]);
      this.sim.say(T.seda(this.velario[1]));
      this.velario[1] = 0;
    }
    this.sim.people?.addThought(this.sim.agents.nameId[a], "termino_trabajo");
  }
  sumar(mat: string, n: number): void {
    this.materia.set(mat, (this.materia.get(mat) ?? 0) + n);
  }
  /** Saca materia (C5: la seda para la cuerda, la lana para el telar). Devuelve cuánto se sacó. */
  tomar(mat: string, n: number): number {
    const hay = this.materia.get(mat) ?? 0;
    const t = Math.min(hay, Math.max(0, n));
    if (t > 0) this.materia.set(mat, hay - t);
    return t;
  }

  /** ¿La casa pide al cuidador hoy? (alguien tiene hambre o hay leche o seda). */
  private pideCuidado(casa: number): boolean {
    const dia = this.dia();
    const inv = this.invierno();
    if (casa === this.velario[0] && this.velario[1] > 0) return true;
    for (const c of this.criados) {
      if (c.casa !== casa) continue;
      const d = this.def(c.sp)!;
      if (c.comio < dia && d.come > 0 && (!d.soloInvierno || inv)) return true;
      if (c.sp === SP_RISCON && !inv && !c.arisco && c.comio < dia) return true;
    }
    return false;
  }
  private trabajos(): void {
    const jobs = this.st.jobs;
    // La doma: el trabajo junto al animal quieto.
    for (const d of this.domas) {
      if (d.job >= 0 && (jobs.target[d.job] < 0 || jobs.kind[d.job] !== JOB_AMANSAR)) d.job = -1;
      if (d.job >= 0 || this.sim.tick < d.prox) continue;
      const p = this.stone.fauna.pos[d.k];
      if (jobs.jobAt[p] < 0) d.job = jobs.create(p, JOB_AMANSAR);
    }
    // El cuidado: uno por casa que lo pide.
    const casas: number[] = [];
    for (const c of this.criados) if (!casas.includes(c.casa)) casas.push(c.casa);
    if (this.velario[0] >= 0 && !casas.includes(this.velario[0])) casas.push(this.velario[0]);
    const quedan: number[] = [];
    for (let i = 0; i < this.jc.length; i += 2) {
      const id = this.jc[i + 1];
      if (id >= 0 && jobs.target[id] >= 0 && jobs.kind[id] === JOB_CUIDAR && casas.includes(this.jc[i])) quedan.push(this.jc[i], id);
      else this.cancelar(id, JOB_CUIDAR);
    }
    this.jc = quedan;
    for (const casa of casas) {
      let tiene = false;
      for (let i = 0; i < this.jc.length; i += 2) if (this.jc[i] === casa) tiene = true;
      if (tiene || !this.pideCuidado(casa) || !this.pisable(casa) || jobs.jobAt[casa] >= 0) continue;
      this.jc.push(casa, jobs.create(casa, JOB_CUIDAR));
    }
  }

  // ---------------------------------------------------------------- pasadas

  /** Lo que leen los ganchos: luces, guardianes y carga (de la pasada). */
  private calcular(): void {
    const f = this.stone.fauna;
    this.luces = [];
    this.guardias = [];
    this.cargaZ = 0;
    for (const c of this.criados) {
      if (c.arisco) continue;
      const p = f.pos[c.ranura];
      if (c.uso === "luz") this.luces.push(p);
      else if (c.uso === "guardian") this.guardias.push(p);
      else if (c.uso === "carga" && !this.joven(c.ranura) && this.z(p) < 31) this.cargaZ |= 1 << this.z(p);
    }
  }

  run(): void {
    if (!this.activa) return;
    const f = this.stone.fauna;
    const ag = this.sim.agents;
    const pasada = Math.floor(this.sim.tick / PERIOD); // del tick: guardar y seguir da lo mismo
    // Quien lo lleva: el animal va detrás.
    const ll: number[] = [];
    for (let i = 0; i < this.lleva.length; i += 3) {
      const k = this.lleva[i], a = this.lleva[i + 1], hasta = this.lleva[i + 2];
      const c = this.de(k);
      if (!c || this.sim.tick > hasta || ag.activity[a] === Activity.Dead || this.st.extra.pathGoal[a] !== c.casa) continue;
      const p = ag.pos[a];
      if (this.pisable(p)) f.pos[k] = p;
      if (this.dist(f.pos[k], c.casa) <= 1) continue;
      ll.push(k, a, hasta);
    }
    this.lleva = ll;
    // Los demás, cerca de su casa (uno de cada dos pasos).
    if (pasada % 2 === 0)
      for (const c of this.criados) {
        const k = c.ranura;
        if (!f.alive(k) || f.species[k] !== c.sp) continue;
        let siguiendo = false;
        for (let i = 0; i < this.lleva.length; i += 3) if (this.lleva[i] === k) siguiendo = true;
        if (siguiendo) continue;
        const i = f.pos[k];
        f.state[k] = Beast.Wander;
        if (!this.pisable(i)) {
          f.pos[k] = this.pisable(c.casa) ? c.casa : i;
          continue;
        }
        if (c.arisco) continue; // arisco: no se deja llevar, se queda donde está
        if (this.dist(i, c.casa) > 3) {
          const j = this.paso(i, c.casa);
          if (j >= 0) f.pos[k] = j;
          else if (this.dist(i, c.casa) > 1e8 || this.rng.int(100) < 5) {
            // Atascado (o en otro nivel): lo llevan a mano en la próxima vuelta del cuidador.
            if (this.pisable(c.casa)) f.pos[k] = c.casa;
          }
        } else if (this.rng.int(100) < 30) {
          const j = this.vecina(i, this.rng.int(4));
          if (j >= 0 && this.pisable(j) && this.dist(j, c.casa) <= 3) f.pos[k] = j;
        }
      }
    // La doma queda quieta.
    for (const d of this.domas) f.state[d.k] = Beast.Wander;
    if (pasada % 6 === 0) this.ladrar();
    this.calcular();
    if (pasada % 6 === 3) this.trabajos();
  }

  /** El guardián ve una fiera cerca: ladra (una vez por día) y la fiera se queda lejos de quien guarda. */
  private ladrar(): void {
    const f = this.stone.fauna;
    const dia = this.dia();
    for (const c of this.criados) {
      if (c.uso !== "guardian" || c.arisco || c.ladra === dia) continue;
      const p = f.pos[c.ranura];
      for (let k = 0; k < f.cap; k++) {
        const sp = f.species[k];
        if (sp === NO_SPECIES || this.marca[k] !== 0) continue;
        const def = SPECIES[sp];
        if (!(def.dangerous || def.aggro > 0) || this.dist(f.pos[k], p) > LADRA_R) continue;
        c.ladra = dia;
        this.sim.say(T.ladra(c.nombre, deLa(sp)));
        break;
      }
    }
  }

  /** La pasada del día: perdidos, viejos, ariscos, hambre, el velario, lo de la estación y las crías del corral. */
  diaria(): void {
    if (!this.activa) return;
    const f = this.stone.fauna;
    const sim = this.sim;
    const dia = this.dia();
    // Domas cuyo animal se fue.
    for (const d of [...this.domas])
      if (f.species[d.k] !== d.sp) {
        this.domas = this.domas.filter((x) => x !== d);
        this.cancelar(d.job, JOB_AMANSAR);
        if (this.marca[d.k] === 2) this.marca[d.k] = 0;
        sim.say(T.domaFalla(deLa(d.sp)));
      }
    for (const c of [...this.criados]) {
      const k = c.ranura;
      // Se perdió (otra cosa ocupó la ranura o el animal ya no está).
      if (f.species[k] !== c.sp || f.born[k] !== c.nace) {
        this.criados = this.criados.filter((x) => x !== c);
        if (this.marca[k] === 1 && f.species[k] !== c.sp) this.marca[k] = 0;
        continue;
      }
      const def = this.def(c.sp)!;
      // De viejo.
      const anios = Math.floor((sim.tick - c.nace) / TICKS_PER_YEAR);
      if (anios >= def.vida) {
        this.criados = this.criados.filter((x) => x !== c);
        this.marca[k] = 0;
        this.sinLleva(k);
        if (f.job[k] >= 0) this.cancelar(f.job[k], JOB_HUNT);
        f.remove(k);
        sim.say(T.viejo(c.nombre, deLa(c.sp), anios));
        this.hecho(c.sp, "viejo", T.cronica.viejo(c.nombre, deLa(c.sp), anios), 2, c.dueno);
        continue;
      }
      // Sin comer.
      const pide = def.come > 0 && (!def.soloInvierno || this.invierno());
      if (!pide) c.comio = dia;
      const hambre = dia - c.comio;
      if (hambre === HAMBRE_AVISO) sim.say(T.hambre(c.nombre));
      if (hambre >= HAMBRE_SE_VA) {
        sim.addCard({ title: T.seEscapa.title(c.nombre), text: T.seEscapa.text(c.nombre, deLa(c.sp)), options: [], gravity: "mala", cause: T.seEscapa.cause, source: `criatura:${SPECIES[c.sp].id}:escapo` });
        this.hecho(c.sp, "escapo", T.cronica.escapo(c.nombre));
        this.criados = this.criados.filter((x) => x !== c);
        this.marca[k] = 0;
        this.sinLleva(k);
        f.state[k] = Beast.Leave;
      }
    }
    this.ariscos();
    this.velarioDia();
    const d = dateOf(sim.tick);
    if (d.day === 1) this.estacion(d.season);
    this.calcular();
    this.trabajos();
  }

  /** Se olvidó "Amansar": los que lo piden se vuelven ariscos (carta); si vuelve, dejan de serlo. */
  private ariscos(): void {
    if (!this.sim.saber) return;
    const sabe = this.sim.saber.unlocked("amansar");
    let nuevos = 0;
    for (const c of this.criados) {
      const d = this.def(c.sp)!;
      if (d.saber !== "amansar") continue;
      if (!sabe && !c.arisco) {
        c.arisco = true;
        nuevos++;
      } else if (sabe && c.arisco) {
        c.arisco = false;
        this.sim.say(T.amansa);
      }
    }
    if (nuevos > 0 && this.cartaArisco < 0) {
      const n = this.criados.filter((c) => c.arisco).length;
      this.cartaArisco = this.sim.addCard({ title: T.arisco.title, text: T.arisco.text(n), options: [...T.arisco.options], gravity: "mala", cause: T.arisco.cause, source: "criatura:arisco" });
      this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, s: `${PREFIJO_CRIATURA}crianza:ariscos`, x: T.cronica.ariscos });
    }
  }

  /** El velario: las velatrices del nivel van quedándose (una por día) y tejen. */
  private velarioDia(): void {
    const pos = this.velario[0];
    if (pos < 0) return;
    const f = this.stone.fauna;
    const z = this.z(pos);
    let n = 0;
    for (const c of this.criados) if (c.sp === SP_VELATRIZ && c.casa === pos && !c.arisco) n++;
    if (n > 0 && this.sim.tick - this.velario[2] >= Math.floor((SEDA_DIAS * TICKS_PER_DAY) / n)) {
      this.velario[1] = Math.min(20, this.velario[1] + 1);
      this.velario[2] = this.sim.tick;
    }
    if (n >= VELARIO_MAX || this.criados.length + this.domas.length >= CRIADOS_MAX) return;
    for (let k = 0; k < f.cap; k++) {
      if (f.species[k] !== SP_VELATRIZ || this.marca[k] !== 0 || f.state[k] === Beast.Leave || this.z(f.pos[k]) !== z) continue;
      const c = this.criar(k, -1, pos, -1);
      this.sim.say(T.velario.llega(c.nombre));
      return;
    }
  }

  /** El primer día de cada estación: lo que dan (lana, musgo, gastrolitos) y las crías del corral en primavera. */
  private estacion(season: number): void {
    const f = this.stone.fauna;
    for (const c of this.criados) {
      const d = this.def(c.sp)!;
      if (!d.daEstacion || c.arisco || this.joven(c.ranura)) continue;
      this.sumar(d.daEstacion, 1);
    }
    if (season !== 0) return;
    // Dos adultos de la misma especie en el mismo corral: puede nacer una cría.
    for (const sp of [SP_RISCON, SP_GARRON, SP_BRAMADOR]) {
      const adultos = this.criados.filter((c) => c.sp === sp && !c.arisco && !this.joven(c.ranura));
      if (adultos.length < 2 || this.criados.length + this.domas.length >= CRIADOS_MAX) continue;
      if (this.rng.int(100) >= 50) continue;
      const madre = adultos[0];
      const k = f.add(sp, this.junto(f.pos[madre.ranura]), this.sim.tick, Math.max(1, SPECIES[sp].hp >> 1));
      if (k < 0) continue;
      const c = this.criar(k, -1, -1, madre.dueno);
      c.casa = madre.casa;
      this.sim.say(T.cria(madre.nombre, c.nombre));
      this.hecho(sp, "cria", T.cronica.cria(c.nombre), 1, madre.dueno);
    }
  }

  /** Al abatir una fiera: si era una garrona adulta y alguien sabe amansar, queda una cría (carta). */
  abatida(k: number, sp: number, a: number): void {
    if (sp !== SP_GARRON || this.joven(k) || this.cartaCria.length) return;
    if (this.sim.saber?.unlocked("amansar") !== true) return;
    if (this.criados.length + this.domas.length >= CRIADOS_MAX) return;
    this.activar();
    const pid = this.sim.agents.nameId[a];
    const card = this.sim.addCard({ title: T.criaGarron.title, text: T.criaGarron.text(this.nombre(a)), options: [...T.criaGarron.options], gravity: "neutra", cause: T.criaGarron.cause, personId: pid, source: "criatura:garron:cria" });
    this.cartaCria = [card, this.stone.fauna.pos[k], pid];
  }

  // ---------------------------------------------------------------- fase 9

  /** Los criados que pelean, como `Luchador` (criatura = ranura; la causa dice quién lo crió). */
  luchadores(ciudad: number): Luchador[] {
    if (ciudad > 0 || !this.activa) return [];
    const out: Luchador[] = [];
    for (const c of this.criados) {
      const d = this.def(c.sp)!;
      if (d.pelea <= 0 || c.arisco || this.joven(c.ranura)) continue;
      const a = this.agenteDe(c.dueno);
      out.push({ agente: a, persona: c.dueno, combate: d.pelea, arma: 0, armadura: 0, animo: 0, criatura: c.ranura, causa: `${c.nombre}, ${deLa(c.sp)} criado por ${this.persona(c.dueno)}` });
    }
    return out;
  }

  // ---------------------------------------------------------------- lo que se ve (para C6)

  /** La crianza de los animales del nivel z que se pueden criar o son criados (la tarjeta V1). */
  vistaAnimales(z: number): CrianzaAnimal[] {
    const f = this.stone.fauna;
    const out: CrianzaAnimal[] = [];
    for (let k = 0; k < f.cap; k++) {
      if (!f.alive(k) || !this.def(f.species[k]) || this.z(f.pos[k]) !== z) continue;
      const v = this.vinculos(k)[0];
      if (!v) continue;
      const t = this.tarjeta(k);
      out.push({ id: k, vinculo: v, ...(t ? { criado: { nombre: t.nombre, dueno: t.dueno, uso: t.uso, arisco: t.arisco, porque: t.porque } } : {}) });
    }
    return out;
  }

  /** Corrales, velario y criados del nivel z (casillas y ranuras). */
  vistaNivel(z: number): { corrales: number[]; velario: number; criados: number[] } {
    const corr: number[] = [];
    for (let i = 0; i < this.corrales.length; i += 2) if (this.corrales[i] === z) corr.push(this.corrales[i + 1]);
    const f = this.stone.fauna;
    return {
      corrales: corr,
      velario: this.velario[0] >= 0 && this.z(this.velario[0]) === z ? this.velario[0] : -1,
      criados: this.criados.filter((c) => this.z(f.pos[c.ranura]) === z).map((c) => c.ranura),
    };
  }

  /**
   * C2, vista en 3D: corrales, velario, criados (para el color de su cinta), domas en curso y "Armar velario" donde
   * está cada velatriz (si aún no hay velario) o brasilla criada del nivel z.
   */
  vistaMapa(z: number): CrianzaMapa {
    const f = this.stone.fauna;
    const m = this.sim.map;
    const dia = this.dia();
    const inv = this.invierno();
    const corrales: number[] = [];
    for (let i = 0; i < this.corrales.length; i += 2) corrales.push(m.xOf(this.corrales[i + 1]), m.yOf(this.corrales[i + 1]), this.corrales[i]);
    const v = this.velario[0];
    const criados = this.criados.map((c) => {
      const d = this.def(c.sp)!;
      const pide = d.come > 0 && (!d.soloInvierno || inv);
      return { ranura: c.ranura, sp: c.sp, persona: this.agenteDe(c.dueno) >= 0 ? c.dueno : -1, arisco: c.arisco, hambre: pide ? Math.max(0, dia - c.comio) : 0 };
    });
    const velarioAqui: CrianzaMapa["velarioAqui"] = [];
    if (v < 0)
      for (let k = 0; k < f.cap; k++) {
        const sp = f.species[k];
        if (!f.alive(k) || this.z(f.pos[k]) !== z || !(sp === SP_VELATRIZ ? this.marca[k] === 0 : sp === SP_BRASILLA && this.marca[k] === 1)) continue;
        const no = this.porQueNoVelario(f.pos[k]);
        velarioAqui.push({ ranura: k, puede: no === null, ...(no ? { porque: no } : {}) });
      }
    return {
      corrales,
      velario: v >= 0 ? [m.xOf(v), m.yOf(v), this.z(v), this.velario[1]] : [],
      criados,
      domas: this.domas.map((d) => ({ ranura: d.k, sp: d.sp, dias: d.dias, de: Math.max(1, this.def(d.sp)?.domaDias ?? 1) })),
      velarioAqui,
    };
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const d: CrianzaBlob = {
      f: CRIANZA_FORMAT,
      cr: this.criados.map((c) => [c.ranura, c.sp, c.dueno, USOS.indexOf(c.uso), c.arisco ? 1 : 0, c.madre, c.desde, c.nace, c.casa, c.comio, c.pago, c.ladra]),
      nm: this.criados.map((c) => c.nombre),
      co: this.corrales,
      ve: this.velario,
      dm: this.domas.map((x) => [x.k, x.sp, x.dias, x.job, x.prox, x.destino, x.cria ? 1 : 0]),
      ll: this.lleva,
      jc: this.jc,
      ma: [...this.materia.entries()],
      pr: this.pr,
      ca: this.cartaArisco,
      cg: this.cartaCria,
    };
    return new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
  }
  restore(d: CrianzaBlob): void {
    const cap = this.marca.length;
    this.criados = [];
    d.cr.forEach((r, n) => {
      if (r[0] < 0 || r[0] >= cap) return;
      this.criados.push({ ranura: r[0], sp: r[1], dueno: r[2], uso: USOS[r[3]] ?? "ninguno", arisco: r[4] === 1, madre: r[5], desde: r[6], nace: r[7], casa: r[8], comio: r[9], pago: r[10], ladra: r[11], nombre: d.nm[n] });
    });
    this.domas = d.dm.filter((x) => x[0] >= 0 && x[0] < cap).map((x) => ({ k: x[0], sp: x[1], dias: x[2], job: x[3], prox: x[4], destino: x[5], cria: x[6] === 1 }));
    this.marca.fill(0);
    for (const c of this.criados) this.marca[c.ranura] = 1;
    for (const x of this.domas) this.marca[x.k] = 2;
    this.corrales = d.co;
    this.velario = d.ve;
    this.lleva = d.ll;
    this.jc = d.jc;
    this.materia = new Map(d.ma);
    this.pr = d.pr;
    this.cartaArisco = d.ca;
    this.cartaCria = d.cg.length === 3 ? d.cg : [];
    this.calcular();
  }
}

const modulos = new WeakMap<Sim, Crianza>();

/** La crianza de la partida (undefined antes de instalarla o sin la Edad de Piedra). */
export function crianzaOf(sim: Sim): Crianza | undefined {
  return modulos.get(sim);
}

/**
 * Instala la crianza (al final de registerSystems, después de la fauna fantástica y del estado vivo). Corre con o sin
 * mundo (el garrón existe en todas partes), pero no hace nada ni se guarda hasta el primer criado.
 */
export function installCrianza(sim: Sim, st: SystemsState): Crianza | null {
  const blob = sim.restoreBlobs?.[CRIANZA_BLOB];
  if (blob) delete sim.restoreBlobs![CRIANZA_BLOB];
  const stone = stoneAgeOf(sim);
  const sys = stoneAgeSystemOf(sim);
  if (!stone || !sys) return null;
  const cr = new Crianza(sim, st, stone);
  const d = blob ? parseCrianzaBlob(blob) : null;
  if (d) {
    cr.activar();
    cr.restore(d);
  }
  modulos.set(sim, cr);
  // Los ganchos de stoneage.ts y de la fauna fantástica (sin criados, todos dan false: nada cambia).
  sys.criadoHook = (k) => cr.criado(k);
  sys.luzVivaHook = (i) => cr.luzViva(i);
  sys.guardaHook = (i) => cr.guarda(i);
  sys.cargaHook = (a) => cr.carga(a);
  const prev = sys.abatidaHook;
  sys.abatidaHook = (k, sp, a) => {
    prev?.(k, sp, a);
    cr.abatida(k, sp, a);
  };
  const ff = faunaFantasticaOf(sim);
  if (ff) {
    ff.criadoHook = (k) => cr.criado(k);
    ff.luzVivaHook = (i) => cr.luzViva(i);
    ff.guardaHook = (i) => cr.guarda(i);
  }
  ganchosDe(sim).luchadores.push({ extra: (c) => cr.luchadores(c) });
  st.jobs.custom[JOB_AMANSAR] = { ticks: AMANSAR_TICKS, complete: (id, _t, a) => cr.domado(id, a), label: (w) => (w ? "Amansando un animal" : "Yendo a amansar") };
  st.jobs.custom[JOB_CUIDAR] = { ticks: CUIDAR_TICKS, complete: (id, t, a) => cr.cuidado(id, t, a), label: (w) => (w ? "Cuidando a los criados" : "Yendo al corral") };
  sim.onCommand("criatura", (_s, c: Command) => {
    if (c.type === "criatura") cr.orden(c);
  });
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") cr.elegir(c.card, c.option);
  });
  sim.addSystem({ name: "crianza", period: PERIOD, offset: OFFSET, run: () => cr.run() });
  sim.addSystem({ name: "crianza-dia", period: TICKS_PER_DAY, offset: DIA_OFFSET, run: () => cr.diaria() });
  return cr;
}
