/**
 * La guerra, parte 2 ("Escuadras con el dedo"): la lanza desde la segunda fila, la honda que tira de lejos, la fila
 * cerrada más lenta, el plan de los cabos, las órdenes (ruta, esperar la señal, ¡Ahora!, ¡Atrás!, cuándo vuelven, quién
 * va con quién) con su razón cuando no se cumplen, y guardar a mitad de una batalla con órdenes.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { GameMap, Tile } from "../map";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { defensaOf, FaseHostil } from "../defensa";
import type { DificultadId } from "../../content/dificultad";
import { BATALLA, BATALLA_TX, Modo, Papel, Tiro } from "../../content/batalla";
import { Est, Plan, nuevaBatalla, agregar, asegurar, pasos, pulso, esPulso, type Batalla } from "./motor";
import { planCabos, ordenar, vistaEscuadras, ordenLimpia } from "./escuadras";
import { aguanteInicial } from "../guerra/formula";

const R = BATALLA;
const MO = aguanteInicial(0, 0, false, []);

/** Campo abierto de 32 × 32 (un nivel) con la caja de la batalla en el centro. */
function campo(): { m: GameMap; b: Batalla } {
  const m = new GameMap(32, 32, 1);
  const b = nuevaBatalla(7, 0, Plan.Campo, m, m.idx(16, 16, 0), m.idx(16, 16, 0), m.idx(30, 16, 0), -1);
  return { m, b };
}
/** Una escuadra de `xs` (casillas en la fila y) de un lado; devuelve su índice y sus unidades. */
function escuadra(b: Batalla, m: GameMap, lado: 0 | 1, pts: [number, number][], ti: number[] = [], fz = 40): { e: number; us: number[] } {
  let e = -1;
  const us: number[] = [];
  pts.forEach(([x, y], k) => {
    const u = agregar(b, { lado, pos: m.idx(x, y, 0), ag: -1, la: -1, lp: -1, fz, arma: 6, arm: 2, st: Est.Pelea, ti: ti[k] ?? Tiro.Mano }, e, MO);
    e = b.es[u];
    us.push(u);
  });
  return { e, us };
}
const pulsoEn = (b: Batalla, k: number) => b.t0 + k * R.pulso;

describe("guerra, parte 2: el motor", () => {
  it("la lanza pega desde la segunda fila (a dos casillas); la mano desde ahí no llega", () => {
    let lanza = 0, mano = 0;
    for (let s = 0; s < 80; s++) {
      for (const ti of [Tiro.Lanza, Tiro.Mano]) {
        const { m, b } = campo();
        escuadra(b, m, 0, [[10, 10]]);
        const atras = escuadra(b, m, 0, [[9, 10]], [ti]).us[0];
        escuadra(b, m, 1, [[11, 10]]);
        const r = pulso(b, m, pulsoEn(b, 1 + (s % 2)), s, "clasico");
        const n = r.golpes.filter((g) => g.u === atras).length;
        if (ti === Tiro.Lanza) lanza += n;
        else mano += n;
      }
    }
    expect(lanza).toBeGreaterThan(0);
    expect(mano).toBe(0);
  });

  it("la honda tira de lejos con la vista libre, uno de cada dos pulsos; detrás de la roca o más allá del alcance, no", () => {
    const tiros = (dx: number, roca: boolean) => {
      let n = 0;
      for (let s = 0; s < 200; s++)
        for (const k of [1, 2]) {
          const { m, b } = campo();
          if (roca) for (let y = 7; y <= 13; y++) m.tiles[m.idx(7, y, 0)] = Tile.Rock;
          const h = escuadra(b, m, 0, [[4, 10]], [Tiro.Honda], 400).us[0];
          escuadra(b, m, 1, [[4 + dx, 10]]);
          n += pulso(b, m, pulsoEn(b, k), s, "clasico").golpes.filter((g) => g.u === h).length;
        }
      return n;
    };
    expect(tiros(R.hondaAlcance, false)).toBeGreaterThan(0);
    expect(tiros(R.hondaAlcance, true)).toBe(0);
    expect(tiros(R.hondaAlcance + 2, false)).toBe(0);
  });

  it("nuestra fila cerrada anda más lento con el enemigo cerca; lejos, al paso de siempre", () => {
    const avance = (forma: number, dx: number, ticks: number) => {
      const { m, b } = campo();
      const nos = escuadra(b, m, 0, [[4, 14], [4, 15], [4, 16], [4, 17]]);
      escuadra(b, m, 1, [[4 + dx, 14], [4 + dx, 15], [4 + dx, 16], [4 + dx, 17]]);
      const bp = asegurar(b);
      bp.eFo[nos.e] = forma;
      bp.eModo[nos.e] = Modo.Empujar;
      bp.eModo[1] = Modo.Aguantar;
      for (let t = 1; t <= ticks; t++) pasos(b, m, t);
      return nos.us.reduce((a, u) => a + m.xOf(b.pos[u]) - 4, 0);
    };
    expect(avance(1, 8, 25)).toBeLessThan(avance(0, 8, 25));
    // Lejos (a más de `cierraDist`), los dos al mismo paso.
    expect(avance(1, 20, 15)).toBe(avance(0, 20, 15));
  });

  it("el plan de los cabos: papel por las armas de la mayoría, honderos que hostigan desde atrás, Calmo vuelve con la mitad", () => {
    const { m, b } = campo();
    const esc = escuadra(b, m, 0, [[8, 10], [8, 11], [8, 12]]);
    const lan = escuadra(b, m, 0, [[8, 14], [8, 15]], [Tiro.Lanza, Tiro.Lanza]);
    const hon = escuadra(b, m, 0, [[5, 12], [5, 13], [5, 14]], [Tiro.Honda, Tiro.Honda, Tiro.Mano]);
    escuadra(b, m, 1, [[20, 12], [20, 13]]);
    const r = planCabos(b, m, "calmo");
    const bp = asegurar(b);
    expect(r).toEqual({ n: 3, honderos: 1 });
    expect([bp.ePa[esc.e], bp.ePa[lan.e], bp.ePa[hon.e]]).toEqual([Papel.Escudos, Papel.Lanzas, Papel.Honderos]);
    expect([bp.eModo[esc.e], bp.eModo[lan.e], bp.eModo[hon.e]]).toEqual([Modo.Empujar, Modo.Empujar, Modo.Hostigar]);
    expect(bp.eVu[esc.e]).toBe(50);
    expect(bp.eMa[esc.e]).toBe(0);
    const { m: m2, b: b2 } = campo();
    const e2 = escuadra(b2, m2, 0, [[8, 10]]).e;
    planCabos(b2, m2, "clasico");
    expect(asegurar(b2).eVu[e2]).toBe(100);
  });

  it("la ruta: la escuadra va por los puntos marcados y se para en fila al final", () => {
    const { m, b } = campo();
    const nos = escuadra(b, m, 0, [[6, 6], [7, 6], [6, 7], [7, 7]]);
    escuadra(b, m, 1, [[28, 28]]);
    asegurar(b).eModo[1] = Modo.Aguantar;
    expect(ordenar(b, m, { act: "modo", b: b.id, q: nos.e, m: Modo.Aguantar })).toBeNull(); // con Empujar, al llegar cargan
    expect(ordenar(b, m, { act: "ruta", b: b.id, q: nos.e, pts: [6, 20, 0, 18, 20, 0] })).toBeNull();
    expect(asegurar(b).eMa[nos.e]).toBe(1);
    for (let t = 1; t <= 400; t++) pasos(b, m, t);
    for (const u of nos.us) {
      expect(Math.abs(m.xOf(b.pos[u]) - 18)).toBeLessThanOrEqual(3);
      expect(Math.abs(m.yOf(b.pos[u]) - 20)).toBeLessThanOrEqual(3);
    }
    const v = vistaEscuadras(b, m, (u) => `U${u}`);
    expect(v[0].ma).toBe(true);
    expect(v[0].cabo).toBe("U0");
  });

  it("esperar la señal: no se mueven; con ¡Ahora! salen y la primera vez que pegan los sorprenden", () => {
    const { m, b } = campo();
    const nos = escuadra(b, m, 0, [[10, 14], [10, 15], [10, 16]]);
    escuadra(b, m, 1, [[16, 14], [16, 15], [16, 16]]);
    const bp = asegurar(b);
    bp.eModo[1] = Modo.Aguantar;
    expect(ordenar(b, m, { act: "espera", b: b.id, q: nos.e, on: true })).toBeNull();
    const antes = nos.us.map((u) => b.pos[u]);
    for (let t = 1; t <= 60; t++) pasos(b, m, t);
    expect(nos.us.map((u) => b.pos[u])).toEqual(antes);
    expect(ordenar(b, m, { act: "senal", b: b.id })).toBeNull();
    expect(bp.eModo[nos.e]).toBe(Modo.Empujar);
    expect(ordenar(b, m, { act: "senal", b: b.id })).toBe(BATALLA_TX.nadieEspera);
    let sorpresa = false;
    const mo1 = bp.eMo[1];
    for (let t = 61; t <= 400 && !sorpresa; t++) {
      pasos(b, m, t);
      if (esPulso(b, t)) sorpresa = pulso(b, m, t, 5, "clasico").sorpresas.includes(nos.e);
    }
    expect(sorpresa).toBe(true);
    expect(bp.eMo[1]).toBeLessThan(mo1);
  });

  it("¡Atrás! y cuándo vuelven: se repliegan dando la cara y, sin casa en la caja, salen de la batalla", () => {
    const { m, b } = campo();
    const nos = escuadra(b, m, 0, [[10, 14], [10, 15], [10, 16], [10, 17]]);
    escuadra(b, m, 1, [[20, 14]]);
    const bp = asegurar(b);
    expect(ordenar(b, m, { act: "vuelve", b: b.id, q: nos.e, pct: 25 })).toBeNull();
    b.st[nos.us[0]] = Est.Caido;
    const r = pulso(b, m, pulsoEn(b, 1), 3, "clasico");
    expect(r.repliegan).toEqual([nos.e]);
    expect(bp.eModo[nos.e]).toBe(Modo.Volver);
    pasos(b, m, R.paso);
    for (const u of nos.us.slice(1)) expect(b.st[u]).toBe(Est.Fuera);
    // ¡Atrás! a todas las que siguen.
    const { m: m2, b: b2 } = campo();
    const a = escuadra(b2, m2, 0, [[10, 14]]), c = escuadra(b2, m2, 0, [[10, 18]]);
    escuadra(b2, m2, 1, [[20, 14]]);
    expect(ordenar(b2, m2, { act: "atras", b: b2.id })).toBeNull();
    expect([asegurar(b2).eModo[a.e], asegurar(b2).eModo[c.e]]).toEqual([Modo.Volver, Modo.Volver]);
  });

  it("las órdenes que no se cumplen dicen por qué (y no cambian nada)", () => {
    const { m, b } = campo();
    const nos = escuadra(b, m, 0, [[10, 14], [10, 15]]);
    const ocho = escuadra(b, m, 0, [[12, 2], [13, 2], [14, 2], [15, 2], [12, 3], [13, 3], [14, 3], [15, 3]]);
    const ellos = escuadra(b, m, 1, [[20, 14]]);
    for (let y = 3; y <= 9; y++) for (let x = 3; x <= 9; x++) m.tiles[m.idx(x, y, 0)] = Tile.Rock;
    const bp = asegurar(b);
    expect(ordenar(b, m, { act: "senal", b: b.id + 1 })).toBe(BATALLA_TX.noBatalla);
    expect(ordenar(b, m, { act: "modo", b: b.id, q: ellos.e, m: Modo.Empujar })).toBe(BATALLA_TX.noEscuadra);
    expect(ordenar(b, m, { act: "modo", b: b.id, q: nos.e, m: Modo.Hostigar })).toBe(BATALLA_TX.soloHonda);
    expect(ordenar(b, m, { act: "papel", b: b.id, q: nos.e, p: Papel.Honderos })).toBe(BATALLA_TX.sinHondas);
    expect(ordenar(b, m, { act: "ruta", b: b.id, q: nos.e, pts: [6, 6, 0] })).toBe(BATALLA_TX.roca);
    expect(ordenar(b, m, { act: "pasa", b: b.id, u: nos.us[0], q: ocho.e })).toBe(BATALLA_TX.llena);
    expect(bp.eMa[nos.e]).toBe(0);
    bp.eRota[nos.e] = 1;
    expect(ordenar(b, m, { act: "modo", b: b.id, q: nos.e, m: Modo.Empujar })).toBe(BATALLA_TX.rotos);
    // Quién va con quién: pasar a uno de una a otra.
    bp.eRota[nos.e] = 0;
    expect(ordenar(b, m, { act: "pasa", b: b.id, u: ocho.us[7], q: nos.e })).toBeNull();
    expect(b.es[ocho.us[7]]).toBe(nos.e);
    // La pantalla no puede mandar cualquier cosa.
    expect(ordenLimpia({ act: "ruta", b: 1, q: 0, pts: [1.5, 2, 0] })).toBeNull();
    expect(ordenLimpia({ act: "borrar", b: 1 })).toBeNull();
    expect(ordenLimpia({ act: "espera", b: 1, q: 0, on: "sí" })).toEqual({ act: "espera", b: 1, q: 0, on: false });
  });

  it("guardar (JSON) a mitad de una batalla con órdenes y seguir da lo mismo que no guardar", () => {
    const corre = (guardar: boolean) => {
      const { m } = campo();
      let { b } = campo();
      const nos = escuadra(b, m, 0, [[6, 12], [6, 13], [6, 14], [6, 15]]);
      const hon = escuadra(b, m, 0, [[3, 13], [3, 14]], [Tiro.Honda, Tiro.Honda]);
      escuadra(b, m, 1, [[22, 12], [22, 13], [22, 14], [22, 15], [23, 13]]);
      planCabos(b, m, "clasico");
      for (let t = 1; t <= 300; t++) {
        if (t === 40) ordenar(b, m, { act: "ruta", b: b.id, q: nos.e, pts: [10, 6, 0, 16, 10, 0] });
        if (t === 90) ordenar(b, m, { act: "modo", b: b.id, q: hon.e, m: Modo.Aguantar });
        if (guardar && t === 77) b = JSON.parse(JSON.stringify(b)) as Batalla;
        pasos(b, m, t);
        if (esPulso(b, t)) pulso(b, m, t, 9, "clasico");
      }
      return JSON.stringify(b);
    };
    expect(corre(true)).toBe(corre(false));
  });
});

// ------------------------------------------------------------------------------------------------ en la partida

const DAY = TICKS_PER_DAY;
const OPTS = (dif?: DificultadId) => ({ events: { director: false, goals: false }, eras: false, ...(dif ? { dificultad: dif } : {}) }) as Parameters<typeof registerSystems>[1];
function valle(seed: number, dif: DificultadId): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists: 16 });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  for (let y = 17; y <= 23; y++) for (let x = 16; x <= 24; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  m.tiles[m.idx(20, 20, 0)] = Tile.Stair;
  m.tiles[m.idx(20, 20, 1)] = Tile.Stair;
  m.version++;
  registerSystems(sim, OPTS(dif));
  defensaOf(sim)!.dif = dif;
  sim.stock.food = 2000;
  sim.stock.stone = 200;
  return sim;
}
function aLaBatalla(sim: Sim): void {
  const d = defensaOf(sim)!;
  sim.apply({ type: "defensa", act: "armar", on: true });
  const id = d.llega({ k: "clan", clan: 2 }, 1, 14, { nombre: "los Rok", razon: "Por el grano", piedra: 20, mineral: 0, borde: 0 });
  const h = d.hostiles.find((x) => x.id === id)!;
  for (let k = 0; k < 2 * DAY && h.card < 0; k++) sim.step();
  sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf("salir") });
  for (let k = 0; k < 3 * DAY && h.fase !== FaseHostil.Chocan; k++) sim.step();
}

describe("guerra, parte 2: en la partida", () => {
  it("los cabos arman el plan al empezar; las órdenes por `sim.apply`; guardar a mitad con órdenes da el mismo stateHash", () => {
    const corre = (guardar: boolean) => {
      let sim = valle(71, "clasico");
      const dichos: string[] = [];
      const say = sim.say.bind(sim);
      sim.say = (t: string) => (dichos.push(t), say(t));
      aLaBatalla(sim);
      const v = defensaOf(sim)!.vistaBatalla();
      expect(v).toBeTruthy();
      expect(v!.escuadras.length).toBeGreaterThan(0);
      expect(dichos.some((t) => t.startsWith("Los cabos arman"))).toBe(true);
      const q = v!.escuadras[0];
      for (let k = 0; k < DAY; k++) {
        if (k === 20) sim.apply({ type: "batalla", o: { act: "ruta", b: v!.id, q: q.i, pts: [q.x, q.y + 4, q.z] } });
        if (k === 30) sim.apply({ type: "batalla", o: { act: "vuelve", b: v!.id, q: q.i, pct: 50 } });
        if (guardar && k === 47) {
          sim = loadSim(saveSim(sim));
          registerSystems(sim, OPTS("clasico"));
        }
        sim.step();
      }
      return stateHash(sim);
    };
    expect(corre(true)).toBe(corre(false));
  }, 90_000);

  it("Calmo: vuelven con la mitad de caídos (el plan de los cabos)", () => {
    const sim = valle(72, "calmo");
    aLaBatalla(sim);
    const v = defensaOf(sim)!.vistaBatalla()!;
    for (const q of v.escuadras) expect(q.vu).toBe(50);
  }, 60_000);
});
