/**
 * Agua viva (fase 6b; decisión "Agua viva: cuencas, sequía, sed ligera y pesca" en docs/decisiones.md, con el diseño
 * de "Agua, viento y energía" en docs/diseno.md). Primera parte: cuencas con nivel, la sequía que las baja, beber y
 * sed ligera, y la pesca a mano.
 *
 * CUENCAS. El agua no se simula casilla por casilla: cada cuerpo de agua conexo de un nivel del mapa local (casillas
 * Tile.Water unidas por sus 4 vecinos del nivel; una charca no se une con la bolsa que tenga debajo) es una cuenca con UN nivel entero (0..cap, cap = casillas ×
 * WATER_UNITS). Clases (por dónde está y su tamaño, ver `kindOf`): charca de la superficie, río (agua de la superficie
 * en un lugar con río, tramos de RIVER_MIN casillas o más), bolsa bajo tierra, charcas de una caverna y acuífero
 * (AQUIFER_MIN casillas o más). Una vez por día (`day`):
 *  - Charca: entra la lluvia del lugar según la estación (en los lugares secos llueve en otoño e invierno y nada en el
 *    verano) y sale la evaporación (calor, el doble en verano y mucho más en el verano seco; nada si hiela).
 *  - Bolsa y caverna: rezuma la roca, según la humedad del lugar (`waterLevel`).
 *  - Río y acuífero: fuentes que no se agotan con el uso. El acuífero nunca baja; el río baja a RIVER_DROUGHT_PCT % en
 *    el verano seco, pero no se seca.
 *  - En la estación helada el agua de la superficie se hiela: no se bebe ni se pesca (la de abajo, sí).
 *  - Todas: sale lo que se bebe (DRINK_UNITS por enano N0 que bebió de ella, más la cuadrilla N1) y lo que se riega
 *    (FARM_DRAW por casilla de bancal sembrada que la usa, solo donde la falta de agua importa: `dryFarmPct` < 100).
 * Con nivel 0 la cuenca queda SECA: no riega, no se bebe y sus peces mueren; vuelve a tener agua al llegar a
 * WET_AGAIN_PCT % (así no titila entre seca y no seca). Se ve en tres estados: llena, baja (< LOW_PCT %) y seca.
 *
 * Índice casilla → cuenca (`basinOf`, 2 bytes por casilla): se rehace solo cuando cambia alguna casilla de agua
 * (`GameMap.waterSeq`, que sube `setTile`), en la primera consulta después del cambio. Fase 6c (PERF-MAPA-02): solo se
 * vuelven a rellenar las cuencas que tocan las casillas cambiadas (`GameMap.waterLog`); las demás conservan sus
 * casillas y su orilla y solo se renumeran. El resultado es el mismo que el del recorrido del mapa entero, que queda
 * para el primer armado y cuando el registro se desborda. Las cuencas nuevas heredan el
 * nivel y los peces de las viejas por su casilla representante (la primera en el orden del mapa): un resultado que
 * depende solo de lo guardado, así que guardar y seguir = no guardar.
 *
 * HUERTOS (huertos.ts): la regla de "agua a FARM_WATER_RADIUS casillas" cuenta solo el agua de cuencas que no están
 * secas (`farmBasin`). CIE6-05: la pasada del día cuenta en qué cuenca riega cada casilla de bancal sembrada
 * (`farmTiles`, que pone huertos.ts); no hay otro recuento de huertos.
 *
 * El índice se pone al día al final de cada tick (`sim.settleHooks`, CIE6-02): leerlo desde la pantalla no lo rehace.
 *
 * BEBER Y SED LIGERA. Sin barra nueva: una vez por día, un enano N0 bebe si desde donde está se llega caminando a la
 * orilla de una cuenca con agua (conectividad por regiones, O(1)). La sed solo aprieta en los lugares secos
 * (`waterLevel` 0: lluvia < 25 sin río) y solo si el mapa tiene alguna cuenca con agua (hay adónde cavar): los odres de
 * la expedición dan THIRST_ODRES_DAYS días; después, el pensamiento "Tiene sed"; muere de sed desde el día
 * THIRST_DEATH_DAYS (~4 semanas). Lo recolectado y lo cazado en un lugar seco dan sorbos (`juice`): cada uno salva un
 * día de sed de cada dos. Una carta lo avisa el primer día, con dónde está el agua más cercana y la opción de un toque
 * "Abrir camino al agua" (`openPath`: el pasillo más barato hasta la orilla viva más cercana, con escaleras si hace
 * falta; también desde Pendientes, orden "water_path"). Mientras quede una casilla de ese camino marcada, la sed duele
 * pero no mata. Sin respuesta, tras la primera muerte los demás marcan el camino solos (castiga, no extingue). Si se
 * respondió "Ahora no", la carta vuelve cada THIRST_CARD_AGAIN_DAYS días. Donde llueve, siempre hay de beber.
 *
 * PESCA. Cada cuenca tiene peces con un máximo según su tamaño y su clase (`fishMax`: los peces ciegos de las cavernas,
 * los del río y las charcas de FISH_MIN_TILES casillas o más; las charcas chicas, las bolsas cerradas y el acuífero no
 * tienen), que se reponen 2,5 % del máximo por día (la mitad si está baja; nada si está seca o helada; al menos uno: una
 * cuenca vaciada siempre vuelve). Cada viaje trae de 1 a FISH_BATCH_MAX peces según los que quedan. El jugador marca un puesto tocando el agua ("Pescar aquí", orden "fish"); con la
 * comida por debajo de FISH_TARGET_DAYS días, sale un trabajo de pesca (JOB_FISH, agricultura, como la recolección)
 * mientras la cuenca tenga más de la mitad de sus peces (se deja la mitad). Lo pescado (FISH_FOOD por pez, +1 con el saber
 * "Arpón de hueso", +1 con buen oficio) va a la comida, y se pudre rápido: FISH_SPOIL_PCT % por día de lo pescado que
 * queda crudo (además de lo que se pudre toda la comida cruda).
 *
 * Estado en el bloque "agua" (JSON, `AGUA_FORMAT`), que entra en stateHash. Una partida vieja sin bloque siembra las
 * cuencas llenas desde el mapa. Sin azar: todo en enteros y en orden de índice.
 */
import { Activity } from "../agents";
import { Mark, Tile, TILE_INFO, WATER_LOG_SIZE, type GameMap } from "../map";
import type { Sim, Command } from "../sim";
import type { PathFinder } from "../path";
import type { SystemsState } from "./state";
import { cancelJob } from "./jobs";
import { JOB_ACEQUIA, JOB_FISH, JOB_NASA, JOB_POZO, JOB_TAPAR, SKILL_PESCA } from "./worktypes";
import { AguaObras, AGUA_OBRAS_BLOB, HOUR_TICKS, NASA_TICKS, POZO_TICKS, ACEQUIA_TICKS, TAPAR_TICKS, JOB_CISTERNA, CISTERNA_TICKS, JOB_DESAGUE, DESAGUE_TICKS } from "./agua-obras";
import { vistaOf } from "./vista";
import { climateOf } from "./clima";
import { keepPct } from "./lugar";
import { stoneAgeOf, stoneAgeSystemOf } from "./stoneage";
import { saberOf } from "../saber";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { ARPON_PERDIDO, PEZ_GRANDE } from "../../content/vista";
/** Fase 6e, tajada 3: el arpón sin cuerda se pierde con un pez grande (ver Agua.arpon). */
export const ARPON_PEZ_GRANDE = 4;
export const ARPON_PIERDE = 3;
const ARPON_IDX = DESCUBRIMIENTOS.findIndex((d) => d.id === "arpon");
const CUERDA_IDX = DESCUBRIMIENTOS.findIndex((d) => d.id === "trenzado");
import { kill } from "./needs";
import { TICKS_PER_DAY, dateOf } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { eventsOf } from "../events";
import { waterLevel } from "../world/site";
import { FARM_WATER_RADIUS, FORAGE_SKILL_BONUS_LEVEL } from "./tuning";

export const AGUA_BLOB = "agua";
const AGUA_FORMAT = 1;

// ------------------------------------------------------------------ números (decisión "Agua viva")

/** Unidades de agua por casilla: el nivel de una cuenca llena es casillas × WATER_UNITS (milésimas de casilla). */
export const WATER_UNITS = 1000;
/** Tramos de agua de la superficie de este tamaño o más, en un lugar con río, son río. */
export const RIVER_MIN = 16;
/** Cuerpos de agua bajo tierra de este tamaño o más son acuífero: no se acaban. */
export const AQUIFER_MIN = 200;
/** Por debajo de este % la cuenca está baja. */
export const LOW_PCT = 60;
/** Una cuenca seca vuelve a tener agua desde este %. */
export const WET_AGAIN_PCT = 10;
/** Lluvia que entra a una charca por día, en milésimas de su capacidad por punto de lluvia ÷ 10, por estación. */
const RAIN_K = [10, 6, 10, 8];
/** Lo mismo en un lugar seco (verano seco): llueve en otoño e invierno, nada en verano. */
const RAIN_K_DRY = [12, 0, 20, 40];
/** Evaporación por día (milésimas) según el calor del lugar; el doble en verano; más en el verano seco; nada si hiela. */
const EVAP_HOT = 12;
const EVAP_WARM = 9;
const EVAP_MILD = 6;
const EVAP_COLD = 3;
const EVAP_DROUGHT_EXTRA = 50;
/** Fase 6b-3: en la tabla de componentes que beben, una cisterna k va como CISTERNA_CODE − k (las cuencas son ≥ 0). */
export const CISTERNA_CODE = -10;

/** Lo que rezuma la roca en una bolsa por día (milésimas de su capacidad), según `waterLevel` 0..3; la caverna, más. */
const SEEP = [20, 30, 45, 60];
const SEEP_CAVERN_EXTRA = 10;
/** Lo que bebe un enano N0 por día y lo que gasta un huerto regado (unidades). */
export const DRINK_UNITS = 2;
export const FARM_DRAW = 5;
/** La cuadrilla N1 bebe 1 unidad por día por cada N1_PER_UNIT, de la cuenca con más agua. */
const N1_PER_UNIT = 10;
/** Días de odres de la expedición antes de sentir sed; muere de sed desde THIRST_DEATH_DAYS (+0..3 según la persona). */
export const THIRST_ODRES_DAYS = 3;
export const THIRST_DEATH_DAYS = 28;
/** Sorbos de agua (un día de sed menos, cada dos días) por colono, como máximo, que guarda la comida con agua. */
export const JUICE_PER_DWARF = 3;
/** Días hasta volver a ofrecer "Abrir camino al agua" si se respondió "Ahora no" y siguen con sed. */
export const THIRST_CARD_AGAIN_DAYS = 8;
/** Opciones de la carta de sed: la primera abre el camino; la segunda (la que se elige sola) no hace nada. */
export const THIRST_OPTIONS = ["⛏ Abrir camino al agua", "Ahora no"];
/**
 * Peces por casilla según la clase de cuenca (charca, río, bolsa, caverna, acuífero). Las bolsas cerradas y el agua de
 * la roca no tienen.
 */
const FISH_PER_TILE = [2, 3, 0, 3, 0];
/**
 * Cuencas más chicas no tienen peces (RimWorld: menos de 75 casillas en mapas de 250 × 250; en nuestro nivel de
 * 128 × 128, con ~4 veces menos lugar, 20). El río tiene peces en todos sus tramos (corre de un vado a otro).
 */
export const FISH_MIN_TILES = 20;
/** Milésimas del máximo que se reponen por día (2,5 %, como RimWorld; la mitad si está baja; al menos 1: siempre vuelve). */
export const FISH_REGEN_PERMILLE = 25;
/** Peces por viaje: de 1 (casi vacía) a FISH_BATCH_MAX (llena), según los que quedan (RimWorld: de ×1 a ×6). */
export const FISH_BATCH_MAX = 6;
/** Comida por pez. */
export const FISH_FOOD = 1;
/** El río en el verano seco baja a este % (no se seca nunca). */
export const RIVER_DROUGHT_PCT = 40;
export const FISH_TICKS = 120;
export const FISH_TARGET_DAYS = 5;
export const MAX_POSTS = 8;
/** % de lo pescado crudo que se pudre por día (con la helada, FISH_SPOIL_FROZEN_PCT). */
export const FISH_SPOIL_PCT = 15;
const FISH_SPOIL_FROZEN_PCT = 2;
/** Cada cuántos ticks se revisan los puestos de pesca. */
export const FISH_PERIOD = 50;

export const enum BasinKind {
  Charca = 0,
  Rio = 1,
  Bolsa = 2,
  Caverna = 3,
  Acuifero = 4,
}
const KIND_NAME = ["charca", "río", "bolsa de agua", "charca de la caverna", "acuífero"];

/** Estado de una casilla de agua para la pantalla: 0 = no es agua, 1 = llena, 2 = baja, 3 = seca. */
export const enum WaterState {
  None = 0,
  Full = 1,
  Low = 2,
  Dry = 3,
}

/** Lo que la tarjeta de una casilla de agua muestra de su cuenca. */
export interface BasinInfo {
  kind: string;
  state: "llena" | "baja" | "seca";
  pct: number;
  /** Días hasta secarse al ritmo de ayer (null si no baja o no se seca nunca). */
  dryInDays: number | null;
  /** Peces en palabras ("muchos peces", "pocos", "casi ninguno") o null si no tiene. */
  fish: string | null;
  drinkers: number;
  farms: number;
  /** ¿Esta casilla es un puesto de pesca? ¿Se puede pescar en ella? (y por qué no) */
  post: boolean;
  canFish: boolean;
  noFish: string;
  /** Nunca se seca (río, acuífero). */
  endless: boolean;
  /** La pesca por su cuenta (systems/pesca-sola.ts): el puesto que eligieron ellos, o la orilla cansada. */
  sola?: PuestoSoloInfo;
}

/** Lo que la tarjeta del agua dice de un puesto de la pesca por su cuenta (o de una orilla cansada). */
export interface PuestoSoloInfo {
  /** ¿Lo eligió la colonia? (si no, es tuyo y solo se dice si la orilla está cansada) */
  suyo: boolean;
  /** Fantasma: mañana empiezan a pescar ahí. */
  fantasma: boolean;
  /** Por qué está ahí ("" en uno tuyo). */
  causa: string;
  /** "La orilla está cansada…" o "" si pican bien. */
  cansada: string;
  /** Vedada con No aquí (la tarjeta ofrece Permitir). */
  vedada?: boolean;
}

/**
 * La pesca por su cuenta (systems/pesca-sola.ts, decisión "La pesca por su cuenta"). Sin gancho (o con el ajuste por
 * debajo de "Hacen mucho") la pesca es la de siempre: el gancho devuelve lo neutro.
 */
export interface PescaHook {
  /** Días de comida por enano bajo los que se pesca (sin gancho, FISH_TARGET_DAYS). */
  metaDias(): number;
  /** ¿Se puede pescar hoy en el puesto p? (false: la orilla descansa) */
  puede(p: number): boolean;
  /** Pescaron `batch` peces en el puesto p: devuelve los que de verdad salen (la orilla cansada da menos). */
  pesco(p: number, batch: number): number;
  /** Lo que la tarjeta dice del puesto en la casilla i (fantasma, causa, orilla cansada) o null. */
  info(i: number): PuestoSoloInfo | null;
  /** Para el dibujo: 0 de siempre, 2 la orilla descansa. */
  estado(p: number): number;
  /** Los puestos fantasma (mañana pescan ahí). */
  fantasmas(): readonly number[];
}

// ------------------------------------------------------------------ estado

const modules = new WeakMap<Sim, Agua>();

/** El agua de la partida (o undefined sin registerSystems). */
export function aguaOf(sim: Sim): Agua | undefined {
  return modules.get(sim);
}

interface SavedBlock {
  v: number;
  seq: number;
  rep: number[];
  level: number[];
  fish: number[];
  dry: number[];
  warned: number[];
  lastLoss: number[];
  posts: number[];
  fishStock: number;
  /** [colono, días sin agua] de los que tienen sed. */
  thirst: [number, number][];
  flags: number;
  /** Fase 6b (sed que no frustra): camino marcado hasta el agua, carta abierta, día de la última, sorbos y medias. */
  route?: number[];
  card?: number;
  cardDay?: number;
  juice?: number;
  half?: number[];
  /** VIS6-11: la tanda más grande pescada y el año del último hecho del pez más grande (opcionales: bloques viejos). */
  pezMax?: number;
  pezAnio?: number;
  /**
   * Sequías, parte 1 (arreglo de guardar y seguir): [cuenca, bebedores de ayer] de las cuencas bajas o secas de las que
   * alguien bebe, lo único de `drinkers` que se lee de un día para otro (la ronda del agua de sociedad/, el aviso de
   * `dryCheck`). Sin eso, al cargar quedaban en 0 y la ronda se decidía distinto. Solo si hay alguna: sin cuencas bajas
   * con bebedores el bloque es el de antes.
   */
  dk?: [number, number][];
}

/** Sed de la colonia para Pendientes (Agua.thirstView). */
export interface ThirstInfo {
  thirsty: number;
  worst: number;
  /** Casillas del camino al agua que faltan cavar (0 = no hay camino en obra). */
  digging: number;
  /** ¿Sigue abierta la carta con "Abrir camino al agua"? (entonces Pendientes ya la muestra). */
  card: boolean;
}

/** Fuente de la carta de sed (para la pantalla y las pruebas). */
export const THIRST_CARD_SOURCE = "agua:sed";

const FLAG_THIRST_CARD = 1;
const FLAG_THIRSTY = 2;

export class Agua {
  /** La pesca por su cuenta (systems/pesca-sola.ts): sin gancho, la pesca de siempre. */
  pescaHook: PescaHook | null = null;
  /** Fase 6g: el odre de cada persona (elaboración). Sin guardar aquí: el estado vive en el bloque de elaboración. */
  odreHook: { beber(a: number): boolean; llenar(a: number): void } | null = null;
  /** Casilla → cuenca + 1 (0 = no es agua). Derivado: se rehace del mapa. */
  basinOf: Uint16Array;
  /** waterSeq del mapa con el que se armó el índice (−1 = nunca). */
  seq = -1;
  private built = false;
  n = 0;
  kind = new Uint8Array(0);
  zOf = new Uint8Array(0);
  tiles = new Int32Array(0);
  cap = new Int32Array(0);
  level = new Int32Array(0);
  fish = new Int32Array(0);
  fishMax = new Int32Array(0);
  rep = new Int32Array(0);
  dry = new Uint8Array(0);
  warned = new Uint8Array(0);
  /** Lo que bajó ayer (para "se seca en ~N días"). */
  lastLoss = new Int32Array(0);
  /** Bebedores de ayer y huertos que riega (por tajada del recuento de huertos). */
  drinkers = new Int32Array(0);
  farms = new Int32Array(0);
  private rimStart = new Int32Array(1);
  private rim = new Int32Array(0);
  /** Casillas de cada cuenca en el orden del relleno desde su representante (para rehacer solo las tocadas). */
  private memStart = new Int32Array(1);
  private members = new Int32Array(0);
  /** Armados del índice: completos (todo el mapa) y por cuencas tocadas (para el bench y las pruebas). */
  readonly rebuilds = { full: 0, partial: 0 };
  /**
   * CIE6-05: las casillas de bancal sembradas (huertos.ts las da). La pasada del día cuenta con ellas cuántas riega
   * cada cuenca (`farms`); antes lo hacía el recuento por tajadas de farms.ts, con su propia regla.
   */
  farmTiles: ((out: (i: number) => void) => void) | null = null;
  posts: number[] = [];
  /** Comida pescada que sigue cruda en el almacén (se pudre rápido). */
  fishStock = 0;
  /** Días sin agua de cada colono (por ranura). */
  thirst = new Uint8Array(0);
  /** Colonos con sed que hoy no sumaron un día gracias a un sorbo (alternan: la sed crece a la mitad). */
  half = new Uint8Array(0);
  flags = 0;
  /** Casillas del camino al agua marcado ("Abrir camino al agua"): mientras quede alguna marcada, la sed no mata. */
  route: number[] = [];
  /** Carta de sed abierta (id) o −1; día en que se ofreció la última (−1 = nunca). */
  thirstCard = -1;
  cardDay = -1;
  /** Sorbos de la comida con agua (recolectar y cazar en un lugar seco). */
  juice = 0;
  /** VIS6-11: la tanda más grande pescada y el año del último hecho del pez más grande. */
  pezMax = 0;
  pezAnio = -1;
  /** Sube cuando cambia algo que ve la pantalla (estado de una cuenca, el índice, los puestos). */
  version = 0;
  /** Lo guardado que espera el primer armado del índice (partida cargada). */
  private pending: SavedBlock | null = null;
  /** Fase 6b, segunda parte (agua-obras.ts): filtraciones, nasas, pozos, acequias y crecidas. */
  readonly obras: AguaObras;
  /**
   * Fase 10, tramo 10d (src/core/fuerza): lo que la presa guarda y suelta, por cuenca, al final del balance del día
   * (recibe la cuenca, su nivel de hoy, su capacidad y su clase; devuelve el nivel). Null sin presas: todo como antes.
   */
  cuencaHook: ((b: number, level: number, cap: number, kind: number) => number) | null = null;

  constructor(private readonly sim: Sim, private readonly st: SystemsState, private readonly pf: PathFinder) {
    this.basinOf = new Uint16Array(sim.map.size);
    this.obras = new AguaObras(sim, st, this);
  }

  // ---------------------------------------------------------------- índice

  /** Pone el índice al día si cambió el agua. Barato: compara un número. */
  ensure(): void {
    const s = this.sim.map.waterSeq;
    if (this.built && this.seq === s) return;
    const old = this.pending ?? (this.built ? this.snapshot() : null);
    this.pending = null;
    if (!(this.built && this.rebuildPartial(this.seq, s))) this.rebuild();
    const same = old !== null && old.seq === s && old.rep.length === this.n && old.rep.every((r, b) => r === this.rep[b]);
    if (same) this.adopt(old!);
    else if (old) this.inherit(old);
    this.seq = s;
    this.built = true;
    this.version++;
  }

  /** Copia de lo que se hereda (para rehacer el índice). */
  private snapshot(): SavedBlock {
    return this.toBlock();
  }

  /** Índice entero: recorre todo el mapa. */
  private rebuild(): void {
    this.rebuilds.full++;
    const m = this.sim.map;
    const tiles = m.tiles;
    const WATER: number = Tile.Water;
    if (this.basinOf.length !== m.size) this.basinOf = new Uint16Array(m.size); // el mapa creció (6c-3)
    const bo = this.basinOf;
    bo.fill(0);
    const members: number[] = [];
    const starts: number[] = [0];
    let n = 0;
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i] !== WATER || bo[i] !== 0) continue;
      if (n >= 0xfffe) break; // tope de 2 bytes: el resto queda sin cuenca (cuenta como agua viva)
      n++;
      this.fill(i, n, members);
      starts.push(members.length);
    }
    const rim: number[] = [];
    const rimStart: number[] = [0];
    for (let b = 0; b < n; b++) {
      this.rimOf(members, starts[b], starts[b + 1], rim);
      rimStart.push(rim.length);
    }
    this.members = Int32Array.from(members);
    this.memStart = Int32Array.from(starts);
    this.rim = Int32Array.from(rim);
    this.rimStart = Int32Array.from(rimStart);
    this.setupBasins(n);
  }

  /**
   * Relleno 4-conexo del nivel desde `start` (que debe ser la menor casilla de la cuenca): anota la cuenca `id` (1..)
   * en `basinOf` y las casillas en `out`, siempre en el mismo orden para las mismas casillas.
   */
  private fill(start: number, id: number, out: number[]): void {
    const m = this.sim.map;
    const { w, h } = m;
    const tiles = m.tiles;
    const WATER: number = Tile.Water;
    const bo = this.basinOf;
    const stack = this.fillStack;
    stack.length = 0;
    bo[start] = id;
    stack.push(start);
    while (stack.length) {
      const t = stack.pop()!;
      out.push(t);
      const x = t % w;
      const y = ((t - x) / w) % h;
      let j: number;
      if (x > 0 && tiles[(j = t - 1)] === WATER && bo[j] === 0) { bo[j] = id; stack.push(j); }
      if (x < w - 1 && tiles[(j = t + 1)] === WATER && bo[j] === 0) { bo[j] = id; stack.push(j); }
      if (y > 0 && tiles[(j = t - w)] === WATER && bo[j] === 0) { bo[j] = id; stack.push(j); }
      if (y < h - 1 && tiles[(j = t + w)] === WATER && bo[j] === 0) { bo[j] = id; stack.push(j); }
    }
  }
  private fillStack: number[] = [];

  /**
   * Orilla de una cuenca (casillas `mem[a..b)`): vecinos del mismo nivel que no son agua, sin repetir, en el orden de
   * sus casillas. Para no repetir se marca la orilla en `basinOf` con RIM_MARK (no es agua, así que vale 0) y se limpia.
   */
  private rimOf(mem: ArrayLike<number>, a: number, b: number, rim: number[]): void {
    const m = this.sim.map;
    const { w, h } = m;
    const tiles = m.tiles;
    const WATER: number = Tile.Water;
    const bo = this.basinOf;
    const from = rim.length;
    for (let k = a; k < b; k++) {
      const t = mem[k];
      const x = t % w;
      const y = ((t - x) / w) % h;
      let j: number;
      if (x > 0 && tiles[(j = t - 1)] !== WATER && bo[j] === 0) { bo[j] = RIM_MARK; rim.push(j); }
      if (x < w - 1 && tiles[(j = t + 1)] !== WATER && bo[j] === 0) { bo[j] = RIM_MARK; rim.push(j); }
      if (y > 0 && tiles[(j = t - w)] !== WATER && bo[j] === 0) { bo[j] = RIM_MARK; rim.push(j); }
      if (y < h - 1 && tiles[(j = t + w)] !== WATER && bo[j] === 0) { bo[j] = RIM_MARK; rim.push(j); }
    }
    for (let k = from; k < rim.length; k++) bo[rim[k]] = 0;
  }

  /**
   * Índice por cuencas tocadas: las casillas del registro de agua del mapa entre `seq0` y `seq1`. Vuelve a rellenar
   * solo las cuencas viejas que tocan esas casillas (y las casillas que se volvieron agua); las demás conservan sus
   * casillas y su orilla. Las cuencas se numeran por su menor casilla, como en el recorrido entero, así que el
   * resultado es idéntico. Devuelve false (sin tocar nada) si no se puede: registro desbordado o tope de cuencas.
   */
  private rebuildPartial(seq0: number, seq1: number): boolean {
    const m = this.sim.map;
    const log = (m as { waterLog?: Int32Array }).waterLog;
    // Fase 6c-3: si el mapa creció (src/core/marco), índice entero.
    if (!log || seq1 - seq0 > WATER_LOG_SIZE || seq1 < seq0 || this.memStart.length !== this.n + 1 || this.basinOf.length !== m.size) return false;
    const { w, h } = m;
    const tiles = m.tiles;
    const WATER: number = Tile.Water;
    const bo = this.basinOf;
    const oldN = this.n;
    // 1. Cuencas viejas tocadas: las de las casillas cambiadas y sus vecinas del nivel.
    const hit = new Uint8Array(oldN);
    const changed: number[] = [];
    const mark = (j: number) => {
      const b = bo[j];
      if (b > 0 && b <= oldN) hit[b - 1] = 1;
    };
    for (let k = seq0; k < seq1; k++) {
      const t = log[k & (WATER_LOG_SIZE - 1)];
      changed.push(t);
      mark(t);
      const x = t % w;
      const y = ((t - x) / w) % h;
      if (x > 0) mark(t - 1);
      if (x < w - 1) mark(t + 1);
      if (y > 0) mark(t - w);
      if (y < h - 1) mark(t + w);
    }
    // 2. Se borran del índice y se juntan sus casillas (las que siguen siendo agua) con las que se volvieron agua.
    const seeds: number[] = [];
    const mem = this.members, ms = this.memStart;
    for (let b = 0; b < oldN; b++) {
      if (!hit[b]) continue;
      for (let k = ms[b]; k < ms[b + 1]; k++) {
        const t = mem[k];
        bo[t] = 0;
        if (tiles[t] === WATER) seeds.push(t);
      }
    }
    for (const t of changed) if (tiles[t] === WATER && bo[t] === 0) seeds.push(t);
    seeds.sort((a, b) => a - b);
    // 3. Cuencas nuevas: cada relleno empieza en la menor casilla sin cuenca (todas sus casillas son semillas).
    const NEW = 0xffff; // id provisorio (mayor que el tope)
    const nMem: number[] = [];
    const nStart: number[] = [0];
    for (const t of seeds) {
      if (bo[t] !== 0) continue;
      this.fill(t, NEW, nMem);
      nStart.push(nMem.length);
    }
    const nNew = nStart.length - 1;
    // 4. Todas las cuencas (viejas sin tocar y nuevas) en orden de su menor casilla.
    let kept = 0;
    for (let b = 0; b < oldN; b++) if (!hit[b]) kept++;
    const total = kept + nNew;
    if (total > 0xfffe) {
      // El recorrido entero cortaría en el tope: que lo haga él (limpia el índice entero).
      return false;
    }
    this.rebuilds.partial++;
    // Lista de (representante, fuente): fuente ≥ 0 = cuenca vieja; < 0 = nueva −1 − k.
    const order: { r: number; src: number }[] = [];
    for (let b = 0; b < oldN; b++) if (!hit[b]) order.push({ r: mem[ms[b]], src: b });
    for (let k = 0; k < nNew; k++) order.push({ r: nMem[nStart[k]], src: -1 - k });
    order.sort((a, b) => a.r - b.r);
    const members: number[] = [];
    const starts: number[] = [0];
    const rim: number[] = [];
    const rimStart: number[] = [0];
    const oRim = this.rim, oRimStart = this.rimStart;
    for (let id = 0; id < total; id++) {
      const { src } = order[id];
      const a = members.length;
      if (src >= 0) {
        for (let k = ms[src]; k < ms[src + 1]; k++) members.push(mem[k]);
        for (let k = oRimStart[src]; k < oRimStart[src + 1]; k++) rim.push(oRim[k]);
      } else {
        const k0 = -1 - src;
        for (let k = nStart[k0]; k < nStart[k0 + 1]; k++) members.push(nMem[k]);
      }
      for (let k = a; k < members.length; k++) bo[members[k]] = id + 1;
      if (src < 0) this.rimOf(members, a, members.length, rim);
      starts.push(members.length);
      rimStart.push(rim.length);
    }
    this.members = Int32Array.from(members);
    this.memStart = Int32Array.from(starts);
    this.rim = Int32Array.from(rim);
    this.rimStart = Int32Array.from(rimStart);
    this.setupBasins(total);
    return true;
  }

  /** Datos de cada cuenca desde sus casillas (lleno, peces al máximo; `ensure` hereda o adopta lo de antes). */
  private setupBasins(n: number): void {
    const m = this.sim.map;
    const plane = m.w * m.h;
    const tiles = m.tiles;
    const WATER: number = Tile.Water;
    const bo = this.basinOf;
    const members = this.members, starts = this.memStart;
    this.n = n;
    this.kind = new Uint8Array(n);
    this.zOf = new Uint8Array(n);
    this.tiles = new Int32Array(n);
    this.cap = new Int32Array(n);
    this.level = new Int32Array(n);
    this.fish = new Int32Array(n);
    this.fishMax = new Int32Array(n);
    this.rep = new Int32Array(n);
    this.dry = new Uint8Array(n);
    this.warned = new Uint8Array(n);
    this.lastLoss = new Int32Array(n);
    this.drinkers = new Int32Array(n);
    this.farms = new Int32Array(n);
    const site = this.sim.site;
    for (let b = 0; b < n; b++) {
      const minI = members[starts[b]]; // el relleno empieza siempre en la menor casilla
      const cnt = starts[b + 1] - starts[b];
      const z = Math.floor(minI / plane);
      this.rep[b] = minI;
      this.zOf[b] = Math.min(255, z);
      this.tiles[b] = cnt;
      this.cap[b] = cnt * WATER_UNITS;
      const k = kindOf(z, cnt, site.surfaceWater, site.cavernDepths);
      this.kind[b] = k;
      this.fishMax[b] = k === BasinKind.Rio || cnt >= FISH_MIN_TILES ? cnt * FISH_PER_TILE[k] : 0;
      this.level[b] = this.cap[b];
      this.fish[b] = this.fishMax[b];
    }
    this.posts = this.posts.filter((p) => p >= 0 && p < tiles.length && tiles[p] === WATER && this.fishMax[bo[p] - 1] > 0);
  }

  /** Lo guardado coincide con el índice recién armado: se adopta tal cual. */
  private adopt(o: SavedBlock): void {
    for (let b = 0; b < this.n; b++) {
      this.level[b] = clampInt(o.level[b], 0, this.cap[b]);
      this.fish[b] = clampInt(o.fish[b], 0, this.fishMax[b]);
      this.dry[b] = o.dry[b] ? 1 : 0;
      this.warned[b] = o.warned[b] ? 1 : 0;
      this.lastLoss[b] = o.lastLoss[b] | 0;
    }
    for (const [b, d] of o.dk ?? []) if (b >= 0 && b < this.n) this.drinkers[b] = Math.max(0, d | 0);
  }

  /** El agua cambió: cada cuenca nueva hereda de las viejas cuya casilla representante cayó en ella. */
  private inherit(o: SavedBlock): void {
    const got = new Uint8Array(this.n);
    const lv = new Float64Array(this.n);
    const fi = new Float64Array(this.n);
    const dr = new Uint8Array(this.n);
    for (let k = 0; k < o.rep.length; k++) {
      const r = o.rep[k];
      if (!(r >= 0 && r < this.basinOf.length)) continue;
      const b = this.basinOf[r] - 1;
      if (b < 0) continue;
      if (!got[b]) dr[b] = 1;
      got[b] = 1;
      lv[b] += o.level[k] | 0;
      fi[b] += o.fish[k] | 0;
      if (!o.dry[k]) dr[b] = 0;
    }
    for (let b = 0; b < this.n; b++) {
      if (!got[b]) continue;
      this.level[b] = Math.min(this.cap[b], lv[b]);
      this.fish[b] = Math.min(this.fishMax[b], fi[b]);
      this.dry[b] = dr[b] && this.level[b] * 100 < this.cap[b] * WET_AGAIN_PCT ? 1 : 0;
      if (this.dry[b]) this.fish[b] = 0;
    }
    // Lo que riega cada cuenca se vuelve a contar en la pasada del día (`countFarms`).
    this.farms.fill(0);
  }

  /** CIE6-05: cuántas casillas de bancal sembradas riega cada cuenca hoy (solo donde la falta de agua importa). */
  private countFarms(irrigate: boolean): void {
    this.farms.fill(0);
    if (!irrigate || !this.farmTiles) return;
    this.farmTiles((i) => {
      const b = this.farmBasin(i);
      if (b >= 0 && b < this.n) this.farms[b]++;
    });
  }

  // ---------------------------------------------------------------- consultas

  /** Cuenca (≥ 0) de la casilla de agua i, o −1. */
  /** Las casillas de la cuenca b (vista del índice: no guardarla, cambia al rehacerse). */
  casillas(b: number): Int32Array {
    this.ensure();
    return this.members.subarray(this.memStart[b], this.memStart[b + 1]);
  }

  basinAt(i: number): number {
    this.ensure();
    return this.basinOf[i] - 1;
  }

  /** ¿La casilla i es agua que no está seca? (agua sin cuenca, más allá del tope, cuenta como viva) */
  liveWater(i: number): boolean {
    if (this.sim.map.tiles[i] !== Tile.Water) return false;
    this.ensure();
    const b = this.basinOf[i] - 1;
    return b < 0 || this.dry[b] === 0;
  }

  /**
   * La regla de los huertos con cuencas: la primera cuenca con agua a FARM_WATER_RADIUS casillas o menos de i, en su
   * nivel (el mismo cuadrado que farms.ts `waterNear`), o −1 si no hay. −2: agua sin cuenca (más allá del tope).
   */
  farmBasin(i: number): number {
    this.ensure();
    const m = this.sim.map;
    const plane = m.w * m.h;
    const z = Math.floor(i / plane);
    const x = i % m.w;
    const y = Math.floor((i % plane) / m.w);
    const R = FARM_WATER_RADIUS;
    const WATER: number = Tile.Water;
    const bo = this.basinOf;
    for (let yy = Math.max(0, y - R); yy <= Math.min(m.h - 1, y + R); yy++) {
      const row = z * plane + yy * m.w;
      for (let xx = Math.max(0, x - R); xx <= Math.min(m.w - 1, x + R); xx++) {
        const j = row + xx;
        if (m.tiles[j] !== WATER) continue;
        const b = bo[j] - 1;
        if (b < 0) return -2;
        if (this.dry[b] === 0) return b;
      }
    }
    // Fase 6b: el agua que traen una acequia o un pozo.
    const f = this.obras.farmSource(i);
    return f ? f[0] : -1;
  }

  /**
   * CONTRATO con la fase 6f (Huertos vivos; ver "Agua viva, segunda parte" en docs/decisiones.md): de dónde le llega
   * agua a la casilla i (en su nivel): una cuenca con agua a FARM_WATER_RADIUS casillas, una acequia con agua a
   * FARM_WATER_RADIUS de su cauce o un pozo pegado. `pct` es cuán llena está esa cuenca (1..100; el río y el acuífero,
   * su nivel de hoy). null = no llega agua (o solo agua seca). Barato: un cuadrado de 7 × 7 y un mapa de las acequias.
   */
  fuenteAgua(i: number): { via: "cuenca" | "acequia" | "pozo"; cuenca: number; pct: number; nombre: string } | null {
    this.ensure();
    const m = this.sim.map;
    const plane = m.w * m.h;
    const z = Math.floor(i / plane);
    const x = i % m.w;
    const y = Math.floor((i % plane) / m.w);
    const R = FARM_WATER_RADIUS;
    let b = -1;
    let via: "cuenca" | "acequia" | "pozo" = "cuenca";
    for (let yy = Math.max(0, y - R); yy <= Math.min(m.h - 1, y + R) && b < 0; yy++) {
      const row = z * plane + yy * m.w;
      for (let xx = Math.max(0, x - R); xx <= Math.min(m.w - 1, x + R); xx++) {
        const j = row + xx;
        if (m.tiles[j] !== Tile.Water) continue;
        const k = this.basinOf[j] - 1;
        if (k >= 0 && this.dry[k] === 0) {
          b = k;
          break;
        }
      }
    }
    if (b < 0) {
      const f = this.obras.farmSource(i);
      if (!f) return null;
      b = f[0];
      via = f[1] === 2 ? "pozo" : "acequia";
    }
    return { via, cuenca: b, pct: Math.max(1, Math.min(100, Math.floor((this.level[b] * 100) / Math.max(1, this.cap[b])))), nombre: this.nameOf(b) };
  }

  /**
   * Sequías, parte 1: ¿a la casilla i le llega agua que no se acaba (un río o un acuífero con agua a FARM_WATER_RADIUS
   * casillas en su nivel, o una acequia o un pozo que sacan de uno)? Con eso la sequía aprieta menos a sus bancales.
   */
  fuenteDurable(i: number): boolean {
    this.ensure();
    const m = this.sim.map;
    const plane = m.w * m.h;
    const z = Math.floor(i / plane);
    const x = i % m.w;
    const y = Math.floor((i % plane) / m.w);
    const R = FARM_WATER_RADIUS;
    const durable = (b: number) => b >= 0 && b < this.n && this.dry[b] === 0 && (this.kind[b] === BasinKind.Rio || this.kind[b] === BasinKind.Acuifero);
    for (let yy = Math.max(0, y - R); yy <= Math.min(m.h - 1, y + R); yy++) {
      const row = z * plane + yy * m.w;
      for (let xx = Math.max(0, x - R); xx <= Math.min(m.w - 1, x + R); xx++) {
        const j = row + xx;
        if (m.tiles[j] === Tile.Water && durable(this.basinOf[j] - 1)) return true;
      }
    }
    const f = this.obras.farmSource(i);
    return !!f && durable(f[0]);
  }

  /** Sequías, parte 1: ¿hay en el mapa un río o un acuífero con agua? (la carta de la sequía lo dice) */
  hayAguaDurable(): boolean {
    this.ensure();
    for (let b = 0; b < this.n; b++) if (this.dry[b] === 0 && (this.kind[b] === BasinKind.Rio || this.kind[b] === BasinKind.Acuifero)) return true;
    return false;
  }

  /**
   * Sequías, parte 1: la lluvia que la termina. Cada charca recibe `pct` % de lo que le cabe (y vuelve a tener agua si
   * pasa de WET_AGAIN_PCT); el río vuelve a su caudal en la pasada del día. Sin azar, en orden de cuenca.
   */
  aguacero(pct: number): void {
    this.ensure();
    let changed = false;
    for (let b = 0; b < this.n; b++) {
      if (this.kind[b] !== BasinKind.Charca) continue;
      const before = this.level[b];
      this.level[b] = clampInt(before + Math.floor((this.cap[b] * pct) / 100), 0, this.cap[b]);
      changed = this.dryCheck(b, before) || changed;
    }
    if (changed) this.version++;
  }

  /** CONTRATO 6f: ¿la casilla i tiene limo de la crecida (un huerto ahí da la mitad más)? */
  limo(i: number): boolean {
    return this.obras.limo(i);
  }

  /** Estado de la casilla de agua i para la pantalla. */
  stateAt(i: number): WaterState {
    if (this.sim.map.tiles[i] !== Tile.Water) return WaterState.None;
    this.ensure();
    const b = this.basinOf[i] - 1;
    if (b < 0) return WaterState.Full;
    if (this.dry[b]) return WaterState.Dry;
    return this.level[b] * 100 < this.cap[b] * LOW_PCT ? WaterState.Low : WaterState.Full;
  }

  /** Estados del nivel z (w·h bytes: WaterState) para la pantalla. */
  levelStates(z: number): Uint8Array {
    this.ensure();
    const m = this.sim.map;
    const plane = m.w * m.h;
    const out = new Uint8Array(plane);
    const base = z * plane;
    for (let k = 0; k < plane; k++) if (m.tiles[base + k] === Tile.Water) out[k] = this.stateAt(base + k);
    return out;
  }

  /** ¿Hay alguna cuenca con agua en el mapa? */
  anyLive(): boolean {
    this.ensure();
    for (let b = 0; b < this.n; b++) if (!this.dry[b]) return true;
    return false;
  }

  /** La tarjeta de una casilla de agua. */
  info(i: number): BasinInfo | null {
    const b = this.basinAt(i);
    if (b < 0) return null;
    const pct = Math.floor((this.level[b] * 100) / Math.max(1, this.cap[b]));
    const endless = this.kind[b] === BasinKind.Rio || this.kind[b] === BasinKind.Acuifero;
    const state = this.dry[b] ? "seca" : pct < LOW_PCT ? "baja" : "llena";
    const loss = this.lastLoss[b];
    const dryInDays = endless || this.dry[b] || loss <= 0 ? null : Math.max(1, Math.ceil(this.level[b] / loss));
    const why = this.fishWhyNot(b);
    return {
      kind: KIND_NAME[this.kind[b]],
      state,
      pct,
      dryInDays,
      fish: this.fishMax[b] > 0 ? fishWords(this.fish[b], this.fishMax[b]) : null,
      drinkers: this.drinkers[b],
      farms: this.farms[b],
      post: this.posts.includes(i),
      canFish: why === "",
      noFish: why,
      endless,
      ...(this.pescaHook?.info(i) ? { sola: this.pescaHook.info(i)! } : {}),
    };
  }

  /**
   * La pesca por su cuenta: ¿en la cuenca b se pescaría hoy? (tiene peces, más de la mitad, no está seca, helada ni tan
   * sucia que mueren). Solo lee.
   */
  pescable(b: number): boolean {
    if (b < 0 || b >= this.n || this.fishWhyNot(b) !== "" || this.dry[b] || this.fish[b] * 2 <= this.fishMax[b]) return false;
    if (this.zOf[b] === 0 && climateOf(this.sim).cold[dateOf(this.sim.tick).season]) return false;
    return !sucioAgua.get(this)?.peces(b);
  }

  /** ¿La casilla de agua p tiene orilla (una vecina caminable del nivel)? */
  tieneOrilla(p: number): boolean {
    return hasShore(this.sim.map, p);
  }

  /** "" si se puede poner un puesto en la cuenca b; si no, por qué. */
  private fishWhyNot(b: number): string {
    const k = this.kind[b];
    if (this.fishMax[b] <= 0)
      return k === BasinKind.Acuifero ? "En el agua de la roca no hay peces." : k === BasinKind.Bolsa ? "En una bolsa cerrada no hay peces." : "Es muy chica para tener peces.";
    if (this.dry[b]) return "Está seca: los peces murieron.";
    return "";
  }

  // ---------------------------------------------------------------- la pasada del día

  day(): void {
    this.ensure();
    const sim = this.sim;
    const n = this.n;
    const season = dateOf(sim.tick).season;
    const clim = climateOf(sim);
    const site = sim.site;
    const ag = sim.agents;
    ag.tierLists();
    // 1. Componentes caminables que tocan la orilla de una cuenca con agua (la primera por id). En la estación helada
    // el agua de la superficie no se bebe. Se rehace solo si cambió el mapa, una cuenca o la helada.
    const pf = this.pf;
    const frozen = climateOf(sim).cold[season] ? 1 : 0;
    const compBasin = this.liveComponents(frozen);
    // 2. Beber (N0) y sed.
    this.drinkers.fill(0);
    if (this.thirst.length < ag.capacity) {
      const t = new Uint8Array(ag.capacity);
      t.set(this.thirst.subarray(0, Math.min(this.thirst.length, t.length)));
      this.thirst = t;
    }
    if (this.half.length < ag.capacity) {
      const h = new Uint8Array(ag.capacity);
      h.set(this.half.subarray(0, Math.min(this.half.length, h.length)));
      this.half = h;
    }
    // Camino al agua en obra: mientras quede una casilla marcada, la sed duele pero no mata.
    let guarded = this.routeActive();
    let live = false;
    for (let b = 0; b < n && !live; b++) if (!this.dry[b] && !(frozen && this.zOf[b] === 0)) live = true;
    const thirstApplies = waterLevel(site) === 0 && live;
    let thirsty = 0;
    let worst = 0;
    let n0Alive = 0;
    let drank = 0;
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead) continue;
      n0Alive++;
      const c = pf.componentOf(ag.pos[a]);
      const b = c >= 0 ? compBasin[c] : this.besideBasin(ag.pos[a], compBasin);
      if (b >= 0 || (b <= CISTERNA_CODE && this.obras.beberCisterna(CISTERNA_CODE - b))) {
        if (b >= 0) this.drinkers[b]++;
        if (b >= 0) sucioAgua.get(this)?.bebio(a, b); // fase 11b: el agua sucia enferma a quien la bebe
        drank++;
        this.thirst[a] = 0;
        this.half[a] = 0;
        this.odreHook?.llenar(a); // fase 6g: quien llega al agua llena su odre
        continue;
      }
      if (!thirstApplies) {
        this.thirst[a] = 0;
        this.half[a] = 0;
        continue;
      }
      // Un sorbo (raíces, tunas, sangre) salva un día de cada dos: la sed crece a la mitad mientras duren.
      let grow = 1;
      this.half[a] ^= 1;
      if (this.half[a] && this.juice > 0) {
        this.juice--;
        grow = 0;
      }
      if (grow && this.odreHook?.beber(a)) grow = 0; // fase 6g: un trago del odre lleno salva el día
      const death = thirstDeathDay(sim, ag.nameId[a]);
      let d = Math.min(250, this.thirst[a] + grow);
      if (guarded && d >= death) d = death - 1;
      this.thirst[a] = d;
      thirsty++;
      worst = Math.max(worst, d);
      if (d > THIRST_ODRES_DAYS) sim.people?.addThought(ag.nameId[a], "sed");
      if (d >= death) {
        kill(sim, this.st, a, "sed", this.thirstWhy(d));
        // Después de la primera muerte, los demás cavan hacia el agua por su cuenta (no frustrar: el lugar duro
        // castiga no responder, pero no extingue la colonia por una carta que no se tocó).
        if (!guarded && this.openPath(true) > 0) guarded = true;
      }
    }
    // 3. La cuadrilla N1 bebe de la cuenca que se agota con más agua (sin caminar; del río y del acuífero, sin gastar).
    const n1 = Math.max(0, ag.alive - n0Alive);
    let n1Basin = -1;
    for (let b = 0; b < n; b++) {
      if (this.dry[b] || (frozen && this.zOf[b] === 0)) continue;
      if (this.kind[b] === BasinKind.Rio || this.kind[b] === BasinKind.Acuifero) {
        n1Basin = -1;
        break;
      }
      if (n1Basin < 0 || this.level[b] > this.level[n1Basin]) n1Basin = b;
    }
    const n1Draw = n1 > 0 && n1Basin >= 0 ? Math.ceil(n1 / N1_PER_UNIT) : 0;
    // 4. El balance de cada cuenca.
    const irrigate = clim.dryFarmPct < 100;
    this.countFarms(irrigate);
    // Sequías, parte 1 (src/core/sequia): en un año de sequía el verano es seco en todas partes y el río corre bajo
    // todo el año (`RIVER_DROUGHT_PCT`); la lluvia no llega (`lluviaDia`). El acuífero no baja.
    const sequia = clim.sequia === true;
    const dryClimate = clim.drought || sequia;
    const cold = frozen === 1;
    const t = site.temperature;
    let evap = t >= 22 ? EVAP_HOT : t >= 16 ? EVAP_WARM : t > 0 ? EVAP_MILD : EVAP_COLD;
    if (season === 1) evap = evap * 2 + (dryClimate ? EVAP_DROUGHT_EXTRA : 0);
    const rain = this.lluviaDia();
    if (cold) evap = 0;
    const seep = SEEP[waterLevel(site)] ?? SEEP[0];
    let changed = false;
    for (let b = 0; b < n; b++) {
      const k = this.kind[b];
      const before = this.level[b];
      const cap = this.cap[b];
      if (k === BasinKind.Rio || k === BasinKind.Acuifero) {
        // Fuentes que no se agotan con el uso: el río baja de caudal en el verano seco, pero no se seca.
        this.level[b] = k === BasinKind.Rio && ((season === 1 && dryClimate) || sequia) ? Math.floor((cap * RIVER_DROUGHT_PCT) / 100) : cap;
      } else {
        const tilesB = this.tiles[b];
        let delta = 0;
        if (k === BasinKind.Charca) delta = tilesB * (rain - evap);
        else delta = tilesB * (seep + (k === BasinKind.Caverna ? SEEP_CAVERN_EXTRA : 0));
        if (!this.dry[b]) {
          delta -= this.drinkers[b] * DRINK_UNITS;
          if (irrigate) delta -= this.farms[b] * FARM_DRAW;
          if (b === n1Basin) delta -= n1Draw;
        }
        this.level[b] = clampInt(before + delta, 0, cap);
        // "Magia y dioses": el agua que vuelve (un dios del agua): la cuenca no baja de su piso en la sequía.
        if (delta < 0 && this.level[b] < before) {
          const piso = this.arcanoPiso(b);
          if (piso > 0) this.level[b] = Math.max(this.level[b], Math.min(before, piso));
        }
      }
      // Fase 10, tramo 10d (fuerza/obras.ts): la presa guarda agua cuando la cuenca está llena y la suelta en la sequía.
      if (this.cuencaHook) this.level[b] = clampInt(this.cuencaHook(b, this.level[b], cap, k), 0, cap);
      this.lastLoss[b] = Math.max(0, before - this.level[b]);
      changed = this.dryCheck(b, before) || changed;
      this.fishDay(b, cold);
    }
    // Una cuenca se secó o volvió: los bancales lo ven en su pasada del día (huertos.ts mide el agua de cada uno).
    if (changed) this.version++;
    // 5. Lo pescado se pudre rápido.
    this.spoilFish(cold);
    // 6. Encerrados: si los demás beben y alguno no llega al agua (un derrumbe tapó la boca de su nicho), la colonia
    // cava sola para sacarlo, sin esperar la carta ni una muerte: el camino al agua ya lo conocen. Mientras quede marcado,
    // la sed duele pero no mata (routeActive). La carta de un lugar seco donde nadie llega sigue igual.
    if (thirstApplies && thirsty > 0 && drank > 0 && !guarded && this.openPath(false, true) > 0) guarded = true;
    // 7. Avisos de sed.
    this.thirstNotes(thirsty, worst, thirstApplies, guarded);
    // 8. Fase 6b, segunda parte: nasas, obras del agua y la crecida de la vega.
    this.obras.day();
  }

  /**
   * Fase 6b-3: lo que llueve hoy por casilla (las mismas unidades que el nivel de una charca): la lluvia del lugar
   * por la de su estación (nada en el verano seco; la mitad si hiela). La cisterna junta esto (agua-obras.ts).
   */
  lluviaDia(): number {
    const sim = this.sim;
    const season = dateOf(sim.tick).season;
    const clim = climateOf(sim);
    if (clim.sequia) return 0; // Sequías, parte 1: no llueve.
    const rainK = (clim.drought ? RAIN_K_DRY : RAIN_K)[season] ?? 0;
    let rain = Math.floor((sim.site.rainfall * rainK) / 10);
    if (clim.cold[season]) rain >>= 1;
    return rain;
  }

  private compBasin = new Int32Array(0);
  private compKey = "";

  /** Componente caminable → primera cuenca con agua (y sin helar) que toca su orilla, o −1. Con caché. */
  private liveComponents(frozen: number): Int32Array {
    const m = this.sim.map;
    const pf = this.pf;
    const comps = pf.componentCount();
    const key = `${m.version}|${this.version}|${this.obras.version}|${frozen}|${comps}|${this.drySig()}`;
    if (key === this.compKey && this.compBasin.length === comps) return this.compBasin;
    this.compKey = key;
    if (this.compBasin.length !== comps) this.compBasin = new Int32Array(comps);
    const cb = this.compBasin;
    cb.fill(-1);
    for (let b = 0; b < this.n; b++) {
      if (this.dry[b] || (frozen && this.zOf[b] === 0)) continue;
      for (let k = this.rimStart[b]; k < this.rimStart[b + 1]; k++) {
        const r = this.rim[k];
        if (!m.walkable(r)) continue;
        const c = pf.componentOf(r);
        if (c >= 0 && cb[c] < 0) cb[c] = b;
      }
    }
    // Fase 6b: también se bebe de un pozo y de una acequia con agua.
    this.obras.drinkPoints((i, b) => {
      if (this.dry[b] || (frozen && this.zOf[b] === 0)) return;
      const c = pf.componentOf(i);
      if (c >= 0 && cb[c] < 0) cb[c] = b;
    });
    // Fase 6b-3: y de una cisterna con agua, donde no llega otra (código CISTERNA_CODE − k: no es una cuenca).
    this.obras.cisternaPoints((i, k) => {
      const c = pf.componentOf(i);
      if (c >= 0 && cb[c] === -1) cb[c] = CISTERNA_CODE - k;
    });
    return cb;
  }

  /** Cuántas cuencas secas hay (cambia la caché de componentes si una se secó o volvió). */
  private drySig(): number {
    let k = 0;
    for (let b = 0; b < this.n; b++) k = (k * 31 + this.dry[b] * (b + 1)) | 0;
    return k;
  }

  /** Colono parado en una casilla no caminable: la cuenca de algún vecino caminable. */
  private besideBasin(pos: number, compBasin: Int32Array): number {
    const m = this.sim.map;
    const w = m.w;
    const x = pos % w;
    const cand = [x > 0 ? pos - 1 : -1, x < w - 1 ? pos + 1 : -1, pos - w, pos + w];
    for (const j of cand) {
      if (j < 0 || j >= m.size || !m.walkable(j)) continue;
      const c = this.pf.componentOf(j);
      if (c >= 0 && compBasin[c] !== -1) return compBasin[c];
    }
    return -1;
  }

  /** Seca o vuelve la cuenca b según su nivel; avisa. Devuelve true si cambió de estado. */
  private dryCheck(b: number, before: number): boolean {
    const sim = this.sim;
    const cap = this.cap[b];
    const lv = this.level[b];
    const used = this.drinkers[b] > 0 || this.farms[b] > 0 || this.posts.some((p) => this.basinOf[p] - 1 === b);
    if (!this.dry[b] && lv <= 0) {
      this.dry[b] = 1;
      this.fish[b] = 0;
      if (used) sim.say(`Se secó ${this.nameOf(b)}: ya no riega ni se bebe de ella hasta que vuelva el agua.`);
      return true;
    }
    if (this.dry[b] && lv * 100 >= cap * WET_AGAIN_PCT) {
      this.dry[b] = 0;
      this.warned[b] = 0;
      if (used || this.kind[b] === BasinKind.Charca) sim.say(`Volvió el agua a ${this.nameOf(b)}.`);
      return true;
    }
    if (!this.dry[b] && lv * 100 >= cap * LOW_PCT) this.warned[b] = 0;
    // Aviso una vez por cuenca usada: baja de un cuarto y sigue bajando.
    if (!this.dry[b] && used && !this.warned[b] && lv * 4 < cap && lv < before) {
      this.warned[b] = 1;
      const loss = Math.max(1, before - lv);
      const days = Math.max(1, Math.ceil(lv / loss));
      const uses = [this.drinkers[b] ? `beben ${this.drinkers[b]}` : "", this.farms[b] ? `riega ${this.farms[b]} ${this.farms[b] === 1 ? "huerto" : "huertos"}` : ""].filter(Boolean).join(" y ");
      sim.addCard({
        title: `${cap0(this.nameOf(b))} se está secando`,
        text:
          `${cap0(this.nameOf(b))} está al ${Math.floor((lv * 100) / cap)} %${uses ? ` (${uses})` : ""}. Al ritmo de ayer se seca en ~${days} ${days === 1 ? "día" : "días"}. ` +
          `Seca, no riega${this.fishMax[b] > 0 ? ", no da peces" : ""} y no se bebe de ella. Qué hacer: plantar junto a otra agua, o regar menos de esta.`,
        options: [],
        gravity: "mala",
        cause: this.dryCause(b),
      });
    }
    return false;
  }

  /** Por qué baja la cuenca b, en una frase. */
  private dryCause(b: number): string {
    const s = this.sim.site;
    if (this.kind[b] === BasinKind.Charca && climateOf(this.sim).sequia) return "Hay sequía: no llueve y el calor la evapora.";
    if (this.kind[b] === BasinKind.Charca) return `Llueve poco aquí (lluvia ${s.rainfall} de 100) y el calor la evapora${this.sim.site.rainfall < 25 ? ", sobre todo en el verano seco" : ""}.`;
    return "Se saca más agua de la que rezuma la roca.";
  }

  /** "la charca", "el río", "la bolsa de agua del nivel −2"… */
  nombre(b: number): string {
    return this.nameOf(b);
  }

  /** "Magia y dioses" (st.arcano de los eventos): el nivel mínimo de la cuenca en la sequía (0 sin nada). */
  private arcanoPiso(b: number): number {
    return eventsOf(this.sim)?.ctx.st.arcano.cuencaPiso(b) ?? 0;
  }

  private nameOf(b: number): string {
    const k = this.kind[b];
    const z = this.zOf[b];
    if (k === BasinKind.Charca) return "la charca";
    if (k === BasinKind.Caverna) return `la charca de la caverna (nivel −${z})`;
    if (k === BasinKind.Bolsa) return `la bolsa de agua del nivel −${z}`;
    return k === BasinKind.Rio ? "el río" : `el acuífero (nivel −${z})`;
  }

  private fishDay(b: number, cold: boolean): void {
    const max = this.fishMax[b];
    if (max <= 0 || this.dry[b]) return;
    if (sucioAgua.get(this)?.peces(b)) return; // fase 11b: en el agua muy sucia los peces mueren y no se reponen
    if (cold && this.zOf[b] === 0) return; // helada: bajo el hielo no se reponen (y no se pesca)
    let add = Math.max(1, Math.floor((max * FISH_REGEN_PERMILLE) / 1000));
    if (this.level[b] * 100 < this.cap[b] * LOW_PCT) add = Math.max(1, add >> 1);
    this.fish[b] = Math.min(max, this.fish[b] + add);
  }

  private spoilFish(cold: boolean): void {
    const sim = this.sim;
    if (this.fishStock <= 0) return;
    this.fishStock = Math.min(this.fishStock, Math.max(0, Math.floor(sim.stock.food)));
    const pct = cold ? FISH_SPOIL_FROZEN_PCT : FISH_SPOIL_PCT;
    const loss = Math.floor((this.fishStock * pct * keepPct(sim)) / 10_000);
    if (loss > 0) {
      sim.stock.food -= loss;
      this.fishStock -= loss;
    }
  }

  private thirstWhy(days: number): string {
    return `Llevaba ${days} días sin llegar a agua para beber: en este lugar seco solo se bebe de charcas, bolsas de agua y ríos, y no había ninguna a su alcance.`;
  }

  private thirstNotes(thirsty: number, worst: number, applies: boolean, guarded: boolean): void {
    const sim = this.sim;
    if (!applies || thirsty === 0) {
      if (this.flags & FLAG_THIRSTY) {
        this.flags &= ~FLAG_THIRSTY;
        if (applies && sim.agents.alive > 0) sim.say("Los enanos llegaron al agua: ya beben al pasar.");
      }
      this.closeThirstCard();
      return;
    }
    this.flags |= FLAG_THIRSTY;
    const today = Math.floor(sim.tick / TICKS_PER_DAY);
    const open = this.thirstCard >= 0 && sim.cards.some((c) => c.id === this.thirstCard);
    if (!open) this.thirstCard = -1;
    if (guarded) {
      this.closeThirstCard();
      if (worst % 3 === 0) sim.say(`Cavan el camino al agua (${this.routeLeft()} casillas por cavar). Con sed, pero nadie morirá mientras lo caven.`);
      return;
    }
    if (!open && (this.cardDay < 0 || today - this.cardDay >= THIRST_CARD_AGAIN_DAYS)) {
      const first = !(this.flags & FLAG_THIRST_CARD);
      this.flags |= FLAG_THIRST_CARD;
      this.cardDay = today;
      const head = first
        ? `Ningún enano llega a agua para beber. Los odres de la expedición dan para unos ${THIRST_ODRES_DAYS} días; después tendrán sed, y sin agua, en unas cuatro semanas, morirán.`
        : `${thirsty === 1 ? "Un enano no llega" : `${thirsty} enanos no llegan`} a agua para beber: ${worst} días de sed.`;
      this.thirstCard = sim.addCard({
        title: first ? "Aquí no hay agua a mano" : "Siguen sin llegar al agua",
        text: `${head} ${this.nearestText()} "Abrir camino al agua" marca el pasillo más corto hasta su orilla; mientras lo caven, nadie muere de sed. Recolectar y cazar dan algo de agua.`,
        options: THIRST_OPTIONS.slice(),
        auto: 1,
        gravity: "amenaza",
        cause: `Llueve muy poco aquí (lluvia ${sim.site.rainfall} de 100) y no hay río: solo se bebe de charcas, bolsas de agua y ríos.`,
        source: THIRST_CARD_SOURCE,
      });
    } else if (worst > THIRST_ODRES_DAYS && worst % 2 === 0) {
      sim.say(`${thirsty === 1 ? "Un enano tiene" : `${thirsty} enanos tienen`} sed: ${worst} días sin agua. ${this.nearestText()}`);
    }
  }

  /** Para Pendientes: cuántos tienen sed (pasados los odres), el peor, casillas del camino por cavar y si la carta sigue abierta. */
  thirstView(): ThirstInfo | null {
    const ag = this.sim.agents;
    let thirsty = 0;
    let worst = 0;
    const n = Math.min(this.thirst.length, ag.count);
    for (let a = 0; a < n; a++) {
      if (ag.activity[a] === Activity.Dead || this.thirst[a] <= THIRST_ODRES_DAYS) continue;
      thirsty++;
      worst = Math.max(worst, this.thirst[a]);
    }
    if (thirsty === 0) return null;
    return { thirsty, worst, digging: this.routeLeft(), card: this.thirstCard >= 0 && this.sim.cards.some((c) => c.id === this.thirstCard) };
  }

  /** Cierra la carta de sed si sigue abierta (ya beben, o el camino está en obra). */
  private closeThirstCard(): void {
    if (this.thirstCard < 0) return;
    const id = this.thirstCard;
    this.thirstCard = -1;
    this.sim.cards = this.sim.cards.filter((c) => c.id !== id);
  }

  /** Respuesta a la carta de sed (orden "choose"). */
  onChoose(card: number, option: number): void {
    if (card !== this.thirstCard) return;
    this.thirstCard = -1;
    if (option === 0) this.openPath();
  }

  /** Sorbos de la comida con agua: solo en los lugares secos (donde la sed existe), con tope por colono. */
  addJuice(n: number): void {
    if (waterLevel(this.sim.site) !== 0) return;
    this.juice = Math.min(this.juice + n, Math.max(1, this.sim.agents.alive) * JUICE_PER_DWARF);
  }

  /** ¿Queda alguna casilla del camino al agua marcada? Si no, el camino se olvida (terminado, o se desmarcó). */
  routeActive(): boolean {
    if (this.route.length === 0) return false;
    const marks = this.sim.map.marks;
    for (const i of this.route) if (marks[i] !== Mark.None) return true;
    this.route = [];
    return false;
  }

  private routeLeft(): number {
    const marks = this.sim.map.marks;
    let n = 0;
    for (const i of this.route) if (marks[i] !== Mark.None) n++;
    return n;
  }

  /**
   * "Abrir camino al agua": el camino más barato desde donde están los enanos hasta la orilla de una cuenca con agua
   * (sin helar), por casillas caminables (gratis), roca o tierra que se cava (1) y escaleras nuevas entre niveles (3).
   * Marca lo que hay que cavar y las escaleras. Devuelve cuántas casillas marcó (0 si ya llegan; −1 si no hay camino).
   */
  openPath(desperate = false, encerrados = false): number {
    this.ensure();
    const sim = this.sim;
    const m = sim.map;
    const W = m.w;
    const H = m.h;
    const P = W * H;
    const N = m.size;
    const tiles = m.tiles;
    const frozen = climateOf(sim).cold[dateOf(sim.tick).season] ? 1 : 0;
    const liveWater = (j: number): boolean => {
      if (tiles[j] !== Tile.Water) return false;
      const b = this.basinOf[j] - 1;
      return b >= 0 && !this.dry[b] && !(frozen && this.zOf[b] === 0);
    };
    const shore = (i: number): number => {
      const x = i % W;
      const y = Math.floor((i % P) / W);
      if (x > 0 && liveWater(i - 1)) return i - 1;
      if (x < W - 1 && liveWater(i + 1)) return i + 1;
      if (y > 0 && liveWater(i - W)) return i - W;
      if (y < H - 1 && liveWater(i + W)) return i + W;
      return -1;
    };
    // Nunca hacia el agua (fase 6b): lo que tiene agua viva encima o toca el acuífero no se pica solo.
    const diggable = (j: number): boolean => TILE_INFO[tiles[j]].solid && TILE_INFO[tiles[j]].digTime > 0 && this.obras.riesgo(j) === 0;
    const cost = new Int32Array(N).fill(-1);
    const prev = new Int32Array(N).fill(-1);
    // Cola por costo (Dial): cubetas de casillas.
    const buckets: number[][] = [[]];
    const push = (j: number, c: number, from: number): void => {
      if (cost[j] >= 0 && cost[j] <= c) return;
      cost[j] = c;
      prev[j] = from;
      while (buckets.length <= c) buckets.push([]);
      buckets[c].push(j);
    };
    const ag = sim.agents;
    // El camino sale de los que tienen sed (los que no llegan a ninguna orilla viva). Antes salía de todos: si alguno ya
    // bebía, la orilla más barata era la suya (costo 0) y el "camino" no tenía ni una casilla, así que quien quedó
    // encerrado (un derrumbe que tapó la boca de los nichos) moría de sed con el camino "hecho". Sin nadie con sed, de todos.
    let seeded = false;
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] !== Activity.Dead && (this.thirst[a] ?? 0) > 0) (push(ag.pos[a], 0, -1), (seeded = true));
    }
    if (!seeded)
      for (let k = 0; k < ag.n0Count; k++) {
        const a = ag.n0[k];
        if (ag.activity[a] !== Activity.Dead) push(ag.pos[a], 0, -1);
      }
    let goal = -1;
    for (let c = 0; c < buckets.length && goal < 0; c++) {
      const q = buckets[c];
      for (let qi = 0; qi < q.length; qi++) {
        const i = q[qi];
        if (cost[i] !== c) continue;
        if (shore(i) >= 0) {
          goal = i;
          break;
        }
        const x = i % W;
        const y = Math.floor((i % P) / W);
        const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
        for (const j of nb) {
          if (j < 0) continue;
          if (m.walkable(j)) push(j, c, i);
          else if (diggable(j)) push(j, c + 1, i);
        }
        for (const j of [i - P, i + P]) {
          if (j < 0 || j >= N) continue;
          if (tiles[i] === Tile.Stair && tiles[j] === Tile.Stair) push(j, c, i);
          else if ((m.walkable(i) || diggable(i)) && (tiles[j] === Tile.Open || tiles[j] === Tile.Stair || diggable(j))) push(j, c + 3, i);
        }
      }
    }
    if (goal < 0) {
      if (!desperate && !encerrados) sim.say("No hay camino hasta agua con agua: todas las cuencas a mano están secas o heladas.");
      return -1;
    }
    const marked: number[] = [];
    for (let i = goal; prev[i] >= 0; i = prev[i]) {
      const p = prev[i];
      const vertical = Math.abs(i - p) === P;
      if (vertical) {
        for (const j of [p, i])
          if (tiles[j] !== Tile.Stair && m.marks[j] !== Mark.Stair) {
            sim.designate(m.xOf(j), m.yOf(j), m.xOf(j), m.yOf(j), m.zOf(j), Mark.Stair);
            if (m.marks[j] === Mark.Stair) marked.push(j);
          }
      } else if (diggable(i) && m.marks[i] === Mark.None) {
        sim.designate(m.xOf(i), m.yOf(i), m.xOf(i), m.yOf(i), m.zOf(i), Mark.Dig);
        if (m.marks[i] !== Mark.None) marked.push(i);
      }
    }
    // Casillas ya marcadas en el camino (por el jugador): también cuentan como obra.
    for (let i = goal; i >= 0; i = prev[i]) if (m.marks[i] !== Mark.None && !marked.includes(i)) marked.push(i);
    const b = this.basinOf[shore(goal)] - 1;
    this.route = marked.sort((x, y) => x - y);
    this.closeThirstCard();
    if (marked.length > 0 && encerrados) {
      sim.say(`Hay quien quedó encerrado sin agua: los demás cavan para sacarlo (${marked.length} ${marked.length === 1 ? "casilla" : "casillas"}).`);
    } else if (encerrados) {
      // Nada que marcar (ya estaba): sin aviso.
    } else if (marked.length > 0 && desperate) {
      sim.say(`Desesperados, los demás empezaron a cavar hacia ${this.nameOf(b)}: ${marked.length} casillas.`);
      sim.addCard({
        title: "Cavan hacia el agua por su cuenta",
        text: `Después de una muerte por sed, los enanos marcaron solos el camino más corto hasta ${this.nameOf(b)} (${marked.length} casillas). Mientras lo caven, nadie más morirá de sed.`,
        options: [],
        gravity: "mala",
        cause: "Nadie abrió camino al agua y la sed se llevó a uno.",
        source: THIRST_CARD_SOURCE,
      });
    } else if (marked.length > 0) sim.say(`Marcaron el camino a ${this.nameOf(b)}: ${marked.length} casillas por cavar. Mientras lo caven, nadie morirá de sed.`);
    else sim.say(`Ya hay camino hasta ${this.nameOf(b)}.`);
    return marked.length;
  }

  /** "El agua más cercana está en el nivel −1, a unas 14 casillas al este del campamento." */
  nearestText(): string {
    const sim = this.sim;
    const m = sim.map;
    const ag = sim.agents;
    let from = -1;
    // Desde uno que tiene sed (el aviso es por ellos); si nadie, desde el primero vivo.
    for (let k = 0; k < ag.n0Count && from < 0; k++) if (ag.activity[ag.n0[k]] !== Activity.Dead && (this.thirst[ag.n0[k]] ?? 0) > 0) from = ag.pos[ag.n0[k]];
    for (let k = 0; k < ag.n0Count && from < 0; k++) if (ag.activity[ag.n0[k]] !== Activity.Dead) from = ag.pos[ag.n0[k]];
    if (from < 0) return "";
    const fx = m.xOf(from);
    const fy = m.yOf(from);
    const fz = m.zOf(from);
    let best = -1;
    let bd = Infinity;
    for (let i = 0; i < m.size; i++) {
      if (m.tiles[i] !== Tile.Water) continue;
      const b = this.basinOf[i] - 1;
      if (b >= 0 && this.dry[b]) continue;
      const d = Math.abs(m.xOf(i) - fx) + Math.abs(m.yOf(i) - fy) + Math.abs(m.zOf(i) - fz) * 8;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best < 0) return "";
    const dx = m.xOf(best) - fx;
    const dy = m.yOf(best) - fy;
    const z = m.zOf(best);
    const dist = Math.abs(dx) + Math.abs(dy);
    const dir = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? "al este" : "al oeste") : dy >= 0 ? "al sur" : "al norte";
    const where = z === 0 ? "en la superficie" : `en el nivel −${z}`;
    return `El agua más cercana está ${where}, a unas ${dist} casillas ${dist === 0 ? "" : dir}${dist === 0 ? "justo debajo" : ""}.`.replace("  ", " ").replace(" .", ".");
  }

  // ---------------------------------------------------------------- pesca

  /** Pone o quita un puesto de pesca en la casilla de agua (x, y, z). */
  setPost(x: number, y: number, z: number, on: boolean): void {
    const m = this.sim.map;
    if (!m.inBounds(x, y, z)) return;
    const i = m.idx(x, y, z);
    const k = this.posts.indexOf(i);
    if (!on) {
      if (k >= 0) {
        this.posts.splice(k, 1);
        const id = this.st.jobs.jobAt[i];
        if (id >= 0 && this.st.jobs.kind[id] === JOB_FISH) cancelJob(this.sim, this.st, id);
        this.version++;
      }
      return;
    }
    if (k >= 0 || m.tiles[i] !== Tile.Water) return;
    const b = this.basinAt(i);
    if (b < 0 || this.fishWhyNot(b) !== "") {
      this.sim.say(b < 0 ? "Ahí no hay agua para pescar." : `No se puede pescar ahí: ${this.fishWhyNot(b).toLowerCase()}`);
      return;
    }
    if (this.posts.length >= MAX_POSTS) {
      this.sim.say(`Ya hay ${MAX_POSTS} puestos de pesca: quita uno para poner otro.`);
      return;
    }
    this.posts.push(i);
    this.version++;
    this.sim.say(`Puesto de pesca en ${this.nameOf(b)}: se pesca cuando falta comida y se deja la mitad de los peces.`);
  }

  /** Cada FISH_PERIOD ticks: abre o suelta los trabajos de pesca de los puestos. */
  runFishing(): void {
    if (this.posts.length === 0) return;
    this.ensure();
    const sim = this.sim;
    const st = this.st;
    const jobs = st.jobs;
    const m = sim.map;
    const alive = sim.agents.livingDetailed();
    const season = dateOf(sim.tick).season;
    const cold = climateOf(sim).cold[season];
    const known = sim.saber?.unlocked("caza") ?? true;
    const hook = this.pescaHook;
    const want = alive > 0 && sim.stock.food < alive * (hook ? hook.metaDias() : FISH_TARGET_DAYS);
    for (const p of this.posts) {
      const b = this.basinOf[p] - 1;
      const id = jobs.jobAt[p];
      const mine = id >= 0 && jobs.kind[id] === JOB_FISH;
      const ok = b >= 0 && known && want && !this.dry[b] && !(cold && this.zOf[b] === 0) && this.fish[b] * 2 > this.fishMax[b] && hasShore(m, p) && (!hook || hook.puede(p));
      if (mine) {
        if (!ok && jobs.claim[id] < 0) cancelJob(sim, st, id);
        continue;
      }
      if (ok && id < 0) jobs.create(p, JOB_FISH);
    }
  }

  /** Termina una pesca en la casilla t (el trabajo ya salió del tablero). */
  completeFish(t: number, a: number): void {
    const sim = this.sim;
    const b = this.basinAt(t);
    if (b < 0 || this.dry[b] || this.fish[b] <= 0) return;
    // Lo que trae el viaje baja con los peces que quedan: la sobrepesca se nota antes de vaciar la cuenca.
    const lote = Math.min(this.fish[b], fishBatch(this.fish[b], this.fishMax[b]));
    // La pesca por su cuenta: la orilla pescada todos los días da menos (y descansa; ver systems/pesca-sola.ts).
    const batch = this.pescaHook ? Math.max(0, Math.min(lote, this.pescaHook.pesco(t, lote))) : lote;
    if (batch <= 0) return;
    this.fish[b] -= batch;
    // VIS6-11: la tanda más grande que se recuerda queda en la crónica (no la primera pesca; como mucho una por año).
    if (batch > this.pezMax) {
      const anio = dateOf(sim.tick).year;
      if (this.pezMax > 0 && anio !== this.pezAnio) {
        const p = sim.agents.nameId[a];
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: p, s: "agua:pez", x: PEZ_GRANDE(sim.names[p] ?? "Alguien", batch) });
        this.pezAnio = anio;
      }
      this.pezMax = batch;
    }
    let food = batch * FISH_FOOD;
    if (sim.saber?.unlocked("arpon") === true) {
      const extra = this.arpon(a, batch);
      // Fase 6b: la primera pesca con arpón de hueso, con su momento y su línea en la crónica.
      if (extra > 0) vistaOf(sim)?.usar("arpon", a, t);
      food += extra;
    }
    if ((sim.people?.skillLevel(sim.agents.nameId[a], SKILL_PESCA) ?? 0) >= FORAGE_SKILL_BONUS_LEVEL) food++;
    sim.stock.food += food;
    this.fishStock += food;
    sim.people?.addThought(sim.agents.nameId[a], "termino_trabajo");
  }

  /**
   * Fase 6e, tajada 3: el arpón da una ración más si quien pesca lo sabe hacer y tiene punta (su herramienta de piedra
   * tallada, stoneage.ts). Con un pez grande (tanda de ARPON_PEZ_GRANDE o más) y sin cuerda (Cuerda trenzada), uno de
   * cada ARPON_PIERDE se lleva el arpón: no hay ración de más y se pierde la herramienta.
   */
  private arpon(a: number, batch: number): number {
    const sim = this.sim;
    const sab = saberOf(sim);
    const p = sim.agents.nameId[a];
    if (sab && !sab.knows(p, ARPON_IDX)) return 0;
    // Fase 6g: el arpón es una pieza de la elaboración (de hueso, en la mano); sin ella, la herramienta de antes.
    const herr = stoneAgeSystemOf(sim)?.herr;
    const st = stoneAgeOf(sim);
    if (herr ? !herr.arpon(a) : !st || a >= st.toolDur.length || st.toolDur[a] <= 0) return 0;
    const cuerda = !sab || sab.knows(p, CUERDA_IDX);
    if (!cuerda && batch >= ARPON_PEZ_GRANDE && sim.stream("arpon").int(ARPON_PIERDE) === 0) {
      if (herr) herr.perderArpon(a);
      else if (st) st.toolDur[a] = 0;
      sim.say(ARPON_PERDIDO(sim.names[p] ?? "un pescador"));
      return 0;
    }
    return 1;
  }

  // ---------------------------------------------------------------- guardado

  private toBlock(): SavedBlock {
    const thirst: [number, number][] = [];
    const nA = Math.min(this.thirst.length, this.sim.agents.count);
    for (let a = 0; a < nA; a++) if (this.thirst[a] > 0) thirst.push([a, this.thirst[a]]);
    return {
      v: AGUA_FORMAT,
      seq: this.built ? this.seq : -1,
      rep: Array.from(this.rep),
      level: Array.from(this.level),
      fish: Array.from(this.fish),
      dry: Array.from(this.dry),
      warned: Array.from(this.warned),
      lastLoss: Array.from(this.lastLoss),
      posts: this.posts.slice(),
      fishStock: this.fishStock,
      thirst,
      flags: this.flags,
      route: this.route.slice(),
      card: this.thirstCard,
      cardDay: this.cardDay,
      juice: this.juice,
      half: Array.from(this.half.subarray(0, nA)).flatMap((v, a) => (v ? [a] : [])),
      ...(this.pezMax > 0 ? { pezMax: this.pezMax, pezAnio: this.pezAnio } : {}),
      ...this.bebedoresBajos(),
    };
  }

  /** Los bebedores de las cuencas bajas o secas (campo `dk`), o nada. */
  private bebedoresBajos(): { dk?: [number, number][] } {
    const dk: [number, number][] = [];
    for (let b = 0; b < this.n && b < this.drinkers.length; b++)
      if (this.drinkers[b] > 0 && this.cap[b] > 0 && (this.dry[b] || this.level[b] * 100 < this.cap[b] * LOW_PCT)) dk.push([b, this.drinkers[b]]);
    return dk.length ? { dk } : {};
  }

  serialize(): ArrayBuffer {
    // Sin armar el índice (la huella llama esto a menudo): lo pendiente de una carga se guarda tal cual.
    const o = this.pending ?? this.toBlock();
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  /** Carga el bloque: lo que no depende del índice ya; lo de las cuencas, en el primer armado (`ensure`). */
  restore(buf: ArrayBuffer): void {
    const o = parseAguaBlob(buf);
    this.posts = o.posts.filter((p) => Number.isInteger(p) && p >= 0 && p < this.sim.map.size).slice(0, MAX_POSTS);
    this.fishStock = Math.max(0, o.fishStock | 0);
    this.flags = o.flags | 0;
    this.thirst = new Uint8Array(Math.max(this.sim.agents.capacity, 1));
    for (const [a, d] of o.thirst) if (Number.isInteger(a) && a >= 0 && a < this.thirst.length) this.thirst[a] = Math.max(0, Math.min(250, d | 0));
    this.half = new Uint8Array(this.thirst.length);
    for (const a of o.half ?? []) if (Number.isInteger(a) && a >= 0 && a < this.half.length) this.half[a] = 1;
    this.route = (o.route ?? []).filter((i) => Number.isInteger(i) && i >= 0 && i < this.sim.map.size);
    this.thirstCard = typeof o.card === "number" ? o.card : -1;
    this.cardDay = typeof o.cardDay === "number" ? o.cardDay : -1;
    this.juice = Math.max(0, (o.juice ?? 0) | 0);
    this.pezMax = Math.max(0, (o.pezMax ?? 0) | 0);
    this.pezAnio = (o.pezAnio ?? -1) | 0;
    if (o.seq >= 0) this.pending = o;
  }
}

/** Valida un bloque "agua" (lanza si está dañado). */
export function parseAguaBlob(buf: ArrayBuffer): SavedBlock {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<SavedBlock>;
  if (!o || typeof o !== "object" || o.v !== AGUA_FORMAT) throw new Error("bloque del agua inválido");
  const arr = (v: unknown) => (Array.isArray(v) ? (v as number[]) : []);
  const rep = arr(o.rep);
  const n = rep.length;
  const fit = (v: unknown) => {
    const a = arr(v).slice(0, n);
    while (a.length < n) a.push(0);
    return a;
  };
  return {
    v: AGUA_FORMAT,
    seq: typeof o.seq === "number" ? o.seq : -1,
    rep,
    level: fit(o.level),
    fish: fit(o.fish),
    dry: fit(o.dry),
    warned: fit(o.warned),
    lastLoss: fit(o.lastLoss),
    posts: arr(o.posts),
    fishStock: typeof o.fishStock === "number" ? o.fishStock : 0,
    thirst: Array.isArray(o.thirst) ? (o.thirst as [number, number][]).filter((p) => Array.isArray(p) && p.length === 2) : [],
    flags: typeof o.flags === "number" ? o.flags : 0,
    route: arr(o.route),
    card: typeof o.card === "number" ? o.card : -1,
    cardDay: typeof o.cardDay === "number" ? o.cardDay : -1,
    juice: typeof o.juice === "number" ? o.juice : 0,
    half: arr(o.half),
    ...(typeof o.pezMax === "number" && o.pezMax > 0 ? { pezMax: o.pezMax, pezAnio: typeof o.pezAnio === "number" ? o.pezAnio : -1 } : {}),
    ...(Array.isArray(o.dk) && o.dk.length ? { dk: (o.dk as [number, number][]).filter((p) => Array.isArray(p) && p.length === 2) } : {}),
  } as SavedBlock;
}

// ------------------------------------------------------------------ ayudas

function clampInt(v: number, lo: number, hi: number): number {
  v = Number.isFinite(v) ? Math.floor(v) : lo;
  return v < lo ? lo : v > hi ? hi : v;
}

/** Marca provisoria de orilla en `basinOf` (mayor que el tope de cuencas, en una casilla que no es agua). */
const RIM_MARK = 0xffff;

const cap0 = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** Clase de una cuenca por su nivel, su tamaño y el lugar. */
export function kindOf(z: number, tiles: number, river: boolean, caverns: readonly number[]): BasinKind {
  if (z === 0) return river && tiles >= RIVER_MIN ? BasinKind.Rio : BasinKind.Charca;
  if (tiles >= AQUIFER_MIN) return BasinKind.Acuifero;
  return caverns.includes(z) ? BasinKind.Caverna : BasinKind.Bolsa;
}

/** Peces que trae un viaje: 1 con la cuenca casi vacía, FISH_BATCH_MAX con la cuenca llena. */
export function fishBatch(fish: number, max: number): number {
  if (max <= 0 || fish <= 0) return 0;
  return 1 + Math.floor(((FISH_BATCH_MAX - 1) * fish) / max);
}

/** "muchos peces", "pocos peces", "casi ninguno". */
export function fishWords(fish: number, max: number): string {
  if (max <= 0) return "sin peces";
  const p = (fish * 100) / max;
  return p >= 60 ? "muchos peces" : p >= 25 ? "pocos peces" : "casi ningún pez";
}

/** Día de sed en que muere la persona (THIRST_DEATH_DAYS + 0..3, por una huella fija: sin azar). */
function thirstDeathDay(sim: Sim, pid: number): number {
  const h = (Math.imul(pid + 3, 0x9e3779b1) ^ Math.imul((sim.seed | 0) + 11, 0x85ebca6b)) >>> 0;
  return THIRST_DEATH_DAYS + ((h >>> 11) % 4);
}

/** ¿El agua p tiene una orilla caminable (4 vecinos del nivel)? */
function hasShore(m: GameMap, p: number): boolean {
  const w = m.w;
  const plane = w * m.h;
  const x = p % w;
  const y = Math.floor((p % plane) / w);
  return (x > 0 && m.walkable(p - 1)) || (x < w - 1 && m.walkable(p + 1)) || (y > 0 && m.walkable(p - w)) || (y < m.h - 1 && m.walkable(p + w));
}

// ------------------------------------------------------------------ instalación

/**
 * Instala el agua: el módulo, el trabajo de pesca, la orden "fish", los sistemas (la pasada del día y los puestos) y
 * el guardado. Los bancales (huertos.ts, que se instala después) le dicen qué casillas sembradas riega (`farmTiles`).
 */
export function installAgua(sim: Sim, st: SystemsState, pf: PathFinder): Agua {
  const aq = new Agua(sim, st, pf);
  modules.set(sim, aq);
  const blob = sim.restoreBlobs?.[AGUA_BLOB];
  if (blob) {
    aq.restore(blob);
    delete sim.restoreBlobs![AGUA_BLOB];
  }
  aq.thirst = aq.thirst.length >= sim.agents.capacity ? aq.thirst : new Uint8Array(sim.agents.capacity);
  st.jobs.custom[JOB_FISH] = {
    ticks: FISH_TICKS,
    complete: (_id, t, a) => aq.completeFish(t, a),
    label: (w) => (w ? "Pescando a mano" : "Yendo a pescar"),
  };
  sim.onCommand("fish", (_s, c: Command) => {
    // Con `act` es la pesca por su cuenta (Quitar, No aquí, Permitir: systems/pesca-sola.ts).
    if (c.type === "fish" && !c.act) aq.setPost(c.x, c.y, c.z, !!c.on);
  });
  sim.onCommand("water_path", () => {
    aq.openPath();
  });
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") aq.onChoose(c.card, c.option);
  });
  st.juiceHook = (_a, n) => aq.addJuice(n);
  sim.addSystem({ name: "agua", period: TICKS_PER_DAY, offset: 13, run: () => aq.day() });
  sim.addSystem({ name: "pesca", period: FISH_PERIOD, offset: 17, run: () => aq.runFishing() });
  sim.saveHooks.set(AGUA_BLOB, () => aq.serialize());
  // CIE6-02: el índice de cuencas se rehace al final de cada tick (si cambió el agua), no cuando alguien lo mira
  // (`farmBasin`, `info`, `levelStates`, `fuenteAgua` desde la pantalla): rehacerlo hereda niveles por representante,
  // así que adelantarlo al mirar cambiaba la partida. Cuesta una comparación por tick.
  sim.settleHooks.push(() => aq.ensure());
  installAguaObras(sim, st, aq);
  return aq;
}

/** Fase 6b, segunda parte (agua-obras.ts): trabajos, órdenes, la filtración por horas y su bloque de guardado. */
function installAguaObras(sim: Sim, st: SystemsState, aq: Agua): void {
  const ob = aq.obras;
  const blob = sim.restoreBlobs?.[AGUA_OBRAS_BLOB];
  if (blob) {
    ob.restore(blob);
    delete sim.restoreBlobs![AGUA_OBRAS_BLOB];
  }
  st.jobs.custom[JOB_NASA] = { ticks: NASA_TICKS, complete: (_id, t, a) => ob.completeNasa(t, a), label: (w) => (w ? "Con la nasa" : "Yendo a la nasa") };
  st.jobs.custom[JOB_POZO] = { ticks: POZO_TICKS, complete: (_id, t, a) => ob.completePozo(t, a), label: (w) => (w ? "Cavando el pozo" : "Yendo al pozo") };
  st.jobs.custom[JOB_ACEQUIA] = { ticks: ACEQUIA_TICKS, complete: (_id, t, a) => ob.completeAcequia(t, a), label: (w) => (w ? "Cavando la acequia" : "Yendo a la acequia") };
  st.jobs.custom[JOB_CISTERNA] = { ticks: CISTERNA_TICKS, complete: (_id, t, a) => ob.completeCisterna(t, a), label: (w) => (w ? "Cavando la cisterna" : "Yendo a la cisterna"), n1: true };
  st.jobs.custom[JOB_DESAGUE] = { ticks: DESAGUE_TICKS, complete: (_id, t, a) => ob.completeDesague(t, a), label: (w) => (w ? "Cavando el desagüe" : "Yendo a cavar el desagüe") };
  st.jobs.custom[JOB_TAPAR] = { ticks: TAPAR_TICKS, complete: (_id, t, a) => ob.completeTapar(t, a), label: (w) => (w ? "Tapando la grieta" : "Corriendo a tapar la grieta") };
  sim.onCommand("designate", (_s, c: Command) => {
    if (c.type === "designate") ob.onDesignate(c);
  });
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") ob.onChoose(c.card, c.option);
  });
  sim.onCommand("agua", (_s, c: Command) => {
    if (c.type !== "agua" || ![c.x, c.y, c.z].every(Number.isInteger) || !sim.map.inBounds(c.x, c.y, c.z)) return;
    const i = sim.map.idx(c.x, c.y, c.z);
    if (c.act === "nasa") ob.setNasa(i, c.on !== false);
    else if (c.act === "pozo") ob.setPozo(i, c.on !== false);
    else if (c.act === "picar") ob.confirmar(i);
    else if (c.act === "tapar") {
      const br = ob.brechas.find((b) => b.pos === i || b.flooded.includes(i));
      if (br) ob.tapar(br);
    } else if (c.act === "cisterna") ob.setCisterna(i, c.on !== false);
    else if (c.act === "desague") {
      const br = ob.brechaEn(i);
      if (br) ob.desaguar(br);
    }
  });
  sim.onCommand("canal", (_s, c: Command) => {
    if (c.type === "canal" && [c.x0, c.y0, c.x1, c.y1, c.z].every(Number.isInteger)) ob.trazar(c.x0, c.y0, c.x1, c.y1, c.z);
  });
  // Lo cavado con agua detrás (confirmado) abre la filtración.
  const prev = st.digHook;
  st.digHook = (t, a, i, mat) => {
    prev?.(t, a, i, mat);
    ob.dug(i);
  };
  sim.addSystem({ name: "filtracion", period: HOUR_TICKS, offset: 19, run: () => ob.hora() });
  sim.saveHooks.set(AGUA_OBRAS_BLOB, () => ob.serialize());
}

// ------------------------------------------------------------------ fase 11, tramo 11b (src/core/sucio)

/**
 * La suciedad por cuenca (diseño "Fase 11", fila 11b): el módulo del humo y el agua sucia se engancha aquí al abrirse.
 * `bebio(a, b)`: el colono `a` bebió hoy de la cuenca `b` (enferma si está sucia). `peces(b)`: true si la cuenca está
 * tan sucia que sus peces mueren (el gancho los baja; la pasada no los repone). Sin gancho, el agua de siempre.
 */
export interface SucioAguaHook {
  bebio(a: number, b: number): void;
  peces(b: number): boolean;
}
const sucioAgua = new WeakMap<Agua, SucioAguaHook>();
export function ponerSucioAgua(agua: Agua, h: SucioAguaHook): void {
  sucioAgua.set(agua, h);
}
