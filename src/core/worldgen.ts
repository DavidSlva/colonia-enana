import { GameMap, Tile, TILE_INFO } from "./map";
import { rng } from "./rng";
import { Mat, MATERIAL_DEFS } from "./materials";
import { Biome, Geology, DEFAULT_SITE, type SiteParams } from "./world/site";
import { hash3, valueNoise } from "./world/noise";
import { dibujarRuinas } from "./world/ruinas-mapa";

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
 *
 * El ruido (capas de piedra, cavernas, acuífero, vetas) y el vaivén del río son enteros (world/noise.ts y una tabla):
 * misma salida en cualquier motor (AUD4-11). Si cambia lo que genera este archivo para una semilla y un lugar dados,
 * sube LOCAL_GEN_VERSION: el guardado rehace los materiales desde la semilla y el lugar (save.ts) y la anota.
 */

/**
 * Versión del generador del mapa local. 1: fase 4 con ruido en flotantes y Math.sin en el río; 2: ruido entero
 * (AUD4-11); 3: las ruinas de la historia previa (fase 8b, `site.ruinas`, world/ruinas-mapa.ts); 4: lo hondo debajo del
 * nivel 10 (fase 6c-3, `mapaBase` de worldgen-hondo.ts; un mapa de 10 niveles o menos es el de la 3); 5: lo hondo según la
 * celda del mundo (cuántas cavernas hondas, 6c-3 tajada 3) y la tierra de afuera de un mapa crecido a lo ancho
 * (marco/afuera.ts, `mapaBaseAncho`). Sin `site.ruinas` la
 * 3 da exactamente el mapa de la 2, así que el guardado las trata como el mismo generador (`MISMO_GEN`). El guardado v5 la anota: con otra versión, los materiales se rehacen con este generador y se corrigen
 * según el tipo de casilla guardado (`repairMaterials`).
 */
export const LOCAL_GEN_VERSION = 5;
/**
 * Versiones del generador que dan el mismo mapa que la actual para un lugar sin ruinas (las partidas de antes). La 4
 * (fase 6c-3, "el fondo se abre al bajar") genera los niveles de debajo del 10 con lo hondo de 10f
 * (worldgen-hondo.ts, `mapaBase`); hasta el nivel 10 es la 3 sin cambios. La 5 cambia solo lo hondo de un lugar con
 * celda del mundo (y lo de afuera de un mapa crecido): `mapaBase` recibe la versión guardada.
 */
export const MISMO_GEN: readonly number[] = [2, 3, 4, 5];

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

/** Vaivén del río: round(2·sen(2πk/44)), un ciclo cada 44 casillas (antes 2·sen(s/7), en flotantes). */
const RIVER_SWAY: readonly number[] = [
  0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 0, 0, 0, -1, -1, -1, -1, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -1, -1, -1, -1, 0,
];

/** Radio (Chebyshev) alrededor del centro donde no se ponen árboles, charcos ni ríos (campamento y primeros huertos). */
const CAMP_RADIUS = 8;

/** Elige de la tabla con pesos según `u` (entero de 32 bits sin signo), sin flotantes. */
function pick(table: readonly (readonly [Mat, number])[], u: number): Mat {
  let total = 0;
  for (const [, w] of table) total += w;
  let r = ((u >>> 16) * total) >>> 16;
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
  const bio = biomeOf(site);
  m.cover = bio.cover;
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
  const matAt = materialPicker(m, ms, bio, geo);
  for (let z = 0; z < d; z++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m.mats[m.idx(x, y, z)] = matAt(m.tiles[m.idx(x, y, z)], x, y, z);

  // 4. Superficie según el bioma: plantas leñosas, agua.
  surface(m, ms, site, bio);

  // 5. Fase 8b: las ruinas de los de antes (flujo propio "ruinas"; sin ruinas, nada cambia).
  if (site.ruinas?.length) dibujarRuinas(m, site.ruinas, ms);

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

function biomeOf(site: SiteParams): BiomeDef {
  return BIOMES[site.biome] ?? BIOMES[Biome.Bosque];
}

/** Cubierta del suelo de la superficie del lugar (lo que queda donde se taló un árbol o un matorral). */
export function coverOf(site: SiteParams): Mat {
  return biomeOf(site).cover;
}

/** Ciclo de la capa de piedra de (x, y, z): capas onduladas, de arriba hacia abajo. Enteros. */
function stoneAt(m: GameMap, geo: GeologyDef, x: number, y: number, z: number, salt: number): Mat {
  const L = geo.layers.length;
  if (z === 0) return geo.layers[0];
  // Capas que suben y bajan ±0,7 niveles: el ruido 0..255 pasa a 1/256 de nivel (×1,4).
  const wobble = ((valueNoise(salt, 0, x, y, 12) - 128) * 358) >> 8;
  const k = Math.floor((((z - 1) * 256 + wobble) * L) / (256 * Math.max(1, m.d - 1)));
  return geo.layers[Math.max(0, Math.min(L - 1, k))];
}

/**
 * Material que le toca a una casilla de tipo `t` en (x, y, z), según el lugar. Lo usa el generador y, al cargar
 * partidas de otra versión, `repairMaterials`. Las plantas leñosas (bosquecillos y matorral) no salen de aquí:
 * las pone `surface` encima.
 */
function materialPicker(m: GameMap, seed: number, bio: BiomeDef, geo: GeologyDef): (t: number, x: number, y: number, z: number) => Mat {
  const salt = hash3(seed, 7, 3, 0x51ed270b);
  const half = Math.max(1, m.d >> 1);
  return (t, x, y, z) => {
    switch (t) {
      case Tile.Open:
        return z === 0 ? bio.cover : stoneAt(m, geo, x, y, z, salt);
      case Tile.Rock:
        return stoneAt(m, geo, x, y, z, salt);
      case Tile.Soil:
        return z <= 2 ? bio.soil : geo.deepSoil;
      case Tile.Ore:
        // Vetas: la mena es la misma en celdas de 4×4 del nivel, así que se encuentran en grupo.
        return pick(z <= half ? geo.shallow : geo.deep, hash3(salt ^ 0x2545f491, x >> 2, y >> 2, z));
      case Tile.Fungus:
        return z === 0 ? bio.wildFood : Mat.SetaCaverna;
      default:
        return Mat.None;
    }
  };
}

/**
 * Corrige los materiales de `m` donde el tipo de casilla guardado no es el que da el generador (`gen`, el mapa
 * rehecho con la semilla y el lugar): partidas v3 (sin capa de materiales) y v5 de otra versión del generador
 * (AUD4-02). Donde la casilla guardada es sólida y distinta, toma el material que le toca a su tipo. Donde quedó
 * abierta (excavada, huerto, escalera, hoguera), conserva la piedra de lo que había, salvo que fuera agua (sin
 * material) o una planta leñosa: entonces toma el de suelo abierto. Al final, ninguna planta leñosa queda fuera de
 * Tile.Soil. Devuelve cuántas casillas cambió.
 */
export function repairMaterials(m: GameMap, gen: GameMap, seed: number, site: SiteParams): number {
  const geo = GEOLOGY[site.geology] ?? GEOLOGY[Geology.Metamorfica];
  const matAt = materialPicker(m, mapSeed(seed, site), biomeOf(site), geo);
  let n = 0;
  for (let z = 0; z < m.d; z++)
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) {
        const i = m.idx(x, y, z);
        const t = m.tiles[i];
        const g = gen.tiles[i];
        let mat = m.mats[i];
        if (t !== g) {
          if (TILE_INFO[t].solid) mat = matAt(t, x, y, z);
          else if (g === Tile.Water || MATERIAL_DEFS[mat]?.kind === "planta") mat = matAt(Tile.Open, x, y, z);
        }
        if (t !== Tile.Soil && MATERIAL_DEFS[mat]?.kind === "planta") mat = matAt(Tile.Open, x, y, z);
        if (mat !== m.mats[i]) {
          m.mats[i] = mat;
          n++;
        }
      }
  return n;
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
      // Dos octavas de ruido entero (pesos 7 y 3, 0..2550): galería desde 52 %, agua desde 80 %.
      const n = valueNoise(salt, z, x, y, 10) * 7 + valueNoise(salt ^ 0x68e31da4, z, x, y, 4) * 3;
      if (n < 1326) continue;
      const i = m.idx(x, y, z);
      if (m.tiles[i] === Tile.Water) continue;
      const v = r();
      m.tiles[i] = n > 2040 ? Tile.Water : v < 0.1 ? Tile.Fungus : Tile.Open;
    }
}

/**
 * Acuífero en la caliza: en el nivel z, la roca porosa está empapada; muchas casillas son agua (no se excavan) y
 * hay que rodearlas o bajar por otro lado. Las celdas mojadas siguen un ruido suave (manchas, no sal).
 */
function aquifer(m: GameMap, z: number, seed: number, rainfall: number): void {
  const salt = hash3(seed, 11, z, 0x3c6ef372);
  // Umbral 0,72 − (lluvia − 40) / 250 (más lluvia, más agua), en enteros: ruido/256 > (220 − lluvia)/250.
  const level = (220 - rainfall) * 256;
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const i = m.idx(x, y, z);
      const t = m.tiles[i];
      if (t !== Tile.Rock && t !== Tile.Soil) continue;
      if (valueNoise(salt, z, x, y, 6) * 250 > level) m.tiles[i] = Tile.Water;
    }
}

/** Plantas leñosas (bosquecillos y matorral), charcos y río, lejos del campamento. */
function surface(m: GameMap, seed: number, site: SiteParams, bio: BiomeDef, rioOut?: { v?: Rio }): void {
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
    const phase = Math.floor(r() * RIVER_SWAY.length);
    const len = vertical ? h : w;
    const ford = 9 + Math.floor(r() * 6);
    if (rioOut) rioOut.v = { vertical, base, phase, ford };
    for (let s = 0; s < len; s++) {
      if (s % ford === ford - 1) continue; // vado
      const c = base + RIVER_SWAY[(s + phase) % RIVER_SWAY.length];
      for (let k = 0; k < 2; k++) {
        const x = vertical ? c + k : s;
        const y = vertical ? s : c + k;
        if (m.inBounds(x, y, 0) && Math.max(Math.abs(x - cx), Math.abs(y - cy)) > CAMP_RADIUS) put(x, y, Tile.Water, Mat.None);
      }
    }
  }
}

/** El cauce del río de un mapa nacido (sale del flujo "superficie"): el lado, la línea, el vaivén y cada cuántas hay vado. */
interface Rio {
  vertical: boolean;
  base: number;
  phase: number;
  ford: number;
}

/**
 * Fase 6c-3, tajada 3 ("tomar tierra", marco/afuera.ts; `LOCAL_GEN_VERSION` 5): la tierra de afuera de un mapa nacido de
 * `w0` × `h0`, por posición. Da el tipo y el material de la casilla (x, y, z) de los NIVELES de arriba (z < `dArriba`,
 * los de `generateMap`) que cae fuera del mapa nacido (x ≥ w0 o y ≥ h0). Cada casilla sale solo de su posición, la
 * semilla y el lugar (hash y ruido enteros; sin flujo de azar que recorra el mapa en orden): la superficie con la roca,
 * los hongos, los bosquecillos, el matorral y los charcos del bioma, el río que sigue (el mismo cauce del mapa nacido),
 * las capas de tierra, mineral y hongos de la geología, los estratos de cavernas de la celda y el acuífero de la caliza.
 * Los materiales salen de la misma tabla que el mapa nacido. Lo nacido no cambia nunca.
 */
export function arribaAfuera(w0: number, h0: number, dArriba: number, seed: number, site: SiteParams = DEFAULT_SITE): (x: number, y: number, z: number) => [Tile, Mat] {
  const bio = biomeOf(site);
  const geo = GEOLOGY[site.geology] ?? GEOLOGY[Geology.Metamorfica];
  const ms = mapSeed(seed, site);
  const rockP = Math.max(0.01, bio.rock + (site.elevation - 50) / 1000);
  const foodP = rockP + (bio.food * (site.life + 50)) / 100;
  const lifeK = (site.life + 50) / 100;
  // El río: el mismo flujo "superficie" del mapa nacido, repetido en un mapa de prueba (solo la superficie).
  let rio: Rio | null = null;
  if (site.surfaceWater) {
    const out: { v?: Rio } = {};
    surface(new GameMap(w0, h0, 1), ms, site, bio, out);
    rio = out.v ?? null;
  }
  const matAt = materialPicker({ d: dArriba } as GameMap, ms, bio, geo);
  const cav = new Map<number, number>();
  for (const cz of site.cavernDepths) if (Number.isInteger(cz) && cz >= 1 && cz < dArriba) cav.set(cz, (rng(ms, `cavernas:${cz}`)() * 4294967296) >>> 0);
  const acuifero = site.geology === Geology.Caliza && dArriba >= 4 && site.rainfall >= 40;
  const sT = hash3(ms, 91, 17, 0x243f6a88);
  const sG = hash3(ms, 92, 19, 0x85a308d3);
  const sP = hash3(ms, 93, 23, 0x13198a2e);
  const sA = hash3(ms, 11, 2, 0x3c6ef372);
  // Cuánto cubren los bosquecillos y los charcos (los del mapa nacido, por casilla: ~9 casillas por bosquecillo, la mitad
  // con árbol; ~7 por charco) pasado a un umbral de ruido.
  const bosque = Math.min(0.45, ((bio.groves * lifeK) / 1024) * 9 * 2);
  const charco = Math.min(0.3, (bio.puddles / 4096) * 7);
  const umbralBosque = 255 - Math.round(bosque * 255);
  const umbralCharco = 255 - Math.round(charco * 255);
  const frac = (u: number) => (u >>> 8) / 16777216;
  return (x, y, z) => {
    const v = frac(hash3(sT, x, y, z));
    if (z === 0) {
      if (rio) {
        const s = rio.vertical ? y : x;
        const a = rio.vertical ? x : y;
        const c = rio.base + RIVER_SWAY[(s + rio.phase) % RIVER_SWAY.length];
        if (s % rio.ford !== rio.ford - 1 && (a === c || a === c + 1)) return [Tile.Water, Mat.None];
      }
      if (charco > 0 && valueNoise(sP, 0, x, y, 4) > umbralCharco) return [Tile.Water, Mat.None];
      if (bosque > 0 && valueNoise(sG, 0, x, y, 5) > umbralBosque && frac(hash3(sG, x, y, 1)) < 0.55) return [Tile.Soil, Mat.Arbol];
      if (frac(hash3(sG, x, y, 2)) < bio.shrub * lifeK) return [Tile.Soil, Mat.Matorral];
      const t = v < rockP ? Tile.Rock : v < foodP ? Tile.Fungus : Tile.Open;
      return [t, matAt(t, x, y, 0)];
    }
    const soilShare = Math.max(0, geo.soilBase - z * geo.soilSlope);
    let t: Tile = Tile.Rock;
    if (v < soilShare) t = Tile.Soil;
    else if (v < soilShare + geo.oreBase + z * geo.oreSlope) t = Tile.Ore;
    else if (v < soilShare + geo.fungTop + z * geo.oreSlope) t = Tile.Fungus;
    const salt = cav.get(z);
    if (salt !== undefined) {
      const n = valueNoise(salt, z, x, y, 10) * 7 + valueNoise(salt ^ 0x68e31da4, z, x, y, 4) * 3;
      if (n >= 1326) t = n > 2040 ? Tile.Water : frac(hash3(salt, x, y, z)) < 0.1 ? Tile.Fungus : Tile.Open;
    }
    if (acuifero && z === 2 && (t === Tile.Rock || t === Tile.Soil) && valueNoise(sA, z, x, y, 6) * 250 > (220 - site.rainfall) * 256) t = Tile.Water;
    return [t, matAt(t, x, y, z)];
  };
}
