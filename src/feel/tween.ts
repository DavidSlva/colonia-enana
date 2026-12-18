/**
 * Interpolaciones, curvas de suavizado y sacudida de cámara por "trauma".
 * Sin dependencias del DOM: se pueden probar con vitest.
 */

export type Ease = (t: number) => number;

const c1 = 1.70158;
const c3 = c1 + 1;

export const ease = {
  linear: (t: number) => t,
  inQuad: (t: number) => t * t,
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  /** Pasa un poco y vuelve: para cosas que "aparecen" (popups, botones). */
  outBack: (t: number) => 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2),
  outExpo: (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  /** Sube y baja (0 → 1 → 0): para destellos y pulsos. */
  pulse: (t: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, t))),
} satisfies Record<string, Ease>;

export const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Suavizado exponencial independiente de los cuadros por segundo (para seguir un objetivo). */
export function damp(current: number, target: number, lambda: number, dtS: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dtS));
}

interface Tween {
  from: number;
  to: number;
  dur: number;
  t: number;
  ease: Ease;
  set: (v: number) => void;
  done?: () => void;
}

/** Administrador mínimo de interpolaciones. Llamar update(dt) una vez por cuadro. */
export class Tweens {
  private list: Tween[] = [];

  /** Anima de `from` a `to` en `durMs`. Con reduceMotion, salta al final al instante. */
  add(from: number, to: number, durMs: number, set: (v: number) => void, e: Ease = ease.outCubic, done?: () => void, reduceMotion = false): void {
    if (reduceMotion || durMs <= 0) {
      set(to);
      done?.();
      return;
    }
    set(from);
    this.list.push({ from, to, dur: durMs / 1000, t: 0, ease: e, set, done });
  }

  update(dtS: number): void {
    let w = 0;
    for (let i = 0; i < this.list.length; i++) {
      const tw = this.list[i];
      tw.t += dtS;
      const k = clamp01(tw.t / tw.dur);
      tw.set(lerp(tw.from, tw.to, tw.ease(k)));
      if (k < 1) this.list[w++] = tw;
      else tw.done?.();
    }
    this.list.length = w;
  }

  get active(): number {
    return this.list.length;
  }

  clear(): void {
    this.list.length = 0;
  }
}

/**
 * Sacudida de cámara con "trauma" (0..1): los golpes suman trauma, que decae lineal;
 * el desplazamiento es trauma² × ruido suave. Así lo chico casi no se nota y lo grande sí.
 * En un juego de gestión se usa poco: solo muertes, derrumbes y combate.
 */
export class Shake {
  trauma = 0;
  /** Desplazamiento máximo en píxeles CSS. */
  maxOffset = 6;
  /** Trauma que se pierde por segundo. */
  decay = 1.6;
  private time = 0;
  x = 0;
  y = 0;

  add(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dtS: number, reduceMotion = false): void {
    this.time += dtS;
    this.trauma = Math.max(0, this.trauma - this.decay * dtS);
    if (reduceMotion || this.trauma === 0) {
      this.x = this.y = 0;
      return;
    }
    const s = this.trauma * this.trauma * this.maxOffset;
    const t = this.time * 28;
    // Suma de senos en lugar de azar: movimiento continuo, sin saltos.
    this.x = s * (Math.sin(t * 1.0) * 0.6 + Math.sin(t * 2.3 + 1.3) * 0.4);
    this.y = s * (Math.sin(t * 1.4 + 0.7) * 0.6 + Math.sin(t * 2.9 + 2.1) * 0.4);
  }
}
