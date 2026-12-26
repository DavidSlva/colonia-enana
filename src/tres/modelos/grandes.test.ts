/**
 * Peleas y monstruos, parte 2 ("Las ocho Grandes"): el cuerpo nuevo de cada Grande, su costo y cómo se mueve.
 * Solo vista: nada de esto toca la partida.
 */
import { describe, expect, it } from "vitest";
import { ARMAS, CUERPOS, PIELES, TAMANOS } from "../../core/criaturas/api";
import { armarGrande, canalesDemo, canalesPelea, DEMO_CICLO, esqueleto, GRANDE_TRIS, posarEsqueleto } from "./criaturas";
import { NEUTRO, posar, nuevaPostura, type Canales } from "./grandes-mueve";

const nuevo = (t: number) => ({ pos: new Float32Array(t * 9), nor: new Float32Array(t * 9), col: new Float32Array(t * 9) });

describe("peleas, parte 2: las ocho Grandes", () => {
  it("cada Grande, con cualquier piel, arma, tamaño y herida, entra en el tope de triángulos (sin subirlo)", () => {
    const topes: [string, number, number][] = [];
    for (const d of ["alto", "bajo"] as const) {
      const fila: string[] = [];
      for (const cuerpo of CUERPOS) {
        let max = 0, maxB = 0;
        for (const piel of [undefined, ...PIELES]) for (const arma of [undefined, ...ARMAS]) for (const lado of [null, "derecha"] as const) {
          const e = esqueleto({ cuerpo, piel, arma, tamano: "colosal", herida: lado ? { lado } : null }, d);
          max = Math.max(max, e.trisOp + e.trisBr);
          maxB = Math.max(maxB, e.trisBr);
        }
        const solo = esqueleto({ cuerpo, tamano: "grande" }, d);
        fila.push(`${cuerpo} ${solo.trisOp + solo.trisBr} (máx. ${max}, brillo ${maxB})`);
        topes.push([`${cuerpo} en ${d}`, max, GRANDE_TRIS[d]], [`${cuerpo} brillo en ${d}`, maxB, Math.ceil(GRANDE_TRIS[d] / 4)]);
      }
      console.log(`[3D] Grandes nuevas (${d}): ${fila.join(", ")}`);
    }
    for (const [k, v, tope] of topes) expect(v, k).toBeLessThanOrEqual(tope);
  });

  it("la postura no cambia de piezas con los canales (la piel armada sirve para todos los cuadros)", () => {
    const p = nuevaPostura();
    for (const alto of [true, false]) for (const cuerpo of CUERPOS) {
      const n = posar(cuerpo, NEUTRO, alto, p).n;
      for (const c of [{ anda: 1, paso: 3 }, { alza: 1, ruge: 1 }, { ataca: 0.55, lado: -1 }, { cae: 1, dolor: 1 }, { herido: 1, anda: 1 }] as Partial<Canales>[])
        expect(posar(cuerpo, { ...NEUTRO, ...c }, alto, p).n, cuerpo).toBe(n);
    }
  });

  it("posada en cualquier momento, todo es finito y queda cerca de su lado (no vuela lejos ni se hunde)", () => {
    const c: Canales = { ...NEUTRO };
    for (const cuerpo of CUERPOS) {
      const e = esqueleto({ cuerpo, tamano: "grande", herida: { lado: "izquierda" } }, "bajo");
      const op = nuevo(e.trisOp), br = nuevo(e.trisBr);
      for (let T = 0; T < DEMO_CICLO; T += 0.37) {
        canalesDemo(T, c);
        posarEsqueleto(e, c, op, br);
        let ymin = Infinity, ymax = -Infinity, r = 0;
        for (let v = 0; v < op.pos.length; v += 3) {
          const x = op.pos[v], y = op.pos[v + 1], z = op.pos[v + 2];
          if (!Number.isFinite(x + y + z)) throw new Error(`${cuerpo}: posición no finita en ${T}`);
          ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); r = Math.max(r, Math.hypot(x, z));
        }
        expect(ymin, `${cuerpo} ${T.toFixed(2)}`).toBeGreaterThan(-1.1);
        expect(ymax, `${cuerpo} ${T.toFixed(2)}`).toBeLessThan(4.2);
        expect(r, `${cuerpo} ${T.toFixed(2)}`).toBeLessThan(3.9);
      }
    }
  });

  it("la quieta de la galería es la postura de reposo del esqueleto", () => {
    for (const cuerpo of CUERPOS) {
      const g = armarGrande({ cuerpo, tamano: TAMANOS[0] }, "alto"), e = esqueleto({ cuerpo, tamano: TAMANOS[0] }, "alto");
      expect(g.tris).toBe(e.trisOp + e.trisBr);
    }
  });

  it("en la pelea: el golpe toca donde toca el guion, la caída queda tendida y el que gana ruge", () => {
    const c: Canales = { ...NEUTRO };
    // embiste toca al 50 % del paso: el golpe (ataca) pasa por su punta entre 0,5 y 0,62.
    expect(canalesPelea("embiste", 0.3, 0, 0, c).ataca).toBeCloseTo(0.3);
    expect(canalesPelea("cae", 1, 0, 0, c).cae).toBe(1);
    expect(canalesPelea("rodilla", 1, 0, 0, c).cae).toBeGreaterThan(0);
    expect(canalesPelea("grito", 1, 0, 0, c).ruge).toBe(1);
    expect(canalesPelea("huye", 2, 0, 0, c).anda).toBe(1);
    const g = canalesPelea(undefined, 0, 1, 0, c);
    expect(g.ataca + g.cae + g.dolor).toBe(0);
  });
});
