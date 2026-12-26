/**
 * Sequías, parte 4: "El vecino con hambre" (decisión "Sequías, parte 4" en docs/decisiones.md). Un clan con la hambruna
 * de la sequía que nos guarda rencor o al que le negamos comida viene por la despensa (en Desquiciado basta belicoso; en
 * calmo nunca); la negativa que nadie eligió pesa PESO_NEGATIVA_SIN_RESPUESTA; el hambre de ellos suma a las ganas de
 * guerra solo con un pleito previo; todo en el hilo de la sequía; guardar y seguir.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { worldCase, checkSaveResume } from "../testing/guardado";
import { worldOf } from "../world";
import { exteriorOf, ASALTO_COMIDA } from "../exterior";
import { comercioOf } from "../comercio";
import { revisarVoz } from "../testing/voz";
import { ASALTO } from "../../content/sequia";
import { GUERRA_POR_DIFICULTAD, type DificultadId } from "../../content/dificultad";
import { partesDe, razonDe, razonDeHambre, type EntornoClan } from "../guerra/ganas";
import { forzarSequia, sequiaOf } from ".";
import { secarVecino, asaltoDeVecino, PESO_NEGATIVA_SIN_RESPUESTA } from "./vecinos";

const D = TICKS_PER_DAY;

function partida(seed: number, dificultad?: DificultadId) {
  const c = worldCase(seed, 0, []);
  const sim = new Sim(c.sim);
  registerSystems(sim, { ...(c.register ?? {}), ...(dificultad ? { dificultad } : {}) });
  const dias = (n: number) => {
    for (let t = 0; t < n * D; t++) sim.step();
  };
  return { sim, dias };
}

/** Partida con sequía, comida de sobra y el clan vecino con hambre: devuelve el clan. */
function conVecinoSeco(seed: number, dificultad?: DificultadId) {
  const p = partida(seed, dificultad);
  p.dias(3);
  forzarSequia(p.sim, 1, 1, 60);
  p.sim.stock.food = p.sim.agents.alive * 40;
  const c = secarVecino(p.sim);
  expect(c).toBeGreaterThanOrEqual(0);
  exteriorOf(p.sim)!.ofertas = exteriorOf(p.sim)!.ofertas.filter((o) => o.c !== c);
  return { ...p, c };
}

function entorno(o: Partial<EntornoClan> = {}): EntornoClan {
  return {
    nombre: "Durnak", agravio: null, agravioGuerra: [], sangre: null, rencor: null, contacto: false, riqueza: 0, leFalta: null, apinado: false,
    belicoso: false, paz: 0, ansiaRiqueza: 0, hambre: false, otraGuerra: null, marchan: false, fe: [], confianza: 0, dependencia: { n: 0, que: "" },
    parientes: 0, prendas: 0, tregua: 0, fuerzaVista: null, peso: 0, ajena: null, compra: 0, ...o,
  };
}

describe("Sequías, parte 4: quién puede venir por la despensa", () => {
  it("sin sequía nadie: ni asalto, ni hambre en las ganas, y la estación no gasta azar de más", () => {
    const { sim, dias } = partida(3);
    dias(2);
    const s = sequiaOf(sim)!;
    const w = worldOf(sim)!;
    for (const c of w.world.clans) {
      expect(s.vecinos.asalto(c.id)).toBeNull();
      expect(s.vecinos.hambreDe(c.id)).toBeNull();
    }
    const ex = exteriorOf(sim)!;
    const antes = sim.stream("exterior").getState();
    expect(ex.planearAsalto(true)).toBeNull();
    expect(sim.stream("exterior").getState()).toEqual(antes);
  }, 60_000);

  it("clásico: el hambre sola no basta; con la negativa elegida sí (pesa entero y la carta lo dice)", () => {
    const { sim, c } = conVecinoSeco(5);
    const v = sequiaOf(sim)!.vecinos;
    const co = comercioOf(sim)!;
    const ex = exteriorOf(sim)!;
    // Sin rencor anotado ni agravio (los de la historia y del trato fuera), el hambre sola no los trae.
    ex.rencores = ex.rencores.filter((r) => !(r.a === c && r.b === -1));
    co.agr[c] = [];
    expect(v.conHambre(c)).toBe(true);
    expect(v.asalto(c)).toBeNull();
    v.tratar(c, "negar");
    expect(v.trato(c).solas).toBe(0);
    expect(v.trato(c).negadoE).toBe(sim.tick);
    expect(v.pesoNegativa(c)).toBe(100);
    const a = v.asalto(c)!;
    expect(a).toEqual({ peso: 100, negada: true, causa: ASALTO.causaNegada });
    expect(v.hambreDe(c)).toEqual({ negada: 100 });
  }, 120_000);

  it("calmo: no roban ni les suma a la guerra, aunque les neguemos comida", () => {
    const { sim, c } = conVecinoSeco(5, "calmo");
    const v = sequiaOf(sim)!.vecinos;
    v.tratar(c, "negar");
    expect(v.negoComida(c)).toBe(true);
    expect(v.asalto(c)).toBeNull();
    expect(v.hambreDe(c)).toBeNull();
  }, 120_000);

  it("Desquiciado: basta con que sean belicosos; en clásico, no", () => {
    for (const modo of ["clasico", "caotico"] as const) {
      const { sim, c } = conVecinoSeco(5, modo);
      const v = sequiaOf(sim)!.vecinos;
      const ex = exteriorOf(sim)!;
      ex.rencores = ex.rencores.filter((r) => !(r.a === c && r.b === -1));
      comercioOf(sim)!.agr[c] = [];
      worldOf(sim)!.world.clans[c].warlike = true;
      const a = v.asalto(c);
      if (modo === "clasico") expect(a).toBeNull();
      else expect(a).toEqual({ peso: 100, negada: false, causa: ASALTO.causaBelicosos });
    }
  }, 240_000);
});

describe("Sequías, parte 4: la negativa que nadie eligió", () => {
  it("la carta vencida cuenta como negativa sola: el trato lo guarda y pesa PESO_NEGATIVA_SIN_RESPUESTA (con 0,5, la mitad)", () => {
    expect(PESO_NEGATIVA_SIN_RESPUESTA).toBeGreaterThanOrEqual(0);
    expect(PESO_NEGATIVA_SIN_RESPUESTA).toBeLessThanOrEqual(1);
    const { sim, c } = conVecinoSeco(5);
    const v = sequiaOf(sim)!.vecinos;
    const co = comercioOf(sim)!;
    co.agr[c] = [];
    v.pesoSinRespuesta = 0.5;
    sim.eligiendoSolo = true;
    v.tratar(c, "negar");
    sim.eligiendoSolo = false;
    expect(v.trato(c).solas).toBe(1);
    expect(v.trato(c).negadoE).toBe(-1);
    expect(v.pesoNegativa(c)).toBe(50);
    expect(co.agr[c].find((x) => x.k === "hambre")!.p).toBe(7);
    // Con el peso por defecto (el del diseño) pesa entera.
    v.pesoSinRespuesta = PESO_NEGATIVA_SIN_RESPUESTA;
    expect(v.pesoNegativa(c)).toBe(Math.round(PESO_NEGATIVA_SIN_RESPUESTA * 100));
  }, 120_000);

  it("el pedido sin respuesta se elige solo y queda anotado como no elegido", () => {
    const { sim, dias } = partida(5);
    dias(3);
    forzarSequia(sim, 1, 1, 60);
    sim.stock.food = sim.agents.alive * 40;
    const c = secarVecino(sim);
    const v = sequiaOf(sim)!.vecinos;
    for (let d = 0; d < 12 && v.trato(c).negamos + v.trato(c).dimos === 0; d++) dias(1);
    const t = v.trato(c);
    // Nadie contestó: la carta eligió sola "No podemos ahora".
    expect(t.negamos).toBe(1);
    expect(t.solas).toBe(1);
    expect(t.negadoE).toBe(-1);
  }, 120_000);
});

describe("Sequías, parte 4: vienen por la despensa", () => {
  it("la carta del aviso, el regalo de comida y el hilo de la sequía", () => {
    const { sim, dias } = partida(5);
    dias(3);
    forzarSequia(sim, 1, 1, 30);
    sim.stock.food = sim.agents.alive * 40;
    const c = asaltoDeVecino(sim);
    expect(c).toBeGreaterThanOrEqual(0);
    const ex = exteriorOf(sim)!;
    const q = ex.huestes.find((h) => h.e < 4)!;
    expect(q.comida).toBe(q.n * ASALTO_COMIDA);
    expect(q.piedra + q.mineral).toBe(0);
    const k = sim.cards.find((x) => x.source === "exterior:hueste:aviso")!;
    expect(k.title).toBe(ASALTO.avisoTitulo(true));
    expect(k.title.length).toBeLessThanOrEqual(32);
    expect(k.cause).toContain("les negamos comida");
    const antes = sim.stock.food;
    sim.apply({ type: "choose", card: k.id, option: 1 });
    expect(sim.stock.food).toBe(antes - (q.comida! >> 1));
    expect(q.e).toBe(4);
    const t0 = sequiaOf(sim)!.act!.t0;
    const fs = sim.cronica!.facts({ prefijo: "sequia:asalto", order: "cronologico" });
    expect(fs.length).toBe(2);
    expect(fs.map((f) => f.importance)).toEqual([3, 2]);
    for (const f of fs) expect(f.hilo).toBe(`sequia:${t0}`);
  }, 120_000);

  it("a la puerta: darles la comida, o que se la lleven (el botín es comida, no piedra)", () => {
    const { sim, dias } = partida(5);
    dias(3);
    forzarSequia(sim, 1, 1, 30);
    sim.stock.food = sim.agents.alive * 40;
    asaltoDeVecino(sim);
    const ex = exteriorOf(sim)!;
    const q = ex.huestes.find((h) => h.e < 4)!;
    for (let d = 0; d < 20 && q.e < 3; d++) dias(1);
    expect(q.e).toBe(3);
    const k = sim.cards.find((x) => x.source === "exterior:hueste:llega")!;
    expect(k.title).toBe(ASALTO.llegaTitulo);
    expect(k.options[0]).toBe(ASALTO.dar(q.comida!));
    const comida = sim.stock.food;
    const piedra = sim.stock.stone;
    sim.apply({ type: "choose", card: k.id, option: 0 });
    expect(sim.stock.food).toBe(comida - q.comida!);
    expect(sim.stock.stone).toBe(piedra);
    // El saqueo de una hueste del hambre (sin nadie que cierre el paso) se lleva comida y nada de piedra.
    const otra = { ...q, e: 3, card: -1 };
    const f = Math.floor(sim.stock.food);
    const r = ex.saquear(otra);
    expect(r.comida).toBeGreaterThan(0);
    expect(r.piedra + r.mineral).toBe(0);
    expect(Math.floor(sim.stock.food)).toBe(f - r.comida);
  }, 120_000);
});

describe("Sequías, parte 4: la guerra que ya tenían", () => {
  const CL = GUERRA_POR_DIFICULTAD.clasico;
  const CA = GUERRA_POR_DIFICULTAD.caotico;
  const CM = GUERRA_POR_DIFICULTAD.calmo;
  const hambre = (e: EntornoClan, dif = CL) => partesDe(e, dif).find((p) => p.k === "hambre");

  it("el hambre sola no suma; con agravio, sangre o rencor sí (más si les negamos comida); calmo nunca", () => {
    expect(hambre(entorno({ hambreSuya: { negada: 0 } }))).toBeUndefined();
    expect(hambre(entorno({ hambreSuya: null, rencor: { p: 40, cx: "x" } }))).toBeUndefined();
    const conRencor = hambre(entorno({ hambreSuya: { negada: 0 }, rencor: { p: 40, cx: "x" } }))!;
    expect(conRencor.frase).toBe(ASALTO.parteHambre);
    const negada = hambre(entorno({ hambreSuya: { negada: 100 }, agravio: { p: 14, x: "x", y: 3, t: 0 } }))!;
    expect(negada.frase).toBe(ASALTO.parteNegada);
    expect(negada.p).toBeGreaterThan(conRencor.p);
    const media = hambre(entorno({ hambreSuya: { negada: 50 }, agravio: { p: 7, x: "x", y: 3, t: 0 } }))!;
    expect(media.p).toBeGreaterThan(conRencor.p);
    expect(media.p).toBeLessThan(negada.p);
    expect(hambre(entorno({ hambreSuya: { negada: 100 }, rencor: { p: 40, cx: "x" } }), CM)).toBeUndefined();
  });

  it("belicosos: suma en Desquiciado, no en clásico; la razón se lee y pide comida", () => {
    expect(hambre(entorno({ hambreSuya: { negada: 0 }, belicoso: true }))).toBeUndefined();
    expect(hambre(entorno({ hambreSuya: { negada: 0 }, belicoso: true }), CA)).toBeTruthy();
    const ps = partesDe(entorno({ hambreSuya: { negada: 100 }, agravio: { p: 5, x: "x", y: 3, t: 0 } }), CL);
    const r = razonDe(ps, 100)!;
    expect(razonDeHambre(r)).toBe(true);
    expect(r.frase).toBe(ASALTO.parteNegada);
  });
});

describe("Sequías, parte 4: voz y guardado", () => {
  it("los textos narrados van en pasado y sin cifras; las cartas, en su voz", () => {
    for (const neg of [true, false]) expect(revisarVoz(ASALTO.cronicaViene("Kardum", neg), "cronica")).toEqual([]);
    for (const f of [ASALTO.cronicaRegalo, ASALTO.cronicaDado, ASALTO.cronicaSaqueo, ASALTO.cronicaCerrado, ASALTO.cronicaDeshecha, ASALTO.cronicaGuerra])
      expect(revisarVoz(f("Kardum"), "cronica")).toEqual([]);
    for (const t of [ASALTO.avisoTexto("Kardum", 9, 4, 27), ASALTO.llegaTexto("Kardum", 9, 27)]) expect(revisarVoz(t, "carta")).toEqual([]);
    for (const t of [ASALTO.regaloHecho("Kardum"), ASALTO.regaloNoAlcanza("Kardum"), ASALTO.dado("Kardum", 27), ASALTO.saqueo("Kardum", 27)]) expect(revisarVoz(t, "barra")).toEqual([]);
    for (const neg of [true, false]) expect(ASALTO.avisoTitulo(neg).length).toBeLessThanOrEqual(32);
  });

  it("guardar con la hueste del hambre en marcha da lo mismo que no guardar", () => {
    const c = worldCase(4, 12 * D, [3 * D + 17, 5 * D + 3, 8 * D - 5], 120);
    const r = checkSaveResume({
      ...c,
      setup: (sim) => {
        for (let t = 0; t < 2 * D; t++) sim.step();
        forzarSequia(sim, 1, 1, 30);
        sim.stock.food = sim.agents.alive * 40;
        asaltoDeVecino(sim, false);
      },
    });
    expect(r.diverged).toBeNull();
    expect(exteriorOf(r.reference)!.huestes.some((q) => (q.comida ?? 0) > 0)).toBe(true);
  }, 240_000);
});
