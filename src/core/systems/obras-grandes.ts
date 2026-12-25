/**
 * El motor de obras (autonomía, tramo 6 "La obra larga"; diseño "Enanos que trabajan solos (autonomía)" de
 * docs/diseno.md; decisión "Autonomía, tramo 6" en docs/decisiones.md; cimiento 13 (h)). Lo usan la obra larga
 * ("Hacen mucho") y, con el tramo 7, las obras grandes de Máxima libertad: es UN SOLO MOTOR.
 *
 * CONTRATO
 *  - Qué obras hay lo dice el catálogo `OBRAS_GRANDES` (src/content/obras-grandes.ts): datos, sin código. El motor no
 *    sabe de ninguna obra en particular.
 *  - `SITIOS[regla]` elige dónde va una obra (o pide a la cava una sala nueva) y `ORDENES[orden]` sabe poner, validar y
 *    reconocer hecha una casilla de una orden, llamando al módulo de siempre (construir.ts para losas, pulir, grabar y
 *    columnas; cava.ts para cavar con su fantasma, su causa, ✕ Quitar, ⊘ No aquí y Así no). Una obra que pida algo
 *    nuevo (muralla, pozo, camino…) agrega aquí una regla o un ejecutor con nombre; el resto no cambia.
 *  - El nivel de cada entrada (`nivel`) se compara con "¿Cuánto hacen solos?" (`Obras.autonomia`): 2 = Hacen mucho
 *    (la obra larga); el tramo 7 agrega el valor 3 (Máxima libertad) al final de `Autonomia` y entradas con `nivel: 3`.
 *  - API para la hoja "Lo que falta" (tramo 4) y el tramo 7: `obrasGrandesOf(sim).vista()` (cada obra abierta: nombre,
 *    quién, etapa, % y una casilla para "Ver"), `parar(id, on)` y `cerrar(id)`.
 *
 * QUÉ HACE
 *  - LA CARTA DE LA ESTACIÓN: al empezar cada estación, con "Hacen mucho" o más y dos salas abiertas, una carta sin pausa
 *    con hasta tres obras que caben y quién quiere cada una; la primera, la que más gente tiene detrás, se elige sola.
 *  - UNA OBRA POR CADA 3 O 4 ADULTOS, primero la elegida. Cada una avanza por etapas; una etapa cuyo saber falta al
 *    empezar la obra no entra (cada etapa ya sirve).
 *  - EL COSTO (días de trabajo de un enano) se reparte entre las casillas por el peso de cada orden; una casilla que
 *    pide más que un trabajo de siempre se hace en PASADAS de hasta PASADA_MAX ticks (lo que falta queda en la obra:
 *    comer o dormir no lo pierden). Recién la última pasada pone la losa, pule o graba (el trabajo de siempre).
 *  - FRENOS: con hambre o sed (el freno de la cava) no marca nada nuevo; solo usa la piedra que sobra de la reserva;
 *    nunca pasa de CAVADAS_POR_ADULTO casillas excavadas por adulto en la partida; nunca sobre algo tuyo, una zona ni
 *    una obra; lo que borras queda fuera; 3 días sin avanzar la cierran con su causa.
 *
 * COSTO (cimiento 7): una pasada por día en tajadas (una obra por tick) y cada FRENTE_PERIODO ticks el frente de cada
 * obra (solo sus casillas). Nada recorre el mapa. Sin azar; orden fijo y empates por índice. Bloque "obras-grandes"
 * (JSON, FORMAT 1) solo desde la primera carta: por debajo de "Hacen mucho" no hay bloque ni cambia el `stateHash`.
 * `registerSystems(sim, { obrasGrandes: false })` (o `{ autonomia: false }`) no lo instala.
 */
import { Activity } from "../agents";
import { Mark, Tile, TILE_INFO } from "../map";
import type { Sim, Command } from "../sim";
import type { SystemsState } from "./state";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "../calendar";
import { obrasOf, type ObraInfo } from "./obras";
import { cavaOf, cavaFoodDays, type PedidoSala } from "./cava";
import { forageTargetDays } from "./forage";
import { climateOf } from "./clima";
import { dateOf } from "../calendar";
import { construirOf } from "./construir";
import { aguaOf } from "./agua";
import { vistaOf } from "./vista";
import { zonasOf } from "../zonas";
import { autonomiaOf, PIEDRA_RESERVA } from "./autonomia";
import { cancelJob } from "./jobs";
import { FALTA } from "../../content/falta";
import { columnasPara, type Rejilla } from "./columnas";
import { erasOf } from "../eras";
import { People } from "../people/people";
import { F, NUM_FACETS } from "../people/data";
import { HechoTipo } from "../cronica/api";
import { MATERIAL_DEFS } from "../materials";
import { FARM_COST, SUELO_COST, MURO_COST, VETO_TICKS, SUELO_TICKS, PULIR_TICKS, GRABAR_TICKS, MURO_TICKS } from "./tuning";
import { Autonomia } from "../../content/obras";
import { SalaTipo } from "../../content/cava";
import { OBRAS_GRANDES, OBRA_LARGA as T, PESO_ORDEN, obraGrandeDef, type ObraGrandeDef, type OrdenObra, type SitioObra } from "../../content/obras-grandes";

export const OBRAS_GRANDES_BLOB = "obras-grandes";
const FORMAT = 1;

/** Ticks de trabajo de un "día de trabajo" de un enano (unas 3 de cada 4 horas de las ~900 que pasa despierto). */
export const JORNADA = 600;
/** Lo que se estima que tarda cavar una casilla (con el camino): lo que se descuenta del costo por lo cavado. */
const CAVAR_EST = 60;
/** Una pasada (un trabajo de siempre) dura como mucho esto. */
export const PASADA_MAX = 200;
/** Casillas marcadas a la vez por obra (como la cava: de a pocas, donde ya se puede). */
const FRENTE = 4;
/** Cada cuánto se mira el frente de cada obra. */
export const FRENTE_PERIODO = 50;
/** Sin avanzar esto, la obra se cierra con su causa ("una obra sin avance en 3 días cambia de sitio o se cierra"). */
export const SIN_AVANCE_TICKS = 3 * TICKS_PER_DAY;
/** Tope de "Hacen mucho": casillas excavadas por adulto en toda la partida. */
export const CAVADAS_POR_ADULTO = 40;
/** Lo que la obra larga se permite de ese tope (el resto queda para lo que falta: salas, cantera, bajadas). */
export const CAVADAS_OBRA_POR_ADULTO = 32;
/** Salas que entran juntas en "Terminar las salas". */
const SALAS_POR_OBRA = 3;
/** Casillas de una cantera (la de la cava, 4 × 3 y la puerta). */
const CANTERA_CASILLAS = 13;
/** Adultos por obra abierta ("una obra por cada 3 o 4 adultos"). */
const ADULTOS_POR_OBRA = 3.5;
/** Salas abiertas que hacen falta antes de la primera carta. */
const SALAS_ANTES = 2;
/** Columnas como mucho en una sala. */
const COLUMNAS_SALA = 4;
/** Apoyo de un rasgo: desde aquí alguien "quiere" la obra. */
const APOYA = 65;
/** Las salas que se terminan (las de vivir). */
const PARA_TERMINAR: ReadonlySet<number> = new Set([SalaTipo.Dormir, SalaTipo.Despensa, SalaTipo.Taller, SalaTipo.Curar, SalaTipo.Comedor, SalaTipo.Cementerio, SalaTipo.GranSala]);
/** Las órdenes en orden fijo (su número se guarda). */
const ORDEN_LISTA: readonly OrdenObra[] = ["cavar", "columna", "suelo", "pulir", "grabar"];

/** Una obra abierta. */
interface Obra {
  id: number;
  def: string;
  /** Quién la pidió (PersonId; -1: la colonia). */
  quien: number;
  /** Índices de `def.etapas` que entran (las de su saber, al empezar). */
  etapas: number[];
  /** En qué etapa va (posición en `etapas`). */
  e: number;
  /** La sala de la cava (para "cavar"), -1 si no hay, -2 mientras se pide. */
  sala: number;
  /** El suelo y las paredes del sitio. */
  piso: number[];
  paredes: number[];
  /** Ticks de trabajo por unidad de peso (el costo repartido). */
  unidad: number;
  /** Ticks hechos y totales (lo que se ve como %). */
  hecho: number;
  total: number;
  /** Tick del último avance y del inicio. */
  avance: number;
  inicio: number;
  /** Lo que falta en cada casilla de la etapa: casilla → [ticks, orden]. */
  resta: Map<number, [number, number]>;
  /** Casillas que tú sacaste (borraste su marca) o que ya no van. */
  fuera: Set<number>;
  /** Casillas con la marca puesta por la obra. */
  marcadas: Set<number>;
  /** Parada por el jugador (la hoja "Lo que falta"). */
  parada: boolean;
  /** Ya se dijo en la barra que empezó (la de una sala nueva, recién cuando la cava la pone). */
  dicha: boolean;
  /** Lo cavado la última vez que se miró (para "cavar"). */
  cavadas: number;
}

/** Lo que ve la hoja "Lo que falta" (tramo 4) de cada obra abierta. */
export interface ObraGrandeVista {
  id: number;
  nombre: string;
  quien: string;
  etapa: number;
  etapas: number;
  nombreEtapa: string;
  pct: number;
  parada: boolean;
  /** Una casilla para "Ver" (-1 si todavía no tiene sitio). */
  pos: number;
}

/** Un ejecutor de orden: pone la marca de siempre, la valida y reconoce la casilla hecha. */
interface EjecutorOrden {
  mark: Mark;
  /** Ticks de un trabajo de siempre (la pasada mínima). */
  base: number;
  /** Las casillas de la etapa para esta orden. */
  objetivos(m: ObrasGrandes, o: Obra): number[];
  /** ¿Ya está hecha? */
  hecha(m: ObrasGrandes, i: number): boolean;
  /** Pone la marca (false si no se puede ahora: piedra, algo encima). */
  poner(m: ObrasGrandes, i: number): boolean;
  /** Piedra que promete una marca puesta. */
  piedra: number;
}

const ORDENES: Partial<Record<OrdenObra, EjecutorOrden>> = {
  columna: {
    mark: Mark.Muro,
    base: MURO_TICKS,
    piedra: MURO_COST,
    objetivos: (m, o) => m.columnasDe(o),
    hecha: (m, i) => construirOf(m.sim)?.esColumna(i) ?? false,
    poner: (m, i) => m.hayPiedra(MURO_COST) && (construirOf(m.sim)?.ponerColumna(i) ?? false),
  },
  suelo: {
    mark: Mark.Suelo,
    base: SUELO_TICKS,
    piedra: SUELO_COST,
    objetivos: (m, o) => o.piso.filter((i) => !m.columnaEn(o, i) && construirOf(m.sim)?.queSuelo(i) === null),
    hecha: (m, i) => construirOf(m.sim)?.losa(i) ?? false,
    poner: (m, i) => {
      const co = construirOf(m.sim);
      if (!co || !m.hayPiedra(SUELO_COST)) return false;
      const mm = m.sim.map;
      return co.orden("suelo", mm.xOf(i), mm.yOf(i), mm.xOf(i), mm.yOf(i), mm.zOf(i), undefined, true).n > 0;
    },
  },
  pulir: {
    mark: Mark.Pulir,
    base: PULIR_TICKS,
    piedra: 0,
    objetivos: (m, o) => [...o.paredes, ...o.piso].filter((i) => construirOf(m.sim)?.quePulir(i) === null),
    hecha: (m, i) => construirOf(m.sim)?.pulida(i) ?? false,
    poner: (m, i) => {
      const co = construirOf(m.sim);
      const mm = m.sim.map;
      return !!co && co.orden("pulir", mm.xOf(i), mm.yOf(i), mm.xOf(i), mm.yOf(i), mm.zOf(i), undefined, true).n > 0;
    },
  },
  grabar: {
    mark: Mark.Grabar,
    base: GRABAR_TICKS,
    piedra: 0,
    objetivos: (m, o) => o.paredes.filter((i) => construirOf(m.sim)?.queGrabar(i) === null),
    hecha: (m, i) => !!construirOf(m.sim)?.grabado(i),
    poner: (m, i) => {
      const co = construirOf(m.sim);
      const mm = m.sim.map;
      return !!co && co.orden("grabar", mm.xOf(i), mm.yOf(i), mm.xOf(i), mm.yOf(i), mm.zOf(i), undefined, true).n > 0;
    },
  },
};

/** Un sitio: el suelo y las paredes ya conocidos, o el pedido de una sala a la cava. */
type Sitio = { piso: number[]; paredes: number[] } | { pedir: SalaTipo; casillas: number };

const SITIOS: Record<SitioObra, (m: ObrasGrandes, d: ObraGrandeDef) => Sitio | null> = {
  salas: (m) => m.salasSinTerminar(),
  pie_bajada: (m, d) => m.salaNueva(d, 63),
  frente: (m, d) => m.salaNueva(d, 16),
};

const modules = new WeakMap<Sim, ObrasGrandes>();
export function obrasGrandesOf(sim: Sim): ObrasGrandes | undefined {
  return modules.get(sim);
}

const primero = (s: string) => s.split(" ")[0];

export class ObrasGrandes {
  obras: Obra[] = [];
  nextId = 1;
  /** Estación (absoluta) de la última carta, la carta pendiente y lo elegido. */
  estacion = -1;
  carta: { id: number; ops: string[] } | null = null;
  elegida = "";
  /** Obras de una por era ya hechas: [id del catálogo, era]. */
  hechas: [string, number][] = [];
  /** Casillas quitadas: no se vuelve a hacer obra ahí hasta el tick. */
  vetadas = new Map<number, number>();
  /** Obras del catálogo que esperan a la estación siguiente (se cerraron sin terminar): id → tick. */
  espera = new Map<string, number>();
  /** La pasada del día en tajadas (-1: ninguna). */
  tajada = -1;
  version = 0;
  private guardado = false;
  /** Casilla → obra (las del suelo, las paredes y lo marcado). Sin guardar: sale de `obras`. */
  private porCasilla = new Map<number, Obra>();

  constructor(
    readonly sim: Sim,
    private readonly st: SystemsState,
  ) {}

  // ---------------------------------------------------------------- lectura

  activo(): boolean {
    return (obrasOf(this.sim)?.autonomia ?? Autonomia.Basico) >= Autonomia.Mucho;
  }

  /** Parada desde la hoja "Lo que falta" (tramo 4): queda como está hasta soltarla. */
  parada(): boolean {
    return autonomiaOf(this.sim)?.paradas.has("obra") ?? false;
  }

  /** Parar (la orden de la hoja): las marcas de todas las obras se borran en el acto y sus trabajos se cancelan. */
  pararTodo(): void {
    const m = this.sim.map;
    const jobs = this.st.jobs;
    for (const o of this.obras) {
      for (const i of o.marcadas) {
        const r = o.resta.get(i);
        const ex = r ? ORDENES[ORDEN_LISTA[r[1]]] : undefined;
        if (!ex || m.marks[i] !== ex.mark || m.marcaDelJugador(i)) continue;
        const id = jobs.jobAt[i];
        if (id >= 0 && jobs.kind[id] === ex.mark) cancelJob(this.sim, this.st, id);
        m.clearMark(i);
      }
      o.marcadas.clear();
    }
    this.version++;
  }

  /** Lo que la hoja dice de la obra larga: la primera obra abierta, su etapa y su %. */
  hoja(): { texto: string; pos: number } | null {
    const v = this.vista();
    if (!v.length) return null;
    const o = v[0];
    let texto = FALTA.hacen.obra(o.nombre, o.nombreEtapa, o.pct);
    if (v.length > 1) texto += FALTA.hacen.mas(v.length - 1);
    return { texto, pos: o.pos };
  }

  /** Las casillas de las obras abiertas (para contar las manos de la fila). */
  casillas(): number[] {
    const out: number[] = [];
    for (const o of this.obras) out.push(...o.marcadas);
    return out;
  }

  private nivel(): number {
    return obrasOf(this.sim)?.autonomia ?? Autonomia.Basico;
  }

  private era(): number {
    return erasOf(this.sim)?.st.era ?? 0;
  }

  private sabe(id: string): boolean {
    const s = this.sim.saber;
    return !s || s.has(id);
  }

  /** Adultos N0 vivos (PersonIds, en orden). */
  adultos(): number[] {
    const sim = this.sim;
    const ag = sim.agents;
    ag.tierLists();
    const out: number[] = [];
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead) continue;
      if (sim.people?.lifeStage?.(ag.nameId[a]) === 0) continue;
      out.push(ag.nameId[a]);
    }
    return out;
  }

  /** Todo lo excavado en la partida (roca, tierra, mena; sin plantas ni lo que cubre el suelo). */
  cavadasPartida(): number {
    const mined = this.sim.mined;
    let n = 0;
    for (let k = 0; k < mined.length; k++) {
      const kind = MATERIAL_DEFS[k]?.kind;
      if (kind === "planta" || kind === "cubierta" || kind === "comida") continue;
      n += mined[k];
    }
    return n;
  }

  /** ¿Hay que esperar? (con hambre o sed, como la cava) */
  frenada(): boolean {
    const sim = this.sim;
    // La obra larga es lo último: espera mientras la recolección no llegó a su meta de la estación (más alto que el freno
    // de la cava), así nunca le quita las manos a la comida.
    const metaDias = Math.max(cavaFoodDays(sim), forageTargetDays(dateOf(sim.tick).season, climateOf(sim)));
    if (sim.stock.food < sim.agents.livingDetailed() * metaDias) return true;
    const aq = aguaOf(sim);
    if (aq) {
      const ag = sim.agents;
      let sed = 0,
        vivos = 0;
      for (let a = 0; a < ag.count && a < aq.thirst.length; a++) {
        if (ag.activity[a] === Activity.Dead) continue;
        vivos++;
        if (aq.thirst[a] > 0) sed++;
      }
      if (vivos > 0 && sed * 3 > vivos) return true;
    }
    return false;
  }

  /** ¿Sobra piedra para `n` más? (la reserva de la colonia y lo que piden los huertos no se tocan) */
  hayPiedra(n: number): boolean {
    let prometida = 0;
    const m = this.sim.map;
    for (const o of this.obras)
      for (const i of o.marcadas) prometida += m.marks[i] === Mark.Suelo ? SUELO_COST : m.marks[i] === Mark.Muro ? MURO_COST : 0;
    const c = autonomiaOf(this.sim)?.comer();
    const huertos = c && c.plantar ? FARM_COST * c.faltan : 0;
    return Math.floor(this.sim.stock.stone) - prometida - n >= PIEDRA_RESERVA + huertos;
  }

  /** ¿Lo puso, lo vedó o lo ocupa otro? (tuyo, zona, obra, objeto, otra marca, quitado hace poco) */
  vedada(i: number): boolean {
    const sim = this.sim;
    const v = this.vetadas.get(i);
    if (v !== undefined && v > sim.tick) return true;
    const ob = obrasOf(sim);
    if (ob && (ob.zonaProhibida(i) !== null || ob.obraAt(i))) return true;
    const zk = zonasOf(sim)?.zonaEn(i) ?? null;
    if (zk === "noaqui" || zk === "nopasar" || zk === "huerto" || zk === "cantera") return true;
    if (vistaOf(sim)?.ocupa(i)) return true;
    return false;
  }

  columnaEn(o: Obra, i: number): boolean {
    const r = o.resta.get(i);
    return (r !== undefined && ORDEN_LISTA[r[1]] === "columna") || (construirOf(this.sim)?.esColumna(i) ?? false);
  }

  private def(o: Obra): ObraGrandeDef {
    return obraGrandeDef(o.def)!;
  }

  private nombreDe(p: number): string {
    return p >= 0 ? primero(this.sim.names[p] ?? "Alguien") : "la colonia";
  }

  // ---------------------------------------------------------------- sitios

  /** Hasta SALAS_POR_OBRA salas abiertas del mismo nivel con algo por terminar, que no estén en otra obra. */
  salasSinTerminar(): { piso: number[]; paredes: number[] } | null {
    const cv = cavaOf(this.sim);
    const co = construirOf(this.sim);
    if (!cv || !co) return null;
    const m = this.sim.map;
    const pul = this.sabe("piedra_pulida");
    // ¿Le falta algo a la sala? Lo hecho (losa, pulida) se descarta sin más preguntas: una sala terminada cuesta poco.
    const falta = (celdas: readonly number[]): boolean => {
      for (const c of celdas) {
        if (m.tiles[c] !== Tile.Open) continue;
        if (!co.losa(c) && co.queSuelo(c) === null) return true;
        if (pul && !co.pulida(c) && co.quePulir(c) === null) return true;
      }
      if (pul) for (const c of this.paredesDe(celdas)) if (!co.pulida(c) && co.quePulir(c) === null) return true;
      return false;
    };
    const libre = (celdas: readonly number[]) => !celdas.some((c) => this.porCasilla.has(c) || this.vedada(c));
    const salas = cv.salas.filter((x) => PARA_TERMINAR.has(x.t) && cv.estadoSala(x.id) === "hecha").sort((a, b) => a.z - b.z || a.id - b.id);
    const elegidas: (typeof salas)[number][] = [];
    for (const x of salas) {
      if (elegidas.length && x.z !== elegidas[0].z) break;
      if (!falta(x.celdas) || !libre(x.celdas)) continue;
      elegidas.push(x);
      if (elegidas.length >= SALAS_POR_OBRA) break;
    }
    if (!elegidas.length) return null;
    const piso: number[] = [];
    for (const x of elegidas) for (const c of x.celdas) if (m.tiles[c] === Tile.Open) piso.push(c);
    return { piso, paredes: this.paredesDe(piso) };
  }

  /** Una sala nueva de la cava (Gran Sala, galería), si el tope de lo excavado la deja. */
  salaNueva(d: ObraGrandeDef, casillas: number): Sitio | null {
    if (d.sala === undefined || !cavaOf(this.sim)) return null;
    if (this.cavadasPartida() + casillas > CAVADAS_OBRA_POR_ADULTO * this.adultos().length) return null;
    return { pedir: d.sala, casillas };
  }

  /** Las paredes de roca de un suelo (sus vecinas en 4 direcciones), en orden. */
  private paredesDe(piso: readonly number[]): number[] {
    const m = this.sim.map;
    const W = m.w,
      plane = W * m.h;
    const en = new Set(piso);
    const out = new Set<number>();
    for (const c of piso) {
      const x = c % W,
        y = Math.floor((c % plane) / W);
      const vec = [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, y > 0 ? c - W : -1, y < m.h - 1 ? c + W : -1];
      for (const v of vec) if (v >= 0 && !en.has(v) && (m.tiles[v] === Tile.Rock || m.tiles[v] === Tile.Ore)) out.add(v);
    }
    return [...out].sort((a, b) => a - b);
  }

  /** Dónde van las columnas de la obra (las que dejan su suelo sin vano), en orden. */
  columnasDe(o: Obra): number[] {
    const co = construirOf(this.sim);
    if (!co || !o.piso.length) return [];
    const m = this.sim.map;
    const plane = m.w * m.h;
    const z = Math.floor(o.piso[0] / plane),
      base = z * plane;
    const g: Rejilla = {
      w: m.w,
      h: m.h,
      apoyo: (li) => {
        const t = m.tiles[base + li];
        return TILE_INFO[t].solid && t !== Tile.Water;
      },
    };
    const lis = o.piso.map((c) => c - base);
    const puede = (li: number) => !this.vedada(base + li) && co.queColumna(base + li) === null;
    return columnasPara(g, lis, 0, COLUMNAS_SALA, puede).map((li) => li + base);
  }

  // ---------------------------------------------------------------- qué se propone

  /** Las obras del catálogo que entran hoy (era, saber, nivel, una por era, sitio). */
  private candidatas(): ObraGrandeDef[] {
    const era = this.era();
    const nivel = this.nivel();
    return OBRAS_GRANDES.filter((d) => {
      if (d.nivel > nivel || era < d.era || (d.eraHasta !== undefined && era > d.eraHasta)) return false;
      if (d.saber && !this.sabe(d.saber)) return false;
      if (d.antesDe && this.sabe(d.antesDe)) return false;
      if ((this.espera.get(d.id) ?? 0) > this.sim.tick) return false;
      if (d.unaPorEra && (this.hechas.some(([id, e]) => id === d.id && e === era) || this.obras.some((o) => o.def === d.id))) return false;
      return SITIOS[d.sitio](this, d) !== null;
    });
  }

  /** Quién la quiere más y cuántos la apoyan (por los rasgos que la empujan). */
  private quienes(d: ObraGrandeDef): { quien: number; mas: number } {
    const pe = this.sim.people instanceof People ? this.sim.people : null;
    if (!pe) return { quien: -1, mas: 0 };
    let quien = -1,
      best = -1,
      apoyan = 0;
    for (const p of this.adultos()) {
      let v = 0;
      for (const f of d.pide) v = Math.max(v, pe.facet[p * NUM_FACETS + F[f]]);
      if (v >= APOYA) apoyan++;
      if (v > best) {
        best = v;
        quien = p;
      }
    }
    return { quien, mas: Math.max(0, apoyan - (best >= APOYA ? 1 : 0)) };
  }

  /** La carta de la estación (si hay al menos dos obras que caben; con una, se elige sola). */
  private cartaDeEstacion(): void {
    const sim = this.sim;
    const est = Math.floor(sim.tick / TICKS_PER_SEASON);
    if (est === this.estacion || !this.activo() || this.parada()) return;
    const cv = cavaOf(sim);
    if (!cv || cv.salas.filter((s) => s.t !== SalaTipo.Escalera && s.t !== SalaTipo.Columnas && cv.estadoSala(s.id) === "hecha").length < SALAS_ANTES) return;
    const cands = this.candidatas()
      .map((d, k) => ({ d, k, ...this.quienes(d) }))
      .sort((a, b) => b.mas - a.mas || a.k - b.k)
      .slice(0, 3);
    if (!cands.length) return;
    this.estacion = est;
    this.registrarGuardado();
    if (this.carta) sim.cards = sim.cards.filter((c) => c.id !== this.carta!.id);
    this.carta = null;
    if (cands.length === 1) {
      this.elegir(cands[0].d.id);
      return;
    }
    const id = sim.addCard({
      title: T.carta.titulo,
      text: T.carta.texto(cands.length),
      options: cands.map((c) => T.carta.opcion(c.d.nombre, this.nombreDe(c.quien), c.mas)),
      gravity: "neutra",
      cause: T.carta.causa,
      source: "obra-larga:carta",
      ...(cands[0].quien >= 0 ? { personId: cands[0].quien } : {}),
      auto: 0,
    });
    this.carta = { id, ops: cands.map((c) => c.d.id) };
    this.version++;
  }

  private elegir(id: string): void {
    this.elegida = id;
    const d = obraGrandeDef(id);
    if (d) this.sim.say(T.elegida(d.nombre));
    this.version++;
  }

  /** La respuesta a la carta (también la que se elige sola). */
  choose(card: number, opcion: number): void {
    if (!this.carta || this.carta.id !== card) return;
    const id = this.carta.ops[opcion] ?? this.carta.ops[0];
    this.carta = null;
    this.elegir(id);
  }

  // ---------------------------------------------------------------- abrir, avanzar y cerrar

  private cupo(): number {
    return Math.max(1, Math.round(this.adultos().length / ADULTOS_POR_OBRA));
  }

  /** Abre la próxima obra si hay cupo: la elegida primero, luego las otras de la carta, luego el catálogo. */
  private abrir(): void {
    if (!this.activo() || this.parada() || this.estacion < 0 || this.carta || this.obras.length >= this.cupo()) return;
    const sim = this.sim;
    const cands = this.candidatas();
    if (!cands.length) return;
    const orden = (d: ObraGrandeDef) => (d.id === this.elegida ? 0 : 1);
    cands.sort((a, b) => orden(a) - orden(b) || OBRAS_GRANDES.indexOf(a) - OBRAS_GRANDES.indexOf(b));
    // No dos de la misma a la vez si hay otra que cabe (la elegida, sí: va primero).
    const abiertas = new Set(this.obras.map((o) => o.def));
    const d = cands.find((x) => !abiertas.has(x.id)) ?? (abiertas.has(this.elegida) ? null : cands[0]);
    if (!d) return;
    const sitio = SITIOS[d.sitio](this, d);
    if (!sitio) return;
    const etapas = d.etapas.map((e, k) => (e.saber && !this.sabe(e.saber) ? -1 : k)).filter((k) => k >= 0);
    const o: Obra = {
      id: this.nextId++,
      def: d.id,
      quien: this.quienes(d).quien,
      etapas,
      e: 0,
      sala: "pedir" in sitio ? -2 : -1,
      piso: "piso" in sitio ? sitio.piso : [],
      paredes: "piso" in sitio ? sitio.paredes : [],
      unidad: 0,
      hecho: 0,
      total: d.dias * JORNADA,
      avance: sim.tick,
      inicio: sim.tick,
      resta: new Map(),
      fuera: new Set(),
      marcadas: new Set(),
      parada: false,
      dicha: !("pedir" in sitio),
      cavadas: 0,
    };
    // El costo: lo cavado va a su ritmo; el resto se reparte por el peso de cada casilla (estimado al empezar).
    const nPiso = "piso" in sitio ? sitio.piso.length : sitio.casillas;
    const nPared = "piso" in sitio ? sitio.paredes.length : Math.round(2 * Math.sqrt(nPiso) * 2 + 2);
    let peso = 0,
      cavar = 0;
    for (const k of etapas)
      for (const ord of d.etapas[k].ordenes) {
        if (ord === "cavar") cavar += nPiso;
        else if (ord === "columna") peso += PESO_ORDEN.columna * Math.max(1, Math.floor(nPiso / 30));
        else if (ord === "suelo") peso += PESO_ORDEN.suelo * nPiso;
        else if (ord === "pulir") peso += PESO_ORDEN.pulir * (nPiso + nPared);
        else if (ord === "grabar") peso += PESO_ORDEN.grabar * nPared;
      }
    o.unidad = peso > 0 ? Math.max(0, o.total - cavar * CAVAR_EST) / peso : 0;
    this.obras.push(o);
    this.reindex();
    this.empezarEtapa(o);
    if (o.dicha) sim.say(T.empiezan(d.nombre, this.nombreDe(o.quien), d.porque));
    this.version++;
  }

  /** Arma lo que falta de la etapa en que va la obra (las casillas de sus órdenes y su trabajo). */
  private empezarEtapa(o: Obra): void {
    const d = this.def(o);
    const et = d.etapas[o.etapas[o.e]];
    o.resta.clear();
    for (const ord of et.ordenes) {
      if (ord === "cavar") continue;
      const ex = ORDENES[ord];
      if (!ex) continue;
      const k = ORDEN_LISTA.indexOf(ord);
      const ticks = Math.max(ex.base, Math.round(o.unidad * PESO_ORDEN[ord]));
      for (const i of ex.objetivos(this, o)) if (!o.resta.has(i) && !o.fuera.has(i) && !ex.hecha(this, i)) o.resta.set(i, [ticks, k]);
    }
    this.reindex();
  }

  private etapaCava(o: Obra): boolean {
    return this.def(o).etapas[o.etapas[o.e]]?.ordenes.includes("cavar") ?? false;
  }

  /** Lo que la cava pide por la obra larga (el gancho `Cava.pedirObra`): la primera sala que espera. */
  pedirSala(): PedidoSala | null {
    if (!this.activo() || this.parada() || this.frenada()) return null;
    for (const o of this.obras) {
      if (o.sala !== -2 || o.parada) continue;
      const d = this.def(o);
      if (d.sala === undefined) continue;
      return {
        t: d.sala,
        causa: d.porque,
        z: 0,
        sala: (id, celdas) => {
          o.sala = id;
          o.piso = celdas.slice();
          o.avance = this.sim.tick;
          if (!o.dicha) {
            o.dicha = true;
            this.sim.say(T.empiezan(d.nombre, this.nombreDe(o.quien), d.porque));
          }
          this.reindex();
        },
      };
    }
    // Una obra que espera piedra: la cantera ("falta piedra para lo que viene"), dentro del tope de lo excavado.
    const sinPiedra = this.obras.find((o) => !o.parada && !this.etapaCava(o) && this.pidePiedra(o));
    if (sinPiedra && this.cavadasPartida() + CANTERA_CASILLAS <= CAVADAS_OBRA_POR_ADULTO * this.adultos().length)
      return { t: SalaTipo.Cantera, causa: T.cantera(this.def(sinPiedra).nombre), z: 0 };
    return null;
  }

  /** ¿La etapa en que va pide piedra y no queda que sobre? */
  private pidePiedra(o: Obra): boolean {
    for (const [, k] of o.resta.values()) {
      const ex = ORDENES[ORDEN_LISTA[k]];
      if (ex && ex.piedra > 0) return !this.hayPiedra(ex.piedra);
    }
    return false;
  }

  /** La revisión del día de una obra: avanzar de etapa, terminarla o cerrarla si no avanza. */
  private revisar(o: Obra): void {
    const sim = this.sim;
    const d = this.def(o);
    // Parada desde la hoja: queda como está (no se cierra por no avanzar).
    if (this.parada()) {
      o.avance = sim.tick;
      return;
    }
    if (this.etapaCava(o)) {
      if (o.sala === -2) {
        if (sim.tick - o.avance > SIN_AVANCE_TICKS) return this.cerrar(o, T.por.sitio);
        return;
      }
      const cv = cavaOf(sim);
      const est = cv?.estadoSala(o.sala) ?? null;
      const m = sim.map;
      const todas = o.piso.length > 0 && o.piso.every((c) => !TILE_INFO[m.tiles[c]].solid);
      if (est === "hecha" || (est === null && todas)) {
        o.piso = o.piso.filter((c) => m.tiles[c] === Tile.Open || m.tiles[c] === Tile.Farm);
        o.paredes = this.paredesDe(o.piso);
        return this.siguienteEtapa(o);
      }
      if (est === null) return this.cerrar(o, T.por.cava);
      if (sim.tick - o.avance > SIN_AVANCE_TICKS && !this.frenada()) return this.cerrar(o, T.por.llegan);
      return;
    }
    if (o.resta.size === 0) return this.siguienteEtapa(o);
    if (o.parada || this.parada()) {
      o.avance = sim.tick;
      return;
    }
    if (sim.tick - o.avance > SIN_AVANCE_TICKS && !this.frenada()) {
      return this.cerrar(o, this.pidePiedra(o) ? T.por.piedra : T.por.llegan);
    }
    void d;
  }

  private siguienteEtapa(o: Obra): void {
    const d = this.def(o);
    const et = d.etapas[o.etapas[o.e]];
    if (o.e > 0 || !et.ordenes.includes("cavar") || o.etapas.length > 1) this.sim.say(T.etapa(d.nombre, et.nombre));
    o.e++;
    // Bajar de nivel: terminan la etapa en la que van y no empiezan otra sin preguntarte.
    if (o.e >= o.etapas.length || !this.activo()) return this.terminar(o);
    o.avance = this.sim.tick;
    this.empezarEtapa(o);
    if (o.resta.size === 0 && !this.etapaCava(o)) this.siguienteEtapa(o);
  }

  private terminar(o: Obra): void {
    const sim = this.sim;
    const d = this.def(o);
    this.quitarMarcas(o);
    this.obras.splice(this.obras.indexOf(o), 1);
    if (d.unaPorEra) this.hechas.push([d.id, this.era()]);
    const lengua = sim.lengua?.name(0, "obra", (sim.seed ^ Math.imul(o.id, 0x9e3779b1) ^ 0x6f62) >>> 0)?.word ?? "";
    sim.say(T.terminada(d.nombre, lengua));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "obra:larga", x: T.cronica(d.nombre, lengua, this.nombreDe(o.quien)), ...(o.quien >= 0 ? { a: o.quien } : {}) });
    this.reindex();
    this.version++;
  }

  /** Cierra la obra con su causa (lo hecho queda; las marcas que no empezaron se quitan). */
  cerrar(o: Obra, por: string): void {
    const i = this.obras.indexOf(o);
    if (i < 0) return;
    this.quitarMarcas(o);
    this.obras.splice(i, 1);
    // No se vuelve a probar hasta la estación siguiente; si nunca empezó (la sala no tuvo sitio), no se dice.
    this.espera.set(o.def, (Math.floor(this.sim.tick / TICKS_PER_SEASON) + 1) * TICKS_PER_SEASON);
    if (o.dicha) this.sim.say(T.cerrada(this.def(o).nombre, por));
    this.reindex();
    this.version++;
  }

  /** Suelta las marcas de la obra que nadie tomó (lo que falta queda guardado en la obra). */
  private soltarLibres(o: Obra): void {
    const m = this.sim.map;
    for (const i of [...o.marcadas]) {
      const id = this.st.jobs.jobAt[i];
      if (id >= 0 && this.st.jobs.claim[id] >= 0) continue;
      const r = o.resta.get(i);
      const ex = r ? ORDENES[ORDEN_LISTA[r[1]]] : undefined;
      if (ex && m.marks[i] === ex.mark && !m.marcaDelJugador(i)) m.clearMark(i);
      o.marcadas.delete(i);
    }
  }

  private quitarMarcas(o: Obra): void {
    const m = this.sim.map;
    for (const i of o.marcadas) {
      const r = o.resta.get(i);
      const ex = r ? ORDENES[ORDEN_LISTA[r[1]]] : undefined;
      if (ex && m.marks[i] === ex.mark && !m.marcaDelJugador(i)) {
        const id = this.st.jobs.jobAt[i];
        if (id < 0 || this.st.jobs.claim[id] < 0) m.clearMark(i);
      }
    }
    o.marcadas.clear();
  }

  // ---------------------------------------------------------------- el frente (cada FRENTE_PERIODO ticks)

  frente(): void {
    if (!this.obras.length || this.parada()) return;
    const sim = this.sim;
    const m = sim.map;
    let freno: boolean | undefined;
    for (const o of this.obras) {
      if (this.etapaCava(o)) {
        if (o.sala < 0) continue;
        let n = 0;
        for (const c of o.piso) if (!TILE_INFO[m.tiles[c]].solid) n++;
        if (n > o.cavadas) {
          o.hecho += (n - o.cavadas) * CAVAR_EST;
          o.cavadas = n;
          o.avance = sim.tick;
        }
        continue;
      }
      // Lo marcado: si la marca se fue sin terminar (la borraste o dejó de valer), esa casilla queda fuera.
      let puestas = 0;
      for (const i of [...o.marcadas]) {
        const r = o.resta.get(i);
        if (!r) {
          o.marcadas.delete(i);
          continue;
        }
        const ex = ORDENES[ORDEN_LISTA[r[1]]]!;
        if (m.marks[i] !== ex.mark || m.marcaDelJugador(i)) {
          o.marcadas.delete(i);
          if (ex.hecha(this, i)) o.resta.delete(i);
          else if (m.marks[i] === Mark.None) {
            o.fuera.add(i);
            o.resta.delete(i);
          }
          continue;
        }
        puestas++;
      }
      if (freno === undefined) freno = this.frenada();
      if (freno) {
        // Con hambre o sed se sueltan las marcas que nadie empezó: esas manos van a la comida.
        if (puestas) this.soltarLibres(o);
        continue;
      }
      if (o.parada || puestas >= FRENTE) continue;
      for (const [i, r] of o.resta) {
        if (puestas >= FRENTE) break;
        if (o.marcadas.has(i)) continue;
        const ex = ORDENES[ORDEN_LISTA[r[1]]]!;
        if (ex.hecha(this, i)) {
          o.resta.delete(i);
          continue;
        }
        if (m.marks[i] !== Mark.None || this.st.jobs.jobAt[i] >= 0 || this.vedada(i)) continue;
        if (!this.alcanzable(i)) continue;
        if (!ex.poner(this, i)) {
          if (ex.piedra > 0) break; // sin piedra que sobre: esperan
          continue;
        }
        o.marcadas.add(i);
        puestas++;
      }
    }
  }

  /** ¿Se puede trabajar en la casilla? (suelo pisable, o una pared con suelo pisable al lado) */
  private alcanzable(i: number): boolean {
    const m = this.sim.map;
    if (m.walkable(i)) return true;
    const W = m.w;
    const x = m.xOf(i),
      y = m.yOf(i);
    return (x > 0 && m.walkable(i - 1)) || (x < W - 1 && m.walkable(i + 1)) || (y > 0 && m.walkable(i - W)) || (y < m.h - 1 && m.walkable(i + W));
  }

  // ---------------------------------------------------------------- las pasadas (los trabajos de siempre, envueltos)

  /** El trabajo de la casilla `i`, si es de una obra: lo que falta y de qué orden. */
  private trabajoEn(i: number, mark: number): { o: Obra; r: [number, number] } | null {
    const o = this.porCasilla.get(i);
    if (!o || !o.marcadas.has(i)) return null;
    const r = o.resta.get(i);
    if (!r || ORDENES[ORDEN_LISTA[r[1]]]?.mark !== mark) return null;
    return { o, r };
  }

  /** Ticks de la pasada de la casilla (o null: el trabajo de siempre). */
  pasada(i: number, mark: number): number | null {
    const t = this.trabajoEn(i, mark);
    if (!t) return null;
    const ex = ORDENES[ORDEN_LISTA[t.r[1]]]!;
    return Math.max(1, Math.min(t.r[0], Math.max(ex.base, PASADA_MAX)));
  }

  /** Terminó una pasada: true si falta más (la marca sigue y el trabajo vuelve al tablero), false si es la última. */
  pasadaHecha(i: number, mark: number): boolean {
    const t = this.trabajoEn(i, mark);
    if (!t) return false;
    const p = this.pasada(i, mark)!;
    t.r[0] -= p;
    t.o.hecho += p;
    t.o.avance = this.sim.tick;
    if (t.r[0] > 0) {
      // Con hambre o sed, la pasada termina y la marca se suelta: lo que falta queda guardado en la obra.
      if (this.frenada()) {
        t.o.marcadas.delete(i);
        this.sim.map.clearMark(i);
      }
      return true;
    }
    t.o.resta.delete(i);
    t.o.marcadas.delete(i);
    this.version++;
    return false;
  }

  // ---------------------------------------------------------------- la pasada del día, en tajadas

  /** Empieza la pasada del día. */
  dia(): void {
    if (!this.activo() && !this.obras.length) return;
    this.tajada = 0;
  }

  /** Una tajada: 0 la carta, 1..n una obra cada una, n+1 abrir. */
  paso(): void {
    if (this.tajada < 0) return;
    const k = this.tajada;
    if (k === 0) {
      if (this.carta && !this.sim.cards.some((c) => c.id === this.carta!.id)) this.choose(this.carta.id, 0);
      for (const [i, t] of this.vetadas) if (t <= this.sim.tick) this.vetadas.delete(i);
      this.cartaDeEstacion();
      this.tajada = 1;
      return;
    }
    const o = this.obras[k - 1];
    if (o) {
      this.revisar(o);
      // Si se cerró, la siguiente quedó en su lugar.
      this.tajada = this.obras[k - 1] === o ? k + 1 : k;
      return;
    }
    this.abrir();
    this.tajada = -1;
  }

  // ---------------------------------------------------------------- órdenes del jugador (la tarjeta y la hoja)

  /** Parar (o soltar) una obra: queda como está. */
  parar(id: number, on: boolean): boolean {
    const o = this.obras.find((x) => x.id === id);
    if (!o) return false;
    o.parada = on;
    if (on) this.quitarMarcas(o);
    this.version++;
    return true;
  }

  /** ✕ Quitar desde la tarjeta: la obra se cierra y su sitio queda vedado un año. */
  quitar(pos: number): boolean {
    const o = this.porCasilla.get(pos);
    if (!o) return false;
    for (const c of [...o.piso, ...o.paredes]) this.vetadas.set(c, this.sim.tick + VETO_TICKS);
    this.cerrar(o, T.por.quitada);
    return true;
  }

  // ---------------------------------------------------------------- la tarjeta y la hoja

  info(pos: number): ObraInfo | null {
    const o = this.porCasilla.get(pos);
    if (!o) return null;
    const d = this.def(o);
    const et = d.etapas[o.etapas[o.e]];
    const pct = Math.min(99, Math.floor((100 * o.hecho) / Math.max(1, o.total)));
    return {
      nombre: T.tarjeta.titulo(d.nombre),
      estado: "en obra",
      para: T.tarjeta.para,
      texto: T.tarjeta.texto,
      porque: [d.porque],
      causa: T.tarjeta.causa(this.nombreDe(o.quien), d.porque),
      cuando: this.frenada() ? T.tarjeta.espera : T.tarjeta.cuando(o.e + 1, o.etapas.length, et?.nombre ?? "", pct),
      nota: "",
      icono: "🧱",
      cava: true,
    };
  }

  vista(): ObraGrandeVista[] {
    return this.obras.map((o) => {
      const d = this.def(o);
      return {
        id: o.id,
        nombre: d.nombre,
        quien: this.nombreDe(o.quien),
        etapa: o.e + 1,
        etapas: o.etapas.length,
        nombreEtapa: d.etapas[o.etapas[o.e]]?.nombre ?? "",
        pct: Math.min(99, Math.floor((100 * o.hecho) / Math.max(1, o.total))),
        parada: o.parada,
        pos: o.piso[0] ?? -1,
      };
    });
  }

  private reindex(): void {
    this.porCasilla.clear();
    for (const o of this.obras) {
      for (const c of o.piso) this.porCasilla.set(c, o);
      for (const c of o.paredes) this.porCasilla.set(c, o);
      for (const c of o.resta.keys()) this.porCasilla.set(c, o);
    }
    this.version++;
  }

  // ---------------------------------------------------------------- guardado

  private registrarGuardado(): void {
    if (this.guardado) return;
    this.guardado = true;
    this.sim.saveHooks.set(OBRAS_GRANDES_BLOB, () => this.serialize());
  }

  serialize(): ArrayBuffer {
    const o = {
      v: FORMAT,
      n: this.nextId,
      es: this.estacion,
      el: this.elegida,
      ca: this.carta ? [this.carta.id, ...this.carta.ops] : null,
      he: this.hechas,
      ve: [...this.vetadas],
      tj: this.tajada,
      eg: [...this.espera],
      // [id, def, quien, etapas, e, sala, piso, paredes, unidad, hecho, total, avance, inicio, rc, rt, rk, fuera, marcadas, parada, cavadas, dicha]
      ob: this.obras.map((x) => [
        x.id, x.def, x.quien, x.etapas, x.e, x.sala, x.piso, x.paredes, x.unidad, x.hecho, x.total, x.avance, x.inicio,
        [...x.resta.keys()], [...x.resta.values()].map((r) => r[0]), [...x.resta.values()].map((r) => r[1]),
        [...x.fuera], [...x.marcadas], x.parada ? 1 : 0, x.cavadas, x.dicha ? 1 : 0,
      ]),
    };
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = JSON.parse(new TextDecoder().decode(buf)) as Record<string, unknown>;
    if (!o || typeof o !== "object" || typeof o.v !== "number" || o.v > FORMAT) throw new Error("obras-grandes: bloque dañado");
    const num = (x: unknown, d = 0) => (typeof x === "number" && Number.isFinite(x) ? x : d);
    const nums = (x: unknown) => (Array.isArray(x) ? x.filter((v): v is number => typeof v === "number") : []);
    this.nextId = num(o.n, 1);
    this.estacion = num(o.es, -1);
    this.elegida = typeof o.el === "string" ? o.el : "";
    const ca = Array.isArray(o.ca) ? o.ca : null;
    this.carta = ca && typeof ca[0] === "number" ? { id: ca[0], ops: ca.slice(1).filter((s): s is string => typeof s === "string") } : null;
    this.hechas = Array.isArray(o.he) ? (o.he as unknown[]).filter((h): h is [string, number] => Array.isArray(h) && typeof h[0] === "string" && typeof h[1] === "number") : [];
    this.vetadas = new Map(Array.isArray(o.ve) ? (o.ve as unknown[]).filter((v): v is [number, number] => Array.isArray(v) && typeof v[0] === "number" && typeof v[1] === "number") : []);
    this.tajada = num(o.tj, -1);
    this.espera = new Map(Array.isArray(o.eg) ? (o.eg as unknown[]).filter((v): v is [string, number] => Array.isArray(v) && typeof v[0] === "string" && typeof v[1] === "number") : []);
    this.obras = [];
    for (const f of Array.isArray(o.ob) ? (o.ob as unknown[][]) : []) {
      if (!Array.isArray(f) || typeof f[1] !== "string" || !obraGrandeDef(f[1])) continue;
      const rc = nums(f[13]),
        rt = nums(f[14]),
        rk = nums(f[15]);
      const resta = new Map<number, [number, number]>();
      for (let k = 0; k < rc.length; k++) resta.set(rc[k], [rt[k] ?? 0, rk[k] ?? 0]);
      this.obras.push({
        id: num(f[0]),
        def: f[1],
        quien: num(f[2], -1),
        etapas: nums(f[3]),
        e: num(f[4]),
        sala: num(f[5], -1),
        piso: nums(f[6]),
        paredes: nums(f[7]),
        unidad: num(f[8]),
        hecho: num(f[9]),
        total: num(f[10]),
        avance: num(f[11]),
        inicio: num(f[12]),
        resta,
        fuera: new Set(nums(f[16])),
        marcadas: new Set(nums(f[17])),
        parada: f[18] === 1,
        cavadas: num(f[19]),
        dicha: f[20] !== 0,
      });
    }
    this.reindex();
    this.registrarGuardado();
  }
}

/** Instala el motor después de la cava, construir y la autonomía del tramo 3 (envuelve sus trabajos y sus ganchos). */
export function installObrasGrandes(sim: Sim, st: SystemsState): ObrasGrandes {
  const og = new ObrasGrandes(sim, st);
  modules.set(sim, og);
  const blob = sim.restoreBlobs?.[OBRAS_GRANDES_BLOB];
  if (blob) {
    og.restore(blob);
    delete sim.restoreBlobs![OBRAS_GRANDES_BLOB];
  }
  // Las pasadas: los trabajos de siempre del menú 🔨, con el tiempo de la pasada y la última que hace el trabajo.
  for (const mark of [Mark.Suelo, Mark.Pulir, Mark.Grabar, Mark.Muro]) {
    const c = st.jobs.custom[mark];
    if (!c) continue;
    const prevTime = c.time;
    const prevComplete = c.complete;
    st.jobs.custom[mark] = {
      ...c,
      time: (t) => og.pasada(t, mark) ?? (prevTime ? prevTime(t) : c.ticks),
      complete: (id, t, a) => {
        if (og.pasadaHecha(t, mark)) return; // falta más: la marca sigue y el trabajo vuelve al tablero
        prevComplete(id, t, a);
      },
    };
  }
  const au = autonomiaOf(sim);
  if (au) au.obraHoja = { hacen: () => og.hoja(), casillas: () => og.casillas(), parar: (on) => (on ? og.pararTodo() : undefined) };
  const cv = cavaOf(sim);
  if (cv) {
    cv.pedirObra = () => og.pedirSala();
    cv.obraEspera = () => og.frenada();
  }
  // La tarjeta: después de lo de la cava (las salas que cava), lo de la obra larga.
  const ob = obrasOf(sim);
  const ch = ob?.cavaHook;
  if (ob && ch)
    ob.cavaHook = {
      ...ch,
      info: (pos) => ch.info(pos) ?? og.info(pos),
      quitar: (pos) => ch.quitar(pos) || og.quitar(pos),
      noAqui: (pos) => {
        const a = ch.noAqui(pos);
        return og.quitar(pos) || a;
      },
    };
  sim.onCommand("choose", (_s, cmd: Command) => {
    if (cmd.type === "choose") og.choose(cmd.card, cmd.option);
  });
  sim.addSystem({ name: "obras-grandes", period: TICKS_PER_DAY, offset: 190, run: () => og.dia() });
  sim.addSystem({ name: "obras-grandes-tajada", period: 1, offset: 0, run: () => og.paso() });
  sim.addSystem({ name: "obras-grandes-frente", period: FRENTE_PERIODO, offset: 23, run: () => og.frente() });
  return og;
}
