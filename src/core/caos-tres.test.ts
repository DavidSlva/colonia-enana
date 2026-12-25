/**
 * Caos en tres (David, 2026-12-25, "Vamos con las 3"; decisión "Caos en tres" en docs/decisiones.md):
 *  1. la colonia pide sola la PRIMERA hoguera por carta, como "otra hoguera", con su causa, sin pausa y respetando
 *     "¿Cuánto hacen solos?" (en Máxima libertad, sola con un día de fantasma);
 *  2. en Desquiciado, la codicia por lo que vieron llega más alto (`riquezaMax` 35): las ganas de una colonia rica pasan
 *     de la puerta; calmo y clásico, igual;
 *  3. en Desquiciado, la mordida grave sin atender pasa a herida de muerte con su plazo y su carta; la Hierba de la
 *     herida resta la mitad (como mucho 10) y no siempre todo; y el mal agravado que nadie atendió puede llevarse a un
 *     adulto sano, con su aviso (David: "Sí, me interesa que tambien pueda matar"). Calmo y clásico, como antes.
 * Pruebas deterministas: con su causa, calmo y clásico intactos, y guardar y seguir = no guardar.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { registerSystems, systemsState } from "./systems";
import { obrasOf } from "./systems/obras";
import { Autonomia, PROPUESTA_HOGUERA } from "../content/obras";
import { TICKS_PER_DAY } from "./calendar";
import { saberOf } from "./saber";
import { stoneAgeOf } from "./systems/stoneage";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { checkSaveResume } from "./testing/guardado";
import { cardPauses, DEFAULT_AUTOPAUSE } from "./autopause";
import { partesDe, metaDe, type EntornoClan } from "./guerra/ganas";
import { GUERRA_POR_DIFICULTAD, dificultadDe, type DificultadId } from "../content/dificultad";
import { GANAS } from "../content/guerra";
import { eventsOf } from "./events";
import { injure } from "./events/effects";
import { enfermarDe, WOUND } from "./events/heridas";
import { Activity } from "./agents";
import { SKILL_MEDICINA, NUM_SKILLS } from "./systems/worktypes";
import { enfermeriaOf } from "./enfermeria";
import { conHierba, riesgoMal } from "./enfermeria/api";
import { MORDIDA_HORAS } from "./enfermeria/muerte";
import { MORDIDA_MUERTE } from "../content/enfermeria";

const DIA = TICKS_PER_DAY;
const HORA = DIA / 24;

function days(sim: Sim, n: number): void {
  for (let k = 0; k < n * DIA; k++) sim.step();
}

/** Una galería de 9 × 5 en el nivel 1, roca alrededor, SIN hoguera, los enanos adentro y el fuego sabido (sin eventos). */
function galeriaSinFuego(seed: number, colonists: number): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists });
  const m = sim.map;
  for (let i = m.w * m.h; i < 2 * m.w * m.h; i++) m.tiles[i] = Tile.Rock;
  for (let y = 18; y <= 22; y++) for (let x = 16; x <= 24; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  registerSystems(sim, { events: false });
  for (let a = 0; a < sim.agents.count; a++) sim.agents.pos[a] = m.idx(17 + (a % 7), 19 + Math.floor(a / 7), 1);
  m.version++;
  sim.stock.stone = 50;
  const s = saberOf(sim)!;
  const unlocked = s.unlocked.bind(s);
  s.unlocked = (k: string) => k === "hogueras" || unlocked(k);
  sim.step();
  return sim;
}

const cartaHoguera = (sim: Sim) => sim.cards.find((c) => c.source === "obras:hoguera");

describe("caos en tres · 1: la primera hoguera la pide la colonia", () => {
  it("sin ningún fuego, tres adultos la piden por carta con su causa, sin pausa en «Solo lo importante»; Sí la arma; guardar con la carta = no guardar", () => {
    const sim = galeriaSinFuego(5, 4);
    const sa = stoneAgeOf(sim)!;
    expect(sa.hearthPos.length).toBe(0);
    let card = cartaHoguera(sim);
    for (let d = 0; d < 8 && !card; d++) {
      days(sim, 1);
      card = cartaHoguera(sim);
    }
    expect(card).toBeDefined();
    expect(card!.title).toMatch(/primer fuego/);
    expect(card!.cause).toMatch(/sin ningún fuego encendido en la colonia/);
    expect(card!.cause!.length).toBeLessThanOrEqual(120);
    expect(card!.text.length).toBeLessThanOrEqual(230);
    expect(card!.title.length).toBeLessThanOrEqual(32);
    expect(card!.options).toEqual(PROPUESTA_HOGUERA.opciones);
    expect(card!.gravity).toBe("buena");
    expect(cardPauses(card!, DEFAULT_AUTOPAUSE)).toBe(false);
    const pos = card!.lugar!;
    expect(sim.map.zOf(pos)).toBe(1);
    const buf = saveSim(sim);
    sim.apply({ type: "choose", card: card!.id, option: 0 });
    expect(sa.hearthPos.length).toBe(1);
    expect(sim.map.tiles[pos]).toBe(Tile.Hearth);
    days(sim, 1);
    const b = loadSim(buf);
    registerSystems(b, { events: false });
    const s = saberOf(b)!;
    const unlocked = s.unlocked.bind(s);
    s.unlocked = (k: string) => k === "hogueras" || unlocked(k);
    b.apply({ type: "choose", card: card!.id, option: 0 });
    days(b, 1);
    expect(stateHash(b)).toBe(stateHash(sim));
  }, 60_000);

  it("sin respuesta se elige Sí sola (la partida sin órdenes tiene fuego); con una hoguera encendida en su nivel no la piden", () => {
    const sim = galeriaSinFuego(6, 4);
    const sa = stoneAgeOf(sim)!;
    let solo = false;
    const say = sim.say.bind(sim);
    sim.say = (t: string) => {
      if (/Se eligió por defecto: «Sí» en «.* pide el primer fuego»/.test(t)) solo = true;
      say(t);
    };
    days(sim, 12);
    expect(sa.hearthPos.length).toBe(1);
    expect(solo).toBe(true);
    // Con fuego desde el principio (la orden del jugador), ninguna carta.
    const otra = galeriaSinFuego(6, 4);
    otra.apply({ type: "hearth", x: 20, y: 20, z: 1 });
    days(otra, 8);
    expect(cartaHoguera(otra)).toBeUndefined();
  }, 60_000);

  it("Máxima libertad: sin carta, una línea en la barra con la causa y la arman al día siguiente", () => {
    const sim = galeriaSinFuego(5, 4);
    obrasOf(sim)!.setAutonomia(Autonomia.Libertad);
    const sa = stoneAgeOf(sim)!;
    let linea = "",
      dicho = -1,
      armada = -1;
    const say = sim.say.bind(sim);
    sim.say = (t: string) => {
      if (!linea && /mañana arman una hoguera/.test(t)) (linea = t), (dicho = sim.tick);
      say(t);
    };
    for (let t = 0; t < 10 * DIA && armada < 0; t++) {
      sim.step();
      expect(cartaHoguera(sim)).toBeUndefined();
      if (sa.hearthPos.length) armada = sim.tick;
    }
    expect(linea).toMatch(/sin ningún fuego encendido en la colonia/);
    expect(armada).toBeGreaterThan(0);
    expect(armada - dicho).toBeGreaterThanOrEqual(DIA / 2);
  }, 60_000);
});

describe("caos en tres · 2: la guerra en Desquiciado", () => {
  const rico = (riqueza: number): EntornoClan => ({
    nombre: "Durnak",
    agravio: null,
    agravioGuerra: [],
    sangre: null,
    rencor: null,
    contacto: true,
    riqueza,
    leFalta: null,
    apinado: false,
    belicoso: true,
    paz: -15,
    ansiaRiqueza: 0,
    hambre: false,
    otraGuerra: null,
    marchan: false,
    fe: [],
    confianza: 0,
    dependencia: { n: 0, que: "" },
    parientes: 0,
    prendas: 0,
    tregua: 0,
    fuerzaVista: null,
    peso: 0,
    ajena: null,
    compra: 0,
  });
  const meta = (dif: DificultadId, r: number) => metaDe(partesDe(rico(r), GUERRA_POR_DIFICULTAD[dif]));

  it("una colonia rica (riqueza 7700, como la semilla 8 medida a los 3 años) pasa de la puerta (75) en Desquiciado; calmo y clásico, como antes", () => {
    expect(GANAS.riquezaMax).toBe(20);
    expect(GUERRA_POR_DIFICULTAD.calmo.riquezaMax).toBe(20);
    expect(GUERRA_POR_DIFICULTAD.clasico.riquezaMax).toBe(20);
    expect(GUERRA_POR_DIFICULTAD.caotico.riquezaMax).toBe(40);
    // Antes: codicia 20 × 2 = 40 + carácter 12; ahora 40 × 2 = 80 + 12. Medido (semilla 8, 3 años): riqueza 8168 y
    // fuerza vista −11: con 35 quedaba en 73, a dos de la puerta.
    expect(meta("caotico", 7700)).toBe(92);
    expect(meta("caotico", 3000)).toBe(52); // lo que vieron poco no cambia: el tope solo pesa a una colonia rica
    expect(meta("clasico", 7700)).toBe(32);
    expect(meta("calmo", 7700)).toBe(17);
    // La razón se lee: la codicia dice qué vieron (main quitó el número de la frase).
    const ps = partesDe(rico(7700), GUERRA_POR_DIFICULTAD.caotico);
    expect(ps.find((p) => p.k === "codicia")?.frase).toMatch(/Vieron lo que tenemos/);
    expect(ps.find((p) => p.k === "codicia")?.p).toBe(80);
  });
});

function partida(seed: number, dificultad: DificultadId, colonists = 8): Sim {
  const sim = new Sim({ w: 32, h: 32, d: 3, seed, colonists });
  registerSystems(sim, { dificultad });
  return sim;
}
const correr = (sim: Sim, ticks: number) => {
  for (let t = 0; t < ticks; t++) sim.step();
};
const sinCurar = (sim: Sim) => {
  const st = systemsState(sim)!;
  for (let a = 0; a < sim.agents.count; a++) st.extra.prio[a * NUM_SKILLS + SKILL_MEDICINA] = 0;
};
const DIAS_RED = 16;

describe("caos en tres · 3: heridas y males en Desquiciado", () => {
  it("la hierba resta la mitad (como mucho 10) solo donde se pide; sin pedirlo, los 10 de siempre", () => {
    expect(conHierba(WOUND.empeoraPct, false)).toBe(0);
    expect(conHierba(WOUND.empeoraPct, true)).toBe(3);
    expect(conHierba(WOUND.empeoraPct + WOUND.empeoraAnciano, false)).toBe(16);
    expect(conHierba(WOUND.empeoraPct + WOUND.empeoraAnciano, true)).toBe(16);
    expect(dificultadDe("calmo").hierbaEnProporcion).toBe(false);
    expect(dificultadDe("clasico").hierbaEnProporcion).toBe(false);
    expect(dificultadDe("caotico").hierbaEnProporcion).toBe(true);
    // Lo que mira el que cura (Mirar antes de tocar) usa la misma cuenta: con la hierba, una mordida grave de un adulto
    // en Desquiciado todavía se puede complicar; en clásico, no.
    for (const dif of ["clasico", "caotico"] as const) {
      const sim = partida(31, dif);
      correr(sim, DIAS_RED * DIA);
      const s = saberOf(sim)!;
      const unlocked = s.unlocked.bind(s);
      s.unlocked = (k: string) => k === "curar" || k === "diagnostico" || unlocked(k);
      const e = enfermeriaOf(sim)!;
      expect(e.hierbaEnProporcion()).toBe(dif === "caotico");
    }
  }, 120_000);

  it("Desquiciado: una mordida grave que nadie atendió en 4 horas pasa a herida de muerte con su carta y, al plazo, muere con causa", () => {
    const sim = partida(71, "caotico", 6);
    correr(sim, 7 * DIA);
    sinCurar(sim);
    const ev = eventsOf(sim)!;
    const p = sim.agents.nameId[0];
    injure(ev.ctx, p, true, "Un garrón lo mordió en la pierna.", "mordida");
    expect(ev.state.injuries.get(p)!.k).toBe("mordida");
    const cartas: number[] = [];
    let texto = "";
    let murio = -1;
    const t0 = sim.tick;
    for (let t = 0; t < DIA && murio < 0; t++) {
      sim.step();
      for (const c of sim.cards)
        if (c.source === "herida:muerte" && c.personId === p && !cartas.length) {
          cartas.push(sim.tick);
          texto = c.text;
          expect(c.cause).toBe(MORDIDA_MUERTE.causa(MORDIDA_HORAS));
        }
      if (sim.agents.activity[0] === Activity.Dead) murio = sim.tick;
    }
    expect(cartas.length).toBe(1);
    expect(cartas[0] - t0).toBeGreaterThanOrEqual(MORDIDA_HORAS * HORA);
    expect(texto).toMatch(/mordida/);
    expect(murio).toBeGreaterThan(0);
    expect(murio - cartas[0]).toBeGreaterThanOrEqual(dificultadDe("caotico").muerteAvisoMin * HORA);
    expect(ev.state.deathWhy.get(p)!).toMatch(/^Un garrón lo mordió en la pierna; nadie llegó a atenderlo en \d+ horas/);
  }, 120_000);

  it("calmo y clásico: la mordida grave sin atender no pasa a herida de muerte (como antes)", () => {
    for (const dif of ["calmo", "clasico"] as const) {
      const sim = partida(72, dif, 6);
      correr(sim, 7 * DIA);
      sinCurar(sim);
      const ev = eventsOf(sim)!;
      const p = sim.agents.nameId[0];
      injure(ev.ctx, p, true, "Un garrón lo mordió.", "mordida");
      correr(sim, DIA / 2);
      expect(sim.cards.some((c) => c.source === "herida:muerte"), dif).toBe(false);
      expect(sim.agents.activity[0], dif).not.toBe(Activity.Dead);
    }
  }, 120_000);

  /** Un adulto sano con el mal ya agravado: cuenta muertes y si la carta del agravado avisó que podía morir. */
  function sanoAgravado(seed: number, dif: DificultadId, curar: boolean) {
    const sim = partida(seed, dif);
    correr(sim, DIAS_RED * DIA);
    if (!curar) sinCurar(sim);
    const e = enfermeriaOf(sim)!;
    e.males.debil = () => "";
    const ev = eventsOf(sim)!;
    const muertos: { p: number; why: string; t: number }[] = [];
    const kill = ev.ctx.hooks.kill!;
    ev.ctx.hooks.kill = (a, cause, why) => {
      if (cause === "enfermedad") muertos.push({ p: sim.agents.nameId[a], why: why ?? "", t: sim.tick });
      kill(a, cause, why);
    };
    const avisos = new Map<number, { t: number; text: string }>();
    for (let k = 0; k < 4; k++) enfermarDe(sim, sim.agents.nameId[k], "tripa", "Comió de lo crudo que se pudre en la despensa");
    // Todos se agravan ya (la tirada del primer momento no importa aquí): la misma vía, con su carta.
    const agravar = (e.males as unknown as { agravar(p: number, x: unknown, deb: string): void }).agravar.bind(e.males);
    for (const [p, x] of [...e.males.e]) agravar(p, x, "");
    for (let t = 0; t < 8 * DIA; t++) {
      // "Nadie lo atendió" vale también para quien llega después (migrantes, con medicina 3 de fábrica): con las salas
      // equipadas llegan antes y cuidaban a los agravados, lo que rompía la premisa, no el mal que mata.
      if (!curar) sinCurar(sim);
      for (const c of sim.cards)
        if (c.source === "herida:fiebre" && c.personId !== undefined && !avisos.has(c.personId)) avisos.set(c.personId, { t: sim.tick, text: c.text });
      sim.step();
    }
    return { muertos, avisos };
  }

  it("Desquiciado: el mal agravado que nadie atendió puede llevarse a un adulto sano, con aviso antes y su causa; clásico y calmo, nunca", () => {
    let caos = 0;
    for (const seed of [41, 42, 43]) {
      const r = sanoAgravado(seed, "caotico", false);
      for (const m of r.muertos) {
        const av = r.avisos.get(m.p)!;
        expect(av).toBeDefined();
        expect(av.text).toMatch(/puede morir \(si nadie lo cuida\)/);
        expect(m.t - av.t).toBeGreaterThanOrEqual(dificultadDe("caotico").muerteAvisoMin * HORA);
        expect(m.why).toMatch(/^Comió de lo crudo que se pudre en la despensa; el mal se le agravó y no cedió; nadie llegó a cuidarlo/);
        expect(m.why).toMatch(/sin nadie que lo cuidara/);
      }
      caos += r.muertos.length;
    }
    expect(caos).toBeGreaterThan(0);
    expect(riesgoMal(null)).toBe(40);
    for (const dif of ["calmo", "clasico"] as const) {
      const r = sanoAgravado(41, dif, false);
      expect(r.muertos.length, dif).toBe(0);
      for (const av of r.avisos.values()) expect(av.text, dif).not.toMatch(/puede morir/);
    }
  }, 300_000);

  it("guardar a mitad y seguir = no guardar, con una mordida que pasa a herida de muerte y un sano agravado (Desquiciado)", () => {
    const r = checkSaveResume({
      sim: { w: 32, h: 32, d: 3, seed: 91, colonists: 6 },
      register: { dificultad: "caotico" },
      daily: (sim: Sim) => {
        if (sim.tick !== 7 * DIA) return;
        sinCurar(sim);
        const ev = eventsOf(sim)!;
        injure(ev.ctx, sim.agents.nameId[0], true, "Un garrón lo mordió.", "mordida");
        enfermarDe(sim, sim.agents.nameId[1], "tripa", "Comió de lo crudo");
      },
      ticks: 7 * DIA + 3 * DIA,
      saves: [7 * DIA + 60, 7 * DIA + 5 * HORA, 7 * DIA + 2 * DIA + 100],
      every: 10,
    });
    expect(r.diverged).toBeNull();
  }, 300_000);
});
