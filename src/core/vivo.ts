/**
 * Estado vivo: todo lo que los sistemas llevan entre ticks y que cambia el futuro de la partida, aunque no sea
 * "dato del jugador": el tablero de trabajos con sus reclamos y esperas, los caminos y esperas de cada colono, los
 * cursores de los barridos escalonados, la cuadrilla N1, los trabajos de caza, la huida, el acceso, la lista de
 * ranuras libres de los colonos…
 *
 * Principio (decisión "Guardar a mitad y seguir = no guardar", docs/decisiones.md): misma semilla y mismas órdenes
 * dan la misma historia, con o sin un guardado y una carga de por medio. Antes, al cargar se soltaban los trabajos
 * y los caminos y se rehacían "solos": la partida cargada divergía de la original a los pocos ticks.
 *
 * Cada módulo registra sus objetos con `liveRegister(sim, nombre, objeto, { refs, deep })`. El bloque "vivo" de la
 * partida (sim.saveHooks) guarda, por nombre, una copia genérica de los campos propios de cada objeto: números,
 * booleanos, textos, arreglos tipados, arreglos y objetos planos. Al cargar, `liveRestore` (al final de
 * registerSystems, con todo instalado) los escribe de vuelta en los objetos recién creados, en su lugar (los
 * arreglos tipados del mismo largo se copian dentro del que ya existe, así no se rompen referencias).
 *
 * Para que un campo nuevo no quede fuera sin que nadie se entere, la copia es estricta: un campo que sea una
 * instancia de clase (otro módulo, el mapa, la Sim, un Map…) tiene que estar declarado como referencia (`refs`,
 * no se guarda) o como parte del estado (`deep`, se recorre); si no, la captura lanza un error en las pruebas.
 * Las funciones (ganchos, metas de búsqueda) no se guardan nunca. `skip` nombra campos derivados que el módulo
 * rehace solo (cachés, vistas sobre otro arreglo).
 *
 * Una partida sin bloque "vivo" (anterior a esta decisión) se carga como antes: los colonos sueltan sus trabajos.
 */
import type { Sim } from "./sim";

export const LIVE_BLOB = "vivo";
const LIVE_MAGIC = 0x4f564956; // "VIVO"
const LIVE_VERSION = 1;

export interface LiveOptions {
  /** Campos que son referencias a otros objetos (no se guardan). */
  refs?: readonly string[];
  /** Campos instancia de clase que son parte del estado: se recorren y se restauran en su lugar. */
  deep?: readonly string[];
  /** Campos derivados que el módulo rehace solo (cachés, vistas): no se guardan. */
  skip?: readonly string[];
  /** Opciones para los objetos de `deep`, por nombre de campo. */
  nested?: Record<string, LiveOptions>;
}

interface Entry {
  obj: object;
  opts: LiveOptions;
  /** Se llama después de restaurar (para rehacer lo derivado). */
  after?: () => void;
}

const registries = new WeakMap<Sim, Map<string, Entry>>();

/** Registra un objeto con estado vivo. El orden no importa: se guarda y se restaura por nombre. */
export function liveRegister(sim: Sim, name: string, obj: object, opts: LiveOptions = {}, after?: () => void): void {
  let reg = registries.get(sim);
  if (!reg) {
    reg = new Map();
    registries.set(sim, reg);
    sim.saveHooks.set(LIVE_BLOB, () => liveSerialize(sim));
  }
  reg.set(name, { obj, opts, after });
}

/** Nombres registrados (para pruebas). */
export function liveNames(sim: Sim): string[] {
  return [...(registries.get(sim)?.keys() ?? [])].sort();
}

// ------------------------------------------------------------------ escritura

const enum T {
  Undef = 0,
  Num = 1,
  True = 2,
  False = 3,
  Str = 4,
  Null = 5,
  Typed = 6,
  Arr = 7,
  Obj = 8,
}

type Typed = Int8Array | Uint8Array | Uint8ClampedArray | Int16Array | Uint16Array | Int32Array | Uint32Array | Float32Array | Float64Array;
const TYPED: (new (n: number) => Typed)[] = [Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array];

class Writer {
  buf = new Uint8Array(1 << 12);
  dv = new DataView(this.buf.buffer);
  o = 0;
  need(n: number): void {
    if (this.o + n <= this.buf.length) return;
    let len = this.buf.length * 2;
    while (len < this.o + n) len *= 2;
    const b = new Uint8Array(len);
    b.set(this.buf.subarray(0, this.o));
    this.buf = b;
    this.dv = new DataView(b.buffer);
  }
  u8(v: number): void {
    this.need(1);
    this.buf[this.o++] = v;
  }
  u32(v: number): void {
    this.need(4);
    this.dv.setUint32(this.o, v, true);
    this.o += 4;
  }
  f64(v: number): void {
    this.need(8);
    this.dv.setFloat64(this.o, v, true);
    this.o += 8;
  }
  str(s: string): void {
    const b = new TextEncoder().encode(s);
    this.u32(b.length);
    this.need(b.length);
    this.buf.set(b, this.o);
    this.o += b.length;
  }
  bytes(b: Uint8Array): void {
    this.u32(b.length);
    this.need(b.length);
    this.buf.set(b, this.o);
    this.o += b.length;
  }
}

const isPlain = (v: object) => {
  const p = Object.getPrototypeOf(v);
  return p === Object.prototype || p === null;
};

function writeValue(w: Writer, v: unknown, path: string, opts: LiveOptions | undefined, deep: boolean): void {
  if (v === undefined) return w.u8(T.Undef);
  if (v === null) return w.u8(T.Null);
  if (typeof v === "number") {
    w.u8(T.Num);
    return w.f64(v);
  }
  if (typeof v === "boolean") return w.u8(v ? T.True : T.False);
  if (typeof v === "string") {
    w.u8(T.Str);
    return w.str(v);
  }
  if (ArrayBuffer.isView(v)) {
    const k = TYPED.findIndex((c) => v instanceof c);
    if (k < 0) throw new Error(`Estado vivo: tipo de arreglo no soportado en ${path}.`);
    w.u8(T.Typed);
    w.u8(k);
    w.bytes(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
    return;
  }
  if (Array.isArray(v)) {
    w.u8(T.Arr);
    w.u32(v.length);
    for (let i = 0; i < v.length; i++) writeValue(w, v[i], `${path}[${i}]`, undefined, false);
    return;
  }
  if (typeof v === "object" && (deep || isPlain(v))) {
    writeObject(w, v as Record<string, unknown>, path, opts ?? {});
    return;
  }
  throw new Error(`Estado vivo: ${path} no se sabe guardar (declararlo en refs, deep o skip).`);
}

function writeObject(w: Writer, obj: Record<string, unknown>, path: string, opts: LiveOptions): void {
  const keys = Object.keys(obj).filter((k) => {
    if (opts.refs?.includes(k) || opts.skip?.includes(k)) return false;
    return typeof obj[k] !== "function";
  });
  w.u8(T.Obj);
  w.u32(keys.length);
  for (const k of keys) {
    w.str(k);
    const v = obj[k];
    const deep = !!opts.deep?.includes(k);
    if (!deep && v && typeof v === "object" && !ArrayBuffer.isView(v) && !Array.isArray(v) && !isPlain(v))
      throw new Error(`Estado vivo: ${path}.${k} es una instancia de clase (declararla en refs o deep).`);
    writeValue(w, v, `${path}.${k}`, opts.nested?.[k], deep);
  }
}

/** El bloque "vivo": magia, versión y, por nombre (en orden), el objeto registrado. */
export function liveSerialize(sim: Sim): ArrayBuffer {
  const reg = registries.get(sim);
  const w = new Writer();
  w.u32(LIVE_MAGIC);
  w.u32(LIVE_VERSION);
  const names = reg ? [...reg.keys()].sort() : [];
  w.u32(names.length);
  for (const n of names) {
    const e = reg!.get(n)!;
    w.str(n);
    writeObject(w, e.obj as Record<string, unknown>, n, e.opts);
  }
  return w.buf.slice(0, w.o).buffer;
}

// ------------------------------------------------------------------ lectura

class Reader {
  dv: DataView;
  u: Uint8Array;
  o = 0;
  constructor(buf: ArrayBuffer) {
    this.dv = new DataView(buf);
    this.u = new Uint8Array(buf);
  }
  need(n: number): void {
    if (this.o + n > this.u.length) throw new Error("Estado vivo truncado.");
  }
  u8(): number {
    this.need(1);
    return this.u[this.o++];
  }
  u32(): number {
    this.need(4);
    const v = this.dv.getUint32(this.o, true);
    this.o += 4;
    return v;
  }
  f64(): number {
    this.need(8);
    const v = this.dv.getFloat64(this.o, true);
    this.o += 8;
    return v;
  }
  str(): string {
    const n = this.u32();
    this.need(n);
    const s = new TextDecoder().decode(this.u.subarray(this.o, this.o + n));
    this.o += n;
    return s;
  }
}

/** Valor leído: primitivo, arreglo tipado nuevo, arreglo, u objeto plano (mapa campo → valor). */
type Val = unknown;
const OBJ = Symbol("obj");
interface ObjVal {
  [OBJ]: true;
  fields: [string, Val][];
}

function readValue(r: Reader): Val {
  const t = r.u8();
  switch (t) {
    case T.Undef:
      return undefined;
    case T.Null:
      return null;
    case T.Num:
      return r.f64();
    case T.True:
      return true;
    case T.False:
      return false;
    case T.Str:
      return r.str();
    case T.Typed: {
      const C = TYPED[r.u8()];
      if (!C) throw new Error("Estado vivo: tipo de arreglo desconocido.");
      const n = r.u32();
      r.need(n);
      const bytes = r.u.slice(r.o, r.o + n);
      r.o += n;
      const per = (C as unknown as { BYTES_PER_ELEMENT: number }).BYTES_PER_ELEMENT;
      if (n % per) throw new Error("Estado vivo: arreglo dañado.");
      const a = new C(n / per);
      new Uint8Array(a.buffer).set(bytes);
      return a;
    }
    case T.Arr: {
      const n = r.u32();
      const out: Val[] = [];
      for (let i = 0; i < n; i++) out.push(readValue(r));
      return out.map(materialize);
    }
    case T.Obj: {
      const n = r.u32();
      const fields: [string, Val][] = [];
      for (let i = 0; i < n; i++) {
        const k = r.str();
        fields.push([k, readValue(r)]);
      }
      return { [OBJ]: true, fields } as ObjVal;
    }
    default:
      throw new Error("Estado vivo dañado.");
  }
}

const isObjVal = (v: Val): v is ObjVal => !!v && typeof v === "object" && (v as ObjVal)[OBJ] === true;

/** Un objeto leído sin destino: se vuelve un objeto plano nuevo. */
function materialize(v: Val): Val {
  if (!isObjVal(v)) return v;
  const o: Record<string, unknown> = {};
  for (const [k, x] of v.fields) o[k] = materialize(x);
  return o;
}

/**
 * Escribe el objeto leído dentro de `target`, en su lugar. En el objeto registrado (`top`) y en las instancias de
 * clase (módulos de `deep`), las claves que ya no existen en el código se ignoran (AUD4-09: un campo quitado o
 * renombrado no vuelve ni se vuelve a guardar). En los objetos planos de adentro (diccionarios), toda clave leída se
 * escribe.
 */
function applyObject(target: Record<string, unknown>, v: ObjVal, top = false): void {
  const proto = Object.getPrototypeOf(target);
  const strict = top || (proto !== null && proto !== Object.prototype);
  for (const [k, x] of v.fields) {
    if (strict && !(k in target)) continue;
    const cur = target[k];
    if (isObjVal(x)) {
      if (cur && typeof cur === "object" && !Array.isArray(cur) && !ArrayBuffer.isView(cur)) applyObject(cur as Record<string, unknown>, x);
      else target[k] = materialize(x);
    } else if (ArrayBuffer.isView(x)) {
      const t = x as Typed;
      if (ArrayBuffer.isView(cur) && cur.constructor === t.constructor && (cur as Typed).length === t.length) (cur as Typed).set(t);
      else target[k] = t;
    } else if (Array.isArray(x) && Array.isArray(cur)) {
      cur.length = 0;
      for (const e of x) cur.push(e);
    } else target[k] = x;
  }
}

/** Lee y comprueba un bloque "vivo" sin aplicarlo. Lanza Error si está dañado. */
export function parseLiveBlob(buf: ArrayBuffer): Map<string, ObjVal> {
  const r = new Reader(buf);
  if (r.u32() !== LIVE_MAGIC) throw new Error("Estado vivo inválido.");
  const ver = r.u32();
  if (ver !== LIVE_VERSION) throw new Error(`Versión del estado vivo no soportada: ${ver}.`);
  const n = r.u32();
  const out = new Map<string, ObjVal>();
  for (let i = 0; i < n; i++) {
    const name = r.str();
    const v = readValue(r);
    if (!isObjVal(v)) throw new Error("Estado vivo dañado.");
    out.set(name, v);
  }
  if (r.o !== r.u.length) throw new Error("Estado vivo con datos de más.");
  return out;
}

/**
 * Aplica el bloque "vivo" de una partida cargada a los objetos registrados (al final de registerSystems).
 * Devuelve false si la partida no tenía bloque (partida vieja: se carga como antes).
 */
export function liveRestore(sim: Sim, parsed?: Map<string, ObjVal>): boolean {
  const blob = sim.restoreBlobs?.[LIVE_BLOB];
  if (!blob && !parsed) return false;
  const data = parsed ?? parseLiveBlob(blob!);
  if (blob) delete sim.restoreBlobs![LIVE_BLOB];
  const reg = registries.get(sim);
  if (reg)
    for (const [name, e] of reg) {
      const v = data.get(name);
      if (v) applyObject(e.obj as Record<string, unknown>, v, true);
    }
  if (reg) for (const e of reg.values()) e.after?.();
  return true;
}

/**
 * Fase 6c-3, tajada 3 ("tomar tierra", marco/remapeo.ts): el bloque "vivo" como árbol de objetos planos (por nombre),
 * para renumerar sus casillas, y de vuelta a bytes. Leer y escribir sin cambiar nada da los mismos bytes.
 */
export function liveTree(buf: ArrayBuffer): Map<string, Record<string, unknown>> {
  const out = new Map<string, Record<string, unknown>>();
  for (const [k, v] of parseLiveBlob(buf)) out.set(k, materialize(v) as Record<string, unknown>);
  return out;
}

export function liveTreeBytes(tree: Map<string, Record<string, unknown>>): ArrayBuffer {
  const w = new Writer();
  w.u32(LIVE_MAGIC);
  w.u32(LIVE_VERSION);
  w.u32(tree.size);
  for (const [n, o] of tree) {
    w.str(n);
    writeObject(w, o, n, {});
  }
  return w.buf.slice(0, w.o).buffer;
}
