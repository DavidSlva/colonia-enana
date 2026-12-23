import { describe, expect, it } from "vitest";
import { AJUSTES } from "./calidad";
import { CIELO_HONDO, GRAFICOS, cieloDe, hexARgb, lejosDe, luz, manchas, nieblaDe, radioSombra, ruidoSuave, vivo } from "./aspecto";

const sat = (h: number) => { const [r, g, b] = hexARgb(h); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; };

describe("vista 3D: aspecto", () => {
  it("ruido suave: en 0..1, continuo (sin saltos de casilla a casilla) y fijo", () => {
    for (let x = -20; x < 60; x += 0.37) {
      const a = ruidoSuave(x, 3.2, 8), b = ruidoSuave(x + 0.01, 3.2, 8);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(1);
      expect(Math.abs(a - b)).toBeLessThan(0.01);
    }
    expect(manchas(12, 7, 3)).toBe(manchas(12, 7, 3));
    // Varía de verdad a lo largo del mapa.
    const vs = Array.from({ length: 64 }, (_, k) => manchas(k * 3, k * 5));
    expect(Math.max(...vs) - Math.min(...vs)).toBeGreaterThan(0.3);
  });

  it("cielo: mediodía claro, noche que se lee, ocaso cálido y sin saltos entre horas", () => {
    const dia = cieloDe(0.5), noche = cieloDe(0.02), ocaso = cieloDe(0.74);
    expect(luz(dia.sol, dia.solI)).toBeGreaterThan(luz(noche.sol, noche.solI) * 3);
    // La noche no es negra: la hemisférica deja leer formas.
    expect(luz(noche.hemiCielo, noche.hemiI)).toBeGreaterThan(0.25);
    const [r, , b] = hexARgb(ocaso.sol);
    expect(r).toBeGreaterThan(b + 60);
    expect(noche.fuego).toBeGreaterThan(0.9);
    expect(dia.fuego).toBe(0);
    for (let f = 0; f < 1; f += 0.002) {
      const a = cieloDe(f), c = cieloDe(f + 0.002);
      expect(Math.abs(a.solI - c.solI)).toBeLessThan(0.08);
      expect(Math.abs(a.hemiI - c.hemiI)).toBeLessThan(0.05);
    }
    expect(cieloDe(1.0)).toEqual(cieloDe(0));
    expect(luz(CIELO_HONDO.hemiCielo, CIELO_HONDO.hemiI)).toBeGreaterThan(0.6);
  });

  it("ropa viva: sube la saturación y la luz de los colores apagados del 2D; el gris queda gris", () => {
    const pardo = 0x5a3c2a;
    expect(sat(vivo(pardo))).toBeGreaterThanOrEqual(sat(pardo));
    const [r, g, b] = hexARgb(vivo(0x202020));
    expect(r).toBe(g);
    expect(g).toBe(b);
    expect(r).toBeGreaterThan(80);
  });

  it("calidades: la baja no suma lo caro y la mínima es un subconjunto de la baja", () => {
    for (const k of ["posproceso", "matas", "sombraSuave"] as const) expect(GRAFICOS.baja[k]).toBe(false);
    for (const [k, v] of Object.entries(GRAFICOS.minima)) if (v === true) expect(GRAFICOS.baja[k as keyof typeof GRAFICOS.baja]).toBe(true);
    expect(GRAFICOS.alta.posproceso).toBe(false); // medido: +44 % del cuadro por un brillo que los halos ya dan
    // Las matas van con el detalle alto de la malla, que es el de la calidad alta.
    expect(GRAFICOS.alta.matas).toBe(AJUSTES.alta.detalle === "alto");
  });

  it("niebla y sombra siguen a la distancia de la cámara", () => {
    expect(nieblaDe(60).cerca).toBeGreaterThan(nieblaDe(20).cerca);
    expect(nieblaDe(20).lejos).toBeGreaterThan(nieblaDe(20).cerca);
    // Con tope de dibujo, la niebla se cierra antes del plano lejano, y el plano lejano queda lejos del punto mirado.
    for (const m of ["alta", "baja", "minima"] as const)
      for (const d of [6, 34, 90, 160]) {
        const far = lejosDe(d, GRAFICOS[m].tope);
        expect(far).toBeGreaterThan(d * 2);
        expect(nieblaDe(d, far).lejos).toBeLessThan(far);
        expect(nieblaDe(d, far).cerca).toBeLessThan(nieblaDe(d, far).lejos);
      }
    expect(GRAFICOS.baja.tope).toBeLessThan(GRAFICOS.alta.tope);
    expect(radioSombra(5, 40)).toBe(12);
    expect(radioSombra(500, 40)).toBe(40);
  });
});
