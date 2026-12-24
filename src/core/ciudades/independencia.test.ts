/**
 * Fase 9, tramo 9e (src/core/ciudades/independencia.ts): la independencia de las hijas, sus cuatro salidas, volver,
 * guardar y seguir, y que una partida sin rupturas quede como antes (prueba 8 del diseño, con su versión de varias
 * semillas en `independencia.slow.test.ts`).
 */
import { describe, it, expect } from "vitest";
import type { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { worldOf } from "../world";
import { comercioOf } from "../comercio";
import { campanaOf } from "../campana";
import { guerraOf } from "../guerra";
import { INDEPENDENCIA_BLOB, alChoqueCivil, hijasDe } from "../guerra/api";
import { ciudadesOf, irA, alAlba, tramoDe, type Ciudad } from ".";
import { independenciaOf, hijaComoBando, parseIndependenciaBlob } from "./independencia";
import { principalLista, fundarAldea } from "./testkit";
import { perfLimit } from "../testing/perf";
import type { ChoqueResultado } from "../guerra/api";

const dias = (sim: Sim, n: number) => {
  for (let t = 0; t < n * TICKS_PER_DAY; t++) sim.step();
};

/** Corre de a un día hasta que aparece una carta de esa fuente (o hasta `max` días). */
function hastaCarta(sim: Sim, src: string, max = 40): number {
  for (let d = 0; d < max; d++) {
    const k = sim.cards.find((c) => c.source === src);
    if (k) return k.id;
    dias(sim, 1);
  }
  const k = sim.cards.find((c) => c.source === src);
  return k ? k.id : -1;
}

/**
 * La hija en ruptura con un gobernador que la empuja (todo lo que la 7b ya mide, puesto a mano). Ambición 80: empuja
 * (≥ 50) pero no ataca primero en clásico (un juego desquiciado, 2026-12-24: desde 85, `INDEPENDENCIA_DIF.clasico`).
 */
function forzarRuptura(h: Ciudad, amb = 80): void {
  h.apego = 0;
  h.ruptura = 20;
  h.tributo = 2;
  h.favor = -20;
  h.dio = 5000;
  if (h.gob < 0 && h.nombrados.length) h.gob = 0;
  if (h.gob >= 0) h.nombrados[h.gob].amb = amb;
}

function preparar(seed = 3): { sim: Sim; h: Ciudad } {
  const sim = principalLista(seed);
  fundarAldea(sim);
  const h = ciudadesOf(sim)!.entry(1)!;
  forzarRuptura(h);
  return { sim, h };
}

function declarada(seed = 3): { sim: Sim; h: Ciudad; card: number } {
  const { sim, h } = preparar(seed);
  const card = hastaCarta(sim, "independencia:declara");
  return { sim, h, card };
}

const opcion = (sim: Sim, card: number, texto: string): number => sim.cards.find((c) => c.id === card)!.options.indexOf(texto);

describe("la independencia de una hija (regla 14)", () => {
  it("declara con su razón, la carta llega con el mensajero y dice quién la empuja", () => {
    const { sim, h, card } = declarada();
    expect(card).toBeGreaterThanOrEqual(0);
    const k = sim.cards.find((c) => c.id === card)!;
    expect(k.title).toContain(h.nombre);
    expect(k.options).toEqual(["Ceder", "Negociar", "No ceder"]);
    expect(k.title.length).toBeLessThanOrEqual(32);
    expect(k.text.length).toBeLessThanOrEqual(230);
    expect((k.cause ?? "").length).toBeLessThanOrEqual(120);
    const p = independenciaOf(sim)!.proc(h.id)!;
    // La razón es una causa en contra del apego de hoy (no se inventa).
    expect(ciudadesOf(sim)!.causas(h).some((c) => c.v < 0 && c.label === p.razon)).toBe(true);
    expect(hijaComoBando(sim, h.id)).toEqual({ k: "hija", ciudad: h.id });
    expect(ciudadesOf(sim)!.view().ciudades.find((f) => f.id === h.id)!.indep).toMatch(/independencia/);
    // Sin ruptura nadie declara: la otra salida (sin empuje) se queda en ruptura.
    expect(sim.cronica?.facts({ prefijo: "independencia:declara" }).length).toBe(1);
  });

  it("sin quien la empuje no declara (se queda hablando de irse)", () => {
    const { sim, h } = preparar();
    for (const n of h.nombrados) n.amb = 10;
    dias(sim, 6);
    expect(independenciaOf(sim)!.proc(h.id)).toBeUndefined();
    expect(sim.saveHooks.has(INDEPENDENCIA_BLOB)).toBe(false);
  });

  it("ceder: vuelve díscola, sin tributo y con una deuda en la cuenta", () => {
    const { sim, h, card } = declarada();
    const dio = h.dio;
    sim.apply({ type: "choose", card, option: opcion(sim, card, "Ceder") });
    expect(tramoDe(h.apego)).toBe("discola");
    expect(h.tributo).toBe(0);
    expect(h.dio).toBeGreaterThan(dio);
    expect(independenciaOf(sim)!.proc(h.id)).toBeUndefined();
    expect(ciudadesOf(sim)!.entry(h.id)).toBeDefined();
  });

  it("negociar: la promesa cumplida la deja tibia; la incumplida la vuelve a romper sin creer en promesas", () => {
    const a = declarada();
    const pa = independenciaOf(a.sim)!.promesaDe(a.h);
    a.sim.apply({ type: "choose", card: a.card, option: opcion(a.sim, a.card, "Negociar") });
    const p = independenciaOf(a.sim)!.proc(a.h.id)!;
    expect(p.fase).toBe("negocia");
    expect(p.pk).toBe(pa.k);
    // La promesa sale de una causa en contra de hoy y se cumple con lo que la 7b ya deja hacer.
    if (p.pk === "comida" || p.pk === "templo") a.h.recibio += p.pv;
    else if (p.pk === "gobernador") a.sim.apply({ type: "ciudad", act: "gobernador", id: a.h.id, n: (a.h.gob + 1) % a.h.nombrados.length });
    else if (p.pk === "tributo") a.sim.apply({ type: "ciudad", act: "tributo", id: a.h.id, n: 0 });
    else a.h.parientes++;
    dias(a.sim, 1);
    expect(independenciaOf(a.sim)!.proc(a.h.id)).toBeUndefined();
    expect(tramoDe(a.h.apego)).toBe("tibia");
    // Con poco tributo y sin cuenta, lo que más le pesa es el gobernador (o lo que siga): nunca se promete algo que no pesa.
    a.h.dio = 0;
    expect(independenciaOf(a.sim)!.promesaDe(a.h).k).not.toBe("comida");

    const b = declarada();
    b.sim.apply({ type: "choose", card: b.card, option: opcion(b.sim, b.card, "Negociar") });
    const q = independenciaOf(b.sim)!.proc(b.h.id)!;
    dias(b.sim, Math.ceil((q.plazo - b.sim.tick) / TICKS_PER_DAY) + 1);
    expect(independenciaOf(b.sim)!.rotas).toContain(b.h.id);
    forzarRuptura(b.h);
    const card2 = hastaCarta(b.sim, "independencia:declara");
    expect(b.sim.cards.find((c) => c.id === card2)!.options).toEqual(["Ceder", "No ceder"]);
  });

  it("dejarla ir: un clan N2 con su gente, la lengua de la familia, parientes y la confianza que tenía; guardar y seguir igual", () => {
    const { sim, h, card } = declarada();
    const w = worldOf(sim)!;
    const n0 = w.world.clans.length;
    const pop = h.res!.pop;
    sim.apply({ type: "choose", card, option: opcion(sim, card, "No ceder") });
    const que = sim.cards.find((c) => c.source === "independencia:que")!;
    expect(que.options[0]).toBe("Dejarla ir");
    sim.apply({ type: "choose", card: que.id, option: 0 });
    const m = ciudadesOf(sim)!;
    expect(m.entry(h.id)).toBeUndefined();
    expect(w.world.clans.length).toBe(n0 + 1);
    const cl = w.world.clans[n0];
    expect(w.total(n0)).toBe(pop);
    expect(cl.lang).toBe(0);
    expect(w.relation[n0]).toBeGreaterThan(0);
    expect(hijaComoBando(sim, h.id)).toEqual({ k: "clan", clan: n0 });
    expect(comercioOf(sim)!.fav.length).toBe(n0 + 1);
    expect(m.view().idas?.[0]).toContain(cl.name);
    // El clan nuevo entra en las ganas de la 9a como cualquier otro (con sus parientes por apellido).
    dias(sim, 1);
    expect(guerraOf(sim)!.partesDe(n0)).toBeDefined();
    expect(sim.cards.some((c) => c.source === "independencia:ida")).toBe(true);
    // Guardar y seguir: el clan nuevo y la ciudad guardada vuelven igual.
    const blob = saveSim(sim);
    const b = loadSim(blob);
    registerSystems(b);
    expect(worldOf(b)!.world.clans.length).toBe(n0 + 1);
    expect(independenciaOf(b)!.idas[0].ciudad.blob?.length).toBe(h.blob!.length);
    dias(sim, 3);
    dias(b, 3);
    expect(stateHash(b)).toBe(stateHash(sim));
  });

  it("volver por diplomacia: con confianza alta el clan pide volver y la ciudad vuelve a dormir en el pueblo", () => {
    const { sim, h, card } = declarada();
    sim.apply({ type: "choose", card, option: opcion(sim, card, "No ceder") });
    sim.apply({ type: "choose", card: sim.cards.find((c) => c.source === "independencia:que")!.id, option: 0 });
    const ind = independenciaOf(sim)!;
    const ida = ind.idas[0];
    const w = worldOf(sim)!;
    w.relation[ida.clan] = 80;
    ida.t -= 2 * TICKS_PER_YEAR;
    ida.miro -= TICKS_PER_YEAR;
    const k = hastaCarta(sim, "independencia:vuelve", 3);
    expect(k).toBeGreaterThanOrEqual(0);
    sim.apply({ type: "choose", card: k, option: 0 });
    expect(ciudadesOf(sim)!.entry(h.id)).toBeDefined();
    expect(w.gone[ida.clan]).toBe(1);
    expect(tramoDe(ciudadesOf(sim)!.entry(h.id)!.apego)).toBe("tibia");
  });

  it("sofocarla: la guerra civil por los que marchan; el resultado deja a la hija sometida o ida, y nadie muere", () => {
    const { sim, h, card } = declarada();
    sim.apply({ type: "choose", card, option: opcion(sim, card, "No ceder") });
    const que = sim.cards.find((c) => c.source === "independencia:que")!;
    expect(que.options).toEqual(["Dejarla ir", "Sofocarla"]);
    sim.apply({ type: "choose", card: que.id, option: 1 });
    const ind = independenciaOf(sim)!;
    expect(ind.proc(h.id)!.fase).toBe("civil");
    const marchar = sim.cards.find((c) => c.source === "campana:marchar")!;
    expect(marchar).toBeDefined();
    const muertos0 = sim.agents.count - sim.agents.alive;
    sim.apply({ type: "choose", card: marchar.id, option: 1 });
    const cam = campanaOf(sim)!;
    expect(cam.marchas.length).toBe(1);
    const p = ind.proc(h.id)!;
    for (let d = 0; d < 40 && cam.marchas.length; d++) dias(sim, 1);
    dias(sim, 1);
    expect(p.choques).toBe(1);
    const sigue = ind.proc(h.id);
    if (ciudadesOf(sim)!.entry(h.id) && !sigue) {
      // Ganamos: díscola, otro gobernador y un rencor en su apego.
      expect(tramoDe(ciudadesOf(sim)!.entry(h.id)!.apego)).not.toBe("fiel");
      expect(ind.ren.find((r) => r.c === h.id)!.p).toBeGreaterThan(0);
      expect(ciudadesOf(sim)!.causas(ciudadesOf(sim)!.entry(h.id)!).some((c) => c.label.includes("guerra civil"))).toBe(true);
    } else if (!ciudadesOf(sim)!.entry(h.id)) {
      expect(ind.idas[0].como).toBe("guerra");
      expect(sim.cards.some((c) => c.source === "independencia:ida")).toBe(true);
    } else expect(sigue!.fase).toBe("civil"); // parejo: se puede marchar otra vez
    // Ninguna muerte nueva: sin la enfermería (E3), la herida de muerte no mata.
    expect(sim.agents.count - sim.agents.alive).toBeLessThanOrEqual(muertos0 + 0);
  });

  it("los dos desenlaces del choque civil dan su estado (ganamos: sometida; perdemos: se va con rencor grande)", () => {
    for (const cede of ["ellos", "nosotros"] as const) {
      const { sim, h, card } = declarada();
      sim.apply({ type: "choose", card, option: opcion(sim, card, "No ceder") });
      sim.apply({ type: "choose", card: sim.cards.find((c) => c.source === "independencia:que")!.id, option: 1 });
      const ind = independenciaOf(sim)!;
      const p = ind.proc(h.id)!;
      const pop = h.res!.pop;
      // Un golpe de muerte a uno de ellos sin nombre: la enfermería decide (hoy, vive).
      const res: ChoqueResultado = { golpes: [{ lance: 1, a: 0, grado: "muerte", de: "una lanza", bando: 1, persona: -1, avisoHoras: 6, enElActo: false, secuela: false }], cede, lances: 3, botin: {}, causas: [] } as unknown as ChoqueResultado;
      const oidos: number[] = [];
      alChoqueCivil(sim, (c) => oidos.push(c.ciudad));
      expect(hijasDe(sim)!.civiles().map((c) => c.ciudad)).toEqual([h.id]);
      campanaOf(sim)!.enlace!.registrarChoque!(p.g, res, { k: "colonia", ciudad: 0 }, { k: "hija", ciudad: h.id });
      // La costura con 9g: el choque civil se publica con los parientes de cada lado.
      expect(oidos).toEqual([h.id]);
      for (const x of hijasDe(sim)!.parientesEnBandos(h.id)) expect(sim.names[x.aqui].endsWith(x.apellido)).toBe(true);
      expect(h.res!.pop).toBe(pop + 1);
      dias(sim, 1);
      if (cede === "ellos") {
        expect(ciudadesOf(sim)!.entry(h.id)).toBeDefined();
        expect(tramoDe(h.apego)).toBe("discola");
        expect(ind.ren[0].p).toBeGreaterThan(0);
      } else {
        expect(ciudadesOf(sim)!.entry(h.id)).toBeUndefined();
        const clan = ind.idas[0].clan;
        expect(ind.idas[0].como).toBe("guerra");
        expect(require9a(sim, clan)).toBeGreaterThanOrEqual(60);
      }
    }
  });

  it("guardar a mitad (prometido o en guerra civil) y seguir da el mismo estado", () => {
    const { sim, card } = declarada();
    sim.apply({ type: "choose", card, option: opcion(sim, card, "Negociar") });
    dias(sim, 2);
    const b = loadSim(saveSim(sim));
    registerSystems(b);
    expect(parseIndependenciaBlob(sim.saveHooks.get(INDEPENDENCIA_BLOB)!())!.p!.length).toBe(1);
    dias(sim, 5);
    dias(b, 5);
    expect(stateHash(b)).toBe(stateHash(sim));
  });

  it("el bloque es del pueblo: viaja con la ciudad que se mira y la carta vuelve a salir allí", () => {
    const { sim, h, card } = declarada();
    const m = ciudadesOf(sim)!;
    // Una hija que declaró no deja entrar: "Ir a mirar" queda gris con su causa.
    const f = m.view().ciudades.find((x) => x.id === h.id)!;
    expect(f.puedeIr).toBe(false);
    expect(f.porQueNo).toMatch(/independencia/);
    expect(() => irA(sim, h.id)).toThrow(/independencia/);
    // Con lo prometido sí se puede ir, y el bloque viaja: la promesa sigue en la hija despierta y al volver.
    sim.apply({ type: "choose", card, option: opcion(sim, card, "Negociar") });
    alAlba(sim);
    const b = irA(sim, h.id).sim;
    expect(independenciaOf(b)!.proc(h.id)?.fase).toBe("negocia");
    dias(b, 1);
    alAlba(b);
    const c = irA(b, 0).sim;
    expect(independenciaOf(c)!.proc(h.id)?.fase).toBe("negocia");
  });

  it("una partida sin rupturas no crea el bloque ni el flujo (el hash es el de antes) y el día cuesta poco", () => {
    const sim = principalLista(5);
    fundarAldea(sim);
    dias(sim, 20);
    expect(sim.saveHooks.has(INDEPENDENCIA_BLOB)).toBe(false);
    expect(sim.rngs.has("independencia")).toBe(false);
    const mundo = new TextDecoder().decode(new Uint8Array(sim.saveHooks.get("mundo")!()));
    expect(mundo).not.toContain('"extra"');
    const ind = independenciaOf(sim)!;
    const t0 = performance.now();
    for (let k = 0; k < 200; k++) ind.run();
    const ms = (performance.now() - t0) / 200;
    expect(ms).toBeLessThan(perfLimit(0.05, 4));
  });
});

/** El rencor del exterior de un clan contra la colonia (lo que leen la 8c y las ganas de la 9a). */
function require9a(sim: Sim, clan: number): number {
  const ex = campanaOf(sim)!.ex!;
  return ex.rencores.find((r) => r.a === clan && r.b === -1)?.p ?? 0;
}
