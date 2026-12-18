/**
 * Mapa local según el lugar (fase 4): generación por bioma y geología, materiales, clima, fauna, guardado.
 * La comparación de 5 años entre lugares está en mapa-local.slow.test.ts (`npm run test:lento`).
 */
import { describe, it, expect } from "vitest";
import { GameMap, Tile } from "./map";
import { rng } from "./rng";
import { generateMap } from "./worldgen";
import { Mat, MATERIAL_DEFS, hardDigTime } from "./materials";
import { Biome, Geology, DEFAULT_SITE, type SiteParams } from "./world/site";
import { Sim } from "./sim";
import { saveSim, loadSim, SAVE_VERSION } from "./save";
import { stateHash } from "./hash";
import { registerSystems, systemsState, stoneAgeOf } from "./systems";
import { climateFor } from "./systems/clima";
import { faunaPlan, SPECIES, SP_LANUDO, SP_CORZUELO, SP_TROTAHONGO, SP_OJOVERDE } from "./systems/fauna";
import { FORAGE_YIELD, WILD_REGROW_PCT, N1_GATHER_MILLI, WILD_CAP_PCT, FAUNA_ARRIVE_PCT } from "./systems/tuning";

/** El generador de las fases 1 a 3, copiado tal cual, para comparar. */
function legacyMap(w: number, h: number, d: number, seed: number): GameMap {
  const m = new GameMap(w, h, d);
  const r = rng(seed, "terreno");
  for (let z = 0; z < d; z++) {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = m.idx(x, y, z);
        const v = r();
        if (z === 0) {
          m.tiles[i] = v < 0.06 ? Tile.Rock : v < 0.1 ? Tile.Fungus : Tile.Open;
          continue;
        }
        const soilShare = Math.max(0, 0.5 - z * 0.12);
        let t = Tile.Rock;
        if (v < soilShare) t = Tile.Soil;
        else if (v < soilShare + 0.02 + z * 0.006) t = Tile.Ore;
        else if (v < soilShare + 0.06 + z * 0.006) t = Tile.Fungus;
        m.tiles[i] = t;
      }
    if (z > 0)
      for (let k = 0; k < 2; k++) {
        const cx = Math.floor(r() * w);
        const cy = Math.floor(r() * h);
        const rx = 2 + Math.floor(r() * 4);
        const ry = 2 + Math.floor(r() * 3);
        for (let y = cy - ry; y <= cy + ry; y++)
          for (let x = cx - rx; x <= cx + rx; x++)
            if (m.inBounds(x, y, z) && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) m.tiles[m.idx(x, y, z)] = Tile.Water;
      }
  }
  const cx = w >> 1;
  const cy = h >> 1;
  for (let y = cy - 4; y <= cy + 4; y++) for (let x = cx - 4; x <= cx + 4; x++) m.tiles[m.idx(x, y, 0)] = Tile.Open;
  return m;
}

const TUNDRA: SiteParams = { ...DEFAULT_SITE, seed: 9, biome: Biome.Tundra, geology: Geology.Ignea, temperature: -8, rainfall: 30, elevation: 65, life: 30, danger: 45 };
const DESIERTO: SiteParams = { ...DEFAULT_SITE, seed: 9, biome: Biome.Desierto, geology: Geology.Sedimentaria, temperature: 27, rainfall: 10, elevation: 30, life: 25, cavernDepths: [3] };
const SELVA: SiteParams = { ...DEFAULT_SITE, seed: 9, biome: Biome.Selva, geology: Geology.Caliza, temperature: 26, rainfall: 90, elevation: 20, life: 85, danger: 65, cavernDepths: [3], surfaceWater: true };

const count = (m: GameMap, z: number, f: (t: number, mat: number) => boolean) => {
  let n = 0;
  const plane = m.w * m.h;
  for (let i = z * plane; i < (z + 1) * plane; i++) if (f(m.tiles[i], m.mats[i])) n++;
  return n;
};

describe("mapa local: lugar por defecto", () => {
  it("es la montaña de siempre: mismos tipos de casilla, salvo los árboles de la superficie", () => {
    for (const [w, h, d, seed] of [[64, 64, 4, 1], [128, 128, 10, 42], [24, 24, 2, 8]] as const) {
      const a = generateMap(w, h, d, seed);
      const b = legacyMap(w, h, d, seed);
      let trees = 0;
      for (let i = 0; i < a.size; i++) {
        if (a.tiles[i] === b.tiles[i]) continue;
        expect(a.zOf(i)).toBe(0);
        expect([Mat.Arbol, Mat.Matorral]).toContain(a.mats[i]);
        trees++;
      }
      expect(trees).toBeLessThan((w * h) / 25); // un bosque ralo, no una selva
    }
  });

  it("todas las casillas tienen un material que corresponde a su tipo", () => {
    for (const site of [DEFAULT_SITE, TUNDRA, DESIERTO, SELVA]) {
      const m = generateMap(64, 64, 6, 3, site);
      for (let i = 0; i < m.size; i++) {
        const t = m.tiles[i];
        const k = MATERIAL_DEFS[m.mats[i]].kind;
        if (t === Tile.Rock) expect(k).toBe("roca");
        else if (t === Tile.Ore) expect(["mineral", "gema", "carbon"]).toContain(k);
        else if (t === Tile.Soil) expect(["tierra", "planta"]).toContain(k);
        else if (t === Tile.Fungus) expect(k).toBe("comida");
        else if (t === Tile.Open) expect(m.zOf(i) === 0 ? ["cubierta", "tierra"] : ["roca"]).toContain(k); // arena y barro cubren
      }
    }
  });

  it("es determinista y el lugar cambia el mapa", () => {
    expect(generateMap(64, 64, 4, 5, SELVA).tiles).toEqual(generateMap(64, 64, 4, 5, SELVA).tiles);
    expect(generateMap(64, 64, 4, 5, SELVA).mats).toEqual(generateMap(64, 64, 4, 5, SELVA).mats);
    expect(generateMap(64, 64, 4, 5, SELVA).tiles).not.toEqual(generateMap(64, 64, 4, 5, { ...SELVA, seed: 10 }).tiles);
  });

  it("se genera rápido (128×128×10, la meta en el teléfono es < 500 ms)", () => {
    generateMap(128, 128, 10, 1, SELVA);
    const t0 = performance.now();
    for (let k = 0; k < 3; k++) generateMap(128, 128, 10, k + 2, k === 1 ? SELVA : DEFAULT_SITE);
    expect((performance.now() - t0) / 3).toBeLessThan(150); // ~35 ms en el servidor
  });
});

describe("mapa local: bioma y geología", () => {
  it("la superficie depende del bioma", () => {
    const at = (s: SiteParams) => generateMap(96, 96, 4, 7, s);
    const [bosque, tundra, desierto, selva] = [DEFAULT_SITE, TUNDRA, DESIERTO, SELVA].map(at);
    const food = (m: GameMap) => count(m, 0, (t) => t === Tile.Fungus);
    const wood = (m: GameMap) => count(m, 0, (t, mat) => t === Tile.Soil && (mat === Mat.Arbol || mat === Mat.Matorral));
    const water = (m: GameMap) => count(m, 0, (t) => t === Tile.Water);
    expect(food(selva)).toBeGreaterThan(food(bosque));
    expect(food(bosque)).toBeGreaterThan(food(tundra));
    expect(food(tundra)).toBeGreaterThan(food(desierto));
    expect(wood(selva)).toBeGreaterThan(2 * wood(bosque));
    expect(wood(desierto)).toBeLessThan(wood(bosque));
    expect(water(selva)).toBeGreaterThan(50); // río y charcos
    expect(water(bosque)).toBe(0);
    expect(count(tundra, 0, (t, mat) => t === Tile.Open && mat === Mat.Nieve)).toBeGreaterThan(5000);
    expect(count(desierto, 0, (t, mat) => t === Tile.Open && mat === Mat.Arena)).toBeGreaterThan(5000);
    // El campamento siempre queda libre.
    for (const m of [bosque, tundra, desierto, selva])
      for (let y = 44; y <= 52; y++) for (let x = 44; x <= 52; x++) expect(m.tiles[m.idx(x, y, 0)]).toBe(Tile.Open);
  });

  it("la geología decide las piedras, la dureza y el mineral", () => {
    const hardness = (m: GameMap) => {
      let s = 0;
      let n = 0;
      for (let i = m.w * m.h; i < m.size; i++)
        if (m.tiles[i] === Tile.Rock) {
          s += MATERIAL_DEFS[m.mats[i]].hardness;
          n++;
        }
      return s / n;
    };
    const ign = generateMap(64, 64, 8, 3, { ...DEFAULT_SITE, geology: Geology.Ignea });
    const sed = generateMap(64, 64, 8, 3, { ...DEFAULT_SITE, geology: Geology.Sedimentaria });
    const met = generateMap(64, 64, 8, 3);
    expect(hardness(ign)).toBeGreaterThan(120);
    expect(hardness(sed)).toBeLessThan(85);
    expect(hardness(met)).toBeGreaterThan(85);
    expect(hardness(met)).toBeLessThan(115);
    // Varias piedras con nombre, en capas.
    const stones = new Set<number>();
    for (let i = 0; i < met.size; i++) if (met.tiles[i] === Tile.Rock) stones.add(met.mats[i]);
    expect(stones.size).toBeGreaterThanOrEqual(4);
    // Mineral: la ígnea tiene más; la sedimentaria tiene hulla (combustible) y ámbar.
    const ores = (m: GameMap) => count(m, 1, (t) => t === Tile.Ore) + count(m, 2, (t) => t === Tile.Ore) + count(m, 3, (t) => t === Tile.Ore);
    expect(ores(ign)).toBeGreaterThan(ores(sed));
    let hulla = 0;
    for (let i = 0; i < sed.size; i++) if (sed.mats[i] === Mat.Hulla) hulla++;
    expect(hulla).toBeGreaterThan(10);
    // Dureza → tiempo de excavar.
    expect(hardDigTime(40, Mat.Granito)).toBeGreaterThan(hardDigTime(40, Mat.Arenisca));
    expect(hardDigTime(40, Mat.None)).toBe(40);
  });

  it("cavernas abiertas en sus niveles y acuífero en la caliza", () => {
    const m = generateMap(64, 64, 6, 4, { ...DEFAULT_SITE, geology: Geology.Caliza, rainfall: 80, cavernDepths: [4] });
    const plane = 64 * 64;
    const open4 = count(m, 4, (t) => t === Tile.Open || t === Tile.Fungus);
    const open3 = count(m, 3, (t) => t === Tile.Open);
    expect(open4).toBeGreaterThan(plane * 0.2);
    expect(open3).toBe(0);
    expect(count(m, 4, (t, mat) => t === Tile.Fungus && mat === Mat.SetaCaverna)).toBeGreaterThan(50);
    expect(count(m, 2, (t) => t === Tile.Water)).toBeGreaterThan(plane * 0.15); // acuífero
    expect(count(m, 1, (t) => t === Tile.Water)).toBeLessThan(plane * 0.1);
  });
});

describe("mapa local: clima y fauna", () => {
  it("con el lugar por defecto el clima es el de siempre", () => {
    const c = climateFor(DEFAULT_SITE);
    expect(c.forageYield).toEqual([...FORAGE_YIELD]);
    expect(c.regrowPct).toEqual([...WILD_REGROW_PCT]);
    expect(c.n1GatherMilli).toEqual([...N1_GATHER_MILLI]);
    expect(c.wildCapPct).toBe(WILD_CAP_PCT);
    expect(c.farmSurfaceEvery).toEqual([1, 1, 1, 2]);
    expect(c.dryFarmPct).toBe(100);
    expect(c.spoilPermille[3]).toBeLessThan(c.spoilPermille[2]); // la helada conserva
    expect(c.cold).toEqual([false, false, false, true]);
  });

  it("frío más largo en la tundra, sin invierno en la selva, sequía en el desierto", () => {
    const t = climateFor(TUNDRA);
    expect(t.cold[2]).toBe(true);
    expect(t.forageYield[2]).toBe(0);
    expect(t.farmSurfaceEvery[3]).toBe(0);
    const s = climateFor(SELVA);
    expect(s.cold.some(Boolean)).toBe(false);
    expect(s.forageYield[3]).toBeGreaterThan(0);
    const d = climateFor(DESIERTO);
    expect(d.forageYield[1]).toBe(0);
    expect(d.regrowPct[1]).toBe(0);
    expect(d.dryFarmPct).toBeLessThan(100);
    expect(d.spoilPermille[1]).toBeGreaterThan(climateFor(DEFAULT_SITE).spoilPermille[1]);
    expect(s.spoilPermille[0]).toBeGreaterThan(d.spoilPermille[0]); // calor y humedad
    expect(t.spoilPermille[2] + t.spoilPermille[3]).toBeLessThan(t.spoilPermille[1]); // la helada conserva
  });

  it("la fauna depende del bioma, la vida y el peligro", () => {
    const def = faunaPlan(DEFAULT_SITE, FAUNA_ARRIVE_PCT, 10);
    expect(def.caps.slice(0, 4)).toEqual(SPECIES.slice(0, 4).map((s) => s.cap));
    expect(def.caps.slice(4).every((c) => c === 0)).toBe(true);
    expect(def.arrivePct).toBe(FAUNA_ARRIVE_PCT);
    const t = faunaPlan(TUNDRA, FAUNA_ARRIVE_PCT, 10);
    expect(t.grazer).toBe(SP_LANUDO);
    expect(t.caps[SP_CORZUELO]).toBe(0);
    const s = faunaPlan(SELVA, FAUNA_ARRIVE_PCT, 10);
    expect(s.caps[SP_OJOVERDE]).toBeGreaterThan(0);
    expect(s.caps[SP_TROTAHONGO]).toBeGreaterThan(0); // cavernas
    expect(s.arrivePct).toBeGreaterThan(def.arrivePct);
  });
});

describe("mapa local: la Sim y el guardado", () => {
  it("la Sim usa el lugar, lo guarda y lo restaura; las partidas sin lugar son la montaña de siempre", () => {
    const sim = new Sim({ w: 32, h: 32, d: 4, seed: 3, colonists: 4, site: { ...TUNDRA, placeName: "Llano Helado" } });
    registerSystems(sim);
    for (let t = 0; t < 400; t++) sim.step();
    expect(sim.site.biome).toBe(Biome.Tundra);
    expect(sim.log.join(" ")).toContain("Llano Helado");
    const buf = saveSim(sim);
    expect(new DataView(buf).getUint32(4, true)).toBe(SAVE_VERSION);
    const back = loadSim(buf);
    registerSystems(back);
    expect(back.site).toEqual(sim.site);
    expect(back.map.mats).toEqual(sim.map.mats);
    expect(stateHash(back)).toBe(stateHash(sim));
    for (let t = 0; t < 200; t++) {
      sim.step();
      back.step();
    }
    expect(stateHash(back)).toBe(stateHash(sim));
    expect(new Sim({ w: 16, h: 16, d: 2, seed: 1 }).site).toEqual(DEFAULT_SITE);
  });

  it("lee partidas de la versión 3 (sin materiales ni lugar): la piedra se rehace con el mapa de su semilla", () => {
    const sim = new Sim({ w: 24, h: 24, d: 3, seed: 8, colonists: 3 });
    registerSystems(sim);
    for (let t = 0; t < 100; t++) sim.step();
    const v3 = toV3(saveSim(sim), sim.map.size);
    const back = loadSim(v3);
    registerSystems(back);
    expect(back.site).toEqual(DEFAULT_SITE);
    expect(back.map.tiles).toEqual(sim.map.tiles);
    expect(back.map.mats).toEqual(generateMap(24, 24, 3, 8).mats);
  });

  it("la dureza cambia lo que tarda excavar", () => {
    const sim = new Sim({ w: 24, h: 24, d: 2, seed: 2, colonists: 2 });
    registerSystems(sim);
    const st = systemsState(sim)!;
    const i = sim.map.idx(3, 3, 1);
    sim.map.tiles[i] = Tile.Rock;
    sim.map.mats[i] = Mat.Diorita;
    sim.designate(3, 3, 3, 3, 1, 1);
    for (let t = 0; t < 12; t++) sim.step();
    const id = st.jobs.jobAt[i];
    expect(id).toBeGreaterThanOrEqual(0);
    expect(st.jobs.workTime(id)).toBe(60);
    sim.map.mats[i] = Mat.Arenisca;
    expect(st.jobs.workTime(id)).toBe(28);
  });

  it("la hulla, la turba y los árboles dan combustible al excavarlos; la hulla no es mineral", () => {
    const sim = new Sim({ w: 24, h: 24, d: 2, seed: 2, colonists: 2 });
    registerSystems(sim);
    const st = systemsState(sim)!;
    const stone = stoneAgeOf(sim)!;
    const i = sim.map.idx(5, 5, 1);
    const fuel = (t: number, mat: number) => {
      sim.map.mats[i] = mat;
      const f0 = stone.fuel;
      st.digHook!(t, 0, i);
      return stone.fuel - f0;
    };
    expect(fuel(Tile.Ore, Mat.Hulla)).toBe(4);
    expect(fuel(Tile.Soil, Mat.Arbol)).toBe(4);
    expect(fuel(Tile.Soil, Mat.Turba)).toBe(2);
    expect(fuel(Tile.Soil, Mat.TierraNegra)).toBe(1);
    expect(fuel(Tile.Rock, Mat.Granito)).toBe(0);
    expect(MATERIAL_DEFS[Mat.Hulla].ore).toBe(0);
  });
});

/** Convierte una partida v4 en una v3: sin la capa de materiales ni el bloque "sitio". */
function toV3(buf: ArrayBuffer, size: number): ArrayBuffer {
  const HEADER = 4 * 5 + 8 * 2 + 4 + 8 * 3;
  const src = new Uint8Array(buf);
  const head = src.subarray(0, HEADER + size * 2);
  let rest = src.subarray(HEADER + size * 3);
  // Agentes: u32 count, u32 alive, count × 14 bytes; luego u32 largo del JSON y el JSON.
  const dv = new DataView(rest.buffer, rest.byteOffset, rest.byteLength);
  const count = dv.getUint32(0, true);
  const jOff = 8 + count * 14;
  const jlen = dv.getUint32(jOff, true);
  const json = JSON.parse(new TextDecoder().decode(rest.subarray(jOff + 4, jOff + 4 + jlen)));
  delete json.blobs.sitio;
  const j2 = new TextEncoder().encode(JSON.stringify(json));
  const out = new Uint8Array(head.length + jOff + 4 + j2.length);
  out.set(head, 0);
  out.set(rest.subarray(0, jOff), head.length);
  new DataView(out.buffer).setUint32(head.length + jOff, j2.length, true);
  out.set(j2, head.length + jOff + 4);
  new DataView(out.buffer).setUint32(4, 3, true);
  rest = out;
  return out.buffer;
}
