/**
 * Tramo MD0 de "Magia y dioses": el contrato. Que el contenido esté completo y dentro de LIMITES (prueba T7), que la
 * dificultad tenga los campos de la tabla, que los ganchos vacíos den lo de siempre, que los nombres reservados de
 * bloques y flujos no los use nadie (prueba T2: ningún flujo viejo ni nuevo saca un número de más) y las funciones puras.
 */
import { describe, expect, it } from "vitest";
import { ESFERAS, LIMITES } from "../../content/types";
import { DIOS_ESFERAS, CARTAS_DIOSES, ANTOJOS, CELOS, PARTIDO, PROFANACIONES, PODER_TEXTOS } from "../../content/dioses";
import { TECNICAS, MARCAS_DEF, LUGARES_DEF, BREBAJES_DEF, DONES, MALDICIONES_DEF, DESBORDES, AJUSTE_ARCANO, HONDURA_TEXTOS } from "../../content/magia";
import { DIFICULTADES, dificultadDe } from "../../content/dificultad";
import {
  ACTOS, ACTOS_SIN_AVISO, BLOQUES_DIOSES, CADENA_MAX, DIOSES_NULOS, FLUJOS_DIOSES, MALDICIONES, cadenaCorta, tintaDe,
} from "./api";
import { BLOQUES_MAGIA, BREBAJES, ESCUELAS, FLUJOS_MAGIA, LUGARES_PODER, MARCAS, MUDADO_SIN_CRIATURAS, DOMINIO_ARCANO } from "../magia/api";
import { EventsState, arcanoVacio } from "../events/state";
import { GANCHOS_ARCANOS, esGanchoArcano, ganchoArcano } from "../events/rarezas/arcano";
import { PREFIJOS_ARCANOS } from "../cronica/api";
import { DOMINIOS } from "../saber/api";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { worldCase } from "../testing/guardado";
import { TICKS_PER_DAY } from "../calendar";

const cabe = (s: string, n: number, que: string) => expect(s.length, `${que}: «${s}»`).toBeLessThanOrEqual(n);

describe("MD0 · contenido (T7)", () => {
  it("cada esfera tiene ofensa, favor, castigo, señal, milagro y expiación dentro de LIMITES", () => {
    for (const e of ESFERAS) {
      const d = DIOS_ESFERAS[e];
      expect(d, e).toBeDefined();
      expect(d.esfera).toBe(e);
      for (const [s, n] of [[d.ofensa, LIMITES.causa], [d.ofensaTarjeta, LIMITES.causa], [d.senal, LIMITES.causa], [d.dobleFilo, LIMITES.causa], [d.castigo.aviso, LIMITES.causa],
        [d.favor.nombre, LIMITES.titulo], [d.castigo.nombre, LIMITES.titulo], [d.milagro.nombre, LIMITES.titulo],
        [d.favor.texto, LIMITES.texto], [d.castigo.texto, LIMITES.texto], [d.milagro.texto, LIMITES.texto],
        [d.expiar, LIMITES.opcion], [d.arreglar, LIMITES.opcion]] as [string, number][]) {
        expect(s.trim().length, e).toBeGreaterThan(0);
        cabe(s, n, e);
      }
      expect(d.ofensaTarjeta).toContain("{dios}");
    }
  });

  it("las cartas, antojos, celos y profanaciones caben", () => {
    const { panel, despierta, aviso, opciones, castigo, favor, suplica, duerme, olvidado, ...lineas } = CARTAS_DIOSES;
    cabe(panel, LIMITES.titulo, "panel");
    for (const c of [despierta, aviso, castigo, favor, suplica, duerme, olvidado]) {
      cabe(c.titulo, LIMITES.titulo, "título");
      cabe(c.texto, LIMITES.texto, "texto");
    }
    for (const o of Object.values(opciones)) cabe(o, LIMITES.opcion, "opción");
    for (const s of [...Object.values(lineas), ...ANTOJOS.map((a) => a.texto), ...CELOS.map((a) => a.texto), ...Object.values(PARTIDO), ...Object.values(PROFANACIONES), ...Object.values(PODER_TEXTOS)])
      cabe(s, LIMITES.causa, "línea");
    expect(new Set(ANTOJOS.map((a) => a.id)).size).toBe(ANTOJOS.length);
  });

  it("cada técnica tiene saber, tope, riesgo y seVe; las cinco escuelas tienen técnica y desbordes", () => {
    const ids = new Set<string>();
    for (const t of TECNICAS) {
      expect(ids.has(t.id), t.id).toBe(false);
      ids.add(t.id);
      for (const s of [t.saber, t.tope, t.riesgo, t.seVe]) expect(s.trim().length, t.id).toBeGreaterThan(0);
      for (const s of [t.tope, t.riesgo, t.seVe]) cabe(s, LIMITES.causa, t.id);
      expect(t.hondura).toBeGreaterThan(0);
      expect(t.hondura).toBeLessThanOrEqual(100);
    }
    for (const e of ESCUELAS) {
      expect(TECNICAS.some((t) => t.escuela === e), e).toBe(true);
      expect(DESBORDES[e].length, e).toBeGreaterThan(0);
      for (const d of DESBORDES[e]) cabe(d.texto, LIMITES.causa, e);
    }
    // Lo trascendental lo pide el jugador (cimiento 13): súplica, vigilia larga y Callada.
    expect(TECNICAS.filter((t) => t.jugador).map((t) => t.id).sort()).toEqual(["callada", "suplica", "vigilia_larga"]);
    // Las marcas tienen cada una su técnica.
    for (const m of MARCAS) expect(TECNICAS.some((t) => t.id === `marca_${m}`), m).toBe(true);
  });

  it("marcas, lugares, brebajes, dones, maldiciones y el ajuste están completos y caben", () => {
    for (const m of MARCAS) {
      cabe(MARCAS_DEF[m].nombre, LIMITES.titulo, m);
      cabe(MARCAS_DEF[m].invertida, LIMITES.causa, m);
    }
    for (const l of LUGARES_PODER) {
      cabe(LUGARES_DEF[l].nombre, LIMITES.titulo, l);
      cabe(LUGARES_DEF[l].texto, LIMITES.causa, l);
    }
    for (const b of BREBAJES) {
      cabe(BREBAJES_DEF[b].nombre, LIMITES.titulo, b);
      cabe(BREBAJES_DEF[b].efecto, LIMITES.causa, b);
      expect(BREBAJES_DEF[b].esencia.length).toBeGreaterThan(0);
    }
    const dones = new Set<string>();
    for (const e of ESFERAS) {
      const d = DONES[e];
      dones.add(d.id);
      cabe(d.nombre, LIMITES.titulo, e);
      for (const s of [d.golpe, d.aviso, d.remedio]) cabe(s, LIMITES.causa, e);
    }
    expect(dones.size).toBe(ESFERAS.length);
    for (const k of MALDICIONES) {
      const m = MALDICIONES_DEF[k];
      cabe(m.nombre, LIMITES.titulo, k);
      cabe(m.efecto, LIMITES.causa, k);
      cabe(m.seVe, LIMITES.causa, k);
      cabe(m.levantar, LIMITES.texto, k);
    }
    for (const a of Object.values(AJUSTE_ARCANO)) {
      cabe(a.label, LIMITES.opcion, "ajuste");
      cabe(a.texto, LIMITES.causa, "ajuste");
    }
    cabe(HONDURA_TEXTOS.pesa, LIMITES.etiquetaAnimo, "hondura");
  });

  it("los textos son propios: ningún nombre de los juegos de referencia", () => {
    const todo = JSON.stringify([DIOS_ESFERAS, CARTAS_DIOSES, ANTOJOS, CELOS, PARTIDO, PROFANACIONES, TECNICAS, MARCAS_DEF, LUGARES_DEF, BREBAJES_DEF, DONES, MALDICIONES_DEF, DESBORDES]).toLowerCase();
    for (const w of ["psycast", "psyfocus", "vampir", "licántrop", "nigromante", "armok", "árbol ánima", "bioferrit"]) expect(todo).not.toContain(w);
  });
});

describe("MD0 · dificultad", () => {
  it("los campos de la tabla del diseño", () => {
    const t = (id: "calmo" | "clasico" | "caotico") => dificultadDe(id);
    expect([t("calmo").diosAvisoDias, t("clasico").diosAvisoDias, t("caotico").diosAvisoDias]).toEqual([5, 3, 2]);
    expect([t("calmo").diosCastigoPct, t("clasico").diosCastigoPct, t("caotico").diosCastigoPct]).toEqual([50, 100, 130]);
    expect([t("calmo").diosOlvidoPct, t("clasico").diosOlvidoPct, t("caotico").diosOlvidoPct]).toEqual([200, 100, 70]);
    expect([t("calmo").diosActosPct, t("clasico").diosActosPct, t("caotico").diosActosPct]).toEqual([80, 100, 160]);
    expect([t("calmo").maldicionLinaje, t("clasico").maldicionLinaje, t("caotico").maldicionLinaje]).toEqual([false, false, true]);
    expect([t("calmo").desbordePct, t("clasico").desbordePct, t("caotico").desbordePct]).toEqual([50, 100, 200]);
    expect([t("calmo").antojosAnio, t("clasico").antojosAnio, t("caotico").antojosAnio]).toEqual([1, 1, 2]);
  });

  it("los avisos aflojables (un juego desquiciado, 2026-12-24): calmo los guarda todos, clásico afloja lo que se ve, Desquiciado los quita", () => {
    const quiere: Record<string, boolean[]> = {
      calmo: [true, true, true, true],
      // El castigo de un dios no se ve: avisa (cimiento 16); la barra de hondura de la ficha ya es la señal.
      clasico: [true, true, false, true],
      caotico: [false, false, false, false],
    };
    for (const d of DIFICULTADES) {
      expect(d.diosAvisoDias, d.id).toBeGreaterThanOrEqual(2);
      expect([d.avisoCastigo, d.cartaMaldicion, d.cartaHondura, d.avisoLinaje], d.id).toEqual(quiere[d.id]);
      // Un desborde todavía no mata en ninguna (MD2 y MD4: hiere como mucho).
      expect(d.desbordeMata, d.id).toBe(false);
    }
  });
});

describe("MD0 · ganchos vacíos y funciones puras", () => {
  it("ArcanoGanchos vacío da lo de siempre y no se guarda", () => {
    const g = arcanoVacio();
    expect([g.derrumbe(5), g.podrir(5), g.cuencaPiso(0), g.avisoExtra("crecida"), g.umbral(5), g.esconde()]).toEqual([null, 100, 0, 0, false, false]);
    const a = new EventsState();
    const b = new EventsState();
    expect(a.arcano).not.toBe(b.arcano);
    const antes = new TextDecoder().decode(a.serialize());
    a.arcano.podrir = () => 50;
    expect(new TextDecoder().decode(a.serialize())).toBe(antes);
    expect(antes).not.toContain("arcano");
    expect(EventsState.deserialize(a.serialize()).arcano.podrir(1)).toBe(100);
  });

  it("la API nula de los dioses y el Mudado sin criaturas", () => {
    expect(DIOSES_NULOS.despierto(0)).toBe(false);
    expect(DIOSES_NULOS.poder(0)).toEqual({ total: 0, causas: [] });
    expect(DIOSES_NULOS.ofenderia("piedra")).toBeNull();
    expect(DIOSES_NULOS.pedir(0, "agua", 1)).toBe("sin_poder");
    expect(MUDADO_SIN_CRIATURAS.cuerpo("oscuridad")).toBeNull();
    expect(ACTOS_SIN_AVISO.every((a) => ACTOS.includes(a))).toBe(true);
    expect(ACTOS_SIN_AVISO).not.toContain("castigo");
  });

  it("la cadena se corta en sus últimos cinco eslabones; la tinta es estable", () => {
    const c = Array.from({ length: 8 }, (_, i) => ({ hecho: i, causa: `c${i}` }));
    expect(cadenaCorta(c).map((e) => e.hecho)).toEqual([3, 4, 5, 6, 7]);
    expect(cadenaCorta(c.slice(0, 2))).toHaveLength(2);
    expect(CADENA_MAX).toBe(5);
    expect(tintaDe("Bruma")).toBe(tintaDe("Bruma"));
    for (const n of ["Bruma", "Kud", "Duru", ""]) {
      expect(tintaDe(n)).toBeGreaterThanOrEqual(0);
      expect(tintaDe(n)).toBeLessThan(10);
    }
  });

  it("ganchos de los sucesos raros y prefijos de la crónica", () => {
    expect(ganchoArcano("dios:castigo", "agua", 3, 40, 1000)).toEqual({ k: "dios:castigo:agua", p: 3, l: 40, t: 1000 });
    expect(esGanchoArcano("dios:castigo:agua")).toBe(true);
    expect(esGanchoArcano("profanacion")).toBe(true);
    expect(esGanchoArcano("diosa")).toBe(false);
    expect(esGanchoArcano("cueva")).toBe(false);
    for (const g of GANCHOS_ARCANOS) expect(PREFIJOS_ARCANOS.some((p) => (g + ":").startsWith(p)), g).toBe(true);
  });

  it("el dominio arcano está al final de DOMINIOS y sus saberes (MD2) son raros y quedan fuera de la historia", () => {
    expect(DOMINIOS[DOMINIOS.length - 1]).toBe(DOMINIO_ARCANO);
    // MD2 los usa: La palabra que pide, Velar, La marca tallada y Las runas que sostienen, siempre raros.
    const arc = DESCUBRIMIENTOS.filter((d) => d.domain === DOMINIO_ARCANO);
    expect(arc.map((d) => d.id)).toEqual(["palabra_que_pide", "velar", "marca_tallada", "runas_sostienen", "olla_que_cura", "dicen_los_callados"]);
    for (const d of arc) expect(d.rare, d.id).toBe(true);
  });
});

describe("MD0 · nombres reservados (T2: nada corre todavía)", () => {
  const RESERVADOS = { bloques: [...BLOQUES_DIOSES, ...BLOQUES_MAGIA], flujos: [...FLUJOS_DIOSES, ...FLUJOS_MAGIA] };

  it("son los del diseño y no se repiten", () => {
    expect([...RESERVADOS.bloques].sort()).toEqual(["dioses", "magia", "maldiciones"]);
    expect([...RESERVADOS.flujos].sort()).toEqual(["dioses", "dioses-actos", "dioses-antojo", "dioses-eras", "magia", "magia-desborde", "maldicion"]);
  });

  it("una partida con todo instalado no crea esos bloques ni esos flujos", () => {
    const c = worldCase(2026, 0, []);
    const sim = new Sim(c.sim);
    registerSystems(sim, c.register);
    const st = c.newState?.();
    for (let t = 0; t < 20 * TICKS_PER_DAY; t++) {
      if (sim.tick % TICKS_PER_DAY === 0) c.daily?.(sim, st);
      sim.step();
    }
    const bloques = [...sim.saveHooks.keys()];
    const flujos = [...sim.rngs.keys()];
    expect(bloques.length).toBeGreaterThan(10);
    for (const b of RESERVADOS.bloques) expect(bloques, b).not.toContain(b);
    for (const f of RESERVADOS.flujos) expect(flujos, f).not.toContain(f);
  }, 120_000);
});
