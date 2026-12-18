import { describe, expect, it } from "vitest";
import { GameMap, Tile, CHANGE_LOG_SIZE } from "../map";
import { rng } from "../rng";
import { PathFinder, PATH_EXACT_NODES } from "./index";

const TYPES = [Tile.Open, Tile.Rock, Tile.Stair, Tile.Soil, Tile.Farm, Tile.Water];

function randomMap(r: () => number, w: number, h: number, d: number, rock = 0.35, stair = 0.08): GameMap {
  const m = new GameMap(w, h, d);
  for (let i = 0; i < m.size; i++) {
    const v = r();
    m.tiles[i] = v < rock ? Tile.Rock : v < rock + stair ? Tile.Stair : Tile.Open;
  }
  return m;
}

/** Componentes de referencia: flood fill completo de todo el mapa (el algoritmo anterior). */
function refComponents(m: GameMap): Int32Array {
  const comp = new Int32Array(m.size).fill(-1);
  const plane = m.w * m.h;
  let id = 0;
  for (let s = 0; s < m.size; s++) {
    if (comp[s] !== -1 || !m.walkable(s)) continue;
    comp[s] = id;
    const st = [s];
    while (st.length) {
      const c = st.pop()!;
      const x = m.xOf(c), y = m.yOf(c), z = m.zOf(c);
      const nb: number[] = [];
      if (x + 1 < m.w) nb.push(c + 1);
      if (x > 0) nb.push(c - 1);
      if (y + 1 < m.h) nb.push(c + m.w);
      if (y > 0) nb.push(c - m.w);
      for (const j of nb) if (comp[j] === -1 && m.walkable(j)) { comp[j] = id; st.push(j); }
      if (m.tiles[c] === Tile.Stair) {
        for (const j of [z + 1 < m.d ? c + plane : -1, z > 0 ? c - plane : -1])
          if (j >= 0 && comp[j] === -1 && m.tiles[j] === Tile.Stair) { comp[j] = id; st.push(j); }
      }
    }
    id++;
  }
  return comp;
}

/** Comprueba que `pf` (incremental) da exactamente los mismos ids que un cálculo completo nuevo y la misma partición que la referencia. */
function checkEquivalent(m: GameMap, pf: PathFinder): void {
  const fresh = new PathFinder(m);
  const ref = refComponents(m);
  expect(pf.componentCount()).toBe(fresh.componentCount());
  const refToMine = new Map<number, number>();
  const mineToRef = new Map<number, number>();
  for (let i = 0; i < m.size; i++) {
    const a = pf.componentOf(i);
    if (a !== fresh.componentOf(i)) expect(a, `casilla ${i}`).toBe(fresh.componentOf(i));
    const r = ref[i];
    if ((a < 0) !== (r < 0)) expect(a, `caminable ${i}`).toBe(r);
    if (r < 0) continue;
    if (!refToMine.has(r)) refToMine.set(r, a);
    if (!mineToRef.has(a)) mineToRef.set(a, r);
    if (refToMine.get(r) !== a || mineToRef.get(a) !== r) expect(`${i}: ${a}`).toBe(`${i}: ${refToMine.get(r)}`);
  }
  expect(refToMine.size).toBe(pf.componentCount());
}

function validPath(pf: PathFinder, from: number, p: Int32Array, to: number): boolean {
  let c = from;
  for (const s of p) {
    if (!pf.neighbors(c).includes(s)) return false;
    c = s;
  }
  return c === to;
}

/** Largo de referencia por BFS (lenta). */
function refDist(pf: PathFinder, a: number, b: number): number {
  if (a === b) return 0;
  const dist = new Map<number, number>([[a, 0]]);
  const q = [a];
  for (let i = 0; i < q.length; i++) {
    for (const n of pf.neighbors(q[i])) {
      if (dist.has(n)) continue;
      dist.set(n, dist.get(q[i])! + 1);
      if (n === b) return dist.get(n)!;
      q.push(n);
    }
  }
  return -1;
}

describe("conectividad incremental por bloques", () => {
  it("equivale al cálculo completo tras muchas ediciones aleatorias (con escaleras)", () => {
    const r = rng(2024);
    // Tamaños que no son múltiplos de 16, para probar bloques incompletos en los bordes.
    for (const [w, h, d] of [[37, 29, 4], [48, 32, 3], [16, 16, 5], [5, 70, 2]]) {
      const m = randomMap(r, w, h, d);
      const pf = new PathFinder(m);
      checkEquivalent(m, pf);
      for (let round = 0; round < 40; round++) {
        // Lotes de 1 a ~20 ediciones entre consultas.
        const edits = 1 + Math.floor(r() * r() * 20);
        for (let e = 0; e < edits; e++) {
          const i = Math.floor(r() * m.size);
          m.setTile(i, TYPES[Math.floor(r() * TYPES.length)]);
          // A veces columnas de escaleras, para conectar niveles.
          if (r() < 0.2 && m.zOf(i) + 1 < d) {
            m.setTile(i, Tile.Stair);
            m.setTile(i + w * h, Tile.Stair);
          }
        }
        checkEquivalent(m, pf);
      }
      expect(pf.stats.updates).toBeGreaterThan(pf.stats.recomputes);
    }
  });

  it("reachable y path coinciden con BFS tras las ediciones", () => {
    const r = rng(77);
    const m = randomMap(r, 40, 34, 3, 0.3, 0.1);
    const pf = new PathFinder(m);
    for (let round = 0; round < 30; round++) {
      for (let e = 0; e < 5; e++) m.setTile(Math.floor(r() * m.size), TYPES[Math.floor(r() * 3)]);
      for (let k = 0; k < 15; k++) {
        const a = Math.floor(r() * m.size), b = Math.floor(r() * m.size);
        if (!m.walkable(a) || !m.walkable(b)) continue;
        const ref = refDist(pf, a, b);
        expect(pf.reachable(a, b)).toBe(ref >= 0);
        const p = pf.path(a, b);
        if (ref < 0) expect(p).toBeNull();
        else {
          expect(validPath(pf, a, p!, b)).toBe(true);
          expect(p!.length).toBeGreaterThanOrEqual(ref);
          // Con el A* exacto (dentro de su presupuesto) el largo es óptimo.
          if (pf.stats.lastExpanded <= PATH_EXACT_NODES) expect(p!.length).toBe(ref);
        }
      }
    }
  });

  it("recalcula todo si el registro se desborda o la versión cambia por otra vía", () => {
    const r = rng(5);
    const m = randomMap(r, 64, 64, 2);
    const pf = new PathFinder(m);
    pf.componentCount();
    for (let e = 0; e < CHANGE_LOG_SIZE + 10; e++) m.setTile(Math.floor(r() * m.size), TYPES[Math.floor(r() * 3)]);
    checkEquivalent(m, pf);
    expect(pf.stats.recomputes).toBe(2);
    // Escritura directa con version++ manual (como al cargar una partida).
    for (let e = 0; e < 50; e++) m.tiles[Math.floor(r() * m.size)] = TYPES[Math.floor(r() * 3)];
    m.version++;
    checkEquivalent(m, pf);
    expect(pf.stats.recomputes).toBe(3);
    // Mezcla: setTile y version++ manual entre dos consultas.
    m.tiles[5] = Tile.Open;
    m.setTile(6, Tile.Rock);
    m.version++;
    checkEquivalent(m, pf);
    expect(pf.stats.recomputes).toBe(4);
    // invalidate() también fuerza el cálculo completo.
    pf.invalidate();
    checkEquivalent(m, pf);
    expect(pf.stats.recomputes).toBe(5);
  });

  it("una excavación recalcula un solo bloque", () => {
    const m = new GameMap(128, 128, 4);
    m.tiles.fill(Tile.Rock);
    for (let x = 0; x < 128; x++) m.tiles[m.idx(x, 10, 1)] = Tile.Open;
    const pf = new PathFinder(m);
    const a = m.idx(0, 10, 1), b = m.idx(127, 10, 1);
    expect(pf.reachable(a, b)).toBe(true);
    m.setTile(m.idx(70, 10, 1), Tile.Rock); // corta el túnel
    expect(pf.reachable(a, b)).toBe(false);
    expect(pf.stats.chunksRebuilt).toBe(1);
    m.setTile(m.idx(70, 10, 1), Tile.Open);
    m.setTile(m.idx(70, 11, 1), Tile.Stair);
    m.setTile(m.idx(70, 11, 2), Tile.Stair); // baja al nivel 2 (bloque de abajo)
    m.setTile(m.idx(71, 11, 2), Tile.Open);
    expect(pf.reachable(a, m.idx(71, 11, 2))).toBe(true);
    expect(pf.reachable(b, m.idx(71, 11, 0))).toBe(false);
    expect(pf.stats.chunksRebuilt).toBe(3);
    expect(pf.stats.recomputes).toBe(1);
  });

  it("los caminos largos usan el corredor de regiones y siguen siendo válidos", () => {
    // Laberinto de serpentina: el A* exacto se queda sin presupuesto.
    const W = 96, H = 96;
    const m = new GameMap(W, H, 2);
    m.tiles.fill(Tile.Rock);
    for (let y = 1; y < H - 1; y += 2) for (let x = 1; x < W - 1; x++) m.tiles[m.idx(x, y, 0)] = Tile.Open;
    for (let y = 2; y < H - 1; y += 2) m.tiles[m.idx(y % 4 === 2 ? W - 2 : 1, y, 0)] = Tile.Open;
    // Atajo por el nivel de abajo.
    m.tiles[m.idx(1, 1, 0)] = Tile.Stair;
    m.tiles[m.idx(1, 1, 1)] = Tile.Stair;
    for (let x = 1; x < 50; x++) m.tiles[m.idx(x, 1, 1)] = x === 1 ? Tile.Stair : Tile.Open;
    const pf = new PathFinder(m);
    const a = m.idx(1, 1, 0), b = m.idx(W - 2, H - 3, 0);
    const p = pf.path(a, b)!;
    expect(p).not.toBeNull();
    expect(validPath(pf, a, p, b)).toBe(true);
    expect(pf.stats.hierarchical).toBe(1);
    const ref = refDist(pf, a, b);
    expect(p.length).toBeGreaterThanOrEqual(ref);
    expect(p.length).toBeLessThanOrEqual(ref * 1.25);
    // Origen sólido también funciona por el corredor.
    m.setTile(a + 2, Tile.Rock);
    const q = pf.path(a + 2, b)!;
    expect(validPath(pf, a + 2, q, b)).toBe(true);
    // Con maxNodes chico se respeta el límite (sin corredor).
    expect(pf.path(a, b, 100)).toBeNull();
  });

  it("es determinista: mismas ediciones dan mismos ids y mismos caminos, incremental o completo", () => {
    const run = (incremental: boolean) => {
      const r = rng(31337);
      const m = randomMap(r, 50, 45, 3, 0.3, 0.1);
      const pf = new PathFinder(m);
      const out: number[] = [];
      for (let round = 0; round < 25; round++) {
        for (let e = 0; e < 6; e++) m.setTile(Math.floor(r() * m.size), TYPES[Math.floor(r() * 3)]);
        if (!incremental) pf.invalidate();
        out.push(pf.componentCount());
        for (let k = 0; k < 10; k++) {
          const a = Math.floor(r() * m.size), b = Math.floor(r() * m.size);
          out.push(pf.componentOf(a), pf.componentOf(b));
          const p = pf.path(a, b);
          out.push(p ? p.length : -1);
          if (p) for (const s of p) out.push(s);
        }
      }
      return out;
    };
    const a = run(true), b = run(true), c = run(false);
    expect(b).toEqual(a);
    expect(c).toEqual(a);
  });
});

describe("conectividad incremental: rendimiento", () => {
  it("excavar una casilla en 128x128x10 cuesta mucho menos que el recálculo completo", () => {
    const r = rng(42);
    const m = new GameMap(128, 128, 10);
    for (let i = 0; i < m.size; i++) m.tiles[i] = r() < 0.55 ? Tile.Rock : Tile.Open;
    for (let z = 0; z < 10; z++) for (const [x, y] of [[10, 20], [100, 60], [64, 116]]) m.tiles[m.idx(x, y, z)] = Tile.Stair;
    const pf = new PathFinder(m);
    const full = (): number => {
      const t = performance.now();
      for (let k = 0; k < 10; k++) { pf.invalidate(); pf.componentCount(); }
      return (performance.now() - t) / 10;
    };
    full();
    const fullMs = full();
    const solids: number[] = [];
    for (let i = 0; i < m.size; i++) if (!m.walkable(i)) solids.push(i);
    const t = performance.now();
    const N = 500;
    for (let k = 0; k < N; k++) {
      const i = solids[Math.floor(r() * solids.length)];
      m.setTile(i, m.walkable(i) ? Tile.Rock : Tile.Open);
      pf.componentCount();
    }
    const incMs = (performance.now() - t) / N;
    console.log(`[conectividad] 128x128x10: recálculo completo ${fullMs.toFixed(3)} ms; una excavación ${incMs.toFixed(4)} ms (${(fullMs / incMs).toFixed(0)}x)`);
    expect(incMs).toBeLessThan(fullMs);
  });
});
