import { describe, expect, it } from "vitest";
import { Tile } from "../../core/map";
import { mallarRegion, type Mapa3 } from "../malla";
import type { Detalle } from "./api";
import { casasArriba, clasificar, estiloDe, ESTILOS, muroLevantado, puertaDe, TipoMuro, MURO_MIRA } from "./muros";
import { casasAbiertas, geometriaTecho, geometriaVentanas, PARTE_VENTANAS, PARTE_VENTANAS_ARRIBA, techos } from "./techos";
import { ventanasEncendidas } from "../aspecto";
import { trisDe } from "./geo";

/** Un pueblo de prueba como el de `demoConstruir("muros")`: tres casas, la muralla con cuatro pasos, la torre y el monumento. */
function pueblo(conMuros: boolean): Mapa3 {
  const w = 40, h = 40, n = w * h * 2;
  const m: Mapa3 = { w, h, d: 2, tiles: new Uint8Array(n), mats: new Uint8Array(n), marks: new Uint8Array(n), muro: conMuros ? new Uint8Array(n) : undefined };
  m.tiles.fill(Tile.Soil, w * h);
  m.mats.fill(29, 0, w * h);
  const muro = (x: number, y: number, mat: number) => {
    const i = y * w + x;
    m.tiles[i] = Tile.Rock;
    m.mats[i] = mat;
    if (m.muro) m.muro[i] = 1;
  };
  const cx = 20, cy = 20, R = 14;
  const casa = (x0: number, y0: number, mat: number, px: number, py: number) => {
    for (let y = y0; y <= y0 + 4; y++) for (let x = x0; x <= x0 + 4; x++) if ((x === x0 || x === x0 + 4 || y === y0 || y === y0 + 4) && !(x === px && y === py)) muro(x, y, mat);
  };
  casa(cx - 10, cy - 9, 7, cx - 8, cy - 5);
  casa(cx + 4, cy - 9, 4, cx + 6, cy - 5);
  casa(cx - 10, cy + 3, 1, cx - 6, cy + 5);
  const x0 = cx - R + 1, x1 = cx + R - 1, y0 = cy - R + 2, y1 = cy + R - 2;
  const enPaso = (k: number, a: number, b: number) => { const mid = (a + b) >> 1; return k >= mid - 1 && k < mid + 1; };
  for (let x = x0; x <= x1; x++) if (!enPaso(x, x0, x1)) { muro(x, y0, 7); muro(x, y1, 7); }
  for (let y = y0 + 1; y < y1; y++) if (!enPaso(y, y0, y1)) { muro(x0, y, 7); muro(x1, y, 7); }
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) muro(cx + 6 + x, cy + 5 + y, 8);
  muro(cx + 1, cy + 6, 4);
  return m;
}

const tris = (m: Mapa3, d: Detalle) => mallarRegion(m, 0, 0, m.w, m.h, 0, [muroLevantado], d).opaca.idx.length / 3;

describe("muros de verdad (partes 1 y 2)", () => {
  it("lee de la forma qué es cada muro: casa, muralla, torre y monumento", () => {
    const m = pueblo(true);
    expect(clasificar(m, 10, 13).tipo).toBe(TipoMuro.Casa); // pared oeste de la primera casa
    expect(clasificar(m, 12, 11).tipo).toBe(TipoMuro.Casa);
    expect(clasificar(m, 7, 20).tipo).toBe(TipoMuro.Muro); // la muralla
    expect(clasificar(m, 27, 26).tipo).toBe(TipoMuro.Torre);
    const t = clasificar(m, 27, 26);
    expect([t.ox, t.oy]).toEqual([26, 25]);
    expect(clasificar(m, 21, 26).tipo).toBe(TipoMuro.Monumento);
    expect(MURO_MIRA).toBeGreaterThanOrEqual(5);
  });

  it("sin el dato de muro, la roca de arriba sigue siendo peñasco (la pieza no la toma)", () => {
    const m = pueblo(false);
    const a = { caja: () => { throw new Error("no"); }, quad: () => { throw new Error("no"); } };
    const i = 13 * m.w + 10;
    expect(muroLevantado.mallar({ m, x: 10, y: 13, z: 0, i, tile: Tile.Rock, mat: 7, mark: 0, piso: 0, ruido: () => 0.5, detalle: "alto" }, a)).toBe(false);
  });

  it("cuesta poco: en bajo (celular), lo mismo que los peñascos de antes; en alto, a lo sumo 3,5 veces", () => {
    const antes = { alto: tris(pueblo(false), "alto"), bajo: tris(pueblo(false), "bajo") };
    const ahora = { alto: tris(pueblo(true), "alto"), bajo: tris(pueblo(true), "bajo") };
    const suelo = tris({ ...pueblo(false), tiles: pueblo(false).tiles.map((t, i) => (i < 1600 ? Tile.Open : t)) }, "bajo");
    console.log(`[3D] pueblo de prueba (muros del nivel 0, sin el suelo de ${suelo} tri): antes ${antes.alto - suelo}/${antes.bajo - suelo}, ahora ${ahora.alto - suelo}/${ahora.bajo - suelo} (alto/bajo)`);
    // Celular: lo mismo que los peñascos de antes (5 % de holgura). PC: a lo sumo tres veces y media (piedra por piedra, con relieve).
    expect(ahora.bajo).toBeLessThanOrEqual(antes.bajo * 1.05);
    expect(ahora.alto - suelo).toBeLessThanOrEqual(3.5 * (antes.alto - suelo));
  });

  it("la casa sola (15 casillas), la torre y el monumento caben en el tope por cosa de los modelos (700 alto, 400 bajo)", () => {
    const solo = (poner: (m: Mapa3) => void, d: Detalle) => {
      const w = 12, n = w * w * 2;
      const m: Mapa3 = { w, h: w, d: 2, tiles: new Uint8Array(n), mats: new Uint8Array(n), marks: new Uint8Array(n), muro: new Uint8Array(n) };
      m.tiles.fill(Tile.Soil, w * w);
      const vacio = tris(m, d);
      poner(m);
      return tris(m, d) - vacio;
    };
    let estilo = 1;
    const pon = (m: Mapa3, x: number, y: number) => { const i = y * m.w + x; m.tiles[i] = Tile.Rock; m.mats[i] = 7; m.muro![i] = estilo; };
    const casa = (m: Mapa3) => { for (let y = 3; y <= 7; y++) for (let x = 3; x <= 7; x++) if ((x === 3 || x === 7 || y === 3 || y === 7) && !(x === 5 && y === 7)) pon(m, x, y); };
    const deEra = (e: number, f: (m: Mapa3) => void) => (m: Mapa3) => { estilo = 1 + e; f(m); estilo = 1; };
    const casaAsent = deEra(1, casa);
    const torre = (m: Mapa3) => { pon(m, 5, 5); pon(m, 6, 5); pon(m, 5, 6); pon(m, 6, 6); };
    const mon = (m: Mapa3) => pon(m, 5, 5);
    // Parte 5: un tramo de muralla de 9 con su paso de dos (el portón del Hierro va en el paso).
    const muralla = (m: Mapa3) => { for (let x = 1; x <= 10; x++) if (x !== 5 && x !== 6) pon(m, x, 5); };
    const filas: string[] = [];
    // Parte 2: la casa entera lleva su puerta (y desde el Asentamiento, ventanas y postes) dentro del mismo tope; el techo
    // es otra cosa (un modelo instanciado aparte, que se quita al acercarse) y cabe solo en su tope (prueba de abajo).
    // Parte 5: lo mismo para el Bronce (vigas, runas, hastiales), el Hierro (sillería, chimenea aparte, portón, torre con
    // almenas y estela) y los Gremios (planta baja; el segundo piso va en el techo); la Pólvora cae en los Gremios.
    for (const [nombre, f, topeBajo] of [
      ["casa (muros y puerta, Piedra Viva)", casa, 400], ["casa (muros, puerta y ventanas, Asentamiento)", casaAsent, 400], ["torre", torre, 400], ["monumento", mon, 60],
      ["casa (Bronce)", deEra(2, casa), 400], ["casa (Hierro)", deEra(3, casa), 400], ["casa (Gremios)", deEra(4, casa), 400], ["casa (Pólvora)", deEra(5, casa), 400],
      ["muralla con paso (Bronce)", deEra(2, muralla), 400], ["muralla con portón (Hierro)", deEra(3, muralla), 400],
      ["torre (Bronce)", deEra(2, torre), 400], ["torre (Hierro)", deEra(3, torre), 400], ["torre (Gremios)", deEra(4, torre), 400],
      ["monumento (Bronce)", deEra(2, mon), 60], ["estela (Hierro)", deEra(3, mon), 60],
    ] as const) {
      const a = solo(f, "alto"), b = solo(f, "bajo");
      filas.push(`${nombre}: ${a}/${b}`);
      expect(b, nombre).toBeLessThanOrEqual(a);
      expect(b, nombre).toBeLessThanOrEqual(topeBajo);
      expect(a, nombre).toBeLessThanOrEqual(700);
    }
    console.log(`[3D] muros alto/bajo: ${filas.join(" · ")}`);
  });

  it("parte 2: la casa entera tiene puerta; a medio levantar, ni puerta ni techo; el techo cabe en su tope y en bajo pone menos", () => {
    const w = 12, n = w * w * 2;
    const m: Mapa3 = { w, h: w, d: 2, tiles: new Uint8Array(n), mats: new Uint8Array(n), marks: new Uint8Array(n), muro: new Uint8Array(n) };
    m.tiles.fill(Tile.Soil, w * w);
    const pon = (x: number, y: number, v = 2) => { const i = y * w + x; m.tiles[i] = Tile.Rock; m.mats[i] = 7; m.muro![i] = v; };
    for (let y = 2; y <= 6; y++) for (let x = 3; x <= 7; x++) if ((x === 3 || x === 7 || y === 2 || y === 6) && !(x === 7 && y === 4)) pon(x, y);
    expect(puertaDe(m, 3, 2)).toBe(3); // la puerta al este
    expect(casasArriba(m, [])).toEqual([{ ox: 3, oy: 2, puerta: 3, estilo: 1 }]);
    // Falta otro muro: a medio levantar (sigue siendo casa para los muros, pero sin puerta ni techo).
    m.tiles[2 * w + 4] = Tile.Soil;
    m.muro![2 * w + 4] = 0;
    expect(clasificar(m, 3, 3).tipo).toBe(TipoMuro.Casa);
    expect(puertaDe(m, 3, 2)).toBe(-1);
    expect(casasArriba(m, [])).toEqual([]);
    // Parte 5: el techo es el del muro más viejo de la casa (a medio renovar, el de antes).
    m.tiles[2 * w + 4] = Tile.Rock;
    m.muro![2 * w + 4] = 4;
    expect(casasArriba(m, [])).toEqual([{ ox: 3, oy: 2, puerta: 3, estilo: 1 }]);
    for (let y = 2; y <= 6; y++) for (let x = 3; x <= 7; x++) if (m.muro![y * w + x]) m.muro![y * w + x] = 4;
    expect(casasArriba(m, [])).toEqual([{ ox: 3, oy: 2, puerta: 3, estilo: 3 }]);
    m.muro![4 * w + 7] = 128 + 1; // la losa de la puerta (de otra era) no cuenta
    expect(casasArriba(m, [])).toEqual([{ ox: 3, oy: 2, puerta: 3, estilo: 3 }]);
    m.muro![4 * w + 7] = 0;
    // Era 7 sin dibujo propio: el estilo más cercano de antes.
    expect(estiloDe(8)).toBe(ESTILOS[ESTILOS.length - 1]);
    expect(estiloDe(6).nombre).toMatch(/Gremios/); // la Pólvora, como los Gremios
    expect(estiloDe(1)).toBe(ESTILOS[0]);
    const filas: string[] = [];
    for (let est = 0; est < ESTILOS.length; est++) {
      const a = trisDe(geometriaTecho(est, "alto")), b = trisDe(geometriaTecho(est, "bajo"));
      filas.push(`${ESTILOS[est].nombre}: ${a}/${b}`);
      expect(b).toBeLessThan(a);
      expect(a).toBeLessThanOrEqual(700);
      expect(b).toBeLessThanOrEqual(400);
    }
    console.log(`[3D] techos alto/bajo: ${filas.join(" · ")}`);
  });

  it("parte 5: de noche se encienden las ventanas de la casa con alguien adentro (las de arriba solo en los Gremios con techo)", () => {
    const w = 12, n = w * w * 2;
    const m: Mapa3 = { w, h: w, d: 2, tiles: new Uint8Array(n), mats: new Uint8Array(n), marks: new Uint8Array(n), muro: new Uint8Array(n), murosVer: 1 };
    m.tiles.fill(Tile.Soil, w * w);
    for (let y = 2; y <= 6; y++) for (let x = 3; x <= 7; x++) if ((x === 3 || x === 7 || y === 2 || y === 6) && !(x === 5 && y === 6)) { const i = y * w + x; m.tiles[i] = Tile.Rock; m.mats[i] = 7; m.muro![i] = 5; }
    const emitidas = (noche: number, dentro: boolean, dist = 40) => {
      const out: number[] = [];
      const f = { mapa: m, corte: 0, noche, colonos: dentro ? [{ id: 1, x: 5.5, y: 4.5, z: 0 }] : [], camara: { x: 5.5, y: 4.5, dist }, elegido: null } as unknown as Parameters<typeof techos.instancias>[0];
      techos.instancias(f, (parte: number) => { out.push(parte); });
      return out.sort((a, b) => a - b);
    };
    expect(ventanasEncendidas(0)).toBe(false);
    expect(ventanasEncendidas(1)).toBe(true);
    expect(emitidas(0, true)).toEqual([4]); // de día, solo el techo de los Gremios
    expect(emitidas(1, false)).toEqual([4]); // de noche sin nadie, a oscuras
    expect(emitidas(1, true)).toEqual([4, PARTE_VENTANAS + 4, PARTE_VENTANAS_ARRIBA]);
    // Con el techo abierto (cámara cerca), el segundo piso se va con él; quedan las de los muros.
    expect(emitidas(1, true, 10)).toEqual([PARTE_VENTANAS + 4]);
    casasAbiertas({ colonos: [], elegido: null } as unknown as Parameters<typeof casasAbiertas>[0], [], []); // vuelve a lejos
    for (const d of ["alto", "bajo"] as const) {
      for (let est = 1; est < ESTILOS.length; est++) expect(trisDe(geometriaVentanas(est, false, d))).toBeLessThanOrEqual(10);
      expect(trisDe(geometriaVentanas(4, true, d))).toBeLessThanOrEqual(16);
    }
  });
});
