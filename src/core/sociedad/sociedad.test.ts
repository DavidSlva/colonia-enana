/**
 * Fase 7, tramo 1 (src/core/sociedad): la Voz y su respaldo, lo suyo con herencia y pleito, la sucesión, la ronda del
 * agua, los bandos, guardar y seguir, y el costo con 500 adultos. La prueba larga (disputas que nadie programó en
 * varias semillas) está en sociedad.slow.test.ts.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { registerSystems } from "../systems";
import { People } from "../people/people";
import { TICKS_PER_DAY } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { checkSaveResume, strategyCase } from "../testing/guardado";
import { perfLimit, mejorDe } from "../testing/perf";
import { sociedadOf, VOZ_DIA, CUIDA_DIAS, type Sociedad } from ".";
import { PRETENSION } from "../../content/sociedad";

function partida(seed = 3, colonists = 10): { sim: Sim; so: Sociedad; pe: People } {
  const sim = new Sim({ w: 48, h: 48, d: 3, seed, colonists });
  registerSystems(sim, { events: { director: false } });
  sim.stock.food = 500;
  return { sim, so: sociedadOf(sim)!, pe: sim.people as People };
}

const dias = (sim: Sim, n: number) => {
  for (let k = 0; k < n * TICKS_PER_DAY; k++) sim.step();
};

const hechos = (sim: Sim, re: RegExp) =>
  sim.cronica!.facts({ kinds: [HechoTipo.Otro], limit: 500 }).filter((h) => re.test(h.text.text));

/** Mata a una persona como la vejez (kill de systems/needs.ts). */
function matar(sim: Sim, p: number): void {
  const pe = sim.people as People;
  pe.killHook!(pe.agentOf[p], "vejez");
}

describe("fase 7, tramo 1: la Voz", () => {
  it("el corro elige a quién escuchar en el día 3 y el respaldo es la suma de sus causas", () => {
    const { sim, so } = partida();
    dias(sim, VOZ_DIA - 1);
    expect(so.voz).toBe(-1);
    dias(sim, 2);
    expect(so.voz).toBeGreaterThanOrEqual(0);
    expect(hechos(sim, /empezó a hablar por todos/).length).toBe(1);
    const r = so.respaldo();
    const suma = r.causas.reduce((s, c) => s + c.value, 0);
    expect(r.total).toBe(Math.max(0, Math.min(100, suma)));
    for (const c of r.causas) expect(c.label.length).toBeGreaterThan(0);
    const v = so.view();
    expect(v.voz?.id).toBe(so.voz);
    expect(so.persona(so.voz).rol).toBeDefined();
  });

  it("al morir la Voz habla otro, o hay disputa con carta; elegir pone a quien se eligió", () => {
    const { sim, so } = partida(5, 12);
    dias(sim, VOZ_DIA + 1);
    const vieja = so.voz;
    matar(sim, vieja);
    dias(sim, 1);
    const pend = so.pend.find((p) => p.tipo === "suc");
    if (pend && pend.tipo === "suc") {
      expect(so.voz).toBe(-1);
      expect(so.view().sinVoz).toBeDefined();
      sim.apply({ type: "choose", card: pend.card, option: 1 });
      expect(so.voz).toBe(pend.b);
      expect(hechos(sim, /se disputaron la voz/).length).toBe(1);
    } else {
      expect(so.voz).toBeGreaterThanOrEqual(0);
      expect(so.voz).not.toBe(vieja);
      expect(hechos(sim, /pasó a hablar/).length).toBe(1);
    }
  });
});

describe("fase 7, tramo 1: lo suyo, la herencia y el pleito", () => {
  it("una pieza (contrato con la 6g) pasa a la pareja; con quien la trabajaba hay pleito y quien pierde guarda agravio", () => {
    // Una pareja de fundadores (sin la Voz) y un tercero que no es de su sangre: la primera semilla que la tenga.
    let found: ReturnType<typeof partida> | null = null;
    for (let seed = 7; seed < 40 && !found; seed++) {
      const g = partida(seed, 12);
      dias(g.sim, 4);
      if (g.so.adultos().some((p) => g.pe.livingPartner(p) >= 0 && g.pe.livingPartner(p) !== g.so.voz && p !== g.so.voz)) found = g;
    }
    const { sim, so, pe } = found!;
    const adultos = so.adultos();
    const dueno = adultos.find((p) => pe.livingPartner(p) >= 0 && pe.livingPartner(p) !== so.voz && p !== so.voz)!;
    const pareja = pe.livingPartner(dueno);
    const otro = adultos.find((p) => p !== dueno && p !== pareja && p !== so.voz && !pe.isKin(p, dueno))!;
    expect(dueno).toBeDefined();
    so.pieza(901, dueno, "el cuenco de la prueba");
    expect(so.duenoDe(901)).toBe(dueno);
    expect(so.persona(dueno).suyo.some((s) => s.includes("cuenco"))).toBe(true);
    so.cosas.find((c) => c.pos === 901)!.u.push([otro, CUIDA_DIAS + 2]);
    matar(sim, dueno);
    dias(sim, 1);
    const pd = so.pend.find((p) => p.tipo === "her");
    expect(pd).toBeDefined();
    if (!pd || pd.tipo !== "her") return;
    expect(pd.a).toBe(pareja);
    expect(pd.ca).toBe(PRETENSION.pareja);
    expect(pd.b).toBe(otro);
    const card = sim.cards.find((c) => c.id === pd.card)!;
    expect(card.options.length).toBe(3); // los dos y "Que decida la Voz"
    expect(card.cause).toBeTruthy();
    sim.apply({ type: "choose", card: pd.card, option: 1 });
    expect(so.duenoDe(901)).toBe(otro);
    expect(so.agravios.some((g) => g.de === pareja && g.contra === otro)).toBe(true);
    expect(so.persona(pareja).agravios.length).toBeGreaterThan(0);
    expect(hechos(sim, /pleitearon por el cuenco/).length).toBe(1);
    expect(so.stats.pleitos).toBe(1);
  });

  it("sin herederos ni quien la trabaje, la cosa queda de todos", () => {
    const { sim, so, pe } = partida(9, 10);
    dias(sim, 4);
    so.falsoPpm = 0; // sin falso heredero (tramo 2): se prueba la regla sola
    const solo = so.adultos().find((p) => pe.livingPartner(p) < 0 && pe.childrenOf(p).length === 0 && p !== so.voz);
    if (solo === undefined) return; // todos los fundadores llegaron en pareja: nada que probar en esta semilla
    so.pieza(902, solo, "la piedra de prueba");
    matar(sim, solo);
    dias(sim, 1);
    expect(so.duenoDe(902)).toBe(-1);
    expect(hechos(sim, /ahora es de todos/).length).toBe(1);
  });
});

describe("fase 7, tramo 1: la ronda del agua y los bandos", () => {
  it("si el agua aprieta dos días se arma la ronda, con turnos; cinco días holgados la levantan", () => {
    const { sim, so } = partida(11, 12);
    let tight = true;
    so.aprieta = () => tight;
    dias(sim, 3);
    expect(so.ronda.on).toBe(true);
    expect(so.turnoHoy(so.adultos()).length).toBeGreaterThan(0);
    expect(so.view().ronda).toMatch(/ronda del agua/);
    dias(sim, 30);
    // Con 30 días de ronda alguien rompió su turno (2 % por persona y día, más con sed o sin respeto por la ley).
    expect(so.stats.rupturas).toBeGreaterThan(0);
    tight = false;
    dias(sim, 6);
    expect(so.ronda.on).toBe(false);
    expect(hechos(sim, /se levantó la ronda/).length).toBe(1);
  });

  it("sin ronda (pocos adultos) el agua que aprieta trae peleas en la orilla", () => {
    const { sim, so } = partida(13, 3);
    so.aprieta = () => true;
    dias(sim, 40);
    expect(so.ronda.on).toBe(false);
    expect(so.stats.peleas).toBeGreaterThan(0);
  });

  it("tres que comparten un valor y tienen algo contra la Voz forman un bando, que le resta respaldo", () => {
    const { sim, so, pe } = partida(15, 12);
    dias(sim, 4);
    const voz = so.voz;
    const otros = so.adultos().filter((p) => p !== voz).slice(0, 3);
    // Los tres ansían riquezas y no quieren a la Voz.
    for (const p of otros) {
      pe.value[p * 10 + 6] = 40;
      pe.adjustOpinion(p, voz, -60);
    }
    pe.value[voz * 10 + 6] = 0;
    dias(sim, 5);
    const b = so.view().bandos.find((x) => x.nombre === "Los del puño cerrado");
    expect(b).toBeDefined();
    expect(b!.miembros.length).toBeGreaterThanOrEqual(3);
    expect(so.respaldo().causas.some((c) => c.label.includes("Los del puño cerrado") && c.value < 0)).toBe(true);
    expect(so.persona(otros[0]).bando).toMatch(/puño cerrado/);
    expect(hechos(sim, /Nacen Los del puño cerrado/).length).toBe(1);
  });
});

describe("fase 7, tramo 1: guardar y seguir, costo", () => {
  it("guardar a mitad y seguir = no guardar, con un pleito y la ronda en curso", () => {
    const base = strategyCase(17, 9 * TICKS_PER_DAY, [4 * TICKS_PER_DAY + 800, 5 * TICKS_PER_DAY + 900, 6 * TICKS_PER_DAY + 1000], 97);
    const daily = base.daily!;
    const r = checkSaveResume({
      ...base,
      daily: (sim, s) => {
        daily(sim, s);
        const so = sociedadOf(sim)!;
        so.aprieta = () => true; // la ronda: se reinstala en cada partida cargada (es un gancho de prueba)
        const day = Math.floor(sim.tick / TICKS_PER_DAY);
        const pe = sim.people as People;
        if (day === 4) {
          const ad = so.adultos();
          const d = ad.find((p) => pe.livingPartner(p) >= 0 && p !== so.voz)!;
          so.pieza(903, d, "la vasija de prueba");
          const w = ad.find((p) => p !== d && p !== pe.livingPartner(d) && !pe.isKin(p, d))!;
          so.cosas.find((c) => c.pos === 903)!.u.push([w, CUIDA_DIAS + 1]);
        }
        if (day === 5) {
          const c = so.cosas.find((k) => k.pos === 903);
          if (c && c.d >= 0) matar(sim, c.d);
        }
      },
    });
    expect(r.diverged).toBeNull();
    const so = sociedadOf(r.reference)!;
    expect(so.stats.pleitos).toBe(1);
    expect(so.ronda.on).toBe(true);
  }, 120_000);

  it("con 500 adultos, la pasada del día cuesta poco", () => {
    const sim = new Sim({ w: 128, h: 128, d: 3, seed: 7, colonists: 0 });
    const m = sim.map;
    for (let k = 0; k < 500; k++) {
      const i = m.idx(20 + (k % 25) * 3, 20 + Math.floor(k / 25) * 3, 0);
      m.tiles[i] = Tile.Open;
      sim.spawn(i);
    }
    registerSystems(sim, { events: false });
    sim.stock.food = 100_000;
    const so = sociedadOf(sim)!;
    so.aprieta = () => true;
    dias(sim, 4);
    // Tramo 2: la mediana contra la meta y la peor contra el tope del cimiento 7 (la peor sola salta con la carga y el GC).
    // Si la máquina cargada frena la tanda, hasta tres tandas y de cada cifra la mejor (COSTO-01).
    const topes = { mediana: perfLimit(2), peor: perfLimit(8) };
    const r = mejorDe(topes, () => {
      const ts: number[] = [];
      for (let k = 0; k < 10; k++) {
        const t = performance.now();
        so.run();
        ts.push(performance.now() - t);
      }
      ts.sort((x, y) => x - y);
      return { mediana: ts[5], peor: ts[9] };
    });
    console.log(`[perf sociedad] 500 N0: pasada del día ${r.mediana.toFixed(2)} ms de mediana, ${r.peor.toFixed(2)} ms la peor de 10; Voz ${so.voz}, ${so.bandos.length} bandos`);
    expect(so.voz).toBeGreaterThanOrEqual(0);
    expect(r.mediana).toBeLessThan(topes.mediana);
    expect(r.peor).toBeLessThan(topes.peor);
  }, 120_000);
});
