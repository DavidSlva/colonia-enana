import { describe, it, expect } from "vitest";
import {
  sortKnown, lineCardHtml, saberPanelHtml, rankCandidates, candidatesHtml, personSaberes, saberBadge, saberPending,
  saberChanges, learnerOptions, teacherOf, riskPhrase, CANDIDATES_SHOWN, lineCandidates, mergeCandidates, knownHtml,
} from "./saber-ui";
import { eraChip, eraNotices, eraPending, eraPanelHtml, meterHtml, shortEra, eraMomentHtml } from "./eras-ui";
import { buildPending } from "./pending";
import { DEMO_SABER, DEMO_CANDIDATES, demoEra } from "./saber-fixtures";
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
  it("la carta de una línea dice quién, el progreso y el riesgo; sin nadie, invita a elegir", () => {
    const h = lineCardHtml(DEMO_SABER.lines[0]);
    expect(h).toContain("Barro cocido");
    expect(h).toContain("42 %");
    expect(h).toContain("Hilda Brasaroja");
    expect(h).toContain("~5 días");
    expect(h).toContain("puede quemar la despensa");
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
  const people = [
    { agent: 1, name: "Ana", skills: { artesania: 2 }, traits: [] },
    { agent: 2, name: "Bo", skills: { artesania: 8 }, traits: ["Tozudo"] },
    { agent: 3, name: "Cira", skills: { artesania: 4 }, traits: ["Curiosa"], busy: "Hongo" },
  ];
  it("ordena por oficio del dominio y curiosidad", () => {
    const r = rankCandidates(people, "materiales");
    expect(r.map((c) => c.name)).toEqual(["Cira", "Bo", "Ana"]);
    expect(r[0].note).toContain("curiosa");
    expect(r[0].busy).toBe("Hongo");
    expect(r.every((c, i) => i === 0 || r[i - 1].chance >= c.chance)).toBe(true);
  });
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

describe("Fase 5: sugeridos del núcleo", () => {
  const line = { ...DEMO_SABER.lines[1], candidates: [{ id: 4, name: "Agna", note: "curiosa", etaDays: 4 }, { id: 5, name: "Ruda", note: "", etaDays: 8 }] };
  it("la chance sale de los días (el más rápido = 100) y se muestran los días", () => {
    const c = lineCandidates(line)!;
    expect(c.map((x) => [x.agent, x.chance])).toEqual([[4, 100], [5, 50]]);
    expect(candidatesHtml(line, c)).toContain("~4 días");
    expect(lineCandidates(DEMO_SABER.lines[0])).toBeNull();
  });
  it("el resto va después, sin repetir ni el asignado, y por debajo de los sugeridos", () => {
    const rest = [{ agent: 5, name: "Ruda", chance: 90, note: "" }, { agent: 6, name: "Kael", chance: 80, note: "" }, { agent: 0, name: "Hilda", chance: 99, note: "" }];
    const m = mergeCandidates(lineCandidates(line)!, rest, 0);
    expect(m.map((c) => c.agent)).toEqual([4, 5, 6]);
    expect(m[2].chance).toBeLessThan(50);
  });
  it("el asignado sale primero marcado aunque el núcleo no lo sugiera", () => {
    const h = candidatesHtml({ ...DEMO_SABER.lines[0], candidates: [] }, []);
    expect(h).toContain("No hay nadie libre");
    const h2 = candidatesHtml(DEMO_SABER.lines[0], [{ agent: 9, name: "Otro", chance: 50, note: "" }]);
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
  it("la ficha dice qué saberes porta (único portador primero) y cuáles aprende", () => {
    expect(personSaberes(DEMO_SABER, 4)).toEqual([{ id: "curar_cuero", name: "Curtir con ceniza", role: "porta", only: true, risk: 2 }]);
    const nela = personSaberes(DEMO_SABER, 3);
    expect(nela.map((s) => s.role).sort()).toEqual(["aprende", "porta"]);
    expect(personSaberes(null, 3)).toEqual([]);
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
    expect(h).toContain("−6");
    expect(meterHtml(demoEra(0).meters[3])).toContain("falta 20");
    expect(meterHtml(demoEra(0, { low: true }).meters[4])).toContain("bajo el piso");
  });
  it("el panel muestra la etapa de crisis, los días que faltan, el legado y la historia", () => {
    const t = eraPanelHtml(demoEra(1));
    expect(t).toContain("21 días");
    expect(t).toContain("Etapa 1 de 3: el hambre de los que ya no cazan");
    const a = eraPanelHtml(demoEra(0, { era: "asentamiento" }));
    expect(a).toContain("Edad Dorada");
    expect(a.indexOf("Entró en la Era del Asentamiento")).toBeLessThan(a.indexOf("fundó la colonia"));
    expect(eraPanelHtml(demoEra(0))).toContain("Falta: Población, Instituciones");
  });
  it("avisa antes: se acerca otra era, un medidor bajo el piso; y luego el comienzo y la etapa", () => {
    expect(eraNotices(null, demoEra(0))).toEqual([]);
    const near = eraNotices(demoEra(0), { ...demoEra(0, { near: true }), meters: demoEra(0, { near: true }).meters.map((m, i) => (i === 3 ? { ...m, value: 40 } : m)) });
    expect(near.map((n) => n.kind)).toEqual(["cerca"]);
    expect(near[0].text).toContain("Instituciones");
    expect(eraNotices(demoEra(0), demoEra(0, { low: true })).map((n) => n.kind)).toEqual(["piso"]);
    expect(eraNotices(demoEra(0), demoEra(1)).map((n) => n.kind)).toEqual(["transicion"]);
    const st2 = { ...demoEra(1), stage: 2, stageText: "la ronda" };
    expect(eraNotices(demoEra(1), st2)).toEqual([{ kind: "etapa", text: "Etapa 2: la ronda" }]);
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
    expect(eraPending(demoEra(1))[0]).toMatchObject({ rank: 5, key: "era:st1" });
    expect(eraPending(demoEra(2))[0]).toMatchObject({ rank: 3, text: "Retroceso de era: quedan 16 días" });
    expect(eraPending(demoEra(0, { low: true }))[0]).toMatchObject({ rank: 6, key: "era:piso" });
  });
});
