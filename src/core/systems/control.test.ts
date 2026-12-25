import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile, Mark } from "../map";
import { Activity } from "../agents";
import type { PeopleAPI, PersonCard } from "../people/api";
import {
  registerSystems,
  systemsState,
  prioritiesOf,
  isDrafted,
  currentTaskLabel,
  serializeSystems,
  restoreSystems,
  SKILL_MINERIA,
} from "./index";

/** Módulo de personas mínimo para las pruebas. */
class StubPeople implements PeopleAPI {
  speed = 100;
  levels = new Map<number, number[]>();
  breaks = new Set<number>();
  thoughts: [number, string][] = [];
  xp: [number, number, number][] = [];
  create(): void {}
  skillLevel(id: number, skill: number): number {
    return this.levels.get(id)?.[skill] ?? 0;
  }
  addXp(id: number, skill: number, xp: number): void {
    this.xp.push([id, skill, xp]);
  }
  workSpeed(): number {
    return this.speed;
  }
  inBreak(id: number): boolean {
    return this.breaks.has(id);
  }
  addThought(id: number, thought: string): void {
    this.thoughts.push([id, thought]);
  }
  mood(): number {
    return 0;
  }
  card(id: number): PersonCard {
    return { breakState: this.breaks.has(id) ? "Rabieta" : null } as PersonCard;
  }
}

function smallSim(colonists = 1, people?: StubPeople) {
  const sim = new Sim({ w: 32, h: 32, d: 3, seed: 1, colonists });
  sim.stock.stone = 0;
  const m = sim.map;
  for (let z = 0; z < m.d; z++)
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  if (people) sim.people = people;
  const pf = registerSystems(sim, { installPeople: false });
  const st = systemsState(sim)!;
  return { sim, m, pf, st, cx: m.w >> 1, cy: m.h >> 1 };
}

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};

describe("prioridades", () => {
  it("por defecto todo en 3; con personas, los mejores oficios en 2", () => {
    const { sim } = smallSim(1);
    expect(prioritiesOf(sim, 0).every((p) => p === 3)).toBe(true);
    const people = new StubPeople();
    people.levels.set(0, [8, 2, 9, 0, 0, 0, 0, 0]);
    const b = smallSim(1, people);
    b.sim.step();
    // La pesca (al final) va con la agricultura y no compite por los mejores oficios (decisión "La pesca por su cuenta").
    expect(prioritiesOf(b.sim, 0)).toEqual([2, 3, 2, 3, 3, 3, 3, 3, 3]);
  });

  it("con minería desactivada no excava; al activarla, sí", () => {
    const { sim, m, cx, cy } = smallSim(1);
    const i = m.idx(cx + 4, cy, 0);
    m.tiles[i] = Tile.Rock;
    sim.apply({ type: "priority", agent: 0, skill: SKILL_MINERIA, level: 0 });
    expect(prioritiesOf(sim, 0)[SKILL_MINERIA]).toBe(0);
    sim.designate(cx + 4, cy, cx + 4, cy, 0, Mark.Dig);
    run(sim, 400);
    expect(m.tiles[i]).toBe(Tile.Rock);
    expect(sim.agents.job[0]).toBe(-1);
    sim.apply({ type: "priority", agent: 0, skill: SKILL_MINERIA, level: 1 });
    run(sim, 400);
    expect(m.tiles[i]).toBe(Tile.Open);
  });

  it("desactivar el oficio suelta el trabajo en curso", () => {
    const { sim, m, st, cx, cy } = smallSim(1);
    m.tiles[m.idx(cx + 10, cy, 0)] = Tile.Rock;
    sim.designate(cx + 10, cy, cx + 10, cy, 0, Mark.Dig);
    let t = 0;
    while (sim.agents.job[0] < 0 && t++ < 100) sim.step();
    const id = sim.agents.job[0];
    expect(id).toBeGreaterThanOrEqual(0);
    sim.apply({ type: "priority", agent: 0, skill: SKILL_MINERIA, level: 0 });
    expect(sim.agents.job[0]).toBe(-1);
    expect(st.jobs.claim[id]).toBe(-1);
  });
});

describe("órdenes directas", () => {
  it("la orden quita el trabajo a otro colono y el ordenado va a hacerlo", () => {
    const { sim, m, st, cx, cy } = smallSim(2);
    const i = m.idx(cx + 8, cy, 0);
    m.tiles[i] = Tile.Rock;
    sim.designate(cx + 8, cy, cx + 8, cy, 0, Mark.Dig);
    let t = 0;
    while (st.jobs.jobAt[i] < 0 || st.jobs.claim[st.jobs.jobAt[i]] < 0) if (t++ > 100) break; else sim.step();
    const id = st.jobs.jobAt[i];
    const first = st.jobs.claim[id];
    expect(first).toBeGreaterThanOrEqual(0);
    const other = 1 - first;
    sim.apply({ type: "order", agent: other, pos: i });
    expect(st.jobs.claim[id]).toBe(other);
    expect(sim.agents.job[other]).toBe(id);
    expect(sim.agents.job[first]).toBe(-1);
    expect(currentTaskLabel(sim, other)).toMatch(/Caminando hacia la roca|Excavando (roca|esquisto|pizarra|mármol veteado|gneis|cuarcita)/);
    // Durante el trabajo nadie se lo vuelve a quitar; lo termina el ordenado.
    let worker = -1;
    for (let k = 0; k < 400 && m.tiles[i] === Tile.Rock; k++) {
      sim.step();
      if (sim.agents.activity[other] === Activity.Working) worker = other;
      expect(sim.agents.job[first] === id).toBe(false);
    }
    expect(m.tiles[i]).toBe(Tile.Open);
    expect(worker).toBe(other);
  });

  it("una casilla marcada que todavía no es trabajo también sirve; sin trabajo, avisa", () => {
    const { sim, m, st, cx, cy } = smallSim(1);
    const i = m.idx(cx + 3, cy, 0);
    m.tiles[i] = Tile.Rock;
    m.marks[i] = Mark.Dig; // sin barrido todavía
    sim.apply({ type: "order", agent: 0, pos: i });
    expect(st.jobs.jobAt[i]).toBeGreaterThanOrEqual(0);
    expect(sim.agents.job[0]).toBe(st.jobs.jobAt[i]);
    sim.apply({ type: "order", agent: 0, pos: m.idx(2, 2, 0) });
    expect(sim.log[0]).toContain("No hay trabajo");
    expect(sim.agents.job[0]).toBe(st.jobs.jobAt[i]);
  });
});

describe("reclutar", () => {
  it("un reclutado ignora los trabajos, no deambula y obedece 'move'", () => {
    const { sim, m, cx, cy } = smallSim(1);
    const i = m.idx(cx + 3, cy, 0);
    m.tiles[i] = Tile.Rock;
    sim.designate(cx + 3, cy, cx + 3, cy, 0, Mark.Dig);
    sim.apply({ type: "draft", agent: 0, on: true });
    expect(isDrafted(sim, 0)).toBe(true);
    expect(currentTaskLabel(sim, 0)).toBe("Reclutado");
    const start = sim.agents.pos[0];
    run(sim, 300);
    expect(m.tiles[i]).toBe(Tile.Rock);
    expect(sim.agents.job[0]).toBe(-1);
    expect(sim.agents.pos[0]).toBe(start);
    const dest = m.idx(cx - 6, cy + 5, 0);
    sim.apply({ type: "move", agent: 0, pos: dest });
    run(sim, 40);
    expect(sim.agents.pos[0]).toBe(dest);
    run(sim, 100);
    expect(sim.agents.pos[0]).toBe(dest);
    expect(m.tiles[i]).toBe(Tile.Rock);
    // Al liberarlo vuelve a trabajar.
    sim.apply({ type: "draft", agent: 0, on: false });
    run(sim, 400);
    expect(m.tiles[i]).toBe(Tile.Open);
  });

  it("reclutar corta el trabajo en curso y un reclutado solo come con hambre crítica", () => {
    const { sim, m, cx, cy } = smallSim(1);
    m.tiles[m.idx(cx + 10, cy, 0)] = Tile.Rock;
    sim.designate(cx + 10, cy, cx + 10, cy, 0, Mark.Dig);
    let t = 0;
    while (sim.agents.job[0] < 0 && t++ < 100) sim.step();
    expect(sim.agents.job[0]).toBeGreaterThanOrEqual(0);
    sim.apply({ type: "draft", agent: 0, on: true });
    expect(sim.agents.job[0]).toBe(-1);
    sim.agents.hunger[0] = 150;
    const food = sim.stock.food;
    run(sim, 30);
    expect(sim.stock.food).toBe(food);
    sim.agents.hunger[0] = 210;
    run(sim, 30);
    expect(sim.stock.food).toBe(food - 1);
  });

  it("se guardan y restauran prioridades y reclutados", () => {
    const a = smallSim(3);
    a.sim.apply({ type: "priority", agent: 1, skill: SKILL_MINERIA, level: 4 });
    a.sim.apply({ type: "priority", agent: 2, skill: 5, level: 0 });
    a.sim.apply({ type: "draft", agent: 2, on: true });
    const buf = serializeSystems(a.sim);
    const b = smallSim(3);
    restoreSystems(b.sim, buf);
    for (let k = 0; k < 3; k++) {
      expect(prioritiesOf(b.sim, k)).toEqual(prioritiesOf(a.sim, k));
      expect(isDrafted(b.sim, k)).toBe(isDrafted(a.sim, k));
    }
    b.sim.step(); // la sincronización no pisa lo restaurado
    expect(prioritiesOf(b.sim, 1)[SKILL_MINERIA]).toBe(4);
    expect(isDrafted(b.sim, 2)).toBe(true);
  });
});

describe("personas", () => {
  it("en crisis no toma trabajos y suelta el que tenía", () => {
    const people = new StubPeople();
    const { sim, m, cx, cy } = smallSim(1, people);
    const i = m.idx(cx + 10, cy, 0);
    m.tiles[i] = Tile.Rock;
    sim.designate(cx + 10, cy, cx + 10, cy, 0, Mark.Dig);
    let t = 0;
    while (sim.agents.job[0] < 0 && t++ < 100) sim.step();
    expect(sim.agents.job[0]).toBeGreaterThanOrEqual(0);
    people.breaks.add(sim.agents.nameId[0]);
    run(sim, 20);
    expect(sim.agents.job[0]).toBe(-1);
    expect(currentTaskLabel(sim, 0)).toBe("En crisis: Rabieta");
    run(sim, 400);
    expect(m.tiles[i]).toBe(Tile.Rock);
    sim.apply({ type: "order", agent: 0, pos: i });
    expect(sim.agents.job[0]).toBe(-1);
    people.breaks.clear();
    run(sim, 600);
    expect(m.tiles[i]).toBe(Tile.Open);
  });

  it("la velocidad de trabajo cambia el tiempo de excavación; da experiencia y pensamientos", () => {
    const timeAt = (speed: number) => {
      const people = new StubPeople();
      people.speed = speed;
      const { sim, m, cx, cy } = smallSim(1, people);
      const i = m.idx(cx + 1, cy, 0);
      m.tiles[i] = Tile.Ore;
      sim.designate(cx + 1, cy, cx + 1, cy, 0, Mark.Dig);
      let t = 0;
      for (; t < 1000 && m.tiles[i] === Tile.Ore; t++) sim.step();
      return { t, people };
    };
    const normal = timeAt(100);
    const fast = timeAt(200);
    const slow = timeAt(50);
    expect(fast.t).toBeLessThan(normal.t - 20);
    expect(slow.t).toBeGreaterThan(normal.t + 40);
    expect(normal.people.xp.length).toBeGreaterThan(0);
    expect(normal.people.xp.every(([, s]) => s === SKILL_MINERIA)).toBe(true);
    const th = normal.people.thoughts.map(([, x]) => x);
    expect(th).toContain("excavo_mineral");
    expect(th).toContain("termino_trabajo");
  });

  it("pensamientos de comer, pasar hambre y dormir", () => {
    const people = new StubPeople();
    const { sim } = smallSim(1, people);
    sim.agents.hunger[0] = 119;
    run(sim, 20);
    expect(people.thoughts.map(([, x]) => x)).toContain("comio_bien");
    sim.stock.food = 0;
    sim.agents.hunger[0] = 119;
    run(sim, 20);
    expect(people.thoughts.map(([, x]) => x)).toContain("sin_comida");
    sim.agents.fatigue[0] = 200;
    run(sim, 700);
    expect(people.thoughts.map(([, x]) => x)).toContain("durmio_en_el_suelo");
  });

  it("sin módulo de personas (null) todo funciona", () => {
    const { sim } = smallSim(1);
    expect(sim.people).toBeNull();
    expect(currentTaskLabel(sim, 0)).toBe("Sin hacer nada");
    run(sim, 50);
  });
});
