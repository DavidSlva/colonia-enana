/**
 * El sitio ideal (systems/sitio.ts; Ficha 14 de "Construcción" en docs/diseno.md; decisión "El sitio ideal",
 * 2026-12-22): el evaluador de la hoguera (humo, chispas, dormitorio, camas), la hoguera pedida que evita el humo
 * atrapado y los hongos y se arma con su salida de humo, la causa dicha, el plano, la tina que quedó junto a las camas,
 * el determinismo y guardar a mitad = no guardar.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { registerSystems, systemsState } from "./systems";
import { obrasOf } from "./systems/obras";
import { aireOf } from "./systems/aire";
import { stoneAgeOf } from "./systems/stoneage";
import { vistaOf, OBJ_TINA } from "./systems/vista";
import { saberOf } from "./saber";
import { evaluarSitio, mejorSitioHoguera, camasCerca, sitioOf, SITIO_BLOB } from "./systems/sitio";
import { SITIO, TINA_MOVER } from "../content/sitio";
import { PROPUESTA_HOGUERA } from "../content/obras";
import { LIMITES } from "../content/types";
import { OLOR_R } from "./elaboracion/oficios";
import { TICKS_PER_DAY } from "./calendar";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";

function days(sim: Sim, n: number): void {
  for (let k = 0; k < n * TICKS_PER_DAY; k++) sim.step();
}

/** Mapa de 40 × 40 × 3: superficie abierta, roca debajo, sin eventos. */
function roca(seed = 3, colonists = 4): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  m.version++;
  registerSystems(sim, { events: false });
  return sim;
}

function rect(sim: Sim, x0: number, y0: number, x1: number, y1: number, z: number, t: Tile): void {
  const m = sim.map;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m.setTile(m.idx(x, y, z), t);
}

function grant(sim: Sim, keys: string[]): void {
  const s = saberOf(sim)!;
  const unlocked = s.unlocked.bind(s);
  s.unlocked = (k: string) => keys.includes(k) || unlocked(k);
  s.knows = () => true;
}

describe("el evaluador de la hoguera", () => {
  it("dice qué pasa con el humo: al aire libre, por la escalera, con salida nueva o atrapado", () => {
    const sim = roca();
    const m = sim.map;
    expect(evaluarSitio(sim, "hoguera", m.idx(10, 10, 0)).causas).toContain(SITIO.humoAire);
    // Cuarto A (cerrado, sin salida, con la superficie abierta arriba): se puede abrir una chimenea.
    rect(sim, 4, 4, 8, 8, 1, Tile.Open);
    const a = evaluarSitio(sim, "hoguera", m.idx(6, 6, 1));
    expect(a.bloqueo).toBeNull();
    expect(a.salida).toBe(true);
    expect(a.causas).toContain(SITIO.humoSalida);
    expect(a.malas).toEqual([]);
    // Cuarto B (cerrado, en el nivel 2, con agua en la superficie): el humo se quedaría y la chimenea pasaría por el agua.
    rect(sim, 20, 4, 24, 8, 2, Tile.Open);
    rect(sim, 19, 3, 25, 9, 0, Tile.Water);
    const b = evaluarSitio(sim, "hoguera", m.idx(22, 6, 2));
    expect(b.bloqueo).toBeNull();
    expect(b.salida).toBe(false);
    expect(b.malas).toContain(SITIO.humoQueda);
    // Cuarto C con una escalera a la superficie: el humo sale por ella.
    rect(sim, 4, 20, 8, 24, 1, Tile.Open);
    m.setTile(m.idx(4, 20, 1), Tile.Stair);
    m.setTile(m.idx(4, 20, 0), Tile.Stair);
    const c = evaluarSitio(sim, "hoguera", m.idx(7, 23, 1));
    expect(c.causas).toContain(SITIO.humoSale(SITIO.porEscalera));
    expect(c.puntos).toBeGreaterThan(a.puntos);
    expect(a.puntos).toBeGreaterThan(b.puntos);
  });

  it("pegada a hongos o a un bancal, las chispas: la causa lo dice y el puntaje cae", () => {
    const sim = roca();
    const m = sim.map;
    m.setTile(m.idx(10, 10, 0), Tile.Fungus);
    const peg = evaluarSitio(sim, "hoguera", m.idx(11, 10, 0));
    expect(peg.malas).toContain(SITIO.chispas(SITIO.queHongos));
    const lejos = evaluarSitio(sim, "hoguera", m.idx(13, 10, 0));
    expect(lejos.malas).toEqual([]);
    expect(lejos.causas).toContain(SITIO.aSalvo(3));
    expect(lejos.puntos).toBeGreaterThan(peg.puntos);
  });

  it("lo que bloquea no puntúa: dice por qué no (suelo, paso, agua)", () => {
    const sim = roca();
    const m = sim.map;
    expect(evaluarSitio(sim, "hoguera", m.idx(5, 5, 1)).bloqueo).toBe(SITIO.no.suelo);
    rect(sim, 4, 4, 12, 4, 1, Tile.Open); // un pasillo de una casilla
    expect(evaluarSitio(sim, "hoguera", m.idx(8, 4, 1)).bloqueo).toBe(SITIO.no.paso);
    m.setTile(m.idx(20, 21, 0), Tile.Water);
    expect(evaluarSitio(sim, "hoguera", m.idx(20, 20, 0)).bloqueo).toBe(SITIO.no.agua);
  });

  it("el mejor sitio evita el humo atrapado y los hongos; empates por índice, igual dos veces", () => {
    const sim = roca();
    const m = sim.map;
    // Dos cuartos en el nivel 2: el de la izquierda bajo agua (el humo quedaría atrapado: la chimenea no puede pasar),
    // el de la derecha bajo roca seca (abrirán una salida) y con hongos en su borde.
    rect(sim, 10, 10, 14, 14, 2, Tile.Open);
    rect(sim, 9, 9, 15, 15, 0, Tile.Water);
    rect(sim, 17, 10, 21, 14, 2, Tile.Open);
    m.setTile(m.idx(19, 10, 2), Tile.Fungus);
    const r1 = mejorSitioHoguera(sim, 15, 12, 2, 6, () => true);
    const r2 = mejorSitioHoguera(sim, 15, 12, 2, 6, () => true);
    expect(r1.pos).toBe(r2.pos);
    expect(m.xOf(r1.pos)).toBeGreaterThanOrEqual(17);
    expect(r1.sitio!.malas).toEqual([]);
    expect(r1.sitio!.salida).toBe(true);
    expect(evaluarSitio(sim, "hoguera", m.idx(12, 12, 2)).malas).toContain(SITIO.humoQueda);
    // Ni pegada a los hongos.
    expect(Math.max(Math.abs(m.xOf(r1.pos) - 19), Math.abs(m.yOf(r1.pos) - 10))).toBeGreaterThan(1);
    expect(m.zOf(r1.pos)).toBe(2);
  });

  it("el plano suma o resta y se dice; sin plano, nada cambia", () => {
    const sim = roca();
    const m = sim.map;
    const i = m.idx(10, 10, 0);
    const sin = evaluarSitio(sim, "hoguera", i);
    const st = systemsState(sim)!;
    st.planoHook = (tipo, j) => (tipo === "hoguera" && j === i ? 500 : 0);
    st.planoCausaHook = () => "Según el plano: zona de cocina";
    const con = evaluarSitio(sim, "hoguera", i);
    expect(con.puntos).toBe(sin.puntos + 500);
    expect(con.causas[0]).toBe("Según el plano: zona de cocina");
    st.planoHook = () => -50;
    st.planoCausaHook = undefined;
    expect(evaluarSitio(sim, "hoguera", i).causas).toContain(SITIO.fueraPlano);
  });

  it("las causas caben en la carta (120 letras)", () => {
    const textos = [
      SITIO.humoAire, SITIO.humoGaleria, SITIO.humoSale(SITIO.porEscaleras), SITIO.humoSalida, SITIO.humoQueda,
      SITIO.chispas(SITIO.queBancal), SITIO.aSalvo(3), SITIO.dormitorio, SITIO.pegadaCama, SITIO.camasLuz(5), SITIO.camasLejos(12),
      SITIO.abrigo, SITIO.camaHumo, SITIO.tinaCamas(12), SITIO.tinaLejos, SITIO.sinBuen(SITIO.humoQueda),
      SITIO.aqui([SITIO.humoSale(SITIO.porEscaleras), SITIO.camasLuz(5)]), TINA_MOVER.causa(12), PROPUESTA_HOGUERA.causa(12, "el nivel −3", 99),
    ];
    for (const t of textos) expect(t.length, t).toBeLessThanOrEqual(LIMITES.causa);
    expect(TINA_MOVER.texto(12, "Bruniselda").length).toBeLessThanOrEqual(230);
  });
});

/** Una galería cerrada de 9 × 5 en el nivel 1 (sin salida de humo), con los enanos adentro y la hoguera al centro. */
function galeria(seed: number, colonists: number): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists });
  const m = sim.map;
  for (let i = 0; i < m.w * m.h; i++) m.tiles[i] = Tile.Open;
  for (let i = m.w * m.h; i < 3 * m.w * m.h; i++) m.tiles[i] = Tile.Rock;
  for (let y = 18; y <= 22; y++) for (let x = 16; x <= 24; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  registerSystems(sim, { events: false });
  for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(17 + (a % 7), 19 + Math.floor(a / 7), 1);
  m.version++;
  sim.stock.stone = 50;
  sim.apply({ type: "hearth", x: 20, y: 20, z: 1 });
  sim.step();
  return sim;
}

describe("la hoguera pedida", () => {
  it("elige con el evaluador, lo dice en la carta y en la tarjeta, y se arma con su salida de humo; guardar a mitad = no guardar", () => {
    const sim = galeria(5, 4);
    grant(sim, ["hogueras"]);
    const sa = stoneAgeOf(sim)!;
    const m = sim.map;
    // Hongos en el centro de la galería: la hoguera no va pegada a ellos.
    m.setTile(m.idx(20, 18, 1), Tile.Fungus);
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
    const pos = card!.lugar!;
    // El ¿Por qué? de la carta: la necesidad y el sitio (la galería no tiene salida: abrirán una).
    expect(card!.porque!.length).toBe(2);
    expect(card!.porque![1]).toMatch(/^Aquí: /);
    expect(card!.porque![1]).toContain(SITIO.humoSalida.toLowerCase());
    const s = evaluarSitio(sim, "hoguera", pos, true);
    expect(s.malas).toEqual([]);
    expect(Math.max(Math.abs(m.xOf(pos) - 20), Math.abs(m.yOf(pos) - 18))).toBeGreaterThan(1);
    const info = obrasOf(sim)!.info(pos)!;
    expect(info.porque).toEqual(s.causas);
    const buf = saveSim(sim);
    const n0 = sa.hearthPos.length;
    sim.apply({ type: "choose", card: card!.id, option: 0 });
    expect(sa.hearthPos.length).toBe(n0 + 1);
    // Lo mínimo para el estado ideal: la chimenea, en la misma obra.
    expect(aireOf(sim)!.chimeneaEn(pos)).not.toBeNull();
    days(sim, 1);
    const b = loadSim(buf);
    registerSystems(b, { events: false });
    grant(b, ["hogueras"]);
    b.apply({ type: "choose", card: card!.id, option: 0 });
    days(b, 1);
    expect(stateHash(b)).toBe(stateHash(sim));
  }, 60_000);
});

describe("la tina", () => {
  it("se pone lejos de las camas; si un nicho nuevo queda junto a ella, proponen moverla (Mover / Dejarla); guardar a mitad = no guardar", () => {
    const sim = galeria(7, 4);
    const ob = obrasOf(sim)!;
    const vi = vistaOf(sim)!;
    const m = sim.map;
    // Toda la superficie al alcance: la tina va entre 6 y 10 casillas de la hoguera (en el nivel 1 no cabe: se pone en
    // la superficie si la hoguera vieja está ahí). Aquí: una galería más grande alrededor del fuego.
    for (let y = 8; y <= 32; y++) for (let x = 8; x <= 32; x++) if (m.tiles[m.idx(x, y, 1)] === Tile.Rock) m.setTile(m.idx(x, y, 1), Tile.Open);
    stoneAgeOf(sim)!.hearthFuel[0] = 1_000_000;
    days(sim, 2);
    expect(ob.obras.length).toBeGreaterThan(0);
    const tina = vi.ponerCerca(OBJ_TINA, 6, 10, false)!;
    expect(tina).not.toBeNull();
    expect(camasCerca(sim, tina.pos, OLOR_R)).toBe(0);
    // Un jergón nuevo junto a la tina (como un nicho cavado después): mañana lo notan.
    const junto = [m.idx(m.xOf(tina.pos) + 1, m.yOf(tina.pos), 1), m.idx(m.xOf(tina.pos) - 1, m.yOf(tina.pos), 1)].find((i) => m.tiles[i] === Tile.Open && !ob.obraAt(i))!;
    const o = ob.obras[0];
    ob.mover(o.camas[0], junto);
    expect(camasCerca(sim, tina.pos, OLOR_R)).toBeGreaterThan(0);
    let card = sim.cards.find((c) => c.source === "sitio:tina");
    for (let d = 0; d < 2 && !card; d++) {
      days(sim, 1);
      card = sim.cards.find((c) => c.source === "sitio:tina");
    }
    expect(card).toBeDefined();
    expect(card!.options).toEqual(TINA_MOVER.opciones);
    expect(sitioOf(sim)!.card).toBe(card!.id);
    const buf = saveSim(sim);
    expect(sim.saveHooks.has(SITIO_BLOB)).toBe(true);
    sim.apply({ type: "choose", card: card!.id, option: 0 });
    expect(vi.objeto(OBJ_TINA)!.pos).toBe(card!.lugar);
    expect(camasCerca(sim, vi.objeto(OBJ_TINA)!.pos, OLOR_R)).toBe(0);
    days(sim, 1);
    const b = loadSim(buf);
    registerSystems(b, { events: false });
    b.apply({ type: "choose", card: card!.id, option: 0 });
    days(b, 1);
    expect(stateHash(b)).toBe(stateHash(sim));
  }, 60_000);
});

describe("costo (cimiento 7)", () => {
  it("con 500 camas: la hoguera (13 × 13) y la revisión de la tina caben de sobra en el día", async () => {
    const { perfLimit } = await import("./testing/perf");
    const { Tier } = await import("./agents");
    const sim = new Sim({ w: 128, h: 128, d: 3, seed: 7, colonists: 20 });
    const m = sim.map;
    const P = m.w * m.h;
    for (let i = 0; i < P; i++) m.tiles[i] = Tile.Open;
    for (let i = P; i < 3 * P; i++) m.tiles[i] = Tile.Rock;
    for (let y = 30; y <= 98; y++) for (let x = 30; x <= 98; x++) if (y % 3 || x === 64) m.tiles[m.idx(x, y, 1)] = Tile.Open;
    registerSystems(sim, { events: false });
    m.version++;
    const n1 = sim.freeSpotsNear(64, 64, 0, 4000);
    for (let k = 0; k < 10_000; k++) sim.spawn(n1[k % n1.length], Tier.Simple);
    sim.stock.stone = 50;
    sim.apply({ type: "hearth", x: 64, y: 64, z: 1 });
    stoneAgeOf(sim)!.hearthFuel[0] = 1_000_000;
    // 500 camas falsas repartidas por la galería (solo cuentan sus casillas).
    const ob = obrasOf(sim)!;
    const camas: number[] = [];
    for (let y = 31; y <= 98 && camas.length < 500; y += 3) for (let x = 31; x <= 98 && camas.length < 500; x += 4) camas.push(m.idx(x, y, 1));
    for (const c of camas) ob.obras.push({ camas: [c], pos: c } as unknown as (typeof ob.obras)[0]);
    ob.version++;
    const vi = vistaOf(sim)!;
    vi.ponerCerca(OBJ_TINA, 6, 10, false);
    let hog = Infinity,
      tina = Infinity;
    for (let k = 0; k < 5; k++) {
      (sim as unknown as { tick: number }).tick++;
      let t = performance.now();
      mejorSitioHoguera(sim, 64, 64, 1, 6, () => true);
      hog = Math.min(hog, performance.now() - t);
      const s = sitioOf(sim)!;
      s.card = -1;
      s.veto = 0;
      t = performance.now();
      s.dia();
      tina = Math.min(tina, performance.now() - t);
    }
    // La búsqueda de un sitio nuevo para la tina (lo que hace la revisión cuando quedó junto a camas).
    let busca = Infinity;
    for (let k = 0; k < 3; k++) {
      (sim as unknown as { tick: number }).tick++;
      const t = performance.now();
      vi.buscarLugar(OBJ_TINA);
      busca = Math.min(busca, performance.now() - t);
    }
    tina = Math.max(tina, busca);
    console.log(`[sitio] con 500 camas y 10 000 N1: la hoguera ${hog.toFixed(3)} ms, la revisión de la tina ${tina.toFixed(3)} ms (una vez por día cada una)`);
    expect(hog).toBeLessThan(perfLimit(2, 5));
    expect(tina).toBeLessThan(perfLimit(2, 5));
  }, 60_000);
});
