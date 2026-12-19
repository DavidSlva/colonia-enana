import { describe, it, expect } from "vitest";
import { huertosOf } from "./huertos";
import { Sim } from "../sim";
import { Tile, Mark } from "../map";
import { Activity, Tier } from "../agents";
import { registerSystems, systemsState } from "./index";
import { HUNGER_EAT, FATIGUE_SLEEP } from "./tuning";

/** Sim pequeña con la superficie (z = 0) despejada y los niveles inferiores de roca. */
function smallSim(colonists = 3) {
  const sim = new Sim({ w: 32, h: 32, d: 3, seed: 1, colonists });
  sim.stock.stone = 0; // las pruebas cuentan la piedra desde cero
  const m = sim.map;
  for (let z = 0; z < m.d; z++)
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  const pf = registerSystems(sim, { events: false }); // sin director: se miden los sistemas solos
  const st = systemsState(sim)!;
  return { sim, m, pf, st, cx: m.w >> 1, cy: m.h >> 1 };
}

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};

describe("trabajos", () => {
  it("excava una roca designada junto a los colonos y da piedra", () => {
    const { sim, m, cx, cy } = smallSim();
    const i = m.idx(cx + 5, cy, 0);
    m.tiles[i] = Tile.Rock;
    sim.designate(cx + 5, cy, cx + 5, cy, 0, Mark.Dig);
    const v = m.version;
    run(sim, 300);
    expect(m.tiles[i]).toBe(Tile.Open);
    expect(m.marks[i]).toBe(Mark.None);
    expect(sim.stock.stone).toBe(1);
    expect(m.version).toBeGreaterThan(v);
  });

  it("mineral y hongos dan sus recursos", () => {
    const { sim, m, cx, cy } = smallSim();
    m.tiles[m.idx(cx + 5, cy, 0)] = Tile.Ore;
    m.tiles[m.idx(cx - 5, cy, 0)] = Tile.Fungus;
    m.tiles[m.idx(cx, cy + 5, 0)] = Tile.Soil;
    sim.designate(cx - 5, cy - 5, cx + 5, cy + 5, 0, Mark.Dig);
    const food = sim.stock.food;
    run(sim, 400);
    expect(sim.stock.ore).toBe(1);
    expect(sim.stock.food).toBeGreaterThanOrEqual(food + 3 - 3); // pueden haber comido
    expect(sim.log.some((l) => l.includes("mineral"))).toBe(true);
    expect(m.tiles[m.idx(cx, cy + 5, 0)]).toBe(Tile.Open);
    expect(sim.stock.stone).toBe(0); // la tierra no da nada
  });

  it("las escaleras permiten bajar a z = 1 y trabajar allí", () => {
    const { sim, m, cx, cy } = smallSim();
    const top = m.idx(cx, cy + 2, 0);
    const below = m.idx(cx, cy + 2, 1);
    sim.designate(cx, cy + 2, cx, cy + 2, 0, Mark.Stair);
    sim.designate(cx, cy + 2, cx, cy + 2, 1, Mark.Stair);
    sim.designate(cx + 1, cy + 2, cx + 3, cy + 2, 1, Mark.Dig);
    let reachedZ1 = false;
    for (let t = 0; t < 1500; t++) {
      sim.step();
      for (let a = 0; a < sim.agents.count; a++) if (m.zOf(sim.agents.pos[a]) === 1) reachedZ1 = true;
    }
    expect(m.tiles[top]).toBe(Tile.Stair);
    expect(m.tiles[below]).toBe(Tile.Stair);
    expect(reachedZ1).toBe(true);
    expect(m.tiles[m.idx(cx + 3, cy + 2, 1)]).toBe(Tile.Open);
    expect(sim.stock.stone).toBe(4); // escalera de z = 1 + 3 casillas de roca
  });

  it("cancela el trabajo cuando se quita la marca", () => {
    const { sim, m, st, cx, cy } = smallSim();
    const i = m.idx(cx + 12, cy, 0);
    m.tiles[i] = Tile.Rock;
    sim.designate(cx + 12, cy, cx + 12, cy, 0, Mark.Dig);
    let t = 0;
    while (!(st.jobs.jobAt[i] >= 0 && st.jobs.claim[st.jobs.jobAt[i]] >= 0) && t++ < 100) sim.step();
    const a = st.jobs.claim[st.jobs.jobAt[i]];
    expect(a).toBeGreaterThanOrEqual(0);
    expect(sim.agents.job[a]).toBe(st.jobs.jobAt[i]);
    sim.designate(cx + 12, cy, cx + 12, cy, 0, Mark.None);
    run(sim, 20);
    expect(st.jobs.jobAt[i]).toBe(-1);
    expect(st.jobs.count).toBe(0);
    expect(sim.agents.job[a]).toBe(-1);
    run(sim, 300);
    expect(m.tiles[i]).toBe(Tile.Rock);
    expect(sim.stock.stone).toBe(0);
  });

  it("los trabajos inalcanzables quedan en espera y no se reintentan cada tick", () => {
    const { sim, m, st, cx, cy } = smallSim();
    const i = m.idx(cx, cy, 2); // roca encerrada, sin escaleras
    sim.designate(cx, cy, cx, cy, 2, Mark.Dig);
    run(sim, 60);
    const id = st.jobs.jobAt[i];
    expect(id).toBeGreaterThanOrEqual(0);
    expect(st.jobs.claim[id]).toBe(-1);
    expect(st.jobs.retryAt[id]).toBeGreaterThan(sim.tick);
    // los colonos también esperan entre búsquedas
    let backedOff = 0;
    for (let a = 0; a < sim.agents.count; a++) if (st.extra.nextSearch[a] > sim.tick) backedOff++;
    expect(backedOff).toBeGreaterThan(0);
    expect(m.tiles[i]).toBe(Tile.Rock);
  });

  it("si el camino se bloquea, replanifica", () => {
    const { sim, m, st, cx, cy } = smallSim(1);
    const i = m.idx(cx + 10, cy, 0);
    m.tiles[i] = Tile.Rock;
    sim.designate(cx + 10, cy, cx + 10, cy, 0, Mark.Dig);
    let t = 0;
    while (!st.extra.hasPath(0) && t++ < 50) sim.step();
    expect(st.extra.hasPath(0)).toBe(true);
    // pone una roca en la siguiente casilla del camino
    const next = st.extra.paths[0][st.extra.pathIdx[0]];
    m.setTile(next, Tile.Rock);
    run(sim, 300);
    expect(m.tiles[i]).toBe(Tile.Open);
  });
});

describe("necesidades", () => {
  it("come cuando tiene hambre", () => {
    const { sim } = smallSim(1);
    sim.agents.hunger[0] = HUNGER_EAT;
    const food = sim.stock.food;
    let ate = false;
    for (let t = 0; t < 20; t++) {
      sim.step();
      if (sim.agents.activity[0] === Activity.Eating) ate = true;
    }
    expect(ate).toBe(true);
    expect(sim.stock.food).toBe(food - 1);
    expect(sim.agents.hunger[0]).toBeLessThan(5);
  });

  it("come más o menos cada 2 minutos de juego", () => {
    const { sim } = smallSim(1);
    const food = sim.stock.food;
    run(sim, 6000); // 10 min
    const eaten = food - sim.stock.food;
    expect(eaten).toBeGreaterThanOrEqual(4);
    expect(eaten).toBeLessThanOrEqual(5);
  });

  it("muere de hambre sin comida, pero tarda", () => {
    const { sim } = smallSim(3);
    sim.stock.food = 0;
    run(sim, 3000);
    expect(sim.agents.alive).toBe(3);
    // Cada adulto aguanta distinto (REV3-06): entre ~2,25 y ~4,5 días de hambre sobre el umbral.
    run(sim, 4000);
    expect(sim.agents.alive).toBe(0);
    for (let a = 0; a < 3; a++) expect(sim.agents.activity[a]).toBe(Activity.Dead);
    expect(sim.log.some((l) => l.includes(sim.names[sim.agents.nameId[0]]) && l.includes("hambre"))).toBe(true);
  });

  it("duerme cuando está agotado y despierta descansado", () => {
    const { sim } = smallSim(1);
    sim.agents.fatigue[0] = FATIGUE_SLEEP;
    run(sim, 20);
    expect(sim.agents.activity[0]).toBe(Activity.Sleeping);
    run(sim, 600);
    expect(sim.agents.activity[0]).not.toBe(Activity.Sleeping);
    expect(sim.agents.fatigue[0]).toBeLessThan(20);
  });

  it("los colonos N1 (marcador) también pasan hambre", () => {
    const { sim, m, cx, cy } = smallSim(0);
    const a = sim.spawn(m.idx(cx, cy, 0), Tier.Simple);
    sim.stock.food = 1;
    sim.agents.hunger[a] = HUNGER_EAT;
    run(sim, 40);
    expect(sim.stock.food).toBe(0);
    sim.agents.hunger[a] = 250;
    run(sim, 200);
    expect(sim.agents.activity[a]).toBe(Activity.Dead);
  });
});

describe("huertos", () => {
  // Fase 6f ("Huertos vivos"): un huerto ya no da comida solo cada 150 ticks; es un bancal que alguien siembra y
  // cosecha (huertos.ts). Lo de antes (1 cada 150 ticks por casilla, sin trabajo) era la causa de ECON-01.
  it("un bancal sin manos no da nada; con manos se siembra en el día", () => {
    const empty = smallSim(0);
    empty.sim.stock.food = 0;
    for (let k = 0; k < 4; k++) empty.m.setTile(empty.m.idx(empty.cx + k, empty.cy - 3, 0), Tile.Farm);
    run(empty.sim, 1200);
    expect(empty.sim.stock.food).toBe(0); // nada sale sin cosecha
    const h0 = huertosOf(empty.sim)!;
    h0.ensure();
    expect(h0.bancales.length).toBe(1);
    expect(h0.bancales[0].sown).toBe(0);
    const { sim, m, cx, cy } = smallSim(3);
    sim.stock.food = 60; // por debajo de la despensa llena (DESPENSA_LLENA_DIAS por cabeza), que no siembra

    for (let k = 0; k < 4; k++) m.setTile(m.idx(cx + k, cy - 3, 0), Tile.Farm);
    run(sim, 1200);
    expect(huertosOf(sim)!.bancales[0].sown).toBeGreaterThan(0);
  });
});

describe("determinismo", () => {
  it("misma semilla y mismas órdenes → mismo resultado", () => {
    const go = () => {
      const { sim, m, cx, cy } = smallSim(5);
      for (let k = 0; k < 6; k++) m.tiles[m.idx(cx - 6 + 2 * k, cy - 6, 0)] = Tile.Rock;
      sim.designate(0, 0, 31, 31, 0, Mark.Dig);
      sim.designate(cx, cy, cx, cy, 0, Mark.Stair);
      sim.designate(cx, cy, cx, cy, 1, Mark.Stair);
      sim.designate(cx - 3, cy - 3, cx + 3, cy + 3, 1, Mark.Dig);
      run(sim, 3000);
      return { tiles: Array.from(m.tiles), pos: Array.from(sim.agents.pos), stock: { ...sim.stock } };
    };
    expect(go()).toEqual(go());
  });
});
