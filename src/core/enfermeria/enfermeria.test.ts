/**
 * Tramo E1 de "Enfermería y zonas": la enfermería. Las pruebas del diseño (cimiento 7 y 13): sin heridas nada cambia
 * (mismo `stateHash`, sin bloque ni flujo), un curandero va y atiende con causa, la colonia arma sola el rincón y la cama
 * de curar con fantasma y veto, la cama se usa, la atención baja las complicaciones y nunca sube la fiebre, el triage y
 * "Primero a", la ficha, guardar y seguir, determinismo y costo.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems, systemsState } from "../systems";
import { eventsOf } from "../events";
import { injure } from "../events/effects";
import { feverRisk } from "../events/heridas";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { checkSaveResume, type ResumeCase } from "../testing/guardado";
import { SKILL_MEDICINA, JOB_ATENDER, JOB_ARMAR_CURA } from "../systems/worktypes";
import { vistaOf, OBJ_CURA } from "../systems/vista";
import { People } from "../people";
import { enfermeriaOf, parseEnfermeriaBlob, ENF_PERIOD, TEMPRANO_DIA } from ".";
import { obrasOf } from "../systems/obras";
import { Autonomia } from "../../content/obras";
import { ENFERMERIA_BLOB, FLUJO_ENFERMERIA, ENFERMERIA_NULA, riesgoComplica } from "./api";
import { ordenarFila, type EnFila } from "./triage";
import { atender, TRATAR_E1 } from "./atencion";

const DIA = TICKS_PER_DAY;
/** La red de seguridad del director vuelve leves las graves los primeros días: se hiere después. */
const DIAS_RED = 7;

function partida(seed = 2026, opts?: Parameters<typeof registerSystems>[1]): Sim {
  const sim = new Sim({ w: 32, h: 32, d: 3, seed, colonists: 6 });
  registerSystems(sim, opts);
  return sim;
}
const correr = (sim: Sim, ticks: number) => {
  for (let t = 0; t < ticks; t++) sim.step();
};
/** Hace curandero (medicina 5) a la persona del colono 1. */
const curandero = (sim: Sim, a = 1) => (sim.people as People).addXp(sim.agents.nameId[a], SKILL_MEDICINA, 5000);

describe("E1 · sin heridas, nada cambia (hasta la enfermería temprana)", () => {
  it("mismo stateHash con y sin enfermería, sin bloque ni flujo, antes del día de la enfermería temprana", () => {
    for (const seed of [2026, 7]) {
      const a = partida(seed);
      const b = partida(seed, { enfermeria: false });
      correr(a, 3 * DIA);
      correr(b, 3 * DIA);
      expect(eventsOf(a)!.state.injuries.size, "la partida no tuvo heridas").toBe(0);
      expect(stateHash(a)).toBe(stateHash(b));
      expect([...a.saveHooks.keys()]).not.toContain(ENFERMERIA_BLOB);
      expect([...a.rngs.keys()]).not.toContain(FLUJO_ENFERMERIA);
      expect(vistaOf(a)!.objeto(OBJ_CURA)).toBeFalsy();
    }
  });

  it("sin enfermería, st.enfermeria es la nula y no hay enfermeriaOf", () => {
    const sim = partida(2026, { enfermeria: false });
    expect(systemsState(sim)!.enfermeria).toBe(ENFERMERIA_NULA);
    expect(enfermeriaOf(sim)).toBeUndefined();
  });
});

describe("E1 · atender, armar y llevar", () => {
  it("el curandero va, atiende con causa; la colonia pide y arma el rincón y la cama; el herido va a la cama", () => {
    const sim = partida();
    correr(sim, DIAS_RED * DIA);
    curandero(sim);
    const e = enfermeriaOf(sim)!;
    const ev = eventsOf(sim)!;
    const p = sim.agents.nameId[0];
    injure(ev.ctx, p, true, "Prueba.");
    expect(ev.state.injuries.get(p)!.g).toBe(1);
    let vioIr = false,
      vioPedido = false;
    for (let t = 0; t < 2 * DIA && !(e.atencion(p) && vioPedido); t++) {
      sim.step();
      if (e.env.some((x) => x.k === 0 && x.p === p)) vioIr = true;
      if (e.ped.length) vioPedido = true;
    }
    expect(vioIr, "alguien fue a atender").toBe(true);
    const a = e.atencion(p)!;
    expect(a, "quedó atendido").toBeTruthy();
    expect(a.quien).toBe(sim.agents.nameId[1]);
    expect(a.causas.length).toBeGreaterThan(0);
    expect([...sim.saveHooks.keys()]).toContain(ENFERMERIA_BLOB);
    expect(sim.log.some((l) => l.includes("atendió"))).toBe(true);
    // La ficha lo dice.
    const f = e.ficha(p)!;
    expect(f.grado).toBe(a.grado);
    expect(f.gravedad).toBe(1);
    // El rincón y la cama se piden con su causa y se arman.
    correr(sim, 3 * DIA);
    expect(vistaOf(sim)!.objeto(OBJ_CURA), "el rincón del curandero").toBeTruthy();
    expect(e.camas.length, "una cama de curar").toBeGreaterThan(0);
    // El herido grave atendido donde cayó termina en la cama de curar, y ahí se lo vuelve a atender.
    let enCama = false;
    for (let t = 0; t < DIA && !enCama; t++) {
      sim.step();
      const ag = sim.agents.pos[0];
      enCama = e.camas.some((c) => c.pos === ag && c.ocupa === p);
    }
    expect(enCama, "lo llevaron a la cama de curar").toBe(true);
    correr(sim, DIA / 4);
    expect(e.lugarEn(e.camas[0].pos).cama).toBe(true);
    expect(e.vista().heridos.length).toBe(1);
  }, 60_000);

  it("el fantasma: Así no pide permiso, Sí lo arma, No aquí veta la casilla y Quitar espera un año", () => {
    const sim = partida();
    correr(sim, DIAS_RED * DIA);
    curandero(sim);
    const e = enfermeriaOf(sim)!;
    injure(eventsOf(sim)!.ctx, sim.agents.nameId[0], true, "Prueba.");
    for (let t = 0; t < 2 * DIA && e.ped.length === 0; t++) sim.step();
    expect(e.ped.length).toBe(1);
    const pd = e.ped[0];
    const st = systemsState(sim)!;
    const card = e.tarjetaEn(pd.pos)!;
    expect(card.texto).toContain("pidió");
    sim.apply({ type: "enfermeria", act: "asino", pos: pd.pos });
    expect(e.ped[0].pide).toBe(true);
    expect(st.jobs.jobAt[pd.pos]).toBe(-1);
    sim.apply({ type: "enfermeria", act: "si", pos: pd.pos });
    expect(e.ped[0].pide).toBe(false);
    expect(st.jobs.kind[st.jobs.jobAt[pd.pos]]).toBe(JOB_ARMAR_CURA);
    sim.apply({ type: "enfermeria", act: "noaqui", pos: pd.pos });
    expect(e.ped.length).toBe(0);
    expect(e.vetos.has(pd.pos)).toBe(true);
    // Se vuelve a pedir, en otra casilla (al día siguiente).
    for (let t = 0; t < 2 * DIA && e.ped.length === 0; t++) sim.step();
    expect(e.ped.length).toBe(1);
    expect(e.ped[0].pos).not.toBe(pd.pos);
    expect(e.ped[0].pide, "Así no sigue pidiendo permiso").toBe(true);
    sim.apply({ type: "enfermeria", act: "quitar", pos: e.ped[0].pos });
    expect(e.ped.length).toBe(0);
    correr(sim, 2 * DIA);
    expect(e.ped.length, "Quitar: no lo vuelve a pedir pronto").toBe(0);
  }, 60_000);
});

describe("E1 · los dos momentos de las heridas", () => {
  it("la atención deja limpia una herida que se habría complicado (la misma tirada)", () => {
    const sim = partida();
    const e = enfermeriaOf(sim)!;
    e.complicaria(3, 40, 50, false);
    expect(e.seComplica(3), "sin atender: lo de hoy").toBe(true);
    e.complicaria(3, 40, 50, false);
    e.rec.get(3)!.a = atender(9, 1, { nombre: "Ana", medicina: 8, animo: 0 }, { cama: true, limpia: true, agua: true, luz: true, limpio: true }, TRATAR_E1(9, null, false), 0);
    expect(riesgoComplica(50, e.rec.get(3)!.a!.puntos)).toBeLessThanOrEqual(40);
    expect(e.seComplica(3)).toBe(false);
    e.complicaria(3, 40, 50, true);
    expect(e.seComplica(3), "reabierta: se complica").toBe(true);
  });

  it("el riesgo de la fiebre con enfermería nunca sube", () => {
    for (const seed of [2026, 5, 11]) {
      const a = partida(seed);
      const b = partida(seed, { enfermeria: false });
      correr(a, 2 * DIA);
      correr(b, 2 * DIA);
      for (let k = 0; k < 4; k++) {
        const p = a.agents.nameId[k];
        expect(feverRisk(eventsOf(a)!.ctx, p).pct).toBeLessThanOrEqual(feverRisk(eventsOf(b)!.ctx, p).pct);
      }
    }
  });
});

describe("E1 · triage", () => {
  const f = (persona: number, tramo: EnFila["tramo"], o: Partial<EnFila> = {}): EnFila => ({ persona, tramo, horas: -1, nino: false, saberUnico: false, orden: persona, primero: false, ...o });
  it("regla fija: muerte (menos horas), fiebre, grave, leve; niños y saber único desempatan; Primero a va delante", () => {
    const fila = [f(0, "leve"), f(1, "grave"), f(2, "fiebre"), f(3, "muerte", { horas: 9 }), f(4, "muerte", { horas: 3 }), f(5, "grave", { nino: true }), f(6, "grave", { saberUnico: true })];
    expect(ordenarFila(fila).map((x) => x.persona)).toEqual([4, 3, 2, 5, 6, 1, 0]);
    fila[0].primero = true;
    expect(ordenarFila(fila)[0].persona).toBe(0);
  });

  it("Primero a {n}: la orden pone al herido delante y la ficha lo dice", () => {
    const sim = partida();
    correr(sim, DIAS_RED * DIA);
    const e = enfermeriaOf(sim)!;
    const ctx = eventsOf(sim)!.ctx;
    const [p, q] = [sim.agents.nameId[0], sim.agents.nameId[2]];
    injure(ctx, p, true, "x");
    injure(ctx, q, false, "x");
    correr(sim, ENF_PERIOD);
    expect(e.fila()[0].persona).toBe(p);
    sim.apply({ type: "enfermeria", act: "primero", persona: q });
    expect(e.fila()[0].persona).toBe(q);
    expect(e.ficha(q)!.primero).toBe(true);
    sim.apply({ type: "enfermeria", act: "primero", persona: 999 });
    expect(e.primero).toBe(q);
  });
});

describe("E1 · guardado, determinismo y costo", () => {
  const caso = (ticks: number, saves: number[]): ResumeCase => ({
    sim: { w: 32, h: 32, d: 3, seed: 2026, colonists: 6 },
    newState: () => ({ hecho: false }),
    daily: (sim, s) => {
      const st = s as { hecho: boolean };
      if (st.hecho || sim.tick < DIAS_RED * DIA) return;
      st.hecho = true;
      (sim.people as People).addXp(sim.agents.nameId[1], SKILL_MEDICINA, 5000);
      injure(eventsOf(sim)!.ctx, sim.agents.nameId[0], true, "x");
      injure(eventsOf(sim)!.ctx, sim.agents.nameId[2], false, "x");
    },
    ticks,
    saves,
    every: 10,
  });

  it("guardar a mitad y seguir = no guardar, con heridos, atención, fantasma y cama", () => {
    const r = checkSaveResume(caso(10 * DIA, [DIAS_RED * DIA + 60, 9 * DIA + 400]));
    expect(r.diverged).toBeNull();
    const e = enfermeriaOf(r.reference)!;
    expect(e.act).toBe(true);
    expect(e.camas.length + e.ped.length).toBeGreaterThan(0);
  }, 180_000);

  it("determinista y el bloque es FORMAT 1 (y rechaza uno dañado)", () => {
    const corre = () => {
      const sim = partida();
      correr(sim, DIAS_RED * DIA);
      curandero(sim);
      injure(eventsOf(sim)!.ctx, sim.agents.nameId[0], true, "x");
      correr(sim, DIA);
      return sim;
    };
    const a = corre(),
      b = corre();
    expect(stateHash(a)).toBe(stateHash(b));
    const blob = a.saveHooks.get(ENFERMERIA_BLOB)!();
    expect(parseEnfermeriaBlob(blob).v).toBe(1);
    expect(() => parseEnfermeriaBlob(new TextEncoder().encode('{"v":9}').buffer as ArrayBuffer)).toThrow();
  });

  it("costo: con 30 heridos la pasada es corta (cimiento 7)", () => {
    const sim = new Sim({ w: 64, h: 64, d: 3, seed: 3, colonists: 40 });
    registerSystems(sim);
    correr(sim, DIAS_RED * DIA);
    const ctx = eventsOf(sim)!.ctx;
    for (let a = 0; a < 30; a++) injure(ctx, sim.agents.nameId[a], a % 2 === 0, "x");
    const e = enfermeriaOf(sim)!;
    const t0 = performance.now();
    for (let k = 0; k < 20; k++) e.pasada();
    const ms = (performance.now() - t0) / 20;
    expect(ms).toBeLessThan(25);
    const st = systemsState(sim)!;
    let atender = 0;
    for (let i = 0; i < sim.map.size; i++) if (st.jobs.jobAt[i] >= 0 && st.jobs.kind[st.jobs.jobAt[i]] === JOB_ATENDER) atender++;
    expect(atender).toBeLessThanOrEqual(20 * 3);
  }, 60_000);
});

describe("Enfermería temprana (David, 2026-12-24: \"No los veo construyendo enfermería tampoco\")", () => {
  it("con techo y comida, la colonia pide el rincón y la cama antes del primer herido, aunque nadie sepa curar", () => {
    for (const seed of [2026, 7]) {
      const sim = partida(seed);
      // Caos en tres (2026-12-25): la colonia pide sola la primera hoguera. Esta prueba es de antes y su partida no tenía
      // fuego: el jugador le dice No (como el No de la carta, sin vencer en la prueba). Ni topes ni semilla cambian.
      obrasOf(sim)!.hogNo = 2_000_000_000;
      const e = enfermeriaOf(sim)!;
      correr(sim, TEMPRANO_DIA * DIA);
      expect(e.quiere, "no antes del día de la enfermería temprana").toBe(false);
      let pedido = "";
      for (let t = 0; t < 8 * DIA && !(vistaOf(sim)!.objeto(OBJ_CURA) && e.camas.length); t++) {
        sim.step();
        if (!pedido && e.ped.length) pedido = e.tarjetaEn(e.ped[0].pos)!.texto;
      }
      expect(eventsOf(sim)!.state.injuries.size, "sin heridos").toBe(0);
      expect(e.temprano).toBe(true);
      expect(pedido).toMatch(/antes del primer herido/);
      expect(vistaOf(sim)!.objeto(OBJ_CURA), "rincón armado").toBeTruthy();
      expect(e.camas.length, "cama de curar armada").toBeGreaterThan(0);
      // Sigue en el guardado (quiere = 2).
      expect(parseEnfermeriaBlob(sim.saveHooks.get(ENFERMERIA_BLOB)!()).quiere).toBe(2);
    }
  }, 120_000);

  it("con \"Preguntan\" queda como fantasma que espera el Sí", () => {
    const sim = partida(2026);
    obrasOf(sim)!.autonomia = Autonomia.Preguntan;
    const e = enfermeriaOf(sim)!;
    for (let t = 0; t < 10 * DIA && !e.ped.length; t++) sim.step();
    expect(e.ped.length).toBeGreaterThan(0);
    expect(e.ped.every((x) => x.pide)).toBe(true);
    expect(sim.agents.count).toBeGreaterThan(0);
  }, 120_000);
});
