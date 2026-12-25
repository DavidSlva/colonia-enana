/**
 * Fase 11, tramo 11c: el Rayo (src/core/rayo). Lo que pide la fila 11c ("Lista cuando"): una dinamo en la rueda
 * alumbra dos barrios; con poca agua se apaga el de prioridad 0 entero y la barra lo dice; la tormenta avisa con sus
 * días y "Proteger la red" evita el corte; un acumulador guarda de día y suelta de noche perdiendo 2 por día; ningún
 * corte sin causa (100 días sin tormenta ni bando: cero cortes). Más: el sabotaje de un bando, lámparas de cultivo,
 * ventilador, la presa, la prueba del paso, guardar y seguir, el costo y que una partida sin el tramo no cambie.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { registerSystems } from "../systems";
import { aguaOf } from "../systems/agua";
import { aireOf } from "../systems/aire";
import { sociedadOf } from "../sociedad";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY } from "../calendar";
import { CONTRAST_SITES } from "../testing/lugares";
import { fuerzaOf } from "../fuerza/index";
import { darFuerza, levantarTodo } from "../fuerza/testkit";
import { RAYO_BLOB, RAYO_STREAM, ACUMULADOR_PIERDE_DIA, medirPruebaIndustria, oirIndustria, type EventoIndustria } from "../industria/api";
import { BARRIO_64, LAMPARA_CULTIVO_PCT, VENTILA, type CosaRayo } from "../../content/rayo";
import { rayoOf, HORA_TICKS, type Rayo } from "./index";
import { darRayo } from "./testkit";
import { horaRed, repartirGuardado } from "./reparto";

const SELVA = CONTRAST_SITES.selva;
const W = 140, H = 40;

/** Mapa llano de 140 × 40 (dos cuadros de 64 de ancho y medio), un río en y 10..12 y la rueda en (10,12). */
function conRueda(dificultad = "clasico", seed = 3) {
  const sim = new Sim({ w: W, h: H, d: 3, seed, colonists: 4, site: SELVA });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  registerSystems(sim, { events: false, dificultad: dificultad as never });
  sim.stock.stone = 2000;
  sim.stock.food = 500;
  for (let y = 10; y <= 12; y++) for (let x = 0; x < W; x++) m.setTile(m.idx(x, y, 0), Tile.Water);
  const aq = aguaOf(sim)!;
  aq.ensure();
  darFuerza(sim);
  sim.apply({ type: "fuerza", act: "poner", k: "rueda" as never, pos: m.idx(10, 12, 0) });
  levantarTodo(sim);
  fuerzaOf(sim)!.horaPasa(); // la red de la rueda, armada
  const r = darRayo(sim);
  r.leerFuerza();
  return { sim, m, aq, r, rueda: m.idx(10, 12, 0) };
}

const poner = (sim: Sim, k: CosaRayo, x: number, y: number, z = 0, prioridad?: number) =>
  rayoOf(sim)!.orden({ type: "rayo", act: "poner", k, pos: sim.map.idx(x, y, z), ...(prioridad !== undefined ? { prioridad } : {}) });

/** Avanza n horas a mano (la fuerza primero, como su sistema), con el día del rayo al cambiar de día. */
function horas(sim: Sim, n: number): void {
  const f = fuerzaOf(sim)!;
  const r = rayoOf(sim)!;
  for (let k = 0; k < n; k++) {
    sim.tick += HORA_TICKS;
    f.horaPasa();
    r.leerFuerza();
    if (sim.tick % TICKS_PER_DAY === 0) r.diaPasa();
    r.horaPasa();
  }
}
/** Lleva el reloj a la hora h del día (sin pasar horas del rayo). */
const aHora = (sim: Sim, h: number) => (sim.tick = Math.floor(sim.tick / TICKS_PER_DAY) * TICKS_PER_DAY + h * HORA_TICKS);

const A = BARRIO_64 + 0, B = BARRIO_64 + 1;

/** La dinamo junto a la rueda y dos barrios conectados: A (x < 64) con prioridad 3, B (x ≥ 64) con prioridad 0. */
function dosBarrios(dificultad = "clasico") {
  const c = conRueda(dificultad);
  expect(poner(c.sim, "dinamo", 11, 13)).toBeNull();
  expect(poner(c.sim, "caseta", 20, 20, 0, 3)).toBeNull();
  expect(poner(c.sim, "caseta", 80, 20, 0, 0)).toBeNull();
  aHora(c.sim, 8);
  horas(c.sim, 2);
  return c;
}

describe("reparto (puro)", () => {
  it("sin aviso previo, la falta pone la hora forzada; avisada, apaga entero el de menor prioridad", () => {
    const barrios = [{ id: 1, pide: 20, prioridad: 3 as const, cortado: false }, { id: 2, pide: 20, prioridad: 0 as const, cortado: false }];
    const f = horaRed({ da: 30, guardado: 0, cap: 0, barrios, avisada: false });
    expect(f.forzada).toBe(true);
    expect(f.encendidos).toEqual([1, 2]);
    const g = horaRed({ da: 30, guardado: 0, cap: 0, barrios, avisada: true });
    expect(g.encendidos).toEqual([1]);
    expect(g.apagados).toEqual([2]);
    expect(horaRed({ da: 100, guardado: 0, cap: 0, barrios, avisada: false }).sobrecarga).toBe(false);
    expect(horaRed({ da: 44, guardado: 0, cap: 0, barrios, avisada: false }).sobrecarga).toBe(true); // 40 de 44: pasa el 90 %
    expect(repartirGuardado(3, 900)).toEqual([400, 400, 100]);
  });
});

describe("la dinamo en la rueda", () => {
  it("alumbra dos barrios y la barra dice Rayo da/pide", () => {
    const { r } = dosBarrios();
    expect(r.cosas.find((c) => c.k === 0)!.da).toBe(80); // 80 % de los 100 de la rueda a pleno
    expect([...r.luz].sort()).toEqual([A, B]);
    expect(r.barraTexto()).toBe("Rayo 80/40");
    expect(r.stats.cortes).toBe(0);
  });

  it("con poca agua se apaga entero el barrio de prioridad 0, con aviso antes y la causa en la barra", () => {
    const { sim, r, aq, rueda } = dosBarrios();
    const oido: EventoIndustria[] = [];
    oirIndustria(sim, (e) => oido.push(e));
    const b = aq.basinAt(rueda);
    aq.level[b] = Math.floor((aq.cap[b] * 40) / 100); // la rueda da 40: la dinamo 32, los barrios piden 40
    horas(sim, 1); // la fuerza se entera; el rayo va forzado y avisa
    expect(r.luz.size).toBe(2);
    expect(sim.cards.some((c) => c.source === "ind:rayo:sobrecarga")).toBe(true);
    expect(oido.some((e) => e.k === "rayo:sobrecarga")).toBe(true);
    horas(sim, 1);
    expect([...r.luz]).toEqual([A]);
    expect(r.stats.sobrecarga).toBe(1);
    expect(r.stats.sinAviso).toBe(0);
    expect(r.barraTexto()).toContain("Rayo 32/40");
    expect(r.barraTexto()).toContain("el río está bajo");
    expect(r.barraTexto()).toContain("a oscuras el cuadro 2");
    expect(oido.some((e) => e.k === "rayo:corte" && e.causa === "sobrecarga")).toBe(true);
  });

  it("la prueba del paso al Rayo: una dinamo da luz a un barrio", () => {
    const c = conRueda();
    expect(medirPruebaIndustria(c.sim, "rayo_dinamo")!.ok).toBe(false);
    poner(c.sim, "dinamo", 11, 13);
    poner(c.sim, "caseta", 20, 20);
    horas(c.sim, 2);
    expect(medirPruebaIndustria(c.sim, "rayo_dinamo")!.ok).toBe(true);
  });

  it("sin red de fuerza cerca no se pone, y dice por qué", () => {
    const c = conRueda();
    expect(poner(c.sim, "dinamo", 60, 30)).toContain("junto a una rueda");
    expect(rayoOf(c.sim)!.cosas.length).toBe(0);
  });
});

describe("la tormenta", () => {
  function conTormenta(proteger: boolean | null, dificultad = "clasico") {
    const c = dosBarrios(dificultad);
    poner(c.sim, "acumulador", 22, 22);
    const hoy = Math.floor(c.sim.tick / TICKS_PER_DAY);
    const dia = hoy + 4;
    c.r.tormentaHook = (d) => d === dia;
    horas(c.sim, 24); // pasa un día: la tormenta se avisa con los días de la dificultad (clásico: 3)
    const t = c.r.tormentas.find((x) => x.dia === dia)!;
    expect(t).toBeTruthy();
    const card = c.sim.cards.find((x) => x.id === t.card)!;
    expect(card.text).toContain("3 días");
    expect(card.options).toEqual(["Proteger la red", "Dejarla como está"]);
    if (proteger !== null) c.r.onChoose(t.card, proteger ? 0 : 1);
    horas(c.sim, 24 * 4); // hasta pasar la noche de la tormenta
    return c;
  }

  it("protegida, esa noche alumbran las jarras y no se corta nada", () => {
    const { r, sim } = conTormenta(true);
    expect(r.stats.cortes).toBe(0);
    expect(r.stats.tormenta).toBe(0);
    expect(sim.cards.some((c) => c.source === "ind:rayo:tormenta")).toBe(false);
  });

  it("sin proteger, el rayo corta el hilo de los barrios de menor prioridad con su carta", () => {
    const c = dosBarrios();
    const hoy = Math.floor(c.sim.tick / TICKS_PER_DAY);
    c.r.tormentaHook = (d) => d === hoy + 2;
    horas(c.sim, 24);
    const t = c.r.tormentas[0];
    c.r.onChoose(t.card, 1);
    aHora(c.sim, 19);
    c.sim.tick += TICKS_PER_DAY; // el día de la tormenta, a las 19
    horas(c.sim, 2); // 20 h: cae el rayo
    expect(c.r.stats.tormenta).toBe(1); // una sola red: todos menos la prioridad 3
    expect([...c.r.luz]).toEqual([A]);
    expect(c.sim.cards.some((x) => x.source === "ind:rayo:tormenta")).toBe(true);
    expect(c.r.barraTexto()).toContain("sin luz por la tormenta");
  });

  it("calmo avisa con 5 días y, si nadie responde, la protege sola", () => {
    const c = dosBarrios("calmo");
    const hoy = Math.floor(c.sim.tick / TICKS_PER_DAY);
    c.r.tormentaHook = (d) => d === hoy + 6;
    horas(c.sim, 24);
    const t = c.r.tormentas[0];
    const card = c.sim.cards.find((x) => x.id === t.card)!;
    expect(card.text).toContain("5 días");
    expect(card.auto).toBe(0);
  });
});

describe("las jarras", () => {
  it("guardan de día lo que sobra y lo sueltan de noche, perdiendo 2 por día", () => {
    const { sim, r, aq, rueda } = dosBarrios();
    const b = aq.basinAt(rueda);
    aq.level[b] = Math.floor((aq.cap[b] * 60) / 100); // rueda 60 → rayo 48; de día piden 40
    for (let k = 0; k < 6; k++) poner(sim, "lampara", 30 + k, 25); // de noche, 30 más: 70
    poner(sim, "acumulador", 24, 22);
    aHora(sim, 7);
    horas(sim, 1); // 8 h
    const j = r.cosas.find((c) => c.k === 2)!;
    const g0 = j.g;
    horas(sim, 10); // de día: guarda el 70 % de lo que sobra
    expect(j.g).toBeGreaterThan(g0);
    expect(j.g).toBe(g0 + 10 * Math.floor((8 * 70) / 100));
    const gDia = j.g;
    horas(sim, 2); // 20 h: de noche, suelta
    expect(j.g).toBeLessThan(gDia);
    expect(r.luz.size).toBe(2);
    // El día pierde 2 (a la vista en la tarjeta).
    const antes = j.g;
    r.diaPasa();
    expect(j.g).toBe(Math.max(0, antes - ACUMULADOR_PIERDE_DIA));
    expect(r.tarjeta(j.pos)!.lineas[0]).toContain("pierde 2 por día");
  });
});

describe("ningún corte sin causa", () => {
  it("100 días sin tormenta ni bando y con fuerza que alcanza: cero cortes", () => {
    const { sim, r } = dosBarrios();
    r.tormentaHook = () => false;
    for (let k = 0; k < 3; k++) poner(sim, "lampara", 30 + k, 25);
    poner(sim, "acumulador", 24, 22);
    horas(sim, 24 * 100);
    expect(r.stats.cortes).toBe(0);
    expect(r.stats.sinAviso).toBe(0);
    expect(r.luz.size).toBe(2);
  });

  it("y con la red justa, todo corte llega después de su aviso", () => {
    const { sim, r, aq, rueda } = dosBarrios();
    r.tormentaHook = () => false;
    const b = aq.basinAt(rueda);
    for (let k = 0; k < 6; k++) poner(sim, "lampara", 30 + k, 25);
    for (let d = 0; d < 30; d++) {
      aq.level[b] = Math.floor((aq.cap[b] * (40 + ((d * 7) % 60))) / 100);
      horas(sim, 24);
    }
    expect(r.stats.cortes).toBeGreaterThan(0);
    expect(r.stats.sinAviso).toBe(0);
    expect(r.stats.avisos).toBeGreaterThan(0);
  });
});

describe("el sabotaje", () => {
  it("un bando con su barrio a oscuras murmura y después corta el hilo del barrio más alumbrado (no en calmo)", () => {
    for (const dif of ["clasico", "calmo"]) {
      const { sim, r, m } = dosBarrios(dif);
      r.tormentaHook = () => false;
      const so = sociedadOf(sim);
      if (!so) return; // sin sociedad no hay bandos
      // El barrio B (prioridad 0) a oscuras: corte de caseta a mano (sin fuerza para él) y sus vecinos en B.
      r.orden({ type: "rayo", act: "prioridad", barrio: B, prioridad: 0 });
      const ag = sim.agents;
      const miembros = [0, 1, 2];
      for (const p of miembros) ag.pos[p] = m.idx(90, 25, 0);
      (so.bandos as unknown as { k: string; m: number[]; desde: number; flojo: number }[]).push({ k: "s3", m: miembros, desde: 0, flojo: -1 });
      // B pide más de lo que hay: 20 lámparas de abajo no; con poca agua basta.
      const { aq, rueda } = { aq: aguaOf(sim)!, rueda: m.idx(10, 12, 0) };
      aq.level[aq.basinAt(rueda)] = Math.floor((aq.cap[aq.basinAt(rueda)] * 30) / 100); // rueda 30 → 24: solo A
      horas(sim, 24 * 8);
      if (dif === "calmo") expect(r.stats.sabotaje).toBe(0);
      else {
        expect(r.stats.sabotaje).toBe(1);
        const card = sim.cards.find((c) => c.source === "ind:rayo:sabotaje")!;
        expect(card.text).toContain("el cuadro 1");
        expect(card.cause).toContain("a oscuras");
      }
    }
  });
});

describe("luz blanca, ventilación y presa", () => {
  it("la lámpara de abajo alumbra siempre y es lámpara de cultivo para el bancal de al lado", () => {
    const { sim, r, m } = dosBarrios();
    for (let x = 18; x <= 22; x++) m.setTile(m.idx(x, 20, 1), Tile.Open);
    expect(poner(sim, "lampara", 20, 20, 1)).toBeNull();
    horas(sim, 1); // de día
    const l = r.cosas.find((c) => c.k === 3)!;
    expect(l.on).toBe(true);
    expect(r.luzCultivo(m.idx(21, 20, 1))).toBe(LAMPARA_CULTIVO_PCT);
    expect(r.luzCultivo(m.idx(21, 30, 1))).toBe(100);
  });

  it("el ventilador encendido saca humo de su cuarto", () => {
    const { sim, r, m } = dosBarrios();
    for (let x = 18; x <= 22; x++) m.setTile(m.idx(x, 20, 1), Tile.Open);
    poner(sim, "ventilador", 20, 20, 1);
    horas(sim, 1);
    const v = r.cosas.find((c) => c.k === 4)!;
    expect(v.on).toBe(true);
    expect(aireOf(sim)!.fuentesExtra!()).toContainEqual([v.pos, -VENTILA]);
  });

  it("la casa de máquinas de la presa guarda con la cuenca llena y da rayo parejo; la tarjeta dice para cuántos días", () => {
    const { sim, r, aq, rueda } = conRueda();
    expect(poner(sim, "represa", 40, 13)).toBeNull();
    poner(sim, "caseta", 40, 20);
    horas(sim, 48);
    const p = r.cosas.find((c) => c.k === 5)!;
    expect(p.da).toBe(100);
    expect(p.g).toBe(48);
    expect(r.tarjeta(p.pos)!.lineas[0]).toBe("Rayo parejo: alcanza para 2 días.");
    const b = aq.basinAt(rueda);
    aq.level[b] = Math.floor((aq.cap[b] * 10) / 100); // sequía: gasta lo guardado
    horas(sim, 24);
    expect(p.g).toBe(24);
    expect(p.da).toBe(100);
  });
});

describe("guardado y huella", () => {
  it("una partida sin el tramo no crea el bloque ni el flujo, y su huella es la de sin rayo", () => {
    const a = new Sim({ w: 48, h: 48, d: 3, seed: 11, colonists: 5, site: SELVA });
    registerSystems(a, { events: false });
    const b = new Sim({ w: 48, h: 48, d: 3, seed: 11, colonists: 5, site: SELVA });
    registerSystems(b, { events: false, rayo: false } as never);
    for (let t = 0; t < TICKS_PER_DAY * 2; t++) {
      a.step();
      b.step();
    }
    expect(a.saveHooks.has(RAYO_BLOB)).toBe(false);
    expect((a as unknown as { rngs: Map<string, unknown> }).rngs.has(RAYO_STREAM)).toBe(false);
    expect(stateHash(a)).toBe(stateHash(b));
  });

  it("guardar a mitad (jarras a medias, tormenta avisada, corte en curso) y seguir = no guardar", () => {
    const make = () => {
      const c = dosBarrios();
      poner(c.sim, "acumulador", 24, 22);
      poner(c.sim, "lampara", 30, 25);
      const hoy = Math.floor(c.sim.tick / TICKS_PER_DAY);
      c.r.cortes.push({ b: B, hasta: c.sim.tick + TICKS_PER_DAY, causa: 1 });
      c.r.tormentas.push({ dia: hoy + 3, card: -1, proteger: 1, golpe: 0 });
      return c.sim;
    };
    const a = make();
    for (let t = 0; t < TICKS_PER_DAY / 2; t++) a.step();
    const buf = saveSim(a);
    const b = loadSim(buf);
    registerSystems(b, { events: false });
    const rb = rayoOf(b) as Rayo;
    expect(rb.activo).toBe(true);

    expect(stateHash(b)).toBe(stateHash(a));
    for (let t = 0; t < TICKS_PER_DAY; t++) {
      a.step();
      b.step();
    }
    const dif2: string[] = [];
    for (const [k, f] of a.saveHooks) {
      const x = new Uint8Array(f()), y = b.saveHooks.get(k) ? new Uint8Array(b.saveHooks.get(k)!()) : null;
      if (!y || x.length !== y.length || x.some((v, i) => v !== y[i])) dif2.push(k);
    }
    expect(new TextDecoder().decode(rb.serialize())).toBe(new TextDecoder().decode(rayoOf(a)!.serialize()));
    expect(dif2).toEqual([]);
    expect(stateHash(b)).toBe(stateHash(a));
    expect([...rb.luz]).toEqual([...rayoOf(a)!.luz]);
    expect(rb.serialize().byteLength).toBe(rayoOf(a)!.serialize().byteLength);
  });

  it("cuesta poco por tick (≤ 0,02 ms de media con una red armada)", () => {
    const { sim, r } = dosBarrios();
    for (let k = 0; k < 10; k++) poner(sim, "lampara", 30 + k, 25);
    for (let k = 0; k < 4; k++) poner(sim, "acumulador", 24 + k, 22);
    const n = 24 * 30;
    const t0 = performance.now();
    for (let k = 0; k < n; k++) {
      sim.tick += HORA_TICKS;
      r.leerFuerza();
      r.horaPasa();
    }
    const porTick = (performance.now() - t0) / (n * HORA_TICKS);
    expect(porTick).toBeLessThan(0.02);
  });
});
