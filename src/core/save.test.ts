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
