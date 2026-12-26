import { describe, it, expect } from "vitest";
import { ease, Tweens, Shake } from "./tween";
import { Fx } from "./fx";
import { sanitize, DEFAULT_SETTINGS } from "./settings";
import { SnapshotWatcher, newLogLines, cardTone } from "./snapshot-events";
import { EVENTS, EVENT_TYPES, Feedback, materialOfTile, type FeedbackType } from "./feedback";
import { mixForDepth } from "../audio/ambient";
import { moodFromColony, modeIndex, MODES } from "../audio/music";
import { RECIPES, SOUND_IDS } from "../audio/sfx";
import { AGENT_STRIDE, type Snapshot } from "../core/protocol";

describe("tween", () => {
  it("las curvas van de 0 a 1", () => {
    for (const [name, f] of Object.entries(ease)) {
      if (name === "pulse") continue;
      expect(f(0)).toBeCloseTo(0, 5);
      expect(f(1)).toBeCloseTo(1, 5);
    }
    expect(ease.pulse(0.5)).toBeCloseTo(1);
  });
  it("Tweens llega al final y avisa; con reducir movimiento salta", () => {
    const tw = new Tweens();
    let v = 0;
    let done = false;
    tw.add(0, 10, 100, (x) => (v = x), ease.linear, () => (done = true));
    tw.update(0.05);
    expect(v).toBeCloseTo(5);
    tw.update(0.06);
    expect(v).toBe(10);
    expect(done).toBe(true);
    expect(tw.active).toBe(0);
    tw.add(0, 3, 500, (x) => (v = x), ease.linear, undefined, true);
    expect(v).toBe(3);
  });
  it("la sacudida decae y se anula con reducir movimiento", () => {
    const s = new Shake();
    s.add(0.5);
    s.update(0.016);
    expect(Math.abs(s.x) + Math.abs(s.y)).toBeGreaterThan(0);
    s.update(0.016, true);
    expect(s.x).toBe(0);
    s.update(1);
    expect(s.trauma).toBe(0);
  });
});

describe("fx", () => {
  it("respeta el tope de partículas y las retira al morir", () => {
    const fx = new Fx();
    for (let i = 0; i < 100; i++) fx.burst("dust", 1, 1, 0, 10);
    expect(fx.count).toBe(192);
    for (let i = 0; i < 40; i++) fx.update(0.1);
    expect(fx.count).toBe(0);
  });
  it("sin partículas con reducir movimiento; popups no se apilan", () => {
    const fx = new Fx();
    fx.reduceMotion = true;
    fx.burst("dust", 1, 1, 0, 10);
    expect(fx.count).toBe(0);
    fx.popup("+1", 2, 2, 0);
    fx.popup("+1", 2, 2, 0);
    expect(fx.popups.length).toBe(1);
    expect(fx.busy).toBe(true);
  });
});

describe("ajustes", () => {
  it("limpia datos corruptos", () => {
    expect(sanitize(null)).toEqual(DEFAULT_SETTINGS);
    const s = sanitize({ master: 7, music: "x", muted: true, reduceMotion: "nope" });
    expect(s.master).toBe(1);
    expect(s.music).toBe(DEFAULT_SETTINGS.music);
    expect(s.muted).toBe(true);
    expect(s.reduceMotion).toBe("auto");
  });
});

describe("peleas, parte 6: los interruptores", () => {
  it("temblor, vibración y sonidos de pelea vienen prendidos y se guardan por separado", () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ temblor: true, vibraPelea: true, sonidosPelea: true, marcasGolpe: true, peleas: "completas" });
    const s = sanitize({ temblor: false, vibraPelea: "x", sonidosPelea: false });
    expect(s).toMatchObject({ temblor: false, vibraPelea: true, sonidosPelea: false });
  });
});

describe("catálogo", () => {
  it("cada evento con sonido apunta a una receta existente", () => {
    for (const t of EVENT_TYPES) {
      const snd = EVENTS[t].sound;
      if (typeof snd === "string") expect(RECIPES[snd]).toBeDefined();
    }
    expect(SOUND_IDS.length).toBeGreaterThan(25);
  });
  it("materiales desde casillas", () => {
    expect([1, 2, 3, 4, 0].map(materialOfTile)).toEqual(["rock", "soil", "ore", "fungus", null]);
  });
  it("emit sin audio no falla y deja efectos visuales", () => {
    const f = new Feedback();
    f.setView({ x: 5, y: 5, z: 1, halfW: 5, halfH: 5 });
    for (const t of EVENT_TYPES) f.emit(t as FeedbackType, { x: 5, y: 5, z: 1, material: "ore", paused: true, speed: 1, z2: 0, day: 1, season: 0, label: "piedra", delta: 1, alive: 3, avgMood: 0 } as never);
    expect(f.fx.busy).toBe(true);
    f.update(0.016);
  });
  it("lejos u otro nivel suena más bajo y amortiguado", () => {
    const f = new Feedback();
    f.setView({ x: 10, y: 10, z: 2, halfW: 5, halfH: 8 });
    expect(f.spatialize({ x: 10, y: 10, z: 2 })).toMatchObject({ gain: 1, muffle: 0 });
    const other = f.spatialize({ x: 10, y: 10, z: 3 })!;
    expect(other.gain).toBeLessThan(0.5);
    expect(other.muffle).toBeGreaterThan(0.5);
    expect(f.spatialize({ x: 200, y: 10, z: 6 })).toBeNull();
  });
});

describe("audio (lógica pura)", () => {
  it("la mezcla de ambiente cambia con la profundidad", () => {
    expect(mixForDepth(0).wind).toBe(1);
    expect(mixForDepth(0).drips).toBe(0);
    expect(mixForDepth(2).drips).toBeGreaterThan(0.5);
    expect(mixForDepth(8).deep).toBe(1);
    expect(mixForDepth(8).wind).toBe(0);
  });
  it("el ánimo de la colonia elige modo y tensión", () => {
    expect(modeIndex(1)).toBe(0);
    expect(modeIndex(-1)).toBe(MODES.length - 1);
    const happy = moodFromColony({ avgMood: 60, alive: 5 });
    const crisis = moodFromColony({ avgMood: -40, alive: 5, inBreak: 3 });
    expect(happy.valence).toBeGreaterThan(crisis.valence);
    expect(crisis.tension).toBeGreaterThan(happy.tension);
    expect(moodFromColony({ avgMood: 0, alive: 5, drafted: 1 }).tension).toBeGreaterThanOrEqual(0.85);
    expect(moodFromColony({ avgMood: 50, alive: 5, recentDeath: true }).valence).toBeLessThan(0);
  });
});

function snap(over: Partial<Snapshot>): Snapshot {
  const w = 4, h = 4;
  return {
    type: "snapshot", tick: 0, w, h, d: 4, z: 1,
    tiles: new Uint8Array(w * h).fill(1), marks: new Uint8Array(w * h),
    above: new Uint8Array(0), below: new Uint8Array(0), agents: new Int16Array(0),
    alive: 1, stock: { stone: 0, ore: 0, food: 5 }, log: ["La expedición llega a la montaña."],
    simMs: 0, paused: false, ticksPerSecond: 10, ...over,
  };
}

describe("lector de instantáneas", () => {
  it("deduce excavación, mineral, golpes, mensajes, crisis, cartas y días", () => {
    const got: [string, unknown][] = [];
    let now = 0;
    const w = new SnapshotWatcher((t, p) => got.push([t, p]), () => now);
    const tiles = new Uint8Array(16).fill(1);
    tiles[5] = 3; // mineral
    const marks = new Uint8Array(16);
    marks[5] = 1; // mineral marcado para excavar, junto al colono
    const ag = new Int16Array(AGENT_STRIDE);
    ag[0] = 1; ag[1] = 2; ag[2] = 2; // x=1, y=2, trabajando
    const col = { agent: 0, person: 0, name: "Brunda", mood: 10, task: "", drafted: false, inBreak: false, dead: false, x: 1, y: 2, z: 1, priorities: [] };
    w.update(snap({ tiles, marks, agents: ag, colonists: [col], cards: [] }));
    const t2 = tiles.slice();
    t2[5] = 0;
    now = 2000;
    w.update(snap({
      tick: 1200, tiles: t2, marks, agents: ag.slice(),
      log: ["¡Se encontró mineral!", "Brunda ya es oficial en Minería.", "La expedición llega a la montaña."],
      colonists: [{ ...col, inBreak: true }],
      cards: [{ id: 1, tick: 1200, title: "Una incursión", text: "Llegan atacantes", options: [] }],
    }));
    const types = got.map(([t]) => t);
    expect(types).toContain("dig.done");
    expect(types).toContain("ore.found");
    expect(types.filter((t) => t === "ore.found").length).toBe(1);
    expect(types).toContain("dig");
    expect(types).toContain("levelup");
    expect(types).toContain("crisis");
    expect(types).toContain("card");
    expect(types).toContain("day");
    expect(types).toContain("colony");
    expect(got.find(([t]) => t === "card")![1]).toMatchObject({ tone: "bad" });
    expect(got.find(([t]) => t === "levelup")![1]).toMatchObject({ name: "Brunda", skill: "Minería", x: 1 });
  });
  it("mensajes nuevos y tono de cartas", () => {
    expect(newLogLines(["a", "b"], ["c", "a", "b"])).toEqual(["c"]);
    expect(newLogLines([], ["c"])).toEqual([]);
    expect(cardTone({ title: "Llega una caravana", text: "" })).toBe("good");
    expect(cardTone({ title: "Algo raro", text: "" })).toBe("neutral");
    // La gravedad manda sobre las palabras (EXP-02).
    expect(cardTone({ title: "Murió el viejo pozo", text: "", gravity: "buena" })).toBe("good");
    expect(cardTone({ title: "Llega una caravana", text: "", gravity: "amenaza" })).toBe("bad");
    expect(cardTone({ title: "Llega una caravana", text: "", gravity: "neutra" })).toBe("neutral");
  });
});
