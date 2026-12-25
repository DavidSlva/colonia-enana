/**
 * Fase 11, tramo 11c: la hora de una red de rayo, pura (sobre `repartoRayo` del contrato). Ningún corte sin causa: un
 * barrio solo se apaga por falta si la red ya avisó de la sobrecarga (la señal del 90 %); si lo que falta llega de golpe
 * (el río baja de una hora a otra), esa hora la red va forzada y avisa, y el corte, si sigue faltando, llega a la
 * siguiente. Los barrios cortados (tormenta, sabotaje) quedan fuera del reparto hasta que se reparen.
 */
import { repartoRayo, ACUMULADOR_CAP, type Prioridad } from "../industria/api";

export interface BarrioRed {
  id: number;
  pide: number;
  prioridad: Prioridad;
  /** Cortado por la tormenta o un sabotaje: a oscuras, no pide. */
  cortado: boolean;
}

export interface HoraRed {
  /** Lo que dan las dinamos de la red esta hora. */
  da: number;
  /** Lo guardado en sus jarras y su tope. */
  guardado: number;
  cap: number;
  barrios: readonly BarrioRed[];
  /** Si la red ya avisó de la sobrecarga en este episodio. */
  avisada: boolean;
}

export interface HoraRedRes {
  encendidos: number[];
  /** Apagados por falta (con aviso previo). Los cortados no están aquí. */
  apagados: number[];
  guardado: number;
  pide: number;
  /** Lo que piden pasa el 90 % de lo que da (o ya falta): hay que avisar si no se avisó. */
  sobrecarga: boolean;
  /** Faltaba y la red no había avisado: esta hora va forzada (todos encendidos) y avisa. */
  forzada: boolean;
}

export function horaRed(h: HoraRed): HoraRedRes {
  const vivos = h.barrios.filter((b) => !b.cortado);
  const pide = vivos.reduce((s, b) => s + Math.max(0, Math.floor(b.pide)), 0);
  const r = repartoRayo(h.da, Math.min(h.guardado, h.cap), vivos);
  const guardado = Math.max(0, Math.min(h.cap, r.guardado));
  const falta = r.apagados.length > 0;
  if (falta && !h.avisada) {
    const todos = vivos.map((b) => b.id).sort((a, b) => a - b);
    return { encendidos: todos, apagados: [], guardado, pide, sobrecarga: true, forzada: true };
  }
  return { encendidos: r.encendidos.slice().sort((a, b) => a - b), apagados: r.apagados.slice().sort((a, b) => a - b), guardado, pide, sobrecarga: r.sobrecarga || falta, forzada: false };
}

/** Reparte un total entre jarras (en orden: vacía las últimas primero y llena las primeras primero), cada una hasta su tope. */
export function repartirGuardado(n: number, total: number, cap = ACUMULADOR_CAP): number[] {
  const out: number[] = [];
  let resta = Math.max(0, Math.min(n * cap, Math.floor(total)));
  for (let k = 0; k < n; k++) {
    const g = Math.min(cap, resta);
    out.push(g);
    resta -= g;
  }
  return out;
}

/** ¿Es de noche a la hora `h` (0..23)? */
export function esNoche(h: number, desde: number, hasta: number): boolean {
  return h >= desde || h < hasta;
}
