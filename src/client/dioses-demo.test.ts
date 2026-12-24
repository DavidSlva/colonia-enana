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
    for (const q of [1, 2, 3]) expect(poses.has(q)).toBe(true);
    expect(mf.desbordes?.length).toBe(3);
    expect(z).toBeGreaterThanOrEqual(0);
    // MD5b: lo de MD3 y MD4 también llega a la foto, en el formato de cada uno.
    expect(df.reliquias?.length).toBe(3);
    const mal = Array.from(df.malditos ?? []).filter((_, j) => j % 3 === 1).sort();
    expect(mal).toEqual([0, 1, 2]);
    expect(mf.ojos?.length).toBeGreaterThanOrEqual(1);
    expect(mf.callados?.length).toBe(6);
    for (let k = 2; k < mf.lanzadores.length; k += 3) poses.add(mf.lanzadores[k]);
    expect(poses.has(5)).toBe(true);
    if (mf.ollas) {
      expect(mf.ollas[2]).toBe(1);
      expect(poses.has(4)).toBe(true);
    }
    console.log(`[MD5] demo: ${r.dice}`);
  }, 240_000);
});
