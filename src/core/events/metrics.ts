/**
 * Métricas de la colonia (EXP-08): todas las `Metrica` de src/content/types.ts, en enteros.
 *
 * Costo:
 *  - Lo que depende de los colonos (población, ánimo, crisis, hambre, sueño, muertes) es un recorrido
 *    O(colonos) sin crear objetos.
 *  - Lo que depende del mapa (huertos, escaleras, casillas excavadas, sala mayor, agua expuesta) se
 *    recalcula solo si cambió `map.version` o alguien marcó el mapa como sucio (huertos, efectos), y
 *    como mucho cada MAP_SCAN_MIN_TICKS. La sala mayor es un relleno por inundación de las casillas
 *    abiertas de cada nivel bajo tierra, con arreglos reutilizados.
 *  - Fase 6c (PERF-MAPA-02): las cuentas van por bloques de 16 × 16 × 1 (`cFarm`, `cStair`, `cDug`, `cExposed`,
 *    `cFloor`). Cada `refresh` lee el registro de casillas tocadas del mapa (`GameMap.tileLog`) y marca sus bloques
 *    (y los vecinos, por el agua expuesta); el recorrido recuenta solo esos bloques y el nivel se suma de sus bloques.
 *    La sala mayor recorre solo los bloques con suelo. Solo si el registro se desbordó se recuenta todo. Qué niveles
 *    se actualizan y cuándo es lo mismo que antes (el registro de caminabilidad y `markDirty`), así que los valores
 *    son idénticos a los del recorrido casilla por casilla.
 *
 * Definiciones:
 *  - sala_mayor: mayor grupo de casillas de suelo (abiertas o huerto, no escaleras), conexas en
 *    4 direcciones dentro de un mismo nivel z ≥ 1. Las escaleras y la roca la parten.
 *  - vano_mayor (autonomía, tramo 2, "Columnas que sostienen"): el mayor grupo conexo (4 direcciones, un nivel z ≥ 1)
 *    de casillas de suelo (abiertas o huerto) que quedan a más de APOYO_PASOS (2) pasos de todo apoyo: roca, tierra,
 *    mena, hongos, un muro o una columna (systems/columnas.ts; el agua no sostiene). Lo calcula la misma pasada del
 *    nivel que la sala mayor (solo los niveles que cambiaron, solo los bloques con suelo): cada casilla de suelo mira
 *    a lo sumo 24 vecinas y sale en la primera que sostiene. Es lo que miran el derrumbe y su encargo.
 *  - agua_expuesta: casillas caminables en z ≥ 1 con agua en alguna de sus 4 vecinas.
 *  - casillas_excavadas: casillas caminables en z ≥ 1 (el mapa nace macizo bajo tierra) menos las
 *    que abrió un evento (cavernas).
 *  - profundidad_max: el z más hondo con escalera o con un colono vivo (nunca baja).
 *  - duermen_bajo_tierra: % de colonos vivos cuyo último sueño fue en z ≥ 1 (0 si nadie durmió).
 *  - muertes_recientes: muertes en los últimos 5 días.
 *  - lugar_libre: cupo de lugar del módulo de personas (people/life.ts, housingFor) menos la población.
 *  - sin_pareja: adultos de 18 a 45 sin pareja que no tienen con quién formar familia (People.lonelyAdults).
 *  - familias_posibles: parejas en edad fértil + pares posibles entre solteros fértiles (People.familyOutlook).
 *  - faltan_familias: sin_pareja + max(0, FAMILIAS_META − familias_posibles).
 *  - faltan_manos: faltan_familias, y al menos MANOS_COLONIA_CHICA con menos de ARRIVALS_SMALL_POP habitantes. Los
 *    migrantes llegan si es ≥ 1 y vienen tantos como diga (con el tope del efecto y del lugar libre).
 */
import type { Sim } from "../sim";
import { Activity } from "../agents";
import { Tile, TILE_INFO, TILE_LOG_SIZE } from "../map";
import { TICKS_PER_DAY, dateOf } from "../calendar";
import type { Metrica } from "../../content/types";
import { DIRECTOR_PRESETS } from "../../content/director";
import type { People } from "../people";
import { housingFor } from "../people/life";
import type { EventsState } from "./state";
import { ANILLOS } from "../systems/columnas";

export const METRICAS: readonly Metrica[] = [
  "dia",
  "anio",
  "comida",
  "piedra",
  "mineral",
  "poblacion",
  "huertos",
  "escaleras",
  "profundidad_max",
  "casillas_excavadas",
  "sala_mayor",
  "agua_expuesta",
  "animo_medio",
  "animo_min",
  "en_crisis",
  "heridos",
  "muertes",
  "muertes_recientes",
  "dias_sin_hambre",
  "anios_con_excedente",
  "artefactos",
  "duermen_bajo_tierra",
  "riqueza",
  "tension",
  "lugar_libre",
  "sin_pareja",
  "familias_posibles",
  "faltan_familias",
  "vano_mayor",
  "faltan_manos",
];
const METRIC_INDEX: Readonly<Record<Metrica, number>> = Object.fromEntries(METRICAS.map((m, i) => [m, i])) as Record<Metrica, number>;

/**
 * Familias que una colonia chica necesita para crecer sola (decisión "La colonia no crecía"): con menos, el director
 * deja venir migrantes aunque todos tengan con quién emparejarse en teoría.
 */
export const FAMILIAS_META = 2;
/**
 * Hasta esta población la colonia es chica y las llegadas la empujan (como la "intención de población" del narrador de
 * RimWorld): las plantillas que traen gente pesan al menos lo normal (director.ts) y "Gente de otro clan" viene aunque
 * no falten familias (faltan_manos). Era 12 y solo tocaba el peso; 36 desde "La población crece despacio" (2026-12-26).
 */
export const ARRIVALS_SMALL_POP = 36;
/** Con la colonia chica, cuántos migrantes pide como mínimo faltan_manos: una familia nueva. */
export const MANOS_COLONIA_CHICA = 2;
/** Mínimo de ticks entre dos recorridos del mapa. */
const MAP_SCAN_MIN_TICKS = 20;
/** Hambre (0..255) desde la que un colono "pasa hambre" (la ficha dice "Tiene hambre"). */
const HUNGRY_AT = 140;
const RECENT_DEATHS = 5 * TICKS_PER_DAY;

const M = METRIC_INDEX;
/** Campos de las cuentas por bloque: derivados del mapa, no van en el estado vivo (systems/vivo.ts). */
export const METRIC_CHUNK_FIELDS = ["cw", "ch", "cFarm", "cStair", "cDug", "cExposed", "cFloor", "cDirty", "dirtyList", "dirtyN", "recountAll", "tileSeq", "floodMin", "vanoSello", "vanoId"] as const;
// Copias locales de los valores de Tile: en los bucles calientes evitan leer el enum importado.
const OPEN: number = Tile.Open;
const FARM: number = Tile.Farm;
const STAIR: number = Tile.Stair;
const WATER: number = Tile.Water;
const HEARTH: number = Tile.Hearth;
/** ¿El tipo de casilla sostiene el techo? (lo macizo menos el agua; un tipo desconocido, sí) */
const SOSTIENE = (() => {
  const a = new Uint8Array(256).fill(1);
  for (let t = 0; t < TILE_INFO.length; t++) a[t] = TILE_INFO[t].solid && t !== Tile.Water ? 1 : 0;
  return a;
})();
/** Lado de los bloques de las cuentas del mapa (como los de path/). */
const CB = 16;
const CB_SHIFT = 4;

export class ColonyMetrics {
  /** No readonly: una partida guardada antes de una métrica nueva trae un arreglo más corto (se alarga al cargar). */
  v = new Int32Array(METRICAS.length);
  /** Colonos N0 vivos en orden de agente: agente y persona (los N1 no protagonizan cartas ni relatos). */
  rosterAgent = new Int32Array(64);
  rosterPerson = new Int32Array(64);
  rosterN = 0;
  /** Persona → agente N0 vivo (-1 = ninguno o N1). */
  personAgent = new Int32Array(64).fill(-1);
  /** Hambrientos en la última medición. */
  hungry = 0;
  /** Una casilla de la sala mayor (o -1). */
  bigRoomSeed = -1;
  /** Una casilla del mayor vano sin apoyo (o -1): ahí apunta el derrumbe. */
  bigVanoSeed = -1;

  private lastTick = -1;
  private mapVersion = -1;
  private lastScan = -1_000_000;
  /** Niveles por recorrer (bit z; todos los bits = todo el mapa). */
  private dirtyAll = true;
  private dirtyLevels = new Uint8Array(0);
  private lastSeq = -1;
  // Resultados por nivel z (solo se recalculan los niveles que cambiaron).
  private lvDug: Int32Array;
  private lvFarm: Int32Array;
  private lvStair: Int32Array;
  private lvExposed: Int32Array;
  private lvBest: Int32Array;
  private lvSeed: Int32Array;
  /** Mayor vano sin apoyo por nivel y una casilla suya (-1: ninguno). */
  private lvVano: Int32Array;
  private lvVanoSeed: Int32Array;
  /** Sellos del vano de un nivel: vanoId = sin apoyo, vanoId + 1 = ya contado (derivados, no se guardan). */
  private vanoSello: Uint32Array;
  private vanoId = 0;
  /** Sellos del relleno de la sala mayor, de un nivel (se reusan en todos). */
  private stamp: Uint32Array;
  private stampId = 0;
  private stack: Int32Array;
  // Cuentas por bloque de 16 × 16 × 1 (bloque = (z · ch + by) · cw + bx).
  private readonly cw: number;
  private readonly ch: number;
  private cFarm: Uint16Array;
  private cStair: Uint16Array;
  private cDug: Uint16Array;
  private cExposed: Uint16Array;
  /** Casillas de suelo (abiertas o huerto) del bloque: semillas de la sala mayor. */
  private cFloor: Uint16Array;
  /** Bloques por recontar (sello 1) y su lista. */
  private cDirty: Uint8Array;
  private dirtyList: Int32Array;
  private dirtyN = 0;
  /** Hay que recontar todos los bloques (al empezar o si el registro de casillas se desbordó). */
  private recountAll = true;
  private tileSeq = 0;

  constructor(
    readonly sim: Sim,
    readonly st: EventsState,
    readonly people: People | null,
  ) {
    const map = sim.map;
    this.stamp = new Uint32Array(map.w * map.h);
    const d = map.d;
    this.cw = (map.w + CB - 1) >> CB_SHIFT;
    this.ch = (map.h + CB - 1) >> CB_SHIFT;
    const nc = this.cw * this.ch * d;
    this.cFarm = new Uint16Array(nc);
    this.cStair = new Uint16Array(nc);
    this.cDug = new Uint16Array(nc);
    this.cExposed = new Uint16Array(nc);
    this.cFloor = new Uint16Array(nc);
    this.cDirty = new Uint8Array(nc);
    this.dirtyList = new Int32Array(64);
    this.dirtyLevels = new Uint8Array(d);
    this.lvDug = new Int32Array(d);
    this.lvFarm = new Int32Array(d);
    this.lvStair = new Int32Array(d);
    this.lvExposed = new Int32Array(d);
    this.lvBest = new Int32Array(d);
    this.lvSeed = new Int32Array(d).fill(-1);
    this.lvVano = new Int32Array(d);
    this.lvVanoSeed = new Int32Array(d).fill(-1);
    this.vanoSello = new Uint32Array(map.w * map.h);
    this.stack = new Int32Array(Math.max(1024, sim.map.w * sim.map.h));
  }

  get(m: Metrica): number {
    return this.v[M[m]];
  }

  /** El mapa cambió sin subir su versión (huertos) o por un efecto: el próximo refresh lo recorre (solo el nivel z, si se da). */
  markDirty(z?: number): void {
    if (z === undefined || z < 0 || z >= this.dirtyLevels.length) this.dirtyAll = true;
    else this.dirtyLevels[z] = 1;
  }

  /** Recalcula si cambió el tick (o siempre con `force`). Barato: ver la cabecera. */
  refresh(force = false): void {
    const sim = this.sim;
    if (!force && this.lastTick === sim.tick) return;
    this.lastTick = sim.tick;
    const map = sim.map;
    this.drainTileLog();
    if ((this.dirtyAll || this.dirtyLevels.includes(1) || map.version !== this.mapVersion) && (force || sim.tick - this.lastScan >= MAP_SCAN_MIN_TICKS)) this.scanMap();
    this.scanColonists();
    const v = this.v;
    const st = this.st;
    const d = dateOf(sim.tick);
    v[M.dia] = Math.floor(sim.tick / TICKS_PER_DAY) + 1;
    v[M.anio] = d.year;
    v[M.comida] = Math.floor(sim.stock.food);
    v[M.piedra] = Math.floor(sim.stock.stone);
    v[M.mineral] = Math.floor(sim.stock.ore);
    v[M.profundidad_max] = st.maxDepth;
    let heridos = 0;
    for (const [, inj] of st.injuries) if (inj.u > sim.tick) heridos++;
    v[M.heridos] = heridos;
    v[M.muertes] = st.deaths.size;
    let recent = 0;
    for (const [, t] of st.deaths) if (sim.tick - t < RECENT_DEATHS) recent++;
    v[M.muertes_recientes] = recent;
    v[M.dias_sin_hambre] = st.daysNoHunger;
    v[M.anios_con_excedente] = st.surplusYears;
    v[M.artefactos] = st.artifacts.length;
    const w = DIRECTOR_PRESETS.pesosRiqueza;
    v[M.riqueza] = Math.floor(
      v[M.comida] * w.comida +
        v[M.piedra] * w.piedra +
        v[M.mineral] * w.mineral +
        v[M.huertos] * w.huertos +
        v[M.casillas_excavadas] * w.casillas_excavadas +
        v[M.artefactos] * w.artefactos +
        v[M.poblacion] * w.poblacion,
    );
    // Tensión medida (jugabilidad.md §5.3).
    const pop = v[M.poblacion];
    let t = pop > 0 ? Math.floor((30 * this.hungry) / pop) : 0;
    if (v[M.animo_medio] < 0) t += Math.floor((-v[M.animo_medio] * 4) / 10);
    t += 10 * heridos + 20 * recent + Math.floor(st.tensionExtra / 100);
    v[M.tension] = t < 0 ? 0 : t > 100 ? 100 : t;
    // Demografía (migrantes del director): lugar libre según el cupo del módulo de personas (las casillas
    // abiertas bajo tierra, también las cavernas) y adultos sin nadie con quien formar familia.
    v[M.lugar_libre] = housingFor(v[M.casillas_excavadas] + st.natural) - pop;
    v[M.sin_pareja] = this.people ? this.people.lonelyAdults() : 0;
    if (this.people && pop > 0) {
      const f = this.people.familyOutlook();
      v[M.familias_posibles] = f.fertileCouples + f.possible;
    } else v[M.familias_posibles] = 0;
    v[M.faltan_familias] = pop > 0 ? v[M.sin_pareja] + Math.max(0, FAMILIAS_META - v[M.familias_posibles]) : 0;
    v[M.faltan_manos] = pop > 0 && pop < ARRIVALS_SMALL_POP ? Math.max(v[M.faltan_familias], MANOS_COLONIA_CHICA) : v[M.faltan_familias];
  }

  /** Colonos: población, ánimo, crisis, hambre, sueño, muertes nuevas y profundidad. */
  private scanColonists(): void {
    const sim = this.sim;
    const ag = sim.agents;
    const st = this.st;
    const people = this.people;
    const plane = sim.map.w * sim.map.h;
    if (this.rosterAgent.length < ag.count) {
      this.rosterAgent = new Int32Array(ag.capacity);
      this.rosterPerson = new Int32Array(ag.capacity);
    }
    if (this.personAgent.length < sim.names.length) this.personAgent = new Int32Array(Math.max(sim.names.length, this.personAgent.length * 2));
    this.personAgent.fill(-1);
    let n = 0;
    let moodSum = 0;
    let moodMin = 0;
    let crisis = 0;
    let hungry = 0;
    let slept = 0;
    let under = 0;
    let depth = st.maxDepth;
    const prevCrisis = st.crisis;
    let newCrisis: number[] | null = null;
    // Solo los N0 entran en la nómina (actores, censo de rasgos, relatos): los N1 no protagonizan cartas
    // (decisión "N1 real y barato"). De los N1 solo se cuentan población, hambre y muertes, en una pasada liviana.
    ag.tierLists();
    const n0 = ag.n0;
    for (let q = 0, n0n = ag.n0Count; q < n0n; q++) {
      const a = n0[q];
      const p = ag.nameId[a];
      if (ag.activity[a] === Activity.Dead) {
        if (p >= 0 && !st.deaths.has(p)) this.noteDeath(p);
        continue;
      }
      this.rosterAgent[n] = a;
      this.rosterPerson[n] = p;
      n++;
      if (p >= 0 && p < this.personAgent.length) this.personAgent[p] = a;
      const z = Math.floor(ag.pos[a] / plane);
      if (z > depth) depth = z;
      if (ag.hunger[a] >= HUNGRY_AT) hungry++;
      if (ag.activity[a] === Activity.Sleeping) st.sleep.set(a, z >= 1 ? 2 : 1);
      const s = st.sleep.get(a);
      if (s) {
        slept++;
        if (s === 2) under++;
      }
      if (people && p >= 0) {
        const m = people.mood(p);
        moodSum += m;
        if (n === 1 || m < moodMin) moodMin = m;
        if (people.inBreak(p)) {
          crisis++;
          (newCrisis ??= []).push(p);
          if (!prevCrisis.includes(p)) {
            st.dayLoss = true;
            st.adapt += Math.round(DIRECTOR_PRESETS.adaptacion.porCrisis * 1000);
          }
        }
      }
    }
    st.crisis = newCrisis ?? (prevCrisis.length ? [] : prevCrisis);
    this.rosterN = n;
    let pop = n;
    const n1 = ag.n1;
    for (let q = 0, n1n = ag.n1Count; q < n1n; q++) {
      const a = n1[q];
      if (ag.activity[a] === Activity.Dead) {
        const p = ag.nameId[a];
        if (p >= 0 && !st.deaths.has(p)) this.noteDeath(p);
        continue;
      }
      pop++;
      if (ag.hunger[a] >= HUNGRY_AT) hungry++;
    }
    this.hungry = hungry;
    if (hungry > 0) st.hungryToday = true;
    st.maxDepth = depth;
    const v = this.v;
    v[M.poblacion] = pop;
    v[M.animo_medio] = n > 0 ? Math.trunc(moodSum / n) : 0;
    v[M.animo_min] = moodMin;
    v[M.en_crisis] = crisis;
    v[M.duermen_bajo_tierra] = slept > 0 ? Math.floor((under * 100) / slept) : 0;
    v[M.profundidad_max] = depth;
  }

  private noteDeath(p: number): void {
    const st = this.st;
    st.deaths.set(p, this.sim.tick);
    st.dayLoss = true;
    st.adapt += Math.round(DIRECTOR_PRESETS.adaptacion.porMuerte * 1000);
  }

  /** Fase 6c-3: el mapa creció hacia abajo (src/core/marco): las cuentas por bloque y por nivel se agrandan y se rehacen. */
  private crecer(d: number): void {
    const nc = this.cw * this.ch * d;
    const u16 = (a: Uint16Array) => {
      const b = new Uint16Array(nc);
      b.set(a.subarray(0, Math.min(a.length, nc)));
      return b;
    };
    const i32 = (a: Int32Array, fill = 0) => {
      const b = new Int32Array(d).fill(fill);
      b.set(a.subarray(0, Math.min(a.length, d)));
      return b;
    };
    this.cFarm = u16(this.cFarm);
    this.cStair = u16(this.cStair);
    this.cDug = u16(this.cDug);
    this.cExposed = u16(this.cExposed);
    this.cFloor = u16(this.cFloor);
    this.cDirty = new Uint8Array(nc);
    this.dirtyN = 0;
    this.recountAll = true;
    const dl = new Uint8Array(d);
    dl.set(this.dirtyLevels.subarray(0, Math.min(d, this.dirtyLevels.length)));
    this.dirtyLevels = dl;
    this.lvDug = i32(this.lvDug);
    this.lvFarm = i32(this.lvFarm);
    this.lvStair = i32(this.lvStair);
    this.lvExposed = i32(this.lvExposed);
    this.lvBest = i32(this.lvBest);
    this.lvSeed = i32(this.lvSeed, -1);
    this.lvVano = i32(this.lvVano);
    this.lvVanoSeed = i32(this.lvVanoSeed, -1);
    this.dirtyAll = true;
  }

  /** Lee el registro de casillas tocadas del mapa y marca sus bloques (y los de al lado: el agua expuesta mira vecinos). */
  private drainTileLog(): void {
    const map = this.sim.map as { tileLog?: Int32Array; tileSeq?: number } & Sim["map"];
    const seq = map.tileSeq;
    if (seq === undefined || !map.tileLog) {
      this.recountAll = true;
      return;
    }
    if (this.recountAll || seq - this.tileSeq > TILE_LOG_SIZE) {
      this.recountAll = true;
      this.tileSeq = seq;
      return;
    }
    const log = map.tileLog;
    const w = map.w, h = map.h;
    for (let k = this.tileSeq; k < seq; k++) {
      const i = log[k & (TILE_LOG_SIZE - 1)];
      const x = i % w;
      const r = (i - x) / w;
      const y = r % h;
      const z = (r - y) / h;
      const bx = x >> CB_SHIFT, by = y >> CB_SHIFT;
      const base = z * this.ch;
      this.touch((base + by) * this.cw + bx);
      const lx = x & (CB - 1), ly = y & (CB - 1);
      if (lx === 0 && bx > 0) this.touch((base + by) * this.cw + bx - 1);
      if (lx === CB - 1 && bx + 1 < this.cw) this.touch((base + by) * this.cw + bx + 1);
      if (ly === 0 && by > 0) this.touch((base + by - 1) * this.cw + bx);
      if (ly === CB - 1 && by + 1 < this.ch) this.touch((base + by + 1) * this.cw + bx);
    }
    this.tileSeq = seq;
  }

  private touch(c: number): void {
    if (this.cDirty[c] !== 0) return;
    this.cDirty[c] = 1;
    if (this.dirtyN === this.dirtyList.length) {
      const l = new Int32Array(this.dirtyList.length * 2);
      l.set(this.dirtyList);
      this.dirtyList = l;
    }
    this.dirtyList[this.dirtyN++] = c;
  }

  /** Recuenta los bloques tocados (o todos). */
  private recountChunks(): void {
    if (this.recountAll) {
      this.recountAll = false;
      for (let k = 0; k < this.dirtyN; k++) this.cDirty[this.dirtyList[k]] = 0;
      this.dirtyN = 0;
      const nc = this.cFarm.length;
      for (let c = 0; c < nc; c++) this.countChunk(c);
      return;
    }
    for (let k = 0; k < this.dirtyN; k++) {
      const c = this.dirtyList[k];
      this.cDirty[c] = 0;
      this.countChunk(c);
    }
    this.dirtyN = 0;
  }

  /** Cuentas de un bloque: huertos, escaleras, excavadas, agua expuesta y suelo (las mismas reglas que antes por casilla). */
  private countChunk(c: number): void {
    const map = this.sim.map;
    const tiles = map.tiles;
    const w = map.w, h = map.h, cw = this.cw;
    const bx = c % cw;
    const r = (c - bx) / cw;
    const by = r % this.ch;
    const z = (r - by) / this.ch;
    const x0 = bx << CB_SHIFT, y0 = by << CB_SHIFT;
    const x1 = Math.min(w, x0 + CB), y1 = Math.min(h, y0 + CB);
    const base = z * w * h;
    let farms = 0, stairs = 0, dug = 0, exposed = 0, floor = 0;
    for (let y = y0; y < y1; y++) {
      const row = base + y * w;
      for (let x = x0; x < x1; x++) {
        const i = row + x;
        const t = tiles[i];
        // Una hoguera también es lugar abierto: el cupo de people.ts cuenta toda casilla no sólida (AUD3-14 #21).
        if (t === HEARTH) {
          if (z > 0) dug++;
          continue;
        }
        if (t !== OPEN && t !== FARM && t !== STAIR) continue;
        if (t === FARM) farms++;
        else if (t === STAIR) stairs++;
        if (t !== STAIR) floor++;
        if (z === 0) continue;
        dug++;
        if (
          (x > 0 && tiles[i - 1] === WATER) ||
          (x < w - 1 && tiles[i + 1] === WATER) ||
          (y > 0 && tiles[i - w] === WATER) ||
          (y < h - 1 && tiles[i + w] === WATER)
        )
          exposed++;
      }
    }
    this.cFarm[c] = farms;
    this.cStair[c] = stairs;
    this.cDug[c] = dug;
    this.cExposed[c] = exposed;
    this.cFloor[c] = floor;
  }

  /**
   * Recorre el mapa: huertos, escaleras, casillas excavadas, agua expuesta y sala mayor. Solo los
   * niveles que cambiaron: los marcados a mano y los de las casillas del registro de cambios del mapa
   * (GameMap.changeLog, si existe); si el registro no alcanza, todo el mapa. Las cuentas salen de los
   * bloques (recontados solo si se tocaron).
   */
  private scanMap(): void {
    const sim = this.sim;
    const map = sim.map;
    const plane = map.w * map.h;
    const d = map.d;
    if (this.lvDug.length !== d || this.cFarm.length !== this.cw * this.ch * d) this.crecer(d);
    const log = (map as { changeLog?: Int32Array }).changeLog;
    const seq = (map as { changeSeq?: number }).changeSeq;
    let all = this.dirtyAll || this.lastSeq < 0 || !log || seq === undefined;
    if (!all && map.version !== this.mapVersion) {
      const n = seq! - this.lastSeq;
      if (n < 0 || n > log!.length || (n === 0 && map.version !== this.mapVersion)) all = true;
      else for (let k = this.lastSeq; k < seq!; k++) this.dirtyLevels[Math.floor(log![k & (log!.length - 1)] / plane)] = 1;
    }
    this.dirtyAll = false;
    this.mapVersion = map.version;
    this.lastSeq = seq ?? -1;
    this.lastScan = sim.tick;
    this.drainTileLog();
    this.recountChunks();
    for (let z = 0; z < d; z++) {
      if (!all && !this.dirtyLevels[z]) continue;
      this.dirtyLevels[z] = 0;
      this.scanLevel(z);
    }
    let farms = 0;
    let stairs = 0;
    let dug = 0;
    let exposed = 0;
    let best = 0;
    let bestSeed = -1;
    let stairZ = 0;
    let vano = 0;
    let vanoSeed = -1;
    for (let z = 0; z < d; z++) {
      if (this.lvVano[z] > vano) {
        vano = this.lvVano[z];
        vanoSeed = this.lvVanoSeed[z];
      }
      farms += this.lvFarm[z];
      stairs += this.lvStair[z];
      dug += this.lvDug[z];
      exposed += this.lvExposed[z];
      if (this.lvStair[z] > 0) stairZ = z;
      if (this.lvBest[z] > best) {
        best = this.lvBest[z];
        bestSeed = this.lvSeed[z];
      }
    }
    if (stairZ > this.st.maxDepth) this.st.maxDepth = stairZ;
    const v = this.v;
    v[M.huertos] = farms;
    v[M.escaleras] = stairs;
    v[M.casillas_excavadas] = Math.max(0, dug - this.st.natural);
    v[M.agua_expuesta] = exposed;
    v[M.sala_mayor] = best;
    this.bigRoomSeed = bestSeed;
    v[M.vano_mayor] = vano;
    this.bigVanoSeed = vanoSeed;
  }

  /** Al cargar: las cuentas por bloque se rehacen del mapa en el próximo recorrido (dan lo mismo que las de antes). */
  recountChunksLater(): void {
    // Una partida guardada antes de una métrica nueva (vano_mayor): el arreglo se alarga y todo el mapa se vuelve a
    // recorrer (los niveles que faltan en el guardado salen del mapa, igual que en la partida que no se guardó).
    if (this.v.length !== METRICAS.length) {
      const nv = new Int32Array(METRICAS.length);
      nv.set(this.v.subarray(0, Math.min(this.v.length, nv.length)));
      this.v = nv;
      this.dirtyAll = true;
    }
    const d = this.sim.map.d;
    if (this.lvVano.length !== d || this.lvVanoSeed.length !== d) {
      this.lvVano = new Int32Array(d);
      this.lvVanoSeed = new Int32Array(d).fill(-1);
      this.dirtyAll = true;
    }
    this.recountAll = true;
    this.dirtyN = 0;
    this.cDirty.fill(0);
  }

  /** Recuenta todo el mapa, casilla por casilla (para el bench: lo que costaba cada recorrido antes de la fase 6c). */
  scanEverything(): void {
    this.recountAll = true;
    this.dirtyAll = true;
    this.scanMap();
  }

  /** Suma las cuentas del nivel z desde sus bloques y busca su sala mayor recorriendo solo los bloques con suelo. */
  private scanLevel(z: number): void {
    const map = this.sim.map;
    const tiles = map.tiles;
    const w = map.w;
    const h = map.h;
    const cw = this.cw, ch = this.ch;
    const c0 = z * cw * ch, c1 = c0 + cw * ch;
    let farms = 0;
    let stairs = 0;
    let dug = 0;
    let exposed = 0;
    for (let c = c0; c < c1; c++) {
      farms += this.cFarm[c];
      stairs += this.cStair[c];
      dug += this.cDug[c];
      exposed += this.cExposed[c];
    }
    let best = 0;
    let bestSeed = -1;
    if (z > 0) {
      if (++this.stampId >= 0xffffffff) {
        this.stamp.fill(0);
        this.stampId = 1;
      }
      const stampId = this.stampId;
      const stamp = this.stamp;
      const base = z * w * h;
      // Cada sala se rellena una vez desde su primera casilla encontrada; la mayor, y a igual tamaño la que empieza
      // antes en el orden del mapa (lo mismo que daba el recorrido fila por fila).
      for (let c = c0; c < c1; c++) {
        if (this.cFloor[c] === 0) continue;
        const k = c - c0;
        const bx = k % cw, by = (k - bx) / cw;
        const x0 = bx << CB_SHIFT, y0 = by << CB_SHIFT;
        const x1 = Math.min(w, x0 + CB), y1 = Math.min(h, y0 + CB);
        for (let y = y0; y < y1; y++) {
          const row = y * w;
          for (let x = x0; x < x1; x++) {
            const li = row + x;
            const t = tiles[base + li];
            if ((t !== OPEN && t !== FARM) || stamp[li] === stampId) continue;
            const size = this.flood(base, li, stampId);
            const first = base + this.floodMin;
            if (size > best || (size === best && first < bestSeed)) {
              best = size;
              bestSeed = first;
            }
          }
        }
      }
    }
    this.lvFarm[z] = farms;
    this.lvStair[z] = stairs;
    this.lvDug[z] = dug;
    this.lvExposed[z] = exposed;
    this.lvBest[z] = best;
    this.lvSeed[z] = bestSeed;
    if (z > 0) this.scanVano(z);
    else {
      this.lvVano[z] = 0;
      this.lvVanoSeed[z] = -1;
    }
  }

  /**
   * El mayor vano sin apoyo del nivel z (systems/columnas.ts, `sinApoyo` y `vanoDe`, en línea y sin crear objetos):
   * solo los bloques con suelo; cada casilla de suelo mira su anillo de 1 y de 2 pasos y sale en el primer apoyo.
   */
  private scanVano(z: number): void {
    const map = this.sim.map;
    const tiles = map.tiles;
    const w = map.w, h = map.h;
    const cw = this.cw, ch = this.ch;
    const c0 = z * cw * ch, c1 = c0 + cw * ch;
    const base = z * w * h;
    if (this.vanoId >= 0xfffffff0) {
      this.vanoSello.fill(0);
      this.vanoId = 0;
    }
    const sin = (this.vanoId += 2);
    const sello = this.vanoSello;
    let hay = false;
    for (let c = c0; c < c1; c++) {
      if (this.cFloor[c] === 0) continue;
      const k = c - c0;
      const bx = k % cw, by = (k - bx) / cw;
      const x0 = bx << CB_SHIFT, y0 = by << CB_SHIFT;
      const x1 = Math.min(w, x0 + CB), y1 = Math.min(h, y0 + CB);
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const t = tiles[base + y * w + x];
          if (t !== OPEN && t !== FARM) continue;
          let apoyo = false;
          for (let a = 0; a < ANILLOS.length && !apoyo; a++) {
            const xx = x + ANILLOS[a][0], yy = y + ANILLOS[a][1];
            if (xx < 0 || yy < 0 || xx >= w || yy >= h || SOSTIENE[tiles[base + yy * w + xx]]) apoyo = true;
          }
          if (!apoyo) {
            sello[y * w + x] = sin;
            hay = true;
          }
        }
    }
    let best = 0, bestSeed = -1;
    if (hay) {
      const plane = w * h;
      let stack = this.stack;
      for (let c = c0; c < c1; c++) {
        if (this.cFloor[c] === 0) continue;
        const k = c - c0;
        const bx = k % cw, by = (k - bx) / cw;
        const x0 = bx << CB_SHIFT, y0 = by << CB_SHIFT;
        const x1 = Math.min(w, x0 + CB), y1 = Math.min(h, y0 + CB);
        for (let y = y0; y < y1; y++)
          for (let x = x0; x < x1; x++) {
            const li = y * w + x;
            if (sello[li] !== sin) continue;
            // Relleno 4-conexo de las casillas sin apoyo (sello sin → sin + 1).
            let sp = 0, size = 0, min = li;
            stack[sp++] = li;
            sello[li] = sin + 1;
            while (sp > 0) {
              const r = stack[--sp];
              size++;
              if (r < min) min = r;
              const rx = r % w;
              for (let q = 0; q < 4; q++) {
                const j = q === 0 ? (rx > 0 ? r - 1 : -1) : q === 1 ? (rx < w - 1 ? r + 1 : -1) : q === 2 ? r - w : r + w;
                if (j < 0 || j >= plane || sello[j] !== sin) continue;
                sello[j] = sin + 1;
                if (sp === stack.length) {
                  const s2 = new Int32Array(stack.length * 2);
                  s2.set(stack);
                  this.stack = stack = s2;
                }
                stack[sp++] = j;
              }
            }
            if (size > best || (size === best && base + min < bestSeed)) {
              best = size;
              bestSeed = base + min;
            }
          }
      }
    }
    this.lvVano[z] = best;
    this.lvVanoSeed[z] = bestSeed;
  }

  /** Menor índice (en el nivel) de la última sala rellenada. */
  private floodMin = 0;

  /** Relleno 4-conexo de suelo (abierto o huerto) en el nivel que empieza en `zBase`, desde `start` (índice en el nivel). Devuelve el tamaño. */
  private flood(zBase: number, start: number, id: number): number {
    const map = this.sim.map;
    const tiles = map.tiles;
    const w = map.w;
    const plane = w * map.h;
    const stamp = this.stamp;
    let stack = this.stack;
    let sp = 0;
    stack[sp++] = start;
    stamp[start] = id;
    let size = 0;
    let min = start;
    while (sp > 0) {
      const r = stack[--sp];
      size++;
      if (r < min) min = r;
      const x = r % w;
      for (let k = 0; k < 4; k++) {
        let j: number;
        if (k === 0) {
          if (x === 0) continue;
          j = r - 1;
        } else if (k === 1) {
          if (x === w - 1) continue;
          j = r + 1;
        } else if (k === 2) {
          if (r < w) continue;
          j = r - w;
        } else {
          if (r >= plane - w) continue;
          j = r + w;
        }
        const t = tiles[zBase + j];
        if ((t !== OPEN && t !== FARM) || stamp[j] === id) continue;
        stamp[j] = id;
        if (sp === stack.length) {
          const s2 = new Int32Array(stack.length * 2);
          s2.set(stack);
          this.stack = stack = s2;
        }
        stack[sp++] = j;
      }
    }
    this.floodMin = min;
    return size;
  }

  /** Casillas del mayor vano sin apoyo (o del vano que contiene `seed`), en orden: donde cae el techo. */
  vanoTiles(seed: number = this.bigVanoSeed): number[] {
    if (seed < 0) return [];
    const map = this.sim.map;
    const w = map.w, h = map.h, plane = w * h;
    const z = Math.floor(seed / plane), base = z * plane;
    const g = { w, h, apoyo: (li: number) => SOSTIENE[map.tiles[base + li]] === 1 };
    const suelo = (li: number) => map.tiles[base + li] === Tile.Open || map.tiles[base + li] === Tile.Farm;
    const sinA = (li: number) => {
      const x = li % w, y = (li - x) / w;
      for (const [dx, dy] of ANILLOS) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h || g.apoyo(yy * w + xx)) return false;
      }
      return true;
    };
    const s0 = seed - base;
    if (!suelo(s0) || !sinA(s0)) return [];
    const seen = new Set<number>([s0]);
    const q = [s0];
    const out: number[] = [];
    while (q.length) {
      const i = q.pop()!;
      out.push(base + i);
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= plane || seen.has(j) || !suelo(j) || !sinA(j)) continue;
        seen.add(j);
        q.push(j);
      }
    }
    return out.sort((a, b) => a - b);
  }

  /** Casillas de la sala que contiene `seed` (para el derrumbe). */
  roomTiles(seed: number): number[] {
    const out: number[] = [];
    if (seed < 0) return out;
    const map = this.sim.map;
    const w = map.w;
    const plane = w * map.h;
    const seen = new Set<number>([seed]);
    const q = [seed];
    while (q.length) {
      const i = q.pop()!;
      out.push(i);
      const r = i % plane;
      const x = r % w;
      const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, r >= w ? i - w : -1, r < plane - w ? i + w : -1];
      for (const j of nb) {
        if (j < 0 || seen.has(j)) continue;
        const t = map.tiles[j];
        if (t !== Tile.Open && t !== Tile.Farm) continue;
        seen.add(j);
        q.push(j);
      }
    }
    return out.sort((a, b) => a - b);
  }
}
