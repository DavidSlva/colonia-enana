import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { generateWorld, siteAt, suggestSites, worldOf } from "../world";
import { comercioOf } from "../comercio";
import { HechoTipo } from "../cronica/api";
import { TICKS_PER_YEAR } from "../calendar";
import { perfLimit } from "../testing/perf";
import { generarHistoria, huellaHistoria, parecido } from "./gen";
import {
  HISTORIA_BLOB,
  HISTORIA_SABE_BLOB,
  historiaOf,
  historiaVista,
  lineaSuceso,
  parseHistoriaBlob,
  encodeHistoria,
  puebloPropio,
  rencoresContraPropio,
  rencoresEntreClanes,
} from ".";

describe("historia previa: el generador", () => {
  it("es determinista: el mismo mundo da la misma historia", () => {
    const w = generateWorld(77);
    expect(JSON.stringify(generarHistoria(w))).toBe(JSON.stringify(generarHistoria(generateWorld(77))));
  });

  it("deja lo que promete: pueblos que cayeron, ruinas con causa, artefactos con autor, rencores y linajes", () => {
    const w = generateWorld(42);
    const h = generarHistoria(w);
    expect(h.anios).toBeGreaterThanOrEqual(400);
    expect(h.anios).toBeLessThanOrEqual(700);
    // Cada clan del mundo es un pueblo vivo de la historia.
    for (const c of w.clans) expect(h.pueblos.filter((p) => p.clan === c.id && p.cae === null)).toHaveLength(1);
    const propio = puebloPropio(h)!;
    expect(propio.cae).not.toBeNull();
    expect(propio.cultura).toBe(0);
    const ruinas = h.sitios.filter((s) => s.cae !== null);
    expect(ruinas.length).toBeGreaterThan(5);
    for (const s of ruinas) {
      expect(s.causa).toBeDefined();
      expect(s.restos.length).toBeGreaterThan(0);
    }
    expect(h.sitios.some((s) => s.reclamable)).toBe(true);
    for (const a of h.artefactos) expect(h.figuras[a.autor].pueblo).toBe(a.pueblo);
    expect(h.rencores.length).toBeGreaterThan(0);
    expect(h.figuras.some((f) => f.padre >= 0)).toBe(true); // linajes
    // Saber perdido: depende de lo que alcanzaron a saber los que se acabaron (en la 42 con la historia v2, nada).
    expect([h, ...[1, 2026, 7].map((k) => generarHistoria(generateWorld(k)))].some((x) => x.perdido.length > 0)).toBe(true);
    for (let i = 1; i < h.sucesos.length; i++) expect(h.sucesos[i].anio).toBeGreaterThanOrEqual(h.sucesos[i - 1].anio);
    for (const s of h.sucesos) expect(lineaSuceso(h, s)).toMatch(/^Hace \d+ años: \S/);
    // Las consultas del contrato.
    for (const x of rencoresEntreClanes(h)) expect(x.de).not.toBe(x.contra);
    expect(Array.isArray(rencoresContraPropio(h))).toBe(true);
  });

  it("dos semillas dan pasados distintos: en 20 mundos el parecido medio es ≤ 0,25", () => {
    const hs = [];
    for (let k = 1; k <= 20; k++) {
      const w = generateWorld(k * 7919);
      hs.push(huellaHistoria(generarHistoria(w), w));
    }
    let s = 0;
    let n = 0;
    for (let i = 0; i < hs.length; i++)
      for (let j = i + 1; j < hs.length; j++) {
        s += parecido(hs[i], hs[j]);
        n++;
      }
    const medio = s / n;
    console.log(`historia previa: parecido medio en 20 mundos ${medio.toFixed(3)}`);
    expect(medio).toBeLessThanOrEqual(0.25);
    expect(parecido(hs[0], hs[0])).toBe(1);
  }, 60_000);

  it("cuesta poco: la historia larga (1000 años) en menos de 300 ms aquí (el teléfono, unas 4 veces más)", () => {
    const w = generateWorld(9);
    generarHistoria(w, "corta");
    const t = performance.now();
    const h = generarHistoria(w, "larga");
    const ms = performance.now() - t;
    console.log(`historia previa: ${h.anios} años en ${ms.toFixed(0)} ms; ${h.sucesos.length} sucesos, ${encodeHistoria(h).byteLength} bytes guardados`);
    expect(h.anios).toBeGreaterThanOrEqual(800);
    expect(ms).toBeLessThan(perfLimit(300));
  });

  it("el bloque se lee igual que se escribió", () => {
    // Varias semillas: un suceso del año −1 no debe perder su año (el −1 de "sin figura" no es el del año).
    for (let k = 1; k <= 12; k++) {
      const h = generarHistoria(generateWorld(k * 31));
      expect(parseHistoriaBlob(encodeHistoria(h))).toEqual(h);
    }
    expect(() => parseHistoriaBlob(new TextEncoder().encode('{"f":1,"h":{}}').buffer as ArrayBuffer)).toThrow();
  });
});

function partida(seed: number) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 32, h: 32, d: 4, seed, colonists: 6, site: siteAt(world, s.x, s.y) });
  registerSystems(sim);
  return sim;
}

describe("historia previa en la partida", () => {
  it("al empezar: la crónica abre con lo de antes y los rencores pasan como agravio viejo", () => {
    const sim = partida(42);
    const mod = historiaOf(sim)!;
    expect(mod).toBeDefined();
    const antes = sim.cronica!.facts({ kinds: [HechoTipo.Otro], prefijo: "antes:origen" });
    expect(antes).toHaveLength(1);
    expect(antes[0].text.text).toContain(puebloPropio(mod.h)!.nombre);
    const v = historiaVista(sim)!;
    expect(v.siglos.length).toBeGreaterThan(0);
    expect(v.pueblos.some((p) => p.propio)).toBe(true);
    expect(v.faltan).toBeGreaterThan(0);
    // Agravios viejos: uno por clan con rencor de peso contra los antepasados.
    const com = comercioOf(sim)!;
    const esperados = rencoresContraPropio(mod.h).filter((x) => x.r.peso >= 10).map((x) => x.clan);
    for (const c of esperados) expect(com.agr[c].some((a) => a.k === "viejo")).toBe(true);
  });

  it("se descubre jugando: las visitas cuentan cosas del pasado y la crónica las anota", () => {
    const sim = partida(42);
    const mod = historiaOf(sim)!;
    const antes = mod.faltan().sabidos;
    while (sim.tick < 2 * TICKS_PER_YEAR && sim.cronica!.count({ kinds: [HechoTipo.Otro], prefijo: "antes:cuentan" }) === 0) sim.step();
    expect(sim.cronica!.count({ kinds: [HechoTipo.Otro], prefijo: "antes:cuentan" })).toBeGreaterThan(0);
    expect(mod.faltan().sabidos).toBeGreaterThan(antes);
  }, 120_000);

  it("guardar y seguir: dos cargas siguen iguales y la historia se guarda tal cual", () => {
    const sim = partida(12);
    for (let t = 0; t < TICKS_PER_YEAR / 2; t++) sim.step();
    const buf = saveSim(sim);
    const b = loadSim(buf);
    registerSystems(b);
    const c = loadSim(buf);
    registerSystems(c);
    const blob = (s: Sim, k: string) => Array.from(new Uint8Array(s.saveHooks.get(k)!()));
    expect(blob(b, HISTORIA_BLOB)).toEqual(blob(sim, HISTORIA_BLOB));
    expect(blob(b, HISTORIA_SABE_BLOB)).toEqual(blob(sim, HISTORIA_SABE_BLOB));
    for (let t = 0; t < TICKS_PER_YEAR / 2; t++) {
      b.step();
      c.step();
    }
    expect(stateHash(b)).toBe(stateHash(c));
  }, 120_000);

  it("una partida de antes de la fase 8 (sin bloque) carga con el pasado de su mundo y sin efectos de inicio", () => {
    const sim = partida(12);
    for (let t = 0; t < 2000; t++) sim.step();
    const buf = saveSim(sim);
    const b = loadSim(buf);
    delete b.restoreBlobs![HISTORIA_BLOB];
    delete b.restoreBlobs![HISTORIA_SABE_BLOB];
    registerSystems(b);
    const h = historiaOf(b)!;
    expect(h.h).toEqual(historiaOf(sim)!.h);
    expect(b.cronica!.count({ kinds: [HechoTipo.Otro], prefijo: "antes:origen" })).toBe(1); // la del original, nada más
    expect(worldOf(b)).toBeDefined();
  }, 60_000);

  it("sin mundo no instala nada", () => {
    const sim = new Sim({ w: 24, h: 20, d: 4, seed: 3, colonists: 4 });
    registerSystems(sim);
    expect(historiaOf(sim)).toBeUndefined();
    expect(sim.saveHooks.has(HISTORIA_BLOB)).toBe(false);
  });
});
