import { describe, expect, it } from "vitest";
import { Tile } from "../core/map";
import { mallarBloque, mallarRegion, type Mapa3 } from "./malla";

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
    // Bordes + paredes del hueco + losa (no hay nivel debajo). Muros, parte 4 ("Salas bajo tierra"): cada pared de roca
    // viva va en facetas, 8 triángulos en alto (4 cuadriláteros de esta cuenta) y 4 en bajo; antes, 2 (un cuadrilátero).
    expect(quads(b.opaca.idx.length)).toBe(64 + 4 * 4 + 5);
    expect(quads(mallarRegion(m, 0, 0, 16, 16, 1, [], "bajo").opaca.idx.length)).toBe(64 + 4 * 2 + 5);
    for (const v of b.opaca.pos) expect(Number.isFinite(v)).toBe(true);
  });

  it("sin damero: dos casillas de pasto vecinas comparten el color de sus esquinas", () => {
    const m = mapa();
    for (let i = 0; i < 256; i++) { m.mats[i] = 29; m.mats[256 + i] = 23; } // hierba sobre tierra negra
    // La casilla (6, 5) de hierba seca y la (5, 5) de hierba: la esquina compartida mezcla las dos.
    m.mats[5 * 16 + 6] = 25; // arena
    const b = mallarRegion(m, 0, 0, 16, 16, 1);
    const P = b.arriba.pos, C = b.arriba.col;
    const porPunto = new Map<string, string>();
    let compartidas = 0;
    for (let v = 0; v < P.length / 3; v++) {
      const k = `${P[v * 3]}|${P[v * 3 + 2]}`, c = `${C[v * 3]},${C[v * 3 + 1]},${C[v * 3 + 2]}`;
      const antes = porPunto.get(k);
      if (antes !== undefined) { expect(c).toBe(antes); compartidas++; }
      else porPunto.set(k, c);
    }
    expect(compartidas).toBeGreaterThan(500);
  });

  it("matas de hierba solo con detalle alto (y en la superficie)", () => {
    const m = mapa();
    for (let i = 0; i < 256; i++) m.mats[i] = 29;
    const alto = mallarRegion(m, 0, 0, 16, 16, 1, [], "alto"), bajo = mallarRegion(m, 0, 0, 16, 16, 1, [], "bajo");
    expect(bajo.arriba.idx.length).toBe(256 * 6);
    expect(alto.arriba.idx.length).toBeGreaterThan(256 * 6);
    expect(alto.arriba.idx.length / 3 - 512).toBeLessThan(256 * 18); // a lo más ~2 matas de 9 triángulos por casilla
  });
});
