/**
 * Zona de cantera (zonas/cantera.ts; decisión "Zona de cantera" del 2026-12-25 en docs/decisiones.md). Lo que se
 * comprueba, con partidas cortas y deterministas (la partida nueva de la semilla 3, "Hacen mucho", sin órdenes):
 *  - sin zona de cantera la partida es la de hoy: el mismo stateHash con y sin el módulo, y sin su bloque;
 *  - con una zona de cantera lejos de la base, toda cantera que abren solos va dentro de la zona (ninguna junto a la
 *    escalera), la piedra picada ahí se lleva a mano (JOB_ACARREO) y recién al dejarla entra al almacén;
 *  - una zona sin roca avisa con su causa (barra, tarjeta de la zona y nota de Materiales) y vale la regla de hoy;
 *  - guardar y seguir es igual a no guardar, también con piedra en las manos.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { registerSystems } from "../systems";
import { cavaOf } from "../systems/cava";
import { planoOf } from "../systems/plano";
import { partidaNueva, autonomiaOf } from "../systems/autonomia";
import { JOB_ACARREO } from "../systems/worktypes";
import { zonasOf } from "./index";
import { canteraZonaOf, CANTERA_BLOB } from "./cantera";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY } from "../calendar";
import { newWorldChoice, siteAt } from "../world";
import { historiaDe, conRuinas } from "../historia";
import { REAL_SITE } from "../testing/estrategia";
import { SalaTipo, SalaRegla } from "../../content/cava";
import { CANTERA_ZONA } from "../../content/zonas";
import type { Rect } from "./api";

function partida(seed = 3, opts: Parameters<typeof registerSystems>[1] = {}): Sim {
  const ch = newWorldChoice(seed);
  const sg = ch.suggestions[seed % ch.suggestions.length];
  const sim = new Sim({
    ...REAL_SITE,
    seed,
    site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)),
  });
  registerSystems(sim, opts);
  partidaNueva(sim);
  return sim;
}

const dias = (sim: Sim, n: number, cada?: () => void) => {
  for (let i = 0; i < n * TICKS_PER_DAY; i++) {
    sim.step();
    cada?.();
  }
};

/** El cuadro de 9 × 9 de la superficie con más roca, entre 10 y 24 casillas del núcleo (lejos de la base). */
function cuadroConRoca(sim: Sim): Rect {
  const m = sim.map;
  const nuc = planoOf(sim)!.nucleo >= 0 ? planoOf(sim)!.nucleo : sim.map.idx(sim.map.w >> 1, sim.map.h >> 1, 0);
  const nx = m.xOf(nuc),
    ny = m.yOf(nuc);
  let best: Rect | null = null,
    bn = -1;
  for (let y0 = ny - 32; y0 <= ny + 24; y0++)
    for (let x0 = nx - 32; x0 <= nx + 24; x0++) {
      const cx = x0 + 4,
        cy = y0 + 4;
      const d = Math.max(Math.abs(cx - nx), Math.abs(cy - ny));
      if (d < 14 || d > 24 || x0 < 1 || y0 < 1 || x0 + 8 >= m.w - 1 || y0 + 8 >= m.h - 1) continue;
      let n = 0;
      for (let y = y0; y <= y0 + 8; y++)
        for (let x = x0; x <= x0 + 8; x++) if (m.tiles[m.idx(x, y, 0)] === Tile.Rock) n++;
      if (n > bn) {
        bn = n;
        best = { x0, y0, x1: x0 + 8, y1: y0 + 8 };
      }
    }
  return best!;
}

/** Un cuadro de 5 × 5 de la superficie sin roca, junto al núcleo. */
function cuadroSinRoca(sim: Sim): Rect {
  const m = sim.map;
  const nuc = planoOf(sim)!.nucleo >= 0 ? planoOf(sim)!.nucleo : sim.map.idx(sim.map.w >> 1, sim.map.h >> 1, 0);
  const nx = m.xOf(nuc),
    ny = m.yOf(nuc);
  for (let r = 6; r < 30; r++)
    for (const [x0, y0] of [
      [nx + r, ny],
      [nx - r - 4, ny],
      [nx, ny + r],
      [nx, ny - r - 4],
    ]) {
      let roca = false;
      for (let y = y0; y <= y0 + 4; y++)
        for (let x = x0; x <= x0 + 4; x++) if (m.tiles[m.idx(x, y, 0)] === Tile.Rock) roca = true;
      if (!roca) return { x0, y0, x1: x0 + 4, y1: y0 + 4 };
    }
  throw new Error("sin cuadro libre");
}

const dentro = (sim: Sim, r: Rect, z: number, i: number) => {
  const m = sim.map;
  return m.zOf(i) === z && m.xOf(i) >= r.x0 && m.xOf(i) <= r.x1 && m.yOf(i) >= r.y0 && m.yOf(i) <= r.y1;
};

const canteras = (sim: Sim) => cavaOf(sim)!.salas.filter((s) => s.t === SalaTipo.Cantera);

describe("zona de cantera", () => {
  it("sin zona de cantera la partida es la de hoy: el mismo stateHash con y sin el módulo", () => {
    const a = partida(3);
    const b = partida(3, { canteraZona: false });
    dias(a, 10);
    dias(b, 10);
    expect(canteras(a).length).toBeGreaterThan(0); // la cantera de siempre, junto a la escalera
    expect(canteras(a).every((s) => s.r1 !== SalaRegla.Zona)).toBe(true);
    expect(a.saveHooks.has(CANTERA_BLOB)).toBe(false);
    expect(stateHash(a)).toBe(stateHash(b));
  }, 120_000);

  it("con zona, la piedra sale solo de la zona y se lleva a la despensa", () => {
    const sim = partida(3);
    const r = cuadroConRoca(sim);
    sim.apply({ type: "zona", act: "poner", k: "cantera", z: 0, rect: r });
    expect(zonasOf(sim)!.canteras().length).toBe(1);
    const cz = canteraZonaOf(sim)!;
    let llevando = 0;
    const barra = new Set<string>();
    dias(sim, 12, () => {
      for (const l of sim.log) barra.add(l);
      if (cz.cargas.some((c) => c.job >= 0)) llevando++;
    });
    const cs = canteras(sim);
    expect(cs.length).toBeGreaterThan(0);
    // Toda cantera que abrieron mientras la zona daba va dentro de la zona; las de la regla de hoy, solo tras un aviso.
    const enZona = cs.filter((s) => s.r1 === SalaRegla.Zona);
    expect(enZona.length).toBeGreaterThan(0);
    for (const s of enZona) for (const c of s.celdas) expect(dentro(sim, r, 0, c)).toBe(true);
    const afuera = cs.filter((s) => s.r1 !== SalaRegla.Zona);
    if (afuera.length)
      expect([...barra].some((l) => Object.values(CANTERA_ZONA.por).some((p) => l.startsWith(p)))).toBe(true);
    // La causa dice que es tu zona; la roca picada en la zona se llevó a mano (alguien llevó piedra, y terminó).
    expect([...barra].some((l) => /^Vamos a abrir la cantera aquí: .*\(en tu zona de cantera\)/.test(l))).toBe(true);
    expect(llevando).toBeGreaterThan(0);
    const picadas = enZona.flatMap((s) => s.celdas).filter((c) => sim.map.tiles[c] === Tile.Open).length;
    expect(picadas).toBeGreaterThan(0);
    expect(sim.saveHooks.has(CANTERA_BLOB)).toBe(true);
    expect(autonomiaOf(sim)!.cantera).toBeGreaterThan(0); // la misma cuenta del tope por adulto
  }, 120_000);

  it("la zona sin roca avisa con su causa y vuelve a la regla de hoy", () => {
    const sim = partida(3);
    const r = cuadroSinRoca(sim);
    sim.apply({ type: "zona", act: "poner", k: "cantera", z: 0, rect: r });
    const barra = new Set<string>();
    dias(sim, 10, () => {
      for (const l of sim.log) barra.add(l);
    });
    const aviso = CANTERA_ZONA.aviso("agotada");
    expect([...barra]).toContain(aviso);
    // La regla de hoy: la cantera junto a la escalera, como sin zona.
    expect(canteras(sim).length).toBeGreaterThan(0);
    expect(canteras(sim).every((s) => s.r1 !== SalaRegla.Zona)).toBe(true);
    // La tarjeta de la zona y la nota de Materiales de "Lo que falta" dicen lo mismo.
    const zv = zonasOf(sim)!
      .vista()
      .zonas.find((z) => z.k === "cantera")!;
    expect(zv.falta).toEqual([aviso]);
    expect(canteraZonaOf(sim)!.avisoTexto()).toBe(aviso);
    const fila = autonomiaOf(sim)!
      .vista()
      .filas.find((f) => f.id === "piedra");
    if (fila && !fila.parada) expect(fila.nota).toBe(aviso);
  }, 120_000);

  it("guardar y seguir es igual a no guardar (también con piedra en las manos)", () => {
    const a = partida(3);
    a.apply({
      type: "zona",
      act: "poner",
      k: "cantera",
      z: 0,
      rect: cuadroConRoca(a),
    });
    const cz = canteraZonaOf(a)!;
    // Hasta que alguien lleve piedra (o el día 14).
    let t = 0;
    while (!cz.cargas.some((c) => c.job >= 0) && t < 14 * TICKS_PER_DAY) {
      a.step();
      t++;
    }
    expect(cz.cargas.some((c) => c.job >= 0)).toBe(true);
    const b = loadSim(saveSim(a));
    registerSystems(b, {});
    expect(canteraZonaOf(b)!.cargas).toEqual(cz.cargas);
    const jb = canteraZonaOf(b)!.cargas.find((c) => c.job >= 0)!.job;
    expect(b.agents.job[canteraZonaOf(b)!.cargas.find((c) => c.job >= 0)!.a]).toBe(jb);
    expect(stateHash(b)).toBe(stateHash(a));
    dias(a, 3);
    dias(b, 3);
    expect(stateHash(b)).toBe(stateHash(a));
    expect(JOB_ACARREO).toBe(150);
  }, 120_000);
});
