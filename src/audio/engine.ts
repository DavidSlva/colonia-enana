/**
 * Motor de audio con Web Audio: un solo AudioContext, buses (maestro, música, efectos, ambiente),
 * un "eco de cueva" compartido y desbloqueo en el primer gesto del jugador.
 *
 * Reglas para el celular (docs/experiencia/sonido-y-tacto.md):
 * - El contexto se crea y se reanuda dentro de un gesto (pointerup / touchend / click / keydown).
 *   Antes del desbloqueo los sonidos se descartan; no se encolan.
 * - En iPhone se pide la sesión de audio "ambient": respeta el interruptor de silencio
 *   y se mezcla con la música o el pódcast que el jugador ya tenga sonando.
 * - Con la página oculta el contexto se suspende (batería) y se reanuda al volver.
 * - Sin archivos de audio: todo se sintetiza (src/audio/sfx.ts, ambient.ts, music.ts).
 */
import { settings as sharedSettings, type SettingsStore, type FeelSettings } from "../feel/settings";

type AudioCtxCtor = typeof AudioContext;

function audioContextCtor(): AudioCtxCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: AudioCtxCtor; webkitAudioContext?: AudioCtxCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** Opciones de reproducción de un efecto ya resueltas por la posición (ver feedback.ts). */
export interface PlayOpts {
  /** Ganancia extra 0..1 (distancia a la cámara). */
  gain?: number;
  /** -1 (izquierda) .. 1 (derecha). */
  pan?: number;
  /** 0..1: amortiguado por estar en otro nivel o tras la roca. */
  muffle?: number;
  /** Desvío aleatorio de tono, en semitonos (por defecto lo decide la receta). */
  detune?: number;
}

export class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  musicBus!: GainNode;
  sfxBus!: GainNode;
  ambientBus!: GainNode;
  /** Envío al eco de cueva: su nivel sigue a la profundidad (setSpace). */
  echoSend!: GainNode;
  private limiter!: DynamicsCompressorNode;
  private noiseBuf: AudioBuffer | null = null;
  private brownBuf: AudioBuffer | null = null;
  private unlockedFlag = false;
  private gestureSeen = false;
  private voices = 0;
  private lastPlay = new Map<string, number>();
  private unlockListeners = new Set<() => void>();
  private removeGestureHandlers: (() => void) | null = null;
  private visHandler: (() => void) | null = null;

  /** Máximo de voces de efectos simultáneas (cada receta cuenta como una). */
  maxVoices = 12;

  constructor(readonly settings: SettingsStore = sharedSettings) {
    settings.subscribe((s) => this.applySettings(s));
  }

  get unlocked(): boolean {
    return this.unlockedFlag && !!this.ctx && this.ctx.state === "running";
  }

  get now(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  /** ¿Puede este navegador sonar? */
  static supported(): boolean {
    return audioContextCtor() !== null;
  }

  /** Escucha el primer gesto para crear/reanudar el audio. Llamar una vez al iniciar la página. */
  installUnlock(target: EventTarget = typeof window !== "undefined" ? window : (null as unknown as EventTarget)): void {
    if (!target || this.removeGestureHandlers) return;
    const events = ["pointerup", "touchend", "click", "keydown"];
    const handler = (): void => {
      this.unlock();
      if (this.unlocked) {
        this.removeGestureHandlers?.();
        this.removeGestureHandlers = null;
      }
    };
    for (const e of events) target.addEventListener(e, handler, { capture: true, passive: true });
    this.removeGestureHandlers = () => {
      for (const e of events) target.removeEventListener(e, handler, { capture: true });
    };
    if (typeof document !== "undefined" && !this.visHandler) {
      this.visHandler = () => {
        if (!this.ctx) return;
        if (document.hidden) void this.ctx.suspend().catch(() => {});
        else if (this.unlockedFlag) void this.ctx.resume().catch(() => {});
      };
      document.addEventListener("visibilitychange", this.visHandler);
      // iOS puede dejar el contexto "interrupted" tras una llamada o al bloquear la pantalla.
      window.addEventListener("pageshow", this.visHandler);
    }
  }

  /** Avisa cuando el audio queda desbloqueado (para arrancar ambiente y música). */
  onUnlock(cb: () => void): () => void {
    this.unlockListeners.add(cb);
    if (this.unlocked) cb();
    return () => this.unlockListeners.delete(cb);
  }

  /** Crea o reanuda el contexto. Debe llamarse dentro de un gesto del jugador. */
  unlock(): void {
    const Ctor = audioContextCtor();
    if (!Ctor) return;
    if (!this.ctx) {
      // iPhone (Safari 16.4+): sesión "ambient" = respeta el interruptor de silencio y se mezcla.
      const nav = navigator as unknown as { audioSession?: { type: string } };
      try {
        if (nav.audioSession) nav.audioSession.type = "ambient";
      } catch {
        /* iframe de otro origen: se ignora */
      }
      this.ctx = new Ctor({ latencyHint: "interactive" });
      this.build();
    }
    const ctx = this.ctx;
    this.gestureSeen = true;
    // Un búfer silencioso de una muestra "despierta" la salida en iOS antiguos.
    try {
      const b = ctx.createBuffer(1, 1, ctx.sampleRate);
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.connect(ctx.destination);
      s.start();
    } catch {
      /* nada */
    }
    const done = (): void => {
      if (ctx.state !== "running" || this.unlockedFlag) return;
      this.unlockedFlag = true;
      for (const cb of this.unlockListeners) cb();
    };
    if (ctx.state === "running") done();
    else void ctx.resume().then(done, () => {});
  }

  private build(): void {
    const ctx = this.ctx!;
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -10;
    this.limiter.knee.value = 6;
    this.limiter.ratio.value = 8;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.2;
    this.limiter.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.connect(this.limiter);
    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.ambientBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.ambientBus.connect(this.master);

    // Eco de cueva: dos retardos cruzados con filtro pasa bajos (barato, sin convolución).
    this.echoSend = ctx.createGain();
    this.echoSend.gain.value = 0;
    const d1 = ctx.createDelay(1);
    const d2 = ctx.createDelay(1);
    d1.delayTime.value = 0.19;
    d2.delayTime.value = 0.31;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1800;
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    this.echoSend.connect(d1);
    this.echoSend.connect(d2);
    d1.connect(lp);
    d2.connect(lp);
    lp.connect(fb);
    fb.connect(d1);
    lp.connect(wet);
    wet.connect(this.master);
    this.applySettings(this.settings.get());
  }

  private applySettings(s: Readonly<FeelSettings>): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const set = (g: GainNode, v: number): void => {
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(v, t, 0.05);
    };
    set(this.master, s.muted ? 0 : s.master * s.master); // curva cuadrática: el deslizador se siente lineal
    set(this.musicBus, s.music * s.music);
    set(this.sfxBus, s.sfx * s.sfx);
    set(this.ambientBus, s.ambient * s.ambient);
  }

  /** ¿Vale la pena sintetizar algo para este bus? (ahorra batería con volumen en cero). */
  audible(bus: "music" | "sfx" | "ambient"): boolean {
    const s = this.settings.get();
    // Tras el primer gesto el contexto puede tardar unos ms en pasar a "running": lo programado
    // en ese lapso suena igual (así el primer toque ya se oye).
    const ready = !!this.ctx && this.gestureSeen && this.ctx.state !== "closed";
    const hidden = typeof document !== "undefined" && document.hidden;
    return ready && !hidden && !s.muted && s.master > 0 && s[bus] > 0;
  }

  /** Nivel del eco de cueva, 0 (superficie) .. 1 (muy profundo). */
  setSpace(wet: number): void {
    if (!this.ctx) return;
    this.echoSend.gain.setTargetAtTime(Math.max(0, Math.min(1, wet)) * 0.5, this.ctx.currentTime, 0.4);
  }

  /** Ruido blanco de 2 s, compartido. */
  noise(): AudioBuffer {
    if (!this.noiseBuf) {
      const ctx = this.ctx!;
      const n = ctx.sampleRate * 2;
      const b = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = b.getChannelData(0);
      let s = 0x9e3779b9;
      for (let i = 0; i < n; i++) {
        s ^= s << 13;
        s ^= s >>> 17;
        s ^= s << 5;
        d[i] = ((s >>> 0) / 4294967296) * 2 - 1;
      }
      this.noiseBuf = b;
    }
    return this.noiseBuf;
  }

  /** Ruido marrón (grave) de 4 s, para retumbos y viento. */
  brown(): AudioBuffer {
    if (!this.brownBuf) {
      const ctx = this.ctx!;
      const n = ctx.sampleRate * 4;
      const b = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = b.getChannelData(0);
      const w = this.noise().getChannelData(0);
      let last = 0;
      for (let i = 0; i < n; i++) {
        last = (last + 0.02 * w[i % w.length]) / 1.02;
        d[i] = last * 3.5;
      }
      // Fundido en los bordes para que el bucle no haga clic.
      const f = Math.floor(ctx.sampleRate * 0.05);
      for (let i = 0; i < f; i++) {
        const k = i / f;
        d[i] *= k;
        d[n - 1 - i] *= k;
      }
      this.brownBuf = b;
    }
    return this.brownBuf;
  }

  /**
   * Reserva una voz para un efecto. Devuelve false si hay que descartarlo:
   * audio bloqueado, efectos en silencio, demasiadas voces o el mismo sonido hace menos de `cooldownMs`.
   */
  claim(id: string, cooldownMs: number, durationS: number): boolean {
    if (!this.audible("sfx")) return false;
    const nowMs = performance.now();
    const last = this.lastPlay.get(id) ?? -Infinity;
    if (nowMs - last < cooldownMs) return false;
    if (this.voices >= this.maxVoices) return false;
    this.lastPlay.set(id, nowMs);
    this.voices++;
    setTimeout(() => this.voices--, Math.max(50, durationS * 1000));
    return true;
  }

  /**
   * Cadena de salida para un efecto: ganancia → paneo → (filtro de amortiguado) → bus de efectos,
   * con envío al eco. Devuelve el nodo de entrada.
   */
  sfxChain(opts: PlayOpts = {}, echo = 1): AudioNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.value = opts.gain ?? 1;
    let tail: AudioNode = g;
    if (opts.pan && typeof ctx.createStereoPanner === "function") {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, opts.pan));
      tail.connect(p);
      tail = p;
    }
    if (opts.muffle && opts.muffle > 0) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 6000 * Math.pow(0.08, Math.min(1, opts.muffle));
      tail.connect(f);
      tail = f;
    }
    tail.connect(this.sfxBus);
    if (echo > 0) {
      const e = ctx.createGain();
      e.gain.value = echo;
      tail.connect(e);
      e.connect(this.echoSend);
    }
    return g;
  }
}

/** Motor compartido por toda la página. */
export const audio = new AudioEngine();
