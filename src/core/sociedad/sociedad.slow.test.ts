/**
 * Prueba lenta de la fase 7, tramo 1 (no corre con `npm test`; con `npm run test:lento`, en GitHub Actions): la
 * condición de la fase en su parte del tramo 1. En partidas jugadas por la estrategia simple, sin que el jugador
 * responda ninguna carta (todas se resuelven solas) y sin nada armado a mano, aparece al menos una DISPUTA (de
 * sucesión o un desafío a la Voz) o un PLEITO por una herencia en la mitad de las semillas o más. En el desierto, el
 * agua aprieta y la ronda del agua se arma sola.
 *
 * Tramo 2 (la condición de la fase 7 entera): en las mismas partidas de la montaña aparece al menos un CISMA que nadie
 * programó (la doctrina nace de la tradición, los creyentes se alejan solos y nadie responde la carta). Corrida suelta
 * aquí (19 de diciembre de 2026, 60 años): cisma en las semillas 3, 4 y 5 (y en la 1 y la 6 a los 12 y 40 años).
 *
 * 6 semillas × 60 años en la montaña y 2 × 12 en el desierto (estrategia adaptada, un toque a la carta de sed),
 * repartidas en partes de dos (src/core/sociedad/partes).
 */
import { describe, it, expect } from "vitest";
import { playSite, answerThirst } from "../testing/estrategia";
import { realSite } from "../testing/lugares";
import { parte, principal, compartir, tomar } from "../testing/reparto";
import { sociedadOf, type SociedadStats } from ".";

const MONTAÑA = [1, 2, 3, 4, 5, 6].map((s) => `montaña-${s}`);
const DESIERTO = [1, 2].map((s) => `desierto-${s}`);
const CASOS = [...MONTAÑA, ...DESIERTO];

interface Corrida {
  caso: string;
  alive: number;
  stats: SociedadStats;
  ms: number;
}

function jugar(caso: string): Corrida {
  const [lugar, s] = caso.split("-");
  const seed = Number(s);
  const t0 = performance.now();
  const r = lugar === "desierto" ? playSite(seed, realSite("desierto"), 12, true, undefined, answerThirst) : playSite(seed, undefined, 60, false);
  const so = sociedadOf(r.sim)!;
  return { caso, alive: r.alive, stats: { ...so.stats }, ms: Math.round(performance.now() - t0) };
}

const linea = (c: Corrida) =>
  `${c.caso}: ${c.alive} vivos · ${c.stats.disputas} disputas (${c.stats.desafios} desafíos) · ${c.stats.pleitos} pleitos · ` +
  `${c.stats.herencias} herencias · ${c.stats.rondas} rondas, ${c.stats.rupturas} turnos rotos, ${c.stats.peleas} peleas · ` +
  `${c.stats.bandos} bandos · ${c.stats.pedidos} pedidos · ${c.stats.doctrinas} doctrinas, ${c.stats.cismas} cismas · ` +
  `${c.stats.falsos} falsos herederos · ${c.stats.pedidas} cosas pedidas · ${c.stats.consejos} veces el consejo · ${Math.round(c.ms / 1000)} s`;

const results = new Map<string, Corrida>();

describe("fase 7: disputas y cismas que nadie programó", () => {
  for (const caso of parte("caso", CASOS)) {
    it(caso, () => {
      const c = jugar(caso);
      results.set(caso, c);
      compartir("caso", caso, c);
      console.log(linea(c));
      expect(c.stats.sucesiones).toBeGreaterThanOrEqual(1); // siempre alguien habla por todos
    }, 900_000);
  }

  if (principal())
    it("en conjunto: disputas o pleitos en la mitad de la montaña, ronda en el desierto y al menos un cisma", () => {
      const all = CASOS.map((c) => results.get(c) ?? tomar("caso", c, () => jugar(c)));
      console.log(all.map(linea).join("\n"));
      const m = all.filter((c) => c.caso.startsWith("montaña"));
      expect(m.filter((c) => c.stats.disputas + c.stats.pleitos > 0).length).toBeGreaterThanOrEqual(Math.ceil(m.length / 2));
      const d = all.filter((c) => c.caso.startsWith("desierto"));
      expect(d.some((c) => c.stats.rondas > 0)).toBe(true);
      // Tramo 2: al menos un cisma que nadie programó.
      expect(m.reduce((n, c) => n + c.stats.cismas, 0)).toBeGreaterThanOrEqual(1);
    }, 3_600_000);
});
