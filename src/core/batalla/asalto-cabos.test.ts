/**
 * Asalto a cabos (2026-12-27): lo que la parte 5 de la guerra dejó suelto. Al ceder, se trae botín de su despensa y su
 * taller (por su era) y sus caídos quedan como cautivos con la defensa (vuelven con la paz, a su clan); los nuestros
 * que tenían allá vuelven con la marcha; si perdemos, los nuestros caídos que no se pudieron cargar quedan cautivos allá
 * (los ve `nuestrosEn`; en Calmo vuelven todos); a nadie se mata por rendirse y nada se quema. El asalto se define más a
 * menudo (la presión en su plaza y el cansancio lejos de casa), y la muralla sigue valiendo. Guardar y seguir es igual.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { Activity } from "../agents";
import { generateWorld, suggestSites, siteAt, worldOf } from "../world";
import { erasOf } from "../eras";
import { campanaOf, type MarchaP } from "../campana";
import { vecinosOf } from "../vecinos";
import { guerraOf } from "../guerra";
import { defensaOf } from "../defensa";
import { nuestrosEn, NuestroK } from "../vecinos/nuestros";
import { People } from "../people";
import type { BandoId } from "../guerra/api";
import type { DificultadId } from "../../content/dificultad";
import { ASALTO_BOTIN } from "../../content/asalto";

function game(seed: number, dificultad: DificultadId): Sim {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 75, site: siteAt(world, s.x, s.y) });
  registerSystems(sim, { dificultad });
  erasOf(sim)!.st.era = 1;
  sim.stock.food = 4000;
  return sim;
}

function cercano(sim: Sim): number {
  const w = worldOf(sim)!;
  return w.world.clans.filter((c) => !w.gone[c.id] && w.distance(c) >= 1).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id)[0].id;
}

/** En guerra con el clan, con el enlace de 9a para los nuestros que tienen allá (sus prendas nuestras) y su vuelta. */
function enGuerra(sim: Sim, clan: number): void {
  const g = guerraOf(sim)!;
  campanaOf(sim)!.enlace = {
    guerraCon: (b: BandoId) => (b.k === "clan" && b.clan === clan ? 7 : -1),
    cautivos: () => g.prendas.filter((p) => p.nuestra && p.c === clan).map((p) => p.persona),
    liberados: (_g, ps) => {
      for (const p of g.prendas) if (p.nuestra && ps.includes(p.persona)) p.hasta = Math.min(p.hasta, sim.tick);
    },
  };
}

function marchar(sim: Sim, clan: number, muralla = false): MarchaP {
  if (muralla) {
    const f = vecinosOf(sim)!.ficha(clan)!;
    f.m = [0, 14];
    f.e = 2;
  }
  sim.apply({ type: "campana", act: "marchar", clan, objetivo: "cobrar" });
  const card = sim.cards.find((c) => c.source === "campana:marchar");
  if (!card) throw new Error(`sin carta: ${sim.log[0] ?? ""}`);
  sim.apply({ type: "choose", card: card.id, option: 1 });
  return campanaOf(sim)!.marchas[0];
}

/** Corre hasta que termina el asalto y devuelve cómo terminó (lo que dice la barra al final). */
function asalto(sim: Sim, m: MarchaP): string {
  for (let i = 0; i < (m.dias + 1) * TICKS_PER_DAY && !m.as; i++) sim.step();
  expect(m.as).toBeTruthy();
  for (let i = 0; i < 2 * TICKS_PER_DAY && m.as; i++) sim.step();
  expect(m.as).toBeFalsy();
  return m.ch?.[0] === 1 ? "ganamos" : m.ch?.[0] === 2 ? "perdimos" : "parejo";
}

const hastaVolver = (sim: Sim, m: MarchaP) => {
  const ca = campanaOf(sim)!;
  for (let i = 0; i < (m.dias + 2) * TICKS_PER_DAY && ca.marchas.includes(m); i++) sim.step();
  expect(ca.marchas.includes(m)).toBe(false);
};

describe("asalto a cabos: botín, cautivos y menos parejo", () => {
  it("si se rinden: botín de su despensa, sus caídos cautivos con la defensa (vuelven con la paz a su clan) y los nuestros de allá vuelven", () => {
    const sim = game(2, "clasico");
    const c = cercano(sim);
    enGuerra(sim, c);
    const g = guerraOf(sim)!;
    // Una guerra abierta de verdad con ellos (mientras dura, los cautivos se quedan con la defensa).
    if (!g.guerraCon(c)) g.abrir(c, { k: "agravio", frase: "Por la prueba", t: sim.tick, peso: 40 }, "cobrar", true, true);
    // Uno de los nuestros vive allá en prenda de paz.
    const ag = sim.agents;
    let a = ag.count - 1;
    while (a > 0 && ag.activity[a] === Activity.Dead) a--;
    const prenda = ag.nameId[a];
    ag.remove(a);
    g.prendas.push({ persona: prenda, c, hasta: sim.tick + 5 * TICKS_PER_YEAR, nuestra: true, desde: sim.tick });
    const w = worldOf(sim)!;
    const m = marchar(sim, c);
    expect(asalto(sim, m)).toBe("ganamos");
    // Lo que se trae: comida y piedra de su despensa, cargado por los que vuelven.
    expect((m.botin.comida ?? 0) + m.botin.piedra).toBeGreaterThan(0);
    expect(m.botin.comida! + m.botin.piedra + m.botin.mineral).toBeLessThanOrEqual(m.gente.length * ASALTO_BOTIN.carga);
    expect(m.cv).toBeGreaterThan(0);
    expect(m.cv).toBeLessThanOrEqual(ASALTO_BOTIN.cautivosRinden);
    expect(m.liberados).toContain(prenda);
    // Nadie de ellos murió por rendirse: las muertes son de golpes de muerte antes de rendirse (Clásico: con aviso).
    const def = defensaOf(sim)!;
    const antes = def.cautivos.length;
    hastaVolver(sim, m);
    // La carta de la vuelta dice lo que trajeron (la piedra entra al almacén; la gastan al día siguiente).
    const vuelta = sim.cards.find((k) => k.source === "campana:vuelta");
    expect(vuelta?.text ?? sim.log.join(" ")).toContain(`${m.botin.piedra} de piedra`);
    expect(def.cautivos.length - antes).toBe(m.cv);
    // Al día siguiente vuelve el de la prenda.
    for (let i = 0; i < 2 * TICKS_PER_DAY; i++) sim.step();
    expect((sim.people as People).agentOf[prenda]).toBeGreaterThanOrEqual(0);
    // Con la paz, los cautivos vuelven a su clan.
    const ad = w.pop[c * 3 + 1];
    expect(def.liberarCautivos({ k: "clan", clan: c })).toBe(m.cv);
    expect(w.pop[c * 3 + 1]).toBe(ad + m.cv!);
  });

  it("si se rinden con los nuestros en su plaza, la ciudad está tomada: más botín, más cautivos y un joven suyo en prenda", () => {
    const sim = game(4, "clasico");
    const c = cercano(sim);
    enGuerra(sim, c);
    const g = guerraOf(sim)!;
    if (!g.guerraCon(c)) g.abrir(c, { k: "agravio", frase: "Por la prueba", t: sim.tick, peso: 40 }, "cobrar", true, true);
    const m = marchar(sim, c);
    expect(asalto(sim, m)).toBe("ganamos");
    // Tomada (no solo rendida): la prenda de la plaza y el cupo de cautivos de la tomada.
    expect(m.pr).toBe(1);
    expect(m.cv).toBeGreaterThan(ASALTO_BOTIN.cautivosRinden);
    expect(m.cv).toBeLessThanOrEqual(ASALTO_BOTIN.cautivosTomada);
    expect(m.botin.comida! + m.botin.piedra + m.botin.mineral).toBeLessThanOrEqual(m.gente.length * ASALTO_BOTIN.carga);
    const suyas = () => g.prendas.filter((p) => !p.nuestra && p.c === c).length;
    const antes = suyas();
    hastaVolver(sim, m);
    expect(suyas()).toBe(antes + 1);
  });

  it("si perdemos (Clásico): los nuestros caídos que no se cargaron quedan cautivos allá y nuestrosEn los muestra; en Calmo vuelven todos", () => {
    const sim = game(3, "clasico");
    const c = cercano(sim);
    enGuerra(sim, c);
    const m = marchar(sim, c);
    const iban = m.gente.slice();
    expect(asalto(sim, m)).toBe("perdimos");
    const quedan = guerraOf(sim)!.prendas.filter((p) => p.k && p.c === c);
    expect(quedan.length).toBeGreaterThan(0);
    expect(quedan.length).toBeLessThanOrEqual(ASALTO_BOTIN.quedanAtras.clasico);
    for (const q of quedan) {
      expect(iban).toContain(q.persona);
      expect(m.gente).not.toContain(q.persona);
    }
    const allá = nuestrosEn(sim, c, worldOf(sim)!.world.seed).filter((n) => n.k === NuestroK.Cautivo);
    expect(allá.map((n) => n.p).sort()).toEqual(quedan.map((q) => q.persona).sort());
    hastaVolver(sim, m);
    for (const q of quedan) expect((sim.people as People).agentOf[q.persona]).toBe(-1);
    // Una marcha que libera los traería: el enlace ya los cuenta como nuestros allá.
    expect(campanaOf(sim)!.enlace!.cautivos!(7)).toEqual(expect.arrayContaining(quedan.map((q) => q.persona)));

    const calmo = game(3, "calmo");
    const c2 = cercano(calmo);
    enGuerra(calmo, c2);
    const m2 = marchar(calmo, c2);
    expect(asalto(calmo, m2)).toBe("perdimos");
    expect(guerraOf(calmo)!.prendas.some((p) => p.k)).toBe(false);
  });

  it("guardar con cautivos y botín en camino y seguir da lo mismo que no guardar; la prenda cautiva se guarda y carga", () => {
    const run = (cortar: boolean) => {
      const sim = game(3, "clasico");
      const c = cercano(sim);
      enGuerra(sim, c);
      const m = marchar(sim, c);
      asalto(sim, m);
      let s = sim;
      if (cortar) {
        s = loadSim(saveSim(sim));
        registerSystems(s, { dificultad: "clasico" });
        enGuerra(s, c);
        expect(guerraOf(s)!.prendas.filter((p) => p.k).length).toBe(guerraOf(sim)!.prendas.filter((p) => p.k).length);
      }
      for (let i = 0; i < 6 * TICKS_PER_DAY; i++) s.step();
      return stateHash(s);
    };
    expect(run(true)).toBe(run(false));
  });

  it("menos parejo, y la muralla sigue valiendo: con fuerzas parejas se gana menos contra la muralla", () => {
    const fines = (muralla: boolean) => {
      const out: string[] = [];
      for (let seed = 1; seed <= 12; seed++) {
        const sim = game(seed, "clasico");
        const c = cercano(sim);
        enGuerra(sim, c);
        out.push(asalto(sim, marchar(sim, c, muralla)));
      }
      return out;
    };
    const abierta = fines(false), muralla = fines(true);
    const n = (xs: string[], k: string) => xs.filter((x) => x === k).length;
    // Medido (12 semillas, Clásico): abierta 1 parejo (antes 5), muralla 4 (antes 8); con margen de uno.
    expect(n(abierta, "parejo")).toBeLessThanOrEqual(2);
    expect(n(muralla, "parejo")).toBeLessThanOrEqual(5);
    expect(n(muralla, "ganamos")).toBeLessThan(n(abierta, "ganamos"));
  }, 120_000);
});
