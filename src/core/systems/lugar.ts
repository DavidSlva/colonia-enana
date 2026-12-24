/**
 * Lo que el lugar aprieta (decisión "El lugar aprieta" en docs/decisiones.md): la comida que se echa a perder y los
 * huertos secos, con sus avisos. Corre una vez por día desde seasons.ts.
 *
 *  - Se pudre: cada día se pierde `Climate.spoilPermille[estación]` milésimas de la comida CRUDA guardada (lo
 *    cocinado al fuego aguanta), redondeado hacia abajo: lo poco se come antes de pudrirse y lo mucho no crece sin
 *    fin. Más con calor y humedad; casi nada en las estaciones en que hiela (la helada conserva).
 *  - Huertos secos (huertos.ts, CIE6-03): bancales cuya condición que falta es el agua (sin agua viva a
 *    FARM_WATER_RADIUS casillas en su nivel): crecen según la humedad del lugar, o al 75 % regados a mano o con barba.
 *
 * Sin estado propio: la pérdida sale de lo guardado y de la fecha; los avisos de una sola vez usan las marcas del
 * motor de eventos (se guardan con él).
 */
import type { Sim } from "../sim";
import type { SystemsState } from "./state";
import { SEASONS, dateOf } from "../calendar";
import { climateOf, pctOfPermille, SPOIL_FROZEN } from "./clima";
export { pctOfPermille };
import { stoneAgeOf } from "./stoneage";
import { vistaGanchos } from "./vista-ganchos";
import { eventsOf } from "../events";
import { FARM_WATER_RADIUS } from "./tuning";
import { worldOf } from "../world";
import { huertosOf } from "./huertos";
import { tieneForma } from "../eras/forma";
import { EFECTO_FORMA } from "../../content/eras";

/** Lo que se pudre hoy: milésimas por día de la estación, comida cruda guardada y cuánto se pierde. */
export interface Spoilage {
  permille: number;
  raw: number;
  loss: number;
}


export function spoilageOf(sim: Sim): Spoilage {
  const pm = climateOf(sim).spoilPermille[dateOf(sim.tick).season] ?? 0;
  const cooked = stoneAgeOf(sim)?.cooked ?? 0;
  const raw = Math.max(0, Math.floor(sim.stock.food - cooked));
  // "Magia y dioses" (MD2): la marca de frescor (st.arcano.podrir, 100 sin nada) parte lo que se pudre, nunca bajo el 25 %.
  const keep = keepPct(sim);
  const pod = eventsOf(sim)?.ctx.st.arcano.podrir(-1) ?? 100;
  const k = pod >= 100 ? keep : Math.max(Math.min(keep, 25), Math.floor((keep * pod) / 100));
  // Paso de era con sentido (2026-12-24): "Lo de todos" guarda lo crudo en el almacén común, con ronda.
  const kc = tieneForma(sim, "comun") ? Math.floor((k * EFECTO_FORMA.pudrePct) / 100) : k;
  return { permille: pm, raw, loss: Math.floor((raw * pm * kc) / 100_000) };
}

/**
 * % de lo que se pudre que se sigue pudriendo según el saber (fase 5, src/core/saber): vasijas de barro cocido
 * −40, humo que guarda −25, despensa de roca −20 (sumados, nunca menos del 25 %). Sin el módulo, 100.
 */
export function keepPct(sim: Sim): number {
  const s = sim.saber;
  if (!s) return 100;
  // Fase 6e, tajada 3: con los objetos del saber (systems/vista.ts) lo que conserva es lo que se ve: las vasijas que
  // cubren lo crudo, el ahumadero que humea y los estantes de la despensa. Sin ese módulo, la regla del saber solo.
  const g = vistaGanchos(sim);
  if (g) {
    const raw = Math.max(0, Math.floor(sim.stock.food - (stoneAgeOf(sim)?.cooked ?? 0)));
    return Math.max(25, 100 - g.conserva(raw));
  }
  const pct = 100 - (s.unlocked("vasijas") ? 40 : 0) - (s.unlocked("conserva") ? 25 : 0) - (s.unlocked("almacen") ? 20 : 0);
  return Math.max(25, pct);
}

const FLAG_SPOIL = "lugar:pudre";
const FLAG_DRY = "lugar:huerto_seco";
/** Pérdida diaria desde la que se avisa con una carta (una vez por partida). */
const SPOIL_CARD_FROM = 5;

/** Una vez por día: se echa a perder lo crudo y se avisa lo nuevo (una carta la primera vez, una línea al cambiar de estación). */
export function runPlace(sim: Sim, st: SystemsState): void {
  const sp = spoilageOf(sim);
  if (sp.loss > 0) {
    sim.stock.food -= sp.loss;
    huertosOf(sim)?.rotted(sp.loss); // fase 6f: lo podrido vuelve a la cama de los hongos (y atrae la mosquilla)
  }
  if (sim.agents.alive === 0) return;
  const d = dateOf(sim.tick);
  const clim = climateOf(sim);
  const ev = eventsOf(sim);
  const flags = ev?.state.flags;
  if (d.day === 1 && sim.tick > 0) {
    const prev = clim.spoilPermille[(d.season + 3) % 4] ?? 0;
    if (clim.cold[d.season] && !clim.cold[(d.season + 3) % 4]) sim.say("Hiela: la comida guardada casi no se echa a perder.");
    else if (sp.permille > prev && sp.raw >= 50)
      sim.say(`Llegó ${SEASONS[d.season]}: la comida cruda guardada se pudre más rápido (${pctOfPermille(sp.permille)} por día).`);
  }
  if (flags && sp.loss >= SPOIL_CARD_FROM && !flags.has(FLAG_SPOIL)) {
    flags.set(FLAG_SPOIL, -1); // -1: para siempre (con el tick de hoy, el director la borraba y la carta volvía)
    sim.addCard({
      title: "La comida se echa a perder",
      text:
        `Hoy se pudrieron ${sp.loss} de comida. Aquí lo crudo guardado se pierde a ${pctOfPermille(sp.permille)} por día en ${SEASONS[d.season]}` +
        `${clim.cold.some(Boolean) ? `; con la helada, solo ${pctOfPermille(SPOIL_FROZEN)}` : ""}. Lo cocinado al fuego no se pudre. ` +
        // Comerciantes solo si hay mundo (AUD4-10): sin él (partidas v3) no llega ninguna visita.
        `Lo que sobra rinde más en bocas nuevas${worldOf(sim) ? " o en tratos con los comerciantes" : ""} que guardado.`,
      options: [],
      gravity: "neutra",
      cause: `Con ${sp.raw} de comida cruda guardada, el ${pctOfPermille(sp.permille)} se pierde cada día: ${spoilCause(sim)}.`,
    });
  }
  const h = huertosOf(sim);
  if (flags && h && st.farmsDry > 0 && !flags.has(FLAG_DRY)) {
    flags.set(FLAG_DRY, -1);
    // CIE6-03: el % real de los bancales (ley del mínimo, con el riego a mano y la barba), no la regla de antes de la 6f.
    const { casillas: n, pct } = h.secos();
    const { solo, cuidado } = h.secoPct();
    sim.addCard({
      title: "Huertos secos",
      text:
        `${n === 1 ? "Una casilla de bancal no tiene" : `${n} casillas de bancal no tienen`} agua viva a ${FARM_WATER_RADIUS} casillas: ${n === 1 ? "crece" : "crecen"} hoy al ${pct} %. ` +
        `Aquí la roca es ${clim.dryFarmPct <= 25 ? "seca" : "poco húmeda"}: lejos del agua, un bancal crece al ${solo} % sin riego` +
        `${cuidado > solo ? `, y al ${cuidado} % si lo riegan a mano o es barba de roca` : ""}. ` +
        `Junto a una charca, una acequia o el agua de lo hondo, crece entero.`,
      options: [],
      gravity: "mala",
      cause: `Llueve poco en este lugar (lluvia ${sim.site?.rainfall ?? "?"} de 100) y la roca no guarda agua.`,
    });
  }
}

/** Por qué se pudre tanto aquí, en pocas palabras. */
function spoilCause(sim: Sim): string {
  const s = sim.site;
  if (!s) return "el clima templado";
  const hot = s.temperature >= 22 ? "el calor" : s.temperature >= 16 ? "el clima templado cálido" : s.temperature <= 0 ? "el frío, que ayuda" : "el clima templado";
  const wet = s.rainfall >= 60 ? " y la humedad" : s.rainfall < 25 ? " (el aire seco ayuda un poco)" : "";
  return `${hot}${wet}${tieneForma(sim, "comun") ? ` (el almacén común con ronda pierde un ${100 - EFECTO_FORMA.pudrePct} % menos)` : ""}`;
}
