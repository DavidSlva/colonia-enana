/**
 * Prototipo 3D (tres.html, src/tres/): la parte del worker. Solo lee el mapa y arma, por foto, los bloques de
 * TRES_B×TRES_B casillas de un nivel que cambiaron (TresFoto en core/protocol.ts). Para saber cuáles usa el registro de
 * casillas de `setTile` (GameMap.tileLog); si se desbordó, cambió algún material (`matsVersion`) o cada tanto (las marcas
 * se escriben sin registro), compara una huella por bloque de casillas, materiales y marcas.
 */
import { TILE_LOG_SIZE, type GameMap } from "../core/map";
import { TRES_B, type TresFoto } from "../core/protocol";

export class TresEstado {
  seq = -1;
  matsV = -1;
  /** Huella de cada bloque (0 = nunca enviado). */
  huellas: Uint32Array | null = null;
  fotos = 0;
}

function huella(m: GameMap, bx: number, by: number, z: number): number {
  let h = 2166136261 >>> 0;
  const base = z * m.w * m.h;
  for (let y = by * TRES_B; y < (by + 1) * TRES_B && y < m.h; y++) {
    let i = base + y * m.w + bx * TRES_B;
    for (let x = 0; x < TRES_B && bx * TRES_B + x < m.w; x++, i++) {
      h = Math.imul(h ^ m.tiles[i], 16777619);
      h = Math.imul(h ^ m.mats[i], 16777619);
      h = Math.imul(h ^ m.marks[i], 16777619);
    }
  }
  return (h >>> 0) || 1;
}

/** Bloques que cambiaron (ids) y sus datos. `agents` es `Snapshot.agents` con los colonos de todos los niveles. */
export function tresFoto(st: TresEstado, m: GameMap, posOf: (agent: number) => number, agents: Int16Array, stride: number, idOff: number,
  fauna: Int16Array[], hearths: Int16Array[]): TresFoto {
  const t0 = performance.now();
  const bw = Math.ceil(m.w / TRES_B), bh = Math.ceil(m.h / TRES_B), nb = bw * bh * m.d;
  if (!st.huellas || st.huellas.length !== nb) st.huellas = new Uint32Array(nb);
  const sucios = new Set<number>();
  const completo = st.seq < 0 || m.tileSeq - st.seq > TILE_LOG_SIZE || m.matsVersion !== st.matsV || st.fotos % 10 === 0;
  if (completo) {
    for (let z = 0, b = 0; z < m.d; z++)
      for (let by = 0; by < bh; by++)
        for (let bx = 0; bx < bw; bx++, b++) {
          const h = huella(m, bx, by, z);
          if (h !== st.huellas[b]) { st.huellas[b] = h; sucios.add(b); }
        }
  } else {
    for (let s = st.seq; s < m.tileSeq; s++) {
      const i = m.tileLog[s & (TILE_LOG_SIZE - 1)];
      const x = m.xOf(i), y = m.yOf(i), z = m.zOf(i);
      const b = (z * bh + Math.floor(y / TRES_B)) * bw + Math.floor(x / TRES_B);
      const h = huella(m, Math.floor(x / TRES_B), Math.floor(y / TRES_B), z);
      if (h !== st.huellas[b]) { st.huellas[b] = h; sucios.add(b); }
    }
  }
  st.seq = m.tileSeq;
  st.matsV = m.matsVersion;
  st.fotos++;
  const ids = Uint16Array.from([...sucios].sort((a, b) => a - b));
  const n = TRES_B * TRES_B;
  const tiles = new Uint8Array(ids.length * n), mats = new Uint8Array(ids.length * n), marks = new Uint8Array(ids.length * n);
  for (let k = 0; k < ids.length; k++) {
    const b = ids[k];
    const z = Math.floor(b / (bw * bh)), by = Math.floor((b % (bw * bh)) / bw), bx = b % bw;
    for (let yy = 0; yy < TRES_B; yy++) {
      const y = by * TRES_B + yy;
      if (y >= m.h) break;
      for (let xx = 0; xx < TRES_B; xx++) {
        const x = bx * TRES_B + xx;
        if (x >= m.w) break;
        const i = (z * m.h + y) * m.w + x, o = k * n + yy * TRES_B + xx;
        tiles[o] = m.tiles[i];
        mats[o] = m.mats[i];
        marks[o] = m.marks[i];
      }
    }
  }
  const na = agents.length / stride;
  const agentZ = new Uint8Array(na);
  for (let k = 0; k < na; k++) agentZ[k] = m.zOf(posOf(agents[k * stride + idOff]));
  return { bloques: ids, tiles, mats, marks, agentZ, fauna, hearths, ms: performance.now() - t0 };
}
