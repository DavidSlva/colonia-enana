import { describe, expect, it } from "vitest";
import { SIGNIFICADOS, type ClaseNombre } from "../cronica/api";
import { GRAMATICAS, SIGNIFICADO_ES } from "../../content/idioma";
import { CLASES, Lenguas } from "./lengua";
import { prohibida, legible } from "./filtro";
import { GEN_VERSION } from "./gen";
import { NOMBRES_EXISTENTES } from "../../content/idioma";
import { generateSpirits, spiritFem, spiritPrefix } from "../lore";
import { Rng } from "../rng";
import { parseIdiomaBlob, lenguaOf, IDIOMA_FORMAT } from ".";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { saveSim, loadSim, NEWER_SAVE, DAMAGED_SAVE } from "../save";
import { stateHash } from "../hash";
import { TICKS_PER_DAY } from "../calendar";
import { loreOf } from "../lore";
import { generateWorld } from "../world/gen";
import { siteAt, suggestSites } from "../world/eval";
import { worldOf } from "../world";
import { CLAN_PRIMERA } from "../../content/mundo";

/** Perfil de bigramas de letras del léxico de una cultura. */
function bigrams(L: Lenguas, c: number): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of SIGNIFICADOS) {
    const w = `^${L.word(c, s)}$`;
    for (let i = 0; i + 1 < w.length; i++) m.set(w.slice(i, i + 2), (m.get(w.slice(i, i + 2)) ?? 0) + 1);
  }
  return m;
}
function cosine(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const [k, v] of a) {
    na += v * v;
    dot += v * (b.get(k) ?? 0);
  }
  for (const v of b.values()) nb += v * v;
  return dot / Math.sqrt(na * nb);
}
/** Letras que usa una lengua (su inventario escrito). */
function letters(L: Lenguas, c: number): Set<string> {
  const s = new Set<string>();
  for (const m of SIGNIFICADOS) for (const ch of L.word(c, m)) s.add(ch);
  return s;
}
const jaccard = (a: Set<string>, b: Set<string>) => [...a].filter((x) => b.has(x)).length / new Set([...a, ...b]).size;

const ALLOWED = /^[a-zñáéíóúâêîôûäëïöü]+$/;
const DIAC = /[áéíóúâêîôûäëïöü]/g;

describe("lengua: determinismo", () => {
  it("la misma semilla da las mismas palabras y los mismos nombres, en cualquier orden de llamadas", () => {
    const a = new Lenguas(1234);
    const b = new Lenguas(1234);
    const namesA = CLASES.map((k, i) => a.name(0, k, i * 17));
    b.word(3, "fuego"); // otro orden y otra cultura antes
    const namesB = CLASES.map((k, i) => b.name(0, k, i * 17));
    expect(namesB).toEqual(namesA);
    for (const m of SIGNIFICADOS) expect(b.word(0, m)).toBe(a.word(0, m));
    // fresh es determinista según la secuencia de llamadas.
    const fa = [0, 1, 2, 3].map((s) => a.fresh(0, "lugar", s).word);
    const fb = [0, 1, 2, 3].map((s) => b.fresh(0, "lugar", s).word);
    expect(fb).toEqual(fa);
  });

  it("el léxico no repite palabras dentro de una lengua", () => {
    for (const seed of [1, 2, 3, 99, 2026]) {
      const L = new Lenguas(seed);
      for (const c of [0, 1, 2]) {
        const words = SIGNIFICADOS.map((m) => L.word(c, m));
        expect(new Set(words).size).toBe(words.length);
      }
    }
  });
});

describe("lengua: semillas distintas suenan distinto; las parientes se parecen", () => {
  it("dos semillas dan inventarios y bigramas distintos", () => {
    const langs = Array.from({ length: 16 }, (_, i) => new Lenguas(1000 + i * 7919));
    let cos = 0;
    let jac = 0;
    let pairs = 0;
    let sameInventory = 0;
    for (let i = 0; i < langs.length; i++)
      for (let j = i + 1; j < langs.length; j++) {
        cos += cosine(bigrams(langs[i], 0), bigrams(langs[j], 0));
        const J = jaccard(letters(langs[i], 0), letters(langs[j], 0));
        jac += J;
        if (J === 1) sameInventory++;
        pairs++;
      }
    // Medias: las lenguas de semillas distintas comparten poco de sus bigramas y no tienen el mismo inventario.
    expect(cos / pairs).toBeLessThan(0.45);
    expect(jac / pairs).toBeLessThan(0.8);
    expect(sameInventory).toBe(0);
  });

  it("dentro de un mundo, las lenguas de la misma familia se parecen más que las de otra", () => {
    let kin = 0;
    let far = 0;
    let shared = 0;
    const seeds = [3, 17, 42, 77, 128, 512, 999, 2026];
    for (const seed of seeds) {
      // culturas 1 y 2 de la familia 0 (como la colonia); 3 de la familia 1.
      const L = new Lenguas(seed, (c) => (c <= 2 ? 0 : 1));
      expect(L.related(0, 1)).toBe(true);
      expect(L.related(0, 3)).toBe(false);
      kin += cosine(bigrams(L, 1), bigrams(L, 2));
      far += cosine(bigrams(L, 1), bigrams(L, 3));
      // Palabras con la misma letra inicial (raíz heredada) entre parientes.
      shared += SIGNIFICADOS.filter((m) => L.word(1, m)[0] === L.word(2, m)[0]).length / SIGNIFICADOS.length;
    }
    expect(kin / seeds.length).toBeGreaterThan(far / seeds.length + 0.15);
    expect(shared / seeds.length).toBeGreaterThan(0.5);
  });
});

describe("lengua: nombres", () => {
  it("cada clase sale con traducción literal, forma en castellano y largo legible", () => {
    for (const seed of [5, 6, 7, 8, 9, 10, 11, 12]) {
      const L = new Lenguas(seed);
      for (const k of CLASES) {
        const g = GRAMATICAS[k];
        for (let s = 0; s < 40; s++) {
          const n = L.name(s % 3, k, s);
          expect(n.gloss.length).toBeGreaterThan(2);
          expect(n.spanish && n.spanish.length > 2).toBe(true);
          const words = n.word.split(" ");
          if (g.unaPalabra) expect(words.length).toBe(1);
          expect(words.length).toBeLessThanOrEqual(2);
          for (const w of words) {
            expect(w.length).toBeLessThanOrEqual(g.maxLetras);
            expect(w.length).toBeGreaterThanOrEqual(3);
            expect(w.toLowerCase()).toMatch(ALLOWED);
            // A lo sumo un diacrítico por palabra (legible en 384 px).
            expect((w.match(DIAC) ?? []).length).toBeLessThanOrEqual(1);
            expect(w[0]).toBe(w[0].toUpperCase());
          }
          expect(n.word.length).toBeLessThanOrEqual(22);
        }
      }
    }
  });

  it("fresh no repite un nombre en la partida (300 nombres de todas las clases)", () => {
    const L = new Lenguas(77);
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const n = L.fresh(0, CLASES[i % CLASES.length], i % 7); // semillas repetidas a propósito
      expect(seen.has(n.word.toLowerCase())).toBe(false);
      seen.add(n.word.toLowerCase());
      expect(L.isUsed(n.word)).toBe(true);
    }
  });

  it("ninguna palabra ni nombre suena a grosería (30 semillas × 9 clases × 30 nombres y todo el léxico)", () => {
    for (let seed = 0; seed < 30; seed++) {
      const L = new Lenguas(seed * 104729 + 1);
      for (const c of [0, 1, 2, 3]) for (const m of SIGNIFICADOS) expect(prohibida(L.word(c, m))).toBe(false);
      for (const k of CLASES) for (let s = 0; s < 30; s++) expect(prohibida(L.name(seed % 4, k, s).word)).toBe(false);
    }
  });

  it("el filtro reconoce groserías aunque vengan con k, z o diacríticos", () => {
    for (const w of ["Kulo", "Pûta", "Mierdak", "Kaka", "Pedorak", "Ano", "Zorra", "Bolûdo"]) expect(prohibida(w)).toBe(true);
    for (const w of ["Durmak", "Tilor", "Bêtodurrun", "Anora", "Gabimí"]) expect(prohibida(w)).toBe(false);
  });

  it("traduce: palabras del léxico, nombres dados y compuestos sin registro", () => {
    const L = new Lenguas(31337);
    for (const m of SIGNIFICADOS) expect(L.gloss(0, L.word(0, m))).toBe(SIGNIFICADO_ES[m].glosa);
    const given = CLASES.map((k, i) => L.fresh(0, k, i));
    for (const n of given) expect(L.gloss(0, n.word)).toBe(n.gloss);
    // Otra instancia, sin registro ni caché: reconoce por partes la mayoría de los nombres de una palabra.
    let ok = 0;
    let total = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      const a = new Lenguas(seed);
      const b = new Lenguas(seed);
      for (const k of ["persona", "clan", "espiritu", "epiteto"] as ClaseNombre[])
        for (let s = 0; s < 20; s++) {
          const n = a.name(0, k, s);
          total++;
          if (b.gloss(0, n.word) === n.gloss) ok++;
        }
    }
    expect(ok / total).toBeGreaterThan(0.75);
    expect(L.gloss(0, "Xqwzz")).toBeNull();
  });

  it("describe da el nombre de la lengua y una muestra", () => {
    const L = new Lenguas(8);
    const d = L.describe(0);
    expect(d.name).toMatch(/^(el|la) \w+ de (los|las) /);
    expect(d.sample.length).toBeGreaterThanOrEqual(5);
  });
});

describe("lengua en la partida", () => {
  it("se instala antes de los eventos: los espíritus de la colonia tienen nombre en su lengua", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 11, colonists: 4 });
    registerSystems(sim);
    const L = lenguaOf(sim)!;
    expect(sim.lengua).toBe(L);
    const spirits = loreOf(sim)!.st.spirits;
    expect(spirits.length).toBeGreaterThan(0);
    for (const sp of spirits) {
      expect(L.gloss(0, sp.n)).not.toBeNull();
      expect(L.isUsed(sp.n)).toBe(true);
    }
    expect(L.isUsed(L.colonia().word)).toBe(true);
  });

  it("guardar y seguir: el registro se guarda y los nombres nuevos salen igual", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 12, colonists: 4 });
    registerSystems(sim);
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    sim.lengua!.fresh(0, "obra", 5);
    const back = loadSim(saveSim(sim));
    registerSystems(back);
    expect(stateHash(back)).toBe(stateHash(sim));
    const a = [1, 2, 3].map((s) => sim.lengua!.fresh(0, "lugar", s).word);
    const b = [1, 2, 3].map((s) => back.lengua!.fresh(0, "lugar", s).word);
    expect(b).toEqual(a);
    expect(new Uint8Array(saveSim(back))).toEqual(new Uint8Array(saveSim(sim)));
  });

  it("el bloque rechaza un generador que este juego no tiene", () => {
    const bad = new TextEncoder().encode(JSON.stringify({ f: IDIOMA_FORMAT, v: 99, u: [] })).buffer as ArrayBuffer;
    expect(() => parseIdiomaBlob(bad)).toThrow(NEWER_SAVE); // AUD6-08: de una versión más nueva, con su mensaje claro
    const zero = new TextEncoder().encode(JSON.stringify({ f: IDIOMA_FORMAT, v: 0, u: [] })).buffer as ArrayBuffer;
    expect(() => parseIdiomaBlob(zero)).toThrow(DAMAGED_SAVE);
    const newer = new TextEncoder().encode(JSON.stringify({ f: IDIOMA_FORMAT + 1, v: GEN_VERSION, u: [] })).buffer as ArrayBuffer;
    expect(() => parseIdiomaBlob(newer)).toThrow(NEWER_SAVE);
    const broken = new TextEncoder().encode(JSON.stringify({ f: IDIOMA_FORMAT, v: 1, u: [["x", "a", 0, 0]] })).buffer as ArrayBuffer;
    expect(() => parseIdiomaBlob(broken)).toThrow();
  });

  it("con mundo: los clanes se llaman en su lengua y la partida los traduce; los parientes por cercanía", () => {
    const world = generateWorld(4242);
    const names = world.clans.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
    for (const c of world.clans) {
      expect(c.name).not.toContain(" ");
      expect(c.lang).toBeGreaterThanOrEqual(0);
    }
    expect(new Set(world.clans.map((c) => c.lang)).size).toBeGreaterThan(1);
    const s = suggestSites(world)[0];
    const sim = new Sim({ w: 48, h: 48, d: 3, seed: 3, colonists: 4, site: siteAt(world, s.x, s.y) });
    registerSystems(sim, { world: { world, x: s.x, y: s.y } });
    const L = sim.lengua!;
    expect(worldOf(sim)).toBeDefined();
    for (const c of world.clans) {
      expect(L.family(c.id + 1)).toBe(c.lang);
      expect(L.gloss(c.id + 1, c.name)).not.toBeNull();
    }
  });

  it("un mundo de antes de la fase 6 (naming 0) conserva sus nombres; lo demás es igual", () => {
    const viejo = generateWorld(4242, undefined, undefined, 0);
    const nuevo = generateWorld(4242);
    expect(viejo.naming).toBe(0);
    for (const c of viejo.clans) expect(CLAN_PRIMERA.some((p) => c.name.startsWith(p))).toBe(true);
    expect(Array.from(nuevo.elevation)).toEqual(Array.from(viejo.elevation));
    expect(nuevo.regions.map((r) => r.name)).toEqual(viejo.regions.map((r) => r.name));
    expect(nuevo.clans.map((c) => [c.x, c.y, c.values, c.pop, c.spirit.epithet, c.lang])).toEqual(viejo.clans.map((c) => [c.x, c.y, c.values, c.pop, c.spirit.epithet, c.lang]));
  });
});

async function partida(nombre: string): Promise<ArrayBuffer> {
  const nodeFs = "node:fs";
  const nodeZlib = "node:zlib";
  const fs = (await import(/* @vite-ignore */ nodeFs)) as { readFileSync(p: URL): Uint8Array };
  const zlib = (await import(/* @vite-ignore */ nodeZlib)) as { gunzipSync(b: Uint8Array): Uint8Array };
  const raw = zlib.gunzipSync(fs.readFileSync(new URL(`../testing/partidas/${nombre}`, import.meta.url)));
  return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
}

describe("lengua en partidas guardadas antes de la fase 6", () => {
  it("(AUD6-10) la partida v5 de la fase 5 (con mundo) conserva sus nombres, siembra la crónica y sigue igual al guardar", async () => {
    const sim = loadSim(await partida("v5-fase5.bin.gz"));
    expect(sim.restoreBlobs?.["idioma"]).toBeUndefined();
    expect(sim.restoreBlobs?.["cronica"]).toBeUndefined();
    const { parseLoreBlob } = await import("../lore");
    const savedSpirits = parseLoreBlob(sim.restoreBlobs!["tradicion"]).spirits.map((s) => s.n);
    const savedClans = (JSON.parse(new TextDecoder().decode(new Uint8Array(sim.restoreBlobs!["mundo"]))) as { names: string[] }).names;
    registerSystems(sim);
    expect(loreOf(sim)!.st.spirits.map((s) => s.n)).toEqual(savedSpirits);
    const w = worldOf(sim)!;
    expect(w.world.clans.map((c) => c.name)).toEqual(savedClans);
    expect(w.world.naming).toBe(0);
    const { cronicaOf } = await import("../cronica");
    const { HechoTipo } = await import("../cronica/api");
    const c = cronicaOf(sim)!;
    expect(c.count({ kinds: [HechoTipo.Fundacion] })).toBe(1);
    expect(c.count({ kinds: [HechoTipo.Descubrimiento] })).toBeGreaterThan(0);
    expect(c.chapters().length).toBeGreaterThanOrEqual(1);
    const back = loadSim(saveSim(sim));
    registerSystems(back);
    expect(stateHash(back)).toBe(stateHash(sim));
    for (let t = 0; t < 5 * TICKS_PER_DAY; t++) {
      sim.step();
      back.step();
    }
    expect(stateHash(back)).toBe(stateHash(sim));
  }, 120_000);

  it("la partida v4 conserva los nombres de sus espíritus y de sus clanes, y sigue igual al guardar", async () => {
    const nodeFs = "node:fs";
    const nodeZlib = "node:zlib";
    const fs = (await import(/* @vite-ignore */ nodeFs)) as { readFileSync(p: URL): Uint8Array };
    const zlib = (await import(/* @vite-ignore */ nodeZlib)) as { gunzipSync(b: Uint8Array): Uint8Array };
    const raw = zlib.gunzipSync(fs.readFileSync(new URL("../testing/partidas/v4a.bin.gz", import.meta.url)));
    const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
    const sim = loadSim(buf);
    expect(sim.restoreBlobs?.["idioma"]).toBeUndefined();
    const loreBlob = sim.restoreBlobs?.["tradicion"];
    const worldBlob = sim.restoreBlobs?.["mundo"];
    const savedSpirits = loreBlob ? (await import("../lore")).parseLoreBlob(loreBlob).spirits.map((s) => s.n) : [];
    const savedClans = worldBlob ? (JSON.parse(new TextDecoder().decode(new Uint8Array(worldBlob))) as { names: string[] }).names : [];
    registerSystems(sim);
    if (savedSpirits.length > 0) expect(loreOf(sim)!.st.spirits.map((s) => s.n)).toEqual(savedSpirits);
    const w = worldOf(sim);
    if (w) {
      expect(w.world.clans.map((c) => c.name)).toEqual(savedClans);
      expect(w.world.naming).toBe(0);
    }
    expect(sim.lengua).not.toBeNull();
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
    const back = loadSim(saveSim(sim));
    registerSystems(back);
    expect(stateHash(back)).toBe(stateHash(sim));
  }, 60_000);
});

/** Huella de lo que da un generador: si cambia, cambian los nombres de las partidas guardadas. */
function huella(ver: number): string {
  const parts: string[] = [];
  for (const seed of [1, 2026, 31337]) {
    const L = new Lenguas(seed, undefined, ver);
    parts.push(L.colonia().word);
    for (const c of [0, 2]) {
      parts.push(SIGNIFICADOS.slice(0, 10).map((m) => L.word(c, m)).join(","));
      // Las nueve clases de la fase 6 (las que se agregan al final, como "bestia" de la 8e, tienen su propio azar y no
      // cambian a estas: lo prueba que la huella siga igual).
      for (const k of CLASES.slice(0, 9)) for (const sd of [7, 12345]) {
        const n = L.name(c, k, sd);
        parts.push(`${n.word}/${n.gloss}/${n.spanish ?? ""}`);
      }
    }
  }
  return parts.join("|");
}
function fnv(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

describe("lengua: los generadores guardados no cambian (AUD6-07)", () => {
  const AVISO = "si cambia a propósito, sube GEN_VERSION y conserva el generador anterior (gen.ts, content/idioma.ts y filtro.ts)";
  it("el generador 1 da lo mismo que en la fase 6", () => {
    const h = huella(1);
    expect(h.split("|").slice(0, 3).join("|"), AVISO).toBe("Boserer|kô,ba,to,êd,pî,gube,gable,têd,ber,bebir|Tato/hambre-hondo/Hambre Honda");
    expect(fnv(h), AVISO).toBe(4154410048);
  });
  it("el generador actual da lo mismo que al fijarlo", () => {
    expect(GEN_VERSION).toBe(2);
    const h = huella(2);
    expect(h.split("|").slice(0, 3).join("|"), AVISO).toBe("Rubesledbe|kó,ba,to,éd,pí,gube,gable,téd,ber,bebir|Tato/hambre-hondo/Hambre Honda");
    expect(fnv(h), AVISO).toBe(1989722184);
  });
});

describe("lengua: nombres que se leen bien (REV6-08, REV6-09)", () => {
  it("200 semillas: espíritus de un solo género y sin el mismo comienzo; sin nombres que ya existen; poco circunflejo", () => {
    let diac = 0;
    let letters = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const L = new Lenguas(seed);
      const namer = (k: number, accept: (n: { word: string; spanish?: string }) => boolean) => {
        const base = (Math.imul(k + 1, 0x27d4eb2d) ^ seed) >>> 0;
        for (let j = 0; j < 64; j++) {
          const sd = (base + Math.imul(j, 0x9e3779b1)) >>> 0;
          const c = L.name(0, "espiritu", sd);
          if (!L.isUsed(c.word) && accept(c)) return L.fresh(0, "espiritu", sd);
        }
        return L.fresh(0, "espiritu", base);
      };
      const sps = generateSpirits(new Rng(seed, "espiritus"), 3, namer);
      expect(new Set(sps.map((x) => spiritPrefix(x.n))).size).toBe(sps.length);
      for (const sp of sps) {
        const m = /, (el|la) [^,]+,/.exec(sp.mi);
        if (m) expect(m[1] === "la", `${sp.n} (${sp.ep}): ${sp.mi}`).toBe(spiritFem(sp.ep));
      }
      const words = [L.colonia().word, ...sps.map((x) => x.n)];
      for (const k of CLASES) for (const sd of [3, 99]) words.push(L.name(0, k, sd).word);
      for (const w of words) for (const part of w.split(/\s+/)) expect(NOMBRES_EXISTENTES.map((x) => x.toLowerCase())).not.toContain(part.toLowerCase());
      for (const sd of [5, 17, 123]) expect(legible(L.name(0, "obra", sd).word), L.name(0, "obra", sd).word).toBe(true);
      for (const m of SIGNIFICADOS) {
        const w = L.word(0, m);
        letters += w.length;
        diac += (w.match(/[âêîôû]/g) ?? []).length;
      }
    }
    expect(diac / letters).toBeLessThan(0.05);
  });

  it("(AUD6-15) los nombres de la colonia no chocan con los de los clanes vecinos", () => {
    let hits = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const W = generateWorld(seed);
      const taken = new Set<string>();
      for (const c of W.clans) {
        taken.add(c.name);
        taken.add(c.spirit.name);
      }
      const L = new Lenguas(seed, (c) => W.clans[c - 1]?.lang);
      L.blocked = (w) => taken.has(w);
      for (let k = 0; k < 3; k++) if (taken.has(L.fresh(0, "espiritu", (Math.imul(k + 1, 0x27d4eb2d) ^ seed) >>> 0).word)) hits++;
      for (let z = 1; z < 6; z++) if (taken.has(L.fresh(0, "lugar", (Math.imul(z + 1, 0x9e3779b1) ^ seed) >>> 0).word)) hits++;
    }
    expect(hits).toBe(0);
  });
});
