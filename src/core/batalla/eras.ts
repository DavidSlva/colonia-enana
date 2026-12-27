/**
 * La guerra, parte 8: "La guerra de cada era" (decisión en `docs/decisiones.md`; números en `content/guerra-eras.ts`).
 * La batalla lee la era de CADA lado (`Batalla.er`: la nuestra y la de su ciudad) y cambia en lo que se ve: el metal y
 * la armadura de cada uno, el muro de escudos, el arma de tiro (honda, ballesta, arcabuz, fusil), lo que el escudo para,
 * el relevo, el asedio (ariete y escaleras, zapadores, pólvora), la trinchera y la defensa en profundidad, y la radio
 * (la orden que llega al instante y los cabos que se ayudan de lejos).
 *
 * Puro salvo `erasDeHueste`, que lee la era de la colonia y la del clan. Nada depende del modo (regla de David: nadie
 * pega más fuerte por modo, solo por su era); el modo solo pone cuánto puede ir adelante un vecino (`ADELANTO`).
 * Una batalla sin `er` (guardada antes, contra una bestia o sin el módulo de las eras) es exactamente la de antes.
 */
import type { Sim } from "../sim";
import type { Luchador, BandoId } from "../guerra/api";
import type { DificultadId } from "../../content/dificultad";
import { erasOf } from "../eras";
import { eraDeClan, ADELANTO, ERA_MAX } from "../vecinos";
import { guerraEra, GUERRA_ERAS, GUERRA_ERAS_TX, type GuerraEra } from "../../content/guerra-eras";
import { Est, type Batalla } from "./motor";

/** Era de un lado de la batalla (−1 sin era: la de antes). */
export const eraLado = (b: Batalla, lado: number): number => (b.er ? (b.er[lado] ?? -1) : -1);

/** Lo de la era de un lado (sin era, la era 0: los números de antes). */
export const geLado = (b: Batalla, lado: number): GuerraEra => guerraEra(eraLado(b, lado));

/** Un luchador con lo que su era le suma (metal y armadura). Sin era, el mismo. */
export function conEra(l: Luchador, era: number): Luchador {
  if (era <= 0) return l;
  const g = guerraEra(era);
  return { ...l, arma: (l.arma | 0) + g.arma, armadura: (l.armadura | 0) + g.armadura };
}

/** Lo que la era suma a la fuerza de uno (la misma cuenta que `fuerzaLuchador`, sin el ánimo). */
export function fuerzaEra(era: number): number {
  if (era <= 0) return 0;
  const g = guerraEra(era);
  return g.arma + Math.floor(g.armadura / 2);
}

/** La era de ellos, con el tope del modo: nunca más de `ADELANTO` eras por delante de la nuestra. */
export function eraTope(nos: number, ellos: number, dif: DificultadId): number {
  const max = Math.min(ERA_MAX, GUERRA_ERAS.length - 1, Math.max(0, nos) + (ADELANTO[dif] ?? 0));
  return Math.max(0, Math.min(max, ellos | 0));
}

/** Era de la colonia (−1 sin el módulo de las eras). */
export function eraNuestra(sim: Sim): number {
  const e = erasOf(sim);
  return e ? e.st.era | 0 : -1;
}

/**
 * Las eras de una batalla contra `bando`: [nuestra, de ellos]. null sin el módulo de las eras (la batalla de antes).
 * La de ellos es la de su ciudad (`vecinos/`), o la nuestra si no la sabemos; una bestia no tiene era (−1).
 */
export function erasDeHueste(sim: Sim, bando: BandoId, dif: DificultadId): [number, number] | null {
  const nos = eraNuestra(sim);
  if (nos < 0) return null;
  if (bando.k === "bestia") return [nos, -1];
  const suya = bando.k === "clan" ? (eraDeClan(sim, bando.clan) ?? nos) : nos;
  return [nos, eraTope(nos, suya, dif)];
}

/** Ticks que tarda una orden nuestra en llegar (0 sin era: como antes). */
export const retrasoOrden = (b: Batalla): number => (b.er ? geLado(b, 0).orden : 0);

/** Las causas de la batalla por las eras (lo que lleva cada lado), solo si alguno pasó de la Piedra Viva. */
export function causasEras(er: readonly number[]): string[] {
  const [a, b] = er;
  if (a < 0 || (a <= 0 && b <= 0)) return [];
  const out: string[] = [];
  if (b >= 0) out.push(GUERRA_ERAS_TX.causaEllos(b));
  out.push(GUERRA_ERAS_TX.causaNos(a));
  return out;
}

/** La línea de la barra al empezar, si un lado va adelante (null con las mismas eras o contra una bestia). */
export function lineaEras(er: readonly number[], quienes: string): string | null {
  const [a, b] = er;
  if (a < 0 || b < 0 || a === b) return null;
  return b > a ? GUERRA_ERAS_TX.adelante(quienes, b - a) : GUERRA_ERAS_TX.atras(quienes, a - b);
}

/** Cuántos de `n` de ellos llevan arma de tiro según su era. */
export const tiradoresDe = (era: number, n: number): number => (era <= 0 ? 0 : Math.floor((n * guerraEra(era).tiradores) / 100));

/**
 * La guerra, parte 8, la vista: lo que pelea cada unidad en pie para la pantalla (`BatallaVista.kit`, de a 4: clave,
 * lado, papel + 8 si es el cabo, tiro). `clave(u)` es cómo la vista conoce a la unidad (el agente, o −1 − su ranura).
 * Vacío sin eras: la vista dibuja lo de antes. Solo lee.
 */
export function kitsBatalla(b: Batalla, clave: (u: number) => number): number[] {
  if (!b.er) return [];
  const out: number[] = [];
  for (let u = 0; u < b.lado.length; u++) {
    const s = b.st[u];
    if (s !== Est.Pelea && s !== Est.Huye && s !== Est.Llega) continue;
    const e = b.es[u];
    const pa = (b.ePa?.[e] ?? 0) + (e >= 0 && b.eCabo[e] === u ? 8 : 0);
    out.push(clave(u), b.lado[u], pa, b.ti?.[u] ?? 0);
  }
  return out;
}
