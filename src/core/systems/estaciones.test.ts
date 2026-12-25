/**
 * Economía de las estaciones (decisión "Economía de las estaciones" en docs/decisiones.md): rebrote de hongos
 * silvestres, invierno sin recolección en la superficie, huertos de superficie a media marcha en invierno,
 * acopio parcial en verano y otoño, y la carta "Se acerca el invierno". También el hecho "birth" (Sim.emit).
 */
import { describe, it, expect } from "vitest";
import { Sim, type SimEvent } from "../sim";
import { Tile } from "../map";
import { registerSystems, systemsState, winterOutlookOf, tuning, JOB_FORAGE } from "./index";
import { installPeople } from "../people";
import { TICKS_PER_DAY, TICKS_PER_SEASON, dateOf } from "../calendar";
import { wildRegrow, wildCap } from "./forage";
import { huertosOf } from "./huertos";
import { climateOf } from "./clima";

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};
const surfaceFungus = (sim: Sim) => {
  let n = 0;
  for (let i = 0; i < sim.map.w * sim.map.h; i++) if (sim.map.tiles[i] === Tile.Fungus) n++;
  return n;
};

/** La colonia del problema medido: 64×64×4, 10 colonos, sin director. Anota cartas y muertes con su fecha. */
function colony(seed: number, days: number, farm: boolean) {
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10 });
  registerSystems(sim, { events: false });
  // Fase 6f: un bancal de la superficie da ~0,16 por casilla y día (la mitad que bajo tierra) y cada boca pide unas 3
  // casillas bajo tierra: el huerto que alimenta a 10 en la ladera es de ~96 casillas, con su piedra (antes, 48
  // casillas sin trabajo daban 384 por día).
  if (farm) {
    sim.stock.stone = 200;
    sim.apply({ type: "farm", x0: 20, y0: 24, x1: 43, y1: 27, z: 0 });
  }
  const cards: { title: string; gravity?: string; text: string; cause?: string; tick: number }[] = [];
  const deaths: number[] = [];
  /** La comida al terminar cada día (índice: días enteros corridos). */
  const foodByDay: number[] = [];
  let atWinter = -1;
  for (let t = 0; t < days * TICKS_PER_DAY; t++) {
    const id0 = sim.nextCardId;
    sim.step();
    for (const c of sim.cards) if (c.id >= id0) cards.push({ title: c.title, gravity: c.gravity, text: c.text, cause: c.cause, tick: c.tick });
    for (const e of sim.events) if (e.type === "death") deaths.push(sim.tick);
    sim.events.length = 0;
    if (sim.tick === 3 * TICKS_PER_SEASON) atWinter = sim.stock.food;
    if (sim.tick % TICKS_PER_DAY === 0) foodByDay[sim.tick / TICKS_PER_DAY] = sim.stock.food;
    if (sim.agents.alive === 0) break;
  }
  return { sim, cards, deaths, atWinter, foodByDay };
}

describe("estaciones: sin órdenes se sufre, pero con aviso", () => {
  for (const seed of [11, 2026]) {
    it(`semilla ${seed}: carta roja a fines del verano con la cuenta, recordatorio en otoño; el hambre llega recién en invierno`, () => {
      const { cards, deaths, atWinter } = colony(seed, 60, false);
      const warn = cards.find((c) => c.title === "Se acerca el invierno");
      expect(warn).toBeDefined();
      expect(warn!.gravity).toBe("amenaza"); // la pausa automática la abre
      const d = dateOf(warn!.tick);
      expect(d.season).toBe(1);
      expect(d.day).toBe(tuning.WINTER_WARN_SUMMER_DAY);
      expect(warn!.text).toMatch(/Faltan \d+ días para el invierno/);
      expect(warn!.text).toMatch(/alcanzará para \d+ días? de los 15/);
      expect(warn!.text).toContain("huerto");
      expect(warn!.text).toContain("cazar");
      expect(warn!.text).toContain("cocinar");
      expect(warn!.cause).toMatch(/hacen falta/);
      expect(cards.some((c) => c.title === "El invierno está cerca" && dateOf(c.tick).season === 2)).toBe(true);
      // Nadie muere antes del invierno, y la primera muerte llega al menos 30 días después del aviso.
      for (const t of deaths) expect(dateOf(t).season).toBe(3);
      if (deaths.length) expect(deaths[0] - warn!.tick).toBeGreaterThan(30 * TICKS_PER_DAY);
      // El acopio funcionó: entró al invierno con más de 5 días de comida (antes, 0 en otoño).
      expect(atWinter).toBeGreaterThan(5 * 10);
      expect(atWinter).toBeLessThan(15 * 10); // pero no alcanza para los 15 días
    }, 60_000);
  }

  it("con un huerto (lo que alcanza la piedra) no hay aviso y nadie muere en un año", () => {
    for (const seed of [2026, 11, 7, 42]) {
      const { sim, cards, foodByDay } = colony(seed, 60, true);
      expect(sim.agents.alive).toBe(10);
      expect(cards.some((c) => c.title === "Se acerca el invierno" || c.title === "El invierno está cerca")).toBe(false);
      expect(winterOutlookOf(sim)!.enough).toBe(true);
      // Un huerto deja holgura: más de 18 días de comida para los 10 hacia el día 60 (fase 6f: 431–483). Si baja de ahí,
      // algo gasta comida sin que se vea (como el descanso extra de la 6a: ver "Cierre de la fase 6a" en decisiones.md).
      // Se mide lo más alto entre los días 58 y 62, ambos incluidos (David, 2026-12-25: la gran cosecha puede caer un día
      // antes o después del 60; ver "Autonomía, tramo 1" en decisiones.md).
      for (let d = 61; d <= 62; d++) {
        run(sim, TICKS_PER_DAY);
        foodByDay[d] = sim.stock.food;
      }
      expect(Math.max(...foodByDay.slice(58, 63)), `semilla ${seed}`).toBeGreaterThan(180);
    }
  }, 120_000);
});

describe("estaciones: hongos silvestres y huertos", () => {
  /** Ladera abierta con unas matas; colonos lejos de ellas. */
  function meadow() {
    const sim = new Sim({ w: 32, h: 32, d: 2, seed: 4, colonists: 1 });
    const m = sim.map;
    for (let i = 0; i < m.size; i++) m.tiles[i] = m.zOf(i) === 0 ? Tile.Open : Tile.Rock;
    for (const [x, y] of [[8, 8], [20, 20], [8, 22]]) m.tiles[m.idx(x, y, 0)] = Tile.Fungus;
    m.version++;
    registerSystems(sim, { events: false });
    sim.stock.food = 1000; // que nadie recolecte
    return sim;
  }

  it("rebrotan en primavera y verano cerca de las matas, hasta el tope; en invierno no; sin matas, nunca", () => {
    const sim = meadow();
    run(sim, 10 * TICKS_PER_DAY);
    const spring = surfaceFungus(sim);
    expect(spring).toBeGreaterThan(3);
    expect(spring).toBeLessThanOrEqual(wildCap(sim));
    run(sim, 2 * TICKS_PER_SEASON);
    expect(surfaceFungus(sim)).toBe(wildCap(sim));
    // Invierno: nada brota aunque se coseche.
    sim.tick = 3 * TICKS_PER_SEASON + 5;
    for (let i = 0; i < 32 * 32; i++) if (sim.map.tiles[i] === Tile.Fungus && i % 2 === 0) sim.map.setTile(i, Tile.Open);
    const before = surfaceFungus(sim);
    expect(wildRegrow(sim)).toBe(0);
    expect(surfaceFungus(sim)).toBe(before);
    // Una ladera pelada no se repuebla sola.
    sim.tick = 5;
    for (let i = 0; i < 32 * 32; i++) if (sim.map.tiles[i] === Tile.Fungus) sim.map.setTile(i, Tile.Open);
    expect(wildRegrow(sim)).toBe(0);
  });

  it("nunca brota pegado a una hoguera ni encierra a nadie (sus 8 vecinos quedan caminables)", () => {
    const sim = meadow();
    sim.stock.stone = 10;
    sim.apply({ type: "hearth", x: 13, y: 13, z: 0 });
    expect(sim.map.tiles[sim.map.idx(13, 13, 0)]).toBe(Tile.Hearth);
    run(sim, 2 * TICKS_PER_SEASON);
    expect(surfaceFungus(sim)).toBe(wildCap(sim));
    const m = sim.map;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) expect(m.tiles[m.idx(13 + dx, 13 + dy, 0)]).not.toBe(Tile.Fungus);
  });

  it("en invierno no se recolecta en la superficie (hongos helados), pero sí en una cueva", () => {
    const sim = new Sim({ w: 32, h: 32, d: 2, seed: 3, colonists: 1 });
    const m = sim.map;
    for (let i = 0; i < m.size; i++) m.tiles[i] = m.zOf(i) === 0 ? Tile.Open : Tile.Rock;
    m.tiles[m.idx(17, 16, 0)] = Tile.Fungus;
    m.version++;
    registerSystems(sim, { events: false });
    sim.tick = 3 * TICKS_PER_SEASON + 10;
    sim.stock.food = 0;
    sim.agents.pos[0] = m.idx(16, 16, 0);
    run(sim, 400);
    expect(m.tiles[m.idx(17, 16, 0)]).toBe(Tile.Fungus);
    const jobs = systemsState(sim)!.jobs;
    for (let id = 0; id < jobs.high; id++) if (jobs.target[id] >= 0) expect(jobs.kind[id]).not.toBe(JOB_FORAGE);
    // Una cueva abierta al lado de la escalera: sus hongos se recolectan igual en invierno.
    m.setTile(m.idx(16, 16, 0), Tile.Stair);
    m.setTile(m.idx(16, 16, 1), Tile.Stair);
    m.setTile(m.idx(17, 16, 1), Tile.Open);
    m.setTile(m.idx(18, 16, 1), Tile.Fungus);
    let food = 0;
    for (let t = 0; t < 1500 && m.tiles[m.idx(18, 16, 1)] === Tile.Fungus; t++) {
      sim.step();
      food = Math.max(food, sim.stock.food);
    }
    expect(m.tiles[m.idx(18, 16, 1)]).toBe(Tile.Open);
    expect(food + 1).toBeGreaterThanOrEqual(tuning.FORAGE_CAVE_YIELD);
  });

  it("bancales: arriba crecen a la mitad (luz) y nada con la helada; los de abajo, enteros todo el año", () => {
    const sim = new Sim({ w: 32, h: 32, d: 2, seed: 3, colonists: 1 });
    const m = sim.map;
    for (let i = 0; i < m.size; i++) m.tiles[i] = Tile.Open;
    m.tiles[m.idx(30, 30, 0)] = Tile.Water;
    m.tiles[m.idx(30, 30, 1)] = Tile.Water;
    registerSystems(sim, { events: false });
    for (let x = 27; x < 31; x++) m.setTile(m.idx(x, 28, 0), Tile.Farm);
    for (let x = 27; x < 29; x++) m.setTile(m.idx(x, 28, 1), Tile.Farm);
    run(sim, 200);
    const st = systemsState(sim)!;
    expect(st.farms).toBe(6);
    expect(st.farmsSurface).toBe(4);
    const h = huertosOf(sim)!;
    h.ensure();
    const up = h.bancales.find((b) => b.z === 0)!;
    const down = h.bancales.find((b) => b.z === 1)!;
    // Ley del mínimo: arriba manda la luz (50) salvo que la estación pegue más fuerte.
    const every = climateOf(sim).farmSurfaceEvery;
    for (let season = 0; season < 4; season++) {
      const e = every[season] ?? 1;
      expect(h.conditions(up, season)[0]).toBe(Math.min(50, e === 0 ? 0 : Math.floor(100 / e)));
      expect(h.conditions(down, season)[0]).toBe(100);
    }
  });
});

describe("hecho de nacimiento", () => {
  it("un parto emite { type: 'birth' } con el recién nacido, sus padres y su generación", () => {
    const sim = new Sim({ w: 32, h: 32, d: 2, seed: 9, colonists: 4 });
    const people = installPeople(sim);
    sim.stock.food = 1000;
    people.pregUntil[0] = sim.tick + 2;
    people.pregBy[0] = 2; // persona 1
    const before = people.count;
    const seen: SimEvent[] = [];
    for (let t = 0; t < TICKS_PER_DAY; t++) {
      sim.step();
      seen.push(...sim.events);
      sim.events.length = 0;
    }
    expect(people.count).toBe(before + 1);
    const b = seen.find((e) => e.type === "birth");
    expect(b).toBeDefined();
    if (b?.type !== "birth") return;
    expect(b.person).toBe(before);
    expect(b.mother).toBe(0);
    expect(b.father).toBe(1);
    expect(sim.agents.nameId[b.agent]).toBe(before);
    expect(b.gen).toBe(1);
  });
});
