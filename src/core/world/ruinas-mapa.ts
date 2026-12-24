/**
 * Fase 8b: las ruinas de la historia previa en el mapa local (decisión "Fase 8b: ruinas y artefactos").
 *
 * Hasta que exista el mapa por bloques (6c-3), el mapa local es la tierra alrededor de la colonia a escala de juego:
 * cada ruina a 5 celdas o menos se dibuja en su dirección, más lejos del centro cuanto más lejos está en el mundo.
 * `cajasRuinas` (pura) dice dónde cae cada una; la usan el generador (worldgen.ts) y el módulo de la partida
 * (historia/ruinas.ts) para saber qué casillas son de qué ruina. `dibujarRuinas` pone muros caídos (Tile.Rock de
 * mampuesto viejo) y restos (materiales sobre el suelo abierto) según el tipo, la causa y lo que sabían.
 * Todo en enteros; azar del flujo propio "ruinas" (no corre los demás flujos del generador).
 */
import { GameMap, Tile } from "../map";
import { Mat } from "../materials";
import { rng } from "../rng";
import type { RuinaLocal } from "./site";

/** Radio alrededor del centro sin ruinas (el campamento; el mismo CAMP_RADIUS de worldgen.ts). */
const LIBRE = 8;

export interface CajaRuina {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cx: number;
  cy: number;
}

const DIRS: readonly (readonly [number, number])[] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

/** Dónde cae cada ruina en un mapa de w × h (en el orden de `ruinas`). */
export function cajasRuinas(w: number, h: number, ruinas: readonly RuinaLocal[]): CajaRuina[] {
  const cx = w >> 1;
  const cy = h >> 1;
  const half = Math.min(w, h) >> 1;
  const out: CajaRuina[] = [];
  for (const r of ruinas) {
    let e = (half >= 48 ? 3 : 2) + Math.max(0, Math.min(2, r.n - 1));
    e = Math.max(2, Math.min(e, (half - LIBRE - 4) >> 1));
    const d = Math.max(Math.abs(r.dx), Math.abs(r.dy));
    let dir = DIRS.findIndex(([a, b]) => a === Math.sign(r.dx) && b === Math.sign(r.dy));
    if (d === 0 || dir < 0) dir = (r.s * 5 + 3) % 8;
    const inner = LIBRE + 3 + e;
    const outer = Math.max(inner, half - e - 2);
    const R = inner + Math.floor(((outer - inner) * (Math.max(1, d) - 1)) / 4);
    let caja: CajaRuina | null = null;
    for (let t = 0; t < 8 && !caja; t++) {
      let px: number, py: number;
      if (t === 0 && d > 0) {
        px = cx + Math.floor((R * r.dx) / d);
        py = cy + Math.floor((R * r.dy) / d);
      } else {
        const [ux, uy] = DIRS[(dir + t) % 8];
        px = cx + ux * R;
        py = cy + uy * R;
      }
      px = Math.max(e + 1, Math.min(w - e - 2, px));
      py = Math.max(e + 1, Math.min(h - e - 2, py));
      const c = { x0: px - e, y0: py - e, x1: px + e, y1: py + e, cx: px, cy: py };
      if (!out.some((o) => c.x0 <= o.x1 + 2 && c.x1 >= o.x0 - 2 && c.y0 <= o.y1 + 2 && c.y1 >= o.y0 - 2)) caja = c;
    }
    // Sin lugar libre (mapas muy chicos): encima de la anterior; se dibuja igual.
    out.push(caja ?? { ...(out[out.length - 1] ?? { x0: cx - 2, y0: cy - 2, x1: cx + 2, y1: cy + 2, cx, cy }) });
  }
  return out;
}

/** Material de cada resto que se ve en el suelo (los muros son Tile.Rock de mampuesto; el hogar, ceniza). */
export const MAT_RESTO: Readonly<Record<RuinaLocal["r"][number], Mat>> = {
  tiestos: Mat.Tiestos,
  escoria: Mat.Escoria,
  pesas: Mat.Pesas,
  muescas: Mat.Muescas,
  huesos: Mat.Huesos,
  muro: Mat.Mampuesto,
  tumbas: Mat.Tumba,
  hogar: Mat.Ceniza,
  garras: Mat.Garras, // 8e (C3): solo en historias v2
};

/** % de muro que sigue en pie según cómo cayó. */
const EN_PIE: Readonly<Record<RuinaLocal["c"], number>> = { guerra: 45, crecida: 25, derrumbe: 40, frio: 80, hambre: 75, abandono: 70, peste: 70, bestia: 50, fuego: 55 };

/** Dibuja las ruinas en el nivel 0 de `m` (el generador local las pone antes de despejar la llegada). */
export function dibujarRuinas(m: GameMap, ruinas: readonly RuinaLocal[], seed: number): void {
  if (!ruinas.length) return;
  const cajas = cajasRuinas(m.w, m.h, ruinas);
  const r = rng(seed, "ruinas");
  const int = (n: number) => Math.floor(r() * n);
  for (let k = 0; k < ruinas.length; k++) {
    const ru = ruinas[k];
    const c = cajas[k];
    const pie = EN_PIE[ru.c] ?? 60;
    const muro = (x: number, y: number, siempre = false) => {
      if (!m.inBounds(x, y, 0)) return;
      const i = m.idx(x, y, 0);
      if (m.tiles[i] === Tile.Water) return;
      if (!siempre && int(100) >= pie) return;
      m.tiles[i] = Tile.Rock;
      m.mats[i] = Mat.Mampuesto;
    };
    const suelo = (x: number, y: number, mat: Mat): boolean => {
      if (!m.inBounds(x, y, 0)) return false;
      const i = m.idx(x, y, 0);
      const t = m.tiles[i];
      if (t === Tile.Water || (t === Tile.Rock && m.mats[i] === Mat.Mampuesto)) return false;
      m.tiles[i] = Tile.Open;
      m.mats[i] = mat;
      return true;
    };
    const casa = (x0: number, y0: number, s: number) => {
      for (let x = x0; x <= x0 + s; x++) (muro(x, y0), muro(x, y0 + s));
      for (let y = y0 + 1; y < y0 + s; y++) (muro(x0, y), muro(x0 + s, y));
      if (ru.r.includes("hogar")) suelo(x0 + (s >> 1), y0 + (s >> 1), Mat.Ceniza);
    };
    const w = c.x1 - c.x0;
    if (ru.t === "fortaleza") {
      // Muralla cuadrada con portón hacia el centro del mapa.
      const gx = c.cx < m.w >> 1 ? c.x1 : c.x0;
      for (let x = c.x0; x <= c.x1; x++) (muro(x, c.y0), muro(x, c.y1));
      for (let y = c.y0 + 1; y < c.y1; y++) if (Math.abs(y - c.cy) > 0) (muro(c.x0, y), muro(c.x1, y));
      suelo(gx, c.cy, Mat.Ceniza);
      casa(c.cx - 1, c.cy - 1, 2);
    } else if (ru.t === "mina") {
      // La boca tapada (piedra amontonada) y la escoria alrededor.
      for (let y = c.cy; y <= c.cy + 1; y++) for (let x = c.cx; x <= c.cx + 1; x++) muro(x, y, true);
    } else if (ru.t === "santuario") {
      // Un círculo de piedras paradas.
      const e = w >> 1;
      for (let a = 0; a < 8; a++) {
        const [ux, uy] = DIRS[a];
        muro(c.cx + ux * e, c.cy + uy * e, true);
      }
      if (ru.r.includes("hogar")) suelo(c.cx, c.cy, Mat.Ceniza);
    } else {
      // Aldea: casas sueltas, de 3×3 o 4×4.
      const casas = 1 + ru.n;
      for (let h = 0; h < casas; h++) {
        const s = 2 + int(2);
        casa(c.x0 + int(Math.max(1, w - s + 1)), c.y0 + int(Math.max(1, w - s + 1)), s);
      }
    }
    // Lo que quedó en el suelo: los restos de lo que sabían (y huesos y tumbas según cómo cayeron).
    for (const re of ru.r) {
      if (re === "muro" || re === "hogar") continue;
      const mat = MAT_RESTO[re];
      const n = 2 + ru.n * 2 + (re === "tumbas" && ru.c === "peste" ? 3 : 0);
      for (let j = 0, puestos = 0; j < n * 3 && puestos < n; j++) if (suelo(c.x0 + int(w + 1), c.y0 + int(w + 1), mat)) puestos++;
    }
    // La colonia que cayó por el fuego (historia/caida.ts; solo ruinas de una partida, nunca del generador): ceniza por todo.
    if (ru.c === "fuego" || ru.q) for (let j = 0, n = 4 + ru.n * 4; j < n; j++) suelo(c.x0 + int(w + 1), c.y0 + int(w + 1), Mat.Ceniza);
  }
}
