/**
 * Fase 6c-3, tajada 3: "tomar tierra" (src/core/marco; decisión "Fase 6c-3, tajada 3" en docs/decisiones.md). En la
 * Piedra Viva no se puede (tope 128) y la partida no cambia; en la Edad de los Clanes la franja se mide de a 2 bloques
 * por tick, la partida renace al alba con cada casilla en su x, y, z, guardar a mitad y seguir es igual a no guardar, y
 * la partida ancha se guarda y se carga igual. El guardián: lo que la lista no conoce no deja tomar tierra.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { erasOf } from "../eras";
import { marcoOf } from "./index";
import { bloquesConocidos, renumerarBloques } from "./remapeo-bloques";
import { NoSeMide, Renumera } from "./remapeo";
import { mapaBaseAncho, naceDe } from "./afuera";
import { mapaBase } from "../worldgen-hondo";
import { TICKS_PER_DAY } from "../calendar";
import type { PathFinder } from "../path";
import { newStrategy, strategyDay } from "../testing/estrategia";
import { generateWorld } from "../world/gen";
import { siteAt, suggestSites } from "../world/eval";

const registrar = (s: Sim): PathFinder => registerSystems(s);

function partida(dias: number, seed = 5): Sim {
  const sim = new Sim({ seed });
  registerSystems(sim);
  for (let t = 0; t < dias * TICKS_PER_DAY; t++) sim.step();
  return sim;
}

/** Un tick con lo que hace el worker: si toca renacer, renace. */
function paso(sim: Sim): Sim {
  sim.step();
  const mk = marcoOf(sim);
  if (mk?.debeRenacer()) {
    const r = mk.renacer(registrar);
    if (r) return r.sim;
  }
  return sim;
}

function aLosClanes(sim: Sim): void {
  erasOf(sim)!.st.era = 1;
}

describe("tomar tierra (6c-3, tajada 3)", () => {
  it("en la Piedra Viva no se puede: la orden no cambia nada (ni la huella)", () => {
    const a = partida(2);
    const b = partida(2);
    expect(marcoOf(b)!.porQueNo("este")).toMatch(/128/);
    b.apply({ type: "tierra", lado: "este" });
    for (let t = 0; t < 300; t++) {
      a.step();
      b.step();
    }
    expect(b.map.w).toBe(128);
    expect(b.saveHooks.has("marco")).toBe(false);
    expect(stateHash(b)).toBe(stateHash(a));
  });

  it("la lista conoce todos los bloques de una partida de un mes", () => {
    const sim = partida(30);
    const faltan = [...sim.saveHooks.keys()].filter((k) => !bloquesConocidos().includes(k));
    expect(faltan).toEqual([]);
    const blobs: Record<string, ArrayBuffer> = {};
    for (const [k, f] of sim.saveHooks) blobs[k] = f();
    expect(() => renumerarBloques(new Renumera({ w: 128, h: 128, d: 10, W: 192, H: 128 }), blobs)).not.toThrow();
  });

  it("el guardián: un bloque sin anotar o una clave nueva no dejan renumerar", () => {
    const sim = partida(1);
    const blobs: Record<string, ArrayBuffer> = {};
    for (const [k, f] of sim.saveHooks) blobs[k] = f();
    const r = () => new Renumera({ w: 128, h: 128, d: 10, W: 192, H: 128 });
    expect(() => renumerarBloques(r(), { ...blobs, "algo-nuevo": new ArrayBuffer(4) })).toThrow(NoSeMide);
    const aire = JSON.parse(new TextDecoder().decode(new Uint8Array(blobs["aire"])));
    aire.casillaNueva = 5;
    expect(() => renumerarBloques(r(), { ...blobs, aire: new TextEncoder().encode(JSON.stringify(aire)).buffer as ArrayBuffer })).toThrow(NoSeMide);
  });

  it("al este: se mide de a 2 bloques por tick, renace al alba y cada cosa sigue en su x, y, z", () => {
    let sim = partida(20);
    aLosClanes(sim);
    sim.apply({ type: "tierra", lado: "este" });
    expect(marcoOf(sim)!.franja).not.toBeNull();
    const m0 = sim.map;
    const pos0 = Array.from({ length: sim.agents.count }, (_, a) => [m0.xOf(sim.agents.pos[a]), m0.yOf(sim.agents.pos[a]), m0.zOf(sim.agents.pos[a])]);
    const tiles0 = m0.tiles.slice();
    const tick0 = sim.tick;
    // 4 × 8 bloques por nivel × 10 niveles / 2 por tick = 160 ticks; después espera el alba.
    while (sim.map.w === 128 && sim.tick < tick0 + 2 * TICKS_PER_DAY) {
      const antes = sim;
      sim = paso(sim);
      if (sim === antes && antes.tick === tick0 + 160) expect(marcoOf(antes)!.medida()).toBe(true);
    }
    expect(sim.map.w).toBe(192);
    expect(sim.map.h).toBe(128);
    expect(sim.tick % TICKS_PER_DAY).toBe(0);
    expect(naceDe(sim)).toEqual([128, 128]);
    const m = sim.map;
    // Lo de antes, en su lugar (las casillas que no cambiaron en el último tick antes del alba: casi todas).
    let iguales = 0;
    for (let z = 0; z < 10; z++) for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) if (m.tiles[m.idx(x, y, z)] === tiles0[(z * 128 + y) * 128 + x]) iguales++;
    expect(iguales).toBeGreaterThan(128 * 128 * 10 - 200);
    // Los colonos donde estaban (o a pocos pasos: corrieron hasta el alba).
    for (let a = 0; a < pos0.length; a++) {
      const p = sim.agents.pos[a];
      expect(Math.abs(m.xOf(p) - pos0[a][0])).toBeLessThan(60);
      expect(m.xOf(p)).toBeLessThan(128);
    }
    // La partida sigue sin romperse y los bloques renumerados se leyeron enteros.
    for (let t = 0; t < 2 * TICKS_PER_DAY; t++) sim = paso(sim);
    expect(sim.agents.alive).toBeGreaterThan(0);
  });

  it("lo renumerado se lee entero: cada bloque de la partida renacida es el que se le dio", () => {
    const sim = partida(20);
    aLosClanes(sim);
    sim.apply({ type: "tierra", lado: "sur" });
    let s = sim;
    while (!marcoOf(s)!.debeRenacer()) s.step();
    for (const f of s.settleHooks) f();
    const blobs: Record<string, ArrayBuffer> = {};
    for (const [k, f] of s.saveHooks) blobs[k] = f();
    const dados = renumerarBloques(new Renumera({ w: 128, h: 128, d: 10, W: 128, H: 192 }), blobs);
    const r = marcoOf(s)!.renacer(registrar)!;
    expect(r.sim.map.h).toBe(192);
    const dec = new TextDecoder();
    for (const [k, buf] of Object.entries(dados)) {
      if (k === "vivo") continue;
      const ahora = r.sim.saveHooks.get(k)?.();
      expect(ahora, k).toBeDefined();
      expect(dec.decode(new Uint8Array(ahora!)), k).toBe(dec.decode(new Uint8Array(buf)));
    }
  });

  it("guardar mientras se mide y seguir es igual a no guardar, también después de renacer", () => {
    const base = partida(20);
    aLosClanes(base);
    base.apply({ type: "tierra", lado: "este" });
    for (let t = 0; t < 60; t++) base.step();
    // A mitad de la franja: una copia sigue sin guardar y otra se guarda y se carga.
    let a: Sim = base;
    let b = loadSim(saveSim(base));
    registerSystems(b);
    expect(stateHash(b)).toBe(stateHash(a));
    const fin = base.tick + TICKS_PER_DAY + 300;
    while (a.tick < fin) {
      a = paso(a);
      b = paso(b);
    }
    expect(a.map.w).toBe(192);
    expect(b.map.w).toBe(192);
    expect(stateHash(b)).toBe(stateHash(a));
    // La partida ancha se guarda y se carga igual (lo virgen sale de `mapaBaseAncho`).
    const c = loadSim(saveSim(a));
    registerSystems(c);
    expect(naceDe(c)).toEqual([128, 128]);
    expect(stateHash(c)).toBe(stateHash(a));
    for (let t = 0; t < 300; t++) {
      a.step();
      c.step();
    }
    expect(stateHash(c)).toBe(stateHash(a));
  });

  it("lo virgen del mapa ancho: lo nacido es el mapa de siempre y lo de afuera sigue el lugar", () => {
    const base = mapaBase(128, 128, 10, 9);
    const ancho = mapaBaseAncho(192, 128, 10, 128, 128, 9);
    for (let z = 0; z < 10; z++)
      for (let y = 0; y < 128; y += 7)
        for (let x = 0; x < 128; x += 5) expect(ancho.tiles[ancho.idx(x, y, z)]).toBe(base.tiles[base.idx(x, y, z)]);
    // Afuera hay de todo: abierto arriba, roca y tierra abajo.
    const cuenta = (z: number) => {
      const c = new Map<number, number>();
      for (let y = 0; y < 128; y++) for (let x = 128; x < 192; x++) c.set(ancho.tiles[ancho.idx(x, y, z)], (c.get(ancho.tiles[ancho.idx(x, y, z)]) ?? 0) + 1);
      return c;
    };
    expect(cuenta(0).size).toBeGreaterThan(1);
    expect(cuenta(5).size).toBeGreaterThan(1);
  });

  it("una partida del mundo con estrategia (120 días): renace al sur con todo lo suyo y guardar a mitad sigue igual", () => {
    const world = generateWorld(11);
    const st = suggestSites(world)[0];
    const sim = new Sim({ seed: 11, colonists: 10, site: siteAt(world, st.x, st.y) });
    registerSystems(sim);
    const e = newStrategy();
    for (let d = 0; d < 120; d++) {
      strategyDay(sim, e);
      for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    }
    aLosClanes(sim);
    sim.apply({ type: "tierra", lado: "sur" });
    for (let t = 0; t < 50; t++) sim.step();
    let a: Sim = sim;
    let b = loadSim(saveSim(sim));
    registerSystems(b);
    while (!marcoOf(a)!.debeRenacer()) {
      a.step();
      b.step();
    }
    for (const f of a.settleHooks) f();
    const blobs: Record<string, ArrayBuffer> = {};
    for (const [k, f] of a.saveHooks) blobs[k] = f();
    const dados = renumerarBloques(new Renumera({ w: 128, h: 128, d: a.map.d, W: 128, H: 192 }), blobs);
    const ra = marcoOf(a)!.renacer(registrar);
    const rb = marcoOf(b)!.renacer(registrar);
    expect(ra).not.toBeNull();
    expect(rb).not.toBeNull();
    a = ra!.sim;
    b = rb!.sim;
    expect(a.map.h).toBe(192);
    const dec = new TextDecoder();
    for (const [k, buf] of Object.entries(dados)) {
      if (k === "vivo" || k === "ciudades" || k === "piedra" || k === "personas" || k === "sistemas") continue;
      expect(dec.decode(new Uint8Array(a.saveHooks.get(k)!())), k).toBe(dec.decode(new Uint8Array(buf)));
    }
    // La misma estrategia en las dos partidas (una copia para b): antes solo se aplicaba a `a`, que era igual mientras la
    // estrategia no daba órdenes en esos días; con las salas da una (decisión "salas-caos"). Exige más, no menos.
    const eb = structuredClone(e);
    for (let d = 0; d < 3; d++) {
      strategyDay(a, e);
      strategyDay(b, eb);
      for (let t = 0; t < TICKS_PER_DAY; t++) {
        a.step();
        b.step();
      }
    }
    expect(stateHash(b)).toBe(stateHash(a));
  });
});
