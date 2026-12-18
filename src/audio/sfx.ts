/**
 * Efectos sintetizados (sin archivos). Cada receta programa unos pocos nodos de Web Audio
 * que se desconectan solos al terminar. Paleta: madera, piedra y metal suaves; nada estridente,
 * porque en el celular se oye con el parlante pequeño y a veces con audífonos de noche.
 *
 * Las recetas son originales. Duración corta (< 0,4 s) para lo frecuente; lo raro puede durar más.
 */
import type { AudioEngine, PlayOpts } from "./engine";

export type SoundId =
  | "tap"
  | "back"
  | "tool"
  | "toggle"
  | "denied"
  | "pause"
  | "resume"
  | "speed"
  | "depth"
  | "designate"
  | "designate_cancel"
  | "dig_rock"
  | "dig_soil"
  | "dig_ore"
  | "dig_fungus"
  | "dig_done"
  | "ore_found"
  | "farm_planted"
  | "harvest"
  | "build_done"
  | "level_up"
  | "need_warning"
  | "crisis"
  | "crisis_end"
  | "death"
  | "draft"
  | "undraft"
  | "arrival"
  | "card"
  | "card_good"
  | "card_bad"
  | "dawn"
  | "dusk"
  | "season"
  | "fire_lit"
  | "fire_out"
  | "hunt_kill"
  | "injury"
  | "birth"
  | "death_old"
  | "first_use";

interface Recipe {
  /** Duración aproximada en segundos (para contar voces). */
  dur: number;
  /** Milisegundos mínimos entre dos disparos del mismo sonido. */
  cooldown: number;
  /** Desvío aleatorio de tono en semitonos (variedad para lo repetitivo). */
  vary: number;
  /** Envío al eco de cueva (0..1). */
  echo: number;
  play(c: Synth): void;
}

/** Pequeño ayudante para escribir recetas. */
export class Synth {
  constructor(
    readonly ctx: AudioContext,
    readonly out: AudioNode,
    readonly t: number,
    readonly engine: AudioEngine,
    /** Multiplicador de frecuencia (desvío de tono). */
    readonly k: number,
  ) {}

  /** Envolvente de ataque y caída exponencial sobre un AudioParam de ganancia. */
  env(g: AudioParam, at: number, attack: number, decay: number, peak: number): void {
    g.setValueAtTime(0.0001, at);
    g.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + Math.max(0.002, attack));
    g.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  }

  /** Tono con barrido de frecuencia. */
  tone(o: {
    type?: OscillatorType;
    f: number;
    f1?: number;
    at?: number;
    attack?: number;
    decay: number;
    gain: number;
    sweep?: number;
    dest?: AudioNode;
  }): void {
    const { ctx } = this;
    const at = this.t + (o.at ?? 0);
    const osc = ctx.createOscillator();
    osc.type = o.type ?? "sine";
    osc.frequency.setValueAtTime(o.f * this.k, at);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1 * this.k, at + (o.sweep ?? o.decay));
    const g = ctx.createGain();
    this.env(g.gain, at, o.attack ?? 0.004, o.decay, o.gain);
    osc.connect(g);
    g.connect(o.dest ?? this.out);
    osc.start(at);
    osc.stop(at + (o.attack ?? 0.004) + o.decay + 0.05);
  }

  /** Campana: parciales inarmónicos con caída más rápida en los agudos. */
  bell(f: number, at: number, decay: number, gain: number, partials: number[] = [1, 2.76, 5.4]): void {
    partials.forEach((p, i) => this.tone({ f: f * p, at, decay: decay / (1 + i * 0.8), gain: gain / (1 + i * 1.5) }));
  }

  /** Ráfaga de ruido filtrado. */
  noise(o: {
    type?: BiquadFilterType;
    f: number;
    f1?: number;
    q?: number;
    at?: number;
    attack?: number;
    decay: number;
    gain: number;
    brown?: boolean;
  }): void {
    const { ctx } = this;
    const at = this.t + (o.at ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = o.brown ? this.engine.brown() : this.engine.noise();
    const off = Math.random() * 1.5;
    const flt = ctx.createBiquadFilter();
    flt.type = o.type ?? "bandpass";
    flt.frequency.setValueAtTime(o.f, at);
    if (o.f1) flt.frequency.exponentialRampToValueAtTime(o.f1, at + (o.attack ?? 0.003) + o.decay);
    flt.Q.value = o.q ?? 1;
    const g = ctx.createGain();
    this.env(g.gain, at, o.attack ?? 0.003, o.decay, o.gain);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.out);
    src.start(at, off);
    src.stop(at + (o.attack ?? 0.003) + o.decay + 0.05);
  }
}

/** Notas (Hz) de una escala pentatónica en re, usada por los avisos positivos. */
const D = 293.66;
const st = (n: number): number => D * Math.pow(2, n / 12);

const pick = (c: Synth, base: number, ring: number, gain: number, at = 0): void => {
  // Golpe de pico: clic de ruido agudo + cuerpo grave + "tin" corto.
  c.noise({ f: 2400, q: 2.5, decay: 0.05, gain: gain * 0.9, at });
  c.tone({ f: base, f1: base * 0.6, decay: 0.07, gain: gain * 0.7, at });
  if (ring > 0) c.tone({ type: "triangle", f: ring, decay: 0.09, gain: gain * 0.25, at });
};

export const RECIPES: Record<SoundId, Recipe> = {
  // ---------- Interfaz: madera suave, muy cortos ----------
  tap: {
    dur: 0.06, cooldown: 30, vary: 0.4, echo: 0,
    play: (c) => {
      c.tone({ type: "triangle", f: 640, f1: 520, decay: 0.045, gain: 0.22 });
      c.noise({ f: 3500, q: 1.2, decay: 0.012, gain: 0.08 });
    },
  },
  back: {
    dur: 0.08, cooldown: 30, vary: 0.2, echo: 0,
    play: (c) => {
      c.tone({ type: "triangle", f: 560, f1: 400, decay: 0.06, gain: 0.2 });
    },
  },
  tool: {
    dur: 0.15, cooldown: 40, vary: 0, echo: 0,
    play: (c) => {
      c.tone({ type: "triangle", f: st(7), decay: 0.06, gain: 0.18 });
      c.tone({ type: "triangle", f: st(12), decay: 0.09, gain: 0.16, at: 0.05 });
    },
  },
  toggle: {
    dur: 0.08, cooldown: 30, vary: 0, echo: 0,
    play: (c) => {
      c.noise({ f: 1800, q: 4, decay: 0.02, gain: 0.15 });
      c.tone({ f: 980, decay: 0.04, gain: 0.1 });
    },
  },
  denied: {
    dur: 0.25, cooldown: 250, vary: 0, echo: 0,
    play: (c) => {
      const lp = c.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 700;
      lp.connect(c.out);
      c.tone({ type: "square", f: 155, decay: 0.08, gain: 0.12, dest: lp });
      c.tone({ type: "square", f: 146, decay: 0.1, gain: 0.12, at: 0.11, dest: lp });
    },
  },
  pause: {
    dur: 0.2, cooldown: 80, vary: 0, echo: 0,
    play: (c) => {
      c.tone({ type: "triangle", f: st(12), f1: st(0), decay: 0.16, gain: 0.14, sweep: 0.12 });
    },
  },
  resume: {
    dur: 0.2, cooldown: 80, vary: 0, echo: 0,
    play: (c) => {
      c.tone({ type: "triangle", f: st(0), f1: st(12), decay: 0.14, gain: 0.14, sweep: 0.1 });
    },
  },
  speed: {
    dur: 0.1, cooldown: 60, vary: 0, echo: 0,
    play: (c) => {
      c.tone({ type: "triangle", f: st(9), decay: 0.04, gain: 0.14 });
      c.tone({ type: "triangle", f: st(14), decay: 0.05, gain: 0.12, at: 0.04 });
    },
  },
  depth: {
    // Cambio de nivel: un "whoosh" grave hacia abajo o arriba (el tono lo da k).
    dur: 0.3, cooldown: 120, vary: 0, echo: 0.6,
    play: (c) => {
      c.noise({ type: "lowpass", f: 1400, f1: 300, q: 0.7, attack: 0.04, decay: 0.22, gain: 0.18 });
      c.tone({ f: 180, f1: 110, decay: 0.2, gain: 0.12 });
    },
  },

  // ---------- Órdenes sobre el mapa ----------
  designate: {
    // Tiza sobre piedra: raspón agudo y corto.
    dur: 0.1, cooldown: 45, vary: 1.5, echo: 0.2,
    play: (c) => {
      c.noise({ f: 3200, f1: 4200, q: 3, attack: 0.01, decay: 0.06, gain: 0.16 });
      c.tone({ type: "triangle", f: 880, decay: 0.03, gain: 0.06 });
    },
  },
  designate_cancel: {
    dur: 0.12, cooldown: 45, vary: 1, echo: 0.1,
    play: (c) => {
      c.noise({ f: 2600, f1: 1200, q: 3, attack: 0.01, decay: 0.08, gain: 0.14 });
    },
  },

  // ---------- Excavación por material ----------
  dig_rock: {
    dur: 0.12, cooldown: 90, vary: 2, echo: 0.8,
    play: (c) => pick(c, 210, 3100, 0.28),
  },
  dig_soil: {
    dur: 0.15, cooldown: 90, vary: 2, echo: 0.5,
    play: (c) => {
      c.noise({ type: "lowpass", f: 700, q: 0.8, decay: 0.11, gain: 0.32 });
      c.tone({ f: 120, f1: 80, decay: 0.08, gain: 0.25 });
    },
  },
  dig_ore: {
    dur: 0.35, cooldown: 90, vary: 1, echo: 0.9,
    play: (c) => {
      pick(c, 230, 0, 0.26);
      c.bell(st(24), 0.005, 0.3, 0.07, [1, 1.5]);
    },
  },
  dig_fungus: {
    dur: 0.18, cooldown: 90, vary: 2, echo: 0.4,
    play: (c) => {
      c.noise({ type: "lowpass", f: 400, f1: 1600, q: 3, decay: 0.12, gain: 0.22 });
      c.tone({ f: 260, f1: 520, decay: 0.08, gain: 0.12, sweep: 0.06 });
    },
  },
  dig_done: {
    // Desmoronamiento: varios granos de grava.
    dur: 0.45, cooldown: 120, vary: 1, echo: 0.9,
    play: (c) => {
      for (let i = 0; i < 5; i++) {
        c.noise({ f: 900 + Math.random() * 1400, q: 1.5, at: i * 0.05 + Math.random() * 0.03, decay: 0.07, gain: 0.18 - i * 0.025 });
      }
      c.noise({ type: "lowpass", f: 300, decay: 0.3, gain: 0.25, brown: true });
    },
  },
  ore_found: {
    // Destello: arpegio pentatónico de campanas.
    dur: 1.2, cooldown: 600, vary: 0, echo: 0.8,
    play: (c) => {
      [0, 4, 7, 12].forEach((n, i) => c.bell(st(12 + n), i * 0.09, 0.9, 0.1));
      c.noise({ type: "highpass", f: 7000, decay: 0.4, gain: 0.03, at: 0.2 });
    },
  },
  farm_planted: {
    dur: 0.3, cooldown: 120, vary: 1, echo: 0.2,
    play: (c) => {
      c.noise({ type: "lowpass", f: 900, q: 0.7, decay: 0.12, gain: 0.2 });
      c.tone({ f: 420, f1: 700, decay: 0.12, gain: 0.12, at: 0.08, sweep: 0.08 });
    },
  },
  harvest: {
    dur: 0.35, cooldown: 150, vary: 1, echo: 0.2,
    play: (c) => {
      c.noise({ f: 2200, q: 0.9, attack: 0.03, decay: 0.15, gain: 0.12 });
      c.tone({ type: "triangle", f: st(7), decay: 0.12, gain: 0.12, at: 0.1 });
      c.tone({ type: "triangle", f: st(12), decay: 0.18, gain: 0.1, at: 0.17 });
    },
  },
  build_done: {
    dur: 0.3, cooldown: 150, vary: 1, echo: 0.6,
    play: (c) => {
      c.tone({ type: "triangle", f: 330, f1: 260, decay: 0.08, gain: 0.25 });
      c.tone({ type: "triangle", f: 330, f1: 260, decay: 0.1, gain: 0.25, at: 0.12 });
    },
  },

  // ---------- Personas ----------
  level_up: {
    dur: 1.4, cooldown: 800, vary: 0, echo: 0.6,
    play: (c) => {
      [0, 2, 4, 7, 9].forEach((n, i) => c.tone({ type: "triangle", f: st(12 + n), at: i * 0.07, decay: 0.35, gain: 0.11 }));
      c.bell(st(24), 0.38, 1.0, 0.07);
    },
  },
  need_warning: {
    // Dos tonos suaves que bajan (tercera menor): "algo falta", sin alarma.
    dur: 0.6, cooldown: 2500, vary: 0, echo: 0.4,
    play: (c) => {
      c.tone({ type: "triangle", f: st(3), attack: 0.02, decay: 0.25, gain: 0.14 });
      c.tone({ type: "triangle", f: st(0), attack: 0.02, decay: 0.35, gain: 0.14, at: 0.22 });
    },
  },
  crisis: {
    // Tritono grave que late: tenso pero no estridente.
    dur: 1.6, cooldown: 3000, vary: 0, echo: 0.7,
    play: (c) => {
      const { ctx } = c;
      const g = ctx.createGain();
      g.gain.value = 0;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 6;
      const lg = ctx.createGain();
      lg.gain.value = 0.5;
      lfo.connect(lg);
      lg.connect(g.gain);
      const env = ctx.createGain();
      c.env(env.gain, c.t, 0.08, 1.3, 0.3);
      g.connect(env);
      env.connect(c.out);
      for (const f of [st(-12), st(-6)]) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = f;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 500;
        o.connect(lp);
        lp.connect(g);
        o.start(c.t);
        o.stop(c.t + 1.5);
      }
      lfo.start(c.t);
      lfo.stop(c.t + 1.5);
    },
  },
  crisis_end: {
    dur: 0.8, cooldown: 1500, vary: 0, echo: 0.5,
    play: (c) => {
      c.tone({ type: "triangle", f: st(-6), f1: st(-5), decay: 0.3, gain: 0.12, sweep: 0.2 });
      c.tone({ type: "triangle", f: st(7), decay: 0.5, gain: 0.1, at: 0.2 });
    },
  },
  death: {
    // Una campanada grave y larga. Única y reconocible.
    dur: 3.5, cooldown: 4000, vary: 0, echo: 1,
    play: (c) => {
      c.bell(st(-17), 0, 3.2, 0.3, [0.5, 1, 1.19, 1.56, 2.0, 2.74]);
      c.noise({ type: "lowpass", f: 200, decay: 1.5, gain: 0.15, brown: true });
    },
  },
  draft: {
    // Tambor: llamado a las armas.
    dur: 0.4, cooldown: 200, vary: 0, echo: 0.7,
    play: (c) => {
      c.tone({ f: 95, f1: 50, decay: 0.25, gain: 0.45, sweep: 0.15 });
      c.noise({ type: "lowpass", f: 1200, decay: 0.08, gain: 0.2 });
      c.tone({ f: 95, f1: 50, decay: 0.18, gain: 0.3, at: 0.14, sweep: 0.12 });
    },
  },
  undraft: {
    dur: 0.3, cooldown: 200, vary: 0, echo: 0.4,
    play: (c) => {
      c.tone({ f: 80, f1: 55, decay: 0.2, gain: 0.25, sweep: 0.15 });
    },
  },
  arrival: {
    // Cuerno lejano: alguien llega.
    dur: 1.4, cooldown: 2000, vary: 0, echo: 0.5,
    play: (c) => {
      const lp = c.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 900;
      lp.connect(c.out);
      c.tone({ type: "sawtooth", f: st(-12), attack: 0.15, decay: 0.5, gain: 0.12, dest: lp });
      c.tone({ type: "sawtooth", f: st(-5), attack: 0.15, decay: 0.8, gain: 0.12, at: 0.4, dest: lp });
    },
  },

  // ---------- Historia ----------
  card: {
    // Pergamino que se abre + campanilla neutra.
    dur: 0.8, cooldown: 600, vary: 0, echo: 0.3,
    play: (c) => {
      c.noise({ type: "highpass", f: 1500, f1: 5000, attack: 0.05, decay: 0.18, gain: 0.08 });
      c.bell(st(19), 0.12, 0.6, 0.09);
    },
  },
  card_good: {
    dur: 1.0, cooldown: 600, vary: 0, echo: 0.3,
    play: (c) => {
      c.noise({ type: "highpass", f: 1500, f1: 5000, attack: 0.05, decay: 0.18, gain: 0.08 });
      c.bell(st(12), 0.12, 0.7, 0.08);
      c.bell(st(19), 0.24, 0.8, 0.08);
    },
  },
  card_bad: {
    dur: 1.6, cooldown: 600, vary: 0, echo: 0.6,
    play: (c) => {
      c.noise({ type: "highpass", f: 1500, f1: 4000, attack: 0.05, decay: 0.18, gain: 0.07 });
      const lp = c.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 600;
      lp.connect(c.out);
      c.tone({ type: "sawtooth", f: st(-14), attack: 0.2, decay: 1.0, gain: 0.16, at: 0.08, dest: lp });
      c.tone({ type: "sawtooth", f: st(-13), attack: 0.2, decay: 1.0, gain: 0.1, at: 0.08, dest: lp });
    },
  },
  dawn: {
    dur: 1.2, cooldown: 5000, vary: 0, echo: 0.3,
    play: (c) => {
      c.bell(st(16), 0, 1.0, 0.06);
      c.bell(st(21), 0.25, 1.0, 0.05);
    },
  },
  dusk: {
    dur: 1.2, cooldown: 5000, vary: 0, echo: 0.3,
    play: (c) => {
      c.bell(st(9), 0, 1.0, 0.06);
      c.bell(st(4), 0.25, 1.2, 0.05);
    },
  },
  season: {
    dur: 2.2, cooldown: 5000, vary: 0, echo: 0.6,
    play: (c) => {
      [0, 7, 12, 14, 19].forEach((n, i) => c.bell(st(n), i * 0.22, 1.4, 0.07));
    },
  },

  // ---------- Edad de piedra (fase 3) ----------
  first_use: {
    // Fase 6e, la primera vez que se usa un saber: un golpe de madera y tres campanitas que suben, más suave que
    // descubrir (level_up) para que no compitan.
    dur: 1.3, cooldown: 1500, vary: 0, echo: 0.5,
    play: (c) => {
      c.noise({ type: "bandpass", f: 900, q: 3, attack: 0.005, decay: 0.08, gain: 0.12, brown: true });
      [7, 11, 14].forEach((n, i) => c.bell(st(12 + n), 0.12 + i * 0.13, 0.7, 0.06));
    },
  },
  fire_lit: {
    // Soplo que prende y unos chasquidos de leña.
    dur: 0.7, cooldown: 800, vary: 1, echo: 0.3,
    play: (c) => {
      c.noise({ type: "lowpass", f: 300, f1: 1800, attack: 0.12, decay: 0.3, gain: 0.18, brown: true });
      for (let i = 0; i < 4; i++) c.noise({ type: "highpass", f: 2500 + i * 600, q: 2, at: 0.15 + i * 0.09 + Math.random() * 0.04, decay: 0.025, gain: 0.1 });
    },
  },
  fire_out: {
    // Siseo que se apaga.
    dur: 0.6, cooldown: 1500, vary: 0, echo: 0.3,
    play: (c) => c.noise({ type: "highpass", f: 3000, f1: 900, attack: 0.02, decay: 0.5, gain: 0.08 }),
  },
  hunt_kill: {
    // Golpe sordo y dos notas que suben: presa abatida.
    dur: 0.6, cooldown: 600, vary: 0, echo: 0.4,
    play: (c) => {
      c.tone({ f: 110, f1: 60, decay: 0.18, gain: 0.35, sweep: 0.12 });
      c.noise({ type: "lowpass", f: 800, decay: 0.08, gain: 0.18 });
      c.tone({ type: "triangle", f: st(7), at: 0.16, decay: 0.15, gain: 0.1 });
      c.tone({ type: "triangle", f: st(12), at: 0.26, decay: 0.25, gain: 0.1 });
    },
  },
  birth: {
    // Cuna: arpegio mayor ascendente, suave, con dos campanillas altas. Lo contrario de la campanada de muerte.
    dur: 2.0, cooldown: 3000, vary: 0, echo: 0.6,
    play: (c) => {
      [0, 4, 7, 12].forEach((n, i) => c.tone({ type: "sine", f: st(12 + n), at: i * 0.12, attack: 0.03, decay: 0.6, gain: 0.1 }));
      c.bell(st(31), 0.5, 1.1, 0.05);
      c.bell(st(28), 0.72, 1.2, 0.04);
    },
  },
  death_old: {
    // Vejez: campana media, larga y en mayor (quinta abajo), sin ruido grave: despedida, no tragedia.
    dur: 3.0, cooldown: 4000, vary: 0, echo: 0.9,
    play: (c) => {
      c.bell(st(-5), 0, 2.6, 0.14);
      c.tone({ type: "triangle", f: st(-12), at: 0.4, attack: 0.3, decay: 1.6, gain: 0.07 });
      c.tone({ type: "triangle", f: st(-5), at: 0.4, attack: 0.3, decay: 1.6, gain: 0.05 });
    },
  },
  injury: {
    // Zarpazo (ruido que barre hacia abajo) y un tono grave corto.
    dur: 0.6, cooldown: 1200, vary: 1, echo: 0.5,
    play: (c) => {
      c.noise({ f: 3200, f1: 700, q: 1.2, attack: 0.005, decay: 0.16, gain: 0.16 });
      c.tone({ type: "triangle", f: st(-9), f1: st(-12), at: 0.1, attack: 0.01, decay: 0.35, gain: 0.16 });
    },
  },
};

export const SOUND_IDS = Object.keys(RECIPES) as SoundId[];

/**
 * Toca un efecto. Devuelve false si se descartó (audio bloqueado, en silencio, enfriamiento o
 * demasiadas voces). Nunca lanza errores: el sonido es un adorno.
 */
export function playSfx(engine: AudioEngine, id: SoundId, opts: PlayOpts = {}): boolean {
  const r = RECIPES[id];
  if (!r || !engine.ctx) return false;
  if (!engine.claim(id, r.cooldown, r.dur)) return false;
  try {
    const semis = opts.detune ?? (r.vary ? (Math.random() * 2 - 1) * r.vary : 0);
    const out = engine.sfxChain(opts, r.echo);
    const synth = new Synth(engine.ctx, out, engine.ctx.currentTime + 0.005, engine, Math.pow(2, semis / 12));
    r.play(synth);
    // El nodo de salida queda sin referencias cuando terminan sus fuentes.
    return true;
  } catch {
    return false;
  }
}
