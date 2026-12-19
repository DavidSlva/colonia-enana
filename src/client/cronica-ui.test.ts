import { describe, it, expect, beforeAll } from "vitest";
import {
  cleanRefs, parrafoHtml, yearsLabel, parseMarcador, firstVisible, consultaDe, juntarPagina, mismoFiltro, indiceHtml, relatoHtml,
  registroHtml, mitosHtml, biografiaHtml, roman, FILTRO_INICIAL, PAGE, MAX_LIMIT, GRUPOS,
  refNear, pedidoRegistro,
} from "./cronica-ui";
import { answerCronica, sanitize } from "./cronica-data";
import { demoPartida } from "./cronica-fixtures";
import { HechoTipo, type CronicaApi, type HechoView, type Parrafo } from "../core/cronica/api";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../core/calendar";

/** La crónica de ejemplo: una partida real corta (la misma que `?demo=cronica`, con menos años). */
let api: CronicaApi;
beforeAll(() => {
  api = demoPartida({ years: 2 }).api;
}, 60_000);

/** Lo que queda del HTML como texto (para comparar sin etiquetas). */
const plain = (h: string) => h.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

describe("Fase 6: párrafos con referencias", () => {
  const p: Parrafo = {
    text: "Hilda guardó el fuego en Turmazek.",
    refs: [
      { at: 25, len: 8, kind: "palabra", id: "Turmazek", gloss: "Turmazek: «hondo fuego»" },
      { at: 0, len: 5, kind: "persona", id: 7 },
      { at: 13, len: 8, kind: "saber", id: "fuego_guardado" },
    ],
  };

  it("cada referencia es un botón con su tipo e id, en orden, y el texto queda igual", () => {
    const h = parrafoHtml(p);
    expect(h.match(/data-ref="(\w+)"/g)).toEqual(['data-ref="persona"', 'data-ref="saber"', 'data-ref="palabra"']);
    expect(h).toContain('data-id="7"');
    expect(h).toContain('data-gloss="Turmazek: «hondo fuego»"');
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
    const ch = api.chapters();
    expect(ch.length).toBeGreaterThan(0);
    expect(indiceHtml(ch, null)).toContain("Leer desde el principio");
    const h = indiceHtml(ch, { chapter: ch[0].id, para: 3 });
    expect(h).toContain("Seguir leyendo");
    expect(h).toContain(`data-chapter="${ch[0].id}" data-para="3"`);
    expect(h).toContain("aquí quedaste");
    expect(indiceHtml([], null)).toContain("Todavía no hay nada");
  });

  it("un capítulo lleva título, párrafos y el que sigue; el último, volver al índice", () => {
    const ch = api.chapters();
    const h = relatoHtml(api.relato(ch[0].id), ch);
    expect(h).toContain("Capítulo I");
    expect(h).toContain('class="rd-p first"');
    if (ch.length > 1) expect(h).toContain(`data-chapter="${ch[1].id}" class="next"`);
    const last = relatoHtml(api.relato(ch[ch.length - 1].id), ch);
    expect(last).toContain("· sigue");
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

  it("la crónica de ejemplo pagina sin repetir hasta el total", () => {
    const q = consultaDe(FILTRO_INICIAL, 0);
    const total = api.count(q);
    expect(total).toBeGreaterThan(PAGE);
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

  it("el registro dice cuántos quedan y ofrece la página que sigue", () => {
    const q = consultaDe(FILTRO_INICIAL, 0);
    const h = registroHtml(FILTRO_INICIAL, api.facts(q), api.count(q));
    expect(h).toContain('data-more="1"');
    expect(h).toMatch(/Ver \d+ más · quedan \d+/);
    expect(registroHtml({ ...FILTRO_INICIAL, group: "muertes" }, [], 0)).toContain("Nada con este filtro");
    expect(registroHtml(FILTRO_INICIAL, null, 0)).toContain("Cargando");
  });
});

describe("Fase 6: versión para no rearmar", () => {
  it("si la pantalla ya tiene la versión, el worker no responde", () => {
    const r = answerCronica(api, { type: "relato", chapter: null });
    expect(r?.type).toBe("relato");
    if (r?.type !== "relato") return;
    expect(r.view).toBeNull();
    const ch = api.chapters();
    expect(r.chapters).toHaveLength(ch.length);
    expect(answerCronica(api, { type: "relato", chapter: ch[0].id, v: r.v })).toBeNull();
    expect(answerCronica(api, { type: "mitos", v: r.v })).toBeNull();
    // -1: el último capítulo
    const last = answerCronica(api, { type: "relato", chapter: -1 });
    expect(last?.type === "relato" && last.view?.chapter.id).toBe(ch[ch.length - 1].id);
    // un capítulo que no existe: solo el índice
    const none = answerCronica(api, { type: "relato", chapter: 9999 });
    expect(none?.type === "relato" && none.view).toBeNull();
  });
});

describe("REV6C-01: el Registro se pone al día al volver a abrirlo", () => {
  it("se pide siempre con la versión: sin cambios no hay respuesta; con un hecho nuevo, llega arriba y la cuenta sube", () => {
    const { sim, api: a } = demoPartida({ years: 0 });
    const open = (reg: { facts: HechoView[] } | null, regV: number | undefined) => answerCronica(a, pedidoRegistro(FILTRO_INICIAL, reg, regV));
    // Primera vez: sin nada, se pide sin versión.
    expect(pedidoRegistro(FILTRO_INICIAL, null, 7).v).toBeUndefined();
    const r1 = open(null, undefined);
    if (r1?.type !== "cronica") throw new Error("sin respuesta");
    const reg = juntarPagina(null, r1.q, r1.facts)!;
    // Se vuelve a abrir sin que pase nada: el worker no rearma.
    expect(open(reg, r1.v)).toBeNull();
    // Pasa algo y se vuelve a abrir: llega el hecho nuevo arriba, con más hechos.
    sim.cronica!.record({ t: sim.tick + 5 * TICKS_PER_DAY, k: HechoTipo.Otro, i: 2, x: "Un hecho nuevo del día cinco." });
    const r2 = open(reg, r1.v);
    if (r2?.type !== "cronica") throw new Error("el registro quedó congelado");
    expect(r2.total).toBe(r1.total + 1);
    expect(plain(parrafoHtml(r2.facts[0].text))).toContain("Un hecho nuevo del día cinco");
  });
});

const P = (text: string, refs: Parrafo["refs"] = []): Parrafo => ({ text, refs });
/** Hecho de prueba; `persona`: [nombre, id] (la referencia se ubica en el texto). */
const H = (tick: number, kind: HechoTipo, importance: 1 | 2 | 3, text: string, persona?: [string, number]): HechoView => ({
  tick, date: `t${tick}`, kind, importance,
  text: P(text, persona ? [{ at: text.indexOf(persona[0]), len: persona[0].length, kind: "persona", id: persona[1] }] : []),
});

describe("Fase 6: leyendas y biografías", () => {
  it("cada mito trae lo que de verdad pasó, con su lápida si la hay", () => {
    const origin = { ...H(40, HechoTipo.Muerte, 3, "Murió Orm, de frío.", ["Orm", 3]), grave: 3 };
    const h = mitosHtml([{ id: "m", title: "Orm y el invierno", paragraphs: [P("Dicen que Orm venció al invierno.")], origin }]);
    expect(h.match(/Lo que de verdad pasó/g)).toHaveLength(1);
    expect(h).toContain('data-grave="3"');
    expect(mitosHtml([])).toContain("Todavía no hay leyendas");
  });

  it("biografía con epíteto traducible, párrafos y hechos plegados", () => {
    const b = { person: 0, name: "Hilda Brasa", epithet: { word: "Ozrem", gloss: "la que guarda la brasa" }, paragraphs: [P("Hilda guardó el fuego.")], facts: [H(5, HechoTipo.Otro, 2, "Algo pasó.")] };
    const h = biografiaHtml(b, { registro: true });
    expect(h).toContain('data-ref="palabra" data-id="Ozrem"');
    expect(h).toContain("la que guarda la brasa");
    expect(h).toContain("<details");
    expect(h).toContain('data-bio-registro="0"');
  });

  it("las biografías de la partida de ejemplo se arman con sus hechos", () => {
    const f = api.facts({ limit: 50 }).find((x) => x.text.refs.some((r) => r.kind === "persona"));
    const id = f!.text.refs.find((r) => r.kind === "persona")!.id as number;
    const b = api.biography(id);
    expect(b.name.length).toBeGreaterThan(0);
    expect(biografiaHtml(b)).toContain('class="bio reading"');
  });
});

describe("Fase 6: resumen al volver y fin de la partida (REV6-05)", () => {
  it("el worker pasa la selección al núcleo: el fin empieza con la fundación y nada se repite", () => {
    expect(sanitize({ seleccion: "fin", limit: 4 })).toMatchObject({ seleccion: "fin", limit: 4 });
    expect(sanitize({ seleccion: "otra" as "fin" }).seleccion).toBeUndefined();
    expect(sanitize({ city: 2 }).city).toBe(2);
    expect(sanitize({ city: -1 }).city).toBeUndefined();
    const fin = answerCronica(api, { type: "cronica", q: { seleccion: "fin", limit: 4 }, tag: "fin" });
    if (fin?.type !== "cronica") throw new Error("sin respuesta");
    expect(fin.tag).toBe("fin");
    expect(fin.facts.length).toBeGreaterThan(0);
    expect(fin.facts.length).toBeLessThanOrEqual(4);
    expect(fin.facts[0].kind).toBe(HechoTipo.Fundacion);
    expect(new Set(fin.facts.map((f) => f.text.text)).size).toBe(fin.facts.length);
    const res = answerCronica(api, { type: "cronica", q: { seleccion: "resumen", limit: 3, fromTick: TICKS_PER_YEAR }, tag: "resumen" });
    if (res?.type !== "cronica") throw new Error("sin respuesta");
    expect(res.facts.length).toBeLessThanOrEqual(3);
    expect(new Set(res.facts.map((f) => f.text.text)).size).toBe(res.facts.length);
    expect(res.facts.every((f) => f.tick >= TICKS_PER_YEAR)).toBe(true);
    expect(res.facts.some((f) => /volvieron a trabajar/.test(f.text.text))).toBe(false);
  });
});

describe("Fase 6: área de toque de las referencias (REV6-12)", () => {
  /** Referencias falsas con sus rectángulos (como getClientRects). */
  const root = (rects: [number, number, number, number][]) => {
    const els = rects.map(([left, top, width, height], i) => ({
      i, getClientRects: () => [{ left, top, width, height, right: left + width, bottom: top + height }],
    }));
    return { querySelectorAll: () => ({ forEach: (fn: (e: unknown) => void) => els.forEach(fn) }) } as unknown as ParentNode;
  };
  const at = (r: ParentNode, x: number, y: number) => (refNear(r, x, y) as unknown as { i: number } | null)?.i ?? null;

  it("una referencia de 24 px de alto y 20 de ancho se toca en 44 × 44", () => {
    const r = root([[100, 100, 20, 24]]);
    expect(at(r, 110, 112)).toBe(0);
    expect(at(r, 110, 112 - 21)).toBe(0);
    expect(at(r, 110, 112 + 21)).toBe(0);
    expect(at(r, 110 - 21, 112)).toBe(0);
    expect(at(r, 110, 112 + 23)).toBeNull();
  });

  it("en renglones juntos gana la más cercana: cada una se toca en su centro y su mitad", () => {
    const r = root([[100, 100, 60, 24], [100, 124, 60, 24]]); // dos renglones seguidos de 24 px
    for (let k = 0; k < 10; k++) {
      expect(at(r, 130, 112 + k * 0.5)).toBe(0);
      expect(at(r, 130, 136 - k * 0.5)).toBe(1);
    }
    expect(at(r, 130, 100 - 9)).toBe(0); // arriba del primero, todavía en sus 44 px
    expect(at(r, 130, 148 + 9)).toBe(1);
  });
});
