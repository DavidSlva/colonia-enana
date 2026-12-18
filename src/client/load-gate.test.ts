import { describe, expect, it } from "vitest";
import { SaberEraLoadGate } from "./load-gate";
import type { EraView } from "../core/saber/api";
import type { SaberData } from "../core/protocol";

const saber = (n: string): SaberData => ({ known: [], lines: [{ id: n } as SaberData["lines"][number]] });
const era = (n: string): EraView => ({ eraName: n } as EraView);

describe("SaberEraLoadGate (REV5-01)", () => {
  it("foto → loaded: lo de la partida cargada sigue después de reiniciar la pantalla", () => {
    const g = new SaberEraLoadGate();
    g.begin();
    // La foto de la partida cargada llega antes que "loaded": se guarda sin mostrar.
    expect(g.take({ saber: saber("nueva"), era: era("Piedra Viva") })).toEqual({});
    const parts = g.end(); // "loaded"
    expect(parts.saber?.lines[0].id).toBe("nueva");
    expect(parts.era?.eraName).toBe("Piedra Viva");
    // Después, las fotos se aplican directo.
    expect(g.take({ era: era("Asentamiento") }).era?.eraName).toBe("Asentamiento");
  });

  it("lo que llega de la partida vieja mientras se carga no se muestra; gana lo último", () => {
    const g = new SaberEraLoadGate();
    g.begin();
    g.take({ saber: saber("vieja") });
    g.take({ saber: saber("nueva"), era: era("E") });
    expect(g.end().saber?.lines[0].id).toBe("nueva");
  });

  it("loaded sin begin: vuelve a aplicar lo último recibido", () => {
    const g = new SaberEraLoadGate();
    expect(g.take({ saber: saber("a"), era: era("E") }).saber?.lines[0].id).toBe("a");
    const p = g.end();
    expect(p.saber?.lines[0].id).toBe("a");
    expect(p.era?.eraName).toBe("E");
  });

  it("partida nueva: no queda nada para reaplicar", () => {
    const g = new SaberEraLoadGate();
    g.take({ saber: saber("a") });
    g.clear();
    expect(g.end()).toEqual({});
  });
});
