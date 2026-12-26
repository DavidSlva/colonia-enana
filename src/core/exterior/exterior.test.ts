/**
 * Fase 8, mundo exterior y director (src/core/exterior). Determinismo, guardar y seguir, clásico igual a lo de antes,
 * nada sin causa ni sin aviso (la hueste se sabe al menos AVISO_MIN_DIAS antes), rumores tardíos con quién los trajo,
 * la dificultad que se elige y el costo.
 */
import { registrarDefensa } from "../guerra/api";
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY } from "../calendar";
import { generateWorld, suggestSites, siteAt, worldOf, cellDistance } from "../world";
import { eventsOf } from "../events";
import { saberOf } from "../saber";
import { comercioOf } from "../comercio";
import { historiaOf, rencoresEntreClanes } from "../historia";
import { exteriorOf, Exterior, AVISO_MIN_DIAS, EXTERIOR_BLOB, STREAM_DIOSES } from ".";
import { Clase } from "../../content/exterior";
import { GUERRA_BLOB, guerraOf } from "../guerra";
import type { DificultadId } from "../../content/dificultad";

function game(seed = 31, opts: { dificultad?: DificultadId; exterior?: false; grandes?: false; vecinos?: false } = {}) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 14, site: siteAt(world, s.x, s.y) });
  registerSystems(sim, opts);
  return sim;
}

const days = (sim: Sim, n: number) => {
  for (let i = 0; i < n * TICKS_PER_DAY; i++) sim.step();
};

/** Hash sin el bloque ni el flujo del mundo exterior (para comparar con una partida sin él). */
function hashSin(sim: Sim): number {
  // Fase 9a: la guerra va con el mundo exterior (sin él no se instala): también se saca su bloque y su flujo.
  const hook = sim.saveHooks.get(EXTERIOR_BLOB);
  const hookG = sim.saveHooks.get(GUERRA_BLOB);
  const rngs = (sim as unknown as { rngs: Map<string, unknown> }).rngs;
  const r = rngs.get("exterior");
  const rg = rngs.get("guerra");
  sim.saveHooks.delete(EXTERIOR_BLOB);
  sim.saveHooks.delete(GUERRA_BLOB);
  // Fase 9, tramo 9d: la campaña se instala con el exterior y su bloque (vacío sin guerras) tampoco cuenta.
  const campana = sim.saveHooks.get("campana");
  sim.saveHooks.delete("campana");
  rngs.delete("exterior");
  rngs.delete("guerra");
  // MD6: el azar de los dioses de los clanes es del exterior.
  const rd = rngs.get(STREAM_DIOSES);
  rngs.delete(STREAM_DIOSES);
  const h = stateHash(sim);
  if (hook) sim.saveHooks.set(EXTERIOR_BLOB, hook);
  if (hookG) sim.saveHooks.set(GUERRA_BLOB, hookG);
  if (campana) sim.saveHooks.set("campana", campana);
  if (r) rngs.set("exterior", r);
  if (rg) rngs.set("guerra", rg);
  if (rd) rngs.set(STREAM_DIOSES, rd);
  return h;
}

/** El clan vivo más cercano a la colonia. */
function cercano(sim: Sim): number {
  const w = worldOf(sim)!;
  const cs = w.world.clans.filter((c) => !w.gone[c.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id);
  return cs[0].id;
}

/** Un clan con agravios del comercio que pesan (no devolvimos lo que nos dieron, dos veces). */
function agraviar(sim: Sim, c: number): void {
  const co = comercioOf(sim)!;
  co.agraviar(c, "deuda");
  co.agraviar(c, "deuda");
}

/** Corre día a día hasta que la hueste llegue (o `max` días). Devuelve los ticks del aviso y de la llegada. */
function hastaQueLlegue(sim: Sim, ex: Exterior, max = 80): { aviso: number; llega: number } {
  let llega = -1;
  for (let d = 0; d < max && llega < 0; d++) {
    days(sim, 1);
    const q = ex.huestes[0];
    if (q && q.e >= 3 && llega < 0) llega = sim.tick;
  }
  return { aviso: ex.huestes[0]?.aviso ?? -1, llega };
}

describe("mundo exterior (fase 8)", () => {
  it("se instala con el mundo y guarda la dificultad (clásico por defecto)", () => {
    const sim = game();
    const ex = exteriorOf(sim)!;
    expect(ex).toBeTruthy();
    expect(ex.dif.id).toBe("clasico");
    expect(game(31, { exterior: false }) && exteriorOf(game(31, { exterior: false }))).toBeUndefined();
  });

  it("clásico elegido es exactamente lo de antes (mismo stateHash que sin elegir)", () => {
    const a = game(7);
    const b = game(7, { dificultad: "clasico" });
    days(a, 4);
    days(b, 4);
    expect(stateHash(b)).toBe(stateHash(a));
    const ctx = eventsOf(b)!.ctx;
    expect(ctx.ritmo.id).toBe("viejo_martillo");
    expect(ctx.dureza.id).toBe("cronica");
    expect(saberOf(b)!.recuerdoPiso).toBe(0);
  });

  it("calmo y caótico cambian el ritmo, la dureza y el recuerdo del saber", () => {
    const c = game(7, { dificultad: "calmo" });
    expect(eventsOf(c)!.ctx.ritmo.id).toBe("madre_musgo");
    expect(eventsOf(c)!.ctx.dureza.id).toBe("refugio");
    expect(saberOf(c)!.recuerdoPiso).toBe(50);
    const k = game(7, { dificultad: "caotico" });
    expect(eventsOf(k)!.ctx.ritmo.id).toBe("hueso_loco");
    expect(eventsOf(k)!.ctx.dureza.id).toBe("polvo_y_ceniza"); // Montaña Hambrienta (un juego desquiciado, 2026-12-24)
    // Se guarda con la partida.
    const back = loadSim(saveSim(c));
    registerSystems(back);
    expect(exteriorOf(back)!.dif.id).toBe("calmo");
    expect(saberOf(back)!.recuerdoPiso).toBe(50);
  });

  it("la dureza crece de calmo a caótico (DREV-09)", () => {
    const ctx = (id: DificultadId) => eventsOf(game(7, { dificultad: id }))!.ctx;
    const [c, m, k] = (["calmo", "clasico", "caotico"] as const).map(ctx);
    expect(c.ritmo.minEntreAmenazas).toBeGreaterThan(m.ritmo.minEntreAmenazas);
    expect(m.ritmo.minEntreAmenazas).toBeGreaterThanOrEqual(k.ritmo.minEntreAmenazas);
    expect(c.ritmo.minEntreMalas).toBeGreaterThanOrEqual(m.ritmo.minEntreMalas);
    const ex = (id: DificultadId) => exteriorOf(game(7, { dificultad: id }))!.dif;
    const [dc, dm, dk] = (["calmo", "clasico", "caotico"] as const).map(ex);
    expect(dc.huestePct).toBeLessThan(dm.huestePct);
    expect(dm.huestePct).toBeLessThan(dk.huestePct);
    expect(dc.diasPorCelda).toBeGreaterThan(dk.diasPorCelda);
  });

  it("en clásico, mientras no pasa nada fuera, la partida es la misma que sin mundo exterior", () => {
    // Sin las Grandes de C4 en las dos: con ellas, una Grande con hambre cae sobre una aldea el primer día (un hecho
    // de fuera que solo pasa con el exterior), y no queda ningún día "sin que pase nada fuera" que comparar
    // (docs/decisiones.md, "Arreglos de la batería lenta"). Las Grandes tienen sus propias pruebas.
    // Sin las ciudades vecinas en `b` (2026-12-26): su tierra que se cansa y su era cambian lo que sostiene cada clan
    // desde la primera estación (son reglas del mundo de fuera por diseño, con sus pruebas en vecinos/vecinos.test.ts);
    // lo que esta prueba mide (el exterior sin hechos no toca la partida) sigue igual.
    const a = game(11, { exterior: false, grandes: false });
    const b = game(11, { grandes: false, vecinos: false });
    const ex = exteriorOf(b)!;
    let comparados = 0;
    for (let d = 0; d < 20; d++) {
      days(a, 1);
      days(b, 1);
      if (ex.hechos.length || ex.cartas || guerraOf(b)?.cartas) break;
      expect(hashSin(b), `día ${d + 1}`).toBe(stateHash(a));
      comparados++;
    }
    console.log(`exterior: ${comparados} días iguales a sin mundo exterior`);
    expect(comparados).toBeGreaterThan(0);
  });

  it("es determinista y guardar a mitad y seguir es igual a no guardar (con guerras y una hueste en marcha)", () => {
    const run = (cut: number | null) => {
      let sim = game(31);
      const w = worldOf(sim)!;
      // Clanes apiñados: hay motivo para guerras y pestes desde la primera estación.
      for (const c of w.world.clans) w.pop[c.id * 3 + 1] = Math.max(w.pop[c.id * 3 + 1], c.capacity);
      days(sim, 6);
      agraviar(sim, cercano(sim));
      exteriorOf(sim)!.planearHueste(true);
      for (let d = 0; d < 24; d++) {
        if (cut === d) {
          sim = loadSim(saveSim(sim));
          registerSystems(sim);
        }
        days(sim, 1);
      }
      return { h: stateHash(sim), ex: new TextDecoder().decode(exteriorOf(sim)!.serialize()) };
    };
    const a = run(null);
    const b = run(null);
    const c = run(9);
    expect(b.h).toBe(a.h);
    expect(c.ex).toBe(a.ex);
    expect(c.h).toBe(a.h);
    expect(JSON.parse(a.ex).h.length).toBeGreaterThan(0);
  });

  it("sin agravio ni codicia no hay hueste", () => {
    const sim = game(31);
    days(sim, 6);
    const ex = exteriorOf(sim)!;
    const w = worldOf(sim)!;
    for (const c of w.world.clans) expect(ex.motivo(c.id, 0), `clan ${c.name}`).toBeNull();
    expect(ex.planearHueste(true)).toBeNull();
    expect(ex.huestes.length).toBe(0);
  });

  it("una hueste con agravio avisa al menos 3 días antes, dice su causa y llega a pedir (sin comida)", () => {
    for (const seed of [31, 5]) {
      const sim = game(seed);
      days(sim, 6);
      const c = cercano(sim);
      agraviar(sim, c);
      const ex = exteriorOf(sim)!;
      const q = ex.planearHueste(true);
      expect(q, `semilla ${seed}`).toBeTruthy();
      const h = ex.hechos.find((x) => x.id === q!.h)!;
      expect(h.k).toBe(Clase.Hueste);
      expect(h.cz).toBe("agravio");
      expect(h.cx).toMatch(/agravio: no devolvimos/);
      const food = sim.stock.food;
      const { aviso, llega } = hastaQueLlegue(sim, ex);
      expect(aviso, "hubo aviso").toBeGreaterThanOrEqual(0);
      expect(llega, "llegó").toBeGreaterThan(0);
      expect(llega - aviso).toBeGreaterThanOrEqual(AVISO_MIN_DIAS * TICKS_PER_DAY);
      const av = sim.cards.find((k) => k.source === "exterior:hueste:aviso");
      // El aviso pudo resolverse solo si pasó mucho; si sigue, dice la causa y quién lo trajo.
      if (av) {
        expect(av.cause).toMatch(/Lo trajeron/);
        expect(av.text.length).toBeLessThanOrEqual(230);
        expect(av.cause!.length).toBeLessThanOrEqual(120);
      }
      const card = sim.cards.find((k) => k.source === "exterior:hueste:llega")!;
      expect(card).toBeTruthy();
      expect(card.cause).toMatch(/agravio/);
      // "No darles nada": se llevan piedra y mineral, nunca comida; queda nuestro rencor contra ellos.
      sim.stock.stone = 300;
      sim.stock.ore = 90;
      const foodAntes = sim.stock.food;
      registrarDefensa(sim, null); // el choque por defecto (sin la 9b, que se registra al instalarse)
      sim.apply({ type: "choose", card: card.id, option: 1 });
      expect(sim.stock.stone).toBeLessThan(300);
      expect(sim.stock.food).toBe(foodAntes);
      expect(ex.rencor(-1, c)).toBeTruthy();
      expect(ex.huestes[0].e).toBe(4);
      expect(food).toBeGreaterThan(0);
    }
  });

  it("los rumores llegan tarde, con quién los trajo y sin inventar la causa", () => {
    const sim = game(31);
    const ex = exteriorOf(sim)!;
    const w = worldOf(sim)!;
    for (const c of w.world.clans) w.pop[c.id * 3 + 1] = Math.max(w.pop[c.id * 3 + 1], c.capacity);
    days(sim, 50);
    expect(ex.hechos.length, "pasó algo fuera").toBeGreaterThan(0);
    for (const h of ex.hechos) expect(h.cx.length, `causa del hecho ${h.id}`).toBeGreaterThan(5);
    expect(ex.rumores.length, "algo se supo").toBeGreaterThan(0);
    for (const r of ex.rumores) {
      const h = ex.hechos.find((x) => x.id === r.h)!;
      expect(r.t).toBeGreaterThanOrEqual(h.t);
      // De boca en boca tarda lo suyo; el número contado nunca es menor que el real.
      if (r.q === 3) expect(r.t - h.t).toBeGreaterThanOrEqual(Math.max(1, cellDistance(h.x, h.y, w.x, w.y)) * Exterior.diasBoca(h.k) * TICKS_PER_DAY);
      expect(r.n).toBeGreaterThanOrEqual(h.n);
    }
    const v = ex.vista();
    expect(v.rumores.length + v.huestes.length).toBeGreaterThan(0);
    for (const r of v.rumores) {
      expect(r.linea).toMatch(/^Se dice que .*Lo trajeron /);
      // Con poca fidelidad no se dice la causa; nunca otra.
      const hecho = ex.hechos.find((h) => h.x === r.x && h.y === r.y && h.k === r.k);
      if (hecho && r.f >= 35) expect(r.linea).toContain(hecho.cx);
      if (r.f < 35) expect(r.linea).toContain("no se sabe por qué");
    }
    // El mapa del mundo los lleva.
    expect(worldOf(sim) && (worldOf(sim)!.exterior!.vista().rumores.length >= 0)).toBe(true);
  });

  it("refugiados de una hambruna real y un pedido de ayuda de un clan amigo (cartas con su causa)", () => {
    const sim = game(31);
    days(sim, 6);
    const ex = exteriorOf(sim)!;
    const w = worldOf(sim)!;
    const c = cercano(sim);
    w.relation[c] = 40;
    sim.stock.food = 400;
    ex.refugioDesde = 0;
    ex.ofrecer(ex.nuevoHecho(Clase.Hambruna, c, -1, 6, "invierno", "el invierno en la tundra con muchas bocas"));
    let card = undefined as (typeof sim.cards)[number] | undefined;
    for (let d = 0; d < 20 && !card; d++) {
      days(sim, 1);
      card = sim.cards.find((k) => k.source === "exterior:refugio");
    }
    expect(card, "llegan refugiados").toBeTruthy();
    expect(card!.cause).toMatch(/^Huyen del hambre/);
    expect(card!.title.length).toBeLessThanOrEqual(32);
    const vivos = sim.agents.alive;
    const nombres = sim.names.length;
    sim.apply({ type: "choose", card: card!.id, option: 0 });
    expect(sim.agents.alive).toBeGreaterThan(vivos);
    const clan = w.world.clans[c].name;
    for (const n of sim.names.slice(nombres)) expect(n.endsWith(` ${clan}`)).toBe(true);
    // Una peste en el clan amigo: piden ayuda (no traen refugiados).
    days(sim, 2);
    ex.ofrecer(ex.nuevoHecho(Clase.Peste, c, -1, 6, "hacinamiento", "el hacinamiento"));
    card = undefined;
    for (let d = 0; d < 20 && !card; d++) {
      days(sim, 1);
      sim.stock.food = Math.max(sim.stock.food, 400);
      card = sim.cards.find((k) => k.source === "exterior:ayuda");
    }
    expect(card, "piden ayuda").toBeTruthy();
    const food = sim.stock.food;
    const rel = w.relation[c];
    sim.apply({ type: "choose", card: card!.id, option: 1 });
    expect(sim.stock.food).toBeLessThan(food);
    expect(w.relation[c]).toBeGreaterThan(rel);
  });

  it("los rencores de la historia previa (8a) pueden empezar guerras de fuera, con su causa", () => {
    const sim = game(31);
    const ex = exteriorOf(sim)!;
    const h = historiaOf(sim);
    if (!h) return;
    expect(ex.rencoresHook).toBeTruthy();
    const pares = rencoresEntreClanes(h.h);
    for (const { de, contra } of pares.slice(0, 5)) {
      const r = ex.rencor(de, contra)!;
      expect(r).toBeTruthy();
      expect(r.cx).toMatch(/^los .+ hace \d+ años$/);
    }
  });

  it("cuesta poco: un día del mundo exterior en menos de 0,5 ms de media", () => {
    const sim = game(31);
    const ex = exteriorOf(sim)!;
    const w = worldOf(sim)!;
    for (const c of w.world.clans) w.pop[c.id * 3 + 1] = Math.max(w.pop[c.id * 3 + 1], c.capacity);
    days(sim, 6);
    const t0 = performance.now();
    for (let i = 0; i < 400; i++) ex.run();
    const ms = (performance.now() - t0) / 400;
    // Un día son 1200 ticks: 0,5 ms por día es menos de 0,001 ms por tick.
    expect(ms).toBeLessThan(0.5);
  });
});
