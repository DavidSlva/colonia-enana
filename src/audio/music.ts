/**
 * Música generativa, lenta y modal. No hay pistas grabadas: cada pieza se compone al vuelo
 * con una pulsación suave (arpa de dedo), un colchón de acordes y un bajo.
 *
 * - **Ánimo:** dos números. `valence` (-1 triste .. 1 alegre) elige el modo, de más brillante a más
 *   oscuro: lidio, jónico, mixolidio, dórico, eólico, frigio. `tension` (0..1) sube el tempo,
 *   la densidad de notas, agrega pulso grave y deja menos silencio entre piezas.
 * - **Silencio entre piezas:** piezas de ~1 a 2 minutos y luego 20 a 60 s de silencio, para que
 *   el ambiente respire y no canse en sesiones largas. Con tensión alta el silencio casi desaparece.
 * - **Cambios de ánimo:** se aplican en el siguiente compás (sin cortes). Una tensión que salta
 *   (crisis) acorta el silencio y empieza una pieza en ~2 s.
 * - **Batería:** programador con margen (lookahead) de 0,6 s y temporizador de 200 ms; no programa
 *   nada si la música está en silencio o la página oculta.
 */
import type { AudioEngine } from "./engine";

export interface MusicMood {
  /** -1 (duelo) .. 1 (alegría). */
  valence: number;
  /** 0 (calma) .. 1 (peligro). */
  tension: number;
}

export const MOODS = {
  calma: { valence: 0.4, tension: 0.1 },
  esperanza: { valence: 0.8, tension: 0.15 },
  trabajo: { valence: 0.25, tension: 0.35 },
  inquietud: { valence: -0.3, tension: 0.6 },
  peligro: { valence: -0.6, tension: 0.95 },
  duelo: { valence: -0.85, tension: 0.2 },
  triunfo: { valence: 1, tension: 0.45 },
} as const satisfies Record<string, MusicMood>;
export type MoodName = keyof typeof MOODS;

/** Modos de más brillante a más oscuro (semitonos desde la tónica). */
export const MODES: readonly (readonly number[])[] = [
  [0, 2, 4, 6, 7, 9, 11], // lidio
  [0, 2, 4, 5, 7, 9, 11], // jónico
  [0, 2, 4, 5, 7, 9, 10], // mixolidio
  [0, 2, 3, 5, 7, 9, 10], // dórico
  [0, 2, 3, 5, 7, 8, 10], // eólico
  [0, 1, 3, 5, 7, 8, 10], // frigio
];
export const MODE_NAMES = ["lidio", "jónico", "mixolidio", "dórico", "eólico", "frigio"] as const;

export function modeIndex(valence: number): number {
  const v = Math.max(-1, Math.min(1, valence));
  return Math.round(((1 - v) / 2) * (MODES.length - 1));
}

/**
 * Ánimo de la música a partir del estado de la colonia.
 * - avgMood: ánimo medio de los colonos -100..100 (null si no hay módulo de personas).
 * - inBreak: colonos en crisis. hungry: colonos con hambre crítica. drafted: reclutados (combate).
 * - recentDeath: hubo una muerte en el último día de juego.
 */
export function moodFromColony(s: {
  avgMood: number | null;
  alive: number;
  inBreak?: number;
  hungry?: number;
  drafted?: number;
  recentDeath?: boolean;
  food?: number;
}): MusicMood {
  if (s.alive <= 0) return { ...MOODS.duelo };
  let valence = s.avgMood === null ? 0.35 : Math.max(-1, Math.min(1, s.avgMood / 60));
  let tension = 0.15;
  const frac = (n = 0): number => n / Math.max(1, s.alive);
  tension += frac(s.inBreak) * 1.2 + frac(s.hungry) * 0.8;
  if ((s.drafted ?? 0) > 0) tension = Math.max(tension, 0.85);
  if (s.food !== undefined && s.food <= 0) tension += 0.2;
  if (s.recentDeath) {
    valence = Math.min(valence, -0.7);
    tension = Math.min(tension, 0.4);
  }
  return { valence, tension: Math.max(0, Math.min(1, tension)) };
}

/** Azar pequeño y reproducible (mulberry32): la misma semilla da la misma pieza. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ROOTS = [146.83, 164.81, 130.81, 174.61]; // re, mi, do, fa (bajo)

export class Music {
  private mood: MusicMood = { ...MOODS.calma };
  private target: MusicMood = { ...MOODS.calma };
  private timer: ReturnType<typeof setInterval> | null = null;
  private out: GainNode | null = null;
  private rand: () => number;
  private nextTime = 0;
  private step = 0;
  private barsLeft = 0;
  private restUntil = 0;
  private root = ROOTS[0];
  private chord = 0;
  private melodyDeg = 7;
  private noteHold = 0;
  /** Para la vista previa: nombre del modo y estado actuales. */
  status = { playing: false, resting: false, mode: "jónico", bpm: 0 };

  constructor(private readonly engine: AudioEngine, seed = Date.now()) {
    this.rand = rng(seed);
  }

  start(): void {
    const e = this.engine;
    if (this.timer || !e.ctx) return;
    if (!this.out) {
      this.out = e.ctx.createGain();
      this.out.gain.value = 0.9;
      this.out.connect(e.musicBus);
      const send = e.ctx.createGain();
      send.gain.value = 0.25;
      this.out.connect(send);
      send.connect(e.echoSend);
    }
    this.nextTime = e.ctx.currentTime + 0.2;
    this.restUntil = e.ctx.currentTime + 1.5; // un respiro antes de la primera nota
    this.barsLeft = 0;
    this.timer = setInterval(() => this.schedule(), 200);
    this.status.playing = true;
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.status.playing = false;
    if (this.out && this.engine.ctx) {
      const t = this.engine.ctx.currentTime;
      this.out.gain.setTargetAtTime(0, t, 0.3);
      const o = this.out;
      this.out = null;
      setTimeout(() => o.disconnect(), 2000);
    }
  }

  /** Termina el silencio actual y empieza una pieza ya (vista previa, o al abrir la partida). */
  playNow(): void {
    const ctx = this.engine.ctx;
    if (ctx) this.restUntil = ctx.currentTime + 0.1;
  }

  getMood(): Readonly<MusicMood> {
    return this.target;
  }

  setMood(m: MusicMood | MoodName): void {
    const next = typeof m === "string" ? MOODS[m] : m;
    const jump = next.tension - this.target.tension;
    this.target = { valence: Math.max(-1, Math.min(1, next.valence)), tension: Math.max(0, Math.min(1, next.tension)) };
    const ctx = this.engine.ctx;
    // Una crisis no espera a que termine el silencio.
    if (ctx && jump > 0.3 && this.restUntil > ctx.currentTime + 2) this.restUntil = ctx.currentTime + 2;
  }

  private bpm(): number {
    return 54 + this.mood.tension * 34;
  }

  private schedule(): void {
    const e = this.engine;
    const ctx = e.ctx;
    if (!ctx || !this.out) return;
    if (!e.audible("music") || (typeof document !== "undefined" && document.hidden)) {
      this.nextTime = ctx.currentTime + 0.2; // no acumular notas atrasadas
      return;
    }
    if (this.nextTime < ctx.currentTime) this.nextTime = ctx.currentTime + 0.05;
    const ahead = ctx.currentTime + 0.6;
    while (this.nextTime < ahead) {
      if (this.nextTime < this.restUntil) {
        this.status.resting = true;
        this.nextTime = Math.min(this.restUntil, ahead + 0.01);
        continue;
      }
      this.status.resting = false;
      const eighth = 30 / this.bpm();
      if (this.step % 8 === 0) this.bar(this.nextTime, eighth);
      this.eighth(this.nextTime, eighth);
      this.step++;
      this.nextTime += eighth;
      if (this.step % 8 === 0 && --this.barsLeft <= 0) {
        // Fin de la pieza: silencio. Con tensión alta el silencio es corto.
        const rest = this.mood.tension > 0.7 ? 3 : 20 + this.rand() * 40 * (1 - this.mood.tension);
        this.restUntil = this.nextTime + rest;
        this.barsLeft = 0;
      }
    }
  }

  /** Comienzo de compás: aplica el ánimo, cambia acorde cada 2 compases, toca colchón y bajo. */
  private bar(t: number, eighth: number): void {
    if (this.barsLeft <= 0) {
      // Pieza nueva: tónica y largo.
      this.barsLeft = 14 + Math.floor(this.rand() * 14);
      this.root = ROOTS[Math.floor(this.rand() * ROOTS.length)];
      this.step = 0;
      this.chord = 0;
    }
    // Acercar el ánimo al objetivo (cambio gradual a lo largo de 2-3 compases).
    this.mood.valence += (this.target.valence - this.mood.valence) * 0.6;
    this.mood.tension += (this.target.tension - this.mood.tension) * 0.6;
    const mi = modeIndex(this.mood.valence);
    this.status.mode = MODE_NAMES[mi];
    this.status.bpm = Math.round(this.bpm());
    const mode = MODES[mi];
    const barIdx = Math.floor(this.step / 8);
    if (barIdx % 2 === 0) {
      // Cadena de grados: preferir I, IV, V, vi y volver a I a menudo.
      const options = [0, 0, 3, 4, 5, 1, 2];
      this.chord = barIdx === 0 ? 0 : options[Math.floor(this.rand() * options.length)];
      const deg = (d: number): number => this.degFreq(mode, this.chord + d, 1);
      this.pad([deg(0), deg(2), deg(4)], t, eighth * 16);
    }
    this.bass(this.degFreq(mode, this.chord, 0.5), t, eighth * 6);
    if (this.mood.tension > 0.35) this.bass(this.degFreq(mode, this.chord, 0.5), t + eighth * 4, eighth * 3, 0.5);
  }

  private eighth(t: number, eighth: number): void {
    const mi = modeIndex(this.mood.valence);
    const mode = MODES[mi];
    const tension = this.mood.tension;
    // Pulso grave en tensión alta (negras).
    if (tension > 0.6 && this.step % 2 === 0) this.drum(t, this.step % 8 === 0 ? 0.35 : 0.18 * tension);
    if (this.noteHold > 0) {
      this.noteHold--;
      return;
    }
    const density = 0.16 + tension * 0.3 + (this.step % 4 === 0 ? 0.15 : 0);
    if (this.rand() > density) return;
    // Melodía: paseo aleatorio por la escala (pentatónica si hay calma: sin semitonos).
    const scale = tension < 0.45 ? [0, 1, 2, 4, 5] : [0, 1, 2, 3, 4, 5, 6];
    const r = this.rand();
    this.melodyDeg += r < 0.3 ? -1 : r < 0.6 ? 1 : r < 0.75 ? -2 : r < 0.9 ? 2 : 0;
    this.melodyDeg = Math.max(3, Math.min(13, this.melodyDeg));
    const octave = Math.floor(this.melodyDeg / scale.length);
    const idx = ((this.melodyDeg % scale.length) + scale.length) % scale.length;
    const semis = mode[scale[idx]] + octave * 12;
    const f = this.root * 2 * Math.pow(2, semis / 12);
    const len = 1 + Math.floor(this.rand() * 3);
    this.noteHold = len - 1;
    this.pluck(f, t, eighth * (len + 2), 0.12 + this.rand() * 0.05);
  }

  private degFreq(mode: readonly number[], degree: number, octaveMul: number): number {
    const n = mode.length;
    const oct = Math.floor(degree / n);
    const semis = mode[((degree % n) + n) % n] + oct * 12;
    return this.root * octaveMul * Math.pow(2, semis / 12);
  }

  // ---------- Instrumentos ----------
  private pluck(f: number, t: number, dur: number, gain: number): void {
    const ctx = this.engine.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(f * 6, t);
    lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + dur * 0.6);
    for (const [mul, type, amp] of [[1, "triangle", 1], [2, "sine", 0.35]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mul;
      const og = ctx.createGain();
      og.gain.value = amp;
      o.connect(og);
      og.connect(lp);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
    lp.connect(g);
    g.connect(this.out!);
  }

  private pad(freqs: number[], t: number, dur: number): void {
    const ctx = this.engine.ctx!;
    const g = ctx.createGain();
    const peak = 0.045;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + Math.min(1.6, dur * 0.3));
    g.gain.setValueAtTime(peak, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.8);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 700 + this.mood.valence * 200;
    lp.connect(g);
    g.connect(this.out!);
    for (const f of freqs) {
      for (const det of [-6, 6]) {
        const o = ctx.createOscillator();
        o.type = "triangle";
        o.frequency.value = f;
        o.detune.value = det;
        o.connect(lp);
        o.start(t);
        o.stop(t + dur + 0.9);
      }
    }
  }

  private bass(f: number, t: number, dur: number, amp = 1): void {
    const ctx = this.engine.ctx!;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16 * amp, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.out!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private drum(t: number, amp: number): void {
    const ctx = this.engine.ctx!;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g);
    g.connect(this.out!);
    o.start(t);
    o.stop(t + 0.35);
  }
}
