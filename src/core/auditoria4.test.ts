/**
 * Arreglos del núcleo de la auditoría de la fase 4 (docs/revisiones/fase-4-auditoria.md, tareas AUD4 del backlog):
 * talar cambia el material, partidas v3 sin árboles fantasma, leña justa, guardado v5 liviano, versión del
 * generador del mundo, tarjeta de piedra y mineral fiel al mapa y estado vivo sin campos viejos.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { GameMap, Tile, Mark } from "./map";
import { Mat, MATERIAL_DEFS } from "./materials";
import { generateMap, coverOf, LOCAL_GEN_VERSION } from "./worldgen";
import { saveSim, loadSim, LoadError, SAVE_VERSION } from "./save";
import { saveLegacy } from "./testing/guardado";
import { registerSystems, stoneAgeOf, systemsState } from "./systems";
import { kill } from "./systems/needs";
import { Activity } from "./agents";
import { stoneAgeSystemOf, stoneAgeView } from "./systems/stoneage";
import { SPECIES } from "./systems/fauna";
import { eventsOf, chronicleOf } from "./events";
import { cumple } from "./events/conditions";
import { EVENTOS_ERA1 } from "../content/events-era1";
import { stateHash } from "./hash";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR } from "./calendar";
import { liveRegister, liveSerialize, liveRestore, LIVE_BLOB } from "./vivo";
import { generateWorld, siteAt, canSettle, aspectLevels, WORLD_BLOB } from "./world";
import { evaluateSite, clansNear, VISIT_RANGE } from "./world/eval";
import { climateFor } from "./systems/clima";
import { realSite } from "./testing/lugares";
import { TEXTO_SEQUIA, TEXTO_SOLO } from "../content/mundo";
import { Biome, DEFAULT_SITE, type SiteParams } from "./world/site";
import { deflateRaw, inflateRaw } from "./deflate";

const HEADER_BYTES = 4 * 5 + 8 * 2 + 4 + 8 * 3;

// Node (las pruebas corren en Node; el proyecto no trae los tipos de Node, así que se declaran los que se usan).
type Bytes = Uint8Array;
const nodeFs = "node:fs";
const nodeZlib = "node:zlib";
const { readFileSync } = (await import(/* @vite-ignore */ nodeFs)) as { readFileSync(p: URL): Bytes };
const { gunzipSync, inflateRawSync, deflateRawSync } = (await import(/* @vite-ignore */ nodeZlib)) as {
  gunzipSync(b: Bytes): Bytes;
  inflateRawSync(b: Bytes): Bytes;
  deflateRawSync(b: Bytes, o?: { level: number }): Bytes;
};

/** Partida de prueba guardada en src/core/testing/partidas (gzip). */
function fixture(name: string): ArrayBuffer {
  const raw = gunzipSync(readFileSync(new URL(`./testing/partidas/${name}.bin.gz`, import.meta.url)));
  return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
}

/** Casillas con material de planta leñosa (árbol o matorral) que no son tierra. */
function ghostPlants(m: GameMap): number {
  let n = 0;
  for (let i = 0; i < m.size; i++) if (MATERIAL_DEFS[m.mats[i]]?.kind === "planta" && m.tiles[i] !== Tile.Soil) n++;
  return n;
}

describe("AUD4-01: lo que se hace sobre un árbol cambia su material", () => {
  it("talar un árbol deja la cubierta del bioma, cuenta como árbol y da su leña", () => {
    const sim = new Sim({ w: 24, h: 24, d: 2, seed: 2, colonists: 3, site: { ...DEFAULT_SITE, biome: Biome.Selva } });
    registerSystems(sim);
    const m = sim.map;
    const i = m.idx(9, 12, 0);
    m.setTile(i, Tile.Soil);
    m.mats[i] = Mat.Arbol;
    const stone = stoneAgeOf(sim)!;
    const fuel0 = stone.fuel;
    sim.designate(9, 12, 9, 12, 0, Mark.Dig);
    for (let t = 0; t < 3000 && m.tiles[i] !== Tile.Open; t++) sim.step();
    expect(m.tiles[i]).toBe(Tile.Open);
    expect(m.mats[i]).toBe(coverOf(sim.site));
    expect(m.mats[i]).toBe(Mat.Hojarasca);
    expect(sim.mined[Mat.Arbol]).toBe(1);
    expect(stone.fuel - fuel0).toBeGreaterThanOrEqual(1 + MATERIAL_DEFS[Mat.Arbol].fuel);
  });

  it("huerto, escalera, hongo u hoguera sobre un árbol o un matorral lo tapan; la tierra y la roca no cambian", () => {
    const m = generateMap(24, 24, 2, 4);
    const v0 = m.matsVersion;
    expect(m.cover).toBe(Mat.Hierba);
    for (const t of [Tile.Open, Tile.Farm, Tile.Stair, Tile.Fungus, Tile.Hearth]) {
      for (const plant of [Mat.Arbol, Mat.Matorral]) {
        const i = m.idx(2, 2, 0);
        m.tiles[i] = Tile.Soil;
        m.mats[i] = plant;
        m.setTile(i, t);
        expect(m.mats[i]).toBe(Mat.Hierba);
      }
    }
    expect(m.matsVersion).toBeGreaterThan(v0);
    // Un árbol que sigue siendo tierra, y la piedra de lo excavado, se conservan.
    const j = m.idx(3, 3, 0);
    m.tiles[j] = Tile.Rock;
    m.mats[j] = Mat.Arbol;
    m.setTile(j, Tile.Soil);
    expect(m.mats[j]).toBe(Mat.Arbol);
    const k = m.idx(3, 3, 1);
    m.tiles[k] = Tile.Rock;
    m.mats[k] = Mat.Granito;
    const v1 = m.matsVersion;
    m.setTile(k, Tile.Open);
    expect(m.mats[k]).toBe(Mat.Granito);
    expect(m.matsVersion).toBe(v1);
  });
});

describe("AUD4-02 y AUD4-04: partidas v3 reales (128×128×10, día 70)", () => {
  for (const seed of [7, 2026]) {
    it(`semilla ${seed}: sin árboles ni matorrales fuera de la tierra, y sigue igual tras guardar en v5`, () => {
      const v3 = fixture(`v3-seed${seed}`);
      expect(new DataView(v3).getUint32(4, true)).toBe(3);
      const sim = loadSim(v3);
      registerSystems(sim);
      expect(ghostPlants(sim.map)).toBe(0);
      // Las casillas que siguen como el generador las hizo conservan su material.
      const gen = generateMap(sim.map.w, sim.map.h, sim.map.d, sim.seed);
      let same = 0;
      for (let i = 0; i < sim.map.size; i++) if (sim.map.tiles[i] === gen.tiles[i] && sim.map.mats[i] === gen.mats[i]) same++;
      expect(same).toBeGreaterThan(sim.map.size * 0.95);
      for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
      expect(ghostPlants(sim.map)).toBe(0);
      const v5 = saveSim(sim);
      expect(v5.byteLength).toBeLessThan(100_000); // v3: 357 KB; v4: 612 KB
      const back = loadSim(v5);
      registerSystems(back);
      expect(stateHash(back)).toBe(stateHash(sim));
      expect(new Uint8Array(saveSim(back))).toEqual(new Uint8Array(v5));
    }, 60_000);
  }

  it("una partida v4 del primer commit de la fase 4 carga, sigue y se guarda en v5", () => {
    const v4 = fixture("v4a");
    expect(new DataView(v4).getUint32(4, true)).toBe(4);
    const sim = loadSim(v4);
    registerSystems(sim);
    expect(ghostPlants(sim.map)).toBe(0);
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    const back = loadSim(saveSim(sim));
    registerSystems(back);
    expect(stateHash(back)).toBe(stateHash(sim));
    expect(back.map.mats).toEqual(sim.map.mats);
  }, 60_000);
});

describe("AUD4-05: guardado v5", () => {
  it("guarda solo los materiales que cambiaron y los recupera exactos", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 5, colonists: 3, site: { ...DEFAULT_SITE, seed: 77, biome: Biome.Tundra } });
    registerSystems(sim);
    sim.map.mats[sim.map.idx(4, 4, 1)] = Mat.Plata;
    sim.map.mats[sim.map.size - 1] = Mat.Ambar;
    const buf = saveSim(sim);
    expect(new DataView(buf).getUint32(4, true)).toBe(SAVE_VERSION);
    expect(new DataView(buf).getUint32(HEADER_BYTES, true)).toBe(LOCAL_GEN_VERSION);
    const back = loadSim(buf);
    registerSystems(back);
    expect(back.map.mats).toEqual(sim.map.mats);
    expect(stateHash(back)).toBe(stateHash(sim));
  });

  it("lee v4 y v3 escritas por el formato viejo", () => {
    const sim = new Sim({ w: 24, h: 24, d: 3, seed: 8, colonists: 3, site: { ...DEFAULT_SITE, seed: 5, biome: Biome.Desierto } });
    registerSystems(sim);
    for (let t = 0; t < 200; t++) sim.step();
    const v4 = loadSim(saveLegacy(sim, 4));
    registerSystems(v4);
    expect(stateHash(v4)).toBe(stateHash(sim));
    const v3 = loadSim(saveLegacy(sim, 3));
    expect(v3.site).toEqual(DEFAULT_SITE);
    expect(v3.map.tiles).toEqual(sim.map.tiles);
    expect(ghostPlants(v3.map)).toBe(0);
  });

  it("con otra versión del generador local, carga con los materiales corregidos según la casilla", () => {
    const sim = new Sim({ w: 48, h: 48, d: 3, seed: 3, colonists: 3, site: { ...DEFAULT_SITE, seed: 9, biome: Biome.Selva } });
    registerSystems(sim);
    // La v5 guardaba las casillas enteras: con otro generador, carga y corrige los materiales (fase 6c-3: se escribe
    // con el formato viejo de testing/guardado.ts). La v6 rehace los bloques no tocados del generador: con uno más
    // nuevo, avisa que hay que actualizar (save.test.ts).
    const v5 = loadSim(saveLegacy(sim, 5));
    registerSystems(v5);
    expect(stateHash(v5)).toBe(stateHash(sim));
    const buf = saveLegacy(sim, 5, LOCAL_GEN_VERSION + 1);
    const back = loadSim(buf);
    registerSystems(back);
    expect(back.map.tiles).toEqual(sim.map.tiles);
    expect(ghostPlants(back.map)).toBe(0);
  });

  it("un cuerpo comprimido dañado da un error simple", () => {
    const buf = saveSim(new Sim({ w: 16, h: 16, d: 2, seed: 1, colonists: 2 }));
    const cut = buf.slice(0, buf.byteLength - 40);
    expect(() => loadSim(cut)).toThrow(LoadError);
  });

  it("DEFLATE crudo: lo que escribe lo lee zlib y al revés", () => {
    const text = new TextEncoder().encode("Colonia Enana ".repeat(500) + "fin");
    const rnd = new Uint8Array(20_000);
    for (let i = 0, x = 7; i < rnd.length; i++) rnd[i] = (x = (Math.imul(x, 1103515245) + 12345) >>> 0) >>> 24;
    for (const data of [new Uint8Array(0), new Uint8Array([1]), new Uint8Array(70_000), text, rnd]) {
      const z = deflateRaw(data);
      expect(new Uint8Array(inflateRawSync(z))).toEqual(data);
      expect(inflateRaw(z)).toEqual(data);
      expect(inflateRaw(new Uint8Array(deflateRawSync(data)))).toEqual(data);
      expect(inflateRaw(new Uint8Array(deflateRawSync(data, { level: 0 })))).toEqual(data);
    }
  });
});

describe("AUD4-06: versión del generador del mundo", () => {
  it("una partida con un mundo de otro generador no se abre con otro mundo sin avisar", () => {
    const world = generateWorld(21);
    let x = 0;
    let y = 0;
    for (let k = 0; k < world.w * world.h; k++)
      if (canSettle(world, k % world.w, Math.floor(k / world.w))) {
        x = k % world.w;
        y = Math.floor(k / world.w);
        break;
      }
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 21, colonists: 3, site: siteAt(world, x, y) });
    registerSystems(sim);
    const buf = saveSim(sim);
    const ok = loadSim(buf);
    expect(() => registerSystems(ok)).not.toThrow();
    const bad = loadSim(buf);
    const blob = JSON.parse(new TextDecoder().decode(new Uint8Array(bad.restoreBlobs![WORLD_BLOB])));
    expect(blob.g).toBe(1);
    blob.g = 0;
    bad.restoreBlobs![WORLD_BLOB] = new TextEncoder().encode(JSON.stringify(blob)).buffer as ArrayBuffer;
    expect(() => registerSystems(bad)).toThrow(LoadError);
  });
});

describe("AUD4-08: la tarjeta de piedra y mineral sigue al mapa", () => {
  it("en 80 lugares de 3 mundos, el orden de 🪨 sigue el % de roca en z = 1..3 y el de ⛏️ las casillas de mena", () => {
    const rows: { piedra: number; mineral: number; rock: number; ore: number }[] = [];
    for (const seed of [1, 31, 2026]) {
      const w = generateWorld(seed);
      for (let k = 0; k < 40; k++) {
        const x = (k * 7 + seed) % w.w;
        const y = (k * 13 + seed * 3) % w.h;
        if (!canSettle(w, x, y)) continue;
        const site = siteAt(w, x, y);
        const m = generateMap(64, 64, 10, 5, site);
        const plane = 64 * 64;
        let rock = 0;
        let ore = 0;
        for (let i = plane; i < plane * 4; i++) if (m.tiles[i] === Tile.Rock) rock++;
        for (let i = plane; i < m.size; i++) if (m.tiles[i] === Tile.Ore && MATERIAL_DEFS[m.mats[i]].ore > 0) ore++;
        const lv = aspectLevels(site);
        rows.push({ piedra: lv.piedra, mineral: lv.mineral, rock, ore });
      }
    }
    expect(rows.length).toBeGreaterThanOrEqual(80);
    for (const a of rows)
      for (const b of rows) {
        if (a.piedra < b.piedra) expect(a.rock).toBeLessThan(b.rock);
        if (a.mineral < b.mineral) expect(a.ore).toBeLessThan(b.ore);
      }
    // La altura no cambia el subsuelo, así que tampoco la tarjeta.
    for (const elevation of [10, 50, 95]) expect(aspectLevels({ ...DEFAULT_SITE, elevation })).toEqual(aspectLevels(DEFAULT_SITE));
  });
});

describe("AUD4-09: el estado vivo ignora los campos que ya no existen", () => {
  class Modulo {
    cursor = 0;
    tabla: Record<string, number> = {};
  }
  it("un campo quitado del código no vuelve al cargar ni se vuelve a guardar", () => {
    const a = new Sim({ w: 8, h: 8, d: 2, colonists: 1, seed: 1 });
    liveRegister(a, "modulo", { viejo: 5, cursor: 1, tabla: { x: 2 } });
    const blob = liveSerialize(a);
    const b = new Sim({ w: 8, h: 8, d: 2, colonists: 1, seed: 1 });
    const nuevo = new Modulo();
    liveRegister(b, "modulo", nuevo);
    b.restoreBlobs = { [LIVE_BLOB]: blob };
    liveRestore(b);
    expect(JSON.stringify(nuevo)).toBe('{"cursor":1,"tabla":{"x":2}}');
    expect("viejo" in nuevo).toBe(false);
    const again = new Sim({ w: 8, h: 8, d: 2, colonists: 1, seed: 1 });
    liveRegister(again, "modulo", { cursor: 1, tabla: { x: 2 } });
    expect(new Uint8Array(liveSerialize(b))).toEqual(new Uint8Array(liveSerialize(again)));
  });
});

describe("El lugar en la partida (MAPA-04, MAPA-05, LUGAR-04)", () => {
  it("MAPA-04: la helada negra solo sale donde hiela ese invierno", () => {
    const winter = 3 * TICKS_PER_SEASON + 9 * TICKS_PER_DAY;
    const at = (site: SiteParams) => {
      const sim = new Sim({ w: 24, h: 24, d: 2, seed: 3, colonists: 3, site });
      registerSystems(sim);
      sim.tick = winter;
      return eventsOf(sim)!.ctx;
    };
    expect(cumple({ hiela: true }, at(DEFAULT_SITE))).toBe(true);
    expect(cumple({ hiela: true }, at({ ...DEFAULT_SITE, biome: Biome.Selva, temperature: 26 }))).toBe(false);
    expect(cumple({ hiela: false }, at({ ...DEFAULT_SITE, biome: Biome.Selva, temperature: 26 }))).toBe(true);
    const helada = EVENTOS_ERA1.find((e) => e.id === "natural_helada")!;
    expect(helada.condiciones).toContainEqual({ hiela: true });
  });

  it("MAPA-05: la primera vez que un colono llega a un estrato de cavernas queda en la crónica, una sola vez", () => {
    const sim = new Sim({ w: 48, h: 48, d: 3, seed: 6, colonists: 3, site: { ...DEFAULT_SITE, seed: 4, cavernDepths: [1] } });
    registerSystems(sim);
    const m = sim.map;
    const plane = m.w * m.h;
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    const caverna = () => chronicleOf(sim).filter((c) => c.e === "caverna_abierta").length;
    expect(caverna()).toBe(0);
    // Un colono baja a las galerías (como si hubiera excavado hasta ellas).
    let spot = -1;
    for (let i = plane + m.w * 24; i < 2 * plane && spot < 0; i++) if (m.tiles[i] === Tile.Open && m.tiles[i + 1] === Tile.Open && m.tiles[i - 1] === Tile.Open) spot = i;
    expect(spot).toBeGreaterThan(0);
    sim.agents.pos[0] = spot;
    for (let t = 0; t < 2 * TICKS_PER_DAY; t++) sim.step();
    expect(caverna()).toBe(1);
    expect(sim.log.some((l) => l.includes("caverna a 1 nivel bajo la superficie"))).toBe(true);
    for (let t = 0; t < 2 * TICKS_PER_DAY; t++) sim.step();
    expect(caverna()).toBe(1);
  });

  it("LUGAR-04: los ataques de fieras del año se cuentan, se guardan y vuelven a 0 al cambiar de año", () => {
    const sim = new Sim({ w: 32, h: 32, d: 2, seed: 2, colonists: 4 });
    registerSystems(sim);
    const stone = stoneAgeOf(sim)!;
    const sys = stoneAgeSystemOf(sim)! as unknown as { attack(k: number, a: number, hunting: boolean): void };
    const k = stone.fauna.add(SPECIES.findIndex((d) => d.dangerous && !d.cave), sim.agents.pos[0] + 1, 0);
    for (let n = 0; n < 6; n++) sys.attack(k, 0, false);
    const v = stoneAgeView(sim)!;
    expect(v.attacksYear).toBe(6);
    expect(v.woundsYear).toBeGreaterThan(0);
    expect(v.woundsYear).toBeLessThanOrEqual(6);
    const back = loadSim(saveSim(sim));
    registerSystems(back);
    expect(stoneAgeView(back)!.attacksYear).toBe(6);
    back.tick += TICKS_PER_YEAR;
    expect(stoneAgeView(back)!.attacksYear).toBe(0);
  });
});

describe("Cartas de lugar de una sola vez", () => {
  it("'Huertos secos' sale una vez por partida (la bandera es para siempre: antes se borraba al día siguiente)", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 4, colonists: 4, site: { ...DEFAULT_SITE, seed: 3, biome: Biome.Desierto, temperature: 27, rainfall: 10 } });
    registerSystems(sim);
    const m = sim.map;
    for (let x = 4; x < 8; x++) {
      const i = m.idx(x, 4, 1);
      m.setTile(i, Tile.Farm);
    }
    let n = 0;
    const add = sim.addCard.bind(sim);
    sim.addCard = (c) => {
      if (c.title === "Huertos secos") n++;
      return add(c);
    };
    for (let t = 0; t < 12 * TICKS_PER_DAY; t++) sim.step();
    expect(n).toBe(1);
  });
});

describe("La tarjeta del lugar dice lo que pesa (REV4-03, REV4-06, REV4-10)", () => {
  it("en 3 mundos: sequía y comida que se pudre siempre entre los riesgos; 'Ningún clan cerca' solo sin clan al alcance de las visitas", () => {
    let seco = 0;
    let pudre = 0;
    let solo = 0;
    for (const seed of [1, 777, 2026]) {
      const w = generateWorld(seed);
      for (let k = 0; k < 60; k++) {
        const x = (k * 7 + seed) % w.w;
        const y = (k * 13 + seed * 3) % w.h;
        if (!canSettle(w, x, y)) continue;
        const ev = evaluateSite(w, x, y);
        const site = siteAt(w, x, y);
        const clim = climateFor(site);
        const spoil = Math.round(clim.spoilPermille.reduce((a, b) => a + b, 0) / clim.spoilPermille.length);
        expect(ev.risks.includes(TEXTO_SEQUIA)).toBe(clim.drought);
        expect(ev.risks.some((r) => r.startsWith("Calor y humedad"))).toBe(spoil >= 30);
        const alone = !clansNear(w, x, y, VISIT_RANGE).some((c) => c.x !== x || c.y !== y);
        if (ev.risks.includes(TEXTO_SOLO)) expect(alone).toBe(true);
        if (alone && !clim.drought && spoil < 30) expect(ev.risks.includes(TEXTO_SOLO) || ev.risks.length === 3).toBe(true);
        seco += clim.drought ? 1 : 0;
        pudre += spoil >= 30 ? 1 : 0;
        solo += alone ? 1 : 0;
      }
    }
    // Que la prueba mire algo: hay lugares de cada caso.
    expect(seco).toBeGreaterThan(0);
    expect(pudre).toBeGreaterThan(0);
    expect(solo).toBeGreaterThan(0);
  });

  it("en el desierto, sin huerto junto al agua, el aviso de la sequía llega en primavera con días de margen", () => {
    const site = realSite("desierto");
    expect(climateFor(site).drought).toBe(true);
    const sim = new Sim({ w: 64, h: 64, d: 4, seed: 5, colonists: 10, site });
    registerSystems(sim);
    let day = -1;
    const add = sim.addCard.bind(sim);
    sim.addCard = (c) => {
      if (c.title === "Se acerca la sequía" && day < 0) day = Math.floor(sim.tick / TICKS_PER_DAY);
      return add(c);
    };
    for (let t = 0; t < 12 * TICKS_PER_DAY && day < 0; t++) sim.step();
    expect(day).toBeGreaterThanOrEqual(0);
    expect(day).toBeLessThan(TICKS_PER_SEASON / TICKS_PER_DAY);
  });
});

describe("Sin nadie vivo no se cumplen encargos ni hay eventos (REV4-12)", () => {
  it("con la colonia muerta, ni 'Encargo cumplido' ni cartas del director", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 9, colonists: 4 });
    registerSystems(sim);
    for (let t = 0; t < 2 * TICKS_PER_DAY; t++) sim.step();
    const st = systemsState(sim)!;
    for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] !== Activity.Dead) kill(sim, st, a, "una prueba");
    expect(sim.agents.alive).toBe(0);
    // Con 0 bocas, "Un huerto por boca" (0 huertos ≥ 0 × 1) se cumpliría sola.
    const lines: string[] = [];
    const say = sim.say.bind(sim);
    sim.say = (m: string) => {
      lines.push(m);
      say(m);
    };
    const cards: string[] = [];
    const add = sim.addCard.bind(sim);
    sim.addCard = (c) => {
      cards.push(c.title);
      return add(c);
    };
    const before = chronicleOf(sim).length;
    for (let t = 0; t < 20 * TICKS_PER_DAY; t++) sim.step();
    expect(lines.filter((l) => /cumplido/.test(l))).toEqual([]);
    expect(cards.filter((c) => c !== "Fin de un capítulo")).toEqual([]);
    expect(chronicleOf(sim).slice(before).filter((e) => /encargo|hito/i.test(JSON.stringify(e)))).toEqual([]);
  });
});
