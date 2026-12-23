import { describe, expect, it } from "vitest";
import { Tile } from "../core/map";
import { mallarBloque, type Mapa3 } from "./malla";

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
