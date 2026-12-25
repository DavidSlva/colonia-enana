/**
 * Fase 10, tramo 10·0: el contrato de las eras 3 a 6. Que los datos nuevos estén al final de sus listas y nadie los
 * use, que los nombres reservados (bloques, flujos, objetos, marcas) no los tome nadie hoy, que los ganchos vacíos den
 * lo de siempre y las funciones puras. Nada corre todavía.
 */
import { describe, expect, it } from "vitest";
import {
  BLOQUES_EDADES, FLUJOS_EDADES, OBJ_EDADES, OBJ_EDADES_DESDE, OBJ_EDADES_HASTA, OBJ_EDADES_TRAMO, MARCA_EDADES, ERAS_FUTURAS,
  ERA_DE_SABER_FUTURO, ERA_INDICE, METALES, TOPES_POR_ERA, topesDeEra, topeVehiculos, humoCarbonera, CARBONERA_HORAS,
  CARBONERA_SIN_CUIDAR_H, fuerzaRueda, fuerzaMolino, balanceRed, monedasPorLingote, capaDe, CAPAS, HECHOS_EDADES,
  ganchosEdades, noSirve, dormido, fuerzaPorEnano, publicarEdad, oirEdades, PRIMERA_VEZ_MAX, CALOR, FUNDE, type EventoEdad,
} from "./api";
import { EDADES_POR_DIFICULTAD, edadesDe } from "../../content/edades";
import { DESCUBRIMIENTOS, SABER_FUTURO } from "../../content/saber";
import { IDS_SABER_ERAS } from "../../content/saber-eras";
import { ERAS } from "../saber/api";
import { MATERIALES, MAT_CRIATURA_DESDE, MAT_CRIATURA_HASTA, MAT_COBRE, MAT_BRONCE_GRIS, MAT_HIERRO, MAT_HIERRO_COLADO } from "../../content/formas";
import { esBestia } from "../../content/comercio";
import { MATERIALES_CRIATURA } from "../../content/criaturas";
import { Mat, MATERIAL_DEFS, NUM_MATERIALS } from "../materials";
import { Mark } from "../map";
import * as Vista from "../systems/vista";
import { TOPE_POR_ERA } from "../ciudades";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { worldCase } from "../testing/guardado";
import { TICKS_PER_DAY } from "../calendar";

const SABERES_F10 = SABER_FUTURO.filter((s) => s.tramo?.startsWith("10"));
/** Los saberes que un tramo ya abrió (salieron de SABER_FUTURO y entraron al final de DESCUBRIMIENTOS con sus campos). */
const ABIERTOS_F10 = new Set(DESCUBRIMIENTOS.filter((d) => d.ensena !== undefined).map((d) => d.id)); // 10a, 10c
/** Los objetos que un tramo ya pone (están en OBJ_FUERA de vista.ts): todos los del 10a y los dos del 10c. */
const PUESTOS_F10 = new Set<number>([
  ...Object.entries(OBJ_EDADES).filter(([k]) => OBJ_EDADES_TRAMO[k as keyof typeof OBJ_EDADES] === "10a").map(([, n]) => n),
  OBJ_EDADES.piedraRunica,
  OBJ_EDADES.archivo,
  OBJ_EDADES.torno, // 10b
  OBJ_EDADES.ruedaRota, // 10b
  OBJ_EDADES.yunque, // 10g
  OBJ_EDADES.hornoBajo, // 10g
  OBJ_EDADES.hornoAlto, // 10g
]);

describe("10·0 · los saberes de las eras 3 a 6 (datos sin abrir)", () => {
  it("van en SABER_FUTURO con ids únicos, ninguno indagable hoy, y lo que piden existe", () => {
    expect(SABERES_F10.length + ABIERTOS_F10.size).toBeGreaterThanOrEqual(50);
    const hoy = new Set(DESCUBRIMIENTOS.map((d) => d.id));
    const todos = new Set([...hoy, ...SABER_FUTURO.map((s) => s.id)]);
    expect(todos.size).toBe(hoy.size + SABER_FUTURO.length);
    for (const s of SABERES_F10) {
      expect(hoy.has(s.id), s.id).toBe(false);
      expect(ERA_DE_SABER_FUTURO[s.era], s.id).toBeDefined();
      expect(["10a", "10b", "10c", "10d", "10e", "10g"]).toContain(s.tramo);
      expect(s.unlocks.length, s.id).toBeGreaterThan(0);
      for (const r of s.requires ?? []) expect(todos.has(r), `${s.id} pide ${r}`).toBe(true);
      expect(s.text.length, s.id).toBeLessThanOrEqual(120);
    }
    // Los de la fase 9 y de las criaturas que ya estaban siguen en su sitio (sus pruebas los nombran).
    for (const id of ["rueda_rayos", "agua_que_endurece", "polvo_que_truena", "campana_hueso"]) expect(SABER_FUTURO.some((s) => s.id === id), id).toBe(true);
  });

  it("ningún saber de hoy usa los campos nuevos (ensena, escrito, sirve, concepto, primeraVez)", () => {
    // Los de hoy van primero y sin los campos; los que abrió su tramo (10a, 10c), todos juntos al final, del Bronce.
    const desde = DESCUBRIMIENTOS.findIndex((d) => d.ensena !== undefined);
    expect(desde).toBeGreaterThan(0);
    DESCUBRIMIENTOS.forEach((d, i) => {
      if (i < desde) for (const k of ["ensena", "escrito", "sirve", "concepto", "primeraVez"] as const) expect(d[k], `${d.id}.${k}`).toBeUndefined();
      else {
        expect(ABIERTOS_F10.has(d.id), d.id).toBe(true);
        // Eras jugables (2026-12-25): después de los del Bronce, los de las eras 4 a 9, en orden de era.
        if (!IDS_SABER_ERAS.includes(d.id)) expect(d.era, d.id).toBe("bronce_runas");
      }
    });
    expect(PRIMERA_VEZ_MAX).toBe(60);
    // Los de las eras 4 a 9 van al final, todos juntos.
    const ult = DESCUBRIMIENTOS.slice(DESCUBRIMIENTOS.length - IDS_SABER_ERAS.length);
    expect(ult.map((d) => d.id)).toEqual(IDS_SABER_ERAS);
    for (const d of ult) expect(ERAS.indexOf(d.era), d.id).toBeGreaterThanOrEqual(3);
  });

  it("las eras 4 a 6 ya están en ERAS (rama eras-jugables), en el orden del diseño", () => {
    expect([...ERAS].slice(0, 6)).toEqual(["piedra_viva", "asentamiento", "bronce_runas", ...ERAS_FUTURAS]);
    for (const [e, i] of Object.entries(ERA_INDICE)) expect(ERAS.indexOf(e as (typeof ERAS)[number])).toBe(i);
  });
});

describe("10·0 · materiales al final", () => {
  it("menas y roca del mapa (50 a 52), sin generador que las ponga", () => {
    expect([Mat.CobreGris, Mat.RocaBrasa, Mat.PiedraIman]).toEqual([50, 51, 52]);
    expect(NUM_MATERIALS).toBe(53);
    expect(MATERIAL_DEFS[Mat.Garras].kind).toBe("resto");
    expect(MATERIAL_DEFS[Mat.CobreGris].ore).toBe(1);
    expect(MATERIAL_DEFS[Mat.RocaBrasa].kind).toBe("roca");
  });

  it("los metales de las piezas van después de los de criatura y no son de bestia", () => {
    expect(MAT_CRIATURA_HASTA - MAT_CRIATURA_DESDE).toBe(MATERIALES_CRIATURA.length);
    expect([MAT_COBRE, MAT_BRONCE_GRIS, MAT_HIERRO, MAT_HIERRO_COLADO]).toEqual([45, 46, 47, 48]);
    expect(MATERIALES.slice(MAT_CRIATURA_HASTA).map((m) => m.id)).toEqual(["cobre", "bronce_gris", "hierro", "hierro_colado"]);
    for (let i = MAT_CRIATURA_HASTA; i < MATERIALES.length; i++) {
      expect(esBestia(i), MATERIALES[i].id).toBe(false);
      expect(MATERIALES[i].escogido).toBe(false);
      expect(MATERIALES[i].mat).toBe(Mat.None);
    }
    for (const m of METALES) expect(MATERIALES.some((x) => x.id === m), m).toBe(true);
    expect(esBestia(MAT_CRIATURA_DESDE)).toBe(true);
  });
});

describe("10·0 · nombres reservados (nada corre todavía)", () => {
  it("objetos del 60 al 89, sin repetir y sin chocar con los de vista.ts", () => {
    const ns = Object.values(OBJ_EDADES);
    expect(new Set(ns).size).toBe(ns.length);
    for (const n of ns) {
      expect(n).toBeGreaterThanOrEqual(OBJ_EDADES_DESDE);
      expect(n).toBeLessThanOrEqual(OBJ_EDADES_HASTA);
      if (!PUESTOS_F10.has(n)) expect(Vista.OBJ_FUERA).not.toContain(n);
      else expect(Vista.OBJ_FUERA).toContain(n);
    }
    const usados = Object.entries(Vista).filter(([k, v]) => k.startsWith("OBJ_") && typeof v === "number").map(([, v]) => v as number);
    for (const n of ns) if (!PUESTOS_F10.has(n)) expect(usados).not.toContain(n);
    expect(Object.keys(OBJ_EDADES_TRAMO).sort()).toEqual(Object.keys(OBJ_EDADES).sort());
  });

  it("marcas del 20 al 29, por encima de las de hoy", () => {
    const ns = Object.values(MARCA_EDADES);
    expect(new Set(ns).size).toBe(ns.length);
    for (const n of ns) {
      expect(n).toBeGreaterThan(Mark.Grabar);
      expect(n).toBeGreaterThanOrEqual(20);
      expect(n).toBeLessThan(30);
    }
  });

  it("los topes de ciudades por era son los de ciudades/index.ts", () => {
    TOPES_POR_ERA.forEach((t, e) => expect(t.ciudades, `era ${e}`).toBe(TOPE_POR_ERA[e]));
    expect(topesDeEra(99)).toBe(TOPES_POR_ERA[TOPES_POR_ERA.length - 1]);
    expect(topesDeEra(-1)).toBe(TOPES_POR_ERA[0]);
  });

  it("bloques y flujos únicos; una partida con todo instalado no los crea", () => {
    expect(new Set(BLOQUES_EDADES).size).toBe(BLOQUES_EDADES.length);
    expect(new Set(FLUJOS_EDADES).size).toBe(FLUJOS_EDADES.length);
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
    for (const b of BLOQUES_EDADES) expect(bloques, b).not.toContain(b);
    for (const f of FLUJOS_EDADES) expect(flujos, f).not.toContain(f);
    // Nadie consultó el registro de ganchos: la partida no lo tiene.
    expect(noSirve(sim, "rueda")).toBeNull();
  }, 120_000);
});

describe("10·0 · ganchos vacíos", () => {
  it("sin ganchos todo sirve, nada duerme, no hay fuerza y publicar no hace nada", () => {
    const a = {};
    expect(noSirve(a, "rueda")).toBeNull();
    expect(dormido(a, "runas")).toBe(false);
    expect(fuerzaPorEnano(a)).toEqual({ n: 0, causa: "" });
    const e: EventoEdad = { k: "carbonera:ardio", tick: 1, persona: -1, casilla: 0, ciudad: 0, causa: "nadie la cuidó" };
    expect(() => publicarEdad(a, e)).not.toThrow();
  });

  it("cada partida tiene su registro; los ganchos dicen lo suyo y los oyentes oyen", () => {
    const a = {}, b = {};
    ganchosEdades(a).saber.push({ sirve: (id) => (id === "rueda" ? "no hay animal que tire" : null), dormido: (id) => id === "runas" });
    ganchosEdades(a).fuerza = { porEnano: () => ({ n: 3, causa: "la rueda" }), redes: () => [] };
    expect(noSirve(a, "rueda")).toBe("no hay animal que tire");
    expect(noSirve(a, "torno")).toBeNull();
    expect(dormido(a, "runas")).toBe(true);
    expect(fuerzaPorEnano(a).n).toBe(3);
    expect(noSirve(b, "rueda")).toBeNull();
    const oidos: string[] = [];
    oirEdades(a, (e) => oidos.push(e.k));
    publicarEdad(a, { k: "mina:cruje", tick: 5, persona: -1, casilla: 3, ciudad: 0, causa: "galerías sin postes" });
    publicarEdad(b, { k: "mina:cruje", tick: 5, persona: -1, casilla: 3, ciudad: 0, causa: "galerías sin postes" });
    expect(oidos).toEqual(["mina:cruje"]);
    expect(new Set(HECHOS_EDADES).size).toBe(HECHOS_EDADES.length);
  });
});

describe("10·0 · funciones puras", () => {
  it("el humo de la carbonera cuenta cómo va", () => {
    expect(humoCarbonera(0, 0)).toBe("blanco");
    expect(humoCarbonera(CARBONERA_HORAS / 2, 0)).toBe("gris");
    expect(humoCarbonera(CARBONERA_HORAS, 0)).toBe("azul");
    expect(humoCarbonera(5, CARBONERA_SIN_CUIDAR_H)).toBe("negro");
    expect(CALOR.lena_dormida).toBe(2 * CALOR.lena);
    expect(FUNDE.lena).toBe(false);
    expect(FUNDE.lena_dormida).toBe(true);
  });

  it("la fuerza: rueda por la cuenca, molino por el viento, la red va más lenta y nunca se corta", () => {
    expect(fuerzaRueda(100, false)).toBe(100);
    expect(fuerzaRueda(50, false)).toBe(50);
    expect(fuerzaRueda(10, false)).toBe(0);
    expect(fuerzaRueda(100, true)).toBe(0);
    expect(fuerzaMolino(3, false, false)).toBe(60);
    expect(fuerzaMolino(1, false, false)).toBe(20);
    expect(fuerzaMolino(3, true, false)).toBe(0);
    expect(fuerzaMolino(3, false, true)).toBe(0);
    expect(balanceRed(70, 100)).toEqual({ da: 70, pide: 100, pct: 70 });
    expect(balanceRed(200, 100).pct).toBe(100);
    expect(balanceRed(0, 0).pct).toBe(100);
  });

  it("vehículos, moneda y capas", () => {
    expect(topeVehiculos(7)).toBe(0);
    expect(topeVehiculos(80)).toBe(10);
    expect(topeVehiculos(10_000)).toBe(64);
    expect(monedasPorLingote(100)).toBe(10);
    expect(monedasPorLingote(50)).toBe(20);
    expect(capaDe(0)).toBe("roca_alta");
    expect(capaDe(6)).toBe("caverna_alta");
    expect(capaDe(26)).toBe("caverna_honda");
    expect(capaDe(44)).toBe("mar_de_brasa");
    expect(capaDe(44, 50)).toBe("roca_honda");
    expect(capaDe(60)).toBe("fundido");
    for (let z = 0; z < 64; z++) expect(CAPAS).toContain(capaDe(z));
  });
});

describe("10·0 · la dificultad de las eras", () => {
  it("sube de calmo a caótico; lo invisible siempre avisa; desquiciado lee caótico", () => {
    const { calmo, clasico, caotico } = EDADES_POR_DIFICULTAD;
    for (const k of ["carboneraArde", "estanoCorte", "ruedaDesgastePct", "tablillaMoja", "rarezasPorMil", "cadenaMax", "ligaGanasPct"] as const) {
      expect(calmo[k], k).toBeLessThanOrEqual(clasico[k]);
      expect(clasico[k], k).toBeLessThanOrEqual(caotico[k]);
    }
    for (const d of [calmo, clasico, caotico]) {
      expect(d.estanoAvisoDias).toBeGreaterThanOrEqual(1);
      expect(d.brasaAvisoDias).toBeGreaterThanOrEqual(1);
    }
    expect(calmo.hondoMata).toBe(false);
    expect(calmo.coladaDano).toBe("leve");
    expect(edadesDe("desquiciado")).toBe(caotico);
    expect(edadesDe(undefined)).toBe(clasico);
  });
});
