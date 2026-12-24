/**
 * Barrido de marcas por páginas (fase 6c, PERF-MAPA-02): el mismo recorrido que `scanMarks` (hoy en testing/scanmarks.ts, solo para comparar) (cada tick
 * 1/`slices` del mapa, en orden de casilla, crea los trabajos de las marcas nuevas y borra las inválidas), pero salta
 * las páginas que según `GameMap.markHint` no tienen marcas. Como una página sin pista no tiene ninguna marca, saltarla
 * da exactamente lo mismo que recorrerla: los trabajos nacen en el mismo tick y en el mismo orden que antes.
 *
 * Costo: lo que cuesta leer la pista de la fracción (1 byte por página de 256 casillas) más las páginas con marcas. En
 * 384 × 384 × 56 pasa de recorrer 826 000 casillas por tick a unas 3 200 pistas y las pocas páginas marcadas.
 *
 * La pista solo baja aquí: cuando se recorre el final de una página y la página entera quedó sin marcas.
 */
import type { Sim } from "../sim";
import { TILE_PAGE_SHIFT } from "../map";
import type { SystemsState } from "./state";
import { validMark } from "./jobs";
import { jobDeMarca } from "./worktypes";

const PAGE = 1 << TILE_PAGE_SHIFT;

export function scanMarkPages(sim: Sim, st: SystemsState, slices: number): void {
  const m = sim.map;
  const marks = m.marks;
  const hint = m.markHint;
  const jobAt = st.jobs.jobAt;
  const size = m.size;
  // Las mismas fracciones que jobs.ts: por palabras de 4 casillas, y la cola (tamaño no múltiplo de 4) con la última.
  const words = size >> 2;
  const per = Math.ceil(words / slices);
  const slice = st.markSlice;
  st.markSlice = (slice + 1) % slices;
  const t0 = Math.min(words, slice * per) << 2;
  const t1 = slice === slices - 1 ? size : Math.min(words, slice * per + per) << 2;
  if (t0 >= t1) return;
  const p1 = (t1 - 1) >>> TILE_PAGE_SHIFT;
  for (let p = t0 >>> TILE_PAGE_SHIFT; p <= p1; p++) {
    if (hint[p] === 0) continue;
    const ps = p << TILE_PAGE_SHIFT;
    const pe = Math.min(size, ps + PAGE);
    const a = ps > t0 ? ps : t0;
    const b = pe < t1 ? pe : t1;
    let left = 0;
    for (let i = a; i < b; i++) {
      const mk = marks[i];
      if (mk === 0) continue;
      if (jobAt[i] >= 0) left++;
      else if (validMark(m, i, mk, st)) {
        st.jobs.create(i, jobDeMarca(mk));
        left++;
      } else m.clearMark(i);
    }
    // Página entera recorrida y vacía: se baja la pista. Una página partida entre dos fracciones (el tamaño de la
    // fracción no es múltiplo de 256, AUD6A-15) se mira al recorrer su final: su principio ya pasó en la fracción
    // anterior, así que basta con ver que no le quedaron marcas (leer, sin tocar nada: da lo mismo).
    if (left === 0 && b === pe) {
      let vacia = true;
      for (let i = ps; i < a && vacia; i++) vacia = marks[i] === 0;
      if (vacia) hint[p] = 0;
    }
  }
}
