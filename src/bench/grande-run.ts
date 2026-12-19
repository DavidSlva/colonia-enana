/**
 * Medición de «Mapas grandes (fase 6c)»: arma la colonia de la meta (500 N0 + 10 000 N1, todos los sistemas) en un
 * mapa de w × h × d y mide memoria, generación, ms por tick, los barridos del mapa y el guardado. La usan el worker
 * de bench.html (grande-worker.ts) y la versión de Node (grande-node.ts: `npx vite-node src/bench/grande-node.ts`).
 *
 * Antes de generar se estima la memoria (bytes por casilla × casillas) y se corta si pasa el tope que manda la
 * página; además se prueba pedir ese tamaño de una vez (si el navegador lo niega, no se genera).
 */
import { Sim } from "../core/sim";
import { Mark, Tile } from "../core/map";
import { Tier } from "../core/agents";
import { TICKS_PER_DAY } from "../core/calendar";
import { registerSystems, systemsState } from "../core/systems";
import { aguaOf } from "../core/systems/agua";
import { huertosOf } from "../core/systems/huertos";
import { ColonyMetrics } from "../core/events/metrics";
import { saveSim, loadSim } from "../core/save";
import { saveParts, partKey } from "../core/partes";
import { stats, type BigCase, type BigMapResult, type FromBigWorker, type SystemCost } from "./types";

export type Post = (m: FromBigWorker) => void;

const N0 = 500;
const N1 = 10_000;
const WARM_DAYS = 1;
const DAYS = 1;
/** Tope de tiempo real para los ticks de un tamaño (calentar + medir). */
const TICK_BUDGET_MS = 75_000;
const MB = 1024 * 1024;

export interface BigStart {
  type: "start";
  c: BigCase;
  /** Bytes por casilla para estimar (los del caso de referencia si ya se midió). */
  bytesPerCell: number;
  capMB: number;
}

/** Sistema tal como lo guarda Sim (campo privado; aquí solo se envuelve su función para medirla). */
interface SimSystem {
  name: string;
  run(sim: Sim): void;
}

// ---------------------------------------------------------------- memoria

const TYPED = ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float32Array", "Float64Array"] as const;

/**
 * Cuenta los bytes de todos los arreglos tipados que se crean mientras corre `fn` (envuelve sus constructores
 * globales con un Proxy y los devuelve a su lugar al terminar). Los objetos creados son los de siempre.
 */
function countAllocs<T>(fn: () => T): { value: T; bytes: number } {
  const g = globalThis as unknown as Record<string, unknown>;
  const saved = TYPED.map((k) => g[k]);
  let bytes = 0;
  TYPED.forEach((k, i) => {
    const C = saved[i] as new (...a: unknown[]) => ArrayBufferView;
    g[k] = new Proxy(C, {
      construct(t, args) {
        const a = Reflect.construct(t, args) as ArrayBufferView;
        bytes += a.byteLength;
        return a;
      },
    });
  });
  try {
    return { value: fn(), bytes };
  } finally {
    TYPED.forEach((k, i) => (g[k] = saved[i]));
  }
}

/** Bytes de los arreglos tipados que cuelgan de `root` (campos, listas y mapas, hasta `depth` niveles; sin repetir). */
function typedBytes(root: unknown, seen: Set<ArrayBufferLike>, depth = 3): number {
  if (root === null || typeof root !== "object") return 0;
  if (ArrayBuffer.isView(root)) {
    if (seen.has(root.buffer)) return 0;
    seen.add(root.buffer);
    return root.buffer.byteLength;
  }
  if (depth <= 0 || root instanceof Sim) return 0;
  let s = 0;
  const vals = root instanceof Map ? [...root.values()] : Array.isArray(root) ? root : Object.values(root);
  for (const v of vals) s += typedBytes(v, seen, depth - 1);
  return s;
}

function heapMB(): number | undefined {
  const pm = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  return pm ? pm.usedJSHeapSize / MB : undefined;
}

/** El mejor de 3 (ms). */
function best3(fn: () => void): number {
  let b = Infinity;
  for (let k = 0; k < 3; k++) {
    const a = performance.now();
    fn();
    b = Math.min(b, performance.now() - a);
  }
  return b;
}

// ---------------------------------------------------------------- la colonia

/**
 * La misma colonia de bench.html (worker.ts) en un mapa más grande: el trabajo (excavación, escaleras, hogueras,
 * caza) se queda en los 128 × 128 del centro, para que lo que cambie sea el mapa y no la cantidad de trabajo.
 */
function buildColony(c: BigCase, r: BigMapResult): { sim: Sim; pf: ReturnType<typeof registerSystems> } {
  let t = performance.now();
  const sim = new Sim({ w: c.w, h: c.h, d: c.d, seed: 1, colonists: N0 });
  r.genMs = performance.now() - t;
  t = performance.now();
  const cx = c.w >> 1, cy = c.h >> 1;
  const free = sim.freeSpotsNear(cx, cy, 0, 4000);
  for (let k = 0; k < N1; k++) sim.spawn(free[(k * 7) % free.length], Tier.Simple);
  r.n1Ms = performance.now() - t;
  t = performance.now();
  const pf = registerSystems(sim);
  r.registerMs = performance.now() - t;
  sim.stock.food = 10 * (N0 + N1) + 10_000;
  sim.stock.stone = 1000;
  sim.designate(cx - 64, cy - 64, cx + 63, cy + 63, 0, Mark.Dig);
  for (const [sx, sy] of [[cx + 6, cy], [cx - 6, cy], [cx, cy + 6], [cx, cy - 6]])
    for (let z = 0; z <= 2; z++) sim.designate(sx, sy, sx, sy, z, Mark.Stair);
  sim.designate(cx - 24, cy - 24, cx + 24, cy + 24, 1, Mark.Dig);
  for (let h = 0; h < 8; h++) sim.apply({ type: "hearth", x: cx - 20 + h * 5, y: cy + 20, z: 0 });
  sim.apply({ type: "hunt_species", species: 0, level: 2 });
  return { sim, pf };
}

export function run(msg: BigStart, post: Post = () => {}): BigMapResult {
  const c = msg.c;
  const t0 = performance.now();
  const cells = c.w * c.h * c.d;
  const r: BigMapResult = {
    label: c.label, w: c.w, h: c.h, d: c.d, cells,
    estMB: (cells * msg.bytesPerCell) / MB, capMB: msg.capMB,
    genMs: 0, n1Ms: 0, registerMs: 0,
    mem: { mapMB: 0, pathMB: 0, sistemasMB: 0, aguaMB: 0, setupAllocMB: 0 },
    bytesPerCell: 0, over8: 0, days: 0, systems: [],
    sweeps: { huertos: 0, metricas: 0, agua: 0, metricas1: 0, agua1: 0 },
    snapshotKB: (4 * c.w * c.h) / 1024, wallS: 0,
  };
  const done = () => ((r.wallS = (performance.now() - t0) / 1000), r);

  // 1. ¿Cabe? Por la estimación, y pidiendo ese tamaño de una vez antes de generar.
  if (r.estMB > r.capMB) {
    r.skipped = `no cabe: se estiman ${r.estMB.toFixed(0)} MB y el tope de este teléfono es ${r.capMB.toFixed(0)} MB`;
    return done();
  }
  try {
    const probe = new ArrayBuffer(Math.ceil(r.estMB * MB));
    if (probe.byteLength === 0) throw new Error("0 bytes");
  } catch (e) {
    r.skipped = `no cabe: el navegador no dio ${r.estMB.toFixed(0)} MB de una vez (${e instanceof Error ? e.message : String(e)})`;
    return done();
  }

  try {
    post({ type: "progress", frac: 0.02, label: `${c.label}: generando` });
    const { value, bytes } = countAllocs(() => buildColony(c, r));
    const { sim, pf } = value;
    const st = systemsState(sim)!;
    const aq = aguaOf(sim);
    const seen = new Set<ArrayBufferLike>();
    typedBytes(sim.agents, seen); // los colonos no son por casilla: que no se cuenten en los sistemas
    r.mem.mapMB = typedBytes(sim.map, seen) / MB;
    r.mem.pathMB = typedBytes(pf, seen) / MB;
    r.mem.sistemasMB = typedBytes(st, seen) / MB;
    r.mem.aguaMB = aq ? typedBytes(aq, seen) / MB : 0;
    r.mem.setupAllocMB = bytes / MB;
    r.bytesPerCell = ((r.mem.mapMB + r.mem.pathMB + r.mem.sistemasMB + r.mem.aguaMB) * MB) / cells;

    // 2. Ticks: un día para calentar y uno medido, con el tiempo de cada sistema.
    const warm = WARM_DAYS * TICKS_PER_DAY;
    const ticks = DAYS * TICKS_PER_DAY;
    const all = warm + ticks;
    const m0 = performance.now();
    for (let i = 0; i < warm; i++) {
      sim.step();
      if (i % 100 === 99) post({ type: "progress", frac: 0.1 + (0.6 * i) / all, label: `${c.label}: calentando` });
      if (performance.now() - m0 > TICK_BUDGET_MS / 3) break;
    }
    const list = (sim as unknown as { systems: SimSystem[] }).systems;
    const total = new Float64Array(list.length);
    const worst = new Float64Array(list.length);
    let tickTop = -1, tickTopMs = 0;
    list.forEach((s, i) => {
      const fn = s.run;
      s.run = (x: Sim) => {
        const a = performance.now();
        fn(x);
        const d = performance.now() - a;
        total[i] += d;
        if (d > worst[i]) worst[i] = d;
        if (d > tickTopMs) { tickTopMs = d; tickTop = i; }
      };
    });
    const samples = new Float64Array(ticks);
    let n = 0, worstTickMs = 0;
    for (; n < ticks; n++) {
      tickTop = -1; tickTopMs = 0;
      const a = performance.now();
      sim.step();
      const d = performance.now() - a;
      samples[n] = d;
      if (d > 8) r.over8++;
      if (d > worstTickMs && tickTop >= 0) { worstTickMs = d; r.worstTick = { system: list[tickTop].name, ms: tickTopMs }; }
      if (n % 100 === 99) post({ type: "progress", frac: 0.1 + (0.6 * (warm + n)) / all, label: `${c.label}: midiendo ticks` });
      if (performance.now() - m0 > TICK_BUDGET_MS) { n++; break; }
    }
    r.stats = stats(samples, n);
    r.days = n / TICKS_PER_DAY;
    const costs: SystemCost[] = list.map((s, i) => ({ name: s.name, usPerTick: (total[i] / Math.max(1, n)) * 1000, worstMs: worst[i] }));
    r.systems = costs.sort((a, b) => b.usPerTick - a.usPerTick);

    // 3. Barridos del mapa: el recorrido entero (lo que costaba cada vez antes de la fase 6c; hoy solo al empezar o si
    // se desborda un registro) y lo que cuesta de verdad un cambio de una casilla con los barridos por bloque.
    post({ type: "progress", frac: 0.75, label: `${c.label}: barridos del mapa` });
    // CIE6-05: el recuento de huertos sale de los bancales: lo que cuesta rearmarlos enteros.
    r.sweeps.huertos = best3(() => (huertosOf(sim) as unknown as { rebuild(): void } | undefined)?.rebuild());
    const m = sim.map;
    const cx = c.w >> 1, cy = c.h >> 1;
    // Las métricas del director, en una ColonyMetrics aparte.
    const met = new ColonyMetrics(sim, { maxDepth: 0, natural: 0 } as never, null) as unknown as { scanEverything(): void; scanMap(): void };
    r.sweeps.metricas = best3(() => met.scanEverything());
    // Una casilla del nivel 1 que se excava y se vuelve a llenar (sube la versión del mapa: recorre su nivel).
    const dig = m.idx(cx + 30, cy + 30, 1);
    const t0 = m.tiles[dig];
    let flip = 0;
    r.sweeps.metricas1 = best3(() => {
      m.setTile(dig, flip++ % 2 === 0 ? Tile.Open : Tile.Rock);
      met.scanMap();
    });
    m.setTile(dig, t0);
    // El índice de cuencas (agua.ts): entero, y lo que cuesta una casilla que se vuelve agua junto al centro.
    if (aq) {
      const a = aq as unknown as { rebuild(): void; ensure(): void };
      r.sweeps.agua = best3(() => a.rebuild());
      a.ensure();
      const wet = m.idx(cx + 31, cy - 31, 2);
      const w0 = m.tiles[wet];
      let f2 = 0;
      r.sweeps.agua1 = best3(() => {
        m.setTile(wet, f2++ % 2 === 0 ? Tile.Water : w0);
        a.ensure();
      });
      m.setTile(wet, w0);
      a.ensure();
    }
    r.pathInfo = pf.memoryInfo();
    // Los caminos al final (el depósito de búsqueda crece con lo que se recorrió).
    const seenEnd = new Set<ArrayBufferLike>();
    typedBytes(sim.map, seenEnd);
    r.mem.pathEndMB = typedBytes(pf, seenEnd) / MB;

    // 4. Guardar (dos veces: la primera rehace el mapa de materiales de referencia).
    post({ type: "progress", frac: 0.85, label: `${c.label}: guardando` });
    let a = performance.now();
    saveSim(sim);
    const firstMs = performance.now() - a;
    a = performance.now();
    const buf = saveSim(sim);
    r.save = { firstMs, ms: performance.now() - a, bytes: buf.byteLength };
    // Fase 6c-3 (guardado v6 por partes): lo que pesa el mapa (solo los bloques tocados), cargar, y lo que escribiría
    // el autoguardado del teléfono tras 300 ticks más (solo las partes que cambiaron: client/storage.ts).
    const sp = saveParts(buf);
    if (sp) {
      r.save.mapBytes = sp.parts.filter((p) => p.name.startsWith("m:")).reduce((x, p) => x + p.bytes.length, 0);
      a = performance.now();
      loadSim(buf);
      r.save.loadMs = performance.now() - a;
      post({ type: "progress", frac: 0.9, label: `${c.label}: autoguardado` });
      for (let i = 0; i < 300; i++) sim.step();
      const old = new Set(sp.parts.map((p) => partKey(p.bytes)));
      const again = saveParts(saveSim(sim))!;
      r.save.autoBytes = again.head.length + again.parts.filter((p) => !old.has(partKey(p.bytes))).reduce((x, p) => x + p.bytes.length, 0);
    }
    r.mem.heapMB = heapMB();
  } catch (e) {
    r.error = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  }
  return done();
}

