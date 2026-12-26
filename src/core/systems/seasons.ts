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
import { huertosOf } from "./huertos";
import { forageTargetDays, wildRegrow } from "./forage";
import { WINTER_WARN_SUMMER_DAY, WINTER_WARN_AUTUMN_DAY, WINTER_WARN_COVER_PCT, HEARTH_COST, DROUGHT_WARN_SPRING_DAY } from "./tuning";
import { stoneAgeOf } from "./stoneage";
import { climateOf } from "./clima";
import { runPlace } from "./lugar";
import { aguaOf } from "./agua";
import { CARTA_SEQUIA } from "../../content/sequia";

export const SEASONS_PERIOD = TICKS_PER_DAY;

/** Sequías, parte 1: lo que src/core/sequia hace al empezar cada día (antes que todo lo de las estaciones). */
const sequiaDiaHook = new WeakMap<Sim, () => void>();
export function ponerSequiaDia(sim: Sim, f: () => void): void {
  sequiaDiaHook.set(sim, f);
}

/** Comida por día que se espera de los bancales en una estación (fase 6f, huertos.ts; 0 sin el módulo). */
function farmFoodPerDay(sim: Sim, season: number): number {
  return huertosOf(sim)?.foodPerDay(season) ?? 0;
}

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
export function winterOutlook(sim: Sim, _st: SystemsState): WinterOutlook {
  const mouths = sim.agents.alive;
  const tick = sim.tick;
  const inYear = tick % TICKS_PER_YEAR;
  const winterStart = 3 * TICKS_PER_SEASON;
  const daysToWinter = inYear >= winterStart ? 0 : Math.ceil((winterStart - inYear) / TICKS_PER_DAY);
  const winterDays = inYear >= winterStart ? Math.ceil((TICKS_PER_YEAR - inYear) / TICKS_PER_DAY) : DAYS_PER_SEASON;
  const food = Math.max(0, Math.floor(sim.stock.food));
  const season = dateOf(tick).season;
  const clim = climateOf(sim);
  const farmsNow = farmFoodPerDay(sim, season);
  const farmsWinter = farmFoodPerDay(sim, 3);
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

/**
 * Cuenta de la sequía (REV4-03), el día DROUGHT_WARN_SPRING_DAY de la primavera donde el verano es seco: con lo
 * guardado y los huertos de hoy, cuántos días alcanza la comida si la ladera deja de dar al llegar el verano. Si no
 * pasa el verano entero, carta "Se acerca la sequía" (amenaza: pausa) con la cuenta y qué hacer; si alcanza, una
 * línea en el registro. Como la del invierno: honesta y simple (cada enano come 1 por día; se ignoran caza y cocina).
 */
/**
 * Días que alcanza la comida guardada desde hoy, hasta `horizonte`: cada enano come 1 por día y los huertos dan lo de
 * cada estación (`foodPerDay`, con el cuidado que la colonia da sola). Honesta y simple, como la cuenta del invierno: se
 * ignoran caza, pesca, cocina y lo que se pudre. La usan la cuenta de la sequía de los lugares secos y la carta de la
 * sequía (sequías, parte 1); la parte 2 la leerá para saber cuándo apretarse.
 */
export function diasDeComida(sim: Sim, horizonte: number, bocasPct = 100): number {
  // `bocasPct`: lo que come cada enano (100 = una ración por día; con media ración de la sequía, parte 2, menos).
  const mouths = (sim.agents.alive * bocasPct) / 100;
  let left = Math.max(0, Math.floor(sim.stock.food));
  const farms = new Map<number, number>();
  let lasts = 0;
  while (lasts < horizonte) {
    const season = dateOf(sim.tick + lasts * TICKS_PER_DAY).season;
    let f = farms.get(season);
    if (f === undefined) farms.set(season, (f = farmFoodPerDay(sim, season)));
    left += f - mouths;
    if (left < 0) break;
    lasts++;
  }
  return lasts;
}

function droughtWarning(sim: Sim, st: SystemsState): void {
  const mouths = sim.agents.alive;
  const food = Math.max(0, Math.floor(sim.stock.food));
  const inYear = sim.tick % TICKS_PER_YEAR;
  const toSummer = Math.max(0, Math.ceil((TICKS_PER_SEASON - inYear) / TICKS_PER_DAY));
  const farmsSpring = farmFoodPerDay(sim, 0);
  const farmsSummer = farmFoodPerDay(sim, 1);
  // Días que dura la comida: hasta el verano (con los huertos de la primavera) y después con los del verano seco.
  const horizon = toSummer + DAYS_PER_SEASON;
  const lasts = diasDeComida(sim, horizon);
  const through = lasts >= horizon;
  if (through) {
    sim.say(`Se acerca el verano seco: en ${days(toSummer)} la ladera dejará de dar. La comida guardada y los huertos alcanzan para pasarlo.`);
    return;
  }
  const when = lasts < toSummer ? `ni siquiera llega al verano: alcanza para ${days(lasts)}` : `alcanza para ${days(lasts)}: ${days(lasts - toSummer)} del verano, de 15`;
  const farmTxt = farmsSpring > 0 ? ` y los huertos dan ${Math.round(farmsSpring * 10) / 10} por día (${Math.round(farmsSummer * 10) / 10} en el verano)` : "";
  sim.addCard({
    title: "Se acerca la sequía",
    text:
      `Faltan ${days(toSummer)} para el verano seco: la ladera no dará nada y los huertos de arriba, la mitad. ` +
      `Hoy hay ${food} de comida para ${mouths} enanos${farmTxt}. Al ritmo de ahora, la comida ${when}.${farmWhy(sim)} ` +
      `Qué hacer: plantar huertos 🌱 bajo tierra${farLine(sim, (l) => `, junto al agua (crecen enteros; ${l})`)}${cookAdvice(sim, st)}.`,
    options: [],
    gravity: lasts < toSummer + 5 ? "amenaza" : "mala",
    cause: `Llueve poco aquí (lluvia ${sim.site.rainfall} de 100): en verano la ladera se seca. Comida para ${days(lasts)} con ${mouths} enanos.`,
  });
  sim.say(`Se acerca la sequía: la comida alcanzará para ${days(lasts)}. Un huerto 🌱 junto al agua puede salvar a la colonia.`);
}

/** Horizonte de la carta de la sequía: más allá se dice "más de". */
export const SEQUIA_HORIZONTE_DIAS = 2 * DAYS_PER_SEASON * 4;

/**
 * Sequías, parte 1: la carta de cada primavera seca (la cuenta de `droughtWarning` con los huertos de la sequía). Dice
 * que no llovió y para cuántos días hay comida; nunca cuánto va a durar. `region`: el nombre de la región ("" sin mundo).
 */
export function cartaSequia(sim: Sim, otraVez: boolean, region: string, fuente: string): void {
  if (sim.agents.alive <= 0) return;
  const bocas = sim.agents.alive;
  const comida = Math.max(0, Math.floor(sim.stock.food));
  const dura = diasDeComida(sim, SEQUIA_HORIZONTE_DIAS);
  const mas = dura >= SEQUIA_HORIZONTE_DIAS;
  const rio = aguaOf(sim)?.hayAguaDurable() ?? false;
  if (sim.cards.some((c) => c.source === fuente)) sim.cards = sim.cards.filter((c) => c.source !== fuente);
  sim.addCard({
    source: fuente,
    title: CARTA_SEQUIA.titulo(otraVez),
    text: CARTA_SEQUIA.texto({ otraVez, comida, bocas, dura, mas, rio, seco: sim.site.rainfall < 25 }),
    options: [],
    gravity: dura < 3 * DAYS_PER_SEASON ? "amenaza" : "mala",
    cause: CARTA_SEQUIA.causa(region, dura, mas, bocas),
  });
  sim.say(CARTA_SEQUIA.barra(dura, mas));
}

/**
 * CIE6-03: lo que crece un bancal lejos del agua, real (con el riego a mano y la barba: huertos.ts `lejosTexto`), dentro
 * de la frase `f`; "" donde lo seco no importa.
 */
function farLine(sim: Sim, f: (lejos: string) => string): string {
  const l = huertosOf(sim)?.lejosTexto() ?? "";
  return l ? f(l) : "";
}

/** CIE6-03: lo que más les falta hoy a los bancales (huertos.ts `porQueFalta`), si algo les falta: " Faltan manos: …". */
function farmWhy(sim: Sim): string {
  const f = huertosOf(sim)?.porQueFalta();
  return f && f.id !== "nada" && f.id !== "sin_bancales" ? ` ${f.texto}` : "";
}

/** Origen de las cartas de pronóstico del invierno: se reemplazan entre sí y se quitan al llegar el invierno. */
export const FORECAST_SOURCE = "pronostico_invierno";
function dropForecast(sim: Sim): void {
  if (sim.cards.some((c) => c.source === FORECAST_SOURCE)) sim.cards = sim.cards.filter((c) => c.source !== FORECAST_SOURCE);
}

const days = (n: number) => (n === 1 ? "1 día" : `${n} días`);

/** Qué pasa en el invierno de este lugar, según su clima (REV4-08: la tundra no da nada arriba; la selva no hiela). */
function winterLine(clim: ReturnType<typeof climateOf>): string {
  const wild = clim.forageYield[3] > 0 ? "la ladera da poco" : "no hay hongos silvestres";
  const fe = clim.farmSurfaceEvery[3];
  const farms = fe === 0 ? "los huertos de la superficie no dan nada" : fe === 1 ? "los huertos de la superficie siguen dando" : fe === 2 ? "los huertos de la superficie dan la mitad" : `los huertos de la superficie dan 1 de cada ${fe} veces`;
  return `En invierno ${wild} y ${farms}.`;
}

export function runSeasons(sim: Sim, st: SystemsState): void {
  // Sequías, parte 1 (src/core/sequia): empieza, sigue o termina al empezar el día, antes de que la ladera rebrote.
  sequiaDiaHook.get(sim)?.();
  wildRegrow(sim);
  runPlace(sim, st);
  const d = dateOf(sim.tick);
  if (sim.agents.alive === 0) return;
  const clim = climateOf(sim);
  if (d.season === 0 && d.day === 1 && sim.tick > 0 && !clim.sequia) sim.say("Llegó la primavera: los hongos silvestres vuelven a brotar en la ladera.");
  // Fase 4: el clima del lugar avisa lo suyo (otoño helado en la tundra, sequía en el desierto).
  if (d.season === 2 && d.day === 1 && clim.cold[2]) sim.say("Llegó el otoño y aquí ya hiela: la ladera no da más hasta la primavera.");
  if (d.season === 1 && d.day === 1 && clim.forageYield[1] <= 0) sim.say("Llegó el verano seco: la ladera no da nada hasta que vuelvan las lluvias.");
  // En un año de sequía la carta de la sequía ya dio la cuenta (con los huertos de la sequía).
  if (d.season === 0 && d.day === DROUGHT_WARN_SPRING_DAY && clim.drought && !clim.sequia) droughtWarning(sim, st);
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
    `Faltan ${days(o.daysToWinter)} para el invierno. ${winterLine(clim)} ` +
    `Hoy hay ${o.food} de comida para ${o.mouths} enanos${farmTxt}. Al ritmo de ahora, la comida alcanzará para ${days(cover)} de los 15 del invierno: faltan unos ${short}.${farmWhy(sim)} ` +
    `Qué hacer: plantar un huerto 🌱 (${clim.cold[3] ? "bajo tierra no se hiela" : "bajo tierra rinde igual todo el año"}${farLine(sim, (l) => `; junto al agua crece entero, ${l}`)})${cookAdvice(sim, st)}.`;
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
