/**
 * La colonia crece en el primer año y dice por qué no crece (decisión "La colonia no crecía", 2026-12-18).
 *
 * David jugó un año con 7 enanos sin un nacimiento ni una llegada: la expedición era casi toda mayor de 50, la única
 * pareja tenía una mujer de 58, las llegadas dependían del "sabor" de la semilla (5 % en una de cada siete) y de que
 * hubiera solteros sin nadie posible, y la causa solo se decía si faltaba comida o lugar.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { People } from "./index";
import { installPeople } from "./index";
import { Sex, FOUNDER_AGE_MIN, FOUNDER_AGE_DRAW, fertility } from "./life";
import { RelKind } from "./data";
import { eventsOf, colonyMetrics, cumpleTodas, TEMPLATES } from "../events";
import { REZAGADOS_EVENT, seedFlavor } from "../events/director";
import { newStrategy, strategyDay, REAL_SITE } from "../testing/estrategia";
import { newWorldChoice, siteAt } from "../world";
import { buildPending } from "../../client/pending";

const ARRIVALS = new Set(["social_forastero", "social_migrantes", REZAGADOS_EVENT]);

/** Una partida nueva como la del teléfono (lugar sugerido del mundo, 128×128×10, 7 fundadores) jugada `days` días. */
function firstYear(seed: number, days: number, careless: boolean) {
  const ch = newWorldChoice(seed);
  const sg = ch.suggestions[seed % ch.suggestions.length];
  const sim = new Sim({ ...REAL_SITE, seed, site: siteAt(ch.world, sg.x, sg.y) });
  registerSystems(sim);
  const people = sim.people as People;
  const s = newStrategy();
  // Fase 6f: la descuidada es la del diseño (juega cada día pero nunca deja descansar un bancal); ver decisiones.
  s.careless = careless;
  let pregnant = false;
  let fertileCouple = false;
  let wrongReason = 0;
  for (let d = 0; d < days; d++) {
    strategyDay(sim, s);
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    for (let p = 0; p < people.count; p++) if (people.pregUntil[p] > 0 || people.mother[p] > 0) pregnant = true;
    const f = people.familyOutlook();
    if (f.fertileCouples > 0) fertileCouple = true;
    // Con una pareja en edad fértil, comida y lugar, no hay causa que decir; sin ella, siempre la hay.
    const g = people.growthStatus();
    if (g.food > 0 && g.space > 0 && (f.fertileCouples > 0) === (g.reason !== null)) wrongReason++;
  }
  const arrivals = eventsOf(sim)!.state.chronicle.filter((c) => ARRIVALS.has(c.e)).length;
  return { sim, people, arrivals, pregnant, fertileCouple, wrongReason };
}

describe("la colonia crece en el primer año", () => {
  it("6 semillas × 1 año (estrategia y descuidada): casi siempre una llegada y una familia posible, sin explotar", () => {
    const rows: string[] = [];
    let withArrival = 0;
    let withFamily = 0;
    let runs = 0;
    for (const careless of [false, true])
      for (let seed = 1; seed <= 6; seed++) {
        const r = firstYear(seed, 60, careless);
        runs++;
        if (r.arrivals > 0) withArrival++;
        if (r.fertileCouple || r.pregnant) withFamily++;
        rows.push(`${careless ? "descuidada" : "estrategia"} ${seed}: ${r.arrivals} llegadas, vivos ${r.sim.agents.alive}, familia ${r.fertileCouple || r.pregnant}`);
        expect(r.sim.agents.alive, rows.at(-1)).toBeLessThanOrEqual(15);
        expect(r.wrongReason, `causa equivocada: ${rows.at(-1)}`).toBe(0);
      }
    expect(withArrival, rows.join("\n")).toBeGreaterThanOrEqual(runs - 1);
    expect(withFamily, rows.join("\n")).toBeGreaterThanOrEqual(runs - 2);
  }, 60_000);

  it("los rezagados llegan una sola vez, desde el día 16, también en una semilla de sabor bajo", () => {
    // Semilla con sabor 5 % para el forastero (antes: nadie llegaba en años).
    let seed = 1;
    while (seedFlavor(seed, "social_forastero") > 5) seed++;
    const r = firstYear(seed, 60, false);
    const rez = eventsOf(r.sim)!.state.chronicle.filter((c) => c.e === REZAGADOS_EVENT);
    expect(rez.length).toBe(1);
    expect(rez[0].t).toBeGreaterThanOrEqual(15 * TICKS_PER_DAY);
    // Sin explotar: menos de 15 vivos al año (era ARRIVALS_SMALL_POP + 3 cuando el umbral valía 12; con 36 el tope
    // quedaba flojo, así que se deja el número de antes; decisión "La población crece despacio", 2026-12-26).
    expect(r.sim.agents.alive).toBeLessThan(15);
  }, 30_000);
});

describe("fundadores y causa de que no nazcan niños", () => {
  it("la expedición es de 18 a 56 años y casi siempre trae una mujer en edad plena de tener hijos", () => {
    let withYoungWoman = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const sim = new Sim({ w: 24, h: 24, d: 2, seed, colonists: 7 });
      const people = installPeople(sim);
      let young = false;
      for (let p = 0; p < people.count; p++) {
        const a = people.ageOf(p);
        expect(a).toBeGreaterThanOrEqual(FOUNDER_AGE_MIN);
        expect(a).toBeLessThanOrEqual(FOUNDER_AGE_MIN + 2 * (FOUNDER_AGE_DRAW - 1));
        if (people.sex[p] === Sex.Mujer && fertility(a, Sex.Mujer) === 100) young = true;
      }
      if (young) withYoungWoman++;
    }
    expect(withYoungWoman).toBeGreaterThanOrEqual(75);
  });

  it("dice la causa concreta: solteros que no se buscan, parejas mayores, faltan jóvenes; y va a Pendientes", () => {
    const sim = new Sim({ w: 24, h: 24, d: 2, seed: 5, colonists: 4 });
    const people = installPeople(sim);
    sim.stock.food = 1000;
    // Sin parejas: dos mujeres (0, 1) y dos hombres (2, 3), todos de 30 años y sin lazos.
    for (let p = 0; p < 4; p++) {
      people.sex[p] = p < 2 ? Sex.Mujer : Sex.Hombre;
      people.age0[p] = 30;
      for (let q = 0; q < 4; q++) if (people.relationKind(p, q) === RelKind.Pareja) people.setRelation(p, q, RelKind.Amistad, 10);
    }
    sim.step();
    let g = people.growthStatus();
    expect(g.reason).toMatch(/No hay parejas en edad de tener hijos\. .+ y .+ podrían formar una/);
    // Una pareja joven: no hay nada que decir.
    people.setRelation(0, 2, RelKind.Pareja, 80);
    people.setRelation(2, 0, RelKind.Pareja, 80);
    sim.step();
    expect(people.growthStatus().reason).toBeNull();
    // La pareja envejece y los otros dos también: nadie con quién formar familia.
    for (let p = 0; p < 4; p++) people.age0[p] = 62;
    sim.step();
    g = people.growthStatus();
    expect(g.reason).toMatch(/^Las parejas que hay ya no están en edad de tener hijos/);
    expect(g.short).toBe("Sin hijos: faltan mujeres jóvenes"); // el soltero de 62 todavía podría
    // Pendientes la muestra desde el día 15, y al tocar abre el almacén (Familias).
    const base = { cards: [], readCards: new Set<number>(), colonists: [], newDeaths: new Set<number>(), food: 100, alive: 4, hungry: 0, goalsDone: [] };
    const slow = { growth: { ...g }, injured: [], unreachable: [], idle: [], openJobs: 0 } as never;
    expect(buildPending({ ...base, slow, day: 3 }).some((i) => i.key === "growth")).toBe(false);
    const it = buildPending({ ...base, slow, day: 20 }).find((i) => i.key === "growth");
    expect(it?.text).toBe("Sin hijos: faltan mujeres jóvenes");
    expect(it?.action).toEqual({ kind: "store" });
  });

  it("la partida de David (año 2, 7 vivos, una pareja con una mujer de 58): dice la causa y deja venir gente", () => {
    const sim = new Sim({ w: 48, h: 48, d: 3, seed: 3, colonists: 7 });
    registerSystems(sim);
    const people = sim.people as People;
    sim.stock.food = 2000;
    // Mirta 53, Doran 56, Erza 65, Bastián 38, Tórvalo 30 (pareja de Selma, 58), Ruda 33.
    const who: [number, number][] = [[Sex.Mujer, 53], [Sex.Hombre, 56], [Sex.Mujer, 65], [Sex.Hombre, 38], [Sex.Hombre, 30], [Sex.Mujer, 58], [Sex.Mujer, 33]];
    for (let p = 0; p < 7; p++) {
      people.sex[p] = who[p][0];
      people.age0[p] = who[p][1];
      for (let q = 0; q < 7; q++) if (q !== p && people.relationKind(p, q) === RelKind.Pareja) people.setRelation(p, q, RelKind.Amistad, 10);
    }
    people.setRelation(4, 5, RelKind.Pareja, 80);
    people.setRelation(5, 4, RelKind.Pareja, 80);
    sim.step();
    const g = people.growthStatus();
    expect(g.reason).toBe(
      `No hay parejas en edad de tener hijos. ${sim.names[6]} y ${sim.names[3]} podrían formar una, pero todavía no se buscan: se acercan charlando y comiendo juntos.`,
    );
    // El director: una sola familia posible, así que faltan familias y "Gente de otro clan" puede salir en primavera.
    const m = colonyMetrics(sim);
    expect(m.familias_posibles).toBe(1);
    expect(m.faltan_familias).toBeGreaterThanOrEqual(1);
    const ctx = eventsOf(sim)!.ctx;
    const mig = TEMPLATES.get("social_migrantes")!.condiciones.filter((c) => !("m" in c && (c.m === "dia" || c.m === "dias_sin_hambre" || c.m === "lugar_libre")));
    expect(cumpleTodas(mig, ctx)).toBe(true);
  });
});
