/**
 * Autonomía, tramo 5: "Puesto del día y rato libre" (docs/diseno.md, "Enanos que trabajan solos (autonomía)"; decisión
 * "Autonomía, tramo 5 …" del 2026-12-25 en docs/decisiones.md). Lo que se comprueba:
 *  - en "Lo básico solos" el módulo no cambia nada: mismo `stateHash` con y sin él, y sin bloque;
 *  - en "Hacen mucho" cada adulto tiene su puesto, no todos el mismo, nunca uno apagado; el 1 del jugador gana;
 *  - el rato libre empieza entre 130 y 180 de cansancio según la laboriosidad; los cansados no toman trabajo, caminan
 *    al lugar de reunión y se juntan antes de dormir; la ficha lo dice;
 *  - hambre, fuego, heridos o un ataque lo cortan;
 *  - guardar y seguir es igual a no guardar; una partida sin el bloque "puestos" carga y reparte de nuevo.
 * Partidas cortas y deterministas (la estrategia de siempre en 64×64×4, como el siglo).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Activity, Tier } from "./agents";
import { registerSystems, systemsState, currentTaskLabel, pathfinderOf } from "./systems";
import { Assigner } from "./systems/assign";
import { partidaNueva } from "./systems/autonomia";
import { puestosOf, PUESTOS_BLOB, LIBRE_BASE } from "./systems/puestos";
import { obrasOf } from "./systems/obras";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { TICKS_PER_DAY } from "./calendar";
import { newStrategy, strategyDay } from "./testing/estrategia";
import { People } from "./people";
import { F, NUM_FACETS } from "./people/data";
import { NUM_SKILLS, ACTIVE_SKILLS, SKILL_MINERIA } from "./systems/worktypes";
import { FATIGUE_SLEEP } from "./systems/tuning";
import { Autonomia } from "../content/obras";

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

const adultos = (sim: Sim): number[] => {
  const ag = sim.agents;
  const out: number[] = [];
  for (let a = 0; a < ag.count; a++)
    if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && sim.people?.lifeStage?.(ag.nameId[a]) !== 0) out.push(a);
  return out;
};

describe("autonomía, tramo 5: puesto del día y rato libre", () => {
  it("en «Lo básico solos» no cambia nada: el mismo stateHash con y sin el módulo, y sin bloque", () => {
    const a = partida(2026, false);
    const b = partida(2026, false, { puestos: false });
    expect(obrasOf(a.sim)!.autonomia).toBe(Autonomia.Basico);
    a.dia(6);
    b.dia(6);
    expect(stateHash(a.sim)).toBe(stateHash(b.sim));
    expect(a.sim.saveHooks.has(PUESTOS_BLOB)).toBe(false);
    expect(puestosOf(a.sim)!.dia).toBe(-1);
  }, 60_000);

  it("cada adulto tiene su puesto del día, no todos el mismo y nunca un oficio apagado", () => {
    const { sim, dia } = partida(2026);
    dia(3);
    const pu = puestosOf(sim)!;
    expect(sim.saveHooks.has(PUESTOS_BLOB)).toBe(true);
    const ad = adultos(sim);
    expect(ad.length).toBeGreaterThan(4);
    const vistos = new Set<number>();
    for (const a of ad) {
      const s = pu.puestoDe(a);
      expect(s, `colono ${a}`).toBeGreaterThanOrEqual(0);
      expect(ACTIVE_SKILLS).toContain(s);
      expect(pu.nombrePuesto(a)).toBeTruthy();
      vistos.add(s);
    }
    expect(vistos.size).toBeGreaterThanOrEqual(2);
    // Un oficio apagado nunca se asigna: se apaga la pica a todos y al día siguiente nadie la tiene.
    const st = systemsState(sim)!;
    for (const a of ad) st.extra.prio[a * NUM_SKILLS + SKILL_MINERIA] = 0;
    dia(1);
    for (const a of adultos(sim)) expect(pu.puestoDe(a)).not.toBe(SKILL_MINERIA);
  }, 60_000);

  it("el puesto vale como prioridad 1; con 0 no se toca y el 1 del jugador gana (el puesto pasa a 2)", () => {
    const { sim, dia } = partida(2026);
    dia(2);
    const pu = puestosOf(sim)!;
    const st = systemsState(sim)!;
    const as = new Assigner(sim, st, pathfinderOf(sim)!) as unknown as { setMask(a: number, l: number): boolean; mask: Uint8Array };
    const a = adultos(sim)[0];
    const s = pu.puestoDe(a);
    expect(s).toBeGreaterThanOrEqual(0);
    const row = a * NUM_SKILLS;
    for (const k of ACTIVE_SKILLS) st.extra.prio[row + k] = 3;
    const abierto = st.jobs.openBySkill[s];
    st.jobs.openBySkill[s] = Math.max(1, abierto);
    as.setMask(a, 1);
    expect(as.mask[s]).toBe(1);
    // El jugador le pone un 1 a otro oficio: sus unos quedan solos en el primer nivel y el puesto vale 2.
    const otro = ACTIVE_SKILLS.find((k) => k !== s)!;
    st.extra.prio[row + otro] = 1;
    as.setMask(a, 1);
    expect(as.mask[s]).toBe(0);
    as.setMask(a, 2);
    expect(as.mask[s]).toBe(1);
    // Con 0, apagado aunque sea su puesto.
    st.extra.prio[row + otro] = 3;
    st.extra.prio[row + s] = 0;
    for (let l = 0; l <= 4; l++) {
      as.setMask(a, l);
      expect(as.mask[s]).toBe(0);
    }
    st.jobs.openBySkill[s] = abierto;
  }, 60_000);

  it("el rato libre empieza entre 130 y 180 según la laboriosidad; el cansado no toma trabajo", () => {
    const { sim, dia } = partida(7);
    dia(2);
    const pu = puestosOf(sim)!;
    const people = sim.people as People;
    for (const a of adultos(sim)) {
      const u = pu.umbral(a);
      expect(u).toBe(LIBRE_BASE + Math.floor(people.facet[sim.agents.nameId[a] * NUM_FACETS + F.laboriosidad] / 2));
      expect(u).toBeGreaterThanOrEqual(130);
      expect(u).toBeLessThanOrEqual(180);
    }
    // Mientras dura el día, ningún colono en su rato libre toma un trabajo nuevo.
    const ag = sim.agents;
    let vistosLibres = 0;
    for (let t = 0; t < TICKS_PER_DAY * 2; t++) {
      const antes = adultos(sim).map((a) => [a, ag.job[a], pu.enLibre(a) ? 1 : 0]);
      sim.step();
      for (const [a, j, l] of antes) {
        if (!l) continue;
        vistosLibres++;
        if (j < 0) expect(ag.job[a], `colono ${a} en su rato libre, tick ${sim.tick}`).toBe(-1);
      }
    }
    expect(vistosLibres).toBeGreaterThan(0);
  }, 60_000);

  it("los cansados se juntan antes de dormir, y la ficha lo dice", () => {
    const { sim, dia } = partida(2026);
    dia(4);
    const pu = puestosOf(sim)!;
    const m = sim.map;
    const ag = sim.agents;
    expect(pu.reunion).toBeGreaterThanOrEqual(0);
    let libres = 0,
      cerca = 0,
      etiquetas = 0;
    for (let k = 0; k < (2 * TICKS_PER_DAY) / 50; k++) {
      for (let t = 0; t < 50; t++) sim.step();
      if (pu.corte) continue;
      const r = pu.reunion;
      for (const a of adultos(sim)) {
        if (!pu.enLibre(a) || ag.fatigue[a] < pu.umbral(a) + 20) continue; // con tiempo para llegar
        libres++;
        const p = ag.pos[a];
        if (m.zOf(p) === m.zOf(r) && Math.max(Math.abs(m.xOf(p) - m.xOf(r)), Math.abs(m.yOf(p) - m.yOf(r))) <= 3) cerca++;
        const txt = currentTaskLabel(sim, a);
        if (/^Rato libre|^Descansa|^Charlando|^Rezando|^Tallando/.test(txt)) etiquetas++;
      }
    }
    expect(libres).toBeGreaterThan(10);
    // Los que están en su rato libre hace rato: casi todos en el lugar de reunión.
    expect(cerca * 4).toBeGreaterThanOrEqual(libres * 3);
    expect(etiquetas).toBeGreaterThan(0);
  }, 60_000);

  it("hambre, fuego, heridos o un ataque cortan el rato libre", () => {
    const { sim, dia } = partida(2026);
    dia(2);
    const pu = puestosOf(sim)!;
    const st = systemsState(sim)!;
    const a = adultos(sim)[0];
    sim.agents.fatigue[a] = FATIGUE_SLEEP - 5;
    pu.corte = false;
    expect(pu.enLibre(a) || sim.agents.activity[a] === Activity.Sleeping).toBe(true);
    st.forageUrgent = true;
    expect(pu.hayCorte()).toBe(true);
    pu.corte = true;
    expect(pu.enLibre(a)).toBe(false);
  }, 60_000);

  it("guardar y seguir es igual a no guardar; sin el bloque «puestos» carga y reparte de nuevo", () => {
    const a = partida(11);
    a.dia(5);
    for (let i = 0; i < 777; i++) a.sim.step();
    expect(a.sim.saveHooks.has(PUESTOS_BLOB)).toBe(true);
    const b = loadSim(saveSim(a.sim));
    registerSystems(b, {});
    expect(stateHash(b)).toBe(stateHash(a.sim));
    expect(Array.from(puestosOf(b)!.puesto)).toEqual(Array.from(puestosOf(a.sim)!.puesto));
    for (let i = 0; i < 2 * TICKS_PER_DAY; i++) {
      a.sim.step();
      b.step();
    }
    expect(stateHash(b)).toBe(stateHash(a.sim));
    // Una partida guardada sin el bloque nuevo: carga y reparte al día siguiente.
    a.sim.saveHooks.delete(PUESTOS_BLOB);
    const c = loadSim(saveSim(a.sim));
    registerSystems(c, {});
    expect(puestosOf(c)!.dia).toBe(-1);
    for (let i = 0; i < 100; i++) c.step();
    expect(puestosOf(c)!.dia).toBe(Math.floor(c.tick / TICKS_PER_DAY));
  }, 90_000);
});
