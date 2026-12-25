import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Activity } from "../agents";
import { Tile } from "../map";
import { installPeople, People, RelKind } from "./index";
import { FACETS, GOALS, THOUGHTS, F, xpForLevel } from "./data";
import { SKILLS, SKILLS_BASE } from "./api";

function colony(seed: number, colonists = 7) {
  const sim = new Sim({ w: 32, h: 32, d: 4, seed, colonists });
  const people = installPeople(sim);
  return { sim, people };
}
const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};
/** Pone a todos los colonos de la superficie en casillas abiertas contiguas. */
function huddle(sim: Sim) {
  const m = sim.map;
  for (let a = 0; a < sim.agents.count; a++) {
    const i = m.idx(10 + a, 10, 0);
    m.tiles[i] = Tile.Open;
    sim.agents.pos[a] = i;
  }
}

describe("personas: generación", () => {
  it("crea una persona por colono existente, con datos válidos", () => {
    const { sim, people } = colony(1);
    expect(sim.people).toBe(people);
    expect(people.count).toBe(sim.names.length);
    for (let p = 0; p < people.count; p++) {
      const c = people.card(p);
      expect(c.age).toBeGreaterThanOrEqual(20);
      expect(c.likes.length).toBe(4);
      expect(c.skills.length).toBe(SKILLS.length);
      // Una pasión mayor entre los oficios de siempre; la pesca nace de la agricultura (decisión "La pesca por su cuenta").
      expect(c.skills.slice(0, SKILLS_BASE).filter((s) => s.passion === 2).length).toBe(1);
      const agri = c.skills[SKILLS.indexOf("agricultura")];
      const pesca = c.skills[SKILLS.indexOf("pesca")];
      expect([pesca.level, pesca.passion]).toEqual([agri.level, agri.passion]);
      expect(c.traits.length).toBeGreaterThan(0);
      expect(c.traits.length).toBeLessThan(10); // la mayoría de rasgos es neutra
      expect(GOALS.map((g) => g.label)).toContain(c.lifeGoal);
    }
    // Los flujos de generación por persona no quedan en la partida.
    expect([...sim.rngs.keys()].some((k) => k.startsWith("persona:"))).toBe(false);
  });

  it("las tablas tienen el tamaño del diseño", () => {
    expect(FACETS.length).toBe(24);
    expect(THOUGHTS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(THOUGHTS.map((t) => t.id)).size).toBe(THOUGHTS.length);
  });

  it("determinismo: misma semilla → misma ficha tras simular", () => {
    const a = colony(42);
    const b = colony(42);
    huddle(a.sim);
    huddle(b.sim);
    run(a.sim, 3000);
    run(b.sim, 3000);
    for (let p = 0; p < a.people.count; p++) expect(JSON.stringify(a.people.card(p))).toBe(JSON.stringify(b.people.card(p)));
  });

  it("dos colonias con distinta semilla se sienten distintas", () => {
    const summary = (seed: number) => {
      const { people } = colony(seed, 8);
      const traits = new Map<string, number>();
      const values = new Map<string, number>();
      const goals = new Set<string>();
      const fears = new Set<string>();
      for (let p = 0; p < people.count; p++) {
        const c = people.card(p);
        for (const t of c.traits) traits.set(t.label, (traits.get(t.label) ?? 0) + 1);
        for (const v of c.values) values.set(v.label, (values.get(v.label) ?? 0) + 1);
        goals.add(c.lifeGoal);
        for (const f of c.fears) fears.add(f);
      }
      return { culture: [...people.culture], traits, values, goals, fears };
    };
    const s1 = summary(1);
    const s2 = summary(2);
    // Cultura del clan distinta (diferencia total de valores medios grande).
    const diff = s1.culture.reduce((acc, v, i) => acc + Math.abs(v - s2.culture[i]), 0);
    expect(diff).toBeGreaterThan(60);
    const key = (m: Map<string, number>) => [...m.keys()].sort().join("|");
    expect(key(s1.traits)).not.toBe(key(s2.traits));
    expect(key(s1.values)).not.toBe(key(s2.values));
    expect([...s1.goals].sort().join("|")).not.toBe([...s2.goals].sort().join("|"));
    // Valores dominantes del clan (los que comparte la mayoría) distintos.
    const dominant = (m: Map<string, number>) => [...m].filter(([, n]) => n >= 4).map(([k]) => k).sort().join("|");
    expect(dominant(s1.values)).not.toBe(dominant(s2.values));
  });
});

describe("personas: ánimo y pensamientos", () => {
  it("un pensamiento aparece como motivo y caduca", () => {
    const { sim, people } = colony(3);
    people.addThought(0, "sin_comida");
    let c = people.card(0);
    const r = c.reasons.find((x) => x.label === "No había nada que comer");
    expect(r?.value).toBe(-8);
    expect(r?.untilTick).toBe(sim.tick + THOUGHTS.find((t) => t.id === "sin_comida")!.duration);
    // Motivos ordenados por |valor|.
    for (let i = 1; i < c.reasons.length; i++) expect(Math.abs(c.reasons[i - 1].value)).toBeGreaterThanOrEqual(Math.abs(c.reasons[i].value));
    run(sim, 1300);
    c = people.card(0);
    expect(c.reasons.some((x) => x.label === "No había nada que comer")).toBe(false);
  });

  it("los pensamientos repetidos se acumulan hasta su tope", () => {
    const { people } = colony(3);
    people.addThought(1, "sin_comida");
    people.addThought(1, "sin_comida");
    people.addThought(1, "sin_comida");
    const r = people.card(1).reasons.find((x) => x.label === "No había nada que comer");
    expect(r?.value).toBe(-12); // 2 de tope × 150 %
    // Tres repeticiones → recuerdo largo.
    expect(people.card(1).memories.some((m) => m.label === "Los días de hambre")).toBe(true);
  });

  it("pensamiento desconocido lanza un error", () => {
    const { people } = colony(3);
    expect(() => people.addThought(0, "no_existe")).toThrow();
  });

  it("el gusto por el mineral mejora el pensamiento de excavarlo", () => {
    const { people } = colony(5, 12);
    let fan = -1;
    for (let p = 0; p < people.count; p++) if ([5, 6, 7, 8].includes(people.like[p * 4])) fan = p;
    expect(fan).toBeGreaterThanOrEqual(0);
    people.addThought(fan, "excavo_mineral");
    expect(people.card(fan).reasons.some((r) => r.label.startsWith("Trabajó con") && r.value === 8)).toBe(true);
  });

  it("el ánimo se mueve hacia la suma de motivos", () => {
    const { sim, people } = colony(4);
    const before = people.mood(0);
    people.addThought(0, "murio_pareja", 1);
    run(sim, 300);
    expect(people.mood(0)).toBeLessThan(before - 20);
  });
});

describe("personas: crisis", () => {
  it("ánimo bajo sostenido acumula estrés y termina en crisis con carta", () => {
    const { sim, people } = colony(9, 4);
    let broke = false;
    let label: string | null = null;
    for (let day = 0; day < 20 && !broke; day++) {
      for (let p = 0; p < people.count; p++) {
        people.addThought(p, "murio_pareja", (p + 1) % people.count);
        people.addThought(p, "insultado", (p + 2) % people.count);
        people.addThought(p, "sin_comida");
      }
      for (let t = 0; t < 1200 && !broke; t += 10) {
        run(sim, 10);
        for (let p = 0; p < people.count; p++)
          if (people.inBreak(p)) {
            broke = true;
            label = people.card(p).breakState;
            expect(people.workSpeed(p, 0)).toBe(50);
            expect(people.breakLabel(p)).toBe(label);
          }
      }
    }
    expect(broke).toBe(true);
    expect(["Rabieta", "Melancolía", "Huida", "Ánimo creativo"]).toContain(label);
    expect(sim.cards.some((c) => c.personId !== undefined && c.text.length > 20)).toBe(true);
  });

  it("la crisis termina y alivia el estrés", () => {
    const { sim, people } = colony(9, 2);
    people.stress[0] = 10000;
    people.facet[0 * FACETS.length + F.colera] = 95;
    for (let i = 0; i < 4000 && !people.inBreak(0); i++) {
      people.stress[0] = 10000;
      sim.step();
    }
    expect(people.inBreak(0)).toBe(true);
    run(sim, 3 * 1200 + 20);
    expect(people.inBreak(0)).toBe(false);
    expect(people.stressOf(0)).toBeLessThan(60);
  });
});

describe("personas: relaciones", () => {
  it("vecinos charlan y cambian sus opiniones", () => {
    const { sim, people } = colony(11, 4);
    huddle(sim);
    run(sim, 2400);
    let known = 0;
    let moved = 0;
    for (let p = 0; p < people.count; p++) {
      const c = people.card(p);
      known += c.relations.length;
      moved += c.relations.filter((r) => r.opinion !== 0).length;
    }
    expect(known).toBeGreaterThan(0);
    expect(moved).toBeGreaterThan(0);
    // Las charlas dejan pensamientos con nombre.
    const any = Array.from({ length: people.count }, (_, p) => people.card(p).reasons).flat();
    expect(any.some((r) => /Charló con|buen rato con|Discutió con|lo insultó/.test(r.label))).toBe(true);
  });

  it("colonos lejanos o en otro nivel no charlan", () => {
    const { sim, people } = colony(11, 2);
    const m = sim.map;
    const i0 = m.idx(2, 2, 0);
    const i1 = m.idx(2, 2, 1);
    m.tiles[i0] = Tile.Open;
    m.tiles[i1] = Tile.Open;
    sim.agents.pos[0] = i0;
    sim.agents.pos[1] = i1;
    const famBefore = people.card(0).relations.length;
    run(sim, 2000);
    expect(people.card(0).relations.length).toBe(famBefore);
  });

  it("la muerte de un familiar deja pena y recuerdo; el resto lamenta la pérdida", () => {
    const { sim, people } = colony(13, 4);
    people.setRelation(1, 0, RelKind.Familia, 60);
    people.setRelation(2, 0, RelKind.Rencor, -60);
    sim.agents.activity[0] = Activity.Dead;
    run(sim, 20);
    const name0 = sim.names[0];
    const c1 = people.card(1);
    expect(c1.reasons.some((r) => r.label === `Murió ${name0}, de su sangre` && r.value === -20)).toBe(true);
    expect(c1.memories.some((m) => m.label.includes(name0))).toBe(true);
    expect(people.card(2).reasons.some((r) => r.label.includes("no lo extraña"))).toBe(true);
    expect(people.card(3).reasons.some((r) => r.label === "Murió alguien de la colonia")).toBe(true);
    expect(people.card(0).moodLabel).toBe("Difunto");
    // Una sola vez por muerte.
    run(sim, 20);
    const v = people.card(3).reasons.find((r) => r.label === "Murió alguien de la colonia")!.value;
    expect(v).toBeGreaterThanOrEqual(-5);
  });
});

describe("personas: habilidades", () => {
  it("la experiencia sube de nivel, con aviso y pensamiento", () => {
    const { sim, people } = colony(17, 1);
    const s = SKILLS.indexOf("mineria");
    const lv = people.skillLevel(0, s);
    const passion = people.passion[s];
    const pct = [35, 100, 150][passion];
    // XP suficiente para dos niveles, aunque no tenga pasión.
    people.addXp(0, s, Math.ceil(((xpForLevel(lv) + xpForLevel(lv + 1)) * 100) / pct) * 1.2);
    expect(people.skillLevel(0, s)).toBeGreaterThanOrEqual(lv + 2);
    expect(people.card(0).reasons.some((r) => r.label === "Mejoró en minería")).toBe(true);
    void sim;
  });

  it("llegar a maestro da carta, mensaje y recuerdo", () => {
    const { sim, people } = colony(17, 1);
    const s = SKILLS.indexOf("artesania");
    for (let i = 0; i < 400 && people.skillLevel(0, s) < 20; i++) people.addXp(0, s, 5000);
    expect(people.skillLevel(0, s)).toBe(20);
    expect(sim.log.some((l) => l.includes("maestro en Artesanía"))).toBe(true);
    expect(sim.cards.some((c) => c.title === "Un nuevo maestro")).toBe(true);
    expect(people.card(0).memories.some((m) => m.label.includes("dominó"))).toBe(true);
  });

  it("la habilidad se oxida sin uso (lento) por encima de nivel 10", () => {
    const { sim, people } = colony(17, 1);
    const s = SKILLS.indexOf("combate");
    people.skill[s] = 14;
    people.xp[s] = 0;
    people.used[s] = 0;
    run(sim, 1200 * 3 + 1200 * 10);
    expect(people.skillLevel(0, s)).toBeLessThan(14);
    expect(people.skillLevel(0, s)).toBeGreaterThanOrEqual(12);
  });

  it("workSpeed crece con la habilidad y el ánimo, entre 50 y 200", () => {
    const { people } = colony(19, 1);
    people.age0[0] = 30; // adulto: los ancianos trabajan más lento (fase 3)
    people.skill[0] = 0;
    people.moodV[0] = -100;
    expect(people.workSpeed(0, 0)).toBe(55);
    people.skill[0] = 20;
    people.moodV[0] = 100;
    expect(people.workSpeed(0, 0)).toBe(200);
    people.skill[0] = 4;
    people.moodV[0] = 0;
    expect(people.workSpeed(0, 0)).toBe(99);
  });
});

describe("personas: guardado", () => {
  it("serialize/deserialize conserva las fichas", () => {
    const { sim, people } = colony(23, 6);
    huddle(sim);
    run(sim, 2500);
    const buf = people.serialize();
    const copy = People.deserialize(buf, sim);
    sim.people = copy;
    // agentOf no se guarda: se reconstruye en la primera pasada.
    copy.agentOf.set(people.agentOf.subarray(0, people.count));
    for (let p = 0; p < people.count; p++) expect(JSON.stringify(copy.card(p))).toBe(JSON.stringify(people.card(p)));
    expect(() => People.deserialize(new ArrayBuffer(8), sim)).toThrow();
  });

  it("installPeople con datos no regenera a nadie y sigue simulando igual", () => {
    const a = colony(29, 5);
    huddle(a.sim);
    run(a.sim, 1000);
    const data = a.people.serialize();
    const sim3 = new Sim({ w: 32, h: 32, d: 4, seed: 29, colonists: 5 });
    huddle(sim3);
    // Copiar estado de azar y tick de "a" (lo haría save.ts).
    for (const [k, r] of a.sim.rngs) sim3.stream(k).setState(r.getState());
    sim3.tick = a.sim.tick;
    const loaded = installPeople(sim3, { data });
    run(a.sim, 1500);
    run(sim3, 1500);
    for (let p = 0; p < a.people.count; p++) expect(JSON.stringify(loaded.card(p))).toBe(JSON.stringify(a.people.card(p)));
  });
});
