/**
 * Fase 7, tramo 3 (src/core/sociedad/leyes.ts): leyes que nacen de un problema con su carta de tres toques, efecto
 * medido, quién la rompe y su castigo, la disputa por quitarla, las clases por lo que cada uno tiene en la mano, el
 * gobierno por era y por ciudad (con la causa del apego), la piedra de las leyes, guardar y seguir y el costo.
 * La prueba larga (una ley y una disputa que nadie programó en varias semillas) está en leyes.slow.test.ts.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { registerSystems } from "../systems";
import { People } from "../people/people";
import { F, V, NUM_FACETS, NUM_VALUES } from "../people/data";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { checkSaveResume, strategyCase } from "../testing/guardado";
import { perfLimit } from "../testing/perf";
import { erasOf } from "../eras";
import { elaboracionOf } from "../elaboracion";
import { sociedadOf, MK_LEYES, CUIDA_DIAS, type Sociedad } from ".";
import { leyesOf, type Leyes } from "./leyes";
import { causasApego, leyesDistintas, metaApego } from "../ciudades/apego";
import { LEYES, LEY } from "../../content/leyes";
import { Forma, Grado, MAT_PIEDRA } from "../../content/formas";

function partida(seed = 3, colonists = 10): { sim: Sim; so: Sociedad; le: Leyes; pe: People } {
  const sim = new Sim({ w: 48, h: 48, d: 3, seed, colonists });
  registerSystems(sim, { events: { director: false }, cava: false }); // sin las salas solas: los índices de piezas que se miden
  sim.stock.food = 500;
  return { sim, so: sociedadOf(sim)!, le: leyesOf(sim)!, pe: sim.people as People };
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

/** Valores neutros para todos (nadie aprueba ni rechaza nada), y la Voz que respeta la ley. */
function neutros(so: Sociedad, pe: People): void {
  for (const p of so.adultos()) for (let v = 0; v < NUM_VALUES; v++) pe.value[p * NUM_VALUES + v] = 0;
  if (so.voz >= 0) pe.value[so.voz * NUM_VALUES + V.ley] = 40;
}

/** La ley de la ronda pedida y elegida (forma `v`). */
function conLeyRonda(sim: Sim, so: Sociedad, le: Leyes, v = 0): void {
  le.rupT = [sim.tick, sim.tick];
  le.ultimaProp = -TICKS_PER_YEAR;
  dias(sim, 1);
  const pd = le.pend.find((p) => p.tipo === "ley" && p.id === "ronda")!;
  expect(pd).toBeDefined();
  sim.apply({ type: "choose", card: pd.card, option: v });
  expect(le.ley("ronda")?.v).toBe(v);
  void so;
}

describe("fase 7, tramo 3: una ley nace de un problema", () => {
  it("la ronda rota dos veces en un mes: quien gobierna pide la ley con su causa, en una carta de tres toques", () => {
    const { sim, so, le, pe } = partida(3, 10);
    dias(sim, 4);
    neutros(so, pe);
    expect(so.voz).toBeGreaterThanOrEqual(0);
    expect(le.view().vacio).toBeTruthy();
    le.rupT = [sim.tick - 100, sim.tick - 50];
    dias(sim, 1);
    const pd = le.pend.find((p) => p.tipo === "ley")!;
    expect(pd.id).toBe("ronda");
    const card = sim.cards.find((c) => c.id === pd.card)!;
    expect(card.options).toEqual([LEYES.ronda.variantes[0].opcion, LEYES.ronda.variantes[1].opcion, LEY.sinLey]);
    expect(card.text).toMatch(/rompieron la ronda del agua 2 veces/);
    expect(card.text).toMatch(/Si no eliges/);
    expect(le.view().espera).toMatch(/Una ley para la ronda/);
    sim.apply({ type: "choose", card: pd.card, option: 0 });
    const l = le.ley("ronda")!;
    expect(l.causa).toMatch(/rompieron la ronda/);
    expect(le.rondaDiv()).toBe(3);
    expect(hechos(sim, /Nació la ley de la ronda/).length).toBe(1);
    const v = so.view().leyes!;
    expect(v.lista[0].nombre).toBe("La ley de la ronda");
    expect(v.lista[0].desde).toMatch(/porque rompieron la ronda/);
    expect(v.lista[0].efecto).toMatch(/Turnos rotos antes de la ley/);
    expect(le.stats.leyes).toBe(1);
  });

  it("'Sin ley por ahora' no la pone, y no se vuelve a pedir en un año", () => {
    const { sim, so, le, pe } = partida(3, 10);
    dias(sim, 4);
    neutros(so, pe);
    le.rupT = [sim.tick, sim.tick];
    dias(sim, 1);
    const pd = le.pend.find((p) => p.tipo === "ley")!;
    sim.apply({ type: "choose", card: pd.card, option: 2 });
    expect(le.leyes.length).toBe(0);
    expect(le.stats.rechazadas).toBe(1);
    le.rupT = [sim.tick, sim.tick];
    le.ultimaProp = -TICKS_PER_YEAR;
    dias(sim, 1);
    expect(le.pend.some((p) => p.tipo === "ley" && p.id === "ronda")).toBe(false);
  });

  it("la opción sola es la que más aprueba quien decide", () => {
    const { sim, so, le, pe } = partida(3, 10);
    dias(sim, 4);
    neutros(so, pe);
    pe.value[so.voz * NUM_VALUES + V.ley] = 0;
    pe.value[so.voz * NUM_VALUES + V.paz] = 40; // le gusta la forma blanda
    le.rupT = [sim.tick, sim.tick];
    dias(sim, 1);
    const pd = le.pend.find((p) => p.tipo === "ley")!;
    expect(pd.auto).toBe(1);
    sim.cards = sim.cards.filter((c) => c.id !== pd.card); // se cae sin respuesta: la opción sola
    dias(sim, 1);
    expect(le.ley("ronda")?.v).toBe(1);
  });
});

describe("fase 7, tramo 3: quién la rompe y qué pasa", () => {
  it("quien rompe la ronda con ley pierde su turno y lo juzga la Voz (agravio contra ella)", () => {
    const { sim, so, le, pe } = partida(3, 10);
    dias(sim, 4);
    neutros(so, pe);
    conLeyRonda(sim, so, le, 0);
    const p = so.adultos().find((q) => q !== so.voz)!;
    le.rompioRonda(p, so.voz);
    const l = le.ley("ronda")!;
    expect(l.r).toBe(1);
    expect(l.c).toBe(1);
    const out: { label: string; value: number }[] = [];
    so.moodOf(p, sim.tick, out);
    expect(out.some((r) => r.label === LEY.sinTurno)).toBe(true);
    expect(out.some((r) => r.label === LEY.castigado)).toBe(true);
    expect(so.agravios.some((g) => g.de === p && g.contra === so.voz)).toBe(true);
    expect(hechos(sim, /rompió la ley de la ronda; lo juzgó/).length).toBe(1);
    expect(so.respaldo().causas.some((c) => c.label === LEY.seCumplen)).toBe(true);
    expect(le.view().lista[0].rotas).toMatch(/Rota 1 vez; 1 con castigo/);
    expect(so.persona(p).leyes?.some((x) => x.startsWith("Rompió la ley de la ronda"))).toBe(true);
  });

  it("sin nadie que juzgue, tres rupturas seguidas y la ley se olvida", () => {
    const { sim, so, le, pe } = partida(3, 10);
    dias(sim, 4);
    neutros(so, pe);
    conLeyRonda(sim, so, le, 1);
    so.voz = -1;
    const p = so.adultos()[0];
    for (let k = 0; k < 3; k++) le.rompioRonda(p, -1);
    expect(le.ley("ronda")).toBeUndefined();
    expect(le.stats.olvidadas).toBe(1);
    expect(hechos(sim, /se olvidó/).length).toBe(1);
  });

  it("con ley de herencias (a quien lo trabaja) no hay pleito: decide la ley, y el falso heredero queda en evidencia", () => {
    let found: ReturnType<typeof partida> | null = null;
    for (let seed = 7; seed < 40 && !found; seed++) {
      const g = partida(seed, 12);
      dias(g.sim, 4);
      if (g.so.adultos().some((p) => g.pe.livingPartner(p) >= 0 && g.pe.livingPartner(p) !== g.so.voz && p !== g.so.voz)) found = g;
    }
    const { sim, so, le, pe } = found!;
    neutros(so, pe);
    so.falsoPpm = 0;
    le.pleitoUlt = { t: sim.tick, a: "Ana", b: "Bo", cosa: "el bancal" };
    dias(sim, 1);
    const pd = le.pend.find((p) => p.tipo === "ley")!;
    expect(pd.id).toBe("herencia");
    expect(sim.cards.find((c) => c.id === pd.card)!.text).toMatch(/Ana y Bo pleitearon por el bancal/);
    sim.apply({ type: "choose", card: pd.card, option: 1 });
    expect(le.herencia()).toBe(2);
    const ad = so.adultos();
    const dueno = ad.find((p) => pe.livingPartner(p) >= 0 && pe.livingPartner(p) !== so.voz && p !== so.voz)!;
    const otro = ad.find((p) => p !== dueno && p !== pe.livingPartner(dueno) && p !== so.voz && !pe.isKin(p, dueno))!;
    so.pieza(951, dueno, "el cuenco de la ley");
    so.cosas.find((c) => c.pos === 951)!.u.push([otro, CUIDA_DIAS + 2]);
    const pleitos = so.stats.pleitos;
    matar(sim, dueno);
    dias(sim, 1);
    expect(so.stats.pleitos).toBe(pleitos);
    expect(so.duenoDe(951)).toBe(otro);
    expect(le.ley("herencia")!.fx).toBe(1);
    expect(hechos(sim, /Por la ley, .* se quedó con el cuenco de la ley/).length).toBe(1);
    expect(le.view().lista[0].efecto).toMatch(/Pleitos que la ley evitó: 1/);
    // El falso heredero: la ley lo descarta y lo juzga.
    const f = so.adultos().find((p) => p !== so.voz)!;
    expect(le.falso(f, "algo")).toBe(true);
    expect(le.ley("herencia")!.r).toBe(1);
  });
});

describe("fase 7, tramo 3: la disputa por una ley", () => {
  it("tres que la rechazan piden quitarla; quitarla la saca y queda en la crónica", () => {
    const { sim, so, le, pe } = partida(3, 12);
    dias(sim, 4);
    neutros(so, pe);
    conLeyRonda(sim, so, le, 0);
    const contra = so.adultos().filter((p) => p !== so.voz).slice(0, 4);
    for (const p of contra) pe.value[p * NUM_VALUES + V.ley] = -40; // desprecian las normas (y nadie la aprueba)
    expect(le.aprob(contra[0], "ronda", 0)).toBe(-1);
    const out: { label: string; value: number }[] = [];
    le.moodOf(contra[0], sim.tick, out);
    expect(out.some((r) => r.label === LEY.injusta("la ley de la ronda"))).toBe(true);
    le.ley("ronda")!.desde -= TICKS_PER_SEASON;
    dias(sim, 1);
    const pd = le.pend.find((p) => p.tipo === "quitar")!;
    expect(pd).toBeDefined();
    const card = sim.cards.find((c) => c.id === pd.card)!;
    expect(card.title).toBe("Piden quitar la ley de la ronda");
    expect(card.text).toMatch(/desprecia las normas/);
    expect(pd.auto).toBe(0); // la Voz respeta la ley: la mantiene
    expect(le.stats.disputas).toBe(1);
    sim.apply({ type: "choose", card: pd.card, option: 1 });
    expect(le.ley("ronda")).toBeUndefined();
    expect(hechos(sim, /Se quitó la ley de la ronda/).length).toBe(1);
  });

  it("quienes la rompieron este año también la rechazan; mantenida, no se vuelve a discutir en años", () => {
    const { sim, so, le, pe } = partida(3, 12);
    dias(sim, 4);
    neutros(so, pe);
    conLeyRonda(sim, so, le, 0);
    const rotos = so.adultos().filter((p) => p !== so.voz).slice(0, 4);
    for (const p of rotos) le.rotos.push([p, "ronda", sim.tick]);
    le.ley("ronda")!.desde -= TICKS_PER_SEASON;
    dias(sim, 1);
    const pd = le.pend.find((p) => p.tipo === "quitar")!;
    expect(pd.contra.length).toBe(4);
    expect(sim.cards.find((c) => c.id === pd.card)!.text).toMatch(new RegExp(LEY.porqueRota));
    sim.apply({ type: "choose", card: pd.card, option: 0 }); // mantenerla
    expect(le.ley("ronda")).toBeDefined();
    // Un año y medio después siguen en contra (rompieron de nuevo), pero la ley no se discute antes de DISPUTA_ESPERA años.
    for (const p of rotos) le.rotos.push([p, "ronda", sim.tick]);
    le.ley("ronda")!.disp -= TICKS_PER_SEASON * 6;
    dias(sim, 1);
    expect(le.pend.some((p) => p.tipo === "quitar")).toBe(false);
    expect(le.stats.disputas).toBe(1);
  });

  it("un bando que comparte un valor aprueba o rechaza la ley en el respaldo", () => {
    const { sim, so, le, pe } = partida(3, 12);
    dias(sim, 4);
    neutros(so, pe);
    conLeyRonda(sim, so, le, 0);
    const m = so.adultos().filter((p) => p !== so.voz).slice(0, 3);
    so.bandos.push({ k: `v${V.ley}-`, m, desde: sim.tick, flojo: -1 });
    const c = so.respaldo().causas.find((x) => x.label === LEY.rechazan(so.bandoNombre(so.bandos[so.bandos.length - 1]), "la ley de la ronda"));
    expect(c?.value).toBe(-3);
  });
});

describe("fase 7, tramo 3: clases", () => {
  it("quien tiene lo fino elige antes en el reparto; los de a mano que codician lo envidian y piden una ley", () => {
    const { sim, so, le, pe } = partida(5, 10);
    dias(sim, 4);
    neutros(so, pe);
    const el = elaboracionOf(sim)!;
    const ad = so.adultos();
    for (const p of ad) {
      el.perder(pe.agentOf[p]);
      pe.facet[p * NUM_FACETS + F.vanidad] = 50;
      pe.facet[p * NUM_FACETS + F.ambicion] = 50;
      pe.facet[p * NUM_FACETS + F.generosidad] = 50;
    }
    const rico = ad.find((p) => p !== so.voz && !so.consejoM.includes(p))!;
    el.dar(pe.agentOf[rico], Forma.Pico, MAT_PIEDRA, Grado.Fino);
    const env = ad.filter((p) => p !== rico).slice(0, 3);
    for (const p of env) pe.facet[p * NUM_FACETS + F.vanidad] = 90;
    const cl = le.clases();
    expect(cl.de.get(rico)?.c).toBe(2);
    expect(cl.de.get(env[0])?.c).toBe(0);
    expect(cl.envidiosos.length).toBe(3);
    expect(so.rango(rico)).toBe(1);
    expect(so.persona(rico).clase).toMatch(/Tiene lo fino: pico de piedra/);
    sim.step();
    expect(le.clases().fino).toContain(rico);
    le.ultimaProp = -TICKS_PER_YEAR;
    dias(sim, 1);
    const out: { label: string; value: number }[] = [];
    so.moodOf(env[0], sim.tick, out);
    expect(out.some((r) => r.label.startsWith("Trabaja a mano"))).toBe(true);
    const pd = le.pend.find((p) => p.tipo === "ley")!;
    expect(pd?.id).toBe("fino");
    sim.apply({ type: "choose", card: pd.card, option: 0 }); // lo fino es de todos
    expect(so.rango(rico)).not.toBe(1);
    expect(le.bandoMano(so.adultos())).toBeNull();
    expect(so.view().leyes!.clases[0].nombre).toBe("Los de lo fino");
  });
});

describe("arreglos f7: las clases leen el dueño por el id de la pieza", () => {
  it("la pieza fina con nombre de otro no da clase a quien la lleva; un id de sociedad igual al índice no la quita", () => {
    const { sim, so, le, pe } = partida(5, 10);
    dias(sim, 4);
    neutros(so, pe);
    const el = elaboracionOf(sim)!;
    const ad = so.adultos();
    for (const p of ad) el.perder(pe.agentOf[p]);
    const [lleva, dueno, otro] = ad.filter((p) => p !== so.voz);
    // Pieza fina con nombre cuyo dueño es otro: quien la lleva no es "de lo fino".
    const k = el.dar(pe.agentOf[lleva], Forma.Pico, MAT_PIEDRA, Grado.Fino);
    el.nombrar(k, "maestro", dueno);
    expect(el.nid[k]).toBeGreaterThan(0);
    expect(el.nid[k]).not.toBe(k);
    expect(so.duenoDe(el.nid[k])).toBe(dueno);
    sim.step();
    expect(le.clases().de.get(lleva)?.c).toBe(0);
    // Pieza fina sin nombre, y en la sociedad una cosa de otro con el mismo número que su índice: sigue siendo suya.
    const k2 = el.dar(pe.agentOf[otro], Forma.Pico, MAT_PIEDRA, Grado.Fino);
    expect(el.nid[k2]).toBe(0);
    so.pieza(k2, dueno, "una pieza ajena");
    sim.step();
    expect(le.clases().de.get(otro)?.c).toBe(2);
  });
});

describe("fase 7, tramo 3: gobierno por era y por ciudad", () => {
  it("la Voz en la Piedra Viva, el consejo en el Asentamiento, la ley escrita después (y recuerda más leyes)", () => {
    const { sim, so, le, pe } = partida(3, 10);
    dias(sim, 4);
    neutros(so, pe);
    expect(le.gobierno()).toBe("voz");
    expect(le.max()).toBe(2);
    erasOf(sim)!.st.era = 1;
    so.consejoM = so.adultos().slice(0, 3);
    expect(le.gobiernoHoy()).toBe("consejo");
    (so as unknown as { consejoDia: () => void }).consejoDia = () => {}; // el consejo de prueba se queda (sin círculo, la pasada lo borra)
    dias(sim, 2);
    expect(le.gobierno()).toBe("voz"); // una forma nueva se asienta a los cinco días (sin ir y venir)
    dias(sim, 4);
    expect(le.gobierno()).toBe("consejo");
    expect(le.juez().nombre).toMatch(/el consejo/);
    expect(hechos(sim, /El gobierno cambió/).length).toBe(1);
    erasOf(sim)!.st.era = 2;
    dias(sim, 6);
    expect(le.gobierno()).toBe("escrita");
    expect(le.max()).toBe(6);
    expect(le.juez().nombre).toMatch(/guarda las leyes/);
  });

  it("apego: las leyes que difieren de las de la principal pesan poco y se leen", () => {
    expect(leyesDistintas(["ronda:0", "rito:1"], ["ronda:0"])).toBe(1);
    expect(leyesDistintas(["ronda:1"], ["ronda:0"])).toBe(2);
    const base = { dias: 2, tributo: 0, vals: [], valsP: [], deriva: 0, dialecto: false, gob: null, hambre: false, hambreRec: 0, recibioRec: 0, dio: 0, recibio: 0, parientes: 0, favor: 0 };
    const c = causasApego({ ...base, leyes: 2 });
    expect(c.find((x) => x.k === "leyes")).toEqual({ k: "leyes", label: "Sus leyes no son las de la principal (2)", v: -4 });
    expect(metaApego(causasApego({ ...base, leyes: 9 }))).toBe(metaApego(causasApego(base)) - 6);
    expect(causasApego(base).some((x) => x.k === "leyes")).toBe(false);
  });
});

describe("fase 7, tramo 3: en el mapa, guardar y seguir, costo", () => {
  it("la piedra de las leyes junto a la del habla, con una muesca por ley y su tarjeta", () => {
    const { sim, so, le, pe } = partida(3, 10);
    dias(sim, 4);
    neutros(so, pe);
    conLeyRonda(sim, so, le, 0);
    dias(sim, 1);
    expect(le.piedra).toBeGreaterThanOrEqual(0);
    const m = sim.map;
    expect(m.tiles[le.piedra]).toBe(Tile.Open);
    const mk = so.nivel(m.zOf(le.piedra));
    let d = -1;
    for (let k = 0; k < mk.length; k += 4) if (mk[k] === MK_LEYES) d = mk[k + 3];
    expect(d).toBe(1);
    const t = so.tile(le.piedra)!;
    expect(t.titulo).toBe("La piedra de las leyes");
    expect(t.texto).toMatch(/Una muesca, una ley: Quien no espera su turno/);
  });

  it("guardar a mitad y seguir = no guardar, con una ley, su carta y una ruptura", () => {
    const base = strategyCase(17, 8 * TICKS_PER_DAY, [5 * TICKS_PER_DAY + 700, 6 * TICKS_PER_DAY + 900], 97);
    const daily = base.daily!;
    const r = checkSaveResume({
      ...base,
      daily: (sim, s) => {
        daily(sim, s);
        const le = leyesOf(sim)!;
        const day = Math.floor(sim.tick / TICKS_PER_DAY);
        if (day === 4) le.rupT = [sim.tick, sim.tick];
        if (day === 6 && le.ley("ronda")) {
          const so = sociedadOf(sim)!;
          const p = so.adultos().find((q) => q !== so.voz);
          if (p !== undefined) le.rompioRonda(p, -1);
        }
      },
    });
    expect(r.diverged).toBeNull();
    const le = leyesOf(r.reference)!;
    expect(le.stats.propuestas).toBe(1);
  }, 120_000);

  it("con 500 adultos y cinco leyes, la pasada del día cuesta poco", () => {
    const sim = new Sim({ w: 128, h: 128, d: 3, seed: 7, colonists: 0 });
    const m = sim.map;
    for (let k = 0; k < 500; k++) {
      const i = m.idx(20 + (k % 25) * 3, 20 + Math.floor(k / 25) * 3, 0);
      m.tiles[i] = Tile.Open;
      sim.spawn(i);
    }
    registerSystems(sim, { events: false });
    sim.stock.food = 100_000;
    const le = leyesOf(sim)!;
    dias(sim, 4);
    for (const id of ["ronda", "herencia", "tabu", "rito", "fino"] as const)
      le.leyes.push({ id, v: 0, desde: sim.tick, quien: "x", causa: "x", m0: 0, r: 0, c: 0, sc: 0, fx: 0, disp: sim.tick });
    const ts: number[] = [];
    for (let k = 0; k < 10; k++) {
      sim.tick++;
      const t = performance.now();
      le.run();
      ts.push(performance.now() - t);
    }
    ts.sort((x, y) => x - y);
    console.log(`[perf leyes] 500 N0, 5 leyes: pasada del día ${ts[5].toFixed(2)} ms de mediana, ${ts[9].toFixed(2)} ms la peor de 10`);
    expect(ts[5]).toBeLessThan(perfLimit(2));
    expect(ts[9]).toBeLessThan(perfLimit(8));
  }, 120_000);
});
