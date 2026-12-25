/**
 * Fase 9a (src/core/guerra): ganas de guerra con sus causas, tramos y cartas; el enviado con la razón y lo que pide;
 * la guerra declarada y su hueste con el aviso mínimo; "No darles nada" llama al choque; términos de paz, tregua,
 * prenda de paz, la paz que se compra, lo que queda; guardar y seguir. Pruebas 1 (la razón es verdadera el día en que se
 * dice), 2 (lo que queda a 30 años), 3 (aviso y enviado antes del choque) y 6 (poco toque) del diseño, con semillas.
 */
import { obrasOf } from "../systems/obras";
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR } from "../calendar";
import { generateWorld, suggestSites, siteAt, worldOf } from "../world";
import { comercioOf } from "../comercio";
import { exteriorOf } from "../exterior";
import { eventsOf } from "../events";
import { erasOf } from "../eras";
import { guerraOf, installGuerra, GUERRA_BLOB, type Relaciones } from ".";
import { partesDe, metaDe, paso, tramoAnunciado, razonDe, tresMayores, type EntornoClan } from "./ganas";
import { armarTerminos, rindeCompra, quienGana, lineas, pesoDeChoque, ERA_HIERRO } from "./paz";
import { registrarDefensa, DIAS_AVISO_MIN, MAX_CLAUSULAS, type ChoqueResultado, type HuesteALaPuerta } from "./api";
import { GUERRA_POR_DIFICULTAD, type DificultadId } from "../../content/dificultad";
import { perfLimit } from "../testing/perf";

const CL = GUERRA_POR_DIFICULTAD.clasico;

function entorno(o: Partial<EntornoClan> = {}): EntornoClan {
  return {
    nombre: "Durnak",
    agravio: null,
    agravioGuerra: [],
    sangre: null,
    rencor: null,
    contacto: false,
    riqueza: 0,
    leFalta: null,
    apinado: false,
    belicoso: false,
    paz: 0,
    ansiaRiqueza: 0,
    hambre: false,
    otraGuerra: null,
    marchan: false,
    fe: [],
    confianza: 0,
    dependencia: { n: 0, que: "" },
    parientes: 0,
    prendas: 0,
    tregua: 0,
    fuerzaVista: null,
    peso: 0,
    ajena: null,
    compra: 0,
    ...o,
  };
}

function game(seed = 31, dificultad: DificultadId = "clasico") {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 14, site: siteAt(world, s.x, s.y) });
  registerSystems(sim, { dificultad });
  return sim;
}

const days = (sim: Sim, n: number) => {
  for (let i = 0; i < n * TICKS_PER_DAY; i++) sim.step();
};

/** El clan vivo más cercano. */
function cercano(sim: Sim): number {
  const w = worldOf(sim)!;
  return w.world.clans.filter((c) => !w.gone[c.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id)[0].id;
}

/** Agravios que pesan: los del comercio (no devolvimos lo que nos dieron) y uno de guerra (el enviado que no volvió). */
function agraviar(sim: Sim, c: number): void {
  const co = comercioOf(sim)!;
  for (let k = 0; k < 3; k++) co.agraviar(c, "deuda");
  guerraOf(sim)!.agraviar(c, 45, "Por el enviado que no volvió");
}

interface Corrida {
  sim: Sim;
  rel: Relaciones;
  c: number;
  afilan: number;
  enviado: number;
  declara: number;
  llega: number;
  razonOk: boolean | null;
}

/**
 * Escalada completa: agravios, "afilan hachas", el enviado (se le dice No), la guerra y su hueste hasta que llega. Cada
 * día se mira qué cartas hay; `cut` guarda y carga en ese día.
 */
function escalada(seed: number, dif: DificultadId = "clasico", cut: number | null = null, max = 160): Corrida {
  let sim = game(seed, dif);
  // Caos en tres (2026-12-25): la colonia pide sola la primera hoguera. Esta prueba es de antes y su partida no tenía
  // fuego: el jugador le dice No (como el No de la carta, sin vencer en la prueba). Ni topes ni semilla cambian.
  obrasOf(sim)!.hogNo = 2_000_000_000;
  days(sim, 6);
  const c = cercano(sim);
  agraviar(sim, c);
  const ev = eventsOf(sim)!;
  ev.ctx.st.lastThreat = -1e9;
  const r: Corrida = { sim, rel: guerraOf(sim)!, c, afilan: -1, enviado: -1, declara: -1, llega: -1, razonOk: null };
  r.rel.alDeclarar = (g) => (r.razonOk = r.rel.razonVerdadera(g.c, g.razon));
  for (let d = 0; d < max; d++) {
    if (cut === d) {
      sim = loadSim(saveSim(sim));
      registerSystems(sim);
      r.sim = sim;
      r.rel = guerraOf(sim)!;
      r.rel.alDeclarar = (g) => (r.razonOk = r.rel.razonVerdadera(g.c, g.razon));
    }
    days(sim, 1);
    for (const k of sim.cards.slice()) {
      if (k.source === "guerra:afilan" && r.afilan < 0) r.afilan = k.tick;
      if (k.source === "guerra:enviado" && r.enviado < 0) {
        r.enviado = k.tick;
        sim.apply({ type: "choose", card: k.id, option: 2 });
      }
      if (k.source === "guerra:declara" && r.declara < 0) r.declara = k.tick;
      if (k.source === "exterior:hueste:llega" && r.llega < 0) r.llega = k.tick;
    }
    if (r.llega >= 0) break;
  }
  return r;
}

describe("ganas de guerra (puras)", () => {
  it("cada parte con su frase; la meta suma y resta; la razón es la parte razonable mayor", () => {
    const e = entorno({ agravio: { p: 40, x: "no devolvimos lo que nos dieron", y: 2, t: 100 }, belicoso: true, paz: -30, confianza: 30, parientes: 2 });
    const p = partesDe(e, CL);
    expect(p.every((x) => x.frase.length > 0 && x.p !== 0)).toBe(true);
    expect(p.find((x) => x.k === "agravio")!.frase).toMatch(/año 2/);
    expect(p.find((x) => x.k === "confianza")!.p).toBeLessThan(0);
    expect(p.find((x) => x.k === "parientes")!.p).toBe(-10);
    expect(metaDe(p)).toBe(Math.max(0, p.reduce((s, x) => s + x.p, 0)));
    const r = razonDe(p, 500)!;
    expect(r.k).toBe("agravio");
    expect(r.t).toBe(100);
    // Sin agravio ni codicia no hay razón (el carácter solo no da guerra).
    expect(razonDe(partesDe(entorno({ belicoso: true, paz: -50, hambre: true }), CL), 0)).toBeNull();
    // La sangre es venganza.
    expect(razonDe(partesDe(entorno({ sangre: { p: 30, x: "Por sus muertos", t: 7 } }), CL), 0)!.k).toBe("venganza");
  });

  it("la dificultad pesa: la codicia casi no cuenta en calmo y el doble en caótico", () => {
    const e = entorno({ contacto: true, riqueza: 3000, apinado: true, hambre: true });
    const m = (d: DificultadId) => metaDe(partesDe(e, GUERRA_POR_DIFICULTAD[d]));
    expect(m("calmo")).toBeLessThan(m("clasico"));
    expect(m("clasico")).toBeLessThan(m("caotico"));
    // Sin contacto no ven nada: la riqueza escondida no cuenta.
    expect(partesDe(entorno({ riqueza: 9000 }), CL).some((x) => x.k === "codicia")).toBe(false);
  });

  it("las ganas van de a poco hacia la meta (en calmo suben a la mitad) y el tramo tiene histéresis", () => {
    let g = 0;
    for (let d = 0; d < 10; d++) g = paso(g, 80, CL, d);
    expect(g).toBeGreaterThan(10);
    expect(g).toBeLessThan(80);
    let k = 0;
    for (let d = 0; d < 10; d++) k = paso(k, 80, GUERRA_POR_DIFICULTAD.calmo, d);
    expect(k).toBeLessThan(g);
    expect(paso(60, 20, CL, 0)).toBeLessThan(60);
    expect(tramoAnunciado("afilan", 52)).toBe("afilan");
    expect(tramoAnunciado("afilan", 48)).toBe("recelo");
    expect(tramoAnunciado("calma", 76)).toBe("puerta");
    expect(tresMayores(partesDe(entorno({ belicoso: true, hambre: true, apinado: true, contacto: true, riqueza: 900 }), CL))).toHaveLength(3);
  });
});

describe("términos y peso (puros)", () => {
  const nos = { k: "colonia" as const, ciudad: 0 };
  const ellos = { k: "clan" as const, clan: 3 };
  const base = { nos, ellos, nombre: "Durnak", variante: 0 as const, saqueado: { piedra: 0, mineral: 0 }, razon: "agravio" as const, era: 0, dios: null, prendaNuestra: 5, base: { piedra: 60, mineral: 20 } };
  it("quien va ganando pide más; la tregua siempre entra; desde el Hierro, vasallaje; ante un dios, juramento", () => {
    const pierden = armarTerminos({ ...base, gana: -1 });
    expect(pierden[0].k).toBe("tregua");
    expect(pierden.some((t) => t.k === "pagar" && t.de.k === "colonia")).toBe(true);
    const suave = armarTerminos({ ...base, gana: -1, variante: 1 });
    expect(suave.some((t) => t.k === "prenda")).toBe(true);
    const ganamos = armarTerminos({ ...base, gana: 1, saqueado: { piedra: 30, mineral: 0 }, era: ERA_HIERRO });
    expect(ganamos.some((t) => t.k === "devolver" && t.de.k === "clan")).toBe(true);
    expect(ganamos.some((t) => t.k === "vasallaje")).toBe(true);
    expect(armarTerminos({ ...base, gana: 1, era: 0 }).some((t) => t.k === "vasallaje")).toBe(false);
    const jurada = armarTerminos({ ...base, gana: 0, dios: { id: 1, nombre: "Uxa" } });
    expect(jurada.some((t) => t.k === "juramento")).toBe(true);
    expect(lineas(jurada)).toMatch(/jurada ante Uxa/);
    for (const g of [-1, 0, 1] as const) for (const v of [0, 1] as const) {
      const t = armarTerminos({ ...base, gana: g, variante: v, dios: { id: 1, nombre: "Uxa" }, era: 5, saqueado: { piedra: 9, mineral: 9 } });
      expect(t.length).toBeLessThanOrEqual(MAX_CLAUSULAS);
      expect(t.every((x) => x.linea.length > 0)).toBe(true);
    }
  });

  it("la paz que se compra rinde más con el agravio que repara y la mitad si es sangre; el choque pesa", () => {
    expect(rindeCompra(160, 40, 30, false)).toBeGreaterThan(rindeCompra(160, 40, 0, false));
    expect(rindeCompra(160, 40, 30, true)).toBeLessThan(rindeCompra(160, 40, 30, false));
    expect(quienGana(2, 0, 10, 30).lado).toBe(1);
    expect(quienGana(0, 2, 30, 10).lado).toBe(-1);
    const res: ChoqueResultado = {
      golpes: [{ lance: 1, bando: 1, a: -1, persona: -1, grado: "muerte", de: "lanza", avisoHoras: 6, enElActo: false, secuela: false }],
      cede: "ellos", lances: 3, botin: { bienes: {}, cautivos: [] }, aguante: [50, 10], puerta: 0, causas: [],
    };
    const p = pesoDeChoque(res);
    expect(p[1]).toBeGreaterThan(p[0]);
  });
});

describe("relaciones de guerra en una partida (fase 9a)", () => {
  it("se instala con el mundo y el exterior, empieza en calma y no pide su azar sin necesidad", () => {
    const sim = game(31);
    const rel = guerraOf(sim)!;
    expect(rel).toBeTruthy();
    expect(sim.saveHooks.has(GUERRA_BLOB)).toBe(true);
    for (const e of rel.esc) expect(e.g).toBeLessThanOrEqual(29);
    days(sim, 3);
    expect(sim.rngs.has("guerra")).toBe(false);
    const v = rel.vista();
    expect(v.guerras).toEqual([]);
    for (const c of v.clanes) expect(c.causas.every((x) => x.frase.length > 0)).toBe(true);
    // Sin mundo exterior no se instala.
    const s2 = new Sim({ w: 32, h: 32, d: 3, seed: 2026, colonists: 5 });
    registerSystems(s2);
    expect(guerraOf(s2)).toBeUndefined();
    expect(installGuerra(s2)).toBeNull();
  });

  it("prueba 3 y 1: afilan hachas, enviado con la razón verdadera y el primer golpe tras el aviso mínimo (clásico y caótico)", () => {
    for (const [seed, dif] of [[31, "clasico"], [5, "clasico"], [31, "caotico"]] as const) {
      const r = escalada(seed, dif);
      const tag = `semilla ${seed} ${dif}`;
      expect(r.afilan, `${tag}: afilan`).toBeGreaterThanOrEqual(0);
      // Un juego desquiciado (2026-12-24): en clásico, como en Desquiciado, el clan mudo declara sin enviado; el aviso
      // ("afilan hachas") y su mínimo siguen valiendo.
      const mudo = comercioOf(r.sim)?.esMudo(r.c) ?? false;
      if (mudo) expect(r.enviado, `${tag}: el clan mudo no manda enviado`).toBe(-1);
      else expect(r.enviado, `${tag}: enviado`).toBeGreaterThan(r.afilan);
      expect(r.declara, `${tag}: declara`).toBeGreaterThanOrEqual(Math.max(r.enviado, r.afilan));
      expect(r.razonOk, `${tag}: razón verdadera el día en que se dijo`).toBe(true);
      expect(r.llega, `${tag}: la hueste llega`).toBeGreaterThan(0);
      expect(r.llega - r.afilan, tag).toBeGreaterThanOrEqual(DIAS_AVISO_MIN[dif] * TICKS_PER_DAY);
      const g = r.rel.guerraCon(r.c)!;
      expect(g.razon.frase.length).toBeGreaterThan(0);
      // En guerra se corta el trato: sus caravanas no vienen.
      expect(worldOf(r.sim)!.relation[r.c]).toBeLessThan(-30);
    }
  }, 120_000);

  it("'No darles nada' llama al choque (por defecto sin 9b; con la defensa registrada, a ella) y la paz cierra la guerra", () => {
    const r = escalada(31);
    const sim = r.sim;
    const card = sim.cards.find((k) => k.source === "exterior:hueste:llega")!;
    sim.stock.stone = 300;
    sim.stock.ore = 90;
    registrarDefensa(sim, null); // el choque por defecto (sin la 9b, que se registra al instalarse)
    sim.apply({ type: "choose", card: card.id, option: 1 });
    const g = r.rel.guerraCon(r.c)!;
    expect(g.choques).toBe(1);
    expect(g.gan[1]).toBe(1);
    expect(sim.stock.stone).toBeLessThan(300);
    expect(sim.cronica!.facts({ prefijo: "guerra:choque" } as never).length).toBeGreaterThan(0);
    // La carta de paz sale después del choque; se acepta y queda la tregua.
    let paz = -1;
    for (let d = 0; d < 20 && paz < 0; d++) {
      days(sim, 1);
      paz = sim.cards.find((k) => k.source === "guerra:paz")?.id ?? -1;
    }
    expect(paz).toBeGreaterThanOrEqual(0);
    const k = sim.cards.find((x) => x.id === paz)!;
    expect(k.text.length).toBeLessThanOrEqual(230);
    expect(k.cause!.length).toBeLessThanOrEqual(120);
    sim.apply({ type: "choose", card: paz, option: 0 });
    expect(r.rel.enGuerra(r.c)).toBe(false);
    expect(r.rel.enTregua(r.c)).toBeTruthy();
    // Prueba 6: pocas decisiones y pocas pausas por guerra.
    const gc = r.rel.guerras.find((x) => x.c === r.c)!;
    expect(gc.dec).toBeLessThanOrEqual(5);
    expect(gc.pau).toBeLessThanOrEqual(3);

    // Con la defensa de 9b registrada, la hueste va a ella.
    const sim2 = escalada(5).sim;
    const vistas: HuesteALaPuerta[] = [];
    registrarDefensa(sim2, { fuerzaVista: () => null, hueste: (h) => (vistas.push(h), true) });
    const c2 = sim2.cards.find((x) => x.source === "exterior:hueste:llega")!;
    sim2.apply({ type: "choose", card: c2.id, option: 1 });
    expect(vistas).toHaveLength(1);
    expect(vistas[0].guerra).toBe(guerraOf(sim2)!.guerraCon(vistas[0].clan)!.id);
  }, 120_000);

  it("guardar a mitad de la escalada y seguir es igual a no guardar", () => {
    const a = escalada(31, "clasico", null, 40);
    const b = escalada(31, "clasico", 17, 40);
    expect(new TextDecoder().decode(b.rel.serialize())).toBe(new TextDecoder().decode(a.rel.serialize()));
    expect(stateHash(b.sim)).toBe(stateHash(a.sim));
    expect(a.rel.guerras.length).toBe(1);
  }, 120_000);

  it("la paz que se compra baja las ganas con el número dicho; la prenda de paz va y vuelve", () => {
    const sim = game(31);
    days(sim, 6);
    const c = cercano(sim);
    agraviar(sim, c);
    days(sim, 12);
    const rel = guerraOf(sim)!;
    const antes = rel.ganas(c);
    expect(antes).toBeGreaterThan(30);
    sim.stock.stone = 400;
    sim.stock.ore = 80;
    sim.apply({ type: "guerra", act: "comprar", clan: c });
    expect(rel.ganas(c)).toBeLessThan(antes);
    expect(sim.log[0]).toMatch(new RegExp(`de ${antes} a ${rel.ganas(c)}`));
    // La prenda: un joven va a vivir con ellos y resta a las ganas; vuelve al terminar el plazo.
    const vivos = sim.agents.alive;
    const joven = rel.prendaPosible();
    if (joven >= 0) {
      sim.apply({ type: "guerra", act: "prenda", clan: c });
      expect(sim.agents.alive).toBe(vivos - 1);
      expect(rel.partesDe(c).length === 0 || rel.prendas.length === 1).toBe(true);
      days(sim, 1);
      expect(rel.partesDe(c).some((p) => p.k === "prendas")).toBe(true);
      rel.prendas[0].hasta = sim.tick + 10;
      days(sim, 1);
      expect(rel.prendas).toHaveLength(0);
      expect(sim.agents.alive).toBe(vivos);
    }
  }, 60_000);

  it("prueba 2: una guerra con muertos deja su sangre, que 30 años después la ficha del clan todavía nombra", () => {
    const r = escalada(31);
    const sim = r.sim;
    const rel = r.rel;
    const g = rel.guerraCon(r.c)!;
    const muerte = (bando: 0 | 1) => ({ lance: 1, bando, a: -1, persona: -1, grado: "muerte" as const, de: "un hacha", avisoHoras: 6, enElActo: false, secuela: false });
    rel.registrarChoque({ golpes: [muerte(1), muerte(1), muerte(1), muerte(0)], cede: "ellos", lances: 4, botin: { bienes: {}, cautivos: [] }, aguante: [40, 5], puerta: 0, causas: [] }, g.id);
    rel.cerrar(g.id, []);
    const frase = rel.agravios.find((a) => a.c === r.c && a.k === "sangre")!.x;
    expect(frase).toMatch(/3 muertos/);
    // 30 años de estaciones (la sangre se gasta un punto por año).
    const est = (rel as unknown as { estacion(): void }).estacion.bind(rel);
    for (let k = 0; k < 30 * 4; k++) {
      sim.tick += TICKS_PER_SEASON;
      sim.tick -= sim.tick % TICKS_PER_SEASON;
      est();
    }
    expect(rel.partesDe(r.c).some((p) => p.k === "sangre" && p.frase === frase)).toBe(true);
    expect(sim.cronica!.facts({ prefijo: "guerra:" } as never).length).toBeGreaterThan(0);
    void TICKS_PER_YEAR;
  }, 120_000);

  it("cuesta poco: un día de las relaciones (todos los clanes, con 500 colonos) en menos de 2 ms (0,002 ms por tick)", () => {
    const sim = game(31);
    for (let i = 0; i < 486; i++) sim.spawn(sim.map.idx(10 + (i % 30), 10 + Math.floor(i / 30) % 30, 0));
    const rel = guerraOf(sim)!;
    rel.run();
    const t0 = performance.now();
    for (let k = 0; k < 40; k++) rel.run();
    const ms = (performance.now() - t0) / 40;
    console.log(`[perf guerra] ${sim.agents.alive} colonos, ${rel.esc.length} clanes: ${ms.toFixed(3)} ms por día (${(ms / TICKS_PER_DAY).toFixed(5)} ms por tick)`);
    expect(ms).toBeLessThan(perfLimit(2));
  });

  it("en calmo el aviso mínimo es de 15 días", () => {
    const r = escalada(31, "calmo", null, 200);
    if (r.llega >= 0) expect(r.llega - r.afilan).toBeGreaterThanOrEqual(DIAS_AVISO_MIN.calmo * TICKS_PER_DAY);
    expect(exteriorOf(r.sim)!.dif.id).toBe("calmo");
    expect(erasOf(r.sim)).toBeTruthy();
  }, 120_000);
});
