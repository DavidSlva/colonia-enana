import { describe, expect, it } from "vitest";
import { GameMap, Mark, Tile, TILE_LOG_SIZE, VISTA_LOG_SIZE } from "../core/map";
import { TresEstado, anotarCambios, elegirBloques, tresFoto } from "./tres-worker";
import { TRES_GRABADA, TRES_LOSA, TRES_MARCO, TRES_PULIDA } from "../core/protocol";

const vacio = () => new Int16Array(0);
const foto = (st: TresEstado, g: GameMap) => tresFoto(st, g, () => 0, new Int16Array(0), 9, 4, vacio, vacio);

describe("vista 3D: la foto por bloques (solo lo que cambió)", () => {
  it("la primera foto manda todos los bloques y después solo el que cambió", () => {
    const g = new GameMap(32, 32, 2);
    const st = new TresEstado();
    expect(foto(st, g).bloques.length).toBe(8);
    expect(foto(st, g).bloques.length).toBe(0);
    g.setTile(g.idx(20, 3, 1), Tile.Stair);
    const f3 = foto(st, g);
    expect(Array.from(f3.bloques)).toEqual([4 + 1]); // z = 1, by = 0, bx = 1
    expect(f3.tiles[3 * 16 + 4]).toBe(Tile.Stair);
  });

  it("muros de verdad: el muro levantado viaja con su bloque (y sin muros no va el arreglo)", () => {
    const g = new GameMap(32, 32, 2);
    const st = new TresEstado();
    const muros = new Set<number>();
    const f0 = tresFoto(st, g, () => 0, new Int16Array(0), 9, 4, vacio, vacio, muros);
    expect(f0.muros).toBeUndefined();
    const i = g.idx(20, 3, 0);
    g.setTile(i, Tile.Rock);
    muros.add(i);
    muros.add(g.idx(5, 5, 0)); // un muro que ya no es roca (derrumbe): no va
    const f = tresFoto(st, g, () => 0, new Int16Array(0), 9, 4, vacio, vacio, muros);
    expect(Array.from(f.bloques)).toEqual([1]);
    expect(f.muros?.[3 * 16 + 4]).toBe(1);
    expect(f.muros?.reduce((a, b) => a + b, 0)).toBe(1);
  });

  it("muros, parte 3: la losa viaja con su era (TRES_LOSA + era), también la que no cambia el material, y se reenvía al cambiar de era", () => {
    const g = new GameMap(32, 32, 2);
    const st = new TresEstado();
    const muros = new Set<number>(), losas = new Map<number, [number, number]>();
    const i = g.idx(20, 3, 1);
    g.setTile(i, Tile.Open);
    let ver = 0;
    const f = (era = 0) => tresFoto(st, g, () => 0, new Int16Array(0), 9, 4, vacio, vacio, muros, era, losas, ver);
    expect(f().muros).toBeUndefined();
    // Losa de "piedra suelta": no toca el material, solo sube la versión de Construir.
    losas.set(i, [0, 0]);
    ver++;
    const f1 = f();
    expect(Array.from(f1.bloques)).toEqual([5]);
    expect(f1.muros?.[3 * 16 + 4]).toBe(TRES_LOSA);
    expect(f().bloques.length).toBe(0);
    // Otra era: el bloque va de nuevo, con el valor de esa era.
    const f2 = f(3);
    expect(Array.from(f2.bloques)).toEqual([5]);
    expect(f2.muros?.[3 * 16 + 4]).toBe(TRES_LOSA + 3);
    // Quitada (sin cambiar el material): el bloque va sin ella.
    losas.delete(i);
    ver++;
    const f3 = f(3);
    expect(Array.from(f3.bloques)).toEqual([5]);
    expect(f3.muros).toBeUndefined();
  });

  it("muros, parte 5: cada muro y losa con su era (Construir.eraDe); renovar se reenvía al subir la versión", () => {
    const g = new GameMap(32, 32, 2);
    const st = new TresEstado();
    const muros = new Set<number>(), losas = new Map<number, [number, number]>(), eras = new Map<number, number>();
    const a = g.idx(20, 3, 0), b = g.idx(3, 3, 0), l = g.idx(21, 3, 0);
    let ver = 0;
    const f = () => tresFoto(st, g, () => 0, new Int16Array(0), 9, 4, vacio, vacio, muros, eras, losas, ver);
    f(); // la primera foto manda todo
    g.setTile(a, Tile.Rock);
    g.setTile(b, Tile.Rock);
    muros.add(a); muros.add(b);
    losas.set(l, [0, 0]);
    eras.set(a, 2);
    ver++;
    const f0 = f();
    expect(Array.from(f0.bloques)).toEqual([0, 1]);
    expect(f0.muros?.[3 * 16 + 3]).toBe(1); // sin era: la Piedra Viva
    expect(f0.muros?.[256 + 3 * 16 + 4]).toBe(3); // 1 + era 2
    expect(f0.muros?.[256 + 3 * 16 + 5]).toBe(TRES_LOSA);
    expect(f().bloques.length).toBe(0);
    // Renovado (la casilla no cambia): con la misma versión no va; al subirla va solo su bloque.
    eras.set(b, 3);
    expect(f().bloques.length).toBe(0);
    ver++;
    const f1 = f();
    expect(Array.from(f1.bloques)).toEqual([0]);
    expect(f1.muros?.[3 * 16 + 3]).toBe(4);
    // Volver a la era única (número) reenvía todo con esa era.
    const f2 = tresFoto(st, g, () => 0, new Int16Array(0), 9, 4, vacio, vacio, muros, 1, losas, ver);
    expect(Array.from(f2.bloques)).toEqual([0, 1]);
    expect(f2.muros?.[256 + 3 * 16 + 4]).toBe(2);
  });

  it("muros, parte 4: lo pulido, lo grabado y la boca de una sala viajan en sus bits, bajo tierra, y se reenvían al cambiar", () => {
    const g = new GameMap(32, 32, 2);
    const st = new TresEstado();
    const pared = g.idx(19, 3, 1), boca = g.idx(20, 3, 1), arriba = g.idx(5, 5, 0);
    g.setTile(pared, Tile.Rock);
    g.setTile(boca, Tile.Open);
    g.setTile(arriba, Tile.Rock);
    const pulidas = new Map<number, number>(), grabados = new Map<number, { t: number }>();
    let puertas: number[] = [], ver = 0, cava = 0;
    const f = () => tresFoto(st, g, () => 0, new Int16Array(0), 9, 4, vacio, vacio, undefined, 0, undefined, ver, { pulidas, grabados, puertas }, cava);
    expect(f().muros).toBeUndefined();
    pulidas.set(pared, Tile.Rock);
    grabados.set(pared, { t: Tile.Rock });
    pulidas.set(arriba, Tile.Rock); // en la superficie: sigue con el acabado instanciado
    ver++;
    const f1 = f();
    expect(Array.from(f1.bloques)).toEqual([5]);
    expect(f1.muros?.[3 * 16 + 3]).toBe(TRES_PULIDA | TRES_GRABADA);
    expect(f().bloques.length).toBe(0);
    puertas = [boca];
    cava++;
    const f2 = f();
    expect(Array.from(f2.bloques)).toEqual([5]);
    expect(f2.muros?.[3 * 16 + 4]).toBe(TRES_MARCO);
    // Sin grabado: queda pulida y el bloque va de nuevo.
    grabados.delete(pared);
    ver++;
    expect(f().muros?.[3 * 16 + 3]).toBe(TRES_PULIDA);
    // Picada (ya no es roca): sin bits aunque siga en la lista.
    g.setTile(pared, Tile.Open);
    expect(f().muros?.[3 * 16 + 3] ?? 0).toBe(0);
  });

  it("las marcas (poner y borrar) y los materiales cambiados llegan sin huella", () => {
    const g = new GameMap(32, 32, 2);
    const st = new TresEstado();
    foto(st, g);
    g.setMark(g.idx(3, 20, 0), Mark.Dig);
    let f = foto(st, g);
    expect(Array.from(f.bloques)).toEqual([2]);
    expect(f.marks[4 * 16 + 3]).toBe(Mark.Dig);
    g.clearMark(g.idx(3, 20, 0));
    f = foto(st, g);
    expect(Array.from(f.bloques)).toEqual([2]);
    expect(f.marks[4 * 16 + 3]).toBe(0);
    // Poner la misma marca otra vez no anota nada.
    g.setMark(g.idx(3, 20, 0), Mark.None);
    expect(foto(st, g).bloques.length).toBe(0);
    g.setMat(g.idx(31, 31, 1), 7);
    f = foto(st, g);
    expect(Array.from(f.bloques)).toEqual([7]);
    expect(f.mats[15 * 16 + 15]).toBe(7);
  });

  it("solo los niveles pedidos; lo de los otros queda pendiente hasta que se pidan", () => {
    const g = new GameMap(32, 32, 6);
    const st = new TresEstado();
    st.pedir(0, 1);
    let f = foto(st, g);
    expect(f.bloques.length).toBe(8);
    expect(f.pendientes).toBe(0);
    g.setTile(g.idx(1, 1, 4), Tile.Open);
    expect(foto(st, g).bloques.length).toBe(0);
    st.pedir(3, 5);
    f = foto(st, g);
    expect(f.bloques.length).toBe(12); // los tres niveles nunca mandados (el cambio del 4 va con ellos)
    expect(f.bloques[0]).toBe(3 * 4);
  });

  it("con tope por foto, lo cercano al centro va primero y el resto en las siguientes", () => {
    const g = new GameMap(128, 128, 1);
    const st = new TresEstado();
    st.pedir(0, 0, 120, 120);
    anotarCambios(st, g);
    const ids = elegirBloques(st, g, 4);
    expect(Array.from(ids).sort((a, b) => a - b)).toEqual([54, 55, 62, 63]); // la esquina de (120, 120)
    const f = foto(st, g);
    expect(f.bloques.length).toBe(60);
    expect(f.pendientes).toBe(0);
  });

  it("si un registro se desborda o el mapa es otro, se manda todo otra vez", () => {
    const g = new GameMap(32, 32, 1);
    const st = new TresEstado();
    foto(st, g);
    for (let k = 1; k <= VISTA_LOG_SIZE + 1; k++) g.setMark(0, k % 2 ? Mark.Dig : Mark.None);
    expect(foto(st, g).bloques.length).toBe(4);
    for (let k = 0; k <= TILE_LOG_SIZE; k++) g.setTile(0, k % 2 ? Tile.Open : Tile.Rock);
    expect(foto(st, g).bloques.length).toBe(4);
    expect(foto(st, new GameMap(32, 32, 1)).bloques.length).toBe(4);
  });
});

describe("vista 3D: el registro de marcas no cambia la partida", () => {
  it("mirar en 3D, guardar y seguir es igual a no mirar ni guardar (stateHash)", async () => {
    const { Sim } = await import("../core/sim");
    const { registerSystems } = await import("../core/systems");
    const { saveSim, loadSim } = await import("../core/save");
    const { stateHash } = await import("../core/hash");
    const nueva = () => {
      const s = new Sim({ w: 48, h: 48, d: 4, seed: 11, colonists: 6 });
      registerSystems(s, { events: false });
      return s;
    };
    const a = nueva(), b = nueva();
    const ordenes = (s: InstanceType<typeof Sim>) => {
      s.apply({ type: "designate", x0: 20, y0: 20, x1: 24, y1: 22, z: 1, mark: Mark.Dig });
      s.apply({ type: "designate", x0: 22, y0: 21, x1: 22, y1: 21, z: 0, mark: Mark.Stair });
    };
    ordenes(a); ordenes(b);
    const st = new TresEstado();
    const mirar = (s: InstanceType<typeof Sim>) => tresFoto(st, s.map, (id) => s.agents.pos[id], new Int16Array(0), 9, 4, vacio, vacio);
    for (let t = 0; t < 600; t++) {
      a.step(); b.step();
      if (t % 7 === 0) mirar(a);
    }
    expect(a.map.vistaSeq).toBeGreaterThan(0);
    expect(stateHash(a)).toBe(stateHash(b));
    const c = loadSim(saveSim(a));
    registerSystems(c, { events: false });
    expect(c.map.vistaSeq).toBe(0); // el registro no se guarda
    expect(stateHash(c)).toBe(stateHash(a));
    for (let t = 0; t < 600; t++) {
      a.step(); b.step(); c.step();
      if (t % 5 === 0) { mirar(a); mirar(c); }
    }
    expect(stateHash(a)).toBe(stateHash(b));
    expect(stateHash(c)).toBe(stateHash(b));
  });
});
