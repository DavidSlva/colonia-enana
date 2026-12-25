import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Rng } from "../rng";
import { registerSystems } from "../systems";
import { People } from "../people";
import { NUM_NEEDS, NUM_VALUES, N, V } from "../people/data";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { ESFERAS_DE_SIEMPRE, LIMITES } from "../../content/types";
import { ETAPAS } from "../../content/tradicion";
import { eventsOf, cumple, applyEffect } from "../events";
import { chronicle } from "../events/director";
import { generateSpirits, loreOf, storiesOf, traditionView, pantheonView, beliefOf, LORE_BLOB, ANGRY, PLEASED, type Lore } from ".";
import { seedLoreScenario } from "./testkit";

function colony(seed = 3, colonists = 8): { sim: Sim; lore: Lore; people: People } {
  const sim = new Sim({ w: 32, h: 32, d: 3, seed, colonists });
  registerSystems(sim, { events: { director: false, goals: false } });
  sim.stock.food = 500;
  const ev = eventsOf(sim)!;
  ev.ctx.metrics.refresh(true);
  return { sim, lore: loreOf(sim)!, people: sim.people as People };
}

const days = (sim: Sim, n: number) => {
  for (let t = 0; t < n * TICKS_PER_DAY; t++) sim.step();
};

describe("espíritus de la roca", () => {
  it("se generan por semilla, con nombres distintos y todas las esferas repartidas", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const a = generateSpirits(new Rng(seed, "espiritus"));
      const b = generateSpirits(new Rng(seed, "espiritus"));
      expect(a).toEqual(b);
      expect(a).toHaveLength(3);
      expect(new Set(a.map((s) => s.n)).size).toBe(3);
      expect(a.flatMap((s) => s.es).sort((x, y) => x - y)).toEqual(ESFERAS_DE_SIEMPRE.map((_, i) => i)); // MD7: las diez de siempre; las de las eras nacen con su era
      for (const s of a) {
        expect(s.n).toMatch(/^[A-Z][a-z]+$/);
        expect(s.mi.length).toBeLessThanOrEqual(LIMITES.texto);
        expect(s.mi).toContain(s.n);
        expect(s.mi).not.toMatch(/[{}]/);
      }
    }
    const names = new Set<string>();
    for (let seed = 1; seed <= 50; seed++) names.add(generateSpirits(new Rng(seed, "espiritus"))[0].n);
    expect(names.size).toBeGreaterThan(40);
  });

  it("los eventos de SENALES se leen como señales y mueven el favor; las ofrendas lo suben", () => {
    const { sim, lore, people } = colony();
    const ctx = eventsOf(sim)!.ctx;
    const k = lore.ownerOf("piedra");
    for (let p = 0; p < 8; p++) lore.setDevotion(p, p < 4 ? 80 : 5);
    chronicle(ctx, "Se derrumbó la sala grande.", 3, "subsuelo_derrumbe", [0]);
    chronicle(ctx, "Se derrumbó otra sala.", 3, "subsuelo_derrumbe", [0]);
    chronicle(ctx, "Se derrumbó otra más.", 3, "subsuelo_derrumbe", [0]);
    const sp = lore.st.spirits[k];
    expect(sp.se).toBe(3);
    expect(sp.fa).toBeLessThanOrEqual(ANGRY);
    expect(cumple({ espiritu: "enojado" }, ctx)).toBe(true);
    expect(cumple({ espiritu: "complacido" }, ctx)).toBe(false);
    expect(sim.log.some((l) => l.includes(`la mano de ${sp.n}`))).toBe(true);
    expect(pantheonView(sim).espiritus[k].estado).toBe("Enojado");
    expect(pantheonView(sim).espiritus[k].ultimaSenal).toBe("¡Derrumbe!");
    // Ofrenda: sube el favor, la devoción y la fe de los creyentes; no toca a los escépticos.
    const fe0 = people.need[0 * NUM_NEEDS + N.fe];
    people.need[0 * NUM_NEEDS + N.fe] = 100;
    const fa0 = sp.fa;
    applyEffect(ctx, { tipo: "ofrenda", favor: 30 }, { actors: [0, -1, -1], vars: { _esp: String(k) }, rng: new Rng(1) });
    expect(sp.fa).toBeGreaterThan(fa0);
    expect(people.need[0 * NUM_NEEDS + N.fe]).toBe(500);
    expect(lore.devotion(0)).toBeGreaterThan(80);
    expect(lore.devotion(5)).toBe(5);
    void fe0;
    // Sin señales, el favor vuelve a la indiferencia.
    sp.fa = PLEASED + 10;
    days(sim, 30);
    expect(sp.fa).toBe(0);
  });

  it("creencia por enano: creyentes con espíritu propio, devoción que vuelve a la de base y vistas", () => {
    const { sim, lore } = colony(9);
    const base = lore.baseDevotion(2);
    lore.setDevotion(2, base + 10);
    days(sim, 4);
    expect(lore.devotion(2)).toBe(base + 7); // tres pasadas diarias (días 2 a 4)
    const b = beliefOf(sim, 2)!;
    expect(b.espiritu).toBe(lore.st.spirits[lore.patron(2)].n);
    expect(b.etiqueta.length).toBeGreaterThan(0);
    const pv = pantheonView(sim);
    expect(pv.espiritus).toHaveLength(3);
    expect(pv.espiritus.reduce((s, e) => s + e.creyentes, 0)).toBe(pv.creyentes);
    for (const e of pv.espiritus) {
      expect(e.esferas.length).toBeGreaterThanOrEqual(3);
      expect(e.mito.length).toBeGreaterThan(20);
    }
  });
});

describe("tradición oral", () => {
  it("un hecho notable de la crónica se vuelve relato; uno menor, no", () => {
    const { sim, lore } = colony();
    const ctx = eventsOf(sim)!.ctx;
    // El clan llega con un mito de origen por espíritu, que saben todos.
    expect(lore.st.stories.map((s) => s.e)).toEqual(["mito_origen", "mito_origen", "mito_origen"]);
    expect(storiesOf(sim, 0).every((s) => s.etapa === "Mito")).toBe(true);
    chronicle(ctx, "Algo menor.", 1, "subsuelo_veta_brillante", [0]);
    expect(lore.st.stories).toHaveLength(3);
    chronicle(ctx, "Brina encontró una veta en el nivel 2.", 2, "subsuelo_veta_brillante", [0]);
    chronicle(ctx, "Se plantó el primer huerto.", 2, "enc_primer_huerto", []);
    expect(lore.st.stories).toHaveLength(4);
    const s = lore.st.stories[3];
    expect(s.ti).toBe("Algo brilla en la roca");
    expect(s.k).toContain(0);
    expect(s.f[s.k.indexOf(0)]).toBe(100);
    expect(storiesOf(sim, 0)[0].etapa).toBe("Fiel");
    expect(traditionView(sim).relatos).toHaveLength(4);
  });

  it("los relatos se cuentan, llegan a todos, se deforman y enseñan un valor", () => {
    const { sim, lore, people } = colony(4, 10);
    const ctx = eventsOf(sim)!.ctx;
    chronicle(ctx, `${sim.names[0]} encontró una veta en el nivel 2.`, 3, "subsuelo_veta_brillante", [0]);
    const s = lore.st.stories[3];
    s.k = [0];
    s.f = [100];
    const trabajo0 = people.culture[V.trabajo];
    ctx.st.flags.set("costumbre_cuentos", -1);
    // El registro guarda solo 8 líneas: se anota todo lo dicho para no depender de qué más pasó en esos 40 días.
    const said: string[] = [];
    const say = sim.say.bind(sim);
    sim.say = (m: string) => {
      said.push(m);
      say(m);
    };
    days(sim, 40);
    expect(s.k.length).toBe(10);
    expect(s.n).toBeGreaterThanOrEqual(6);
    expect(Math.min(...s.f)).toBeLessThan(100);
    expect(s.v).toBe(V.trabajo);
    expect(people.culture[V.trabajo]).toBeGreaterThan(trabajo0);
    expect(said.some((l) => l.includes("enseñanza del clan"))).toBe(true);
    // Oír un relato deja un pensamiento con motivo visible.
    expect([...ctx.st.thoughts.values()].flat().some((t) => t.l === "Oyó una hazaña del clan" || t.l === "Orgullo por los relatos del clan")).toBe(true);
  });

  it("cuatro etapas de texto: fiel, exagerado, confuso (sin nombres, con espíritu) y mito", () => {
    const { sim, lore } = colony();
    const ctx = eventsOf(sim)!.ctx;
    const name = sim.names[0];
    chronicle(ctx, `${name} encontró una veta en el nivel 2.`, 3, "subsuelo_veta_brillante", [0]);
    const s = lore.st.stories[3];
    const sp = lore.st.spirits[s.s].n;
    const texts = [100, 60, 30, 10].map((f) => lore.storyText(s, f));
    expect(texts[0]).toBe(`${name} encontró una veta en el nivel 2.`);
    expect(texts[1].startsWith(texts[0])).toBe(true);
    expect(texts[1].length).toBeGreaterThan(texts[0].length);
    expect(texts[2]).not.toContain(name);
    expect(texts[2]).toContain(sp);
    expect(texts[3]).toMatch(/^En los tiempos de antes, /);
    expect(texts[3]).toContain(sp);
    expect([100, 60, 30, 10].map((f) => lore.stageOf(f))).toEqual([0, 1, 2, 3]);
    for (const t of texts) expect(t.length).toBeLessThanOrEqual(LIMITES.texto + 60);
    expect(ETAPAS).toHaveLength(4);
  });

  it("un relato sin nadie que lo sepa se pierde y queda en la crónica", () => {
    const { sim, lore } = colony();
    const ctx = eventsOf(sim)!.ctx;
    chronicle(ctx, "Algo pasó.", 3, "subsuelo_caverna_hallada", [0]);
    const s = lore.st.stories[3];
    s.k = [999];
    s.f = [50];
    days(sim, 1);
    expect(lore.st.stories).toHaveLength(3);
    expect(lore.st.lost).toBe(1);
    expect(traditionView(sim).ultimosPerdidos).toEqual(["La caverna"]);
    expect(ctx.st.chronicle.some((c) => c.e === "relato_perdido")).toBe(true);
  });

  it("lo que nadie cuenta en mucho tiempo se olvida", () => {
    const { sim, lore } = colony();
    const ctx = eventsOf(sim)!.ctx;
    chronicle(ctx, "Algo pasó hace mucho.", 2, "subsuelo_eco_hueco", [0]);
    const s = lore.st.stories[3];
    const n0 = s.k.length;
    // Un hecho muy viejo casi no se cuenta: se fuerza con la fecha del hecho.
    sim.tick += 20 * TICKS_PER_YEAR;
    s.t = 0;
    s.u = 0;
    lore.st.lastDay = Math.floor(sim.tick / TICKS_PER_DAY) + 1;
    days(sim, 80);
    expect(!lore.st.stories.includes(s) || s.k.length < n0).toBe(true);
  });

  it("las muertes se vuelven relatos de pena", () => {
    const { sim, lore } = colony();
    const ev = eventsOf(sim)!;
    ev.state.deaths.set(7, sim.tick);
    days(sim, 1);
    const s = lore.st.stories.find((x) => x.e === "muerte")!;
    expect(s).toBeDefined();
    expect(s.ti).toBe(`La muerte de ${sim.names[7]}`);
    expect(traditionView(sim).relatos.find((r) => r.id === s.id)!.tono).toBe("pena");
  });

  it("condiciones, filtros y efectos nuevos", () => {
    const { sim, lore, people } = colony();
    const ctx = eventsOf(sim)!.ctx;
    seedLoreScenario(sim, ctx);
    ctx.metrics.refresh(true);
    expect(cumple({ relatos: "orgullo", min: 2 }, ctx)).toBe(true);
    expect(cumple({ relatos: "miedo", min: 1 }, ctx)).toBe(true);
    expect(cumple({ relatos: "pena", min: 1 }, ctx)).toBe(false);
    expect(cumple({ relatos: "cualquiera", min: 1, estado: "deformado" }, ctx)).toBe(true);
    expect(cumple({ relatos: "cualquiera", min: 1, estado: "en_peligro" }, ctx)).toBe(true);
    expect(cumple({ hayColono: { creyente: false } }, ctx)).toBe(true);
    expect(cumple({ hayColono: { custodio: true, creyente: false } }, ctx)).toBe(false);
    expect(cumple({ hayColono: { sabeRelatos: 8 } }, ctx)).toBe(true); // 3 mitos + 5 relatos
    expect(cumple({ hayColono: { sabeRelatos: 9 } }, ctx)).toBe(false);
    expect(cumple({ hayColono: { edad: { op: ">", v: 41 } } }, ctx)).toBe(false);
    const rng = new Rng(2);
    // Contar el relato en peligro lo salva.
    const danger = lore.st.stories.find((s) => lore.inDanger(s))!;
    applyEffect(ctx, { tipo: "contarRelatos", a: "a" }, { actors: [3, -1, -1], vars: { _rel: String(danger.id) }, rng });
    expect(lore.inDanger(danger)).toBe(false);
    // Fijar el relato deformado.
    const def = lore.st.stories.find((s) => lore.deformed(s))!;
    applyEffect(ctx, { tipo: "fijarRelato" }, { actors: [0, -1, -1], vars: { _rel: String(def.id) }, rng });
    expect(lore.deformed(def)).toBe(false);
    // Valor de la cultura.
    const fe0 = people.culture[V.fe];
    const v0 = people.value[2 * NUM_VALUES + V.fe];
    applyEffect(ctx, { tipo: "valorCultura", valor: "fe", cambio: 1 }, { actors: [0, -1, -1], vars: {}, rng });
    expect(people.culture[V.fe]).toBe(Math.min(40, fe0 + 1));
    expect(people.value[2 * NUM_VALUES + V.fe]).toBe(Math.min(50, v0 + 1));
    // Devoción y mito.
    applyEffect(ctx, { tipo: "devocion", a: "todos", cambio: -10 }, { actors: [0, -1, -1], vars: {}, rng });
    expect(lore.devotion(0)).toBe(70);
    const n = lore.st.stories.length;
    applyEffect(ctx, { tipo: "mito", a: "a" }, { actors: [1, -1, -1], vars: { _esp: "2" }, rng });
    const myth = lore.st.stories[n];
    expect(myth.x).toContain(`${sim.names[1]} soñó que ${lore.st.spirits[2].n} `);
    expect(myth.ti).toBe(`Lo que soñó ${sim.names[1]}`);
    expect(storiesOf(sim, 1).find((s) => s.id === myth.id)!.etapa).toBe("Fiel");
  });

  it("las cartas completan {espiritu} y {relato} con el espíritu de la señal y un relato que sabe el actor", () => {
    const { sim, lore } = colony();
    const ev = eventsOf(sim)!;
    seedLoreScenario(sim, ev.ctx);
    sim.tick = 12 * TICKS_PER_DAY;
    const id = ev.director.trigger("tradicion_relato_al_fuego");
    expect(id).toBeGreaterThan(0);
    const card = sim.cards.find((c) => c.id === id)!;
    expect(card.text).toMatch(/«[^»]+»/);
    expect(card.text).not.toMatch(/[{}]/);
    const geo = ev.director.trigger("subsuelo_geoda");
    if (geo > 0) {
      const c = sim.cards.find((x) => x.id === geo)!;
      expect(c.options[0]).toContain(lore.st.spirits[lore.ownerOf("piedra")].n);
    }
  });
});

describe("guardado y determinismo", () => {
  it("misma semilla, misma tradición; guardar y cargar sigue igual", () => {
    const run = () => {
      const sim = new Sim({ w: 32, h: 32, d: 3, seed: 21, colonists: 7 });
      registerSystems(sim);
      sim.stock.food = 300;
      days(sim, 12);
      return sim;
    };
    const a = run();
    const b = run();
    expect(stateHash(a)).toBe(stateHash(b));
    expect(new Uint8Array(a.saveHooks.get(LORE_BLOB)!())).toEqual(new Uint8Array(b.saveHooks.get(LORE_BLOB)!()));
    const buf = saveSim(a);
    const load = () => {
      const s = loadSim(buf);
      registerSystems(s);
      return s;
    };
    const c = load();
    expect(stateHash(c)).toBe(stateHash(a));
    expect(loreOf(c)!.st.spirits).toEqual(loreOf(a)!.st.spirits);
    const d = load();
    days(c, 8);
    days(d, 8);
    expect(stateHash(c)).toBe(stateHash(d));
  });

  it("la huella cambia si cambia la tradición, y un bloque dañado no carga", () => {
    const { sim, lore } = colony();
    const h = stateHash(sim);
    lore.st.spirits[0].fa = 77;
    expect(stateHash(sim)).not.toBe(h);
    const loaded = loadSim(saveSim(sim));
    loaded.restoreBlobs![LORE_BLOB] = new Uint8Array([1, 2, 3]).buffer;
    expect(() => registerSystems(loaded)).toThrow();
    expect(loaded.systemCount).toBe(0);
  });

  it("es barato: 60 colonos y 40 relatos durante 5 días", () => {
    const { sim, lore } = colony(5, 60);
    const ctx = eventsOf(sim)!.ctx;
    for (let k = 0; k < 45; k++) chronicle(ctx, `Hecho ${k}.`, 2 + (k % 2), "subsuelo_veta_brillante", [k % 60]);
    expect(lore.st.stories.length).toBeLessThanOrEqual(40);
    const t0 = performance.now();
    for (let k = 0; k < 5 * 4; k++) lore.run();
    expect(performance.now() - t0).toBeLessThan(500);
  });
});

describe("escala", () => {
  it("con 500 colonos y 40 relatos, el director y la tradición siguen siendo baratos", () => {
    const sim = new Sim({ w: 64, h: 64, d: 3, seed: 2, colonists: 500 });
    registerSystems(sim);
    sim.stock.food = 100000;
    const ev = eventsOf(sim)!;
    ev.ctx.metrics.refresh(true);
    for (let k = 0; k < 45; k++) chronicle(ev.ctx, `Hecho ${k}.`, 2 + (k % 2), "subsuelo_veta_brillante", [k]);
    sim.tick = 12 * TICKS_PER_DAY;
    const t0 = performance.now();
    for (let k = 0; k < 8; k++) {
      ev.director.run();
      loreOf(sim)!.run();
    }
    expect((performance.now() - t0) / 8).toBeLessThan(60);
  });
});

describe("relatos repetidos y creyentes iniciales (hallazgos de la interfaz)", () => {
  it("cinco derrumbes no llenan la tradición de «¡Derrumbe!»: títulos distintos y los repetidos se funden", () => {
    const { sim, lore } = colony(5);
    const ctx = eventsOf(sim)!.ctx;
    for (let k = 0; k < 5; k++) {
      sim.tick += 20 * TICKS_PER_DAY;
      ctx.metrics.refresh(true);
      chronicle(ctx, `Se derrumbó la sala grande; sacaron a ${sim.names[k]} de entre las piedras, con heridas.`, 3, "subsuelo_derrumbe", [k]);
    }
    const derr = lore.st.stories.filter((s) => s.e === "subsuelo_derrumbe");
    expect(derr.length).toBe(2);
    expect(new Set(derr.map((s) => s.ti)).size).toBe(2);
    expect(derr[1].ti).toMatch(/^¡Derrumbe! \(.+, año \d+\)$/);
    // Los textos no dicen que alguien murió o quedó enterrado.
    for (const s of derr) expect(s.x).not.toMatch(/quedó bajo|murió/);
  });

  it("los sueños de una misma persona no llenan la tradición (REV3-02): 2 por soñador y 4 en total", () => {
    const { sim, lore } = colony(5);
    const ctx = eventsOf(sim)!.ctx;
    const rng = new Rng(4);
    for (let k = 0; k < 30; k++) {
      sim.tick += 20 * TICKS_PER_DAY;
      ctx.metrics.refresh(true);
      // Casi siempre sueña la persona 1; a veces, otras.
      const who = k % 5 === 4 ? (k % 7) + 2 : 1;
      applyEffect(ctx, { tipo: "mito", a: "a" }, { actors: [who, -1, -1], vars: { _esp: "0" }, rng });
    }
    const dreams = lore.st.stories.filter((s) => s.e === "mito");
    expect(dreams.filter((s) => s.p[0] === 1).length).toBeLessThanOrEqual(2);
    expect(dreams.length).toBeLessThanOrEqual(4);
    const titles = lore.st.stories.map((s) => s.ti);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("las muertes no llenan la tradición: como mucho 5 relatos de muerte vivos", () => {
    const { sim, lore } = colony(5, 10);
    const ev = eventsOf(sim)!;
    for (let k = 0; k < 9; k++) {
      ev.state.deaths.set(k, sim.tick);
      days(sim, 1);
    }
    expect(lore.st.stories.filter((s) => s.e === "muerte").length).toBeLessThanOrEqual(5);
  });

  it("un clan con fe neutra o alta empieza con algunos creyentes", () => {
    let withBelievers = 0;
    let neutral = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { sim, lore, people } = colony(seed, 7);
      if (people.culture[V.fe] < -5) continue;
      neutral++;
      let b = 0;
      for (let p = 0; p < 7; p++) if (lore.believer(p)) b++;
      if (b > 0) withBelievers++;
      void sim;
    }
    expect(withBelievers).toBe(neutral);
  });
});
