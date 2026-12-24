import { describe, expect, it } from "vitest";
import { agrandar, aplicarOrden, filas, mover, normal, rellenarCuarto, restar, zonaEn, type MundoDemo } from "./zonas-vista";
import type { ZonasView } from "../core/zonas/api";

/** Un nivel de w × h todo roca (1) con el rectángulo de suelo (0) dado. */
function nivel(w: number, h: number, ...salas: [number, number, number, number][]): Uint8Array {
  const t = new Uint8Array(w * h).fill(1);
  for (const [x0, y0, x1, y1] of salas) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) t[y * w + x] = 0;
  return t;
}

describe("Z2: cuentas de las zonas en pantalla", () => {
  it("rellena un cuarto cerrado entero, sin pasar por la boca", () => {
    const w = 20, h = 12;
    // Cuarto 6 × 4 con una boca de una casilla hacia un pasillo largo.
    const t = nivel(w, h, [2, 2, 7, 5], [8, 3, 8, 3], [9, 1, 9, 10]);
    const c = rellenarCuarto(t, w, h, 4, 3, 1);
    expect(c.cerrado).toBe(true);
    expect(c.tiles.length).toBe(24);
    expect(c.bocas).toBe(1);
    // En la superficie nada es cuarto; el pasillo con su sala abierta (más de 64 casillas) tampoco.
    expect(rellenarCuarto(t, w, h, 4, 3, 0).cerrado).toBe(false);
    const grande = nivel(w, h, [0, 0, 19, 11]);
    expect(rellenarCuarto(grande, w, h, 5, 5, 1).cerrado).toBe(false);
    // Una pared tocada no rellena nada.
    expect(rellenarCuarto(t, w, h, 0, 0, 1).tiles).toEqual([]);
  });

  it("filas arma el cuarto en rectángulos por fila", () => {
    const rs = filas([3, 4, 5, 13, 14], 10);
    expect(rs).toEqual([{ x0: 3, y0: 0, x1: 5, y1: 0 }, { x0: 3, y0: 1, x1: 4, y1: 1 }]);
  });

  it("restar parte un rectángulo y deja el resto", () => {
    const r = { x0: 0, y0: 0, x1: 4, y1: 4 };
    const out = restar([r], { x0: 1, y0: 1, x1: 2, y1: 2 });
    const casillas = out.reduce((a, q) => a + (q.x1 - q.x0 + 1) * (q.y1 - q.y0 + 1), 0);
    expect(casillas).toBe(25 - 4);
    expect(restar([r], { x0: 10, y0: 10, x1: 11, y1: 11 })).toEqual([r]);
    expect(restar([r], { x0: -1, y0: -1, x1: 9, y1: 9 })).toEqual([]);
  });

  it("mover, agrandar por la esquina más cercana y normalizar", () => {
    expect(mover([{ x0: 0, y0: 0, x1: 2, y1: 2 }], 3, -1, 10, 10)).toEqual([{ x0: 3, y0: 0, x1: 5, y1: 1 }]);
    const ag = agrandar([{ x0: 2, y0: 2, x1: 4, y1: 4 }], { x0: 4, y0: 4, x1: 7, y1: 6 })!;
    expect(ag).toEqual({ idx: 0, a: { x0: 2, y0: 2, x1: 7, y1: 6 } });
    expect(normal({ x0: 5, y0: 5, x1: -3, y1: 2 }, 10, 10)).toEqual({ x0: 0, y0: 2, x1: 5, y1: 5 });
  });

  it("las órdenes de la demo: poner, sumar, recortar, mover, agrandar, abajo, destino y quitar", () => {
    const w = 20, h = 12, t = nivel(w, h, [2, 2, 7, 5]);
    const m: MundoDemo = { w, h, dia: 3, cuartoDe: (ll) => { const c = rellenarCuarto(t, w, h, ll % w, Math.floor(ll / w) % h, 1); return c.cerrado ? { tiles: c.tiles, deducido: "revuelto" } : null; } };
    let v: ZonasView = { version: 0, zonas: [] };
    const ap = (o: Parameters<typeof aplicarOrden>[1]) => { const r = aplicarOrden(v, o, m); if (typeof r === "string") throw new Error(r); v = r; };
    ap({ type: "zona", act: "poner", k: "huerto", z: 0, rect: { x0: 5, y0: 5, x1: 1, y1: 1 } });
    expect(v.zonas[0].rects[0]).toEqual({ x0: 1, y0: 1, x1: 5, y1: 5 });
    expect(zonaEn(v, 3, 3, 0)?.k).toBe("huerto");
    expect(zonaEn(v, 3, 3, 1)).toBeNull();
    const id = v.zonas[0].id;
    ap({ type: "zona", act: "poner", k: "huerto", z: 0, rect: { x0: 6, y0: 1, x1: 8, y1: 2 }, id });
    expect(v.zonas[0].rects.length).toBe(2);
    ap({ type: "zona", act: "recortar", id, rect: { x0: 1, y0: 1, x1: 5, y1: 5 } });
    expect(v.zonas[0].rects).toEqual([{ x0: 6, y0: 1, x1: 8, y1: 2 }]);
    ap({ type: "zona", act: "mover", id, dx: 2, dy: 3 });
    expect(v.zonas[0].rects).toEqual([{ x0: 8, y0: 4, x1: 10, y1: 5 }]);
    expect(v.zonas[0].poste).toBe(4 * w + 8);
    ap({ type: "zona", act: "agrandar", id, rect: 0, a: { x0: 8, y0: 4, x1: 12, y1: 8 } });
    ap({ type: "zona", act: "abajo", id });
    expect(v.zonas.map((z) => z.z)).toEqual([0, 1]);
    ap({ type: "zona", act: "destino", llave: (1 * h + 3) * w + 3, d: "curar" });
    const cu = v.zonas.find((z) => z.cuarto)!;
    expect(cu.k).toBe("curar");
    expect(cu.rects.reduce((a, r) => a + (r.x1 - r.x0 + 1), 0)).toBe(24);
    // Otro destino en el mismo cuarto lo reemplaza; con d null se quita.
    ap({ type: "zona", act: "destino", llave: (1 * h + 4) * w + 4, d: "dormir" });
    expect(v.zonas.filter((z) => z.cuarto).map((z) => z.k)).toEqual(["dormir"]);
    ap({ type: "zona", act: "destino", llave: (1 * h + 4) * w + 4, d: null });
    expect(v.zonas.some((z) => z.cuarto)).toBe(false);
    expect(aplicarOrden(v, { type: "zona", act: "destino", llave: 0, d: "curar" }, m)).toMatch(/galería abierta/);
    ap({ type: "zona", act: "quitar", id });
    expect(v.zonas.length).toBe(1);
  });
});
