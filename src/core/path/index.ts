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
 * - Los bucles internos no reservan memoria; solo se crea el Int32Array devuelto.
 */
import { GameMap, Tile, TILE_INFO, CHANGE_LOG_SIZE } from "../map";

/** Tabla tipo de casilla → caminable (1) o no (0). */
const WALK = new Uint8Array(256);
for (let t = 0; t < TILE_INFO.length; t++) WALK[t] = TILE_INFO[t].solid ? 0 : 1;

const STAIR = Tile.Stair as number;

/** Lado de un bloque de conectividad (potencia de 2). */
export const CHUNK = 16;
const CHUNK_SHIFT = 4;
/** Regiones máximas en un bloque de 16×16 (tablero de ajedrez con 4 vecinos). */
const RMAX = (CHUNK * CHUNK) >> 1;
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
  private readonly chunkCount: number;
  /** Región global (bloque * RMAX + local) por casilla; -1 si no es caminable. */
  private region: Int32Array;
  /** Regiones locales por bloque. */
  private regCount: Int32Array;
  /** Centro aproximado (x, y) de cada región, para el A* abstracto. */
  private regX: Int16Array;
  private regY: Int16Array;
  /** Aristas (pares de regiones) de los bordes este y sur y de las escaleras hacia abajo de cada bloque. */
  private edges: Int32Array[];
  private edgeLen: Int32Array;
  /** Union-find sobre regiones y componente final de cada región. */
  private uf: Int32Array;
  private regComp: Int32Array;
  /** Índice denso de cada región activa (para el grafo abstracto) y su inversa. */
  private dense: Int32Array;
  private denseReg: Int32Array;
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
  private edgeDirty: Int32Array;
  // grafo abstracto (CSR sobre índices densos), construido solo si hace falta
  private adjStart = new Int32Array(1);
  private adj = new Int32Array(0);
  private graphBuilt = false;
  private aG = new Int32Array(0);
  private aParent = new Int32Array(0);
  private aStamp = new Uint32Array(0);
  private aGen = 0;
  /** Sello de corredor por región. */
  private corr: Uint32Array;
  private corrGen = 0;

  // Búferes reutilizables de búsqueda.
  private stamp: Uint32Array; // generación en la que se tocó la casilla
  private closedStamp: Uint32Array; // generación en la que se cerró (A*)
  private gen = 0;
  private g: Int32Array;
  private parent: Int32Array;
  private queue: Int32Array; // cola BFS y pila del flood fill
  private heapNode: Int32Array;
  private heapKey: Float64Array;
  private heapLen = 0;
  /** La última búsqueda A* se cortó por el límite de nodos. */
  private cut = false;
  /** Vecinos de la casilla actual (máximo 6). */
  private readonly nb = new Int32Array(6);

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
    this.stamp = new Uint32Array(n);
    this.closedStamp = new Uint32Array(n);
    this.g = new Int32Array(n);
    this.parent = new Int32Array(n);
    this.queue = new Int32Array(n);
    const cap = Math.max(1024, n);
    this.heapNode = new Int32Array(cap);
    this.heapKey = new Float64Array(cap);

    this.cw = (map.w + CHUNK - 1) >> CHUNK_SHIFT;
    this.ch = (map.h + CHUNK - 1) >> CHUNK_SHIFT;
    const nc = (this.chunkCount = this.cw * this.ch * map.d);
    this.region = new Int32Array(n).fill(-1);
    this.regCount = new Int32Array(nc);
    const nr = nc * RMAX;
    this.regX = new Int16Array(nr);
    this.regY = new Int16Array(nr);
    this.uf = new Int32Array(nr);
    this.regComp = new Int32Array(nr);
    this.dense = new Int32Array(nr);
    this.denseReg = new Int32Array(nr);
    this.corr = new Uint32Array(nr);
    this.edges = [];
    for (let c = 0; c < nc; c++) this.edges.push(new Int32Array(16));
    this.edgeLen = new Int32Array(nc);
    this.chunkMark = new Uint32Array(nc);
    this.edgeMark = new Uint32Array(nc);
    this.dirty = new Int32Array(nc);
    this.edgeDirty = new Int32Array(nc);
  }

  // ---------------------------------------------------------------- conectividad

  /** Fuerza el recálculo de componentes en la próxima consulta (por si se tocó `map.tiles` sin `setTile`). */
  invalidate(): void {
    this.compVersion = -1;
  }

  /** Id de componente de una casilla (-1 si no es caminable). Útil para agrupar trabajos por región. */
  componentOf(i: number): number {
    this.ensureComponents();
    const r = this.region[i];
    return r < 0 ? -1 : this.regComp[r];
  }

  /** Número de componentes conexas caminables. */
  componentCount(): number {
    this.ensureComponents();
    return this.compCount;
  }

  private ensureComponents(): void {
    const m = this.map;
    if (this.compVersion === m.version) return;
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

  /** Recalcula todos los bloques, sus aristas y las componentes. */
  private recomputeAll(): void {
    this.region.fill(-1);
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

  /** Flood fill de las regiones locales de un bloque. Sin reservas. */
  private buildChunk(c: number, clear = true): void {
    const m = this.map;
    const tiles = m.tiles;
    const region = this.region;
    const stack = this.local; // índices locales y = ly * CHUNK + lx
    const w = m.w, h = m.h, cw = this.cw, ch = this.ch;
    const cx = c % cw;
    const rest = (c - cx) / cw;
    const cy = rest % ch;
    const z = (rest - cy) / ch;
    const x0 = cx << CHUNK_SHIFT, y0 = cy << CHUNK_SHIFT;
    const bw = Math.min(w, x0 + CHUNK) - x0, bh = Math.min(h, y0 + CHUNK) - y0;
    const origin = (z * h + y0) * w + x0; // casilla (x0, y0, z)
    if (clear) {
      for (let ly = 0; ly < bh; ly++) {
        const row = origin + ly * w;
        for (let lx = 0; lx < bw; lx++) region[row + lx] = -1;
      }
    }
    const base = c * RMAX;
    let nr = 0;
    for (let ly = 0; ly < bh; ly++) {
      for (let lx = 0; lx < bw; lx++) {
        const s = origin + ly * w + lx;
        if (region[s] !== -1 || WALK[tiles[s]] === 0) continue;
        const id = base + nr++;
        region[s] = id;
        let sp = 0, sx = 0, sy = 0, cnt = 0;
        stack[sp++] = (ly << CHUNK_SHIFT) | lx;
        while (sp > 0) {
          const li = stack[--sp];
          const ix = li & (CHUNK - 1), iy = li >> CHUNK_SHIFT;
          const i = origin + iy * w + ix;
          sx += ix; sy += iy; cnt++;
          let j: number;
          if (ix + 1 < bw) { j = i + 1; if (region[j] === -1 && WALK[tiles[j]] !== 0) { region[j] = id; stack[sp++] = li + 1; } }
          if (ix > 0) { j = i - 1; if (region[j] === -1 && WALK[tiles[j]] !== 0) { region[j] = id; stack[sp++] = li - 1; } }
          if (iy + 1 < bh) { j = i + w; if (region[j] === -1 && WALK[tiles[j]] !== 0) { region[j] = id; stack[sp++] = li + CHUNK; } }
          if (iy > 0) { j = i - w; if (region[j] === -1 && WALK[tiles[j]] !== 0) { region[j] = id; stack[sp++] = li - CHUNK; } }
        }
        this.regX[id] = x0 + Math.round(sx / cnt);
        this.regY[id] = y0 + Math.round(sy / cnt);
      }
    }
    this.regCount[c] = nr;
  }

  /** Agrega la arista (a, b) al bloque c, salvo que repita la anterior. */
  private pushEdge(c: number, a: number, b: number): void {
    let len = this.edgeLen[c];
    let buf = this.edges[c];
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
        const a = region[i], b = region[i + 1];
        if (a >= 0 && b >= 0) this.pushEdge(c, a, b);
      }
    }
    if (y1 < h) {
      const row = (z * h + y1 - 1) * w;
      for (let x = x0; x < x1; x++) {
        const i = row + x;
        const a = region[i], b = region[i + w];
        if (a >= 0 && b >= 0) this.pushEdge(c, a, b);
      }
    }
    if (z + 1 < d) {
      for (let y = y0; y < y1; y++) {
        const row = (z * h + y) * w;
        for (let x = x0; x < x1; x++) {
          const i = row + x;
          if (tiles[i] === STAIR && tiles[i + plane] === STAIR) this.pushEdge(c, region[i], region[i + plane]);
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
    const uf = this.uf, regComp = this.regComp, regCount = this.regCount;
    const nc = this.chunkCount;
    for (let c = 0; c < nc; c++) {
      const base = c * RMAX, end = base + regCount[c];
      for (let r = base; r < end; r++) uf[r] = r;
    }
    for (let c = 0; c < nc; c++) {
      const e = this.edges[c], len = this.edgeLen[c];
      for (let k = 0; k < len; k += 2) {
        const ra = this.find(e[k]), rb = this.find(e[k + 1]);
        if (ra === rb) continue;
        if (ra < rb) uf[rb] = ra;
        else uf[ra] = rb;
      }
    }
    // La raíz es la región de menor id del conjunto, así que se visita antes que el resto.
    let id = 0, dn = 0;
    for (let c = 0; c < nc; c++) {
      const base = c * RMAX, end = base + regCount[c];
      for (let r = base; r < end; r++) {
        const root = this.find(r);
        regComp[r] = root === r ? id++ : regComp[root];
        this.dense[r] = dn;
        this.denseReg[dn++] = r;
      }
    }
    this.compCount = id;
    this.regTotal = dn;
    this.graphBuilt = false;
  }

  /** ¿Se puede llegar caminando de a hasta b? O(1) amortizado. */
  reachable(a: number, b: number): boolean {
    if (a === b) return true;
    this.ensureComponents();
    const rb = this.region[b];
    if (rb < 0) return false;
    const cb = this.regComp[rb];
    const ra = this.region[a];
    if (ra >= 0) return this.regComp[ra] === cb;
    // Origen no caminable (p. ej. un colono sobre una casilla que acaba de
    // volverse sólida): puede salir hacia cualquier vecino caminable.
    const k = this.fillNeighbors(a);
    const nb = this.nb;
    for (let q = 0; q < k; q++) if (this.regComp[this.region[nb[q]]] === cb) return true;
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
    const m = this.map;
    const w = m.w, h = m.h, plane = w * h;
    const stamp = this.stamp, closed = this.closedStamp, g = this.g, parent = this.parent, nb = this.nb;
    const region = this.region, corr = this.corr;
    const gen = this.nextGen();

    const tx = to % w, ty = ((to - tx) / w) % h, tz = Math.floor(to / plane);

    this.cut = false;
    this.heapLen = 0;
    stamp[from] = gen;
    g[from] = 0;
    parent[from] = -1;
    this.heapPush(from, this.key(from, 0, tx, ty, tz, w, h, plane));

    let expanded = 0;
    while (this.heapLen > 0) {
      const c = this.heapPop();
      if (closed[c] === gen) continue; // entrada obsoleta
      closed[c] = gen;
      if (c === to) {
        this.stats.lastExpanded = expanded;
        return this.build(from, to);
      }
      if (++expanded > maxNodes) {
        this.cut = true;
        break;
      }
      const gc = g[c] + 1;
      const k = this.fillNeighbors(c);
      for (let q = 0; q < k; q++) {
        const j = nb[q];
        if (cg !== 0 && corr[region[j]] !== cg) continue;
        if (stamp[j] === gen) {
          if (closed[j] === gen || g[j] <= gc) continue;
        } else stamp[j] = gen;
        g[j] = gc;
        parent[j] = c;
        this.heapPush(j, this.key(j, gc, tx, ty, tz, w, h, plane));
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
    const region = this.region, regComp = this.regComp;
    let rs = region[from];
    const rt = region[to];
    if (rs < 0) {
      // Origen sólido: se arranca desde un vecino de la componente del destino.
      const k = this.fillNeighbors(from);
      const ct = regComp[rt];
      for (let q = 0; q < k; q++) {
        const r = region[this.nb[q]];
        if (regComp[r] === ct) { rs = r; break; }
      }
      if (rs < 0) return null;
    }
    if (!this.graphBuilt) this.buildGraph();
    const m = this.map;
    const w = m.w, h = m.h, plane = w * h;
    const regX = this.regX, regY = this.regY, dense = this.dense, denseReg = this.denseReg;
    const adjStart = this.adjStart, adj = this.adj;
    const aG = this.aG, aParent = this.aParent, aStamp = this.aStamp;
    if (++this.aGen >= 0xffffffff) {
      aStamp.fill(0);
      this.aGen = 1;
    }
    const ag = this.aGen;
    const regsPerLevel = RMAX * this.cw * this.ch; // z de una región = floor(r / regsPerLevel)
    const tx = to % w, ty = ((to - tx) / w) % h, tz = Math.floor(to / plane);
    const s = dense[rs], t = dense[rt];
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
      const ux = regX[ru], uy = regY[ru], uz = Math.floor(ru / regsPerLevel);
      for (let e = adjStart[u], ee = adjStart[u + 1]; e < ee; e++) {
        const v = adj[e];
        const rv = denseReg[v];
        const vx = regX[rv], vy = regY[rv], vz = Math.floor(rv / regsPerLevel);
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
    for (let u = t; u !== -1; u = aParent[u]) this.corr[denseReg[u]] = cg;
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
    const start = this.adjStart, dense = this.dense;
    start.fill(0, 0, R + 1);
    let E = 0;
    for (let c = 0; c < this.chunkCount; c++) {
      const e = this.edges[c], len = this.edgeLen[c];
      for (let k = 0; k < len; k += 2) {
        start[dense[e[k]] + 1]++;
        start[dense[e[k + 1]] + 1]++;
      }
      E += len;
    }
    for (let u = 0; u < R; u++) start[u + 1] += start[u];
    if (this.adj.length < E) this.adj = new Int32Array(Math.max(E, this.adj.length * 2));
    const adj = this.adj;
    // Llenado con cursores: se reusa aParent como cursor temporal.
    const cur = this.aParent;
    for (let u = 0; u < R; u++) cur[u] = start[u];
    for (let c = 0; c < this.chunkCount; c++) {
      const e = this.edges[c], len = this.edgeLen[c];
      for (let k = 0; k < len; k += 2) {
        const a = dense[e[k]], b = dense[e[k + 1]];
        adj[cur[a]++] = b;
        adj[cur[b]++] = a;
      }
    }
    this.graphBuilt = true;
  }

  /** Clave del montículo: f = g + h; a igual f se prefiere mayor g (más cerca del destino). */
  private key(j: number, gj: number, tx: number, ty: number, tz: number, w: number, h: number, plane: number): number {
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
    const stamp = this.stamp, parent = this.parent, q = this.queue, nb = this.nb;
    const gen = this.nextGen();
    stamp[from] = gen;
    parent[from] = -1;
    let head = 0, tail = 0;
    q[tail++] = from;
    while (head < tail && head < maxNodes) {
      const c = q[head++];
      const k = this.fillNeighbors(c);
      for (let s = 0; s < k; s++) {
        const j = nb[s];
        if (stamp[j] === gen) continue;
        stamp[j] = gen;
        parent[j] = c;
        if (isGoal(j)) {
          this.stats.lastExpanded = head;
          return this.build(from, j);
        }
        q[tail++] = j; // cada casilla entra una vez: tail <= tamaño del mapa
      }
    }
    this.stats.lastExpanded = head;
    return null;
  }

  /** Reconstruye el camino (sin el origen) siguiendo `parent`. */
  private build(from: number, to: number): Int32Array {
    const parent = this.parent;
    let len = 0;
    for (let p = to; p !== from; p = parent[p]) len++;
    const out = new Int32Array(len);
    for (let p = to; p !== from; p = parent[p]) out[--len] = p;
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
