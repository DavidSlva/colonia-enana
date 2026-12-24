/**
 * Tramo E3 de "Enfermería y zonas": la muerte. Las pruebas del diseño ("Las pruebas con semillas que la validan", 3 y 4,
 * y la tabla "Cómo esto habilita la muerte"): en calmo nadie muere; en clásico, con `muerteDesatencion` apagado, nadie
 * muere de una herida de muerte (como hoy) y, encendido, mata solo a quien nadie atendió a tiempo o con el riesgo de la
 * atención (David, pregunta 17, 2026-12-24: "Normal, deberian ser 24": encendido, con 24 horas de aviso); en caótico, toda muerte tiene su carta al menos 6 horas antes y su causa en una frase; el tramo "muerte" del
 * triage; desangrarse; la fiebre con la misma frase; guardar y seguir, determinismo y costo.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems, systemsState } from "../systems";
import { eventsOf } from "../events";
import { injure } from "../events/effects";
import { heridaDeMuerte, salvadoDeMuerte, muerePorHerida } from "../events/heridas";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { Activity } from "../agents";
import { checkSaveResume } from "../testing/guardado";
import { SKILL_MEDICINA, NUM_SKILLS } from "../systems/worktypes";
import { People } from "../people";
import { dificultadDe, type DificultadId } from "../../content/dificultad";
import { enfermeriaOf, parseEnfermeriaBlob } from ".";
import { ENFERMERIA_BLOB, FLUJO_ENFERMERIA, riesgoHeridaMuerte } from "./api";
import { DESANGRA_HORAS } from "./muerte";

const DIA = TICKS_PER_DAY;
const HORA = DIA / 24;
const DIAS_RED = 7;

function partida(seed: number, dificultad: DificultadId, colonists = 6): Sim {
  const sim = new Sim({ w: 32, h: 32, d: 3, seed, colonists });
  registerSystems(sim, { dificultad });
  return sim;
}
const correr = (sim: Sim, ticks: number) => {
  for (let t = 0; t < ticks; t++) sim.step();
};
const curandero = (sim: Sim, a = 1) => (sim.people as People).addXp(sim.agents.nameId[a], SKILL_MEDICINA, 5000);
/** Nadie atiende: la prioridad de medicina de todos en 0. */
const sinCurar = (sim: Sim) => {
  const st = systemsState(sim)!;
  for (let a = 0; a < sim.agents.count; a++) st.extra.prio[a * NUM_SKILLS + SKILL_MEDICINA] = 0;
};
/** Clásico con el campo apagado (como estuvo hasta la pregunta 17), solo en la prueba. */
const apagar = (sim: Sim) => {
  enfermeriaOf(sim)!.muerte.dif = () => ({ ...dificultadDe("clasico"), muerteDesatencion: false });
};

/**
 * Una herida de muerte como la da la 9b (heridas.ts + carta "herida:muerte" + `deMuerte`), con su plazo, y su desenlace
 * al vencer como lo pide la 9b. Devuelve cuántas murieron, si todas con aviso de 6 horas y con causa, y los porqués.
 */
function golpes(sim: Sim, quienes: number[], horas: number[]) {
  const ev = eventsOf(sim)!;
  const st = systemsState(sim)!;
  const pend: { p: number; t0: number; t: number; de: string }[] = [];
  const aviso = new Map<number, number>();
  quienes.forEach((a, k) => {
    const p = sim.agents.nameId[a];
    const de = "uno de los suyos";
    heridaDeMuerte(ev.ctx, p, `Lo hirió ${de} en el choque del vado.`);
    sim.addCard({ title: "Cayó malherido", text: "Le quedan unas horas.", options: [], personId: p, gravity: "mala", source: "herida:muerte", cause: "x" });
    aviso.set(p, sim.tick);
    st.enfermeria.deMuerte?.(p, de, sim.tick + horas[k] * HORA);
    pend.push({ p, t0: sim.tick, t: sim.tick + horas[k] * HORA, de });
  });
  const porques: string[] = [];
  let muertes = 0,
    conAviso = true;
  while (pend.length) {
    sim.step();
    for (const x of pend.slice()) {
      if (sim.tick < x.t) continue;
      pend.splice(pend.indexOf(x), 1);
      const a = (sim.people as People).agentOf[x.p];
      if (a < 0 || sim.agents.activity[a] === Activity.Dead) continue;
      const d = st.enfermeria.desenlace(x.p, x.de, Math.round((sim.tick - x.t0) / HORA));
      if (!d.muere || ev.ctx.safetyNet || !ev.ctx.dureza.eventosMatan) {
        salvadoDeMuerte(ev.ctx, x.p);
        continue;
      }
      muertes++;
      if (sim.tick - aviso.get(x.p)! < 6 * HORA || !d.porque) conAviso = false;
      porques.push(d.porque!);
      muerePorHerida(ev.ctx, a, x.p, d.porque!);
    }
  }
  return { muertes, conAviso, porques };
}

describe("E3 · la tabla por dificultad", () => {
  it("calmo: nadie muere (tampoco sin atender, tampoco con el campo encendido de otra dificultad)", () => {
    for (const seed of [11, 12, 13]) {
      const sim = partida(seed, "calmo");
      correr(sim, DIAS_RED * DIA);
      sinCurar(sim);
      const r = golpes(sim, [0, 1, 2], [6, 12, 24]);
      expect(r.muertes, `semilla ${seed}`).toBe(0);
      expect([...sim.rngs.keys()]).not.toContain(FLUJO_ENFERMERIA); // ni una tirada
    }
  });

  it("con el campo apagado (clásico antes de la pregunta 17): nadie muere de la herida de muerte y no se tira nada", () => {
    for (const seed of [11, 12, 13]) {
      const sim = partida(seed, "clasico");
      correr(sim, DIAS_RED * DIA);
      apagar(sim);
      sinCurar(sim);
      const r = golpes(sim, [0, 1, 2], [6, 12, 24]);
      expect(r.muertes, `semilla ${seed}`).toBe(0);
      expect([...sim.rngs.keys()]).not.toContain(FLUJO_ENFERMERIA);
      // Apagado, ni el tramo "muerte" del triage: todo como antes (mismo `stateHash` que sin E3).
      expect(enfermeriaOf(sim)!.muerte.m.size).toBe(0);
    }
  });

  it("clásico (pregunta 17: encendido, 24 horas): sin atender muere al vencer las 24 horas, con aviso y su causa; antes, nunca", () => {
    const d = dificultadDe("clasico");
    expect(d.muerteDesatencion).toBe(true);
    expect(d.muerteAvisoMin).toBe(24);
    // Un plazo más corto que 24 horas (no lo da la fórmula en clásico, pero por si alguien lo pide): vive.
    const corto = partida(21, "clasico");
    correr(corto, DIAS_RED * DIA);
    sinCurar(corto);
    expect(golpes(corto, [0, 1], [6, 23]).muertes).toBe(0);
    const sim = partida(21, "clasico");
    correr(sim, DIAS_RED * DIA);
    sinCurar(sim);
    const r = golpes(sim, [0, 1], [24, 24]);
    expect(r.muertes).toBe(2);
    expect(r.conAviso).toBe(true);
    for (const w of r.porques) {
      expect(w).toMatch(/^Lo hirió uno de los suyos en el choque del vado; nadie llegó a atenderlo en \d+ horas/);
    }
    // "En el acto" (0 horas) o antes de las 6: vive.
    const e = enfermeriaOf(sim)!;
    const p = sim.agents.nameId[2];
    expect(e.hook.desenlace(p, "x", 0).muere).toBe(false);
    expect(e.hook.desenlace(p, "x", 23).muere).toBe(false);
    expect(e.hook.desenlace(-1, "x", 30).muere).toBe(false); // sin persona (la hija resumida): no hay aviso que dar
  });

  it("clásico: atendido a tiempo, muere con el riesgo de la atención (60 − atención / 2, piso 5) y la carta dice quién y a las cuántas horas", () => {
    let muertes = 0,
      vivos = 0;
    const frases: string[] = [];
    for (const seed of [31, 32, 33, 34, 35, 36]) {
      const sim = partida(seed, "clasico");
      correr(sim, DIAS_RED * DIA);
      curandero(sim, 3);
      const r = golpes(sim, [0, 1], [24, 24]);
      muertes += r.muertes;
      vivos += 2 - r.muertes;
      frases.push(...r.porques);
      expect(r.conAviso).toBe(true);
    }
    expect(vivos, "la atención salva a la mayoría").toBeGreaterThan(muertes);
    for (const w of frases) expect(w).toMatch(/lo atendió a (la hora|las \d+ horas) \(.+; atención (torpe|sencilla|buena|de maestro)\)/);
    expect(riesgoHeridaMuerte(80)).toBe(20);
    expect(riesgoHeridaMuerte(100)).toBe(10);
  }, 60_000);

  it("caótico (semillas): muertes solo con carta 6 horas antes y causa; un curandero las baja", () => {
    let sin = 0,
      con = 0;
    for (const seed of [41, 42, 43, 44]) {
      const a = partida(seed, "caotico");
      correr(a, DIAS_RED * DIA);
      sinCurar(a);
      const ra = golpes(a, [0, 1, 2], [6, 10, 20]);
      expect(ra.conAviso, `semilla ${seed}`).toBe(true);
      sin += ra.muertes;
      const b = partida(seed, "caotico");
      correr(b, DIAS_RED * DIA);
      curandero(b, 4);
      const rb = golpes(b, [0, 1, 2], [6, 10, 20]);
      expect(rb.conAviso, `semilla ${seed}`).toBe(true);
      con += rb.muertes;
    }
    expect(sin).toBe(12); // nadie atendió: todos al vencer el plazo
    expect(con).toBeLessThan(sin);
  }, 90_000);

  it("la red de seguridad no deja morir", () => {
    const sim = partida(51, "caotico");
    correr(sim, 10);
    const ev = eventsOf(sim)!;
    if (!ev.ctx.safetyNet) return; // la red se enciende sola los primeros días
    sinCurar(sim);
    expect(golpes(sim, [0], [6]).muertes).toBe(0);
  });
});

describe("E3 · el triage, desangrarse y la fiebre", () => {
  it("la herida de muerte va primera (tramo muerte, menos horas antes) hasta que la atienden", () => {
    const sim = partida(61, "clasico");
    correr(sim, DIAS_RED * DIA);
    const ev = eventsOf(sim)!;
    const e = enfermeriaOf(sim)!;
    const [p0, p1, p2] = [0, 1, 2].map((a) => sim.agents.nameId[a]);
    injure(ev.ctx, p0, true, "Prueba.");
    heridaDeMuerte(ev.ctx, p1, "Lo hirió X.");
    e.hook.deMuerte!(p1, "X", sim.tick + 20 * HORA);
    heridaDeMuerte(ev.ctx, p2, "Lo hirió Y.");
    e.hook.deMuerte!(p2, "Y", sim.tick + 8 * HORA);
    e.pasada();
    const fila = e.cola();
    expect(fila.slice(0, 2).map((f) => [f.persona, f.tramo])).toEqual([
      [p2, "muerte"],
      [p1, "muerte"],
    ]);
    expect(fila[0].horas).toBe(8);
    const f = e.ficha(p2)!;
    expect(f.gravedad).toBe(2);
    expect(f.quedan).toBe(8 * HORA);
    // Atendido: sale del tramo.
    curandero(sim, 4);
    for (let t = 0; t < DIA && e.muerte.horasDeMuerte(p2) >= 0; t++) sim.step();
    expect(e.muerte.horasDeMuerte(p2)).toBe(-1);
  });

  it("caótico: un corte grave que nadie apretó en 2 horas se desangra, con su carta, y a las 6 horas muere con causa", () => {
    const sim = partida(71, "caotico");
    correr(sim, DIAS_RED * DIA);
    sinCurar(sim);
    const ev = eventsOf(sim)!;
    const p = sim.agents.nameId[0];
    injure(ev.ctx, p, true, "Se cortó con una lasca.");
    ev.state.injuries.get(p)!.k = "corte";
    const cartas: number[] = [];
    const ids = new Set<number>();
    let murio = -1;
    for (let t = 0; t < DIA && murio < 0; t++) {
      sim.step();
      for (const c of sim.cards)
        if (c.source === "herida:muerte" && c.personId === p && !ids.has(c.id)) {
          ids.add(c.id);
          cartas.push(sim.tick);
        }
      if (sim.agents.activity[0] === Activity.Dead) murio = sim.tick;
    }
    expect(cartas.length).toBe(1);
    expect(murio).toBeGreaterThan(0);
    expect(murio - cartas[0]).toBeGreaterThanOrEqual(6 * HORA);
    const why = ev.state.deathWhy.get(p)!;
    expect(why).toMatch(/^Se cortó con una lasca; nadie llegó a atenderlo en \d+ horas/);
    expect(DESANGRA_HORAS).toBe(2);
  });

  it("clásico no se desangra; un corte apretado tampoco en caótico", () => {
    for (const dif of ["clasico", "caotico"] as const) {
      const sim = partida(72, dif);
      correr(sim, DIAS_RED * DIA);
      if (dif === "caotico") curandero(sim, 3);
      else sinCurar(sim);
      const ev = eventsOf(sim)!;
      const p = sim.agents.nameId[0];
      injure(ev.ctx, p, true, "Se cortó.");
      ev.state.injuries.get(p)!.k = "corte";
      correr(sim, DIA / 2);
      expect(sim.cards.some((c) => c.source === "herida:muerte"), dif).toBe(false);
      expect(sim.agents.activity[0]).not.toBe(Activity.Dead);
    }
  });

  it("la fiebre que mata usa la misma frase (qué la hirió; qué pasó; quién la atendió o que nadie; qué faltó)", () => {
    const sim = partida(81, "clasico");
    correr(sim, DIAS_RED * DIA);
    const ev = eventsOf(sim)!;
    const e = enfermeriaOf(sim)!;
    const p = sim.agents.nameId[0];
    injure(ev.ctx, p, true, "Un garrón lo hirió.");
    e.pasada();
    const w = e.porqueFiebre(p, "Un garrón lo hirió.", true, true);
    expect(w).toBe(
      `Un garrón lo hirió; la herida se le infectó y la fiebre no cedió; nadie la atendió en 1 hora${e["sabenCurar"]() ? "" : "; nadie en la colonia sabía curar"}; no había una hoguera encendida. A su edad, las heridas sanan mal.`,
    );
  });
});

describe("E3 · guardar, determinismo y costo", () => {
  const caso = (ticks: number, saves: number[]) => ({
    sim: { w: 32, h: 32, d: 3, seed: 91, colonists: 6 },
    register: { dificultad: "caotico" as const },
    daily: (sim: Sim) => {
      if (sim.tick !== DIAS_RED * DIA) return;
      sinCurar(sim);
      const ev = eventsOf(sim)!;
      const p0 = sim.agents.nameId[0];
      injure(ev.ctx, p0, true, "Se cortó.");
      ev.state.injuries.get(p0)!.k = "corte";
      const p1 = sim.agents.nameId[1];
      heridaDeMuerte(ev.ctx, p1, "Lo hirió X.");
      systemsState(sim)!.enfermeria.deMuerte!(p1, "X", sim.tick + 12 * HORA);
    },
    ticks,
    saves,
    every: 10,
  });

  it("guardar a mitad y seguir = no guardar, con heridas de muerte abiertas y un corte que se desangra", () => {
    const r = checkSaveResume(caso(DIAS_RED * DIA + 14 * HORA, [DIAS_RED * DIA + 60, DIAS_RED * DIA + 4 * HORA]));
    expect(r.diverged).toBeNull();
  }, 180_000);

  it("determinista; el bloque lleva `m` solo con heridas de muerte abiertas y lo vuelve a leer", () => {
    const corre = () => {
      const sim = partida(92, "caotico");
      correr(sim, DIAS_RED * DIA);
      sinCurar(sim);
      const r = golpes(sim, [0, 1], [7, 11]);
      return { sim, r };
    };
    const a = corre(),
      b = corre();
    expect(stateHash(a.sim)).toBe(stateHash(b.sim));
    expect(a.r.porques).toEqual(b.r.porques);
    const sim = partida(93, "clasico");
    correr(sim, DIAS_RED * DIA);
    const ev = eventsOf(sim)!;
    const p = sim.agents.nameId[2];
    heridaDeMuerte(ev.ctx, p, "Lo hirió X.");
    systemsState(sim)!.enfermeria.deMuerte!(p, "X", sim.tick + 12 * HORA);
    const blob = parseEnfermeriaBlob(sim.saveHooks.get(ENFERMERIA_BLOB)!());
    expect(blob.m).toHaveLength(1);
    const e = enfermeriaOf(sim)!;
    e.restore(sim.saveHooks.get(ENFERMERIA_BLOB)!());
    expect(e.muerte.quedan(p)).toBe(12 * HORA);
    e.muerte.m.clear();
    expect(parseEnfermeriaBlob(sim.saveHooks.get(ENFERMERIA_BLOB)!()).m).toBeUndefined();
  }, 60_000);

  it("costo: 30 heridas de muerte abiertas, la pasada sigue corta (cimiento 7)", () => {
    const sim = new Sim({ w: 64, h: 64, d: 3, seed: 3, colonists: 40 });
    registerSystems(sim, { dificultad: "caotico" });
    correr(sim, DIAS_RED * DIA);
    const ev = eventsOf(sim)!;
    const e = enfermeriaOf(sim)!;
    for (let a = 0; a < 30; a++) {
      const p = sim.agents.nameId[a];
      heridaDeMuerte(ev.ctx, p, "x");
      e.hook.deMuerte!(p, "x", sim.tick + (6 + a) * HORA);
    }
    const t0 = performance.now();
    for (let k = 0; k < 20; k++) e.pasada();
    expect((performance.now() - t0) / 20).toBeLessThan(25);
  }, 60_000);
});
