/**
 * La crónica (fase 6): registro compacto, consultas, determinismo, guardar y seguir, partidas viejas, la lengua (con un
 * doble), relato y biografías con referencias válidas, y costo. La prueba larga (un siglo) está en cronica.slow.test.ts.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { saveSim, loadSim } from "../save";
import { stateHash } from "../hash";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { newStrategy, strategyDay } from "../testing/estrategia";
import { HechoStore, MINOR_BUDGET, MINOR_SLACK } from "./store";
import { cronicaOf, setLengua, type Cronica } from ".";
import { firstSentence, TB } from "./texto";
import { chronicleOf } from "../events";
import { CRONICA_BLOB, HechoTipo, SIGNIFICADOS, type ClaseNombre, type LenguaApi, type NombreGenerado, type Parrafo } from "./api";

function play(seed: number, days: number, sim?: Sim): Sim {
  const s = sim ?? new Sim({ w: 48, h: 48, d: 4, seed, colonists: 8 });
  if (!sim) registerSystems(s);
  const strat = newStrategy();
  for (let d = 0; d < days; d++) {
    strategyDay(s, strat);
    for (let t = 0; t < TICKS_PER_DAY; t++) s.step();
  }
  return s;
}

/** Todas las referencias caen dentro del texto, y las de persona dicen el nombre (o el de pila) de esa persona. */
function checkRefs(sim: Sim, p: Parrafo): void {
  for (const r of p.refs) {
    expect(r.at).toBeGreaterThanOrEqual(0);
    expect(r.at + r.len).toBeLessThanOrEqual(p.text.length);
    const cited = p.text.slice(r.at, r.at + r.len);
    if (r.kind === "persona") expect(sim.names[r.id as number].startsWith(cited)).toBe(true);
    if (r.kind === "palabra") expect(r.gloss).toBeTruthy();
  }
}

/** Doble de la lengua: palabras de dos sílabas inventadas con su traducción. */
class LenguaDoble implements LenguaApi {
  word(culture: number, meaning: (typeof SIGNIFICADOS)[number]): string {
    return `Zu${SIGNIFICADOS.indexOf(meaning) + culture}`;
  }
  name(culture: number, kind: ClaseNombre, seed: number): NombreGenerado {
    const a = ["Dum", "Kar", "Bel", "Tor"][seed % 4];
    const b = ["rak", "zen", "mir", "dul"][(seed >>> 3) % 4];
    return { word: `${a}${b}`, gloss: `${kind} ${culture}`, spanish: `el ${a}${b}` };
  }
  gloss(): string | null {
    return null;
  }
  describe(): { name: string; sample: NombreGenerado[] } {
    return { name: "el habla de prueba", sample: [] };
  }
}

describe("registro compacto", () => {
  it("compacta los menores viejos y nunca los importantes", () => {
    const st = new HechoStore();
    const N = MINOR_BUDGET + MINOR_SLACK + 500;
    for (let k = 0; k < N; k++) {
      const t = Math.floor((k * 20 * TICKS_PER_YEAR) / N);
      st.push({ t, k: HechoTipo.Nacimiento, i: 1, a: k, b: 0 });
      if (k % 50 === 0) st.push({ t, k: HechoTipo.Muerte, i: 3, a: k, n: 1, x: `Murió ${k}.` });
    }
    const important = (() => {
      let n = 0;
      for (let r = 0; r < st.len; r++) if (st.i[r] === 3) n++;
      return n;
    })();
    expect(st.needsCompaction()).toBe(true);
    const removed = st.compact(20 * TICKS_PER_YEAR);
    expect(removed).toBeGreaterThan(0);
    expect(st.minor).toBeLessThanOrEqual(MINOR_BUDGET);
    let still = 0;
    for (let r = 0; r < st.len; r++) if (st.i[r] === 3) still++;
    expect(still).toBe(important);
    // Las cuentas de lo fundido suman lo que se quitó.
    let folded = 0;
    for (const v of st.agg.values()) folded += v;
    expect(folded).toBe(removed);
    // Ticks siguen en orden y las cadenas siguen bien.
    for (let r = 1; r < st.len; r++) expect(st.t[r]).toBeGreaterThanOrEqual(st.t[r - 1]);
    for (let r = 0; r < st.len; r++) if (st.i[r] === 3) expect(st.get(r).x).toBe(`Murió ${st.a[r]}.`);
    // Ida y vuelta por el bloque.
    const back = HechoStore.fromBlob(JSON.parse(JSON.stringify(st.toBlob())));
    expect(back.toBlob()).toEqual(st.toBlob());
    expect(back.minor).toBe(st.minor);
  });
});

describe("la crónica en una partida", () => {
  let sim: Sim;
  let cr: Cronica;
  it("registra la fundación, lo que escribe el director, nacimientos, muertes y saber", () => {
    sim = play(3, 120);
    cr = cronicaOf(sim)!;
    expect(cr).toBeDefined();
    expect(sim.cronica).toBe(cr);
    const kinds = new Set<number>();
    for (let r = 0; r < cr.store.len; r++) kinds.add(cr.store.k[r]);
    expect(kinds.has(HechoTipo.Fundacion)).toBe(true);
    expect(kinds.has(HechoTipo.Descubrimiento)).toBe(true);
    // Todo lo de la crónica del director está en el registro (sin el tope de 300).
    const xs = new Set<string>();
    for (let r = 0; r < cr.store.len; r++) {
      const x = cr.store.getStr(cr.store.x[r]);
      if (x) xs.add(x);
    }
    for (const c of chronicleOf(sim)) expect(xs.has(c.x)).toBe(true);
  });

  it("consultas por persona, tipo, importancia, fecha y páginas", () => {
    const all = cr.count({});
    expect(all).toBe(cr.store.len);
    const imp = cr.facts({ minImportance: 3, order: "cronologico" });
    expect(imp.every((h) => h.importance === 3)).toBe(true);
    for (let k = 1; k < imp.length; k++) expect(imp[k].tick).toBeGreaterThanOrEqual(imp[k - 1].tick);
    const newest = cr.facts({ limit: 5 });
    expect(newest.length).toBe(5);
    for (let k = 1; k < newest.length; k++) expect(newest[k].tick).toBeLessThanOrEqual(newest[k - 1].tick);
    const page2 = cr.facts({ limit: 5, offset: 5 });
    expect(page2[0].tick).toBeLessThanOrEqual(newest[4].tick);
    const disc = cr.facts({ kinds: [HechoTipo.Descubrimiento] });
    expect(disc.length).toBe(cr.count({ kinds: [HechoTipo.Descubrimiento] }));
    expect(disc.every((h) => h.kind === HechoTipo.Descubrimiento)).toBe(true);
    const who = cr.store.a[cr.store.lowerBound(1)] >= 0 ? cr.store.a[cr.store.lowerBound(1)] : 0;
    const mine = cr.facts({ person: who, order: "cronologico" });
    expect(mine.length).toBeGreaterThan(0);
    const window = cr.facts({ fromTick: 30 * TICKS_PER_DAY, toTick: 60 * TICKS_PER_DAY });
    expect(window.every((h) => h.tick >= 30 * TICKS_PER_DAY && h.tick <= 60 * TICKS_PER_DAY)).toBe(true);
    // DREV-06: los hechos sin tipo propio se piden por familia (prefijo de `s`, lista en cronica/api.ts).
    cr.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "rareza:piedra_iman:aguja", x: "Una piedra que tira del hierro." });
    cr.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "agua:pozo", x: "Terminaron un pozo." });
    const raras = cr.count({ kinds: [HechoTipo.Otro], prefijo: "rareza:" });
    expect(raras).toBeGreaterThanOrEqual(1);
    let n = 0;
    for (let r = 0; r < cr.store.len; r++) if (cr.store.get(r).s?.startsWith("rareza:")) n++;
    expect(raras).toBe(n);
    expect(cr.facts({ prefijo: "agua:", limit: 1 })[0].text.text).toMatch(/pozo/);
    expect(cr.count({ prefijo: "ninguna-familia:" })).toBe(0);
    for (const h of cr.facts({ limit: 200 })) {
      expect(h.text.text.length).toBeGreaterThan(5);
      expect(h.text.text).not.toMatch(/\{|\}|undefined|NaN|  /);
      checkRefs(sim, h.text);
    }
  });

  it("capítulos, relato, biografías y mitos: texto limpio y referencias válidas, con caché por versión", () => {
    const chs = cr.chapters();
    expect(chs.length).toBeGreaterThan(0);
    expect(chs[0].fromTick).toBe(0);
    expect(chs[chs.length - 1].toTick).toBeNull();
    for (const ch of chs) {
      const rel = cr.relato(ch.id);
      expect(rel.chapter.title).toBe(ch.title);
      expect(rel.paragraphs.length).toBeGreaterThan(1);
      for (const p of rel.paragraphs) {
        expect(p.text).not.toMatch(/\{|\}|undefined|NaN| {2}| y {2}y /);
        checkRefs(sim, p);
      }
    }
    const v = cr.version();
    expect(cr.relato(chs[0].id)).toBe(cr.relato(chs[0].id)); // caché
    expect(cr.version()).toBe(v);
    for (let p = 0; p < 5; p++) {
      const b = cr.biography(p);
      expect(b.name).toBe(sim.names[p]);
      expect(b.paragraphs.length).toBeGreaterThan(0);
      for (const q of b.paragraphs) checkRefs(sim, q);
      for (let k = 1; k < b.facts.length; k++) expect(b.facts[k].tick).toBeGreaterThanOrEqual(b.facts[k - 1].tick);
    }
    const myths = cr.myths();
    expect(myths.length).toBeGreaterThan(0); // al menos los espíritus
    for (const m of myths) for (const q of m.paragraphs) checkRefs(sim, q);
  });
});

describe("determinismo y guardado", () => {
  it("misma semilla, misma crónica y mismo relato", () => {
    const a = play(11, 60);
    const b = play(11, 60);
    expect(new Uint8Array(a.saveHooks.get(CRONICA_BLOB)!())).toEqual(new Uint8Array(b.saveHooks.get(CRONICA_BLOB)!()));
    const ca = cronicaOf(a)!;
    const cb = cronicaOf(b)!;
    expect(ca.chapters()).toEqual(cb.chapters());
    expect(ca.relato(0)).toEqual(cb.relato(0));
    expect(stateHash(a)).toBe(stateHash(b));
  }, 60_000);

  it("leer no cambia la partida (la huella es la misma antes y después de armar todo)", () => {
    const a = play(5, 40);
    const h0 = stateHash(a);
    const c = cronicaOf(a)!;
    for (const ch of c.chapters()) c.relato(ch.id);
    for (let p = 0; p < 6; p++) c.biography(p);
    c.myths();
    c.facts({ limit: 50 });
    expect(stateHash(a)).toBe(h0);
  }, 60_000);

  it("guardar a mitad y seguir = no guardar", () => {
    const ref = play(7, 30);
    const mid = loadSim(saveSim(ref));
    registerSystems(mid);
    expect(stateHash(mid)).toBe(stateHash(ref));
    play(7, 25, ref);
    play(7, 25, mid);
    expect(new Uint8Array(mid.saveHooks.get(CRONICA_BLOB)!())).toEqual(new Uint8Array(ref.saveHooks.get(CRONICA_BLOB)!()));
    expect(stateHash(mid)).toBe(stateHash(ref));
    expect(cronicaOf(mid)!.relato(0)).toEqual(cronicaOf(ref)!.relato(0));
  }, 60_000);

  it("una partida vieja sin bloque siembra la crónica con lo que se puede rearmar", () => {
    const old = play(9, 200);
    const file = saveSim(old);
    const back = loadSim(file);
    delete back.restoreBlobs![CRONICA_BLOB];
    registerSystems(back);
    const c = cronicaOf(back)!;
    const pe = back.people as unknown as { count: number; deathTick: Int32Array; mother: Int32Array };
    let deaths = 0;
    let births = 0;
    for (let p = 0; p < pe.count; p++) {
      if (pe.deathTick[p] > 0) deaths++;
      if (pe.mother[p] > 0) births++;
    }
    expect(c.count({ kinds: [HechoTipo.Muerte] })).toBe(deaths);
    expect(c.count({ kinds: [HechoTipo.Nacimiento] })).toBe(births);
    expect(c.count({ kinds: [HechoTipo.Fundacion] })).toBe(1);
    expect(c.count({ kinds: [HechoTipo.Descubrimiento] })).toBeGreaterThan(0);
    // Ticks en orden, y el relato se arma.
    for (let r = 1; r < c.store.len; r++) expect(c.store.t[r]).toBeGreaterThanOrEqual(c.store.t[r - 1]);
    const chs = c.chapters();
    expect(c.relato(chs[chs.length - 1].id).paragraphs.length).toBeGreaterThan(0);
    // Y sigue jugándose igual después.
    play(9, 5, back);
    expect(c.store.t[c.store.len - 1]).toBeGreaterThanOrEqual(200 * TICKS_PER_DAY);
  }, 120_000);
});

describe("la lengua para los nombres propios", () => {
  it("con una lengua conectada, el lugar y las obras llevan nombre y traducción tocables", () => {
    const sim = play(3, 30);
    const c = cronicaOf(sim)!;
    const v0 = c.version();
    setLengua(sim, new LenguaDoble());
    expect(c.version()).toBeGreaterThan(v0);
    const rel = c.relato(0);
    const words = rel.paragraphs.flatMap((p) => p.refs.filter((r) => r.kind === "palabra"));
    expect(words.length).toBeGreaterThan(0);
    expect(words[0].gloss).toBeTruthy();
    for (const p of rel.paragraphs) checkRefs(sim, p);
    setLengua(sim, null);
  }, 60_000);
});

describe("costo", () => {
  it("registrar es barato y las vistas se arman bajo pedido", () => {
    const st = new HechoStore();
    const t0 = performance.now();
    for (let k = 0; k < 200_000; k++) {
      st.push({ t: k * 10, k: HechoTipo.Nacimiento, i: k % 97 === 0 ? 2 : 1, a: k, b: k >> 1 });
      if (st.needsCompaction()) st.compact(k * 10);
    }
    const ms = performance.now() - t0;
    // 200 000 hechos (un siglo con miles de colonos): por debajo de 0,005 ms cada uno en promedio.
    expect(ms / 200_000).toBeLessThan(0.005);
    expect(st.len).toBeLessThan(20_000);
    const sim = play(4, 80);
    const c = cronicaOf(sim)!;
    const t1 = performance.now();
    for (const ch of c.chapters()) c.relato(ch.id);
    c.biography(0);
    c.myths();
    expect(performance.now() - t1).toBeLessThan(500);
  }, 60_000);
});

describe("cierre de la fase 6: lo que pidieron la revisión y la auditoría", () => {
  const first = (sim: Sim, p: number) => sim.names[p].split(" ")[0];
  let sim: Sim;
  let c: Cronica;
  const last = () => c.facts({ limit: 1 })[0];

  it("(REV6-01) un descubrimiento de dos nombra a quien tuvo la idea y a quien la terminó, con su papel", () => {
    sim = play(3, 20);
    c = cronicaOf(sim)!;
    const why = `${sim.names[2]} vio humear un tronco mojado.`;
    for (let k = 0; k < 8; k++) {
      c.record({ t: sim.tick + k, k: HechoTipo.Descubrimiento, i: 3, a: 1, b: 2, s: "fuego", s2: why });
      const h = last();
      expect(h.text.text).toContain(first(sim, 1));
      expect(h.text.text).toContain(first(sim, 2));
      const ids = new Set(h.text.refs.filter((r) => r.kind === "persona").map((r) => r.id));
      expect(ids.has(1) && ids.has(2)).toBe(true);
      checkRefs(sim, h.text);
    }
    // Sin otra persona (o la misma): solo quien la terminó.
    c.record({ t: sim.tick + 9, k: HechoTipo.Descubrimiento, i: 3, a: 1, s: "fuego", s2: `${sim.names[1]} vio humear un tronco mojado.` });
    expect(last().text.text).not.toContain(first(sim, 2));
  });

  it("(REV6-06) un saber perdido sin muerte justo antes no inventa que alguien murió", () => {
    for (let k = 0; k < 6; k++) {
      c.record({ t: sim.tick + 20 + k, k: HechoTipo.SaberPerdido, i: 3, s: "fuego" });
      expect(last().text.text).not.toMatch(/muri/i);
    }
  });

  it("(REV6-03) la primera frase no se corta dentro de las comillas", () => {
    const tb = new TB();
    tb.text = "Lo llamaron «¡Derrumbe! ¿Otra vez?» los que estaban. Después hubo calma.";
    expect(firstSentence(tb).text).toBe("Lo llamaron «¡Derrumbe! ¿Otra vez?» los que estaban.");
  });

  it("(AUD6-03) la misma carta de importancia 3 dos veces en poco tiempo: la segunda baja a 2", () => {
    // Años después de lo jugado: un derrumbe de verdad en los 20 días (el director de clásico, desde el 2026-12-24, ya
    // no separa los golpes como antes) no cuenta como "la primera vez".
    const t = sim.tick + 8 * TICKS_PER_YEAR;
    c.record({ t, k: HechoTipo.Carta, i: 3, s: "subsuelo_derrumbe", x: "La sala grande se derrumbó." });
    c.record({ t: t + TICKS_PER_DAY, k: HechoTipo.Carta, i: 3, s: "subsuelo_derrumbe", x: "La sala grande se derrumbó." });
    const two = c.facts({ limit: 2 });
    expect(two.map((h) => h.importance)).toEqual([2, 3]);
    // Pasados unos años vuelve a contar como la primera vez.
    c.record({ t: t + 6 * TICKS_PER_YEAR, k: HechoTipo.Carta, i: 3, s: "subsuelo_derrumbe", x: "La sala grande se derrumbó." });
    expect(last().importance).toBe(3);
  });

  it("ciudad (varias ciudades): se guarda solo si aparece y se puede consultar", () => {
    const st = new HechoStore();
    st.push({ t: 1, k: HechoTipo.Nacimiento, i: 1, a: 0 });
    expect("c" in st.toBlob()).toBe(false);
    st.push({ t: 2, k: HechoTipo.Nacimiento, i: 1, a: 1, c: 2 });
    const back = HechoStore.fromBlob(JSON.parse(JSON.stringify(st.toBlob())));
    expect(back.get(0).c).toBeUndefined();
    expect(back.get(1).c).toBe(2);
    const t = sim.tick + 7 * TICKS_PER_YEAR;
    c.record({ t, k: HechoTipo.Lugar, i: 1, s: "nivel", n: 9, c: 3 });
    expect(c.facts({ city: 3 }).map((h) => h.tick)).toEqual([t]);
    expect(c.facts({ city: 0 }).some((h) => h.tick === t)).toBe(false);
    expect(c.count({ city: 0 }) + 1).toBe(c.count({}));
  });

  it("(AUD6-01) el registro guardado a mitad sigue igual que sin guardar (también cuándo compacta)", () => {
    const PER_YEAR = 1400;
    const step = Math.floor(TICKS_PER_YEAR / PER_YEAR);
    const run = (saveAt: number | null) => {
      let st = new HechoStore();
      let t = 0;
      for (let k = 0; k < PER_YEAR * 12; k++) {
        t += step;
        if (k === saveAt) st = HechoStore.fromBlob(JSON.parse(JSON.stringify(st.toBlob())));
        st.push({ t, k: HechoTipo.Nacimiento, i: 1, a: k });
        if (st.needsCompaction()) st.compact(t);
      }
      return JSON.stringify(st.toBlob());
    };
    const ref = run(null);
    for (const at of [5200, 6100, 7300]) expect(run(at)).toBe(ref);
  });

  it("(REV6-05) lo que se contará al final y el resumen al volver: lo más pesado, sin repetir", () => {
    const s = play(8, 200);
    const cr = cronicaOf(s)!;
    const victim = 3;
    cr.record({ t: s.tick, k: HechoTipo.Muerte, i: 3, a: victim, n: 0 });
    const fin = cr.facts({ seleccion: "fin" });
    expect(fin.length).toBeGreaterThan(1);
    expect(fin.length).toBeLessThanOrEqual(4);
    expect(fin[0].kind).toBe(HechoTipo.Fundacion);
    expect(fin[fin.length - 1].kind).toBe(HechoTipo.Muerte);
    expect(new Set(fin.map((h) => h.text.text)).size).toBe(fin.length);
    for (let k = 1; k < fin.length; k++) expect(fin[k].tick).toBeGreaterThanOrEqual(fin[k - 1].tick);
    for (const from of [0, 60, 120]) {
      const res = cr.facts({ seleccion: "resumen", fromTick: from * TICKS_PER_DAY });
      expect(res.length).toBeLessThanOrEqual(3);
      expect(new Set(res.map((h) => h.text.text)).size).toBe(res.length);
      for (const h of res) expect(h.text.text).not.toMatch(/volvieron a trabajar/);
    }
    // Biografías (REV6-11): no todas las frases empiezan igual, y quien vive no "se recuerda".
    const pe = s.people as unknown as { count: number; deathTick: Int32Array };
    for (let p = 0; p < Math.min(pe.count, 12); p++) {
      const text = cr.biography(p).paragraphs.map((q) => q.text).join(" ");
      expect(text).not.toMatch(/(En el año [^.]*\. ){3}/);
      if (pe.deathTick[p] === 0) expect(text).not.toMatch(/Se (lo|la) recuerda|(lo|la) conocieron/);
    }
  }, 120_000);
});

describe("causas de muerte (AUD6-06)", () => {
  it("toda causa con la que el código mata está en DEATH_CAUSES y tiene su frase en la crónica", async () => {
    const nodeFs = "node:fs";
    const fs = (await import(/* @vite-ignore */ nodeFs)) as { readdirSync(p: URL, o: { recursive: boolean }): string[]; readFileSync(p: URL, e: string): string };
    const { DEATH_CAUSES } = await import("../people/people");
    const { F_MUERTE } = await import("../../content/cronica");
    const root = new URL("../", import.meta.url);
    const found = new Set<string>();
    for (const f of fs.readdirSync(root, { recursive: true })) {
      if (!f.endsWith(".ts") || f.endsWith(".test.ts")) continue;
      const src = fs.readFileSync(new URL(f, root), "utf8");
      for (const m of src.matchAll(/\b(?:kill|killHook)\(\s*(?:[\w.]+,\s*){1,3}"([^"]+)"/g)) found.add(m[1]);
    }
    expect(found.size).toBeGreaterThanOrEqual(4);
    for (const c of found) expect(DEATH_CAUSES as readonly string[], `causa «${c}»`).toContain(c);
    // Las de verdad tienen frase propia ("causas desconocidas" usa la genérica; "una prueba" es solo de las pruebas).
    for (const c of DEATH_CAUSES) if (c !== "causas desconocidas" && c !== "una prueba") expect(F_MUERTE[c], `frase para «${c}»`).toBeDefined();
  });
});
