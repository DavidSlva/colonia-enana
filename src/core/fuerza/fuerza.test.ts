/**
 * Fase 10, tramo 10d: fuerza y agua (src/core/fuerza). Lo que pide la fila 10d ("Lista cuando"): la rueda del río mueve
 * la muela y el martillo por una línea de ejes; en la sequía la barra lo dice y todo va más lento sin perder lo hecho;
 * dos ruedas en el mismo tramo se avisan antes; la crecida avisa y la rueda se saca; la bomba seca la mina y, si la red
 * flojea, se anega de a poco con aviso; sin movimiento perpetuo. Más: la presa, la compuerta, lo que sube agua, la
 * tormenta del molino, guardar y seguir, y que una partida sin el tramo deje la huella de siempre.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile, Mark } from "../map";
import { registerSystems, systemsState } from "../systems";
import { aguaOf } from "../systems/agua";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY, DAYS_PER_SEASON } from "../calendar";
import { CONTRAST_SITES } from "../testing/lugares";
import { FUERZA_BLOB, FUERZA_STREAM, oirEdades, type EventoEdad } from "../edades/api";
import { fuerzaOf, Est, HORA_TICKS, MUELA_HORAS } from "./index";
import { darFuerza, levantarTodo, terminarTrabajo } from "./testkit";
import { armarRedes, balanceConCausa } from "./redes";
import { FUERZA_TXT } from "../../content/fuerza";
import type { SiteParams } from "../world/site";

const SELVA = CONTRAST_SITES.selva;

function flat(site: SiteParams = SELVA, seed = 3, size = 40): Sim {
  const sim = new Sim({ w: size, h: size, d: 4, seed, colonists: 4, site });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  registerSystems(sim, { events: false });
  sim.stock.stone = 500;
  sim.stock.food = 500;
  return sim;
}

function rect(sim: Sim, x0: number, y0: number, x1: number, y1: number, z: number, t: Tile): void {
  const m = sim.map;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m.setTile(m.idx(x, y, z), t);
}

/** Un río de 3 de ancho en y 10..12 (z 0). */
function conRio(seed = 3) {
  const sim = flat(SELVA, seed);
  rect(sim, 0, 10, 39, 12, 0, Tile.Water);
  const aq = aguaOf(sim)!;
  aq.ensure();
  const f = darFuerza(sim);
  return { sim, m: sim.map, aq, f };
}

const horas = (sim: Sim, n: number) => {
  const f = fuerzaOf(sim)!;
  for (let h = 0; h < n; h++) {
    sim.tick += HORA_TICKS;
    f.horaPasa();
  }
};

const poner = (sim: Sim, k: string, x: number, y: number, z = 0) => sim.apply({ type: "fuerza", act: "poner", k: k as never, pos: sim.map.idx(x, y, z) });

/** La rueda en (10,12), la muela a su lado en (10,14) y una línea de ejes hasta el martillo en (22,14). */
function taller() {
  const r = conRio();
  const { sim, m } = r;
  poner(sim, "rueda", 10, 12);
  poner(sim, "muela", 10, 14);
  sim.apply({ type: "fuerza", act: "trazar", k: "ejes", x0: 11, y0: 13, x1: 21, y1: 13, z: 0 });
  poner(sim, "martinete", 22, 14);
  levantarTodo(sim);
  return { ...r, rueda: m.idx(10, 12, 0), muela: m.idx(10, 14, 0), mart: m.idx(22, 14, 0) };
}

describe("redes (puras)", () => {
  it("une por taller y por ejes, también por una escalera; sin unión, cada una aparte", () => {
    const g = { w: 10, plane: 100, d: 3 };
    const nodos = [
      { pos: 0, fuente: true, maquina: false },
      { pos: 2, fuente: false, maquina: true }, // a 2: mismo taller
      { pos: 9, fuente: false, maquina: true }, // lejos: solo por ejes
      { pos: 100 + 55, fuente: false, maquina: true }, // en el nivel de abajo: por el eje de la escalera
    ];
    expect(armarRedes(g, nodos, new Set()).length).toBe(3);
    const ejes = new Set([3, 4, 5, 6, 7, 8, 15, 25, 35, 45, 55, 155]);
    const redes = armarRedes(g, nodos, ejes);
    expect(redes.length).toBe(1);
    expect(redes[0]).toEqual([0, 1, 2, 3]);
  });

  it("la causa es la de la fuente que más falta; sin fuente, pct 0", () => {
    const b = balanceConCausa([{ da: 60, pleno: 100, causa: "el río está bajo" }, { da: 40, pleno: 40, causa: "" }], 150, FUERZA_TXT.causa);
    expect(b).toEqual({ da: 100, pide: 150, pct: 66, causa: "el río está bajo" });
    expect(balanceConCausa([], 40, FUERZA_TXT.causa).pct).toBe(0);
    expect(balanceConCausa([{ da: 100, pleno: 100, causa: "" }], 40, FUERZA_TXT.causa).causa).toBe(FUERZA_TXT.causa.sobra);
  });
});

describe("la rueda del río mueve la muela y el martillo", () => {
  it("por una línea de ejes trazada, con la barra de su red", () => {
    const { sim, f, rueda, muela, mart } = taller();
    expect(f.obraEn(rueda)!.est).toBe(Est.Hecha);
    expect(f.trazos[0].built.every(Boolean)).toBe(true);
    expect(sim.map.marks[f.trazos[0].tiles[0]]).toBe(Mark.None); // hecho: la marca se borra
    horas(sim, 1);
    const redes = f.redes();
    expect(redes.length).toBe(1);
    expect(redes[0].fuentes).toEqual([rueda]);
    expect(redes[0].maquinas.sort((a, b) => a - b)).toEqual([muela, mart].sort((a, b) => a - b));
    expect(redes[0].da).toBe(100);
    expect(redes[0].pide).toBe(60);
    expect(redes[0].pct).toBe(100);
    expect(f.obraEn(mart)!.pct).toBe(100);
    expect(f.barraDe(mart)).toBe("Fuerza 100/60: sobra fuerza para otra máquina");
    // La muela muele: en MUELA_HORAS horas, una tanda (toma 10, da 12; el dueño se queda 1).
    const food = sim.stock.food;
    horas(sim, MUELA_HORAS);
    const o = f.obraEn(muela)!;
    expect(o.tandas).toBe(1);
    expect(o.maquila).toBe(1);
    expect(sim.stock.food).toBe(food + 1);
    expect(f.tarjeta(muela)!.lineas.join(" ")).toMatch(/maquila/);
    expect(f.porEnano().n).toBeGreaterThan(0);
  });

  it("sin ejes, el martillo lejos no tiene fuente y lo dice", () => {
    const { sim, f } = conRio();
    poner(sim, "rueda", 10, 12);
    poner(sim, "martinete", 22, 14);
    levantarTodo(sim);
    horas(sim, 1);
    const mart = sim.map.idx(22, 14, 0);
    expect(f.obraEn(mart)!.pct).toBe(0);
    expect(f.barraDe(mart)).toBe("Fuerza 0/40: no está unida a ninguna fuente");
  });
});

describe("la sequía", () => {
  it("la barra dice que el río está bajo y todo va más lento sin perder lo hecho", () => {
    const { sim, f, aq, rueda, muela } = taller();
    poner(sim, "bomba", 23, 14); // pide 30 más: 90
    levantarTodo(sim);
    horas(sim, 3);
    const o = f.obraEn(muela)!;
    const acc = o.acc;
    expect(acc).toBe(300);
    const b = aq.basinAt(rueda);
    aq.level[b] = Math.floor((aq.cap[b] * 60) / 100);
    horas(sim, 1);
    expect(f.barraDe(rueda)).toBe("Fuerza 60/90: la rueda va floja, el río está bajo");
    expect(o.pct).toBe(66);
    expect(o.acc).toBe(acc + 66); // sigue, más lento; lo hecho no se pierde
    aq.level[b] = Math.floor((aq.cap[b] * 10) / 100); // bajo el mínimo: se para, pero guarda la tanda
    horas(sim, 1);
    expect(o.pct).toBe(0);
    expect(o.acc).toBe(acc + 66);
  });
});

describe("dos ruedas en el mismo tramo", () => {
  it("se avisa antes de poner y cada una da la mitad", () => {
    const { sim, f, m } = conRio();
    poner(sim, "rueda", 10, 12);
    const p = f.probar("rueda", m.idx(14, 12, 0));
    expect(p.no).toBeNull();
    expect(p.avisos).toContain(FUERZA_TXT.aviso.tramo);
    expect(f.probar("rueda", m.idx(30, 12, 0)).avisos).not.toContain(FUERZA_TXT.aviso.tramo);
    poner(sim, "rueda", 14, 12);
    poner(sim, "muela", 12, 14);
    levantarTodo(sim);
    horas(sim, 1);
    const r = f.redes()[0];
    expect(r.da).toBe(100); // 50 + 50
    expect(r.causa).toBe(FUERZA_TXT.causa.sobra);
    expect(f.aporte(f.obraEn(m.idx(10, 12, 0))!, 8).causa).toBe(FUERZA_TXT.causa.tramo);
  });
});

describe("la crecida", () => {
  it("avisa días antes con Sacar; sacada, vuelve sola al bajar el agua", () => {
    const { sim, f, aq, rueda } = taller();
    const ob = aq.obras;
    const hoy = Math.floor(sim.tick / TICKS_PER_DAY);
    ob.crecida = { year: 0, day: hoy + 2, state: 1, tiles: [], prev: [] };
    f.diaPasa();
    const card = sim.cards.find((c) => c.source === "edad:fuerza:crecida")!;
    expect(card).toBeDefined();
    expect(card.options[0]).toMatch(/Sacar/);
    expect(card.auto).toBe(0);
    expect(card.cause).toBeTruthy();
    sim.apply({ type: "choose", card: card.id, option: 0 });
    expect(f.obraEn(rueda)!.est).toBe(Est.Sacando);
    terminarTrabajo(sim, rueda);
    expect(f.obraEn(rueda)!.est).toBe(Est.Sacada);
    horas(sim, 1);
    expect(f.barraDe(rueda)).toMatch(/fuera del agua/);
    ob.crecida.state = 2;
    f.diaPasa();
    expect(f.obraEn(rueda)).toBeDefined(); // no se la llevó
    ob.crecida.state = 0;
    f.diaPasa();
    expect(f.obraEn(rueda)!.est).toBe(Est.Reponiendo);
    terminarTrabajo(sim, rueda);
    expect(f.obraEn(rueda)!.est).toBe(Est.Hecha);
  });

  it("si nadie la saca, el río se la lleva y se publica para los sucesos raros", () => {
    const { sim, f, aq, rueda, mart } = taller();
    const oidos: EventoEdad[] = [];
    oirEdades(sim, (e) => oidos.push(e));
    const ob = aq.obras;
    const hoy = Math.floor(sim.tick / TICKS_PER_DAY);
    ob.crecida = { year: 0, day: hoy + 1, state: 1, tiles: [mart], prev: [] };
    f.diaPasa();
    ob.crecida.state = 2;
    f.diaPasa();
    expect(f.obraEn(rueda)).toBeUndefined();
    expect(sim.cards.some((c) => c.source === "edad:fuerza:llevada")).toBe(true);
    expect(f.obraEn(mart)!.est).toBe(Est.Rota); // estaba en la vega
    expect(oidos.map((e) => e.k).sort()).toEqual(["martinete:crecida", "rueda:crecida"]);
  });
});

describe("la bomba de la mina", () => {
  /** Una charca arriba, una galería debajo que se anega, una escalera; la rueda arriba y el eje que baja. */
  function mina(conMuela: boolean) {
    const { sim, m, aq, f } = conRio(5);
    rect(sim, 4, 20, 8, 24, 0, Tile.Water); // charca
    rect(sim, 9, 22, 20, 22, 1, Tile.Open); // galería
    m.setTile(m.idx(17, 23, 1), Tile.Open); // el hueco de la bomba
    m.setTile(m.idx(20, 22, 0), Tile.Stair);
    m.setTile(m.idx(20, 22, 1), Tile.Stair);
    aq.ensure();
    const ob = aq.obras;
    const under = m.idx(8, 22, 1);
    sim.apply({ type: "agua", act: "picar", x: 8, y: 22, z: 1 });
    m.setTile(under, Tile.Open);
    m.clearMark(under);
    ob.dug(under);
    expect(ob.brechas.length).toBe(1);
    poner(sim, "rueda", 20, 12);
    sim.apply({ type: "fuerza", act: "trazar", k: "ejes", x0: 20, y0: 13, x1: 20, y1: 22, z: 0 });
    sim.apply({ type: "fuerza", act: "trazar", k: "ejes", x0: 20, y0: 22, x1: 18, y1: 22, z: 1 });
    poner(sim, "bomba", 17, 23, 1);
    if (conMuela) {
      poner(sim, "muela", 21, 15);
      poner(sim, "martinete", 19, 15);
      poner(sim, "fuelle", 21, 13); // sin horno: no se puede
    }
    levantarTodo(sim);
    expect(f.obraEn(m.idx(17, 23, 1))?.est).toBe(Est.Hecha);
    return { sim, m, aq, ob, f, br: ob.brechas[0] };
  }

  it("con la red a pleno, saca el agua de la galería", () => {
    const { sim, ob, f, br } = mina(false);
    for (let h = 0; h < 4; h++) ob.hora();
    const antes = br.flooded.length;
    expect(antes).toBeGreaterThan(0);
    // La grieta se tapa: entra nada; la bomba saca 2 por hora.
    br.active = 0;
    br.tapar = 1;
    horas(sim, 2);
    expect(f.redes()[0].pct).toBe(100);
    expect(br.flooded.length).toBeLessThan(antes);
  });

  it("si la red flojea, el agua gana de a poco y lo avisa una vez, con la causa de la barra", () => {
    const { sim, ob, f, aq } = mina(true);
    const oidos: EventoEdad[] = [];
    oirEdades(sim, (e) => oidos.push(e));
    const b = aq.basinAt(sim.map.idx(20, 12, 0));
    aq.level[b] = Math.floor((aq.cap[b] * 50) / 100);
    ob.hora();
    horas(sim, 1);
    const r = f.redes()[0];
    expect(r.pct).toBeLessThan(100);
    const card = sim.cards.find((c) => c.source === "edad:fuerza:mina")!;
    expect(card).toBeDefined();
    expect(card.text).toMatch(/el río está bajo/);
    expect(oidos.some((e) => e.k === "mina:acuifero")).toBe(true);
    horas(sim, 3);
    expect(sim.cards.filter((c) => c.source === "edad:fuerza:mina").length).toBe(1);
  });
});

describe("sin movimiento perpetuo", () => {
  it("una bomba que vacía en la charca de su propia rueda no da fuerza", () => {
    const sim = flat(SELVA, 4);
    const m = sim.map;
    rect(sim, 4, 4, 6, 6, 0, Tile.Water); // charca chica: agua quieta
    const aq = aguaOf(sim)!;
    aq.ensure();
    const f = darFuerza(sim);
    expect(f.probar("rueda", m.idx(6, 5, 0)).avisos).toContain(FUERZA_TXT.aviso.quieta);
    poner(sim, "rueda", 6, 5);
    poner(sim, "bomba", 8, 5);
    poner(sim, "tornillo", 5, 3); // sube agua de la charca: moja, no mueve nada
    levantarTodo(sim);
    expect(f.obras.length).toBe(3);
    const b = aq.basinAt(m.idx(5, 5, 0));
    const nivel = aq.level[b];
    horas(sim, 24);
    const r = f.redes()[0];
    expect(r.da).toBe(0);
    expect(r.causa).toBe(FUERZA_TXT.causa.quieta);
    expect(f.obraEn(m.idx(8, 5, 0))!.pct).toBe(0);
    expect(aq.level[b]).toBeLessThanOrEqual(nivel); // nada vuelve a la charca
  });
});

describe("el agua que sube, la presa y la compuerta", () => {
  it("el cigoñal moja los bancales de arriba el día que alguien tira de él", () => {
    const sim = flat(SELVA, 6);
    const m = sim.map;
    rect(sim, 4, 4, 5, 5, 1, Tile.Water); // agua un nivel más abajo
    const aq = aguaOf(sim)!;
    aq.ensure();
    const f = darFuerza(sim, ["cigonal"]);
    const pos = m.idx(4, 4, 0);
    expect(f.probar("cigonal", m.idx(20, 20, 0)).no).toBe(FUERZA_TXT.no.sinAgua);
    poner(sim, "cigonal", 4, 4);
    levantarTodo(sim);
    const lejos = m.idx(7, 4, 0);
    expect(aq.obras.farmSource(lejos)).toBeNull();
    // Por la mañana se pide quien tire.
    while (Math.floor((sim.tick % TICKS_PER_DAY) / HORA_TICKS) !== 6) sim.tick += HORA_TICKS;
    sim.tick -= HORA_TICKS;
    horas(sim, 1);
    const st = systemsState(sim)!;
    expect(st.jobs.jobAt[pos]).toBeGreaterThanOrEqual(0);
    terminarTrabajo(sim, pos);
    horas(sim, 1);
    expect(aq.obras.farmSource(lejos)).not.toBeNull();
    expect(aq.obras.farmSource(m.idx(12, 4, 0))).toBeNull();
  });

  it("la presa guarda en la cuenca llena y suelta en la sequía", () => {
    const { sim, aq, f, m } = conRio();
    sim.apply({ type: "fuerza", act: "trazar", k: "presa", x0: 5, y0: 13, x1: 8, y1: 13, z: 0 });
    levantarTodo(sim);
    const b = aq.basinAt(m.idx(5, 12, 0));
    const cap = aq.cap[b];
    expect(f.presaDia(b, cap, cap, 1)).toBe(cap);
    expect(f.trazos[0].guarda).toBeGreaterThan(0);
    for (let d = 0; d < 5; d++) f.presaDia(b, cap, cap, 1);
    const guarda = f.trazos[0].guarda;
    expect(guarda).toBe(Math.floor((cap * 10 * 4) / 100)); // 4 casillas × 10 %
    const bajo = Math.floor((cap * 40) / 100);
    expect(f.presaDia(b, bajo, cap, 1)).toBeGreaterThan(bajo);
    expect(f.trazos[0].guarda).toBeLessThan(guarda);
  });

  it("la compuerta cerrada corta el agua de la acequia", () => {
    const sim = flat(SELVA, 7);
    const m = sim.map;
    rect(sim, 4, 4, 9, 9, 0, Tile.Water);
    const aq = aguaOf(sim)!;
    aq.ensure();
    darFuerza(sim, ["compuerta"]);
    // Una acequia ya hecha a mano (como la deja la 6b).
    aq.obras.acequias.push({ tiles: [m.idx(10, 6, 0), m.idx(11, 6, 0), m.idx(12, 6, 0), m.idx(13, 6, 0)], built: [1, 1, 1, 1], barro: 0 } as never);
    aq.obras.version++;
    const lejos = m.idx(16, 6, 0);
    expect(aq.obras.farmSource(lejos)).not.toBeNull();
    poner(sim, "compuerta", 11, 6);
    levantarTodo(sim);
    sim.apply({ type: "fuerza", act: "compuerta", pos: m.idx(11, 6, 0) });
    expect(aq.obras.farmSource(lejos)).toBeNull();
    sim.apply({ type: "fuerza", act: "compuerta", pos: m.idx(11, 6, 0) });
    expect(aq.obras.farmSource(lejos)).not.toBeNull();
  });
});

describe("el molino de aspas y la tormenta", () => {
  it("se avisa el día antes; con las velas puestas se rompe un aspa, recogidas no", () => {
    for (const recoger of [false, true]) {
      const sim = flat(CONTRAST_SITES.desierto, 8); // abierto: sopla
      const f = darFuerza(sim, ["molino_aspas"]);
      poner(sim, "aspas", 20, 20);
      levantarTodo(sim);
      const o = f.obraEn(sim.map.idx(20, 20, 0))!;
      // El primer día de tormenta del otoño.
      let d = DAYS_PER_SEASON * 2;
      while (!f.tormenta(d) && d < DAYS_PER_SEASON * 4 * 20) d++;
      expect(f.tormenta(d)).toBe(true);
      sim.tick = (d - 1) * TICKS_PER_DAY + 1;
      f.diaPasa();
      const card = sim.cards.find((c) => c.source === "edad:fuerza:tormenta");
      expect(card, "clásico: pregunta").toBeDefined();
      if (recoger) sim.apply({ type: "choose", card: card!.id, option: 0 });
      sim.tick = d * TICKS_PER_DAY;
      horas(sim, 1);
      expect(o.est).toBe(recoger ? Est.Hecha : Est.Rota);
    }
  });
});

describe("guardado y huella", () => {
  it("una partida sin el tramo no crea el bloque ni el flujo, y su huella es la de sin fuerza", () => {
    const a = new Sim({ w: 48, h: 48, d: 3, seed: 11, colonists: 5, site: SELVA });
    registerSystems(a, { events: false });
    const b = new Sim({ w: 48, h: 48, d: 3, seed: 11, colonists: 5, site: SELVA });
    registerSystems(b, { events: false, fuerza: false });
    for (let t = 0; t < TICKS_PER_DAY * 2; t++) {
      a.step();
      b.step();
    }
    expect(a.saveHooks.has(FUERZA_BLOB)).toBe(false);
    expect((a as unknown as { rngs: Map<string, unknown> }).rngs.has(FUERZA_STREAM)).toBe(false);
    expect(stateHash(a)).toBe(stateHash(b));
  });

  it("guardar a mitad (obra en curso, tanda a medias, trazo sin terminar) y seguir = no guardar", () => {
    const make = () => {
      const { sim } = taller();
      poner(sim, "bomba", 23, 14);
      sim.apply({ type: "fuerza", act: "trazar", k: "acueducto", x0: 12, y0: 20, x1: 18, y1: 20, z: 0 });
      return sim;
    };
    const a = make();
    for (let t = 0; t < TICKS_PER_DAY; t++) a.step();
    const buf = saveSim(a);
    const b = loadSim(buf);
    registerSystems(b, { events: false });
    expect(fuerzaOf(b)!.activo).toBe(true);
    expect(stateHash(b)).toBe(stateHash(a));
    for (let t = 0; t < TICKS_PER_DAY; t++) {
      a.step();
      b.step();
    }
    expect(stateHash(b)).toBe(stateHash(a));
    expect(fuerzaOf(b)!.obras.length).toBe(fuerzaOf(a)!.obras.length);
  });
});
