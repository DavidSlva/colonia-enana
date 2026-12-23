import { describe, expect, it } from "vitest";
import { decidir, modoDe, modoInicial, p95, type Medida } from "./calidad";

const med = (p: number, extra: Partial<Medida> = {}): Medida => ({ webgl2: true, p95: p, mb: 40, perdidas: 0, ...extra });

describe("vista 3D: el selector de calidad (\"si alcanza\")", () => {
  it("p95 de los cuadros", () => {
    expect(p95([])).toBe(Infinity);
    const c = Array.from({ length: 100 }, (_, k) => k + 1);
    expect(p95(c)).toBe(96);
  });

  it("empieza en alta en PC, en baja con pantalla táctil, en 2D sin WebGL2", () => {
    expect(modoInicial(false, true)).toBe("alta");
    expect(modoInicial(true, true)).toBe("baja");
    expect(modoInicial(true, false)).toBe("2d");
  });

  it("PC: alta si alcanza; si no, prueba la baja", () => {
    expect(decidir("alta", med(16))).toEqual({ modo: "alta" });
    expect(decidir("alta", med(40))).toEqual({ probar: "baja" });
  });

  it("celular: baja con ≥ 30 fps, memoria de GPU y del teléfono; mínima entre 20 y 30 fps o con poca memoria", () => {
    expect(decidir("baja", med(30, { memoria: 8 }))).toEqual({ modo: "baja" });
    expect(decidir("baja", med(30))).toEqual({ modo: "baja" }); // sin dato de memoria
    expect(decidir("baja", med(30, { memoria: 2 }))).toEqual({ modo: "minima" });
    expect(decidir("baja", med(30, { mb: 200 }))).toEqual({ modo: "minima" });
    expect(decidir("baja", med(45))).toEqual({ modo: "minima" });
    expect(decidir("baja", med(80))).toEqual({ probar: "minima" });
  });

  it("2D sin WebGL2, con dos pérdidas del contexto o < 20 fps en la mínima", () => {
    expect(decidir("baja", med(10, { webgl2: false }))).toEqual({ modo: "2d" });
    expect(decidir("alta", med(10, { perdidas: 2 }))).toEqual({ modo: "2d" });
    expect(decidir("minima", med(49))).toEqual({ modo: "minima" });
    expect(decidir("minima", med(60))).toEqual({ modo: "2d" });
  });

  it("la preferencia a mano manda, salvo sin WebGL2", () => {
    expect(modoDe("alta", true)).toBe("alta");
    expect(modoDe("baja", true)).toBe("baja");
    expect(modoDe("alta", false)).toBe("2d");
    expect(modoDe("2d", true)).toBe("2d");
  });
});
