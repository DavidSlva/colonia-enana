/**
 * Fase 11, tramo 11g: los cuartos sellados (puro sobre el mapa, sin estado). Un cuarto sellado es el relleno de lo
 * caminable de un nivel que empieza junto a una puerta sellada y no la cruza; queda SELLADO solo si cierra: no pasa de
 * SELLADO_MAX casillas (un barrio), no está en la superficie, y no tiene escaleras (el aire se va por
 * ellas; cada nivel tiene su propio piso, como los cuartos del humo de 6b-3). Todo se calcula por cuarto, nunca por casilla: el costo es el del relleno, y se rehace solo
 * cuando cambia el mapa o las puertas.
 */
import { Tile, type GameMap } from "../map";
import { ALIENTOS_CASILLA } from "../industria/api";

export interface CuartoSellado {
  /** La menor casilla del cuarto (su nombre estable: se guarda el estado por ella). */
  key: number;
  z: number;
  /** Casillas en orden. */
  tiles: Int32Array;
  /** Puertas selladas que lo bordean (casillas, en orden). */
  puertas: number[];
}

/** Lo que dice el relleno desde una casilla: el cuarto si cierra, o por qué no. */
export type Relleno = { ok: true; cuarto: CuartoSellado } | { ok: false; visto: Set<number> };

/**
 * Rellena desde `desde` por lo caminable de su nivel sin cruzar las casillas donde `esPuerta` (las puertas cerradas).
 * Cierra si no pasa de `max`, no es la superficie y no tiene escaleras.
 */
export function rellenar(m: GameMap, desde: number, esPuerta: (i: number) => boolean, max: number): Relleno {
  const W = m.w, H = m.h, plane = W * H;
  const z = Math.floor(desde / plane);
  const seen = new Set<number>([desde]);
  if (z === 0 || !m.walkable(desde) || esPuerta(desde)) return { ok: false, visto: seen };
  const q = [desde];
  const puertas = new Set<number>();
  let cierra = true;
  for (let h = 0; h < q.length; h++) {
    const t = q[h];
    if (m.tiles[t] === Tile.Stair) cierra = false;
    const x = t % W, y = Math.floor((t % plane) / W);
    const nb = [x > 0 ? t - 1 : -1, x < W - 1 ? t + 1 : -1, y > 0 ? t - W : -1, y < H - 1 ? t + W : -1];
    for (const j of nb) {
      if (j < 0 || seen.has(j) || !m.walkable(j)) continue;
      if (esPuerta(j)) {
        puertas.add(j);
        continue;
      }
      seen.add(j);
      q.push(j);
      if (q.length > max) return { ok: false, visto: seen };
    }
  }
  if (!cierra) return { ok: false, visto: seen };
  q.sort((a, b) => a - b);
  return { ok: true, cuarto: { key: q[0], z, tiles: Int32Array.from(q), puertas: [...puertas].sort((a, b) => a - b) } };
}

/**
 * Los cuartos sellados que bordean un juego de puertas: para cada puerta, el relleno desde cada vecina de su nivel.
 * Lo que no cierra de un lado (la galería de afuera) no cuenta; dos puertas del mismo cuarto dan un solo cuarto.
 */
export function cuartosDe(m: GameMap, puertas: readonly number[], esPuerta: (i: number) => boolean, max: number): CuartoSellado[] {
  const W = m.w, H = m.h, plane = W * H;
  const hechos = new Map<number, CuartoSellado>();
  const visto = new Set<number>();
  for (const p of [...puertas].sort((a, b) => a - b)) {
    const x = p % W, y = Math.floor((p % plane) / W);
    const nb = [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1];
    for (const j of nb) {
      if (j < 0 || visto.has(j) || !m.walkable(j) || esPuerta(j)) continue;
      const r = rellenar(m, j, esPuerta, max);
      if (r.ok) {
        for (const t of r.cuarto.tiles) visto.add(t);
        hechos.set(r.cuarto.key, r.cuarto);
      } else for (const t of r.visto) visto.add(t);
    }
  }
  return [...hechos.values()].sort((a, b) => a.key - b.key);
}

/** Alientos de un cuarto de `casillas` casillas al `pct` % (el aire de afuera que entra por una puerta abierta). */
export function alientosAl(casillas: number, pct: number): number {
  return Math.floor((Math.max(0, casillas) * ALIENTOS_CASILLA * Math.max(0, Math.min(100, pct))) / 100);
}

/** Una hora de mezcla con afuera por una puerta: los alientos se acercan `mezcla` % a los de afuera. */
export function mezclar(alientos: number, afuera: number, mezcla: number): number {
  return Math.floor(alientos + ((afuera - alientos) * Math.max(0, Math.min(100, mezcla))) / 100);
}

/** El agua cerrada en unidades (`aguaCerradaDia` del contrato es el caso de un tanque de 100). */
export function aguaCerradaUnidades(nivel: number, cap: number, beben: number, entra: number, recicla: number): number {
  const pierde = Math.ceil((Math.max(0, beben) * (100 - Math.max(0, Math.min(100, recicla)))) / 100);
  return Math.max(0, Math.min(cap, Math.floor(nivel) - pierde + Math.max(0, Math.floor(entra))));
}
