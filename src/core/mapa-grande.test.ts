/**
 * Fase 6c, tramo 1 (motor): caminos por páginas (PERF-MAPA-04) y barridos por bloque (PERF-MAPA-02). Cada pieza nueva
 * debe dar exactamente lo mismo que el recorrido casilla por casilla que reemplaza, y la memoria de los caminos debe
 * crecer con lo caminable, no con el mapa.
 */
import { describe, it, expect } from "vitest";
import { GameMap, Mark, Tile, TILE_PAGE_SHIFT } from "./map";
import { rng } from "./rng";
import { PathFinder } from "./path";
import { PagedI32 } from "./path/paged";
import { Sim } from "./sim";
import { registerSystems, systemsState } from "./systems";
import { scanMarks } from "./testing/scanmarks";
import { scanMarkPages } from "./systems/marcas";
import { aguaOf } from "./systems/agua";
import { ColonyMetrics } from "./events/metrics";

// node:fs sin tipos de Node (como auditoria4.test.ts).
const nodeFs = "node:fs";
const fs = (await import(/* @vite-ignore */ nodeFs)) as {
  readdirSync(p: URL): string[];
  readFileSync(p: URL, enc: "utf8"): string;
  statSync(p: URL): { isDirectory(): boolean };
};

/** Bytes de los arreglos tipados que cuelgan de `root` (hasta `depth` niveles). */
function typedBytes(root: unknown, depth = 3, seen = new Set<ArrayBufferLike>()): number {
  if (root === null || typeof root !== "object") return 0;
  if (ArrayBuffer.isView(root)) {
    if (seen.has(root.buffer)) return 0;
    seen.add(root.buffer);
    return root.buffer.byteLength;
  }
  if (depth <= 0 || root instanceof GameMap) return 0;
  let s = 0;
  for (const v of Array.isArray(root) ? root : Object.values(root)) s += typedBytes(v, depth - 1, seen);
  return s;
}

/** Distancia por BFS simple (referencia). */
function bfsDist(pf: PathFinder, a: number, b: number): number {
  if (a === b) return 0;
  const dist = new Map<number, number>([[a, 0]]);
  const q = [a];
  for (let i = 0; i < q.length; i++)
    for (const n of pf.neighbors(q[i])) {
      if (dist.has(n)) continue;
      dist.set(n, dist.get(q[i])! + 1);
      if (n === b) return dist.get(n)!;
      q.push(n);
    }
  return -1;
}

describe("caminos por páginas (PERF-MAPA-04)", () => {
  it("PagedI32: solo ocupa las páginas escritas con algo distinto del fondo", () => {
    const p = new PagedI32(1 << 20, -1);
    expect(p.get(12345)).toBe(-1);
    p.set(12345, -1); // el fondo no pide página
    expect(p.pages()).toBe(0);
    p.set(12345, 7);
    p.set(12346, 8);
    p.set(999_999, 9);
    expect(p.pages()).toBe(2);
    expect([p.get(12345), p.get(12346), p.get(999_999), p.get(0)]).toEqual([7, 8, 9, -1]);
    for (let i = 0; i < 1 << 20; i += 4096) p.set(i, i); // muchas páginas: el depósito crece sin perder lo escrito
    expect(p.get(12345)).toBe(7);
    expect(p.get(4096 * 100)).toBe(4096 * 100);
    p.reset();
    expect(p.pages()).toBe(0);
    expect(p.get(12345)).toBe(-1);
  });

  it("384 × 384 × 56 casi todo roca: los caminos pesan unos pocos MB, no cientos", () => {
    const m = new GameMap(384, 384, 56);
    m.tiles.fill(Tile.Rock);
    m.tiles.fill(Tile.Open, 0, 384 * 384); // la superficie
    // Una galería en el nivel 9 con escaleras desde la superficie.
    for (let x = 100; x < 300; x++) m.tiles[m.idx(x, 192, 9)] = Tile.Open;
    for (let z = 0; z <= 9; z++) m.tiles[m.idx(100, 192, z)] = Tile.Stair;
    m.version++;
    const pf = new PathFinder(m);
    const a = m.idx(5, 5, 0), b = m.idx(299, 192, 9);
    expect(pf.reachable(a, b)).toBe(true);
    const p = pf.path(a, b)!;
    expect(p).not.toBeNull();
    expect(p[p.length - 1]).toBe(b);
    const mb = typedBytes(pf) / (1024 * 1024);
    // Antes: 381 MB (46 B por casilla). Ahora: tablas por bloque y página, la superficie y lo que se buscó.
    expect(mb).toBeLessThan(12);
    const info = pf.memoryInfo();
    expect(info.regionPages).toBeLessThan(700); // 576 de la superficie y unas pocas de la galería y la escalera
    // Un nivel de roca maciza sin tocar no tiene páginas: cavar ahí pide solo las suyas.
    m.setTile(m.idx(200, 200, 30), Tile.Open);
    expect(pf.reachable(a, m.idx(200, 200, 30))).toBe(false);
    expect(pf.memoryInfo().regionPages).toBe(info.regionPages + 1);
  });

  it("búsquedas que no caben en el depósito inicial dan lo mismo que un BFS (el depósito crece y se repite)", () => {
    const r = rng(99);
    const m = new GameMap(160, 150, 3);
    for (let i = 0; i < m.size; i++) {
      const v = r();
      m.tiles[i] = v < 0.25 ? Tile.Rock : v < 0.3 ? Tile.Stair : Tile.Open;
    }
    m.version++;
    const pf = new PathFinder(m);
    const before = pf.memoryInfo().searchTiles;
    for (let k = 0; k < 25; k++) {
      const a = Math.floor(r() * m.size), b = Math.floor(r() * m.size);
      if (!m.walkable(a) || !m.walkable(b)) continue;
      const ref = bfsDist(pf, a, b);
      const p = pf.path(a, b, 1 << 20);
      if (ref < 0) expect(p).toBeNull();
      else expect(p!.length).toBeGreaterThanOrEqual(ref);
      if (ref >= 0 && pf.stats.hierarchical === 0) expect(p!.length).toBe(ref);
      const n = pf.nearest(a, (i) => i === b, 1 << 22);
      if (ref < 0) expect(n).toBeNull();
      else expect(n!.length).toBe(ref);
    }
    expect(pf.memoryInfo().searchTiles).toBeGreaterThan(before);
  });
});

/** Casillas con trabajo (en orden de id) de un estado de sistemas. */
function jobsOf(sim: Sim): number[] {
  const j = systemsState(sim)!.jobs;
  const out: number[] = [];
  for (let id = 0; id < j.high; id++) out.push(j.target[id], j.kind[id]);
  return out;
}

describe("barrido de marcas por páginas (PERF-MAPA-02)", () => {
  it("crea los mismos trabajos, en el mismo tick y orden, que el barrido de jobs.ts", () => {
    const mk = () => {
      const sim = new Sim({ w: 70, h: 50, d: 3, seed: 5, colonists: 0 });
      registerSystems(sim, { events: false });
      return sim;
    };
    const a = mk(), b = mk();
    const r = rng(17);
    for (let t = 0; t < 300; t++) {
      if (t % 7 === 0) {
        const x = Math.floor(r() * 66), y = Math.floor(r() * 46), z = Math.floor(r() * 3);
        const mark = r() < 0.2 ? Mark.None : r() < 0.7 ? Mark.Dig : Mark.Stair;
        for (const s of [a, b]) s.designate(x, y, x + 3, y + 2, z, mark);
      }
      scanMarks(a, systemsState(a)!, 10);
      scanMarkPages(b, systemsState(b)!, 10);
      expect(jobsOf(b)).toEqual(jobsOf(a));
      expect(b.map.marks).toEqual(a.map.marks);
    }
    // Las páginas sin marcas quedaron sin pista.
    const hint = b.map.markHint;
    for (let p = 0; p < hint.length; p++) {
      let any = false;
      for (let i = p << TILE_PAGE_SHIFT; i < Math.min(b.map.size, (p + 1) << TILE_PAGE_SHIFT); i++) if (b.map.marks[i]) any = true;
      if (any) expect(hint[p], `página ${p}`).toBe(1);
    }
    expect([...hint].some((h) => h === 0)).toBe(true);
    // AUD6A-15: tras una vuelta entera, también las páginas partidas entre dos fracciones (70 × 50 × 3 no es múltiplo
    // de 256 por fracción) quedan sin pista si no tienen marcas.
    for (let k = 0; k < 10; k++) scanMarkPages(b, systemsState(b)!, 10);
    for (let p = 0; p < hint.length; p++) {
      let any = false;
      for (let i = p << TILE_PAGE_SHIFT; i < Math.min(b.map.size, (p + 1) << TILE_PAGE_SHIFT); i++) if (b.map.marks[i]) any = true;
      expect(hint[p], `página ${p}`).toBe(any ? 1 : 0);
    }
  });

  it("nadie pone una marca escribiendo map.marks directamente (debe usar setMark)", () => {
    const bad: string[] = [];
    const walk = (dir: URL) => {
      for (const f of fs.readdirSync(dir)) {
        const p = new URL(f, dir);
        if (fs.statSync(p).isDirectory()) walk(new URL(f + "/", dir));
        else if (p.pathname.endsWith(".ts") && !p.pathname.endsWith(".test.ts") && !p.pathname.endsWith("/core/map.ts")) {
          fs.readFileSync(p, "utf8")
            .split("\n")
            .forEach((line: string, k: number) => {
              // Una asignación a marks[...] que no sea Mark.None ni 0.
              const m = /\bmarks\[[^\]]+\]\s*=(?!=)\s*([^;]+)/.exec(line);
              if (m && !/^(Mark\.None|0)\b/.test(m[1].trim())) bad.push(`${p.pathname}:${k + 1}: ${line.trim()}`);
            });
        }
      }
    };
    walk(new URL("./", import.meta.url));
    expect(bad).toEqual([]);
  });
});

describe("índice de cuencas por partes (PERF-MAPA-02)", () => {
  it("rehacer solo las cuencas tocadas da el mismo índice que el recorrido entero", () => {
    const r = rng(31);
    const sim = new Sim({ w: 60, h: 60, d: 4, seed: 8, colonists: 0 });
    registerSystems(sim, { events: false });
    const m = sim.map;
    const aq = aguaOf(sim)!;
    // Charcas y bolsas al azar.
    for (let k = 0; k < 400; k++) m.setTile(Math.floor(r() * m.size), Tile.Water);
    aq.ensure();
    type Priv = { members: Int32Array; memStart: Int32Array; rim: Int32Array; rimStart: Int32Array; rebuild(): void };
    const snap = () => {
      const p = aq as unknown as Priv;
      return { bo: Uint16Array.from(aq.basinOf), rep: [...aq.rep], tiles: [...aq.tiles], kind: [...aq.kind], mem: [...p.members], ms: [...p.memStart], rim: [...p.rim], rs: [...p.rimStart], posts: [...aq.posts] };
    };
    const partial0 = aq.rebuilds.partial;
    for (let round = 0; round < 60; round++) {
      const edits = 1 + Math.floor(r() * 6);
      for (let e = 0; e < edits; e++) {
        // Junto a agua (une o parte cuencas) o en cualquier lado.
        let i = Math.floor(r() * m.size);
        if (r() < 0.6) {
          const b = Math.floor(r() * aq.n);
          if (aq.n > 0) i = aq.rep[b] + (r() < 0.5 ? 1 : m.w);
          if (i >= m.size) continue;
        }
        m.setTile(i, m.tiles[i] === Tile.Water ? Tile.Rock : Tile.Water);
      }
      aq.ensure();
      const inc = snap();
      (aq as unknown as Priv).rebuild();
      const full = snap();
      expect(inc).toEqual(full);
    }
    expect(aq.rebuilds.partial - partial0).toBeGreaterThan(50);
  });
});

describe("métricas por bloque (PERF-MAPA-02)", () => {
  it("las cuentas por bloque, al día con el registro de casillas, dan lo mismo que recontar todo", () => {
    const r = rng(4);
    const sim = new Sim({ w: 50, h: 40, d: 4, seed: 2, colonists: 0 });
    const m = sim.map;
    const st = { maxDepth: 0, natural: 0 } as never;
    const live = new ColonyMetrics(sim, st, null) as unknown as { v: Int32Array; bigRoomSeed: number; markDirty(z?: number): void; scanEverything(): void };
    const TYPES = [Tile.Open, Tile.Rock, Tile.Farm, Tile.Stair, Tile.Water, Tile.Hearth, Tile.Soil];
    for (let round = 0; round < 80; round++) {
      const edits = 1 + Math.floor(r() * 40);
      for (let e = 0; e < edits; e++) m.setTile(Math.floor(r() * m.size), TYPES[Math.floor(r() * TYPES.length)]);
      // Todos los niveles al día (con las cuentas por bloque de la instancia viva) frente a una instancia nueva.
      live.markDirty();
      (live as unknown as { scanMap(): void }).scanMap();
      const fresh = new ColonyMetrics(sim, st, null) as unknown as typeof live;
      fresh.scanEverything();
      expect([...live.v]).toEqual([...fresh.v]);
      expect(live.bigRoomSeed).toBe(fresh.bigRoomSeed);
    }
  });
});

describe("huertos por página", () => {
  it("las cuentas de huertos por página siguen a setTile", () => {
    const r = rng(12);
    const m = new GameMap(40, 30, 3);
    for (let i = 0; i < m.size; i++) if (r() < 0.1) m.tiles[i] = Tile.Farm;
    const pg = m.farmPages();
    for (let k = 0; k < 2000; k++) m.setTile(Math.floor(r() * m.size), r() < 0.5 ? Tile.Farm : Tile.Open);
    const ref = new Uint16Array(pg.length);
    for (let i = 0; i < m.size; i++) if (m.tiles[i] === Tile.Farm) ref[i >>> TILE_PAGE_SHIFT]++;
    expect([...m.farmPages()]).toEqual([...ref]);
  });
});
