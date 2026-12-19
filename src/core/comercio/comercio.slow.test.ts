/**
 * Prueba lenta de la fase 7c, tramos 0 y 1 (no corre con `npm test`; se corre con `npm run test:lento`): el comercio no saca a
 * la comida de su banda (ECON-01). 20 semillas × 30 años en un lugar del mundo (mapa de 64×64×4, 10 colonos, todos los
 * sistemas y el módulo del mundo), jugadas por la estrategia simple y un jugador que ACEPTA TODOS los tratos (lo peor
 * para la comida: entra y sale todo lo que se ofrece).
 *
 * La banda absoluta (10 a 60 días por cabeza al final del otoño) es la condición de la 6f (huertos vivos): hoy la comida
 * sobra con o sin comercio (ECON-01 abierto). Mientras tanto se prueba lo que depende del comercio, que es lo que esta
 * fase controla:
 *  - lo que entra de comida por tratos en un año no pasa de 3 días por boca (el tope, `COMIDA_AÑO_DIAS`);
 *  - lo que entra menos lo que sale, en toda la partida, no pasa de 3 días por boca y año: el comercio puede mover la
 *    comida por cabeza a lo sumo 3 días al año (la banda mide 50), y el pudrir (lugar.ts) no deja que se acumule;
 *  - nunca se da comida por debajo de la reserva (se mira después de cada trato aceptado);
 *  - hay tratos de verdad (en 3 de cada 4 semillas y 3 de media) y se imprime la comida por cabeza al final de cada
 *    otoño, para ver la banda cuando llegue la 6f.
 */
import { describe, it, expect } from "vitest";
import { playSite } from "../testing/estrategia";
import { generateWorld, suggestSites, siteAt } from "../world";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { parte, principal, compartir, tomar } from "../testing/reparto";
import { comercioOf } from ".";
import { Cat, COMIDA_AÑO_DIAS } from "../../content/comercio";
import type { Sim } from "../sim";

const SEEDS = Array.from({ length: 20 }, (_, i) => 101 + i * 37);
const YEARS = 30;

interface Corrida {
  seed: number;
  alive: number;
  tratos: number;
  comidaIn: number;
  comidaOut: number;
  /** Persona-años (suma de vivos al final de cada día / días del año). */
  bocasAño: number;
  /** Años en que entró más comida que el tope (año, entró, tope). */
  sobreTope: [number, number, number][];
  /** Tratos aceptados que dejaron la comida bajo la reserva. */
  bajoReserva: number;
  /** Comida por cabeza al final de cada otoño. */
  otoños: number[];
  ms: number;
  /** Tramo 1: propuestas con un tabú ya sabido (tiene que ser 0), agravios nacidos, tratos mudos y si se usó algo de afuera. */
  tabuSabido: number;
  agravios: number;
  mudos: number;
  ajena: number;
}

function jugar(seed: number): Corrida {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  let prevIn = 0;
  let año = 0;
  let inAño = 0;
  let maxVivos = 0;
  let bocasDias = 0;
  let bajoReserva = 0;
  const sobreTope: [number, number, number][] = [];
  const otoños: number[] = [];
  let tabuSabido = 0;
  let agravios = 0;
  const respond = (sim: Sim) => {
    const co = comercioOf(sim);
    if (!co) return;
    // Lo que entró ayer, al año en que entró.
    const y = Math.floor((sim.tick - 1) / TICKS_PER_YEAR);
    if (y !== año) {
      if (inAño > maxVivos * COMIDA_AÑO_DIAS) sobreTope.push([año, inAño, maxVivos * COMIDA_AÑO_DIAS]);
      año = y;
      inAño = 0;
      maxVivos = 0;
    }
    maxVivos = Math.max(maxVivos, sim.agents.alive);
    inAño += co.stats.comidaIn - prevIn;
    prevIn = co.stats.comidaIn;
    bocasDias += sim.agents.alive;
    if (sim.tick % TICKS_PER_YEAR === (3 * TICKS_PER_YEAR) / 4 && sim.agents.alive > 0)
      otoños.push(Math.round(sim.stock.food / sim.agents.alive));
    // Tramo 1: ningún tabú sabido entra en una propuesta.
    for (const t of co.tratos) for (const p of t.props) if (p?.damos.some((l) => co.tabuConocido(t.c, l.cat, l.pz))) tabuSabido++;
    // El jugador acepta todo trato abierto (opción 1, "Aceptar") y devuelve lo que piden.
    for (const q of co.pedidos.slice()) sim.apply({ type: "choose", card: q.card, option: 1 });
    const agr0 = co.agr.reduce((s, l) => s + l.length, 0);
    for (const t of co.tratos.slice()) {
      const out0 = co.stats.comidaOut;
      sim.apply({ type: "choose", card: t.card, option: 1 });
      if (co.stats.comidaOut > out0) {
        const e = co.fuente.existencias().find((x) => x.cat === Cat.Comida)!;
        if (e.tiene < e.reserva) bajoReserva++;
      }
    }
    agravios += Math.max(0, co.agr.reduce((s, l) => s + l.length, 0) - agr0);
  };
  const r = playSite(seed, siteAt(world, s.x, s.y), YEARS, false, undefined, respond);
  const co = comercioOf(r.sim)!;
  if (inAño > maxVivos * COMIDA_AÑO_DIAS) sobreTope.push([año, inAño, maxVivos * COMIDA_AÑO_DIAS]);
  return {
    seed,
    alive: r.alive,
    tratos: co.stats.tratos,
    comidaIn: co.stats.comidaIn,
    comidaOut: co.stats.comidaOut,
    bocasAño: bocasDias / (TICKS_PER_YEAR / TICKS_PER_DAY),
    sobreTope,
    bajoReserva,
    otoños,
    ms: Math.round(r.ms),
    tabuSabido,
    agravios,
    mudos: co.mudos.reduce((s, n, c) => s + (co.world.world.clans[c].lang !== 0 ? Math.min(n, 255) : 0), 0),
    ajena: co.stats.ajenaUsada ?? 0,
  };
}

function linea(c: Corrida): string {
  const neto = c.bocasAño > 0 ? (c.comidaIn - c.comidaOut) / c.bocasAño : 0;
  const o = c.otoños;
  const min = o.length ? Math.min(...o) : 0;
  const max = o.length ? Math.max(...o) : 0;
  return (
    `semilla ${c.seed}: ${c.alive} vivos, ${c.tratos} tratos, comida +${c.comidaIn} −${c.comidaOut} ` +
    `(neto ${neto.toFixed(2)} días por boca y año), otoño ${min}–${max} días por cabeza, ` +
    `${c.agravios} agravios, ${c.mudos} tratos mudos, ${c.ajena ? "se usó algo de afuera" : "nada de afuera en una mano"}, ${Math.round(c.ms / 1000)} s`
  );
}

const results = new Map<number, Corrida>();

describe("7c tramo 0: el comercio no saca a la comida de su banda (ECON-01)", () => {
  for (const seed of parte("semilla", SEEDS)) {
    it(`semilla ${seed}: ${YEARS} años aceptando todo trato`, () => {
      const c = jugar(seed);
      results.set(seed, c);
      compartir("semilla", seed, c);
      console.log(linea(c));
      expect(c.sobreTope).toEqual([]);
      expect(c.bajoReserva).toBe(0);
      expect(c.tabuSabido).toBe(0);
      if (c.bocasAño > 0) expect(Math.abs(c.comidaIn - c.comidaOut) / c.bocasAño).toBeLessThanOrEqual(COMIDA_AÑO_DIAS);
    }, 900_000);
  }

  if (principal())
    it("en conjunto: hay tratos de verdad", () => {
      const all = SEEDS.map((s) => results.get(s) ?? tomar("semilla", s, () => jugar(s)));
      const tratos = all.map((c) => c.tratos);
      console.log(
        `tratos por semilla: ${tratos.join(", ")}; media ${(tratos.reduce((a, b) => a + b, 0) / all.length).toFixed(1)}\n` +
          all.map(linea).join("\n"),
      );
      // Algunas semillas no reciben comerciantes en 30 años (p. ej. la 212); 3 de cada 4 sí.
      expect(tratos.filter((n) => n > 0).length).toBeGreaterThanOrEqual(Math.ceil((all.length * 3) / 4));
      expect(tratos.reduce((a, b) => a + b, 0) / all.length).toBeGreaterThanOrEqual(3);
    }, 3_600_000);
});
