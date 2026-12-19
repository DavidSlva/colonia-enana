/**
 * Prueba lenta de la fase 6 (`npm run test:lento`): un siglo con todos los sistemas (playCentury) y la condición de la
 * fase, "el jugador puede leer la historia de su colonia como un relato". Escribe el relato completo de cada partida en
 * el scratchpad (RELATO_DIR, o /tmp/claude-0/s/548215010341/scratchpad/fase6/ si existe) para leerlo, y mide:
 *  - capítulos legibles: entre 5 y 30 en 100 años, con título propio, apertura, cuerpo y cierre;
 *  - variedad: pocas frases repetidas (esqueletos sin nombres ni números);
 *  - personajes recurrentes: gente que vuelve en varios capítulos;
 *  - nada importante perdido: todo hecho de importancia 2 o 3 que entró sigue en el registro, y todo lo de la crónica
 *    del director está;
 *  - costo: armar todo el relato de un siglo tarda poco (y una biografía, AUD6-11).
 *  - lo que pidió la revisión de la fase 6 (REV6-01 a 15) y la auditoría (AUD6-02, 03): listas sin repetidos,
 *    comillas cerradas, nada en presente, nada repetido dentro de un capítulo, quien descubre con la idea de otro
 *    nombra a los dos (también en partidas cortas con las líneas de indagación asignadas).
 */
import { describe, it, expect } from "vitest";
import { playCentury } from "../testing/estrategia";
import { chronicleOf } from "../events";
import { cronicaOf, type Cronica } from ".";
import type { Parrafo } from "./api";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { newWorldChoice } from "../world";
import { siteAt } from "../world/eval";
import { newStrategy, strategyDay, strategyInquiries } from "../testing/estrategia";
import { strategyHearths, strategyCrisis } from "../testing/eras";
import { erasOf } from "../eras";
import { CHILDHOOD_TICKS } from "../people/life";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "./api";
import { parte } from "../testing/reparto";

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
    .map((s) => stripConnector(s.trim()))
    .filter((s) => s.length > 0);
}

/** Sin el conector ni la apertura del año ("Con el verano, ", "Pasó el invierno y, en el año N, "): AUD6-02 compara lo que se cuenta. */
function stripConnector(s: string): string {
  let t = s.replace(/^Pasó el invierno y, /, "");
  const CONECTOR = /^(?:Con|En|Ese|Esa|Más|Poco|Al|Ya|Llegad[oa]|Mientras|Por|Tras|Todavía|Después|Entonces|Un día|Pasó|El año N empezó|De nuevo|Otra vez|Una vez más|Volvió a pasar|Además|Y)\b[^#,:;«]{0,30}[,:] (?=\S)/;
  for (let k = 0; k < 2; k++) t = t.replace(CONECTOR, "");
  return t.length > 0 ? t[0].toUpperCase() + t.slice(1) : t;
}

/** Las frases de un párrafo (con sus referencias de persona). */
function sentences(p: Parrafo): { text: string; people: number[] }[] {
  const out: { text: string; people: number[] }[] = [];
  const re = /[^.!?]+(?:[.!?]+|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(p.text))) {
    const at = m.index;
    const end = at + m[0].length;
    out.push({ text: m[0].trim(), people: p.refs.filter((r) => r.kind === "persona" && r.at >= at && r.at < end).map((r) => r.id as number) });
  }
  return out;
}

/** Lo que la revisión de la fase 6 encontró en los textos y no debe volver. */
function checkTexts(paras: Parrafo[], where: string): void {
  for (const p of paras) {
    const t = p.text;
    expect((t.match(/«/g) ?? []).length, `${where}: comillas sin cerrar en «${t}»`).toBe((t.match(/»/g) ?? []).length);
    expect(t, where).not.toMatch(/\b(Lo saben|llegaron|Llegaron|Nacieron|murieron) 1\b/); // REV6-02
    expect(t, where).not.toMatch(/«[^»]*\([^()»]*año \d+\)»/); // REV6-10
    expect(t, where).not.toMatch(/murió el último/i); // REV6-06
    expect(t, where).not.toMatch(/\b(que|porque) (Apareció|Nació|Llegó|Hubo|Murió)\b/); // REV6-15
    expect(t, where).not.toMatch(/\bLos viejos juran\b.*\baño [1-9]\b/);
    expect(t, where).not.toMatch(/\b(empezó con novedades|año \d+), (hubo zarpazos|ese año|desde entonces)\b/i);
    // REV6-15: números hasta diez en letras, sin "un día… un día" ni la estación dos veces en una frase.
    expect(t, where).not.toMatch(/\b(Hubo|nacieron|murieron|eran|quedaban|con|tenía|a) [2-9] (cunas|tumbas|criaturas|almas|enanos|en)\b/);
    expect(t, where).not.toMatch(/\bun día[^.]*\bun día\b/i);
    for (const s of sentences(p)) {
      for (const est of ["primavera", "verano", "otoño", "invierno"]) expect((s.text.match(new RegExp(`\\b${est}\\b`, "g")) ?? []).length, `${where}: «${s.text}»`).toBeLessThanOrEqual(1);
      // Una lista de heridos, llegados o nacidos no nombra dos veces a la misma persona (REV6-02).
      if (/heri|garras|zarpazo|llegaron|vinieron/.test(s.text)) expect(new Set(s.people).size, `${where}: «${s.text}»`).toBe(s.people.length);
      // Con una sola persona, el verbo va en singular.
      if (s.people.length === 1 && !/,| y /.test(s.text)) expect(s.text, where).not.toMatch(/^(Las fieras hirieron a \S+ \S+ y|\S+ volvieron con marcas)/);
    }
  }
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
  for (const seed of parte("semilla", [2026, 7])) {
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
      for (const ch of chs) expect(ch.summary).not.toMatch(/^Desde el año/); // REV6-15
      // Los capítulos no comparten año (REV6-15): cada uno empieza al empezar un año.
      for (const ch of chs) expect(ch.fromTick % TICKS_PER_YEAR).toBe(0);
      for (const ch of chs) expect(c.relato(ch.id).paragraphs.length).toBeGreaterThanOrEqual(2);
      expect(distinct).toBeGreaterThan(0.6); // sin contar el conector inicial (AUD6-02)
      expect(top[0][1] / sk.length).toBeLessThan(0.02);
      expect(recurring).toBeGreaterThanOrEqual(3);
      expect(ms).toBeLessThan(3000);
      expect(text).not.toMatch(/\{|\}|undefined|NaN/);
      checkTexts(paras, `semilla ${seed}`);
      // Dentro de un capítulo nada se cuenta más de tres veces igual (AUD6-02; sin contar los años tranquilos).
      for (const ch of chs) {
        const per = new Map<string, number>();
        for (const p of c.relato(ch.id).paragraphs) for (const s of skeletons(p)) if (!/^El año N|^Pasaron|^Durante/.test(s)) per.set(s, (per.get(s) ?? 0) + 1);
        const worst = [...per.entries()].sort((a, b) => b[1] - a[1])[0];
        expect(worst ? worst[1] : 0, `«${ch.title}»: ${worst?.[0]}`).toBeLessThanOrEqual(3);
      }
      // La misma carta de importancia 3 una y otra vez baja de importancia (AUD6-03).
      let cards3 = 0;
      for (let k = 0; k < c.store.len; k++) if (c.store.k[k] === HechoTipo.Carta && c.store.i[k] === 3) cards3++;
      expect(cards3).toBeLessThan(40);
      // Los niños no hacen obras (REV6-04): toda obra de alguien nacido en la colonia es de cuando ya era adulto
      // (los fundadores y los que llegaron tienen `born` = el día que llegaron, ya adultos).
      const pe = sim.people as unknown as { born: Int32Array; gen: Uint8Array };
      for (let k = 0; k < c.store.len; k++) {
        const a = c.store.a[k];
        if (c.store.k[k] === HechoTipo.Obra && a >= 0 && pe.gen[a] > 0) expect(c.store.t[k] - pe.born[a]).toBeGreaterThanOrEqual(CHILDHOOD_TICKS - TICKS_PER_DAY);
      }
      // Lo que se contará al final: lo más pesado, sin repetir (REV6-05).
      const fin = c.facts({ seleccion: "fin" });
      expect(fin[0].kind).toBe(HechoTipo.Fundacion);
      expect(new Set(fin.map((h) => h.text.text)).size).toBe(fin.length);
      // Una biografía se arma rápido aun en un siglo (AUD6-11: índice por persona).
      const people = [...inChapters.keys()].slice(0, 30);
      const tb = performance.now();
      for (const p of people) c.biography(p);
      const perBio = (performance.now() - tb) / Math.max(1, people.length);
      console.log(`semilla ${seed}: ${cards3} cartas de importancia 3, biografía en ${perBio.toFixed(1)} ms`);
      expect(perBio).toBeLessThan(50);
    }, 900_000);
  }
});

describe("fase 6: partidas cortas con las líneas de indagación asignadas (REV6-01)", () => {
  for (const [seed, sug] of parte("corta", [[11, 0], [42, 1], [99, 2]], ([s]) => s)) {
    it(`semilla ${seed}: quien termina la idea de otro y quien la tuvo salen los dos`, () => {
      const { world, suggestions } = newWorldChoice(seed);
      const sg = suggestions[Math.min(sug, suggestions.length - 1)];
      const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10, site: siteAt(world, sg.x, sg.y) });
      registerSystems(sim, { world: { world, x: sg.x, y: sg.y } });
      const eras = erasOf(sim)!;
      const st = newStrategy(true);
      for (let d = 0; d < Math.round((3 * TICKS_PER_YEAR) / TICKS_PER_DAY) && sim.agents.alive > 0; d++) {
        strategyDay(sim, st);
        strategyInquiries(sim);
        strategyHearths(sim, st, eras);
        strategyCrisis(sim, eras);
        for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
      }
      const c = cronicaOf(sim)!;
      let two = 0;
      for (let r = 0; r < c.store.len; r++) {
        if (c.store.k[r] !== HechoTipo.Descubrimiento) continue;
        const a = c.store.a[r];
        const b = c.store.b[r];
        if (a < 0 || b < 0 || a === b) continue;
        two++;
        // El hecho de ESTE saber: una persona puede dar con dos el mismo día (19-12-2026, semilla 42: el trenzado con la
        // idea de otra y la piel raspada sola), así que se busca por la referencia al saber y no solo por la persona.
        const saber = c.store.get(r).s;
        const h = c
          .facts({ kinds: [HechoTipo.Descubrimiento], fromTick: c.store.t[r], toTick: c.store.t[r] })
          .find((v) => v.text.refs.some((q) => q.kind === "persona" && q.id === a) && v.text.refs.some((q) => q.kind === "saber" && q.id === saber));
        expect(h, `descubrimiento de ${sim.names[a]} con la idea de ${sim.names[b]}`).toBeDefined();
        const ids = new Set(h!.text.refs.filter((q) => q.kind === "persona").map((q) => q.id));
        expect(ids.has(a) && ids.has(b), h!.text.text).toBe(true);
      }
      const paras: Parrafo[] = [];
      for (const ch of c.chapters()) paras.push(...c.relato(ch.id).paragraphs);
      checkTexts(paras, `corta ${seed}`);
      console.log(`corta ${seed}: ${two} descubrimientos con la idea de otro, ${c.chapters().length} capítulos`);
    }, 300_000);
  }
});
