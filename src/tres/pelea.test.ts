// Peleas, parte 1 ("Golpes que se ven"): el director de la pelea es solo vista (src/tres/pelea.ts). Cabe en su lance a
// cada velocidad, "peleas cortas" muestra solo el golpe que decide y el guion sale igual para el mismo lance.
import { describe, expect, it } from "vitest";
import { TICKS_POR_HORA } from "../core/guerra/api";
import { ACCION, armarGuion, choqueDemo, DEMO_ARMAS, DEMO_ID, DEMO_LANCES, inicioPaso, LANCE_TICKS, modoDe, momento, ticksDe, type Plantel } from "./pelea";

const plantel = (): Plantel => ({
  nuestros: DEMO_ARMAS.map((arma, k) => ({ a: DEMO_ID + k, arma, rodela: k === 0 })),
  ellos: [0],
  armaEllos: "lanza",
  donde: (c) => (c >= 0 ? [10 + (c % 5), 10] : [12, 12]),
});

describe("peleas, parte 1: el guion de cada lance", () => {
  it("un lance de la vista dura lo que un lance del núcleo", () => {
    expect(LANCE_TICKS).toBe(TICKS_POR_HORA);
  });

  it("a 1x, 2x y 4x ningún golpe termina después de su lance", () => {
    for (const tps of [10, 20, 40]) {
      const modo = modoDe(tps, false);
      for (let T = 0; T < (DEMO_LANCES + 1) * LANCE_TICKS * 2; T += LANCE_TICKS) {
        const ch = choqueDemo(T + 1, 0, 0, 0);
        const g = armarGuion(ch, plantel(), tps, modo);
        for (const p of g.pasos) {
          const t0 = inicioPaso(p, tps), t1 = t0 + ticksDe(p.acc, tps, p.fac);
          expect(t0).toBeGreaterThanOrEqual(ch.inicio - 0.01);
          if (!ACCION[p.acc].fin) expect(t1).toBeLessThanOrEqual(ch.inicio + LANCE_TICKS + 0.01);
        }
      }
    }
  });

  it("nadie hace dos cosas a la vez", () => {
    for (const tps of [10, 20, 40])
      for (let T = 0; T < (DEMO_LANCES + 1) * LANCE_TICKS * 2; T += LANCE_TICKS) {
        const ch = choqueDemo(T + 1, 0, 0, 0);
        const g = armarGuion(ch, plantel(), tps, modoDe(tps, false));
        for (const [, l] of g.porActor) {
          const o = l.slice().sort((a, b) => inicioPaso(a, tps) - inicioPaso(b, tps));
          for (let i = 1; i < o.length; i++) {
            const fin = inicioPaso(o[i - 1], tps) + ticksDe(o[i - 1].acc, tps, o[i - 1].fac);
            expect(inicioPaso(o[i], tps)).toBeGreaterThanOrEqual(fin - 0.01);
          }
        }
      }
  });

  it("peleas cortas: solo el golpe más grave del lance, a cualquier velocidad", () => {
    for (const tps of [10, 20]) {
      const ch = choqueDemo(3 * LANCE_TICKS + 1, 0, 0, 0); // lance 4: un leve y una muerte
      const g = armarGuion(ch, plantel(), tps, modoDe(tps, true));
      expect(g.modo).toBe("corta");
      const golpes = g.pasos.filter((p) => p.real && ACCION[p.acc].en > 0);
      expect(golpes.length).toBe(1);
      expect(golpes[0].res).toBe("muerte");
      expect(g.pasos.some((p) => !p.real)).toBe(false);
    }
  });

  it("más rápido que 4x, nadie se mueve: los que caen ya están en el suelo", () => {
    expect(modoDe(80, false)).toBe("fija");
    const ch = choqueDemo(3 * LANCE_TICKS + 1, 0, 0, 0);
    const g = armarGuion(ch, plantel(), 80, "fija");
    expect(g.pasos.every((p) => ACCION[p.acc].fin)).toBe(true);
    const mo = { paso: null, k: 0, desde: 0 } as Parameters<typeof momento>[4];
    for (const p of g.pasos) expect(momento(g, p.actor, ch.inicio, 80, mo).k).toBe(1);
  });

  it("el mismo lance da el mismo guion (no depende del reloj)", () => {
    const ch = choqueDemo(LANCE_TICKS + 3, 0, 0, 0);
    const a = armarGuion(ch, plantel(), 10, "completa"), b = armarGuion(ch, plantel(), 10, "completa");
    expect(JSON.stringify(a.pasos)).toBe(JSON.stringify(b.pasos));
    expect(a.pasos.length).toBeGreaterThan(ch.golpes.length * 2 - 1); // golpes de verdad más el relleno
  });
});
