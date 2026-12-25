import { describe, expect, it } from "vitest";
import { Sim } from "../core/sim";
import { registerSystems } from "../core/systems";
import { generateWorld, siteAt, suggestSites } from "../core/world";
import { stateHash } from "../core/hash";
import { OBJ_INDUSTRIA as O } from "../core/industria/api";
import { vistaOf } from "../core/systems/vista";
import { barriosOf } from "../core/barrios/index";
import { sucioOf } from "../core/sucio/index";
import { darSucio } from "../core/sucio/testkit";
import { demoIndustria } from "./industria-demo";
import { industriaArmar, industriaFoto, industriaOlvidar, industriaTarjeta } from "./industria-vista";
import { industriaTarjetaHtml, lenteHtml, ordenIndustria, ordenLente } from "./industria-ui";

function game(seed = 31) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 8, site: siteAt(world, s.x, s.y) });
  registerSystems(sim);
  return sim;
}

describe("11j: la vista y la pantalla de las eras 7 a 9", () => {
  it("sin las eras 7 a 9: la foto está vacía, viaja una vez ({}) y mirarla no cambia la partida", () => {
    const sim = game();
    for (let k = 0; k < 50; k++) sim.step();
    const h0 = stateHash(sim);
    industriaOlvidar();
    expect(industriaFoto(sim)).toEqual({});
    expect(industriaFoto(sim)).toBeNull(); // solo cuando cambia
    for (let i = 0; i < 200; i += 7) expect(industriaTarjeta(sim, sim.agents.pos[0] + i)).toBeNull();
    expect(stateHash(sim)).toBe(h0);
  });

  it("con la muestra: vapor, humo, rayo, barrios, tren y sellado en la foto; mirar no cambia nada", () => {
    const sim = game();
    const r = demoIndustria(sim);
    expect(r.look).not.toBeNull();
    const h0 = stateHash(sim);
    const v = industriaArmar(sim);
    expect(stateHash(sim)).toBe(h0);
    const vi = vistaOf(sim)!;
    for (let t = O.caldera; t <= O.maquinaVapor; t++) expect(vi.objeto(t), `objeto ${t}`).toBeTruthy();
    for (let t = O.dinamo; t <= O.ventilador; t++) expect(vi.objeto(t), `objeto ${t}`).toBeTruthy();
    for (let t = O.tanqueAgua; t <= O.solDeAbajo; t++) expect(vi.objeto(t), `objeto ${t}`).toBeTruthy();
    expect(v.enObra?.length).toBeGreaterThan(0);
    expect(v.lineaVapor?.length).toBe(20);
    expect(v.velos?.length).toBeGreaterThan(0);
    expect(v.chimeneas?.length).toBe(4);
    expect(v.filtros?.length).toBe(1);
    expect(v.jaulas?.length).toBe(2);
    expect(v.oscuros?.length).toBeGreaterThan(0);
    // Un barrio con luz y otro a oscuras.
    const luces = new Set<number>();
    for (let k = 0; k + 5 < v.oscuros!.length; k += 6) luces.add(v.oscuros![k + 4]);
    expect([...luces].sort()).toEqual([0, 1]);
    expect(v.redRayo?.pide).toBe(200);
    expect(v.rects?.length).toBe(12);
    const obras = new Set<number>();
    for (let k = 0; k + 2 < v.obrasBarrio!.length; k += 3) obras.add(v.obrasBarrio![k + 1]);
    for (const o of [O.fabrica, O.fuentePublica, O.escuela]) expect(obras).toContain(o);
    const tren = new Set<number>();
    for (let k = 0; k + 1 < v.tren!.length; k += 2) tren.add(v.tren![k + 1]);
    for (const o of [O.estacion, O.telegrafo, O.bocaTunel]) expect(tren).toContain(o);
    expect(v.ciudad?.barrios.length).toBe(2);
    expect(v.ciudad?.tren.length).toBe(1);
    // Solo cuando cambia.
    industriaOlvidar();
    expect(industriaFoto(sim)).not.toBeNull();
    expect(industriaFoto(sim)).toBeNull();
    expect(stateHash(sim)).toBe(h0);
  });

  it("la tarjeta de cada obra con sus botones; mirarla no cambia nada", () => {
    const sim = game();
    demoIndustria(sim);
    const h0 = stateHash(sim);
    const vi = vistaOf(sim)!;
    const caldera = vi.objeto(O.caldera)!;
    const tv = industriaTarjeta(sim, caldera.pos);
    expect(tv?.obra?.de).toBe("vapor");
    expect(tv!.obra!.botones.length).toBeGreaterThan(0);
    const caseta = vi.objeto(O.casetaBarrio)!;
    const tr = industriaTarjeta(sim, caseta.pos);
    expect(tr?.obra?.de).toBe("rayo");
    expect(tr?.red?.texto).toBeTruthy();
    expect(tr!.obra!.botones.some((b) => b.act.startsWith("prio:"))).toBe(true);
    const sol = vi.objeto(O.solDeAbajo)!;
    const ts = industriaTarjeta(sim, sol.pos);
    expect(ts?.obra?.de).toBe("sellado");
    expect(ts!.obra!.botones.some((b) => b.act === "sol:0" || b.act === "sol:1")).toBe(true);
    const su = sucioOf(sim)!;
    const tc = industriaTarjeta(sim, su.chim[0].i);
    expect(tc?.obra?.de).toBe("sucio");
    const ba = barriosOf(sim)!;
    const tb = industriaTarjeta(sim, ba.obras[0].pos);
    expect(tb?.obra?.de).toBe("barrios");
    expect(tb?.barrio?.nombre).toBeTruthy();
    expect(stateHash(sim)).toBe(h0);
    const html = industriaTarjetaHtml(tb!);
    expect(html).toContain('data-act="ind"');
    expect(html).toContain('data-act="ind-lente"');
    expect(industriaTarjetaHtml(undefined)).toBe("");
  });

  it("las órdenes de la tarjeta y de la lente llegan a cada tramo por sim.apply", () => {
    expect(ordenIndustria("vapor", "valvula", 5)).toEqual({ type: "vapor", act: "valvula", pos: 5 });
    expect(ordenIndustria("rayo", "prio:3:1002", 5)).toEqual({ type: "rayo", act: "prioridad", barrio: 1002, prioridad: 3 });
    expect(ordenIndustria("sellado", "sol:1", 9)).toEqual({ type: "sellado", act: "sol", pos: 9, on: true });
    expect(ordenIndustria("sucio", "quitar", 9)).toEqual({ type: "sucio", act: "quitar", i: 9 });
    expect(ordenIndustria("barrios", "quitar_obra", 9)).toEqual({ type: "barrios", act: "quitar_obra", pos: 9 });
    expect(ordenIndustria("vapor", "borrar", 9)).toBeNull();
    expect(ordenLente("uso", 1, 3)).toEqual({ type: "barrios", act: "uso", id: 1, uso: "fabricas" });
    expect(ordenLente("prio", 1, 9)).toBeNull();

    const sim = game();
    demoIndustria(sim);
    const ba = barriosOf(sim)!;
    const id = ba.barrios[0].id;
    sim.apply({ type: "barrios", act: "prioridad", id, n: 3 });
    expect(ba.barrios[0].prio).toBe(3);
    // La orden del sucio (antes sin registrar): quitar el filtro.
    const su = sucioOf(sim)!;
    const f = su.filtros[0];
    sim.apply({ type: "sucio", act: "quitar", i: f });
    expect(su.filtros).not.toContain(f);
  });

  it("la orden del sucio sin su tramo activo no cambia la partida", () => {
    const sim = game();
    for (let k = 0; k < 20; k++) sim.step();
    const h0 = stateHash(sim);
    sim.apply({ type: "sucio", act: "quitar", i: 3 });
    expect(stateHash(sim)).toBe(h0);
    darSucio(sim); // con el saber, poner un filtro sí cambia
    expect(sucioOf(sim)).toBeTruthy();
  });

  it("la lente: un barrio por fila con uso, prioridad y quitar de 48 px, trazar, tren y tomadas", () => {
    const html = lenteHtml({
      redRayo: { da: 160, pide: 200, guardado: 0, causa: "poca agua" },
      ciudad: {
        barrios: [{ id: 4, nombre: "Ordun", es: "La colina", uso: 1, prioridad: 2, gente: 6, falta: ["agua"] }],
        tren: ["A ↔ B: el tren ya corre"],
        tomadas: [{ nombre: "Kazra", estatuto: "ocupada", ganas: 40, murmura: -1, guardias: 3 }],
      },
    }, 0);
    expect(html).toContain('data-ciu="uso" data-id="4" data-uso="2"');
    expect(html).toContain('data-ciu="prio" data-id="4" data-n="1"');
    expect(html).toContain('data-ciu="prio" data-id="4" data-n="3"');
    expect(html).toContain('data-ciu="quitar" data-id="4"');
    expect(html).toContain('data-ciu="trazar"');
    expect(html).toContain("Le falta: agua");
    expect(html).toContain("Kazra");
    expect(html).toContain("el tren ya corre");
    expect(html).toContain("Da 160 de 200");
  });
});
