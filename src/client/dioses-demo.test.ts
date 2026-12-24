/**
 * "Magia y dioses", MD5: `?demo=dioses` arma con la partida de verdad todo lo que la vista 3D tiene que mostrar, y la
 * foto (`Snapshot.tres.dioses` y `.magia`) lo trae: el altar despierto, la luz, el avatar, las marcas, quienes usan lo
 * arcano y el desborde.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../core/sim";
import { registerSystems } from "../core/systems";
import { worldCase } from "../core/testing/guardado";
import { diosesOf } from "../core/dioses";
import { magiaOf } from "../core/magia";
import { demoDioses } from "./dioses-demo";

describe("MD5 · ?demo=dioses", () => {
  it("despierta un dios de verdad y la foto trae lo que se dibuja", () => {
    const c = worldCase(3, 0, []);
    const sim = new Sim(c.sim);
    registerSystems(sim, c.register);
    for (let t = 0; t < 200; t++) sim.step();
    const r = demoDioses(sim, "fuego");
    expect(r.look, r.dice).not.toBeNull();
    const [, , z] = r.look!;
    const df = diosesOf(sim)!.foto(0, sim.map.d - 1), mf = magiaOf(sim)!.foto(0, sim.map.d - 1);
    const estados = [];
    for (let k = 2; k < df.altares.length; k += 3) estados.push(df.altares[k]);
    expect(estados).toContain(1);
    expect(estados).toContain(3);
    expect(df.luces.length).toBeGreaterThanOrEqual(3);
    expect(df.avatar.length).toBe(3);
    expect(mf.marcas.length).toBeGreaterThanOrEqual(16);
    const poses = new Set<number>();
    for (let k = 2; k < mf.lanzadores.length; k += 3) poses.add(mf.lanzadores[k]);
    expect([...poses].sort()).toEqual([1, 2, 3]);
    expect(mf.desbordes?.length).toBe(3);
    expect(z).toBeGreaterThanOrEqual(0);
    console.log(`[MD5] demo: ${r.dice}`);
  }, 240_000);
});
