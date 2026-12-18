/**
 * Mapa 3D en arreglos planos. Cada nivel z es una capa 2D.
 * Convención: z = 0 es la superficie y z crece hacia abajo (más profundo).
 */
export const enum Tile {
  Open = 0, // espacio abierto, caminable (hay suelo)
  Rock = 1,
  Soil = 2,
  Ore = 3,
  Fungus = 4,
  Water = 5,
  Farm = 6, // huerto: caminable
  Stair = 7, // escalera: caminable y conecta con z-1 y z+1 si allí también hay escalera
}

export interface TileInfo {
  name: string;
  solid: boolean;
  digTime: number; // ticks para excavar (0 = no excavable)
}

export const TILE_INFO: readonly TileInfo[] = [
  { name: "suelo", solid: false, digTime: 0 },
  { name: "roca", solid: true, digTime: 40 },
  { name: "tierra", solid: true, digTime: 15 },
  { name: "mineral", solid: true, digTime: 60 },
  { name: "hongos", solid: true, digTime: 10 },
  { name: "agua", solid: true, digTime: 0 },
  { name: "huerto", solid: false, digTime: 0 },
  { name: "escalera", solid: false, digTime: 0 },
];

/** Marcas de designación por casilla (bits). */
export const enum Mark {
  None = 0,
  Dig = 1,
  Stair = 2, // excavar y dejar escalera
}

export class GameMap {
  readonly size: number;
  readonly tiles: Uint8Array;
  readonly marks: Uint8Array;
  /** Se incrementa cada vez que cambia la caminabilidad (para invalidar cachés de caminos). */
  version = 0;

  constructor(readonly w: number, readonly h: number, readonly d: number) {
    this.size = w * h * d;
    this.tiles = new Uint8Array(this.size);
    this.marks = new Uint8Array(this.size);
  }

  idx(x: number, y: number, z: number): number {
    return (z * this.h + y) * this.w + x;
  }
  xOf(i: number): number {
    return i % this.w;
  }
  yOf(i: number): number {
    return Math.floor(i / this.w) % this.h;
  }
  zOf(i: number): number {
    return Math.floor(i / (this.w * this.h));
  }
  inBounds(x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.h && z < this.d;
  }
  walkable(i: number): boolean {
    return !TILE_INFO[this.tiles[i]].solid;
  }
  setTile(i: number, t: Tile): void {
    const was = this.walkable(i);
    const old = this.tiles[i];
    this.tiles[i] = t;
    if (was !== this.walkable(i) || t === Tile.Stair || old === Tile.Stair) this.version++;
  }
}
