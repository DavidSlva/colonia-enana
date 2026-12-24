/**
 * Fase 7c, tramo 2: "Los que van" (src/core/comercio/caravana.ts). Una caravana sale, corre su riesgo y vuelve; el
 * precio de la estación no miente; guardar con una caravana en camino y seguir es igual a no guardar; la comida que
 * traen respeta los topes (cimiento 20, ECON-01); la deuda de un muerto se hereda.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "../calendar";
import { generateWorld, suggestSites, siteAt, worldOf } from "../world";
import { stoneAgeOf } from "../systems/stoneage";
import { saberOf } from "../saber";
import { People } from "../people";
import { Tier, Activity } from "../agents";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { comercioOf, type Comercio } from ".";
import { caravanasOf, RUTAS_BLOB, type Caravanas } from "./caravana";
import { aplicar, lineaDamos, lineaRecibimos } from "./valor";
import { clausulaTexto, Cat, CATS, MUDO_TRATOS, COMIDA_LOTES_RECIBIMOS, ESTACION_PCT } from "../../content/comercio";
import { VAN } from "../../content/caravanas";

function game(seed = 31) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 14, site: siteAt(world, s.x, s.y) });
  registerSystems(sim, { cava: false }); // la piedra de las salas que cavan solos pagaría las deudas que se miden
  const co = comercioOf(sim)!;
  co.mudos.fill(MUDO_TRATOS);
  return { sim, co, car: caravanasOf(sim)! };
}

/** Un adulto sabe "Los que van" (el saber de la caravana propia). */
function darSaber(sim: Sim): void {
  const sab = saberOf(sim)!;
  const d = DESCUBRIMIENTOS.findIndex((x) => x.id === "los_que_van");
  for (let a = 0; a < sim.agents.count; a++) {
    if (sim.agents.tier[a] === Tier.Detailed) {
      sab.darSaber(sim.agents.nameId[a], d);
        sab.recount(); // la cuenta del día ya lo incluye (si no, al cerrar el día se pierde)
      return;
    }
  }
}

/** Almacén con sobra de todo lo que no da la tierra de nadie en especial y comida de más para el camino. */
function almacen(sim: Sim, co: Comercio): void {
  const sa = stoneAgeOf(sim)!;
  for (let k = 0; k < 3; k++) {
    for (const e of co.fuente.existencias()) {
      const n = e.reserva + 3 * CATS[e.cat].lote;
      if (e.cat === Cat.Comida) sim.stock.food = e.reserva + 600;
      else if (e.cat === Cat.Piedra) sim.stock.stone = n;
      else if (e.cat === Cat.Mena) sim.stock.ore = n;
      else if (e.cat === Cat.Cuero) sa.hide = n;
      else if (e.cat === Cat.Hueso) sa.bone = n;
      else if (e.cat === Cat.Combustible) sa.fuel = n;
    }
  }
}

/** El clan vivo más cercano al que se puede mandar una caravana. */
function destino(car: Caravanas): number {
  const w = car.co.world;
  const cs = w.world.clans.filter((c) => !w.gone[c.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id);
  for (const c of cs) if (car.plan(0, c.id).ok) return c.id;
  return -1;
}

/** Pide la caravana y dice que vayan. Devuelve el clan. */
function mandar(sim: Sim, car: Caravanas): number {
  const c = destino(car);
  expect(c, "algún clan alcanzable").toBeGreaterThanOrEqual(0);
  sim.apply({ type: "trato", act: "ir", clan: c });
  const card = sim.cards.find((k) => k.source === "comercio:caravana" && k.options.length === 2)!;
  expect(card, "carta Sí/No").toBeTruthy();
  expect(card.options).toEqual([...VAN.opciones]);
  expect(card.cause!.length).toBeLessThanOrEqual(120);
  expect(card.text.length).toBeLessThanOrEqual(230);
  sim.apply({ type: "choose", card: card.id, option: 1 });
  return c;
}

function preparar(seed = 31) {
  const g = game(seed);
  for (let t = 0; t < 600; t++) g.sim.step();
  darSaber(g.sim);
  almacen(g.sim, g.co);
  return g;
}

const vivosEnMapa = (sim: Sim) => {
  let n = 0;
  for (let a = 0; a < sim.agents.count; a++) if (sim.agents.tier[a] !== Tier.Free && sim.agents.activity[a] !== Activity.Dead) n++;
  return n;
};

describe("Los que van: la caravana propia", () => {
  it("sin el saber no se puede, y la causa lo dice", () => {
    const { sim, car } = game();
    for (let t = 0; t < 300; t++) sim.step();
    const p = car.plan(0, 0);
    expect(p.ok).toBe(false);
    expect(p.causa).toBe(VAN.sinSaber);
  });

  it("una caravana sale, corre su riesgo y vuelve con lo que trajeron", () => {
    const { sim, co, car } = preparar();
    const antes = vivosEnMapa(sim);
    const tratos = co.stats.tratos;
    const c = mandar(sim, car);
    expect(car.viajes.length).toBe(1);
    const v = car.viajes[0];
    const hechos = sim.cronica!.count({ person: v.guia, minImportance: 2 });
    expect(v.gente.length).toBeGreaterThanOrEqual(2);
    expect(vivosEnMapa(sim)).toBe(antes - v.gente.length);
    // Una sola a la vez.
    expect(car.plan(0, c).causa).toBe(VAN.yaVan);
    // Corre el riesgo de cada día con el flujo propio (determinista).
    let llamadas = 0;
    const orig = car.riesgo.bind(car);
    car.riesgo = (x, y, r) => (llamadas++, orig(x, y, r));
    for (let t = 0; t < (2 * v.dias + 2) * TICKS_PER_DAY; t++) sim.step();
    expect(car.viajes.length).toBe(0);
    expect(llamadas).toBeGreaterThanOrEqual(2 * v.dias);
    // Nadie se llevó un saber: lo que se sabía se sigue sabiendo en casa.
    expect(sim.saber!.unlocked("caravana_propia")).toBe(true);
    const muertos = v.muertos.length;
    expect(vivosEnMapa(sim)).toBe(antes - muertos);
    if (muertos < v.gente.length) {
      expect(co.stats.tratos).toBe(tratos + 1);
      expect(car.ruta(v.o, 0, c)!.viajes).toBe(1);
      const vuelta = sim.cards.find((k) => k.source === "comercio:caravana" && k.options.length === 0)!;
      expect(vuelta.text.length).toBeLessThanOrEqual(230);
      expect(vuelta.text).toContain("Dimos");
      // Lo que trajeron: precio sin recargo del camino y cada línea suma lo que dice.
      for (const l of v.trae) {
        expect(aplicar(l.cl)).toBe(l.v);
        expect(l.cl.some((q) => q.k === "distancia")).toBe(false);
      }
      expect(sim.cronica!.count({ person: v.guia, minImportance: 2 })).toBeGreaterThan(hechos);
    }
  }, 60_000);

  it("con un camino imposible mueren o pierden la carga, y se sabe al volver con su causa", () => {
    const { sim, car } = preparar();
    const pe = sim.people as People;
    car.riesgo = () => ({ ppm: 1_000_000, causa: "fieras" });
    mandar(sim, car);
    const v = car.viajes[0];
    for (let t = 0; t < (2 * v.dias + 2) * TICKS_PER_DAY; t++) sim.step();
    expect(v.percances.length).toBeGreaterThan(0);
    for (const [p] of v.muertos) expect(pe.dead[p]).toBe(1);
    // La ruta donde murió alguien queda peligrosa un tiempo.
    if (v.muertos.length && v.muertos.length < v.gente.length) expect(car.rutasView().rutas[0].peligrosa).toBe(true);
    const carta = sim.cards.filter((k) => k.source === "comercio:caravana").at(-1)!;
    expect(carta.gravity).toBe("mala");
  }, 60_000);

  it("guardar con una caravana en camino y seguir es igual a no guardar", () => {
    const { sim, car } = preparar(21);
    mandar(sim, car);
    for (let t = 0; t < TICKS_PER_DAY + 300; t++) sim.step();
    expect(car.viajes.length).toBe(1);
    const buf = saveSim(sim);
    const b = loadSim(buf);
    registerSystems(b, { cava: false });
    const c = loadSim(buf);
    registerSystems(c, { cava: false });
    const blob = (s: Sim) => Array.from(new Uint8Array(s.saveHooks.get(RUTAS_BLOB)!()));
    expect(blob(b)).toEqual(blob(sim));
    expect(caravanasOf(b)!.viajes.length).toBe(1);
    const dias = car.viajes[0].dias;
    for (let t = 0; t < (2 * dias + 2) * TICKS_PER_DAY; t++) {
      b.step();
      c.step();
    }
    expect(caravanasOf(b)!.viajes.length).toBe(0);
    expect(stateHash(b)).toBe(stateHash(c));
    expect(blob(b)).toEqual(blob(c));
  }, 90_000);
});

describe("precio de la estación y topes de la comida", () => {
  it("la estación es una línea del ¿Por qué? que suma lo que dice", () => {
    for (let est = 0; est < 4; est++) {
      for (const cat of [Cat.Comida, Cat.Combustible, Cat.Cuero, Cat.Piedra]) {
        const d = lineaDamos(cat, CATS[cat].lote, 0, new Array(10).fill(0), 0, 0, undefined, est);
        const r = lineaRecibimos(cat, CATS[cat].lote, 0, est);
        const pct = ESTACION_PCT[cat]?.[est] ?? 100;
        for (const l of [d, r]) {
          expect(aplicar(l.cl)).toBe(l.v);
          const e = l.cl.find((q) => q.k === "estacion");
          if (pct === 100) expect(e).toBeUndefined();
          else {
            expect(e).toEqual({ k: "estacion", p: pct, n: est });
            expect(l.cl[1]).toBe(e);
            expect(clausulaTexto(e!, cat, "Peñas")).toContain(["primavera", "verano", "otoño", "invierno"][est]);
          }
        }
      }
    }
  });

  it("la caravana no trae más comida que el tope del trato ni del año (ECON-01)", () => {
    const { sim, co, car } = preparar();
    // En invierno la comida vale más: igual entra como mucho un lote por trato y lo que deja el año.
    while (Math.floor(sim.tick / TICKS_PER_SEASON) % 4 !== 3) sim.tick += TICKS_PER_DAY;
    almacen(sim, co);
    const cap = co.comidaQuePuedeEntrar();
    const antes = co.stats.comidaInAño;
    mandar(sim, car);
    const v = car.viajes[0];
    for (let t = 0; t < (2 * v.dias + 2) * TICKS_PER_DAY; t++) sim.step();
    const comida = v.trae.filter((l) => l.cat === Cat.Comida).reduce((s, l) => s + l.n, 0);
    expect(comida).toBeLessThanOrEqual(COMIDA_LOTES_RECIBIMOS * CATS[Cat.Comida].lote);
    expect(comida).toBeLessThanOrEqual(cap);
    expect(co.stats.comidaInAño - antes).toBeLessThanOrEqual(cap);
  }, 60_000);
});

describe("la deuda que se hereda", () => {
  it("si muere quien dio la palabra, la hereda un hijo, la pareja o es de todos; un clan amigo perdona la mitad", () => {
    const { sim, co, car } = preparar();
    const w = worldOf(sim)!;
    const pe = sim.people as People;
    const c = 0;
    w.relation[c] = 0;
    co.fav[c] = -60;
    for (let t = 0; t < TICKS_PER_DAY + 10; t++) sim.step();
    const f = car.fiador[c];
    expect(f).toBeGreaterThan(0);
    expect(car.cuentaDe(c)).toContain("palabra");
    const p = f - 1;
    pe.killHook!(pe.agentOf[p], "accidente");
    for (let t = 0; t < TICKS_PER_DAY + 10; t++) sim.step();
    expect(car.heredo[c]).toBe(p + 1);
    expect(car.fiador[c] === -1 || (car.fiador[c] > 0 && car.fiador[c] !== f)).toBe(true);
    expect(car.cuentaDe(c)).toMatch(/heredada|todos/);
    // Otro clan, amigo: perdona la mitad.
    const c2 = 1;
    w.relation[c2] = 80;
    co.fav[c2] = -60;
    for (let t = 0; t < TICKS_PER_DAY + 10; t++) sim.step();
    const q = car.fiador[c2] - 1;
    expect(q).toBeGreaterThanOrEqual(0);
    pe.killHook!(pe.agentOf[q], "accidente");
    for (let t = 0; t < TICKS_PER_DAY + 10; t++) sim.step();
    expect(co.fav[c2]).toBeGreaterThan(-60);
  }, 60_000);
});
