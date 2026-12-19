/**
 * El autoguardado por partes en IndexedDB (fase 6c-3; lo carga storage.ts con import()). La ranura guarda un índice
 * (la cabecera y las claves de sus partes) y cada parte va aparte con una clave por su contenido ("p:…"): se escriben
 * solo las partes nuevas y se borran las que nadie usa, todo en la transacción de quien llama. Un guardado v5 o
 * anterior se guarda de una pieza, como antes.
 */
import { saveParts, joinSaveParts, partKey } from "../core/partes";

/** Índice de un autoguardado por partes. */
interface PartIndex {
  partes: 6;
  head: ArrayBuffer;
  keys: string[];
}

function isIndex(v: unknown): v is PartIndex {
  return !!v && typeof v === "object" && (v as PartIndex).partes === 6 && Array.isArray((v as PartIndex).keys);
}

const isPart = (k: IDBValidKey): k is string => typeof k === "string" && k.startsWith("p:");

/** Escribe `data` en `slot`; `done` recibe los bytes escritos de verdad. */
export function writeParts(s: IDBObjectStore, slot: string, data: ArrayBuffer, done: (n: number) => void): void {
  const split = saveParts(data);
  const req = s.getAllKeys();
  req.onsuccess = () => {
    const have = new Set(req.result.filter(isPart));
    if (!split) {
      for (const k of have) s.delete(k);
      s.put(data, slot);
      done(data.byteLength);
      return;
    }
    const keys = split.parts.map((p) => partKey(p.bytes));
    const want = new Set(keys);
    let n = split.head.length;
    split.parts.forEach((p, k) => {
      const key = keys[k];
      if (have.has(key)) return;
      have.add(key);
      s.put(p.bytes.slice().buffer, key);
      n += p.bytes.length;
    });
    for (const k of have) if (!want.has(k)) s.delete(k);
    const index: PartIndex = { partes: 6, head: split.head.slice().buffer, keys };
    s.put(index, slot);
    done(n);
  };
}

/** Lee `slot` de una pieza (un índice se arma con sus partes). */
export function readParts(s: IDBObjectStore, slot: string, done: (v: ArrayBuffer | undefined) => void): void {
  const req = s.get(slot);
  req.onsuccess = () => {
    const v: unknown = req.result;
    if (!isIndex(v)) {
      done(v as ArrayBuffer | undefined);
      return;
    }
    const parts: Uint8Array[] = new Array(v.keys.length);
    let left = v.keys.length;
    if (!left) done(joinSaveParts(new Uint8Array(v.head), []));
    v.keys.forEach((k, i) => {
      const r = s.get(k);
      r.onsuccess = () => {
        // Una parte que falta deja el archivo incompleto: la carga lo dirá ("dañado o incompleto") y se respalda.
        parts[i] = r.result instanceof ArrayBuffer ? new Uint8Array(r.result) : new Uint8Array(0);
        if (--left === 0) done(joinSaveParts(new Uint8Array(v.head), parts));
      };
    });
  };
}

/** Borra `slot` y todas las partes. */
export function clearParts(s: IDBObjectStore, slot: string, done: () => void): void {
  s.delete(slot);
  const req = s.getAllKeys();
  req.onsuccess = () => {
    for (const k of req.result) if (isPart(k)) s.delete(k);
    done();
  };
}
