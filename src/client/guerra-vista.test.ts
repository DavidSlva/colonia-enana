import { describe, expect, it } from "vitest";
import { Sim } from "../core/sim";
import { registerSystems } from "../core/systems";
import { generateWorld, siteAt, suggestSites } from "../core/world";
import { stateHash } from "../core/hash";
import { demoGuerra } from "./guerra-demo";
import { guerraTres } from "./guerra-vista";
import { choqueHtml, guerraHtml } from "./guerra-ui";
import { guerraOf } from "../core/guerra";
import { F, NUM_FACETS } from "../core/people/data";

function game(seed = 31) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 14, site: siteAt(world, s.x, s.y) });
  registerSystems(sim);
  return sim;
}

describe("fase 9f: la guerra en la pantalla", () => {
  it("sin guerra no hay nada que mandar", () => {
    const sim = game();
    for (let i = 0; i < 200; i++) sim.step();
    expect(guerraTres(sim)).toBeUndefined();
  });

  it("el enviado camina a la piedra y espera; leer no cambia la partida", () => {
    const sim = game();
    demoGuerra(sim, "enviado");
    const h0 = stateHash(sim);
    const g = guerraTres(sim);
    expect(h0).toBe(stateHash(sim));
    expect(g?.enviados.length).toBe(1);
    const e = g!.enviados[0];
    expect(e.p).toBe(1);
    for (const v of [...e.de, ...e.a]) expect(v).toBeGreaterThanOrEqual(0);
    expect(e.nombre.length).toBeGreaterThan(0);
  });

  it("el choque se lee: lados, golpes, aguante y causas; el aviso cabe y el panel lo nombra", { timeout: 120_000 }, () => {
    const sim = game();
    const r = demoGuerra(sim, "choque");
    const g = guerraTres(sim);
    const c = g?.choque;
    expect(c, r).toBeTruthy();
    expect(c!.lance).toBeGreaterThanOrEqual(1);
    expect(c!.nos.length).toBeGreaterThan(0);
    for (const a of c!.aguante) expect(a).toBeGreaterThanOrEqual(0);
    expect(c!.causas.length).toBeGreaterThan(0);
    const html = choqueHtml(c!, true);
    expect(html).toContain("Nosotros");
    expect(html).toContain("lance");
    expect(html).toContain("<li>");
    const p = guerraHtml(guerraOf(sim)!.vista());
    expect(p).toContain("En guerra");
    expect(p).toContain("Pedir la paz");
  });
});

describe("peleas, parte 1: lo que la vista necesita para los golpes", () => {
  it("cada golpe dice con qué, dónde y quién pega; mirar cada tick no cambia la partida", { timeout: 240_000 }, () => {
    const a = game(), b = game();
    demoGuerra(a, "choque");
    demoGuerra(b, "choque");
    expect(stateHash(a)).toBe(stateHash(b));
    let vistos = 0, fin = 0;
    const ARMAS = ["lanza", "maza", "hacha", "espada", "honda", "punos", "garra", "mordida"];
    const SITIOS = ["cabeza", "brazo", "torso", "pierna"];
    for (let i = 0; i < 400; i++) {
      a.step();
      b.step();
      const g = guerraTres(a);
      const c = g?.choque ?? g?.peleaFin;
      if (!c) continue;
      if (g?.peleaFin) fin++;
      expect(c.inicio).toBeLessThanOrEqual(a.tick);
      expect(c.bajasLance).toBeGreaterThanOrEqual(0);
      for (const x of c.golpes) {
        vistos++;
        expect(ARMAS).toContain(x.arma);
        expect(SITIOS).toContain(x.sitio);
        if (x.bando === 1 && x.deAg >= 0) expect(c.nos).toContain(x.deAg);
      }
    }
    expect(vistos).toBeGreaterThan(0);
    expect(stateHash(a)).toBe(stateHash(b));
    expect(fin).toBeGreaterThan(0); // el último lance se sigue viendo después del choque (`peleaFin`)
  });
});

describe("peleas, parte 8: el miedo que se ve", () => {
  it("Desquiciado con temerosos: la vista sabe quién se heló (no pega) y quién huyó (ya no está); mirar no cambia nada", { timeout: 240_000 }, () => {
    const juego = () => {
      const world = generateWorld(31);
      const s = suggestSites(world)[0];
      const sim = new Sim({ w: 48, h: 48, d: 4, seed: 31, colonists: 14, site: siteAt(world, s.x, s.y) });
      registerSystems(sim, { dificultad: "caotico" });
      const fac = (sim.people as unknown as { facet: Uint8Array }).facet;
      for (let k = 0; k < sim.agents.count; k++) fac[sim.agents.nameId[k] * NUM_FACETS + F.valentia] = 5 + 2 * k;
      return sim;
    };
    const a = juego(), b = juego();
    demoGuerra(a, "choque");
    demoGuerra(b, "choque");
    let helados = 0, huyen = 0;
    for (let i = 0; i < 400; i++) {
      a.step();
      b.step();
      const g = guerraTres(a);
      const c = g?.choque;
      if (!c?.miedo) continue;
      helados += c.miedo.helados.length;
      huyen += c.miedo.huyen.length;
      for (const x of c.golpes) if (x.bando === 1 && x.deAg >= 0 && c.miedo.helados.length < c.nos.length) expect(c.miedo.helados).not.toContain(x.deAg);
      for (const h of c.miedo.huyen) expect(c.nos).not.toContain(h);
    }
    expect(helados + huyen).toBeGreaterThan(0);
    expect(stateHash(a)).toBe(stateHash(b));
  });
});
