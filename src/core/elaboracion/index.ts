/**
 * Fase 6g, tramo 1: "Hecho a mano", herramientas y recipientes (cimiento 21; "Elaboración" y fichas G1–G13 en
 * docs/diseno.md; decisión del 2026-12-19 en docs/decisiones.md).
 *
 * - PIEZAS: cada herramienta (pico, lanza, azada, hoz, percutor, arpón, cesto) es una pieza con forma, material, grado,
 *   desgaste, autor, año y los seis puntos de mano que la hicieron (así la tarjeta dice sus dos causas y la que restó
 *   sin mentir: `calidad.ts`). Están en la mano de alguien (`mano[a]`) o en la REPISA (holder = -1). Son pocas (una por
 *   trabajador y repuesto): arreglos tipados que crecen, sin objetos por pieza.
 * - LA MANO: al tomar un trabajo (el gancho de velocidad de stoneage.ts), quien necesita la herramienta de su oficio la
 *   cambia en la repisa si la suya es de otro oficio (sin caminar: como hoy). Trabajando la gasta; en "por romperse"
 *   avisa y la colonia la ata de nuevo (dos veces como mucho); rota, deja resto y se repone.
 * - LA RESERVA (S2): una herramienta por trabajador de cada oficio que la usa (el último oficio con herramienta de cada
 *   adulto) más una cada cinco, con el ajuste de tres niveles. La talla el que tiene artesanía junto al fuego o en el
 *   rincón de tallado (JOB_CARVE de stoneage.ts), lo que más falta primero, con la piedra que escoge sola (G1, G13).
 * - LAS VASIJAS (G6): pilas por grado (no piezas), hechas en tandas de 3 en la FOSA de cocción (JOB_COCER) por quien
 *   tenga artesanía, cuando la despensa las pide (lo crudo ÷ 25, la capacidad de la 6e). Se rompen (vista.ts) y dejan
 *   tiestos; molidos, los tiestos son chamota (material escogido).
 * - Objetos de casilla (vista.ts): repisa (n = nivel de 0 a 4), fosa (n = 1 si humea), tiestos (n = cuántos).
 *
 * Determinismo: azar de sim.stream("elaboracion"); colonos y piezas en orden de índice; enteros. Estado en el bloque
 * "elaboracion" (JSON, ELAB_FORMAT). Una partida vieja sin bloque migra `toolDur` y `tools` de la piedra (regla 17).
 * Costo: nada por tick salvo el gancho de velocidad (O(piezas en la repisa) al cambiar de herramienta); la reserva se
 * recalcula en la pasada de cada ELAB_PERIOD ticks.
 */
import { Activity, Tier } from "../agents";
import { Mark, Tile } from "../map";
import type { Command, Sim } from "../sim";
import type { SystemsState } from "../systems/state";
import { HechoTipo } from "../cronica/api";
import { TICKS_PER_DAY, dateOf } from "../calendar";
import { cancelJob } from "../systems/jobs";
import { stoneAgeOf, stoneAgeSystemOf } from "../systems/stoneage";
import { obrasOf } from "../systems/obras";
import { huertosOf } from "../systems/huertos";
import { vistaOf, VASIJA_CAP, VASIJAS_MAX, OBJ_VASIJAS, OBJ_FOSA, OBJ_REPISA, OBJ_TIESTOS, type Objeto } from "../systems/vista";
import { TallerTipo } from "../../content/obras";
import {
  JOB_CARVE, JOB_COCER, JOB_COSECHAR, JOB_ESCARDAR, JOB_FISH, JOB_FORAGE, JOB_HUNT, JOB_SEMBRAR, JOB_POZO, JOB_ACEQUIA,
} from "../systems/worktypes";
import { SKILL_ARTESANIA as ARTESANIA } from "../systems/worktypes";
import { TOOL_DURABILITY, TOOL_SPEED_PCT, TOOL_STONE } from "../systems/tuning";
import {
  ELAB, FORMAS, Forma, GRADOS, Grado, HERR_PUNTOS, MATERIALES, MAT_ARCILLA, MAT_BARRO, MAT_CHAMOTA, MAT_FIBRA, MAT_HUESO,
  MAT_PIEDRA, NUM_FORMAS, NUM_PTS, PTS_ANIMO, PTS_HERR, PTS_LUGAR, PTS_MAT, PTS_NIVEL, PTS_SUERTE, SIN_HERR, Tinte,
  gradoDe, nombrePieza, tramoDe,
} from "../../content/formas";
import { gradoDe6, porque, puntosAnimo, suerte, type CausaCtx } from "./calidad";

export const ELAB_BLOB = "elaboracion";
export const ELAB_FORMAT = 1;
/** Cada cuánto corre la pasada (reserva, trabajos de tallar y cocer, avisos). */
export const ELAB_PERIOD = 100;
/** Una piedra escogida es rara en este lugar si la colonia cavó menos de esto (G13). */
export const RARA_MIN = 20;
/** Ticks de una tanda de 3 vasijas en la fosa. */
export const COCER_TICKS = 300;
export const TANDA = 3;
/** Tandas de barro por casilla de arcilla cavada. */
export const TANDAS_POR_ARCILLA = 2;
/** Ticks que humea la fosa después de una tanda. */
const FOSA_HUMO = TICKS_PER_DAY / 2;
/** Atar de nuevo: vuelve al 85 % del máximo y el máximo baja al 90 %; como mucho dos veces (G2). */
const ATAR_VUELVE = 85, ATAR_MAX = 90, ATAR_VECES = 2;
/** Tramos de desgaste: lo que queda (%) desde donde empieza cada uno (nuevo, usado, gastado, por romperse). */
const TRAMO_DESDE = [75, 40, 15];
/** Días bajo la mitad de la reserva antes del aviso, y días con la repisa sin picos para el hecho de la crónica. */
const FALTA_DIAS = 3, VACIA_DIAS = 10;
/**
 * Arreglo de la batería lenta tras la 6g (decisiones 2026-12-19, "La 6g y la comida"): con menos piedra que esto (más
 * la de la pieza) solo se talla la primera de cada oficio; las demás esperan a que sobre (la piedra es también la de
 * los bancales y la hoguera, y en la selva casi no hay).
 */
export const PIEDRA_PISO = 6;

const FL_PULIDA = 1, FL_ATAR = 2, FL_AVISADA = 4, FL_EXPEDICION = 8, FL_AJENA = 16, FL_LIBRE = 128;
const H_FINA = 1, H_MAESTRO = 2;

/** Reserva: familias con ajuste (0 herramientas, 1 vasijas) y niveles (0 poco, 1 justo, 2 de sobra). */
export const FAM_HERR = 0, FAM_VASIJAS = 1;

/** La forma que pide un trabajo (-1 si ninguna). La lanza, el arpón y el cesto solo si se sabe usarlos. */
export function formaDeTrabajo(kind: number): number {
  switch (kind) {
    case Mark.Dig:
    case Mark.Stair:
    case JOB_POZO:
    case JOB_ACEQUIA:
      return Forma.Pico;
    case JOB_HUNT:
      return Forma.Lanza;
    case JOB_SEMBRAR:
    case JOB_ESCARDAR:
      return Forma.Azada;
    case JOB_COSECHAR:
      return Forma.Hoz;
    case JOB_CARVE:
      return Forma.Percutor;
    case JOB_FISH:
      return Forma.Arpon;
    case JOB_FORAGE:
      return Forma.Cesto;
  }
  return -1;
}

/** Lo que se ve de la herramienta en la mano (A_GEAR, sin la mano): tinte, brillo, tramo y atada. */
export interface GearVista {
  forma: number;
  tinte: number;
  /** 0 nada, 1 fino, 2 de maestro, 3 obra. */
  brillo: number;
  tramo: number;
  atada: boolean;
  pulida: boolean;
}

/** La tarjeta de una pieza (ficha y mano). */
export interface PiezaVista {
  /** "Pico de cuarcita · bueno • · usado". */
  l1: string;
  /** La línea del porqué. */
  porque: string;
  /** "Hecho por Orla, año 3" / "De las que trajo la expedición". */
  hecho: string;
  /** "Lleva: pico de cuarcita, bueno, de Orla (usado)". */
  lleva: string;
  /** Lo que le queda (%) y su tramo (0..3), para la barra de cuatro tramos. */
  pct: number;
  tramo: number;
  atadas: number;
  grado: number;
}

/** Tarjeta de un objeto de la elaboración (repisa, fosa, tiestos, vasijas), con el chip de la reserva si tiene. */
export interface ElabTarjeta {
  titulo: string;
  lineas: string[];
  /** Línea en amarillo (aviso), o "". */
  aviso: string;
  /** Familia de la reserva y su nivel (0..2), si se ajusta aquí. */
  reserva?: { fam: number; nivel: number; porque: string };
  /** La mejor pieza (su porqué). */
  mejor?: string;
}

interface SavedElab {
  v: number;
  /** Piezas: [forma, mat, grado, flags, dur, max, atadas, autor, tick, holder, herrG, p0..p5] por pieza viva. */
  p: number[][];
  oficio: number[];
  /** Formas que usó cada colono hoy y ayer (bits); faltan en bloques de la primera versión de esta fase. */
  usa?: number[];
  demanda?: number[];
  usado: number[];
  vasijas: number[];
  /** Lote de cada grado de vasija: [p0..p5, autor, tick, mat] o []. */
  lotes: number[][];
  tiestos: number;
  nivel: number[];
  hitos: number;
  faltaDias: number;
  vaciaDias: number;
  vaciaDicha: number;
  rarasDichas: number;
  fosaHasta: number;
  diaAviso: number;
}

const modules = new WeakMap<Sim, Elaboracion>();

/** La elaboración de una Sim (undefined sin registerSystems). */
export function elaboracionOf(sim: Sim): Elaboracion | undefined {
  return modules.get(sim);
}

const firstName = (sim: Sim, pid: number) => (pid >= 0 ? (sim.names[pid] ?? "alguien").split(" ")[0] : "alguien");

export class Elaboracion {
  // ---------------------------------------------------------------- piezas (SoA)
  cap = 0;
  /** Ranuras usadas como máximo + 1. */
  n = 0;
  forma = new Uint8Array(0);
  mat = new Uint8Array(0);
  grado = new Uint8Array(0);
  flags = new Uint8Array(0);
  atadas = new Uint8Array(0);
  dur = new Uint16Array(0);
  max = new Uint16Array(0);
  autor = new Int32Array(0);
  tick = new Int32Array(0);
  /** Colono que la lleva, o -1 en la repisa. */
  holder = new Int32Array(0);
  /** Grado del percutor con que se talló (-1 sin percutor). */
  herrG = new Int8Array(0);
  pts = new Int8Array(0);
  /** Por colono: pieza en la mano (-1) y último oficio con herramienta (forma + 1; 0 = ninguno). */
  mano = new Int32Array(0);
  oficio = new Uint8Array(0);
  /** Tallas y atados terminados (sin guardar: solo se compara dentro de un mismo trabajo). */
  hechas = 0;
  /** Por colono: formas usadas hoy (bits 0..7) y ayer (bits 8..15). La reserva cuenta a quien usó cada forma. */
  usa = new Uint16Array(0);
  /** Media de quienes usan cada forma por día, en dieciseisavos (sube de golpe con el día de más uso y baja 1/24 por día). */
  demanda = new Int32Array(NUM_FORMAS);
  /** Piedra y arcilla usadas por material del mapa (lo que queda a mano es lo cavado menos esto). */
  usado = new Int32Array(64);
  /** Vasijas por grado, y el lote (puntos, autor, tick, material) del que salió la última de cada grado. */
  vasijas = [0, 0, 0, 0, 0, 0];
  lotes: number[][] = [[], [], [], [], [], []];
  tiestos = 0;
  /** Nivel de la reserva por familia (0 poco, 1 lo justo, 2 de sobra). */
  nivel = [1, 1];
  hitos = 0;
  faltaDias = 0;
  vaciaDias = 0;
  vaciaDicha = -1;
  rarasDichas = 0;
  fosaHasta = -1;
  diaAviso = -1;
  /** Sube cuando cambia algo que la pantalla muestra. */
  version = 0;
  private rngE: ReturnType<Sim["stream"]> | null = null;

  constructor(
    private readonly sim: Sim,
    private readonly st: SystemsState,
  ) {}

  private rng(): ReturnType<Sim["stream"]> {
    return (this.rngE ??= this.sim.stream("elaboracion"));
  }

  // ---------------------------------------------------------------- arreglos

  private grow(min: number): void {
    if (this.cap >= min) return;
    const cap = Math.max(64, this.cap * 2, min);
    const g8 = (a: Uint8Array) => { const b = new Uint8Array(cap); b.set(a); return b; };
    const g16 = (a: Uint16Array) => { const b = new Uint16Array(cap); b.set(a); return b; };
    const g32 = (a: Int32Array, fill = 0) => { const b = new Int32Array(cap).fill(fill); b.set(a); return b; };
    this.forma = g8(this.forma);
    this.mat = g8(this.mat);
    this.grado = g8(this.grado);
    const fl = new Uint8Array(cap).fill(FL_LIBRE);
    fl.set(this.flags);
    this.flags = fl;
    this.atadas = g8(this.atadas);
    this.dur = g16(this.dur);
    this.max = g16(this.max);
    this.autor = g32(this.autor, -1);
    this.tick = g32(this.tick);
    this.holder = g32(this.holder, -1);
    const hg = new Int8Array(cap).fill(-1);
    hg.set(this.herrG);
    this.herrG = hg;
    const p = new Int8Array(cap * NUM_PTS);
    p.set(this.pts);
    this.pts = p;
    this.cap = cap;
  }

  ensureAgents(n: number): void {
    if (this.mano.length >= n) return;
    const m = new Int32Array(n).fill(-1);
    m.set(this.mano);
    this.mano = m;
    const o = new Uint8Array(n);
    o.set(this.oficio);
    this.oficio = o;
    const u = new Uint16Array(n);
    u.set(this.usa);
    this.usa = u;
  }

  /** Una pieza nueva (en la repisa). */
  private nueva(f: number, mat: number, g: number, pts: ArrayLike<number> | null, autor: number, flags: number, herrG: number): number {
    let k = -1;
    for (let i = 0; i < this.n; i++) if (this.flags[i] & FL_LIBRE) { k = i; break; }
    if (k < 0) {
      this.grow(this.n + 1);
      k = this.n++;
    }
    this.forma[k] = f;
    this.mat[k] = mat;
    this.grado[k] = g;
    this.flags[k] = flags & ~FL_LIBRE;
    this.atadas[k] = 0;
    const m = this.durMax(f, mat, g, (flags & FL_PULIDA) !== 0);
    this.max[k] = m;
    this.dur[k] = m;
    this.autor[k] = autor;
    this.tick[k] = this.sim.tick;
    this.holder[k] = -1;
    this.herrG[k] = herrG;
    for (let j = 0; j < NUM_PTS; j++) this.pts[k * NUM_PTS + j] = pts ? pts[j] : 0;
    this.version++;
    return k;
  }

  /** Pone en la mano de `a` una pieza (pruebas, demos y partidas armadas). Devuelve su índice. */
  dar(a: number, f: number, mat = f === Forma.Arpon ? MAT_HUESO : MAT_PIEDRA, g: number = Grado.Comun, flags = FL_EXPEDICION): number {
    this.ensureAgents(this.sim.agents.capacity);
    const old = this.mano[a];
    if (old >= 0) this.holder[old] = -1;
    const k = this.nueva(f, mat, g, null, -1, flags, -1);
    this.holder[k] = a;
    this.mano[a] = k;
    return k;
  }

  /** Sin ninguna herramienta (pruebas y partidas armadas): la colonia talla las que pide la reserva. */
  vaciar(): void {
    for (let k = 0; k < this.n; k++) this.flags[k] = FL_LIBRE;
    this.n = 0;
    this.mano.fill(-1);
    this.version++;
  }

  /** Pierde la pieza que lleva `a` (el arpón que se llevó un pez grande). */
  perder(a: number): void {
    const k = this.piezaDe(a);
    if (k >= 0) this.quitar(k);
  }

  private quitar(k: number): void {
    const a = this.holder[k];
    if (a >= 0 && a < this.mano.length && this.mano[a] === k) this.mano[a] = -1;
    this.flags[k] = FL_LIBRE;
    this.holder[k] = -1;
    while (this.n > 0 && this.flags[this.n - 1] & FL_LIBRE) this.n--;
    this.version++;
  }

  /** Duración de una pieza nueva: la de siempre × grado × material × pulida (×1,5, G12). */
  durMax(f: number, mat: number, g: number, pulida: boolean): number {
    // La azada y la hoz cortan tierra y tallo, no roca: duran el doble (si no, el granjero que trabaja todo el día la
    // rompería en tres días). El cesto, la mitad (la fibra se deshace).
    const base = f === Forma.Cesto ? TOOL_DURABILITY / 2 : f === Forma.Azada || f === Forma.Hoz ? TOOL_DURABILITY * 2 : TOOL_DURABILITY;
    let d = Math.floor((base * GRADOS[g].dura * (MATERIALES[mat]?.dura ?? 100)) / 10000);
    if (pulida) d = Math.floor((d * 3) / 2);
    return Math.max(1, Math.min(65535, d));
  }

  vivas(): number {
    let c = 0;
    for (let k = 0; k < this.n; k++) if (!(this.flags[k] & FL_LIBRE)) c++;
    return c;
  }

  /** Tramo de desgaste (0 nuevo, 1 usado, 2 gastado, 3 por romperse). */
  tramo(k: number): number {
    const pct = Math.floor((this.dur[k] * 100) / Math.max(1, this.max[k]));
    return pct > TRAMO_DESDE[0] ? 0 : pct > TRAMO_DESDE[1] ? 1 : pct > TRAMO_DESDE[2] ? 2 : 3;
  }

  /** ¿La pieza ya no tiene arreglo y cuenta como faltante (por romperse y atada dos veces, o sin quien la ate)? */
  private condenada(k: number): boolean {
    return this.tramo(k) === 3 && (this.atadas[k] >= ATAR_VECES || !this.sabeReparar(k));
  }

  private sabeReparar(k: number): boolean {
    if (this.flags[k] & FL_AJENA) return false;
    const key = FORMAS[this.forma[k]]?.clave ?? "tallar";
    return this.sim.saber?.unlocked(key) ?? true;
  }

  // ---------------------------------------------------------------- la mano

  /** La pieza que lleva el colono `a` (-1). */
  piezaDe(a: number): number {
    return a >= 0 && a < this.mano.length ? this.mano[a] : -1;
  }

  /** ¿Lleva una herramienta de la forma `f` que no está por romperse? */
  lleva(a: number, f: number): boolean {
    const k = this.piezaDe(a);
    return k >= 0 && this.forma[k] === f && this.tramo(k) < 3;
  }

  /** ¿La lleva, aunque esté por romperse? */
  tiene(a: number, f: number): boolean {
    const k = this.piezaDe(a);
    return k >= 0 && this.forma[k] === f;
  }

  /** Lo que se ve de su herramienta (null si no lleva). */
  gear(a: number): GearVista | null {
    const k = this.piezaDe(a);
    if (k < 0) return null;
    const g = this.grado[k];
    const pulida = (this.flags[k] & FL_PULIDA) !== 0;
    return {
      forma: this.forma[k],
      tinte: pulida ? Tinte.Pulida : MATERIALES[this.mat[k]]?.tinte ?? Tinte.Ninguno,
      brillo: g === Grado.Fino ? 1 : g === Grado.Maestro ? 2 : g === Grado.Obra ? 3 : 0,
      tramo: this.tramo(k),
      atada: this.atadas[k] > 0,
      pulida,
    };
  }

  /**
   * El gancho de velocidad (stoneage.ts → refreshSpeed): el colono `a` va a trabajar en un trabajo de tipo `kind`.
   * Toma la herramienta de su oficio de la repisa si la suya es de otro; trabajando la gasta. Devuelve la velocidad.
   */
  speed(a: number, kind: number, v: number): number {
    const f = formaDeTrabajo(kind);
    if (f < 0) return v;
    const sim = this.sim;
    const ag = sim.agents;
    this.ensureAgents(ag.capacity);
    if (f === Forma.Arpon && sim.saber && !sim.saber.unlocked("arpon")) return v;
    if (ag.tier[a] === Tier.Detailed) {
      this.oficio[a] = f + 1;
      this.usa[a] |= 1 << f;
    }
    let k = this.mano[a];
    if (k < 0 || this.forma[k] !== f) {
      const r = this.mejorEnRepisa(f);
      if (r >= 0) {
        if (k >= 0) this.holder[k] = -1;
        this.holder[r] = a;
        this.mano[a] = r;
        k = r;
        this.version++;
      } else if (k >= 0 && this.forma[k] !== f) {
        // No hay de la suya: deja igual la de otro oficio en la repisa (si no, se la guardaba mientras otro la buscaba:
        // la azada de quien se fue a cavar dejaba al que siembra sin ella, y el bancal al 75 %).
        this.holder[k] = -1;
        this.mano[a] = -1;
        this.version++;
        k = -1;
      }
    }
    if (k < 0) return v;
    if (ag.activity[a] === Activity.Working) this.gastar(k, a);
    if (this.mano[a] !== k) return v; // se rompió
    const uso = GRADOS[this.grado[k]].uso;
    switch (f) {
      case Forma.Pico:
      case Forma.Lanza:
        return Math.round((v * (100 + TOOL_SPEED_PCT + uso)) / 100);
      case Forma.Hoz:
        return Math.round((v * (120 + uso)) / 100);
      case Forma.Azada:
      case Forma.Cesto:
        return Math.round((v * (100 + uso)) / 100);
    }
    return v;
  }

  /** La mejor de la forma `f` en la repisa: mejor grado, después la más entera; empates por índice. -1 si no hay. */
  private mejorEnRepisa(f: number): number {
    let best = -1;
    for (let k = 0; k < this.n; k++) {
      if (this.flags[k] & FL_LIBRE || this.holder[k] >= 0 || this.forma[k] !== f) continue;
      if (best < 0 || this.grado[k] > this.grado[best] || (this.grado[k] === this.grado[best] && this.dur[k] > this.dur[best])) best = k;
    }
    return best;
  }

  /** Una pasada de trabajo con la pieza `k`: baja el desgaste, avisa en "por romperse" y se rompe al llegar a 0. */
  private gastar(k: number, a: number): void {
    const antes = this.tramo(k);
    if (this.dur[k] > 0) this.dur[k]--;
    const sim = this.sim;
    if (this.dur[k] === 0) {
      this.romper(k, a);
      return;
    }
    const t = this.tramo(k);
    if (t !== antes) this.version++;
    if (t === 3 && !(this.flags[k] & FL_AVISADA)) {
      this.flags[k] |= FL_AVISADA;
      const repara = this.atadas[k] < ATAR_VECES && this.sabeReparar(k);
      if (repara) this.flags[k] |= FL_ATAR;
      sim.say(ELAB.porRomperse(`${FORMAS[this.forma[k]].art} ${FORMAS[this.forma[k]].nombre}`, firstName(sim, sim.agents.nameId[a]), repara));
    }
  }

  private romper(k: number, a: number): void {
    const sim = this.sim;
    const fd = FORMAS[this.forma[k]];
    const who = a >= 0 ? firstName(sim, sim.agents.nameId[a]) : "alguien";
    sim.say(ELAB.rota(`${fd.art} ${fd.nombre}`, who));
    if (this.grado[k] >= Grado.Maestro)
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: this.autor[k] >= 0 ? this.autor[k] : undefined, s: `pieza:rota:${fd.id}`, x: ELAB.cronicaRotaMaestro(this.autor[k] >= 0 ? (sim.names[this.autor[k]] ?? "alguien") : "alguien", nombrePieza(this.forma[k], this.mat[k], (this.flags[k] & FL_PULIDA) !== 0)) });
    // Resto (G2): la piedra vuelve como lascas al rincón y la fibra se deshace (nada que contar en el tramo 1).
    this.quitar(k);
  }

  // ---------------------------------------------------------------- reserva

  /**
   * Trabajadores por forma: la media de los últimos días (en dieciseisavos, `demanda`) de cuántos adultos N0 la usaron
   * cada día. La media evita que un día de mucho cavar deje la repisa llena de picos para siempre. El percutor pide
   * como mucho dos (lo comparten los que tallan).
   */
  trabajadores(out: Int32Array = new Int32Array(NUM_FORMAS)): Int32Array {
    for (let f = 0; f < NUM_FORMAS; f++) out[f] = f < Forma.Vasija ? Math.ceil((this.demanda[f] - 6) / 16) : 0;
    for (let f = 0; f < NUM_FORMAS; f++) if (out[f] < 0) out[f] = 0;
    if (out[Forma.Percutor] > 2) out[Forma.Percutor] = 2;
    return out;
  }

  /** Cuántos adultos N0 vivos usaron cada forma hoy (bits de `usa`); lo junta `dia()` en la media. */
  private usaronHoy(out: Int32Array): Int32Array {
    out.fill(0);
    const ag = this.sim.agents;
    const pp = this.sim.people;
    for (let a = 0; a < ag.count && a < this.usa.length; a++) {
      const u = this.usa[a] & 0xff;
      if (!u || ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      if (pp?.lifeStage && pp.lifeStage(ag.nameId[a]) === 0) continue;
      for (let f = 0; f < Forma.Vasija; f++) if (u & (1 << f)) out[f]++;
    }
    return out;
  }
  private readonly otrosTmp = new Int32Array(NUM_FORMAS);

  /** Cuántas pide la repisa de cada forma (regla 13 y G3): una por trabajador, más una cada cinco, con el nivel. */
  reserva(out: Int32Array = new Int32Array(NUM_FORMAS)): Int32Array {
    const w = this.trabajadores(out);
    let total = 0;
    let top = -1;
    for (let f = 0; f < Forma.Vasija; f++) {
      total += w[f];
      if (w[f] > 0 && (top < 0 || w[f] > w[top])) top = f;
    }
    const lvl = this.nivel[FAM_HERR];
    if (lvl === 2) for (let f = 0; f < Forma.Vasija; f++) w[f] = Math.ceil((w[f] * 3) / 2);
    if (lvl >= 1 && top >= 0) w[top] += Math.ceil(total / 5);
    return w;
  }

  /** Cuántas hay de cada forma (en manos y en la repisa), sin contar las que ya no tienen arreglo. */
  cuenta(out: Int32Array = new Int32Array(NUM_FORMAS), soloRepisa = false): Int32Array {
    out.fill(0);
    for (let k = 0; k < this.n; k++) {
      if (this.flags[k] & FL_LIBRE || this.condenada(k)) continue;
      if (soloRepisa && this.holder[k] >= 0) continue;
      out[this.forma[k]]++;
    }
    return out;
  }

  private readonly rTmp = new Int32Array(NUM_FORMAS);
  private readonly cTmp = new Int32Array(NUM_FORMAS);

  /** La forma que más falta y tiene con qué hacerse (-1 si no falta nada o no hay material). */
  private aHacer(): number {
    const r = this.reserva(this.rTmp);
    const c = this.cuenta(this.cTmp);
    let best = -1, bestFalta = 0;
    // Si algún bancal dice "le falta azada" (G4: crece al 75 %), la azada va primero: la colonia lee la tarjeta.
    if (r[Forma.Azada] > c[Forma.Azada] && this.hayMaterial(Forma.Azada) && huertosOf(this.sim)?.bancales.some((b) => !b.azada && !b.fallow)) return Forma.Azada;
    // Con poca piedra, solo la primera de cada oficio (las de piedra; el cesto y el arpón no la gastan casi).
    const poca = this.sim.stock.stone < TOOL_STONE + PIEDRA_PISO;
    for (let f = 0; f < Forma.Vasija; f++) {
      const falta = r[f] - c[f];
      if (poca && c[f] > 0 && f !== Forma.Cesto && f !== Forma.Arpon) continue;
      if (falta > bestFalta && this.hayMaterial(f)) {
        best = f;
        bestFalta = falta;
      }
    }
    return best;
  }

  private hayMaterial(f: number): boolean {
    const sim = this.sim;
    const sa = stoneAgeOf(sim);
    const stone = sim.stock.stone, bone = sa?.bone ?? 0, fuel = sa?.fuel ?? 0;
    if (f === Forma.Cesto) return fuel >= 1 && (sim.saber?.unlocked("tallar") ?? true);
    if (f === Forma.Arpon) return bone >= 2 || (bone >= 1 && stone >= 1);
    return stone >= TOOL_STONE || (stone >= 1 && bone >= 1);
  }

  /** ¿Hay algo que atar de nuevo? */
  private porAtar(): number {
    for (let k = 0; k < this.n; k++) if (!(this.flags[k] & FL_LIBRE) && this.flags[k] & FL_ATAR) return k;
    return -1;
  }

  /** Lo pregunta stoneage.ts (quiereTallar y la pasada de las hogueras): ¿hay algo que tallar o atar? */
  quiereTallar(): boolean {
    if (!(this.sim.saber?.unlocked("tallar") ?? true)) return false;
    return this.porAtar() >= 0 || this.aHacer() >= 0;
  }

  // ---------------------------------------------------------------- tallar (G1, G2, G12, G13)

  /** La piedra que escoge el tallador: la mejor que no es rara aquí y alcanza; si no, piedra común (MAT_PIEDRA). */
  private elegirPiedra(need: number): number {
    const sim = this.sim;
    let best = MAT_PIEDRA, bestPts = -99;
    for (let i = 0; i < MATERIALES.length; i++) {
      const m = MATERIALES[i];
      if (!m.mat || i === MAT_ARCILLA || i === MAT_BARRO) continue;
      const mined = sim.mined[m.mat] ?? 0;
      if (m.escogido && mined < RARA_MIN) continue;
      const hay = Math.min(mined - this.usado[m.mat], sim.stock.stone);
      if (hay < need) continue;
      // Entre las comunes, la que más hay (la que el tallador tiene a mano); la escogida primero, la mala al final.
      const score = m.puntos * 1000 + Math.min(999, hay);
      if (score > bestPts) {
        bestPts = score;
        best = i;
      }
    }
    // Lo malo solo si no hay otra cosa que la piedra común (la piedra sin origen cuenta como común).
    if (best !== MAT_PIEDRA && MATERIALES[best].puntos < 0) {
      let otras = sim.stock.stone;
      for (let i = 0; i < MATERIALES.length; i++) if (MATERIALES[i].mat) otras -= Math.max(0, (sim.mined[MATERIALES[i].mat] ?? 0) - this.usado[MATERIALES[i].mat]);
      if (otras >= need) best = MAT_PIEDRA;
    }
    return best;
  }

  /** Termina un trabajo de tallar: ata de nuevo lo que está por romperse o talla lo que más falta. */
  completeCarve(a: number, pos: number): void {
    const sim = this.sim;
    const sa = stoneAgeOf(sim);
    const pid = sim.agents.nameId[a];
    const atar = this.porAtar();
    if (atar >= 0) {
      const k = atar;
      this.max[k] = Math.max(1, Math.floor((this.max[k] * ATAR_MAX) / 100));
      this.dur[k] = Math.max(this.dur[k], Math.floor((this.max[k] * ATAR_VUELVE) / 100));
      this.atadas[k]++;
      this.flags[k] &= ~(FL_ATAR | FL_AVISADA);
      if (sa && sa.fuel > 0) sa.fuel--; // la vuelta de fibra (o tendón) del mango
      this.version++;
      this.hechas++;
      sim.people?.addThought(pid, "termino_trabajo");
      return;
    }
    const f = this.aHacer();
    if (f < 0) return;
    // Material (y lo que se gasta).
    let mat = MAT_PIEDRA;
    let flags = 0;
    if (f === Forma.Cesto) {
      if (!sa || sa.fuel < 1) return;
      sa.fuel--; // un haz de tallos (la hoguera tiene prioridad: solo con lo que sobra hoy)
      mat = MAT_FIBRA;
    } else if (f === Forma.Arpon) {
      if (!sa) return;
      if (sa.bone >= 2) sa.bone -= 2;
      else if (sa.bone >= 1 && sim.stock.stone >= 1) {
        sa.bone--;
        sim.stock.stone--;
      } else return;
      mat = MAT_HUESO;
    } else {
      const bone = sa ? sa.bone : 0;
      const pulir = (f === Forma.Pico || f === Forma.Azada) && sim.saber?.unlocked("herramienta_dura") === true;
      const need = bone >= 1 && sim.stock.stone < TOOL_STONE ? 1 : TOOL_STONE;
      if (sim.stock.stone < need) return;
      mat = this.elegirPiedra(need);
      sim.stock.stone -= need;
      if (need === 1 && sa) sa.bone--;
      if (MATERIALES[mat].mat) this.usado[MATERIALES[mat].mat] += need;
      // Pulir (G12): una piedra más y la cabeza clara; dura la mitad más.
      if (pulir && sim.stock.stone >= 1) {
        sim.stock.stone--;
        flags |= FL_PULIDA;
      }
    }
    // Puntos de mano.
    const k0 = this.piezaDe(a);
    const herrG = k0 >= 0 && this.forma[k0] === Forma.Percutor ? this.grado[k0] : -1;
    // El lugar (regla 5): en el rincón de tallado, lo que dice su taller; en el borde del fuego, −1; al aire, −2.
    const tl = obrasOf(sim)?.tallerDeOficio(TallerTipo.Tallado) ?? null;
    const lugar = tl && pos === tl.pos ? tl.lugar : stoneAgeSystemOf(sim)?.hearthBesideAny?.(pos) ? -1 : -2;
    const pts = this.puntos(pid, herrG < 0 ? SIN_HERR : HERR_PUNTOS[herrG], lugar, MATERIALES[mat].puntos);
    const g = gradoDe6(pts);
    const k = this.nueva(f, mat, g, pts, pid, flags, herrG);
    this.hechas++;
    sim.people?.addThought(pid, "creo_algo");
    this.hito(k, a, pos);
    // La primera pieza pulida en uso (el momento de Piedra pulida) la anota el gancho de excavar (stoneage.ts).
  }

  /** Los seis puntos de mano (regla 5, sin costumbre ni gusto). */
  private puntos(pid: number, herr: number, lugar: number, mat: number): number[] {
    const sim = this.sim;
    const pp = sim.people;
    const nivel = Math.max(0, Math.min(20, pp ? pp.skillLevel(pid, ARTESANIA) | 0 : 0));
    const animo = pp ? puntosAnimo(pp.mood(pid), pp.inBreak(pid)) : 0;
    const r = this.rng();
    const s = suerte(r.int(3), r.int(3));
    const out = new Array<number>(NUM_PTS).fill(0);
    out[PTS_NIVEL] = nivel;
    out[PTS_HERR] = herr;
    out[PTS_LUGAR] = lugar;
    out[PTS_MAT] = mat;
    out[PTS_ANIMO] = animo;
    out[PTS_SUERTE] = s;
    return out;
  }

  /** La primera fina y la primera de maestro: momento (como mucho uno por día, cola de la 6e) y hecho en la crónica. */
  private hito(k: number, a: number, pos: number): void {
    const sim = this.sim;
    const g = this.grado[k];
    const pid = this.autor[k];
    const full = sim.names[pid] ?? "Alguien";
    const pila = firstName(sim, pid);
    const nombre = nombrePieza(this.forma[k], this.mat[k], (this.flags[k] & FL_PULIDA) !== 0);
    const vi = vistaOf(sim);
    if (g >= Grado.Fino && !(this.hitos & H_FINA)) {
      this.hitos |= H_FINA;
      vi?.momentoOtro("pieza_fina", "Primera pieza fina", ELAB.momentoFina(pila), pid, pos);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: pid, s: `pieza:fino:${FORMAS[this.forma[k]].id}`, x: ELAB.cronicaFina(full, nombre) });
    }
    if (g >= Grado.Maestro && !(this.hitos & H_MAESTRO)) {
      this.hitos |= H_MAESTRO;
      vi?.momentoOtro("pieza_maestro", "Primera pieza de maestro", ELAB.momentoMaestro(pila), pid, pos);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, a: pid, s: `pieza:maestro:${FORMAS[this.forma[k]].id}`, x: ELAB.cronicaMaestro(full, nombre) });
    }
    void a;
  }

  // ---------------------------------------------------------------- vasijas (G6)

  vasijasTotal(): number {
    let n = 0;
    for (const v of this.vasijas) n += v;
    return n;
  }

  /** Lo que pide la despensa: lo crudo guardado ÷ 25 (la capacidad de la 6e), con el nivel de la reserva. */
  vasijasPide(justo = false): number {
    const sim = this.sim;
    const sa = stoneAgeOf(sim);
    const raw = Math.max(0, Math.floor(sim.stock.food - (sa?.cooked ?? 0)));
    const want = Math.min(VASIJAS_MAX, Math.ceil(raw / VASIJA_CAP));
    if (justo) return want;
    const lvl = this.nivel[FAM_VASIJAS];
    return lvl === 0 ? Math.floor((want * 4) / 5) : lvl === 2 ? Math.min(VASIJAS_MAX + 6, Math.ceil((want * 3) / 2)) : want;
  }

  /** El material de la próxima tanda: arcilla con chamota si hay tiestos, arcilla si hay a mano, si no barro de charca. */
  private barroDe(): number {
    const sim = this.sim;
    const arcilla = (sim.mined[MATERIALES[MAT_ARCILLA].mat] ?? 0) * TANDAS_POR_ARCILLA - this.usado[MATERIALES[MAT_ARCILLA].mat];
    if (arcilla > 0) return this.tiestos > 0 ? MAT_CHAMOTA : MAT_ARCILLA;
    return MAT_BARRO;
  }

  /** Termina una tanda en la fosa: 3 vasijas (una puede rajarse en la fosa) con su grado. */
  completeCocer(a: number, pos: number): void {
    const sim = this.sim;
    const pid = sim.agents.nameId[a];
    const mat = this.barroDe();
    if (mat !== MAT_BARRO) this.usado[MATERIALES[MAT_ARCILLA].mat]++;
    if (mat === MAT_CHAMOTA) this.tiestos--;
    const vi = vistaOf(sim);
    const horno = vi ? vi.hornoCerca(pos) : false;
    const r = this.rng();
    let rajada = horno ? -1 : r.int(TANDA * 2); // en fosa, una de cada dos tandas pierde una pieza
    for (let j = 0; j < TANDA; j++) {
      const pts = this.puntos(pid, 0, horno ? 1 : 0, MATERIALES[mat].puntos);
      if (j === rajada) {
        this.tiestos++;
        rajada = -1;
        continue;
      }
      const g = gradoDe6(pts);
      this.vasijas[g]++;
      this.lotes[g] = [...pts, pid, sim.tick, mat];
      if (g >= Grado.Fino && !(this.hitos & H_FINA)) {
        this.hitos |= H_FINA;
        vi?.momentoOtro("pieza_fina", "Primera pieza fina", `${firstName(sim, pid)} saca de la fosa la primera vasija fina`, pid, pos);
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: pid, s: "pieza:fino:vasija", x: ELAB.cronicaFina(sim.names[pid] ?? "Alguien", "una vasija") });
      }
    }
    this.fosaHasta = sim.tick + FOSA_HUMO;
    sim.people?.addThought(pid, "creo_algo");
    this.version++;
    this.sincronizarObjetos();
    vi?.usar("barro", a, pos);
  }

  /** Se rompe una vasija (vista.ts, la rotura de la 6e): la más débil primero, según cuánto dura su grado. */
  romperVasija(): boolean {
    const total = this.vasijasTotal();
    if (total <= 0) return false;
    // Peso de cada grado: cuántas hay ÷ cuánto dura (las buenas duran más antes de romperse).
    let suma = 0;
    const w = this.vasijas.map((n, g) => (n * 10000) / GRADOS[g].dura);
    for (const x of w) suma += x;
    let t = this.rng().int(Math.max(1, Math.floor(suma)));
    let g = 0;
    for (; g < 6; g++) {
      if (t < w[g]) break;
      t -= w[g];
    }
    if (g >= 6 || this.vasijas[g] === 0) g = this.vasijas.findIndex((n) => n > 0);
    this.vasijas[g]--;
    this.tiestos++;
    this.version++;
    this.sincronizarObjetos();
    return true;
  }

  // ---------------------------------------------------------------- la pasada

  /** Cada ELAB_PERIOD: los muertos dejan su herramienta, el trabajo de cocer, los objetos y, una vez por día, los avisos. */
  run(): void {
    const sim = this.sim;
    const ag = sim.agents;
    this.ensureAgents(ag.capacity);
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) continue;
      const k = this.mano[a];
      if (k >= 0) {
        this.holder[k] = -1;
        this.mano[a] = -1;
        this.version++;
      }
      this.oficio[a] = 0;
    }
    this.cocer();
    this.sincronizarObjetos();
    if (sim.tick % TICKS_PER_DAY < ELAB_PERIOD) this.dia();
  }

  /** Crea (o quita) el trabajo de cocer en la fosa. */
  private cocer(): void {
    const sim = this.sim;
    const jobs = this.st.jobs;
    const vi = vistaOf(sim);
    const quiere = sim.saber?.unlocked("vasijas") === true && this.vasijasTotal() < this.vasijasPide();
    let fosa = vi?.objeto(OBJ_FOSA);
    if (!fosa && quiere && vi) fosa = vi.ponerCerca(OBJ_FOSA, 2, 6, false) ?? undefined;
    for (let id = 0; id < jobs.high; id++) {
      if (jobs.target[id] < 0 || jobs.kind[id] !== JOB_COCER) continue;
      if (!fosa || jobs.target[id] !== fosa.pos || (!quiere && jobs.claim[id] < 0)) cancelJob(sim, this.st, id);
      else return;
    }
    if (quiere && fosa && jobs.jobAt[fosa.pos] < 0 && sim.map.tiles[fosa.pos] === Tile.Open) jobs.create(fosa.pos, JOB_COCER);
  }

  /** La repisa (G3), la fosa y los tiestos en el mapa, con su número (vista.ts los dibuja). */
  sincronizarObjetos(): void {
    const vi = vistaOf(this.sim);
    if (!vi) return;
    const sim = this.sim;
    // Repisa: junto al rincón de tallado (o la hoguera más vieja) cuando hay algo que guardar.
    let rep = vi.objeto(OBJ_REPISA);
    const hay = this.vivas();
    if (!rep && hay > 0) {
      const spot = stoneAgeSystemOf(sim)?.carveSpot?.() ?? -1;
      rep = vi.ponerCerca(OBJ_REPISA, 1, 3, true, spot >= 0 ? spot : undefined) ?? undefined;
    }
    if (rep) vi.ponerN(rep, this.nivelRepisa());
    const fosa = vi.objeto(OBJ_FOSA);
    if (fosa) vi.ponerN(fosa, sim.tick < this.fosaHasta ? 1 : 0);
    let ti = vi.objeto(OBJ_TIESTOS);
    if (!ti && this.tiestos > 0) {
      const v = vi.objeto(OBJ_VASIJAS);
      ti = vi.ponerCerca(OBJ_TIESTOS, 1, 3, true, v ? v.pos : undefined) ?? undefined;
    }
    if (ti) vi.ponerN(ti, this.tiestos);
    const v = vi.objeto(OBJ_VASIJAS);
    if (v) {
      const best = this.mejorVasija();
      vi.ponerN(v, Math.min(0xfff, this.vasijasTotal()) | (best >= Grado.Fino ? 0x1000 : 0) | (best >= Grado.Maestro ? 0x2000 : 0));
    } else if (this.vasijasTotal() > 0) {
      const o = vi.ponerCerca(OBJ_VASIJAS, 2, 4, true);
      if (o) vi.ponerN(o, this.vasijasTotal());
    }
  }

  private mejorVasija(): number {
    for (let g = 5; g >= 0; g--) if (this.vasijas[g] > 0) return g;
    return -1;
  }

  /** Nivel de la repisa (0 vacía, 1 poco, 2 la mitad, 3 casi, 4 llena) contra la reserva. */
  nivelRepisa(): number {
    const r = this.reserva(this.rTmp);
    const c = this.cuenta(this.cTmp);
    let pide = 0, hay = 0;
    for (let f = 0; f < Forma.Vasija; f++) {
      pide += r[f];
      hay += Math.min(c[f], r[f]);
    }
    let enRepisa = 0;
    for (let k = 0; k < this.n; k++) if (!(this.flags[k] & FL_LIBRE) && this.holder[k] < 0) enRepisa++;
    if (enRepisa === 0) return 0;
    if (pide === 0) return 4;
    const pct = Math.floor((hay * 100) / pide);
    return pct >= 100 ? 4 : pct >= 75 ? 3 : pct >= 50 ? 2 : 1;
  }

  /** Una vez por día: lo raro que llega, la falta en la reserva (aviso a los 3 días) y la falta larga (crónica). */
  private dia(): void {
    const sim = this.sim;
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    if (day === this.diaAviso) return;
    this.diaAviso = day;
    // La demanda del día entra en la media; lo de hoy pasa a ayer.
    const hoy = this.usaronHoy(this.otrosTmp);
    for (let f = 0; f < Forma.Vasija; f++) {
      const d = this.demanda[f], x = hoy[f] * 16;
      this.demanda[f] = x > d ? x : d - Math.ceil((d - x) / 24);
    }
    for (let a = 0; a < this.usa.length; a++) this.usa[a] = (this.usa[a] & 0xff) << 8;
    // Lo raro se guarda (G13).
    for (let i = 0; i < MATERIALES.length; i++) {
      const m = MATERIALES[i];
      if (!m.escogido || this.rarasDichas & (1 << i)) continue;
      const mined = sim.mined[m.mat] ?? 0;
      if (mined > 0 && mined < RARA_MIN) {
        this.rarasDichas |= 1 << i;
        sim.say(ELAB.raraLlega(m.nombre));
      }
    }
    // La falta.
    const r = this.reserva(this.rTmp);
    const c = this.cuenta(this.cTmp);
    let pide = 0, hay = 0;
    for (let f = 0; f < Forma.Vasija; f++) {
      pide += r[f];
      hay += Math.min(c[f], r[f]);
    }
    if (pide > 0 && hay * 2 < pide) this.faltaDias++;
    else this.faltaDias = 0;
    if (this.faltaDias === FALTA_DIAS) {
      const sin = this.sinHerramienta();
      sim.say(ELAB.faltaReserva(pide - hay, sin || "trabajadores"));
    }
    // El invierno (o la estación) sin picos: la repisa sin un pico y mineros cavando a mano diez días.
    if (r[Forma.Pico] > 0 && c[Forma.Pico] === 0) this.vaciaDias++;
    else this.vaciaDias = 0;
    const d = dateOf(sim.tick);
    const key = d.year * 4 + d.season;
    if (this.vaciaDias >= VACIA_DIAS && this.vaciaDicha !== key) {
      this.vaciaDicha = key;
      const est = ["primavera", "verano", "otoño", "invierno"][d.season] ?? "invierno";
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "pieza:falta:pico", x: ELAB.cronicaFalta(est, "picos") });
    }
  }

  /** "2 mineros cavando" / "1 cazador": quiénes trabajan sin la herramienta de su oficio hoy. */
  private sinHerramienta(): string {
    const ag = this.sim.agents;
    const n = new Int32Array(NUM_FORMAS);
    for (let a = 0; a < ag.count && a < this.oficio.length; a++) {
      const o = this.oficio[a];
      if (!o || ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      if (!this.tiene(a, o - 1)) n[o - 1]++;
    }
    const nombres = ["minero", "cazador", "granjero", "segador", "tallador", "pescador", "recolector"];
    const verbos = ["cavando", "cazando", "sembrando", "cosechando", "tallando", "pescando", "juntando"];
    const parts: string[] = [];
    for (let f = 0; f < Forma.Vasija; f++)
      if (n[f] > 0) parts.push(`${n[f]} ${nombres[f]}${n[f] === 1 ? "" : f === 1 || f === 4 ? "es" : "s"} ${verbos[f]}`);
    return parts.slice(0, 2).join(" y ");
  }

  // ---------------------------------------------------------------- lo que ve la pantalla

  private ctx(k: number): CausaCtx {
    return { forma: this.forma[k], mat: this.mat[k], autor: firstName(this.sim, this.autor[k]), herrGrado: this.herrG[k] };
  }

  /** La tarjeta de la pieza `k`. */
  piezaVista(k: number): PiezaVista | null {
    if (k < 0 || k >= this.n || this.flags[k] & FL_LIBRE) return null;
    const sim = this.sim;
    const f = this.forma[k];
    const g = this.grado[k];
    const t = this.tramo(k);
    const nombre = nombrePieza(f, this.mat[k], (this.flags[k] & FL_PULIDA) !== 0);
    const exp = (this.flags[k] & FL_EXPEDICION) !== 0;
    const ajena = (this.flags[k] & FL_AJENA) !== 0;
    const sinAutor = !exp && !ajena && this.autor[k] < 0; // (puesta a mano en una prueba o demo): como de la expedición
    const autor = exp || ajena || sinAutor ? "" : firstName(sim, this.autor[k]);
    const anio = dateOf(this.tick[k]).year + 1;
    let hecho = exp || sinAutor ? ELAB.expedicion : ajena ? (this.origenHook?.(k) ?? ELAB.ajena) : ELAB.hecho(autor, anio);
    if (this.atadas[k]) hecho += ` ${ELAB.atada(this.atadas[k])}`;
    const pr = exp || ajena || sinAutor ? `${gradoDe(f, g)[0].toUpperCase()}${gradoDe(f, g).slice(1)}: ${exp || sinAutor ? "la trajo la expedición" : "vino de afuera"}.` : porque(this.pts.subarray(k * NUM_PTS, k * NUM_PTS + NUM_PTS), this.ctx(k));
    return {
      l1: ELAB.l1(nombre, gradoDe(f, g), GRADOS[g].marca, tramoDe(f, t)),
      porque: pr,
      hecho,
      lleva: ELAB.lleva(nombre, gradoDe(f, g), autor, tramoDe(f, t)),
      pct: Math.floor((this.dur[k] * 100) / Math.max(1, this.max[k])),
      tramo: t,
      atadas: this.atadas[k],
      grado: g,
    };
  }

  /** Los puntos guardados de la pieza (para la prueba "nunca miente"). */
  puntosDe(k: number): Int8Array {
    return this.pts.slice(k * NUM_PTS, k * NUM_PTS + NUM_PTS);
  }

  /** La tarjeta de un objeto de la elaboración en la casilla (repisa, fosa, tiestos, vasijas), o null. */
  /** La tarjeta del objeto de la elaboración en la casilla `i` (repisa, fosa, tiestos o vasijas), o null. */
  tarjetaEn(i: number): ElabTarjeta | null {
    const o = vistaOf(this.sim)?.objetoEn(i);
    if (!o || (o.t !== OBJ_REPISA && o.t !== OBJ_FOSA && o.t !== OBJ_TIESTOS && o.t !== OBJ_VASIJAS)) return null;
    return this.tarjeta(o);
  }

  tarjeta(o: Objeto): ElabTarjeta | null {
    const sim = this.sim;
    if (o.t === OBJ_REPISA) return this.tarjetaRepisa();
    if (o.t === OBJ_FOSA) {
      const sabe = sim.saber?.unlocked("vasijas") === true;
      const job = this.jobCocer();
      const who = job >= 0 && this.st.jobs.claim[job] >= 0 ? firstName(sim, sim.agents.nameId[this.st.jobs.claim[job]]) : "";
      const lineas = [!sabe ? ELAB.fosaOlvidada : who ? ELAB.fosaCociendo(who) : sim.tick < this.fosaHasta ? "Humea: acaban de sacar una tanda." : ELAB.fosaFria];
      if (sabe && this.barroDe() === MAT_BARRO) lineas.push(ELAB.fosaSinBarro);
      lineas.push(ELAB.vasijasPide(this.vasijasTotal(), this.vasijasPide()));
      const vi = vistaOf(sim);
      if (!(vi && vi.hornoCerca(o.pos))) lineas.push("Le falta: horno (en fosa se rajan algunas).");
      return { titulo: ELAB.fosa, lineas, aviso: "", reserva: { fam: FAM_VASIJAS, nivel: this.nivel[FAM_VASIJAS], porque: ELAB.reservaPorqueVasijas[this.nivel[FAM_VASIJAS]] } };
    }
    if (o.t === OBJ_TIESTOS) return { titulo: ELAB.tiestos, lineas: [ELAB.tiestosTexto(this.tiestos)], aviso: "" };
    if (o.t === OBJ_VASIJAS) return this.tarjetaVasijas();
    return null;
  }

  private jobCocer(): number {
    const jobs = this.st.jobs;
    for (let id = 0; id < jobs.high; id++) if (jobs.target[id] >= 0 && jobs.kind[id] === JOB_COCER) return id;
    return -1;
  }

  tarjetaVasijas(): ElabTarjeta {
    const sim = this.sim;
    const hay = this.vasijasTotal();
    const pide = this.vasijasPide(true);
    const lineas = [ELAB.vasijasPide(hay, pide)];
    const partes: string[] = [];
    for (let g = 5; g >= 0; g--) if (this.vasijas[g]) partes.push(`${this.vasijas[g]} ${this.vasijas[g] > 1 ? (g === Grado.Comun ? "comunes" : g < Grado.Maestro ? `${GRADOS[g].fem}s` : GRADOS[g].fem) : GRADOS[g].fem}`);
    if (partes.length) lineas.push(partes.join(" · "));
    const b = this.mejorVasija();
    let mejor: string | undefined;
    if (b >= 0 && this.lotes[b].length >= NUM_PTS + 3) {
      const l = this.lotes[b];
      mejor = porque(l, { forma: Forma.Vasija, mat: l[NUM_PTS + 2], autor: firstName(sim, l[NUM_PTS]), herrGrado: -1 });
    }
    if (this.tiestos) lineas.push(ELAB.tiestosTexto(this.tiestos));
    return { titulo: "Vasijas", lineas, aviso: hay < pide ? `Faltan ${pide - hay}: la despensa las pide.` : "", mejor, reserva: { fam: FAM_VASIJAS, nivel: this.nivel[FAM_VASIJAS], porque: ELAB.reservaPorqueVasijas[this.nivel[FAM_VASIJAS]] } };
  }

  tarjetaRepisa(): ElabTarjeta {
    const sim = this.sim;
    const r = this.reserva(new Int32Array(NUM_FORMAS));
    const c = this.cuenta(new Int32Array(NUM_FORMAS));
    const enRep = this.cuenta(new Int32Array(NUM_FORMAS), true);
    let pide = 0, hay = 0;
    const partes: string[] = [];
    for (let f = 0; f < Forma.Vasija; f++) {
      pide += r[f];
      hay += c[f];
      if (c[f] || r[f]) partes.push(`${FORMAS[f].plural[0].toUpperCase()}${FORMAS[f].plural.slice(1)} ${c[f]}${enRep[f] ? ` (${enRep[f]} aquí)` : ""}`);
    }
    const lineas = [ELAB.repisaCuenta(hay, pide)];
    if (partes.length) lineas.push(ELAB.repisaFormas(partes.slice(0, 4)));
    const sabe = sim.saber?.unlocked("tallar") ?? true;
    let gastadas = 0;
    for (let k = 0; k < this.n; k++) if (!(this.flags[k] & FL_LIBRE) && this.tramo(k) >= 2) gastadas++;
    if (!sabe) lineas.push(ELAB.nadieTalla(this.vivas(), gastadas));
    else if (pide > hay) lineas.push(ELAB.faltan(pide - hay));
    else lineas.push(ELAB.sobran);
    const tl = obrasOf(sim)?.tallerDeOficio(TallerTipo.Tallado);
    if (tl && tl.falta.length) lineas.push(tl.faltaTxt);
    for (let i = 0; i < MATERIALES.length; i++) {
      const m = MATERIALES[i];
      const mined = m.mat ? (sim.mined[m.mat] ?? 0) : 0;
      if (m.escogido && mined > 0 && mined < RARA_MIN) lineas.push(ELAB.rara(m.nombre, Math.max(0, mined - this.usado[m.mat])));
    }
    // La mejor pieza (su porqué: nunca miente).
    let best = -1;
    for (let k = 0; k < this.n; k++) if (!(this.flags[k] & FL_LIBRE) && (best < 0 || this.grado[k] > this.grado[best])) best = k;
    const pv = best >= 0 ? this.piezaVista(best) : null;
    const aviso = this.faltaDias >= FALTA_DIAS ? ELAB.faltaReserva(pide - hay, this.sinHerramienta() || "trabajadores") : "";
    return { titulo: ELAB.repisa, lineas, aviso, mejor: pv ? `${pv.l1}. ${pv.porque}` : undefined, reserva: { fam: FAM_HERR, nivel: this.nivel[FAM_HERR], porque: ELAB.reservaPorque[this.nivel[FAM_HERR]] } };
  }

  /** Orden "reserva": el ajuste de tres niveles de una familia. */
  command(fam: number, nivel: number): void {
    if ((fam !== FAM_HERR && fam !== FAM_VASIJAS) || !Number.isInteger(nivel) || nivel < 0 || nivel > 2) return;
    if (this.nivel[fam] === nivel) return;
    this.nivel[fam] = nivel;
    this.version++;
  }

  // ---------------------------------------------------------------- comercio (FuenteBienes de la 7c)

  /** Herramientas en la repisa (lo que se puede tratar) y lo que pide la reserva sin las que están en uso. */
  herramientasGuardadas(): number {
    let n = 0;
    for (let k = 0; k < this.n; k++) if (!(this.flags[k] & FL_LIBRE) && this.holder[k] < 0) n++;
    return n;
  }
  herramientasEnUso(): number {
    let n = 0;
    for (let k = 0; k < this.n; k++) if (!(this.flags[k] & FL_LIBRE) && this.holder[k] >= 0) n++;
    return n;
  }
  reservaTotal(): number {
    const r = this.reserva(new Int32Array(NUM_FORMAS));
    let n = 0;
    for (let f = 0; f < Forma.Vasija; f++) n += r[f];
    return n;
  }
  /** Saca `n` herramientas de la repisa (las peores primero). */
  sacarHerramientas(n: number): boolean {
    if (this.herramientasGuardadas() < n) return false;
    for (let j = 0; j < n; j++) {
      let worst = -1;
      for (let k = 0; k < this.n; k++)
        if (!(this.flags[k] & FL_LIBRE) && this.holder[k] < 0 && (worst < 0 || this.grado[k] < this.grado[worst] || (this.grado[k] === this.grado[worst] && this.dur[k] < this.dur[worst]))) worst = k;
      if (worst >= 0) this.quitar(worst);
    }
    return true;
  }
  /** Pone `n` herramientas de afuera (picos comunes de piedra: nadie aquí sabe repararlos). */
  ponerHerramientas(n: number): void {
    for (let j = 0; j < n; j++) this.nueva(Forma.Pico, MAT_PIEDRA, Grado.Comun, null, -1, FL_AJENA, -1);
  }

  // ---------------------------------------------------------------- comercio, tramo 1 (src/core/comercio)

  /**
   * Fase 7c, tramo 1: de dónde vino una pieza de afuera (lo pone el comercio; la tarjeta de la pieza lo dice en lugar
   * de "vino de afuera"). Null si no se sabe.
   */
  origenHook: ((k: number) => string | null) | null = null;
  /** Saca de la repisa la pieza `k` (dada en un trato). False si no está libre en la repisa. */
  sacarPieza(k: number): boolean {
    if (k < 0 || k >= this.n || this.flags[k] & FL_LIBRE || this.holder[k] >= 0) return false;
    this.quitar(k);
    return true;
  }
  /** Pone en la repisa una pieza de afuera (forma, material y grado de quien la hizo). Devuelve su índice. */
  ponerAjena(f: number, mat: number, g: number): number {
    return this.nueva(f, mat, g, null, -1, FL_AJENA, -1);
  }
  /** Saca una vasija del grado `g` (dada en un trato). */
  sacarVasija(g: number): boolean {
    if (!(this.vasijas[g] > 0)) return false;
    this.vasijas[g]--;
    this.version++;
    return true;
  }
  /** Pone `n` vasijas del grado `g` (traídas de afuera). */
  ponerVasijas(g: number, n: number): void {
    if (g < 0 || g >= this.vasijas.length || n <= 0) return;
    this.vasijas[g] += n;
    this.version++;
  }

  // ---------------------------------------------------------------- migración y guardado

  /** Una partida vieja (o la de hoy al empezar): `toolDur` y `tools` de la piedra pasan a ser piezas (regla 17). */
  migrar(): void {
    const sa = stoneAgeOf(this.sim);
    if (!sa) return;
    const ag = this.sim.agents;
    this.ensureAgents(ag.capacity);
    for (let a = 0; a < sa.toolDur.length && a < ag.count; a++) {
      if (sa.toolDur[a] <= 0) continue;
      const k = this.nueva(Forma.Pico, MAT_PIEDRA, Grado.Comun, null, -1, FL_EXPEDICION, -1);
      this.dur[k] = Math.min(this.max[k], sa.toolDur[a]);
      if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) {
        this.holder[k] = a;
        this.mano[a] = k;
        this.oficio[a] = Forma.Pico + 1;
      }
      sa.toolDur[a] = 0;
    }
    for (let j = 0; j < sa.tools; j++) this.nueva(Forma.Pico, MAT_PIEDRA, Grado.Comun, null, -1, FL_EXPEDICION, -1);
    sa.tools = 0;
    this.demandaDeLoQueHay();
  }

  /** Al empezar (partida nueva o vieja), la media arranca en lo que hay: nadie talla el primer día por no saber. */
  private demandaDeLoQueHay(): void {
    const c = this.cuenta(new Int32Array(NUM_FORMAS));
    for (let f = 0; f < Forma.Vasija; f++) this.demanda[f] = c[f] * 16;
  }

  /** Una partida vieja sin bloque: la migración espera a que el estado vivo (systems/vivo.ts) ponga lo de la piedra. */
  porMigrar = false;

  /** Lo llama registerSystems al final (después del estado vivo): migra una partida vieja y deja la piedra en cero. */
  alCargar(): void {
    const sa = stoneAgeOf(this.sim);
    if (this.porMigrar) this.migrar();
    this.porMigrar = false;
    if (sa) {
      sa.tools = 0;
      sa.toolDur.fill(0);
    }
  }

  /** Una partida nueva: lo que trajo la expedición (un percutor, dos picos, una azada y una hoz comunes de piedra). */
  sembrar(): void {
    for (const f of [Forma.Percutor, Forma.Pico, Forma.Pico, Forma.Azada, Forma.Hoz]) this.nueva(f, MAT_PIEDRA, Grado.Comun, null, -1, FL_EXPEDICION, -1);
    this.demandaDeLoQueHay();
  }

  serialize(): ArrayBuffer {
    const p: number[][] = [];
    for (let k = 0; k < this.n; k++) {
      if (this.flags[k] & FL_LIBRE) continue;
      const row = [this.forma[k], this.mat[k], this.grado[k], this.flags[k], this.dur[k], this.max[k], this.atadas[k], this.autor[k], this.tick[k], this.holder[k], this.herrG[k]];
      for (let j = 0; j < NUM_PTS; j++) row.push(this.pts[k * NUM_PTS + j]);
      p.push(row);
    }
    const nAg = this.sim.agents.count;
    const o: SavedElab = {
      v: ELAB_FORMAT,
      p,
      // Un valor por colono aunque los arreglos todavía no hayan crecido (guardar al empezar = guardar después).
      oficio: Array.from({ length: nAg }, (_, a) => (a < this.oficio.length ? this.oficio[a] : 0)),
      usa: Array.from({ length: nAg }, (_, a) => (a < this.usa.length ? this.usa[a] : 0)),
      demanda: Array.from(this.demanda),
      usado: Array.from(this.usado),
      vasijas: this.vasijas.slice(),
      lotes: this.lotes.map((l) => l.slice()),
      tiestos: this.tiestos,
      nivel: this.nivel.slice(),
      hitos: this.hitos,
      faltaDias: this.faltaDias,
      vaciaDias: this.vaciaDias,
      vaciaDicha: this.vaciaDicha,
      rarasDichas: this.rarasDichas,
      fosaHasta: this.fosaHasta,
      diaAviso: this.diaAviso,
    };
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(o: SavedElab): void {
    const ag = this.sim.agents;
    this.ensureAgents(Math.max(ag.capacity, o.oficio.length));
    this.grow(o.p.length);
    this.n = 0;
    const int = (x: unknown, d = 0) => (typeof x === "number" && Number.isFinite(x) ? Math.trunc(x) : d);
    for (const r of o.p) {
      if (!Array.isArray(r) || r.length < 11 + NUM_PTS) continue;
      const f = int(r[0]);
      const mat = int(r[1]);
      const g = int(r[2]);
      if (f < 0 || f >= NUM_FORMAS || mat < 0 || mat >= MATERIALES.length || g < 0 || g > Grado.Obra) continue;
      const k = this.n++;
      this.forma[k] = f;
      this.mat[k] = mat;
      this.grado[k] = g;
      this.flags[k] = int(r[3]) & ~FL_LIBRE & 0xff;
      this.dur[k] = Math.max(0, Math.min(65535, int(r[4])));
      this.max[k] = Math.max(1, Math.min(65535, int(r[5], 1)));
      this.atadas[k] = Math.max(0, Math.min(255, int(r[6])));
      this.autor[k] = int(r[7], -1);
      this.tick[k] = int(r[8]);
      const h = int(r[9], -1);
      this.herrG[k] = Math.max(-1, Math.min(5, int(r[10], -1)));
      for (let j = 0; j < NUM_PTS; j++) this.pts[k * NUM_PTS + j] = Math.max(-128, Math.min(127, int(r[11 + j])));
      if (h >= 0 && h < this.mano.length && this.mano[h] < 0) {
        this.holder[k] = h;
        this.mano[h] = k;
      } else this.holder[k] = -1;
    }
    o.oficio.forEach((x, a) => {
      if (a < this.oficio.length) this.oficio[a] = Math.max(0, Math.min(NUM_FORMAS, int(x)));
    });
    (o.demanda ?? []).forEach((x, f) => {
      if (f < NUM_FORMAS) this.demanda[f] = Math.max(0, Math.min(16 * 4096, int(x)));
    });
    (o.usa ?? []).forEach((x, a) => {
      if (a < this.usa.length) this.usa[a] = int(x) & 0xffff;
    });
    o.usado.forEach((x, i) => {
      if (i < this.usado.length) this.usado[i] = Math.max(0, int(x));
    });
    for (let g = 0; g < 6; g++) {
      this.vasijas[g] = Math.max(0, int(o.vasijas[g]));
      const l = o.lotes[g];
      this.lotes[g] = Array.isArray(l) && l.length >= NUM_PTS + 3 ? l.map((x) => int(x)) : [];
    }
    this.tiestos = Math.max(0, int(o.tiestos));
    this.nivel = [0, 1].map((f) => Math.max(0, Math.min(2, int(o.nivel[f], 1))));
    this.hitos = int(o.hitos);
    this.faltaDias = int(o.faltaDias);
    this.vaciaDias = int(o.vaciaDias);
    this.vaciaDicha = int(o.vaciaDicha, -1);
    this.rarasDichas = int(o.rarasDichas);
    this.fosaHasta = int(o.fosaHasta, -1);
    this.diaAviso = int(o.diaAviso, -1);
    this.version++;
  }
}

/** Valida un bloque "elaboracion" (lanza si está dañado). */
export function parseElabBlob(buf: ArrayBuffer): SavedElab {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<SavedElab>;
  if (!o || typeof o !== "object" || o.v !== ELAB_FORMAT || !Array.isArray(o.p)) throw new Error("bloque de elaboración inválido");
  const arr = (v: unknown) => (Array.isArray(v) ? (v as number[]) : []);
  return {
    v: ELAB_FORMAT,
    p: (o.p as unknown[]).filter((r) => Array.isArray(r)) as number[][],
    oficio: arr(o.oficio),
    usa: arr(o.usa),
    demanda: arr(o.demanda),
    usado: arr(o.usado),
    vasijas: arr(o.vasijas),
    lotes: Array.isArray(o.lotes) ? (o.lotes as unknown[]).map((l) => arr(l)) : [],
    tiestos: typeof o.tiestos === "number" ? o.tiestos : 0,
    nivel: arr(o.nivel),
    hitos: typeof o.hitos === "number" ? o.hitos : 0,
    faltaDias: typeof o.faltaDias === "number" ? o.faltaDias : 0,
    vaciaDias: typeof o.vaciaDias === "number" ? o.vaciaDias : 0,
    vaciaDicha: typeof o.vaciaDicha === "number" ? o.vaciaDicha : -1,
    rarasDichas: typeof o.rarasDichas === "number" ? o.rarasDichas : 0,
    fosaHasta: typeof o.fosaHasta === "number" ? o.fosaHasta : -1,
    diaAviso: typeof o.diaAviso === "number" ? o.diaAviso : -1,
  };
}

/**
 * Instala la elaboración (después de la piedra, las obras, la vista y los huertos): se engancha a la velocidad de
 * trabajo, al tallar y a la caza de stoneage.ts, a la rotura de las vasijas de vista.ts y a la azada de huertos.ts.
 */
export function installElaboracion(sim: Sim, st: SystemsState): Elaboracion | undefined {
  const sa = stoneAgeOf(sim);
  const sys = stoneAgeSystemOf(sim);
  if (!sa || !sys) return undefined;
  const e = new Elaboracion(sim, st);
  modules.set(sim, e);
  const blob = sim.restoreBlobs?.[ELAB_BLOB];
  if (blob) {
    e.restore(parseElabBlob(blob));
    delete sim.restoreBlobs![ELAB_BLOB];
  } else if (sim.tick > 0) e.porMigrar = true; // después del estado vivo (alCargar), que vuelve a poner tools y toolDur
  else e.sembrar();
  // Lo de la piedra que ya no se usa queda en cero (una partida vieja lo migra en alCargar).
  if (!e.porMigrar) {
    sa.tools = 0;
    sa.toolDur.fill(0);
  }
  sys.herr = {
    speed: (a, v) => {
      const id = sim.agents.job[a];
      return id >= 0 ? e.speed(a, st.jobs.kind[id], v) : v;
    },
    quiereTallar: () => e.quiereTallar(),
    tallar: (a, pos) => e.completeCarve(a, pos),
    lanza: (a) => (e.tiene(a, Forma.Lanza) ? GRADOS[e.grado[e.piezaDe(a)]].uso : null),
    pulida: (a) => {
      const k = e.piezaDe(a);
      return k >= 0 && e.forma[k] === Forma.Pico && (e.flags[k] & FL_PULIDA) !== 0;
    },
    guardadas: () => e.herramientasGuardadas(),
    enUso: () => e.herramientasEnUso(),
    reserva: () => e.reservaTotal(),
    sacar: (n) => e.sacarHerramientas(n),
    poner: (n) => e.ponerHerramientas(n),
    arpon: (a) => e.tiene(a, Forma.Arpon),
    perderArpon: (a) => e.perder(a),
    hechas: () => e.hechas,
    azadaOk: (a) => e.tiene(a, Forma.Azada) && e.tramo(e.piezaDe(a)) < 3,
  };
  st.jobs.custom[JOB_COCER] = {
    ticks: COCER_TICKS,
    complete: (_id, t, a) => e.completeCocer(a, t),
    label: (w) => (w ? "Cociendo vasijas en la fosa" : "Va a cocer vasijas"),
  };
  const vi = vistaOf(sim);
  if (vi) {
    vi.vasijasHook = () => e.vasijasTotal();
    vi.romperVasijaHook = () => e.romperVasija();
    vi.elabTarjeta = (o) => e.tarjeta(o);
  }
  sim.onCommand("reserva", (_s, c: Command) => {
    if (c.type === "reserva") e.command(c.fam, c.nivel);
  });
  sim.addSystem({ name: "elaboracion", period: ELAB_PERIOD, offset: 37, run: () => e.run() });
  sim.saveHooks.set(ELAB_BLOB, () => e.serialize());
  return e;
}

export { FL_PULIDA, FL_AJENA, FL_EXPEDICION };
