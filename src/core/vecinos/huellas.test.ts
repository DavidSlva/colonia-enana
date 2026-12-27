/**
 * Ciudades vecinas, parte 3 ("Las huellas y la sala honda"; decisión en docs/decisiones.md): lo que una guerra o una
 * crisis rompe queda roto hasta que lo reparan (roto.ts), la ciudad lo muestra (levantar.ts), la batalla lo entrega
 * por `aplicarHuella` (huella.ts, costura con la guerra parte 5), la sala honda está bajo la plaza con su salida
 * secreta, guardar y seguir es igual a no guardar y el bloque de antes (FORMAT 1) carga.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { Tile } from "../map";
import { Mat } from "../materials";
import { TICKS_PER_SEASON, TICKS_PER_DAY } from "../calendar";
import { worldCase, checkSaveResume } from "../testing/guardado";
import { saveSim, loadSim } from "../save";
import { stateHash } from "../hash";
import { worldOf } from "../world";
import { exteriorOf } from "../exterior";
import { erasOf } from "../eras";
import { DEFAULT_SITE } from "../world/site";
import { perfLimit } from "../testing/perf";
import { revisarVoz } from "../testing/voz";
import { Clase } from "../../content/exterior";
import { VISITA } from "../../content/visita";
import { vecinosOf, VECINOS_BLOB } from ".";
import { levantarCiudad, EstadoCasa, LADO, type EntradaCiudad } from "./levantar";
import { Roto, sumarRoto, repararRoto, ROTO_CASAS, ROTO_CASILLAS, type EntradaRota } from "./roto";
import { plazaDeGuerra, aplicarHuella, HP_MURO, type HuellaDeGuerra } from "./huella";
import { visitaDe } from "./visita";

const L = LADO;
const P = L * L;
const S = TICKS_PER_SEASON;

const entrada = (o: Partial<EntradaCiudad> = {}): EntradaCiudad => ({
  mundo: 7, clan: 2, sitio: DEFAULT_SITE, era: 2, gente: [40, 120, 20], pico: 220, muralla: [1000, 14], ruina: false, belicoso: true,
  fe: 30, artesania: 30, tick: 100_000, subeEra: 90_000, ...o,
});

function partida(seed: number, dificultad: "calmo" | "clasico" | "caotico" = "clasico") {
  const c = worldCase(seed, 0, []);
  const sim = new Sim(c.sim);
  registerSystems(sim, { dificultad });
  return sim;
}

/** Solo el mundo de fuera, estación por estación. */
function estaciones(sim: Sim, n: number) {
  const w = worldOf(sim)!;
  const ex = exteriorOf(sim)!;
  const v = vecinosOf(sim)!;
  const t0 = Math.ceil((sim.tick + 1) / S);
  for (let q = 0; q < n; q++) {
    sim.tick = (t0 + q) * S;
    erasOf(sim)!.st.era = 1;
    w.runSeason();
    ex.estacion();
    v.estacion();
    sim.cards = [];
  }
}

/** ¿Se llega por casillas abiertas del nivel z de `a` a `b`? (vecindad de cuatro; escaleras y suelo). */
function llega(m: { tiles: Uint8Array }, desde: number, hasta: number): boolean {
  const vis = new Uint8Array(m.tiles.length);
  const cola = [desde];
  vis[desde] = 1;
  const z = Math.floor(desde / P);
  for (let k = 0; k < cola.length; k++) {
    const i = cola[k];
    if (i === hasta) return true;
    const r = i - z * P, x = r % L, y = Math.floor(r / L);
    for (const [X, Y] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (X < 0 || Y < 0 || X >= L || Y >= L) continue;
      const j = z * P + Y * L + X;
      if (vis[j] || (m.tiles[j] !== Tile.Open && m.tiles[j] !== Tile.Stair)) continue;
      vis[j] = 1;
      cola.push(j);
    }
  }
  return false;
}

describe("Ciudades vecinas, parte 3: lo roto y su reparación (puro)", () => {
  it("sumar no repite y guarda lo más nuevo hasta los topes", () => {
    let r: EntradaRota[] | undefined;
    for (let k = 0; k < 40; k++) r = sumarRoto(r, [[Roto.Muro, k, k], [Roto.Casa, k, k]]);
    expect(r!.filter((x) => x[0] === Roto.Casa).length).toBe(ROTO_CASAS);
    expect(r!.filter((x) => x[0] !== Roto.Casa).length).toBe(ROTO_CASILLAS);
    expect(r!.some((x) => x[1] === 39)).toBe(true);
    expect(r!.some((x) => x[1] === 0)).toBe(false);
    r = sumarRoto(r, [[Roto.Muro, 39, 99]]);
    expect(r.filter((x) => x[0] === Roto.Muro && x[1] === 39).length).toBe(1);
  });

  it("la puerta en una estación, la muralla por cada 4 adultos, la casa por cada 40 y solo si hace falta; en crisis nada", () => {
    const r: EntradaRota[] = [[Roto.Puerta, 0, 0], [Roto.Muro, 5, 0], [Roto.Muro, 6, 0], [Roto.Muro, 7, 0], [Roto.Casa, 2, 0], [Roto.Casa, 30, 0], [Roto.Ceniza, 77, 0]];
    // Antes de una estación, nada (una puerta rota ayer sigue rota hoy); la ceniza sigue.
    expect(repararRoto(r, S - 1, 100, 20, false)).toEqual(r);
    // En crisis, nada se repara (la ceniza igual se va).
    expect(repararRoto(r, S, 100, 20, true)!.length).toBe(6);
    // 8 adultos: la puerta y dos casillas; sin 40 adultos, ninguna casa.
    expect(repararRoto(r, S, 8, 20, false)).toEqual([[Roto.Muro, 7, 0], [Roto.Casa, 2, 0], [Roto.Casa, 30, 0]]);
    // 100 adultos: dos casas por estación, pero la 30 no hace falta (viven en 20): queda en ruinas.
    expect(repararRoto(r, S, 100, 20, false)).toEqual([[Roto.Casa, 30, 0]]);
    expect(repararRoto([[Roto.Puerta, 1, 0]], S, 0, 0, false)).toBeUndefined();
  });

  it("la ciudad muestra lo roto: brecha, puerta sin jambas, casa con ceniza que después es caída; sin nada, la de antes", () => {
    const sano = levantarCiudad(entrada());
    const sano2 = levantarCiudad(entrada({ roto: [] }));
    expect(Array.from(sano2.map.tiles)).toEqual(Array.from(sano.map.tiles));
    const roto: EntradaRota[] = [[Roto.Muro, 10, 99_000], [Roto.Muro, 11, 99_000], [Roto.Puerta, 0, 99_000], [Roto.Casa, 1, 99_000], [Roto.Ceniza, 64 * L + 50, 99_000]];
    const a = levantarCiudad(entrada({ roto }));
    const b = levantarCiudad(entrada({ roto }));
    expect(Array.from(a.map.tiles)).toEqual(Array.from(b.map.tiles));
    const br = a.entradas.filter((x) => x.k === "brecha");
    expect(br.length).toBe(1);
    expect(br[0].ancho).toBe(2);
    expect(a.entradas.find((x) => x.k === "puerta" && x.calle === 0)!.rota).toBe(true);
    expect(a.muralla.length).toBeLessThan(sano.muralla.length - 2);
    expect(a.casas[1].estado).toBe(EstadoCasa.Quemada);
    expect(a.casas[1].viven).toBe(0);
    expect(a.map.mats[(a.casas[1].y + 2) * L + a.casas[1].x + 2]).toBe(Mat.Ceniza);
    expect(a.vivas).toBe(sano.vivas - 1);
    // Una estación después ya no hay ceniza: queda caída hasta que la levanten.
    const c = levantarCiudad(entrada({ roto, tick: 99_000 + S }));
    expect(c.casas[1].estado).toBe(EstadoCasa.Caida);
  });
});

describe("Ciudades vecinas, parte 3: la sala honda", () => {
  it("bajo la plaza: escalera, sala, despensa y refugio, y un túnel a una salida escondida afuera de la muralla", () => {
    for (const mundo of [7, 8, 9, 10, 11]) {
      const p = levantarCiudad(entrada({ mundo }));
      const ho = p.honda;
      expect(p.map.d).toBe(2);
      expect(ho.niveles).toBe(1);
      expect(p.map.tiles[ho.escalera]).toBe(Tile.Stair);
      expect(p.map.tiles[ho.escalera + P]).toBe(Tile.Stair);
      for (const i of [...ho.sala, ...ho.despensa, ...ho.refugio]) expect([Tile.Open, Tile.Stair]).toContain(p.map.tiles[i]);
      expect(llega(p.map, ho.escalera + P, ho.despensa[0])).toBe(true);
      expect(llega(p.map, ho.escalera + P, ho.refugio[0])).toBe(true);
      expect(llega(p.map, ho.escalera + P, ho.secreta + P)).toBe(true);
      expect(p.map.tiles[ho.secreta]).toBe(Tile.Stair);
      const d = (i: number) => Math.hypot((i % L) - L / 2, Math.floor(i / L) - L / 2);
      expect(d(ho.secreta)).toBeGreaterThan(Math.max(...p.muralla.map(d)));
      expect(p.entradas.some((x) => x.k === "secreta" && x.pos === ho.secreta)).toBe(true);
      expect(ho.botin.find((b) => b.k === "comida")!.n).toBeGreaterThan(0);
      expect(ho.respiraderos.length).toBeGreaterThan(0);
    }
    // Desde el Hierro, el refugio hondo un nivel más abajo; la ruina tiene su sala vacía.
    const hierro = levantarCiudad(entrada({ era: 3, subeEra: 50_000 }));
    expect(hierro.map.d).toBe(3);
    expect(hierro.honda.niveles).toBe(2);
    expect(hierro.honda.hondo.length).toBeGreaterThan(0);
    for (const i of hierro.honda.hondo) expect(Math.floor(i / P)).toBe(2);
    const ruina = levantarCiudad(entrada({ ruina: true }));
    expect(ruina.honda.botin.every((b) => b.n === 0)).toBe(true);
    expect(ruina.honda.sala.length).toBeGreaterThan(0);
  });

  it("la visita la cuenta al tocar abajo", () => {
    const sim = partida(21);
    for (let t = 0; t < 300; t++) sim.step();
    const w = worldOf(sim)!;
    const c = w.world.clans.find((k) => !w.gone[k.id])!.id;
    const e = visitaDe(sim, c)!;
    const s = e.plano.honda.sala[0] - P;
    expect(e.tocar(s % L, Math.floor(s / L), 1)).toBe(VISITA.sala);
    const t = e.plano.honda.escalera;
    expect(e.tocar(t % L, Math.floor(t / L), 0)).toBe(VISITA.escalera);
  });
});

describe("Ciudades vecinas, parte 3: la guerra, la crisis y la ficha", () => {
  it("plazaDeGuerra: la misma ciudad que se visita, con muros por era, entradas, la secreta sin saber y su gente", () => {
    const sim = partida(22);
    for (let t = 0; t < 300; t++) sim.step();
    const v = vecinosOf(sim)!;
    const w = worldOf(sim)!;
    const c = w.world.clans.find((k) => !w.gone[k.id])!.id;
    const f = v.fichas[c];
    f.e = 1;
    f.m = [0, 6];
    const a = plazaDeGuerra(sim, c, 10)!;
    const b = plazaDeGuerra(sim, c, 10)!;
    expect(Array.from(a.map.tiles)).toEqual(Array.from(b.map.tiles));
    expect(Array.from(a.map.tiles)).toEqual(Array.from(visitaDe(sim, c)!.mapa.tiles));
    expect(a.era).toBe(1);
    expect(a.entradas.length).toBeGreaterThanOrEqual(2);
    expect(a.entradas.find((x) => x.k === "secreta")!.sabida).toBe(false);
    expect(a.muros.every((m) => m.hp === HP_MURO[1] && !m.almenas)).toBe(true);
    expect(a.casas.every((k) => k.viven > 0)).toBe(true);
    expect(a.gente.adultos).toBe(w.pop[c * 3 + 1]);
    expect(a.gente.pelean).toBeGreaterThan(0);
    expect(a.llegada.length).toBe(3);
    expect(a.respiraderos.length).toBeGreaterThan(0);
    w.gone[c] = 1;
    expect(plazaDeGuerra(sim, c)).toBeNull();
  });

  it("aplicarHuella: lo que rompió la batalla queda en la ficha, baja la gente (los que huyen van a otro clan), se ve y se repara", () => {
    const sim = partida(23);
    for (let t = 0; t < 300; t++) sim.step();
    const v = vecinosOf(sim)!;
    const w = worldOf(sim)!;
    const c = w.world.clans.find((k) => !w.gone[k.id])!.id;
    v.fichas[c].m = [0, 8];
    v.fichas[c].e = 1;
    w.pop[c * 3] = 40;
    w.pop[c * 3 + 1] = 150;
    w.pop[c * 3 + 2] = 20;
    const pl = plazaDeGuerra(sim, c)!;
    const puerta = pl.entradas.find((x) => x.k === "puerta")!;
    const casa = pl.casas[0];
    const totalMundo = () => w.world.clans.reduce((n, k) => n + w.total(k.id), 0);
    const antesC = w.total(c), antesM = totalMundo();
    const hu: HuellaDeGuerra = {
      ciudad: c, dia: Math.floor(sim.tick / TICKS_PER_DAY),
      roto: [{ pos: pl.muros[5].pos, era: Tile.Rock }, { pos: pl.muros[6].pos, era: Tile.Rock }, { pos: puerta.pos, era: Tile.Open }, { pos: P + 3 * L + 3, era: Tile.Rock }],
      quemado: [casa.adentro[4], 3 * L + 3],
      muertos: 6, heridos: 4, huyeron: 10, cautivos: 2, botin: { comida: 20 }, tomada: false,
    };
    const roto = aplicarHuella(sim, hu);
    expect(roto.map((x) => x[0]).sort()).toEqual([Roto.Muro, Roto.Muro, Roto.Puerta, Roto.Casa, Roto.Tunel, Roto.Ceniza].sort());
    expect(w.total(c)).toBe(antesC - 18);
    expect(totalMundo()).toBe(antesM - 8); // los que huyeron siguen en el mundo
    expect(v.golpes.some((g) => g[0] === c)).toBe(false); // 18 de 210: no es un golpe fuerte
    // La visita lo muestra.
    const e = visitaDe(sim, c)!;
    expect(e.plano.entradas.some((x) => x.k === "brecha")).toBe(true);
    const calle = pl.plano.entradas.find((q) => q.pos === puerta.pos)!.calle;
    expect(e.plano.entradas.find((x) => x.k === "puerta" && x.calle === calle)!.rota).toBe(true);
    expect(e.plano.casas[0].estado).toBe(EstadoCasa.Quemada);
    expect(e.mapa.tiles[P + 3 * L + 3]).toBe(Tile.Open);
    // Se repara estación por estación: la puerta primero, después todo lo que hace falta.
    // La primera estación llega antes de que pase una entera: nada se repara todavía.
    estaciones(sim, 1);
    const f = v.fichas[c];
    expect(f.r!.some((x) => x[0] === Roto.Puerta)).toBe(true);
    estaciones(sim, 1);
    expect(f.r?.some((x) => x[0] === Roto.Puerta || x[0] === Roto.Ceniza) ?? false).toBe(false);
    estaciones(sim, 6);
    expect(f.r ?? []).toEqual([]);
    // Un golpe fuerte cuenta para la quiebra.
    aplicarHuella(sim, { ...hu, roto: [], quemado: [], muertos: Math.ceil(w.total(c) / 5), huyeron: 0, cautivos: 0 });
    expect(v.golpes.some((g) => g[0] === c)).toBe(true);
  });

  it("la crisis rompe y la guerra de fuera también; en crisis no se repara", () => {
    const sim = partida(24, "caotico");
    const v = vecinosOf(sim)!;
    const w = worldOf(sim)!;
    const ex = exteriorOf(sim)!;
    const c = w.world.clans.find((k) => !w.gone[k.id])!.id;
    v.fichas[c].m = [0, 8];
    sim.tick = 5 * S;
    v.romper(c, 0, false);
    expect(v.fichas[c].r!.some((x) => x[0] === Roto.Casa)).toBe(true);
    // Quiebra: tierra muy cansada y un golpe.
    const f = v.fichas[c];
    let n = 0;
    while (f.q === undefined && n++ < 40) {
      f.c = 60;
      v.golpear(c);
      w.pop[c * 3 + 1] = w.capacidad(c) * 2;
      estaciones(sim, 1);
    }
    expect(f.q).toBeDefined();
    const r0 = f.r!.length;
    estaciones(sim, 2);
    expect(f.r!.length).toBeGreaterThanOrEqual(Math.min(r0, 1)); // en crisis, lo roto sigue
    // La guerra de fuera que los atacó abre la muralla y quema casas.
    const d = w.world.clans.find((k) => k.id !== c && !w.gone[k.id])!.id;
    const otra = w.world.clans.find((k) => k.id !== c && k.id !== d && !w.gone[k.id])!.id;
    v.fichas[otra].m = [0, 8];
    delete v.fichas[otra].r;
    sim.tick += 10;
    ex.nuevoHecho(Clase.Guerra, d, otra, 0, "codicia", "una guerra de prueba");
    estaciones(sim, 1);
    const ro = v.fichas[otra].r ?? [];
    expect(ro.some((x) => x[0] === Roto.Puerta)).toBe(true);
    expect(ro.filter((x) => x[0] === Roto.Muro).length).toBeGreaterThanOrEqual(2);
  });

  it("la ficha cuenta lo roto que vimos, con la voz de siempre", () => {
    const t = VISITA.vista(4, 180, 22) + VISITA.vistaRoto({ casillas: 3, casas: 2 });
    expect(t).toContain("muralla rota");
    expect(revisarVoz(t, "barra")).toEqual([]);
    expect(VISITA.vistaRoto({ casillas: 0, casas: 0 })).toBe("");
  });
});

describe("Ciudades vecinas, parte 3: guardado", () => {
  it("guardar con lo roto a medio reparar y seguir es igual a no guardar", () => {
    const c = worldCase(25, S + 2 * TICKS_PER_DAY, [300, S - 5, S + TICKS_PER_DAY], 60);
    const r = checkSaveResume({
      ...c,
      register: { dificultad: "caotico" },
      setup: (sim) => {
        const v = vecinosOf(sim)!;
        const w = worldOf(sim)!;
        for (const k of w.world.clans.slice(0, 3)) {
          v.fichas[k.id].m = [0, 8];
          v.romper(k.id, k.id, true);
        }
      },
    });
    expect(r.diverged).toBeNull();
  }, 240_000);

  it("el bloque de antes (FORMAT 1, sin nada roto) carga; con el bloque nuevo, el mismo stateHash", () => {
    const sim = partida(26);
    for (let t = 0; t < 400; t++) sim.step();
    const v = vecinosOf(sim)!;
    v.fichas[0].m = [0, 8];
    v.romper(0, 1, true);
    const b = loadSim(saveSim(sim));
    registerSystems(b);
    expect(stateHash(b)).toBe(stateHash(sim));
    expect(vecinosOf(b)!.fichas[0].r).toEqual(v.fichas[0].r);
    // Un bloque FORMAT 1 (la parte 2): sin `r`.
    const viejo = loadSim(saveSim(sim));
    const d = JSON.parse(new TextDecoder().decode(new Uint8Array(viejo.restoreBlobs![VECINOS_BLOB])));
    d.f = 1;
    for (const f of d.c) delete f.r;
    viejo.restoreBlobs![VECINOS_BLOB] = new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
    registerSystems(viejo);
    expect(vecinosOf(viejo)!.fichas.length).toBe(v.fichas.length);
    expect(vecinosOf(viejo)!.fichas.every((f) => f.r === undefined)).toBe(true);
  });

  it("romper y reparar no encarecen la estación", () => {
    const sim = partida(27, "caotico");
    const v = vecinosOf(sim)!;
    for (const f of v.fichas) f.m = [0, 8];
    sim.tick = S;
    for (let c = 0; c < v.fichas.length; c++) v.romper(c, c, true);
    estaciones(sim, 2);
    let peor = Infinity;
    for (let k = 0; k < 3; k++) {
      for (let c = 0; c < v.fichas.length; c++) v.romper(c, c + k, true);
      const t0 = performance.now();
      for (let q = 0; q < 20; q++) v.estacion();
      peor = Math.min(peor, (performance.now() - t0) / 20);
    }
    expect(peor).toBeLessThan(perfLimit(1));
  });
});
