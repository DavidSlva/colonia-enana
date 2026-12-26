/**
 * Peleas, parte 8 ("Miedo de verdad"): lo que se ve. La demo `?demo=miedo` (`choqueDemoMiedo`, solo vista) y el cuadro
 * de la pelea (`peleaDe`): el que se heló se cubre de espaldas y no pega ni para; el que huyó corre lejos y se queda.
 */
import { afterEach, describe, expect, it } from "vitest";
import { choqueDemoMiedo, DEMO_MIEDO_HELADO, DEMO_MIEDO_HUYE, LANCE_TICKS, armarGuion, ACCION } from "./pelea";
import { peleaDe } from "./modelos/pelea";
import type { FotoModelos } from "./modelos/api";

const g = globalThis as Record<string, unknown>;
afterEach(() => { delete g.__peleaDemo; });
const snap = { tick: 0, paused: false, ticksPerSecond: 10, z: 0, w: 64, h: 64 };
const foto = (ahora: number): FotoModelos => ({ snap, tres: null, mapa: null, corte: 0, hasta: 3, colonos: [], animales: [], ahora, noche: 0, detalle: "bajo" }) as unknown as FotoModelos;

describe("la demo del miedo", () => {
  it("lance 2 y 3 el de las manos vacías se hiela; desde el 3 el de la maza huyó y ya no pelea", () => {
    for (let l = 1; l <= 4; l++) {
      const ch = choqueDemoMiedo((l - 1) * LANCE_TICKS + 5, 10, 10, 0);
      expect(ch.lance).toBe(l);
      expect(ch.miedo!.helados.includes(DEMO_MIEDO_HELADO)).toBe(l === 2 || l === 3);
      expect(ch.miedo!.huyen.includes(DEMO_MIEDO_HUYE)).toBe(l >= 3);
      expect(ch.nos.includes(DEMO_MIEDO_HUYE)).toBe(l < 3);
      // Ninguno de los dos da un golpe de verdad mientras tiene miedo.
      for (const x of ch.golpes) if (x.bando === 1) expect([DEMO_MIEDO_HELADO, DEMO_MIEDO_HUYE]).not.toContain(x.deAg);
    }
  });

  it("en el cuadro: el helado se cubre de espaldas y no amaga ni para; el que huye corre y queda lejos", () => {
    g.__peleaDemo = { x: 20, y: 20, z: 0, t0: 0, miedo: true };
    // Lance 3, recién empezado: helado y huyendo (10 ticks por segundo a 1x; el lance 3 empieza a los 10 s).
    const ms3 = (2 * LANCE_TICKS + 8) * 100;
    const f = peleaDe(foto(ms3));
    const hel = f.actores.get(DEMO_MIEDO_HELADO)!;
    expect(hel).toBeDefined();
    expect(hel.pose.aI).toBeLessThan(-2); // los brazos sobre la cabeza
    const huy = f.actores.get(DEMO_MIEDO_HUYE)!;
    expect(huy.acc).toBe("huye");
    expect(huy.anda).toBe(true);
    const lejos = Math.hypot(huy.ox, huy.oz);
    expect(lejos).toBeGreaterThan(2);
    // El guion del lance no le da relleno al helado (ni amaga ni para), solo lo que le pasa de verdad.
    const ch = f.choque!;
    const gu = armarGuion(ch, { nuestros: ch.nos.filter((a) => a !== DEMO_MIEDO_HELADO).map((a) => ({ a, arma: "lanza", rodela: false })), ellos: [0], armaEllos: "lanza", donde: () => [0, 0] }, 10, "completa");
    for (const p of gu.porActor.get(DEMO_MIEDO_HELADO) ?? []) expect(p.real && ACCION[p.acc].en === 0).toBe(true);
    // Lance 4: sigue lejos y ya no corre (se quedó mirando de lejos).
    const f4 = peleaDe(foto((3 * LANCE_TICKS + 40) * 100));
    const h4 = f4.actores.get(DEMO_MIEDO_HUYE)!;
    expect(Math.hypot(h4.ox, h4.oz)).toBeGreaterThan(lejos);
    expect(h4.anda).toBe(false);
  });
});
