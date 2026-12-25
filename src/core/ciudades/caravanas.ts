/**
 * Fase 7b, tramo 2: el riesgo del camino (docs/diseno.md, "Varias ciudades", regla 6: "todo viaja como caravana…
 * con el riesgo de las celdas que cruza"). Puro: el módulo tira el azar con el flujo del pueblo y aplica la pérdida.
 *
 * Cada día de marcha la caravana está en una celda de la recta entre las dos ciudades (1 celda ≈ 1 día). El peligro
 * de esa celda (`dangerAt`, 0..100: fieras, cavernas, clima duro y clanes belicosos cerca) da la probabilidad de un
 * percance ese día, y la causa sale de lo que más pesa en la celda: un clan belicoso, las fieras o el frío.
 */
import type { World } from "../world";
import { dangerAt, cellDistance } from "../world/eval";

/** Partes por millón de percance por día y por punto de peligro (peligro 50 → 3 % por día). */
export const RIESGO_PPM_POR_PUNTO = 600;
/** Fracción de la carga que se pierde en un percance sin muertos. */
export const PERDIDA_CARGA = 4;

export type CausaCamino = "clan" | "fieras" | "frio" | "sed" | "rio" | "bestia" | `hueste:${string}`; // "bestia": 8e, territorio de una Grande despierta (C4); "hueste:<clan>": 9d, una hueste del mundo (src/core/campana)

/** Celda donde está la caravana el día `k` (0 = la salida) de un viaje de `dias` días. */
export function celdaDelDia(x0: number, y0: number, x1: number, y1: number, k: number, dias: number): { x: number; y: number } {
  if (dias <= 0) return { x: x1, y: y1 };
  return { x: x0 + Math.round(((x1 - x0) * k) / dias), y: y0 + Math.round(((y1 - y0) * k) / dias) };
}

/** Riesgo del día (ppm) en la celda (x, y), y su causa. `guardia`: la ciudad de salida o llegada tiene encargo frontera. */
export function riesgoCelda(world: World, x: number, y: number, guardia: boolean): { ppm: number; causa: CausaCamino } {
  const d = dangerAt(world, x, y);
  let ppm = d * RIESGO_PPM_POR_PUNTO;
  if (guardia) ppm = Math.trunc(ppm / 2);
  const i = y * world.w + x;
  let causa: CausaCamino = "fieras";
  if (world.clans.some((c) => c.warlike && cellDistance(c.x, c.y, x, y) <= 6)) causa = "clan";
  else if (world.savagery[i] < 40) {
    const b = world.biome[i];
    causa = b === 2 || b === 5 ? "frio" : b === 3 ? "sed" : "rio";
  }
  // Fase 9, tramo 9d (src/core/campana): una hueste que marcha por ahí corta la ruta (suma su peligro y es la causa).
  const extra = peligroExtra.get(world)?.(x, y);
  if (extra && extra.ppm > 0) {
    ppm += guardia ? Math.trunc(extra.ppm / 2) : extra.ppm;
    causa = extra.causa;
  }
  // Fase 8e, tramo C4 (src/core/criaturas/grandes.ts): el territorio de una Grande despierta (causa "bestia").
  const bestia = peligroBestia.get(world)?.(x, y) ?? 0;
  if (bestia > 0) {
    ppm += guardia ? Math.trunc(bestia / 2) : bestia;
    if (!extra || extra.ppm < bestia) causa = "bestia";
  }
  return { ppm, causa };
}

/**
 * Fase 9, tramo 9d: peligro que suman las huestes del mundo a una celda (lo registra src/core/campana por mundo; sin él,
 * nada cambia). Devuelve el ppm extra y la causa ("hueste:<clan>").
 */
export const peligroExtra = new WeakMap<World, (x: number, y: number) => { ppm: number; causa: CausaCamino } | null>();

/** Fase 8e, tramo C4: ppm que suma el territorio de las Grandes despiertas a una celda (lo registra criaturas/grandes.ts). */
export const peligroBestia = new WeakMap<World, (x: number, y: number) => number>();

/**
 * Fase 10, tramo 10e (src/core/mercado/liga.ts): los caminos de túnel (Hierro: la mitad de días). Lo registra la liga
 * por partida; `diasEntre` de las ciudades lo consulta. Sin él, los días son los de siempre.
 */
export const caminoHook = new WeakMap<object, (a: number, b: number, dias: number) => number>();

/** Días por un camino de túnel: la mitad, hacia arriba, nunca menos de 1. */
export function diasPorTunel(dias: number): number {
  return Math.max(1, Math.ceil(dias / 2));
}

/**
 * Fase 11, tramo 11e (src/core/tren): encadena otro gancho de días sobre el que ya hay (el de los caminos de túnel de
 * la 10e), sin romperlo: `f` recibe los días crudos y lo que da el anterior (o los crudos si no hay ninguno).
 */
export function encadenarCamino(sim: object, f: (a: number, b: number, dias: number, antes: number) => number): void {
  const base = caminoHook.get(sim);
  caminoHook.set(sim, (a, b, d) => f(a, b, d, base ? base(a, b, d) : d));
}
