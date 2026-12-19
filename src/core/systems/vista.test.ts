/**
 * Fase 6e, tajada 2 (vista.ts y la brasa dormida de stoneage.ts): la hoguera que duerme de noche (luz o leña), la
 * primera vez que se usa un saber (un momento por día como mucho), la tabla de muescas y guardar a mitad = no guardar.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { Activity } from "../agents";
import { registerSystems } from "./index";
import { stoneAgeOf, stoneAgeSystemOf, stoneAgeView } from "./stoneage";
import { vistaOf, VISTA_BLOB } from "./vista";
import { EMBER_RADIUS, HEARTH_COST, HEARTH_RADIUS } from "./tuning";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { saberOf } from "../saber";
import { cronicaOf } from "../cronica";
import { HechoTipo } from "../cronica/api";

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};

/** La colonia sabe además estas claves (y todos saben todo): el saber de verdad tarda años en llegar ahí. */
function grant(sim: Sim, keys: string[]): void {
  const s = saberOf(sim)!;
  const unlocked = s.unlocked.bind(s);
  s.unlocked = (k: string) => keys.includes(k) || unlocked(k);
  s.knows = () => true;
}

function flat(seed = 1) {
  const sim = new Sim({ w: 32, h: 32, d: 3, seed, colonists: 3 });
  const m = sim.map;
  for (let z = 0; z < m.d; z++)
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  registerSystems(sim, { events: { director: false, goals: false } });
  const s = stoneAgeOf(sim)!;
  for (let k = 0; k < s.fauna.cap; k++) s.fauna.remove(k);
  const cx = m.w >> 1, cy = m.h >> 1;
  sim.stock.stone = HEARTH_COST;
  s.fuel = 50;
  sim.apply({ type: "hearth", x: cx, y: cy, z: 0 });
  return { sim, m, s, sys: stoneAgeSystemOf(sim)!, v: vistaOf(sim)!, cx, cy, hp: m.idx(cx, cy, 0) };
}

/** Avanza hasta el tick del día `day` (0 = el primero) con ese desfase. */
const until = (sim: Sim, tick: number) => run(sim, Math.max(0, tick - sim.tick));

describe("brasa dormida (fase 6e)", () => {
  it("sin el saber la hoguera no duerme; con él, de noche alumbra EMBER_RADIUS casillas y de día entera", () => {
    const { sim, m, sys, cx, cy } = flat();
    const near = m.idx(cx + EMBER_RADIUS, cy, 0), far = m.idx(cx + EMBER_RADIUS + 1, cy, 0), edge = m.idx(cx + HEARTH_RADIUS, cy, 0);
    until(sim, TICKS_PER_DAY / 2 + 10); // de noche
    expect(sys.dozing(0)).toBe(false);
    expect(sys.lit(far)).toBe(true);
    grant(sim, ["fuego_lento"]);
    run(sim, 1);
    expect(sys.dozing(0)).toBe(true);
    expect(sys.lit(near)).toBe(true);
    expect(sys.lit(far)).toBe(false); // las fieras se acercan en lo oscuro
    expect(sys.warm(edge)).toBe(true); // la brasa sigue dando calor
    expect(stoneAgeView(sim)!.hearths[0]).toMatchObject({ lit: true, dozing: true });
    until(sim, TICKS_PER_DAY + 10); // amanece: la brasa sigue dormida hasta que alguien la sopla (tajada 3)
    expect(sys.dozing(0)).toBe(true);
    expect(sys.lit(edge)).toBe(false);
    // Alguien despierto pasa junto a la hoguera: la sopla (pose) y vuelve a arder entera.
    const ag = sim.agents;
    const s = stoneAgeOf(sim)!;
    let blew = -1;
    for (let t = 0; t < 400 && blew < 0; t++) {
      ag.pos[0] = m.idx(cx + 1, cy, 0);
      if (ag.activity[0] === Activity.Sleeping) ag.activity[0] = Activity.Idle;
      sim.step();
      if (s.soplando(0, sim.tick)) blew = sim.tick;
    }
    expect(blew).toBeGreaterThan(0);
    expect(sys.dozing(0)).toBe(false);
    expect(sys.lit(edge)).toBe(true);
  });

  it("luz toda la noche (por hoguera o para todas) gasta más que dormir", () => {
    const burn = (luz: boolean) => {
      const { sim, s, hp } = flat();
      grant(sim, ["fuego_lento"]);
      if (luz) sim.apply({ type: "brasa", pos: hp, luz: true });
      run(sim, 3 * TICKS_PER_DAY);
      return { used: 50 - s.fuel, sys: stoneAgeSystemOf(sim)!, v: vistaOf(sim)!, sim, hp };
    };
    const dormida = burn(false), vela = burn(true);
    expect(vela.v.velando(vela.hp)).toBe(true);
    expect(dormida.used).toBeLessThan(vela.used);
    // De noche, con luz pedida, no duerme.
    until(vela.sim, 3 * TICKS_PER_DAY + TICKS_PER_DAY / 2 + 5);
    expect(vela.sys.dozing(0)).toBe(false);
    // "Todas duermen" la vuelve a dormir.
    vela.sim.apply({ type: "brasa", pos: vela.hp, luz: false, todas: true });
    run(vela.sim, 1);
    expect(vela.sys.dozing(0)).toBe(true);
  });

  it("la primera noche que duerme queda en la crónica y sale un momento", () => {
    const { sim, v } = flat();
    grant(sim, ["fuego_lento"]);
    until(sim, TICKS_PER_DAY / 2 + 200);
    expect(v.usado("brasa_dormida")).toBe(true);
    // Fase 6a-2: la primera obra sola de los fundadores puede salir ese mismo día (un momento por día): entonces la
    // brasa sale al día siguiente.
    if (v.momentoView()?.id === "obra_sola") run(sim, TICKS_PER_DAY);
    expect(v.momentoView()).toMatchObject({ id: "brasa_dormida" });
    const c = cronicaOf(sim)!.store;
    const rows = [];
    for (let r = 0; r < c.len; r++) if (c.k[r] === HechoTipo.Otro && c.getStr(c.s[r]) === "uso:brasa_dormida") rows.push(r);
    expect(rows.length).toBe(1);
  });
});

describe("primera vez (fase 6e)", () => {
  it("como mucho un momento por día: los demás esperan su día", () => {
    const { sim, v, hp } = flat();
    grant(sim, []);
    run(sim, 5);
    v.usar("punta_endurecida", 0, hp);
    v.usar("piedra_pulida", 1, hp);
    v.usar("punta_endurecida", 2, hp); // ya usado: nada
    expect(v.seq).toBe(1);
    expect(v.momentoView()!.id).toBe("punta_endurecida");
    expect(v.cola.length).toBe(1);
    run(sim, TICKS_PER_DAY + 2 * 50); // el día siguiente, en la primera pasada
    expect(v.seq).toBe(2);
    expect(v.momentoView()!.id).toBe("piedra_pulida");
    expect(v.primera("piedra_pulida")!.tick).toBeLessThan(TICKS_PER_DAY); // la fecha es la del uso, no la del momento
  });

  it("quien no lo sabe no lo estrena", () => {
    const { sim, v, hp } = flat();
    const s = saberOf(sim)!;
    s.knows = () => false;
    v.usar("punta_endurecida", 0, hp);
    expect(v.usado("punta_endurecida")).toBe(false);
  });
});

describe("tabla de muescas (fase 6e)", () => {
  it("con Muescas de cuenta aparece junto a la hoguera y suma una muesca por día; olvidada, no suma", () => {
    const { sim, m, v, cx, cy } = flat();
    run(sim, TICKS_PER_DAY);
    expect(v.tabla).toBe(-1);
    grant(sim, ["conteo"]);
    run(sim, 2 * TICKS_PER_DAY);
    expect(v.tabla).toBeGreaterThanOrEqual(0);
    const d = Math.max(Math.abs(m.xOf(v.tabla) - cx), Math.abs(m.yOf(v.tabla) - cy));
    expect(d).toBeGreaterThanOrEqual(2);
    expect(d).toBeLessThanOrEqual(4);
    expect(v.tablaN).toBeGreaterThanOrEqual(2);
    // La tabla (los objetos de la elaboración de la 6g, como la repisa, van aparte).
    const q = Array.from(v.nivel(0));
    const sin6g = q.filter((_, i) => q[i - (i % 4)] < 8);
    expect(sin6g).toEqual([1, m.xOf(v.tabla), m.yOf(v.tabla), v.tablaN]);
    expect(v.usado("muescas")).toBe(true);
    // Se olvida: la tabla queda.
    const s = saberOf(sim)!;
    s.unlocked = () => false;
    const n = v.tablaN;
    run(sim, 2 * TICKS_PER_DAY);
    expect(v.tablaN).toBe(n); // sin muescas nuevas (la tabla cede su casilla si una obra sola la ocupa: pendiente en obras.ts)
  });
});

describe("guardar a mitad = no guardar (fase 6e)", () => {
  it("con la brasa dormida, una vela, la tabla y momentos en la cola", () => {
    // El mapa a mano (suelo abierto sobre materiales de otro mapa) se repara al cargar: se parte de una carga.
    const f = flat(7);
    const sim = loadSim(saveSim(f.sim));
    registerSystems(sim, { events: { director: false, goals: false } });
    grant(sim, ["fuego_lento", "conteo"]);
    const a = { sim, hp: f.hp, v: vistaOf(sim)! };
    a.sim.apply({ type: "brasa", pos: a.hp, luz: true });
    run(a.sim, TICKS_PER_DAY + 700); // de noche, con la tabla puesta
    a.v.usar("punta_endurecida", 0, a.hp);
    a.v.usar("piedra_pulida", 1, a.hp); // queda en la cola
    expect(a.v.cola.length).toBeGreaterThan(0);
    const buf = saveSim(a.sim);
    run(a.sim, 2 * TICKS_PER_DAY);
    const b = loadSim(buf);
    expect(b.restoreBlobs?.[VISTA_BLOB]).toBeDefined();
    registerSystems(b, { events: { director: false, goals: false } });
    grant(b, ["fuego_lento", "conteo"]);
    expect(vistaOf(b)!.velando(a.hp)).toBe(true);
    run(b, 2 * TICKS_PER_DAY);
    expect(stateHash(b)).toBe(stateHash(a.sim));
  }, 60_000);

  it("una partida sin bloque vista carga y empieza de cero", () => {
    const { sim } = flat(3);
    run(sim, 100);
    const buf = saveSim(sim);
    const b = loadSim(buf);
    delete b.restoreBlobs![VISTA_BLOB];
    registerSystems(b, { events: { director: false, goals: false } });
    expect(vistaOf(b)!.seq).toBe(0);
    expect(vistaOf(b)!.tabla).toBe(-1);
  });
});
