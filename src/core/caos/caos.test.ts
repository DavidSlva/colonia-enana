/**
 * Las cadenas entre sistemas (src/core/caos; docs/diseno.md, "Las cadenas entre sistemas" y Ficha 19). Pruebas
 * rápidas: sin causas la huella no cambia; el fuego se propaga acotado, se apaga, deja ceniza y dice su "¿Por qué?";
 * guardar en medio del fuego = no guardar; calmo no hace nada; la rabieta rompe la mejor pieza a mano y le duele a
 * su autor; la furia busca a quien odia; la despensa húmeda pudre y huele; el hambre se vuelve robo con carta.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { Activity } from "../agents";
import { registerSystems } from "../systems";
import { stoneAgeSystemOf } from "../systems/stoneage";
import { vistaOf, OBJ_ESTANTES } from "../systems/vista";
import { elaboracionOf } from "../elaboracion";
import { Forma, Grado } from "../../content/formas";
import { People } from "../people";
import { Break, F, NUM_FACETS } from "../people/data";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { caosOf, FUEGO_MAX, CAOS_BLOB } from ".";
import { CAOS_TEXTO as T, FURIA } from "../../content/caos";

const HORA = TICKS_PER_DAY / 24;

function pasos(sim: Sim, n: number): void {
  for (let k = 0; k < n; k++) sim.step();
}

/** 40 × 40 × 3: superficie abierta, roca debajo; eventos sin director ni encargos (para heridas y muertes). */
function campo(seed = 3, colonists = 4, caos = true): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  m.version++;
  registerSystems(sim, { events: { director: false, goals: false }, cava: false, ...(caos ? {} : { caos: false as const }) });
  for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(18 + a, 22, 0);
  return sim;
}

/** Un huerto de 8 × 8 en la esquina (lejos de los colonos). */
function huerto(sim: Sim, x0 = 2, y0 = 2, n = 8): number[] {
  const m = sim.map;
  const out: number[] = [];
  for (let y = y0; y < y0 + n; y++)
    for (let x = x0; x < x0 + n; x++) {
      const i = m.idx(x, y, 0);
      m.setTile(i, Tile.Farm);
      out.push(i);
    }
  return out;
}

describe("sin causas, nada cambia", () => {
  it("la huella es la misma que sin el módulo, y no hay bloque ni flujos", () => {
    const a = campo(7, 4, true);
    const b = campo(7, 4, false);
    pasos(a, 2 * TICKS_PER_DAY);
    pasos(b, 2 * TICKS_PER_DAY);
    expect(a.saveHooks.has(CAOS_BLOB)).toBe(false);
    expect([...a.rngs.keys()].some((k) => k.startsWith("caos"))).toBe(false);
    expect(stateHash(a)).toBe(stateHash(b));
  });
});

describe("D1: el fuego que se propaga", () => {
  it("prende, avanza acotado, se apaga solo y deja la carta con su porqué y ceniza", () => {
    const sim = campo();
    const c = caosOf(sim)!;
    const casillas = huerto(sim);
    expect(c.encender(casillas[27], "huerto", T.fuego.hogueraCausa)).toBe(true);
    expect(sim.saveHooks.has(CAOS_BLOB)).toBe(true);
    const primera = sim.cards.find((k) => k.source === "caos:fuego")!;
    expect(primera.title).toBe(T.fuego.empieza(T.fuego.que.huerto));
    expect(primera.porque![0]).toBe(T.fuego.hogueraCausa);
    let maxAr = 0;
    for (let h = 0; h < 24 * 4 && (c.ar.length || h === 0); h++) {
      pasos(sim, HORA);
      maxAr = Math.max(maxAr, c.ar.length / 2);
    }
    expect(c.ar.length).toBe(0);
    expect(maxAr).toBeLessThanOrEqual(FUEGO_MAX);
    const quemadas = casillas.filter((i) => sim.map.tiles[i] !== Tile.Farm).length;
    expect(quemadas).toBeGreaterThanOrEqual(1);
    expect(quemadas).toBeLessThanOrEqual(64);
    const fin = sim.cards.find((k) => k.title === T.fuego.fin)!;
    expect(fin).toBeTruthy();
    expect(fin.porque![0]).toBe(T.fuego.hogueraCausa);
    expect(c.ce.length / 2).toBeGreaterThanOrEqual(1);
    expect(c.foto()!.length % 5).toBe(0);
  });

  it("alguien despierto con agua cerca lo apaga y la carta lo dice", () => {
    const sim = campo();
    const c = caosOf(sim)!;
    const m = sim.map;
    const casillas = huerto(sim, 16, 16, 4);
    m.setTile(m.idx(22, 22, 0), Tile.Water);
    for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(19, 20, 0);
    c.difHook = (d) => ({ ...d, apagaPct: 100, propagaPct: 0 });
    c.encender(casillas[0], "huerto", "prueba");
    pasos(sim, HORA * 2);
    expect(c.ar.length).toBe(0);
    const fin = sim.cards.find((k) => k.title === T.fuego.fin)!;
    expect(fin.text).toContain("con agua de la charca");
  });

  it("es determinista y guardar en medio del fuego es igual a no guardar", () => {
    const corre = (guardar: boolean) => {
      let sim = campo(11);
      const casillas = huerto(sim);
      caosOf(sim)!.encender(casillas[20], "huerto", T.fuego.hogueraCausa);
      pasos(sim, HORA * 3 + 7);
      if (guardar) {
        sim = loadSim(saveSim(sim));
        registerSystems(sim, { events: { director: false, goals: false }, cava: false });
      }
      pasos(sim, HORA * 5);
      return { h: stateHash(sim), ar: caosOf(sim)!.ar.slice() };
    };
    const a = corre(false);
    const b = corre(true);
    expect(b.ar).toEqual(a.ar);
    expect(b.h).toBe(a.h);
  });

  it("calmo no prende nada", () => {
    const sim = campo();
    const c = caosOf(sim)!;
    c.difId = () => "calmo";
    const casillas = huerto(sim);
    expect(c.encender(casillas[0], "huerto", "prueba")).toBe(false);
    expect(sim.saveHooks.has(CAOS_BLOB)).toBe(false);
  });

  it("la chispa de la hoguera de siempre entra a la lista (no quema las 8 de una)", () => {
    const sim = campo();
    const c = caosOf(sim)!;
    const m = sim.map;
    sim.stock.stone = 50;
    sim.apply({ type: "hearth", x: 10, y: 10, z: 0 });
    const casillas = huerto(sim, 9, 9, 3).filter((i) => i !== m.idx(10, 10, 0));
    stoneAgeSystemOf(sim)!.wildfire(m.idx(10, 10, 0));
    expect(c.ar.length / 2).toBeGreaterThan(0);
    expect(sim.cards.some((k) => k.title === "Las chispas prendieron fuego")).toBe(false);
    expect(casillas.length).toBeGreaterThan(0);
  });
});

describe("D2: las crisis que hacen cosas", () => {
  it("la rabieta rompe la pieza de mejor grado a mano y su autor lo siente", () => {
    const sim = campo();
    const c = caosOf(sim)!;
    c.difHook = (d) => ({ ...d, rabietaPct: 100, furiaPct: 0 });
    const pp = sim.people as People;
    const el = elaboracionOf(sim)!;
    const k = el.dar(0, Forma.Pico, undefined, Grado.Fino);
    el.autor[k] = 1;
    const p = sim.agents.nameId[0];
    // Nadie al lado: no hay a quién pegar.
    for (let a = 1; a < sim.agents.count; a++) sim.agents.pos[a] = sim.map.idx(35, 35, 0);
    pp.brk[p] = Break.Rabieta;
    pp.brkUntil[p] = sim.tick + 500;
    const vistos: [number, string][] = [];
    const add = pp.addThought.bind(pp);
    pp.addThought = (id: number, t: string, o?: number) => {
      vistos.push([id, t]);
      return add(id, t, o);
    };
    c.crisis();
    expect(el.viva(k)).toBe(false);
    expect(vistos).toContainEqual([1, "rompieron_su_obra"]);
    expect(c.vi).toEqual([p, sim.tick + 500]);
    // La misma rabieta no vuelve a romper.
    const k2 = el.dar(0, Forma.Pico);
    c.crisis();
    expect(el.viva(k2)).toBe(true);
  });

  it("la furia busca a quien odia y le pega (herida grave en clásico)", () => {
    const sim = campo();
    const c = caosOf(sim)!;
    c.difHook = (d) => ({ ...d, furiaPct: 100 });
    const pp = sim.people as People;
    const p = sim.agents.nameId[0], q = sim.agents.nameId[1];
    pp.facet[p * NUM_FACETS + F.colera] = FURIA.colera + 10;
    pp.stress[p] = 9900;
    pp.adjustOpinion(p, q, -90);
    pp.brk[p] = Break.Rabieta;
    pp.brkUntil[p] = sim.tick + 2000;
    sim.agents.pos[1] = sim.map.idx(30, 30, 0);
    c.crisis();
    expect(c.fu.slice(0, 2)).toEqual([p, q]);
    expect(sim.cards.some((k) => k.source === "caos:furia" && k.title === T.crisis.furiaTitulo(sim.names[p].split(" ")[0]))).toBe(true);
    sim.agents.pos[1] = sim.agents.pos[0] + 1;
    c.crisis();
    expect(c.fu.length).toBe(0);
    expect(sim.agents.activity[1]).not.toBe(Activity.Dead);
  });
});

describe("desquiciado: sin frenos", () => {
  it("la furia puede matar en el acto, con su causa", () => {
    const sim = campo();
    const c = caosOf(sim)!;
    c.difId = () => "caotico";
    c.difHook = (d) => ({ ...d, furiaPct: 100, furiaMataPct: 100 });
    const pp = sim.people as People;
    const p = sim.agents.nameId[0], q = sim.agents.nameId[1];
    pp.facet[p * NUM_FACETS + F.colera] = 95;
    pp.stress[p] = 9900;
    pp.adjustOpinion(p, q, -90);
    pp.brk[p] = Break.Rabieta;
    pp.brkUntil[p] = sim.tick + 2000;
    c.crisis();
    expect(sim.agents.activity[1]).toBe(Activity.Dead);
    expect(sim.cards.some((k) => k.source === "caos:furia")).toBe(true);
  });
});

describe("D3 y D5: la despensa", () => {
  it("la despensa húmeda pudre comida, huele y lo dice con su porqué", () => {
    const sim = campo();
    const c = caosOf(sim)!;
    const m = sim.map;
    const vi = vistaOf(sim)!;
    const e = (vi as unknown as { poner(t: number, pos: number): { pos: number } | null }).poner(OBJ_ESTANTES, m.idx(30, 30, 0))!;
    m.setTile(m.idx(31, 31, 0), Tile.Water);
    sim.stock.food = 100;
    for (let d = 0; d < 3; d++) c.dia();
    const card = sim.cards.find((k) => k.source === "caos:comida")!;
    expect(card).toBeTruthy();
    expect(sim.stock.food).toBeLessThan(100);
    expect(c.olorEn(e.pos)).toBeGreaterThan(0);
    expect(card.porque!.length).toBeGreaterThanOrEqual(2);
  });

  it("el hambre con poca generosidad se vuelve robo, con carta y castigo o perdón", () => {
    const sim = campo();
    const c = caosOf(sim)!;
    c.difHook = (d) => ({ ...d, roboPct: 100 });
    const pp = sim.people as People;
    const ag = sim.agents;
    for (let a = 0; a < ag.count; a++) {
      pp.facet[ag.nameId[a] * NUM_FACETS + F.generosidad] = 80;
      ag.hunger[a] = 0;
    }
    const p = ag.nameId[2];
    pp.facet[p * NUM_FACETS + F.generosidad] = 10;
    ag.hunger[2] = 200;
    sim.stock.food = 6;
    c.dia();
    const card = sim.cards.find((k) => k.source === "caos:robo")!;
    expect(card).toBeTruthy();
    expect(card.options).toEqual(T.robo.opciones);
    expect(sim.stock.food).toBeLessThan(6);
    expect(pp.opinion(ag.nameId[0], p)).toBeLessThan(0);
    sim.apply({ type: "choose", card: card.id, option: 1 });
    expect(c.rc.length).toBe(0);
  });
});
