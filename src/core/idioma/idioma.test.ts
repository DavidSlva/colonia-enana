import { describe, expect, it } from "vitest";
import { SIGNIFICADOS, type ClaseNombre } from "../cronica/api";
import { GRAMATICAS, SIGNIFICADO_ES } from "../../content/idioma";
import { CLASES, Lenguas } from "./lengua";
import { prohibida } from "./filtro";
import { parseIdiomaBlob, lenguaOf, IDIOMA_FORMAT } from ".";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { saveSim, loadSim } from "../save";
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
    expect(() => parseIdiomaBlob(bad)).toThrow();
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

describe("lengua en partidas guardadas antes de la fase 6", () => {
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
