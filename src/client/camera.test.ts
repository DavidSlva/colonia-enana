import { describe, it, expect } from "vitest";
import { type Camera, screenToTile, tileToScreen, zoomAt, pan, clampRect, MAX_TILE, MIN_TILE } from "./camera";

const cam = (): Camera => ({ cx: 10, cy: 10, tile: 20, vw: 400, vh: 800 });

describe("cámara", () => {
  it("pantalla y casilla son inversas", () => {
    const c = cam();
    const s = tileToScreen(c, 13.5, 7.25);
    const t = screenToTile(c, s.x, s.y);
    expect(t.x).toBeCloseTo(13.5);
    expect(t.y).toBeCloseTo(7.25);
    expect(screenToTile(c, 200, 400)).toEqual({ x: 10, y: 10 });
  });

  it("el zoom mantiene fijo el punto bajo los dedos y respeta los límites", () => {
    const c = cam();
    const before = screenToTile(c, 50, 120);
    zoomAt(c, 1.7, 50, 120);
    const after = screenToTile(c, 50, 120);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    zoomAt(c, 100, 0, 0);
    expect(c.tile).toBe(MAX_TILE);
    zoomAt(c, 0.0001, 0, 0);
    expect(c.tile).toBe(MIN_TILE);
  });

  it("desplazar sigue al dedo", () => {
    const c = cam();
    pan(c, 40, -20);
    expect(c.cx).toBeCloseTo(8);
    expect(c.cy).toBeCloseTo(11);
  });

  it("rectángulos de designación se normalizan y recortan al mapa", () => {
    expect(clampRect(5, 6, 2, 1, 10, 10)).toEqual({ x0: 2, y0: 1, x1: 5, y1: 6 });
    expect(clampRect(-3, -3, 20, 4, 10, 10)).toEqual({ x0: 0, y0: 0, x1: 9, y1: 4 });
    expect(clampRect(12, 0, 15, 3, 10, 10)).toBeNull();
  });
});

import { snapTile, snapZoom, MIN_TILE as MINT, MAX_TILE as MAXT } from "./camera";
describe("zoom entero", () => {
  it("cada píxel del arte mide un número entero de píxeles del dispositivo", () => {
    for (const dpr of [1, 2, 2.625, 3])
      for (let t = MINT; t <= MAXT; t += 0.7) {
        const s = snapTile(t, dpr);
        expect(Math.abs((s * dpr) / 12 - Math.round((s * dpr) / 12))).toBeLessThan(1e-9);
        expect(s).toBeGreaterThanOrEqual(MINT - 1e-9);
        expect(s).toBeLessThanOrEqual(MAXT + 1e-9);
      }
    expect(snapTile(24, 1)).toBe(24);
    expect(snapTile(23, 2.625)).toBeCloseTo(22.857, 2);
  });
  it("mantiene fijo el punto bajo el dedo", () => {
    const cam = { cx: 10, cy: 10, tile: 25, vw: 400, vh: 800 };
    snapZoom(cam, 2, 100, 100);
    expect(cam.tile).toBe(24);
    expect((100 - 200) / 25 + 10).toBeCloseTo((100 - 200) / 24 + cam.cx, 9);
  });
});
