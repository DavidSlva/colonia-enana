/**
 * Fase 7b, condición de la fase (lenta): "en una partida larga una ciudad hija pide algo sin que nadie lo haya
 * programado como evento fijo". La principal juega con la estrategia de las pruebas largas, sin tocar el apego ni las
 * perillas; la hija (a 6 días de marcha en la semilla 5) se enfría sola con la distancia, la cultura y la lengua que
 * deriva, y pide lo que más le pesa.
 */
import { describe, it, expect } from "vitest";
import { ciudadesOf } from ".";
import { principalLista, fundarAldea } from "./testkit";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { newStrategy, strategyDay } from "../testing/estrategia";

describe("la ciudad hija pide sola (lento)", () => {
  it("semilla 5: en un año la hija pide algo por la causa que más le pesa, y queda en la crónica del pueblo", () => {
    const a = principalLista(5);
    fundarAldea(a);
    const m = ciudadesOf(a)!;
    const hija = m.entry(1)!;
    const st = newStrategy();
    let pidio: string | null = null;
    for (let t = 0; t < TICKS_PER_YEAR && !pidio; t++) {
      if (a.tick % TICKS_PER_DAY === 0) strategyDay(a, st);
      a.step();
      const c = a.cards.find((k) => k.title.startsWith(`${hija.nombre} pide`));
      if (c) pidio = `${c.title} · ${c.cause}`;
    }
    console.log(`petición: ${pidio} · apego ${hija.apego}`);
    expect(pidio).not.toBeNull();
    expect(pidio).toMatch(/Le pesa/);
  }, 300_000);
});
