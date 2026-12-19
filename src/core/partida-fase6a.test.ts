/**
 * CIE6-11: una partida guardada en la fase 6a (commit 2cb0a48, semilla 21, 300 días; armada por la auditoría de la
 * fase 6) entre las de prueba. Tiene huertos de antes de los bancales: al cargar, la 6f los pasa a bancales; guardar y
 * seguir tiene que dar lo mismo que no guardar, al cargar y a los 5 días.
 */
import { describe, it, expect } from "vitest";
import { saveSim, loadSim } from "./save";
import { registerSystems } from "./systems";
import { huertosOf } from "./systems/huertos";
import { stateHash } from "./hash";
import { TICKS_PER_DAY } from "./calendar";

async function partida(nombre: string): Promise<ArrayBuffer> {
  const nodeFs = "node:fs";
  const nodeZlib = "node:zlib";
  const fs = (await import(/* @vite-ignore */ nodeFs)) as { readFileSync(p: URL): Uint8Array };
  const zlib = (await import(/* @vite-ignore */ nodeZlib)) as { gunzipSync(b: Uint8Array): Uint8Array };
  const raw = zlib.gunzipSync(fs.readFileSync(new URL(`./testing/partidas/${nombre}`, import.meta.url)));
  return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
}

describe("partida guardada en la fase 6a (CIE6-11)", () => {
  it("carga, sus huertos pasan a bancales y guardar y seguir da lo mismo al cargar y a los 5 días", async () => {
    const sim = loadSim(await partida("v5-fase6a.bin.gz"));
    expect(sim.restoreBlobs?.["huertos"]).toBeUndefined();
    registerSystems(sim);
    expect(sim.agents.alive).toBeGreaterThan(0);
    // Los huertos de antes se arman en bancales al primer tick (la pasada que los arma corre en un settleHook).
    sim.step();
    const h = huertosOf(sim)!;
    expect(h.bancales.length).toBeGreaterThan(0);
    const back = loadSim(saveSim(sim));
    registerSystems(back);
    expect(stateHash(back)).toBe(stateHash(sim));
    for (let t = 0; t < 5 * TICKS_PER_DAY; t++) {
      sim.step();
      back.step();
    }
    expect(stateHash(back)).toBe(stateHash(sim));
    expect(huertosOf(back)!.bancales.length).toBe(h.bancales.length);
  }, 120_000);
});
