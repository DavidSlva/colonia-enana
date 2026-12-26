/**
 * Sequías, parte 3: "La región también se seca" (decisión "Sequías, parte 3" en docs/decisiones.md). Los clanes de
 * cerca pierden la cosecha, piden comida (dar o negar), su gente pide refugio (recibir o rechazar), la comida la cambian
 * cara, no llegan los que venían por gusto, lo hecho queda como confianza o agravio (negar, consultable para la parte 4),
 * todo en el hilo de la sequía, la voz y guardar y seguir.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { worldCase, checkSaveResume } from "../testing/guardado";
import { worldOf } from "../world";
import { exteriorOf } from "../exterior";
import { comercioOf } from "../comercio";
import { lineaRecibimos, lineaDamos } from "../comercio/valor";
import { Cat } from "../../content/comercio";
import { eventsOf } from "../events";
import { TEMPLATES } from "../events/director";
import { Clase } from "../../content/exterior";
import { revisarVoz } from "../testing/voz";
import { VECINOS } from "../../content/sequia";
import type { DificultadId } from "../../content/dificultad";
import { forzarSequia, sequiaOf, terminarSequia } from ".";
import { secarVecino, VECINOS_DIST } from "./vecinos";

const D = TICKS_PER_DAY;

function partida(seed: number, dificultad?: DificultadId) {
  const c = worldCase(seed, 0, []);
  const sim = new Sim(c.sim);
  registerSystems(sim, { ...(c.register ?? {}), ...(dificultad ? { dificultad } : {}) });
  const st = c.newState?.();
  const dias = (n: number, cada?: () => boolean | void) => {
    for (let d = 0; d < n; d++) {
      c.daily?.(sim, st);
      for (let t = 0; t < D; t++) sim.step();
      if (cada?.()) return;
    }
  };
  return { sim, dias };
}

const carta = (sim: Sim, src: string) => sim.cards.find((c) => c.source === src);

/** Partida con sequía, comida de sobra y el clan vecino seco: devuelve el clan. */
function conVecinoSeco(seed: number) {
  const p = partida(seed);
  p.dias(3);
  forzarSequia(p.sim, 1, 1, 40);
  p.sim.stock.food = p.sim.agents.alive * 40;
  const c = secarVecino(p.sim);
  expect(c).toBeGreaterThanOrEqual(0);
  return { ...p, c };
}

describe("Sequías, parte 3: los vecinos pierden la cosecha", () => {
  it("sin sequía ningún clan tiene % de perderla; con sequía, los de cerca sí y los de lejos no", () => {
    const { sim, dias } = partida(3);
    dias(2);
    const s = sequiaOf(sim)!;
    const w = worldOf(sim)!;
    for (const c of w.world.clans) expect(s.vecinos.pct(c.id)).toBe(0);
    forzarSequia(sim, 1, 1, 40);
    const pcts = w.world.clans.filter((c) => !w.gone[c.id]).map((c) => ({ c: c.id, p: s.vecinos.pct(c.id), d: Math.max(Math.abs(c.x - w.x), Math.abs(c.y - w.y)) }));
    expect(pcts.some((x) => x.p > 0)).toBe(true);
    // Los de otra región y más lejos que VECINOS_DIST no la sienten (los de la región de la colonia, sí).
    for (const x of pcts) if (x.p > 0 && x.p < 60) expect(x.d).toBeLessThanOrEqual(VECINOS_DIST);
    // Una estación del mundo exterior con la sequía: alguno pierde la cosecha, con su causa, y queda en el hilo.
    const ex = exteriorOf(sim)!;
    for (let k = 0; k < 6 && !ex.hechos.some((h) => h.cz === "sequia"); k++) ex.estacion();
    const h = ex.hechos.find((x) => x.cz === "sequia")!;
    expect(h).toBeTruthy();
    expect(h.k).toBe(Clase.Hambruna);
    expect(h.cx).toContain("sequía");
    expect(s.vecinos.seco(h.a)).toBe(true);
    const fs = sim.cronica!.facts({ prefijo: "sequia:region", order: "cronologico" });
    expect(fs.length).toBeGreaterThan(0);
    expect(fs[0].hilo).toBe(`sequia:${s.act!.t0}`);
  }, 60_000);
});

describe("Sequías, parte 3: piden comida", () => {
  it("dar comida suma confianza y queda en el hilo de la sequía", () => {
    const { sim, dias, c } = conVecinoSeco(5);
    const w = worldOf(sim)!;
    dias(3, () => !!carta(sim, "exterior:ayuda"));
    const k = carta(sim, "exterior:ayuda")!;
    expect(k.title).toBe(VECINOS.ayudaTitulo(w.world.clans[c].name));
    const rel0 = w.relation[c];
    const f0 = sim.stock.food;
    sim.apply({ type: "choose", card: k.id, option: 1 });
    expect(sim.stock.food).toBeLessThan(f0);
    expect(w.relation[c]).toBeGreaterThan(rel0 + 12);
    const s = sequiaOf(sim)!;
    expect(s.vecinos.trato(c).dimos).toBe(1);
    expect(s.vecinos.negoComida(c)).toBe(false);
    const fs = sim.cronica!.facts({ prefijo: "sequia:dimos" });
    expect(fs.length).toBe(1);
    expect(fs[0].hilo).toBe(`sequia:${s.act!.t0}`);
  }, 60_000);

  it("negar comida es un agravio que se recuerda y queda consultable (parte 4)", () => {
    const { sim, dias, c } = conVecinoSeco(5);
    const w = worldOf(sim)!;
    dias(3, () => !!carta(sim, "exterior:ayuda"));
    const k = carta(sim, "exterior:ayuda")!;
    const rel0 = w.relation[c];
    sim.apply({ type: "choose", card: k.id, option: 0 });
    expect(w.relation[c]).toBeLessThan(rel0);
    const s = sequiaOf(sim)!;
    expect(s.vecinos.negoComida(c)).toBe(true);
    expect(s.vecinos.trato(c).negamos).toBe(1);
    const co = comercioOf(sim)!;
    expect(co.agr[c].some((a) => a.k === "hambre")).toBe(true);
    expect(co.agravioPide(c)!.x).toContain(VECINOS.agravio);
    expect(sim.cronica!.facts({ prefijo: "sequia:negamos" }).length).toBe(1);
  }, 60_000);
});

describe("Sequías, parte 3: piden refugio", () => {
  it("recibir trae a su gente y suma confianza; rechazar la baja", () => {
    for (const recibir of [true, false]) {
      const { sim, dias, c } = conVecinoSeco(5);
      const w = worldOf(sim)!;
      dias(5, () => {
        const a = carta(sim, "exterior:ayuda");
        if (a) sim.apply({ type: "choose", card: a.id, option: 1 });
        return !!carta(sim, "exterior:refugio");
      });
      const k = carta(sim, "exterior:refugio")!;
      expect(k).toBeTruthy();
      expect(k.title).toBe(VECINOS.refugioTitulo(w.world.clans[c].name));
      const vivos = sim.agents.alive;
      const rel0 = w.relation[c];
      sim.apply({ type: "choose", card: k.id, option: recibir ? 0 : 1 });
      const t = sequiaOf(sim)!.vecinos.trato(c);
      if (recibir) {
        expect(sim.agents.alive).toBeGreaterThan(vivos);
        expect(w.relation[c]).toBeGreaterThan(rel0 + 8);
        expect(t.recibimos).toBe(1);
        expect(sim.cronica!.facts({ prefijo: "sequia:recibimos" }).length).toBe(1);
      } else {
        expect(sim.agents.alive).toBe(vivos);
        expect(w.relation[c]).toBeLessThan(rel0);
        expect(t.rechazamos).toBe(1);
        expect(sim.cronica!.facts({ prefijo: "sequia:rechazamos" }).length).toBe(1);
      }
    }
  }, 120_000);
});

describe("Sequías, parte 3: la cambian cara y dejan de venir", () => {
  it("con un clan seco la comida que traen y la que les damos lleva la cláusula de la sequía", () => {
    const { sim, c } = conVecinoSeco(5);
    const co = comercioOf(sim)!;
    const r = co.comidaSeca(c, lineaRecibimos(Cat.Comida, 10, 2, 1), false);
    const base = lineaRecibimos(Cat.Comida, 10, 2, 1);
    expect(r.cl.some((q) => q.k === "sequia")).toBe(true);
    expect(r.v).toBeGreaterThan(base.v);
    const clan = worldOf(sim)!.world.clans[c];
    const d = co.comidaSeca(c, lineaDamos(Cat.Comida, 10, 0, clan.values, 0), true);
    expect(d.cl.some((q) => q.k === "sequia")).toBe(true);
    // Lo de otra categoría no cambia, ni un clan que no está seco.
    expect(co.comidaSeca(c, lineaRecibimos(Cat.Piedra, 10, 2, 1), false).cl.some((q) => q.k === "sequia")).toBe(false);
  }, 60_000);

  it("en los tres modos, mientras dura no salen los que vienen a quedarse por gusto; después no vienen de un clan seco", () => {
    for (const modo of ["calmo", "clasico", "caotico"] as DificultadId[]) {
      const { sim, dias } = partida(6, modo);
      dias(2);
      const ev = eventsOf(sim)!;
      expect(ev.ctx.sinLlegadas()).toBe(false);
      forzarSequia(sim, 1, 1, 40);
      expect(ev.ctx.sinLlegadas()).toBe(true);
      for (const id of ["social_migrantes", "social_forastero"]) expect(ev.director.candidate(TEMPLATES.get(id)!, true)).toBe(false);
      terminarSequia(sim);
      expect(ev.ctx.sinLlegadas()).toBe(false);
    }
    // El origen de las llegadas evita los clanes secos.
    const { sim, c } = conVecinoSeco(5);
    terminarSequia(sim);
    const w = worldOf(sim)!;
    expect(sequiaOf(sim)!.vecinos.seco(c)).toBe(true);
    for (let k = 0; k < 20; k++) {
      const o = w.origin(1);
      if (o) expect(o.clan.id).not.toBe(c);
    }
  }, 120_000);
});

describe("Sequías, parte 3: voz y guardado", () => {
  it("los textos narrados van en pasado y sin cifras", () => {
    for (const f of VECINOS.cronicaSeca) expect(revisarVoz(f("Kardum"), "cronica")).toEqual([]);
    for (const t of [VECINOS.cronicaDar("Kardum"), VECINOS.cronicaNegar("Kardum"), VECINOS.cronicaRecibir("Kardum", true), VECINOS.cronicaRecibir("Kardum", false), VECINOS.cronicaRechazar("Kardum", true), VECINOS.cronicaRechazar("Kardum", false)])
      expect(revisarVoz(t, "cronica")).toEqual([]);
    for (const t of [VECINOS.ayudaTexto("Kardum", 15, 200), VECINOS.refugioTexto(3, "Kardum"), VECINOS.refugioTexto(1, "Kardum")]) expect(revisarVoz(t, "carta")).toEqual([]);
    for (const t of [VECINOS.dado("Kardum"), VECINOS.negado("Kardum"), VECINOS.recibidos("Kardum"), VECINOS.rechazados("Kardum")]) expect(revisarVoz(t, "barra")).toEqual([]);
  });

  it("guardar con el clan seco, su pedido y su gente por llegar da lo mismo que no guardar", () => {
    const c = worldCase(4, 9 * D, [2 * D + 17, 4 * D + 3, 6 * D - 5], 120);
    const r = checkSaveResume({
      ...c,
      setup: (sim) => {
        for (let t = 0; t < 2 * D; t++) sim.step();
        forzarSequia(sim, 1, 1, 30);
        sim.stock.food = sim.agents.alive * 40;
        secarVecino(sim);
      },
    });
    expect(r.diverged).toBeNull();
    expect(exteriorOf(r.reference)!.hechos.some((h) => h.cz === "sequia")).toBe(true);
    expect(exteriorOf(r.reference)!.cartas).toBeGreaterThan(0);
  }, 240_000);
});
