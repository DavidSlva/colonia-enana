/**
 * Fase 6b-3 (systems/aire.ts y lo nuevo de systems/agua-obras.ts; decisión "Fase 6b-3" en docs/decisiones.md): humo por
 * cuarto y chimenea, viento del lugar, cisterna, acequia entre niveles, desagüe, acequia embarrada, Demoler, guardado y
 * costo con 500 N0 + 10 000 N1.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile, Mark } from "./map";
import { Tier } from "./agents";
import { registerSystems, systemsState } from "./systems";
import { aguaOf } from "./systems/agua";
import { aireOf, AireObj, AIRE_BLOB, HUMO_MOLESTA, HUMO_TOS, HUMO_DIAS_PIDE, JOB_CHIMENEA, BOLSA_MAX } from "./systems/aire";
import { AguaObj, CISTERNA_CAP, CISTERNA_AREA, EMBARRA_DIAS, JOB_CISTERNA } from "./systems/agua-obras";
import { DRINK_UNITS } from "./systems/agua";
import { stoneAgeOf } from "./systems/stoneage";
import { construirOf } from "./systems/construir";
import { obrasOf } from "./systems/obras";
import { saberOf } from "./saber";
import { stateHash } from "./hash";
import { diffParts } from "./testing/guardado";
import { saveSim, loadSim } from "./save";
import { repairMaterials } from "./worldgen";
import { TICKS_PER_DAY, DAYS_PER_SEASON } from "./calendar";
import { CONTRAST_SITES } from "./testing/lugares";
import { perfLimit, mejorDe } from "./testing/perf";
import { windLevel, type SiteParams } from "./world/site";
import { generateWorld, evaluateSite, siteAt, canSettle } from "./world";
import { THOUGHT_INDEX } from "./people/data";
import { MAX_THOUGHTS } from "./people/people";

const BOSQUE = CONTRAST_SITES.bosque;
const HOUR = TICKS_PER_DAY / 24;

/** Mapa plano: superficie abierta, roca debajo. */
function flat(site: SiteParams = BOSQUE, seed = 3, size = 40, colonists = 4, d = 4): Sim {
  const sim = new Sim({ w: size, h: size, d, seed, colonists, site });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  registerSystems(sim, { events: false });
  return sim;
}

function grant(sim: Sim, ids: string[]): void {
  const s = saberOf(sim)!;
  const has = s.has.bind(s);
  s.has = (id: string) => ids.includes(id) || has(id);
  s.knows = () => true;
}

function rect(sim: Sim, x0: number, y0: number, x1: number, y1: number, z: number, t: Tile): void {
  const m = sim.map;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m.setTile(m.idx(x, y, z), t);
}

function finish(sim: Sim, t: number, a = 0): boolean {
  const st = systemsState(sim)!;
  const id = st.jobs.jobAt[t];
  if (id < 0) return false;
  const kind = st.jobs.kind[id];
  st.jobs.remove(id);
  st.jobs.custom[kind]!.complete(id, t, a);
  return true;
}

/** Una hoguera encendida en i. */
function hoguera(sim: Sim, i: number): void {
  const sa = stoneAgeOf(sim)!;
  sim.map.setTile(i, Tile.Hearth);
  sa.hearthPos.push(i);
  sa.hearthFuel.push(1_000_000);
}

/** Avanza n horas del aire (sin el resto de la partida). */
function horas(sim: Sim, n: number): void {
  const ai = aireOf(sim)!;
  for (let k = 0; k < n; k++) {
    sim.tick += HOUR;
    ai.hora();
  }
}

/** Cuarto cerrado de 5×4 en el nivel −2 con una hoguera, unido a la superficie por un pozo de escaleras lejos. */
function cuarto() {
  const sim = flat(BOSQUE, 5, 40, 4, 5);
  const m = sim.map;
  rect(sim, 10, 10, 14, 13, 2, Tile.Open);
  hoguera(sim, m.idx(12, 11, 2));
  return { sim, m, ai: aireOf(sim)!, piso: m.idx(11, 12, 2) };
}

describe("humo y chimenea", () => {
  it("una hoguera en un cuarto cerrado junta humo; la tarjeta, el velo y un pensamiento lo dicen", () => {
    const { sim, ai, piso } = cuarto();
    const b = ai.bolsaDe(piso)!;
    expect(b).not.toBeNull();
    expect(b.tiles.length).toBe(20);
    horas(sim, 40);
    const h = ai.humoEn(piso);
    expect(h).toBeGreaterThanOrEqual(HUMO_TOS);
    const info = ai.tileInfo(piso)!;
    expect(info.humo!.nivel).toBe(3);
    expect(info.humo!.text).toMatch(/Humo: cargado/);
    expect(info.humo!.text).toMatch(/sin salida/);
    // El velo cubre las 20 casillas del cuarto en el dibujo del nivel −2.
    const o = ai.objetos(2);
    let velo = 0;
    for (let k = 0; k < o.length; k += 4) if (o[k] === AireObj.Humo) velo++;
    expect(velo).toBe(20);
    // Quien está adentro tose.
    sim.agents.pos[0] = piso;
    const pid = sim.agents.nameId[0];
    sim.tick = Math.ceil(sim.tick / (HOUR * 3)) * HOUR * 3 - HOUR;
    horas(sim, 1);
    const thT = (sim.people as unknown as { thT: Uint16Array }).thT;
    const tos = THOUGHT_INDEX.get("tos_humo")! + 1;
    expect(Array.from(thT.subarray(pid * MAX_THOUGHTS, (pid + 1) * MAX_THOUGHTS))).toContain(tos);
    // La calidad del cuarto lo resta.
    const q = obrasOf(sim)!.calidad(piso);
    expect(q?.causas.some((c) => c.includes("humo"))).toBe(true);
  });

  it("una galería grande y abierta no junta humo", () => {
    const sim = flat(BOSQUE, 6, 40, 4, 4);
    const m = sim.map;
    rect(sim, 2, 2, 37, 10, 1, Tile.Open); // más de BOLSA_MAX casillas
    hoguera(sim, m.idx(5, 5, 1));
    const ai = aireOf(sim)!;
    expect(36 * 9).toBeGreaterThan(BOLSA_MAX);
    expect(ai.bolsaDe(m.idx(6, 6, 1))).toBeNull();
    horas(sim, 48);
    expect(ai.humoEn(m.idx(6, 6, 1))).toBe(0);
    expect(ai.tileInfo(m.idx(6, 6, 1))).toBeNull();
  });

  it("la colonia abre sola una chimenea con su causa; hecha, el humo se va por ella y sale arriba como pluma", () => {
    const { sim, m, ai, piso } = cuarto();
    horas(sim, 24);
    expect(ai.humoEn(piso)).toBeGreaterThanOrEqual(HUMO_MOLESTA);
    for (let d = 0; d < HUMO_DIAS_PIDE; d++) ai.dia();
    expect(ai.chim.length).toBe(1);
    const c = ai.chim[0];
    expect(c.auto).toBe(1);
    expect(c.porque).toMatch(/dos días con humo/);
    expect(ai.chimeneaEn(c.pos)).toEqual({ hecha: 0, depth: 2 });
    const st = systemsState(sim)!;
    expect(st.jobs.kind[st.jobs.jobAt[c.pos]]).toBe(JOB_CHIMENEA);
    expect(ai.tileInfo(c.pos)!.chimenea!.state).toBe("obra");
    // Se cava nivel por nivel.
    expect(finish(sim, c.pos)).toBe(true);
    expect(ai.chim[0].done).toBe(1);
    expect(finish(sim, c.pos)).toBe(true);
    expect(ai.chim[0].done).toBe(2);
    expect(ai.tileInfo(c.pos)!.chimenea!.state).toBe("hecha");
    // Mientras sale, la superficie muestra la pluma sobre la chimenea.
    const top = ai.objetos(0);
    let pluma = false;
    for (let k = 0; k < top.length; k += 4) if (top[k] === AireObj.Pluma && top[k + 1] === m.xOf(c.pos) && top[k + 2] === m.yOf(c.pos)) pluma = true;
    expect(pluma).toBe(true);
    // El humo baja hasta irse, aun con la hoguera encendida.
    horas(sim, 48);
    expect(ai.humoEn(piso)).toBeLessThan(HUMO_MOLESTA);
    expect(ai.humoEn(piso)).toBe(0);
  });

  it("con \"Preguntan\" la pide con carta; \"Dejarlo así\" no la repite, y Demoler la quita y tampoco se repite", () => {
    const { sim, ai, piso } = cuarto();
    obrasOf(sim)!.autonomia = 0;
    horas(sim, 24);
    for (let d = 0; d < HUMO_DIAS_PIDE; d++) ai.dia();
    const card = sim.cards.find((k) => k.id === ai.card)!;
    expect(card.title).toBe("Un cuarto junta humo");
    expect(card.cause).toBeTruthy();
    sim.apply({ type: "choose", card: card.id, option: 1 });
    expect(ai.chim.length).toBe(0);
    ai.dia();
    expect(ai.chim.length).toBe(0);
    expect(sim.cards.some((k) => k.title === "Un cuarto junta humo" && k.id !== card.id)).toBe(false);
    void piso;
  });

  it("el jugador abre una chimenea con el menú; Demoler la quita (al instante si no empezó)", () => {
    const { sim, m, ai } = cuarto();
    const p = m.idx(13, 12, 2);
    sim.apply({ type: "aire", act: "chimenea", x: 13, y: 12, z: 2 });
    expect(ai.chimeneaEn(p)).toEqual({ hecha: 0, depth: 2 });
    const co = construirOf(sim)!;
    const r = co.queDemoler(p);
    expect(typeof r === "string" ? r : r.tipo).toBe("chimenea");
    sim.apply({ type: "construir", act: "demoler", x0: 13, y0: 12, x1: 13, y1: 12, z: 2 });
    expect(ai.chimeneaEn(p)).toBeNull();
    // Hecha: se marca Demoler y la quita un colono.
    sim.apply({ type: "aire", act: "chimenea", x: 13, y: 12, z: 2 });
    finish(sim, p);
    finish(sim, p);
    sim.apply({ type: "construir", act: "demoler", x0: 13, y0: 12, x1: 13, y1: 12, z: 2 });
    expect(m.marks[p]).toBe(Mark.Quitar);
    co.demolido(p, 0);
    expect(ai.chimeneaEn(p)).toBeNull();
    // No se abre en la superficie ni bajo agua.
    expect(ai.chimeneaWhyNot(m.idx(5, 5, 0))).toMatch(/superficie/);
    m.setTile(m.idx(11, 11, 0), Tile.Water);
    expect(ai.chimeneaWhyNot(m.idx(11, 11, 2))).toMatch(/agua/);
  });

  it("una escalera que sube a la superficie hace de tiro", () => {
    const sim = flat(BOSQUE, 8, 40, 4, 4);
    const m = sim.map;
    rect(sim, 10, 10, 13, 13, 1, Tile.Open);
    m.setTile(m.idx(10, 10, 0), Tile.Stair);
    m.setTile(m.idx(10, 10, 1), Tile.Stair);
    hoguera(sim, m.idx(12, 12, 1));
    horas(sim, 72);
    expect(aireOf(sim)!.humoEn(m.idx(11, 11, 1))).toBe(0);
  });
});

describe("viento", () => {
  it("la tarjeta de elegir lugar muestra el mismo número que usa la simulación", () => {
    const w = generateWorld(2026, 48, 32);
    let n = 0;
    for (let y = 2; y < w.h && n < 20; y += 5)
      for (let x = 3; x < w.w && n < 20; x += 7) {
        if (!canSettle(w, x, y)) continue;
        const ev = evaluateSite(w, x, y);
        expect(ev.viento!.level).toBe(windLevel(siteAt(w, x, y)));
        n++;
      }
    expect(n).toBeGreaterThan(5);
  });

  it("el viento del día se mueve como mucho uno del del lugar y queda entre 0 y 3", () => {
    const sim = flat(CONTRAST_SITES.desierto ?? BOSQUE, 4);
    const ai = aireOf(sim)!;
    const base = windLevel(sim.site);
    const seen = new Set<number>();
    for (let d = 0; d < 120; d++) {
      sim.tick = d * TICKS_PER_DAY;
      const v = ai.vientoHoy();
      expect(Math.abs(v - base)).toBeLessThanOrEqual(1);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(3);
      seen.add(v);
    }
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe("cisterna", () => {
  it("junta lluvia, se bebe de ella hasta vaciarse y se quita con Demoler", () => {
    const sim = flat(BOSQUE, 11);
    const m = sim.map;
    const ob = aguaOf(sim)!.obras;
    const p = m.idx(20, 20, 0);
    // Sin "Barro cocido", dice por qué.
    expect(ob.cisternaWhyNot(p)).toMatch(/Barro cocido/);
    grant(sim, ["barro"]);
    expect(ob.cisternaWhyNot(m.idx(20, 20, 1))).toMatch(/superficie/);
    sim.apply({ type: "agua", act: "cisterna", x: 20, y: 20, z: 0, on: true });
    const st = systemsState(sim)!;
    expect(st.jobs.kind[st.jobs.jobAt[p]]).toBe(JOB_CISTERNA);
    finish(sim, p);
    expect(ob.cisternaEn(p)).toEqual({ hecha: true });
    // Llueve: se llena en unos días (primavera).
    const aq = aguaOf(sim)!;
    expect(aq.lluviaDia()).toBeGreaterThan(0);
    for (let d = 0; d < DAYS_PER_SEASON; d++) {
      sim.tick += TICKS_PER_DAY;
      ob.day();
    }
    expect(ob.cisternas[0].agua).toBe(CISTERNA_CAP);
    let o = ob.objetos(0);
    let e = -1;
    for (let k = 0; k < o.length; k += 4) if (o[k] === AguaObj.Cisterna) e = o[k + 3];
    expect(e).toBe(3);
    // Se bebe: un punto de beber que se vacía con el uso.
    let pts = 0;
    ob.cisternaPoints(() => pts++);
    expect(pts).toBe(1);
    let tragos = 0;
    while (ob.beberCisterna(0)) tragos++;
    expect(tragos).toBeGreaterThan(100);
    expect(ob.beberCisterna(0)).toBe(false);
    pts = 0;
    ob.cisternaPoints(() => pts++);
    expect(pts).toBe(0);
    o = ob.objetos(0);
    for (let k = 0; k < o.length; k += 4) if (o[k] === AguaObj.Cisterna) e = o[k + 3];
    expect(e).toBe(1);
    expect(ob.tileInfo(p)!.cisterna!.text).toMatch(/vacía/);
    // Demoler la quita.
    sim.apply({ type: "construir", act: "demoler", x0: 20, y0: 20, x1: 20, y1: 20, z: 0 });
    expect(m.marks[p]).toBe(Mark.Quitar);
    construirOf(sim)!.demolido(p, 0);
    expect(ob.cisternaEn(p)).toBeNull();
  });

  it("en el desierto, quien está lejos del agua bebe de la cisterna en la pasada del día y la vacía", () => {
    const site = CONTRAST_SITES.desierto;
    const sim = flat(site, 12, 40, 4);
    const m = sim.map;
    rect(sim, 2, 2, 3, 3, 0, Tile.Water); // una charca chica lejos, aparte
    rect(sim, 4, 2, 4, 3, 0, Tile.Rock); // separada por roca
    for (let y = 0; y < m.h; y++) m.setTile(m.idx(5, y, 0), Tile.Rock);
    grant(sim, ["barro"]);
    const ob = aguaOf(sim)!.obras;
    const p = m.idx(20, 20, 0);
    ob.setCisterna(p, true);
    finish(sim, p);
    ob.cisternas[0].agua = 100;
    const aq = aguaOf(sim)!;
    sim.tick += TICKS_PER_DAY;
    const lluvia = aq.lluviaDia() * CISTERNA_AREA;
    aq.day();
    const alive = sim.agents.livingDetailed();
    expect(ob.cisternas[0].beben).toBe(alive);
    expect(ob.cisternas[0].agua).toBe(100 - alive * DRINK_UNITS + lluvia);
  });
});

describe("acequia entre niveles, desagüe y acequia embarrada", () => {
  it("una acequia baja por una grieta bajo el final de otra y lleva su agua", () => {
    const sim = flat(BOSQUE, 13, 40, 4);
    const m = sim.map;
    grant(sim, ["acequia"]);
    rect(sim, 4, 4, 8, 8, 0, Tile.Water);
    sim.apply({ type: "canal", x0: 9, y0: 6, x1: 14, y1: 6, z: 0 });
    const ob = aguaOf(sim)!.obras;
    expect(ob.acequias.length).toBe(1);
    for (const t of ob.acequias[0].tiles) finish(sim, t);
    // Abajo, en el nivel −1, una galería bajo el final.
    rect(sim, 14, 6, 20, 6, 1, Tile.Open);
    expect(ob.origenAlto(m.idx(14, 6, 1))).toBe(m.idx(14, 6, 0));
    sim.apply({ type: "canal", x0: 14, y0: 6, x1: 20, y1: 6, z: 1 });
    expect(ob.acequias.length).toBe(2);
    for (const t of ob.acequias[1].tiles) finish(sim, t);
    const info = ob.tileInfo(m.idx(18, 6, 1))!;
    expect(info.acequia!.state).toBe("agua");
    expect(info.acequia!.text).toMatch(/baja de la acequia de arriba/);
    const o = ob.objetos(1);
    let caida = -1;
    for (let k = 0; k < o.length; k += 4) if (o[k] === AguaObj.Caida) caida = o[k + 3];
    expect(caida).toBe(1);
    // Un huerto abajo toma esa agua.
    expect(aguaOf(sim)!.fuenteAgua(m.idx(19, 7, 1))?.via).toBe("acequia");
    // El agua no sube: no se traza desde abajo hacia una acequia que no existe arriba.
    rect(sim, 25, 10, 30, 10, 1, Tile.Open);
    sim.apply({ type: "canal", x0: 25, y0: 10, x1: 30, y1: 10, z: 1 });
    expect(ob.acequias.length).toBe(2);
  });

  it("también baja junto a una escalera", () => {
    const sim = flat(BOSQUE, 14, 40, 4);
    const m = sim.map;
    grant(sim, ["acequia"]);
    rect(sim, 4, 4, 8, 8, 0, Tile.Water);
    sim.apply({ type: "canal", x0: 9, y0: 6, x1: 12, y1: 6, z: 0 });
    const ob = aguaOf(sim)!.obras;
    for (const t of ob.acequias[0].tiles) finish(sim, t);
    m.setTile(m.idx(13, 6, 0), Tile.Stair);
    m.setTile(m.idx(13, 6, 1), Tile.Stair);
    rect(sim, 14, 6, 18, 6, 1, Tile.Open);
    sim.apply({ type: "canal", x0: 14, y0: 6, x1: 18, y1: 6, z: 1 });
    expect(ob.acequias.length).toBe(2);
    for (const t of ob.acequias[1].tiles) finish(sim, t);
    expect(ob.tileInfo(m.idx(16, 6, 1))!.acequia!.state).toBe("agua");
  });

  it("ninguna galería anegada queda sin salida: un desagüe saca el agua de una filtración tapada", () => {
    const sim = flat(BOSQUE, 15);
    const m = sim.map;
    rect(sim, 4, 4, 8, 8, 0, Tile.Water);
    rect(sim, 9, 6, 20, 6, 1, Tile.Open);
    const under = m.idx(8, 6, 1);
    const ob = aguaOf(sim)!.obras;
    sim.apply({ type: "agua", act: "picar", x: 8, y: 6, z: 1 });
    m.setTile(under, Tile.Open);
    m.marks[under] = Mark.None;
    ob.dug(under);
    for (let h = 0; h < 3; h++) {
      sim.tick += HOUR;
      ob.hora();
    }
    const br = ob.brechas[0];
    const mojadas = br.flooded.length;
    expect(mojadas).toBeGreaterThan(2);
    // Se deja de llenar (tapada o la cuenca bajó): el agua queda, pero la tarjeta ofrece el desagüe.
    br.active = 0;
    for (let h = 0; h < 2; h++) {
      sim.tick += HOUR;
      ob.hora();
    }
    expect(ob.brechas.length).toBe(1);
    const wet = br.flooded.find((t) => m.tiles[t] === Tile.Water)!;
    expect(ob.tileInfo(wet)!.desague!.can).toBe(true);
    sim.apply({ type: "agua", act: "desague", x: m.xOf(wet), y: m.yOf(wet), z: 1 });
    expect(br.drain).toBe(1);
    expect(finish(sim, br.drainAt!)).toBe(true);
    expect(br.drain).toBe(2);
    for (let h = 0; h < 10; h++) {
      sim.tick += HOUR;
      ob.hora();
    }
    for (let x = 8; x <= 20; x++) expect(m.tiles[m.idx(x, 6, 1)]).toBe(Tile.Open);
    expect(ob.brechas.length).toBe(0);
  });

  it("sin nadie que sepa \"Acequia de piedra\", la acequia se embarra de a un tramo y nadie la limpia", () => {
    const sim = flat(BOSQUE, 16);
    grant(sim, ["acequia"]);
    rect(sim, 4, 4, 8, 8, 0, Tile.Water);
    sim.apply({ type: "canal", x0: 9, y0: 6, x1: 14, y1: 6, z: 0 });
    const ob = aguaOf(sim)!.obras;
    for (const t of ob.acequias[0].tiles) finish(sim, t);
    // Se olvida.
    const s = saberOf(sim)!;
    s.has = (id: string) => id !== "acequia" && id !== "barro";
    for (let d = 0; d < EMBARRA_DIAS * 2; d++) {
      sim.tick += TICKS_PER_DAY;
      ob.day();
    }
    const c = ob.acequias[0];
    expect(c.built.filter((v) => !v).length).toBe(2);
    const last = c.tiles[c.tiles.length - 1];
    expect(ob.tileInfo(last)!.acequia!.text).toMatch(/Embarrada/);
    const st = systemsState(sim)!;
    expect(st.jobs.jobAt[last]).toBe(-1);
  });
});

describe("guardado y costo", () => {
  it("guardar a mitad (humo, chimenea en obra, cisterna, acequia que baja) y seguir = no guardar", () => {
    const make = () => {
      const sim = flat(BOSQUE, 21, 40, 4, 5);
      const m = sim.map;
      rect(sim, 10, 10, 14, 13, 2, Tile.Open);
      hoguera(sim, m.idx(12, 11, 2));
      rect(sim, 4, 4, 8, 8, 0, Tile.Water);
      grant(sim, ["barro", "acequia"]);
      sim.apply({ type: "agua", act: "cisterna", x: 25, y: 25, z: 0, on: true });
      sim.apply({ type: "canal", x0: 9, y0: 6, x1: 14, y1: 6, z: 0 });
      repairMaterials(m, m, sim.seed, BOSQUE);
      return sim;
    };
    const step = (sim: Sim, n: number) => {
      for (let k = 0; k < n; k++) sim.step();
    };
    const a = make();
    step(a, TICKS_PER_DAY * 4);
    const b = make();
    step(b, TICKS_PER_DAY * 2 + 37);
    expect(aireOf(b)!.humo.size).toBeGreaterThan(0);
    const c = loadSim(saveSim(b));
    registerSystems(c, { events: false });
    grant(c, ["barro", "acequia"]);
    expect(diffParts(b, c)).toEqual([]);
    expect(c.restoreBlobs?.[AIRE_BLOB]).toBeUndefined();
    step(c, TICKS_PER_DAY * 2 - 37);
    expect(stateHash(c)).toBe(stateHash(a));
    expect(aireOf(a)!.chim.length).toBeGreaterThan(0);
  }, 120_000);

  it("mirar el aire (velo, tarjetas, calidad) no cambia la partida", () => {
    const a = cuarto();
    const b = cuarto();
    for (let t = 0; t < TICKS_PER_DAY * 3; t++) {
      a.sim.step();
      b.sim.step();
      if (t % 40 === 0) {
        b.ai.objetos(2);
        b.ai.objetos(0);
        b.ai.tileInfo(b.piso);
        obrasOf(b.sim)!.calidad(b.piso);
      }
    }
    expect(stateHash(b.sim)).toBe(stateHash(a.sim));
  }, 60_000);

  it("una partida sin el bloque del aire carga y empieza sin humo ni chimeneas", () => {
    const sim = flat();
    const buf = saveSim(sim);
    const c = loadSim(buf);
    delete c.restoreBlobs?.[AIRE_BLOB];
    registerSystems(c, { events: false });
    expect(aireOf(c)!.humo.size).toBe(0);
    expect(aireOf(c)!.chim.length).toBe(0);
    expect(THOUGHT_INDEX.has("humo") && THOUGHT_INDEX.has("tos_humo")).toBe(true);
  });

  it("la hora del humo y el día del aire con 500 N0 y 10 000 N1 (128×128×10, 40 cuartos con hoguera)", () => {
    // La escena es determinista: si la máquina cargada frena la corrida, se arma otra igual (hasta tres) y de cada
    // cifra cuenta la mejor (COSTO-01). Los topes no cambian.
    // Meta: media ≤ 0,5 ms y máximo ≤ 8 ms por tick; la hora del humo corre una vez cada 50 ticks.
    const topes = { perHour: perfLimit(0.5), perHourMiss: perfLimit(1.5), worst: perfLimit(8) };
    let humo = 0, chim = 0;
    const r = mejorDe(topes, () => {
      const sim = new Sim({ w: 128, h: 128, d: 10, seed: 7, colonists: 0, site: BOSQUE });
      const m = sim.map;
      for (let z = 1; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = Tile.Rock;
      // 40 cuartos cerrados de 6×6 con su hoguera, en los niveles −1 a −4; los N0 viven adentro.
      const rooms: number[] = [];
      for (let k = 0; k < 40; k++) {
        const z = 1 + (k % 4);
        const x0 = 4 + (Math.floor(k / 4) % 10) * 12,
          y0 = 4 + Math.floor(k / 40) * 12 + (k % 4) * 20;
        for (let y = y0; y < y0 + 6; y++) for (let x = x0; x < x0 + 6; x++) m.tiles[m.idx(x, y, z)] = Tile.Open;
        rooms.push(m.idx(x0 + 2, y0 + 2, z));
      }
      for (let k = 0; k < 500; k++) {
        const r = rooms[k % 40];
        sim.spawn(r + 1 + (Math.floor(k / 40) % 3) * m.w);
      }
      for (let k = 0; k < 10_000; k++) {
        const i = m.idx(10 + (k % 100), 10 + Math.floor(k / 100), 0);
        m.tiles[i] = Tile.Open;
        sim.spawn(i, Tier.Simple);
      }
      registerSystems(sim, { events: false });
      for (const r of rooms) hoguera(sim, r);
      const ai = aireOf(sim)!;
      horas(sim, 5); // calienta
      const N = 24 * 20;
      let worst = 0;
      const t0 = performance.now();
      for (let k = 0; k < N; k++) {
        const s = performance.now();
        sim.tick += HOUR;
        ai.hora();
        if (k % 24 === 0) ai.dia();
        const tot = performance.now() - s;
        worst = Math.max(worst, tot);
      }
      const perHour = (performance.now() - t0) / N;
      // El peor caso: el mapa cambia cada hora (se rehace la caché de cuartos).
      const t1 = performance.now();
      for (let k = 0; k < 48; k++) {
        m.version++;
        sim.tick += HOUR;
        ai.hora();
      }
      const perHourMiss = (performance.now() - t1) / 48;
      humo = ai.humo.size;
      chim = ai.chim.length;
      return { perHour, perHourMiss, worst };
    });
    console.log(`[perf] aire: 40 cuartos, ${humo} con humo, ${chim} chimeneas; hora ${r.perHour.toFixed(3)} ms (peor ${r.worst.toFixed(2)} ms), con el mapa cambiado ${r.perHourMiss.toFixed(3)} ms`);
    expect(humo).toBeGreaterThan(0);
    expect(r.perHour).toBeLessThan(topes.perHour);
    expect(r.perHourMiss).toBeLessThan(topes.perHourMiss);
    expect(r.worst).toBeLessThan(topes.worst);
  }, 60_000);
});
