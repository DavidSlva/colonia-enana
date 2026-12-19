/**
 * Fase 7b, tramo 1 (src/core/ciudades): expedición, aldea hija, ciudad dormida, despertar y cambio de ciudad.
 * La prueba de fidelidad (un año dormida y uno despierta) es lenta: ciudades.slow.test.ts.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { generateWorld } from "../world/gen";
import { siteAt, suggestSites } from "../world/eval";
import { erasOf } from "../eras";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { perfLimit } from "../testing/perf";
import { ciudadesOf, irA, alAlba, puedeIr, aprender, nuevoResumen, pasoDormido, ensayoSueno, EXP_ADULTOS, type Muestra } from ".";
import { fidelidad } from "./testkit";
import { diffParts } from "../testing/guardado";

/** Una principal con más de 40 adultos, comida de sobra y el Asentamiento. */
export function principalLista(seed = 3): Sim {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 48, site: siteAt(world, s.x, s.y) });
  registerSystems(sim);
  erasOf(sim)!.st.era = 1;
  sim.stock.food = 3000;
  sim.stock.stone = 200;
  return sim;
}

/** Corre hasta que llegue la expedición (y un día más, para poder ir a mirar). */
export function fundarAldea(sim: Sim): void {
  const m = ciudadesOf(sim)!;
  const v = m.view();
  expect(v.fundar.ok, v.fundar.causa).toBe(true);
  const l = v.fundar.lugares[0];
  sim.apply({ type: "ciudad", act: "expedicion", x: l.x, y: l.y });
  const card = sim.cards.find((c) => c.title.startsWith("¿Una aldea"))!;
  expect(card).toBeDefined();
  sim.apply({ type: "choose", card: card.id, option: 0 });
  const llega = m.exped!.llega;
  while (sim.tick <= llega + TICKS_PER_DAY) sim.step();
  alAlba(sim);
}

describe("ciudad dormida: tasas y paso diario", () => {
  it("aprende la comida por estación y la gente por cabeza, y avanza sin azar", () => {
    const hist: Muestra[] = [];
    for (let d = 0; d < 60; d++) hist.push({ d, pop: 20 + Math.floor(d / 20), food: 100 + (d < 15 ? 4 * d : 60), stone: 10, saber: 5, cav: d * 3, hu: Math.floor(d / 10), per: 20 + Math.floor(d / 20) });
    const t = aprender(hist);
    expect(t.food[0]).toBeGreaterThan(0); // primavera: sube
    expect(t.perfil[2]).toBeGreaterThan(t.perfil[0]); // en otoño tenía más por cabeza que en primavera
    expect(t.food[2]).toBe(0); // otoño: quieta
    expect(t.nac).toBeGreaterThan(0);
    expect(t.cav).toBe(3000);
    const a = nuevoResumen({ pop: 22, food: 160, stone: 10, saber: 5 }, t);
    const b = nuevoResumen({ pop: 22, food: 160, stone: 10, saber: 5 }, t);
    for (let d = 0; d < 60; d++) {
      pasoDormido(a, d * TICKS_PER_DAY);
      pasoDormido(b, d * TICKS_PER_DAY);
    }
    expect(a).toEqual(b);
    expect(a.obras.cav).toBe(180);
    expect(a.foodM).toBeLessThanOrEqual(t.foodMax * 1000);
    // Dormida, la comida va hacia lo que tenía por cabeza (no crece sin fin ni se vacía por una mala estación).
    expect(a.foodM / 1000 / a.pop).toBeGreaterThan(t.perfil[0] / 1000 / 2);
  });

  it("fidelidad (semilla 1): un año dormida y uno despierta quedan a menos de 15 % en gente y comida", () => {
    const f = fidelidad(1);
    expect(f.difPop).toBeLessThan(0.15);
    expect(f.difComida).toBeLessThan(0.15);
  }, 120_000);

  it("despertar es barato en el mapa del juego (128 × 128 × 10)", () => {
    const sim = new Sim({ w: 128, h: 128, d: 10, seed: 11, colonists: 7 });
    registerSystems(sim);
    for (let t = 0; t < 3 * TICKS_PER_DAY; t++) sim.step();
    ensayoSueno(sim, 1); // calentar (la primera vez compila)
    const t0 = performance.now();
    const b = ensayoSueno(sim, 30);
    const ms = performance.now() - t0;
    console.log(`despertar en 128×128×10 (guardar, cargar, sistemas y obras de sueño): ${ms.toFixed(0)} ms`);
    expect(b.tick).toBe(sim.tick + 30 * TICKS_PER_DAY);
    expect(b.agents.alive).toBeGreaterThan(0);
    // Meta del diseño: menos de 300 ms en el teléfono. Aquí incluye guardar la despierta (lo que se hace al dormirla).
    expect(ms).toBeLessThan(perfLimit(300, 4));
  }, 60_000);

  it("sin comida no nace nadie y el hambre mata de a poco", () => {
    const t = { food: [-500, -500, -500, -500], perfil: [0, 0, 0, 0], stone: 0, nac: 5000, muer: 0, cav: 0, hu: 0, saber: 0, foodMax: 100, dias: 60 };
    const r = nuevoResumen({ pop: 10, food: 5, stone: 0, saber: 0 }, t);
    for (let d = 0; d < 30; d++) pasoDormido(r, d * TICKS_PER_DAY);
    expect(r.foodM).toBe(0);
    expect(r.obras.hambre).toBeGreaterThan(0);
    expect(r.pop).toBeLessThan(10);
  });
});

describe("expedición y aldea hija", () => {
  it("en la Piedra Viva no se puede, y la causa lo dice", () => {
    const sim = principalLista();
    erasOf(sim)!.st.era = 0;
    const v = ciudadesOf(sim)!.view();
    expect(v.fundar.ok).toBe(false);
    expect(v.fundar.causa).toContain("Asentamiento");
    expect(v.ciudades).toHaveLength(1);
  });

  it("con pocos adultos, la causa dice cuántos faltan", () => {
    const world = generateWorld(3);
    const s = suggestSites(world)[0];
    const sim = new Sim({ w: 64, h: 64, d: 4, seed: 3, colonists: 10, site: siteAt(world, s.x, s.y) });
    registerSystems(sim);
    erasOf(sim)!.st.era = 1;
    const v = ciudadesOf(sim)!.view();
    expect(v.fundar.ok).toBe(false);
    expect(v.fundar.causa).toMatch(/hay 10/);
  });

  it("carta Sí/No con quién va y qué lleva; al decir sí parten, y al llegar nace la aldea dormida", () => {
    const sim = principalLista();
    const antes = sim.agents.alive;
    const m = ciudadesOf(sim)!;
    const l = m.view().fundar.lugares[0];
    expect(m.view().fundar.lugares.length).toBeGreaterThan(0);
    sim.apply({ type: "ciudad", act: "expedicion", x: l.x, y: l.y });
    const card = sim.cards.find((c) => c.title.startsWith("¿Una aldea"))!;
    expect(card.options).toEqual(["Sí, que vayan", "No"]);
    expect(card.auto).toBe(1); // si nadie responde, no van
    expect(card.text).toMatch(/Llevan \d+ 🍄/);
    expect(card.cause).toMatch(/adultos/);
    sim.apply({ type: "choose", card: card.id, option: 0 });
    expect(m.exped?.estado).toBe(1);
    const fueron = m.exped!.gente.length;
    expect(fueron).toBeGreaterThanOrEqual(EXP_ADULTOS);
    expect(sim.agents.alive).toBe(antes - fueron);
    expect(m.view().ciudades.some((c) => c.estado === "camino")).toBe(true);
    // Lo que saben va con ellos: alguien sabe sembrar.
    expect(m.exped!.gente.some((f) => f.saber.includes("huerto"))).toBe(true);
    const llega = m.exped!.llega;
    while (sim.tick <= llega) sim.step();
    expect(m.ciudades).toHaveLength(2);
    const hija = m.ciudades[1];
    expect(hija.blob).not.toBeNull();
    expect(hija.res!.pop).toBe(fueron);
    expect(sim.cards.some((c) => c.title.startsWith("Nace"))).toBe(true);
    // Ya no se puede otra: en el Asentamiento el tope es 2.
    expect(m.view().fundar.ok).toBe(false);
    expect(puedeIr(sim, 1).ok).toBe(false); // se durmió hoy
  }, 60_000);
});

describe("ir a mirar otra ciudad", () => {
  it("despierta la aldea con sus fundadores y vuelve a la principal con lo que hizo dormida", () => {
    const a = principalLista();
    fundarAldea(a);
    const mA = ciudadesOf(a)!;
    const fueron = mA.ciudades[1].res!.pop;
    const vivosA = a.agents.alive;
    expect(puedeIr(a, 1).ok).toBe(true);
    const t0 = performance.now();
    const { sim: b } = irA(a, 1);
    const ms = performance.now() - t0;
    expect(b.tick).toBe(a.tick);
    const mB = ciudadesOf(b)!;
    expect(mB.actual).toBe(1);
    expect(b.agents.alive).toBeGreaterThanOrEqual(fueron - 1);
    expect(b.cards.some((c) => c.title.startsWith("Llegas a"))).toBe(true);
    // La principal duerme con su resumen; la crónica de la aldea anota sus hechos con su ciudad.
    expect(mB.entry(0)!.res!.pop).toBe(vivosA);
    const cr = b.cronica!;
    expect(cr.facts({ kinds: [HechoTipo.Fundacion], city: 1 }).length).toBeGreaterThan(0);
    // Los fundadores conservan su pareja, su oficio y lo que saben.
    expect(b.saber!.unlocked("huertos")).toBe(true);
    for (let d = 0; d < 3; d++) for (let t = 0; t < TICKS_PER_DAY; t++) b.step();
    alAlba(b);
    const { sim: a2 } = irA(b, 0);
    expect(ciudadesOf(a2)!.actual).toBe(0);
    expect(a2.tick).toBe(b.tick);
    expect(Math.abs(a2.agents.alive - vivosA)).toBeLessThanOrEqual(3);
    expect(ms).toBeLessThan(perfLimit(300, 4));
  }, 120_000);

  it("guardar a mitad y seguir = no guardar, con dos ciudades (en la aldea y de vuelta en la principal)", () => {
    const a = principalLista(5);
    fundarAldea(a);
    const { sim: b } = irA(a, 1);
    for (let t = 0; t < 200; t++) b.step();
    const check = (ref: Sim) => {
      const c = loadSim(saveSim(ref));
      registerSystems(c);
      expect(stateHash(c)).toBe(stateHash(ref));
      for (let t = 0; t < 1300; t++) {
        ref.step();
        c.step();
        if (t % 50 === 0 && stateHash(c) !== stateHash(ref)) expect(diffParts(ref, c)).toEqual([]);
      }
      expect(stateHash(c)).toBe(stateHash(ref));
    };
    check(b);
    alAlba(b);
    const { sim: a2 } = irA(b, 0);
    check(a2);
  }, 120_000);

  it("ir y volver es determinista: dos partidas iguales dan la misma huella", () => {
    const run = () => {
      const a = principalLista(7);
      fundarAldea(a);
      const { sim: b } = irA(a, 1);
      for (let t = 0; t < 2 * TICKS_PER_DAY; t++) b.step();
      alAlba(b);
      return stateHash(irA(b, 0).sim);
    };
    expect(run()).toBe(run());
  }, 120_000);
});
