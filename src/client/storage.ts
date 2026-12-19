/**
 * Guardado persistente en IndexedDB y archivos de exportación.
 * Ranuras: "auto" (autoguardado) y "respaldo" (la última partida que no se pudo cargar, para no perderla
 * cuando cambia el formato: nunca se pisa con una más vieja).
 *
 * Fase 6c-3: un guardado v6 se escribe por partes (core/partes.ts). "auto" guarda un índice (la cabecera y la lista de
 * claves de sus partes) y cada parte va aparte con una clave por su contenido ("p:…"): el autoguardado escribe solo las
 * partes nuevas y borra las que ya nadie usa, todo en una sola transacción (si se corta, queda el anterior entero).
 * Una partida vieja (v5 o anterior) se guarda como antes, de una pieza.
 */
import { saveParts, joinSaveParts, partKey } from "../core/partes";
const DB = "colonia-enana";
const STORE = "partidas";
const SLOT = "auto";
const BACKUP = "respaldo";
/** Hora real del último autoguardado (fuera de la partida: no toca la simulación ni su determinismo). */
const SAVED_AT_KEY = "colonia-enana:guardado-en";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

/** Índice de un autoguardado por partes. */
interface PartIndex {
  partes: 6;
  head: ArrayBuffer;
  keys: string[];
}

function isIndex(v: unknown): v is PartIndex {
  return !!v && typeof v === "object" && (v as PartIndex).partes === 6 && Array.isArray((v as PartIndex).keys);
}

/** Corre `fn` en una transacción y espera a que termine (todo o nada). */
async function txAll<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore, done: (v: T) => void) => void): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      let out: T;
      fn(t.objectStore(STORE), (v) => (out = v));
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

/**
 * Guarda la partida en la ranura del autoguardado. Devuelve los bytes que de verdad se escribieron (con un v6, solo las
 * partes que cambiaron desde el guardado anterior).
 */
export async function writeSave(data: ArrayBuffer): Promise<number> {
  const split = saveParts(data);
  const written = await txAll<number>("readwrite", (s, done) => {
    if (!split) {
      s.put(data, SLOT);
      done(data.byteLength);
      return;
    }
    const keys = split.parts.map((p) => partKey(p.bytes));
    const want = new Set(keys);
    const req = s.getAllKeys();
    req.onsuccess = () => {
      const have = new Set(req.result.filter((k): k is string => typeof k === "string" && k.startsWith("p:")));
      let n = split.head.length;
      const put = new Set<string>();
      split.parts.forEach((p, k) => {
        const key = keys[k];
        if (have.has(key) || put.has(key)) return;
        put.add(key);
        s.put(p.bytes.slice().buffer, key);
        n += p.bytes.length;
      });
      for (const k of have) if (!want.has(k)) s.delete(k);
      const index: PartIndex = { partes: 6, head: split.head.slice().buffer, keys };
      s.put(index, SLOT);
      done(n);
    };
  });
  try {
    localStorage.setItem(SAVED_AT_KEY, String(Date.now()));
  } catch {
    /* sin localStorage: el resumen al volver no sabrá cuánto pasó */
  }
  return written;
}

/** Hora real (ms) del último guardado, o null si no se sabe. */
export function lastSavedAt(): number | null {
  try {
    const v = Number(localStorage.getItem(SAVED_AT_KEY));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

export interface Backup {
  data: ArrayBuffer;
  /** Hora real en que se guardó esa partida (o en que se respaldó, si no se sabe). */
  at: number;
  /** Versión de formato que dice el archivo (0 si no se puede leer). */
  version: number;
  reason: string;
}

/** Versión de formato escrita en la cabecera de un guardado (u32 en el byte 4), o 0. */
function saveVersionOf(data: ArrayBuffer): number {
  return data.byteLength >= 8 ? new DataView(data).getUint32(4, true) : 0;
}

export const readBackup = () => tx<Backup | undefined>("readonly", (s) => s.get(BACKUP));

/**
 * Guarda una partida que no se pudo cargar en la ranura de respaldo, salvo que ya haya un respaldo más nuevo.
 * Devuelve el respaldo que queda guardado.
 */
export async function backupSave(data: ArrayBuffer, reason: string): Promise<Backup> {
  const b: Backup = { data, at: lastSavedAt() ?? Date.now(), version: saveVersionOf(data), reason };
  const old = await readBackup().catch(() => undefined);
  if (old && old.at > b.at) return old;
  await tx("readwrite", (s) => s.put(b, BACKUP));
  return b;
}
/** La partida del autoguardado, de una pieza (un v6 se arma con sus partes). */
export function readSave(): Promise<ArrayBuffer | undefined> {
  return txAll<ArrayBuffer | undefined>("readonly", (s, done) => {
    const req = s.get(SLOT);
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
  });
}

export const clearSave = () =>
  txAll<void>("readwrite", (s, done) => {
    s.delete(SLOT);
    const req = s.getAllKeys();
    req.onsuccess = () => {
      for (const k of req.result) if (typeof k === "string" && k.startsWith("p:")) s.delete(k);
      done();
    };
  });

/** Pide al navegador que no borre los datos del juego cuando falte espacio. */
export async function persistStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export function downloadFile(data: ArrayBuffer, name: string): void {
  const url = URL.createObjectURL(new Blob([data], { type: "application/octet-stream" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Descarga un texto como archivo (el registro de diagnóstico, .txt). */
export function downloadText(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function pickFile(accept: string): Promise<ArrayBuffer | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = async () => {
      const f = input.files?.[0];
      resolve(f ? await f.arrayBuffer() : null);
    };
    input.click();
  });
}
