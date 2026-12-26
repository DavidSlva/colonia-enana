/**
 * La guerra, parte 4: romper, cavar y quemar (decisión "Guerra, parte 4" en docs/decisiones.md; decisión 2 del diseño
 * "La guerra", aceptada por David). En Calmo no rompen nada tuyo; en Clásico rompen puertas y muros; en Desquiciado
 * además cavan un túnel junto a la puerta que no cede y queman los huertos que vieron. Todo con su causa en la barra y
 * la crónica, determinista y guardar y seguir igual a no guardar.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { GameMap, Tile, Mark } from "../map";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { defensaOf, FaseHostil } from "../defensa";
import { construirOf } from "../systems/construir";
import { caosOf } from "../caos";
import type { DificultadId } from "../../content/dificultad";
import { BATALLA, BATALLA_DIF, PENSAR, PENSAR_DIF, PlanE } from "../../content/batalla";
import type { Hostil } from "../defensa/hostiles";
import { Est, Plan, nuevaBatalla, agregar, pasos } from "./motor";
import { creenciaNueva, decidir, jefeDe, ver, type Mundo } from "./pensar";
import { aguanteInicial } from "../guerra/formula";

const DAY = TICKS_PER_DAY;
const OPTS = (dif?: DificultadId) => ({ events: { director: false, goals: false }, eras: false, ...(dif ? { dificultad: dif } : {}) }) as Parameters<typeof registerSystems>[1];

/** El valle de las pruebas (40 × 40, una boca con su sala) y otra boca al oeste con su pasillo; `tapiar`: muros alrededor de la del oeste. */
function valle(seed: number, dif: DificultadId, tapiar = false): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists: 16 });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  for (let y = 17; y <= 23; y++) for (let x = 16; x <= 24; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  m.tiles[m.idx(20, 20, 0)] = Tile.Stair;
  m.tiles[m.idx(20, 20, 1)] = Tile.Stair;
  for (let x = 6; x <= 16; x++) m.tiles[m.idx(x, 20, 1)] = Tile.Open;
  m.tiles[m.idx(6, 20, 0)] = Tile.Stair;
  m.tiles[m.idx(6, 20, 1)] = Tile.Stair;
  if (tapiar) for (const [x, y] of [[6, 19], [7, 20], [6, 21], [5, 20]]) m.tiles[m.idx(x, y, 0)] = Tile.Rock;
  m.version++;
  registerSystems(sim, OPTS(dif));
  if (tapiar) for (const [x, y] of [[6, 19], [7, 20], [6, 21], [5, 20]]) construirOf(sim)!.muros.add(m.idx(x, y, 0));
  defensaOf(sim)!.dif = dif;
  sim.stock.food = 2000;
  sim.stock.stone = 200;
  return sim;
}
function recargar(sim: Sim, dif: DificultadId): Sim {
  const s = loadSim(saveSim(sim));
  registerSystems(s, OPTS(dif));
  return s;
}
/** Llega una hueste, se elige "cerrar" y se corre hasta que asedian. */
function asedio(sim: Sim, n = 14): { h: Hostil; dichos: string[] } {
  const dichos: string[] = [];
  const say = sim.say.bind(sim);
  sim.say = (t: string) => (dichos.push(t), say(t));
  const d = defensaOf(sim)!;
  sim.apply({ type: "defensa", act: "armar", on: true });
  const id = d.llega({ k: "clan", clan: 2 }, 1, n, { nombre: "los Rok", razon: "Por el grano", piedra: 20, mineral: 0, borde: 0 });
  const h = d.hostiles.find((x) => x.id === id)!;
  for (let k = 0; k < 2 * DAY && h.card < 0; k++) sim.step();
  sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf("cerrar") });
  for (let k = 0; k < 2 * DAY && h.fase !== FaseHostil.Asedian; k++) sim.step();
  expect(h.fase).toBe(FaseHostil.Asedian);
  return { h, dichos };
}
/** Los de abajo, al pasillo del oeste (lejos de la boca), para que los niños no frenen el túnel por azar de la semilla. */
function apartar(sim: Sim): void {
  const m = sim.map, P = m.w * m.h;
  for (let k = 0; k < sim.agents.count; k++) if (sim.agents.pos[k] >= P && sim.agents.pos[k] < 2 * P) sim.agents.pos[k] = m.idx(9 + (k % 4), 20, 1);
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const priv = (x: unknown) => x as any;

describe("guerra, parte 4: romper muros", () => {
  it("el motor: sin camino, golpean el muro que más los acerca hasta que cae; sin muros en la batalla, se quedan quietos", () => {
    const corre = (conMuros: boolean) => {
      const m = new GameMap(30, 30, 1);
      // Un corral de muros: los nuestros adentro, ellos afuera.
      const muro: number[] = [];
      for (let y = 10; y <= 18; y++) for (let x = 10; x <= 18; x++) if (x === 10 || x === 18 || y === 10 || y === 18) (m.tiles[m.idx(x, y, 0)] = Tile.Rock), muro.push(m.idx(x, y, 0));
      m.version++;
      const b = nuevaBatalla(1, 0, Plan.Boca, m, m.idx(14, 14, 0), m.idx(14, 14, 0), m.idx(14, 26, 0), -1);
      const mo = aguanteInicial(0, 0, false, []);
      let e = -1;
      for (let k = 0; k < 4; k++) e = b.es[agregar(b, { lado: 0, pos: m.idx(13 + k, 14, 0), ag: -1, la: -1, lp: -1, fz: 30, arma: 6, arm: 4, st: Est.Pelea }, e, mo)];
      e = -1;
      for (let k = 0; k < 6; k++) e = b.es[agregar(b, { lado: 1, pos: m.idx(12 + k, 24, 0), ag: -1, la: -1, lp: -1, fz: 32, arma: 6, arm: 4, st: Est.Pelea }, e, mo)];
      if (conMuros) {
        b.rom = muro.slice();
        b.romHp = muro.map(() => BATALLA_DIF.clasico.muro);
      }
      const caen: number[] = [];
      let t = 1;
      for (; t <= BATALLA.topeTicks && !caen.length; t++) {
        pasos(b, m, t);
        for (const i of b.romCae ?? []) (caen.push(i), m.setTile(i, Tile.Open));
        delete b.romCae;
      }
      return { caen, t, b, m };
    };
    const sin = corre(false);
    expect(sin.caen).toEqual([]);
    const con = corre(true);
    expect(con.caen.length).toBeGreaterThan(0);
    // Rompen los del lado de donde vienen (el sur) y en un rato razonable (horas, no días).
    for (const i of con.caen) expect(con.m.yOf(i)).toBe(18);
    expect(con.t).toBeLessThan(BATALLA.topeTicks);
    expect(con.b.rU).toBeGreaterThan(0);
  });

  it("Clásico: tapiada la boca del oeste, rompen un muro para llegar a su puerta; se dice, se anota y al irse se marca para levantarlo; Calmo no rompe nada", () => {
    const west = (sim: Sim) => sim.map.idx(6, 20, 0);
    const corre = (dif: DificultadId) => {
      const sim = valle(411, dif, true);
      const { h, dichos } = asedio(sim);
      const d = defensaOf(sim)!;
      const c = d.cerradas.find((x) => x.pos === west(sim))!;
      expect(c).toBeTruthy();
      priv(d).empezar(h, "puerta", c);
      expect(d.choqueVivo?.bat?.plan).toBe(Plan.Puerta);
      for (let k = 0; k < BATALLA.topeTicks + 10 && d.choqueVivo; k++) sim.step();
      return { sim, d, h, dichos };
    };
    const cl = corre("clasico");
    expect(cl.d.rotos.length).toBeGreaterThan(0);
    const roto = cl.d.rotos[0];
    expect(cl.sim.map.tiles[roto]).toBe(Tile.Open);
    expect(construirOf(cl.sim)!.muros.has(roto)).toBe(false);
    expect(cl.dichos.some((t) => /^Los Rok rompieron el muro .+: no tenían otro camino hasta nosotros\.$/.test(t))).toBe(true);
    expect(cl.sim.cronica!.facts({ prefijo: "defensa:muro" }).length).toBeGreaterThan(0);
    // Cuando se van, el muro roto queda marcado para levantarlo otra vez (con su fantasma).
    cl.d.hostiles = [];
    cl.d.dia();
    expect(cl.sim.map.marks[roto]).toBe(Mark.Muro);
    expect(cl.d.rotos).toEqual([]);
    const ca = corre("calmo");
    expect(ca.d.rotos).toEqual([]);
    expect(ca.dichos.some((t) => /rompieron el muro/.test(t))).toBe(false);
    for (const [x, y] of [[6, 19], [7, 20], [6, 21], [5, 20]]) expect(ca.sim.map.tiles[ca.sim.map.idx(x, y, 0)]).toBe(Tile.Rock);
  }, 120_000);

  it("guardar a mitad de romper el muro y seguir da lo mismo que no guardar; el bloque pasa a FORMAT 2 solo entonces", () => {
    const corre = (guardar: boolean) => {
      let sim = valle(412, "clasico", true);
      const { h } = asedio(sim);
      let d = defensaOf(sim)!;
      expect(JSON.parse(new TextDecoder().decode(d.serialize())).f).toBe(1);
      priv(d).empezar(h, "puerta", d.cerradas.find((x) => x.pos === sim.map.idx(6, 20, 0)));
      for (let k = 0; k < 2 * DAY; k++) {
        if (guardar && k === 120) {
          expect(d.choqueVivo?.bat?.rU).toBeGreaterThan(0); // ya estaban golpeando
          expect(JSON.parse(new TextDecoder().decode(d.serialize())).f).toBe(2);
          sim = recargar(sim, "clasico");
          d = defensaOf(sim)!;
        }
        sim.step();
      }
      return stateHash(sim);
    };
    expect(corre(true)).toBe(corre(false));
  }, 120_000);

  it("la boca tapiada se ve tapiada: en Calmo no la eligen (no rompen) y en Clásico la eligen para romper diciendo por qué", () => {
    const m = new GameMap(40, 40, 1);
    const c = m.idx(20, 20, 0), w = m.idx(6, 20, 0);
    const mundo: Mundo = { bocas: [{ p: c, cer: 1, hp: 120, max: 120 }, { p: w, cer: 1, hp: 40, max: 40, tap: 1 }], nuestros: [] };
    const cr = creenciaNueva(c);
    ver(cr, m, m.idx(8, 24, 0), PENSAR.vistaDia, mundo, 10);
    ver(cr, m, m.idx(20, 24, 0), PENSAR.vistaDia, mundo, 10);
    expect(cr.ent.find((e) => e.p === w)?.tap).toBe(1);
    cr.mir.fill(10);
    cr.nos = 8;
    let abre = 0;
    for (let s = 0; s < 40; s++) {
      const j = jefeDe(s, "clan:1");
      const calmo = decidir(cr, { n: 14, n0: 14, comidaH: 200, rompe: false, cerrado: true }, j, "calmo", { plan: -1, obj: -1 }, 100);
      expect(calmo.plan).not.toBe(PlanE.AbrirPaso);
      const cl = decidir(cr, { n: 14, n0: 14, comidaH: 200, rompe: true, cerrado: true }, j, "clasico", { plan: -1, obj: -1 }, 100);
      expect([PlanE.Cavar, PlanE.Quemar]).not.toContain(cl.plan);
      if (cl.plan === PlanE.AbrirPaso && cl.obj === w) {
        abre++;
        expect(cl.r[0]).toEqual(["tapiada", w, 0]);
      }
    }
    expect(abre).toBeGreaterThan(0);
  });
});

describe("guerra, parte 4: cavar (solo Desquiciado)", () => {
  it("los planes: cavar solo en Desquiciado, más con la puerta entera que con la floja, y nunca donde ya no se pudo", () => {
    const c = 820;
    const cr = creenciaNueva(c);
    cr.mir.fill(10);
    cr.nos = 10;
    const ent = { p: c, t: 10, cer: 1, hp: 120, max: 120, def: 0, caen: 0, trampa: 0 };
    cr.ent.push(ent);
    const cuenta = (hp: number, dif: DificultadId, noCava?: number[]) => {
      ent.hp = hp;
      let n = 0;
      for (let s = 0; s < 60; s++) {
        const d = decidir(cr, { n: 14, n0: 14, comidaH: 200, rompe: dif !== "calmo", cerrado: true, cava: dif === "caotico", ...(noCava ? { noCava } : {}) }, jefeDe(s, "clan:1"), dif, { plan: -1, obj: -1 }, 100);
        expect(PENSAR_DIF[dif].planes).toContain(d.plan);
        if (d.plan === PlanE.Cavar) n++;
      }
      return n;
    };
    expect(cuenta(120, "calmo")).toBe(0);
    expect(cuenta(120, "clasico")).toBe(0);
    const entera = cuenta(120, "caotico"), floja = cuenta(10, "caotico");
    expect(entera).toBeGreaterThan(floja);
    expect(entera).toBeGreaterThan(0);
    expect(cuenta(120, "caotico", [c])).toBe(0);
  });

  it("abren un túnel junto a la boca cerrada: se oye el pico desde la primera hora, a las horas la escalera es nueva y entran por ahí", () => {
    const sim = valle(421, "caotico");
    const { h, dichos } = asedio(sim);
    const d = defensaOf(sim)!;
    const m = sim.map;
    const P = m.w * m.h;
    const boca = m.idx(20, 20, 0);
    apartar(sim);
    const pl = { plan: PlanE.Cavar, obj: boca, t: sim.tick, g: 0 };
    priv(d).cavar(h, pl);
    expect(h.cv).toBeTruthy();
    expect(dichos.some((t) => /^Se oyó picar la roca junto a la boca principal: los Rok empezaron a cavar para entrar\.$/.test(t))).toBe(true);
    const s = h.cv!.s;
    expect(Math.max(Math.abs(m.xOf(s) - 20), Math.abs(m.yOf(s) - 20))).toBe(1);
    for (let k = 0; k < PENSAR.cavaHoras; k++) priv(d).cavar(h, pl);
    expect(h.cv).toBeUndefined();
    expect(m.tiles[s]).toBe(Tile.Stair);
    expect(m.tiles[s + P]).toBe(Tile.Stair);
    expect(dichos.some((t) => /abrieron un túnel junto a la boca principal, porque la puerta no cedía, y entraron por ahí/.test(t))).toBe(true);
    expect(h.cr!.ent.some((e) => e.p === s && e.cer === 0)).toBe(true);
    expect(d.choqueVivo?.donde).toBe("boca");
    expect(d.choqueVivo?.boca).toBe(s);
  }, 60_000);

  it("nunca hacia el agua ni bajo los niños: si no hay dónde, lo dejan, lo dicen y no vuelven a esa boca", () => {
    const sim = valle(422, "caotico");
    const { h, dichos } = asedio(sim);
    const d = defensaOf(sim)!;
    const m = sim.map;
    // Agua abajo, alrededor de la boca: ninguna casilla de al lado sirve.
    for (let y = 18; y <= 22; y++) for (let x = 18; x <= 22; x++) if (Math.max(Math.abs(x - 20), Math.abs(y - 20)) === 2) m.setTile(m.idx(x, y, 1), Tile.Water);
    const boca = m.idx(20, 20, 0);
    priv(d).cavar(h, { plan: PlanE.Cavar, obj: boca, t: sim.tick, g: 0 });
    expect(h.cv).toBeUndefined();
    expect(h.nc).toEqual([boca]);
    expect(dichos.some((t) => /dejaron de cavar junto a la boca principal: dieron con agua o con roca labrada/.test(t))).toBe(true);
    expect(priv(d).propias(h).noCava).toEqual([boca]);
  }, 60_000);

  it("guardar a mitad del túnel y seguir da lo mismo que no guardar", () => {
    const corre = (guardar: boolean) => {
      let sim = valle(423, "caotico");
      const { h } = asedio(sim);
      let d = defensaOf(sim)!;
      apartar(sim);
      priv(d).cavar(h, { plan: PlanE.Cavar, obj: sim.map.idx(20, 20, 0), t: sim.tick, g: 0 });
      h.pl = { plan: PlanE.Cavar, obj: sim.map.idx(20, 20, 0), t: sim.tick, g: 0 };
      if (guardar) {
        sim = recargar(sim, "caotico");
        d = defensaOf(sim)!;
        expect(d.hostiles[0].cv).toBeTruthy();
      }
      for (let k = 0; k < DAY; k++) sim.step();
      return stateHash(sim);
    };
    expect(corre(true)).toBe(corre(false));
  }, 120_000);
});

describe("guerra, parte 4: quemar (solo Desquiciado)", () => {
  it("ven los huertos de afuera solo en Desquiciado y los queman con el fuego de siempre, con su causa", () => {
    for (const dif of ["clasico", "caotico"] as const) {
      const sim = valle(431, dif);
      const m = sim.map;
      // Un huerto al norte, entre el campamento y la boca.
      for (let y = 12; y <= 13; y++) for (let x = 19; x <= 21; x++) m.setTile(m.idx(x, y, 0), Tile.Farm);
      const { h } = asedio(sim);
      for (let k = 0; k < 2 * 50; k++) sim.step();
      if (dif === "clasico") {
        expect(h.cr?.q).toBeUndefined();
        continue;
      }
      expect(h.cr?.q?.length).toBeGreaterThan(0);
      const q = h.cr!.q![0];
      const d = defensaOf(sim)!;
      priv(d).quemar(h, { plan: PlanE.Quemar, obj: q, t: sim.tick, g: 0 });
      expect(caosOf(sim)!.ardiendo(q)).toBe(true);
      expect(sim.cards.some((c) => c.source === "caos:fuego" && /los Rok le prendieron fuego para que pasáramos hambre adentro/.test(c.cause ?? ""))).toBe(true);
      expect(h.qd).toBe(Math.floor(sim.tick / DAY));
      expect(priv(d).propias(h).quema).toBeUndefined(); // una vez por día
    }
  }, 120_000);

  it("el jefe quema solo si sabe y puede (Desquiciado, una vez por día), nunca en Clásico ni en Calmo", () => {
    const c = 820;
    const cr = creenciaNueva(c);
    cr.mir.fill(10);
    cr.nos = 10;
    cr.ent.push({ p: c, t: 10, cer: 1, hp: 120, max: 120, def: 0, caen: 0, trampa: 0 });
    cr.q = [500];
    let quema = 0;
    for (let s = 0; s < 60; s++) {
      const j = jefeDe(s, "clan:1");
      for (const dif of ["calmo", "clasico"] as const) expect(decidir(cr, { n: 14, n0: 14, comidaH: 200, rompe: dif !== "calmo", cerrado: true, quema: true }, j, dif, { plan: -1, obj: -1 }, 100).plan).not.toBe(PlanE.Quemar);
      expect(decidir(cr, { n: 14, n0: 14, comidaH: 200, rompe: true, cerrado: true }, j, "caotico", { plan: -1, obj: -1 }, 100).plan).not.toBe(PlanE.Quemar);
      const d = decidir(cr, { n: 14, n0: 14, comidaH: 200, rompe: true, cerrado: true, quema: true }, j, "caotico", { plan: -1, obj: -1 }, 100);
      if (d.plan === PlanE.Quemar) {
        quema++;
        expect(d.obj).toBe(500);
        expect(d.r[0][0]).toBe("huerto");
      }
    }
    expect(quema).toBeGreaterThan(0);
  });
});

describe("guerra, parte 4: el túnel y los niños", () => {
  it("con niños abajo junto a la boca no cavan, y lo dicen con esa causa", () => {
    const sim = valle(424, "caotico");
    const { h, dichos } = asedio(sim);
    const d = defensaOf(sim)!;
    const m = sim.map;
    apartar(sim);
    // Uno de los de abajo pasa por niño (las semillas del valle traen solo adultos).
    const nino = 0;
    const pe = sim.people!;
    const ls = pe.lifeStage!.bind(pe);
    pe.lifeStage = (id: number) => (id === sim.agents.nameId[nino] ? 0 : ls(id));
    sim.agents.pos[nino] = m.idx(20, 21, 1);
    priv(d).cavar(h, { plan: PlanE.Cavar, obj: m.idx(20, 20, 0), t: sim.tick, g: 0 });
    expect(h.cv).toBeUndefined();
    expect(dichos.some((t) => /dejaron de cavar junto a la boca principal: debajo se oían nuestros niños\./.test(t))).toBe(true);
  }, 60_000);
});
