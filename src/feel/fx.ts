/**
 * Efectos visuales pequeños e independientes del dibujo: partículas, números que suben ("popups"),
 * anillos sobre una casilla y un tinte de pantalla. Todo en coordenadas de casilla (x, y, z),
 * así el dibujo actual en Canvas 2D o un futuro WebGL los convierten con su propia cámara.
 *
 * - Partículas en arreglos planos con un tope fijo (sin crear objetos por cuadro).
 * - Con "reducir movimiento": sin partículas ni sacudida; los popups no suben, solo aparecen y se
 *   desvanecen; los anillos se dibujan quietos.
 * - Presupuesto: ≤ 192 partículas, ≤ 12 popups, ≤ 16 anillos a la vez. Lo que sobra se descarta.
 */
import { ease, clamp01 } from "./tween";

export type ParticleKind = "dust" | "chips" | "sparkle" | "spores" | "leaves" | "smoke";

/** Colores por tipo [r, g, b]. Material de excavación → partículas en feedback.ts. */
export const PARTICLE_COLORS: Record<ParticleKind, [number, number, number]> = {
  dust: [168, 152, 132],
  chips: [128, 118, 110],
  sparkle: [255, 214, 92],
  spores: [204, 150, 230],
  leaves: [140, 190, 84],
  smoke: [90, 84, 80],
};
const KINDS = Object.keys(PARTICLE_COLORS) as ParticleKind[];

export interface Popup {
  text: string;
  color: string;
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
}

export interface Pulse {
  x: number;
  y: number;
  z: number;
  color: string;
  age: number;
  life: number;
  /** Radio final en casillas. */
  radius: number;
}

const MAX_P = 192;
const MAX_POPUPS = 12;
const MAX_PULSES = 16;

export class Fx {
  /** Partículas (SoA). */
  readonly px = new Float32Array(MAX_P);
  readonly py = new Float32Array(MAX_P);
  readonly vx = new Float32Array(MAX_P);
  readonly vy = new Float32Array(MAX_P);
  readonly age = new Float32Array(MAX_P);
  readonly life = new Float32Array(MAX_P);
  readonly size = new Float32Array(MAX_P);
  readonly pz = new Int16Array(MAX_P);
  readonly kind = new Uint8Array(MAX_P);
  count = 0;
  readonly popups: Popup[] = [];
  readonly pulses: Pulse[] = [];
  /** Tinte de pantalla completa (crisis, muerte): color y opacidad actual. */
  tint = { color: "#000", alpha: 0, peak: 0, age: 0, life: 0 };
  reduceMotion = false;
  private seed = 12345;

  private rnd(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /** Lanza `n` partículas desde el centro de la casilla. `up` = velocidad hacia arriba en casillas/s. */
  burst(kind: ParticleKind, x: number, y: number, z: number, n: number, speed = 1.6, up = 0.6, lifeS = 0.6): void {
    if (this.reduceMotion) return;
    const k = KINDS.indexOf(kind);
    for (let j = 0; j < n && this.count < MAX_P; j++) {
      const i = this.count++;
      const a = this.rnd() * Math.PI * 2;
      const s = speed * (0.4 + this.rnd() * 0.6);
      this.px[i] = x + 0.5 + (this.rnd() - 0.5) * 0.4;
      this.py[i] = y + 0.5 + (this.rnd() - 0.5) * 0.4;
      this.vx[i] = Math.cos(a) * s;
      this.vy[i] = Math.sin(a) * s - up;
      this.age[i] = 0;
      this.life[i] = lifeS * (0.6 + this.rnd() * 0.6);
      this.size[i] = 0.06 + this.rnd() * 0.08;
      this.pz[i] = z;
      this.kind[i] = k;
    }
  }

  /** Número o texto que sube desde una casilla ("+1 piedra", "Minería 5"). */
  popup(text: string, x: number, y: number, z: number, color = "#f2e3c6", lifeS = 1.3): void {
    if (this.popups.length >= MAX_POPUPS) this.popups.shift();
    // Si ya hay uno con el mismo texto en la misma casilla, se reinicia en vez de apilarse.
    const same = this.popups.find((p) => p.text === text && p.x === x && p.y === y && p.z === z);
    if (same) {
      same.age = 0;
      return;
    }
    this.popups.push({ text, color, x, y, z, age: 0, life: lifeS });
  }

  /** Anillo que se expande sobre una casilla (llama la atención hacia un lugar). */
  pulse(x: number, y: number, z: number, color = "#e8b04a", lifeS = 0.8, radius = 1.2): void {
    if (this.pulses.length >= MAX_PULSES) this.pulses.shift();
    this.pulses.push({ x, y, z, color, age: 0, life: lifeS, radius });
  }

  /** Tinte breve de pantalla (no es movimiento: se mantiene con reducir movimiento, más tenue). */
  flash(color: string, peak = 0.18, lifeS = 0.9): void {
    this.tint = { color, alpha: 0, peak: this.reduceMotion ? peak * 0.5 : peak, age: 0, life: lifeS };
  }

  update(dtS: number): void {
    const dt = Math.min(dtS, 0.1);
    let w = 0;
    for (let i = 0; i < this.count; i++) {
      const a = this.age[i] + dt;
      if (a >= this.life[i]) continue;
      const k = this.kind[i];
      // Índices de KINDS: 2 chispas (flotan), 3 esporas y 5 humo (suben), 4 hojas (caen lento).
      const grav = k === 3 || k === 5 ? -0.6 : k === 2 ? 0.4 : k === 4 ? 1.2 : 3.2;
      const drag = Math.exp(-3 * dt);
      const vx = this.vx[i] * drag;
      const vy = this.vy[i] * drag + grav * dt;
      this.px[w] = this.px[i] + vx * dt;
      this.py[w] = this.py[i] + vy * dt;
      this.vx[w] = vx;
      this.vy[w] = vy;
      this.age[w] = a;
      this.life[w] = this.life[i];
      this.size[w] = this.size[i];
      this.pz[w] = this.pz[i];
      this.kind[w] = k;
      w++;
    }
    this.count = w;
    ageList(this.popups, dt);
    ageList(this.pulses, dt);
    const t = this.tint;
    if (t.life > 0) {
      t.age += dt;
      t.alpha = t.peak * ease.pulse(t.age / t.life);
      if (t.age >= t.life) t.life = t.alpha = 0;
    }
  }

  /** ¿Hay algo que dibujar? (para no redibujar si el mapa está quieto). */
  get busy(): boolean {
    return this.count > 0 || this.popups.length > 0 || this.pulses.length > 0 || this.tint.alpha > 0;
  }

  clear(): void {
    this.count = 0;
    this.popups.length = 0;
    this.pulses.length = 0;
    this.tint.life = this.tint.alpha = 0;
  }

  /**
   * Dibujo por defecto en Canvas 2D. `toScreen(x, y)` convierte casillas (fraccionarias) a
   * píxeles del canvas y `tilePx` es el tamaño de una casilla en píxeles. Solo dibuja el nivel z.
   */
  drawCanvas2D(g: CanvasRenderingContext2D, z: number, toScreen: (x: number, y: number) => { x: number; y: number }, tilePx: number): void {
    g.save();
    for (let i = 0; i < this.count; i++) {
      if (this.pz[i] !== z) continue;
      const [r, gg, b] = PARTICLE_COLORS[KINDS[this.kind[i]]];
      const k = this.age[i] / this.life[i];
      const p = toScreen(this.px[i], this.py[i]);
      const s = Math.max(1, this.size[i] * tilePx);
      g.fillStyle = `rgba(${r},${gg},${b},${(1 - k).toFixed(3)})`;
      g.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    for (const q of this.pulses) {
      if (q.z !== z) continue;
      const k = clamp01(q.age / q.life);
      const c = toScreen(q.x + 0.5, q.y + 0.5);
      const r = (this.reduceMotion ? q.radius : 0.4 + (q.radius - 0.4) * ease.outCubic(k)) * tilePx;
      g.globalAlpha = 1 - k;
      g.strokeStyle = q.color;
      g.lineWidth = Math.max(2, tilePx * 0.08);
      g.beginPath();
      g.arc(c.x, c.y, r, 0, Math.PI * 2);
      g.stroke();
    }
    g.textAlign = "center";
    g.textBaseline = "middle";
    const font = Math.round(Math.max(12, Math.min(18, tilePx * 0.45)));
    g.font = `600 ${font}px system-ui, sans-serif`;
    for (const p of this.popups) {
      if (p.z !== z) continue;
      const k = clamp01(p.age / p.life);
      const rise = this.reduceMotion ? 0 : ease.outCubic(k) * 0.9;
      const c = toScreen(p.x + 0.5, p.y + 0.2 - rise);
      const pop = this.reduceMotion ? 1 : 0.7 + 0.3 * ease.outBack(clamp01(k * 5));
      g.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      g.save();
      g.translate(c.x, c.y);
      g.scale(pop, pop);
      g.lineWidth = 3;
      g.strokeStyle = "rgba(20,16,12,.85)";
      g.strokeText(p.text, 0, 0);
      g.fillStyle = p.color;
      g.fillText(p.text, 0, 0);
      g.restore();
    }
    g.globalAlpha = 1;
    if (this.tint.alpha > 0) {
      // Viñeta: solo los bordes, para no tapar el mapa.
      const { width: w, height: h } = g.canvas;
      g.setTransform(1, 0, 0, 1, 0, 0);
      const grad = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, this.tint.color);
      g.globalAlpha = this.tint.alpha;
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    }
    g.restore();
  }
}

function ageList<T extends { age: number; life: number }>(list: T[], dt: number): void {
  let w = 0;
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    it.age += dt;
    if (it.age < it.life) list[w++] = it;
  }
  list.length = w;
}

export const fx = new Fx();
