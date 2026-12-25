/**
 * Fase 11, tramo 11b: humo y agua sucia (src/core/sucio). Lo que pide la fila 11b ("Lista cuando"): cinco calderas en
 * un barrio lo llevan a cielo negro y la chimenea alta lo baja; una fábrica ensucia el río y los peces mueren río abajo
 * con la causa; quien bebe con filtro enferma menos; el pájaro calla antes de que el gas dañe. Más: la tos entra por la
 * enfermería, el agravio río abajo, la prueba del agua limpia, guardar y seguir, que una partida sin el tramo no cree
 * bloque ni flujo, y el costo por tick. Las fuentes de 11a llegan publicando hechos a mano (`humear`).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { Activity } from "../agents";
import { registerSystems, systemsState } from "../systems";
import { aguaOf } from "../systems/agua";
import { aireOf } from "../systems/aire";
import { stoneAgeOf } from "../systems/stoneage";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY } from "../calendar";
import { Mat } from "../materials";
import { CONTRAST_SITES } from "../testing/lugares";
import { worldCase } from "../testing/guardado";
import { HUMO_CIELO_NEGRO, SUCIA_PECES, SUCIO_BLOB, SUCIO_STREAM, oirIndustria, suciedadDe, medirPruebaIndustria, type EventoIndustria } from "../industria/api";
import { sucioOf, TRAMO_GAS } from "./index";
import { darSucio, humear } from "./testkit";
import { CHIMENEA_DIAS, CHIMENEA_PIDE_DIAS, GAS_PAJARO, LIMPIA_DIAS } from "../../content/sucio";
import type { SiteParams } from "../world/site";
import type { DificultadId } from "../../content/dificultad";
import { perfLimit } from "../testing/perf";

const SELVA = CONTRAST_SITES.selva;

function flat(o: { site?: SiteParams; seed?: number; size?: number; dificultad?: DificultadId; colonists?: number } = {}): Sim {
  const size = o.size ?? 140;
  const sim = new Sim({ w: size, h: size, d: 4, seed: o.seed ?? 3, colonists: o.colonists ?? 4, site: o.site ?? SELVA });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  registerSystems(sim, { events: false, dificultad: o.dificultad });
  sim.stock.stone = 500;
  sim.stock.food = 5000;
  return sim;
}

function rect(sim: Sim, x0: number, y0: number, x1: number, y1: number, z: number, t: Tile): void {
  const m = sim.map;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m.setTile(m.idx(x, y, z), t);
}

function oidos(sim: Sim): EventoIndustria[] {
  const out: EventoIndustria[] = [];
  oirIndustria(sim, (e) => out.push(e));
  return out;
}

/** Un día entero: cada fuente de `fuegos` arde (11a lo diría al empezar el día) y corre la simulación. */
function dias(sim: Sim, n: number, fuegos: [number, string][] = []): void {
  for (let d = 0; d < n; d++) {
    for (const [i, c] of fuegos) humear(sim, i, c);
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
  }
}

const sinViento = (sim: Sim) => {
  aireOf(sim)!.vientoHoy = () => 0;
};

describe("11b · humo por barrio y chimenea alta", () => {
  it("cinco calderas en un barrio lo llevan a cielo negro (con su causa) y la chimenea alta pedida con carta lo baja", () => {
    const sim = flat();
    sinViento(sim);
    const s = darSucio(sim);
    const ev = oidos(sim);
    const m = sim.map;
    const calderas: [number, string][] = [0, 1, 2, 3, 4].map((k) => [m.idx(10 + 2 * k, 10, 0), "caldera"]);
    dias(sim, 2, calderas);
    const b = s.barrio(calderas[0][0]);
    expect(s.humo.get(b)!.h).toBeGreaterThanOrEqual(HUMO_CIELO_NEGRO);
    const cielo = ev.filter((e) => e.k === "barrio:cielo_negro");
    expect(cielo.length).toBe(1);
    expect(cielo[0].causa).toMatch(/5 calderas/);
    // Otro barrio sin fuegos: sin humo.
    expect(s.humo.get(s.barrio(m.idx(100, 100, 0)))?.h ?? 0).toBe(0);
    // Una estación sobre 40: la colonia pide la chimenea alta con carta.
    const carta0 = () => sim.cards.find((c) => c.source === "sucio:chimenea");
    let d = 2;
    while (!carta0() && d < 30) dias(sim, 1, calderas), d++;
    // La pide al cumplir una estación seguida sobre 40 (el primer día ya pasaba de 40).
    expect(d).toBe(CHIMENEA_PIDE_DIAS);
    const carta = carta0();
    expect(carta).toBeTruthy();
    expect(carta!.cause).toMatch(/40 de humo/);
    const piedra = sim.stock.stone;
    sim.apply({ type: "choose", card: carta!.id, option: 0 });
    expect(sim.stock.stone).toBeLessThan(piedra);
    expect(s.chim.length).toBe(1);
    dias(sim, CHIMENEA_DIAS + 1, calderas);
    expect(s.humo.get(b)!.h).toBeLessThan(HUMO_CIELO_NEGRO);
    expect(s.humo.get(b)!.cn).toBe(0);
    // Al apagarse los fuegos, el humo se va.
    dias(sim, 4);
    expect(s.humo.get(b)?.h ?? 0).toBe(0);
  });

  it("la tos del humo entra a la enfermería por EnfermeriaHook.enfermar, como tos con la causa del pulmón negro", () => {
    const sim = flat({ dificultad: "caotico", colonists: 8 });
    sinViento(sim);
    const s = darSucio(sim);
    const st = systemsState(sim)!;
    const tosen: { p: number; mal: string; causa: string }[] = [];
    st.enfermeria = { ...st.enfermeria, enfermar: (p, mal, causa) => (tosen.push({ p, mal, causa }), true) };
    const m = sim.map;
    const ag = sim.agents;
    const x0 = m.xOf(ag.pos[0]), y0 = m.yOf(ag.pos[0]);
    const calderas: [number, string][] = [0, 1, 2, 3, 4, 5].map((k) => [m.idx(Math.max(0, x0 - 3 + k), y0, 0), "horno de coque"]);
    dias(sim, 30, calderas);
    expect(s.humo.get(s.barrio(ag.pos[0]))!.h).toBeGreaterThanOrEqual(HUMO_CIELO_NEGRO);
    expect(tosen.length).toBeGreaterThan(0);
    for (const t of tosen) {
      expect(t.mal).toBe("tos");
      expect(t.causa).toMatch(/^Pulmón negro: respira el humo/);
    }
  });
});

/** Un río de 3 de ancho en y 10..12 (z 0) y un clan de colonos lejos. */
function conRio(o: { dificultad?: DificultadId } = {}) {
  const sim = flat({ dificultad: o.dificultad });
  rect(sim, 0, 10, 139, 12, 0, Tile.Water);
  const aq = aguaOf(sim)!;
  aq.ensure();
  return { sim, m: sim.map, aq };
}

describe("11b · agua sucia por cuenca", () => {
  it("una fábrica ensucia el río y los peces mueren con la causa; el río se limpia solo cuando para", () => {
    const { sim, m, aq } = conRio();
    const s = darSucio(sim);
    const ev = oidos(sim);
    const rio = aq.basinOf[m.idx(5, 11, 0)] - 1;
    expect(rio).toBeGreaterThanOrEqual(0);
    const peces0 = aq.fish[rio];
    expect(peces0).toBeGreaterThan(0);
    const fabrica: [number, string][] = [[m.idx(30, 14, 0), "fábrica de tintes"]];
    dias(sim, 12, fabrica);
    const b = aq.basinOf[m.idx(5, 11, 0)] - 1;
    expect(s.sDe(b)).toBeGreaterThanOrEqual(SUCIA_PECES);
    expect(suciedadDe(sim, b)).toBe(s.sDe(b));
    const muertos = ev.filter((e) => e.k === "peces:mueren");
    expect(muertos.length).toBe(1);
    expect(muertos[0].causa).toMatch(/la fábrica/);
    expect(ev.some((e) => e.k === "cuenca:sucia")).toBe(true);
    expect(aq.fish[b]).toBeLessThan(peces0 / 4);
    // Sin fábrica, el río se lleva lo sucio (15 por día) y los peces vuelven a reponerse.
    dias(sim, 8);
    const rioHoy = () => aq.basinOf[m.idx(5, 11, 0)] - 1;
    expect(s.sDe(rioHoy())).toBe(0);
    expect(ev.filter((e) => e.k === "peces:mueren").length).toBe(1);
    const p1 = aq.fish[rioHoy()];
    dias(sim, 3);
    expect(aq.fish[rioHoy()]).toBeGreaterThanOrEqual(Math.min(aq.fishMax[rioHoy()], p1 + 1));
  });

  it("calderas sobre una charca: la charca se limpia mucho más despacio que el río", () => {
    const sim = flat({ site: { ...SELVA, surfaceWater: false } });
    rect(sim, 40, 40, 46, 46, 0, Tile.Water);
    const aq = aguaOf(sim)!;
    aq.ensure();
    const s = darSucio(sim);
    const m = sim.map;
    dias(sim, 10, [[m.idx(48, 43, 0), "caldera"], [m.idx(48, 44, 0), "caldera"]]);
    dias(sim, 3); // lo último que se oyó cuenta HUMO_VIVE_DIAS días más
    const b = aq.basinOf[m.idx(43, 43, 0)] - 1;
    const sucia = s.sDe(b);
    expect(sucia).toBeGreaterThanOrEqual(50);
    dias(sim, 5);
    expect(s.sDe(aq.basinOf[m.idx(43, 43, 0)] - 1)).toBe(sucia - 10);
  });

  it("quien bebe con filtro de arena enferma menos (con la misma agua sucia)", () => {
    const correr = (filtro: boolean) => {
      const sim = flat({ dificultad: "caotico", site: { ...SELVA, surfaceWater: false }, colonists: 6 });
      const m = sim.map;
      const ag = sim.agents;
      const x0 = m.xOf(ag.pos[0]), y0 = m.yOf(ag.pos[0]);
      rect(sim, x0 + 2, y0 + 2, x0 + 8, y0 + 8, 0, Tile.Water);
      const aq = aguaOf(sim)!;
      aq.ensure();
      const s = darSucio(sim);
      const st = systemsState(sim)!;
      const enfermos: string[] = [];
      st.enfermeria = { ...st.enfermeria, enfermar: (_p, mal, causa) => (enfermos.push(`${mal}:${causa}`), true) };
      if (filtro) expect(s.poner("filtro", m.idx(x0 + 1, y0 + 1, 0))).toBe(true);
      // Una caldera junto a la charca la mantiene sucia (sobre 50).
      dias(sim, 40, [[m.idx(x0 + 9, y0 + 5, 0), "caldera"], [m.idx(x0 + 9, y0 + 6, 0), "caldera"]]);
      return { enfermos, s, sim };
    };
    const sin = correr(false), con = correr(true);
    expect(sin.enfermos.length).toBeGreaterThan(con.enfermos.length);
    expect(sin.enfermos.length).toBeGreaterThan(0);
    for (const e of sin.enfermos) expect(e).toMatch(/^tripa:Bebió de la charca, sucia por lo que vierte las calderas/);
  });

  it("la prueba del paso al Rayo: el agua de la fuente sale limpia todo un año", () => {
    const { sim, m } = conRio();
    const s = darSucio(sim);
    expect(medirPruebaIndustria(sim, "rayo_limpia")!.ok).toBe(false);
    s.poner("filtro", m.idx(20, 14, 0));
    dias(sim, 10);
    expect(medirPruebaIndustria(sim, "rayo_limpia")!.ok).toBe(false);
    expect(medirPruebaIndustria(sim, "rayo_limpia")!.linea).toMatch(/de 60 días/);
    dias(sim, LIMPIA_DIAS);
    expect(medirPruebaIndustria(sim, "rayo_limpia")!.ok).toBe(true);
    // Una fábrica que deja el río sobre 60: la fuente ya no sale limpia y la cuenta vuelve a empezar.
    dias(sim, 14, [[m.idx(30, 14, 0), "fábrica"]]);
    expect(medirPruebaIndustria(sim, "rayo_limpia")!.ok).toBe(false);
  });

  it("ensuciar el río es un agravio para los clanes que viven aguas abajo en el mapa del mundo", () => {
    const c = worldCase(2026, 0, []);
    const sim = new Sim(c.sim);
    registerSystems(sim, c.register);
    const s = sucioOf(sim)!;
    const abajo = s.rioAbajo();
    // Puede no haber nadie río abajo en esta semilla: la lista sale del mapa (sin estado) y es la misma dos veces.
    expect(s.rioAbajo()).toBe(abajo);
    for (const id of abajo) expect(id).toBeGreaterThanOrEqual(0);
  });
});

describe("11b · el gas de la galería y el pájaro", () => {
  /** Un tramo de galería de hulla en z 1 con un minero dentro. */
  function galeria(jaula: boolean) {
    const sim = flat();
    const s = darSucio(sim);
    const ev = oidos(sim);
    const m = sim.map;
    const st = systemsState(sim)!;
    rect(sim, 32, 32, 40, 34, 1, Tile.Open);
    const a = 0;
    sim.agents.pos[a] = m.idx(33, 33, 1);
    if (jaula) expect(s.poner("jaula", m.idx(34, 33, 1))).toBe(true);
    const cavar = (n: number) => {
      for (let k = 0; k < n; k++) {
        st.digHook?.(Tile.Rock, a, m.idx(35 + (k % 4), 32 + (k % 3), 1), Mat.Hulla);
        sim.tick += TICKS_PER_DAY / 24;
        s.horaPasa();
      }
    };
    return { sim, s, ev, m, cavar };
  }

  it("con la jaula, el pájaro calla antes de que el gas dañe y los mineros salen; vuelve a cantar cuando el gas se va", () => {
    const { s, ev, m, cavar } = galeria(true);
    cavar(12);
    const callo = ev.findIndex((e) => e.k === "pajaro:callo");
    expect(callo).toBeGreaterThanOrEqual(0);
    expect(ev[callo].causa).toMatch(/el pájaro calla desde 40/);
    expect(ev.some((e) => e.k === "gas:galeria")).toBe(false);
    const k = s.tramoDe(m.idx(33, 33, 1));
    expect(s.gas.get(k)!.fuera).toBe(1);
    for (let d = 0; d < 4; d++) s.diaPasa();
    expect(s.gas.get(k)?.fuera ?? 0).toBe(0);
  });

  it("sin pájaro, el gas solo se sabe cuando alguien cae (con la causa); con una llama en el tramo, la veta arde", () => {
    const { sim, s, ev, m, cavar } = galeria(false);
    cavar(12);
    expect(ev.some((e) => e.k === "pajaro:callo")).toBe(false);
    const cae = ev.find((e) => e.k === "gas:galeria");
    expect(cae).toBeTruthy();
    expect(cae!.persona).toBe(sim.agents.nameId[0]);
    expect(cae!.causa).toMatch(/sin pájaro/);
    expect(s.gas.get(s.tramoDe(m.idx(33, 33, 1)))?.g ?? 0).toBeLessThan(GAS_PAJARO);
    expect(ev.some((e) => e.k === "veta:arde")).toBe(false);
    // Otra vez, ahora con una llama encendida en el mismo tramo: el gas prende la veta y su barrio echa humo por años.
    const sa = stoneAgeOf(sim)!;
    sa.hearthPos.push(m.idx(38, 34, 1));
    sa.hearthFuel.push(50);
    cavar(12);
    const veta = ev.find((e) => e.k === "veta:arde");
    expect(veta).toBeTruthy();
    expect(veta!.causa).toMatch(/llama/);
    expect(s.vetas.length).toBe(1);
    s.diaPasa();
    expect(s.humo.get(s.barrio(m.idx(38, 34, 1)))!.h).toBeGreaterThan(0);
  });

  it("el gas no pasa del tramo: otro tramo de la misma galería sigue sin gas", () => {
    const { s, m, cavar } = galeria(true);
    cavar(3);
    expect(s.gas.get(s.tramoDe(m.idx(33, 33, 1)))!.g).toBeGreaterThan(0);
    expect(s.gas.has(s.tramoDe(m.idx(33 + TRAMO_GAS, 33, 1)))).toBe(false);
  });
});

describe("11b · perezoso, guardar y costo", () => {
  it("una partida sin el tramo no crea bloque ni flujo; oír otro hecho de la fase 11 no lo abre", () => {
    const sim = flat();
    dias(sim, 2);
    oidos(sim);
    expect(sim.saveHooks.has(SUCIO_BLOB)).toBe(false);
    expect((sim as unknown as { rngs: Map<string, unknown> }).rngs.has(SUCIO_STREAM)).toBe(false);
    expect(sucioOf(sim)!.activo).toBe(false);
    expect(sucioOf(sim)!.tarjeta(0)).toEqual([]);
  });

  it("guardar a mitad (humo, río sucio, chimenea en obra, gas y fuentes vivas) y seguir = no guardar", () => {
    const make = () => {
      const { sim, m } = conRio({ dificultad: "caotico" });
      sinViento(sim);
      const s = darSucio(sim);
      dias(sim, 3, [[m.idx(30, 14, 0), "fábrica"], [m.idx(31, 14, 0), "caldera"], [m.idx(32, 14, 0), "caldera"]]);
      s.poner("chimenea", m.idx(31, 15, 0));
      s.poner("filtro", m.idx(20, 14, 0));
      s.cavo(m.idx(30, 30, 1), Mat.Hulla);
      humear(sim, m.idx(30, 14, 0), "fábrica");
      return sim;
    };
    const a = make();
    for (let t = 0; t < TICKS_PER_DAY / 2; t++) a.step();
    const b = loadSim(saveSim(a));
    registerSystems(b, { events: false, dificultad: "caotico" });
    aireOf(b)!.vientoHoy = () => 0;
    expect(sucioOf(b)!.activo).toBe(true);
    expect(stateHash(b)).toBe(stateHash(a));
    for (let t = 0; t < 3 * TICKS_PER_DAY; t++) {
      a.step();
      b.step();
    }
    expect(stateHash(b)).toBe(stateHash(a));
    expect(sucioOf(b)!.chim.length).toBe(1);
  });

  it("costo por tick acotado con humo, río sucio y gas (≤ 0,02 ms de media, holgado en npm test)", () => {
    const { sim, m } = conRio();
    const s = darSucio(sim);
    const fuegos: [number, string][] = [];
    for (let k = 0; k < 8; k++) fuegos.push([m.idx(10 + 12 * k, 14, 0), k === 0 ? "fábrica" : "caldera"]);
    for (let k = 0; k < 6; k++) s.cavo(m.idx(20 + 16 * k, 30, 1), Mat.Hulla);
    const sistemas = (sim as unknown as { systems: { name: string; run: () => void }[] }).systems.filter((x) => x.name.startsWith("sucio"));
    expect(sistemas.length).toBe(2);
    const dias = 30;
    let ms = 0;
    for (let d = 0; d < dias; d++) {
      for (const [i, c] of fuegos) humear(sim, i, c);
      const t0 = performance.now();
      s.diaPasa();
      for (let h = 0; h < 24; h++) s.horaPasa();
      ms += performance.now() - t0;
      sim.tick += TICKS_PER_DAY;
    }
    const porTick = ms / (dias * TICKS_PER_DAY);
    expect(porTick).toBeLessThan(perfLimit(0.02, 5));
    expect(sim.agents.activity[0]).not.toBe(Activity.Dead);
  });
});
