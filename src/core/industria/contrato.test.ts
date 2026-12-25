/**
 * Fase 11, tramo 11·0: el contrato de las eras 7 a 9. Que los saberes nuevos estén al final de `SABER_FUTURO` y nadie
 * los use, que los nombres reservados (bloques, flujos, objetos, marcas) no los tome nadie hoy, que consultar los
 * ganchos no cambie la partida (mismo `stateHash`), que los ganchos vacíos den lo de siempre y las funciones puras.
 */
import { describe, expect, it } from "vitest";
import {
  ERAS_INDUSTRIA, ERA_INDICE_INDUSTRIA, ERA_DE_SABER_INDUSTRIA, TRAMOS_INDUSTRIA, BLOQUES_INDUSTRIA, FLUJOS_INDUSTRIA,
  OBJ_INDUSTRIA, OBJ_INDUSTRIA_DESDE, OBJ_INDUSTRIA_HASTA, OBJ_INDUSTRIA_TRAMO, MARCA_INDUSTRIA, MARCA_INDUSTRIA_DESDE,
  MARCA_INDUSTRIA_HASTA, CIUDADES_TOPE_INDUSTRIA, HECHOS_INDUSTRIA, presionHora, PRESION_SILBA, fuerzaGranRueda, humoBarrio,
  HUMO_CIELO_NEGRO, suciedadDia, suciedadBebida, rayoDeDinamo, repartoRayo, acumuladorDia, ACUMULADOR_GUARDA_PCT, barrioDe,
  servicioLlega, diasViaje, precioUnido, ganasRevuelta, aireHora, airePct, ALIENTOS_CASILLA, aguaCerradaDia, potenciaPorEnano,
  ganchosIndustria, potenciaDe, luzEn, suciedadDe, aireEn, estatutoConquista, medirPruebaIndustria, publicarIndustria,
  oirIndustria, type CalderaHora, type EventoIndustria,
} from "./api";
import { BLOQUES_EDADES, FLUJOS_EDADES, OBJ_EDADES_HASTA, MARCA_EDADES, ERA_INDICE } from "../edades/api";
import { INDUSTRIA_POR_DIFICULTAD, industriaDe, PASOS_INDUSTRIA, SABER_INDUSTRIA } from "../../content/industria";
import { DESCUBRIMIENTOS, SABER_FUTURO } from "../../content/saber";
import { ERAS } from "../saber/api";
import * as Vista from "../systems/vista";
import { TOPE_POR_ERA } from "../ciudades";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { worldCase } from "../testing/guardado";
import { stateHash } from "../hash";
import { TICKS_PER_DAY } from "../calendar";

const SABERES_F11 = SABER_FUTURO.filter((s) => s.tramo?.startsWith("11"));

describe("11·0 · los saberes de las eras 7 a 9 (datos sin abrir)", () => {
  it("salieron de SABER_FUTURO al final de DESCUBRIMIENTOS (eras jugables), con ids únicos y lo que piden existe", () => {
    // Eras jugables (2026-12-25, fila 11h): ya no son datos sin abrir; se indagan desde su era (lo del paso, una antes).
    expect(SABERES_F11.length).toBe(0);
    expect(SABER_INDUSTRIA.length).toBeGreaterThanOrEqual(25);
    const ult = DESCUBRIMIENTOS.slice(DESCUBRIMIENTOS.length - SABER_INDUSTRIA.length);
    expect(ult.map((d) => d.id)).toEqual(SABER_INDUSTRIA.map((s) => s.id));
    const hoy = new Set(DESCUBRIMIENTOS.map((d) => d.id));
    expect(hoy.size).toBe(DESCUBRIMIENTOS.length);
    for (const s of SABER_INDUSTRIA) {
      expect(SABER_FUTURO.some((f) => f.id === s.id), s.id).toBe(false);
      const d = DESCUBRIMIENTOS.find((x) => x.id === s.id)!;
      expect(d.era, s.id).toBe(ERA_DE_SABER_INDUSTRIA[s.era]);
      expect(TRAMOS_INDUSTRIA).toContain(s.tramo);
      // Las claves de la ficha que alguien lee (las otras, el tramo las mira por el id del saber: saber-eras.ts).
      for (const k of d.unlocks) expect(s.unlocks.includes(k) || k === s.id, `${s.id}: ${k}`).toBe(true);
      for (const r of s.requires ?? []) expect(hoy.has(r), `${s.id} pide ${r}`).toBe(true);
      expect(s.text.length, s.id).toBeLessThanOrEqual(120);
    }
  });

  it("las eras 7 a 9 están en ERAS (fila 11h) y siguen a las de la fase 10", () => {
    const ultimo = Math.max(...Object.values(ERA_INDICE));
    for (const e of ERAS_INDUSTRIA) expect((ERAS as readonly string[]).indexOf(e)).toBe(ERA_INDICE_INDUSTRIA[e]);
    ERAS_INDUSTRIA.forEach((e, k) => expect(ERA_INDICE_INDUSTRIA[e]).toBe(ultimo + 1 + k));
    for (const e of ERAS_INDUSTRIA) expect(TOPE_POR_ERA[ERA_INDICE_INDUSTRIA[e]]).toBe(CIUDADES_TOPE_INDUSTRIA);
  });

  it("los pasos de era: 3 o 4 pruebas, 2 o 3 formas, lo que piden existe y las crisis son de su era", () => {
    const todos = new Set([...DESCUBRIMIENTOS.map((d) => d.id), ...SABER_FUTURO.map((s) => s.id)]);
    ERAS_INDUSTRIA.forEach((e, k) => {
      const p = PASOS_INDUSTRIA[e];
      expect(p.pruebas.length).toBeGreaterThanOrEqual(3);
      expect(p.pruebas.length).toBeLessThanOrEqual(4);
      expect(p.formas.length).toBeGreaterThanOrEqual(2);
      expect(p.formas.length).toBeLessThanOrEqual(3);
      for (const pr of p.pruebas) {
        if (pr.medida.k === "saber") for (const id of pr.medida.ids) expect(todos.has(id), id).toBe(true);
        if (pr.medida.k === "gancho") expect(TRAMOS_INDUSTRIA).toContain(pr.medida.tramo);
      }
      for (const f of p.formas) for (const etapa of f.crisis) for (const c of etapa) expect(c.startsWith(`era${7 + k}_`), c).toBe(true);
      expect(p.pregunta.titulo.length).toBeLessThanOrEqual(32);
    });
  });
});

describe("11·0 · nombres reservados (nada corre todavía)", () => {
  it("objetos del 90 al 119, sin repetir, sin chocar con la fase 10 ni con vista.ts", () => {
    const ns = Object.values(OBJ_INDUSTRIA);
    expect(new Set(ns).size).toBe(ns.length);
    expect(OBJ_INDUSTRIA_DESDE).toBeGreaterThan(OBJ_EDADES_HASTA);
    const usados = Object.entries(Vista).filter(([k, v]) => k.startsWith("OBJ_") && typeof v === "number").map(([, v]) => v as number);
    for (const n of ns) {
      expect(n).toBeGreaterThanOrEqual(OBJ_INDUSTRIA_DESDE);
      expect(n).toBeLessThanOrEqual(OBJ_INDUSTRIA_HASTA);
      // Los del 11a, el 11c y el 11g ya los ponen src/core/vapor, src/core/rayo y src/core/sellado (OBJ_FUERA.push al final de vista.ts); los demás, todavía nadie.
      if (["11a", "11c", "11g"].includes(OBJ_INDUSTRIA_TRAMO[Object.entries(OBJ_INDUSTRIA).find(([, v]) => v === n)![0] as keyof typeof OBJ_INDUSTRIA])) expect(Vista.OBJ_FUERA).toContain(n);
      else expect(Vista.OBJ_FUERA).not.toContain(n);
      expect(usados).not.toContain(n);
    }
    expect(Object.keys(OBJ_INDUSTRIA_TRAMO).sort()).toEqual(Object.keys(OBJ_INDUSTRIA).sort());
  });

  it("marcas del 30 al 39, por encima de las de la fase 10", () => {
    const ns = Object.values(MARCA_INDUSTRIA);
    expect(new Set(ns).size).toBe(ns.length);
    for (const n of ns) {
      expect(n).toBeGreaterThanOrEqual(MARCA_INDUSTRIA_DESDE);
      expect(n).toBeLessThanOrEqual(MARCA_INDUSTRIA_HASTA);
      expect(Object.values(MARCA_EDADES)).not.toContain(n);
    }
    expect(MARCA_INDUSTRIA_DESDE).toBeGreaterThan(Math.max(...Object.values(MARCA_EDADES)));
  });

  it("bloques, flujos y hechos únicos y distintos de los de la fase 10", () => {
    expect(new Set(BLOQUES_INDUSTRIA).size).toBe(BLOQUES_INDUSTRIA.length);
    expect(new Set(FLUJOS_INDUSTRIA).size).toBe(FLUJOS_INDUSTRIA.length);
    expect(new Set(HECHOS_INDUSTRIA).size).toBe(HECHOS_INDUSTRIA.length);
    for (const b of BLOQUES_INDUSTRIA) expect(BLOQUES_EDADES as readonly string[]).not.toContain(b);
    for (const f of FLUJOS_INDUSTRIA) expect(FLUJOS_EDADES as readonly string[]).not.toContain(f);
  });

  it("una partida de hoy no crea ningún bloque ni flujo reservado, y consultar los ganchos no cambia su stateHash", () => {
    const correr = (consultar: boolean) => {
      const c = worldCase(2026, 0, []);
      const sim = new Sim(c.sim);
      // Con 11i instalado, lo publicado se oye (y crea su bloque: rarezas.test.ts); aquí se mide el contrato sin oyentes.
      registerSystems(sim, consultar ? { ...(c.register ?? {}), industriaRarezas: false } : c.register);
      const st = c.newState?.();
      for (let t = 0; t < 20 * TICKS_PER_DAY; t++) {
        if (sim.tick % TICKS_PER_DAY === 0) {
          c.daily?.(sim, st);
          if (consultar) {
            potenciaDe(sim); luzEn(sim, 0); suciedadDe(sim, 0); aireEn(sim, 0); estatutoConquista(sim, 1); medirPruebaIndustria(sim, "vapor_bestia");
            publicarIndustria(sim, { k: "caldera:silba", tick: sim.tick, persona: -1, casilla: 0, ciudad: 0, causa: "prueba" });
          }
        }
        sim.step();
      }
      return sim;
    };
    const a = correr(false);
    const bloques = [...a.saveHooks.keys()];
    const flujos = [...a.rngs.keys()];
    expect(bloques.length).toBeGreaterThan(10);
    for (const b of BLOQUES_INDUSTRIA) expect(bloques, b).not.toContain(b);
    for (const f of FLUJOS_INDUSTRIA) expect(flujos, f).not.toContain(f);
    const b = correr(true);
    expect(stateHash(b)).toBe(stateHash(a));
    // Nadie creó el registro de ganchos al consultar: sigue vacío y da lo de siempre.
    expect(potenciaDe(b)).toEqual({ n: 0, causa: "" });
  }, 240_000);
});

describe("11·0 · ganchos vacíos", () => {
  it("sin ganchos: sin potencia, sin red de luz, agua limpia, aire bueno, ciudades nuestras", () => {
    const a = {};
    expect(potenciaDe(a)).toEqual({ n: 0, causa: "" });
    expect(luzEn(a, 3)).toBeNull();
    expect(suciedadDe(a, 1)).toBe(0);
    expect(aireEn(a, 5)).toBe(100);
    expect(estatutoConquista(a, 2)).toBeNull();
    expect(medirPruebaIndustria(a, "rayo_dinamo")).toBeNull();
    expect(() => publicarIndustria(a, { k: "rayo:corte", tick: 1, persona: -1, casilla: 0, ciudad: 0, causa: "tormenta" })).not.toThrow();
  });

  it("cada partida tiene su registro; los ganchos dicen lo suyo y los oyentes oyen", () => {
    const a = {}, b = {};
    const g = ganchosIndustria(a);
    g.rayo = { luz: (barrio) => barrio !== 2 };
    g.sellado = { aire: () => 35 };
    g.potencia = { da: () => ({ n: 4, causa: "dos calderas" }) };
    g.pruebas.set("rayo_dinamo", () => ({ ok: true, linea: "El Barrio Alto tiene luz" }));
    expect(luzEn(a, 2)).toBe(false);
    expect(luzEn(a, 1)).toBe(true);
    expect(aireEn(a, 0)).toBe(35);
    expect(potenciaDe(a).n).toBe(4);
    expect(medirPruebaIndustria(a, "rayo_dinamo")?.ok).toBe(true);
    expect(luzEn(b, 2)).toBeNull();
    const oidos: string[] = [];
    oirIndustria(a, (e) => oidos.push(e.k));
    const e: EventoIndustria = { k: "caldera:revento", tick: 5, persona: 3, casilla: 9, ciudad: 0, causa: "la válvula estaba trabada" };
    publicarIndustria(a, e);
    publicarIndustria(b, e);
    expect(oidos).toEqual(["caldera:revento"]);
  });
});

describe("11·0 · funciones puras", () => {
  const caldera = (o: Partial<CalderaHora>): CalderaHora => ({ fuego: 2, saca: 10, agua: 80, valvula: "buena", oxido: 0, ensenado: true, ...o });

  it("la caldera: la válvula silba antes; sin ella revienta con su causa; nada al azar", () => {
    expect(presionHora(50, caldera({}))).toEqual({ p: 60, silba: false, revienta: false, causa: null });
    expect(presionHora(75, caldera({}))).toEqual({ p: PRESION_SILBA, silba: true, revienta: false, causa: null });
    expect(presionHora(95, caldera({ valvula: "trabada" })).causa).toBe("valvula_trabada");
    expect(presionHora(95, caldera({ valvula: "ninguna" })).causa).toBe("sin_valvula");
    expect(presionHora(90, caldera({ valvula: "ninguna", agua: 10 })).causa).toBe("poca_agua");
    expect(presionHora(80, caldera({ valvula: "trabada", oxido: 80 })).causa).toBe("oxido");
    expect(presionHora(90, caldera({ valvula: "ninguna", ensenado: false })).causa).toBe("fogonero_sin_ensenar");
    expect(presionHora(80, caldera({ valvula: "trabada", oxido: 80 }))).toEqual(presionHora(80, caldera({ valvula: "trabada", oxido: 80 })));
    expect(presionHora(10, caldera({ fuego: 0, saca: 30 })).p).toBe(0);
    expect(fuerzaGranRueda(100, false)).toBe(200);
    expect(fuerzaGranRueda(40, false)).toBe(0);
    expect(fuerzaGranRueda(100, true)).toBe(0);
  });

  it("humo y agua sucia", () => {
    expect(humoBarrio(0, 0, 0)).toBe(0);
    expect(humoBarrio(5, 0, 0)).toBe(60);
    expect(humoBarrio(5, 0, 0)).toBeGreaterThanOrEqual(HUMO_CIELO_NEGRO);
    expect(humoBarrio(5, 2, 3)).toBe(5);
    expect(humoBarrio(20, 0, 0)).toBe(100);
    expect(suciedadDia(40, 0, "rio")).toBe(25);
    expect(suciedadDia(40, 0, "charca")).toBe(38);
    expect(suciedadDia(40, 30, "acuifero")).toBe(0);
    expect(suciedadBebida(60, true)).toBe(30);
    expect(suciedadBebida(60, false)).toBe(60);
  });

  it("el rayo: la dinamo, el reparto por prioridad (se apaga entero lo menos importante) y el acumulador", () => {
    expect(rayoDeDinamo(100)).toBe(80);
    const r = repartoRayo(100, 0, [{ id: 1, pide: 60, prioridad: 1 }, { id: 2, pide: 50, prioridad: 3 }, { id: 3, pide: 40, prioridad: 0 }]);
    expect(r.encendidos).toEqual([2, 3]);
    expect(r.apagados).toEqual([1]);
    expect(r.sobrecarga).toBe(true);
    expect(r.guardado).toBe(Math.floor((10 * ACUMULADOR_GUARDA_PCT) / 100));
    const s = repartoRayo(100, 100, [{ id: 1, pide: 60, prioridad: 1 }, { id: 2, pide: 50, prioridad: 3 }]);
    expect(s.apagados).toEqual([]);
    expect(s.guardado).toBe(90);
    expect(repartoRayo(200, 0, [{ id: 1, pide: 50, prioridad: 2 }]).sobrecarga).toBe(false);
    expect(acumuladorDia(10)).toBe(8);
    expect(acumuladorDia(1)).toBe(0);
  });

  it("barrios, viajes y conquista", () => {
    expect(barrioDe(0, 0, 384)).toBe(0);
    expect(barrioDe(70, 0, 384)).toBe(1);
    expect(barrioDe(0, 70, 384)).toBe(6);
    expect(servicioLlega(0, 7, 384)).toBe(true);
    expect(servicioLlega(0, 2, 384)).toBe(false);
    expect(diasViaje(8, "camino")).toBe(8);
    expect(diasViaje(8, "tunel")).toBe(4);
    expect(diasViaje(8, "vapor")).toBe(2);
    expect(diasViaje(1, "vapor")).toBe(1);
    expect(precioUnido(10, 21)).toBe(15);
    const dura = ganasRevuelta(10, 0, true, 0, 0);
    const blanda = ganasRevuelta(10, 20, true, 0, 0);
    expect(dura).toBeGreaterThan(blanda);
    expect(ganasRevuelta(90, 10, false, 5, 5)).toBe(0);
    expect(ganasRevuelta(0, 0, true, 0, 0)).toBe(100);
  });

  it("aire y agua cerrados, potencia", () => {
    const cap = 20 * ALIENTOS_CASILLA;
    expect(aireHora(cap, 20, 10, 8)).toBe(cap - 2);
    expect(aireHora(5, 20, 10, 0)).toBe(0);
    expect(airePct(cap / 2, 20)).toBe(50);
    expect(airePct(0, 0)).toBe(100);
    expect(aguaCerradaDia(80, 20, 0)).toBe(78);
    expect(aguaCerradaDia(80, 20, 5)).toBe(83);
    expect(potenciaPorEnano(300, 100)).toBe(3);
    expect(potenciaPorEnano(300, 0)).toBe(0);
  });
});

describe("11·0 · la dificultad de las eras 7 a 9", () => {
  it("sube de calmo a desquiciado; lo invisible siempre avisa; desquiciado lee caótico", () => {
    const { calmo, clasico, caotico } = INDUSTRIA_POR_DIFICULTAD;
    for (const k of ["oxidoAnioPct", "sucioEnfermaPct", "humoTosPct", "trenAtrasoPct", "revueltaGanasPct", "rarezasPorMil", "cadenaMax"] as const) {
      expect(calmo[k], k).toBeLessThanOrEqual(clasico[k]);
      expect(clasico[k], k).toBeLessThanOrEqual(caotico[k]);
    }
    for (const d of [calmo, clasico, caotico]) {
      expect(d.tormentaAvisoDias).toBeGreaterThanOrEqual(1);
      expect(d.revueltaAvisoDias).toBeGreaterThanOrEqual(1);
      expect(d.aireAvisoDias).toBeGreaterThanOrEqual(1);
    }
    expect(calmo.aireMata).toBe(false);
    expect(clasico.aireMata).toBe(false);
    expect(calmo.calderaDano).toBe("leve");
    expect(industriaDe("desquiciado")).toBe(caotico);
    expect(industriaDe("caotico")).toBe(caotico);
    expect(industriaDe(undefined)).toBe(clasico);
  });
});
