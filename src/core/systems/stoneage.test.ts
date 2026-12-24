/**
 * Fase 3: fauna y caza, fuego y piedra tallada (stoneage.ts).
 */
import { describe, it, expect } from "vitest";
import { Sim, type Command } from "../sim";
import { Tile, Mark } from "../map";
import { registerSystems, systemsState } from "./index";
import { stoneAgeOf, stoneAgeSystemOf, stoneAgeView, HUNT_WHEN_HUNGRY, STONE_BLOB } from "./stoneage";
import { Beast, SPECIES } from "./fauna";
import { JOB_HUNT, JOB_CARVE, SKILL_COMBATE } from "./worktypes";
import { HEARTH_COST, FUEL_TICKS, HEARTH_RADIUS, FAUNA_GROWN_TICKS } from "./tuning";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { eventsOf } from "../events";
import { elaboracionOf } from "../elaboracion";
import { Forma } from "../../content/formas";

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};

/** Superficie despejada, niveles de abajo de roca. Eventos sin director ni encargos (para las heridas). */
function flat(colonists = 3, seed = 1) {
  const sim = new Sim({ w: 32, h: 32, d: 4, seed, colonists });
  sim.stock.stone = 0;
  const m = sim.map;
  for (let z = 0; z < m.d; z++)
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  const pf = registerSystems(sim, { events: { director: false, goals: false } });
  const st = systemsState(sim)!;
  const s = stoneAgeOf(sim)!;
  const sys = stoneAgeSystemOf(sim)!;
  // Sin la manada inicial: cada prueba pone sus animales.
  for (let k = 0; k < s.fauna.cap; k++) s.fauna.remove(k);
  return { sim, m, pf, st, s, sys, cx: m.w >> 1, cy: m.h >> 1 };
}

const reasons = (sim: Sim) => {
  const out: string[] = [];
  for (let a = 0; a < sim.agents.count; a++) out.push(...sim.people!.card(sim.agents.nameId[a]).reasons.map((r) => r.label));
  return out;
};

describe("fuego", () => {
  it("la hoguera cuesta piedra, se enciende con combustible y se apaga sin él", () => {
    const { sim, m, s, cx, cy } = flat();
    sim.apply({ type: "hearth", x: cx + 3, y: cy, z: 0 });
    expect(m.tiles[m.idx(cx + 3, cy, 0)]).toBe(Tile.Open); // sin piedra no se arma
    sim.stock.stone = HEARTH_COST;
    s.fuel = 1;
    sim.apply({ type: "hearth", x: cx + 3, y: cy, z: 0 });
    expect(m.tiles[m.idx(cx + 3, cy, 0)]).toBe(Tile.Hearth);
    expect(sim.stock.stone).toBe(0);
    expect(stoneAgeView(sim)!.hearths).toEqual([{ pos: m.idx(cx + 3, cy, 0), lit: true, dozing: false }]);
    run(sim, FUEL_TICKS + 200);
    expect(stoneAgeView(sim)!.hearths[0].lit).toBe(false);
    expect(sim.log.some((l) => l.includes("se apagó"))).toBe(true);
    // Vuelve a prender sola cuando hay combustible.
    s.fuel = 2;
    run(sim, 200);
    expect(stoneAgeView(sim)!.hearths[0].lit).toBe(true);
    // Quitarla.
    sim.apply({ type: "hearth", x: cx + 3, y: cy, z: 0, remove: true });
    expect(m.tiles[m.idx(cx + 3, cy, 0)]).toBe(Tile.Open);
    expect(s.hearthPos).toEqual([]);
  });

  it("excavar tierra u hongos da combustible", () => {
    const { sim, m, s, cx, cy } = flat();
    m.tiles[m.idx(cx + 2, cy, 0)] = Tile.Soil;
    m.tiles[m.idx(cx - 2, cy, 0)] = Tile.Fungus;
    sim.designate(cx - 2, cy, cx + 2, cy, 0, Mark.Dig);
    run(sim, 600);
    expect(s.fuel).toBe(2);
  });

  it("cocinar junto al fuego: 2 crudas dan 3 cocinadas, y comerlas da 'Comió algo cocinado al fuego'", () => {
    const { sim, s, cx, cy } = flat(3);
    sim.stock.stone = HEARTH_COST;
    sim.stock.food = 20;
    s.fuel = 20;
    sim.apply({ type: "hearth", x: cx + 2, y: cy + 2, z: 0 });
    let cooked = 0;
    for (let t = 0; t < 3000; t++) {
      sim.step();
      cooked = Math.max(cooked, s.cooked);
    }
    expect(cooked).toBeGreaterThan(0);
    expect(reasons(sim)).toContain("Comió algo cocinado al fuego");
    expect(s.cooked).toBeLessThanOrEqual(sim.stock.food);
  });

  it("en invierno, lejos del fuego en la superficie se pasa frío; junto a una hoguera, calor", () => {
    const cold = flat(2);
    cold.sim.tick = 3 * TICKS_PER_SEASON + 10;
    run(cold.sim, 700);
    expect(reasons(cold.sim)).toContain("Pasó frío: no había un fuego cerca");

    const warm = flat(2);
    warm.sim.tick = 3 * TICKS_PER_SEASON + 10;
    warm.sim.stock.stone = HEARTH_COST;
    warm.s.fuel = 10;
    warm.sim.apply({ type: "hearth", x: warm.cx, y: warm.cy + 1, z: 0 });
    // Que nadie se aleje: reclutados quietos junto al fuego.
    for (let a = 0; a < 2; a++) warm.sim.apply({ type: "draft", agent: a, on: true });
    run(warm.sim, 700);
    const r = reasons(warm.sim);
    expect(r).toContain("Se calentó junto al fuego");
    expect(r).not.toContain("Pasó frío: no había un fuego cerca");
  });

  it("las pieles de cuero abrigan: una por enano", () => {
    const { sim, s } = flat(2);
    sim.tick = 3 * TICKS_PER_SEASON + 10;
    s.hide = 2;
    run(sim, 700);
    expect(reasons(sim)).not.toContain("Pasó frío: no había un fuego cerca");
  });

  it("una hoguera pegada a un huerto puede quemarlo, con la causa en la carta", () => {
    const { sim, m, s, sys, cx, cy } = flat();
    sim.stock.stone = HEARTH_COST + 10;
    s.fuel = 5;
    sim.buildFarm(cx + 6, cy, 0);
    sim.apply({ type: "hearth", x: cx + 5, y: cy, z: 0 });
    expect(sim.log[0]).toContain("las chispas pueden prenderlos");
    sys.wildfire(m.idx(cx + 5, cy, 0));
    expect(m.tiles[m.idx(cx + 6, cy, 0)]).toBe(Tile.Open);
    // Desde las cadenas (src/core/caos, 2026-12-24) el fuego entra a su lista y la carta es "¡Fuego en …!".
    const card = sim.cards.find((c) => c.title.includes("chispas") || c.source === "caos:fuego");
    expect(card?.cause).toContain("pegada");
  });
});

describe("piedra tallada", () => {
  it("se tallan herramientas junto a la hoguera y el minero que la toma excava más rápido hasta gastarla", () => {
    const { sim, m, s, st, cx, cy } = flat(2);
    sim.stock.stone = HEARTH_COST + 4;
    s.fuel = 10;
    sim.apply({ type: "hearth", x: cx + 2, y: cy + 2, z: 0 });
    // Fase 6g: las herramientas son piezas (src/core/elaboracion); sin ninguna, la colonia talla las que pide la reserva.
    const el = elaboracionOf(sim)!;
    el.vaciar();
    expect(s.tools).toBe(0);
    let carving = false;
    for (let t = 0; t < 2000 && el.vivas() === 0; t++) {
      sim.step();
      for (let id = 0; id < st.jobs.high; id++) if (st.jobs.target[id] >= 0 && st.jobs.kind[id] === JOB_CARVE) carving = true;
    }
    expect(carving).toBe(true);
    expect(el.vivas()).toBeGreaterThan(0);
    expect(sim.stock.stone).toBeLessThan(4);
    // Una roca para excavar: el minero toma la herramienta del almacén.
    for (let x = 2; x < 12; x++) m.tiles[m.idx(x, 3, 0)] = Tile.Rock;
    sim.designate(2, 3, 11, 3, 0, Mark.Dig);
    let took = false;
    let dur = 0, max = 0;
    for (let t = 0; t < 1500; t++) {
      sim.step();
      for (let a = 0; a < 2; a++) {
        const k = el.piezaDe(a);
        if (k >= 0 && el.forma[k] === Forma.Pico) {
          took = true;
          dur = el.dur[k];
          max = el.max[k];
        }
      }
    }
    expect(took).toBe(true);
    expect(dur).toBeLessThan(max); // se gasta al trabajar
  });
});

describe("fauna y caza", () => {
  it("la manada inicial pasta lejos del campamento y es determinista", () => {
    const a = new Sim({ w: 64, h: 64, d: 3, seed: 3 });
    registerSystems(a, { events: false });
    const b = new Sim({ w: 64, h: 64, d: 3, seed: 3 });
    registerSystems(b, { events: false });
    const va = stoneAgeView(a)!;
    expect(va.animals.length).toBeGreaterThanOrEqual(3);
    expect(va.animals.every((x) => x.name === "corzuelo")).toBe(true);
    run(a, 2000);
    run(b, 2000);
    expect(stoneAgeView(a)).toEqual(stoneAgeView(b));
  });

  it("un animal marcado se caza: da carne, cuero y hueso", () => {
    const { sim, m, s, cx, cy } = flat(3);
    const k = s.fauna.add(0, m.idx(cx + 8, cy + 6, 0), -FAUNA_GROWN_TICKS);
    sim.apply({ type: "hunt", animal: k, on: true });
    const food0 = sim.stock.food;
    let hunting = false;
    for (let t = 0; t < 4000 && s.fauna.alive(k); t++) {
      sim.step();
      if (sim.agents.job.some((id) => id >= 0 && systemsState(sim)!.jobs.kind[id] === JOB_HUNT)) hunting = true;
    }
    expect(hunting).toBe(true);
    expect(s.fauna.alive(k)).toBe(false);
    expect(s.hide).toBe(1);
    expect(s.bone).toBe(1);
    expect(sim.log.some((l) => l.includes("cazó un corzuelo"))).toBe(true);
    expect(sim.stock.food).toBeGreaterThan(food0 - 3 * 4); // comieron, pero entró la carne
    expect(reasons(sim)).toContain("Volvió de cazar con una presa");
  });

  it("política por especie: 'cuando falta comida' caza solo con hambre", () => {
    const { sim, m, s, st, cx, cy } = flat(3);
    s.fauna.add(0, m.idx(cx + 8, cy + 6, 0), -FAUNA_GROWN_TICKS);
    sim.apply({ type: "hunt_species", species: 0, level: HUNT_WHEN_HUNGRY });
    sim.stock.food = 100;
    run(sim, 50);
    const huntJobs = () => {
      let n = 0;
      for (let id = 0; id < st.jobs.high; id++) if (st.jobs.target[id] >= 0 && st.jobs.kind[id] === JOB_HUNT) n++;
      return n;
    };
    expect(huntJobs()).toBe(0);
    sim.stock.food = 2;
    run(sim, 30);
    expect(huntJobs()).toBe(1);
  });

  it("una fiera ataca a quien está lejos del fuego, hiere y queda marcada para cazar", () => {
    const { sim, m, s, cx, cy } = flat(1);
    sim.tick = 20 * TICKS_PER_DAY;
    sim.apply({ type: "draft", agent: 0, on: true }); // quieto
    const pos = sim.agents.pos[0];
    const k = s.fauna.add(2, pos + 3, -FAUNA_GROWN_TICKS);
    let attacked = false;
    for (let t = 0; t < 2000 && !attacked; t++) {
      sim.step();
      attacked = s.fauna.mark[k] === 2;
    }
    expect(attacked).toBe(true);
    const hurt = eventsOf(sim)!.ctx.injured(sim.agents.nameId[0]);
    expect(hurt || sim.log.some((l) => l.includes("esquivó"))).toBe(true);
    void m;
    void cx;
    void cy;
  });

  it("la luz de una hoguera encendida mantiene lejos a las fieras", () => {
    const { sim, m, s, cx, cy } = flat(1);
    sim.tick = 20 * TICKS_PER_DAY;
    sim.stock.stone = HEARTH_COST;
    s.fuel = 50;
    const hearth = m.idx(cx, cy, 0);
    sim.apply({ type: "hearth", x: cx, y: cy, z: 0 });
    sim.apply({ type: "move", agent: 0, pos: hearth + 1 });
    run(sim, 30);
    const k = s.fauna.add(2, m.idx(cx + HEARTH_RADIUS + 3, cy, 0), -FAUNA_GROWN_TICKS);
    for (let t = 0; t < 1500; t++) {
      sim.step();
      const p = s.fauna.pos[k];
      expect(Math.max(Math.abs(m.xOf(p) - cx), Math.abs(m.yOf(p) - cy))).toBeGreaterThan(HEARTH_RADIUS);
    }
    expect(s.fauna.mark[k]).toBe(0);
  });

  it("los corzuelos se van al llegar el invierno", () => {
    const { sim, m, s, sys, cx, cy } = flat(1);
    for (let c = 0; c < 4; c++) s.fauna.add(0, m.idx(cx + 6 + c, cy, 0), -FAUNA_GROWN_TICKS);
    sim.tick = 3 * TICKS_PER_SEASON;
    sys.lifeFauna();
    expect([...s.fauna.state].filter((v, k) => s.fauna.species[k] === 0 && v === Beast.Leave).length).toBe(4);
    run(sim, 1500);
    expect(s.fauna.countOf(0)).toBe(0);
  });

  it("los corzuelos crían en primavera sin pasar del máximo", () => {
    const { sim, m, s, sys, cx, cy } = flat(1);
    for (let c = 0; c < 3; c++) s.fauna.add(0, m.idx(cx + 6 + c, cy + 4, 0), -FAUNA_GROWN_TICKS);
    for (let p = 0; p < 400; p++) {
      sim.tick = 100 + p; // primavera
      sys.lifeFauna();
    }
    expect(s.fauna.countOf(0)).toBeGreaterThan(3);
    expect(s.fauna.countOf(0)).toBeLessThanOrEqual(SPECIES[0].cap);
  });
});

describe("guardado y repetición", () => {
  it("el bloque 'piedra' va y vuelve igual", () => {
    const { sim, s, cx, cy } = flat(3);
    sim.stock.stone = 20;
    s.fuel = 9;
    s.hide = 2;
    sim.apply({ type: "hearth", x: cx + 2, y: cy + 2, z: 0 });
    s.fauna.add(0, sim.map.idx(3, 3, 0), 0);
    s.fauna.add(2, sim.map.idx(25, 25, 0), 0);
    sim.apply({ type: "hunt_species", species: 2, level: 2 });
    run(sim, 900);
    const buf = saveSim(sim);
    const b = loadSim(buf);
    expect(b.restoreBlobs?.[STONE_BLOB]).toBeDefined();
    registerSystems(b, { events: { director: false, goals: false } });
    expect(new Uint8Array(stoneAgeOf(b)!.serialize(b.agents.count))).toEqual(new Uint8Array(s.serialize(sim.agents.count)));
    expect(stoneAgeView(b)).toEqual(stoneAgeView(sim));
  });

  it("repetir el registro de órdenes (hoguera, caza) reproduce la partida", () => {
    const go = (cmds: { tick: number; cmd: Command }[]) => {
      const sim = new Sim({ w: 48, h: 48, d: 3, seed: 77, colonists: 5 });
      registerSystems(sim);
      sim.stock.stone = 30;
      let k = 0;
      for (let t = 0; t < 8000; t++) {
        while (k < cmds.length && cmds[k].tick === sim.tick) sim.apply(cmds[k++].cmd);
        sim.step();
      }
      return sim;
    };
    const script: { tick: number; cmd: Command }[] = [
      { tick: 5, cmd: { type: "hearth", x: 26, y: 26, z: 0 } },
      { tick: 10, cmd: { type: "hunt_species", species: 0, level: 2 } },
      { tick: 20, cmd: { type: "priority", agent: 0, skill: SKILL_COMBATE, level: 1 } },
      { tick: 3000, cmd: { type: "hunt", animal: 1, on: true } },
      { tick: 4000, cmd: { type: "hearth", x: 26, y: 26, z: 0, remove: true } },
    ];
    const a = go(script);
    const b = go(a.commandLog);
    expect(a.commandLog.length).toBe(script.length);
    expect(stateHash(b)).toBe(stateHash(a));
    expect(b.log).toEqual(a.log);
  }, 60_000);
});
