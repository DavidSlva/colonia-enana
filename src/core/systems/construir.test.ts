/**
 * Menú 🔨 Construir (construir.ts): Demoler, Pulir y Muro con material. Cada orden: designar, que un colono la haga, el
 * material gastado o devuelto, lo que no se puede (con su causa), Cancelar y guardar y seguir igual a no guardar.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile, Mark } from "../map";
import { registerSystems, systemsState } from "./index";
import { construirOf, TemaDe } from "./construir";
import { crewOf } from "./n1";
import { Tier } from "../agents";
import { DETAIL_CAP } from "../people/life";
import { stoneAgeOf } from "./stoneage";
import { obrasOf } from "./obras";
import { saberOf } from "../saber";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { FARM_COST, HEARTH_COST, MURO_COST, SUELO_COST } from "./tuning";
import { Mat } from "../materials";
import { CONSTRUIR as T } from "../../content/construir";

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};
/** Corre hasta que `done` o se acaban los ticks; devuelve si terminó. */
const until = (sim: Sim, done: () => boolean, max = 4000) => {
  for (let i = 0; i < max && !done(); i++) sim.step();
  return done();
};

function saberPulir(sim: Sim): void {
  const s = saberOf(sim)!;
  const has = s.has.bind(s);
  s.has = (id: string) => id === "piedra_pulida" || has(id);
}

/**
 * Superficie abierta; en el nivel 1, roca de granito con un cuarto cerrado de 5 × 5 (x, y de 10 a 14) donde están los
 * colonos. Se parte de una carga (el mapa a mano se repara al cargar), así guardar y seguir compara igual.
 */
function cuarto(seed = 1, pulir = false) {
  const sim0 = new Sim({ w: 32, h: 32, d: 3, seed, colonists: 3 });
  const m0 = sim0.map;
  for (let z = 0; z < m0.d; z++)
    for (let y = 0; y < m0.h; y++)
      for (let x = 0; x < m0.w; x++) {
        const i = m0.idx(x, y, z);
        const sala = z === 1 && x >= 10 && x <= 14 && y >= 10 && y <= 14;
        m0.tiles[i] = z === 0 || sala ? Tile.Open : Tile.Rock;
        if (z > 0) m0.mats[i] = Mat.Granito;
      }
  for (let a = 0; a < sim0.agents.count; a++) sim0.agents.pos[a] = m0.idx(11 + a, 12, 1);
  sim0.stock.stone = 0;
  const sim = loadSim(saveSim(sim0));
  registerSystems(sim, { events: { director: false, goals: false } });
  if (pulir) saberPulir(sim);
  const s = stoneAgeOf(sim)!;
  for (let k = 0; k < s.fauna.cap; k++) s.fauna.remove(k);
  return { sim, m: sim.map, c: construirOf(sim)!, st: systemsState(sim)! };
}

const rect = (x: number, y: number, z: number, x1 = x, y1 = y) => ({ x0: x, y0: y, x1, y1, z });

describe("Demoler", () => {
  it("un colono desarma el huerto y vuelve la mitad de su piedra; sembrado, pide confirmar", () => {
    const { sim, m, c } = cuarto();
    sim.stock.stone = FARM_COST;
    sim.apply({ type: "farm", ...rect(13, 13, 1) });
    const i = m.idx(13, 13, 1);
    expect(m.tiles[i]).toBe(Tile.Farm);
    expect(sim.stock.stone).toBe(0);
    const prev = c.orden("demoler", 13, 13, 13, 13, 1, undefined, false);
    expect(prev.n).toBe(1);
    expect(m.marks[i]).toBe(Mark.None); // la vista previa no cambia nada
    sim.apply({ type: "construir", act: "demoler", ...rect(13, 13, 1) });
    expect(m.marks[i]).toBe(Mark.Quitar);
    expect(until(sim, () => m.tiles[i] === Tile.Open)).toBe(true);
    expect(m.marks[i]).toBe(Mark.None);
    expect(sim.stock.stone).toBe(Math.ceil(FARM_COST / 2));
    expect(sim.log.some((l) => l.includes("desarmó el huerto"))).toBe(true);
  });

  it("la hoguera devuelve la mitad (hacia arriba) y, si es la única, la vista previa avisa", () => {
    const { sim, m, c } = cuarto();
    sim.stock.stone = HEARTH_COST;
    sim.apply({ type: "hearth", x: 12, y: 11, z: 1 });
    const i = m.idx(12, 11, 1);
    expect(m.tiles[i]).toBe(Tile.Hearth);
    expect(c.orden("demoler", 12, 11, 12, 11, 1, undefined, false).avisos).toContain(T.aviso.unicaHoguera);
    sim.apply({ type: "construir", act: "demoler", ...rect(12, 11, 1) });
    expect(until(sim, () => m.tiles[i] === Tile.Open)).toBe(true);
    expect(stoneAgeOf(sim)!.hearthPos).not.toContain(i);
    expect(sim.stock.stone).toBe(Math.ceil(HEARTH_COST / 2));
  });

  it("lo que no se puede dice por qué: roca viva, suelo vacío y la única escalera entre dos niveles", () => {
    const { sim, m, c } = cuarto();
    expect(c.queDemoler(m.idx(5, 5, 1))).toBe(T.no.roca);
    expect(c.queDemoler(m.idx(12, 12, 1))).toBe(T.no.nada);
    // Una sola escalera entre la superficie y el nivel 1.
    m.setTile(m.idx(12, 10, 0), Tile.Stair);
    m.setTile(m.idx(12, 10, 1), Tile.Stair);
    const p = c.orden("demoler", 12, 10, 12, 10, 1, undefined, false);
    expect(p.n).toBe(0);
    expect(p.no).toEqual([T.no.escaleraSup(1)]);
    sim.apply({ type: "construir", act: "demoler", ...rect(12, 10, 1) });
    expect(m.marks[m.idx(12, 10, 1)]).toBe(Mark.None);
    // Con otra escalera, sí: un colono la desarma y queda suelo.
    m.setTile(m.idx(14, 14, 0), Tile.Stair);
    m.setTile(m.idx(14, 14, 1), Tile.Stair);
    sim.apply({ type: "construir", act: "demoler", ...rect(12, 10, 1) });
    expect(m.marks[m.idx(12, 10, 1)]).toBe(Mark.Quitar);
    // La otra ya no se puede: quedaría sin paso (la marcada no cuenta).
    expect(c.orden("demoler", 14, 14, 14, 14, 1, undefined, false).no).toEqual([T.no.escaleraSup(1)]);
    expect(until(sim, () => m.tiles[m.idx(12, 10, 1)] === Tile.Open)).toBe(true);
  });

  it("una obra hecha (un jergón con dueño) avisa y la quita un colono con el Quitar de las obras", () => {
    const { sim, m, c } = cuarto();
    const ob = obrasOf(sim)!;
    let pos = -1;
    const hecha = () => {
      for (let y = 6; y <= 18; y++)
        for (let x = 6; x <= 18; x++) {
          const o = ob.obraAt(m.idx(x, y, 1));
          if (o && o.estado === 2) {
            pos = m.idx(x, y, 1);
            return true;
          }
        }
      return false;
    };
    expect(until(sim, hecha, 6 * 1200)).toBe(true);
    const o = ob.obraAt(pos)!;
    const r = c.queDemoler(pos);
    expect(typeof r).toBe("object");
    if (o.dueno >= 0) expect((r as { aviso?: string }).aviso).toContain("duerme");
    sim.apply({ type: "construir", act: "demoler", x0: m.xOf(pos), y0: m.yOf(pos), x1: m.xOf(pos), y1: m.yOf(pos), z: 1 });
    expect(m.marks[pos]).toBe(Mark.Quitar);
    run(sim, 200); // las obras no la desarman solas por la marca: la espera el colono
    expect(until(sim, () => !ob.obraAt(pos))).toBe(true);
    expect(m.marks[pos]).toBe(Mark.None);
  }, 60_000);

  it("Cancelar quita la marca de demoler y nadie desarma nada", () => {
    const { sim, m } = cuarto();
    const i = m.idx(13, 12, 1);
    sim.stock.stone = FARM_COST;
    sim.apply({ type: "farm", ...rect(13, 12, 1) });
    sim.apply({ type: "construir", act: "demoler", ...rect(13, 12, 1) });
    expect(m.marks[i]).toBe(Mark.Quitar);
    run(sim, 2);
    sim.apply({ type: "designate", ...rect(10, 10, 1, 14, 14), mark: Mark.None });
    expect(m.marks[i]).toBe(Mark.None);
    run(sim, 600);
    expect(m.tiles[i]).toBe(Tile.Farm);
  });
});

describe("Pulir", () => {
  it("sin Piedra pulida no se puede, y lo dice", () => {
    const { m, c } = cuarto();
    expect(c.quePulir(m.idx(12, 9, 1))).toBe(T.no.pulirSaber);
  });

  it("pulen las paredes y el suelo del cuarto y la calidad lo cuenta", () => {
    const { sim, m, c } = cuarto(1, true);
    const ob = obrasOf(sim)!;
    const antes = ob.calidad(m.idx(12, 12, 1))!;
    expect(antes).toBeTruthy();
    expect(c.quePulir(m.idx(12, 12, 0))).toBe(T.no.pulirArriba);
    expect(c.quePulir(m.idx(3, 3, 1))).toBe(T.no.pulirLlegar);
    sim.apply({ type: "construir", act: "pulir", ...rect(9, 9, 1, 15, 15) });
    // 25 de suelo y 20 de pared (las esquinas no dan a ningún lado).
    let marcas = 0;
    for (let y = 9; y <= 15; y++) for (let x = 9; x <= 15; x++) if (m.marks[m.idx(x, y, 1)] === Mark.Pulir) marcas++;
    expect(marcas).toBe(45);
    expect(until(sim, () => c.pulidas.size === 45, 20000)).toBe(true);
    const despues = ob.calidad(m.idx(12, 12, 1))!;
    expect(despues.causas.some((s) => s.includes("paredes pulidas"))).toBe(true);
    expect(despues.causas.some((s) => s.includes("suelo pulido"))).toBe(true);
    expect(antes.causas.some((s) => s.includes("pulid"))).toBe(false);
    // Excavar una pared pulida la borra de las pulidas.
    sim.apply({ type: "designate", ...rect(12, 9, 1), mark: Mark.Dig });
    expect(until(sim, () => m.tiles[m.idx(12, 9, 1)] === Tile.Open)).toBe(true);
    expect(c.pulida(m.idx(12, 9, 1))).toBe(false);
  }, 60_000);
});

describe("Muro con material", () => {
  it("la roca excavada entra con su material; el muro gasta 2 del elegido y demolerlo devuelve 1", () => {
    const { sim, m, c } = cuarto();
    sim.apply({ type: "designate", ...rect(10, 9, 1, 14, 9), mark: Mark.Dig });
    expect(until(sim, () => sim.stock.stone >= 5)).toBe(true);
    expect(c.piedras[Mat.Granito]).toBe(5);
    expect(c.masAbundante()).toBe(Mat.Granito);
    expect(c.piedrasView()[0]).toEqual({ mat: Mat.Granito, name: "granito", n: 5 });
    // Alcanza para dos muros (4 piedras); el tercero dice por qué no.
    const p = c.orden("muro", 10, 13, 12, 13, 1, Mat.Granito, false);
    expect(p.n).toBe(2);
    expect(p.no[0]).toBe(T.no.muroMaterial("granito", MURO_COST));
    sim.apply({ type: "construir", act: "muro", ...rect(10, 13, 1, 12, 13), mat: Mat.Granito });
    const a = m.idx(10, 13, 1), b = m.idx(11, 13, 1);
    expect(m.marks[a]).toBe(Mark.Muro);
    expect(m.marks[m.idx(12, 13, 1)]).toBe(Mark.None);
    expect(until(sim, () => m.tiles[a] === Tile.Rock && m.tiles[b] === Tile.Rock)).toBe(true);
    expect(m.mats[a]).toBe(Mat.Granito);
    expect(sim.stock.stone).toBe(1);
    expect(c.piedras[Mat.Granito]).toBe(1);
    expect(c.esMuro(a)).toBe(true);
    // Nadie quedó adentro de la piedra.
    for (let k = 0; k < sim.agents.count; k++) expect(m.walkable(sim.agents.pos[k])).toBe(true);
    // Demoler un muro: se marca como excavar y devuelve 1.
    expect(c.queDemoler(a)).toMatchObject({ tipo: "muro", piedra: MURO_COST / 2 });
    sim.apply({ type: "construir", act: "demoler", ...rect(10, 13, 1) });
    expect(m.marks[a]).toBe(Mark.Dig);
    expect(until(sim, () => m.tiles[a] === Tile.Open)).toBe(true);
    expect(sim.stock.stone).toBe(2);
    expect(c.esMuro(a)).toBe(false);
  });

  it("sin piedra lo dice; lo que se gasta en otra cosa sale de la reserva", () => {
    const { sim, c } = cuarto();
    expect(c.orden("muro", 11, 11, 11, 11, 1, undefined, false).no).toEqual([T.no.muroPiedra]);
    c.piedras[Mat.Granito] = 6;
    sim.stock.stone = 6;
    sim.stock.stone -= 2; // un huerto, una hoguera, un trato…
    c.cuadrar();
    expect(c.piedras[Mat.Granito]).toBe(4);
    sim.stock.stone += 3; // lo que vuelve sin material conocido
    c.cuadrar();
    expect(c.piedras[0]).toBe(3);
    expect(c.piedrasView().map((p) => p.name)).toEqual(["granito", T.piedraSuelta]);
  });
});

describe("guardar y seguir", () => {
  it("con marcas de demoler, pulir y muro pendientes, guardar a mitad = no guardar", () => {
    const a = cuarto(3, true);
    a.sim.stock.stone = FARM_COST;
    a.sim.apply({ type: "farm", ...rect(14, 14, 1) });
    a.sim.apply({ type: "designate", ...rect(10, 9, 1, 14, 9), mark: Mark.Dig });
    run(a.sim, 700);
    a.sim.apply({ type: "construir", act: "demoler", ...rect(14, 14, 1) });
    a.sim.apply({ type: "construir", act: "pulir", ...rect(10, 15, 1, 14, 15) });
    a.sim.apply({ type: "construir", act: "muro", ...rect(10, 10, 1, 11, 10) });
    run(a.sim, 30);
    const buf = saveSim(a.sim);
    run(a.sim, 900);
    const b = loadSim(buf);
    registerSystems(b, { events: { director: false, goals: false } });
    saberPulir(b);
    const sb = stoneAgeOf(b)!;
    expect(sb).toBeTruthy();
    run(b, 900);
    expect(construirOf(b)!.pulidas.size).toBe(a.c.pulidas.size);
    expect(Array.from(construirOf(b)!.piedras)).toEqual(Array.from(a.c.piedras));
    expect(stateHash(b)).toBe(stateHash(a.sim));
  }, 60_000);
});

// ---------------------------------------------------------------- tramo 2: Suelo, Grabar, combustible y N1

/** Cava la fila y = 9 (x de 10 a 14) y la y = 15: 10 piedras de granito en la reserva. */
function piedraGranito(sim: Sim) {
  sim.apply({ type: "designate", ...rect(10, 9, 1, 14, 9), mark: Mark.Dig });
  sim.apply({ type: "designate", ...rect(10, 15, 1, 14, 15), mark: Mark.Dig });
  expect(until(sim, () => construirOf(sim)!.piedras[Mat.Granito] >= 10, 8000)).toBe(true);
}

describe("Suelo (tramo 2)", () => {
  it("se enlosa con el material elegido, la calidad lo cuenta y demoler devuelve la piedra con su material", () => {
    const { sim, m, c } = cuarto();
    const ob = obrasOf(sim)!;
    piedraGranito(sim);
    const s0 = sim.stock.stone;
    // Marcar el suelo del cuarto (y = 10 a 12): 15 casillas, pero solo alcanza la piedra que hay.
    const p = c.orden("suelo", 10, 10, 14, 12, 1, Mat.Granito, false);
    expect(p.n).toBe(Math.min(15, Math.floor(c.piedras[Mat.Granito] / SUELO_COST)));
    sim.apply({ type: "construir", act: "suelo", ...rect(10, 10, 1, 14, 12), mat: Mat.Granito });
    const i = m.idx(11, 11, 1);
    expect(m.marks[i]).toBe(Mark.Suelo);
    expect(c.tile(i).marca).toBe("suelo");
    expect(until(sim, () => c.losas.size === p.n, 8000)).toBe(true);
    expect(sim.stock.stone).toBe(s0 - p.n * SUELO_COST);
    expect(c.losa(i)).toBe(true);
    expect(c.tile(i).losa).toBe("granito");
    // Un suelo de losas es de piedra: se puede pulir. Y con la mitad del suelo enlosado, el cuarto lo cuenta.
    expect(c.queSuelo(i)).toBe(T.no.enlosado);
    const cal = ob.calidad(m.idx(12, 12, 1))!;
    if (p.n * 2 >= 35) expect(cal.causas.some((s) => s.includes("suelo de losas"))).toBe(true);
    // Demoler una losa: un colono la levanta y vuelve 1 piedra de granito.
    const g0 = c.piedras[Mat.Granito];
    sim.apply({ type: "construir", act: "demoler", ...rect(11, 11, 1) });
    expect(m.marks[i]).toBe(Mark.Quitar);
    expect(until(sim, () => !c.losa(i))).toBe(true);
    expect(c.piedras[Mat.Granito]).toBe(g0 + Math.ceil(SUELO_COST / 2));
    expect(m.mats[i]).toBe(Mat.Granito);
    expect(sim.log.some((l) => l.includes("desarmó la losa"))).toBe(true);
  }, 60_000);

  it("Cancelar quita la marca de suelo y no se gasta piedra", () => {
    const { sim, m, c } = cuarto();
    c.piedras[Mat.Granito] = 4;
    sim.stock.stone = 4;
    sim.apply({ type: "construir", act: "suelo", ...rect(11, 11, 1, 12, 11), mat: Mat.Granito });
    expect(m.marks[m.idx(11, 11, 1)]).toBe(Mark.Suelo);
    sim.apply({ type: "designate", ...rect(10, 10, 1, 14, 14), mark: Mark.None });
    run(sim, 600);
    expect(c.losas.size).toBe(0);
    expect(sim.stock.stone).toBe(4);
  });

  it("sin piedra lo dice", () => {
    const { c } = cuarto();
    expect(c.orden("suelo", 11, 11, 11, 11, 1, undefined, false).no).toEqual([T.no.sueloPiedra]);
  });
});

describe("Grabar (tramo 2)", () => {
  it("sobre lo pulido: un colono graba un tema, la tarjeta lo dice y el cuarto sube", () => {
    const { sim, m, c } = cuarto(2, true);
    const ob = obrasOf(sim)!;
    const w = m.idx(12, 9, 1);
    expect(c.queGrabar(w)).toBe(T.no.grabarPulir);
    expect(c.orden("grabar", 12, 9, 12, 9, 1, undefined, false).no).toEqual([T.no.grabarPulir]);
    sim.apply({ type: "construir", act: "pulir", ...rect(12, 9, 1) });
    expect(until(sim, () => c.pulida(w))).toBe(true);
    expect(c.tile(w).grabar).toBeNull();
    const antes = ob.calidad(m.idx(12, 12, 1))!;
    sim.apply({ type: "construir", act: "grabar", ...rect(12, 9, 1) });
    expect(m.marks[w]).toBe(Mark.Grabar);
    expect(until(sim, () => !!c.grabado(w), 8000)).toBe(true);
    const g = c.grabado(w)!;
    expect([TemaDe.Vetas, TemaDe.Relato, TemaDe.Cronica]).toContain(g.de);
    expect(c.tile(w).grabado).toMatch(/^🖋 Grabado por .+ el año \d+: /);
    expect(c.tile(w).grabar).toBe(T.no.grabado);
    const despues = ob.calidad(m.idx(12, 12, 1))!;
    expect(despues.causas.some((s) => s.includes("grabado"))).toBe(true);
    expect(despues.puntos).toBe(antes.puntos + 1);
    // Excavar la pared se lleva el grabado.
    sim.apply({ type: "designate", ...rect(12, 9, 1), mark: Mark.Dig });
    expect(until(sim, () => m.tiles[w] === Tile.Open)).toBe(true);
    expect(c.grabado(w)).toBeUndefined();
  }, 60_000);

  it("el tema sale de la crónica cuando hay hechos notables", () => {
    const { sim, m, c } = cuarto(4, true);
    sim.cronica?.record({ t: sim.tick, k: 0 as never, i: 3, x: "Se fundó la colonia bajo el granito." });
    const w = m.idx(10, 9, 1);
    sim.apply({ type: "construir", act: "pulir", ...rect(10, 9, 1) });
    expect(until(sim, () => c.pulida(w))).toBe(true);
    sim.apply({ type: "construir", act: "grabar", ...rect(10, 9, 1) });
    expect(until(sim, () => !!c.grabado(w), 8000)).toBe(true);
    expect(c.grabado(w)!.de).not.toBe(TemaDe.Vetas);
    expect(sim.log.some((l) => l.includes("grabó en la pared"))).toBe(true);
  }, 60_000);
});

describe("La hoguera demolida devuelve su combustible (tramo 2)", () => {
  it("lo que le quedaba de fuego vuelve como tallos", () => {
    const { sim, m } = cuarto();
    const sa = stoneAgeOf(sim)!;
    sim.stock.stone = HEARTH_COST;
    sa.fuel = 2;
    sim.apply({ type: "hearth", x: 12, y: 11, z: 1 });
    const i = m.idx(12, 11, 1);
    expect(sa.fuel).toBe(1); // la hoguera tomó un tallo al encenderse
    sim.apply({ type: "construir", act: "demoler", ...rect(12, 11, 1) });
    expect(until(sim, () => m.tiles[i] === Tile.Open, 500)).toBe(true);
    expect(sa.fuel).toBe(2);
    expect(sim.log.some((l) => l.includes("desarmó la hoguera") && l.includes("🪵"))).toBe(true);
  });
});

describe("La cuadrilla N1 toma las órdenes del menú (tramo 2)", () => {
  it("demoler, pulir, muro, suelo y grabar los hace la cuadrilla", () => {
    const { sim, m, c } = cuarto(5, true);
    // Los tres N0 reclutados (no toman trabajos) y dos N1 en el cuarto: todo lo hace la cuadrilla.
    for (let a = 0; a < 3; a++) sim.apply({ type: "draft", agent: a, on: true });
    // Como con el cupo de N0 lleno: que la pasada de vida no los suba.
    (sim.people as unknown as { countN0: () => number }).countN0 = () => DETAIL_CAP;
    sim.spawn(m.idx(13, 13, 1), Tier.Simple);
    sim.spawn(m.idx(14, 13, 1), Tier.Simple);
    sim.stock.stone = FARM_COST;
    sim.apply({ type: "farm", ...rect(10, 14, 1) });
    c.piedras[Mat.Granito] = 3;
    sim.stock.stone = 3;
    c.pulidas.set(m.idx(14, 9, 1), Tile.Rock); // una pared ya pulida, para grabar
    sim.apply({ type: "construir", act: "demoler", ...rect(10, 14, 1) });
    sim.apply({ type: "construir", act: "pulir", ...rect(11, 9, 1) });
    sim.apply({ type: "construir", act: "muro", ...rect(10, 10, 1), mat: Mat.Granito });
    sim.apply({ type: "construir", act: "suelo", ...rect(12, 12, 1), mat: Mat.Granito });
    sim.apply({ type: "construir", act: "grabar", ...rect(14, 9, 1) });
    const crew = crewOf(sim)!;
    const hecho = () =>
      m.tiles[m.idx(10, 14, 1)] === Tile.Open && c.pulida(m.idx(11, 9, 1)) && c.esMuro(m.idx(10, 10, 1)) && c.losa(m.idx(12, 12, 1)) && !!c.grabado(m.idx(14, 9, 1));
    expect(until(sim, hecho, 3000)).toBe(true);
    expect(sim.agents.tier[3]).toBe(Tier.Simple);
    expect(crew.stats.jobsDone).toBeGreaterThanOrEqual(5);
    expect(sim.stock.stone).toBe(Math.ceil(FARM_COST / 2)); // 3 − 2 (muro) − 1 (losa) + 1 (huerto)
  }, 60_000);
});

describe("guardar y seguir (tramo 2)", () => {
  it("con losas, grabados y marcas de suelo y grabar pendientes, guardar a mitad = no guardar", () => {
    const a = cuarto(6, true);
    piedraGranito(a.sim);
    a.sim.apply({ type: "construir", act: "pulir", ...rect(10, 9, 1, 12, 9) });
    run(a.sim, 400);
    a.sim.apply({ type: "construir", act: "grabar", ...rect(10, 8, 1, 12, 9) });
    a.sim.apply({ type: "construir", act: "suelo", ...rect(10, 11, 1, 14, 11) });
    run(a.sim, 40);
    const buf = saveSim(a.sim);
    run(a.sim, 1500);
    const b = loadSim(buf);
    registerSystems(b, { events: { director: false, goals: false } });
    saberPulir(b);
    run(b, 1500);
    const cb = construirOf(b)!;
    expect(a.c.losas.size).toBeGreaterThan(0);
    expect(a.c.grabados.size).toBeGreaterThan(0);
    expect([...cb.losas]).toEqual([...a.c.losas]);
    expect([...cb.grabados]).toEqual([...a.c.grabados]);
    expect(stateHash(b)).toBe(stateHash(a.sim));
  }, 60_000);

  it("un bloque del formato 1 (sin losas ni grabados) se lee", () => {
    const { c } = cuarto();
    const v1 = new TextEncoder().encode(JSON.stringify({ v: 1, p: [[Mat.Granito, 3]], mm: [], mu: [], pu: [] })).buffer as ArrayBuffer;
    c.piedras.fill(0);
    c.restore(v1);
    expect(c.piedras[Mat.Granito]).toBe(3);
    expect(c.losas.size).toBe(0);
  });
});
