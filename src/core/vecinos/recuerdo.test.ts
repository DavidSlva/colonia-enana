/**
 * Ciudades vecinas, el recuerdo («Ver el recuerdo»; decisión en docs/decisiones.md): la ciudad como la vimos se rearma
 * igual cada vez de la foto de la ficha (`vf`, `v`, `vr`), es la misma que se veía ese día, queda quieta, no cambia la
 * partida, se nota la diferencia con la ciudad de hoy, guardar y seguir es igual a no guardar, y sin visitas nada
 * cambia (ni el bloque ni el `stateHash`).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { worldCase, checkSaveResume } from "../testing/guardado";
import { saveSim, loadSim } from "../save";
import { stateHash } from "../hash";
import { worldOf } from "../world";
import { Activity } from "../agents";
import { A_ACT, AGENT_STRIDE } from "../protocol";
import { revisarVoz } from "../testing/voz";
import { VISITA } from "../../content/visita";
import { Hito } from "../../content/vecinos";
import { vecinosOf, VECINOS_BLOB } from ".";
import { visitaDe } from "./visita";
import { recuerdoDe, entradaRecuerdo, hayRecuerdo, tickRecuerdo, FOTO_LARGO } from "./recuerdo";

function partida(seed: number) {
  const c = worldCase(seed, 0, []);
  const sim = new Sim(c.sim);
  registerSystems(sim);
  return sim;
}

/** El clan vivo más cercano. */
function cercano(sim: Sim): number {
  const w = worldOf(sim)!;
  return w.world.clans.filter((k) => !w.gone[k.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id)[0].id;
}

const bloque = (sim: Sim) => new TextDecoder().decode(new Uint8Array(sim.saveHooks.get(VECINOS_BLOB)!()));

describe("Ciudades vecinas: el recuerdo", () => {
  it("sin visitas no hay recuerdo ni nada nuevo en el bloque", () => {
    const sim = partida(41);
    for (let t = 0; t < 300; t++) sim.step();
    const v = vecinosOf(sim)!;
    const c = cercano(sim);
    expect(hayRecuerdo(v.ficha(c))).toBe(false);
    expect(entradaRecuerdo(sim, c)).toBeNull();
    expect(recuerdoDe(sim, c)).toBeNull();
    expect(v.vista(c)!.recuerdo).toBeUndefined();
    expect(bloque(sim)).not.toContain('"vf"');
  });

  it("es la ciudad de ese día, se rearma igual, queda quieta y abrirlo no toca la partida", () => {
    const sim = partida(42);
    for (let t = 0; t < 300; t++) sim.step();
    const v = vecinosOf(sim)!;
    const c = cercano(sim);
    v.vimos(c);
    const f = v.ficha(c)!;
    expect(f.vf).toHaveLength(FOTO_LARGO);
    expect(v.vista(c)!.recuerdo).toBe(true);
    // La entrada del recuerdo es la de la visita de ese día.
    const hoy = visitaDe(sim, c)!;
    expect(entradaRecuerdo(sim, c)).toEqual(hoy.entrada);
    const h0 = stateHash(sim);
    const a = recuerdoDe(sim, c)!;
    const b = recuerdoDe(sim, c)!;
    expect(a.id).toBe(`recuerdo:${c}`);
    expect(Array.from(a.mapa.tiles)).toEqual(Array.from(hoy.mapa.tiles));
    expect(Array.from(a.muros)).toEqual(Array.from(hoy.muros));
    expect(Array.from(a.foto().agentes)).toEqual(Array.from(b.foto().agentes));
    // Quieta: a media mañana de ese día, la gente afuera y parada; el reloj de la colonia no la mueve.
    const f0 = Array.from(a.foto().agentes);
    expect(f0.length).toBeGreaterThan(0);
    for (let k = 0; k < f0.length; k += AGENT_STRIDE) expect(f0[k + A_ACT]).toBe(Activity.Idle);
    for (let t = sim.tick; t < sim.tick + TICKS_PER_DAY; t += 101) {
      a.paso(t);
      expect(Array.from(a.foto().agentes)).toEqual(f0);
    }
    expect(tickRecuerdo(f.v![0]) % TICKS_PER_DAY).toBe(Math.floor((10 * TICKS_PER_DAY) / 24));
    expect(a.tocar(a.visita.plano.casas[0].x + 2, a.visita.plano.casas[0].y + 2)).toBeTruthy();
    expect(stateHash(sim)).toBe(h0);
  });

  it("si la ciudad cambió, el recuerdo sigue como era y la visita nueva se ve distinta", () => {
    const sim = partida(43);
    for (let t = 0; t < 300; t++) sim.step();
    const v = vecinosOf(sim)!;
    const c = cercano(sim);
    const f = v.fichas[c];
    v.vimos(c);
    const antes = recuerdoDe(sim, c)!;
    // Después de la visita: sube de era, levanta muralla y una guerra de fuera la rompe.
    sim.tick += TICKS_PER_YEAR;
    f.e = Math.min(3, f.e + 1);
    v.hito(c, Hito.SubeEra);
    f.m = [sim.tick, 10];
    v.romper(c, c, true);
    const despues = recuerdoDe(sim, c)!;
    expect(Array.from(despues.mapa.tiles)).toEqual(Array.from(antes.mapa.tiles));
    expect(Array.from(despues.muros)).toEqual(Array.from(antes.muros));
    const hoy = visitaDe(sim, c)!;
    expect(Array.from(hoy.muros)).not.toEqual(Array.from(antes.muros));
    expect(hoy.entrada.era).not.toBe(despues.visita.entrada.era);
    // Una visita nueva reemplaza el recuerdo.
    v.vimos(c);
    expect(Array.from(recuerdoDe(sim, c)!.muros)).toEqual(Array.from(hoy.muros));
  });

  it("la barra dice la fecha con la voz de siempre", () => {
    const t = VISITA.recuerdo("Peñahonda", "Era del Bronce", 4);
    expect(t.startsWith("Así la vimos el año 4")).toBe(true);
    expect(revisarVoz(t, "barra")).toEqual([]);
  });

  it("una visita de antes del recuerdo (sin `vf`) se rearma aproximada; el bloque sin `vf` carga con el mismo stateHash", () => {
    const sim = partida(44);
    for (let t = 0; t < 300; t++) sim.step();
    const v = vecinosOf(sim)!;
    const c = cercano(sim);
    v.vimos(c);
    const b = loadSim(saveSim(sim));
    registerSystems(b);
    expect(stateHash(b)).toBe(stateHash(sim));
    expect(vecinosOf(b)!.ficha(c)!.vf).toEqual(v.ficha(c)!.vf);
    // Un bloque de antes: `v` sin `vf`.
    const viejo = loadSim(saveSim(sim));
    const d = JSON.parse(new TextDecoder().decode(new Uint8Array(viejo.restoreBlobs![VECINOS_BLOB])));
    for (const f of d.c) delete f.vf;
    viejo.restoreBlobs![VECINOS_BLOB] = new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
    registerSystems(viejo);
    const fv = vecinosOf(viejo)!.ficha(c)!;
    expect(fv.vf).toBeUndefined();
    const e = entradaRecuerdo(viejo, c)!;
    expect(e.era).toBe(fv.e);
    expect(e.gente[0] + e.gente[1] + e.gente[2]).toBe(fv.v![1]);
    expect(recuerdoDe(viejo, c)!.mapa.w).toBeGreaterThan(0);
  });

  it("guardar con recuerdos y seguir es igual a no guardar", () => {
    const c = worldCase(45, 3 * TICKS_PER_DAY, [300, TICKS_PER_DAY + 5], 60);
    const r = checkSaveResume({
      ...c,
      setup: (sim) => {
        const v = vecinosOf(sim)!;
        const w = worldOf(sim)!;
        for (const k of w.world.clans.slice(0, 3)) if (!w.gone[k.id]) v.vimos(k.id);
        const k0 = w.world.clans[0].id;
        v.fichas[k0].m = [0, 8];
        v.romper(k0, k0, true);
      },
    });
    expect(r.diverged).toBeNull();
  }, 240_000);
});
