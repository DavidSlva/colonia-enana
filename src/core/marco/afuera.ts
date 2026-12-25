/**
 * Fase 6c-3, tajada 3 ("tomar tierra"; decisión "Fase 6c-3, tajada 3" en docs/decisiones.md): la tierra de afuera de un
 * mapa crecido a lo ancho y el mapa base que rehace lo virgen de una partida crecida. Sin imports de los sistemas: lo
 * usan el guardado (save.ts), el marco y la Sim.
 *
 * Un mapa crecido es el mapa nacido (w0 × h0, el de siempre: `mapaBase`) en la esquina (0, 0) y, a su este y su sur, lo
 * de afuera, casilla por casilla (`casillaAfuera`): arriba, `arribaAfuera` de worldgen.ts; debajo del nivel 10, lo
 * hondo de 10f (`casillaHonda`, medido con el marco entero para que no haya bordes adentro).
 */
import { GameMap, Tile } from "../map";
import type { Mat } from "../materials";
import type { Sim } from "../sim";
import { DEFAULT_SITE, type SiteParams } from "../world/site";
import { arribaAfuera, LOCAL_GEN_VERSION } from "../worldgen";
import { casillaHonda, genHondo, mapaBase, type GenHondo } from "../worldgen-hondo";
import { NIVELES_HOY } from "../../content/hondo";
import { MARCO_ANCHO, MARCO_NIVELES } from "../../content/marco";

/** Lo que el generador de afuera necesita de una partida, calculado una vez. */
export interface GenAfuera {
  w0: number;
  h0: number;
  arriba: (x: number, y: number, z: number) => [Tile, Mat];
  hondo: GenHondo;
}

export function genAfuera(w0: number, h0: number, seed: number, site: SiteParams = DEFAULT_SITE, gen = LOCAL_GEN_VERSION): GenAfuera {
  return { w0, h0, arriba: arribaAfuera(w0, h0, NIVELES_HOY, seed, site), hondo: genHondo(MARCO_ANCHO, MARCO_ANCHO, MARCO_NIVELES, seed, site, gen) };
}

/** Tipo y material de la casilla (x, y, z) de afuera del mapa nacido (x ≥ w0 o y ≥ h0). Pura: lo mismo en cualquier orden. */
export function casillaAfuera(g: GenAfuera, x: number, y: number, z: number): [Tile, Mat] {
  return z < NIVELES_HOY ? g.arriba(x, y, z) : casillaHonda(g.hondo, x, y, z);
}

/**
 * El mapa base (lo virgen) de un mapa de w × h × d nacido de w0 × h0: lo nacido como siempre y lo de afuera por
 * posición. Sin crecer (w0 = w, h0 = h) es `mapaBase`.
 */
export function mapaBaseAncho(w: number, h: number, d: number, w0: number, h0: number, seed: number, site: SiteParams = DEFAULT_SITE, gen = LOCAL_GEN_VERSION): GameMap {
  const nacido = mapaBase(w0, h0, d, seed, site, gen);
  if (w0 === w && h0 === h) return nacido;
  const m = new GameMap(w, h, d);
  m.cover = nacido.cover;
  const g = genAfuera(w0, h0, seed, site, gen);
  for (let z = 0; z < d; z++)
    for (let y = 0; y < h; y++) {
      const row = (z * h + y) * w;
      if (y < h0) {
        const src = (z * h0 + y) * w0;
        m.tiles.set(nacido.tiles.subarray(src, src + w0), row);
        m.mats.set(nacido.mats.subarray(src, src + w0), row);
      }
      for (let x = y < h0 ? w0 : 0; x < w; x++) {
        const [t, mat] = casillaAfuera(g, x, y, z);
        m.tiles[row + x] = t;
        m.mats[row + x] = mat;
      }
    }
  return m;
}

/** Tamaño con que nació el mapa de cada partida crecida (sin entrada: nació del tamaño que tiene). */
const nacidos = new WeakMap<Sim, [number, number]>();

export function naceDe(sim: Sim): [number, number] {
  return nacidos.get(sim) ?? [sim.map.w, sim.map.h];
}
export function ponerNace(sim: Sim, w0: number, h0: number): void {
  if (w0 === sim.map.w && h0 === sim.map.h) nacidos.delete(sim);
  else nacidos.set(sim, [w0, h0]);
}

/** El tamaño de nacimiento que trae el bloque "marco" de una partida guardada (FORMAT 2), o null. */
export function naceDelBlob(buf: ArrayBuffer | undefined): [number, number] | null {
  if (!buf) return null;
  try {
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as { nace?: unknown };
    const n = o?.nace;
    if (Array.isArray(n) && n.length === 2 && n.every((v) => Number.isInteger(v) && v > 0)) return [n[0], n[1]];
  } catch {
    return null;
  }
  return null;
}
