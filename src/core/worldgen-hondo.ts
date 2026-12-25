import { GameMap, Tile } from "./map";
import { Mat } from "./materials";
import { DEFAULT_SITE, type SiteParams } from "./world/site";
import { hash3, valueNoise } from "./world/noise";
import { generateMap } from "./worldgen";
import { capaDe, esCaverna, marDe, nivelesDe, rocaDe, TIBIA_NIVELES, type Capa } from "./hondo/capas";
import { NIVELES_HOY } from "../content/hondo";
import { MARCO_NIVELES } from "../content/marco";
import { LOCAL_GEN_VERSION } from "./worldgen";

/**
 * Fase 10, tramo 10f, "Lo hondo": el generador por capa de los niveles de debajo del mapa de hoy (docs/diseno.md,
 * regla 8 de "Varias ciudades y mapas grandes" y fila 10f; decisión "Fase 10, tramo 10f" en docs/decisiones.md).
 *
 * Enchufado en la 6c-3 ("el fondo se abre al bajar", src/core/marco): `LOCAL_GEN_VERSION` 4 conservando la 3 (los
 * diez niveles de arriba salen idénticos, ver abajo). El marco pide cada bloque de los niveles que se abren con
 * `generarBloqueHondo` (de a 2 por tick) y el guardado rehace lo virgen con `mapaBase`.
 *
 * Cómo:
 *  - Los NIVELES_HOY niveles de arriba son exactamente los de `generateMap(w, h, NIVELES_HOY, semilla, lugar)`: una
 *    partida de hoy que se abra hacia abajo no cambia una sola casilla de lo que ya tiene.
 *  - De ahí para abajo cada casilla sale SOLO de su posición, la semilla y el lugar (ruido entero y `hash3`, sin flujo
 *    de azar que recorra el mapa en orden): un bloque de 16 × 16 × 1 se puede generar solo, en cualquier orden, que es
 *    lo que pide el generador por bloque de la 6c-3. Misma salida en cualquier motor (enteros, AUD4-11).
 *  - Por capa (`capaDe`): roca con vetas (más ricas en la roca media; plata y cuarzo en la roca honda alta; piedra imán
 *    y cobre gris en la roca honda), galerías talladas en las cavernas (la media ~35 % abierta en su nivel central, la
 *    honda ~50 %, con bosques de setas y charcas), la roca tibia (roca de brasa) los dos niveles encima del mar, el Mar
 *    de Brasa (brasa con islas de roca de brasa en su primer nivel) y la piedra fundida debajo (todo brasa).
 */

/** Semilla del mapa: la misma mezcla que worldgen.ts (la de la partida con la del lugar). */
function semillaMapa(seed: number, site: SiteParams): number {
  return site.seed === 0 ? seed : (seed ^ Math.imul(site.seed >>> 0, 0x9e3779b1)) >>> 0;
}

/** Elige de la tabla con pesos según `u` (entero sin signo), sin flotantes (como `pick` de worldgen.ts). */
function elegir(tabla: readonly (readonly [Mat, number])[], u: number): Mat {
  let total = 0;
  for (const [, w] of tabla) total += w;
  let r = ((u >>> 16) * total) >>> 16;
  for (const [m, w] of tabla) {
    if (r < w) return m;
    r -= w;
  }
  return tabla[tabla.length - 1][0];
}

/** Lo que el generador necesita saber de una partida, calculado una vez. */
export interface GenHondo {
  semilla: number;
  site: SiteParams;
  mar: number;
  w: number;
  h: number;
  d: number;
  /**
   * Fase 6c-3, tajada 3 (punto 3 de "Lo que queda de 10f"): cuántos estratos de cavernas tiene la celda del mundo
   * (`site.cavernDepths`, 0 a 3), que deciden también lo hondo: 0, roca maciza; 1, la caverna media; 2, la media y la
   * honda; 3, las dos más abiertas. −1 = sin celda (partida sin mundo, mapas de prueba) o generador de antes de la 5: las
   * dos, como siempre.
   */
  cav: number;
}

/** Estratos de cavernas de la celda que cuentan para lo hondo (−1 = sin celda o generador viejo: las dos cavernas). */
export function cavernasHondas(site: SiteParams, gen = LOCAL_GEN_VERSION): number {
  return gen >= 5 && site.worldX >= 0 ? Math.min(3, site.cavernDepths.length) : -1;
}

export function genHondo(w: number, h: number, d: number, seed: number, site: SiteParams = DEFAULT_SITE, gen = LOCAL_GEN_VERSION): GenHondo {
  return { semilla: semillaMapa(seed, site), site, mar: marDe(site), w, h, d, cav: cavernasHondas(site, gen) };
}

/** Si la celda tiene la caverna de esa capa (la alta sale de worldgen.ts, no de aquí). */
function hayCaverna(capa: Capa, g: GenHondo): boolean {
  if (g.cav < 0) return true;
  return capa === "caverna_media" ? g.cav >= 1 : capa === "caverna_honda" ? g.cav >= 2 : true;
}

/** Cuán abierta está la caverna en el nivel z: 0 = nada; más cerca del nivel central, más abierta (umbral 0..2550). */
function umbralCaverna(capa: Capa, z: number, g: GenHondo): number {
  // Con los niveles del marco (no los del mapa): una casilla sale igual se abra el fondo de una vez o de a 8 (6c-3).
  const [a, b] = nivelesDe(capa, g.mar, Math.max(g.d, MARCO_NIVELES));
  const centro = (a + b) >> 1;
  const lejos = Math.abs(z - centro);
  // Umbral del ruido (2 octavas, 0..2550): bajo = más abierto. Honda: ~50 % en el centro; media: ~35 %.
  const base = capa === "caverna_honda" ? 1250 : capa === "caverna_media" ? 1420 : 1500;
  // Una celda con tres estratos tiene lo hondo más hueco (6c-3, tajada 3).
  return base + lejos * 110 - (g.cav >= 3 ? 80 : 0);
}

/**
 * Tipo y material de la casilla (x, y, z) de lo hondo (z ≥ NIVELES_HOY). Pura: lo mismo en cualquier orden.
 */
export function casillaHonda(g: GenHondo, x: number, y: number, z: number): [Tile, Mat] {
  const capa = capaDe(z, g.mar);
  const s = g.semilla;
  if (capa === "fundido") return [Tile.Brasa, Mat.RocaBrasa];
  if (capa === "mar_de_brasa") {
    // Primer nivel del mar: islas de roca de brasa (~25 %) que no se cavan hacia abajo sin aviso; debajo, todo brasa.
    if (z === g.mar && valueNoise(hash3(s, 51, 7, 0x6a09e667), z, x, y, 6) > 190) return [Tile.Rock, Mat.RocaBrasa];
    return [Tile.Brasa, Mat.RocaBrasa];
  }
  // La roca tibia: los niveles justo encima del mar son roca de brasa (se ven negros y tibios antes de llegar).
  if (z >= g.mar - TIBIA_NIVELES) {
    const u = hash3(s ^ 0x3c6ef372, x, y, z);
    if (((u >>> 8) & 1023) < 18) return [Tile.Ore, elegir(rocaDe("roca_honda", g.site.geology).menas, u)];
    return [Tile.Rock, Mat.RocaBrasa];
  }
  const roca = rocaDe(capa, g.site.geology);
  const borde = x === 0 || y === 0 || x === g.w - 1 || y === g.h - 1;
  if (esCaverna(capa) && !borde && hayCaverna(capa, g)) {
    const salt = hash3(s, 24, z, 0x510e527f);
    const n = valueNoise(salt, z, x, y, 11) * 7 + valueNoise(salt ^ 0x68e31da4, z, x, y, 4) * 3;
    const umbral = umbralCaverna(capa, z, g);
    if (n >= umbral) {
      const v = hash3(s ^ 0x1f83d9ab, x, y, z) & 1023;
      // Charcas en lo más abierto; bosques de setas (más en la honda).
      if (n > umbral + 760) return [Tile.Water, Mat.None];
      if (v < (capa === "caverna_honda" ? 180 : 100)) return [Tile.Fungus, Mat.SetaCaverna];
      return [Tile.Open, roca.piedra];
    }
  }
  // Roca con vetas: la mena es la misma en celdas de 4 × 4 del nivel (se encuentran en grupo, como arriba).
  const u = hash3(s ^ 0x2545f491, x, y, z);
  if (((u >>> 4) & 1023) < roca.menaPorMil) return [Tile.Ore, elegir(roca.menas, hash3(s ^ 0x9b05688c, x >> 2, y >> 2, z))];
  return [Tile.Rock, roca.piedra];
}

/** Genera en `m` la tajada de lo hondo [x0, x1) × [y0, y1) del nivel z (un bloque de la 6c-3 es 16 × 16 × 1). */
export function generarBloqueHondo(m: GameMap, g: GenHondo, x0: number, y0: number, x1: number, y1: number, z: number): void {
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = m.idx(x, y, z);
      const [t, mat] = casillaHonda(g, x, y, z);
      m.tiles[i] = t;
      m.mats[i] = mat;
    }
}

/**
 * Mapa entero con lo hondo: los NIVELES_HOY de arriba como hoy y el resto por capa. Para las pruebas (un mapa de
 * prueba hondo, p. ej. 64 × 64 × 56) y, cuando llegue la 6c-3, como referencia de su generador por bloque.
 */
export function generarMapaHondo(w: number, h: number, d: number, seed: number, site: SiteParams = DEFAULT_SITE, gen = LOCAL_GEN_VERSION): GameMap {
  const arriba = generateMap(w, h, Math.min(d, NIVELES_HOY), seed, site);
  if (d <= NIVELES_HOY) return arriba;
  const m = new GameMap(w, h, d);
  m.cover = arriba.cover;
  m.tiles.set(arriba.tiles);
  m.mats.set(arriba.mats);
  const g = genHondo(w, h, d, seed, site, gen);
  for (let z = NIVELES_HOY; z < d; z++) generarBloqueHondo(m, g, 0, 0, w, h, z);
  return m;
}

/**
 * Fase 6c-3: el mapa que da el generador local de la versión `gen` (lo virgen de una partida guardada). Hasta
 * NIVELES_HOY niveles, o con un generador de antes de la 4, el de siempre (`generateMap`); con más, lo hondo.
 */
export function mapaBase(w: number, h: number, d: number, seed: number, site: SiteParams = DEFAULT_SITE, gen = LOCAL_GEN_VERSION): GameMap {
  return d <= NIVELES_HOY || gen < 4 ? generateMap(w, h, d, seed, site) : generarMapaHondo(w, h, d, seed, site, gen);
}
