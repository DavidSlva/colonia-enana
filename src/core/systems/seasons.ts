/**
 * Economía de las estaciones (decisión del 2026-12-18 "Economía de las estaciones" en docs/decisiones.md).
 *
 * Una vez por día, al empezar el día:
 *  1. Rebrote de los hongos silvestres de la superficie (forage.ts `wildRegrow`): en primavera y verano
 *     brotan, en otoño poco y en invierno nada.
 *  2. La cuenta del invierno: el día WINTER_WARN_SUMMER_DAY del verano se estima la comida con la que la
 *     colonia llegará al invierno (lo guardado, los huertos, y lo que la recolección acopia sola en otoño) y
 *     cuántos de los 15 días del invierno cubre. Si no alcanza, carta roja "Se acerca el invierno" (la pausa
 *     automática la abre) con la cuenta en días y qué hacer. El día WINTER_WARN_AUTUMN_DAY del otoño, si
 *     todavía no alcanza, un recordatorio (carta ámbar). Al llegar el invierno, una línea en el registro.
 *
 * Sin estado propio: todo se decide por la fecha (el sistema corre en ticks fijos), así que guardar y
 * cargar no cambia nada. Azar solo en el rebrote (flujo "silvestre").
 */
import type { Sim } from "../sim";
import type { SystemsState } from "./state";
import { Tile } from "../map";
import { TICKS_PER_DAY, DAYS_PER_SEASON, TICKS_PER_SEASON, TICKS_PER_YEAR, dateOf } from "../calendar";
import { farmFoodPerDay } from "./farms";
import { forageTargetDays, wildRegrow } from "./forage";
import { WINTER_WARN_SUMMER_DAY, WINTER_WARN_AUTUMN_DAY, WINTER_WARN_COVER_PCT, HEARTH_COST } from "./tuning";
import { stoneAgeOf } from "./stoneage";
import { climateOf } from "./clima";
import { runPlace } from "./lugar";

export const SEASONS_PERIOD = TICKS_PER_DAY;

/** La cuenta del invierno (también para la interfaz). */
export interface WinterOutlook {
  /** Bocas que alimentar (vivos). */
  mouths: number;
  /** Días hasta el primer día del invierno (0 si ya es invierno). */
  daysToWinter: number;
  /** Días de invierno que quedan por pasar (15 si todavía no llegó). */
  winterDays: number;
  /** Comida guardada hoy. */
  food: number;
  /** Comida por día de los huertos ahora y en invierno. */
  farmsNow: number;
  farmsWinter: number;
  /** Comida estimada al empezar el invierno. */
  atWinter: number;
  /** Comida que hace falta para pasar el invierno entero. */
  need: number;
  /** Días de invierno cubiertos (puede ser más que winterDays). */
  coverDays: number;
  /** ¿Alcanza? */
  enough: boolean;
}

/**
 * ¿Hay un pronóstico de invierno con déficit vigente? Desde el día del primer aviso (verano, WINTER_WARN_SUMMER_DAY)
 * hasta el fin del invierno, si la cuenta no alcanza. Lo usa el director (REV3-09): sin migrantes ni respuestas
 * automáticas que gasten comida. En primavera no cuenta: una colonia nueva todavía no tiene huertos.
 * `fromSummerStart`: desde el primer día del verano (para no sacar una carta que se resolvería ya con el aviso).
 */
export function winterShortNow(sim: Sim, st: SystemsState, fromSummerStart = false): boolean {
  const d = dateOf(sim.tick);
  if (d.season === 0 || (d.season === 1 && d.day < (fromSummerStart ? 1 : WINTER_WARN_SUMMER_DAY))) return false;
  return !winterOutlook(sim, st).enough;
}

/**
 * Estimación honesta y simple: cada enano come 1 por día; los huertos dan lo suyo (la superficie, la mitad en
 * invierno); la recolección acopia sola hasta su meta del otoño (si los hongos alcanzan). Se ignoran la caza y
 * la cocina (las decide el jugador) y los nacimientos.
 */
export function winterOutlook(sim: Sim, st: SystemsState): WinterOutlook {
  const mouths = sim.agents.alive;
  const tick = sim.tick;
  const inYear = tick % TICKS_PER_YEAR;
  const winterStart = 3 * TICKS_PER_SEASON;
  const daysToWinter = inYear >= winterStart ? 0 : Math.ceil((winterStart - inYear) / TICKS_PER_DAY);
  const winterDays = inYear >= winterStart ? Math.ceil((TICKS_PER_YEAR - inYear) / TICKS_PER_DAY) : DAYS_PER_SEASON;
  const food = Math.max(0, Math.floor(sim.stock.food));
  const season = dateOf(tick).season;
  const clim = climateOf(sim);
  const farmsNow = farmFoodPerDay(st, season, TICKS_PER_DAY, clim);
  const farmsWinter = farmFoodPerDay(st, 3, TICKS_PER_DAY, clim);
  // Sin recolección: lo guardado más lo que sobra (o falta) de los huertos hasta el invierno.
  const bare = Math.max(0, food + (farmsNow - mouths) * daysToWinter);
  // La recolección acopia sola hasta la meta del otoño (si todavía no es invierno), pero no más que los
  // hongos que quedan en la ladera.
  let gathered = bare;
  if (daysToWinter > 0) {
    const goal = Math.ceil(mouths * forageTargetDays(2));
    gathered = Math.max(bare, Math.min(goal, bare + wildFoodLeft(sim)));
  }
  // Lo crudo se echa a perder hasta el invierno (lugar.ts): se descuenta con las milésimas de cada día que falta.
  let keep = 1;
  for (let dd = 0; dd < daysToWinter; dd++) keep *= 1 - (clim.spoilPermille[dateOf(tick + dd * TICKS_PER_DAY).season] ?? 0) / 1000;
  const atWinter = Math.floor(gathered * keep);
  const need = Math.max(0, (mouths - farmsWinter) * winterDays);
  const perDay = mouths - farmsWinter;
  const coverDays = perDay <= 0 ? Infinity : atWinter / perDay;
  const enough = mouths === 0 || coverDays * 100 >= winterDays * WINTER_WARN_COVER_PCT;
  return { mouths, daysToWinter, winterDays, food, farmsNow, farmsWinter, atWinter, need, coverDays, enough };
}

/** Comida que dan los hongos que quedan hoy en la ladera (a 1 por casilla: lo que rinden en otoño). */
function wildFoodLeft(sim: Sim): number {
  const plane = sim.map.w * sim.map.h;
  const tiles = sim.map.tiles;
  let n = 0;
  for (let i = 0; i < plane; i++) if (tiles[i] === Tile.Fungus) n++;
  return n;
}

/**
 * Consejo de caza y cocina para la carta del invierno, solo con lo que se puede hacer hoy (AUD3-02): cocinar si
 * hay una hoguera con combustible (o huertos que den tallos), armarla si alcanza la piedra; si no, nada de fuego.
 */
function cookAdvice(sim: Sim, st: SystemsState): string {
  const hunt = ", cazar corzuelos antes de que se vayan";
  const stone = stoneAgeOf(sim);
  if (!stone) return hunt;
  const fuelSource = stone.fuel > 0 || stone.hearthFuel.some((f) => f > 0) || st.farms > 0;
  if (stone.hearthPos.length > 0)
    return fuelSource ? `${hunt} y cocinar en la hoguera 🔥 (2 crudas dan 3 raciones)` : `${hunt} y juntar combustible para la hoguera (excavar tierra)`;
  if (sim.stock.stone >= HEARTH_COST) return `${hunt} y armar una hoguera 🔥 (${HEARTH_COST} de piedra) para cocinar: 2 crudas dan 3 raciones`;
  return hunt;
}

/** Origen de las cartas de pronóstico del invierno: se reemplazan entre sí y se quitan al llegar el invierno. */
export const FORECAST_SOURCE = "pronostico_invierno";
function dropForecast(sim: Sim): void {
  if (sim.cards.some((c) => c.source === FORECAST_SOURCE)) sim.cards = sim.cards.filter((c) => c.source !== FORECAST_SOURCE);
}

const days = (n: number) => (n === 1 ? "1 día" : `${n} días`);

export function runSeasons(sim: Sim, st: SystemsState): void {
  wildRegrow(sim);
  runPlace(sim, st);
  const d = dateOf(sim.tick);
  if (sim.agents.alive === 0) return;
  const clim = climateOf(sim);
  if (d.season === 0 && d.day === 1 && sim.tick > 0) sim.say("Llegó la primavera: los hongos silvestres vuelven a brotar en la ladera.");
  // Fase 4: el clima del lugar avisa lo suyo (otoño helado en la tundra, sequía en el desierto).
  if (d.season === 2 && d.day === 1 && clim.cold[2]) sim.say("Llegó el otoño y aquí ya hiela: la ladera no da más hasta la primavera.");
  if (d.season === 1 && d.day === 1 && clim.forageYield[1] <= 0) sim.say("Llegó el verano seco: la ladera no da nada hasta que vuelvan las lluvias.");
  const summer = d.season === 1 && d.day === WINTER_WARN_SUMMER_DAY;
  const autumn = d.season === 2 && d.day === WINTER_WARN_AUTUMN_DAY;
  const winter = d.season === 3 && d.day === 1;
  if (!summer && !autumn && !winter) return;
  const o = winterOutlook(sim, st);
  if (winter) {
    // El pronóstico ya no vale: llegó el invierno (REV3-05). La línea del registro dice cómo empieza.
    dropForecast(sim);
    const how = clim.forageYield[3] > 0 ? "Llegó el invierno, suave: la ladera sigue dando algo." : "Llegó el invierno: los hongos de la ladera se helaron.";
    sim.say(o.enough ? `${how} La comida guardada alcanza.` : `${how} La comida alcanza para unos ${days(Math.floor(o.coverDays))} de 15.`);
    return;
  }
  if (o.enough) return;
  const cover = Math.floor(o.coverDays);
  const short = Math.max(1, Math.ceil(o.need - o.atWinter));
  const farmTxt = o.farmsNow > 0 ? `, y los huertos dan ${Math.round(o.farmsNow)} por día (${Math.round(o.farmsWinter)} en invierno)` : "";
  const text =
    `Faltan ${days(o.daysToWinter)} para el invierno. En invierno no hay hongos silvestres y los huertos de la superficie dan la mitad. ` +
    `Hoy hay ${o.food} de comida para ${o.mouths} enanos${farmTxt}. Al ritmo de ahora, la comida alcanzará para ${days(cover)} de los 15 del invierno: faltan unos ${short}. ` +
    `Qué hacer: plantar un huerto 🌱 (bajo tierra no se hiela${clim.dryFarmPct < 100 ? "; junto al agua rinde entero" : ""})${cookAdvice(sim, st)}.`;
  dropForecast(sim); // la cuenta nueva reemplaza a la vieja: nunca dos pronósticos con números distintos
  sim.addCard({
    source: FORECAST_SOURCE,
    title: summer ? "Se acerca el invierno" : "El invierno está cerca",
    text,
    options: [],
    gravity: summer ? "amenaza" : "mala",
    cause: `Comida prevista al empezar el invierno: ~${o.atWinter}. Para 15 días con ${o.mouths} enanos hacen falta ~${o.need}.`,
  });
  sim.say(`Se acerca el invierno: la comida alcanzará para ${days(cover)} de 15. Un huerto 🌱, caza o cocina pueden salvar a la colonia.`);
}
