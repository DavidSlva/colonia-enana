/**
 * Tramo E4 de "Enfermería y zonas": las enfermedades y aislar (ficha E4 de docs/diseno.md, regla E11; decisión
 * "Enfermería E4"). Con semillas en las tres dificultades: en calmo un mal nunca mata; en clásico mata solo al débil y
 * siempre con la carta del agravado al menos 24 horas antes (David, 2026-12-24: "Normal, deberian ser 24"); en caótico,
 * con su aviso mínimo; nunca más de la mitad enferma ni más de una muerte por día; aislar corta el contagio; la causa
 * se lee entera; guardar y seguir, determinismo, costo, y sin enfermedad no hay clave nueva ni cambio de stateHash.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems, systemsState } from "../systems";
import { eventsOf } from "../events";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { checkSaveResume } from "../testing/guardado";
import { SKILL_MEDICINA, NUM_SKILLS } from "../systems/worktypes";
import { dificultadDe, type DificultadId } from "../../content/dificultad";
import { enfermeriaOf, parseEnfermeriaBlob } from ".";
import { ENFERMERIA_BLOB, FLUJO_ENFERMERIA, riesgoMal } from "./api";
import { enfermarDe } from "../events/heridas";

const DIA = TICKS_PER_DAY;
const HORA = DIA / 24;
const DIAS_RED = 16;

function partida(seed: number, dificultad: DificultadId, colonists = 8): Sim {
  const sim = new Sim({ w: 32, h: 32, d: 3, seed, colonists });
  registerSystems(sim, { dificultad });
  return sim;
}
const correr = (sim: Sim, ticks: number) => {
  for (let t = 0; t < ticks; t++) sim.step();
};
const sinCurar = (sim: Sim) => {
  const st = systemsState(sim)!;
  for (let a = 0; a < sim.agents.count; a++) st.extra.prio[a * NUM_SKILLS + SKILL_MEDICINA] = 0;
};

/** Enferman `n` de tos (todos débiles en la prueba) y se corre `dias`; mide muertes, avisos y el tope. */
function brote(seed: number, dif: DificultadId, n: number, dias: number, o: { curar?: boolean } = {}) {
  const sim = partida(seed, dif);
  correr(sim, DIAS_RED * DIA);
  if (!o.curar) sinCurar(sim);
  const e = enfermeriaOf(sim)!;
  e.males.debil = () => "anciano";
  const muertos: { p: number; t: number; why: string }[] = [];
  const ev = eventsOf(sim)!;
  const kill = ev.ctx.hooks.kill!;
  ev.ctx.hooks.kill = (a, cause, why) => {
    muertos.push({ p: sim.agents.nameId[a], t: sim.tick, why: why ?? "" });
    kill(a, cause, why);
  };
  const aviso = new Map<number, number>();
  for (let k = 0; k < n; k++) enfermarDe(sim, sim.agents.nameId[k], "tos", "La trajo la caravana que volvió de los Durnak, donde hubo peste");
  let tope = 0;
  let sobra = -Infinity; // enfermos menos la mitad de la colonia de ese momento (≤ 0: nunca más de la mitad)
  for (let t = 0; t < dias * DIA; t++) {
    sim.step();
    for (const c of sim.cards) if (c.source === "herida:fiebre" && c.personId !== undefined && !aviso.has(c.personId)) aviso.set(c.personId, sim.tick);
    tope = Math.max(tope, e.males.e.size);
    sobra = Math.max(sobra, e.males.e.size - Math.floor(Math.max(8, sim.agents.alive) / 2));
  }
  return { sim, e, muertos, aviso, tope, sobra };
}

describe("enfermería E4: las enfermedades y aislar", () => {
  it("calmo nunca mata; clásico mata solo con 24 h de aviso; caótico con su aviso; una muerte por día como mucho; nunca más de la mitad", () => {
    const res: Record<string, number> = {};
    for (const dif of ["calmo", "clasico", "caotico"] as const) {
      let total = 0;
      for (const seed of [41, 42, 43, 44]) {
        const r = brote(seed, dif, 3, 9);
        const min = dificultadDe(dif).muerteAvisoMin;
        for (const m of r.muertos) {
          expect(r.aviso.has(m.p)).toBe(true);
          expect(m.t - r.aviso.get(m.p)!).toBeGreaterThanOrEqual(min * HORA);
          expect(m.why).toMatch(/caravana|Se la pegó/);
          expect(m.why).toMatch(/A su edad/);
        }
        for (let k = 1; k < r.muertos.length; k++) expect(r.muertos[k].t - r.muertos[k - 1].t).toBeGreaterThanOrEqual(DIA);
        // Como antes, nunca más de 4 (la mitad de los 8 de partida); si la colonia creció (en clásico llegan refugiados
        // aunque haya hambre), la mitad de la colonia de ese momento.
        expect(r.sobra).toBeLessThanOrEqual(0);
        total += r.muertos.length;
      }
      res[dif] = total;
    }
    expect(res.calmo).toBe(0);
    expect(res.clasico + res.caotico).toBeGreaterThan(0);
  }, 300_000);

  it("la causa se lee entera; la ficha dice el mal, cómo va y el botón de aislar", () => {
    const sim = partida(51, "clasico");
    correr(sim, DIAS_RED * DIA);
    const p = sim.agents.nameId[0];
    expect(enfermarDe(sim, p, "tos", "La trajeron los Ulmar que llegaron huyendo; en su tierra hubo peste")).toBe(true);
    const card = sim.cards.find((c) => c.source === "enfermeria:mal");
    expect(card?.text).toMatch(/Ulmar/);
    const f = enfermeriaOf(sim)!.ficha(p)!;
    expect(f.soloMal).toBe(true);
    expect(f.enfermo?.mal).toBe("tos");
    expect(f.enfermo?.contagia).toBe(true);
    expect(f.enfermo?.como).toMatch(/síntomas/);
    // No hay dónde aislar: el botón lo dice.
    expect(f.enfermo?.puedeAislar).toBe(false);
    expect(f.enfermo?.sinDonde).toBeTruthy();
    expect(riesgoMal(null)).toBe(40);
    expect(riesgoMal(100)).toBe(5);
  }, 120_000);

  it("aislado no contagia: el mismo brote se pega menos", () => {
    // Se mide la exposición, no la suerte: cada tirada de contagio es un sano al lado de un enfermo que la pega (los
    // candidatos de `contagio`). Se cuentan sin tocar el azar (la partida es la misma) y, aparte, los contagios que
    // prendieron. Aislado, ni una tirada ni un contagio; sin aislar, el mismo brote en las mismas seis partidas expone a
    // alguien. (Antes se pedía un contagio que prendiera sin aislar: dependía de los dados de seis semillas. Decisión de
    // David del 25 dic, autonomía tramo 1, en docs/decisiones.md.)
    const pega = (aislar: boolean) => {
      let n = 0,
        tiradas = 0;
      for (const seed of [61, 62, 63, 64, 65, 66]) {
        const sim = partida(seed, "calmo");
        correr(sim, DIAS_RED * DIA);
        const e = enfermeriaOf(sim)!;
        const p = sim.agents.nameId[0];
        enfermarDe(sim, p, "tos", "Se enfrió durmiendo a la intemperie en pleno invierno");
        if (aislar) Object.assign(e.males.e.get(p)!, { ais: sim.agents.pos[0], pide: true }); // aislado donde está (la prueba no arma el cuarto)
        const males = e.males as unknown as { contagio(): void; enfermar: typeof e.males.enfermar };
        let enContagio = false;
        const orig = males.enfermar.bind(e.males);
        males.enfermar = (q, mal, causa, de = -1) => {
          const antes = enContagio;
          enContagio = false; // lo que enfermar sortee no es una tirada de contagio
          const ok = orig(q, mal, causa, de);
          enContagio = antes;
          if (ok && de >= 0) n++;
          return ok;
        };
        const origContagio = males.contagio.bind(e.males);
        males.contagio = () => {
          enContagio = true;
          try {
            origContagio();
          } finally {
            enContagio = false;
          }
        };
        const rng = sim.stream(FLUJO_ENFERMERIA);
        const origInt = rng.int.bind(rng);
        rng.int = (k: number) => {
          if (enContagio && k === 100) tiradas++;
          return origInt(k);
        };
        correr(sim, 5 * DIA);
      }
      return { n, tiradas };
    };
    const sin = pega(false);
    const con = pega(true);
    expect(con).toEqual({ n: 0, tiradas: 0 });
    expect(sin.tiradas).toBeGreaterThan(0);
  }, 300_000);

  it("guardar a mitad y seguir = no guardar, con enfermos de tos y uno agravado", () => {
    const r = checkSaveResume({
      sim: { w: 32, h: 32, d: 3, seed: 71, colonists: 8 },
      register: { dificultad: "clasico" },
      daily: (sim: Sim) => {
        if (sim.tick !== DIAS_RED * DIA) return;
        sinCurar(sim);
        enfermarDe(sim, sim.agents.nameId[0], "tos", "Se enfrió");
        enfermarDe(sim, sim.agents.nameId[1], "tripa", "Comió de lo crudo");
      },
      ticks: DIAS_RED * DIA + 3 * DIA,
      saves: [DIAS_RED * DIA + 60, DIAS_RED * DIA + 2 * DIA + 100],
      every: 10,
    });
    expect(r.diverged).toBeNull();
  }, 300_000);

  it("determinista; la clave e4 solo con un mal y se vuelve a leer", () => {
    const corre = () => brote(81, "caotico", 2, 4);
    const a = corre(),
      b = corre();
    expect(stateHash(a.sim)).toBe(stateHash(b.sim));
    expect(a.muertos.map((m) => m.why)).toEqual(b.muertos.map((m) => m.why));
    const blob = parseEnfermeriaBlob(a.sim.saveHooks.get(ENFERMERIA_BLOB)!());
    expect(blob.e4).toBeTruthy();
  }, 300_000);

  it("sin enfermedad no hay clave nueva ni cambio de stateHash (la pasada del día no gasta azar)", () => {
    const corre = (apagar: boolean) => {
      const sim = partida(91, "clasico");
      if (apagar) enfermeriaOf(sim)!.males.delDia = () => {};
      correr(sim, DIAS_RED * DIA + 2 * DIA);
      return sim;
    };
    const a = corre(false),
      b = corre(true);
    expect(enfermeriaOf(a)!.males.e.size).toBe(0);
    expect(stateHash(a)).toBe(stateHash(b));
    const h = a.saveHooks.get(ENFERMERIA_BLOB);
    if (h) expect(parseEnfermeriaBlob(h()).e4).toBeUndefined();
  }, 300_000);

  it("costo: la pasada del día con 4 enfermos de tos y 8 colonos cuesta poco", () => {
    const sim = partida(95, "calmo");
    correr(sim, DIAS_RED * DIA);
    const e = enfermeriaOf(sim)!;
    for (let k = 0; k < 4; k++) enfermarDe(sim, sim.agents.nameId[k], "tos", "x");
    const t0 = performance.now();
    for (let k = 0; k < 200; k++) e.males.delDia();
    const ms = (performance.now() - t0) / 200;
    expect(ms).toBeLessThan(2);
  }, 120_000);
});
