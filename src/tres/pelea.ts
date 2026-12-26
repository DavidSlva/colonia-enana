/**
 * Peleas y monstruos, parte 1: "Golpes que se ven" (2026-12-26; decisión en docs/decisiones.md). PURO: sin three ni
 * DOM, para probarlo. La vista lee lo que la simulación ya decidió en el lance (`ChoqueVista`: quién recibe, el grado,
 * y del canal de la vista quién pega, con qué y dónde) y lo convierte en un guion de acciones con su momento de
 * contacto. Nada de esto decide ni pide azar: los amagos de relleno salen de un hash fijo del lance.
 *
 *  - Cada arma pega distinto: estocada de lanza, mazazo de arriba abajo, hachazo cruzado, tajo de hoja, honda que gira
 *    y puñetazo. Quien recibe reacciona en el instante del contacto: recibe (leve), cae de rodillas (grave), cae de
 *    espaldas o sale despedido (muerte). En el relleno, el otro bloquea con la rodela o esquiva.
 *  - Los tiempos van en ticks de juego (la pausa congela la pose; si cambia la velocidad, se recalcula con el tick).
 *    A 1× y 2×, la coreografía entera repartida en el 70 % del lance; a 4× (o con "peleas cortas"), solo el golpe más
 *    grave del lance; en avance rápido, la pose final sin movimiento.
 *  - Las tablas de poses salen de la propuesta animada (enano.js), traducidas a las articulaciones del colono de hoy
 *    (src/tres/modelos/colono.ts): el cuerpo entero se inclina y gira; los brazos, piernas, cabeza y arma, en X.
 */
import type { ArmaGolpe, ChoqueVista, SitioGolpe } from "../core/protocol";

/** Ticks de un lance (`TICKS_POR_HORA` de core/guerra/api.ts; la prueba lo compara). */
export const LANCE_TICKS = 50;
/** Ticks por segundo a 1× (`BASE_TPS`). */
export const TPS_BASE = 10;

/** Una pose: ángulos en radianes. inc: el cuerpo adelante (+) o atrás; tw: giro del tronco (se suma al rumbo); dy: baja
 *  la cadera; pI/pD piernas y aI/aD brazos (− adelante); punta: hacia dónde apunta el arma (0 arriba, π/2 al frente);
 *  cab: la cabeza; cae: el cuerpo entero (− de espaldas); sal: se levanta del suelo; dz, dx: paso adelante y de lado. */
export interface PoseP { inc: number; tw: number; dy: number; pI: number; pD: number; aI: number; aD: number; punta: number; cab: number; cae: number; sal: number; dz: number; dx: number }
export const CAMPOS = ["inc", "tw", "dy", "pI", "pD", "aI", "aD", "punta", "cab", "cae", "sal", "dz", "dx"] as const;
export const GUARDIA: Readonly<PoseP> = { inc: 0.12, tw: 0.25, dy: -0.03, pI: -0.32, pD: 0.34, aI: -1.0, aD: -0.55, punta: 1.28, cab: 0, cae: 0, sal: 0, dz: 0, dx: 0 };
const DURO = { inc: 0.34, dy: -0.09, pI: -0.6, pD: 0.62 };

export type AccionId = "amago" | "lanzazo" | "mazazo" | "hachazo" | "tajo" | "honda" | "punio" | "bloquea" | "esquiva" | "recibe" | "rodilla" | "cae" | "vuela" | "embiste" | "huye";
type Clave = [number, Partial<PoseP>, ("g" | "e")?];
export interface Accion { ms: number; en: number; fin?: boolean; k: Clave[] }

/** Las acciones: ms de punta a punta, `en` (parte del tiempo en que toca) y sus claves. fin: se queda en la última. */
export const ACCION: Record<AccionId, Accion> = {
  amago: { ms: 700, en: 0.45, k: [[0, {}], [0.45, { inc: 0.28, aD: -0.8, dz: 0.12, dy: -0.06 }], [1, {}]] },
  lanzazo: { ms: 850, en: 0.44, k: [[0, {}], [0.28, { tw: 0.75, inc: -0.05, aD: 0.75, dz: -0.12, dy: -0.06, punta: 1.5 }], [0.44, { tw: -0.35, inc: 0.42, aD: -1.45, dz: 0.34, dy: -0.1, pI: -0.75, pD: 0.7, punta: 1.44 }, "g"], [0.6, { tw: -0.3, inc: 0.38, aD: -1.35, dz: 0.3, dy: -0.09, pI: -0.7, pD: 0.65, punta: 1.46 }], [1, {}]] },
  mazazo: { ms: 1100, en: 0.5, k: [[0, {}], [0.34, { inc: -0.28, tw: 0.5, aD: -2.85, punta: -0.9, dy: 0.02, dz: -0.08, cab: -0.2 }], [0.5, { inc: 0.62, tw: -0.4, aD: -1.25, punta: 1.35, dz: 0.3, dy: -0.12, pI: -0.7, pD: 0.6 }, "g"], [0.68, { inc: 0.58, tw: -0.38, aD: -0.95, punta: 1.8, dz: 0.28, dy: -0.12, pI: -0.65, pD: 0.55 }], [1, {}]] },
  hachazo: { ms: 1000, en: 0.5, k: [[0, {}], [0.32, { inc: -0.12, tw: 1.15, aD: -2.3, punta: -0.4, dz: -0.05 }], [0.5, { inc: 0.42, tw: -0.85, aD: -1.05, punta: 1.4, dz: 0.3, dy: -0.1, pI: -0.7, pD: 0.6 }, "g"], [0.7, { inc: 0.4, tw: -1.0, aD: -0.75, punta: 1.8, dz: 0.28, dy: -0.1, pI: -0.65, pD: 0.55 }], [1, {}]] },
  tajo: { ms: 760, en: 0.46, k: [[0, {}], [0.28, { tw: 0.95, aD: -1.9, punta: 0.1, inc: 0 }], [0.46, { tw: -0.7, aD: -1.3, punta: 1.3, inc: 0.32, dz: 0.28, dy: -0.07, pI: -0.6, pD: 0.55 }, "g"], [0.62, { tw: -0.95, aD: -1.0, punta: 1.7, inc: 0.3, dz: 0.26, pI: -0.6, pD: 0.55 }], [1, {}]] },
  honda: { ms: 1300, en: 0.72, k: [[0, {}], [0.15, { tw: 0.5, aD: -2.9, punta: 0 }], [0.6, { tw: 0.75, aD: -2.9, inc: -0.18, punta: 0 }], [0.72, { tw: -0.6, aD: -1.3, inc: 0.4, dz: 0.18, pI: -0.6, pD: 0.5, punta: 1.6 }, "g"], [0.82, { tw: -0.6, aD: -1.0, inc: 0.36, dz: 0.16, pI: -0.5, pD: 0.4 }], [1, {}]] },
  punio: { ms: 560, en: 0.42, k: [[0, {}], [0.24, { tw: 0.8, aD: 0.7, inc: 0 }], [0.42, { tw: -0.75, aD: -1.65, inc: 0.3, dz: 0.24, pI: -0.5, pD: 0.5 }, "g"], [0.6, { tw: -0.6, aD: -1.4, inc: 0.26, dz: 0.2 }], [1, {}]] },
  bloquea: { ms: 800, en: 0.3, k: [[0, {}], [0.22, { ...DURO, aI: -1.75, tw: -0.35, cab: 0.25 }], [0.34, { ...DURO, inc: 0.12, aI: -1.35, tw: -0.45, dz: -0.24, cab: 0.3 }, "g"], [0.62, { ...DURO, aI: -1.65, tw: -0.3, dz: -0.18 }], [1, {}]] },
  esquiva: { ms: 780, en: 0.32, k: [[0, {}], [0.3, { inc: 0.2, dx: -0.42, dy: -0.12, pI: -0.5, pD: 0.2, aI: -0.5, tw: 0.35 }, "g"], [0.55, { inc: 0.18, dx: -0.42, dy: -0.1, aI: -0.7, tw: 0.2 }], [1, {}]] },
  recibe: { ms: 700, en: 0, k: [[0, {}], [0.14, { inc: -0.42, tw: 0.75, dz: -0.2, cab: -0.35, aI: -0.3, aD: 0.1 }, "g"], [0.45, { inc: -0.1, tw: 0.4, dz: -0.26, dy: -0.08 }], [1, { dz: 0 }]] },
  rodilla: { ms: 900, en: 0, fin: true, k: [[0, {}], [0.16, { inc: -0.4, tw: 0.8, dz: -0.24, cab: -0.35 }, "g"], [0.6, { inc: 0.45, dy: -0.15, pI: -1.35, pD: 0.75, aI: -0.95, aD: -0.5, dz: -0.3, cab: 0.35, punta: 0.2 }], [1, { inc: 0.38, dy: -0.15, pI: -1.35, pD: 0.75, aI: -0.95, aD: -0.55, dz: -0.3, cab: 0.3, punta: 0.15 }]] },
  cae: { ms: 900, en: 0, fin: true, k: [[0, {}], [0.16, { inc: -0.35, tw: 0.9, cab: -0.4, dz: -0.2, aI: -1.6, aD: -1.2, sal: 0.05 }, "g"], [0.52, { cae: -1.25, inc: -0.1, dz: -0.4, sal: 0.14, aI: -1.2, aD: -1.0, pI: -0.8, pD: -0.3, punta: 0.3 }, "e"], [0.62, { cae: -1.5, dz: -0.45, sal: 0.13, aI: -0.4, aD: -0.4, pI: -0.5, pD: -0.1, punta: 0.1 }], [0.76, { cae: -1.46, dz: -0.45, sal: 0.17, aI: -0.3, aD: -0.3, pI: -0.35, punta: 0.1 }], [1, { cae: -1.54, inc: 0, tw: 0.1, dz: -0.45, sal: 0.13, aI: -0.2, aD: -0.2, pI: -0.18, pD: 0, punta: 0.1, cab: 0 }]] },
  vuela: { ms: 1100, en: 0, fin: true, k: [[0, {}], [0.1, { inc: 0.5, cab: 0.4 }, "g"], [0.4, { cae: -1.0, sal: 0.95, dz: -0.7, aI: -1.6, aD: -2, pI: -0.9, pD: -0.2 }], [0.62, { cae: -1.5, sal: 0.12, dz: -1.15, aI: -0.4, aD: -0.4, pI: -0.6 }, "e"], [0.74, { cae: -1.42, sal: 0.2, dz: -1.3, aI: -0.4, aD: -0.4, pI: -0.4 }], [1, { cae: -1.54, inc: 0, sal: 0.13, dz: -1.4, aI: -0.2, aD: -0.2, pI: -0.2, pD: 0 }]] },
  // La bestia del choque (la figura de hoy: todo el cuerpo): se agacha, salta encima y vuelve.
  embiste: { ms: 900, en: 0.5, k: [[0, {}], [0.3, { dz: -0.15, dy: -0.06, inc: 0.2 }], [0.5, { dz: 0.55, sal: 0.14, inc: -0.1 }, "g"], [0.7, { dz: 0.42, sal: 0.02 }], [1, {}]] },
  // La huida: corre hacia atrás (el rumbo lo da quien llama).
  huye: { ms: 600, en: 0, fin: true, k: [[0, {}], [1, { inc: 0.3, aI: -0.6, aD: 0.5, punta: 0.6, cab: 0.1 }]] },
};

export const lim = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
const suave = (q: number) => q * q * (3 - 2 * q);

/** Pose de una acción en `k` (0..1). Escribe en `out`. */
export function poseAccion(n: AccionId, k: number, out: PoseP): PoseP {
  const L = ACCION[n].k;
  let i = 1;
  while (i < L.length - 1 && k > L[i][0]) i++;
  const [a, pa] = L[i - 1], [b, pb, m] = L[i];
  const q = lim((k - a) / (b - a || 1));
  const w = m === "g" ? 1 - (1 - q) ** 2.4 : m === "e" ? q * q : suave(q);
  for (const c of CAMPOS) {
    const x = pa[c] ?? GUARDIA[c], y = pb[c] ?? GUARDIA[c];
    out[c] = x + (y - x) * w;
  }
  return out;
}
export function mezclaPose(a: PoseP, b: PoseP, w: number, out: PoseP): PoseP {
  for (const c of CAMPOS) out[c] = a[c] + (b[c] - a[c]) * w;
  return out;
}
/** Guardia que respira (t en segundos, f la fase de cada uno). */
export function guardia(t: number, f: number, out: PoseP): PoseP {
  Object.assign(out, GUARDIA);
  const s = Math.sin(t * 2.4 + f);
  out.inc += 0.03 * s; out.dy -= 0.02 * s; out.aD += 0.05 * Math.sin(t * 2.4 + f + 1);
  return out;
}
/** El que ganó: alza el arma y grita. */
export function grito(t: number, f: number, out: PoseP): PoseP {
  Object.assign(out, GUARDIA, { inc: -0.2, tw: 0, aD: -2.75 + 0.18 * Math.sin(t * 9 + f), aI: -2.4, punta: 0.1, cab: -0.35, pI: -0.2, pD: 0.2, sal: 0.04 * Math.abs(Math.sin(t * 9 + f)) });
  return out;
}

/** El movimiento del que pega, según el arma (una herramienta de golpe pega como maza). */
export function accionDeArma(arma: ArmaGolpe): AccionId {
  switch (arma) {
    case "lanza": return "lanzazo";
    case "maza": return "mazazo";
    case "hacha": return "hachazo";
    case "espada": return "tajo";
    case "honda": return "honda";
    case "garra": case "mordida": return "embiste";
    default: return "punio";
  }
}
/** La reacción del que recibe: leve, recibe; grave, de rodillas; muerte, cae de espaldas (o sale despedido por un
 *  mazazo, una embestida o un golpe en la cabeza con algo pesado). */
export function reaccion(grado: "leve" | "grave" | "muerte", arma: ArmaGolpe, sitio: SitioGolpe): AccionId {
  if (grado === "leve") return "recibe";
  if (grado === "grave") return "rodilla";
  return arma === "maza" || arma === "garra" || (arma === "hacha" && sitio === "cabeza") ? "vuela" : "cae";
}

// ------------------------------------------------------------------------------------------------- el guion

/** Quien pelea: los nuestros por su agente (≥ 0); los de ellos, −1 − ranura (ranura de la capa de defensa; los que caen
 *  en este lance van en ranuras FANTASMA + m). */
export const FANTASMA = 100;
export const claveEnemigo = (ranura: number): number => -1 - ranura;
export const ranuraDe = (clave: number): number => -1 - clave;

export type Resultado = "leve" | "grave" | "muerte" | "bloquea" | "esquiva";
/** Una acción de un actor: `toca` es el tick del contacto (o del inicio, si la acción toca al 0 %). */
export interface Paso { actor: number; acc: AccionId; toca: number; otro: number; real: boolean; res?: Resultado; sitio?: SitioGolpe; fac: number }
export interface Guion { pasos: Paso[]; porActor: Map<number, Paso[]>; modo: Modo; inicio: number }
export type Modo = "completa" | "corta" | "fija";

/** El modo según la velocidad: a 1× y 2× entera; a 4×, solo el golpe decisivo; más rápido, pose fija. */
export function modoDe(tps: number, cortas: boolean): Modo {
  if (tps > 4 * TPS_BASE) return "fija";
  if (tps > 2 * TPS_BASE || cortas) return "corta";
  return "completa";
}
/** Duración de una acción en ticks a esta velocidad. */
export const ticksDe = (acc: AccionId, tps: number, fac = 1): number => (ACCION[acc].ms / 1000) * tps * fac;
/** Tick en que empieza el paso (alinea el momento en que toca con `toca`). */
export const inicioPaso = (p: Paso, tps: number): number => p.toca - ACCION[p.acc].en * ticksDe(p.acc, tps, p.fac);

/** Lo que el guion necesita saber de los que pelean. */
export interface Plantel {
  /** Los nuestros que siguen de pie al empezar el lance (y su arma, para el relleno; `rodela`: bloquea). */
  nuestros: { a: number; arma: ArmaGolpe; rodela: boolean }[];
  /** Ranuras de ellos dibujadas con cuerpo (vivas al terminar el lance). */
  ellos: number[];
  /** Arma de ellos (lanza; la bestia, garra). */
  armaEllos: ArmaGolpe;
  /** Dónde está cada uno (X, Z del mundo), para elegir con quién se cruza el relleno. */
  donde(clave: number): [number, number] | null;
}

const GRAVEDAD = { leve: 1, grave: 2, muerte: 3 } as const;
const hash = (a: number, b: number, c: number): number => {
  let x = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b) ^ Math.imul((c | 0) + 0x165667b1, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d) >>> 0; x ^= x >>> 12;
  return x >>> 0;
};

/**
 * Arma el guion de un lance. Los golpes reales van en el orden del núcleo, primero los leves y después los que caen
 * (alternando lados), con el contacto repartido en el 70 % del lance; nadie hace dos cosas a la vez (si choca, se corre
 * más tarde). El relleno (solo en "completa"): cada uno, a su hora fija por hash, amaga o tira su golpe y el otro
 * bloquea (con rodela) o esquiva, si los dos están libres.
 */
export function armarGuion(ch: ChoqueVista, pl: Plantel, tps: number, modo: Modo): Guion {
  const T0 = ch.inicio, D = LANCE_TICKS;
  const pasos: Paso[] = [];
  const ocupado = new Map<number, [number, number][]>();
  const caido = new Map<number, number>(); // actor → tick desde el que está en el suelo
  const libre = (a: number, t0: number, t1: number) => {
    const c = caido.get(a);
    if (c !== undefined && t1 >= c) return false;
    for (const [x, y] of ocupado.get(a) ?? []) if (t0 < y && t1 > x) return false;
    return true;
  };
  const poner = (p: Paso) => {
    pasos.push(p);
    const t0 = inicioPaso(p, tps), t1 = t0 + ticksDe(p.acc, tps, p.fac);
    let o = ocupado.get(p.actor);
    if (!o) ocupado.set(p.actor, (o = []));
    o.push([t0, t1]);
    if (ACCION[p.acc].fin) caido.set(p.actor, p.toca);
  };
  // Los golpes reales: quién pega (clave) y quién recibe.
  type Real = { atk: number; vic: number; arma: ArmaGolpe; grado: "leve" | "grave" | "muerte"; sitio: SitioGolpe; t?: number };
  const reales: Real[] = [];
  let fantasma = 0;
  const unEnemigo = (ix: number, k: number) => (ix >= 0 ? claveEnemigo(ix) : pl.ellos.length ? claveEnemigo(pl.ellos[k % pl.ellos.length]) : ch.bajasLance ? claveEnemigo(FANTASMA) : null);
  ch.golpes.forEach((g, k) => {
    if (g.bando === 0) {
      if (g.a < 0) return;
      const atk = unEnemigo(g.ix, k);
      if (atk === null) return;
      reales.push({ atk, vic: g.a, arma: g.arma, grado: g.grado, sitio: g.sitio, t: g.t });
    } else {
      const vic = g.grado !== "leve" ? claveEnemigo(FANTASMA + fantasma++) : unEnemigo(g.ix, k);
      if (vic === null || g.deAg < 0) return;
      reales.push({ atk: g.deAg, vic, arma: g.arma, grado: g.grado, sitio: g.sitio, t: g.t });
    }
  });
  if (modo === "fija") {
    // Avance rápido: los que caen, ya en el suelo; nadie se mueve.
    for (const r of reales) if (r.grado !== "leve") poner({ actor: r.vic, acc: reaccion(r.grado, r.arma, r.sitio), toca: T0 - 10 * D, otro: r.atk, real: true, res: r.grado, sitio: r.sitio, fac: 1 });
    return cerrar(pasos, modo, T0);
  }
  if (modo === "corta") {
    // Solo el golpe más grave (el primero de los más graves); los demás que caen, a la vez y sin su golpe.
    let mejor = -1;
    reales.forEach((r, i) => { if (mejor < 0 || GRAVEDAD[r.grado] > GRAVEDAD[reales[mejor].grado]) mejor = i; });
    const toca = T0 + D * 0.5;
    reales.forEach((r, i) => {
      if (i === mejor) {
        const acc = accionDeArma(r.arma);
        // A 4× el lance dura 1,25 s: la acción entra entera (si no, se acorta para que quepa en el lance).
        const fac = Math.min(1, (D * 0.5) / Math.max(1e-6, ACCION[acc].en * ticksDe(acc, tps)), (D * 0.5) / Math.max(1e-6, (1 - ACCION[acc].en) * ticksDe(acc, tps)));
        poner({ actor: r.atk, acc, toca, otro: r.vic, real: true, res: r.grado, sitio: r.sitio, fac });
        const rea = reaccion(r.grado, r.arma, r.sitio);
        poner({ actor: r.vic, acc: rea, toca, otro: r.atk, real: true, res: r.grado, sitio: r.sitio, fac: ACCION[rea].fin ? 1 : Math.min(1, (D * 0.5) / Math.max(1e-6, ticksDe(rea, tps))) });
      } else if (r.grado !== "leve" && libre(r.vic, toca, toca + 1)) {
        poner({ actor: r.vic, acc: reaccion(r.grado, r.arma, r.sitio), toca: toca + 2 + (i % 5), otro: r.atk, real: true, res: r.grado, sitio: r.sitio, fac: 1 });
      }
    });
    return cerrar(pasos, modo, T0);
  }
  // Completa: leves primero, después los que caen; en cada grupo, alternando los lados.
  const orden = (xs: Real[]) => {
    const a = xs.filter((r) => r.atk >= 0), b = xs.filter((r) => r.atk < 0), out: Real[] = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) { if (b[i]) out.push(b[i]); if (a[i]) out.push(a[i]); }
    return out;
  };
  const lista = [...orden(reales.filter((r) => r.grado === "leve")), ...orden(reales.filter((r) => r.grado !== "leve"))];
  const n = lista.length;
  lista.forEach((r, k) => {
    const acc = accionDeArma(r.arma);
    const dur = ticksDe(acc, tps), en = ACCION[acc].en;
    // La guerra, parte 1: el golpe de la batalla de verdad toca en su tick (más lo que tarda en levantar el arma).
    let toca = r.t !== undefined ? Math.max(T0 + 1, r.t + en * dur) : T0 + D * (0.15 + (0.7 * (k + 0.5)) / Math.max(1, n));
    const tope = T0 + D * 0.92;
    while (toca < tope && !(libre(r.atk, toca - en * dur, toca + (1 - en) * dur) && libre(r.vic, toca, toca + 1))) toca += 1;
    if (toca >= tope) toca = Math.min(tope, T0 + D * (0.15 + (0.7 * (k + 0.5)) / Math.max(1, n)));
    // Lo que queda del lance: si no cabe entero, se apura (nunca pasa al lance siguiente).
    const resta = T0 + D - toca, rea = reaccion(r.grado, r.arma, r.sitio);
    const fa = Math.min(1, resta / Math.max(1e-6, (1 - en) * dur));
    const fr = ACCION[rea].fin ? 1 : Math.min(1, resta / Math.max(1e-6, ticksDe(rea, tps)));
    poner({ actor: r.atk, acc, toca, otro: r.vic, real: true, res: r.grado, sitio: r.sitio, fac: fa });
    poner({ actor: r.vic, acc: rea, toca, otro: r.atk, real: true, res: r.grado, sitio: r.sitio, fac: fr });
  });
  // El relleno: amagos y golpes parados.
  const todos: { c: number; arma: ArmaGolpe; rodela: boolean }[] = [
    ...pl.nuestros.map((x) => ({ c: x.a, arma: x.arma, rodela: x.rodela })),
    ...pl.ellos.map((r) => ({ c: claveEnemigo(r), arma: r === 0 && pl.armaEllos === "lanza" ? ("hacha" as ArmaGolpe) : pl.armaEllos, rodela: false })),
    ...Array.from({ length: Math.min(ch.bajasLance, 8) }, (_, m) => ({ c: claveEnemigo(FANTASMA + m), arma: pl.armaEllos, rodela: false })),
  ];
  const cerca = (c: number): number | null => {
    const p = pl.donde(c);
    if (!p) return null;
    let mejor: number | null = null, dm = Infinity;
    for (const o of todos) {
      if ((o.c >= 0) === (c >= 0)) continue;
      const q = pl.donde(o.c);
      if (!q) continue;
      const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
      if (d < dm) (dm = d), (mejor = o.c);
    }
    return mejor;
  };
  const rodelaDe = new Map(todos.map((o) => [o.c, o.rodela]));
  for (let vuelta = 0; vuelta < 2; vuelta++)
    for (const o of todos) {
      const h = hash(T0, o.c, vuelta);
      const vic = cerca(o.c);
      if (vic === null) continue;
      const acc: AccionId = h % 100 < 30 ? "amago" : accionDeArma(o.arma);
      const toca = T0 + D * (0.06 + 0.86 * ((h >>> 8) % 1000) / 1000);
      const dur = ticksDe(acc, tps), en = ACCION[acc].en;
      const par: AccionId = rodelaDe.get(vic) || (h >>> 20) % 3 === 0 ? "bloquea" : "esquiva";
      const pd = ticksDe(par, tps), pen = ACCION[par].en;
      if (toca - en * dur < T0 || toca + (1 - en) * dur > T0 + D || toca - pen * pd < T0 || toca + (1 - pen) * pd > T0 + D || !libre(o.c, toca - en * dur, toca + (1 - en) * dur) || !libre(vic, toca - pen * pd, toca + (1 - pen) * pd)) continue;
      poner({ actor: o.c, acc, toca, otro: vic, real: false, res: par, fac: 1 });
      if (acc !== "amago") poner({ actor: vic, acc: par, toca, otro: o.c, real: false, res: par, fac: 1 });
    }
  return cerrar(pasos, modo, T0);
}

function cerrar(pasos: Paso[], modo: Modo, inicio: number): Guion {
  pasos.sort((a, b) => a.toca - b.toca);
  const porActor = new Map<number, Paso[]>();
  for (const p of pasos) {
    let l = porActor.get(p.actor);
    if (!l) porActor.set(p.actor, (l = []));
    l.push(p);
  }
  return { pasos, porActor, modo, inicio };
}

/** Lo que hace un actor en el tick T: la acción en curso (o la que quedó, si es de las que se quedan) y su avance. */
export interface Momento { paso: Paso | null; k: number; desde: number }
export function momento(g: Guion, actor: number, T: number, tps: number, out: Momento): Momento {
  out.paso = null; out.k = 0; out.desde = 0;
  const l = g.porActor.get(actor);
  if (!l) return out;
  for (let i = l.length - 1; i >= 0; i--) {
    const p = l[i], t0 = inicioPaso(p, tps);
    if (t0 > T) continue;
    const dur = Math.max(1e-6, ticksDe(p.acc, tps, p.fac));
    const k = (T - t0) / dur;
    if (k <= 1 || ACCION[p.acc].fin) { out.paso = p; out.k = lim(k); out.desde = t0; }
    else { out.paso = null; out.k = (T - t0 - dur) / Math.max(1e-6, 0.2 * tps); out.desde = t0 + dur; } // vuelve a la guardia en 0,2 s
    return out;
  }
  return out;
}

/** El tick de la vista entre dos fotos: avanza con el reloj a la velocidad del juego, quieto en pausa. */
export class RelojPelea {
  private tick = -1;
  private t = 0;
  ahora(tickFoto: number, pausa: boolean, tps: number, ms: number): number {
    if (tickFoto !== this.tick) { this.tick = tickFoto; this.t = ms; }
    if (pausa) return tickFoto;
    // Entre fotos, como mucho medio segundo de juego (si el worker se atrasa, no se adelanta la pelea).
    return tickFoto + Math.min(((ms - this.t) / 1000) * tps, tps * 0.5);
  }
}

// --------------------------------------------------------------------------------------- la demo (`?demo=pelea`)

/**
 * La pelea de ejemplo de `?demo=pelea` (solo vista: no toca la partida). Cinco nuestros, cada uno con un arma (lanza,
 * maza, hacha, hoja y a mano), contra uno de ellos. Ciclo de cuatro lances: golpes parados y leves; el de la maza cae
 * de rodillas; el enemigo cae y, en el ciclo siguiente, el enemigo gana y los nuestros huyen. Devuelve el choque del
 * tick T (como lo mandaría el worker) y, entre ciclos, el fin con la huida.
 */
export const DEMO_ARMAS: readonly ArmaGolpe[] = ["lanza", "maza", "hacha", "espada", "punos"];
export const DEMO_LANCES = 4;
/** Agentes de la demo: altos, para no chocar con los de la partida (los nuestros son >= 0; los de ellos, < 0). */
export const DEMO_ID = 30000;
export function choqueDemo(T: number, x: number, y: number, z: number): ChoqueVista & { fin?: "nosotros" | "ellos" | null } {
  const ciclo = Math.floor(T / ((DEMO_LANCES + 1) * LANCE_TICKS));
  const dentro = T - ciclo * (DEMO_LANCES + 1) * LANCE_TICKS;
  const lance = Math.min(DEMO_LANCES, Math.floor(dentro / LANCE_TICKS) + 1);
  const inicio = ciclo * (DEMO_LANCES + 1) * LANCE_TICKS + (lance - 1) * LANCE_TICKS;
  const ganan = ciclo % 2 === 0; // los ciclos pares ganan los nuestros
  type G = ChoqueVista["golpes"][number];
  const g = (bando: 0 | 1, k: number, grado: G["grado"], sitio: G["sitio"]): G => ({
    a: bando === 0 ? DEMO_ID + k : -1, bando, grado, nombre: "", de: "", deAg: bando === 1 ? DEMO_ID + k : -1, ix: bando === 0 || grado === "leve" ? 0 : -1,
    arma: bando === 1 ? DEMO_ARMAS[k] : "lanza", sitio,
  });
  let golpes: G[];
  const off = ciclo % 5; // cada ciclo, otros abren
  const q = (k: number) => (k + off) % 5;
  if (lance === 1) golpes = [g(1, q(0), "leve", "brazo"), g(0, q(1), "leve", "cabeza"), g(1, q(2), "leve", "torso")];
  else if (lance === 2) golpes = [g(1, q(3), "leve", "pierna"), g(0, q(4), "leve", "brazo"), g(1, q(4), "leve", "cabeza")];
  else if (lance === 3) golpes = [g(1, q(1), "leve", "cabeza"), g(0, q(2), "grave", "pierna")];
  else golpes = ganan ? [g(0, q(3), "leve", "brazo"), g(1, q(0), "muerte", "torso")] : [g(1, q(3), "leve", "brazo"), g(0, q(4), "muerte", "cabeza")];
  const caidos: number[] = [];
  if (lance >= 3) caidos.push(DEMO_ID + q(2));
  if (lance === 4 && !ganan) caidos.push(DEMO_ID + q(4));
  const bajasLance = golpes.filter((x) => x.bando === 1 && x.grado !== "leve").length;
  const muerto = lance === 4 && ganan;
  return {
    clave: `demo:${ciclo}:${lance}`, donde: "campo", lance, max: 8,
    ellos: { nombre: "los Rok", clan: 2, n: muerto ? 0 : 1, bajas: muerto ? 1 : 0, bestia: false },
    aguante: [ganan || lance < 4 ? 70 : 0, muerto ? 0 : 60],
    nos: DEMO_ARMAS.map((_, k) => DEMO_ID + k), caidos, frente: [x, y, z], golpes, causas: [], inicio, bajasLance,
    fin: T - inicio >= LANCE_TICKS ? (ganan ? "ellos" : "nosotros") : undefined,
  };
}

// ------------------------------------------------------------------------------- la demo del miedo (`?demo=miedo`)

/**
 * Peleas, parte 8 ("Miedo de verdad"): la pelea de ejemplo de `?demo=miedo` (solo vista). Los mismos cinco contra uno
 * de `?demo=pelea`, pero en el primer lance cae el de la hoja; en el segundo el de las manos vacías (el más temeroso)
 * se hiela y se cubre; en el tercero sigue helado, recibe un golpe sin esquivar y el de la maza huye hacia atrás; en el
 * cuarto los que quedan ganan. Devuelve el choque del tick T y `huyoT`, el tick en que empezó la huida (para que el que
 * huyó siga lejos en los lances siguientes).
 */
export const DEMO_MIEDO_HELADO = DEMO_ID + 4, DEMO_MIEDO_HUYE = DEMO_ID + 1;
export function choqueDemoMiedo(T: number, x: number, y: number, z: number): ChoqueVista & { fin?: "nosotros" | "ellos" | null; huyoT?: number } {
  const ciclo = Math.floor(T / ((DEMO_LANCES + 1) * LANCE_TICKS));
  const base = ciclo * (DEMO_LANCES + 1) * LANCE_TICKS;
  const lance = Math.min(DEMO_LANCES, Math.floor((T - base) / LANCE_TICKS) + 1);
  const inicio = base + (lance - 1) * LANCE_TICKS;
  type G = ChoqueVista["golpes"][number];
  const g = (bando: 0 | 1, k: number, grado: G["grado"], sitio: G["sitio"]): G => ({
    a: bando === 0 ? DEMO_ID + k : -1, bando, grado, nombre: "", de: "", deAg: bando === 1 ? DEMO_ID + k : -1, ix: bando === 0 || grado === "leve" ? 0 : -1,
    arma: bando === 1 ? DEMO_ARMAS[k] : "lanza", sitio,
  });
  const golpes: G[] =
    lance === 1 ? [g(1, 0, "leve", "brazo"), g(0, 3, "grave", "pierna")]
      : lance === 2 ? [g(1, 2, "leve", "torso"), g(0, 0, "leve", "brazo")]
        : lance === 3 ? [g(0, 4, "leve", "cabeza"), g(1, 2, "leve", "pierna")]
          : [g(1, 0, "muerte", "torso")];
  const huyo = lance >= 3;
  const muerto = lance === 4;
  const nos = DEMO_ARMAS.map((_, k) => DEMO_ID + k).filter((a) => !huyo || a !== DEMO_MIEDO_HUYE);
  return {
    clave: `demo-miedo:${ciclo}:${lance}`, donde: "campo", lance, max: 8,
    ellos: { nombre: "los Rok", clan: 2, n: muerto ? 0 : 1, bajas: muerto ? 1 : 0, bestia: false },
    aguante: [lance >= 3 ? 40 : 70, muerto ? 0 : 60],
    nos, caidos: [DEMO_ID + 3], frente: [x, y, z], golpes, causas: [], inicio, bajasLance: muerto ? 1 : 0,
    miedo: { helados: lance === 2 || lance === 3 ? [DEMO_MIEDO_HELADO] : [], huyen: huyo ? [DEMO_MIEDO_HUYE] : [] },
    huyoT: huyo ? base + 2 * LANCE_TICKS : undefined,
    fin: T - inicio >= LANCE_TICKS ? "ellos" : undefined,
  };
}
