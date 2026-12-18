import { World, isWalkable, inBounds, idx } from "./world";

export type Pt = { x: number; y: number };
const DIRS: Pt[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/**
 * Búsqueda en anchura desde `from` hasta cualquier casilla caminable
 * que cumpla `goal`. Devuelve el camino (sin incluir el origen) o null.
 */
export function findPath(world: World, from: Pt, goal: (x: number, y: number) => boolean): Pt[] | null {
  if (goal(from.x, from.y)) return [];
  const prev = new Map<number, number>();
  const start = idx(world, from.x, from.y);
  prev.set(start, -1);
  const queue = [start];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const cx = cur % world.w;
    const cy = Math.floor(cur / world.w);
    for (const d of DIRS) {
      const nx = cx + d.x;
      const ny = cy + d.y;
      if (!inBounds(world, nx, ny) || !isWalkable(world, nx, ny)) continue;
      const ni = idx(world, nx, ny);
      if (prev.has(ni)) continue;
      prev.set(ni, cur);
      if (goal(nx, ny)) {
        const path: Pt[] = [];
        let p = ni;
        while (p !== start) {
          path.push({ x: p % world.w, y: Math.floor(p / world.w) });
          p = prev.get(p)!;
        }
        return path.reverse();
      }
      queue.push(ni);
    }
  }
  return null;
}

export const neighbors4 = (x: number, y: number): Pt[] => DIRS.map((d) => ({ x: x + d.x, y: y + d.y }));
