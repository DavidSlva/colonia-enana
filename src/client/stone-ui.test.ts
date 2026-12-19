import { describe, expect, it, vi } from "vitest";
import { StoneWatcher, animalNear, hearthAt, hearthRisk } from "./stone-ui";
import { buildPending } from "./pending";
import { FA_HUNTED, FAUNA_STRIDE, type Snapshot, type StoneInfo } from "../core/protocol";

const snap = (o: Partial<Snapshot> = {}): Snapshot =>
  ({
    type: "snapshot", tick: 1, w: 8, h: 8, d: 3, z: 0, tiles: new Uint8Array(64), marks: new Uint8Array(64), above: new Uint8Array(0),
    below: new Uint8Array(0), agents: new Int16Array(0), alive: 3, stock: { stone: 10, ore: 0, food: 10 }, log: [], simMs: 0, paused: false,
    ticksPerSecond: 10, fauna: new Int16Array(0), hearths: new Int16Array(0), ...o,
  }) as Snapshot;
const stone = (o: Partial<StoneInfo> = {}): StoneInfo => ({
  hide: 0, bone: 0, fuel: 0, tools: 0, toolsInUse: 0, cooked: 0, hearths: 0, hearthsLit: 0, policy: [0, 0, 0, 0], animals: [0, 0, 0, 0], coldLevels: 3, ...o,
});

describe("interfaz de la fase 3", () => {
  it("encuentra animales y hogueras bajo el dedo", () => {
    const s = snap({ fauna: Int16Array.from([7, 0, 3, 4, FA_HUNTED]), hearths: Int16Array.from([1, 1, 1]) });
    expect(animalNear(s, 3.6, 4.4, 0.6)?.id).toBe(7);
    expect(animalNear(s, 6, 6, 0.6)).toBeNull();
    expect(hearthAt(s, 1, 1)).toEqual({ lit: true, dozing: false, vela: false });
    // Fase 6e: los bits de la brasa dormida y de la luz toda la noche.
    expect(hearthAt(snap({ hearths: Int16Array.from([1, 1, 1 | 2]) }), 1, 1)).toEqual({ lit: true, dozing: true, vela: false });
    expect(hearthAt(snap({ hearths: Int16Array.from([1, 1, 1 | 4]) }), 1, 1)).toEqual({ lit: true, dozing: false, vela: true });
    expect(hearthAt(s, 2, 1)).toBeNull();
    expect(FAUNA_STRIDE).toBe(5);
  });

  it("avisa el riesgo de chispas solo pegada a hongos o huerto", () => {
    const tiles = new Uint8Array(64);
    tiles[2 * 8 + 3] = 4; // hongos en (3, 2)
    const s = snap({ tiles });
    expect(hearthRisk(s, 4, 3)).toBe(true);
    expect(hearthRisk(s, 6, 6)).toBe(false);
  });

  it("deduce hoguera encendida, apagada y presa abatida", () => {
    const got: string[] = [];
    const w = new StoneWatcher((t, p) => got.push(`${t}:${JSON.stringify(p)}`));
    const pos = () => null;
    w.update(snap({ tick: 1, log: ["a"], hearths: Int16Array.from([1, 1, 0]), fauna: Int16Array.from([7, 0, 3, 4, FA_HUNTED]) }), pos);
    w.update(snap({ tick: 2, log: ["Ana cazó un corzuelo: +4 de comida, 1 de cuero.", "a"], hearths: Int16Array.from([1, 1, 1]) }), pos);
    w.update(snap({ tick: 3, log: ["Un garrón hirió levemente a Ana.", "x"], hearths: Int16Array.from([1, 1, 0]) }), pos);
    expect(got.some((g) => g.startsWith("hearth.lit"))).toBe(true);
    expect(got.some((g) => g.startsWith("hearth.out"))).toBe(true);
    expect(got.find((g) => g.startsWith("hunt.kill"))).toContain('"x":3');
    expect(got.find((g) => g.startsWith("injury"))).toContain('"by":"Un garrón"');
  });

  it("Pendientes avisa las hogueras sin combustible y lleva al almacén", () => {
    const slow = { goals: [], canDiscard: true, metrics: {}, injured: [], idle: [], openJobs: 0, unreachable: [] };
    const base = { cards: [], readCards: new Set<number>(), colonists: [], newDeaths: new Set<number>(), food: 100, alive: 3, hungry: 0, goalsDone: [] };
    expect(buildPending({ ...base, slow: { ...slow, stone: stone({ hearths: 2, hearthsLit: 1, fuel: 0 }) } })[0]).toMatchObject({ key: "fuel", action: { kind: "store" } });
    expect(buildPending({ ...base, slow: { ...slow, stone: stone({ hearths: 2, hearthsLit: 1, fuel: 3 }) } })).toEqual([]);
  });
});

describe("REV6C-02: el costo del huerto sale de FARM_COST", () => {
  const storeHtml = (render: typeof import("./stone-ui").renderStore) => {
    const el = { innerHTML: "", querySelectorAll: () => [] } as unknown as HTMLElement;
    render(el, { food: 10, stone: 10, ore: 0, alive: 3, stone2: null }, () => {});
    return el.innerHTML;
  };
  const textos = async () => {
    const ui = await import("./stone-ui");
    const { PISTAS } = await import("../content/hints");
    return { menu: ui.farmCostLabel(), almacen: storeHtml(ui.renderStore), tip: PISTAS.find((p) => p.id === "pista_huerto")!.texto };
  };

  it("los tres textos dicen el costo de verdad", async () => {
    const { FARM_COST } = await import("../core/sim");
    expect(FARM_COST).toBe(2);
    const t = await textos();
    expect(t.menu).toContain(`${FARM_COST} 🪨 por casilla`);
    expect(t.almacen).toContain(`Huertos (${FARM_COST} por casilla)`);
    expect(t.tip).toContain("Cada casilla gasta dos piedras");
  });

  it("con FARM_COST = 3 cambian los tres", async () => {
    vi.resetModules();
    vi.doMock("../core/systems/tuning", async (orig) => ({ ...(await orig<typeof import("../core/systems/tuning")>()), FARM_COST: 3 }));
    try {
      const t = await textos();
      expect(t.menu).toContain("3 🪨 por casilla");
      expect(t.almacen).toContain("Huertos (3 por casilla)");
      expect(t.tip).toContain("Cada casilla gasta tres piedras");
    } finally {
      vi.doUnmock("../core/systems/tuning");
      vi.resetModules();
    }
  });

  it("el menú de index.html no trae otro número escrito a mano", async () => {
    const nodeFs = "node:fs";
    const fs = (await import(/* @vite-ignore */ nodeFs)) as { readFileSync(p: URL, e: string): string };
    const html = fs.readFileSync(new URL("../../index.html", import.meta.url), "utf8");
    const m = html.match(/<small id="farm-cost">(\d+) 🪨 por casilla/);
    expect(m, "el texto del huerto lleva id=farm-cost (main.ts lo arma con farmCostLabel)").not.toBeNull();
    expect(Number(m![1])).toBe((await import("../core/systems/tuning")).FARM_COST);
  });
});
