/**
 * Vibración ("hápticos") con detección de capacidades.
 *
 * - Android (Chrome, Firefox): navigator.vibrate con patrones cortos.
 * - iPhone (Safari): no existe navigator.vibrate. Desde iOS 18, tocar un
 *   <input type="checkbox" switch> produce el "tic" del sistema; solo funciona dentro de un gesto
 *   del jugador, así que se usa únicamente para toques de interfaz (no para eventos del mundo).
 * - Regla de uso: pocos patrones, cada uno con un significado fijo; nada que vibre más de
 *   ~0,4 s; nunca por eventos repetitivos (golpes de pico). Ver docs/experiencia/sonido-y-tacto.md.
 */
import { settings as sharedSettings, type SettingsStore } from "./settings";

export type HapticId = "tap" | "select" | "confirm" | "denied" | "good" | "warning" | "alarm" | "death" | "golpe" | "caida" | "rugido";

/** Patrones en milisegundos (vibrar, pausa, vibrar...). */
export const HAPTIC_PATTERNS: Record<HapticId, number | number[]> = {
  tap: 8,
  select: 14,
  confirm: [10, 40, 18],
  denied: [30, 40, 30],
  good: [12, 50, 12, 50, 24],
  warning: [40, 80, 40],
  alarm: [70, 60, 70, 60, 140],
  death: [260],
  // Peleas, parte 6 (2026-12-26): el golpe que decide, la caída de uno nuestro y el rugido de una Grande.
  golpe: 22,
  caida: [45, 35, 70],
  rugido: [60, 40, 120],
};

/** Toques que nacen de un gesto: los únicos que en iPhone pueden usar el truco del interruptor. */
const GESTURE_IDS: ReadonlySet<HapticId> = new Set(["tap", "select", "confirm", "denied"]);

export class Haptics {
  private last = 0;
  private iosSwitch: HTMLLabelElement | null = null;
  /** Milisegundos mínimos entre dos vibraciones (evita zumbido continuo). */
  minGapMs = 60;

  constructor(private readonly settings: SettingsStore = sharedSettings) {}

  /** ¿Puede vibrar de verdad (API estándar)? */
  static canVibrate(): boolean {
    return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
  }

  /** ¿Parece un iPhone/iPad con Safari (sin vibrate, con el truco del interruptor)? */
  static isIOS(): boolean {
    if (typeof navigator === "undefined") return false;
    const ua = navigator.userAgent;
    return /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  }

  /** ¿Hay alguna forma de vibrar en este aparato? */
  static supported(): boolean {
    return Haptics.canVibrate() || Haptics.isIOS();
  }

  /**
   * Vibra con el patrón `id`. `fromGesture` indica que se llama dentro de un toque del jugador
   * (necesario para el truco de iPhone). Devuelve true si se intentó vibrar.
   */
  play(id: HapticId, fromGesture = false): boolean {
    if (!this.settings.get().haptics) return false;
    if (typeof document !== "undefined" && document.hidden) return false;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (now - this.last < this.minGapMs) return false;
    this.last = now;
    if (Haptics.canVibrate()) {
      // Antes del primer toque el navegador bloquea la vibración (y lo anota como error en la consola).
      const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
      if (ua && !ua.hasBeenActive) return false;
      try {
        return navigator.vibrate(HAPTIC_PATTERNS[id]);
      } catch {
        return false;
      }
    }
    if (fromGesture && GESTURE_IDS.has(id) && Haptics.isIOS()) return this.iosTick();
    return false;
  }

  /** Detiene una vibración en curso (por ejemplo, al pausar). */
  stop(): void {
    if (Haptics.canVibrate()) navigator.vibrate(0);
  }

  private iosTick(): boolean {
    if (typeof document === "undefined") return false;
    if (!this.iosSwitch) {
      const label = document.createElement("label");
      label.setAttribute("aria-hidden", "true");
      label.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.setAttribute("switch", "");
      input.tabIndex = -1;
      label.appendChild(input);
      document.body.appendChild(label);
      this.iosSwitch = label;
    }
    this.iosSwitch.click();
    return true;
  }
}

export const haptics = new Haptics();
