/**
 * Estrategia simple scriptada para pruebas largas (no la usa el juego): lo que haría un jugador razonable sin
 * mirar mucho. Solo usa órdenes del jugador (Sim.apply), así que la partida queda en el registro de órdenes y
 * se puede repetir.
 *
 *  - Día 1: huerto en la superficie (lo que alcance la piedra), una escalera al nivel −1 y una sala de 12×12
 *    abajo; caza de corzuelos "cuando falta comida".
 *  - Cuando la sala tiene suelo y hay piedra: una hoguera en la sala (cocina, luz, calor y taller).
 *  - Cada día: si los huertos dan menos de 1,5 raciones por enano y hay piedra, más huerto bajo tierra
 *    (no se hiela) en las filas de huerto de las salas.
 *  - Si la colonia se acerca al cupo de lugar, se marca la sala siguiente (pegada a la anterior).
 */
import { Sim, FARM_COST } from "../sim";
import { Mark, Tile } from "../map";
import { registerSystems, systemsState, tuning } from "../systems";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { People } from "../people";
import { DEATH_CAUSES } from "../people/people";
import { faunaPlan } from "../systems/fauna";
import type { SiteParams } from "../world/site";
import { materialName } from "../materials";

const ROOM = 12;
/** Cuadrícula de salas posibles en el nivel −1 (esquinas), para un mapa de al menos 52×52. */
const GRID = [4, 16, 28, 40];

export interface StrategyState {
  /** Salas marcadas, en orden (esquina x0, y0 en el nivel −1). */
  rooms: [number, number][];
  /** Escalera (x, y) y hoguera (x, y) dentro de la primera sala. */
  stair: [number, number];
  hearthAt: [number, number];
  hearth: boolean;
}

export function newStrategy(): StrategyState {
  return { rooms: [], stair: [0, 0], hearthAt: [0, 0], hearth: false };
}

function waterIn(sim: Sim, x0: number, y0: number): number {
  const m = sim.map;
  let n = 0;
  for (let y = y0; y < y0 + ROOM; y++) for (let x = x0; x < x0 + ROOM; x++) if (m.tiles[m.idx(x, y, 1)] === Tile.Water) n++;
  return n;
}

/** La próxima sala: la celda libre, pegada a una sala ya marcada (o la más cercana al centro), con menos agua. */
function nextRoom(sim: Sim, s: StrategyState): [number, number] | null {
  const cx = sim.map.w >> 1;
  const cy = sim.map.h >> 1;
  let best: [number, number] | null = null;
  let bestScore = Infinity;
  for (const y0 of GRID)
    for (const x0 of GRID) {
      if (x0 + ROOM > sim.map.w || y0 + ROOM > sim.map.h) continue;
      if (s.rooms.some(([a, b]) => a === x0 && b === y0)) continue;
      const touches = s.rooms.some(([a, b]) => Math.abs(a - x0) + Math.abs(b - y0) === ROOM);
      if (s.rooms.length > 0 && !touches) continue;
      const w = waterIn(sim, x0, y0);
      if (w > 30) continue;
      const score = w * 4 + Math.abs(x0 + 6 - cx) + Math.abs(y0 + 6 - cy);
      if (score < bestScore) {
        bestScore = score;
        best = [x0, y0];
      }
    }
  return best;
}

function digRoom(sim: Sim, x0: number, y0: number): void {
  sim.apply({ type: "designate", x0, y0, x1: x0 + ROOM - 1, y1: y0 + ROOM - 1, z: 1, mark: Mark.Dig });
}

function ensureStair(sim: Sim, s: StrategyState): void {
  const m = sim.map;
  const [x, y] = s.stair;
  for (const z of [0, 1]) {
    const i = m.idx(x, y, z);
    if (m.tiles[i] !== Tile.Stair && m.marks[i] !== Mark.Stair)
      sim.apply({ type: "designate", x0: x, y0: y, x1: x, y1: y, z, mark: Mark.Stair });
  }
}

/** Un paso de la estrategia: llamarlo una vez por día de juego (entre ticks). */
export function strategyDay(sim: Sim, s: StrategyState): void {
  const m = sim.map;
  const day = Math.floor(sim.tick / TICKS_PER_DAY);
  if (s.rooms.length === 0) {
    const r = nextRoom(sim, s);
    if (!r) return;
    s.rooms.push(r);
    s.stair = [r[0] + 3, r[1] + 6];
    s.hearthAt = [r[0] + 8, r[1] + 6];
    const cx = m.w >> 1;
    const cy = m.h >> 1;
    sim.apply({ type: "farm", x0: cx - 6, y0: cy - 6, x1: cx - 1, y1: cy - 5, z: 0 });
    ensureStair(sim, s);
    digRoom(sim, r[0], r[1]);
    // La presa del lugar (fase 4): corzuelo en la montaña de siempre, lanudo en la tundra, saltarena en el desierto.
    sim.apply({ type: "hunt_species", species: faunaPlan(sim.site, 0, m.d).grazer, level: 1 });
    return;
  }
  // Mantenimiento (derrumbes, crecidas): la escalera siempre, y cada 5 días se vuelven a marcar las salas.
  ensureStair(sim, s);
  if (day % 5 === 0) for (const [x0, y0] of s.rooms) digRoom(sim, x0, y0);
  // Hoguera en la primera sala, lejos de las filas de huerto.
  const [hx, hy] = s.hearthAt;
  if (!s.hearth && m.tiles[m.idx(hx, hy, 1)] === Tile.Open && sim.stock.stone >= 3) {
    sim.apply({ type: "hearth", x: hx, y: hy, z: 1 });
  }
  s.hearth = m.tiles[m.idx(hx, hy, 1)] === Tile.Hearth;
  const st = systemsState(sim);
  if (!st) return;
  const alive = sim.agents.alive;
  // Más huerto bajo tierra mientras dé menos de 1,5 raciones por enano y día.
  const perTile = (tuning.FARM_YIELD * TICKS_PER_DAY) / tuning.FARM_PERIOD;
  let farms = st.farms;
  for (const [x0, y0] of s.rooms) {
    // La fila de huerto: la primera de cada sala.
    for (let x = x0; x < x0 + ROOM; x++) {
      if (farms * perTile >= alive * 1.5 || sim.stock.stone < FARM_COST) break;
      if (m.tiles[m.idx(x, y0, 1)] !== Tile.Open) continue;
      sim.apply({ type: "farm", x0: x, y0, x1: x, y1: y0, z: 1 });
      if (m.tiles[m.idx(x, y0, 1)] === Tile.Farm) farms++;
    }
  }
  // Una sala más cuando la colonia se acerca al cupo de lugar (y la última ya está casi cavada).
  const g = sim.people instanceof People ? sim.people.growthStatus() : null;
  if (g && alive >= g.housing - 3) {
    const [x0, y0] = s.rooms[s.rooms.length - 1];
    let left = 0;
    for (let y = y0; y < y0 + ROOM; y++) for (let x = x0; x < x0 + ROOM; x++) if (m.marks[m.idx(x, y, 1)] === Mark.Dig) left++;
    const r = left < 10 ? nextRoom(sim, s) : null;
    if (r) {
      s.rooms.push(r);
      digRoom(sim, r[0], r[1]);
    }
  }
}

/** Resumen de una década de una partida larga. */
export interface DecadeReport {
  /** Año al final de la década (10, 20, …). */
  year: number;
  alive: number;
  food: number;
  /** Cupo de lugar al final de la década. */
  housing: number;
  births: number;
  /** Muertes de la década por causa ("hambre", "vejez", …). */
  deaths: Record<string, number>;
  /** Generación más alta entre los vivos. */
  maxGen: number;
  /** Agentes en el arreglo (vivos, cuerpos y ranuras usadas): para vigilar el costo. */
  agents: number;
  ms: number;
}

export interface CenturyResult {
  sim: Sim;
  years: number;
  decades: DecadeReport[];
  /** Año (con decimales) en que murió el último, o null si llegó al final. */
  extinctAt: number | null;
  ms: number;
}

/**
 * Una partida larga con TODOS los sistemas (personas, trabajos, fauna, fuego, eventos con director, tradición)
 * en el mapa de 64×64×4 con 10 colonos, jugada por la estrategia simple. Devuelve un resumen por década.
 */
export function playCentury(
  seed: number,
  years = 100,
  onDecade?: (d: DecadeReport) => void,
  watch?: (sim: Sim) => void,
  site?: SiteParams,
): CenturyResult {
  const t0 = performance.now();
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10, site });
  registerSystems(sim);
  watch?.(sim);
  const s = newStrategy();
  const decades: DecadeReport[] = [];
  let tDec = performance.now();
  let extinctAt: number | null = null;
  const days = years * (TICKS_PER_YEAR / TICKS_PER_DAY);
  for (let d = 0; d < days; d++) {
    strategyDay(sim, s);
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    const over = sim.agents.alive === 0;
    if ((sim.tick % (10 * TICKS_PER_YEAR) === 0) || over) {
      const year = Math.ceil(sim.tick / TICKS_PER_YEAR);
      const from = (Math.ceil(year / 10) - 1) * 10 * TICKS_PER_YEAR;
      const people = sim.people as People;
      const deaths: Record<string, number> = {};
      let births = 0;
      let maxGen = 0;
      for (let p = 0; p < people.count; p++) {
        const dt = people.deathTick[p] - 1;
        if (dt >= from) {
          const c = DEATH_CAUSES[people.deathCause[p]] ?? "?";
          deaths[c] = (deaths[c] ?? 0) + 1;
        }
        if (people.mother[p] > 0 && people.born[p] >= from) births++;
        if (!people.dead[p]) maxGen = Math.max(maxGen, people.gen[p]);
      }
      const rep: DecadeReport = {
        year,
        alive: sim.agents.alive,
        food: Math.floor(sim.stock.food),
        housing: people.growthStatus().housing,
        births,
        deaths,
        maxGen,
        agents: sim.agents.count,
        ms: Math.round(performance.now() - tDec),
      };
      tDec = performance.now();
      decades.push(rep);
      onDecade?.(rep);
    }
    if (over) {
      extinctAt = sim.tick / TICKS_PER_YEAR;
      break;
    }
  }
  return { sim, years, decades, extinctAt, ms: performance.now() - t0 };
}

/** Resultado de unos años en un lugar (fase 4: comparar lugares con la misma estrategia). */
export interface SiteRun {
  sim: Sim;
  /** Vivos al final, nacimientos y muertes por causa. */
  alive: number;
  births: number;
  deaths: Record<string, number>;
  /** Comida, piedra y mineral al final. */
  food: number;
  stone: number;
  ore: number;
  /** Comida guardada más baja vista al final de cada día de invierno (la estrechez del año). */
  minWinterFood: number;
  /** Comida al final de cada año. */
  foodByYear: number[];
  /** Casillas excavadas por material (nombre → cuenta). */
  mined: Record<string, number>;
  /** Año (con decimales) en que murió el último, o null. */
  extinctAt: number | null;
  ms: number;
}

/**
 * Juega `years` años en un lugar con la estrategia simple (mapa de 64×64×4, 10 colonos, todos los sistemas), como
 * playCentury, y resume comida, muertes y mineral. Lo usa la prueba que compara lugares (mapa-local.slow.test.ts).
 */
export function playSite(seed: number, site: SiteParams | undefined, years: number): SiteRun {
  const t0 = performance.now();
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10, site });
  registerSystems(sim);
  const s = newStrategy();
  const days = years * (TICKS_PER_YEAR / TICKS_PER_DAY);
  let minWinterFood = Infinity;
  const foodByYear: number[] = [];
  let extinctAt: number | null = null;
  for (let d = 0; d < days; d++) {
    strategyDay(sim, s);
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    const inYear = sim.tick % TICKS_PER_YEAR;
    if (inYear > (3 * TICKS_PER_YEAR) / 4 || inYear === 0) minWinterFood = Math.min(minWinterFood, Math.floor(sim.stock.food));
    if (inYear === 0) foodByYear.push(Math.floor(sim.stock.food));
    if (sim.agents.alive === 0) {
      extinctAt = sim.tick / TICKS_PER_YEAR;
      break;
    }
  }
  const people = sim.people as People;
  const deaths: Record<string, number> = {};
  let births = 0;
  for (let p = 0; p < people.count; p++) {
    if (people.dead[p]) {
      const c = DEATH_CAUSES[people.deathCause[p]] ?? "?";
      deaths[c] = (deaths[c] ?? 0) + 1;
    }
    if (people.mother[p] > 0) births++;
  }
  const mined: Record<string, number> = {};
  for (let k = 1; k < sim.mined.length; k++) if (sim.mined[k] > 0) mined[materialName(k) || `#${k}`] = sim.mined[k];
  return {
    sim,
    alive: sim.agents.alive,
    births,
    deaths,
    food: Math.floor(sim.stock.food),
    stone: Math.floor(sim.stock.stone),
    ore: Math.floor(sim.stock.ore),
    minWinterFood: minWinterFood === Infinity ? 0 : minWinterFood,
    foodByYear,
    mined,
    extinctAt,
    ms: performance.now() - t0,
  };
}
