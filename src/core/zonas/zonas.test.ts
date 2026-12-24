/**
 * Zonas del jugador, tramo Z1 (src/core/zonas; docs/diseno.md, "Enfermería y zonas", pruebas 8 y 9): marcar, sumar,
 * recortar, mover, agrandar y quitar cada clase; un solo "Aquí no" (plano, obras y la tira); el plano y las obras solas
 * las respetan; los destinos mandan sobre lo deducido y se quitan solos si el cuarto se abre; No pasar se rodea salvo al
 * huir; el Huerto planta; sin zonas no hay bloque; guardar y seguir es igual a no guardar; determinismo y costo.
 */
import { describe, it, expect } from "vitest";
import { Sim, type Command } from "../sim";
import { Tile, Mark } from "../map";
import { registerSystems, systemsState, pathfinderOf } from "../systems";
import { planoOf } from "../systems/plano";
import { obrasOf } from "../systems/obras";
import { stoneAgeOf } from "../systems/stoneage";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { Mat } from "../materials";
import { TICKS_PER_DAY } from "../calendar";
import { HEARTH_COST } from "../systems/tuning";
import { CuartoFn } from "../../content/obras";
import { Zona } from "../../content/plano";
import { perfLimit } from "../testing/perf";
import { zonasOf, COSTO_NOPASAR, ordenZonaValida } from ".";
import { rellenarCuarto, zonaEn as zonaEnVista } from "../../client/zonas-vista";
import { ZONAS_BLOB, ZONAS_MAX, type OrdenZona, type Rect } from "./api";

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};

/**
 * Superficie abierta. En el nivel 1, granito con: una sala de 11 × 6 (18..28, 21..26: más de 64 casillas, galería abierta) con la hoguera en (23, 24); el
 * cuarto B de 4 × 4 (30..33, 22..25) con una puerta en (29, 24); el cuarto C de 4 × 4 (13..16, 22..25) con la puerta en
 * (17, 24); y un campo abierto (2..14, 30..44) para los caminos.
 */
function colonia(seed = 1, colonos = 6) {
  const w = 48;
  const sim0 = new Sim({ w, h: w, d: 3, seed, colonists: colonos });
  const m0 = sim0.map;
  for (let z = 0; z < m0.d; z++)
    for (let y = 0; y < m0.h; y++)
      for (let x = 0; x < m0.w; x++) {
        const i = m0.idx(x, y, z);
        const sala = x >= 18 && x <= 28 && y >= 21 && y <= 26;
        const b = x >= 30 && x <= 33 && y >= 22 && y <= 25;
        const c = x >= 13 && x <= 16 && y >= 22 && y <= 25;
        const puertas = (x === 29 || x === 17) && y === 24;
        const campo = x >= 2 && x <= 14 && y >= 30 && y <= 44;
        m0.tiles[i] = z === 0 || (z === 1 && (sala || b || c || puertas || campo)) ? Tile.Open : Tile.Rock;
        if (z > 0) m0.mats[i] = Mat.Granito;
      }
  for (let a = 0; a < sim0.agents.count; a++) sim0.agents.pos[a] = m0.idx(19 + (a % 6), 25, 1);
  const sim = loadSim(saveSim(sim0));
  registerSystems(sim, { events: { director: false, goals: false } });
  const s = stoneAgeOf(sim)!;
  for (let k = 0; k < s.fauna.cap; k++) s.fauna.remove(k);
  sim.stock.stone = HEARTH_COST + 40;
  s.fuel = 300;
  sim.apply({ type: "hearth", x: 23, y: 24, z: 1 });
  return { sim, m: sim.map, zs: zonasOf(sim)! };
}

const zona = (sim: Sim, o: OrdenZona) => sim.apply(o as Command);
const R = (x0: number, y0: number, x1: number, y1: number): Rect => ({ x0, y0, x1, y1 });

describe("zonas del jugador (Z1)", () => {
  it("sin zonas no hay bloque ni costo en los caminos; la API dice nada", () => {
    const { sim, m, zs } = colonia();
    run(sim, TICKS_PER_DAY);
    expect(sim.saveHooks.has(ZONAS_BLOB)).toBe(false);
    expect(pathfinderOf(sim)!.evitar).toBeNull();
    expect(zs.zonaEn(m.idx(20, 24, 1))).toBeNull();
    expect(zs.destinoDe(m.idx(31, 23, 1))).toBeNull();
    expect(zs.puntos("jergon", m.idx(20, 24, 1))).toBe(0);
    // Leer la vista no cambia nada.
    const h = stateHash(sim);
    zs.vista();
    expect(stateHash(sim)).toBe(h);
    expect(sim.saveHooks.has(ZONAS_BLOB)).toBe(false);
  });

  it("marcar, sumar, recortar, mover, agrandar, copiar abajo y quitar cada clase; no pisa otra clase; tope", () => {
    const { sim, m, zs } = colonia();
    for (const [k, x] of [["huerto", 2], ["noaqui", 5], ["nopasar", 8], ["adentro", 11]] as const) {
      zona(sim, { type: "zona", act: "poner", k, z: 1, rect: R(x, 31, x + 1, 32) });
      expect(zs.zonaEn(m.idx(x, 31, 1))).toBe(k);
      expect(zs.zonaEn(m.idx(x + 1, 32, 1))).toBe(k);
      expect(zs.zonaEn(m.idx(x + 2, 32, 1))).toBeNull();
    }
    expect(sim.saveHooks.has(ZONAS_BLOB)).toBe(true);
    const nz = zs.zonas.length;
    const noaqui = zs.zonas.find((z) => z.k === "noaqui")!;
    // Pisar otra clase: no.
    zona(sim, { type: "zona", act: "poner", k: "noaqui", z: 1, rect: R(8, 31, 8, 31) });
    expect(zs.zonaEn(m.idx(8, 31, 1))).toBe("nopasar");
    expect(sim.log[0]).toContain("zona tuya");
    // Sumar a la misma clase (empezando adentro): se agranda la misma zona.
    zona(sim, { type: "zona", act: "poner", k: "noaqui", z: 1, rect: R(6, 32, 6, 35) });
    expect(zs.zonas.length).toBe(nz);
    expect(noaqui.rects.length).toBe(2);
    expect(zs.zonaEn(m.idx(6, 35, 1))).toBe("noaqui");
    // Recortar parte al medio.
    zona(sim, { type: "zona", act: "recortar", id: noaqui.id, rect: R(6, 34, 6, 34) });
    expect(zs.zonaEn(m.idx(6, 34, 1))).toBeNull();
    expect(zs.zonaEn(m.idx(6, 35, 1))).toBe("noaqui");
    // Mover y agrandar.
    zona(sim, { type: "zona", act: "mover", id: noaqui.id, dx: 0, dy: 6 });
    expect(zs.zonaEn(m.idx(5, 31, 1))).toBeNull();
    expect(zs.zonaEn(m.idx(5, 37, 1))).toBe("noaqui");
    zona(sim, { type: "zona", act: "agrandar", id: noaqui.id, rect: 0, a: R(4, 37, 6, 39) });
    expect(zs.zonaEn(m.idx(4, 39, 1))).toBe("noaqui");
    // Mover encima de otra clase: no.
    const ad = zs.zonas.find((z) => z.k === "adentro")!;
    zona(sim, { type: "zona", act: "mover", id: ad.id, dx: -3, dy: 0 });
    expect(zs.zonaEn(m.idx(11, 31, 1))).toBe("adentro");
    // También abajo (Adentro y No pasar): el nivel 2 es roca, nada que copiar; en la superficie sí.
    zona(sim, { type: "zona", act: "abajo", id: ad.id });
    expect(zs.zonas.length).toBe(nz);
    zona(sim, { type: "zona", act: "poner", k: "adentro", z: 0, rect: R(20, 20, 22, 22) });
    const sup = zs.zonas.find((z) => z.z === 0)!;
    zona(sim, { type: "zona", act: "abajo", id: sup.id });
    const abajo = zs.zonas.find((z) => z.z === 1 && z.k === "adentro" && z.id !== ad.id)!;
    expect(abajo.rects).toEqual([R(20, 21, 22, 22)]); // solo lo caminable de la sala
    // Quitar.
    zona(sim, { type: "zona", act: "quitar", id: noaqui.id });
    expect(zs.zonaEn(m.idx(5, 37, 1))).toBeNull();
    // El tope: zonas de 1 × 1 en el campo hasta ZONAS_MAX.
    for (let k = 0; zs.zonas.length + zs.destinos.length < ZONAS_MAX; k++) zona(sim, { type: "zona", act: "poner", k: "adentro", z: 0, rect: R(k % 40, 40 + Math.floor(k / 40) * 2, k % 40, 40 + Math.floor(k / 40) * 2) });
    zona(sim, { type: "zona", act: "poner", k: "nopasar", z: 0, rect: R(1, 1, 1, 1) });
    expect(zs.zonaEn(m.idx(1, 1, 0))).toBeNull();
    expect(sim.log[0]).toContain("muchas zonas");
  });

  it("un solo Aquí no: el ⊘ del plano y el No aquí de una obra escriben la zona del jugador; Permitir la quita", () => {
    const { sim, m, zs } = colonia();
    run(sim, TICKS_PER_DAY);
    const pl = planoOf(sim)!;
    const ob = obrasOf(sim)!;
    // ⊘ Aquí no sobre una parcela vecina del núcleo: la parcela entera pasa a la zona Aquí no.
    const i = m.idx(23 + 5, 24, 1);
    sim.apply({ type: "plano", act: "noaqui", pos: i });
    expect(zs.zonaEn(i)).toBe("noaqui");
    expect(zs.zonaEn(m.idx(23 + 3, 22, 1))).toBe("noaqui");
    expect(pl.vetos.size).toBe(0);
    expect(pl.tile(i)?.veto).toBe(true);
    expect(pl.zonaEn(i)).toBeUndefined();
    expect(ob.zonaProhibida(i)).not.toBeNull(); // la obra lo lee igual
    sim.apply({ type: "plano", act: "permitir", pos: i });
    expect(zs.zonaEn(i)).toBeNull();
    // No aquí de una obra (el cuadrado alrededor de la casilla), y Permitir.
    const j = m.idx(20, 25, 1);
    sim.apply({ type: "obra", pos: j, act: "noaqui" });
    expect(zs.zonaEn(j)).toBe("noaqui");
    expect(ob.prohibidas.size).toBe(0);
    expect(pl.tile(j)?.veto ?? true).toBe(true);
    sim.apply({ type: "obra", pos: j, act: "permitir" });
    expect(zs.zonaEn(j)).toBeNull();
    expect(zs.zonas.length).toBe(0);
  });

  it("el plano no pone zonas en Aquí no ni No pasar, el Huerto del jugador es huerto, y las obras y objetos no se ponen ahí", () => {
    const { sim, m, zs } = colonia(3);
    sim.stock.stone = 400;
    zona(sim, { type: "zona", act: "poner", k: "noaqui", z: 1, rect: R(18, 22, 21, 26) });
    zona(sim, { type: "zona", act: "poner", k: "nopasar", z: 1, rect: R(30, 22, 33, 25) });
    zona(sim, { type: "zona", act: "poner", k: "huerto", z: 0, rect: R(30, 10, 32, 12) });
    expect(m.tiles[m.idx(31, 11, 0)]).toBe(Tile.Farm); // el Huerto plantó sus bancales
    run(sim, 6 * TICKS_PER_DAY);
    const pl = planoOf(sim)!;
    const ob = obrasOf(sim)!;
    expect(pl.zonas.length).toBeGreaterThan(1);
    for (const zo of zs.zonas)
      for (const r of zo.rects)
        for (let y = r.y0; y <= r.y1; y++)
          for (let x = r.x0; x <= r.x1; x++) {
            const i = m.idx(x, y, zo.z);
            if (zo.k === "noaqui" || zo.k === "nopasar") {
              const p = pl.zonaEn(i);
              expect(p === undefined || (p.px === 0 && p.py === 0), `plano en ${zo.k} (${x}, ${y})`).toBe(true);
              expect(ob.obraAt(i), `obra en ${zo.k} (${x}, ${y})`).toBeUndefined();
            }
          }
    for (const o of ob.obras) for (const c of [o.pos, ...o.camas, ...o.celdas]) expect(zs.veda(c)).toBe(false);
    // El gancho de puntos: lo vedado resta mucho; el Huerto suma al huerto.
    const st = systemsState(sim)!;
    expect(st.planoHook!("jergon", m.idx(19, 24, 1))).toBeLessThan(-100);
    expect(zs.puntos("huerto", m.idx(31, 11, 0))).toBeGreaterThan(0);
  });

  it("Zona.Curar: el plano la pone solo cuando la enfermería la pide, pegada al núcleo y fuera de lo vedado", () => {
    const { sim } = colonia();
    run(sim, TICKS_PER_DAY);
    const pl = planoOf(sim)!;
    expect(pl.cuenta(Zona.Curar)).toBe(0);
    pl.pideCurar = () => true;
    pl.generar();
    expect(pl.cuenta(Zona.Curar)).toBe(1);
    const c = pl.zonas.find((z) => z.t === Zona.Curar)!;
    expect(Math.max(Math.abs(c.px), Math.abs(c.py))).toBeLessThanOrEqual(2);
    expect(pl.valor("cama_cura", pl.nucleo + 0) <= 40).toBe(true);
  });

  it("el destino manda sobre lo deducido, dice lo que falta, frena lo ajeno y se quita solo si el cuarto se abre", () => {
    const { sim, m, zs } = colonia();
    run(sim, 2);
    const ob = obrasOf(sim)!;
    const b = m.idx(31, 23, 1);
    expect(ob.geoCuarto(b).cerrado).toBe(true);
    // Un destino en una galería abierta: no, con su línea.
    zona(sim, { type: "zona", act: "destino", llave: m.idx(23, 22, 1), d: "curar" });
    expect(zs.destinos.length).toBe(0);
    expect(sim.log[0]).toContain("galería abierta");
    zona(sim, { type: "zona", act: "destino", llave: b, d: "curar" });
    expect(zs.destinoDe(m.idx(33, 25, 1))).toBe("curar");
    expect(ob.funcion(b)).toBe(CuartoFn.Curar);
    expect(ob.funcionDeducida(b)).not.toBe(CuartoFn.Curar);
    expect(ob.cuarto(b)?.nombre).toBe("Cuarto de curar");
    const v = zs.vista().zonas.find((z) => z.cuarto)!;
    expect(v.k).toBe("curar");
    expect(v.falta).toContain("camas");
    expect(v.falta).toContain("agua cerca");
    expect(v.rects.reduce((n, r) => n + (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1), 0)).toBe(16);
    expect(v.poste).toBe(m.idx(29, 24, 1)); // la puerta
    // Cambiar a dormir: las camas suman ahí; a guardar: restan.
    zona(sim, { type: "zona", act: "destino", llave: m.idx(32, 24, 1), d: "dormir" });
    expect(zs.destinos.length).toBe(1);
    const st = systemsState(sim)!;
    const base = zs.puntos("jergon", m.idx(32, 24, 1));
    expect(base).toBeGreaterThan(0);
    zona(sim, { type: "zona", act: "destino", llave: b, d: "guardar" });
    expect(zs.puntos("jergon", b)).toBeLessThan(0);
    expect(zs.puntos("estantes", b)).toBeGreaterThan(0);
    expect(ob.funcion(b)).toBe(CuartoFn.Despensa);
    void st;
    // El cuarto se abre (se cava la pared hacia la sala): el destino se quita solo y lo dice.
    for (let y = 22; y <= 25; y++) m.setTile(m.idx(29, y, 1), Tile.Open);
    run(sim, 1);
    expect(zs.destinos.length).toBe(0);
    expect(sim.log.some((l) => l.includes("ya no está cerrado"))).toBe(true);
    expect(ob.funcion(b)).toBe(ob.funcionDeducida(b));
    // Quitar un destino con d null.
    zona(sim, { type: "zona", act: "destino", llave: m.idx(14, 23, 1), d: "aislar" });
    expect(ob.funcion(m.idx(14, 23, 1))).toBe(CuartoFn.Aislar);
    zona(sim, { type: "zona", act: "destino", llave: m.idx(15, 24, 1), d: null });
    expect(zs.destinos.length).toBe(0);
  });

  it("de punta a punta con la pantalla (Z2): tocar un cuarto da su destino, un rectángulo da su zona, y la vista lo muestra", () => {
    const { sim, m, zs } = colonia();
    run(sim, 2);
    const ob = obrasOf(sim)!;
    const nivel = (z: number) => m.tiles.slice(z * m.w * m.h, (z + 1) * m.w * m.h);
    // El relleno de un toque de la pantalla y la geometría del núcleo dicen lo mismo.
    for (const [x, y] of [[31, 23], [14, 24], [23, 22], [5, 35]] as const) {
      const cu = rellenarCuarto(nivel(1), m.w, m.h, x, y, 1);
      const g = ob.geoCuarto(m.idx(x, y, 1));
      expect(cu.cerrado, `(${x}, ${y})`).toBe(g.cerrado);
      if (cu.cerrado) expect(cu.tiles.slice().sort((a, b) => a - b)).toEqual(Array.from(g.tiles, (i) => i % (m.w * m.h)).sort((a, b) => a - b));
    }
    // Las órdenes como las arma la pantalla, por la misma puerta que el worker.
    const mandar = (o: OrdenZona) => {
      expect(ordenZonaValida(o as never, m)).toBe(true);
      zona(sim, o);
    };
    mandar({ type: "zona", act: "destino", llave: (1 * m.h + 23) * m.w + 31, d: "curar" });
    mandar({ type: "zona", act: "poner", k: "nopasar", z: 1, rect: R(6, 33, 9, 34) });
    expect(ordenZonaValida({ type: "zona", act: "poner", k: "nada", z: 1, rect: R(0, 0, 1, 1) } as never, m)).toBe(false);
    const v = zs.vista();
    const c = zonaEnVista(v, 32, 24, 1)!;
    expect(c.cuarto).toBe(true);
    expect(c.k).toBe("curar");
    expect(c.poste).toBe(m.idx(29, 24, 1));
    expect(zonaEnVista(v, 7, 33, 1)!.k).toBe("nopasar");
    expect(zonaEnVista(v, 7, 33, 1)!.poste).toBeGreaterThanOrEqual(0);
    // Quitar desde la tarjeta (por id para las zonas, destino null para los cuartos).
    mandar({ type: "zona", act: "quitar", id: zonaEnVista(v, 7, 33, 1)!.id });
    mandar({ type: "zona", act: "destino", llave: m.idx(32, 24, 1), d: null });
    expect(zs.vista().zonas.length).toBe(0);
    mandar({ type: "zona", act: "destino", llave: m.idx(14, 23, 1), d: "trabajar" });
    mandar({ type: "zona", act: "quitar", id: zonaEnVista(zs.vista(), 14, 23, 1)!.id }); // la tarjeta del cuarto
    expect(zs.destinos.length).toBe(0);
  });

  it("No pasar se rodea (el camino da la vuelta, la búsqueda no entra), salvo al huir", () => {
    const { sim, m } = colonia();
    const pf = pathfinderOf(sim)!;
    const a = m.idx(4, 36, 1),
      b = m.idx(12, 36, 1);
    expect(pf.path(a, b)!.length).toBe(8);
    zona(sim, { type: "zona", act: "poner", k: "nopasar", z: 1, rect: R(8, 30, 8, 41) });
    expect(pf.evitar).not.toBeNull();
    const p = pf.path(a, b)!;
    expect(p.length).toBeGreaterThan(8);
    expect(Array.from(p).every((i) => !(m.xOf(i) === 8 && m.yOf(i) <= 41))).toBe(true);
    // Huir no mira la zona.
    expect(pf.sinEvitar(() => pf.path(a, b))!.length).toBe(8);
    // La búsqueda de lo más cercano no entra desde afuera.
    const q = pf.nearest(a, (i) => m.xOf(i) === 8 && m.yOf(i) === 36 && m.zOf(i) === 1, 4000);
    expect(q).toBeNull();
    // Quitarla devuelve el camino corto y el buscador sin costo.
    zona(sim, { type: "zona", act: "quitar", id: zonasOf(sim)!.zonas[0].id });
    expect(pf.evitar).toBeNull();
    expect(pf.path(a, b)!.length).toBe(8);
    expect(COSTO_NOPASAR).toBeGreaterThan(1);
  });

  it("Adentro: el refugio es la casilla de Adentro más cercana", () => {
    const { sim, m, zs } = colonia();
    const from = m.idx(4, 36, 1);
    expect(zs.refugio(from)).toBeNull();
    zona(sim, { type: "zona", act: "poner", k: "adentro", z: 1, rect: R(10, 40, 12, 42) });
    const p = zs.refugio(from)!;
    expect(p.length).toBeGreaterThan(0);
    expect(zs.zonaEn(p[p.length - 1])).toBe("adentro");
  });

  it("guardar a mitad y seguir es igual a no guardar (zonas, destinos y caminos con No pasar)", () => {
    const prep = () => {
      const a = colonia(5);
      run(a.sim, TICKS_PER_DAY / 2);
      zona(a.sim, { type: "zona", act: "poner", k: "nopasar", z: 1, rect: R(24, 22, 24, 25) });
      zona(a.sim, { type: "zona", act: "poner", k: "noaqui", z: 1, rect: R(18, 26, 21, 26) });
      zona(a.sim, { type: "zona", act: "poner", k: "adentro", z: 1, rect: R(26, 22, 28, 23) });
      zona(a.sim, { type: "zona", act: "destino", llave: a.m.idx(31, 23, 1), d: "dormir" });
      zona(a.sim, { type: "zona", act: "destino", llave: a.m.idx(14, 23, 1), d: "trabajar" });
      return a;
    };
    const a = prep();
    run(a.sim, TICKS_PER_DAY);
    const b = loadSim(saveSim(a.sim));
    registerSystems(b, { events: { director: false, goals: false } });
    expect(stateHash(b)).toBe(stateHash(a.sim));
    expect(zonasOf(b)!.destinoDe(b.map.idx(32, 24, 1))).toBe("dormir");
    expect(pathfinderOf(b)!.evitar).not.toBeNull();
    run(a.sim, 2 * TICKS_PER_DAY);
    run(b, 2 * TICKS_PER_DAY);
    expect(new Uint8Array(zonasOf(b)!.serialize())).toEqual(new Uint8Array(a.zs.serialize()));
    expect(stateHash(b)).toBe(stateHash(a.sim));
    // Determinismo: la misma partida con las mismas órdenes da lo mismo.
    const c = prep();
    run(c.sim, 3 * TICKS_PER_DAY);
    expect(stateHash(c.sim)).toBe(stateHash(a.sim));
  });

  it("costo (cimiento 7): con 500 enanos y 64 zonas, el tick cabe; zonaEn y destinoDe son O(1)", () => {
    // Dos partidas iguales con 500 enanos cavando; la segunda con 60 zonas y 2 destinos. Sus ticks se miden alternados
    // (la máquina cargada pesa igual en las dos).
    const armar = () => {
      const c = colonia(1, 6);
      for (let k = 0; k < 494; k++) c.sim.spawn(c.m.idx(19 + (k % 10), 21 + (Math.floor(k / 10) % 6), 1));
      run(c.sim, 2);
      c.sim.apply({ type: "designate", x0: 18, y0: 8, x1: 28, y1: 19, z: 1, mark: Mark.Dig });
      run(c.sim, 100);
      return c;
    };
    const a = armar();
    const { sim, m, zs } = armar();
    const t0 = performance.now();
    for (let k = 0; k < 56; k++) {
      const x = (k % 14) * 3,
        y = 2 + Math.floor(k / 14) * 3;
      zona(sim, { type: "zona", act: "poner", k: (["huerto", "noaqui", "nopasar", "adentro"] as const)[k % 4], z: 0, rect: R(x, y, x + 1, y + 1) });
    }
    zona(sim, { type: "zona", act: "poner", k: "nopasar", z: 1, rect: R(24, 21, 24, 23) });
    zona(sim, { type: "zona", act: "poner", k: "adentro", z: 1, rect: R(26, 25, 28, 26) });
    zona(sim, { type: "zona", act: "poner", k: "noaqui", z: 1, rect: R(18, 25, 19, 26) });
    zona(sim, { type: "zona", act: "poner", k: "nopasar", z: 1, rect: R(2, 30, 14, 44) });
    zona(sim, { type: "zona", act: "destino", llave: m.idx(31, 23, 1), d: "dormir" });
    zona(sim, { type: "zona", act: "destino", llave: m.idx(14, 23, 1), d: "curar" });
    const orden = (performance.now() - t0) / 62;
    expect(zs.zonas.length + zs.destinos.length).toBeGreaterThanOrEqual(60);
    const sin: number[] = [],
      con: number[] = [];
    for (let k = 0; k < 400; k++) {
      let t = performance.now();
      a.sim.step();
      sin.push(performance.now() - t);
      t = performance.now();
      sim.step();
      con.push(performance.now() - t);
    }
    const media = (v: number[]) => v.reduce((x, y) => x + y, 0) / v.length;
    const p99 = (v: number[]) => v.slice().sort((x, y) => x - y)[Math.floor(v.length * 0.99)];
    console.log(
      `zonas: 500 N0 cavando, tick medio ${media(sin).toFixed(3)} ms sin zonas y ${media(con).toFixed(3)} ms con ${zs.zonas.length} zonas y ${zs.destinos.length} destinos; p99 ${p99(sin).toFixed(2)} / ${p99(con).toFixed(2)} ms; peor ${Math.max(...sin).toFixed(2)} / ${Math.max(...con).toFixed(2)} ms; orden ${orden.toFixed(3)} ms`,
    );
    // El tick con zonas cuesta como el de sin zonas (más un margen chico), y la orden es barata.
    expect(media(con)).toBeLessThan(media(sin) * 1.25 + perfLimit(0.1));
    expect(orden).toBeLessThan(perfLimit(4));
    // Las consultas: O(1).
    let s = 0;
    const t1 = performance.now();
    for (let k = 0; k < 200_000; k++) {
      const i = m.idx(k % 48, (k >> 6) % 48, k & 1);
      if (zs.zonaEn(i) !== null) s++;
      if (zs.destinoDe(i) !== null) s++;
    }
    const us = ((performance.now() - t1) / 200_000) * 1000;
    console.log(`zonas: zonaEn + destinoDe ${us.toFixed(3)} µs por consulta (${s})`);
    expect(us).toBeLessThan(perfLimit(1));
  }, 120_000);
});
