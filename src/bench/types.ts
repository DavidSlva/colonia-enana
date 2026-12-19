/** Mensajes entre la página de prueba y su Web Worker. */

export interface TickStats {
  /** Ticks realmente medidos (puede ser menos de lo pedido si se agotó el tiempo). */
  ticks: number;
  mean: number;
  p95: number;
  p99: number;
  max: number;
}

/** Costo de un sistema de la simulación durante la medición. */
export interface SystemCost {
  name: string;
  /** Microsegundos por tick, promediados sobre todos los ticks medidos. */
  usPerTick: number;
  /** Su peor ejecución, en ms. */
  worstMs: number;
}

/** Un caso medido: la colonia real con todos sus sistemas, días completos a máxima velocidad. */
export interface ColonyResult {
  label: string;
  n0: number;
  n1: number;
  /** ¿Es la fila de la meta oficial (500 N0 + 10 000 N1)? */
  meta: boolean;
  /** Crear la colonia (colonos, mapa) e instalar los sistemas, en ms. */
  setupMs: number;
  /** Días de juego medidos (sin contar el calentamiento). */
  days: number;
  stats?: TickStats;
  /** Ticks de más de 8 ms (los que se notarían como un tirón a velocidad máxima). */
  over8: number;
  /** Sistemas ordenados de más caro a más barato (µs por tick). */
  systems: SystemCost[];
  /** El sistema que más tiempo se llevó en el peor tick, y cuánto. */
  worstTick?: { system: string; ms: number };
  /** Colonos vivos al final y trabajo de la cuadrilla N1 (trabajos terminados). */
  alive: number;
  crewJobs: number;
  /** Duración real del caso, en s. */
  wallS: number;
  error?: string;
}

export type FromWorker =
  | { type: "progress"; done: number; total: number; label: string }
  | { type: "result"; result: ColonyResult }
  | { type: "done" }
  | { type: "error"; message: string };

export function stats(samples: ArrayLike<number>, n = samples.length): TickStats {
  if (n === 0) return { ticks: 0, mean: 0, p95: 0, p99: 0, max: 0 };
  const s = Float64Array.from({ length: n }, (_, i) => samples[i]).sort();
  let sum = 0;
  for (let i = 0; i < n; i++) sum += s[i];
  const q = (p: number) => s[Math.min(n - 1, Math.floor(n * p))];
  return { ticks: n, mean: sum / n, p95: q(0.95), p99: q(0.99), max: s[n - 1] };
}

// ---------------------------------------------------------------------------------------------------------------
// Mapas grandes (fase 6c): la colonia de la meta en mapas de 192 × 192 × 24 y 384 × 384 × 56 con el GameMap de hoy.

/** Un tamaño de mapa a medir. */
export interface BigCase {
  label: string;
  w: number;
  h: number;
  d: number;
}

/** Lo que el worker de mapas grandes mide en un tamaño (todo en ms y bytes salvo donde se dice). */
export interface BigMapResult {
  label: string;
  w: number;
  h: number;
  d: number;
  cells: number;
  /** Memoria estimada antes de generar y el tope que se usó para cortar (MB). */
  estMB: number;
  capMB: number;
  /** Si no se generó (no cabe) o reventó, por qué. */
  skipped?: string;
  error?: string;
  /** Generar el mapa con 500 N0, crear 10 000 N1 e instalar los sistemas (incluye construir los caminos). */
  genMs: number;
  n1Ms: number;
  registerMs: number;
  /** Arreglos tipados que quedan vivos, por dueño (MB). */
  mem: {
    mapMB: number;
    pathMB: number;
    /** Caminos al terminar de medir (fase 6c: el depósito de búsqueda crece con lo recorrido). */
    pathEndMB?: number;
    sistemasMB: number;
    aguaMB: number;
    /** Todo lo que se pidió en arreglos tipados al armar (incluye lo temporal de generar y los otros módulos). */
    setupAllocMB: number;
    /** performance.memory.usedJSHeapSize al final, si el navegador lo da (no cuenta los arreglos tipados). */
    heapMB?: number;
  };
  /** Bytes por casilla de map.ts + path/ + estado de sistemas + agua. */
  bytesPerCell: number;
  stats?: TickStats;
  over8: number;
  days: number;
  systems: SystemCost[];
  worstTick?: { system: string; ms: number };
  /**
   * Barridos del mapa forzados después de medir (el mejor de 3), en ms: huertos (las 15 tajadas), métricas y agua
   * enteros (lo que costaba cada vez antes de la fase 6c), y métricas y agua por bloque tras cambiar una casilla
   * (`metricas1`, `agua1`: lo que cuestan hoy en la partida).
   */
  sweeps: { huertos: number; metricas: number; agua: number; metricas1?: number; agua1?: number };
  /** Caminos (fase 6c): páginas de regiones escritas, regiones y casillas del depósito de búsqueda. */
  pathInfo?: { regionPages: number; regions: number; searchTiles: number };
  /** Guardar: la primera vez (rehace el mapa base de materiales), la segunda, y el tamaño del archivo. */
  save?: {
    firstMs: number;
    ms: number;
    bytes: number;
    /** Fase 6c-3: bytes de las partes del mapa (bloques tocados), cargar (ms) y lo escrito por un autoguardado. */
    mapBytes?: number;
    loadMs?: number;
    autoBytes?: number;
  };
  /** Lo que pesa hoy una foto del worker a la pantalla en el nivel mirado (nivel, arriba, abajo y agua: 4 × w × h). */
  snapshotKB: number;
  wallS: number;
}

export type FromBigWorker =
  | { type: "progress"; frac: number; label: string }
  | { type: "result"; result: BigMapResult };
