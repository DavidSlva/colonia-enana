/**
 * Muros de verdad, parte 6: "Vivir en las casas: camas y abrigo adentro" (decisión "Muros de verdad, parte 6" del
 * 2026-12-26 en docs/decisiones.md; decisión 3 de David en la propuesta "Muros y casas": una familia duerme en cada casa).
 * Lo que se comprueba, en partidas cortas y deterministas:
 *  - la casa se deduce de sus muros como en la vista (15 muros y la puerta en el medio de un lado; nada adentro) y deja
 *    de serlo si le quitan un muro;
 *  - al alba la casa vacía recibe las camas (fantasma, con su causa) de una familia; hechas, la familia se muda (la barra
 *    lo dice) y duerme ahí; su lugar de antes queda libre; el cuarto es la casa de su familia (tarjeta);
 *  - bajo techo nadie pasa el frío de la intemperie; con la piel de abrigo de la casa no hace falta otra;
 *  - sin casas el bloque "obras" sigue siendo el de antes (FORMAT 3, mismo `stateHash`);
 *  - guardar a mitad y seguir es igual a no guardar (con las casas, su piel y sus camas en el bloque).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { registerSystems } from "./systems";
import { partidaNueva } from "./systems/autonomia";
import { construirOf } from "./systems/construir";
import { obrasOf, ObraEstado, OBRAS_BLOB } from "./systems/obras";
import { stoneAgeOf, stoneAgeSystemOf } from "./systems/stoneage";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { TICKS_PER_DAY } from "./calendar";
import { newStrategy, strategyDay } from "./testing/estrategia";
import { CuartoFn } from "../content/obras";
import { RelKind } from "./people/data";

type PeopleT = {
  livingPartner(p: number): number;
  formCouple(p: number, q: number): void;
  setRelation(a: number, b: number, kind: RelKind, opinion: number): void;
};

/** Junta de a dos a los primeros adultos (cuatro parejas de diez): las familias que buscan casa. */
function parejas(sim: Sim, n = 4): void {
  const people = sim.people as unknown as PeopleT;
  const ag = sim.agents;
  for (let k = 0; k < n; k++) {
    const p = ag.nameId[2 * k],
      q = ag.nameId[2 * k + 1];
    people.setRelation(p, q, RelKind.Pareja, 80);
    people.setRelation(q, p, RelKind.Pareja, 80);
    people.formCouple(p, q);
  }
}

type Opts = Parameters<typeof registerSystems>[1];

function partida(seed: number, opts: Opts = {}) {
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10 });
  registerSystems(sim, opts);
  partidaNueva(sim);
  sim.step(); // People anota quién es quién
  parejas(sim);
  const s = newStrategy();
  const dichos: string[] = [];
  const say = sim.say.bind(sim);
  sim.say = (t: string) => {
    dichos.push(t);
    say(t);
  };
  const dia = (n: number, s2 = s, sm = sim) => {
    for (let d = 0; d < n; d++) {
      strategyDay(sm, s2);
      for (let t = 0; t < TICKS_PER_DAY; t++) sm.step();
    }
  };
  return { sim, dia, s, dichos };
}

/** Pone casas de 5 × 5 (puerta al sur) en la superficie, despejando antes su lugar. */
function casas(sim: Sim, esquinas: [number, number][] = [[20, 20], [30, 20]]): void {
  const m = sim.map, c = construirOf(sim)!;
  for (const [x0, y0] of esquinas) {
    for (let y = y0 - 1; y <= y0 + 5; y++)
      for (let x = x0 - 1; x <= x0 + 5; x++) {
        const i = m.idx(x, y, 0);
        if (m.marks[i]) m.clearMark(i);
        if (m.tiles[i] !== Tile.Open) m.setTile(i, Tile.Open);
      }
    for (let y = y0; y <= y0 + 4; y++)
      for (let x = x0; x <= x0 + 4; x++) {
        if (!(x === x0 || x === x0 + 4 || y === y0 || y === y0 + 4) || (x === x0 + 2 && y === y0 + 4)) continue;
        const i = m.idx(x, y, 0);
        m.setTile(i, Tile.Rock);
        c.muros.add(i);
      }
  }
  c.version++;
}

describe("muros, parte 6: vivir en las casas", () => {
  it("la casa se deduce de sus muros (como en la vista) y deja de serlo sin un muro", () => {
    const { sim } = partida(3);
    casas(sim, [[20, 20]]);
    const c = construirOf(sim)!;
    const m = sim.map;
    expect(c.casas().length).toBe(1);
    const k = c.casas()[0];
    expect(k.lado).toBe(1);
    expect(k.puerta).toBe(m.idx(22, 24, 0));
    expect(c.casaEn(m.idx(22, 22, 0))).toBe(k);
    expect(c.casaEn(m.idx(22, 24, 0))).toBeNull(); // la puerta no es el adentro
    expect(obrasOf(sim)!.abrigoEn(m.idx(21, 21, 0))).toBe(1);
    // Sin la esquina ya no es casa (ni en la vista): el adentro vuelve a ser suelo al raso.
    m.setTile(m.idx(20, 20, 0), Tile.Open);
    expect(c.casaEn(m.idx(22, 22, 0))).toBeNull();
    expect(obrasOf(sim)!.abrigoEn(m.idx(21, 21, 0))).toBe(0);
  });

  it("una familia se muda a cada casa: camas con su causa, la mudanza en la barra, el cuarto es su casa", () => {
    const { sim, dia, dichos } = partida(3);
    dia(2);
    casas(sim);
    const ob = obrasOf(sim)!;
    const c = construirOf(sim)!;
    let fantasma = false;
    for (let d = 0; d < 6; d++) {
      dia(1);
      for (const k of c.casas()) {
        const o = ob.lugarDeCasa(k);
        if (o && o.estado === ObraEstado.Fantasma) fantasma = true;
      }
    }
    expect(fantasma).toBe(true);
    expect(dichos.some((t) => /Mañana tienden camas en la casa vacía/.test(t))).toBe(true);
    expect(dichos.some((t) => /se mudan a su casa/.test(t))).toBe(true);
    const ag = sim.agents;
    let vivenEnCasa = 0;
    for (const k of c.casas()) {
      const o = ob.lugarDeCasa(k)!;
      expect(o).toBeDefined();
      expect(o.estado).toBe(ObraEstado.Hecha);
      expect(o.dueno).toBeGreaterThanOrEqual(0);
      expect(o.camas.length).toBeGreaterThanOrEqual(2);
      for (const t of o.camas) expect(k.adentro).toContain(t);
      // Es una familia: dos o más duermen en ella.
      let n = 0;
      for (let a = 0; a < ag.count; a++) if (ob.lugarAsignado(a) === o.pos) n++;
      expect(n).toBeGreaterThanOrEqual(2);
      vivenEnCasa += n;
      // El cuarto deducido: la casa de su familia, cerrada, con su calidad.
      expect(ob.funcion(o.pos)).toBe(CuartoFn.Familia);
      const cu = ob.cuarto(k.adentro[4])!;
      expect(cu.nombre).toMatch(/^Casa de /);
      expect(cu.calidad).toBeDefined();
      const info = ob.info(o.pos)!;
      expect(info.nombre).toBe("Camas de la casa");
      expect(info.para).toMatch(/^Para /);
      expect(info.causa).toMatch(/una familia en cada casa/);
    }
    expect(vivenEnCasa).toBeGreaterThanOrEqual(4);
    // Duermen ahí: al despertar estaban en su cama de la casa.
    const propias = ob.propias;
    dia(1);
    expect(ob.propias).toBeGreaterThan(propias);
  }, 60_000);

  it("bajo techo no se pasa el frío de afuera; la piel de abrigo de la casa abriga sin gastar otra", () => {
    const { sim, dia, dichos } = partida(3);
    dia(2);
    casas(sim, [[20, 20]]);
    dia(5);
    const ob = obrasOf(sim)!;
    const c = construirOf(sim)!;
    const k = c.casas()[0];
    const o = ob.lugarDeCasa(k)!;
    expect(o.estado).toBe(ObraEstado.Hecha);
    const sa = stoneAgeOf(sim)!;
    // Sobran pieles: al alba la casa pide su piel y alguien la lleva.
    sa.hide += 10;
    const antes = sa.hide;
    dia(2);
    expect(ob.casaPiel.has(o.pos)).toBe(true);
    expect(sa.hide).toBe(antes - 1);
    expect(ob.abrigoEn(k.adentro[0])).toBe(2);
    expect(dichos.some((t) => /Llevaron una piel de abrigo a la casa/.test(t))).toBe(true);
    // El frío de stoneage.ts lee lo mismo: adentro, abrigado; en la puerta, a la intemperie.
    const sys = stoneAgeSystemOf(sim)!;
    expect(sys.casaAbrigo!(k.adentro[0])).toBe(2);
    expect(sys.casaAbrigo!(k.puerta)).toBe(0);
    const cu = ob.cuarto(k.adentro[4])!;
    expect(cu.calidad!.causas.some((t) => /piel de abrigo/.test(t))).toBe(true);
    // La cama de la casa se dibuja con su piel (+64).
    const nv = ob.nivel(0).obras;
    let piel = false;
    for (let j = 0; j + 3 < nv.length; j += 4) if (sim.map.idx(nv[j], nv[j + 1], 0) === o.pos && nv[j + 2] & 64) piel = true;
    expect(piel).toBe(true);
  }, 60_000);

  it("sin casas el bloque de obras es el de antes (FORMAT 3)", () => {
    const { sim, dia } = partida(5);
    dia(3);
    const blob = (sim.saveHooks.get(OBRAS_BLOB)!)();
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(blob)));
    expect(o.v).toBe(3);
    expect(o.cp).toBeUndefined();
  }, 60_000);

  it("guardar a mitad y seguir es igual a no guardar (con las casas en el bloque)", () => {
    const a = partida(3);
    a.dia(2);
    casas(a.sim);
    a.dia(4);
    stoneAgeOf(a.sim)!.hide += 10;
    a.dia(1);
    // A mitad del día: la copia sigue sola desde aquí.
    for (let t = 0; t < TICKS_PER_DAY / 3; t++) a.sim.step();
    const b = loadSim(saveSim(a.sim));
    registerSystems(b, {});
    const sb = structuredClone(a.s);
    const blob = (a.sim.saveHooks.get(OBRAS_BLOB)!)();
    expect(JSON.parse(new TextDecoder().decode(new Uint8Array(blob))).v).toBe(4);
    for (let t = 0; t < TICKS_PER_DAY; t++) {
      a.sim.step();
      b.step();
    }
    a.dia(3);
    a.dia(3, sb, b);
    expect(stateHash(b)).toBe(stateHash(a.sim));
  }, 90_000);
});
