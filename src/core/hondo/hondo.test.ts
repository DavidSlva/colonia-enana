/**
 * Fase 10, tramo 10f, "Lo hondo": lo que se puede probar antes de la 6c-3, con un mapa de prueba hondo de
 * 64 × 64 × 56 (worldgen-hondo.ts) puesto en una partida armada. La partida real (128 × 128 × 10) no lo instala.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { GameMap, Mark, Tile } from "../map";
import { Mat } from "../materials";
import { registerSystems, systemsState } from "../systems";
import { stateHash } from "../hash";
import { TICKS_PER_DAY } from "../calendar";
import { generateMap } from "../worldgen";
import { checkSaveResume } from "../testing/guardado";
import { Biome, DEFAULT_SITE, Geology, type SiteParams } from "../world/site";
import { stoneAgeOf } from "../systems/stoneage";
import { SP_OYELEJOS, SP_ASCUANA } from "../systems/fauna";
import { HONDO_BLOB, HONDO_STREAM, ganchosEdades, oirEdades, type EventoEdad } from "../edades/api";
import { generarMapaHondo, generarBloqueHondo, genHondo } from "../worldgen-hondo";
import { capaDe, capaDeCriatura, marDe, nivelesDe, MAR_MIN, MAR_MAX, TIBIA_NIVELES } from "./capas";
import { hondoOf, BOCA_CARD_SOURCE, CRUJE_CARD_SOURCE, TIBIA_CARD_SOURCE, type Hondo } from "./index";
import { NIVELES_HOY, VANO, BOCA_R, ladoDe } from "../../content/hondo";

const W = 64, D = 56;
const SITE: SiteParams = { ...DEFAULT_SITE, seed: 77, geology: Geology.Ignea, elevation: 50 };

/** Una partida con el mapa de prueba hondo (los niveles de arriba son los de siempre; debajo, por capa). */
function partidaHonda(dificultad?: "calmo" | "clasico" | "caotico", seed = 3): { sim: Sim; h: Hondo; oidos: EventoEdad[] } {
  const sim = new Sim({ w: W, h: W, d: D, seed, colonists: 4, site: SITE });
  ponerMapaHondo(sim, seed);
  registerSystems(sim, { dificultad, world: false });
  const oidos: EventoEdad[] = [];
  oirEdades(sim, (e) => oidos.push(e));
  return { sim, h: hondoOf(sim)!, oidos };
}
function ponerMapaHondo(sim: Sim, seed: number): void {
  const m = generarMapaHondo(W, W, D, seed, SITE);
  sim.map.tiles.set(m.tiles);
  sim.map.mats.set(m.mats);
}

/** La primera casilla de roca del nivel z que cumple `f`. */
function buscar(m: GameMap, z: number, f: (i: number) => boolean): number {
  for (let y = 3; y < m.h - 3; y++)
    for (let x = 3; x < m.w - 3; x++) {
      const i = m.idx(x, y, z);
      if (f(i)) return i;
    }
  return -1;
}
/** Cava la casilla como lo hace el trabajo de excavar (setTile y el digHook encadenado). */
function cavar(sim: Sim, i: number, a = 0): void {
  const t = sim.map.tiles[i];
  const mat = sim.map.mats[i];
  sim.map.setTile(i, Tile.Open);
  sim.map.clearMark(i);
  systemsState(sim)!.digHook?.(t, a, i, mat);
}

describe("10f · las capas", () => {
  it("capaDe con el mar del lugar y el mar entre 44 y 52", () => {
    expect(capaDe(0)).toBe("roca_alta");
    expect(capaDe(6)).toBe("caverna_alta");
    expect(capaDe(16)).toBe("caverna_media");
    expect(capaDe(24)).toBe("caverna_honda");
    expect(capaDe(30)).toBe("caverna_honda");
    expect(capaDe(31)).toBe("roca_honda");
    expect(capaDe(47, 47)).toBe("mar_de_brasa");
    expect(capaDe(51, 47)).toBe("fundido");
    for (const geology of [Geology.Sedimentaria, Geology.Ignea, Geology.Metamorfica, Geology.Caliza])
      for (let elevation = 0; elevation <= 100; elevation += 5) {
        const mar = marDe({ geology, elevation });
        expect(mar).toBeGreaterThanOrEqual(MAR_MIN);
        expect(mar).toBeLessThanOrEqual(MAR_MAX);
      }
    expect(marDe({ geology: Geology.Ignea, elevation: 0 })).toBe(MAR_MIN);
    expect(marDe({ geology: Geology.Caliza, elevation: 100 })).toBe(MAR_MAX);
    expect(nivelesDe("caverna_honda", 47, 56)).toEqual([24, 30]);
    expect(nivelesDe("roca_honda", 47, 56)).toEqual([31, 46]);
    expect(nivelesDe("fundido", 47, 56)).toEqual([51, 55]);
    expect(capaDeCriatura(SP_OYELEJOS, 47, 56)).toEqual([24, 30]);
    expect(capaDeCriatura(SP_ASCUANA, 47, 56)).toEqual([24, 46]);
    expect(ladoDe(1, 1, 60, 60)).toBe("al noroeste");
    expect(ladoDe(30, 30, 60, 60)).toBe("en el medio");
    expect(ladoDe(59, 30, 60, 60)).toBe("al este");
  });
});

describe("10f · el generador por capa (mapa de prueba 64 × 64 × 56)", () => {
  const m = generarMapaHondo(W, W, D, 3, SITE);
  const mar = marDe(SITE);
  const plano = W * W;
  const cuenta = (z: number, f: (i: number) => boolean) => {
    let n = 0;
    for (let i = z * plano; i < (z + 1) * plano; i++) if (f(i)) n++;
    return n;
  };

  it("los niveles de arriba son exactamente los del generador de hoy", () => {
    const hoy = generateMap(W, W, NIVELES_HOY, 3, SITE);
    expect(m.tiles.subarray(0, NIVELES_HOY * plano)).toEqual(hoy.tiles);
    expect(m.mats.subarray(0, NIVELES_HOY * plano)).toEqual(hoy.mats);
  });

  it("cada capa trae lo suyo: cavernas abiertas, menas raras, roca tibia, Mar de Brasa y piedra fundida", () => {
    const abierto = (z: number) => cuenta(z, (i) => m.tiles[i] === Tile.Open || m.tiles[i] === Tile.Fungus || m.tiles[i] === Tile.Water) / plano;
    expect(abierto(27)).toBeGreaterThan(0.3); // caverna honda, nivel central
    expect(abierto(16)).toBeGreaterThan(0.15); // caverna media
    expect(abierto(35)).toBe(0); // roca honda: maciza
    expect(abierto(21)).toBe(0); // roca honda alta
    let iman = 0, gris = 0;
    for (let z = 31; z < mar; z++) {
      iman += cuenta(z, (i) => m.mats[i] === Mat.PiedraIman);
      gris += cuenta(z, (i) => m.mats[i] === Mat.CobreGris);
    }
    expect(iman).toBeGreaterThan(50);
    expect(gris).toBeGreaterThan(50);
    // Arriba de la roca honda no hay piedra imán (solo se encuentra bajando).
    for (let z = NIVELES_HOY; z < 31; z++) expect(cuenta(z, (i) => m.mats[i] === Mat.PiedraIman)).toBe(0);
    // La roca tibia: negra (roca de brasa) los dos niveles encima del mar.
    for (let z = mar - TIBIA_NIVELES; z < mar; z++) expect(cuenta(z, (i) => m.tiles[i] === Tile.Rock && m.mats[i] === Mat.RocaBrasa) / plano).toBeGreaterThan(0.9);
    expect(cuenta(mar - TIBIA_NIVELES - 1, (i) => m.mats[i] === Mat.RocaBrasa)).toBe(0);
    // El mar: brasa con islas en su primer nivel; debajo, todo brasa.
    const brasa = cuenta(mar, (i) => m.tiles[i] === Tile.Brasa) / plano;
    expect(brasa).toBeGreaterThan(0.5);
    expect(brasa).toBeLessThan(1);
    for (let z = mar + 1; z < D; z++) expect(cuenta(z, (i) => m.tiles[i] === Tile.Brasa)).toBe(plano);
    // Nada de brasa en los niveles de arriba.
    for (let z = 0; z < mar; z++) expect(cuenta(z, (i) => m.tiles[i] === Tile.Brasa)).toBe(0);
  });

  it("cada bloque sale solo de su posición (el generador por bloque de la 6c-3) y el lugar cambia el mar", () => {
    const g = genHondo(W, W, D, 3, SITE);
    const b = new GameMap(W, W, D);
    for (const [bx, by, z] of [[16, 32, 27], [48, 0, 40], [0, 16, mar]] as const) {
      generarBloqueHondo(b, g, bx, by, bx + 16, by + 16, z);
      for (let y = by; y < by + 16; y++)
        for (let x = bx; x < bx + 16; x++) {
          const i = m.idx(x, y, z);
          expect(b.tiles[i]).toBe(m.tiles[i]);
          expect(b.mats[i]).toBe(m.mats[i]);
        }
    }
    const caliza = generarMapaHondo(32, 32, D, 3, { ...SITE, geology: Geology.Caliza, biome: Biome.Pradera, elevation: 100 });
    const marC = marDe({ geology: Geology.Caliza, elevation: 100 });
    expect(marC).toBeGreaterThan(mar);
    expect(caliza.tiles[caliza.idx(10, 10, mar)]).not.toBe(Tile.Brasa);
    expect(caliza.tiles[caliza.idx(10, 10, marC + 1)]).toBe(Tile.Brasa);
  });
});

describe("10f · perezoso: la partida de hoy no cambia", () => {
  it("sin niveles hondos no se instala: ni bloque, ni flujo, ni gancho, y el stateHash es el mismo", () => {
    const corre = (hondo?: false) => {
      const sim = new Sim({ w: 40, h: 40, d: NIVELES_HOY, seed: 9, colonists: 5 });
      registerSystems(sim, { hondo });
      for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
      return sim;
    };
    const a = corre();
    const b = corre(false);
    expect(hondoOf(a)).toBeUndefined();
    expect(ganchosEdades(a).hondo).toBeNull();
    expect(a.saveHooks.has(HONDO_BLOB)).toBe(false);
    expect(a.rngs.has(HONDO_STREAM)).toBe(false);
    expect(stateHash(a)).toBe(stateHash(b));
  });

  it("{ hondo: false } lo apaga también en un mapa hondo", () => {
    const sim = new Sim({ w: 32, h: 32, d: D, seed: 1, colonists: 2, site: SITE });
    registerSystems(sim, { hondo: false, world: false });
    expect(hondoOf(sim)).toBeUndefined();
  });
});

describe("10f · lo hondo en un mapa de prueba", () => {
  it("la primera galería de la caverna honda: momento, crónica, hondo:abierto y el oyelejos en su capa", () => {
    const { sim, h, oidos } = partidaHonda();
    expect(ganchosEdades(sim).hondo).toBe(h);
    expect(h.capa(27)).toBe("caverna_honda");
    expect(h.abiertoHasta()).toBe(-1);
    cavar(sim, buscar(sim.map, 5, (i) => sim.map.tiles[i] === Tile.Rock));
    expect(sim.saveHooks.has(HONDO_BLOB)).toBe(false); // cavar arriba es lo de siempre
    const i = buscar(sim.map, 25, (j) => sim.map.tiles[j] === Tile.Rock);
    cavar(sim, i);
    expect(h.abiertoHasta()).toBe(25);
    expect(sim.saveHooks.has(HONDO_BLOB)).toBe(true);
    const ab = oidos.filter((e) => e.k === "hondo:abierto");
    expect(ab).toHaveLength(1);
    expect(ab[0].causa).toContain("caverna honda");
    expect((sim.cronica?.count({ prefijo: "edad:hondo:caverna_honda" }) ?? 0) > 0).toBe(true);
    const f = stoneAgeOf(sim)!.fauna;
    expect(f.countOf(SP_OYELEJOS)).toBe(1);
    let pos = -1;
    for (let k = 0; k < f.cap; k++) if (f.species[k] === SP_OYELEJOS) pos = f.pos[k];
    expect(h.capa(sim.map.zOf(pos))).toBe("caverna_honda");
    expect(sim.rngs.has(HONDO_STREAM)).toBe(true);
    // Otra galería más honda en la misma capa no repite nada.
    cavar(sim, buscar(sim.map, 26, (j) => sim.map.tiles[j] === Tile.Rock));
    expect(oidos.filter((e) => e.k === "hondo:abierto")).toHaveLength(1);
  });

  it("la roca tibia avisa antes de picar: sin confirmar no se marca; 'Picar igual' la marca", () => {
    const { sim, h, oidos } = partidaHonda();
    const m = sim.map;
    const z = h.mar - 1;
    const i = buscar(m, z, (j) => m.tiles[j] === Tile.Rock && m.tiles[j + W * W] === Tile.Brasa);
    expect(i).toBeGreaterThanOrEqual(0);
    expect(h.tibia(i)).toBe(true);
    expect(h.toca(i)).toBe(true);
    // Dos niveles más arriba de la brasa también está tibia, pero no la toca.
    const k = buscar(m, h.mar - 2, (j) => m.tiles[j] === Tile.Rock && h.tibia(j));
    expect(h.toca(k)).toBe(false);
    // Tres niveles arriba ya no está tibia.
    expect(buscar(m, h.mar - 3, (j) => h.tibia(j))).toBe(-1);
    sim.apply({ type: "designate", x0: m.xOf(i), y0: m.yOf(i), x1: m.xOf(i), y1: m.yOf(i), z, mark: Mark.Dig });
    expect(m.marks[i]).toBe(Mark.None);
    const card = sim.cards.find((c) => c.source === TIBIA_CARD_SOURCE)!;
    expect(card.title).toBe("La roca está tibia");
    expect(card.text).toContain(`nivel ${z}`);
    expect(oidos.some((e) => e.k === "brasa:cerca")).toBe(true);
    sim.apply({ type: "choose", card: card.id, option: 1 });
    expect(m.marks[i]).toBe(Mark.Dig);
    expect(h.ok.has(i)).toBe(true);
    // Lo que la colonia marca sola en la roca tibia se quita en la pasada de la hora y espera la carta.
    const j = buscar(m, z, (q) => q !== i && m.tiles[q] === Tile.Rock && h.tibia(q));
    m.setMark(j, Mark.Dig);
    h.abierto = z;
    h.hora();
    expect(m.marks[j]).toBe(Mark.None);
    expect(h.ask.some(([q]) => q === j)).toBe(true);
    // "Dejar la roca": no se pica.
    const c2 = sim.cards.find((c) => c.source === TIBIA_CARD_SOURCE)!;
    sim.apply({ type: "choose", card: c2.id, option: 0 });
    expect(m.marks[j]).toBe(Mark.None);
    expect(h.ok.has(j)).toBe(false);
  });

  it("la boca: la brasa sube a los días del aviso si no se tapa; tapada, queda del otro lado", () => {
    for (const tapar of [false, true]) {
      const { sim, h } = partidaHonda("clasico");
      const m = sim.map;
      const z = h.mar - 1;
      const i = buscar(m, z, (j) => m.tiles[j] === Tile.Rock && m.tiles[j + W * W] === Tile.Brasa && m.tiles[j - 1] === Tile.Rock);
      // Una galería de prueba junto a la boca.
      for (let dx = 1; dx <= 3; dx++) {
        m.setTile(i - dx, Tile.Open);
      }
      h.confirmar(i);
      cavar(sim, i);
      const card = sim.cards.find((c) => c.source === BOCA_CARD_SOURCE)!;
      expect(card.text).toContain("5 días"); // clásico: brasaAvisoDias 5
      expect(h.bocas).toHaveLength(1);
      if (tapar) {
        sim.stock.stone = 10;
        sim.apply({ type: "choose", card: card.id, option: 0 });
        expect(m.tiles[i]).toBe(Tile.Rock);
        expect(m.mats[i]).toBe(Mat.RocaBrasa);
        expect(h.bocas).toHaveLength(0);
        continue;
      }
      sim.apply({ type: "choose", card: card.id, option: 1 });
      (sim as { tick: number }).tick = h.bocas[0].vence;
      h.hora();
      expect(m.tiles[i]).toBe(Tile.Brasa);
      for (let dx = 1; dx <= BOCA_R; dx++) expect(m.tiles[i - dx]).toBe(Tile.Brasa);
      expect(m.tiles[i - 3]).toBe(Tile.Open); // fuera del radio
      expect(h.bocas).toHaveLength(0);
      expect((sim.cronica?.count({ prefijo: "edad:hondo:boca" }) ?? 0) > 0).toBe(true);
    }
  });

  it("la mina que cruje: un vano ancho sin pilar cruje con carta; apuntalado, aguanta; sin pilar, el techo cae", () => {
    for (const caso of ["pilar", "cae", "senal"] as const) {
      const { sim, h, oidos } = partidaHonda(caso === "senal" ? "caotico" : "clasico");
      const m = sim.map;
      const z = 35;
      const x0 = 20, y0 = 20;
      const celdas: number[] = [];
      for (let y = y0; y < y0 + VANO; y++) for (let x = x0; x < x0 + VANO; x++) celdas.push(m.idx(x, y, z));
      for (const c of celdas.slice(0, -1)) {
        m.setTile(c, Tile.Open);
      }
      expect(h.crujidos).toHaveLength(0);
      cavar(sim, celdas[celdas.length - 1]);
      expect(h.crujidos).toHaveLength(1);
      expect(oidos.filter((e) => e.k === "mina:cruje")).toHaveLength(1);
      const centro = m.idx(x0 + 2, y0 + 2, z);
      expect(h.crujidos[0].c).toBe(centro);
      const card = sim.cards.find((c) => c.source === CRUJE_CARD_SOURCE);
      if (caso === "senal") {
        expect(card).toBeUndefined(); // desquiciado: solo la señal
        expect(sim.log.some((l) => l.includes("cruje"))).toBe(true);
        continue;
      }
      expect(card!.title).toBe("La montaña cruje");
      if (caso === "pilar") {
        sim.stock.stone = 10;
        sim.apply({ type: "choose", card: card!.id, option: 0 });
        expect(m.tiles[centro]).toBe(Tile.Rock);
        expect(h.crujidos).toHaveLength(0);
        expect(sim.stock.stone).toBe(8);
        continue;
      }
      sim.apply({ type: "choose", card: card!.id, option: 1 });
      (sim as { tick: number }).tick = h.crujidos[0].vence;
      h.hora();
      expect(m.tiles[centro]).toBe(Tile.Rock);
      expect(m.tiles[m.idx(x0 + 1, y0 + 1, z)]).toBe(Tile.Rock);
      expect(m.tiles[m.idx(x0, y0, z)]).toBe(Tile.Open);
      expect((sim.cronica?.count({ prefijo: "edad:hondo:derrumbe" }) ?? 0) > 0).toBe(true);
    }
  });

  it("al llegar a la roca tibia llegan ascuanas junto al calor", () => {
    const { sim, h, oidos } = partidaHonda();
    const z = h.mar - TIBIA_NIVELES;
    cavar(sim, buscar(sim.map, z, (j) => sim.map.tiles[j] === Tile.Rock));
    expect(oidos.some((e) => e.k === "brasa:cerca")).toBe(true);
    const f = stoneAgeOf(sim)!.fauna;
    expect(f.countOf(SP_ASCUANA)).toBe(2);
    for (let k = 0; k < f.cap; k++) if (f.species[k] === SP_ASCUANA) {
      const zk = sim.map.zOf(f.pos[k]);
      expect(zk >= 24 && zk < h.mar).toBe(true);
    }
    expect(h.criaturas & 2).toBe(2);
  });

  it("guardar y seguir es igual a no guardar, con una boca y un crujido pendientes", () => {
    const r = checkSaveResume({
      sim: { w: W, h: W, d: D, seed: 3, colonists: 4, site: SITE },
      register: { dificultad: "caotico", world: false },
      setup: (sim) => {
        ponerMapaHondo(sim, 3);
        const h = hondoOf(sim)!;
        const m = sim.map;
        const i = buscar(m, h.mar - 1, (j) => m.tiles[j] === Tile.Rock && m.tiles[j + W * W] === Tile.Brasa && m.tiles[j - 1] === Tile.Rock);
        m.setTile(i - 1, Tile.Open);
        h.confirmar(i);
        cavar(sim, i);
        for (let y = 20; y < 25; y++) for (let x = 20; x < 25; x++) m.setTile(m.idx(x, y, 35), Tile.Open);
        cavar(sim, m.idx(20, 20, 35)); // el vano ya abierto: el gancho lo mira
      },
      ticks: TICKS_PER_DAY + 300,
      saves: [200, 900],
      every: 50,
    });
    expect(r.diverged).toBeNull();
  });
});
