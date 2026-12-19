/**
 * Bug "no se ven los aldeanos a menos que estén construyendo" (2026-12-19). Chrome en Android pierde a veces el
 * contenido de los lienzos (contexto 2D perdido y vuelto, `contextrestored`). Las hojas de los enanos se pintaban una
 * vez y se guardaban por persona: quedaban en blanco y solo se veía a quien estrenaba una mano nueva (picando). Aquí:
 * una pérdida rearma las hojas, y toda actividad × mano × edad cae dentro de una hoja de tamaño seguro para móviles.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Activity } from "../core/agents";
import { DwarfCache, GEAR_ROWS, SHEET_ACTIVITIES, buildIconAtlas, canvasEpoch, dwarfSheet } from "./atlas";
import { HAND_COUNT, gearKey } from "./dwarf";

/** Lienzo de mentira para node: guarda tamaño y oyentes; dibujar no hace nada. */
class FakeCanvas extends EventTarget {
  constructor(public width: number, public height: number) {
    super();
  }
  getContext() {
    return {
      putImageData() {},
      drawImage() {},
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    };
  }
}
class FakeImageData {
  constructor(public data: Uint8ClampedArray, public width: number, public height: number) {}
}

beforeAll(() => {
  vi.stubGlobal("OffscreenCanvas", FakeCanvas);
  vi.stubGlobal("ImageData", FakeImageData);
});
afterAll(() => vi.unstubAllGlobals());

/** Tope prudente de un lado de lienzo en teléfonos (Chrome Android y Safari iOS aguantan 4096 sin problema). */
const SAFE_SIDE = 4096;

describe("lienzos perdidos", () => {
  it("una pérdida de contexto en una hoja rearma todas las hojas de la caché", () => {
    const cache = new DwarfCache();
    const a = cache.get(3, 1);
    const b = cache.get(4, 1);
    expect(cache.get(3, 1)).toBe(a);
    const e0 = canvasEpoch();
    (a.canvas as unknown as EventTarget).dispatchEvent(new Event("contextrestored"));
    expect(canvasEpoch()).toBe(e0 + 1);
    const a2 = cache.get(3, 1);
    expect(a2).not.toBe(a);
    expect(cache.get(4, 1)).not.toBe(b);
    expect(cache.get(3, 1)).toBe(a2);
  });

  it("una fila de mano estrenada después también avisa (el lienzo crece y se vigila)", () => {
    const s = dwarfSheet(7, 1);
    s.handRect(gearKey(2), Activity.Working, 0);
    const e0 = canvasEpoch();
    (s.canvas as unknown as EventTarget).dispatchEvent(new Event("contextrestored"));
    expect(canvasEpoch()).toBe(e0 + 1);
  });

  it("el atlas de íconos tiene una sonda opaca", () => {
    const icons = buildIconAtlas();
    expect(icons.probe.x).toBeGreaterThanOrEqual(0);
    expect(icons.probe.y).toBeGreaterThanOrEqual(0);
  });
});

describe("hojas de enanos", () => {
  it("toda actividad × mano × edad tiene su cuadro dentro de la hoja, de tamaño seguro", () => {
    for (const stage of [0, 1, 2]) {
      const s = dwarfSheet(11, stage);
      // Más claves que GEAR_ROWS: pasado el tope la pieza se dibuja sin tinte y la hoja no crece más.
      const keys: number[] = [0];
      for (let h = 1; h < HAND_COUNT; h++) for (let t = 0; t < 3; t++) keys.push(gearKey(h, t, t % 3, t % 4, t === 2));
      for (const key of keys)
        for (let act = 0; act < SHEET_ACTIVITIES; act++)
          for (const f of [0, 1]) {
            const rects = key ? [s.handRect(key, act, f)] : [s.rect(act, f, false), s.rect(act, f, true), s.rect(act, f, false, true), s.rect(act, f, true, true)];
            for (const r of rects) {
              const c = s.canvas;
              expect(r.w).toBeGreaterThan(0);
              expect(r.x).toBeGreaterThanOrEqual(0);
              expect(r.y).toBeGreaterThanOrEqual(0);
              expect(r.x + r.w).toBeLessThanOrEqual(c.width);
              expect(r.y + r.h).toBeLessThanOrEqual(c.height);
            }
          }
      expect(s.canvas.width).toBeLessThanOrEqual(SAFE_SIDE);
      expect(s.canvas.height).toBeLessThanOrEqual(SAFE_SIDE);
      expect(s.canvas.height / 12).toBeLessThanOrEqual(GEAR_ROWS + 2 + HAND_COUNT);
    }
  });
});
