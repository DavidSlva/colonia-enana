/**
 * Autonomía, tramo 3: "Comer y sacar piedra solos" (docs/diseno.md, "Enanos que trabajan solos (autonomía)"; decisión
 * "Autonomía, tramo 3 …" del 2026-12-25 en docs/decisiones.md; cimientos 13 (h) y 20). Lo que se comprueba:
 *  - en "Lo básico solos" (las Sims de las pruebas) el módulo no cambia nada: mismo `stateHash` con y sin él;
 *  - una partida nueva ("Hacen mucho", sin órdenes) tiene sala del huerto y cantera en los primeros días, con su causa,
 *    siembra el suelo de la sala, nunca más casillas de las que la semilla siembra, y cuenta la cantera en su bloque;
 *  - un solo evaluador del sitio del huerto: con ❄ 3 dice "debajo de la roca que hiela", la tarjeta y la estrategia
 *    de las pruebas leen lo mismo, y la colonia termina con su sala del huerto ahí;
 *  - guardar y seguir es igual a no guardar; una partida sin el bloque "autonomia" carga y empieza la cuenta de cero.
 * Partidas cortas y deterministas (20 días como mucho).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { registerSystems } from "./systems";
import { cavaOf } from "./systems/cava";
import { huertosOf } from "./systems/huertos";
import { obrasOf } from "./systems/obras";
import { partidaNueva, autonomiaOf, AUTONOMIA_BLOB, COMIDA_DIAS } from "./systems/autonomia";
import { nivelSinHelada, pctHuerto, hielaEn } from "./systems/sitio-huerto";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { TICKS_PER_DAY } from "./calendar";
import { newWorldChoice, siteAt } from "./world";
import { historiaDe, conRuinas } from "./historia";
import { REAL_SITE, newStrategy, strategyDay } from "./testing/estrategia";
import { COLD_MAX_Z } from "./systems/tuning";
import { Autonomia } from "../content/obras";
import { SalaTipo } from "../content/cava";

const HECHA = 2;
const dias = (sim: Sim, n: number) => {
  for (let i = 0; i < n * TICKS_PER_DAY; i++) sim.step();
};

/** La partida de la prueba del año (autonomia-comida.slow.test.ts): el lugar sugerido del mundo, 7 fundadores. */
function partida(seed: number, nueva = true, opts: Parameters<typeof registerSystems>[1] = {}): Sim {
  const ch = newWorldChoice(seed);
  const sg = ch.suggestions[seed % ch.suggestions.length];
  const sim = new Sim({ ...REAL_SITE, seed, site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)) });
  registerSystems(sim, opts);
  if (nueva) partidaNueva(sim);
  return sim;
}

const huertosEn = (sim: Sim, t: SalaTipo) => cavaOf(sim)!.salas.filter((s) => s.t === t);

describe("autonomía, tramo 3: comer y sacar piedra solos", () => {
  it("en «Lo básico solos» no cambia nada: el mismo stateHash con y sin el módulo", () => {
    const a = partida(3, false);
    const b = partida(3, false, { autonomia: false });
    expect(obrasOf(a)!.autonomia).toBe(Autonomia.Basico);
    dias(a, 8);
    dias(b, 8);
    expect(stateHash(a)).toBe(stateHash(b));
    expect(huertosEn(a, SalaTipo.Huerto).length + huertosEn(a, SalaTipo.Cantera).length).toBe(0);
    expect(a.saveHooks.has(AUTONOMIA_BLOB)).toBe(false);
  }, 60_000);

  it("partida nueva sin órdenes: sala del huerto y cantera en los primeros días, con su causa; siembran su suelo", () => {
    const sim = partida(3);
    expect(obrasOf(sim)!.autonomia).toBe(Autonomia.Mucho);
    const au = autonomiaOf(sim)!;
    expect(au.metaDias()).toBe(COMIDA_DIAS.clasico);
    let maxSiembra = 0;
    const barra = new Set<string>();
    for (let d = 0; d < 12; d++) {
      for (let i = 0; i < TICKS_PER_DAY; i++) {
        sim.step();
        for (const l of sim.log) barra.add(l);
      }
      // Nunca más casillas de huerto de las que la semilla guardada puede sembrar (la semilla no se toca).
      maxSiembra = Math.max(maxSiembra, -au.semillaCasillas());
    }
    expect(maxSiembra).toBeLessThanOrEqual(0);
    const huerto = huertosEn(sim, SalaTipo.Huerto).filter((s) => s.estado === HECHA);
    const cantera = huertosEn(sim, SalaTipo.Cantera);
    expect(huerto.length).toBeGreaterThan(0);
    expect(cantera.length).toBeGreaterThan(0);
    // La causa en la barra, como toda sala de la cava.
    const dijo = (re: RegExp) => [...barra].some((l) => re.test(l));
    expect(dijo(/^Vamos a abrir la sala del huerto aquí: /)).toBe(true);
    expect(dijo(/^Vamos a abrir la cantera aquí: .*🪨/)).toBe(true);
    expect(dijo(/^Plantan .* de huerto /)).toBe(true);
    // El suelo de la sala del huerto (sin la puerta) quedó sembrado en parte.
    const m = sim.map;
    let farm = 0;
    for (const s of huerto) for (const c of s.celdas.slice(1)) if (m.tiles[c] === Tile.Farm) farm++;
    expect(farm).toBeGreaterThan(0);
    // La cantera se cuenta (el tope por adulto) y entonces nace el bloque.
    expect(au.cantera).toBeGreaterThan(0);
    expect(sim.saveHooks.has(AUTONOMIA_BLOB)).toBe(true);
  }, 60_000);

  // Lo que se arregló el 2026-12-25 ("Comida temprana", docs/decisiones.md): en las semillas 5 y 14 de la medida del
  // año (secas, el agua solo bajo tierra) la sed y el hambre frenaban la cava desde el día 2; la primera bajada quedaba
  // a medias, su dormitorio sin picar le guardaba el sitio a la sala del huerto (el tope de 24 juntas) y la colonia
  // moría el día 22 sin haberla abierto. Con hambre la cava sigue con la sala del huerto y su bajada (diseño aprobado).
  for (const seed of [5, 14])
    it(`semilla ${seed}: con hambre y sed, la bajada se termina y la sala del huerto se abre en los primeros días`, () => {
      const sim = partida(seed);
      dias(sim, 5);
      const cv = cavaOf(sim)!;
      expect(cv.salas.some((s) => s.t === SalaTipo.Escalera && s.estado === HECHA)).toBe(true);
      expect(huertosEn(sim, SalaTipo.Huerto).length).toBeGreaterThan(0);
    }, 60_000);

  it("un solo evaluador: con ❄ 3, debajo de la roca que hiela; la tarjeta y la estrategia leen lo mismo", () => {
    const sim = partida(16); // Escarchales de la Larga Noche: la roca somera hiela
    const z = nivelSinHelada(sim);
    expect(z).toBe(COLD_MAX_Z + 1);
    // En invierno la roca somera hiela y crece a la mitad; debajo, entero (con la misma agua).
    const m = sim.map;
    const x = m.w >> 1,
      y = m.h >> 1;
    const somera = m.idx(x, y, COLD_MAX_Z),
      honda = m.idx(x, y, z);
    expect(hielaEn(sim, COLD_MAX_Z, 3)).toBe(true);
    expect(hielaEn(sim, z, 3)).toBe(false);
    expect(pctHuerto(sim, somera, 3, false)).toBeLessThan(pctHuerto(sim, honda, 3, false));
    // La tarjeta del suelo libre (Huertos.expectTile) dice lo mismo.
    const h = huertosOf(sim)!;
    expect(h.expectTile(somera, 3).perDay).toBeLessThan(h.expectTile(honda, 3).perDay);
    // La estrategia adaptada de las pruebas (mapa-local) planta en ese mismo nivel.
    const s = newStrategy(true);
    strategyDay(sim, s);
    expect(s.deep).toBe(z);
    // Y la colonia, sola, termina con su sala del huerto ahí.
    dias(sim, 15);
    expect(huertosEn(sim, SalaTipo.Huerto).some((s) => s.z >= z)).toBe(true);
  }, 60_000);

  it("en un lugar sin helada el evaluador dice «cualquier nivel» y la estrategia no baja", () => {
    const sim = partida(3, false);
    expect(nivelSinHelada(sim)).toBe(0);
    const s = newStrategy(true);
    strategyDay(sim, s);
    expect(s.deep).toBe(0);
  }, 60_000);

  it("guardar y seguir es igual a no guardar; sin el bloque «autonomia» carga y cuenta de cero", () => {
    const a = partida(3);
    dias(a, 9);
    for (let i = 0; i < 333; i++) a.step();
    expect(a.saveHooks.has(AUTONOMIA_BLOB)).toBe(true);
    const b = loadSim(saveSim(a));
    registerSystems(b, {});
    expect(obrasOf(b)!.autonomia).toBe(Autonomia.Mucho);
    expect(autonomiaOf(b)!.cantera).toBe(autonomiaOf(a)!.cantera);
    expect(stateHash(b)).toBe(stateHash(a));
    dias(a, 3);
    dias(b, 3);
    expect(stateHash(b)).toBe(stateHash(a));
    // Las salas del huerto y la cantera vuelven con la partida (el bloque "cava" las guarda como las demás).
    expect(huertosEn(b, SalaTipo.Huerto).length).toBe(huertosEn(a, SalaTipo.Huerto).length);
    expect(huertosEn(b, SalaTipo.Cantera).length).toBe(huertosEn(a, SalaTipo.Cantera).length);
    // Una partida guardada sin el bloque nuevo: carga y la cuenta empieza de cero.
    a.saveHooks.delete(AUTONOMIA_BLOB);
    const c = loadSim(saveSim(a));
    registerSystems(c, {});
    expect(autonomiaOf(c)!.cantera).toBe(0);
    dias(c, 1);
  }, 90_000);
});
