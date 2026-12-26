/**
 * La guerra, parte 1 ("Batalla en casa"): las pruebas del anexo. P1 determinismo y guardar a mitad de la batalla; P2
 * simetría (dos bandos iguales ganan parejo); P3 mirar no cambia nada; P8 la muerte por modo; P9 el costo; y que nadie
 * salte de casilla.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { GameMap, Tile } from "../map";
import { Tier, Activity } from "../agents";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { defensaOf, FaseHostil, type Defensa } from "../defensa";
import { perfLimit, mejorDe } from "../testing/perf";
import type { DificultadId } from "../../content/dificultad";
import { BATALLA } from "../../content/batalla";
import { Est, Plan, nuevaBatalla, agregar, pasos, pulso, esPulso } from "./motor";
import { aguanteInicial } from "../guerra/formula";

const DAY = TICKS_PER_DAY;
const OPTS = (dif?: DificultadId) => ({ events: { director: false, goals: false }, eras: false, ...(dif ? { dificultad: dif } : {}) }) as Parameters<typeof registerSystems>[1];

function valle(seed: number, colonos = 16, dif?: DificultadId, w = 40): Sim {
  const sim = new Sim({ w, h: w, d: 3, seed, colonists: colonos });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  const c = w >> 1;
  for (let y = c - 3; y <= c + 3; y++) for (let x = c - 4; x <= c + 4; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  m.tiles[m.idx(c, c, 0)] = Tile.Stair;
  m.tiles[m.idx(c, c, 1)] = Tile.Stair;
  m.version++;
  registerSystems(sim, OPTS(dif));
  if (dif) defensaOf(sim)!.dif = dif;
  sim.stock.food = 2000;
  sim.stock.stone = 200;
  return sim;
}

/** Trae una hueste de `n`, elige la postura y deja la partida en el tick en que empieza el choque. */
function aLaBatalla(sim: Sim, n: number, postura: "salir" | "cerrar"): { d: Defensa; id: number } {
  const d = defensaOf(sim)!;
  sim.apply({ type: "defensa", act: "armar", on: true });
  const id = d.llega({ k: "clan", clan: 2 }, 1, n, { nombre: "los Rok", razon: "Por el grano", piedra: 20, mineral: 0, borde: 0 });
  const h = d.hostiles.find((x) => x.id === id)!;
  for (let k = 0; k < 2 * DAY && h.card < 0; k++) sim.step();
  sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf(postura) });
  for (let k = 0; k < 3 * DAY && h.fase !== FaseHostil.Chocan; k++) sim.step();
  return { d, id };
}

const recargar = (sim: Sim, dif?: DificultadId): Sim => {
  const s = loadSim(saveSim(sim));
  registerSystems(s, OPTS(dif));
  return s;
};

describe("guerra, parte 1: la batalla en casa", () => {
  it("P1: guardar a mitad de la batalla y seguir da el mismo stateHash; la batalla es de verdad (bloque con unidades)", () => {
    const corre = (guardar: boolean) => {
      let sim = valle(71, 16, "clasico");
      const { d } = aLaBatalla(sim, 14, "salir");
      expect(d.choqueVivo?.bat).toBeTruthy();
      for (let k = 0; k < 2 * DAY; k++) {
        if (guardar && k === 63) {
          expect(defensaOf(sim)!.choqueVivo?.bat).toBeTruthy();
          sim = recargar(sim, "clasico");
        }
        sim.step();
      }
      return stateHash(sim);
    };
    expect(corre(true)).toBe(corre(false));
  }, 60_000);

  it("P3: mirar (la capa del mapa y los paneles en cada tick) no cambia la partida", () => {
    const corre = (mirar: boolean) => {
      const sim = valle(72, 16, "clasico");
      const { d } = aLaBatalla(sim, 14, "salir");
      for (let k = 0; k < DAY; k++) {
        sim.step();
        if (mirar) {
          d.capa(0);
          d.capa(1);
          d.slow();
          d.vistaGuerra();
          stateHash(sim);
        }
      }
      return stateHash(sim);
    };
    expect(corre(true)).toBe(corre(false));
  }, 60_000);

  it("nadie salta de casilla: en la batalla cada uno anda de a una casilla (o un escalón)", () => {
    for (const postura of ["salir", "cerrar"] as const) {
      const sim = valle(73, 16, "clasico");
      const { d } = aLaBatalla(sim, 14, postura);
      const m = sim.map;
      const ag = sim.agents;
      let antes = Array.from(ag.pos.subarray(0, ag.count));
      let enemigos = new Map<number, number>();
      let vistos = 0;
      for (let k = 0; k < 2 * DAY; k++) {
        sim.step();
        const b = d.choqueVivo?.bat;
        const ahora = Array.from(ag.pos.subarray(0, ag.count));
        if (b) {
          for (let u = 0; u < b.lado.length; u++) {
            const a = b.ag[u];
            if (b.lado[u] === 0 && a >= 0 && ag.activity[a] !== Activity.Dead) {
              const p = antes[a], q = ahora[a];
              const salto = Math.abs(m.xOf(p) - m.xOf(q)) + Math.abs(m.yOf(p) - m.yOf(q)) + Math.abs(m.zOf(p) - m.zOf(q));
              expect(salto, `nuestro ${a} en ${sim.tick}`).toBeLessThanOrEqual(1);
              vistos++;
            }
            if (b.lado[u] === 1 && (b.st[u] === Est.Pelea || b.st[u] === Est.Huye)) {
              const p = enemigos.get(u);
              if (p !== undefined) {
                const q = b.pos[u];
                expect(Math.abs(m.xOf(p) - m.xOf(q)) + Math.abs(m.yOf(p) - m.yOf(q)) + Math.abs(m.zOf(p) - m.zOf(q)), `de ellos ${u}`).toBeLessThanOrEqual(1);
              }
              enemigos.set(u, b.pos[u]);
            }
          }
        } else enemigos = new Map();
        antes = ahora;
      }
      expect(vistos).toBeGreaterThan(0);
    }
  }, 60_000);

  it("P8: la muerte por modo: en Calmo nadie queda con herida de muerte; en Clásico ninguna en el acto; en el acto solo en Desquiciado", () => {
    const cuenta = { calmo: { muerte: 0, acto: 0 }, clasico: { muerte: 0, acto: 0 }, caotico: { muerte: 0, acto: 0 } };
    for (const dif of ["calmo", "clasico", "caotico"] as const)
      for (const seed of [81, 82, 83]) {
        const sim = valle(seed, 16, dif);
        const { d } = aLaBatalla(sim, 30, "salir");
        const vistos = new Set<object>();
        for (let k = 0; k < 2 * DAY; k++) {
          sim.step();
          for (const g of d.choqueVivo?.golpes ?? []) {
            if (vistos.has(g) || g.bando !== 0) continue;
            vistos.add(g);
            if (g.grado === "muerte") cuenta[dif].muerte++;
            if (g.enElActo) cuenta[dif].acto++;
          }
        }
        if (dif === "calmo") expect(sim.agents.activity.subarray(0, sim.agents.count).every((x) => x !== Activity.Dead)).toBe(true);
      }
    expect(cuenta.calmo.muerte).toBe(0);
    expect(cuenta.clasico.acto).toBe(0);
    expect(cuenta.calmo.acto).toBe(0);
    expect(cuenta.clasico.muerte + cuenta.caotico.muerte).toBeGreaterThan(0);
  }, 90_000);

  it("P2: simetría: dos bandos iguales en campo abierto ganan parejo (200 semillas, cada uno entre 42 % y 58 %)", () => {
    const m = new GameMap(48, 48, 1);
    let gana0 = 0, gana1 = 0, parejo = 0;
    for (let s = 0; s < 200; s++) {
      const b = nuevaBatalla(s, 0, Plan.Campo, m, m.idx(24, 24, 0), m.idx(24, 24, 0), m.idx(40, 24, 0), -1);
      const mo = aguanteInicial(0, 0, false, []);
      b.ref0 = m.idx(8, 24, 0); // cada lado corre hacia su lado al romperse
      for (const lado of [0, 1] as const) {
        let e = -1;
        for (let k = 0; k < 16; k++) {
          const x = lado === 0 ? 16 - (k >> 3) : 31 + (k >> 3);
          const y = 20 + (k & 7);
          if (k === 8) e = -1;
          const u = agregar(b, { lado, pos: m.idx(x, y, 0), ag: -1, la: -1, lp: -1, fz: 30 + (k % 3) * 5, arma: 6, arm: 4, st: Est.Pelea }, e, mo);
          e = b.es[u];
        }
      }
      let fin = -1;
      for (let t = 1; t <= BATALLA.topeTicks && fin < 0; t++) {
        pasos(b, m, t);
        if (esPulso(b, t)) {
          const r = pulso(b, m, t, 1234, "clasico");
          if (r.cede >= 0) fin = r.cede;
        }
      }
      if (fin === 0) gana1++;
      else if (fin === 1) gana0++;
      else parejo++;
    }
    const total = gana0 + gana1;
    console.log(`[batalla] simetría 200 semillas: gana 0 ${gana0}, gana 1 ${gana1}, parejo ${parejo}`);
    expect(total).toBeGreaterThan(150);
    expect(gana0 / total).toBeGreaterThanOrEqual(0.42);
    expect(gana0 / total).toBeLessThanOrEqual(0.58);
  }, 60_000);

  it("P9: costo: 24 de los nuestros contra 40 con 500 N0 + 10 000 N1 (el sistema de la batalla: media y máximo por tick)", () => {
    const sim = new Sim({ w: 128, h: 128, d: 3, seed: 91, colonists: 500 });
    const m = sim.map;
    const P = m.w * m.h;
    for (let i = 0; i < P; i++) m.tiles[i] = Tile.Open;
    for (let i = P; i < 3 * P; i++) m.tiles[i] = Tile.Rock;
    for (let y = 54; y <= 74; y++) for (let x = 54; x <= 74; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
    m.tiles[m.idx(64, 64, 0)] = Tile.Stair;
    m.tiles[m.idx(64, 64, 1)] = Tile.Stair;
    m.version++;
    registerSystems(sim, OPTS("clasico"));
    const n1 = sim.freeSpotsNear(64, 64, 0, 4000);
    for (let k = 0; k < 10_000; k++) sim.spawn(n1[k % n1.length], Tier.Simple);
    sim.stock.food = 1e6;
    const d = defensaOf(sim)!;
    d.nivel = "muchos";
    d.elegirGuardia();
    d.guardia = d.guardia.slice(0, 24);
    // El sistema de la batalla, medido aparte (el resto de la simulación no es de esta parte).
    const sistemas = (sim as unknown as { systems: { name: string; run: (s: Sim) => void }[] }).systems;
    const sb = sistemas.find((x) => x.name === "batalla")!;
    const run = sb.run;
    let medir: number[] | null = null;
    sb.run = (s) => {
      if (!medir || !d.choqueVivo?.bat) return run(s);
      const t0 = performance.now();
      run(s);
      medir.push(performance.now() - t0);
    };
    const id = d.llega({ k: "clan", clan: 1 }, 1, 40, { nombre: "los Rok", borde: 0 });
    const h = d.hostiles.find((x) => x.id === id)!;
    for (let k = 0; k < 2 * DAY && h.card < 0; k++) sim.step();
    sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf("salir") });
    for (let k = 0; k < DAY && h.fase !== FaseHostil.Chocan; k++) sim.step();
    expect(d.choqueVivo?.bat).toBeTruthy();
    const base = saveSim(sim);
    let ticks = 0;
    const r = mejorDe({ media: perfLimit(0.8, 3), max: perfLimit(6, 3) }, (c) => {
      const s = c === 0 ? sim : loadSim(base);
      if (c > 0) {
        registerSystems(s, OPTS("clasico"));
        const ss = (s as unknown as { systems: { name: string; run: (x: Sim) => void }[] }).systems.find((x) => x.name === "batalla")!;
        const r0 = ss.run;
        const dd = defensaOf(s)!;
        ss.run = (x) => {
          if (!medir || !dd.choqueVivo?.bat) return r0(x);
          const t0 = performance.now();
          r0(x);
          medir.push(performance.now() - t0);
        };
      }
      medir = [];
      for (let k = 0; k < 600; k++) s.step();
      const ms = medir;
      medir = null;
      ticks = ms.length;
      return { media: ms.reduce((a, x) => a + x, 0) / Math.max(1, ms.length), max: Math.max(0, ...ms) };
    });
    console.log(`[batalla] 24 contra 40 con 500 N0 + 10 000 N1: ${ticks} ticks de batalla; media ${r.media.toFixed(3)} ms, máx ${r.max.toFixed(2)} ms`);
    expect(ticks).toBeGreaterThan(50);
    expect(r.media).toBeLessThan(perfLimit(0.8, 3));
    expect(r.max).toBeLessThan(perfLimit(6, 3));
  }, 120_000);
});

