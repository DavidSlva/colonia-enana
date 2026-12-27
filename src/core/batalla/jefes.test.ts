/**
 * La guerra, parte 7 ("Jefes con carácter y memoria"): el carácter sale de la gente y no cambia; cambia lo que elige y
 * la razón lo dice; lo que grita sigue siendo verdad; fingir que huyen solo en Desquiciado y con su seña (retroceden en
 * orden, se dan vuelta o se vuelve huida); el pueblo recuerda a su jefe (nombre, derrotas, lo que le falló; si cae, viene
 * otro; Calmo nada); guardar a mitad del ardid y seguir da lo mismo que no guardar.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { defensaOf, FaseHostil } from "../defensa";
import type { DificultadId } from "../../content/dificultad";
import { Caracter, JEFES, PlanE } from "../../content/batalla";
import type { Hostil } from "../defensa/hostiles";
import { creenciaNueva, decidir, razonTx, verdad } from "./pensar";
import { aprender, nacerJefe, pesoPlan, pesosCaracter } from "./jefes";
import { MEMORIA_BLOB, MemoriaGuerra } from "./memoria";
import { GameMap } from "../map";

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
function recargar(sim: Sim): Sim {
  const s = loadSim(saveSim(sim));
  registerSystems(s, OPTS());
  return s;
}
/** Una hueste del clan 2; `astuto`: su jefe es astuto y saben que salimos (puede fingir). Corre hasta que se van. */
function guerra(sim: Sim, postura: "cerrar" | "salir", astuto = false, dias = 6, guardar?: (s: Sim, h: Hostil) => boolean) {
  const dichos: string[] = [];
  const oir = (s: Sim) => {
    const say = s.say.bind(s);
    s.say = (t: string) => (dichos.push(t), say(t));
  };
  oir(sim);
  let d = defensaOf(sim)!;
  sim.apply({ type: "defensa", act: "armar", on: true });
  const id = d.llega({ k: "clan", clan: 2 }, 1, 14, { nombre: "los Rok", razon: "Por el grano", piedra: 20, mineral: 0, borde: 0 });
  let h = d.hostiles.find((x) => x.id === id)!;
  if (astuto && h.jf) {
    h.jf.car = Caracter.Astuto;
    h.jf.r = [40, 40, 85, 50, 50];
    h.cr!.hab[1] = 100;
  }
  for (let k = 0; k < 2 * DAY && h.card < 0; k++) sim.step();
  sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf(postura) });
  let guardado = false;
  for (let k = 0; k < dias * DAY; k++) {
    if (guardar && !guardado && guardar(sim, h)) {
      guardado = true;
      sim = recargar(sim);
      oir(sim);
      d = defensaOf(sim)!;
    }
    h = d.hostiles.find((x) => x.id === id) ?? h;
    if (!d.hostiles.some((x) => x.id === id) || h.fase === FaseHostil.Fuera) break;
    sim.step();
  }
  return { sim, dichos, h, guardado };
}

describe("guerra, parte 7: el carácter", () => {
  it("sale de su gente y de su historia, y es el mismo con la misma semilla", () => {
    const paz = [0, 0, 0, 0, 0, 0, 0, 0, 0, 50];
    const sabios = [0, 0, 0, 0, 50, 0, 40, 0, 0, 0];
    const viejos = [50, 0, 50, 0, 0, 0, 0, 0, 0, 0];
    const guerreros = [0, 0, 0, 0, 0, 0, 0, 0, 0, -50];
    const cuenta = (valores: number[], belicoso: boolean, caidos = 0) => {
      const c = [0, 0, 0];
      for (let s = 0; s < 300; s++) c[nacerJefe(s, "clan:1", 0, { valores, belicoso, caidos }).car]++;
      return c;
    };
    const g = cuenta(guerreros, true), sa = cuenta(sabios, false), vi = cuenta(viejos, false), dolidos = cuenta(paz, false, 20);
    expect(g[Caracter.Arrojado]).toBeGreaterThan(g[Caracter.Paciente] + g[Caracter.Astuto]);
    expect(sa[Caracter.Astuto]).toBeGreaterThan(sa[Caracter.Arrojado]);
    expect(vi[Caracter.Paciente]).toBeGreaterThan(vi[Caracter.Arrojado]);
    // Los que ya perdieron mucho contra nosotros traen jefes más pacientes.
    expect(dolidos[Caracter.Paciente]).toBeGreaterThan(cuenta(paz, false, 0)[Caracter.Paciente]);
    expect(pesosCaracter({ valores: null, belicoso: false, caidos: 0 })).toEqual([JEFES.pesoBase, JEFES.pesoBase, JEFES.pesoBase]);
    // Determinista, y el rasgo de su carácter es el que manda.
    const a = nacerJefe(7, "clan:3", 2, { valores: sabios, belicoso: false, caidos: 3 });
    expect(nacerJefe(7, "clan:3", 2, { valores: sabios, belicoso: false, caidos: 3 })).toEqual(a);
    expect(a.r[a.car]).toBeGreaterThanOrEqual(JEFES.domina);
    for (let k = 0; k < 3; k++) if (k !== a.car) expect(a.r[k]).toBeLessThan(a.r[a.car]);
  });

  it("cambia lo que elige, la razón lo dice, y lo que grita sigue siendo verdad (P5)", () => {
    const cr = creenciaNueva(820);
    cr.ent.push({ p: 820, t: 0, cer: 1, hp: 30, max: 30, def: 0, caen: 0, trampa: 0 });
    cr.mir.fill(0);
    cr.nos = 8;
    const pr = { n: 14, n0: 14, comidaH: 200, rompe: true, cerrado: true };
    const j = (car: number) => ({ audacia: 60, paciencia: 60, astucia: 60, cuidado: 50, orgullo: 50, car });
    const prev = { plan: -1, obj: -1 };
    const arrojado = decidir(cr, pr, j(Caracter.Arrojado), "caotico", prev, 50);
    const paciente = decidir(cr, pr, j(Caracter.Paciente), "caotico", prev, 50);
    expect(arrojado.plan).toBe(PlanE.AbrirPaso);
    expect(paciente.plan).toBe(PlanE.Cercar);
    expect(paciente.r[1]).toEqual(["caracter", Caracter.Paciente, 0]);
    expect(razonTx(new GameMap(40, 40, 1), 820, paciente.r[1])).toMatch(/paciente/);
    // `verdad` rehace la cuenta con el mismo jefe: se sostiene; sin su carácter, no.
    expect(verdad(paciente, cr, pr, j(Caracter.Paciente), "caotico", prev)).toBe(true);
    expect(verdad(paciente, cr, pr, j(Caracter.Arrojado), "caotico", prev)).toBe(false);
    // Lo que le falló pesa en contra (con tope), y la próxima vez lo dice.
    expect(pesoPlan(Caracter.Arrojado, [0, 0, 0, 9], PlanE.AbrirPaso).fallo).toBe(JEFES.falloTope);
    const escarmentado = decidir(cr, pr, { ...j(Caracter.Paciente), f: [0, 0, 0, 0, 9] }, "caotico", prev, 50);
    expect(escarmentado.plan).not.toBe(PlanE.Cercar);
    expect(escarmentado.r[1]).toEqual(["fallo", PlanE.Cercar, 0]);
    expect(razonTx(new GameMap(40, 40, 1), 820, escarmentado.r[1])).toMatch(/cercar/);
  });

  it("lo que aprende: con derrota le falló cada plan que usó, con victoria uno menos; fingir aparte", () => {
    expect(aprender(undefined, [PlanE.Tantear, PlanE.Masa, PlanE.AbrirPaso], true, null, PlanE.Fingir)).toEqual([0, 1, 0, 1]);
    expect(aprender([0, 1, 0, 1], [PlanE.Masa], false, null, PlanE.Fingir)).toEqual([0, 0, 0, 1]);
    expect(aprender(undefined, [PlanE.Fingir], false, true, PlanE.Fingir)![PlanE.Fingir]).toBe(1);
    expect(aprender(undefined, [PlanE.Irse], true, null, PlanE.Fingir)).toBeUndefined();
  });
});

describe("guerra, parte 7: fingir que huyen", () => {
  it("solo en Desquiciado: retroceden en orden, se dan vuelta o se vuelve huida, y al irse se dice cómo salió", () => {
    // Clásico: el mismo jefe astuto, sabiendo que salimos, no finge.
    const c = guerra(valle(300, "clasico"), "salir", true);
    expect(c.dichos.some((t) => /«¡Atrás, atrás!»/.test(t))).toBe(false);
    let fingio = 0, vuelta = 0, quiebra = 0, explica = 0;
    for (const seed of [300, 301, 302, 303]) {
      const r = guerra(valle(seed, "caotico"), "salir", true);
      const atras = r.dichos.findIndex((t) => /«¡Atrás, atrás!» Los suyos retroceden en orden/.test(t));
      if (atras < 0) continue;
      fingio++;
      // El grito de fingir va con el nombre del jefe, y lo que sigue es una de las tres salidas.
      expect(r.dichos[atras].startsWith(r.h.jf!.n)).toBe(true);
      const sigue = r.dichos.slice(atras + 1);
      if (sigue.some((t) => /Media vuelta/.test(t))) vuelta++;
      if (sigue.some((t) => /se deshizo/.test(t))) quiebra++;
      if (sigue.some((t) => /^Lo que hicieron los Rok \(su jefe, .+, el astuto\): fingieron que huían/.test(t) && /Fingieron huir/.test(t))) explica++;
    }
    expect(fingio).toBeGreaterThanOrEqual(3);
    expect(vuelta).toBeGreaterThan(0);
    expect(explica).toBe(fingio);
    expect(vuelta + quiebra).toBeGreaterThan(0);
  }, 120_000);

  it("guardar a mitad del ardid y seguir da el mismo stateHash que no guardar", () => {
    const enArdid = (s: Sim) => (defensaOf(s)!.choqueVivo?.bat?.fg?.h ?? -1) === 0;
    const a = guerra(valle(301, "caotico"), "salir", true, 3);
    const b = guerra(valle(301, "caotico"), "salir", true, 3, (s) => enArdid(s));
    expect(b.guardado).toBe(true);
    expect(stateHash(b.sim)).toBe(stateHash(a.sim));
    expect(b.dichos).toEqual(a.dichos);
  }, 120_000);
});

describe("guerra, parte 7: la memoria del jefe", () => {
  it("vuelve el mismo con sus derrotas; si cae viene otro que lo nombra; Calmo no recuerda; FORMAT 2 solo con jefes", () => {
    const sim = valle(310, "clasico");
    const d = defensaOf(sim)!;
    const mem = d.mem as MemoriaGuerra;
    const fmt = () => JSON.parse(new TextDecoder().decode(mem.serialize())).f;
    expect(fmt()).toBe(1);
    const r1 = guerra(sim, "cerrar");
    const n1 = r1.h.jf!.n;
    expect(r1.dichos.some((t) => t.startsWith(`Los guía ${n1}, jefe de los Rok`))).toBe(true);
    const j1 = mem.j["clan:2"];
    expect(j1?.n).toBe(n1);
    expect(j1.ve).toBe(1);
    expect(sim.saveHooks.has(MEMORIA_BLOB)).toBe(true);
    expect(fmt()).toBe(2);
    // La siguiente guerra del mismo pueblo trae al mismo, que ya vino.
    const r2 = guerra(sim, "cerrar");
    expect(r2.h.jf!.n).toBe(n1);
    expect(r2.dichos.some((t) => t.startsWith(`Los guía ${n1}`) && /Ya vino una vez/.test(t))).toBe(true);
    // Si no volvió, la próxima trae a otro (otra generación) y se recuerda al que no volvió.
    mem.j["clan:2"].muere = 1;
    const r3 = guerra(sim, "cerrar", false, 1);
    expect(r3.h.jf!.n).not.toBe(n1);
    expect(r3.h.jf!.g).toBe(j1.g + 1);
    expect(r3.dichos.some((t) => t.includes(`El de antes, ${n1}, no volvió`))).toBe(true);
    // Lo recordado vuelve igual al cargar (y una memoria FORMAT 1 de antes carga, sin jefes).
    const s2 = recargar(sim);
    expect(defensaOf(s2)!.mem.j).toEqual(mem.j);
    const viejo = new MemoriaGuerra(s2);
    viejo.restore(new TextEncoder().encode(JSON.stringify({ f: 1, m: {} })).buffer as ArrayBuffer);
    expect(viejo.j).toEqual({});
    // Calmo: sin carácter ni memoria del jefe (la partida de antes).
    const calmo = valle(311, "calmo");
    const rc = guerra(calmo, "cerrar");
    expect(rc.h.jf).toBeUndefined();
    expect(defensaOf(calmo)!.mem.j).toEqual({});
    // A los 10 años de Clásico se olvida: viene otro.
    const sv = valle(312, "clasico");
    const rv = guerra(sv, "cerrar");
    const nv = rv.h.jf!.n;
    defensaOf(sv)!.mem.j["clan:2"].t -= 11 * TICKS_PER_YEAR;
    expect(defensaOf(sv)!.mem.jefe("clan:2", "clasico").vigente).toBe(false);
    expect(guerra(sv, "cerrar", false, 1).h.jf!.n).not.toBe(nv);
  }, 240_000);
});
