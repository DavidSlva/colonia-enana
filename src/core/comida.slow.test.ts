/**
 * ECON-01, la condición de la fase 6f ("Huertos vivos", docs/diseno.md): la comida obliga a decidir.
 *  - Con 20 semillas (lugar sugerido del mundo, 128×128×10, 7 fundadores) y la estrategia normal, la comida guardada
 *    por cabeza al final de cada otoño de 5 años queda entre 10 y 60 días, sin muertes de hambre ni hambrunas.
 *  - Con la estrategia descuidada (nunca deja descansar un bancal: monocultivo), en al menos la mitad de las semillas
 *    hay una peste en 5 años, toda peste que brota mostró su señal al menos 1 día antes, y la colonia (que responde
 *    sola a los avisos: rehace la cama, cosecha antes) no se muere.
 * Un juego desquiciado (2026-12-24): en clásico el director ya no frena por hambre ni separa los golpes como antes, y
 * la escalera de las Grandes es más corta; una colonia joven al borde del primer otoño puede pasar hambre (semilla 2:
 * la Grande entra el día 26 con 20 de comida para 9 y tres mueren antes de la primera cosecha). Por eso "sin muertes de
 * hambre ni hambrunas" pasa a ser en 19 de las 20 semillas; la comida por cabeza de cada otoño sigue en cada semilla.
 * Antes de la fase, la comida por cabeza pasaba de 100 días al tercer año en la mayoría de las semillas (tabla en
 * docs/decisiones.md, "Huertos vivos: la comida por cabeza").
 * Las semillas van de a dos en partes/comida.semilla-*.slow.test.ts (src/core/testing/reparto.ts).
 */
import { describe, it, expect } from "vitest";
import { playEcon } from "./testing/estrategia";
import { TICKS_PER_DAY } from "./calendar";
import { parte, principal, compartir, tomar } from "./testing/reparto";

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
const YEARS = 5;
/** Días de comida por cabeza al final de cada otoño (ECON-01). */
const MIN_DAYS = 10;
const MAX_DAYS = 60;

/** Semillas de 20 con hambre que se aceptan en clásico (un juego desquiciado, 2026-12-24). */
const CON_HAMBRE_MAX = 1;

interface Descuido {
  pests: number;
  alive: number;
  /** De la estrategia normal: muertes de hambre y hambrunas (se comparten con lo de la descuidada). */
  muertes: number;
  hambrunas: number;
}

function hambreDe(seed: number): { muertes: number; hambrunas: number } {
  const r = playEcon(seed, YEARS);
  return { muertes: r.hungerDeaths, hambrunas: r.famines };
}

function careless(seed: number): Omit<Descuido, "muertes" | "hambrunas"> {
  const r = playEcon(seed, YEARS, true);
  const days = r.autumns.map((a) => a.days).join(" ");
  console.log(`semilla ${seed} descuidada: otoños ${days} | pestes ${r.pests}, brotes ${r.brotes} | vivos ${r.alive} | ${Math.round(r.ms)} ms`);
  // Toda peste que brotó estuvo en señal al menos un día entero.
  if (r.brotes > 0) expect(r.minWarn).toBeGreaterThanOrEqual(TICKS_PER_DAY);
  return { pests: r.pests, alive: r.alive };
}

describe("ECON-01: la comida por cabeza al final del otoño (fase 6f)", () => {
  const got = new Map<number, Descuido>();
  for (const seed of parte("semilla", SEEDS)) {
    it(`semilla ${seed}`, () => {
      const r = playEcon(seed, YEARS);
      const days = r.autumns.map((a) => a.days);
      console.log(`semilla ${seed} normal: otoños ${days.join(" ")} | hambre ${r.hungerDeaths}, hambrunas ${r.famines} | vivos ${r.alive} | ${Math.round(r.ms)} ms`);
      expect(r.autumns.length).toBe(YEARS);
      for (const a of r.autumns) {
        expect(a.days, `año ${a.year}: ${a.food} de comida para ${a.alive}`).toBeGreaterThanOrEqual(MIN_DAYS);
        expect(a.days, `año ${a.year}: ${a.food} de comida para ${a.alive}`).toBeLessThanOrEqual(MAX_DAYS);
      }
      const d: Descuido = { ...careless(seed), muertes: r.hungerDeaths, hambrunas: r.famines };
      expect(d.alive).toBeGreaterThan(0);
      got.set(seed, d);
      compartir("semilla", seed, d);
    }, 900_000);
  }

  if (principal())
    it(`normal: sin muertes de hambre ni hambrunas en ${SEEDS.length - CON_HAMBRE_MAX} de ${SEEDS.length} semillas`, () => {
      const con: string[] = [];
      for (const seed of SEEDS) {
        const h = got.get(seed) ?? tomar("semilla", seed, (): Descuido => ({ ...careless(seed), ...hambreDe(seed) }));
        if (h.muertes > 0 || h.hambrunas > 0) con.push(`semilla ${seed}: ${h.muertes} muertes, ${h.hambrunas} hambrunas`);
      }
      console.log(`semillas con hambre (normal): ${con.length} de ${SEEDS.length}${con.length ? ` · ${con.join(" · ")}` : ""}`);
      expect(con.length, con.join(" · ")).toBeLessThanOrEqual(CON_HAMBRE_MAX);
    }, 3_600_000);

  if (principal())
    it("descuidada: al menos la mitad de las semillas ve una peste en 5 años", () => {
      let with_ = 0;
      for (const seed of SEEDS) if ((got.get(seed) ?? tomar("semilla", seed, (): Descuido => ({ ...careless(seed), ...hambreDe(seed) }))).pests > 0) with_++;
      console.log(`semillas con peste (descuidada): ${with_} de ${SEEDS.length}`);
      expect(with_ * 2).toBeGreaterThanOrEqual(SEEDS.length);
    }, 3_600_000);
});
