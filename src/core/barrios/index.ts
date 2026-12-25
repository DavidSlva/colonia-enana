/**
 * Fase 11, tramo 11d: barrios y servicios, la ciudad como unidad (docs/diseno.md, "Fase 11: tramos paralelos y sus
 * contratos", fila 11d y V11, V12; decisión "Fase 11, tramo 11d: barrios y servicios" en docs/decisiones.md; contrato
 * en src/core/industria/api.ts).
 *
 *  - EL PLAN DE CIUDAD DECIDE (lo trascendental, cimiento 13): el jugador traza barrios con el dedo (rectángulos de
 *    BARRIO_LADO × BARRIO_LADO o menos, vistos desde arriba: valen para todos los niveles), con su uso (vivienda,
 *    talleres, almacenes, fábricas, mixto) y su prioridad (0..3, la que lee la luz de 11c). Cada barrio recibe su nombre
 *    en la lengua de la colonia AL TRAZARLO (`fresh`, una vez, en la orden; leer nunca llama a `fresh`).
 *  - LA COLONIA LLENA: el plan suma o resta puntos al sitio de lo que se pone solo (camas, nichos, rincones, estantes)
 *    envolviendo el gancho del plano (`st.planoHook` y `planoCausaHook`, como las zonas Z1; también el de la vista):
 *    en un barrio de vivienda se duerme, en uno de talleres o fábricas no. La causa de la tarjeta lo dice ("Según el
 *    plan de la ciudad: Barrio …, de vivienda").
 *  - SERVICIOS POR BARRIO (agua de la fuente, luz, calor, curar, escuela, orden) una vez por día, con su alcance:
 *    la obra de un servicio cubre su barrio y los que `servicioLlega` dice (los 8 de alrededor en la rejilla de 64);
 *    el calor solo el barrio donde arde el fuego; la luz la dice 11c (`luzEn`; sin red, la pregunta no existe). La
 *    tarjeta dice "lo que falta en el barrio" según su uso.
 *  - LO INTERMEDIO VA CON CARTA: la fuente pública (106) para un barrio habitado sin agua de la fuente, la escuela (107)
 *    para un barrio con niños, la fábrica (105) que pide un patrón en un barrio de fábricas; Sí deja el fantasma y un
 *    trabajo (`JOB_BARRIO`, también de la cuadrilla N1); el fantasma se quita o se mueve con un toque.
 *  - LA FÁBRICA: muchas manos al ritmo de una máquina (a pulso, sin la potencia de 11a, la mitad); hace herramientas
 *    de hierro de grado parejo para la reserva que falta; el patrón (o el gremio, o la junta, según la forma de la era)
 *    pide una vez por estación con una carta que dice lo que cuesta (`fabrica:patron`).
 *  - N1 POR BARRIO: la cuadrilla rinde un 5 % más por cada servicio que tiene el barrio del frente (agua, calor,
 *    curar, orden), por `BarriosHook` en systems/n1.ts.
 *
 * Perezoso: sin un saber del tramo (en `SABER_FUTURO` hasta 11h) ni bloque guardado no corre, no guarda y no toca
 * ningún gancho: el `stateHash` de una partida de hoy es el de siempre. `darBarrios` (testkit.ts) abre el módulo en las
 * partidas armadas. Bloque "barrios" (JSON, FORMAT 1); flujo "barrios" solo para elegir lo que pide el patrón y quién.
 */
import type { Sim, Command } from "../sim";
import type { SystemsState } from "../systems/state";
import { Mark, Tile } from "../map";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY, DAYS_PER_SEASON } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { cancelJob } from "../systems/jobs";
import { obrasOf } from "../systems/obras";
import { vistaOf, OBJ_CURA, OBJ_ARMERO, OBJ_CAMPANA } from "../systems/vista";
import { stoneAgeOf } from "../systems/stoneage";
import { saberOf } from "../saber";
import { elaboracionOf } from "../elaboracion";
import { zonasOf } from "../zonas";
import { tieneForma } from "../eras/forma";
import { lenguaOf } from "../idioma";
import { hashString } from "../rng";
import { Stage } from "../people/life";
import { ObraTipo } from "../../content/obras";
import { Forma, Grado, MAT_HIERRO, NUM_FORMAS } from "../../content/formas";
import {
  BARRIOS_BLOB, BARRIOS_STREAM, BARRIO_LADO, INDUSTRIA_FORMAT, OBJ_INDUSTRIA, SERVICIOS, barrioDe, ganchosIndustria, luzEn, potenciaDe,
  publicarIndustria, servicioLlega, type HechoIndustria, type IndustriaFoto, type Prioridad, type Servicio, type UsoBarrio,
} from "../industria/api";
import {
  BARRIOS_TXT as T, FABRICA_PCT, FORMA_COMUN, FORMA_GREMIOS, FORMA_PATRONES, OBRAS_BARRIO, OBRA_BARRIO, PEDIDOS, PEDIDOS_DE_FORMA, PEDIDO_TXT,
  SABERES_BARRIOS, SERVICIO_NOMBRE, USOS_BARRIO, USO_DEF, type DestinoBarrio, type ObraBarrioK, type PedidoK,
} from "../../content/barrios";

export { BARRIOS_BLOB };

/**
 * Trabajo de levantar una obra de barrio (fuente, escuela, fábrica). No está en systems/worktypes.ts (archivo de otro
 * dueño en esta fase): número alto (141; el 140 es JOB_VAPOR de 11a) para no chocar con los de la fase 10 (110..126) ni con los de otros tramos
 * de la fase 11; se trabaja desde una vecina; la cuadrilla N1 también lo toma.
 */
export const JOB_BARRIO = 141;
/** Tope de barrios por ciudad (costo: `barrio(i)` recorre la lista). */
export const BARRIOS_TOPE = 32;
/** Lado mínimo de un barrio. */
export const BARRIO_MIN = 4;
/** Niños desde los que un barrio pide escuela. */
export const NINOS_ESCUELA = 3;
/** La fábrica: manos de base, tope, y cuánto cuesta una pieza (manos × % por día). */
export const FABRICA_MANOS = 4;
export const FABRICA_MANOS_TOPE = 30;
export const PIEZA_COSTO = 400;
/** Piezas que la fábrica guarda si la reserva no pide (el resto se pierde: no se amontona sin fin). */
export const PIEZAS_TOPE = 40;
/** % que suma cada servicio a la cuadrilla N1 de un barrio (agua, calor, curar, orden). */
export const N1_SERVICIO_PCT = 5;
/** Desde estos puntos el plan "no quiere" que se duerma ahí (USO_DEF: talleres, almacenes, fábricas). */
export const NO_DORMIR = -400;

const OBJ_DE: Readonly<Record<ObraBarrioK, number>> = { fuente: OBJ_INDUSTRIA.fuentePublica, escuela: OBJ_INDUSTRIA.escuela, fabrica: OBJ_INDUSTRIA.fabrica };
const bit = (s: Servicio) => 1 << SERVICIOS.indexOf(s);

/** Qué destino del plan pide cada tipo de obra u objeto que pregunta al plano (`planoHook(tipo, i)`). */
const TIPO_DESTINO: Readonly<Record<string, DestinoBarrio>> = {
  jergon: "dormir", nicho: "dormir", cama: "dormir", dormir: "dormir",
  tallado: "trabajar", taller: "trabajar", banco: "trabajar", repisa: "trabajar", lascas: "trabajar", telar: "trabajar", tina: "trabajar",
  estantes: "guardar", vasijas: "guardar", despensa: "guardar", tiestos: "guardar", lena: "guardar",
  hoguera: "comer", comedor: "comer", horno: "comer", ahumadero: "comer",
};

export interface BarrioS {
  id: number;
  /** El nombre en la lengua y su traducción (dados al trazarlo). */
  word: string;
  es: string;
  x0: number; y0: number; x1: number; y1: number;
  uso: number;
  prio: Prioridad;
  dia: number;
  /** Días hasta los que no se vuelve a proponer la fuente, la escuela o la fábrica ("Ahora no"). */
  noFuente: number;
  noEscuela: number;
  noFabrica: number;
  /** Derivado del día (se guarda: lo lee la cuadrilla entre un día y otro): servicios en bits, gente y niños. */
  serv: number;
  gente: number;
  ninos: number;
}

export interface ObraB {
  k: number;
  pos: number;
  /** 0 fantasma en obra, 1 hecha. */
  est: number;
  barrio: number;
  dia: number;
  dueno: number;
  /** La fábrica: manos de más, % del ajuste, raciones de más (o de menos) por día, turno largo y parada hasta el día. */
  extra: number;
  ajuste: number;
  come: number;
  turno: number;
  parada: number;
  /** Lo acumulado hacia la próxima pieza, las piezas de hoy y las guardadas. */
  acc: number;
  hoy: number;
  guardadas: number;
  /** Quien pide (persona) y el día del último pedido. */
  patron: number;
  pedidoDia: number;
  /** La junta: si al terminar la parada suma manos. */
  junta: number;
}

type CartaK = "fuente" | "escuela" | "fabrica" | "pedido";
interface Carta { card: number; k: CartaK; barrio: number; pos: number; pedido: number; n: number }

export type OrdenBarrios =
  | { type: "barrios"; act: "trazar"; x0: number; y0: number; x1: number; y1: number; uso: UsoBarrio; prioridad?: number }
  | { type: "barrios"; act: "uso"; id: number; uso: UsoBarrio }
  | { type: "barrios"; act: "prioridad"; id: number; n: number }
  | { type: "barrios"; act: "quitar"; id: number }
  | { type: "barrios"; act: "quitar_obra"; pos: number }
  | { type: "barrios"; act: "mover_obra"; pos: number; to: number };

/** Lo que ve la pantalla (11j: la lente de la ciudad). */
export interface BarriosVista {
  version: number;
  barrios: { id: number; nombre: string; es: string; uso: UsoBarrio; prioridad: number; rect: [number, number, number, number]; servicios: number; falta: Servicio[]; gente: number }[];
  obras: { k: ObraBarrioK; pos: number; fantasma: boolean; barrio: number }[];
}

interface Bloque {
  v: number;
  dados: string[];
  forma: string;
  nextId: number;
  firsts: number;
  barrios: (number | string)[][];
  obras: number[][];
  cartas: (number | string)[][];
}

const modules = new WeakMap<Sim, Barrios>();

/** Los barrios de una partida (undefined sin registerSystems). */
export function barriosOf(sim: Sim): Barrios | undefined {
  return modules.get(sim);
}

export class Barrios {
  activo = false;
  dados = new Set<string>();
  /** Forma de la era dada por una partida armada ("" = la del módulo de eras, o la de los patrones si no hay). */
  forma = "";
  barrios: BarrioS[] = [];
  obras: ObraB[] = [];
  cartas: Carta[] = [];
  nextId = 1;
  /** Bits de "primera vez": 1 barrio trazado; 2 + k la primera obra de cada tipo. */
  firsts = 0;
  version = 0;

  constructor(private readonly sim: Sim, private readonly st: SystemsState) {}

  private get m() {
    return this.sim.map;
  }
  private hoy(): number {
    return Math.floor(this.sim.tick / TICKS_PER_DAY);
  }

  // ---------------------------------------------------------------- saber y arranque

  sabe(id: string): boolean {
    return this.dados.has(id) || !!saberOf(this.sim)?.has(id);
  }

  /** Partida armada (testkit.ts): la colonia sabe estos saberes del tramo. Abre el módulo. */
  dar(ids: readonly string[] = SABERES_BARRIOS): void {
    for (const id of ids) if ((SABERES_BARRIOS as readonly string[]).includes(id)) this.dados.add(id);
    this.activar();
  }

  /** Abre el módulo: su bloque y sus ganchos. Una sola vez. */
  activar(): void {
    if (this.activo) return;
    this.activo = true;
    const sim = this.sim;
    const st = this.st;
    sim.saveHooks.set(BARRIOS_BLOB, () => this.serialize());
    ganchosIndustria(sim).barrios = { barrio: (i) => this.barrioIdEn(i), servicio: (b, s) => this.servicio(b, s) };
    const base = st.planoHook;
    st.planoHook = (tipo, i) => (base ? base(tipo, i) : 0) + this.puntos(tipo, i);
    const baseCausa = st.planoCausaHook;
    st.planoCausaHook = (tipo, i) => this.causa(tipo, i) ?? (baseCausa ? baseCausa(tipo, i) : "");
    // La mudanza sola de los jergones (cava.ts → `Obras.mudarJergon`) tampoco lleva a dormir donde el plan no lo quiere.
    const ob = obrasOf(sim);
    if (ob) {
      const mudar = ob.mudarJergon.bind(ob);
      ob.mudarJergon = (pos, to) => (this.puntos("jergon", to) <= NO_DORMIR ? false : mudar(pos, to));
    }
    const vi = vistaOf(sim);
    if (vi) {
      const vb = vi.planoHook;
      vi.planoHook = (tipo, i) => (vb ? vb(tipo, i) : 0) + this.puntos(tipo, i);
    }
  }

  /** La forma de la era que manda en la fábrica. */
  formaEra(): string {
    if (this.forma) return this.forma;
    for (const f of [FORMA_PATRONES, FORMA_GREMIOS, FORMA_COMUN]) if (tieneForma(this.sim, f)) return f;
    return FORMA_PATRONES;
  }

  // ---------------------------------------------------------------- consultas

  private xy(i: number): [number, number] {
    const m = this.m;
    return [i % m.w, Math.floor((i % (m.w * m.h)) / m.w)];
  }

  /** El barrio trazado que cubre la casilla (cualquier nivel), o undefined. */
  barrioEn(i: number): BarrioS | undefined {
    if (!this.barrios.length || i < 0 || i >= this.m.size) return undefined;
    const [x, y] = this.xy(i);
    for (const b of this.barrios) if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) return b;
    return undefined;
  }
  /** `BarriosHook.barrio`: el id del barrio de la casilla, −1 fuera de los barrios trazados. */
  barrioIdEn(i: number): number {
    return this.barrioEn(i)?.id ?? -1;
  }
  barrio(id: number): BarrioS | undefined {
    return this.barrios.find((b) => b.id === id);
  }
  servicio(id: number, s: Servicio): boolean {
    const b = this.barrio(id);
    return !!b && (b.serv & bit(s)) !== 0;
  }
  obraEn(pos: number): ObraB | undefined {
    return this.obras.find((o) => o.pos === pos);
  }
  usoDe(b: BarrioS): UsoBarrio {
    return USOS_BARRIO[b.uso] ?? "mixto";
  }

  /** Puntos del plan de la ciudad para poner algo de tipo `tipo` en `i` (0 fuera de los barrios). */
  puntos(tipo: string, i: number): number {
    const d = TIPO_DESTINO[tipo];
    if (d === undefined) return 0;
    const b = this.barrioEn(i);
    return b ? USO_DEF[this.usoDe(b)].puntos[d] : 0;
  }
  causa(tipo: string, i: number): string | null {
    if (this.puntos(tipo, i) <= 0) return null;
    const b = this.barrioEn(i)!;
    return T.plan(b.word, USO_DEF[this.usoDe(b)].nombre);
  }

  /** Lo que le falta al barrio según su uso (la luz solo si hay red). */
  falta(b: BarrioS): Servicio[] {
    const out: Servicio[] = [];
    for (const s of USO_DEF[this.usoDe(b)].pide) {
      if (s === "luz" && luzEn(this.sim, b.id) === null) continue;
      if (s === "escuela" && b.ninos === 0) continue;
      if (!(b.serv & bit(s))) out.push(s);
    }
    return out;
  }

  // ---------------------------------------------------------------- órdenes

  probarTrazar(x0: number, y0: number, x1: number, y1: number): string | null {
    const m = this.m;
    if (!this.sabe("plano_ciudad")) return T.no.noSabe;
    if (![x0, y0, x1, y1].every(Number.isInteger)) return T.no.fuera;
    const ax = Math.min(x0, x1), bx = Math.max(x0, x1), ay = Math.min(y0, y1), by = Math.max(y0, y1);
    if (ax < 0 || ay < 0 || bx >= m.w || by >= m.h) return T.no.fuera;
    if (bx - ax + 1 > BARRIO_LADO || by - ay + 1 > BARRIO_LADO) return T.no.grande(BARRIO_LADO);
    if (bx - ax + 1 < BARRIO_MIN || by - ay + 1 < BARRIO_MIN) return T.no.chico;
    if (this.barrios.some((b) => ax <= b.x1 && bx >= b.x0 && ay <= b.y1 && by >= b.y0)) return T.no.pisa;
    if (this.barrios.length >= BARRIOS_TOPE) return T.no.tope(BARRIOS_TOPE);
    return null;
  }

  orden(c: OrdenBarrios): void {
    if (!this.activo && !SABERES_BARRIOS.some((id) => this.sabe(id))) return;
    this.activar();
    const sim = this.sim;
    if (c.act === "trazar") {
      const no = this.probarTrazar(c.x0, c.y0, c.x1, c.y1);
      if (no) return sim.say(no);
      const uso = Math.max(0, USOS_BARRIO.indexOf(c.uso));
      const id = this.nextId++;
      // El nombre se da UNA vez, aquí (la orden): `fresh` lo anota en el registro de la lengua.
      const lg = lenguaOf(sim);
      const n = lg?.fresh(0, "lugar", hashString(`barrio:${sim.seed}:${id}`)) ?? null;
      const word = n?.word ?? `${id}`;
      const es = n?.spanish ?? n?.gloss ?? word;
      const b: BarrioS = {
        id, word, es, x0: Math.min(c.x0, c.x1), y0: Math.min(c.y0, c.y1), x1: Math.max(c.x0, c.x1), y1: Math.max(c.y0, c.y1),
        uso, prio: Math.max(0, Math.min(3, Math.floor(c.prioridad ?? 1))) as Prioridad, dia: this.hoy(), noFuente: 0, noEscuela: 0, noFabrica: 0, serv: 0, gente: 0, ninos: 0,
      };
      this.barrios.push(b);
      this.calcular();
      sim.say(T.dicho.trazado(word, USO_DEF[USOS_BARRIO[uso]].nombre));
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "ind:barrio:trazado", x: T.cronicaBarrio(word, es, USO_DEF[USOS_BARRIO[uso]].nombre) });
      if (!(this.firsts & 1)) {
        this.firsts |= 1;
        vistaOf(sim)?.momentoOtro("ind:barrios", "La ciudad trazada", T.primeraBarrio(word), -1, this.m.idx((b.x0 + b.x1) >> 1, (b.y0 + b.y1) >> 1, 0));
      }
    } else if (c.act === "uso" || c.act === "prioridad" || c.act === "quitar") {
      const b = this.barrio(c.id);
      if (!b) return sim.say(T.no.noHay);
      if (c.act === "uso") b.uso = Math.max(0, USOS_BARRIO.indexOf(c.uso));
      else if (c.act === "prioridad") b.prio = Math.max(0, Math.min(3, Math.floor(c.n) || 0)) as Prioridad;
      else {
        // Lo hecho queda; lo que estaba en obra en el barrio se quita (era una propuesta del plan).
        for (const o of this.obras.filter((x) => x.barrio === b.id && x.est === 0)) this.quitarObra(o.pos, true);
        this.barrios = this.barrios.filter((x) => x !== b);
        sim.say(T.dicho.quitado(b.word));
      }
    } else if (c.act === "quitar_obra") this.quitarObra(c.pos, false);
    else if (c.act === "mover_obra") this.moverObra(c.pos, c.to);
    this.version++;
  }

  /** ✕ Quitar el fantasma de una obra de barrio (devuelve la piedra). Lo hecho no se quita aquí. */
  quitarObra(pos: number, callado: boolean): void {
    const o = this.obraEn(pos);
    if (!o || o.est !== 0) return;
    const jobs = this.st.jobs;
    const id = jobs.jobAt[pos];
    if (id >= 0 && jobs.kind[id] === JOB_BARRIO) cancelJob(this.sim, this.st, id);
    this.sim.stock.stone += OBRA_BARRIO[OBRAS_BARRIO[o.k]].piedra;
    this.obras = this.obras.filter((x) => x !== o);
    if (!callado) this.sim.say(T.dicho.fantasmaQuitado(OBRA_BARRIO[OBRAS_BARRIO[o.k]].nombre));
    this.version++;
  }

  /** ↔ Mover el fantasma a otra casilla libre del mismo barrio. */
  moverObra(pos: number, to: number): void {
    const o = this.obraEn(pos);
    if (!o || o.est !== 0 || !this.libre(to) || this.barrioIdEn(to) !== o.barrio) return void this.sim.say(T.no.sinLugar);
    const jobs = this.st.jobs;
    const id = jobs.jobAt[pos];
    if (id >= 0 && jobs.kind[id] === JOB_BARRIO) cancelJob(this.sim, this.st, id);
    o.pos = to;
    jobs.create(to, JOB_BARRIO);
    this.version++;
  }

  // ---------------------------------------------------------------- sitio de una obra

  private libre(i: number): boolean {
    const m = this.m;
    if (!Number.isInteger(i) || i < 0 || i >= m.size || m.tiles[i] !== Tile.Open || !m.walkable(i)) return false;
    if (m.marks[i] !== Mark.None || this.st.jobs.jobAt[i] >= 0 || this.obraEn(i)) return false;
    if (vistaOf(this.sim)?.ocupa(i) || obrasOf(this.sim)?.obraAt(i)) return false;
    const zk = zonasOf(this.sim)?.zonaEn(i) ?? null;
    if (zk === "noaqui" || zk === "nopasar" || zk === "huerto") return false;
    const x = m.xOf(i), y = m.yOf(i), z = m.zOf(i);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (m.inBounds(x + dx, y + dy, z) && m.walkable(m.idx(x + dx, y + dy, z))) return true;
    return false;
  }

  /** El nivel donde vive el barrio: el de la mayoría de sus camas, o el del ancla de la colonia. */
  private nivelDe(b: BarrioS): number {
    const ob = obrasOf(this.sim);
    const m = this.m;
    const cuenta = new Map<number, number>();
    if (ob)
      for (const o of ob.obras) {
        if (o.tipo !== ObraTipo.Jergon && o.tipo !== ObraTipo.Nicho) continue;
        if (this.barrioEn(o.pos) !== b) continue;
        const z = m.zOf(o.pos);
        cuenta.set(z, (cuenta.get(z) ?? 0) + 1);
      }
    let best = -1, n = 0;
    for (const [z, c] of [...cuenta].sort((a, c2) => a[0] - c2[0])) if (c > n) { best = z; n = c; }
    if (best >= 0) return best;
    const a = ob?.ancla().pos ?? -1;
    return a >= 0 ? m.zOf(a) : 0;
  }

  /**
   * El mejor sitio libre del barrio para una obra: lo más cerca de su centro (anillos desde el centro; en un anillo, el
   * de menor índice); −1 si no hay. Para en el primer anillo con sitio: casi siempre mira unas pocas casillas.
   */
  sitio(b: BarrioS): number {
    const m = this.m;
    const z = this.nivelDe(b);
    const cx = (b.x0 + b.x1) >> 1, cy = (b.y0 + b.y1) >> 1;
    const rMax = Math.max(cx - b.x0, b.x1 - cx, cy - b.y0, b.y1 - cy);
    for (let r = 0; r <= rMax; r++) {
      const ya = Math.max(b.y0, cy - r), yb = Math.min(b.y1, cy + r);
      for (let y = ya; y <= yb; y++) {
        if (y === cy - r || y === cy + r) {
          for (let x = Math.max(b.x0, cx - r); x <= Math.min(b.x1, cx + r); x++) if (this.libre(m.idx(x, y, z))) return m.idx(x, y, z);
        } else {
          if (cx - r >= b.x0 && this.libre(m.idx(cx - r, y, z))) return m.idx(cx - r, y, z);
          if (cx + r <= b.x1 && this.libre(m.idx(cx + r, y, z))) return m.idx(cx + r, y, z);
        }
      }
    }
    return -1;
  }

  /** Sí en la carta: el fantasma y su trabajo. */
  private levantar(k: ObraBarrioK, b: BarrioS, pos: number, patron = -1): boolean {
    const sim = this.sim;
    const def = OBRA_BARRIO[k];
    if (sim.stock.stone < def.piedra) {
      sim.say(T.no.piedra(def.piedra));
      return false;
    }
    if (!this.libre(pos)) pos = this.sitio(b);
    if (pos < 0) {
      sim.say(T.no.sinLugar);
      return false;
    }
    sim.stock.stone -= def.piedra;
    this.obras.push({ k: OBRAS_BARRIO.indexOf(k), pos, est: 0, barrio: b.id, dia: this.hoy(), dueno: -1, extra: 0, ajuste: 0, come: 0, turno: -1, parada: -1, acc: 0, hoy: 0, guardadas: 0, patron, pedidoDia: this.hoy(), junta: 0 });
    this.st.jobs.create(pos, JOB_BARRIO);
    this.version++;
    return true;
  }

  /** El trabajo terminado: la obra queda hecha y su objeto en el mapa. */
  completar(t: number, a: number): void {
    const sim = this.sim;
    const o = this.obraEn(t);
    if (!o || o.est !== 0) return;
    const k = OBRAS_BARRIO[o.k];
    const def = OBRA_BARRIO[k];
    const vi = vistaOf(sim);
    // La obra hecha vive en el bloque del tramo (no en los objetos de vista.ts: el contrato 11·0 deja OBJ_INDUSTRIA
    // fuera de OBJ_FUERA); su número OBJ_INDUSTRIA viaja en `vista()`/`foto` para que 11j la dibuje.
    o.est = 1;
    o.dueno = sim.agents.nameId[a];
    o.dia = this.hoy();
    o.pedidoDia = this.hoy();
    const quien = sim.names[o.dueno] ?? "Alguien";
    const b = this.barrio(o.barrio);
    const nb = b ? T.nombre(b.word) : "barrio";
    sim.say(T.dicho.hecha(quien.split(" ")[0], def.nombre));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: k === "fabrica" ? 2 : 1, a: o.dueno, s: `ind:obra:${k}`, x: def.cronica.replace("{n}", quien).replace("{b}", nb) });
    if (!(this.firsts & (2 << o.k))) {
      this.firsts |= 2 << o.k;
      vi?.momentoOtro(`ind:${k}`, def.nombre, def.primera, o.dueno, o.pos);
    }
    // Los del barrio ven cumplido lo que pedían (la fuente, la escuela).
    if (b && k !== "fabrica") {
      const obs = obrasOf(sim);
      const ag = sim.agents;
      for (let x = 0; x < ag.count; x++) {
        if (ag.tier[x] !== Tier.Detailed || ag.activity[x] === Activity.Dead) continue;
        const p = obs?.lugarAsignado(x) ?? -1;
        if (p >= 0 && this.barrioEn(p) === b) sim.people?.addThought(ag.nameId[x], "le_dieron_lo_pedido");
      }
    }
    this.calcular();
    this.version++;
  }

  // ---------------------------------------------------------------- el día

  /** Servicios, gente y niños de cada barrio (una vez por día y al cambiar el plan). */
  calcular(): void {
    if (!this.barrios.length) return;
    const sim = this.sim;
    const m = this.m;
    const W = m.w;
    const puntos: [number, number][] = []; // [casilla, bit]
    for (const o of this.obras) {
      if (o.est !== 1) continue;
      const k = OBRAS_BARRIO[o.k];
      if (k === "fuente") puntos.push([o.pos, bit("agua")]);
      else if (k === "escuela") puntos.push([o.pos, bit("escuela")]);
    }
    for (const v of vistaOf(sim)?.objs ?? []) {
      if (v.t === OBJ_CURA) puntos.push([v.pos, bit("curar")]);
      else if (v.t === OBJ_ARMERO || v.t === OBJ_CAMPANA) puntos.push([v.pos, bit("orden")]);
    }
    const fuegos: number[] = [];
    const sa = stoneAgeOf(sim);
    if (sa) for (let h = 0; h < sa.hearthPos.length; h++) if (sa.hearthFuel[h] > 0) fuegos.push(sa.hearthPos[h]);
    for (const b of this.barrios) {
      const celda = barrioDe((b.x0 + b.x1) >> 1, (b.y0 + b.y1) >> 1, W);
      let s = 0;
      for (const [p, bt] of puntos) {
        if (s & bt) continue;
        const px = m.xOf(p), py = m.yOf(p);
        const dentro = px >= b.x0 && px <= b.x1 && py >= b.y0 && py <= b.y1;
        if (dentro || servicioLlega(barrioDe(px, py, W), celda, W)) s |= bt;
      }
      for (const f of fuegos) if (this.barrioEn(f) === b) { s |= bit("calor"); break; }
      if (luzEn(sim, b.id) === true) s |= bit("luz");
      b.serv = s;
      b.gente = 0;
      b.ninos = 0;
    }
    const ob = obrasOf(sim);
    const ag = sim.agents;
    const people = sim.people;
    if (ob)
      for (let a = 0; a < ag.count; a++) {
        if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
        const p = ob.lugarAsignado(a);
        if (p < 0) continue;
        const b = this.barrioEn(p);
        if (!b) continue;
        b.gente++;
        if (people?.lifeStage?.(ag.nameId[a]) === Stage.Nino) b.ninos++;
      }
  }

  /** La pasada del día: servicios, las cartas de lo que falta, la fábrica y su patrón. */
  diaPasa(): void {
    if (!this.activo) {
      if (!SABERES_BARRIOS.some((id) => this.sabe(id))) return;
      this.activar();
    }
    const sim = this.sim;
    this.cartas = this.cartas.filter((c) => sim.cards.some((k) => k.id === c.card));
    this.calcular();
    for (const o of this.obras) if (o.est === 1 && OBRAS_BARRIO[o.k] === "fabrica") this.fabricaDia(o);
    if (!this.cartas.length) this.proponer();
    this.version++;
  }

  /** Una carta por vez: la fuente, la escuela, la fábrica, lo que pide el patrón (en ese orden). */
  private proponer(): void {
    const sim = this.sim;
    const hoy = this.hoy();
    const orden = [...this.barrios].sort((a, b) => b.prio - a.prio || a.id - b.id);
    const enObra = (k: ObraBarrioK, b: BarrioS) => this.obras.some((o) => o.k === OBRAS_BARRIO.indexOf(k) && o.barrio === b.id && o.est === 0);
    if (this.sabe("plano_ciudad")) {
      for (const b of orden) {
        const uso = this.usoDe(b);
        if (!USO_DEF[uso].pide.includes("agua") || b.serv & bit("agua") || b.gente === 0 || b.noFuente > hoy || enObra("fuente", b)) continue;
        const pos = this.sitio(b);
        if (pos < 0) continue;
        const p = OBRA_BARRIO.fuente.piedra;
        this.publicar("barrio:sin_servicio", pos, -1, T.sinServicio(b.word, SERVICIO_NOMBRE.agua));
        const card = sim.addCard({
          title: T.cartas.fuente.titulo, text: T.cartas.fuente.texto(b.word, b.gente, p), options: [T.cartas.fuente.si, T.cartas.fuente.no],
          cause: T.cartas.fuente.causa(b.word), porque: [T.cartas.fuente.causa(b.word), T.tarjeta.gente(b.gente)], source: "ind:barrios:fuente", lugar: pos, auto: 1,
        });
        this.cartas.push({ card, k: "fuente", barrio: b.id, pos, pedido: -1, n: 0 });
        return;
      }
      for (const b of orden) {
        if (b.ninos < NINOS_ESCUELA || b.serv & bit("escuela") || b.noEscuela > hoy || enObra("escuela", b) || !USO_DEF[this.usoDe(b)].pide.includes("escuela")) continue;
        const pos = this.sitio(b);
        if (pos < 0) continue;
        const p = OBRA_BARRIO.escuela.piedra;
        const card = sim.addCard({
          title: T.cartas.escuela.titulo, text: T.cartas.escuela.texto(b.word, b.ninos, p), options: [T.cartas.escuela.si, T.cartas.escuela.no],
          cause: T.cartas.escuela.causa(b.word), porque: [T.cartas.escuela.causa(b.word)], source: "ind:barrios:escuela", lugar: pos, auto: 1,
        });
        this.cartas.push({ card, k: "escuela", barrio: b.id, pos, pedido: -1, n: 0 });
        return;
      }
    }
    if (this.sabe("fabrica")) {
      for (const b of orden) {
        if (this.usoDe(b) !== "fabricas" || b.noFabrica > hoy || this.obras.some((o) => o.k === OBRAS_BARRIO.indexOf("fabrica") && o.barrio === b.id)) continue;
        const pos = this.sitio(b);
        if (pos < 0) continue;
        const patron = this.elegirPatron();
        const quien = patron >= 0 ? (sim.names[patron] ?? "Alguien").split(" ")[0] : "Alguien";
        const pct = FABRICA_PCT[this.formaEra()] ?? 100;
        const card = sim.addCard({
          title: T.cartas.fabrica.titulo, text: T.cartas.fabrica.texto(quien, b.word, OBRA_BARRIO.fabrica.piedra, pct, potenciaDe(sim).n > 0), options: [T.cartas.fabrica.si, T.cartas.fabrica.no],
          cause: T.cartas.fabrica.causa(b.word), porque: [T.cartas.fabrica.causa(b.word)], source: "ind:barrios:fabrica", lugar: pos, auto: 1, ...(patron >= 0 ? { personId: patron } : {}),
        });
        this.cartas.push({ card, k: "fabrica", barrio: b.id, pos, pedido: -1, n: patron });
        return;
      }
      for (const o of this.obras) {
        if (o.est !== 1 || OBRAS_BARRIO[o.k] !== "fabrica" || hoy < o.pedidoDia + DAYS_PER_SEASON || o.parada > hoy) continue;
        const b = this.barrio(o.barrio);
        if (!b) continue;
        const lista = PEDIDOS_DE_FORMA[this.formaEra()] ?? PEDIDOS_DE_FORMA[FORMA_PATRONES];
        const pk = lista[sim.stream(BARRIOS_STREAM).int(lista.length)];
        o.pedidoDia = hoy;
        const n = this.costoPedido(pk, o);
        const quien = o.patron >= 0 ? (sim.names[o.patron] ?? "Alguien").split(" ")[0] : "El patrón";
        const costo = PEDIDO_TXT[pk].costo(n);
        const causa = T.cartas.pedido.causa(pk, b.word);
        const card = sim.addCard({
          title: T.cartas.pedido.titulo(pk), text: T.cartas.pedido.texto(pk, quien, b.word, costo), options: [T.cartas.pedido.si, T.cartas.pedido.no],
          cause: causa, porque: [causa, `Cuesta: ${costo}`], source: `ind:fabrica:${pk}`, lugar: o.pos, auto: 1, ...(o.patron >= 0 ? { personId: o.patron } : {}),
        });
        this.cartas.push({ card, k: "pedido", barrio: b.id, pos: o.pos, pedido: PEDIDOS.indexOf(pk), n });
        this.publicar("fabrica:patron", o.pos, o.patron, T.patron(pk, b.word));
        return;
      }
    }
  }

  /** Quien pide la fábrica: un adulto con nombre, sorteado con el flujo del tramo. */
  private elegirPatron(): number {
    const sim = this.sim;
    const ag = sim.agents;
    const c: number[] = [];
    for (let a = 0; a < ag.count; a++)
      if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && sim.people?.lifeStage?.(ag.nameId[a]) !== Stage.Nino) c.push(ag.nameId[a]);
    if (!c.length) return -1;
    return c[sim.stream(BARRIOS_STREAM).int(c.length)];
  }

  /** El número de lo que cuesta un pedido (lo dice la carta; lo mismo se cobra). */
  costoPedido(k: PedidoK, o: ObraB): number {
    const manos = this.manos(o);
    if (k === "turno") return Math.max(1, Math.ceil(manos / 2));
    if (k === "manos") return 3;
    if (k === "pan") return this.obreros().length;
    if (k === "ajuste") return 30;
    return 10; // junta: días
  }

  /** Los N0 que duermen en barrios de vivienda (los obreros de la fábrica). */
  private obreros(): number[] {
    const sim = this.sim;
    const ob = obrasOf(sim);
    const ag = sim.agents;
    const out: number[] = [];
    if (!ob) return out;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const p = ob.lugarAsignado(a);
      const b = p >= 0 ? this.barrioEn(p) : undefined;
      if (b && this.usoDe(b) === "vivienda" && sim.people?.lifeStage?.(ag.nameId[a]) !== Stage.Nino) out.push(ag.nameId[a]);
    }
    return out;
  }

  manos(o: ObraB): number {
    return Math.min(FABRICA_MANOS_TOPE, FABRICA_MANOS + Math.floor(this.sim.agents.alive / 20) + o.extra);
  }

  /** % al que rinde hoy la fábrica, con su causa principal. */
  rinde(o: ObraB): { pct: number; causa: string } {
    const hoy = this.hoy();
    if (o.parada > hoy) return { pct: 0, causa: T.causaFabrica.junta };
    let pct = (FABRICA_PCT[this.formaEra()] ?? 100) + o.ajuste;
    const vapor = potenciaDe(this.sim).n > 0;
    if (!vapor) pct = Math.floor(pct / 2);
    if (o.turno > hoy) pct += 30;
    return { pct, causa: o.turno > hoy ? T.causaFabrica.turno : vapor ? T.causaFabrica.vapor : T.causaFabrica.pulso };
  }

  private fabricaDia(o: ObraB): void {
    const sim = this.sim;
    const hoy = this.hoy();
    if (o.junta && o.parada <= hoy) {
      o.junta = 0;
      o.extra += 6;
    }
    const r = this.rinde(o);
    o.acc += this.manos(o) * r.pct;
    o.hoy = 0;
    const come = (o.turno > hoy ? this.costoPedido("turno", o) : 0) + o.come;
    if (come > 0) sim.stock.food = Math.max(0, sim.stock.food - come);
    else if (come < 0) sim.stock.food -= come;
    const elab = elaboracionOf(sim);
    const res = elab ? elab.reserva(new Int32Array(NUM_FORMAS)) : null;
    const hay = elab ? elab.cuenta(new Int32Array(NUM_FORMAS)) : null;
    while (o.acc >= PIEZA_COSTO) {
      o.acc -= PIEZA_COSTO;
      o.hoy++;
      // Piezas en serie de grado parejo: la herramienta de la reserva que más falta; si no falta ninguna, se guarda.
      let f = -1, falta = 0;
      if (res && hay) for (const x of [Forma.Pico, Forma.Azada, Forma.Hoz]) if (res[x] - hay[x] > falta) { falta = res[x] - hay[x]; f = x; }
      if (f >= 0 && elab && hay) {
        elab.nueva(f, MAT_HIERRO, Grado.Comun, null, -1, 0, -1);
        hay[f]++;
      } else o.guardadas = Math.min(PIEZAS_TOPE, o.guardadas + 1);
    }
  }

  /** Respuesta a una carta del tramo. */
  onChoose(card: number, option: number): void {
    const c = this.cartas.find((x) => x.card === card);
    if (!c) return;
    this.cartas = this.cartas.filter((x) => x !== c);
    const sim = this.sim;
    const hoy = this.hoy();
    const b = this.barrio(c.barrio);
    if (!b) return;
    if (c.k === "fuente" || c.k === "escuela" || c.k === "fabrica") {
      if (option === 0) this.levantar(c.k, b, c.pos, c.k === "fabrica" ? c.n : -1);
      else if (c.k === "fuente") b.noFuente = hoy + DAYS_PER_SEASON;
      else if (c.k === "escuela") b.noEscuela = hoy + DAYS_PER_SEASON;
      else b.noFabrica = hoy + 2 * DAYS_PER_SEASON;
    } else if (option === 0) {
      const o = this.obraEn(c.pos);
      if (!o) return;
      const k = PEDIDOS[c.pedido];
      if (k === "turno") o.turno = hoy + DAYS_PER_SEASON;
      else if (k === "manos") {
        o.extra += 6;
        o.come += c.n;
      } else if (k === "pan") {
        o.come -= Math.max(1, Math.floor(this.manos(o) / 4));
        for (const p of this.obreros()) sim.people?.addThought(p, "comio_mal");
      } else if (k === "ajuste") {
        if (sim.stock.stone < c.n) return sim.say(T.no.piedra(c.n));
        sim.stock.stone -= c.n;
        o.ajuste += 10;
      } else if (k === "junta") {
        o.parada = hoy + c.n;
        o.junta = 1;
      }
    }
    this.version++;
  }

  private publicar(k: HechoIndustria, casilla: number, persona: number, causa: string): void {
    publicarIndustria(this.sim, { k, tick: this.sim.tick, persona, casilla, ciudad: 0, causa });
  }

  // ---------------------------------------------------------------- pantalla

  /** La tarjeta de un barrio: lo que es, lo que tiene y lo que le falta. */
  tarjeta(id: number): { titulo: string; lineas: string[]; falta: Servicio[] } | null {
    const b = this.barrio(id);
    if (!b) return null;
    const uso = USO_DEF[this.usoDe(b)];
    const tiene = SERVICIOS.filter((s) => b.serv & bit(s)).map((s) => SERVICIO_NOMBRE[s]);
    const falta = this.falta(b);
    const lineas = [T.tarjeta.dice(b.es), T.tarjeta.uso(uso.nombre, b.prio), T.tarjeta.gente(b.gente)];
    if (tiene.length) lineas.push(T.tarjeta.tiene(tiene.join(", ")));
    lineas.push(falta.length ? T.tarjeta.falta(falta.map((s) => SERVICIO_NOMBRE[s]).join(", ")) : T.tarjeta.nadaFalta);
    for (const o of this.obras)
      if (o.barrio === b.id && o.est === 1 && OBRAS_BARRIO[o.k] === "fabrica") {
        const r = this.rinde(o);
        lineas.push(T.tarjeta.fabrica(this.manos(o), Math.floor((this.manos(o) * r.pct) / PIEZA_COSTO), r.causa));
      }
    return { titulo: T.tarjeta.titulo(b.word), lineas, falta };
  }

  /** `IndustriaFoto.barrios` (para 11j). */
  foto(): IndustriaFoto["barrios"] {
    return this.barrios.map((b) => ({ id: b.id, nombre: T.nombre(b.word), uso: this.usoDe(b), servicios: b.serv }));
  }

  vista(): BarriosVista {
    return {
      version: this.version,
      barrios: this.barrios.map((b) => ({ id: b.id, nombre: T.nombre(b.word), es: b.es, uso: this.usoDe(b), prioridad: b.prio, rect: [b.x0, b.y0, b.x1, b.y1], servicios: b.serv, falta: this.falta(b), gente: b.gente })),
      obras: this.obras.map((o) => ({ k: OBRAS_BARRIO[o.k], obj: OBJ_DE[OBRAS_BARRIO[o.k]], pos: o.pos, fantasma: o.est === 0, barrio: o.barrio })),
    };
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const b: Bloque = {
      v: INDUSTRIA_FORMAT,
      dados: [...this.dados].sort(),
      forma: this.forma,
      nextId: this.nextId,
      firsts: this.firsts,
      barrios: this.barrios.map((x) => [x.id, x.word, x.es, x.x0, x.y0, x.x1, x.y1, x.uso, x.prio, x.dia, x.noFuente, x.noEscuela, x.noFabrica, x.serv, x.gente, x.ninos]),
      obras: this.obras.map((o) => [o.k, o.pos, o.est, o.barrio, o.dia, o.dueno, o.extra, o.ajuste, o.come, o.turno, o.parada, o.acc, o.hoy, o.guardadas, o.patron, o.pedidoDia, o.junta]),
      cartas: this.cartas.map((c) => [c.card, c.k, c.barrio, c.pos, c.pedido, c.n]),
    };
    return new TextEncoder().encode(JSON.stringify(b)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const b = parseBarriosBlob(buf);
    if (!b) return;
    const size = this.m.size;
    const n = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : d);
    this.dados = new Set(b.dados.filter((s) => (SABERES_BARRIOS as readonly string[]).includes(s)));
    this.forma = b.forma;
    this.nextId = Math.max(1, b.nextId);
    this.firsts = b.firsts;
    this.barrios = b.barrios
      .filter((r) => Array.isArray(r) && r.length >= 16)
      .map((r) => ({
        id: n(r[0]), word: String(r[1]), es: String(r[2]), x0: n(r[3]), y0: n(r[4]), x1: n(r[5]), y1: n(r[6]), uso: Math.max(0, Math.min(USOS_BARRIO.length - 1, n(r[7]))),
        prio: Math.max(0, Math.min(3, n(r[8]))) as Prioridad, dia: n(r[9]), noFuente: n(r[10]), noEscuela: n(r[11]), noFabrica: n(r[12]), serv: n(r[13]), gente: n(r[14]), ninos: n(r[15]),
      }));
    this.obras = b.obras
      .filter((r) => Array.isArray(r) && r.length >= 17 && r[0] >= 0 && r[0] < OBRAS_BARRIO.length && Number.isInteger(r[1]) && r[1] >= 0 && r[1] < size)
      .map((r) => ({ k: r[0], pos: r[1], est: r[2] ? 1 : 0, barrio: r[3], dia: r[4], dueno: r[5], extra: r[6], ajuste: r[7], come: r[8], turno: r[9], parada: r[10], acc: r[11], hoy: r[12], guardadas: r[13], patron: r[14], pedidoDia: r[15], junta: r[16] }));
    const ks: readonly string[] = ["fuente", "escuela", "fabrica", "pedido"];
    this.cartas = b.cartas
      .filter((r) => Array.isArray(r) && r.length >= 6 && ks.includes(String(r[1])))
      .map((r) => ({ card: n(r[0]), k: String(r[1]) as CartaK, barrio: n(r[2]), pos: n(r[3]), pedido: n(r[4]), n: n(r[5]) }));
  }
}

/** Valida un bloque "barrios" (lanza si está dañado; null si es de un FORMAT que no se conoce: empieza de cero). */
export function parseBarriosBlob(buf: ArrayBuffer): Bloque | null {
  const o = JSON.parse(new TextDecoder().decode(buf)) as Partial<Bloque>;
  if (!o || typeof o !== "object") throw new Error("Bloque barrios dañado.");
  if (o.v !== INDUSTRIA_FORMAT) return null;
  const arr = <X>(v: unknown): X[] => (Array.isArray(v) ? (v as X[]) : []);
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return {
    v: o.v,
    dados: arr<string>(o.dados).filter((s) => typeof s === "string"),
    forma: typeof o.forma === "string" ? o.forma : "",
    nextId: num(o.nextId, 1),
    firsts: num(o.firsts, 0),
    barrios: arr(o.barrios),
    obras: arr(o.obras),
    cartas: arr(o.cartas),
  };
}

/**
 * Instala los barrios (al final de registerSystems, en el orden de la fase 11). Sin saber del tramo ni bloque guardado
 * no hace nada más que mirar una vez por día si la colonia ya sabe trazar la ciudad.
 */
export function installBarrios(sim: Sim, st: SystemsState): Barrios {
  const bm = new Barrios(sim, st);
  modules.set(sim, bm);
  const blob = sim.restoreBlobs?.[BARRIOS_BLOB];
  if (blob) {
    bm.restore(blob);
    delete sim.restoreBlobs![BARRIOS_BLOB];
    bm.activar();
  }
  st.jobs.custom[JOB_BARRIO] = {
    ticks: 900,
    time: (t) => {
      const o = bm.obraEn(t);
      return o ? OBRA_BARRIO[OBRAS_BARRIO[o.k]].ticks : 900;
    },
    complete: (_id, t, a) => bm.completar(t, a),
    label: (w) => (w ? "Levantando una obra del barrio" : "Yendo a la obra del barrio"),
    n1: true,
  };
  // La orden "barrios" (OrdenBarrios): la agrega al `Command` de sim.ts quien una la pantalla (11j).
  sim.onCommand("barrios" as Command["type"], (_s, c: Command) => {
    const o = c as unknown as OrdenBarrios;
    if (o.type === "barrios") bm.orden(o);
  });
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose" && bm.activo) bm.onChoose(c.card, c.option);
  });
  sim.addSystem({ name: "barrios-dia", period: TICKS_PER_DAY, offset: 31, run: () => bm.diaPasa() });
  return bm;
}
