/**
 * Búsqueda de caminos sobre el mapa 3D.
 *
 * Un camino es un Int32Array de índices de casilla, sin incluir el origen.
 * Movimiento: 4 vecinos en el plano entre casillas caminables, más subir/bajar
 * entre escaleras alineadas verticalmente (las dos casillas deben ser Tile.Stair).
 * Todos los pasos cuestan 1.
 *
 * Diseño:
 * - Conectividad incremental por bloques. El mapa se parte en bloques de 16×16
 *   por nivel. Dentro de cada bloque, un flood fill da las "regiones" locales
 *   (casillas caminables conectadas sin salir del bloque). Encima hay un grafo de
 *   regiones: aristas entre regiones de bloques vecinos del mismo nivel y, por
 *   escaleras alineadas, entre niveles. Las componentes del mapa salen de un
 *   union-find sobre ese grafo (pocos miles de nodos), así que `reachable()` sigue
 *   siendo O(1): dos lecturas de arreglo.
 *   Cuando cambia `map.version`, se leen las casillas tocadas en `map.changeLog`,
 *   se recalculan solo sus bloques (256 casillas cada uno) y las aristas de sus
 *   bordes, y se rehace el union-find. Si el registro no alcanza o la versión
 *   cambió por otra vía, se recalcula todo (mismo resultado, más lento).
 *   Los ids dependen solo del contenido del mapa: el cálculo incremental y el
 *   completo dan exactamente los mismos ids (lo comprueban las pruebas).
 * - `path()`: A* con heurística Manhattan + |dz| (admisible y consistente, porque
 *   cada paso vertical cuesta 1). Búferes reutilizables: arreglos con sello de
 *   generación (no hay que limpiarlos entre búsquedas) y un montículo binario
 *   sobre arreglos tipados con borrado perezoso.
 *   Costo acotado: si el A* exacto supera PATH_EXACT_NODES expansiones, se busca
 *   primero un camino abstracto en el grafo de regiones y luego un A* restringido
 *   al "corredor" de esas regiones (estilo HPA*). Siempre encuentra camino si
 *   `reachable()` es cierto; puede ser algo más largo que el óptimo. Todo se cuenta
 *   en nodos, no en tiempo, así que es determinista.
 * - `nearest()`: BFS (equivale a Dijkstra con costo uniforme) con los mismos
 *   búferes, acotado por `maxNodes`.
 * - Los bucles internos no reservan memoria; solo se crea el Int32Array devuelto (y, rara vez, se agranda un
 *   depósito de búsqueda).
 *
 * Memoria (fase 6c, PERF-MAPA-04; decisión "Caminos por páginas" en docs/decisiones.md): nada es del tamaño del mapa
 * entero salvo tablas de 1 entrada por bloque o por página.
 * - La región de cada casilla vive en un `PagedI32` (páginas de 256 casillas seguidas): las páginas de roca maciza que
 *   nadie cavó no ocupan nada.
 * - Los datos por región (centro, union-find, componente) van en arreglos densos que crecen con las regiones que
 *   existen, no con bloques × 128. Región global r = bloque · RMAX + local; su índice denso es
 *   `denseBase[bloque] + local`, rehecho en cada union-find (mismo orden, mismos ids que antes).
 * - Los búferes de búsqueda (sellos, g, padre) van por páginas de 256 casillas: una página recibe un lugar en el
 *   depósito la primera vez que una búsqueda la toca y lo conserva (`pageSlot`), así que el depósito crece con lo
 *   recorrido (lo habitado), no con el mapa. Si una búsqueda no cabe, se agranda y se repite entera. El montículo y la
 *   cola empiezan chicos y crecen. Los resultados son los mismos que con arreglos planos.
 */
import { GameMap, Tile, TILE_INFO, CHANGE_LOG_SIZE } from "../map";
import { PagedI32 } from "./paged";

/** Tabla tipo de casilla → caminable (1) o no (0). */
const WALK = new Uint8Array(256);
for (let t = 0; t < TILE_INFO.length; t++) WALK[t] = TILE_INFO[t].solid ? 0 : 1;

const STAIR = Tile.Stair as number;

/** Lado de un bloque de conectividad (potencia de 2). */
const CHUNK = 16;
const CHUNK_SHIFT = 4;
/** Regiones máximas en un bloque de 16×16 (tablero de ajedrez con 4 vecinos). */
const RMAX = (CHUNK * CHUNK) >> 1;
const RMAX_SHIFT = 7;
/** Páginas de los búferes de búsqueda: 256 casillas seguidas (como `PagedI32`; copiado aquí para que sea constante local). */
const PAGE_SHIFT = 8;
const PAGE = 1 << PAGE_SHIFT;
const PAGE_MASK = PAGE - 1;
/**
 * Expansiones máximas del A* exacto en `path()`. Si no le alcanzan, se usa la
 * búsqueda por corredor de regiones (costo acotado por el tamaño del corredor).
 */
export const PATH_EXACT_NODES = 1024;

export interface PathStats {
  /** Número de recálculos completos de componentes. */
  recomputes: number;
  /** Número de actualizaciones incrementales (por bloques) de componentes. */
  updates: number;
  /** Bloques recalculados en total por las actualizaciones incrementales. */
  chunksRebuilt: number;
  /** Milisegundos del último recálculo (completo o incremental) de componentes. */
  lastRecomputeMs: number;
  /** Nodos expandidos en la última búsqueda (path o nearest). */
  lastExpanded: number;
  /** Búsquedas `path()` que pasaron al A* por corredor de regiones. */
  hierarchical: number;
}

export class PathFinder {
  // --- conectividad por bloques
  private readonly cw: number; // bloques a lo ancho
  private readonly ch: number; // bloques a lo alto
  private chunkCount: number;
  /** Región global (bloque * RMAX + local) por casilla; -1 si no es caminable. Por páginas. */
  private region: PagedI32;
  /** Regiones locales por bloque. */
  private regCount: Int32Array;
  /** Centro aproximado (x, y) de cada región, para el A* abstracto: bloque → posición en `regXY` (−1 = sin regiones nunca). */
  private regOff: Int32Array;
  private regXY = new Int16Array(RMAX * 2 * 16);
  private regXYUsed = 0;
  /**
   * Bloques que tuvieron regiones alguna vez, en orden creciente (fase 6c, tramo 2). Solo ellos pueden tener regiones o
   * aristas (una arista del bloque c sale de una región de c), así que el union-find y el grafo abstracto recorren esta
   * lista y no los 32 256 bloques del marco de 384 × 384 × 56. Mismo orden: mismos ids.
   */
  private live = new Int32Array(64);
  private liveN = 0;
  /** Aristas (pares de regiones) de los bordes este y sur y de las escaleras hacia abajo de cada bloque (null = ninguna aún). */
  private edges: (Int32Array | null)[];
  private edgeLen: Int32Array;
  /** Índice denso de la primera región de cada bloque (prefijo de `regCount`). */
  private denseBase: Int32Array;
  /** Por índice denso: union-find, componente, región global y sello de corredor. */
  private uf = new Int32Array(64);
  private regComp = new Int32Array(64);
  private denseReg = new Int32Array(64);
  private corr = new Uint32Array(64);
  private regTotal = 0;
  private compVersion = -1;
  private compSeq = 0;
  private compCount = 0;
  // marcas de bloques sucios
  private chunkMark: Uint32Array;
  private edgeMark: Uint32Array;
  private markGen = 0;
  private dirty: Int32Array;
  /** Pila del flood fill de un bloque (índices locales). */
  private readonly local = new Int32Array(CHUNK * CHUNK);
  /** Copia local del bloque en `buildChunk`: caminable (1/0) y región de cada casilla. */
  private readonly localWalk = new Uint8Array(CHUNK * CHUNK);
  private readonly localLab = new Int32Array(CHUNK * CHUNK);
  private edgeDirty: Int32Array;
  // grafo abstracto (CSR sobre índices densos), construido solo si hace falta
  private adjStart = new Int32Array(1);
  private adj = new Int32Array(0);
  private graphBuilt = false;
  private aG = new Int32Array(0);
  private aParent = new Int32Array(0);
  private aStamp = new Uint32Array(0);
  private aGen = 0;
  private corrGen = 0;

  // Búferes reutilizables de búsqueda, por páginas: `slot(i)` da la posición de la casilla i en ellos.
  /**
   * Lugar de cada página del mapa en el depósito de búsqueda (−1 = ninguna búsqueda la tocó). Una página se queda
   * con su lugar para siempre, así que el depósito crece con lo que se recorrió (casi siempre, lo habitado).
   */
  private pageSlot: Int32Array;
  private slotsUsed = 0;
  private stamp = new Uint32Array(PAGE * 8); // (slotCap páginas) generación en la que se tocó la casilla
  private closedStamp = new Uint32Array(PAGE * 8); // generación en la que se cerró (A*)
  private gen = 0;
  private g = new Int32Array(PAGE * 8);
  private parent = new Int32Array(PAGE * 8);
  private queue = new Int32Array(1024); // cola BFS
  private heapNode = new Int32Array(1024);
  private heapKey = new Float64Array(1024);
  private heapLen = 0;
  /** La última búsqueda A* se cortó por el límite de nodos. */
  private cut = false;
  /** Vecinos de la casilla actual (máximo 6). */
  private readonly nb = new Int32Array(6);
  /**
   * Zonas del jugador (Z1, src/core/zonas): costo extra de entrar a cada casilla ("No pasar"), o null (lo de siempre,
   * sin ningún costo de más). El A* lo suma al paso (sigue siendo admisible: todo paso cuesta al menos 1) y `nearest` no
   * entra desde afuera a una casilla con costo. Lo pone y lo quita el módulo de zonas; huir lo apaga (`sinEvitar`).
   */
  evitar: PagedI32 | null = null;
  /**
   * El fuego que se propaga (src/core/caos/esquivar.ts): costo de la llama y de su anillo, o null sin fuego. El A* lo
   * suma como `evitar`; `nearest` nunca se mete más adentro del fuego (de afuera al anillo, del anillo a la llama). Lo
   * pone y lo quita caos; `sinEvitar` (huir) no lo apaga: se huye de "No pasar", no a través de la llama.
   */
  fuego: PagedI32 | null = null;

  readonly stats: PathStats = {
    recomputes: 0,
    updates: 0,
    chunksRebuilt: 0,
    lastRecomputeMs: 0,
    lastExpanded: 0,
    hierarchical: 0,
  };

  constructor(readonly map: GameMap) {
    const n = map.size;
    const pages = (n + PAGE - 1) >>> PAGE_SHIFT;
    this.pageSlot = new Int32Array(pages).fill(-1);
    this.cw = (map.w + CHUNK - 1) >> CHUNK_SHIFT;
    this.ch = (map.h + CHUNK - 1) >> CHUNK_SHIFT;
    const nc = (this.chunkCount = this.cw * this.ch * map.d);
    this.region = new PagedI32(n, -1);
    this.regCount = new Int32Array(nc);
    this.regOff = new Int32Array(nc).fill(-1);
    this.edges = new Array<Int32Array | null>(nc).fill(null);
    this.edgeLen = new Int32Array(nc);
    this.denseBase = new Int32Array(nc);
    this.chunkMark = new Uint32Array(nc);
    this.edgeMark = new Uint32Array(nc);
    this.dirty = new Int32Array(nc);
    this.edgeDirty = new Int32Array(nc);
  }

  /** Memoria de los caminos: páginas de regiones escritas, regiones y casillas del depósito de búsqueda (para el bench). */
  memoryInfo(): { regionPages: number; regions: number; searchTiles: number } {
    return { regionPages: this.region.pages(), regions: this.regTotal, searchTiles: this.stamp.length };
  }

  /** Índice denso de la región global r (válido después de `unionAll`). */
  private dense(r: number): number {
    return this.denseBase[r >> RMAX_SHIFT] + (r & (RMAX - 1));
  }

  /** Componente de la región global r (r ≥ 0). */
  private compOfRegion(r: number): number {
    return this.regComp[this.denseBase[r >> RMAX_SHIFT] + (r & (RMAX - 1))];
  }

  // ---------------------------------------------------------------- conectividad

  /** Fuerza el recálculo de componentes en la próxima consulta (por si se tocó `map.tiles` sin `setTile`). */
  invalidate(): void {
    this.compVersion = -1;
  }

  /** Id de componente de una casilla (-1 si no es caminable). Útil para agrupar trabajos por región. */
  componentOf(i: number): number {
    this.ensureComponents();
    const r = this.region.get(i);
    return r < 0 ? -1 : this.compOfRegion(r);
  }

  /** Número de componentes conexas caminables. */
  componentCount(): number {
    this.ensureComponents();
    return this.compCount;
  }

  private ensureComponents(): void {
    const m = this.map;
    if (this.compVersion === m.version) return;
    if (this.region.size !== m.size) this.crecer();
    const t0 = now();
    const dv = m.version - this.compVersion;
    const ds = m.changeSeq - this.compSeq;
    // Incremental solo si cada subida de versión quedó en el registro y el registro no se desbordó.
    if (this.compVersion >= 0 && dv > 0 && dv === ds && ds <= CHANGE_LOG_SIZE && this.updateIncremental(m.changeSeq - ds, m.changeSeq)) {
      this.stats.updates++;
    } else {
      this.recomputeAll();
      this.stats.recomputes++;
    }
    this.compVersion = m.version;
    this.compSeq = m.changeSeq;
    this.stats.lastRecomputeMs = now() - t0;
  }

  /**
   * Fase 6c-3, "el fondo se abre al bajar" (GameMap.crecer, src/core/marco): agranda lo que va por bloque o por página
   * con los niveles nuevos. Como z es lo de afuera del índice, los bloques y regiones de antes conservan su número. Si
   * las componentes estaban al día justo antes de crecer (quien hace crecer el mapa llama a `componentCount` antes),
   * arma solo los bloques nuevos y las aristas del último nivel de antes (las escaleras que bajan); si no, todo de nuevo
   * en la próxima consulta. Mismos ids que el recálculo completo.
   */
  crecer(): void {
    const m = this.map;
    const n = m.size;
    const pages = (n + PAGE - 1) >>> PAGE_SHIFT;
    if (pages > this.pageSlot.length) {
      const p = new Int32Array(pages).fill(-1);
      p.set(this.pageSlot);
      this.pageSlot = p;
    }
    this.region.crecer(n);
    this.evitar?.crecer(n);
    this.fuego?.crecer(n);
    const old = this.chunkCount;
    const nc = this.cw * this.ch * m.d;
    if (nc <= old) return;
    const g32 = (a: Int32Array, fill = 0) => {
      const b = new Int32Array(nc);
      if (fill) b.fill(fill);
      b.set(a);
      return b;
    };
    const gu32 = (a: Uint32Array) => {
      const b = new Uint32Array(nc);
      b.set(a);
      return b;
    };
    this.regCount = g32(this.regCount);
    this.regOff = g32(this.regOff, -1);
    for (let c = old; c < nc; c++) this.edges.push(null);
    this.edgeLen = g32(this.edgeLen);
    this.denseBase = g32(this.denseBase);
    this.chunkMark = gu32(this.chunkMark);
    this.edgeMark = gu32(this.edgeMark);
    this.dirty = g32(this.dirty);
    this.edgeDirty = g32(this.edgeDirty);
    this.chunkCount = nc;
    // `crecer` del mapa sube la versión una vez sin anotarla en el registro de cambios.
    if (this.compVersion !== m.version - 1 || this.compSeq !== m.changeSeq) {
      this.compVersion = -1;
      return;
    }
    const plane = this.cw * this.ch;
    for (let c = old; c < nc; c++) this.buildChunk(c, false);
    for (let c = Math.max(0, old - plane); c < nc; c++) this.buildEdges(c);
    this.unionAll();
    this.compVersion = m.version;
    this.compSeq = m.changeSeq;
  }

  /** Recalcula todos los bloques, sus aristas y las componentes. */
  private recomputeAll(): void {
    this.region.reset();
    for (let c = 0; c < this.chunkCount; c++) this.buildChunk(c, false);
    for (let c = 0; c < this.chunkCount; c++) this.buildEdges(c);
    this.unionAll();
  }

  /**
   * Recalcula los bloques de las casillas registradas en [seq0, seq1) y luego las
   * componentes. Devuelve false, sin tocar nada, si hay tantos bloques sucios que
   * conviene el cálculo completo.
   */
  private updateIncremental(seq0: number, seq1: number): boolean {
    const m = this.map;
    const log = m.changeLog;
    const w = m.w, h = m.h, cw = this.cw, ch = this.ch;
    if (++this.markGen >= 0xffffffff) {
      this.chunkMark.fill(0);
      this.edgeMark.fill(0);
      this.markGen = 1;
    }
    const mg = this.markGen;
    let nd = 0;
    for (let s = seq0; s < seq1; s++) {
      const i = log[s & (CHANGE_LOG_SIZE - 1)];
      const x = i % w;
      const rest = (i - x) / w;
      const y = rest % h;
      const z = (rest - y) / h;
      const c = (z * ch + (y >> CHUNK_SHIFT)) * cw + (x >> CHUNK_SHIFT);
      if (this.chunkMark[c] === mg) continue;
      this.chunkMark[c] = mg;
      this.dirty[nd++] = c;
    }
    if (nd * 2 > this.chunkCount && this.chunkCount > 4) return false;
    // Bloques en orden creciente: el resultado no depende del orden de las ediciones.
    const dirty = this.dirty.subarray(0, nd).sort();
    let ne = 0;
    const plane = cw * ch;
    for (let k = 0; k < nd; k++) {
      const c = dirty[k];
      this.buildChunk(c);
      // Aristas propias y las de los bloques que guardan aristas hacia este (oeste, norte, arriba).
      const cx = c % cw, cy = ((c - cx) / cw) % ch;
      const e0 = c, e1 = cx > 0 ? c - 1 : -1, e2 = cy > 0 ? c - cw : -1, e3 = c >= plane ? c - plane : -1;
      if (this.edgeMark[e0] !== mg) { this.edgeMark[e0] = mg; this.edgeDirty[ne++] = e0; }
      if (e1 >= 0 && this.edgeMark[e1] !== mg) { this.edgeMark[e1] = mg; this.edgeDirty[ne++] = e1; }
      if (e2 >= 0 && this.edgeMark[e2] !== mg) { this.edgeMark[e2] = mg; this.edgeDirty[ne++] = e2; }
      if (e3 >= 0 && this.edgeMark[e3] !== mg) { this.edgeMark[e3] = mg; this.edgeDirty[ne++] = e3; }
    }
    for (let k = 0; k < ne; k++) this.buildEdges(this.edgeDirty[k]);
    this.stats.chunksRebuilt += nd;
    this.unionAll();
    return true;
  }

  /**
   * Flood fill de las regiones locales de un bloque. Sin reservas (salvo la primera vez que el bloque tiene regiones).
   * Fase 6c, tramo 2: se trabaja sobre una copia local del bloque (caminable y etiqueta, 256 casillas) y se escribe la
   * región de cada casilla una sola vez al final; antes cada lectura y escritura pasaba por las páginas (40 ns por
   * casilla: 219 bloques de una helada, 2,5 ms). Mismos ids (se numeran en el mismo orden de filas) y mismos centros.
   */
  private buildChunk(c: number, clear = true): void {
    const m = this.map;
    const tiles = m.tiles;
    const region = this.region;
    const stack = this.local; // índices locales y = ly * CHUNK + lx
    const lw = this.localWalk, lab = this.localLab;
    const w = m.w, h = m.h, cw = this.cw, ch = this.ch;
    const cx = c % cw;
    const rest = (c - cx) / cw;
    const cy = rest % ch;
    const z = (rest - cy) / ch;
    const x0 = cx << CHUNK_SHIFT, y0 = cy << CHUNK_SHIFT;
    const bw = Math.min(w, x0 + CHUNK) - x0, bh = Math.min(h, y0 + CHUNK) - y0;
    const origin = (z * h + y0) * w + x0; // casilla (x0, y0, z)
    let any = 0;
    for (let ly = 0; ly < bh; ly++) {
      const row = origin + ly * w;
      const lr = ly << CHUNK_SHIFT;
      for (let lx = 0; lx < bw; lx++) {
        const v = WALK[tiles[row + lx]];
        lw[lr + lx] = v;
        lab[lr + lx] = -1;
        any |= v;
      }
    }
    const base = c * RMAX;
    let nr = 0;
    if (any !== 0) {
      let xy = this.regOff[c];
      for (let ly = 0; ly < bh; ly++) {
        for (let lx = 0; lx < bw; lx++) {
          const l0 = (ly << CHUNK_SHIFT) | lx;
          if (lw[l0] === 0 || lab[l0] !== -1) continue;
          const id = base + nr++;
          lab[l0] = id;
          let sp = 0, sx = 0, sy = 0, cnt = 0;
          stack[sp++] = l0;
          while (sp > 0) {
            const li = stack[--sp];
            const ix = li & (CHUNK - 1), iy = li >> CHUNK_SHIFT;
            sx += ix; sy += iy; cnt++;
            let j: number;
            if (ix + 1 < bw) { j = li + 1; if (lw[j] !== 0 && lab[j] === -1) { lab[j] = id; stack[sp++] = j; } }
            if (ix > 0) { j = li - 1; if (lw[j] !== 0 && lab[j] === -1) { lab[j] = id; stack[sp++] = j; } }
            if (iy + 1 < bh) { j = li + CHUNK; if (lw[j] !== 0 && lab[j] === -1) { lab[j] = id; stack[sp++] = j; } }
            if (iy > 0) { j = li - CHUNK; if (lw[j] !== 0 && lab[j] === -1) { lab[j] = id; stack[sp++] = j; } }
          }
          if (xy < 0) xy = this.allocXY(c);
          const k = xy + 2 * (id - base);
          this.regXY[k] = x0 + Math.round(sx / cnt);
          this.regXY[k + 1] = y0 + Math.round(sy / cnt);
        }
      }
    }
    // Una sola escritura por casilla (las páginas de fondo no se tocan al escribir −1).
    if (nr > 0 || clear) {
      for (let ly = 0; ly < bh; ly++) {
        const row = origin + ly * w;
        const lr = ly << CHUNK_SHIFT;
        for (let lx = 0; lx < bw; lx++) region.set(row + lx, lab[lr + lx]);
      }
    }
    this.regCount[c] = nr;
  }

  /** Lugar para los centros de las regiones del bloque c (RMAX pares), la primera vez que tiene alguna. */
  private allocXY(c: number): number {
    const need = this.regXYUsed + RMAX * 2;
    if (need > this.regXY.length) {
      const n = new Int16Array(Math.max(need, this.regXY.length * 2));
      n.set(this.regXY.subarray(0, this.regXYUsed));
      this.regXY = n;
    }
    const o = this.regXYUsed;
    this.regXYUsed = need;
    this.regOff[c] = o;
    this.addLive(c);
    return o;
  }

  /** Agrega el bloque c a la lista ordenada de bloques con regiones (pasa una vez por bloque, la primera vez). */
  private addLive(c: number): void {
    let n = this.liveN;
    if (n === this.live.length) {
      const l2 = new Int32Array(Math.max(64, n * 2));
      l2.set(this.live);
      this.live = l2;
    }
    const L = this.live;
    // Casi siempre va al final (el recálculo completo recorre los bloques en orden).
    let i = n;
    while (i > 0 && L[i - 1] > c) i--;
    if (i < n) L.copyWithin(i + 1, i, n);
    L[i] = c;
    this.liveN = n + 1;
  }

  /** Centro x (k = 0) o y (k = 1) de la región global r. */
  private regCenter(r: number, k: number): number {
    return this.regXY[this.regOff[r >> RMAX_SHIFT] + 2 * (r & (RMAX - 1)) + k];
  }

  /** Agrega la arista (a, b) al bloque c, salvo que repita la anterior. */
  private pushEdge(c: number, a: number, b: number): void {
    let len = this.edgeLen[c];
    let buf = this.edges[c];
    if (buf === null) buf = this.edges[c] = new Int32Array(16);
    if (len > 0 && buf[len - 2] === a && buf[len - 1] === b) return;
    if (len + 2 > buf.length) {
      const nb2 = new Int32Array(buf.length * 2);
      nb2.set(buf);
      buf = this.edges[c] = nb2;
    }
    buf[len++] = a;
    buf[len++] = b;
    this.edgeLen[c] = len;
  }

  /** Aristas del bloque c: borde este, borde sur y escaleras hacia z + 1. Repeticiones seguidas se omiten. */
  private buildEdges(c: number): void {
    const m = this.map;
    const tiles = m.tiles;
    const region = this.region;
    const w = m.w, h = m.h, d = m.d, plane = w * h, cw = this.cw, ch = this.ch;
    const cx = c % cw;
    const rest = (c - cx) / cw;
    const cy = rest % ch;
    const z = (rest - cy) / ch;
    const x0 = cx << CHUNK_SHIFT, y0 = cy << CHUNK_SHIFT;
    const x1 = Math.min(w, x0 + CHUNK), y1 = Math.min(h, y0 + CHUNK);
    this.edgeLen[c] = 0;
    if (x1 < w) {
      for (let y = y0; y < y1; y++) {
        const i = (z * h + y) * w + x1 - 1;
        const a = region.get(i), b = region.get(i + 1);
        if (a >= 0 && b >= 0) this.pushEdge(c, a, b);
      }
    }
    if (y1 < h) {
      const row = (z * h + y1 - 1) * w;
      for (let x = x0; x < x1; x++) {
        const i = row + x;
        const a = region.get(i), b = region.get(i + w);
        if (a >= 0 && b >= 0) this.pushEdge(c, a, b);
      }
    }
    if (z + 1 < d) {
      for (let y = y0; y < y1; y++) {
        const row = (z * h + y) * w;
        for (let x = x0; x < x1; x++) {
          const i = row + x;
          if (tiles[i] === STAIR && tiles[i + plane] === STAIR) this.pushEdge(c, region.get(i), region.get(i + plane));
        }
      }
    }
  }

  private find(r: number): number {
    const uf = this.uf;
    while (uf[r] !== r) {
      uf[r] = uf[uf[r]];
      r = uf[r];
    }
    return r;
  }

  /** Union-find sobre el grafo de regiones; numera componentes en orden de bloque y región. */
  private unionAll(): void {
    const regCount = this.regCount, denseBase = this.denseBase;
    const live = this.live, nl = this.liveN;
    // Índices densos: las regiones en orden de bloque y de región local (el mismo orden que los ids globales). Los
    // bloques que nunca tuvieron regiones no tienen ninguna: su base no se lee.
    let R = 0;
    for (let k = 0; k < nl; k++) {
      const c = live[k];
      denseBase[c] = R;
      R += regCount[c];
    }
    if (this.uf.length < R) {
      const cap = Math.max(R, this.uf.length * 2);
      this.uf = new Int32Array(cap);
      this.regComp = new Int32Array(cap);
      this.denseReg = new Int32Array(cap);
      this.corr = new Uint32Array(cap);
      this.corrGen = 0;
    }
    const uf = this.uf, regComp = this.regComp, denseReg = this.denseReg;
    for (let q = 0; q < nl; q++) {
      const c = live[q];
      const n = regCount[c];
      if (n === 0) continue;
      const d0 = denseBase[c], r0 = c * RMAX;
      for (let k = 0; k < n; k++) {
        uf[d0 + k] = d0 + k;
        denseReg[d0 + k] = r0 + k;
      }
    }
    for (let q = 0; q < nl; q++) {
      const c = live[q];
      const len = this.edgeLen[c];
      if (len === 0) continue;
      const e = this.edges[c]!;
      for (let k = 0; k < len; k += 2) {
        const ra = this.find(this.dense(e[k])), rb = this.find(this.dense(e[k + 1]));
        if (ra === rb) continue;
        if (ra < rb) uf[rb] = ra;
        else uf[ra] = rb;
      }
    }
    // La raíz es la región de menor índice del conjunto, así que se visita antes que el resto.
    let id = 0;
    for (let d = 0; d < R; d++) {
      const root = this.find(d);
      regComp[d] = root === d ? id++ : regComp[root];
    }
    this.compCount = id;
    this.regTotal = R;
    this.graphBuilt = false;
  }

  /** ¿Se puede llegar caminando de a hasta b? O(1) amortizado. */
  reachable(a: number, b: number): boolean {
    if (a === b) return true;
    this.ensureComponents();
    const rb = this.region.get(b);
    if (rb < 0) return false;
    const cb = this.compOfRegion(rb);
    const ra = this.region.get(a);
    if (ra >= 0) return this.compOfRegion(ra) === cb;
    // Origen no caminable (p. ej. un colono sobre una casilla que acaba de
    // volverse sólida): puede salir hacia cualquier vecino caminable.
    const k = this.fillNeighbors(a);
    const nb = this.nb;
    for (let q = 0; q < k; q++) if (this.compOfRegion(this.region.get(nb[q])) === cb) return true;
    return false;
  }

  // ---------------------------------------------------------------- vecinos

  /** Vecinos caminables de una casilla (reserva memoria; para uso ocasional). */
  neighbors(i: number): number[] {
    const k = this.fillNeighbors(i);
    const out: number[] = [];
    for (let q = 0; q < k; q++) out.push(this.nb[q]);
    return out;
  }

  /**
   * Escribe los vecinos caminables de `i` en `out` (al menos 6 de largo) y
   * devuelve cuántos son. No reserva memoria.
   */
  neighborsInto(i: number, out: Int32Array): number {
    const k = this.fillNeighbors(i);
    for (let q = 0; q < k; q++) out[q] = this.nb[q];
    return k;
  }

  /** Llena `this.nb` con los vecinos caminables de `c`; devuelve la cantidad. */
  private fillNeighbors(c: number): number {
    const m = this.map;
    const tiles = m.tiles;
    const w = m.w, h = m.h, plane = w * h;
    const nb = this.nb;
    const x = c % w;
    const rest = (c - x) / w;
    const y = rest % h;
    let k = 0;
    if (x + 1 < w && WALK[tiles[c + 1]] !== 0) nb[k++] = c + 1;
    if (x > 0 && WALK[tiles[c - 1]] !== 0) nb[k++] = c - 1;
    if (y + 1 < h && WALK[tiles[c + w]] !== 0) nb[k++] = c + w;
    if (y > 0 && WALK[tiles[c - w]] !== 0) nb[k++] = c - w;
    if (tiles[c] === STAIR) {
      const z = (rest - y) / h;
      if (z > 0 && tiles[c - plane] === STAIR) nb[k++] = c - plane;
      if (z + 1 < m.d && tiles[c + plane] === STAIR) nb[k++] = c + plane;
    }
    return k;
  }

  // ---------------------------------------------------------------- búsquedas

  private nextGen(): number {
    if (++this.gen >= 0xffffffff) {
      this.stamp.fill(0);
      this.closedStamp.fill(0);
      this.gen = 1;
    }
    return this.gen;
  }

  /** Páginas que caben en el depósito de búsqueda. */
  private slotCap = 8;
  /** La última búsqueda se quedó sin lugar en el depósito (se agranda y se repite). */
  private overflow = false;

  /** Duplica el depósito de búsqueda (fuera de los bucles: las búsquedas se repiten enteras, mismo resultado). */
  private growSlots(): void {
    this.slotCap *= 2;
    const cap = this.slotCap << PAGE_SHIFT;
    // Los sellos nuevos valen 0 (nada tocado); los viejos se copian, aunque la búsqueda se repita con otra generación.
    const st = new Uint32Array(cap), cl = new Uint32Array(cap);
    st.set(this.stamp);
    cl.set(this.closedStamp);
    this.stamp = st;
    this.closedStamp = cl;
    this.g = new Int32Array(cap);
    this.parent = new Int32Array(cap);
  }

  /** Posición del origen de una búsqueda en los búferes, o −1 si su página no tiene lugar y el depósito está lleno. */
  private slot(i: number): number {
    const p = i >>> PAGE_SHIFT;
    let sl = this.pageSlot[p];
    if (sl < 0) {
      if (this.slotsUsed === this.slotCap) return -1;
      sl = this.pageSlot[p] = this.slotsUsed++;
    }
    return (sl << PAGE_SHIFT) | (i & PAGE_MASK);
  }

  /**
   * Camino de `from` a `to`, o null si no hay. Sin `maxNodes` (o con uno mayor que
   * PATH_EXACT_NODES) el costo queda acotado: el A* exacto prueba hasta
   * PATH_EXACT_NODES expansiones y, si no le alcanzan, se busca por el corredor de
   * regiones (camino válido, quizá un poco más largo que el óptimo). Con
   * `maxNodes` ≤ PATH_EXACT_NODES se hace solo el A* exacto y, si se agota, null.
   */
  path(from: number, to: number, maxNodes = 1 << 30): Int32Array | null {
    if (from === to) return new Int32Array(0);
    if (!this.reachable(from, to)) return null;
    if (maxNodes <= PATH_EXACT_NODES) return this.astar(from, to, maxNodes, 0);
    const p = this.astar(from, to, PATH_EXACT_NODES, 0);
    if (p || !this.cut) return p;
    const spent = this.stats.lastExpanded;
    const q = this.corridorPath(from, to, maxNodes);
    this.stats.lastExpanded += spent;
    return q;
  }

  /**
   * A* sobre casillas. Si `cg` ≠ 0, solo entra a casillas cuya región tenga el
   * sello de corredor `cg`. Deja en `this.cut` si se agotó `maxNodes`.
   */
  private astar(from: number, to: number, maxNodes: number, cg: number): Int32Array | null {
    for (;;) {
      const p = this.astarOnce(from, to, maxNodes, cg);
      if (!this.overflow) return p;
      this.growSlots();
    }
  }

  private astarOnce(from: number, to: number, maxNodes: number, cg: number): Int32Array | null {
    const m = this.map;
    const w = m.w, h = m.h, plane = w * h;
    const nb = this.nb;
    const region = this.region, corr = this.corr, pageSlot = this.pageSlot;
    const gen = this.nextGen();
    const stamp = this.stamp, closed = this.closedStamp, g = this.g, parent = this.parent;
    const cap = this.slotCap;
    const ev = this.evitar;
    const fu = this.fuego;
    this.overflow = false;

    const tx = to % w, ty = ((to - tx) / w) % h, tz = Math.floor(to / plane);

    this.cut = false;
    this.heapLen = 0;
    const sf = this.slot(from);
    if (sf < 0) {
      this.overflow = true;
      return null;
    }
    stamp[sf] = gen;
    g[sf] = 0;
    parent[sf] = -1;
    this.heapPush(from, this.key(from, 0, tx, ty, tz, w, h));

    let expanded = 0;
    while (this.heapLen > 0) {
      const c = this.heapPop();
      const pc = c >>> PAGE_SHIFT;
      const sc = (pageSlot[pc] << PAGE_SHIFT) | (c & PAGE_MASK); // c ya se tocó: su página tiene lugar
      if (closed[sc] === gen) continue; // entrada obsoleta
      closed[sc] = gen;
      if (c === to) {
        this.stats.lastExpanded = expanded;
        return this.build(from, to);
      }
      if (++expanded > maxNodes) {
        this.cut = true;
        break;
      }
      const gc1 = g[sc] + 1;
      const k = this.fillNeighbors(c);
      for (let q = 0; q < k; q++) {
        const j = nb[q];
        if (cg !== 0 && corr[this.dense(region.get(j))] !== cg) continue;
        let gc = ev === null ? gc1 : gc1 + ev.get(j);
        if (fu !== null) gc += fu.get(j);
        const pj = j >>> PAGE_SHIFT;
        let sj: number;
        if (pj === pc) sj = (sc & ~PAGE_MASK) | (j & PAGE_MASK);
        else {
          let sl = pageSlot[pj];
          if (sl < 0) {
            if (this.slotsUsed === cap) {
              this.overflow = true;
              return null;
            }
            sl = pageSlot[pj] = this.slotsUsed++;
          }
          sj = (sl << PAGE_SHIFT) | (j & PAGE_MASK);
        }
        if (stamp[sj] === gen) {
          if (closed[sj] === gen || g[sj] <= gc) continue;
        } else stamp[sj] = gen;
        g[sj] = gc;
        parent[sj] = c;
        this.heapPush(j, this.key(j, gc, tx, ty, tz, w, h));
      }
    }
    this.stats.lastExpanded = expanded;
    return null;
  }

  /**
   * Búsqueda jerárquica: A* sobre el grafo de regiones (costo = distancia entre
   * centros) y luego A* de casillas restringido a las regiones del camino
   * abstracto. Supone `reachable(from, to)`.
   */
  private corridorPath(from: number, to: number, maxNodes: number): Int32Array | null {
    this.stats.hierarchical++;
    const region = this.region;
    let rs = region.get(from);
    const rt = region.get(to);
    if (rs < 0) {
      // Origen sólido: se arranca desde un vecino de la componente del destino.
      const k = this.fillNeighbors(from);
      const ct = this.compOfRegion(rt);
      for (let q = 0; q < k; q++) {
        const r = region.get(this.nb[q]);
        if (this.compOfRegion(r) === ct) { rs = r; break; }
      }
      if (rs < 0) return null;
    }
    if (!this.graphBuilt) this.buildGraph();
    const m = this.map;
    const w = m.w, h = m.h, plane = w * h;
    const denseReg = this.denseReg;
    const adjStart = this.adjStart, adj = this.adj;
    const aG = this.aG, aParent = this.aParent, aStamp = this.aStamp;
    if (++this.aGen >= 0xffffffff) {
      aStamp.fill(0);
      this.aGen = 1;
    }
    const ag = this.aGen;
    const regsPerLevel = RMAX * this.cw * this.ch; // z de una región = floor(r / regsPerLevel)
    const tx = to % w, ty = ((to - tx) / w) % h, tz = Math.floor(to / plane);
    const s = this.dense(rs), t = this.dense(rt);
    // Las entradas cerradas se marcan con aG = -1 - g (negativo).
    this.heapLen = 0;
    aStamp[s] = ag;
    aG[s] = 0;
    aParent[s] = -1;
    this.heapPush(s, 0);
    let found = false;
    while (this.heapLen > 0) {
      const u = this.heapPop();
      if (aG[u] < 0) continue;
      if (u === t) { found = true; break; }
      const gu = aG[u];
      aG[u] = -1 - gu;
      const ru = denseReg[u];
      const ux = this.regCenter(ru, 0), uy = this.regCenter(ru, 1), uz = Math.floor(ru / regsPerLevel);
      for (let e = adjStart[u], ee = adjStart[u + 1]; e < ee; e++) {
        const v = adj[e];
        const rv = denseReg[v];
        const vx = this.regCenter(rv, 0), vy = this.regCenter(rv, 1), vz = Math.floor(rv / regsPerLevel);
        const cost = 1 + Math.abs(ux - vx) + Math.abs(uy - vy) + Math.abs(uz - vz);
        const gv = gu + cost;
        if (aStamp[v] === ag) {
          if (aG[v] < 0 || aG[v] <= gv) continue;
        } else aStamp[v] = ag;
        aG[v] = gv;
        aParent[v] = u;
        const hv = Math.abs(vx - tx) + Math.abs(vy - ty) + Math.abs(vz - tz);
        this.heapPush(v, (gv + hv) * 1048576 - gv);
      }
    }
    if (!found) return null; // no debería pasar si reachable() es cierto
    if (++this.corrGen >= 0xffffffff) {
      this.corr.fill(0);
      this.corrGen = 1;
    }
    const cg = this.corrGen;
    for (let u = t; u !== -1; u = aParent[u]) this.corr[u] = cg;
    return this.astar(from, to, maxNodes, cg);
  }

  /** Lista de adyacencia (CSR) del grafo de regiones, sobre índices densos. */
  private buildGraph(): void {
    const R = this.regTotal;
    if (this.aG.length < R) {
      const cap = Math.max(R, this.aG.length * 2, 64);
      this.aG = new Int32Array(cap);
      this.aParent = new Int32Array(cap);
      this.aStamp = new Uint32Array(cap);
      this.aGen = 0;
    }
    if (this.adjStart.length < R + 1) this.adjStart = new Int32Array(Math.max(R + 1, this.adjStart.length * 2));
    const start = this.adjStart;
    start.fill(0, 0, R + 1);
    let E = 0;
    const live = this.live, nl = this.liveN;
    for (let q = 0; q < nl; q++) {
      const c = live[q];
      const len = this.edgeLen[c];
      if (len === 0) continue;
      const e = this.edges[c]!;
      for (let k = 0; k < len; k += 2) {
        start[this.dense(e[k]) + 1]++;
        start[this.dense(e[k + 1]) + 1]++;
      }
      E += len;
    }
    for (let u = 0; u < R; u++) start[u + 1] += start[u];
    if (this.adj.length < E) this.adj = new Int32Array(Math.max(E, this.adj.length * 2));
    const adj = this.adj;
    // Llenado con cursores: se reusa aParent como cursor temporal.
    const cur = this.aParent;
    for (let u = 0; u < R; u++) cur[u] = start[u];
    for (let q = 0; q < nl; q++) {
      const c = live[q];
      const len = this.edgeLen[c];
      if (len === 0) continue;
      const e = this.edges[c]!;
      for (let k = 0; k < len; k += 2) {
        const a = this.dense(e[k]), b = this.dense(e[k + 1]);
        adj[cur[a]++] = b;
        adj[cur[b]++] = a;
      }
    }
    this.graphBuilt = true;
  }

  /** Clave del montículo: f = g + h; a igual f se prefiere mayor g (más cerca del destino). */
  private key(j: number, gj: number, tx: number, ty: number, tz: number, w: number, h: number): number {
    const x = j % w;
    const rest = (j - x) / w;
    const y = rest % h;
    const z = (rest - y) / h;
    const hh = (x > tx ? x - tx : tx - x) + (y > ty ? y - ty : ty - y) + (z > tz ? z - tz : tz - z);
    return (gj + hh) * 1048576 - gj;
  }

  /**
   * Camino a la casilla caminable más cercana (en pasos) que cumpla `isGoal`, o
   * null. `maxNodes` limita las casillas expandidas.
   */
  nearest(from: number, isGoal: (i: number) => boolean, maxNodes = 1 << 20): Int32Array | null {
    if (isGoal(from)) return new Int32Array(0);
    for (;;) {
      const p = this.nearestOnce(from, isGoal, maxNodes);
      if (!this.overflow) return p;
      this.growSlots();
    }
  }

  private nearestOnce(from: number, isGoal: (i: number) => boolean, maxNodes: number): Int32Array | null {
    const nb = this.nb, pageSlot = this.pageSlot;
    const gen = this.nextGen();
    const stamp = this.stamp, parent = this.parent;
    const cap = this.slotCap;
    const ev = this.evitar;
    const fu = this.fuego;
    this.overflow = false;
    const sf = this.slot(from);
    if (sf < 0) {
      this.overflow = true;
      return null;
    }
    stamp[sf] = gen;
    parent[sf] = -1;
    let q = this.queue;
    let head = 0, tail = 0;
    q[tail++] = from;
    while (head < tail && head < maxNodes) {
      const c = q[head++];
      const pc = c >>> PAGE_SHIFT;
      const bc = pageSlot[pc] << PAGE_SHIFT;
      const k = this.fillNeighbors(c);
      // Zonas (Z1): no se entra a "No pasar" desde afuera (quien ya está adentro sale por donde pueda).
      const fuera = ev === null || ev.get(c) === 0;
      const fc = fu === null ? 0 : fu.get(c); // el fuego: nunca más adentro
      for (let s = 0; s < k; s++) {
        const j = nb[s];
        if (fuera && ev !== null && ev.get(j) !== 0) continue;
        if (fu !== null && fu.get(j) > fc) continue;
        const pj = j >>> PAGE_SHIFT;
        let sj: number;
        if (pj === pc) sj = bc | (j & PAGE_MASK);
        else {
          let sl = pageSlot[pj];
          if (sl < 0) {
            if (this.slotsUsed === cap) {
              this.overflow = true;
              return null;
            }
            sl = pageSlot[pj] = this.slotsUsed++;
          }
          sj = (sl << PAGE_SHIFT) | (j & PAGE_MASK);
        }
        if (stamp[sj] === gen) continue;
        stamp[sj] = gen;
        parent[sj] = c;
        if (isGoal(j)) {
          this.stats.lastExpanded = head;
          return this.build(from, j);
        }
        if (tail === q.length) {
          const q2 = new Int32Array(q.length * 2);
          q2.set(q);
          this.queue = q = q2;
        }
        q[tail++] = j; // cada casilla entra una vez
      }
    }
    this.stats.lastExpanded = head;
    return null;
  }

  /** Corre `f` sin el costo de las zonas (huir, rescatar: "No pasar" no frena a quien huye). */
  sinEvitar<T>(f: () => T): T {
    const ev = this.evitar;
    if (ev === null) return f();
    this.evitar = null;
    try {
      return f();
    } finally {
      this.evitar = ev;
    }
  }

  /** Reconstruye el camino (sin el origen) siguiendo `parent`. */
  private build(from: number, to: number): Int32Array {
    const parent = this.parent, pageSlot = this.pageSlot;
    const up = (p: number) => parent[(pageSlot[p >>> PAGE_SHIFT] << PAGE_SHIFT) | (p & PAGE_MASK)];
    let len = 0;
    for (let p = to; p !== from; p = up(p)) len++;
    const out = new Int32Array(len);
    for (let p = to; p !== from; p = up(p)) out[--len] = p;
    return out;
  }

  // ---------------------------------------------------------------- montículo binario (mínimo)

  private heapPush(node: number, key: number): void {
    if (this.heapLen === this.heapNode.length) this.heapGrow();
    const hn = this.heapNode, hk = this.heapKey;
    let i = this.heapLen++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hk[p] <= key) break;
      hn[i] = hn[p];
      hk[i] = hk[p];
      i = p;
    }
    hn[i] = node;
    hk[i] = key;
  }

  private heapPop(): number {
    const hn = this.heapNode, hk = this.heapKey;
    const top = hn[0];
    const len = --this.heapLen;
    if (len > 0) {
      const node = hn[len], key = hk[len];
      let i = 0;
      const half = len >> 1;
      while (i < half) {
        let c = 2 * i + 1;
        if (c + 1 < len && hk[c + 1] < hk[c]) c++;
        if (hk[c] >= key) break;
        hn[i] = hn[c];
        hk[i] = hk[c];
        i = c;
      }
      hn[i] = node;
      hk[i] = key;
    }
    return top;
  }

  /** Solo ocurre en búsquedas con muchas entradas obsoletas; raro. */
  private heapGrow(): void {
    const n2 = new Int32Array(this.heapNode.length * 2);
    n2.set(this.heapNode);
    const k2 = new Float64Array(this.heapKey.length * 2);
    k2.set(this.heapKey);
    this.heapNode = n2;
    this.heapKey = k2;
  }
}

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}
