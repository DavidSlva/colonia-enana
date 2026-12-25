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
import { obrasOf, ObraEstado, type ObraInfo } from "./obras";
import { stoneAgeOf } from "./stoneage";
import { ocurrenciasOf } from "./ocurrencias";
import { planoOf } from "./plano";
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
/** Casillas marcadas a la vez por obra (como la cava: de a pocas, donde ya se puede), al menos. */
const FRENTE = 4;
/** Cada cuánto se mira el frente de cada obra. */
export const FRENTE_PERIODO = 50;
/** Sin avanzar esto, la obra se cierra con su causa ("una obra sin avance en 3 días cambia de sitio o se cierra"). */
export const SIN_AVANCE_TICKS = 3 * TICKS_PER_DAY;
/** Tope de "Hacen mucho": casillas excavadas por adulto en toda la partida (48 desde la decisión "Tope de 48" de David). */
export const CAVADAS_POR_ADULTO = 48;
/** Lo que la obra larga se permite de ese tope: todo (antes 32 de 40; las canteras de la autonomía tienen su tope de 40 aparte). */
export const CAVADAS_OBRA_POR_ADULTO = 48;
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
/** Las órdenes en orden fijo (su número se guarda; agregar al final). */
const ORDEN_LISTA: readonly OrdenObra[] = ["cavar", "columna", "suelo", "pulir", "grabar", "muro"];
/** La plaza: radio alrededor de la hoguera y casillas mínimas. */
const PLAZA_R = 4;
const PLAZA_MIN = 12;
/** Los caminos: casillas que mira la búsqueda por nivel, largo de cada camino y losas por obra (mín y máx). */
const CAMINO_BUSCA = 6000;
const CAMINO_LARGO = 60;
const CAMINO_MIN = 4;
const CAMINO_MAX = 48;
/** Las casas: a qué distancia del fuego se buscan. */
const CASA_DESDE = 4;
const CASA_HASTA = 16;
/** La torre y el monumento: entre cuántas casillas del centro de arriba. */
const HITO_DESDE = 5;
const HITO_HASTA = 14;
/** Nada de muro a menos de esto del centro de arriba (la hoguera o el núcleo del plano). */
const CENTRO_LIBRE = 2;
/** La muralla: lo de arriba a menos de esto del fuego entra adentro; caja mínima; muros mínimos. */
const MURALLA_MIRA = 16;
const MURALLA_BASE = 5;
const MURALLA_MIN = 20;
/** `cortaria`: casillas que mira cada búsqueda antes de dar una vecina por "afuera". */
const CORTA_BUSCA = 400;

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
  /** Tramo 7: lo que será muro (casa, muralla), en el orden en que se levanta. */
  muros: number[];
  /** Tramo 7: hasta este tick es solo el plano punteado (avisan un día antes); 0, ya empezó. */
  aviso: number;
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
  /** Tramo 7: la casilla no va nunca (un muro que dejaría a alguien sin salida): sale de la obra. */
  nunca?(m: ObrasGrandes, i: number): boolean;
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
  // Tramo 7: un muro (casa, muralla) con la orden Muro de siempre; nunca uno que encierre (`cortaria`).
  muro: {
    mark: Mark.Muro,
    base: MURO_TICKS,
    piedra: MURO_COST,
    objetivos: (m, o) => o.muros.filter((i) => construirOf(m.sim)?.queMuro(i) === null),
    hecha: (m, i) => construirOf(m.sim)?.esMuro(i) ?? false,
    poner: (m, i) => {
      const co = construirOf(m.sim);
      if (!co || !m.hayPiedra(MURO_COST)) return false;
      const mm = m.sim.map;
      return co.orden("muro", mm.xOf(i), mm.yOf(i), mm.xOf(i), mm.yOf(i), mm.zOf(i), undefined, true).n > 0;
    },
    nunca: (m, i) => m.cortaria(i),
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

/** Un sitio: el suelo y las paredes ya conocidos (y los muros por levantar), o el pedido de una sala a la cava. */
type Sitio = { piso: number[]; paredes: number[]; muros?: number[]; salas?: number } | { pedir: SalaTipo; casillas: number };

const SITIOS: Record<SitioObra, (m: ObrasGrandes, d: ObraGrandeDef) => Sitio | null> = {
  salas: (m) => m.salasSinTerminar(),
  pie_bajada: (m, d) => m.salaNueva(d, 63),
  frente: (m, d) => m.salaNueva(d, 16),
  // Lo que embellece (decisión de David del 25 dic) y las grandes de Máxima libertad (tramo 7).
  caminos: (m) => m.sitioCaminos(),
  plaza: (m) => m.sitioPlaza(),
  casa: (m, d) => m.sitioCasa(d),
  muralla: (m, d) => m.sitioMuralla(d),
  templo: (m, d) => m.salaNueva(d, 36),
  // Tramo 7 con el 8: la torre y el monumento que pide alguien con carácter.
  hito: (m, d) => m.sitioHito(d),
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
  /** Tramo 7: cuántas terminó de cada una (las casas: una por cada tres adultos). */
  cuantas = new Map<string, number>();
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

  /** La piedra de las marcas que la obra ya puso (losas y muros por hacer): las salas equipadas tampoco la toman. */
  piedraPrometida(): number {
    let prometida = 0;
    const m = this.sim.map;
    for (const o of this.obras)
      for (const i of o.marcadas) prometida += m.marks[i] === Mark.Suelo ? SUELO_COST : m.marks[i] === Mark.Muro ? MURO_COST : 0;
    return prometida;
  }

  /** ¿Sobra piedra para `n` más? (la reserva de la colonia y lo que piden los huertos no se tocan) */
  hayPiedra(n: number): boolean {
    const prometida = this.piedraPrometida();
    const c = autonomiaOf(this.sim)?.comer();
    const huertos = c && c.plantar ? FARM_COST * c.faltan : 0;
    // La ocurrencia de la estación (systems/ocurrencias.ts) tiene su poco de piedra guardada, como los huertos.
    const ocu = ocurrenciasOf(this.sim)?.piedraGuardada() ?? 0;
    return Math.floor(this.sim.stock.stone) - prometida - n >= PIEDRA_RESERVA + huertos + ocu;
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
  salasSinTerminar(): { piso: number[]; paredes: number[]; salas: number } | null {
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
    return { piso, paredes: this.paredesDe(piso), salas: elegidas.length };
  }

  /** Una sala nueva de la cava (Gran Sala, galería, templo), si el tope de lo excavado la deja. */
  salaNueva(d: ObraGrandeDef, casillas: number): Sitio | null {
    if (d.sala === undefined || !cavaOf(this.sim)) return null;
    if (!this.cabeCavar(casillas)) return null;
    return { pedir: d.sala, casillas };
  }

  /**
   * ¿Cabe cavar `n` casillas más? En "Hacen mucho", la obra se permite CAVADAS_OBRA_POR_ADULTO por adulto. En
   * Máxima libertad (tramo 7) no hay tope por adulto: "solo la forma de la obra y la piedra que pide, y nunca más de un
   * cuarto de cada nivel abierto" (lo excavado de la partida, contra un cuarto del área de un nivel por cada nivel con
   * salas de la colonia).
   */
  cabeCavar(n: number): boolean {
    if (this.nivel() >= Autonomia.Libertad) {
      const m = this.sim.map;
      let niveles = 0;
      for (const s of cavaOf(this.sim)?.salas ?? []) niveles = Math.max(niveles, s.z);
      return this.cavadasPartida() + n <= Math.max(1, niveles) * Math.floor((m.w * m.h) / 4);
    }
    return this.cavadasPartida() + n <= CAVADAS_OBRA_POR_ADULTO * this.adultos().length;
  }

  // ---------------------------------------------------------------- sitios de arriba (tramo 7 y lo que embellece)

  /**
   * El centro de lo de arriba: la hoguera de la superficie; si no hay, el núcleo del plano (si está arriba) o la boca de
   * la primera bajada. -1 si no hay nada arriba.
   */
  fuego(): number {
    const m = this.sim.map;
    for (const p of stoneAgeOf(this.sim)?.hearthPos ?? []) if (m.zOf(p) === 0 && m.tiles[p] === Tile.Hearth) return p;
    const nu = planoOf(this.sim)?.nucleo ?? -1;
    if (nu >= 0 && m.zOf(nu) === 0) return nu;
    for (const s of cavaOf(this.sim)?.salas ?? []) if (s.t === SalaTipo.Escalera && s.celdas.length && m.zOf(s.celdas[0]) === 0) return s.celdas[0];
    return -1;
  }

  /** ¿Suelo libre de la superficie donde puede ir algo de la obra? (ni junto a una escalera o el fuego, ni de otro) */
  private libreArriba(i: number): boolean {
    const m = this.sim.map;
    if (m.tiles[i] !== Tile.Open || m.marks[i] !== Mark.None || this.st.jobs.jobAt[i] >= 0 || this.porCasilla.has(i) || this.vedada(i)) return false;
    const W = m.w;
    const x = m.xOf(i),
      y = m.yOf(i);
    const nu = planoOf(this.sim)?.nucleo ?? -1;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx,
          yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= m.h) return false;
        const t = m.tiles[i + dy * W + dx];
        if (t === Tile.Stair || t === Tile.Hearth || i + dy * W + dx === nu) return false;
      }
    return true;
  }

  /** La plaza: losas alrededor de la hoguera de arriba (anillo de 1 a 4 casillas). */
  sitioPlaza(): Sitio | null {
    const f = this.fuego();
    const co = construirOf(this.sim);
    if (f < 0 || !co) return null;
    const m = this.sim.map;
    const fx = m.xOf(f),
      fy = m.yOf(f);
    const piso: number[] = [];
    for (let y = fy - PLAZA_R; y <= fy + PLAZA_R; y++)
      for (let x = fx - PLAZA_R; x <= fx + PLAZA_R; x++) {
        if (x < 1 || y < 1 || x >= m.w - 1 || y >= m.h - 1) continue;
        const i = m.idx(x, y, 0);
        if (i === f || co.queSuelo(i) !== null || !this.libreArriba(i)) continue;
        piso.push(i);
      }
    return piso.length >= PLAZA_MIN ? { piso, paredes: [] } : null;
  }

  /**
   * La torre y el monumento (tramo 7 con el 8): un bloque de `lado` × `lado` de muro con un anillo de losas alrededor, en
   * suelo libre de arriba a HITO_DESDE..HITO_HASTA casillas del centro; el primero que cabe dando vueltas.
   */
  sitioHito(d: ObraGrandeDef): Sitio | null {
    const f = this.fuego();
    const co = construirOf(this.sim);
    if (f < 0 || !co) return null;
    const m = this.sim.map;
    const fx = m.xOf(f),
      fy = m.yOf(f);
    const lado = Math.max(1, d.lado ?? 1);
    const tam = lado + 2;
    for (let r = HITO_DESDE; r <= HITO_HASTA; r++)
      for (let k = 0; k < 8 * r; k++) {
        const lado8 = Math.floor(k / (2 * r)),
          t = (k % (2 * r)) - r;
        const ox = lado8 === 0 ? t : lado8 === 1 ? r : lado8 === 2 ? -t : -r;
        const oy = lado8 === 0 ? -r : lado8 === 1 ? t : lado8 === 2 ? r : -t;
        const x0 = fx + ox,
          y0 = fy + oy;
        if (x0 < 2 || y0 < 2 || x0 + tam >= m.w - 1 || y0 + tam >= m.h - 1) continue;
        const muros: number[] = [],
          piso: number[] = [];
        let ok = true;
        for (let y = y0; y < y0 + tam && ok; y++)
          for (let x = x0; x < x0 + tam; x++) {
            const i = m.idx(x, y, 0);
            const borde = x === x0 || y === y0 || x === x0 + tam - 1 || y === y0 + tam - 1;
            if (!this.libreArriba(i) || (borde ? co.queSuelo(i) !== null : co.queMuro(i) !== null)) {
              ok = false;
              break;
            }
            (borde ? piso : muros).push(i);
          }
        if (ok) return { piso, paredes: [], muros };
      }
    return null;
  }

  /**
   * Los caminos: losas por el camino más corto desde la hoguera (arriba) o el pie de cada bajada (abajo) hasta las
   * puertas de las salas, las otras bajadas y el agua de arriba (búsqueda acotada por nivel, sin el pathfinder).
   */
  sitioCaminos(): Sitio | null {
    const sim = this.sim;
    const cv = cavaOf(sim);
    const co = construirOf(sim);
    if (!cv || !co) return null;
    const m = sim.map;
    const W = m.w,
      plane = W * m.h;
    // Fuentes y destinos por nivel.
    const fuentes = new Map<number, number>();
    const destinos = new Map<number, number[]>();
    const f = this.fuego();
    if (f >= 0) fuentes.set(0, f);
    const add = (z: number, i: number) => {
      const l = destinos.get(z) ?? [];
      l.push(i);
      destinos.set(z, l);
    };
    for (const s of cv.salas) {
      if (cv.estadoSala(s.id) !== "hecha" || !s.celdas.length) continue;
      if (s.t === SalaTipo.Escalera) {
        const top = s.celdas[0],
          bot = s.celdas[s.celdas.length - 1];
        add(Math.floor(top / plane), top);
        const zb = Math.floor(bot / plane);
        if (!fuentes.has(zb)) fuentes.set(zb, bot);
        else add(zb, bot);
      } else if (s.t !== SalaTipo.Columnas) add(s.z, s.celdas[0]);
    }
    const piso: number[] = [];
    const visto = new Set<number>();
    // La búsqueda por nivel en arreglos que se reusan (COSTO-02): `marca[local] === gen` es "ya visto" y `padre[local]`
    // su padre; la cola es la de siempre, en el mismo orden. Antes eran un Map y un Set nuevos por nivel (~8 ms).
    const bfs = this.bfsNivel(plane);
    const { padre, marca, cola } = bfs;
    for (const [z, src] of [...fuentes].sort((a, b) => a[0] - b[0])) {
      const quiere = new Set(destinos.get(z) ?? []);
      const base = z * plane;
      const gen = ++bfs.gen;
      const visto0 = (v: number) => v >= base && v < base + plane && marca[v - base] === gen;
      marca[src - base] = gen;
      padre[src - base] = -1;
      cola[0] = src;
      let nc = 1;
      let agua = z === 0 ? -1 : -2;
      for (let h = 0; h < nc && nc < CAMINO_BUSCA; h++) {
        const i = cola[h];
        const x = i % W,
          y = Math.floor((i % plane) / W);
        for (let d = 0; d < 4; d++) {
          const v = d === 0 ? (x > 0 ? i - 1 : -1) : d === 1 ? (x < W - 1 ? i + 1 : -1) : d === 2 ? (y > 0 ? i - W : -1) : y < m.h - 1 ? i + W : -1;
          if (v < 0 || marca[v - base] === gen) continue;
          if (agua === -1 && m.tiles[v] === Tile.Water) agua = i;
          if (!m.walkable(v)) continue;
          marca[v - base] = gen;
          padre[v - base] = i;
          cola[nc++] = v;
        }
      }
      const fines = [...quiere].filter(visto0);
      if (agua >= 0) fines.push(agua);
      for (const fin of fines) {
        for (let c = fin, n = 0; c >= 0 && n < CAMINO_LARGO; c = padre[c - base], n++) {
          if (visto.has(c)) continue;
          visto.add(c);
          if (c === src || co.queSuelo(c) !== null || co.losa(c) || this.porCasilla.has(c) || this.vedada(c) || m.marks[c] !== Mark.None) continue;
          piso.push(c);
          if (piso.length >= CAMINO_MAX) break;
        }
        if (piso.length >= CAMINO_MAX) break;
      }
      if (piso.length >= CAMINO_MAX) break;
    }
    return piso.length >= CAMINO_MIN ? { piso, paredes: [] } : null;
  }

  /** Los arreglos de la búsqueda de caminos (un nivel), reusados entre llamadas; `gen` vuelve a 0 al agrandarlos. */
  private bfs: { padre: Int32Array; marca: Uint32Array; cola: Int32Array; gen: number } | null = null;
  private bfsNivel(plane: number) {
    if (!this.bfs || this.bfs.marca.length < plane || this.bfs.gen > 0xfffffff0)
      this.bfs = { padre: new Int32Array(plane), marca: new Uint32Array(plane), cola: new Int32Array(Math.min(plane, CAMINO_BUSCA + 4)), gen: 0 };
    return this.bfs;
  }

  /** Una casa de 5 × 5 cerca de la hoguera de arriba: 16 de muro menos la puerta (hacia el fuego) y 9 de losas. */
  sitioCasa(d: ObraGrandeDef): Sitio | null {
    const f = this.fuego();
    if (f < 0) return null;
    const max = Math.max(1, Math.floor(this.adultos().length / (d.porAdultos ?? 3)));
    if ((this.cuantas.get(d.id) ?? 0) + this.obras.filter((o) => o.def === d.id).length >= max) return null;
    const m = this.sim.map;
    const fx = m.xOf(f),
      fy = m.yOf(f);
    // Anillos alrededor del fuego, en orden fijo: la primera esquina donde caben la casa y su calle.
    for (let r = CASA_DESDE; r <= CASA_HASTA; r++)
      for (let y0 = fy - r; y0 <= fy + r; y0++)
        for (let x0 = fx - r; x0 <= fx + r; x0++) {
          if (Math.max(Math.abs(x0 - fx), Math.abs(y0 - fy)) !== r) continue;
          // La casa ocupa [x0, x0+4] × [y0, y0+4]; su calle, el anillo de alrededor.
          if (x0 < 2 || y0 < 2 || x0 + 6 >= m.w || y0 + 6 >= m.h) continue;
          // Ni la casa ni su calle tapan el centro (la hoguera o el núcleo del plano): a 3 casillas o más.
          if (x0 - 1 <= fx + CENTRO_LIBRE && x0 + 5 >= fx - CENTRO_LIBRE && y0 - 1 <= fy + CENTRO_LIBRE && y0 + 5 >= fy - CENTRO_LIBRE) continue;
          let ok = true;
          for (let y = y0 - 1; y <= y0 + 5 && ok; y++)
            for (let x = x0 - 1; x <= x0 + 5 && ok; x++) {
              const i = m.idx(x, y, 0);
              const calle = x === x0 - 1 || x === x0 + 5 || y === y0 - 1 || y === y0 + 5;
              if (calle) ok = m.walkable(i) && m.tiles[i] !== Tile.Stair && !this.porCasilla.has(i) && !this.vedada(i);
              else ok = this.libreArriba(i) && construirOf(this.sim)?.queMuro(i) === null;
            }
          if (!ok) continue;
          // La puerta: el medio del lado que mira al fuego.
          const cx = x0 + 2,
            cy = y0 + 2;
          const ddx = fx - cx,
            ddy = fy - cy;
          const puerta = Math.abs(ddx) >= Math.abs(ddy) ? m.idx(ddx < 0 ? x0 : x0 + 4, cy, 0) : m.idx(cx, ddy < 0 ? y0 : y0 + 4, 0);
          const muros: number[] = [];
          const piso: number[] = [];
          for (let y = y0; y <= y0 + 4; y++)
            for (let x = x0; x <= x0 + 4; x++) {
              const i = m.idx(x, y, 0);
              if (x === x0 || x === x0 + 4 || y === y0 || y === y0 + 4) {
                if (i !== puerta) muros.push(i);
              } else piso.push(i);
            }
          piso.push(puerta);
          return { piso, paredes: [], muros };
        }
    return null;
  }

  /**
   * El muro (o la muralla) alrededor de lo de arriba: un rectángulo `margen` casillas más allá del fuego, las bocas de
   * las bajadas, los huertos y las casas de cerca, con un paso abierto de `paso` casillas en el medio de cada lado.
   * Solo suelo libre (el agua, la roca y los huertos quedan como están: también son pasos).
   */
  sitioMuralla(d: ObraGrandeDef): Sitio | null {
    const f = this.fuego();
    const co = construirOf(this.sim);
    if (f < 0 || !co) return null;
    const m = this.sim.map;
    const fx = m.xOf(f),
      fy = m.yOf(f);
    let x0 = fx - MURALLA_BASE,
      x1 = fx + MURALLA_BASE,
      y0 = fy - MURALLA_BASE,
      y1 = fy + MURALLA_BASE;
    for (let y = Math.max(0, fy - MURALLA_MIRA); y <= Math.min(m.h - 1, fy + MURALLA_MIRA); y++)
      for (let x = Math.max(0, fx - MURALLA_MIRA); x <= Math.min(m.w - 1, fx + MURALLA_MIRA); x++) {
        const i = m.idx(x, y, 0);
        const t = m.tiles[i];
        if (t === Tile.Stair || t === Tile.Farm || co.esMuro(i) || co.losa(i)) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
      }
    const mg = d.margen ?? 4;
    x0 -= mg;
    y0 -= mg;
    x1 += mg;
    y1 += mg;
    if (x0 < 1 || y0 < 1 || x1 >= m.w - 1 || y1 >= m.h - 1) return null;
    const paso = d.paso ?? 2;
    const enPaso = (k: number, a: number, b: number) => {
      const mid = (a + b) >> 1;
      return k >= mid - (paso >> 1) && k < mid - (paso >> 1) + paso;
    };
    // El perímetro en orden (sentido horario desde la esquina de arriba a la izquierda): se levanta seguido.
    const anillo: number[] = [];
    for (let x = x0; x <= x1; x++) if (!enPaso(x, x0, x1)) anillo.push(m.idx(x, y0, 0));
    for (let y = y0 + 1; y <= y1; y++) if (!enPaso(y, y0, y1)) anillo.push(m.idx(x1, y, 0));
    for (let x = x1 - 1; x >= x0; x--) if (!enPaso(x, x0, x1)) anillo.push(m.idx(x, y1, 0));
    for (let y = y1 - 1; y > y0; y--) if (!enPaso(y, y0, y1)) anillo.push(m.idx(x0, y, 0));
    const muros = anillo.filter((i) => co.queMuro(i) === null && this.libreArriba(i));
    return muros.length >= MURALLA_MIN ? { piso: [], paredes: [], muros } : null;
  }

  /**
   * ¿Levantar un muro en `i` dejaría a alguien sin salida? Sus vecinas pisables (4 direcciones) tienen que seguir unidas
   * sin `i`, contando como muro los que las obras ya marcaron, y ninguna vecina marcada (todavía pisable) puede quedar
   * sin una vecina libre. Búsqueda acotada en el nivel: una vecina que llega a
   * CORTA_BUSCA casillas o a una escalera está afuera; la que se agota antes sin tocar a las demás queda encerrada.
   */
  cortaria(i: number): boolean {
    const m = this.sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const z = Math.floor(i / plane);
    const tapada = (j: number) => j === i || !m.walkable(j) || m.marks[j] === Mark.Muro;
    const vecinas = (c: number): number[] => {
      const x = c % W,
        y = Math.floor((c % plane) / W);
      return [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, y > 0 ? c - W : -1, y < H - 1 ? c + W : -1].filter((v) => v >= 0 && Math.floor(v / plane) === z);
    };
    // Una vecina ya marcada para muro, todavía pisable, se queda sin ninguna vecina libre: quien esté ahí parado (o
    // quien deba levantarla) quedaría encerrado entre muros (lo vio la prueba de 20 partidas, semilla 7).
    for (const v of vecinas(i))
      if (v !== i && m.marks[v] === Mark.Muro && m.walkable(v) && !vecinas(v).some((u) => !tapada(u))) return true;
    const vs = vecinas(i).filter((v) => !tapada(v));
    if (vs.length <= 1) return false;
    const unidas = new Set<number>();
    for (const v0 of vs) {
      if (unidas.has(v0)) continue;
      const visto = new Set<number>([v0]);
      const cola = [v0];
      let afuera = false;
      for (let h = 0; h < cola.length; h++) {
        const c = cola[h];
        if (m.tiles[c] === Tile.Stair || visto.size >= CORTA_BUSCA) {
          afuera = true;
          break;
        }
        for (const v of vecinas(c)) {
          if (visto.has(v) || tapada(v)) continue;
          visto.add(v);
          cola.push(v);
        }
      }
      const todas = vs.every((v) => visto.has(v));
      if (todas) return false;
      if (!afuera) return true; // un bolsón cerrado chico: alguien quedaría adentro
      for (const v of vs) if (visto.has(v)) unidas.add(v);
    }
    return false;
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
    return OBRAS_GRANDES.filter((d) => !d.soloPedida && this.entra(d) && SITIOS[d.sitio](this, d) !== null);
  }

  /** ¿Entra hoy, sin mirar el sitio? (era, saber, nivel, espera, una por era) */
  private entra(d: ObraGrandeDef): boolean {
    const era = this.era();
    const nivel = this.nivel();
    {
      if (d.nivel > nivel || era < d.era || (d.eraHasta !== undefined && era > d.eraHasta)) return false;
      if (d.saber && !this.sabe(d.saber)) return false;
      if (d.antesDe && this.sabe(d.antesDe)) return false;
      if ((this.espera.get(d.id) ?? 0) > this.sim.tick) return false;
      if (d.unaPorEra && (this.hechas.some(([id, e]) => id === d.id && e === era) || this.obras.some((o) => o.def === d.id))) return false;
      return true;
    }
  }

  /**
   * Tramo 7 con el tramo 8: ¿puede abrir ya la obra `id` que pediría alguien con carácter (una ocurrencia)? Barato (sin
   * buscar sitio): lo usa `Ocurrencias` para saber si la ofrece; por debajo de Máxima libertad, nunca.
   */
  puedePedir(id: string): boolean {
    const d = obraGrandeDef(id);
    if (!d || !this.activo() || this.parada() || this.frenada()) return false;
    return this.entra(d) && !this.obras.some((o) => o.def === id) && this.obras.length <= this.cupo();
  }

  /**
   * Tramo 7 con el tramo 8 (gancho `Ocurrencias.motorObras`): abre la obra `id` que pidió `p` sin preguntar, si entra y
   * tiene sitio (una más sobre el cupo, como mucho). Devuelve si la abrió.
   */
  pedirObra(id: string, p: number, _motivo: string): boolean {
    const d = obraGrandeDef(id);
    if (!d || !this.puedePedir(id)) return false;
    const sitio = SITIOS[d.sitio](this, d);
    if (!sitio) return false;
    if (this.estacion < 0) {
      this.estacion = Math.floor(this.sim.tick / TICKS_PER_SEASON);
      this.registrarGuardado();
    }
    this.abrirObra(d, sitio, p);
    return true;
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
    // Máxima libertad (tramo 7): nadie te pide permiso; gana la idea con más gente detrás y la barra lo dice.
    if (this.nivel() >= Autonomia.Libertad) {
      const quiere = (d: ObraGrandeDef) => d.nombre.charAt(0).toLowerCase() + d.nombre.slice(1);
      // Dos ideas con la misma gente detrás, de dos personas: es una pelea por el lugar (tramo 8, `Ocurrencias.disputa`).
      // Clásico: gana el de más apoyo y el otro cede; Desquiciado: discuten y, si se pelean, esta estación ninguna de las
      // dos (la del que ganó espera una estación); calmo: decides tú (la carta de siempre, más abajo).
      const [a, b] = cands;
      const oc = ocurrenciasOf(sim);
      const pelean = !!oc && !!b && b.mas === a.mas && a.quien >= 0 && b.quien >= 0 && a.quien !== b.quien;
      const r = pelean ? oc!.disputa(a.quien, b.quien, quiere(a.d), quiere(b.d), this.fuego()) : null;
      if (!r || r.gana >= 0) {
        const g = r && r.gana === 1 ? b : a;
        if (r?.pelea) this.espera.set(g.d.id, sim.tick + TICKS_PER_SEASON);
        else {
          this.elegida = g.d.id;
          sim.say(T.eligen(g.d.nombre, this.nombreDe(g.quien)));
        }
        this.version++;
        return;
      }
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

  /** Marcas a la vez por obra: FRENTE, o las manos que le tocan a cada obra abierta y una más (que nadie espere). */
  private frenteDe(): number {
    return Math.max(FRENTE, Math.ceil(this.adultos().length / Math.max(1, this.obras.length)) + 1);
  }

  private cupo(): number {
    return Math.max(1, Math.round(this.adultos().length / ADULTOS_POR_OBRA));
  }

  /** Abre la próxima obra si hay cupo: la elegida primero, luego las otras de la carta, luego el catálogo. */
  private abrir(): void {
    if (!this.activo() || this.parada() || this.estacion < 0 || this.carta || this.obras.length >= this.cupo()) return;
    // Las que entran hoy (sin mirar el sitio), en el orden de siempre. El sitio (lo caro: la búsqueda de caminos, los
    // anillos de la casa…) se busca recién al llegar a cada una y una sola vez (COSTO-02): elige la misma obra y el
    // mismo sitio que filtrar todas por sitio y luego ordenar, porque buscar un sitio no cambia nada.
    const ents = OBRAS_GRANDES.filter((d) => !d.soloPedida && this.entra(d));
    if (!ents.length) return;
    const orden = (d: ObraGrandeDef) => (d.id === this.elegida ? 0 : 1);
    // Después de la elegida, la que menos veces hicieron (así se renuevan: la plaza, las casas, el muro, el templo…).
    const veces = (d: ObraGrandeDef) => this.cuantas.get(d.id) ?? 0;
    ents.sort((a, b) => orden(a) - orden(b) || veces(a) - veces(b) || OBRAS_GRANDES.indexOf(a) - OBRAS_GRANDES.indexOf(b));
    const sitios = new Map<ObraGrandeDef, Sitio | null>();
    const sitioDe = (d: ObraGrandeDef): Sitio | null => {
      if (!sitios.has(d)) sitios.set(d, SITIOS[d.sitio](this, d));
      return sitios.get(d)!;
    };
    // No dos de la misma a la vez si hay otra que cabe (la elegida, sí: va primero).
    const abiertas = new Set(this.obras.map((o) => o.def));
    let d = ents.find((x) => !abiertas.has(x.id) && sitioDe(x) !== null) ?? null;
    if (!d && !abiertas.has(this.elegida)) d = ents.find((x) => sitioDe(x) !== null) ?? null;
    if (!d) return;
    const sitio = sitioDe(d)!;
    this.abrirObra(d, sitio, this.quienes(d).quien);
  }

  private abrirObra(d: ObraGrandeDef, sitio: Sitio, quien: number): void {
    const sim = this.sim;
    const etapas = d.etapas.map((e, k) => (e.saber && !this.sabe(e.saber) ? -1 : k)).filter((k) => k >= 0);
    const muros = "piso" in sitio ? (sitio.muros ?? []) : [];
    // Tramo 7: lo de Máxima libertad que va arriba avisa un día antes (el plano punteado y quién la quiere).
    const aviso = d.nivel >= Autonomia.Libertad && !("pedir" in sitio) ? sim.tick + TICKS_PER_DAY : 0;
    const o: Obra = {
      id: this.nextId++,
      def: d.id,
      quien,
      etapas,
      e: 0,
      sala: "pedir" in sitio ? -2 : -1,
      piso: "piso" in sitio ? sitio.piso : [],
      paredes: "piso" in sitio ? sitio.paredes : [],
      unidad: 0,
      hecho: 0,
      total: d.dias * JORNADA * (d.porSala && "piso" in sitio ? Math.max(1, sitio.salas ?? 1) : 1),
      avance: sim.tick,
      inicio: sim.tick,
      resta: new Map(),
      fuera: new Set(),
      marcadas: new Set(),
      parada: false,
      dicha: !("pedir" in sitio),
      cavadas: 0,
      muros,
      aviso,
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
        else if (ord === "muro") peso += PESO_ORDEN.muro * muros.length;
      }
    o.unidad = peso > 0 ? Math.max(0, o.total - cavar * CAVAR_EST) / peso : 0;
    this.obras.push(o);
    this.reindex();
    this.empezarEtapa(o);
    if (o.aviso) sim.say(T.manana(d.nombre, this.nombreDe(o.quien), d.porque));
    else if (o.dicha) sim.say(T.empiezan(d.nombre, this.nombreDe(o.quien), d.porque));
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
    // Máxima libertad: "sacar piedra, lo que pida la obra": la cantera de una obra sin piedra va antes que otra sala.
    if (this.nivel() >= Autonomia.Libertad) {
      const c = this.canteraPedida();
      if (c) return c;
    }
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
    return this.canteraPedida();
  }

  /** Una obra que espera piedra: la cantera ("falta piedra para lo que viene"), dentro del tope de lo excavado. */
  private canteraPedida(): PedidoSala | null {
    const sinPiedra = this.obras.find((o) => !o.parada && !this.etapaCava(o) && this.pidePiedra(o));
    // Trabajo diario (dos canteras a la vez): lo que falta picar de las canteras abiertas también cuenta para el tope.
    if (sinPiedra && this.cabeCavar(CANTERA_CASILLAS + this.canteraPendiente()))
      return { t: SalaTipo.Cantera, causa: T.cantera(this.def(sinPiedra).nombre), z: 0 };
    return null;
  }

  /** Casillas que faltan picar de las canteras sin terminar (lo que el tope ya tiene prometido). */
  private canteraPendiente(): number {
    const cv = cavaOf(this.sim);
    if (!cv) return 0;
    let n = 0;
    for (const x of cv.salas) if (x.t === SalaTipo.Cantera && cv.estadoSala(x.id) !== "hecha") n += cv.progreso(x).total - cv.progreso(x).hechas;
    return n;
  }

  /** ¿La cava tiene una cantera sin terminar? */
  private canteraAbierta(): boolean {
    const cv = cavaOf(this.sim);
    return !!cv && cv.salas.some((x) => x.t === SalaTipo.Cantera && cv.estadoSala(x.id) !== "hecha");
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
    // Parada desde la hoja: queda como está (no se cierra por no avanzar). El día del aviso tampoco cuenta.
    if (o.aviso > sim.tick) o.avance = o.aviso;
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
    // Espera piedra mientras cavan una cantera ("lo que pida la obra"): eso también es avanzar.
    if (this.pidePiedra(o) && this.canteraAbierta()) o.avance = sim.tick;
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
    this.cuantas.set(d.id, (this.cuantas.get(d.id) ?? 0) + 1);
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
    let frente: number | undefined;
    for (const o of this.obras) {
      if (o.aviso > sim.tick) continue; // el día del plano punteado: todavía no se marca nada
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
      frente ??= this.frenteDe();
      if (o.parada || puestas >= frente) continue;
      for (const [i, r] of o.resta) {
        if (puestas >= frente) break;
        if (o.marcadas.has(i)) continue;
        const ex = ORDENES[ORDEN_LISTA[r[1]]]!;
        if (ex.hecha(this, i)) {
          o.resta.delete(i);
          continue;
        }
        if (m.marks[i] !== Mark.None || this.st.jobs.jobAt[i] >= 0 || this.vedada(i)) continue;
        if (!this.alcanzable(i)) continue;
        if (ex.nunca?.(this, i)) {
          // Tramo 7: un muro que dejaría a alguien sin salida no va; la casilla sale de la obra.
          o.resta.delete(i);
          o.fuera.add(i);
          continue;
        }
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
    // Tramo 7: antes de levantar el último trabajo de un muro, otra vez: si ahora encerraría a alguien, no va.
    if (t.r[0] - p <= 0 && ORDENES[ORDEN_LISTA[t.r[1]]]?.nunca?.(this, i)) {
      t.o.resta.delete(i);
      t.o.marcadas.delete(i);
      t.o.fuera.add(i);
      this.sim.map.clearMark(i);
      this.version++;
      return true;
    }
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
    const aviso = o.aviso > this.sim.tick;
    return {
      nombre: T.tarjeta.titulo(d.nombre),
      estado: aviso ? "fantasma" : "en obra",
      para: T.tarjeta.para,
      texto: d.nivel >= Autonomia.Libertad ? T.tarjeta.libertad : T.tarjeta.texto,
      porque: [d.porque],
      causa: T.tarjeta.causa(this.nombreDe(o.quien), d.porque),
      cuando: aviso ? T.tarjeta.manana : this.frenada() ? T.tarjeta.espera : T.tarjeta.cuando(o.e + 1, o.etapas.length, et?.nombre ?? "", pct),
      nota: "",
      icono: "🧱",
      cava: true,
    };
  }

  /** El plano punteado de las obras que avisan (tramo 7): [x, y, forma, estado]… como `Obras.nivel`. */
  fantasma(z: number, out: number[]): void {
    const m = this.sim.map;
    for (const o of this.obras) {
      if (o.aviso <= this.sim.tick) continue;
      for (const c of o.muros) if (m.zOf(c) === z) out.push(m.xOf(c), m.yOf(c), 10, ObraEstado.Fantasma);
      for (const c of o.piso) if (m.zOf(c) === z) out.push(m.xOf(c), m.yOf(c), 0, ObraEstado.Fantasma);
    }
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
        pos: o.piso[0] ?? o.muros[0] ?? -1,
      };
    });
  }

  private reindex(): void {
    this.porCasilla.clear();
    for (const o of this.obras) {
      for (const c of o.piso) this.porCasilla.set(c, o);
      for (const c of o.paredes) this.porCasilla.set(c, o);
      for (const c of o.muros) this.porCasilla.set(c, o);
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
      // Tramo 7 (al final, solo si hay algo: un bloque de antes carga igual): cuántas terminó de cada una.
      ...(this.cuantas.size ? { cu: [...this.cuantas] } : {}),
      // [id, def, quien, etapas, e, sala, piso, paredes, unidad, hecho, total, avance, inicio, rc, rt, rk, fuera, marcadas, parada, cavadas, dicha
      //  (tramo 7, solo si los tiene:) muros, aviso]
      ob: this.obras.map((x) => {
        const f: unknown[] = [
          x.id, x.def, x.quien, x.etapas, x.e, x.sala, x.piso, x.paredes, x.unidad, x.hecho, x.total, x.avance, x.inicio,
          [...x.resta.keys()], [...x.resta.values()].map((r) => r[0]), [...x.resta.values()].map((r) => r[1]),
          [...x.fuera], [...x.marcadas], x.parada ? 1 : 0, x.cavadas, x.dicha ? 1 : 0,
        ];
        if (x.muros.length || x.aviso) f.push(x.muros, x.aviso);
        return f;
      }),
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
    this.cuantas = new Map(Array.isArray(o.cu) ? (o.cu as unknown[]).filter((v): v is [string, number] => Array.isArray(v) && typeof v[0] === "string" && typeof v[1] === "number") : []);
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
        muros: nums(f[21]),
        aviso: num(f[22]),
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
      // Tramo 7: el plano punteado del día del aviso (10: muro, como la columna; 0: suelo).
      nivel: (z, out) => {
        ch.nivel(z, out);
        og.fantasma(z, out);
      },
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
