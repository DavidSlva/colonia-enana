/**
 * Cabos de la fase 8 (V8B-9 de docs/diseno.md): el más curioso va a mirar una ruina sabida cercana que nadie halló, con
 * su causa en la barra, la carta y la crónica; guardar a mitad del camino da lo mismo que seguir.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { newWorldChoice, siteAt } from "../world";
import { TICKS_PER_DAY } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { REAL_SITE, newStrategy, strategyDay } from "../testing/estrategia";
import { People } from "../people/people";
import { F, NUM_FACETS } from "../people/data";
import { systemsState } from "../systems";
import { JOB_EXPLORAR } from "../systems/worktypes";
import { historiaDe, conRuinas, ruinasOf, RUINAS_BLOB } from ".";

/** La partida del teléfono en la semilla 20 (ruinas lejos del campamento; era la 18 hasta la historia v2 de la 8e, que le puso una al lado). */
function partida() {
  const seed = 20;
  const ch = newWorldChoice(seed);
  const sg = ch.suggestions[seed % ch.suggestions.length];
  const sim = new Sim({ ...REAL_SITE, seed, site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)) });
  registerSystems(sim);
  return sim;
}

const halladas = (sim: Sim) => sim.cronica!.facts({ kinds: [HechoTipo.Otro], prefijo: "ruina:hallada" });

describe("ir a mirar una ruina (cabos de la fase 8)", () => {
  it("el más curioso libre sale con su causa y la halla; la crónica dice que fue a buscarla", () => {
    const sim = partida();
    const r = ruinasOf(sim)!;
    expect(r.ruinas.length).toBeGreaterThan(0);
    const s = newStrategy();
    let quien = -1, curiosidad = 0;
    for (let d = 0; d < 20 && !halladas(sim).length; d++) {
      strategyDay(sim, s);
      for (let t = 0; t < TICKS_PER_DAY; t++) {
        sim.step();
        if (r.expl && quien < 0) {
          quien = r.expl.a;
          const ppl = sim.people as People;
          const fb = sim.agents.nameId[quien] * NUM_FACETS;
          curiosidad = ppl.facet[fb + F.curiosidad] + ppl.facet[fb + F.aventura];
          const st = systemsState(sim)!;
          expect(st.jobs.kind[sim.agents.job[quien]]).toBe(JOB_EXPLORAR);
          expect(sim.log.some((l) => l.includes("sale a mirar") && l.includes("lo que contaban al llegar"))).toBe(true);
        }
      }
    }
    expect(quien).toBeGreaterThanOrEqual(0);
    expect(curiosidad).toBeGreaterThanOrEqual(100);
    const h = halladas(sim);
    expect(h.length).toBe(1);
    expect(h[0].text.text).toContain("fue a buscar las ruinas");
    expect(r.buscadas).not.toBe(0);
    expect(r.expl).toBeNull();
  }, 60_000);

  it("guardar a mitad del camino da lo mismo que seguir; sin salidas el bloque no cambia", () => {
    const sim = partida();
    const r = ruinasOf(sim)!;
    const antes = JSON.parse(new TextDecoder().decode(new Uint8Array(sim.saveHooks.get(RUINAS_BLOB)!())));
    expect(antes.x).toBeUndefined();
    const s = newStrategy();
    for (let d = 0; d < 20 && !r.expl; d++) {
      strategyDay(sim, s);
      for (let t = 0; t < TICKS_PER_DAY && !r.expl; t++) sim.step();
    }
    expect(r.expl).not.toBeNull();
    for (let t = 0; t < 40; t++) sim.step();
    const b = loadSim(saveSim(sim));
    registerSystems(b);
    expect(stateHash(b)).toBe(stateHash(sim));
    for (let t = 0; t < 3 * TICKS_PER_DAY; t++) {
      sim.step();
      b.step();
    }
    expect(stateHash(b)).toBe(stateHash(sim));
  }, 60_000);
});
