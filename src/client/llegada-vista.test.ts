/**
 * Peleas, parte 3 ("La llegada"): lo que el worker manda a la vista para las señales y los gestos. Mirar cada tick no
 * cambia la partida; en la ronda dice la pasada en que ya puede entrar, y al entrar, desde cuándo y la valentía de cada
 * uno. La pasada del día que calcula la vista es la de `grandes.ts` (la Grande entra justo en una que la vista anunció).
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../core/sim";
import { registerSystems } from "../core/systems";
import { stateHash } from "../core/hash";
import { TICKS_PER_DAY } from "../core/calendar";
import { generateWorld } from "../core/world/gen";
import { siteAt, suggestSites } from "../core/world/eval";
import { criaturasOf, ALCANCE } from "../core/criaturas/grandes";
import { llegadaTres, pasadaDesde, VALOR_TICKS, type LlegadaTres } from "./llegada-vista";

const SEMILLA = 2026;
function partida(): { sim: Sim; id: number } {
  const w = generateWorld(SEMILLA);
  const s = suggestSites(w)[0];
  const sim = new Sim({ w: 64, h: 64, d: 6, seed: SEMILLA, colonists: 8, site: siteAt(w, s.x, s.y) });
  registerSystems(sim);
  const g = criaturasOf(sim)!;
  const e = g.e.find((x) => x.vida === "ronda" && Math.max(Math.abs(g.defs[x.id].x - g.w.x), Math.abs(g.defs[x.id].y - g.w.y)) <= ALCANCE)!;
  expect(e, "la semilla tiene una Grande despierta a su alcance").toBeTruthy();
  // La prueba la pone a rondar desde hace días, con lo que la trae fijo (como grandes.test.ts).
  g.apetitoHook = (d) => (d.id === e.id ? d.apetito[0] : null);
  e.escalon = "ronda";
  e.desde = e.rondaT = -10 * TICKS_PER_DAY;
  return { sim, id: e.id };
}

describe("peleas, parte 3: lo que la vista necesita para la llegada", () => {
  it("sin Grande que ronde no hay nada que mandar", () => {
    const sola = new Sim({ w: 32, h: 32, d: 3, seed: 3, colonists: 4 });
    registerSystems(sola);
    expect(llegadaTres(sola)).toBeUndefined();
  });

  it("la pasada del día cae donde corre la de las Grandes", () => {
    for (const t of [0, 1, 959, 960, 961, 2159, 2160, 5000]) {
      const p = pasadaDesde(t);
      expect(p).toBeGreaterThanOrEqual(t);
      expect(p - t).toBeLessThan(TICKS_PER_DAY);
      expect((p + 240) % TICKS_PER_DAY).toBe(0);
    }
  });

  it("ronda con su pasada, entra en ella y lleva la valentía; mirar cada tick no cambia la partida", { timeout: 240_000 }, () => {
    const a = partida(), b = partida();
    const vistas: LlegadaTres[] = [];
    let entro = -1, anunciada = -1;
    for (let k = 0; k < 3 * TICKS_PER_DAY; k++) {
      a.sim.step();
      b.sim.step();
      const v = llegadaTres(a.sim);
      if (!v) continue;
      if (v.fase === "ronda") {
        expect(v.grande).toBe(a.id);
        expect(v.puede).toBeGreaterThanOrEqual(a.sim.tick);
        anunciada = v.puede;
        for (const c of v.borde) expect(c).toBeGreaterThanOrEqual(0);
      } else if (entro < 0) {
        entro = a.sim.tick;
        vistas.push(v);
        expect(v.desde).toBe(criaturasOf(a.sim)!.e.find((e) => e.id === a.id)!.desde);
      } else if (a.sim.tick - v.desde > VALOR_TICKS) expect(v.valor.length).toBe(0);
    }
    expect(entro, "la Grande entró al mapa").toBeGreaterThan(0);
    // Entró en la pasada que la vista anunciaba (la del tick anterior o la misma).
    expect(Math.abs(vistas[0].desde - anunciada)).toBeLessThanOrEqual(1);
    expect(vistas[0].valor.length).toBeGreaterThan(0);
    for (let k = 1; k < vistas[0].valor.length; k += 2) {
      expect(vistas[0].valor[k]).toBeGreaterThanOrEqual(0);
      expect(vistas[0].valor[k]).toBeLessThanOrEqual(100);
    }
    expect(stateHash(a.sim)).toBe(stateHash(b.sim));
  });
});
