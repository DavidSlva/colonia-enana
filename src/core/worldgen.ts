import { GameMap, Tile } from "./map";
import { rng } from "./rng";
import { Mat } from "./materials";
import { Biome, Geology, DEFAULT_SITE, type SiteParams } from "./world/site";

/**
 * Mapa local según el lugar (fase 4; decisión "Mapa local según el lugar" en docs/decisiones.md).
 *
 * La superficie (z = 0) es terreno abierto con rocas, comida silvestre y plantas leñosas según el bioma; debajo hay
 * capas de tierra, roca, mineral, hongos y bolsas de agua según la geología, más estratos de cavernas abiertas en
 * `site.cavernDepths` y un acuífero en la caliza húmeda. Cada casilla recibe además un material (GameMap.mats).
 *
 * Con DEFAULT_SITE, los tipos de casilla del primer paso son exactamente los de las fases 1 a 3 (mismo flujo de azar
 * "terreno", mismos umbrales); encima se agregan solo bosquecillos lejos del campamento y los materiales.
 * Todo lo nuevo usa flujos de azar propios ("superficie", "geologia", "cavernas"), así que no corre los del primer paso.
 */

/** Superficie según el bioma. Densidades por casilla; bosquecillos por cada 1024 casillas de la superficie. */
interface BiomeDef {
  rock: number;
  food: number;
  groves: number;
  shrub: number;
  puddles: number;
  cover: Mat;
  soil: Mat;
  wildFood: Mat;
}

const BIOMES: Record<number, BiomeDef> = {
  [Biome.Bosque]: { rock: 0.06, food: 0.04, groves: 1.2, shrub: 0.004, puddles: 0, cover: Mat.Hierba, soil: Mat.TierraNegra, wildFood: Mat.HongoLadera },
  [Biome.Pradera]: { rock: 0.05, food: 0.035, groves: 0.2, shrub: 0.02, puddles: 0, cover: Mat.Hierba, soil: Mat.TierraNegra, wildFood: Mat.Bayas },
  [Biome.Tundra]: { rock: 0.08, food: 0.015, groves: 0, shrub: 0.012, puddles: 0, cover: Mat.Nieve, soil: Mat.TierraHelada, wildFood: Mat.Liquen },
  [Biome.Desierto]: { rock: 0.08, food: 0.01, groves: 0, shrub: 0.015, puddles: 0, cover: Mat.Arena, soil: Mat.Arena, wildFood: Mat.CardoDulce },
  [Biome.Pantano]: { rock: 0.03, food: 0.06, groves: 0.6, shrub: 0.02, puddles: 10, cover: Mat.Barro, soil: Mat.Turba, wildFood: Mat.HongoLadera },
  [Biome.Montaña]: { rock: 0.14, food: 0.02, groves: 0.2, shrub: 0.006, puddles: 0, cover: Mat.Pedregal, soil: Mat.Grava, wildFood: Mat.Liquen },
  [Biome.Selva]: { rock: 0.04, food: 0.07, groves: 3, shrub: 0.01, puddles: 2, cover: Mat.Hojarasca, soil: Mat.Arcilla, wildFood: Mat.Bayas },
};

/** Subsuelo según la geología: reparto de tierra, mineral y hongos por nivel, capas de piedra y menas. */
interface GeologyDef {
  soilBase: number;
  soilSlope: number;
  oreBase: number;
  oreSlope: number;
  /** Límite superior de la franja de hongos (sobre la tierra), como en las fases 1 a 3. */
  fungTop: number;
  pockets: number;
  /** Piedras de arriba hacia abajo. */
  layers: readonly Mat[];
  /** Menas cerca de la superficie y en lo hondo: [material, peso]. */
  shallow: readonly (readonly [Mat, number])[];
  deep: readonly (readonly [Mat, number])[];
  /** Tierra de los niveles hondos. */
  deepSoil: Mat;
}

const GEOLOGY: Record<number, GeologyDef> = {
  // Capas blandas, mucha tierra, poco mineral metálico; hulla y ámbar.
  [Geology.Sedimentaria]: {
    soilBase: 0.65, soilSlope: 0.12, oreBase: 0.015, oreSlope: 0.005, fungTop: 0.05, pockets: 2,
    layers: [Mat.Arenisca, Mat.Lutita, Mat.Conglomerado, Mat.Caliza],
    shallow: [[Mat.Hulla, 45], [Mat.Estano, 20], [Mat.Hierro, 15], [Mat.Ambar, 12], [Mat.Cobre, 8]],
    deep: [[Mat.Hulla, 25], [Mat.Hierro, 35], [Mat.Estano, 20], [Mat.Cobre, 20]],
    deepSoil: Mat.Arcilla,
  },
  // Roca dura, poca tierra, más mineral metálico.
  [Geology.Ignea]: {
    soilBase: 0.3, soilSlope: 0.12, oreBase: 0.03, oreSlope: 0.008, fungTop: 0.06, pockets: 1,
    layers: [Mat.Basalto, Mat.Obsidiana, Mat.Granito, Mat.Diorita],
    shallow: [[Mat.Cobre, 40], [Mat.Hierro, 40], [Mat.Estano, 10], [Mat.Plata, 10]],
    deep: [[Mat.Hierro, 35], [Mat.Cobre, 25], [Mat.Plata, 30], [Mat.Cuarzo, 10]],
    deepSoil: Mat.Grava,
  },
  // La montaña de siempre: mezcla, gemas y vetas (los números de las fases 1 a 3).
  [Geology.Metamorfica]: {
    soilBase: 0.5, soilSlope: 0.12, oreBase: 0.02, oreSlope: 0.006, fungTop: 0.06, pockets: 2,
    layers: [Mat.Esquisto, Mat.Pizarra, Mat.Marmol, Mat.Gneis, Mat.Cuarcita],
    shallow: [[Mat.Cobre, 40], [Mat.Estano, 20], [Mat.Hierro, 20], [Mat.Cuarzo, 20]],
    deep: [[Mat.Plata, 30], [Mat.Cuarzo, 30], [Mat.Cobre, 20], [Mat.Hierro, 20]],
    deepSoil: Mat.Grava,
  },
  // Blanda, muchas cuevas húmedas (hongos) y agua subterránea.
  [Geology.Caliza]: {
    soilBase: 0.45, soilSlope: 0.12, oreBase: 0.015, oreSlope: 0.004, fungTop: 0.075, pockets: 3,
    layers: [Mat.Toba, Mat.Caliza, Mat.Dolomia, Mat.Marmol],
    shallow: [[Mat.Hierro, 35], [Mat.Cobre, 30], [Mat.Hulla, 20], [Mat.Estano, 15]],
    deep: [[Mat.Plata, 30], [Mat.Hierro, 30], [Mat.Cobre, 25], [Mat.Cuarzo, 15]],
    deepSoil: Mat.Arcilla,
  },
};

/** Radio (Chebyshev) alrededor del centro donde no se ponen árboles, charcos ni ríos (campamento y primeros huertos). */
const CAMP_RADIUS = 8;

/** Hash entero de 32 bits de una posición (para ruido de valor y vetas coherentes). */
function hash3(x: number, y: number, z: number, salt: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z + 1, 0x9e3779b1) ^ salt;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Ruido de valor suave en [0, 1): celdas de `cell` casillas con interpolación bilineal. */
function valueNoise(x: number, y: number, z: number, cell: number, salt: number): number {
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  const fx = (x - gx * cell) / cell;
  const fy = (y - gy * cell) / cell;
  const v = (a: number, b: number) => hash3(a, b, z, salt) / 4294967296;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = v(gx, gy) + (v(gx + 1, gy) - v(gx, gy)) * sx;
  const bot = v(gx, gy + 1) + (v(gx + 1, gy + 1) - v(gx, gy + 1)) * sx;
  return top + (bot - top) * sy;
}

function pick(table: readonly (readonly [Mat, number])[], u: number): Mat {
  let total = 0;
  for (const [, w] of table) total += w;
  let r = u * total;
  for (const [m, w] of table) {
    if (r < w) return m;
    r -= w;
  }
  return table[table.length - 1][0];
}

/** Semilla del mapa: la de la partida, mezclada con la del lugar si el mundo eligió uno. */
function mapSeed(seed: number, site: SiteParams): number {
  return site.seed === 0 ? seed : (seed ^ Math.imul(site.seed >>> 0, 0x9e3779b1)) >>> 0;
}

export function generateMap(w: number, h: number, d: number, seed: number, site: SiteParams = DEFAULT_SITE): GameMap {
  const m = new GameMap(w, h, d);
  const bio = BIOMES[site.biome] ?? BIOMES[Biome.Bosque];
  const geo = GEOLOGY[site.geology] ?? GEOLOGY[Geology.Metamorfica];
  const ms = mapSeed(seed, site);
  // Umbrales de la superficie: con el lugar por defecto (vida 50, altura 50) dan 0.06 y 0.1, los de siempre.
  const rockP = Math.max(0.01, bio.rock + (site.elevation - 50) / 1000);
  const foodP = rockP + (bio.food * (site.life + 50)) / 100;
  const pockets = Math.max(0, geo.pockets + (site.rainfall >= 75 ? 1 : 0) - (site.rainfall <= 20 ? 1 : 0));

  // 1. Tipos de casilla (el mismo recorrido y flujo que las fases 1 a 3).
  const r = rng(ms, "terreno");
  for (let z = 0; z < d; z++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = m.idx(x, y, z);
        const v = r();
        if (z === 0) {
          m.tiles[i] = v < rockP ? Tile.Rock : v < foodP ? Tile.Fungus : Tile.Open; // rocas y plantas comestibles
          continue;
        }
        const soilShare = Math.max(0, geo.soilBase - z * geo.soilSlope); // más tierra cerca de la superficie
        let t = Tile.Rock;
        if (v < soilShare) t = Tile.Soil;
        else if (v < soilShare + geo.oreBase + z * geo.oreSlope) t = Tile.Ore; // más mineral en lo profundo
        else if (v < soilShare + geo.fungTop + z * geo.oreSlope) t = Tile.Fungus;
        m.tiles[i] = t;
      }
    }
    if (z > 0) {
      for (let k = 0; k < pockets; k++) {
        const cx = Math.floor(r() * w);
        const cy = Math.floor(r() * h);
        const rx = 2 + Math.floor(r() * 4);
        const ry = 2 + Math.floor(r() * 3);
        for (let y = cy - ry; y <= cy + ry; y++)
          for (let x = cx - rx; x <= cx + rx; x++)
            if (m.inBounds(x, y, z) && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) m.tiles[m.idx(x, y, z)] = Tile.Water;
      }
    }
  }

  // 2. Lo hondo: estratos de cavernas y acuífero.
  for (const cz of site.cavernDepths) if (Number.isInteger(cz) && cz >= 1 && cz < d) carveCavern(m, cz, ms);
  if (site.geology === Geology.Caliza && d >= 4 && site.rainfall >= 40) aquifer(m, 2, ms, site.rainfall);

  // 3. Materiales.
  assignMaterials(m, ms, bio, geo);

  // 4. Superficie según el bioma: plantas leñosas, agua.
  surface(m, ms, site, bio);

  // Zona de llegada despejada en el centro de la superficie.
  const cx = w >> 1;
  const cy = h >> 1;
  for (let y = cy - 4; y <= cy + 4; y++)
    for (let x = cx - 4; x <= cx + 4; x++) {
      const i = m.idx(x, y, 0);
      m.tiles[i] = Tile.Open;
      m.mats[i] = bio.cover;
    }
  return m;
}

/** Ciclo de la capa de piedra de (x, y, z): capas onduladas, de arriba hacia abajo. */
function stoneAt(m: GameMap, geo: GeologyDef, x: number, y: number, z: number, salt: number): Mat {
  const L = geo.layers.length;
  if (z === 0) return geo.layers[0];
  const wobble = (valueNoise(x, y, 0, 12, salt) - 0.5) * 1.4; // capas que suben y bajan ±0,7 niveles
  const f = (z - 1 + wobble) / Math.max(1, m.d - 1);
  const k = Math.max(0, Math.min(L - 1, Math.floor(f * L)));
  return geo.layers[k];
}

function assignMaterials(m: GameMap, seed: number, bio: BiomeDef, geo: GeologyDef): void {
  const salt = hash3(seed, 7, 3, 0x51ed270b);
  const { w, h, d } = m;
  const half = Math.max(1, d >> 1);
  for (let z = 0; z < d; z++)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = m.idx(x, y, z);
        const t = m.tiles[i];
        let mat: Mat;
        switch (t) {
          case Tile.Open:
            mat = z === 0 ? bio.cover : stoneAt(m, geo, x, y, z, salt);
            break;
          case Tile.Rock:
            mat = stoneAt(m, geo, x, y, z, salt);
            break;
          case Tile.Soil:
            mat = z <= 2 ? bio.soil : geo.deepSoil;
            break;
          case Tile.Ore: {
            // Vetas: la mena es la misma en celdas de 4×4 del nivel, así que se encuentran en grupo.
            const u = hash3(x >> 2, y >> 2, z, salt ^ 0x2545f491) / 4294967296;
            mat = pick(z <= half ? geo.shallow : geo.deep, u);
            break;
          }
          case Tile.Fungus:
            mat = z === 0 ? bio.wildFood : Mat.SetaCaverna;
            break;
          default:
            mat = Mat.None;
        }
        m.mats[i] = mat;
      }
}

/**
 * Estrato de cavernas en el nivel z: galerías abiertas (~40 % del nivel) con bosques de setas y charcas, sin tocar
 * los bordes. Se entra excavando: nada las conecta con la superficie al empezar.
 */
function carveCavern(m: GameMap, z: number, seed: number): void {
  const r = rng(seed, `cavernas:${z}`);
  const salt = (r() * 4294967296) >>> 0;
  for (let y = 1; y < m.h - 1; y++)
    for (let x = 1; x < m.w - 1; x++) {
      const n = valueNoise(x, y, z, 10, salt) * 0.7 + valueNoise(x, y, z, 4, salt ^ 0x68e31da4) * 0.3;
      if (n < 0.52) continue;
      const i = m.idx(x, y, z);
      if (m.tiles[i] === Tile.Water) continue;
      const v = r();
      m.tiles[i] = n > 0.8 ? Tile.Water : v < 0.1 ? Tile.Fungus : Tile.Open;
    }
}

/**
 * Acuífero en la caliza: en el nivel z, la roca porosa está empapada; muchas casillas son agua (no se excavan) y
 * hay que rodearlas o bajar por otro lado. Las celdas mojadas siguen un ruido suave (manchas, no sal).
 */
function aquifer(m: GameMap, z: number, seed: number, rainfall: number): void {
  const salt = hash3(seed, 11, z, 0x3c6ef372);
  const level = 0.72 - (rainfall - 40) / 250; // más lluvia, más agua
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const i = m.idx(x, y, z);
      const t = m.tiles[i];
      if (t !== Tile.Rock && t !== Tile.Soil) continue;
      if (valueNoise(x, y, z, 6, salt) > level) m.tiles[i] = Tile.Water;
    }
}

/** Plantas leñosas (bosquecillos y matorral), charcos y río, lejos del campamento. */
function surface(m: GameMap, seed: number, site: SiteParams, bio: BiomeDef): void {
  const r = rng(seed, "superficie");
  const { w, h } = m;
  const cx = w >> 1;
  const cy = h >> 1;
  const far = (x: number, y: number) => Math.max(Math.abs(x - cx), Math.abs(y - cy)) > CAMP_RADIUS && x > 0 && y > 0 && x < w - 1 && y < h - 1;
  const put = (x: number, y: number, t: Tile, mat: Mat) => {
    const i = m.idx(x, y, 0);
    m.tiles[i] = t;
    m.mats[i] = mat;
  };
  const lifeK = (site.life + 50) / 100;
  // Bosquecillos: árboles apretados alrededor de un centro.
  const groves = Math.round(((w * h) / 1024) * bio.groves * lifeK);
  for (let g = 0; g < groves; g++) {
    const gx = Math.floor(r() * w);
    const gy = Math.floor(r() * h);
    const rad = 1 + Math.floor(r() * 3);
    for (let y = gy - rad; y <= gy + rad; y++)
      for (let x = gx - rad; x <= gx + rad; x++) {
        if (!far(x, y) || (x - gx) ** 2 + (y - gy) ** 2 > rad * rad + 1) continue;
        if (r() < 0.55 && m.tiles[m.idx(x, y, 0)] === Tile.Open) put(x, y, Tile.Soil, Mat.Arbol);
      }
  }
  // Matorral suelto.
  const shrub = bio.shrub * lifeK;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) if (r() < shrub && far(x, y) && m.tiles[m.idx(x, y, 0)] === Tile.Open) put(x, y, Tile.Soil, Mat.Matorral);
  // Charcos (pantano, selva).
  const puddles = Math.round(((w * h) / 4096) * bio.puddles);
  for (let k = 0; k < puddles; k++) {
    const px = Math.floor(r() * w);
    const py = Math.floor(r() * h);
    const rad = 1 + Math.floor(r() * 2);
    for (let y = py - rad; y <= py + rad; y++)
      for (let x = px - rad; x <= px + rad; x++) if (far(x, y) && (x - px) ** 2 + (y - py) ** 2 <= rad * rad) put(x, y, Tile.Water, Mat.None);
  }
  // Río: cruza el mapa de lado a lado, serpenteando, lejos del campamento. Charcos y río dejan siempre un borde
  // seco a cada lado por donde pasar (no cortan el mapa en dos: el río tiene vados cada tanto).
  if (site.surfaceWater) {
    const vertical = r() < 0.5;
    const span = vertical ? w : h;
    const side = r() < 0.5 ? -1 : 1;
    const off = CAMP_RADIUS + 5 + Math.floor(r() * Math.max(1, span / 2 - CAMP_RADIUS - 9));
    const base = (span >> 1) + side * off;
    const phase = r() * Math.PI * 2;
    const len = vertical ? h : w;
    const ford = 9 + Math.floor(r() * 6);
    for (let s = 0; s < len; s++) {
      if (s % ford === ford - 1) continue; // vado
      const c = base + Math.round(2 * Math.sin(s / 7 + phase));
      for (let k = 0; k < 2; k++) {
        const x = vertical ? c + k : s;
        const y = vertical ? s : c + k;
        if (m.inBounds(x, y, 0) && Math.max(Math.abs(x - cx), Math.abs(y - cy)) > CAMP_RADIUS) put(x, y, Tile.Water, Mat.None);
      }
    }
  }
}
