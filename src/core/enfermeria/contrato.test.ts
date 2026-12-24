/**
 * Tramo EZ0 de "Enfermería y zonas": el contrato. Que la enfermería nula dé lo de hoy (y que la herida de muerte no
 * mate), que las cuentas puras de E5 y E6 cumplan la tabla del diseño, que los textos estén completos y quepan, que la
 * dificultad deje apagada la muerte por desatención en clásico, y que los nombres reservados no los use nadie todavía.
 */
import { describe, expect, it } from "vitest";
import {
  BLOQUES_ENFERMERIA, CLASES_HERIDA, ENFERMERIA_NULA, FLUJOS_ENFERMERIA, GRADOS_ATENCION, MALES, ORDEN_TRIAGE, PIDE, PUNTOS, TRATAMIENTOS,
  gradoDe, riesgoComplica, riesgoFiebre, riesgoHeridaMuerte, sumarAtencion,
} from "./api";
import { BLOQUES_ZONAS, DESTINOS, ZONAS_K, ZONAS_MAX, RECTS_MAX, ZONAS_NULA } from "../zonas/api";
import * as TXT from "../../content/enfermeria";
import { ZONA_DEF, DESTINO_DEF, ZONAS_UI, ZONAS_LINEA } from "../../content/zonas";
import { LIMITES } from "../../content/types";
import { DIFICULTADES, dificultadDe } from "../../content/dificultad";
import { OBJ_CURA, OBJ_TUMBA } from "../systems/vista";
import { Sim } from "../sim";
import { registerSystems, systemsState } from "../systems";
import { enfermeriaOf } from ".";
import { checkSaveResume, worldCase } from "../testing/guardado";
import { stateHash } from "../hash";
import { liveSerialize } from "../vivo";
import { TICKS_PER_DAY } from "../calendar";

const cabe = (s: string, n: number, que: string) => {
  expect(s.trim().length, que).toBeGreaterThan(0);
  expect(s.length, `${que}: «${s}»`).toBeLessThanOrEqual(n);
};

describe("EZ0 · la enfermería nula", () => {
  it("nadie atendido, la herida de muerte no mata y queda la secuela propuesta", () => {
    expect(ENFERMERIA_NULA.atencion(3)).toBeNull();
    expect(ENFERMERIA_NULA.desenlace(3, "un hacha", 30)).toEqual({ muere: false, secuela: null, causa: [] });
    expect(ENFERMERIA_NULA.desenlace(3, "un hacha", 30, "cojera")).toEqual({ muere: false, secuela: "cojera", causa: [] });
    expect(ENFERMERIA_NULA.secuelaDe(3, "mano torpe")).toBe("mano torpe");
    expect(Object.isFrozen(ENFERMERIA_NULA)).toBe(true);
    expect([ZONAS_NULA.zonaEn(5), ZONAS_NULA.destinoDe(5), ZONAS_NULA.version()]).toEqual([null, null, 0]);
  });

  it("st.enfermeria es la nula sin enfermería, y la de enfermeriaOf con ella (E1)", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 2026, colonists: 5 });
    registerSystems(sim, { enfermeria: false });
    expect(systemsState(sim)!.enfermeria).toBe(ENFERMERIA_NULA);
    const con = new Sim({ w: 32, h: 32, d: 3, seed: 2026, colonists: 5 });
    registerSystems(con);
    expect(systemsState(con)!.enfermeria).toBe(enfermeriaOf(con)!.hook);
  });

  it("el gancho no entra en el hash ni en el estado vivo (cambiarlo no cambia nada)", () => {
    const corre = (otro: boolean) => {
      const sim = new Sim({ w: 32, h: 32, d: 3, seed: 2026, colonists: 5 });
      registerSystems(sim);
      if (otro) systemsState(sim)!.enfermeria = { ...ENFERMERIA_NULA, atencion: () => null };
      for (let t = 0; t < 600; t++) sim.step();
      return { h: stateHash(sim), v: new Uint8Array(liveSerialize(sim)) };
    };
    const a = corre(false);
    const b = corre(true);
    expect(b.h).toBe(a.h);
    expect(b.v).toEqual(a.v);
  });

  it("guardar a mitad y seguir = no guardar (con el gancho en st)", () => {
    const r = checkSaveResume(worldCase(2026, 1200, [601], 10));
    expect(r.diverged).toBeNull();
    expect(systemsState(r.reference)!.enfermeria).toBe(enfermeriaOf(r.reference)!.hook);
  }, 120_000);
});

describe("EZ0 · cuentas puras (E5, E6 y la tabla de la muerte)", () => {
  it("grados: torpe < 30, sencilla 30–54, buena 55–79, de maestro ≥ 80", () => {
    expect([0, 29, 30, 54, 55, 79, 80, 100].map(gradoDe)).toEqual(["torpe", "torpe", "sencilla", "sencilla", "buena", "buena", "maestro", "maestro"]);
  });

  it("la suma respeta los topes y la suerte mueve como mucho un grado", () => {
    expect(sumarAtencion({ mano: 99, saber: 99, lugar: 99, remedio: 99, animo: 0, suerte: 99 })).toBe(100);
    expect(sumarAtencion({ mano: 0, saber: 0, lugar: 0, remedio: 0, animo: -50, suerte: -99 })).toBe(0);
    expect(PUNTOS.mano + PUNTOS.saber + PUNTOS.lugar + PUNTOS.remedio).toBe(100);
    expect(PUNTOS.cama + PUNTOS.agua + PUNTOS.luz + PUNTOS.limpio).toBe(PUNTOS.lugar);
    const gi = (x: number) => GRADOS_ATENCION.findIndex((g) => g.g === gradoDe(x));
    for (let b = 0; b <= 100; b++)
      for (let s = -PUNTOS.suerte; s <= PUNTOS.suerte; s++) {
        const p = { mano: Math.min(40, b), saber: 0, lugar: 0, remedio: 0, animo: 0, suerte: 0 };
        p.saber = Math.min(15, Math.max(0, b - 40));
        p.lugar = Math.min(25, Math.max(0, b - 55));
        p.remedio = Math.min(20, Math.max(0, b - 80));
        expect(sumarAtencion(p)).toBe(b);
        expect(Math.abs(gi(sumarAtencion({ ...p, suerte: s })) - gi(b)), `${b} ${s}`).toBeLessThanOrEqual(1);
      }
  });

  it("riesgos: sin atención como hoy; con más atención nunca sube; pisos de la tabla", () => {
    expect(riesgoComplica(30, null)).toBe(30);
    expect(riesgoComplica(30, 0)).toBe(30);
    expect(riesgoComplica(30, 100)).toBe(0);
    expect(riesgoFiebre(0, false, 10)).toBe(45);
    expect(riesgoFiebre(0, true, 10)).toBe(60);
    expect(riesgoFiebre(100, false, 10)).toBe(10);
    expect(riesgoFiebre(100, false, 20)).toBe(20);
    expect(riesgoHeridaMuerte(0)).toBe(60);
    expect(riesgoHeridaMuerte(100)).toBe(10);
    expect(riesgoHeridaMuerte(200)).toBe(10);
    for (let a = 1; a <= 100; a++) {
      expect(riesgoComplica(40, a)).toBeLessThanOrEqual(riesgoComplica(40, a - 1));
      expect(riesgoFiebre(a, false, 0)).toBeLessThanOrEqual(riesgoFiebre(a - 1, false, 0));
      expect(riesgoHeridaMuerte(a)).toBeLessThanOrEqual(riesgoHeridaMuerte(a - 1));
      expect(riesgoHeridaMuerte(a)).toBeGreaterThanOrEqual(5);
    }
  });

  it("cada clase pide un tratamiento que existe; el triage tiene sus cuatro tramos", () => {
    for (const c of CLASES_HERIDA) expect(TRATAMIENTOS, c).toContain(PIDE[c]);
    expect(ORDEN_TRIAGE).toEqual(["muerte", "fiebre", "grave", "leve"]);
  });
});

describe("EZ0 · textos base", () => {
  it("la enfermería: completos y dentro de LIMITES", () => {
    for (const c of CLASES_HERIDA) {
      cabe(TXT.CLASE_NOMBRE[c], LIMITES.titulo, c);
      cabe(TXT.CLASE_PIDE[c], LIMITES.causa, c);
    }
    for (const g of GRADOS_ATENCION) cabe(TXT.GRADO_NOMBRE[g.g], LIMITES.opcion, g.g);
    for (const t of TRATAMIENTOS) cabe(TXT.HECHO[t], LIMITES.opcion, t);
    for (const m of MALES) {
      cabe(TXT.MAL_NOMBRE[m], LIMITES.titulo, m);
      cabe(TXT.MAL_CAUSA[m], LIMITES.causa, m);
    }
    for (const t of ORDEN_TRIAGE) cabe(TXT.TRIAGE[t], LIMITES.causa, t);
    const lineas = [
      ...Object.values(TXT.CAUSA_ATENCION), ...Object.values(TXT.FALTO), ...Object.values(TXT.RIESGO), ...Object.values(TXT.MOMENTO), ...Object.values(TXT.NOMBRE),
      TXT.LINEA_ATENCION, TXT.LINEA_ATENCION_NADA, TXT.SIN_ATENDER, TXT.SIN_ATENDER_HOY, TXT.PIDE_RINCON, TXT.TRIAGE.lugar, TXT.TRIAGE.grupo,
      TXT.CARTA_MUERTE.hirio, TXT.CARTA_MUERTE.hizo, TXT.CARTA_MUERTE.nadie, TXT.CARTA_MUERTE.falto, TXT.CARTA_MUERTE.antes,
    ];
    for (const s of lineas) cabe(s, LIMITES.causa, "línea");
    cabe(TXT.TRIAGE.primero, LIMITES.opcion, "primero");
    cabe(TXT.CARTA_MUERTE.titulo, LIMITES.titulo, "título");
    cabe(TXT.CARTA_HERIDA_MUERTE.titulo, LIMITES.titulo, "título");
    cabe(TXT.CARTA_HERIDA_MUERTE.texto, LIMITES.texto, "texto");
  });

  it("las zonas: cada zona y destino con nombre, ícono, color y ayuda que caben", () => {
    for (const [k, d] of [...ZONAS_K.map((k) => [k, ZONA_DEF[k]] as const), ...DESTINOS.map((k) => [k, DESTINO_DEF[k]] as const)]) {
      cabe(d.nombre, LIMITES.opcion, k);
      cabe(d.icono, 4, k);
      cabe(d.ayuda, LIMITES.causa, k);
      expect(d.color, k).toBeGreaterThanOrEqual(0);
      expect(d.color, k).toBeLessThanOrEqual(0xffffff);
    }
    for (const s of Object.values(ZONAS_UI)) cabe(s, LIMITES.causa, "ui");
    for (const s of Object.values(ZONAS_LINEA)) cabe(s, LIMITES.causa, "línea");
    expect(ZONAS_MAX).toBe(64);
    expect(RECTS_MAX).toBe(8);
  });

  it("los textos son propios: ningún nombre de los juegos de referencia", () => {
    const todo = JSON.stringify([TXT, ZONA_DEF, DESTINO_DEF, ZONAS_UI, ZONAS_LINEA]).toLowerCase();
    for (const w of ["traction", "tracción", "bone doctor", "glitterworld", "herbal", "medicine", "rimworld", "dwarf"]) expect(todo).not.toContain(w);
  });
});

describe("EZ0 · dificultad y vista", () => {
  it("la muerte por desatención: calmo no, clásico sí con 24 horas (pregunta 17, David 2026-12-24), caótico sí", () => {
    expect([dificultadDe("calmo"), dificultadDe("clasico"), dificultadDe("caotico")].map((d) => d.muerteDesatencion)).toEqual([false, true, true]);
    expect(dificultadDe("clasico").muerteAvisoMin).toBe(24);
    for (const d of DIFICULTADES) expect(typeof d.muerteDesatencion, d.id).toBe("boolean");
  });

  it("OBJ_CURA va después del último objeto (lo pone la enfermería E1)", () => {
    expect(OBJ_CURA).toBe(OBJ_TUMBA + 1);
  });
});

describe("EZ0 · nombres reservados (nada corre todavía)", () => {
  const RESERVADOS = { bloques: [...BLOQUES_ENFERMERIA, ...BLOQUES_ZONAS], flujos: [...FLUJOS_ENFERMERIA] };

  it("son los del diseño", () => {
    expect([...RESERVADOS.bloques].sort()).toEqual(["enfermeria", "zonas"]);
    expect([...RESERVADOS.flujos]).toEqual(["enfermeria"]);
  });

  it("una partida sin enfermería (E1 apagada) no crea esos bloques ni esos flujos, ni pone el rincón", () => {
    const c = worldCase(2026, 0, []);
    const sim = new Sim(c.sim);
    registerSystems(sim, { ...c.register, enfermeria: false });
    const st = c.newState?.();
    for (let t = 0; t < 12 * TICKS_PER_DAY; t++) {
      if (sim.tick % TICKS_PER_DAY === 0) c.daily?.(sim, st);
      sim.step();
    }
    const bloques = [...sim.saveHooks.keys()];
    expect(bloques.length).toBeGreaterThan(10);
    for (const b of RESERVADOS.bloques) expect(bloques, b).not.toContain(b);
    for (const f of RESERVADOS.flujos) expect([...sim.rngs.keys()], f).not.toContain(f);
    expect(systemsState(sim)!.enfermeria).toBe(ENFERMERIA_NULA);
  }, 120_000);
});
