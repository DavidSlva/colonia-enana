import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_SEASON, TICKS_PER_YEAR } from "../calendar";
import { Rng } from "../rng";
import { eventsOf, applyEffect } from "../events";
import {
  generateWorld,
  siteAt,
  evaluateSite,
  suggestSites,
  canSettle,
  worldOf,
  worldView,
  worldViewOf,
  newWorldChoice,
  arrivalOrigin,
  installWorld,
  parseWorldBlob,
  Water,
  WORLD_BLOB,
  WORLD_W,
  WORLD_H,
  type World,
} from ".";

const land = (w: World) => {
  const out: number[] = [];
  for (let i = 0; i < w.w * w.h; i++) if (w.water[i] !== Water.Mar && w.water[i] !== Water.Lago) out.push(i);
  return out;
};

describe("generador del mundo", () => {
  it("es determinista y cada semilla da otro mundo", () => {
    const a = generateWorld(11);
    const b = generateWorld(11);
    const c = generateWorld(12);
    for (const k of ["elevation", "temperature", "rainfall", "biome", "geology", "water", "river", "region", "caverns"] as const) expect(Array.from(a[k])).toEqual(Array.from(b[k]));
    expect(a.regions.map((r) => r.name)).toEqual(b.regions.map((r) => r.name));
    expect(a.clans).toEqual(b.clans);
    expect(Array.from(a.biome)).not.toEqual(Array.from(c.biome));
  });

  it("es rápido (presupuesto del teléfono: 300 ms; en el servidor, menos de 100)", () => {
    generateWorld(1);
    const t0 = performance.now();
    for (let s = 0; s < 5; s++) generateWorld(100 + s);
    expect((performance.now() - t0) / 5).toBeLessThan(100);
  });

  it("tiene tierra, mar, ríos, montañas, cavernas y variedad de biomas", () => {
    const seen = new Set<number>();
    for (const seed of [1, 2026, 777, 42]) {
      const w = generateWorld(seed);
      expect(w.w).toBe(WORLD_W);
      expect(w.h).toBe(WORLD_H);
      const l = land(w);
      expect(l.length / (w.w * w.h)).toBeGreaterThan(0.55);
      expect(l.some((i) => w.water[i] === Water.Rio)).toBe(true);
      expect(l.some((i) => w.caverns[i] > 0)).toBe(true);
      expect(l.some((i) => w.caverns[i] === 0)).toBe(true);
      expect(w.regions.some((r) => r.kind === "montaña")).toBe(true);
      for (const i of l) seen.add(w.biome[i]);
      for (let i = 0; i < w.w * w.h; i++) {
        expect(w.temperature[i]).toBeGreaterThanOrEqual(-20);
        expect(w.temperature[i]).toBeLessThanOrEqual(35);
        expect(w.region[i]).toBeGreaterThanOrEqual(0);
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(6);
  });

  it("nombra regiones, ríos y clanes sin repetir; los clanes viven en tierra y tienen apellido de una palabra", () => {
    const w = generateWorld(2026);
    const names = [...w.regions.map((r) => r.name), ...w.rivers.filter((r) => r.name).map((r) => r.name)];
    expect(names.every((n) => n.length > 3)).toBe(true);
    expect(new Set(names).size).toBe(names.length);
    expect(names.some((n) => n.includes(" de el "))).toBe(false);
    expect(w.clans.length).toBe(10);
    expect(new Set(w.clans.map((c) => c.name)).size).toBe(10);
    for (const c of w.clans) {
      expect(c.name).toMatch(/^[A-ZÁÉÍÓÚ][a-záéíóúñ]+$/);
      expect(canSettle(w, c.x, c.y)).toBe(false); // ya vive un clan
      const i = c.y * w.w + c.x;
      expect(w.water[i] === Water.Mar || w.water[i] === Water.Lago).toBe(false);
      expect(c.values.length).toBe(10);
      expect(c.spirit.name.length).toBeGreaterThan(3);
    }
  });
});

describe("del mundo al lugar", () => {
  const w = generateWorld(777);

  it("siteAt da parámetros en rango, con la semilla del mundo y la celda", () => {
    for (const i of land(w).slice(0, 400)) {
      const x = i % w.w;
      const y = (i / w.w) | 0;
      const s = siteAt(w, x, y);
      expect(s.worldX).toBe(x);
      expect(s.worldY).toBe(y);
      expect(s.worldSeed).toBe(777);
      expect(s.placeName).toBeTruthy();
      for (const v of [s.rainfall, s.elevation, s.life, s.danger]) expect(v >= 0 && v <= 100).toBe(true);
      expect(s.cavernDepths).toEqual([...s.cavernDepths].sort((a, b) => a - b));
      for (const z of s.cavernDepths) expect(z >= 4 && z <= 8).toBe(true);
      expect(Number.isInteger(s.seed)).toBe(true);
    }
    expect(siteAt(w, 3, 3)).toEqual(siteAt(w, 3, 3));
  });

  it("la evaluación es corta: 6 aspectos y a lo sumo 3 ventajas y 3 riesgos", () => {
    for (const i of land(w).slice(0, 200)) {
      const e = evaluateSite(w, i % w.w, (i / w.w) | 0);
      expect(e.notes.map((n) => n.id)).toEqual(["comida", "piedra", "mineral", "agua", "frio", "peligro"]);
      expect(e.advantages.length).toBeLessThanOrEqual(3);
      expect(e.risks.length).toBeLessThanOrEqual(3);
      expect(e.advantages.length + e.risks.length).toBeGreaterThan(0);
    }
    const sea = (() => {
      for (let i = 0; i < w.w * w.h; i++) if (w.water[i] === Water.Mar) return i;
      return -1;
    })();
    const e = evaluateSite(w, sea % w.w, (sea / w.w) | 0);
    expect(e.canSettle).toBe(false);
    expect(e.reason).toMatch(/agua/);
    // Una celda de mar no se resume con el bioma de la tierra de debajo ni trae ventajas o riesgos de tierra.
    expect(e.summary).toMatch(/^Mar · /);
    expect(e.notes).toEqual([]);
    expect(e.advantages.length + e.risks.length).toBe(0);
  });

  it("el lugar cambia de verdad: hay sitios fríos y templados, con y sin agua, ricos y pobres en mineral", () => {
    const lv = land(w).map((i) => evaluateSite(w, i % w.w, (i / w.w) | 0).notes);
    for (const k of [0, 2, 3, 4]) {
      const vals = new Set(lv.map((n) => n[k].level));
      expect(vals.size).toBeGreaterThanOrEqual(3);
    }
  });

  it("sugiere tres lugares distintos donde se puede fundar", () => {
    const s = suggestSites(w);
    expect(s.map((k) => k.kind)).toEqual(["tranquilo", "rico", "duro"]);
    for (const k of s) expect(canSettle(w, k.x, k.y)).toBe(true);
    const ev = s.map((k) => evaluateSite(w, k.x, k.y));
    expect(ev[0].notes[5].level).toBeLessThanOrEqual(ev[2].notes[5].level + ev[2].notes[4].level);
  });

  it("la vista del mapa trae capas por celda, nombres y clanes", () => {
    const { view, suggestions } = newWorldChoice(5);
    expect(view.biome.length).toBe(view.w * view.h);
    expect(view.clans.length).toBe(10);
    expect(view.clans[0].spirit).toMatch(/^Veneran a /);
    expect(view.colony).toBeNull();
    expect(suggestions.length).toBe(3);
    expect(worldView(w).regions.length).toBe(w.regions.length);
  });
});

/** Partida chica en el lugar sugerido "tranquilo" del mundo. */
function worldGame(seed = 31) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 32, h: 32, d: 4, seed, colonists: 6, site: siteAt(world, s.x, s.y) });
  registerSystems(sim);
  return { sim, world, x: s.x, y: s.y };
}

describe("el mundo en la partida", () => {
  it("sin mundo no instala nada (partidas viejas y pruebas)", () => {
    const sim = new Sim({ w: 24, h: 20, d: 4, seed: 3, colonists: 4 });
    registerSystems(sim);
    expect(worldOf(sim)).toBeUndefined();
    expect(sim.saveHooks.has(WORLD_BLOB)).toBe(false);
    expect(arrivalOrigin(sim, 1)).toBeNull();
    expect(worldViewOf(sim)).toBeNull();
  });

  it("se instala desde sim.site; los clanes crecen por estación y llegan visitas con carta", () => {
    const { sim, x, y } = worldGame();
    const mod = worldOf(sim)!;
    expect(mod).toBeDefined();
    expect(mod.x).toBe(x);
    expect(mod.y).toBe(y);
    const pop0 = Array.from(mod.pop);
    const titles: string[] = [];
    for (let t = 0; t < TICKS_PER_YEAR * 2; t++) {
      sim.step();
      for (const c of sim.cards) if (c.source?.startsWith("mundo:") && !titles.includes(`${c.id}`)) titles.push(`${c.id}`);
    }
    expect(Array.from(mod.pop)).not.toEqual(pop0);
    expect(titles.length).toBeGreaterThan(0);
    const v = worldViewOf(sim)!;
    expect(v.colony).toEqual({ x, y });
    expect(v.clans.every((c) => c.population > 0 || c.gone)).toBe(true);
  }, 60_000);

  it("una visita de comerciantes cambia recursos al aceptar; la relación sube", () => {
    const { sim } = worldGame(8);
    const mod = worldOf(sim)!;
    // Llega una visita ya (sin esperar la estación).
    sim.stock.food = 1;
    sim.stock.stone = 200;
    for (let k = 0; k < 20 && !sim.cards.some((c) => c.source === "mundo:comerciantes"); k++) mod.arrive();
    const card = sim.cards.find((c) => c.source === "mundo:comerciantes");
    expect(card).toBeDefined();
    const v = mod.visitors.find((q) => q.card === card!.id)!;
    const rel = mod.relation[v.c];
    const food = sim.stock.food;
    sim.apply({ type: "choose", card: card!.id, option: 1 });
    expect(sim.stock.food).toBeGreaterThan(food);
    expect(mod.relation[v.c]).toBeGreaterThan(rel);
    expect(mod.trades[v.c]).toBe(1);
    // Se van al terminar su estadía.
    while (sim.tick <= v.l + TICKS_PER_SEASON) sim.step();
    expect(mod.visitors.includes(v)).toBe(false);
  }, 60_000);

  it("los migrantes llegan de un clan real: apellido, cultura y menos adultos en su clan", () => {
    const { sim } = worldGame(9);
    const mod = worldOf(sim)!;
    const ev = eventsOf(sim)!;
    const before = Array.from(mod.pop);
    const n0 = sim.names.length;
    applyEffect(ev.ctx, { tipo: "llegaColono", cantidad: 2 }, { actors: [], vars: {}, rng: new Rng(1, "x") });
    const arrived = sim.names.slice(n0);
    expect(arrived.length).toBe(2);
    const clan = mod.world.clans.find((c) => arrived[0].endsWith(` ${c.name}`))!;
    expect(clan).toBeDefined();
    expect(arrived[1].endsWith(` ${clan.name}`)).toBe(true);
    expect(mod.pop[clan.id * 3 + 1]).toBe(before[clan.id * 3 + 1] - 2);
    expect(mod.migrants[clan.id]).toBe(2);
    expect(sim.log[0]).toContain(`del clan ${clan.name}`);
  });

  it("se guarda y se carga igual: el bloque del mundo coincide y dos cargas siguen iguales", () => {
    // (Cargar suelta los trabajos de los colonos, así que la huella del original y la de la copia difieren en eso:
    // se compara el bloque del mundo con el original y dos copias cargadas entre sí.)
    const { sim } = worldGame(12);
    for (let t = 0; t < TICKS_PER_SEASON * 2 + 500; t++) sim.step();
    const buf = saveSim(sim);
    const b = loadSim(buf);
    registerSystems(b);
    const c = loadSim(buf);
    registerSystems(c);
    const blob = (s: Sim) => Array.from(new Uint8Array(s.saveHooks.get(WORLD_BLOB)!()));
    expect(blob(b)).toEqual(blob(sim));
    expect(stateHash(b)).toBe(stateHash(c));
    for (let t = 0; t < TICKS_PER_SEASON; t++) {
      b.step();
      c.step();
    }
    expect(stateHash(b)).toBe(stateHash(c));
    expect(blob(b)).toEqual(blob(c));
  }, 60_000);

  it("rechaza un bloque dañado", () => {
    const bad = new TextEncoder().encode(JSON.stringify({ f: 1, seed: 1, w: 40, h: 56, x: 99, y: 0 })).buffer;
    expect(() => parseWorldBlob(bad as ArrayBuffer)).toThrow();
  });

  it("acepta una elección explícita (mundo y celda) sin sim.site", () => {
    const world = generateWorld(4);
    const s = suggestSites(world)[1];
    const sim = new Sim({ w: 24, h: 20, d: 4, seed: 4, colonists: 4 });
    registerSystems(sim, { world: { world, x: s.x, y: s.y } });
    expect(worldOf(sim)!.x).toBe(s.x);
    expect(() => installWorld(new Sim({ w: 16, h: 16, d: 2, seed: 1, colonists: 1 }), null)).not.toThrow();
  });
});

describe("determinismo con mundo", () => {
  it("dos partidas iguales dan la misma huella tras un año, con visitas y clanes", () => {
    const a = worldGame(21).sim;
    const b = worldGame(21).sim;
    for (let t = 0; t < TICKS_PER_YEAR; t++) {
      a.step();
      b.step();
    }
    expect(stateHash(a)).toBe(stateHash(b));
    expect(a.saveHooks.has(WORLD_BLOB)).toBe(true);
  }, 60_000);
});
