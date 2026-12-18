/**
 * Punto de entrada del módulo de personas.
 *
 *   installPeople(sim)                 crea las personas de los colonos que ya existen (fundadores),
 *                                      sus lazos familiares, y registra los sistemas de personas.
 *   installPeople(sim, { data })       igual, pero restaura los datos guardados (People.serialize()).
 *
 * Fase 3: "personas-vida" (vejez, partos, embarazos, N1→N0) y "personas-crianza" (los niños aprenden).
 *
 * Después, sim.spawn llama a sim.people.create(id) para cada colono nuevo.
 */
import { Tier } from "../agents";
import type { Sim } from "../sim";
import { People, PEOPLE_SIMPLE_PERIOD } from "./people";
import { LIFE_PERIOD, TEACH_PERIOD } from "./life";

export { People, THOUGHT_IDS, MAX_THOUGHTS, MAX_MEMORIES, MAX_RELATIONS } from "./people";
export { Break, RelKind, THOUGHTS, type ThoughtId } from "./data";

/**
 * Periodos y desfases de los sistemas de personas. Un sistema corre cuando (tick + offset) % period
 * === 0; los desfases están elegidos para que no coincidan nunca dos en el mismo tick
 * (tick mod 10: necesidades 7, social 2, crisis 4, entorno 6, habilidades 9, N1 1).
 */
const PEOPLE_SYSTEMS = {
  needs: { period: 10, offset: 3 },
  social: { period: 20, offset: 8 },
  breaks: { period: 50, offset: 46 },
  surroundings: { period: 50, offset: 44 },
  skills: { period: 200, offset: 191 },
  // N1: 1/8 de los N1 cada 50 ticks (cada uno cada 400, como antes, pero sin el pico de recorrerlos a todos).
  simple: { period: PEOPLE_SIMPLE_PERIOD, offset: PEOPLE_SIMPLE_PERIOD - 1 },
  // Fase 3 (people/life.ts): vida escalonada (cada 50 ticks, tick ≡ 5 mod 50; cada persona una vez por día)
  // y crianza cada 200 (tick ≡ 103 mod 200).
  life: { period: LIFE_PERIOD, offset: LIFE_PERIOD - 5 },
  teach: { period: TEACH_PERIOD, offset: TEACH_PERIOD - 103 },
} as const;

export function installPeople(sim: Sim, opts: { data?: ArrayBuffer } = {}): People {
  let people: People;
  if (opts.data) {
    people = People.deserialize(opts.data, sim);
    if (sim.names.length > people.count) people.create(sim.names.length - 1);
  } else {
    people = new People(sim, Math.max(64, sim.names.length * 2));
    if (sim.names.length > 0) people.create(sim.names.length - 1);
    // Fundadores: los colonos vivos al instalar el módulo, en orden de id de persona.
    const ag = sim.agents;
    const founders: number[] = [];
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== Tier.Free && ag.nameId[a] >= 0) founders.push(ag.nameId[a]);
    founders.sort((x, y) => x - y);
    people.foundFamilies(founders);
  }
  sim.people = people;
  // Fase 6c (PERF-MAPA-03): al cargar, la cuenta de casillas abiertas bajo tierra se arma aquí y no en el primer tick
  // (recorre el mapa entero); después se lleva al día por páginas. En una partida nueva se arma en la primera consulta
  // (las pruebas abren casillas a mano después de instalar).
  if (opts.data) people.openBelow();
  const S = PEOPLE_SYSTEMS;
  sim.addSystem({ name: "personas-necesidades", ...S.needs, run: () => people.runNeeds() });
  sim.addSystem({ name: "personas-social", ...S.social, run: () => people.runSocial() });
  sim.addSystem({ name: "personas-crisis", ...S.breaks, run: () => people.runBreaks() });
  sim.addSystem({ name: "personas-entorno", ...S.surroundings, run: () => people.runSurroundings() });
  sim.addSystem({ name: "personas-habilidades", ...S.skills, run: () => people.runSkills() });
  sim.addSystem({ name: "personas-n1", ...S.simple, run: () => people.runSimple() });
  sim.addSystem({ name: "personas-vida", ...S.life, run: () => people.runLife() });
  sim.addSystem({ name: "personas-crianza", ...S.teach, run: () => people.runTeach() });
  return people;
}
