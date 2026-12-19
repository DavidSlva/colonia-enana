import { describe, expect, it } from "vitest";
import { winterChip, lifeStoreHtml, spiritLine, storiesHtml, familyHtml, ageLine } from "./lore-ui";
import { SnapshotWatcher } from "../feel/snapshot-events";
import { EVENTS } from "../feel/feedback";
import { RECIPES } from "../audio/sfx";
import type { PersonMsg, Snapshot } from "../core/protocol";
import type { PersonCard } from "../core/people/api";
import type { WinterOutlook } from "../core/systems/seasons";

const winter = (o: Partial<WinterOutlook> = {}): WinterOutlook => ({
  mouths: 8, daysToWinter: 22, winterDays: 15, food: 61, farmsNow: 0, farmsWinter: 0, atWinter: 64, need: 120, coverDays: 8, enough: false, ...o,
});
const card = (o: Partial<PersonCard> = {}): PersonCard => ({
  id: 5, name: "Elva Guijarro", age: 10, mood: 20, moodLabel: "", stress: 0, reasons: [], breakState: null, traits: [], values: [], likes: [], fears: [],
  skills: [], needs: [], relations: [], memories: [], lifeGoal: "", ...o,
});
const msg = (c: PersonCard, o: Partial<PersonMsg> = {}): PersonMsg => ({ type: "person", agent: 3, card: c, priorities: [], drafted: false, task: "", ...o });

describe("interfaz de vida, tradición y espíritus", () => {
  it("el invierno junto a la comida solo sale si no alcanza (y nunca en primavera)", () => {
    expect(winterChip(winter(), 1)).toMatchObject({ text: "❄8/15", warn: true });
    expect(winterChip(winter(), 0)).toBeNull();
    expect(winterChip(winter({ enough: true, coverDays: 40 }), 2)).toBeNull();
    expect(winterChip(null, 2)).toBeNull();
  });
  it("REV4-02: los días que cubre la comida salen enteros (huertos secos dan comida fraccionaria)", () => {
    const w = winter({ coverDays: 6.428571428571429 });
    expect(winterChip(w, 2)).toMatchObject({ text: "❄6/15" });
    expect(winterChip(w, 2)!.label).toContain("para 6 de 15 días");
    const h = lifeStoreHtml(winter({ coverDays: 6.6, farmsNow: 1.25, farmsWinter: 0.5 }), null, 2);
    expect(h).toContain("cubrirá 6 de 15 días");
    expect(h).not.toMatch(/\d\.\d{2,}/);
  });
  it("el almacén da la cuenta del invierno y la causa del crecimiento frenado", () => {
    const h = lifeStoreHtml(winter(), { alive: 10, housing: 10, food: 100, space: 0, reason: "No queda lugar para más familias: hay que excavar más salas." }, 1);
    expect(h).toContain("8 de 15 días");
    expect(h).not.toContain("Lugar para"); // sin obras no hay camas que contar (REV6C-11)
    expect(lifeStoreHtml(null, { alive: 7, housing: 813, camas: 3, food: 100, space: 100, reason: null }, 0)).toContain("Lugar para dormir: <b>3</b> (vivos 7)");
    expect(h).toContain("Crecimiento frenado: No queda lugar");
    expect(lifeStoreHtml(null, { alive: 4, housing: 12, food: 100, space: 100, reason: null }, 0)).not.toContain("frenado");
  });
  it("REV6C-09: donde no hiela no hay aviso de invierno (ni en el almacén ni junto a la comida)", () => {
    const h = lifeStoreHtml(winter(), null, 2, false, true, null);
    expect(h).toContain("en este lugar no hiela");
    expect(h).not.toContain("No alcanza");
    expect(h).not.toContain("días de invierno");
    expect(lifeStoreHtml(winter(), null, 2, false, false, null)).not.toContain("Invierno");
    expect(winterChip(winter(), 2, true, false)).toBeNull();
    // Con helada, igual que antes.
    expect(lifeStoreHtml(winter(), null, 2, true, true, 20)).toContain("No alcanza");
  });
  it("la carta nombra al espíritu de la señal", () => {
    expect(spiritLine("Rigro", 3)).toContain("Los devotos lo leen como una señal de <b>Rigro</b>");
    expect(spiritLine(undefined, 3)).toBe("");
  });
  it("ficha: edad y etapa, padres tocables, difuntos con † y relatos", () => {
    const c = card({
      stage: { id: "niño", label: "Niña", text: "Juega y aprende." },
      lineage: { mother: { id: 1, name: "Nelda", dead: false }, father: { id: 2, name: "Halvar", dead: true }, children: [], generation: 1, text: "" },
      inherited: ["El carácter colérico de su madre, Nelda"],
    });
    expect(ageLine(c)).toBe("10 años · Niña");
    const h = familyHtml(c, msg(c, { kin: { 1: 7 } }), String);
    expect(h).toContain('data-agent="7"');
    expect(h).toContain("Halvar †");
    expect(h).toContain("Heredó:");
    expect(h).not.toContain("Hijos"); // una niña sin hijos no muestra la fila
    expect(storiesHtml(msg(c, { stories: [] }))).toContain("No sabe relatos todavía");
    const s = storiesHtml(msg(c, {
      belief: { devocion: 60, etiqueta: "Cree en Rigro", espiritu: "Rigro", espirituId: 0 },
      stories: [{ id: 9, titulo: "El primer invierno", texto: "En los tiempos de antes…", etapa: "Mito", tono: "orgullo", fidelidad: 20, tick: 0, saben: 1, ensena: null, enPeligro: true, espiritu: "Rigro" }],
    }));
    expect(s).toContain("Cree en Rigro");
    expect(s).toContain("El primer invierno");
    expect(s).toContain("Mito");
  });
  it("nacer y morir de viejo suenan distinto de una muerte mala", () => {
    const got: [string, unknown][] = [];
    const w = new SnapshotWatcher((t, p) => got.push([t, p]), () => 0);
    const base = {
      type: "snapshot", tick: 0, w: 4, h: 4, d: 4, z: 1, tiles: new Uint8Array(16).fill(1), marks: new Uint8Array(16), above: new Uint8Array(0),
      below: new Uint8Array(0), agents: new Int16Array(0), alive: 3, stock: { stone: 0, ore: 0, food: 5 }, log: [], simMs: 0, paused: false, ticksPerSecond: 10,
    } as Snapshot;
    w.update({ ...base, events: [] });
    w.update({
      ...base, tick: 10, events: [
        { type: "birth", x: 1, y: 1, z: 1, name: "Runa", parents: "Nelda y Halvar", gen: 1 },
        { type: "death", x: 2, y: 2, z: 1, name: "Ulda", cause: "vejez" },
        { type: "death", x: 2, y: 2, z: 1, name: "Tovik", cause: "hambre" },
      ],
    });
    const types = got.map(([t]) => t);
    expect(types).toContain("birth");
    expect(types).toContain("death.old");
    expect(types.filter((t) => t === "death").length).toBe(1);
    const sound = (k: "birth" | "death.old" | "death") => EVENTS[k].sound;
    expect(new Set([sound("birth"), sound("death.old"), sound("death")]).size).toBe(3);
    expect(RECIPES.birth).toBeDefined();
    expect(RECIPES.death_old).toBeDefined();
    expect(EVENTS["death.old"].shake).toBeUndefined();
  });
});
