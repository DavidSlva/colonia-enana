/**
 * La prueba de las 100 semillas de los sucesos raros (fase 6d, DREV-01; docs/diseno.md "Cómo se mide que cada partida
 * sea distinta"). Juega 100 semillas de 30 años con la estrategia de las pruebas largas (los cuatro lugares de contraste;
 * en la mitad el jugador responde "seguir igual" a cada señal) y saca la huella de cada crónica (src/core/testing/huella.ts).
 *
 * Mide lo que pide la 6d:
 *  - ningún "¿Por qué?" falso (el verificador de testkit.ts, carta por carta) y todo daño con su señal antes;
 *  - el parecido medio entre las huellas de los sucesos raros (Jaccard ponderado) ≤ 0,25;
 *  - la mitad de las semillas o más con al menos 3 sucesos raros que ninguna otra semilla tuvo;
 *  - sucesos raros por década en promedio dentro de la meta de su dificultad (decisión "El juego desquiciado",
 *    2026-12-24; antes, 0,5 a 2 para todas): las 100 semillas juegan en clásico, 3 a 8; ocho semillas en calmo
 *    (0,5 a 2) y ocho en Desquiciado (5 a 14), cada dificultad en su parte (partes/huella.dif-*.slow.test.ts).
 * Imprime además el parecido de la crónica entera (con el progreso, que la estrategia scriptada hace igual en todas:
 * decisión del 19-12-2026) como línea de base, sin exigirlo.
 *
 * Repartida en 10 tandas de 10 semillas (partes/huella.tanda-N.slow.test.ts): corre en GitHub Actions (grupo
 * "rarezas"), nunca entera en la máquina de los agentes.
 */
import { describe, it, expect } from "vitest";
import { parte, principal, compartir, tomar } from "../../testing/reparto";
import { jugarHuella, medir, parecido, type PartidaHuella } from "../../testing/huella";
import type { DificultadId } from "../../../content/dificultad";

const ANIOS = 30;
const TANDAS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const POR_TANDA = 10;
const semillasDe = (t: number) => Array.from({ length: POR_TANDA }, (_, k) => (t - 1) * POR_TANDA + k + 1);

function jugarTanda(t: number): PartidaHuella[] {
  return semillasDe(t).map((s) => jugarHuella(s, ANIOS));
}

/** La meta de sucesos raros por década de cada dificultad (docs/diseno.md, "Cómo se mide que cada partida sea distinta"). */
const META: Record<DificultadId, [number, number]> = { calmo: [0.5, 2], clasico: [3, 8], caotico: [5, 14] };
const OTRAS: DificultadId[] = ["calmo", "caotico"];

describe(`huella de los sucesos raros: 100 semillas de ${ANIOS} años`, () => {
  for (const t of parte("tanda", TANDAS)) {
    it(`tanda ${t} (semillas ${semillasDe(t)[0]}–${semillasDe(t)[POR_TANDA - 1]}): el "¿Por qué?" no miente y el daño llega después de su señal`, () => {
      const rs = jugarTanda(t);
      compartir("tanda", t, rs);
      for (const r of rs) console.log(`huella ${r.lugar} ${r.seed}: ${r.raras.length} sucesos en ${r.anios.toFixed(0)} años, ${r.ms} ms · ${r.raras.join(" ")}`);
      expect(rs.flatMap((r) => r.mentiras)).toEqual([]);
      expect(rs.flatMap((r) => r.sinSenal)).toEqual([]);
    }, 40 * 60_000);
  }

  if (principal())
    it("las 100 crónicas no se parecen y la mitad tiene 3 sucesos raros propios", () => {
      const rs = TANDAS.flatMap((t) => tomar("tanda", t, () => jugarTanda(t)));
      const m = medir(rs);
      // Línea de base: la crónica entera (con saberes, hitos y encargos, que la estrategia hace igual en todas).
      const hs = rs.map((r) => new Map(r.huella));
      let suma = 0;
      let pares = 0;
      for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) (suma += parecido(hs[i], hs[j])), pares++;
      console.log(
        `huella: ${rs.length} semillas · parecido de los sucesos raros ${m.parecidoMedio.toFixed(3)} · con 3 propios ${m.conTresPropios} · ` +
          `más común ${m.masComun[0]} en ${m.masComun[1]} · ${m.porDecada.toFixed(2)} por década · ${m.distintas} distintos · ` +
          `parecido de la crónica entera ${(suma / Math.max(1, pares)).toFixed(3)} (línea de base)`,
      );
      expect(rs.length).toBe(100);
      expect(rs.flatMap((r) => r.mentiras)).toEqual([]);
      expect(rs.flatMap((r) => r.sinSenal)).toEqual([]);
      expect(m.parecidoMedio).toBeLessThanOrEqual(0.25);
      expect(m.conTresPropios).toBeGreaterThanOrEqual(rs.length / 2);
      expect(m.porDecada).toBeGreaterThanOrEqual(META.clasico[0]);
      expect(m.porDecada).toBeLessThanOrEqual(META.clasico[1]);
    }, 120 * 60_000);

  for (const dif of parte("dif", OTRAS)) {
    it(`${dif}: ocho semillas con su meta de sucesos raros por década, sin "¿Por qué?" falso y con la señal antes del daño`, () => {
      const rs = semillasDe(1).slice(0, 8).map((s) => jugarHuella(s, ANIOS, dif));
      for (const r of rs) console.log(`huella ${dif} ${r.lugar} ${r.seed}: ${r.raras.length} sucesos en ${r.anios.toFixed(0)} años · ${r.raras.join(" ")}`);
      const m = medir(rs);
      console.log(`huella ${dif}: ${m.porDecada.toFixed(2)} por década · parecido ${m.parecidoMedio.toFixed(3)}`);
      expect(rs.flatMap((r) => r.mentiras)).toEqual([]);
      expect(rs.flatMap((r) => r.sinSenal)).toEqual([]);
      expect(m.porDecada).toBeGreaterThanOrEqual(META[dif][0]);
      expect(m.porDecada).toBeLessThanOrEqual(META[dif][1]);
    }, 80 * 60_000);
  }
});
