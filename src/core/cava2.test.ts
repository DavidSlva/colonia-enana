/**
 * CAVA-02 y CAVA-03 (ficha 16b, decisión "Mover una sala, el comedor y el cementerio cavados", 2026-12-24): Mover una
 * sala (la prueba no cambia nada, dice lo que bloquea, confirmar la pone ahí y la cavan), el comedor (sale solo cuando
 * todos comen al raso, bajan a comer y alegra) y el cementerio (sale con tumbas al raso, la tumba siguiente es cavada y
 * va allá). Con semillas, sin juntar más de 24 casillas de suelo, guardar y seguir, misma semilla y costo.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile, Mark } from "./map";
import { registerSystems, systemsState } from "./systems";
import { cavaOf, type Cava } from "./systems/cava";
import { kill } from "./systems/needs";
import { stoneAgeOf } from "./systems/stoneage";
import { vistaOf, OBJ_TUMBA } from "./systems/vista";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { Mat } from "./materials";
import { TICKS_PER_DAY } from "./calendar";
import { HEARTH_COST } from "./systems/tuning";
import { generateWorld, suggestSites, siteAt } from "./world";
import { THOUGHT_INDEX } from "./people/data";
import { MAX_THOUGHTS } from "./people/people";
import { SalaTipo } from "../content/cava";
import { perfLimit, mejorDe } from "./testing/perf";

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};
const HECHA = 2;

function partidaNueva(seed: number) {
  const w = generateWorld(seed);
  const sg = suggestSites(w)[0];
  const sim = new Sim({ w: 128, h: 128, d: 10, colonists: 7, seed, site: siteAt(w, sg.x, sg.y) });
  registerSystems(sim, {});
  return sim;
}

/** Como en cava.test.ts: superficie abierta, dos niveles de granito y un charco en el nivel 1 al este del centro. */
function arriba(seed = 1, colonos = 6, w = 48, d = 3) {
  const sim0 = new Sim({ w, h: w, d, seed, colonists: colonos });
  const m0 = sim0.map;
  const c = w >> 1;
  for (let z = 0; z < m0.d; z++)
    for (let y = 0; y < m0.h; y++)
      for (let x = 0; x < m0.w; x++) {
        const i = m0.idx(x, y, z);
        const charco = z === 1 && x >= c + 7 && x <= c + 9 && y >= c - 1 && y <= c + 1;
        m0.tiles[i] = charco ? Tile.Water : z === 0 ? Tile.Open : Tile.Rock;
        if (z > 0) m0.mats[i] = Mat.Granito;
      }
  for (let a = 0; a < sim0.agents.count; a++) sim0.agents.pos[a] = m0.idx(c - 3 + (a % 6), c + 2, 0);
  const sim = loadSim(saveSim(sim0));
  registerSystems(sim, { events: { director: false, goals: false } });
  const s = stoneAgeOf(sim)!;
  for (let k = 0; k < s.fauna.cap; k++) s.fauna.remove(k);
  sim.stock.stone = HEARTH_COST + 20;
  sim.stock.food = 400;
  s.fuel = 200;
  sim.apply({ type: "hearth", x: c, y: c, z: 0 });
  return { sim, m: sim.map, c, cv: cavaOf(sim)! };
}

/** El mayor suelo conexo bajo tierra que toca alguna sala (como la prueba de las 24 casillas de cava.test.ts). */
function mayorSuelo(sim: Sim, cv: Cava): number {
  const m = sim.map;
  const plane = m.w * m.h;
  const suelo = (i: number) => m.tiles[i] === Tile.Open || m.tiles[i] === Tile.Farm;
  const visto = new Uint8Array(m.tiles.length);
  let mayor = 0;
  for (const s of cv.salas)
    for (const c0 of s.celdas) {
      if (s.z < 1 || visto[c0] || !suelo(c0)) continue;
      const cola = [c0];
      visto[c0] = 1;
      for (let h = 0; h < cola.length; h++) {
        const i = cola[h];
        for (const j of [i - 1, i + 1, i - m.w, i + m.w])
          if (j >= 0 && Math.floor(j / plane) === s.z && !visto[j] && suelo(j)) {
            visto[j] = 1;
            cola.push(j);
          }
      }
      mayor = Math.max(mayor, cola.length);
    }
  return mayor;
}

/** ¿Alguien tiene ahora el pensamiento? */
function conPensamiento(sim: Sim, id: string): number {
  const thT = (sim.people as unknown as { thT: Uint16Array }).thT;
  const t = THOUGHT_INDEX.get(id)! + 1;
  let n = 0;
  for (let a = 0; a < sim.agents.count; a++) {
    const pid = sim.agents.nameId[a];
    if (Array.from(thT.subarray(pid * MAX_THOUGHTS, (pid + 1) * MAX_THOUGHTS)).includes(t)) n++;
  }
  return n;
}

describe("CAVA-02: mover una sala con el dedo", () => {
  it("la prueba no cambia la partida y dice lo que bloquea; confirmar la mueve, empieza enseguida y la cavan ahí", () => {
    const { sim, m, c, cv } = arriba(2);
    run(sim, TICKS_PER_DAY + 400); // el fantasma de la bajada y su dormitorio
    const dorm = cv.salas.find((s) => s.t === SalaTipo.Dormir)!;
    const baj = cv.salas.find((s) => s.t === SalaTipo.Escalera)!;
    expect(dorm.estado).toBe(0);
    const info = cv.info(dorm.celdas[2])!;
    expect(info.moverTxt).toMatch(/Toca dónde abrir el dormitorio/);
    expect(cv.info(baj.celdas[0])!.moverTxt).toBeUndefined();
    // El otro lado del pie de la bajada.
    const pie = baj.celdas[1];
    const dx = Math.sign(m.xOf(dorm.celdas[0]) - m.xOf(pie)),
      dy = Math.sign(m.yOf(dorm.celdas[0]) - m.yOf(pie));
    const to = m.idx(m.xOf(pie) - 3 * dx, m.yOf(pie) - 3 * dy, 1);
    const h0 = stateHash(sim);
    // cimiento 7: la prueba mira como mucho 144 rectángulos. No guarda nada entre llamadas: si la máquina cargada la
    // frena, se repite (hasta tres) y cuenta la mejor (COSTO-01).
    let r = null as ReturnType<typeof cv.probarMover>;
    const tope = perfLimit(4);
    const { costo } = mejorDe({ costo: tope }, (c) => {
      const t0 = performance.now();
      const x = cv.probarMover(dorm.celdas[2], to)!;
      const costo = performance.now() - t0;
      if (c === 0) r = x;
      return { costo };
    });
    expect(costo).toBeLessThan(tope);
    if (!r) throw new Error("probarMover no respondió");
    expect(stateHash(sim)).toBe(h0);
    expect(r.ok, r.texto).toBe(true);
    expect(r.celdas).toContain(to);
    expect(r.texto).toMatch(/^Aquí sí: 13 casillas/);
    // Lo que bloquea, en palabras: el agua, la superficie, lo tuyo y la bajada.
    expect(cv.probarMover(dorm.celdas[2], m.idx(c + 6, c, 1))!.texto).toMatch(/agua/);
    expect(cv.probarMover(dorm.celdas[2], m.idx(c + 12, c + 12, 0))!.texto).toMatch(/no hay roca/);
    sim.apply({ type: "designate", x0: 4, y0: 4, x1: 6, y1: 6, z: 1, mark: Mark.Dig });
    expect(cv.probarMover(dorm.celdas[2], m.idx(5, 5, 1))!.texto).toMatch(/marcaste algo tú/);
    expect(cv.probarMover(baj.celdas[0], to)!.texto).toMatch(/La bajada no se mueve/);
    expect(cv.probarMover(dorm.celdas[2], m.idx(c - 12, c - 12, 1))!.texto).toMatch(/pasillo cavado/);
    sim.apply({ type: "designate", x0: 4, y0: 4, x1: 6, y1: 6, z: 1, mark: Mark.None });
    // Confirmar: la orden de siempre.
    sim.apply({ type: "obra", act: "mover", pos: dorm.celdas[2], to });
    expect(dorm.celdas).toEqual(r.celdas);
    expect(dorm.inicio).toBe(sim.tick);
    expect(cv.info(to)!.porque[0]).toBe("Donde la pusiste tú");
    run(sim, 4 * TICKS_PER_DAY);
    expect(dorm.estado).toBe(HECHA);
    expect(m.tiles[to]).toBe(Tile.Open);
    // Empezada, ya no se mueve.
    expect(mayorSuelo(sim, cv)).toBeLessThanOrEqual(24);
  });
});

describe("CAVA-03: el comedor y el cementerio cavados", () => {
  it("partidas nuevas: el comedor sale solo cuando todos comen al raso, bajan a comer ahí y alegra; nunca más de 24 casillas juntas", () => {
    for (const seed of [1, 4]) {
      const sim = partidaNueva(seed);
      const cv = cavaOf(sim)!;
      let dia = -1,
        comieron = 0,
        contentos = 0;
      for (let d = 0; d < 18; d++) {
        for (let k = 0; k < 12; k++) {
          run(sim, TICKS_PER_DAY / 12);
          comieron = Math.max(comieron, cv.enComedor);
          contentos = Math.max(contentos, conPensamiento(sim, "comio_en_comedor"));
        }
        if (dia < 0 && cv.hechas(SalaTipo.Comedor).length) dia = d + 1;
      }
      const com = cv.salas.find((s) => s.t === SalaTipo.Comedor)!;
      expect(com, `semilla ${seed}`).toBeTruthy();
      expect(com.causa, `semilla ${seed}`).toMatch(/de pie/);
      expect(dia, `semilla ${seed}`).toBeGreaterThan(0);
      expect(comieron, `semilla ${seed}`).toBeGreaterThanOrEqual(4);
      expect(contentos, `semilla ${seed}`).toBeGreaterThanOrEqual(4);
      expect(cv.fueraAyer, `semilla ${seed}`).toBeLessThan(sim.agents.alive);
      // La tarjeta del comedor abierto.
      const inf = cv.info(com.celdas[2])!;
      expect(inf.estado).toBe("hecha");
      expect(inf.cuando).toMatch(/Ya está abierto/);
      expect(mayorSuelo(sim, cv), `semilla ${seed}`).toBeLessThanOrEqual(24);
      expect(sim.stock.food, `semilla ${seed}`).toBeGreaterThan(0);
    }
  });

  it("el cementerio: tumbas al raso lo piden, sale apartado y el difunto siguiente va a una tumba cavada allá", () => {
    const { sim, m, cv } = arriba(4, 6, 48, 5);
    const st = systemsState(sim)!;
    run(sim, 5 * TICKS_PER_DAY);
    expect(cv.hechas(SalaTipo.Dormir).length).toBeGreaterThan(0);
    kill(sim, st, 5, "vejez");
    let cem = -1;
    for (let d = 0; d < 24 && cem < 0; d++) {
      run(sim, TICKS_PER_DAY);
      if (cv.hechas(SalaTipo.Cementerio).length) cem = d;
    }
    const sala = cv.salas.find((s) => s.t === SalaTipo.Cementerio)!;
    expect(sala, cv.salas.map((s) => s.t).join(",")).toBeTruthy();
    expect(sala.causa).toMatch(/tumba al raso/);
    expect(cem).toBeGreaterThanOrEqual(0);
    // Apartado: a más de 4 casillas de los dormitorios, comedores, despensas y cuartos de curar del nivel.
    for (const o of cv.salas)
      if (o.z === sala.z && [SalaTipo.Dormir, SalaTipo.Comedor, SalaTipo.Despensa, SalaTipo.Curar].includes(o.t))
        for (const a of o.celdas) for (const b of sala.celdas) expect(Math.max(Math.abs(m.xOf(a) - m.xOf(b)), Math.abs(m.yOf(a) - m.yOf(b)))).toBeGreaterThan(4);
    const vi = vistaOf(sim)!;
    expect(vi.objs.filter((o) => o.t === OBJ_TUMBA && o.n === 0).length).toBe(1); // el montículo de antes queda
    kill(sim, st, 4, "vejez");
    run(sim, 2 * TICKS_PER_DAY);
    const cavadas = vi.objs.filter((o) => o.t === OBJ_TUMBA && o.n === 1);
    expect(cavadas.length).toBe(1);
    expect(sala.celdas).toContain(cavadas[0].pos);
    expect(vi.tarjetaEn(cavadas[0].pos)!.titulo).toMatch(/Tumba cavada/);
    expect(cv.info(sala.celdas[1])!.cuando).toMatch(/una tumba ocupada de 9/);
    expect(mayorSuelo(sim, cv)).toBeLessThanOrEqual(24);
  });

  it("guardar y seguir es igual a no guardar (con comedor, cementerio, comidas e intentos de ir a comer)", () => {
    const sim = partidaNueva(5);
    run(sim, 11 * TICKS_PER_DAY + 517);
    const cv = cavaOf(sim)!;
    expect(cv.hechas(SalaTipo.Comedor).length).toBeGreaterThan(0);
    const b = loadSim(saveSim(sim));
    registerSystems(b, {});
    expect(stateHash(b)).toBe(stateHash(sim));
    run(sim, 2 * TICKS_PER_DAY);
    run(b, 2 * TICKS_PER_DAY);
    expect(new Uint8Array(cavaOf(b)!.serialize())).toEqual(new Uint8Array(cv.serialize()));
    expect(stateHash(b)).toBe(stateHash(sim));
  });

  it("misma semilla, misma partida (con el comedor y Mover)", () => {
    const a = arriba(7),
      b = arriba(7);
    for (const x of [a, b]) {
      run(x.sim, TICKS_PER_DAY + 400);
      const dorm = x.cv.salas.find((s) => s.t === SalaTipo.Dormir)!;
      const pie = x.cv.salas.find((s) => s.t === SalaTipo.Escalera)!.celdas[1];
      const m = x.m;
      const dx = Math.sign(m.xOf(dorm.celdas[0]) - m.xOf(pie)),
        dy = Math.sign(m.yOf(dorm.celdas[0]) - m.yOf(pie));
      x.sim.apply({ type: "obra", act: "mover", pos: dorm.celdas[2], to: m.idx(m.xOf(pie) - 3 * dx, m.yOf(pie) - 3 * dy, 1) });
      run(x.sim, 10 * TICKS_PER_DAY);
    }
    expect(stateHash(a.sim)).toBe(stateHash(b.sim));
    expect(a.cv.salas.find((s) => s.t === SalaTipo.Dormir)!.r1).toBe(8);
  });

  it("costo (cimiento 7): ir a comer y buscar la tumba caben con 500 enanos", () => {
    // La partida es determinista: si la máquina cargada frena la medida, se arma otra igual (hasta tres) y de cada cifra
    // cuenta la mejor (COSTO-01). Los topes no cambian.
    const topes = { comer: perfLimit(8), tumba: perfLimit(1) };
    let comedores = 0;
    const { comer, tumba } = mejorDe(topes, () => {
      const sim = partidaNueva(1);
      run(sim, 12 * TICKS_PER_DAY);
      const cv = cavaOf(sim)!;
      comedores = cv.hechas(SalaTipo.Comedor).length;
      if (!comedores) return { comer: Infinity, tumba: Infinity };
      const m = sim.map;
      const com = cv.hechas(SalaTipo.Comedor)[0];
      const c0 = com.celdas[1];
      for (let k = 0; k < 493; k++) sim.spawn(m.idx(m.xOf(c0) - 10 + (k % 20), m.yOf(c0) - 10 + (Math.floor(k / 20) % 20), m.zOf(c0)));
      run(sim, 1);
      // La peor pasada de necesidades: todos con hambre a la vez (el tope de caminos por tick reparte los demás).
      const ag = sim.agents;
      ag.tierLists();
      const t0 = performance.now();
      for (let a = 0; a < ag.count; a++) cv.irAComer(a);
      const comer = performance.now() - t0;
      const t2 = performance.now();
      for (let k = 0; k < 50; k++) cv.tumbaEn(com.celdas[0]);
      const tumba = (performance.now() - t2) / 50;
      return { comer, tumba };
    });
    expect(comedores).toBeGreaterThan(0);
    if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CAVA_MEDIR) console.log(`cava2: comer ${comer.toFixed(2)} ms (500), tumba ${tumba.toFixed(4)} ms`);
    expect(comer).toBeLessThan(topes.comer);
    expect(tumba).toBeLessThan(topes.tumba);
  }, 60_000);
});
