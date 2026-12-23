/**
 * Vista 3D, tramo 2: las calidades y el selector "si alcanza" (docs/decisiones.md, 2026-12-23: "Propuesta: pasar a
 * 3D" y "Vista 3D en el juego"). Puro: sin three ni DOM, para probarlo solo. Lo usa la pantalla del juego
 * (src/client/vista3d.ts, en el bundle principal) y el motor (src/tres/motor.ts).
 */

/** Lo que elige el jugador en el menú. */
export type Preferencia = "auto" | "alta" | "baja" | "2d";
/** Los modos de la vista 3D. */
export type Modo3D = "alta" | "baja" | "minima";
/** Lo que queda en pantalla. */
export type Modo = Modo3D | "2d";

export interface Ajustes {
  /** Resolución respecto de devicePixelRatio (tope 2). */
  escala: number;
  aa: boolean;
  sombras: boolean;
  /** Lado del mapa de sombra (solo cerca de la cámara). */
  sombraMapa: number;
  /** Radio en casillas alrededor del centro de la vista que echa y recibe sombra. */
  sombraRadio: number;
  luces: number;
  /** Niveles visibles bajo el corte. */
  debajo: number;
  aguaOpaca: boolean;
  detalle: "alto" | "bajo" | "minimo";
}

export const AJUSTES: Record<Modo3D, Ajustes> = {
  alta: { escala: 1, aa: true, sombras: true, sombraMapa: 2048, sombraRadio: 40, luces: 8, debajo: 99, aguaOpaca: false, detalle: "alto" },
  baja: { escala: 0.5, aa: false, sombras: false, sombraMapa: 0, sombraRadio: 0, luces: 2, debajo: 2, aguaOpaca: false, detalle: "bajo" },
  minima: { escala: 0.4, aa: false, sombras: false, sombraMapa: 0, sombraRadio: 0, luces: 0, debajo: 1, aguaOpaca: true, detalle: "minimo" },
};

/** Umbrales del criterio (ms del cuadro p95 y MB de GPU estimados). */
export const P95_BUENO = 33;
export const P95_JUSTO = 50;
export const MB_TOPE = 150;
export const MEMORIA_MIN_GB = 4;
/** Duración de la prueba al abrir y cuándo se vuelve a medir. */
export const PRUEBA_MS = 8000;
export const REPRUEBA_MS = 5 * 60_000;
/**
 * Cuándo vale una medida. Desde 2026-12-23 se mide la vista que el jugador tiene, sin tocar la cámara (decisiones:
 * "La cámara la maneja el jugador"); con la pestaña oculta el navegador no dibuja y la medida queda vacía o
 * cubre poco tiempo: no se decide nada y se vuelve a medir más tarde (antes un p95 vacío valía Infinity y bajaba al
 * 2D). Un equipo lento (pocos cuadros pero seguidos) sí vale: es justo el que hay que bajar.
 */
export const MIN_CUADROS = 5;
/** Parte de la ventana de medida que los cuadros deben cubrir. */
export const MIN_CUBIERTO = 0.5;
/** Cuánto esperar para volver a medir cuando la medida no valió. */
export const REINTENTO_MS = 20_000;

/** true si la medida sirve para decidir: `cuadros` medidos que suman `cubierto` ms de una ventana de `ms`. */
export const medidaValida = (cuadros: number, cubierto: number, ms: number): boolean => cuadros >= MIN_CUADROS && cubierto >= ms * MIN_CUBIERTO;

export interface Medida {
  webgl2: boolean;
  /** Cuadro p95 en ms durante la prueba (Infinity si no se pudo medir). */
  p95: number;
  /** Memoria de GPU estimada (MB). */
  mb: number;
  /** navigator.deviceMemory (GB) o undefined si el navegador no lo da. */
  memoria?: number;
  /** Pérdidas del contexto WebGL en esta sesión. */
  perdidas: number;
}

/** Percentil 95 de una lista de duraciones de cuadro (ms). */
export function p95(ms: readonly number[]): number {
  if (!ms.length) return Infinity;
  const a = [...ms].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(a.length * 0.95))];
}

/** El modo con que se empieza a probar: en PC la alta, con pantalla táctil la baja; sin WebGL2, el 2D. */
export function modoInicial(tactil: boolean, webgl2: boolean): Modo {
  if (!webgl2) return "2d";
  return tactil ? "baja" : "alta";
}

/**
 * Tras medir `probado`: el modo que queda (`modo`) o el que hay que probar ahora (`probar`). Solo baja: la prueba de
 * los 5 minutos usa lo mismo y nunca sube (para no ir y volver).
 *
 * - Sin WebGL2 o con dos pérdidas del contexto: 2D.
 * - Alta (PC): se queda si p95 ≤ 33 ms y la memoria cabe; si no, se prueba la baja.
 * - Baja: se queda si p95 ≤ 33 ms, ≤ 150 MB y deviceMemory ≥ 4 (o sin dato); con p95 ≤ 50 o poca memoria, mínima
 *   sin volver a probar; peor, se prueba la mínima.
 * - Mínima: se queda si p95 ≤ 50 ms; si no, 2D.
 */
export function decidir(probado: Modo3D, m: Medida): { modo: Modo } | { probar: Modo3D } {
  if (!m.webgl2 || m.perdidas >= 2) return { modo: "2d" };
  const poca = m.memoria !== undefined && m.memoria < MEMORIA_MIN_GB;
  if (probado === "alta") return m.p95 <= P95_BUENO && m.mb <= MB_TOPE * 4 && !poca ? { modo: "alta" } : { probar: "baja" };
  if (probado === "baja") {
    if (m.p95 <= P95_BUENO && m.mb <= MB_TOPE && !poca) return { modo: "baja" };
    if (m.p95 <= P95_JUSTO) return { modo: "minima" };
    return { probar: "minima" };
  }
  return m.p95 <= P95_JUSTO ? { modo: "minima" } : { modo: "2d" };
}

/** El modo fijo de una preferencia que no es "auto". */
export function modoDe(p: Exclude<Preferencia, "auto">, webgl2: boolean): Modo {
  if (p === "2d" || !webgl2) return "2d";
  return p;
}

export const PREFERENCIAS: readonly Preferencia[] = ["auto", "alta", "baja", "2d"];
export const NOMBRE_PREFERENCIA: Record<Preferencia, string> = { auto: "Auto", alta: "3D alta", baja: "3D baja", "2d": "2D" };
export const NOMBRE_MODO: Record<Modo, string> = { alta: "3D alta", baja: "3D baja", minima: "3D mínima", "2d": "2D" };
