/**
 * Fase 7b, tramo 2 (src/core/ciudades): caravanas con riesgo, envíos y mudanzas, apego y peticiones, lengua que deriva,
 * saber y sucesos de la dormida, mundo compartido, crónica del pueblo y la era del pueblo (DREV-02 y DREV-07).
 */
import { describe, it, expect } from "vitest";
import type { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY } from "../calendar";
import { worldOf } from "../world";
import { erasOf } from "../eras";
import { saberOf } from "../saber";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { HechoTipo } from "../cronica/api";
import { ciudadesOf, irA, alAlba, nuevoResumen, pasoDormido, causasApego, metaApego, tramoDe, elegirPeticion, DIALECTO_UMBRAL, type Tasas } from ".";
import { principalLista, fundarAldea } from "./testkit";

const dias = (sim: Sim, n: number) => {
  for (let t = 0; t < n * TICKS_PER_DAY; t++) sim.step();
};

describe("apego, tramos y peticiones (puro)", () => {
  const base = { dias: 3, tributo: 0, vals: [], valsP: [], deriva: 0, dialecto: false, gob: null, hambre: false, hambreRec: 0, recibioRec: 0, dio: 0, recibio: 0, parientes: 0, favor: 0 };
  it("las causas suman y restan con su etiqueta; el tributo y el hambre lo bajan, los parientes lo suben", () => {
    const fiel = metaApego(causasApego({ ...base, parientes: 4 }));
    const tibia = metaApego(causasApego({ ...base, tributo: 2, hambre: true, dio: 400, recibio: 20 }));
    expect(tramoDe(fiel)).toBe("fiel");
    expect(tramoDe(tibia)).not.toBe("fiel");
    const cs = causasApego({ ...base, tributo: 2, dio: 400, recibio: 20 });
    expect(cs.find((c) => c.k === "cuenta")!.label).toBe("dio 400 y recibió 20");
    // Lo que pide sale de lo que más le pesa: nadie lo programó como evento.
    expect(elegirPeticion(cs, 2, true)).toBe("menos_tributo");
    expect(elegirPeticion(causasApego({ ...base, hambre: true }), 0, true)).toBe("comida");
  });

  it("el encargo cambia lo que hace la dormida (granero guarda más, mina cava más) sin tocar el libre", () => {
    const t: Tasas = { food: [0, 0, 0, 0], perfil: [8000, 8000, 8000, 8000], stone: 500, nac: 0, muer: 0, cav: 4000, hu: 0, saber: 0, foodMax: 400, dias: 60 };
    const r = [0, 1, 3].map((enc) => {
      const x = nuevoResumen({ pop: 20, food: 100, stone: 0, saber: 0 }, t);
      for (let d = 0; d < 30; d++) pasoDormido(x, d * TICKS_PER_DAY, enc);
      return x;
    });
    expect(r[1].foodM).toBeGreaterThan(r[0].foodM);
    expect(r[2].obras.cav).toBeGreaterThan(r[0].obras.cav);
    expect(r[0].obras.cav).toBe(120);
  });
});

describe("caravanas, envíos y mudanzas", () => {
  it("un envío a la aldea dormida llega con los días de camino y queda en la cuenta", () => {
    const a = principalLista();
    fundarAldea(a);
    const m = ciudadesOf(a)!;
    const hija = m.entry(1)!;
    const antes = hija.res!.foodM;
    a.apply({ type: "ciudad", act: "envio", id: 0, a: 1, comida: 100, piedra: 0 });
    expect(m.caravanas).toHaveLength(1);
    const car = m.caravanas[0];
    expect(m.view().caravanas![0].linea).toMatch(/llega en/);
    while (m.caravanas.length) a.step();
    expect(a.tick).toBeGreaterThanOrEqual(car.llega);
    expect(hija.res!.foodM - antes).toBeGreaterThan(0);
    expect(m.entry(0)!.dio).toBe(100);
    expect(hija.recibio).toBe(car.comida + car.piedra);
  }, 60_000);

  it("en tierra peligrosa las caravanas pierden carga o gente, y la carta dice la causa", () => {
    const a = principalLista();
    fundarAldea(a);
    const m = ciudadesOf(a)!;
    worldOf(a)!.world.savagery.fill(100);
    a.stock.food = 200_000;
    for (let k = 0; k < 40; k++) a.apply({ type: "ciudad", act: "envio", id: 0, a: 1, comida: 100, piedra: 0 });
    let percances = 0;
    const llegadas = m.entry(1)!;
    while (m.caravanas.length) {
      for (const c of m.caravanas) percances = Math.max(percances, c.percances.length);
      a.step();
    }
    expect(llegadas.recibio).toBeLessThan(4000);
    expect(m.cron.some((h) => /se llevó/.test(h.x))).toBe(true);
    expect(percances).toBeGreaterThan(0);
  }, 60_000);

  it("DREV-02: la aldea no sabe lo que nadie llevó; la mudanza de un portador lo lleva", () => {
    const a = principalLista(5);
    fundarAldea(a);
    const { sim: b } = irA(a, 1);
    // Un saber que nadie de la aldea sabe: sin portador, no se usa allí.
    const def = DESCUBRIMIENTOS.find((x) => !saberOf(b)!.has(x.id) && x.unlocks.length > 0)!;
    expect(saberOf(b)!.unlocked(def.unlocks[0])).toBe(false);
    alAlba(b);
    dias(b, 1);
    const { sim: a2 } = irA(b, 0);
    const d = DESCUBRIMIENTOS.indexOf(def);
    for (let k = 0; k < a2.agents.count; k++) saberOf(a2)!.darSaber(a2.agents.nameId[k], d);
    const m2 = ciudadesOf(a2)!;
    const ok = m2.puedeMudar(1);
    expect(ok.ok, ok.causa).toBe(true);
    const vivos = a2.agents.alive;
    a2.apply({ type: "ciudad", act: "mudanza", id: 0, a: 1 });
    expect(a2.agents.alive).toBeLessThan(vivos);
    const car = m2.caravanas.find((c) => c.tipo === "mudanza")!;
    expect(car.gente.some((f) => f.saber.includes(def.id))).toBe(true);
    const g = car.gente[0].g!;
    while (m2.caravanas.length) a2.step();
    alAlba(a2);
    dias(a2, 1);
    const { sim: b2 } = irA(a2, 1);
    expect(saberOf(b2)!.has(def.id)).toBe(true);
    expect(saberOf(b2)!.unlocked(def.unlocks[0])).toBe(true);
    // El id global viaja con la persona: la crónica del pueblo la nombra con el mismo id.
    const mb = ciudadesOf(b2)!;
    expect(Object.values(mb.alias)).toContain(g);
    expect(mb.cron.some((h) => h.g?.includes(g))).toBe(true);
    expect(b2.cards.some((c) => /Llegas a/.test(c.title) && /llegaron \d+ de otra ciudad|llegó uno/.test(c.text))).toBe(true);
  }, 120_000);
});

describe("la ciudad hija pide, deriva y tiene sus sucesos", () => {
  it("con mucho tributo la hija se pone tibia y pide algo (sin evento fijo); conceder sube el apego", () => {
    const a = principalLista();
    fundarAldea(a);
    const m = ciudadesOf(a)!;
    const hija = m.entry(1)!;
    a.apply({ type: "ciudad", act: "tributo", id: 1, n: 2 });
    a.apply({ type: "ciudad", act: "encargo", id: 1, n: 2 });
    hija.parientes = 0;
    hija.apego = 50;
    let card = undefined as (typeof a.cards)[number] | undefined;
    for (let d = 0; d < 40 && !card; d++) {
      dias(a, 1);
      card = a.cards.find((c) => c.title.startsWith(`${hija.nombre} pide`));
    }
    expect(card, "la hija no pidió nada").toBeDefined();
    expect(card!.options).toEqual(["Conceder", "No"]);
    expect(card!.cause).toMatch(/apego/i);
    const favor = hija.favor;
    a.apply({ type: "choose", card: card!.id, option: 0 });
    expect(hija.favor).toBeGreaterThan(favor);
    expect(hija.pet).toBeNull();
    expect(m.cron.some((h) => /concedió/.test(h.x))).toBe(true);
    const v = m.view().ciudades.find((c) => c.id === 1)!;
    expect(v.causas!.some((c) => /concediste/.test(c.label))).toBe(true);
  }, 120_000);

  it("la lengua deriva: pasado el umbral la hija se nombra en su dialecto, con noticia y hecho", () => {
    const a = principalLista();
    fundarAldea(a);
    const m = ciudadesOf(a)!;
    const hija = m.entry(1)!;
    hija.deriva = DIALECTO_UMBRAL - 1;
    dias(a, 1);
    expect(hija.dialecto).not.toBeNull();
    expect(m.cron.some((h) => h.x.includes(hija.dialecto!.word))).toBe(true);
    let carta = false;
    for (let d = 0; d < 6 && !carta; d++) {
      carta = a.cards.some((c) => c.title === `En ${hija.nombre} hablan distinto`);
      if (!carta) dias(a, 1);
    }
    expect(carta).toBe(true);
  }, 60_000);

  it("DREV-07: la dormida tiene su suceso raro (noticia con retraso) y al despertar se cuenta en su mapa", () => {
    const a = principalLista();
    fundarAldea(a);
    const m = ciudadesOf(a)!;
    const hija = m.entry(1)!;
    hija.res!.tasas = { ...hija.res!.tasas, cav: 2_000_000 };
    hija.res!.pop += 4;
    let n = 0;
    for (let d = 0; d < 10 && !n; d++) {
      dias(a, 1);
      n = hija.sucesos.length;
    }
    expect(n).toBeGreaterThan(0);
    const s = hija.sucesos[0];
    expect(s.texto).toMatch(/galería|fiera|crecida/);
    let carta = false;
    for (let d = 0; d < 6 && !carta; d++) {
      carta = a.cards.some((c) => c.title === `Noticias de ${hija.nombre}`);
      if (!carta) dias(a, 1);
    }
    expect(carta).toBe(true);
    alAlba(a);
    const { sim: b } = irA(a, 1);
    expect(b.cronica!.facts({ kinds: [HechoTipo.Otro] }).some((h) => h.text.text.includes(s.texto))).toBe(true);
    expect(b.cards.some((c) => c.title.startsWith("Llegas a") && /contar/.test(c.text))).toBe(true);
  }, 120_000);

  it("saber nuevo mientras duerme: al despertar alguien dio con algo que se podía indagar", () => {
    const a = principalLista();
    fundarAldea(a);
    const m = ciudadesOf(a)!;
    m.entry(1)!.res!.obras.saber = 1;
    const { sim: b } = irA(a, 1);
    const card = b.cards.find((c) => c.title.startsWith("Llegas a"))!;
    expect(card.text).toMatch(/dio con/);
    expect(b.cronica!.facts({ kinds: [HechoTipo.Descubrimiento] }).length).toBeGreaterThan(0);
  }, 60_000);
});

describe("el pueblo comparte mundo, era y guardado", () => {
  it("el mundo viaja con la ciudad despierta (relaciones de los clanes), cada una en su celda", () => {
    const a = principalLista();
    fundarAldea(a);
    const wa = worldOf(a)!;
    wa.relation[0] = 77;
    const { sim: b } = irA(a, 1);
    const wb = worldOf(b)!;
    expect(wb.relation[0]).toBe(77);
    expect([wb.x, wb.y]).toEqual([ciudadesOf(b)!.entry(1)!.x, ciudadesOf(b)!.entry(1)!.y]);
  }, 60_000);

  it("DREV-02: la era cuenta la gente de las otras ciudades; mirando la hija, instituciones y estabilidad son de la principal", () => {
    const a = principalLista();
    fundarAldea(a);
    const ms = erasOf(a)!.meters();
    expect(ms.find((x) => x.id === "poblacion")!.reasons.some((r) => /otras ciudades/.test(r.label))).toBe(true);
    const inst = ms.find((x) => x.id === "instituciones")!.value;
    const { sim: b } = irA(a, 1);
    const mb = erasOf(b)!.meters();
    expect(mb.find((x) => x.id === "instituciones")!.value).toBe(inst);
    expect(mb.find((x) => x.id === "instituciones")!.reasons[0].label).toMatch(/principal/);
    expect(erasOf(b)!.st.era).toBe(1);
  }, 60_000);

  it("expediciones desde cualquier ciudad: mirando la hija la causa ya no es la principal", () => {
    const a = principalLista();
    fundarAldea(a);
    erasOf(a)!.st.era = 2;
    const { sim: b } = irA(a, 1);
    const v = ciudadesOf(b)!.view();
    expect(v.fundar.causa).not.toMatch(/principal/);
    expect(v.fundar.causa).toMatch(/adultos|Marcha/);
  }, 60_000);

  it("guardar a mitad y seguir = no guardar, con una caravana en camino y una petición pendiente", () => {
    const a = principalLista(7);
    fundarAldea(a);
    const m = ciudadesOf(a)!;
    a.apply({ type: "ciudad", act: "envio", id: 0, a: 1, comida: 60, piedra: 10 });
    a.apply({ type: "ciudad", act: "fijo", id: 0, a: 1, comida: 20, piedra: 0 });
    a.apply({ type: "ciudad", act: "tributo", id: 1, n: 2 });
    m.entry(1)!.apego = 40;
    for (let t = 0; t < 300; t++) a.step();
    const c = loadSim(saveSim(a));
    registerSystems(c);
    expect(stateHash(c)).toBe(stateHash(a));
    for (let t = 0; t < 8 * TICKS_PER_DAY; t++) {
      a.step();
      c.step();
    }
    expect(stateHash(c)).toBe(stateHash(a));
    expect(ciudadesOf(c)!.entry(1)!.recibio).toBe(m.entry(1)!.recibio);
  }, 120_000);
});
