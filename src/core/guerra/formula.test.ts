/**
 * Fase 9, tramo 0: propiedades de la fórmula del choque (`formula.ts`) y del contrato (`api.ts`). Ver "Fase 9: guerra y
 * diplomacia" en docs/diseno.md (reglas 8, 10 y 12, pruebas 4, 7, 9 y 10).
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { Rng } from "../rng";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { perfLimit } from "../testing/perf";
import {
  aguante,
  aguanteInicial,
  fuerzaGrupo,
  fuerzaLuchador,
  herida,
  lance,
  resolverResumido,
  FORMULA,
  type Azar,
} from "./formula";
import {
  BLOQUES_GUERRA,
  DIAS_AVISO_MIN,
  FLUJOS_GUERRA,
  HORAS_HERIDA_MUERTE,
  amenazasValidas,
  armasDe,
  ganasFe,
  ganchosDe,
  luchadoresExtra,
  modsDe,
  tramoDeGanas,
  type ChoqueEntrada,
  type Golpe,
  type GrupoResumido,
  type Luchador,
  type Lugar,
  type Modificador,
} from "./api";

const LLANO: Lugar = { muro: 0, puerta: 0, ancho: 0, altura: false, noche: false, trampas: [] };
const luch = (i: number, o: Partial<Luchador> = {}): Luchador => ({ agente: i, persona: i, combate: 5, arma: 5, armadura: 4, animo: 0, causa: `luchador ${i}`, ...o });
const grupo = (n: number, base = 0, o: Partial<Luchador> = {}): Luchador[] => Array.from({ length: n }, (_, i) => luch(base + i, o));
const entrada = (a: Luchador[] | GrupoResumido, b: Luchador[] | GrupoResumido, lugar = LLANO, defiende: 0 | 1 = 0): ChoqueEntrada => ({
  guerra: 0,
  atacante: { k: "clan", clan: 1 },
  defensor: { k: "colonia", ciudad: 0 },
  nuestros: a,
  ellos: b,
  lugar,
  postura: "salir",
  defiende,
});
const golpe = (grado: Golpe["grado"], bando: 0 | 1 = 0): Golpe => ({ lance: 1, bando, a: 0, persona: 0, grado, de: "x", avisoHoras: 0, enElActo: false, secuela: false });

afterEach(() => vi.restoreAllMocks());

describe("fuerza: monotonía", () => {
  it("más Combate, arma, armadura o ánimo nunca baja la fuerza de un luchador", () => {
    const campos = ["combate", "arma", "armadura", "animo"] as const;
    for (const c of campos) {
      let prev = -1;
      for (let v = c === "animo" ? -100 : 0; v <= (c === "animo" ? 100 : 30); v++) {
        const f = fuerzaLuchador(luch(0, { [c]: v }));
        expect(f).toBeGreaterThanOrEqual(prev);
        expect(f).toBeGreaterThanOrEqual(1);
        prev = f;
      }
    }
    expect(fuerzaLuchador(luch(0, { combate: 20 }))).toBeGreaterThan(fuerzaLuchador(luch(0, { combate: 0 })));
  });

  it("sumar un luchador no baja la fuerza; el frente angosto la topa", () => {
    let prev = 0;
    for (let n = 0; n <= 30; n++) {
      const f = fuerzaGrupo(grupo(n), LLANO, [], 0, 1).fuerza;
      expect(f).toBeGreaterThanOrEqual(prev);
      prev = f;
    }
    const angosto: Lugar = { ...LLANO, ancho: 1 };
    const r = fuerzaGrupo(grupo(30), angosto, [], 0, 1);
    expect(r.frente).toBe(FORMULA.porAncho);
    expect(r.fuerza).toBe(fuerzaGrupo(grupo(FORMULA.porAncho), LLANO, [], 0, 1).fuerza);
    expect(r.causas.join(" ")).toMatch(/caben en el frente/);
  });

  it("muro, almenas, altura y noche ayudan solo a quien defiende", () => {
    const g = grupo(10);
    const f = (l: Partial<Lugar>, lado: 0 | 1) => fuerzaGrupo(g, { ...LLANO, ...l }, [], lado, 0).fuerza;
    expect(f({ muro: 1 }, 0)).toBeGreaterThan(f({}, 0));
    expect(f({ muro: 2 }, 0)).toBeGreaterThan(f({ muro: 1 }, 0));
    expect(f({ altura: true }, 0)).toBeGreaterThan(f({}, 0));
    expect(f({ noche: true }, 0)).toBeGreaterThan(f({}, 0));
    expect(f({ muro: 2, altura: true, noche: true }, 1)).toBe(f({}, 1));
  });

  it("los modificadores con causa cambian la fuerza; sin causa no cuentan", () => {
    const g = grupo(10);
    const base = fuerzaGrupo(g, LLANO, [], 1, 0);
    const niebla: Modificador = { bando: 1, fuerzaPct: -20, aguante: 0, golpes: [], causa: "Su hechicera nubló la boca: −20 %" };
    const r = fuerzaGrupo(g, LLANO, [niebla], 1, 0);
    expect(r.fuerza).toBeLessThan(base.fuerza);
    expect(r.causas).toContain(niebla.causa);
    expect(fuerzaGrupo(g, LLANO, [{ ...niebla, causa: "  " }], 1, 0).fuerza).toBe(base.fuerza);
    expect(fuerzaGrupo(g, LLANO, [{ ...niebla, bando: 0 }], 1, 0).fuerza).toBe(base.fuerza);
  });

  it("la trampa quita fuerza solo a quien ataca, y la recordada quita menos (prueba 7)", () => {
    const g = grupo(10);
    const zanja = { id: 1, tipo: "zanja", fuerza: 60, recordada: false, causa: "La zanja de puntas" };
    const sin = fuerzaGrupo(g, LLANO, [], 1, 0).fuerza;
    const nueva = fuerzaGrupo(g, { ...LLANO, trampas: [zanja] }, [], 1, 0).fuerza;
    const vieja = fuerzaGrupo(g, { ...LLANO, trampas: [{ ...zanja, recordada: true }] }, [], 1, 0).fuerza;
    expect(sin - nueva).toBe(60);
    expect(sin - vieja).toBeGreaterThan(0);
    expect(sin - vieja).toBeLessThan(sin - nueva);
    expect(fuerzaGrupo(g, { ...LLANO, trampas: [zanja] }, [], 0, 0).fuerza).toBe(fuerzaGrupo(g, LLANO, [], 0, 0).fuerza);
  });

  it("el grupo resumido escala con sus cabezas como los luchadores", () => {
    const g = grupo(20);
    const total = fuerzaGrupo(g, LLANO, [], 0, 1).fuerza;
    const res: GrupoResumido = { n: 20, fuerza: total, aguante: 0, nombrados: g.slice(0, 3) };
    expect(fuerzaGrupo(res, LLANO, [], 0, 1).fuerza).toBe(total);
    expect(fuerzaGrupo(res, { ...LLANO, ancho: 1 }, [], 0, 1).fuerza).toBe(Math.floor((total * 3) / 20));
  });
});

describe("heridas: muerte con aviso (regla 10, prueba 4)", () => {
  it("en clásico la herida de muerte deja 24 horas de aviso (David, 2026-12-24) y nunca mata en el acto", () => {
    const rng = new Rng(1, "choque");
    const vistas = new Set<number>();
    for (let i = 0; i < 3000; i++) {
      const h = herida(rng, "muerte", "clasico");
      expect(h.grado).toBe("muerte");
      expect(h.enElActo).toBe(false);
      expect(h.avisoHoras).toBe(HORAS_HERIDA_MUERTE.max);
      vistas.add(h.avisoHoras);
    }
    expect([...vistas]).toEqual([24]);
  });

  it("en calmo nadie muere: el golpe de muerte deja secuela", () => {
    const rng = new Rng(2, "choque");
    for (let i = 0; i < 500; i++) {
      const h = herida(rng, "muerte", "calmo");
      expect(h.grado).toBe("grave");
      expect(h.secuela).toBe(true);
    }
  });

  it("en caótico puede matar en el acto, y si no, avisa igual", () => {
    const rng = new Rng(3, "choque");
    let acto = 0;
    for (let i = 0; i < 2000; i++) {
      const h = herida(rng, "muerte", "caotico");
      if (h.enElActo) acto++;
      else {
        expect(h.avisoHoras).toBeGreaterThanOrEqual(HORAS_HERIDA_MUERTE.min);
        expect(h.avisoHoras).toBeLessThanOrEqual(HORAS_HERIDA_MUERTE.max);
      }
    }
    expect(acto).toBeGreaterThan(0);
    expect(acto).toBeLessThan(2000);
  });

  it("una de cada tres graves deja secuela, más o menos", () => {
    const rng = new Rng(4, "choque");
    let s = 0;
    for (let i = 0; i < 3000; i++) if (herida(rng, "grave", "clasico").secuela) s++;
    expect(s).toBeGreaterThan(800);
    expect(s).toBeLessThan(1200);
  });

  it("en calmo ningún lance deja un golpe de muerte, tampoco los de la magia; en clásico la magia avisa", () => {
    const magia: Modificador = { bando: 1, fuerzaPct: 0, aguante: 0, golpes: [golpe("muerte", 0)], causa: "Un rayo de su sacerdote" };
    for (let s = 0; s < 40; s++) {
      const rng = new Rng(s, "choque");
      const r = lance(rng, grupo(30, 0, { arma: 30 }), grupo(30, 100, { arma: 30 }), LLANO, [magia], { lance: 1, defiende: 0, dificultad: "calmo" });
      expect(r.golpes.some((g) => g.grado === "muerte")).toBe(false);
      const c = lance(new Rng(s, "choque"), grupo(5), grupo(5, 100), LLANO, [magia], { lance: 1, defiende: 0, dificultad: "clasico" });
      for (const g of c.golpes) if (g.grado === "muerte") expect(g.avisoHoras).toBeGreaterThanOrEqual(6);
      expect(c.golpes.some((g) => g.de === "x" || g.de === magia.causa)).toBe(true);
    }
  });
});

describe("lance y aguante", () => {
  it("es determinista y solo usa el azar que recibe (nunca Math.random)", () => {
    vi.spyOn(Math, "random").mockImplementation(() => {
      throw new Error("Math.random en la fórmula");
    });
    const e = entrada(grupo(20), grupo(25, 100));
    const a = resolverResumido(new Rng(9, "choque"), e, { dificultad: "clasico" });
    const b = resolverResumido(new Rng(9, "choque"), e, { dificultad: "clasico" });
    expect(b).toEqual(a);
    // Con un azar que cuenta, el mismo número de llamadas.
    let llamadas = 0;
    const r0 = new Rng(9, "choque");
    const cuenta: Azar = { int: (n) => (llamadas++, r0.int(n)) };
    resolverResumido(cuenta, e, { dificultad: "clasico" });
    expect(llamadas).toBeGreaterThan(0);
  });

  it("la puerta trancada: el atacante golpea la puerta y no a la gente", () => {
    const lugar: Lugar = { ...LLANO, puerta: 200, muro: 1 };
    const r = lance(new Rng(5, "choque"), grupo(10), grupo(40, 100), lugar, [], { lance: 1, defiende: 0, dificultad: "clasico" });
    expect(r.puerta).toBeLessThan(200);
    expect(r.golpes.every((g) => g.bando === 1)).toBe(true);
    const guarda: Modificador = { bando: 0, fuerzaPct: 0, aguante: 0, golpes: [], causa: "La marca de guarda en la puerta", puerta: 50 };
    const g2 = lance(new Rng(5, "choque"), grupo(10), grupo(40, 100), lugar, [guarda], { lance: 1, defiende: 0, dificultad: "clasico" });
    expect(g2.puerta).toBe(r.puerta + 50);
    const sinCausa = lance(new Rng(5, "choque"), grupo(10), grupo(40, 100), lugar, [{ ...guarda, causa: "" }], { lance: 1, defiende: 0, dificultad: "clasico" });
    expect(sinCausa.puerta).toBe(r.puerta);
  });

  it("más golpes, o más graves, nunca suben el aguante", () => {
    let prev = 100;
    const gs: Golpe[] = [];
    for (let i = 0; i < 20; i++) {
      gs.push(golpe("leve"));
      const v = aguante(100, gs, 0, 20);
      expect(v).toBeLessThanOrEqual(prev);
      prev = v;
    }
    expect(aguante(100, [golpe("grave")], 0, 10)).toBeLessThan(aguante(100, [golpe("leve")], 0, 10));
    expect(aguante(100, [golpe("muerte")], 0, 10)).toBeLessThan(aguante(100, [golpe("grave")], 0, 10));
    expect(aguante(100, [golpe("grave", 1)], 0, 10)).toBe(100);
    expect(aguanteInicial(0, 0, true, [])).toBeGreaterThan(aguanteInicial(0, 0, false, []));
  });

  it("el lado más fuerte gana casi siempre; los lances van de 2 a 8", () => {
    let gananFuertes = 0;
    for (let s = 0; s < 60; s++) {
      const r = resolverResumido(new Rng(s, "campana"), entrada(grupo(25, 0, { combate: 10, arma: 15 }), grupo(25, 100, { combate: 2, arma: 0 })), { dificultad: "clasico" });
      expect(r.lances).toBeGreaterThanOrEqual(1);
      expect(r.lances).toBeLessThanOrEqual(8);
      if (r.cede) expect(r.lances).toBeGreaterThanOrEqual(2);
      if (r.cede === "ellos") gananFuertes++;
    }
    expect(gananFuertes).toBeGreaterThan(45);
  });

  it("el choque resumido con un grupo sin nombres reparte golpes por nombre entre los nombrados", () => {
    const nombrados = grupo(4);
    const g: GrupoResumido = { n: 30, fuerza: 30 * fuerzaLuchador(nombrados[0]), aguante: 0, nombrados };
    const r = resolverResumido(new Rng(11, "campana"), entrada(g, grupo(30, 100)), { dificultad: "clasico" });
    const nuestros = r.golpes.filter((x) => x.bando === 0);
    expect(nuestros.length).toBeGreaterThan(0);
    for (const x of nuestros) expect(x.a === -1 || x.a < 4).toBe(true);
  });
});

describe("costo O(n) (prueba 10)", () => {
  it("fuerza y lance de 100 000 por lado en poco tiempo; los golpes no pasan del frente", () => {
    const a = grupo(100_000);
    const b = grupo(100_000, 200_000);
    const t0 = performance.now();
    const f = fuerzaGrupo(a, LLANO, [], 0, 1);
    const r = lance(new Rng(1, "choque"), a, b, { ...LLANO, ancho: 4 }, [], { lance: 1, defiende: 0, dificultad: "clasico" });
    const ms = performance.now() - t0;
    expect(f.frente).toBe(100_000);
    expect(r.golpes.length).toBeLessThanOrEqual(2 * 4 * FORMULA.porAncho);
    expect(ms).toBeLessThan(perfLimit(60));
  });

  it("un choque resumido de 60 contra 40 tarda menos de 2 ms", () => {
    const e = entrada(grupo(60), grupo(40, 100));
    resolverResumido(new Rng(1, "choque"), e, { dificultad: "clasico" });
    const t0 = performance.now();
    for (let i = 0; i < 50; i++) resolverResumido(new Rng(i, "choque"), e, { dificultad: "clasico" });
    expect((performance.now() - t0) / 50).toBeLessThan(perfLimit(2));
  });
});

describe("contrato", () => {
  it("tramos de las ganas y días mínimos de aviso por dificultad", () => {
    expect([0, 29, 30, 54, 55, 74, 75, 100].map(tramoDeGanas)).toEqual(["calma", "calma", "recelo", "recelo", "afilan", "afilan", "puerta", "puerta"]);
    expect(DIAS_AVISO_MIN.calmo).toBe(15);
    expect(DIAS_AVISO_MIN.clasico).toBe(10);
    expect(DIAS_AVISO_MIN.caotico).toBe(6);
  });

  it("sin ganchos todo funciona; los ganchos sin causa o sin aviso se descartan", () => {
    const sim = {};
    const g = ganchosDe(sim);
    expect(ganchosDe(sim)).toBe(g);
    expect(armasDe(g, 3)).toEqual({ arma: 0, armadura: 0, causa: "sin armas" });
    expect(luchadoresExtra(g, 0)).toEqual([]);
    g.armas = { fuerza: () => ({ arma: 9, armadura: 4, causa: "" }) };
    expect(armasDe(g, 3).arma).toBe(0);
    g.armas = { fuerza: () => ({ arma: 9, armadura: 4, causa: "lanza de guerra buena" }) };
    expect(armasDe(g, 3).arma).toBe(9);
    g.luchadores.push({ extra: () => [luch(1, { causa: "" }), luch(2, { criatura: 7, causa: "el oso de guerra" })] });
    expect(luchadoresExtra(g, 0).map((l) => l.agente)).toEqual([2]);
    const bestia = { bando: { k: "bestia" as const, id: 1 }, objetivo: "comer" as const, grupo: { n: 1, fuerza: 90, aguante: 0, nombrados: [] }, causa: "Tiene hambre", aviso: "Huellas en la vega", avisoTick: 0, llegaTick: 2400 };
    g.amenazas.push({ pendientes: () => [bestia, { ...bestia, aviso: "" }, { ...bestia, llegaTick: 10 }] });
    expect(amenazasValidas(g)).toHaveLength(1);
    g.magia.push({ lance: () => [{ bando: 1, fuerzaPct: 10, aguante: 0, golpes: [], causa: "" }], conocida: () => [] });
    expect(modsDe(g, entrada([], []), 1)).toEqual([]);
    g.fe.push({ ganas: () => ({ p: 12, frase: "Su dios pide la piedra roja" }), perjurio: () => "" });
    g.fe.push({ ganas: () => ({ p: 30, frase: "" }), perjurio: () => "" });
    expect(ganasFe(g, 0)).toEqual([{ frase: "Su dios pide la piedra roja", p: 12 }]);
  });

  it("los bloques y flujos reservados no los usa nadie todavía (el hash no cambia)", () => {
    const sim = new Sim({ w: 32, h: 32, d: 3, seed: 2026, colonists: 5 });
    registerSystems(sim);
    for (let t = 0; t < 1300; t++) sim.step();
    for (const b of BLOQUES_GUERRA) expect(sim.saveHooks.has(b)).toBe(false);
    for (const f of FLUJOS_GUERRA) expect(sim.rngs.has(f)).toBe(false);
  });
});
