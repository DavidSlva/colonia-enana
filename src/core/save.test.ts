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
      e2([...loaded.saveHooks.keys()], bad).toEqual(["sitio"]); // solo el lugar, que es de la Sim (fase 4)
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
