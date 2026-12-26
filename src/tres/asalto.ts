/**
 * Peleas y monstruos, parte 4: "Asaltos y trampas" (2026-12-26; decisión en docs/decisiones.md). PURO: sin three ni
 * DOM, para probarlo. Lee lo que el worker ya manda (`Snapshot.asalto3d`, src/client/asalto-vista.ts) y lo convierte en
 * tiempos y poses. No decide nada ni pide azar: lo que varía sale de un hash fijo.
 *
 *  - EL ARIETE: en el lance contra una boca cerrada, cuatro de ellos con un tronco golpean la puerta (o la barricada)
 *    de 1 a 4 veces, según cuánto aguante perdió en el lance; la puerta tiembla y pierde aguante golpe a golpe y, si
 *    cedió, cae con el último golpe.
 *  - LAS TRAMPAS: la zanja se abre bajo los primeros (dos caen y salen trepando; los demás se echan atrás), el humo sale
 *    de la boca y los que están cerca tosen doblados, y el techo suelto se viene abajo: los puntales se quiebran, caen
 *    piedras y polvo, y los que entraron salen corriendo.
 *  - LA HUIDA: quien se retira se ve ir por su camino casilla a casilla sin saltos; si cedió en el choque, corre,
 *    suelta la lanza y la rodela (quedan un rato en el suelo) y mira atrás.
 * Los tiempos van en ticks de juego (la pausa congela; si cambia la velocidad, se recalcula con el tick). A 1×, 2× y 4×
 * se ve entero; en avance rápido, nada de esto (el estado de la puerta y de los que se van, como hoy). La cámara no se
 * mueve; no hay pausas nuevas; el sonido y el temblor son de la parte 6.
 */
import { GUARDIA, LANCE_TICKS, TPS_BASE, lim, poseAccion, type PoseP } from "./pelea";

export const hash = (a: number, b: number, c: number): number => {
  let x = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b) ^ Math.imul((c | 0) + 0x165667b1, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d) >>> 0; x ^= x >>> 12;
  return x >>> 0;
};
const suave = (q: number) => { const k = lim(q); return k * k * (3 - 2 * k); };

/** ¿Se anima a esta velocidad? En avance rápido (más de 4×) no. */
export const seVe = (tps: number, avance: boolean): boolean => !avance && tps <= 4 * TPS_BASE;

// ------------------------------------------------------------------------------------------------ el ariete

/** Lo que el ariete necesita de la puerta del lance (lo de `AsaltoPuerta`). */
export interface PuertaLance { antes: number; ahora: number; rota: boolean; inicio: number }
/** Ticks de la carrera: se echa atrás ATRAS ticks antes del golpe y arremete en los ARREMETE últimos. */
export const ATRAS = 14, ARREMETE = 4, REBOTA = 5;
/** La puerta que cede tarda CAE ticks en caer. */
export const CAE = 7;

/** Cuántos golpes en el lance: uno por cada 15 puntos perdidos (al menos uno: golpean aunque no le hagan nada). */
export function golpesAriete(p: PuertaLance): number {
  const perdio = Math.max(0, p.antes - p.ahora);
  return Math.max(1, Math.min(4, Math.ceil(perdio / 15)));
}
/** Los ticks en que toca cada golpe, en el 20 al 80 % del lance. */
export function tiemposAriete(p: PuertaLance): number[] {
  const n = golpesAriete(p);
  const out: number[] = [];
  for (let j = 0; j < n; j++) out.push(p.inicio + Math.round(LANCE_TICKS * (n === 1 ? 0.5 : 0.2 + (0.6 * j) / (n - 1))));
  return out;
}

export interface Ariete {
  /** 0 contra la puerta; 1 echado atrás del todo; negativo al rebotar. */
  atras: number;
  /** 1 justo al golpe y baja a 0 en REBOTA ticks (la puerta tiembla, saltan astillas). */
  golpe: number;
  /** Golpes dados hasta ahora y el tick del último (−1 ninguno). */
  dados: number;
  ultimo: number;
  /** Aguante que se ve (0..100): baja con cada golpe. */
  hp: number;
  /** La puerta que cae (0..1), solo si cedió. */
  cae: number;
}
export function arieteEn(T: number, p: PuertaLance): Ariete {
  const ts = tiemposAriete(p);
  let dados = 0, ultimo = -1;
  for (const t of ts) if (T >= t) { dados++; ultimo = t; }
  const prox = ts.find((t) => t > T);
  let atras = 0;
  if (prox !== undefined && prox - T <= ATRAS) {
    const d = prox - T;
    atras = d <= ARREMETE ? (d / ARREMETE) ** 2 : suave((ATRAS - d) / (ATRAS - ARREMETE));
  } else if (prox !== undefined && dados > 0) atras = 0.15;
  const golpe = ultimo >= 0 && T - ultimo < REBOTA ? 1 - (T - ultimo) / REBOTA : 0;
  if (golpe > 0) atras = -0.12 * Math.sin(golpe * Math.PI);
  const n = ts.length;
  const hp = p.antes + ((p.ahora - p.antes) * dados) / n;
  const cae = p.rota && dados === n ? suave((T - ultimo) / CAE) : 0;
  return { atras, golpe, dados, ultimo, hp, cae };
}
/** La pose de quien carga el ariete: agachado, brazos adelante; al arremeter se tira encima. */
export function poseCarga(a: Ariete, fase: number, t: number, out: PoseP): PoseP {
  Object.assign(out, GUARDIA);
  out.inc = 0.35 + 0.2 * Math.max(0, -a.atras) + 0.15 * (a.atras < 0.3 ? 1 - a.atras : 0);
  out.tw = 0;
  out.aI = -1.25;
  out.aD = -1.35;
  out.punta = 0.35;
  out.dy = -0.08;
  const paso = Math.sin(t * 9 + fase) * (a.atras > 0.05 && a.atras < 0.95 ? 0.5 : 0.1);
  out.pI = -0.3 + paso;
  out.pD = 0.3 - paso;
  return out;
}

// ------------------------------------------------------------------------------------------------ las trampas

export type TrampaK = "zanja" | "humo" | "techo";
export interface TrampaLance { k: TrampaK; inicio: number }
/** La zanja: el suelo cede en ABRE ticks; los que caen salen trepando a los SALEN. Radio de los que reaccionan. */
export const ABRE = 4, SALEN = 32, RADIO_ZANJA = 3.5;
/** El humo crece en CRECE ticks, dura el lance y se va en otro. Radio de los que tosen. */
export const CRECE = 10, RADIO_HUMO = 4.5;
/** El techo: los puntales se quiebran en QUIEBRA ticks; las piedras caen entre CAEN0 y CAEN1; el polvo dura POLVO. */
export const QUIEBRA = 4, CAEN0 = 2, CAEN1 = 11, POLVO = 40, CORREN = 30;

export interface TrampaEstado {
  /** Ticks desde que saltó. */
  dt: number;
  /** Zanja: la tapa que cede (0..1); techo: los puntales que caen (0..1). */
  abre: number;
  /** Polvo (0..1 de su vida) o −1. */
  polvo: number;
  /** Humo: cuánto (0..1). */
  humo: number;
  /** Techo: las piedras que caen (0..1). */
  rocas: number;
}
/** La trampa en el tick T (null si todavía no saltó o ya no se ve nada). */
export function trampaEn(T: number, t: TrampaLance): TrampaEstado | null {
  const dt = T - t.inicio;
  if (dt < 0) return null;
  if (t.k === "zanja") {
    if (dt > SALEN + 10) return null;
    return { dt, abre: suave(dt / ABRE), polvo: dt < 16 ? dt / 16 : -1, humo: 0, rocas: 0 };
  }
  if (t.k === "humo") {
    if (dt > 2 * LANCE_TICKS) return null;
    const humo = dt < CRECE ? suave(dt / CRECE) : dt < LANCE_TICKS ? 1 : 1 - suave((dt - LANCE_TICKS) / LANCE_TICKS);
    return { dt, abre: 0, polvo: -1, humo, rocas: 0 };
  }
  if (dt > POLVO + 10) return null;
  return { dt, abre: suave(dt / QUIEBRA), polvo: dt >= 3 && dt < POLVO + 3 ? (dt - 3) / POLVO : -1, humo: 0, rocas: lim((dt - CAEN0) / (CAEN1 - CAEN0)) };
}

/** Lo que hace uno de ellos por una trampa: la acción, su avance, cuánto se hunde y cuánto va hacia la trampa (0..1). */
export interface ReaccionTrampa { acc: "cae" | "rodilla" | "recibe" | "tose" | "huye"; k: number; hunde: number; hacia: number }
/**
 * La reacción del `orden`-ésimo más cercano a la trampa (0 el más cercano), a `d` casillas. La zanja traga a los dos
 * más cercanos (a 2,5 casillas o menos) y asusta a los demás del radio; el humo hace toser a todos los del radio
 * mientras dura; el techo cae sobre los que entraron (la vista los pone: `orden` < 3), que salen corriendo.
 */
export function reaccionTrampa(t: TrampaLance, T: number, orden: number, d: number): ReaccionTrampa | null {
  const dt = T - t.inicio;
  if (dt < 0) return null;
  if (t.k === "zanja") {
    if (d > RADIO_ZANJA) return null;
    if (orden < 2 && d <= 2.5) {
      if (dt > SALEN + 6) return null;
      // Tirado hacia la zanja mientras cede, cae dentro, queda de rodillas hundido y trepa para salir.
      const hacia = suave(dt / (ABRE + 1));
      if (dt < 9) return { acc: "cae", k: lim(dt / 9) * 0.55, hunde: suave((dt - 1) / 4) * 0.42, hacia };
      if (dt < SALEN - 8) return { acc: "rodilla", k: 1, hunde: 0.42, hacia: 1 };
      const s = lim((dt - (SALEN - 8)) / 14);
      return { acc: "rodilla", k: 1 - s, hunde: 0.42 * (1 - suave(s)), hacia: 1 - suave(s) };
    }
    if (dt > 1 + 8) return null;
    return dt < 1 ? null : { acc: "recibe", k: lim((dt - 1) / 7), hunde: 0, hacia: 0 };
  }
  if (t.k === "humo") {
    if (d > RADIO_HUMO || dt < 4 + (orden % 4) || dt > LANCE_TICKS + 20) return null;
    return { acc: "tose", k: dt, hunde: 0, hacia: 0 };
  }
  if (orden >= 3 || dt > CORREN) return null;
  if (dt < 3) return { acc: "recibe", k: dt / 3, hunde: 0, hacia: 0 };
  return { acc: "huye", k: (dt - 3) / 10, hunde: 0, hacia: 0 };
}
/** La pose de una reacción (t en segundos, f la fase de cada uno). */
export function poseTrampa(r: ReaccionTrampa, t: number, f: number, out: PoseP): PoseP {
  if (r.acc === "tose") {
    // Doblado, una mano a la cara, sacudidas.
    const s = Math.abs(Math.sin(t * 7 + f));
    Object.assign(out, GUARDIA, { inc: 0.45 + 0.2 * s, tw: 0.1, aI: -2.2, aD: -0.4, punta: 0.6, cab: 0.35 + 0.1 * s, dy: -0.06, dz: -0.05 * s });
    return out;
  }
  if (r.acc === "huye") {
    poseAccion("huye", lim(r.k), out);
    return out;
  }
  poseAccion(r.acc, lim(r.k), out);
  out.dy -= r.hunde;
  return out;
}

// ------------------------------------------------------------------------------------------------ la huida

/** Casillas por tick a las que se mueve quien sigue su casilla: andando (la marcha: 1 cada 12 ticks) y corriendo. */
export const ANDA = 1 / 12, CORRE = 0.3;
/** Más lejos que esto, salta (cargó la partida, avance rápido, otro grupo). */
export const SALTO = 16;
/** Lo que queda en el suelo al soltarlo, en ticks. */
export const TIRADA_DURA = 600;

/**
 * Sigue una casilla que se mueve a saltos (la de la partida): avanza hacia ella a `vel` casillas por tick, más rápido
 * si se queda atrás; salta si está muy lejos. Devuelve lo que se movió (para la pose y el rumbo).
 */
export function seguir(p: { x: number; z: number }, qx: number, qz: number, dT: number, vel: number): number {
  const dx = qx - p.x, dz = qz - p.z, d = Math.hypot(dx, dz);
  if (d > SALTO || dT > 40) { p.x = qx; p.z = qz; return 0; }
  if (d < 1e-4) return 0;
  const v = vel * (1 + Math.max(0, d - 1.2));
  const paso = Math.min(d, v * Math.max(0, dT));
  p.x += (dx / d) * paso;
  p.z += (dz / d) * paso;
  return paso;
}
/** Corriendo, mira atrás de vez en cuando (−1..1 del giro de la cabeza). */
export const miraAtras = (T: number, n: number): number => {
  const c = ((T + (hash(n, 5, 9) % 60)) % 60) / 60;
  return c > 0.82 ? Math.sin(((c - 0.82) / 0.18) * Math.PI) : 0;
};
