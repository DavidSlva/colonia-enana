/**
 * La guerra, parte 6 ("Guerra bajo tierra"): el pico que se oye en la roca (con ruido de lejos, callado de cerca, el oído
 * en la roca más lejos), la contramina que les hunde el túnel, el fuego en la puerta de madera (solo Desquiciado) con su
 * humo por la escalera, la puerta de piedra que no arde (desde Clásico), el humo en la batalla y el relevo en el pasillo
 * angosto. Todo determinista; guardar y seguir es igual a no guardar.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { Tile, GameMap } from "../map";
import { registerSystems } from "../systems";
import { loadSim, saveSim } from "../save";
import { stateHash } from "../hash";
import { TICKS_PER_DAY } from "../calendar";
import { defensaOf, parseDefensaBlob } from "../defensa";
import { FaseHostil, type Hostil } from "../defensa/hostiles";
import { aireOf } from "../systems/aire";
import { JOB_DEFENSA } from "../systems/worktypes";
import { PENSAR, PlanE } from "../../content/batalla";
import { BAJO, RUEDA_DIF } from "../../content/bajo-tierra";
import type { DificultadId } from "../../content/dificultad";
import { Est, Plan, nuevaBatalla, agregar, pasos, pulso } from "./motor";
import { creenciaNueva, decidir, jefeDe } from "./pensar";
import { aguanteInicial } from "../guerra/formula";

const DAY = TICKS_PER_DAY;
const OPTS = (dif?: DificultadId) => ({ events: { director: false, goals: false }, eras: false, ...(dif ? { dificultad: dif } : {}) }) as Parameters<typeof registerSystems>[1];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const priv = (x: unknown) => x as any;

/** El valle de las pruebas de la parte 4: una boca con su sala abajo y un pasillo al oeste con otra boca. */
function valle(seed: number, dif: DificultadId): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists: 16 });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  for (let y = 17; y <= 23; y++) for (let x = 16; x <= 24; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  m.tiles[m.idx(20, 20, 0)] = Tile.Stair;
  m.tiles[m.idx(20, 20, 1)] = Tile.Stair;
  for (let x = 6; x <= 16; x++) m.tiles[m.idx(x, 20, 1)] = Tile.Open;
  m.tiles[m.idx(6, 20, 0)] = Tile.Stair;
  m.tiles[m.idx(6, 20, 1)] = Tile.Stair;
  m.version++;
  registerSystems(sim, OPTS(dif));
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
/** Pone a los de abajo donde se pide (o arriba, lejos, con `donde` = −1). */
function mover(sim: Sim, donde: (k: number) => number): void {
  const P = sim.map.w * sim.map.h;
  for (let k = 0; k < sim.agents.count; k++) if (sim.agents.pos[k] >= P && sim.agents.pos[k] < 2 * P) sim.agents.pos[k] = donde(k);
}
const lejosArriba = (sim: Sim) => (k: number) => sim.map.idx(32 + (k % 4), 34, 0);
const pasillo = (sim: Sim) => (k: number) => sim.map.idx(9 + (k % 4), 20, 1);

describe("guerra, parte 6: el pico que se oye", () => {
  it("con ruido lo oye cualquiera de los nuestros abajo, a 14 casillas: se dice y sale la contramina enseguida, con su trabajo", () => {
    const sim = valle(601, "caotico");
    const { h, dichos } = asedio(sim);
    const d = defensaOf(sim)!;
    mover(sim, pasillo(sim));
    priv(d).cavar(h, { plan: PlanE.Cavar, obj: sim.map.idx(20, 20, 0), t: sim.tick, g: 0 });
    expect(h.cv?.o).toBe(1);
    expect(h.cv?.c).toBeUndefined();
    expect(h.cv?.h).toBe(PENSAR.cavaHoras);
    expect(dichos.some((t) => /^Se oyó picar la roca junto a la boca principal: los Rok empezaron a cavar para entrar\.$/.test(t))).toBe(true);
    const c = d.obras.find((o) => o.k === "contra")!;
    expect(c).toBeTruthy();
    const P = sim.map.w * sim.map.h;
    expect(Math.abs(sim.map.xOf(c.pos) - sim.map.xOf(h.cv!.s + P)) + Math.abs(sim.map.yOf(c.pos) - sim.map.yOf(h.cv!.s + P))).toBe(1);
    const id = priv(d).st.jobs.jobAt[c.pos];
    expect(id).toBeGreaterThanOrEqual(0);
    expect(priv(d).st.jobs.kind[id]).toBe(JOB_DEFENSA);
  }, 60_000);

  it("si nadie está abajo cerca, no se oye nada hasta que abren (y la contramina no sale)", () => {
    const sim = valle(602, "caotico");
    const { h, dichos } = asedio(sim);
    const d = defensaOf(sim)!;
    mover(sim, lejosArriba(sim));
    const pl = { plan: PlanE.Cavar, obj: sim.map.idx(20, 20, 0), t: sim.tick, g: 0 };
    priv(d).cavar(h, pl);
    expect(h.cv).toBeTruthy();
    expect(h.cv?.o).toBeUndefined();
    expect(dichos.some((t) => /picar/.test(t))).toBe(false);
    expect(d.obras.some((o) => o.k === "contra")).toBe(false);
    for (let k = 0; k < PENSAR.cavaHoras; k++) priv(d).cavar(h, pl);
    expect(h.cv).toBeUndefined();
    expect(dichos.some((t) => /abrieron un túnel junto a la boca principal/.test(t))).toBe(true);
  }, 60_000);

  it("callados (les hundimos uno antes) tardan el triple y se oyen solo de cerca; el oído en la roca oye más lejos", () => {
    const sim = valle(603, "caotico");
    const { h, dichos } = asedio(sim);
    const d = defensaOf(sim)!;
    const m = sim.map;
    mover(sim, pasillo(sim)); // a 8 casillas o más: con ruido se oiría, callado no
    h.cm = 1;
    const pl = { plan: PlanE.Cavar, obj: m.idx(20, 20, 0), t: sim.tick, g: 0 };
    priv(d).cavar(h, pl);
    expect(h.cv?.c).toBe(1);
    expect(h.cv?.h).toBe(PENSAR.cavaHoras * BAJO.calladoPor);
    expect(h.cv?.o).toBeUndefined();
    priv(d).cavar(h, pl);
    expect(h.cv?.o).toBeUndefined();
    // El oído en la roca, hecho al pie de la boca: lo oye.
    const pos = m.idx(18, 22, 1);
    d.obras.push({ id: 999, k: "oido", pos, e: 2, t: sim.tick, card: -1, causa: "" });
    priv(d).cavar(h, pl);
    expect(h.cv?.o).toBe(1);
    expect(dichos.some((t) => /^El oído en la roca oyó picar despacio junto a la boca principal: los Rok cavan callados para entrar\.$/.test(t))).toBe(true);
    expect(d.obras.some((o) => o.k === "contra")).toBe(true);
  }, 60_000);

  it("la contramina llega a tiempo: les hunde el techo, quedan dos abajo, no cavan más por esa boca y lo saben (la próxima, callados)", () => {
    const sim = valle(604, "caotico");
    const { h, dichos } = asedio(sim);
    const d = defensaOf(sim)!;
    const m = sim.map;
    mover(sim, pasillo(sim));
    const boca = m.idx(20, 20, 0);
    const n0 = h.grupo.n, b0 = h.bajas;
    h.pl = { plan: PlanE.Cavar, obj: boca, t: sim.tick, g: 0 };
    priv(d).cavar(h, h.pl);
    // Los nuestros van y cavan (el trabajo de siempre): antes de que abran, si llegan.
    let k = 0;
    for (; k < 2 * DAY && h.cv; k++) sim.step();
    expect(h.cv).toBeUndefined();
    expect(h.cm).toBe(1);
    expect(h.nc).toContain(boca);
    expect(h.grupo.n).toBe(n0 - BAJO.contraBajas);
    expect(h.bajas).toBe(b0 + BAJO.contraBajas);
    expect(m.tiles[boca]).not.toBe(Tile.Stair); // sigue cerrada: el túnel no se abrió
    expect(dichos.some((t) => /^Los nuestros llegaron a su túnel junto a la boca principal y le hundieron el techo: 2 de los Rok quedaron abajo y no cavan más por ahí\.$/.test(t))).toBe(true);
    expect(d.obras.some((o) => o.k === "contra")).toBe(false);
    expect(sim.cronica?.facts({ prefijo: "defensa:contramina" }).length ?? 1).toBeGreaterThan(0);
    expect(priv(d).propias(h).noCava).toContain(boca);
  }, 120_000);

  it("guardar con el túnel oído y la contramina en marcha y seguir da lo mismo que no guardar; el bloque pasa a FORMAT 4 y el de antes carga", () => {
    const corre = (guardar: boolean) => {
      let sim = valle(605, "caotico");
      const { h } = asedio(sim);
      let d = defensaOf(sim)!;
      mover(sim, pasillo(sim));
      h.pl = { plan: PlanE.Cavar, obj: sim.map.idx(20, 20, 0), t: sim.tick, g: 0 };
      priv(d).cavar(h, h.pl);
      expect(parseDefensaBlob(d.serialize()).f).toBe(4);
      if (guardar) {
        sim = recargar(sim, "caotico");
        d = defensaOf(sim)!;
        expect(d.hostiles[0].cv?.o).toBe(1);
        expect(d.obras.some((o) => o.k === "contra")).toBe(true);
      }
      for (let k = 0; k < DAY; k++) sim.step();
      return stateHash(sim);
    };
    expect(corre(true)).toBe(corre(false));
    for (const f of [1, 2, 3]) expect(parseDefensaBlob(new TextEncoder().encode(JSON.stringify({ f, obras: [] })).buffer as ArrayBuffer)).toBeTruthy();
  }, 180_000);
});

describe("guerra, parte 6: fuego en la puerta y la puerta de piedra", () => {
  it("solo en Desquiciado piensan quemar la puerta; en Clásico y Calmo nunca", () => {
    const c = 820;
    const cr = creenciaNueva(c);
    cr.mir.fill(10);
    cr.nos = 10;
    cr.ent.push({ p: c, t: 10, cer: 1, hp: 140, max: 140, def: 0, caen: 0, trampa: 0 });
    let quema = 0;
    for (let s = 0; s < 60; s++) {
      const j = jefeDe(s, "clan:1");
      for (const dif of ["calmo", "clasico"] as const) expect(decidir(cr, { n: 14, n0: 14, comidaH: 200, rompe: dif !== "calmo", cerrado: true, quemaPuerta: true }, j, dif, { plan: -1, obj: -1 }, 100).plan).not.toBe(PlanE.Quemar);
      const d = decidir(cr, { n: 14, n0: 14, comidaH: 200, rompe: true, cerrado: true, quemaPuerta: true }, j, "caotico", { plan: -1, obj: -1 }, 100);
      if (d.plan === PlanE.Quemar) {
        quema++;
        expect(d.obj).toBe(c);
        expect(d.r[0][0]).toBe("madera");
      }
      // La que vieron de piedra no se quema.
      const cr2 = { ...cr, ent: [{ ...cr.ent[0], pd: 1 as const }] };
      expect(decidir(cr2, { n: 14, n0: 14, comidaH: 200, rompe: true, cerrado: true, quemaPuerta: true }, j, "caotico", { plan: -1, obj: -1 }, 100).plan).not.toBe(PlanE.Quemar);
    }
    expect(quema).toBeGreaterThan(0);
  });

  it("la puerta de madera arde: pierde aguante cada hora, el humo baja al cuarto del pie y al final cede; la propia lo sabe", () => {
    const sim = valle(611, "caotico");
    const { h, dichos } = asedio(sim);
    const d = defensaOf(sim)!;
    const m = sim.map;
    const P = m.w * m.h;
    expect(priv(d).propias(h).quemaPuerta).toBe(true);
    const boca = m.idx(20, 20, 0);
    const c = d.cerradas.find((x) => x.pos === boca)!;
    priv(d).quemar(h, { plan: PlanE.Quemar, obj: boca, t: sim.tick, g: 0 });
    expect(h.fu?.b).toBe(boca);
    expect(dichos.some((t) => /^los Rok le prendieron fuego a la puerta de la boca principal: el humo baja por la escalera\.$/.test(t))).toBe(true);
    expect(priv(d).propias(h).quemaPuerta).toBeUndefined();
    const hp0 = c.hp;
    priv(d).arder(h);
    expect(c.hp).toBe(hp0 - BAJO.fuegoPuerta);
    expect(priv(d).humoBajo()).toEqual([[boca + P, BAJO.humoFuego]]);
    // El aire lo toma en su hora: hay humo en el cuarto del pie.
    priv(d).engancharHumo();
    aireOf(sim)!.hora();
    expect(aireOf(sim)!.humoEn(boca + P)).toBeGreaterThan(0);
    // Sigue ardiendo hasta que cede (se vuelve a prender si se apagó).
    for (let k = 0; k < 60 && d.cerradas.includes(c); k++) {
      if (!h.fu) priv(d).quemar(h, { plan: PlanE.Quemar, obj: boca, t: sim.tick, g: 0 });
      priv(d).arder(h);
    }
    expect(d.cerradas.includes(c)).toBe(false);
    expect(m.tiles[boca]).toBe(Tile.Stair);
    expect(dichos).toContain("La puerta de madera ardió y cedió.");
  }, 60_000);

  it("golpeada la puerta, proponen la de piedra (Clásico): hecha, la boca aguanta más y no prende; en Calmo no se propone", () => {
    for (const dif of ["calmo", "clasico"] as const) {
      const sim = valle(612, dif);
      const { h, dichos } = asedio(sim);
      const d = defensaOf(sim)!;
      const boca = sim.map.idx(20, 20, 0);
      const c = d.cerradas.find((x) => x.pos === boca)!;
      c.hp = c.max - 10;
      for (const o of d.obras) if (o.e === 3) o.card = -1; // sin otra carta pendiente
      d.obras = d.obras.filter((o) => o.e !== 3);
      priv(d).planificar("los Rok");
      const r = d.obras.find((o) => o.k === "rueda");
      if (dif === "calmo") {
        expect(r).toBeUndefined();
        continue;
      }
      expect(r?.e).toBe(3);
      expect(r!.card).toBeGreaterThanOrEqual(0);
      sim.apply({ type: "choose", card: r!.card, option: 0 });
      r!.e = 1; // en obra (el día de fantasma ya pasó)
      d.terminar(r!.pos, 0);
      expect(c.pd).toBe(1);
      expect(c.hp).toBe(RUEDA_DIF.clasico);
      expect(dichos).toContain("Rodaron la puerta de piedra: la boca quedó cerrada desde adentro.");
      // En Desquiciado, quemarla no prende y lo aprenden.
      d.dif = "caotico";
      priv(d).quemar(h, { plan: PlanE.Quemar, obj: boca, t: sim.tick, g: 0 });
      expect(h.fu).toBeUndefined();
      expect(dichos.some((t) => /quisieron quemar la puerta de la boca principal, pero es de piedra: no prende\./.test(t))).toBe(true);
      expect(h.cr!.ent.find((e) => e.p === boca)?.pd).toBe(1);
    }
  }, 120_000);
});

describe("guerra, parte 6: humo y relevo en la batalla (motor)", () => {
  /** Un pasillo de una casilla de ancho: dos nuestros (el cansado adelante) y uno de ellos enfrente. */
  const pasilloBat = (grado: number) => {
    const m = new GameMap(30, 5, 1);
    for (let x = 0; x < 30; x++) for (let y = 0; y < 5; y++) m.tiles[m.idx(x, y, 0)] = y === 2 ? Tile.Open : Tile.Rock;
    m.version++;
    const b = nuevaBatalla(1, 0, Plan.Boca, m, m.idx(12, 2, 0), m.idx(12, 2, 0), m.idx(25, 2, 0), -1);
    const mo = aguanteInicial(0, 0, false, []);
    const fr = agregar(b, { lado: 0, pos: m.idx(10, 2, 0), ag: -1, la: -1, lp: -1, fz: 30, arma: 6, arm: 4, st: Est.Pelea }, -1, mo);
    const at = agregar(b, { lado: 0, pos: m.idx(9, 2, 0), ag: -1, la: -1, lp: -1, fz: 30, arma: 6, arm: 4, st: Est.Pelea }, b.es[fr], mo);
    agregar(b, { lado: 1, pos: m.idx(11, 2, 0), ag: -1, la: -1, lp: -1, fz: 30, arma: 6, arm: 4, st: Est.Pelea }, -1, mo);
    b.ali[fr] = 30;
    b.ali[at] = 100;
    if (grado >= 0) b.eGr = b.eLado.map((_, e) => (e === b.es[fr] ? [0, 0, grado, 0] : [0, 0, 0, 0])).flat();
    return { m, b, fr, at };
  };

  it("con la práctica de relevarse, el cansado del frente pasa atrás y entra el fresco; sin ella, no", () => {
    const con = pasilloBat(1);
    const x0 = con.m.xOf(con.b.pos[con.fr]);
    pasos(con.b, con.m, 5);
    expect(con.m.xOf(con.b.pos[con.fr])).toBe(x0 - 1);
    expect(con.m.xOf(con.b.pos[con.at])).toBe(x0);
    expect(con.b.rlv?.[con.b.es[con.fr]]).toBe(1);
    for (const g of [-1, 0]) {
      const sin = pasilloBat(g);
      pasos(sin.b, sin.m, 5);
      expect(sin.m.xOf(sin.b.pos[sin.fr])).toBe(x0);
      expect(sin.b.rlv).toBeUndefined();
    }
  });

  it("en un cuarto con humo se cansan más (no toman aire) y no tiran de lejos; sin humo, el pulso de siempre", () => {
    const a = pasilloBat(-1), b = pasilloBat(-1);
    a.b.ali[a.at] = 50;
    b.b.ali[b.at] = 50;
    pulso(a.b, a.m, 10, 1, "clasico");
    pulso(b.b, b.m, 10, 1, "clasico", () => true);
    expect(a.b.ali[a.at]).toBeGreaterThan(50);
    expect(b.b.ali[b.at]).toBe(50 - BAJO.humoAli);
    // Con el humo que dice que no hay humo, idéntico al de siempre.
    const c = pasilloBat(-1);
    c.b.ali[c.at] = 50;
    pulso(c.b, c.m, 10, 1, "clasico", () => false);
    expect(JSON.stringify(c.b)).toBe(JSON.stringify(a.b));
  });
});
