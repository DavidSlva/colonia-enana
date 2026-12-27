/**
 * La guerra, parte 3 ("El enemigo piensa"): solo saben lo que vieron (P4), lo que gritan es verdad (P5), los planes de
 * cada modo, lo que recuerdan de una guerra a otra (solo si volvió alguien; nada en Calmo; se olvida con los años),
 * rodear en el campo, sus escuadras en pantalla solo si se ven, y guardar y seguir igual a no guardar.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { GameMap, Tile } from "../map";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { defensaOf, FaseHostil } from "../defensa";
import type { DificultadId } from "../../content/dificultad";
import { PENSAR, PENSAR_DIF, PENSAR_TX, PlanE } from "../../content/batalla";
import type { Hostil } from "../defensa/hostiles";
import { Est, Plan, nuevaBatalla, agregar, asegurar } from "./motor";
import { vistaEllos } from "./escuadras";
import { creenciaNueva, decidir, jefeDe, planCampo, escuadrasEllos, ver, verdad, type Mundo } from "./pensar";
import { MEMORIA_BLOB } from "./memoria";
import { aguanteInicial } from "../guerra/formula";
import { Tier } from "../agents";
import { perfLimit, mejorDe } from "../testing/perf";

const DAY = TICKS_PER_DAY;
const OPTS = (dif?: DificultadId) => ({ events: { director: false, goals: false }, eras: false, ...(dif ? { dificultad: dif } : {}) }) as Parameters<typeof registerSystems>[1];

/** El valle de las pruebas de la defensa (40 × 40, una boca con su sala); `dos`: otra boca al oeste con su pasillo. */
function valle(seed: number, dif: DificultadId, dos = false): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists: 16 });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  for (let y = 17; y <= 23; y++) for (let x = 16; x <= 24; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  m.tiles[m.idx(20, 20, 0)] = Tile.Stair;
  m.tiles[m.idx(20, 20, 1)] = Tile.Stair;
  if (dos) {
    for (let x = 6; x <= 16; x++) m.tiles[m.idx(x, 20, 1)] = Tile.Open;
    m.tiles[m.idx(6, 20, 0)] = Tile.Stair;
    m.tiles[m.idx(6, 20, 1)] = Tile.Stair;
  }
  m.version++;
  registerSystems(sim, OPTS(dif));
  defensaOf(sim)!.dif = dif;
  sim.stock.food = 2000;
  sim.stock.stone = 200;
  return sim;
}
function recargar(sim: Sim): Sim {
  const s = loadSim(saveSim(sim));
  registerSystems(s, OPTS());
  return s;
}
/** Llega una hueste del clan 2, elige la postura y corre hasta que se van (o `dias`). */
function guerra(sim: Sim, postura: "cerrar" | "salir", n = 14, dias = 7, guardarEn = -1): { sim: Sim; dichos: string[]; id: number; h: Hostil } {
  const dichos: string[] = [];
  const oir = (s: Sim) => {
    const say = s.say.bind(s);
    s.say = (t: string) => (dichos.push(t), say(t));
  };
  oir(sim);
  let d = defensaOf(sim)!;
  sim.apply({ type: "defensa", act: "armar", on: true });
  const id = d.llega({ k: "clan", clan: 2 }, 1, n, { nombre: "los Rok", razon: "Por el grano", piedra: 20, mineral: 0, borde: 0 });
  let h = d.hostiles.find((x) => x.id === id)!;
  for (let k = 0; k < 2 * DAY && h.card < 0; k++) sim.step();
  sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf(postura) });
  for (let k = 0; k < dias * DAY; k++) {
    if (k === guardarEn) {
      sim = recargar(sim);
      oir(sim);
      d = defensaOf(sim)!;
    }
    h = d.hostiles.find((x) => x.id === id) ?? h;
    if (!d.hostiles.some((x) => x.id === id) || h.fase === FaseHostil.Fuera) break;
    sim.step();
  }
  return { sim, dichos, id, h };
}

/** ¿El grito es el de alguno de estos planes? (el lugar no cuenta). */
function esGritoDe(t: string, planes: number[], quien = "El jefe de los Rok"): boolean {
  return planes.some((p) => {
    const g = PENSAR_TX.grito(quien, p, "\u0000");
    return t.startsWith(g.split("\u0000")[0]);
  });
}

describe("guerra, parte 3: solo saben lo que vieron", () => {
  it("P4: `ver` deja entrar solo lo que está a la vista; con la misma creencia, dos mundos distintos dan la misma decisión", () => {
    const m = new GameMap(40, 40, 1);
    const c = m.idx(20, 20, 0), lejos = m.idx(4, 20, 0);
    // Una pared de roca entre el ojo y la boca del oeste.
    for (let y = 10; y <= 30; y++) m.tiles[m.idx(12, y, 0)] = Tile.Rock;
    const ojo = m.idx(20, 30, 0);
    const conOtra: Mundo = { bocas: [{ p: c, cer: 1, hp: 30, max: 30 }, { p: lejos, cer: 0, hp: -1, max: -1 }], nuestros: [m.idx(5, 20, 0)] };
    const sinOtra: Mundo = { bocas: [{ p: c, cer: 1, hp: 30, max: 30 }], nuestros: [] };
    const a = creenciaNueva(c), b = creenciaNueva(c);
    expect(ver(a, m, ojo, PENSAR.vistaDia, conOtra, 100)).toBe(0);
    ver(b, m, ojo, PENSAR.vistaDia, sinOtra, 100);
    expect(a).toEqual(b);
    expect(a.ent.map((e) => e.p)).toEqual([c]);
    const j = jefeDe(5, "clan:2");
    const pr = { n: 14, n0: 14, comidaH: 100, rompe: true, cerrado: true };
    expect(decidir(a, pr, j, "clasico", { plan: -1, obj: -1 }, 200)).toEqual(decidir(b, pr, j, "clasico", { plan: -1, obj: -1 }, 200));
    // Visto de cerca y sin la pared, sí la ven abierta.
    const ojo2 = m.idx(4, 26, 0);
    ver(a, m, ojo2, PENSAR.vistaDia, conOtra, 300);
    expect(a.ent.find((e) => e.p === lejos)?.cer).toBe(0);
  });

  it("los planes de cada modo: en Calmo nunca rompen, rodean ni cercan; el jefe es el mismo con la misma semilla", () => {
    const c = 820;
    const cr = creenciaNueva(c);
    cr.mir.fill(10);
    cr.nos = 10;
    cr.ent.push({ p: c, t: 10, cer: 1, hp: 5, max: 30, def: 0, caen: 0, trampa: 0 });
    expect(jefeDe(9, "clan:3")).toEqual(jefeDe(9, "clan:3"));
    for (const dif of ["calmo", "clasico", "caotico"] as const)
      for (let s = 0; s < 40; s++) {
        const d = decidir(cr, { n: 14, n0: 14, comidaH: 200, rompe: dif !== "calmo", cerrado: true }, jefeDe(s, "clan:1"), dif, { plan: -1, obj: -1 }, 100);
        expect(PENSAR_DIF[dif].planes).toContain(d.plan);
        if (dif === "calmo") expect([PlanE.AbrirPaso, PlanE.Cercar, PlanE.DosFrentes]).not.toContain(d.plan);
      }
  });

  it("Calmo cerrando: miran, no rompen nada y se van diciendo por qué (sin choques ni heridas)", () => {
    const { sim, dichos, id, h } = guerra(valle(301, "calmo", true), "cerrar");
    expect(h.choques).toBe(0);
    expect((h.dec ?? []).some((x) => x.plan === PlanE.Tantear)).toBe(true);
    const d = defensaOf(sim)!;
    expect(d.hostiles.some((x) => x.id === id && x.fase !== FaseHostil.Fuera && x.fase !== FaseHostil.Retiran)).toBe(false);
    expect(dichos.some((t) => t.startsWith("Lo que hicieron los Rok:"))).toBe(true);
    expect(dichos.some((t) => /grita/.test(t) && /romper/.test(t))).toBe(false);
    // Calmo no recuerda: el bloque de la memoria no existe.
    expect(sim.saveHooks.has(MEMORIA_BLOB)).toBe(false);
  }, 120_000);

  it("P5: lo que grita su jefe es lo que decidió (y vuelto a pensar con lo que sabía, sale igual)", () => {
    for (const dif of ["clasico", "caotico"] as const) {
      const r = guerra(valle(302, dif, true), "cerrar", 14, 7);
      // Parte 7: desde Clásico el jefe grita con su nombre (ver decisiones, "jefes con carácter y memoria").
      const quien = r.h.jf?.n ?? "El jefe de los Rok";
      const gritos = r.dichos.filter((t) => t.startsWith(`${quien} grita:`));
      expect(gritos.length).toBeGreaterThan(0);
      const planes = (r.h.dec ?? []).map((x) => x.plan);
      expect(planes.length).toBeGreaterThan(0);
      // Cada grito de plan es el de una decisión anotada (y `anotar` solo anota lo que `verdad` sostiene).
      for (const g of gritos) if (!/a la vez|A las tiendas/.test(g)) expect(esGritoDe(g, planes, quien)).toBe(true);
      expect(r.dichos.some((t) => t.startsWith("Lo que hicieron los Rok") || /se van|Se van/.test(t))).toBe(true);
    }
    // `verdad` es la misma cuenta: con otra creencia no se sostiene.
    const cr = creenciaNueva(820);
    cr.ent.push({ p: 820, t: 0, cer: 1, hp: 2, max: 30, def: 0, caen: 0, trampa: 0 });
    cr.mir.fill(0);
    cr.nos = 8;
    const pr = { n: 14, n0: 14, comidaH: 200, rompe: true, cerrado: true };
    const j = jefeDe(1, "x");
    const dec = decidir(cr, pr, j, "clasico", { plan: -1, obj: -1 }, 50);
    expect(verdad(dec, cr, pr, j, "clasico", { plan: -1, obj: -1 })).toBe(true);
    const otra = { ...cr, ent: [{ ...cr.ent[0], hp: 30 }], nos: 30 };
    expect(verdad(dec, otra, pr, j, "clasico", { plan: -1, obj: -1 })).toBe(false);
  });
});

describe("guerra, parte 3: lo que recuerdan", () => {
  it("Clásico: los que vuelven cuentan; la próxima hueste del mismo pueblo llega sabiendo; a los 10 años lo olvidan", () => {
    const { sim } = guerra(valle(303, "clasico", true), "cerrar");
    const d = defensaOf(sim)!;
    const r = d.mem.de("clan:2", "clasico");
    expect(r).not.toBeNull();
    expect(sim.saveHooks.has(MEMORIA_BLOB)).toBe(true);
    expect(r!.ent.length).toBeGreaterThan(0);
    // Ven cerrar: su costumbre queda.
    expect(r!.hab[0]).toBeGreaterThan(0);
    const dichos: string[] = [];
    const say = sim.say.bind(sim);
    sim.say = (t: string) => (dichos.push(t), say(t));
    const id = d.llega({ k: "clan", clan: 2 }, 1, 10, { nombre: "los Rok", razon: "Otra vez", piedra: 0, mineral: 0, borde: 0 });
    const h = d.hostiles.find((x) => x.id === id)!;
    expect(dichos.some((t) => /recuerdan la última guerra/.test(t))).toBe(true);
    expect(h.cr!.ent.length).toBeGreaterThanOrEqual(r!.ent.length);
    // Otro pueblo no sabe nada.
    expect(d.mem.de("clan:5", "clasico")).toBeNull();
    // Con los años se olvida (Clásico: 10; Desquiciado: 60).
    d.mem.m["clan:2"].t = sim.tick - 11 * TICKS_PER_YEAR;
    expect(d.mem.de("clan:2", "clasico")).toBeNull();
    expect(d.mem.de("clan:2", "caotico")).not.toBeNull();
  }, 120_000);

  it("si no vuelve nadie, no aprenden", () => {
    const sim = valle(304, "clasico");
    const d = defensaOf(sim)!;
    const id = d.llega({ k: "clan", clan: 2 }, 1, 6, { nombre: "los Rok", razon: "Por el grano", piedra: 0, mineral: 0, borde: 0 });
    const h = d.hostiles.find((x) => x.id === id)!;
    h.grupo.n = 0;
    (d as unknown as { irse(h: unknown, por: string): void }).irse(h, "no quedó nadie");
    expect(d.mem.de("clan:2", "clasico")).toBeNull();
    expect(sim.saveHooks.has(MEMORIA_BLOB)).toBe(false);
  });

  it("guardar y seguir (a mitad del asedio, con lo que saben, y con la memoria guardada) da el mismo stateHash", () => {
    const a = guerra(valle(305, "clasico", true), "cerrar", 14, 3, -1);
    const b = guerra(valle(305, "clasico", true), "cerrar", 14, 3, DAY + 317);
    expect(stateHash(b.sim)).toBe(stateHash(a.sim));
    expect(b.dichos).toEqual(a.dichos);
    // Con la memoria escrita: guardar, cargar y seguir con otra hueste.
    const sigue = (guardar: boolean) => {
      let { sim } = guerra(valle(306, "caotico", true), "cerrar");
      if (guardar) sim = recargar(sim);
      expect(defensaOf(sim)!.mem.de("clan:2", "caotico")).not.toBeNull();
      guerra(sim, "cerrar", 10, 2);
      return stateHash(sim);
    };
    expect(sigue(true)).toBe(sigue(false));
  }, 240_000);
});

describe("guerra, parte 3: en el campo", () => {
  const MO = aguanteInicial(0, 0, false, []);
  function campo() {
    const m = new GameMap(40, 40, 1);
    const b = nuevaBatalla(3, 0, Plan.Campo, m, m.idx(20, 20, 0), m.idx(20, 20, 0), m.idx(38, 20, 0), -1);
    const fila = (lado: 0 | 1, x: number, ys: number[], e = -1) => {
      for (const y of ys) {
        const u = agregar(b, { lado, pos: m.idx(x, y, 0), ag: -1, la: -1, lp: -1, fz: 40, arma: 6, arm: 2, st: Est.Pelea }, e, MO);
        e = b.es[u];
      }
      return e;
    };
    fila(0, 14, [18, 19, 20, 21, 22]);
    fila(1, 26, [18, 19, 20]);
    fila(1, 27, [18, 19, 20]);
    fila(1, 28, [21, 22, 23]);
    return { m, b };
  }

  it("sabiendo que salimos, una escuadra sujeta y las demás rodean; esperan juntarse y entran a la vez", () => {
    const { m, b } = campo();
    const cr = creenciaNueva(m.idx(20, 20, 0));
    cr.hab = [0, 100];
    const j = { audacia: 0, paciencia: 50, astucia: 100, cuidado: 50, orgullo: 50 };
    const d = planCampo(b, m, cr, j, "clasico", 0, PENSAR.vistaDia);
    expect(d.plan).toBe(PlanE.DosFrentes);
    const bp = asegurar(b);
    const ellos = bp.eLado.map((l, e) => (l === 1 ? e : -1)).filter((e) => e >= 0);
    expect(bp.eFo[ellos[0]]).toBe(1);
    expect(ellos.slice(1).every((e) => bp.eEsp[e] === 1 && bp.eRuta[e].length === 1 && bp.eFo[e] === 0)).toBe(true);
    // Pasado `flancoEspera`, entran aunque no hayan llegado.
    let g = "";
    for (let t = PENSAR.escuadraCada; t <= PENSAR.flancoEspera + PENSAR.escuadraCada && !g; t += PENSAR.escuadraCada) g = escuadrasEllos(b, m, t, "clasico", "El jefe", PENSAR.vistaDia);
    expect(g).toMatch(/todos a la vez/);
    expect(ellos.every((e) => bp.eEsp[e] === 0)).toBe(true);
    // En Calmo no rodean: todos juntos.
    const o = campo();
    expect(planCampo(o.b, o.m, cr, j, "calmo", 0, PENSAR.vistaDia).plan).toBe(PlanE.Masa);
  });

  it("sus escuadras en pantalla: solo las que alguno de los nuestros ve", () => {
    const { m, b } = campo();
    planCampo(b, m, creenciaNueva(m.idx(20, 20, 0)), jefeDe(1, "x"), "clasico", 0, PENSAR.vistaDia);
    expect(vistaEllos(b, m, PENSAR.vistaDia).length).toBeGreaterThan(0);
    // Una pared entre los nuestros y ellos: no se ve nadie.
    for (let y = 0; y < 40; y++) m.tiles[m.idx(20, y, 0)] = Tile.Rock;
    expect(vistaEllos(b, m, PENSAR.vistaDia)).toEqual([]);
    // Los nuestros no salen en esa lista.
    expect(vistaEllos(b, m, 40).every((q) => asegurar(b).eLado[q.i] === 1)).toBe(true);
  });

  it("en una partida, la batalla del campo de una hueste que piensa marca su plan y guardar a mitad da lo mismo", () => {
    const corre = (guardarEn: number) => guerra(valle(307, "caotico"), "salir", 14, 2, guardarEn);
    const a = corre(-1), b = corre(Math.floor(DAY / 2) + 41);
    expect(stateHash(b.sim)).toBe(stateHash(a.sim));
    expect(b.dichos).toEqual(a.dichos);
    expect([PlanE.Masa, PlanE.DosFrentes]).toContain(a.h.dec?.[0]?.plan);
  }, 240_000);
});

describe("guerra, parte 3: costo (cimiento 7)", () => {
  it("lo que piensa una hueste por hora (mirar con los exploradores y decidir) con 500 N0 + 10 000 N1 cuesta poco", () => {
    const sim = new Sim({ w: 128, h: 128, d: 3, seed: 81, colonists: 500 });
    const m = sim.map;
    const P = m.w * m.h;
    for (let i = 0; i < P; i++) m.tiles[i] = Tile.Open;
    for (let i = P; i < 3 * P; i++) m.tiles[i] = Tile.Rock;
    for (let y = 54; y <= 74; y++) for (let x = 54; x <= 74; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
    for (const [x, y] of [[64, 64], [56, 56], [72, 72]]) {
      m.tiles[m.idx(x, y, 0)] = Tile.Stair;
      m.tiles[m.idx(x, y, 1)] = Tile.Stair;
    }
    m.version++;
    registerSystems(sim, OPTS("caotico"));
    const n1 = sim.freeSpotsNear(64, 64, 0, 4000);
    for (let k = 0; k < 10_000; k++) sim.spawn(n1[k % n1.length], Tier.Simple);
    sim.stock.food = 1e6;
    const d = defensaOf(sim)!;
    d.dif = "caotico";
    d.nivel = "muchos";
    d.elegirGuardia();
    const id = d.llega({ k: "clan", clan: 1 }, 1, 40, { nombre: "los Rok", razon: "Por el grano", piedra: 0, mineral: 0, borde: 0 });
    const h = d.hostiles.find((x) => x.id === id)!;
    for (let k = 0; k < 2 * DAY && h.card < 0; k++) sim.step();
    sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf("cerrar") });
    for (let k = 0; k < DAY && h.fase !== FaseHostil.Asedian; k++) sim.step();
    expect(h.fase).toBe(FaseHostil.Asedian);
    h.tx = sim.tick; // los exploradores afuera (la medida más cara)
    h.cr!.mir.fill(-1);
    const priv = d as unknown as { mirar(h: Hostil): void; propias(h: Hostil): { n: number; n0: number; comidaH: number; rompe: boolean; cerrado: boolean } };
    const N = 50;
    const tope = perfLimit(0.5);
    const r = mejorDe({ ms: tope }, () => {
      const t0 = performance.now();
      for (let k = 0; k < N; k++) {
        priv.mirar(h);
        decidir(h.cr!, priv.propias(h), jefeDe(sim.seed, "clan:1"), "caotico", { plan: -1, obj: -1 }, sim.tick);
      }
      return { ms: (performance.now() - t0) / N };
    });
    console.log(`[pensar] una hora de una hueste de 40 con 3 exploradores, 500 N0 + 10 000 N1, 128 × 128: ${r.ms.toFixed(3)} ms`);
    expect(r.ms).toBeLessThan(tope);
  }, 120_000);
});
