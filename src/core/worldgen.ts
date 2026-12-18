import { GameMap, Tile } from "./map";
import { rng } from "./rng";

/**
 * Genera una montaña: la superficie (z = 0) es terreno abierto con algunas rocas,
 * y debajo hay capas de tierra, roca, mineral, hongos y bolsas de agua.
 */
export function generateMap(w: number, h: number, d: number, seed: number): GameMap {
  const m = new GameMap(w, h, d);
  const r = rng(seed, "terreno");
  for (let z = 0; z < d; z++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = m.idx(x, y, z);
        const v = r();
        if (z === 0) {
          m.tiles[i] = v < 0.06 ? Tile.Rock : v < 0.1 ? Tile.Fungus : Tile.Open; // rocas y plantas comestibles
          continue;
        }
        const soilShare = Math.max(0, 0.5 - z * 0.12); // más tierra cerca de la superficie
        let t = Tile.Rock;
        if (v < soilShare) t = Tile.Soil;
        else if (v < soilShare + 0.02 + z * 0.006) t = Tile.Ore; // más mineral en lo profundo
        else if (v < soilShare + 0.06 + z * 0.006) t = Tile.Fungus;
        m.tiles[i] = t;
      }
    }
    if (z > 0) {
      for (let k = 0; k < 2; k++) {
        const cx = Math.floor(r() * w);
        const cy = Math.floor(r() * h);
        const rx = 2 + Math.floor(r() * 4);
        const ry = 2 + Math.floor(r() * 3);
        for (let y = cy - ry; y <= cy + ry; y++)
          for (let x = cx - rx; x <= cx + rx; x++)
            if (m.inBounds(x, y, z) && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1)
              m.tiles[m.idx(x, y, z)] = Tile.Water;
      }
    }
  }
  // Zona de llegada despejada en el centro de la superficie.
  const cx = w >> 1;
  const cy = h >> 1;
  for (let y = cy - 4; y <= cy + 4; y++) for (let x = cx - 4; x <= cx + 4; x++) m.tiles[m.idx(x, y, 0)] = Tile.Open;
  return m;
}
