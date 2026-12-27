/**
 * La guerra, "Organizar en paz" (decisión en docs/decisiones.md): la milicia que se organiza en paz. Sin órdenes de
 * milicia nada cambia (ni el bloque ni la batalla); la primera orden congela lo que proponen los cabos y guarda el
 * bloque "defensa" en FORMAT 3; guardar y seguir da lo mismo que no guardar; los bloques viejos (1 y 2) cargan; la
 * práctica cuesta horas y sube el grado; y cada ajuste tiene su efecto medible en el motor.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { GameMap, Tile } from "../map";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { defensaOf, parseDefensaBlob, FaseHostil } from "../defensa";
import { eventsOf } from "../events";
import { armasOf } from "../elaboracion/armas";
import type { DificultadId } from "../../content/dificultad";
import { BATALLA, Papel, Tiro } from "../../content/batalla";
import { MILICIA, CampoMil, Espera } from "../../content/milicia";
import { Arma } from "../../content/formas";
import { Est, Plan, nuevaBatalla, agregar, pasos, pulso, esPulso, type Batalla } from "../batalla/motor";
import { aplicarMilicia, type AjusteMil } from "../batalla/escuadras";
import { aguanteInicial } from "../guerra/formula";
import { gradoDeDias } from ".";

const DAY = TICKS_PER_DAY;
const R = BATALLA;
const MO = aguanteInicial(0, 0, false, []);
const OPTS = (dif: DificultadId) => ({ events: { director: false, goals: false }, eras: false, dificultad: dif }) as Parameters<typeof registerSystems>[1];

/** El valle de las pruebas de la defensa (40 × 40, una boca con su sala). */
function valle(seed: number, dif: DificultadId = "clasico"): Sim {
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
const recargar = (sim: Sim, dif: DificultadId = "clasico"): Sim => {
  const s = loadSim(saveSim(sim));
  registerSystems(s, OPTS(dif));
  return s;
};
const bloque = (sim: Sim) => parseDefensaBlob(sim.saveHooks.get("defensa")!());
const mil = (sim: Sim, n: number, p: number, pos: number) => sim.apply({ type: "defensa", act: "mil", n, p, pos });

describe("organizar en paz: los valores de los cabos", () => {
  it("sin órdenes de milicia no hay nada: ni campo `mil`, ni FORMAT 3, ni campos nuevos en la batalla; el arma no tiene preferencia", () => {
    const sim = valle(11);
    sim.apply({ type: "defensa", act: "armar", on: true });
    const d = defensaOf(sim)!;
    // La vista propone escuadras (de los cabos) sin crear estado.
    expect(d.slow().milicia?.esc.length).toBeGreaterThan(0);
    expect(d.mil.activa).toBe(false);
    let vioBatalla = false;
    d.alChoque.push(() => {});
    const id = d.llega({ k: "clan", clan: 2 }, 1, 12, { nombre: "los Rok", razon: "Por el grano", piedra: 20, mineral: 0, borde: 0 });
    const h = d.hostiles.find((x) => x.id === id)!;
    for (let k = 0; k < 2 * DAY && h.card < 0; k++) sim.step();
    sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf("salir") });
    for (let k = 0; k < 2 * DAY && h.fase !== FaseHostil.Fuera; k++) {
      sim.step();
      const b = d.choqueVivo?.bat;
      if (b) {
        vioBatalla = true;
        expect(b.eGr).toBeUndefined();
        expect(b.ePe).toBeUndefined();
        expect(b.lzP).toBeUndefined();
      }
    }
    expect(vioBatalla).toBe(true);
    const blob = bloque(sim);
    expect(blob.f === 1 || blob.f === 2).toBe(true);
    expect(blob.mil).toBeUndefined();
    for (let a = 0; a < sim.agents.count; a++) expect(armasOf(sim)!.prefiere!(a)).toBe(-1);
  });

  it("la primera orden congela lo que proponen los cabos (con «Armar a todos», todos los adultos) y guarda FORMAT 3", () => {
    const sim = valle(12);
    sim.apply({ type: "defensa", act: "armar", on: true });
    const d = defensaOf(sim)!;
    const antes = d.mil.propuesta().map((e) => e.g.slice());
    mil(sim, 0, CampoMil.Papel, Papel.Golpe);
    expect(d.mil.activa).toBe(true);
    expect(d.mil.esc.map((e) => e.g)).toEqual(antes);
    expect(antes.flat().length).toBe(16);
    expect(d.mil.esc[0].pa).toBe(Papel.Golpe);
    const blob = bloque(sim);
    expect(blob.f).toBe(3);
    expect(blob.mil.esc[0].pa).toBe(Papel.Golpe);
    // ↺ Lo del cabo deja todo como estaba.
    mil(sim, 0, CampoMil.Cabo, -1);
    expect(d.mil.esc[0].pa).toBe(-1);
    // Pasar a alguien a casa y de vuelta.
    const p = d.mil.esc[0].g[1];
    mil(sim, -1, CampoMil.Pasa, p);
    expect(d.mil.q).toContain(p);
    expect(d.mil.seQueda(p)).toBe(true);
    mil(sim, 1, CampoMil.Pasa, p);
    expect(d.mil.esc[1].g).toContain(p);
  });

  it("los bloques viejos (FORMAT 1 y 2) cargan con la milicia sin organizar", () => {
    for (const f of [1, 2]) {
      const sim = valle(13);
      sim.apply({ type: "defensa", act: "nivel", n: 2 });
      const viejo = JSON.parse(new TextDecoder().decode(sim.saveHooks.get("defensa")!()));
      viejo.f = f;
      const buf = new TextEncoder().encode(JSON.stringify(viejo)).buffer as ArrayBuffer;
      expect(parseDefensaBlob(buf)).not.toBeNull();
      const s2 = valle(13);
      defensaOf(s2)!.restore(buf);
      expect(defensaOf(s2)!.activo).toBe(true);
      expect(defensaOf(s2)!.mil.activa).toBe(false);
      expect(defensaOf(s2)!.nivel).toBe("muchos");
    }
  });
});

describe("organizar en paz: la práctica", () => {
  it("cuesta horas (descansan practicando) y sube el grado con los días; lo que no se practica se olvida", () => {
    const sim = valle(14);
    sim.apply({ type: "defensa", act: "armar", on: true });
    const d = defensaOf(sim)!;
    mil(sim, 0, CampoMil.Practica, 0);
    expect(d.slow().milicia!.costo).toMatch(/horas de trabajo/);
    const dichos: string[] = [];
    const say = sim.say.bind(sim);
    sim.say = (t: string) => (dichos.push(t), say(t));
    const e = d.mil.esc[0];
    e.d[2] = 3; // algo de relevo de antes: se olvida
    const ev = eventsOf(sim)!.ctx;
    let practicando = 0;
    for (let k = 0; k < 12 * DAY; k++) {
      sim.step();
      if (k % (DAY / 2) === 0) for (const p of e.g) if (ev.resting(p)?.includes("Practica")) practicando++;
    }
    expect(practicando).toBeGreaterThan(0);
    expect(e.d[0]).toBeGreaterThanOrEqual(MILICIA.gradoDias[0]);
    expect(gradoDeDias(e.d[0])).toBeGreaterThanOrEqual(1);
    expect(e.d[2]).toBeLessThan(3);
    expect(dichos.some((t) => /ya practica cerrar la fila/.test(t))).toBe(true);
  });

  it("guardar y seguir (con práctica, de puesto y una hueste a la vista) da el mismo stateHash que no guardar", () => {
    const run = (cortar: boolean) => {
      let sim = valle(15);
      sim.apply({ type: "defensa", act: "armar", on: true });
      mil(sim, 0, CampoMil.Practica, 1);
      mil(sim, 0, CampoMil.Espera, Espera.Puesto);
      mil(sim, 1, CampoMil.Espera, Espera.Ronda);
      mil(sim, 1, CampoMil.Papel, Papel.Cuidadores);
      mil(sim, 0, CampoMil.Ninos, 1);
      for (let k = 0; k < 3 * DAY; k++) sim.step();
      defensaOf(sim)!.llega({ k: "clan", clan: 2 }, 1, 12, { nombre: "los Rok", razon: "Por el grano", piedra: 20, mineral: 0, borde: 0 });
      for (let k = 0; k < DAY / 2; k++) sim.step();
      if (cortar) sim = recargar(sim);
      for (let k = 0; k < DAY; k++) sim.step();
      return stateHash(sim);
    };
    expect(run(true)).toBe(run(false));
  });

  it("de puesto: con la hueste a la vista esperan reclutados al pie de la boca; al irse, vuelven a lo suyo", () => {
    const sim = valle(16);
    sim.apply({ type: "defensa", act: "armar", on: true });
    const d = defensaOf(sim)!;
    mil(sim, 0, CampoMil.Espera, Espera.Puesto);
    d.llega({ k: "clan", clan: 2 }, 1, 12, { nombre: "los Rok", razon: "Por el grano", piedra: 20, mineral: 0, borde: 0 });
    for (let k = 0; k < DAY / 3; k++) sim.step();
    expect(d.mil.dr.length).toBeGreaterThan(0);
    for (const a of d.mil.dr) expect(sim.agents.nameId[a] >= 0 && d.mil.esc[0].g.includes(sim.agents.nameId[a])).toBe(true);
    d.hostiles = [];
    for (let k = 0; k < DAY / 6; k++) sim.step();
    expect(d.mil.dr.length).toBe(0);
  });
});

describe("organizar en paz: la batalla", () => {
  it("las escuadras de la milicia son las de la batalla, con su papel, su práctica y sus lazos", () => {
    const sim = valle(17);
    sim.apply({ type: "defensa", act: "armar", on: true });
    const d = defensaOf(sim)!;
    mil(sim, 1, CampoMil.Papel, Papel.Golpe);
    mil(sim, 1, CampoMil.Sigue, 1);
    mil(sim, 0, CampoMil.Practica, 0);
    d.mil.esc[0].d[0] = 40;
    const g0 = d.mil.esc[0].g.slice();
    let b: Batalla | undefined;
    const id = d.llega({ k: "clan", clan: 2 }, 1, 12, { nombre: "los Rok", razon: "Por el grano", piedra: 20, mineral: 0, borde: 0 });
    const h = d.hostiles.find((x) => x.id === id)!;
    for (let k = 0; k < 2 * DAY && h.card < 0; k++) sim.step();
    sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf("salir") });
    for (let k = 0; k < 2 * DAY && !b; k++) {
      sim.step();
      b = d.choqueVivo?.bat;
    }
    expect(b).toBeDefined();
    const es0 = b!.es[b!.lp.indexOf(g0[0])];
    for (const p of g0) if (b!.lp.includes(p)) expect(b!.es[b!.lp.indexOf(p)]).toBe(es0);
    expect(b!.eGr![es0 * 4]).toBe(3);
    const es1 = b!.es[b!.lp.indexOf(d.mil.esc[1].g[0])];
    expect(b!.ePa![es1]).toBe(Papel.Golpe);
    expect(b!.ePe![es1]).toBe(1);
  });

  it("las armas se toman por el papel: lanzas, honda y maza según la escuadra (si hay en el estante)", () => {
    const sim = valle(18);
    const ar = armasOf(sim)!;
    sim.apply({ type: "defensa", act: "armar", on: true });
    const d = defensaOf(sim)!;
    mil(sim, 0, CampoMil.Papel, Papel.Lanzas);
    mil(sim, 1, CampoMil.Papel, Papel.Golpe);
    const a0 = sim.agents.nameId.indexOf(d.mil.esc[0].g[0]);
    const a1 = sim.agents.nameId.indexOf(d.mil.esc[1].g[0]);
    expect(ar.prefiere!(a0)).toBe(Arma.LanzaGuerra);
    expect(ar.prefiere!(a1)).toBe(Arma.Maza);
    // El estante pide lo que prefieren (si se sabe hacer: sin el saber, lo de siempre).
    const p = ar.pide();
    expect(p.length).toBeGreaterThan(0);
  });
});

describe("organizar en paz: el motor", () => {
  const campo = (plan = Plan.Campo, puerta = -1): { m: GameMap; b: Batalla } => {
    const m = new GameMap(32, 32, 1);
    const b = nuevaBatalla(7, 0, plan, m, m.idx(16, 16, 0), m.idx(16, 16, 0), m.idx(30, 16, 0), puerta);
    return { m, b };
  };
  const escuadra = (b: Batalla, m: GameMap, lado: 0 | 1, pts: [number, number][], fz = 40, lp = -1): { e: number; us: number[] } => {
    let e = -1;
    const us: number[] = [];
    pts.forEach(([x, y]) => {
      const u = agregar(b, { lado, pos: m.idx(x, y, 0), ag: -1, la: -1, lp, fz, arma: 6, arm: 2, st: Est.Pelea, ti: Tiro.Mano }, e, MO);
      e = b.es[u];
      us.push(u);
    });
    return { e, us };
  };
  const aj = (o: Partial<AjusteMil> = {}): AjusteMil => ({ pa: -1, fo: -1, mo: -1, vu: -1, si: -1, g: [0, 0, 0, 0], ...o });
  const pulsoEn = (b: Batalla, k: number) => b.t0 + k * R.pulso;

  it("cerrar la fila practicada: la fila cerrada recibe menos golpes", () => {
    const recibidos = (grado: number) => {
      let n = 0;
      for (let s = 0; s < 150; s++) {
        const { m, b } = campo();
        const nos = escuadra(b, m, 0, [[10, 9], [10, 10], [10, 11]]);
        escuadra(b, m, 1, [[11, 10]], 400);
        b.eFo![nos.e] = 1;
        aplicarMilicia(b, [aj({ fo: 1, g: [grado, 0, 0, 0] })]);
        n += pulso(b, m, pulsoEn(b, 1), s, "clasico").golpes.filter((g) => g.v === nos.us[1]).length;
      }
      return n;
    };
    expect(recibidos(3)).toBeLessThan(recibidos(0));
  });

  it("cuidadores en pie: cada caído nuestro duele menos al ánimo", () => {
    const perdido = (cuidan: boolean) => {
      let n = 0;
      for (let s = 0; s < 60; s++) {
        const { m, b } = campo();
        const nos = escuadra(b, m, 0, [[10, 10]]);
        escuadra(b, m, 0, [[2, 2]]);
        escuadra(b, m, 1, [[11, 10], [11, 9], [11, 11]], 900);
        aplicarMilicia(b, [null, aj({ pa: cuidan ? Papel.Cuidadores : Papel.Escudos })]);
        const antes = b.eMo[nos.e];
        pulso(b, m, pulsoEn(b, 1), s, "clasico");
        n += antes - b.eMo[nos.e];
      }
      return n;
    };
    expect(perdido(false)).toBeGreaterThan(0);
    expect(perdido(true)).toBeLessThan(perdido(false));
  });

  it("zapadores junto a la puerta: la golpean pero aguanta más", () => {
    const danio = (zapa: boolean) => {
      let n = 0;
      for (let s = 0; s < 20; s++) {
        const m = new GameMap(32, 32, 1);
        const puerta = m.idx(16, 16, 0);
        const b = nuevaBatalla(7, 0, Plan.Puerta, m, puerta, puerta, m.idx(30, 16, 0), puerta);
        escuadra(b, m, 0, [[15, 16], [15, 15]], 200);
        escuadra(b, m, 1, [[18, 16], [18, 15], [18, 17]], 300);
        aplicarMilicia(b, [aj({ pa: zapa ? Papel.Zapadores : Papel.Escudos })]);
        for (let k = 1; k <= 10; k++) n += pulso(b, m, pulsoEn(b, k), s * 100 + k, "clasico").puerta;
      }
      return n;
    };
    expect(danio(false)).toBeGreaterThan(0);
    expect(danio(true)).toBeLessThan(danio(false));
  });

  it("quién va con quién: los lazos suben el ánimo al empezar y, si cae uno, les duele a los suyos", () => {
    const { m, b } = campo();
    const nos = escuadra(b, m, 0, [[10, 10], [10, 11], [10, 12]]);
    const mo = b.eMo[nos.e];
    aplicarMilicia(b, [aj()], [nos.us[0], nos.us[1], nos.us[0], nos.us[2]]);
    expect(b.eMo[nos.e]).toBe(mo + 2 * MILICIA.lazoSosten);
    expect(b.lzP).toEqual([nos.us[0], nos.us[1], nos.us[0], nos.us[2]]);
    // Cae el del medio de los lazos: la escuadra pierde lo de siempre más un lazo por cada uno de los suyos.
    let conLazo = 0, sinLazo = 0;
    for (let s = 0; s < 200 && (!conLazo || !sinLazo); s++) {
      for (const lz of [true, false]) {
        const c = campo();
        const q = escuadra(c.b, c.m, 0, [[10, 10], [10, 11], [10, 12]]);
        escuadra(c.b, c.m, 1, [[11, 10], [9, 10], [10, 9]], 900);
        aplicarMilicia(c.b, [aj()], lz ? [q.us[0], q.us[1], q.us[0], q.us[2]] : []);
        const antes = c.b.eMo[q.e];
        const r = pulso(c.b, c.m, pulsoEn(c.b, 1), s, "clasico");
        if (c.b.st[q.us[0]] !== Est.Caido || c.b.st[q.us[1]] === Est.Caido || c.b.st[q.us[2]] === Est.Caido) continue;
        const golpes = r.golpes.filter((g) => c.b.es[g.v] === q.e).length;
        if (golpes !== 1) continue;
        if (lz) conLazo = antes - c.b.eMo[q.e];
        else sinLazo = antes - c.b.eMo[q.e];
      }
    }
    expect(conLazo).toBeGreaterThan(0);
    expect(sinLazo).toBeGreaterThan(0);
    expect(conLazo - sinLazo).toBe(2 * MILICIA.lazoDuele);
  });

  it("persiguen: la escuadra que persigue va tras el que huye; la que no, se queda", () => {
    const avanza = (persigue: boolean) => {
      const { m, b } = campo();
      const nos = escuadra(b, m, 0, [[8, 16]]);
      const ellos = escuadra(b, m, 1, [[20, 16]]);
      b.st[ellos.us[0]] = Est.Huye;
      aplicarMilicia(b, [aj({ si: persigue ? 1 : 0, mo: 1 })]);
      const x0 = m.xOf(b.pos[nos.us[0]]);
      for (let t = 1; t <= 40; t++) pasos(b, m, t);
      return m.xOf(b.pos[nos.us[0]]) - x0;
    };
    expect(avanza(true)).toBeGreaterThan(avanza(false));
  });

  it("andar callados: la sorpresa asusta más; tirar juntos: la honda pega más", () => {
    const susto = (g: number) => {
      const { m, b } = campo();
      const nos = escuadra(b, m, 0, [[10, 10]], 400);
      const ellos = escuadra(b, m, 1, [[11, 10]]);
      aplicarMilicia(b, [aj({ g: [0, 0, 0, g] })]);
      b.eOc![nos.e] = 1;
      const antes = b.eMo[ellos.e];
      for (let k = 1; k < 6 && b.eOc![nos.e]; k++) pulso(b, m, pulsoEn(b, k), k, "clasico");
      return antes - b.eMo[ellos.e];
    };
    expect(susto(3)).toBeGreaterThan(susto(0));
    const tiros = (g: number) => {
      let n = 0;
      for (let s = 0; s < 200; s++) {
        const { m, b } = campo();
        let e = -1;
        const u = agregar(b, { lado: 0, pos: m.idx(4, 10, 0), ag: -1, la: -1, lp: -1, fz: 200, arma: 6, arm: 2, st: Est.Pelea, ti: Tiro.Honda }, e, MO);
        e = b.es[u];
        escuadra(b, m, 1, [[4 + R.hondaAlcance, 10]]);
        aplicarMilicia(b, [aj({ g: [0, g, 0, 0] })]);
        for (const k of [1, 2]) if (esPulso(b, pulsoEn(b, k))) n += pulso(b, m, pulsoEn(b, k), s, "clasico").golpes.filter((x) => x.u === u).length;
      }
      return n;
    };
    expect(tiros(3)).toBeGreaterThan(tiros(0));
  });
});
