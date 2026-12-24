/**
 * Fase 8e, tramo C1: la fauna fantástica (docs/diseno.md, "Criaturas fantásticas", pruebas 2, 3 y 7 en lo que toca a
 * la fauna). Cada especie aparece solo donde debe (bioma, capa, geología, agua), cada fiera avisa antes de dañar (la
 * escalera de senales.ts, con su mínimo por dificultad), guardar a mitad y seguir es igual a no guardar con el paso,
 * un nido cavando, velos y una fiera, el mismo azar da la misma partida, y el costo cabe en la escala.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems, stoneAgeOf } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { Tile } from "../map";
import { TICKS_PER_DAY, dateOf } from "../calendar";
import { Biome, Geology, DEFAULT_SITE, type SiteParams } from "../world/site";
import { realSite, REAL_CELLS, CONTRAST_SITES } from "../testing/lugares";
import { checkSaveResume, strategyCase } from "../testing/guardado";
import { perfLimit } from "../testing/perf";
import { CRIATURA } from "../../content/criaturas";
import { DIFICULTADES } from "../../content/dificultad";
import {
  faunaPlan, SPECIES, NUM_SPECIES, NUM_SPECIES_BASE, SP_BRAMADOR, SP_ZAHORILLO, SP_BOCALODO, SP_ESCARCHON, SP_TAMBORILERO,
  SP_RUMIAPIEDRA, SP_OYELEJOS, SP_VELATRIZ, SP_ALBADON, SP_MANOSO, NO_SPECIES,
} from "../systems/fauna";
import { faunaFantasticaOf, RANURAS_MAX } from "./fauna";
import { diasAviso, listo, Rastros } from "./senales";
import { CRIATURAS_BLOB, FAUNA_AVISO_MIN_DIAS, RASTROS_MAX, RASTRO_STRIDE } from "./api";
import { HechoTipo } from "../cronica/api";

const sitio = (o: Partial<SiteParams>): SiteParams => ({ ...DEFAULT_SITE, ...o });
const crias = (caps: number[]) => caps.map((c, sp) => (sp >= NUM_SPECIES_BASE && c > 0 ? SPECIES[sp].id : "")).filter(Boolean);

function partida(site: SiteParams, seed = 11, d = 8, colonists = 6): Sim {
  const sim = new Sim({ w: 64, h: 64, d, seed, colonists, site });
  registerSystems(sim);
  return sim;
}

describe("fauna fantástica (C1): dónde vive cada una", () => {
  it("por bioma: la superficie según el diseño (y nada de lo de antes cambia)", () => {
    const base = faunaPlan(DEFAULT_SITE, 30, 10).caps.slice(0, NUM_SPECIES_BASE);
    expect(base).toEqual([10, 6, 3, 3, 0, 0, 0, 0]);
    const pr = crias(faunaPlan(sitio({ biome: Biome.Pradera, rainfall: 20 }), 30, 2).caps);
    expect(pr).toEqual(expect.arrayContaining(["bramador", "zahorillo", "albadon"]));
    expect(pr).not.toContain("bocalodo");
    const sel = crias(faunaPlan(sitio({ biome: Biome.Selva, rainfall: 90, surfaceWater: true }), 30, 2).caps);
    expect(sel).toEqual(expect.arrayContaining(["bocalodo", "manoso"]));
    expect(sel).not.toContain("albadon"); // la selva no es abierta
    const selSeca = crias(faunaPlan(sitio({ biome: Biome.Selva, rainfall: 20 }), 30, 2).caps);
    expect(selSeca).not.toContain("bocalodo"); // sin charca, no hay bocalodo
    const tun = crias(faunaPlan(sitio({ biome: Biome.Tundra, temperature: -8, elevation: 60 }), 30, 2).caps);
    expect(tun).toEqual(expect.arrayContaining(["bramador", "riscon", "escarchon"]));
    const tunTibia = crias(faunaPlan(sitio({ biome: Biome.Tundra, temperature: 12 }), 30, 2).caps);
    expect(tunTibia).not.toContain("escarchon");
    const des = crias(faunaPlan(sitio({ biome: Biome.Desierto, rainfall: 60 }), 30, 2).caps);
    expect(des).not.toContain("zahorillo"); // el zahorillo dice dónde hay agua honda en lo seco
  });

  it("por capa y geología: las de caverna solo si el mapa llega a su capa y en su roca", () => {
    const corto = faunaPlan(sitio({ geology: Geology.Caliza }), 30, 4).caps;
    expect(corto[SP_VELATRIZ]).toBeGreaterThan(0);
    expect(corto[SP_TAMBORILERO]).toBe(0); // capa media: z 4 en adelante
    expect(corto[SP_OYELEJOS]).toBe(0);
    const cal = faunaPlan(sitio({ geology: Geology.Caliza }), 30, 10).caps;
    expect(cal[SP_TAMBORILERO]).toBeGreaterThan(0);
    expect(cal[SP_RUMIAPIEDRA]).toBe(0);
    expect(cal[SP_OYELEJOS]).toBeGreaterThan(0);
    const ign = faunaPlan(sitio({ geology: Geology.Ignea, rainfall: 20 }), 30, 10).caps;
    expect(ign[SP_RUMIAPIEDRA]).toBeGreaterThan(0);
    expect(ign[SP_TAMBORILERO]).toBe(0);
    expect(ign[SP_VELATRIZ]).toBe(0); // la velatriz pide caliza o agua
  });

  it("el salvajismo escala a las criaturas, no a las de antes", () => {
    const s = sitio({ biome: Biome.Selva, rainfall: 90, surfaceWater: true });
    const manso = faunaPlan(s, 30, 10, 0).caps, salvaje = faunaPlan(s, 30, 10, 100).caps;
    expect(salvaje.slice(0, NUM_SPECIES_BASE)).toEqual(manso.slice(0, NUM_SPECIES_BASE));
    expect(salvaje[SP_MANOSO]).toBeGreaterThan(manso[SP_MANOSO]);
  });

  it("la tabla CRIATURA y el plan dicen lo mismo (bioma de superficie)", () => {
    const sitios = [...Object.values(CONTRAST_SITES), ...Object.keys(REAL_CELLS).map((n) => realSite(n))];
    for (let b = 0; b < 7; b++) sitios.push(sitio({ biome: b, rainfall: 20, temperature: -5, surfaceWater: true, elevation: 70 }));
    for (const s of sitios) {
      const caps = faunaPlan(s, 30, 10).caps;
      for (let sp = NUM_SPECIES_BASE; sp < NUM_SPECIES; sp++) {
        const c = CRIATURA[sp]!;
        if (caps[sp] > 0 && c.capa === "superficie" && c.biomas.length) expect(c.biomas, `${SPECIES[sp].id} en ${s.biome}`).toContain(s.biome);
        expect(caps[sp]).toBeLessThanOrEqual(SPECIES[sp].cap);
      }
    }
  });

  it("en partidas reales llegan solo las del lugar, sin pasar del tope propio", () => {
    for (const name of ["selva", "tundra", "bosque"] as const) {
      const sim = partida(realSite(name), 5);
      const ff = faunaFantasticaOf(sim)!;
      expect(ff, name).toBeDefined();
      const vistas = new Set<number>();
      const f = stoneAgeOf(sim)!.fauna;
      for (let t = 0; t < 20 * TICKS_PER_DAY; t++) {
        sim.step();
        if (t % 300 !== 0) continue;
        let n = 0;
        for (let k = 0; k < f.cap; k++) {
          const sp = f.species[k];
          if (sp === NO_SPECIES || sp < NUM_SPECIES_BASE) continue;
          n++;
          vistas.add(sp);
          expect(ff.plan.caps[sp] > 0 || sp === SP_BRAMADOR || sp === SP_ALBADON, `${SPECIES[sp].id} en ${name}`).toBe(true);
          if (!SPECIES[sp].cave) expect(sim.map.zOf(f.pos[k])).toBe(0);
          else expect(sim.map.zOf(f.pos[k])).toBeGreaterThanOrEqual(SPECIES[sp].minZ);
        }
        expect(n).toBeLessThanOrEqual(RANURAS_MAX);
      }
      expect(vistas.size, name).toBeGreaterThan(0);
      // La política de caza llega a todas las especies (alargada al instalar, después de liveRestore).
      expect(stoneAgeOf(sim)!.policy.length).toBe(NUM_SPECIES);
    }
  }, 120_000);

  it("sin mundo, la montaña de siempre no cambia: sin bloque ni flujo ni política alargada", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 5, colonists: 4 });
    registerSystems(sim);
    for (let t = 0; t < 300; t++) sim.step();
    expect(sim.saveHooks.has(CRIATURAS_BLOB)).toBe(false);
    expect(sim.rngs.has("criaturas")).toBe(false);
    expect(stoneAgeOf(sim)!.policy.length).toBe(NUM_SPECIES_BASE);
  });
});

describe("fauna fantástica (C1): nunca sin aviso", () => {
  it("los días mínimos de aviso no bajan en ninguna dificultad", () => {
    for (const d of DIFICULTADES)
      for (let sp = NUM_SPECIES_BASE; sp < NUM_SPECIES; sp++) {
        const c = CRIATURA[sp]!;
        if (!c.hiere) continue;
        expect(diasAviso(sp, d), SPECIES[sp].id).toBeGreaterThanOrEqual(FAUNA_AVISO_MIN_DIAS);
        for (const s of c.senales) expect(diasAviso(sp, d)).toBeGreaterThanOrEqual(s.dias);
      }
    expect(diasAviso(SP_TAMBORILERO, { escaleraPct: 10 })).toBe(5); // el piso manda
    expect(diasAviso(SP_TAMBORILERO, { escaleraPct: 150 })).toBe(8); // calmo los alarga
    expect(listo(-1, 1e9, SP_ESCARCHON, { escaleraPct: 100 })).toBe(false); // sin señal, nunca
  });

  /** Una fiera puesta a mano junto a un colono, en la superficie abierta de un lugar con mundo. */
  function fieraJunto(sp: number, aviso: (t: number) => number) {
    const sim = partida(realSite("tundra"), 3, 4, 1);
    const m = sim.map;
    const ff = faunaFantasticaOf(sim)!;
    const s = stoneAgeOf(sim)!;
    sim.tick = 50 * TICKS_PER_DAY; // invierno (el escarchón) y pasó FAUNA_DANGER_FROM_DAY
    const a = 0;
    const p = sim.agents.pos[a];
    const x = p % m.w, y = Math.floor(p / m.w) % m.h;
    if (sp === SP_BOCALODO) {
      // Una charca al lado del colono, y el mismo punto usado muchas veces.
      for (const dx of [2, 3]) m.setTile(m.idx(x + dx, y, 0), Tile.Water);
      ff.boca[1] = 100;
    }
    s.hearthFuel.fill(0);
    const k = s.fauna.add(sp, m.idx(x + 1, y, 0), 0);
    ff.aviso[k] = aviso(sim.tick);
    // Cuenta las heridas de esta criatura (las de la fauna de antes no cuentan).
    const hurt: number[] = [];
    const h = ff as unknown as { herir: (a: number, g: boolean, sp: number, c: string) => void };
    const orig = h.herir.bind(ff);
    h.herir = (a2, g, sp2, c) => {
      if (sp2 === sp) hurt.push(sim.tick);
      orig(a2, g, sp2, c);
    };
    heridasDe.set(sim, hurt);
    return { sim, ff, s, k, a };
  }
  const heridasDe = new WeakMap<Sim, number[]>();
  const heridas = (sim: Sim) => heridasDe.get(sim)?.length ?? 0;

  for (const sp of [SP_ESCARCHON, SP_BOCALODO]) {
    it(`${SPECIES[sp].id}: sin su señal no ataca; con el aviso cumplido, sí`, () => {
      const sin = fieraJunto(sp, () => -1);
      const t0 = sin.sim.tick;
      const f = stoneAgeOf(sin.sim)!.fauna;
      for (let t = 0; t < 2 * TICKS_PER_DAY; t++) {
        if (f.alive(sin.k)) f.pos[sin.k] = sin.sim.agents.pos[0] + 1; // pegada al colono todo el tiempo
        sin.sim.step();
      }
      expect(heridas(sin.sim)).toBe(0);
      expect(sin.sim.tick - t0).toBe(2 * TICKS_PER_DAY);
      // Recién avisado (menos de un día): todavía no.
      const recien = fieraJunto(sp, (t) => t);
      const g = stoneAgeOf(recien.sim)!.fauna;
      for (let t = 0; t < TICKS_PER_DAY / 2; t++) {
        if (g.alive(recien.k)) g.pos[recien.k] = recien.sim.agents.pos[0] + 1;
        recien.sim.step();
      }
      expect(heridas(recien.sim)).toBe(0);
    }, 60_000);
  }

  it("con el aviso cumplido, la fiera puede atacar (la herida pasa por injure y nombra la causa)", () => {
    const { sim, ff, k, a } = fieraJunto(SP_ESCARCHON, (t) => t - 3 * TICKS_PER_DAY);
    const f = stoneAgeOf(sim)!.fauna;
    let hubo = false;
    for (let t = 0; t < 2 * TICKS_PER_DAY && !hubo; t++) {
      // La mantenemos junto al colono para no depender del camino.
      if (f.alive(k)) f.pos[k] = sim.agents.pos[a] + 1;
      sim.step();
      hubo = heridas(sim) > 0;
    }
    expect(hubo).toBe(true);
    const inj = sim.cronica?.facts({ kinds: [HechoTipo.Ataque] }) ?? [];
    expect(inj.length).toBeGreaterThan(0);
    expect(ff.porque(SP_ESCARCHON)).toMatch(/fuego/);
  }, 60_000);

  it("los tamborileros no abren paso antes de sus 5 días de tamborileo", () => {
    const sim = partida(realSite("bosque"), 4, 6, 1);
    const ff = faunaFantasticaOf(sim)!;
    const m = sim.map;
    const z = 4;
    // Una galería de la colonia y, a 4 casillas, roca blanda con un nido que cava hacia una hoguera.
    const y = 30;
    for (let x = 10; x <= 40; x++) for (let yy = y - 2; yy <= y + 2; yy++) m.setTile(m.idx(x, yy, z), Tile.Rock), m.setMat(m.idx(x, yy, z), 1);
    for (let x = 10; x <= 20; x++) m.setTile(m.idx(x, y, z), Tile.Open);
    const s = stoneAgeOf(sim)!;
    s.hearthPos.push(m.idx(12, y, z));
    s.hearthFuel.push(1e9);
    m.setTile(m.idx(12, y, z), Tile.Hearth);
    const nido = m.idx(26, y, z);
    m.setTile(nido, Tile.Open);
    ff.nidos.push([nido, 0, nido, -1, 0, 0]);
    sim.agents.pos[0] = m.idx(14, y, z);
    let primer = -1, abre = -1;
    for (let d = 0; d < 12; d++) {
      for (let t = 0; t < TICKS_PER_DAY; t++) {
        sim.agents.pos[0] = m.idx(14, y, z);
        sim.step();
      }
      if (primer < 0 && ff.nidos[0][3] >= 0) primer = ff.nidos[0][3];
      if (abre < 0 && sim.cards.some((c) => c.source === "criatura:tamborilero:paso")) abre = sim.tick;
    }
    expect(primer).toBeGreaterThanOrEqual(0);
    expect(abre).toBeGreaterThan(0);
    expect(abre - primer).toBeGreaterThanOrEqual(5 * TICKS_PER_DAY);
  }, 60_000);
});

describe("fauna fantástica (C1): guardar y seguir, determinismo, guardado y costo", () => {
  /** Una partida con mundo (bosque de caliza húmeda) con el paso, un nido cavando, velos y una fiera. */
  const caso = () => ({
    ...strategyCase(9, 2 * TICKS_PER_DAY + 700, [26 * TICKS_PER_DAY + 400], 20),
    sim: { w: 64, h: 64, d: 6, seed: 9, colonists: 8, site: realSite("bosque") },
    setup: (sim: Sim) => {
      const ff = faunaFantasticaOf(sim)!;
      const m = sim.map;
      const s = stoneAgeOf(sim)!;
      sim.tick = 25 * TICKS_PER_DAY;
      // El paso de los bramadores, mañana (la carta hoy).
      ff.paso = [dateOf(sim.tick).year, 26, 1, 20, 0, -1, 0];
      // Un nido en la capa media y velos con velatrices en la alta.
      const z = 4;
      for (let x = 20; x < 40; x++) if (m.tiles[m.idx(x, 20, z)] !== Tile.Water) m.setTile(m.idx(x, 20, z), Tile.Rock), m.setMat(m.idx(x, 20, z), 1);
      const nido = m.idx(30, 20, z);
      m.setTile(nido, Tile.Open);
      ff.nidos.push([nido, 1, nido, sim.tick - 6 * TICKS_PER_DAY, 0, 0]);
      for (let x = 30; x < 36; x++) m.setTile(m.idx(x, 10, 1), Tile.Open);
      ff.velos.push(m.idx(32, 10, 1), 0, sim.tick);
      const kv = s.fauna.add(SP_VELATRIZ, m.idx(33, 10, 1), 0);
      ff.aviso[kv] = sim.tick;
      const ke = s.fauna.add(SP_ESCARCHON, m.idx(5, 5, 0), 0);
      ff.aviso[ke] = sim.tick - 2 * TICKS_PER_DAY;
    },
  });

  it("guardar a mitad y seguir es igual a no guardar (paso, nido, velos y una fiera)", () => {
    const r = checkSaveResume(caso());
    expect(r.diverged).toBeNull();
    const ff = faunaFantasticaOf(r.reference)!;
    expect(ff.paso[2]).toBeGreaterThanOrEqual(3); // el paso empezó
    const bytes = new Uint8Array(r.reference.saveHooks.get(CRIATURAS_BLOB)!()).length;
    console.log(`[criaturas] bloque "criaturas": ${bytes} bytes`);
    expect(bytes).toBeLessThan(2048);
  }, 180_000);

  it("misma semilla, misma partida (con criaturas)", () => {
    const h: number[] = [];
    for (let r = 0; r < 2; r++) {
      const sim = partida(realSite("selva"), 21);
      for (let t = 0; t < 6 * TICKS_PER_DAY; t++) sim.step();
      h.push(stateHash(sim));
    }
    expect(h[0]).toBe(h[1]);
  }, 60_000);

  it("una partida con mundo guardada con la política de antes (8) carga, la alarga y sigue igual", () => {
    const sim = partida(realSite("tundra"), 2, 4);
    for (let t = 0; t < 2 * TICKS_PER_DAY; t++) sim.step();
    const s = stoneAgeOf(sim)!;
    s.policy = s.policy.slice(0, NUM_SPECIES_BASE); // como la guardaba C0
    const b = loadSim(saveSim(sim));
    registerSystems(b);
    expect(stoneAgeOf(b)!.policy.length).toBe(NUM_SPECIES);
    const c = loadSim(saveSim(b));
    registerSystems(c);
    expect(stateHash(c)).toBe(stateHash(b));
    for (let t = 0; t < 600; t++) {
      b.step();
      c.step();
    }
    expect(stateHash(c)).toBe(stateHash(b));
  }, 60_000);

  it("los rastros tienen tope fijo y se borran por edad", () => {
    const r = new Rastros();
    for (let i = 0; i < RASTROS_MAX + 20; i++) r.poner(i, "huellas", SP_ZAHORILLO, i);
    expect(r.n).toBe(RASTROS_MAX);
    expect(r.en(0, 1000, 1000, 100).length).toBe(RASTROS_MAX * RASTRO_STRIDE);
    r.limpiar(10 * TICKS_PER_DAY);
    expect(r.n).toBe(0);
  });

  it("costo: fauna fantástica llena con 500 colonos", () => {
    const sim = new Sim({ w: 128, h: 128, d: 10, seed: 7, colonists: 0, site: realSite("bosque") });
    const m = sim.map;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, 0)] = Tile.Open;
    for (let k = 0; k < 500; k++) sim.spawn(m.idx(39 + (k % 25) * 2, 44 + Math.floor(k / 25) * 2, 0));
    registerSystems(sim, { events: false });
    const ff = faunaFantasticaOf(sim)!;
    const s = stoneAgeOf(sim)!;
    sim.tick = 30 * TICKS_PER_DAY;
    const especies = [SP_MANOSO, SP_ESCARCHON, SP_BRAMADOR, SP_ALBADON];
    const llenar = () => {
      for (let n = 0; n < RANURAS_MAX; n++) {
        let cuantas = 0;
        for (let k = 0; k < s.fauna.cap; k++) if (s.fauna.species[k] >= NUM_SPECIES_BASE && s.fauna.species[k] !== NO_SPECIES) cuantas++;
        if (cuantas >= RANURAS_MAX) break;
        // Las fieras con su señal recién dada (acechan pero no atacan todavía: se mide el movimiento, no las cartas).
        const k = s.fauna.add(especies[n % especies.length], m.idx((n * 37) % 128, (n * 53) % 128, 0), 0);
        if (k >= 0) ff.aviso[k] = sim.tick;
      }
      for (let v = ff.velos.length / 3; v < 10; v++) ff.velos.push(m.idx(5 + v, 100, 0), 0, sim.tick);
    };
    llenar();
    let own = 0;
    const por: Record<string, number> = {};
    for (const name of ["run", "dia", "usoCharca"] as const) {
      const f = ff[name].bind(ff);
      ff[name] = () => {
        const t = performance.now();
        f();
        const d = performance.now() - t;
        own += d;
        por[name] = (por[name] ?? 0) + d;
      };
    }
    const N = 3600;
    for (let k = 0; k < N; k++) {
      if (k % 100 === 0) llenar();
      sim.step();
    }
    const per = own / N;
    console.log(`[perf criaturas] 500 N0, ${RANURAS_MAX} criaturas, 10 velos: ${per.toFixed(4)} ms/tick (${Object.entries(por).map(([k, v]) => `${k} ${(v / N).toFixed(4)}`).join(", ")})`);
    // Una décima del presupuesto de la fauna, la caza y el fuego de antes (stoneage.perf: 0,5 ms/tick).
    expect(per).toBeLessThan(perfLimit(0.05));
  }, 120_000);
});
