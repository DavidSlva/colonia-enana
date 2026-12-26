/**
 * Peleas, parte 5 ("Caza, fieras chicas y riñas"): el director puro. El tiro toca justo en el tick de la partida; la
 * presa que cae queda tendida hasta que la cargan; la fiera toca al enano cuando él reacciona; la riña pone el golpe de
 * verdad en su momento y alguien los separa; a 2× todo dura el doble de ticks (lo mismo en segundos), a 4× va corto y
 * en avance rápido no se ve.
 */
import { describe, expect, it } from "vitest";
import { ACCION, GUARDIA, ticksDe, type PoseP } from "./pelea";
import {
  ALZA, CAE_T, DEMO_CASOS, FIERA_FIN, LLEGA, QUIETO, RINA, RINA_CORTA, TOCA, VA, VUELO, VUELVE, accionTiro, atacadoEn, cazadorEn, cortaDe,
  escala, fieraEn, presaEn, rinaEn, seVe, vueloEn,
} from "./caza";
import { escenaDemo } from "./modelos/caza";

const p = (): PoseP => ({ ...QUIETO });

describe("caza", () => {
  it("se ve a 1×, 2× y 4×; corta a 4× o con el ajuste; nada en avance rápido", () => {
    expect(seVe(10, false)).toBe(true);
    expect(seVe(40, false)).toBe(true);
    expect(seVe(80, false)).toBe(false);
    expect(seVe(10, true)).toBe(false);
    expect(cortaDe(10, false)).toBe(false);
    expect(cortaDe(20, false)).toBe(false);
    expect(cortaDe(40, false)).toBe(true);
    expect(cortaDe(10, true)).toBe(true);
    expect(escala(20)).toBe(2);
  });

  it("el cazador apunta, tira justo en el tick del tiro, va, se arrodilla, carga y vuelve", () => {
    const Tc = 100;
    for (const arma of ["lanza", "honda", "piedra"] as const) {
      const acc = accionTiro(arma);
      const dur = ticksDe(acc, 10);
      const t0 = Tc - ACCION[acc].en * dur;
      expect(cazadorEn(t0 - 1, Tc, arma, true, 10, false, 0, 0, p()).fase).toBe("apunta");
      expect(cazadorEn(Tc, Tc, arma, true, 10, false, 0, 0, p()).fase).toBe("tira");
      expect(cazadorEn(Tc, Tc, arma, true, 10, false, 0, 0, p()).sinPresa).toBe(true);
    }
    const fase = (T: number) => cazadorEn(T, Tc, "lanza", true, 10, false, 0, 0, p());
    const tendida = Tc + VUELO + CAE_T;
    expect(fase(tendida + (VA + LLEGA) / 2).fase).toBe("va");
    expect(fase(tendida + (VA + LLEGA) / 2).anda).toBe(true);
    expect(fase(tendida + LLEGA + 5).fase).toBe("arrodilla");
    expect(fase(tendida + LLEGA + 5).sinPresa).toBe(true);
    expect(fase(tendida + ALZA + 4).fase).toBe("vuelve");
    expect(fase(tendida + ALZA + 4).sinPresa).toBe(false);
    expect(fase(tendida + VUELVE + 1).fase).toBe("fin");
    // La lanza tirada no está en la mano hasta que vuelve con la presa.
    expect(fase(Tc + 1).sinArma).toBe(true);
    expect(fase(tendida + ALZA + 4).sinArma).toBe(false);
    // A 2× lo mismo, al doble de ticks.
    expect(cazadorEn(Tc + 2 * (VUELO + CAE_T + LLEGA + 5), Tc, "lanza", true, 20, false, 0, 0, p()).fase).toBe("arrodilla");
    // Corto: no camina hasta ella.
    for (let T = Tc; T < Tc + 80; T++) expect(cazadorEn(T, Tc, "lanza", true, 40, true, 0, 0, p()).anda).toBe(false);
    // Falló: vuelve a estar de pie, sin ir a ninguna parte.
    const f = cazadorEn(Tc + 30, Tc, "lanza", false, 10, false, 0, 0, p());
    expect(f.fase).toBe("fin");
    expect(f.w).toBe(0);
  });

  it("lo tirado vuela VUELO ticks desde el tiro y la presa cae de lado al llegar", () => {
    expect(vueloEn(99, 100, 10)).toBe(-1);
    expect(vueloEn(100 + VUELO / 2, 100, 10)).toBeCloseTo(0.5);
    expect(vueloEn(100 + VUELO + 1, 100, 10)).toBe(-1);
    expect(presaEn(100 + VUELO, 100, true, 10, false).ladea).toBe(0);
    expect(presaEn(100 + VUELO + CAE_T, 100, true, 10, false).ladea).toBe(1);
    expect(presaEn(100 + VUELO + CAE_T + ALZA - 1, 100, true, 10, false).ve).toBe(true);
    expect(presaEn(100 + VUELO + CAE_T + ALZA + 1, 100, true, 10, false).ve).toBe(false);
    // La herida da un respingo y sigue (la partida la hace huir).
    expect(presaEn(100 + VUELO + 3, 100, false, 10, false).respingo).toBeGreaterThan(0.5);
    expect(presaEn(100 + VUELO + 3, 100, false, 10, false).ladea).toBe(0);
  });
});

describe("fieras", () => {
  it("la fiera se agacha, salta y toca en TOCA; el enano reacciona en ese tick y vuelve", () => {
    expect(fieraEn(100 + 1, 100, 10).agacha).toBeGreaterThan(0);
    expect(fieraEn(100 + TOCA, 100, 10).avance).toBeCloseTo(1);
    expect(fieraEn(100 + 30, 100, 10).avance).toBe(0);
    const g = p();
    atacadoEn(100 + TOCA + 7, 100, "grave", 10, g);
    expect(g.pI).toBeLessThan(-0.8); // de rodillas
    const e = p();
    atacadoEn(100 + TOCA, 100, "esquiva", 10, e);
    expect(e.dx).toBeLessThan(-0.2); // se hace a un lado
    expect(atacadoEn(100 + FIERA_FIN + 1, 100, "leve", 10, p())).toBeNull();
    expect(atacadoEn(100 + FIERA_FIN * 2 - 1, 100, "leve", 20, p())).not.toBeNull();
  });
});

describe("riñas", () => {
  it("se juntan, el golpe de verdad entra en RINA.golpe, llega quien separa y se apartan", () => {
    const a = p(), b = p();
    const r0 = rinaEn(100 + RINA.encara, 100, "grave", 10, false, 0, 0, 0, a);
    expect(r0.junta).toBeCloseTo(1);
    expect(r0.separa).toBe(-1);
    rinaEn(100 + RINA.golpe + 7, 100, "grave", 10, false, 1, 0, 0, b);
    expect(b.pI).toBeLessThan(-0.8); // el que recibe, de rodillas
    expect(rinaEn(100 + RINA.llega + 1, 100, "grave", 10, false, 0, 0, 0, p()).separa).toBe(1);
    expect(rinaEn(100 + RINA.aparta, 100, "grave", 10, false, 0, 0, 0, p()).aparta).toBeGreaterThan(0.9);
    expect(rinaEn(100 + RINA.fin + 1, 100, "grave", 10, false, 0, 0, 0, p()).fin).toBe(true);
    // Muerte: el que recibe queda tendido hasta el final (después lo dibuja la partida, muerto).
    const m = p();
    rinaEn(100 + RINA.fin - 1, 100, "muerte", 10, false, 1, 0, 0, m);
    expect(m.cae).toBeLessThan(-1.2);
    // Corto: solo el golpe, sin quien separa.
    for (let T = 100; T < 100 + RINA_CORTA.fin * 4; T++) expect(rinaEn(T, 100, "leve", 40, true, 0, 0, 0, p()).separa).toBe(-1);
    // A 2× lo mismo al doble de ticks.
    expect(rinaEn(100 + 2 * (RINA.llega + 1), 100, "leve", 20, false, 0, 0, 0, p()).separa).toBe(1);
  });

  it("el que pega tira el puñetazo en el golpe de verdad", () => {
    const a = p();
    const dur = ticksDe("punio", 10);
    rinaEn(100 + RINA.golpe, 100, "leve", 10, false, 0, 0, 0, a);
    expect(a.aD).toBeLessThan(GUARDIA.aD - 0.5);
    void dur;
  });
});

describe("demo", () => {
  it("cada caso de la demo manda lo suyo en su ciclo", () => {
    const hay = (caso: keyof typeof DEMO_CASOS, campo: "acechan" | "tiros" | "ataques" | "rinas") => {
      for (let q = 0; q < DEMO_CASOS[caso]; q++) if (escenaDemo(caso, 10, 10, 0, q).c3[campo].length) return true;
      return false;
    };
    expect(hay("caza", "acechan")).toBe(true);
    expect(hay("caza", "tiros")).toBe(true);
    expect(hay("honda", "tiros")).toBe(true);
    expect(hay("fiera", "ataques")).toBe(true);
    expect(hay("rina", "rinas")).toBe(true);
    expect(escenaDemo("ganado", 10, 10, 0, 40).animales.length).toBe(4);
  });
});
