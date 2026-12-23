import { describe, expect, it } from "vitest";
import { Tile } from "../core/map";
import { Lotes } from "./lotes";
import { mallarBloque, mallarRegion, type Mapa3 } from "./malla";
import type { PiezaMalla } from "./modelos/api";

describe("vista 3D: lotes del terreno", () => {
  it("un bloque cambiado ensucia su lote, el vecino si está en el borde y los niveles de encima y de abajo", () => {
    const L = new Lotes(128, 128, 4, 32);
    L.sucio.fill(0);
    // Bloque (bx 1, by 0) del nivel 2: casillas 16..31 × 0..15, dentro del lote (0, 0); su borde x = 32 toca el lote (1, 0).
    const bw = 8, bh = 8;
    L.ensuciarBloque(2 * bw * bh + 0 * bw + 1);
    const sucios = [...L.sucio.keys()].filter((i) => L.sucio[i]).map((i) => L.de(i).join(","));
    expect(sucios.sort()).toEqual(["0,0,1", "0,0,2", "0,0,3", "1,0,1", "1,0,2", "1,0,3"].sort());
  });

  it("pendientes: solo los niveles pedidos y lo cercano al centro primero", () => {
    const L = new Lotes(128, 128, 3, 32);
    const p = L.pendientes(1, 1, 120, 120);
    expect(p.length).toBe(16);
    expect(L.de(p[0])).toEqual([3, 3, 1]);
    expect(L.de(p[p.length - 1])).toEqual([0, 0, 1]);
  });

  it("mallar un lote de 32×32 da lo mismo que sus cuatro bloques de 16×16 (mismas caras)", () => {
    const w = 64, h = 64, d = 3;
    const tiles = new Uint8Array(w * h * d);
    tiles.fill(Tile.Rock, w * h);
    for (let y = 10; y < 40; y++) for (let x = 5; x < 30; x++) tiles[(1 * h + y) * w + x] = Tile.Open; // una sala
    tiles[(0 * h + 12) * w + 12] = Tile.Stair;
    const m: Mapa3 = { w, h, d, tiles, mats: new Uint8Array(w * h * d), marks: new Uint8Array(w * h * d) };
    for (const z of [0, 1, 2]) {
      const lote = mallarRegion(m, 0, 0, 32, 32, z);
      const suma = { opaca: 0, tapa: 0, arriba: 0 };
      for (const [bx, by] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const b = mallarBloque(m, bx, by, z);
        suma.opaca += b.opaca.idx.length; suma.tapa += b.tapa.idx.length; suma.arriba += b.arriba.idx.length;
      }
      expect(lote.opaca.idx.length).toBe(suma.opaca);
      expect(lote.tapa.idx.length).toBe(suma.tapa);
      expect(lote.arriba.idx.length).toBe(suma.arriba);
      for (const k of lote.opaca.idx) expect(k).toBeLessThan(lote.opaca.pos.length / 3);
    }
  });

  it("una pieza del registro reemplaza la forma por defecto de su casilla", () => {
    const w = 16, h = 16, d = 2;
    const tiles = new Uint8Array(w * h * d);
    tiles.fill(Tile.Rock, w * h);
    tiles[3 * w + 3] = Tile.Stair;
    const m: Mapa3 = { w, h, d, tiles, mats: new Uint8Array(w * h * d), marks: new Uint8Array(w * h * d) };
    const sin = mallarRegion(m, 0, 0, 16, 16, 0).opaca.idx.length;
    let vista = "";
    const pieza: PiezaMalla = { clave: "prueba", tiles: [Tile.Stair], mallar: (c, a) => { vista = `${c.x},${c.y},${c.z}`; a.caja(c.x, c.piso, c.y, c.x + 1, c.piso + 1, c.y + 1, [200, 0, 0], 1); return true; } };
    const con = mallarRegion(m, 0, 0, 16, 16, 0, [pieza]).opaca.idx.length;
    expect(vista).toBe("3,3,0");
    expect(con).toBe(sin - 4 * 5 * 6 + 6); // la escalera por defecto: 4 cajas de 5 caras; la pieza: una cara
  });
});
