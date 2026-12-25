import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile, Mark } from "./map";
import { Activity } from "./agents";
import { saveSim, loadSim, readHeader, SAVE_VERSION } from "./save";

const small = (seed = 3) => new Sim({ w: 24, h: 20, d: 4, seed, colonists: 5 });

describe("guardado binario", () => {
  it("ida y vuelta conserva mapa, marcas, colonos, nombres, reservas, tick y registro", () => {
    const a = small();
    a.designate(2, 2, 5, 4, 1, Mark.Dig);
    a.map.setTile(a.map.idx(3, 3, 0), Tile.Farm);
    a.stock.stone = 17;
    a.stock.ore = 4;
    a.tick = 1234;
    a.agents.hunger[1] = 99;
    a.agents.activity[2] = Activity.Sleeping;
    a.agents.remove(3);
    a.say("Prueba de guardado.");

    const b = loadSim(saveSim(a));
    expect(b.map.w).toBe(24);
    expect(b.map.d).toBe(4);
    expect(b.seed).toBe(a.seed);
    expect(b.tick).toBe(1234);
    expect(Array.from(b.map.tiles)).toEqual(Array.from(a.map.tiles));
    expect(Array.from(b.map.marks)).toEqual(Array.from(a.map.marks));
    expect(b.names).toEqual(a.names);
    expect(b.stock).toEqual(a.stock);
    expect(b.log).toEqual(a.log);
    expect(b.agents.count).toBe(a.agents.count);
    expect(b.agents.alive).toBe(4);
    expect(b.agents.hunger[1]).toBe(99);
    expect(b.agents.activity[2]).toBe(Activity.Sleeping);
    for (let i = 0; i < a.agents.count; i++) {
      expect(b.agents.pos[i]).toBe(a.agents.pos[i]);
      expect(b.agents.tier[i]).toBe(a.agents.tier[i]);
      expect(b.agents.job[i]).toBe(-1);
    }
    // La ranura libre se reutiliza al crear un colono nuevo.
    expect(b.spawn(b.agents.pos[0])).toBe(3);
  });

  it("restaura el estado exacto de los flujos de azar", () => {
    const a = small(9);
    a.stream("eventos").float();
    a.random();
    const b = loadSim(saveSim(a));
    expect(b.stream("eventos").float()).toBe(a.stream("eventos").float());
    expect(b.random()).toBe(a.random());
  });

  it("rechaza archivos ajenos y versiones distintas", () => {
    expect(() => readHeader(new ArrayBuffer(8))).toThrow();
    const buf = saveSim(small());
    expect(readHeader(buf).version).toBe(SAVE_VERSION);
    new DataView(buf).setUint32(4, SAVE_VERSION + 1, true);
    expect(() => loadSim(buf)).toThrow(/versión/);
    const junk = new Uint8Array(200).fill(7).buffer;
    expect(() => loadSim(junk)).toThrow();
  });
});

import { registerSystems, prioritiesOf, isDrafted } from "./systems";
import { Sim as Sim2 } from "./sim";
import { saveSim as save2, loadSim as load2 } from "./save";
import { describe as d2, it as i2, expect as e2 } from "vitest";

d2("guardado de módulos", () => {
  i2("conserva prioridades, reclutados y el registro de órdenes", () => {
    const sim = new Sim2({ w: 24, h: 24, d: 2, seed: 3, colonists: 3 });
    registerSystems(sim);
    for (let t = 0; t < 5; t++) sim.step();
    sim.apply({ type: "priority", agent: 0, skill: 0, level: 1 });
    sim.apply({ type: "draft", agent: 1, on: true });
    const loaded = load2(save2(sim));
    registerSystems(loaded);
    e2(prioritiesOf(loaded, 0)[0]).toBe(1);
    e2(isDrafted(loaded, 1)).toBe(true);
    e2(loaded.commandLog.length).toBe(2);
  });
});

d2("guardado de cartas y carga limpia (AUD2-01, AUD2 #4)", () => {
  i2("una carta con opciones sobrevive con su id y una carta nueva no repite id", () => {
    const sim = new Sim2({ w: 24, h: 24, d: 2, seed: 8, colonists: 3 });
    registerSystems(sim, { events: false });
    sim.addCard({ title: "Vieja", text: "Ya respondida", options: [] });
    const id = sim.addCard({ title: "Una decisión", text: "¿Qué hacemos?", options: ["Lo prudente", "Lo otro"], gravity: "mala", cause: "Porque sí." });
    sim.cards = sim.cards.filter((c) => c.id === id);
    const loaded = load2(save2(sim));
    e2(loaded.cards).toEqual(sim.cards);
    e2(loaded.cards[0].id).toBe(id);
    const next = loaded.addCard({ title: "Nueva", text: "", options: [] });
    e2(next).toBeGreaterThan(id);
  });

  i2("un bloque dañado hace fallar registerSystems antes de tocar la simulación", () => {
    const sim = new Sim2({ w: 24, h: 24, d: 2, seed: 8, colonists: 3 });
    registerSystems(sim);
    for (const bad of ["personas", "sistemas", "eventos", "piedra", "tradicion"]) {
      const loaded = load2(save2(sim));
      loaded.restoreBlobs![bad] = new Uint8Array([1, 2, 3, 4, 5]).buffer;
      e2(() => registerSystems(loaded), bad).toThrow();
      e2(loaded.systemCount, bad).toBe(0);
      e2(loaded.people, bad).toBeNull();
      // Solo lo que es de la Sim: el lugar (fase 4) y de quién es cada marca (autonomía, tramo 1).
      e2([...loaded.saveHooks.keys()], bad).toEqual(["sitio", "marcas"]);
    }
  });
});

import { LoadError, DAMAGED_SAVE } from "./save";

d2("mensajes al importar un archivo dañado (REV-P2)", () => {
  const msgOf = (f: () => unknown): string => {
    try {
      f();
    } catch (err) {
      e2(err).toBeInstanceOf(LoadError);
      return (err as Error).message;
    }
    return "";
  };

  i2("un archivo truncado o un bloque roto dan una frase simple, no el error técnico", () => {
    const sim = new Sim2({ w: 24, h: 24, d: 2, seed: 8, colonists: 3 });
    registerSystems(sim);
    const buf = save2(sim);
    // Truncado en medio del JSON: antes salía "Unterminated string in JSON at position …".
    const cut = buf.slice(0, buf.byteLength - 40);
    e2(msgOf(() => load2(cut))).toBe(DAMAGED_SAVE);
    e2(msgOf(() => load2(buf.slice(0, 200)))).toBe(DAMAGED_SAVE);
    e2(msgOf(() => load2(new Uint8Array([1, 2, 3, 4]).buffer))).toBe("El archivo no es una partida de Colonia Enana.");
    // Bloque de un módulo dañado: lo detecta registerSystems.
    const loaded = load2(buf);
    loaded.restoreBlobs!["personas"] = new Uint8Array([1, 2, 3, 4, 5]).buffer;
    const m = msgOf(() => registerSystems(loaded));
    e2(m).toBe(DAMAGED_SAVE);
    e2(m).not.toMatch(/JSON|offset|bounds|position|undefined/i);
  });

  i2("un bloque \"piedra\" dañado o truncado da el mismo mensaje simple (AUD3-03)", () => {
    const sim = new Sim2({ w: 24, h: 24, d: 2, seed: 8, colonists: 3 });
    registerSystems(sim);
    const buf = save2(sim);
    for (const bad of [new Uint8Array([1, 2, 3, 4, 5]).buffer, load2(buf).restoreBlobs!["piedra"].slice(0, 12)]) {
      const loaded = load2(buf);
      loaded.restoreBlobs!["piedra"] = bad;
      const m = msgOf(() => registerSystems(loaded));
      e2(m).toBe(DAMAGED_SAVE);
      e2(loaded.systemCount).toBe(0);
    }
  });
});

import { saveParts, joinSaveParts, chunkCuts, NEWER_SAVE } from "./save";
import { stateHash } from "./hash";
import { Mat } from "./materials";

d2("guardado v6 por partes (fase 6c-3)", () => {
  const names = (buf: ArrayBuffer) => saveParts(buf)!.parts.map((p) => p.name);

  i2("un mapa que nadie tocó no guarda bloques; tocar una casilla guarda solo su barrio", () => {
    const sim = new Sim2({ w: 150, h: 140, d: 3, seed: 4, colonists: 0 });
    const virgen = saveSim(sim);
    e2(names(virgen).filter((n) => n.startsWith("m:"))).toEqual([]);
    // Casillas, marcas y materiales en tres barrios distintos (uno en el borde, que no llena su bloque).
    const m = sim.map;
    m.setTile(m.idx(3, 3, 0), Tile.Farm);
    m.setMark(m.idx(149, 139, 2), Mark.Dig);
    m.mats[m.idx(70, 70, 1)] = Mat.Plata;
    const buf = saveSim(sim);
    // 150 × 140: 10 × 9 bloques, 3 × 3 barrios por nivel.
    e2(names(buf).filter((n) => n.startsWith("m:")).sort()).toEqual(["m:0", "m:13", "m:26"].sort());
    e2(buf.byteLength - virgen.byteLength).toBeLessThan(400);
    const back = loadSim(buf);
    e2(back.map.tiles).toEqual(m.tiles);
    e2(back.map.marks).toEqual(m.marks);
    e2(back.map.mats).toEqual(m.mats);
  });

  i2("una partida jugada vuelve igual y su archivo se vuelve a escribir idéntico", () => {
    const sim = new Sim2({ w: 40, h: 36, d: 4, seed: 11, colonists: 6 });
    registerSystems(sim);
    sim.designate(10, 10, 30, 20, 0, Mark.Dig);
    sim.designate(18, 18, 18, 18, 1, Mark.Stair);
    for (let t = 0; t < 600; t++) sim.step();
    const buf = saveSim(sim);
    const back = load2(buf);
    registerSystems(back);
    e2(stateHash(back)).toBe(stateHash(sim));
    e2(new Uint8Array(saveSim(back))).toEqual(new Uint8Array(buf));
  });

  i2("las partes se separan y se juntan igual byte a byte", () => {
    const sim = new Sim2({ w: 32, h: 32, d: 2, seed: 2, colonists: 3 });
    registerSystems(sim);
    const buf = saveSim(sim);
    const sp = saveParts(buf)!;
    e2(sp.parts.map((p) => p.name)).toContain("agentes");
    e2(sp.parts.map((p) => p.name)).toContain("b:sitio");
    e2(new Uint8Array(joinSaveParts(sp.head, sp.parts.map((p) => p.bytes)))).toEqual(new Uint8Array(buf));
  });

  i2("el corte por contenido deja iguales los trozos lejos de un cambio", () => {
    const big = new Uint8Array(400_000);
    for (let i = 0, x = 9; i < big.length; i++) big[i] = (x = (Math.imul(x, 1103515245) + 12345) >>> 0) >>> 24;
    const a = chunkCuts(big);
    e2(a[a.length - 1]).toBe(big.length);
    e2(a.length).toBeGreaterThan(10);
    // Insertar 5 bytes cerca del principio: los cortes de más adelante se corren 5 y nada más.
    const ins = new Uint8Array(big.length + 5);
    ins.set(big.subarray(0, 1000), 0);
    ins.set([1, 2, 3, 4, 5], 1000);
    ins.set(big.subarray(1000), 1005);
    const b = chunkCuts(ins);
    const same = a.filter((c) => b.includes(c + 5)).length;
    e2(same).toBeGreaterThanOrEqual(a.length - 2);
    e2(chunkCuts(new Uint8Array(100))).toEqual([100]);
  });

  i2("un archivo de un generador local más nuevo pide actualizar; uno truncado dice que está dañado", () => {
    const buf = saveSim(new Sim2({ w: 24, h: 24, d: 2, seed: 1, colonists: 2 }));
    const newer = buf.slice(0);
    const H = 4 * 5 + 8 * 2 + 4 + 8 * 3;
    new DataView(newer).setUint32(H, new DataView(buf).getUint32(H, true) + 1, true);
    e2(() => load2(newer)).toThrow(NEWER_SAVE);
    e2(() => load2(buf.slice(0, buf.byteLength - 10))).toThrow(DAMAGED_SAVE);
  });
});

import { partKey } from "./partes";
import { saveLegacy } from "./testing/guardado";

d2("autoguardado por partes (fase 6c-3)", () => {
  i2("entre dos guardados cercanos se repiten casi todas las partes; un v5 no se parte", () => {
    const sim = new Sim2({ w: 64, h: 64, d: 4, seed: 6, colonists: 8 });
    registerSystems(sim);
    sim.designate(20, 20, 40, 30, 0, Mark.Dig);
    for (let t = 0; t < 400; t++) sim.step();
    const a = saveSim(sim);
    for (let t = 0; t < 30; t++) sim.step();
    const b = saveSim(sim);
    const old = new Set(saveParts(a)!.parts.map((p) => partKey(p.bytes)));
    const nuevas = saveParts(b)!.parts.filter((p) => !old.has(partKey(p.bytes)));
    const bytes = nuevas.reduce((n, p) => n + p.bytes.length, 0);
    console.log(`[autoguardado] ${bytes} de ${b.byteLength} B en ${nuevas.length} de ${saveParts(b)!.parts.length} partes: ${nuevas.map((p) => p.name).join(" ")}`);
    e2(nuevas.length).toBeLessThan(saveParts(b)!.parts.length / 2);
    e2(bytes).toBeLessThan(b.byteLength * 0.6);
    e2(nuevas.map((p) => p.name)).not.toContain("b:sitio");
    e2(saveParts(saveLegacy(sim, 5))).toBeNull();
  });
});
