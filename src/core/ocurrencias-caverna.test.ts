/**
 * Autonomía, tramo 8: la caverna que abre el mirador tiene consecuencias (decisión "Autonomía, tramo 8: la caverna que
 * abre el mirador tiene consecuencias" del 2026-12-25 en docs/decisiones.md). Lo que se comprueba:
 *  - en Desquiciado, la caverna abierta avisa (carta y barra) y a los AVISO_CAVERNA_DIAS días entra el agua de su
 *    charca (la filtración de siempre, con "Tapar la grieta") o salen las criaturas de caverna, con su causa en la
 *    carta, la barra, la crónica y los daños;
 *  - un muro en la boca antes de que pase lo evita (la palanca de la señal);
 *  - en calmo y en clásico no pasa nada de eso;
 *  - guardar con la caverna esperando y seguir da lo mismo que no guardar;
 *  - con `{ ocurrencias: false }` la partida es la de antes.
 * El escenario es el de la prueba del mirador (ocurrencias.test.ts): un hueco cerrado pasada la punta de la galería,
 * aquí con una charca adentro. `pctCav` (solo pruebas) fija qué hay detrás; no cambia la señal, los días ni la causa.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { registerSystems } from "./systems";
import { partidaNueva } from "./systems/autonomia";
import { ocurrenciasOf, OCURRENCIAS_BLOB, AVISO_CAVERNA_DIAS, type Act, type Ocurrencias } from "./systems/ocurrencias";
import { aguaOf } from "./systems/agua";
import { stoneAgeOf } from "./systems/stoneage";
import { SP_TRAGALUZ, SP_TROTAHONGO } from "./systems/fauna";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { TICKS_PER_DAY } from "./calendar";
import { newWorldChoice, siteAt } from "./world";
import { historiaDe, conRuinas } from "./historia";
import { REAL_SITE } from "./testing/estrategia";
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

const dias = (sim: Sim, n: number) => {
  for (let d = 0; d < n; d++) for (let i = 0; i < TICKS_PER_DAY; i++) sim.step();
};

const terminar = (o: Ocurrencias, a: Act) => (o as unknown as { terminar(a: Act): void }).terminar(a);

/**
 * Una caverna cerrada de 4 × 3 pasada la punta del mirador que elegiría el primer colono, con una charca de 2 × 3 en su
 * fondo. Devuelve el mirador hacia ella (ya cavado, como si lo hubieran terminado) y la ocurrencia que sale mal.
 */
function escenario(sim: Sim): { act: Act; hueco: number[]; charca: number[] } {
  const o = ocurrenciasOf(sim)!;
  let pr = null as ReturnType<typeof o.proponer>;
  for (let d = 0; d < 30 && !pr; d++) {
    dias(sim, 1);
    pr = o.proponer("mirador", sim.agents.nameId[0]);
  }
  expect(pr).not.toBeNull();
  const m = sim.map;
  const fin = pr!.c[pr!.c.length - 1], ant = pr!.c[pr!.c.length - 2];
  const dx = m.xOf(fin) - m.xOf(ant), dy = m.yOf(fin) - m.yOf(ant);
  const hueco: number[] = [];
  const charca: number[] = [];
  for (let k = 2; k <= 5; k++)
    for (const s of [-1, 0, 1]) {
      const i = m.idx(m.xOf(fin) + dx * k + dy * s, m.yOf(fin) + dy * k + dx * s, m.zOf(fin));
      if (k >= 4) charca.push(i);
      else hueco.push(i);
    }
  for (const i of hueco) m.setTile(i, Tile.Open);
  for (const i of charca) m.setTile(i, Tile.Water);
  dias(sim, 1);
  const p = sim.agents.nameId[0];
  const malo = o.proponer("mirador", p, true)!;
  expect(malo).not.toBeNull();
  expect(hueco).toContain(malo.cav);
  // La galería, cavada (lo que harían los picos).
  for (const i of malo.c) m.setTile(i, Tile.Open);
  dias(sim, 0);
  const act: Act = { ...malo, c: malo.c.slice(), t: sim.tick, mal: 1, ru: 0, por: ["Es curioso.", "En Desquiciado, una ocurrencia puede salir mal."] };
  return { act, hueco, charca };
}

describe("autonomía, tramo 8: la caverna que abre el mirador (Desquiciado)", () => {
  it("entra el agua de su charca, con señal dos días antes y su causa en la carta, la barra y la crónica", () => {
    const sim = partida(7, "caotico");
    const o = ocurrenciasOf(sim)!;
    o.pctCav = [100, 0];
    const { act, charca } = escenario(sim);
    terminar(o, act);
    // La señal: la carta de la caverna y la barra dicen que se oye agua, antes de que entre.
    expect(o.cv?.k).toBe("agua");
    expect(charca).toContain(o.cv!.src);
    const aviso = sim.cards.find((c) => c.source === "ocurrencia:mirador:mal")!;
    expect(aviso.text).toMatch(/se oye agua/);
    expect(sim.log.some((l) => /se oye agua/.test(l))).toBe(true);
    const obras = aguaOf(sim)!.obras;
    const antes = obras.brechas.length;
    dias(sim, AVISO_CAVERNA_DIAS - 1);
    expect(obras.brechas.length).toBe(antes); // nada todavía: es la señal
    dias(sim, 2);
    expect(o.cv).toBeNull();
    const br = obras.brechas.find((b) => b.lv === 1);
    expect(br).toBeDefined();
    expect(br!.pos).toBe(act.c[act.c.length - 1]);
    expect(br!.flooded.length).toBeGreaterThanOrEqual(1);
    expect(sim.map.tiles[br!.flooded[0]]).toBe(Tile.Water);
    // Cada casilla anegada sale de la charca y deja de entrar al bajar de la mitad (la regla de siempre, FLOOD_STOP_PCT:
    // la última entra con la charca justo a la mitad): una charca de 6 casillas anega como mucho 4.
    expect(br!.flooded.length).toBeLessThanOrEqual(charca.length / 2 + 1);
    expect(br!.active).toBe(0);
    const carta = sim.cards.find((c) => c.source === "ocurrencia:caverna:agua")!;
    expect(carta.options.length).toBe(2); // "Tapar la grieta" / "Dejar que se llene"
    expect(carta.porque!.join(" ")).toMatch(/nadie cerró la boca/);
    expect(carta.porque!.join(" ")).toMatch(/Desquiciado/);
    const d = o.danos.find((x) => x.k === "caverna:agua")!;
    expect(d.c.length).toBeGreaterThan(10);
    expect(sim.log.some((l) => l.includes(d.c))).toBe(true);
    expect(sim.cronica!.facts({ prefijo: "ocurrencia:caverna:agua" }).length).toBe(1);
  }, 120_000);

  it("salen las criaturas de caverna del lugar, con señal dos días antes y su causa", () => {
    const sim = partida(7, "caotico");
    // La barra guarda solo las últimas 8 líneas: se anota todo lo dicho (caos en tres, 2026-12-25: con la primera
    // hoguera pedida se dicen más cosas y la línea del daño salía de las 8). Lo que se pide es lo mismo: que se dijo.
    const dicho: string[] = [];
    const say = sim.say.bind(sim);
    sim.say = (t: string) => (dicho.push(t), say(t));
    const o = ocurrenciasOf(sim)!;
    o.pctCav = [0, 100];
    const { act } = escenario(sim);
    terminar(o, act);
    expect(o.cv?.k).toBe("bichos");
    expect(sim.cards.find((c) => c.source === "ocurrencia:mirador:mal")!.text).toMatch(/algo rasca/);
    const f = stoneAgeOf(sim)!.fauna;
    const sp = o.cv!.sp;
    expect([SP_TRAGALUZ, SP_TROTAHONGO]).toContain(sp);
    const n0 = f.countOf(sp);
    dias(sim, AVISO_CAVERNA_DIAS - 1);
    expect(f.countOf(sp)).toBe(n0);
    dias(sim, 2);
    expect(o.cv).toBeNull();
    const carta = sim.cards.find((c) => c.source === "ocurrencia:caverna:bichos")!;
    expect(carta.gravity).toBe("mala");
    expect(carta.porque!.join(" ")).toMatch(/rascaban/);
    expect(carta.porque!.join(" ")).toMatch(/Desquiciado/);
    const d = o.danos.find((x) => x.k === "caverna:bichos")!;
    expect(dicho.some((l) => l.includes(d.c))).toBe(true);
    expect(sim.cronica!.facts({ prefijo: "ocurrencia:caverna:bichos" }).length).toBe(1);
    // Llegaron de verdad (aunque después la fauna de siempre las mueva, las cace o se vayan a su grieta).
    expect(carta.text).toMatch(/salió lo que vivía en la caverna/);
  }, 120_000);

  it("un muro en la boca antes de que pase lo evita, y la crónica lo cuenta sin daño", () => {
    for (const pct of [[100, 0], [0, 100]] as [number, number][]) {
      const sim = partida(7, "caotico");
      const o = ocurrenciasOf(sim)!;
      o.pctCav = pct;
      const { act } = escenario(sim);
      terminar(o, act);
      expect(o.cv).not.toBeNull();
      // Cierran la galería (la casilla de la punta vuelve a ser roca, como un muro).
      sim.map.setTile(act.c[act.c.length - 1], Tile.Rock);
      dias(sim, AVISO_CAVERNA_DIAS + 1);
      expect(o.cv).toBeNull();
      expect(o.danos.filter((x) => x.k.startsWith("caverna:"))).toEqual([]);
      expect(sim.cards.some((c) => c.source?.startsWith("ocurrencia:caverna:"))).toBe(false);
      expect(sim.log.some((l) => /quedó cerrada a tiempo/.test(l))).toBe(true);
      expect(sim.cronica!.facts({ prefijo: "ocurrencia:caverna:cerrada" }).length).toBe(1);
    }
  }, 180_000);

  it("en calmo y en clásico, nada de eso: ni con el mirador junto a la caverna", () => {
    for (const dif of ["calmo", "clasico"] as const) {
      const sim = partida(7, dif);
      const o = ocurrenciasOf(sim)!;
      o.pctCav = [100, 0];
      const { act, charca } = escenario(sim);
      // Aunque el desenlace llegue con la galería abierta hacia la caverna, fuera de Desquiciado no sale mal.
      terminar(o, { ...act, mal: 0 });
      expect(o.cv).toBeNull();
      // Y en una partida que corre con una ocurrencia por estación, nunca queda nada esperando detrás de una caverna.
      o.pctDia = 100;
      for (let d = 0; d < 30; d++) {
        dias(sim, 1);
        expect(o.cv, `${dif}, día ${d}`).toBeNull();
      }
      expect(o.danos).toEqual([]);
      expect(aguaOf(sim)!.obras.brechas.some((b) => b.lv === 1)).toBe(false);
      expect(sim.cronica!.facts({ prefijo: "ocurrencia:caverna" }).length).toBe(0);
      expect(sim.cards.some((c) => c.source?.startsWith("ocurrencia:caverna"))).toBe(false);
      for (const i of charca) expect(sim.map.tiles[i]).toBe(Tile.Water);
    }
  }, 240_000);

  it("guardar con la caverna esperando y seguir da lo mismo que no guardar", () => {
    for (const pct of [[100, 0], [0, 100]] as [number, number][]) {
      const a = partida(3, "caotico");
      const o = ocurrenciasOf(a)!;
      o.pctCav = pct;
      const { act } = escenario(a);
      terminar(o, act);
      expect(o.cv).not.toBeNull();
      dias(a, 1);
      const b = loadSim(saveSim(a));
      registerSystems(b, {});
      expect(ocurrenciasOf(b)!.cv).toEqual(o.cv);
      expect(stateHash(b)).toBe(stateHash(a));
      dias(a, 4);
      dias(b, 4);
      expect(stateHash(b)).toBe(stateHash(a));
      expect(ocurrenciasOf(b)!.danos).toEqual(o.danos);
      expect(o.danos.some((x) => x.k.startsWith("caverna:"))).toBe(true);
    }
  }, 240_000);

  it("con { ocurrencias: false }, la partida es la de antes (también en Desquiciado)", () => {
    const a = partida(7, "caotico", false);
    const b = partida(7, "caotico", false, { ocurrencias: false });
    dias(a, 20);
    dias(b, 20);
    expect(stateHash(a)).toBe(stateHash(b));
    const c = partida(7, "caotico", true, { ocurrencias: false });
    dias(c, 30);
    expect(ocurrenciasOf(c)).toBeUndefined();
    expect(c.saveHooks.has(OCURRENCIAS_BLOB)).toBe(false);
    expect(c.rngs.has("ocurrencias")).toBe(false);
    expect(aguaOf(c)!.obras.brechas.some((x) => x.lv === 1)).toBe(false);
  }, 180_000);
});
