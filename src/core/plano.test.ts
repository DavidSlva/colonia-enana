/**
 * El plano de la colonia (systems/plano.ts, ficha 15 de Construcción): sale igual con la misma semilla, respeta el agua
 * y lo del jugador, crece con la población sin mover lo hecho, ⊘ Aquí no lo manda a otra parcela, lo siguen las obras,
 * guardar y seguir es igual a no guardar, y cuesta poco.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile, Mark } from "./map";
import { registerSystems, systemsState } from "./systems";
import { planoOf, PARCELA, PLANO_BONO, PLANO_PASO } from "./systems/plano";
import { obrasOf } from "./systems/obras";
import { stoneAgeOf } from "./systems/stoneage";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { Mat } from "./materials";
import { TICKS_PER_DAY } from "./calendar";
import { HEARTH_COST } from "./systems/tuning";
import { Zona } from "../content/plano";
import { perfLimit } from "./testing/perf";

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};

/**
 * Superficie abierta; en el nivel 1, roca de granito con una sala de 9 × 9 en (20..28, 20..28), galerías en cruz hasta
 * 6..42 y un charco en (36..39, 12..15). La hoguera en el centro de la sala; los colonos en la sala.
 */
function colonia(seed = 1, colonos = 6, w = 48) {
  const sim0 = new Sim({ w, h: w, d: 3, seed, colonists: colonos });
  const m0 = sim0.map;
  const c = w >> 1;
  for (let z = 0; z < m0.d; z++)
    for (let y = 0; y < m0.h; y++)
      for (let x = 0; x < m0.w; x++) {
        const i = m0.idx(x, y, z);
        const sala = z === 1 && Math.abs(x - c) <= 4 && Math.abs(y - c) <= 4;
        const galeria = z === 1 && ((x === c && y >= 6 && y <= w - 6) || (y === c && x >= 6 && x <= w - 6));
        const charco = z === 1 && x >= c + 12 && x <= c + 15 && y >= c - 12 && y <= c - 9;
        m0.tiles[i] = charco ? Tile.Water : z === 0 || sala || galeria ? Tile.Open : Tile.Rock;
        if (z > 0) m0.mats[i] = Mat.Granito;
      }
  for (let a = 0; a < sim0.agents.count; a++) sim0.agents.pos[a] = m0.idx(c - 3 + (a % 6), c + 2, 1);
  const sim = loadSim(saveSim(sim0));
  registerSystems(sim, { events: { director: false, goals: false } });
  const s = stoneAgeOf(sim)!;
  for (let k = 0; k < s.fauna.cap; k++) s.fauna.remove(k);
  sim.stock.stone = HEARTH_COST + 20;
  s.fuel = 200;
  sim.apply({ type: "hearth", x: c, y: c, z: 1 });
  return { sim, m: sim.map, c, pl: planoOf(sim)! };
}

/** Las casillas de una zona. */
function casillas(sim: Sim, zo: { z: number; px: number; py: number }): number[] {
  const pl = planoOf(sim)!;
  const m = sim.map;
  const out: number[] = [];
  const nx = m.xOf(pl.nucleo),
    ny = m.yOf(pl.nucleo);
  for (let y = 0; y < PARCELA; y++)
    for (let x = 0; x < PARCELA; x++) {
      const xx = nx + zo.px * PARCELA - 2 + x,
        yy = ny + zo.py * PARCELA - 2 + y;
      if (m.inBounds(xx, yy, zo.z)) out.push(m.idx(xx, yy, zo.z));
    }
  return out;
}

describe("el plano de la colonia (ficha 15)", () => {
  it("se arma en el primer día alrededor de la hoguera, con núcleo, dormitorios, despensa, talleres, agua, tumbas y la reserva", () => {
    const { sim, m, c, pl } = colonia();
    run(sim, TICKS_PER_DAY);
    expect(pl.nucleo).toBe(m.idx(c, c, 1));
    expect(pl.fuego).toBe(true);
    for (const t of [Zona.Nucleo, Zona.Dormir, Zona.Despensa, Zona.Taller, Zona.Agua, Zona.Tumbas]) expect(pl.cuenta(t), `zona ${t}`).toBeGreaterThan(0);
    expect(pl.zonas.filter((z) => z.res === 1)).toHaveLength(1);
    // Lo común al centro: la despensa pegada al núcleo; los dormitorios a uno o dos pasos; las tumbas lo más lejos.
    const d = (zo: { px: number; py: number }) => Math.max(Math.abs(zo.px), Math.abs(zo.py));
    const de = (t: Zona) => pl.zonas.filter((z) => z.t === t && !z.res);
    expect(Math.min(...de(Zona.Despensa).map(d))).toBe(1);
    expect(Math.min(...de(Zona.Dormir).map(d))).toBeLessThanOrEqual(2);
    expect(Math.min(...de(Zona.Tumbas).map(d))).toBeGreaterThan(Math.max(...de(Zona.Dormir).map(d)));
    // La barra lo dijo una vez.
    expect(sim.log.some((l) => l.includes("plano"))).toBe(true);
  });

  it("sale igual con la misma semilla", () => {
    const a = colonia(3);
    const b = colonia(3);
    run(a.sim, 2 * TICKS_PER_DAY);
    run(b.sim, 2 * TICKS_PER_DAY);
    expect(new Uint8Array(a.pl.serialize())).toEqual(new Uint8Array(b.pl.serialize()));
    expect(a.pl.zonas.length).toBeGreaterThan(4);
  });

  it("respeta el agua y lo del jugador (13b): nada seco junto al agua; la zona del agua sí; nada sobre marcas", () => {
    const { sim, m, c, pl } = colonia();
    // Una marca del jugador al sur, en la parcela (0, 2).
    sim.apply({ type: "designate", x0: c, y0: c + 10, x1: c, y1: c + 10, z: 1, mark: Mark.Dig });
    run(sim, TICKS_PER_DAY);
    pl.generar();
    for (const zo of pl.zonas) {
      const ts = casillas(sim, zo);
      const agua = ts.some((i) => m.tiles[i] === Tile.Water);
      if (zo.t === Zona.Agua) expect(agua).toBe(true);
      else expect(agua, `zona ${zo.t} en (${zo.px}, ${zo.py})`).toBe(false);
      if (zo.t !== Zona.Nucleo) expect(ts.some((i) => m.marks[i] === Mark.Dig)).toBe(false);
    }
    // Los dormitorios y la despensa, tampoco a 2 casillas del agua.
    for (const zo of pl.zonas.filter((z) => z.t === Zona.Dormir || z.t === Zona.Despensa))
      for (const i of casillas(sim, zo))
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) if (m.inBounds(m.xOf(i) + dx, m.yOf(i) + dy, 1)) expect(m.tiles[m.idx(m.xOf(i) + dx, m.yOf(i) + dy, 1)]).not.toBe(Tile.Water);
  });

  it("el agua que sube quita la zona seca y la pone en otra parte, y lo dice", () => {
    const { sim, m, pl } = colonia();
    run(sim, TICKS_PER_DAY);
    const de = pl.zonas.find((z) => z.t === Zona.Despensa)!;
    const ts = casillas(sim, de);
    m.setTile(ts[ts.length - 1], Tile.Water);
    pl.generar();
    expect(pl.zonas.some((z) => z.t === Zona.Despensa && z.px === de.px && z.py === de.py)).toBe(false);
    expect(pl.cuenta(Zona.Despensa)).toBeGreaterThan(0);
    expect(sim.log[0]).toContain("agua");
  });

  it("crece al subir la población sin mover lo que ya estaba", () => {
    const { sim, m, c, pl } = colonia(1, 4);
    run(sim, TICKS_PER_DAY);
    const antes = pl.zonas.filter((z) => !z.res).map((z) => `${z.z},${z.px},${z.py},${z.t}`);
    const reserva = pl.zonas.find((z) => z.res === 1)!;
    const dorm = pl.cuenta(Zona.Dormir);
    for (let k = 0; k < 16; k++) sim.spawn(m.idx(c - 3 + (k % 6), c + 3, 1));
    pl.generar();
    const despues = pl.zonas.filter((z) => !z.res).map((z) => `${z.z},${z.px},${z.py},${z.t}`);
    for (const s of antes) expect(despues).toContain(s); // nadie se muda sin motivo
    expect(pl.cuenta(Zona.Dormir)).toBeGreaterThan(dorm);
    // Lo próximo se volvió dormitorio, y hay otra reserva.
    expect(pl.zonas.some((z) => z.px === reserva.px && z.py === reserva.py && z.z === reserva.z && z.t === Zona.Dormir && !z.res)).toBe(true);
    expect(pl.zonas.filter((z) => z.res === 1)).toHaveLength(1);
    expect(sim.log[0]).toContain("crece");
  });

  it("⊘ Aquí no manda la zona a otra parcela; Permitir la deja usar; ↺ Rehacer lo arma de nuevo", () => {
    const { sim, m, pl } = colonia();
    run(sim, TICKS_PER_DAY);
    const de = pl.zonas.find((z) => z.t === Zona.Despensa)!;
    const i = casillas(sim, de)[12];
    sim.apply({ type: "plano", act: "noaqui", pos: i });
    expect(pl.zonaEn(i)).toBeUndefined();
    expect(pl.tile(i)?.veto).toBe(true);
    expect(pl.cuenta(Zona.Despensa)).toBeGreaterThan(0);
    run(sim, TICKS_PER_DAY);
    expect(pl.zonaEn(i)).toBeUndefined(); // sigue vetada
    sim.apply({ type: "plano", act: "permitir", pos: i });
    expect(pl.tile(i)).toBeNull();
    // El núcleo no se veta.
    sim.apply({ type: "plano", act: "noaqui", pos: pl.nucleo });
    expect(pl.zonaEn(pl.nucleo)?.t).toBe(Zona.Nucleo);
    sim.apply({ type: "plano", act: "rehacer", pos: 0 });
    expect(pl.cuenta(Zona.Despensa)).toBeGreaterThan(0);
    void m;
  });

  it("el gancho: suma en su zona, resta en una que choca y en el pasillo; las obras lo siguen y lo dicen", () => {
    const { sim, m, c, pl } = colonia();
    run(sim, TICKS_PER_DAY);
    const st = systemsState(sim)!;
    const dorm = pl.zonas.find((z) => z.t === Zona.Dormir && !z.res)!;
    const de = pl.zonas.find((z) => z.t === Zona.Despensa)!;
    const i = casillas(sim, dorm)[0],
      j = casillas(sim, de)[0];
    expect(st.planoHook?.("nicho", i)).toBe(PLANO_BONO);
    expect(st.planoHook?.("estantes", j)).toBe(PLANO_BONO);
    expect(st.planoHook?.("nicho", j)).toBeLessThan(0);
    expect(st.planoHook?.("tumba", i)).toBeLessThan(0);
    expect(st.planoHook?.("nicho", m.idx(c + 6, c, 1))).toBe(PLANO_PASO);
    expect(pl.causa("nicho", i)).toContain("Según el plano");
    // En unos días los lugares para dormir caen en lo que el plano dice para dormir (núcleo, dormitorios o reserva).
    run(sim, 4 * TICKS_PER_DAY);
    const ob = obrasOf(sim)!;
    expect(ob.obras.length).toBeGreaterThan(0);
    for (const o of ob.obras) {
      const zo = pl.zonaEn(o.pos);
      expect(zo === undefined || zo.t === Zona.Nucleo || zo.t === Zona.Dormir || zo.res === 1, `obra en ${o.pos}`).toBe(true);
      expect(pl.enPaso(o.pos)).toBe(false);
    }
  });

  it("mudar el núcleo pide carta: Sí lo pasa al fuego nuevo; sin hoguera al principio, el primer fuego es el núcleo sin carta", () => {
    const { sim, m, c, pl } = colonia();
    run(sim, TICKS_PER_DAY);
    // Otra hoguera en la superficie y se quita la del núcleo.
    sim.stock.stone += HEARTH_COST;
    sim.apply({ type: "hearth", x: c, y: c, z: 0 });
    sim.apply({ type: "hearth", x: c, y: c, z: 1, remove: true });
    expect(m.tiles[m.idx(c, c, 1)]).not.toBe(Tile.Hearth);
    pl.generar();
    const card = sim.cards.find((k) => k.source === "plano:nucleo");
    expect(card).toBeDefined();
    sim.apply({ type: "choose", card: card!.id, option: 0 });
    expect(pl.nucleo).toBe(m.idx(c, c, 0));
    expect(pl.zonaEn(pl.nucleo)?.t).toBe(Zona.Nucleo);
  });

  it("guardar a mitad y seguir es igual a no guardar", () => {
    const a = colonia(5);
    run(a.sim, TICKS_PER_DAY + 300);
    a.sim.apply({ type: "plano", act: "noaqui", pos: casillas(a.sim, a.pl.zonas.find((z) => z.t === Zona.Despensa)!)[0] });
    const b = loadSim(saveSim(a.sim));
    registerSystems(b, { events: { director: false, goals: false } });
    expect(stateHash(b)).toBe(stateHash(a.sim));
    run(a.sim, 2 * TICKS_PER_DAY);
    run(b, 2 * TICKS_PER_DAY);
    expect(new Uint8Array(planoOf(b)!.serialize())).toEqual(new Uint8Array(a.pl.serialize()));
    expect(stateHash(b)).toBe(stateHash(a.sim));
  });

  it("costo (cimiento 7): con 500 enanos y la ventana más grande, la pasada del día cabe en la meta", () => {
    const { sim, m, c, pl } = colonia(1, 6, 160);
    for (let k = 0; k < 494; k++) sim.spawn(m.idx(c - 4 + (k % 9), c - 4 + (Math.floor(k / 9) % 9), 1));
    run(sim, 2);
    pl.generar();
    const ts: number[] = [];
    for (let k = 0; k < 12; k++) {
      const t = performance.now();
      pl.generar();
      ts.push(performance.now() - t);
    }
    ts.sort((x, y) => x - y);
    const med = ts[ts.length >> 1];
    console.log(`plano: R = ${pl.radio()}, ${pl.zonas.length} zonas, pasada ${med.toFixed(3)} ms (mediana), ${ts[ts.length - 1].toFixed(3)} ms (peor)`);
    expect(pl.radio()).toBeGreaterThanOrEqual(12);
    expect(med).toBeLessThan(perfLimit(2));
    // El gancho es O(1).
    const t = performance.now();
    let s = 0;
    for (let k = 0; k < 100_000; k++) s += pl.valor("nicho", m.idx(c + (k % 40) - 20, c + ((k >> 5) % 40) - 20, 1));
    const g = (performance.now() - t) / 100_000;
    console.log(`plano: gancho ${(g * 1000).toFixed(3)} µs por consulta (${s})`);
    expect(g).toBeLessThan(perfLimit(0.002));
  });
});
