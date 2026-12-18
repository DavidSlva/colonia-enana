/**
 * Ambiente por profundidad. Capas continuas que se mezclan según el nivel z que mira el jugador:
 *
 * | Capa     | Superficie (z=0)      | Poco profundo (z 1-3)  | Profundo (z ≥ 4)           |
 * |----------|-----------------------|------------------------|----------------------------|
 * | viento   | fuerte, con ráfagas   | lejano (por el pozo)   | nada                       |
 * | pájaros  | de día, esporádicos   | nada                   | nada                       |
 * | goteo    | nada                  | gotas con eco          | pocas, más lentas          |
 * | retumbo  | nada                  | suave                  | grave y presente           |
 * | entrañas | nada                  | nada                   | zumbido de la montaña      |
 *
 * Batería: los sonidos sueltos (gotas, pájaros) se programan con un temporizador de 250 ms
 * que se detiene si la página está oculta o el ambiente está en silencio.
 */
import type { AudioEngine } from "./engine";
import { Synth } from "./sfx";

interface Loop {
  src: AudioBufferSourceNode;
  gain: GainNode;
  filter: BiquadFilterNode;
  lfo?: OscillatorNode;
}

export interface AmbientMix {
  wind: number;
  birds: number;
  drips: number;
  rumble: number;
  deep: number;
}

/** Mezcla de capas para un nivel z (0 = superficie). Exportada para pruebas y documentación. */
export function mixForDepth(z: number, daylight = 1): AmbientMix {
  const d = Math.max(0, z);
  const lerp = (a: number, b: number, t: number): number => a + (b - a) * Math.max(0, Math.min(1, t));
  if (d === 0) return { wind: 1, birds: daylight, drips: 0, rumble: 0, deep: 0 };
  return {
    wind: d <= 1 ? 0.18 : d <= 3 ? 0.08 : 0,
    birds: 0,
    drips: lerp(1, 0.45, (d - 1) / 5),
    rumble: lerp(0.35, 1, (d - 1) / 5),
    deep: lerp(0, 1, (d - 3) / 4),
  };
}

export class Ambient {
  private loops: Partial<Record<"wind" | "rumble" | "deep", Loop>> = {};
  private deepOsc: OscillatorNode[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private mix: AmbientMix = mixForDepth(0);
  private z = 0;
  private daylight = 1;
  private started = false;

  constructor(private readonly engine: AudioEngine) {}

  get depth(): number {
    return this.z;
  }

  /** Arranca las capas (llamar tras el desbloqueo). Idempotente. */
  start(): void {
    const e = this.engine;
    if (this.started || !e.ctx) return;
    this.started = true;
    const ctx = e.ctx;

    // Viento: ruido marrón por un pasa banda cuya frecuencia y volumen oscilan lento (ráfagas).
    this.loops.wind = this.loop(e.brown(), "bandpass", 420, 0.6);
    const gust = ctx.createOscillator();
    gust.frequency.value = 0.07;
    const gustAmt = ctx.createGain();
    gustAmt.gain.value = 220;
    gust.connect(gustAmt);
    gustAmt.connect(this.loops.wind.filter.frequency);
    gust.start();
    this.loops.wind.lfo = gust;

    // Retumbo: ruido marrón muy filtrado.
    this.loops.rumble = this.loop(e.brown(), "lowpass", 90, 0.7);

    // Entrañas de la montaña: dos senoidales graves que baten despacio.
    const deepG = ctx.createGain();
    deepG.gain.value = 0;
    deepG.connect(e.ambientBus);
    for (const f of [41, 41.6, 61.7]) {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = f > 60 ? 0.15 : 0.35;
      o.connect(g);
      g.connect(deepG);
      o.start();
      this.deepOsc.push(o);
    }
    this.loops.deep = { src: null as unknown as AudioBufferSourceNode, gain: deepG, filter: null as unknown as BiquadFilterNode };

    this.applyMix(0.01);
    this.timer = setInterval(() => this.tick(), 250);
  }

  stop(): void {
    if (!this.started) return;
    this.started = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const l of Object.values(this.loops)) {
      try {
        l?.src?.stop();
        l?.lfo?.stop();
      } catch {
        /* ya detenido */
      }
    }
    for (const o of this.deepOsc) o.stop();
    this.deepOsc = [];
    this.loops = {};
  }

  /** Nivel que mira el jugador. Cambia la mezcla con un fundido de ~1,5 s. */
  setDepth(z: number): void {
    this.z = z;
    this.mix = mixForDepth(z, this.daylight);
    this.engine.setSpace(z === 0 ? 0 : Math.min(1, 0.4 + z * 0.12));
    this.applyMix(0.5);
  }

  /** Luz del día 0..1 (pájaros de día, viento algo más fuerte de noche). */
  setDaylight(v: number): void {
    this.daylight = Math.max(0, Math.min(1, v));
    this.mix = mixForDepth(this.z, this.daylight);
    this.applyMix(2);
  }

  private loop(buf: AudioBuffer, type: BiquadFilterType, f: number, q: number): Loop {
    const ctx = this.engine.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = f;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.engine.ambientBus);
    src.start(0, Math.random() * 3);
    return { src, gain, filter };
  }

  private applyMix(tau: number): void {
    const ctx = this.engine.ctx;
    if (!ctx || !this.started) return;
    const t = ctx.currentTime;
    const set = (l: Loop | undefined, v: number): void => {
      if (!l) return;
      l.gain.gain.cancelScheduledValues(t);
      l.gain.gain.setTargetAtTime(v, t, tau);
    };
    set(this.loops.wind, this.mix.wind * (1.1 - this.daylight * 0.2) * 0.35);
    set(this.loops.rumble, this.mix.rumble * 0.5);
    set(this.loops.deep, this.mix.deep * 0.18);
  }

  /** Programa sonidos sueltos para el próximo cuarto de segundo. */
  private tick(): void {
    const e = this.engine;
    if (!e.ctx || !e.audible("ambient") || (typeof document !== "undefined" && document.hidden)) return;
    const dt = 0.25;
    // Gotas: ~0,8 por segundo a nivel 1, menos en lo profundo.
    if (Math.random() < this.mix.drips * 0.8 * dt) this.drip(Math.random() * dt);
    // Pájaros: frases cortas cada ~6 s de día.
    if (Math.random() < this.mix.birds * dt / 6) this.bird(Math.random() * dt);
    // Crujido lejano de la roca, raro.
    if (Math.random() < this.mix.deep * dt / 25) this.creak(Math.random() * dt);
  }

  private synth(gain: number, pan: number, echo: number): Synth {
    const e = this.engine;
    const ctx = e.ctx!;
    const g = ctx.createGain();
    g.gain.value = gain;
    let tail: AudioNode = g;
    if (typeof ctx.createStereoPanner === "function") {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      tail = p;
    }
    tail.connect(e.ambientBus);
    const s = ctx.createGain();
    s.gain.value = echo;
    tail.connect(s);
    s.connect(e.echoSend);
    return new Synth(ctx, g, ctx.currentTime + 0.02, e, 1);
  }

  private drip(at: number): void {
    const c = this.synth(0.5 + Math.random() * 0.5, Math.random() * 1.6 - 0.8, 1);
    const f = 900 + Math.random() * 1300;
    c.tone({ f, f1: f * 1.9, at, decay: 0.05, gain: 0.12, sweep: 0.03 });
  }

  private bird(at: number): void {
    const c = this.synth(0.35, Math.random() * 1.4 - 0.7, 0);
    const base = 2400 + Math.random() * 1600;
    const notes = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < notes; i++) {
      const f = base * (1 + (Math.random() - 0.5) * 0.3);
      c.tone({ f, f1: f * (Math.random() < 0.5 ? 1.25 : 0.8), at: at + i * 0.11, attack: 0.01, decay: 0.07, gain: 0.05, sweep: 0.06 });
    }
  }

  private creak(at: number): void {
    const c = this.synth(0.6, Math.random() * 1.2 - 0.6, 1);
    c.noise({ type: "lowpass", f: 160, f1: 90, at, attack: 0.3, decay: 1.2, gain: 0.35, brown: true });
    c.tone({ type: "triangle", f: 70, f1: 58, at, attack: 0.2, decay: 0.9, gain: 0.05 });
  }
}
