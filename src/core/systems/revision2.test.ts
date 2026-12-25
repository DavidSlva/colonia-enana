/**
 * Arreglos de la revisión de jugabilidad de la fase 2 (docs/revisiones/fase-2-jugabilidad.md) que tocan la
 * simulación: REV2-01 (recolección de hongos silvestres), REV2-04 (escaleras marcadas y aviso de marcas
 * inaccesibles), REV2-05 (carta y ficha de muerte), REV2-06 (mayúsculas en cartas de crisis) y REV2-07
 * (metas de vida que no se cumplen al llegar).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile, Mark } from "../map";
import { Activity } from "../agents";
import { People } from "../people";
import { lowerFirst } from "../people/people";
import { registerSystems, systemsState, currentTaskLabel, JOB_FORAGE, SKILL_AGRICULTURA, SKILL_MINERIA, tuning } from "./index";
import { kill } from "./needs";
import { TICKS_PER_DAY } from "../calendar";
import { personasFormato3 } from "../testing/personas-viejas";

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};
const forageJobs = (sim: Sim) => {
  const jobs = systemsState(sim)!.jobs;
  let n = 0;
  for (let id = 0; id < jobs.high; id++) if (jobs.target[id] >= 0 && jobs.kind[id] === JOB_FORAGE) n++;
  return n;
};

/** Partida normal (mapa por defecto, 7 colonos) sin director de eventos: el peor caso para la comida. */
function survival(seed: number, days: number, farm: boolean) {
  const sim = new Sim({ seed });
  registerSystems(sim, { events: false });
  // Fase 6f: un bancal de la superficie da ~0,16 por casilla y día después de un ciclo (el bollo, 16 días arriba):
  // para 7 bocas, ~48 casillas y su piedra (antes, 2 casillas daban 16 por día sin trabajo).
  if (farm) {
    sim.stock.stone = 120;
    sim.apply({ type: "farm", x0: 56, y0: 58, x1: 67, y1: 61, z: 0 });
  }
  let maxFoodLate = 0;
  let foraged = 0;
  for (let t = 0; t < days * TICKS_PER_DAY; t++) {
    sim.step();
    if (sim.tick > 6 * TICKS_PER_DAY) maxFoodLate = Math.max(maxFoodLate, sim.stock.food);
    if (sim.tick % 50 === 0) foraged = Math.max(foraged, forageJobs(sim));
  }
  return { sim, maxFoodLate, foraged };
}

describe("REV2-01: recolección de hongos silvestres", () => {
  for (const seed of [11, 2026]) {
    it(`semilla ${seed}: sin órdenes sobrevive 15 días al filo; con huerto deja de recolectar tras la primera cosecha`, () => {
      const bare = survival(seed, 15, false);
      expect(bare.sim.agents.alive).toBe(7);
      expect(bare.sim.cards.filter((c) => c.title.startsWith("Murió"))).toEqual([]);
      expect(bare.foraged).toBeGreaterThan(0);
      // Presión: tras la reserva inicial, nunca más de 3 días de comida.
      expect(bare.maxFoodLate).toBeLessThan(3 * 7);
      expect(bare.sim.log.some((l) => l.includes("recolectar hongos silvestres"))).toBe(true);

      // Con huerto: la recolección cubre hasta la primera cosecha (un ciclo) y después ya nadie sale a recolectar.
      const farmed = survival(seed, 30, true);
      expect(farmed.sim.agents.alive).toBe(7);
      expect(farmed.sim.stock.food).toBeGreaterThan(3 * 7);
      expect(forageJobs(farmed.sim)).toBe(0); // con la cosecha, nadie sale a recolectar
    }, 60_000);
  }

  it("50 semillas sin órdenes: nadie muere antes del día 10", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const sim = new Sim({ w: 64, h: 64, d: 3, seed });
      registerSystems(sim, { events: false });
      run(sim, 10 * TICKS_PER_DAY);
      expect(sim.agents.alive, `semilla ${seed}`).toBe(7);
    }
  }, 120_000);

  it("con la comida casi agotada, recolectar gana a una mina marcada aunque minería tenga prioridad 1", () => {
    const sim = new Sim({ w: 64, h: 64, d: 3, seed: 5 });
    registerSystems(sim, { events: false });
    // Toda la colonia con minería a 1 y agricultura a 3, y una mina enorme en la superficie y abajo.
    run(sim, 2);
    for (let a = 0; a < 7; a++) {
      sim.apply({ type: "priority", agent: a, skill: SKILL_MINERIA, level: 1 });
      sim.apply({ type: "priority", agent: a, skill: SKILL_AGRICULTURA, level: 3 });
    }
    sim.apply({ type: "designate", x0: 0, y0: 0, x1: 63, y1: 63, z: 0, mark: Mark.Dig });
    sim.apply({ type: "designate", x0: 30, y0: 30, x1: 30, y1: 30, z: 0, mark: Mark.Stair });
    sim.apply({ type: "designate", x0: 30, y0: 30, x1: 30, y1: 30, z: 1, mark: Mark.Stair });
    sim.apply({ type: "designate", x0: 20, y0: 20, x1: 40, y1: 40, z: 1, mark: Mark.Dig });
    run(sim, 20 * TICKS_PER_DAY);
    expect(sim.agents.alive).toBe(7);
  }, 60_000);

  it("es un trabajo de agricultura con su etiqueta; marcar la casilla la devuelve al jugador", () => {
    const sim = new Sim({ w: 32, h: 32, d: 2, seed: 3, colonists: 3 });
    const m = sim.map;
    for (let i = 0; i < m.size; i++) m.tiles[i] = m.zOf(i) === 0 ? Tile.Open : Tile.Rock;
    m.tiles[m.idx(20, 16, 0)] = Tile.Fungus;
    m.version++;
    registerSystems(sim, { events: false });
    sim.stock.food = 0;
    for (let a = 0; a < 3; a++) sim.agents.fatigue[a] = 0;
    let id = -1;
    for (let t = 0; t < 200 && id < 0; t++) {
      sim.step();
      id = systemsState(sim)!.jobs.jobAt[m.idx(20, 16, 0)];
    }
    const st = systemsState(sim)!;
    expect(id).toBeGreaterThanOrEqual(0);
    expect(st.jobs.kind[id]).toBe(JOB_FORAGE);
    expect(st.jobs.skill[id]).toBe(SKILL_AGRICULTURA);
    run(sim, 10);
    const who = st.jobs.claim[id];
    expect(who).toBeGreaterThanOrEqual(0);
    expect(["Buscando comida", "Recolectando hongos silvestres"]).toContain(currentTaskLabel(sim, who));
    // El jugador marca la casilla: la recolección se cancela y queda el trabajo de excavar.
    sim.apply({ type: "designate", x0: 20, y0: 16, x1: 20, y1: 16, z: 0, mark: Mark.Dig });
    run(sim, 20);
    const after = st.jobs.jobAt[m.idx(20, 16, 0)];
    if (after >= 0) expect(st.jobs.kind[after]).toBe(Mark.Dig);
    else expect(m.tiles[m.idx(20, 16, 0)]).toBe(Tile.Open); // ya la excavaron
  });

  it("recolectar agota la casilla y da comida (menos en invierno)", () => {
    const sim = new Sim({ w: 32, h: 32, d: 2, seed: 3, colonists: 1 });
    const m = sim.map;
    for (let i = 0; i < m.size; i++) m.tiles[i] = m.zOf(i) === 0 ? Tile.Open : Tile.Rock;
    m.tiles[m.idx(17, 16, 0)] = Tile.Fungus;
    m.version++;
    registerSystems(sim, { events: false });
    sim.stock.food = 0;
    sim.agents.pos[0] = m.idx(16, 16, 0);
    let food = 0;
    for (let t = 0; t < 400 && m.tiles[m.idx(17, 16, 0)] === Tile.Fungus; t++) {
      sim.step();
      food = Math.max(food, sim.stock.food);
    }
    expect(m.tiles[m.idx(17, 16, 0)]).toBe(Tile.Open);
    expect(food + 1).toBeGreaterThanOrEqual(tuning.FORAGE_YIELD[0]); // puede haber comido ya 1
    expect(tuning.FORAGE_YIELD[3]).toBeLessThan(tuning.FORAGE_YIELD[0]);
  });
});

describe("REV2-04: escaleras marcadas y marcas inaccesibles", () => {
  function flat(colonists = 3) {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 4, colonists });
    const m = sim.map;
    for (let i = 0; i < m.size; i++) m.tiles[i] = m.zOf(i) === 0 ? Tile.Open : Tile.Rock;
    m.version++;
    registerSystems(sim, { events: false });
    sim.stock.food = 100000;
    return { sim, m };
  }

  it("marcar una sala encima de una escalera marcada conserva la escalera y la sala se cava", () => {
    const { sim, m } = flat();
    sim.apply({ type: "designate", x0: 16, y0: 16, x1: 16, y1: 16, z: 0, mark: Mark.Stair });
    sim.apply({ type: "designate", x0: 16, y0: 16, x1: 16, y1: 16, z: 1, mark: Mark.Stair });
    sim.apply({ type: "designate", x0: 14, y0: 14, x1: 18, y1: 18, z: 1, mark: Mark.Dig });
    expect(m.marks[m.idx(16, 16, 1)]).toBe(Mark.Stair);
    expect(m.marks[m.idx(14, 14, 1)]).toBe(Mark.Dig);
    let t = 0;
    const roomDone = () => {
      for (let y = 14; y <= 18; y++) for (let x = 14; x <= 18; x++) if (m.tiles[m.idx(x, y, 1)] === Tile.Rock) return false;
      return true;
    };
    for (; t < 3000 && !roomDone(); t++) {
      sim.step();
      for (let a = 0; a < sim.agents.count; a++) sim.agents.fatigue[a] = 0;
    }
    expect(roomDone()).toBe(true);
    expect(t).toBeLessThan(3000);
    expect(m.tiles[m.idx(16, 16, 1)]).toBe(Tile.Stair);
  });

  it("marcas sin acceso: aviso en el registro antes de 1300 ticks, y no si hay acceso", () => {
    const { sim } = flat();
    sim.apply({ type: "designate", x0: 10, y0: 10, x1: 14, y1: 14, z: 2, mark: Mark.Dig });
    let warnAt = -1;
    for (let t = 0; t < 1300 && warnAt < 0; t++) {
      sim.step();
      if (sim.log.some((l) => l.startsWith("Nadie puede llegar a lo marcado en el nivel −2"))) warnAt = sim.tick;
    }
    expect(warnAt).toBeGreaterThan(0);
    expect(warnAt).toBeLessThan(1300);

    const ok = flat().sim;
    ok.apply({ type: "designate", x0: 2, y0: 2, x1: 30, y1: 30, z: 0, mark: Mark.Stair });
    ok.apply({ type: "designate", x0: 2, y0: 2, x1: 30, y1: 30, z: 0, mark: Mark.None });
    ok.apply({ type: "designate", x0: 16, y0: 16, x1: 16, y1: 16, z: 0, mark: Mark.Stair });
    ok.apply({ type: "designate", x0: 16, y0: 16, x1: 16, y1: 16, z: 1, mark: Mark.Stair });
    ok.apply({ type: "designate", x0: 14, y0: 14, x1: 18, y1: 18, z: 1, mark: Mark.Dig });
    run(ok, 2500);
    expect(ok.log.some((l) => l.startsWith("Nadie puede llegar"))).toBe(false);
  });
});

describe("REV2-05: carta y ficha de muerte", () => {
  it("la muerte abre una carta mala con la causa y la ficha la muestra; con 0 vivos, fin de capítulo", () => {
    const sim = new Sim({ w: 32, h: 32, d: 2, seed: 7, colonists: 2 });
    registerSystems(sim, { events: false });
    run(sim, 5);
    const st = systemsState(sim)!;
    const people = sim.people as People;
    const pid = sim.agents.nameId[0];
    kill(sim, st, 0, "hambre");
    const card = sim.cards.find((c) => c.title === `Murió ${sim.names[pid]}`)!;
    expect(card).toBeDefined();
    expect(card.gravity).toBe("mala");
    expect(card.personId).toBe(pid);
    expect(card.text).toContain("hambre");
    expect(card.cause).toContain("hambre");
    run(sim, 20);
    const death = people.card(pid).death!;
    expect(death.cause).toBe("hambre");
    expect(death.text).toBe("Murió de hambre el día 1 de primavera.");
    expect(people.card(sim.agents.nameId[1]).death).toBeUndefined();
    // Se guarda con la partida.
    const back = People.deserialize(people.serialize(), sim);
    expect(back.card(pid).death).toEqual(death);
    kill(sim, st, 1, "una prueba");
    expect(sim.cards.some((c) => c.title === "Fin de un capítulo" && c.gravity === "amenaza")).toBe(true);
  });

  it("nombra a quienes lloran al muerto", () => {
    const sim = new Sim({ w: 32, h: 32, d: 2, seed: 7, colonists: 3 });
    registerSystems(sim, { events: false });
    const people = sim.people as People;
    const [p, q] = [sim.agents.nameId[0], sim.agents.nameId[1]];
    people.adjustOpinion(p, q, 100);
    people.adjustOpinion(q, p, 100);
    kill(sim, systemsState(sim)!, 0, "hambre");
    const card = sim.cards.find((c) => c.title.startsWith("Murió"))!;
    expect(card.text).toContain(sim.names[q]);
  });

  it("un guardado de personas de formato 1 (sin datos de muerte) se sigue leyendo", () => {
    const sim = new Sim({ w: 32, h: 32, d: 2, seed: 7, colonists: 2 });
    registerSystems(sim, { events: false });
    const people = sim.people as People;
    // Desde la pesca (personas FORMAT 4) las columnas por oficio llevan un dato más: se arma primero el de formato 3,
    // con las columnas de antes, y de ahí el de formato 1 (decisión "La pesca por su cuenta").
    const buf = personasFormato3(people.serialize());
    // Formato 1: sin las dos últimas columnas (deathTick i32, deathCause u8), cada una con su largo y relleno.
    const n = people.count;
    const cut = 4 + ((n * 4 + 3) & ~3) + 4 + ((n + 3) & ~3);
    const v1 = buf.slice(0, buf.byteLength - cut);
    new DataView(v1).setUint32(4, 1, true);
    const back = People.deserialize(v1, sim);
    expect(back.card(0).name).toBe(people.card(0).name);
    expect(back.card(0).death).toBeUndefined();
  });
});

describe("REV2-06: nombres con mayúscula en las cartas", () => {
  it("lowerFirst baja solo la primera letra y respeta los nombres propios", () => {
    expect(lowerFirst("Durmió sobre la piedra pelada", ["Ivar Hondo"])).toBe("durmió sobre la piedra pelada");
    expect(lowerFirst("Murió Ivar Hondo, de su sangre", ["Ivar Hondo"])).toBe("murió Ivar Hondo, de su sangre");
    expect(lowerFirst("Ivar Hondo lo insultó", ["Ivar Hondo"])).toBe("Ivar Hondo lo insultó");
  });

  it("la carta de crisis por la muerte de un familiar conserva el nombre del muerto", () => {
    const sim = new Sim({ w: 32, h: 32, d: 2, seed: 9, colonists: 3 });
    registerSystems(sim, { events: false });
    const people = sim.people as People;
    const p = sim.agents.nameId[0];
    const other = sim.agents.nameId[1];
    for (let k = 0; k < 3; k++) people.addThought(p, "murio_familiar", other);
    expect(people.forceBreak(p)).toBe(true);
    const card = sim.cards.find((c) => c.personId === p && c.gravity === "mala")!;
    expect(card.text).toContain(sim.names[other]);
  });
});

describe("REV2-07: metas de vida que no se cumplen al llegar", () => {
  it("en 50 semillas ninguna meta se cumple antes del día 3", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const sim = new Sim({ w: 32, h: 32, d: 3, seed });
      registerSystems(sim, { events: false });
      sim.stock.food = 1000;
      for (let t = 0; t < 3 * TICKS_PER_DAY; t++) {
        sim.step();
        if (t % 200 === 0) for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] !== Activity.Dead) sim.agents.fatigue[a] = 0;
      }
      expect(sim.cards.filter((c) => c.title === "Una meta cumplida"), `semilla ${seed}`).toEqual([]);
    }
  }, 120_000);
});
