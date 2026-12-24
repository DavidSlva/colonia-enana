import { describe, expect, it } from "vitest";
import { nivelesPorArrastre, PASO_NIVEL } from "./movil";
import { fueraDeVista } from "./vista3d";
import { POR_DEFECTO } from "../tres/camara";

describe("celular sin botones de cámara (2026-12-24)", () => {
  it("deslizar la barra de niveles: un nivel cada PASO_NIVEL px, hacia abajo baja", () => {
    expect(nivelesPorArrastre(PASO_NIVEL - 1)).toBe(0);
    expect(nivelesPorArrastre(PASO_NIVEL)).toBe(1);
    expect(nivelesPorArrastre(2.2 * PASO_NIVEL)).toBe(2);
    expect(nivelesPorArrastre(-PASO_NIVEL)).toBe(-1);
  });
  it("la brújula sale solo fuera de la vista de siempre", () => {
    expect(fueraDeVista({ ...POR_DEFECTO })).toBe(false);
    expect(fueraDeVista({ ...POR_DEFECTO, dist: POR_DEFECTO.dist * 1.5 })).toBe(false); // acercar o alejar un poco no
    expect(fueraDeVista({ ...POR_DEFECTO, giro: 0.3 })).toBe(true);
    expect(fueraDeVista({ ...POR_DEFECTO, giro: 2 * Math.PI })).toBe(false);
    expect(fueraDeVista({ ...POR_DEFECTO, inclina: POR_DEFECTO.inclina - 10 })).toBe(true);
    expect(fueraDeVista({ ...POR_DEFECTO, dist: POR_DEFECTO.dist * 3 })).toBe(true);
  });
});
