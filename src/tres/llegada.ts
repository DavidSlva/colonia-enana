/**
 * Peleas y monstruos, parte 3: "La llegada" (2026-12-26; decisión en docs/decisiones.md). PURO: sin three ni DOM.
 * Antes de que aparezca una Grande, señales en el mundo; cuando aparece, sale de la tierra, ruge y cada enano reacciona
 * según su valentía. Lee lo que el worker ya manda (`Snapshot.llegada3d`, src/client/llegada-vista.ts) y lo convierte
 * en tiempos y poses. No decide nada ni pide azar: lo que varía sale de un hash fijo.
 *
 *  - SEÑALES (escalón "ronda"): temblores sueltos (polvo que sube del suelo o cae del techo, piedritas que saltan, pájaros
 *    que se van) y, en las horas antes de la pasada del día en que ya puede entrar, temblores más seguidos y más fuertes,
 *    y los enanos se paran a mirar hacia el borde por donde viene. La cámara no se mueve (regla de David).
 *  - LA LLEGADA: sale de la tierra (2,5 s a 1×), ruge (1,5 s) y cada enano cerca, según su valentía: se planta, mira,
 *    retrocede o se cubre la cabeza, unos segundos, y vuelve a lo suyo. Es solo gesto: no cambia nada de la partida
 *    (lo que el miedo cambie de verdad es la parte 8).
 *  - Los tiempos van en ticks de juego (la pausa congela; la carta de la llegada pausa en el primer tick, con la Grande
 *    asomando). A 1×, 2× y 4× se ve entero (más rápido a más velocidad); en avance rápido no se dibuja nada de esto.
 */
import { GUARDIA, lim, type PoseP } from "./pelea";

/** Ticks por segundo a 1× (`BASE_TPS`). */
const TPS_BASE = 10;
/** Lo que dura cada parte de la llegada, en ticks desde que entró (a 1×: 10 ticks = 1 s). */
export const SALE = 25, RUGE_DESDE = 25, RUGE_HASTA = 42, REACCIONA = 27, SUELTA = 78, FIN = 90;
/** Un temblor: dura TIEMBLA ticks; los pájaros, VUELAN ticks desde que empieza. */
export const TIEMBLA = 14, VUELAN = 40;
/** Los temblores se piensan por casillas de tiempo de RANURA ticks; VENTANA: horas antes de la pasada en que se juntan. */
export const RANURA = 30, VENTANA = 240;
/** Prob. (en %) de un temblor por ranura: suelto y al final de la ventana. */
export const PROB_SUELTO = 6, PROB_CERCA = 75;
/** Desde esta fuerza los enanos se paran a mirar y se van los pájaros. */
export const MIRA_DESDE = 0.55;

export const hash = (a: number, b: number, c: number): number => {
  let x = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b) ^ Math.imul((c | 0) + 0x165667b1, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d) >>> 0; x ^= x >>> 12;
  return x >>> 0;
};
const suave = (q: number) => { const k = lim(q); return k * k * (3 - 2 * k); };

/** ¿Se dibuja a esta velocidad? En avance rápido (más de 4×) no: la Grande ya está, sin señales ni gestos. */
export const seVe = (tps: number, avance: boolean): boolean => !avance && tps <= 4 * TPS_BASE;

// ------------------------------------------------------------------------------------------------ las señales

export interface Pulso { inicio: number; fuerza: number; semilla: number }

/**
 * El temblor del tick T en la ronda (el último que empezó hace menos de VUELAN ticks), o null. `puede` es la pasada en
 * que ya puede entrar: en las VENTANA ticks antes, los temblores se juntan y crecen.
 */
export function pulsoEn(grande: number, puede: number, T: number): Pulso | null {
  const r0 = Math.floor(T / RANURA);
  for (let r = r0; r >= r0 - Math.ceil(VUELAN / RANURA); r--) {
    const h = hash(grande, r, 7);
    const t0 = r * RANURA + (h % 12);
    if (t0 > T || T - t0 >= VUELAN) continue;
    const q = puede > 0 ? lim(1 - (puede - t0) / VENTANA) : 0;
    const prob = t0 > puede ? PROB_SUELTO : PROB_SUELTO + (PROB_CERCA - PROB_SUELTO) * q * q;
    if ((h >>> 8) % 100 >= prob) continue;
    return { inicio: t0, fuerza: 0.3 + 0.7 * (t0 > puede ? 0 : q), semilla: h };
  }
  return null;
}

// ------------------------------------------------------------------------------------------------ la llegada

/** La Grande al llegar, `dt` ticks después de entrar: cuánto asoma (0 bajo tierra, 1 fuera), el rugido y la onda. */
export interface Salida { sube: number; ruge: number; onda: number; polvo: number }
export function salidaEn(dt: number): Salida {
  return {
    // En el primer tick ya asoma un poco (la carta pausa ahí: se ve que algo sale).
    sube: dt <= 0 ? 0.2 : 0.2 + 0.8 * suave(dt / SALE),
    ruge: dt < RUGE_DESDE || dt > RUGE_HASTA ? 0 : clave2(dt, RUGE_DESDE, RUGE_DESDE + 3, RUGE_HASTA - 4, RUGE_HASTA),
    onda: dt >= REACCIONA && dt < REACCIONA + 14 ? (dt - REACCIONA) / 14 : -1,
    polvo: dt >= 0 && dt < SALE ? dt / SALE : -1,
  };
}
/** Sube de 0 a 1 entre a y b, se queda y baja entre c y d. */
function clave2(t: number, a: number, b: number, c: number, d: number): number {
  return t < b ? lim((t - a) / (b - a)) : t > c ? lim((d - t) / (d - c)) : 1;
}

// ------------------------------------------------------------------------------------------------ los gestos

export type Gesto = "mira" | "planta" | "retrocede" | "cubre";
/** Umbrales de valentía (0..100): 70 o más se planta, 45 mira, 25 retrocede, menos se cubre. */
export const VALOR = { planta: 70, mira: 45, retrocede: 25 } as const;
export function gestoDe(v: number): Gesto {
  return v >= VALOR.planta ? "planta" : v >= VALOR.mira ? "mira" : v >= VALOR.retrocede ? "retrocede" : "cubre";
}
/** Hasta dónde reacciona alguien (casillas de la Grande, en el mismo nivel). */
export const RADIO = 20;

/** De pie, sin nada en la mano levantado: la pose de siempre traducida (la herramienta queda como al estar parado). */
export const QUIETO: Readonly<PoseP> = { inc: 0, tw: 0, dy: 0, pI: 0, pD: 0, aI: 0.08, aD: 0.08, punta: Math.PI / 2 + 0.08, cab: 0, cae: 0, sal: 0, dz: 0, dx: 0 };
const OBJ: Record<Gesto, Partial<PoseP>> = {
  // Se para, echa la cabeza atrás y abre un poco los brazos.
  mira: { inc: -0.07, cab: -0.32, aI: 0.25, aD: 0.22, punta: Math.PI / 2 + 0.22 },
  // En guardia, un paso al frente.
  planta: { ...GUARDIA, dz: 0.1 },
  // El cuerpo atrás, los brazos adelante.
  retrocede: { inc: -0.24, cab: -0.18, aI: -0.75, aD: -0.55, pI: -0.25, pD: 0.3, punta: Math.PI / 2 - 0.55 - 0.15 },
  // Agachado, de espaldas, con los brazos sobre la cabeza.
  cubre: { inc: 0.42, dy: -0.14, pI: -0.95, pD: -0.85, aI: -2.6, aD: -2.55, cab: 0.45, punta: Math.PI / 2 - 2.55 + 0.25 },
};
/** Cuánto se aleja quien retrocede (casillas). */
export const RETROCEDE = 0.9;

/** La pose del gesto con peso w (0 = quieto, 1 = el gesto entero); `t` en segundos y `f` la fase de cada uno. */
export function poseGesto(g: Gesto, w: number, t: number, f: number, out: PoseP): PoseP {
  const o = OBJ[g];
  for (const k in QUIETO) {
    const c = k as keyof PoseP;
    out[c] = QUIETO[c] + ((o[c] ?? QUIETO[c]) - QUIETO[c]) * w;
  }
  if (g === "cubre") out.tw += 0.05 * Math.sin(t * 31 + f) * w; // tiembla
  if (g === "planta") out.inc += 0.03 * Math.sin(t * 2.4 + f) * w;
  return out;
}

/** El gesto de la llegada `dt` ticks después de entrar: su peso (0..1) y lo que lleva retrocedido (0..1). */
export function reaccionEn(dt: number, quien: number): { w: number; paso: number } {
  const t0 = REACCIONA + (hash(quien, 3, 9) % 5); // no todos a la vez
  if (dt < t0 || dt >= FIN) return { w: 0, paso: 0 };
  const w = dt < t0 + 4 ? (dt - t0) / 4 : dt > SUELTA ? 1 - (dt - SUELTA) / (FIN - SUELTA) : 1;
  return { w: suave(w), paso: suave((dt - t0) / 14) * (dt > SUELTA ? 1 - suave((dt - SUELTA) / (FIN - SUELTA)) : 1) };
}

/** Peso de "se para a mirar" en un temblor fuerte, `dt` ticks desde que empezó (entra, mira y vuelve). */
export function miraEn(dt: number, quien: number): number {
  const t0 = 2 + (hash(quien, 5, 1) % 4);
  if (dt < t0 || dt > t0 + 22) return 0;
  return suave(Math.min((dt - t0) / 3, (t0 + 22 - dt) / 5, 1));
}

/** Gira de a hacia b por el camino corto, w de 0 a 1. */
export function giro(a: number, b: number, w: number): number {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * w;
}

// ------------------------------------------------------------------------------------------------ la demo

/**
 * La demo de `?demo=llegada&cual=N` (solo vista), en ticks a 1×. Seis temblores que crecen (el último a 7 s), la
 * Grande sale a los 8 s y ruge, y los cuatro de la demo reaccionan (se planta, mira, retrocede, se cubre). Vuelve a
 * empezar a los DEMO_CICLO ticks (la Grande se hunde en los últimos 2 s).
 */
export const DEMO_CICLO = 220, DEMO_LLEGA = 80;
const DEMO_PULSOS: readonly [number, number][] = [[6, 0.3], [22, 0.4], [36, 0.55], [50, 0.7], [62, 0.85], [72, 1]];
export function pulsoDemo(T: number): Pulso | null {
  const q = ((T % DEMO_CICLO) + DEMO_CICLO) % DEMO_CICLO, base = T - q;
  let mejor: Pulso | null = null;
  for (const [t0, fuerza] of DEMO_PULSOS) if (q >= t0 && q - t0 < VUELAN) mejor = { inicio: base + t0, fuerza, semilla: hash(t0, 11, 13) };
  return mejor;
}
/** La valentía de los cuatro de la demo (uno por gesto). */
export const DEMO_VALOR: readonly number[] = [85, 55, 35, 10];
