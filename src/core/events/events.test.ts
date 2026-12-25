import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile, Mark } from "../map";
import { Activity } from "../agents";
import { registerSystems } from "../systems";
import { People } from "../people";
import { F, NUM_FACETS, RelKind } from "../people/data";
import { SKILLS } from "../people/api";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { EVENTOS_ERA1 } from "../../content/events-era1";
import { eventsOf, goalsView, colonyMetrics, cumple, elegirActores, type EventsModule } from ".";
import { loreOf } from "../lore";
import { seedLoreScenario } from "../lore/testkit";

const S = (id: string) => SKILLS.indexOf(id as (typeof SKILLS)[number]);

// ---------------------------------------------------------------------------------------------
// Escenario armado: una sala de 80 casillas en z=1 junto al agua, galerías en z=2..5, escalera,
// colonos repartidos por profundidad y personas con los rasgos que piden las plantillas.
// ---------------------------------------------------------------------------------------------
const DAY10_SPRING = 9 * TICKS_PER_DAY + 600; // día 10, primavera del año 1

function armed(seed = 7, tick = DAY10_SPRING): { sim: Sim; ev: EventsModule; people: People } {
  const sim = new Sim({ w: 40, h: 40, d: 6, seed, colonists: 8 });
  const m = sim.map;
  for (let z = 1; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = Tile.Rock;
  for (let y = 5; y <= 12; y++) for (let x = 5; x <= 14; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  for (let y = 5; y <= 8; y++) m.tiles[m.idx(15, y, 1)] = Tile.Water;
  for (let z = 2; z < m.d; z++) for (let y = 20; y <= 22; y++) for (let x = 5; x <= 9; x++) m.tiles[m.idx(x, y, z)] = Tile.Open;
  for (let z = 0; z < m.d; z++) m.tiles[m.idx(20, 20, z)] = Tile.Stair;
  m.version++;
  const place = [m.idx(6, 6, 1), m.idx(10, 10, 1), m.idx(6, 21, 2), m.idx(6, 21, 3), m.idx(6, 21, 4), m.idx(20, 25, 0), m.idx(21, 25, 0), m.idx(22, 25, 0)];
  place.forEach((p, a) => (sim.agents.pos[a] = p));
  registerSystems(sim, { events: { director: false, goals: false } });
  sim.tick = tick;
  sim.stock.food = 200;
  sim.stock.stone = 100;
  sim.stock.ore = 50;
  const people = sim.people as People;
  const fs = (p: number, f: number, v: number) => (people.facet[p * NUM_FACETS + f] = v);
  const sk = (p: number, s: string, v: number) => (people.skill[p * SKILLS.length + S(s)] = v);
  for (let p = 0; p < 8; p++) {
    people.moodV[p] = 20;
    for (const f of [F.alegria, F.aventura, F.terquedad, F.imaginacion]) fs(p, f, 50);
  }
  fs(0, F.imaginacion, 90);
  sk(0, "artesania", 6);
  sk(0, "mineria", 5);
  fs(1, F.alegria, 90);
  fs(2, F.aventura, 10);
  sk(6, "social", 3);
  fs(7, F.terquedad, 90);
  people.moodV[5] = -20;
  people.setRelation(0, 1, RelKind.Conocido, 10);
  people.setRelation(1, 0, RelKind.Conocido, 10);
  const ev = eventsOf(sim)!;
  ev.ctx.metrics.markDirty();
  ev.ctx.metrics.refresh(true);
  return { sim, ev, people };
}

/** La sala del escenario, alargada a 10 × 12 sin pilares: deja un vano sin apoyo de más de 30 casillas. */
function salaSinColumnas(sim: Sim): void {
  const m = sim.map;
  for (let y = 13; y <= 16; y++) for (let x = 5; x <= 14; x++) m.setTile(m.idx(x, y, 1), Tile.Open);
  const mt = eventsOf(sim)!.ctx.metrics;
  mt.markDirty();
  mt.refresh(true);
}

/** Ajustes por plantilla para que su causa exista. */
const TWEAKS: Record<string, (sim: Sim) => void> = {
  // Autonomía, tramo 2 ("Columnas que sostienen"): el derrumbe pide un vano sin apoyo de 30 (vano_mayor), no 30
  // casillas juntas: la sala del escenario (10 × 8, con agua a un lado) deja 26; se alarga a 10 × 12 (sin pilares).
  subsuelo_derrumbe: (sim) => salaSinColumnas(sim),
  natural_helada: (sim) => (sim.tick = 3 * TICKS_PER_SEASON + 9 * TICKS_PER_DAY),
  natural_otono_generoso: (sim) => (sim.tick = 2 * TICKS_PER_SEASON + 2 * TICKS_PER_DAY),
  social_reparto_escaso: (sim) => (sim.stock.food = 5),
  social_primer_entierro: (sim) => {
    sim.agents.activity[7] = Activity.Dead;
    sim.agents.alive--;
  },
  natural_rayo_seco: (sim) => (sim.tick = TICKS_PER_SEASON + 9 * TICKS_PER_DAY),
  espiritu_rito_difuntos: (sim) => {
    lore(sim);
    sim.agents.activity[7] = Activity.Dead;
    sim.agents.alive--;
    eventsOf(sim)!.state.lastFired.set("social_primer_entierro", sim.tick);
  },
  espiritu_enojo: (sim) => {
    lore(sim);
    for (const sp of loreOf(sim)!.st.spirits) sp.fa = -50;
  },
  espiritu_buenas_senales: (sim) => {
    lore(sim);
    for (const sp of loreOf(sim)!.st.spirits) sp.fa = 50;
  },
  // Día 21 (verano), sin hambre hace 10 días y todos mujeres jóvenes: nadie tiene con quién formar familia.
  social_migrantes: (sim) => {
    sim.tick = 20 * TICKS_PER_DAY + 600;
    eventsOf(sim)!.state.daysNoHunger = 10;
    const people = sim.people as People;
    for (let p = 0; p < people.count; p++) {
      people.sex[p] = 0;
      people.age0[p] = 25;
      people.agentOf[p] = p; // sin pasos de simulación, persona → colono no está armado
    }
  },
};
// Tradición y espíritus (fase 3): relatos de cada tono y estado, creyentes y escépticos.
const lore = (sim: Sim) => seedLoreScenario(sim, eventsOf(sim)!.ctx);
for (const t of EVENTOS_ERA1)
  if (!TWEAKS[t.id] && (/^(tradicion|espiritu)_/.test(t.id) || ["personal_preguntas_sin_fin", "arrebato_vision"].includes(t.id))) TWEAKS[t.id] = lore;

const BRACES = /[{}]/;

function fire(id: string, option?: number): { sim: Sim; ev: EventsModule; card: number } {
  const { sim, ev } = armed();
  TWEAKS[id]?.(sim);
  const card = ev.director.trigger(id);
  if (card > 0 && option !== undefined) sim.apply({ type: "choose", card, option });
  return { sim, ev, card };
}

describe("métricas de la colonia", () => {
  it("cuentan salas, agua, casillas, escaleras, huertos y profundidad en un mapa hecho a mano", () => {
    const sim = new Sim({ w: 12, h: 12, d: 3, seed: 1, colonists: 2 });
    const m = sim.map;
    for (let z = 1; z < 3; z++) for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) m.tiles[m.idx(x, y, z)] = Tile.Rock;
    // Sala de 6×5 = 30 en z=1, partida por una fila de escaleras en x=4 → 4×5 = 20 y 1×5 = 5.
    for (let y = 2; y <= 6; y++) for (let x = 1; x <= 6; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
    m.tiles[m.idx(2, 2, 1)] = Tile.Farm; // un huerto cuenta como suelo de la sala
    m.tiles[m.idx(7, 3, 1)] = Tile.Water; // agua junto a (6,3)
    m.tiles[m.idx(0, 0, 2)] = Tile.Open; // casilla suelta en z=2
    m.tiles[m.idx(5, 5, 0)] = Tile.Farm;
    m.tiles[m.idx(9, 9, 0)] = Tile.Stair;
    m.tiles[m.idx(9, 9, 1)] = Tile.Stair;
    m.version++;
    registerSystems(sim, { events: { director: false, goals: false } });
    let v = colonyMetrics(sim);
    expect(v.sala_mayor).toBe(30);
    expect(v.agua_expuesta).toBe(1);
    expect(v.casillas_excavadas).toBe(30 + 1 + 1); // sala + suelta + escalera de z=1
    expect(v.escaleras).toBe(2);
    expect(v.huertos).toBe(2);
    expect(v.profundidad_max).toBe(1);
    expect(v.poblacion).toBe(2);
    expect(v.dia).toBe(1);
    // Una columna de escaleras parte la sala.
    for (let y = 2; y <= 6; y++) m.setTile(m.idx(4, y, 1), Tile.Stair);
    sim.tick += 100;
    v = colonyMetrics(sim);
    expect(v.sala_mayor).toBe(15); // x = 1..3
    expect(v.escaleras).toBe(7);
    // Un colono en z=2 sube la profundidad, que no vuelve a bajar.
    sim.agents.pos[0] = m.idx(0, 0, 2);
    sim.tick += 100;
    expect(colonyMetrics(sim).profundidad_max).toBe(2);
    sim.agents.pos[0] = m.idx(1, 1, 0);
    sim.tick += 100;
    expect(colonyMetrics(sim).profundidad_max).toBe(2);
  });

  it("miden ánimo, crisis, muertes y riqueza", () => {
    const { sim, ev, people } = armed();
    const v0 = colonyMetrics(sim);
    expect(v0.animo_min).toBe(-20);
    expect(v0.animo_medio).toBe(Math.trunc((20 * 7 - 20) / 8));
    expect(v0.riqueza).toBeGreaterThan(8 * 40);
    sim.agents.activity[3] = Activity.Dead;
    sim.agents.alive--;
    people.forceBreak(4);
    sim.tick++;
    const v = colonyMetrics(sim);
    expect(v.muertes).toBe(1);
    expect(v.muertes_recientes).toBe(1);
    expect(v.poblacion).toBe(7);
    expect(v.en_crisis).toBe(1);
    expect(v.tension).toBeGreaterThanOrEqual(20);
    expect(ev.state.deaths.get(3)).toBe(sim.tick);
  });
});

describe("condiciones y actores", () => {
  it("evalúan cada tipo de condición", () => {
    const { ev } = armed();
    const ctx = ev.ctx;
    expect(cumple({ m: "poblacion", op: "==", v: 8 }, ctx)).toBe(true);
    expect(cumple({ m: "comida", op: ">=", v: 25, porColono: true }, ctx)).toBe(true); // 200 >= 25 × 8
    expect(cumple({ m: "comida", op: ">=", v: 26, porColono: true }, ctx)).toBe(false);
    expect(cumple({ estacion: ["primavera"] }, ctx)).toBe(true);
    expect(cumple({ estacion: ["invierno", "otoño"] }, ctx)).toBe(false);
    expect(cumple({ bandera: "x", es: false }, ctx)).toBe(true);
    ctx.st.flags.set("x", ctx.tick + 10);
    expect(cumple({ bandera: "x", es: true }, ctx)).toBe(true);
    expect(cumple({ ocurrio: "natural_temblor" }, ctx)).toBe(false);
    expect(cumple({ noOcurrio: "natural_temblor" }, ctx)).toBe(true);
    ctx.st.lastFired.set("natural_temblor", ctx.tick - 3 * TICKS_PER_DAY);
    expect(cumple({ ocurrio: "natural_temblor" }, ctx)).toBe(true);
    expect(cumple({ ocurrio: "natural_temblor", dias: 2 }, ctx)).toBe(false);
    expect(cumple({ cumplido: "enc_refugio" }, ctx)).toBe(false);
    ctx.st.done.push("enc_refugio");
    expect(cumple({ cumplido: "enc_refugio" }, ctx)).toBe(true);
    expect(cumple({ noCumplido: "enc_refugio" }, ctx)).toBe(false);
    expect(cumple({ hayColono: { profundidad: 4 } }, ctx)).toBe(true);
    expect(cumple({ hayColono: { profundidad: 5 } }, ctx)).toBe(false);
    expect(cumple({ hayColono: { rasgo: { id: "terquedad", es: "alto" } } }, ctx)).toBe(true);
    expect(cumple({ hayColono: { oficio: { id: "artesania", min: 6 } } }, ctx)).toBe(true);
    expect(cumple({ hayColono: { oficio: { id: "artesania", min: 7 } } }, ctx)).toBe(false);
  });

  it("eligen con cada forma y respetan relaciones y disponibilidad", () => {
    const { ev, people } = armed();
    const ctx = ev.ctx;
    const one = (actor: Parameters<typeof elegirActores>[1]) => elegirActores(ctx, actor, null, null, 0)![0];
    expect(one([{ rol: "a", filtro: {}, elegir: "mas_habil", oficioClave: "artesania" }])).toBe(0);
    expect(one([{ rol: "a", filtro: {}, elegir: "mas_triste" }])).toBe(5);
    people.moodV[3] = 60;
    expect(one([{ rol: "a", filtro: {}, elegir: "mas_feliz" }])).toBe(3);
    const ages = [...Array(8).keys()].map((p) => people.ageOf(p));
    expect(ages[one([{ rol: "a", filtro: {}, elegir: "mas_viejo" }])]).toBe(Math.max(...ages));
    expect(ages[one([{ rol: "a", filtro: {}, elegir: "mas_joven" }])]).toBe(Math.min(...ages));
    expect(elegirActores(ctx, [{ rol: "a", filtro: { profundidad: 9 } }], null, null, 0)).toBeNull();
    // Relación: b debe conocer a a.
    const ab = elegirActores(ctx, [{ rol: "a", filtro: { profundidad: 1 }, elegir: "mas_habil", oficioClave: "artesania" }, { rol: "b", filtro: { relacion: { con: "a", tipo: "cualquiera" } } }], null, null, 0)!;
    expect(ab[0]).toBe(0);
    expect(people.relationKind(ab[1], 0) >= 0 || people.relationKind(0, ab[1]) >= 0).toBe(true);
    // Un herido no está disponible salvo con disponible: false.
    ctx.st.injuries.set(0, { g: 0, u: ctx.tick + 100 });
    expect(one([{ rol: "a", filtro: {}, elegir: "mas_habil", oficioClave: "artesania" }])).not.toBe(0);
    expect(one([{ rol: "a", filtro: { disponible: false }, elegir: "mas_habil", oficioClave: "artesania" }])).toBe(0);
  });

  it("al azar: la misma semilla da los mismos actores", () => {
    const pick = () => {
      const { sim, ev } = armed(11);
      return [0, 1, 2, 3, 4].map(() => elegirActores(ev.ctx, [{ rol: "a", filtro: {} }, { rol: "b", filtro: {} }], sim.stream("director"), null, 0));
    };
    const a = pick();
    expect(pick()).toEqual(a);
    expect(new Set(a.map((x) => x![0])).size).toBeGreaterThan(1);
  });
});

describe("contenido: cada evento puede dispararse", () => {
  for (const t of EVENTOS_ERA1) {
    it(`${t.id}`, () => {
      const opts = t.opciones ? t.opciones.map((_, k) => k) : [undefined];
      for (const option of opts) {
        const { sim, ev, card } = fire(t.id, option);
        expect(card, `${t.id} no salió en el escenario armado`).toBeGreaterThan(0);
        const c = ev.state.chronicle[ev.state.chronicle.length - 1];
        expect(c.e).toBe(t.id);
        expect(c.x).not.toMatch(BRACES);
        for (const line of sim.log) expect(line).not.toMatch(BRACES);
        const shown = option === undefined ? sim.cards.find((x) => x.id === card)! : null;
        if (shown) {
          expect(shown.title + shown.text + (shown.cause ?? "")).not.toMatch(BRACES);
          expect(shown.gravity).toBe(t.gravedad);
          expect(shown.cause?.length).toBeGreaterThan(0);
        }
        if (option !== undefined) {
          expect(sim.cards.some((x) => x.id === card)).toBe(false);
          expect(ev.state.pending.size).toBe(0);
        }
      }
    });
  }

  it("las cartas con opciones esconden las que no se pueden pagar", () => {
    const { sim, ev } = armed();
    sim.stock.stone = 2;
    const card = ev.director.trigger("subsuelo_filtracion");
    // Sin piedra para sellar queda una decisión real (REV3-01): cavar una zanja o dejarla correr.
    expect(sim.cards.find((c) => c.id === card)!.options).toEqual(["Cavarle una zanja", "Dejarla correr"]);
    sim.apply({ type: "choose", card, option: 0 });
    expect(sim.stock.stone).toBe(2); // no pagó lo que no tenía
    expect(colonyMetrics(sim).agua_expuesta).toBeGreaterThan(0);
  });

  it("las cadenas se cumplen: arrebato, obra y artefacto", () => {
    const { sim, ev } = armed();
    const card = ev.director.trigger("arrebato_inicio");
    sim.apply({ type: "choose", card, option: 0 });
    expect(sim.stock.ore).toBe(46);
    expect(ev.state.chains.map((c) => c.e)).toEqual(["arrebato_obra"]);
    sim.tick += 2 * TICKS_PER_DAY + 1;
    ev.director.run();
    expect(ev.state.chronicle.some((c) => c.e === "arrebato_obra")).toBe(true);
    expect(colonyMetrics(sim).artefactos).toBe(1);
    expect(ev.state.artifacts[0].p).toBe(0);
  });

  it("el derrumbe tapa parte de la sala mayor, nunca una escalera, y deja heridos fuera de la roca", () => {
    const { sim, ev } = armed();
    salaSinColumnas(sim); // el derrumbe mira el vano sin apoyo (autonomía, tramo 2)
    const before = colonyMetrics(sim);
    ev.director.trigger("subsuelo_derrumbe");
    const after = colonyMetrics(sim);
    expect(after.sala_mayor).toBeLessThan(before.sala_mayor);
    expect(after.escaleras).toBe(before.escaleras);
    for (let a = 0; a < 8; a++) expect(sim.map.walkable(sim.agents.pos[a])).toBe(true);
    expect(after.heridos).toBeGreaterThanOrEqual(1);
    expect(ev.state.offered.some((o) => o.id === "enc_columnas")).toBe(true);
  });

  it("efectos: pensamientos con motivo visible, pausa que corta el trabajo y crisis", () => {
    const { sim, ev, people } = armed();
    const card = ev.director.trigger("personal_extrana_el_cielo");
    sim.apply({ type: "choose", card, option: 0 });
    const reasons = people.card(2).reasons;
    expect(reasons.some((r) => r.label === "Vio el cielo otra vez" && r.value === 8)).toBe(true);
    expect(people.resting(2)).toBe("Mira el cielo");
    sim.tick += TICKS_PER_DAY;
    expect(people.resting(2)).toBeNull();
    ev.director.trigger("arrebato_fracaso");
    expect(colonyMetrics(sim).en_crisis).toBe(1);
  });
});

describe("director", () => {
  it("con ánimo medio bajo −25 no salen malas personales ni sociales (calmo: el antiespiral de antes)", () => {
    const { ev, people } = armed();
    ev.ctx.st.dureza = "refugio"; // calmo (un juego desquiciado, 2026-12-24: el antiespiral corta solo en calmo)
    for (let p = 0; p < 8; p++) people.moodV[p] = -60;
    ev.ctx.st.lastBad = -1e9;
    ev.ctx.metrics.refresh(true);
    for (const t of EVENTOS_ERA1)
      if ((t.familia === "personal" || t.familia === "social") && (t.gravedad === "mala" || t.gravedad === "amenaza")) expect(ev.director.candidate(t), t.id).toBe(false);
    for (let p = 0; p < 8; p++) people.moodV[p] = -10;
    people.moodV[5] = -20;
    ev.ctx.metrics.refresh(true);
    expect(ev.director.candidate(EVENTOS_ERA1.find((t) => t.id === "personal_rencilla")!)).toBe(true);
  });

  it("un juego desquiciado (C2): en clásico el ánimo bajo pesa la mitad en vez de cortar; en Desquiciado no frena", () => {
    const { ev, people } = armed();
    ev.ctx.st.lastBad = -1e9;
    const t = EVENTOS_ERA1.find((x) => x.id === "personal_rencilla")!;
    for (let p = 0; p < 8; p++) people.moodV[p] = -10;
    people.moodV[5] = -20;
    ev.ctx.metrics.refresh(true);
    const w0 = ev.director.weightOf(t);
    for (let p = 0; p < 8; p++) people.moodV[p] = -60;
    ev.ctx.metrics.refresh(true);
    expect(ev.director.candidate(t)).toBe(true);
    expect(ev.director.weightOf(t)).toBe(Math.max(1, Math.trunc(w0 / 2)));
    ev.ctx.st.dureza = "polvo_y_ceniza"; // Desquiciado
    expect(ev.director.candidate(t)).toBe(true);
    expect(ev.director.weightOf(t)).toBe(w0);
  });

  it("es determinista: misma semilla, mismos eventos y misma huella", () => {
    const run = () => {
      const sim = new Sim({ w: 40, h: 40, d: 4, seed: 99, colonists: 7 });
      registerSystems(sim);
      sim.apply({ type: "designate", x0: 20, y0: 20, x1: 20, y1: 20, z: 0, mark: Mark.Stair });
      sim.apply({ type: "designate", x0: 20, y0: 20, x1: 20, y1: 20, z: 1, mark: Mark.Stair });
      sim.apply({ type: "designate", x0: 14, y0: 14, x1: 26, y1: 26, z: 1, mark: Mark.Dig });
      for (let t = 0; t < 15 * TICKS_PER_DAY; t++) sim.step();
      return sim;
    };
    const a = run();
    const b = run();
    expect(eventsOf(a)!.state.eventsFired).toBeGreaterThan(3);
    expect(eventsOf(b)!.state.chronicle).toEqual(eventsOf(a)!.state.chronicle);
    expect(stateHash(b)).toBe(stateHash(a));
  });

  it("guardar y cargar conserva el estado del director exacto, y dos cargas siguen igual", () => {
    const sim = new Sim({ w: 40, h: 40, d: 4, seed: 5, colonists: 7 });
    registerSystems(sim);
    for (let t = 0; t < 8 * TICKS_PER_DAY; t++) sim.step();
    const st = eventsOf(sim)!.state;
    expect(st.eventsFired).toBeGreaterThan(0);
    const buf = saveSim(sim);
    const load = () => {
      const s = loadSim(buf);
      registerSystems(s);
      return s;
    };
    const b = load();
    expect(new Uint8Array(eventsOf(b)!.state.serialize())).toEqual(new Uint8Array(st.serialize()));
    expect(b.cards).toEqual(sim.cards);
    const c = load();
    for (let t = 0; t < 6 * TICKS_PER_DAY; t++) {
      b.step();
      c.step();
    }
    expect(stateHash(c)).toBe(stateHash(b));
    expect(eventsOf(c)!.state.chronicle).toEqual(eventsOf(b)!.state.chronicle);
  });

  it("con Viejo Martillo salen entre 0,6 y 1,2 eventos por día en una colonia que trabaja", () => {
    // Fase 6g: 16 semillas (antes 12): con 12 la media quedaba al borde (0,604 en main) y cualquier cambio de la
    // partida la movía de un lado al otro; con 48 semillas da 0,615 antes y 0,628 con la 6g.
    let events = 0;
    let days = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const sim = new Sim({ w: 40, h: 40, d: 4, seed, colonists: 7 });
      registerSystems(sim, { events: { ritmo: "viejo_martillo", dureza: "cronica" } });
      sim.stock.food = 400;
      sim.apply({ type: "designate", x0: 20, y0: 20, x1: 20, y1: 20, z: 0, mark: Mark.Stair });
      sim.apply({ type: "designate", x0: 20, y0: 20, x1: 20, y1: 20, z: 1, mark: Mark.Stair });
      sim.apply({ type: "designate", x0: 14, y0: 14, x1: 26, y1: 26, z: 1, mark: Mark.Dig });
      for (let t = 0; t < 24 * TICKS_PER_DAY; t++) {
        sim.step();
        // El jugador responde siempre la primera opción enseguida.
        for (const c of sim.cards) if (c.options.length) sim.apply({ type: "choose", card: c.id, option: 0 });
      }
      events += eventsOf(sim)!.state.eventsFired;
      days += 24;
    }
    const rate = events / days;
    expect(rate).toBeGreaterThanOrEqual(0.6);
    expect(rate).toBeLessThanOrEqual(1.2);
  }, 120_000);
});

describe("encargos", () => {
  it("una partida nueva ofrece la escalera y el huerto; al cumplir uno sale otro en la misma pasada", () => {
    const sim = new Sim({ w: 40, h: 40, d: 4, seed: 3, colonists: 7 });
    registerSystems(sim);
    for (let t = 0; t < 10; t++) sim.step();
    const ids = goalsView(sim).map((g) => g.id);
    expect(ids).toContain("enc_primera_escalera");
    expect(ids).toContain("enc_primer_huerto");
    // Cumplir "Entrar en la montaña": una escalera en z=1.
    const m = sim.map;
    m.setTile(m.idx(20, 20, 0), Tile.Stair);
    m.setTile(m.idx(20, 20, 1), Tile.Stair);
    for (let t = 0; t < 30; t++) sim.step(); // ≤ 3 s reales a 1×
    const after = goalsView(sim).map((g) => g.id);
    expect(after).not.toContain("enc_primera_escalera");
    expect(after).toContain("enc_refugio"); // salió el siguiente
    expect(eventsOf(sim)!.state.done).toContain("enc_primera_escalera");
    expect(sim.log.some((l) => l.includes("Entrar en la montaña"))).toBe(true);
  });

  it("descartar: uno por día, y repetir el registro de órdenes da lo mismo", () => {
    const play = (log?: Sim["commandLog"]) => {
      const sim = new Sim({ w: 40, h: 40, d: 4, seed: 4, colonists: 7 });
      registerSystems(sim);
      const cmds = log ? [...log] : null;
      for (let t = 0; t < 3 * TICKS_PER_DAY; t++) {
        if (cmds) while (cmds.length && cmds[0].tick === sim.tick) sim.apply(cmds.shift()!.cmd);
        else if (t === 2 * TICKS_PER_DAY + 50 || t === 2 * TICKS_PER_DAY + 60) {
          const g = goalsView(sim);
          sim.apply({ type: "discard_goal", goal: g[g.length - 1].id });
        }
        sim.step();
      }
      return sim;
    };
    const a = play();
    expect(a.commandLog.filter((c) => c.cmd.type === "discard_goal").length).toBe(2);
    expect(a.log.some((l) => l.includes("un encargo por día"))).toBe(true);
    const b = play(a.commandLog);
    expect(goalsView(b)).toEqual(goalsView(a));
    expect(stateHash(b)).toBe(stateHash(a));
  });
});

describe("primeras veces (REV-P2)", () => {
  it("la figura tallada dice «primera» solo la primera vez", () => {
    const { ev } = armed();
    expect(ev.director.trigger("personal_figura_tallada")).toBeGreaterThan(0);
    const first = ev.state.chronicle[ev.state.chronicle.length - 1].x;
    expect(first).toMatch(/primera figura/);
    expect(ev.director.trigger("personal_figura_tallada")).toBeGreaterThan(0);
    const second = ev.state.chronicle[ev.state.chronicle.length - 1].x;
    expect(second).not.toMatch(/primer/);
  });
});

describe("director v2: afinidad y novedad", () => {
  it("la cultura del clan cambia el peso: un clan que valora la tradición cuenta más relatos", () => {
    const { ev, people } = armed();
    const t = [...EVENTOS_ERA1].find((e) => e.id === "tradicion_relato_al_fuego")!;
    people.culture[0] = 35; // tradición
    const hi = ev.director.affinity(t);
    people.culture[0] = -35;
    const lo = ev.director.affinity(t);
    expect(hi).toBeGreaterThan(150);
    expect(lo).toBeLessThan(60);
  });

  it("lo que salió hace poco pesa menos y recupera su peso con los días", () => {
    const { sim, ev } = armed();
    const t = EVENTOS_ERA1.find((e) => e.id === "personal_figura_tallada")!;
    const never = ev.director.novelty(t);
    ev.state.lastFired.set(t.id, sim.tick);
    const now = ev.director.novelty(t);
    ev.state.lastFired.set(t.id, sim.tick - 30 * TICKS_PER_DAY);
    const later = ev.director.novelty(t);
    expect(now).toBeLessThan(later);
    expect(now).toBeLessThan(never);
  });
});
