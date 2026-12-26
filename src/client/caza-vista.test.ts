/**
 * Peleas, parte 5 ("Caza, fieras chicas y riñas"): lo que el worker manda a la vista. Mirar cada tick no cambia la
 * partida (cazando, con una fiera que ataca y con una furia); el cazador apunta y el tiro sale en el tick que la vista
 * previó; la fiera que ataca sale con su enano; la furia sale como riña con quién pegó a quién.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../core/sim";
import { Tile } from "../core/map";
import { registerSystems } from "../core/systems";
import { stoneAgeOf } from "../core/systems/stoneage";
import { FAUNA_GROWN_TICKS } from "../core/systems/tuning";
import { stateHash } from "../core/hash";
import { TICKS_PER_DAY } from "../core/calendar";
import { caosOf } from "../core/caos";
import { People } from "../core/people";
import { Break, F, NUM_FACETS } from "../core/people/data";
import { FURIA } from "../content/caos";
import { cazaTres, type CazaTres } from "./caza-vista";

/** La superficie despejada de stoneage.test.ts, sin la manada inicial. */
function llano(colonos: number, seed = 1): Sim {
  const sim = new Sim({ w: 32, h: 32, d: 4, seed, colonists: colonos });
  sim.stock.stone = 0;
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  registerSystems(sim, { events: { director: false, goals: false } });
  const s = stoneAgeOf(sim)!;
  for (let k = 0; k < s.fauna.cap; k++) s.fauna.remove(k);
  return sim;
}
const copia = (v: CazaTres): CazaTres => JSON.parse(JSON.stringify(v)) as CazaTres;

describe("caza3d", () => {
  it("la caza: apunta, tira en el tick previsto y la presa cae; mirar no cambia la partida", () => {
    const arma = () => {
      const sim = llano(3);
      const m = sim.map;
      const s = stoneAgeOf(sim)!;
      const k = s.fauna.add(0, m.idx(24, 22, 0), -FAUNA_GROWN_TICKS);
      sim.apply({ type: "hunt", animal: k, on: true });
      return { sim, k };
    };
    const a = arma(), b = arma();
    const vistas: { t: number; v: CazaTres }[] = [];
    for (let t = 0; t < 4000; t++) {
      a.sim.step();
      b.sim.step();
      const v = cazaTres(a.sim);
      if (v) vistas.push({ t: a.sim.tick, v: copia(v) });
      if (!stoneAgeOf(a.sim)!.fauna.alive(a.k) && vistas.some((x) => x.v.tiros.length)) break;
    }
    expect(stateHash(a.sim), "mirar cada tick no cambia la partida").toBe(stateHash(b.sim));
    const apuntan = vistas.filter((x) => x.v.acechan.some((c) => c.k === a.k && c.apunta));
    expect(apuntan.length).toBeGreaterThan(0);
    const tiros = vistas.flatMap((x) => x.v.tiros).filter((x) => x.k === a.k);
    const cae = tiros.find((x) => x.res === "cae");
    expect(cae, "el tiro que mata sale con lo que pasó").toBeDefined();
    // La previsión de la última foto apuntando (tick + faltan) cae a pocos ticks del tiro de verdad.
    const ult = apuntan[apuntan.length - 1];
    const ac = ult.v.acechan.find((c) => c.k === a.k)!;
    expect(Math.abs(ult.t + ac.faltan - cae!.t)).toBeLessThanOrEqual(3);
    // Y se sigue mandando un rato (lo que tarda la vista en contarlo), con la presa donde estaba.
    expect(cae!.sp).toBe(0);
  });

  it("la fiera que ataca sale con su enano y cómo terminó; mirar no cambia la partida", () => {
    const arma = () => {
      const sim = llano(1);
      sim.tick = 20 * TICKS_PER_DAY;
      sim.apply({ type: "draft", agent: 0, on: true });
      const s = stoneAgeOf(sim)!;
      const k = s.fauna.add(2, sim.agents.pos[0] + 3, -FAUNA_GROWN_TICKS);
      return { sim, k };
    };
    const a = arma(), b = arma();
    const ataques: CazaTres["ataques"] = [];
    for (let t = 0; t < 2500; t++) {
      a.sim.step();
      b.sim.step();
      const v = cazaTres(a.sim);
      if (v) for (const x of v.ataques) if (!ataques.some((y) => y.t === x.t)) ataques.push(x);
    }
    expect(stateHash(a.sim), "mirar cada tick no cambia la partida").toBe(stateHash(b.sim));
    expect(ataques.length).toBeGreaterThan(0);
    expect(ataques[0].k).toBe(a.k);
    expect(ataques[0].a).toBe(0);
    expect(["esquiva", "leve", "grave"]).toContain(ataques[0].res);
  });

  it("la furia sale como riña (quién pegó a quién y cómo quedó); mirar no cambia la partida", () => {
    const arma = () => {
      const sim = new Sim({ w: 40, h: 40, d: 3, seed: 3, colonists: 4 });
      const m = sim.map;
      for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
      m.version++;
      registerSystems(sim, { events: { director: false, goals: false }, cava: false });
      for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(18 + a, 22, 0);
      const c = caosOf(sim)!;
      c.difHook = (d) => ({ ...d, furiaPct: 100 });
      const pp = sim.people as People;
      const p = sim.agents.nameId[0], q = sim.agents.nameId[1];
      pp.facet[p * NUM_FACETS + F.colera] = FURIA.colera + 10;
      pp.stress[p] = 9900;
      pp.adjustOpinion(p, q, -90);
      pp.brk[p] = Break.Rabieta;
      pp.brkUntil[p] = sim.tick + 2000;
      return { sim, c };
    };
    const a = arma(), b = arma();
    cazaTres(a.sim); // la primera foto: lo de antes no cuenta
    a.c.crisis();
    b.c.crisis();
    a.sim.step();
    b.sim.step();
    const v = cazaTres(a.sim);
    expect(v?.rinas.length).toBe(1);
    expect(v!.rinas[0]).toMatchObject({ a: 0, b: 1, furia: true });
    expect(["grave", "muerte"]).toContain(v!.rinas[0].res);
    for (let t = 0; t < 300; t++) {
      a.sim.step();
      b.sim.step();
      cazaTres(a.sim);
    }
    expect(stateHash(a.sim), "mirar cada tick no cambia la partida").toBe(stateHash(b.sim));
  });
});
