/**
 * Fase 7, tramo 2 (src/core/sociedad): la doctrina que nace de la tradición, la lejanía y el cisma, el lugar del rito
 * como deseo (por las obras) y su orden, el consejo con su carta, lo viejo que se extraña, el rango en el reparto,
 * falsos herederos y lo reclamado, las marcas del mapa con su tarjeta, guardar y seguir, y el costo con 500 adultos.
 * La prueba larga (el cisma que nadie programó en varias semillas) está en sociedad.slow.test.ts.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { registerSystems } from "../systems";
import { People } from "../people/people";
import { SKILLS } from "../people/api";
import { F, V, NUM_FACETS, NUM_VALUES } from "../people/data";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { checkSaveResume } from "../testing/guardado";
import { perfLimit, mejorDe } from "../testing/perf";
import { loreOf, type Lore } from "../lore";
import { erasOf } from "../eras";
import { obrasOf } from "../systems/obras";
import { aguaOf } from "../systems/agua";
import { vistaGanchos } from "../systems/vista-ganchos";
import {
  sociedadOf,
  DOCTRINA_DIA,
  CISMA_DIAS,
  RITO_PIDE,
  RITO_PESA,
  MK_HABLA,
  MK_RITO,
  MK_DISPUTA,
  MK_TURNO,
  type Sociedad,
} from ".";
import { ANIMO, CosaTipo, Causa, RITO } from "../../content/sociedad";

function partida(seed = 3, colonists = 10): { sim: Sim; so: Sociedad; pe: People; lo: Lore } {
  const sim = new Sim({ w: 48, h: 48, d: 3, seed, colonists });
  registerSystems(sim, { events: { director: false } });
  sim.stock.food = 500;
  return { sim, so: sociedadOf(sim)!, pe: sim.people as People, lo: loreOf(sim)! };
}

const dias = (sim: Sim, n: number) => {
  for (let k = 0; k < n * TICKS_PER_DAY; k++) sim.step();
};

const hechos = (sim: Sim, re: RegExp) =>
  sim.cronica!.facts({ kinds: [HechoTipo.Otro], limit: 500 }).filter((h) => re.test(h.text.text));

function matar(sim: Sim, p: number): void {
  const pe = sim.people as People;
  pe.killHook!(pe.agentOf[p], "vejez");
}

const animo = (so: Sociedad, p: number, sim: Sim) => {
  const out: { label: string; value: number }[] = [];
  so.moodOf(p, sim.tick, out);
  return out;
};

/** Todos creen (devoción 80) y veneran al espíritu 0, salvo `otros`, que veneran al 1 (fervientes: devoción 100). */
function fe(lo: Lore, so: Sociedad, otros: number[]): void {
  for (const p of so.adultos()) lo.setDevotion(p, otros.includes(p) ? 100 : 80);
  lo.patron = (p: number) => (otros.includes(p) ? 1 : 0);
}

/** Un cisma listo: cinco que veneran a otro espíritu, la Voz y uno más con la doctrina, y el resto sin fe. */
function cismaListo(seed: number) {
  const g = partida(seed, 12);
  const { sim, so, lo } = g;
  dias(sim, 4);
  const ad = so.adultos();
  fe(lo, so, []);
  dias(sim, DOCTRINA_DIA - 3); // la doctrina: la del espíritu 0, que veneran todos
  const grupo = ad.filter((p) => p !== so.voz).slice(0, 5);
  fe(lo, so, grupo); // cinco pasan a venerar al 1, fervientes
  const fiel = ad.find((p) => p !== so.voz && !grupo.includes(p))!;
  for (const p of ad) if (!grupo.includes(p) && p !== so.voz && p !== fiel) lo.setDevotion(p, 0);
  return { ...g, grupo };
}

describe("fase 7, tramo 2: la doctrina y el cisma", () => {
  it("la doctrina nace del espíritu que más pesa y lo que manda sale de su mito", () => {
    const { sim, so, lo } = partida();
    fe(lo, so, []);
    dias(sim, DOCTRINA_DIA + 1);
    expect(so.credos.length).toBe(1);
    const c = so.credos[0];
    expect(c.e).toBe(0);
    const mito = lo.st.stories.find((s) => s.s === 0 && s.ti === c.fuente)!;
    expect(mito).toBeDefined();
    expect(mito.x).toContain(c.manda);
    expect(hechos(sim, /nació la doctrina/).length).toBe(1);
    const v = so.view().fe.credos[0];
    expect(v.lineas.some((l) => l.startsWith("Manda:"))).toBe(true);
    expect(v.creyentes).toBe(so.adultos().length);
    expect(so.persona(so.adultos()[0]).fe).toMatch(/Cree en/);
  });

  it("tres o más que veneran a otro espíritu y se alejan diez días hacen un cisma, con carta; exigir deja agravio", () => {
    const { sim, so, grupo } = cismaListo(5);
    expect(so.credos.length).toBe(1);
    expect(so.credos[0].e).toBe(0);
    const l = so.lejania(grupo[0]);
    expect(l.v).toBeGreaterThanOrEqual(40);
    expect(l.causas.length).toBeGreaterThan(0);
    expect(so.persona(grupo[0]).lejos).toMatch(/Se aleja/);
    so.ultimoCisma = -TICKS_PER_YEAR; // sin esperar el año de la doctrina nueva
    dias(sim, CISMA_DIAS + 1);
    expect(so.stats.cismas).toBe(1);
    expect(so.credos[1].m).toEqual(grupo.slice().sort((x, y) => x - y));
    expect(grupo).toContain(so.credos[1].profeta);
    expect(hechos(sim, /se apartaron de la doctrina/).length).toBe(1);
    const pd = so.pend.find((p) => p.tipo === "cisma")!;
    expect(pd).toBeDefined();
    const card = sim.cards.find((c) => c.id === pd.card)!;
    expect(card.options.length).toBe(2);
    sim.apply({ type: "choose", card: pd.card, option: 1 });
    expect(so.credos[1].ex).toBe(1);
    expect(so.exigidos.length).toBe(grupo.length);
    expect(so.agravios.some((g) => grupo.includes(g.de) && g.contra === so.voz)).toBe(true);
    expect(so.persona(grupo[0]).fe).toMatch(/Sigue la palabra/);
    dias(sim, 5);
    const b = so.view().bandos.find((x) => x.nombre === `Los de ${so.espNombre(1)}`);
    expect(b).toBeDefined();
    expect(so.respaldo().causas.some((c) => c.label.includes(so.espNombre(1)) && c.value < 0)).toBe(true);
    expect(so.view().fe.credos.length).toBe(2);
  });

  it("si al credo apartado le quedan menos de dos, vuelven a la doctrina", () => {
    const { sim, so, lo, grupo } = cismaListo(5);
    so.ultimoCisma = -TICKS_PER_YEAR;
    dias(sim, CISMA_DIAS + 1);
    expect(so.credos.length).toBe(2);
    for (const p of grupo) lo.setDevotion(p, 0); // dejan de creer
    dias(sim, CISMA_DIAS + 2);
    expect(so.credos.length).toBe(1);
    expect(hechos(sim, /volvieron a la doctrina/).length).toBe(1);
  });
});

describe("fase 7, tramo 2: el lugar del rito (deseo, no orden)", () => {
  it("sin lugar, los creyentes lo piden en Pendientes; un toque lo pone; da ánimo, se ve y se quita", () => {
    const { sim, so, lo } = partida(7, 10);
    fe(lo, so, []);
    dias(sim, DOCTRINA_DIA + RITO_PIDE + 1);
    const ob = obrasOf(sim)!;
    const av = ob.avisos().find((a) => a.texto.includes("lugar para el rito"));
    expect(av).toBeDefined();
    expect(so.view().fe.deseo).toBeDefined();
    // Una casilla libre ofrece "Aquí el rito".
    const m = sim.map;
    let pos = -1;
    for (let i = 0; i < m.w * m.h && pos < 0; i++) if (so.tile(i)?.rito === "poner") pos = i;
    expect(pos).toBeGreaterThanOrEqual(0);
    sim.apply({ type: "sociedad", act: "rito", pos });
    expect(so.ritos.length).toBe(1);
    expect(so.stats.ritos).toBe(1);
    expect(hechos(sim, /alzaron su/).length).toBe(1);
    expect(ob.avisos().some((a) => a.texto.includes("lugar para el rito"))).toBe(false);
    dias(sim, 1);
    const p = so.adultos()[0];
    expect(animo(so, p, sim).some((r) => r.label === ANIMO.reza || r.label === ANIMO.rezaTemplo)).toBe(true);
    const mk = so.nivel(m.zOf(pos));
    let hay = false;
    for (let k = 0; k < mk.length; k += 4) if (mk[k] === MK_RITO && mk[k + 1] === m.xOf(pos) && mk[k + 2] === m.yOf(pos)) hay = true;
    expect(hay).toBe(true);
    expect(so.tile(pos)?.rito).toBe("quitar");
    expect(so.tile(pos)?.titulo).toMatch(/rito|templo/);
    sim.apply({ type: "sociedad", act: "quitar_rito", pos });
    expect(so.ritos.length).toBe(0);
    expect(animo(so, p, sim).some((r) => r.label === ANIMO.ritoQuitado)).toBe(true);
  });

  it("ignorado, el deseo pesa en el ánimo de los creyentes y en el respaldo", () => {
    const { sim, so, lo } = partida(7, 10);
    fe(lo, so, []);
    dias(sim, DOCTRINA_DIA + RITO_PIDE + RITO_PESA + 1);
    const p = so.adultos().find((x) => x !== so.voz)!;
    expect(animo(so, p, sim).some((r) => r.label === ANIMO.ritoNadie)).toBe(true);
    expect(so.respaldo().causas.some((c) => c.value === -3 && /espera/.test(c.label))).toBe(true);
    expect(RITO.boton.length).toBeGreaterThan(0);
  });
});

describe("fase 7, tramo 2: el consejo, lo viejo y el rango", () => {
  it("con la Ronda de los mayores y su círculo, una pelea en la orilla va a la carta del consejo", () => {
    const { sim, so } = partida(13, 3);
    const sab = sim.saber!;
    const was = sab.unlocked.bind(sab);
    sab.unlocked = (k: string) => k === "consejo" || was(k);
    vistaGanchos(sim)!.circulo = () => sim.map.idx(20, 20, 0);
    so.aprieta = () => true;
    for (let d = 0; d < 60 && !so.pend.some((p) => p.tipo === "pelea"); d++) dias(sim, 1);
    expect(so.consejoM.length).toBeGreaterThan(0);
    expect(so.view().consejo).toMatch(/El consejo/);
    const pd = so.pend.find((p) => p.tipo === "pelea")!;
    expect(pd).toBeDefined();
    sim.apply({ type: "choose", card: pd.card, option: 0 });
    expect(so.stats.consejos).toBe(1);
    expect(hechos(sim, /reconcilió/).length).toBe(1);
  });

  it("al pasar de era, los mayores y los de la tradición extrañan lo de antes y forman Los de antes", () => {
    const { sim, so, pe } = partida(15, 12);
    dias(sim, 4);
    const voz = so.voz;
    const tres = so.adultos().filter((p) => p !== voz).slice(0, 4);
    for (const p of tres) pe.value[p * NUM_VALUES + V.tradicion] = 30;
    pe.value[voz * NUM_VALUES + V.tradicion] = 0;
    erasOf(sim)!.st.era = 1;
    dias(sim, 1);
    expect(so.extranan.length).toBeGreaterThanOrEqual(3);
    expect(animo(so, tres[0], sim).some((r) => r.label.startsWith("Extraña"))).toBe(true);
    expect(so.persona(tres[0]).extrana).toMatch(/Extraña/);
    dias(sim, 5);
    expect(so.view().bandos.some((b) => b.nombre === "Los de antes")).toBe(true);
  });

  it("el rango ordena el reparto del alba: la Voz primero, quien codicia antes que el austero", () => {
    const { sim, so, pe } = partida(9, 10);
    dias(sim, 4);
    const ob = obrasOf(sim)!;
    expect(ob.rangoHook).not.toBeNull();
    expect(ob.rangoHook!(so.voz)).toBe(3);
    const otro = so.adultos().find((p) => p !== so.voz)!;
    pe.facet[otro * NUM_FACETS + F.generosidad] = 5;
    expect(ob.rangoHook!(otro)).toBe(1);
    pe.facet[otro * NUM_FACETS + F.generosidad] = 50;
    pe.value[otro * NUM_VALUES + V.riqueza] = -40;
    expect(ob.rangoHook!(otro)).toBe(-1);
  });
});

describe("fase 7, tramo 2: falsos herederos y lo reclamado", () => {
  it("un avaro que no respeta la ley dice que el muerto se lo prometió: la carta no miente", () => {
    const { sim, so, pe } = partida(9, 10);
    dias(sim, 4);
    so.falsoPpm = 1_000_000;
    const ad = so.adultos();
    const solo = ad.find((p) => pe.livingPartner(p) < 0 && pe.childrenOf(p).length === 0 && p !== so.voz);
    if (solo === undefined) return;
    for (const p of ad) pe.facet[p * NUM_FACETS + F.generosidad] = 50;
    const f = ad.find((p) => p !== solo && p !== so.voz && !pe.isKin(p, solo))!;
    pe.facet[f * NUM_FACETS + F.generosidad] = 5;
    pe.value[f * NUM_VALUES + V.ley] = 0;
    so.pieza(904, solo, "la piedra prometida");
    matar(sim, solo);
    dias(sim, 1);
    const pd = so.pend.find((p) => p.tipo === "falso")!;
    expect(pd).toBeDefined();
    if (pd.tipo !== "falso") return;
    expect(pd.f).toBe(f);
    const card = sim.cards.find((c) => c.id === pd.card)!;
    expect(card.text).toMatch(/nadie lo oyó/);
    sim.apply({ type: "choose", card: pd.card, option: 0 }); // sin heredero: la opción 0 es para él
    expect(so.duenoDe(904)).toBe(f);
    expect(so.cosas.find((c) => c.pos === 904)!.c).toBe(Causa.Promesa);
    expect(hechos(sim, /le prometió/).length).toBe(1);
    expect(so.stats.falsos).toBe(1);
  });

  it("lo que es de todos lo pide un avaro, con carta; dárselo lo hace suyo", () => {
    const { sim, so, pe } = partida(11, 10);
    dias(sim, 4);
    const ad = so.adultos();
    for (const p of ad) {
      pe.facet[p * NUM_FACETS + F.generosidad] = 50;
      pe.facet[p * NUM_FACETS + F.ambicion] = 50;
      pe.value[p * NUM_VALUES + V.riqueza] = 0;
    }
    const q = ad.find((p) => p !== so.voz)!;
    pe.facet[q * NUM_FACETS + F.generosidad] = 5;
    so.cosas.push({ id: so.nextCosa++, t: CosaTipo.Objeto, pos: 905, d: -1, c: Causa.Hizo, desde: sim.tick, u: [], n: "el cuenco de todos" });
    so.ultimoPide = -TICKS_PER_YEAR;
    dias(sim, 1);
    const pd = so.pend.find((p) => p.tipo === "pide")!;
    expect(pd).toBeDefined();
    if (pd.tipo !== "pide") return;
    expect(pd.quien).toBe(q);
    sim.apply({ type: "choose", card: pd.card, option: 0 });
    expect(so.duenoDe(905)).toBe(q);
    expect(so.persona(q).suyo.some((s) => s.includes("lo pidió"))).toBe(true);
  });
});

describe("fase 7, tramo 2: en el mapa", () => {
  it("la piedra del habla junto al fuego, lo disputado y los turnos en el pozo, con su tarjeta", () => {
    const { sim, so } = partida(3, 10);
    dias(sim, 5);
    expect(so.voz).toBeGreaterThanOrEqual(0);
    expect(so.habla).toBeGreaterThanOrEqual(0);
    const m = sim.map;
    const z = m.zOf(so.habla);
    const tipos = (mk: Int16Array) => Array.from({ length: mk.length / 4 }, (_, k) => mk[k * 4]);
    expect(tipos(so.nivel(z))).toContain(MK_HABLA);
    expect(so.tile(so.habla)?.titulo).toBe("La piedra del habla");
    expect(so.tile(so.habla)?.texto).toMatch(/Respaldo/);
    // Un pozo hecho y en pleito, con la ronda armada.
    const pozo = m.idx(10, 10, 0);
    aguaOf(sim)!.obras.pozos.push({ pos: pozo, water: m.idx(10, 10, 1), depth: 1, done: 1 });
    const ad = so.adultos();
    so.cosas.push({ id: 999, t: CosaTipo.Pozo, pos: pozo, d: -1, c: Causa.Cavo, desde: -1, u: [] });
    so.pend.push({ tipo: "her", card: -5, cosa: 999, a: ad[0], b: ad[1], ca: "su pareja", cb: "lo trabajaba", muerto: ad[2], voz: false });
    so.ronda.on = true;
    so.ronda.desde = sim.tick;
    const t0 = tipos(so.nivel(0));
    expect(t0).toContain(MK_DISPUTA);
    expect(t0).toContain(MK_TURNO);
    expect(so.tile(pozo)?.titulo).toBe("Se pleitea por esto");
    so.pend = [];
    expect(so.tile(pozo)?.titulo).toBe("Ronda del agua");
    expect(Tile.Open).toBeDefined();
  });
});

describe("fase 7, tramo 2: guardar y seguir, costo", () => {
  it("guardar a mitad y seguir = no guardar, con doctrina, cisma en carta y el lugar del rito", () => {
    // Partida chica sin director (lo que se prueba es la sociedad): la doctrina el día 10, el lugar del rito el 17 y el
    // cisma (con su carta abierta) el 20; se guarda después de cada cosa.
    const r = checkSaveResume({
      sim: { w: 40, h: 40, d: 3, seed: 19, colonists: 10 },
      register: { events: { director: false } },
      ticks: 21 * TICKS_PER_DAY + 200,
      saves: [11 * TICKS_PER_DAY + 900, 17 * TICKS_PER_DAY + 900, 20 * TICKS_PER_DAY + 1000],
      every: 997,
      setup: (sim) => {
        sim.stock.food = 500;
      },
      daily: (sim) => {
        const so = sociedadOf(sim)!;
        const lo = loreOf(sim)!;
        const day = Math.floor(sim.tick / TICKS_PER_DAY);
        const ad = so.adultos();
        // Todos creen y veneran (por su mejor oficio) al espíritu de la piedra; tras la doctrina, cuatro pasan a otro
        // espíritu y son fervientes, y solo la Voz y uno más siguen creyendo en la doctrina.
        const pe = sim.people as People;
        if (day === 2)
          for (const p of ad) {
            pe.skill[p * SKILLS.length] = 20;
            lo.setDevotion(p, 80);
          }
        if (day === 11) {
          const esf = ["piedra", "hongos", "montana", "fuego", "fuego", "muerte", "sueno", "agua"];
          const k2 = esf.findIndex((e) => lo.ownerOf(e as "piedra") !== lo.ownerOf("piedra"));
          const grupo = ad.filter((p) => p !== so.voz).slice(0, 4);
          const fiel = ad.find((q) => q !== so.voz && !grupo.includes(q));
          for (const p of ad) {
            if (grupo.includes(p)) {
              pe.skill[p * SKILLS.length] = 0;
              pe.skill[p * SKILLS.length + k2] = 20;
            }
            lo.setDevotion(p, grupo.includes(p) ? 100 : p === so.voz || p === fiel ? 80 : 0);
          }
          so.ultimoCisma = -TICKS_PER_YEAR;
        }
        if (day === 17) {
          const m = sim.map;
          for (let i = 0; i < m.w * m.h; i++)
            if (so.tile(i)?.rito === "poner") {
              sim.apply({ type: "sociedad", act: "rito", pos: i });
              break;
            }
        }
      },
    });
    expect(r.diverged).toBeNull();
    const so = sociedadOf(r.reference)!;
    expect(so.stats.doctrinas).toBe(1);
    expect(so.stats.cismas).toBe(1);
    expect(so.stats.ritos).toBe(1);
  }, 180_000);

  it("con 500 adultos creyentes, la pasada del día sigue costando poco", () => {
    const sim = new Sim({ w: 128, h: 128, d: 3, seed: 7, colonists: 0 });
    const m = sim.map;
    for (let k = 0; k < 500; k++) {
      const i = m.idx(20 + (k % 25) * 3, 20 + Math.floor(k / 25) * 3, 0);
      m.tiles[i] = Tile.Open;
      sim.spawn(i);
    }
    registerSystems(sim, { events: { director: false } });
    sim.stock.food = 100_000;
    const so = sociedadOf(sim)!;
    so.aprieta = () => true;
    dias(sim, 4);
    const lo = loreOf(sim);
    if (lo) {
      for (const p of so.adultos()) lo.setDevotion(p, 80);
      lo.patron = (p: number) => p % 3;
    }
    dias(sim, DOCTRINA_DIA);
    // Diez pasadas del mismo día; si la máquina cargada las frena, hasta tres tandas y de cada cifra la mejor (COSTO-01).
    // Tope holgado de la mediana en 10 ms: decisión de David (2026-12-25, "Dejemos la velocidad máxima en 10ms"). El estricto (PERF=1) sigue en 2.
    const topes = { mediana: perfLimit(2, 5), peor: perfLimit(8) };
    const r = mejorDe(topes, () => {
      const ts: number[] = [];
      for (let k = 0; k < 10; k++) {
        const t = performance.now();
        so.run();
        ts.push(performance.now() - t);
      }
      ts.sort((a, b) => a - b);
      return { mediana: ts[5], peor: ts[9] };
    });
    console.log(`[perf sociedad t2] 500 N0 creyentes: pasada del día ${r.mediana.toFixed(2)} ms de mediana, ${r.peor.toFixed(2)} ms la peor de 10; ${so.credos.length} credos`);
    expect(so.credos.length).toBe(1);
    expect(r.mediana).toBeLessThan(topes.mediana);
    expect(r.peor).toBeLessThan(topes.peor);
  }, 120_000);
});
