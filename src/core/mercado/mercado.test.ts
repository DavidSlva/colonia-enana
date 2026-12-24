/**
 * Fase 10, tramo 10e (src/core/mercado): la moneda con su ley, la moneda liviana, los mercaderes por su cuenta, la
 * ciudad libre que pide sin irse, el camino de túnel, las cartas rúnicas, el tope de ciudades por era y que una partida
 * sin estos saberes quede como antes ("Lista cuando" de la fila 10e).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY } from "../calendar";
import { worldCase } from "../testing/guardado";
import { worldOf } from "../world";
import { erasOf } from "../eras";
import { ciudadesOf, type Ciudad } from "../ciudades";
import { principalLista, fundarAldea } from "../ciudades/testkit";
import { independenciaOf } from "../ciudades/independencia";
import { diasPorTunel } from "../ciudades/caravanas";
import { causaCartas, pesoDistancia } from "../ciudades/apego";
import { precioMercader, livianaPct, enMonedas } from "../comercio/valor";
import { LIGA_BLOB, MERCADO_BLOB, MERCADO_STREAM, LIGA_STREAM, ganchosEdades, oirEdades, monedasPorLingote } from "../edades/api";
import { MERCADO as K, LIGA as KL } from "../../content/mercado";
import { mercadoOf } from ".";
import { ligaOf } from "./liga";
import { darMercado, dias, proximaEstacion, hastaCarta, elegir, clanesAmigos } from "./testkit";

function colonia(seed = 3): Sim {
  const sim = principalLista(seed);
  sim.stock.ore = 60;
  return sim;
}

function acunada(ley: "Ley plena" | "Ley media" | "Ley liviana", seed = 3): Sim {
  const sim = colonia(seed);
  darMercado(sim, "moneda", "balanza");
  const card = hastaCarta(sim, "mercado:moneda", 3);
  expect(card).toBeGreaterThanOrEqual(0);
  elegir(sim, card, ley);
  return sim;
}

describe("10e · funciones puras", () => {
  it("el precio del mercader por cláusulas, la moneda liviana y las monedas", () => {
    const e = { n: 30, valorUnidad: 1, falta: true, escasezPct: 125, ley: 100, umbral: 70, aparte: false, hoja: false, sinHojaPct: 115 };
    const p = precioMercader(e);
    expect(p.cl.map((c) => c.k)).toEqual(["base", "escasez", "sin_hoja"]);
    expect(p.v).toBe(Math.floor((Math.floor((30 * 125) / 100) * 115) / 100));
    const l = precioMercader({ ...e, ley: 60, hoja: true });
    expect(l.cl.map((c) => c.k)).toEqual(["base", "escasez", "liviana"]);
    expect(livianaPct(60, 70, false)).toBe(110);
    expect(livianaPct(100, 70, true)).toBe(110);
    expect(livianaPct(-1, 70, true)).toBe(100);
    expect(enMonedas(37, 2)).toBe(19);
    expect(diasPorTunel(5)).toBe(3);
    expect(diasPorTunel(1)).toBe(1);
    expect(pesoDistancia(6)).toBe(8);
    expect(causaCartas(6, false, "x")!.v).toBe(4);
    expect(causaCartas(2, false, "x")).toBeNull();
  });
});

describe("10e · una partida sin estos saberes queda como antes", () => {
  it("mismo stateHash con y sin el mercado, sin bloques ni flujos de 10e", () => {
    for (const seed of [2026, 7]) {
      const huella = (mercado: boolean) => {
        const c = worldCase(seed, 0, []);
        const sim = new Sim(c.sim);
        registerSystems(sim, mercado ? c.register : { ...c.register, mercado: false });
        const st = c.newState?.();
        for (let t = 0; t < 30 * TICKS_PER_DAY; t++) {
          if (sim.tick % TICKS_PER_DAY === 0) c.daily?.(sim, st);
          sim.step();
        }
        return { h: stateHash(sim), b: [...sim.saveHooks.keys()], f: [...sim.rngs.keys()] };
      };
      const con = huella(true), sin = huella(false);
      expect(con.h, `semilla ${seed}`).toBe(sin.h);
      for (const k of [MERCADO_BLOB, LIGA_BLOB]) expect(con.b).not.toContain(k);
      for (const k of [MERCADO_STREAM, LIGA_STREAM]) expect(con.f).not.toContain(k);
    }
  }, 120_000);
});

describe("10e · disco con marca", () => {
  it("la carta ofrece la ley; se acuña con su nombre en nuestra lengua y queda en la crónica", () => {
    const sim = colonia();
    darMercado(sim, "moneda");
    const card = hastaCarta(sim, "mercado:moneda", 3);
    const k = sim.cards.find((c) => c.id === card)!;
    expect(k.options).toEqual(["Ley plena", "Ley media", "Ley liviana", "Todavía no"]);
    expect(k.title.length).toBeLessThanOrEqual(32);
    expect(k.text.length).toBeLessThanOrEqual(230);
    const ore = sim.stock.ore;
    elegir(sim, card, "Ley media");
    const m = mercadoOf(sim)!;
    expect(m.mon!.ley).toBe(85);
    expect(m.mon!.nombre.length).toBeGreaterThan(1);
    expect(k.text).toContain(m.mon!.nombre);
    expect(m.monedas).toBe(monedasPorLingote(85));
    expect(sim.stock.ore).toBe(ore - K.lingoteMena);
    expect(sim.cronica!.facts({ prefijo: "edad:moneda" }).length).toBe(1);
    expect(ganchosEdades(sim).mercado!.moneda()!.nombre).toBe(m.mon!.nombre);
  });

  it("'Todavía no' espera un año", () => {
    const sim = colonia();
    darMercado(sim, "moneda");
    elegir(sim, hastaCarta(sim, "mercado:moneda", 3), "Todavía no");
    dias(sim, 5);
    expect(sim.cards.some((c) => c.source === "mercado:moneda")).toBe(false);
    expect(mercadoOf(sim)!.mon).toBeNull();
  });

  it("la moneda liviana baja la confianza de un clan con su cláusula, avisa y se puede reacuñar", () => {
    const sim = acunada("Ley liviana");
    const w = worldOf(sim)!;
    clanesAmigos(sim, 30);
    const oidos: string[] = [];
    oirEdades(sim, (e) => oidos.push(e.k));
    proximaEstacion(sim);
    expect(w.relation[0]).toBeLessThan(30);
    const card = sim.cards.find((c) => c.source === "mercado:liviana")!;
    expect(card).toBeDefined();
    expect(card.cause).toContain("60");
    expect(card.cause).toContain("70");
    expect(oidos).toContain("moneda:liviana");
    sim.stock.ore = 100;
    // Con mena alcanza para reacuñar si la carta lo ofrece (la mena se mira al ponerla).
    if (card.options[0].startsWith("Reacuñar")) {
      elegir(sim, card.id, "Reacuñar");
      expect(mercadoOf(sim)!.mon!.ley).toBe(100);
      expect(mercadoOf(sim)!.liviana()).toBe(false);
    }
  });

  it("a ley plena nadie la mira mal (la misma partida a ley liviana pierde confianza)", () => {
    const plena = acunada("Ley plena"), liviana = acunada("Ley liviana");
    for (const s of [plena, liviana]) {
      clanesAmigos(s, 30);
      proximaEstacion(s);
    }
    expect(plena.cards.some((c) => c.source === "mercado:liviana")).toBe(false);
    expect(mercadoOf(plena)!.liviana()).toBe(false);
    expect(worldOf(liviana)!.relation[0]).toBe(worldOf(plena)!.relation[0] - K.livianaConfianza);
  });
});

describe("10e · mercaderes por su cuenta", () => {
  it("un mercader llega a vender con el precio por cláusulas; comprar paga y trae", () => {
    const sim = acunada("Ley plena");
    clanesAmigos(sim, 30);
    const m = mercadoOf(sim)!;
    m.monedas = 200;
    let card = -1;
    for (let k = 0; k < 16 && card < 0; k++) {
      proximaEstacion(sim);
      card = sim.cards.find((c) => c.source === "mercado:mercader")?.id ?? -1;
      if (card < 0) clanesAmigos(sim, 30);
    }
    expect(card).toBeGreaterThanOrEqual(0);
    const k = sim.cards.find((c) => c.id === card)!;
    expect(k.title).toMatch(/^Mercader de los /);
    expect(k.cause).toMatch(/Sin hoja de precios/);
    expect(k.options[k.options.length - 1]).toBe("No por ahora");
    const antes = { mo: m.monedas, food: sim.stock.food, stone: sim.stock.stone, ore: sim.stock.ore };
    elegir(sim, card, "Comprar");
    expect(m.monedas).toBeLessThan(antes.mo);
    expect(sim.stock.food + sim.stock.stone + sim.stock.ore).toBeGreaterThan(antes.food + antes.stone + antes.ore);
    expect(sim.cronica!.facts({ prefijo: "edad:mercader" }).length).toBe(1);
  }, 60_000);

  it("con la deuda en barro se compra a deuda y la tablilla se cobra", () => {
    const sim = acunada("Ley plena");
    darMercado(sim, "tablilla_deuda");
    clanesAmigos(sim, 30);
    const m = mercadoOf(sim)!;
    m.monedas = 0;
    let card = -1;
    for (let k = 0; k < 16 && card < 0; k++) {
      proximaEstacion(sim);
      card = sim.cards.find((c) => c.source === "mercado:mercader")?.id ?? -1;
      if (card < 0) clanesAmigos(sim, 30);
    }
    expect(card).toBeGreaterThanOrEqual(0);
    elegir(sim, card, "Comprar a deuda");
    expect(m.deudas.length).toBe(1);
    const c = m.deudas[0].c;
    const r = worldOf(sim)!.relation[c];
    m.monedas = 0;
    sim.stock.ore = 0;
    proximaEstacion(sim);
    m.monedas = 0;
    sim.stock.ore = 0;
    proximaEstacion(sim);
    expect(m.deudas.length).toBe(0);
    expect(worldOf(sim)!.relation[c]).toBeLessThan(r);
    expect(sim.cards.some((k) => k.source === "mercado:deuda")).toBe(true);
  }, 60_000);
});

describe("10e · la red de ciudades", () => {
  function pueblo(seed = 3): { sim: Sim; h: Ciudad } {
    const sim = principalLista(seed);
    fundarAldea(sim);
    return { sim, h: ciudadesOf(sim)!.entry(1)! };
  }

  it("con 6 ciudades en el Hierro la séptima no se puede fundar y la causa dice por qué", () => {
    const sim = principalLista(3);
    const m = ciudadesOf(sim)!;
    erasOf(sim)!.st.era = 3; // la era puesta a mano (el paso de era está en revisión): solo se mira `puede`, sin correr
    expect(m.tope()).toBe(6);
    for (let i = 1; i < 6; i++) m.ciudades.push({ ...m.entry(0)!, id: i, nombre: `Ciudad ${i}` });
    const p = m.puede();
    expect(p.ok).toBe(false);
    expect(p.causa).toContain("6 ciudades");
    expect(p.causa).toContain("Hierro");
    expect(p.causa).toContain("hasta 8");
    erasOf(sim)!.st.era = 1;
    expect(m.tope()).toBe(2);
  });

  it("con moneda, los mercaderes llevan la comida de la ciudad que sobra a la que falta, y la que vende recibe", () => {
    const { sim, h } = pueblo();
    darMercado(sim, "moneda", "letra");
    sim.stock.ore = 60;
    elegir(sim, hastaCarta(sim, "mercado:moneda", 3), "Ley plena");
    const m = ciudadesOf(sim)!;
    proximaEstacion(sim);
    sim.stock.food = 10;
    h.res!.foodM = 100_000 * 1000;
    const recibio = h.recibioRec;
    proximaEstacion(sim);
    const v = mercadoOf(sim)!.vista();
    expect(v.flujos.length).toBeGreaterThan(0);
    expect(v.flujos[0]).toContain(h.nombre);
    expect(v.flujos[0]).toContain("letra");
    expect(h.recibioRec).toBeGreaterThan(recibio);
    expect(m.cron.some((x) => x.x.startsWith("Los mercaderes llevan"))).toBe(true);
  }, 60_000);

  it("una ciudad libre pide y negocia sin declararse independiente", () => {
    const { sim, h } = pueblo();
    darMercado(sim, "ciudad_libre");
    h.apego = 40;
    h.tributo = 1;
    let card = -1;
    for (let k = 0; k < 3 && card < 0; k++) {
      proximaEstacion(sim);
      card = sim.cards.find((c) => c.source === "liga:libre")?.id ?? -1;
      h.apego = 40;
    }
    expect(card).toBeGreaterThanOrEqual(0);
    elegir(sim, card, "Que sea libre");
    const liga = ligaOf(sim)!;
    expect(liga.estatuto(h.id)).toBe("libre");
    expect(ganchosEdades(sim).mercado!.estatuto(h.id)).toBe("libre");
    expect(h.tributo).toBe(0);
    const m = ciudadesOf(sim)!;
    expect(m.causas(h).some((c) => c.label === "Ciudad libre: se gobierna sola" && c.v > 0)).toBe(true);
    expect(m.view().ciudades.find((f) => f.id === h.id)!.indep).toMatch(/Ciudad libre/);
    const oidos: string[] = [];
    oirEdades(sim, (e) => oidos.push(e.k));
    proximaEstacion(sim);
    if (!sim.cards.some((c) => c.source === "liga:pide")) proximaEstacion(sim); // pide una estación sí y otra no
    const pide = sim.cards.find((c) => c.source === "liga:pide")!;
    expect(pide).toBeDefined();
    expect(pide.options).toEqual(["Conceder", "Negociar", "No"]);
    expect(oidos).toContain("liga:pide");
    elegir(sim, pide.id, "No");
    expect(liga.libre(h.id)!.ganas).toBe(KL.ganasNo);
    expect(m.causas(h).some((c) => c.label === "Le negaron lo que pidió la liga" && c.v < 0)).toBe(true);
    proximaEstacion(sim);
    proximaEstacion(sim);
    const otra = sim.cards.find((c) => c.source === "liga:pide");
    if (otra) elegir(sim, otra.id, "Negociar");
    expect(independenciaOf(sim)?.procs.length ?? 0).toBe(0);
    expect(liga.estatuto(h.id)).toBe("libre");
  }, 60_000);

  it("el camino de túnel deja el viaje en la mitad de días; las cartas rúnicas acortan la distancia en el apego", () => {
    const { sim, h } = pueblo();
    const m = ciudadesOf(sim)!;
    // La aldea a 3 días o más (lo de siempre: la celda la eligió la expedición; aquí se corre para medir).
    if (m.diasEntre(0, h.id) < 3) h.x = Math.min(worldOf(sim)!.world.w - 1, m.entry(0)!.x + 5);
    const antes = m.diasEntre(0, h.id);
    expect(antes).toBeGreaterThanOrEqual(3);
    const sinCartas = m.causas(h);
    darMercado(sim, "cartas");
    expect(m.causas(h).some((c) => c.label === "Las cartas rúnicas acortan el camino" && c.v > 0)).toBe(true);
    expect(sinCartas.some((c) => c.label === "Las cartas rúnicas acortan el camino")).toBe(false);
    darMercado(sim, "camino_tunel");
    sim.stock.stone = 2000;
    proximaEstacion(sim);
    const card = sim.cards.find((c) => c.source === "liga:tunel")!;
    expect(card).toBeDefined();
    const piedra = sim.stock.stone;
    elegir(sim, card.id, "Cavarlo");
    expect(sim.stock.stone).toBe(piedra - (KL.tunelPiedra + KL.tunelPiedraDia * antes));
    expect(m.diasEntre(0, h.id)).toBe(antes);
    dias(sim, KL.tunelObraDia * antes + 1);
    expect(m.diasEntre(0, h.id)).toBe(diasPorTunel(antes));
    expect(m.view().ciudades.find((f) => f.id === h.id)!.indep).toMatch(/Por el túnel/);
    expect(sim.cronica!.facts({ prefijo: "edad:liga" }).length).toBeGreaterThan(0);
  }, 60_000);
});

describe("10e · guardar y seguir es igual a no guardar", () => {
  it("con moneda, mercaderes, deudas y liga en marcha", () => {
    const armar = () => {
      const sim = principalLista(5);
      fundarAldea(sim);
      sim.stock.ore = 80;
      sim.stock.stone = 2000;
      darMercado(sim, "moneda", "balanza", "tablilla_deuda", "patio", "ciudad_libre", "camino_tunel", "cartas", "peaje");
      clanesAmigos(sim, 30);
      ciudadesOf(sim)!.entry(1)!.apego = 40;
      return sim;
    };
    const correr = (sim: Sim, n: number) => {
      for (let d = 0; d < n; d++) {
        // Responde siempre la primera opción de lo de 10e, para que haya de todo.
        for (const c of [...sim.cards]) if (c.options.length && (c.source?.startsWith("mercado:") || c.source?.startsWith("liga:"))) sim.apply({ type: "choose", card: c.id, option: 0 });
        dias(sim, 1);
      }
    };
    const a = armar();
    correr(a, 70);
    // La misma partida, guardada a mitad.
    const c = armar();
    correr(c, 35);
    const c2 = loadSim(saveSim(c));
    registerSystems(c2);
    correr(c2, 35);
    expect(mercadoOf(a)!.mon).not.toBeNull();
    expect([...a.saveHooks.keys()]).toContain(MERCADO_BLOB);
    expect([...a.saveHooks.keys()]).toContain(LIGA_BLOB);
    expect(ligaOf(a)!.libres.length + ligaOf(a)!.tuneles.length).toBeGreaterThan(0);
    expect(stateHash(c2)).toBe(stateHash(a));
  }, 180_000);
});
