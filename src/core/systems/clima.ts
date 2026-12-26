/**
 * Clima del lugar (fase 4; decisión "Mapa local según el lugar" en docs/decisiones.md): cómo el sitio elegido
 * (temperatura, lluvia, bioma, vida) cambia las estaciones. El calendario es el mismo en todas partes (4 estaciones
 * de 15 días); lo que cambia es lo que da cada estación:
 *
 *  - Templado (el lugar por defecto): los números de siempre de tuning.ts (invierno helado, otoño escaso).
 *  - Frío (temperatura ≤ 0, tundra): el frío dura más. El otoño ya es helado (no se recolecta, hace frío a la
 *    intemperie) y la primavera llega tarde; los huertos de la superficie no dan nada en invierno.
 *  - Cálido (temperatura ≥ 22, selva y desiertos cálidos): sin invierno duro. Todo el año brota algo y nadie se hiela.
 *  - Templado cálido (16..21): invierno suave, sin helada.
 *  - Seco (lluvia < 25, desierto): sequía en verano. No brota ni se recolecta en la ladera y los huertos de la
 *    superficie rinden la mitad en verano.
 *  - La lluvia escala el rebrote (lluvia 55 = como siempre) y la vida del lugar, el tope de comida silvestre.
 *
 * Decisión "El lugar aprieta" (docs/decisiones.md):
 *  - Huertos y agua: un huerto sin agua a FARM_WATER_RADIUS casillas (un "huerto seco", arriba o abajo) rinde según
 *    la humedad del lugar (`dryFarmPct`: 25 % en tierra seca, 50 % con poca lluvia, entero donde llueve o la roca es
 *    húmeda). Bajo tierra no hay estaciones, pero sí sed: es lo que hace que el lugar pese también abajo.
 *  - La comida cruda se echa a perder (`spoilPermille`, milésimas por día de lo crudo guardado): más con calor y
 *    humedad, casi nada en las estaciones en que hiela. Lo cocinado al fuego no se pudre.
 *
 * Sin estado: es una función pura del lugar, con caché por Sim.
 */
import type { Sim } from "../sim";
import { Biome, DEFAULT_SITE, DRY_FARM_PCT, waterLevel, type SiteParams } from "../world/site";
import { FORAGE_YIELD, WILD_REGROW_PCT, FARM_WINTER_SURFACE_EVERY, N1_GATHER_MILLI, WILD_CAP_PCT } from "./tuning";

export interface Climate {
  /** Comida por casilla de comida silvestre de la superficie, por estación (0 = helada o seca: no se recolecta). */
  forageYield: readonly number[];
  /** % del tope de comida silvestre que rebrota por día, por estación. */
  regrowPct: readonly number[];
  /** Huertos de la superficie: dan en 1 de cada N pasadas (1 = siempre, 0 = nunca), por estación. */
  farmSurfaceEvery: readonly number[];
  /** % de lo que rinde un huerto sin agua cerca, arriba o abajo (la humedad del lugar, `waterLevel`). */
  dryFarmPct: number;
  /** Comida cruda que se echa a perder por día, en milésimas de lo guardado, por estación (SPOIL_FROZEN si hiela). */
  spoilPermille: readonly number[];
  /** Estaciones en que la intemperie hiela (frío en los niveles altos sin fuego). */
  cold: readonly boolean[];
  /** Recolección menuda de los N1, milésimas de ración por día, por estación. */
  n1GatherMilli: readonly number[];
  /** % de la superficie que puede cubrir la comida silvestre. */
  wildCapPct: number;
  /**
   * Batería lenta del 2026-12-24 (decisión "El lugar vuelve a apretar"): tierra de helada larga (temperatura media ≤ 0, el
   * ❄ 3 de la tarjeta), donde la roca de los primeros niveles (1..COLD_MAX_Z) también hiela en las estaciones `cold`.
   */
  rocaHiela: boolean;
  /** Verano seco (lluvia < 25): la ladera no da nada ni rebrota y los huertos de arriba dan la mitad. */
  drought: boolean;
  /**
   * Sequías, parte 1 (src/core/sequia): hay una sequía en la región. No llueve en las charcas (agua.ts `lluviaDia`), el
   * verano es seco como en un lugar seco, la ladera rebrota a la mitad y los bancales casi no crecen (huertos.ts
   * `waterPct`). Ausente o false: el clima de siempre del lugar.
   */
  sequia?: boolean;
  /** Nombre del clima para la interfaz. */
  label: string;
}

const WILD_CAP_BY_BIOME: Record<number, number> = {
  [Biome.Bosque]: 4,
  [Biome.Pradera]: 4,
  [Biome.Tundra]: 2,
  [Biome.Desierto]: 2,
  [Biome.Pantano]: 5,
  [Biome.Montaña]: 3,
  [Biome.Selva]: 6,
};

/** Milésimas por día que se pudren en las estaciones en que hiela (la helada conserva casi todo). */
export const SPOIL_FROZEN = 5;

/** Clima de un lugar. Con DEFAULT_SITE da exactamente las constantes de tuning.ts. */
export function climateFor(site: SiteParams): Climate {
  const t = site.temperature;
  const rain = site.rainfall;
  let fy = [...FORAGE_YIELD];
  let rg = [...WILD_REGROW_PCT];
  let fe = [1, 1, 1, FARM_WINTER_SURFACE_EVERY];
  let cold = [false, false, false, true];
  let label = "templado, con invierno helado";
  if (t <= 0) {
    fy = [1, 2, 0, 0];
    rg = [2, 4, 0, 0];
    fe = [2, 1, 2, 0];
    cold = [false, false, true, true];
    label = "frío: otoño helado e invierno largo";
  } else if (t >= 22) {
    fy = [2, 2, 2, 1];
    rg = [6, 6, 5, 3];
    fe = [1, 1, 1, 1];
    cold = [false, false, false, false];
    label = "cálido, sin invierno";
  } else if (t >= 16) {
    fy = [2, 2, 1, 1];
    rg = [5, 5, 3, 1];
    fe = [1, 1, 1, 1];
    cold = [false, false, false, false];
    label = "templado, de invierno suave";
  }
  const dry = rain < 25;
  if (dry) {
    fy[1] = 0;
    rg[1] = 0;
    rg[0] = Math.min(rg[0], 3);
    if (fe[1] !== 0) fe[1] = 2;
    label += "; sequía en verano";
  }
  rg = rg.map((p) => (p > 0 ? Math.max(1, Math.round((p * (rain + 50)) / 105)) : 0));
  const n1 = fy.map((y) => (y >= 2 ? N1_GATHER_MILLI[0] : y === 1 ? N1_GATHER_MILLI[2] : 0));
  const base = WILD_CAP_BY_BIOME[site.biome] ?? WILD_CAP_PCT;
  const wildCapPct = Math.max(1, Math.round((base * (site.life + 50)) / 100));
  // Se pudre: base por el calor del lugar, +5 en verano, +10 con lluvia abundante, −5 en el aire seco; 0,5 % si hiela.
  const heat = t <= 0 ? 10 : t >= 22 ? 25 : t >= 16 ? 20 : 15;
  const damp = rain >= 60 ? 10 : dry ? -5 : 0;
  const spoil = cold.map((c, s) => (c ? SPOIL_FROZEN : heat + (s === 1 ? 5 : 0) + damp));
  const dryFarmPct = DRY_FARM_PCT[waterLevel(site)];
  return { forageYield: fy, regrowPct: rg, farmSurfaceEvery: fe, dryFarmPct, spoilPermille: spoil, cold, rocaHiela: t <= 0, n1GatherMilli: n1, wildCapPct, drought: dry, label };
}

/** "1,5 %" a partir de milésimas (para los textos de lo que se pudre). */
export function pctOfPermille(pm: number): string {
  return `${pm % 10 === 0 ? pm / 10 : (pm / 10).toFixed(1).replace(".", ",")} %`;
}

/**
 * Sequías, parte 1: el clima de un año de sequía sobre el del lugar. El verano es seco en todas partes (la ladera no da
 * ni rebrota y los huertos de arriba dan la mitad, como en un lugar seco), en las otras estaciones la ladera da como
 * mucho 1 y rebrota a la mitad. Los lugares secos conservan su verano seco: ahí la sequía suma a lo que ya apretaba.
 */
export function climaDeSequia(c: Climate): Climate {
  const fy = c.forageYield.map((y, s) => (s === 1 ? 0 : Math.min(y, 1)));
  const rg = c.regrowPct.map((p, s) => (s === 1 || p <= 0 ? 0 : Math.max(1, p >> 1)));
  const fe = c.farmSurfaceEvery.map((e, s) => (s === 1 && e === 1 ? 2 : e));
  const n1 = fy.map((y) => (y >= 2 ? N1_GATHER_MILLI[0] : y === 1 ? N1_GATHER_MILLI[2] : 0));
  return { ...c, forageYield: fy, regrowPct: rg, farmSurfaceEvery: fe, n1GatherMilli: n1, sequia: true, label: `${c.label}; año de sequía` };
}

const cache = new WeakMap<Sim, Climate>();
const cacheSeco = new WeakMap<Sim, Climate>();
const DEFAULT_CLIMATE = climateFor(DEFAULT_SITE);
/** Sequías, parte 1: ¿hay una sequía en la región de la partida? (lo pone src/core/sequia; sin él, nunca). */
const sequiaDe = new WeakMap<Sim, () => boolean>();

/** Sequías, parte 1: src/core/sequia dice aquí si la región está en sequía. */
export function ponerSequiaClima(sim: Sim, activa: () => boolean): void {
  sequiaDe.set(sim, activa);
}

/** Clima de la partida (lugar por defecto si la Sim no tiene lugar); en un año de sequía, `climaDeSequia`. */
export function climateOf(sim: Sim): Climate {
  let c = cache.get(sim);
  if (!c) {
    c = sim.site ? climateFor(sim.site) : DEFAULT_CLIMATE;
    cache.set(sim, c);
  }
  const seca = sequiaDe.get(sim);
  if (seca && seca()) {
    let s = cacheSeco.get(sim);
    if (!s) {
      s = climaDeSequia(c);
      cacheSeco.set(sim, s);
    }
    return s;
  }
  return c;
}
