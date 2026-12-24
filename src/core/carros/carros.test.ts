/**
 * Fase 10, tramo 10b: rueda, carro y caminos (src/core/carros). Sin el saber del tramo la partida es la de siempre
 * (misma huella, sin bloque ni flujo); con él, la piedra de cantera llega a la despensa en carro, la carta de los
 * atascos sale de las esperas medidas, el juguete sin animal, y guardar a mitad y seguir es igual a no guardar.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { worldCase, strategyCase, checkSaveResume, type ResumeCase } from "../testing/guardado";
import { TICKS_PER_DAY } from "../calendar";
import { Tile, Mark } from "../map";
import { stoneAgeOf } from "../systems/stoneage";
import { CARGA, CARROS_BLOB, CARROS_STREAM, noSirve, carrosDe } from "../edades/api";
import { abrirCarros, carrosOf, carrosFoto, CaminoTipo } from "./index";
import { trazoL, caminoDeCarro } from "./caminos";
import * as T from "../../content/carros";
import type { SaberCarros } from "../../content/carros";
import { crianzaOf } from "../criaturas/crianza";
import { saberOf } from "../saber";
import { SP_RUMIAPIEDRA } from "../systems/fauna";
import { FAUNA_GROWN_TICKS } from "../systems/tuning";
import { vistaOf, OBJ_RUEDA_ROTA, OBJ_FOSA, OBJ_TORNO } from "../systems/vista";
import { JOB_COCER } from "../systems/worktypes";
import { perfLimit } from "../testing/perf";

function correr(c: ResumeCase, sim: Sim, st: unknown, dias: number): void {
  for (let t = 0; t < dias * TICKS_PER_DAY; t++) {
    if (sim.tick % TICKS_PER_DAY === 0) c.daily?.(sim, st);
    sim.step();
  }
}

/** Una cantera: una franja de roca lejos de la despensa, marcada para picar. */
function cantera(sim: Sim): { x0: number; x1: number; y: number } {
  const m = sim.map;
  const dep = carrosOf(sim)!.dep;
  const dx = m.xOf(dep), dy = m.yOf(dep);
  const x0 = dx > 32 ? 4 : 44, x1 = x0 + 12, y = dy > 32 ? 6 : 56;
  for (let x = x0; x <= x1; x++) for (const yy of [y, y + 1]) m.setTile(m.idx(x, yy, 0), Tile.Rock);
  sim.apply({ type: "designate", x0, y0: y, x1, y1: y + 1, z: 0, mark: Mark.Dig });
  return { x0, x1, y };
}

/** Un rumiapiedra adulto criado de la colonia (antes de abrir el tramo: su bloque va antes en el archivo). */
function animal(sim: Sim): number {
  const s = stoneAgeOf(sim)!;
  const pos = sim.agents.pos[0];
  const k = s.fauna.add(SP_RUMIAPIEDRA, pos, -2 * FAUNA_GROWN_TICKS);
  crianzaOf(sim)!.criar(k, -1, -1, -1);
  return k;
}

function preparar(sim: Sim, saberes: SaberCarros[], conAnimal: boolean): void {
  if (conAnimal) animal(sim);
  abrirCarros(sim, saberes);
  stoneAgeOf(sim)!.fuel += 40;
  sim.stock.food += 2000;
}

function armada(seed: number, saberes: SaberCarros[], conAnimal = false): { c: ResumeCase; sim: Sim; st: unknown } {
  const c = strategyCase(seed, 0, []);
  const sim = new Sim(c.sim);
  registerSystems(sim, c.register);
  const st = c.newState?.();
  // Se sabe Amansar (sin guardarlo, como `?demo=crianza`): si no, el animal se vuelve arisco y no tira.
  const sb = saberOf(sim);
  if (sb && conAnimal) {
    const was = sb.unlocked.bind(sb);
    sb.unlocked = (k: string) => k === "amansar" || was(k);
  }
  preparar(sim, saberes, conAnimal);
  return { c, sim, st };
}

const cartas = (sim: Sim, source: string) => sim.cards.filter((k) => k.source === source);

describe("10b · sin el saber, la partida de siempre", () => {
  it("misma huella con y sin el módulo, sin bloque ni flujo ni ganchos", () => {
    for (const seed of [2026, 7]) {
      const c = worldCase(seed, 0, []);
      const a = new Sim(c.sim), b = new Sim(c.sim);
      registerSystems(a, c.register);
      registerSystems(b, { ...c.register, carros: false });
      const sa = c.newState?.(), sb = c.newState?.();
      for (let d = 0; d < 25; d++) {
        correr(c, a, sa, 1);
        correr(c, b, sb, 1);
        expect(stateHash(a), `semilla ${seed}, día ${d}`).toBe(stateHash(b));
      }
      expect([...a.saveHooks.keys()]).not.toContain(CARROS_BLOB);
      expect([...a.rngs.keys()]).not.toContain(CARROS_STREAM);
      expect(noSirve(a, "rueda")).toBeNull();
      expect(carrosDe(a)).toBeNull();
      expect(carrosFoto(a)).toBeNull();
    }
  }, 240_000);
});

describe("10b · puro", () => {
  it("el trazo en L y el camino de carro que no sube escaleras sin rampa", () => {
    const sim = new Sim({ w: 32, h: 32, d: 2, seed: 1, colonists: 1 });
    const m = sim.map;
    const l = trazoL(m, 2, 2, 5, 4, 0);
    expect(l.length).toBe(4 + 2);
    expect(l[0]).toBe(m.idx(2, 2, 0));
    expect(l[l.length - 1]).toBe(m.idx(5, 4, 0));
    for (let x = 0; x < 32; x++) for (let y = 0; y < 32; y++) {
      m.setTile(m.idx(x, y, 0), Tile.Open);
      m.setTile(m.idx(x, y, 1), x < 3 && y < 3 ? Tile.Open : Tile.Rock);
    }
    m.setTile(m.idx(1, 1, 0), Tile.Stair);
    m.setTile(m.idx(1, 1, 1), Tile.Stair);
    const de = m.idx(10, 10, 0), a = m.idx(0, 0, 1);
    expect(caminoDeCarro(m, de, a, () => false)).toBeNull();
    const rampas = new Set([m.idx(1, 1, 0), m.idx(1, 1, 1)]);
    const p = caminoDeCarro(m, de, a, (i) => rampas.has(i));
    expect(p).not.toBeNull();
    expect(p![p!.length - 1]).toBe(a);
  });
});

describe("10b · con el saber", () => {
  it("la carretilla trae la piedra de cantera a la despensa, sin pasar el tope", () => {
    const { c, sim, st } = armada(2026, ["rueda", "carretilla"]);
    const car = carrosOf(sim)!;
    cantera(sim);
    let maxV = 0;
    for (let d = 0; d < 12; d++) {
      correr(c, sim, st, 1);
      maxV = Math.max(maxV, car.vehs.length);
    }
    const llegada = car.vehs.length;
    expect(llegada).toBeGreaterThan(0);
    expect(maxV).toBeLessThanOrEqual(car.tope());
    expect(car.vehs[0].k).toBe("carretilla");
    expect(car.traidas).toBeGreaterThanOrEqual(CARGA.carretilla);
    expect([...sim.saveHooks.keys()]).toContain(CARROS_BLOB);
  }, 120_000);

  it("el carro con su animal trae la piedra por el camino trazado; el primer carro es un momento", () => {
    const { c, sim, st } = armada(2026, ["rueda", "allanar"], true);
    const car = carrosOf(sim)!;
    const q = cantera(sim);
    const m = sim.map;
    sim.apply({ type: "carros", act: "allanar", x0: m.xOf(car.dep), y0: m.yOf(car.dep), x1: q.x0, y1: q.y - 1, z: 0 });
    expect(car.pend.size).toBeGreaterThan(10);
    // Justo después del primer viaje, el barrio donde descargó suma a la cuadrilla N1.
    for (let t = 0; t < 14 * TICKS_PER_DAY && car.traidas === 0; t++) {
      if (sim.tick % TICKS_PER_DAY === 0) c.daily?.(sim, st);
      sim.step();
    }
    const v = car.vehs.find((x) => x.k === "carro")!;
    expect(v).toBeDefined();
    expect(car.enBarrio(v.i)).toBeGreaterThan(0);
    expect(carrosDe(sim)!.enBarrio(v.i)).toBeLessThanOrEqual(T.N1_TOPE);
    correr(c, sim, st, 4);
    expect(car.traidas).toBeGreaterThanOrEqual(CARGA.carro);
    expect([...car.caminos.values()].filter((t) => t === CaminoTipo.Allanado || t === CaminoTipo.Tablones).length).toBeGreaterThan(5);
    expect(vistaOf(sim)!.paso(T.MOMENTO.primerCarro.id)).toBe(true);
    expect(car.nombre.length).toBeGreaterThan(0);
    const foto = carrosFoto(sim)!;
    expect(foto.vehiculos!.length % 4).toBe(0);
    expect(foto.caminos!.length).toBeGreaterThan(0);
  }, 120_000);

  it("sin animal la rueda es un juguete: carta con su causa, y el saber no sirve", () => {
    const { c, sim, st } = armada(7, ["rueda"]);
    cantera(sim);
    correr(c, sim, st, 6);
    expect(carrosOf(sim)!.vehs.length).toBe(0);
    expect(cartas(sim, T.CARTA_JUGUETE.source).length + (carrosOf(sim)!.flags & 1)).toBeGreaterThan(0);
    expect(noSirve(sim, "rueda")).toBe(T.CARTA_JUGUETE.sirve);
  }, 120_000);

  it("la carta de los atascos sale de las esperas medidas y Allanar marca las casillas", () => {
    const { c, sim, st } = armada(2026, ["rueda", "allanar"], true);
    const car = carrosOf(sim)!;
    cantera(sim);
    let card = -1;
    for (let d = 0; d < 16 && card < 0; d++) {
      correr(c, sim, st, 1);
      card = cartas(sim, T.CARTA_ATASCO.source)[0]?.id ?? -1;
    }
    expect(card).toBeGreaterThanOrEqual(0);
    const k = sim.cards.find((x) => x.id === card)!;
    expect(k.porque![0]).toMatch(/esperas/);
    expect(carrosFoto(sim)!.caminos!.some((v, i) => i % 2 === 1 && v === CaminoTipo.Fantasma)).toBe(true);
    const antes = car.pend.size + car.caminos.size;
    sim.apply({ type: "choose", card, option: 0 });
    expect(car.pend.size + car.caminos.size).toBeGreaterThan(antes);
    expect([...car.pend.keys()].every((i) => sim.map.marks[i] >= Mark.Allanar && sim.map.marks[i] <= Mark.Via)).toBe(true);
  }, 120_000);

  it("el carro sin cuña que quedó en la rampa baja solo, desparrama la carga y deja carta", () => {
    const { sim } = armada(31, ["rueda", "allanar"], true);
    const car = carrosOf(sim)!;
    const m = sim.map;
    const P = m.w * m.h;
    const arriba = m.idx(20, 20, 0);
    m.setTile(arriba, Tile.Stair);
    m.setTile(arriba + P, Tile.Stair);
    car.caminos.set(arriba, CaminoTipo.Rampa);
    car.caminos.set(arriba + P, CaminoTipo.Rampa);
    car.vehs.push({ id: 99, k: "carro", i: arriba, rueda: 10, d: 0, quien: 0, tiro: -1, carga: 5, job: -1, dest: -1, fase: 2, acc: 0, trab: 0, rota: false, via: -1, vi: 0, esp: 0 });
    sim.step();
    const v = car.vehs.find((x) => x.id === 99)!;
    expect(v.i).toBe(arriba + P);
    expect(v.carga).toBe(0);
    expect(car.montones.some((o) => o.i === arriba + P && o.n === 5)).toBe(true);
    expect(cartas(sim, T.CARTA_CUNA.source).length).toBe(1);
  });

  it("la rueda se gasta, se rompe (la rueda rajada queda a la vista) y se arregla", () => {
    const { c, sim, st } = armada(2026, ["rueda"], true);
    const car = carrosOf(sim)!;
    cantera(sim);
    const ROTA = 256;
    for (let d = 0; d < 16 && !(car.flags & ROTA); d++) {
      for (const v of car.vehs) if (!v.rota && v.rueda > 1) v.rueda = 1;
      correr(c, sim, st, 1);
    }
    expect(car.flags & ROTA).toBe(ROTA);
    expect(vistaOf(sim)!.objeto(OBJ_RUEDA_ROTA)).toBeDefined();
    correr(c, sim, st, 2);
    expect(car.vehs.every((v) => !v.rota || v.fase === 3)).toBe(true);
    expect(car.vehs.some((v) => v.rueda > 1)).toBe(true);
  }, 120_000);

  it("guardar a mitad y seguir es igual a no guardar, con carros en marcha", () => {
    const base = strategyCase(2026, 8 * TICKS_PER_DAY, [2 * TICKS_PER_DAY + 311, 5 * TICKS_PER_DAY + 7], 50);
    const r = checkSaveResume({
      ...base,
      setup: (sim) => {
        preparar(sim, ["rueda", "allanar", "carretilla"], true);
        cantera(sim);
      },
    });
    expect(r.diverged, JSON.stringify(r.diverged)).toBeNull();
    expect(carrosOf(r.reference)!.traidas).toBeGreaterThan(0);
  }, 240_000);

  it("el torno junto a la fosa: cocer tarda la mitad y es un momento", () => {
    const { c, sim, st } = armada(7, ["torno"]);
    const car = carrosOf(sim)!;
    const vi = vistaOf(sim)!;
    const fosa = vi.objeto(OBJ_FOSA) ?? vi.ponerCerca(OBJ_FOSA, 2, 6, false, car.dep)!;
    const cocer = car.st.jobs.custom[JOB_COCER]!;
    const antes = cocer.time ? cocer.time(fosa.pos) : cocer.ticks;
    correr(c, sim, st, 2);
    expect(vi.objeto(OBJ_TORNO)).toBeDefined();
    expect(cocer.time!(fosa.pos)).toBe(Math.floor((antes * T.TORNO_PCT) / 100));
    expect(vi.paso(T.MOMENTO.primerTorno.id)).toBe(true);
  }, 120_000);

  it("la vagoneta corre sola por su vía y trae la piedra del extremo lejano", () => {
    // Sin animal ni carretilla: el único vehículo del tope es la vagoneta.
    const { c, sim, st } = armada(2026, ["rueda", "vias"]);
    const car = carrosOf(sim)!;
    const q = cantera(sim);
    const m = sim.map;
    const dy = m.yOf(car.dep);
    const y = q.y > dy ? q.y - 2 : q.y + 3;
    const xd = m.xOf(car.dep);
    // Vía recta en el nivel de la superficie, de cerca de la despensa hasta la cantera.
    for (let x = Math.min(xd, q.x0); x <= Math.max(xd, q.x0); x++) if (!m.walkable(m.idx(x, y, 0))) m.setTile(m.idx(x, y, 0), Tile.Open);
    sim.apply({ type: "carros", act: "via", x0: xd, y0: y, x1: q.x0, y1: y, z: 0 });
    expect(car.vias.length).toBe(1);
    let ok = false;
    for (let d = 0; d < 16 && !ok; d++) {
      correr(c, sim, st, 1);
      ok = car.vehs.some((v) => v.k === "vagoneta") && vistaOf(sim)!.paso(T.MOMENTO.primeraVagoneta.id);
    }
    expect(ok).toBe(true);
  }, 120_000);

  it("cuesta poco: las pasadas del tramo con un carro en marcha, menos de 0,02 ms por tick", () => {
    const { c, sim, st } = armada(2026, ["rueda", "allanar", "carretilla"], true);
    const car = carrosOf(sim)!;
    cantera(sim);
    let ms = 0;
    for (const k of ["tick", "planear", "dia"] as const) {
      const f = car[k].bind(car);
      car[k] = () => {
        const t0 = performance.now();
        f();
        ms += performance.now() - t0;
      };
    }
    correr(c, sim, st, 6);
    const porTick = ms / (6 * TICKS_PER_DAY);
    console.log(`[perf carros] ${porTick.toFixed(4)} ms por tick, ${car.traidas} cargas traídas`);
    expect(car.traidas).toBeGreaterThan(0);
    expect(porTick).toBeLessThan(perfLimit(0.02));
  }, 120_000);
});
