/**
 * API de caminos. IMPLEMENTACIÓN PROVISIONAL (BFS simple): el módulo de caminos
 * la reemplaza manteniendo exactamente estas firmas.
 *
 * Un camino es un Int32Array de índices de casilla, sin incluir el origen.
 * Movimiento: 4 vecinos en el plano + subir/bajar entre escaleras alineadas.
 */
import { GameMap, Tile } from "../map";

export class PathFinder {
  constructor(readonly map: GameMap) {}

  /** ¿Se puede llegar caminando de a hasta b? Debe ser O(1) amortizado en la versión final. */
  reachable(a: number, b: number): boolean {
    return this.path(a, b) !== null;
  }

  /** Camino más corto de `from` a `to` (ambos caminables), o null. */
  path(from: number, to: number): Int32Array | null {
    return this.nearest(from, (i) => i === to);
  }

  /** Camino a la casilla caminable más cercana que cumpla `isGoal`, o null. maxNodes limita la búsqueda. */
  nearest(from: number, isGoal: (i: number) => boolean, maxNodes = 1 << 20): Int32Array | null {
    const m = this.map;
    if (isGoal(from)) return new Int32Array(0);
    const prev = new Map<number, number>([[from, -1]]);
    const q = [from];
    for (let qi = 0; qi < q.length && qi < maxNodes; qi++) {
      const c = q[qi];
      for (const n of this.neighbors(c)) {
        if (prev.has(n)) continue;
        prev.set(n, c);
        if (isGoal(n)) {
          const out: number[] = [];
          for (let p = n; p !== from; p = prev.get(p)!) out.push(p);
          return Int32Array.from(out.reverse());
        }
        q.push(n);
      }
    }
    void m;
    return null;
  }

  /** Vecinos caminables de una casilla. */
  neighbors(i: number): number[] {
    const m = this.map;
    const x = m.xOf(i), y = m.yOf(i), z = m.zOf(i);
    const out: number[] = [];
    const tryAdd = (nx: number, ny: number, nz: number) => {
      if (m.inBounds(nx, ny, nz)) {
        const j = m.idx(nx, ny, nz);
        if (m.walkable(j)) out.push(j);
      }
    };
    tryAdd(x + 1, y, z);
    tryAdd(x - 1, y, z);
    tryAdd(x, y + 1, z);
    tryAdd(x, y - 1, z);
    if (m.tiles[i] === Tile.Stair) {
      for (const dz of [-1, 1]) {
        const nz = z + dz;
        if (nz >= 0 && nz < m.d && m.tiles[m.idx(x, y, nz)] === Tile.Stair) out.push(m.idx(x, y, nz));
      }
    }
    return out;
  }
}
