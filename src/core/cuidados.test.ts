/**
 * Obras sin piedra (decisión "Obras sin piedra: caminos, salas y lo gastado" del 2026-12-25; David: "Las tres"). Lo que
 * se comprueba:
 *  - en "Lo básico solos" nada cambia: el mismo `stateHash` con y sin los cuidados, sin bloque ni trabajos;
 *  - en "Hacen mucho" el suelo se gasta con el paso y se repone (asentar o apisonar, con la causa en la ficha), y los
 *    jergones se mullen;
 *  - una pieza de sala gastada deja la sala descuidada (molestia del confort) y repasarla la repone;
 *  - la herramienta gastada de quien está libre se afila: vuelve a servir y lo que dura como máximo baja;
 *  - con hambre (el freno de las salas y los quehaceres) no se ponen cuidados nuevos, y comparten el cupo de los libres;
 *  - guardar y seguir es igual a no guardar.
 * Partidas cortas y deterministas (la estrategia de siempre en 64×64×4, como los quehaceres).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { registerSystems, systemsState } from "./systems";
import { partidaNueva } from "./systems/autonomia";
import { cuidadosOf, CUIDADOS_BLOB } from "./systems/cuidados";
import { quehaceresOf, esQuehacer } from "./systems/quehaceres";
import { salasOf } from "./systems/salas";
import { cavaOf } from "./systems/cava";
import { elaboracionOf } from "./elaboracion";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { TICKS_PER_DAY } from "./calendar";
import { newStrategy, strategyDay } from "./testing/estrategia";
import { JOB_AFILAR, JOB_ASENTAR, JOB_MULLIR, JOB_REPASAR } from "./systems/worktypes";
import { QUEHACERES_MAX } from "../content/quehaceres";
import { GASTE_PIDE, PIEZA_GASTADA, FILO_VUELVE } from "../content/cuidados";
import { Activity } from "./agents";

type Opts = Parameters<typeof registerSystems>[1];

function partida(seed: number, nueva = true, opts: Opts = {}): { sim: Sim; dia: (n: number) => void } {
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
  return { sim, dia };
}

const CUIDADOS_K = [JOB_ASENTAR, JOB_REPASAR, JOB_MULLIR, JOB_AFILAR];

function trabajosDe(sim: Sim, kinds: readonly number[]): number[] {
  const jobs = systemsState(sim)!.jobs;
  const out: number[] = [];
  for (let id = 0; id < jobs.high; id++) if (jobs.target[id] >= 0 && kinds.includes(jobs.kind[id])) out.push(id);
  return out;
}

/** Cuenta lo terminado de cada cuidado y guarda la primera etiqueta. */
function contar(sim: Sim): { n: Map<number, number>; etiqueta: Map<number, string> } {
  const st = systemsState(sim)!;
  const n = new Map<number, number>();
  const etiqueta = new Map<number, string>();
  for (const k of CUIDADOS_K) {
    const prev = st.jobs.custom[k]!;
    st.jobs.custom[k] = {
      ...prev,
      complete: (id, t, a) => {
        n.set(k, (n.get(k) ?? 0) + 1);
        if (!etiqueta.has(k)) etiqueta.set(k, prev.labelAt ? prev.labelAt(true, t) : prev.label(true));
        prev.complete(id, t, a);
      },
    };
  }
  return { n, etiqueta };
}

describe("obras sin piedra: caminos, salas y lo gastado", () => {
  it("en «Lo básico solos» no cambia nada: el mismo stateHash con y sin los cuidados, sin bloque ni trabajos", () => {
    const a = partida(2026, false);
    const b = partida(2026, false, { cuidados: false });
    a.dia(8);
    b.dia(8);
    expect(stateHash(a.sim)).toBe(stateHash(b.sim));
    expect(a.sim.saveHooks.has(CUIDADOS_BLOB)).toBe(false);
    expect(trabajosDe(a.sim, CUIDADOS_K).length).toBe(0);
  }, 60_000);

  it("el suelo se gasta con el paso y se repone; los jergones se mullen; la ficha dice qué y por qué", () => {
    const { sim, dia } = partida(2026);
    const { n, etiqueta } = contar(sim);
    dia(40);
    const c = cuidadosOf(sim)!;
    expect(sim.saveHooks.has(CUIDADOS_BLOB)).toBe(true);
    expect(c.suelo.size).toBeGreaterThan(0);
    expect(n.get(JOB_ASENTAR) ?? 0).toBeGreaterThan(0);
    expect(etiqueta.get(JOB_ASENTAR)).toMatch(/^(Asentando una losa: la aflojaron los pasos|Apisonando .+: el paso lo ahondó)$/);
    expect(n.get(JOB_MULLIR) ?? 0).toBeGreaterThan(0);
    expect(etiqueta.get(JOB_MULLIR)).toMatch(/^Mullendo un jergón: quedó aplastado de dormir$/);
    // Asentar deja la casilla sin desgaste.
    const [i] = [...c.suelo.keys()];
    c.suelo.set(i, GASTE_PIDE * 2);
    c.asentado(i);
    expect(c.suelo.has(i)).toBe(false);
  }, 120_000);

  it("una pieza de sala gastada deja la sala descuidada (molestia del confort); repasarla la repone", () => {
    const { sim, dia } = partida(2026);
    dia(40);
    const sa = salasOf(sim)!;
    const c = cuidadosOf(sim)!;
    const p = sa.piezas[0];
    expect(p).toBeDefined();
    const s = cavaOf(sim)!.salas.find((x) => x.id === p.sala)!;
    c.pieza.set(p.id, PIEZA_GASTADA);
    expect(c.descuidada(s.id, s.celdas)).toBe(true);
    expect(sa.confort(s, false).mol).toContain("gastado");
    c.repasado(p.pos);
    expect(c.pieza.has(p.id)).toBe(false);
  }, 120_000);

  it("la herramienta gastada de quien está libre se afila: vuelve a servir y lo que dura como máximo baja", () => {
    const { sim, dia } = partida(2026);
    dia(30);
    const e = elaboracionOf(sim)!;
    const c = cuidadosOf(sim)!;
    const ag = sim.agents;
    let a = -1;
    for (let x = 0; x < ag.count; x++) if (ag.activity[x] !== Activity.Dead && e.piezaDe(x) >= 0) a = x;
    expect(a).toBeGreaterThanOrEqual(0);
    const k = e.piezaDe(a);
    e.dur[k] = Math.floor((e.max[k] * 30) / 100);
    expect(e.tramo(k)).toBe(2);
    const max = e.max[k];
    c.afilado(a);
    expect(e.max[k]).toBeLessThan(max);
    expect(e.dur[k]).toBeGreaterThanOrEqual(Math.floor((e.max[k] * FILO_VUELVE) / 100));
    expect(e.tramo(k)).toBeLessThan(2);
  }, 120_000);

  it("con hambre no se ponen cuidados nuevos; con los quehaceres no pasan del cupo de los libres", () => {
    const { sim, dia } = partida(2026);
    dia(25);
    const c = cuidadosOf(sim)!;
    const q = quehaceresOf(sim)!;
    const st = systemsState(sim)!;
    const sueltos = () => {
      let n = 0;
      for (let id = 0; id < st.jobs.high; id++) if (st.jobs.target[id] >= 0 && esQuehacer(st.jobs.kind[id]) && st.jobs.claim[id] < 0) n++;
      return n;
    };
    const antes = sueltos();
    c.trabajos();
    expect(sueltos()).toBeLessThanOrEqual(Math.max(antes, Math.min(QUEHACERES_MAX, q.libres())));
    for (const id of trabajosDe(sim, CUIDADOS_K)) if (st.jobs.claim[id] < 0) st.jobs.remove(id);
    const comida = sim.stock.food;
    sim.stock.food = 0;
    for (const i of c.suelo.keys()) c.suelo.set(i, GASTE_PIDE * 3);
    c.trabajos();
    expect(trabajosDe(sim, CUIDADOS_K).filter((id) => st.jobs.claim[id] < 0).length).toBe(0);
    sim.stock.food = comida;
  }, 120_000);

  it("guardar y seguir es igual a no guardar", () => {
    const a = partida(7);
    a.dia(30);
    for (let i = 0; i < 777; i++) a.sim.step();
    expect(a.sim.saveHooks.has(CUIDADOS_BLOB)).toBe(true);
    expect(cuidadosOf(a.sim)!.suelo.size).toBeGreaterThan(0);
    const b = loadSim(saveSim(a.sim));
    registerSystems(b, {});
    expect(stateHash(b)).toBe(stateHash(a.sim));
    for (let t = 0; t < 3 * TICKS_PER_DAY; t++) {
      a.sim.step();
      b.step();
    }
    expect(stateHash(b)).toBe(stateHash(a.sim));
  }, 120_000);
});
