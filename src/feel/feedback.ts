/**
 * Punto único de "sensación" del juego: un evento del juego → sonido + vibración + efecto visual
 * (+ subtítulo si hace falta). La interfaz y el lector de instantáneas solo llaman:
 *
 *   feedback.emit("dig", { material: "rock", x, y, z });
 *
 * La tabla EVENTS documenta cada evento (también en docs/experiencia/sonido-y-tacto.md).
 * Reglas: lo frecuente es sutil (sin vibración, sin texto); lo raro e importante se oye, se siente
 * y se ve; nada se repite más rápido que su enfriamiento.
 */
import { audio as sharedAudio, type AudioEngine, type PlayOpts } from "../audio/engine";
import { playSfx, type SoundId } from "../audio/sfx";
import { Ambient } from "../audio/ambient";
import { Music, moodFromColony, type MusicMood } from "../audio/music";
import { haptics as sharedHaptics, type Haptics, type HapticId } from "./haptics";
import { fx as sharedFx, type Fx, type ParticleKind } from "./fx";
import { Shake, Tweens } from "./tween";
import { settings as sharedSettings, type SettingsStore } from "./settings";

export interface Pos {
  x: number;
  y: number;
  z: number;
}
type MaybePos = Partial<Pos>;

export type Material = "rock" | "soil" | "ore" | "fungus";

/** Material desde el número de casilla de src/core/map.ts (Tile.Rock=1, Soil=2, Ore=3, Fungus=4). */
export function materialOfTile(t: number): Material | null {
  return t === 1 ? "rock" : t === 2 ? "soil" : t === 3 ? "ore" : t === 4 ? "fungus" : null;
}

/** Estado de la colonia para la música (ver moodFromColony en src/audio/music.ts). */
export type ColonyState = Parameters<typeof moodFromColony>[0];

/** Todos los eventos y sus datos. */
export interface FeedbackEvents {
  // Interfaz (siempre nacen de un toque)
  "ui.tap": object;
  "ui.back": object;
  "ui.tool": { tool?: string };
  "ui.toggle": { on?: boolean };
  "ui.denied": MaybePos & { reason?: string };
  "ui.pause": { paused: boolean };
  "ui.speed": { speed: number };
  "ui.depth": { z: number; from?: number };
  // Órdenes y trabajo en el mapa
  designate: MaybePos & { count?: number };
  "designate.cancel": MaybePos & { count?: number };
  dig: Pos & { material: Material | number };
  "dig.done": Pos & { material: Material | number };
  "ore.found": MaybePos;
  "farm.planted": Pos & { count?: number };
  harvest: Pos & { amount?: number };
  "build.done": Pos;
  stock: MaybePos & { label: string; delta: number };
  // Personas
  levelup: MaybePos & { name?: string; skill?: string; level?: number };
  "need.warning": MaybePos & { name?: string; need?: string };
  crisis: MaybePos & { name?: string; kind?: string };
  "crisis.end": MaybePos & { name?: string };
  death: MaybePos & { name?: string; cause?: string };
  /** Muerte de vejez: neutra, sin sacudida (F3-VIDA-04). */
  "death.old": MaybePos & { name?: string };
  /** Nace alguien en la colonia (F3-VIDA-04). */
  birth: MaybePos & { name?: string; parents?: string; gen?: number };
  draft: MaybePos & { name?: string };
  undraft: MaybePos & { name?: string };
  arrival: MaybePos & { name?: string };
  // Historia y tiempo
  card: { tone?: "good" | "bad" | "neutral"; title?: string };
  day: { day: number; season?: number };
  dusk: object;
  season: { season: number; name?: string };
  // Edad de piedra (fase 3): caza, heridas y fuego
  "hunt.kill": MaybePos & { name?: string; species?: string; meat?: number };
  injury: MaybePos & { name?: string; by?: string; grave?: boolean };
  "hearth.lit": MaybePos;
  "hearth.out": MaybePos;
  // Saber y eras (fase 5)
  "saber.found": { name?: string };
  "saber.lost": { name?: string };
  /** Fase 6e: un saber se usa por primera vez (la tira de abajo). */
  "saber.first": MaybePos & { name?: string; text?: string };
  "era.warning": { text?: string };
  "era.change": { name?: string };
  "era.fall": { name?: string };
  // Peleas, parte 6: solo el subtítulo (el sonido, la vibración y el temblor los pone src/tres/sonido-pelea.ts).
  "pelea.rugido": { name?: string };
  "pelea.puerta": object;
  // Estado (solo música; sin sonido propio)
  colony: ColonyState;
}
export type FeedbackType = keyof FeedbackEvents;

/** Lo que hace un evento. Las funciones reciben los datos del evento. */
interface Spec<K extends FeedbackType> {
  /** Descripción corta (para la vista previa y la documentación). */
  label: string;
  sound?: SoundId | ((p: FeedbackEvents[K]) => SoundId | null);
  haptic?: HapticId;
  /** Efecto visual en coordenadas de casilla. */
  visual?: (fx: Fx, p: FeedbackEvents[K]) => void;
  /** Trauma de sacudida 0..1 (se ignora con reducir movimiento). */
  shake?: number;
  /** Subtítulo para quien juega sin sonido. Solo para lo importante. */
  caption?: (p: FeedbackEvents[K]) => string;
  /** El sonido se oye aunque ocurra lejos de la cámara (no se atenúa por distancia). */
  global?: boolean;
}

type Specs = { [K in FeedbackType]: Spec<K> };

const MAT_SOUND: Record<Material, SoundId> = { rock: "dig_rock", soil: "dig_soil", ore: "dig_ore", fungus: "dig_fungus" };
const MAT_PARTICLE: Record<Material, ParticleKind> = { rock: "chips", soil: "dust", ore: "sparkle", fungus: "spores" };
const mat = (m: Material | number): Material => (typeof m === "number" ? materialOfTile(m) ?? "rock" : m);
const has = <T extends MaybePos>(p: T): p is T & Pos => typeof p.x === "number" && typeof p.y === "number" && typeof p.z === "number";
const who = (n?: string): string => n ?? "Un colono";
const SEASON_NAMES = ["primavera", "verano", "otoño", "invierno"];

export const EVENTS: Specs = {
  "ui.tap": { label: "Toque de botón", sound: "tap", haptic: "tap", global: true },
  "ui.back": { label: "Cerrar / volver", sound: "back", haptic: "tap", global: true },
  "ui.tool": { label: "Elegir herramienta", sound: "tool", haptic: "select", global: true },
  "ui.toggle": { label: "Interruptor", sound: "toggle", haptic: "tap", global: true },
  "ui.denied": {
    label: "Orden imposible",
    sound: "denied",
    haptic: "denied",
    global: true,
    visual: (fx, p) => has(p) && fx.pulse(p.x, p.y, p.z, "#d9534f", 0.5, 0.9),
    caption: (p) => p.reason ?? "No se puede",
  },
  "ui.pause": { label: "Pausa / seguir", sound: (p) => (p.paused ? "pause" : "resume"), haptic: "select", global: true },
  "ui.speed": { label: "Cambiar velocidad", sound: "speed", haptic: "tap", global: true },
  "ui.depth": { label: "Cambiar de nivel", sound: "depth", haptic: "select", global: true },

  designate: {
    label: "Marcar excavación",
    sound: "designate",
    haptic: "tap",
    global: true,
    visual: (fx, p) => has(p) && fx.pulse(p.x, p.y, p.z, "#e8b04a", 0.35, 0.7),
  },
  "designate.cancel": { label: "Quitar marca", sound: "designate_cancel", haptic: "tap", global: true },
  dig: {
    label: "Golpe de pico (por material)",
    sound: (p) => MAT_SOUND[mat(p.material)],
    visual: (fx, p) => fx.burst(MAT_PARTICLE[mat(p.material)], p.x, p.y, p.z, 3, 1.4, 0.5, 0.35),
  },
  "dig.done": {
    label: "Casilla excavada",
    sound: "dig_done",
    visual: (fx, p) => {
      const m = mat(p.material);
      fx.burst("dust", p.x, p.y, p.z, 8, 1.8, 0.3, 0.7);
      fx.burst(MAT_PARTICLE[m], p.x, p.y, p.z, 4, 2, 0.8, 0.5);
    },
  },
  "ore.found": {
    label: "Mineral encontrado",
    sound: "ore_found",
    haptic: "good",
    global: true,
    visual: (fx, p) => {
      if (!has(p)) return;
      fx.burst("sparkle", p.x, p.y, p.z, 12, 1.2, 0.4, 1.1);
      fx.pulse(p.x, p.y, p.z, "#ffd65c", 1.0, 1.6);
      fx.popup("¡Mineral!", p.x, p.y, p.z, "#ffd65c");
    },
    caption: () => "Se encontró mineral",
  },
  "farm.planted": {
    label: "Huerto plantado",
    sound: "farm_planted",
    visual: (fx, p) => fx.burst("leaves", p.x, p.y, p.z, 5, 1, 0.6, 0.6),
  },
  harvest: {
    label: "Cosecha",
    sound: "harvest",
    visual: (fx, p) => {
      fx.burst("leaves", p.x, p.y, p.z, 6, 1.2, 0.8, 0.7);
      if (p.amount) fx.popup(`+${p.amount} comida`, p.x, p.y, p.z, "#9ccc65");
    },
  },
  "build.done": {
    label: "Construcción terminada",
    sound: "build_done",
    haptic: "confirm",
    visual: (fx, p) => {
      fx.burst("dust", p.x, p.y, p.z, 10, 2.2, 0.2, 0.6);
      fx.pulse(p.x, p.y, p.z, "#f2e3c6", 0.6, 1);
    },
  },
  stock: {
    label: "Recurso ganado o gastado (número)",
    visual: (fx, p) => {
      if (!has(p) || p.delta === 0) return;
      fx.popup(`${p.delta > 0 ? "+" : ""}${p.delta} ${p.label}`, p.x, p.y, p.z, p.delta > 0 ? "#f2e3c6" : "#e57373");
    },
  },

  levelup: {
    label: "Sube de nivel un oficio",
    sound: "level_up",
    haptic: "good",
    global: true,
    visual: (fx, p) => {
      if (!has(p)) return;
      fx.burst("sparkle", p.x, p.y, p.z, 8, 0.8, 1.2, 1);
      fx.popup(p.skill ? `${p.skill} ${p.level ?? ""}`.trim() : "¡Nivel!", p.x, p.y, p.z, "#8fd3ff");
    },
    caption: (p) => `${who(p.name)} mejoró${p.skill ? ` en ${p.skill}` : ""}`,
  },
  "need.warning": {
    label: "Necesidad en riesgo (hambre, sueño)",
    sound: "need_warning",
    haptic: "warning",
    global: true,
    visual: (fx, p) => has(p) && fx.pulse(p.x, p.y, p.z, "#ffb74d", 0.9, 1.1),
    caption: (p) => `${who(p.name)}: ${p.need ?? "necesita algo"}`,
  },
  crisis: {
    label: "Colono en crisis",
    sound: "crisis",
    haptic: "alarm",
    global: true,
    shake: 0.25,
    visual: (fx, p) => {
      fx.flash("rgba(160,40,40,1)", 0.16, 1.2);
      if (has(p)) fx.pulse(p.x, p.y, p.z, "#e57373", 1.2, 1.8);
    },
    caption: (p) => `${who(p.name)} está en crisis${p.kind ? ` (${p.kind})` : ""}`,
  },
  "crisis.end": {
    label: "Fin de una crisis",
    sound: "crisis_end",
    global: true,
    caption: (p) => `${who(p.name)} se calmó`,
  },
  death: {
    label: "Muerte",
    sound: "death",
    haptic: "death",
    global: true,
    shake: 0.35,
    visual: (fx, p) => {
      fx.flash("rgba(0,0,0,1)", 0.35, 2.2);
      if (has(p)) {
        fx.burst("smoke", p.x, p.y, p.z, 6, 0.4, 0.4, 1.6);
        fx.pulse(p.x, p.y, p.z, "#bdbdbd", 1.8, 2);
      }
    },
    caption: (p) => `${who(p.name)} murió${p.cause ? ` de ${p.cause}` : ""}`,
  },
  "death.old": {
    label: "Muerte de vejez",
    sound: "death_old",
    haptic: "confirm",
    global: true,
    visual: (fx, p) => {
      if (!has(p)) return;
      fx.burst("sparkle", p.x, p.y, p.z, 5, 0.3, 0.9, 1.8);
      fx.pulse(p.x, p.y, p.z, "#d7c9a8", 2.2, 1.6);
    },
    caption: (p) => `${who(p.name)} murió de viejo, en paz`,
  },
  birth: {
    label: "Nacimiento",
    sound: "birth",
    haptic: "good",
    global: true,
    visual: (fx, p) => {
      fx.flash("rgba(255,236,180,1)", 0.1, 1.2);
      if (!has(p)) return;
      fx.burst("sparkle", p.x, p.y, p.z, 10, 0.7, 1.1, 1.4);
      fx.pulse(p.x, p.y, p.z, "#ffe08a", 1.6, 1.8);
      fx.popup("👶", p.x, p.y, p.z, "#ffe08a", 2);
    },
    caption: (p) => `Nació ${p.name ?? "alguien"}${p.parents ? `, de ${p.parents}` : ""}`,
  },
  draft: {
    label: "Reclutar",
    sound: "draft",
    haptic: "confirm",
    global: true,
    visual: (fx, p) => has(p) && fx.pulse(p.x, p.y, p.z, "#e57373", 0.5, 1),
  },
  undraft: { label: "Soltar reclutado", sound: "undraft", haptic: "tap", global: true },
  arrival: {
    label: "Llega alguien",
    sound: "arrival",
    haptic: "confirm",
    global: true,
    visual: (fx, p) => has(p) && fx.pulse(p.x, p.y, p.z, "#8fd3ff", 1.2, 1.6),
    caption: (p) => `Llega ${p.name ?? "alguien"}`,
  },

  card: {
    label: "Llega una carta de evento",
    sound: (p) => (p.tone === "good" ? "card_good" : p.tone === "bad" ? "card_bad" : "card"),
    haptic: "confirm",
    global: true,
    caption: (p) => p.title ?? "Nuevo evento",
  },
  "saber.found": {
    label: "La colonia aprende algo nuevo",
    sound: "level_up",
    haptic: "good",
    global: true,
    caption: (p) => `Nuevo saber: ${p.name ?? "algo nuevo"}`,
  },
  "saber.lost": {
    label: "Se pierde un saber",
    sound: "card_bad",
    haptic: "warning",
    global: true,
    caption: (p) => `Se perdió ${p.name ?? "un saber"}`,
  },
  "saber.first": {
    label: "Un saber se usa por primera vez",
    sound: "first_use",
    haptic: "good",
    global: true,
    visual: (fx, p) => {
      if (!has(p)) return;
      fx.pulse(p.x, p.y, p.z, "#f0d890", 0.4, 1.1);
      fx.burst("sparkle", p.x, p.y, p.z, 8, 1.4, 0.4, 0.8);
    },
    caption: (p) => p.text ?? `Primera vez: ${p.name ?? "algo nuevo"}`,
  },
  "era.warning": { label: "Aviso de la era (se acerca un cambio o un retroceso)", sound: "need_warning", haptic: "warning", global: true, caption: (p) => p.text ?? "La era cambia" },
  "era.change": { label: "Nueva era", sound: "card_good", haptic: "good", global: true, caption: (p) => `Comienza la ${p.name ?? "nueva era"}` },
  "pelea.rugido": { label: "Rugido de una Grande (subtítulo)", global: true, caption: (p) => `Ruge ${p.name ?? "una Grande"}` },
  "pelea.puerta": { label: "La puerta cede (subtítulo)", global: true, caption: () => "La puerta cede" },
  "era.fall": { label: "Retroceso de era", sound: "card_bad", haptic: "alarm", global: true, shake: 0.2, caption: (p) => `La colonia volvió a la ${p.name ?? "era anterior"}` },
  day: { label: "Amanece", sound: "dawn", global: true },
  dusk: { label: "Anochece", sound: "dusk", global: true },
  season: {
    label: "Cambio de estación",
    sound: "season",
    haptic: "confirm",
    global: true,
    caption: (p) => `Llega ${p.name ?? SEASON_NAMES[p.season] ?? "otra estación"}`,
  },
  "hunt.kill": {
    label: "Presa abatida",
    sound: "hunt_kill",
    haptic: "confirm",
    visual: (fx, p) => {
      if (!has(p)) return;
      fx.burst("dust", p.x, p.y, p.z, 8, 1.6, 0.4, 0.6);
      if (p.meat) fx.popup(`+${p.meat} comida`, p.x, p.y, p.z, "#9ccc65");
    },
    caption: (p) => `${who(p.name)} cazó ${p.species ? `un ${p.species}` : "una presa"}`,
  },
  injury: {
    label: "Una fiera hiere a alguien",
    sound: "injury",
    haptic: "warning",
    global: true,
    shake: 0.15,
    visual: (fx, p) => has(p) && fx.pulse(p.x, p.y, p.z, "#e57373", 0.9, 1.2),
    caption: (p) => `${p.by ?? "Una fiera"} hirió a ${who(p.name)}`,
  },
  "hearth.lit": {
    label: "Se enciende una hoguera",
    sound: "fire_lit",
    visual: (fx, p) => {
      if (!has(p)) return;
      fx.burst("sparkle", p.x, p.y, p.z, 6, 0.8, 1.2, 0.7);
      fx.pulse(p.x, p.y, p.z, "#ffb347", 0.8, 1);
    },
  },
  "hearth.out": {
    label: "Una hoguera se apaga",
    sound: "fire_out",
    visual: (fx, p) => has(p) && fx.burst("smoke", p.x, p.y, p.z, 5, 0.4, 0.6, 1.2),
    caption: () => "Una hoguera se apagó",
  },
  colony: { label: "Estado de la colonia (ánimo de la música)" },
};

export const EVENT_TYPES = Object.keys(EVENTS) as FeedbackType[];

/** Lo que la cámara ve: centro (en casillas) y media extensión visible. */
export interface View {
  x: number;
  y: number;
  z: number;
  halfW: number;
  halfH: number;
}

export type CaptionListener = (text: string, type: FeedbackType) => void;

export interface FeedbackDeps {
  engine?: AudioEngine;
  haptics?: Haptics;
  fx?: Fx;
  settings?: SettingsStore;
}

export class Feedback {
  readonly engine: AudioEngine;
  readonly haptics: Haptics;
  readonly fx: Fx;
  readonly settings: SettingsStore;
  readonly ambient: Ambient;
  readonly music: Music;
  readonly shake = new Shake();
  readonly tweens = new Tweens();
  private view: View | null = null;
  private captionListeners = new Set<CaptionListener>();
  private started = false;
  /** Último evento emitido (para pruebas y depuración). */
  lastEmitted: { type: FeedbackType; sound: boolean; haptic: boolean } | null = null;

  constructor(deps: FeedbackDeps = {}) {
    this.engine = deps.engine ?? sharedAudio;
    this.haptics = deps.haptics ?? sharedHaptics;
    this.fx = deps.fx ?? sharedFx;
    this.settings = deps.settings ?? sharedSettings;
    this.ambient = new Ambient(this.engine);
    this.music = new Music(this.engine);
    const sync = (): void => {
      this.fx.reduceMotion = this.settings.reduceMotion();
    };
    sync();
    this.settings.subscribe(sync);
  }

  /**
   * Arranca: escucha el primer gesto para desbloquear el audio y luego inicia ambiente y música.
   * Llamar una vez al cargar la página.
   */
  start(opts: { music?: boolean; ambient?: boolean } = {}): void {
    if (this.started) return;
    this.started = true;
    this.engine.installUnlock();
    this.engine.onUnlock(() => {
      if (opts.ambient !== false) {
        this.ambient.start();
        this.ambient.setDepth(this.view?.z ?? this.ambient.depth);
      }
      if (opts.music !== false) this.music.start();
    });
  }

  /** La cámara cambió: actualiza la posición del oyente y, si cambió el nivel, el ambiente. */
  setView(v: View): void {
    const prevZ = this.view?.z;
    this.view = { ...v };
    if (prevZ !== v.z) this.ambient.setDepth(v.z);
  }

  /** Estado de la colonia → ánimo de la música. Llamar ~1 vez por segundo o menos. */
  colony(state: ColonyState): MusicMood {
    const m = moodFromColony(state);
    this.music.setMood(m);
    return m;
  }

  onCaption(cb: CaptionListener): () => void {
    this.captionListeners.add(cb);
    return () => this.captionListeners.delete(cb);
  }

  /**
   * Emite un evento. `fromGesture` (por defecto true en "ui.*") permite el toque háptico de iPhone.
   */
  emit<K extends FeedbackType>(type: K, payload: FeedbackEvents[K], opts: { fromGesture?: boolean } = {}): void {
    const spec = EVENTS[type] as Spec<K> | undefined;
    if (!spec) return;
    if (type === "colony") {
      this.colony(payload as ColonyState);
      return;
    }
    if (type === "ui.depth") this.ambient.setDepth((payload as FeedbackEvents["ui.depth"]).z);
    const p = payload as FeedbackEvents[K] & MaybePos;
    let soundPlayed = false;
    let hapticPlayed = false;
    // Sonido, ubicado respecto de la cámara.
    if (spec.sound) {
      const id = typeof spec.sound === "function" ? spec.sound(payload) : spec.sound;
      if (id) {
        const o = spec.global ? {} : this.spatialize(p);
        if (o) {
          if (type === "ui.depth") {
            const d = payload as FeedbackEvents["ui.depth"];
            o.detune = d.from !== undefined && d.z < d.from ? 5 : 0; // subir suena más agudo
          }
          soundPlayed = playSfx(this.engine, id, o);
        }
      }
    }
    // Vibración: solo lo que está a la vista o es global.
    if (spec.haptic && (spec.global || this.onScreen(p))) {
      hapticPlayed = this.haptics.play(spec.haptic, opts.fromGesture ?? type.startsWith("ui."));
    }
    // Visual.
    spec.visual?.(this.fx, payload);
    if (spec.shake && !this.settings.reduceMotion()) this.shake.add(spec.shake);
    // Subtítulos.
    if (spec.caption && this.settings.captions()) {
      const text = spec.caption(payload);
      for (const l of this.captionListeners) l(text, type);
    }
    this.lastEmitted = { type, sound: soundPlayed, haptic: hapticPlayed };
  }

  /** Llamar una vez por cuadro desde el bucle de dibujo. */
  update(dtS: number): void {
    const rm = this.settings.reduceMotion();
    this.fx.update(dtS);
    this.shake.update(dtS, rm);
    this.tweens.update(dtS);
  }

  private onScreen(p: MaybePos): boolean {
    if (!this.view || !has(p)) return true;
    const v = this.view;
    return p.z === v.z && Math.abs(p.x - v.x) <= v.halfW && Math.abs(p.y - v.y) <= v.halfH;
  }

  /**
   * Volumen, paneo y amortiguado según dónde ocurre respecto de la cámara.
   * Devuelve null si está tan lejos que no vale la pena sonar.
   */
  spatialize(p: MaybePos): PlayOpts | null {
    if (!this.view || !has(p)) return {};
    const v = this.view;
    const dz = Math.abs(p.z - v.z);
    const nx = (p.x - v.x) / Math.max(1, v.halfW);
    const ny = (p.y - v.y) / Math.max(1, v.halfH);
    const out = Math.max(0, Math.max(Math.abs(nx), Math.abs(ny)) - 1); // 0 dentro de la vista
    let gain = 1 / (1 + out * 2.5);
    let muffle = Math.min(1, out * 0.6);
    if (dz > 0) {
      gain *= 0.4 / dz;
      muffle = Math.max(muffle, 0.75);
    }
    if (gain < 0.06) return null;
    return { gain, pan: Math.max(-0.8, Math.min(0.8, nx * 0.6)), muffle };
  }
}

/** Instancia compartida: `import { feedback } from "./feel"`. */
export const feedback = new Feedback();
