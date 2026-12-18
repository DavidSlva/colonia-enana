import { describe, it, expect } from "vitest";
import {
  cleanRefs, parrafoHtml, yearsLabel, parseMarcador, firstVisible, consultaDe, juntarPagina, mismoFiltro, indiceHtml, relatoHtml,
  registroHtml, mitosHtml, biografiaHtml, resumenLineas, roman, FILTRO_INICIAL, PAGE, MAX_LIMIT, GRUPOS,
} from "./cronica-ui";
import { answerCronica, sanitize, page, refsDeNombres, legacyCronica, type LegacyLine } from "./cronica-data";
import { demoCronica, marcado, DEMO_PEOPLE } from "./cronica-fixtures";
import { HechoTipo, type HechoView, type Parrafo } from "../core/cronica/api";
import { TICKS_PER_YEAR, TICKS_PER_DAY } from "../core/calendar";

/** Lo que queda del HTML como texto (para comparar sin etiquetas). */
const plain = (h: string) => h.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

describe("Fase 6: párrafos con referencias", () => {
  const p: Parrafo = {
    text: "Hilda guardó el fuego en Dûm Karak.",
    refs: [
      { at: 25, len: 9, kind: "palabra", id: "Dûm Karak", gloss: "Dûm Karak: «hondo fuego»" },
      { at: 0, len: 5, kind: "persona", id: 7 },
      { at: 13, len: 8, kind: "saber", id: "fuego_guardado" },
    ],
  };

  it("cada referencia es un botón con su tipo e id, en orden, y el texto queda igual", () => {
    const h = parrafoHtml(p);
    expect(h.match(/data-ref="(\w+)"/g)).toEqual(['data-ref="persona"', 'data-ref="saber"', 'data-ref="palabra"']);
    expect(h).toContain('data-id="7"');
    expect(h).toContain('data-gloss="Dûm Karak: «hondo fuego»"');
    expect(plain(h).replace("💭", "")).toBe(p.text);
  });

  it("escapa el texto y los ids (nada de HTML que venga de la partida)", () => {
    const h = parrafoHtml({ text: "<b>Orm</b> & \"x\"", refs: [{ at: 3, len: 3, kind: "persona", id: "1\"><script>" }] });
    expect(h).not.toContain("<b>");
    expect(h).not.toContain("<script>");
    expect(plain(h)).toBe("<b>Orm</b> & \"x\"");
  });

  it("descarta referencias que se salen del texto, vacías o que se pisan", () => {
    const refs = cleanRefs("abcdefghij", [
      { at: 2, len: 3, kind: "persona", id: 1 },
      { at: 3, len: 2, kind: "persona", id: 2 }, // pisa a la anterior
      { at: 8, len: 5, kind: "persona", id: 3 }, // se sale
      { at: 6, len: 0, kind: "persona", id: 4 }, // vacía
      { at: -1, len: 2, kind: "persona", id: 5 },
      { at: 6, len: 2, kind: "lugar", id: "x" },
    ]);
    expect(refs.map((r) => r.id)).toEqual([1, "x"]);
  });

  it("el marcado de los datos de ejemplo arma las posiciones bien", () => {
    const m = marcado("Llegó [[p:4]] y habló de [[w:Ozrem]] en [[c:2|el invierno]].");
    for (const r of m.refs) expect(m.text.slice(r.at, r.at + r.len).length).toBe(r.len);
    expect(m.text).toBe("Llegó Tilsa Cobreviejo y habló de Ozrem en el invierno.");
    expect(m.refs.map((r) => r.kind)).toEqual(["persona", "palabra", "capitulo"]);
    expect(m.refs[1].gloss).toContain("la que guarda la brasa");
  });
});

describe("Fase 6: índice, capítulo y marcador", () => {
  it("años del capítulo", () => {
    expect(yearsLabel({ fromTick: 0, toTick: 10 })).toBe("Año 1");
    expect(yearsLabel({ fromTick: 0, toTick: TICKS_PER_YEAR * 2 + 5 })).toBe("Años 1–3");
    expect(yearsLabel({ fromTick: TICKS_PER_YEAR, toTick: null })).toBe("Desde el año 2 · sigue");
  });

  it("romanos", () => {
    expect([1, 4, 9, 14, 40, 2026].map(roman)).toEqual(["I", "IV", "IX", "XIV", "XL", "MMXXVI"]);
  });

  it("marcador: se lee o se ignora si está dañado", () => {
    expect(parseMarcador('{"chapter":3,"para":5}')).toEqual({ chapter: 3, para: 5 });
    expect(parseMarcador('{"chapter":"x"}')).toBeNull();
    expect(parseMarcador("{roto")).toBeNull();
    expect(parseMarcador(null)).toBeNull();
  });

  it("primer párrafo visible", () => {
    expect(firstVisible([100, 200, 300], 0)).toBe(0);
    expect(firstVisible([100, 200, 300], 150)).toBe(1);
    expect(firstVisible([100, 200, 300], 1000)).toBe(2);
  });

  it("el índice ofrece seguir donde quedó o empezar", () => {
    const api = demoCronica();
    const ch = api.chapters();
    expect(indiceHtml(ch, null)).toContain("Leer desde el principio");
    const h = indiceHtml(ch, { chapter: 2, para: 3 });
    expect(h).toContain("Seguir leyendo");
    expect(h).toContain('data-chapter="2" data-para="3"');
    expect(h).toContain("aquí quedaste");
    expect(indiceHtml([], null)).toContain("Todavía no hay nada");
  });

  it("un capítulo lleva título, párrafos y el que sigue", () => {
    const api = demoCronica();
    const ch = api.chapters();
    const h = relatoHtml(api.relato(1), ch);
    expect(h).toContain("Capítulo I");
    expect(h).toContain('class="rd-p first"');
    expect(h).toContain(`data-chapter="2" class="next"`);
    const last = relatoHtml(api.relato(3), ch);
    expect(last).toContain("Desde el año 2 · sigue");
    expect(last).toContain('data-go="index"');
  });
});

describe("Fase 6: registro paginado bajo pedido", () => {
  it("la consulta sale del filtro y la página", () => {
    expect(consultaDe(FILTRO_INICIAL, 0)).toEqual({ order: "nuevos", limit: PAGE, offset: 0 });
    const q = consultaDe({ group: "muertes", important: true, person: { id: 3, name: "Orm" }, order: "cronologico" }, 2);
    expect(q).toEqual({ order: "cronologico", limit: PAGE, offset: 2 * PAGE, kinds: [HechoTipo.Muerte], minImportance: 2, person: 3 });
  });

  it("cada tipo de hecho está en un grupo (salvo Todo)", () => {
    const all = new Set(GRUPOS.flatMap((g) => (g.kinds ? [...g.kinds] : [])));
    for (let k = 0; k <= HechoTipo.Otro; k++) expect(all.has(k)).toBe(true);
  });

  it("juntar páginas: la primera reemplaza, la que sigue se suma, las viejas se descartan", () => {
    const f = (n: number) => Array.from({ length: n }, (_, i) => ({ tick: i }) as HechoView);
    const q0 = consultaDe(FILTRO_INICIAL, 0);
    const a = juntarPagina(null, q0, f(25))!;
    expect(a.facts).toHaveLength(25);
    const b = juntarPagina(a, { ...q0, offset: 25 }, f(10))!;
    expect(b.facts).toHaveLength(35);
    expect(juntarPagina(b, { ...q0, offset: 25 }, f(10))).toBeNull(); // repetida
    expect(juntarPagina(b, { ...q0, offset: 35, kinds: [HechoTipo.Muerte] }, f(10))).toBeNull(); // otro filtro
    expect(juntarPagina(null, { ...q0, offset: 25 }, f(10))).toBeNull();
  });

  it("mismo filtro aunque el worker ordene distinto los campos", () => {
    const q = consultaDe({ ...FILTRO_INICIAL, group: "saber", important: true }, 0);
    expect(mismoFiltro(sanitize(q), q)).toBe(true);
    expect(mismoFiltro(sanitize({ ...q, minImportance: 3 }), q)).toBe(false);
  });

  it("el worker acota el pedido: nunca más de MAX_LIMIT ni desplazamientos raros", () => {
    expect(sanitize({ limit: 100000, offset: -5 })).toMatchObject({ limit: MAX_LIMIT, offset: 0, order: "nuevos" });
    expect(sanitize({ kinds: [1, 99, -1, 2.5 as number], minImportance: 7 as 2 })).toEqual({ kinds: [1], order: "nuevos", limit: 25, offset: 0 });
    expect(sanitize(undefined)).toEqual({ limit: 25, offset: 0 });
  });

  it("los datos de ejemplo paginan como el núcleo: páginas sin repetir hasta el total", () => {
    const api = demoCronica();
    const q = consultaDe(FILTRO_INICIAL, 0);
    const total = api.count(q);
    expect(total).toBeGreaterThan(PAGE * 2);
    let have: { q: typeof q; facts: HechoView[] } | null = null;
    for (let off = 0; off < total; off += PAGE) {
      const r = answerCronica(api, { type: "cronica", q: { ...q, offset: off } });
      if (r?.type !== "cronica") throw new Error("sin respuesta");
      expect(r.facts.length).toBeLessThanOrEqual(PAGE);
      expect(r.total).toBe(total);
      have = juntarPagina(have, r.q, r.facts);
    }
    expect(have!.facts).toHaveLength(total);
    const ticks = have!.facts.map((f) => f.tick);
    expect([...ticks].sort((a, b) => b - a)).toEqual(ticks); // más nuevos primero
  });

  it("filtrar por persona, tipo e importancia", () => {
    const api = demoCronica();
    const muertes = api.facts({ kinds: [HechoTipo.Muerte] });
    expect(muertes.map((h) => h.grave)).toEqual([0, 3]);
    const orm = api.facts({ person: 3, order: "cronologico" });
    expect(orm.map((h) => h.kind)).toContain(HechoTipo.Muerte);
    expect(orm.length).toBeLessThan(api.count({}));
    expect(api.facts({ minImportance: 3, limit: 50 }).every((h) => h.importance === 3)).toBe(true);
  });

  it("el registro dice cuántos quedan y ofrece la página que sigue", () => {
    const api = demoCronica();
    const q = consultaDe(FILTRO_INICIAL, 0);
    const h = registroHtml(FILTRO_INICIAL, api.facts(q), api.count(q));
    expect(h).toContain('data-more="1"');
    expect(h).toMatch(/Ver 25 más · quedan \d+/);
    expect(registroHtml({ ...FILTRO_INICIAL, group: "muertes" }, [], 0)).toContain("Nada con este filtro");
    expect(registroHtml(FILTRO_INICIAL, null, 0)).toContain("Cargando");
  });
});

describe("Fase 6: versión para no rearmar", () => {
  it("si la pantalla ya tiene la versión, el worker no responde", () => {
    const api = demoCronica();
    const r = answerCronica(api, { type: "relato", chapter: null });
    expect(r?.type).toBe("relato");
    if (r?.type !== "relato") return;
    expect(r.view).toBeNull();
    expect(r.chapters).toHaveLength(3);
    expect(answerCronica(api, { type: "relato", chapter: 2, v: r.v })).toBeNull();
    expect(answerCronica(api, { type: "mitos", v: r.v })).toBeNull();
    // -1: el último capítulo
    const last = answerCronica(api, { type: "relato", chapter: -1 });
    expect(last?.type === "relato" && last.view?.chapter.id).toBe(3);
    // un capítulo que no existe: solo el índice
    const none = answerCronica(api, { type: "relato", chapter: 99 });
    expect(none?.type === "relato" && none.view).toBeNull();
  });
});

describe("Fase 6: leyendas y biografías", () => {
  it("cada mito trae lo que de verdad pasó", () => {
    const list = demoCronica().myths();
    const h = mitosHtml(list);
    expect(h.match(/Lo que de verdad pasó/g)).toHaveLength(list.length);
    expect(h).toContain('data-grave="3"');
    expect(mitosHtml([])).toContain("Todavía no hay leyendas");
  });

  it("biografía con epíteto traducible, párrafos y hechos plegados", () => {
    const b = demoCronica().biography(0);
    const h = biografiaHtml(b, { registro: true });
    expect(h).toContain('data-ref="palabra" data-id="Ozrem"');
    expect(h).toContain("la que guarda la brasa");
    expect(h).toContain("<details");
    expect(h).toContain('data-bio-registro="0"');
  });

  it("resumen al volver: los notables, con estrella los grandes", () => {
    const facts = demoCronica().facts({ minImportance: 2, limit: 3 });
    const l = resumenLineas(facts);
    expect(l).toHaveLength(3);
    expect(l.every((x) => typeof x === "string" && x.length > 0)).toBe(true);
    expect(resumenLineas(demoCronica().facts({ minImportance: 3, limit: 1 }))[0].startsWith("★ ")).toBe(true);
  });
});

describe("Fase 6: crónica de respaldo (partidas sin el núcleo)", () => {
  const names = ["Agna Piedrahonda", "Agna", "Borin"];
  const lines: LegacyLine[] = [
    { tick: 5, text: "Agna Piedrahonda encuentra cobre.", importance: 2, names: [], persons: [0] },
    { tick: 3 * TICKS_PER_DAY, text: "👶 Nació Borin, hijo de Agna Piedrahonda.", importance: 2, names: [], persons: [2, 0] },
    { tick: TICKS_PER_YEAR + 7, text: "🪦 Murió Agna Piedrahonda, de vejez, a los 80 años.", importance: 2, names: [], persons: [0], grave: 0 },
    { tick: TICKS_PER_YEAR + 9, text: "Encargo cumplido: piedra.", importance: 1, names: [], persons: [] },
  ];

  it("nombres a referencias: el largo antes que el corto y sin pisarse", () => {
    const r = refsDeNombres("Agna Piedrahonda vio a Agna y a Borin.", [{ id: 1, name: "Agna" }, { id: 0, name: "Agna Piedrahonda" }, { id: 2, name: "Borin" }]);
    expect(r.map((x) => [x.at, x.len, x.id])).toEqual([[0, 16, 0], [23, 4, 1], [32, 5, 2]]);
  });

  it("capítulo por año, relato por estación y biografía con sus hechos", () => {
    const api = legacyCronica(() => lines, (p) => names[p]);
    const ch = api.chapters();
    expect(ch.map((c) => c.toTick === null)).toEqual([false, true]);
    expect(api.count({})).toBe(4);
    expect(api.facts({ kinds: [HechoTipo.Muerte] })[0].grave).toBe(0);
    expect(api.facts({ kinds: [HechoTipo.Nacimiento] })).toHaveLength(1);
    const rel = api.relato(1);
    expect(rel.paragraphs).toHaveLength(1);
    const p = rel.paragraphs[0];
    expect(p.text.startsWith("En primavera, Agna Piedrahonda encuentra cobre.")).toBe(true);
    for (const r of p.refs) expect(p.text.slice(r.at, r.at + r.len)).toBe(names[r.id as number]);
    expect(api.biography(0).facts).toHaveLength(3);
    const v = api.version();
    expect(api.version()).toBe(v);
  });

  it("filtrar con page", () => {
    const all = [0, 1, 2, 3].map((i) => ({ tick: i, kind: HechoTipo.Otro, importance: (i % 3) + 1, persons: [i] }));
    expect(page(all, { order: "cronologico", limit: 2, offset: 1 }).items.map((x) => x.tick)).toEqual([1, 2]);
    expect(page(all, { person: 2 }).total).toBe(1);
  });

  it("personas de ejemplo con nombre", () => {
    expect(DEMO_PEOPLE.every((p) => p.name.includes(" "))).toBe(true);
  });
});
