import { Mark } from "../map";
import type { Sim } from "../sim";
import type { SystemsState } from "../systems/state";
import { validMark } from "../systems/jobs";

/**
 * Barre una fracción del mapa buscando marcas nuevas (o inválidas). Cada tick.
 *
 * Casi todas las casillas no tienen marca: se leen de a 4 (una palabra de 32 bits sobre el mismo buffer) y
 * solo se miran una por una las palabras con alguna marca. Las fracciones empiezan en múltiplos de 4. En un
 * siglo con el mapa de 64×64×4 esto bajó el barrido del 27 % al ~7 % del tiempo de la simulación.
 *
 * Ya no corre en el juego (lo reemplazó el barrido por páginas de systems/marcas.ts, fase 6c): queda como referencia
 * para mapa-grande.test.ts, que compara los dos (AUD6A-07).
 */
export function scanMarks(sim: Sim, st: SystemsState, slices: number): void {
  const m = sim.map;
  const marks = m.marks;
  const jobAt = st.jobs.jobAt;
  const size = m.size;
  const words = size >> 2;
  const m32 = new Uint32Array(marks.buffer, marks.byteOffset, words);
  const per = Math.ceil(words / slices);
  const slice = st.markSlice;
  const w0 = slice * per;
  const w1 = Math.min(words, w0 + per);
  st.markSlice = (slice + 1) % slices;
  for (let w = w0; w < w1; w++) {
    if (m32[w] === 0) continue;
    const base = w << 2;
    for (let i = base; i < base + 4; i++) {
      const mk = marks[i];
      if (mk === 0 || jobAt[i] >= 0) continue;
      if (validMark(m, i, mk)) st.jobs.create(i, mk);
      else marks[i] = Mark.None;
    }
  }
  // Las casillas que no llenan una palabra (tamaño no múltiplo de 4) van con la última fracción.
  if (slice === slices - 1)
    for (let i = words << 2; i < size; i++) {
      const mk = marks[i];
      if (mk === 0 || jobAt[i] >= 0) continue;
      if (validMark(m, i, mk)) st.jobs.create(i, mk);
      else marks[i] = Mark.None;
    }
}

