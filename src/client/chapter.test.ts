import { describe, expect, it } from "vitest";
import { chapterSummary } from "./grave-ui";
import type { GraveSummary } from "../core/protocol";

const g = (person: number, cause: string): GraveSummary => ({ person, name: `E${person}`, cause, tick: 100 - person, age: 40 });

describe("fin de un capítulo (REV4-12)", () => {
  it("cuenta todas las muertes de la partida, no solo las del registro de 8 líneas", () => {
    const log = ["Encargo cumplido: Un huerto por boca.", "E0 murió de hambre.", "E1 murió de hambre.", "E2 murió de hambre.", "La comida se acaba."];
    const s = chapterSummary([0, 1, 2, 3, 4, 5, 6].map((k) => g(k, "hambre")), log);
    expect(s.causes).toEqual([["hambre", 7]]);
    expect(s.total).toBe(7);
  });
  it("la crónica no muestra encargos cumplidos después de la última muerte", () => {
    const log = ["Hito cumplido: X.", "Encargo cumplido: Un huerto por boca.", "E0 murió de frío.", "Encargo cumplido: Antes.", "Llegan."];
    const s = chapterSummary([g(0, "frío")], log);
    expect(s.chronicle).toEqual(["E0 murió de frío.", "Encargo cumplido: Antes.", "Llegan."]);
  });
  it("sin la lista de difuntos, cuenta desde el registro", () => {
    expect(chapterSummary([], ["A murió de vejez.", "B murió de hambre.", "C murió de hambre."]).causes).toEqual([["hambre", 2], ["vejez", 1]]);
  });
});
