/**
 * Búsqueda de caminos sobre el mapa 3D.
 *
 * Un camino es un Int32Array de índices de casilla, sin incluir el origen.
 * Movimiento: 4 vecinos en el plano entre casillas caminables, más subir/bajar
 * entre escaleras alineadas verticalmente (las dos casillas deben ser Tile.Stair).
 * Todos los pasos cuestan 1.
 *
 * Diseño:
 * - Conectividad: id de componente por casilla (Int32Array) calculado con un
 *   flood fill iterativo sobre todo el mapa 3D, incluidas las escaleras. Se
 *   recalcula de forma perezosa cuando cambia `map.version`. Así `reachable()`
 *   es O(1) y `path()` descarta de inmediato los destinos imposibles (la causa
 *   clásica de caídas de rendimiento en Dwarf Fortress).
 * - `path()`: A* con heurística Manhattan + |dz| (admisible y consistente, porque
 *   cada paso vertical cuesta 1). Búferes reutilizables: arreglos con sello de
 *   generación (no hay que limpiarlos entre búsquedas) y un montículo binario
 *   sobre arreglos tipados con borrado perezoso.
 * - `nearest()`: BFS (equivale a Dijkstra con costo uniforme) con los mismos
 *   búferes, acotado por `maxNodes`.
 * - Los bucles internos no reservan memoria; solo se crea el Int32Array devuelto.
 *
 * TODO(escala): el recálculo de componentes es completo (O(tamaño del mapa)).
 * Para mapas más grandes conviene hacerlo por trozos (chunks de 16x16 por nivel)
 * con un grafo de regiones encima, lo que además permite HPA* (A* jerárquico)
 * para rutas largas y repartir caminos entre ticks.
 */
import { GameMap, Tile, TILE_INFO } from "../map";

/** Tabla tipo de casilla → caminable (1) o no (0). */
const WALK = new Uint8Array(256);
for (let t = 0; t < TILE_INFO.length; t++) WALK[t] = TILE_INFO[t].solid ? 0 : 1;

const STAIR = Tile.Stair as number;

export interface PathStats {
  /** Número de recálculos completos de componentes. */
  recomputes: number;
  /** Milisegundos del último recálculo de componentes. */
  lastRecomputeMs: number;
  /** Nodos expandidos en la última búsqueda (path o nearest). */
  lastExpanded: number;
}

export class PathFinder {
  /** Id de componente por casilla; -1 si no es caminable. */
  private comp: Int32Array;
  private compVersion = -1;
  private compCount = 0;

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
  /** Vecinos de la casilla actual (máximo 6). */
  private readonly nb = new Int32Array(6);

  readonly stats: PathStats = { recomputes: 0, lastRecomputeMs: 0, lastExpanded: 0 };

  constructor(readonly map: GameMap) {
    const n = map.size;
    this.comp = new Int32Array(n);
    this.stamp = new Uint32Array(n);
    this.closedStamp = new Uint32Array(n);
    this.g = new Int32Array(n);
    this.parent = new Int32Array(n);
    this.queue = new Int32Array(n);
    const cap = Math.max(1024, n);
    this.heapNode = new Int32Array(cap);
    this.heapKey = new Float64Array(cap);
  }

  // ---------------------------------------------------------------- conectividad

  /** Fuerza el recálculo de componentes en la próxima consulta (por si se tocó `map.tiles` sin `setTile`). */
  invalidate(): void {
    this.compVersion = -1;
  }

  /** Id de componente de una casilla (-1 si no es caminable). Útil para agrupar trabajos por región. */
  componentOf(i: number): number {
    this.ensureComponents();
    return this.comp[i];
  }

  /** Número de componentes conexas caminables. */
  componentCount(): number {
    this.ensureComponents();
    return this.compCount;
  }

  private ensureComponents(): void {
    if (this.compVersion !== this.map.version) this.recomputeComponents();
  }

  /** Flood fill iterativo de todo el mapa. Sin reservas por casilla. */
  private recomputeComponents(): void {
    const t0 = now();
    const m = this.map;
    const tiles = m.tiles;
    const comp = this.comp;
    const stack = this.queue;
    const w = m.w, h = m.h, d = m.d, plane = w * h, n = m.size;
    comp.fill(-1);
    let id = 0;
    for (let s = 0; s < n; s++) {
      if (comp[s] !== -1 || WALK[tiles[s]] === 0) continue;
      comp[s] = id;
      let sp = 0;
      stack[sp++] = s;
      while (sp > 0) {
        const c = stack[--sp];
        const x = c % w;
        const rest = (c - x) / w;
        const y = rest % h;
        let j: number;
        if (x + 1 < w) { j = c + 1; if (comp[j] === -1 && WALK[tiles[j]] !== 0) { comp[j] = id; stack[sp++] = j; } }
        if (x > 0) { j = c - 1; if (comp[j] === -1 && WALK[tiles[j]] !== 0) { comp[j] = id; stack[sp++] = j; } }
        if (y + 1 < h) { j = c + w; if (comp[j] === -1 && WALK[tiles[j]] !== 0) { comp[j] = id; stack[sp++] = j; } }
        if (y > 0) { j = c - w; if (comp[j] === -1 && WALK[tiles[j]] !== 0) { comp[j] = id; stack[sp++] = j; } }
        if (tiles[c] === STAIR) {
          const z = (rest - y) / h;
          if (z + 1 < d) { j = c + plane; if (comp[j] === -1 && tiles[j] === STAIR) { comp[j] = id; stack[sp++] = j; } }
          if (z > 0) { j = c - plane; if (comp[j] === -1 && tiles[j] === STAIR) { comp[j] = id; stack[sp++] = j; } }
        }
      }
      id++;
    }
    // Cada casilla entra en la pila una sola vez, así que `stack` (tamaño n) basta.
    this.compCount = id;
    this.compVersion = m.version;
    this.stats.recomputes++;
    this.stats.lastRecomputeMs = now() - t0;
  }

  /** ¿Se puede llegar caminando de a hasta b? O(1) amortizado. */
  reachable(a: number, b: number): boolean {
    if (a === b) return true;
    this.ensureComponents();
    const cb = this.comp[b];
    if (cb < 0) return false;
    const ca = this.comp[a];
    if (ca === cb) return true;
    if (ca >= 0) return false;
    // Origen no caminable (p. ej. un colono sobre una casilla que acaba de
    // volverse sólida): puede salir hacia cualquier vecino caminable.
    const k = this.fillNeighbors(a);
    const nb = this.nb;
    for (let q = 0; q < k; q++) if (this.comp[nb[q]] === cb) return true;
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
   * Camino más corto de `from` a `to`, o null. `maxNodes` (opcional) limita los
   * nodos expandidos; si se agota devuelve null.
   */
  path(from: number, to: number, maxNodes = 1 << 30): Int32Array | null {
    if (from === to) return new Int32Array(0);
    if (!this.reachable(from, to)) return null;

    const m = this.map;
    const w = m.w, h = m.h, plane = w * h;
    const stamp = this.stamp, closed = this.closedStamp, g = this.g, parent = this.parent, nb = this.nb;
    const gen = this.nextGen();

    const tx = to % w, ty = ((to - tx) / w) % h, tz = Math.floor(to / plane);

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
      if (++expanded > maxNodes) break;
      const gc = g[c] + 1;
      const k = this.fillNeighbors(c);
      for (let q = 0; q < k; q++) {
        const j = nb[q];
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
