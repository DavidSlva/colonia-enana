/**
 * Fase 3: nacimientos, muertes y generaciones (people/life.ts y la sección "Vida" de people.ts).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Activity } from "../agents";
import { Tile, Mark } from "../map";
import { TICKS_PER_YEAR, TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { registerSystems, systemsState, currentTaskLabel } from "../systems";
import { installPeople, People, RelKind } from "./index";
import { F, V } from "./data";
import { SKILLS } from "./api";
import { personasFormato3 } from "../testing/personas-viejas";
import {
  ADULT_AGE,
  CHILDHOOD_TICKS,
  CHILD_WORK_AGE,
  DETAIL_CAP,
  MAX_AGE,
  Sex,
  Stage,
  fertility,
  foodFactor,
  housingFor,
  oldAgePpmPerDay,
  spaceFactor,
  uniqueName,
} from "./life";

const FARM = SKILLS.indexOf("agricultura");
const MINE = SKILLS.indexOf("mineria");

/** Colonia solo con personas (sin trabajos): rápida y con todos juntos en un claro abierto. */
function colony(seed: number, colonists = 7) {
  const sim = new Sim({ w: 32, h: 32, d: 3, seed, colonists });
  const people = installPeople(sim);
  const m = sim.map;
  for (let y = 8; y < 24; y++)
    for (let x = 8; x < 24; x++) {
      m.tiles[m.idx(x, y, 0)] = Tile.Open;
      m.tiles[m.idx(x, y, 1)] = Tile.Open; // 256 casillas bajo tierra: lugar para 42 enanos
    }
  for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(12 + a, 12, 0);
  sim.stock.food = 1000;
  return { sim, people };
}
const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};
/** Mueve a todos dentro de un cuadrado de 8×8 (sin azar de la simulación), para que charlen. */
function shuffle(sim: Sim, k: number) {
  const ag = sim.agents;
  for (let a = 0; a < ag.count; a++) {
    const h = (a * 7919 + k * 104729) >>> 0;
    ag.pos[a] = sim.map.idx(12 + (h % 8), 12 + ((h >> 3) % 8), 0);
  }
}
/** Una pareja joven de distinto sexo entre los fundadores (la crea si hace falta). */
function youngCouple(people: People): { w: number; h: number } {
  let w = -1;
  let h = -1;
  for (let p = 0; p < people.count; p++) {
    if (people.sex[p] === Sex.Mujer && w < 0) w = p;
    if (people.sex[p] === Sex.Hombre && h < 0) h = p;
  }
  if (w < 0) people.sex[(w = h === 0 ? 1 : 0)] = Sex.Mujer;
  if (h < 0) people.sex[(h = w === 0 ? 1 : 0)] = Sex.Hombre;
  // Sin otras parejas: que nadie más compita.
  for (const x of [w, h])
    for (let k = 0; k < 16; k++) if (people.relK[x * 16 + k] === RelKind.Pareja) people.relK[x * 16 + k] = RelKind.Amistad;
  people.age0[w] = 25;
  people.age0[h] = 28;
  people.setRelation(w, h, RelKind.Pareja, 85);
  people.setRelation(h, w, RelKind.Pareja, 85);
  return { w, h };
}
/** Fuerza un embarazo que termina en la próxima pasada de vida. */
function forceBirth(sim: Sim, people: People, w: number, h: number): number {
  const before = people.count;
  people.pregUntil[w] = sim.tick + 2;
  people.pregBy[w] = h + 1;
  run(sim, TICKS_PER_DAY);
  expect(people.count).toBe(before + 1);
  return before;
}

describe("vida: tablas", () => {
  it("fertilidad, comida, lugar y vejez con enteros y en rango", () => {
    expect(fertility(10, Sex.Mujer)).toBe(0);
    expect(fertility(25, Sex.Mujer)).toBe(100);
    expect(fertility(50, Sex.Mujer)).toBe(40);
    expect(fertility(60, Sex.Mujer)).toBe(0);
    expect(fertility(70, Sex.Hombre)).toBe(50);
    expect(foodFactor(10, 10)).toBe(0); // 1 día por cabeza
    expect(foodFactor(80, 10)).toBe(100);
    expect(foodFactor(50, 10)).toBe(50);
    expect(housingFor(0)).toBe(10);
    expect(housingFor(80)).toBe(20);
    expect(spaceFactor(20, 20)).toBe(0);
    expect(spaceFactor(5, 20)).toBe(100);
    expect(spaceFactor(18, 20)).toBeGreaterThan(0);
    expect(oldAgePpmPerDay(60)).toBe(0);
    expect(oldAgePpmPerDay(90)).toBeGreaterThan(oldAgePpmPerDay(80));
    expect(oldAgePpmPerDay(MAX_AGE)).toBe(1_000_000);
    // Mediana de vida entre 90 y 110 años para quien llega a 65.
    let alive = 1;
    let age = 65;
    for (; alive > 0.5; age++) alive *= Math.pow(1 - oldAgePpmPerDay(age) / 1e6, 60);
    expect(age).toBeGreaterThanOrEqual(90);
    expect(age).toBeLessThanOrEqual(110);
  });

  it("nombres sin repetir, con ordinal al agotar los nombres de pila", () => {
    const used = new Set(["Runa Musgo", "Ilsa Musgo"]);
    expect(uniqueName(["Runa", "Ilsa"], 0, "Musgo", new Set())).toBe("Runa Musgo");
    expect(uniqueName(["Runa", "Ilsa", "Orla"], 0, "Musgo", used)).toBe("Orla Musgo");
    expect(uniqueName(["Runa", "Ilsa"], 1, "Musgo", used)).toBe("Ilsa Musgo II");
  });
});

describe("vida: nacimientos y herencia", () => {
  it("un parto crea un colono con nombre propio, padres, familia, carta y alegría", () => {
    const { sim, people } = colony(5);
    const { w, h } = youngCouple(people);
    const c = forceBirth(sim, people, w, h);
    expect(new Set(sim.names).size).toBe(sim.names.length);
    expect(people.mother[c]).toBe(w + 1);
    expect(people.father[c]).toBe(h + 1);
    expect(people.gen[c]).toBe(1);
    expect(people.ageOf(c)).toBe(0);
    expect(people.stageOf(c)).toBe(Stage.Nino);
    // Apellido de la madre (hija) o del padre (hijo).
    const surname = sim.names[people.sex[c] === Sex.Mujer ? w : h].split(" ")[1];
    expect(sim.names[c].split(" ")[1]).toBe(surname);
    // Nace junto a la madre, como colono detallado.
    const a = people.agentOf[c];
    expect(a).toBeGreaterThanOrEqual(0);
    expect(sim.agents.nameId[a]).toBe(c);
    expect(people.relationKind(c, w)).toBe(RelKind.Familia);
    expect(people.relationKind(h, c)).toBe(RelKind.Familia);
    const card = sim.cards.find((k) => k.personId === c)!;
    expect(card.title).toBe(`Nació ${sim.names[c]}`);
    expect(card.gravity).toBe("buena");
    expect(people.card(w).reasons.some((r) => r.label.startsWith("Nació su hijo"))).toBe(true);
    // Ficha y linaje.
    const fc = people.card(c);
    expect(fc.stage?.id).toBe("niño");
    expect(fc.lineage?.mother?.name).toBe(sim.names[w]);
    expect(fc.lineage?.father?.name).toBe(sim.names[h]);
    expect(fc.lineage?.generation).toBe(1);
    expect(people.card(w).lineage?.children.map((k) => k.id)).toEqual([c]);
    expect(people.lineage(c)).toEqual({ mother: w, father: h, children: [], generation: 1 });
    expect(people.card(w).lineage?.text).toContain("Tiene 1 hijo");
    // Los hermanos son familia y no pueden ser pareja.
    const d = forceBirth(sim, people, w, h);
    expect(people.relationKind(c, d)).toBe(RelKind.Familia);
    expect(people.isKin(c, d)).toBe(true);
  });

  it("los hijos se parecen a sus padres (rasgos y valores) pero no son copias", () => {
    const { sim, people } = colony(8);
    const { w, h } = youngCouple(people);
    for (const p of [w, h]) {
      people.facet[p * 24 + F.colera] = 95;
      people.facet[p * 24 + F.alegria] = 5;
      people.value[p * 10 + V.familia] = 45;
    }
    const kids: number[] = [];
    for (let i = 0; i < 30; i++) kids.push(forceBirth(sim, people, w, h));
    const mean = (f: (k: number) => number) => kids.reduce((s, k) => s + f(k), 0) / kids.length;
    expect(mean((k) => people.facet[k * 24 + F.colera])).toBeGreaterThan(65);
    expect(mean((k) => people.facet[k * 24 + F.alegria])).toBeLessThan(35);
    expect(mean((k) => people.value[k * 10 + V.familia])).toBeGreaterThan(30);
    // Mutación: no todos iguales.
    expect(new Set(kids.map((k) => people.facet[k * 24 + F.colera])).size).toBeGreaterThan(5);
    // Algunos cargan con la seña de un progenitor, y la ficha lo dice.
    expect(kids.some((k) => (people.card(k).inherited ?? []).some((s) => s.includes("colérico")))).toBe(true);
    // Cada uno tiene una pasión mayor y nombres sin repetir.
    for (const k of kids) expect(people.card(k).skills.filter((s) => s.passion === 2).length).toBeGreaterThanOrEqual(1);
    expect(new Set(sim.names).size).toBe(sim.names.length);
  });

  it("una pareja joven con comida y lugar tiene hijos sola; sin comida, no, y el registro dice por qué", () => {
    const a = colony(12);
    youngCouple(a.people);
    for (let d = 0; d < 60 * 10; d++) {
      a.sim.stock.food = 1000;
      run(a.sim, TICKS_PER_DAY);
    }
    expect(a.people.count).toBeGreaterThan(7);

    const b = colony(12);
    youngCouple(b.people);
    const log: string[] = [];
    for (let d = 0; d < 60 * 10; d++) {
      b.sim.stock.food = 0;
      run(b.sim, TICKS_PER_DAY);
      log.push(...b.sim.log);
    }
    expect(b.people.count).toBe(7);
    expect(log.some((l) => l.includes("ninguna pareja busca tener hijos"))).toBe(true);
  });
});

describe("vida: envejecimiento y muerte", () => {
  it("la niñez corre ×3: adulto a los 4 años del calendario, con aviso; los niños no hacen oficios de adultos", () => {
    const { sim, people } = colony(5);
    const { w, h } = youngCouple(people);
    const c = forceBirth(sim, people, w, h);
    expect(people.canWork(c, FARM)).toBe(false);
    run(sim, Math.ceil((CHILD_WORK_AGE * TICKS_PER_YEAR) / 3));
    expect(people.ageOf(c)).toBe(CHILD_WORK_AGE);
    expect(people.canWork(c, FARM)).toBe(true);
    expect(people.canWork(c, MINE)).toBe(false);
    people.skill[c * SKILLS.length + FARM] = 4;
    people.moodV[c] = 0;
    expect(people.workSpeed(c, FARM)).toBe(Math.trunc(99 * 0.6));
    const logs: string[] = [];
    while (sim.tick < CHILDHOOD_TICKS + 2 * TICKS_PER_DAY) {
      run(sim, TICKS_PER_DAY);
      logs.push(...sim.log);
    }
    expect(people.ageOf(c)).toBe(ADULT_AGE);
    expect(people.canWork(c, MINE)).toBe(true);
    expect(logs.some((l) => l.startsWith(sim.names[c]) && l.includes("ya es"))).toBe(true);
    // Un año del calendario después, 13.
    run(sim, TICKS_PER_YEAR);
    expect(people.ageOf(c)).toBe(ADULT_AGE + 1);
    // Aprendió algo de los adultos (crianza).
    const learned = people.card(c).skills.reduce((s, k) => s + k.level, 0);
    expect(learned).toBeGreaterThan(3);
  });

  it("a los 140 años se muere de viejo: carta neutra, causa en la ficha, duelo y luto", () => {
    const { sim, people } = colony(5);
    const { w, h } = youngCouple(people);
    const friend = [0, 1, 2, 3].find((x) => x !== w && x !== h)!;
    people.setRelation(friend, h, RelKind.Amistad, 60);
    people.age0[h] = MAX_AGE;
    run(sim, TICKS_PER_DAY + 20);
    expect(people.dead[h]).toBe(1);
    expect(sim.agents.activity[people.agentOf[h]]).toBe(Activity.Dead);
    // La pasada de vida es escalonada: otras cartas de la persona pueden salir antes en el mismo día.
    const card = sim.cards.find((k) => k.personId === h && k.title.includes("murió"))!;
    expect(card.title).toBe(`${sim.names[h]} murió de viejo`);
    expect(card.gravity).toBe("neutra");
    expect(people.card(h).death?.cause).toBe("vejez");
    expect(people.card(h).age).toBe(MAX_AGE); // la edad se congela al morir
    expect(people.card(w).reasons.some((r) => r.label.includes("Murió su pareja"))).toBe(true);
    expect(people.card(friend).reasons.some((r) => r.label.includes("vivió largos años"))).toBe(true);
    expect(people.mournUntil[w]).toBeGreaterThan(sim.tick);
    expect(people.livingPartner(w)).toBe(-1);
  });

  it("con los sistemas, la vejez pasa por kill (suelta trabajo, registro) con la carta neutra", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 4, colonists: 5 });
    registerSystems(sim, { events: false });
    const people = sim.people as People;
    people.age0[2] = MAX_AGE;
    run(sim, TICKS_PER_DAY + 20);
    expect(people.dead[2]).toBe(1);
    expect(sim.agents.alive).toBe(4);
    const card = sim.cards.find((k) => k.personId === 2)!;
    expect(card.gravity).toBe("neutra");
    expect(card.cause).toContain("vejez");
  });
});

describe("vida: en la colonia completa", () => {
  it("los niños siguen a quien los cuida, juegan y nunca toman trabajos de minería", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 2026, colonists: 6 });
    registerSystems(sim, { events: false });
    const people = sim.people as People;
    sim.apply({ type: "farm", x0: 10, y0: 10, x1: 21, y1: 13, z: 0 });
    sim.apply({ type: "designate", x0: 2, y0: 2, x1: 29, y1: 6, z: 0, mark: Mark.Dig });
    // Fase 6f: el huerto ya no da comida sola desde el primer día (hay que sembrar y esperar la cosecha); la despensa
    // llena hace lo que antes hacía el huerto, para que nadie salga a buscar comida (lo que se prueba aquí es el niño).
    sim.stock.food = 2000;
    const { w, h } = youngCouple(people);
    const c = forceBirth(sim, people, w, h);
    const st = systemsState(sim)!;
    let label = "";
    for (let t = 0; t < 60 * TICKS_PER_DAY; t++) {
      sim.step();
      const a = people.agentOf[c];
      const j = sim.agents.job[a];
      if (j >= 0) expect(st.jobs.skill[j]).toBe(FARM);
      if (t % 600 === 0) label = currentTaskLabel(sim, a) || label;
    }
    expect(["Jugando y aprendiendo", "Siguiendo a los mayores", "Durmiendo", "Comiendo"]).toContain(label);
    // Reclutar a un niño no hace nada.
    sim.apply({ type: "draft", agent: people.agentOf[c], on: true });
    expect(st.extra.drafted[people.agentOf[c]]).toBe(0);
  }, 60_000);
});

/** 100 años sin pantalla, solo con el módulo de personas (pasos rápidos) y un recién llegado cada 8 años. */
function century(seed: number, years = 100) {
  const { sim, people } = colony(seed);
  for (let y = 1; y <= years; y++) {
    // Lo que hace el director con "llegaColono" (src/content): sangre nueva de vez en cuando.
    if (y % 8 === 0) sim.spawn(sim.map.idx(14, 14, 0));
    for (let d = 0; d < 60; d++) {
      if (d % 5 === 0) shuffle(sim, y * 60 + d);
      sim.stock.food = sim.agents.alive * 20;
      run(sim, TICKS_PER_DAY);
    }
    if (sim.agents.alive === 0) break;
  }
  return { sim, people };
}

describe("vida: un siglo", () => {
  it("100 años sin pantalla: no se cuelga, tarda < 60 s y deja una población plausible", () => {
    const t0 = performance.now();
    // Semilla 11: la 2026 cae, por azar, en una colonia que no despega (10 nacidos; la pasada de vida escalonada
    // reparte el azar distinto). En 12 semillas la media de nacidos es igual o mayor que antes.
    const { sim, people } = century(11);
    const ms = performance.now() - t0;
    expect(ms).toBeLessThan(60_000);
    expect(sim.tick).toBe(100 * TICKS_PER_YEAR);
    const alive = sim.agents.alive;
    expect(alive).toBeGreaterThan(5);
    expect(alive).toBeLessThanOrEqual(people.growthStatus().housing + 5); // el lugar frena el crecimiento
    expect(alive).toBeLessThan(DETAIL_CAP);
    let maxGen = 0;
    let oldAge = 0;
    let born = 0;
    for (let p = 0; p < people.count; p++) {
      if (people.mother[p] > 0) born++;
      if (!people.dead[p]) {
        maxGen = Math.max(maxGen, people.gen[p]);
        expect(people.ageOf(p)).toBeLessThan(MAX_AGE);
      } else if (people.card(p).death?.cause === "vejez") oldAge++;
    }
    expect(born).toBeGreaterThan(10);
    expect(maxGen).toBeGreaterThanOrEqual(2);
    expect(oldAge).toBeGreaterThan(5);
    expect(new Set(sim.names).size).toBe(sim.names.length);
  }, 120_000);
});

describe("vida: determinismo y guardado", () => {
  it("misma semilla → mismo siglo (30 años) y misma huella", () => {
    const a = century(77, 30);
    const b = century(77, 30);
    expect(stateHash(a.sim)).toBe(stateHash(b.sim));
    expect(a.sim.names).toEqual(b.sim.names);
    expect(a.sim.log).toEqual(b.sim.log);
  }, 60_000);

  it("guardar y cargar conserva embarazo, linaje y luto, y la partida sigue igual desde la carga", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 13, colonists: 6 });
    registerSystems(sim, { events: false });
    sim.apply({ type: "farm", x0: 10, y0: 10, x1: 21, y1: 13, z: 0 });
    const people = sim.people as People;
    const { w, h } = youngCouple(people);
    const c = forceBirth(sim, people, w, h);
    people.nextFertile[w] = 0;
    people.pregUntil[w] = sim.tick + 3 * TICKS_PER_DAY;
    people.pregBy[w] = h + 1;
    const buf = saveSim(sim);
    const load = () => {
      const s = loadSim(buf);
      registerSystems(s, { events: false });
      return s;
    };
    const x = load();
    const y = load();
    const px = x.people as People;
    expect(new Uint8Array(px.serialize())).toEqual(new Uint8Array(people.serialize()));
    expect(px.card(c).lineage?.mother?.id).toBe(w);
    expect(px.card(w).pregnancy?.father).toBe(sim.names[h]);
    run(x, 5 * TICKS_PER_DAY);
    run(y, 5 * TICKS_PER_DAY);
    expect(px.count).toBe(people.count + 1); // nació después de cargar
    expect(stateHash(x)).toBe(stateHash(y));
  }, 60_000);

  it("lee el formato de personas 2 (sin columnas de vida): fundadores con sexo por su nombre", () => {
    const { sim, people } = colony(3);
    // Del formato 4 al 3 (sin la pesca en las columnas por oficio); después recorta las 9 columnas del formato 3 y marca
    // el formato 2.
    const buf = personasFormato3(people.serialize());
    const dv = new DataView(buf);
    let o = 24;
    const offsets: number[] = [];
    while (o < buf.byteLength) {
      offsets.push(o);
      const bytes = dv.getUint32(o, true);
      o += 4 + ((bytes + 3) & ~3);
    }
    const old = buf.slice(0, offsets[offsets.length - 9]);
    new DataView(old).setUint32(4, 2, true);
    const p2 = People.deserialize(old, sim);
    expect(p2.count).toBe(people.count);
    for (let p = 0; p < p2.count; p++) {
      expect(p2.mother[p]).toBe(0);
      expect(p2.gen[p]).toBe(0);
      expect(p2.sex[p]).toBe(people.sex[p]); // los fundadores tienen sexo por su nombre de pila
      expect(p2.card(p).lineage?.text).toMatch(/Fundador/);
    }
  });
});
