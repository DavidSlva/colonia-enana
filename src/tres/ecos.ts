/**
 * Peleas, parte 6 ("Sonido, vibración y «Seguir la pelea»", 2026-12-26): lo puro de lo que se oye de una pelea.
 * Sin three, sin Web Audio y sin la partida: lo usan los cuadros de la pelea, la llegada, el asalto y la caza
 * (src/tres/modelos/pelea.ts, llegada.ts, asalto.ts, caza.ts), que anotan un `Eco` cuando el momento de un golpe cae en
 * este cuadro, y src/tres/sonido-pelea.ts, que los toca. Las pruebas, en ecos.test.ts.
 *
 * Reglas (las de David para las ocho partes y docs/experiencia/sonido-y-tacto.md):
 * - Solo vista: el momento de cada sonido es el del guion (el tick de la partida, como lo que se dibuja). Pausa = nada
 *   suena dos veces; avance rápido = nada suena (los cuadros no anotan ecos si no se anima).
 * - Suave y sin saturar: como mucho `VOCES_MAX` sonidos de pelea a la vez (dos más para los fuertes: rugido, puerta,
 *   temblor de la llegada), y el volumen baja con la distancia a la cámara.
 */
import type { ArmaGolpe } from "../core/protocol";

export type SonidoPelea = "golpe" | "bloqueo" | "caida" | "rugido" | "temblor" | "ariete" | "puerta" | "zanja" | "techo";
export type VibraPelea = "golpe" | "caida" | "rugido";

/** Un sonido de pelea que pasa en este cuadro. */
export interface Eco {
  /** Único por momento (así una pausa o dos cuadros iguales no lo repiten). */
  clave: string;
  son: SonidoPelea;
  /** Dónde (mundo 3D: X, Y = −nivel, Z). */
  X: number;
  Y: number;
  Z: number;
  /** Fuerza 0..1 (un leve, un grave; el temblor que crece). */
  f: number;
  /** El golpe: con qué arma. */
  arma?: ArmaGolpe;
  /** El rugido: el cuerpo de la Grande (0..7), cada una con su voz. */
  cuerpo?: number;
  /** Vibración corta, si toca. */
  vibra?: VibraPelea;
  /** Temblor de la pantalla (trauma 0..1), si toca. */
  tiembla?: number;
}

/** Segundos de juego en que un momento todavía cuenta como "ahora" (un cuadro lento no se lo salta). */
export const VENTANA_S = 0.35;

/** ¿El momento `t0` (tick) pasó en este cuadro? Segundos desde entonces, o −1. */
export function pasoEco(T: number, t0: number, tps: number): number {
  const s = (T - t0) / Math.max(1, tps);
  return s >= 0 && s <= VENTANA_S ? s : -1;
}

/** Anota el eco si su momento cae en este cuadro. */
export function ecoSi(out: Eco[] | undefined, T: number, t0: number, tps: number, e: Eco): void {
  if (out && pasoEco(T, t0, tps) >= 0) out.push(e);
}

/** Lo que ya sonó (por clave), para no repetirlo; se olvida a los `OLVIDA_MS`. */
export const OLVIDA_MS = 60000;
export class Oido {
  private oidos = new Map<string, number>();
  /** Los ecos que todavía no sonaron (y los marca). */
  nuevos(ecos: readonly Eco[], ahoraMs: number): Eco[] {
    if (this.oidos.size > 256) for (const [k, t] of this.oidos) if (ahoraMs - t > OLVIDA_MS) this.oidos.delete(k);
    const out: Eco[] = [];
    for (const e of ecos) {
      if (this.oidos.has(e.clave)) continue;
      this.oidos.set(e.clave, ahoraMs);
      out.push(e);
    }
    return out;
  }
  get size(): number {
    return this.oidos.size;
  }
}

/** Cuántos sonidos de pelea a la vez (los fuertes tienen dos lugares más). */
export const VOCES_MAX = 4;
export const FUERTES: ReadonlySet<SonidoPelea> = new Set(["rugido", "puerta", "temblor", "techo"]);
export class Voces {
  private fin: number[] = [];
  /** ¿Puede sonar uno que dura `durS` segundos? (lo reserva). */
  tomar(ahoraS: number, durS: number, fuerte: boolean): boolean {
    let w = 0;
    for (const t of this.fin) if (t > ahoraS) this.fin[w++] = t;
    this.fin.length = w;
    if (w >= VOCES_MAX + (fuerte ? 2 : 0)) return false;
    this.fin.push(ahoraS + durS);
    return true;
  }
  get activas(): number {
    return this.fin.length;
  }
}

/** Dónde oye la cámara: el centro de la vista (X, nivel, Z), lo lejos que mira y su derecha en el suelo. */
export interface Oyente { X: number; Y: number; Z: number; dist: number; derX: number; derZ: number }

/**
 * Volumen, paneo y amortiguado de un sonido de pelea según la cámara: pleno cerca del centro de la vista, baja con la
 * distancia (y si la cámara mira de lejos), en otro nivel se oye apagado. null si no vale la pena sonar.
 */
export function oir(e: { X: number; Y: number; Z: number }, o: Oyente): { gain: number; pan: number; muffle: number } | null {
  const R = Math.max(5, o.dist * 0.55);
  const dx = e.X - o.X, dz = e.Z - o.Z;
  const d = Math.hypot(dx, dz);
  let gain = 1 / (1 + (d / R) ** 2);
  gain *= Math.max(0.35, Math.min(1, 14 / Math.max(1, o.dist)));
  let muffle = Math.min(1, Math.max(0, d / R - 1) * 0.5);
  const niveles = Math.abs(e.Y - o.Y);
  if (niveles > 0.5) {
    gain *= 0.35 / Math.max(1, niveles);
    muffle = Math.max(muffle, 0.75);
  }
  if (gain < 0.05) return null;
  const pan = Math.max(-0.7, Math.min(0.7, (dx * o.derX + dz * o.derZ) / (R * 1.5)));
  return { gain, pan, muffle };
}
