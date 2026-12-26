/**
 * Ajustes de sonido y tacto del jugador, guardados en localStorage.
 * Los usan el motor de audio (src/audio), la vibración y los efectos visuales (src/feel).
 * Ver docs/experiencia/sonido-y-tacto.md.
 */

export interface FeelSettings {
  /** Silencio total (botón grande de la pantalla). */
  muted: boolean;
  /** Volúmenes 0..1. */
  master: number;
  music: number;
  sfx: number;
  ambient: number;
  /** Vibración en Android (en iPhone solo el toque de interfaz, si el sistema lo permite). */
  haptics: boolean;
  /** "auto" sigue a prefers-reduced-motion del sistema. */
  reduceMotion: "auto" | "on" | "off";
  /** Subtítulos de sonidos importantes: "auto" = solo cuando el sonido está apagado. */
  captions: "auto" | "on" | "off";
  /** Peleas, parte 1 (2026-12-26): chispa y destello del golpe en la vista 3D (el interruptor de la parte 6). */
  marcasGolpe: boolean;
  /** Peleas, parte 1: "cortas" muestra solo el golpe que decide cada lance, a cualquier velocidad. */
  peleas: "completas" | "cortas";
  /** Peleas, parte 6 (2026-12-26): temblor de la pantalla en el rugido y en la puerta que cede (reducir movimiento también lo apaga). */
  temblor: boolean;
  /** Peleas, parte 6: vibración corta en los golpes que deciden, la caída de uno nuestro y el rugido (además de `haptics`). */
  vibraPelea: boolean;
  /** Peleas, parte 6: los sonidos de pelea (golpes, caídas, rugidos, temblores, ariete, zanja). */
  sonidosPelea: boolean;
}

export const DEFAULT_SETTINGS: Readonly<FeelSettings> = {
  muted: false,
  master: 0.8,
  music: 0.5,
  sfx: 0.8,
  ambient: 0.6,
  haptics: true,
  reduceMotion: "auto",
  captions: "auto",
  marcasGolpe: true,
  peleas: "completas",
  temblor: true,
  vibraPelea: true,
  sonidosPelea: true,
};

const KEY = "colonia-enana:sonido-tacto";

type Listener = (s: Readonly<FeelSettings>) => void;

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // modo privado estricto o worker
  }
}

function clamp01(v: unknown, def: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : def;
}

/** Valida datos guardados (pueden venir de una versión vieja o estar corruptos). */
export function sanitize(raw: unknown): FeelSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof FeelSettings, unknown>>;
  const pick = <T extends string>(v: unknown, opts: readonly T[], def: T): T => (opts.includes(v as T) ? (v as T) : def);
  return {
    muted: typeof r.muted === "boolean" ? r.muted : DEFAULT_SETTINGS.muted,
    master: clamp01(r.master, DEFAULT_SETTINGS.master),
    music: clamp01(r.music, DEFAULT_SETTINGS.music),
    sfx: clamp01(r.sfx, DEFAULT_SETTINGS.sfx),
    ambient: clamp01(r.ambient, DEFAULT_SETTINGS.ambient),
    haptics: typeof r.haptics === "boolean" ? r.haptics : DEFAULT_SETTINGS.haptics,
    reduceMotion: pick(r.reduceMotion, ["auto", "on", "off"] as const, DEFAULT_SETTINGS.reduceMotion),
    captions: pick(r.captions, ["auto", "on", "off"] as const, DEFAULT_SETTINGS.captions),
    marcasGolpe: typeof r.marcasGolpe === "boolean" ? r.marcasGolpe : DEFAULT_SETTINGS.marcasGolpe,
    peleas: pick(r.peleas, ["completas", "cortas"] as const, DEFAULT_SETTINGS.peleas),
    temblor: typeof r.temblor === "boolean" ? r.temblor : DEFAULT_SETTINGS.temblor,
    vibraPelea: typeof r.vibraPelea === "boolean" ? r.vibraPelea : DEFAULT_SETTINGS.vibraPelea,
    sonidosPelea: typeof r.sonidosPelea === "boolean" ? r.sonidosPelea : DEFAULT_SETTINGS.sonidosPelea,
  };
}

export class SettingsStore {
  private value: FeelSettings;
  private listeners = new Set<Listener>();

  constructor(private readonly key = KEY) {
    let raw: unknown = null;
    try {
      const s = storage()?.getItem(key);
      raw = s ? JSON.parse(s) : null;
    } catch {
      raw = null;
    }
    this.value = sanitize(raw);
  }

  get(): Readonly<FeelSettings> {
    return this.value;
  }

  set(patch: Partial<FeelSettings>): void {
    this.value = sanitize({ ...this.value, ...patch });
    try {
      storage()?.setItem(this.key, JSON.stringify(this.value));
    } catch {
      /* sin espacio o bloqueado: el ajuste vale para esta sesión */
    }
    for (const l of this.listeners) l(this.value);
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  /** ¿Hay que reducir el movimiento? Combina el ajuste con la preferencia del sistema. */
  reduceMotion(): boolean {
    const m = this.value.reduceMotion;
    if (m !== "auto") return m === "on";
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /** ¿Mostrar subtítulos de sonidos importantes? */
  captions(): boolean {
    const c = this.value.captions;
    if (c !== "auto") return c === "on";
    return this.value.muted || this.value.master === 0 || this.value.sfx === 0;
  }
}

/** Ajustes compartidos por toda la página. */
export const settings = new SettingsStore();
