/**
 * Peleas y monstruos, parte 5: "Caza, fieras chicas y riñas" (2026-12-26; decisión en docs/decisiones.md). PURO: sin
 * three ni DOM, para probarlo. Lee lo que el worker ya manda (`Snapshot.caza3d`, src/client/caza-vista.ts) y lo
 * convierte en tiempos y poses, con las mismas acciones del guion de la parte 1 (src/tres/pelea.ts). No decide nada ni
 * pide azar: lo que varía sale de un hash fijo.
 *
 *  - LA CAZA: quien va hacia su presa camina agachado (acecho); con la presa a tiro se queda quieto apuntando y tira
 *    justo en el tick en que la partida resuelve el tiro (el avance del trabajo dice cuándo): la lanza o la piedra
 *    vuelan, y la presa cae de lado, o se encoge herida, o salta porque falló (en las dos, huye: eso ya lo hace la
 *    partida). La que cae queda tendida; el cazador va hasta ella, se arrodilla, la carga y vuelve a su camino.
 *  - LAS FIERAS CHICAS: la que acecha a alguien pegado a ella se agacha; cuando ataca, salta sobre él y vuelve, y él
 *    esquiva, recibe o cae de rodillas según lo que anotó la partida. El ganado se espanta si una fiera anda cerca y el
 *    garrón criado le ladra (la partida nunca deja que una fiera dañe al ganado: no se inventa ninguna muerte).
 *  - LAS RIÑAS: se encaran, uno empuja, el otro tira un puñetazo que se para y el golpe de verdad (el que anotó la
 *    partida) entra; después llega alguien que los separa y cada uno se echa atrás.
 * Los tiempos van en ticks de juego (la pausa congela) escalados por la velocidad (a 2× la escena dura en ticks el doble:
 * se ve igual de larga); a 1× y 2× se ve entera, a 4× (o con "peleas cortas") solo el golpe, y en avance rápido nada.
 * La cámara no se mueve; no hay pausas nuevas; el sonido y el temblor son de la parte 6.
 */
import { ACCION, GUARDIA, TPS_BASE, lim, mezclaPose, poseAccion, ticksDe, type AccionId, type PoseP } from "./pelea";

export const hash = (a: number, b: number, c: number): number => {
  let x = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b) ^ Math.imul((c | 0) + 0x165667b1, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d) >>> 0; x ^= x >>> 12;
  return x >>> 0;
};
const suave = (q: number) => { const k = lim(q); return k * k * (3 - 2 * k); };

/** ¿Se anima a esta velocidad? En avance rápido (más de 4×) no. */
export const seVe = (tps: number, avance: boolean): boolean => !avance && tps <= 4 * TPS_BASE;
/** Escala de los tiempos: la escena dura lo mismo en segundos a 1×, 2× y 4× (en ticks, k veces más). */
export const escala = (tps: number): number => Math.max(1, Math.min(4, tps / TPS_BASE));
/** Entera a 1× y 2×; corta (solo el golpe) a 4× o con "peleas cortas". */
export const cortaDe = (tps: number, cortas: boolean): boolean => cortas || tps > 2 * TPS_BASE;

/** Una pose de pie y quieta (la de la llegada): de aquí parten los gestos que no son de pelea. */
export const QUIETO: Readonly<PoseP> = { inc: 0, tw: 0, dy: 0, pI: 0, pD: 0, aI: 0.08, aD: 0.08, punta: Math.PI / 2 + 0.08, cab: 0, cae: 0, sal: 0, dz: 0, dx: 0 };
const ponQuieto = (out: PoseP): PoseP => Object.assign(out, QUIETO);

// ------------------------------------------------------------------------------------------------ la caza

/** Con qué tira: la lanza de caza, la honda (si la lleva) o una piedra a mano. */
export type ArmaCaza = "lanza" | "honda" | "piedra";
export const accionTiro = (a: ArmaCaza): AccionId => (a === "lanza" ? "lanzazo" : "honda");
/** Ticks (a 1×) que vuela lo tirado; la presa reacciona al llegar. */
export const VUELO = 4;
/** La presa que cae tarda CAE_T ticks en quedar tendida (a 1×). */
export const CAE_T = 5;
/** Lo que hace el cazador después de un tiro que mata (ticks a 1× desde que la presa cae): va, se arrodilla, la carga, vuelve. */
export const VA = 2, LLEGA = 12, ALZA = 24, VUELVE = 40;
/** Hasta cuántas casillas de su presa el que la busca camina agachado. */
export const ACECHO_R = 7;

/** El cazador agachado: andando (acecho) o quieto con el arma lista (apunta); la honda gira sobre la cabeza. */
export function poseAcecho(apunta: boolean, arma: ArmaCaza, t: number, f: number, out: PoseP): PoseP {
  ponQuieto(out);
  if (!apunta) {
    out.inc = 0.38; out.dy = -0.08; out.cab = -0.3; out.aI = -0.35; out.aD = -0.5; out.punta = 1.2;
    return out;
  }
  out.inc = 0.22; out.dy = -0.1; out.pI = -0.5; out.pD = 0.45; out.cab = -0.18; out.tw = 0.3;
  if (arma === "lanza") { out.aD = 0.6; out.aI = -0.9; out.punta = 1.5; }
  else if (arma === "honda") { out.aD = -2.8 + 0.1 * Math.sin(t * 14 + f); out.aI = -0.6; out.punta = (t * 16 + f) % (2 * Math.PI); }
  else { out.aD = 0.4 + 0.05 * Math.sin(t * 3 + f); out.aI = -0.7; }
  out.inc += 0.02 * Math.sin(t * 2 + f);
  return out;
}

export type FaseCazador = "apunta" | "tira" | "va" | "arrodilla" | "vuelve" | "fin";
export interface CazadorEn {
  fase: FaseCazador;
  /** Cuánto se acerca a la presa tendida (0 en su lugar, 1 junto a ella). */
  w: number;
  /** Sin la presa al hombro (todavía no la cargó) ni el arma (la lanza tirada). */
  sinPresa: boolean;
  sinArma: boolean;
  /** Camina (paso de andar). */
  anda: boolean;
}
/**
 * El cazador en el tick T con el tiro en Tc: apunta, tira (la acción toca justo en Tc) y, si la presa cayó, va hasta
 * ella, se arrodilla, la carga y vuelve a su camino. Escribe la pose en `out`.
 */
export function cazadorEn(T: number, Tc: number, arma: ArmaCaza, cae: boolean, tps: number, corta: boolean, t: number, f: number, out: PoseP): CazadorEn {
  const k = escala(tps);
  const acc = accionTiro(arma);
  const dur = ticksDe(acc, tps), en = ACCION[acc].en;
  const t0 = Tc - en * dur;
  const r: CazadorEn = { fase: "apunta", w: 0, sinPresa: false, sinArma: false, anda: false };
  if (T < t0) { poseAcecho(true, arma, t, f, out); return r; }
  if (T < t0 + dur) {
    poseAccion(acc, (T - t0) / dur, out);
    r.fase = "tira";
    r.sinArma = arma === "lanza" && T >= Tc;
    if (cae) r.sinPresa = true;
    return r;
  }
  const dt = (T - Tc) / k - VUELO - CAE_T; // desde que la presa quedó tendida (a 1×)
  r.sinArma = arma === "lanza" && (!cae || dt < ALZA);
  if (!cae) {
    // Falló o la hirió: vuelve a estar de pie (y a buscarla, que lo hace la partida).
    const q = lim((T - t0 - dur) / (3 * k));
    mezclaPose(poseAccion(acc, 1, out), ponQuieto(tmp), q, out);
    r.fase = q >= 1 ? "fin" : "tira";
    r.sinArma = arma === "lanza" && (T - Tc) / k < 30;
    return r;
  }
  if (corta) {
    // A 4×: la presa queda tendida un momento y ya está cargada.
    ponQuieto(out);
    r.fase = dt < 8 ? "arrodilla" : "fin";
    r.sinPresa = dt < 8;
    r.sinArma = false;
    return r;
  }
  r.sinPresa = dt < ALZA;
  if (dt < VA) { ponQuieto(out); r.fase = "tira"; return r; }
  if (dt < LLEGA) { ponQuieto(out); r.fase = "va"; r.w = suave((dt - VA) / (LLEGA - VA)); r.anda = true; return r; }
  if (dt < ALZA + 2) {
    // De rodillas junto a la presa; al final se levanta con ella.
    const q = dt < LLEGA + 3 ? (dt - LLEGA) / 3 : dt > ALZA - 2 ? 1 - (dt - (ALZA - 2)) / 4 : 1;
    mezclaPose(ponQuieto(out), RODILLA, suave(q), out);
    r.fase = "arrodilla"; r.w = 1;
    return r;
  }
  if (dt < VUELVE) { ponQuieto(out); r.fase = "vuelve"; r.w = 1 - suave((dt - ALZA - 2) / (VUELVE - ALZA - 2)); r.anda = true; return r; }
  ponQuieto(out);
  r.fase = "fin";
  return r;
}
const tmp: PoseP = { ...QUIETO };
const RODILLA: Readonly<PoseP> = { ...QUIETO, inc: 0.55, dy: -0.16, pI: -1.4, pD: 0.7, aI: -1.3, aD: -1.2, cab: 0.35, punta: 0.4 };

/** Lo tirado en vuelo: 0..1 (−1 si no vuela). */
export function vueloEn(T: number, Tc: number, tps: number): number {
  const d = VUELO * escala(tps);
  return T < Tc || T > Tc + d ? -1 : (T - Tc) / d;
}

/** Cómo se ve la presa: tendida (0 de pie .. 1 de lado), el respingo al recibir o al errarle y si se ve todavía. */
export interface PresaEn { ladea: number; respingo: number; ve: boolean }
/**
 * La presa en el tick T. La que cae (ya no está en la partida) se dibuja aparte: de pie hasta que la lanza llega, cae
 * de lado y queda tendida hasta que el cazador la carga (o, a 4×, un momento). La herida da un respingo y la errada
 * salta (las dos siguen en la partida, que las hace huir).
 */
export function presaEn(T: number, Tc: number, cae: boolean, tps: number, corta: boolean): PresaEn {
  const k = escala(tps);
  const d = (T - Tc) / k - VUELO; // desde que llega lo tirado (a 1×)
  if (!cae) return { ladea: 0, respingo: d >= 0 && d < 6 ? Math.sin((d / 6) * Math.PI) : 0, ve: true };
  const tendida = d - CAE_T;
  const ve = tendida < (corta ? 8 : ALZA);
  return { ladea: d <= 0 ? 0 : suave(d / CAE_T), respingo: d >= 0 && d < 2 ? 1 - d / 2 : 0, ve };
}

// ------------------------------------------------------------------------------------------------ las fieras

/** El salto de la fiera (ticks a 1× desde el ataque): se agacha, salta y toca en TOCA, vuelve en VUELTA. */
export const AGACHA = 3, TOCA = 6, VUELTA = 12, FIERA_FIN = 22;
export interface FieraEn {
  /** Agachada (0..1), cuánto avanzó hacia él (0..1) y lo que se levanta del suelo. */
  agacha: number;
  avance: number;
  sube: number;
}
export function fieraEn(T: number, t0: number, tps: number): FieraEn {
  const d = (T - t0) / escala(tps);
  if (d < 0 || d > VUELTA) return { agacha: 0, avance: 0, sube: 0 };
  if (d < AGACHA) return { agacha: d / AGACHA, avance: 0, sube: 0 };
  if (d < TOCA) { const q = (d - AGACHA) / (TOCA - AGACHA); return { agacha: 1 - q, avance: suave(q), sube: Math.sin(q * Math.PI) * 0.25 }; }
  const q = (d - TOCA) / (VUELTA - TOCA);
  return { agacha: 0, avance: 1 - suave(q), sube: 0 };
}
/** La fiera que acecha pegada a alguien: agachada, con el lomo que sube y baja (gruñe). */
export const acechaFiera = (t: number, f: number): number => 0.6 + 0.15 * Math.sin(t * 9 + f);

export type ResAtaque = "esquiva" | "leve" | "grave";
const REACCION: Record<ResAtaque, AccionId> = { esquiva: "esquiva", leve: "recibe", grave: "rodilla" };
/**
 * El enano atacado: se vuelve hacia la fiera, reacciona justo cuando toca (esquiva, recibe o cae de rodillas) y se queda
 * en guardia hasta FIERA_FIN; null cuando terminó. `w` es cuánto gira hacia ella.
 */
export function atacadoEn(T: number, t0: number, res: ResAtaque, tps: number, out: PoseP): { w: number } | null {
  const k = escala(tps);
  const d = (T - t0) / k;
  if (d < 0 || d > FIERA_FIN) return null;
  const acc = REACCION[res];
  const toca = t0 + TOCA * k;
  const dur = ticksDe(acc, tps), en = ACCION[acc].en;
  const a0 = toca - en * dur;
  if (T < a0) { mezclaPose(ponQuieto(out), GUARDIA, suave(d / 3), out); return { w: suave(d / 2) }; }
  if (T < a0 + dur || ACCION[acc].fin) {
    poseAccion(acc, lim((T - a0) / dur), out);
    // De rodillas: se levanta al final.
    if (ACCION[acc].fin && d > FIERA_FIN - 6) mezclaPose(out, GUARDIA, suave((d - (FIERA_FIN - 6)) / 6), out);
  } else Object.assign(out, GUARDIA);
  if (d > FIERA_FIN - 4) mezclaPose(out, QUIETO, suave((d - (FIERA_FIN - 4)) / 4), out);
  return { w: 1 };
}

/** El ganado que ve una fiera cerca: se para, levanta la cabeza y se aparta un poco, a saltos. */
export const ESPANTA_R = 5, LADRA_R = 6;
export function espantoEn(d: number, t: number, f: number): { aparta: number; salto: number } {
  const q = lim(1 - d / ESPANTA_R);
  return { aparta: 0.35 * q, salto: q * Math.abs(Math.sin(t * 7 + f)) * 0.06 };
}
/** El garrón criado ladra: se planta y da tirones hacia la fiera. */
export const ladraEn = (t: number, f: number): number => Math.max(0, Math.sin(t * 11 + f)) * 0.12;

// ------------------------------------------------------------------------------------------------ las riñas

export type ResRina = "leve" | "grave" | "muerte";
/** Los tiempos de la riña (ticks a 1× desde que la partida anotó el golpe). */
export const RINA = { encara: 4, empuja: 7, para: 14, golpe: 22, llega: 30, separa: 36, aparta: 46, fin: 62 } as const;
/** Lo corta (4×): se encaran y entra el golpe. */
export const RINA_CORTA = { golpe: 5, fin: 18 } as const;
/** Cuánto se separan (casillas) al terminar. */
export const SEPARA = 0.45;
/** Distancia a la que pelean (casillas). */
export const CERCA = 0.75;

export interface RinaEn {
  /** Cuánto se juntan para pelear (0..1) y cuánto se apartan después (0..1). */
  junta: number;
  aparta: number;
  /** Quien los separa: cuánto llegó entre los dos (0..1); −1 si no hay. */
  separa: number;
  fin: boolean;
}
const reaccionRina = (r: ResRina): AccionId => (r === "leve" ? "recibe" : r === "grave" ? "rodilla" : "cae");

/** Lo que hace cada uno de la riña en el tick T. `quien`: 0 el que pega, 1 el que recibe. Escribe la pose en `out`. */
export function rinaEn(T: number, t0: number, res: ResRina, tps: number, corta: boolean, quien: 0 | 1, t: number, f: number, out: PoseP): RinaEn {
  const k = escala(tps);
  const d = (T - t0) / k;
  const R = corta ? RINA_CORTA : RINA;
  if (d < 0 || d > R.fin) { ponQuieto(out); return { junta: 0, aparta: 0, separa: -1, fin: d > R.fin }; }
  const pasos: [number, AccionId, 0 | 1][] = corta ? [[RINA_CORTA.golpe, "punio", 0]] : [[RINA.empuja, "amago", 0], [RINA.para, "punio", 1], [RINA.golpe, "punio", 0]];
  // La guardia de pelea a mano (más baja y cerrada que la del choque).
  Object.assign(out, GUARDIA, { aI: -1.25, aD: -1.1, punta: Math.PI / 2 });
  out.inc += 0.03 * Math.sin(t * 4 + f);
  for (const [tt, acc, deQuien] of pasos) {
    const toca = t0 + tt * k;
    const real = tt === R.golpe;
    const a = deQuien === quien ? acc : real ? reaccionRina(res) : tt === RINA.empuja ? "recibe" : "bloquea";
    const dur = ticksDe(a, tps), en = ACCION[a].en;
    const a0 = toca - en * dur;
    if (T >= a0 && (T < a0 + dur || (ACCION[a].fin && deQuien !== quien))) poseAccion(a, lim((T - a0) / dur), out);
  }
  if (corta) {
    const junta = suave(d / 2) * (d > R.fin - 4 ? 1 - suave((d - (R.fin - 4)) / 4) : 1);
    if (d > R.fin - 4 && !(quien === 1 && res === "muerte")) mezclaPose(out, QUIETO, suave((d - (R.fin - 4)) / 4), out);
    return { junta, aparta: 0, separa: -1, fin: false };
  }
  const junta = suave(d / RINA.encara) * (d > RINA.separa ? 1 - suave((d - RINA.separa) / (RINA.aparta - RINA.separa)) : 1);
  const aparta = d > RINA.separa ? suave((d - RINA.separa) / (RINA.aparta - RINA.separa)) * (d > RINA.fin - 8 ? 1 - suave((d - (RINA.fin - 8)) / 8) : 1) : 0;
  const separa = d < RINA.golpe ? -1 : d < RINA.llega ? suave((d - RINA.golpe) / (RINA.llega - RINA.golpe)) : d < RINA.fin - 8 ? 1 : 1 - suave((d - (RINA.fin - 8)) / 8);
  // Los separan: quien pegó vuelve a una guardia que tiembla de rabia; quien recibió, si quedó de rodillas, se levanta.
  if (d > RINA.separa && !(quien === 1 && res === "muerte")) {
    const q = suave((d - RINA.separa) / 10);
    mezclaPose(out, quien === 0 ? enojo(t, f) : QUIETO, q, out);
    if (d > RINA.fin - 8) mezclaPose(out, QUIETO, suave((d - (RINA.fin - 8)) / 8), out);
  }
  return { junta, aparta, separa, fin: false };
}
const ENOJO: PoseP = { ...QUIETO };
function enojo(t: number, f: number): PoseP {
  Object.assign(ENOJO, QUIETO, { inc: 0.12, aI: -0.7 + 0.12 * Math.sin(t * 13 + f), aD: -0.6, cab: -0.1, tw: 0.15 * Math.sin(t * 5 + f) });
  return ENOJO;
}
/** Quien separa: los brazos abiertos entre los dos (un brazo a cada uno). */
export function poseSepara(w: number, t: number, f: number, out: PoseP): PoseP {
  ponQuieto(out);
  const a = w * (-1.5 + 0.08 * Math.sin(t * 6 + f));
  out.aI = a; out.aD = a; out.inc = 0.1 * w; out.cab = -0.15 * w; out.punta = Math.PI / 2 + a;
  return out;
}

// ------------------------------------------------------------------------------------------------ la demo

/** Casos de `?demo=caza&caso=…` y lo que dura cada ciclo (ticks a 1×). */
export const DEMO_CASOS = { caza: 110, honda: 90, fiera: 70, ganado: 80, rina: 90 } as const;
export type CasoDemo = keyof typeof DEMO_CASOS;
