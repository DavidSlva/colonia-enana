/**
 * Salas equipadas y confort, parte 1: el comedor con mesa (diseño "Colonia Enana: salas equipadas y confort", aprobado
 * por David el 2026-12-25; decisión "Salas equipadas, parte 1" en docs/decisiones.md).
 *
 * - Reconoce las salas que cavó la colonia (cava.ts) por su tipo y sus celdas, no por la geometría: `Obras.salaHook`
 *   (comedor, despensa, taller y curar dejan de ser "Ninguno").
 * - Equipa el comedor con mesa, lámpara y dos bancos de piedra, tallados por quien tenga más artesanía (trabajo
 *   `JOB_TALLAR_PIEZA` en su puesto) y llevados a la sala (`JOB_PONER_PIEZA`, parado sobre la casilla donde quedan).
 *   Cada pieza nace con su escalón y su grado; un solo comparador (`comparaPieza`: escalón primero, grado después).
 *   Desde "Hacen mucho", una vez por estación, la sala cambia una pieza por otra mejor (la vieja se desarma: vuelve la
 *   mitad de su piedra).
 * - El confort reemplaza a la calidad en el comedor (`Obras.confortHook`): equipo, belleza y molestias, con los mismos
 *   cuatro nombres. Lo vacío no castiga.
 * - Al comer en un comedor cuidado, +1; en uno digno, +3 (sobre el +3 de siempre); cuenta la mejor sala del día.
 * - Frenos: piedra solo de la que sobra de la reserva (`Autonomia3.piedraFalta`), ninguna pieza tapa un paso, como
 *   mucho cuatro por sala, una pieza a la vez por cada cuatro adultos.
 * - "¿Cuánto hacen solos?": Preguntan todo pide el sí una vez por sala (carta); Lo básico solos equipa el comedor; desde
 *   Hacen mucho, todo y mejorar.
 *
 * Bloque "salas" (JSON, FORMAT 1), registrado solo cuando hay algo que guardar (sin salas equipadas, mismo stateHash).
 * Flujo de azar "salas" (la suerte de la talla), solo al tallar. `{ salas: false }` lo apaga.
 */
import { Activity } from "../agents";
import type { Sim, Command } from "../sim";
import type { PathFinder } from "../path";
import type { SystemsState } from "./state";
import { cancelJob, releaseJob } from "./jobs";
import { refreshSpeed } from "./control";
import { JOB_PONER_PIEZA, JOB_TALLAR_PIEZA } from "./worktypes";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "../calendar";
import { Tile } from "../map";
import { obrasOf, ObraEstado, type CalidadInfo, type ObraInfo } from "./obras";
import { cavaOf, COMEDOR_POR, type Sala } from "./cava";
import { obrasGrandesOf } from "./obras-grandes";
import { autonomiaOf, PIEDRA_RESERVA } from "./autonomia";
import { construirOf } from "./construir";
import { stoneAgeOf, stoneAgeSystemOf } from "./stoneage";
import { vistaOf, OBJ_SALA, OBJ_PIEDRA, OBJ_TUMBA, OBJ_MUEBLE, OBJ_BANCO, OBJ_REPISA, OBJ_ESTANTES, type Objeto } from "./vista";
import { elaboracionOf, MUEBLE } from "../elaboracion";
import { enfermeriaOf } from "../enfermeria";
import { quehaceresOf } from "./quehaceres";
import { puestosOf } from "./puestos";
import { People } from "../people/people";
import { F, NUM_FACETS } from "../people/data";
import { gradoDe6, gradoDePuntos, puntosAnimo, puntosCostumbre, suerte } from "../elaboracion/calidad";
import { Autonomia, CALIDAD, CuartoFn, ObraTipo, Tramo, TallerTipo } from "../../content/obras";
import { SalaTipo, SALA_NOMBRE } from "../../content/cava";
import {
  FORMAS, GRADOS, Grado, MATERIALES, MATERIAL_DE_MAT, MAT_PIEDRA, NUM_PTS, PTS_ANIMO, PTS_COSTUMBRE, PTS_HERR, PTS_LUGAR,
  PTS_MAT, PTS_NIVEL, PTS_SUERTE, comparaPieza, escalonDe, gradoDe, ESCALONES, Forma, FORMA_LAMPARA, FORMA_TAJO, FORMA_ANAQUEL,
  FORMA_CAMA, MAT_MADERA, MAT_ARCILLA, MAT_BRONCE, MAT_BRONCE_GRIS, MAT_COBRE, valeCambiar,
} from "../../content/formas";
import { FUEL_TARGET_DAYS, FUEL_TICKS } from "./tuning";
import { SKILL_ARTESANIA } from "./worktypes";
import {
  ADULTOS_POR_PIEZA, CARACTER_SUYO, CLASES_QUE_SE_HACEN, CONSERVA_ANAQUELES, EQUIPO, NOM_MUDA, ESPERA_MEJOR, FALTA_EQUIPO, GRADOS_PARA_CAMBIAR, MUDA_TAMBIEN, NO_TICKS,
  ORDEN_SALAS, PIEZAS_POR_SALA, PONER_TICKS, SALAS, SUCIA_BAJO, type EquipoDef,
  LENA_PIEZA, LENA_RESERVA_SALAS, CAMBIOS_POR_ESTACION, ADULTOS_POR_CAMBIOS,
  DANOS_SALAS, LAMPARA_SECA_TICKS, PERDER, type DanosSalas,
  COSTO_ESCALON, CONSERVA_VIDRIO, EXTRA_SALA, type CostoEscalon,
} from "../../content/salas";
import { metalOf } from "../metal";
import { LINGOTES_QUIERE } from "../../content/metal";
import { gremiosOf } from "../gremios/index";
import { reservaHierro } from "../gremios/horno-alto";
import { TEMPLE_DESDE } from "../../content/gremios";
import { dificultadDeSim } from "../enfermeria/muerte";
import { HechoTipo } from "../cronica/api";

export const SALAS_BLOB = "salas";
/**
 * FORMAT 2 (parte 2): la pieza guarda quién la hizo a su gusto (`suyo`) y la tarea, la mudanza (k 2) y su `suyo`.
 * FORMAT 3 (taller y despensa completos, 2026-12-25): mismas filas; las piezas pueden ser tajos y anaqueles (formas 27 y
 * 28), que una versión anterior no conoce. El 2 y el 1 cargan igual.
 * FORMAT 4 (parte 3, "Mejorar hasta el Asentamiento", 2026-12-25): la tarea suma al final `tr` (1: lleva a otra sala
 * una pieza vieja que se cambió; no se paga ni se devuelve entera) y su material se elige al empezar (madera o barro
 * cocido; −1 = piedra, que se elige al tallar como antes); las piezas pueden ser camas de madera (forma 29, en la
 * casilla del jergón). El 3, el 2 y el 1 cargan igual (`tr` = 0).
 * FORMAT 5 (parte 4, "Perder y recordar", 2026-12-26): la pieza suma al final su historia (`h`: bits H_*), de quién
 * la heredó (`de`) y hasta cuándo está apagada (`ap`, solo lámparas); la pieza guardada sin lugar tiene sala y casilla
 * −1. La tarea suma `h` y `de` (lo viejo con historia que va a otra sala no se desarma). Nuevo `dg`: las salas que
 * eran dignas ayer. Del 1 al 4 cargan igual (sin historia).
 * FORMAT 6 (parte 5, "Del Bronce en adelante", 2026-12-26): mismas filas; el escalón de la pieza puede ser el de la
 * madera torneada, los herrajes, el bronce, el hierro, la luz blanca o el vidrio (que una versión anterior no conoce), y
 * la despensa puede tener su vasija vidriada o de vidrio (forma 7). La tarea que talla guarda desde el principio el
 * escalón elegido (antes era 0 hasta tallar). Del 1 al 5 cargan igual.
 */
const FORMAT = 6;

/**
 * El número del objeto de sala en la vista (OBJ_SALA): tinte del material × 256 + forma × 8 + grado; parte 5, más
 * 4096 × los escalones que el material no dice (1 la madera torneada o los herrajes; 1 vidriada, 2 de vidrio). Las piezas
 * de antes suman 0: su número no cambia. Lo leen los dibujos (2D y 3D) con `n >> 12` y `(n >> 8) & 15`.
 */
export function nSala(f: number, mat: number, esc: number, g: number): number {
  const tinte = MATERIALES[mat]?.tinte ?? 0;
  const extra = mat >= 0 ? Math.max(0, esc - escalonDe(f, mat)) : 0;
  return extra * 4096 + tinte * 256 + f * 8 + g;
}
/** Parte 4: la historia de una pieza (bits de `Pieza.h`). */
export const H_PRIMERA = 1,
  H_HEREDADA = 2,
  H_MEMORIA = 4;
/** Causas de una pérdida (parte 4). */
export type CausaPerdida = "fuego" | "agua" | "robo" | "pelea";
/** Mudanzas (tarea k 2): `f` es el tipo de objeto de vista.ts, o una de estas. */
const MUDA_CAMA = -2,
  MUDA_RINCON = -3;
/** Cada cuánto se mira qué tallar y se cuidan los trabajos (ticks). */
export const SALAS_PERIODO = 50;
/** Nodos de búsqueda al mandar a alguien (como la enfermería). */
const NODOS = 6000;
/**
 * Tipos de sala que se reconocen por su tipo. El dormitorio (parte 2) da su rectángulo, pero su función la siguen
 * diciendo sus camas (sin camas, Ninguno, como siempre).
 */
const RECONOCIDAS: Readonly<Partial<Record<number, CuartoFn>>> = {
  [SalaTipo.Comedor]: CuartoFn.Comedor,
  [SalaTipo.Dormir]: CuartoFn.Ninguno,
  [SalaTipo.Despensa]: CuartoFn.Despensa,
  [SalaTipo.Taller]: CuartoFn.Taller,
  [SalaTipo.Curar]: CuartoFn.Curar,
};
/** El primer momento: la primera mesa del comedor. */
const H_MESA = 1;
/** Parte 4: la primera sala digna (va a la crónica). */
const H_DIGNA = 2;

/** Una pieza puesta en su sala. */
export interface Pieza {
  id: number;
  sala: number;
  f: number;
  mat: number;
  g: number;
  esc: number;
  autor: number;
  dia: number;
  pos: number;
  /** Máxima libertad: la persona que la talló a su gusto para su dormitorio (−1: del equipo). Parte 4: su dueño (heredero). */
  suyo: number;
  /** Parte 4: su historia (bits H_*), de quién la heredó (−1) y hasta qué tick está apagada (lámparas; 0). */
  h: number;
  de: number;
  ap: number;
}

/**
 * Lo que está en marcha: tallar (k 0, en el puesto `t`), llevar (k 1, a la casilla `t` de la sala) o mudar a la sala
 * lo que quedó afuera (k 2: `f` es el objeto, o MUDA_CAMA / MUDA_RINCON; `t`, la casilla de la sala).
 */
interface Tarea {
  k: 0 | 1 | 2;
  sala: number;
  f: number;
  t: number;
  /** Pieza que reemplaza (id) o −1. */
  swap: number;
  desde: number;
  /** Lo tallado (solo k 1). */
  mat: number;
  g: number;
  esc: number;
  autor: number;
  dia: number;
  /** Máxima libertad: lo talla a su gusto esta persona (−1: del equipo). */
  suyo: number;
  /** Parte 3: 1 si lleva a otra sala una pieza vieja (k 1; no es nueva: perderla no devuelve lo que llevó). */
  tr: number;
  /** Parte 4: la historia de lo que lleva (bits H_*) y de quién la heredó. */
  h: number;
  de: number;
}

/** Parte 3: lo que se elige hacer (sala, forma, pieza que reemplaza, material: −1 piedra) y si es un cambio de la estación. */
interface Pick {
  s: Sala;
  f: number;
  swap: number;
  mat: number;
  /** Parte 5: el escalón elegido (la madera torneada no se deduce del material). */
  esc: number;
  suyo?: number;
  cambio?: boolean;
}

interface Saved {
  v: number;
  n: number;
  h: number;
  pz?: number[][];
  tr?: number[][];
  ok?: number[];
  no?: number[][];
  cam?: number[][];
  me?: number[][];
  ca?: number[];
  es?: number;
  dg?: number[];
}

const modules = new WeakMap<Sim, Salas>();

export function salasOf(sim: Sim): Salas | undefined {
  return modules.get(sim);
}

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

export class Salas {
  piezas: Pieza[] = [];
  tareas: Tarea[] = [];
  /** Preguntan todo: salas con el sí. */
  ok = new Set<number>();
  /** Preguntan todo: "Todavía no" hasta el tick. */
  no = new Map<number, number>();
  /** Estación del último cambio por sala (mejorar, una vez por estación). */
  cam = new Map<number, number>();
  /** La mejor sala del día de cada persona: día × 4 + tramo. */
  me = new Map<number, number>();
  /** La carta pendiente [id de la carta, sala]. */
  carta: [number, number] | null = null;
  /** Desde cuándo se espera al mejor artesano (−1: nadie espera). */
  espera = -1;
  hitos = 0;
  nextId = 1;
  /** Parte 4: las salas que estaban dignas en la última mirada del día (para decir cuándo envejecen). */
  dignas = new Set<number>();
  /** Fila "Equipar" parada (lo guarda la autonomía). */
  private parada = false;
  private guardado = false;
  version = 0;

  constructor(
    readonly sim: Sim,
    private readonly st: SystemsState,
    private readonly pf: PathFinder,
  ) {}

  // ---------------------------------------------------------------- lectura

  /** La sala hecha de la casilla, si es de las que se reconocen. */
  salaReconocida(pos: number): Sala | undefined {
    const s = cavaOf(this.sim)?.hechaEn(pos);
    return s && RECONOCIDAS[s.t] !== undefined ? s : undefined;
  }

  /** La sala de la casilla para la geometría de obras.ts (null si no es de las que se reconocen). */
  geoDe(pos: number): { t: number; celdas: readonly number[]; fn: number } | null {
    const s = this.salaReconocida(pos);
    return s ? { t: s.t, celdas: s.celdas, fn: RECONOCIDAS[s.t]! } : null;
  }

  /** La pieza con ese id, o undefined (systems/cuidados.ts lleva su desgaste por id). */
  piezaPorId(id: number): Pieza | undefined {
    return this.piezas.find((p) => p.id === id);
  }

  /** Las piezas del equipo de la sala (sin las camas de madera, que van debajo de los jergones: `camasDe`). */
  piezasDe(sala: number): Pieza[] {
    return this.piezas.filter((p) => p.sala === sala && p.f !== FORMA_CAMA);
  }

  /** Parte 3: las camas de madera de la sala (una por jergón, en su casilla). */
  camasDe(sala: number): Pieza[] {
    return this.piezas.filter((p) => p.sala === sala && p.f === FORMA_CAMA);
  }

  /** Parte 3: ¿el jergón de la casilla `i` tiene su cama de madera? (lo dibujan obras.ts y la vista 3D) */
  camaMaderaEn(i: number): boolean {
    for (const p of this.piezas) if (p.f === FORMA_CAMA && p.pos === i) return true;
    return false;
  }

  /** Parte 5: el escalón de la cama del jergón de la casilla `i` (0 sin cama; 1 de madera; 2 torneada), para el dibujo. */
  camaEscEn(i: number): number {
    for (const p of this.piezas) if (p.f === FORMA_CAMA && p.pos === i) return Math.max(1, p.esc);
    return 0;
  }

  /** Parte 3: las casillas de los jergones hechos de la sala (los nichos no llevan cama de madera). */
  jergonesDe(s: Sala): number[] {
    const ob = obrasOf(this.sim);
    if (!ob) return [];
    const out: number[] = [];
    for (const i of s.celdas) if (this.esJergon(i)) out.push(i);
    return out;
  }

  private esJergon(i: number): boolean {
    const o = obrasOf(this.sim)?.obraAt(i);
    return !!o && o.tipo === ObraTipo.Jergon && o.estado === ObraEstado.Hecha && o.camas.includes(i);
  }

  /** Parte 3: el jergón de la sala sin cama de madera (ni una en camino), libre de trabajos; −1 si ninguno. */
  destinoCama(s: Sala, salvo: Tarea | null = null): number {
    for (const i of this.jergonesDe(s)) {
      if (this.camaMaderaEn(i) || this.st.jobs.jobAt[i] >= 0) continue;
      if (this.tareas.some((t) => t !== salvo && t.k === 1 && t.f === FORMA_CAMA && t.t === i)) continue;
      return i;
    }
    return -1;
  }

  /**
   * Parte 3: ¿la colonia ya sabe hacer camas de madera y a esta sala le falta alguna? (cuántas tiene y cuántas van)
   * Parte 5: cuenta solo las del mejor escalón que saben (sabiendo tornear, la cama de madera lisa es "de antes").
   */
  private camasFaltan(s: Sala): { tiene: number; total: number } {
    const mejor = s.t === SalaTipo.Dormir ? this.mejorHacible(FORMA_CAMA) : 0;
    if (mejor < 1) return { tiene: 0, total: 0 };
    const js = this.jergonesDe(s);
    let n = 0;
    for (const i of js) if (this.camaEscEn(i) >= mejor) n++;
    return { tiene: n, total: js.length };
  }

  /** Parte 5: "una cama de madera", "dos camas torneadas" (lo que le falta al dormitorio para estar al día). */
  private faltaCamasTxt(n: number): string {
    return this.mejorHacible(FORMA_CAMA) >= 2 ? SALAS.cuantos(n, "cama torneada", "camas torneadas", "la") : SALAS.faltaCamas(n);
  }

  /** Parte 5: lo que entra en la sala solo cuando saben hacerlo (la vasija vidriada de la despensa), si ya lo saben. */
  private extrasDe(s: Sala): EquipoDef[] {
    const ex = EXTRA_SALA[s.t];
    return ex ? ex.filter((d) => this.mejorHacible(d.f) >= (d.desde ?? 0)) : [];
  }

  /** Parte 5: lo que le falta de `extrasDe` (formas que no tiene, ni tallándose). */
  private extrasFaltan(s: Sala): EquipoDef[] {
    const ps = this.piezasDe(s.id);
    return this.extrasDe(s).filter((d) => !ps.some((p) => p.f === d.f) && !this.tareas.some((t) => t.sala === s.id && t.f === d.f));
  }

  private equipoDe(s: Sala): readonly EquipoDef[] {
    return EQUIPO[s.t] ?? [];
  }

  private totalDe(s: Sala): number {
    let n = 0;
    for (const d of this.equipoDe(s)) n += d.n;
    return Math.min(PIEZAS_POR_SALA, n);
  }

  /** ¿La casilla es de una sala hecha del tipo `t`? */
  private enSalaDe(i: number, t: number): boolean {
    return i >= 0 && cavaOf(this.sim)?.hechaEn(i)?.t === t;
  }

  /** Cuántas de una cosa del equipo tiene la sala: piezas talladas, objetos que ya existían o camas de curar. */
  private cuentaDef(s: Sala, d: EquipoDef, ps: readonly Pieza[]): number {
    let n = 0;
    if (d.obj !== undefined) {
      const vi = vistaOf(this.sim);
      if (vi) for (const o of vi.objs) if (o.t === d.obj && s.celdas.includes(o.pos)) n++;
    } else if (d.cama) {
      const en = enfermeriaOf(this.sim);
      if (en) for (const c of en.camasPos()) if (s.celdas.includes(c)) n++;
    } else {
      for (const p of ps) if (p.f === d.f && p.suyo < 0 && !this.apagada(p)) n++;
      if (d.tambien !== undefined) n += this.objsEn(s, d.tambien);
    }
    return Math.min(d.n, n);
  }

  /** Cuántos objetos de vista.ts del tipo `t` hay en la sala. */
  private objsEn(s: Sala, t: number): number {
    const vi = vistaOf(this.sim);
    let n = 0;
    if (vi) for (const o of vi.objs) if (o.t === t && s.celdas.includes(o.pos)) n++;
    return n;
  }

  /** Cuánto del equipo tiene la sala (lo hecho a gusto de alguien no cuenta: es de más). */
  private tieneDe(s: Sala, ps: readonly Pieza[]): number {
    let n = 0;
    for (const d of this.equipoDe(s)) n += this.cuentaDef(s, d, ps);
    return Math.min(this.totalDe(s), n);
  }

  /** El nombre de una cosa del equipo (su forma, o el nombre propio de lo que se muda). */
  private nomDe(d: EquipoDef): { nombre: string; plural: string; art: "el" | "la" } {
    if (d.nom) return d.nom;
    const fd = FORMAS[d.f];
    return { nombre: fd?.nombre ?? "pieza", plural: fd?.plural ?? "piezas", art: fd?.art === "la" ? "la" : "el" };
  }

  /** Parte 4: ¿la lámpara está apagada (el agua)? No alumbra ni cuenta en el equipo hasta que se seca. */
  apagada(p: Pieza): boolean {
    return p.ap > this.sim.tick;
  }

  /** ¿Hay una lámpara de sala en estas casillas? (cuenta como luz en el taller y el cuarto de curar) */
  luzEn(tiles: ArrayLike<number>): boolean {
    for (const p of this.piezas) {
      if (p.f !== FORMA_LAMPARA || this.apagada(p)) continue;
      for (let k = 0; k < tiles.length; k++) if (tiles[k] === p.pos) return true;
    }
    return false;
  }

  /**
   * Taller y despensa completos: ¿hay un tajo de sala en estas casillas? Para el taller deducido de obras.ts es su pieza
   * (como el banco pulido): con la lámpara y la piedra a mano, el taller queda completo y suma al tallar.
   */
  tajoEn(tiles: ArrayLike<number>): boolean {
    for (const p of this.piezas) {
      if (p.f !== FORMA_TAJO) continue;
      for (let k = 0; k < tiles.length; k++) if (tiles[k] === p.pos) return true;
    }
    return false;
  }

  /**
   * Taller y despensa completos: lo que deja de pudrirse (%) con una despensa cuidada o digna (sus anaqueles alejan la
   * comida del suelo). Se mira cada vez (vista.ts lo suma a lo que conserva): nada guardado aparte.
   */
  conservaSala(): number {
    const cv = cavaOf(this.sim);
    if (!cv || !this.piezas.length) return 0;
    for (const s of cv.salas) {
      if (s.t !== SalaTipo.Despensa || cv.estadoSala(s.id) !== "hecha") continue;
      if (!this.piezas.some((p) => p.sala === s.id && p.f === FORMA_ANAQUEL)) continue;
      // Parte 5: la vasija vidriada o de vidrio no rezuma: un poco más.
      const vidrio = this.piezas.some((p) => p.sala === s.id && p.f === Forma.Vasija && p.esc >= 1);
      if (this.confort(s, false).tramo >= Tramo.Cuidado) return CONSERVA_ANAQUELES + (vidrio ? CONSERVA_VIDRIO : 0);
    }
    return 0;
  }

  /** El escalón más alto de la forma que la colonia sabe hacer y este módulo hace (piedra; desde la parte 3, madera y barro). */
  private mejorHacible(f: number): number {
    const es = ESCALONES[f];
    if (!es) return 0;
    let k = 0;
    for (let j = 1; j < es.length; j++) if (CLASES_QUE_SE_HACEN.includes(es[j].clase) && (!es[j].saber || this.sabe(es[j].saber))) k = j;
    return k;
  }

  /** Sin el módulo del saber nadie sabe nada nuevo (antes daba lo mismo: solo se hacía la piedra, que no pide saber). */
  private sabe(clave: string): boolean {
    return this.sim.saber?.unlocked(clave) ?? false;
  }

  /**
   * Parte 3: el mejor escalón de la forma `f` que se puede pagar hoy, con su material (−1 = piedra, que se elige al
   * tallar; MAT_MADERA; MAT_ARCILLA para la lámpara de barro cocido). La madera y el barro gastan leña que sobra; la
   * piedra, `piedra` de la que sobra. null si nada alcanza. `minEsc`: no bajar de este escalón. Parte 5: los escalones
   * de COSTO_ESCALON (la madera torneada, los herrajes, el bronce, el hierro, la luz blanca, el vidrio) piden lo suyo, y
   * el metal solo el que sobra (lo de las herramientas y las armas va primero).
   */
  private hacible(f: number, piedra: number, minEsc = 0): { esc: number; mat: number } | null {
    const es = ESCALONES[f];
    for (let k = this.mejorHacible(f); k >= minEsc; k--) {
      // Parte 5: un escalón de en medio que no saben (el barro cocido, sabiendo solo el bronce) se salta.
      if (k > 0 && es?.[k]?.saber && !this.sabe(es[k].saber)) continue;
      const ce = COSTO_ESCALON[f]?.[k];
      if (ce) {
        if (this.alcanza(ce)) return { esc: k, mat: ce.mat };
        continue;
      }
      const c = es ? es[k]?.clase : "piedra";
      if (c === "piedra") {
        if (this.sobra() >= piedra) return { esc: k, mat: -1 };
      } else if (c === "madera" || c === "arcilla") {
        if (this.sobraLena() >= (LENA_PIEZA[f] ?? 1)) return { esc: k, mat: c === "madera" ? MAT_MADERA : MAT_ARCILLA };
      }
    }
    return null;
  }

  /** Parte 5: ¿sobra todo lo que pide este escalón? */
  private alcanza(c: CostoEscalon): boolean {
    if ((c.piedra ?? 0) > 0 && this.sobra() < c.piedra!) return false;
    if ((c.lena ?? 0) > 0 && this.sobraLena() < c.lena!) return false;
    if ((c.bronce ?? 0) > 0 && this.bronceSobra() < c.bronce!) return false;
    if ((c.hierro ?? 0) > 0 && this.hierroSobra() < c.hierro!) return false;
    return true;
  }

  /**
   * Parte 5: los lingotes de bronce que sobran para las salas. La fundición deja de fundir con LINGOTES_QUIERE guardados
   * (de ahí salen las herramientas y las armas): solo con el almacén lleno se toma uno (el horno vuelve a fundir), y
   * nunca el cobre solo. Menos lo que ya se va a gastar en piezas en marcha.
   */
  bronceSobra(): number {
    const mo = metalOf(this.sim);
    if (!mo) return 0;
    const pend = this.pendiente("bronce");
    const bronce = mo.lingotes.bronce + mo.lingotes.bronce_gris;
    return Math.min(bronce, mo.lingotesTotal() - (LINGOTES_QUIERE - 1)) - pend;
  }

  /**
   * Parte 5: los lingotes de hierro que sobran: el horno bajo deja de trabajar con `reservaHierro` guardado (las
   * herramientas y las armas de hierro); solo con eso lleno se toma uno, y nunca los que se guardan para el temple.
   */
  hierroSobra(): number {
    const g = gremiosOf(this.sim);
    if (!g) return 0;
    const guarda = Math.max(reservaHierro(g) - 1, g.sabe("agua_que_endurece") ? TEMPLE_DESDE : 0);
    return g.hierro - guarda - this.pendiente("hierro");
  }

  /** Parte 5: lo que ya pide lo que se talla (bronce, hierro o leña). */
  private pendiente(k: "bronce" | "hierro" | "lena"): number {
    let n = 0;
    for (const t of this.tareas) if (t.k === 0) n += this.costoDe(t.sala, t.f, t.mat, t.esc)[k];
    return n;
  }

  /**
   * Lo que lleva una pieza de la forma `f` en el material `mat` y el escalón `esc` (−1 o una piedra: la piedra de su
   * equipo). Parte 5: el escalón que tiene su costo propio (COSTO_ESCALON) lo pide; lo de antes, como siempre.
   */
  private costoDe(sala: number, f: number, mat: number, esc: number): { piedra: number; lena: number; bronce: number; hierro: number } {
    const ce = mat >= 0 ? COSTO_ESCALON[f]?.[Math.max(esc, escalonDe(f, mat))] : undefined;
    if (ce && ce.mat === mat) return { piedra: ce.piedra ?? 0, lena: ce.lena ?? 0, bronce: ce.bronce ?? 0, hierro: ce.hierro ?? 0 };
    if (mat === MAT_MADERA || mat === MAT_ARCILLA) return { piedra: 0, lena: LENA_PIEZA[f] ?? 1, bronce: 0, hierro: 0 };
    return { piedra: this.defDe(sala, f)?.piedra ?? 0, lena: 0, bronce: 0, hierro: 0 };
  }

  /**
   * Devuelve lo que llevó una pieza (entera, o la mitad al desarmarla; el barro cocido no devuelve leña). Parte 5: el
   * metal vuelve a su almacén (la mitad de un lingote no vuelve: se pierde en el desarme).
   */
  private devolver(sala: number, f: number, mat: number, esc: number, mitad: boolean): void {
    const c = this.costoDe(sala, f, mat, esc);
    if (c.piedra) this.sim.stock.stone += mitad ? Math.floor(c.piedra / 2) : c.piedra;
    if (c.lena && mat !== MAT_ARCILLA) {
      const sa = stoneAgeOf(this.sim);
      if (sa) sa.fuel += mitad ? Math.floor(c.lena / 2) : c.lena;
    }
    const b = mitad ? Math.floor(c.bronce / 2) : c.bronce;
    const mo = b > 0 ? metalOf(this.sim) : undefined;
    if (mo) {
      mo.lingotes[mat === MAT_BRONCE_GRIS ? "bronce_gris" : "bronce"] += b;
      mo.version++;
    }
    const h = mitad ? Math.floor(c.hierro / 2) : c.hierro;
    const g = h > 0 ? gremiosOf(this.sim) : undefined;
    if (g) {
      g.hierro += h;
      g.version++;
    }
  }

  /** Parte 5: toma el metal de la pieza (al tallar). ¿Alcanzó? */
  private tomarMetal(c: { bronce: number; hierro: number }): { ok: boolean; mat: number } {
    let mat = -1;
    if (c.bronce > 0) {
      const mo = metalOf(this.sim);
      if (!mo || this.bronceSobra() < 0 || mo.lingotes.bronce + mo.lingotes.bronce_gris < c.bronce) return { ok: false, mat };
      for (let k = 0; k < c.bronce; k++) {
        const de = mo.lingotes.bronce > 0 ? "bronce" : "bronce_gris";
        mo.lingotes[de]--;
        mat = de === "bronce" ? MAT_BRONCE : MAT_BRONCE_GRIS;
      }
      mo.version++;
    }
    if (c.hierro > 0) {
      const g = gremiosOf(this.sim);
      if (!g || this.hierroSobra() < 0 || g.hierro < c.hierro) return { ok: false, mat };
      g.hierro -= c.hierro;
      g.version++;
    }
    return { ok: true, mat };
  }

  /** ¿La sala es bella? (losas o paredes pulidas en la mitad, un grabado o una pieza fina o mejor). Qué, o "". */
  private bello(s: Sala, tiles: readonly number[]): string {
    for (const p of this.piezasDe(s.id)) if (p.g >= Grado.Fino) return `${FORMAS[p.f]?.nombre ?? "pieza"} ${gradoDe(p.f, p.g)}`;
    const co = construirOf(this.sim);
    if (!co) return "";
    const m = this.sim.map;
    const W = m.w,
      plane = W * m.h;
    let suelo = 0,
      paredes = 0,
      pul = 0;
    for (const i of tiles) {
      if (co.pulida(i) || co.losa(i)) suelo++;
      if (co.grabados.has(i)) return "un grabado";
      const x = i % W,
        y = Math.floor((i % plane) / W);
      for (let d = 0; d < 4; d++) {
        const xx = x + DX[d],
          yy = y + DY[d];
        if (xx < 0 || yy < 0 || xx >= W || yy >= m.h) continue;
        const nb = i + DX[d] + DY[d] * W;
        const tt = m.tiles[nb];
        if (tt !== Tile.Rock && tt !== Tile.Ore) continue;
        paredes++;
        if (co.pulida(nb)) {
          pul++;
          if (co.grabados.has(nb)) return "un grabado";
        }
      }
    }
    if (tiles.length && suelo * 2 >= tiles.length) return "suelo de losas o pulido";
    if (paredes && pul * 2 >= paredes) return "paredes pulidas";
    return "";
  }

  /** Las molestias de la sala (cada una baja un paso): humo, agua, apretados, tumba, sucio. */
  private molestias(s: Sala, tiles: readonly number[]): (keyof typeof SALAS.molestia)[] {
    const sim = this.sim;
    const m = sim.map;
    const ob = obrasOf(sim);
    const out: (keyof typeof SALAS.molestia)[] = [];
    if (tiles.length && ob?.humoHook && ob.humoHook(tiles[0]) > 0) out.push("humo");
    const W = m.w,
      plane = W * m.h;
    let agua = false;
    for (const i of tiles) {
      const x = i % W,
        y = Math.floor((i % plane) / W);
      for (let d = 0; d < 4 && !agua; d++) {
        const xx = x + DX[d],
          yy = y + DY[d];
        if (xx < 0 || yy < 0 || xx >= W || yy >= m.h) continue;
        if (m.tiles[i + DX[d] + DY[d] * W] === Tile.Water) agua = true;
      }
      if (agua) break;
    }
    if (agua) out.push("agua");
    if (s.t === SalaTipo.Comedor) {
      const n = cavaOf(sim)?.hechas(SalaTipo.Comedor).length ?? 1;
      if (sim.agents.alive > COMEDOR_POR * Math.max(1, n)) out.push("apretados");
    } else if (s.t === SalaTipo.Dormir) {
      // Parte 2: muy apretados si hay más de una cama por cada dos casillas (y al menos tres).
      let camas = 0;
      for (const i of tiles) {
        const o = ob?.obraAt(i);
        // Solo camas de verdad (jergones y nichos hechos): ni la hoguera pedida ni el rincón de tallado.
        if (o && (o.tipo === ObraTipo.Jergon || o.tipo === ObraTipo.Nicho) && o.estado === ObraEstado.Hecha && o.camas.includes(i)) camas++;
      }
      if (camas >= 3 && camas * 2 > tiles.length) out.push("apretados");
    }
    const vi = vistaOf(sim);
    if (vi)
      for (const i of tiles) {
        const o = vi.objetoEn(i);
        if (o && (o.t === OBJ_PIEDRA || o.t === OBJ_TUMBA)) {
          out.push("tumba");
          break;
        }
      }
    if (this.suciedadHook?.(tiles)) out.push("sucio");
    if (this.gastadoHook?.(s, tiles)) out.push("gastado");
    return out;
  }

  /**
   * El confort de la sala `s` (los cuatro nombres de siempre). Pelado: nada del equipo; sencillo: algo; cuidado:
   * completo; digno: completo, al día con lo que saben hacer y bello. Cada molestia baja un paso, nunca bajo pelado.
   */
  confort(s: Sala, texto: boolean, tiles?: readonly number[]): CalidadInfo & { alDia: boolean; bello: string; mol: (keyof typeof SALAS.molestia)[]; tiene: number; total: number } {
    const ts = tiles ?? s.celdas.slice(1).filter((c) => this.sim.map.walkable(c));
    const ps = this.piezasDe(s.id);
    const total = this.totalDe(s);
    const tiene = this.tieneDe(s, ps);
    let alDia = true;
    // Parte 4: lo heredado y lo hecho a gusto de alguien no envejece (es de una persona, no del equipo).
    for (const p of ps) if (p.esc < this.mejorHacible(p.f) && !this.dePersona(p)) alDia = false;
    // Parte 3: lo digno envejece también por las camas: sabiendo hacerlas de madera, un jergón en el suelo es "de antes".
    const cm = this.camasFaltan(s);
    if (cm.tiene < cm.total) alDia = false;
    // Parte 5: sabiendo vidriar o soplar el vidrio, la despensa sin su vasija no está al día.
    if (this.extrasDe(s).some((d) => !ps.some((p) => p.f === d.f))) alDia = false;
    const bello = tiene >= total ? this.bello(s, ts) : "";
    const base = tiene <= 0 ? Tramo.Pelado : tiene < total ? Tramo.Sencillo : alDia && bello ? Tramo.Digno : Tramo.Cuidado;
    const mol = this.molestias(s, ts);
    const tramo = Math.max(Tramo.Pelado, base - mol.length) as Tramo;
    const causas: string[] = [];
    let sube = "";
    if (texto) {
      causas.push(`${tiene > 0 ? "+" : "·"} ${SALAS.causaEquipo(tiene, total)}`);
      if (tiene >= total) causas.push(`${alDia ? "+" : "·"} ${alDia ? SALAS.causaAlDia : SALAS.causaViejo}`);
      if (bello) causas.push(`+ ${SALAS.causaBello(bello)}`);
      for (const k of mol) causas.push(`−1 ${SALAS.molestiaCausa[k]}`);
      if (tramo < Tramo.Digno) {
        const falta = this.falta(s, ps, total, alDia, bello, mol);
        if (falta.length) sube = CALIDAD.sube(falta[0]);
      }
    }
    return {
      tramo,
      nombre: CALIDAD.tramo[tramo],
      puntos: tramo,
      causas,
      sube,
      efecto: this.daDe(s.t, tramo),
      alDia,
      bello,
      mol,
      tiene,
      total,
    };
  }

  /** La línea "Da" de la sala por su tipo y su tramo. */
  private daDe(t: number, tramo: Tramo): string {
    const da = SALAS.da;
    const l =
      t === SalaTipo.Comedor ? da.comedor : t === SalaTipo.Dormir ? da.dormir : t === SalaTipo.Taller ? da.taller : t === SalaTipo.Curar ? da.curar : t === SalaTipo.Despensa ? da.despensa : null;
    return l ? l[tramo] : CALIDAD.efecto[tramo];
  }

  /** Lo que le falta a la sala para digno, en orden (las molestias primero). */
  private falta(s: Sala, ps: Pieza[], total: number, alDia: boolean, bello: string, mol: (keyof typeof SALAS.molestia)[]): string[] {
    const out: string[] = mol.map((k) => SALAS.molestia[k]);
    if (this.tieneDe(s, ps) < total) {
      const faltan: string[] = [];
      for (const d of this.equipoDe(s)) {
        const n = d.n - this.cuentaDef(s, d, ps);
        const nm = this.nomDe(d);
        if (n > 0) faltan.push(SALAS.cuantos(n, nm.nombre, nm.plural, nm.art));
      }
      if (faltan.length) out.push(juntarY(faltan));
    } else {
      if (!alDia) {
        const viejas = ps.filter((p) => p.esc < this.mejorHacible(p.f) && !this.dePersona(p)).map((p) => `${FORMAS[p.f].art} ${FORMAS[p.f].nombre}`);
        const cm = this.camasFaltan(s);
        if (cm.tiene < cm.total) viejas.push(this.faltaCamasTxt(cm.total - cm.tiene));
        if (viejas.length) out.push(SALAS.alDia(juntarY(viejas)));
        for (const d of this.extrasDe(s))
          if (!ps.some((p) => p.f === d.f)) out.push(SALAS.faltaExtra(`${FORMAS[d.f]?.art === "la" ? "una" : "un"} ${this.nomEsc(d.f, this.mejorHacible(d.f))}`));
      }
      if (!bello) out.push(SALAS.bello);
    }
    return out;
  }

  /** La tarjeta de la sala (Tiene, Le falta para digno, Da), para `ObraInfo.sala`. */
  tarjeta(s: Sala): ObraInfo["sala"] | null {
    if (!EQUIPO[s.t]) return null;
    const c = this.confort(s, true);
    const ps = this.piezasDe(s.id);
    const nm = (id: number) => (id >= 0 ? (this.sim.names[id] ?? "").split(" ")[0] : "");
    const tiene = ps.map(
      (p) =>
        this.piezaTxt(p.f, p.mat, p.esc, gradoDe(p.f, p.g), nm(p.autor)) +
        (p.de >= 0 ? `, ${PERDER.heredada(nm(p.de))}` : p.suyo >= 0 ? `, ${SALAS.suyoTarjeta(nm(p.suyo))}` : ""),
    );
    // Lo que se mudó a la sala (vasijas, banco, repisa, rincón del curandero, camas de curar).
    for (const d of this.equipoDe(s)) {
      if (d.obj === undefined && !d.cama) continue;
      const n = this.cuentaDef(s, d, ps);
      if (n > 0) tiene.push(SALAS.cuantos(n, this.nomDe(d).nombre, this.nomDe(d).plural, this.nomDe(d).art));
    }
    // Taller y despensa completos: lo que se mudó sin ser del equipo (el banco pulido, los estantes, las vasijas).
    const otros: number[] = [];
    for (const d of this.equipoDe(s)) if (d.tambien !== undefined) otros.push(d.tambien);
    for (const t of MUDA_TAMBIEN[s.t] ?? []) otros.push(t);
    for (const t of otros) {
      const n = this.objsEn(s, t);
      const nm = NOM_MUDA[t];
      if (n > 0 && nm) tiene.push(t === OBJ_ESTANTES ? `${nm.art === "la" ? "las" : "los"} ${nm.nombre}` : SALAS.cuantos(n, nm.nombre, nm.plural, nm.art));
    }
    // Parte 3: las camas de madera del dormitorio (cuántas de cuántos jergones).
    const cm = this.camasDe(s.id).length;
    if (cm > 0) {
      tiene.push(SALAS.camas(cm, Math.max(cm, this.jergonesDe(s).length)));
      // Parte 5: cuántas de esas son torneadas.
      const tor = this.camasDe(s.id).filter((p) => p.esc >= 2).length;
      if (tor > 0) tiene.push(SALAS.cuantos(tor, "torneada", "torneadas", "la"));
    }
    const falta = c.tramo >= Tramo.Digno ? [] : this.falta(s, ps, c.total, c.alDia, c.bello, c.mol);
    return { tramo: c.tramo, nombre: CALIDAD.tramo[c.tramo], tiene: tiene.length ? tiene : [SALAS.nada], falta, da: c.efecto };
  }

  /** Gancho de obras.ts: el confort del cuarto de estas casillas, si es una sala que se equipa. */
  confortDe(tiles: Int32Array, texto: boolean): CalidadInfo | null {
    if (!tiles.length) return null;
    const s = cavaOf(this.sim)?.hechaEn(tiles[0]);
    if (!s || !EQUIPO[s.t]) return null;
    const c = this.confort(s, texto, Array.from(tiles));
    return { tramo: c.tramo, nombre: c.nombre, puntos: c.puntos, causas: c.causas, sube: c.sube, efecto: c.efecto };
  }

  /** Parte 2: dónde va un rincón de tallado nuevo: el taller cavado que ya tiene su lámpara (−1 si ninguno). */
  lugarRincon(): number {
    for (const s of this.salasEnOrden()) {
      if (s.t !== SalaTipo.Taller || !this.piezasDe(s.id).some((p) => p.f === FORMA_LAMPARA)) continue;
      const to = this.destino(s, -1);
      if (to >= 0) return to;
    }
    return -1;
  }

  /** Parte 2: la enfermería (se instala después) ve la lámpara del cuarto de curar como luz y prefiere esa sala. */
  engancharEnfermeria(): void {
    const en = enfermeriaOf(this.sim);
    if (!en) return;
    en.luzHook = (tiles) => this.luzEn(tiles);
    en.sitioSalaHook = (i) => (this.enSalaDe(i, SalaTipo.Curar) ? 200 : 0);
  }

  /** ¿La sala está sucia? (la limpieza de los quehaceres bajo SUCIA_BAJO; sin ellos, null). */
  suciedadHook: ((tiles: readonly number[]) => boolean) | null = null;
  /** Obras sin piedra (systems/cuidados.ts): la sala se ve descuidada (piezas gastadas, suelo flojo, jergón aplastado). */
  gastadoHook: ((s: Sala, tiles: readonly number[]) => boolean) | null = null;

  // ---------------------------------------------------------------- comer

  /** Acaba de comer en el comedor `s` (cava.ts): +1 si está cuidado, +3 si digno; cuenta la mejor sala del día. */
  comio(a: number, s: Sala): void {
    const sim = this.sim;
    const pp = sim.people;
    if (!pp || !EQUIPO[s.t]) return;
    const t = this.confort(s, false).tramo;
    if (t < Tramo.Cuidado) return;
    this.premiar(sim.agents.nameId[a], t, "comio_a_la_mesa", "comio_en_sala_digna");
  }

  /**
   * El pensamiento de la mejor sala del día (comedor o dormitorio): si hoy ya tuvo uno igual o mejor, nada; si este es
   * mejor, se olvidan los de cuidado y queda el digno.
   */
  private premiar(pid: number, t: number, cuidado: string, digno: string): void {
    const pp = this.sim.people;
    if (!pp) return;
    const dia = Math.floor(this.sim.tick / TICKS_PER_DAY);
    const prev = this.me.get(pid);
    if (prev !== undefined && Math.floor(prev / 4) === dia && prev % 4 >= t) return;
    if (t >= Tramo.Digno) {
      pp.olvidarThought?.(pid, "comio_a_la_mesa");
      pp.olvidarThought?.(pid, "desperto_en_cuarto_cuidado");
      pp.addThought(pid, digno);
    } else pp.addThought(pid, cuidado);
    this.me.set(pid, dia * 4 + t);
    this.registrar();
  }

  /**
   * Gancho del despertar (obras.ts): en un dormitorio cavado, +2 si está cuidado y +5 si es digno (la mejor sala del
   * día). Lo vacío no castiga: solo una molestia que lo deja pelado pesa (−4, como siempre). true si es un dormitorio.
   */
  despertar(pid: number, bed: number): boolean {
    const s = cavaOf(this.sim)?.hechaEn(bed);
    if (!s || s.t !== SalaTipo.Dormir || !EQUIPO[s.t]) return false;
    const c = this.confort(s, false);
    if (c.tramo >= Tramo.Cuidado) this.premiar(pid, c.tramo, "desperto_en_cuarto_cuidado", "lugar_hermoso");
    else if (c.tramo === Tramo.Pelado && c.mol.length) this.sim.people?.addThought(pid, "lugar_feo");
    return true;
  }

  // ---------------------------------------------------------------- decidir y despachar

  private nivel(): number {
    return obrasOf(this.sim)?.autonomia ?? Autonomia.Basico;
  }

  /** ¿Se equipa esta sala solo? (Preguntan: con el sí; Básico: el comedor y el dormitorio; Mucho: las cinco). */
  private puede(s: Sala): boolean {
    const n = this.nivel();
    if (n >= Autonomia.Mucho) return true;
    if (n >= Autonomia.Basico) return s.t === SalaTipo.Comedor || s.t === SalaTipo.Dormir;
    return this.ok.has(s.id);
  }

  /**
   * Las salas hechas que se equipan, en el orden en que se atienden: primero el comedor, después el dormitorio, el
   * cuarto de curar, el taller y la despensa; con heridos en la fila de la enfermería, el cuarto de curar adelante.
   */
  private salasEnOrden(): Sala[] {
    const cv = cavaOf(this.sim);
    if (!cv) return [];
    const en = enfermeriaOf(this.sim);
    const heridos = !!en && en.act && en.fila().length > 0;
    const rango = (t: number) => (heridos && t === SalaTipo.Curar ? -1 : ORDEN_SALAS.indexOf(t));
    return cv.salas.filter((s) => cv.estadoSala(s.id) === "hecha" && EQUIPO[s.t]).sort((a, b) => rango(a.t) - rango(b.t) || a.id - b.id);
  }

  /** Adultos vivos de la ciudad (los que pueden tallar). */
  private adultos(): number[] {
    const sim = this.sim;
    const ag = sim.agents;
    ag.tierLists();
    const out: number[] = [];
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead) continue;
      if (sim.people?.lifeStage?.(ag.nameId[a]) === 0) continue;
      out.push(a);
    }
    return out;
  }

  private artesania(a: number): number {
    const pp = this.sim.people;
    return pp ? pp.skillLevel(this.sim.agents.nameId[a], SKILL_ARTESANIA) | 0 : 0;
  }

  /** Piedra que sobra de la reserva (lo que piden los huertos y la reserva de siempre no se toca). */
  sobra(): number {
    const sim = this.sim;
    const au = autonomiaOf(sim);
    // La piedra de los huertos que faltan solo se aparta cuando la colonia los planta sola (desde "Hacen mucho").
    const need = au ? (au.activo() ? au.piedraFalta() : PIEDRA_RESERVA) : PIEDRA_RESERVA;
    let pend = 0;
    for (const t of this.tareas) if (t.k === 0) pend += t.mat < 0 ? (this.defDe(t.sala, t.f)?.piedra ?? 0) : this.costoDe(t.sala, t.f, t.mat, t.esc).piedra;
    // Parte 2: la piedra de lo que la obra larga ya marcó (sus losas y muros) no sobra: lo elegido de la estación va primero.
    const obra = obrasGrandesOf(sim)?.piedraPrometida() ?? 0;
    return Math.floor(sim.stock.stone) - need - pend - obra;
  }

  /**
   * Muros de verdad, parte 6: la cama de madera que se puede armar hoy para una casa (el mejor escalón que saben, de madera,
   * y la leña que lleva), si sobra la leña; null si no saben o no alcanza. Lo usa obras.ts (`camaCasaHook`).
   */
  camaCasa(): { esc: number; lena: number } | null {
    if (this.mejorHacible(FORMA_CAMA) < 1) return null;
    const lena = LENA_PIEZA[FORMA_CAMA] ?? 2;
    const h = this.hacible(FORMA_CAMA, 0, 1);
    return h && this.sobraLena() >= lena ? { esc: h.esc, lena } : null;
  }

  /**
   * Parte 3: la leña que sobra para las salas: lo guardado menos lo que piden sus hogueras (tres días cada una) o
   * LENA_RESERVA_SALAS, lo que sea más, y menos lo que ya se va a gastar en piezas de madera o barro en marcha.
   */
  sobraLena(): number {
    const sa = stoneAgeOf(this.sim);
    if (!sa) return 0;
    const hogueras = sa.hearthPos.length * FUEL_TARGET_DAYS * Math.ceil(TICKS_PER_DAY / FUEL_TICKS);
    let pend = 0;
    for (const t of this.tareas) if (t.k === 0 && t.mat >= 0) pend += this.costoDe(t.sala, t.f, t.mat, t.esc).lena;
    return Math.floor(sa.fuel) - Math.max(LENA_RESERVA_SALAS, hogueras) - pend;
  }

  private defDe(sala: number, f: number): EquipoDef | undefined {
    const s = this.salaPorId(sala);
    // Parte 5: lo que entra solo cuando saben hacerlo (la vasija vidriada) también es de la sala.
    return s ? (this.equipoDe(s).find((d) => d.f === f) ?? EXTRA_SALA[s.t]?.find((d) => d.f === f)) : undefined;
  }

  private salaPorId(id: number): Sala | undefined {
    return cavaOf(this.sim)?.salas.find((s) => s.id === id);
  }

  /**
   * Lo que falta tallar en la sala (formas), en el orden del equipo, sin contar lo que ya se talla o se lleva. Lo que
   * se muda (objetos y camas) no se talla. El tope de cuatro cuenta todo lo de la sala.
   */
  private faltanDe(s: Sala): number[] {
    const out: number[] = [];
    const ps = this.piezasDe(s.id);
    const nueva = (t: Tarea) => t.sala === s.id && t.k !== 2 && t.swap < 0 && t.f !== FORMA_CAMA;
    let hay = ps.length + this.tareas.filter(nueva).length;
    for (const d of this.equipoDe(s)) if (d.obj !== undefined || d.cama) hay += this.cuentaDef(s, d, ps);
    // Taller y despensa completos: el banco pulido que ya está en el taller vale por el tajo (no se talla otro).
    for (const d of this.equipoDe(s)) if (d.tambien !== undefined) hay += Math.min(d.n, this.objsEn(s, d.tambien));
    for (const d of this.equipoDe(s)) {
      if (d.obj !== undefined || d.cama) continue;
      const otros = d.tambien !== undefined ? this.objsEn(s, d.tambien) : 0;
      const ya = otros + ps.filter((p) => p.f === d.f && p.suyo < 0).length + this.tareas.filter((t) => nueva(t) && t.f === d.f && t.suyo < 0).length;
      for (let j = ya; j < d.n && hay < PIEZAS_POR_SALA; j++, hay++) out.push(d.f);
    }
    return out;
  }

  /**
   * Lo que quedó afuera y va a esta sala (parte 2): el objeto (vasijas, estantes, banco, repisa, rincón del curandero),
   * una cama de curar libre o el rincón de tallado (al taller, cuando tiene su lámpara: le da la luz; el banco y la
   * repisa van con él). Una mudanza a la vez por sala. null si nada.
   */
  private mudanzaDe(s: Sala): { f: number; t: number } | null {
    if (this.tareas.some((t) => t.sala === s.id && t.k === 2)) return null;
    const sim = this.sim;
    const vi = vistaOf(sim);
    if (!vi) return null;
    const ob = obrasOf(sim);
    const ps = this.piezasDe(s.id);
    const yaVa = (f: number) => this.tareas.some((t) => t.k === 2 && t.f === f);
    if (s.t === SalaTipo.Taller && ob) {
      const r = ob.rinconPos();
      if (r >= 0 && !this.enSalaDe(r, SalaTipo.Taller)) {
        // El rincón espera la lámpara (sin ella el taller cavado estaría a oscuras); el banco y la repisa, al rincón.
        if (!ps.some((p) => p.f === FORMA_LAMPARA) || yaVa(MUDA_RINCON)) return null;
        const to = this.destino(s, -1);
        return to >= 0 ? { f: MUDA_RINCON, t: to } : null;
      }
    }
    const objs: number[] = [];
    for (const d of this.equipoDe(s)) if (d.obj !== undefined) objs.push(d.obj);
    for (const d of this.equipoDe(s)) if (d.tambien !== undefined) objs.push(d.tambien);
    for (const t of MUDA_TAMBIEN[s.t] ?? []) objs.push(t);
    for (const t of objs) {
      if (yaVa(t)) continue;
      const o = vi.objs.find((x) => x.t === t && !this.enSalaDe(x.pos, s.t));
      if (!o) continue;
      const to = this.destino(s, -1);
      if (to < 0) return null;
      if (t === OBJ_ESTANTES && vi.sitioMaloHook?.(OBJ_ESTANTES, to)) continue;
      return { f: t, t: to };
    }
    if (this.equipoDe(s).some((d) => d.cama) && !yaVa(MUDA_CAMA)) {
      const en = enfermeriaOf(sim);
      const libre = en?.camasPos().find((c) => !this.enSalaDe(c, s.t) && en.camaSinNadie(c));
      if (libre !== undefined) {
        const to = this.destino(s, -1);
        if (to >= 0) return { f: MUDA_CAMA, t: to };
      }
    }
    return null;
  }

  /**
   * Máxima libertad: alguien con carácter (mucha imaginación) agrega algo suyo a su dormitorio completo, un arcón
   * tallado a su gusto, una vez. null si nadie o no hay lugar.
   */
  private suyoDe(salas: Sala[], ads: number[]): { s: Sala; f: number; a: number } | null {
    const sim = this.sim;
    const pe = sim.people;
    const ob = obrasOf(sim);
    if (!(pe instanceof People) || !ob) return null;
    let best = -1,
      bf = CARACTER_SUYO - 1;
    for (const a of ads) {
      const pid = sim.agents.nameId[a];
      const f = pe.facet[pid * NUM_FACETS + F.imaginacion];
      if (f <= bf || this.piezas.some((p) => p.suyo === pid) || this.tareas.some((t) => t.suyo === pid)) continue;
      const cama = ob.puestoDe(a);
      const s = cama >= 0 ? cavaOf(sim)?.hechaEn(cama) : undefined;
      if (!s || s.t !== SalaTipo.Dormir || !salas.includes(s)) continue;
      const ps = this.piezasDe(s.id);
      if (this.tieneDe(s, ps) < this.totalDe(s) || ps.length >= PIEZAS_POR_SALA || ps.some((p) => p.suyo >= 0)) continue;
      if (this.tareas.some((t) => t.sala === s.id) || this.destino(s, Forma.Arcon) < 0) continue;
      best = a;
      bf = f;
    }
    if (best < 0) return null;
    const cama = ob.puestoDe(best);
    const s = cavaOf(sim)!.hechaEn(cama)!;
    return { s, f: Forma.Arcon, a: best };
  }

  /** La pasada: cuida lo que está en marcha y, si hay lugar, empieza otra pieza (o muda lo que quedó afuera). */
  pasar(): void {
    const sim = this.sim;
    const cv = cavaOf(sim);
    if (!cv) return;
    this.cuidar();
    this.cuidarCamas();
    // Parte 4: lo que el agua se lleva o apaga, y lo de los muertos que pasa a su familia (siempre, aunque esté parada).
    this.agua();
    this.heredar();
    if (this.parada) return;
    const salas = this.salasEnOrden();
    if (!salas.length) return;
    // Preguntan todo: una carta por sala.
    if (this.nivel() < Autonomia.Basico) this.preguntar(salas);
    if (this.frenada()) return;
    const ads = this.adultos();
    const cupo = Math.max(1, Math.floor(ads.length / ADULTOS_POR_PIEZA));
    if (this.tareas.length >= cupo) return;
    // Lo que se hace: en la primera sala que se puede, mudar lo que quedó afuera o tallar la primera pieza que falta;
    // si nada falta, mejorar (desde "Hacen mucho") o, en Máxima libertad, lo que alguien agrega a su gusto.
    let pick: Pick | null = null;
    for (const s of salas) {
      if (!this.puede(s)) continue;
      const mu = this.mudanzaDe(s);
      if (mu) {
        this.mudanza(s, mu.f, mu.t, ads);
        return;
      }
      // Solo se talla lo que tiene dónde ir: sin lugar en la sala, no se gasta piedra en una pieza que se desarmaría.
      const f = this.faltanDe(s).find((x) => this.destino(s, x) >= 0);
      if (f !== undefined) {
        // Parte 3: cada pieza nace con el mejor escalón que se puede pagar (madera o barro con la leña que sobra; si no,
        // piedra). Sin con qué, se espera (como antes, sin piedra que sobre).
        const h = this.hacible(f, this.defDe(s.id, f)?.piedra ?? 1);
        if (!h) return;
        pick = { s, f, swap: -1, mat: h.mat, esc: h.esc };
        break;
      }
    }
    if (!pick && this.nivel() >= Autonomia.Mucho) pick = this.mejorar(salas, ads);
    if (!pick && this.nivel() >= Autonomia.Libertad) {
      const su = this.suyoDe(salas, ads);
      const h = su ? this.hacible(su.f, this.defDe(su.s.id, su.f)?.piedra ?? 2) : null;
      if (su && h) pick = { s: su.s, f: su.f, swap: -1, mat: h.mat, esc: h.esc, suyo: su.a };
    }
    if (!pick) return;
    if (pick.f !== FORMA_CAMA && !this.defDe(pick.s.id, pick.f)) return;
    const a = pick.suyo !== undefined ? this.libreYa(pick.suyo) : this.quien(ads);
    if (a < 0) return;
    const spot = this.puesto(a);
    if (spot < 0) return;
    if (!this.mandar(a, spot, JOB_TALLAR_PIEZA)) return;
    if (pick.suyo === undefined) this.espera = -1;
    const suyo = pick.suyo !== undefined ? sim.agents.nameId[a] : -1;
    // Parte 5: el escalón que no se deduce del material (la madera torneada, los herrajes, el vidrio) se guarda desde ya;
    // lo de antes sigue guardando 0 hasta tallar (las partidas de siempre no cambian).
    const esc = pick.mat >= 0 && pick.esc > escalonDe(pick.f, pick.mat) ? pick.esc : 0;
    this.tareas.push({ k: 0, sala: pick.s.id, f: pick.f, t: spot, swap: pick.swap, desde: sim.tick, mat: pick.mat, g: 0, esc, autor: -1, dia: 0, suyo, tr: 0, h: 0, de: -1 });
    if (pick.swap >= 0 || pick.cambio) this.cam.set(pick.s.id, Math.floor(sim.tick / TICKS_PER_SEASON));
    // Empezar a tallar no va a la barra (2026-12-25, salas-fix3): solo el resultado («ya está en…», «dejó…»). Con
    // tres avisos por pieza, la barra de 8 líneas perdía en un día lo que importa (una caverna, un encargo). Lo que
    // hace cada uno se lee en su ficha («Talla una pieza para una sala»).
    this.version++;
    this.registrar();
  }

  /**
   * Primero la comida: con hambre, fuego, heridos o un ataque (el corte del rato libre de `puestos.ts`, que también mira
   * el invierno que no alcanza), o con la comida bajo la meta de la recolección (lo que espera la obra larga), no se
   * empieza otra pieza ni otra mudanza; lo empezado sigue. El mismo freno de los quehaceres: las salas se equipan con
   * lo que sobra, manos incluidas (decisión "Salas con hambre", 2026-12-25).
   */
  frenada(): boolean {
    const sim = this.sim;
    return this.st.forageUrgent || !!puestosOf(sim)?.hayCorte() || !!obrasGrandesOf(sim)?.frenada();
  }

  /** `a` si está libre ahora (despierto, sin trabajo, fuera del rato libre), o −1. */
  private libreYa(a: number): number {
    const ag = this.sim.agents;
    return ag.job[a] < 0 && ag.activity[a] === Activity.Idle && !this.sim.people?.inBreak(ag.nameId[a]) ? a : -1;
  }

  /** Manda a alguien libre (el más cerca) a mudar `f` a la casilla `t` de la sala `s`. */
  private mudanza(s: Sala, f: number, t: number, ads: number[]): void {
    const sim = this.sim;
    const m = sim.map;
    let a = -1,
      bd = Infinity;
    for (const x of ads) {
      if (this.libreYa(x) < 0) continue;
      const p = sim.agents.pos[x];
      const d = Math.abs(m.xOf(p) - m.xOf(t)) + Math.abs(m.yOf(p) - m.yOf(t)) + Math.abs(m.zOf(p) - m.zOf(t)) * 32;
      if (d < bd) (bd = d), (a = x);
    }
    if (a < 0 || !this.mandar(a, t, JOB_PONER_PIEZA)) return;
    this.tareas.push({ k: 2, sala: s.id, f, t, swap: -1, desde: sim.tick, mat: -1, g: 0, esc: 0, autor: -1, dia: 0, suyo: -1, tr: 0, h: 0, de: -1 });
    // Sin aviso al empezar la mudanza: solo cuando queda puesta (ver arriba, al tallar).
    this.version++;
    this.registrar();
  }

  /** "las vasijas", "el rincón de tallado": lo que se muda, con su artículo. */
  private queMuda(f: number): string {
    if (f === MUDA_RINCON) return `${SALAS.rincon.art} ${SALAS.rincon.nombre}`;
    for (const eq of Object.values(EQUIPO))
      for (const d of eq ?? []) if ((f === MUDA_CAMA && d.cama) || (f >= 0 && d.obj === f)) return `${d.nom?.art ?? "el"} ${d.nom?.nombre ?? "equipo"}`;
    if (f === OBJ_ESTANTES) return "los estantes";
    const nm = f >= 0 ? NOM_MUDA[f] : undefined;
    return nm ? `${nm.art} ${nm.nombre}` : "lo suyo";
  }

  /**
   * Una vez por estación por sala (y dos cambios por estación por cada 20 adultos, al menos uno), completa, sin hambre y
   * sin nadie sin cama: la peor pieza que vale cambiar (un escalón más, o dos grados mejor: `valeCambiar`, con el mismo
   * comparador). Parte 3: en el dormitorio, primero la cama de madera de un jergón que no la tiene.
   */
  private mejorar(salas: Sala[], ads: number[]): Pick | null {
    const sim = this.sim;
    const au = autonomiaOf(sim);
    if (au && (au.comer().falta || au.sinCama() > 0)) return null;
    const est = Math.floor(sim.tick / TICKS_PER_SEASON);
    let hechos = 0;
    for (const v of this.cam.values()) if (v === est) hechos++;
    if (hechos >= Math.max(1, Math.floor((CAMBIOS_POR_ESTACION * ads.length) / ADULTOS_POR_CAMBIOS))) return null;
    let best = -1;
    for (const a of ads) if (best < 0 || this.artesania(a) > this.artesania(best)) best = a;
    if (best < 0) return null;
    for (const s of salas) {
      if (this.cam.get(s.id) === est) continue;
      const todas = this.piezasDe(s.id);
      if (this.tieneDe(s, todas) < this.totalDe(s) || this.tareas.some((t) => t.sala === s.id)) continue;
      if (s.t === SalaTipo.Dormir && this.mejorHacible(FORMA_CAMA) >= 1 && this.destinoCama(s) >= 0) {
        const h = this.hacible(FORMA_CAMA, 0, 1);
        if (h) return { s, f: FORMA_CAMA, swap: -1, mat: h.mat, esc: h.esc, cambio: true };
      }
      // Parte 5: lo que entra solo cuando saben hacerlo (la vasija vidriada o de vidrio de la despensa), si hay lugar.
      for (const d of this.extrasFaltan(s)) {
        if (todas.length >= PIEZAS_POR_SALA || this.destino(s, d.f) < 0) continue;
        const h = this.hacible(d.f, 0, d.desde ?? 0);
        if (h) return { s, f: d.f, swap: -1, mat: h.mat, esc: h.esc, cambio: true };
      }
      // Lo hecho a gusto de alguien es suyo: no se cambia. Parte 5 (arreglo): lo que se guardó en una sala que no lo
      // lleva (la primera mesa en el dormitorio de su familia) tampoco: no es su equipo, y elegirlo trababa la pasada
      // (`pasar` no sigue sin `defDe`), de modo que ninguna sala volvía a mejorar nada.
      const ps = todas.filter((p) => p.suyo < 0 && !!this.defDe(s.id, p.f));
      let peor: Pieza | null = null,
        mat = -1,
        esc = 0;
      for (const p of ps) {
        if (peor && comparaPieza(p, peor) >= 0) continue;
        const h = this.hacible(p.f, this.defDe(s.id, p.f)?.piedra ?? 1, p.esc);
        if (!h) continue;
        const g = this.gradoEsperado(best, h.mat < 0 ? this.matHoy() : h.mat);
        if (!valeCambiar({ esc: h.esc, g }, p, GRADOS_PARA_CAMBIAR)) continue;
        peor = p;
        mat = h.mat;
        esc = h.esc;
      }
      if (peor) return { s, f: peor.f, swap: peor.id, mat, esc };
    }
    return null;
  }

  /** El grado que sacaría `a` hoy, sin suerte (para decidir si vale cambiar). */
  gradoEsperado(a: number, material = this.matHoy()): number {
    const pid = this.sim.agents.nameId[a];
    const nivel = Math.max(0, Math.min(20, this.artesania(a)));
    const lugar = this.lugarDe(this.puestoBase());
    const mat = Math.max(0, MATERIALES[material]?.puntos ?? 0);
    const pp = this.sim.people;
    const an = pp ? puntosAnimo(pp.mood(pid), pp.inBreak(pid)) : 0;
    const cos = puntosCostumbre(elaboracionOf(this.sim)?.costumbreDe(pid, 3) ?? 0);
    return gradoDePuntos(nivel + lugar + mat + an + cos, nivel);
  }

  /** Quién talla: el de más artesanía; si está ocupado, se espera medio día y luego el mejor de los libres. */
  private quien(ads: number[]): number {
    const sim = this.sim;
    const ag = sim.agents;
    const pp = sim.people;
    const libre = (a: number) => ag.job[a] < 0 && ag.activity[a] === Activity.Idle && !pp?.inBreak(ag.nameId[a]);
    let best = -1,
      bestLibre = -1;
    for (const a of ads) {
      if (pp?.inBreak(ag.nameId[a])) continue;
      if (best < 0 || this.artesania(a) > this.artesania(best)) best = a;
      if (libre(a) && (bestLibre < 0 || this.artesania(a) > this.artesania(bestLibre))) bestLibre = a;
    }
    if (best < 0) return -1;
    if (best === bestLibre) return best;
    // Primero en la fila "Equipar": se le quita lo que hace al mejor.
    const au = autonomiaOf(sim);
    if (au && au.rango("equipar") < Infinity && ag.activity[best] !== Activity.Sleeping && ag.activity[best] !== Activity.Eating) return best;
    if (this.espera < 0) {
      this.espera = sim.tick;
      this.registrar();
      return -1;
    }
    if (sim.tick - this.espera < ESPERA_MEJOR) return -1;
    return bestLibre;
  }

  /** El puesto base: el rincón de tallado si lo hay, si no junto a la hoguera más vieja (−1 si ninguno). */
  private puestoBase(): number {
    const sim = this.sim;
    const tl = obrasOf(sim)?.tallerDeOficio(TallerTipo.Tallado);
    if (tl) return tl.pos;
    const sa = stoneAgeOf(sim);
    if (sa) for (let h = 0; h < sa.hearthPos.length; h++) if (sa.hearthFuel[h] > 0) return sa.hearthPos[h];
    return -1;
  }

  /** La casilla donde talla `a`: el rincón (o junto a él) o junto al fuego, alcanzable y sin otro trabajo. */
  private puesto(a: number): number {
    const sim = this.sim;
    const m = sim.map;
    const base = this.puestoBase();
    const from = sim.agents.pos[a];
    const ok = (i: number) => i >= 0 && i < m.size && m.walkable(i) && m.tiles[i] !== Tile.Hearth && this.st.jobs.jobAt[i] < 0 && this.pf.reachable(from, i);
    if (base >= 0) {
      if (ok(base)) return base;
      const W = m.w;
      for (let r = 1; r <= 2; r++)
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const x = m.xOf(base) + dx,
              y = m.yOf(base) + dy;
            if (x < 0 || y < 0 || x >= W || y >= m.h) continue;
            const i = base + dx + dy * W;
            if (ok(i)) return i;
          }
    }
    return ok(from) ? from : -1;
  }

  /** Los puntos de lugar de tallar en `i` (como la elaboración: el rincón dice su taller; junto al fuego −1; al aire −2). */
  private lugarDe(i: number): number {
    const sim = this.sim;
    if (i < 0) return -2;
    const tl = obrasOf(sim)?.tallerDeOficio(TallerTipo.Tallado);
    const m = sim.map;
    if (tl && m.zOf(tl.pos) === m.zOf(i) && Math.max(Math.abs(m.xOf(tl.pos) - m.xOf(i)), Math.abs(m.yOf(tl.pos) - m.yOf(i))) <= 1) return tl.lugar;
    return stoneAgeSystemOf(sim)?.hearthBesideAny?.(i) ? -1 : -2;
  }

  /** El material de hoy: el de más piedra en la reserva (índice de MATERIALES). */
  private matHoy(): number {
    const co = construirOf(this.sim);
    const k = co ? co.masAbundante() : 0;
    return k === 0 ? MAT_PIEDRA : (MATERIAL_DE_MAT[k] ?? MAT_PIEDRA);
  }

  private mandar(a: number, t: number, kind: number): boolean {
    const sim = this.sim;
    const st = this.st;
    const ag = sim.agents;
    if (st.jobs.jobAt[t] >= 0) return false;
    const path = t === ag.pos[a] ? new Int32Array(0) : this.pf.path(ag.pos[a], t, NODOS);
    if (!path) return false;
    if (ag.job[a] >= 0) releaseJob(sim, st, a);
    st.extra.clearPath(a);
    const id = st.jobs.create(t, kind);
    st.jobs.setClaim(id, a);
    ag.job[a] = id;
    ag.progress[a] = 0;
    st.extra.setPath(a, path, t);
    ag.activity[a] = path.length ? Activity.Walking : Activity.Idle;
    refreshSpeed(sim, st, a);
    return true;
  }

  /** Cuida lo que está en marcha: si un trabajo se perdió, la talla se deja y lo tallado se vuelve a pedir. */
  private cuidar(): void {
    const st = this.st;
    const jobs = st.jobs;
    let cambio = false;
    for (const t of this.tareas.slice()) {
      const kind = t.k === 0 ? JOB_TALLAR_PIEZA : JOB_PONER_PIEZA;
      const id = jobs.jobAt[t.t];
      if (id >= 0 && jobs.kind[id] === kind) continue;
      if (t.k === 2) {
        // La mudanza se perdió (quien iba la dejó): se vuelve a ver en la pasada.
        this.quitarTarea(t);
        cambio = true;
        continue;
      }
      const s = this.salaPorId(t.sala);
      if (t.k === 0 || !s) {
        this.quitarTarea(t);
        if (t.k === 1) this.soltarTarea(t);
        cambio = true;
        continue;
      }
      // Lo tallado espera en su sala: otro lugar si este se ocupó, y cualquiera lo lleva.
      const dest = t.swap >= 0 ? (this.piezas.find((p) => p.id === t.swap)?.pos ?? -1) : t.f === FORMA_CAMA ? this.destinoCama(s, t) : this.destino(s, t.f);
      if (dest < 0 || jobs.jobAt[dest] >= 0) {
        this.quitarTarea(t);
        // Lo nuevo vuelve entero (se pagó y no se usó); lo viejo que iba a otra sala se desarma (la mitad), salvo que
        // tenga su historia (parte 4: se guarda).
        this.soltarTarea(t);
        cambio = true;
        continue;
      }
      t.t = dest;
      jobs.create(dest, JOB_PONER_PIEZA);
      cambio = true;
    }
    if (cambio) this.version++;
  }

  private quitarTarea(t: Tarea): void {
    const k = this.tareas.indexOf(t);
    if (k >= 0) this.tareas.splice(k, 1);
  }

  /**
   * La casilla donde va una pieza nueva: en la sala, no la puerta ni junto a ella, libre, sin tapar un paso (contando las
   * piezas como si no se pudiera pasar) y, para lo que va contra la pared, la que más pared tiene; la mesa, al medio.
   */
  destino(s: Sala, f: number): number {
    const sim = this.sim;
    const m = sim.map;
    const vi = vistaOf(sim);
    const W = m.w,
      plane = W * m.h;
    const puerta = s.celdas[0];
    const celdas = s.celdas.slice(1).filter((c) => m.walkable(c));
    const tapado = new Set<number>();
    for (const p of this.piezasDe(s.id)) tapado.add(p.pos);
    for (const t of this.tareas) if (t.sala === s.id && t.k !== 0 && t.f !== FORMA_CAMA) tapado.add(t.t);
    if (f >= 0 && tapado.size >= PIEZAS_POR_SALA) return -1;
    // Parte 2: lo que ya está en la sala (objetos, el rincón de tallado, camas de curar) tampoco se pasa por encima.
    const ob = obrasOf(sim);
    const en = enfermeriaOf(sim);
    const camasCura = new Set(en?.camasPos() ?? []);
    for (const c of celdas) if ((vi && vi.objetoEn(c)) || camasCura.has(c) || (ob?.obraAt(c) && !ob.obraAt(c)!.camas.includes(c))) tapado.add(c);
    const enSala = new Set(celdas);
    const vecinoPuerta = (c: number) => {
      const dx = Math.abs((c % W) - (puerta % W)),
        dy = Math.abs(Math.floor((c % plane) / W) - Math.floor((puerta % plane) / W));
      return dx + dy <= 1;
    };
    const mesa = this.piezasDe(s.id).find((p) => p.f === FORMAS.findIndex((x) => x.id === "mesa"));
    let best = -1,
      bs = -Infinity;
    for (const c of celdas) {
      if (tapado.has(c) || vecinoPuerta(c) || (vi && (vi.objetoEn(c) || c === vi.tabla)) || this.st.jobs.jobAt[c] >= 0 || ob?.obraAt(c) || camasCura.has(c)) continue;
      if (!this.dejaPasar(celdas, enSala, tapado, c, puerta)) continue;
      let pared = 0;
      const x = c % W,
        y = Math.floor((c % plane) / W);
      for (let d = 0; d < 4; d++) {
        const xx = x + DX[d],
          yy = y + DY[d];
        if (xx < 0 || yy < 0 || xx >= W || yy >= m.h) continue;
        if (!m.walkable(c + DX[d] + DY[d] * W)) pared++;
      }
      let sc = FORMAS[f]?.id === "mesa" ? -pared * 10 : pared * 10;
      if (mesa && FORMAS[f]?.id === "asiento") sc = 100 - (Math.abs((mesa.pos % W) - x) + Math.abs(Math.floor((mesa.pos % plane) / W) - y)) * 10 + pared;
      if (sc > bs) {
        bs = sc;
        best = c;
      }
    }
    return best;
  }

  /** ¿Con la pieza en `c`, todas las celdas libres de la sala se alcanzan desde la puerta? */
  private dejaPasar(celdas: number[], enSala: Set<number>, tapado: Set<number>, c: number, puerta: number): boolean {
    const W = this.sim.map.w;
    const libres = celdas.filter((x) => x !== c && !tapado.has(x));
    if (!libres.length) return false;
    const seen = new Set<number>([puerta]);
    const cola = [puerta];
    while (cola.length) {
      const i = cola.pop()!;
      for (const nb of [i - W, i + W, i - 1, i + 1]) {
        if (seen.has(nb) || !enSala.has(nb) || nb === c || tapado.has(nb)) continue;
        if (Math.abs((nb % W) - (i % W)) > 1) continue;
        seen.add(nb);
        cola.push(nb);
      }
    }
    return libres.every((x) => seen.has(x));
  }

  /** Terminó de tallar en `t` (el trabajo lo hizo `a`): la pieza nace, se paga la piedra y la lleva a su sala. */
  tallado(t: number, a: number): void {
    const sim = this.sim;
    const ta = this.tareas.find((x) => x.k === 0 && x.t === t);
    if (!ta) return;
    const s = this.salaPorId(ta.sala);
    const d = this.defDe(ta.sala, ta.f);
    if (!s || (!d && ta.f !== FORMA_CAMA)) {
      this.quitarTarea(ta);
      return;
    }
    let mat: number;
    if (ta.mat >= 0) {
      // Parte 3: la madera y el barro cocido gastan leña (la lámpara de barro, la que la cuece). Parte 5: los escalones
      // con costo propio piden además piedra (el pie de la lámpara blanca, el tajo) y metal, solo el que sobra.
      const c = this.costoDe(ta.sala, ta.f, ta.mat, ta.esc);
      const sa = stoneAgeOf(sim);
      const falta = c.lena > 0 && (!sa || Math.floor(sa.fuel) < c.lena) ? SALAS.sinLena : c.piedra > 0 && Math.floor(sim.stock.stone) < c.piedra ? SALAS.sinPiedra : null;
      const metal = falta ? null : this.tomarMetal(c);
      if (falta || !metal || !metal.ok) {
        this.quitarTarea(ta);
        sim.say((falta ?? SALAS.sinMetal)(this.conArt(ta.f)));
        this.version++;
        return;
      }
      if (sa && c.lena > 0) sa.fuel -= c.lena;
      if (c.piedra > 0) sim.stock.stone -= c.piedra;
      // El bronce gris se ve y se llama como lo que es.
      mat = metal.mat >= 0 && ta.mat === MAT_BRONCE ? metal.mat : ta.mat;
    } else {
      const piedra = d?.piedra ?? 1;
      const co = construirOf(sim);
      const mapMat = co ? co.masAbundante() : 0;
      if (Math.floor(sim.stock.stone) < piedra) {
        this.quitarTarea(ta);
        sim.say(SALAS.sinPiedra(this.conArt(ta.f)));
        this.version++;
        return;
      }
      mat = mapMat === 0 ? MAT_PIEDRA : (MATERIAL_DE_MAT[mapMat] ?? MAT_PIEDRA);
      if (co) co.piedras[mapMat] = Math.max(0, co.piedras[mapMat] - piedra);
      sim.stock.stone -= piedra;
    }
    // Los puntos de siempre (regla 5 de "Elaboración"): nivel, herramienta (0), lugar, material (lo que se desgrana no
    // resta en un mueble), ánimo, suerte y costumbre de muebles.
    const pid = sim.agents.nameId[a];
    const pp = sim.people;
    const pts = new Array<number>(NUM_PTS).fill(0);
    pts[PTS_NIVEL] = Math.max(0, Math.min(20, this.artesania(a)));
    pts[PTS_HERR] = 0;
    pts[PTS_LUGAR] = this.lugarDe(t);
    pts[PTS_MAT] = Math.max(0, MATERIALES[mat]?.puntos ?? 0);
    pts[PTS_ANIMO] = pp ? puntosAnimo(pp.mood(pid), pp.inBreak(pid)) : 0;
    const r = sim.stream("salas");
    pts[PTS_SUERTE] = suerte(r.int(3), r.int(3));
    pts[PTS_COSTUMBRE] = puntosCostumbre(elaboracionOf(sim)?.costumbreDe(pid, 3) ?? 0);
    const g = Math.min(Grado.Maestro, gradoDe6(pts));
    pp?.addThought(pid, "creo_algo");
    // El destino se busca antes de pasar la tarea a "llevar": con k 1 y `t` aún en el puesto, `destino` la contaba como
    // una casilla tapada de la sala y la cuarta pieza nunca tenía lugar (se tallaba, se desarmaba y se volvía a tallar).
    const dest = ta.swap >= 0 ? (this.piezas.find((p) => p.id === ta.swap)?.pos ?? -1) : ta.f === FORMA_CAMA ? this.destinoCama(s) : this.destino(s, ta.f);
    ta.k = 1;
    ta.mat = mat;
    ta.g = g;
    // Parte 5: el escalón elegido (la madera torneada, el vidrio) no se pierde: el material solo puede subirlo.
    ta.esc = Math.max(ta.esc, escalonDe(ta.f, mat));
    ta.autor = pid;
    ta.dia = Math.floor(sim.tick / TICKS_PER_DAY);
    if (dest < 0 || !this.mandarOPedir(a, dest)) {
      this.quitarTarea(ta);
      this.devolver(ta.sala, ta.f, ta.mat, ta.esc, true);
      this.version++;
      return;
    }
    ta.t = dest;
    // Llevarla tampoco va a la barra: el aviso es «ya está en…», al ponerla.
    this.version++;
    this.registrar();
  }

  /** Manda a `a` a dejar la pieza en `dest`; si no hay camino, deja el trabajo para cualquiera. */
  private mandarOPedir(a: number, dest: number): boolean {
    if (this.mandar(a, dest, JOB_PONER_PIEZA)) return true;
    if (this.st.jobs.jobAt[dest] >= 0) return false;
    this.st.jobs.create(dest, JOB_PONER_PIEZA);
    return true;
  }

  /** La dejó en `t`: queda puesta (o cambia la vieja si salió mejor; si no, la nueva se desarma). */
  puesto_(t: number, a: number): void {
    const sim = this.sim;
    const mu = this.tareas.find((x) => x.k === 2 && x.t === t);
    if (mu) return this.mudado(mu);
    const ta = this.tareas.find((x) => x.k === 1 && x.t === t);
    if (!ta) return;
    this.quitarTarea(ta);
    const s = this.salaPorId(ta.sala);
    const d = this.defDe(ta.sala, ta.f);
    const vi = vistaOf(sim);
    if (!s || (!d && ta.f !== FORMA_CAMA) || !vi) return;
    if (ta.f === FORMA_CAMA) return this.camaPuesta(ta, s, t, a);
    const nueva = { esc: ta.esc, g: ta.g };
    const que = this.conArt(ta.f);
    if (ta.swap >= 0) {
      const vieja = this.piezas.find((p) => p.id === ta.swap);
      if (vieja && comparaPieza(nueva, vieja) <= 0) {
        this.devolver(ta.sala, ta.f, ta.mat, ta.esc, true);
        if (!ta.tr) sim.say(SALAS.noMejor(cap(que)));
        this.version++;
        return;
      }
      if (vieja) {
        const o = vi.objetoEn(vieja.pos);
        if (o && o.t === OBJ_SALA) vi.quitarObjeto(o);
        this.piezas.splice(this.piezas.indexOf(vieja), 1);
        // Parte 3 (decisión 6): lo viejo pasa a otra sala que no lo tiene o lo tiene peor; si nadie lo necesita, se
        // desarma y vuelve la mitad de lo que llevó.
        const otra = this.trasladar(vieja, s);
        // Parte 4: lo que tiene nombre o historia no se desarma: va a la casa de su familia o a la Gran Sala.
        const guardada = !otra && this.conHistoria(vieja) ? this.guardar(vieja) : "";
        if (!otra && !guardada) this.devolver(vieja.sala, vieja.f, vieja.mat, vieja.esc, true);
        if (!ta.tr) {
          const nv = `${this.conMat(ta.f, ta.mat, ta.esc)} ${gradoDe(ta.f, ta.g)}`,
            vj = `${this.conMat(vieja.f, vieja.mat, vieja.esc)} ${gradoDe(vieja.f, vieja.g)}`;
          sim.say(otra ? SALAS.cambiadaPasa(nv, vj, SALAS.el[otra.t] ?? "otra sala") : guardada ? SALAS.cambiadaPasa(nv, vj, guardada) : SALAS.cambiada(nv, vj));
        }
      }
    }
    const o = vi.ponerEn(OBJ_SALA, t, nSala(ta.f, ta.mat, ta.esc, ta.g), ta.autor);
    if (!o) {
      this.devolver(ta.sala, ta.f, ta.mat, ta.esc, true);
      this.version++;
      return;
    }
    const p: Pieza = { id: this.nextId++, sala: s.id, f: ta.f, mat: ta.mat, g: ta.g, esc: ta.esc, autor: ta.autor, dia: ta.dia, pos: t, suyo: ta.suyo, h: ta.h, de: ta.de, ap: 0 };
    this.piezas.push(p);
    const c = this.confort(s, false);
    if (ta.suyo >= 0 && !ta.tr) sim.say(SALAS.suyoPuesto(this.nombrePid(ta.suyo), `${que} ${gradoDe(ta.f, ta.g)}`));
    else if (ta.swap < 0) sim.say(SALAS.puesta(cap(ta.tr ? this.conMat(ta.f, ta.mat, ta.esc) : que), SALAS.el[s.t] ?? "la sala", CALIDAD.tramo[c.tramo].toLowerCase()));
    if (!(this.hitos & H_MESA) && FORMAS[ta.f]?.id === "mesa") {
      this.hitos |= H_MESA;
      // Parte 4: la primera mesa tiene su historia (no se desarma) y queda en la crónica, en la voz de quien la talló.
      p.h |= H_PRIMERA;
      vi.momentoOtro("primera_mesa", SALAS.momentoNombre, SALAS.momento(this.nombre(a)), ta.autor, t);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: ta.autor, s: "sala:primera_mesa", x: PERDER.cronicaMesa(this.nombrePid(ta.autor)) });
    }
    const ob = obrasOf(sim);
    if (ob) ob.version++;
    this.version++;
    this.registrar();
  }

  /** Parte 3: la cama de madera quedó debajo del jergón de `t` (si el jergón ya no está, pasa a otro o se desarma). */
  private camaPuesta(ta: Tarea, s: Sala, t: number, a: number): void {
    const sim = this.sim;
    if (!this.esJergon(t) || this.camaMaderaEn(t)) {
      const p: Pieza = { id: this.nextId++, sala: s.id, f: FORMA_CAMA, mat: ta.mat, g: ta.g, esc: ta.esc, autor: ta.autor, dia: ta.dia, pos: -1, suyo: -1, h: 0, de: -1, ap: 0 };
      if (!this.trasladar(p, s)) this.devolver(s.id, FORMA_CAMA, ta.mat, ta.esc, true);
      this.version++;
      this.registrar();
      return;
    }
    this.piezas.push({ id: this.nextId++, sala: s.id, f: FORMA_CAMA, mat: ta.mat, g: ta.g, esc: ta.esc, autor: ta.autor, dia: ta.dia, pos: t, suyo: -1, h: 0, de: -1, ap: 0 });
    if (!ta.tr) sim.say(SALAS.camaPuesta(this.nombre(a), SALAS.el[s.t] ?? "el dormitorio"));
    const ob = obrasOf(sim);
    if (ob) ob.version++;
    this.version++;
    this.registrar();
  }

  /**
   * Parte 3: las camas de madera cuyo jergón ya no está (se quitó o se mudó) pasan a otro jergón sin cama; si no hay, se
   * desarman (vuelve la mitad de la leña).
   */
  private cuidarCamas(): void {
    let cambio = false;
    for (const p of this.piezas.slice()) {
      if (p.f !== FORMA_CAMA || p.sala < 0 || this.esJergon(p.pos)) continue;
      this.piezas.splice(this.piezas.indexOf(p), 1);
      const s = this.salaPorId(p.sala);
      if (!s || !this.trasladar(p, s)) this.devolver(p.sala, FORMA_CAMA, p.mat, p.esc, true);
      cambio = true;
    }
    if (cambio) {
      const ob = obrasOf(this.sim);
      if (ob) ob.version++;
      this.version++;
    }
  }

  /**
   * Parte 3 (decisión 6 del diseño: la regla vale también para las camas): la pieza vieja `p` (ya fuera del mapa) va a
   * otra sala que no la tiene (primero) o que la tiene peor (con el mismo comparador). Cualquiera la lleva. La sala
   * adonde va, o null si nadie la necesita.
   */
  private trasladar(p: Pieza, desde: Sala): Sala | null {
    const jobs = this.st.jobs;
    let to: Sala | null = null,
      dest = -1,
      swap = -1;
    if (p.f === FORMA_CAMA) {
      for (const s of this.salasEnOrden()) {
        if (s.t !== SalaTipo.Dormir) continue;
        const c = this.destinoCama(s);
        if (c >= 0) {
          to = s;
          dest = c;
          break;
        }
      }
    } else {
      const salas = this.salasEnOrden().filter((s) => s.id !== desde.id && this.puede(s) && this.equipoDe(s).some((d) => d.f === p.f && d.obj === undefined && !d.cama));
      // 1. La que no la tiene (le falta de esa forma y tiene lugar).
      for (const s of salas) {
        if (!this.faltanDe(s).includes(p.f)) continue;
        const c = this.destino(s, p.f);
        if (c >= 0) {
          to = s;
          dest = c;
          break;
        }
      }
      // 2. La que la tiene peor (la peor de todas), sin nada en marcha.
      if (!to) {
        let peor: Pieza | null = null;
        for (const s of salas) {
          if (this.tareas.some((t) => t.sala === s.id)) continue;
          for (const q of this.piezasDe(s.id))
            if (q.f === p.f && q.suyo < 0 && comparaPieza(p, q) > 0 && (!peor || comparaPieza(q, peor) < 0)) {
              peor = q;
              to = s;
            }
        }
        if (peor) {
          dest = peor.pos;
          swap = peor.id;
        }
      }
    }
    if (!to || dest < 0 || jobs.jobAt[dest] >= 0) return null;
    jobs.create(dest, JOB_PONER_PIEZA);
    this.tareas.push({ k: 1, sala: to.id, f: p.f, t: dest, swap, desde: this.sim.tick, mat: p.mat, g: p.g, esc: p.esc, autor: p.autor, dia: p.dia, suyo: p.suyo, tr: 1, h: p.h, de: p.de });
    this.version++;
    this.registrar();
    return to;
  }

  /**
   * "la mesa de madera", "la lámpara de barro cocido" (parte 3: el material, si no es piedra). Parte 5: desde el tercer
   * escalón (o con un material que marca el suyo), el nombre del escalón: "la mesa de madera torneada", "el arcón con
   * herrajes de hierro", "la lámpara de bronce".
   */
  private conMat(f: number, mat: number, esc = 0): string {
    const que = this.conArt(f);
    const e = this.escNombre(f, mat, esc);
    if (e) return `${que} ${e}`;
    return mat === MAT_MADERA || mat === MAT_ARCILLA ? SALAS.conMaterial(que, mat === MAT_MADERA ? "madera" : "barro cocido") : que;
  }

  /** Parte 5: el nombre del escalón cuando dice más que el material ("de madera torneada", "blanca"), o "". */
  private escNombre(f: number, mat: number, esc: number): string {
    const es = ESCALONES[f];
    if (!es) return "";
    const k = mat >= 0 ? Math.max(esc, escalonDe(f, mat)) : esc;
    const e = es[k];
    if (!e) return "";
    if (f === Forma.Vasija || e.mats) return e.nombre;
    return k > es.findIndex((x) => x.clase === e.clase && !x.mats) ? e.nombre : "";
  }

  /** Parte 5: "vasija de vidrio" (para lo que falta). */
  private nomEsc(f: number, esc: number): string {
    const fd = FORMAS[f];
    const e = ESCALONES[f]?.[esc]?.nombre;
    return `${fd?.nombre ?? "pieza"}${e ? ` ${e}` : ""}`;
  }

  /** Parte 5: la pieza en la tarjeta de la sala: "mesa de madera torneada, buena, de Hilda" (o con su material). */
  private piezaTxt(f: number, mat: number, esc: number, grado: string, autor: string): string {
    const nombre = FORMAS[f]?.nombre ?? "pieza";
    const e = this.escNombre(f, mat, esc);
    return e ? SALAS.piezaEsc(nombre, e, grado, autor) : SALAS.pieza(nombre, MATERIALES[mat]?.nombre ?? "piedra", grado, autor);
  }

  /** La mudanza llegó: el objeto (o la cama, o el rincón con su banco y su repisa) queda en la sala. */
  private mudado(ta: Tarea): void {
    const sim = this.sim;
    this.quitarTarea(ta);
    this.version++;
    const s = this.salaPorId(ta.sala);
    const vi = vistaOf(sim);
    if (!s || !vi) return;
    let ok = false;
    if (ta.f === MUDA_RINCON) {
      const ob = obrasOf(sim);
      ok = !!ob && ob.mudarRincon(ta.t);
      if (ok)
        for (const t of [OBJ_BANCO, OBJ_REPISA]) {
          const o = vi.objs.find((x) => x.t === t && !this.enSalaDe(x.pos, s.t));
          const to = o ? this.destino(s, -1) : -1;
          if (o && to >= 0) vi.moverObjeto(o, to);
        }
    } else if (ta.f === MUDA_CAMA) {
      const en = enfermeriaOf(sim);
      const c = en?.camasPos().find((x) => !this.enSalaDe(x, s.t) && en.camaSinNadie(x));
      ok = c !== undefined && !!en && en.moverCama(c, ta.t);
    } else {
      const o = vi.objs.find((x) => x.t === ta.f && !this.enSalaDe(x.pos, s.t));
      ok = !!o && vi.moverObjeto(o, ta.t);
    }
    if (!ok) return;
    sim.say(SALAS.mudada(cap(this.queMuda(ta.f)), SALAS.el[s.t] ?? "la sala"));
    const ob = obrasOf(sim);
    if (ob) ob.version++;
    this.registrar();
  }

  // ---------------------------------------------------------------- parte 4: perder y recordar

  /** ¿Es de una persona? (hecha a su gusto, heredada o en memoria de alguien): no envejece ni se cambia. */
  dePersona(p: Pieza): boolean {
    return p.suyo >= 0 || (p.h & (H_HEREDADA | H_MEMORIA)) !== 0;
  }

  /** ¿Tiene nombre o historia? (de una persona, la primera mesa o de maestro): no se desarma, se guarda y se hereda. */
  conHistoria(p: { suyo: number; h: number; g: number }): boolean {
    return p.suyo >= 0 || p.h !== 0 || p.g >= Grado.Maestro;
  }

  /** Lo que puede dañarse en el modo de la partida (decisión 4 del diseño). */
  danos(): DanosSalas {
    return DANOS_SALAS[dificultadDeSim(this.sim).id] ?? DANOS_SALAS.clasico;
  }

  /** La pieza que llevaba una tarea (lo tallado o lo viejo que iba a otra sala), sin casilla. */
  private piezaDeTarea(t: Tarea): Pieza {
    return { id: this.nextId++, sala: t.sala, f: t.f, mat: t.mat, g: t.g, esc: t.esc, autor: t.autor, dia: t.dia, pos: -1, suyo: t.suyo, h: t.h, de: t.de, ap: 0 };
  }

  /** Lo que se llevaba y ya no tiene adónde ir: lo nuevo vuelve entero; lo viejo se desarma, salvo lo que tiene historia. */
  private soltarTarea(t: Tarea): void {
    if (t.tr === 1 && this.conHistoria(t)) {
      this.guardar(this.piezaDeTarea(t));
      return;
    }
    this.devolver(t.sala, t.f, t.mat, t.esc, t.tr === 1);
  }

  /** La sala dormitorio de la persona `pid` (la de su cama), o undefined. */
  private dormitorioDe(pid: number): Sala | undefined {
    const ob = obrasOf(this.sim);
    const pe = this.sim.people;
    const a = pe instanceof People ? pe.agentOf[pid] : -1;
    if (!ob || a < 0 || this.sim.agents.activity[a] === Activity.Dead) return undefined;
    const cama = ob.puestoDe(a);
    const s = cama >= 0 ? cavaOf(this.sim)?.hechaEn(cama) : undefined;
    return s && s.t === SalaTipo.Dormir ? s : undefined;
  }

  /** La Gran Sala hecha (la de las obras grandes), o undefined. */
  private granSala(): Sala | undefined {
    const cv = cavaOf(this.sim);
    return cv?.salas.find((s) => s.t === SalaTipo.GranSala && cv.estadoSala(s.id) === "hecha");
  }

  /** Pone la pieza `p` (fuera del mapa) en la casilla `to` de la sala `s`. ¿Quedó? */
  private colocar(p: Pieza, s: Sala, to: number): boolean {
    const vi = vistaOf(this.sim);
    if (!vi || to < 0) return false;
    if (!vi.ponerEn(OBJ_SALA, to, nSala(p.f, p.mat, p.esc, p.g), p.autor)) return false;
    p.sala = s.id;
    p.pos = to;
    if (!this.piezas.includes(p)) this.piezas.push(p);
    obrasOf(this.sim) && obrasOf(this.sim)!.version++;
    this.version++;
    this.registrar();
    return true;
  }

  /**
   * Lo que tiene nombre o historia y nadie necesita (decisión 6 del diseño, "Qué pasa con lo viejo", 3): va a la casa
   * de su familia (el dormitorio de su dueño o de quien la hizo) o a la Gran Sala; si no hay lugar, queda guardada
   * (sala y casilla −1) hasta que lo haya. Adónde fue ("el dormitorio", "la Gran Sala", "el almacén").
   */
  guardar(p: Pieza): string {
    const quien = p.suyo >= 0 ? p.suyo : p.autor;
    const casa = quien >= 0 ? this.dormitorioDe(quien) : undefined;
    const gs = this.granSala();
    for (const s of [casa, gs]) {
      if (!s) continue;
      const to = this.destino(s, p.f);
      if (to >= 0 && this.colocar(p, s, to)) return s === gs ? "la Gran Sala" : (SALAS.el[s.t] ?? "el dormitorio");
    }
    p.sala = -1;
    p.pos = -1;
    if (!this.piezas.includes(p)) this.piezas.push(p);
    this.version++;
    this.registrar();
    return "el almacén";
  }

  /** Quienes tenían lo de la sala: los que duermen en el dormitorio, todos los adultos en el comedor (y su dueño). */
  private usuarios(s: Sala | undefined, p: Pieza): number[] {
    const sim = this.sim;
    const out = new Set<number>();
    const ag = sim.agents;
    if (s?.t === SalaTipo.Comedor) for (const a of this.adultos()) out.add(ag.nameId[a]);
    else if (s?.t === SalaTipo.Dormir) {
      const ob = obrasOf(sim);
      if (ob) for (const a of this.adultos()) if (s.celdas.includes(ob.puestoDe(a))) out.add(ag.nameId[a]);
    }
    const pe = sim.people;
    for (const q of [p.suyo, p.autor]) if (q >= 0 && pe instanceof People && !pe.dead[q]) out.add(q);
    return [...out];
  }

  /** "la mesa de madera del comedor", "el arcón de Hilda", "la primera mesa del comedor": la pieza con su historia. */
  private nombreDe(p: Pieza, s: Sala | undefined): string {
    const el = s ? (SALAS.el[s.t] ?? "la sala") : "la sala";
    const de = (x: string) => (x.startsWith("el ") ? `del ${x.slice(3)}` : `de ${x}`);
    if (p.h & H_PRIMERA) return `la primera ${FORMAS[p.f]?.nombre ?? "mesa"} ${de(el)}`;
    const dueno = p.de >= 0 ? p.de : p.suyo;
    if (dueno >= 0) return `${this.conMat(p.f, p.mat, p.esc)} de ${this.nombrePid(dueno)}`;
    return `${this.conMat(p.f, p.mat, p.esc)} ${de(el)}`;
  }

  /**
   * Se perdió la pieza `p` (el fuego, el agua, un robo, una pelea): sale del mapa, quienes la tenían lo sienten (lo vacío
   * no castiga; perder sí) y, si tenía nombre o historia, queda en la crónica. `dicho`: la línea de la barra (o nada).
   */
  private perder(p: Pieza, causa: CausaPerdida, a = -1, b = -1): void {
    const sim = this.sim;
    const s = this.salaPorId(p.sala);
    const vi = vistaOf(sim);
    const o = p.pos >= 0 ? vi?.objetoEn(p.pos) : undefined;
    if (o && o.t === OBJ_SALA && vi) vi.quitarObjeto(o);
    const k = this.piezas.indexOf(p);
    if (k >= 0) this.piezas.splice(k, 1);
    const th = causa === "fuego" ? "sala_quemada" : causa === "agua" ? "sala_anegada" : causa === "robo" ? "sala_robada" : "arcon_roto";
    const quienes = causa === "pelea" ? [b, p.suyo].filter((x) => x >= 0) : this.usuarios(s, p);
    for (const q of new Set(quienes)) sim.people?.addThought(q, th);
    if (this.conHistoria(p))
      sim.cronica?.record({
        t: sim.tick,
        k: HechoTipo.Otro,
        i: 2,
        ...(a >= 0 ? { a } : p.suyo >= 0 ? { a: p.suyo } : p.autor >= 0 ? { a: p.autor } : {}),
        ...(b >= 0 ? { b } : {}),
        s: `sala:perdida:${causa}`,
        x: PERDER.cronicaPerdida(this.nombreDe(p, s), PERDER.como[causa]),
      });
    const ob = obrasOf(sim);
    if (ob) ob.version++;
    this.version++;
    this.registrar();
  }

  /** Para caos/index.ts: ¿en la casilla hay una pieza de sala de madera que arde (no la cama, que arde con su jergón)? */
  ardeEn(j: number): boolean {
    for (const p of this.piezas) if (p.pos === j && p.mat === MAT_MADERA && p.f !== FORMA_CAMA) return true;
    return false;
  }

  /** El fuego llegó a la casilla `j` (caos/index.ts): la madera de las salas se quema. Cuántas piezas. */
  quemar(j: number): number {
    let n = 0;
    for (const p of this.piezas.slice()) {
      if (p.pos !== j || p.mat !== MAT_MADERA) continue;
      const s = this.salaPorId(p.sala);
      this.perder(p, "fuego");
      if (p.f !== FORMA_CAMA) this.sim.say(PERDER.quemada(this.conMat(p.f, p.mat, p.esc), s ? (SALAS.el[s.t] ?? "la sala") : "la sala"));
      n++;
    }
    return n;
  }

  /** Desquiciado (caos/index.ts): las lámparas encendidas de las salas, con su sala, por si su sebo prende lo de al lado. */
  lamparas(): { pos: number; sala: string }[] {
    const out: { pos: number; sala: string }[] = [];
    for (const p of this.piezas) {
      if (p.f !== FORMA_LAMPARA || p.pos < 0 || this.apagada(p)) continue;
      // Parte 5: la lámpara blanca no tiene sebo ni llama: no prende nada.
      if (p.mat === MAT_COBRE) continue;
      const s = this.salaPorId(p.sala);
      out.push({ pos: p.pos, sala: s ? (SALAS.el[s.t] ?? "la sala") : "la sala" });
    }
    return out;
  }

  /**
   * El agua (en la pasada): en Clásico y Desquiciado se lleva la madera que quedó bajo el agua; en Desquiciado además
   * apaga las lámparas de una sala con agua adentro. Calmo, nada (decisión 4).
   */
  private agua(): void {
    if (!this.piezas.length) return;
    const m = this.sim.map;
    const d = this.danos();
    if (!d.aguaLleva && !d.aguaApaga) return;
    let mojadas: Set<number> | null = null;
    for (const p of this.piezas.slice()) {
      if (p.pos < 0) continue;
      const bajo = m.tiles[p.pos] === Tile.Water;
      if (bajo && d.aguaLleva && p.mat === MAT_MADERA) {
        const s = this.salaPorId(p.sala);
        this.perder(p, "agua");
        this.sim.say(PERDER.anegada(this.conMat(p.f, p.mat, p.esc), s ? (SALAS.el[s.t] ?? "la sala") : "la sala"));
        continue;
      }
      if (!d.aguaApaga || p.f !== FORMA_LAMPARA || this.apagada(p)) continue;
      if (!mojadas) {
        mojadas = new Set<number>();
        const cv = cavaOf(this.sim);
        if (cv) for (const s of cv.salas) if (s.celdas.some((c) => m.tiles[c] === Tile.Water)) mojadas.add(s.id);
      }
      if (!mojadas.has(p.sala)) continue;
      p.ap = this.sim.tick + LAMPARA_SECA_TICKS;
      const s = this.salaPorId(p.sala);
      this.sim.say(PERDER.apagada(s ? (SALAS.el[s.t] ?? "la sala") : "la sala"));
      this.version++;
      this.registrar();
    }
  }

  /** Desquiciado (defensa/index.ts): los que entraron se llevan la mejor pieza de las salas. */
  robo(quienes: string): void {
    if (!this.danos().roban) return;
    let mejor: Pieza | null = null;
    for (const p of this.piezas) if (p.pos >= 0 && p.f !== FORMA_CAMA && (!mejor || comparaPieza(p, mejor) > 0)) mejor = p;
    if (!mejor) return;
    const s = this.salaPorId(mejor.sala);
    const que = `${this.conMat(mejor.f, mejor.mat, mejor.esc)} ${gradoDe(mejor.f, mejor.g)}`;
    this.perder(mejor, "robo");
    this.sim.say(PERDER.robada(cap(quienes), que, s ? (SALAS.el[s.t] ?? "la sala") : "la sala"));
  }

  /** Desquiciado (las peleas de caos/index.ts y ocurrencias.ts): después de pegarle, `p` rompe el arcón de `q`. */
  pelea(p: number, q: number): void {
    if (!this.danos().pelea || p < 0 || q < 0) return;
    // Primero lo suyo (su arcón a gusto o heredado); si no, el arcón del dormitorio donde duerme.
    let arcon = this.piezas.find((x) => x.f === Forma.Arcon && x.suyo === q && x.pos >= 0);
    if (!arcon) {
      const s = this.dormitorioDe(q);
      if (s) arcon = this.piezas.find((x) => x.f === Forma.Arcon && x.sala === s.id && x.pos >= 0);
    }
    if (!arcon) return;
    const que = arcon.suyo === q ? `su ${FORMAS[arcon.f].nombre}` : this.conMat(arcon.f, arcon.mat, arcon.esc);
    this.perder(arcon, "pelea", p, q);
    this.sim.say(PERDER.rota(this.nombrePid(p), this.nombrePid(q), que));
  }

  /** Heredero de `p`: su pareja, el hijo adulto mayor o un hermano adulto (como lo suyo de sociedad/). −1 si nadie. */
  private heredero(p: number): number {
    const pe = this.sim.people;
    if (!(pe instanceof People)) return -1;
    const vivo = (q: number) => q >= 0 && q !== p && !pe.dead[q] && pe.agentOf[q] >= 0 && pe.lifeStage(q) !== 0;
    const par = pe.livingPartner(p);
    if (vivo(par)) return par;
    const hijos = pe.childrenOf(p).filter(vivo).sort((x, y) => pe.ageOf(y) - pe.ageOf(x) || x - y);
    if (hijos.length) return hijos[0];
    const m = pe.mother[p], f = pe.father[p];
    for (let q = 0; q < pe.count; q++) if (vivo(q) && ((m !== 0 && (pe.mother[q] === m || pe.father[q] === m)) || (f !== 0 && (pe.mother[q] === f || pe.father[q] === f)))) return q;
    return -1;
  }

  /**
   * El arcón de un muerto pasa a su familia (lo que es de una persona: hecho a su gusto o heredado). Si el heredero
   * duerme en otro dormitorio, lo lleva allá; sin heredero queda en la Gran Sala, en su memoria, y no se desarma.
   */
  private heredar(): void {
    const pe = this.sim.people;
    if (!(pe instanceof People)) return;
    for (const p of this.piezas) {
      if (p.suyo < 0 || (p.h & H_MEMORIA) || !pe.dead[p.suyo]) continue;
      const muerto = p.suyo;
      const h = this.heredero(muerto);
      const que = cap(this.conMat(p.f, p.mat, p.esc));
      p.de = muerto;
      p.h |= H_HEREDADA;
      const vi = vistaOf(this.sim);
      const o = p.pos >= 0 ? vi?.objetoEn(p.pos) : undefined;
      if (h >= 0) {
        p.suyo = h;
        const casa = this.dormitorioDe(h);
        const to = casa && casa.id !== p.sala ? this.destino(casa, p.f) : -1;
        if (o && vi && to >= 0 && vi.moverObjeto(o, to)) {
          p.sala = casa!.id;
          this.sim.say(PERDER.heredaLleva(que, this.nombrePid(muerto), this.nombrePid(h)));
        } else this.sim.say(PERDER.hereda(que, this.nombrePid(muerto), this.nombrePid(h)));
      } else {
        p.h |= H_MEMORIA;
        const gs = this.granSala();
        const to = gs ? this.destino(gs, p.f) : -1;
        if (o && vi && to >= 0 && vi.moverObjeto(o, to)) {
          p.sala = gs!.id;
          this.sim.say(PERDER.memoria(que, this.nombrePid(muerto)));
        }
      }
      this.version++;
      this.registrar();
    }
  }

  /** Lo guardado sin lugar (sala −1) busca su casa o la Gran Sala una vez por día. */
  private reubicar(): void {
    for (const p of this.piezas.slice()) if (p.sala < 0 && this.guardar(p) !== "el almacén") this.version++;
  }

  /**
   * Una vez por día: la primera sala digna va a la crónica, y lo digno envejece (decisión 5): la sala que era digna y
   * quedó cuidada porque ya saben hacer algo mejor lo dice una vez en la barra (nunca baja más que a cuidada por eso).
   */
  private mirarDignas(): void {
    const cv = cavaOf(this.sim);
    if (!cv || (!this.piezas.length && !this.dignas.size)) return;
    const hoy = new Set<number>();
    for (const s of this.salasEnOrden()) {
      const c = this.confort(s, false);
      const el = SALAS.el[s.t] ?? "la sala";
      if (c.tramo >= Tramo.Digno) {
        hoy.add(s.id);
        if (!(this.hitos & H_DIGNA)) {
          this.hitos |= H_DIGNA;
          this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, s: "sala:digna", x: PERDER.cronicaDigna(el) });
        }
      } else if (this.dignas.has(s.id) && !c.alDia && c.tiene >= c.total && c.bello && c.tramo === Tramo.Cuidado) this.sim.say(PERDER.envejece(el));
    }
    const igual = hoy.size === this.dignas.size && [...hoy].every((x) => this.dignas.has(x));
    if (igual) return;
    this.dignas = hoy;
    this.version++;
    this.registrar();
  }

  // ---------------------------------------------------------------- Preguntan todo

  private preguntar(salas: Sala[]): void {
    const sim = this.sim;
    if (this.carta) return;
    for (const s of salas) {
      if (this.ok.has(s.id) || this.tieneDe(s, this.piezasDe(s.id)) >= this.totalDe(s)) continue;
      const hasta = this.no.get(s.id);
      if (hasta !== undefined && hasta > sim.tick) continue;
      if (this.sobra() < (this.equipoDe(s)[0]?.piedra ?? 1)) continue;
      const el = SALAS.el[s.t] ?? "la sala";
      let piedra = 0;
      const que: string[] = [];
      for (const d of this.equipoDe(s)) {
        piedra += d.piedra * d.n;
        const nm = this.nomDe(d);
        que.push(SALAS.cuantos(d.n, nm.nombre, nm.plural, nm.art));
      }
      const id = sim.addCard({
        title: SALAS.carta.titulo(el),
        text: SALAS.carta.texto(juntarY(que), piedra),
        options: [...SALAS.carta.opciones],
        gravity: "neutra",
        cause: SALAS.carta.causa(el),
        source: "salas:equipar",
        auto: 1,
        lugar: s.celdas[1] ?? s.celdas[0],
      });
      this.carta = [id, s.id];
      this.registrar();
      return;
    }
  }

  choose(card: number, opcion: number): void {
    if (!this.carta || this.carta[0] !== card) return;
    const sala = this.carta[1];
    this.carta = null;
    const s = this.salaPorId(sala);
    const el = s ? (SALAS.el[s.t] ?? "la sala") : "la sala";
    if (opcion === 0) {
      this.ok.add(sala);
      this.no.delete(sala);
      this.sim.say(SALAS.carta.si(el));
    } else {
      this.no.set(sala, this.sim.tick + NO_TICKS);
      this.sim.say(SALAS.carta.no(el));
    }
    this.version++;
  }

  // ---------------------------------------------------------------- la fila "Equipar"

  fila(): { falta: boolean; causa: string; hacen: string; nota: string; pos: number } | null {
    const sim = this.sim;
    const cv = cavaOf(sim);
    if (!cv) return null;
    for (const s of this.salasEnOrden()) {
      const ps = this.piezasDe(s.id);
      const total = this.totalDe(s);
      const ts = this.tareas.filter((t) => t.sala === s.id);
      if (this.tieneDe(s, ps) >= total && !ts.length) continue;
      // Lo que este nivel no equipa no se lista (salvo en Preguntan todo, que pide el sí por carta).
      if (!ts.length && !this.puede(s) && this.nivel() >= Autonomia.Basico) continue;
      const el = SALAS.el[s.t] ?? "la sala";
      const faltan = this.falta(s, ps, total, true, "x", []);
      const causa = FALTA_EQUIPO.causa(el, faltan[0] ?? SALAS.nada);
      let hacen = "";
      let pos = s.celdas[1] ?? s.celdas[0];
      const t0 = ts[0];
      if (t0) {
        hacen =
          t0.k === 2 ? FALTA_EQUIPO.mudan(this.queMuda(t0.f)) : t0.k === 0 ? FALTA_EQUIPO.hacen(this.conArt(t0.f), this.tieneDe(s, ps) + 1, total) : FALTA_EQUIPO.llevan(this.conArt(t0.f));
        pos = t0.t;
      } else if (!this.puede(s)) hacen = this.carta ? FALTA_EQUIPO.pide : "";
      else if (this.sobra() < (this.equipoDe(s)[0]?.piedra ?? 1)) hacen = FALTA_EQUIPO.espera;
      return { falta: true, causa, hacen, nota: this.nivel() < Autonomia.Basico && !this.ok.has(s.id) ? FALTA_EQUIPO.nota : "", pos };
    }
    return null;
  }

  casillas(): number[] {
    return this.tareas.map((t) => t.t);
  }

  pararFila(on: boolean): void {
    this.parada = on;
    if (!on) return;
    // Parar: las tallas se cancelan en el acto (lo ya tallado se deja en su sala igual: ya se pagó).
    const jobs = this.st.jobs;
    for (const t of this.tareas.slice()) {
      if (t.k !== 0) continue;
      const id = jobs.jobAt[t.t];
      if (id >= 0 && jobs.kind[id] === JOB_TALLAR_PIEZA) cancelJob(this.sim, this.st, id);
      this.quitarTarea(t);
    }
    this.version++;
  }

  // ---------------------------------------------------------------- objetos

  /** Una pieza tapada se corre dentro de su sala (y lo que se mudó a una sala, dentro de ella). */
  mudar(o: Objeto): number {
    if (o.t !== OBJ_SALA) {
      const s = cavaOf(this.sim)?.hechaEn(o.pos);
      if (!s || !EQUIPO[s.t]) return -1;
      const es = this.equipoDe(s).some((d) => d.obj === o.t || d.tambien === o.t) || (MUDA_TAMBIEN[s.t] ?? []).includes(o.t);
      return es ? this.destino(s, -1) : -1;
    }
    const p = this.piezas.find((x) => x.pos === o.pos);
    const s = p ? this.salaPorId(p.sala) : undefined;
    if (!p || !s) return -1;
    const viejo = p.pos;
    this.piezas.splice(this.piezas.indexOf(p), 1);
    const to = this.destino(s, p.f);
    this.piezas.push(p);
    p.pos = viejo;
    return to;
  }

  movido(o: Objeto, desde: number): void {
    if (o.t === OBJ_SALA) {
      const p = this.piezas.find((x) => x.pos === desde);
      if (p) {
        p.pos = o.pos;
        this.version++;
      }
      return;
    }
    // Arreglo (salas equipadas, parte 1): el mueble de madera que se muda lleva su casilla en la elaboración. Parte 2:
    // también el banco de trabajo que se muda al taller (el taller lo busca por su casilla).
    if (o.t === OBJ_MUEBLE || o.t === OBJ_BANCO) {
      const e = elaboracionOf(this.sim);
      if (e) for (let k = 0; k < e.n; k++) if (e.holder[k] === MUEBLE && e.sitio[k] === desde && (o.t === OBJ_MUEBLE || e.forma[k] === Forma.Banco)) e.sitio[k] = o.pos;
    }
  }

  tarjetaObj(o: Objeto): { titulo: string; texto: string } | null {
    if (o.t !== OBJ_SALA) return null;
    const p = this.piezas.find((x) => x.pos === o.pos);
    const f = (o.n >> 3) & 31;
    const g = o.n & 7;
    const fd = FORMAS[f];
    if (!fd) return null;
    const autor = o.p >= 0 ? (this.sim.names[o.p] ?? "").split(" ")[0] : "";
    const s = p ? this.salaPorId(p.sala) : undefined;
    const titulo = `${cap(fd.nombre)} ${gradoDe(f, g)} (${GRADOS[g]?.marca ?? ""})`.replace(" ()", "");
    const pieza = p ? this.piezaTxt(f, p.mat, p.esc, gradoDe(f, g), autor) : SALAS.pieza(fd.nombre, "piedra", gradoDe(f, g), autor);
    const texto = `${cap(pieza)}. ${cap(fd.uso)}${s ? ` en ${SALAS.el[s.t] ?? "la sala"}` : ""}.`;
    return { titulo, texto };
  }

  // ---------------------------------------------------------------- ayudas

  private nombre(a: number): string {
    return this.nombrePid(this.sim.agents.nameId[a]);
  }

  private nombrePid(pid: number): string {
    return (this.sim.names[pid] ?? "Alguien").split(" ")[0];
  }

  private conArt(f: number): string {
    const fd = FORMAS[f];
    return fd ? `${fd.art} ${fd.nombre}` : "la pieza";
  }

  /** El día pasó: lo de ayer en `me` ya no sirve. */
  podar(): void {
    const dia = Math.floor(this.sim.tick / TICKS_PER_DAY);
    for (const [pid, v] of this.me) if (Math.floor(v / 4) < dia) this.me.delete(pid);
    for (const [s, h] of this.no) if (h <= this.sim.tick) this.no.delete(s);
    // Parte 4: la lámpara seca vuelve a arder; lo guardado busca lugar; la primera sala digna y lo digno que envejece.
    for (const p of this.piezas) if (p.ap && p.ap <= this.sim.tick) p.ap = 0;
    this.reubicar();
    this.mirarDignas();
  }

  // ---------------------------------------------------------------- guardado

  private vacio(): boolean {
    return !this.piezas.length && !this.tareas.length && !this.ok.size && !this.no.size && !this.cam.size && !this.me.size && !this.carta && this.espera < 0 && !this.hitos && !this.dignas.size;
  }

  registrar(): void {
    if (this.guardado || this.vacio()) return;
    this.guardado = true;
    this.sim.saveHooks.set(SALAS_BLOB, () => this.serialize());
  }

  serialize(): ArrayBuffer {
    const o: Saved = { v: FORMAT, n: this.nextId, h: this.hitos };
    if (this.piezas.length) o.pz = this.piezas.map((p) => [p.id, p.sala, p.f, p.mat, p.g, p.esc, p.autor, p.dia, p.pos, p.suyo, p.h, p.de, p.ap]);
    if (this.tareas.length) o.tr = this.tareas.map((t) => [t.k, t.sala, t.f, t.t, t.swap, t.desde, t.mat, t.g, t.esc, t.autor, t.dia, t.suyo, t.tr, t.h, t.de]);
    if (this.ok.size) o.ok = [...this.ok];
    if (this.no.size) o.no = [...this.no];
    if (this.cam.size) o.cam = [...this.cam];
    if (this.me.size) o.me = [...this.me];
    if (this.carta) o.ca = [...this.carta];
    if (this.espera >= 0) o.es = this.espera;
    if (this.dignas.size) o.dg = [...this.dignas];
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = JSON.parse(new TextDecoder().decode(buf)) as Saved;
    if (typeof o !== "object" || o === null || typeof o.v !== "number" || o.v > FORMAT) throw new Error("salas: bloque dañado");
    const num = (x: unknown, d = 0) => (typeof x === "number" && Number.isFinite(x) ? x : d);
    const filas = (x: unknown): number[][] => (Array.isArray(x) ? (x.filter((r) => Array.isArray(r)) as number[][]) : []);
    this.nextId = Math.max(1, num(o.n, 1));
    this.hitos = num(o.h);
    this.piezas = filas(o.pz)
      .filter((r) => r.length >= 9)
      .map((r) => ({ id: num(r[0]), sala: num(r[1]), f: num(r[2]), mat: num(r[3]), g: num(r[4]), esc: num(r[5]), autor: num(r[6], -1), dia: num(r[7]), pos: num(r[8], -1), suyo: num(r[9], -1), h: num(r[10]), de: num(r[11], -1), ap: num(r[12]) }));
    this.tareas = filas(o.tr)
      .filter((r) => r.length >= 11)
      .map((r) => ({ k: (r[0] === 1 ? 1 : r[0] === 2 ? 2 : 0) as 0 | 1 | 2, sala: num(r[1]), f: num(r[2]), t: num(r[3], -1), swap: num(r[4], -1), desde: num(r[5]), mat: num(r[6]), g: num(r[7]), esc: num(r[8]), autor: num(r[9], -1), dia: num(r[10]), suyo: num(r[11], -1), tr: num(r[12]) === 1 ? 1 : 0, h: num(r[13]), de: num(r[14], -1) }));
    this.ok = new Set(Array.isArray(o.ok) ? o.ok.filter((x) => typeof x === "number") : []);
    this.no = new Map(filas(o.no).map((r) => [num(r[0]), num(r[1])] as [number, number]));
    this.cam = new Map(filas(o.cam).map((r) => [num(r[0]), num(r[1])] as [number, number]));
    this.me = new Map(filas(o.me).map((r) => [num(r[0]), num(r[1])] as [number, number]));
    this.carta = Array.isArray(o.ca) && o.ca.length >= 2 ? [num(o.ca[0]), num(o.ca[1])] : null;
    this.espera = num(o.es, -1);
    this.dignas = new Set(Array.isArray(o.dg) ? o.dg.filter((x) => typeof x === "number") : []);
    this.registrar();
  }
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function juntarY(xs: string[]): string {
  if (xs.length <= 1) return xs[0] ?? "";
  return `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`;
}

/** Instala las salas equipadas después de la cava, la autonomía y las obras grandes. */
export function installSalas(sim: Sim, st: SystemsState, pf: PathFinder): Salas {
  const sa = new Salas(sim, st, pf);
  modules.set(sim, sa);
  const blob = sim.restoreBlobs?.[SALAS_BLOB];
  if (blob) {
    sa.restore(blob);
    delete sim.restoreBlobs![SALAS_BLOB];
  }
  const ob = obrasOf(sim);
  if (ob) {
    ob.salaHook = (pos) => sa.geoDe(pos);
    ob.confortHook = (tiles, texto) => sa.confortDe(tiles, texto);
    ob.columnaHook = (i) => construirOf(sim)?.esColumna(i) ?? false;
    // Parte 2: el despertar en el dormitorio, la lámpara que alumbra y el rincón de tallado nuevo en el taller cavado.
    ob.despertarHook = (pid, bed) => sa.despertar(pid, bed);
    ob.luzHook = (tiles) => sa.luzEn(tiles);
    // Taller y despensa completos: el tajo de la sala es la pieza del taller deducido (como el banco pulido).
    ob.tajoHook = (tiles) => sa.tajoEn(tiles);
    ob.rinconSalaHook = () => sa.lugarRincon();
    // Parte 3: el jergón con su cama de madera se dibuja levantado (obras.ts, `nivel`).
    ob.camaMaderaHook = (i) => sa.camaMaderaEn(i);
    ob.camaEscHook = (i) => sa.camaEscEn(i);
    // Muros, parte 6: las camas de madera de las casas (las arma obras.ts con la leña que sobra para las salas).
    ob.camaCasaHook = () => sa.camaCasa();
  }
  // Parte 2: la suciedad baja un paso (barrer sirve): la limpieza de los quehaceres, si están (se instalan después).
  sa.suciedadHook = (tiles) => {
    const q = quehaceresOf(sim);
    return !!q && q.limpieza(tiles) < SUCIA_BAJO;
  };
  const cv = cavaOf(sim);
  if (cv) {
    cv.comioHook = (a, s) => sa.comio(a, s);
    if (ob) ob.salaTarjetaHook = (pos) => {
      const s = cv.hechaEn(pos);
      const t = s ? sa.tarjeta(s) : null;
      return s && t ? { ...t, titulo: SALA_NOMBRE[s.t] ?? "Sala" } : null;
    };
    cv.salaInfoHook = (s) => sa.tarjeta(s);
  }
  const au = autonomiaOf(sim);
  if (au) {
    au.salasHoja = { fila: () => sa.fila(), casillas: () => sa.casillas(), parar: (on) => sa.pararFila(on) };
    if (au.paradas.has("equipar")) sa.pararFila(true);
  }
  const vi = vistaOf(sim);
  if (vi) {
    const prevM = vi.mudarHook;
    vi.mudarHook = (o) => (o.t === OBJ_SALA ? sa.mudar(o) : (prevM?.(o) ?? -1));
    const prevV = vi.movidoHook;
    vi.movidoHook = (o, desde) => {
      sa.movido(o, desde);
      prevV?.(o, desde);
    };
    // Taller y despensa completos: la despensa cuidada (sus anaqueles) conserva un poco más.
    vi.conservaSalaHook = () => sa.conservaSala();
    const prevT = vi.tarjetaExtraHook;
    vi.tarjetaExtraHook = (o) => sa.tarjetaObj(o) ?? prevT?.(o) ?? null;
  }
  st.jobs.custom[JOB_TALLAR_PIEZA] = {
    ticks: 360,
    time: (t) => {
      const ta = sa.tareas.find((x) => x.k === 0 && x.t === t);
      const s = ta ? cavaOf(sim)?.salas.find((x) => x.id === ta.sala) : undefined;
      return (s && ta ? EQUIPO[s.t]?.find((d) => d.f === ta.f)?.ticks : undefined) ?? 360;
    },
    complete: (_id, t, a) => sa.tallado(t, a),
    label: (w) => SALAS.labelTallar(w),
  };
  st.jobs.custom[JOB_PONER_PIEZA] = { ticks: PONER_TICKS, complete: (_id, t, a) => sa.puesto_(t, a), label: (w) => SALAS.labelLlevar(w) };
  sim.onCommand("choose", (_s, cmd: Command) => {
    if (cmd.type === "choose") sa.choose(cmd.card, cmd.option);
  });
  sim.addSystem({ name: "salas", period: SALAS_PERIODO, offset: 23, run: () => sa.pasar() });
  sim.addSystem({ name: "salas-dia", period: TICKS_PER_DAY, offset: 611, run: () => sa.podar() });
  return sa;
}
