/**
 * Autonomía, tramo 1: "Destrabar" (docs/diseno.md, "Enanos que trabajan solos (autonomía)", tramos de desarrollo; cimiento
 * 13 (h); decisiones "Destrabar…" del 2026-12-25). Lo que se comprueba:
 *  - cada marca sabe de quién es (jugador o sistema), se guarda, y una partida de antes trata todas como del jugador;
 *  - una marca tuya que nadie alcanza no frena a la colonia: con ella abren igual de 6 a 9 salas (bajadas incluidas) en
 *    30 días, y a los 2 días se quita con su causa en la barra;
 *  - tus marcas alcanzables frenan solo si ocupan todas las manos;
 *  - la comida no traba la cava (el freno queda por debajo de lo que la recolección busca tener en cada estación);
 *  - la ficha dice "Rezando", "Charlando con…" o "Tallando una figurita" en el rato libre, sin cambiar la partida;
 *  - guardar y seguir es igual a no guardar.
 * Partidas cortas y deterministas (30 días como mucho, unos segundos).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Mark, Tile, TILE_INFO, MARCAS_BLOB } from "./map";
import { registerSystems, currentTaskLabel } from "./systems";
import { cavaOf, cavaFoodDays } from "./systems/cava";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "./calendar";
import { CAVA_FOOD_MARGIN, TUYA_SIN_LLEGAR_TICKS, HUNT_FOOD_DAYS, FORAGE_TARGET_BY_SEASON } from "./systems/tuning";
import { forageTargetDays } from "./systems/forage";
import { climateOf } from "./systems/clima";
import { generateWorld, suggestSites, siteAt } from "./world";

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};
const HECHA = 2;

/** Una partida nueva como la del teléfono: un lugar sugerido del mundo, 128 × 128 × 10 y 7 fundadores, sin órdenes. */
function partidaNueva(seed: number): Sim {
  const w = generateWorld(seed);
  const sg = suggestSites(w)[0];
  const sim = new Sim({ w: 128, h: 128, d: 10, colonists: 7, seed, site: siteAt(w, sg.x, sg.y) });
  registerSystems(sim, {});
  return sim;
}

/** Una casilla de roca honda (penúltimo nivel) rodeada de roca: nadie la alcanza en un mes. */
function imposible(sim: Sim): number {
  const m = sim.map;
  const z = m.d - 2;
  for (let r = 0; r < 40; r++)
    for (let y = 64 - r; y <= 64 + r; y++)
      for (let x = 64 - r; x <= 64 + r; x++) {
        const i = m.idx(x, y, z);
        if (!TILE_INFO[m.tiles[i]].solid || TILE_INFO[m.tiles[i]].digTime <= 0) continue;
        if ([i - 1, i + 1, i - m.w, i + m.w].every((j) => TILE_INFO[m.tiles[j]].solid)) return i;
      }
  throw new Error("sin roca honda");
}

function marcar(sim: Sim, i: number, mark = Mark.Dig): void {
  const m = sim.map;
  sim.apply({ type: "designate", x0: m.xOf(i), y0: m.yOf(i), x1: m.xOf(i), y1: m.yOf(i), z: m.zOf(i), mark });
}

/** Salas que la colonia abrió sola (bajadas incluidas, como se midió en el diseño). */
const abiertas = (sim: Sim) => cavaOf(sim)!.salas.filter((s) => s.estado === HECHA).length;

describe("autonomía, tramo 1: destrabar", () => {
  it("cada marca sabe de quién es: la tuya es tuya, la de la colonia no; se guarda; una partida de antes, todas tuyas", () => {
    const sim = partidaNueva(2026);
    const i = imposible(sim);
    marcar(sim, i);
    expect(sim.map.marcaDelJugador(i)).toBe(true);
    const cv = cavaOf(sim)!;
    const puestas = () => [...cv.marcadas].filter((c) => sim.map.marks[c] !== Mark.None);
    for (let t = 0; t < 10 * TICKS_PER_DAY && !puestas().length; t += 50) run(sim, 50);
    const suyas = puestas();
    expect(suyas.length).toBeGreaterThan(0);
    for (const c of suyas) expect(sim.map.marcaDelJugador(c)).toBe(false);
    // Se guarda.
    const b = loadSim(saveSim(sim));
    for (const c of suyas) expect(b.map.marcaDelJugador(c)).toBe(false);
    // Una partida guardada antes de esto (sin el bloque "marcas"): todas las marcas cuentan como del jugador, como antes.
    sim.saveHooks.delete(MARCAS_BLOB);
    const vieja = loadSim(saveSim(sim));
    for (const c of suyas) expect(vieja.map.marcaDelJugador(c)).toBe(true);
    // Lo que pone un sistema encima de una marca tuya igual no te la quita; lo que tú marcas sobre la suya, es tuyo.
    const c0 = suyas[0];
    marcar(sim, c0, sim.map.marks[c0] as Mark);
    expect(sim.map.marcaDelJugador(c0)).toBe(true);
  });

  it("con una marca tuya que nadie alcanza abren igual de 6 a 9 salas en 30 días; a los 2 días se quita con su causa", () => {
    for (const seed of [2026, 7, 3]) {
      const sim = partidaNueva(seed);
      const i = imposible(sim);
      marcar(sim, i);
      run(sim, TUYA_SIN_LLEGAR_TICKS - 200);
      expect(sim.map.marks[i], `semilla ${seed}: todavía no`).toBe(Mark.Dig);
      run(sim, 400);
      expect(sim.map.marks[i], `semilla ${seed}: quitada a los 2 días`).toBe(Mark.None);
      const z = sim.map.zOf(i);
      expect(sim.log.some((l) => l.includes(`Se quitó lo que marcaste para cavar en el nivel −${z}`) && l.includes("nadie pudo llegar"))).toBe(true);
      run(sim, 30 * TICKS_PER_DAY - TUYA_SIN_LLEGAR_TICKS - 200);
      const n = abiertas(sim);
      expect(n, `semilla ${seed}`).toBeGreaterThanOrEqual(6);
      expect(n, `semilla ${seed}`).toBeLessThanOrEqual(9);
    }
  }, 120_000);

  it("una marca imposible no los congela ni antes de quitarse: en esos 2 días siguen poniendo sus marcas", () => {
    // Antes (la marca ponía "tuyas" en Cava.frenada) no ponían ninguna marca suya nueva mientras la tuya siguiera.
    const sim = partidaNueva(7);
    const cv = cavaOf(sim)!;
    for (let t = 0; t < 10 * TICKS_PER_DAY && !cv.marcadas.size; t += 50) run(sim, 50);
    expect(cv.marcadas.size).toBeGreaterThan(0);
    const i = imposible(sim);
    marcar(sim, i);
    run(sim, 101); // la cuenta de lo tuyo (cada 100 ticks) ya la vio
    const antes = new Set(cv.marcadas);
    let nuevas = 0;
    for (let t = 0; t < TUYA_SIN_LLEGAR_TICKS - 400; t += 50) {
      run(sim, 50);
      for (const c of cv.marcadas) if (!antes.has(c)) nuevas++;
    }
    expect(sim.map.marks[i]).toBe(Mark.Dig);
    expect(cv.tuyas).toBe(0);
    expect(cv.sinLlegar.size).toBe(1);
    expect(nuevas).toBeGreaterThan(0);
  }, 60_000);

  it("tus marcas alcanzables frenan solo con las manos que piden", () => {
    const sim = partidaNueva(2026);
    run(sim, 2 * TICKS_PER_DAY);
    const cv = cavaOf(sim)!;
    // Una escalera tuya en la superficie, junto a los colonos: pide una mano y quedan muchas libres.
    const m = sim.map;
    let pos = -1;
    for (let r = 4; r < 30 && pos < 0; r++)
      for (let x = 64 - r; x <= 64 + r && pos < 0; x++) {
        const i = m.idx(x, 64 + r, 0);
        if (m.tiles[i] === Tile.Open && m.marks[i] === Mark.None && TILE_INFO[m.tiles[i + m.w * m.h]].solid) pos = i;
      }
    expect(pos).toBeGreaterThanOrEqual(0);
    marcar(sim, pos, Mark.Stair);
    run(sim, 101);
    expect(cv.tuyas).toBeGreaterThan(0);
    expect((cv as unknown as { frenada(): string | null }).frenada()).not.toBe("tuyas");
  }, 60_000);

  it("la comida no traba la cava: el freno queda por debajo de lo que la recolección busca en cada estación", () => {
    // La tabla: en primavera e invierno la recolección para antes de los 3 días de siempre.
    expect(Math.min(...FORAGE_TARGET_BY_SEASON)).toBeLessThan(HUNT_FOOD_DAYS);
    const sim = partidaNueva(2026);
    for (let season = 0; season < 4; season++) {
      sim.tick = season * TICKS_PER_SEASON + 10;
      const freno = cavaFoodDays(sim);
      const meta = forageTargetDays(season, climateOf(sim));
      expect(freno, `estación ${season}`).toBeLessThanOrEqual(meta - CAVA_FOOD_MARGIN);
      // Donde la recolección busca más de 3 días (verano, otoño), el freno sigue como antes.
      if (meta - CAVA_FOOD_MARGIN >= HUNT_FOOD_DAYS) expect(freno).toBe(HUNT_FOOD_DAYS);
      else expect(freno).toBeGreaterThan(0.5);
    }
  });

  it("la ficha dice Rezando, Charlando o Tallando en el rato libre, y mirarla no cambia la partida", () => {
    const a = partidaNueva(2026);
    const b = partidaNueva(2026);
    const vistas = new Set<string>();
    for (let t = 0; t < 10 * TICKS_PER_DAY; t++) {
      a.step();
      b.step();
      if (t % 10 === 0) for (let k = 0; k < a.agents.count; k++) vistas.add(currentTaskLabel(a, k).split(" con ")[0]);
    }
    expect(vistas.has("Charlando")).toBe(true);
    expect(vistas.has("Rezando") || vistas.has("Tallando una figurita")).toBe(true);
    expect(stateHash(a)).toBe(stateHash(b));
  }, 60_000);

  it("guardar y seguir es igual a no guardar (con una marca imposible que se quita después de guardar)", () => {
    const a = partidaNueva(3);
    marcar(a, imposible(a));
    run(a, TICKS_PER_DAY + 650);
    const b = loadSim(saveSim(a));
    registerSystems(b, {});
    expect(stateHash(b)).toBe(stateHash(a));
    run(a, 2 * TICKS_PER_DAY);
    run(b, 2 * TICKS_PER_DAY);
    expect(cavaOf(a)!.sinLlegar.size).toBe(0);
    expect(new Uint8Array(cavaOf(b)!.serialize())).toEqual(new Uint8Array(cavaOf(a)!.serialize()));
    expect(stateHash(b)).toBe(stateHash(a));
  }, 60_000);
});
