/**
 * Peleas, parte 4 ("Asaltos y trampas"): el director puro del asalto. Los golpes del ariete caen dentro del lance y el
 * aguante que se ve baja golpe a golpe hasta el del núcleo; la puerta que cede cae con el último; las trampas tienen
 * principio y fin; en avance rápido nada se anima; seguir una casilla no salta y llega.
 */
import { describe, expect, it } from "vitest";
import { LANCE_TICKS, TPS_BASE } from "./pelea";
import {
  arieteEn, golpesAriete, tiemposAriete, trampaEn, reaccionTrampa, seguir, seVe, CAE, SALEN, CORRE, ANDA, SALTO, type PuertaLance,
} from "./asalto";

const P = (antes: number, ahora: number, rota = false, inicio = 1000): PuertaLance => ({ antes, ahora, rota, inicio });

describe("peleas, parte 4: el ariete", () => {
  it("de 1 a 4 golpes según lo que perdió, todos dentro del lance", () => {
    expect(golpesAriete(P(100, 100))).toBe(1);
    expect(golpesAriete(P(100, 90))).toBe(1);
    expect(golpesAriete(P(100, 70))).toBe(2);
    expect(golpesAriete(P(100, 0))).toBe(4);
    for (const p of [P(100, 100), P(100, 70), P(60, 0, true)]) {
      const ts = tiemposAriete(p);
      for (const t of ts) {
        expect(t).toBeGreaterThan(p.inicio);
        expect(t).toBeLessThan(p.inicio + LANCE_TICKS);
      }
      expect([...ts].sort((a, b) => a - b)).toEqual(ts);
    }
  });

  it("el aguante baja golpe a golpe hasta el del núcleo; tiembla al golpe; cae con el último solo si cedió", () => {
    const p = P(100, 40, false);
    let hp = 101;
    for (let T = p.inicio; T <= p.inicio + LANCE_TICKS; T += 0.5) {
      const a = arieteEn(T, p);
      expect(a.hp).toBeLessThanOrEqual(hp);
      hp = a.hp;
      expect(a.cae).toBe(0);
      expect(a.atras).toBeGreaterThanOrEqual(-0.2);
      expect(a.atras).toBeLessThanOrEqual(1);
    }
    expect(hp).toBeCloseTo(40, 5);
    const ts = tiemposAriete(p);
    expect(arieteEn(ts[0], p).golpe).toBe(1);
    expect(arieteEn(ts[0] - 6, p).atras).toBeGreaterThan(0.5); // echado atrás antes de arremeter
    const r = P(50, 0, true);
    const u = tiemposAriete(r).at(-1)!;
    expect(arieteEn(u - 0.1, r).cae).toBe(0);
    expect(arieteEn(u + CAE, r).cae).toBe(1);
    expect(arieteEn(r.inicio + LANCE_TICKS, r).hp).toBe(0);
  });
});

describe("peleas, parte 4: las trampas", () => {
  it("cada una empieza en su lance y termina", () => {
    for (const k of ["zanja", "humo", "techo"] as const) {
      const t = { k, inicio: 500 };
      expect(trampaEn(499, t)).toBeNull();
      expect(trampaEn(500, t)).not.toBeNull();
      expect(trampaEn(500 + 3 * LANCE_TICKS, t)).toBeNull();
    }
    expect(trampaEn(500 + LANCE_TICKS / 2, { k: "humo", inicio: 500 })!.humo).toBe(1);
  });

  it("la zanja traga a los dos más cercanos y salen; asusta a los demás; el techo cae sobre tres", () => {
    const z = { k: "zanja" as const, inicio: 0 };
    expect(reaccionTrampa(z, 6, 0, 1)!.acc).toBe("cae");
    expect(reaccionTrampa(z, 6, 1, 2)!.acc).toBe("cae");
    expect(reaccionTrampa(z, 6, 2, 2)!.acc).toBe("recibe");
    expect(reaccionTrampa(z, 6, 0, 9)).toBeNull();
    expect(reaccionTrampa(z, SALEN + 7, 0, 1)).toBeNull(); // ya salió
    expect(reaccionTrampa(z, 20, 0, 1)!.hunde).toBeGreaterThan(0.3);
    const te = { k: "techo" as const, inicio: 0 };
    expect(reaccionTrampa(te, 10, 2, 0)!.acc).toBe("huye");
    expect(reaccionTrampa(te, 10, 3, 0)).toBeNull();
  });
});

describe("peleas, parte 4: velocidad y movimiento", () => {
  it("a 1×, 2× y 4× se ve; en avance rápido, no", () => {
    for (const v of [1, 2, 4]) expect(seVe(v * TPS_BASE, false)).toBe(true);
    expect(seVe(8 * TPS_BASE, false)).toBe(false);
    expect(seVe(TPS_BASE, true)).toBe(false);
  });

  it("seguir una casilla que salta: sin saltos, llega, corre más que anda y salta solo de lejos", () => {
    const p = { x: 0, z: 0 };
    let pasos = 0;
    while (Math.hypot(p.x - 1, p.z) > 1e-6 && pasos < 100) {
      const antes = { ...p };
      seguir(p, 1, 0, 1, ANDA);
      expect(Math.hypot(p.x - antes.x, p.z - antes.z)).toBeLessThanOrEqual(ANDA * 1.01);
      pasos++;
    }
    expect(pasos).toBeLessThanOrEqual(13);
    const a = { x: 0, z: 0 }, b = { x: 0, z: 0 };
    seguir(a, 3, 0, 1, ANDA);
    seguir(b, 3, 0, 1, CORRE);
    expect(b.x).toBeGreaterThan(a.x);
    const c = { x: 0, z: 0 };
    seguir(c, SALTO + 1, 0, 1, ANDA);
    expect(c.x).toBe(SALTO + 1);
    const d = { x: 0, z: 0 };
    expect(seguir(d, 2, 0, 0, CORRE)).toBe(0); // en pausa no se mueve
  });
});
