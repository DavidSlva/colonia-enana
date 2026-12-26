/**
 * Peleas, parte 7 ("Huellas y fama"): el director puro de lo que queda. La huella se borra sola con los días (nunca
 * vuelve a crecer), respeta los topes por detalle, no se dibuja fuera de los niveles mirados, y el cuerpo pasa de
 * tendido a huesos y se va según lo que se eligió con los restos.
 */
import { describe, expect, it } from "vitest";
import { TICKS_PER_DAY } from "../core/calendar";
import { CUERPOS } from "../core/criaturas/api";
import { fasesCuerpo, type CuerpoTres, type HuellasTres, type HuellaTres, type RestosDe } from "../client/huellas-vista";
import { cosasDe, faseCuerpo, TOPE_HUELLAS, type DetalleH } from "./huellas";

const D = TICKS_PER_DAY;
const huella = (x: number, golpes = 16, bestia = false): HuellaTres => ({ x, y: 5, z: 0, t: 0, donde: 0, golpes, caidos: 2, bajas: 4, cede: 2, bestia });
const cuerpo = (restos: RestosDe, tr = -1, g = 7): CuerpoTres => ({ g, x: 10, y: 10, z: 0, cuerpo: CUERPOS[1], tamano: "grande", herido: 0, t: 0, ...fasesCuerpo(0, restos, tr) });
const escena = (n: number, restos: RestosDe = "nunca"): HuellasTres => ({ dura: 20 * D, cuerpos: [cuerpo(restos)], huellas: Array.from({ length: n }, (_, k) => huella(k * 6)) });
/** Lo que mide la huella: su cantidad de cosas y el área de sus marcas. */
const medida = (h3: HuellasTres, tick: number, d: DetalleH = "alto") => {
  const c = cosasDe({ ...h3, cuerpos: [] }, tick, d, 0, 0);
  return { n: c.length, area: c.filter((x) => x.k === "marca").reduce((a, x) => a + x.s * x.s, 0) };
};

describe("peleas, parte 7: lo que queda después de la pelea", () => {
  it("la huella se borra con los días, sin volver a crecer, y a los 20 días no queda nada", () => {
    const h3 = escena(1);
    let antes = medida(h3, 0);
    expect(antes.n).toBeGreaterThan(10);
    for (let dia = 1; dia <= 20; dia++) {
      const m = medida(h3, dia * D);
      expect(m.n, `día ${dia}`).toBeLessThanOrEqual(antes.n);
      expect(m.area, `día ${dia}`).toBeLessThanOrEqual(antes.area + 1e-9);
      antes = m;
    }
    expect(medida(h3, 20 * D).n).toBe(0);
    expect(medida(h3, 10 * D).n, "a mitad de camino todavía se ve").toBeGreaterThan(0);
  });

  it("los topes por detalle valen con muchas huellas, y el bajo pone menos que el alto", () => {
    const h3 = escena(12);
    for (const d of ["alto", "bajo", "minimo"] as const) {
      const c = cosasDe(h3, D, d, 0, 0);
      const cuenta = (ks: string[]) => c.filter((x) => ks.includes(x.k)).length;
      const t = TOPE_HUELLAS[d];
      expect(cuenta(["terron"])).toBeLessThanOrEqual(t.terrones);
      expect(cuenta(["asta", "rodela"])).toBeLessThanOrEqual(t.armas);
      expect(cuenta(["marca"])).toBeLessThanOrEqual(t.marcas);
    }
    expect(cosasDe(h3, D, "bajo", 0, 0).length).toBeLessThan(cosasDe(h3, D, "alto", 0, 0).length);
    // Solo los niveles mirados.
    expect(cosasDe(h3, D, "alto", 1, 3)).toHaveLength(0);
  });

  it("en la huella de la Grande no quedan rodelas de ellos", () => {
    const h3: HuellasTres = { dura: 20 * D, cuerpos: [], huellas: [huella(0, 8, true)] };
    expect(cosasDe(h3, 0, "alto", 0, 0).some((x) => x.k === "rodela")).toBe(false);
  });

  it("la Grande queda tendida unos días, después los huesos y se van; lo que se eligió con los restos lo cambia", () => {
    const c = cuerpo("nunca");
    expect(faseCuerpo(c, D).fase).toBe("tendida");
    expect(faseCuerpo(c, 5 * D).fase).toBe("huesos");
    expect(faseCuerpo(c, 14 * D).hunde, "al final se hunden").toBeGreaterThan(0);
    expect(faseCuerpo(c, 15 * D).fase).toBe("nada");
    // Vendida al día 1: no queda nada desde ese día.
    const v = cuerpo("venta", D);
    expect(faseCuerpo(v, D / 2).fase).toBe("tendida");
    expect(faseCuerpo(v, D + 1).fase).toBe("nada");
    // Hecha piezas: restos chicos dos días.
    const p = cuerpo("pieza", D);
    expect(faseCuerpo(p, 2 * D).fase).toBe("chicos");
    expect(faseCuerpo(p, 3 * D + 1).fase).toBe("nada");
    // Reliquia: los huesos quedan mucho más.
    expect(faseCuerpo(cuerpo("reliquia", D), 40 * D).fase).toBe("huesos");
    // Tendida no dibuja huesos (la dibuja criaturas.ts); con huesos sí, y siempre dentro del tope.
    const h3 = escena(0);
    expect(cosasDe(h3, D, "alto", 0, 0)).toHaveLength(0);
    const huesos = cosasDe(h3, 5 * D, "bajo", 0, 0);
    expect(huesos.some((x) => x.k === "costilla")).toBe(true);
    expect(huesos.length).toBeLessThanOrEqual(TOPE_HUELLAS.bajo.huesos);
  });
});
