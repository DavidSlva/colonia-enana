import { describe, expect, it } from "vitest";
import { Sim } from "../core/sim";
import { registerSystems } from "../core/systems";
import { generateWorld, siteAt, suggestSites } from "../core/world";
import { stateHash } from "../core/hash";
import { demoGuerra } from "./guerra-demo";
import { guerraTres } from "./guerra-vista";
import { choqueHtml, guerraHtml } from "./guerra-ui";
import { guerraOf } from "../core/guerra";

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
