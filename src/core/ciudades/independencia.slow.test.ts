/**
 * Fase 9, tramo 9e, prueba 8 del diseño: en 6 semillas con una hija forzada a la ruptura, cada salida da su estado
 * esperado, y dejarla ir crea un clan con dialecto y parientes (que restan ganas de guerra en la 9a). Partes en
 * `partes/` (src/core/testing/reparto.ts).
 */
import { describe, it, expect } from "vitest";
import type { Sim } from "../sim";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { registerSystems } from "../systems";
import { worldOf } from "../world";
import { guerraOf } from "../guerra";
import { ciudadesOf, tramoDe, type Ciudad } from ".";
import { independenciaOf } from "./independencia";
import { principalLista, fundarAldea } from "./testkit";
import { parte } from "../testing/reparto";

const dias = (sim: Sim, n: number) => {
  for (let t = 0; t < n * TICKS_PER_DAY; t++) sim.step();
};

function declarada(seed: number): { sim: Sim; h: Ciudad; card: number } {
  const sim = principalLista(seed);
  fundarAldea(sim);
  const h = ciudadesOf(sim)!.entry(1)!;
  h.apego = 0;
  h.ruptura = 20;
  h.dio = 4000;
  if (h.gob < 0) h.gob = 0;
  h.nombrados[h.gob].amb = 90;
  for (let d = 0; d < 40; d++) {
    const k = sim.cards.find((c) => c.source === "independencia:declara");
    if (k) return { sim, h, card: k.id };
    dias(sim, 1);
  }
  throw new Error(`semilla ${seed}: no declaró`);
}

const op = (sim: Sim, card: number, t: string) => sim.cards.find((c) => c.id === card)!.options.indexOf(t);

describe("9e · prueba 8: las salidas de una hija en ruptura", () => {
  for (const seed of parte("seed", [3, 5, 8, 13, 21, 34])) {
    it(`semilla ${seed}: ceder, negociar sin cumplir, dejar ir y sofocar`, () => {
      // Ceder: díscola, sin tributo, en deuda.
      {
        const { sim, h, card } = declarada(seed);
        const dio = h.dio;
        sim.apply({ type: "choose", card, option: op(sim, card, "Ceder") });
        expect(tramoDe(h.apego)).toBe("discola");
        expect(h.dio).toBeGreaterThan(dio);
      }
      // Negociar y no cumplir: vuelve a romper y la segunda carta ya no ofrece negociar.
      {
        const { sim, h, card } = declarada(seed);
        sim.apply({ type: "choose", card, option: op(sim, card, "Negociar") });
        const p = independenciaOf(sim)!.proc(h.id)!;
        dias(sim, Math.ceil((p.plazo - sim.tick) / TICKS_PER_DAY) + 1);
        expect(h.apego).toBeLessThan(10);
        expect(independenciaOf(sim)!.rotas).toContain(h.id);
      }
      // Dejar ir: un clan con su gente, la familia de lengua de la colonia, el dialecto y parientes en la principal.
      {
        const { sim, card } = declarada(seed);
        const w = worldOf(sim)!;
        const n0 = w.world.clans.length;
        sim.apply({ type: "choose", card, option: op(sim, card, "No ceder") });
        sim.apply({ type: "choose", card: sim.cards.find((c) => c.source === "independencia:que")!.id, option: 0 });
        expect(w.world.clans.length).toBe(n0 + 1);
        const cl = w.world.clans[n0];
        expect(cl.lang).toBe(0);
        expect(independenciaOf(sim)!.idas[0].ciudad.dialecto).toBeDefined();
        const partes = guerraOf(sim)!.partesDe(n0);
        expect(partes.some((x) => x.k === "parientes")).toBe(true);
        const b = loadSim(saveSim(sim));
        registerSystems(b);
        dias(sim, 4);
        dias(b, 4);
        expect(stateHash(b)).toBe(stateHash(sim));
      }
      // Sofocar: la marcha va contra la hija y, cuando termina, la hija está sometida, ida o aún en guerra civil.
      {
        const { sim, h, card } = declarada(seed);
        sim.apply({ type: "choose", card, option: op(sim, card, "No ceder") });
        const que = sim.cards.find((c) => c.source === "independencia:que")!;
        const so = que.options.indexOf("Sofocarla");
        if (so < 0) return; // la campaña no puede (la carta lo dice): ya probado arriba que dejar ir funciona
        sim.apply({ type: "choose", card: que.id, option: so });
        const m = sim.cards.find((c) => c.source === "campana:marchar");
        if (m) sim.apply({ type: "choose", card: m.id, option: 1 });
        const pop0 = h.res!.pop;
        dias(sim, 20);
        const ind = independenciaOf(sim)!;
        const sigue = ind.proc(h.id);
        const esta = ciudadesOf(sim)!.entry(h.id);
        expect(!!sigue || !esta || ind.ren.some((r) => r.c === h.id) || ind.idas.some((i) => i.ciudad.id === h.id)).toBe(true);
        // Ninguna muerte de guerra nueva en la hija: sus golpes de muerte pasan por la enfermería, que hoy no mata
        // (la colonia de prueba se queda sin comida hacia el día 35: por eso no se mide la principal tan lejos).
        expect(h.res!.pop).toBeGreaterThanOrEqual(pop0 - 1);
      }
    });
  }
});
