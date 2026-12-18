/**
 * El saber (fase 5): fundadores, enseñanza, pérdida y recuerdo, líneas con sentido, determinismo, guardar y seguir,
 * y rendimiento con 500 N0 + 10 000 N1.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tier, Activity } from "../agents";
import { Tile } from "../map";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { installPeople, People } from "../people";
import { TICKS_PER_DAY } from "../calendar";
import { checkSaveResume } from "../testing/guardado";
import { assigningCase } from "./testkit";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { saberOf, installSaber, parseWhen, MIN_LINES, MAX_LINES, FIRST_LINE_DAY, type SaberModule } from "./index";
import { SaberEstado, DOMINIOS, ERAS } from "./api";

const days = (sim: Sim, n: number) => {
  for (let t = 0; t < n * TICKS_PER_DAY; t++) sim.step();
};

function newGame(seed = 5, colonists = 7): { sim: Sim; s: SaberModule } {
  const sim = new Sim({ w: 48, h: 48, d: 3, seed, colonists });
  registerSystems(sim);
  return { sim, s: saberOf(sim)! };
}

/** Mata a todos los portadores vivos de `id` (con la muerte de los sistemas). */
function killCarriers(sim: Sim, s: SaberModule, id: string): number {
  const d = DESCUBRIMIENTOS.findIndex((x) => x.id === id);
  const people = sim.people as People;
  let n = 0;
  for (let a = 0; a < sim.agents.count; a++) {
    if (sim.agents.tier[a] === Tier.Free || sim.agents.activity[a] === Activity.Dead) continue;
    const p = sim.agents.nameId[a];
    if (s.knows(p, d)) {
      people.killHook!(a, "accidente");
      n++;
    }
  }
  return n;
}

describe("saber: contenido", () => {
  it("ids únicos, requisitos que existen, dominios y eras válidos, condiciones que se leen", () => {
    const ids = new Set(DESCUBRIMIENTOS.map((d) => d.id));
    expect(ids.size).toBe(DESCUBRIMIENTOS.length);
    for (const d of DESCUBRIMIENTOS) {
      expect(DOMINIOS).toContain(d.domain);
      expect(ERAS).toContain(d.era);
      for (const g of d.requires) for (const r of g) expect(ids.has(r), `${d.id} pide ${r}`).toBe(true);
      expect(() => parseWhen(d.when)).not.toThrow();
      expect(d.text.length).toBeLessThan(120);
      for (const w of d.why ?? []) expect(w).toContain("{n}");
    }
    const asent = DESCUBRIMIENTOS.filter((d) => d.era === "asentamiento");
    expect(asent.length).toBeGreaterThanOrEqual(12);
    expect(asent.length).toBeLessThanOrEqual(20);
    expect(new Set(asent.map((d) => d.domain)).size).toBeGreaterThanOrEqual(6);
    expect(asent.filter((d) => d.key).length).toBeGreaterThanOrEqual(6);
    expect(asent.some((d) => d.requires.some((g) => g.length > 1))).toBe(true); // rutas alternativas
  });
});

describe("saber: partida", () => {
  it("los fundadores saben la Piedra Viva y lo habilitado está abierto", () => {
    const { sim, s } = newGame();
    expect(sim.saber).toBe(s);
    for (const d of DESCUBRIMIENTOS.filter((x) => x.era === "piedra_viva")) expect(s.has(d.id), d.id).toBe(true);
    for (const k of ["hogueras", "tallar", "caza", "huertos", "cocinar"]) expect(s.unlocked(k)).toBe(true);
    expect(s.unlocked("vasijas")).toBe(false);
    expect(s.keyCount("piedra_viva").known).toBe(s.keyCount("piedra_viva").total);
    expect(s.keyCount("asentamiento").known).toBe(0);
    const v = s.views();
    const fuego = v.known.find((k) => k.id === "fuego")!;
    expect(fuego.carrierCount).toBe(7);
    const talla = v.known.find((k) => k.id === "piedra_tallada")!;
    expect(talla.carrierCount).toBe(2);
    expect(talla.risk).toBe(1);
    expect(talla.riskText).toMatch(/Lo saben/);
    expect(v.lines.length).toBe(0); // los primeros días, sin líneas
  });

  it("enseña solo: lo frágil llega a 3 portadores y se abren de 2 a 4 líneas con sentido", () => {
    const { sim, s } = newGame(11);
    days(sim, FIRST_LINE_DAY + 12);
    const v = s.views();
    const talla = v.known.find((k) => k.id === "piedra_tallada")!;
    expect(talla.carrierCount!).toBeGreaterThanOrEqual(3);
    expect(v.lines.length).toBeGreaterThanOrEqual(MIN_LINES);
    expect(v.lines.length).toBeLessThanOrEqual(MAX_LINES);
    const living = new Set<string>();
    for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] !== Activity.Dead) living.add(sim.names[sim.agents.nameId[a]]);
    for (const l of v.lines) {
      const def = DESCUBRIMIENTOS.find((d) => d.id === l.id)!;
      expect(s.has(l.id)).toBe(false);
      for (const g of def.requires) expect(g.some((r) => s.has(r)), `${l.id}: ${g}`).toBe(true);
      expect([...living].some((n) => l.why.startsWith(n)), l.why).toBe(true);
      expect(l.candidates!.length).toBeGreaterThan(0);
      expect(l.progress).toBeGreaterThanOrEqual(0);
    }
  });

  it("asignar un enano lleva la línea a término: descubrimiento, carta y efecto", () => {
    const { sim, s } = newGame(3);
    days(sim, FIRST_LINE_DAY);
    let done: string | null = null;
    for (let day = 0; day < 80 && !done; day++) {
      const l = s.views().lines[0];
      if (l && !l.assigned && l.candidates?.length) sim.apply({ type: "inquiry_assign", line: l.id, agent: l.candidates[0].id });
      const before = new Set(DESCUBRIMIENTOS.filter((d) => s.has(d.id)).map((d) => d.id));
      days(sim, 1);
      done = DESCUBRIMIENTOS.find((d) => s.has(d.id) && !before.has(d.id))?.id ?? null;
    }
    expect(done).not.toBeNull();
    expect(sim.cards.some((c) => c.title.startsWith("Descubrimiento"))).toBe(true);
    const def = DESCUBRIMIENTOS.find((d) => d.id === done)!;
    for (const u of def.unlocks) expect(s.unlocked(u)).toBe(true);
  });

  it("se pierde al morir el último portador (aviso antes) y se recupera más barato", () => {
    const { sim, s } = newGame(8);
    days(sim, 1);
    // Queda uno solo: aviso.
    const d = DESCUBRIMIENTOS.findIndex((x) => x.id === "piedra_tallada");
    const carriers: number[] = [];
    for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] !== Activity.Dead && s.knows(sim.agents.nameId[a], d)) carriers.push(a);
    expect(carriers.length).toBeGreaterThanOrEqual(2);
    // Sin aprendices para la prueba: nadie aprende mientras matamos.
    for (let p = 0; p < s.cap; p++) if (s.learn[p] === d + 1) s.learn[p] = 0;
    for (const a of carriers.slice(1)) (sim.people as People).killHook!(a, "accidente");
    s.run();
    expect(sim.cards.some((c) => c.title.startsWith("Solo ") && c.title.includes("lasca"))).toBe(true);
    expect(s.atRisk()).toContain("piedra_tallada");
    // Muere el último.
    for (let p = 0; p < s.cap; p++) if (s.learn[p] === d + 1) s.learn[p] = 0;
    killCarriers(sim, s, "piedra_tallada");
    s.run();
    expect(s.state[d]).toBe(SaberEstado.Olvidado);
    expect(s.unlocked("tallar")).toBe(false);
    expect(s.counts().lost).toBe(1);
    expect(sim.cards.some((c) => c.title === "Se perdió: Lasca y filo")).toBe(true);
    // Vuelve como línea de recuerdo a mitad de costo.
    days(sim, FIRST_LINE_DAY);
    const line = s.views().lines.find((l) => l.id === "piedra_tallada");
    expect(line?.recovery).toBe(true);
    const k = s.lineD.indexOf(d);
    expect(s.lineCost[k]).toBeLessThanOrEqual(DESCUBRIMIENTOS[d].cost * 100);
    for (let day = 0; day < 60 && !s.has("piedra_tallada"); day++) {
      const l = s.views().lines.find((x) => x.id === "piedra_tallada");
      if (l && !l.assigned && l.candidates?.length) sim.apply({ type: "inquiry_assign", line: l.id, agent: l.candidates[0].id });
      days(sim, 1);
    }
    expect(s.has("piedra_tallada")).toBe(true);
    expect(s.unlocked("tallar")).toBe(true);
    expect(sim.cards.some((c) => c.title === "Se recordó: Lasca y filo")).toBe(true);
  });

  it("sin portador de fuego no se arma una hoguera nueva; un migrante adulto lo trae de vuelta", () => {
    const { sim, s } = newGame(9);
    expect(s.forget("piedra_viva", 7).length).toBe(7);
    expect(s.unlocked("hogueras")).toBe(false);
    const c = sim.freeSpotsNear(24, 24, 0, 30).at(-1)!;
    const m = sim.map;
    sim.stock.stone = 50;
    sim.apply({ type: "hearth", x: m.xOf(c), y: m.yOf(c), z: 0 });
    expect(m.tiles[c]).not.toBe(Tile.Hearth);
    // Llega un adulto (de otro clan): trae lo común.
    const a = sim.spawn(sim.freeSpotsNear(24, 24, 0, 31).at(-1)!);
    expect((sim.people as People).ageOf(sim.agents.nameId[a])).toBeGreaterThanOrEqual(12);
    s.run();
    expect(s.has("fuego")).toBe(true);
    expect(s.unlocked("hogueras")).toBe(true);
    expect(s.has("piedra_tallada")).toBe(false); // un oficio no se trae solo
  });

  it("la orden de enseñar pone a alguien a aprender de un maestro", () => {
    const { sim, s } = newGame(12);
    const d = DESCUBRIMIENTOS.findIndex((x) => x.id === "piedra_tallada");
    let t = -1;
    let l = -1;
    for (let a = 0; a < sim.agents.count; a++) {
      const p = sim.agents.nameId[a];
      if (s.knows(p, d) && t < 0) t = a;
      else if (!s.knows(p, d) && l < 0) l = a;
    }
    sim.apply({ type: "inquiry_teach", saber: "piedra_tallada", teacher: t, learner: l });
    expect(s.learn[sim.agents.nameId[l]]).toBe(d + 1);
    days(sim, 10);
    expect(s.knows(sim.agents.nameId[l], d)).toBe(true);
  });
});

describe("saber: determinismo y guardado", () => {
  it("misma semilla, mismas órdenes = misma huella", () => {
    const run = () => {
      const { sim, s } = newGame(21, 8);
      for (let day = 0; day < 25; day++) {
        const l = s.views().lines[day % 2];
        if (l && !l.assigned && l.candidates?.length) sim.apply({ type: "inquiry_assign", line: l.id, agent: l.candidates[0].id });
        days(sim, 1);
      }
      return { h: stateHash(sim), lines: s.views().lines.map((l) => l.id).join() };
    };
    const a = run();
    const b = run();
    expect(a).toEqual(b);
  }, 60_000);

  it("guardar y cargar conserva el saber (bloque en la huella)", () => {
    const { sim, s } = newGame(4);
    days(sim, FIRST_LINE_DAY + 3);
    const b = loadSim(saveSim(sim));
    registerSystems(b);
    expect(stateHash(b)).toBe(stateHash(sim));
    expect(saberOf(b)!.views()).toEqual(s.views());
  });

  it("guardar a mitad y seguir = no guardar, con órdenes de indagar (versión corta; la larga en saber.slow.test.ts)", () => {
    const r = checkSaveResume(assigningCase(17, 7000, [2500, 4801], 20));
    expect(r.diverged).toBeNull();
    expect(saberOf(r.reference)!.views().lines.some((l) => l.assigned)).toBe(true);
  }, 120_000);
});

describe("saber: rendimiento", () => {
  it("500 N0 + 10 000 N1: la pasada diaria es barata y no crece con lo que se guarda", () => {
    const sim = new Sim({ w: 128, h: 128, d: 3, seed: 7, colonists: 0 });
    const spots = sim.freeSpotsNear(64, 64, 0, 2000);
    for (let k = 0; k < 500; k++) sim.spawn(spots[k % spots.length]);
    for (let k = 0; k < 10_000; k++) sim.spawn(spots[k % spots.length], Tier.Simple);
    installPeople(sim);
    const s = installSaber(sim)!;
    expect(s).not.toBeNull();
    // Primeros días: mucha enseñanza (lo común a 10 500 personas).
    let worst = 0;
    const t0 = performance.now();
    for (let day = 0; day < 20; day++) {
      sim.tick += TICKS_PER_DAY;
      const t = performance.now();
      s.run();
      worst = Math.max(worst, performance.now() - t);
    }
    const avg = (performance.now() - t0) / 20;
    const tv = performance.now();
    const v = s.views();
    const views = performance.now() - tv;
    const th = performance.now();
    s.serialize();
    const ser = performance.now() - th;
    console.log(`[perf saber] 500 N0 + 10k N1: pasada diaria ${avg.toFixed(2)} ms (peor ${worst.toFixed(2)}), vistas ${views.toFixed(2)} ms, guardado ${ser.toFixed(2)} ms; ${v.known.length} sabidos, ${v.lines.length} líneas`);
    expect(avg).toBeLessThan(25);
    expect(views).toBeLessThan(50);
    expect(v.known.find((k) => k.id === "fuego")!.carriers.length).toBeLessThanOrEqual(6);
  }, 60_000);
});

describe("saber: vista y tarea desde el principio", () => {
  it("la vista es correcta en el tick 0 (nada en peligro) y el asignado ocioso dice que indaga", async () => {
    const { currentTaskLabel } = await import("../systems");
    const sim = new Sim({ seed: 3 });
    registerSystems(sim);
    const s = saberOf(sim)!;
    const v = s.views().known;
    expect(v.filter((k) => k.risk === 2)).toEqual([]);
    expect(v.find((k) => k.id === "fuego")!.riskText).toBe("Lo sabe todo el clan.");
    days(sim, FIRST_LINE_DAY);
    const l = s.views().lines[0];
    const a = l.candidates![0].id;
    sim.apply({ type: "inquiry_assign", line: l.id, agent: a });
    expect(s.inquiryOf(sim.agents.nameId[a])).toBe(l.name);
    sim.agents.job[a] = -1;
    sim.agents.activity[a] = Activity.Idle;
    expect(currentTaskLabel(sim, a)).toMatch(/^Indagando: /);
  });
});
