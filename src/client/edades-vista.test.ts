import { describe, expect, it } from "vitest";
import { Sim } from "../core/sim";
import { registerSystems } from "../core/systems";
import { generateWorld, siteAt, suggestSites } from "../core/world";
import { stateHash } from "../core/hash";
import { OBJ_EDADES, VEHICULOS } from "../core/edades/api";
import { demoEdades } from "./edades-demo";
import { vistaOf } from "../core/systems/vista";
import { edadesArmar, edadesFoto, edadesOlvidar, edadesTarjeta } from "./edades-vista";
import { edadesTarjetaHtml, ordenEdad, colorBarra } from "./edades-ui";

function game(seed = 31) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 8, site: siteAt(world, s.x, s.y) });
  registerSystems(sim);
  return sim;
}

describe("10i: la vista y la pantalla de las eras", () => {
  it("sin las eras: la foto está vacía, viaja una vez ({}) y mirarla no cambia la partida", () => {
    const sim = game();
    for (let k = 0; k < 50; k++) sim.step();
    const h0 = stateHash(sim);
    edadesOlvidar();
    expect(edadesFoto(sim)).toEqual({});
    expect(edadesFoto(sim)).toBeNull(); // solo cuando cambia
    expect(edadesTarjeta(sim, sim.agents.pos[0])).toBeNull();
    expect(stateHash(sim)).toBe(h0);
  });

  it("con la muestra de las eras: máquinas, trazos, vehículos, caminos, mercado y archivo; mirar no cambia nada", () => {
    const sim = game();
    const r = demoEdades(sim);
    expect(r.look).not.toBeNull();
    const h0 = stateHash(sim);
    const v = edadesArmar(sim);
    expect(stateHash(sim)).toBe(h0);
    expect(v.maquinas!.length % 3).toBe(0);
    const objs = new Set<number>();
    for (let k = 0; k < v.maquinas!.length; k += 3) objs.add(v.maquinas![k + 1]);
    for (const o of [OBJ_EDADES.cigonal, OBJ_EDADES.noria, OBJ_EDADES.ruedaAgua, OBJ_EDADES.molino, OBJ_EDADES.martinete, OBJ_EDADES.tornillo, OBJ_EDADES.compuerta, OBJ_EDADES.molinoAspas, OBJ_EDADES.bomba]) expect(objs, `obra ${o}`).toContain(o);
    expect(v.trazos!.length).toBeGreaterThan(0);
    const tipos = new Set<number>();
    for (let k = 0; k < v.vehiculos!.length; k += 4) tipos.add(v.vehiculos![k + 1]);
    expect(tipos.size).toBe(VEHICULOS.length);
    const pisos = new Set<number>();
    for (let k = 0; k < v.caminos!.length; k += 2) pisos.add(v.caminos![k + 1]);
    for (const t of [1, 2, 3, 4, 8]) expect(pisos, `piso ${t}`).toContain(t);
    const puestos = new Set<number>();
    for (let k = 0; k < v.mercado!.length; k += 2) puestos.add(v.mercado![k + 1]);
    for (const o of [81, 82, 83, 84]) expect(puestos, `puesto ${o}`).toContain(o);
    expect(v.archivo!.length).toBe(4);
    // Los objetos de casilla del núcleo en la capa vista (torno, carbonera, horno, molde, fuelle, piedra, archivo, escorial).
    const vi = vistaOf(sim)!;
    for (const t of [OBJ_EDADES.torno, OBJ_EDADES.carbonera, OBJ_EDADES.hornoFundir, OBJ_EDADES.molde, OBJ_EDADES.fuelle, OBJ_EDADES.piedraRunica, OBJ_EDADES.archivo, OBJ_EDADES.ruedaRota, OBJ_EDADES.escorial])
      expect(vi.objeto(t), `objeto ${t}`).toBeTruthy();
    // Solo cuando cambia.
    edadesOlvidar();
    expect(edadesFoto(sim)).not.toBeNull();
    expect(edadesFoto(sim)).toBeNull();
    expect(stateHash(sim)).toBe(h0);
  });

  it("la tarjeta de una obra de fuerza: barra con causa, botones de 48 px que mandan órdenes válidas", () => {
    const sim = game();
    demoEdades(sim);
    const v = edadesArmar(sim);
    let conBoton = 0;
    for (let k = 0; k < v.maquinas!.length; k += 3) {
      const t = edadesTarjeta(sim, v.maquinas![k]);
      expect(t?.obra, `obra en ${v.maquinas![k]}`).toBeTruthy();
      const html = edadesTarjetaHtml(t!);
      expect(html).toContain(t!.obra!.titulo);
      for (const b of t!.obra!.botones) {
        const o = ordenEdad(b.act, t!.obra!.pos);
        expect(o, b.act).not.toBeNull();
        conBoton++;
      }
      if (t!.obra!.red) expect(html).toContain("edad-barra");
    }
    expect(conBoton).toBeGreaterThan(0);
    expect(ordenEdad("velas:1", 5)).toEqual({ type: "fuerza", act: "velas", pos: 5, on: true });
    expect(ordenEdad("borrar", 5)).toBeNull();
    expect(colorBarra(100)).not.toBe(colorBarra(30));
    // Un botón de verdad: Quitar la muela la saca de la foto.
    const m = v.maquinas!.findIndex((_, k) => k % 3 === 1 && v.maquinas![k] === OBJ_EDADES.molino);
    const pos = v.maquinas![m - 1];
    sim.apply(ordenEdad("quitar", pos)! as never);
    const v2 = edadesArmar(sim);
    let sigue = false;
    for (let k = 0; k < v2.maquinas!.length; k += 3) if (v2.maquinas![k] === pos) sigue = true;
    expect(sigue).toBe(false);
  });

  it("la tarjeta del camino, los vehículos y el panel del mercado", () => {
    const sim = game();
    demoEdades(sim);
    const v = edadesArmar(sim);
    const ve = edadesTarjeta(sim, v.vehiculos![2])!;
    expect(ve.vehiculos?.length).toBeGreaterThan(0);
    expect(ve.camino).toBeTruthy();
    const me = edadesTarjeta(sim, v.mercado![0])!;
    expect(me.mercado).toBeTruthy();
    const html = edadesTarjetaHtml(me);
    expect(html).toContain("El mercado");
    expect(html).toContain("Moneda");
  });
});
