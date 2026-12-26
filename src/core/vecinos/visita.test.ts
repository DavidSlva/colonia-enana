/**
 * Ciudades vecinas, parte 2 ("Entrar a mirar"; decisión en docs/decisiones.md): la ciudad de un clan se levanta pura de
 * su ficha (levantar.ts), crecer no mueve una casa, la muralla cierra y sus puertas no encierran a nadie (la prueba de
 * 200 ciudades del prototipo del anexo), la gente camina por la calle y de noche está adentro, mirar no toca la
 * partida, y la caravana va a mirar, se queda un día más y la ficha anota lo que vio; guardar y seguir es igual.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { Tile } from "../map";
import { TICKS_PER_DAY } from "../calendar";
import { generateWorld, suggestSites, siteAt } from "../world";
import { saberOf } from "../saber";
import { Tier } from "../agents";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { DEFAULT_SITE } from "../world/site";
import { perfLimit } from "../testing/perf";
import { comercioOf } from "../comercio";
import { caravanasOf, finDe, QUEDAR_MAX } from "../comercio/caravana";
import { MIRAR } from "../../content/visita";
import { vecinosOf } from ".";
import { trazado, muralla, parcelas, levantarCiudad, semillaCiudad, EstadoCasa, LADO, type EntradaCiudad } from "./levantar";
import { visitaDe, PERSONA_VECINA } from "./visita";

const L = LADO;

/** La planta pelada (sin el generador): calles y plaza libres, casas de 5 × 5 con su puerta y la muralla. */
function planta(seed: number, n: number) {
  const t = trazado(seed);
  const m = muralla(t, n);
  const par = parcelas(t, n, m);
  const bloq = new Uint8Array(L * L);
  const PX = [2, 2, 0, 4], PY = [0, 4, 2, 2];
  for (const p of par.slice(0, 48))
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 5; i++) {
        const borde = i === 0 || j === 0 || i === 4 || j === 4;
        if (borde && !(i === PX[p.lado] && j === PY[p.lado])) bloq[(p.y + j) * L + p.x + i] = 1;
      }
  for (const i of m.muros) bloq[i] = 1;
  return { t, m, par, bloq };
}

/** ¿Se llega del borde del mapa a la plaza? */
function llegaPlaza(bloq: Uint8Array): boolean {
  const vis = new Uint8Array(L * L);
  const cola: number[] = [];
  for (let k = 0; k < L; k++)
    for (const i of [k, (L - 1) * L + k, k * L, k * L + L - 1])
      if (!bloq[i] && !vis[i]) (vis[i] = 1), cola.push(i);
  const C = (L >> 1) * L + (L >> 1);
  for (let a = 0; a < cola.length; a++) {
    const i = cola[a];
    if (i === C) return true;
    const x = i % L, y = (i / L) | 0;
    for (const [X, Y] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (X < 0 || Y < 0 || X >= L || Y >= L) continue;
      const j = Y * L + X;
      if (!bloq[j] && !vis[j]) (vis[j] = 1), cola.push(j);
    }
  }
  return false;
}

const entrada = (o: Partial<EntradaCiudad> = {}): EntradaCiudad => ({
  mundo: 7, clan: 2, sitio: DEFAULT_SITE, era: 2, gente: [40, 120, 20], pico: 220, muralla: [1000, 14], ruina: false, belicoso: true,
  fe: 30, artesania: 30, tick: 100_000, subeEra: 90_000, ...o,
});

describe("Levantar la ciudad de un clan", () => {
  it("200 ciudades: la muralla cierra, tiene 3 o 4 puertas, deja cinturón y cerrar una puerta no encierra a nadie", () => {
    let cinturon = L;
    for (let s = 0; s < 200; s++) {
      const seed = semillaCiudad(1000 + s, s % 14);
      const n = 6 + (s % 30);
      const { m, bloq, t } = planta(seed, n);
      expect(m.muros.length, `muralla de la ciudad ${s}`).toBeGreaterThan(40);
      const calles = new Set(m.pasos.map((p) => p.calle));
      expect(calles.size, `puertas de la ciudad ${s}`).toBe(t.calles.length);
      expect(calles.size).toBeGreaterThanOrEqual(3);
      expect(llegaPlaza(bloq), `se entra a la ciudad ${s}`).toBe(true);
      // Cerrar cada puerta (todas las casillas de su calle en la muralla): se sigue llegando por las otras.
      for (const c of calles) {
        const b = bloq.slice();
        for (const p of m.pasos) if (p.calle === c) b[p.pos] = 1;
        expect(llegaPlaza(b), `ciudad ${s} sin la puerta ${c}`).toBe(true);
      }
      // Todas cerradas: la muralla encierra la plaza (no hay agujeros).
      const b = bloq.slice();
      for (const p of m.pasos) b[p.pos] = 1;
      expect(llegaPlaza(b), `la muralla de la ciudad ${s} no cierra`).toBe(false);
      for (const i of m.muros) cinturon = Math.min(cinturon, i % L, (i / L) | 0, L - 1 - (i % L), L - 1 - ((i / L) | 0));
    }
    expect(cinturon).toBeGreaterThanOrEqual(20);
  });

  it("es pura, crecer no mueve una casa y ninguna casa pisa una calle", () => {
    const a = levantarCiudad(entrada());
    const b = levantarCiudad(entrada());
    expect(Array.from(a.map.tiles)).toEqual(Array.from(b.map.tiles));
    expect(Array.from(a.muros)).toEqual(Array.from(b.muros));
    const chica = levantarCiudad(entrada({ gente: [10, 40, 5], pico: 55, muralla: undefined }));
    const grande = levantarCiudad(entrada({ gente: [60, 200, 40], pico: 300, muralla: undefined }));
    expect(chica.casas.length).toBeGreaterThan(3);
    expect(grande.casas.length).toBeGreaterThan(chica.casas.length);
    for (let k = 0; k < chica.casas.length; k++) {
      const p = chica.casas[k], q = grande.casas[k];
      expect([q.x, q.y, q.lado]).toEqual([p.x, p.y, p.lado]);
    }
    const calles = new Set(a.trazado.calles.flat());
    for (const c of a.casas) for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) expect(calles.has((c.y + j) * L + c.x + i)).toBe(false);
    // Tope de casas, era de las casas (las del centro, renovadas) y las señas.
    expect(grande.casas.length).toBeLessThanOrEqual(48);
    expect(a.casas[0].era).toBe(2);
    expect(a.casas.some((c) => c.era === 1)).toBe(true);
    expect(a.rito).toBeGreaterThanOrEqual(0);
    expect(a.taller).toBeGreaterThanOrEqual(0);
    expect(a.torres.length).toBeGreaterThan(0);
  });

  it("crisis: casas vacías con techo; años después, caídas; ruina: nadie y la muralla rota", () => {
    const crisis = levantarCiudad(entrada({ quiebra: 99_000 }));
    expect(crisis.casas.some((c) => c.estado === EstadoCasa.Vacia)).toBe(true);
    const despues = levantarCiudad(entrada({ quiebra: 1000, tick: 3_000_000, subeEra: 2_990_000 }));
    expect(despues.casas.some((c) => c.estado === EstadoCasa.Caida)).toBe(true);
    expect(despues.casas.some((c) => c.estado === EstadoCasa.Vacia)).toBe(false);
    const ruina = levantarCiudad(entrada({ ruina: true }));
    expect(ruina.vivas).toBe(0);
    expect(ruina.casas.every((c) => c.estado === EstadoCasa.Caida)).toBe(true);
    expect(ruina.muralla.length).toBeLessThan(levantarCiudad(entrada()).muralla.length);
    expect(ruina.map.tiles[ruina.plaza]).not.toBe(Tile.Hearth);
  });
});

// ------------------------------------------------------------------ la escena y la caravana

function game(seed = 31) {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists: 14, site: siteAt(world, s.x, s.y) });
  registerSystems(sim, { cava: false });
  return sim;
}

function cercano(sim: Sim): number {
  const w = caravanasOf(sim)!.co.world;
  return w.world.clans.filter((c) => !w.gone[c.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id)[0].id;
}

describe("Entrar a mirar: la escena", () => {
  it("es determinista, nadie pisa un muro, de día andan y de noche están adentro; mirar no toca la partida", () => {
    const sim = game();
    for (let t = 0; t < 300; t++) sim.step();
    const c = cercano(sim);
    const h0 = stateHash(sim);
    const a = visitaDe(sim, c)!;
    const b = visitaDe(sim, c)!;
    expect(a.gente.n).toBeGreaterThan(0);
    const dia = Math.floor(sim.tick / TICKS_PER_DAY) * TICKS_PER_DAY;
    let vistos = 0;
    for (let t = dia; t < dia + TICKS_PER_DAY; t += 37) {
      a.paso(t);
      b.paso(t);
      expect(Array.from(a.foto().agentes)).toEqual(Array.from(b.foto().agentes));
      const hora = (t - dia) / (TICKS_PER_DAY / 24);
      for (let k = 0; k < a.gente.n; k++) {
        const p = a.gente.pos[k];
        if (hora < 5 || hora > 23) expect(p, "de noche adentro").toBe(-1);
        if (p < 0) continue;
        vistos++;
        expect(a.muros[p], "nadie en un muro").toBe(0);
        expect([Tile.Open, Tile.Farm, Tile.Hearth]).toContain(a.mapa.tiles[p]);
      }
    }
    expect(vistos).toBeGreaterThan(0);
    a.paso(dia + TICKS_PER_DAY / 2);
    const f = a.foto();
    expect(f.agentes.length).toBeGreaterThan(0);
    expect(f.agentes[5]).toBeGreaterThanOrEqual(PERSONA_VECINA);
    // Un toque dice algo de una casa.
    const casa = a.plano.casas[0];
    expect(a.tocar(casa.x + 2, casa.y + 2)).toBeTruthy();
    expect(stateHash(sim)).toBe(h0);
  });

  it("cuesta poco: armar una vez y el paso de cada tick", () => {
    const sim = game();
    const c = cercano(sim);
    const t0 = performance.now();
    const e = visitaDe(sim, c)!;
    const armar = performance.now() - t0;
    const t1 = performance.now();
    for (let t = 0; t < 1200; t++) e.paso(sim.tick + t);
    const paso = (performance.now() - t1) / 1200;
    // La colonia sola y la colonia con la ciudad mirada (paso y foto en cada tick: más de lo que pide la pantalla).
    const t2 = performance.now();
    for (let t = 0; t < 600; t++) sim.step();
    const sola = (performance.now() - t2) / 600;
    const t3 = performance.now();
    for (let t = 0; t < 600; t++) {
      sim.step();
      e.paso(sim.tick);
      e.foto();
    }
    const juntas = (performance.now() - t3) / 600;
    console.log(`Visita: armar ${armar.toFixed(1)} ms, paso ${(paso * 1000).toFixed(1)} µs por tick, ${e.gente.n} personas; colonia sola ${sola.toFixed(3)} ms/tick, con la ciudad ${juntas.toFixed(3)} ms/tick`);
    expect(armar).toBeLessThan(perfLimit(400, 200));
    expect(paso).toBeLessThan(perfLimit(0.3, 0.1));
  });
});

/** Un adulto sabe "Los que van". */
function darSaber(sim: Sim): void {
  const sab = saberOf(sim)!;
  const d = DESCUBRIMIENTOS.findIndex((x) => x.id === "los_que_van");
  for (let a = 0; a < sim.agents.count; a++)
    if (sim.agents.tier[a] === Tier.Detailed) {
      sab.darSaber(sim.agents.nameId[a], d);
      sab.recount();
      return;
    }
}

function aMirar(seed = 31) {
  const sim = game(seed);
  for (let t = 0; t < 600; t++) sim.step();
  darSaber(sim);
  sim.stock.food = 2000;
  const co = comercioOf(sim)!;
  // Nada apartado que valga: solo pueden ir a mirar.
  co.damosPara = (() => ({ damos: [] })) as unknown as typeof co.damosPara;
  const car = caravanasOf(sim)!;
  const w = co.world;
  const c = w.world.clans.filter((k) => !w.gone[k.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id).find((k) => car.plan(0, k.id).ok)!.id;
  return { sim, car, c };
}

describe("Entrar a mirar: la caravana", () => {
  it("sin nada que llevar van a mirar; llegan, la ficha anota lo que vieron, se quedan un día más y vuelven", () => {
    const { sim, car, c } = aMirar();
    const p = car.plan(0, c);
    expect(p.mirar).toBe(true);
    sim.apply({ type: "trato", act: "ir", clan: c });
    const card = sim.cards.find((k) => k.source === "comercio:caravana" && k.options.length === 2)!;
    expect(card.title).toContain("mirar");
    expect(card.text.length).toBeLessThanOrEqual(230);
    sim.apply({ type: "choose", card: card.id, option: 1 });
    const v = car.viajes[0];
    expect(v.mi).toBe(1);
    expect(car.enCiudad(c)).toBeNull();
    while (Math.floor((sim.tick - v.sale) / TICKS_PER_DAY) < v.dias) sim.step();
    expect(car.enCiudad(c)).toBe(v);
    expect(vecinosOf(sim)!.vista(c)!.mirar).toBe(true);
    // Un día más: una ración por persona.
    const comida = sim.stock.food;
    sim.apply({ type: "trato", act: "quedar", clan: c });
    expect(v.q).toBe(1);
    expect(sim.stock.food).toBe(comida - car.vivos(v).length);
    for (let k = 1; k < QUEDAR_MAX + 2; k++) sim.apply({ type: "trato", act: "quedar", clan: c });
    expect(v.q).toBe(QUEDAR_MAX);
    // Llegan (el paso del día del destino) y la ficha dice lo que vieron.
    while (v.hecho <= v.dias) sim.step();
    const f = vecinosOf(sim)!.ficha(c)!;
    expect(f.v?.[0]).toBeGreaterThan(0);
    expect(vecinosOf(sim)!.vista(c)!.segun).toContain("La vimos el año");
    // Siguen allá los días de más y después vuelven.
    expect(car.enCiudad(c)).toBe(v);
    while (car.viajes.length) sim.step();
    expect(Math.floor((sim.tick - v.sale) / TICKS_PER_DAY)).toBeGreaterThanOrEqual(finDe(v) + 1);
    if (car.vivos(v).length) {
      const vuelta = sim.cards.find((k) => k.source === "comercio:caravana" && k.options.length === 0)!;
      expect(vuelta.text.startsWith(MIRAR.vuelta)).toBe(true);
    }
  });

  it("guardar con la caravana allá (y un día de más) y seguir es igual a no guardar", () => {
    const { sim, car, c } = aMirar();
    sim.apply({ type: "trato", act: "ir", clan: c });
    const card = sim.cards.find((k) => k.source === "comercio:caravana" && k.options.length === 2)!;
    sim.apply({ type: "choose", card: card.id, option: 1 });
    const v = car.viajes[0];
    while (Math.floor((sim.tick - v.sale) / TICKS_PER_DAY) < v.dias) sim.step();
    sim.apply({ type: "trato", act: "quedar", clan: c });
    const b = loadSim(saveSim(sim));
    registerSystems(b, { cava: false });
    expect(stateHash(b)).toBe(stateHash(sim));
    for (let t = 0; t < 4 * TICKS_PER_DAY; t++) {
      sim.step();
      b.step();
    }
    expect(stateHash(b)).toBe(stateHash(sim));
  });
});
