/**
 * Fase 10, tramo 10c: lo puro del archivo (sin estado de la partida). Qué saber cabe en una tablilla, cuál se escribe
 * primero, si el archivo se moja y cuánto adelanta el saber dormido.
 */
import type { Sim } from "../sim";
import { Tile } from "../map";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { ARCHIVO_HUMEDO_R, ESCRITO_DE_HOY, MAESTRO_COMUN } from "../../content/escrito";
import { DORMIDO_RECORDAR_PCT, LIBRO_ENSENA_PCT } from "../edades/api";

/** ¿El saber cabe en el barro? (`escrito: true`, o uno de hoy de la lista; nunca lo arcano). */
export function escribible(id: string): boolean {
  const d = DESCUBRIMIENTOS.find((x) => x.id === id);
  if (!d || d.domain === "arcano") return false;
  return d.escrito === true || ESCRITO_DE_HOY.has(id);
}
/** Índices de DESCUBRIMIENTOS que caben en el barro, en su orden. */
export const ESCRIBIBLES: readonly number[] = DESCUBRIMIENTOS.map((d, i) => (escribible(d.id) ? i : -1)).filter((i) => i >= 0);

/**
 * Lo que `exponer` del saber adelanta (% del costo de la línea de recuerdo) para que recordar lo dormido cueste
 * `DORMIDO_RECORDAR_PCT` del costo: la línea de recuerdo cuesta la mitad, así que se adelanta 100 − 2 × 25 = 50 %.
 */
export const ADELANTO_DORMIDO = Math.max(0, 100 - 2 * DORMIDO_RECORDAR_PCT);

/** Lo que avanza por día quien lee un libro, sin maestro (% del saber). */
export const LIBRO_RITMO = Math.max(1, Math.floor((MAESTRO_COMUN * LIBRO_ENSENA_PCT) / 100));

/** Distancia (Chebyshev, mismo nivel) del agua más cercana al archivo hasta ARCHIVO_HUMEDO_R, o -1 si está seco. */
export function aguaCerca(sim: Sim, i: number): number {
  const m = sim.map;
  const x = m.xOf(i), y = m.yOf(i), z = m.zOf(i);
  let best = -1;
  for (let dy = -ARCHIVO_HUMEDO_R; dy <= ARCHIVO_HUMEDO_R; dy++)
    for (let dx = -ARCHIVO_HUMEDO_R; dx <= ARCHIVO_HUMEDO_R; dx++) {
      if (!m.inBounds(x + dx, y + dy, z)) continue;
      if (m.tiles[m.idx(x + dx, y + dy, z)] !== Tile.Water) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      if (best < 0 || d < best) best = d;
    }
  return best;
}
