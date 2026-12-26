/**
 * Ciudades vecinas, parte 2: la escena en la foto (src/client/escena-foto.ts). Los campos de mapa salen de la ciudad
 * mirada; los bloques 3D llegan todos (los de su nivel 0 con los muros de cada casa, 1 + su era) y después solo lo que
 * falte; nada de esto toca la partida.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../core/sim";
import { registerSystems } from "../core/systems";
import { stateHash } from "../core/hash";
import { generateWorld, suggestSites, siteAt } from "../core/world";
import { AGENT_STRIDE, TRES_B } from "../core/protocol";
import { visitaDe } from "../core/vecinos/visita";
import { TresEstado } from "./tres-worker";
import { nuevaMirada, camposEscena, tresEscena } from "./escena-foto";

describe("La escena en la foto", () => {
  it("manda el mapa de la ciudad, sus muros por casa y su gente, sin tocar la partida", () => {
    const world = generateWorld(31);
    const s = suggestSites(world)[0];
    const sim = new Sim({ w: 48, h: 48, d: 4, seed: 31, colonists: 14, site: siteAt(world, s.x, s.y) });
    registerSystems(sim, { cava: false });
    const h0 = stateHash(sim);
    const e = visitaDe(sim, 0)!;
    e.paso(Math.floor(sim.tick / 1200) * 1200 + 600);
    const mi = nuevaMirada(e, 0, true);
    const f = camposEscena(e);
    expect([f.w, f.h, f.d, f.z]).toEqual([e.mapa.w, e.mapa.h, e.mapa.d, 0]);
    expect(f.tiles.length).toBe(e.mapa.w * e.mapa.h);
    expect(f.agents.length % AGENT_STRIDE).toBe(0);
    const pedido = new TresEstado();
    pedido.pedir(0, 1, e.mapa.w / 2, e.mapa.h / 2);
    const t = tresEscena(mi, pedido, f.agents, AGENT_STRIDE, f.hearths);
    const bw = Math.ceil(e.mapa.w / TRES_B), bh = Math.ceil(e.mapa.h / TRES_B);
    expect(t.bloques.length).toBe(bw * bh * e.mapa.d);
    expect(t.muros).toBeTruthy();
    let muros = 0, enFoto = 0;
    for (const v of e.muros) if (v) muros++;
    for (const v of t.muros!) if (v) enFoto++;
    expect(enFoto).toBe(muros);
    // Lo que ya se mandó no vuelve.
    expect(tresEscena(mi, pedido, f.agents, AGENT_STRIDE, f.hearths).bloques.length).toBe(0);
    expect(stateHash(sim)).toBe(h0);
  });
});
