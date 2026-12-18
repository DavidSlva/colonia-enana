import { describe, it, expect } from "vitest";
import {
  sortKnown, lineCardHtml, saberPanelHtml, candidatesHtml, saberBadge, saberPending,
  saberChanges, learnerOptions, teacherOf, riskPhrase, CANDIDATES_SHOWN, knownHtml, chanceNote,
} from "./saber-ui";
import { eraChip, eraNotices, eraPending, eraPanelHtml, meterHtml, shortEra, eraMomentHtml, sortedReasons, phaseHtml } from "./eras-ui";
import { crisisOptionNotes } from "./crisis-notes";
import type { EraView } from "../core/saber/api";
import { buildPending } from "./pending";
import { DEMO_SABER, DEMO_CANDIDATES, DEMO_CRISES, demoCrisisCard, demoEra } from "./saber-fixtures";
import type { ColonistSummary, SaberData } from "../core/protocol";

const clone = <T>(x: T): T => structuredClone(x);

describe("Fase 5: panel Saber", () => {
  it("lo frágil va arriba y lo olvidado aparte", () => {
    const { sabido, olvidado } = sortKnown(DEMO_SABER.known);
    expect(sabido.map((s) => s.risk)).toEqual([2, 1, 0]);
    expect(sabido[0].name).toBe("Curtir con ceniza");
    expect(olvidado.map((s) => s.name)).toEqual(["Fuego guardado", "Trampa de foso"]);
  });
  it("la frase del riesgo es la del núcleo o una armada con el único portador", () => {
    const s = clone(DEMO_SABER.known[1]);
    expect(riskPhrase(s)).toBe("Solo lo sabe Agna, que tiene 71 años.");
    delete s.riskText;
    expect(riskPhrase(s)).toBe("Solo lo sabe Agna Vetaclara.");
  });
  it("la carta de una línea dice quién y el progreso; sin nadie, invita a elegir", () => {
    const h = lineCardHtml(DEMO_SABER.lines[0]);
    expect(h).toContain("Barro cocido");
    expect(h).toContain("42 %");
    expect(h).toContain("Hilda Brasaroja");
    expect(h).toContain("~5 días");
    expect(h).not.toContain("⚠"); // indagar no tiene riesgo (AUD5-06)
    const none = lineCardHtml(DEMO_SABER.lines[1]);
    expect(none).toContain("sin-nadie");
    expect(none).toContain("elegir quién");
    expect(lineCardHtml(DEMO_SABER.lines[2])).toContain("Recuerdo");
  });
  it("el panel muestra lo en peligro con su frase y lo olvidado como recuperable", () => {
    const h = saberPanelHtml(DEMO_SABER);
    expect(h.indexOf("Curtir con ceniza")).toBeLessThan(h.indexOf("Piedra tallada"));
    expect(h).toContain("1 en peligro");
    expect(h).toContain("71 años");
    expect(h).toContain("✝ Olvidado");
    expect(h).toContain("Ya hay una línea para recordarlo"); // fuego_guardado tiene línea abierta
    expect(h).toContain("Se puede recuperar"); // trampa_foso no
    expect(saberPanelHtml(null)).toContain("todavía no indaga");
  });
  it("sin texto del usuario sin escapar", () => {
    const d = clone(DEMO_SABER);
    d.lines[0].name = "<img onerror=x>";
    expect(saberPanelHtml(d)).not.toContain("<img");
  });
});

describe("Fase 5: elegir quién indaga", () => {
  it("la lista es corta, marca al asignado y ofrece 'Nadie'", () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ ...DEMO_CANDIDATES[0], agent: 10 + i, name: `N${i}` }));
    const line = { ...DEMO_SABER.lines[0], assignedAgent: 11 };
    const h = candidatesHtml(line, many);
    expect((h.match(/data-cand="1\d"/g) ?? []).length).toBe(CANDIDATES_SHOWN);
    expect(h).toContain("Ver 3 más");
    expect(h).toContain("✓ indaga esto");
    expect(h).toContain('data-cand="-1"');
    expect(candidatesHtml(line, many, true)).not.toContain("Ver 3 más");
    expect(candidatesHtml(line, null)).toContain("Buscando");
  });
});

describe("Fase 5: lista del núcleo", () => {
  it("muestra los días de cada uno y quién deja otra línea", () => {
    const h = candidatesHtml(DEMO_SABER.lines[1], DEMO_CANDIDATES);
    expect(h).toContain("~4 días");
    expect(h).toContain("deja «Barro cocido»");
  });
  it("el asignado sale primero marcado aunque el núcleo no lo sugiera", () => {
    const h = candidatesHtml(DEMO_SABER.lines[0], []);
    expect(h).toContain("No hay nadie libre");
    const h2 = candidatesHtml(DEMO_SABER.lines[0], [{ agent: 9, name: "Otro", note: "", etaDays: 3 }]);
    expect(h2.indexOf("Hilda")).toBeLessThan(h2.indexOf("Otro"));
    expect(h2).toContain("✓ indaga esto");
  });
  it("portadores con edad, 'y N más' y qué se pierde", () => {
    const s = { ...DEMO_SABER.known[1], carriers: [{ ...DEMO_SABER.known[1].carriers[0], age: 71 }], carrierCount: 3, lossText: "sin cuero curtido" };
    const h = knownHtml(s);
    expect(h).toContain("Agna Vetaclara (71)");
    expect(h).toContain("y 2 más");
    expect(h).toContain("Si se pierde: sin cuero curtido");
  });
});

describe("Fase 5: enseñar, ficha y avisos", () => {
  const col = (agent: number, name: string, age: number, stage = 1, dead = false): ColonistSummary => ({
    agent, person: agent, name, mood: 0, task: "", drafted: false, inBreak: false, dead, x: 0, y: 0, z: 0, priorities: [], stage, age,
  });
  it("aprenden los vivos no niños que no lo saben, los jóvenes primero; enseña el primer maestro", () => {
    const s = DEMO_SABER.known[2]; // portadores 5 y 6, aprende 3
    const list = learnerOptions(s, [col(5, "Ruda Musgosa", 40), col(3, "Nela Musgosa", 20), col(7, "Viejo", 70), col(8, "Joven", 18), col(9, "Niño", 5, 0), col(10, "Muerto", 30, 1, true)]);
    expect(list.map((c) => c.name)).toEqual(["Joven", "Viejo"]);
    expect(teacherOf(s)).toBe(5);
  });
  it("el botón avisa primero lo en peligro y después las líneas sin nadie", () => {
    expect(saberBadge(DEMO_SABER)).toEqual({ n: 1, tone: "danger" });
    const d: SaberData = clone(DEMO_SABER);
    d.known = d.known.filter((s) => s.risk < 2 || s.state === 3);
    expect(saberBadge(d)).toEqual({ n: 1, tone: "warn" });
  });
  it("Pendientes: un saber en peligro (6) y una línea sin nadie (7) que lleva a esa línea", () => {
    const p = saberPending(DEMO_SABER);
    expect(p.map((x) => [x.rank, x.key])).toEqual([[6, "sp:curar_cuero"], [7, "sl:hongo_sembrado"]]);
    expect(p[0].text).toContain("71 años");
    expect(p[1].action).toEqual({ kind: "saber", line: "hongo_sembrado" });
    const all = buildPending({
      cards: [], readCards: new Set(), colonists: [], newDeaths: new Set(), food: 100, alive: 5, hungry: 0, slow: null, goalsDone: [],
      saber: DEMO_SABER, era: demoEra(2),
    });
    expect(all.map((x) => x.key)).toEqual(["era:rt", "sp:curar_cuero", "sl:hongo_sembrado"]);
  });
  it("detecta descubrimientos nuevos y saberes perdidos entre dos vistas", () => {
    const next = clone(DEMO_SABER);
    next.known[0].state = 3; // piedra tallada se pierde
    next.known.push({ ...next.known[1], id: "nuevo", name: "Nuevo", state: 2 });
    const ch = saberChanges(DEMO_SABER, next);
    expect(ch.found.map((s) => s.id)).toEqual(["nuevo"]);
    expect(ch.lost.map((s) => s.id)).toEqual(["piedra_tallada"]);
    expect(saberChanges(null, next)).toEqual({ found: [], lost: [] });
  });
});

describe("Fase 5: era y medidores", () => {
  it("nombre corto de la era", () => {
    expect(shortEra("Era de la Piedra Viva")).toBe("Piedra Viva");
    expect(shortEra("Era del Asentamiento")).toBe("Asentamiento");
  });
  it("el indicador dice cuántos medidores están listos, la transición y el retroceso con sus días", () => {
    expect(eraChip(demoEra(0))).toMatchObject({ label: "Piedra Viva", sub: "3/5", tone: "estable", pct: null });
    expect(eraChip(demoEra(0, { era: "asentamiento" })).label).toBe("Asenta\u00ADmiento");
    expect(eraChip(demoEra(0, { near: true }))).toMatchObject({ tone: "cerca", sub: "5/5 ✦" });
    expect(eraChip(demoEra(1))).toMatchObject({ tone: "transicion", sub: "→ 21 d", pct: 30 });
    expect(eraChip(demoEra(2))).toMatchObject({ tone: "retroceso", sub: "↓ 16 d", pct: 20 });
    expect(eraChip(demoEra(0, { low: true }))).toMatchObject({ tone: "piso" });
  });
  it("el medidor marca umbral y piso y lista sus razones", () => {
    const m = demoEra(0).meters[0];
    const h = meterHtml(m);
    expect(h).toContain(`left:${m.threshold}%`);
    expect(h).toContain(`left:${m.floor}%`);
    expect(h).toContain("✓ listo");
    expect(h).toContain("hogueras encendidas");
    expect(meterHtml(demoEra(1, { weak: true }).meters[0])).toContain("−10");
    expect(meterHtml(demoEra(0).meters[3])).toContain("falta 20");
    expect(meterHtml(demoEra(0, { low: true }).meters[4])).toContain("bajo el piso");
  });
  it("el panel muestra la etapa de crisis, los días que faltan, el legado y la historia", () => {
    const t = eraPanelHtml(demoEra(1));
    expect(t).toContain("21 días");
    // REV5-16: el texto de la etapa ya dice "Primera crisis": sin "Etapa 1 de 3:" delante.
    expect(t).toContain("Primera crisis: el hambre de los que ya no cazan");
    expect(t).not.toContain("Etapa 1 de 3: Primera");
    const a = eraPanelHtml(demoEra(0, { era: "asentamiento" }));
    expect(a).toContain("Edad Dorada");
    expect(a.indexOf("Entró en la Era del Asentamiento")).toBeLessThan(a.indexOf("fundó la colonia"));
    const e0 = eraPanelHtml(demoEra(0));
    expect(e0).toContain("Qué falta");
    // REV5-03: lo que más puede sumar de cada medidor incompleto.
    expect(e0).toContain("0 instituciones sabidas: hasta +40");
    expect(e0).toContain("0 nacidos en la colonia: hasta +30");
  });
  it("avisa antes: se acerca otra era, un medidor bajo el piso; y luego el comienzo y la etapa", () => {
    expect(eraNotices(null, demoEra(0))).toEqual([]);
    const near = eraNotices(demoEra(0), { ...demoEra(0, { near: true }), meters: demoEra(0, { near: true }).meters.map((m, i) => (i === 3 ? { ...m, value: 40 } : m)) });
    expect(near.map((n) => n.kind)).toEqual(["cerca"]);
    expect(near[0].text).toContain("Instituciones");
    expect(eraNotices(demoEra(0), demoEra(0, { low: true })).map((n) => n.kind)).toEqual(["piso"]);
    expect(eraNotices(demoEra(0), demoEra(1)).map((n) => n.kind)).toEqual(["transicion"]);
    const st2 = { ...demoEra(1), stage: 2, stageText: "la ronda" };
    expect(eraNotices(demoEra(1), st2)).toEqual([{ kind: "etapa", text: "la ronda" }]);
    expect(eraNotices(demoEra(0), demoEra(2)).map((n) => n.kind)).toEqual(["retroceso"]);
    expect(eraNotices(demoEra(2), demoEra(0)).map((n) => n.kind)).toEqual(["frena"]);
  });
  it("el cambio de era (y la caída) son avisos grandes con su carta", () => {
    const up = eraNotices(demoEra(1), demoEra(0, { era: "asentamiento" }));
    expect(up).toEqual([{ kind: "cambio", text: "Comienza la Era del Asentamiento", big: true }]);
    expect(eraNotices(demoEra(0, { era: "asentamiento" }), demoEra(2))[0]).toMatchObject({ kind: "caida", big: true });
    const h = eraMomentHtml(demoEra(0, { era: "asentamiento" }), "cambio");
    expect(h).toContain("Una nueva era");
    expect(h).toContain("Edad Dorada");
  });
  it("Pendientes de la era", () => {
    expect(eraPending(demoEra(0))).toEqual([]);
    // REV5-14: la crisis ya está en Pendientes como carta mientras no se responde; la era no la repite.
    expect(eraPending(demoEra(1))).toEqual([]);
    // REV5-07: si flaquea, los días que quedan para recuperarlo.
    expect(eraPending(demoEra(1, { weak: true }), 2)[0]).toMatchObject({ rank: 4, key: "era:weak", text: "Energía bajo el umbral: 4 días para recuperarlo" });
    expect(eraPending(demoEra(2))[0]).toMatchObject({ rank: 3, text: "Retroceso de era: quedan 16 días" });
    expect(eraPending(demoEra(0, { low: true }))[0]).toMatchObject({ rank: 6, key: "era:piso" });
  });
});

describe("Revisión fase 5: textos de la pantalla", () => {
  it("REV5-03: las partes en 0 salen primero, con su máximo y lo que falta", () => {
    const m = demoEra(0).meters.find((x) => x.id === "poblacion")!;
    const rs = sortedReasons(m);
    expect(rs[0].label).toBe("0 nacidos en la colonia");
    const h = meterHtml(m);
    expect(h).toContain("→ 0 nacidos en la colonia");
    expect(h).toContain("0 / 30");
    expect(h).toContain("falta 30");
    // Sin máximo (núcleo viejo), una parte en 0 también cuenta como lo que falta.
    const old = { ...m, reasons: [{ label: "a", value: 10 }, { label: "b", value: 0 }] };
    expect(sortedReasons(old)[0].label).toBe("b");
  });
  it("REV5-07: en la transición que flaquea, el panel dice los días que quedan", () => {
    const h = phaseHtml(demoEra(1, { weak: true }), 1);
    expect(h).toContain("Energía bajo el umbral");
    expect(h).toContain("5 días");
    expect(phaseHtml({ ...demoEra(1, { weak: true }), weakDaysLeft: 2 } as EraView)).toContain("2 días");
  });
  it("REV5-07: cada opción de las crisis muestra su efecto en los medidores", () => {
    const fire = crisisOptionNotes("era_crisis_fuego", 3, demoEra(1).meters)!;
    expect(fire[2]).toContain("🔥 −10 energía · 15 días");
    expect(fire[0]).toContain("🔥 +8 energía, 🛡 −4 estabilidad · 15 días");
    expect(fire[2]).toContain("😞 ánimo −6");
    expect(crisisOptionNotes("era_crisis_fuego", 3, demoEra(1, { weak: true }).meters)![2]).toContain("⚠ energía quedaría en 43/60");
    for (const id of DEMO_CRISES) {
      const n = crisisOptionNotes(id, demoCrisisCard(id, demoEra(1).meters, 0)!.options.length)!;
      expect(n.length).toBeGreaterThan(1);
      for (const line of n) expect(line).not.toBe("");
    }
    expect(crisisOptionNotes("otra_cosa", 2)).toBeUndefined();
  });
  it("REV5-13: la carta de nueva era dice qué cambia y no se contradice", () => {
    const n = eraMomentHtml(demoEra(0, { era: "asentamiento", legacy: "normal" }), "cambio");
    expect(n).toContain("cada medidor ahora pide <b>75</b>");
    expect(n).toContain("retroceso");
    expect(n).not.toContain("sin legado especial");
    expect(n).not.toContain("◇ Legado");
    const g = eraMomentHtml(demoEra(0, { era: "asentamiento", legacy: "dorada" }), "cambio");
    expect(g).toContain("☀ Edad Dorada");
    expect(g).not.toContain("Edad Dorada: el saber");
  });
  it("REV5-05: una línea sin nadie avanza despacio, no está detenida", () => {
    const l = { ...DEMO_SABER.lines[0], assigned: null, assignedAgent: -1, etaDays: null, progress: 27 };
    const h = lineCardHtml(l);
    expect(h).not.toContain("detenida");
    expect(h).toContain("despacio");
    expect(lineCardHtml({ ...l, idleEtaDays: 12 } as typeof l)).toContain("despacio (~12 días)");
    expect(saberPanelHtml(DEMO_SABER)).toContain("avanza despacio");
    expect(candidatesHtml({ ...DEMO_SABER.lines[0], assignedAgent: 3 }, DEMO_CANDIDATES)).not.toContain("detenida");
  });
  it("REV5-11: todas las filas de quién indaga con la misma escala (puntos, palabra y días)", () => {
    const h = candidatesHtml(DEMO_SABER.lines[0], DEMO_CANDIDATES);
    expect(h).toContain("Agricultura 9 · ●●● buena");
    expect(h).toContain("Agricultura 3 · ●●○ regular");
    expect(h).toContain("Agricultura 1 · ●○○ poca");
    expect(h).not.toMatch(/: (puede|le cuesta|buena mano)/);
    expect(chanceNote("Medicina 2 · ●○○ poca")).toBe("Medicina 2 · ●○○ poca");
  });
  it("REV5-14: las ideas sin nadie no van a Pendientes antes del día 10", () => {
    const idle = { ...DEMO_SABER, lines: DEMO_SABER.lines.map((l) => ({ ...l, assigned: null })) };
    expect(saberPending(idle, 3).some((p) => p.key.startsWith("sl"))).toBe(false);
    expect(saberPending(idle, 10).some((p) => p.key.startsWith("sl"))).toBe(true);
  });
});
