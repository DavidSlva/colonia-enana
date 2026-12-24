/**
 * REV3-04, REV3-06 y REV3-07: causas de muerte con causa de fondo, hambre escalonada, heridas que se complican y
 * frío extremo. Y REV3-01 (tope de arrebatos por persona) y REV3-10 (escalera de dos niveles).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile, Mark } from "../map";
import { Activity } from "../agents";
import { registerSystems } from "../systems";
import { People, DEATH_CAUSES } from "../people/people";
import { SKILLS } from "../people/api";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "../calendar";
import { eventsOf } from ".";
import { injure } from "./effects";
import { arrebatoPosible, ARREBATO_ENTRE_DIAS } from "./conditions";
import { exposeCold, runWounds, COLD } from "./heridas";
import { gravesOf, graveOf } from "../../client/graves";

const DAY = TICKS_PER_DAY;

function colony(seed = 5, colonists = 8, dureza?: string) {
  const sim = new Sim({ w: 32, h: 32, d: 3, seed, colonists });
  registerSystems(sim, { events: { director: false, goals: false, ...(dureza ? { dureza } : {}) } });
  sim.tick = 30 * DAY; // fuera de la red de seguridad
  sim.stock.food = 500;
  const ev = eventsOf(sim)!;
  ev.ctx.metrics.refresh(true);
  return { sim, ev, people: sim.people as People };
}

const steps = (sim: Sim, n: number) => {
  for (let k = 0; k < n; k++) sim.step();
};

function deathOf(people: People, p: number): string | null {
  return people.deathTick[p] > 0 ? DEATH_CAUSES[people.deathCause[p]] : null;
}

describe("hambre escalonada y con causa de fondo (REV3-06, REV3-04)", () => {
  for (const seed of [3, 42]) {
    it(`semilla ${seed}: 10 enanos sin comida no mueren en el mismo tick; la primera muerte deja ≥ 2 días`, () => {
      const sim = new Sim({ w: 32, h: 32, d: 3, seed, colonists: 10 });
      // Sin nada que recolectar: la superficie despejada y roca abajo.
      const m = sim.map;
      for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
      registerSystems(sim, { events: { director: false, goals: false } });
      sim.stock.food = 0;
      const people = sim.people as People;
      const cards: { text: string; cause?: string }[] = [];
      const add = sim.addCard.bind(sim);
      sim.addCard = (c) => (cards.push(c), add(c));
      steps(sim, 12 * DAY);
      const ticks: number[] = [];
      for (let p = 0; p < 10; p++) if (people.deathTick[p] > 0) ticks.push(people.deathTick[p] - 1);
      expect(ticks.length).toBe(10);
      ticks.sort((a, b) => a - b);
      expect(ticks[9] - ticks[0]).toBeGreaterThanOrEqual(2 * DAY);
      expect(new Set(ticks).size).toBeGreaterThan(3);
      // La carta nombra el día de la última comida y qué faltó.
      const card = cards.find((c) => /murió de hambre/.test(c.text))!;
      expect(card.text).toMatch(/última comida fue el día \d+ de \w+/);
      expect(card.text).toMatch(/huerto/);
      expect(card.cause).toMatch(/^Murió de hambre\. Llevaba \d+ días? sin comer/);
      // La ficha y la crónica la guardan.
      const first = ticks[0];
      const p0 = [...Array(10).keys()].find((p) => people.deathTick[p] - 1 === first)!;
      expect(people.card(p0).death!.why).toMatch(/última comida/);
      // La lápida (y la crónica, que la nombra) dice de qué murió y su causa de fondo.
      const g = graveOf(sim, p0)!;
      expect(g.death.cause).toBe("hambre");
      expect(g.death.why).toMatch(/última comida/);
    });
  }
});

describe("heridas que se complican (REV3-07)", () => {
  it("una herida grave puede dar fiebre (aviso con lo que ayuda) y, sin cuidados, matar con la causa a la vista", () => {
    const { sim, ev, people } = colony(5, 8);
    // Nadie sabe de medicina y no hay hogueras: el peor caso.
    for (let p = 0; p < 8; p++) people.skill[p * SKILLS.length + SKILLS.indexOf("medicina")] = 0;
    for (let p = 0; p < 8; p++) {
      injure(ev.ctx, p, true, "Fue el ataque de un garrón. Andaba lejos de la luz de una hoguera.");
      ev.state.injuries.get(p)!.w = sim.tick + DAY; // se complica (se fuerza para la prueba)
    }
    steps(sim, Math.round(1.2 * DAY));
    const fevers = sim.cards.filter((c) => /tiene fiebre/.test(c.title));
    expect(fevers.length).toBe(8);
    expect(fevers[0].text).toMatch(/puede morir/);
    expect(fevers[0].text).toMatch(/No hay ninguna hoguera encendida y nadie sabe de medicina/);
    expect(people.card(0).reasons.some((r) => r.label === "Tiene fiebre: la herida empeoró")).toBe(true);
    steps(sim, 3 * DAY);
    const dead = [...Array(8).keys()].filter((p) => deathOf(people, p) === "sus heridas");
    // 45 % cada uno: con 8, mueren algunos y otros se salvan.
    expect(dead.length).toBeGreaterThan(0);
    expect(dead.length).toBeLessThan(8);
    const why = people.card(dead[0]).death!.why!;
    expect(why).toMatch(/garrón/);
    // E3: con la enfermería, la misma frase que la herida de muerte (qué la hirió; qué pasó; quién la atendió o que
    // nadie; qué faltó; la hoguera).
    expect(why).toMatch(/la herida se le infectó y la fiebre no cedió; .*no había una hoguera encendida\./);
    expect(why).toMatch(/nadie la atendió|la atendió/);
    const alive = [...Array(8).keys()].filter((p) => !dead.includes(p));
    for (const p of alive) expect(ev.state.injuries.get(p)?.f).toBeUndefined();
  });

  it("dentro de la red de seguridad y en Refugio, una herida grave no se complica", () => {
    const { sim, ev } = colony(5, 4);
    sim.tick = 2 * DAY;
    for (let k = 0; k < 40; k++) injure(ev.ctx, 0, true);
    expect(ev.state.injuries.get(0)!.g).toBe(0);
    const r = colony(6, 4, "refugio");
    for (let k = 0; k < 40; k++) injure(r.ev.ctx, 1, true);
    expect(r.ev.state.injuries.get(1)!.w).toBeUndefined();
  });

  it("una segunda herida grave antes de sanar siempre se complica", () => {
    const { ev } = colony(7, 4);
    injure(ev.ctx, 2, true);
    const w0 = ev.state.injuries.get(2)!.w;
    if (w0 === undefined) {
      injure(ev.ctx, 2, true);
      expect(ev.state.injuries.get(2)!.w).toBeDefined();
    }
    expect(ev.state.injuries.get(2)!.g).toBe(1);
  });

  it("el frío extremo solo mata a un anciano a la intemperie, con aviso un día antes", () => {
    const { sim, ev, people } = colony(5, 4);
    sim.tick = 3 * TICKS_PER_SEASON + 2 * DAY; // invierno del año 1
    ev.ctx.metrics.refresh(true);
    people.age0[0] = 90; // anciano
    people.age0[1] = 40;
    const agent = (p: number) => ev.ctx.agentOf(p);
    for (let k = 1; k <= COLD.muerte; k++) {
      sim.tick += 600;
      exposeCold(ev.ctx, 0, agent(0), true, 600);
      exposeCold(ev.ctx, 1, agent(1), true, 600);
      if (k === COLD.aviso) expect(sim.cards.some((c) => /se está helando/.test(c.title) && c.personId === 0)).toBe(true);
    }
    expect(deathOf(people, 0)).toBe("frío");
    expect(people.card(0).death!.why).toMatch(/intemperie/);
    expect(deathOf(people, 1)).toBeNull();
    // Bajar a la roca (o el fuego) borra el frío juntado.
    exposeCold(ev.ctx, 2, agent(2), true, 600);
    exposeCold(ev.ctx, 2, agent(2), false, 600);
    expect(ev.state.cold.has(2)).toBe(false);
    runWounds(ev.ctx); // sin heridas: no hace nada
  });
});

describe("registro de difuntos (REV3-03)", () => {
  it("los muertos enterrados siguen en el registro, con su lápida y su línea en la crónica", () => {
    const { sim, people } = colony(5, 6);
    const ev = eventsOf(sim)!;
    people.age0[3] = 140;
    sim.agents.hunger.fill(0);
    steps(sim, 2 * DAY);
    expect(deathOf(people, 3)).toBe("vejez");
    // Se entierra: el cuerpo deja de estar en el mapa, pero el registro sigue.
    const a = ev.ctx.agentOf(3);
    expect(a === -1 || sim.agents.activity[a] === Activity.Dead).toBe(true);
    const g = gravesOf(sim).find((x) => x.person === 3)!;
    expect(g.cause).toBe("vejez");
    const lap = graveOf(sim, 3)!;
    expect(lap.death.why).toMatch(/Vivió \d+ años/);
    expect(lap.death.cause).toBe("vejez");
  });
});

describe("arrebatos por persona y escaleras (REV3-01, REV3-10)", () => {
  it("quien perdió 2 obras no vuelve a tener arrebatos; tras una, espera 2 años; tras su obra, nunca más", () => {
    const { sim, ev } = colony(5, 4);
    const ctx = ev.ctx;
    expect(arrebatoPosible(ctx, 0)).toBe(true);
    ev.state.lostWorks.push({ p: 0, t: sim.tick });
    expect(arrebatoPosible(ctx, 0)).toBe(false);
    sim.tick += ARREBATO_ENTRE_DIAS * DAY;
    expect(arrebatoPosible(ctx, 0)).toBe(true);
    ev.state.lostWorks.push({ p: 0, t: sim.tick - ARREBATO_ENTRE_DIAS * DAY * 2 });
    expect(arrebatoPosible(ctx, 0)).toBe(false);
    ev.state.artifacts.push({ p: 1, t: sim.tick });
    expect(arrebatoPosible(ctx, 1)).toBe(false);
  });

  it("una escalera marcada en la superficie marca también la de abajo; una que sigue a otra, no", () => {
    const sim = new Sim({ w: 16, h: 16, d: 4, seed: 1, colonists: 1 });
    const m = sim.map;
    for (let z = 1; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = Tile.Rock;
    m.tiles[m.idx(5, 5, 0)] = Tile.Open;
    sim.designate(5, 5, 5, 5, 0, Mark.Stair);
    expect(m.marks[m.idx(5, 5, 0)]).toBe(Mark.Stair);
    expect(m.marks[m.idx(5, 5, 1)]).toBe(Mark.Stair);
    sim.designate(5, 5, 5, 5, 1, Mark.Stair); // continúa la de arriba: no baja otro nivel solo
    expect(m.marks[m.idx(5, 5, 2)]).toBe(Mark.None);
  });
});
