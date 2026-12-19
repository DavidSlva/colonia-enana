/**
 * Partes de un guardado v6 (fase 6c-3), sin nada más del núcleo: lo importan save.ts y la pantalla
 * (client/storage.ts, que escribe en el teléfono solo las partes que cambiaron), así que no puede importar nada.
 * El formato está en save.ts: cabecera de SAVE_HEAD_BYTES (la v5 más la versión del generador y el número de partes)
 * y luego las partes, cada una con u16 largo del nombre, nombre, u32 largo sin comprimir, u32 largo comprimido, bytes.
 */

/** Bytes de la cabecera de un guardado v6 hasta la primera parte. */
export const SAVE_HEAD_BYTES = 4 * 5 + 8 * 2 + 4 + 8 * 3 + 4 + 4;
const MAGIC = 0x414e4543; // "CENA"
const DAMAGED = "El archivo está dañado o incompleto.";

/** Una parte de un guardado v6 tal como está en el archivo (con su nombre y largos, comprimida). */
export interface SavePart {
  name: string;
  bytes: Uint8Array;
}

/** Parte un guardado v6 en su cabecera y sus partes. null si no es una v6. `joinSaveParts` lo arma igual byte a byte. */
export function saveParts(buf: ArrayBuffer): { head: Uint8Array; parts: SavePart[] } | null {
  if (buf.byteLength < SAVE_HEAD_BYTES) return null;
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== MAGIC || dv.getUint32(4, true) < 6) return null;
  const u8 = new Uint8Array(buf);
  const n = dv.getUint32(SAVE_HEAD_BYTES - 4, true);
  const parts: SavePart[] = [];
  const dec = new TextDecoder();
  let o = SAVE_HEAD_BYTES;
  for (let k = 0; k < n; k++) {
    if (o + 2 > u8.length) throw new Error(DAMAGED);
    const nl = dv.getUint16(o, true);
    if (o + 2 + nl + 8 > u8.length) throw new Error(DAMAGED);
    const name = dec.decode(u8.subarray(o + 2, o + 2 + nl));
    const end = o + 2 + nl + 8 + dv.getUint32(o + 2 + nl + 4, true);
    if (end > u8.length) throw new Error(DAMAGED);
    parts.push({ name, bytes: u8.slice(o, end) });
    o = end;
  }
  if (o !== u8.length) throw new Error(DAMAGED);
  return { head: u8.slice(0, SAVE_HEAD_BYTES), parts };
}

/** Vuelve a armar el archivo de `saveParts`. */
export function joinSaveParts(head: Uint8Array, parts: readonly Uint8Array[]): ArrayBuffer {
  let total = head.length;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  out.set(head, 0);
  let o = head.length;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out.buffer;
}

/** Clave de una parte por su contenido (dos hashes de 32 bits y el largo): la misma parte, la misma clave. */
export function partKey(b: Uint8Array): string {
  let x = 0x811c9dc5;
  let y = 0x9747b28c;
  for (let i = 0; i < b.length; i++) {
    x = Math.imul(x ^ b[i], 0x01000193);
    y = Math.imul(y + b[i], 0x5bd1e995) ^ (y >>> 15);
  }
  return `p:${(x >>> 0).toString(36)}.${(y >>> 0).toString(36)}.${b.length}`;
}
