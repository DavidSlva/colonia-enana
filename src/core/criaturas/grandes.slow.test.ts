/**
 * C4 · pruebas largas de las Grandes en la partida (docs/diseno.md, "Criaturas fantásticas", "Pruebas con semillas que
 * validan", 3, 4 y 5 en lo que toca a las Grandes). Repartidas con `src/core/testing/reparto.ts` (partes en `partes/`).
 * Solo en GitHub Actions. `GRANDES_ANIOS` acorta los años (por defecto 30) para probar una parte suelta.
 *  - Por semilla del mundo (lugar sugerido), dos partidas: la estrategia que NO responde (todas las cartas por
 *    defecto: esperar, refugio) y la que responde (ahuyentar si se sabe con qué, si no lindero; refugio al entrar).
 *  - 3 (nunca sin aviso): todo golpe de una Grande a una persona tiene antes su ronda, ≥ 2 días, de esa Grande.
 *  - 4 (responder sirve): nadie muere por una Grande (no matan todavía) y responder no deja más golpes que no hacerlo.
 *  - 5 (la leyenda llega): en al menos la mitad, una Grande entra en la crónica; en al menos una de cada cuatro, una
 *    Grande de la historia previa se cruza con la colonia (despertó, rastro, ronda o llegada).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo, type Hecho } from "../cronica/api";
import { newStrategy, strategyDay } from "../testing/estrategia";
import { parte, principal, compartir, tomar } from "../testing/reparto";
import { generateWorld } from "../world/gen";
import { siteAt, suggestSites } from "../world/eval";
import { GRANDE } from "../../content/grandes-cartas";
import { criaturasOf } from "./grandes";

const SEMILLAS = [1, 2, 3, 5, 7, 11, 13, 21, 42, 99, 314, 2026];
const ANIOS = Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.GRANDES_ANIOS ?? 30);
const DIA = TICKS_PER_DAY;

interface Resultado {
  golpes: number;
  sinAviso: number;
  rondas: number;
  llegadas: number;
  enCronica: boolean;
  cruce: boolean;
  muertesBestia: number;
}

function jugar(seed: number, responde: boolean): Resultado {
  const w = generateWorld(seed);
  const s = suggestSites(w)[0];
  const sim = new Sim({ w: 64, h: 64, d: 6, seed, colonists: 10, site: siteAt(w, s.x, s.y) });
  registerSystems(sim);
  const g = criaturasOf(sim);
  const r: Resultado = { golpes: 0, sinAviso: 0, rondas: 0, llegadas: 0, enCronica: false, cruce: false, muertesBestia: 0 };
  if (!g) return r;
  const nombres = new Map(g.defs.map((d) => [d.nombres[0]?.nombre ?? "?", d.id]));
  const rondaDe = new Map<number, number>();
  const cr = sim.cronica!;
  const rec = cr.record.bind(cr);
  cr.record = (h: Hecho) => {
    const sx = h.s ?? "";
    if (sx.startsWith("bestia:")) r.enCronica = true;
    if (sx === "bestia:ronda" || sx === "bestia:llegada" || sx === "bestia:rastro" || sx === "bestia:desperto") r.cruce = true;
    if (sx === "bestia:ronda") {
      r.rondas++;
      for (const e of g.e) if (e.escalon === "ronda") rondaDe.set(e.id, sim.tick);
    }
    if (sx === "bestia:llegada") r.llegadas++;
    if (h.k === HechoTipo.Ataque && nombres.has(sx)) {
      r.golpes++;
      const t0 = rondaDe.get(nombres.get(sx)!);
      if (t0 === undefined || sim.tick - t0 < 2 * DIA) r.sinAviso++;
    }
    if (h.k === HechoTipo.Muerte && /Grande|bestia/.test(h.x ?? "") && [...nombres.keys()].some((n) => (h.x ?? "").includes(n))) r.muertesBestia++;
    rec(h);
  };
  const st = newStrategy();
  let visto = 0;
  for (let d = 0; d < ANIOS * (TICKS_PER_YEAR / DIA); d++) {
    strategyDay(sim, st);
    if (responde) {
      for (const c of sim.cards) {
        if (c.id < visto) continue;
        visto = c.id + 1;
        if (c.source === "bestia:ronda") {
          const k = c.options.findIndex((o) => o.startsWith("Ahuyentarla"));
          sim.apply({ type: "choose", card: c.id, option: k >= 0 ? k : c.options.indexOf(GRANDE.opLindero) });
        } else if (c.source === "bestia:llegada") sim.apply({ type: "choose", card: c.id, option: 0 });
      }
    }
    for (let t = 0; t < DIA; t++) sim.step();
    if (sim.agents.alive === 0) break;
  }
  return r;
}

const mias = parte("mundo", SEMILLAS);
describe("C4 · las Grandes en 30 años", () => {
  for (const seed of mias) {
    it(`semilla ${seed}: nunca sin aviso, y responder sirve`, () => {
      const no = jugar(seed, false);
      const si = jugar(seed, true);
      compartir("mundo", seed, { no, si });
      expect(no.sinAviso, "golpes sin ronda de 2 días").toBe(0);
      expect(si.sinAviso).toBe(0);
      expect(no.muertesBestia + si.muertesBestia).toBe(0);
      expect(si.golpes).toBeLessThanOrEqual(no.golpes + 1);
    }, 3_600_000);
  }
  if (principal())
    it("la leyenda llega (5) y responder sirve en la suma (4)", () => {
      const todos = SEMILLAS.map((s) => tomar("mundo", s, () => ({ no: jugar(s, false), si: jugar(s, true) })));
      const n = todos.length;
      const enCronica = todos.filter((x) => x.no.enCronica).length;
      const cruce = todos.filter((x) => x.no.cruce).length;
      const golpesNo = todos.reduce((a, x) => a + x.no.golpes, 0);
      const golpesSi = todos.reduce((a, x) => a + x.si.golpes, 0);
      console.log(`C4: crónica ${enCronica}/${n}, cruce ${cruce}/${n}, golpes no responde ${golpesNo}, responde ${golpesSi}`);
      expect(enCronica * 2).toBeGreaterThanOrEqual(n);
      expect(cruce * 4).toBeGreaterThanOrEqual(n);
      expect(golpesSi).toBeLessThanOrEqual(golpesNo);
    }, 7_200_000);
});
