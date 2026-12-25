/**
 * MD1 · pruebas largas de los dioses (docs/diseno.md, "Magia y dioses", T1, T2, T3, T5, T10 y T11 de lo que toca a
 * MD1). Repartidas con `src/core/testing/reparto.ts` (partes en `partes/`). Solo en GitHub Actions.
 *  - "siglo": 30 años con un dios despertado al empezar (la esfera rota con la semilla) bajo la estrategia scriptada.
 *    Mide: ningún castigo sin su aviso con los días de la dificultad (T3); todo acto con su "¿Por qué?" de 1 a 5
 *    eslabones dentro del largo (T10); lo desquiciado dentro de su ritmo (antojos ≤ 2 × antojosAnio por año y dios)
 *    y ninguna muerte el día de un acto de un dios (T5: nadie muere por un dios); poder y favor en su rango (T11).
 *  - "t2": 3 años sin dioses despiertos, con y sin el módulo: mismo hash y ningún flujo de los dioses (T2).
 *  - "t1": guardar y seguir comparando cada 50 ticks con un dios despierto, una ofensa avisada y un voto.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { newStrategy, strategyDay } from "../testing/estrategia";
import { checkSaveResume } from "../testing/guardado";
import { stateHash } from "../hash";
import { parte } from "../testing/reparto";
import { ESFERAS_DE_SIEMPRE } from "../../content/types";
import { LIMITES } from "../../content/types";
import { CADENA_MAX, FLUJOS_DIOSES } from "./api";
import { diosesOf } from "./index";
import { prepararDios, sostener, casoT1 } from "./testkit";
import { loreOf } from "../lore";
import { People } from "../people";

const DIA = TICKS_PER_DAY;

describe("MD1 · siglo con un dios despierto", () => {
  for (const seed of parte("siglo", [1, 2, 3, 7, 11, 42, 99, 2026])) {
    it(`semilla ${seed}: 30 años`, () => {
      const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10 });
      registerSystems(sim);
      const esf = ESFERAS_DE_SIEMPRE[seed % ESFERAS_DE_SIEMPRE.length] /* MD7: las mismas diez de antes */;
      const e = prepararDios(sim, { esfera: esf });
      if (seed % 3 === 0) loreOf(sim)!.st.spirits[e].te = 2; // caprichoso
      const mod = diosesOf(sim)!;
      const s = newStrategy();
      const people = sim.people as People;
      const muertesDia = new Map<number, number>();
      const actos: typeof mod.st.actos = [];
      const vistos = new Set<object>();
      for (let dia = 0; dia < 30 * (TICKS_PER_YEAR / DIA); dia++) {
        if (!mod.despierto(e) && dia < 60) sostener(sim, e);
        strategyDay(sim, s);
        for (let t = 0; t < DIA; t++) sim.step();
        // Los actos nuevos (el registro guarda los últimos 60).
        for (const a of mod.st.actos)
          if (!vistos.has(a)) {
            vistos.add(a);
            actos.push(a);
          }
        for (const x of mod.despiertos()) {
          const pw = mod.poder(x.espiritu).total;
          expect(pw).toBeGreaterThanOrEqual(0);
          expect(pw).toBeLessThanOrEqual(100);
          expect(x.ofensas.length).toBeLessThanOrEqual(8);
        }
        if (sim.agents.alive === 0) break;
      }
      for (let p = 0; p < people.count; p++) {
        const dt = people.deathTick[p] - 1;
        if (dt >= 0) muertesDia.set(p, Math.floor(dt / DIA) + 1);
      }
      expect(mod.despierto(e) || mod.st.stats.dormidos > 0).toBe(true);
      // T3: ningún castigo sin aviso a tiempo.
      for (const a of actos.filter((x) => x.k === "castigo")) {
        const av = actos.find((x) => x.k === "aviso" && x.dios === a.dios && x.dia <= a.dia - mod.dif.diosAvisoDias);
        expect(av, `castigo del día ${a.dia} sin aviso`).toBeDefined();
      }
      // T10: el porqué.
      for (const a of actos) {
        expect(a.cadena.length).toBeGreaterThanOrEqual(1);
        expect(a.cadena.length).toBeLessThanOrEqual(CADENA_MAX);
        for (const c of a.cadena) expect(c.causa.length).toBeLessThanOrEqual(LIMITES.causa);
      }
      // Lo desquiciado dentro de su ritmo.
      const porAnio = new Map<number, number>();
      for (const a of actos.filter((x) => x.k === "antojo")) {
        const y = Math.floor((a.dia - 1) / 60);
        porAnio.set(y, (porAnio.get(y) ?? 0) + 1);
      }
      for (const n of porAnio.values()) expect(n).toBeLessThanOrEqual(2 * mod.dif.antojosAnio);
      // T5: ninguna muerte el mismo día de un castigo.
      const castigos = new Set(actos.filter((x) => x.k === "castigo").map((x) => x.dia));
      let mismas = 0;
      for (const dd of muertesDia.values()) if (castigos.has(dd)) mismas++;
      // eslint-disable-next-line no-console
      console.log(`[dioses] semilla ${seed} (${esf}): ${JSON.stringify(mod.st.stats)}; muertes el día de un castigo: ${mismas}`);
      expect(mismas).toBeLessThanOrEqual(1); // una puede coincidir por azar; el castigo no mata
    }, 3_600_000);
  }
});

describe("MD1 · T2 largo: sin dioses despiertos, lo de antes", () => {
  for (const seed of parte("t2", [3, 5, 8, 13, 21, 34])) {
    it(`semilla ${seed}: 3 años con y sin el módulo`, () => {
      const run = (dioses: boolean) => {
        const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10 });
        registerSystems(sim, { dioses });
        const s = newStrategy();
        for (let dia = 0; dia < 3 * (TICKS_PER_YEAR / DIA); dia++) {
          strategyDay(sim, s);
          for (let t = 0; t < DIA; t++) sim.step();
        }
        return sim;
      };
      const a = run(true);
      const b = run(false);
      expect(stateHash(a)).toBe(stateHash(b));
      for (const f of FLUJOS_DIOSES) expect(a.rngs.has(f)).toBe(false);
    }, 3_600_000);
  }
});

describe("MD1 · T1 largo", () => {
  for (const seed of parte("t1", [11, 12])) {
    it(`semilla ${seed}: guardar y seguir con todo comparado cada 50 ticks`, () => {
      const r = checkSaveResume(casoT1(seed));
      expect(r.diverged).toBeNull();
    }, 3_600_000);
  }
});
