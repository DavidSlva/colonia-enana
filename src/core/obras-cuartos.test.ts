/**
 * Fase 6a-2: el cuarto deducido (cimiento 13d), Mover y Así no generales, los deseos (sala nueva, hoguera), el rincón
 * de tallado reservado, "Aquí dormía" en un lugar compartido, la primera noche de los fundadores y quien no llega.
 */
import { describe, it, expect } from "vitest";
import { elaboracionOf } from "./elaboracion";
import { Sim } from "./sim";
import { Tile } from "./map";
import { registerSystems, systemsState } from "./systems";
import { obrasOf, ObraEstado, NOCHES_SUELO, OB_SLICES, obSliceAt, OB_PERIOD } from "./systems/obras";
import { ObraTipo, CuartoFn, CUARTO, MOVER, ASI_NO, LEJOS, DESEO, PROPUESTA_HOGUERA, Regla } from "../content/obras";
import { TICKS_PER_DAY } from "./calendar";
import { kill } from "./systems/needs";
import { RelKind } from "./people/data";
import { saberOf } from "./saber";
import { stoneAgeOf } from "./systems/stoneage";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { perfLimit } from "./testing/perf";

function days(sim: Sim, n: number): void {
  for (let k = 0; k < n * TICKS_PER_DAY; k++) sim.step();
}

/** Una galería de 9 × 5 en el nivel 1, roca alrededor, la hoguera al centro y los enanos adentro (sin eventos). */
function galeria(seed: number, colonists: number, fuego = true): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists });
  const m = sim.map;
  for (let i = m.w * m.h; i < 2 * m.w * m.h; i++) m.tiles[i] = Tile.Rock;
  for (let y = 18; y <= 22; y++) for (let x = 16; x <= 24; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  registerSystems(sim, { events: false });
  for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(17 + (a % 7), 19 + Math.floor(a / 7), 1);
  m.version++;
  sim.stock.stone = 50;
  if (fuego) sim.apply({ type: "hearth", x: 20, y: 20, z: 1 });
  sim.step(); // People anota quién es quién
  return sim;
}

type PeopleT = {
  livingPartner(p: number): number;
  formCouple(p: number, q: number): void;
  lifeStage(p: number): number;
  setRelation(a: number, b: number, kind: RelKind, opinion: number): void;
};
type Ob = NonNullable<ReturnType<typeof obrasOf>>;
const fresh = (ob: Ob, a: number) => (ob as unknown as { fresh(a: number): void }).fresh(a);

function juntar(sim: Sim): [number, number] {
  const people = sim.people as unknown as PeopleT;
  const ag = sim.agents;
  const solos: number[] = [];
  for (let a = 0; a < ag.count && solos.length < 2; a++) if (people.livingPartner(ag.nameId[a]) < 0 && people.lifeStage(ag.nameId[a]) !== 0) solos.push(a);
  const [p, q] = [ag.nameId[solos[0]], ag.nameId[solos[1]]];
  people.setRelation(p, q, RelKind.Pareja, 80);
  people.setRelation(q, p, RelKind.Pareja, 80);
  people.formCouple(p, q);
  return [solos[0], solos[1]];
}

function sinLugar(sim: Sim): Ob {
  const ob = obrasOf(sim)!;
  ob.ensure();
  for (let a = 0; a < sim.agents.count; a++) {
    fresh(ob, a);
    ob.suelo[a] = NOCHES_SUELO;
  }
  return ob;
}

function grant(sim: Sim, keys: string[]): void {
  const s = saberOf(sim)!;
  const unlocked = s.unlocked.bind(s);
  s.unlocked = (k: string) => keys.includes(k) || unlocked(k);
  s.knows = () => true;
}

describe("el cuarto deducido (cimiento 13d)", () => {
  it("el nicho de una pareja es «Dormitorio de…»; la galería con el fuego y los jergones, el dormitorio común; guardar y cargar da lo mismo", () => {
    const sim = galeria(4, 5);
    const ob = sinLugar(sim);
    const [a, b] = juntar(sim);
    ob.planificar();
    days(sim, 4);
    ob.reparto();
    const head = Math.min(sim.agents.nameId[a], sim.agents.nameId[b]);
    const nicho = ob.obras.find((o) => o.dueno === head && o.tipo === ObraTipo.Nicho)!;
    expect(nicho.estado).toBe(ObraEstado.Hecha);
    const c = ob.cuarto(nicho.camas[0])!;
    expect(c.fn).toBe(CuartoFn.Familia);
    expect(c.nombre).toMatch(/^Dormitorio de .+ y .+$/);
    expect(c.porque.length).toBeGreaterThan(0);
    expect(c.efecto).toBe(CUARTO.efFamilia);
    expect(ob.info(nicho.pos)!.cuarto!.nombre).toBe(c.nombre);
    // La galería: cerrada, con la hoguera adentro: común si duermen ahí; si todos duermen en sus nichos, la cocina
    // (fase 6a, tramo 2: el cuarto sin camas también tiene función).
    const g = ob.cuarto(sim.map.idx(18, 18, 1));
    if (g) expect([CuartoFn.Comun, CuartoFn.Cocina]).toContain(g.fn);
    // Guardar y cargar: el cuarto no se guarda, se deduce igual.
    const b2 = loadSim(saveSim(sim));
    registerSystems(b2, { events: false });
    const ob2 = obrasOf(b2)!;
    expect(ob2.cuarto(nicho.camas[0])).toEqual(c);
    // Dormir en él da el pensamiento del dormitorio propio.
    expect(ob.funcion(nicho.camas[0])).toBe(CuartoFn.Familia);
  }, 60_000);

  it("en la superficie no hay cuarto; con pocas bocas y muchas camas de varios hogares, común", () => {
    const sim = new Sim({ w: 48, h: 48, d: 3, seed: 9, colonists: 4 });
    registerSystems(sim, { events: false });
    const ob = sinLugar(sim);
    ob.planificar();
    days(sim, 3);
    const o = ob.obras.find((x) => x.estado === ObraEstado.Hecha)!;
    expect(o).toBeDefined();
    expect(ob.funcion(o.pos)).not.toBe(CuartoFn.Familia);
    expect(ob.funcion(o.pos)).not.toBe(CuartoFn.Comun);
    const c = ob.cuarto(o.pos);
    if (c) expect([CuartoFn.Ninguno, CuartoFn.Corro]).toContain(c.fn);
  }, 60_000);

  it("el cuarto se recalcula cuando cambia el mapa (cavan una salida ancha: deja de ser cuarto)", () => {
    const sim = galeria(4, 5);
    const ob = sinLugar(sim);
    juntar(sim);
    ob.planificar();
    days(sim, 4);
    const nicho = ob.obras.find((o) => o.tipo === ObraTipo.Nicho && o.camas.length >= 2 && o.estado === ObraEstado.Hecha)!;
    expect(ob.funcion(nicho.camas[0])).toBe(CuartoFn.Familia);
    // Se abre todo el nivel alrededor: ya no hay paredes.
    const m = sim.map;
    for (let y = 5; y <= 35; y++) for (let x = 5; x <= 35; x++) if (m.tiles[m.idx(x, y, 1)] === Tile.Rock) m.setTile(m.idx(x, y, 1), Tile.Open);
    expect(ob.funcion(nicho.camas[0])).not.toBe(CuartoFn.Familia);
  }, 60_000);
});

describe("Mover y Así no, para lo que hacen solos", () => {
  it("Mover un jergón: donde no sirve la barra dice por qué; donde sirve, va ahí y cuenta como tuyo", () => {
    const sim = new Sim({ w: 48, h: 48, d: 3, seed: 9, colonists: 4 });
    registerSystems(sim, { events: false });
    const ob = sinLugar(sim);
    ob.planificar();
    const o = ob.obras.find((x) => x.tipo === ObraTipo.Jergon)!;
    expect(o).toBeDefined();
    expect(ob.info(o.pos)!.moverTxt).toBe(MOVER.ayudaJergon);
    const from = o.pos;
    const m = sim.map;
    // Sobre otra obra: no.
    const otra = ob.obras.find((x) => x !== o);
    if (otra) {
      sim.apply({ type: "obra", pos: from, act: "mover", to: otra.pos });
      expect(o.pos).toBe(from);
      expect(sim.log.some((l) => l.includes(MOVER.ahiNo.suelo))).toBe(true);
    }
    // Un sitio libre cerca.
    let to = -1;
    for (let r = 2; r < 8 && to < 0; r++)
      for (let d = 0; d < 4 && to < 0; d++) {
        const x = m.xOf(from) + [r, -r, 0, 0][d],
          y = m.yOf(from) + [0, 0, r, -r][d];
        if (!m.inBounds(x, y, 0)) continue;
        const i = m.idx(x, y, 0);
        if (m.tiles[i] === Tile.Open && !ob.obraAt(i) && systemsState(sim)!.jobs.jobAt[i] < 0) to = i;
      }
    expect(to).toBeGreaterThanOrEqual(0);
    sim.apply({ type: "obra", pos: from, act: "mover", to });
    if (o.pos === to) {
      expect(o.r1).toBe(Regla.Jugador);
      expect(ob.info(to)!.porque).toContain("Donde lo pusiste tú");
      expect(ob.obraAt(from)).toBeFalsy();
      days(sim, 2);
      expect(o.estado).toBe(ObraEstado.Hecha);
    } else {
      // El sitio elegido no servía (paso, agua): lo dijo la barra.
      expect(sim.log.length).toBeGreaterThan(0);
    }
  }, 60_000);

  it("Mover un nicho sin empezar: a roca junto a la galería sí; a un hueco, no", () => {
    const sim = galeria(4, 5);
    const ob = sinLugar(sim);
    ob.planificar();
    const o = ob.obras.find((x) => x.tipo === ObraTipo.Nicho)!;
    expect(o).toBeDefined();
    expect(ob.info(o.pos)!.moverTxt).toBe(MOVER.ayudaNicho);
    const m = sim.map;
    // Al aire: no.
    sim.apply({ type: "obra", pos: o.pos, act: "mover", to: m.idx(20, 20, 0) });
    expect(sim.log.some((l) => l.includes(MOVER.ahiNo.roca))).toBe(true);
    // A otra pared de la galería que esté libre.
    const from = o.pos;
    let movido = false;
    for (let x = 16; x <= 24 && !movido; x++)
      for (const y of [17, 23]) {
        if (movido) break;
        const i = m.idx(x, y, 1);
        if (ob.obraAt(i)) continue;
        sim.apply({ type: "obra", pos: from, act: "mover", to: i });
        if (ob.obraAt(from) !== o) movido = true;
      }
    expect(movido).toBe(true);
    expect(o.r1).toBe(Regla.Jugador);
    expect(o.estado).toBe(ObraEstado.Fantasma);
  }, 60_000);

  it("Así no: ese tipo deja de hacerse solo (lo piden); Que lo hagan solos lo devuelve; guardar y cargar lo recuerda", () => {
    const sim = new Sim({ w: 48, h: 48, d: 3, seed: 9, colonists: 4 });
    registerSystems(sim, { events: false });
    const ob = sinLugar(sim);
    ob.planificar();
    const o = ob.obras.find((x) => x.tipo === ObraTipo.Jergon)!;
    expect(ob.info(o.pos)!.asiNo).toBe("poner");
    sim.apply({ type: "obra", pos: o.pos, act: "asino" });
    expect(ob.obras.filter((x) => x.tipo === ObraTipo.Jergon).every((x) => x.pide)).toBe(true);
    expect(ob.info(o.pos)!.asiNo).toBe("quitar");
    expect(ob.slow().asiNo).toEqual([ObraTipo.Jergon]);
    expect(sim.log.some((l) => l === ASI_NO.hecho("jergones"))).toBe(true);
    days(sim, 2);
    expect(o.estado).toBe(ObraEstado.Fantasma); // espera tu sí
    const b = loadSim(saveSim(sim));
    registerSystems(b, { events: false });
    expect(obrasOf(b)!.slow().asiNo).toEqual([ObraTipo.Jergon]);
    sim.apply({ type: "obra", pos: 0, act: "solos", to: ObraTipo.Jergon });
    expect(ob.slow().asiNo).toEqual([]);
    expect(o.pide).toBe(false);
    days(sim, 2);
    expect(o.estado).toBe(ObraEstado.Hecha);
  }, 60_000);
});

describe("el rincón de tallado es de quien lo pidió", () => {
  it("otro no talla ahí: el trabajo del rincón solo lo toma su dueño", () => {
    const sim = galeria(4, 4);
    grant(sim, ["tallar"]);
    const sa = stoneAgeOf(sim)!;
    sa.hearthFuel[0] = 5000;
    const ob = obrasOf(sim)! as unknown as { tallas: Map<number, number>; tall: { pos: number; dueno: number; estado: ObraEstado } | null; proponer(): void };
    ob.tallas.set(sim.agents.nameId[1], 99);
    ob.proponer();
    const card = sim.cards.find((c) => c.source === "obras:tallado")!;
    sim.apply({ type: "choose", card: card.id, option: 0 });
    days(sim, 3);
    expect(ob.tall!.estado).toBe(ObraEstado.Hecha);
    const jobs = systemsState(sim)!.jobs;
    const pos = ob.tall!.pos;
    let suyo = 0;
    sim.stock.stone += 30;
    for (let k = 0; k < 5 * TICKS_PER_DAY; k++) {
      if (k % 150 === 0) elaboracionOf(sim)!.vaciar(); // fase 6g: las herramientas son piezas
      sim.step();
      const id = jobs.jobAt[pos];
      if (id >= 0 && jobs.claim[id] >= 0) {
        expect(sim.agents.nameId[jobs.claim[id]]).toBe(ob.tall!.dueno);
        suyo++;
      }
    }
    expect(suyo).toBeGreaterThan(0);
  }, 60_000);
});

describe("Aquí dormía, en un lugar compartido", () => {
  it("si muere uno de la pareja, se enrolla su jergón (no el nicho entero), la tarjeta lo dice y la biografía lo cuenta", () => {
    const sim = galeria(4, 5);
    const ob = sinLugar(sim);
    const [a, b] = juntar(sim);
    ob.planificar();
    days(sim, 5);
    ob.reparto();
    const head = Math.min(sim.agents.nameId[a], sim.agents.nameId[b]);
    const nicho = ob.obras.find((o) => o.dueno === head && o.tipo === ObraTipo.Nicho)!;
    expect(nicho.estado).toBe(ObraEstado.Hecha);
    // Que hayan dormido ahí: ocup lleva quién durmió en cada cama.
    expect(nicho.ocup.filter((p) => p >= 0).length).toBeGreaterThan(0);
    const muere = nicho.ocup.includes(sim.agents.nameId[b]) ? b : a;
    const pid = sim.agents.nameId[muere];
    kill(sim, systemsState(sim)!, muere, "accidente");
    ob.reparto();
    expect(nicho.vacia).toBe(0); // el nicho sigue siendo de quien queda
    expect(nicho.rollo.length).toBe(3);
    expect(nicho.rollo[2]).toBe(pid);
    expect(ob.info(nicho.camas[nicho.rollo[0]])!.nota).toMatch(/Aquí dormía/);
    const lv = ob.nivel(sim.map.zOf(nicho.pos)).obras;
    let enrollado = 0;
    for (let k = 0; k + 3 < lv.length; k += 4) if (lv[k + 2] & 4) enrollado++;
    expect(enrollado).toBe(1);
    const bio = sim.cronica!.facts({ person: pid });
    expect(bio.some((f) => /dormía|durmió/i.test(JSON.stringify(f.text)))).toBe(true);
    // Quien queda no se acuesta en el jergón enrollado.
    const queda = muere === a ? b : a;
    expect(ob.puestoDe(queda)).not.toBe(nicho.camas[nicho.rollo[0]]);
  }, 60_000);
});

describe("los fundadores y quien no llega", () => {
  it("la primera noche: el fantasma de los que llegan sale antes de terminar el día 2 y la primera noche (día 2) ya duermen en lo suyo (REV6A-07, 5 semillas)", () => {
    const out: string[] = [];
    for (const seed of [1, 2, 3, 4, 5]) {
      const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10 });
      registerSystems(sim, { events: false });
      const ob = obrasOf(sim)!;
      let primera = -1,
        propia = -1;
      for (let t = 0; t < 5 * TICKS_PER_DAY; t++) {
        sim.step();
        if (primera < 0 && ob.obras.length) primera = sim.tick;
        if (propia < 0 && ob.propias > 0) propia = sim.tick;
      }
      out.push(`semilla ${seed}: fantasma día ${(primera / TICKS_PER_DAY).toFixed(2)}, noche propia día ${(propia / TICKS_PER_DAY).toFixed(2)}`);
      expect(primera).toBeGreaterThanOrEqual(0);
      expect(primera).toBeLessThan(2 * TICKS_PER_DAY);
      expect(propia).toBeGreaterThanOrEqual(0);
      expect(propia).toBeLessThan(3 * TICKS_PER_DAY);
      const o = ob.obras.find((x) => x.pos === ob.primera) ?? ob.obras[0];
      expect(ob.info(o.pos)!.causa.length).toBeGreaterThan(0);
    }
    console.log(`[6a-2] la primera obra de los fundadores: ${out.join("; ")}`);
  }, 120_000);

  it("quien duerme lejos de su lugar varias noches sale en Pendientes con su causa", () => {
    const sim = galeria(4, 4);
    const ob = sinLugar(sim);
    ob.planificar();
    days(sim, 4);
    ob.reparto();
    let a = -1;
    for (let k = 0; k < sim.agents.count && a < 0; k++) if (ob.camaDe(k) >= 0) a = k;
    expect(a).toBeGreaterThanOrEqual(0);
    expect(ob.avisos().length).toBe(0);
    ob.lejos[a] = LEJOS.noches;
    const av = ob.avisos();
    expect(av.length).toBe(1);
    expect(av[0].texto).toMatch(/no llega a su/);
    expect(av[0].z).toBe(1);
  }, 60_000);
});

describe("los deseos: lo trascendental lo decides tú", () => {
  it("sin sitio para dormir, a los dos días piden una sala nueva en Pendientes; con sitio, se cumple", () => {
    const sim = galeria(4, 4, false);
    const ob = sinLugar(sim);
    const m = sim.map;
    for (let i = 0; i < m.size; i++) ob.prohibidas.add(i);
    for (let d = 0; d < DESEO.diasSala + 2; d++) {
      for (let a = 0; a < sim.agents.count; a++) ob.suelo[a] = NOCHES_SUELO;
      days(sim, 1);
    }
    expect(ob.salaDesde).toBeGreaterThanOrEqual(0);
    expect(ob.pendiente()).toBeNull(); // el deseo lo reemplaza
    const av = ob.avisos();
    expect(av.some((p) => /sala nueva/.test(p.texto))).toBe(true);
    ob.prohibidas.clear();
    for (let d = 0; d < 2; d++) {
      for (let a = 0; a < sim.agents.count; a++) ob.suelo[a] = NOCHES_SUELO;
      days(sim, 1);
    }
    expect(ob.salaDesde).toBe(-1);
    expect(sim.log.some((l) => l === DESEO.cumplido) || ob.obras.length > 0).toBe(true);
  }, 60_000);

  it("la hoguera: tres adultos que duermen sin fuego en su nivel la piden con una carta; Sí la arma; guardar a mitad = no guardar", () => {
    const sim = galeria(5, 4);
    grant(sim, ["hogueras"]);
    const sa = stoneAgeOf(sim)!;
    // El nivel 1 sin fuego: se apaga la de la galería y se prende una en la superficie (la colonia conoce el fuego).
    sa.hearthFuel[0] = 0;
    sim.stock.stone = 50;
    sim.apply({ type: "hearth", x: 5, y: 5, z: 0 });
    let card = sim.cards.find((c) => c.source === "obras:hoguera");
    for (let d = 0; d < 8 && !card; d++) {
      sa.hearthFuel[0] = 0;
      if (sa.hearthFuel.length > 1) sa.hearthFuel[1] = 500;
      days(sim, 1);
      card = sim.cards.find((c) => c.source === "obras:hoguera");
    }
    expect(card).toBeDefined();
    expect(card!.options).toEqual(PROPUESTA_HOGUERA.opciones);
    expect(card!.cause).toBeTruthy();
    const ob = obrasOf(sim)!;
    const pos = card!.lugar!;
    expect(ob.info(pos)!.icono).toBe("🔥");
    // Guardar con la carta abierta y seguir = no guardar.
    const buf = saveSim(sim);
    const n0 = sa.hearthPos.length;
    sim.apply({ type: "choose", card: card!.id, option: 0 });
    expect(sa.hearthPos.length).toBe(n0 + 1);
    expect(sim.map.tiles[pos]).toBe(Tile.Hearth);
    days(sim, 1);
    const b = loadSim(buf);
    registerSystems(b, { events: false });
    grant(b, ["hogueras"]);
    b.apply({ type: "choose", card: card!.id, option: 0 });
    days(b, 1);
    expect(stateHash(b)).toBe(stateHash(sim));
  }, 60_000);
});

describe("costo de lo nuevo", () => {
  it("el cuarto de cada cama y la vuelta con los deseos siguen dentro de la meta", () => {
    const sim = galeria(4, 5);
    const ob = sinLugar(sim);
    juntar(sim);
    ob.planificar();
    days(sim, 4);
    // El cuarto, en frío (sin caché) y con caché.
    const camas = ob.obras.flatMap((o) => o.camas);
    let t = performance.now();
    for (const c of camas) ob.funcion(c);
    const frio = performance.now() - t;
    t = performance.now();
    for (let k = 0; k < 100; k++) for (const c of camas) ob.funcion(c);
    const tibio = (performance.now() - t) / 100;
    console.log(`[6a-2] cuarto de ${camas.length} camas: ${frio.toFixed(3)} ms en frío, ${tibio.toFixed(4)} ms con caché`);
    expect(tibio).toBeLessThan(perfLimit(0.05));
    // Una vuelta entera con la hoguera y los deseos: cada tajada dentro de la meta.
    let t0 = sim.tick;
    while (obSliceAt(t0) !== 0) t0++;
    let peor = 0;
    for (let k = 0; k < OB_SLICES; k++) {
      const tick = t0 + k * OB_PERIOD;
      (sim as unknown as { tick: number }).tick = tick;
      const s = performance.now();
      ob.tajada(tick);
      peor = Math.max(peor, performance.now() - s);
    }
    expect(peor).toBeLessThan(perfLimit(2, 5));
  }, 60_000);
});
