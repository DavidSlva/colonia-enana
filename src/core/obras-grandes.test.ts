/**
 * Autonomía, tramo 6: "La obra larga" y el motor de obras (docs/diseno.md, "Enanos que trabajan solos (autonomía)";
 * decisión "Autonomía, tramo 6" del 2026-12-25 en docs/decisiones.md). Lo que se comprueba:
 *  - el contrato del catálogo (src/content/obras-grandes.ts): ids únicos, órdenes y sitios que el motor sabe, nivel,
 *    textos cortos; en este tramo solo la obra larga (Terminar las salas, La Gran Sala, Galería de exploración);
 *  - en "Lo básico solos" el motor no hace nada: mismo `stateHash` con y sin él y sin bloque;
 *  - una partida nueva ("Hacen mucho", sin órdenes): la carta de la estación sin pausa, con quién quiere cada obra, se
 *    elige sola, abre la obra, sus marcas son de la colonia y se trabajan por pasadas (lo que falta queda en la obra);
 *  - nunca pasan del tope de lo excavado de la obra larga;
 *  - guardar y seguir es igual a no guardar; el bloque "obras-grandes" está en `marco/remapeo-bloques.ts`;
 *  - costo: el frente de las obras y la tajada del día, por debajo de 0,2 ms.
 * Partidas cortas y deterministas (24 días como mucho).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { registerSystems } from "./systems";
import { obrasOf } from "./systems/obras";
import { partidaNueva, autonomiaOf } from "./systems/autonomia";
import { obrasGrandesOf, OBRAS_GRANDES_BLOB, PASADA_MAX, CAVADAS_OBRA_POR_ADULTO } from "./systems/obras-grandes";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { TICKS_PER_DAY } from "./calendar";
import { newWorldChoice, siteAt } from "./world";
import { historiaDe, conRuinas } from "./historia";
import { REAL_SITE } from "./testing/estrategia";
import { perfLimit, mejorDe } from "./testing/perf";
import { bloquesConocidos } from "./marco/remapeo-bloques";
import { Autonomia } from "../content/obras";
import { OBRAS_GRANDES, OBRA_LARGA, PESO_ORDEN } from "../content/obras-grandes";
import { cardPauses, DEFAULT_AUTOPAUSE } from "./autopause";

const dias = (sim: Sim, n: number) => {
  for (let i = 0; i < n * TICKS_PER_DAY; i++) sim.step();
};

/** La partida de la prueba del año: el lugar sugerido del mundo, 7 fundadores. */
function partida(seed: number, nueva = true, opts: Parameters<typeof registerSystems>[1] = {}): Sim {
  const ch = newWorldChoice(seed);
  const sg = ch.suggestions[seed % ch.suggestions.length];
  const sim = new Sim({ ...REAL_SITE, seed, site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)) });
  registerSystems(sim, opts);
  if (nueva) partidaNueva(sim);
  return sim;
}

describe("autonomía, tramo 6: la obra larga", () => {
  it("el catálogo cumple el contrato del motor", () => {
    const ids = new Set<string>();
    const ordenes = new Set(Object.keys(PESO_ORDEN));
    for (const d of OBRAS_GRANDES) {
      expect(ids.has(d.id)).toBe(false);
      ids.add(d.id);
      expect(d.nombre.length).toBeLessThanOrEqual(28);
      expect(d.porque.length).toBeLessThanOrEqual(120);
      expect(["salas", "pie_bajada", "frente", "plaza", "caminos", "casa", "muralla", "templo", "hito"]).toContain(d.sitio);
      expect(d.nivel).toBeGreaterThanOrEqual(Autonomia.Mucho);
      expect(d.dias).toBeGreaterThan(0);
      expect(d.etapas.length).toBeGreaterThan(0);
      for (const e of d.etapas) for (const o of e.ordenes) expect(ordenes.has(o)).toBe(true);
      // Lo que cava pide su sala a la cava.
      if (d.etapas.some((e) => e.ordenes.includes("cavar"))) expect(d.sala).toBeDefined();
      // Antes del saber hay algo que hacer en cada obra (su primera etapa no pide saber).
      expect(d.etapas[0].saber).toBeUndefined();
    }
    // La obra larga (tramo 6) más lo que embellece (decisión de David del 25 dic: caminos, plaza y casas), desde "Hacen
    // mucho"; las grandes del tramo 7 (muro, muralla, templo), solo en Máxima libertad.
    expect([...ids].sort()).toEqual(["caminos", "casa", "galeria", "gran_sala", "monumento", "muralla", "muro_piedra", "plaza", "templo", "terminar_salas", "torre"]);
    for (const id of ["muro_piedra", "muralla", "templo", "torre", "monumento"]) expect(OBRAS_GRANDES.find((d) => d.id === id)!.nivel).toBe(Autonomia.Libertad);
    for (const id of ["caminos", "plaza", "casa", "terminar_salas", "gran_sala", "galeria"]) expect(OBRAS_GRANDES.find((d) => d.id === id)!.nivel).toBe(Autonomia.Mucho);
    expect(OBRA_LARGA.carta.titulo.length).toBeLessThanOrEqual(40);
  });

  it("en «Lo básico solos» no hace nada: el mismo stateHash con y sin el motor, y sin bloque", () => {
    const a = partida(3, false);
    const b = partida(3, false, { obrasGrandes: false });
    expect(obrasOf(a)!.autonomia).toBe(Autonomia.Basico);
    dias(a, 12);
    dias(b, 12);
    expect(stateHash(a)).toBe(stateHash(b));
    expect(a.saveHooks.has(OBRAS_GRANDES_BLOB)).toBe(false);
    expect(obrasGrandesOf(a)!.obras.length).toBe(0);
  }, 60_000);

  it("partida nueva sin órdenes: la carta de la estación, la obra elegida sola, marcas de la colonia y pasadas", () => {
    // Salas equipadas, parte 2 (2026-12-25): con las cinco salas en "Hacen mucho", en la semilla 3 los dormitorios se
    // equipan entre los días 15 y 17 y la partida cambia: la obra elegida (caminos de losas, de una pasada por casilla)
    // espera piedra hasta el día 18 y no termina en 20 días. Esta prueba mira el motor de la obra larga; se corre sin las
    // salas, con lo mismo que pedía (detalle en docs/decisiones.md, entrada de la parte 2).
    const sim = partida(3, true, { salas: false });
    const og = obrasGrandesOf(sim)!;
    let carta: (typeof sim.cards)[number] | undefined;
    let pasadaVista = false;
    let parcial = false;
    const barra = new Set<string>();
    for (let d = 0; d < 20; d++)
      for (let i = 0; i < TICKS_PER_DAY; i++) {
        sim.step();
        for (const l of sim.log) barra.add(l);
        carta ??= sim.cards.find((c) => c.source === "obra-larga:carta");
        if (i % 50 === 0)
          for (const o of og.obras)
            for (const c of o.marcadas) {
              // Las marcas de la obra son de la colonia, nunca del jugador.
              expect(sim.map.marcaDelJugador(c)).toBe(false);
              const p = og.pasada(c, sim.map.marks[c]);
              if (p !== null) {
                pasadaVista = true;
                expect(p).toBeLessThanOrEqual(PASADA_MAX);
              }
              const r = o.resta.get(c);
              if (r && o.hecho > 0 && r[0] > 0 && r[0] < Math.round(o.unidad)) parcial = true;
            }
      }
    // La carta: con opciones, sin pausa en "Solo lo importante", quién quiere cada una.
    expect(carta).toBeDefined();
    expect(carta!.title).toBe(OBRA_LARGA.carta.titulo);
    expect(carta!.options.length).toBeGreaterThanOrEqual(2);
    expect(carta!.options.every((o) => o.includes("la quiere"))).toBe(true);
    expect(cardPauses(carta!, DEFAULT_AUTOPAUSE)).toBe(false);
    // Se eligió sola y lo elegido va primero.
    expect([...barra].some((l) => l.startsWith("Esta estación las manos libres van primero a"))).toBe(true);
    expect([...barra].some((l) => l.startsWith("Empiezan "))).toBe(true);
    expect(pasadaVista).toBe(true);
    // Una casilla a medias: lo que falta quedó guardado en la obra (más de una pasada).
    expect(parcial || [...barra].some((l) => l.startsWith("Terminaron "))).toBe(true);
    // El tope de lo excavado de la obra larga.
    expect(og.cavadasPartida()).toBeLessThanOrEqual(Math.max(CAVADAS_OBRA_POR_ADULTO * og.adultos().length, 40 * og.adultos().length));
    // La tarjeta de una casilla de la obra.
    const o = og.obras.find((x) => x.piso.length);
    if (o) {
      const info = og.info(o.piso[0]);
      expect(info?.cava).toBe(true);
      expect(info?.causa).toContain("La pidió");
    }
    expect(sim.saveHooks.has(OBRAS_GRANDES_BLOB)).toBe(true);
  }, 120_000);

  it("guardar y seguir es igual a no guardar; el bloque está en el remapeo del marco", () => {
    const a = partida(3);
    dias(a, 15);
    for (let i = 0; i < 377; i++) a.step();
    expect(a.saveHooks.has(OBRAS_GRANDES_BLOB)).toBe(true);
    expect(obrasGrandesOf(a)!.obras.length).toBeGreaterThan(0);
    const b = loadSim(saveSim(a));
    registerSystems(b, {});
    expect(obrasGrandesOf(b)!.obras.length).toBe(obrasGrandesOf(a)!.obras.length);
    expect(stateHash(b)).toBe(stateHash(a));
    dias(a, 3);
    dias(b, 3);
    expect(stateHash(b)).toBe(stateHash(a));
    expect(bloquesConocidos()).toContain(OBRAS_GRANDES_BLOB);
  }, 120_000);

  it("la hoja «Lo que falta» tiene la fila de la obra larga y Parar la deja quieta hasta soltarla", () => {
    const sim = partida(3);
    dias(sim, 16);
    const og = obrasGrandesOf(sim)!;
    const au = autonomiaOf(sim)!;
    expect(og.obras.length).toBeGreaterThan(0);
    const fila = au.vista().filas.find((f) => f.id === "obra");
    expect(fila).toBeDefined();
    expect(fila!.parable).toBe(true);
    expect(fila!.hacen).toContain("%");
    expect(au.parar("obra")).toBe(true);
    // En el acto, ninguna marca de la obra; y en los días que siga parada, ninguna nueva ni obra cerrada por no avanzar.
    expect(og.obras.every((o) => o.marcadas.size === 0)).toBe(true);
    const abiertas = og.obras.length;
    const hecho = og.obras.map((o) => o.hecho);
    dias(sim, 5);
    expect(og.obras.length).toBe(abiertas);
    expect(og.obras.every((o) => o.marcadas.size === 0)).toBe(true);
    expect(og.obras.map((o) => o.hecho)).toEqual(hecho);
    expect(au.vista().filas.find((f) => f.id === "obra")!.parada).toBe(true);
    expect(au.soltar("obra")).toBe(true);
    dias(sim, 2);
    expect(og.obras.some((o) => o.marcadas.size > 0) || og.obras.length !== abiertas).toBe(true);
  }, 120_000);

  it("costo: el frente y la tajada del día, por debajo de 0,2 ms", () => {
    // De cada cifra cuenta la menor de hasta 3 corridas iguales (COSTO-01, `mejorDe`): cada corrida arma su partida,
    // porque la pasada del día cambia la partida (abre una obra). Los topes y lo que se mide no cambian.
    const topes = { frente: perfLimit(0.2), peor: perfLimit(0.2, 5) };
    const { frente, peor } = mejorDe(topes, () => {
      const sim = partida(3);
      dias(sim, 18);
      const og = obrasGrandesOf(sim)!;
      expect(og.obras.length).toBeGreaterThan(0);
      const N = 200;
      let t0 = performance.now();
      for (let k = 0; k < N; k++) og.frente();
      const frente = (performance.now() - t0) / N;
      let peor = 0;
      og.dia();
      for (let k = 0; k < 10 && og.tajada >= 0; k++) {
        t0 = performance.now();
        og.paso();
        peor = Math.max(peor, performance.now() - t0);
      }
      return { frente, peor };
    });
    console.log(`[obra larga] frente ${frente.toFixed(3)} ms, peor tajada ${peor.toFixed(3)} ms`);
    expect(frente).toBeLessThan(topes.frente);
    expect(peor).toBeLessThan(topes.peor);
  }, 60_000);
});
