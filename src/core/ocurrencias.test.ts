/**
 * Autonomía, tramo 8: "Ocurrencias y modos" (docs/diseno.md, "Enanos que trabajan solos (autonomía)", tabla "Modos y
 * eras"; decisión "Autonomía, tramo 8 …" del 2026-12-25 en docs/decisiones.md). Lo que se comprueba:
 *  - con `{ ocurrencias: false }`, o por debajo de "Hacen mucho", la partida es la de antes (mismo stateHash, sin
 *    bloque ni flujo);
 *  - se notan: con el ritmo de verdad, cada colonia tiene ocurrencias en su primer año, con su carta y su crónica;
 *  - calmo nunca hace daño, aunque digas que sí a todo (varias semillas); clásico tampoco;
 *  - en Desquiciado, todo lo que sale mal dice su causa (daño anotado, carta mala con su "¿Por qué?", barra, crónica);
 *  - las peleas por un lugar: la regla en cada modo y la disputa de verdad en una partida;
 *  - guardar y seguir es igual a no guardar.
 * Partidas cortas y deterministas. `pctDia = 100` (solo pruebas) hace que cada estación tenga su ocurrencia: no cambia
 * qué hacen ni cuándo salen mal, solo cuántas se miran.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { registerSystems } from "./systems";
import { partidaNueva } from "./systems/autonomia";
import { ocurrenciasOf, decidirDisputa, OCURRENCIAS_BLOB, type LadoDisputa } from "./systems/ocurrencias";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { TICKS_PER_DAY } from "./calendar";
import { newWorldChoice, siteAt } from "./world";
import { historiaDe, conRuinas } from "./historia";
import { REAL_SITE } from "./testing/estrategia";
import { People } from "./people";
import { F, NUM_FACETS } from "./people/data";
import { eventsOf } from "./events";
import type { DificultadId } from "../content/dificultad";

type Opts = Parameters<typeof registerSystems>[1];

function partida(seed: number, dif: DificultadId, nueva = true, opts: Opts = {}): Sim {
  const ch = newWorldChoice(seed);
  const sg = ch.suggestions[seed % ch.suggestions.length];
  const sim = new Sim({ ...REAL_SITE, seed, site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)) });
  registerSystems(sim, { dificultad: dif, ...opts });
  if (nueva) partidaNueva(sim);
  return sim;
}

const dias = (sim: Sim, n: number, cada?: () => void) => {
  for (let d = 0; d < n; d++)
    for (let i = 0; i < TICKS_PER_DAY; i++) {
      sim.step();
      cada?.();
    }
};

/** Dice que sí (la primera opción) a toda carta de ocurrencia con opciones, como haría un jugador que acepta todo. */
function aceptarTodo(sim: Sim): () => void {
  return () => {
    for (const c of sim.cards.slice())
      if (c.options.length && c.source?.startsWith("ocurrencia")) sim.apply({ type: "choose", card: c.id, option: 0 });
  };
}

const SEMILLAS = [3, 7, 11, 2026];

describe("autonomía, tramo 8: ocurrencias y modos", () => {
  it("con { ocurrencias: false } o en «Lo básico solos», la partida es la de antes", () => {
    const a = partida(7, "clasico", false);
    const b = partida(7, "clasico", false, { ocurrencias: false });
    dias(a, 20);
    dias(b, 20);
    expect(stateHash(a)).toBe(stateHash(b));
    expect(a.saveHooks.has(OCURRENCIAS_BLOB)).toBe(false);
    expect(a.rngs.has("ocurrencias")).toBe(false);
    // Apagado, ni bloque ni flujo aunque juegue en "Hacen mucho".
    const c = partida(7, "caotico", true, { ocurrencias: false });
    dias(c, 20);
    expect(ocurrenciasOf(c)).toBeUndefined();
    expect(c.saveHooks.has(OCURRENCIAS_BLOB)).toBe(false);
    expect(c.rngs.has("ocurrencias")).toBe(false);
  }, 120_000);

  it("se notan: con el ritmo de verdad, cada colonia tiene ocurrencias en su primer año, con carta y crónica", () => {
    for (const seed of [3, 7, 11]) {
      const sim = partida(seed, "clasico");
      const cartas = new Set<string>();
      dias(sim, 60, () => {
        for (const c of sim.cards) if (c.source?.startsWith("ocurrencia:")) cartas.add(c.title);
      });
      const o = ocurrenciasOf(sim)!;
      expect(o.n, `semilla ${seed}`).toBeGreaterThanOrEqual(1);
      expect(o.n).toBeLessThanOrEqual(4); // como mucho una por estación
      expect(cartas.size).toBeGreaterThanOrEqual(1);
      expect(sim.cronica!.facts({ prefijo: "ocurrencia:" }).length).toBeGreaterThanOrEqual(1);
      expect(o.danos).toEqual([]); // clásico: sin daño
    }
  }, 300_000);

  it("en calmo nunca hacen daño, aunque digas que sí a todo (cuatro semillas)", () => {
    let propuestas = 0, hechas = 0;
    for (const seed of SEMILLAS) {
      const sim = partida(seed, "calmo");
      const o = ocurrenciasOf(sim)!;
      o.pctDia = 100;
      const si = aceptarTodo(sim);
      const vistas = new Set<number>();
      dias(sim, 60, () => {
        for (const c of sim.cards) if (c.options.length && c.source?.startsWith("ocurrencia") && !vistas.has(c.id)) {
          vistas.add(c.id);
          propuestas++;
        }
        si();
        // Ningún mirador va hacia un hueco que nadie alcanza.
        if (o.act) expect(o.act.cav).toBe(-1);
        if (o.act) expect(o.act.mal).toBe(0);
      });
      for (const k of ["mirador", "losas", "piedra", "fogata", "vigilia"]) hechas += sim.cronica!.facts({ prefijo: `ocurrencia:${k}:hecha` }).length;
      expect(o.danos, `semilla ${seed}`).toEqual([]);
      for (const c of sim.cards) expect(c.source ?? "").not.toMatch(/^ocurrencia:.*(mal|pelea)$/);
      // Lo malo va a la crónica con importancia 2: en calmo, nada.
      expect(sim.cronica!.facts({ prefijo: "ocurrencia:", minImportance: 2 }).length).toBe(0);
    }
    expect(propuestas).toBeGreaterThanOrEqual(4);
    expect(hechas).toBeGreaterThanOrEqual(2);
  }, 300_000);

  it("en clásico las hacen solas y sin daño (cuatro semillas)", () => {
    for (const seed of SEMILLAS) {
      const sim = partida(seed, "clasico");
      const o = ocurrenciasOf(sim)!;
      o.pctDia = 100;
      dias(sim, 45, () => {
        if (o.act) expect(o.act.cav).toBe(-1);
      });
      expect(o.n).toBeGreaterThanOrEqual(1);
      expect(o.danos, `semilla ${seed}`).toEqual([]);
    }
  }, 300_000);

  it("en Desquiciado, toda la que sale mal dice su causa", () => {
    const malas: string[] = [];
    for (const seed of [...SEMILLAS, 5, 9]) {
      const sim = partida(seed, "caotico");
      const o = ocurrenciasOf(sim)!;
      o.pctDia = 100;
      const cartas: { id: number; title: string; porque?: string[]; gravity?: string }[] = [];
      const barra = new Set<string>();
      dias(sim, 60, () => {
        for (const c of sim.cards) if (c.source?.startsWith("ocurrencia") && (/:mal$/.test(c.source) || c.source === "ocurrencia:pelea") && !cartas.some((k) => k.id === c.id)) cartas.push(c);
        for (const l of sim.log) barra.add(l);
      });
      for (const d of o.danos) {
        expect(d.q.length).toBeGreaterThan(10);
        expect(d.c.length).toBeGreaterThan(10);
        malas.push(d.k);
      }
      // Cada carta mala de una ocurrencia trae su causa en el "¿Por qué?" y lo de Desquiciado.
      for (const c of cartas) {
        expect(c.gravity).toBe("mala");
        expect((c.porque ?? []).length).toBeGreaterThanOrEqual(2);
        expect((c.porque ?? []).some((s) => /Desquiciado/.test(s))).toBe(true);
      }
      // Cada desenlace malo va a la crónica (la crónica baja un punto la misma plantilla repetida: se cuentan por familia).
      const hechos = ["mirador", "losas", "piedra", "fogata", "vigilia"].flatMap((k) => sim.cronica!.facts({ prefijo: `ocurrencia:${k}:mal` })).concat(sim.cronica!.facts({ prefijo: "ocurrencia:pelea" }));
      expect(hechos.length).toBe(cartas.length);
      // Lo que salió mal (no las discusiones) tiene carta; la causa también va en la barra.
      for (const d of o.danos.filter((x) => x.k !== "disputa" && x.k !== "pelea")) expect([...barra].some((l) => l.includes(d.c))).toBe(true);
    }
    expect(malas.length).toBeGreaterThanOrEqual(2);
  }, 400_000);

  it("las peleas por un lugar: calmo pregunta, clásico cede sin daño, Desquiciado discute y puede pelear", () => {
    const lado = (apoyo: number, terco: number, colera: number, id: number): LadoDisputa => ({ apoyo, terco, colera, id });
    expect(decidirDisputa("calmo", lado(3, 90, 90, 1), lado(0, 10, 10, 2), 0)).toEqual({ gana: -1, discuten: false, pelea: false });
    expect(decidirDisputa("clasico", lado(1, 90, 90, 1), lado(2, 10, 10, 2), 0)).toEqual({ gana: 1, discuten: false, pelea: false });
    expect(decidirDisputa("clasico", lado(2, 80, 50, 4), lado(2, 60, 50, 2), 0).gana).toBe(0);
    expect(decidirDisputa("clasico", lado(2, 60, 50, 4), lado(2, 60, 50, 2), 0).gana).toBe(1);
    expect(decidirDisputa("caotico", lado(0, 50, 50, 1), lado(0, 50, 50, 2), 0)).toEqual({ gana: 0, discuten: true, pelea: false });
    expect(decidirDisputa("caotico", lado(0, 80, 50, 1), lado(0, 50, 50, 2), 49).pelea).toBe(true);
    expect(decidirDisputa("caotico", lado(0, 80, 50, 1), lado(0, 50, 50, 2), 50).pelea).toBe(false);

    // En una partida: dos con carácter fuerte quieren el mismo lugar.
    for (const dif of ["clasico", "caotico"] as const) {
      const sim = partida(7, dif);
      dias(sim, 2);
      const o = ocurrenciasOf(sim)!;
      const pp = sim.people as People;
      const [a, b] = [0, 1].map((k) => sim.agents.nameId[k]);
      pp.facet[a * NUM_FACETS + F.terquedad] = 95;
      pp.facet[a * NUM_FACETS + F.colera] = 95;
      const heridoAntes = eventsOf(sim)!.ctx.st.injuries.size;
      // Se busca una tirada que pelee (el flujo es el de la partida: se repite hasta que salga).
      let d = o.disputa(a, b, "losas", "piedra", sim.agents.pos[0]);
      let vueltas = 0;
      while (dif === "caotico" && !d.pelea && vueltas++ < 20) d = o.disputa(a, b, "losas", "piedra", sim.agents.pos[0]);
      if (dif === "clasico") {
        expect(d.discuten).toBe(false);
        expect(o.danos).toEqual([]);
        expect(eventsOf(sim)!.ctx.st.injuries.size).toBe(heridoAntes);
        expect(sim.log.some((l) => /cedió el lugar/.test(l))).toBe(true);
      } else {
        expect(d.pelea).toBe(true);
        const pelea = sim.cards.find((c) => c.source === "ocurrencia:pelea")!;
        expect(pelea.gravity).toBe("mala");
        expect(pelea.porque!.join(" ")).toMatch(/mismo lugar/);
        expect(pelea.porque!.join(" ")).toMatch(/terco o colérico/);
        expect(o.danos.some((x) => x.k === "pelea" && x.c.length > 10)).toBe(true);
        expect(eventsOf(sim)!.ctx.st.injuries.size).toBeGreaterThan(heridoAntes);
        expect(sim.cronica!.facts({ prefijo: "ocurrencia:pelea" }).length).toBeGreaterThanOrEqual(1);
      }
    }
  }, 120_000);

  it("guardar y seguir es igual a no guardar (con una ocurrencia en curso)", () => {
    const a = partida(3, "caotico");
    ocurrenciasOf(a)!.pctDia = 100;
    let guardada: ArrayBuffer | null = null;
    for (let d = 0; d < 40 && !guardada; d++) {
      dias(a, 1);
      if (ocurrenciasOf(a)!.act) guardada = saveSim(a);
    }
    expect(guardada).not.toBeNull();
    const b = loadSim(guardada!);
    registerSystems(b, {});
    ocurrenciasOf(b)!.pctDia = 100;
    expect(ocurrenciasOf(b)!.act).toEqual(ocurrenciasOf(a)!.act);
    expect(stateHash(b)).toBe(stateHash(a));
    dias(a, 20);
    dias(b, 20);
    expect(stateHash(b)).toBe(stateHash(a));
    expect(ocurrenciasOf(b)!.n).toBe(ocurrenciasOf(a)!.n);
  }, 180_000);
});

describe("autonomía, tramo 8: el mirador y los huecos que nadie alcanza", () => {
  it("fuera de Desquiciado la galería nunca se acerca a un hueco sin camino; en Desquiciado, la que sale mal va hacia él", () => {
    const sim = partida(7, "clasico");
    const o = ocurrenciasOf(sim)!;
    let pr = null as ReturnType<typeof o.proponer>;
    for (let d = 0; d < 30 && !pr; d++) {
      dias(sim, 1);
      pr = o.proponer("mirador", sim.agents.nameId[0]);
    }
    expect(pr).not.toBeNull();
    const m = sim.map;
    // Un hueco cerrado de 2 × 2 justo pasada la punta de la galería que elegiría (sin camino desde la colonia).
    const fin = pr!.c[pr!.c.length - 1], ant = pr!.c[pr!.c.length - 2];
    const dx = m.xOf(fin) - m.xOf(ant), dy = m.yOf(fin) - m.yOf(ant);
    const hueco: number[] = [];
    for (let k = 2; k <= 3; k++)
      for (const s of [0, 1]) {
        const x = m.xOf(fin) + dx * k + dy * s, y = m.yOf(fin) + dy * k + dx * s;
        hueco.push(m.idx(x, y, m.zOf(fin)));
      }
    for (const i of hueco) m.setTile(i, Tile.Open);
    dias(sim, 1);
    const p = sim.agents.nameId[0];
    const seguro = o.proponer("mirador", p);
    if (seguro) {
      for (const i of seguro.c)
        for (const h of hueco) expect(Math.max(Math.abs(m.xOf(i) - m.xOf(h)), Math.abs(m.yOf(i) - m.yOf(h))) > 1 || m.zOf(i) !== m.zOf(h)).toBe(true);
      expect(seguro.cav).toBe(-1);
    }
    const malo = o.proponer("mirador", p, true);
    expect(malo).not.toBeNull();
    expect(hueco).toContain(malo!.cav);
  }, 120_000);
});
