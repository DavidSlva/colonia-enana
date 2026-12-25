/**
 * D4 y D6 (caos/sorpresas.ts; decisión "2026-12-25 · El agua que revienta, la gran crecida, la caravana atacada y la
 * pieza que vuelve"). Por suceso: pasa con su causa (señal antes del daño, carta con "¿Por qué?", crónica); calmo sin
 * muertes; Desquiciado con su daño; guardar y seguir = no guardar; sin el disparador, la partida es la de hoy.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { Activity } from "../agents";
import { registerSystems, systemsState } from "../systems";
import { aguaOf } from "../systems/agua";
import { stoneAgeOf } from "../systems/stoneage";
import { SPECIES } from "../systems/fauna";
import { FAUNA_GROWN_TICKS } from "../systems/tuning";
import { TICKS_PER_DAY, DAYS_PER_SEASON } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { generateWorld, suggestSites, siteAt, worldOf, type Visitor } from "../world";
import { comercioOf } from "../comercio";
import type { PiezaBien } from "../comercio/valor";
import type { Hueste } from "../exterior";
import { exteriorOf } from "../exterior";
import { elaboracionOf } from "../elaboracion";
import { cronicaOf } from "../cronica";
import { CONTRAST_SITES } from "../testing/lugares";
import { Cat } from "../../content/comercio";
import { sorpresasOf, SORPRESAS_BLOB } from "./sorpresas";
import { SORPRESA_TEXTO as T } from "../../content/caos-sorpresas";

const HORA = TICKS_PER_DAY / 24;
const EV = { events: { director: false, goals: false }, cava: false } as const;

function pasos(sim: Sim, n: number): void {
  for (let k = 0; k < n; k++) sim.step();
}
const muertos = (sim: Sim) => {
  let n = 0;
  for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] === Activity.Dead) n++;
  return n;
};
const tieneCronica = (sim: Sim, s: string) => (cronicaOf(sim)?.facts({ prefijo: s }) ?? []).length > 0;
/**
 * El hilo de la crónica (pedido "mejoras de la historia"): el hecho que abre y el que cierra comparten `n` (el tick en
 * que se abrió), el que cierra termina en ":cierra", lleva la frase del mito en `s2` y dice qué lo cierra.
 */
function hiloCerrado(sim: Sim, fam: string): void {
  const st = cronicaOf(sim)!.store;
  const hs = [];
  for (let r = 0; r < st.len; r++) {
    const h = st.get(r);
    if (h.s?.startsWith(fam)) hs.push(h);
  }
  const abre = hs.find((h) => h.s === fam)!;
  expect(abre).toBeTruthy();
  const cierra = hs.find((h) => h.s === `${fam}:cierra` && h.n === abre.n)!;
  expect(cierra).toBeTruthy();
  expect(cierra.n).toBe(abre.t);
  expect(cierra.s2 && cierra.s2.length).toBeTruthy();
  expect((cierra.x ?? "").length).toBeGreaterThan(40);
}

/** 40 × 40 × 3: superficie abierta, roca debajo; una bolsa de agua en el nivel 1 (x 4..7, y 9..13) y una galería. */
function cueva(seed = 3, sorpresas = true): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists: 4 });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  m.version++;
  registerSystems(sim, { ...EV, ...(sorpresas ? {} : { caosSorpresas: false as const }) });
  for (let y = 9; y <= 13; y++) for (let x = 4; x <= 7; x++) m.setTile(m.idx(x, y, 1), Tile.Water);
  for (let x = 9; x <= 20; x++) m.setTile(m.idx(x, 11, 1), Tile.Open);
  m.setTile(m.idx(20, 11, 0), Tile.Stair);
  m.setTile(m.idx(20, 11, 1), Tile.Stair);
  for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(14 + a, 20, 0);
  sim.step();
  return sim;
}

/** Cava (9, 11, 1) como el colono 0: la pared (8, 11, 1) separa la galería de la bolsa. */
function cavar(sim: Sim): void {
  const m = sim.map;
  const st = systemsState(sim)!;
  st.digHook?.(0, 0, m.idx(9, 11, 1), 0);
}

describe("sin los disparadores, la partida es la de hoy", () => {
  it("dos días con y sin las sorpresas: misma huella, sin bloque ni flujos", () => {
    const a = cueva(7, true);
    const b = cueva(7, false);
    pasos(a, 2 * TICKS_PER_DAY);
    pasos(b, 2 * TICKS_PER_DAY);
    expect(a.saveHooks.has(SORPRESAS_BLOB)).toBe(false);
    expect([...a.rngs.keys()].some((k) => k === "caos-agua" || k === "caos-comercio")).toBe(false);
    expect(stateHash(a)).toBe(stateHash(b));
  });

  it("cavar lejos del agua no tira ningún dado", () => {
    const sim = cueva();
    const s = sorpresasOf(sim)!;
    s.difHook = (d) => ({ ...d, sudaPct: 100 });
    systemsState(sim)!.digHook?.(0, 0, sim.map.idx(18, 11, 1), 0);
    expect(sim.rngs.has("caos-agua")).toBe(false);
    expect(s.su).toBe(null);
  });
});

describe("D4a: el agua que revienta al cavar", () => {
  it("la roca suda (señal: carta, gota, tarjeta, crónica) y a los días revienta con su porqué", () => {
    const sim = cueva();
    const s = sorpresasOf(sim)!;
    s.difId = () => "clasico";
    s.difHook = (d) => ({ ...d, sudaPct: 100 });
    const m = sim.map;
    expect(aguaOf(sim)!.obras.riesgo(m.idx(9, 11, 1))).toBe(0);
    cavar(sim);
    expect(s.su).not.toBe(null);
    const w = m.idx(8, 11, 1);
    expect(s.su!.w).toBe(w);
    const carta = sim.cards.find((c) => c.source === "caos:suda")!;
    expect(carta.title).toBe(T.suda.titulo);
    expect(carta.porque!.length).toBeGreaterThan(1);
    const ob = aguaOf(sim)!.obras;
    const obj = ob.objetos(1);
    let gota = false;
    for (let k = 0; k < obj.length; k += 4) if (obj[k] === 5 && m.idx(obj[k + 1], obj[k + 2], 1) === w) gota = true;
    expect(gota).toBe(true);
    expect(ob.tileInfo(w)?.aviso?.text).toContain(T.suda.tarjeta);
    expect(tieneCronica(sim, "caos:suda")).toBe(true);
    // Nadie la tapa: "Dejarla".
    sim.apply({ type: "choose", card: carta.id, option: carta.options.length - 1 });
    pasos(sim, 2 * TICKS_PER_DAY + 2 * HORA);
    expect(s.su).toBe(null);
    const rev = sim.cards.find((c) => c.title === T.reventon.titulo)!;
    expect(rev).toBeTruthy();
    expect(rev.porque!.some((l) => l === T.suda.noTapada)).toBe(true);
    expect(m.tiles[w]).not.toBe(Tile.Rock);
    expect(ob.brechas.some((b) => b.pos === w && b.flooded.length > 0)).toBe(true);
    expect(tieneCronica(sim, "caos:suda:cierra")).toBe(true);
    hiloCerrado(sim, "caos:suda");
    expect(muertos(sim)).toBe(0); // clásico: sin muertes en el acto
  });

  it("tapada con piedra en calmo, aguanta; calmo nunca hiere ni mata", () => {
    const sim = cueva();
    const s = sorpresasOf(sim)!;
    s.difId = () => "calmo";
    s.difHook = (d) => ({ ...d, sudaPct: 100 });
    sim.stock.stone = 20;
    cavar(sim);
    const carta = sim.cards.find((c) => c.source === "caos:suda")!;
    expect(carta.options[0]).toBe(T.suda.tapar);
    sim.apply({ type: "choose", card: carta.id, option: 0 });
    expect(sim.stock.stone).toBe(14);
    pasos(sim, 3 * TICKS_PER_DAY + 2 * HORA);
    expect(s.su).toBe(null);
    expect(aguaOf(sim)!.obras.brechas.length).toBe(0);
    expect(sim.map.tiles[sim.map.idx(8, 11, 1)]).toBe(Tile.Rock);
    // Sin tapar, en calmo gotea (sin heridos).
    const b = cueva(5);
    const sb = sorpresasOf(b)!;
    sb.difId = () => "calmo";
    sb.difHook = (d) => ({ ...d, sudaPct: 100 });
    for (let a = 0; a < b.agents.count; a++) b.agents.pos[a] = b.map.idx(9 + a, 11, 1);
    cavar(b);
    const c2 = b.cards.find((c) => c.source === "caos:suda")!;
    b.apply({ type: "choose", card: c2.id, option: c2.options.length - 1 });
    pasos(b, 3 * TICKS_PER_DAY + 2 * HORA);
    expect(b.cards.some((c) => c.title === T.reventon.tituloGotea)).toBe(true);
    expect(muertos(b)).toBe(0);
  });

  it("Desquiciado: quien está junto a la pared puede ahogarse, con su causa", () => {
    const sim = cueva();
    const s = sorpresasOf(sim)!;
    s.difId = () => "caotico";
    s.difHook = (d) => ({ ...d, sudaPct: 100, reventonMataPct: 100 });
    cavar(sim);
    const carta = sim.cards.find((c) => c.source === "caos:suda")!;
    sim.apply({ type: "choose", card: carta.id, option: carta.options.length - 1 });
    pasos(sim, TICKS_PER_DAY - HORA);
    for (let a = 0; a < 2; a++) {
      sim.agents.pos[a] = sim.map.idx(9 + a, 11, 1);
      sim.agents.activity[a] = Activity.Idle;
    }
    s.su!.t1 = sim.tick;
    s.hora();
    expect(muertos(sim)).toBeGreaterThanOrEqual(1);
    const rev = sim.cards.find((c) => c.title === T.reventon.titulo)!;
    expect(rev.gravity).toBe("mala");
  });

  it("guardar con la roca sudando y seguir = no guardar", () => {
    const corre = (guardar: boolean) => {
      let sim = cueva(11);
      const s = sorpresasOf(sim)!;
      s.difHook = (d) => ({ ...d, sudaPct: 100 });
      cavar(sim);
      pasos(sim, HORA * 5 + 3);
      if (guardar) {
        sim = loadSim(saveSim(sim));
        registerSystems(sim, EV);
      }
      pasos(sim, 3 * TICKS_PER_DAY);
      return stateHash(sim);
    };
    expect(corre(true)).toBe(corre(false));
  });
});

describe("D4b: la gran crecida", () => {
  /** Un lugar con río que tenga vega (de las semillas de la prueba de la crecida). */
  function conRio(): { sim: Sim; dias: (n: number) => void } | null {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const sim = new Sim({ w: 64, h: 64, d: 3, seed, colonists: 4, site: CONTRAST_SITES.selva });
      registerSystems(sim, EV);
      const aq = aguaOf(sim)!;
      if (aq.obras.vega().length === 0) continue;
      return {
        sim,
        dias: (n) => {
          for (let d = 0; d < n; d++) {
            sim.tick += TICKS_PER_DAY;
            aq.day();
          }
        },
      };
    }
    return null;
  }

  it("el año de la grande avisa con su carta, cubre más que la vega de siempre y lo cuenta", () => {
    const r = conRio()!;
    expect(r).not.toBe(null);
    const { sim, dias } = r;
    const s = sorpresasOf(sim)!;
    s.difId = () => "clasico";
    s.difHook = (d) => ({ ...d, granPct: 100 });
    const ob = aguaOf(sim)!.obras;
    const normal = ob.vega().length;
    let aviso = false;
    for (let d = 0; d < DAYS_PER_SEASON * 4 * 3 && ob.crecida.state !== 2; d++) {
      dias(1);
      if (ob.crecida.state === 1 && !aviso) {
        aviso = true;
        expect(ob.crecida.g).toBe(1);
        const c = sim.cards.find((k) => k.source === "caos:gran")!;
        expect(c.title).toBe(T.gran.titulo);
        expect(c.porque!.length).toBeGreaterThan(1);
        expect(ob.crecida.tiles.length).toBeGreaterThan(normal);
      }
    }
    expect(aviso).toBe(true);
    expect(ob.crecida.state).toBe(2);
    expect(sim.cards.some((k) => k.title === T.gran.llegaTitulo)).toBe(true);
    hiloCerrado(sim, "caos:gran");
    // Baja el río: sin la marca de la grande.
    dias(20);
    expect(ob.crecida.g).toBe(undefined);
  });

  it("calmo: nadie herido aunque sigan en la vega; Desquiciado: quien sigue puede ahogarse", () => {
    for (const dif of ["calmo", "caotico"] as const) {
      const sim = cueva(9);
      const s = sorpresasOf(sim)!;
      s.difId = () => dif;
      s.difHook = (d) => ({ ...d, granMataPct: dif === "caotico" ? 100 : d.granMataPct });
      const m = sim.map;
      const tiles: number[] = [];
      for (let x = 10; x < 20; x++) tiles.push(m.idx(x, 20, 0));
      for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = tiles[a];
      s.granAviso(tiles, 3);
      const c = sim.cards.find((k) => k.source === "caos:gran")!;
      sim.apply({ type: "choose", card: c.id, option: 1 }); // "Seguir"
      s.granLlega(tiles);
      if (dif === "calmo") expect(muertos(sim)).toBe(0);
      else expect(muertos(sim)).toBe(sim.agents.count);
      const fin = sim.cards.find((k) => k.title === T.gran.llegaTitulo)!;
      expect(fin.porque).toContain(T.gran.noSacaron);
    }
  });
});

/** Una partida con mundo (clanes, comercio, exterior). */
function conMundo(seed = 31) {
  const world = generateWorld(seed);
  const st = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 7, site: siteAt(world, st.x, st.y) });
  registerSystems(sim, EV);
  return sim;
}

/** Suelta una fiera crecida en la superficie (ranura 0 de la fauna). */
function fiera(sim: Sim): number {
  const f = stoneAgeOf(sim)!.fauna;
  const sp = SPECIES.findIndex((d) => d.dangerous && !d.cave);
  f.species[0] = sp;
  f.pos[0] = sim.map.idx(2, 2, 0);
  f.born[0] = sim.tick - FAUNA_GROWN_TICKS - 1;
  return sp;
}

describe("D6a: la caravana atacada en nuestro camino", () => {
  function preparar(dif: "calmo" | "clasico" | "caotico") {
    const sim = conMundo();
    const s = sorpresasOf(sim)!;
    s.difId = () => dif;
    fiera(sim);
    const wm = worldOf(sim)!;
    wm.nextVisit = sim.tick + TICKS_PER_DAY / 2;
    s.dia();
    const c = comercioOf(sim)!.agr.findIndex((l) => !!l);
    return { sim, s, wm, c };
  }
  const visita = (c: number): Visitor => ({ c, k: 0, n: 3, a: [], l: 0, card: -1, o: 0 }) as unknown as Visitor;

  it("la fiera y la visita dan la señal; si nadie sale, ataca a los que vienen y su clan guarda el agravio", () => {
    const { sim, s, c } = preparar("clasico");
    const carta = sim.cards.find((k) => k.source === "caos:caravana")!;
    expect(carta.title).toBe(T.caravana.titulo);
    expect(carta.options).toEqual([T.caravana.salir, T.caravana.solos]);
    expect(tieneCronica(sim, "caos:caravana")).toBe(true);
    sim.apply({ type: "choose", card: carta.id, option: 1 });
    s.llega(visita(c));
    const co = comercioOf(sim)!;
    expect(co.agr[c].some((g) => g.k === "paso")).toBe(true);
    const fin = sim.cards.find((k) => k.source === "caos:caravana" && k.title !== T.caravana.titulo)!;
    expect(fin.porque).toContain(T.caravana.nadieSalio);
    hiloCerrado(sim, "caos:caravana");
  });

  it("calmo: sin daño ni agravio; Desquiciado: muere uno de los que vienen y la escolta puede morir", () => {
    const a = preparar("calmo");
    const ca = a.sim.cards.find((k) => k.source === "caos:caravana")!;
    a.sim.apply({ type: "choose", card: ca.id, option: 1 });
    const v = visita(a.c);
    a.s.llega(v);
    expect(v.n).toBe(3);
    expect(comercioOf(a.sim)!.agr[a.c].some((g) => g.k === "paso")).toBe(false);
    expect(muertos(a.sim)).toBe(0);

    const b = preparar("caotico");
    const cb = b.sim.cards.find((k) => k.source === "caos:caravana")!;
    b.sim.apply({ type: "choose", card: cb.id, option: 1 });
    const v2 = visita(b.c);
    b.s.llega(v2);
    expect(v2.n).toBe(2);

    const e = preparar("caotico");
    e.s.difHook = (d) => ({ ...d, escoltaPct: 100, escoltaMataPct: 100 });
    const ce = e.sim.cards.find((k) => k.source === "caos:caravana")!;
    e.sim.apply({ type: "choose", card: ce.id, option: 0 });
    e.s.llega(visita(e.c));
    expect(muertos(e.sim)).toBe(1);
  });

  it("sin fiera no hay carta; guardar con la fiera rondando y seguir = no guardar", () => {
    const sim = conMundo();
    const s = sorpresasOf(sim)!;
    worldOf(sim)!.nextVisit = sim.tick + TICKS_PER_DAY / 2;
    const f = stoneAgeOf(sim)!.fauna;
    for (let k = 0; k < f.cap; k++) if (f.species[k] < SPECIES.length && SPECIES[f.species[k]].dangerous) f.species[k] = 255;
    s.dia();
    expect(s.ro).toBe(null);
    expect(sim.saveHooks.has(SORPRESAS_BLOB)).toBe(false);

    const corre = (guardar: boolean) => {
      let sim = conMundo(31);
      fiera(sim);
      worldOf(sim)!.nextVisit = sim.tick + TICKS_PER_DAY / 2;
      sorpresasOf(sim)!.dia();
      pasos(sim, HORA * 2);
      if (guardar) {
        sim = loadSim(saveSim(sim));
        registerSystems(sim, EV);
        expect(sorpresasOf(sim)!.ro).not.toBe(null);
      }
      pasos(sim, HORA * 4);
      return stateHash(sim);
    };
    expect(corre(true)).toBe(corre(false));
  });
});

describe("D6b: la pieza vendida que vuelve en manos del enemigo", () => {
  function preparar(dif: "calmo" | "clasico" | "caotico") {
    const sim = conMundo();
    const s = sorpresasOf(sim)!;
    s.difId = () => dif;
    const c = comercioOf(sim)!.agr.findIndex((l) => !!l);
    const autor = sim.agents.nameId[1];
    const pz: PiezaBien = { cat: Cat.Herramienta, f: 0, m: 0, g: 2, w: 0, a: autor, t: 5, p: 0, aj: 0 };
    s.piezaDada(c, pz);
    const ex = exteriorOf(sim)!;
    const q = { h: 77, c, ox: 0, oy: 0, sale: sim.tick, v: 1, n: 8, piedra: 10, mineral: 0, e: 2, x: 0, y: 0, aviso: sim.tick, card: -1 } as Hueste;
    ex.huestes.push(q);
    return { sim, s, q, autor, c };
  }

  it("se recuerda la venta, la hueste que la trae da la señal y en el choque hiere con su porqué", () => {
    const { sim, s, q, autor } = preparar("clasico");
    expect(sim.saveHooks.has(SORPRESAS_BLOB)).toBe(true);
    s.dia();
    const senal = sim.cards.find((k) => k.source === "caos:pieza")!;
    expect(senal.title).toBe(T.pieza.titulo(s.nombrePieza(0, 0)));
    expect(tieneCronica(sim, "caos:pieza:senal")).toBe(true);
    s.choque(q);
    const golpe = sim.cards.find((k) => k.source === "caos:pieza" && k !== senal)!;
    expect(golpe.porque![0]).toBe(T.pieza.hizo(sim.names[autor].split(" ")[0]));
    expect(muertos(sim)).toBe(0);
    hiloCerrado(sim, "caos:pieza");
    // Darles lo que piden no hiere a nadie.
    const b = preparar("clasico");
    b.s.dia();
    b.s.dar(b.q);
    expect(b.s.ph.length).toBe(0);
    expect(b.sim.cards.filter((k) => k.source === "caos:pieza").length).toBe(1);
  });

  it("calmo: se ve, no hiere; Desquiciado: puede matar y hiere a otro; a veces vuelve a casa", () => {
    const a = preparar("calmo");
    a.s.dia();
    a.s.choque(a.q);
    expect(muertos(a.sim)).toBe(0);

    const b = preparar("caotico");
    b.s.difHook = (d) => ({ ...d, piezaMataPct: 100, piezaVuelvePct: 100 });
    const el = elaboracionOf(b.sim)!;
    const antes = el.n;
    b.s.dia();
    b.s.choque(b.q);
    expect(muertos(b.sim)).toBe(1);
    expect(el.n).toBe(antes + 1);
  });

  it("guardar con la pieza en la hueste y seguir = no guardar", () => {
    const corre = (guardar: boolean) => {
      let { sim } = preparar("clasico");
      sorpresasOf(sim)!.dia();
      if (guardar) {
        sim = loadSim(saveSim(sim));
        registerSystems(sim, EV);
        expect(sorpresasOf(sim)!.ph.length).toBe(1);
      }
      pasos(sim, HORA * 3);
      return stateHash(sim);
    };
    expect(corre(true)).toBe(corre(false));
  });
});
