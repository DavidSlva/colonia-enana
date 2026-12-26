/**
 * Página sound.html: escuchar y sentir cada sonido, vibración, ambiente y ánimo musical.
 * También sirve como ejemplo de integración de `feedback`.
 */
import { audio } from "./engine";
import { playSfx, SOUND_IDS } from "./sfx";
import { MOODS, type MoodName } from "./music";
import { mixForDepth } from "./ambient";
import { feedback, EVENTS, EVENT_TYPES, type FeedbackEvents, type FeedbackType } from "../feel/feedback";
import { haptics, Haptics, HAPTIC_PATTERNS, type HapticId } from "../feel/haptics";
import { settings, type FeelSettings } from "../feel/settings";

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

// ---------- Escenario: 12 × 6 casillas en el nivel 1 ----------
const COLS = 12, ROWS = 6, Z = 1;
const stage = $<HTMLCanvasElement>("stage");
const g = stage.getContext("2d")!;
let tilePx = 24;
function resize(): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = stage.clientWidth;
  tilePx = (w / COLS) * dpr;
  stage.width = Math.round(w * dpr);
  stage.height = Math.round(tilePx * ROWS);
  stage.style.height = `${stage.height / dpr}px`;
}
resize();
window.addEventListener("resize", resize);
feedback.setView({ x: COLS / 2, y: ROWS / 2, z: Z, halfW: COLS / 2, halfH: ROWS / 2 });

const C = { x: 5, y: 2, z: Z };
const SAMPLE: { [K in FeedbackType]: FeedbackEvents[K] } = {
  "ui.tap": {},
  "ui.back": {},
  "ui.tool": { tool: "excavar" },
  "ui.toggle": { on: true },
  "ui.denied": { ...C, reason: "Brunda no puede llegar ahí." },
  "ui.pause": { paused: true },
  "ui.speed": { speed: 2 },
  "ui.depth": { z: 2, from: 1 },
  designate: { ...C },
  "designate.cancel": { ...C },
  dig: { ...C, material: "rock" },
  "dig.done": { ...C, material: "rock" },
  "ore.found": { x: 8, y: 3, z: Z },
  "farm.planted": { x: 2, y: 4, z: Z },
  harvest: { x: 2, y: 4, z: Z, amount: 3 },
  "build.done": { x: 9, y: 1, z: Z },
  stock: { ...C, label: "piedra", delta: 1 },
  levelup: { x: 4, y: 3, z: Z, name: "Brunda", skill: "Minería", level: 6 },
  "need.warning": { x: 7, y: 2, z: Z, name: "Tovik", need: "tiene mucha hambre" },
  crisis: { x: 7, y: 2, z: Z, name: "Tovik", kind: "rabieta" },
  "crisis.end": { x: 7, y: 2, z: Z, name: "Tovik" },
  death: { x: 7, y: 2, z: Z, name: "Tovik", cause: "hambre" },
  "death.old": { x: 7, y: 2, z: Z, name: "Ulda" },
  birth: { x: 5, y: 4, z: Z, name: "Runa Musgo", parents: "Hilda y Olaf", gen: 1 },
  draft: { x: 4, y: 3, z: Z, name: "Brunda" },
  undraft: { x: 4, y: 3, z: Z, name: "Brunda" },
  arrival: { x: 1, y: 1, z: Z, name: "Halda" },
  card: { tone: "neutral", title: "Un viajero pide refugio" },
  day: { day: 3 },
  dusk: {},
  season: { season: 1, name: "verano" },
  "hunt.kill": { x: 6, y: 3, z: Z, name: "Brunda", species: "corzuelo", meat: 4 },
  injury: { x: 7, y: 2, z: Z, name: "Tovik", by: "Un garrón", grave: false },
  "hearth.lit": { x: 3, y: 2, z: Z },
  "hearth.out": { x: 3, y: 2, z: Z },
  "saber.found": { name: "Barro cocido" },
  "saber.lost": { name: "Fuego guardado" },
  "saber.first": { name: "Brasa dormida", text: "Hilda tapa la brasa con ceniza: la hoguera duerme", x: 0, y: 0, z: 0 },
  "era.warning": { text: "Se acerca otra era: falta Instituciones" },
  "era.change": { name: "Era del Asentamiento" },
  "era.fall": { name: "Era de la Piedra Viva" },
  "pelea.rugido": { name: "la Grande" },
  "pelea.puerta": {},
  colony: { avgMood: -20, alive: 7, inBreak: 1 },
};

function draw(): void {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = "#241d16";
  g.fillRect(0, 0, stage.width, stage.height);
  g.save();
  g.translate(feedback.shake.x * tilePx * 0.05, feedback.shake.y * tilePx * 0.05);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const solid = x === 0 || x === COLS - 1 || y === 0 || y === ROWS - 1 || (x === 5 && y === 2);
      g.fillStyle = solid ? "#6b6159" : (x + y) % 2 ? "#3a3128" : "#352c24";
      g.fillRect(x * tilePx, y * tilePx, tilePx - 1, tilePx - 1);
    }
  feedback.fx.drawCanvas2D(g, Z, (x, y) => ({ x: x * tilePx, y: y * tilePx }), tilePx);
  g.restore();
}
let last = performance.now();
function frame(now: number): void {
  const dt = (now - last) / 1000;
  last = now;
  feedback.update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- Botones ----------
function button(parent: string, text: string, onClick: () => void, cls = "", testid = ""): HTMLButtonElement {
  const b = document.createElement("button");
  b.textContent = text;
  if (cls) b.className = cls;
  if (testid) b.dataset.testid = testid;
  b.addEventListener("click", onClick);
  $(parent).appendChild(b);
  return b;
}

for (const t of EVENT_TYPES) {
  button("events", EVENTS[t].label, () => {
    // Variantes: material de excavación y tono de carta cambian a cada toque.
    if (t === "dig" || t === "dig.done") {
      const mats = ["rock", "soil", "ore", "fungus"] as const;
      const p = SAMPLE[t];
      p.material = mats[(mats.indexOf(p.material as (typeof mats)[number]) + 1) % mats.length];
    }
    if (t === "card") {
      const tones = ["neutral", "good", "bad"] as const;
      const p = SAMPLE.card;
      p.tone = tones[(tones.indexOf(p.tone ?? "neutral") + 1) % tones.length];
    }
    feedback.emit(t, SAMPLE[t] as never, { fromGesture: true });
    status();
  }, "ev", `ev-${t}`);
}
for (const id of SOUND_IDS) button("sounds", id, () => playSfx(audio, id), "", `sfx-${id}`);

$("haptic-note").textContent = Haptics.canVibrate()
  ? "Este navegador puede vibrar (navigator.vibrate)."
  : Haptics.isIOS()
    ? "iPhone: sin navigator.vibrate; solo el toque del sistema en botones (iOS 18+)."
    : "Este navegador no puede vibrar.";
for (const id of Object.keys(HAPTIC_PATTERNS) as HapticId[]) {
  const pat = HAPTIC_PATTERNS[id];
  button("haptics", `${id} (${Array.isArray(pat) ? pat.join("·") : pat} ms)`, () => haptics.play(id, true), "", `hap-${id}`);
}

const depthBtns: HTMLButtonElement[] = [];
for (let z = 0; z <= 7; z++) {
  const name = z === 0 ? "Superficie" : `Nivel ${z}`;
  depthBtns.push(
    button("depths", name, () => {
      feedback.setView({ x: COLS / 2, y: ROWS / 2, z, halfW: COLS / 2, halfH: ROWS / 2 });
      depthBtns.forEach((b, i) => b.classList.toggle("on", i === z));
      const m = mixForDepth(z);
      $("music-status").textContent = `Ambiente z=${z}: viento ${m.wind.toFixed(2)} · pájaros ${m.birds.toFixed(2)} · goteo ${m.drips.toFixed(2)} · retumbo ${m.rumble.toFixed(2)} · entrañas ${m.deep.toFixed(2)}`;
    }, "", `depth-${z}`),
  );
}
let day = true;
$("daylight").addEventListener("click", () => {
  day = !day;
  feedback.ambient.setDaylight(day ? 1 : 0);
  $("daylight").textContent = day ? "Día" : "Noche";
});

const moodBtns = new Map<MoodName, HTMLButtonElement>();
for (const m of Object.keys(MOODS) as MoodName[]) {
  moodBtns.set(
    m,
    button("moods", m, () => {
      feedback.music.setMood(m);
      feedback.music.playNow();
      moodBtns.forEach((b, k) => b.classList.toggle("on", k === m));
    }, "", `mood-${m}`),
  );
}
let musicOn = true;
$("music-toggle").addEventListener("click", () => {
  musicOn = !musicOn;
  if (musicOn) feedback.music.start();
  else feedback.music.stop();
  $("music-toggle").textContent = musicOn ? "Detener música" : "Tocar música";
});
$("music-now").addEventListener("click", () => feedback.music.playNow());

// ---------- Ajustes ----------
const sliders: (keyof FeelSettings & ("master" | "music" | "sfx" | "ambient"))[] = ["master", "music", "sfx", "ambient"];
function syncSettings(): void {
  const s = settings.get();
  $("mute").textContent = `Silencio: ${s.muted ? "sí" : "no"}`;
  $("mute").classList.toggle("on", s.muted);
  $("haptics-toggle").textContent = `Vibración: ${s.haptics ? "sí" : "no"}`;
  $("haptics-toggle").classList.toggle("on", s.haptics);
  for (const k of sliders) {
    const el = $<HTMLInputElement>(`v-${k}`);
    el.value = String(s[k]);
    (el.nextElementSibling as HTMLElement).textContent = String(Math.round(s[k] * 100));
  }
  $<HTMLSelectElement>("reduce-motion").value = s.reduceMotion;
  $<HTMLSelectElement>("captions-mode").value = s.captions;
}
for (const k of sliders) $<HTMLInputElement>(`v-${k}`).addEventListener("input", (e) => settings.set({ [k]: Number((e.target as HTMLInputElement).value) }));
$("mute").addEventListener("click", () => {
  settings.set({ muted: !settings.get().muted });
  feedback.emit("ui.toggle", {});
});
$("haptics-toggle").addEventListener("click", () => {
  settings.set({ haptics: !settings.get().haptics });
  feedback.emit("ui.toggle", {});
});
$("reduce-motion").addEventListener("change", (e) => settings.set({ reduceMotion: (e.target as HTMLSelectElement).value as FeelSettings["reduceMotion"] }));
$("captions-mode").addEventListener("change", (e) => settings.set({ captions: (e.target as HTMLSelectElement).value as FeelSettings["captions"] }));
settings.subscribe(syncSettings);
syncSettings();

// ---------- Subtítulos y estado ----------
feedback.onCaption((text) => {
  const box = $("captions");
  const d = document.createElement("div");
  d.textContent = text;
  box.prepend(d);
  while (box.children.length > 3) box.lastElementChild!.remove();
  setTimeout(() => d.remove(), 4000);
});

function status(): void {
  const el = $("state");
  const st = audio.ctx?.state ?? "sin crear";
  el.textContent = audio.unlocked
    ? `Sonido activo (${st}, ${audio.ctx!.sampleRate} Hz).`
    : AudioEngineSupported
      ? `Sonido bloqueado (${st}): toca cualquier botón.`
      : "Este navegador no tiene Web Audio.";
  el.classList.toggle("on", audio.unlocked);
  const m = feedback.music.status;
  if (audio.unlocked) {
    const mood = feedback.music.getMood();
    $("music-status").textContent = `Música: ${m.playing ? (m.resting ? "silencio entre piezas" : "tocando") : "detenida"} · modo ${m.mode} · ${m.bpm} pulsos/min · ánimo ${mood.valence.toFixed(2)} / tensión ${mood.tension.toFixed(2)}`;
  }
}
const AudioEngineSupported = typeof AudioContext !== "undefined" || "webkitAudioContext" in window;
feedback.start();
audio.onUnlock(() => {
  feedback.music.playNow();
  status();
});
setInterval(status, 1000);
status();

// Para pruebas automáticas.
(window as unknown as { sonido: unknown }).sonido = { audio, feedback, settings };
