/**
 * Muros de verdad, parte 5 (decisión "Muros de verdad, parte 5" del 2026-12-26 en docs/decisiones.md; decisión 2 de David
 * en la propuesta "Muros y casas"): cada muro y losa guarda su era, y desde "Hacen mucho" los enanos renuevan solos las
 * casas viejas al cambiar de era, una por una, cuando sobran piedra y manos. Lo que se comprueba:
 *  - en «Lo básico solos» nada cambia: el mismo `stateHash` con y sin la renovación, y sin bloque;
 *  - desde «Hacen mucho» se renueva una casa entera (la más vieja primero), con su piedra y el aviso al terminar;
 *  - con el freno de los quehaceres (hambre, comida bajo la meta) o sin piedra de sobra no se empieza nada;
 *  - guardar a mitad de la renovación y seguir es igual a no guardar;
 *  - el bloque "construir" de antes (sin eras) carga con la era de la colonia para lo que ya estaba.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { registerSystems, systemsState } from "./systems";
import { partidaNueva, PIEDRA_RESERVA } from "./systems/autonomia";
import { construirOf } from "./systems/construir";
import { renovarOf, RENOVAR_BLOB } from "./systems/renovar";
import { salasOf } from "./systems/salas";
import { erasOf } from "./eras";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { TICKS_PER_DAY } from "./calendar";
import { newStrategy, strategyDay } from "./testing/estrategia";
import { JOB_RENOVAR } from "./systems/worktypes";

type Opts = Parameters<typeof registerSystems>[1];

/** Una partida de prueba con dos casas de piedra viva (era 0) levantadas en la superficie, junto a donde está la gente. */
function partida(seed: number, nueva = true, opts: Opts = {}) {
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10 });
  registerSystems(sim, opts);
  if (nueva) partidaNueva(sim);
  const s = newStrategy();
  const dia = (n: number) => {
    for (let d = 0; d < n; d++) {
      strategyDay(sim, s);
      for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    }
  };
  return { sim, dia, s };
}

/** Pone dos casas de 5 × 5 (puerta al sur) en la superficie, de era `e`, despejando antes su lugar. */
function casas(sim: Sim, e = 0): number[][] {
  const m = sim.map, c = construirOf(sim)!;
  const out: number[][] = [];
  for (const [x0, y0] of [[20, 20], [30, 20]]) {
    for (let y = y0 - 1; y <= y0 + 5; y++)
      for (let x = x0 - 1; x <= x0 + 5; x++) {
        const i = m.idx(x, y, 0);
        if (m.marks[i]) m.clearMark(i);
        if (m.tiles[i] !== Tile.Open) m.setTile(i, Tile.Open);
      }
    const casa: number[] = [];
    for (let y = y0; y <= y0 + 4; y++)
      for (let x = x0; x <= x0 + 4; x++) {
        if (!(x === x0 || x === x0 + 4 || y === y0 || y === y0 + 4) || (x === x0 + 2 && y === y0 + 4)) continue;
        const i = m.idx(x, y, 0);
        m.setTile(i, Tile.Rock);
        c.muros.add(i);
        c.ponerEra(i, e);
        casa.push(i);
      }
    c.version++;
    out.push(casa);
  }
  return out;
}

const erasDe = (sim: Sim, casa: number[]) => casa.map((i) => construirOf(sim)!.eraObra(i));

function trabajos(sim: Sim): number {
  const jobs = systemsState(sim)!.jobs;
  let n = 0;
  for (let id = 0; id < jobs.high; id++) if (jobs.target[id] >= 0 && jobs.kind[id] === JOB_RENOVAR) n++;
  return n;
}

/** Sube la era de la colonia (solo el número: lo que mira la renovación) y deja piedra de sobra. */
function aLaEra(sim: Sim, e: number, piedra = 200) {
  erasOf(sim)!.st.era = e;
  sim.stock.stone = Math.max(sim.stock.stone, piedra);
}

describe("muros de verdad, parte 5: la era de cada obra y la renovación", () => {
  it("en «Lo básico solos» no cambia nada: el mismo stateHash con y sin la renovación, y sin bloque", () => {
    const a = partida(2026, false), b = partida(2026, false, { renovar: false });
    for (const p of [a, b]) { p.dia(1); casas(p.sim); aLaEra(p.sim, 2); }
    a.dia(4);
    b.dia(4);
    expect(stateHash(a.sim)).toBe(stateHash(b.sim));
    expect(a.sim.saveHooks.has(RENOVAR_BLOB)).toBe(false);
    expect(trabajos(a.sim)).toBe(0);
  }, 60_000);

  it("desde «Hacen mucho» renuevan una casa entera y después la otra, con su piedra y el aviso", () => {
    const p = partida(2026);
    p.dia(1);
    const [c1, c2] = casas(p.sim);
    expect(erasDe(p.sim, c1).every((e) => e === 0)).toBe(true);
    p.dia(1);
    expect(trabajos(p.sim)).toBe(0); // en la misma era no hay nada viejo
    aLaEra(p.sim, 2);
    const r = renovarOf(p.sim)!;
    const dichos: string[] = [];
    const say = p.sim.say.bind(p.sim);
    p.sim.say = (m: string) => { dichos.push(m); say(m); };
    // Mientras dura la primera casa, la segunda espera entera (una por una).
    let vistaMitad = false;
    for (let k = 0; k < 20 * 48 && !erasDe(p.sim, c1).every((e) => e === 2); k++) {
      if (k % 48 === 0) strategyDay(p.sim, p.s);
      for (let t = 0; t < TICKS_PER_DAY / 48; t++) p.sim.step();
      p.sim.stock.stone = Math.max(p.sim.stock.stone, 200);
      const e1 = erasDe(p.sim, c1);
      if (e1.some((e) => e === 2) && e1.some((e) => e === 0)) vistaMitad = true;
      if (!e1.every((e) => e === 2)) expect(erasDe(p.sim, c2).every((e) => e === 0)).toBe(true);
    }
    expect(erasDe(p.sim, c1).every((e) => e === 2)).toBe(true);
    expect(vistaMitad).toBe(true);
    expect(p.sim.saveHooks.has(RENOVAR_BLOB)).toBe(true);
    for (let d = 0; d < 20 && !erasDe(p.sim, c2).every((e) => e === 2); d++) { p.dia(1); p.sim.stock.stone = Math.max(p.sim.stock.stone, 200); }
    expect(erasDe(p.sim, c2).every((e) => e === 2)).toBe(true);
    p.dia(1);
    expect(dichos.filter((l) => l.includes("Renovaron")).length).toBe(2); // una por casa
    expect(dichos.find((l) => l.includes("Renovaron"))).toMatch(/casa/);
    expect(r.grupo.length).toBe(0);
    expect(trabajos(p.sim)).toBe(0);
  }, 120_000);

  it("con el freno de los quehaceres o sin piedra de sobra no se empieza nada", () => {
    const p = partida(2026);
    p.dia(1);
    casas(p.sim);
    aLaEra(p.sim, 2, 0);
    p.sim.stock.stone = PIEDRA_RESERVA; // sin sobrante
    for (let t = 0; t < TICKS_PER_DAY; t++) p.sim.step();
    expect(trabajos(p.sim)).toBe(0);
    const sa = salasOf(p.sim)!;
    const frenada = sa.frenada.bind(sa);
    sa.frenada = () => true;
    p.sim.stock.stone = 200;
    for (let t = 0; t < TICKS_PER_DAY; t++) p.sim.step();
    expect(trabajos(p.sim)).toBe(0);
    sa.frenada = frenada;
  }, 60_000);

  it("guardar a mitad de la renovación y seguir es igual a no guardar", () => {
    const a = partida(77);
    a.dia(1);
    casas(a.sim);
    aLaEra(a.sim, 3);
    a.dia(1);
    for (let i = 0; i < 777; i++) a.sim.step();
    expect(renovarOf(a.sim)!.grupo.length).toBeGreaterThan(0);
    const b = loadSim(saveSim(a.sim));
    registerSystems(b, {});
    expect(stateHash(b)).toBe(stateHash(a.sim));
    for (let t = 0; t < 3 * TICKS_PER_DAY; t++) {
      a.sim.step();
      b.step();
    }
    expect(stateHash(b)).toBe(stateHash(a.sim));
  }, 120_000);

  it("el bloque «construir» de antes (sin eras) carga con la era de la colonia para lo que ya estaba", () => {
    const p = partida(2026);
    p.dia(1);
    const [c1] = casas(p.sim);
    aLaEra(p.sim, 1);
    // Sin ninguna era guardada (como una partida de antes de la parte 5), el bloque va en el formato de antes.
    construirOf(p.sim)!.eraDe.clear();
    const q = loadSim(saveSim(p.sim));
    registerSystems(q, {});
    q.step();
    expect(erasDe(q, c1).every((e) => e === 1)).toBe(true);
  }, 60_000);
});
