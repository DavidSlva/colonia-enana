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
 *
 * Definiciones:
 *  - sala_mayor: mayor grupo de casillas de suelo (abiertas o huerto, no escaleras), conexas en
 *    4 direcciones dentro de un mismo nivel z ≥ 1. Las escaleras y la roca la parten.
 *  - agua_expuesta: casillas caminables en z ≥ 1 con agua en alguna de sus 4 vecinas.
 *  - casillas_excavadas: casillas caminables en z ≥ 1 (el mapa nace macizo bajo tierra) menos las
 *    que abrió un evento (cavernas).
 *  - profundidad_max: el z más hondo con escalera o con un colono vivo (nunca baja).
 *  - duermen_bajo_tierra: % de colonos vivos cuyo último sueño fue en z ≥ 1 (0 si nadie durmió).
 *  - muertes_recientes: muertes en los últimos 5 días.
 *  - lugar_libre: cupo de lugar del módulo de personas (people/life.ts, housingFor) menos la población.
 *  - sin_pareja: adultos de 18 a 45 sin pareja que no tienen con quién formar familia (People.lonelyAdults).
 */
import type { Sim } from "../sim";
import { Activity } from "../agents";
import { Tile } from "../map";
import { TICKS_PER_DAY, dateOf } from "../calendar";
import type { Metrica } from "../../content/types";
import { DIRECTOR_PRESETS } from "../../content/director";
import type { People } from "../people";
import { housingFor } from "../people/life";
import type { EventsState } from "./state";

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
];
const METRIC_INDEX: Readonly<Record<Metrica, number>> = Object.fromEntries(METRICAS.map((m, i) => [m, i])) as Record<Metrica, number>;

/** Mínimo de ticks entre dos recorridos del mapa. */
const MAP_SCAN_MIN_TICKS = 20;
/** Hambre (0..255) desde la que un colono "pasa hambre" (la ficha dice "Tiene hambre"). */
const HUNGRY_AT = 140;
const RECENT_DEATHS = 5 * TICKS_PER_DAY;

const M = METRIC_INDEX;
// Copias locales de los valores de Tile: en los bucles calientes evitan leer el enum importado.
const OPEN: number = Tile.Open;
const FARM: number = Tile.Farm;
const STAIR: number = Tile.Stair;
const WATER: number = Tile.Water;
const HEARTH: number = Tile.Hearth;

export class ColonyMetrics {
  readonly v = new Int32Array(METRICAS.length);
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
  private stamp: Uint32Array;
  private stampId = 0;
  private stack: Int32Array;

  constructor(
    readonly sim: Sim,
    readonly st: EventsState,
    readonly people: People | null,
  ) {
    this.stamp = new Uint32Array(sim.map.size);
    const d = sim.map.d;
    this.dirtyLevels = new Uint8Array(d);
    this.lvDug = new Int32Array(d);
    this.lvFarm = new Int32Array(d);
    this.lvStair = new Int32Array(d);
    this.lvExposed = new Int32Array(d);
    this.lvBest = new Int32Array(d);
    this.lvSeed = new Int32Array(d).fill(-1);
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

  /**
   * Recorre el mapa: huertos, escaleras, casillas excavadas, agua expuesta y sala mayor. Solo los
   * niveles que cambiaron: los marcados a mano y los de las casillas del registro de cambios del mapa
   * (GameMap.changeLog, si existe); si el registro no alcanza, todo el mapa.
   */
  private scanMap(): void {
    const sim = this.sim;
    const map = sim.map;
    const plane = map.w * map.h;
    const d = map.d;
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
    if (++this.stampId >= 0xffffffff) {
      this.stamp.fill(0);
      this.stampId = 1;
    }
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
    for (let z = 0; z < d; z++) {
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
  }

  private scanLevel(z: number): void {
    const map = this.sim.map;
    const tiles = map.tiles;
    const w = map.w;
    const h = map.h;
    const base = z * w * h;
    let farms = 0;
    let stairs = 0;
    let dug = 0;
    let exposed = 0;
    let best = 0;
    let bestSeed = -1;
    const stampId = this.stampId;
    const stamp = this.stamp;
    for (let y = 0; y < h; y++) {
      const row = base + y * w;
      for (let x = 0; x < w; x++) {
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
        if (z === 0) continue;
        dug++;
        if (
          (x > 0 && tiles[i - 1] === WATER) ||
          (x < w - 1 && tiles[i + 1] === WATER) ||
          (y > 0 && tiles[i - w] === WATER) ||
          (y < h - 1 && tiles[i + w] === WATER)
        )
          exposed++;
        if (t === STAIR || stamp[i] === stampId) continue;
        const size = this.flood(i, stampId);
        if (size > best) {
          best = size;
          bestSeed = i;
        }
      }
    }
    this.lvFarm[z] = farms;
    this.lvStair[z] = stairs;
    this.lvDug[z] = dug;
    this.lvExposed[z] = exposed;
    this.lvBest[z] = best;
    this.lvSeed[z] = bestSeed;
  }

  /** Relleno 4-conexo de suelo (abierto o huerto) en el nivel de `start`. Devuelve el tamaño. */
  private flood(start: number, id: number): number {
    const map = this.sim.map;
    const tiles = map.tiles;
    const w = map.w;
    const plane = w * map.h;
    const zBase = start - (start % plane);
    const stamp = this.stamp;
    let stack = this.stack;
    let sp = 0;
    stack[sp++] = start;
    stamp[start] = id;
    let size = 0;
    while (sp > 0) {
      const i = stack[--sp];
      size++;
      const r = i - zBase;
      const x = r % w;
      for (let k = 0; k < 4; k++) {
        let j: number;
        if (k === 0) {
          if (x === 0) continue;
          j = i - 1;
        } else if (k === 1) {
          if (x === w - 1) continue;
          j = i + 1;
        } else if (k === 2) {
          if (r < w) continue;
          j = i - w;
        } else {
          if (r >= plane - w) continue;
          j = i + w;
        }
        const t = tiles[j];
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
    return size;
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
