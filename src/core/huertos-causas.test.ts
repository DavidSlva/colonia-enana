/**
 * Cierre de la fase 6 (docs/revisiones/fase-6-auditoria.md):
 *  - CIE6-01 (cimiento 20): el limo de la crecida no da comida solo; rinde la mitad más al cosechar, y la tarjeta lo dice.
 *  - CIE6-03 (cimiento 16): las causas de la comida dicen lo que pasa con los bancales (`porQueFalta`): semilla, peste,
 *    manos, y el % real de un bancal seco (no "la cuarta parte").
 *  - CIE6-05: un solo recuento de huertos; `farmsDry` son las casillas de los bancales cuya falta es el agua.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { registerSystems, systemsState } from "./systems";
import { huertosOf, Etapa, Peste, PesteEtapa, Falta } from "./systems/huertos";
import { aguaOf } from "./systems/agua";
import { hungerWhy } from "./systems/needs";
import { runPlace } from "./systems/lugar";
import { NUM_SKILLS, SKILL_AGRICULTURA, JOB_COSECHAR } from "./systems/worktypes";
import { TICKS_PER_DAY, dateOf } from "./calendar";
import { CONTRAST_SITES } from "./testing/lugares";
import type { SiteParams } from "./world/site";

const run = (sim: Sim, ticks: number) => {
  for (let t = 0; t < ticks; t++) sim.step();
};

/** Una galería cerrada en el nivel z (0 = arriba, sin roca encima) con un bancal de w×h desde (12, 16); sin agua. */
function plot(opts: { seed?: number; colonists?: number; z?: number; w?: number; h?: number; site?: SiteParams; events?: boolean }) {
  const { seed = 3, colonists = 2, z = 1, w = 4, h = 2, site, events = false } = opts;
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists, ...(site ? { site } : {}) });
  const m = sim.map;
  for (let i = m.w * m.h; i < 2 * m.w * m.h; i++) m.tiles[i] = Tile.Rock;
  for (let y = 15; y <= 23; y++) for (let x = 10; x <= 30; x++) m.tiles[m.idx(x, y, z)] = Tile.Open;
  for (let i = 0; i < m.size; i++) if (m.tiles[i] === Tile.Water) m.tiles[i] = Tile.Open;
  registerSystems(sim, events ? { events: { director: false, goals: false } } : { events: false });
  for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(20 + (a % 8), 22, z);
  m.version++;
  sim.stock.stone = 200;
  sim.stock.food = 2000;
  sim.apply({ type: "farm", x0: 12, y0: 16, x1: 12 + w - 1, y1: 16 + h - 1, z });
  sim.step();
  const hu = huertosOf(sim)!;
  hu.ensure();
  return { sim, h: hu, b: hu.bancales[0], st: systemsState(sim)! };
}

const measure = (h: unknown, b: unknown) =>
  (h as { measure(b: unknown, s: number): void }).measure(b, 0);

describe("el limo (CIE6-01)", () => {
  it("una crecida deja limo sobre un bancal vacío y la comida no sube en 30 días", () => {
    const { sim, b, h } = plot({ colonists: 1, z: 0 });
    expect(b).toBeTruthy();
    h.seeds.fill(0);
    b.fallow = 1; // nadie lo siembra: el bancal queda vacío
    const today = Math.floor(sim.tick / TICKS_PER_DAY);
    for (const t of b.tiles) aguaOf(sim)!.obras.limoUntil.set(t, today + 400);
    expect(aguaOf(sim)!.limo(b.tiles[0])).toBe(true);
    sim.stock.food = 500; // de sobra: nadie sale a recolectar
    run(sim, 30 * TICKS_PER_DAY);
    expect(b.stage).toBe(Etapa.Vacio);
    expect(sim.stock.food).toBeLessThanOrEqual(500);
  }, 60_000);

  it("un bancal con limo cosechado rinde la mitad más que uno igual sin limo, y su tarjeta dice por qué", () => {
    const got: number[] = [];
    for (const limo of [false, true]) {
      const { sim, b, h } = plot({ colonists: 1, z: 0, w: 4, h: 2 });
      h.seeds.fill(1000); // lo cosechado va todo a la despensa (la semilla ya sobra)
      if (limo) for (const t of b.tiles) aguaOf(sim)!.obras.limoUntil.set(t, Math.floor(sim.tick / TICKS_PER_DAY) + 400);
      b.stage = Etapa.Maduro;
      b.sown = b.tiles.length;
      b.reaped = 0;
      b.pest = Peste.Ninguna;
      const before = sim.stock.food;
      for (let k = 0; k < 10 && b.reaped < b.sown && b.stage !== Etapa.Vacio; k++) h.complete(JOB_COSECHAR, b.tiles[0], 0);
      got.push(sim.stock.food - before);
      const v = h.view(b.tiles[0])!;
      if (limo) expect(v.why.join(" ")).toMatch(/Limo de la crecida.*la mitad más al cosechar/);
      else expect(v.why.join(" ")).not.toMatch(/Limo/);
      for (const l of [v.line1, v.line2, v.line3]) expect(l.length).toBeLessThanOrEqual(52);
    }
    expect(got[0]).toBeGreaterThan(0);
    expect(got[1]).toBeGreaterThanOrEqual(Math.floor(got[0] * 1.5) - 1);
    expect(got[1]).toBeLessThanOrEqual(Math.ceil(got[0] * 1.5) + 1);
  });
});

describe("por qué falta la comida (CIE6-03)", () => {
  it("una muerte de hambre con bancales sin sembrar por falta de semilla dice que no había semilla", () => {
    const { sim, h, st } = plot({ colonists: 2 });
    h.seeds.fill(0);
    for (const b of h.bancales) Object.assign(b, { stage: Etapa.Vacio, sown: 0, reaped: 0, idle: 0 });
    const f = h.porQueFalta(true);
    expect(f.id).toBe("semilla");
    const why = hungerWhy(sim, st, 0);
    expect(why).toContain("No había semilla de bollo");
    expect(why).not.toMatch(/no alcanzaban/);
  });

  it("con la peste brotada la nombra", () => {
    const { sim, h, st, b } = plot({ colonists: 2 });
    Object.assign(b, { stage: Etapa.Crece, sown: b.tiles.length, pest: Peste.Moho, pStage: PesteEtapa.Brote });
    expect(h.porQueFalta().id).toBe("peste");
    expect(hungerWhy(sim, st, 0)).toMatch(/peste \(moho\)/);
  });

  it("sin granjeros dice que faltaron manos", () => {
    const { sim, h, st, b } = plot({ colonists: 2 });
    for (let a = 0; a < sim.agents.count; a++) st.extra.prio[a * NUM_SKILLS + SKILL_AGRICULTURA] = 0;
    Object.assign(b, { stage: Etapa.Crece, sown: b.tiles.length });
    expect(h.farmers()).toBe(0);
    expect(h.porQueFalta().id).toBe("manos");
    expect(hungerWhy(sim, st, 0)).toMatch(/Faltaron manos.*nadie tenía «Cultivar»/);
  });

  it("en un desierto con riego a mano, la carta de huertos secos da el % real del bancal (no el 25 %)", () => {
    const { sim, h, st, b } = plot({ colonists: 2, site: CONTRAST_SITES.desierto, events: true });
    const { solo, cuidado } = h.secoPct();
    expect(solo).toBeLessThan(75);
    expect(cuidado).toBe(75);
    Object.assign(b, { crop: 0, stage: Etapa.Crece, sown: b.tiles.length, watered: 0, bed: 0, weed: 0 });
    measure(h, b);
    expect(b.pct).toBe(75);
    expect(b.lack).toBe(Falta.Agua);
    h.command(b.tiles[0], -1); // recuenta (sin cambiar nada)
    expect(st.farmsDry).toBe(b.tiles.length);
    sim.cards = [];
    runPlace(sim, st);
    const card = sim.cards.find((c) => c.title === "Huertos secos");
    expect(card).toBeTruthy();
    expect(card!.text).toContain("crecen hoy al 75 %");
    expect(card!.text).toContain(`al ${solo} % sin riego`);
    expect(card!.text).not.toMatch(/cuarta parte/);
    // La fila 🌱 y los consejos usan la misma regla.
    expect(h.lejosTexto()).toBe(`lejos, al ${solo} % (al 75 % regado a mano o con barba de roca)`);
    expect(h.lineaLugar()).toContain("crecen al 75 %: les falta agua");
    expect(dateOf(sim.tick).season).toBeGreaterThanOrEqual(0);
  });
});

describe("un solo recuento de huertos (CIE6-05)", () => {
  it("farmsDry son las casillas de los bancales cuya falta es el agua; con agua cerca, ninguna", () => {
    const { sim, h, st, b } = plot({ colonists: 3, site: CONTRAST_SITES.desierto, w: 3, h: 2 });
    run(sim, 2 * TICKS_PER_DAY);
    expect(st.farms).toBe(6);
    const dry = h.bancales.filter((x) => x.pct < 100 && (x.lack === Falta.Agua || x.lack2 === Falta.Agua)).reduce((s, x) => s + x.tiles.length, 0);
    expect(st.farmsDry).toBe(dry);
    expect(dry).toBe(6);
    // Agua al lado: al día siguiente ya no es seco.
    sim.map.setTile(sim.map.idx(11, 16, 1), Tile.Water);
    run(sim, 2 * TICKS_PER_DAY);
    expect(st.farmsDry).toBe(0);
    expect(b.lack).not.toBe(Falta.Agua);
  });
});
