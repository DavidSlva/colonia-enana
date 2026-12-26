/**
 * Fase 8e, tramo C4: las Grandes en la partida (docs/diseno.md, "Criaturas fantásticas", pruebas 3, 4 y 5 en lo que
 * toca a una Grande, y la de guardar-seguir con una Grande). La escalera sube con sus mínimos en las tres dificultades,
 * cada escalón deja su carta con su causa, baja si la colonia deja de hacer lo que la trae, la ofrenda, el ahuyentar y
 * el lindero hacen lo suyo, la cacería se resuelve con la fórmula de la 9 sin matar a nadie (ENFERMERIA_NULA), la
 * ronda entra a la 9 como amenaza válida, su territorio pesa en el camino, guardar a mitad y seguir es igual a no
 * guardar (con la Grande en el mapa), el mismo azar da la misma partida y el costo cabe.
 */
import { cronicaOf } from "../cronica";
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems, stoneAgeOf } from "../systems";
import { stateHash } from "../hash";
import { Activity } from "../agents";
import { TICKS_PER_DAY } from "../calendar";
import { generateWorld } from "../world/gen";
import { siteAt, suggestSites } from "../world/eval";
import type { SiteParams } from "../world/site";
import { worldOf } from "../world";
import { checkSaveResume } from "../testing/guardado";
import { perfLimit } from "../testing/perf";
import { newStrategy, strategyDay, type StrategyState } from "../testing/estrategia";
import { riesgoCelda } from "../ciudades/caravanas";
import { amenazasValidas, ganchosDe } from "../guerra/api";
import type { DificultadId } from "../../content/dificultad";
import { dificultadDe } from "../../content/dificultad";
import { ALEJAS_GRANDE, FLUJO_GRANDES, GRANDES_BLOB, escalonesDe, ticksMinimos, type Escalon } from "./api";
import { criaturasOf, parseGrandesBlob, mezclarGrandes, ALCANCE, type Grandes, type EstadoGrande } from "./grandes";
import { grandesDe } from "./grandes-gen";
import { historiaOf } from "../historia";

const SEMILLA = 2026;
let sitioCache: SiteParams | null = null;
function sitio(): SiteParams {
  if (!sitioCache) {
    const w = generateWorld(SEMILLA);
    const s = suggestSites(w)[0];
    sitioCache = siteAt(w, s.x, s.y);
  }
  return sitioCache;
}

function partida(dificultad: DificultadId = "clasico"): { sim: Sim; g: Grandes; e: EstadoGrande } {
  const sim = new Sim({ w: 64, h: 64, d: 6, seed: SEMILLA, colonists: 8, site: sitio() });
  registerSystems(sim, { dificultad });
  const g = criaturasOf(sim)!;
  const e = cercana(g);
  // Lo que la trae, fijo (la prueba no depende de que la colonia cave o encienda a tiempo).
  g.apetitoHook = (d) => (d.id === e.id ? d.apetito[0] : null);
  return { sim, g, e };
}
function cercana(g: Grandes): EstadoGrande {
  const e = g.e.find((x) => x.vida === "ronda" && Math.max(Math.abs(g.defs[x.id].x - g.w.x), Math.abs(g.defs[x.id].y - g.w.y)) <= ALCANCE);
  if (!e) throw new Error("la semilla ya no tiene una Grande despierta a su alcance: ¿cambió la historia?");
  return e;
}
function dias(sim: Sim, n: number, s?: StrategyState, cada?: () => void): void {
  for (let d = 0; d < n; d++) {
    if (s) strategyDay(sim, s);
    for (let k = 0; k < TICKS_PER_DAY; k++) {
      sim.step();
      cada?.();
    }
  }
}

describe("las Grandes en la partida (C4)", () => {
  it("entran del mundo de la historia; sin mundo no hay bloque ni flujo", () => {
    const { sim, g } = partida();
    const h = historiaOf(sim)!.h;
    expect(g.defs.length).toBe(grandesDe(worldOf(sim)!.world, h).length);
    expect(sim.rngs.has(FLUJO_GRANDES)).toBe(true);
    expect(sim.saveHooks.has(GRANDES_BLOB)).toBe(true);
    const sola = new Sim({ w: 32, h: 32, d: 3, seed: 3, colonists: 4 });
    registerSystems(sola);
    expect(criaturasOf(sola)).toBeUndefined();
    expect(sola.saveHooks.has(GRANDES_BLOB)).toBe(false);
    expect(sola.rngs.has(FLUJO_GRANDES)).toBe(false);
    // El bloque es chico y se valida.
    const blob = g.serialize();
    expect(blob.byteLength).toBeLessThan(4096);
    expect(parseGrandesBlob(blob)).not.toBeNull();
    expect(() => parseGrandesBlob(new TextEncoder().encode('{"f":1,"g":[[1]]}').buffer as ArrayBuffer)).toThrow();
  });

  for (const dif of ["calmo", "clasico", "caotico"] as const) {
    it(`la escalera sube con sus mínimos y cada escalón avisa con su causa (${dif})`, () => {
      const { sim, g, e } = partida(dif);
      const s = newStrategy();
      const cuando: Partial<Record<Escalon, number>> = {};
      let amenazaVista = false, enMapa = false, vivosAntes = -1, sig = 0;
      const vistas: typeof sim.cards = [];
      for (let d = 0; d < 260 && e.visitas === 0; d++) {
        dias(sim, 1, s, () => {
          if (cuando[e.escalon] === undefined) cuando[e.escalon] = sim.tick;
          for (const c of sim.cards) if (c.id >= sig) (sig = c.id + 1), vistas.push(c);
          if (e.escalon === "ronda" && amenazasValidas(ganchosDe(sim)).some((a) => a.bando.k === "bestia" && a.bando.id === e.id)) amenazaVista = true;
          if (g.ent) {
            enMapa = true;
            if (vivosAntes < 0) vivosAntes = sim.agents.alive;
          }
        });
      }
      expect(e.visitas).toBe(1);
      const dif2 = dificultadDe(dif);
      // Un juego desquiciado (2026-12-24): los escalones que no avisan con carta (escalonesDe) pasan sin carta pero con
      // sus días mínimos (la Grande tarda lo mismo). La ronda guarda siempre el aviso de la amenaza (2 días).
      const avisa = escalonesDe(dif2);
      const min = (k: Escalon) => ticksMinimos(k, dif2);
      expect(cuando.rastro! - cuando.desperto!).toBeGreaterThanOrEqual(min("desperto"));
      expect(cuando.ronda! - cuando.rastro!).toBeGreaterThanOrEqual(min("rastro"));
      expect(cuando.llegada! - cuando.ronda!).toBeGreaterThanOrEqual(Math.max(min("ronda"), 2 * TICKS_PER_DAY));
      expect(amenazaVista).toBe(true);
      expect(enMapa).toBe(true);
      const src = (k: string) => vistas.filter((c) => c.source === `bestia:${k}`);
      for (const k of ["desperto", "rastro", "ronda", "llegada"] as const) {
        if (avisa.includes(k)) expect(src(k).length, k).toBeGreaterThan(0);
        else expect(src(k).length, `${k} sin carta`).toBe(0);
      }
      for (const c of [...src("desperto"), ...src("rastro"), ...src("ronda"), ...src("llegada")]) expect(c.cause?.length ?? 0).toBeGreaterThan(8);
      if (avisa.includes("rastro")) expect(src("rastro")[0].lugar).toBeGreaterThanOrEqual(0);
      if (avisa.includes("ronda")) expect(src("ronda")[0].options).toEqual(expect.arrayContaining(["Lindero", "Esperar"]));
      expect(src("llegada")[0].gravity).toBe("amenaza");
      // Se fue: vuelve a "despertó", saciada unas estaciones. Una Grande no mata a nadie en el acto.
      expect(e.escalon).toBe("desperto");
      expect(e.saciada).toBeGreaterThan(sim.tick);
      expect(g.hm.length).toBe(0);
      const cr = sim.cronica!;
      expect(cr.count({ prefijo: "bestia:llegada" })).toBeGreaterThan(0);
    }, 120_000);
  }

  it("baja si la colonia deja de hacer lo que la trae", () => {
    const { sim, g, e } = partida();
    e.escalon = "desperto";
    e.desde = -20 * TICKS_PER_DAY;
    dias(sim, 2);
    expect(e.escalon).toBe("rastro");
    g.apetitoHook = () => null;
    dias(sim, 6);
    expect(e.escalon).toBe("desperto");
    dias(sim, 11);
    expect(e.escalon).toBe("sabe");
  }, 60_000);

  it("la ofrenda la sacia, el lindero se pone y se quita, y ahuyentar sirve solo con lo que de verdad la aleja", () => {
    const { sim, g, e } = partida();
    e.escalon = "rastro";
    e.desde = -20 * TICKS_PER_DAY;
    dias(sim, 2);
    expect(e.escalon).toBe("ronda");
    sim.stock.food = 500;
    const lado = e.radio;
    sim.apply({ type: "criatura", act: "ofrenda", id: e.id });
    expect(sim.stock.food).toBe(500 - 12 * lado);
    expect(e.saciada).toBeGreaterThan(sim.tick);
    expect(e.escalon).toBe("rastro");
    expect(g.ofrendas(e.id)).toHaveLength(1);
    // Saciada: no sube aunque la trajera lo de siempre.
    dias(sim, 6);
    expect(["rastro", "desperto"]).toContain(e.escalon as string);
    // Lindero.
    sim.apply({ type: "criatura", act: "lindero", id: e.id, pos: -1, z: 1 });
    expect(g.linderos).toHaveLength(1);
    expect(g.linderos[0]).toMatchObject({ k: 0, z: 1 });
    sim.apply({ type: "criatura", act: "quitar_lindero", id: 0 });
    expect(g.linderos).toHaveLength(0);
    // Ahuyentar con lo que se dice (falso): no sirve y deja de creerse.
    const real = ALEJAS_GRANDE.indexOf(g.defs[e.id].aleja);
    e.alejaSabida = (real + 1) % ALEJAS_GRANDE.length;
    const st = stoneAgeOf(sim)!;
    st.fuel = 100;
    sim.stock.stone = 100;
    e.muda = true;
    g.mu = [];
    sim.apply({ type: "criatura", act: "ahuyentar", id: e.id });
    const k = ALEJAS_GRANDE[e.alejaSabida >= 0 ? e.alejaSabida : (real + 1) % ALEJAS_GRANDE.length];
    if (k !== "agua_corre" && k !== "fuego_grande") expect(e.alejaSabida).toBe(-1);
    // Con lo verdadero (si la colonia lo tiene a mano): se va y queda saciada una estación.
    e.alejaSabida = real;
    sim.apply({ type: "criatura", act: "ahuyentar", id: e.id });
    if (g.defs[e.id].aleja !== "agua_corre" && g.defs[e.id].aleja !== "fuego_grande") {
      expect(["desperto", "sabe"]).toContain(e.escalon as string);
      expect(e.dicen).toBe(false);
    }
  }, 60_000);

  it("la gran cacería se resuelve con la fórmula de la 9, dice sus causas y no mata a nadie", () => {
    const { sim, g, e } = partida("caotico");
    dias(sim, 1);
    const quienes = g.cazadores();
    expect(quienes.length).toBeGreaterThan(0);
    const ch = g.chanceCaceria(e.id, quienes, "foso");
    expect(ch.causas.length).toBeGreaterThan(0);
    expect(typeof ch.palabra).toBe("string");
    const vivos = sim.agents.alive;
    sim.apply({ type: "criatura", act: "caceria", id: e.id, quienes, opcion: "boca" });
    expect(e.sabe).toBe("estudiada");
    dias(sim, 2);
    // Las heridas de muerte esperan su desenlace; sin enfermería (ENFERMERIA_NULA) nadie muere de ellas.
    expect(g.hm.length).toBe(0);
    const pe = sim.people!;
    for (const p of quienes) expect(sim.agents.activity[(pe as unknown as { agentOf: Int32Array }).agentOf[p]]).not.toBe(Activity.Dead);
    expect(sim.agents.alive).toBeGreaterThanOrEqual(vivos - 1); // (cualquier otra muerte del juego, no de la bestia)
    // Herida hasta la muerte: cae, deja sus restos (carta), su lugar de muerte y el renombre.
    e.vida = "ronda";
    e.heridas = 99;
    sim.apply({ type: "criatura", act: "caceria", id: e.id, opcion: "boca" });
    expect(e.vida).toBe("muerta");
    expect(g.lugarDeMuerte({ k: "grande", id: e.id })).not.toBeNull();
    expect(sim.cards.some((c) => c.source === "bestia:restos")).toBe(true);
    sim.apply({ type: "criatura", act: "restos", id: e.id, opcion: "pieza" });
    expect(sim.cronica!.count({ prefijo: "bestia:caza" })).toBe(1);
    // Peleas, parte 7: la crónica dice quién le dio el último golpe y con qué, y le da el apodo de Tumbabestias.
    const st = cronicaOf(sim)!.store;
    let fila = -1;
    for (let r = st.len - 1; r >= 0 && fila < 0; r--) if (st.getStr(st.s[r]) === "bestia:caza") fila = r;
    expect(st.getStr(st.x[fila])).toMatch(/mató a .+ en la gran cacería.*le dio el último golpe/);
    expect(st.getStr(st.s2[fila])).toMatch(/^(el|la) Tumbabestias$/);
    expect(sim.cronica!.biography(st.a[fila]).apodo?.texto).toMatch(/Tumbabestias/);
  }, 60_000);

  it("su territorio pesa en el camino con la causa 'bestia' y la vista la muestra", () => {
    const { sim, g, e } = partida();
    const d = g.defs[e.id];
    const r = riesgoCelda(worldOf(sim)!.world, d.x, d.y, false);
    expect(r.causa).toBe("bestia");
    expect(r.ppm).toBeGreaterThan(0);
    const v = g.vistaNivel(0);
    expect(v.grandes.some((x) => x.id === e.id)).toBe(true);
    expect(v.version).toBeGreaterThan(0);
    for (const x of v.grandes) expect(x.texto.length).toBeGreaterThan(10);
  });

  it("la ciudad que despierta trae del mundo la vida de las Grandes, no la escalera", () => {
    const { sim, g, e } = partida();
    e.escalon = "ronda";
    const a = g.serialize();
    const b = mezclarGrandes(a, undefined)!;
    const pb = parseGrandesBlob(b)!;
    expect(pb.g.find((r) => r[0] === e.id)![3]).toBe(0);
    expect(pb.en).toEqual([]);
    void sim;
  });

  it("guardar a mitad y seguir es igual a no guardar, con la Grande rondando y en el mapa", () => {
    const D = TICKS_PER_DAY;
    let id = -1;
    const r = checkSaveResume({
      sim: { w: 64, h: 64, d: 6, seed: SEMILLA, colonists: 8, site: sitio() },
      setup: (sim) => {
        const g = criaturasOf(sim)!;
        const e = cercana(g);
        id = e.id;
        e.escalon = "rastro";
        e.desde = -20 * D;
      },
      daily: (sim) => {
        const g = criaturasOf(sim)!;
        g.apetitoHook = (d) => (d.id === id ? d.apetito[0] : null);
      },
      // Guarda después de la pasada del día (el gancho de la prueba se pone al alba, como lo pondría quien lo use).
      ticks: 5 * D,
      saves: [1 * D + 1000, 2 * D + 1100],
      every: 300,
    });
    expect(r.diverged, JSON.stringify(r.diverged)).toBeNull();
    const g = criaturasOf(r.reference)!;
    expect(g.e[id].visitas + (g.ent ? 1 : 0)).toBeGreaterThan(0);
  }, 240_000);

  it("el mismo azar da la misma partida y el costo cabe en la escala", () => {
    const corre = () => {
      const { sim, g, e } = partida();
      e.escalon = "desperto";
      e.desde = -20 * TICKS_PER_DAY;
      let ms = 0;
      for (const k of ["dia", "mover", "muestra"] as const) {
        const f = g[k].bind(g);
        (g as unknown as Record<string, () => void>)[k] = () => {
          const t0 = performance.now();
          f();
          ms += performance.now() - t0;
        };
      }
      dias(sim, 14);
      return { h: stateHash(sim), b: new Uint8Array(g.serialize()), ms, ticks: sim.tick, visitas: e.visitas };
    };
    const a = corre(), b = corre();
    expect(a.h).toBe(b.h);
    expect(a.b).toEqual(b.b);
    expect(a.visitas).toBe(1);
    console.log(`C4 costo: ${(a.ms / a.ticks).toFixed(5)} ms por tick de media; bloque ${a.b.length} bytes`);
    // Diseño: ≤ 0,005 ms por tick de media (con una visita entera en la ventana, que es lo caro).
    expect(a.ms / a.ticks).toBeLessThan(perfLimit(0.005, 6));
  }, 120_000);
});
