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
 *
 * Variante ADAPTADA al lugar (`newStrategy(true)`; decisión "El lugar aprieta"): lo que haría quien lee la tarjeta
 * del lugar y las cartas. Cuenta lo que rinde de verdad cada huerto (los secos rinden menos), elige la primera sala
 * junto al agua cuando el lugar es seco y planta primero donde hay agua cerca; no gasta piedra en un huerto de la
 * superficie donde hiela medio año o falta el agua; caza siempre la presa del lugar donde hace frío (pieles).
 * Fase 6b ("Agua viva"): el pasillo hasta el agua del lugar seco es también lo que da de beber (la carta "Aquí no hay
 * agua a mano" lo pide); la simple, que no lo cava, pasa sed en el desierto.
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
import { wetNear } from "../systems/farms";
import { THIRST_CARD_SOURCE } from "../systems/agua";
import { climateOf } from "../systems/clima";
import { HUNT_ALWAYS } from "../systems/stoneage";
import { spoilageOf, keepPct } from "../systems/lugar";
import { huertosOf, BOLLO, BARBA } from "../systems/huertos";
import { aguaOf } from "../systems/agua";
import { REGAR_LEJOS } from "../systems/tuning";
import { CULTIVOS } from "../../content/huertos";
import { nivelSinHelada } from "../systems/sitio-huerto";
import { newWorldChoice, siteAt } from "../world";
import { historiaDe, conRuinas } from "../historia";
import { HechoTipo } from "../cronica/api";
import { erasOf } from "../eras";

/**
 * Techo de la comida guardada (decisión "El lugar aprieta"): un año por enano con lo que se pudre sin ayuda. El saber
 * que conserva (vasijas, humo, despensa: `keepPct`) lo sube en proporción: si se pudre la mitad, el techo es el doble.
 * `keep` es el menor keepPct visto en el período medido.
 */
export function foodCeiling(alive: number, keep: number): number {
  return Math.floor((365 * Math.max(1, alive) * 100) / Math.max(1, keep));
}

export const ROOM = 12;
/**
 * Cuadrícula de salas posibles en el nivel −1 (esquinas), relativa al centro del mapa (el campamento): en 64×64 da
 * 4, 16, 28 y 40, como antes; en el mapa del juego (128×128) queda alrededor de la llegada (REV4-04).
 */
const GRID = [-28, -16, -4, 8];

export interface StrategyState {
  /** Salas marcadas, en orden (esquina x0, y0 en el nivel −1). */
  rooms: [number, number][];
  /** Escalera (x, y) y hoguera (x, y) dentro de la primera sala. */
  stair: [number, number];
  hearthAt: [number, number];
  hearth: boolean;
  /** Variante adaptada al lugar (ver arriba). */
  adapted: boolean;
  /** Adaptada: huertas junto al agua (x0, y0, x1, y1 en el nivel −1), con su pasillo. */
  gardens: [number, number, number, number][];
  /** Adaptada: los tramos del pasillo hasta el agua (x0, y0, x1, y1), que se vuelven a marcar tras un derrumbe (fase 6b). */
  paths: [number, number, number, number][];
  /**
   * Adaptada (fase 6f): cuántos rodeos se cavaron ya hasta cada huerta junto al agua (cuando la tarjeta del bancal dice
   * "Hace N días que nadie llega", el pasillo quedó bajo el agua) y el día del último.
   */
  detours?: number[];
  detourDay?: number;
  /** Fase 6f, descuidada: nunca deja un bancal vacío (sin descanso la cama se gasta y llegan las pestes). */
  careless?: boolean;
  /**
   * Simple que no lee la tarjeta del lugar (playSite, decisión "El lugar aprieta"): cuenta cada bancal como si tuviera
   * agua cerca, como contaba la estrategia simple antes de la fase 6f.
   */
  naive?: boolean;
  /**
   * Adaptada en una tierra de helada larga (❄ 3 de la tarjeta: "la roca de los dos primeros niveles hiela en otoño e
   * invierno: más hondo crece entero"): el nivel donde planta, debajo de la roca que hiela (COLD_MAX_Z + 1); 0 = no
   * baja. Decisión de David del 2026-12-25 ("Vamos con la 1 y la 3"), en docs/decisiones.md: es la estrategia de
   * prueba la que lee la tarjeta, no un cambio del juego.
   */
  deep?: number;
}

export function newStrategy(adapted = false): StrategyState {
  return { rooms: [], stair: [0, 0], hearthAt: [0, 0], hearth: false, adapted, gardens: [], paths: [] };
}

/**
 * Adaptada, en un lugar seco: el agua más cercana a la primera sala en el nivel −1, un pasillo hasta ella y una huerta
 * de 9×9 a su orilla (las casillas de agua no se excavan). Devuelve la huerta (x0, y0, x1, y1) o null si no hay agua.
 */
function waterGarden(sim: Sim, s: StrategyState, room: [number, number]): [number, number, number, number] | null {
  const m = sim.map;
  const cx = room[0] + 6;
  const cy = room[1] + 6;
  let best = -1;
  let bd = Infinity;
  for (let y = 1; y < m.h - 1; y++)
    for (let x = 1; x < m.w - 1; x++) {
      if (m.tiles[m.idx(x, y, 1)] !== Tile.Water) continue;
      const d = Math.abs(x - cx) + Math.abs(y - cy);
      if (d < bd) {
        bd = d;
        best = y * m.w + x;
      }
    }
  if (best < 0) return null;
  const wx = best % m.w;
  const wy = Math.floor(best / m.w);
  // Pasillo en L desde el centro de la sala: primero en x, luego en y.
  s.paths.push([cx, cy, wx, cy], [wx, cy, wx, wy]);
  for (const [x0, y0, x1, y1] of s.paths) sim.apply({ type: "designate", x0, y0, x1, y1, z: 1, mark: Mark.Dig });
  const g: [number, number, number, number] = [Math.max(1, wx - 4), Math.max(1, wy - 4), Math.min(m.w - 2, wx + 4), Math.min(m.h - 2, wy + 4)];
  sim.apply({ type: "designate", x0: g[0], y0: g[1], x1: g[2], y1: g[3], z: 1, mark: Mark.Dig });
  return g;
}

/**
 * Comida por día que dan de verdad los huertos (fase 6f: lo que se espera de los bancales, con su cultivo, sus
 * condiciones y la semilla; en invierno, que es lo que hay que pasar).
 */
function realFarmFood(sim: Sim): number {
  return huertosOf(sim)?.foodPerDay(3) ?? 0;
}

/**
 * Lo que se espera de una casilla de huerto más (fase 6f): bollo de cueva al 100 % (3 cada 8 días) menos la semilla,
 * por el % de la casilla.
 */
function tileFood(pct: number): number {
  const c = CULTIVOS[0];
  return ((c.rinde - 1 / tuning.SEMILLA_CASILLAS) / c.ciclo) * (pct / 100);
}

/** Raciones por enano y día que la estrategia quiere de los huertos (fase 6f: un poco más de lo que se come). */
export const FARM_TARGET = 1.25;
/** Con poca comida guardada (menos de FOOD_SHORT días por enano), la estrategia pide más huerto. */
const FARM_TARGET_SHORT = 1.6;
const FOOD_SHORT = 20;
/** Días de comida por enano: sobre FOOD_FULL deja un bancal vacío por día; bajo FOOD_LOW los vuelve a sembrar todos. */
const FOOD_FULL = 30;
const FOOD_LOW = 22;
/** Lo que la estrategia deja sembrado aunque la despensa esté llena (raciones por enano y día). */
const FARM_KEEP = 0.6;
/** Siembras seguidas tras las que la estrategia normal deja descansar un bancal (antes de que suba el moho). */
const REST_AFTER = 5;
/** Filas de huerto de cada sala (desde la primera): lejos de la escalera y de la hoguera (a 4 casillas o más). */
const FARM_ROWS = 3;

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
  for (const oy of GRID)
    for (const ox of GRID) {
      const x0 = cx + ox;
      const y0 = cy + oy;
      if (x0 < 1 || y0 < 1 || x0 + ROOM > sim.map.w || y0 + ROOM > sim.map.h) continue;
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

/** Cava una sala en el nivel −1 y, si la adaptada planta hondo (`deep`), la misma sala en ese nivel. */
function digRoom(sim: Sim, x0: number, y0: number, s?: StrategyState): void {
  sim.apply({ type: "designate", x0, y0, x1: x0 + ROOM - 1, y1: y0 + ROOM - 1, z: 1, mark: Mark.Dig });
  if (s?.deep) sim.apply({ type: "designate", x0, y0, x1: x0 + ROOM - 1, y1: y0 + ROOM - 1, z: s.deep, mark: Mark.Dig });
}

function ensureStair(sim: Sim, s: StrategyState): void {
  const m = sim.map;
  const [x, y] = s.stair;
  for (let z = 0; z <= Math.max(1, s.deep ?? 0); z++) {
    const i = m.idx(x, y, z);
    if (m.tiles[i] !== Tile.Stair && m.marks[i] !== Mark.Stair)
      sim.apply({ type: "designate", x0: x, y0: y, x1: x, y1: y, z, mark: Mark.Stair });
  }
}

/**
 * Fase 6f: casillas del nivel −1 con agua viva a REGAR_LEJOS casillas o menos (la regla del riego a mano de
 * huertos.ts: 1 = se puede regar a mano). Distancia de tablero en dos pasadas sobre el plano.
 */
function handWaterPlane(sim: Sim): Uint8Array {
  const m = sim.map;
  const W = m.w;
  const H = m.h;
  const aq = aguaOf(sim);
  const far = REGAR_LEJOS + 1;
  const d = new Uint8Array(W * H).fill(far);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const j = m.idx(x, y, 1);
      if (m.tiles[j] === Tile.Water && (!aq || aq.liveWater(j))) d[y * W + x] = 0;
    }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let v = d[y * W + x];
      if (x > 0) v = Math.min(v, d[y * W + x - 1] + 1);
      if (y > 0) {
        v = Math.min(v, d[(y - 1) * W + x] + 1);
        if (x > 0) v = Math.min(v, d[(y - 1) * W + x - 1] + 1);
        if (x < W - 1) v = Math.min(v, d[(y - 1) * W + x + 1] + 1);
      }
      d[y * W + x] = Math.min(far, v);
    }
  for (let y = H - 1; y >= 0; y--)
    for (let x = W - 1; x >= 0; x--) {
      let v = d[y * W + x];
      if (x < W - 1) v = Math.min(v, d[y * W + x + 1] + 1);
      if (y < H - 1) {
        v = Math.min(v, d[(y + 1) * W + x] + 1);
        if (x < W - 1) v = Math.min(v, d[(y + 1) * W + x + 1] + 1);
        if (x > 0) v = Math.min(v, d[(y + 1) * W + x - 1] + 1);
      }
      d[y * W + x] = Math.min(far, v);
    }
  const out = new Uint8Array(W * H);
  for (let k = 0; k < W * H; k++) out[k] = d[k] > 0 && d[k] <= REGAR_LEJOS ? 1 : 0;
  return out;
}

/**
 * Huertos de la variante adaptada: cuenta lo que rinden de verdad y planta en las salas, primero donde hay agua
 * cerca (rinde entero), lejos de la hoguera (chispas) y de la escalera, hasta FARM_TARGET raciones por enano y día.
 *
 * Fase 6f ("Huertos vivos"): lo que lee quien mira la tarjeta del bancal y la lente 🌱. Después del agua cerca planta
 * donde se puede regar a mano (75 %: agua viva a REGAR_LEJOS casillas en su nivel); lo seco sin agua a mano (lo que da
 * el lugar solo, la cuarta parte en el desierto) solo si no tiene huerta junto al agua en camino: allí gastaría la
 * piedra, la semilla y las manos del primer año en casillas que casi no dan. Y no abre más casillas de las que su
 * semilla puede sembrar (un bancal sin semilla no da nada).
 */
function adaptedFarms(sim: Sim, s: StrategyState, alive: number): void {
  const m = sim.map;
  let food = realFarmFood(sim);
  const [hx, hy] = s.hearthAt;
  const [sx, sy] = s.stair;
  const h = huertosOf(sim);
  // Casillas que la semilla guardada todavía puede sembrar, menos las de bancales vacíos que ya la esperan.
  let seedTiles = Infinity;
  if (h) {
    let waiting = 0;
    for (const b of h.bancales) if (!b.fallow && b.stage === 0) waiting += b.tiles.length;
    seedTiles = h.seeds[BOLLO] * tuning.SEMILLA_CASILLAS - waiting;
  }
  const dryPct = climateOf(sim).dryFarmPct;
  const hand = dryPct < 75 ? handWaterPlane(sim) : null;
  // Con poca comida guardada pide más huerto, como la simple (FARM_TARGET_SHORT): quien lee la tarjeta del lugar
  // también lee la despensa (batería lenta del 2026-12-24, decisión "La barba vuelve a aguantar lo árido").
  const target = alive > 0 && sim.stock.food / alive < FOOD_SHORT ? FARM_TARGET_SHORT : FARM_TARGET;
  // ❄ 3 (`deep`): primero en las salas de abajo, donde la roca no hiela y el bancal crece entero todo el año; lo de
  // arriba (la huerta junto al agua, las salas del nivel −1) solo mientras abajo no haya lugar cavado.
  if (s.deep) {
    const z = s.deep;
    const barba = h ? h.seeds[BARBA] > 0 : false;
    for (const [x0, y0] of s.rooms)
      for (let y = y0; y < y0 + ROOM; y++)
        for (let x = x0; x < x0 + ROOM; x++) {
          if (food >= alive * target || sim.stock.stone < FARM_COST || seedTiles <= 0) return;
          const i = m.idx(x, y, z);
          if (m.tiles[i] !== Tile.Open || m.marks[i] !== Mark.None) continue;
          if (Math.max(Math.abs(x - sx), Math.abs(y - sy)) <= 1) continue;
          sim.apply({ type: "farm", x0: x, y0: y, x1: x, y1: y, z });
          if ((m.tiles[i] as Tile) === Tile.Farm) {
            // Sin agua cerca elige la barba, que aguanta lo seco (75 %); con agua, entero.
            food += tileFood(wetNear(sim, i) ? 100 : barba ? Math.max(dryPct, CULTIVOS[BARBA].aguaMin) : dryPct);
            seedTiles--;
          }
        }
  }
  const areas: [number, number, number, number][] = [...s.gardens, ...s.rooms.map(([x0, y0]) => [x0, y0, x0 + ROOM - 1, y0 + ROOM - 1] as [number, number, number, number])];
  for (const pass of [100, 75, 0]) {
    if (pass === 0 && s.gardens.length > 0) return;
    for (const [x0, y0, x1, y1] of areas)
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          if (food >= alive * target || sim.stock.stone < FARM_COST || seedTiles <= 0) return;
          const i = m.idx(x, y, 1);
          if (m.tiles[i] !== Tile.Open || m.marks[i] !== Mark.None) continue;
          if (Math.max(Math.abs(x - hx), Math.abs(y - hy)) <= 1 || Math.max(Math.abs(x - sx), Math.abs(y - sy)) <= 1) continue;
          // fase 6b: el agua seca no cuenta; fase 6f: el riego a mano da 75 %.
          const wet = wetNear(sim, i);
          const cls = wet ? 100 : !hand || hand[y * m.w + x] ? 75 : 0;
          if (cls !== pass) continue;
          const pct = wet ? 100 : hand ? (cls === 75 ? 75 : dryPct) : dryPct;
          sim.apply({ type: "farm", x0: x, y0: y, x1: x, y1: y, z: 1 });
          if ((m.tiles[i] as Tile) === Tile.Farm) {
            food += tileFood(pct);
            seedTiles--;
          }
        }
  }
}

/**
 * Adaptada (fase 6f): con los huertos que dan trabajo, que nadie llegue a la huerta junto al agua es hambre. Cuando la
 * tarjeta de un bancal de la huerta dice "Hace N días que nadie llega" (el agua de una filtración o de una crecida
 * tapó el pasillo), cava un rodeo: el otro codo del pasillo y después pasillos corridos unas filas o columnas (como
 * mucho uno cada 5 días; el agua no se cava, así que alguno queda seco).
 */
function rerouteGardens(sim: Sim, s: StrategyState, day: number): void {
  const h = huertosOf(sim);
  if (!h || s.gardens.length === 0 || s.rooms.length === 0) return;
  if (s.detourDay !== undefined && day - s.detourDay < 5) return;
  const m = sim.map;
  const W = m.w;
  const plane = W * m.h;
  s.detours ??= s.gardens.map(() => 0);
  const [rx, ry] = s.rooms[0];
  const cx = rx + 6;
  const cy = ry + 6;
  s.gardens.forEach(([gx0, gy0, gx1, gy1], k) => {
    const cut = h.bancales.some((b) => {
      if (b.idle < 2) return false;
      const t = b.tiles[0];
      const x = t % W;
      const y = Math.floor((t % plane) / W);
      return Math.floor(t / plane) === 1 && x >= gx0 && x <= gx1 && y >= gy0 && y <= gy1;
    });
    if (!cut) return;
    const n = s.detours![k]++;
    const wx = (gx0 + gx1) >> 1;
    const wy = (gy0 + gy1) >> 1;
    const off = [0, -3, 3, -5, 5][Math.floor(n / 2) % 5];
    const clampX = (v: number) => Math.max(1, Math.min(W - 2, v));
    const clampY = (v: number) => Math.max(1, Math.min(m.h - 2, v));
    // Par: primero en y y luego en x; impar: primero en x y luego en y; cada par, corrido unas filas o columnas.
    const ax = clampX(cx + off);
    const ay = clampY(cy + off);
    const tx = clampX(wx + off);
    const ty = clampY(wy + off);
    const route: [number, number, number, number][] = n % 2 === 0 ? [[ax, cy, ax, ty], [ax, ty, tx, ty]] : [[cx, ay, tx, ay], [tx, ay, tx, ty]];
    for (const [x0, y0, x1, y1] of route) {
      // Los rodeos se repiten cada 10 (cinco desplazamientos, dos codos): uno ya anotado no se vuelve a anotar.
      if (!s.paths.some(([a, b, c, e]) => a === x0 && b === y0 && c === x1 && e === y1)) s.paths.push([x0, y0, x1, y1]);
      sim.apply({ type: "designate", x0, y0, x1, y1, z: 1, mark: Mark.Dig });
    }
    s.detourDay = day;
  });
}

/**
 * Adaptada (fase 6f): si el agua tapó la escalera (una crecida o una filtración la dejó en el agua), cava otra en la
 * parte seca de la primera sala: el aviso "Nadie puede llegar a lo marcado en el nivel −1: falta una escalera".
 */
function moveStairIfFlooded(sim: Sim, s: StrategyState): void {
  const m = sim.map;
  const [x, y] = s.stair;
  const wet = (xx: number, yy: number) => {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const a = xx + dx;
        const b = yy + dy;
        if (a < 0 || b < 0 || a >= m.w || b >= m.h) continue;
        if (m.tiles[m.idx(a, b, 1)] === Tile.Water || m.tiles[m.idx(a, b, 0)] === Tile.Water) return true;
      }
    return false;
  };
  if (!wet(x, y)) return;
  // El paso de la escalera a la sala: alguna casilla vecina en el nivel −1 que no sea agua.
  let open = false;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const t = m.tiles[m.idx(x + dx, y + dy, 1)];
    if (t !== Tile.Water && t !== Tile.Rock && t !== Tile.Soil) open = true;
  }
  const z1 = m.tiles[m.idx(x, y, 1)];
  if (open && z1 !== Tile.Water && m.tiles[m.idx(x, y, 0)] !== Tile.Water) return;
  for (const [x0, y0] of s.rooms)
    for (let yy = y0 + 1; yy < y0 + ROOM - 1; yy++)
      for (let xx = x0 + 1; xx < x0 + ROOM - 1; xx++) {
        const i = m.idx(xx, yy, 1);
        if (m.tiles[i] !== Tile.Open || m.marks[i] !== Mark.None || wet(xx, yy)) continue;
        if (Math.max(Math.abs(xx - s.hearthAt[0]), Math.abs(yy - s.hearthAt[1])) <= 1) continue;
        s.stair = [xx, yy];
        return;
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
    const clim = climateOf(sim);
    // Adaptada, con ❄ 3 en la tarjeta (la roca somera hiela): la escalera baja hasta debajo de esa roca y cada sala se
    // cava también allí, para plantar donde no hiela.
    s.deep = s.adapted ? nivelSinHelada(sim) : 0; // el evaluador del sitio del huerto (systems/sitio-huerto.ts)
    // Adaptada: sin huerto arriba donde hiela medio año o falta el agua (la piedra rinde más abajo).
    if (!s.adapted || (clim.dryFarmPct >= 100 && !clim.cold[2]))
      sim.apply({ type: "farm", x0: cx - 6, y0: cy - 6, x1: cx - 1, y1: cy - 5, z: 0 });
    ensureStair(sim, s);
    digRoom(sim, r[0], r[1], s);
    // La presa del lugar (fase 4): corzuelo en la montaña de siempre, lanudo en la tundra, saltarena en el desierto.
    // Adaptada: donde hace frío se caza siempre (carne para el invierno y pieles que abrigan).
    sim.apply({ type: "hunt_species", species: faunaPlan(sim.site, 0, m.d).grazer, level: s.adapted && clim.cold[2] ? HUNT_ALWAYS : 1 });
    if (s.adapted && clim.dryFarmPct < 100) {
      const g = waterGarden(sim, s, r);
      if (g) s.gardens.push(g);
    }
    return;
  }
  // Mantenimiento (derrumbes, crecidas): la escalera siempre, y cada 5 días se vuelven a marcar las salas.
  if (s.adapted) moveStairIfFlooded(sim, s);
  ensureStair(sim, s);
  if (s.adapted) rerouteGardens(sim, s, day);
  if (day % 5 === 0) for (const [x0, y0] of s.rooms) digRoom(sim, x0, y0, s);
  // Fase 6b: también el pasillo hasta el agua (un derrumbe en él deja a la colonia con sed).
  if (day % 5 === 0) for (const [x0, y0, x1, y1] of s.paths ?? []) sim.apply({ type: "designate", x0, y0, x1, y1, z: 1, mark: Mark.Dig });
  if (day % 5 === 0) for (const [x0, y0, x1, y1] of s.gardens) sim.apply({ type: "designate", x0, y0, x1, y1, z: 1, mark: Mark.Dig });
  // Hoguera en la primera sala, lejos de las filas de huerto.
  const [hx, hy] = s.hearthAt;
  if (!s.hearth && m.tiles[m.idx(hx, hy, 1)] === Tile.Open && sim.stock.stone >= 3) {
    sim.apply({ type: "hearth", x: hx, y: hy, z: 1 });
  }
  s.hearth = m.tiles[m.idx(hx, hy, 1)] === Tile.Hearth;
  if (!systemsState(sim)) return;
  const alive = sim.agents.alive;
  // Más huerto bajo tierra mientras dé menos de FARM_TARGET raciones por enano y día (fase 6f: lo que se espera de
  // los bancales, con su semilla y sus condiciones).
  if (s.adapted) {
    adaptedFarms(sim, s, alive);
    // Sin piedra para más huerto, con los huertos cortos y poca comida guardada: otra sala, que al cavarla da piedra
    // (como la simple con hambre cerca). En la selva la tierra es casi toda arcilla y arenisca blanda: sin esto la
    // adaptada se quedaba en 0 piedra todo el primer año, con huertos para la mitad (decisiones 2026-12-19).
    if (sim.stock.stone < FARM_COST && realFarmFood(sim) < alive * FARM_TARGET && sim.stock.food < alive * FOOD_SHORT) addRoom(sim, s);
  }
  // Adaptada: aunque la comida venga de la caza, unos huertos junto a la hoguera dan los tallos del combustible
  // (sin ellos el fuego se apaga y la energía de la era no sube): uno por cada 3 enanos, al menos 3.
  if (s.adapted) {
    let near = 0;
    for (const [x0, y0] of s.rooms) for (let x = x0; x < x0 + ROOM; x++) if (m.tiles[m.idx(x, y0, 1)] === Tile.Farm) near++;
    const want = Math.max(3, Math.ceil(alive / 3));
    for (const [x0, y0] of s.rooms)
      for (let x = x0; x < x0 + ROOM && near < want && sim.stock.stone >= FARM_COST; x++) {
        if (m.tiles[m.idx(x, y0, 1)] !== Tile.Open) continue;
        sim.apply({ type: "farm", x0: x, y0, x1: x, y1: y0, z: 1 });
        if (m.tiles[m.idx(x, y0, 1)] === Tile.Farm) near++;
      }
  }
  if (!s.adapted) {
    // Como juega una persona (fase 6f): con la despensa llena deja bancales vacíos ("Dejar vacío") y con poca los
    // vuelve a sembrar y pide más huerto.
    const days = alive > 0 ? sim.stock.food / alive : 0;
    const h = huertosOf(sim);
    const cu = s.naive ? "agua" : true;
    if (h && days > FOOD_FULL && !s.careless) {
      // Deja vacío un bancal por día (todos los que pueda si sobra mucho), mientras lo que queda sembrado alcance
      // para comer (FARM_KEEP por enano).
      let left = h.foodPerDay(3, false, cu);
      for (const b of h.bancales) {
        if (b.fallow) continue;
        const f = h.bancalFood(b, 3, cu);
        if (left - f < alive * FARM_KEEP) continue;
        sim.apply({ type: "bancal", pos: b.tiles[0], crop: -1, fallow: true });
        left -= f;
        if (days < FOOD_FULL * 1.5) break;
      }
    } else if (h && days < FOOD_LOW) {
      // Vuelve a sembrar los que hagan falta para comer (no todos de golpe: madurarían juntos).
      const want = alive * (days < FOOD_SHORT ? FARM_TARGET_SHORT : FARM_TARGET);
      let sown = h.foodPerDay(3, false, cu);
      for (const b of h.bancales) {
        if (!b.fallow || sown >= want) continue;
        sim.apply({ type: "bancal", pos: b.tiles[0], crop: -1, fallow: false });
        sown += h.bancalFood(b, 3, cu);
      }
    }
    // Lee el "¿Por qué?" del riesgo: el bancal que lleva muchas siembras seguidas descansa una (sin hambre cerca).
    if (h && !s.careless && days >= FOOD_LOW)
      for (const b of h.bancales)
        if (!b.fallow && b.stage === 0 && b.same >= REST_AFTER) sim.apply({ type: "bancal", pos: b.tiles[0], crop: -1, fallow: true });
    const target = days < FOOD_SHORT ? FARM_TARGET_SHORT : FARM_TARGET;
    // Lo vacío por orden cuenta: se vuelve a sembrar (la orden entra en el próximo tick).
    let food = h && days > FOOD_LOW ? alive * target : h ? h.foodPerDay(3, true, cu) : 0;
    // Las filas de huerto: las primeras de cada sala, fila por fila.
    rows: for (const [x0, y0] of s.rooms)
      for (let y = y0; y < y0 + FARM_ROWS; y++)
        for (let x = x0; x < x0 + ROOM; x++) {
          if (food >= alive * target || sim.stock.stone < FARM_COST) break rows;
          const i = m.idx(x, y, 1);
          if (m.tiles[i] !== Tile.Open || m.marks[i] !== Mark.None) continue;
          sim.apply({ type: "farm", x0: x, y0: y, x1: x, y1: y, z: 1 });
          if ((m.tiles[i] as Tile) === Tile.Farm) food += tileFood(s.naive || wetNear(sim, i) ? 100 : climateOf(sim).dryFarmPct);
        }
    // Sin filas libres (o con el agua cortando el paso a las que hay) y con hambre cerca: otra sala para huertos.
    if (food < alive * target && days < FOOD_SHORT && sim.stock.stone >= FARM_COST) addRoom(sim, s);
  }
  // Una sala más cuando la colonia se acerca al cupo de lugar (y la última ya está casi cavada).
  const g = sim.people instanceof People ? sim.people.growthStatus() : null;
  if (g && alive >= g.housing - 3) {
    addRoom(sim, s);
  }
}

/** Una sala más, si la última ya está casi cavada. */
function addRoom(sim: Sim, s: StrategyState): void {
  const m = sim.map;
  const [x0, y0] = s.rooms[s.rooms.length - 1];
  let left = 0;
  for (let y = y0; y < y0 + ROOM; y++) for (let x = x0; x < x0 + ROOM; x++) if (m.marks[m.idx(x, y, 1)] === Mark.Dig) left++;
  const r = left < 10 ? nextRoom(sim, s) : null;
  if (r) {
    s.rooms.push(r);
    digRoom(sim, r[0], r[1], s);
  }
}

/**
 * Fase 6b: la respuesta mínima a la sed. Si está la carta "no hay agua a mano", toca "Abrir camino al agua" (la
 * primera opción). Nada más: la prueba "la sed no frustra" la suma a la estrategia simple.
 */
export function answerThirst(sim: Sim): void {
  for (const c of sim.cards.slice()) if (c.source === THIRST_CARD_SOURCE && c.options.length > 0) sim.apply({ type: "choose", card: c.id, option: 0 });
}

/**
 * Fase 5: lo que haría un jugador que mira las líneas de indagación (src/core/saber). Una vez por día, cada línea
 * sin nadie recibe al mejor candidato que no esté ya indagando, hasta `max` enanos a la vez (para no vaciar los
 * oficios). Sin módulo del saber no hace nada. No la llama strategyDay: las pruebas que la quieren la llaman aparte.
 */
export function strategyInquiries(sim: Sim, max = 2): void {
  if (!sim.saber) return;
  const lines = sim.saber.views().lines;
  const busy = new Set<number>();
  for (const l of lines) if (l.assigned) busy.add(l.assigned.id);
  for (const l of lines) {
    if (l.assigned || busy.size >= max) continue;
    const saber = sim.saber as { candidates?(line: string): { id: number; busy?: string }[] };
    const c = (saber.candidates?.(l.id) ?? []).find((k) => !k.busy && !busy.has(k.id));
    if (!c) continue;
    sim.apply({ type: "inquiry_assign", line: l.id, agent: c.id });
    busy.add(c.id);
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
  /** Menor % de lo que se pudre que siguió pudriéndose hasta el fin de la década (keepPct: el saber que conserva). */
  keep: number;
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
  let keep = 100;
  const days = years * (TICKS_PER_YEAR / TICKS_PER_DAY);
  for (let d = 0; d < days; d++) {
    strategyDay(sim, s);
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    keep = Math.min(keep, keepPct(sim));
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
        keep,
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

/** Tamaño de la partida de playSite: el de las pruebas (64×64×4, 10 colonos) o el del juego (128×128×10, 7). */
export interface SiteSize {
  w: number;
  h: number;
  d: number;
  colonists: number;
}
export const SMALL_SITE: SiteSize = { w: 64, h: 64, d: 4, colonists: 10 };
/** El mapa y la expedición del juego (client/worker.ts). */
export const REAL_SITE: SiteSize = { w: 128, h: 128, d: 10, colonists: 7 };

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
  /**
   * Comida guardada por cabeza más baja vista al final de un día de invierno, con los vivos de ese mismo día (decisión
   * de David del 2026-12-25: cada invierno se mide con sus vivos, no con los del final).
   */
  minWinterPerHead: number;
  /** Comida al final de cada año. */
  foodByYear: number[];
  /** Casillas excavadas por material (nombre → cuenta). */
  mined: Record<string, number>;
  /** Días que terminaron con menos de un día de comida para los vivos (estrechez), desde el segundo año. */
  famineDays: number;
  /** Comida que se echó a perder en total (aprox.: lo que tocaba pudrirse al empezar cada día). */
  spoiled: number;
  /** Zarpazos de fieras (acertados o no) y huertos al final: cuántos, cuántos secos. */
  attacks: number;
  farms: number;
  farmsDry: number;
  /** Año (con decimales) en que murió el último, o null. */
  extinctAt: number | null;
  /** Menor keepPct visto en la partida (el saber que conserva sube el techo de la comida). */
  keep: number;
  ms: number;
}

/** Muertes de hambre de una corrida de playSite. */
export const hungerDeaths = (r: SiteRun): number => r.deaths["hambre"] ?? 0;

/**
 * Pasó hambre: muertes de hambre, días sin comida o un invierno con menos de 5 días de comida guardada por cabeza.
 * Cada día de invierno se compara con los vivos de ese día (decisión de David del 2026-12-25, "Lo de la prueba del
 * bosque tambien arreglemoslo"); antes, la peor comida de invierno con los vivos del final de la partida.
 */
export function suffered(r: SiteRun): boolean {
  return hungerDeaths(r) > 0 || r.famineDays > 0 || r.minWinterPerHead < 5;
}

/**
 * El lugar le aprieta a la estrategia simple (decisiones "El lugar aprieta" y "Huertos vivos"; lugar-aprieta.test.ts y
 * mapa-local.slow.test.ts usan esta misma regla). Antes de la fase 6f era solo `suffered`. Con los huertos de trabajo
 * el bancal seco se riega a mano (75 %) y la estrategia mira la despensa, así que donde la tarjeta avisa la simple
 * puede no llegar al hambre; el lugar aprieta igual si:
 *  - pasa hambre (`suffered`), o
 *  - alguien muere de sed (lo que la tarjeta avisa con agua escasa: la prueba "la sed no frustra" ya exige que la
 *    simple que no toca nada pierda a alguien por sed en el desierto y la pradera seca), o
 *  - pasa el invierno con la mitad o menos de la comida que guarda la adaptada en la misma semilla.
 */
export function squeezed(simple: SiteRun, adapted: SiteRun): boolean {
  return suffered(simple) || (simple.deaths["sed"] ?? 0) > 0 || simple.minWinterFood * 2 <= adapted.minWinterFood;
}

/**
 * Juega `years` años en un lugar con la estrategia simple (mapa de 64×64×4, 10 colonos, todos los sistemas), como
 * playCentury, y resume comida, muertes y mineral. Lo usa la prueba que compara lugares (mapa-local.slow.test.ts).
 */
export function playSite(
  seed: number,
  site: SiteParams | undefined,
  years: number,
  adapted = false,
  size: SiteSize = SMALL_SITE,
  /** Fase 6b: lo que hace el jugador después de cada día (p. ej. answerThirst: un toque a la carta de sed). */
  respond?: (sim: Sim) => void,
): SiteRun {
  const t0 = performance.now();
  const sim = new Sim({ ...size, seed, site });
  registerSystems(sim);
  const s = newStrategy(adapted);
  s.naive = !adapted;
  const days = years * (TICKS_PER_YEAR / TICKS_PER_DAY);
  let minWinterFood = Infinity;
  let minWinterPerHead = Infinity;
  const foodByYear: number[] = [];
  let extinctAt: number | null = null;
  let famineDays = 0;
  let spoiled = 0;
  let attacks = 0;
  const say = sim.say.bind(sim);
  sim.say = (msg: string) => {
    if (/zarpazo|^(Un|Una) (garrón|tragaluz|ojoverde) hirió/.test(msg)) attacks++;
    say(msg);
  };
  const addCard = sim.addCard.bind(sim);
  sim.addCard = (c) => {
    if (/^(Un|Una) (garrón|tragaluz|ojoverde) hirió a /.test(c.title)) attacks++;
    return addCard(c);
  };
  let keep = 100;
  for (let d = 0; d < days; d++) {
    strategyDay(sim, s);
    // Decisión de David del 2026-12-25 ("Sí, las dos"): la estrategia de mapa-local responde "¿Nos asentamos?" como
    // playEcon (strategyPaso), la simple y la adaptada; que se elija sola "Todavía no" es cosa del descuidado.
    strategyPaso(sim);
    spoiled += spoilageOf(sim).loss;
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    respond?.(sim);
    keep = Math.min(keep, keepPct(sim));
    if (sim.tick > TICKS_PER_YEAR && sim.stock.food < sim.agents.alive) famineDays++;
    const inYear = sim.tick % TICKS_PER_YEAR;
    if (inYear > (3 * TICKS_PER_YEAR) / 4 || inYear === 0) {
      minWinterFood = Math.min(minWinterFood, Math.floor(sim.stock.food));
      minWinterPerHead = Math.min(minWinterPerHead, Math.floor(sim.stock.food) / Math.max(1, sim.agents.alive));
    }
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
    minWinterPerHead: minWinterPerHead === Infinity ? 0 : minWinterPerHead,
    foodByYear,
    mined,
    famineDays,
    spoiled,
    attacks,
    farms: systemsState(sim)?.farms ?? 0,
    farmsDry: systemsState(sim)?.farmsDry ?? 0,
    extinctAt,
    keep,
    ms: performance.now() - t0,
  };
}

/** Comida al final de un otoño (ECON-01, fase 6f): año, comida guardada, vivos y días por cabeza. */
export interface AutumnFood {
  year: number;
  food: number;
  alive: number;
  days: number;
}

/** Resultado de la prueba de la comida (ECON-01). */
export interface EconRun {
  sim: Sim;
  autumns: AutumnFood[];
  /** Muertes de hambre y hambrunas (hechos de la crónica) en toda la partida. */
  hungerDeaths: number;
  famines: number;
  alive: number;
  ms: number;
  /** Pestes de los huertos: cuántas empezaron, cuántas brotaron y el menor tiempo (ticks) de la señal al daño. */
  pests: number;
  brotes: number;
  minWarn: number;
}

/**
 * ECON-01 (fase 6f, "Huertos vivos"): una partida como la del teléfono (lugar sugerido del mundo, 128×128×10, 7
 * fundadores) jugada `years` años con la estrategia normal (o la descuidada: nunca deja un bancal vacío), y la
 * comida por cabeza al final de cada otoño, con las pestes que hubo.
 */
export function playEcon(seed: number, years: number, careless = false, alEmpezar?: (sim: Sim) => void): EconRun {
  const t0 = performance.now();
  const ch = newWorldChoice(seed);
  const sg = ch.suggestions[seed % ch.suggestions.length];
  // Fase 8b: con las ruinas cercanas en el mapa, como la partida del teléfono (worker.ts).
  const sim = new Sim({ ...REAL_SITE, seed, site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)) });
  registerSystems(sim);
  const s = newStrategy();
  s.careless = careless;
  alEmpezar?.(sim); // fase 9, tramo 9c: la prueba de la economía con armas (elaboracion/armas-economia.slow.test.ts)
  const autumns: AutumnFood[] = [];
  const days = years * (TICKS_PER_YEAR / TICKS_PER_DAY);
  for (let d = 0; d < days; d++) {
    strategyDay(sim, s);
    // Decisión del 2026-12-24 (ECON-01 y el paso de era): el jugador normal responde "¿Nos asentamos?" con la misma
    // regla que playEras; que se elija sola "Todavía no" es cosa del descuidado.
    if (!careless) strategyPaso(sim);
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    if (sim.tick % TICKS_PER_YEAR === (3 * TICKS_PER_YEAR) / 4) {
      const alive = sim.agents.alive;
      const food = Math.floor(sim.stock.food);
      autumns.push({ year: Math.ceil(sim.tick / TICKS_PER_YEAR), food, alive, days: alive > 0 ? Math.round((food * 10) / alive) / 10 : 0 });
    }
    if (sim.agents.alive === 0) break;
  }
  const people = sim.people as People;
  let hungerDeaths = 0;
  for (let p = 0; p < people.count; p++) if (people.dead[p] && DEATH_CAUSES[people.deathCause[p]] === "hambre") hungerDeaths++;
  // Hechos de hambruna de la crónica (HechoTipo.Hambre: el comienzo y el fin de cada una).
  const famines = sim.cronica ? sim.cronica.count({ kinds: [HechoTipo.Hambre] }) : 0;
  const log = huertosOf(sim)?.log ?? [];
  let minWarn = Infinity;
  for (const r of log) if (r.brote >= 0) minWarn = Math.min(minWarn, r.brote - r.senal);
  const brotes = log.filter((r) => r.brote >= 0).length;
  return { sim, autumns, hungerDeaths, famines, alive: sim.agents.alive, ms: performance.now() - t0, pests: log.length, brotes, minWarn };
}

/**
 * Paso de era (2026-12-24): responde la carta de la pregunta con la forma pedida (o la primera); "no" dice "Todavía
 * no". La usan playEras (cuando indaga o con `forma`) y playEcon (el jugador normal), para que sean coherentes.
 */
export function strategyPaso(sim: Sim, _eras?: unknown, forma?: string): void {
  const eras = erasOf(sim);
  const c = eras ? sim.cards.find((x) => x.id === eras.st.pideCard) : undefined;
  const nx = eras?.nextDef;
  if (!eras || !c || !nx) return;
  const k = forma === "no" ? nx.formas.length : Math.max(0, nx.formas.findIndex((f) => f.id === forma));
  sim.apply({ type: "choose", card: c.id, option: k });
}
