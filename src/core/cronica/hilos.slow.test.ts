/**
 * La historia por hilos con semillas reales (2026-12-25, mejoras 1 y 3; las del documento "pulir la historia"):
 * 13 Desquiciado sin órdenes (cae el día 781), 14 Clásico y 44 Desquiciado con la estrategia. Lo de importancia
 * máxima casi nunca queda fuera del Relato (antes, un tercio), la Grande que entra muchas veces tiene nombre en el
 * libro, y la colonia que cae cierra con su último hilo: sin capítulo de cero almas ni hito celebrado ese día.
 * Partes en `partes/` (una semilla por núcleo; ver src/core/testing/reparto.ts).
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { partidaNueva } from "../systems/autonomia";
import { newWorldChoice, siteAt } from "../world";
import { historiaDe, conRuinas } from "../historia";
import { REAL_SITE, newStrategy, strategyDay, strategyPaso } from "../testing/estrategia";
import { TICKS_PER_DAY } from "../calendar";
import { People } from "../people/people";
import { parte } from "../testing/reparto";
import { cronicaOf } from ".";
import { HechoTipo } from "./api";
import { NONE } from "./store";

interface Caso {
  seed: number;
  modo: "clasico" | "caotico";
  anios: number;
  solo: boolean;
}

const CASOS: Caso[] = [
  { seed: 13, modo: "caotico", anios: 14, solo: true },
  { seed: 14, modo: "clasico", anios: 10, solo: false },
  { seed: 44, modo: "caotico", anios: 10, solo: false },
];

function jugar(c: Caso): Sim {
  const ch = newWorldChoice(c.seed);
  const sg = ch.suggestions[c.seed % ch.suggestions.length];
  const sim = new Sim({ ...REAL_SITE, seed: c.seed, site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)) });
  registerSystems(sim, { dificultad: c.modo });
  partidaNueva(sim);
  const est = newStrategy();
  for (let d = 0; d < 60 * c.anios && sim.agents.alive > 0; d++) {
    if (!c.solo) {
      strategyDay(sim, est);
      strategyPaso(sim);
    }
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
  }
  return sim;
}

describe("la historia por hilos, con semillas reales", () => {
  for (const c of parte("hilos", CASOS, (x) => `${x.seed}-${x.modo}`)) {
    it(`semilla ${c.seed} ${c.modo}${c.solo ? " sin órdenes" : ""}: hilos con causa y un final digno`, () => {
      const sim = jugar(c);
      const cr = cronicaOf(sim)!;
      const st = cr.store;
      const chs = cr.chapters();
      let i3 = 0;
      let fuera = 0;
      let todo = "";
      const contados = new Set<number>();
      for (const ch of chs) {
        const txt = cr.relato(ch.id).paragraphs.map((p) => p.text).join(" ");
        todo += txt + "\n";
        expect(txt).not.toMatch(/\{|\}|undefined|NaN/);
        for (const r of cr.contados(ch.id)) contados.add(r);
      }
      for (let r = 0; r < st.len; r++) {
        if (st.i[r] < 3 || st.k[r] === HechoTipo.Fundacion) continue;
        // La respuesta de una carta se cuenta con su carta.
        if (st.k[r] === HechoTipo.Carta && st.n[r] !== NONE) continue;
        i3++;
        const x = st.getStr(st.x[r]) ?? "";
        if (!contados.has(r) && !(x && todo.includes(x.slice(0, 40)))) fuera++;
      }
      console.log(`semilla ${c.seed} ${c.modo}: ${chs.length} capítulos, importancia 3 fuera del relato ${fuera}/${i3}, vivos ${sim.agents.alive}`);
      expect(fuera * 10).toBeLessThanOrEqual(i3); // antes, un tercio
      // Una Grande que entró cinco veces o más tiene nombre en el libro.
      const entradas = new Map<string, number>();
      for (let r = 0; r < st.len; r++) {
        if (st.getStr(st.s[r]) !== "bestia:llegada") continue;
        const n = /^(.+?) (entró|volvió)/.exec(st.getStr(st.x[r]) ?? "")?.[1];
        if (n) entradas.set(n, (entradas.get(n) ?? 0) + 1);
      }
      for (const [n, v] of entradas) if (v >= 5) expect(todo).toContain(n);
      if (sim.agents.alive === 0) {
        const pe = sim.people as People;
        let fin = -1;
        for (let p = 0; p < pe.count; p++) if (pe.deathTick[p] > 0) fin = Math.max(fin, pe.deathTick[p] - 1);
        for (const ch of chs) expect(ch.fromTick).toBeLessThanOrEqual(fin);
        const ultimo = cr.relato(chs[chs.length - 1].id).paragraphs.map((p) => p.text).join(" ");
        expect(ultimo).not.toContain("sobrevivió a su primer invierno");
        expect(ultimo).toMatch(/fue (el|la) últim|(El|La) últim[oa] fue/);
        expect(cr.caida()?.length).toBeGreaterThan(2);
      }
    });
  }
});
