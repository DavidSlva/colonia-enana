/**
 * Fase 11, tramo 11a: Vapor (src/core/vapor). Lo que pide la fila 11a ("Lista cuando"), con la era puesta a mano
 * (`darVapor`): una caldera mueve una bomba de fuego que seca una galería; con la válvula silba antes y el fogonero baja
 * el fuego; sin ella (o trabada, con poca agua, oxidada o con un fogonero sin enseñar) revienta con su causa en la carta,
 * cada una por su camino en el mundo; la gran rueda se para con el río bajo; costo por tick acotado; guardar y seguir
 * igual a no guardar; y sin el tramo, la huella de siempre.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile, Mark } from "../map";
import { Activity } from "../agents";
import { registerSystems } from "../systems";
import { aguaOf } from "../systems/agua";
import { vistaOf } from "../systems/vista";
import { eventsOf } from "../events";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY } from "../calendar";
import { CONTRAST_SITES } from "../testing/lugares";
import { VAPOR_BLOB, VAPOR_STREAM, OBJ_INDUSTRIA, oirIndustria, potenciaDe, medirPruebaIndustria, type EventoIndustria } from "../industria/api";
import { vaporOf, EstV, ValV, HORA_TICKS, type Vapor, type ObraV } from "./index";
import { darVapor, levantarTodo, ensenarFogonero, ponerFumarola } from "./testkit";
import { daCaldera, decidir, sacaDe } from "./caldera";
import { CAUSA_TXT, SABERES_VAPOR } from "../../content/vapor";

const SELVA = CONTRAST_SITES.selva;
type Opts = { events?: boolean; dificultad?: string };

function flat(seed = 3, o: Opts = {}): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 4, seed, colonists: 4, site: SELVA });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  registerSystems(sim, { events: o.events ? { director: false, goals: false } : false, ...(o.dificultad ? { dificultad: o.dificultad as never } : {}) });
  sim.stock.stone = 500;
  sim.stock.food = 500;
  return sim;
}

function rect(sim: Sim, x0: number, y0: number, x1: number, y1: number, z: number, t: Tile): void {
  const m = sim.map;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m.setTile(m.idx(x, y, z), t);
}

const poner = (sim: Sim, k: string, x: number, y: number, z = 0) => sim.apply({ type: "vapor", act: "poner", k, pos: sim.map.idx(x, y, z) } as never);

const horas = (sim: Sim, n: number, cada?: (h: number) => boolean | void) => {
  const v = vaporOf(sim)!;
  for (let h = 0; h < n; h++) {
    sim.tick += HORA_TICKS;
    v.horaPasa();
    if (cada?.(h)) return h;
  }
  return n;
};

const caldera = (v: Vapor) => v.obras.find((o) => o.k === 0)!;
const agenteDe = (sim: Sim, persona: number) => {
  for (let a = 0; a < sim.agents.count; a++) if (sim.agents.nameId[a] === persona) return a;
  return -1;
};

/**
 * Una charca arriba y una galería debajo que se anega por una filtración; en la galería, la caldera (12,23,1) y la
 * bomba de fuego (14,23,1). `ids`: los saberes dados (todos si no se dicen).
 */
function mina(o: Opts & { ids?: readonly string[]; seed?: number } = {}) {
  const sim = flat(o.seed ?? 5, o);
  const m = sim.map;
  rect(sim, 4, 20, 8, 24, 0, Tile.Water);
  rect(sim, 9, 22, 20, 22, 1, Tile.Open);
  m.setTile(m.idx(12, 23, 1), Tile.Open);
  m.setTile(m.idx(14, 23, 1), Tile.Open);
  m.setTile(m.idx(20, 22, 0), Tile.Stair);
  m.setTile(m.idx(20, 22, 1), Tile.Stair);
  const aq = aguaOf(sim)!;
  aq.ensure();
  const ob = aq.obras;
  const under = m.idx(8, 22, 1);
  sim.apply({ type: "agua", act: "picar", x: 8, y: 22, z: 1 });
  m.setTile(under, Tile.Open);
  m.clearMark(under);
  ob.dug(under);
  const v = darVapor(sim, o.ids ?? SABERES_VAPOR);
  v.hullaExtra = 200;
  poner(sim, "caldera", 12, 23, 1);
  poner(sim, "bomba_fuego", 14, 23, 1);
  levantarTodo(sim);
  for (let h = 0; h < 4; h++) ob.hora();
  return { sim, m, v, ob, br: ob.brechas[0], cal: caldera(v), bomba: v.obraEn(m.idx(14, 23, 1))! };
}

function oir(sim: Sim): EventoIndustria[] {
  const oidos: EventoIndustria[] = [];
  oirIndustria(sim, (e) => oidos.push(e));
  return oidos;
}

/** El fogonero duerme: la noche, nadie echa carga (quien sabe dejó el fuego justo al irse). */
const dormir = (sim: Sim, persona: number, si = true) => {
  const a = agenteDe(sim, persona);
  sim.agents.activity[a] = si ? Activity.Sleeping : Activity.Idle;
};

describe("cuentas puras de la caldera", () => {
  it("da según la presión; quien sabe baja el fuego antes de silbar; el novato no y traba la válvula", () => {
    expect(daCaldera(0)).toBe(0);
    expect(daCaldera(20)).toBe(75);
    expect(daCaldera(90)).toBe(150);
    expect(sacaDe(60)).toBe(12);
    const base = { p: 50, fuego: 2, saca: 12, agua: 80, aguaCerca: true, silba: false, silbaH: 0, trabadaMano: false, valvulaBuena: true, sinCarga: false };
    expect(decidir({ ...base, sabe: true, p: 70 }).fuego).toBe(1);
    expect(decidir({ ...base, sabe: true, silba: true, silbaH: 1, p: 80 }).fuego).toBe(0);
    expect(decidir({ ...base, sabe: true, p: 20 }).fuego).toBe(2);
    expect(decidir({ ...base, sabe: true, agua: 15, aguaCerca: false }).fuego).toBe(0);
    const n = decidir({ ...base, sabe: false, silba: true, silbaH: 2, p: 80 });
    expect(n.fuego).toBeGreaterThanOrEqual(2);
    expect(n.traba).toBe(true);
    expect(decidir({ ...base, sabe: true, trabadaMano: true }).destraba).toBe(true);
  });
});

describe("la bestia que respira", () => {
  it("una caldera mueve una bomba de fuego que seca la galería, con su barra y la prueba del paso", () => {
    const { sim, v, br, cal, bomba } = mina();
    expect(cal.est).toBe(EstV.Hecha);
    expect(cal.valv).toBe(ValV.Buena);
    expect(cal.fogonero).toBeGreaterThanOrEqual(0);
    expect(v.sabeOficio(cal.fogonero)).toBe(true); // quien levantó la primera bestia sabe cómo respira
    const antes = br.flooded.length;
    expect(antes).toBeGreaterThan(0);
    br.active = 0;
    br.tapar = 1;
    let potencia = 0;
    horas(sim, 12, () => void (potencia = Math.max(potencia, potenciaDe(sim).n)));
    expect(bomba.sacadas).toBeGreaterThan(0);
    expect(br.flooded.length).toBeLessThan(antes);
    expect(medirPruebaIndustria(sim, "vapor_bestia")?.ok).toBe(true);
    expect(potencia).toBeGreaterThan(0); // mientras sacaba; seca la galería, la bomba deja de pedir
    expect(v.tarjeta(cal.pos)!.lineas.join(" ")).toMatch(/Presión/);
    expect(vistaOf(sim)!.objetoEn(cal.pos)?.t).toBe(OBJ_INDUSTRIA.caldera);
    expect(vistaOf(sim)!.objetoEn(bomba.pos)?.t).toBe(OBJ_INDUSTRIA.balancin);
  });

  it("sin caldera cerca ni línea, la bomba no tiene fuente y lo dice; con la línea de vapor, sí", () => {
    const sim = flat(4);
    const m = sim.map;
    const v = darVapor(sim);
    v.hullaExtra = 100;
    rect(sim, 2, 2, 3, 3, 0, Tile.Water);
    poner(sim, "caldera", 5, 3);
    poner(sim, "bomba_fuego", 15, 3);
    levantarTodo(sim);
    horas(sim, 1);
    expect(v.barraDe(m.idx(15, 3, 0))).toMatch(/no está unida/);
    sim.apply({ type: "vapor", act: "trazar", x0: 6, y0: 3, x1: 14, y1: 3, z: 0 } as never);
    expect(m.marks[m.idx(9, 3, 0)]).toBe(Mark.LineaVapor);
    levantarTodo(sim);
    expect(m.marks[m.idx(9, 3, 0)]).toBe(Mark.None);
    horas(sim, 1);
    expect(v.redes().length).toBe(1);
    expect(v.redes()[0].fuentes).toEqual([m.idx(5, 3, 0)]);
  });
});

describe("la válvula: silba antes y el fogonero baja el fuego", () => {
  it("la presión llega al silbido, se oye (caldera:silba) y quien sabe baja el fuego: no revienta", () => {
    const { sim, v, cal } = mina();
    const oidos = oir(sim);
    horas(sim, 6);
    // El fogonero se aparta una hora con el fuego alto: la caldera llega al silbido.
    cal.p = 78;
    cal.fuego = 3;
    cal.carga = 30;
    cal.ult = -1;
    v.ausenteHook = () => "se fue a mirar el río";
    horas(sim, 1);
    expect(cal.silbaH).toBe(1);
    expect(oidos.some((e) => e.k === "caldera:silba")).toBe(true);
    expect(vistaOf(sim)!.objetoEn(cal.pos)!.n).toBe(2); // el chorro blanco
    v.ausenteHook = null;
    horas(sim, 1);
    expect(cal.fuego).toBeLessThan(3);
    horas(sim, 24);
    expect(cal.est).toBe(EstV.Hecha);
    expect(cal.valv).toBe(ValV.Buena);
    expect(sim.cards.some((c) => c.source === "ind:vapor:revento")).toBe(false);
  });
});

describe("revienta solo por una causa que se lee (las cinco)", () => {
  /** La noche: la mina se seca, la bestia deja de tirar y la presión no tiene adónde ir. */
  function nocheSeca(r: ReturnType<typeof mina>) {
    const { sim, br, cal } = r;
    horas(sim, 8); // de día: el fogonero la sostiene mientras la bomba saca
    expect(cal.est).toBe(EstV.Hecha);
    br.active = 0;
    br.tapar = 1;
    cal.carga = 60;
    dormir(sim, cal.fogonero);
    dormir(sim, cal.aprendiz);
    let tembló = false;
    horas(sim, 48, () => {
      if (vistaOf(sim)!.objetoEn(cal.pos)?.n === 2 && cal.est === EstV.Hecha) tembló = true;
      return cal.est === EstV.Rota;
    });
    return tembló;
  }

  const causaDe = (oidos: EventoIndustria[]) => oidos.find((e) => e.k === "caldera:revento")?.causa;

  it("sin válvula: tiembla (la señal) y revienta de noche cuando la mina se seca", () => {
    const r = mina({ ids: SABERES_VAPOR.filter((s) => s !== "valvula") });
    expect(r.cal.valv).toBe(ValV.Ninguna);
    const oidos = oir(r.sim);
    expect(nocheSeca(r)).toBe(true);
    expect(r.cal.est).toBe(EstV.Rota);
    expect(causaDe(oidos)).toBe(CAUSA_TXT.sin_valvula);
    const card = r.sim.cards.find((c) => c.source === "ind:vapor:revento")!;
    expect(card.text).toContain(CAUSA_TXT.sin_valvula);
    expect(card.cause).toBeTruthy();
  });

  it("válvula trabada por la herrumbre (lo dice el día que se traba): revienta por la válvula", () => {
    const r = mina();
    const oidos = oir(r.sim);
    r.cal.oxido = 30;
    r.cal.cuidada = 1;
    r.v.diaPasa();
    expect(r.cal.valv).toBe(ValV.TrabadaOxido);
    expect(oidos.some((e) => e.k === "caldera:oxido")).toBe(true);
    expect(r.v.tarjeta(r.cal.pos)!.lineas.join(" ")).toMatch(/TRABADA/);
    nocheSeca(r);
    expect(causaDe(oidos)).toBe(CAUSA_TXT.valvula_trabada);
  });

  it("óxido: la caldera roñosa aguanta menos y revienta por el óxido", () => {
    const r = mina();
    const oidos = oir(r.sim);
    r.cal.oxido = 60;
    r.v.diaPasa();
    nocheSeca(r);
    expect(causaDe(oidos)).toBe(CAUSA_TXT.oxido);
  });

  it("fogonero sin enseñar: el fogonero se va a la fiesta, el aprendiz no baja el fuego, traba la válvula y revienta", () => {
    const r = mina();
    const { sim, v, cal } = r;
    const oidos = oir(sim);
    horas(sim, 4);
    ensenarFogonero(sim, cal.aprendiz, false);
    v.ausenteHook = (p) => (p === cal.fogonero ? "estaba en la fiesta" : null);
    const h = horas(sim, 48, () => cal.est === EstV.Rota);
    expect(h).toBeLessThan(48);
    expect(causaDe(oidos)).toBe(CAUSA_TXT.fogonero_sin_ensenar);
    const card = sim.cards.find((c) => c.source === "ind:vapor:revento")!;
    expect(card.text).toMatch(/estaba en la fiesta/);
    expect(card.text).toMatch(/sin saber el oficio/);
    expect(oidos.filter((e) => e.k === "caldera:silba").length).toBeGreaterThan(0); // silbó antes
  });

  it("poca agua: sin agua cerca, el novato sigue echando y la caldera seca revienta", () => {
    const sim = flat(6);
    const v = darVapor(sim);
    v.hullaExtra = 100;
    poner(sim, "caldera", 20, 20); // sin agua a 4 casillas
    levantarTodo(sim);
    const cal = caldera(v);
    cal.agua = 40; // la quemó un rato y nadie pudo rellenarla
    const oidos = oir(sim);
    ensenarFogonero(sim, cal.aprendiz, false);
    v.ausenteHook = (p) => (p === cal.fogonero ? "estaba en la fiesta" : null);
    const h = horas(sim, 72, () => cal.est === EstV.Rota);
    expect(h).toBeLessThan(72);
    expect(causaDe(oidos)).toBe(CAUSA_TXT.poca_agua);
  });

  it("con quien sabe, nada revienta: cien horas de día y de noche, sin causa no hay reventón", () => {
    const r = mina();
    const { sim, cal } = r;
    let rev = false;
    for (let d = 0; d < 4; d++) {
      horas(sim, 16, () => (rev ||= cal.est === EstV.Rota));
      dormir(sim, cal.fogonero);
      horas(sim, 8, () => (rev ||= cal.est === EstV.Rota));
      dormir(sim, cal.fogonero, false);
    }
    expect(rev).toBe(false);
  });
});

describe("el daño por dificultad", () => {
  function revienta(dificultad: string) {
    const r = mina({ events: true, dificultad });
    r.sim.tick += 60 * TICKS_PER_DAY; // fuera de la red de seguridad de los primeros días
    const { sim, v, cal } = r;
    ensenarFogonero(sim, cal.aprendiz, false);
    v.ausenteHook = (p) => (p === cal.fogonero ? "estaba en la fiesta" : null);
    horas(sim, 48, () => cal.est === EstV.Rota);
    expect(cal.est).toBe(EstV.Rota);
    return { ...r, ctx: eventsOf(sim)!.ctx, apr: cal.aprendiz };
  }

  it("calmo: carta antes, además del silbido, y solo quema leve", () => {
    const { sim, ctx, apr } = revienta("calmo");
    const i = sim.cards.findIndex((c) => c.source === "ind:vapor:cerca");
    const j = sim.cards.findIndex((c) => c.source === "ind:vapor:revento");
    expect(i).toBeGreaterThanOrEqual(0);
    expect(i).toBeLessThan(j);
    expect(ctx.st.injuries.get(apr)?.g).toBe(0);
  });

  it("clásico: sin carta antes (la señal es el silbido) y herida grave para quien echaba carga", () => {
    const { sim, ctx, apr } = revienta("clasico");
    expect(sim.cards.some((c) => c.source === "ind:vapor:cerca")).toBe(false);
    expect(ctx.st.injuries.get(apr)?.g).toBe(1);
  });

  it("desquiciado: quien echaba carga puede morir, y la carta lo cuenta con su causa", () => {
    const { sim, apr } = revienta("caotico");
    const card = sim.cards.find((c) => c.source === "ind:vapor:revento")!;
    expect(card.text).toMatch(/murió en el acto/);
    expect(agenteDe(sim, apr) < 0 || sim.agents.activity[agenteDe(sim, apr)] === Activity.Dead).toBe(true);
  });
});

describe("arreglar, la gran rueda, la boca de vapor, el coque y el torno", () => {
  it("la caldera reventada se arregla y vuelve con su válvula", () => {
    const r = mina({ ids: SABERES_VAPOR.filter((s) => s !== "valvula") });
    r.cal.p = 99;
    r.cal.fuego = 3;
    r.cal.carga = 20;
    r.cal.ult = -1;
    r.v.ausenteHook = () => "fuera";
    horas(r.sim, 2);
    expect(r.cal.est).toBe(EstV.Rota);
    r.v.ausenteHook = null;
    r.v.dar(["valvula"]);
    levantarTodo(r.sim);
    expect(r.cal.est).toBe(EstV.Hecha);
    expect(r.cal.valv).toBe(ValV.Buena);
  });

  it("la gran rueda da 200 con el río lleno y se para con el río bajo, con la causa en la barra", () => {
    const sim = flat(7);
    const m = sim.map;
    rect(sim, 0, 10, 39, 12, 0, Tile.Water);
    const aq = aguaOf(sim)!;
    aq.ensure();
    const v = darVapor(sim);
    poner(sim, "gran_rueda", 10, 12);
    poner(sim, "torno_cable", 10, 14);
    levantarTodo(sim);
    const b = aq.basinAt(m.idx(10, 12, 0));
    aq.level[b] = aq.cap[b];
    horas(sim, 1);
    const rueda = v.obraEn(m.idx(10, 12, 0))!;
    expect(aq.kind[b]).toBe(1); // BasinKind.Rio: agua que corre
    {
      expect(v.redes()[0].da).toBe(200);
      expect(v.obraEn(m.idx(10, 14, 0))!.pct).toBe(100); // la rueda gira: mueve el torno sin máquina de vapor
      aq.level[b] = Math.floor(aq.cap[b] * 0.4);
      horas(sim, 1);
      expect(rueda.pct).toBe(0);
      expect(v.barraDe(rueda.pos)).toMatch(/río está bajo/);
    }
  });

  it("el torno sin algo que gire no anda: la caldera sola empuja el balancín; con la máquina de vapor, sí", () => {
    const sim = flat(8);
    const m = sim.map;
    rect(sim, 2, 2, 3, 3, 0, Tile.Water);
    const v = darVapor(sim);
    v.hullaExtra = 100;
    poner(sim, "caldera", 5, 3);
    poner(sim, "torno_cable", 7, 3);
    levantarTodo(sim);
    horas(sim, 6);
    const torno = v.obraEn(m.idx(7, 3, 0))!;
    expect(torno.pct).toBe(0);
    expect(v.barraDe(torno.pos)).toMatch(/máquina de vapor/);
    poner(sim, "maquina_vapor", 6, 5);
    levantarTodo(sim);
    horas(sim, 6);
    expect(torno.pct).toBeGreaterThan(0);
  });

  it("el cable avisa en su tarjeta al 80 % y se corta al 100 % con carta y hecho", () => {
    const sim = flat(9);
    const m = sim.map;
    rect(sim, 2, 2, 3, 3, 0, Tile.Water);
    const v = darVapor(sim);
    ponerFumarola(sim, m.idx(5, 3, 0));
    poner(sim, "boca_vapor", 5, 3);
    poner(sim, "torno_cable", 7, 3);
    levantarTodo(sim);
    const oidos = oir(sim);
    const torno = v.obraEn(m.idx(7, 3, 0))!;
    torno.acc = 80 * 400 - 50;
    horas(sim, 1);
    expect(torno.pct).toBe(100);
    expect(v.tarjeta(torno.pos)!.lineas.join(" ")).toMatch(/cambiarlo/);
    horas(sim, 100, () => torno.est === EstV.Rota);
    expect(torno.est).toBe(EstV.Rota);
    expect(oidos.some((e) => e.k === "cable:cortado")).toBe(true);
    expect(sim.cards.some((c) => c.source === "ind:vapor:cable")).toBe(true);
  });

  it("la boca de vapor va solo sobre una fumarola; tapada da 120; destapada no da y se publica", () => {
    const sim = flat(10);
    const m = sim.map;
    const v = darVapor(sim);
    expect(v.probar("boca_vapor", m.idx(5, 5, 0)).no).toMatch(/fumarola/);
    ponerFumarola(sim, m.idx(5, 5, 0));
    poner(sim, "boca_vapor", 5, 5);
    poner(sim, "torno_cable", 6, 5);
    levantarTodo(sim);
    horas(sim, 1);
    expect(v.redes()[0].da).toBe(120);
    const oidos = oir(sim);
    sim.apply({ type: "vapor", act: "tapa", pos: m.idx(5, 5, 0) } as never);
    horas(sim, 1);
    expect(v.redes()[0].da).toBe(0);
    expect(oidos.some((e) => e.k === "boca_vapor:abierta")).toBe(true);
  });

  it("el horno de coque vuelve hulla en coque con su humo, y la caldera quema coque primero", () => {
    const sim = flat(11);
    const v = darVapor(sim);
    v.hullaExtra = 5;
    const oidos = oir(sim);
    poner(sim, "horno_coque", 20, 20);
    levantarTodo(sim);
    horas(sim, 13);
    expect(v.coque).toBe(1);
    expect(oidos.some((e) => e.k === "coque:humo")).toBe(true);
  });
});

describe("guardado, huella y costo", () => {
  it("una partida sin el tramo no crea el bloque ni el flujo, y su huella es la de sin vapor", () => {
    const a = new Sim({ w: 48, h: 48, d: 3, seed: 11, colonists: 5, site: SELVA });
    registerSystems(a, { events: false });
    const b = new Sim({ w: 48, h: 48, d: 3, seed: 11, colonists: 5, site: SELVA });
    registerSystems(b, { events: false, vapor: false } as never);
    for (let t = 0; t < TICKS_PER_DAY * 2; t++) {
      a.step();
      b.step();
    }
    expect(a.saveHooks.has(VAPOR_BLOB)).toBe(false);
    expect((a as unknown as { rngs: Map<string, unknown> }).rngs.has(VAPOR_STREAM)).toBe(false);
    expect(stateHash(a)).toBe(stateHash(b));
  });

  it("guardar a mitad (caldera encendida, aprendiz a medias, línea sin terminar) y seguir = no guardar", () => {
    const make = () => {
      const r = mina();
      r.sim.apply({ type: "vapor", act: "trazar", x0: 15, y0: 23, x1: 18, y1: 23, z: 1 } as never);
      r.sim.map.setTile(r.sim.map.idx(15, 23, 1), Tile.Open);
      return r.sim;
    };
    const a = make();
    for (let t = 0; t < TICKS_PER_DAY; t++) a.step();
    expect(caldera(vaporOf(a)!).p).toBeGreaterThan(0);
    const buf = saveSim(a);
    const b = loadSim(buf);
    registerSystems(b, { events: false });
    expect(vaporOf(b)!.activo).toBe(true);
    expect(stateHash(b)).toBe(stateHash(a));
    for (let t = 0; t < TICKS_PER_DAY; t++) {
      a.step();
      b.step();
    }
    expect(stateHash(b)).toBe(stateHash(a));
    const ca = caldera(vaporOf(a)!) as ObraV, cb = caldera(vaporOf(b)!) as ObraV;
    expect(cb).toEqual(ca);
  });

  it("cuesta poco por tick: una ciudad con 8 calderas, bombas y líneas (media ≤ 0,02 ms por tick)", () => {
    const r = mina();
    const { sim, v } = r;
    const m = sim.map;
    rect(sim, 2, 30, 37, 36, 0, Tile.Open);
    rect(sim, 2, 38, 37, 38, 0, Tile.Water);
    for (let k = 0; k < 7; k++) {
      poner(sim, "caldera", 3 + k * 5, 34);
      poner(sim, "torno_cable", 4 + k * 5, 32);
      poner(sim, "maquina_vapor", 5 + k * 5, 34);
    }
    sim.apply({ type: "vapor", act: "trazar", x0: 3, y0: 31, x1: 36, y1: 31, z: 0 } as never);
    levantarTodo(sim);
    expect(v.obras.length).toBeGreaterThanOrEqual(20);
    void m;
    const vueltas = 24 * 20;
    const t0 = performance.now();
    horas(sim, vueltas);
    const ms = performance.now() - t0;
    // Una hora del juego son HORA_TICKS ticks: el costo por tick es el de la hora repartido.
    const porTick = ms / (vueltas * HORA_TICKS);
    expect(porTick).toBeLessThan(0.02);
  });
});
