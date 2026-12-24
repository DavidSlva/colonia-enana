/**
 * Prueba lenta de los sucesos raros (fase 6d, `npm run test:lento`): partidas de 30 años con todos los sistemas en los
 * cuatro lugares de contraste, con la estrategia de las pruebas largas. En la mitad el jugador responde "seguir igual"
 * a cada señal (para que el daño llegue); en la otra deja que la carta elija sola (lo prudente). Mide:
 *  - variedad: dos partidas no comparten la mayoría de sus sucesos raros (firma detonante:desenlace; más de 0,4 de
 *    lo que vieron entre las dos, desde "El juego desquiciado"): como mucho uno de cada diez pares (los del mismo lugar con la misma estrategia), y parecido medio (Jaccard) ≤ 0,25;
 *  - ninguna mentira en el "¿Por qué?" (el verificador de testkit.ts, carta por carta, en el momento en que se arma);
 *  - toda carta con daño tiene antes su señal, del mismo suceso, al menos 3 días antes, y solo si se eligió seguir;
 *  - cuántos hay: ni ninguno ni una lluvia (entre 3 y 12 cada 10 años en promedio; corre en clásico, cuya meta es 3 a 8
 *    desde "El juego desquiciado", 2026-12-24: antes, 0,8 a 12 con la meta de 0,5 a 2).
 * Es pesada (8 partidas de 30 años): corre en GitHub Actions con la batería lenta, no en la máquina de los agentes.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../../sim";
import { registerSystems } from "../../systems";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../../calendar";
import { newStrategy, strategyDay } from "../../testing/estrategia";
import { CONTRAST_SITES } from "../../testing/lugares";
import { parte, principal, compartir, tomar } from "../../testing/reparto";
import { rarezasOf, type RegistroCarta } from ".";
import { RAREZAS } from "../../../content/rarezas";
import { verificador } from "./testkit";

const ANIOS = 30;
const LUGARES = Object.entries(CONTRAST_SITES);
// Cuatro lugares × dos semillas (la 6 se moría en el desierto el primer año: va la 10, también desierto).
const SEMILLAS = [1, 2, 3, 4, 5, 10, 7, 8];

interface Resultado {
  seed: number;
  lugar: string;
  firmas: string[];
  mentiras: string[];
  sinSenal: string[];
  senales: number;
  danios: number;
  /** Cuántas veces se esperaba cada detonante (suma de su probabilidad por año mientras sus causas se cumplían). */
  esperado: Record<string, number>;
  ms: number;
}

function jugar(seed: number): Resultado {
  const t0 = performance.now();
  const [lugar, site] = LUGARES[seed % LUGARES.length];
  const sigue = seed % 2 === 1;
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10, site });
  registerSystems(sim);
  const rz = rarezasOf(sim)!;
  const mentiras: string[] = [];
  const cartas: RegistroCarta[] = [];
  verificador(rz, mentiras, cartas);
  const s = newStrategy();
  const days = (ANIOS * TICKS_PER_YEAR) / TICKS_PER_DAY;
  const esperado: Record<string, number> = {};
  for (let d = 0; d < days && sim.agents.alive > 0; d++) {
    strategyDay(sim, s);
    if (d % 10 === 5) {
      // Medición (no cambia la partida): cada 10 días, la probabilidad de cada detonante cuyas causas se cumplen.
      rz.ctx.metrics.refresh();
      for (const det of RAREZAS)
        if (det.eras.includes(rz.ctx.eraNum()) && det.causas.every((c) => rz.evaluar(c.si))) esperado[det.id] = (esperado[det.id] ?? 0) + rz.probAnio(det) / 6e6;
    }
    if (sigue)
      for (const c of sim.cards.slice())
        if (c.rareza?.senal && c.options.length > 1) sim.apply({ type: "choose", card: c.id, option: c.options.length - 1 });
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
  }
  const sinSenal: string[] = [];
  for (const c of cartas) {
    if (!c.danio) continue;
    const s = cartas.find((k) => k.senal && k.det === c.det && k.tick < c.tick);
    if (!s) sinSenal.push(`${c.det}/${c.des}: daño sin señal`);
    else if (c.tick - s.tick < 3 * TICKS_PER_DAY) sinSenal.push(`${c.det}/${c.des}: señal ${((c.tick - s.tick) / TICKS_PER_DAY).toFixed(1)} días antes`);
    else if (c.respuesta === 0) sinSenal.push(`${c.det}/${c.des}: daño con la respuesta prudente`);
  }
  return {
    seed,
    lugar,
    firmas: rz.st.vistos.map((v) => v.f),
    mentiras,
    sinSenal,
    senales: cartas.filter((c) => c.senal).length,
    danios: cartas.filter((c) => c.danio).length,
    esperado,
    ms: Math.round(performance.now() - t0),
  };
}

describe(`sucesos raros: ${ANIOS} años en los lugares de contraste`, () => {
  for (const seed of parte("semilla", SEMILLAS)) {
    it(`semilla ${seed}: el "¿Por qué?" no miente y el daño llega después de su señal`, () => {
      const r = jugar(seed);
      compartir("semilla", seed, r);
      console.log(`rarezas ${r.lugar} ${seed}: ${r.firmas.length} sucesos, ${r.senales} señales, ${r.danios} con daño, ${r.ms} ms · ${r.firmas.join(" ")} · esperado ${Object.entries(r.esperado).map(([k, v]) => `${k}=${v.toFixed(1)}`).join(" ")}`);
      expect(r.mentiras).toEqual([]);
      expect(r.sinSenal).toEqual([]);
    }, 20 * 60_000);
  }

  if (principal())
    it("variedad: dos partidas no comparten la mayoría de sus sucesos raros, y hay los justos", () => {
      const rs = SEMILLAS.map((s) => tomar("semilla", s, () => jugar(s)));
      const malos: string[] = [];
      let suma = 0;
      let pares = 0;
      for (let i = 0; i < rs.length; i++)
        for (let j = i + 1; j < rs.length; j++) {
          const a = new Set(rs[i].firmas);
          const b = new Set(rs[j].firmas);
          const comun = [...a].filter((f) => b.has(f)).length;
          const union = new Set([...a, ...b]).size;
          if (union === 0) continue;
          suma += comun / union;
          pares++;
          // Un par "se parece" si comparte más de 0,4 de lo que vieron entre las dos (un juego desquiciado, 2026-12-24:
          // antes, "más de la mitad de la partida más corta", pensado para 3 o 4 sucesos por partida; con 11 a 27, los
          // detonantes de persona cubren la más corta aunque las dos sean distintas). Con 1 o 2 sucesos no dice nada.
          if (comun / union > 0.4 && Math.min(a.size, b.size) >= 3) malos.push(`${rs[i].seed}~${rs[j].seed}: ${comun} de ${a.size}/${b.size}`);
        }
      const media = pares ? suma / pares : 0;
      const porDecada = rs.reduce((n, r) => n + r.firmas.length, 0) / rs.length / (ANIOS / 10);
      const distintas = new Set(rs.flatMap((r) => r.firmas)).size;
      console.log(`rarezas: parecido medio ${media.toFixed(2)}, ${porDecada.toFixed(1)} por década, ${distintas} firmas distintas`);
      // Casi ningún par comparte la mayoría (en 8 semillas, 28 pares: como mucho 2 de los dos lugares repetidos).
      expect(malos.length, malos.join(" · ")).toBeLessThanOrEqual(Math.floor(pares / 10));
      // La meta del diseño para la huella (6d): parecido medio ≤ 0,25.
      expect(media).toBeLessThanOrEqual(0.25);
      // Ni ninguno ni una lluvia: el piso es la meta de clásico (3 por década; un juego desquiciado, 2026-12-24).
      expect(porDecada).toBeGreaterThanOrEqual(3);
      expect(porDecada).toBeLessThanOrEqual(12);
      expect(distintas).toBeGreaterThanOrEqual(10);
    }, 40 * 60_000);
});
