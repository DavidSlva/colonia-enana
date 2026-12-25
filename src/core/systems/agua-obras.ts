/**
 * Agua viva, segunda parte (fase 6b; "Agua, viento y energía" en docs/diseno.md, reglas 3 a 7, y la decisión "Agua viva,
 * segunda parte" en docs/decisiones.md). Lo que la colonia hace con el agua y lo que el agua le hace a la colonia,
 * encima de las cuencas de agua.ts:
 *
 *  - FILTRACIONES CON AVISO. Picar una casilla que tiene agua viva justo encima (una charca, el río, una bolsa) o que
 *    toca el acuífero de su nivel ya no pasa en silencio: la orden de excavar la deja sin marcar, la pinta con una gota
 *    y abre la carta "Detrás hay agua" (pausa; sin respuesta, no se pica). Solo si se confirma ("Picar igual", también
 *    desde la tarjeta de la casilla) se marca. Al cavarla, el agua entra: llena la galería de su nivel desde la grieta,
 *    casilla por casilla y por horas (el río rápido, una charca o una bolsa más lento y hasta quedar a la mitad, el
 *    acuífero gotea unas casillas por día y no se acaba). Los enanos salen del agua, sale la carta con el "¿Por qué?" y
 *    la salida: "Tapar la grieta" (echan piedra y barro en el borde del agua hasta cerrar el paso) o dejar que se
 *    llene. Lo anegado queda como agua (se bebe de ella). Nunca se anega lo que no se confirmó: lo que la colonia cava
 *    sola (el camino al agua, las obras) no pica hacia el agua.
 *  - NASA (con "Cuerda trenzada"): una trampa de mimbre tendida en el agua de una cuenca con peces. Pesca sola, un pez
 *    por día mientras la cuenca tenga más de la mitad de sus peces, hasta NASA_CAP; alguien va a vaciarla.
 *  - POZO (con "Galería apuntalada"): sobre suelo con agua viva debajo, a POZO_MAX niveles o menos. Se cava un nivel
 *    por trabajo; hecho, es un punto de beber y riega los huertos pegados (radio 1), y gasta de la cuenca de abajo como
 *    beber de ella.
 *  - ACEQUIA (con "Acequia de piedra"): un trazo desde la orilla de una cuenca viva, por suelo del mismo nivel (el agua
 *    no sube). Cada casilla se cava; el agua llega hasta la primera que falta. Lleva el "agua cerca" a los huertos a
 *    FARM_WATER_RADIUS casillas de su cauce, y se bebe de ella; lo que riega gasta de su cuenca.
 *  - CRECIDA DE LA VEGA (solo con río): en la estación de lluvias, algunos años (según la semilla y el año, sin azar
 *    guardado) el río crece. Tres días antes sale la carta "El río viene crecido" y la vega (suelo a VEGA_DIST casillas
 *    del río) se marca en el mapa; el día llega, la vega se cubre CRECIDA_DIAS días y al bajar deja limo: una casilla
 *    de bancal con limo rinde la mitad más al cosecharla hasta el fin del año siguiente (CIE6-01: nunca comida sola).
 *
 * Contrato con la fase 6f (huertos vivos): `Agua.fuenteAgua(i)` dice (la tarjeta del bancal la usa) qué agua llega a la
 * casilla i (cuenca cercana, acequia o pozo, y cuán llena está), y `limo(i)` si tiene limo. Ver docs/decisiones.md.
 *
 * Todo en enteros, en orden de índice, sin azar (la crecida usa una huella de la semilla y el año). Bloque de guardado
 * propio "agua-obras" (JSON); una partida sin él empieza sin nada de esto. Lo derivado (casillas con agua de acequia,
 * puntos de beber) se rehace.
 */
import { Activity, Tier } from "../agents";
import { Mark, Tile, TILE_INFO, type GameMap } from "../map";
import type { Sim, Command } from "../sim";
import type { SystemsState } from "./state";
import type { Agua } from "./agua";
import { BasinKind, FISH_FOOD, WATER_UNITS, DRINK_UNITS } from "./agua";
import { cancelJob, releaseJob } from "./jobs";
import { JOB_ACEQUIA, JOB_NASA, JOB_POZO, JOB_TAPAR } from "./worktypes";
import { climateOf } from "./clima";
import { DAYS_PER_SEASON, TICKS_PER_DAY, dateOf } from "../calendar";
import { FARM_WATER_RADIUS } from "./tuning";
import { HechoTipo } from "../cronica/api";
import { vistaOf } from "./vista";
import type { AireTileInfo } from "./aire";

/** "de" + nombre de cuenca, con la contracción ("del río", "de la charca"). */
function deL(nombre: string): string {
  return nombre.startsWith("el ") ? `del ${nombre.slice(3)}` : `de ${nombre}`;
}

export const AGUA_OBRAS_BLOB = "agua-obras";
const FORMAT = 1;

// ------------------------------------------------------------------ números

/** Filtración: casillas por hora que entran desde el río, desde otra cuenca y (cada 8 horas) desde el acuífero. */
export const FLOOD_RIVER_PER_HOUR = 4;
export const FLOOD_BASIN_PER_HOUR = 2;
export const AQUIFER_DRIP_HOURS = 8;
/** Una cuenca que se vacía en una galería deja de entrar al bajar de este %. */
export const FLOOD_STOP_PCT = 50;
/** Tope de casillas anegadas por filtración (una galería muy grande se llena hasta aquí). */
export const FLOOD_MAX = 400;
/** Ticks por hora del juego (el sistema de filtraciones corre una vez por hora). */
export const HOUR_TICKS = TICKS_PER_DAY / 24;
export const TAPAR_TICKS = 60;

export const NASA_MAX = 4;
export const NASA_CAP = 3;
export const NASA_TICKS = 80;

export const POZO_MAX_DEPTH = 6;
export const POZO_MAX = 6;
/** Ticks de trabajo por nivel de pozo (a velocidad 100 %). */
export const POZO_TICKS = 400;
/** Radio de los huertos que riega un pozo (los pegados). */
export const POZO_RADIUS = 1;

export const ACEQUIA_MAX = 8;
export const ACEQUIA_TILES = 40;
export const ACEQUIA_TICKS = 50;

/** Crecida: casillas de suelo a esta distancia del río son vega; % de los años con crecida; días que dura; aviso. */
export const VEGA_DIST = 2;
export const CRECIDA_PCT = 50;
export const CRECIDA_DIAS = 4;
export const CRECIDA_AVISO = 3;
/** Una casilla de bancal con limo rinde esta parte más al cosecharla (½: la mitad más; huertos.ts `reap`). */
export const LIMO_NUM = 1;
export const LIMO_DEN = 2;

/**
 * Fase 6b-3: cisterna (pide "Barro cocido"). Capacidad (unidades de agua: un enano bebe DRINK_UNITS por día), casillas
 * de lluvia que junta, cuántas, ticks de obra. Trabajos con números altos (no chocar con otras fases).
 */
export const CISTERNA_CAP = 1200;
export const CISTERNA_AREA = 6;
export const CISTERNAS_MAX = 6;
export const CISTERNA_TICKS = 500;
export const JOB_CISTERNA = 61;
/** Fase 6b-3: desagüe de una galería anegada: ticks de obra, casillas que se secan por hora. */
export const DESAGUE_TICKS = 200;
export const DESAGUE_POR_HORA = 3;
export const JOB_DESAGUE = 62;
/** Fase 6b-3: sin nadie que sepa "Acequia de piedra", una acequia pierde un tramo cada tantos días (se embarra). */
export const EMBARRA_DIAS = 20;

/** Opciones de las cartas. */
export const WET_OPTIONS = ["No picar ahí", "⛏ Picar igual"];
export const FLOOD_OPTIONS = ["🧱 Tapar la grieta", "Dejar que se llene"];
export const WET_CARD_SOURCE = "agua:detras";
export const FLOOD_CARD_SOURCE = "agua:anega";
export const CRECIDA_CARD_SOURCE = "agua:crecida";

/** Qué amenaza a una casilla que se pica (`riesgo`). */
export const enum Riesgo {
  Nada = 0,
  /** Agua viva justo encima. */
  Arriba = 1,
  /** El acuífero al lado, en su nivel. */
  Acuifero = 2,
}

/** Tipos de objeto del agua para la pantalla (de a cuatro en la foto: tipo, x, y, estado). */
export const enum AguaObj {
  Puesto = 1, // estado 0
  Nasa = 2, // estado: 0 por tender, 1 tendida vacía, 2 con peces
  Pozo = 3, // estado: 0 en obra, 1 con agua, 2 seco
  Acequia = 4, // estado: 0 por cavar, 1 con agua, 2 sin agua; +8·dirección de la casilla anterior (1 O, 2 E, 3 N, 4 S)
  Gota = 5, // casilla pendiente de "Detrás hay agua"
  Vega = 6, // vega marcada antes de la crecida
  Limo = 7,
  Grieta = 8, // por donde entra el agua (estado 1 = la tapan)
  // 9, 11 y 12 son del aire (systems/aire.ts, AireObj).
  Cisterna = 10, // estado: 0 en obra, 1 vacía, 2 a medias, 3 llena
  Caida = 13, // primera casilla de una acequia que baja de nivel; estado 1 con agua
  Sumidero = 14, // desagüe de una galería anegada; estado 0 en obra, 1 tragando agua
}

interface Nasa {
  pos: number;
  built: number;
  fish: number;
  /** Fase 6g (G9): vaciadas que le quedan (0 = sin desgaste: partida vieja o sin elaboración) y si es de mimbre. */
  dur?: number;
  mimbre?: number;
}
/** Fase 6g (G9): vaciadas que aguanta una nasa de fibra y una de mimbre; la de mimbre junta dos peces más. */
export const NASA_DUR_FIBRA = 30;
export const NASA_DUR_MIMBRE = 60;
interface Pozo {
  pos: number;
  /** Casilla de agua de abajo. */
  water: number;
  depth: number;
  done: number;
}
interface Acequia {
  tiles: number[];
  built: number[];
  /** Fase 6b-3: días sin nadie que sepa limpiarla (se embarra cada EMBARRA_DIAS). */
  barro?: number;
}
interface Cisterna {
  pos: number;
  built: number;
  agua: number;
  /** Cuántos bebieron de ella el último día (para la tarjeta) y cuántos van hoy. */
  beben: number;
  hoy: number;
}
interface Brecha {
  /** Casilla cavada por donde entra el agua. */
  pos: number;
  /** Casilla de agua de la fuente (encima o al lado). */
  src: number;
  /** BasinKind de la fuente al abrirse. */
  kind: number;
  flooded: number[];
  /** 1 = sigue entrando agua; 0 = paró (llena, tapada o la fuente bajó). */
  active: number;
  tapar: number;
  /** Fase 6b-3: desagüe (0 no, 1 en obra en `drainAt`, 2 tragando agua). */
  drain?: number;
  drainAt?: number;
  /** Horas acumuladas (goteo del acuífero). */
  acc: number;
  card: number;
  /**
   * D4 (caos/sorpresas.ts, 2026-12-25; opcionales, el FORMAT 1 sin ellos carga igual): la brecha que REVIENTA sin la
   * carta "Detrás hay agua" (`reventar`). `ph`: casillas por hora (0 = gotea como el acuífero); `mx`: tope de casillas;
   * `fj`: la fuente es agua que no es cuenca (la crecida sobre la boca): solo se mira que siga siendo agua.
   */
  ph?: number;
  mx?: number;
  fj?: number;
  /** 1: la fuente está en el mismo nivel (la abrió otro sistema, `abrirFiltracion`): cada casilla anegada sale de ella. */
  lv?: number;
}
interface Crecida {
  year: number;
  /** Día (absoluto) en que la vega se cubre; −1 = este año no crece. */
  day: number;
  state: number; // 0 nada, 1 avisada, 2 cubierta
  tiles: number[];
  prev: number[];
  /** D4 (caos/sorpresas.ts; opcional): 1 = este año es la gran crecida (la vega se mide con `granDist`). */
  g?: number;
}

/**
 * D4 (caos/sorpresas.ts, 2026-12-25): la gran crecida y la roca que suda. Sin gancho (o con `granDe` falso), la
 * crecida y la vista son las de siempre.
 */
export interface SorpresasAguaHook {
  /** ¿Es la grande la crecida de este año? (puro: semilla, año y dificultad). */
  granDe(year: number): boolean;
  /** Distancia del río que cubre la grande. */
  granDist(): number;
  /** Abre su carta en lugar de la de siempre (las casillas ya marcadas). */
  granAviso(tiles: readonly number[], dias: number): void;
  /** El agua llegó: antes de cubrir y sacar a la gente de las casillas (para saber quién estaba). */
  granLlega(tiles: readonly number[]): void;
  /** Gotas extra en el mapa del nivel z (la roca que suda). */
  gotas(z: number, add: (i: number) => void): void;
  /** La tarjeta de una casilla que suda (o null). */
  aviso(i: number): string | null;
}

interface SavedBlock {
  v: number;
  nasas: Nasa[];
  pozos: Pozo[];
  acequias: Acequia[];
  brechas: Brecha[];
  crecida: Crecida;
  /** [casilla, día hasta el que tiene limo]. */
  limo: [number, number][];
  ask: [number, number][];
  askCard: number;
  ok: number[];
  firsts: number;
  /** Fase 6b-3 (opcional: el FORMAT 1 sin ellas carga igual). */
  cisternas?: Cisterna[];
}

const FIRST_ACEQUIA = 1;
const FIRST_CISTERNA = 4;
const FIRST_DESAGUE = 8;
const FIRST_CRECIDA = 2;

/** Lo que la tarjeta de una casilla dice del agua (además de la cuenca de agua.ts). */
export interface AguaTileInfo {
  /** Roca o tierra que, picada, deja entrar agua (o solo es orilla). */
  aviso?: { riesgo: "arriba" | "acuifero" | "orilla"; text: string; confirmable: boolean; confirmada: boolean };
  pozo?: { can: boolean; depth: number; days: number; why: string; state?: "obra" | "agua" | "seco"; done?: number; basin?: string; pozal?: string };
  nasa?: { can: boolean; why: string; state?: "obra" | "puesta"; fish?: number; tramo?: string };
  acequia?: { state: "obra" | "agua" | "seca"; text: string };
  /** Vega del río (y limo). */
  vega?: string;
  /** Filtración en curso por esta casilla. */
  grieta?: { text: string; tapar: boolean };
  /** Fase 6b-3: agua de una filtración que se puede desaguar (o que se está desaguando). */
  desague?: { can: boolean; text: string };
  /** Fase 6b-3: cisterna de la casilla (o si se puede hacer una y por qué no). */
  cisterna?: { state?: "obra" | "agua"; pct?: number; beben?: number; text: string; can?: boolean };
  /** ¿Se puede trazar una acequia desde aquí? (orilla, con el saber) */
  canalDesde?: boolean;
  /** Fase 6b-3: lo que dice el aire de la casilla (humo del cuarto, chimenea; systems/aire.ts, lo pone el worker). */
  aire?: AireTileInfo;
}

// ------------------------------------------------------------------ módulo

export class AguaObras {
  /** Fase 6g (G7): el pozal de cada pozo (elaboración). Sin pozal que sirva, el pozo no da de beber. */
  pozalHook: { sirve(pos: number): boolean; texto(pos: number): string; nivel?(pos: number): number } | null = null;
  /** Fase 6g (G9): el desgaste de la nasa (elaboración): remendar con un rollo de cuerda, de qué se teje, su tramo. */
  nasaHook: { remendar(): boolean; sabe(): boolean; mimbre(): boolean; texto(tramo: number, mimbre: boolean): string } | null = null;
  nasas: Nasa[] = [];
  pozos: Pozo[] = [];
  acequias: Acequia[] = [];
  cisternas: Cisterna[] = [];
  brechas: Brecha[] = [];
  crecida: Crecida = { year: -1, day: -1, state: 0, tiles: [], prev: [] };
  limoUntil = new Map<number, number>();
  /** Casillas que esperan "Detrás hay agua" ([casilla, marca]) y la carta. */
  ask: [number, number][] = [];
  askCard = -1;
  /** Casillas que el jugador confirmó picar aunque haya agua detrás. */
  ok = new Set<number>();
  firsts = 0;
  /** Sube cuando cambia algo que ve la pantalla o el beber (Agua.liveComponents lo usa en su caché). */
  version = 0;
  /** Fase 10, tramo 10d (src/core/fuerza): ¿hay una compuerta cerrada en esta casilla de acequia? Null sin compuertas. */
  compuertaHook: ((t: number) => boolean) | null = null;
  /** D4 (caos/sorpresas.ts): la gran crecida y la roca que suda. Null: lo de siempre. */
  sorpresasHook: SorpresasAguaHook | null = null;
  /** Casilla de acequia con agua → cuenca (derivado). */
  private wet = new Map<number, number>();
  private wetKey = "";

  constructor(private readonly sim: Sim, private readonly st: SystemsState, private readonly aq: Agua) {}

  private get m(): GameMap {
    return this.sim.map;
  }

  // ---------------------------------------------------------------- filtraciones: aviso

  /** ¿Qué pasa si se pica la casilla i? (agua viva encima, o el acuífero al lado en su nivel) */
  riesgo(i: number): Riesgo {
    const m = this.m;
    const plane = m.w * m.h;
    const aq = this.aq;
    if (i >= plane && m.tiles[i - plane] === Tile.Water) {
      const b = aq.basinAt(i - plane);
      if (b < 0 || !aq.dry[b]) return Riesgo.Arriba;
    }
    const x = i % m.w;
    const y = Math.floor((i % plane) / m.w);
    const nb = [x > 0 ? i - 1 : -1, x < m.w - 1 ? i + 1 : -1, y > 0 ? i - m.w : -1, y < m.h - 1 ? i + m.w : -1];
    for (const j of nb) {
      if (j < 0 || m.tiles[j] !== Tile.Water) continue;
      const b = aq.basinAt(j);
      if (b >= 0 && aq.kind[b] === BasinKind.Acuifero) return Riesgo.Acuifero;
    }
    return Riesgo.Nada;
  }

  /** La fuente de agua de una casilla con riesgo (encima o el acuífero vecino), o −1. */
  private fuente(i: number): number {
    const m = this.m;
    const plane = m.w * m.h;
    if (i >= plane && m.tiles[i - plane] === Tile.Water) return i - plane;
    const x = i % m.w;
    const y = Math.floor((i % plane) / m.w);
    for (const j of [x > 0 ? i - 1 : -1, x < m.w - 1 ? i + 1 : -1, y > 0 ? i - m.w : -1, y < m.h - 1 ? i + m.w : -1]) {
      if (j < 0 || m.tiles[j] !== Tile.Water) continue;
      const b = this.aq.basinAt(j);
      if (b >= 0 && this.aq.kind[b] === BasinKind.Acuifero) return j;
    }
    return -1;
  }

  /**
   * Después de una orden "designate" (sim.ts ya marcó): las casillas marcadas con agua detrás que nadie confirmó
   * se desmarcan y esperan la carta "Detrás hay agua". Con `wet` (confirmar), se marcan y quedan confirmadas.
   */
  onDesignate(c: Extract<Command, { type: "designate" }>): void {
    const m = this.m;
    const z = c.z;
    if (!Number.isInteger(z) || z < 0 || z >= m.d) return;
    const plane = m.w * m.h;
    const y0 = Math.max(0, Math.min(c.y0, c.y1)), y1 = Math.min(m.h - 1, Math.max(c.y0, c.y1));
    const x0 = Math.max(0, Math.min(c.x0, c.x1)), x1 = Math.min(m.w - 1, Math.max(c.x0, c.x1));
    if (c.mark === Mark.None) {
      // Desmarcar también quita lo que esperaba la carta.
      const before = this.ask.length;
      this.ask = this.ask.filter(([i]) => !(m.zOf(i) === z && m.xOf(i) >= x0 && m.xOf(i) <= x1 && m.yOf(i) >= y0 && m.yOf(i) <= y1));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.ok.delete(m.idx(x, y, z));
      if (before !== this.ask.length) {
        this.version++;
        if (this.ask.length === 0) this.closeAskCard();
      }
      return;
    }
    const fresh: [number, number][] = [];
    const check = (i: number) => {
      const mk = m.marks[i];
      if (mk === Mark.None || this.ok.has(i) || this.riesgo(i) === Riesgo.Nada) return;
      if (c.wet) {
        this.ok.add(i);
        return;
      }
      m.clearMark(i);
      if (!this.ask.some(([k]) => k === i)) fresh.push([i, mk]);
    };
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = m.idx(x, y, z);
        check(i);
        // La escalera nueva marca también la casilla de abajo (sim.designate, REV3-10).
        if (c.mark === Mark.Stair && i + plane < m.size) check(i + plane);
      }
    if (fresh.length === 0) return;
    this.ask.push(...fresh);
    this.version++;
    this.askCardUpdate();
  }

  /** Abre (o pone al día) la carta "Detrás hay agua" con las casillas que esperan. */
  private askCardUpdate(): void {
    const sim = this.sim;
    const n = this.ask.length;
    const first = this.ask[0][0];
    const r = this.riesgo(first);
    const src = this.fuente(first);
    const b = src >= 0 ? this.aq.basinAt(src) : -1;
    const name = b >= 0 ? this.aq.nombre(b) : "agua";
    const what =
      r === Riesgo.Acuifero
        ? `Al lado está ${name}: la roca rezuma. Si se pica, el agua gotea sin parar, unas casillas por día, hasta que alguien tape la grieta.`
        : `Encima está ${name}. Si se pica, el agua baja por el hueco y anega la galería, unas casillas por hora, hasta llenarla${b >= 0 && (this.aq.kind[b] === BasinKind.Rio || this.aq.kind[b] === BasinKind.Acuifero) ? "" : " o hasta que la cuenca baje a la mitad"}.`;
    const text = `${n === 1 ? "Una casilla marcada para picar tiene" : `${n} casillas marcadas para picar tienen`} agua detrás (con una gota en el mapa). ${what} Por ahora no se marcaron.`;
    const card = this.askCard >= 0 ? sim.cards.find((c) => c.id === this.askCard) : undefined;
    if (card) {
      card.text = text;
      return;
    }
    this.askCard = sim.addCard({
      title: "Detrás hay agua",
      text,
      options: WET_OPTIONS.slice(),
      auto: 0,
      gravity: "amenaza",
      cause: r === Riesgo.Acuifero ? "La roca de ese nivel está empapada: es el acuífero, que no se acaba." : "El agua siempre busca bajar: lo que se cava debajo de una charca, un río o una bolsa se llena.",
      source: WET_CARD_SOURCE,
      lugar: first,
    });
  }

  private closeAskCard(): void {
    if (this.askCard < 0) return;
    const id = this.askCard;
    this.askCard = -1;
    this.sim.cards = this.sim.cards.filter((c) => c.id !== id);
  }

  /** Confirma picar la casilla i aunque tenga agua detrás (y la marca). */
  confirmar(i: number, mark: number = Mark.Dig): void {
    const m = this.m;
    if (i < 0 || i >= m.size) return;
    this.ok.add(i);
    this.ask = this.ask.filter(([k]) => k !== i);
    if (m.marks[i] === Mark.None && TILE_INFO[m.tiles[i]].digTime > 0) m.setMark(i, mark === Mark.Stair ? Mark.Stair : Mark.Dig);
    this.version++;
  }

  onChoose(card: number, option: number): boolean {
    if (card === this.askCard) {
      this.askCard = -1;
      const list = this.ask;
      this.ask = [];
      if (option === 1) {
        for (const [i, mk] of list) this.confirmar(i, mk);
        this.sim.say(`Marcadas ${list.length === 1 ? "la casilla" : `las ${list.length} casillas`} con agua detrás: al picarlas, el agua entrará.`);
      } else this.sim.say("No se picará donde hay agua detrás.");
      this.version++;
      return true;
    }
    const br = this.brechas.find((b) => b.card === card);
    if (br) {
      br.card = -1;
      if (option === 0) this.tapar(br);
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- filtraciones: el agua entra

  /** Se cavó la casilla i (digHook): si se confirmó y tiene agua detrás, empieza la filtración. */
  dug(i: number): void {
    if (!this.ok.has(i)) return;
    this.ok.delete(i);
    const r = this.riesgo(i);
    if (r === Riesgo.Nada) return;
    const src = this.fuente(i);
    const b = src >= 0 ? this.aq.basinAt(src) : -1;
    if (b < 0) return;
    const br: Brecha = { pos: i, src, kind: this.aq.kind[b], flooded: [], active: 1, tapar: 0, acc: 0, card: -1 };
    this.brechas.push(br);
    const sim = this.sim;
    const name = this.aq.nombre(b);
    const slow = br.kind === BasinKind.Acuifero;
    const endless = br.kind === BasinKind.Rio || slow;
    br.card = sim.addCard({
      title: slow ? "El acuífero gotea en la galería" : "La galería se anega",
      text:
        (slow
          ? `Se picó la roca junto a ${name} y el agua empezó a gotear: unas casillas por día, sin parar. `
          : `Se picó debajo de ${name} y el agua baja por el hueco: llenará la galería de su nivel, unas casillas por hora${endless ? ", sin acabarse" : ", hasta que la cuenca quede a la mitad"}. `) +
        `"Tapar la grieta": echan piedra y barro en el borde del agua hasta cerrarle el paso; lo que ya se anegó queda con agua (se bebe de ella). Sin respuesta, la tapan.`,
      options: FLOOD_OPTIONS.slice(),
      auto: 0,
      gravity: "amenaza",
      cause: `Se confirmó picar con agua detrás (la carta "Detrás hay agua"): ${slow ? "el acuífero no se acaba" : "el agua siempre busca bajar"}.`,
      source: FLOOD_CARD_SOURCE,
      lugar: i,
    });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "agua:anega", x: `Picaron la roca debajo de ${name} y el agua entró en la galería del nivel −${this.m.zOf(i)}.` });
    this.version++;
    // La primera casilla en llenarse es la grieta misma.
    this.flood(br, 1);
  }

  /**
   * D4 (caos/sorpresas.ts, 2026-12-25), el mecanismo común del agua que sorprende: abre una brecha en `pos` desde la
   * casilla de agua `src` SIN la carta "Detrás hay agua" (la roca que suda y revienta, la gran crecida que baja por la
   * boca; sirve para cualquier agua que reviente, como una caverna que se anega). La brecha es la de siempre (sale la
   * gente, "Tapar la grieta", desagüe), con su carta y su "¿Por qué?" dados. `porHora` 0 = gotea como el acuífero.
   * Hermana de `abrirFiltracion` (la caverna del mirador): esta además abre la pared sólida, fija ritmo y tope.
   * `fija`: la fuente no es una cuenca (agua de la crecida): solo cuenta que siga siendo agua. Null si no hay cómo.
   */
  reventar(
    pos: number,
    src: number,
    o: { porHora: number; max: number; fija?: boolean; titulo: string; texto: string; causa: string; porque?: string[]; personId?: number; gravity?: "mala" | "amenaza" },
  ): Brecha | null {
    const m = this.m;
    if (pos < 0 || pos >= m.size || src < 0 || src >= m.size || m.tiles[src] !== Tile.Water) return null;
    if (this.brechaEn(pos)) return null;
    const b = this.aq.basinAt(src);
    if (!o.fija && b < 0) return null;
    if (TILE_INFO[m.tiles[pos]].solid) m.setTile(pos, Tile.Open);
    const br: Brecha = { pos, src, kind: o.fija || b < 0 ? BasinKind.Charca : this.aq.kind[b], flooded: [], active: 1, tapar: 0, acc: 0, card: -1, ph: Math.max(0, o.porHora | 0), mx: Math.max(1, o.max | 0) };
    if (o.fija) br.fj = 1;
    if (!br.ph) br.kind = BasinKind.Acuifero; // gotea
    this.brechas.push(br);
    br.card = this.sim.addCard({
      title: o.titulo,
      text: o.texto,
      options: FLOOD_OPTIONS.slice(),
      auto: 0,
      gravity: o.gravity ?? "amenaza",
      cause: o.causa,
      ...(o.porque ? { porque: o.porque } : {}),
      ...(o.personId !== undefined ? { personId: o.personId } : {}),
      source: FLOOD_CARD_SOURCE,
      lugar: pos,
    });
    this.version++;
    this.flood(br, 1);
    return br;
  }

  /**
   * Una filtración que abre otro sistema (autonomía, tramo 8: la caverna que abrió un mirador en Desquiciado, ver
   * systems/ocurrencias.ts): el agua de la cuenca de `src` entra por la casilla abierta `pos` y avanza como la de una
   * grieta confirmada (por horas, con "Tapar la grieta"; sin respuesta, la tapan). La fuente puede estar en el mismo
   * nivel: cada casilla anegada sale de ella, así una charca deja de entrar al quedar a la mitad. La carta (título,
   * texto, causa y "¿Por qué?") la da quien la abre; la crónica también. Devuelve la carta, o −1 si no hay agua que entre.
   */
  abrirFiltracion(pos: number, src: number, carta: { title: string; text: string; cause: string; porque?: string[]; source: string; personId?: number }): number {
    const m = this.m;
    if (pos < 0 || pos >= m.size || src < 0 || src >= m.size || m.tiles[src] !== Tile.Water || m.tiles[pos] !== Tile.Open) return -1;
    const b = this.aq.basinAt(src);
    if (b < 0 || this.aq.dry[b]) return -1;
    const br: Brecha = { pos, src, kind: this.aq.kind[b], flooded: [], active: 1, tapar: 0, acc: 0, card: -1, lv: 1 };
    this.brechas.push(br);
    br.card = this.sim.addCard({ ...carta, options: FLOOD_OPTIONS.slice(), auto: 0, gravity: "amenaza", lugar: pos });
    this.version++;
    this.flood(br, 1);
    return br.card;
  }

  /** Una vez por hora: el agua de cada filtración avanza. */
  hora(): void {
    if (this.brechas.length === 0) return;
    let any = false;
    for (const br of this.brechas) {
      if (br.drain === 2) {
        this.drenar(br);
        continue;
      }
      if (!br.active) continue;
      if (br.kind === BasinKind.Acuifero && !br.ph) {
        br.acc++;
        if (br.acc < AQUIFER_DRIP_HOURS) continue;
        br.acc = 0;
        this.flood(br, 1);
      } else this.flood(br, br.ph !== undefined ? br.ph : br.kind === BasinKind.Rio ? FLOOD_RIVER_PER_HOUR : FLOOD_BASIN_PER_HOUR);
      any = true;
    }
    if (any) this.version++;
    // Lo terminado y sin trabajo pendiente se olvida, salvo que quede agua anegada (fase 6b-3: se puede desaguar).
    const m = this.m;
    this.brechas = this.brechas.filter(
      (b) => b.drain !== 3 && (b.active || b.tapar || b.drain === 1 || b.drain === 2 || this.sim.cards.some((c) => c.id === b.card) || (b.drain !== 3 && (m.tiles[b.pos] === Tile.Water || b.flooded.some((t) => m.tiles[t] === Tile.Water)))),
    );
  }

  /** Llena hasta n casillas de la galería de la filtración (de la grieta hacia afuera). */
  private flood(br: Brecha, n: number): void {
    const m = this.m;
    const aq = this.aq;
    for (let k = 0; k < n && br.active; k++) {
      // La fuente: ¿sigue siendo agua con agua? (una cuenca que baja a la mitad deja de entrar)
      if (m.tiles[br.src] !== Tile.Water) return this.stop(br, "La fuente se cerró: ya no entra agua.");
      if (br.fj) {
        const t = this.nextFlood(br);
        if (t < 0 || br.flooded.length >= (br.mx ?? FLOOD_MAX)) return this.stop(br, br.flooded.length > 0 ? `El agua cubrió ${br.flooded.length} casillas y se quedó quieta.` : "");
        m.setTile(t, Tile.Water);
        br.flooded.push(t);
        this.sacar(t);
        continue;
      }
      const b = aq.basinAt(br.src);
      if (b < 0 || aq.dry[b]) return this.stop(br, "La fuente se secó: ya no entra agua.");
      const finite = aq.kind[b] !== BasinKind.Rio && aq.kind[b] !== BasinKind.Acuifero;
      if (finite && aq.level[b] * 100 < aq.cap[b] * FLOOD_STOP_PCT) return this.stop(br, `${cap0(aq.nombre(b))} bajó a la mitad: el agua dejó de entrar.`);
      const t = this.nextFlood(br);
      if (t < 0) return this.stop(br, br.flooded.length > 0 ? `El agua llenó lo que podía de la galería (${br.flooded.length} casillas) y se quedó quieta.` : "");
      if (br.flooded.length >= (br.mx ?? FLOOD_MAX)) return this.stop(br, `El agua cubrió ${br.flooded.length} casillas y se quedó quieta.`);
      if (finite && (br.lv || m.zOf(t) !== m.zOf(br.src))) aq.level[b] = Math.max(0, aq.level[b] - WATER_UNITS);
      m.setTile(t, Tile.Water);
      br.flooded.push(t);
      this.sacar(t);
    }
    if (br.tapar) this.taparJob(br);
  }

  /** La próxima casilla que se anega: suelo libre del nivel pegado al agua de la filtración (desde la grieta). */
  private nextFlood(br: Brecha): number {
    const m = this.m;
    if (m.tiles[br.pos] !== Tile.Water) return m.tiles[br.pos] === Tile.Open ? br.pos : -1;
    // BFS por el agua de la filtración, desde la grieta: el primer suelo libre vecino.
    const seen = new Set<number>([br.pos]);
    const q = [br.pos];
    const mine = new Set(br.flooded);
    for (let h = 0; h < q.length; h++) {
      const i = q[h];
      for (const j of this.nb4(i)) {
        if (seen.has(j)) continue;
        seen.add(j);
        if (m.tiles[j] === Tile.Water && mine.has(j)) q.push(j);
        else if (m.tiles[j] === Tile.Open && m.marks[j] === Mark.None) return j;
      }
    }
    return -1;
  }

  private nb4(i: number): number[] {
    const m = this.m;
    const plane = m.w * m.h;
    const x = i % m.w;
    const y = Math.floor((i % plane) / m.w);
    return [x > 0 ? i - 1 : -1, x < m.w - 1 ? i + 1 : -1, y > 0 ? i - m.w : -1, y < m.h - 1 ? i + m.w : -1].filter((j) => j >= 0);
  }

  private stop(br: Brecha, why: string): void {
    if (!br.active) return;
    br.active = 0;
    br.tapar = 0;
    if (why) this.sim.say(why);
    this.version++;
  }

  /** Sale del agua quien quedó en la casilla t (a la casilla seca más cercana del nivel). */
  private sacar(t: number | number[]): void {
    const sim = this.sim;
    const ag = sim.agents;
    const one = typeof t === "number";
    const set = one ? null : new Set(t);
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] === Tier.Free || ag.activity[a] === Activity.Dead) continue;
      const p = ag.pos[a];
      if (one ? p !== t : !set!.has(p)) continue;
      const spot = this.seco(p);
      releaseJob(sim, this.st, a);
      this.st.extra.clearPath(a);
      if (spot >= 0) ag.pos[a] = spot;
      if (ag.activity[a] === Activity.Walking || ag.activity[a] === Activity.Working) ag.activity[a] = Activity.Idle;
    }
  }

  /** La casilla caminable más cercana a t en su nivel, cruzando agua (o −1). */
  private seco(t: number): number {
    const m = this.m;
    const seen = new Set<number>([t]);
    const q = [t];
    for (let h = 0; h < q.length && h < 2000; h++) {
      for (const j of this.nb4(q[h])) {
        if (seen.has(j)) continue;
        seen.add(j);
        if (m.walkable(j)) return j;
        if (m.tiles[j] === Tile.Water) q.push(j);
      }
    }
    return -1;
  }

  /** "Tapar la grieta": echan piedra y barro en el borde del agua, una casilla por trabajo, hasta cerrarle el paso. */
  tapar(br: Brecha): void {
    if (!br.active) return;
    br.tapar = 1;
    this.sim.say("Van a tapar la grieta: echan piedra y barro en el borde del agua.");
    this.taparJob(br);
    this.version++;
  }

  /** El borde del agua de la filtración donde se tapa: la casilla anegada más cerca de la grieta con suelo seco al lado. */
  private taparTarget(br: Brecha): number {
    const m = this.m;
    const order = [br.pos, ...br.flooded.filter((t) => t !== br.pos)];
    for (const t of order) if (m.tiles[t] === Tile.Water && this.nb4(t).some((j) => m.walkable(j))) return t;
    return -1;
  }

  private taparJob(br: Brecha): void {
    const jobs = this.st.jobs;
    for (const t of br.flooded.concat(br.pos)) {
      const id = jobs.jobAt[t];
      if (id >= 0 && jobs.kind[id] === JOB_TAPAR) return; // ya hay uno
    }
    const t = this.taparTarget(br);
    if (t >= 0 && jobs.jobAt[t] < 0) jobs.create(t, JOB_TAPAR);
  }

  /** Terminó un trabajo de tapar en la casilla t. */
  completeTapar(t: number, a: number): void {
    const sim = this.sim;
    const m = this.m;
    const br = this.brechas.find((b) => b.pos === t || b.flooded.includes(t));
    if (!br || m.tiles[t] !== Tile.Water) return;
    m.setTile(t, Tile.Rock);
    if (sim.stock.stone > 0) sim.stock.stone--;
    br.flooded = br.flooded.filter((k) => k !== t);
    // ¿Quedó cerrado? Si el agua de la grieta ya no toca suelo libre, el paso está tapado.
    if (t === br.pos || this.nextFlood(br) < 0) {
      br.active = 0;
      br.tapar = 0;
      sim.say("Taparon la grieta: el agua ya no avanza. Lo anegado queda con agua.");
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: sim.agents.nameId[a], s: "agua:tapada", x: `${sim.names[sim.agents.nameId[a]] ?? "Alguien"} cerró con piedra y barro la grieta por donde entraba el agua.` });
    } else this.taparJob(br);
    this.version++;
  }

  // ---------------------------------------------------------------- fase 6b-3: desagüe

  /** La filtración que dejó agua en la casilla i (activa o no), o undefined. */
  brechaEn(i: number): Brecha | undefined {
    return this.brechas.find((b) => b.pos === i || b.flooded.includes(i));
  }

  /** Dónde se cava el desagüe: el suelo seco pegado al agua de la filtración, desde la grieta (o −1). */
  private desagueTarget(br: Brecha): number {
    const m = this.m;
    const order = [br.pos, ...br.flooded.filter((t) => t !== br.pos)];
    for (const t of order) {
      if (m.tiles[t] !== Tile.Water) continue;
      for (const j of this.nb4(t)) if (m.tiles[j] === Tile.Open && m.marks[j] === Mark.None) return j;
    }
    return -1;
  }

  /** "🕳 Cavar un desagüe": un sumidero en el borde del agua; hecho, el agua se va unas casillas por hora. */
  desaguar(br: Brecha): void {
    const sim = this.sim;
    if (br.drain) return;
    const t = this.desagueTarget(br);
    if (t < 0) return sim.say("No hay suelo seco junto al agua para cavar un desagüe.");
    br.drain = 1;
    br.drainAt = t;
    if (this.st.jobs.jobAt[t] < 0) this.st.jobs.create(t, JOB_DESAGUE);
    sim.say("Van a cavar un desagüe: un sumidero en el borde del agua que se la trague.");
    this.version++;
  }

  completeDesague(t: number, a: number): void {
    const sim = this.sim;
    const br = this.brechas.find((b) => b.drain === 1 && b.drainAt === t);
    if (!br) return;
    br.drain = 2;
    br.active = 0;
    br.tapar = 0;
    for (const k of br.flooded.concat(br.pos)) {
      const id = this.st.jobs.jobAt[k];
      if (id >= 0 && this.st.jobs.kind[id] === JOB_TAPAR) cancelJob(sim, this.st, id);
    }
    sim.say(`${(sim.names[sim.agents.nameId[a]] ?? "Alguien").split(" ")[0]} abrió el desagüe: el agua se va, unas casillas por hora.`);
    this.version++;
  }

  /** Una hora de desagüe: el agua de la filtración se va (lo último que entró, primero). */
  private drenar(br: Brecha): void {
    const m = this.m;
    let n = 0;
    while (n < DESAGUE_POR_HORA && br.flooded.length) {
      const t = br.flooded.pop()!;
      if (m.tiles[t] !== Tile.Water) continue;
      m.setTile(t, Tile.Open);
      n++;
    }
    if (n === 0 || br.flooded.length === 0) {
      if (m.tiles[br.pos] === Tile.Water) m.setTile(br.pos, Tile.Open);
      br.drain = 3;
      const sim = this.sim;
      sim.say(`El desagüe se tragó el agua: la galería del nivel −${m.zOf(br.pos)} volvió a secarse.`);
      if (!(this.firsts & FIRST_DESAGUE)) {
        this.firsts |= FIRST_DESAGUE;
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "agua:desague", x: `Abrieron un desagüe y la galería del nivel −${m.zOf(br.pos)} volvió a secarse.` });
      }
    }
    this.version++;
  }

  // ---------------------------------------------------------------- nasa

  /** "" si se puede tender una nasa en la casilla de agua i; si no, por qué. */
  nasaWhyNot(i: number): string {
    const m = this.m;
    const aq = this.aq;
    if (m.tiles[i] !== Tile.Water) return "Solo en el agua.";
    if (this.sim.saber && !this.sim.saber.has("trenzado")) return "Nadie sabe trenzar una nasa: hace falta «Cuerda trenzada».";
    const b = aq.basinAt(i);
    if (b < 0 || aq.fishMax[b] <= 0) return "Aquí no hay peces para una nasa.";
    if (aq.dry[b]) return "Está seca.";
    if (!this.nb4(i).some((j) => m.walkable(j))) return "Hace falta orilla para tenderla y vaciarla.";
    if (aq.posts.includes(i)) return "Ya es un puesto de pesca.";
    if (this.nasas.length >= NASA_MAX) return `Ya hay ${NASA_MAX} nasas.`;
    return "";
  }

  setNasa(i: number, on: boolean): void {
    const sim = this.sim;
    const k = this.nasas.findIndex((n) => n.pos === i);
    if (!on) {
      if (k < 0) return;
      this.nasas.splice(k, 1);
      const id = this.st.jobs.jobAt[i];
      if (id >= 0 && this.st.jobs.kind[id] === JOB_NASA) cancelJob(sim, this.st, id);
      this.version++;
      sim.say("Se levantó la nasa.");
      return;
    }
    if (k >= 0) return;
    const why = this.nasaWhyNot(i);
    if (why) {
      sim.say(`No se puede tender una nasa ahí: ${why.toLowerCase()}`);
      return;
    }
    this.nasas.push({ pos: i, built: 0, fish: 0 });
    if (this.st.jobs.jobAt[i] < 0) this.st.jobs.create(i, JOB_NASA);
    this.version++;
    sim.say("Van a tender una nasa: pescará sola, y alguien irá a vaciarla.");
  }

  completeNasa(t: number, a: number): void {
    const sim = this.sim;
    const n = this.nasas.find((k) => k.pos === t);
    if (!n) return;
    const who = sim.names[sim.agents.nameId[a]] ?? "Alguien";
    if (!n.built) {
      n.built = 1;
      if (this.nasaHook) {
        n.mimbre = this.nasaHook.mimbre() ? 1 : 0;
        n.dur = n.mimbre ? NASA_DUR_MIMBRE : NASA_DUR_FIBRA;
      }
      sim.say(`${who.split(" ")[0]} tendió la nasa: pesca sola, un pez por día mientras la cuenca tenga peces de sobra.`);
      vistaOf(sim)?.usar("trenzado", a, t);
    } else if (n.fish > 0) {
      const food = n.fish * FISH_FOOD;
      sim.stock.food += food;
      this.aq.fishStock += food;
      n.fish = 0;
      sim.people?.addThought(sim.agents.nameId[a], "termino_trabajo");
      if (this.nasaHook && n.dur) this.gastarNasa(n, who.split(" ")[0]);
    }
    this.version++;
  }

  /** Fase 6g (G9): una vaciada gasta la nasa; gastada se remienda con un rollo de cuerda; rota se deshace. */
  private gastarNasa(n: Nasa, who: string): void {
    const sim = this.sim;
    const max = n.mimbre ? NASA_DUR_MIMBRE : NASA_DUR_FIBRA;
    n.dur = Math.max(0, (n.dur ?? max) - 1);
    if (n.dur * 4 <= max && this.nasaHook!.remendar()) {
      n.dur = max;
      sim.say(`${who} remendó la nasa con un rollo de cuerda.`);
      return;
    }
    if (n.dur === Math.floor(max / 4)) sim.say(`La nasa está por romperse: ${this.nasaHook!.sabe() ? "la remiendan al vaciarla, si hay cuerda." : "nadie sabe remendarla."}`);
    if (n.dur === 0) {
      this.nasas.splice(this.nasas.indexOf(n), 1);
      sim.say("Se deshizo la nasa: quedó un montoncito de fibra en la orilla.");
    }
  }

  private nasaDay(cold: boolean): void {
    const aq = this.aq;
    const m = this.m;
    const sim = this.sim;
    const jobs = this.st.jobs;
    const alive = sim.agents.livingDetailed();
    const hungry = alive > 0 && sim.stock.food < alive * 5;
    for (const n of this.nasas) {
      if (!n.built || m.tiles[n.pos] !== Tile.Water) continue;
      const b = aq.basinAt(n.pos);
      if (b >= 0 && !aq.dry[b] && !(cold && aq.zOf[b] === 0) && aq.fish[b] * 2 > aq.fishMax[b] && n.fish < NASA_CAP + (n.mimbre ? 2 : 0)) {
        aq.fish[b]--;
        n.fish++;
        this.version++;
      }
      if ((n.fish >= 2 || (n.fish > 0 && hungry)) && jobs.jobAt[n.pos] < 0) jobs.create(n.pos, JOB_NASA);
    }
  }

  // ---------------------------------------------------------------- pozo

  /** Si se cavara un pozo en la casilla i: a cuántos niveles está el agua, cuánto lleva y si se puede (o por qué no). */
  pozoAt(i: number): { can: boolean; depth: number; water: number; why: string } {
    const m = this.m;
    const plane = m.w * m.h;
    const no = (why: string, depth = 0) => ({ can: false, depth, water: -1, why });
    if (m.tiles[i] !== Tile.Open || m.marks[i] !== Mark.None) return no("Va sobre suelo libre.");
    let depth = 0;
    let water = -1;
    for (let j = i + plane; j < m.size && depth < POZO_MAX_DEPTH; j += plane) {
      depth++;
      const t = m.tiles[j];
      if (t === Tile.Water) {
        water = j;
        break;
      }
      if (TILE_INFO[t].solid && TILE_INFO[t].digTime <= 0) return no("Abajo hay algo que no se cava.");
    }
    if (water < 0) return no(`No hay agua debajo a ${POZO_MAX_DEPTH} niveles o menos.`);
    const b = this.aq.basinAt(water);
    if (b >= 0 && this.aq.dry[b]) return { can: false, depth, water, why: `Abajo, a ${depth} ${depth === 1 ? "nivel" : "niveles"}, ${this.aq.nombre(b)} está seca.` };
    if (this.sim.saber && !this.sim.saber.has("galeria")) return { can: false, depth, water, why: "Nadie sabe apuntalar un pozo: hace falta «Galería apuntalada»." };
    if (this.pozos.length >= POZO_MAX) return { can: false, depth, water, why: `Ya hay ${POZO_MAX} pozos.` };
    if (this.pozos.some((p) => Math.abs(m.xOf(p.pos) - m.xOf(i)) <= 1 && Math.abs(m.yOf(p.pos) - m.yOf(i)) <= 1 && m.zOf(p.pos) === m.zOf(i))) return { can: false, depth, water, why: "Hay otro pozo al lado." };
    return { can: true, depth, water, why: "" };
  }

  setPozo(i: number, on: boolean): void {
    const sim = this.sim;
    const k = this.pozos.findIndex((p) => p.pos === i);
    if (!on) {
      if (k < 0) return;
      const id = this.st.jobs.jobAt[i];
      if (id >= 0 && this.st.jobs.kind[id] === JOB_POZO) cancelJob(sim, this.st, id);
      this.pozos.splice(k, 1);
      this.version++;
      sim.say("Se dejó el pozo.");
      return;
    }
    if (k >= 0) return;
    const p = this.pozoAt(i);
    if (!p.can) {
      sim.say(`No se puede cavar un pozo ahí: ${p.why.toLowerCase()}`);
      return;
    }
    this.pozos.push({ pos: i, water: p.water, depth: p.depth, done: 0 });
    if (this.st.jobs.jobAt[i] < 0) this.st.jobs.create(i, JOB_POZO);
    this.version++;
    sim.say(`Empiezan un pozo: ${p.depth} ${p.depth === 1 ? "nivel" : "niveles"} hasta el agua.`);
  }

  completePozo(t: number, a: number): void {
    const sim = this.sim;
    const p = this.pozos.find((k) => k.pos === t);
    if (!p || p.done >= p.depth) return;
    p.done++;
    if (p.done < p.depth) {
      if (this.st.jobs.jobAt[t] < 0) this.st.jobs.create(t, JOB_POZO);
    } else {
      const b = this.pozoBasin(p);
      sim.say(`El pozo llegó al agua${b >= 0 ? ` ${deL(this.aq.nombre(b))}` : ""}: se bebe de él y riega los huertos pegados.`);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: sim.agents.nameId[a], s: "agua:pozo", x: `${sim.names[sim.agents.nameId[a]] ?? "Alguien"} terminó un pozo de ${p.depth} ${p.depth === 1 ? "nivel" : "niveles"} y sacó el primer balde.` });
      vistaOf(sim)?.usar("galeria", a, t);
    }
    this.version++;
  }

  /** Cuenca viva de un pozo terminado, o −1 (en obra, seco o sin agua abajo). */
  pozoBasin(p: Pozo): number {
    if (p.done < p.depth || this.m.tiles[p.water] !== Tile.Water || this.m.tiles[p.pos] !== Tile.Open) return -1;
    const b = this.aq.basinAt(p.water);
    return b >= 0 && !this.aq.dry[b] ? b : -1;
  }

  // ---------------------------------------------------------------- acequia

  /** Traza una acequia (en L: primero a lo ancho, después a lo alto) desde la orilla de una cuenca viva. */
  trazar(x0: number, y0: number, x1: number, y1: number, z: number): void {
    const sim = this.sim;
    const m = this.m;
    if (!m.inBounds(x0, y0, z) || !m.inBounds(x1, y1, z)) return;
    if (sim.saber && !sim.saber.has("acequia")) return sim.say("Nadie sabe hacer una acequia: hace falta «Acequia de piedra».");
    if (this.acequias.length >= ACEQUIA_MAX) return sim.say(`Ya hay ${ACEQUIA_MAX} acequias: quita una para trazar otra.`);
    let path: number[] = [];
    const sx = x1 >= x0 ? 1 : -1, sy = y1 >= y0 ? 1 : -1;
    for (let x = x0; x !== x1 + sx; x += sx) path.push(m.idx(x, y0, z));
    for (let y = y0 + sy; y !== y1 + sy; y += sy) path.push(m.idx(x1, y, z));
    if (x0 === x1 && y0 === y1) path = [m.idx(x0, y0, z)];
    // Desde el agua: si empieza lejos y termina en el agua, se da vuelta; el agua del principio no cuenta.
    // Fase 6b-3: también desde debajo del final de otra acequia (grieta) o junto a una escalera que baja desde otra.
    const touches = (i: number) => m.tiles[i] === Tile.Water || this.orilla(i) >= 0 || this.origenAlto(i) >= 0;
    if (!touches(path[0]) && touches(path[path.length - 1])) path.reverse();
    while (path.length && m.tiles[path[0]] === Tile.Water) path.shift();
    if (path.length === 0 || (this.orilla(path[0]) < 0 && this.origenAlto(path[0]) < 0))
      return sim.say("La acequia empieza en la orilla, o debajo del final de otra acequia (o junto a la escalera por donde baja): el agua no sube.");
    const used = new Set(this.acequias.flatMap((c) => c.tiles));
    const ok: number[] = [];
    let why = "";
    for (const i of path) {
      if (m.tiles[i] !== Tile.Open) {
        why = m.tiles[i] === Tile.Water ? "" : TILE_INFO[m.tiles[i]].solid ? "hay roca o tierra sin cavar en el camino" : "hay un huerto, una escalera o una hoguera en el camino";
        break;
      }
      if (used.has(i) || m.marks[i] !== Mark.None) {
        why = "ya hay otra cosa en el camino";
        break;
      }
      ok.push(i);
      if (ok.length >= ACEQUIA_TILES) {
        why = `una acequia llega a ${ACEQUIA_TILES} casillas como mucho`;
        break;
      }
    }
    if (ok.length === 0) return sim.say(`No se puede trazar ahí: ${why || "no hay suelo libre"}.`);
    const c: Acequia = { tiles: ok, built: ok.map(() => 0) };
    this.acequias.push(c);
    for (const i of ok) if (this.st.jobs.jobAt[i] < 0) this.st.jobs.create(i, JOB_ACEQUIA);
    this.version++;
    const o0 = this.orilla(ok[0]);
    const b = o0 >= 0 ? this.aq.basinAt(o0) : -1;
    sim.say(`Acequia trazada desde ${b >= 0 ? this.aq.nombre(b) : o0 < 0 ? "la acequia de arriba" : "el agua"}: ${ok.length} ${ok.length === 1 ? "casilla" : "casillas"} por cavar${why ? ` (se cortó: ${why})` : ""}.`);
  }

  /** Menú 🔨, Demoler: la acequia que pasa por la casilla i (casillas y cuántas ya cavadas), o null. */
  acequiaEn(i: number): { casillas: number; cavadas: number; primera: number } | null {
    const c = this.acequias.find((k) => k.tiles.includes(i));
    if (!c) return null;
    let cav = 0;
    for (const b of c.built) cav += b;
    return { casillas: c.tiles.length, cavadas: cav, primera: c.tiles[0] };
  }

  /** Quita la acequia que pasa por la casilla i. */
  quitarAcequia(i: number): void {
    const k = this.acequias.findIndex((c) => c.tiles.includes(i));
    if (k < 0) return;
    for (const t of this.acequias[k].tiles) {
      const id = this.st.jobs.jobAt[t];
      if (id >= 0 && this.st.jobs.kind[id] === JOB_ACEQUIA) cancelJob(this.sim, this.st, id);
    }
    this.acequias.splice(k, 1);
    this.version++;
    this.sim.say("Se quitó la acequia.");
  }

  /**
   * Fase 6b-3: la casilla de acequia del nivel de arriba que alimenta una acequia que empieza en i, o −1: el final de
   * otra acequia justo encima (baja por una grieta cavada en el suelo) o una acequia junto a una escalera que baja
   * hasta una vecina de i. El agua solo baja.
   */
  origenAlto(i: number): number {
    const m = this.m;
    const plane = m.w * m.h;
    if (i < plane || this.acequias.length === 0) return -1;
    const up = i - plane;
    for (const c of this.acequias) if (c.tiles[c.tiles.length - 1] === up) return up;
    for (const s of this.nb4(i)) {
      if (m.tiles[s] !== Tile.Stair || m.tiles[s - plane] !== Tile.Stair) continue;
      const su = s - plane;
      for (const u of [su, ...this.nb4(su)]) if (this.acequias.some((c) => c.tiles.includes(u))) return u;
    }
    return -1;
  }

  /** Agua viva vecina (4 vecinos del nivel) de la casilla i, o −1. */
  private orilla(i: number): number {
    const m = this.m;
    for (const j of this.nb4(i)) {
      if (m.tiles[j] !== Tile.Water) continue;
      const b = this.aq.basinAt(j);
      if (b >= 0 && !this.aq.dry[b]) return j;
    }
    return -1;
  }

  completeAcequia(t: number, a: number): void {
    const c = this.acequias.find((k) => k.tiles.includes(t));
    if (!c) return;
    c.built[c.tiles.indexOf(t)] = 1;
    this.version++;
    this.refreshWet();
    // La primera vez que el agua llega al final de una acequia: el momento y la crónica.
    if (!(this.firsts & FIRST_ACEQUIA) && c.built.every((v) => v) && this.wet.has(c.tiles[c.tiles.length - 1])) {
      this.firsts |= FIRST_ACEQUIA;
      const sim = this.sim;
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: sim.agents.nameId[a], s: "agua:acequia", x: `Corrió el agua por la primera acequia, ${c.tiles.length} casillas desde la orilla.` });
      vistaOf(sim)?.usar("acequia", a, c.tiles[c.tiles.length - 1]);
    }
  }

  /** Casillas de acequia con agua (hasta la primera sin cavar o cortada), con la cuenca de su orilla. */
  private refreshWet(): void {
    const aq = this.aq;
    const key = `${this.version}|${aq.version}|${this.m.waterSeq}`;
    if (key === this.wetKey) return;
    this.wetKey = key;
    this.wet.clear();
    const m = this.m;
    // Fase 6b-3: una acequia que baja de otra se llena cuando la de arriba lleva agua (vueltas hasta que nada cambie).
    const hecha = new Uint8Array(this.acequias.length);
    for (let avanza = true; avanza; ) {
      avanza = false;
      for (let q = 0; q < this.acequias.length; q++) {
        if (hecha[q]) continue;
        const c = this.acequias[q];
        const o = this.orilla(c.tiles[0]);
        let b = o >= 0 ? aq.basinAt(o) : -1;
        if (o < 0) {
          const u = this.origenAlto(c.tiles[0]);
          if (u >= 0 && !this.wet.has(u)) continue; // espera a la de arriba (o queda seca)
          b = u >= 0 ? this.wet.get(u)! : -1;
        }
        hecha[q] = 1;
        avanza = true;
        if (b < 0) continue;
        for (let k = 0; k < c.tiles.length; k++) {
          const t = c.tiles[k];
          if (!c.built[k] || m.tiles[t] !== Tile.Open) break;
          if (this.compuertaHook?.(t)) break; // fase 10d: la compuerta cerrada corta el agua aquí
          if (!this.wet.has(t)) this.wet.set(t, b);
        }
      }
    }
  }

  // ---------------------------------------------------------------- fase 6b-3: cisterna

  /** "" si se puede hacer una cisterna en la casilla i; si no, por qué. */
  cisternaWhyNot(i: number): string {
    const m = this.m;
    if (i < 0 || i >= m.size) return "Va sobre suelo libre de la superficie.";
    if (m.zOf(i) !== 0) return "Junta la lluvia: va en la superficie, a cielo abierto.";
    if (m.tiles[i] !== Tile.Open || m.marks[i] !== Mark.None) return "Va sobre suelo libre de la superficie.";
    if (this.cisternas.some((c) => c.pos === i) || this.pozos.some((p) => p.pos === i) || this.acequias.some((c) => c.tiles.includes(i))) return "Ya hay otra obra del agua aquí.";
    if (this.sim.saber && !this.sim.saber.has("barro")) return "Nadie sabe cocer el barro de una cisterna: hace falta «Barro cocido».";
    if (this.cisternas.length >= CISTERNAS_MAX) return `Ya hay ${CISTERNAS_MAX} cisternas.`;
    return "";
  }

  setCisterna(i: number, on: boolean): void {
    const sim = this.sim;
    const k = this.cisternas.findIndex((c) => c.pos === i);
    if (!on) return this.quitarCisterna(i);
    if (k >= 0) return;
    const why = this.cisternaWhyNot(i);
    if (why) return sim.say(`No se puede hacer una cisterna ahí: ${why.charAt(0).toLowerCase()}${why.slice(1)}`);
    this.cisternas.push({ pos: i, built: 0, agua: 0, beben: 0, hoy: 0 });
    if (this.st.jobs.jobAt[i] < 0) this.st.jobs.create(i, JOB_CISTERNA);
    this.version++;
    sim.say("Van a cavar una cisterna de barro cocido: juntará la lluvia para beber.");
  }

  /** Menú 🔨, Demoler: la cisterna de la casilla i, o null. */
  cisternaEn(i: number): { hecha: boolean } | null {
    const c = this.cisternas.find((k) => k.pos === i);
    return c ? { hecha: c.built === 1 } : null;
  }

  quitarCisterna(i: number): void {
    const k = this.cisternas.findIndex((c) => c.pos === i);
    if (k < 0) return;
    const id = this.st.jobs.jobAt[i];
    if (id >= 0 && this.st.jobs.kind[id] === JOB_CISTERNA) cancelJob(this.sim, this.st, id);
    this.cisternas.splice(k, 1);
    this.version++;
    this.sim.say("Se quitó la cisterna.");
  }

  completeCisterna(t: number, a: number): void {
    const sim = this.sim;
    const c = this.cisternas.find((k) => k.pos === t);
    if (!c || c.built) return;
    c.built = 1;
    const quien = (sim.names[sim.agents.nameId[a]] ?? "Alguien").split(" ")[0];
    sim.say(`${quien} terminó la cisterna: con la lluvia se llena, y se bebe de ella.`);
    if (!(this.firsts & FIRST_CISTERNA)) {
      this.firsts |= FIRST_CISTERNA;
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: sim.agents.nameId[a], s: "agua:cisterna", x: `${quien} terminó la primera cisterna, de barro cocido, para guardar la lluvia.` });
    }
    sim.people?.addThought(sim.agents.nameId[a], "termino_trabajo");
    this.version++;
  }

  /** Cisternas con agua para beber ([casilla, índice]). */
  cisternaPoints(out: (i: number, k: number) => void): void {
    for (let k = 0; k < this.cisternas.length; k++) {
      const c = this.cisternas[k];
      if (c.built && c.agua >= DRINK_UNITS) out(c.pos, k);
    }
  }

  /** Un enano bebe de la cisterna k (agua.ts, la pasada del día). false si ya no tiene. */
  beberCisterna(k: number): boolean {
    const c = this.cisternas[k];
    if (!c || !c.built || c.agua < DRINK_UNITS) return false;
    c.agua -= DRINK_UNITS;
    c.hoy++;
    if (c.agua < DRINK_UNITS) this.version++;
    return true;
  }

  /** El día de las cisternas: lo que bebieron queda para la tarjeta y la lluvia las llena. */
  private cisternaDay(): void {
    if (this.cisternas.length === 0) return;
    const rain = this.aq.lluviaDia();
    for (const c of this.cisternas) {
      const antes = c.agua;
      c.beben = c.hoy;
      c.hoy = 0;
      if (c.built) c.agua = Math.min(CISTERNA_CAP, c.agua + rain * CISTERNA_AREA);
      if (this.tercio(antes) !== this.tercio(c.agua)) this.version++;
    }
  }

  /** La parte de una cisterna para el dibujo: 1 vacía, 2 a medias, 3 llena. */
  private tercio(agua: number): number {
    return agua < DRINK_UNITS ? 1 : agua * 3 >= CISTERNA_CAP * 2 ? 3 : 2;
  }

  // ---------------------------------------------------------------- lo que leen el beber y los huertos

  /** Puntos de beber además de las orillas: pozos y acequias con agua ([casilla, cuenca]). */
  drinkPoints(out: (i: number, b: number) => void): void {
    this.refreshWet();
    for (const p of this.pozos) {
      const b = this.pozoBasin(p);
      if (b >= 0 && (!this.pozalHook || this.pozalHook.sirve(p.pos))) out(p.pos, b);
    }
    for (const [t, b] of this.wet) out(t, b);
  }

  /** Agua para un huerto en i que no viene de una cuenca cercana: [cuenca, 1 acequia / 2 pozo], o null. */
  farmSource(i: number): [number, number] | null {
    const m = this.m;
    if (this.pozos.length) {
      for (const p of this.pozos) {
        if (m.zOf(p.pos) !== m.zOf(i) || Math.abs(m.xOf(p.pos) - m.xOf(i)) > POZO_RADIUS || Math.abs(m.yOf(p.pos) - m.yOf(i)) > POZO_RADIUS) continue;
        const b = this.pozoBasin(p);
        if (b >= 0) return [b, 2];
      }
    }
    if (this.acequias.length === 0) return null;
    this.refreshWet();
    if (this.wet.size === 0) return null;
    const R = FARM_WATER_RADIUS;
    const x = m.xOf(i), y = m.yOf(i), z = m.zOf(i);
    for (let yy = Math.max(0, y - R); yy <= Math.min(m.h - 1, y + R); yy++)
      for (let xx = Math.max(0, x - R); xx <= Math.min(m.w - 1, x + R); xx++) {
        const b = this.wet.get(m.idx(xx, yy, z));
        if (b !== undefined && !this.aq.dry[b]) return [b, 1];
      }
    return null;
  }

  /**
   * CIE6-06: las casillas del nivel z que riegan las obras del agua (la misma regla que `farmSource`: a
   * FARM_WATER_RADIUS de una casilla de acequia con agua, o a POZO_RADIUS de un pozo terminado con agua), marcadas con
   * 1 en `out` (w·h). Para la lente 🌱, que las suma a lo que riega el agua de las casillas. No cambia nada.
   */
  markFarmSources(z: number, out: Uint8Array): void {
    const m = this.m;
    const mark = (cx: number, cy: number, r: number) => {
      for (let yy = Math.max(0, cy - r); yy <= Math.min(m.h - 1, cy + r); yy++)
        for (let xx = Math.max(0, cx - r); xx <= Math.min(m.w - 1, cx + r); xx++) out[yy * m.w + xx] = 1;
    };
    for (const p of this.pozos) if (m.zOf(p.pos) === z && this.pozoBasin(p) >= 0) mark(m.xOf(p.pos), m.yOf(p.pos), POZO_RADIUS);
    if (this.acequias.length === 0) return;
    this.refreshWet();
    for (const [t, b] of this.wet) if (m.zOf(t) === z && !this.aq.dry[b]) mark(m.xOf(t), m.yOf(t), FARM_WATER_RADIUS);
  }

  /** ¿Tiene limo la casilla i hoy? */
  limo(i: number): boolean {
    const u = this.limoUntil.get(i);
    return u !== undefined && Math.floor(this.sim.tick / TICKS_PER_DAY) <= u;
  }

  // ---------------------------------------------------------------- crecida de la vega

  /** Casillas de la vega hoy: suelo libre o huerto de la superficie a VEGA_DIST casillas del río. */
  vega(dist: number = VEGA_DIST): number[] {
    const m = this.m;
    const aq = this.aq;
    aq.ensure();
    const plane = m.w * m.h;
    // Desde las orillas de los ríos de la superficie (no recorre el plano entero).
    const seen = new Uint8Array(plane);
    const out: number[] = [];
    for (let b = 0; b < aq.n; b++) {
      if (aq.kind[b] !== BasinKind.Rio || aq.zOf[b] !== 0) continue;
      for (const j of aq.casillas(b)) {
        if (j >= plane) continue;
        const x = j % m.w, y = (j - x) / m.w;
        for (let yy = Math.max(0, y - dist); yy <= Math.min(m.h - 1, y + dist); yy++)
          for (let xx = Math.max(0, x - dist); xx <= Math.min(m.w - 1, x + dist); xx++) {
            const i = yy * m.w + xx;
            if (seen[i]) continue;
            seen[i] = 1;
            const t = m.tiles[i];
            if ((t === Tile.Open || t === Tile.Farm) && m.marks[i] === Mark.None) out.push(i);
          }
      }
    }
    return out.sort((a, b) => a - b);
  }

  /** La estación de la crecida en este lugar: la más lluviosa que no hiela (o −1). */
  private crecidaSeason(): number {
    const c = climateOf(this.sim);
    const order = c.drought ? [3, 2, 0, 1] : [0, 2, 3, 1];
    for (const s of order) if (!c.cold[s]) return s;
    return -1;
  }

  private crecidaDay(today: number, year: number): void {
    const sim = this.sim;
    const cr = this.crecida;
    if (!sim.site.surfaceWater) return;
    const yearDays = DAYS_PER_SEASON * 4;
    if (cr.year !== year && cr.state === 0) {
      cr.year = year;
      cr.day = -1;
      const s = this.crecidaSeason();
      const h = (Math.imul((sim.seed | 0) + 7, 0x9e3779b1) ^ Math.imul(year + 101, 0x85ebca6b)) >>> 0;
      if (s >= 0 && (h >>> 7) % 100 < CRECIDA_PCT) cr.day = year * yearDays + s * DAYS_PER_SEASON + CRECIDA_AVISO + 2 + ((h >>> 17) % 8);
    }
    if (cr.day < 0) return;
    if (cr.state === 0 && today === cr.day - CRECIDA_AVISO) {
      const gh = this.sorpresasHook;
      const gran = !!gh && gh.granDe(year);
      const v = gran ? this.vega(gh!.granDist()) : this.vega();
      if (v.length === 0) {
        cr.day = -1;
        return;
      }
      cr.state = 1;
      cr.tiles = v;
      if (gran) {
        cr.g = 1;
        gh!.granAviso(v, CRECIDA_AVISO);
        this.version++;
        return;
      }
      let farms = 0;
      for (const i of v) if (this.m.tiles[i] === Tile.Farm) farms++;
      const first = !(this.firsts & FIRST_CRECIDA);
      sim.addCard({
        title: "El río viene crecido",
        text:
          `El agua baja turbia y más alta. En ${CRECIDA_AVISO} días cubrirá la vega (marcada en el mapa: ${v.length} casillas${farms ? `, ${farms} de huerto` : ""}) durante ${CRECIDA_DIAS} días. ` +
          `Lo que quede allí se moja: los huertos de la vega no dan mientras estén bajo el agua y quien esté ahí sale. Al bajar deja limo: ${first ? "un bancal con limo rinde la mitad más al cosecharlo" : "los bancales con limo rinden la mitad más al cosecharlos"} hasta el fin del año que viene.`,
        options: [],
        gravity: "amenaza",
        cause: "Es la estación de las lluvias: el río junta el agua de todo el valle y se sale de su cauce por la vega, la tierra baja a sus lados.",
        source: CRECIDA_CARD_SOURCE,
        lugar: v[0],
      });
      this.version++;
    } else if (cr.state === 1 && today >= cr.day) {
      cr.state = 2;
      const m = this.m;
      const tiles: number[] = [];
      const prev: number[] = [];
      for (const i of cr.tiles) {
        const t = m.tiles[i];
        if ((t !== Tile.Open && t !== Tile.Farm) || m.marks[i] !== Mark.None) continue;
        tiles.push(i);
        prev.push(t);
      }
      if (cr.g) this.sorpresasHook?.granLlega(tiles);
      for (const i of tiles) m.setTile(i, Tile.Water);
      this.sacar(tiles);
      cr.tiles = tiles;
      cr.prev = prev;
      sim.say(`El río creció y cubrió la vega (${tiles.length} casillas).`);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: this.firsts & FIRST_CRECIDA ? 1 : 2, s: "agua:crecida", x: "El río creció con las lluvias y cubrió la vega." });
      this.firsts |= FIRST_CRECIDA;
      this.version++;
    } else if (cr.state === 2 && today >= cr.day + CRECIDA_DIAS) {
      const m = this.m;
      const until = (year + 2) * yearDays - 1; // hasta el fin del año que viene
      let back = 0;
      let farms = 0;
      for (let k = 0; k < cr.tiles.length; k++) {
        const i = cr.tiles[k];
        if (m.tiles[i] !== Tile.Water) continue;
        m.setTile(i, cr.prev[k] as Tile);
        this.limoUntil.set(i, until);
        back++;
        if (cr.prev[k] === Tile.Farm) farms++;
      }
      cr.state = 0;
      cr.tiles = [];
      cr.prev = [];
      delete cr.g;
      sim.say(`El río volvió a su cauce y dejó limo en la vega (${back} casillas${farms ? `; ${farms} de bancal rendirán la mitad más al cosecharlas` : ""}).`);
      this.version++;
    }
  }

  /**
   * El limo se acaba al fin del año siguiente a la crecida. CIE6-01 (cimiento 20): el limo ya no da comida sola por
   * casilla; rinde la mitad más en la cosecha del bancal (huertos.ts `reap`), que hace un granjero.
   */
  private limoExpire(today: number): void {
    for (const [i, u] of this.limoUntil) if (u < today) this.limoUntil.delete(i);
  }

  // ---------------------------------------------------------------- el día

  day(): void {
    const sim = this.sim;
    const d = dateOf(sim.tick);
    const today = Math.floor(sim.tick / TICKS_PER_DAY);
    const year = Math.floor(today / (DAYS_PER_SEASON * 4));
    const cold = climateOf(sim).cold[d.season] === true;
    this.nasaDay(cold);
    // Obras que el agua dejó sin sentido: nasa sin agua, acequia cortada, pozo sobre roca.
    const m = this.m;
    const before = this.nasas.length + this.pozos.length;
    this.nasas = this.nasas.filter((n) => m.tiles[n.pos] === Tile.Water);
    this.pozos = this.pozos.filter((p) => m.tiles[p.pos] === Tile.Open);
    if (before !== this.nasas.length + this.pozos.length) this.version++;
    // Fase 6b-3: sin nadie que sepa "Acequia de piedra", las acequias se embarran (un tramo cada EMBARRA_DIAS, desde el
    // final) y nadie las limpia; con alguien que sepa, se vuelven a cavar.
    const sabe = !sim.saber || sim.saber.has("acequia");
    for (const c of this.acequias) {
      if (sabe) {
        c.barro = 0;
        for (let k = 0; k < c.tiles.length; k++)
          if (!c.built[k] && m.tiles[c.tiles[k]] === Tile.Open && this.st.jobs.jobAt[c.tiles[k]] < 0) this.st.jobs.create(c.tiles[k], JOB_ACEQUIA);
        continue;
      }
      c.barro = (c.barro ?? 0) + 1;
      if (c.barro < EMBARRA_DIAS) continue;
      c.barro = 0;
      const k = c.built.lastIndexOf(1);
      if (k >= 0) {
        c.built[k] = 0;
        this.version++;
      }
    }
    for (const p of this.pozos) if (p.done < p.depth && this.st.jobs.jobAt[p.pos] < 0) this.st.jobs.create(p.pos, JOB_POZO);
    // Fase 6b-3: cisternas en obra o que la obra perdió; desagües en obra.
    const nc = this.cisternas.length;
    this.cisternas = this.cisternas.filter((c) => m.tiles[c.pos] === Tile.Open);
    if (nc !== this.cisternas.length) this.version++;
    for (const c of this.cisternas) if (!c.built && this.st.jobs.jobAt[c.pos] < 0) this.st.jobs.create(c.pos, JOB_CISTERNA);
    for (const br of this.brechas) {
      if (br.drain !== 1) continue;
      const at = br.drainAt ?? -1;
      if (at >= 0 && m.tiles[at] === Tile.Open && this.st.jobs.jobAt[at] >= 0) continue;
      const t = at >= 0 && m.tiles[at] === Tile.Open ? at : this.desagueTarget(br);
      if (t < 0) continue;
      br.drainAt = t;
      if (this.st.jobs.jobAt[t] < 0) this.st.jobs.create(t, JOB_DESAGUE);
    }
    this.cisternaDay();
    this.crecidaDay(today, year);
    this.limoExpire(today);
  }

  // ---------------------------------------------------------------- pantalla

  /** Objetos del agua del nivel z para la foto (de a cuatro: tipo, x, y, estado). */
  objetos(z: number): Int16Array {
    const m = this.m;
    const aq = this.aq;
    const out: number[] = [];
    const add = (tipo: number, i: number, e: number) => {
      if (m.zOf(i) === z) out.push(tipo, m.xOf(i), m.yOf(i), e);
    };
    // La pesca por su cuenta (pesca-sola.ts): estado 1 = fantasma (mañana pescan), 2 = la orilla descansa.
    const ps = aq.pescaHook;
    for (const p of aq.posts) add(AguaObj.Puesto, p, ps ? ps.estado(p) : 0);
    if (ps) for (const p of ps.fantasmas()) add(AguaObj.Puesto, p, 1);
    for (const n of this.nasas) add(AguaObj.Nasa, n.pos, !n.built ? 0 : n.fish > 0 ? 2 : 1);
    const sabe = !this.sim.saber || this.sim.saber.has("acequia");
    // Fase 6g, tramo 3: el pozal (1 colgado, 2 sin pozal) en los bits de arriba del estado.
    for (const p of this.pozos) add(AguaObj.Pozo, p.pos, (p.done < p.depth ? 0 : this.pozoBasin(p) >= 0 ? 1 : 2) | ((this.pozalHook?.nivel?.(p.pos) ?? 0) << 4));
    this.refreshWet();
    for (const c of this.acequias)
      for (let k = 0; k < c.tiles.length; k++) {
        const t = c.tiles[k];
        const from = k > 0 ? c.tiles[k - 1] : this.orilla(t);
        const dir = from < 0 ? 0 : from === t - 1 ? 1 : from === t + 1 ? 2 : from === t - m.w ? 3 : from === t + m.w ? 4 : 0;
        add(AguaObj.Acequia, t, (!c.built[k] ? (sabe ? 0 : 3) : this.wet.has(t) ? 1 : 2) + dir * 8);
      }
    for (const [i] of this.ask) add(AguaObj.Gota, i, 0);
    this.sorpresasHook?.gotas(z, (i) => add(AguaObj.Gota, i, 0));
    // Marcadas con "Picar igual": la gota sigue, más chica, sobre la marca (el agua entrará al picarlas).
    for (const i of this.ok) if (m.marks[i] !== Mark.None) add(AguaObj.Gota, i, 1);
    if (this.crecida.state === 1) for (const i of this.crecida.tiles) add(AguaObj.Vega, i, 0);
    if (z === 0 && this.limoUntil.size) for (const i of this.limoUntil.keys()) if (this.limo(i) && m.tiles[i] !== Tile.Water) add(AguaObj.Limo, i, 0);
    for (const b of this.brechas) {
      if (b.active || b.tapar) add(AguaObj.Grieta, b.pos, b.tapar ? 1 : 0);
      if ((b.drain === 1 || b.drain === 2) && b.drainAt !== undefined) add(AguaObj.Sumidero, b.drainAt, b.drain === 2 ? 1 : 0);
    }
    // Fase 6b-3: cisternas y la caída de las acequias que bajan de nivel.
    for (const c of this.cisternas) add(AguaObj.Cisterna, c.pos, c.built ? this.tercio(c.agua) : 0);
    for (const c of this.acequias) if (this.orilla(c.tiles[0]) < 0 && this.origenAlto(c.tiles[0]) >= 0) add(AguaObj.Caida, c.tiles[0], this.wet.has(c.tiles[0]) ? 1 : 0);
    return Int16Array.from(out);
  }

  /** Lo que la tarjeta de la casilla i dice del agua (null si nada). */
  tileInfo(i: number): AguaTileInfo | null {
    const m = this.m;
    const aq = this.aq;
    const t = m.tiles[i];
    const out: AguaTileInfo = {};
    const info = TILE_INFO[t];
    if (info.solid && info.digTime > 0) {
      const r = this.riesgo(i);
      const src = r !== Riesgo.Nada ? this.fuente(i) : -1;
      const b = src >= 0 ? aq.basinAt(src) : -1;
      const name = b >= 0 ? aq.nombre(b) : "agua";
      if (r === Riesgo.Arriba)
        out.aviso = { riesgo: "arriba", text: `Detrás hay agua: encima está ${name}. Si se pica, la galería se anega.`, confirmable: true, confirmada: this.ok.has(i) };
      else if (r === Riesgo.Acuifero)
        out.aviso = { riesgo: "acuifero", text: `Roca empapada: al lado está ${name}. Si se pica, gotea sin parar (unas casillas por día) hasta taparlo.`, confirmable: true, confirmada: this.ok.has(i) };
      else if (this.orilla(i) >= 0) out.aviso = { riesgo: "orilla", text: "Pegada al agua de su nivel: al picarla queda una orilla para beber y pescar; el agua no entra.", confirmable: false, confirmada: false };
    }
    if (t === Tile.Water) {
      const n = this.nasas.find((k) => k.pos === i);
      if (n) {
        out.nasa = { can: true, why: "", state: n.built ? "puesta" : "obra", fish: n.fish };
        if (n.built && n.dur && this.nasaHook) {
          const max = n.mimbre ? NASA_DUR_MIMBRE : NASA_DUR_FIBRA;
          const pct = Math.floor((n.dur * 100) / max);
          out.nasa.tramo = this.nasaHook.texto(pct > 75 ? 0 : pct > 50 ? 1 : pct > 25 ? 2 : 3, !!n.mimbre);
        }
      }
      else {
        const why = this.nasaWhyNot(i);
        if (!why || why.startsWith("Nadie sabe")) out.nasa = { can: !why, why };
      }
      const br = this.brechas.find((k) => k.pos === i || k.flooded.includes(i));
      if (br && br.active)
        out.grieta = { text: br.tapar ? "El agua sigue entrando. Están tapando la grieta con piedra y barro." : "El agua sigue entrando por la grieta.", tapar: !br.tapar };
      // Fase 6b-3: ninguna galería anegada queda sin salida.
      if (br && br.drain !== 3)
        out.desague =
          br.drain === 2 ? { can: false, text: "El desagüe se traga el agua: unas casillas por hora." }
          : br.drain === 1 ? { can: false, text: "Van a cavar un desagüe en el borde del agua." }
          : { can: true, text: "Agua de una filtración: un desagüe (un sumidero en el borde) la saca y deja el suelo seco." };
    }
    if (t === Tile.Open) {
      const p = this.pozos.find((k) => k.pos === i);
      if (p) {
        const b = this.pozoBasin(p);
        out.pozo = { can: true, depth: p.depth, days: p.depth, why: "", state: p.done < p.depth ? "obra" : b >= 0 ? "agua" : "seco", done: p.done, basin: b >= 0 ? aq.nombre(b) : undefined };
        const pz = this.pozalHook?.texto(p.pos);
        if (pz) out.pozo.pozal = pz;
      } else if (!this.acequias.some((c) => c.tiles.includes(i))) {
        const q = this.pozoAt(i);
        if (q.depth > 0 && q.water >= 0) out.pozo = { can: q.can, depth: q.depth, days: q.depth, why: q.why };
      }
      const c = this.acequias.find((k) => k.tiles.includes(i));
      if (c) {
        this.refreshWet();
        const k = c.tiles.indexOf(i);
        const b = this.wet.get(i);
        const sabe = !this.sim.saber || this.sim.saber.has("acequia");
        const baja = this.orilla(c.tiles[0]) < 0 && this.origenAlto(c.tiles[0]) >= 0;
        out.acequia = c.built[k]
          ? b !== undefined
            ? { state: "agua", text: `Acequia: lleva agua ${deL(aq.nombre(b))}${baja ? ", que baja de la acequia de arriba" : ""} (riega los huertos a ${FARM_WATER_RADIUS} casillas y se bebe de ella).` }
            : { state: "seca", text: baja ? "Acequia sin agua: la de arriba no trae, o falta cavar un tramo." : "Acequia sin agua: su orilla está seca, o falta cavar un tramo antes." }
          : sabe ? { state: "obra", text: "Acequia por cavar." }
          : { state: "seca", text: "Embarrada: nadie sabe limpiarla (falta «Acequia de piedra»). El agua no pasa de aquí." };
      }
      if ((this.orilla(i) >= 0 || this.origenAlto(i) >= 0) && (!this.sim.saber || this.sim.saber.has("acequia"))) out.canalDesde = true;
      const ci = this.cisternas.find((k) => k.pos === i);
      if (ci) {
        const pct = Math.floor((ci.agua * 100) / CISTERNA_CAP);
        out.cisterna = ci.built
          ? { state: "agua", pct, beben: ci.beben, text: `Cisterna: ${pct} % · junta la lluvia${ci.beben ? ` · beben ${ci.beben}` : ""}${ci.agua < DRINK_UNITS ? " · vacía: espera la lluvia" : ""}.` }
          : { state: "obra", text: "Cisterna en obra: un pozo de barro cocido que juntará la lluvia." };
      }
    }
    if (m.zOf(i) === 0 && (t === Tile.Open || t === Tile.Farm)) {
      if (this.limo(i)) out.vega = `Limo de la crecida: ${t === Tile.Farm ? "este bancal rinde" : "un bancal aquí rendiría"} la mitad más al cosecharlo, hasta el fin del año que viene.`;
      else if (this.crecida.state === 1 && this.crecida.tiles.includes(i)) out.vega = "Vega del río: en unos días la cubrirá la crecida.";
    }
    const suda = this.sorpresasHook?.aviso(i);
    if (suda) out.aviso = out.aviso ? { ...out.aviso, text: `${suda} ${out.aviso.text}` } : { riesgo: "acuifero", text: suda, confirmable: false, confirmada: false };
    return Object.keys(out).length ? out : null;
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const o: SavedBlock = {
      v: FORMAT,
      nasas: this.nasas.map((n) => (n.dur ? { pos: n.pos, built: n.built, fish: n.fish, dur: n.dur, mimbre: n.mimbre ? 1 : 0 } : { pos: n.pos, built: n.built, fish: n.fish })),
      pozos: this.pozos.map((p) => ({ ...p })),
      acequias: this.acequias.map((c) => ({ tiles: c.tiles.slice(), built: c.built.slice(), ...(c.barro ? { barro: c.barro } : {}) })),
      brechas: this.brechas.map((b) => ({ ...b, flooded: b.flooded.slice() })),
      crecida: { ...this.crecida, tiles: this.crecida.tiles.slice(), prev: this.crecida.prev.slice() },
      limo: [...this.limoUntil],
      ask: this.ask.map(([i, k]) => [i, k] as [number, number]),
      askCard: this.askCard,
      ok: [...this.ok].sort((a, b) => a - b),
      firsts: this.firsts,
      cisternas: this.cisternas.map((c) => ({ ...c })),
    };
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = parseAguaObrasBlob(buf);
    const size = this.m.size;
    const okI = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < size;
    this.nasas = o.nasas.filter((n) => okI(n.pos)).map((n) => ({ pos: n.pos, built: n.built ? 1 : 0, fish: Math.max(0, n.fish | 0), ...(n.dur ? { dur: Math.max(1, n.dur | 0), mimbre: n.mimbre ? 1 : 0 } : {}) }));
    this.pozos = o.pozos.filter((p) => okI(p.pos) && okI(p.water)).map((p) => ({ pos: p.pos, water: p.water, depth: p.depth | 0, done: p.done | 0 }));
    this.acequias = o.acequias
      .map((c) => ({ tiles: c.tiles.filter(okI), built: c.tiles.filter(okI).map((_, k) => (c.built[k] ? 1 : 0)), ...(c.barro ? { barro: c.barro | 0 } : {}) }))
      .filter((c) => c.tiles.length > 0);
    this.brechas = o.brechas
      .filter((b) => okI(b.pos) && okI(b.src))
      .map((b) => ({
        pos: b.pos,
        src: b.src,
        kind: b.kind | 0,
        flooded: (b.flooded ?? []).filter(okI),
        active: b.active ? 1 : 0,
        tapar: b.tapar ? 1 : 0,
        acc: b.acc | 0,
        card: typeof b.card === "number" ? b.card : -1,
        ...(b.drain ? { drain: b.drain | 0, ...(okI(b.drainAt) ? { drainAt: b.drainAt } : {}) } : {}),
        ...(b.ph !== undefined ? { ph: Math.max(0, b.ph | 0) } : {}),
        ...(b.mx !== undefined ? { mx: Math.max(1, b.mx | 0) } : {}),
        ...(b.fj ? { fj: 1 } : {}),
        ...(b.lv ? { lv: 1 } : {}),
      }));
    const c = o.crecida;
    this.crecida = { year: c.year | 0, day: c.day | 0, state: c.state | 0, tiles: (c.tiles ?? []).filter(okI), prev: (c.prev ?? []).map((v) => v | 0), ...(c.g ? { g: 1 } : {}) };
    this.limoUntil = new Map(o.limo.filter((p) => okI(p[0])).map(([i, u]) => [i, u | 0]));
    this.ask = o.ask.filter((p) => okI(p[0])).map(([i, k]) => [i, k | 0]);
    this.askCard = o.askCard;
    this.ok = new Set(o.ok.filter(okI));
    this.firsts = o.firsts | 0;
    this.cisternas = (o.cisternas ?? []).filter((c) => okI(c.pos)).map((c) => ({ pos: c.pos, built: c.built ? 1 : 0, agua: Math.max(0, Math.min(CISTERNA_CAP, c.agua | 0)), beben: Math.max(0, c.beben | 0), hoy: Math.max(0, c.hoy | 0) }));
  }

  // ---------------------------------------------------------------- fase 10, tramo 10d: la bomba de émbolo

  /**
   * Las filtraciones con agua en la galería a `r` casillas de `pos` (en su nivel): cuánta agua dejaron (casillas) y
   * cuánta entra por hora, en centésimas de casilla (0 si ya no entra). Para la bomba (src/core/fuerza) y su tarjeta.
   */
  anegadasCerca(pos: number, r: number): { agua: number; entra: number }[] {
    const m = this.m;
    const z = m.zOf(pos), x = m.xOf(pos), y = m.yOf(pos);
    const cerca = (t: number) => m.zOf(t) === z && Math.max(Math.abs(m.xOf(t) - x), Math.abs(m.yOf(t) - y)) <= r;
    const out: { agua: number; entra: number }[] = [];
    for (const br of this.brechas) {
      if (br.drain === 2 || br.drain === 3) continue;
      const todas = [br.pos, ...br.flooded];
      if (!todas.some(cerca)) continue;
      const agua = todas.filter((t) => m.tiles[t] === Tile.Water).length;
      const entra = !br.active ? 0 : br.kind === BasinKind.Acuifero ? Math.floor(100 / AQUIFER_DRIP_HOURS) : br.kind === BasinKind.Rio ? FLOOD_RIVER_PER_HOUR * 100 : FLOOD_BASIN_PER_HOUR * 100;
      out.push({ agua, entra });
    }
    return out;
  }

  /**
   * La bomba saca una casilla de agua de la filtración más cercana a `pos` (a `r` casillas, en su nivel): la última que
   * se anegó vuelve a ser suelo. Si la filtración se había quedado quieta porque la galería estaba llena y su fuente
   * sigue con agua, vuelve a entrar (la bomba hizo lugar). Devuelve si sacó algo. El agua sacada se va: no llena ninguna
   * cuenca (sin movimiento perpetuo).
   */
  bombear(pos: number, r: number): boolean {
    const m = this.m;
    const z = m.zOf(pos), x = m.xOf(pos), y = m.yOf(pos);
    const d = (t: number) => (m.zOf(t) === z ? Math.max(Math.abs(m.xOf(t) - x), Math.abs(m.yOf(t) - y)) : Infinity);
    let mejor: Brecha | null = null;
    let dm = Infinity;
    for (const br of this.brechas) {
      if (br.drain === 2 || br.drain === 3) continue;
      const dd = Math.min(d(br.pos), ...br.flooded.map(d));
      if (dd <= r && dd < dm) {
        dm = dd;
        mejor = br;
      }
    }
    if (!mejor) return false;
    while (mejor.flooded.length) {
      const t = mejor.flooded.pop()!;
      if (m.tiles[t] !== Tile.Water) continue;
      m.setTile(t, Tile.Open);
      if (!mejor.active && !mejor.tapar && m.tiles[mejor.src] === Tile.Water && m.tiles[mejor.pos] !== Tile.Rock) mejor.active = 1;
      this.version++;
      return true;
    }
    if (m.tiles[mejor.pos] === Tile.Water) {
      m.setTile(mejor.pos, Tile.Open);
      this.version++;
      return true;
    }
    return false;
  }
}

/** Valida un bloque "agua-obras" (lanza si está dañado). */
export function parseAguaObrasBlob(buf: ArrayBuffer): SavedBlock {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<SavedBlock>;
  if (!o || typeof o !== "object" || o.v !== FORMAT) throw new Error("bloque de las obras del agua inválido");
  const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const cr = (o.crecida ?? {}) as Partial<Crecida>;
  return {
    v: FORMAT,
    nasas: arr<Nasa>(o.nasas).filter((n) => n && typeof n === "object"),
    pozos: arr<Pozo>(o.pozos).filter((p) => p && typeof p === "object"),
    acequias: arr<Acequia>(o.acequias).filter((c) => c && Array.isArray(c.tiles)).map((c) => ({ tiles: c.tiles, built: arr<number>(c.built), ...(typeof c.barro === "number" && c.barro > 0 ? { barro: c.barro } : {}) })),
    brechas: arr<Brecha>(o.brechas).filter((b) => b && typeof b === "object"),
    crecida: { year: typeof cr.year === "number" ? cr.year : -1, day: typeof cr.day === "number" ? cr.day : -1, state: typeof cr.state === "number" ? cr.state : 0, tiles: arr<number>(cr.tiles), prev: arr<number>(cr.prev), ...(cr.g ? { g: 1 } : {}) },
    limo: arr<[number, number]>(o.limo).filter((p) => Array.isArray(p) && p.length === 2),
    ask: arr<[number, number]>(o.ask).filter((p) => Array.isArray(p) && p.length === 2),
    askCard: typeof o.askCard === "number" ? o.askCard : -1,
    ok: arr<number>(o.ok),
    firsts: typeof o.firsts === "number" ? o.firsts : 0,
    cisternas: arr<Cisterna>(o.cisternas).filter((c) => c && typeof c === "object"),
  };
}

const cap0 = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

