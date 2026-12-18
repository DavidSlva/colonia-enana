/**
 * Prueba lenta de la fase 6 (`npm run test:lento`): un siglo con todos los sistemas (playCentury) y la condición de la
 * fase, "el jugador puede leer la historia de su colonia como un relato". Escribe el relato completo de cada partida en
 * el scratchpad (RELATO_DIR, o /tmp/claude-0/s/548215010341/scratchpad/fase6/ si existe) para leerlo, y mide:
 *  - capítulos legibles: entre 5 y 30 en 100 años, con título propio, apertura, cuerpo y cierre;
 *  - variedad: pocas frases repetidas (esqueletos sin nombres ni números);
 *  - personajes recurrentes: gente que vuelve en varios capítulos;
 *  - nada importante perdido: todo hecho de importancia 2 o 3 que entró sigue en el registro, y todo lo de la crónica
 *    del director está;
 *  - costo: armar todo el relato de un siglo tarda poco.
 */
import { describe, it, expect } from "vitest";
import { playCentury } from "../testing/estrategia";
import { chronicleOf } from "../events";
import { cronicaOf, type Cronica } from ".";
import type { Parrafo } from "./api";
import type { Sim } from "../sim";

const nodeFs = "node:fs";
const fs = (await import(/* @vite-ignore */ nodeFs)) as { writeFileSync(p: string, d: string): void; mkdirSync(p: string, o: { recursive: boolean }): void };
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const DIR = env.RELATO_DIR ?? "/tmp/claude-0/s/548215010341/scratchpad/fase6";

/** Frase sin nombres (las referencias) ni números: su "esqueleto". */
function skeletons(p: Parrafo): string[] {
  let t = "";
  let last = 0;
  for (const r of p.refs) {
    t += p.text.slice(last, r.at) + "#";
    last = r.at + r.len;
  }
  t += p.text.slice(last);
  return t
    .replace(/\d+/g, "N")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function book(sim: Sim, c: Cronica): { text: string; paras: Parrafo[] } {
  let out = `# Crónica de la colonia (semilla ${sim.seed})\n`;
  const paras: Parrafo[] = [];
  for (const ch of c.chapters()) {
    out += `\n## ${ch.title}\n\n_${ch.summary}_\n\n`;
    for (const p of c.relato(ch.id).paragraphs) {
      out += `${p.text}\n\n`;
      paras.push(p);
    }
  }
  out += "\n# Mitos\n";
  for (const m of c.myths()) {
    out += `\n## ${m.title}\n\n${m.paragraphs.map((p) => p.text).join("\n\n")}\n`;
    if (m.origin) out += `\n> Lo que de verdad pasó (${m.origin.date}): ${m.origin.text.text}\n`;
  }
  return { text: out, paras };
}

describe("fase 6: un siglo se lee como un relato", () => {
  for (const seed of [2026, 7]) {
    it(`semilla ${seed}: capítulos legibles, variados y sin perder lo importante`, () => {
      let pushed23 = 0;
      const r = playCentury(seed, 100, undefined, (sim) => {
        const c = cronicaOf(sim)!;
        // Lo que ya entró al instalarse (la fundación, los espíritus, las parejas que llegaron juntas).
        for (let k = 0; k < c.store.len; k++) if (c.store.i[k] >= 2) pushed23++;
        const push = c.store.push.bind(c.store);
        c.store.push = (h) => {
          if (h.i >= 2) pushed23++;
          return push(h);
        };
      });
      const sim = r.sim;
      const c = cronicaOf(sim)!;
      // Nada importante perdido.
      let kept23 = 0;
      for (let k = 0; k < c.store.len; k++) if (c.store.i[k] >= 2) kept23++;
      expect(kept23).toBe(pushed23);
      // Cada línea de la crónica del director quedó como hecho en el registro.
      const xs = new Set<string>();
      for (let k = 0; k < c.store.len; k++) {
        const x = c.store.getStr(c.store.x[k]);
        if (x) xs.add(x);
      }
      for (const e of chronicleOf(sim)) expect(xs.has(e.x)).toBe(true);

      const t0 = performance.now();
      const { text, paras } = book(sim, c);
      const ms = performance.now() - t0;
      fs.mkdirSync(DIR, { recursive: true });
      fs.writeFileSync(`${DIR}/relato-semilla-${seed}.md`, text);
      const chs = c.chapters();
      const sk = paras.flatMap(skeletons);
      const count = new Map<string, number>();
      for (const s of sk) count.set(s, (count.get(s) ?? 0) + 1);
      const distinct = count.size / sk.length;
      const top = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
      // Personajes recurrentes: en cuántos capítulos sale cada persona.
      const inChapters = new Map<number, number>();
      for (const ch of chs) {
        const seen = new Set<number>();
        for (const p of c.relato(ch.id).paragraphs) for (const ref of p.refs) if (ref.kind === "persona") seen.add(ref.id as number);
        for (const p of seen) inChapters.set(p, (inChapters.get(p) ?? 0) + 1);
      }
      const recurring = [...inChapters.values()].filter((n) => n >= 3).length;
      console.log(
        `semilla ${seed}: ${c.store.len} hechos (${c.store.folded} fundidos), ${chs.length} capítulos, ${paras.length} párrafos, ` +
          `${sk.length} frases, ${(distinct * 100).toFixed(1)} % distintas, más repetidas ${JSON.stringify(top)}, ` +
          `${recurring} personas en 3 o más capítulos, relato completo en ${ms.toFixed(0)} ms`,
      );
      expect(chs.length).toBeGreaterThanOrEqual(5);
      expect(chs.length).toBeLessThanOrEqual(30);
      expect(new Set(chs.map((ch) => ch.title)).size).toBe(chs.length);
      for (const ch of chs) expect(c.relato(ch.id).paragraphs.length).toBeGreaterThanOrEqual(2);
      expect(distinct).toBeGreaterThan(0.6);
      expect(top[0][1] / sk.length).toBeLessThan(0.04);
      expect(recurring).toBeGreaterThanOrEqual(3);
      expect(ms).toBeLessThan(3000);
      expect(text).not.toMatch(/\{|\}|undefined|NaN/);
    }, 900_000);
  }
});
