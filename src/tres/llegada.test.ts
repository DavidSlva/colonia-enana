/**
 * Peleas, parte 3 ("La llegada"): el director puro (señales, salida, rugido, gestos por valentía) y el cuadro de la
 * vista (`llegadaDe`): quién reacciona y cómo, lo que cuesta el polvo en cada detalle y que en avance rápido no haya
 * nada. Solo vista: la partida no se toca (lo prueba src/client/llegada-vista.test.ts).
 */
import { describe, expect, it } from "vitest";
import {
  DEMO_CICLO, DEMO_LLEGA, FIN, PROB_CERCA, PROB_SUELTO, QUIETO, RANURA, REACCIONA, RUGE_DESDE, RUGE_HASTA, VENTANA,
  gestoDe, miraEn, poseGesto, pulsoDemo, pulsoEn, reaccionEn, salidaEn, seVe,
} from "./llegada";
import { CAMPOS, type PoseP } from "./pelea";
import { llegada, llegadaDe, POLVO_MAX } from "./modelos/llegada";
import type { ColonoVista, Detalle, FotoModelos } from "./modelos/api";
import type { LlegadaTres } from "../client/llegada-vista";

describe("peleas, parte 3: el director de la llegada", () => {
  it("cada valentía tiene su gesto", () => {
    expect(gestoDe(100)).toBe("planta");
    expect(gestoDe(70)).toBe("planta");
    expect(gestoDe(69)).toBe("mira");
    expect(gestoDe(45)).toBe("mira");
    expect(gestoDe(44)).toBe("retrocede");
    expect(gestoDe(25)).toBe("retrocede");
    expect(gestoDe(24)).toBe("cubre");
    expect(gestoDe(0)).toBe("cubre");
  });

  it("los temblores: sueltos en la ronda, juntos y fuertes en las horas antes de la pasada; siempre los mismos", () => {
    const puede = 100 * RANURA;
    const cuenta = (t0: number, t1: number) => {
      const vistos = new Set<number>();
      let fmax = 0;
      for (let T = t0; T < t1; T++) {
        const p = pulsoEn(4, puede, T);
        if (!p) continue;
        vistos.add(p.inicio);
        fmax = Math.max(fmax, p.fuerza);
        expect(T - p.inicio).toBeGreaterThanOrEqual(0);
        expect(pulsoEn(4, puede, T)).toEqual(p);
      }
      return { n: vistos.size, fmax };
    };
    const lejos = cuenta(0, puede - VENTANA - RANURA), cerca = cuenta(puede - VENTANA / 4, puede);
    const ranurasLejos = (puede - VENTANA - RANURA) / RANURA;
    expect(lejos.n).toBeLessThan(ranurasLejos * (PROB_SUELTO * 3) / 100);
    expect(lejos.fmax).toBeLessThan(0.45);
    expect(cerca.n).toBeGreaterThanOrEqual(Math.floor(((VENTANA / 4 / RANURA) * PROB_CERCA) / 200));
    expect(cerca.fmax).toBeGreaterThan(0.75);
  });

  it("sale de la tierra, ruge y la onda se abre; todo dentro de la llegada", () => {
    let antes = -1;
    for (let dt = 0; dt <= FIN; dt++) {
      const s = salidaEn(dt);
      expect(s.sube).toBeGreaterThanOrEqual(antes);
      antes = s.sube;
      expect(s.sube).toBeGreaterThan(0); // asoma desde el primer tick (la carta pausa ahí)
      if (dt < RUGE_DESDE || dt > RUGE_HASTA) expect(s.ruge).toBe(0);
    }
    expect(salidaEn(0).sube).toBeLessThan(0.5);
    expect(salidaEn(RUGE_DESDE).sube).toBe(1);
    expect(Math.max(...Array.from({ length: 20 }, (_, k) => salidaEn(RUGE_DESDE + k).ruge))).toBe(1);
  });

  it("cada uno reacciona después del rugido, unos segundos, y vuelve a lo suyo", () => {
    for (let quien = 0; quien < 40; quien++) {
      expect(reaccionEn(REACCIONA - 1, quien).w).toBe(0);
      expect(reaccionEn(FIN, quien).w).toBe(0);
      expect(reaccionEn(FIN - 1, quien).paso).toBeLessThan(0.1);
      expect(reaccionEn(50, quien).w).toBe(1);
      expect(miraEn(0, quien)).toBe(0);
      expect(miraEn(40, quien)).toBe(0);
    }
  });

  it("la pose de cada gesto: sin peso es la de pie; con peso, finita y distinta", () => {
    const p: PoseP = { ...QUIETO };
    for (const g of ["mira", "planta", "retrocede", "cubre"] as const) {
      poseGesto(g, 0, 1.3, 0.2, p);
      for (const c of CAMPOS) expect(p[c]).toBeCloseTo(QUIETO[c], 1);
      poseGesto(g, 1, 1.3, 0.2, p);
      for (const c of CAMPOS) expect(Number.isFinite(p[c])).toBe(true);
      expect(CAMPOS.some((c) => Math.abs(p[c] - QUIETO[c]) > 0.15), g).toBe(true);
    }
  });

  it("a 1×, 2× y 4× se ve; en avance rápido no", () => {
    expect(seVe(10, false)).toBe(true);
    expect(seVe(40, false)).toBe(true);
    expect(seVe(80, false)).toBe(false);
    expect(seVe(10, true)).toBe(false);
  });

  it("la demo: temblores antes de que salga, ninguno después", () => {
    let antes = 0;
    for (let T = 0; T < DEMO_CICLO; T++) {
      const p = pulsoDemo(T);
      if (T < DEMO_LLEGA - 40) { if (p) antes++; } else if (T >= DEMO_LLEGA + 40) expect(p).toBeNull();
    }
    expect(antes).toBeGreaterThan(0);
  });
});

// ------------------------------------------------------------------------------------------------ el cuadro

const colono = (id: number, x: number, y: number, z = 0, act = 0): ColonoVista => ({ id, person: id, x, y, z, yaw: 0, act, flags: 0, gear: 0, mood: 0, hunger: 0 });
let reloj = 1000;
function foto(ll: LlegadaTres | undefined, colonos: ColonoVista[], tick: number, d: Detalle = "bajo", o: { tps?: number; avance?: boolean; corte?: number } = {}): FotoModelos {
  const snap = {
    tick, paused: true, ticksPerSecond: o.tps ?? 10, fastForward: o.avance ?? false, llegada3d: ll,
    criaturas: { grandes: [{ id: 3, tamano: "grande", vida: "ronda", cuerpo: "mole", local: { x: 20, y: 20, z: 0, yaw: 0 } }] },
  };
  reloj += 16;
  return { snap, tres: null, mapa: null, corte: o.corte ?? 0, hasta: 3, colonos, animales: [], ahora: reloj, noche: 0, detalle: d } as unknown as FotoModelos;
}

describe("peleas, parte 3: el cuadro de la llegada", () => {
  // Cuatro enanos cerca de la Grande (su centro en 21, 21), uno por gesto, y uno lejos.
  const cerca = [colono(1, 24, 21), colono(2, 18, 21), colono(3, 21, 25), colono(4, 21, 17)];
  const lejos = colono(5, 60, 60);
  const llega = (desde: number): LlegadaTres => ({ grande: 3, fase: "llegada", desde, puede: -1, borde: [62, 31], valor: [1, 90, 2, 50, 3, 30, 4, 5, 5, 90] });

  it("sin llegada no hay nada", () => {
    const lf = llegadaDe(foto(undefined, cerca, 100));
    expect(lf.actores.size + lf.polvo.length + lf.pajaros.length + lf.ondas.length).toBe(0);
    expect(lf.grande).toBeNull();
  });

  it("al rugir, cada uno cerca hace su gesto (quien retrocede se aleja; quien se cubre da la espalda); el lejano, nada", () => {
    const lf = llegadaDe(foto(llega(0), [...cerca, lejos], 50));
    expect(lf.grande?.sube).toBe(1);
    expect(lf.actores.has(5)).toBe(false);
    for (const id of [1, 2, 3, 4]) expect(lf.actores.has(id), `enano ${id}`).toBe(true);
    const planta = lf.actores.get(1)!, retro = lf.actores.get(3)!, cubre = lf.actores.get(4)!;
    expect(planta.pose.aI).toBeLessThan(-0.5); // en guardia
    expect(Math.hypot(retro.ox, retro.oz)).toBeGreaterThan(0.3); // se fue para atrás
    expect(retro.oz).toBeGreaterThan(0); // lejos de la Grande (que está hacia −Z)
    expect(cubre.pose.aD).toBeLessThan(-2); // los brazos sobre la cabeza
    expect(cubre.pose.dy).toBeLessThan(-0.05);
    // De cara a la Grande (+X de 24 → la Grande en −X): rumbo ≈ −π/2.
    expect(Math.abs(Math.atan2(Math.sin(planta.yaw + Math.PI / 2), Math.cos(planta.yaw + Math.PI / 2)))).toBeLessThan(0.3);
  });

  it("pasada la llegada, nadie hace nada; en avance rápido tampoco", () => {
    expect(llegadaDe(foto(llega(0), cerca, FIN + 5)).actores.size).toBe(0);
    const rapido = llegadaDe(foto(llega(0), cerca, 50, "bajo", { tps: 80 }));
    expect(rapido.actores.size + rapido.polvo.length).toBe(0);
    expect(llegadaDe(foto(llega(0), cerca, 50, "bajo", { avance: true })).actores.size).toBe(0);
  });

  it("el polvo nunca pasa del tope del detalle y lo emitido cabe en sus partes", () => {
    // Una ronda a punto de entrar: buscar un temblor fuerte.
    const puede = 5000;
    let T = puede - 200;
    for (;; T++) {
      const p = pulsoEn(3, puede, T);
      if (p && p.fuerza > 0.8 && T - p.inicio === 4) break;
    }
    const ronda: LlegadaTres = { grande: 3, fase: "ronda", desde: 0, puede, borde: [62, 31], valor: [] };
    const muchos = Array.from({ length: 40 }, (_, k) => colono(100 + k, 10 + (k % 8) * 3, 10 + Math.floor(k / 8) * 3));
    for (const d of ["alto", "bajo", "minimo"] as const) {
      for (const [ll, tick] of [[ronda, T], [llega(0), 8], [llega(0), 30]] as const) {
        const f = foto(ll, muchos, tick, d);
        const lf = llegadaDe(f);
        expect(lf.polvo.length / 5).toBeLessThanOrEqual(POLVO_MAX[d]);
        const ps = llegada.partes(d), cuenta = new Map<number, number>();
        llegada.instancias(f, (p, X, Y, Z, g = 0, e = 1) => {
          cuenta.set(p, (cuenta.get(p) ?? 0) + 1);
          for (const v of [X, Y, Z, g, ...(typeof e === "number" ? [e] : e)]) expect(Number.isFinite(v)).toBe(true);
        });
        for (const [p, n] of cuenta) expect(n).toBeLessThanOrEqual(ps[p].max);
      }
    }
    // En el temblor fuerte se paran a mirar y (arriba) se van los pájaros; abajo, sin pájaros.
    const arriba = llegadaDe(foto(ronda, muchos, T, "bajo"));
    expect(arriba.polvo.length).toBeGreaterThan(0);
    const T2 = T + 6;
    const mirando = llegadaDe(foto(ronda, muchos, T2, "bajo"));
    expect(mirando.actores.size).toBeGreaterThan(0);
    expect(mirando.pajaros.length).toBeGreaterThan(0);
    const hondo = llegadaDe(foto(ronda, muchos.map((c) => ({ ...c, z: 2 })), T2, "bajo", { corte: 2 }));
    expect(hondo.pajaros.length).toBe(0);
  });
});
