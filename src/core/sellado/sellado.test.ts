/**
 * Fase 11, tramo 11g: las Estrellas Profundas (src/core/sellado). Lo que pide la fila 11g ("Lista cuando"), con la era
 * puesta a mano (`darSellado`): un barrio sellado con 40 enanos y cinco plantas mantiene el aire; con la puerta abierta
 * en la fiesta baja y avisa al 40 %; nadie muere en el acto en calmo y clásico (en desquiciado sí, con su causa); un año
 * de agua cerrada se sostiene reponiendo lo perdido; costo por cuarto, no por casilla. Y lo que no espera a 11c: los
 * tanques (la luz por `ganchosIndustria(sim).rayo`, con su hueco), el pozo de calor y el sol de abajo leídos por
 * `HondoHook` con un mapa hondo armado (10f), guardar y seguir, y la huella de siempre sin el tramo.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { Activity, Tier } from "../agents";
import { registerSystems, systemsState } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { eventsOf } from "../events";
import { TICKS_PER_DAY } from "../calendar";
import { CONTRAST_SITES } from "../testing/lugares";
import { mejorDe } from "../testing/perf";
import { DEFAULT_SITE, Geology, type SiteParams } from "../world/site";
import { generarMapaHondo } from "../worldgen-hondo";
import {
  SELLADO_BLOB, SELLADO_STREAM, AIRE_AVISO, AIRE_FALTA, aguaCerradaDia, ganchosIndustria, oirIndustria, potenciaDe, aireEn,
  medirPruebaIndustria, type EventoIndustria,
} from "../industria/api";
import { ganchosEdades } from "../edades/api";
import { aireOf } from "../systems/aire";
import { rellenar, aguaCerradaUnidades } from "./aire";
import { selladoOf, type Sellado } from "./index";
import { darSellado, ponerSellado, levantarSellado, fiestaEnPuerta, horasSellado } from "./testkit";
import { PLANTA_VIDA_H } from "../../content/sellado";

const SELVA = CONTRAST_SITES.selva;
type Dif = "calmo" | "clasico" | "caotico";

/** Mapa llano: superficie abierta y roca debajo. */
function llano(seed = 3, dificultad?: Dif, eventos = false): Sim {
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 2, site: SELVA });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  registerSystems(sim, { events: eventos ? { director: false, goals: false } : false, ...(dificultad ? { dificultad } : {}) } as never);
  sim.stock.stone = 2000;
  sim.stock.food = 500;
  return sim;
}

function rect(sim: Sim, x0: number, y0: number, x1: number, y1: number, z: number, t: Tile): void {
  const m = sim.map;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m.setTile(m.idx(x, y, z), t);
}

/**
 * Un cuarto de `lado` × `lado` en el nivel z desde (10,10), su puerta en (10 + lado, 10) y un pasillo hasta una
 * escalera (el pasillo no cierra: por ahí sale el aire). Devuelve la casilla de la puerta.
 */
function cuarto(sim: Sim, lado: number, z: number): { puerta: number; dentro: (k: number) => number } {
  const m = sim.map;
  rect(sim, 10, 10, 9 + lado, 9 + lado, z, Tile.Open);
  const px = 10 + lado;
  rect(sim, px, 10, px + 6, 10, z, Tile.Open);
  m.setTile(m.idx(px + 6, 10, z), Tile.Stair);
  return { puerta: m.idx(px, 10, z), dentro: (k: number) => m.idx(10 + (k % lado), 10 + Math.floor(k / lado) % lado, z) };
}

/** `n` enanos nuevos dentro del cuarto (N0). */
function gente(sim: Sim, n: number, dentro: (k: number) => number): number[] {
  const out: number[] = [];
  for (let k = 0; k < n; k++) out.push(sim.agents.nameId[sim.spawn(dentro(k + 7), Tier.Detailed)]);
  return out;
}

function oir(sim: Sim): EventoIndustria[] {
  const o: EventoIndustria[] = [];
  oirIndustria(sim, (e) => o.push(e));
  return o;
}

const pct = (s: Sellado) => aireEn(s.sim, s.cuartos[0].key);
const muertos = (sim: Sim) => {
  let n = 0;
  for (let a = 0; a < sim.agents.count; a++) if (sim.agents.tier[a] !== Tier.Free && sim.agents.activity[a] === Activity.Dead) n++;
  return n;
};

describe("11g · cuentas puras", () => {
  it("el cuarto cierra solo sin escaleras, bajo tierra y sin pasar del tope", () => {
    const sim = llano();
    const m = sim.map;
    const { puerta } = cuarto(sim, 6, 1);
    const esP = (i: number) => i === puerta;
    const r = rellenar(m, m.idx(12, 12, 1), esP, 4096);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.cuarto.tiles.length).toBe(36);
      expect(r.cuarto.puertas).toEqual([puerta]);
    }
    expect(rellenar(m, m.idx(18, 10, 1), esP, 4096).ok).toBe(false); // el pasillo con su escalera
    expect(rellenar(m, m.idx(12, 12, 1), esP, 20).ok).toBe(false); // más grande que el tope
    expect(rellenar(m, m.idx(12, 12, 1), () => false, 4096).ok).toBe(false); // sin puerta: sale por el pasillo
    m.setTile(m.idx(13, 13, 1), Tile.Stair);
    expect(rellenar(m, m.idx(12, 12, 1), esP, 4096).ok).toBe(false); // una escalera adentro: el aire se va por ella
    expect(rellenar(m, m.idx(12, 12, 0), esP, 4096).ok).toBe(false); // la superficie no se sella
  });

  it("el agua cerrada en unidades es la del contrato con un tanque de 100", () => {
    for (const [n, b, e] of [[100, 40, 0], [50, 7, 3], [3, 100, 0], [90, 0, 20]])
      expect(aguaCerradaUnidades(n, 100, b, e, 90)).toBe(aguaCerradaDia(n, b, e));
  });
});

describe("11g · el aire de un barrio sellado", () => {
  it("40 enanos y cinco plantas: el aire se mantiene; sin la puerta, el cuarto no existe y todo respira como siempre", () => {
    const sim = llano(5);
    const s = darSellado(sim);
    const { puerta, dentro } = cuarto(sim, 20, 1);
    expect(aireEn(sim, dentro(0))).toBe(100);
    ponerSellado(sim, "sello", puerta);
    for (let k = 0; k < 5; k++) ponerSellado(sim, "planta_aire", dentro(40 + k * 41));
    levantarSellado(sim);
    gente(sim, 40, dentro);
    horasSellado(sim, 1);
    expect(s.cuartos.length).toBe(1);
    expect(s.gente[0]).toBe(40);
    const oidos = oir(sim);
    let min = 100;
    horasSellado(sim, 24 * 10, () => void (min = Math.min(min, pct(s))));
    expect(min).toBeGreaterThanOrEqual(AIRE_AVISO);
    expect(oidos.some((e) => e.k === "aire:bajo")).toBe(false);
    expect(medirPruebaIndustria(sim, "estrellas_aire")!.ok).toBe(true);
    expect(s.tarjeta(dentro(40))!.lineas.join(" ")).toMatch(/Nadie mide la fuerza/);
    // Cuatro plantas no alcanzan: baja con su causa en palabras.
    sim.apply({ type: "sellado", act: "quitar", pos: dentro(40) } as never);
    horasSellado(sim, 24 * 14);
    expect(pct(s)).toBeLessThan(AIRE_AVISO);
    expect(oidos.find((e) => e.k === "aire:bajo")!.causa).toMatch(/son 40 a respirar y el cuarto fabrica 32/);
  });

  it("la puerta abierta en la fiesta (en lo hondo, donde la roca no respira) baja el aire, avisa al 40 % y nombra a quien la dejó", () => {
    const { sim, s, puerta, dentro } = honda("clasico");
    for (let k = 0; k < 6; k++) ponerSellado(sim, "planta_aire", dentro(40 + k * 41));
    levantarSellado(sim);
    expect(s.afuera(35)).toBe(30);
    horasSellado(sim, 80); // las plantas llenan el cuarto, que nació con el aire de la roca honda
    expect(pct(s)).toBe(100);
    const quien = gente(sim, 40, dentro)[0];
    sim.apply({ type: "sellado", act: "quitar", pos: dentro(40) } as never);
    horasSellado(sim, 24);
    expect(pct(s)).toBe(100);
    const oidos = oir(sim);
    fiestaEnPuerta(sim, puerta, quien);
    horasSellado(sim, 3);
    expect(pct(s)).toBeLessThan(AIRE_AVISO);
    const e = oidos.find((x) => x.k === "aire:bajo")!;
    expect(e.persona).toBe(quien);
    expect(e.causa).toMatch(/fiesta/);
    expect(s.tarjeta(puerta)!.lineas.join(" ")).toMatch(/Puerta abierta: la dejó/);
    expect(sim.cards.some((c) => c.source === "ind:sellado:aire")).toBe(false); // clásico: la señal, sin carta
    // Se cierra sola al terminar la fiesta; con cinco plantas para 40, el aire queda donde lo dejó la puerta (no se
    // vuelve a llenar solo) y con una sexta sube otra vez.
    horasSellado(sim, 8);
    expect(s.obraEn(puerta)!.abierta).toBe(0);
    const tras = pct(s);
    horasSellado(sim, 24);
    expect(pct(s)).toBe(tras);
    ponerSellado(sim, "planta_aire", dentro(300));
    levantarSellado(sim);
    horasSellado(sim, 24 * 6);
    expect(pct(s)).toBeGreaterThan(AIRE_AVISO);
  });

  for (const dif of ["calmo", "clasico", "caotico"] as Dif[])
    it(`sin planta el aire falta: en ${dif} ${dif === "caotico" ? "muere quien queda, con su causa" : "nadie muere en el acto (se desmaya)"}`, () => {
      const sim = llano(7, dif, true);
      const s = darSellado(sim);
      const { puerta, dentro } = cuarto(sim, 4, 1);
      ponerSellado(sim, "sello", puerta);
      levantarSellado(sim);
      const ids = gente(sim, 10, dentro);
      const oidos = oir(sim);
      horasSellado(sim, 60);
      expect(oidos.some((e) => e.k === "aire:bajo")).toBe(true);
      expect(oidos.some((e) => e.k === "aire:falta")).toBe(true);
      expect(pct(s)).toBe(0);
      const heridos = ids.filter((p) => eventsOf(sim)!.ctx.injured(p)).length;
      if (dif === "caotico") expect(muertos(sim)).toBeGreaterThan(0);
      else {
        expect(muertos(sim)).toBe(0);
        expect(heridos).toBeGreaterThan(0);
      }
      expect(sim.cards.some((c) => c.source === "ind:sellado:aire")).toBe(dif === "calmo");
    });
});


describe("11g · el agua cerrada", () => {
  it("un año de agua cerrada se sostiene reponiendo lo perdido; sin fuente, la tarjeta dice para cuántos días alcanza y baja", () => {
    const sim = llano(9);
    const s = darSellado(sim);
    const { puerta, dentro } = cuarto(sim, 20, 1);
    sim.map.setTile(sim.map.idx(15, 15, 2), Tile.Water); // la cuenca de abajo
    ponerSellado(sim, "sello", puerta);
    for (let k = 0; k < 6; k++) ponerSellado(sim, "planta_aire", dentro(40 + k * 41));
    ponerSellado(sim, "tanque_agua", dentro(126));
    ponerSellado(sim, "tanque_agua", dentro(127));
    levantarSellado(sim);
    gente(sim, 40, dentro);
    horasSellado(sim, 24 * 61);
    expect(medirPruebaIndustria(sim, "estrellas_agua")!.ok).toBe(true);
    expect(s.estado.get(s.cuartos[0].key)!.agua).toBe(200);
    expect(s.tarjeta(dentro(126))!.lineas.join(" ")).toMatch(/Alcanza para 50 días sin reponer/);
    // Se seca la fuente: baja 4 por día y lo avisa (se ve en el tanque).
    sim.map.setTile(sim.map.idx(15, 15, 2), Tile.Rock);
    const oidos = oir(sim);
    horasSellado(sim, 24 * 40);
    expect(oidos.some((e) => e.k === "agua_cerrada:baja")).toBe(true);
    expect(s.estado.get(s.cuartos[0].key)!.agua).toBe(200 - 40 * 4);
  });
});

describe("11g · tanques de cultivo", () => {
  it("las algas piden luz blanca: sin red de rayo no crecen (el hueco lo dice); con luz dan aire y comida; con agua sucia enferman y gastan aire", () => {
    const sim = llano(11);
    const s = darSellado(sim);
    const { puerta, dentro } = cuarto(sim, 6, 1);
    sim.map.setTile(sim.map.idx(12, 12, 2), Tile.Water);
    ponerSellado(sim, "sello", puerta);
    ponerSellado(sim, "tanque_agua", dentro(1));
    ponerSellado(sim, "tanque_cultivo", dentro(2));
    ponerSellado(sim, "tanque_cultivo", dentro(3));
    levantarSellado(sim);
    sim.apply({ type: "sellado", act: "cultivo", pos: dentro(3), c: "hongos" } as never);
    horasSellado(sim, 48);
    const algas = s.obraEn(dentro(2))!, hongos = s.obraEn(dentro(3))!;
    expect(s.creceTanque(algas).pct).toBe(0);
    expect(s.tarjeta(dentro(2))!.lineas.join(" ")).toMatch(/no hay red de rayo/);
    expect(s.creceTanque(hongos).pct).toBe(100); // los hongos no piden luz
    // Con la luz de 11c (un gancho armado a mano).
    ganchosIndustria(sim).rayo = { luz: () => true };
    expect(s.creceTanque(algas).pct).toBe(100);
    gente(sim, 2, dentro);
    const comida = sim.stock.food;
    horasSellado(sim, 24);
    expect(sim.stock.food).toBeGreaterThan(comida);
    expect(pct(s)).toBe(100); // dos respiran, las algas dan dos
    // El agua que repone viene sucia (11b, armado a mano): enferman, se publica y el cuarto gasta más.
    ganchosIndustria(sim).sucio = { cuenca: () => 60, barrio: () => 0 };
    const oidos = oir(sim);
    horasSellado(sim, 48);
    expect(algas.enfermo).toBe(1);
    expect(oidos.find((e) => e.k === "tanque:enfermo")!.causa).toMatch(/sucia/);
    expect(pct(s)).toBeLessThan(100);
    ganchosIndustria(sim).sucio = { cuenca: () => 0, barrio: () => 0 };
    horasSellado(sim, 24 * 5);
    expect(algas.enfermo).toBe(0);
  });
});

// ------------------------------------------------------------------------- lo hondo (10f, mapa armado)

const W = 64, D = 56;
const SITE: SiteParams = { ...DEFAULT_SITE, seed: 77, geology: Geology.Ignea, elevation: 50 };

function honda(dif: Dif = "clasico", eventos = false) {
  const sim = new Sim({ w: W, h: W, d: D, seed: 3, colonists: 2, site: SITE });
  const mh = generarMapaHondo(W, W, D, 3, SITE);
  sim.map.tiles.set(mh.tiles);
  sim.map.mats.set(mh.mats);
  registerSystems(sim, { dificultad: dif, world: false, events: eventos ? { director: false, goals: false } : false } as never);
  sim.stock.stone = 3000;
  const s = darSellado(sim);
  // Un cuarto de 20 × 20 en la roca honda (nivel 35), cerrado: roca alrededor y encima.
  const m = sim.map;
  for (let y = 8; y <= 40; y++) for (let x = 8; x <= 40; x++) for (const z of [34, 35, 36]) m.setTile(m.idx(x, y, z), Tile.Rock);
  const { puerta, dentro } = cuarto(sim, 20, 35);
  ponerSellado(sim, "sello", puerta);
  levantarSellado(sim);
  return { sim, s, puerta, dentro };
}

describe("11g · lo hondo: pozo de calor y sol de abajo (HondoHook, mapa armado)", () => {
  it("sin lo hondo el pozo no se puede poner y dice por qué; en la roca honda da 300 y calienta su cuarto", () => {
    const sim = llano(13);
    const s = darSellado(sim);
    const { dentro } = cuarto(sim, 6, 1);
    expect(s.probar("pozo_calor", dentro(0))).toMatch(/no hay roca honda/);
    const r = honda();
    expect(ganchosEdades(r.sim).hondo!.capa(35)).toBe("roca_honda");
    expect(r.s.probar("pozo_calor", r.dentro(0))).toBeNull();
    ponerSellado(r.sim, "pozo_calor", r.dentro(0));
    levantarSellado(r.sim);
    expect(potenciaDe(r.sim).n).toBe(300);
    horasSellado(r.sim, 1);
    expect(r.s.calorDe(r.s.cuartos[0])).toBe(60);
    expect(r.s.tarjeta(r.dentro(0))!.lineas.join(" ")).toMatch(/Calor: caliente/);
  });

  for (const bajar of [false, true])
    it(bajar ? "cavar de más avisa y bajar el pozo a la mitad lo evita" : "cavar de más junto al pozo avisa con sus días (es invisible) y el calor sube", () => {
      const { sim, s, dentro } = honda("clasico");
      ponerSellado(sim, "pozo_calor", dentro(0));
      levantarSellado(sim);
      const m = sim.map;
      const h = ganchosEdades(sim).hondo!;
      let mar = 0;
      while (h.capa(mar) !== "mar_de_brasa") mar++;
      const oidos = oir(sim);
      // Se cava junto al pozo, a dos niveles de la brasa (como lo hace el trabajo de excavar).
      const i = m.idx(11, 11, mar - 2);
      const t = m.tiles[i];
      m.setTile(i, Tile.Open);
      systemsState(sim)!.digHook?.(t, 0, i, m.mats[i]);
      expect(h.abiertoHasta()).toBe(mar - 2);
      horasSellado(sim, 1);
      const carta = sim.cards.find((c) => c.source === "ind:sellado:calor")!;
      expect(carta.text).toMatch(/5 días/);
      expect(oidos.some((e) => e.k === "pozo_calor:sube")).toBe(false);
      if (bajar) sim.apply({ type: "choose", card: carta.id, option: 0 });
      horasSellado(sim, 24 * 6);
      if (bajar) {
        expect(oidos.some((e) => e.k === "pozo_calor:sube")).toBe(false);
        expect(potenciaDe(sim).n).toBe(150);
      } else {
        expect(oidos.find((e) => e.k === "pozo_calor:sube")!.causa).toMatch(/Mar de Brasa/);
        expect(s.calorDe(s.cuartos[0])).toBe(100);
      }
    });

  it("el sol de abajo da 600 con guardia y sello; sin guardia avisa: apagarlo pierde la fuerza, arriesgar lo desborda", () => {
    for (const op of [0, 1]) {
      const { sim, s, dentro } = honda("clasico", true);
      ponerSellado(sim, "sol_de_abajo", dentro(5));
      levantarSellado(sim);
      const sol = s.obraEn(dentro(5))!;
      const guardia = gente(sim, 1, dentro)[0];
      sim.apply({ type: "sellado", act: "guardia", pos: dentro(5), persona: guardia } as never);
      horasSellado(sim, 24);
      expect(potenciaDe(sim).n).toBe(600);
      expect(sim.cards.some((c) => c.source === "ind:sellado:sol")).toBe(false);
      sol.guardia = -1; // nadie hace guardia
      horasSellado(sim, 1);
      const carta = sim.cards.find((c) => c.source === "ind:sellado:sol")!;
      expect(carta.text).toMatch(/Nadie hace guardia/);
      sim.apply({ type: "choose", card: carta.id, option: op });
      horasSellado(sim, 24 * 4);
      expect(potenciaDe(sim).n).toBe(0);
      expect(sim.cards.some((c) => c.source === "ind:sellado:desborda")).toBe(op === 1);
      if (op === 1) expect(s.calorDe(s.cuartos[0])).toBe(100);
    }
  });
});

describe("11g · guardado, huella y costo", () => {
  it("una partida sin el tramo no crea el bloque ni el flujo, y su huella es la de sin sellado", () => {
    const a = new Sim({ w: 48, h: 48, d: 3, seed: 11, colonists: 5, site: SELVA });
    registerSystems(a, { events: false });
    const b = new Sim({ w: 48, h: 48, d: 3, seed: 11, colonists: 5, site: SELVA });
    registerSystems(b, { events: false, sellado: false } as never);
    for (let t = 0; t < TICKS_PER_DAY * 2; t++) {
      a.step();
      b.step();
    }
    expect(a.saveHooks.has(SELLADO_BLOB)).toBe(false);
    expect((a as unknown as { rngs: Map<string, unknown> }).rngs.has(SELLADO_STREAM)).toBe(false);
    expect(ganchosIndustria(a).sellado).toBeNull();
    expect(stateHash(a)).toBe(stateHash(b));
  });

  it("guardar a mitad (cuarto sellado con gente, aire bajando, tanques) y seguir = no guardar", () => {
    const make = () => {
      const sim = llano(17);
      darSellado(sim);
      const { puerta, dentro } = cuarto(sim, 8, 1);
      sim.map.setTile(sim.map.idx(12, 12, 2), Tile.Water);
      ponerSellado(sim, "sello", puerta);
      ponerSellado(sim, "planta_aire", dentro(20));
      ponerSellado(sim, "tanque_agua", dentro(30));
      ponerSellado(sim, "tanque_cultivo", dentro(31));
      levantarSellado(sim);
      gente(sim, 12, dentro);
      return sim;
    };
    const a = make();
    for (let t = 0; t < TICKS_PER_DAY + 517; t++) a.step();
    expect(selladoOf(a)!.cuartos.length).toBe(1);
    const b = loadSim(saveSim(a));
    registerSystems(b, { events: false });
    expect(selladoOf(b)!.activo).toBe(true);
    expect(stateHash(b)).toBe(stateHash(a));
    for (let t = 0; t < TICKS_PER_DAY * 2; t++) {
      a.step();
      b.step();
    }
    expect(stateHash(b)).toBe(stateHash(a));
    expect(selladoOf(b)!.estado).toEqual(selladoOf(a)!.estado);
  });

  it("el humo no sale por la puerta sellada (el cuarto de 6b-3 se corta en ella)", () => {
    const sim = llano(19);
    darSellado(sim);
    const { puerta, dentro } = cuarto(sim, 6, 1);
    const ai = aireOf(sim)!;
    expect(ai.bolsaDe(dentro(0))!.tiles.length).toBe(36 + 7);
    ponerSellado(sim, "sello", puerta);
    levantarSellado(sim);
    expect(ai.bolsaDe(dentro(0))!.tiles.length).toBe(36);
  });

  it("cuesta poco por tick: un barrio sellado de 60 × 60 con 40 enanos, plantas y tanques (media ≤ 0,02 ms por tick)", () => {
    // La escena es determinista: si la máquina cargada frena la corrida, se arma otra igual (hasta tres) y cuenta la
    // mejor media (COSTO-01). El tope (0,02 ms por tick) no cambia.
    const tope = 0.02;
    let casillas = 0;
    const { porTick } = mejorDe({ porTick: tope }, () => {
      const sim = llano(23);
      const s = darSellado(sim);
      const { puerta, dentro } = cuarto(sim, 60 - 16, 1);
      ponerSellado(sim, "sello", puerta);
      for (let k = 0; k < 6; k++) ponerSellado(sim, "planta_aire", dentro(100 + k * 97));
      for (let k = 0; k < 4; k++) ponerSellado(sim, "tanque_agua", dentro(900 + k));
      for (let k = 0; k < 4; k++) ponerSellado(sim, "tanque_cultivo", dentro(1000 + k));
      levantarSellado(sim);
      gente(sim, 40, dentro);
      horasSellado(sim, 24);
      casillas = s.cuartos[0].tiles.length;
      const vueltas = 24 * 20;
      const t0 = performance.now();
      horasSellado(sim, vueltas);
      const ms = performance.now() - t0;
      return { porTick: ms / (vueltas * (TICKS_PER_DAY / 24)) };
    });
    expect(casillas).toBeGreaterThan(1500);
    expect(porTick).toBeLessThan(tope);
    void PLANTA_VIDA_H; void AIRE_FALTA;
  }, 60_000);
});
