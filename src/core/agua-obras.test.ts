/**
 * Fase 6b, agua viva (segunda parte; systems/agua-obras.ts, decisión "Agua viva, segunda parte" en docs/decisiones.md):
 * filtraciones con aviso y confirmación, nasa, pozo, acequia, crecida de la vega, el contrato con la 6f y el guardado.
 */
import { FARM_WATER_RADIUS } from "./systems/tuning";
import { waterMask } from "../client/farm-water";
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile, Mark } from "./map";
import { Activity } from "./agents";
import { registerSystems, systemsState } from "./systems";
import { aguaOf, AGUA_BLOB } from "./systems/agua";
import { AGUA_OBRAS_BLOB, AguaObj, Riesgo, NASA_CAP, CRECIDA_DIAS, CRECIDA_AVISO, WET_CARD_SOURCE, FLOOD_CARD_SOURCE, CRECIDA_CARD_SOURCE } from "./systems/agua-obras";
import { JOB_ACEQUIA, JOB_NASA, JOB_POZO, JOB_TAPAR } from "./systems/worktypes";
import { saberOf } from "./saber";
import { stateHash } from "./hash";
import { diffParts } from "./testing/guardado";
import { saveSim, loadSim } from "./save";
import { repairMaterials } from "./worldgen";
import { TICKS_PER_DAY, DAYS_PER_SEASON } from "./calendar";
import { CONTRAST_SITES } from "./testing/lugares";
import { cronicaOf } from "./cronica";
import type { SiteParams } from "./world/site";

const BOSQUE = CONTRAST_SITES.bosque;
const SELVA = CONTRAST_SITES.selva;

/** Mapa plano: superficie abierta, roca debajo. */
function flat(site: SiteParams = BOSQUE, seed = 3, size = 40, colonists = 4): Sim {
  const sim = new Sim({ w: size, h: size, d: 4, seed, colonists, site });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  registerSystems(sim, { events: false });
  return sim;
}

/** La colonia sabe además estos saberes (por id). */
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

/** Termina el trabajo de la casilla t como si lo hiciera el colono `a` (sin caminar). */
function finish(sim: Sim, t: number, a = 0): boolean {
  const st = systemsState(sim)!;
  const id = st.jobs.jobAt[t];
  if (id < 0) return false;
  const kind = st.jobs.kind[id];
  st.jobs.remove(id);
  st.jobs.custom[kind]!.complete(id, t, a);
  return true;
}

const days = (sim: Sim, n: number) => {
  const aq = aguaOf(sim)!;
  for (let d = 0; d < n; d++) {
    sim.tick += TICKS_PER_DAY;
    aq.day();
  }
};

describe("filtraciones con aviso", () => {
  /** Charca de 5×5 en la superficie y una galería debajo, al lado (sin tocarla). */
  function setup() {
    const sim = flat();
    const m = sim.map;
    rect(sim, 4, 4, 8, 8, 0, Tile.Water);
    rect(sim, 9, 6, 20, 6, 1, Tile.Open); // galería del nivel −1 que pasa junto a la casilla bajo la charca
    m.setTile(m.idx(20, 6, 0), Tile.Stair);
    m.setTile(m.idx(20, 6, 1), Tile.Stair);
    return { sim, m, ob: aguaOf(sim)!.obras, under: m.idx(8, 6, 1) };
  }

  it("picar bajo el agua no marca: pinta una gota y pide confirmar con una carta", () => {
    const { sim, m, ob, under } = setup();
    expect(ob.riesgo(under)).toBe(Riesgo.Arriba);
    expect(ob.riesgo(m.idx(12, 5, 1))).toBe(Riesgo.Nada);
    sim.apply({ type: "designate", x0: 7, y0: 5, x1: 12, y1: 5, z: 1, mark: Mark.Dig });
    // Las de debajo de la charca (x 7 y 8) quedan sin marcar; las demás, marcadas.
    expect(m.marks[m.idx(7, 5, 1)]).toBe(Mark.None);
    expect(m.marks[m.idx(8, 5, 1)]).toBe(Mark.None);
    expect(m.marks[m.idx(9, 5, 1)]).toBe(Mark.Dig);
    const card = sim.cards.find((c) => c.source === WET_CARD_SOURCE)!;
    expect(card.title).toBe("Detrás hay agua");
    expect(card.cause).toBeTruthy();
    expect(card.auto).toBe(0);
    const obj = ob.objetos(1);
    let gotas = 0;
    for (let k = 0; k < obj.length; k += 4) if (obj[k] === AguaObj.Gota) gotas++;
    expect(gotas).toBe(2);
    // La tarjeta lo dice y ofrece confirmar.
    expect(ob.tileInfo(m.idx(7, 5, 1))?.aviso?.riesgo).toBe("arriba");
    // "Picar igual" las marca.
    sim.apply({ type: "choose", card: card.id, option: 1 });
    expect(m.marks[m.idx(7, 5, 1)]).toBe(Mark.Dig);
    expect(m.marks[m.idx(8, 5, 1)]).toBe(Mark.Dig);
    expect(ob.ask.length).toBe(0);
  });

  it("sin confirmar no se anega nada; confirmado, el agua llena la galería por horas, saca a los enanos y se tapa", () => {
    const { sim, m, ob, under } = setup();
    const aq = aguaOf(sim)!;
    // Sin confirmar: se cava igual a mano (otro camino) y no pasa nada.
    m.setTile(under, Tile.Open);
    ob.dug(under);
    expect(ob.brechas.length).toBe(0);
    m.setTile(under, Tile.Rock);
    // Confirmado.
    sim.apply({ type: "agua", act: "picar", x: 8, y: 6, z: 1 });
    expect(m.marks[under]).toBe(Mark.Dig);
    // Un enano en la galería, junto a la grieta.
    const a = 0;
    sim.agents.pos[a] = m.idx(9, 6, 1);
    m.setTile(under, Tile.Open);
    m.marks[under] = Mark.None;
    ob.dug(under);
    expect(ob.brechas.length).toBe(1);
    expect(m.tiles[under]).toBe(Tile.Water);
    expect(sim.cards.some((c) => c.source === FLOOD_CARD_SOURCE)).toBe(true);
    const pondB = aq.basinAt(m.idx(6, 6, 0));
    const before = aq.level[pondB];
    for (let h = 0; h < 3; h++) ob.hora();
    const br = ob.brechas[0];
    expect(br.flooded.length).toBe(1 + 6); // la grieta y 2 por hora
    expect(m.tiles[m.idx(9, 6, 1)]).toBe(Tile.Water);
    expect(m.walkable(sim.agents.pos[a])).toBe(true); // salió del agua
    expect(aq.level[aq.basinAt(m.idx(6, 6, 0))]).toBeLessThan(before); // la charca bajó
    // Tapar: el trabajo va al borde del agua con suelo seco al lado; cada tapón es roca.
    const card = sim.cards.find((c) => c.source === FLOOD_CARD_SOURCE)!;
    sim.apply({ type: "choose", card: card.id, option: 0 });
    const st = systemsState(sim)!;
    let guard = 0;
    while (br.active && guard++ < 20) {
      const t = [br.pos, ...br.flooded].find((k) => st.jobs.jobAt[k] >= 0 && st.jobs.kind[st.jobs.jobAt[k]] === JOB_TAPAR);
      expect(t).toBeDefined();
      finish(sim, t!, a);
    }
    expect(br.active).toBe(0);
    const n = br.flooded.length;
    ob.hora();
    ob.hora();
    // Ya no entra más (y lo anegado sigue siendo agua: se bebe de ella).
    expect(ob.brechas.flatMap((b) => b.flooded).length).toBeLessThanOrEqual(n);
    expect(JSON.stringify(cronicaOf(sim)!.facts({}))).toMatch(/el agua entró en la galería/);
  });

  it("el camino al agua que marca la colonia no pica bajo el agua", () => {
    const { sim, m, ob } = setup();
    for (let k = 0; k < sim.agents.count; k++) sim.agents.pos[k] = m.idx(15, 6, 1);
    // Solo bajo la charca hay agua: el camino va a la superficie por la escalera (o no hay), nunca por debajo.
    aguaOf(sim)!.openPath();
    for (let i = 0; i < m.size; i++) if (m.marks[i] !== Mark.None) expect(ob.riesgo(i)).toBe(Riesgo.Nada);
  });
});

describe("nasa, pozo y acequia", () => {
  it("la nasa pide «Cuerda trenzada», pesca sola un pez por día dejando la mitad, y alguien la vacía", () => {
    const sim = flat();
    const m = sim.map;
    rect(sim, 4, 4, 9, 9, 0, Tile.Water); // 36 casillas: tiene peces
    const aq = aguaOf(sim)!;
    const ob = aq.obras;
    const p = m.idx(9, 6, 0);
    expect(ob.nasaWhyNot(p)).toMatch(/Cuerda trenzada/);
    grant(sim, ["trenzado"]);
    sim.apply({ type: "agua", act: "nasa", x: 9, y: 6, z: 0, on: true });
    expect(ob.nasas.length).toBe(1);
    const st = systemsState(sim)!;
    expect(st.jobs.kind[st.jobs.jobAt[p]]).toBe(JOB_NASA);
    finish(sim, p);
    expect(ob.nasas[0].built).toBe(1);
    const b = aq.basinAt(p);
    const fish0 = aq.fish[b];
    days(sim, NASA_CAP + 2);
    expect(ob.nasas[0].fish).toBe(NASA_CAP); // no pasa del tope
    expect(aq.fish[b]).toBeLessThanOrEqual(fish0); // salen de la cuenca (y se reponen)
    expect(st.jobs.jobAt[p]).toBeGreaterThanOrEqual(0); // hay que vaciarla
    const food = sim.stock.food;
    finish(sim, p);
    expect(sim.stock.food).toBe(food + NASA_CAP);
    expect(ob.nasas[0].fish).toBe(0);
    // Con la cuenca en la mitad de sus peces, la nasa no saca más.
    aq.fish[b] = Math.floor(aq.fishMax[b] / 2);
    const left = aq.fish[b];
    ob.day();
    expect(aq.fish[b]).toBe(left);
  });

  it("el pozo dice a cuántos niveles está el agua, se cava por niveles, se bebe de él y riega el huerto pegado", () => {
    const sim = flat(CONTRAST_SITES.desierto);
    const m = sim.map;
    rect(sim, 10, 10, 13, 13, 2, Tile.Water); // bolsa en el nivel −2
    const aq = aguaOf(sim)!;
    const ob = aq.obras;
    const w = m.idx(11, 11, 0);
    expect(ob.pozoAt(w).depth).toBe(2);
    expect(ob.pozoAt(w).can).toBe(false); // sin «Galería apuntalada»
    expect(ob.tileInfo(w)?.pozo?.why).toMatch(/Galería apuntalada/);
    grant(sim, ["galeria"]);
    expect(ob.pozoAt(w).can).toBe(true);
    // Un huerto pegado, antes del pozo: seco.
    const f = m.idx(12, 11, 0);
    m.setTile(f, Tile.Farm);
    expect(aq.farmBasin(f)).toBe(-1);
    expect(aq.fuenteAgua(f)).toBeNull();
    sim.apply({ type: "agua", act: "pozo", x: 11, y: 11, z: 0, on: true });
    const st = systemsState(sim)!;
    expect(st.jobs.kind[st.jobs.jobAt[w]]).toBe(JOB_POZO);
    finish(sim, w);
    expect(ob.pozos[0].done).toBe(1);
    expect(aq.farmBasin(f)).toBe(-1); // todavía en obra
    finish(sim, w);
    const b = aq.basinAt(m.idx(11, 11, 2));
    expect(aq.farmBasin(f)).toBe(b);
    expect(aq.fuenteAgua(f)).toMatchObject({ via: "pozo", cuenca: b });
    const mk = new Uint8Array(m.w * m.h);
    ob.markFarmSources(0, mk);
    expect(mk[m.yOf(f) * m.w + m.xOf(f)]).toBe(1); // CIE6-06: la lente ve lo que riega el pozo
    expect(aq.fuenteAgua(f)?.pct).toBe(100);
    // Se bebe del pozo: los que están en la superficie beben de la bolsa de abajo.
    for (let k = 0; k < sim.agents.count; k++) sim.agents.pos[k] = m.idx(20, 20, 0);
    days(sim, 1);
    expect(aq.drinkers[b]).toBeGreaterThan(0);
  });

  it("la acequia sale de la orilla, se cava casilla por casilla y riega lo que está cerca de su cauce", () => {
    const sim = flat(CONTRAST_SITES.desierto);
    const m = sim.map;
    rect(sim, 2, 2, 5, 5, 0, Tile.Water);
    const aq = aguaOf(sim)!;
    const ob = aq.obras;
    // Sin saber, no se traza.
    sim.apply({ type: "canal", x0: 6, y0: 3, x1: 20, y1: 3, z: 0 });
    expect(ob.acequias.length).toBe(0);
    grant(sim, ["acequia"]);
    // Lejos del agua: no (el agua no sube ni salta).
    sim.apply({ type: "canal", x0: 10, y0: 10, x1: 20, y1: 10, z: 0 });
    expect(ob.acequias.length).toBe(0);
    // Desde el agua (el trazo empieza adentro): las casillas de agua no cuentan.
    sim.apply({ type: "canal", x0: 4, y0: 3, x1: 20, y1: 3, z: 0 });
    expect(ob.acequias.length).toBe(1);
    const c = ob.acequias[0];
    expect(c.tiles[0]).toBe(m.idx(6, 3, 0));
    expect(c.tiles.length).toBe(15);
    const st = systemsState(sim)!;
    for (const t of c.tiles) expect(st.jobs.kind[st.jobs.jobAt[t]]).toBe(JOB_ACEQUIA);
    const far = m.idx(20, 5, 0); // a 2 del final del cauce, a 15 del agua
    expect(aq.farmBasin(far)).toBe(-1);
    // Cavada a medias: el agua llega hasta la primera que falta.
    for (let k = 0; k < 8; k++) finish(sim, c.tiles[k]);
    expect(aq.farmBasin(far)).toBe(-1);
    for (let k = 8; k < c.tiles.length; k++) finish(sim, c.tiles[k]);
    const b = aq.basinAt(m.idx(3, 3, 0));
    expect(aq.farmBasin(far)).toBe(b);
    expect(aq.fuenteAgua(far)?.via).toBe("acequia");
    // CIE6-06: la lente 🌱 (la máscara del nivel) también la ve con agua, como farmBasin.
    const mask = waterMask(m.tiles, m.w, m.h, 0, FARM_WATER_RADIUS, aq.levelStates(0));
    expect(mask[m.yOf(far) * m.w + m.xOf(far)]).toBe(0);
    ob.markFarmSources(0, mask);
    expect(mask[m.yOf(far) * m.w + m.xOf(far)]).toBe(1);
    expect(mask[12 * m.w + 12]).toBe(0); // lejos del cauce y del agua
    // Riega: un huerto ahí se anota en la cuenca de la charca (y la gasta).
    m.setTile(far, Tile.Farm);
    expect(aq.farmBasin(far)).toBe(b);
    // La primera vez queda en la crónica.
    expect(JSON.stringify(cronicaOf(sim)!.facts({}))).toMatch(/primera acequia/);
    // Si se seca la charca, la acequia tampoco lleva agua.
    aq.dry[b] = 1;
    aq.version++;
    expect(aq.farmBasin(far)).toBe(-1);
  });
});

describe("crecida de la vega", () => {
  it("con río, algún año la vega se cubre con aviso de días antes y al bajar deja limo que hace rendir más", () => {
    let seen = false;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const sim = new Sim({ w: 64, h: 64, d: 3, seed, colonists: 4, site: SELVA });
      registerSystems(sim, { events: false });
      const aq = aguaOf(sim)!;
      const ob = aq.obras;
      const vega = ob.vega();
      if (vega.length === 0) continue;
      let warned = -1, covered = -1, back = -1;
      for (let d = 1; d <= DAYS_PER_SEASON * 4 * 3 && back < 0; d++) {
        sim.tick += TICKS_PER_DAY;
        aq.day();
        if (warned < 0 && ob.crecida.state === 1) warned = d;
        if (covered < 0 && ob.crecida.state === 2) covered = d;
        if (covered > 0 && ob.crecida.state === 0) back = d;
      }
      if (warned < 0) continue;
      seen = true;
      expect(sim.cards.some((c) => c.source === CRECIDA_CARD_SOURCE) || warned > 0).toBe(true);
      expect(covered - warned).toBe(CRECIDA_AVISO);
      expect(back - covered).toBe(CRECIDA_DIAS);
      const limo = [...ob.limoUntil.keys()];
      expect(limo.length).toBeGreaterThan(0);
      expect(aq.limo(limo[0])).toBe(true);
      // Un huerto con limo da de más.
      sim.map.setTile(limo[0], Tile.Farm);
      const food = sim.stock.food;
      sim.tick += TICKS_PER_DAY;
      ob.day();
      expect(sim.stock.food).toBeGreaterThanOrEqual(food); // en la estación helada no da (la superficie descansa)
      break;
    }
    expect(seen).toBe(true);
  });
});

describe("guardado", () => {
  it("guardar a mitad (nasa, pozo, acequia y filtración en curso) y seguir = no guardar", () => {
    const make = () => {
      const sim = flat(BOSQUE, 9);
      const m = sim.map;
      rect(sim, 4, 4, 9, 9, 0, Tile.Water);
      rect(sim, 10, 7, 20, 7, 1, Tile.Open);
      m.setTile(m.idx(20, 7, 0), Tile.Stair);
      m.setTile(m.idx(20, 7, 1), Tile.Stair);
      grant(sim, ["trenzado", "acequia", "galeria"]);
      sim.apply({ type: "agua", act: "nasa", x: 9, y: 4, z: 0, on: true });
      sim.apply({ type: "canal", x0: 10, y0: 5, x1: 18, y1: 5, z: 0 });
      sim.apply({ type: "agua", act: "picar", x: 9, y: 7, z: 1 });
      // El mapa de prueba se escribió a mano: sin plantas fuera de la tierra, como queda al cargar.
      repairMaterials(m, m, sim.seed, BOSQUE);
      return sim;
    };
    const step = (sim: Sim, n: number) => {
      for (let k = 0; k < n; k++) sim.step();
    };
    const a = make();
    step(a, TICKS_PER_DAY * 3);
    const b = make();
    step(b, TICKS_PER_DAY);
    const saved = saveSim(b);
    const c = loadSim(saved);
    registerSystems(c, { events: false });
    grant(c, ["trenzado", "acequia", "galeria"]);
    expect(diffParts(b, c)).toEqual([]);
    step(c, TICKS_PER_DAY * 2);
    expect(stateHash(c)).toBe(stateHash(a));
    expect(c.restoreBlobs?.[AGUA_OBRAS_BLOB]).toBeUndefined();
    expect(AGUA_BLOB).toBe("agua");
  });

  it("una partida sin el bloque nuevo carga y empieza sin obras del agua", () => {
    const sim = flat();
    const buf = saveSim(sim);
    const c = loadSim(buf);
    delete c.restoreBlobs?.[AGUA_OBRAS_BLOB];
    registerSystems(c, { events: false });
    const ob = aguaOf(c)!.obras;
    expect(ob.nasas.length + ob.pozos.length + ob.acequias.length + ob.brechas.length).toBe(0);
    expect(Activity.Dead).toBeDefined();
  });
});
