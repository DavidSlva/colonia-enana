/**
 * Peleas, parte 6 ("Sonido, vibración y «Seguir la pelea»", 2026-12-26): lo que se oye, se siente y tiembla de una
 * pelea en la vista 3D. Va con el motor (src/tres/motor.ts, cargado con import()): nada de esto entra en el bundle de
 * la pantalla. Cada cuadro el motor junta los ecos de la pelea, la llegada, el asalto y la caza (src/tres/ecos.ts) y
 * esto los toca una vez cada uno:
 *
 * - Sonido sintetizado con el motor de audio del juego (src/audio/engine.ts, el mismo bus de efectos, su eco de cueva y
 *   su limitador), sin archivos, con la paleta de src/audio/sfx.ts (madera, piedra y metal suaves; los graves pasan
 *   por un filtro para no saturar el parlante chico). Volumen y paneo según la cámara (`oir`), como mucho
 *   `VOCES_MAX` a la vez. Se apaga con "Sonidos de pelea" (o con Efectos y Silencio, como todo).
 * - Vibración corta (src/feel/haptics.ts: `golpe`, `caida`, `rugido`) en los golpes que deciden, la caída de uno
 *   nuestro y el rugido; con "Vibración" y "Vibración en peleas".
 * - Temblor de la pantalla en el rugido y en la puerta que cede: se suma a la cámara al dibujar, sin tocar el ángulo
 *   que guarda el jugador; con "Temblor de pantalla" y nunca con "Reducir movimiento".
 * - Subtítulo del rugido y de la puerta (src/feel/feedback.ts) para quien juega sin sonido.
 *
 * Los navegadores no dejan sonar nada antes del primer toque: el motor de audio se desbloquea solo con el primer gesto
 * (engine.ts, `installUnlock`); hasta entonces los ecos se descartan (no se encolan).
 */
import { audio } from "../audio/engine";
import { Synth } from "../audio/sfx";
import { haptics } from "../feel/haptics";
import { feedback } from "../feel/feedback";
import { settings } from "../feel/settings";
import { Shake } from "../feel/tween";
import type { ArmaGolpe } from "../core/protocol";
import { FUERTES, Oido, Voces, oir, type Eco, type Oyente, type SonidoPelea as Son, type VibraPelea } from "./ecos";

/** Volumen general de los sonidos de pelea (bajo los avisos de la interfaz: es la escena, no un aviso). */
const VOL = 0.8;
/** Lo que dura cada uno (para contar voces). */
const DURA: Record<Son, number> = { golpe: 0.25, bloqueo: 0.25, caida: 0.7, rugido: 1.7, temblor: 1.1, ariete: 0.3, puerta: 1.1, zanja: 0.6, techo: 1.3 };
/** Envío al eco de cueva. */
const ECO: Record<Son, number> = { golpe: 0.4, bloqueo: 0.4, caida: 0.5, rugido: 0.8, temblor: 0.6, ariete: 0.7, puerta: 0.8, zanja: 0.5, techo: 0.8 };
/** Milisegundos mínimos entre dos vibraciones de pelea del mismo tipo (un lance con varios golpes no zumba). */
const VIBRA_GAP: Record<VibraPelea, number> = { golpe: 450, caida: 700, rugido: 1500 };

/** Una voz grave con vibrato y su propio filtro (el rugido): la sierra cruda satura el parlante del teléfono. */
function voz(c: Synth, o: { type: OscillatorType; f: number; f1: number; at?: number; attack: number; decay: number; gain: number; vib?: number; vibHz?: number; lp?: number }): void {
  const { ctx } = c;
  const at = c.t + (o.at ?? 0);
  const osc = ctx.createOscillator();
  osc.type = o.type;
  osc.frequency.setValueAtTime(o.f * c.k, at);
  osc.frequency.exponentialRampToValueAtTime(o.f1 * c.k, at + o.attack + o.decay);
  const end = at + o.attack + o.decay + 0.05;
  if (o.vib) {
    const l = ctx.createOscillator(), lg = ctx.createGain();
    l.frequency.value = o.vibHz ?? 18;
    lg.gain.value = o.vib;
    l.connect(lg);
    lg.connect(osc.frequency);
    l.start(at);
    l.stop(end);
  }
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = o.lp ?? 900;
  const g = ctx.createGain();
  c.env(g.gain, at, o.attack, o.decay, o.gain);
  osc.connect(f);
  f.connect(g);
  g.connect(c.out);
  osc.start(at);
  osc.stop(end);
}

/** El golpe según el arma: madera y carne para la maza y el puño, el filo que corta, la piedra de la honda. */
function golpe(c: Synth, arma: ArmaGolpe, f: number): void {
  const v = 0.6 + 0.4 * f;
  switch (arma) {
    case "lanza":
      c.noise({ f: 2600, q: 2, decay: 0.04, gain: 0.16 * v });
      c.tone({ f: 150, f1: 70, decay: 0.1, gain: 0.3 * v });
      break;
    case "maza":
      c.tone({ f: 95, f1: 45, decay: 0.18, gain: 0.4 * v });
      c.noise({ type: "lowpass", f: 900, decay: 0.08, gain: 0.26 * v });
      break;
    case "hacha":
      c.noise({ f: 1800, f1: 600, q: 1.4, decay: 0.07, gain: 0.22 * v });
      c.tone({ f: 165, f1: 80, decay: 0.12, gain: 0.3 * v });
      break;
    case "espada":
      c.noise({ f: 3600, f1: 1500, q: 3, decay: 0.09, gain: 0.17 * v });
      c.tone({ type: "triangle", f: 1180, decay: 0.05, gain: 0.05 * v });
      c.tone({ f: 140, f1: 80, at: 0.02, decay: 0.08, gain: 0.2 * v });
      break;
    case "honda":
      c.noise({ type: "highpass", f: 2600, f1: 1500, decay: 0.05, gain: 0.18 * v });
      c.tone({ type: "triangle", f: 720, f1: 380, decay: 0.1, gain: 0.12 * v });
      break;
    case "garra":
    case "mordida":
      c.noise({ f: 3200, f1: 700, q: 1.2, attack: 0.005, decay: 0.14, gain: 0.18 * v });
      c.tone({ f: 120, f1: 55, decay: 0.15, gain: 0.28 * v });
      break;
    default: // a mano
      c.tone({ f: 150, f1: 60, decay: 0.09, gain: 0.3 * v });
      c.noise({ type: "lowpass", f: 1200, decay: 0.04, gain: 0.14 * v });
  }
}

/** La voz de cada Grande (por su cuerpo, el orden de `CUERPOS`): cada una ruge a su manera. */
const RUGIDOS: ((c: Synth) => void)[] = [
  // serpentina: un siseo largo sobre un bramido bajo.
  (c) => { c.noise({ f: 3200, f1: 1800, q: 1.5, attack: 0.2, decay: 1.1, gain: 0.16 }); voz(c, { type: "sawtooth", f: 120, f1: 70, attack: 0.25, decay: 1.0, gain: 0.22, vib: 6, vibHz: 9 }); },
  // mole: muy grave, como una roca que se mueve.
  (c) => { voz(c, { type: "sawtooth", f: 62, f1: 32, attack: 0.2, decay: 1.3, gain: 0.34, vib: 4, vibHz: 7, lp: 600 }); c.noise({ type: "lowpass", f: 400, f1: 120, attack: 0.15, decay: 1.2, gain: 0.3, brown: true }); },
  // alada: chillido que baja.
  (c) => { voz(c, { type: "sawtooth", f: 340, f1: 170, attack: 0.08, decay: 0.9, gain: 0.16, vib: 22, vibHz: 16, lp: 1600 }); c.noise({ f: 1800, f1: 900, q: 2, attack: 0.08, decay: 0.8, gain: 0.12 }); },
  // coraza: hueco y grave, como un tambor.
  (c) => { voz(c, { type: "triangle", f: 58, f1: 34, attack: 0.15, decay: 1.2, gain: 0.42, vib: 3, vibHz: 5, lp: 500 }); c.noise({ f: 320, f1: 160, q: 1, attack: 0.15, decay: 1.0, gain: 0.22 }); },
  // gusano: gorgoteo de la tierra.
  (c) => { voz(c, { type: "sawtooth", f: 85, f1: 40, attack: 0.2, decay: 1.2, gain: 0.28, vib: 26, vibHz: 28, lp: 700 }); c.noise({ type: "lowpass", f: 600, f1: 150, attack: 0.2, decay: 1.1, gain: 0.26, brown: true }); },
  // seis patas: chasquidos y un bramido.
  (c) => {
    for (let j = 0; j < 5; j++) c.noise({ f: 2400, q: 3, at: j * 0.07, decay: 0.03, gain: 0.12 });
    voz(c, { type: "sawtooth", f: 112, f1: 60, at: 0.3, attack: 0.15, decay: 0.9, gain: 0.26, vib: 10, vibHz: 11 });
  },
  // raigambre: crujido de madera vieja.
  (c) => {
    for (let j = 0; j < 6; j++) c.noise({ f: 900 + j * 120, q: 4, at: j * 0.12, decay: 0.06, gain: 0.12 });
    voz(c, { type: "sawtooth", f: 72, f1: 40, attack: 0.3, decay: 1.1, gain: 0.26, vib: 5, vibHz: 6, lp: 650 });
  },
  // cresta: el bramido de siempre, medio.
  (c) => { voz(c, { type: "sawtooth", f: 150, f1: 70, attack: 0.18, decay: 1.2, gain: 0.26, vib: 11, vibHz: 11 }); voz(c, { type: "square", f: 100, f1: 55, attack: 0.2, decay: 1.1, gain: 0.12, vib: 6 }); },
];

function tocar(c: Synth, e: Eco): void {
  switch (e.son) {
    case "golpe": return golpe(c, e.arma ?? "punos", e.f);
    case "bloqueo":
      c.tone({ type: "triangle", f: 330, f1: 140, decay: 0.1, gain: 0.2 });
      c.tone({ f: 120, f1: 55, decay: 0.2, gain: 0.22 });
      c.noise({ f: 1800, f1: 700, q: 1.5, decay: 0.06, gain: 0.18 });
      return;
    case "caida":
      c.tone({ f: 80, f1: 32, decay: 0.45, gain: 0.42 * e.f });
      c.noise({ type: "lowpass", f: 420, f1: 60, decay: 0.6, gain: 0.32 * e.f, brown: true });
      return;
    case "rugido": return RUGIDOS[((e.cuerpo ?? 7) % 8 + 8) % 8](c);
    case "temblor":
      c.noise({ type: "lowpass", f: 160, f1: 50, attack: 0.08, decay: 0.5 + 0.5 * e.f, gain: 0.45 * e.f, brown: true });
      c.tone({ f: 58, f1: 34, attack: 0.06, decay: 0.4 + 0.5 * e.f, gain: 0.3 * e.f });
      return;
    case "ariete":
      c.tone({ f: 110, f1: 55, decay: 0.22, gain: 0.42 * e.f });
      c.noise({ type: "lowpass", f: 700, decay: 0.1, gain: 0.28 * e.f });
      c.tone({ type: "triangle", f: 210, f1: 150, decay: 0.08, gain: 0.1 * e.f });
      return;
    case "puerta":
      c.noise({ f: 2200, f1: 500, q: 1.2, decay: 0.25, gain: 0.26 });
      for (const [at, f0] of [[0, 120], [0.06, 150], [0.13, 100]] as const) c.tone({ f: f0, f1: f0 * 0.5, at, decay: 0.12, gain: 0.3 });
      c.noise({ type: "lowpass", f: 500, f1: 80, at: 0.22, decay: 0.8, gain: 0.34, brown: true });
      c.tone({ f: 70, f1: 30, at: 0.24, decay: 0.5, gain: 0.32 });
      return;
    case "zanja":
      for (const at of [0, 0.04, 0.09, 0.15]) c.noise({ f: 2500, q: 3, at, decay: 0.03, gain: 0.14 });
      c.tone({ f: 90, f1: 40, at: 0.18, decay: 0.25, gain: 0.34 });
      c.noise({ type: "lowpass", f: 800, f1: 200, at: 0.2, decay: 0.4, gain: 0.2, brown: true });
      return;
    case "techo":
      for (let j = 0; j < 6; j++) {
        const at = 0.05 + j * 0.09 + (j % 2) * 0.03;
        c.noise({ type: "highpass", f: 2200, at, decay: 0.05, gain: 0.12 });
        c.tone({ type: "triangle", f: 520 - j * 40, f1: 300, at, decay: 0.09, gain: 0.1 });
      }
      c.noise({ type: "lowpass", f: 300, f1: 60, decay: 1.1, gain: 0.4, brown: true });
      return;
  }
}

/** Lo que el motor llama cada cuadro. Un solo objeto por vista 3D. */
export class SonidoPelea {
  private readonly oido = new Oido();
  private readonly voces = new Voces();
  private readonly ultVibra: Record<VibraPelea, number> = { golpe: -1e9, caida: -1e9, rugido: -1e9 };
  /** El temblor de la pantalla (trauma 0..1 → desplazamiento 0..1, que el motor escala con la distancia de la cámara). */
  readonly temblor = new Shake();
  /** Cuántos sonaron (para medir y para las pruebas de la página). */
  sonaron = 0;

  constructor() {
    this.temblor.maxOffset = 1;
    this.temblor.decay = 1.8;
  }

  /** Los ecos de este cuadro: suenan, vibran y tiemblan los que todavía no lo hicieron. */
  cuadro(ecos: readonly Eco[], o: Oyente, ahoraMs: number, dt: number): void {
    const s = settings.get();
    if (ecos.length) {
      const nuevos = this.oido.nuevos(ecos, ahoraMs);
      for (const e of nuevos) {
        if (s.sonidosPelea) this.sonar(e, o);
        if (e.vibra && s.vibraPelea && ahoraMs - this.ultVibra[e.vibra] > VIBRA_GAP[e.vibra] && oir(e, o)) {
          this.ultVibra[e.vibra] = ahoraMs;
          haptics.play(e.vibra);
        }
        if (e.tiembla && s.temblor && oir(e, o)) this.temblor.add(e.tiembla);
        if (e.son === "rugido") feedback.emit("pelea.rugido", {});
        else if (e.son === "puerta") feedback.emit("pelea.puerta", {});
      }
    }
    this.temblor.update(dt, !s.temblor || settings.reduceMotion());
  }

  private sonar(e: Eco, o: Oyente): void {
    const ctx = audio.ctx;
    if (!ctx || !audio.audible("sfx")) return;
    let op = oir(e, o);
    // El temblor de la tierra se siente en toda la colonia (apagado si viene de lejos o de otro nivel).
    if (e.son === "temblor") op = op ? { ...op, gain: Math.max(op.gain, 0.3) } : { gain: 0.3, pan: 0, muffle: 0.6 };
    if (!op) return;
    if (!this.voces.tomar(ctx.currentTime, DURA[e.son], FUERTES.has(e.son))) return;
    try {
      const out = audio.sfxChain({ gain: op.gain * VOL, pan: op.pan, muffle: op.muffle }, ECO[e.son]);
      // Un poco de variedad en lo que se repite (golpes), nada en los rugidos (cada Grande tiene su voz).
      const semis = e.son === "golpe" || e.son === "bloqueo" ? (Math.random() * 2 - 1) * 1.2 : 0;
      tocar(new Synth(ctx, out, ctx.currentTime + 0.005, audio, Math.pow(2, semis / 12)), e);
      this.sonaron++;
    } catch {
      /* el sonido es un adorno: nunca tumba la vista */
    }
  }
}
