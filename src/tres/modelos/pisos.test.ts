import { describe, expect, it } from "vitest";
import { Tile } from "../../core/map";
import { TRES_LOSA } from "../../core/protocol";
import { mallarRegion, type Mapa3 } from "../malla";
import type { Detalle, Emitir } from "./api";
import { colorPiedra, Corte, corteDeEra, juntaDe, losaEn, sueloLosas } from "./pisos";
import { colorDe } from "../colores";
import { emitirAcabado, PARTES_CONSTRUIR } from "./construir";
import { Escena } from "./inventario";

/** Un mapa de 12 × 12 × 2 de pasto sobre tierra, con losas en `celdas` (x, y) de `mat` y la era `era`. */
function plaza(celdas: [number, number][], mat: number, era: number): Mapa3 {
  const w = 12, n = w * w * 2;
  const m: Mapa3 = { w, h: w, d: 2, tiles: new Uint8Array(n), mats: new Uint8Array(n), marks: new Uint8Array(n), muro: new Uint8Array(n) };
  m.tiles.fill(Tile.Soil, w * w);
  m.mats.fill(29, 0, w * w);
  for (const [x, y] of celdas) { const i = y * w + x; m.mats[i] = mat; m.muro![i] = TRES_LOSA + era; }
  return m;
}
/** Triángulos que pone la pieza en (x, y) del nivel 0 (cada cara, dos). */
function trisEn(m: Mapa3, x: number, y: number, d: Detalle): number {
  let n = 0;
  const a = { caja: () => { n += 10; }, quad: () => { n += 2; } };
  const i = y * m.w + x;
  sueloLosas.mallar({ m, x, y, z: 0, i, tile: m.tiles[i], mat: m.mats[i], mark: 0, piso: 0, ruido: (k) => ((k * 7919 + x * 31 + y * 17) % 97) / 97, detalle: d }, a);
  return n;
}
const tris = (m: Mapa3, d: Detalle) => mallarRegion(m, 0, 0, m.w, m.h, 0, [sueloLosas], d).opaca.idx.length / 3;
const sola = (era: number, d: Detalle, celdas: [number, number][] = [[5, 5]]) => tris(plaza(celdas, 4, era), d) - tris(plaza([], 4, era), d);

describe("muros, parte 3: pisos y caminos", () => {
  it("el corte de cada era y el color real de cada piedra (nunca los 8 tonos fijos)", () => {
    expect([0, 1, 2, 3, 4, 8].map(corteDeEra)).toEqual([Corte.Lajas, Corte.Losas, Corte.Losas, Corte.Adoquin, Corte.Adoquin, Corte.Adoquin]);
    expect(colorPiedra(4)).toEqual(colorDe(Tile.Rock, 4)); // caliza clara
    expect(colorPiedra(8)).toEqual(colorDe(Tile.Rock, 8)); // basalto negro
    const caliza = colorPiedra(4), basalto = colorPiedra(8);
    expect(caliza[0] + caliza[1] + caliza[2]).toBeGreaterThan(2 * (basalto[0] + basalto[1] + basalto[2]));
    // Losa de "piedra suelta" (el material de antes era pasto): gris neutro, no verde.
    const s = colorPiedra(29);
    expect(Math.abs(s[1] - s[0])).toBeLessThan(15);
    // La junta: más oscura que la piedra.
    const j = juntaDe(7, 1), p = colorPiedra(7);
    expect(j[0]).toBeLessThan(p[0]);
  });

  it("solo en una casilla abierta con el dato de losa; sin él, nada (y el modelo instanciado sigue de respaldo)", () => {
    const m = plaza([[5, 5]], 7, 1);
    expect(losaEn(m, 5 * 12 + 5)).toBe(2);
    expect(losaEn(m, 5 * 12 + 6)).toBe(0);
    m.tiles[5 * 12 + 5] = Tile.Rock;
    expect(losaEn(m, 5 * 12 + 5)).toBe(0);
    // Respaldo: sin el dato emite la losa instanciada; con él, no (va en la malla).
    const losa = PARTES_CONSTRUIR.indexOf("losa");
    const cuenta = (conDato: boolean) => {
      const e = new Escena(8, 8);
      if (conDato) e.losaMalla(3, 3, 7, 1); else e.casilla(3, 3, Tile.Open, 7);
      let n = 0;
      const emitir: Emitir = (p) => { if (p === losa) n++; };
      emitirAcabado(emitir, e.foto(0, "bajo"), 3, 3, 0, 2, 7);
      return n;
    };
    expect(cuenta(false)).toBe(1);
    expect(cuenta(true)).toBe(0);
  });

  it("cuesta poco: en bajo, las caras de arriba (menos que la losa instanciada de antes, 40); en alto, con lados", () => {
    const filas: string[] = [];
    for (const [nombre, era] of [["lajas", 0], ["losas", 1], ["adoquín (sin cordón)", 3]] as const) {
      // Una casilla rodeada de losas (sin orilla): así se mide el medio de un piso.
      const tres: [number, number][] = [];
      for (let y = 4; y <= 6; y++) for (let x = 4; x <= 6; x++) tres.push([x, y]);
      const m = plaza(tres, 4, era);
      const medio = (d: Detalle) => trisEn(m, 5, 5, d);
      const a = medio("alto"), b = medio("bajo");
      filas.push(`${nombre}: ${a}/${b}`);
      expect(b, nombre).toBeLessThan(a);
      expect(b, nombre).toBeLessThanOrEqual(16);
      expect(a, nombre).toBeLessThanOrEqual(48);
    }
    // Adoquín suelto: cordón en los cuatro lados (en bajo, 4 triángulos por lado).
    const suelta = plaza([[5, 5]], 8, 3);
    const a = trisEn(suelta, 5, 5, "alto"), b = trisEn(suelta, 5, 5, "bajo");
    expect(sola(3, "bajo")).toBe(b);
    filas.push(`adoquín con cuatro cordones: ${a}/${b}`);
    expect(b).toBeLessThan(a);
    expect(b).toBeLessThanOrEqual(14 + 4 * 4);
    expect(a).toBeLessThanOrEqual(20 + 4 * 10);
    console.log(`[3D] pisos alto/bajo por casilla: ${filas.join(" · ")}`);
  });

  it("el cordón del adoquín va solo hacia el suelo sin losas: no entre losas ni contra un muro", () => {
    const quads = (m: Mapa3, x: number, y: number) => trisEn(m, x, y, "bajo") / 2;
    const fila: [number, number][] = [[4, 5], [5, 5], [6, 5]];
    const m = plaza(fila, 8, 3);
    const suelta = quads(plaza([[5, 5]], 8, 3), 5, 5);
    // En fila: el medio pierde los cordones del este y el oeste (2 cuadros cada uno); los extremos, uno.
    expect(quads(m, 5, 5)).toBe(suelta - 4);
    expect(quads(m, 4, 5)).toBe(suelta - 2);
    // Un muro al norte del medio: tampoco hacia él.
    m.tiles[4 * 12 + 5] = Tile.Rock;
    expect(quads(m, 5, 5)).toBe(suelta - 6);
  });

  it("bajo la losa, el suelo es la junta (sin triángulos de más)", () => {
    const con = plaza([[5, 5]], 8, 1);
    const sin = plaza([], 8, 1);
    const ma = mallarRegion(con, 0, 0, 12, 12, 1, [sueloLosas], "bajo"), mb = mallarRegion(sin, 0, 0, 12, 12, 1, [sueloLosas], "bajo");
    expect(ma.arriba.idx.length).toBe(mb.arriba.idx.length);
    // Algún vértice del suelo se oscureció (el basalto al 55 %).
    let distinto = false;
    for (let k = 0; k < ma.arriba.col.length; k++) if (ma.arriba.col[k] !== mb.arriba.col[k]) distinto = true;
    expect(distinto).toBe(true);
  });
});
