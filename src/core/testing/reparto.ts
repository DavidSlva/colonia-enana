/**
 * Reparto de las pruebas lentas en varios archivos para que corran en paralelo (`npm run test:lento`).
 *
 * vitest reparte por archivo: las pruebas de un mismo archivo corren una tras otra en un solo núcleo. Para usar
 * todos, una prueba lenta con varias semillas o lugares se parte así, sin cambiar lo que comprueba:
 *
 *  - En el archivo de siempre (el "principal", p. ej. `siglo.slow.test.ts`), el bucle de semillas pasa por
 *    `parte(grupo, lista)`: en el principal devuelve las que ninguna parte reclama; en una parte, solo las suyas.
 *  - Cada parte es un archivo de una línea en `partes/` junto al principal, que lo importa:
 *    `partes/siglo.semilla-2026.slow.test.ts` corre la semilla 2026 del grupo "semilla" de `siglo.slow.test.ts`.
 *    Una parte puede llevar varias: `siglo.semilla-1+semilla-2.slow.test.ts`.
 *  - Lo que junta los resultados de todas (p. ej. "al menos 2 de cada 3 semillas") corre solo en el principal
 *    (`if (principal()) it(...)`) y pide cada resultado con `tomar(grupo, clave, calcular)`: si una parte de esta
 *    corrida lo calcula, lo espera y lo lee de disco (lo escribió con `compartir`); si no (se corrió el principal
 *    solo, o la parte falló antes), lo calcula aquí. Como la simulación es determinista, da lo mismo.
 *  - El secuenciador de vitest.config.ts manda primero las partes (las más lentas antes) y los principales al final,
 *    y anota qué archivos van en la corrida (`corrida.json`), para que `tomar` sepa a quién esperar.
 *
 * Sin partes (o corriendo un archivo suelto) todo corre como antes en el principal.
 */
import { afterAll, expect } from "vitest";

const nodeFs = "node:fs";
const nodePath = "node:path";
const fs = (await import(/* @vite-ignore */ nodeFs)) as {
  readdirSync(p: string): string[];
  readFileSync(p: string, e: "utf8"): string;
  writeFileSync(p: string, d: string): void;
  renameSync(a: string, b: string): void;
  mkdirSync(p: string, o: { recursive: boolean }): void;
  existsSync(p: string): boolean;
};
const path = (await import(/* @vite-ignore */ nodePath)) as {
  dirname(p: string): string;
  basename(p: string): string;
  join(...p: string[]): string;
  resolve(...p: string[]): string;
};
const env = (globalThis as unknown as { process: { pid: number; cwd(): string } }).process;
let tmpSeq = 0;

/** Carpeta de los resultados compartidos y del `corrida.json` que escribe el secuenciador (vitest.config.ts). */
export const REPARTO_DIR = path.resolve(env.cwd(), "node_modules/.cache/colonia-reparto");
/** Lo más que el principal espera a una parte antes de calcular él mismo. */
const ESPERA_MAX_MS = 40 * 60_000;
const SLICE_MS = 500;

/** "a mano: tundra" → "a-mano-tundra" (lo que va en el nombre del archivo de la parte). */
export function slug(s: string | number): string {
  return String(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

interface Archivo {
  /** Ruta del archivo de prueba que corre. */
  file: string;
  /** Nombre del principal ("siglo"). */
  base: string;
  /** Carpeta del principal. */
  dir: string;
  /** Etiquetas de esta parte (vacío en el principal). */
  tags: string[];
}

function actual(): Archivo {
  const file = expect.getState().testPath ?? "";
  const name = path.basename(file);
  const dir = path.dirname(file);
  if (path.basename(dir) === "partes") {
    const m = /^([^.]+)\.(.+)\.slow\.test\.ts$/.exec(name);
    if (m) return { file, base: m[1], dir: path.dirname(dir), tags: m[2].split("+") };
  }
  return { file, base: name.replace(/\.slow\.test\.ts$/, "").replace(/\.test\.ts$/, ""), dir, tags: [] };
}

/** Las partes que existen para un principal: etiqueta → ruta del archivo. */
function partesDe(a: Archivo): Map<string, string> {
  const out = new Map<string, string>();
  let names: string[] = [];
  try {
    names = fs.readdirSync(path.join(a.dir, "partes"));
  } catch {
    return out;
  }
  for (const n of names) {
    const m = /^([^.]+)\.(.+)\.slow\.test\.ts$/.exec(n);
    if (m && m[1] === a.base) for (const t of m[2].split("+")) out.set(t, path.join(a.dir, "partes", n));
  }
  return out;
}

/** ¿Este archivo es el principal (no una parte)? Lo que junta resultados corre solo en él. */
export function principal(): boolean {
  return actual().tags.length === 0;
}

/**
 * Las de `items` que corren en este archivo: en una parte, las que lleva en el nombre; en el principal, las que
 * ninguna parte reclama. En una parte, además, al terminar deja la marca de que terminó (para `tomar`).
 */
export function parte<T>(grupo: string, items: readonly T[], etiqueta: (t: T) => string | number = (t) => String(t)): T[] {
  const a = actual();
  const tag = (t: T) => slug(`${grupo}-${etiqueta(t)}`);
  if (a.tags.length) {
    const mine = items.filter((t) => a.tags.includes(tag(t)));
    if (mine.length)
      afterAll(() => {
        for (const t of mine) marcar(a, tag(t), ".fin", "");
      });
    return mine;
  }
  const claimed = partesDe(a);
  return items.filter((t) => !claimed.has(tag(t)));
}

function corrida(): { id: string; files: string[] } | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(REPARTO_DIR, "corrida.json"), "utf8"));
  } catch {
    return null;
  }
}

function marcar(a: Archivo, tag: string, ext: string, data: string): void {
  const c = corrida();
  if (!c) return;
  const dir = path.join(REPARTO_DIR, c.id, a.base);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `${tag}${ext}.${env.pid}-${tmpSeq++}.tmp`);
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, path.join(dir, `${tag}${ext}`));
}

/** Deja el resultado de `clave` para el principal (desde una parte). Las claves "sim" no viajan (la partida entera). */
export function compartir(grupo: string, clave: string | number, valor: unknown): void {
  const a = actual();
  if (!a.tags.length) return;
  marcar(a, slug(`${grupo}-${clave}`), ".json", JSON.stringify(valor, (k, v) => (k === "sim" ? undefined : v)));
}

const sleeper = new Int32Array(new SharedArrayBuffer(4));

/**
 * El resultado de `clave`: si una parte de esta corrida lo calcula, se espera (sin soltar el hilo: las pruebas que
 * lo piden son síncronas) y se lee; si no, se calcula aquí. Lo leído de disco no trae `sim`.
 */
export function tomar<T>(grupo: string, clave: string | number, calcular: () => T): T {
  const a = actual();
  const tag = slug(`${grupo}-${clave}`);
  const owner = a.tags.length ? undefined : partesDe(a).get(tag);
  const c = corrida();
  if (!owner || !c || !c.files.includes(owner)) return calcular();
  const dir = path.join(REPARTO_DIR, c.id, a.base);
  const t0 = Date.now();
  while (Date.now() - t0 < ESPERA_MAX_MS) {
    const res = path.join(dir, `${tag}.json`);
    if (fs.existsSync(res)) return JSON.parse(fs.readFileSync(res, "utf8")) as T;
    if (fs.existsSync(path.join(dir, `${tag}.fin`))) {
      // La parte terminó: o lo dejó justo antes (se lee), o falló antes de calcularlo (se calcula aquí).
      if (fs.existsSync(res)) return JSON.parse(fs.readFileSync(res, "utf8")) as T;
      break;
    }
    Atomics.wait(sleeper, 0, 0, SLICE_MS);
  }
  return calcular();
}
