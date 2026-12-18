/**
 * Guardado persistente en IndexedDB y archivos de exportación.
 * Ranuras: "auto" (autoguardado) y "respaldo" (la última partida que no se pudo cargar, para no perderla
 * cuando cambia el formato: nunca se pisa con una más vieja).
 */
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

export const writeSave = (data: ArrayBuffer) =>
  tx("readwrite", (s) => s.put(data, SLOT)).then(() => {
    try {
      localStorage.setItem(SAVED_AT_KEY, String(Date.now()));
    } catch {
      /* sin localStorage: el resumen al volver no sabrá cuánto pasó */
    }
  });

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
export const readSave = () => tx<ArrayBuffer | undefined>("readonly", (s) => s.get(SLOT));
export const clearSave = () => tx("readwrite", (s) => s.delete(SLOT)).then(() => undefined);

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
