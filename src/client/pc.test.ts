import { describe, expect, it } from "vitest";
import { ATAJOS, HERRAMIENTA, TECLAS_DE_OTROS } from "./pc";

describe("atajos de PC (Vista 3D, tramo 3)", () => {
  it("las teclas de herramienta no pisan las de la cámara ni las de las zonas", () => {
    for (const k of Object.keys(HERRAMIENTA)) expect(TECLAS_DE_OTROS).not.toContain(k);
    for (const k of ["b", " ", "1", "2", "3", "4", "escape", "?"]) expect(TECLAS_DE_OTROS).not.toContain(k);
  });
  it("la hoja Atajos nombra cada tecla de herramienta", () => {
    const hoja = ATAJOS.map(([k]) => k.toLowerCase()).join(" ");
    for (const k of Object.keys(HERRAMIENTA)) expect(hoja).toContain(k === "backspace" ? "retroceso" : k);
    for (const [k, t] of ATAJOS) expect(k.length > 0 && t.length > 0 && t.length <= 110).toBe(true);
  });
});
