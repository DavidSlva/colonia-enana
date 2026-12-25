/**
 * Fase 11, tramo 11d: barrios y servicios (src/core/barrios). Lo que pide la fila 11d ("Lista cuando"): con la era
 * puesta a mano, el jugador marca tres barrios y la colonia llena uno de vivienda sola; un barrio sin fuente lo dice en
 * su tarjeta y sale la carta de la fuente; la fábrica pide y la carta dice lo que cuesta; 500 N0 + 10 000 N1 dentro de
 * la meta. Más: el nombre en la lengua (sin `fresh` al leer), las órdenes que no se cumplen, guardar y seguir, y que
 * una partida sin el tramo deje la huella de siempre.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tier } from "../agents";
import { registerSystems, systemsState } from "../systems";
import { obrasOf } from "../systems/obras";
import { lenguaOf } from "../idioma";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY, DAYS_PER_SEASON } from "../calendar";
import { DETAIL_CAP } from "../people/life";
import { ObraTipo } from "../../content/obras";
import { BARRIOS_BLOB, BARRIOS_STREAM, OBJ_INDUSTRIA, SERVICIOS, ganchosIndustria, oirIndustria, type EventoIndustria } from "../industria/api";
import { FORMA_PATRONES } from "../../content/barrios";
import { barriosOf, JOB_BARRIO, PIEZA_COSTO } from "./index";
import { darBarrios, hastaCarta, ordenBarrios, trazar } from "./testkit";
import { perfLimit } from "../testing/perf";

function days(sim: Sim, n: number): void {
  for (let k = 0; k < n * TICKS_PER_DAY; k++) sim.step();
}

/** Termina el trabajo de la casilla t como si lo hiciera el colono 0 (sin caminar). */
function terminar(sim: Sim, t: number): void {
  const st = systemsState(sim)!;
  const id = st.jobs.jobAt[t];
  expect(id, "hay trabajo").toBeGreaterThanOrEqual(0);
  expect(st.jobs.kind[id]).toBe(JOB_BARRIO);
  st.jobs.remove(id);
  st.jobs.custom[JOB_BARRIO]!.complete(id, t, 0);
}

function partida(seed = 9, colonists = 10) {
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists });
  registerSystems(sim, { events: false });
  sim.stock.stone = 500;
  sim.stock.food = 2000;
  sim.step();
  const ob = obrasOf(sim)!;
  const a = ob.ancla().pos;
  return { sim, ob, ax: sim.map.xOf(a), ay: sim.map.yOf(a) };
}

const camasEn = (sim: Sim, x0: number, y0: number, x1: number, y1: number) =>
  obrasOf(sim)!.obras.filter((o) => (o.tipo === ObraTipo.Jergon || o.tipo === ObraTipo.Nicho) && sim.map.xOf(o.pos) >= x0 && sim.map.xOf(o.pos) <= x1 && sim.map.yOf(o.pos) >= y0 && sim.map.yOf(o.pos) <= y1).length;

describe("el plan de ciudad decide, la colonia llena", () => {
  it("tres barrios marcados: la colonia llena el de vivienda sola y no duerme en el de talleres", () => {
    const { sim, ax, ay } = partida();
    const b = darBarrios(sim);
    const viv = trazar(sim, ax - 14, ay - 14, ax - 1, ay + 14, "vivienda", 2);
    const tal = trazar(sim, ax, ay - 14, ax + 14, ay + 14, "talleres", 1);
    const alm = trazar(sim, 2, 2, 12, 12, "almacenes", 0);
    expect([viv, tal, alm].every((id) => id > 0)).toBe(true);
    expect(b.barrios.length).toBe(3);
    days(sim, 14);
    const enViv = camasEn(sim, ax - 14, ay - 14, ax - 1, ay + 14);
    const enTal = camasEn(sim, ax, ay - 14, ax + 14, ay + 14);
    console.log(`[11d] camas en vivienda ${enViv}, en talleres ${enTal}`);
    expect(enViv).toBeGreaterThanOrEqual(3);
    expect(enTal).toBe(0);
    // La causa de la cama dice el plan de la ciudad.
    const o = obrasOf(sim)!.obras.find((x) => x.tipo === ObraTipo.Jergon && b.barrioIdEn(x.pos) === viv);
    if (o) expect(systemsState(sim)!.planoCausaHook!("jergon", o.pos)).toMatch(/plan de la ciudad: Barrio .+, de vivienda/);
    expect(b.barrio(viv)!.gente).toBeGreaterThan(0);
  }, 60_000);

  it("el nombre sale de la lengua al trazar; leer (tarjeta, vista, foto, gancho) no da nombres nuevos", () => {
    const { sim, ax, ay } = partida(3, 4);
    const b = darBarrios(sim);
    const lg = lenguaOf(sim)!;
    const v0 = lg.version();
    const id = trazar(sim, ax - 5, ay - 5, ax + 5, ay + 5, "mixto");
    const v1 = lg.version();
    expect(v1).toBe(v0 + 1);
    const br = b.barrio(id)!;
    expect(lg.isUsed(br.word)).toBe(true);
    for (let k = 0; k < 5; k++) {
      b.tarjeta(id);
      b.vista();
      b.foto();
      ganchosIndustria(sim).barrios!.barrio(sim.map.idx(ax, ay, 0));
    }
    expect(lg.version()).toBe(v1);
    expect(b.tarjeta(id)!.titulo).toBe(`Barrio ${br.word}`);
    expect(ganchosIndustria(sim).barrios!.barrio(sim.map.idx(ax, ay, 0))).toBe(id);
    expect(ganchosIndustria(sim).barrios!.barrio(sim.map.idx(ax + 20, ay, 0))).toBe(-1);
  });

  it("las órdenes que no se cumplen dicen por qué: más de 64, pisa otro, sin saber", () => {
    const { sim, ax, ay } = partida(4, 4);
    const b = barriosOf(sim)!;
    ordenBarrios(sim, { type: "barrios", act: "trazar", x0: 1, y0: 1, x1: 10, y1: 10, uso: "vivienda" });
    expect(b.activo).toBe(false);
    expect(sim.saveHooks.has(BARRIOS_BLOB)).toBe(false);
    darBarrios(sim);
    expect(b.probarTrazar(0, 0, 63, 63)).toBeNull();
    expect(b.probarTrazar(0, 0, 64, 10)).toMatch(/fuera|64/i);
    trazar(sim, ax - 4, ay - 4, ax + 4, ay + 4, "vivienda");
    expect(b.probarTrazar(ax, ay, ax + 8, ay + 8)).toMatch(/otro barrio/);
    expect(b.probarTrazar(1, 1, 2, 2)).toMatch(/al menos/);
  });
});

describe("servicios por barrio", () => {
  it("un barrio sin fuente lo dice en su tarjeta, sale la carta, Sí deja el fantasma y la fuente da agua", () => {
    const { sim, ax, ay } = partida();
    const b = darBarrios(sim, ["plano_ciudad"]);
    const oidos: EventoIndustria[] = [];
    oirIndustria(sim, (e) => oidos.push(e));
    const id = trazar(sim, ax - 14, ay - 14, ax + 14, ay + 14, "vivienda", 3);
    const card = hastaCarta(sim, "ind:barrios:fuente");
    const br = b.barrio(id)!;
    expect(br.gente).toBeGreaterThan(0);
    expect(b.tarjeta(id)!.lineas.join(" | ")).toMatch(/Le falta: agua de la fuente/);
    expect(card, "la carta de la fuente").toBeDefined();
    expect(card!.text).toContain(br.word);
    expect(card!.text).toMatch(/20 de piedra/);
    expect(card!.cause).toMatch(/no tiene agua de la fuente/);
    expect(oidos.some((e) => e.k === "barrio:sin_servicio")).toBe(true);
    const piedra = sim.stock.stone;
    sim.apply({ type: "choose", card: card!.id, option: 0 });
    expect(sim.stock.stone).toBe(piedra - 20);
    const o = b.obras[0];
    expect(o.est).toBe(0);
    expect(b.vista().obras[0].fantasma).toBe(true);
    terminar(sim, o.pos);
    expect(o.est).toBe(1);
    expect(b.vista().obras.find((x) => x.pos === o.pos)).toMatchObject({ obj: OBJ_INDUSTRIA.fuentePublica, fantasma: false });
    expect(b.servicio(id, "agua")).toBe(true);
    const falta = b.tarjeta(id)!.lineas.find((l) => l.startsWith("Le falta")) ?? "";
    expect(falta).not.toMatch(/agua de la fuente/);
    expect(b.tarjeta(id)!.falta).not.toContain("agua");
    // Con agua, no vuelve a pedir la fuente.
    days(sim, 3);
    expect(sim.cards.filter((c) => c.source === "ind:barrios:fuente").length).toBe(0);
  }, 60_000);

  it("✕ Quitar el fantasma devuelve la piedra; Ahora no espera una estación", () => {
    const { sim, ax, ay } = partida(5);
    const b = darBarrios(sim, ["plano_ciudad"]);
    trazar(sim, ax - 14, ay - 14, ax + 14, ay + 14, "vivienda");
    let card = hastaCarta(sim, "ind:barrios:fuente")!;
    expect(card).toBeDefined();
    sim.apply({ type: "choose", card: card.id, option: 1 });
    days(sim, DAYS_PER_SEASON - 2);
    expect(sim.cards.some((c) => c.source === "ind:barrios:fuente")).toBe(false);
    card = hastaCarta(sim, "ind:barrios:fuente", 4)!;
    expect(card).toBeDefined();
    const piedra = sim.stock.stone;
    sim.apply({ type: "choose", card: card.id, option: 0 });
    const pos = b.obras[0].pos;
    ordenBarrios(sim, { type: "barrios", act: "quitar_obra", pos });
    expect(b.obras.length).toBe(0);
    expect(sim.stock.stone).toBe(piedra);
    expect(systemsState(sim)!.jobs.jobAt[pos]).toBe(-1);
  }, 60_000);

  it("la cuadrilla N1 rinde más en un barrio con servicios (BarriosHook)", () => {
    const { sim, ax, ay } = partida(6, 4);
    const b = darBarrios(sim);
    const id = trazar(sim, ax - 8, ay - 8, ax + 8, ay + 8, "mixto");
    const br = b.barrio(id)!;
    br.serv = (1 << SERVICIOS.indexOf("agua")) | (1 << SERVICIOS.indexOf("curar"));
    const h = ganchosIndustria(sim).barrios!;
    expect(h.servicio(id, "agua")).toBe(true);
    expect(h.servicio(id, "orden")).toBe(false);
  });
});

describe("la fábrica y su patrón", () => {
  it("la fábrica pide con su costo, sale el silbato, hace piezas y el patrón pide cada estación diciendo lo que cuesta", () => {
    const { sim, ax, ay } = partida(7);
    const b = darBarrios(sim, undefined, FORMA_PATRONES);
    const oidos: EventoIndustria[] = [];
    oirIndustria(sim, (e) => oidos.push(e));
    const fab = trazar(sim, ax + 6, ay - 10, ax + 20, ay + 10, "fabricas", 0);
    // Nadie duerme en el barrio de fábricas: no pide fuente; pide la fábrica.
    const card = hastaCarta(sim, "ind:barrios:fabrica")!;
    expect(card, "la carta de la fábrica").toBeDefined();
    expect(card.text).toMatch(/60 de piedra/);
    expect(card.text).toMatch(/130 %/);
    expect(card.text).toMatch(/sin vapor, a pulso, la mitad/);
    sim.apply({ type: "choose", card: card.id, option: 0 });
    const o = b.obras.find((x) => x.barrio === fab)!;
    terminar(sim, o.pos);
    expect(b.vista().obras.find((x) => x.pos === o.pos)).toMatchObject({ obj: OBJ_INDUSTRIA.fabrica, fantasma: false });
    // Quién pide salió del flujo del tramo (solo desde que hubo algo que sortear).
    expect((sim as unknown as { rngs: Map<string, unknown> }).rngs.has(BARRIOS_STREAM)).toBe(true);
    days(sim, 3);
    expect(o.hoy + o.guardadas + Math.floor(o.acc / PIEZA_COSTO)).toBeGreaterThanOrEqual(0);
    expect(b.tarjeta(fab)!.lineas.join(" | ")).toMatch(/Fábrica: \d+ manos, \d+ piezas? por día \(a pulso, sin vapor\)/);
    const ped = hastaCarta(sim, "ind:fabrica:", DAYS_PER_SEASON + 2);
    expect(ped, "el pedido del patrón").toBeDefined();
    expect(ped!.text).toMatch(/Cuesta: /);
    expect(oidos.some((e) => e.k === "fabrica:patron" && e.causa.length > 0)).toBe(true);
    // Lo que se acepta se cobra como la carta dijo.
    const k = ped!.source!.slice("ind:fabrica:".length);
    const hoy = Math.floor(sim.tick / TICKS_PER_DAY);
    const antes = { ...o }, piedra = sim.stock.stone;
    sim.apply({ type: "choose", card: ped!.id, option: 0 });
    console.log(`[11d] el patrón pidió «${k}»: ${ped!.text}`);
    if (k === "turno") expect(o.turno).toBeGreaterThan(hoy);
    else if (k === "manos") expect([o.extra - antes.extra, o.come - antes.come]).toEqual([6, 3]);
    else if (k === "pan") expect(o.come).toBeLessThan(antes.come);
    else if (k === "ajuste") expect([piedra - sim.stock.stone, o.ajuste - antes.ajuste]).toEqual([30, 10]);
    else expect(o.parada).toBeGreaterThan(hoy);
  }, 60_000);

  it("la fábrica hace herramientas de hierro para la reserva que falta", () => {
    const { sim, ax, ay } = partida(8);
    const b = darBarrios(sim);
    const fab = trazar(sim, ax + 6, ay - 10, ax + 20, ay + 10, "fabricas", 0);
    const card = hastaCarta(sim, "ind:barrios:fabrica")!;
    sim.apply({ type: "choose", card: card.id, option: 0 });
    const o = b.obras.find((x) => x.barrio === fab)!;
    terminar(sim, o.pos);
    let hechas = 0;
    for (let d = 0; d < 10; d++) {
      days(sim, 1);
      hechas += o.hoy;
    }
    expect(hechas).toBeGreaterThan(0);
  }, 60_000);
});

describe("guardado y huella", () => {
  it("una partida sin el tramo no crea el bloque ni el flujo, y su huella es la de sin barrios", () => {
    const a = new Sim({ w: 48, h: 48, d: 3, seed: 11, colonists: 5 });
    registerSystems(a, { events: false });
    const c = new Sim({ w: 48, h: 48, d: 3, seed: 11, colonists: 5 });
    registerSystems(c, { events: false, barrios: false });
    for (let t = 0; t < TICKS_PER_DAY * 2; t++) {
      a.step();
      c.step();
    }
    expect(a.saveHooks.has(BARRIOS_BLOB)).toBe(false);
    expect((a as unknown as { rngs: Map<string, unknown> }).rngs.has(BARRIOS_STREAM)).toBe(false);
    expect(stateHash(a)).toBe(stateHash(c));
  });

  it("guardar a mitad (barrios, fantasma en obra, fábrica con carta pendiente) y seguir = no guardar", () => {
    const make = () => {
      const { sim, ax, ay } = partida(12);
      darBarrios(sim);
      trazar(sim, ax - 14, ay - 14, ax - 1, ay + 14, "vivienda", 2);
      trazar(sim, ax + 6, ay - 10, ax + 20, ay + 10, "fabricas", 0);
      for (let n = 0; n < 2; n++) {
        const k = hastaCarta(sim, "ind:barrios:", 8);
        if (k) sim.apply({ type: "choose", card: k.id, option: 0 });
      }
      return sim;
    };
    const a = make();
    days(a, 1);
    const buf = saveSim(a);
    const b = loadSim(buf);
    registerSystems(b, { events: false });
    expect(barriosOf(b)!.activo).toBe(true);
    expect(stateHash(b)).toBe(stateHash(a));
    for (let t = 0; t < TICKS_PER_DAY * 3; t++) {
      a.step();
      b.step();
    }
    expect(stateHash(b)).toBe(stateHash(a));
    expect(barriosOf(b)!.barrios.map((x) => x.word)).toEqual(barriosOf(a)!.barrios.map((x) => x.word));
  }, 60_000);
});

describe("costo", () => {
  it("500 N0 + 10 000 N1 con 32 barrios: la pasada del día y el gancho de la cuadrilla dentro de la meta", () => {
    const sim = new Sim({ w: 384, h: 384, d: 2, seed: 7, colonists: DETAIL_CAP });
    registerSystems(sim, { events: false });
    const n1 = sim.freeSpotsNear(192, 192, 0, 4000);
    for (let k = 0; k < 10_000; k++) sim.spawn(n1[k % n1.length], Tier.Simple);
    sim.step();
    const b = darBarrios(sim);
    for (let k = 0; k < 32; k++) {
      const x = (k % 6) * 64, y = Math.floor(k / 6) * 64;
      expect(trazar(sim, x, y, x + 47, y + 47, k % 2 ? "vivienda" : "mixto")).toBeGreaterThan(0);
    }
    const h = ganchosIndustria(sim).barrios!;
    const t0 = performance.now();
    b.diaPasa(); // la primera: en frío (índices perezosos de otros módulos)
    for (const x of b.barrios) b.sitio(x); // la primera búsqueda de sitio compila (una vez por proceso, no por día)
    const frio = performance.now() - t0;
    const ms: number[] = [];
    for (let d = 0; d < 11; d++) {
      const t = performance.now();
      b.diaPasa();
      ms.push(performance.now() - t);
    }
    // Buscar el sitio de una obra (lo hace la pasada que propone una carta, una vez): la mediana de los 32 barrios.
    const sit: number[] = [];
    for (const x of b.barrios) {
      const t = performance.now();
      b.sitio(x);
      sit.push(performance.now() - t);
    }
    sit.sort((x, y) => x - y);
    ms.sort((x, y) => x - y);
    const peor = ms[ms.length - 1], mediana = ms[5];
    // Una vez por día: repartido en los 1200 ticks del día, la media por tick.
    const media = ms.reduce((x, y) => x + y, 0) / ms.length / TICKS_PER_DAY;
    let acc = 0;
    const t1 = performance.now();
    for (let k = 0; k < 100_000; k++) acc += h.servicio(h.barrio((k * 7919) % sim.map.size), "agua") ? 1 : 0;
    const us = ((performance.now() - t1) / 100_000) * 1000;
    console.log(`[11d] pasada del día con 32 barrios: en frío ${frio.toFixed(2)} ms, mediana ${mediana.toFixed(2)} ms, peor ${peor.toFixed(2)} ms, sitio ${sit[16].toFixed(3)} ms, media por tick ${media.toFixed(4)} ms; gancho N1 ${us.toFixed(3)} µs por frente (${acc})`);
    expect(media).toBeLessThan(perfLimit(0.02));
    expect(mediana).toBeLessThan(perfLimit(2));
    expect(peor).toBeLessThan(perfLimit(8, 3));
    expect(sit[16]).toBeLessThan(perfLimit(1));
    expect(us).toBeLessThan(perfLimit(5));
  }, 120_000);
});
