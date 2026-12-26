/**
 * Salas equipadas, parte 5: "Del Bronce en adelante" (2026-12-26, docs/decisiones.md). Los escalones que faltaban,
 * cada uno atado a un saber de verdad: la madera torneada (mesa, bancos, cama), el arcón con herrajes (la forja), la
 * lámpara de bronce y la blanca (Rayo), el tajo con piezas de bronce y de hierro, la vasija vidriada y la de vidrio (el
 * soplado). El metal solo el que sobra (lo de las herramientas va primero); guardar y seguir es igual a no guardar.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { registerSystems } from "./systems";
import { cavaOf } from "./systems/cava";
import { salasOf, nSala } from "./systems/salas";
import { obrasOf } from "./systems/obras";
import { autonomiaOf } from "./systems/autonomia";
import { vistaOf } from "./systems/vista";
import { quehaceresOf } from "./systems/quehaceres";
import { stoneAgeOf } from "./systems/stoneage";
import { metalOf } from "./metal";
import { gremiosOf } from "./gremios/index";
import { reservaHierro } from "./gremios/horno-alto";
import { saberOf } from "./saber";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { TICKS_PER_DAY } from "./calendar";
import { generateWorld, suggestSites, siteAt } from "./world";
import { SalaTipo } from "../content/cava";
import { Autonomia, Tramo } from "../content/obras";
import {
  ESCALONES, Forma, FORMA_ASIENTO, FORMA_CAMA, FORMA_LAMPARA, FORMA_TAJO, FORMA_ANAQUEL, MAT_ARCILLA, MAT_BRONCE, MAT_BRONCE_GRIS,
  MAT_COBRE, MAT_HIERRO, MAT_MADERA, MAT_PIEDRA, escalonDe, mejorEscalon,
} from "../content/formas";
import { CLASES_QUE_SE_HACEN, COSTO_ESCALON, CONSERVA_ANAQUELES, CONSERVA_VIDRIO, EQUIPO, EXTRA_SALA, LENA_PIEZA } from "../content/salas";
import { LINGOTES_QUIERE } from "../content/metal";
import { DESCUBRIMIENTOS, SABER_FUTURO } from "../content/saber";

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};

function partida(): Sim {
  const w = generateWorld(5);
  const sg = suggestSites(w)[0];
  const sim = new Sim({ w: 128, h: 128, d: 10, colonists: 7, seed: 5, site: siteAt(w, sg.x, sg.y) });
  registerSystems(sim, {});
  return sim;
}

/** La colonia sabe de verdad estos descubrimientos (todos sus vivos), como si los hubiera descubierto: se guarda. */
function saben(sim: Sim, ids: string[]): void {
  const sb = saberOf(sim)!;
  for (const id of ids) {
    const d = DESCUBRIMIENTOS.findIndex((x) => x.id === id);
    expect(d, id).toBeGreaterThanOrEqual(0);
    for (let a = 0; a < sim.agents.count; a++) sb.darSaber(sim.agents.nameId[a], d);
  }
}

describe("salas equipadas, parte 5: del Bronce en adelante (2026-12-26)", () => {
  it("datos: los escalones nuevos, su saber (de verdad o todavía futuro), su costo y el número de la vista", () => {
    // Lo de antes no cambia.
    expect(escalonDe(Forma.Mesa, MAT_MADERA)).toBe(1);
    expect(escalonDe(FORMA_LAMPARA, MAT_ARCILLA)).toBe(1);
    expect(escalonDe(FORMA_CAMA, MAT_MADERA)).toBe(1);
    expect(escalonDe(FORMA_TAJO, MAT_PIEDRA)).toBe(0);
    // El material que marca su escalón.
    expect(escalonDe(FORMA_LAMPARA, MAT_BRONCE)).toBe(2);
    expect(escalonDe(FORMA_LAMPARA, MAT_BRONCE_GRIS)).toBe(2);
    expect(escalonDe(FORMA_LAMPARA, MAT_COBRE)).toBe(3);
    expect(escalonDe(FORMA_TAJO, MAT_BRONCE)).toBe(1);
    expect(escalonDe(FORMA_TAJO, MAT_HIERRO)).toBe(2);
    expect(mejorEscalon(Forma.Arcon, (k) => k === "forja")).toBe(2);
    expect(mejorEscalon(Forma.Vasija, (k) => k === "soplado")).toBe(2);
    expect(CLASES_QUE_SE_HACEN).toContain("metal");
    // Cada saber de los escalones nuevos es una clave que algún descubrimiento jugable abre, salvo la madera torneada
    // ("Arco que gira") y el vidriado ("Barro que no bebe"), que siguen en SABER_FUTURO: no se inventa ninguno.
    const abre = new Set(DESCUBRIMIENTOS.flatMap((d) => d.unlocks));
    const futuro = new Set(SABER_FUTURO.flatMap((d) => d.unlocks));
    const nuevos = [Forma.Mesa, Forma.Arcon, FORMA_ASIENTO, FORMA_LAMPARA, FORMA_TAJO, Forma.Vasija, FORMA_CAMA].flatMap((f) => ESCALONES[f]!.slice(1).map((e) => e.saber));
    for (const k of nuevos) expect(abre.has(k) || futuro.has(k), k).toBe(true);
    expect(abre.has("madera_torneada")).toBe(false);
    expect(futuro.has("madera_torneada")).toBe(true);
    expect(abre.has("vidriado")).toBe(false);
    for (const k of ["bronce", "forja", "soplado", "lampara"]) expect(abre.has(k), k).toBe(true);
    // El costo: poca leña (como mucho cuatro), un lingote como mucho, y la madera torneada un poco más que la lisa.
    for (const [f, es] of Object.entries(COSTO_ESCALON))
      for (const c of Object.values(es)) {
        expect((c.lena ?? 0) <= 4 && (c.bronce ?? 0) <= 1 && (c.hierro ?? 0) <= 1, `forma ${f}`).toBe(true);
      }
    expect(COSTO_ESCALON[Forma.Mesa]![2].lena!).toBeGreaterThan(LENA_PIEZA[Forma.Mesa]!);
    // La vasija no es del equipo (no cambia pelado, sencillo ni cuidado): entra solo cuando saben hacerla mejor.
    expect(EQUIPO[SalaTipo.Despensa]!.map((d) => d.f)).toEqual([FORMA_ANAQUEL]);
    expect(EXTRA_SALA[SalaTipo.Despensa]![0].desde).toBe(1);
    // El número de la vista: lo de antes igual; lo que el material no dice, 4096 por escalón.
    expect(nSala(Forma.Mesa, MAT_MADERA, 1, 2)).toBe(7 * 256 + 11 * 8 + 2);
    expect(nSala(Forma.Mesa, MAT_MADERA, 2, 2)).toBe(4096 + 7 * 256 + 11 * 8 + 2);
    expect(nSala(FORMA_LAMPARA, MAT_BRONCE, 2, 3)).toBe(10 * 256 + 26 * 8 + 3);
    expect(nSala(Forma.Vasija, MAT_ARCILLA, 2, 3) >> 12).toBe(2);
    expect(nSala(Forma.Vasija, MAT_ARCILLA, 2, 3)).toBeLessThan(32768);
  });

  it("el metal solo el que sobra: con el almacén de la fundición lleno se toma uno; con menos, ninguno (lo de las herramientas va primero)", () => {
    const sim = partida();
    run(sim, 2);
    const sa = salasOf(sim)!;
    const mo = metalOf(sim)!;
    const g = gremiosOf(sim)!;
    mo.lingotes.bronce = LINGOTES_QUIERE - 1;
    expect(sa.bronceSobra()).toBeLessThanOrEqual(0);
    mo.lingotes.bronce = LINGOTES_QUIERE;
    expect(sa.bronceSobra()).toBe(1);
    // El cobre solo no es bronce.
    mo.lingotes.bronce = 0;
    mo.lingotes.cobre = LINGOTES_QUIERE + 2;
    expect(sa.bronceSobra()).toBe(0);
    const r = reservaHierro(g);
    g.hierro = r - 1;
    expect(sa.hierroSobra()).toBeLessThanOrEqual(0);
    g.hierro = r;
    expect(sa.hierroSobra()).toBe(1);
  }, 120_000);

  it("«Hacen mucho» sabiendo el bronce, la forja y el soplado: lámpara de bronce, arcón con herrajes, tajo de metal, vasija de vidrio y madera torneada; guardar y seguir", () => {
    const sim = partida();
    run(sim, 12 * TICKS_PER_DAY);
    sim.apply({ type: "autonomia", nivel: Autonomia.Mucho });
    const cv = cavaOf(sim)!;
    const sa = salasOf(sim)!;
    const ob = obrasOf(sim)!;
    const vi = vistaOf(sim)!;
    const sa0 = stoneAgeOf(sim)!;
    const sinFreno = (s: Sim) => (salasOf(s)!.frenada = () => false);
    sinFreno(sim);
    const au = autonomiaOf(sim)!;
    au.comer = () => ({ vivos: 7, dias: 30, rinde: 9, falta: false, plantar: false, faltan: 0 });
    au.sinCama = () => 0;
    // Primero en piedra: el comedor, un dormitorio, el taller y la despensa completos.
    const completo = (t: number) => cv.hechas(t).some((x) => sa.confort(x, false).tiene >= sa.confort(x, false).total);
    const listas = () => [SalaTipo.Comedor, SalaTipo.Dormir, SalaTipo.Taller, SalaTipo.Despensa].every(completo);
    for (let k = 0; k < 60 * 24 && !listas(); k++) {
      sim.stock.stone = Math.max(sim.stock.stone, 40);
      run(sim, 50);
    }
    expect(listas()).toBe(true);
    // Saben el bronce, la forja y el soplado del vidrio (de verdad). La madera torneada todavía no se aprende (sigue en
    // SABER_FUTURO): la prueba le dice al módulo que la saben, para ver que el escalón funciona cuando llegue.
    saben(sim, ["bronce", "hierro", "forja", "soplado"]);
    const sabe0 = (sa as unknown as { sabe(k: string): boolean }).sabe.bind(sa);
    const sabe = (k: string) => k === "madera_torneada" || k === "muebles_madera" || sabe0(k);
    (sa as unknown as { sabe(k: string): boolean }).sabe = sabe;
    // Lo de piedra ya no está al día.
    const com = cv.hechas(SalaTipo.Comedor).find((x) => sa.confort(x, false).tiene >= sa.confort(x, false).total)!;
    expect(sa.confort(com, false).alDia).toBe(false);
    const desp = cv.hechas(SalaTipo.Despensa).find((x) => sa.confort(x, false).tiene >= sa.confort(x, false).total)!;
    expect(sa.tarjeta(desp)!.falta.join(" ")).toMatch(/vasija de vidrio/);
    const mo = metalOf(sim)!;
    const g = gremiosOf(sim)!;
    const hay = {
      bronce: () => sa.piezas.find((p) => p.f === FORMA_LAMPARA && escalonDe(p.f, p.mat) === 2),
      herrajes: () => sa.piezas.find((p) => p.f === Forma.Arcon && p.esc === 2),
      tajo: () => sa.piezas.find((p) => p.f === FORMA_TAJO && p.esc >= 1),
      vasija: () => sa.piezas.find((p) => p.f === Forma.Vasija && p.esc === 2),
      mesa: () => sa.piezas.find((p) => p.f === Forma.Mesa && p.esc === 2),
      cama: () => sa.piezas.find((p) => p.f === FORMA_CAMA && p.esc === 2),
    };
    const todo = () => Object.values(hay).every((f) => !!f());
    // Con piedra, leña y metal de sobra (el almacén lleno, día a día) y sin esperar a la estación siguiente.
    let lingotesAntes = 0,
      tomados = 0;
    for (let d = 0; d < 90 && !todo(); d++) {
      sa.cam.clear();
      for (let k = 0; k < 24; k++) {
        sim.stock.stone = Math.max(sim.stock.stone, 40 + Math.max(0, -sa.sobra()));
        sa0.fuel = Math.max(sa0.fuel, 40);
        if (mo.lingotesTotal() < LINGOTES_QUIERE) mo.lingotes.bronce += LINGOTES_QUIERE - mo.lingotesTotal();
        g.hierro = Math.max(g.hierro, reservaHierro(g));
        lingotesAntes = mo.lingotes.bronce + mo.lingotes.bronce_gris;
        run(sim, 50);
        if (mo.lingotes.bronce + mo.lingotes.bronce_gris < lingotesAntes) tomados++;
      }
    }
    for (const [k, f] of Object.entries(hay)) expect(f(), k).toBeTruthy();
    expect(tomados).toBeGreaterThan(0);
    // Se ven: la lámpara de bronce con su tinte (10), la vasija de vidrio y la mesa torneada con sus escalones de más.
    expect((vi.objetoEn(hay.bronce()!.pos)!.n >> 8) & 15).toBe(10);
    expect(vi.objetoEn(hay.vasija()!.pos)!.n >> 12).toBe(2);
    expect(vi.objetoEn(hay.mesa()!.pos)!.n >> 12).toBe(1);
    expect(vi.objetoEn(hay.herrajes()!.pos)!.n >> 12).toBe(1);
    // La cama torneada se dibuja con +32 (además del +16 de la cama).
    const cm = hay.cama()!;
    const lv = ob.nivel(sim.map.zOf(cm.pos)).obras;
    let marca = 0;
    for (let k = 0; k + 3 < lv.length; k += 4) if (lv[k] === sim.map.xOf(cm.pos) && lv[k + 1] === sim.map.yOf(cm.pos)) marca = lv[k + 2];
    expect(marca & 48).toBe(48);
    // Las tarjetas lo nombran.
    const tl = (p: { pos: number }) => sa.tarjeta(cv.hechaEn(p.pos)!)!.tiene.join(" ");
    expect(tl(hay.bronce()!)).toMatch(/de bronce/);
    expect(tl(hay.herrajes()!)).toMatch(/con herrajes de hierro/);
    expect(tl(hay.vasija()!)).toMatch(/vasija de vidrio/);
    expect(tl(hay.mesa()!)).toMatch(/madera torneada/);
    expect(tl(hay.tajo()!)).toMatch(/con piezas de (bronce|hierro)/);
    // La despensa cuidada con su vasija de vidrio conserva un poco más.
    // Sin polvo (a mano, como las otras pruebas; con su causa, para que guardar y seguir siga igual).
    const qh = quehaceresOf(sim) as unknown as { polvo: Map<number, number>; causa: Map<number, number> } | undefined;
    qh?.polvo.clear();
    qh?.causa.clear();
    const dv = cv.hechaEn(hay.vasija()!.pos)!;
    if (sa.confort(dv, false).tramo >= Tramo.Cuidado) expect(sa.conservaSala()).toBe(CONSERVA_ANAQUELES + CONSERVA_VIDRIO);
    // La lámpara blanca no tiene sebo: no está entre las que pueden prender algo.
    const lamp = hay.bronce()!;
    const n0 = sa.lamparas().length;
    const mat0 = lamp.mat;
    lamp.mat = MAT_COBRE;
    expect(sa.lamparas().length).toBe(n0 - 1);
    lamp.mat = mat0;
    // Guardar y seguir es igual a no guardar (con los escalones nuevos puestos y en marcha).
    const b = loadSim(saveSim(sim));
    registerSystems(b, {});
    sinFreno(b);
    const sb = salasOf(b)!;
    (sb as unknown as { sabe(k: string): boolean }).sabe = (k: string) => k === "madera_torneada" || k === "muebles_madera" || (b.saber?.unlocked(k) ?? false);
    const ab = autonomiaOf(b)!;
    ab.comer = au.comer;
    ab.sinCama = au.sinCama;
    expect(stateHash(b)).toBe(stateHash(sim));
    run(sim, 3 * TICKS_PER_DAY);
    run(b, 3 * TICKS_PER_DAY);
    expect(stateHash(b)).toBe(stateHash(sim));
  }, 600_000);

  it("un bloque de la parte 4 (FORMAT 5) carga igual, y el escalón guardado se conserva", () => {
    const sim = partida();
    const sa = salasOf(sim)!;
    const v5 = {
      v: 5,
      n: 4,
      h: 1,
      pz: [
        [1, 7, Forma.Mesa, MAT_MADERA, 2, 1, 0, 10, 123, -1, 0, -1, 0],
        [2, 7, FORMA_LAMPARA, MAT_ARCILLA, 2, 1, 0, 10, 124, -1, 0, -1, 0],
      ],
    };
    sa.restore(new TextEncoder().encode(JSON.stringify(v5)).buffer as ArrayBuffer);
    expect(sa.piezas.map((p) => p.esc)).toEqual([1, 1]);
    // Y uno de la parte 5 con la mesa torneada guarda su escalón.
    const v6 = { ...v5, v: 6, pz: [[1, 7, Forma.Mesa, MAT_MADERA, 2, 2, 0, 10, 123, -1, 0, -1, 0]] };
    sa.restore(new TextEncoder().encode(JSON.stringify(v6)).buffer as ArrayBuffer);
    expect(sa.piezas[0].esc).toBe(2);
    expect(() => sa.restore(new TextEncoder().encode(JSON.stringify({ ...v5, v: 7 })).buffer as ArrayBuffer)).toThrow();
  });
});
