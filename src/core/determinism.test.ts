import { describe, it, expect } from "vitest";
import { Sim, Command } from "./sim";
import { registerSystems } from "./systems";
import { stateHash } from "./hash";
import { TICKS_PER_YEAR } from "./calendar";
import { Mark, Tile } from "./map";
import { stoneAgeOf } from "./systems";
import { goalsView } from "./events";

type Step = { tick: number; cmd: Command | ((sim: Sim) => Command | null) };

/** Primera casilla de suelo libre (sin marca) del nivel z, o null. */
function openTile(sim: Sim, z: number): { x: number; y: number } | null {
  const m = sim.map;
  for (let y = 1; y < m.h - 1; y++)
    for (let x = 1; x < m.w - 1; x++) {
      const i = m.idx(x, y, z);
      if (m.tiles[i] === Tile.Open && m.marks[i] === Mark.None) return { x, y };
    }
  return null;
}

/**
 * Órdenes de prueba: una mina, escaleras y huertos en momentos fijos, más las de la fase 3 (AUD3-14): hoguera,
 * caza (un animal y una especie), descartar un encargo, responder una carta y leer una informativa. Las que dependen
 * del estado son funciones: se reintentan cada tick hasta que devuelven una orden (siempre lo mismo en cada corrida).
 */
const SCRIPT: Step[] = [
  { tick: 10, cmd: { type: "designate", x0: 10, y0: 10, x1: 20, y1: 14, z: 0, mark: Mark.Dig } },
  { tick: 20, cmd: { type: "designate", x0: 16, y0: 16, x1: 16, y1: 16, z: 0, mark: Mark.Stair } },
  { tick: 25, cmd: { type: "designate", x0: 16, y0: 16, x1: 16, y1: 16, z: 1, mark: Mark.Stair } },
  { tick: 400, cmd: { type: "designate", x0: 12, y0: 14, x1: 22, y1: 22, z: 1, mark: Mark.Dig } },
  { tick: 3000, cmd: { type: "farm", x0: 14, y0: 14, x1: 18, y1: 15, z: 0 } },
  { tick: 9000, cmd: { type: "designate", x0: 5, y0: 5, x1: 28, y1: 28, z: 1, mark: Mark.Dig } },
];
const SCRIPT_F3: Step[] = [
  { tick: 50, cmd: { type: "hunt_species", species: 0, level: 2 } },
  {
    tick: 100,
    cmd: (sim) => {
      const f = stoneAgeOf(sim)?.fauna;
      if (!f) return null;
      for (let k = 0; k < f.cap; k++) if (f.alive(k)) return { type: "hunt", animal: k, on: true };
      return null;
    },
  },
  { tick: 2500, cmd: (sim) => (sim.stock.stone >= 3 ? ((t) => (t ? { type: "hearth", ...t, z: 0 } : null))(openTile(sim, 0)) : null) },
  { tick: 1500, cmd: (sim) => ((g) => (g ? { type: "discard_goal", goal: g.id } : null))(goalsView(sim)[0]) },
  { tick: 200, cmd: (sim) => ((c) => (c ? { type: "choose", card: c.id, option: c.options.length - 1 } : null))(sim.cards.find((k) => k.options.length > 0)) },
  { tick: 200, cmd: (sim) => ((c) => (c ? { type: "read_card", card: c.id } : null))(sim.cards.find((k) => k.options.length === 0)) },
];

function run(ticks: number, commands: Step[]): Sim {
  const sim = new Sim({ w: 32, h: 32, d: 3, seed: 2026, colonists: 5 });
  registerSystems(sim);
  const pending = [...commands].sort((a, b) => a.tick - b.tick);
  for (let t = 0; t < ticks; t++) {
    for (let k = 0; k < pending.length && pending[k].tick <= sim.tick; ) {
      const c = pending[k].cmd;
      const cmd = typeof c === "function" ? c(sim) : c;
      if (cmd) {
        sim.apply(cmd);
        pending.splice(k, 1);
      } else k++;
    }
    sim.step();
  }
  return sim;
}

describe("determinismo", () => {
  it("la misma semilla y las mismas órdenes dan la misma colonia después de 10 años", () => {
    const ticks = 10 * TICKS_PER_YEAR;
    const a = run(ticks, [...SCRIPT, ...SCRIPT_F3]);
    const b = run(ticks, [...SCRIPT, ...SCRIPT_F3]);
    expect(stateHash(a)).toBe(stateHash(b));
    expect(a.log).toEqual(b.log);
    // La partida tiene que haber hecho algo de verdad.
    expect(a.stock.stone + a.stock.ore).toBeGreaterThan(0);
    expect(a.agents.alive).toBeGreaterThan(0); // la colonia sobrevive 10 años con huertos
    // Las órdenes de la fase 3 se aplicaron de verdad.
    const types = new Set(a.commandLog.map((c) => c.cmd.type));
    for (const t of ["hearth", "hunt", "hunt_species", "discard_goal", "choose", "read_card"]) expect(types.has(t as Command["type"]), t).toBe(true);
  }, 300_000);

  it("las órdenes de la fase 3 cambian la huella", () => {
    const a = run(4000, SCRIPT);
    const b = run(4000, [...SCRIPT, ...SCRIPT_F3]);
    expect(stateHash(b)).not.toBe(stateHash(a));
  }, 60_000);

  it("repetir el registro de órdenes reproduce la partida", () => {
    const a = run(20_000, [...SCRIPT, ...SCRIPT_F3]);
    expect(a.commandLog.length).toBeGreaterThan(SCRIPT.length);
    const b = run(20_000, a.commandLog);
    expect(stateHash(b)).toBe(stateHash(a));
  }, 60_000);

  it("otra semilla da otra colonia", () => {
    const a = run(2000, SCRIPT);
    const b = new Sim({ w: 32, h: 32, d: 3, seed: 7, colonists: 5 });
    registerSystems(b);
    for (let t = 0; t < 2000; t++) b.step();
    expect(stateHash(b)).not.toBe(stateHash(a));
  });
});

describe("huella de estado (AUD2-02)", () => {
  const play = (cmds: Command[]) => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 2026, colonists: 5 });
    registerSystems(sim);
    sim.step();
    for (const c of cmds) sim.apply(c);
    return stateHash(sim);
  };
  it("una prioridad o un reclutamiento distinto cambia la huella; la misma secuencia da la misma", () => {
    const base = play([{ type: "priority", agent: 0, skill: 0, level: 1 }]);
    expect(play([{ type: "priority", agent: 0, skill: 0, level: 1 }])).toBe(base);
    expect(play([{ type: "priority", agent: 0, skill: 0, level: 4 }])).not.toBe(base);
    expect(play([{ type: "priority", agent: 0, skill: 0, level: 1 }, { type: "draft", agent: 1, on: true }])).not.toBe(base);
  });
  it("las cartas pendientes entran en la huella", () => {
    const a = new Sim({ w: 16, h: 16, d: 2, seed: 1, colonists: 2 });
    const b = new Sim({ w: 16, h: 16, d: 2, seed: 1, colonists: 2 });
    expect(stateHash(a)).toBe(stateHash(b));
    b.addCard({ title: "x", text: "y", options: [] });
    expect(stateHash(b)).not.toBe(stateHash(a));
  });
});

describe("huella con todos los bloques de guardado (AUD3-04)", () => {
  const base = () => {
    const sim = new Sim({ w: 16, h: 16, d: 2, seed: 3, colonists: 2 });
    registerSystems(sim);
    sim.step();
    return sim;
  };
  it("un módulo nuevo que registra su bloque entra en la huella sin tocar hash.ts", () => {
    const a = base();
    const b = base();
    expect(stateHash(b)).toBe(stateHash(a));
    let v = 1;
    b.saveHooks.set("zz_modulo_nuevo", () => new Uint8Array([v]).buffer);
    const withHook = stateHash(b);
    expect(withHook).not.toBe(stateHash(a));
    v = 2;
    expect(stateHash(b)).not.toBe(withHook);
  });
  it("cada bloque registrado cambia la huella si cambia su contenido", () => {
    const sim = base();
    for (const k of [...sim.saveHooks.keys()]) {
      if (k === "personas") continue; // entra por sim.people.serialize
      const h0 = stateHash(sim);
      const orig = sim.saveHooks.get(k)!;
      sim.saveHooks.set(k, () => {
        const u = new Uint8Array(orig());
        const c = new Uint8Array(u.length + 1);
        c.set(u);
        c[u.length] = 7;
        return c.buffer;
      });
      expect(stateHash(sim), k).not.toBe(h0);
      sim.saveHooks.set(k, orig);
    }
  });
});
