/**
 * Sequías, parte 1: "Años secos de verdad" (decisión "Sequías, parte 1" en docs/decisiones.md). Cada cuánto y cuánto
 * dura por modo, que sin sequía la partida es la de antes, lo que cambia mientras dura (charcas, bancales también abajo,
 * el riego que no la anula, la carta), la lluvia que la termina, el hilo de la crónica, la voz y guardar y seguir.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { worldCase, checkSaveResume } from "../testing/guardado";
import { huertosOf } from "../systems/huertos";
import { aguaOf } from "../systems/agua";
import { climateOf, ponerSequiaClima } from "../systems/clima";
import { Tile } from "../map";
import { Tier } from "../agents";
import { CONTRAST_SITES } from "../testing/lugares";
import { perfLimit, mejorDe } from "../testing/perf";
import { topeSequia } from "../systems/sitio-huerto";
import { TOPE_SEQUIA_PCT, TOPE_SEQUIA_RIO_PCT } from "../systems/tuning";
import { HechoTipo } from "../cronica/api";
import { contextoDe, hiloDe } from "../cronica/hilos";
import { revisarVoz } from "../testing/voz";
import { CARTA_SEQUIA, CRONICA_SEQUIA, H_SEQUIA_SIGUE, HUERTOS_SEQUIA, LLUVIA } from "../../content/sequia";
import { forzarSequia, planSequias, sequiaOf, SEQUIA_ANIO_MIN, SEQUIA_BLOB, SEQUIA_CARTA, tiradaSequia } from ".";

type Bancal = { tiles: number[]; pct: number; z: number; watered: number };

function partida(seed: number, sequia = true) {
  const c = worldCase(seed, 0, []);
  const sim = new Sim(c.sim);
  registerSystems(sim, sequia ? c.register : { ...(c.register ?? {}), sequia: false });
  const st = c.newState?.();
  const dias = (n: number) => {
    for (let d = 0; d < n; d++) {
      c.daily?.(sim, st);
      for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    }
  };
  return { sim, dias };
}

describe("Sequías: cada cuánto y cuánto dura", () => {
  it("la tabla del diseño, medida sobre muchas regiones y años", () => {
    const esperado = { calmo: [13, 17, 1, 1], clasico: [7, 9, 1, 2], caotico: [4.3, 5.7, 1, 3] } as const;
    for (const modo of ["calmo", "clasico", "caotico"] as const) {
      let gaps = 0;
      let ng = 0;
      let min = 9;
      let max = 0;
      for (let r = 0; r < 400; r++) {
        const p = planSequias(1000 + r * 7919, r % 40, modo, 200);
        for (let i = 1; i < p.length; i++) {
          gaps += p[i].anio - p[i - 1].anio;
          ng++;
          // Nunca dos a la vez ni sin la pausa.
          expect(p[i].anio).toBeGreaterThan(p[i - 1].anio + p[i - 1].anios);
        }
        for (const q of p) {
          min = Math.min(min, q.anios);
          max = Math.max(max, q.anios);
          expect(q.anio).toBeGreaterThanOrEqual(SEQUIA_ANIO_MIN);
        }
      }
      const [lo, hi, dmin, dmax] = esperado[modo];
      expect(gaps / ng).toBeGreaterThan(lo);
      expect(gaps / ng).toBeLessThan(hi);
      expect(min).toBe(dmin);
      expect(max).toBe(dmax);
    }
  });

  it("la tirada es pura: la misma semilla, región y año dan lo mismo", () => {
    expect(tiradaSequia(7, 3, 5, "clasico")).toEqual(tiradaSequia(7, 3, 5, "clasico"));
  });
});

describe("Sequías: sin sequía la partida es la de antes", () => {
  it("con el módulo y sin él, la misma huella mientras no le toca (pasando por la tirada del año 2)", () => {
    // Una semilla sin sequía en los primeros años de su región (clásico, el modo sin dificultad).
    let seed = 0;
    for (let s = 1; s < 60 && !seed; s++) {
      const { sim } = partida(s);
      const r = sequiaOf(sim)!.region;
      if (!planSequias(sim.seed, r, "clasico", 4).length) seed = s;
    }
    expect(seed).toBeGreaterThan(0);
    const a = partida(seed);
    const b = partida(seed, false);
    const dias = Math.ceil((SEQUIA_ANIO_MIN * TICKS_PER_YEAR) / TICKS_PER_DAY) + 3;
    a.dias(dias);
    b.dias(dias);
    expect(a.sim.saveHooks.has(SEQUIA_BLOB)).toBe(false);
    expect(stateHash(a.sim)).toBe(stateHash(b.sim));
  }, 120_000);
});

describe("Sequías: lo que cambia mientras dura", () => {
  it("bancales casi quietos (también abajo y regados), sin lluvia, la carta con los días y la lluvia que la termina", () => {
    const { sim, dias } = partida(3);
    dias(20);
    const aq = aguaOf(sim)!;
    const h = huertosOf(sim)!;
    expect(aq.lluviaDia()).toBeGreaterThan(0);
    const charcas = () => {
      let n = 0;
      for (let b = 0; b < aq.n; b++) if (aq.kind[b] <= 1) n += aq.level[b]; // charcas y río
      return n;
    };
    expect(forzarSequia(sim, 1, 1, 8)).toBe(true);
    expect(sim.saveHooks.has(SEQUIA_BLOB)).toBe(true);
    // La carta: que no llovió y para cuántos días hay comida; nunca cuánto va a durar.
    const carta = sim.cards.find((c) => c.source === SEQUIA_CARTA)!;
    expect(carta.title).toBe("No llovió");
    expect(carta.text).toMatch(/alcanza para (más de )?\d+ días?/);
    expect(carta.text).not.toMatch(/dura|durará|terminará|años? de sequía/);
    const c0 = charcas();
    dias(2);
    expect(climateOf(sim).sequia).toBe(true);
    expect(aq.lluviaDia()).toBe(0);
    expect(charcas()).toBeLessThan(c0);
    const bancales = (h as unknown as { bancales: Bancal[] }).bancales;
    expect(bancales.length).toBeGreaterThan(0);
    for (const b of bancales) {
      const tope = topeSequia(sim, b.tiles);
      expect([TOPE_SEQUIA_PCT, TOPE_SEQUIA_RIO_PCT]).toContain(tope);
      expect(b.pct).toBeLessThanOrEqual(tope); // también los de abajo y los regados a mano
    }
    expect(bancales.some((b) => b.z > 0)).toBe(true);
    expect(h.lineaLugar()).toContain(HUERTOS_SEQUIA.lugar);
    // Llueve: se ve, las charcas suben y los bancales vuelven.
    const antes = charcas();
    dias(7); // llueve al empezar el día 28; el río vuelve en la pasada del agua de ese día
    const s = sequiaOf(sim)!;
    expect(s.activa()).toBe(false);
    expect(climateOf(sim).sequia).toBeUndefined();
    expect(charcas()).toBeGreaterThan(antes);
    expect(sim.cards.some((c) => c.title === LLUVIA.titulo) || sim.log.includes(LLUVIA.barra)).toBe(true);
    expect(s.hist.length).toBe(1);
    expect(s.lluvia).toBeGreaterThan(0);
    dias(1);
    expect(bancales.length === 0 || (h as unknown as { bancales: Bancal[] }).bancales.some((b) => b.pct > TOPE_SEQUIA_RIO_PCT)).toBe(true);
  }, 60_000);

  it("la lluvia se ve un día", () => {
    const { sim, dias } = partida(3);
    dias(2);
    forzarSequia(sim, 1, 1, 2);
    dias(2);
    const s = sequiaOf(sim)!;
    expect(s.activa()).toBe(false);
    expect(s.llueve()).toBe(true);
    dias(1);
    expect(s.llueve()).toBe(false);
  }, 60_000);
});

describe("Sequías: un solo hilo en la crónica", () => {
  it("empieza y termina en el mismo hilo, y el hambre de esos días va con ella", () => {
    const { sim, dias } = partida(5);
    dias(3);
    forzarSequia(sim, 1, 1, 4);
    const t0 = sequiaOf(sim)!.act!.t0;
    dias(1);
    sim.cronica!.record({ t: sim.tick, k: HechoTipo.Hambre, i: 2, n: 0 });
    dias(4);
    const fs = sim.cronica!.facts({ prefijo: "sequia:", order: "cronologico" });
    // Con la parte 2 caben más hechos en el hilo (la media ración, quién se fue): todos en el mismo, de punta a punta.
    expect(fs.length).toBeGreaterThanOrEqual(2);
    expect(new Set(fs.map((f) => f.hilo))).toEqual(new Set([`sequia:${t0}`]));
    expect(fs[0].text.text).toBe(CRONICA_SEQUIA.empieza[0]);
    expect(fs[fs.length - 1].text.text).toBe(CRONICA_SEQUIA.fin(0));
    const store = (sim.cronica as unknown as { st: Parameters<typeof contextoDe>[0] }).st;
    if (store) {
      const cx = contextoDe(store);
      expect(cx.sequias?.[0]?.t0).toBe(t0);
      let hambre = -1;
      for (let r = 0; r < store.len; r++) if (store.k[r] === HechoTipo.Hambre) hambre = r;
      expect(hiloDe(store, cx, hambre)).toBe(`sequia:${t0}`);
    }
    const relato = sim.cronica!.chapters().map((c) => sim.cronica!.relato(c.id).paragraphs.map((p) => p.text).join(" ")).join(" ");
    expect(relato).toContain(CRONICA_SEQUIA.empieza[0]);
    expect(relato).toContain(CRONICA_SEQUIA.fin(0));
  }, 60_000);
});

describe("Sequías: la voz", () => {
  it("lo narrado sin cifras del sistema y la carta sin medidores", () => {
    const narrado = [...CRONICA_SEQUIA.empieza, ...CRONICA_SEQUIA.sigue, CRONICA_SEQUIA.fin(0), CRONICA_SEQUIA.fin(1), CRONICA_SEQUIA.fin(2), CRONICA_SEQUIA.fin(3)];
    for (const t of narrado) expect(revisarVoz(t, "cronica")).toEqual([]);
    for (const t of H_SEQUIA_SIGUE) expect(revisarVoz(t, "relato")).toEqual([]);
    for (const otraVez of [false, true])
      for (const rio of [false, true]) {
        const o = { otraVez, comida: 120, bocas: 12, dura: 23, mas: false, rio, seco: rio };
        expect(revisarVoz(CARTA_SEQUIA.titulo(otraVez), "carta")).toEqual([]);
        expect(revisarVoz(CARTA_SEQUIA.texto(o), "carta")).toEqual([]);
        expect(revisarVoz(CARTA_SEQUIA.causa("Arboleda Alta", 23, false, 12), "porque")).toEqual([]);
        expect(revisarVoz(CARTA_SEQUIA.barra(1, false), "barra")).toEqual([]);
      }
    for (const t of [LLUVIA.titulo, LLUVIA.texto]) expect(revisarVoz(t, "carta")).toEqual([]);
  });
});

describe("Sequías: guardar a mitad y seguir", () => {
  it("guardar en plena sequía y al borde de la lluvia da lo mismo que no guardar", () => {
    const D = TICKS_PER_DAY;
    const c = worldCase(4, 8 * D, [3 * D + 17, 6 * D - 5], 120);
    const r = checkSaveResume({ ...c, setup: (sim) => void forzarSequia(sim, 1, 1, 6) });
    expect(r.diverged).toBeNull();
    expect(sequiaOf(r.reference)!.hist.length).toBe(1);
  }, 120_000);

  it("una sequía de verdad (de la tirada) se guarda con su duración oculta y sigue igual al cargar", () => {
    const { sim } = partida(6);
    const s = sequiaOf(sim)!;
    s.empezar(2, 4);
    const blob = new TextDecoder().decode(new Uint8Array(sim.saveHooks.get(SEQUIA_BLOB)!()));
    const o = JSON.parse(blob);
    expect(o.a[1]).toBe(2);
    expect(o.a[2]).toBe(2 * TICKS_PER_YEAR + 3 * TICKS_PER_DAY);
  });
});

describe("Sequías: costo", () => {
  it("los bancales en sequía (con la busca del río) caben en el costo de la fase 6f: < 0,02 ms por tick, ninguna pasada > 8 ms", () => {
    // La escena de huertos.test.ts (500 N0, 10 000 N1, 1 200 casillas de bancal secas en el desierto), con la sequía
    // puesta: cada bancal pregunta además si le llega un río o un acuífero (`topeSequia`). Mismos topes.
    const topes = { perTick: perfLimit(0.02), worst: perfLimit(8) };
    let tope = 0;
    const r = mejorDe(topes, () => {
      const sim = new Sim({ w: 128, h: 128, d: 10, seed: 7, colonists: 0, site: CONTRAST_SITES.desierto });
      const m = sim.map;
      const plane = m.w * m.h;
      for (let i = plane; i < 2 * plane; i++) m.tiles[i] = Tile.Rock;
      for (let y = 10; y < 110; y++) for (let x = 10; x < 110; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
      for (let k = 0; k < 500; k++) sim.spawn(m.idx(10 + (k % 100), 100 + Math.floor(k / 100), 1));
      for (let k = 0; k < 10_000; k++) {
        const i = m.idx(10 + (k % 100), 10 + Math.floor(k / 100), 0);
        if (m.tiles[i] !== Tile.Open) m.tiles[i] = Tile.Open;
        sim.spawn(i, Tier.Simple);
      }
      registerSystems(sim, { events: false });
      ponerSequiaClima(sim, () => true);
      sim.stock.stone = 10_000;
      sim.stock.food = 100_000;
      sim.apply({ type: "farm", x0: 20, y0: 20, x1: 59, y1: 49, z: 1 });
      sim.step();
      const h = huertosOf(sim)!;
      h.ensure();
      const period = TICKS_PER_DAY / 24;
      h.run();
      const N = 24 * 20;
      let worst = 0;
      const t0 = performance.now();
      for (let k = 0; k < N; k++) {
        sim.tick += period;
        const a = performance.now();
        h.run();
        worst = Math.max(worst, performance.now() - a);
      }
      const perTick = (performance.now() - t0) / (N * period);
      tope = Math.max(...(h as unknown as { bancales: Bancal[] }).bancales.map((b) => b.pct));
      return { perTick, worst };
    });
    console.log(`[perf] huertos en sequía: ${r.perTick.toFixed(4)} ms por tick, peor tajada ${r.worst.toFixed(2)} ms`);
    expect(tope).toBeLessThanOrEqual(TOPE_SEQUIA_PCT);
    expect(r.perTick).toBeLessThan(topes.perTick);
    expect(r.worst).toBeLessThan(topes.worst);
  }, 60_000);
});
