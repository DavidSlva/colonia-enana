import { describe, expect, it } from "vitest";
import { GameMap, Tile } from "../core/map";
import { mallarBloque, type Mapa3 } from "./malla";
import { TresEstado, tresFoto } from "../client/tres-worker";

const quads = (n: number) => n / 6;

function mapa(): Mapa3 {
  const w = 16, h = 16, d = 2;
  const tiles = new Uint8Array(w * h * d);
  tiles.fill(Tile.Rock, w * h); // z = 1 macizo; z = 0 abierto
  return { w, h, d, tiles, mats: new Uint8Array(w * h * d), marks: new Uint8Array(w * h * d) };
}

describe("prototipo 3D: mallado por caras visibles", () => {
  it("un nivel macizo bajo uno abierto: su techo, los bordes de la maqueta y las tapas del corte", () => {
    const m = mapa();
    const b = mallarBloque(m, 0, 0, 1);
    expect(quads(b.arriba.idx.length)).toBe(256);
    expect(quads(b.tapa.idx.length)).toBe(256);
    expect(quads(b.opaca.idx.length)).toBe(64); // 16 caras por borde del mapa
    expect(quads(mallarBloque(m, 0, 0, 0).opaca.idx.length)).toBe(0); // lo abierto sobre lo macizo no dibuja nada
  });

  it("una casilla excavada abre cuatro paredes y pone su suelo", () => {
    const m = mapa();
    m.tiles[16 * 16 + 5 * 16 + 5] = Tile.Open;
    const b = mallarBloque(m, 0, 0, 1);
    expect(quads(b.arriba.idx.length)).toBe(255);
    expect(quads(b.tapa.idx.length)).toBe(255);
    expect(quads(b.opaca.idx.length)).toBe(64 + 4 + 5); // bordes + paredes del hueco + losa (no hay nivel debajo)
    for (const v of b.opaca.pos) expect(Number.isFinite(v)).toBe(true);
  });
});

describe("prototipo 3D: bloques cambiados en el worker", () => {
  it("la primera foto manda todos los bloques y después solo el que cambió", () => {
    const g = new GameMap(32, 32, 2);
    const st = new TresEstado();
    const ag = new Int16Array(0);
    const f1 = tresFoto(st, g, () => 0, ag, 9, 4, [], []);
    expect(f1.bloques.length).toBe(8);
    const f2 = tresFoto(st, g, () => 0, ag, 9, 4, [], []);
    expect(f2.bloques.length).toBe(0);
    g.setTile(g.idx(20, 3, 1), Tile.Stair);
    const f3 = tresFoto(st, g, () => 0, ag, 9, 4, [], []);
    expect(Array.from(f3.bloques)).toEqual([4 + 1]); // z = 1, by = 0, bx = 1
    expect(f3.tiles[3 * 16 + 4]).toBe(Tile.Stair);
  });
});
