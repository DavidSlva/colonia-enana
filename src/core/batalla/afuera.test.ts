/**
 * La guerra, parte 5 ("Batalla en su tierra") y Ciudades vecinas, parte 5 ("La sala honda y la batalla"): el asalto a la
 * ciudad de un clan (batalla/afuera.ts, enganchado en campana/index.ts). La ciudad es la misma que se visita, sus puertas
 * trancadas se rompen, sus defensores esperan en la muralla y en la sala honda, lo roto queda roto allá (huella), es
 * determinista, guardar y seguir es igual a no guardar, mirarla no la cambia, en Calmo nadie muere, a los rendidos no se
 * los toca, y marchan hasta 24, nunca más de un tercio de los adultos.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { TICKS_PER_DAY } from "../calendar";
import { generateWorld, suggestSites, siteAt, worldOf } from "../world";
import { erasOf } from "../eras";
import { campanaOf, type Campana, type MarchaP } from "../campana";
import { vecinosOf } from "../vecinos";
import { entradaDe } from "../vecinos/visita";
import { levantarCiudad } from "../vecinos/levantar";
import { Tile, type GameMap } from "../map";
import type { BandoId } from "../guerra/api";
import type { DificultadId } from "../../content/dificultad";
import { ASALTO } from "../../content/asalto";
import { CAMPANA } from "../../content/campana";
import { mapaAsalto, campamento } from "./afuera";
import { EscenaAsalto } from "./afuera-escena";

function game(seed: number, dificultad: DificultadId = "clasico", colonists = 75): Sim {
  const world = generateWorld(seed);
  const s = suggestSites(world)[0];
  const sim = new Sim({ w: 48, h: 48, d: 4, seed, colonists, site: siteAt(world, s.x, s.y) });
  registerSystems(sim, { dificultad });
  erasOf(sim)!.st.era = 1;
  sim.stock.food = 4000;
  return sim;
}

function cercano(sim: Sim): number {
  const w = worldOf(sim)!;
  const cs = w.world.clans.filter((c) => !w.gone[c.id] && w.distance(c) >= 1).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id);
  return cs[0].id;
}

function enGuerraCon(sim: Sim, clan: number): Campana {
  const ca = campanaOf(sim)!;
  ca.enlace = { guerraCon: (b: BandoId) => (b.k === "clan" && b.clan === clan ? 7 : -1) };
  return ca;
}

/** Una ciudad con muralla de la era del Bronce (las puertas trancadas). */
function amurallar(sim: Sim, c: number): void {
  const f = vecinosOf(sim)!.ficha(c)!;
  f.m = [0, 14];
  f.e = 2;
}

function marchar(sim: Sim, clan: number): MarchaP {
  sim.apply({ type: "campana", act: "marchar", clan, objetivo: "cobrar" });
  const card = sim.cards.find((c) => c.source === "campana:marchar");
  if (!card) throw new Error(`sin carta: ${sim.log[0] ?? ""}`);
  sim.apply({ type: "choose", card: card.id, option: 1 });
  const m = campanaOf(sim)!.marchas[0];
  if (!m) throw new Error(`no salieron: ${sim.log[0] ?? ""}`);
  return m;
}

/** Corre hasta que empieza el asalto (o pasan los días de la ida y uno más). */
function hastaLlegar(sim: Sim, m: MarchaP): void {
  for (let i = 0; i < (m.dias + 1) * TICKS_PER_DAY && !m.as; i++) sim.step();
}

/** Corre hasta que termina el asalto. */
function hastaTerminar(sim: Sim, m: MarchaP): void {
  for (let i = 0; i < 2 * TICKS_PER_DAY && m.as; i++) sim.step();
}

/** ¿Se llega de `a` a `b` por lo caminable (niveles 0 y 1, la escalera)? */
function llega(m: GameMap, a: number, b: number): boolean {
  const P = m.w * m.h;
  const visto = new Uint8Array(m.w * m.h * 2);
  const cola = [a];
  visto[a] = 1;
  for (let i = 0; i < cola.length; i++) {
    const p = cola[i];
    if (p === b) return true;
    const x = m.xOf(p), y = m.yOf(p), z = m.zOf(p);
    const ns: number[] = [];
    if (x > 0) ns.push(p - 1);
    if (x < m.w - 1) ns.push(p + 1);
    if (y > 0) ns.push(p - m.w);
    if (y < m.h - 1) ns.push(p + m.w);
    if (m.tiles[p] === Tile.Stair) {
      if (z === 0 && m.tiles[p + P] === Tile.Stair) ns.push(p + P);
      if (z === 1 && m.tiles[p - P] === Tile.Stair) ns.push(p - P);
    }
    for (const q of ns) if (q < 2 * P && !visto[q] && (m.walkable(q) || q === b)) (visto[q] = 1), cola.push(q);
  }
  return false;
}

describe("batalla en su tierra (guerra parte 5, ciudades parte 5)", () => {
  it("la marcha llega y asalta la ciudad que se visita: misma ciudad, puertas trancadas, la secreta callada", () => {
    const sim = game(11);
    const c = cercano(sim);
    enGuerraCon(sim, c);
    amurallar(sim, c);
    const m = marchar(sim, c);
    hastaLlegar(sim, m);
    expect(m.as, sim.log.slice(0, 3).join(" | ")).toBeTruthy();
    const a = m.as!;
    // La entrada guardada es la de la visita ese día: la misma ciudad.
    expect(a.ent).toEqual(entradaDe(sim, c));
    const ma = campanaOf(sim)!.mapaAs(m)!;
    const visita = levantarCiudad(a.ent);
    let distintas = 0;
    for (let i = 0; i < visita.map.size; i++) if (visita.map.tiles[i] !== ma.map.tiles[i]) distintas++;
    expect(distintas).toBe(ma.cerradas.length + (visita.map.tiles[visita.honda.secreta] === Tile.Stair ? 1 : 0));
    expect(ma.cerradas.length).toBeGreaterThan(0);
    // Con las puertas trancadas, del campamento no se llega a la plaza sin romper (ni por la salida secreta).
    const camp = campamento(ma, a.bo);
    const plaza = ma.cor + 1;
    expect(llega(ma.map, camp, plaza)).toBe(false);
    // Rota una puerta, se entra.
    const roto = mapaAsalto(a.ent, [ma.cerradas[0]]);
    expect(llega(roto.map, camp, ma.cerradas[0])).toBe(true);
    // Hasta 40 de ellos; una parte en la sala honda (nivel 1).
    const ellos = a.b.lado.filter((l) => l === 1).length;
    expect(ellos).toBeLessThanOrEqual(ASALTO.ellosMax);
    expect(a.b.lado.some((l, u) => l === 1 && ma.map.zOf(a.b.pos[u]) === 1)).toBe(true);
  });

  it("rompen la puerta o la muralla, y lo roto queda roto allá (la huella en su ficha)", () => {
    const sim = game(13);
    const c = cercano(sim);
    enGuerraCon(sim, c);
    amurallar(sim, c);
    const r0 = vecinosOf(sim)!.ficha(c)!.r?.length ?? 0;
    const m = marchar(sim, c);
    hastaLlegar(sim, m);
    expect(m.as).toBeTruthy();
    let rotas = 0;
    for (let i = 0; i < 2 * TICKS_PER_DAY && m.as; i++) {
      rotas = m.as.rot.length;
      sim.step();
    }
    expect(m.as).toBeUndefined();
    expect(rotas).toBeGreaterThan(0);
    expect(vecinosOf(sim)!.ficha(c)!.r?.length ?? 0).toBeGreaterThan(r0);
    // La marcha sigue: vuelve con el resultado del choque.
    expect(m.e).toBe(2);
    expect(m.ch).toBeTruthy();
  });

  it("es determinista y guardar a mitad del asalto y seguir es igual a no guardar", () => {
    const correr = (corte: boolean): number => {
      let sim = game(14);
      const c = cercano(sim);
      enGuerraCon(sim, c);
      const m = marchar(sim, c);
      hastaLlegar(sim, m);
      expect(m.as).toBeTruthy();
      for (let i = 0; i < 300; i++) sim.step();
      if (corte) {
        sim = loadSim(saveSim(sim));
        registerSystems(sim);
        enGuerraCon(sim, c);
        expect(campanaOf(sim)!.marchas[0].as).toBeTruthy();
      }
      for (let i = 0; i < TICKS_PER_DAY; i++) sim.step();
      expect(campanaOf(sim)!.marchas[0]?.as).toBeUndefined();
      return stateHash(sim);
    };
    const a = correr(false);
    expect(correr(false)).toBe(a);
    expect(correr(true)).toBe(a);
  });

  it("mirarla no la cambia (el mapa, la vista y las escuadras que pide la pantalla)", () => {
    const correr = (mirar: boolean): number => {
      const sim = game(12);
      const c = cercano(sim);
      enGuerraCon(sim, c);
      const m = marchar(sim, c);
      hastaLlegar(sim, m);
      const ca = campanaOf(sim)!;
      let esc: EscenaAsalto | null = null;
      let vistos = 0;
      for (let i = 0; i < TICKS_PER_DAY; i++) {
        if (mirar && m.as) {
          ca.asaltoEn(c);
          ca.vistaAsalto(c);
          esc ??= new EscenaAsalto(sim, c);
          esc.paso();
          for (const z of [0, 1]) {
            esc.z = z;
            vistos += esc.foto().agentes.length;
          }
          esc.tocar(64, 64, 0);
          stateHash(sim);
        }
        sim.step();
      }
      if (mirar) expect(vistos, "la escena muestra a los que pelean").toBeGreaterThan(0);
      return stateHash(sim);
    };
    expect(correr(true)).toBe(correr(false));
  });

  it("en Calmo nadie muere; en Clásico la herida de muerte espera; después de rendirse no hay más golpes", () => {
    for (const dif of ["calmo", "clasico"] as const)
      for (const seed of [13, 14, 16]) {
        const sim = game(seed, dif);
        const c = cercano(sim);
        enGuerraCon(sim, c);
        const m = marchar(sim, c);
        hastaLlegar(sim, m);
        const a = m.as!;
        hastaTerminar(sim, m);
        const fin = sim.tick;
        if (dif === "calmo") {
          expect(m.muertos.length).toBe(0);
          expect(m.graves.length).toBe(0);
          expect(a.golpes.every((g) => g.grado !== "muerte")).toBe(true);
        } else for (const g of m.graves) expect(g[1] - g[2]).toBeGreaterThanOrEqual(24 * 50);
        // Ningún golpe después del final (los rendidos y los que se van no se tocan).
        expect(a.golpes.every((g) => (g.t ?? 0) <= fin)).toBe(true);
        expect(m.muertos.every((q) => !m.heridos.some((h) => h[0] === q[0]))).toBe(true);
      }
  });

  it("marchan hasta 24, nunca más de un tercio de los adultos", () => {
    expect(CAMPANA.marchanMax).toBe(24);
    for (const n of [30, 75, 110]) {
      const sim = game(11, "clasico", n);
      const c = cercano(sim);
      const ca = enGuerraCon(sim, c);
      const adultos = ca.aptos().adultos;
      const p = ca.plan("clan", c, "cobrar");
      if (!p.ok) continue;
      expect(p.gente!.length).toBeLessThanOrEqual(24);
      expect(p.gente!.length).toBeLessThanOrEqual(Math.floor(adultos / 3));
    }
  });
});

describe("la guerra de cada era también en su tierra (guerra parte 8)", () => {
  it("el asalto lleva la era de cada lado (la suya, la de su ciudad) y sus tiradores; guardar y seguir es igual", () => {
    const corre = (guardar: boolean) => {
      let sim = game(11);
      const c = cercano(sim);
      enGuerraCon(sim, c);
      amurallar(sim, c);
      vecinosOf(sim)!.ficha(c)!.e = 5;
      erasOf(sim)!.st.era = 4;
      const m = marchar(sim, c);
      hastaLlegar(sim, m);
      const b = m.as!.b;
      // Con el tope de Clásico: una era adelante de la nuestra como mucho.
      expect(b.er).toEqual([4, 5]);
      expect(b.ti!.some((t, u) => b.lado[u] === 1 && t === 2)).toBe(true);
      for (let i = 0; i < 300 && campanaOf(sim)!.marchas[0]?.as; i++) {
        if (guardar && i === 120) {
          sim = loadSim(saveSim(sim));
          registerSystems(sim, { dificultad: "clasico" });
        }
        sim.step();
      }
      return stateHash(sim);
    };
    expect(corre(true)).toBe(corre(false));
  }, 120_000);
});
