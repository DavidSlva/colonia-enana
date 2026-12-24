/**
 * Fase 9, tramo 9b: la defensa y el choque en la ciudad (src/core/defensa; docs/diseno.md "Fase 9", reglas 7, 8 y
 * 10 y las pruebas 4, 5, 7, 9 y 10). Con semillas: deterministas con sim.stream.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { Tier, Activity } from "../agents";
import { registerSystems, systemsState } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { defensaOf, FaseHostil, ObraDefEstado, DEF_ENEMIGO, DEF_GUARDIA, DEF_STRIDE, type Defensa } from ".";
import { grupoEnemigo } from "./choque";
import { fuerzaGrupo } from "../guerra/formula";
import { FLUJO_CHOQUE, TICKS_POR_HORA, defensaDe, type Lugar } from "../guerra/api";
import { eventsOf } from "../events";
import { armasOf } from "../elaboracion/armas";
import { elaboracionOf } from "../elaboracion";
import { perfLimit } from "../testing/perf";
import type { DificultadId } from "../../content/dificultad";
import { DEF } from "../../content/defensa";

const DAY = TICKS_PER_DAY;

function pasos(sim: Sim, n: number): void {
  for (let k = 0; k < n; k++) sim.step();
}

/** Valle de 40 × 40 × 3: superficie abierta, roca abajo, una boca (escalera) en (20, 20) con una sala debajo. */
function valle(seed: number, colonos = 12, dif?: DificultadId, w = 40): Sim {
  const sim = new Sim({ w, h: w, d: 3, seed, colonists: colonos });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  const c = w >> 1;
  for (let y = c - 3; y <= c + 3; y++) for (let x = c - 4; x <= c + 4; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  m.tiles[m.idx(c, c, 0)] = Tile.Stair;
  m.tiles[m.idx(c, c, 1)] = Tile.Stair;
  m.version++;
  registerSystems(sim, OPTS(dif));
  if (dif) defensaOf(sim)!.dif = dif;
  sim.stock.food = 2000;
  sim.stock.stone = 200;
  return sim;
}

const OPTS = (dif?: DificultadId) => ({ events: { director: false, goals: false }, eras: false, ...(dif ? { dificultad: dif } : {}) }) as Parameters<typeof registerSystems>[1];
function recargar(sim: Sim): Sim {
  const s = loadSim(saveSim(sim));
  registerSystems(s, OPTS());
  return s;
}

const clan = (c: number) => ({ k: "clan" as const, clan: c });

/** Llega una hueste del clan 2 con `n` cabezas y la deja acampar. */
function llegan(sim: Sim, n: number, piedra = 20): { d: Defensa; id: number } {
  const d = defensaOf(sim)!;
  const id = d.llega(clan(2), 1, n, { nombre: "los Rok", razon: "Por el grano con uña negra del año 1", piedra, mineral: 0, borde: 0 });
  return { d, id };
}

function hasta(sim: Sim, cond: () => boolean, max: number): boolean {
  for (let k = 0; k < max; k++) {
    if (cond()) return true;
    sim.step();
  }
  return cond();
}

describe("la guardia (regla 7)", () => {
  it("tres niveles: 1 de cada 15, 8 o 4 adultos; estable; el jugador saca o pone", () => {
    const sim = valle(11, 24);
    const d = defensaOf(sim)!;
    expect(d.cuantos(24, "pocos")).toBe(2);
    expect(d.cuantos(24, "justo")).toBe(3);
    expect(d.cuantos(24, "muchos")).toBe(6);
    d.elegirGuardia();
    const antes = d.guardia.slice();
    expect(antes.length).toBe(d.cuantos(sim.agents.alive));
    d.elegirGuardia();
    expect(d.guardia).toEqual(antes);
    sim.apply({ type: "defensa", act: "nivel", n: 2 });
    expect(d.guardia.length).toBe(d.cuantos(sim.agents.alive, "muchos"));
    for (const p of antes) expect(d.guardia).toContain(p); // nadie sale sin motivo
    sim.apply({ type: "defensa", act: "guardia", p: antes[0], on: false });
    expect(d.guardia).not.toContain(antes[0]);
    expect(d.vistaGuerra().guardia.nivel).toBe("muchos");
  });

  it("en paz y en Pocos no cambia la partida: sin azar del choque, sin práctica, sin obras", () => {
    const sim = valle(12);
    pasos(sim, 3 * DAY);
    const d = defensaOf(sim)!;
    expect(sim.rngs.has(FLUJO_CHOQUE)).toBe(false);
    expect(d.obras.length).toBe(0);
    expect(d.costoPct()).toBe(0);
    expect([...(eventsOf(sim)!.ctx.st.rests.values())].some((r) => r.m.startsWith("De guardia"))).toBe(false);
  });
});

describe("la defensa que se prepara sola (cimiento 13)", () => {
  it("con una amenaza: vigía, estandarte y poste de golpes como fantasmas; la puerta con carta; la levantan ellos", () => {
    const sim = valle(13, 14);
    const d = defensaOf(sim)!;
    d.ganasHook = () => ({ nombre: "los Rok", afilan: true });
    pasos(sim, DAY + 5);
    const tipos = d.obras.map((o) => o.k);
    expect(tipos).toContain("vigia");
    expect(tipos).toContain("estandarte");
    const puerta = d.obras.find((o) => o.k === "puerta")!;
    expect(puerta.e).toBe(ObraDefEstado.Propuesta);
    const card = sim.cards.find((c) => c.id === puerta.card)!;
    expect(card.cause!.length).toBeLessThanOrEqual(120);
    expect(card.text.length).toBeLessThanOrEqual(230);
    sim.apply({ type: "choose", card: card.id, option: 0 });
    expect(puerta.e).toBe(ObraDefEstado.Fantasma);
    // Un día de fantasma, después la obra; en unos días queda hecha (la levanta un colono).
    expect(hasta(sim, () => puerta.e === ObraDefEstado.Hecha, 8 * DAY)).toBe(true);
    pasos(sim, DAY);
    expect(puerta.tranca).toBe(true); // la tranca la ponen solos
    expect(d.fuerzaVista().some((c) => c.frase.includes("puerta"))).toBe(true);
    // Quitar (y No aquí) de lo que pusieron solos.
    const vig = d.obras.find((o) => o.k === "vigia")!;
    sim.apply({ type: "defensa", act: "quitar", pos: vig.pos });
    expect(d.obras.includes(vig)).toBe(false);
  });
});

describe("la hueste en el mapa y la postura (regla 8)", () => {
  it("llega por el borde, acampa, y la carta de la postura dice lo que se espera sin gastar azar", () => {
    const sim = valle(21);
    const { d, id } = llegan(sim, 20);
    const h = d.hostiles.find((x) => x.id === id)!;
    expect(h.fase).toBe(FaseHostil.Llegan);
    const capa = d.capa(0);
    let enem = 0;
    for (let k = 0; k < capa.length; k += DEF_STRIDE) if (capa[k] === DEF_ENEMIGO) enem++;
    expect(enem).toBe(20);
    expect(hasta(sim, () => h.fase === FaseHostil.Acampan, 2 * DAY)).toBe(true);
    const card = sim.cards.find((c) => c.id === h.card)!;
    expect(card.options).toEqual(["Cerrar la boca", "Salir al paso", "Tratar"]);
    expect(card.gravity).toBe("amenaza");
    expect(card.porque!.length).toBeGreaterThanOrEqual(3);
    expect(card.text.length).toBeLessThanOrEqual(230);
    expect(sim.rngs.has(FLUJO_CHOQUE)).toBe(false);
    const v = d.vistaGuerra();
    expect(v.postura?.cuantos).toBe(20);
  });

  it("Cerrar la boca: la boca se tapa, golpean una vez por día, se van sin comida y la boca se abre", () => {
    const sim = valle(22);
    const { d, id } = llegan(sim, 12);
    const h = d.hostiles.find((x) => x.id === id)!;
    hasta(sim, () => h.card >= 0, 2 * DAY);
    sim.apply({ type: "choose", card: h.card, option: 0 });
    const m = sim.map;
    const boca = m.idx(20, 20, 0);
    expect(hasta(sim, () => h.fase === FaseHostil.Asedian, DAY)).toBe(true);
    expect(m.tiles[boca]).toBe(Tile.Rock);
    // Nadie quedó arriba.
    const ag = sim.agents;
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) expect(ag.pos[a]).toBeGreaterThanOrEqual(m.w * m.h);
    expect(hasta(sim, () => h.fase === FaseHostil.Retiran || h.fase === FaseHostil.Fuera, 8 * DAY)).toBe(true);
    expect(h.choques).toBeGreaterThanOrEqual(1);
    expect(m.tiles[boca]).toBe(Tile.Stair);
  });

  it("Tratar: si alcanza, se da lo que piden y se van", () => {
    const sim = valle(23);
    const { d, id } = llegan(sim, 12, 30);
    const h = d.hostiles.find((x) => x.id === id)!;
    hasta(sim, () => h.card >= 0, 2 * DAY);
    const piedra = sim.stock.stone;
    sim.apply({ type: "choose", card: h.card, option: 2 });
    expect(hasta(sim, () => h.fase === FaseHostil.Retiran, DAY)).toBe(true);
    expect(sim.stock.stone).toBeLessThanOrEqual(piedra - 30);
  });

  it("sin respuesta se elige sola Cerrar la boca al vencer la espera", () => {
    const sim = valle(24);
    const { d, id } = llegan(sim, 10);
    const h = d.hostiles.find((x) => x.id === id)!;
    hasta(sim, () => h.card >= 0, 2 * DAY);
    expect(hasta(sim, () => h.postura === "cerrar", 13 * TICKS_POR_HORA)).toBe(true);
    expect(sim.cards.some((c) => c.source === "defensa:postura")).toBe(false);
  });
});

/** Juega una hueste con la postura dada hasta que se va (o pasan `dias`). */
function jugar(sim: Sim, n: number, postura: 0 | 1, dias = 10): Defensa {
  const { d, id } = llegan(sim, n);
  const h = d.hostiles.find((x) => x.id === id)!;
  hasta(sim, () => h.card >= 0, 2 * DAY);
  const ops = d.opciones(h);
  sim.apply({ type: "choose", card: h.card, option: ops.indexOf(postura === 0 ? "cerrar" : "salir") });
  hasta(sim, () => h.fase === FaseHostil.Retiran || h.fase === FaseHostil.Fuera, dias * DAY);
  return d;
}

describe("lo que da a la 9a (DefensaHook)", () => {
  it("se registra al instalarse: la hueste de 'No darles nada' entra al mapa y la fuerza vista viene en una frase", () => {
    const sim = valle(25, 16);
    const h = defensaDe(sim)!;
    expect(h).toBeTruthy();
    expect(h.fuerzaVista()?.frase).toMatch(/guardia/);
    expect(h.hueste({ guerra: -1, clan: 2, n: 9, pide: { piedra: 12 }, razon: "Por el grano" })).toBe(true);
    const d = defensaOf(sim)!;
    expect(d.hostiles.length).toBe(1);
    expect(d.hostiles[0].grupo.n).toBe(9);
    expect(h.vista!().guardia.n).toBe(d.guardia.length);
  });

  it("9c: la guardia se arma solo desde que la defensa se activa; Armar a todos es el de la elaboración", () => {
    const sim = valle(26, 16);
    const d = defensaOf(sim)!;
    const ar = armasOf(sim);
    if (!ar) return; // sin elaboración no hay armas
    expect(ar.guardia).toBeTruthy();
    expect(ar.guardia!().length).toBe(0); // en paz la economía no cambia
    sim.apply({ type: "defensa", act: "armar", on: true });
    expect(elaboracionOf(sim)!.armarTodos).toBe(true);
    expect(d.armar).toBe(true);
    expect(ar.guardia!().length).toBe(d.guardia.length);
  });
});

describe("el choque por lances (reglas 8 y 10)", () => {
  it("Salir al paso con la guardia contra pocos: ganan, quedan caídos enemigos y los cautivos vuelven con la paz", () => {
    let ganadas = 0;
    for (const seed of [31, 32, 33, 34]) {
      const sim = valle(seed, 20);
      sim.apply({ type: "defensa", act: "armar", on: true });
      const resultados: (string | null)[] = [];
      const d0 = defensaOf(sim)!;
      d0.alChoque.push((r) => resultados.push(r.cede));
      const d = jugar(sim, 4, 1);
      expect(resultados.length).toBeGreaterThanOrEqual(1);
      if (resultados[0] === "ellos") {
        ganadas++;
        if (d.caidos) {
          const n = d.caidos.n;
          sim.apply({ type: "choose", card: d.caidos.card, option: 1 });
          expect(d.cautivos.length).toBe(n);
          expect(d.liberarCautivos(clan(2))).toBe(n);
          expect(d.cautivos.length).toBe(0);
        }
      }
    }
    expect(ganadas).toBeGreaterThanOrEqual(3);
  });

  /** Juega un choque duro y cuenta muertes del choque y cartas de herida de muerte, con o sin una enfermería que mata. */
  function duro(seed: number, dif: DificultadId, enfermeriaMata: boolean) {
    const sim = valle(seed, 16, dif);
    if (enfermeriaMata)
      systemsState(sim)!.enfermeria = {
        atencion: () => null,
        desenlace: () => ({ muere: true, secuela: null, causa: ["nadie lo atendió"] }),
        secuelaDe: (_p: number, s: string) => s,
      };
    const avisos = new Map<number, number>();
    const ok: boolean[] = [];
    let cartas = 0;
    const ev = eventsOf(sim)!;
    const kill = ev.ctx.hooks.kill!;
    ev.ctx.hooks.kill = (a, cause, why) => {
      const p = sim.agents.nameId[a];
      // Las de la fiebre (heridas.ts, con su propia carta "herida:fiebre") no son las de la herida de muerte.
      if (cause === "sus heridas" && !why.includes("fiebre")) {
        const t = avisos.get(p);
        // Desquiciado (un juego desquiciado, 2026-12-24, `muerteEnLance`): también en el lance, si la carta de la
        // postura lo dijo antes.
        const enLance = dif === "caotico" && postura >= 0 && postura <= sim.tick;
        ok.push((t !== undefined && sim.tick - t >= (dif === "clasico" ? 24 : 6) * TICKS_POR_HORA) || enLance);
      }
      kill(a, cause, why);
    };
    const add = sim.addCard.bind(sim);
    let postura = -1;
    sim.addCard = (c) => {
      if (c.source === "defensa:postura" && c.text.includes(DEF.muerteEnLance.trim()) && postura < 0) postura = sim.tick;
      if (c.source === "herida:muerte" && c.personId !== undefined) {
        avisos.set(c.personId, sim.tick);
        cartas++;
      }
      return add(c);
    };
    jugar(sim, 30, 1, 6);
    pasos(sim, 2 * DAY);
    return { muertes: ok.length, conAviso: ok.every(Boolean), cartas };
  }

  it("muerte con aviso (prueba 4): con la enfermería de E3, calmo no muere; clásico (24 horas, pregunta 17) y caótico, siempre después de su carta", () => {
    let cartas = 0;
    for (const dif of ["calmo", "clasico", "caotico"] as const)
      for (const seed of [41, 42, 43]) {
        const r = duro(seed, dif, false);
        if (dif !== "calmo") expect(r.conAviso, `${dif} ${seed}`).toBe(true);
        else expect(r.muertes, `${dif} ${seed}`).toBe(0);
        if (dif === "calmo") expect(r.cartas).toBe(0);
        cartas += r.cartas;
      }
    expect(cartas).toBeGreaterThan(0); // hubo heridas de muerte
    let muertes = 0;
    for (const seed of [41, 42, 43, 44]) {
      const r = duro(seed, "caotico", true);
      expect(r.conAviso, `semilla ${seed}`).toBe(true);
      muertes += r.muertes;
    }
    expect(muertes).toBeGreaterThan(0);
  }, 90_000);

  it("la defensa no gana sola (prueba 7): la zanja recordada quita menos la segunda vez", () => {
    const sim = valle(51);
    const d = defensaOf(sim)!;
    d.obras.push({ id: 900, k: "zanja", pos: sim.map.idx(20, 22, 0), e: ObraDefEstado.Hecha, t: 0, card: -1, causa: "" });
    const grupo = grupoEnemigo(20, "su jefe");
    const lugar = (recordada: boolean): Lugar => ({ muro: 0, puerta: 0, ancho: 0, altura: false, noche: false, trampas: [{ id: 900, tipo: "zanja", fuerza: d.D.zanja, recordada, causa: "Zanja" }] });
    const sin = fuerzaGrupo(grupo, { ...lugar(false), trampas: [] }, [], 1, 0).fuerza;
    const primera = sin - fuerzaGrupo(grupo, lugar(false), [], 1, 0).fuerza;
    expect(d.vistas).not.toContain("clan:2:zanja");
    jugar(sim, 6, 1, 4);
    expect(d.vistas).toContain("clan:2:zanja");
    const segunda = sin - fuerzaGrupo(grupo, lugar(d.vistas.includes("clan:2:zanja")), [], 1, 0).fuerza;
    expect(segunda).toBeLessThan(primera);
  });

  it("no frustrar (prueba 5): cerrando la boca o pagando, nadie pierde más del 30 % de su gente", () => {
    for (const seed of [61, 62, 63, 64]) {
      const sim = valle(seed, 14);
      const vivos0 = sim.agents.alive;
      const d = defensaOf(sim)!;
      const { id } = llegan(sim, 30, 15);
      const h = d.hostiles.find((x) => x.id === id)!;
      hasta(sim, () => h.card >= 0, 2 * DAY);
      const ops = d.opciones(h);
      const esp = d.espera(h);
      // Estrategia: paga si la fuerza no alcanza y puede pagar; si no, cierra la boca.
      const pagar = esp.sal.gana < 3 && sim.stock.stone >= h.piedra;
      sim.apply({ type: "choose", card: h.card, option: ops.indexOf(pagar ? "tratar" : "cerrar") });
      hasta(sim, () => h.fase === FaseHostil.Fuera, 12 * DAY);
      pasos(sim, 2 * DAY);
      expect(sim.agents.alive, `semilla ${seed}`).toBeGreaterThan(0);
      expect(vivos0 - sim.agents.alive).toBeLessThanOrEqual(Math.floor(vivos0 * 0.3));
    }
  }, 60_000);
});

describe("guardado y determinismo (prueba 9)", () => {
  it("guardar a mitad de un choque y seguir da el mismo stateHash que no guardar", () => {
    const correr = (guardar: boolean) => {
      let sim = valle(71, 14);
      sim.apply({ type: "defensa", act: "armar", on: true });
      const { d, id } = llegan(sim, 16);
      const h = d.hostiles.find((x) => x.id === id)!;
      hasta(sim, () => h.card >= 0, 2 * DAY);
      sim.apply({ type: "choose", card: h.card, option: 1 });
      hasta(sim, () => h.fase === FaseHostil.Chocan, DAY);
      pasos(sim, 2 * TICKS_POR_HORA + 7);
      expect(defensaOf(sim)!.choqueVivo).not.toBeNull();
      if (guardar) sim = recargar(sim);
      pasos(sim, DAY);
      return stateHash(sim);
    };
    expect(correr(true)).toBe(correr(false));
  }, 60_000);

  it("una partida sin el bloque carga y empieza en paz", () => {
    const sim = valle(72);
    pasos(sim, 100);
    sim.saveHooks.delete("defensa"); // como una partida de antes de la fase 9
    const otra = recargar(sim);
    const d = defensaOf(otra)!;
    expect(d.hostiles.length).toBe(0);
    expect(d.guardia.length).toBeGreaterThanOrEqual(0);
  });
});

describe("costo (prueba 10, cimiento 7)", () => {
  it("un choque de 60 contra 40 con 500 N0 + 10 000 N1: el tick con lance y la media del día", () => {
    const sim = new Sim({ w: 128, h: 128, d: 3, seed: 81, colonists: 500 });
    const m = sim.map;
    const P = m.w * m.h;
    for (let i = 0; i < P; i++) m.tiles[i] = Tile.Open;
    for (let i = P; i < 3 * P; i++) m.tiles[i] = Tile.Rock;
    for (let y = 54; y <= 74; y++) for (let x = 54; x <= 74; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
    m.tiles[m.idx(64, 64, 0)] = Tile.Stair;
    m.tiles[m.idx(64, 64, 1)] = Tile.Stair;
    m.version++;
    registerSystems(sim, { events: { director: false, goals: false }, eras: false } as Parameters<typeof registerSystems>[1]);
    const n1 = sim.freeSpotsNear(64, 64, 0, 4000);
    for (let k = 0; k < 10_000; k++) sim.spawn(n1[k % n1.length], Tier.Simple);
    sim.stock.food = 1e6;
    const d = defensaOf(sim)!;
    d.nivel = "muchos";
    d.elegirGuardia();
    d.guardia = d.guardia.slice(0, 60);
    pasos(sim, 20);
    const id = d.llega(clan(1), 1, 40, { nombre: "los Rok", borde: 0 });
    const h = d.hostiles.find((x) => x.id === id)!;
    hasta(sim, () => h.card >= 0, 2 * DAY);
    sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf("salir") });
    hasta(sim, () => h.fase === FaseHostil.Chocan, DAY);
    // Mide los ticks con lance (los del sistema por hora) y el resto del día.
    let maxLance = 0,
      suma = 0,
      n = 0,
      lances = 0;
    for (let k = 0; k < 8 * TICKS_POR_HORA && d.choqueVivo; k++) {
      const t0 = performance.now();
      sim.step();
      const ms = performance.now() - t0;
      suma += ms;
      n++;
      if ((sim.tick + 13) % TICKS_POR_HORA === 0) {
        lances++;
        maxLance = Math.max(maxLance, ms);
      }
    }
    // Lo que agrega la defensa sola al tick con lance (sin el resto de la simulación).
    let soloDef = 0;
    const cap = d.capa(0);
    const t1 = performance.now();
    for (let k = 0; k < 20; k++) d.capa(0);
    const capaMs = (performance.now() - t1) / 20;
    void soloDef;
    console.log(`[defensa] 60 contra 40 con 500 N0 + 10 000 N1: ${lances} lances; tick con lance máx ${maxLance.toFixed(2)} ms; media de los ticks del choque ${(suma / Math.max(1, n)).toFixed(3)} ms; capa 3D ${capaMs.toFixed(3)} ms (${cap.length / DEF_STRIDE} cosas)`);
    expect(lances).toBeGreaterThanOrEqual(1);
    expect(maxLance).toBeLessThan(perfLimit(8, 4));
    void DEF_GUARDIA;
  }, 120_000);
});
