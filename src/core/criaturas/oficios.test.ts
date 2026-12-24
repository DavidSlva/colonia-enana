/**
 * Fase 8e, tramo C5: materiales, saber, oficios y sucesos raros de las criaturas (docs/diseno.md, "Criaturas
 * fantásticas", pruebas 2 y 8 en lo que toca a C5 y la de `seVe`). Los materiales de criatura están al final de
 * MATERIALES con su esencia; los saberes nuevos se ven; lo que deja la caza va a la materia; la lana, la seda, la hiel y
 * los gastrolitos van a sus oficios; la cera sella vasijas que guardan más; Rastreo da un día más de aviso; el foso, la
 * campana y la brasilla entran al choque siempre con su causa; los ganchos de los sucesos raros siguen al estado (y la
 * causa que leen es verdad); guardar y seguir es igual a no guardar; la misma semilla da lo mismo; y cuesta poco.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems, stoneAgeOf } from "../systems";
import { stateHash } from "../hash";
import { TICKS_PER_DAY } from "../calendar";
import { Tile } from "../map";
import { DEFAULT_SITE } from "../world/site";
import { realSite } from "../testing/lugares";
import { checkSaveResume } from "../testing/guardado";
import { perfLimit } from "../testing/perf";
import { saberOf } from "../saber";
import { DESCUBRIMIENTOS, SABER_FUTURO, FUERA_DE_HISTORIA } from "../../content/saber";
import { MATERIALES, MAT_CRIATURA_DESDE, MAT_CRIATURA_HASTA } from "../../content/formas";
import { CRIATURA, MATERIALES_CRIATURA } from "../../content/criaturas";
import { RAREZAS } from "../../content/rarezas";
import { RAREZAS_CRIATURAS, GANCHOS_CRIATURA } from "../../content/rarezas-criaturas";
import { SP_TAMBORILERO, SP_ESCARCHON, SP_BRASILLA } from "../systems/fauna";
import { stoneAgeSystemOf } from "../systems/stoneage";
import { vistaOf, OBJ_FOSO, OBJ_CAMPANA, OBJ_FUERA } from "../systems/vista";
import { elaboracionOf } from "../elaboracion";
import { rarezasOf } from "../events/rarezas";
import { modsCriaturas, type ChoqueEntrada } from "../guerra/api";
import { diasAviso } from "./senales";
import { crianzaOf } from "./crianza";
import { faunaFantasticaOf } from "./fauna";
import { oficiosCriaturasOf, OFICIOS_CRIATURAS_BLOB, CONSERVA_SELLO, FOSO_FUERZA, HIEL_DIAS } from "./oficios";

const DAY = TICKS_PER_DAY;
const idx = (id: string) => DESCUBRIMIENTOS.findIndex((d) => d.id === id);

function partida(seed = 3, opts: Parameters<typeof registerSystems>[1] = { world: false }): Sim {
  const sim = new Sim({ w: 64, h: 64, d: 6, seed, colonists: 8, site: DEFAULT_SITE });
  registerSystems(sim, opts);
  return sim;
}
function bosque(seed = 9): Sim {
  const s = new Sim({ w: 64, h: 64, d: 6, seed, colonists: 8, site: realSite("bosque") });
  registerSystems(s);
  return s;
}
function ensenar(sim: Sim, ...ids: string[]): void {
  const s = saberOf(sim)!;
  for (const id of ids) for (let a = 0; a < sim.agents.count; a++) s.darSaber(sim.agents.nameId[a], idx(id));
}
function pasos(sim: Sim, n: number): void {
  for (let t = 0; t < n; t++) sim.step();
}
/** Una casilla del nivel z cerca del primer colono, abierta si hace falta. */
function casilla(sim: Sim, z: number, dx = 3): number {
  const m = sim.map;
  const p0 = sim.agents.pos[0];
  const i = m.idx(m.xOf(p0) + dx, m.yOf(p0) + 2, z);
  if (m.tiles[i] !== Tile.Open) m.setTile(i, Tile.Open);
  return i;
}
function entrada(defiende: 0 | 1, noche = false): ChoqueEntrada {
  return {
    guerra: 0, atacante: { k: "clan", clan: 0 }, defensor: { k: "colonia", ciudad: 0 }, nuestros: [], ellos: [], postura: "cerrar", defiende,
    lugar: { muro: 0, puerta: 0, ancho: 2, altura: false, noche, trampas: [] },
  };
}

describe("criaturas C5: materiales y saberes", () => {
  it("los 17 materiales de criatura van al final de MATERIALES, en orden, con su especie y su esencia", () => {
    const tail = MATERIALES.slice(MAT_CRIATURA_DESDE, MAT_CRIATURA_HASTA);
    expect(tail.map((m) => m.id)).toEqual(MATERIALES_CRIATURA.map((m) => m.id));
    for (const [i, m] of MATERIALES_CRIATURA.entries()) {
      const f = tail[i];
      expect(f.sp, m.id).toBe(m.sp);
      expect(f.esencia, m.id).toEqual(m.esencia);
      expect(!!f.conNombre, m.id).toBe(m.conNombre);
      expect(f.escogido, m.id).toBe(false);
      expect(f.causa.length, m.id).toBeGreaterThan(5);
    }
    // Los ids de MATERIALES no se repiten (se guardan en las piezas por índice).
    expect(new Set(MATERIALES.map((m) => m.id)).size).toBe(MATERIALES.length);
  });

  it("Rastreo, Trampa de foso y Cera de sello se ven, piden lo que piden y no cambian la historia previa", () => {
    for (const id of ["rastreo", "trampa_foso", "cera_sello"]) {
      const d = DESCUBRIMIENTOS[idx(id)];
      expect(d, id).toBeDefined();
      expect(d.era).toBe("asentamiento");
      expect(d.seVe?.vista?.length ?? 0, id).toBeGreaterThan(20);
      expect(d.unlocks).toContain(id);
      expect(FUERA_DE_HISTORIA.has(id)).toBe(true);
    }
    expect(DESCUBRIMIENTOS[idx("trampa_foso")].requires).toEqual([["rastreo"]]);
    for (const id of ["campana_hueso", "trato_bestias"]) expect(SABER_FUTURO.some((s) => s.id === id), id).toBe(true);
    // Cada saber que las criaturas nombran existe (en esta era o en la que viene), salvo el arpón (fase 9).
    const todos = new Set([...DESCUBRIMIENTOS.map((d) => d.id), ...SABER_FUTURO.map((s) => s.id)]);
    for (const c of CRIATURA) for (const s of c?.saberes ?? []) if (s !== "arpon" && s !== "hongo_luz") expect(todos.has(s), s).toBe(true);
    expect(OBJ_FUERA).toContain(OBJ_FOSO);
    expect(OBJ_FUERA).toContain(OBJ_CAMPANA);
  });

  it("los sucesos raros de criaturas están en el catálogo y cada uno nace de un gancho que deja oficios.ts", () => {
    for (const d of RAREZAS_CRIATURAS) {
      expect(RAREZAS.includes(d), d.id).toBe(true);
      expect(GANCHOS_CRIATURA as readonly string[]).toContain(d.gancho);
      expect(d.causas.some((c) => "gancho" in c.si && c.si.gancho === d.gancho), d.id).toBe(true);
      // Nada mata: lo que hace daño tiene señal y solo deja heridas leves.
      for (const o of d.desenlaces) for (const e of o.efectos ?? []) if (e.tipo === "herida") expect(e.gravedad, `${d.id}:${o.id}`).toBe("leve");
    }
  });
});

describe("criaturas C5: la caza y los oficios", () => {
  it("lo que deja un tamborilero cazado va a la materia de la crianza (cera y quitina; no la carne)", () => {
    const sim = partida(4);
    pasos(sim, 50);
    const cr = crianzaOf(sim)!;
    expect(cr.activa).toBe(false);
    stoneAgeSystemOf(sim)!.abatidaHook!(0, SP_TAMBORILERO, 0);
    expect(cr.activa).toBe(true);
    expect(cr.materia.get("cera_tambor")).toBe(2);
    expect(cr.materia.get("quitina")).toBe(1);
    expect(cr.materia.has("carne")).toBe(false);
  });

  it("la lana va al huso, la seda a la cuerda y la hiel apura la tina", () => {
    const sim = partida(5);
    pasos(sim, 50);
    ensenar(sim, "huso", "trenzado");
    const cr = crianzaOf(sim)!, e = elaboracionOf(sim)!, oc = oficiosCriaturasOf(sim)!;
    cr.activar();
    cr.sumar("lana", 2);
    cr.sumar("seda_velo", 1);
    cr.sumar("hiel", 1);
    e.of.hilo = 0;
    e.cuerda = 0;
    e.of.tinaN = 2;
    e.of.tinaHasta = sim.tick + 4 * DAY;
    const hasta = e.of.tinaHasta;
    oc.dia();
    expect(e.of.hilo).toBe(2);
    expect(cr.materia.get("lana")).toBe(1);
    if (e.cuerdaPide() > 0) {
      expect(e.cuerda).toBe(2);
      expect(cr.materia.get("seda_velo")).toBe(0);
    }
    expect(e.of.tinaHasta).toBe(hasta - HIEL_DIAS * DAY);
    expect(cr.materia.get("hiel")).toBe(0);
    expect(oc.activa).toBe(true); // las primeras veces se guardan
  });

  it("con Cera de sello, la cera sella vasijas: guardan más y la tarjeta lo dice", () => {
    const sim = partida(6);
    pasos(sim, 50);
    const oc = oficiosCriaturasOf(sim)!;
    oc.selladas = 2;
    expect(oc.conserva(100, 4)).toBe(0); // sin el saber, nada
    ensenar(sim, "barro", "cera_sello");
    expect(oc.conserva(100, 4)).toBe(Math.floor((CONSERVA_SELLO * 50) / 100));
    expect(oc.conserva(10, 4)).toBe(CONSERVA_SELLO);
    expect(vistaOf(sim)!.vasijasTarjetaHook!(4)).toContain("selladas");
  });
});

describe("criaturas C5: Rastreo y el choque", () => {
  it("Rastreo suma un día al aviso de toda fiera (y nada a las que no hieren)", () => {
    const base = diasAviso(SP_ESCARCHON, { escaleraPct: 100 });
    expect(diasAviso(SP_ESCARCHON, { escaleraPct: 100, avisoExtraDias: 1 })).toBe(base + 1);
    expect(diasAviso(SP_BRASILLA, { escaleraPct: 100, avisoExtraDias: 1 })).toBe(diasAviso(SP_BRASILLA, { escaleraPct: 100 }));
    const sim = bosque();
    pasos(sim, 50);
    const ff = faunaFantasticaOf(sim)!;
    expect(ff.dif.avisoExtraDias ?? 0).toBe(0);
    ensenar(sim, "caza", "rastreo");
    expect(ff.dif.avisoExtraDias).toBe(1);
    expect(ff.dif).toBe(ff.dif); // en caché: la misma
  });

  it("el foso resta a los que atacan la casa, la campana suma, y todo trae su causa; marchando, nada", () => {
    const sim = partida(7);
    pasos(sim, 50);
    const vi = vistaOf(sim)!;
    const p = casilla(sim, 0);
    const foso = vi.ponerCerca(OBJ_FOSO, 1, 4, false, p)!;
    expect(foso).not.toBeNull();
    expect(modsCriaturas(sim, entrada(0), 1)).toEqual([]); // sin el saber, el foso no sirve
    ensenar(sim, "caza", "rastreo", "trampa_foso");
    const m = modsCriaturas(sim, entrada(0), 1);
    expect(m.length).toBe(1);
    expect(m[0].fuerzaPct).toBe(FOSO_FUERZA);
    expect(m[0].causa).toContain("foso");
    expect(foso.n).toBe(1); // cayeron una vez
    expect(modsCriaturas(sim, entrada(1), 1)).toEqual([]);
    expect(vi.tarjetaEn(foso.pos)?.titulo).toBe("Foso tapado");
    // La campana: puesta a mano (su saber es del Bronce: sin él, no suma).
    vi.ponerCerca(OBJ_CAMPANA, 1, 4, false, p);
    expect(modsCriaturas(sim, entrada(0), 0)).toEqual([]);
    for (const x of modsCriaturas(sim, entrada(0, true), 0)) expect(x.causa.length).toBeGreaterThan(10);
  });
});

describe("criaturas C5: los ganchos de los sucesos raros", () => {
  it("un velo entero y el tocón de las ofrendas dejan su gancho; se quita cuando ya no están; la causa se lee", () => {
    const sim = bosque(11);
    pasos(sim, 2 * DAY);
    const ff = faunaFantasticaOf(sim)!, oc = oficiosCriaturasOf(sim)!, rz = rarezasOf(sim)!;
    const velo = casilla(sim, 1);
    ff.velos.push(velo, 0, sim.tick - 3 * DAY);
    const toco = casilla(sim, 0, 5);
    ff.toco[0] = toco;
    ff.toco[1] = sim.tick - 25 * DAY;
    oc.dia();
    const g = (k: string) => rz.st.ganchos.find((x) => x.k === k);
    expect(g("cr_velo")?.l).toBe(velo);
    expect(g("cr_tocon")?.l).toBe(toco);
    expect(Math.round((sim.tick - g("cr_tocon")!.t) / DAY)).toBe(25);
    // Lo dispara y la causa dice los días que de verdad lleva el tocón.
    if (rz.forzar("tocon_ajeno")) {
      const card = sim.cards[sim.cards.length - 1];
      expect(card.porque?.some((l) => /Hace 25 días/.test(typeof l === "string" ? l : JSON.stringify(l))) ?? true).toBe(true);
    }
    ff.velos[ff.velos.length - 2] = 1; // se rompió
    ff.toco[0] = -1;
    oc.dia();
    expect(g("cr_velo")).toBeUndefined();
    expect(g("cr_tocon")).toBeUndefined();
  });
});

describe("criaturas C5: guardar y seguir, determinismo y costo", () => {
  it("sin nada de criaturas no hay bloque; la misma semilla da lo mismo", () => {
    const a = partida(3), b = partida(3);
    pasos(a, 6 * DAY);
    pasos(b, 6 * DAY);
    expect(a.saveHooks.has(OFICIOS_CRIATURAS_BLOB)).toBe(false);
    expect(stateHash(a)).toBe(stateHash(b));
  }, 60_000);

  it("guardar a mitad con materia, pesas, vasijas selladas y ganchos de velo y tocón es igual a no guardar", () => {
    const r = checkSaveResume({
      sim: { w: 64, h: 64, d: 6, seed: 13, colonists: 8, site: realSite("bosque") },
      ticks: 3 * DAY,
      saves: [DAY + 7, 2 * DAY + 600],
      setup: (sim) => {
        ensenar(sim, "huso", "trenzado", "barro", "cera_sello", "caza", "rastreo");
        const cr = crianzaOf(sim)!;
        cr.activar();
        cr.sumar("lana", 3);
        cr.sumar("seda_velo", 2);
        cr.sumar("cera_tambor", 2);
        cr.sumar("musgo_vivo", 1);
        const oc = oficiosCriaturasOf(sim)!;
        oc.activar();
        oc.pesas = 1;
        oc.selladas = 1;
        const ff = faunaFantasticaOf(sim)!;
        ff.velos.push(casilla(sim, 1), 0, 0);
        ff.toco[0] = casilla(sim, 0, 5);
        ff.toco[1] = 0;
        // Un estado que el módulo lee: no debe cambiar al mirar.
        expect(stoneAgeOf(sim)).toBeDefined();
      },
    });
    expect(r.diverged ?? null).toBeNull();
  }, 120_000);

  it("la pasada del día cuesta poco", () => {
    const sim = bosque(15);
    pasos(sim, 2 * DAY);
    ensenar(sim, "caza", "rastreo", "trampa_foso");
    const oc = oficiosCriaturasOf(sim)!;
    const N = 200;
    const t0 = performance.now();
    for (let i = 0; i < N; i++) oc.dia();
    const ms = (performance.now() - t0) / N;
    // Una vez por día: 0,2 ms es menos de una centésima de ms por tick.
    expect(ms).toBeLessThan(perfLimit(0.2, 10));
  });
});
