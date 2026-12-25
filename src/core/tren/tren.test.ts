/**
 * Fase 11, tramo 11e (src/core/tren): el túnel de vapor y el tren (un cuarto de los días), el tren que se atrasa solo
 * con causa, el telégrafo (noticias el mismo día, precios iguales con su "¿Por qué este precio?", rumores sin deformar,
 * apego), el tope de doce ciudades y que una partida sin estos saberes quede como antes ("Lista cuando" de la fila 11e).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "../calendar";
import { worldCase } from "../testing/guardado";
import { worldOf } from "../world";
import { erasOf } from "../eras";
import { ciudadesOf } from "../ciudades";
import { principalLista } from "../ciudades/testkit";
import { caminoHook, encadenarCamino, peligroExtra, diasPorTunel } from "../ciudades/caravanas";
import { apegoExtra, encadenarApego, causaTelegrafo, pesoDistancia, type CausaApego } from "../ciudades/apego";
import { exteriorOf } from "../exterior";
import { TREN_BLOB, TREN_STREAM, diasViaje, precioUnido, ganchosIndustria, medirPruebaIndustria, oirIndustria } from "../industria/api";
import { TREN as K, TREN_TXT as T } from "../../content/tren";
import { cellDistance } from "../world/eval";
import { trenOf, precioComida, type TrenModule } from ".";
import { darTren, pueblo, dias } from "./testkit";

function crudo(sim: Sim, a: number, b: number): number {
  const m = ciudadesOf(sim)!;
  const ca = m.entry(a)!, cb = m.entry(b)!;
  return Math.max(1, cellDistance(ca.x, ca.y, cb.x, cb.y));
}

/** Una vía ya hecha (con hilo si se pide), sin esperar la obra. */
function unir(t: TrenModule, a: number, b: number, hilo = false): void {
  t.registrar();
  t.lineas.push({ a, b, fin: 0, hecho: 1, hiloFin: hilo ? 0 : -1, hilo: hilo ? 1 : 0 });
}

describe("11e · funciones puras y ganchos encadenados", () => {
  it("el precio por comida por cabeza, el telégrafo en el apego y los ganchos que no rompen al anterior", () => {
    expect(precioComida(K.precioParejo)).toBe(100);
    expect(precioComida(0)).toBe(K.precioMax);
    expect(precioComida(1000)).toBe(K.precioMin);
    expect(precioComida(5)).toBeGreaterThan(precioComida(30));
    expect(causaTelegrafo(8, [], "x")!.v).toBe(pesoDistancia(8));
    expect(causaTelegrafo(8, [{ k: "distancia", label: "cartas", v: 6 }], "x")!.v).toBe(pesoDistancia(8) - 6);
    expect(causaTelegrafo(2, [], "x")).toBeNull();
    const o = {};
    caminoHook.set(o, (_a, _b, d) => diasPorTunel(d));
    encadenarCamino(o, (_a, _b, d, antes) => Math.min(antes, diasViaje(d, "vapor")));
    expect(caminoHook.get(o)!(0, 1, 8)).toBe(2);
    const p = {};
    encadenarCamino(p, (_a, _b, _d, antes) => antes);
    expect(caminoHook.get(p)!(0, 1, 7)).toBe(7);
    const q = {};
    apegoExtra.set(q, () => [{ k: "favor", label: "liga", v: 3 }]);
    encadenarApego(q, (_c, _d, antes: readonly CausaApego[]) => [{ k: "favor", label: `tras ${antes.length}`, v: 1 }]);
    expect(apegoExtra.get(q)!(1, 5).map((c) => c.label)).toEqual(["liga", "tras 1"]);
  });
});

describe("11e · una partida sin estos saberes queda como antes", () => {
  it("mismo stateHash con y sin el tren, sin bloque ni flujo", () => {
    for (const seed of [2026, 7]) {
      const huella = (tren: boolean) => {
        const c = worldCase(seed, 0, []);
        const sim = new Sim(c.sim);
        registerSystems(sim, tren ? c.register : { ...c.register, tren: false });
        const st = c.newState?.();
        for (let t = 0; t < 30 * TICKS_PER_DAY; t++) {
          if (sim.tick % TICKS_PER_DAY === 0) c.daily?.(sim, st);
          sim.step();
        }
        return { h: stateHash(sim), b: [...sim.saveHooks.keys()], f: [...sim.rngs.keys()] };
      };
      const con = huella(true), sin = huella(false);
      expect(con.h, `semilla ${seed}`).toBe(sin.h);
      expect(con.b).not.toContain(TREN_BLOB);
      expect(con.f).not.toContain(TREN_STREAM);
    }
  }, 120_000);
});

describe("11e · túnel de vapor y tren", () => {
  it("la carta propone el túnel; hecho, envíos y caravanas van a un cuarto de los días y el apego lo nota", () => {
    const { sim, h } = pueblo();
    const m = ciudadesOf(sim)!;
    const antes = m.diasEntre(0, h.id);
    expect(antes).toBeGreaterThanOrEqual(4);
    const apegoAntes = m.causas(h).find((c) => c.k === "distancia")?.v ?? 0;
    expect(apegoAntes).toBeLessThan(0);
    const oidos: string[] = [];
    oirIndustria(sim, (e) => oidos.push(e.k));
    darTren(sim, "tunel_vapor");
    const fin = (Math.floor(sim.tick / TICKS_PER_SEASON) + 1) * TICKS_PER_SEASON + TICKS_PER_DAY;
    while (sim.tick < fin) sim.step();
    const card = sim.cards.find((c) => c.source === "tren:tunel")!;
    expect(card).toBeDefined();
    expect(card.options).toEqual(["Cavarlo", "Ahora no"]);
    expect(card.text).toContain(h.nombre);
    expect(card.title.length).toBeLessThanOrEqual(32);
    const t = trenOf(sim)!;
    const k = t.costo(crudo(sim, 0, h.id));
    const piedra = sim.stock.stone, mena = sim.stock.ore;
    sim.apply({ type: "choose", card: card.id, option: 0 });
    expect(sim.stock.stone).toBe(piedra - k.piedra);
    expect(sim.stock.ore).toBe(mena - k.mena);
    expect(m.diasEntre(0, h.id)).toBe(antes);
    expect(m.view().ciudades.find((f) => f.id === h.id)!.indep).toMatch(/Túnel de vapor/);
    dias(sim, k.obra + 1);
    const cuarto = diasViaje(crudo(sim, 0, h.id), "vapor");
    expect(m.diasEntre(0, h.id)).toBe(cuarto);
    expect(cuarto).toBeLessThanOrEqual(Math.ceil(antes / 4));
    expect(sim.cards.some((c) => c.source === "tren:abierto")).toBe(true);
    expect(oidos).toContain("tunel:abierto");
    expect(sim.cronica!.facts({ prefijo: "ind:tren" }).length).toBeGreaterThan(0);
    expect(m.view().ciudades.find((f) => f.id === h.id)!.indep).toMatch(/En tren/);
    // Un envío viaja por el túnel: la caravana tarda un cuarto.
    sim.stock.food = 3000;
    sim.apply({ type: "ciudad", act: "envio", id: 0, a: h.id, comida: 20, piedra: 0 });
    const car = m.caravanas[m.caravanas.length - 1];
    expect(car.a).toBe(h.id);
    expect(car.dias).toBe(cuarto);
    // El apego por distancia ya casi no pesa.
    expect(m.causas(h).find((c) => c.k === "distancia")?.v ?? 0).toBeGreaterThan(apegoAntes);
    expect(ganchosIndustria(sim).tren!.dias(h.id)).toBe(cuarto);
  }, 60_000);

  it("encadena con el camino de túnel de la 10e: gana el más corto", () => {
    const { sim, h } = pueblo();
    const m = ciudadesOf(sim)!;
    const d = crudo(sim, 0, h.id);
    caminoHook.get(sim); // el de la liga, ya instalado
    expect(m.diasEntre(0, h.id)).toBe(d);
    unir(trenOf(sim)!, 0, h.id);
    expect(m.diasEntre(0, h.id)).toBe(diasViaje(d, "vapor"));
  });

  it("la red: dos túneles encadenados llevan de la primera a la tercera", () => {
    const { sim, h } = pueblo();
    const m = ciudadesOf(sim)!;
    const p = m.entry(0)!;
    m.ciudades.push({ ...h, id: 2, nombre: "Tercera", x: Math.min(worldOf(sim)!.world.w - 1, p.x + 12), y: p.y, res: h.res, fijos: [], pet: null });
    const t = trenOf(sim)!;
    unir(t, 0, h.id);
    unir(t, h.id, 2);
    expect(t.enTren(0, 2)).toBe(diasViaje(crudo(sim, 0, h.id), "vapor") + diasViaje(crudo(sim, h.id, 2), "vapor"));
    expect(m.diasEntre(0, 2)).toBeLessThanOrEqual(crudo(sim, 0, 2));
  });

  it("el tren no se atrasa sin causa; con una hueste en la vía se atrasa con su causa", () => {
    const { sim, h } = pueblo();
    const m = ciudadesOf(sim)!;
    const t = trenOf(sim)!;
    unir(t, 0, h.id);
    const l = t.lineas[0];
    const w = worldOf(sim)!.world;
    // Fuera del invierno y sin hueste: ninguna causa, ningún atraso.
    while (Math.floor((sim.tick % (4 * TICKS_PER_SEASON)) / TICKS_PER_SEASON) === 3) sim.step();
    expect(t.causaAtraso(l)).toBeNull();
    for (let d = 0; d < 10; d++) {
      sim.apply({ type: "ciudad", act: "envio", id: 0, a: h.id, comida: 5, piedra: 0 });
      dias(sim, 1);
    }
    expect(t.atrasos).toBe(0);
    expect(sim.rngs.has(TREN_STREAM)).toBe(false);
    // Una hueste cerca de la vía.
    peligroExtra.set(w, () => ({ ppm: 1, causa: "hueste:x" }));
    expect(t.causaAtraso(l)).toBe(T.causaHueste);
    const oidos: string[] = [];
    oirIndustria(sim, (e) => oidos.push(e.causa));
    let antes = -1, despues = -1;
    for (let d = 0; d < 40 && t.atrasos === 0; d++) {
      sim.apply({ type: "ciudad", act: "envio", id: 0, a: h.id, comida: 5, piedra: 0 });
      const car = m.caravanas[m.caravanas.length - 1];
      antes = car.llega;
      dias(sim, 1);
      despues = car.llega;
    }
    expect(t.atrasos).toBeGreaterThan(0);
    expect(despues).toBe(antes + TICKS_PER_DAY);
    expect(oidos.some((c) => c.includes(T.causaHueste))).toBe(true);
    peligroExtra.delete(w);
  }, 60_000);
});

describe("11e · telégrafo", () => {
  it("el hilo se tiende solo; una noticia de la hija llega el mismo día; la primera va a la crónica", () => {
    const { sim, h } = pueblo();
    const m = ciudadesOf(sim)!;
    const t = trenOf(sim)!;
    unir(t, 0, h.id);
    darTren(sim, "telegrafo");
    expect(medirPruebaIndustria(sim, "rayo_telegrafo")?.ok).toBe(false);
    const mena = sim.stock.ore;
    dias(sim, 1);
    expect(sim.stock.ore).toBe(mena - K.hiloMena);
    dias(sim, K.hiloDias + 1);
    expect(t.telegrafoEntre(0, h.id)).toBe(true);
    expect(ganchosIndustria(sim).tren!.telegrafo(h.id)).toBe(true);
    expect(medirPruebaIndustria(sim, "rayo_telegrafo")?.ok).toBe(true);
    // Sin hilo la noticia esperaría la mitad de los días de viaje; con hilo, carta ya.
    const tick = sim.tick;
    m.noticia(h, "Nació un niño", "En la aldea nació un niño.", "buena");
    const k = sim.cards.find((c) => c.title === "Nació un niño")!;
    expect(k).toBeDefined();
    expect(k.tick).toBe(tick);
    expect(k.cause).toBe(T.porqueHilo(h.nombre));
    expect(sim.cronica!.facts({ prefijo: "ind:tren" }).some((f) => JSON.stringify(f.text).includes("primera palabra"))).toBe(true);
    // La petición también llega el mismo día.
    h.pet = { tipo: "fiesta", estado: 0, llega: sim.tick + 5 * TICKS_PER_DAY, card: -1, en: -1, causa: "" };
    dias(sim, 1);
    expect(h.pet === null || h.pet.llega <= sim.tick).toBe(true);
  }, 60_000);

  it("los precios de las ciudades unidas se igualan con su '¿Por qué este precio?'", () => {
    const { sim, h } = pueblo();
    const m = ciudadesOf(sim)!;
    const t = trenOf(sim)!;
    sim.stock.food = 10;
    h.res!.foodM = 100_000 * 1000;
    const solo = t.precioDelDia(m.actual), suyo = t.precioDelDia(h.id);
    expect(solo).toBeGreaterThan(suyo);
    expect(t.porquePrecio(h.id).length).toBe(1);
    unir(t, 0, h.id, true);
    const dia = t.precioDelDia(m.actual);
    expect(dia).toBe(precioUnido(solo, suyo));
    expect(t.precioDelDia(h.id)).toBe(dia);
    const porque = t.porquePrecio(h.id);
    expect(porque.length).toBe(3);
    expect(porque[2]).toContain(String(dia));
    expect(porque[2]).toContain("telégrafo");
    expect(m.view().ciudades.find((f) => f.id === h.id)!.indep).toContain(`comida a ${dia}`);
  });

  it("con hilo el apego deja de sufrir la distancia; sin hilo, no", () => {
    const { sim, h } = pueblo();
    const m = ciudadesOf(sim)!;
    const t = trenOf(sim)!;
    expect(m.causas(h).some((c) => c.label === T.cTelegrafo)).toBe(false);
    unir(t, 0, h.id, true);
    const cs = m.causas(h);
    const dist = cs.filter((c) => c.k === "distancia").reduce((a, c) => a + c.v, 0);
    expect(dist).toBe(0);
  });

  it("lo que pasa fuera cerca de la hija llega por el hilo sin deformar", () => {
    const { sim, h } = pueblo();
    const t = trenOf(sim)!;
    const ex = exteriorOf(sim);
    if (!ex) return;
    unir(t, 0, h.id, true);
    darTren(sim, "telegrafo");
    ex.hechos.push({ id: 99_999, k: 1 as never, t: sim.tick, fin: -1, r: 0, x: h.x, y: h.y, a: 0, b: -1, n: 37, cz: 0 as never, cx: "el invierno largo" });
    dias(sim, 1);
    expect(t.oidos).toContain(99_999);
    expect(t.rumores[t.rumores.length - 1]).toContain("37");
    expect(t.rumores[t.rumores.length - 1]).toContain("el invierno largo");
    expect(t.rumores[t.rumores.length - 1]).toContain(h.nombre);
  }, 60_000);
});

describe("11e · el tope de doce", () => {
  it("con 12 ciudades la 13.ª no se funda y la carta dice por qué, también con el tren", () => {
    const sim = principalLista(3);
    const m = ciudadesOf(sim)!;
    erasOf(sim)!.st.era = 6; // el Vapor puesto a mano (11h lo hará real): solo se mira la carta, sin correr
    expect(m.tope()).toBe(12);
    for (let i = 1; i < 12; i++) m.ciudades.push({ ...m.entry(0)!, id: i, nombre: `Ciudad ${i}` });
    const w = worldOf(sim)!.world;
    darTren(sim, "tunel_vapor");
    sim.apply({ type: "ciudad", act: "expedicion", x: Math.min(w.w - 1, m.entry(0)!.x + 3), y: m.entry(0)!.y });
    const k = sim.cards.find((c) => c.title === "No hay expedición")!;
    expect(k).toBeDefined();
    expect(k.text).toContain("12 ciudades");
    expect(k.text).toContain("Vapor");
    expect(k.text).toContain(T.topeTren);
    expect(m.ciudades.length).toBe(12);
  });
});

describe("11e · guardar y seguir es igual a no guardar", () => {
  it("con túnel en obra, hilo y cartas", () => {
    const armar = () => {
      const { sim } = pueblo(5);
      darTren(sim, "tunel_vapor", "telegrafo");
      return sim;
    };
    const correr = (sim: Sim, n: number) => {
      for (let d = 0; d < n; d++) {
        for (const c of [...sim.cards]) if (c.options.length && c.source?.startsWith("tren:")) sim.apply({ type: "choose", card: c.id, option: 0 });
        dias(sim, 1);
      }
    };
    const a = armar();
    correr(a, 80);
    const c = armar();
    correr(c, 40);
    const c2 = loadSim(saveSim(c));
    registerSystems(c2);
    correr(c2, 40);
    expect([...a.saveHooks.keys()]).toContain(TREN_BLOB);
    expect(trenOf(a)!.lineas.length).toBeGreaterThan(0);
    expect(stateHash(c2)).toBe(stateHash(a));
  }, 180_000);
});
