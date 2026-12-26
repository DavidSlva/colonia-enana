/**
 * Sequías, parte 2: "Apretarse y después irse" (decisión "Sequías, parte 2" en docs/decisiones.md). La media ración con
 * su efecto y su causa, el grupo que se va con un clan amigo (o se queda si se lo piden), los que vuelven con la lluvia,
 * calmo que se vacía antes de morir de hambre, la caída "se fueron", el hilo de la crónica, la voz y guardar y seguir.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Activity, Tier } from "../agents";
import { registerSystems, systemsState } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { worldCase, checkSaveResume } from "../testing/guardado";
import { worldOf } from "../world";
import { caidaDe, comoCayo } from "../historia/caida";
import { revisarVoz } from "../testing/voz";
import { IRSE, RACION, VOLVER, nombresGrupo, duraTexto } from "../../content/sequia";
import type { DificultadId } from "../../content/dificultad";
import { forzarSequia, sequiaOf, terminarSequia } from ".";
import { RACION_EXTRA, IRSE_POR_MODO, VUELTA_DIAS } from "./irse";

const D = TICKS_PER_DAY;

function partida(seed: number, dificultad?: DificultadId) {
  const c = worldCase(seed, 0, []);
  const sim = new Sim(c.sim);
  registerSystems(sim, { ...(c.register ?? {}), ...(dificultad ? { dificultad } : {}) });
  const st = c.newState?.();
  const dias = (n: number, cada?: () => void) => {
    for (let d = 0; d < n; d++) {
      c.daily?.(sim, st);
      for (let t = 0; t < D; t++) sim.step();
      cada?.();
    }
  };
  return { sim, dias };
}

const carta = (sim: Sim, src: string) => sim.cards.find((c) => c.source === src);

describe("Sequías, parte 2: apretarse", () => {
  it("con poca comida sale «Poco para tantos»; sola o elegida, la media ración aguanta más hambre y termina con la lluvia", () => {
    const { sim, dias } = partida(5);
    dias(3);
    forzarSequia(sim, 1, 1, 30);
    sim.stock.food = sim.agents.alive * 10; // ~10 días: bajo el umbral de la media ración, sobre el de irse
    dias(1);
    const c = carta(sim, "sequia:racion")!;
    expect(c.title).toBe(RACION.titulo);
    expect(c.options).toEqual(RACION.opciones);
    expect(c.cause).toContain("alcanza para");
    sim.apply({ type: "choose", card: c.id, option: 0 });
    const s = sequiaOf(sim)!;
    expect(s.irse.racion).toBe(1);
    expect(systemsState(sim)!.comerExtra).toBe(RACION_EXTRA);
    const fs = sim.cronica!.facts({ prefijo: "sequia:racion", order: "cronologico" });
    expect(fs.length).toBe(1);
    expect(fs[0].hilo).toBe(`sequia:${s.act!.t0}`);
    terminarSequia(sim);
    expect(s.irse.racion).toBe(0);
    expect(systemsState(sim)!.comerExtra).toBe(0);
  }, 60_000);

  it("con media ración la comida dura más que comiendo como siempre (misma partida, misma semilla)", () => {
    const gasto = (racion: boolean) => {
      const { sim, dias } = partida(7);
      dias(3);
      forzarSequia(sim, 1, 1, 30);
      sim.stock.food = sim.agents.alive * 15; // bajo el umbral de la media ración (clásico: 30 días), sobre el de irse
      dias(1);
      const c = carta(sim, "sequia:racion")!;
      expect(c).toBeTruthy();
      sim.apply({ type: "choose", card: c.id, option: racion ? 0 : 1 });
      const f0 = sim.stock.food;
      dias(4);
      return f0 - sim.stock.food;
    };
    const con = gasto(true);
    const sin = gasto(false);
    expect(con).toBeLessThan(sin * 0.8);
  }, 120_000);
});

describe("Sequías, parte 2: irse y quedarse", () => {
  it("si sigue y la comida no alcanza, un grupo quiere irse con un clan amigo; se van solos y siguen vivos afuera", () => {
    const { sim, dias } = partida(5);
    dias(3);
    forzarSequia(sim, 1, 1, 40);
    sim.stock.food = Math.max(1, sim.agents.alive * 3);
    const antes = sim.agents.alive;
    dias(1);
    const c = carta(sim, "sequia:irse")!;
    expect(c).toBeTruthy();
    expect(c.options).toEqual(IRSE.opciones);
    const w = worldOf(sim)!;
    const pop0 = Array.from(w.pop).reduce((a, b) => a + b, 0);
    sim.apply({ type: "choose", card: c.id, option: 0 });
    const s = sequiaOf(sim)!;
    const fuera = s.irse.afuera();
    expect(fuera.length).toBeGreaterThan(0);
    expect(sim.agents.alive).toBe(antes - fuera.length);
    for (const p of fuera) expect((sim.people as unknown as { dead: Uint8Array }).dead[p]).toBe(0);
    expect(Array.from(w.pop).reduce((a, b) => a + b, 0)).toBe(pop0 + fuera.length);
    const fs = sim.cronica!.facts({ prefijo: "sequia:se_fue", order: "cronologico" });
    expect(fs.length).toBe(1);
    expect(fs[0].hilo).toBe(`sequia:${s.act!.t0}`);
    expect(carta(sim, "sequia:se_fue")).toBeTruthy();
  }, 60_000);

  it("si se les pide que se queden, se quedan (y siguen comiendo); no se vuelve a pedir en unos días", () => {
    const { sim, dias } = partida(5);
    dias(3);
    forzarSequia(sim, 1, 1, 40);
    sim.stock.food = Math.max(1, sim.agents.alive * 3);
    dias(1);
    const antes = sim.agents.alive;
    const c = carta(sim, "sequia:irse")!;
    sim.apply({ type: "choose", card: c.id, option: 1 });
    const s = sequiaOf(sim)!;
    expect(sim.agents.alive).toBe(antes);
    expect(s.irse.afuera()).toEqual([]);
    expect(s.irse.quedanHasta).toBe(sim.tick + IRSE_POR_MODO.clasico.quedan * D);
    expect(sim.cronica!.facts({ prefijo: "sequia:quedan" }).length).toBe(1);
    dias(2);
    expect(carta(sim, "sequia:irse")).toBeUndefined();
  }, 60_000);

  it("en Desquiciado el plazo es de un día: sin contestar, se van al día siguiente", () => {
    const { sim, dias } = partida(5, "caotico");
    dias(3);
    forzarSequia(sim, 1, 1, 40);
    sim.stock.food = Math.max(1, sim.agents.alive * 2);
    dias(1);
    expect(carta(sim, "sequia:irse")).toBeTruthy();
    expect(sequiaOf(sim)!.irse.pend!.t - sim.tick).toBe(IRSE_POR_MODO.caotico.plazo * D);
    dias(1);
    expect(sequiaOf(sim)!.irse.afuera().length).toBeGreaterThan(0);
    expect(carta(sim, "sequia:irse")).toBeUndefined();
  }, 60_000);
});

describe("Sequías, parte 2: volver con la lluvia", () => {
  it("con la lluvia vuelven algunos (los que dejaron parientes, siempre), con su carta y en el mismo hilo", () => {
    const { sim, dias } = partida(5);
    dias(3);
    forzarSequia(sim, 1, 1, 40);
    const s = sequiaOf(sim)!;
    const t0 = s.act!.t0;
    sim.stock.food = Math.max(1, sim.agents.alive * 3);
    dias(1);
    sim.apply({ type: "choose", card: carta(sim, "sequia:irse")!.id, option: 0 });
    const idos = s.irse.afuera();
    sim.stock.food = 2000;
    terminarSequia(sim);
    const decididos = s.irse.idas.filter((i) => i.v >= 0).length;
    expect(decididos).toBe(s.irse.idas.length);
    dias(VUELTA_DIAS[0] + VUELTA_DIAS[1] + 1);
    expect(s.irse.idas.every((i) => i.e !== 0)).toBe(true);
    const volvieron = s.irse.idas.filter((i) => i.e === 1).flatMap((i) => i.p);
    const vuelta = sim.cronica!.facts({ prefijo: "sequia:volvio", order: "cronologico" });
    const no = sim.cronica!.facts({ prefijo: "sequia:no_volvio", order: "cronologico" });
    expect(vuelta.length + no.length).toBe(s.irse.idas.length);
    for (const f of [...vuelta, ...no]) expect(f.hilo).toBe(`sequia:${t0}`);
    // Los que volvieron están en el mapa de nuevo.
    const ag = sim.agents;
    const enMapa = new Set<number>();
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) enMapa.add(ag.nameId[a]);
    for (const p of volvieron) expect(enMapa.has(p)).toBe(true);
    expect(idos.length).toBeGreaterThan(0);
  }, 90_000);
});

describe("Sequías, parte 2: calmo se vacía antes de morir de hambre", () => {
  it("con la olla vacía y sin lluvia, nadie muere de hambre: se van, y la caída es «se fueron»", () => {
    const { sim, dias } = partida(5, "calmo");
    dias(3);
    forzarSequia(sim, 1, 1, 60);
    const muertes: string[] = [];
    const pe = sim.people!;
    const rd = pe.recordDeath!.bind(pe);
    pe.recordDeath = (id: number, c: string) => (muertes.push(c), rd(id, c));
    for (let d = 0; d < 20 && sim.agents.alive > 0; d++) {
      sim.stock.food = 0;
      dias(1);
    }
    expect(muertes.filter((c) => c === "hambre")).toEqual([]);
    expect(sequiaOf(sim)!.irse.idas.length).toBeGreaterThan(0);
    if (sim.agents.alive === 0) {
      expect(comoCayo(sim)).toBe("se_fueron");
      const c = caidaDe(sim, comoCayo(sim));
      expect(c.como).toBe("se_fueron");
      expect(c.frase).toContain("sequía");
    }
  }, 120_000);
});

describe("Sequías, parte 2: la voz", () => {
  it("lo narrado sin cifras y con el verbo de acuerdo al grupo", () => {
    const grupos = [nombresGrupo(["Brann"], 0), nombresGrupo(["Brann", "Olda"], 0), nombresGrupo(["Olda"], 2), nombresGrupo(["A", "B", "C", "D"], 1), nombresGrupo([], 2)];
    expect(grupos[0].pl).toBe(false);
    expect(grupos[1].q).toBe("Brann y Olda");
    for (const g of grupos) {
      for (const f of IRSE.cronica) expect(revisarVoz(f(g, "los Kardum"), "cronica")).toEqual([]);
      for (const t of [IRSE.cronicaUltimos(g, "los Kardum"), IRSE.cronicaQuedan(g), VOLVER.cronica(g, "los Kardum"), VOLVER.cronicaNo(g, "los Kardum")]) expect(revisarVoz(t, "cronica")).toEqual([]);
      for (const t of [IRSE.titulo(g), IRSE.texto(g, "los Kardum", duraTexto(6, false), true), IRSE.seVan(g, "los Kardum"), IRSE.ultimos(g, "los Kardum"), VOLVER.titulo(g), VOLVER.texto(g, "los Kardum")]) expect(revisarVoz(t, "carta")).toEqual([]);
      expect(revisarVoz(IRSE.barra(g, "los Kardum"), "barra")).toEqual([]);
    }
    for (const t of [...RACION.cronica, RACION.cronicaNo, IRSE.cronicaTodos("los Kardum")]) expect(revisarVoz(t, "cronica")).toEqual([]);
    expect(revisarVoz(RACION.texto(duraTexto(12, false)), "carta")).toEqual([]);
    expect(revisarVoz(IRSE.causa(duraTexto(1, false)), "porque")).toEqual([]);
  });
});

describe("Sequías, parte 2: guardar y seguir", () => {
  it("guardar con media ración, gente afuera y la vuelta pendiente da lo mismo que no guardar", () => {
    const c = worldCase(4, 16 * D, [4 * D + 17, 7 * D + 3, 11 * D - 5], 120);
    const r = checkSaveResume({
      ...c,
      setup: (sim) => {
        forzarSequia(sim, 1, 1, 9);
        sim.stock.food = sim.agents.alive * 3;
      },
    });
    expect(r.diverged).toBeNull();
    const s = sequiaOf(r.reference)!;
    expect(s.irse.idas.length + (s.irse.racion ? 1 : 0) + s.hist.length).toBeGreaterThan(1);
  }, 240_000);
});
