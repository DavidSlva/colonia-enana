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
 *  - Seco (lluvia < 25, desierto): sequía en verano. No brota ni se recolecta en la ladera, los huertos de la
 *    superficie rinden la mitad y todos los huertos rinden el 75 % (poca agua).
 *  - La lluvia escala el rebrote (lluvia 55 = como siempre) y la vida del lugar, el tope de comida silvestre.
 *
 * Sin estado: es una función pura del lugar, con caché por Sim.
 */
import type { Sim } from "../sim";
import { Biome, DEFAULT_SITE, type SiteParams } from "../world/site";
import { FORAGE_YIELD, WILD_REGROW_PCT, FARM_WINTER_SURFACE_EVERY, N1_GATHER_MILLI, WILD_CAP_PCT } from "./tuning";

export interface Climate {
  /** Comida por casilla de comida silvestre de la superficie, por estación (0 = helada o seca: no se recolecta). */
  forageYield: readonly number[];
  /** % del tope de comida silvestre que rebrota por día, por estación. */
  regrowPct: readonly number[];
  /** Huertos de la superficie: dan en 1 de cada N pasadas (1 = siempre, 0 = nunca), por estación. */
  farmSurfaceEvery: readonly number[];
  /** % de lo que rinden todos los huertos (100 = como siempre; menos donde falta agua). */
  farmPct: number;
  /** Estaciones en que la intemperie hiela (frío en los niveles altos sin fuego). */
  cold: readonly boolean[];
  /** Recolección menuda de los N1, milésimas de ración por día, por estación. */
  n1GatherMilli: readonly number[];
  /** % de la superficie que puede cubrir la comida silvestre. */
  wildCapPct: number;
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
  return { forageYield: fy, regrowPct: rg, farmSurfaceEvery: fe, farmPct: dry ? 75 : 100, cold, n1GatherMilli: n1, wildCapPct, label };
}

const cache = new WeakMap<Sim, Climate>();
const DEFAULT_CLIMATE = climateFor(DEFAULT_SITE);

/** Clima de la partida (lugar por defecto si la Sim no tiene lugar). */
export function climateOf(sim: Sim): Climate {
  let c = cache.get(sim);
  if (!c) {
    c = sim.site ? climateFor(sim.site) : DEFAULT_CLIMATE;
    cache.set(sim, c);
  }
  return c;
}
