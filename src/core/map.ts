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
  /**
   * Fase 10, tramo 10f (TILE_BRASA de edades/api.ts; src/core/hondo): roca fundida del Mar de Brasa. Sólida, no se
   * cava ni se pisa. Solo la pone el generador hondo (worldgen-hondo.ts) y la boca que se abre al picar la roca tibia.
   */
  Brasa = 9,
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
  { name: "brasa", solid: true, digTime: 0 },
];

/** Marcas de designación por casilla (bits). */
export const enum Mark {
  None = 0,
  Dig = 1,
  Stair = 2, // excavar y dejar escalera
  /** Menú 🔨 (systems/construir.ts): demoler lo construido o puesto (lo hace un colono y devuelve parte). */
  Quitar = 3,
  /** Pulir una pared o un suelo de piedra (sube la calidad del cuarto). */
  Pulir = 4,
  /** Levantar un muro con el material elegido (systems/construir.ts guarda cuál). */
  Muro = 5,
  /** Enlosar el suelo con el material elegido (systems/construir.ts guarda cuál). */
  Suelo = 6,
  /** Grabar una pared o un suelo pulidos con un tema de la tradición o la crónica. */
  Grabar = 7,
  /** Fase 10, tramo 10a (MARCA_EDADES.fuegoRoca de edades/api.ts): abrir la roca con fuego (src/core/metal). */
  FuegoRoca = 24,
  /**
   * Fase 10, tramo 10b (src/core/carros; números de `MARCA_EDADES` de edades/api.ts): el trazo pendiente de un camino
   * allanado, una rampa de carro, tablones en el barro y una vía. Las pone y las borra el módulo de carros junto con su
   * trabajo (el barrido de marcas no las crea: sin trabajo en la casilla, se borran).
   */
  Allanar = 20,
  Rampa = 21,
  Tablones = 22,
  Via = 23,
  /**
   * Fase 10, tramo 10d (src/core/fuerza): trazos que esperan su trabajo (línea de ejes, acueducto y presa; números
   * reservados en MARCA_EDADES de edades/api.ts). Solo viven mientras su trabajo de fuerza está en la casilla: hechos,
   * quedan en el bloque "fuerza" y la marca se borra.
   */
  Ejes = 25,
  Acueducto = 26,
  Presa = 27,
  /**
   * Fase 10, tramo 10g (src/core/gremios; `MARCA_EDADES.carga`): la carga de polvo que truena puesta en la roca. Solo
   * vive con su trabajo (`JOB_CARGA`); al estallar se abre todo el grupo de una vez y la marca se borra.
   */
  Carga = 28,
  /** Fase 11, tramo 11a (src/core/vapor): la línea de vapor que espera su trabajo (MARCA_INDUSTRIA.lineaVapor). */
  LineaVapor = 30,
  /** Fase 11, tramo 11g (src/core/sellado): la puerta sellada que espera su trabajo (MARCA_INDUSTRIA.sello). */
  Sello = 33,
}

/** Bloque de guardado de quién puso cada marca (`GameMap.deSistema`). */
export const MARCAS_BLOB = "marcas";
const MARCAS_FORMAT = 1;

/** Tamaño (potencia de 2) del registro de cambios de caminabilidad de GameMap. */
export const CHANGE_LOG_SIZE = 1024;
/** Tamaño (potencia de 2) del registro de todas las casillas que cambió `setTile` (métricas por bloque). */
export const TILE_LOG_SIZE = 16384;
/** Tamaño (potencia de 2) del registro de casillas que se volvieron agua o dejaron de serlo (índice de cuencas). */
export const WATER_LOG_SIZE = 1024;
/**
 * Tamaño (potencia de 2) del registro de casillas cuya marca o material cambió fuera de `setTile` (`setMark`, `setMat`):
 * la foto por bloques de la vista 3D (client/tres-worker.ts) lo junta con `tileLog`.
 */
export const VISTA_LOG_SIZE = 8192;
/** Casillas seguidas (en el orden del mapa) por página de las pistas por página (`markHint`, `farmPages`). */
export const TILE_PAGE_SHIFT = 8;

export class GameMap {
  /** Casillas del mapa (w × h × d). Crece con `crecer` (fase 6c-3: "el fondo se abre al bajar"). */
  size: number;
  /** Las capas de casillas, marcas y materiales: `crecer` las cambia por otras más largas (nadie las guarda entre ticks). */
  tiles: Uint8Array;
  marks: Uint8Array;
  /**
   * Material de cada casilla (materials.ts: qué piedra, mena, tierra o cubierta; 0 = sin material). Lo pone
   * worldgen.ts. `setTile` lo conserva (lo excavado conserva su piedra), salvo en las plantas leñosas: un árbol o
   * matorral que deja de ser tierra (talado, o tapado por huerto, escalera, hongo u hoguera) pasa a `cover`
   * (AUD4-01). Un byte por casilla.
   */
  mats: Uint8Array;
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
  /** Registro circular de las casillas de cada subida de `waterSeq` (las últimas WATER_LOG_SIZE). */
  readonly waterLog = new Int32Array(WATER_LOG_SIZE);
  /**
   * Registro circular de todas las casillas que cambió `setTile` (las últimas TILE_LOG_SIZE); `tileSeq` cuenta las
   * entradas. Lo usan los barridos por bloque (métricas): si el registro se desbordó, recorren todo.
   */
  readonly tileLog = new Int32Array(TILE_LOG_SIZE);
  tileSeq = 0;
  /**
   * Vista 3D (2026-12-23): registro circular de las casillas cuya marca o material cambió por `setMark` o `setMat` (las
   * últimas VISTA_LOG_SIZE); `vistaSeq` cuenta las entradas. Solo lo lee la pantalla (la foto por bloques): no es estado
   * de la partida, no se guarda (systems/vivo.ts lo salta) y no entra en stateHash.
   */
  readonly vistaLog = new Int32Array(VISTA_LOG_SIZE);
  vistaSeq = 0;
  /**
   * Pista de marcas por página de 2^TILE_PAGE_SHIFT casillas: 0 = seguro que la página no tiene marcas; 1 = puede
   * tenerlas. `setMark` la sube; el barrido de marcas (systems/marcas.ts) la baja cuando recorre una página entera y la
   * encuentra vacía. Nace en 1 (un mapa cargado o generado se recorre una vez). Por eso toda marca nueva se pone con
   * `setMark`, nunca escribiendo `marks` directamente (lo vigila mapa-grande.test.ts); borrar sí se puede escribir directo.
   */
  markHint: Uint8Array;
  /**
   * De quién es cada marca (autonomía, tramo 1; decisión "De quién es cada marca" en docs/decisiones.md): las casillas
   * cuya marca puso un sistema (la colonia que cava, el agua, los gremios, la lluvia…). Lo que no está aquí es del
   * jugador, así que una partida vieja, que no lo guardaba, sigue tratando todas sus marcas como del jugador (como
   * antes). `setMark` lo lleva según `porJugador`. Puede quedar alguna casilla sin marca (las que se borran escribiendo
   * `marks` directo): no importa, porque solo cuenta junto con una marca puesta (`marcaDelJugador`) y cualquier marca
   * nueva vuelve a decidir. Se guarda en el bloque "marcas" de la Sim (solo las casillas con marca, en orden).
   */
  readonly deSistema = new Set<number>();
  /** Lo sube la Sim mientras aplica una orden del jugador (`Sim.apply`): las marcas puestas entonces son suyas. */
  porJugador = false;
  /** Huertos por página (null hasta la primera consulta: `farmPages`). */
  private farmPg: Uint16Array | null = null;
  /**
   * `d`: niveles del mapa. Crece con `crecer` (fase 6c-3, "el fondo se abre al bajar"); ancho y alto no cambian nunca,
   * así que ningún índice cambia de casilla. Quien guarde algo del tamaño del mapa entre ticks compara su largo con
   * `size` o `d` y se agranda (y nadie guarda `tiles`, `marks` ni `mats` en un campo o un cierre: `crecer` los cambia).
   */
  constructor(readonly w: number, readonly h: number, public d: number) {
    this.size = w * h * d;
    this.tiles = new Uint8Array(this.size);
    this.marks = new Uint8Array(this.size);
    this.mats = new Uint8Array(this.size);
    this.markHint = new Uint8Array((this.size + (1 << TILE_PAGE_SHIFT) - 1) >>> TILE_PAGE_SHIFT).fill(1);
  }

  /**
   * Cuántos huertos hay en cada página de 2^TILE_PAGE_SHIFT casillas (para que el recuento de huertos salte las páginas
   * sin ninguno). Se arma de `tiles` la primera vez y desde entonces la lleva `setTile`; quien escriba `tiles` a mano
   * después (no lo hace nadie: solo el generador y la carga, antes de jugar) debe llamar a `resetPageCounts`.
   */
  farmPages(): Uint16Array {
    if (this.farmPg) return this.farmPg;
    const pg = new Uint16Array(this.markHint.length);
    const tiles = this.tiles;
    for (let i = 0; i < tiles.length; i++) if (tiles[i] === Tile.Farm) pg[i >>> TILE_PAGE_SHIFT]++;
    return (this.farmPg = pg);
  }

  /**
   * Fase 6c-3, "el fondo se abre al bajar" (src/core/marco): agrega niveles al fondo, con las casillas y materiales de
   * `tiles` y `mats` (los niveles nuevos, en el orden del mapa). Como z es lo de afuera del índice, ninguna casilla de
   * arriba cambia de número. Sube `version` sin anotarlo en el registro de cambios (los caminos se rehacen) y
   * `waterSeq` (el índice de cuencas se rehace). Las casillas nuevas no entran en los registros de casillas tocadas.
   */
  crecer(tiles: Uint8Array, mats: Uint8Array): void {
    const plane = this.w * this.h;
    const extra = tiles.length / plane;
    if (!(extra > 0) || !Number.isInteger(extra) || mats.length !== tiles.length) throw new Error("crecer: niveles incompletos");
    const size = this.size + tiles.length;
    const grow = (a: Uint8Array, rest?: Uint8Array) => {
      const b = new Uint8Array(size);
      b.set(a);
      if (rest) b.set(rest, a.length);
      return b;
    };
    this.tiles = grow(this.tiles, tiles);
    this.mats = grow(this.mats, mats);
    this.marks = grow(this.marks);
    const hint = new Uint8Array((size + (1 << TILE_PAGE_SHIFT) - 1) >>> TILE_PAGE_SHIFT).fill(1);
    hint.set(this.markHint);
    this.markHint = hint;
    this.farmPg = null;
    this.size = size;
    this.d += extra;
    this.version++;
    this.waterSeq++;
    this.farmSeq++;
    this.matsVersion++;
  }

  /** Olvida las cuentas por página (se rehacen en la próxima consulta). */
  resetPageCounts(): void {
    this.farmPg = null;
  }

  /** Pone la marca de la casilla i (Mark.None la borra) y avisa al barrido de marcas. */
  setMark(i: number, mark: Mark): void {
    if (mark !== Mark.None) this.markHint[i >>> TILE_PAGE_SHIFT] = 1;
    // De quién es: la del jugador es suya aunque repita la marca; un sistema que pone una marca nueva, del sistema (si
    // repite la que ya estaba, no se la quita a nadie).
    if (mark === Mark.None || this.porJugador) this.deSistema.delete(i);
    else if (this.marks[i] !== mark) this.deSistema.add(i);
    if (this.marks[i] === mark) return;
    this.marks[i] = mark;
    this.vistaLog[this.vistaSeq & (VISTA_LOG_SIZE - 1)] = i;
    this.vistaSeq++;
  }

  /** ¿La casilla tiene una marca y la puso el jugador? (las de una partida vieja cuentan como suyas) */
  marcaDelJugador(i: number): boolean {
    return this.marks[i] !== Mark.None && !this.deSistema.has(i);
  }

  /** Bloque "marcas": las casillas marcadas por un sistema, en orden (JSON, FORMAT 1). */
  serializeDuenos(): ArrayBuffer {
    const s: number[] = [];
    for (const i of this.deSistema) if (this.marks[i] !== Mark.None) s.push(i);
    s.sort((a, b) => a - b);
    return new TextEncoder().encode(JSON.stringify({ v: MARCAS_FORMAT, s })).buffer as ArrayBuffer;
  }

  /** Lee el bloque "marcas" (lanza si está dañado). Sin bloque (partida vieja), todas las marcas son del jugador. */
  restoreDuenos(buf: ArrayBuffer): void {
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as { v?: number; s?: unknown };
    if (!o || o.v !== MARCAS_FORMAT || !Array.isArray(o.s)) throw new Error("bloque de marcas inválido");
    this.deSistema.clear();
    for (const i of o.s) if (Number.isInteger(i) && i >= 0 && i < this.size && this.marks[i] !== Mark.None) this.deSistema.add(i);
  }

  /** Borra la marca de la casilla i (igual que `setMark(i, Mark.None)`). */
  clearMark(i: number): void {
    this.setMark(i, Mark.None);
  }

  /**
   * Cambia el material de la casilla i después de generar el mapa (losas del suelo, muros con material) y lo anota
   * para la pantalla (`matsVersion`, `vistaLog`). El generador y la carga escriben `mats` directo.
   */
  setMat(i: number, mat: number): void {
    if (this.mats[i] === mat) return;
    this.mats[i] = mat;
    this.matsVersion++;
    this.vistaLog[this.vistaSeq & (VISTA_LOG_SIZE - 1)] = i;
    this.vistaSeq++;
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
    if (t === Tile.Farm || old === Tile.Farm) {
      this.farmSeq++;
      if (this.farmPg && (t === Tile.Farm) !== (old === Tile.Farm)) this.farmPg[i >>> TILE_PAGE_SHIFT] += t === Tile.Farm ? 1 : -1;
    }
    if ((t === Tile.Water) !== (old === Tile.Water)) {
      this.waterLog[this.waterSeq & (WATER_LOG_SIZE - 1)] = i;
      this.waterSeq++;
    }
    this.tileLog[this.tileSeq & (TILE_LOG_SIZE - 1)] = i;
    this.tileSeq++;
    if (was !== this.walkable(i) || t === Tile.Stair || old === Tile.Stair) {
      this.version++;
      this.changeLog[this.changeSeq & (CHANGE_LOG_SIZE - 1)] = i;
      this.changeSeq++;
    }
  }
}
