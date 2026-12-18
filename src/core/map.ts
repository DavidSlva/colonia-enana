import { MATERIAL_DEFS, hardDigTime } from "./materials";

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
  Hearth = 8, // hoguera (systems/stoneage.ts): caminable; luz, calor, cocina y taller de tallado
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
  { name: "hoguera", solid: false, digTime: 0 },
];

/** Marcas de designación por casilla (bits). */
export const enum Mark {
  None = 0,
  Dig = 1,
  Stair = 2, // excavar y dejar escalera
}

/** Tamaño (potencia de 2) del registro de cambios de caminabilidad de GameMap. */
export const CHANGE_LOG_SIZE = 1024;

export class GameMap {
  readonly size: number;
  readonly tiles: Uint8Array;
  readonly marks: Uint8Array;
  /**
   * Material de cada casilla (materials.ts: qué piedra, mena, tierra o cubierta; 0 = sin material). Lo pone
   * worldgen.ts. `setTile` lo conserva (lo excavado conserva su piedra), salvo en las plantas leñosas: un árbol o
   * matorral que deja de ser tierra (talado, o tapado por huerto, escalera, hongo u hoguera) pasa a `cover`
   * (AUD4-01). Un byte por casilla.
   */
  readonly mats: Uint8Array;
  /** Cubierta del suelo de la superficie según el bioma (worldgen.ts, `coverOf`): lo que queda al talar. */
  cover = 0;
  /** Sube cada vez que cambia un material después de generar el mapa (para reenviar la capa a la pantalla). */
  matsVersion = 0;
  /** Se incrementa cada vez que cambia la caminabilidad (para invalidar cachés de caminos). */
  version = 0;
  /**
   * Registro circular de las casillas que subieron `version` vía `setTile` (las últimas
   * CHANGE_LOG_SIZE). `changeSeq` cuenta las entradas escritas. PathFinder lo usa para
   * recalcular solo los bloques tocados; si `version` cambió por otra vía (asignación directa),
   * los contadores no cuadran y hace un recálculo completo.
   */
  readonly changeLog = new Int32Array(CHANGE_LOG_SIZE);
  changeSeq = 0;
  /**
   * Cuenta los `setTile` que pusieron o quitaron un huerto (Tile.Farm). El recuento de huertos
   * (systems/farms.ts) solo barre el mapa cuando cambia (y una vez por día, por si se escribió
   * `tiles` directamente).
   */
  farmSeq = 0;
  /**
   * Cuenta los `setTile` que pusieron o quitaron agua (Tile.Water). El índice de cuencas (systems/agua.ts) se rehace
   * solo cuando cambia.
   */
  waterSeq = 0;

  constructor(readonly w: number, readonly h: number, readonly d: number) {
    this.size = w * h * d;
    this.tiles = new Uint8Array(this.size);
    this.marks = new Uint8Array(this.size);
    this.mats = new Uint8Array(this.size);
  }

  /** Ticks para excavar la casilla, según su tipo y la dureza de su material (0 = no excavable). */
  digTimeAt(i: number): number {
    return hardDigTime(TILE_INFO[this.tiles[i]].digTime, this.mats[i]);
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
    if (t !== Tile.Soil && MATERIAL_DEFS[this.mats[i]]?.kind === "planta") {
      this.mats[i] = this.cover;
      this.matsVersion++;
    }
    if (t === Tile.Farm || old === Tile.Farm) this.farmSeq++;
    if ((t === Tile.Water) !== (old === Tile.Water)) this.waterSeq++;
    if (was !== this.walkable(i) || t === Tile.Stair || old === Tile.Stair) {
      this.version++;
      this.changeLog[this.changeSeq & (CHANGE_LOG_SIZE - 1)] = i;
      this.changeSeq++;
    }
  }
}
