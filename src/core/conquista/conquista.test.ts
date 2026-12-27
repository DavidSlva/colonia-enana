/**
 * Fase 11, tramo 11f: la conquista. "Lista cuando" de la fila 11f: en una partida armada con guerra declarada, el clan
 * que pierde entrega su ciudad por términos o cae al asalto; la ocupada muestra sus ganas con causas; sin guarnición
 * murmura con aviso y se alza; con guarnición y bodas pasa a tomada a los 5 años; nadie muere fuera del choque y nadie
 * es expulsado. Más: perezosa (sin el tramo, ni bloque ni flujo), guardar y seguir igual a no guardar, y su costo.
 */
import { TOMADA_BASE, tomadaVisitable } from "../vecinos/tomada";
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY } from "../calendar";
import { generateWorld, suggestSites, siteAt, worldOf } from "../world";
import { exteriorOf } from "../exterior";
import { guerraOf } from "../guerra";
import { campanaOf } from "../campana";
import { erasOf } from "../eras";
import { CONQUISTA_BLOB, CONQUISTA_STREAM, OCUPACION_ANIOS, REVUELTA_UMBRAL, ganasRevuelta, estatutoConquista, oirIndustria, type EventoIndustria } from "../industria/api";
import { conquistaOf, partesRevuelta, CIUDAD_TOMADA_BASE } from ".";
import { darConquista, clanCercano, guerraGanada, dias, diasSolo, hastaCarta, elegir } from "./testkit";
import { CONQUISTA as K, CONQUISTA_TXT as T, IRSE_PCT } from "../../content/conquista";
import { industriaDe } from "../../content/industria";
import type { DificultadId } from "../../content/dificultad";
import { perfLimit } from "../testing/perf";

function game(seed = 31, dificultad: DificultadId = "clasico") {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 14, site: siteAt(world, s.x, s.y) });
  registerSystems(sim, { dificultad });
  return sim;
}

const total = (sim: Sim, c: number) => worldOf(sim)!.total(c);

/** Toma la ciudad del clan más cercano por los términos de paz. */
function tomarPorTerminos(sim: Sim) {
  const m = darConquista(sim);
  const c = clanCercano(sim);
  guerraGanada(sim, c);
  const card = hastaCarta(sim, "conquista:oferta", 3);
  expect(card).toBeGreaterThanOrEqual(0);
  const antes = total(sim, c);
  elegir(sim, card, T.opPedir);
  const t = m.tomadaDe(c)!;
  expect(t).toBeTruthy();
  return { m, c, t, antes };
}

describe("11f · la conquista", () => {
  it("partes de las ganas: suman lo mismo que ganasRevuelta del contrato, cada una con su frase", () => {
    for (const [ap, g, l, a, p] of [[10, 0, true, 0, 0], [40, 6, true, 2, 3], [90, 14, false, 5, 10], [0, 0, false, 9, 0], [55, 20, true, 1, 15]] as const) {
      const r = partesRevuelta(ap, 5, g, l, a, p);
      expect(r.ganas).toBe(ganasRevuelta(ap, g, l, a, p));
      for (const x of r.partes) expect(x.frase.length).toBeGreaterThan(3);
      const crudo = r.partes.reduce((s, x) => s + x.p, 0);
      expect(Math.max(0, Math.min(100, crudo))).toBe(r.ganas);
    }
    // La dificultad escala y lo dice.
    const d = partesRevuelta(30, 0, 0, true, 0, 0, 160);
    expect(d.ganas).toBe(Math.min(100, Math.floor((d.base * 160) / 100)));
    expect(d.partes.some((x) => x.frase.includes("160"))).toBe(true);
  });

  it("perezosa: sin el Vapor ni el testkit no hay carta, bloque ni flujo, aunque haya una guerra ganada", () => {
    const sim = game();
    const c = clanCercano(sim);
    guerraGanada(sim, c);
    dias(sim, 20);
    expect(sim.cards.some((k) => k.source?.startsWith("conquista:"))).toBe(false);
    expect([...sim.saveHooks.keys()]).not.toContain(CONQUISTA_BLOB);
    expect([...sim.rngs.keys()]).not.toContain(CONQUISTA_STREAM);
    expect(conquistaOf(sim)!.tomadas.length).toBe(0);
    expect(estatutoConquista(sim, CIUDAD_TOMADA_BASE + c)).toBeNull();
  }, 60_000);

  it("pedir la rendición: el clan que pierde entrega su ciudad por los términos; la gente se queda o se va con los suyos", () => {
    const sim = game();
    const hechos: EventoIndustria[] = [];
    oirIndustria(sim, (e) => hechos.push(e));
    const c0 = clanCercano(sim);
    const otro = worldOf(sim)!.world.clans.find((k) => k.id !== c0 && !worldOf(sim)!.gone[k.id])!.id;
    const { m, c, t, antes } = tomarPorTerminos(sim);
    expect(c).toBe(c0);
    // Nadie desaparece: los que quedan más los que se van son los de antes.
    const quedan = t.pop[0] + t.pop[1] + t.pop[2];
    expect(quedan + total(sim, c)).toBe(antes);
    expect(total(sim, c)).toBeLessThanOrEqual(Math.ceil((antes * IRSE_PCT.rendicion) / 100));
    expect(quedan).toBeGreaterThan(total(sim, c));
    // La guerra terminó con la cláusula de la ciudad y una tregua.
    const rel = guerraOf(sim)!;
    expect(rel.guerraCon(c)).toBeNull();
    const g = rel.guerras.find((x) => x.c === c)!;
    expect(g.terminos.some((x) => x.k === "ciudad")).toBe(true);
    expect(rel.enTregua(c)).toBeTruthy();
    // Pueblo sin tierra (no desaparece), ocupada con su estatuto y su hecho.
    expect(worldOf(sim)!.gone[c]).toBe(0);
    expect(m.sinTierra).toContain(c);
    expect(estatutoConquista(sim, t.ciudad)).toBe("ocupada");
    expect(hechos.map((e) => e.k)).toContain("ciudad:ocupada");
    expect(sim.cards.some((k) => k.source === "conquista:cae")).toBe(true);
    // El mundo lo ve: rencor de los demás clanes contra nosotros.
    expect(exteriorOf(sim)!.rencor(otro, -1)?.p ?? 0).toBeGreaterThanOrEqual(K.rencorOtros);
    // Sus ganas tienen causas, y la fila las dice.
    const v = m.vista().ciudades[0];
    expect(v.partes.length).toBeGreaterThan(1);
    expect(v.causasApego.some((p) => p.frase === T.apego.tomaron(false))).toBe(true);
    expect(v.fila).toContain("ocupada");
    expect(sim.cronica?.facts({ prefijo: "ind:conquista:" }).length ?? 0).toBeGreaterThan(0);
  }, 60_000);

  it("si no van perdiendo lo bastante, no la entregan y dicen por qué", () => {
    const sim = game();
    const m = darConquista(sim);
    const c = clanCercano(sim);
    guerraGanada(sim, c, 1, 5);
    const card = hastaCarta(sim, "conquista:oferta", 3);
    expect(card).toBeGreaterThanOrEqual(0);
    const dichos: string[] = [];
    const say = sim.say.bind(sim);
    sim.say = (s: string) => {
      dichos.push(s);
      say(s);
    };
    elegir(sim, card, T.opPedir);
    expect(m.tomadaDe(c)).toBeUndefined();
    expect(guerraOf(sim)!.guerraCon(c)).toBeTruthy();
    expect(dichos.some((s) => s.startsWith(`Los ${m.clanNombre(c)} no entregan`))).toBe(true);
  }, 60_000);

  it("asaltarla: la marcha de la 9d con el objetivo de tomar la ciudad; si ceden, cae", () => {
    const sim = game();
    const m = darConquista(sim);
    const c = clanCercano(sim);
    const w = worldOf(sim)!;
    guerraGanada(sim, c);
    w.pop[c * 3 + 1] = 3; // pocos adultos: la marcha gana
    sim.stock.food += 2000;
    erasOf(sim)!.st.era = Math.max(1, erasOf(sim)!.st.era); // la marcha pide al menos el Asentamiento (el Vapor lo es)
    const dichos: string[] = [];
    const say = sim.say.bind(sim);
    sim.say = (x: string) => {
      dichos.push(x);
      say(x);
    };
    const card = hastaCarta(sim, "conquista:oferta", 3);
    elegir(sim, card, T.opAsaltar);
    const marcha = hastaCarta(sim, "campana:marchar", 1);
    expect(marcha, dichos.join(" | ")).toBeGreaterThanOrEqual(0);
    expect(sim.cards.find((k) => k.id === marcha)!.text).toContain("tomar su ciudad");
    elegir(sim, marcha, "Que marchen");
    expect(campanaOf(sim)!.marchas[0]?.objetivo).toBe("tomar_ciudad");
    for (let d = 0; d < 40 && !m.tomadaDe(c); d++) dias(sim, 1);
    const t = m.tomadaDe(c);
    expect(t?.como).toBe("asalto");
    expect(guerraOf(sim)!.guerraCon(c)).toBeNull();
    // Guerra parte 5: la tomada desde el Vapor se visita (sin caravana).
    expect(TOMADA_BASE).toBe(CIUDAD_TOMADA_BASE);
    expect(tomadaVisitable(sim, c)).toBe(true);
  }, 120_000);

  it("sin guarnición murmura con aviso (los días de la dificultad) y se alza: vuelve a su clan sin sangre", () => {
    const sim = game();
    const hechos: EventoIndustria[] = [];
    oirIndustria(sim, (e) => hechos.push(e));
    const { m, c, t } = tomarPorTerminos(sim);
    const gente = t.pop[0] + t.pop[1] + t.pop[2] + total(sim, c);
    t.nivel = 0;
    t.apego = 0;
    t.como = "asalto";
    diasSolo(sim, 1);
    expect(t.ganas).toBeGreaterThanOrEqual(REVUELTA_UMBRAL);
    expect(t.murmura).toBeGreaterThan(sim.tick);
    const aviso = industriaDe("clasico").revueltaAvisoDias;
    expect(Math.round((t.murmura - sim.tick) / TICKS_PER_DAY)).toBe(aviso);
    const carta = sim.cards.find((k) => k.source === "conquista:murmura")!;
    expect(carta.cause).toBeTruthy();
    expect(hechos.map((e) => e.k)).toContain("ciudad:murmura");
    diasSolo(sim, aviso - 1);
    expect(m.tomadaDe(c)).toBeTruthy(); // todavía no: el aviso se cumple entero
    diasSolo(sim, 1);
    expect(m.tomadaDe(c)).toBeUndefined();
    expect(m.sinTierra).not.toContain(c);
    expect(total(sim, c)).toBe(gente); // nadie murió: vuelven todos a su clan
    expect(hechos.map((e) => e.k)).toContain("ciudad:alzada");
  }, 60_000);

  it("los murmullos se calman si sube la guarnición, y la ciudad se puede devolver por las buenas", () => {
    const sim = game();
    const { m, c, t } = tomarPorTerminos(sim);
    t.nivel = 0;
    t.apego = 0;
    diasSolo(sim, 1);
    expect(t.murmura).toBeGreaterThan(0);
    elegir(sim, sim.cards.find((k) => k.source === "conquista:murmura")!.id, T.murmura.opGuardia);
    expect(t.nivel).toBe(1);
    t.apego = 100;
    diasSolo(sim, 1);
    expect(t.murmura).toBe(-1);
    expect(sim.cards.some((k) => k.source === "conquista:murmura")).toBe(false);
    // Otra vez murmuran; ahora la devolvemos.
    t.nivel = 0;
    t.apego = 0;
    diasSolo(sim, 1);
    const conf = worldOf(sim)!.relation[c];
    elegir(sim, sim.cards.find((k) => k.source === "conquista:murmura")!.id, T.murmura.opDevolver);
    expect(m.tomadaDe(c)).toBeUndefined();
    expect(worldOf(sim)!.relation[c]).toBeGreaterThan(conf);
  }, 60_000);

  it("con guarnición y bodas pasa a tomada a los 5 años, con su hecho; después paga tributo", () => {
    const sim = game();
    const hechos: EventoIndustria[] = [];
    oirIndustria(sim, (e) => hechos.push(e));
    const { t } = tomarPorTerminos(sim);
    t.nivel = 2;
    sim.stock.food += 100_000;
    let maxGanas = 0;
    let dia = 0;
    for (; dia < OCUPACION_ANIOS * 60 + 2 && t.estatuto === "ocupada"; dia++) {
      diasSolo(sim, 1);
      maxGanas = Math.max(maxGanas, t.ganas);
    }
    expect(maxGanas).toBeLessThan(REVUELTA_UMBRAL);
    expect(t.estatuto).toBe("tomada");
    expect(dia).toBeGreaterThanOrEqual(OCUPACION_ANIOS * 60);
    expect(t.parientes).toBeGreaterThan(0);
    expect(estatutoConquista(sim, t.ciudad)).toBe("tomada");
    expect(hechos.map((e) => e.k)).toContain("ciudad:tomada");
    const piedra = sim.stock.stone;
    diasSolo(sim, 61);
    if (t.ganas <= K.tributoGanasMax) expect(sim.stock.stone).toBeGreaterThan(piedra);
  }, 60_000);

  it("se alza con guarnición: solo el choque hiere (con el flujo propio); en calmo nadie muere", () => {
    for (const dif of ["calmo", "clasico", "caotico"] as const) {
      const sim = game(31, dif);
      const { m, c, t } = tomarPorTerminos(sim);
      t.nivel = 1;
      t.apego = 0;
      t.como = "asalto";
      t.pop[1] += 200; // muchos que se alzan contra una guarnición chica
      sim.stock.food += 100_000;
      worldOf(sim)!.world.clans[c].lang = 3; // otra lengua: con poca guarnición, las ganas pasan de 70
      const antes = t.pop[0] + t.pop[1] + t.pop[2] + total(sim, c);
      if (dif === "calmo") {
        // En calmo las ganas (×60 %) no llegan a 70: la revuelta no pasa sola. Se la fuerza para ver el choque.
        diasSolo(sim, 30);
        expect(t.murmura).toBe(-1);
        m.alzarse(t);
      } else {
        diasSolo(sim, 1);
        expect(t.murmura).toBeGreaterThan(0);
        diasSolo(sim, industriaDe(dif).revueltaAvisoDias);
      }
      const sigue = m.tomadaDe(c);
      const despues = (sigue ? sigue.pop[0] + sigue.pop[1] + sigue.pop[2] : 0) + total(sim, c);
      if (dif === "calmo") expect(despues).toBe(antes);
      else expect(despues).toBeLessThanOrEqual(antes);
      expect([...sim.rngs.keys()]).toContain(CONQUISTA_STREAM);
      expect(sim.cards.some((k) => k.source === "conquista:alzada")).toBe(true);
    }
  }, 120_000);

  it("guardar a mitad y seguir es igual a no guardar (con una ciudad ocupada y su carta)", () => {
    const correr = (cortar: boolean) => {
      let sim = game();
      tomarPorTerminos(sim);
      const t = conquistaOf(sim)!.tomadas[0];
      t.nivel = 0;
      t.apego = 0;
      dias(sim, 3);
      if (cortar) {
        sim = loadSim(saveSim(sim));
        registerSystems(sim, { dificultad: "clasico" });
      }
      dias(sim, 12);
      return sim;
    };
    const a = correr(false);
    const b = correr(true);
    expect(stateHash(b)).toBe(stateHash(a));
    expect(conquistaOf(b)!.forzada).toBe(1);
  }, 120_000);

  it("costo: con 11 ciudades tomadas, la pasada del día queda bajo 0,02 ms por tick de media", () => {
    const sim = game();
    const m = darConquista(sim);
    const w = worldOf(sim)!;
    for (const k of w.world.clans) if (m.tomadas.length < 11) m.caer(k.id, "rendicion");
    expect(m.tomadas.length).toBeGreaterThan(3);
    sim.stock.food += 1_000_000;
    const N = 200;
    const t0 = performance.now();
    diasSolo(sim, N);
    const porTick = (performance.now() - t0) / (N * TICKS_PER_DAY);
    expect(porTick).toBeLessThan(perfLimit(0.02));
  }, 60_000);
});
