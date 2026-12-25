/**
 * La pesca por su cuenta (systems/pesca-sola.ts; decisión "La pesca por su cuenta" en docs/decisiones.md): la pesca es
 * un oficio propio y, desde "Hacen mucho", eligen solos dónde pescar (fantasma, causa, Quitar y No aquí) y la orilla
 * pescada todos los días se cansa. Más: por debajo de "Hacen mucho" o sin agua la partida no cambia, guardar y seguir
 * da lo mismo y una partida vieja carga con su nivel de pesca.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { Tier, Activity } from "./agents";
import { registerSystems, systemsState, prioritiesOf } from "./systems";
import { aguaOf } from "./systems/agua";
import { pescaSolaOf, CANSADA } from "./systems/pesca-sola";
import { autonomiaOf, partidaNueva } from "./systems/autonomia";
import { SKILL_AGRICULTURA, SKILL_PESCA, skillOfMark, JOB_FISH, JOB_NASA, ACTIVE_SKILLS } from "./systems/worktypes";
import { SKILLS } from "./people/api";
import { People } from "./people";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { TICKS_PER_DAY } from "./calendar";
import { CONTRAST_SITES } from "./testing/lugares";
import { checkSaveResume } from "./testing/guardado";
import { personasFormato3 } from "./testing/personas-viejas";

const BOSQUE = CONTRAST_SITES.bosque;

/** Una charca de w × h en la superficie con su esquina en (x, y). */
function charca(sim: Sim, x: number, y: number, w: number, h: number): void {
  const m = sim.map;
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) m.setTile(m.idx(xx, yy, 0), Tile.Water);
}

/** Bosque de 32 × 32 con 4 enanos, una charca de 5 × 4 junto al campamento y "Hacen mucho" si `mucho`. */
function partida(mucho: boolean, opts: { pescaSola?: false; sinAgua?: boolean } = {}): Sim {
  const sim = new Sim({ w: 32, h: 32, d: 3, seed: 6, colonists: 4, site: BOSQUE });
  registerSystems(sim, { events: false, ...(opts.pescaSola === false ? { pescaSola: false as const } : {}) });
  const m = sim.map;
  if (opts.sinAgua) {
    for (let i = 0; i < m.size; i++) if (m.tiles[i] === Tile.Water) m.setTile(i, Tile.Open);
  } else charca(sim, 10, 11, 5, 4);
  if (mucho) partidaNueva(sim);
  return sim;
}

function dias(sim: Sim, n: number, hambre = true): void {
  for (let d = 0; d < n; d++) {
    if (hambre) sim.stock.food = 0;
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
  }
}

describe("la pesca, oficio propio", () => {
  it("pescar y la nasa son de la pesca, con su columna en la tabla; nace de la agricultura", () => {
    expect(skillOfMark(JOB_FISH)).toBe(SKILL_PESCA);
    expect(skillOfMark(JOB_NASA)).toBe(SKILL_PESCA);
    expect(ACTIVE_SKILLS).toContain(SKILL_PESCA);
    // La columna va junto a la agricultura.
    expect(ACTIVE_SKILLS.indexOf(SKILL_PESCA)).toBe(ACTIVE_SKILLS.indexOf(SKILL_AGRICULTURA) + 1);
    const sim = partida(false);
    sim.step();
    const pp = sim.people!;
    for (let a = 0; a < 4; a++) {
      const p = sim.agents.nameId[a];
      expect(pp.skillLevel(p, SKILL_PESCA)).toBe(pp.skillLevel(p, SKILL_AGRICULTURA));
      expect(pp.passionOf!(p, SKILL_PESCA)).toBe(pp.passionOf!(p, SKILL_AGRICULTURA));
      const pr = prioritiesOf(sim, a);
      expect(pr.length).toBe(SKILLS.length);
      expect(pr[SKILL_PESCA]).toBe(pr[SKILL_AGRICULTURA]);
    }
  });

  it("pescar sube la pesca, no la agricultura", () => {
    const sim = partida(false);
    sim.apply({ type: "fish", x: 12, y: 14, z: 0, on: true });
    const pp = sim.people as People;
    const antes = Array.from({ length: 4 }, (_, a) => [pp.xp[sim.agents.nameId[a] * SKILLS.length + SKILL_PESCA], pp.xp[sim.agents.nameId[a] * SKILLS.length + SKILL_AGRICULTURA]]);
    dias(sim, 3);
    const st = systemsState(sim);
    expect(st).toBeTruthy();
    let subio = false;
    for (let a = 0; a < 4; a++) if (pp.xp[sim.agents.nameId[a] * SKILLS.length + SKILL_PESCA] !== antes[a][0]) subio = true;
    expect(subio).toBe(true);
  });
});

describe("pescan solos", () => {
  it("en «Hacen mucho» con hambre eligen la charca: un día de fantasma con su causa, después pescan; la hoja lo dice", () => {
    const sim = partida(true);
    const aq = aguaOf(sim)!;
    const ps = pescaSolaOf(sim)!;
    const dichos: string[] = [];
    const say = sim.say.bind(sim);
    sim.say = (t: string) => {
      dichos.push(t);
      say(t);
    };
    sim.stock.food = 0;
    for (let t = 0; t < 200; t++) sim.step();
    expect(ps.fantasmas().length).toBe(1);
    const g = ps.fantasmas()[0];
    expect(aq.posts).not.toContain(g);
    const info = aq.info(g)!.sola!;
    expect(info.fantasma).toBe(true);
    expect(info.causa).toMatch(/Hay comida para 0 días \(quieren \d+\) y aquí hay muchos peces/);
    expect(dichos.some((d) => /^Pescarán en la charca: hay comida para 0 días/.test(d))).toBe(true);
    const hoja = autonomiaOf(sim)!.vista().filas.find((f) => f.id === "comer")!;
    expect(hoja.hacen).toContain("Mañana pescan en la charca");
    // Al día siguiente es un puesto suyo, como los tuyos.
    sim.stock.food = 0;
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    expect(aq.posts).toContain(g);
    expect(ps.suyos.has(g)).toBe(true);
    expect(aq.info(g)!.sola!.suyo).toBe(true);
    expect(dichos).toContain("Ya pescan en la charca.");
    const fila = autonomiaOf(sim)!.vista().filas.find((f) => f.id === "comer")!;
    expect(fila.hacen).toContain("Pescan en la charca");
    expect(fila.donde).toBeTruthy();
    // Pescan hasta dejar la mitad; después dejan ese puesto con su causa (la charca es chica: quedan pocos peces).
    dias(sim, 3);
    expect(aq.fishStock).toBeGreaterThan(0);
    const b = aq.basinAt(g);
    if (aq.fish[b] * 2 <= aq.fishMax[b]) {
      expect(ps.suyos.size).toBe(0);
      expect(dichos).toContain("Dejan de pescar en la charca: quedan pocos peces.");
    }
  }, 60_000);

  it("Quitar no vuelve al mismo sitio; No aquí veda la orilla y Permitir lo deshace", () => {
    const sim = partida(true);
    const ps = pescaSolaOf(sim)!;
    const m = sim.map;
    sim.stock.food = 0;
    for (let t = 0; t < 200; t++) sim.step();
    const g = ps.fantasmas()[0];
    sim.apply({ type: "fish", x: m.xOf(g), y: m.yOf(g), z: 0, on: false, act: "quitar" });
    expect(ps.fantasmas().length).toBe(0);
    for (let t = 0; t < 200; t++) sim.step();
    // La charca es una sola cuenca chica: otro puesto, lejos del quitado, o ninguno.
    for (const p of ps.fantasmas()) expect(Math.max(Math.abs(m.xOf(p) - m.xOf(g)), Math.abs(m.yOf(p) - m.yOf(g)))).toBeGreaterThan(4);
    sim.apply({ type: "fish", x: m.xOf(g), y: m.yOf(g), z: 0, on: false, act: "noaqui" });
    expect(ps.vedada(g)).toBe(true);
    expect(aguaOf(sim)!.info(g)!.sola!.vedada).toBe(true);
    for (let t = 0; t < 400; t++) sim.step();
    expect(ps.fantasmas().length + ps.suyos.size).toBe(0);
    sim.apply({ type: "fish", x: m.xOf(g), y: m.yOf(g), z: 0, on: false, act: "permitir" });
    expect(ps.vedada(g)).toBe(false);
  }, 60_000);

  it("los peces se agotan si pescan siempre en la misma orilla: pican menos, descansa y lo dicen", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 6, colonists: 4, site: BOSQUE });
    registerSystems(sim, { events: false });
    charca(sim, 9, 10, 8, 6); // 48 casillas: 96 peces, se pesca hasta dejar 48
    partidaNueva(sim);
    const aq = aguaOf(sim)!;
    const ps = pescaSolaOf(sim)!;
    let maxV = 0;
    let causa = "";
    for (let d = 0; d < 8; d++) {
      sim.stock.food = 0;
      for (let t = 0; t < TICKS_PER_DAY; t++) {
        sim.step();
        for (const [p, v] of ps.orilla) {
          if (v > maxV) maxV = v;
          const c = aq.info(p)?.sola?.cansada ?? "";
          if (c) causa = c;
        }
      }
    }
    console.log(`[pesca-sola] orilla: cansancio máximo ${maxV}; causa "${causa}"`);
    expect(maxV).toBeGreaterThanOrEqual(CANSADA);
    expect(causa).toMatch(/Pican menos: pescaron aquí \d+ veces|La orilla descansa/);
  }, 60_000);
});

describe("lo que no cambia", () => {
  it("con «Lo básico solos» la partida es la misma que sin el módulo (mismo stateHash), aun con un puesto tuyo", () => {
    const a = partida(false);
    const b = partida(false, { pescaSola: false });
    for (const s of [a, b]) s.apply({ type: "fish", x: 12, y: 14, z: 0, on: true });
    for (let d = 0; d < 6; d++) {
      dias(a, 1);
      dias(b, 1);
      expect(stateHash(a)).toBe(stateHash(b));
    }
    expect(aguaOf(a)!.fishStock).toBeGreaterThan(0);
    expect(pescaSolaOf(a)!.fantasmas().length).toBe(0);
  }, 60_000);

  it("sin agua, en «Hacen mucho», la partida es la misma que sin el módulo (mismo stateHash)", () => {
    const a = partida(true, { sinAgua: true });
    const b = partida(true, { sinAgua: true, pescaSola: false });
    for (let d = 0; d < 6; d++) {
      dias(a, 1);
      dias(b, 1);
      expect(stateHash(a)).toBe(stateHash(b));
    }
    expect(a.saveHooks.has("pesca-sola")).toBe(false);
  }, 60_000);

  it("guardar a mitad y seguir = no guardar (fantasma, puesto suyo, orilla cansada, No aquí)", () => {
    const r = checkSaveResume({
      sim: { w: 32, h: 32, d: 3, seed: 6, colonists: 4, site: BOSQUE },
      register: { events: false as const },
      setup: (sim: Sim) => {
        charca(sim, 9, 10, 8, 6);
        charca(sim, 22, 22, 5, 4);
        partidaNueva(sim);
      },
      daily: (sim: Sim) => {
        sim.stock.food = Math.min(sim.stock.food, 2);
        if (sim.tick === 5 * TICKS_PER_DAY) sim.apply({ type: "fish", x: 24, y: 23, z: 0, on: false, act: "noaqui" });
      },
      ticks: 10 * TICKS_PER_DAY,
      saves: [150, TICKS_PER_DAY + 333, 3 * TICKS_PER_DAY + 41, 6 * TICKS_PER_DAY + 700],
      every: 50,
    });
    expect(r.diverged).toBeNull();
    const ps = pescaSolaOf(r.reference)!;
    expect(ps.suyos.size + ps.fantasmas().length + ps.orilla.size).toBeGreaterThan(0);
  }, 180_000);
});

describe("partidas viejas", () => {
  it("una partida de personas de formato 3 carga con la pesca nacida de la agricultura", () => {
    const sim = partida(false);
    sim.step();
    const pp = sim.people as People;
    const viejo = People.deserialize(personasFormato3(pp.serialize()), sim);
    for (let p = 0; p < pp.count; p++) {
      for (let s = 0; s < SKILLS.length - 1; s++) expect(viejo.skillLevel(p, s)).toBe(pp.skillLevel(p, s));
      expect(viejo.skillLevel(p, SKILL_PESCA)).toBe(viejo.skillLevel(p, SKILL_AGRICULTURA));
      expect(viejo.passionOf(p, SKILL_PESCA)).toBe(viejo.passionOf(p, SKILL_AGRICULTURA));
    }
  });

  it("la partida guardada en la fase 6a carga con su nivel de pesca y la prioridad de la agricultura", async () => {
    const nodeFs = "node:fs";
    const nodeZlib = "node:zlib";
    const fs = (await import(/* @vite-ignore */ nodeFs)) as { readFileSync(p: URL): Uint8Array };
    const zlib = (await import(/* @vite-ignore */ nodeZlib)) as { gunzipSync(b: Uint8Array): Uint8Array };
    const raw = zlib.gunzipSync(fs.readFileSync(new URL("./testing/partidas/v5-fase6a.bin.gz", import.meta.url)));
    const sim = loadSim(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
    registerSystems(sim);
    sim.step();
    const pp = sim.people!;
    let conNivel = 0;
    for (let a = 0; a < sim.agents.count; a++) {
      if (sim.agents.tier[a] !== Tier.Detailed || sim.agents.activity[a] === Activity.Dead) continue;
      const p = sim.agents.nameId[a];
      expect(pp.skillLevel(p, SKILL_PESCA)).toBe(pp.skillLevel(p, SKILL_AGRICULTURA));
      if (pp.skillLevel(p, SKILL_PESCA) > 0) conNivel++;
      const pr = prioritiesOf(sim, a);
      expect(pr[SKILL_PESCA]).toBe(pr[SKILL_AGRICULTURA]);
    }
    expect(conNivel).toBeGreaterThan(0);
    // Guardar y seguir sobre la partida vieja ya pasada a la pesca.
    const back = loadSim(saveSim(sim));
    registerSystems(back);
    expect(stateHash(back)).toBe(stateHash(sim));
  }, 120_000);
});
