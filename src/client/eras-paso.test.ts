// El paso de era con sentido en la pantalla (2026-12-24; ficha de vista en docs/diseno.md, "Cómo ocurre una
// transición"): el chip cuenta hechos, el panel los muestra ✓/✗ con su línea, los medidores son la salud, la forma
// se ve y la carta de llegada dice lo que abre y quién nos mira.
import { describe, it, expect } from "vitest";
import { demoEra, demoPasoCard } from "./saber-fixtures";
import { eraChip, eraNotices, eraPanelHtml, eraMomentHtml, eraPending, meterHtml } from "./eras-ui";
import { ERAS_DEF, TODAVIA_NO } from "../content/eras";
import type { EraView } from "../core/saber/api";

describe("paso de era en la pantalla", () => {
  it("el chip cuenta los hechos, no las barras; con la carta abierta, ❓", () => {
    expect(eraChip(demoEra(0, { paso: "faltan" }))).toMatchObject({ sub: "3/4 ✓", tone: "estable" });
    expect(eraChip(demoEra(0, { paso: "carta" }))).toMatchObject({ sub: "❓", tone: "cerca" });
    // Bajo el piso manda el aviso del piso.
    expect(eraChip(demoEra(0, { paso: "faltan", low: true })).tone).toBe("piso");
  });

  it("el panel: hechos ✓/✗ con su línea, dónde está el paso y la salud de la era (sin umbral como puerta)", () => {
    const h = eraPanelHtml(demoEra(0, { paso: "faltan" }));
    expect(h).toContain("Para la Era del Asentamiento");
    for (const p of ERAS_DEF[1].pruebas) expect(h).toContain(p.texto);
    expect(h).toContain("23 de 60 días");
    expect(h).toContain("✗");
    expect(h).toContain("Falta un hecho");
    expect(h).toContain("Salud de la era");
    expect(h).not.toContain("umbral para avanzar");
    expect(meterHtml(demoEra(0).meters[3], 30)).toContain("✓ sana");
    expect(meterHtml({ ...demoEra(0).meters[3], value: 20 }, 30)).toContain("falta 10 para el paso");
  });

  it("en el Asentamiento: la forma con sus tres líneas y la carta de llegada con lo que abre y quién nos mira", () => {
    const v = demoEra(0, { era: "asentamiento", paso: "faltan" });
    const p = eraPanelHtml(v);
    expect(p).toContain("Cómo vivimos");
    expect(p).toContain("Lo de todos");
    // Bronce jugable (2026-12-25): desde el Asentamiento se ven las pruebas del Bronce con su línea.
    expect(p).not.toContain("todavía no se juega");
    expect(p).toContain("Para la Era del Bronce y las Runas");
    for (const pr of ERAS_DEF[2].pruebas) expect(p).toContain(pr.texto);
    expect(p).toContain("horno de fundir");
    const m = eraMomentHtml(v, "cambio");
    expect(m).toContain("Con");
    expect(m).toContain("Ahora se puede");
    expect(m).toContain("Quién nos mira");
    expect(m).toContain("Brasaltos");
    expect(m).not.toContain("Las metas suben");
  });

  it("cada hecho nuevo es un aviso corto; en el paso, lo que flaquea es bajo el piso de la era nueva", () => {
    const a = demoEra(0, { paso: "faltan" });
    const b = demoEra(0, { paso: "carta" });
    expect(eraNotices(a, b)).toEqual([{ kind: "prueba", text: `✓ ${ERAS_DEF[1].pruebas[1].texto}` }]);
    const tr: EraView = { ...demoEra(1), pisoPaso: 30 };
    tr.meters = tr.meters.map((m) => ({ ...m, floor: 30 }));
    expect(eraPending(tr)).toEqual([]);
    tr.meters[0] = { ...tr.meters[0], value: 20 };
    expect(eraPending(tr, 1)[0]).toMatchObject({ key: "era:weak" });
    expect(eraPending(tr, 1)[0].text).toContain("bajo el piso");
  });

  it("la carta de la pregunta trae las formas con su línea y «Todavía no»", () => {
    const c = demoPasoCard(0);
    expect(c.options[c.options.length - 1]).toBe(TODAVIA_NO);
    expect(c.optionNotes?.length).toBe(c.options.length);
    expect(c.text).toContain("Lía");
  });
});
