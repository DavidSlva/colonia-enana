/**
 * Fichas legibles y demografía (REV-P2 y "pocas generaciones" de la fase 3): nombres de pila sin repetir,
 * rasgos que no se contradicen, expedición pareja en sexos y recién llegados que equilibran al clan.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { installPeople } from "./index";
import { FACET_CONFLICTS, MAX_SHOWN_TRAITS, NUM_FACETS, TRAIT_HIGH, TRAIT_LOW } from "./data";
import { MIGRANT_AGE_MIN, MIGRANT_AGE_SPAN, Sex } from "./life";

const firstName = (n: string) => n.split(" ")[0];

describe("fichas legibles", () => {
  it("200 expediciones: nombres de pila distintos, sexos parejos, sin rasgos contradictorios y ≤ 5 rasgos", () => {
    const errs: string[] = [];
    for (let seed = 1; seed <= 200; seed++) {
      const sim = new Sim({ w: 24, h: 24, d: 2, seed, colonists: 10 });
      const people = installPeople(sim);
      const firsts = sim.names.map(firstName);
      if (new Set(firsts).size !== firsts.length) errs.push(`semilla ${seed}: nombres repetidos ${firsts.join(", ")}`);
      let women = 0;
      for (let p = 0; p < people.count; p++) {
        if (people.sex[p] === Sex.Mujer) women++;
        const side = (f: number) => {
          const v = people.facet[p * NUM_FACETS + f];
          return v >= TRAIT_HIGH ? 1 : v <= TRAIT_LOW ? -1 : 0;
        };
        let shown = 0;
        for (let f = 0; f < NUM_FACETS; f++) if (side(f) !== 0) shown++;
        if (shown > MAX_SHOWN_TRAITS) errs.push(`semilla ${seed}: ${sim.names[p]} con ${shown} rasgos`);
        for (const [f1, s1, f2, s2] of FACET_CONFLICTS)
          if (side(f1) === s1 && side(f2) === s2) errs.push(`semilla ${seed}: ${sim.names[p]} con rasgos contradictorios ${f1}/${f2}`);
      }
      if (women !== 5) errs.push(`semilla ${seed}: ${women} mujeres de 10`);
    }
    expect(errs).toEqual([]);
  });

  it("las fichas conservan rasgos visibles (la limpieza no deja a todos neutros)", () => {
    const sim = new Sim({ w: 24, h: 24, d: 2, seed: 11, colonists: 10 });
    const people = installPeople(sim);
    let total = 0;
    for (let p = 0; p < people.count; p++) total += people.card(p).traits.length;
    expect(total / people.count).toBeGreaterThanOrEqual(2);
  });
});

describe("recién llegados", () => {
  function camp(seed: number) {
    const sim = new Sim({ w: 32, h: 32, d: 2, seed, colonists: 6 });
    const people = installPeople(sim);
    const m = sim.map;
    for (let y = 8; y < 24; y++) for (let x = 8; x < 24; x++) m.tiles[m.idx(x, y, 0)] = Tile.Open;
    for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(10 + a, 10, 0);
    sim.step(); // arma persona → colono
    return { sim, people };
  }

  it("equilibran el sexo de los solteros sin pareja posible, son adultos jóvenes y traen nombre propio", () => {
    const { sim, people } = camp(5);
    // Todos hombres jóvenes y solteros: nadie tiene con quién formar familia.
    for (let p = 0; p < people.count; p++) {
      people.sex[p] = Sex.Hombre;
      people.age0[p] = 25;
    }
    let singles = 0;
    for (let p = 0; p < people.count; p++) if (people.livingPartner(p) < 0) singles++;
    expect(singles).toBeGreaterThan(0);
    expect(people.lonelyAdults()).toBe(singles);
    const a = people.newcomer(sim.map.idx(16, 16, 0));
    const p = sim.agents.nameId[a];
    expect(people.sex[p]).toBe(Sex.Mujer);
    expect(people.ageOf(p)).toBeGreaterThanOrEqual(MIGRANT_AGE_MIN);
    expect(people.ageOf(p)).toBeLessThan(MIGRANT_AGE_MIN + MIGRANT_AGE_SPAN);
    const firsts = sim.names.slice(0, p).map(firstName);
    expect(firsts).not.toContain(firstName(sim.names[p]));
    // En el tick siguiente ya nadie está solo: la recién llegada puede formar pareja con cualquiera.
    sim.tick += 1200;
    expect(people.lonelyAdults()).toBe(0);
  });

  it("con todas mujeres, llega un hombre; la misma semilla da el mismo recién llegado", () => {
    const one = () => {
      const { sim, people } = camp(9);
      for (let p = 0; p < people.count; p++) {
        people.sex[p] = Sex.Mujer;
        people.age0[p] = 30;
      }
      const a = people.newcomer(sim.map.idx(16, 16, 0));
      const p = sim.agents.nameId[a];
      return { sex: people.sex[p], name: sim.names[p], age: people.ageOf(p) };
    };
    const x = one();
    expect(x.sex).toBe(Sex.Hombre);
    expect(one()).toEqual(x);
  });

  it("los hermanos no cuentan como pareja posible", () => {
    const { sim, people } = camp(3);
    // Dos hermanos (misma madre) de distinto sexo, el resto ancianos: los dos están "sin pareja posible".
    for (let p = 0; p < people.count; p++) people.age0[p] = 80;
    people.age0[0] = 60;
    people.age0[1] = 22;
    people.age0[2] = 24;
    people.sex[1] = Sex.Mujer;
    people.sex[2] = Sex.Hombre;
    people.mother[1] = 1;
    people.mother[2] = 1;
    sim.tick += 1200;
    expect(people.lonelyAdults()).toBe(2);
  });
});
