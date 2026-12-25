/**
 * Fase 6a, tramo 2: talleres deducidos (el contrato con la 6g) y la calidad de los cuartos en cuatro tramos. Todo se
 * deduce (mapa, obras, objetos, hogueras): no se guarda, leer no cambia la partida y guardar y cargar da lo mismo.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { registerSystems } from "./systems";
import { obrasOf, ObraEstado } from "./systems/obras";
import { ObraTipo, CuartoFn, Tramo, TallerTipo, TallerGrado, TallerCosa, LUGAR_PUNTOS } from "../content/obras";
import { stoneAgeOf } from "./systems/stoneage";
import { vistaOf, OBJ_ESTANTES, OBJ_VASIJAS, OBJ_HORNO } from "./systems/vista";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { perfLimit, mejorDe } from "./testing/perf";

type Ob = NonNullable<ReturnType<typeof obrasOf>>;
const fresh = (ob: Ob, a: number) => (ob as unknown as { fresh(a: number): void }).fresh(a);

/** Roca en el nivel 1 y los rectángulos dados abiertos; los enanos en el primero; la hoguera donde se diga. */
function cueva(seed: number, colonists: number, salas: [number, number, number, number][], fuego: [number, number] | null): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists });
  const m = sim.map;
  for (let i = m.w * m.h; i < 2 * m.w * m.h; i++) m.tiles[i] = Tile.Rock;
  for (const [x0, y0, x1, y1] of salas) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  registerSystems(sim, { events: false });
  const [x0, y0] = salas[0];
  for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(x0 + (a % 5), y0 + Math.floor(a / 5), 1);
  m.version++;
  sim.stock.stone = 50;
  if (fuego) sim.apply({ type: "hearth", x: fuego[0], y: fuego[1], z: 1 });
  sim.step();
  const sa = stoneAgeOf(sim);
  if (sa) for (let h = 0; h < sa.hearthFuel.length; h++) sa.hearthFuel[h] = 50_000;
  return sim;
}

const m = (sim: Sim, x: number, y: number) => sim.map.idx(x, y, 1);

/** Un jergón hecho en (x, y) del nivel 1 para el colono `a` (como lo dejaría el reparto). Devuelve la casilla. */
function jergon(sim: Sim, a: number, x: number, y: number): number {
  const ob = obrasOf(sim)!;
  ob.ensure();
  fresh(ob, a);
  const pos = sim.map.idx(x, y, 1);
  const pid = sim.agents.nameId[a];
  const o = { pos, tipo: ObraTipo.Jergon, estado: ObraEstado.Hecha, dueno: pid, autor: -1, dia: 0, inicio: 0, r1: -1, r2: -1, quien: -1, noches: 0, motivo: 0, tallos: 0, celdas: [], camas: [pos], vacia: 0, difunto: -1, pide: false, rollo: [], ocup: [] };
  ob.obras.push(o as unknown as Ob["obras"][number]);
  (ob as unknown as { byPos: Map<number, unknown> }).byPos.set(pos, o);
  ob.cama[a] = pos;
  return pos;
}

/** Pone un objeto del saber en la casilla (como lo haría vista.ts). */
function poner(sim: Sim, t: number, x: number, y: number): void {
  (vistaOf(sim) as unknown as { poner(t: number, pos: number, n?: number): unknown }).poner(t, sim.map.idx(x, y, 1), 3);
}

describe("calidad de los cuartos (regla 6)", () => {
  it("un cuarto chico, oscuro y de tierra es pelado; dice por qué y qué le falta", () => {
    // Sala grande con fuego (donde viven) y, lejos, un hueco de 3 casillas con una boca, paredes de tierra.
    const sim = cueva(3, 2, [[4, 4, 10, 8], [30, 30, 32, 30]], [7, 6]);
    const m = sim.map;
    for (let y = 29; y <= 31; y++) for (let x = 29; x <= 33; x++) if (m.tiles[m.idx(x, y, 1)] === Tile.Rock) m.tiles[m.idx(x, y, 1)] = Tile.Soil;
    m.version++;
    const ob = obrasOf(sim)!;
    const q = ob.calidad(m.idx(31, 30, 1))!;
    expect(q).not.toBeNull();
    expect(q.tramo).toBe(Tramo.Pelado);
    expect(q.nombre).toBe("pelado");
    expect(q.causas.some((c) => c.includes("oscuro"))).toBe(true);
    expect(q.causas.some((c) => c.includes("tierra"))).toBe(true);
    expect(q.sube).toMatch(/luz/);
    expect(q.efecto).toMatch(/escombros/);
    // Abierto al resto (sin paredes): no es cuarto, no hay calidad.
    expect(ob.calidad(m.idx(1, 1, 0))).toBeNull();
  });

  it("la sala grande con el fuego, los jergones y los estantes y las vasijas es digna; leerla no cambia la partida", () => {
    const sim = cueva(4, 4, [[15, 16, 23, 22]], [19, 19]);
    const pos = jergon(sim, 0, 17, 21);
    jergon(sim, 1, 21, 21);
    const ob = obrasOf(sim)!;
    const antes = ob.calidad(pos)!;
    expect(antes.tramo).toBe(Tramo.Cuidado); // amplio (+2) y el fuego adentro (+1)
    poner(sim, OBJ_ESTANTES, 16, 17);
    poner(sim, OBJ_VASIJAS, 16, 18);
    const h0 = stateHash(sim);
    const q = ob.calidad(pos)!;
    expect(stateHash(sim)).toBe(h0);
    expect(q.puntos).toBe(antes.puntos + 2);
    expect(q.tramo).toBe(Tramo.Digno);
    expect(q.causas.some((c) => c.includes("estantes"))).toBe(true);
    expect(q.sube).toBe("");
    const c = ob.cuarto(pos)!;
    expect(c.fn).toBe(CuartoFn.Comun);
    expect(c.calidad?.tramo).toBe(Tramo.Digno);
    expect(c.tiles!.length).toBe(63);
    // Guardar y cargar: la calidad no se guarda, se deduce igual (los objetos del saber sí se guardan).
    const b = loadSim(saveSim(sim));
    registerSystems(b, { events: false });
    expect(obrasOf(b)!.calidad(m(sim, 16, 16))).toEqual(ob.calidad(m(sim, 16, 16)));
  });

  it("al despertar en un cuarto digno, «Una sala digna de los ancestros»; en uno pelado, «Le pesa vivir entre escombros»", () => {
    const sim = cueva(5, 3, [[15, 16, 23, 22], [30, 30, 30, 30]], [19, 19]);
    const ob = obrasOf(sim)!;
    const pos = jergon(sim, 0, 17, 21);
    poner(sim, OBJ_ESTANTES, 16, 17);
    poner(sim, OBJ_VASIJAS, 16, 18);
    const dichos: string[] = [];
    const pp = sim.people!;
    const add = pp.addThought.bind(pp);
    pp.addThought = (id: number, t: string, o?: number) => {
      dichos.push(t);
      add(id, t, o);
    };
    sim.agents.pos[0] = pos;
    expect(ob.despertar(0)).toBe("durmio_en_comun");
    expect(dichos).toEqual(["lugar_hermoso"]);
    // Un hueco de una casilla, a oscuras y de tierra: pelado.
    const mm = sim.map;
    for (let y = 29; y <= 31; y++) for (let x = 29; x <= 31; x++) if (mm.tiles[mm.idx(x, y, 1)] === Tile.Rock) mm.tiles[mm.idx(x, y, 1)] = Tile.Soil;
    mm.version++;
    const p2 = jergon(sim, 1, 30, 30);
    sim.agents.pos[1] = p2;
    dichos.length = 0;
    expect(ob.despertar(1)).toBe("durmio_bien");
    expect(dichos).toEqual(["lugar_feo"]);
  });

  it("cuesta poco: la calidad de un cuarto de 64 casillas, con caché de su geometría", () => {
    const sim = cueva(6, 2, [[10, 10, 17, 17]], [13, 13]);
    const ob = obrasOf(sim)!;
    const pos = sim.map.idx(11, 11, 1);
    ob.calidad(pos);
    const N = 2000;
    // Si la máquina cargada frena la tanda, hasta tres tandas iguales y cuenta la mejor media (COSTO-01).
    const tope = perfLimit(0.05);
    const { ms } = mejorDe({ ms: tope }, () => {
      const t0 = performance.now();
      for (let k = 0; k < N; k++) ob.calidad(pos);
      return { ms: (performance.now() - t0) / N };
    });
    expect(ms).toBeLessThan(tope);
  });
});

describe("talleres deducidos (contrato con la 6g)", () => {
  it("sin rincón, se talla en el borde del fuego (al aire, −2); la hoguera es un fogón (0) mientras se duerma ahí", () => {
    const sim = cueva(4, 3, [[15, 16, 23, 22]], [19, 19]);
    const ob = obrasOf(sim)!;
    const t = ob.tallerDeOficio(TallerTipo.Tallado)!;
    expect(t.grado).toBe(TallerGrado.Aire);
    expect(t.lugar).toBe(-2);
    expect(t.falta[0]).toBe(TallerCosa.Puesto);
    expect(t.faltaTxt).toMatch(/rincón propio/);
    const c = ob.tallerDe(sim.map.idx(19, 19, 1))!;
    expect(c.tipo).toBe(TallerTipo.Cocina);
    // Sala cerrada sin camas con la hoguera adentro: cocina (taller con lo suyo, +1); le falta el horno.
    expect(c.cuarto).toBe(CuartoFn.Cocina);
    expect(c.grado).toBe(TallerGrado.Taller);
    expect(c.lugar).toBe(1);
    expect(c.falta).toContain(TallerCosa.Pieza);
    expect(ob.tallerDe(sim.map.idx(16, 17, 1))?.pos).toBe(c.pos); // el suelo del cuarto lleva al puesto
  });

  it("con el horno adentro y comida cruda, la cocina está completa (+2); con camas, vuelve a fogón (0)", () => {
    const sim = cueva(4, 3, [[15, 16, 23, 22]], [19, 19]);
    sim.stock.food = 200;
    poner(sim, OBJ_HORNO, 21, 19);
    const ob = obrasOf(sim)!;
    const c = ob.tallerDeOficio(TallerTipo.Cocina)!;
    expect(c.grado).toBe(TallerGrado.Completo);
    expect(c.lugar).toBe(LUGAR_PUNTOS[TallerGrado.Completo]);
    expect(c.falta).toEqual([]);
    expect(c.pieza && c.luz && c.material).toBe(true);
    jergon(sim, 0, 17, 21);
    const d = ob.tallerDeOficio(TallerTipo.Cocina)!;
    expect(d.cuarto).toBe(CuartoFn.Comun);
    expect(d.grado).toBe(TallerGrado.Rincon);
    expect(d.falta).toContain(TallerCosa.Cuarto);
  });

  it("el rincón de tallado en un cuarto propio es taller (+1); con el banco de la 6g, completo (+2); sin piedra, le falta", () => {
    const sim = cueva(4, 3, [[15, 16, 22, 22], [24, 18, 26, 20], [23, 19, 23, 19]], [19, 19]);
    const m = sim.map;
    const ob = obrasOf(sim)! as Ob & { tall: { pos: number; estado: ObraEstado; dueno: number } | null };
    // Un rincón ya hecho dentro de la sala de la derecha (que se une a la grande por un paso de una casilla).
    const real = ob as unknown as { tall: unknown; byPos: Map<number, unknown> };
    const pos = m.idx(25, 19, 1);
    const o = { pos, tipo: 3, estado: ObraEstado.Hecha, dueno: sim.agents.nameId[0], autor: -1, dia: 0, inicio: 0, r1: -1, r2: -1, quien: -1, noches: 0, motivo: 0, tallos: 0, celdas: [], camas: [], vacia: 0, difunto: -1, pide: false, rollo: [], ocup: [] };
    real.tall = o;
    real.byPos.set(pos, o);
    const t = ob.tallerDeOficio(TallerTipo.Tallado)!;
    expect(t.pos).toBe(pos);
    expect(t.cuarto).toBe(CuartoFn.Taller);
    expect(t.grado).toBe(TallerGrado.Taller);
    expect(t.nombre).toMatch(/^Taller de tallado de /);
    expect(t.falta).toEqual([TallerCosa.Pieza]);
    ob.bancoHook = () => true;
    expect(ob.tallerDe(pos)!.grado).toBe(TallerGrado.Completo);
    sim.stock.stone = 0;
    const s = ob.tallerDe(pos)!;
    expect(s.grado).toBe(TallerGrado.Taller);
    expect(s.falta).toEqual([TallerCosa.Material]);
    expect(s.faltaTxt).toMatch(/piedra/);
    expect(ob.talleres().map((x) => x.tipo).sort()).toEqual([TallerTipo.Tallado, TallerTipo.Cocina]);
  });
});
