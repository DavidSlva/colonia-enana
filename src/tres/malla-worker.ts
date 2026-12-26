/**
 * Vista 3D, tramo 2: el worker del mallado. Guarda su copia del mapa (lo que llega por bloques de la foto) y malla por
 * lotes de LOTE×LOTE casillas solo los niveles visibles, lo más cercano al centro de la vista primero, en tandas de
 * ~10 ms para atender los mensajes nuevos entre medio. Lo de los niveles que no se ven queda sucio hasta que se vean
 * (mapas grandes, cimiento 11). Sin three: devuelve arreglos tipados que el motor pasa a geometrías.
 */
import { TRES_B } from "../core/protocol";
import { Lotes, LOTE } from "./lotes";
import { mallarRegion, type Malla, type Mapa3 } from "./malla";
import { PIEZAS } from "./modelos/piezas-registro";
import type { Detalle } from "./modelos/api";
import { MURO_MIRA } from "./modelos/muros";

export type AMalla =
  | { t: "mapa"; w: number; h: number; d: number; lado?: number }
  | { t: "bloques"; ids: Uint32Array; tiles: Uint8Array; mats: Uint8Array; marks: Uint8Array; muros?: Uint8Array }
  | { t: "ver"; z0: number; z1: number; cx: number; cy: number; detalle: Detalle }
  /** Volver a mallar todo lo visible (al cambiar el detalle). */
  | { t: "rehacer" };

export type DeMalla =
  | { t: "lote"; id: number; z: number; x0: number; y0: number; x1: number; y1: number; opaca: Malla; agua: Malla; tapa: Malla; arriba: Malla; ms: number }
  /** No queda nada visible por mallar: cuántos lotes se hicieron desde el último "quieto" y cuánto tardaron. */
  | { t: "quieto"; lotes: number; ms: number; msMax: number };

let mapa: Mapa3 | null = null;
let lotes: Lotes | null = null;
let ver = { z0: 0, z1: 0, cx: 0, cy: 0, detalle: "alto" as Detalle };
let programado = false;
let hechos = 0, msHechos = 0, msMax = 0;

const post = (m: DeMalla, tr: Transferable[] = []) => (self as unknown as Worker).postMessage(m, tr);

function programar(): void {
  if (programado) return;
  programado = true;
  setTimeout(tanda, 0);
}

function tanda(): void {
  programado = false;
  if (!mapa || !lotes) return;
  const lista = lotes.pendientes(ver.z0, ver.z1, ver.cx, ver.cy);
  const t0 = performance.now();
  for (const id of lista) {
    const [x0, y0, x1, y1, z] = lotes.region(id);
    const a = performance.now();
    const r = mallarRegion(mapa, x0, y0, x1, y1, z, PIEZAS, ver.detalle);
    const ms = performance.now() - a;
    lotes.sucio[id] = 0;
    hechos++; msHechos += ms; msMax = Math.max(msMax, ms);
    const tr: Transferable[] = [];
    for (const mm of [r.opaca, r.agua, r.tapa, r.arriba]) tr.push(mm.pos.buffer, mm.nor.buffer, mm.col.buffer, mm.idx.buffer);
    post({ t: "lote", id, z, x0, y0, x1, y1, ...r, ms }, tr);
    if (performance.now() - t0 > 10) return programar();
  }
  if (hechos) post({ t: "quieto", lotes: hechos, ms: msHechos, msMax });
  hechos = 0; msHechos = 0; msMax = 0;
}

self.onmessage = (e: MessageEvent<AMalla>) => {
  const m = e.data;
  if (m.t === "mapa") {
    const n = m.w * m.h * m.d;
    mapa = { w: m.w, h: m.h, d: m.d, tiles: new Uint8Array(n), mats: new Uint8Array(n), marks: new Uint8Array(n), muro: new Uint8Array(n) };
    lotes = new Lotes(m.w, m.h, m.d, m.lado ?? LOTE);
    lotes.sucio.fill(0); // nada que mallar hasta que lleguen sus bloques
  } else if (m.t === "bloques" && mapa && lotes) {
    const M = mapa, n = TRES_B * TRES_B;
    const bw = Math.ceil(M.w / TRES_B), bh = Math.ceil(M.h / TRES_B);
    for (let k = 0; k < m.ids.length; k++) {
      const b = m.ids[k];
      const z = Math.floor(b / (bw * bh)), r = b % (bw * bh), by = Math.floor(r / bw), bx = r % bw;
      for (let yy = 0; yy < TRES_B; yy++) {
        const y = by * TRES_B + yy;
        if (y >= M.h) break;
        const x0 = bx * TRES_B, ancho = Math.min(TRES_B, M.w - x0);
        const i = (z * M.h + y) * M.w + x0, o = k * n + yy * TRES_B;
        M.tiles.set(m.tiles.subarray(o, o + ancho), i);
        M.mats.set(m.mats.subarray(o, o + ancho), i);
        M.marks.set(m.marks.subarray(o, o + ancho), i);
        if (m.muros) M.muro!.set(m.muros.subarray(o, o + ancho), i);
        else M.muro!.fill(0, i, i + ancho);
      }
      // Arriba, un muro mira hasta MURO_MIRA casillas para saber si es casa, torre o paso de la muralla (muros.ts).
      lotes.ensuciarBloque(b, z === 0 ? MURO_MIRA : 1);
    }
  } else if (m.t === "ver") {
    ver = { z0: m.z0, z1: m.z1, cx: m.cx, cy: m.cy, detalle: m.detalle };
  } else if (m.t === "rehacer" && lotes) lotes.sucio.fill(1);
  programar();
};
