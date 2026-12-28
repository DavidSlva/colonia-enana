/**
 * La escena en la foto (contrato en src/core/escena): con la escena mirada, los campos de MAPA de la foto (casillas,
 * materiales, gente, hogueras y los bloques 3D) salen de ella en vez de la colonia. Lo demás de la foto (reloj, almacén,
 * cartas, barra, colonos de la ficha) sigue siendo de la colonia: la colonia corre igual mientras se mira.
 *
 * Los bloques 3D llevan su propio `TresEstado` (otro mapa: se mandan todos al entrar) y sus muros con el valor de cada
 * casa (1 + su era: una ciudad tiene casas de dos eras mientras se renueva), no el de la colonia. Puro de lectura: no
 * toca la escena ni la partida.
 */
import type { Escena } from "../core/escena";
import { TRES_B, type TresFoto } from "../core/protocol";
import { TresEstado, anotarCambios, elegirBloques, copiarBloques } from "./tres-worker";

/** La escena que el worker mira ahora, con su estado de bloques 3D. */
export interface Mirada {
  escena: Escena;
  tres: TresEstado;
  /** El clan de la ciudad mirada. */
  clan: number;
  /** La demo por enlace: se mira sin caravana (no se sale sola). */
  demo: boolean;
  /** Ciudades vecinas, parte 3: el nivel que se mira (0 la superficie; 1 y 2, la sala honda). Lo cambia la barra de niveles. */
  z: number;
  /** El recuerdo: la ciudad como la vimos (no se sale sola: no hace falta la caravana allá). */
  recuerdo?: boolean;
}

export function nuevaMirada(escena: Escena, clan: number, demo: boolean, z = 0, recuerdo = false): Mirada {
  return { escena, tres: new TresEstado(), clan, demo, z: Math.max(0, Math.min(escena.mapa.d - 1, z)), ...(recuerdo ? { recuerdo } : {}) };
}

/** Copia del nivel z del mapa de la escena (vacío fuera de rango, como `levelCopy` del worker). */
function nivel(e: Escena, z: number, a: Uint8Array): Uint8Array {
  const m = e.mapa;
  const n = m.w * m.h;
  if (z < 0 || z >= m.d) return new Uint8Array(n);
  return a.slice(z * n, z * n + n);
}

/** Los campos de mapa de la foto (nivel z de la escena; la gente y los fuegos solo están arriba). */
export function camposEscena(e: Escena, z = 0): {
  w: number; h: number; d: number; z: number;
  tiles: Uint8Array; marks: Uint8Array; above: Uint8Array; below: Uint8Array; mats: Uint8Array;
  agents: Int16Array; hearths: Int16Array; forage: Int16Array; fauna: Int16Array;
} {
  const m = e.mapa;
  if (e.porNivel) e.z = z;
  const f = e.foto();
  const vacio = new Int16Array(0);
  return {
    w: m.w, h: m.h, d: m.d, z,
    tiles: nivel(e, z, m.tiles), marks: nivel(e, z, m.marks), above: nivel(e, z - 1, m.tiles), below: nivel(e, z + 1, m.tiles), mats: nivel(e, z, m.mats),
    agents: z === 0 || e.porNivel ? f.agentes : vacio, hearths: z === 0 ? f.hogueras : vacio, forage: vacio, fauna: vacio,
  };
}

/** Los bloques 3D de la escena: los que falten de los niveles pedidos, con los muros de cada casa. */
export function tresEscena(mi: Mirada, pedido: TresEstado | null, agents: Int16Array, stride: number, hearths: Int16Array): TresFoto {
  const t0 = performance.now();
  const e = mi.escena;
  const m = e.mapa;
  const st = mi.tres;
  if (pedido) st.pedir(pedido.z0, pedido.z1, pedido.cx, pedido.cy);
  anotarCambios(st, m);
  const ids = elegirBloques(st, m);
  const { tiles, mats, marks } = copiarBloques(m, st.bw, st.bh, ids);
  const n = TRES_B * TRES_B;
  let muros: Uint8Array | undefined;
  for (let k = 0; k < ids.length; k++) {
    const b = ids[k];
    if (b >= st.bw * st.bh) continue; // solo el nivel 0 tiene muros levantados
    const by = Math.floor(b / st.bw), bx = b % st.bw;
    for (let yy = 0; yy < TRES_B; yy++) {
      const y = by * TRES_B + yy;
      if (y >= m.h) break;
      for (let xx = 0; xx < TRES_B; xx++) {
        const x = bx * TRES_B + xx;
        if (x >= m.w) break;
        const v = e.muros[y * m.w + x];
        if (v) (muros ??= new Uint8Array(ids.length * n))[k * n + yy * TRES_B + xx] = v;
      }
    }
  }
  const na = agents.length / stride;
  const vacio = new Int16Array(0);
  const fauna: Int16Array[] = [], hs: Int16Array[] = [];
  for (let z = 0; z < m.d; z++) {
    fauna.push(vacio);
    hs.push(z === 0 ? hearths : vacio);
  }
  let pendientes = 0;
  for (let z = Math.max(0, st.z0); z <= Math.min(m.d - 1, st.z1); z++)
    for (let b = z * st.bw * st.bh, fin = b + st.bw * st.bh; b < fin; b++) if (!st.alDia[b]) pendientes++;
  const agentZ = new Uint8Array(na);
  if (e.porNivel) agentZ.fill(mi.z);
  return { bloques: ids, tiles, mats, marks, ...(muros ? { muros } : {}), agents, agentZ, fauna, hearths: hs, pendientes, ms: performance.now() - t0 };
}
