import { describe, expect, it } from "vitest";
import { Tile } from "../../core/map";
import { TRES_GRABADA, TRES_MARCO, TRES_PULIDA } from "../../core/protocol";
import { mallarRegion, type Mapa3 } from "../malla";
import { caraMuro, caraPulida, caraRoca, colorBloque, esBoca, FACETA_HONDO, marcoSala, type ArmadorTri, type CaraPared } from "./paredes";
import { sueloLosas } from "./pisos";

/** Un armador que cuenta triángulos y guarda los vértices de cada uno. */
function contador() {
  const v: number[][] = [];
  let tris = 0;
  const a = {
    quad: (px: number, py: number, pz: number, ux: number, uy: number, uz: number, vx: number, vy: number, vz: number) => {
      tris += 2;
      v.push([px, py, pz], [px + ux, py + uy, pz + uz], [px + vx, py + vy, pz + vz], [px + ux + vx, py + uy + vy, pz + uz + vz]);
    },
    quad4: (p0: readonly number[], p1: readonly number[], p2: readonly number[], p3: readonly number[]) => { tris += 2; v.push([...p0], [...p1], [...p2], [...p3]); },
    tri: (ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number) => { tris += 3 / 3; v.push([ax, ay, az], [bx, by, bz], [cx, cy, cz]); },
    caja: (_x0: number, _y0: number, _z0: number, _x1: number, _y1: number, _z1: number, _c: unknown, caras = 31) => { for (let k = 0; k < 5; k++) if (caras & (1 << k)) tris += 2; },
  };
  return { a: a as unknown as ArmadorTri, v, n: () => tris };
}
const cara = (sx: number, sz: number, hx: number, hz: number, nx: number, nz: number, z = 2): CaraPared => ({ sx, sz, hx, hz, nx, nz, Y: -z, z });
const GRIS: [number, number, number] = [110, 104, 98];

describe("muros, parte 4: salas bajo tierra (paredes.ts)", () => {
  it("triángulos por cara: roca 8 en alto y 4 en bajo; muro 3 hiladas (6 en bajo); pulida 12/8 y el friso grabado", () => {
    const t = (f: (a: ArmadorTri) => void) => { const c = contador(); f(c.a); return c.n(); };
    const f = cara(3, 4, 1, 0, 0, -1);
    expect(t((a) => caraRoca(a, f, GRIS, true))).toBe(8);
    expect(t((a) => caraRoca(a, f, GRIS, false))).toBe(4);
    expect(t((a) => caraMuro(a, f, GRIS, false))).toBe(6);
    const muroAlto = t((a) => caraMuro(a, f, GRIS, true));
    expect(muroAlto).toBeGreaterThan(6);
    expect(muroAlto).toBeLessThanOrEqual(40);
    const pul = (alto: boolean, grabada: boolean) => t((a) => caraPulida(a, f, GRIS, alto, false, false, grabada));
    expect(pul(true, false)).toBe(12);
    expect(pul(false, false)).toBe(8);
    expect(pul(true, true)).toBe(12 + 16);
    expect(pul(false, true)).toBe(8 + 8);
    // La esquina de afuera alarga zócalo y cornisa en esa punta (sin caras de más): se juntan con los de la cara vecina.
    const e = contador();
    caraPulida(e.a, f, GRIS, true, true, false, false);
    expect(e.n()).toBe(12);
    expect(Math.min(...e.v.map((p) => p[0]))).toBeLessThan(3 - 0.1);
    expect(Math.max(...e.v.map((p) => p[0]))).toBeCloseTo(4, 5);
  });

  it("la roca no se raja: el borde compartido de dos caras vecinas tiene los mismos puntos y las esquinas quedan fijas", () => {
    for (const alto of [true, false]) {
      const izq = contador(), der = contador();
      caraRoca(izq.a, cara(4, 7, 1, 0, 0, -1), GRIS, alto);
      caraRoca(der.a, cara(5, 7, 1, 0, 0, -1), GRIS, alto);
      const enBorde = (v: number[][]) => [...new Set(v.filter((p) => Math.abs(p[0] - 5) < 1e-6).map((p) => `${p[1].toFixed(5)},${p[2].toFixed(5)}`))].sort();
      expect(enBorde(izq.v)).toEqual(enBorde(der.v));
      expect(enBorde(izq.v)).toContain(`${(-2).toFixed(5)},${(7).toFixed(5)}`);
      expect(enBorde(izq.v)).toContain(`${(-1).toFixed(5)},${(7).toFixed(5)}`);
      // Todo queda en el plano de la cara o hundido hacia la roca (z ≥ 7), nunca sale al hueco.
      for (const p of izq.v) {
        expect(p[2]).toBeGreaterThanOrEqual(7 - 1e-6);
        expect(p[2]).toBeLessThanOrEqual(7 + FACETA_HONDO + 1e-6);
      }
    }
  });

  it("el bloque del muro levantado es más claro que su piedra", () => {
    const b = colorBloque(GRIS);
    expect(b[0] + b[1] + b[2]).toBeGreaterThan(GRIS[0] + GRIS[1] + GRIS[2] + 60);
  });

  it("el marco va solo en la boca de una sala (bit en casilla abierta con roca a los lados), y no quita el suelo", () => {
    const w = 8, n = w * w * 2;
    const m: Mapa3 = { w, h: w, d: 2, tiles: new Uint8Array(n), mats: new Uint8Array(n), marks: new Uint8Array(n), muro: new Uint8Array(n) };
    m.tiles.fill(Tile.Rock);
    const i = (x: number, y: number) => w * w + y * w + x;
    for (let y = 1; y <= 5; y++) m.tiles[i(4, y)] = Tile.Open; // un pasillo norte-sur
    const sin = mallarRegion(m, 0, 0, w, w, 1, [marcoSala, sueloLosas], "bajo").opaca.idx.length / 3;
    expect(esBoca(m, i(4, 3))).toBe(false);
    m.muro![i(4, 3)] = TRES_MARCO;
    expect(esBoca(m, i(4, 3))).toBe(true);
    const bajo = mallarRegion(m, 0, 0, w, w, 1, [marcoSala, sueloLosas], "bajo").opaca.idx.length / 3;
    const alto = mallarRegion(m, 0, 0, w, w, 1, [marcoSala, sueloLosas], "alto").opaca.idx.length / 3;
    const altoSin = (() => { m.muro![i(4, 3)] = 0; const r = mallarRegion(m, 0, 0, w, w, 1, [marcoSala, sueloLosas], "alto").opaca.idx.length / 3; m.muro![i(4, 3)] = TRES_MARCO; return r; })();
    expect(bajo - sin).toBe(18);
    expect(alto - altoSin).toBe(20);
    // En una roca, el mismo bit es "pulida": no hay marco.
    expect(esBoca(m, i(2, 2))).toBe(false);
  });

  it("en la malla: pulida y grabada cambian las paredes de la sala; arriba (z = 0) la roca sigue lisa", () => {
    const w = 8, n = w * w * 2;
    const m: Mapa3 = { w, h: w, d: 2, tiles: new Uint8Array(n), mats: new Uint8Array(n), marks: new Uint8Array(n), muro: new Uint8Array(n) };
    m.tiles.fill(Tile.Rock);
    const i = (x: number, y: number) => w * w + y * w + x;
    m.tiles[i(4, 4)] = Tile.Open;
    const tris = () => mallarRegion(m, 0, 0, w, w, 1, [], "alto").opaca.idx.length / 3;
    const viva = tris();
    m.muro![i(4, 3)] = TRES_PULIDA; // la pared del norte del hueco
    const pulida = tris();
    expect(pulida - viva).toBe(12 - 8);
    m.muro![i(4, 3)] = TRES_PULIDA | TRES_GRABADA;
    expect(tris() - pulida).toBe(16);
    m.muro![i(4, 3)] = 1; // muro levantado
    expect(tris()).toBeGreaterThan(viva);
  });
});
