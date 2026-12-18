import { describe, expect, it } from "vitest";
import { GameMap, Tile } from "../map";
import { generateMap } from "../worldgen";
import { rng } from "../rng";
import { PathFinder } from "./index";

/** Construye un mapa a partir de capas de texto: '.' suelo, '#' roca, 'S' escalera. */
function build(layers: string[][]): GameMap {
  const d = layers.length, h = layers[0].length, w = layers[0][0].length;
  const m = new GameMap(w, h, d);
  for (let z = 0; z < d; z++)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const c = layers[z][y][x];
        m.tiles[m.idx(x, y, z)] = c === "#" ? Tile.Rock : c === "S" ? Tile.Stair : Tile.Open;
      }
  return m;
}

/** BFS de referencia (lenta, con reservas) para comparar largos. */
function refDist(pf: PathFinder, a: number, b: number): number {
  if (a === b) return 0;
  const dist = new Map<number, number>([[a, 0]]);
  const q = [a];
  for (let i = 0; i < q.length; i++) {
    const c = q[i];
    for (const n of pf.neighbors(c)) {
      if (dist.has(n)) continue;
      dist.set(n, dist.get(c)! + 1);
      if (n === b) return dist.get(n)!;
      q.push(n);
    }
  }
  return -1;
}

function validPath(pf: PathFinder, from: number, p: Int32Array, to: number): boolean {
  let c = from;
  for (const s of p) {
    if (!pf.neighbors(c).includes(s)) return false;
    c = s;
  }
  return c === to;
}

describe("PathFinder", () => {
  it("rodea paredes con el camino más corto", () => {
    const m = build([[
      ".....",
      ".###.",
      ".#...",
      ".#.#.",
      "...#.",
    ]]);
    const pf = new PathFinder(m);
    const a = m.idx(2, 2, 0), b = m.idx(0, 0, 0);
    const p = pf.path(a, b)!;
    expect(p).not.toBeNull();
    expect(validPath(pf, a, p, b)).toBe(true);
    expect(p.length).toBe(refDist(pf, a, b));
    expect(p.length).toBe(8);
    expect(pf.path(a, a)!.length).toBe(0);
  });

  it("sube y baja por escaleras alineadas", () => {
    const m = build([
      ["S..#", "...#", "####"],
      ["S..S", "####", "...."],
      ["...S", "....", "#..."],
    ]);
    const pf = new PathFinder(m);
    const a = m.idx(1, 1, 0), b = m.idx(1, 2, 2);
    expect(pf.reachable(a, b)).toBe(true);
    const p = pf.path(a, b)!;
    expect(validPath(pf, a, p, b)).toBe(true);
    expect(p.length).toBe(refDist(pf, a, b));
    // Una escalera sobre suelo normal no conecta.
    expect(pf.neighbors(m.idx(0, 0, 0))).toContain(m.idx(0, 0, 1));
    expect(pf.neighbors(m.idx(1, 0, 0))).not.toContain(m.idx(1, 0, 1));
  });

  it("detecta destinos inalcanzables sin buscar", () => {
    const m = build([[
      "..#..",
      "..#..",
      "..#..",
    ]]);
    const pf = new PathFinder(m);
    const a = m.idx(0, 0, 0), b = m.idx(4, 2, 0);
    expect(pf.reachable(a, b)).toBe(false);
    expect(pf.path(a, b)).toBeNull();
    expect(pf.path(a, m.idx(2, 1, 0))).toBeNull(); // destino sólido
    expect(pf.componentCount()).toBe(2);
    // Sin escalera abajo, una escalera aislada no conecta niveles.
    const m2 = build([["S."], ["#."]]);
    const pf2 = new PathFinder(m2);
    expect(pf2.reachable(m2.idx(0, 0, 0), m2.idx(1, 0, 1))).toBe(false);
  });

  it("invalida la conectividad cuando cambia el mapa", () => {
    const m = build([
      ["..#..", "..#.."],
      ["#####", "#####"],
    ]);
    const pf = new PathFinder(m);
    const a = m.idx(0, 0, 0), b = m.idx(4, 1, 0);
    expect(pf.reachable(a, b)).toBe(false);
    m.setTile(m.idx(2, 1, 0), Tile.Open); // se excava la pared
    expect(pf.reachable(a, b)).toBe(true);
    expect(pf.path(a, b)!.length).toBe(5);
    m.setTile(m.idx(2, 1, 0), Tile.Rock); // se vuelve a cerrar
    expect(pf.reachable(a, b)).toBe(false);
    expect(pf.path(a, b)).toBeNull();
    // Conectar niveles poniendo escaleras.
    const c = m.idx(3, 0, 1);
    m.setTile(m.idx(3, 0, 0), Tile.Stair);
    expect(pf.reachable(b, c)).toBe(false);
    m.setTile(c, Tile.Stair);
    expect(pf.reachable(b, c)).toBe(true);
    expect(pf.path(b, c)!.length).toBe(3);
  });

  it("un origen no caminable puede salir a sus vecinos", () => {
    const m = build([["...", ".#.", "..."]]);
    const pf = new PathFinder(m);
    const a = m.idx(1, 1, 0), b = m.idx(0, 0, 0);
    expect(pf.reachable(a, b)).toBe(true);
    expect(pf.path(a, b)!.length).toBe(2);
  });

  it("nearest encuentra la meta más cercana y respeta maxNodes", () => {
    const m = build([[
      "........",
      ".######.",
      "........",
    ]]);
    const pf = new PathFinder(m);
    const a = m.idx(0, 2, 0);
    const goals = new Set([m.idx(7, 0, 0), m.idx(5, 2, 0)]);
    const p = pf.nearest(a, (i) => goals.has(i))!;
    expect(p[p.length - 1]).toBe(m.idx(5, 2, 0));
    expect(p.length).toBe(5);
    expect(pf.nearest(a, (i) => i === a)!.length).toBe(0);
    expect(pf.nearest(a, (i) => goals.has(i), 2)).toBeNull();
    expect(pf.nearest(a, () => false)).toBeNull();
  });

  it("coincide con BFS en mapas aleatorios", () => {
    const r = rng(7);
    for (let t = 0; t < 20; t++) {
      const m = new GameMap(12, 10, 3);
      for (let i = 0; i < m.size; i++) {
        const v = r();
        m.tiles[i] = v < 0.3 ? Tile.Rock : v < 0.4 ? Tile.Stair : Tile.Open;
      }
      const pf = new PathFinder(m);
      for (let k = 0; k < 30; k++) {
        const a = Math.floor(r() * m.size), b = Math.floor(r() * m.size);
        if (!m.walkable(a) || !m.walkable(b)) continue;
        const ref = refDist(pf, a, b);
        const p = pf.path(a, b);
        expect(pf.reachable(a, b)).toBe(ref >= 0);
        if (ref < 0) expect(p).toBeNull();
        else {
          expect(p!.length).toBe(ref);
          expect(validPath(pf, a, p!, b)).toBe(true);
        }
      }
    }
  });

  it("rendimiento en 128x128x10", () => {
    const m = generateMap(128, 128, 10, 42);
    // Abre galerías y escaleras para que haya rutas entre niveles.
    for (let z = 1; z < 10; z++)
      for (let y = 4; y < 124; y += 8)
        for (let x = 0; x < 128; x++) m.tiles[m.idx(x, y, z)] = Tile.Open;
    for (let z = 0; z < 10; z++)
      for (const [x, y] of [[10, 20], [100, 60], [64, 116]]) m.tiles[m.idx(x, y, z)] = Tile.Stair;
    m.version++;
    const pf = new PathFinder(m);

    let t = performance.now();
    for (let k = 0; k < 20; k++) { pf.invalidate(); pf.componentCount(); }
    const compMs = (performance.now() - t) / 20;

    const walk: number[] = [];
    for (let i = 0; i < m.size; i++) if (m.walkable(i)) walk.push(i);
    const r = rng(1);
    const pairs: [number, number][] = [];
    for (let k = 0; k < 1000; k++) pairs.push([walk[Math.floor(r() * walk.length)], walk[Math.floor(r() * walk.length)]]);

    // Calentamiento JIT.
    for (const [a, b] of pairs.slice(0, 100)) pf.path(a, b);

    t = performance.now();
    let found = 0, totalLen = 0, expanded = 0;
    for (const [a, b] of pairs) {
      const p = pf.path(a, b);
      if (p) { found++; totalLen += p.length; expanded += pf.stats.lastExpanded; }
    }
    const pathMs = performance.now() - t;

    t = performance.now();
    let reach = 0;
    for (let k = 0; k < 100; k++) for (const [a, b] of pairs) if (pf.reachable(a, b)) reach++;
    const reachNs = ((performance.now() - t) / 100000) * 1e6;

    const surf = walk.filter((i) => m.zOf(i) === 0);
    t = performance.now();
    let nfound = 0;
    for (let k = 0; k < 200; k++) {
      const a = surf[Math.floor(r() * surf.length)];
      if (pf.nearest(a, (i) => m.tiles[i] === Tile.Stair, 4096)) nfound++;
    }
    const nearMs = performance.now() - t;

    console.log(
      `[path] 128x128x10: componentes ${compMs.toFixed(2)} ms (${pf.componentCount()} comps); ` +
      `1000 path() ${pathMs.toFixed(1)} ms (${found} encontrados, largo medio ${(totalLen / Math.max(1, found)).toFixed(0)}, ` +
      `expandidos medios ${(expanded / Math.max(1, found)).toFixed(0)}); reachable ${reachNs.toFixed(0)} ns; ` +
      `200 nearest(escalera, 4096) ${nearMs.toFixed(1)} ms (${nfound} encontrados)`,
    );
    expect(found).toBeGreaterThan(0);
    expect(pathMs).toBeLessThan(5000);
  });
});
