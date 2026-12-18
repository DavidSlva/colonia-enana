import { rng } from "./rng";

export enum Tile {
  Floor,
  Rock,
  Soil,
  Ore,
  Fungus,
  Water,
  Farm,
}

export const TILE_INFO: Record<Tile, { name: string; solid: boolean; digTime: number }> = {
  [Tile.Floor]: { name: "suelo", solid: false, digTime: 0 },
  [Tile.Rock]: { name: "roca", solid: true, digTime: 40 },
  [Tile.Soil]: { name: "tierra", solid: true, digTime: 15 },
  [Tile.Ore]: { name: "mineral", solid: true, digTime: 60 },
  [Tile.Fungus]: { name: "hongos", solid: true, digTime: 10 },
  [Tile.Water]: { name: "agua", solid: true, digTime: 0 },
  [Tile.Farm]: { name: "huerto", solid: false, digTime: 0 },
};

export interface World {
  w: number;
  h: number;
  tiles: Tile[];
  designated: Set<number>;
}

export const idx = (w: World, x: number, y: number) => y * w.w + x;
export const inBounds = (w: World, x: number, y: number) => x >= 0 && y >= 0 && x < w.w && y < w.h;
export const tileAt = (w: World, x: number, y: number) => w.tiles[idx(w, x, y)];
export const isWalkable = (w: World, x: number, y: number) =>
  inBounds(w, x, y) && !TILE_INFO[tileAt(w, x, y)].solid;

/** Genera una montaña con una cueva inicial en el centro. */
export function generateWorld(width: number, height: number, seed: number): World {
  const r = rng(seed);
  const tiles: Tile[] = new Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = r();
      let t = Tile.Rock;
      if (v < 0.25) t = Tile.Soil;
      else if (v < 0.29) t = Tile.Ore;
      else if (v < 0.33) t = Tile.Fungus;
      tiles[y * width + x] = t;
    }
  }
  const world: World = { w: width, h: height, tiles, designated: new Set() };
  // Un par de lagunas subterráneas.
  for (let k = 0; k < 2; k++) {
    const cx = Math.floor(r() * width);
    const cy = Math.floor(r() * height);
    for (let y = cy - 2; y <= cy + 2; y++)
      for (let x = cx - 3; x <= cx + 3; x++)
        if (inBounds(world, x, y) && (x - cx) ** 2 / 9 + (y - cy) ** 2 / 4 <= 1) tiles[idx(world, x, y)] = Tile.Water;
  }
  // Cueva inicial.
  const mx = Math.floor(width / 2);
  const my = Math.floor(height / 2);
  for (let y = my - 2; y <= my + 2; y++)
    for (let x = mx - 3; x <= mx + 3; x++) tiles[idx(world, x, y)] = Tile.Floor;
  return world;
}
