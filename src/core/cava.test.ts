/**
 * La colonia baja y abre sus salas (systems/cava.ts; decisión "La colonia baja y abre sus salas", 2026-12-24; ficha
 * 16 de Construcción): en una partida nueva arriba, sin órdenes, tallan la bajada y abren un dormitorio habitado en
 * pocos días; con "Preguntan todo" solo la bajada; respetan Aquí no, el agua y lo que marca el jugador (va primero);
 * Quitar deshace; guardar y seguir es igual a no guardar; misma semilla, misma partida; y cuesta poco.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile, Mark } from "./map";
import { registerSystems } from "./systems";
import { cavaOf, type Sala } from "./systems/cava";
import { obrasOf } from "./systems/obras";
import { stoneAgeOf } from "./systems/stoneage";
import { zonasOf } from "./zonas";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { Mat } from "./materials";
import { TICKS_PER_DAY } from "./calendar";
import { HEARTH_COST } from "./systems/tuning";
import { generateWorld, suggestSites, siteAt } from "./world";
import { SalaTipo } from "../content/cava";
import { perfLimit } from "./testing/perf";

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};
const HECHA = 2;

/** Una partida nueva como la del teléfono: un lugar sugerido del mundo, 128 × 128 × 10 y 7 fundadores, sin órdenes. */
function partidaNueva(seed: number) {
  const w = generateWorld(seed);
  const sg = suggestSites(w)[0];
  const sim = new Sim({ w: 128, h: 128, d: 10, colonists: 7, seed, site: siteAt(w, sg.x, sg.y) });
  registerSystems(sim, {});
  return sim;
}

/**
 * Superficie abierta y dos niveles de granito debajo; un charco en el nivel 1 a 7 casillas al este del centro. La
 * hoguera en el centro de la superficie y los colonos alrededor (todos arriba, como al empezar).
 */
function arriba(seed = 1, colonos = 6, w = 48) {
  const sim0 = new Sim({ w, h: w, d: 3, seed, colonists: colonos });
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
  sim.stock.food = 200;
  s.fuel = 200;
  sim.apply({ type: "hearth", x: c, y: c, z: 0 });
  return { sim, m: sim.map, c, cv: cavaOf(sim)! };
}

/** ¿Hay una bajada hecha (escalera arriba y abajo)? */
const bajada = (sim: Sim) => cavaOf(sim)!.salas.some((s) => s.t === SalaTipo.Escalera && s.estado === HECHA && s.celdas.every((c) => sim.map.tiles[c] === Tile.Stair));

/** Colonos que duermen (tienen su lugar) en alguna sala hecha del tipo. */
function habitada(sim: Sim, t: SalaTipo): number {
  const ob = obrasOf(sim)!;
  const celdas = new Set<number>();
  for (const s of cavaOf(sim)!.salas) if (s.t === t && s.estado === HECHA) for (const c of s.celdas) celdas.add(c);
  let n = 0;
  for (let a = 0; a < sim.agents.count; a++) if (celdas.has(ob.lugarAsignado(a))) n++;
  return n;
}

describe("la colonia baja y abre sus salas (cava.ts)", () => {
  it("partida nueva arriba, sin órdenes: en 6 días hay bajada y un dormitorio bajo la roca donde duerme alguien", () => {
    for (const seed of [1, 3, 4, 5]) {
      const sim = partidaNueva(seed);
      let dia = -1;
      for (let d = 0; d < 6 && dia < 0; d++) {
        run(sim, TICKS_PER_DAY);
        if (bajada(sim) && habitada(sim, SalaTipo.Dormir) > 0) dia = d + 1;
      }
      expect(dia, `semilla ${seed}`).toBeGreaterThan(0);
      // Antes de picar hubo fantasma con su causa ("Vamos a… aquí: …").
      const dorm = cavaOf(sim)!.salas.find((s) => s.t === SalaTipo.Dormir)!;
      expect(dorm.inicio - dorm.dia).toBeGreaterThanOrEqual(TICKS_PER_DAY);
      expect(dorm.causa).toMatch(/intemperie/);
      // Sin dejar sin comida: la comida no se acabó.
      expect(sim.stock.food, `semilla ${seed}`).toBeGreaterThan(0);
    }
  });

  it("nunca juntan una sala grande (el derrumbe): bajo tierra, ningún suelo conexo de más de 24 casillas", () => {
    for (const seed of [1, 3]) {
      const sim = partidaNueva(seed);
      run(sim, 16 * TICKS_PER_DAY);
      expect(cavaOf(sim)!.salas.filter((s) => s.estado === HECHA).length, `semilla ${seed}`).toBeGreaterThanOrEqual(3);
      const m = sim.map;
      const plane = m.w * m.h;
      const suelo = (i: number) => m.tiles[i] === Tile.Open || m.tiles[i] === Tile.Farm;
      const visto = new Uint8Array(m.tiles.length);
      let mayor = 0;
      for (const s of cavaOf(sim)!.salas)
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
      expect(mayor, `semilla ${seed}`).toBeLessThanOrEqual(24);
      expect(sim.log.some((l) => l.includes("derrumbó")), `semilla ${seed}`).toBe(false);
    }
  });

  it("fantasma visible y tarjeta con causa, Quitar y Así no; Quitar deshace y no vuelve a cavar ahí", () => {
    const { sim, m, cv } = arriba();
    run(sim, 2 * TICKS_PER_DAY);
    const dorm = cv.salas.find((s) => s.t === SalaTipo.Dormir)!;
    expect(dorm).toBeTruthy();
    // El fantasma se dibuja (forma 0, hueco) en el nivel de abajo.
    const lv = obrasOf(sim)!.nivel(dorm.z).obras;
    expect(lv.length).toBeGreaterThan(0);
    const info = obrasOf(sim)!.info(dorm.celdas[2])!;
    expect(info.cava).toBe(true);
    expect(info.causa).toMatch(/intemperie/);
    expect(info.asiNo).toBe("poner");
    const celdas = dorm.celdas.slice();
    sim.apply({ type: "obra", act: "quitar", pos: celdas[2] });
    expect(cv.salas.includes(dorm)).toBe(false);
    for (const c of celdas) expect(m.marks[c]).toBe(Mark.None);
    run(sim, 4 * TICKS_PER_DAY);
    for (const s of cv.salas) for (const c of s.celdas) expect(celdas.includes(c)).toBe(false);
  });

  it("con \"Preguntan todo\" (lo mínimo) solo tallan la bajada: las salas esperan tu sí", () => {
    const { sim, cv } = arriba(2);
    sim.apply({ type: "autonomia", nivel: 0 });
    run(sim, 6 * TICKS_PER_DAY);
    expect(bajada(sim)).toBe(true);
    expect(cv.salas.some((s) => s.t !== SalaTipo.Escalera && s.estado === HECHA)).toBe(false);
    const pide = cv.salas.find((s) => s.pide === 1)!;
    expect(pide?.t).toBe(SalaTipo.Dormir);
    // Sí: la empiezan.
    sim.apply({ type: "obra", act: "si", pos: pide.celdas[1] });
    run(sim, 3 * TICKS_PER_DAY);
    expect(pide.estado).toBe(HECHA);
  });

  it("respeta Aquí no, el agua y lo que marca el jugador (lo tuyo va primero)", () => {
    const { sim, m, c, cv } = arriba(3);
    // Aquí no sobre el lado oeste y norte del nivel de abajo.
    sim.apply({ type: "zona", act: "poner", k: "noaqui", z: 1, rect: { x0: 2, y0: 2, x1: c - 1, y1: m.h - 3 } });
    expect(zonasOf(sim)!.zonaEn(m.idx(5, c, 1))).toBe("noaqui");
    run(sim, 2 * TICKS_PER_DAY + 400);
    // Una excavación tuya pendiente que ocupa todas las manos (nueve escaleras desde la superficie, que se alcanzan):
    // la colonia no pone marcas nuevas mientras tanto. (Autonomía, tramo 1: antes servía una marca que nadie
    // alcanzaba; ahora esa no frena a nadie, ver cava-destrabar.test.ts.)
    sim.apply({ type: "designate", x0: c + 14, y0: c + 14, x1: c + 16, y1: c + 16, z: 0, mark: Mark.Stair });
    run(sim, 100); // la cuenta de lo tuyo (cada 100 ticks)
    const antes = new Set(cv.marcadas);
    run(sim, 30);
    for (const x of cv.marcadas) expect(antes.has(x)).toBe(true);
    run(sim, 6 * TICKS_PER_DAY);
    expect(cv.salas.length).toBeGreaterThan(1);
    const plane = m.w * m.h;
    for (const s of cv.salas as Sala[])
      for (const i of s.celdas) {
        expect(zonasOf(sim)!.zonaEn(i)).not.toBe("noaqui");
        // Nunca a 2 casillas del agua de su nivel ni con agua encima.
        const z = Math.floor(i / plane);
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const x = m.xOf(i) + dx,
              y = m.yOf(i) + dy;
            if (m.inBounds(x, y, z)) expect(m.tiles[m.idx(x, y, z)]).not.toBe(Tile.Water);
          }
      }
  });

  it("guardar y seguir es igual a no guardar (con el fantasma y con marcas puestas)", () => {
    for (const t of [TICKS_PER_DAY + 400, 2 * TICKS_PER_DAY + 300]) {
      const a = arriba(5);
      run(a.sim, t);
      const b = loadSim(saveSim(a.sim));
      registerSystems(b, { events: { director: false, goals: false } });
      expect(stateHash(b)).toBe(stateHash(a.sim));
      run(a.sim, 2 * TICKS_PER_DAY);
      run(b, 2 * TICKS_PER_DAY);
      expect(new Uint8Array(cavaOf(b)!.serialize())).toEqual(new Uint8Array(a.cv.serialize()));
      expect(stateHash(b)).toBe(stateHash(a.sim));
    }
  });

  it("misma semilla, misma partida; sin el módulo, nada se cava solo", () => {
    const a = arriba(7),
      b = arriba(7);
    run(a.sim, 4 * TICKS_PER_DAY);
    run(b.sim, 4 * TICKS_PER_DAY);
    expect(stateHash(a.sim)).toBe(stateHash(b.sim));
    expect(a.cv.salas.length).toBeGreaterThan(0);
    const sim0 = new Sim({ w: 48, h: 48, d: 3, seed: 7, colonists: 6 });
    registerSystems(sim0, { cava: false, events: { director: false, goals: false } });
    expect(cavaOf(sim0)).toBeUndefined();
  });

  it("costo (cimiento 7): la pasada del día y la validación caben con 500 enanos", () => {
    const { sim, m, c, cv } = arriba(1, 6, 128);
    for (let k = 0; k < 494; k++) sim.spawn(m.idx(c - 10 + (k % 20), c - 10 + (Math.floor(k / 20) % 20), 0));
    // La pasada que busca (la primera bajada con su dormitorio: la ventana entera).
    run(sim, TICKS_PER_DAY + 100);
    const t1 = performance.now();
    cv.planear();
    const busca = performance.now() - t1;
    expect(cv.salas.length).toBeGreaterThan(0);
    expect(busca).toBeLessThan(perfLimit(8));
    run(sim, 2 * TICKS_PER_DAY);
    let peor = 0,
      suma = 0;
    for (let k = 0; k < 20; k++) {
      const t0 = performance.now();
      cv.planear();
      cv.validar();
      const dt = performance.now() - t0;
      suma += dt;
      peor = Math.max(peor, dt);
    }
    if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CAVA_MEDIR) console.log(`cava: busca ${busca.toFixed(2)} ms, media ${(suma / 20).toFixed(3)} ms, peor ${peor.toFixed(3)} ms, salas ${cv.salas.length}`);
    expect(suma / 20).toBeLessThan(perfLimit(2));
    expect(peor).toBeLessThan(perfLimit(8));
  });
});
