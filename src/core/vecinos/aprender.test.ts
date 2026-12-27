/**
 * Ciudades vecinas, parte 4 ("Aprender mirando, y los tuyos allá"; decisión en docs/decisiones.md): lo que sabe una
 * ciudad sale puro de su era; lo que la caravana ve y no sabemos adelanta la línea al volver, con sus topes (por
 * visita, por año, por saber y una vez por ciudad) y su causa en la crónica; ellos copian de nuestros tratos; los
 * nuestros que viven allá se encuentran en la visita con su nombre; mirar no toca la partida; guardar y seguir es igual
 * a no guardar, y el bloque de antes (FORMAT 2) sigue saliendo igual cuando no hay nada de la parte 4.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR } from "../calendar";
import { generateWorld, suggestSites, siteAt, worldOf } from "../world";
import { saberOf } from "../saber";
import { erasOf } from "../eras";
import { exteriorOf } from "../exterior";
import { guerraOf } from "../guerra";
import { sacarDelMapa } from "../eras";
import { Tier } from "../agents";
import { comercioOf } from "../comercio";
import { caravanasOf } from "../comercio/caravana";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { revisarVoz } from "../testing/voz";
import { vecinosOf, VECINOS_BLOB } from ".";
import {
  saberesDeCiudad,
  elegirMirar,
  copiaDeTratos,
  eraDeSaber,
  MIRAR_POR_VISITA,
  MIRAR_POR_ANIO,
  MIRAR_PCT,
  MIRAR_PCT_OTRA,
  COPIA_TRATO,
  COPIA_ESTACION,
  type Mirado,
} from "./aprender";
import { visitaDe } from "./visita";

const eraDe = (id: string) => eraDeSaber(DESCUBRIMIENTOS.find((d) => d.id === id)!.era);

describe("Aprender mirando: lo puro", () => {
  it("lo que sabe una ciudad sale de su era, es puro y crece con su avance", () => {
    const a = saberesDeCiudad(7, 3, 2, 40);
    expect(saberesDeCiudad(7, 3, 2, 40)).toEqual(a);
    // Todo lo de las eras anteriores (lo mirable) y nada de las siguientes.
    expect(a.every((id) => eraDe(id) <= 2)).toBe(true);
    for (const id of saberesDeCiudad(7, 3, 9, 0).filter((x) => eraDe(x) < 2)) expect(a).toContain(id);
    expect(saberesDeCiudad(7, 3, 2, 100).length).toBeGreaterThanOrEqual(saberesDeCiudad(7, 3, 2, 0).length);
    // Nunca lo raro ni lo arcano.
    const raros = new Set(DESCUBRIMIENTOS.filter((d) => d.rare || d.domain === "arcano").map((d) => d.id));
    expect(saberesDeCiudad(7, 3, 8, 100).some((id) => raros.has(id))).toBe(false);
    // Lo que su pueblo sabía de su era, siempre.
    const deSuEra = DESCUBRIMIENTOS.filter((d) => eraDeSaber(d.era) === 1 && !d.rare && d.domain !== "arcano").map((d) => d.id);
    expect(saberesDeCiudad(7, 3, 1, 0, deSuEra)).toEqual(expect.arrayContaining(deSuEra));
  });

  it("los topes: por visita, por año, por saber en dos ciudades y una vez por ciudad", () => {
    const suyos = saberesDeCiudad(5, 0, 3, 100);
    const no = () => false;
    const si = () => true;
    const mirados: (Mirado[] | undefined)[] = [undefined, undefined, undefined];
    const t = 10 * TICKS_PER_YEAR;
    const a = elegirMirar(5, 0, suyos, mirados, t, no, si);
    expect(a.length).toBe(MIRAR_POR_VISITA);
    expect(a.every((x) => x.pct === MIRAR_PCT)).toBe(true);
    // Lo ya visto en esta ciudad no se repite; lo visto en otra adelanta menos; en dos ciudades, ya no.
    mirados[0] = [[a[0].id, t - 2 * TICKS_PER_YEAR]];
    mirados[1] = [[a[1].id, t - 2 * TICKS_PER_YEAR]];
    const b = elegirMirar(5, 0, suyos, mirados, t, no, si);
    expect(b.map((x) => x.id)).not.toContain(a[0].id);
    const c2 = elegirMirar(5, 2, suyos, mirados, t, no, si);
    expect(c2.find((x) => x.id === a[1].id)?.pct ?? MIRAR_PCT_OTRA).toBe(MIRAR_PCT_OTRA);
    mirados[2] = [[a[1].id, t - 2 * TICKS_PER_YEAR]];
    expect(elegirMirar(5, 0, suyos, [undefined, [[a[1].id, 0]], [[a[1].id, 0]]], t, no, si).map((x) => x.id)).not.toContain(a[1].id);
    // Tope del año: tres en el último año, nada más.
    const lleno: Mirado[] = [["x1", t - 10], ["x2", t - 10], ["x3", t - 10]].slice(0, MIRAR_POR_ANIO) as Mirado[];
    expect(elegirMirar(5, 0, suyos, [undefined, lleno], t, no, si)).toEqual([]);
    // Lo que ya sabemos o no entenderíamos (falta lo de antes) no se elige.
    expect(elegirMirar(5, 0, suyos, [], t, si, si)).toEqual([]);
    expect(elegirMirar(5, 0, suyos, [], t, no, no)).toEqual([]);
  });

  it("ellos copian de cada trato solo si vamos más adelantados, con tope por estación", () => {
    expect(copiaDeTratos(1, 0, 1)).toBe(COPIA_TRATO);
    expect(copiaDeTratos(9, 0, 1)).toBe(COPIA_ESTACION);
    expect(copiaDeTratos(3, 1, 1)).toBe(0);
    expect(copiaDeTratos(0, 0, 3)).toBe(0);
  });
});

// ------------------------------------------------------------------ en la partida

function game(seed = 31) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 14, site: siteAt(world, s.x, s.y) });
  registerSystems(sim, { cava: false });
  return sim;
}

function aMirar(seed = 31) {
  const sim = game(seed);
  for (let t = 0; t < 600; t++) sim.step();
  const sab = saberOf(sim)!;
  const d = DESCUBRIMIENTOS.findIndex((x) => x.id === "los_que_van");
  for (let a = 0; a < sim.agents.count; a++)
    if (sim.agents.tier[a] === Tier.Detailed) {
      sab.darSaber(sim.agents.nameId[a], d);
      sab.recount();
      break;
    }
  sim.stock.food = 2000;
  const co = comercioOf(sim)!;
  co.damosPara = (() => ({ damos: [] })) as unknown as typeof co.damosPara;
  const car = caravanasOf(sim)!;
  const w = co.world;
  const c = w.world.clans.filter((k) => !w.gone[k.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id).find((k) => car.plan(0, k.id).ok)!.id;
  // Una ciudad del Bronce: sabe lo del Asentamiento que nosotros no.
  vecinosOf(sim)!.fichas[c].e = 2;
  return { sim, car, c };
}

function mandar(sim: Sim, c: number) {
  sim.apply({ type: "trato", act: "ir", clan: c });
  const card = sim.cards.find((k) => k.source === "comercio:caravana" && k.options.length === 2)!;
  sim.apply({ type: "choose", card: card.id, option: 1 });
  return caravanasOf(sim)!.viajes[0];
}

describe("Aprender mirando: la caravana", () => {
  it("al llegar ven lo que no sabemos; al volver adelanta la línea con la ciudad como causa, una vez", () => {
    const { sim, car, c } = aMirar();
    const v = mandar(sim, c);
    while (Math.floor((sim.tick - v.sale) / TICKS_PER_DAY) < v.dias) sim.step();
    sim.apply({ type: "trato", act: "quedar", clan: c });
    while (v.hecho <= v.dias) sim.step();
    expect(car.enCiudad(c)).toBe(v);
    expect(v.vi?.length ?? 0).toBeGreaterThan(0);
    expect(v.vi!.length).toBeLessThanOrEqual(MIRAR_POR_VISITA);
    expect(v.cuentan.some((x) => x.includes("miró cómo"))).toBe(true);
    // Mirar la ciudad mientras están allá: el oficio dice que lo están mirando.
    const vis = visitaDe(sim, c)!;
    expect(vis.vida.oficios.some((o) => o.estado === 1)).toBe(true);
    const ids = [...v.vi!];
    const sab = saberOf(sim)!;
    const prog = (id: string) => {
      const d = DESCUBRIMIENTOS.findIndex((x) => x.id === id);
      const k = Array.from(sab.lineD).indexOf(d);
      return k < 0 ? -1 : sab.lineProg[k];
    };
    while (car.viajes.length) sim.step();
    if (!car.vivos(v).length) return; // murieron en el camino: nadie lo trae (lo prueba otra semilla)
    const f = vecinosOf(sim)!.ficha(c)!;
    const traidos = ids.filter((id) => f.ap?.some((x) => x[0] === id));
    expect(traidos.length).toBeGreaterThan(0);
    for (const id of traidos) {
      expect(prog(id)).toBeGreaterThan(0);
      const d = DESCUBRIMIENTOS.findIndex((x) => x.id === id);
      expect(sab.lineFuente[Array.from(sab.lineD).indexOf(d)]).toContain("ciudad de los");
    }
    const hechos = sim.cronica!.facts({ prefijo: "vecinos:mirar" });
    expect(hechos.length).toBeGreaterThan(0);
    for (const h of hechos) expect(revisarVoz(h.text.text, "cronica")).toEqual([]);
    // Una segunda visita no vuelve a traer lo mismo de esa ciudad.
    const v2 = mandar(sim, c);
    while (v2.hecho <= v2.dias) sim.step();
    for (const id of traidos) expect(v2.vi ?? []).not.toContain(id);
  });

  it("guardar con lo visto en camino y seguir es igual a no guardar", () => {
    const { sim, c } = aMirar();
    const v = mandar(sim, c);
    while (v.hecho <= v.dias) sim.step();
    expect(v.vi?.length ?? 0).toBeGreaterThan(0);
    const b = loadSim(saveSim(sim));
    registerSystems(b, { cava: false });
    expect(stateHash(b)).toBe(stateHash(sim));
    for (let t = 0; t < (v.dias + 2) * TICKS_PER_DAY; t++) {
      sim.step();
      b.step();
    }
    expect(stateHash(b)).toBe(stateHash(sim));
  });
});

describe("Ellos copian de nosotros", () => {
  it("cada trato suma avance a un clan más atrasado; guardar a mitad de la estación y seguir es igual", () => {
    const sim = game(26);
    for (let t = 0; t < 400; t++) sim.step();
    const v = vecinosOf(sim)!;
    const w = worldOf(sim)!;
    erasOf(sim)!.st.era = 2;
    const c = w.world.clans.find((k) => !w.gone[k.id])!.id;
    v.fichas[c].e = 0;
    v.fichas[c].a = 0;
    w.trades[c] += 3;
    // A mitad de la estación: el bloque guarda los tratos que faltan contar (FORMAT 3) y carga igual.
    const blob = JSON.parse(new TextDecoder().decode(new Uint8Array(v.serialize())));
    expect(blob.f).toBe(3);
    expect(blob.tr[c]).toBe(w.trades[c] - 3);
    const b = loadSim(saveSim(sim));
    registerSystems(b, { cava: false });
    expect(stateHash(b)).toBe(stateHash(sim));
    const fin = (Math.floor(sim.tick / TICKS_PER_SEASON) + 1) * TICKS_PER_SEASON + TICKS_PER_DAY;
    while (sim.tick < fin) {
      sim.step();
      b.step();
    }
    expect(stateHash(b)).toBe(stateHash(sim));
    expect(v.fichas[c].cn).toBe(COPIA_ESTACION);
    expect(v.fichas[c].a).toBeGreaterThanOrEqual(COPIA_ESTACION);
  });

  it("un paso de era con mucho copiado lo dice el rumor y la crónica", () => {
    const sim = game(26);
    for (let t = 0; t < 400; t++) sim.step();
    const v = vecinosOf(sim)!;
    const w = worldOf(sim)!;
    erasOf(sim)!.st.era = 2;
    const c = w.world.clans.find((k) => !w.gone[k.id])!.id;
    v.fichas[c].e = 0;
    v.fichas[c].a = 99;
    v.fichas[c].cn = 30;
    exteriorOf(sim)!.hechos.length = 0; // sin año malo
    v.estacion();
    expect(v.fichas[c].e).toBe(1);
    expect(v.fichas[c].cn).toBeUndefined();
    const hechos = sim.cronica!.facts({ prefijo: "vecinos:copian" });
    expect(hechos.length).toBe(1);
    for (const h of hechos) expect(revisarVoz(h.text.text, "cronica")).toEqual([]);
  });

  it("sin nada de la parte 4 el bloque sale como antes (FORMAT 2) y un FORMAT 2 carga", () => {
    const sim = game(27);
    for (let t = 0; t < 400; t++) sim.step();
    const v = vecinosOf(sim)!;
    const blob = JSON.parse(new TextDecoder().decode(new Uint8Array(v.serialize())));
    expect(blob.f).toBe(2);
    expect(blob.tr).toBeUndefined();
    const viejo = loadSim(saveSim(sim));
    registerSystems(viejo, { cava: false });
    expect(stateHash(viejo)).toBe(stateHash(sim));
    expect(viejo.restoreBlobs?.[VECINOS_BLOB]).toBeUndefined();
  });
});

describe("Los nuestros allá", () => {
  it("el joven en prenda vive en su ciudad: camina, se toca con su nombre y la casa de los forasteros lo dice; mirar no toca la partida", () => {
    const sim = game(31);
    for (let t = 0; t < 600; t++) sim.step();
    const w = worldOf(sim)!;
    const g = guerraOf(sim)!;
    const c = w.world.clans.filter((k) => !w.gone[k.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id)[0].id;
    // Uno de los nuestros va a vivir allá en prenda (como `enviarPrenda`, sin pedir que sea joven) desde hace dos años.
    let a = sim.agents.count - 1;
    while (sim.agents.tier[a] !== Tier.Detailed) a--;
    const p = sim.agents.nameId[a];
    expect(sacarDelMapa(sim, a, -1, 1)).toBe(true);
    g.prendas.push({ persona: p, c, hasta: sim.tick + TICKS_PER_YEAR, nuestra: true, desde: sim.tick - 2 * TICKS_PER_YEAR });
    expect(g.recibirPrenda(c, 3)).toBe(true);
    const h0 = stateHash(sim);
    const vis = visitaDe(sim, c)!;
    expect(vis.vida.nuestros.map((q) => q.p)).toEqual([p]);
    expect(vis.gente.n).toBe(vis.base + 1);
    const nombre = (sim.names[p] ?? "").split(" ")[0];
    const linea = vis.dePersona(vis.base);
    expect(linea).toContain(nombre);
    expect(linea).toContain("de los nuestros");
    expect(linea).toContain("prenda");
    // De día anda por la calle.
    const dia = Math.floor(sim.tick / TICKS_PER_DAY) * TICKS_PER_DAY + TICKS_PER_DAY / 2;
    vis.paso(dia);
    expect(vis.gente.pos[vis.base]).toBeGreaterThanOrEqual(0);
    expect(vis.muros[vis.gente.pos[vis.base]]).toBe(0);
    // La casa de los forasteros.
    const casa = vis.plano.casas[vis.forasteros];
    expect(vis.tocar(casa.x + 2, casa.y + 2)).toContain(nombre);
    // El pariente de la que vino a vivir con nosotros.
    const suyo = vis.vida.suyos[0];
    expect(suyo).toBeDefined();
    const lineas = Array.from({ length: vis.base }, (_x, k) => vis.dePersona(k));
    expect(lineas.some((l) => l.includes(`de ${suyo.nombre}, que vive con nosotros`))).toBe(true);
    for (const l of [linea, ...lineas]) expect(revisarVoz(l, "barra")).toEqual([]);
    expect(stateHash(sim)).toBe(h0);
  });

  it("en una ciudad más adelantada, algunos trabajan en oficios que no sabemos", () => {
    const sim = game(31);
    for (let t = 0; t < 300; t++) sim.step();
    const w = worldOf(sim)!;
    const c = w.world.clans.find((k) => !w.gone[k.id])!.id;
    vecinosOf(sim)!.fichas[c].e = 2;
    const vis = visitaDe(sim, c)!;
    expect(vis.vida.oficios.length).toBeGreaterThan(0);
    const lineas = Array.from({ length: vis.base }, (_x, k) => vis.dePersona(k));
    expect(lineas.some((l) => l.includes("que nosotros no sabemos"))).toBe(true);
  });
});

describe("La era de un saber", () => {
  it("es la misma que ERA_INDICE con ERA_DE_SABER_FUTURO", async () => {
    const { ERA_INDICE, ERA_DE_SABER_FUTURO } = await import("../edades/api");
    for (const [k, v] of Object.entries(ERA_INDICE)) expect(eraDeSaber(k)).toBe(v);
    for (const [k, v] of Object.entries(ERA_DE_SABER_FUTURO)) expect(eraDeSaber(k)).toBe(ERA_INDICE[v]);
  });
});
