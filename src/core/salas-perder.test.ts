/**
 * Salas equipadas, parte 4: perder y recordar (decisión "Salas equipadas, parte 4", 2026-12-26). Lo que puede dañarse
 * por modo (decisión 4: Calmo nada; Clásico el fuego y el agua se llevan la madera; Desquiciado además la lámpara que
 * prende, el agua que apaga, el robo de la mejor pieza y el arcón roto en una pelea), perder quita ánimo con su causa,
 * el arcón del muerto pasa a su familia, lo que tiene historia no se desarma, la crónica (primera mesa, primera sala
 * digna, la pérdida de una pieza con nombre), lo digno que envejece hasta cuidado y nunca más abajo (decisión 5), y
 * guardar y seguir.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { Tile } from "./map";
import { registerSystems } from "./systems";
import { cavaOf } from "./systems/cava";
import { salasOf, H_PRIMERA, H_HEREDADA, H_MEMORIA, type Pieza } from "./systems/salas";
import { vistaOf } from "./systems/vista";
import { quehaceresOf } from "./systems/quehaceres";
import { caosOf } from "./caos";
import { People, MAX_THOUGHTS } from "./people/people";
import { THOUGHT_INDEX } from "./people/data";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { TICKS_PER_DAY } from "./calendar";
import { generateWorld, suggestSites, siteAt } from "./world";
import { saberOf } from "./saber";
import { DESCUBRIMIENTOS } from "../content/saber";
import { SalaTipo } from "../content/cava";
import { Tramo } from "../content/obras";
import { Forma, FORMA_LAMPARA, Grado, MAT_MADERA } from "../content/formas";
import { DANOS_SALAS, LAMPARA_SECA_TICKS } from "../content/salas";
import type { Hecho } from "./cronica/api";

const run = (sim: Sim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};

/** La partida de la semilla 5 ("Lo básico solos"): comedor y dormitorio equipados en piedra hacia el día 12. */
function equipada(): Sim {
  const w = generateWorld(5);
  const sg = suggestSites(w)[0];
  const sim = new Sim({ w: 128, h: 128, d: 10, colonists: 7, seed: 5, site: siteAt(w, sg.x, sg.y) });
  registerSystems(sim, {});
  run(sim, 12 * TICKS_PER_DAY);
  return sim;
}

/** Lo que se anota en la crónica desde ahora (los hechos con su id). */
function oirCronica(sim: Sim): Hecho[] {
  const out: Hecho[] = [];
  const cr = sim.cronica!;
  const rec = cr.record.bind(cr);
  cr.record = (h: Hecho) => {
    out.push(h);
    rec(h);
  };
  return out;
}

function oirBarra(sim: Sim): string[] {
  const out: string[] = [];
  const say = sim.say.bind(sim);
  sim.say = (t: string, ...r: unknown[]) => {
    out.push(t);
    return (say as (t: string, ...r: unknown[]) => unknown)(t, ...r) as never;
  };
  return out;
}

function tiene(sim: Sim, pid: number, id: string): boolean {
  const pe = sim.people as unknown as { thT: Uint16Array; thUntil: Int32Array };
  const t = THOUGHT_INDEX.get(id)! + 1;
  for (let k = pid * MAX_THOUGHTS; k < (pid + 1) * MAX_THOUGHTS; k++) if (pe.thT[k] === t && pe.thUntil[k] > sim.tick) return true;
  return false;
}

/** La pieza pasa a madera (como si la hubieran cambiado por una de madera), con su tinte en el mapa. */
function deMadera(sim: Sim, p: Pieza): void {
  p.mat = MAT_MADERA;
  p.esc = 1;
  const o = vistaOf(sim)!.objetoEn(p.pos)!;
  o.n = 7 * 256 + (o.n & 255);
}

describe("salas equipadas, parte 4: perder y recordar", () => {
  it("datos: Calmo no pierde nada; Clásico, el agua se lleva la madera; Desquiciado, todo", () => {
    expect(Object.values(DANOS_SALAS.calmo).every((v) => !v)).toBe(true);
    expect(DANOS_SALAS.clasico).toMatchObject({ aguaLleva: true, aguaApaga: false, lamparaPorDiezMil: 0, roban: false, pelea: false });
    expect(DANOS_SALAS.caotico.aguaLleva && DANOS_SALAS.caotico.aguaApaga && DANOS_SALAS.caotico.roban && DANOS_SALAS.caotico.pelea).toBe(true);
    expect(DANOS_SALAS.caotico.lamparaPorDiezMil).toBeGreaterThan(0);
  });

  it("el fuego quema la madera de las salas (no la piedra), quita ánimo con su causa y la primera mesa queda en la crónica", () => {
    const sim = equipada();
    const sa = salasOf(sim)!;
    const cv = cavaOf(sim)!;
    const com = cv.hechas(SalaTipo.Comedor)[0];
    expect(com).toBeTruthy();
    const mesa = sa.piezasDe(com.id).find((p) => p.f === Forma.Mesa)!;
    // La primera mesa tiene su historia.
    expect(mesa.h & H_PRIMERA).toBe(H_PRIMERA);
    expect(sa.conHistoria(mesa)).toBe(true);
    const piedra = sa.piezasDe(com.id).filter((p) => p !== mesa);
    deMadera(sim, mesa);
    expect(sa.ardeEn(mesa.pos)).toBe(true);
    for (const p of piedra) expect(sa.ardeEn(p.pos)).toBe(false);
    const hechos = oirCronica(sim);
    const caos = caosOf(sim)!;
    expect((caos.encender as (j: number, q: string, c: string) => boolean)(mesa.pos, "sala", "prueba")).toBe(true);
    expect(sa.piezas.includes(mesa)).toBe(false);
    expect(vistaOf(sim)!.objetoEn(mesa.pos)).toBeUndefined();
    for (const p of piedra) expect(sa.piezas.includes(p)).toBe(true);
    // Quienes comen en el comedor lo sienten (perder sí; lo vacío no castiga).
    const pe = sim.people as People;
    let n = 0;
    for (let a = 0; a < sim.agents.count; a++) if (!pe.dead[sim.agents.nameId[a]] && tiene(sim, sim.agents.nameId[a], "sala_quemada")) n++;
    expect(n).toBeGreaterThan(0);
    const h = hechos.find((x) => x.s === "sala:perdida:fuego");
    expect(h, "la pérdida de la primera mesa en la crónica").toBeTruthy();
    expect(h!.x).toMatch(/primera mesa/);
    expect(h!.x).not.toMatch(/\d/);
  }, 120_000);

  it("el agua: Clásico se lleva la madera; Calmo nada; Desquiciado además apaga la lámpara hasta que se seca", () => {
    const sim = equipada();
    const sa = salasOf(sim)!;
    const cv = cavaOf(sim)!;
    const com = cv.hechas(SalaTipo.Comedor)[0];
    const mesa = sa.piezasDe(com.id).find((p) => p.f === Forma.Mesa)!;
    const lampara = sa.piezasDe(com.id).find((p) => p.f === FORMA_LAMPARA)!;
    deMadera(sim, mesa);
    const m = sim.map;
    const pos = mesa.pos;
    // Calmo: nada.
    sa.danos = () => DANOS_SALAS.calmo;
    m.setTile(pos, Tile.Water);
    run(sim, 60);
    expect(sa.piezas.includes(mesa)).toBe(true);
    expect(sa.apagada(lampara)).toBe(false);
    // Desquiciado: el agua se lleva la mesa de madera y apaga la lámpara de la sala (no alumbra ni cuenta).
    sa.danos = () => DANOS_SALAS.caotico;
    const barra = oirBarra(sim);
    run(sim, 60);
    expect(sa.piezas.includes(mesa)).toBe(false);
    expect(sa.apagada(lampara)).toBe(true);
    expect(sa.luzEn([lampara.pos])).toBe(false);
    expect(barra.some((x) => /agua se llevó/.test(x))).toBe(true);
    expect(barra.some((x) => /apagó la lámpara/.test(x))).toBe(true);
    // Guardar y seguir con la lámpara apagada es igual a no guardar.
    const b = loadSim(saveSim(sim));
    registerSystems(b, {});
    salasOf(b)!.danos = () => DANOS_SALAS.caotico;
    expect(stateHash(b)).toBe(stateHash(sim));
    // Se seca y vuelve a arder.
    m.setTile(pos, Tile.Open);
    run(sim, LAMPARA_SECA_TICKS + TICKS_PER_DAY);
    expect(sa.apagada(lampara)).toBe(false);
  }, 180_000);

  it("Desquiciado: los que entran roban la mejor pieza y en una pelea uno rompe el arcón del otro; en Clásico, no", () => {
    const sim = equipada();
    const sa = salasOf(sim)!;
    const cv = cavaOf(sim)!;
    const dor = cv.hechas(SalaTipo.Dormir).find((s) => sa.piezasDe(s.id).some((p) => p.f === Forma.Arcon));
    expect(dor, "un dormitorio con su arcón").toBeTruthy();
    const antes = sa.piezas.length;
    // Clásico: nada.
    sa.robo("los de fuera");
    expect(sa.piezas.length).toBe(antes);
    sa.danos = () => DANOS_SALAS.caotico;
    const mejor = [...sa.piezas].sort((a, b) => b.esc - a.esc || b.g - a.g)[0];
    mejor.g = Grado.Fino;
    const barra = oirBarra(sim);
    sa.robo("los de fuera");
    expect(sa.piezas.includes(mejor)).toBe(false);
    expect(barra.some((x) => /se llevaron/.test(x))).toBe(true);
    // La pelea: quien duerme en el dormitorio del arcón es la víctima.
    const arcon = sa.piezasDe(dor!.id).find((p) => p.f === Forma.Arcon)!;
    let q = -1;
    const obras = (sa as unknown as { dormitorioDe(pid: number): { id: number } | undefined }).dormitorioDe.bind(sa);
    for (let a = 0; a < sim.agents.count && q < 0; a++) if (obras(sim.agents.nameId[a])?.id === dor!.id) q = sim.agents.nameId[a];
    expect(q).toBeGreaterThanOrEqual(0);
    const p = q === 0 ? 1 : 0;
    sa.pelea(p, q);
    expect(sa.piezas.includes(arcon)).toBe(false);
    expect(tiene(sim, q, "arcon_roto")).toBe(true);
    expect(barra.some((x) => /rompió/.test(x))).toBe(true);
  }, 120_000);

  it("el arcón de un muerto pasa a su familia (o queda en su memoria) y lo que tiene historia no se desarma", () => {
    const sim = equipada();
    const sa = salasOf(sim)!;
    const cv = cavaOf(sim)!;
    const dor = cv.hechas(SalaTipo.Dormir).find((s) => sa.piezasDe(s.id).some((p) => p.f === Forma.Arcon))!;
    const arcon = sa.piezasDe(dor.id).find((p) => p.f === Forma.Arcon)!;
    const pe = sim.people as People;
    const x = sim.agents.nameId[0];
    arcon.suyo = x;
    // Muere (como lo anota People al ver al colono muerto).
    pe.dead[x] = 1;
    const barra = oirBarra(sim);
    run(sim, 60);
    expect(sa.piezas.includes(arcon)).toBe(true);
    expect(arcon.de).toBe(x);
    expect(arcon.h & H_HEREDADA).toBe(H_HEREDADA);
    if (arcon.h & H_MEMORIA) expect(arcon.suyo).toBe(x);
    else {
      expect(arcon.suyo).not.toBe(x);
      expect(pe.dead[arcon.suyo]).toBe(0);
      expect(barra.some((l) => /pasó a/.test(l))).toBe(true);
    }
    expect(sa.tarjeta(cv.hechaEn(arcon.pos) ?? dor)!.tiene.join(" ")).toMatch(/heredada de/);
    // Lo heredado no envejece ni se cambia (es de una persona).
    expect(sa.dePersona(arcon)).toBe(true);
    // Lo que tiene historia y nadie necesita no se desarma: va a la casa de su familia, a la Gran Sala o se guarda.
    const com = cv.hechas(SalaTipo.Comedor)[0];
    const mesa = sa.piezasDe(com.id).find((p) => p.f === Forma.Mesa)!;
    const vi = vistaOf(sim)!;
    vi.quitarObjeto(vi.objetoEn(mesa.pos)!);
    sa.piezas.splice(sa.piezas.indexOf(mesa), 1);
    const donde = sa.guardar(mesa);
    expect(donde).toMatch(/dormitorio|Gran Sala|almacén/);
    expect(sa.piezas.includes(mesa)).toBe(true);
    // Guardar y seguir.
    const b = loadSim(saveSim(sim));
    registerSystems(b, {});
    expect(stateHash(b)).toBe(stateHash(sim));
    run(sim, TICKS_PER_DAY);
    run(b, TICKS_PER_DAY);
    expect(stateHash(b)).toBe(stateHash(sim));
    expect(salasOf(b)!.piezas.find((p) => p.de === x)).toBeTruthy();
  }, 180_000);

  it("lo digno envejece: al saber algo mejor baja a cuidado (nunca más abajo), lo dice una vez, y la primera digna va a la crónica", () => {
    const sim = equipada();
    const sa = salasOf(sim)!;
    const cv = cavaOf(sim)!;
    const com = cv.hechas(SalaTipo.Comedor)[0];
    // La premisa: un comedor completo, sin molestias y bello (losas): digno.
    (sa as unknown as { bello(): string }).bello = () => "suelo de losas o pulido";
    sa.gastadoHook = null;
    quehaceresOf(sim)?.polvo.clear();
    sa.suciedadHook = null;
    const molestias = (sa as unknown as { molestias(): string[] }).molestias;
    (sa as unknown as { molestias(): string[] }).molestias = () => [];
    expect(sa.confort(com, false).tramo).toBe(Tramo.Digno);
    const hechos = oirCronica(sim);
    const barra = oirBarra(sim);
    run(sim, TICKS_PER_DAY);
    expect(hechos.some((h) => h.s === "sala:digna" && !/\d/.test(h.x ?? ""))).toBe(true);
    expect(sa.dignas.has(com.id)).toBe(true);
    // Aprenden la madera y el barro cocido: lo de piedra ya no está al día.
    const sb = saberOf(sim)!;
    for (const id of ["carpinteria", "barro"]) {
      const d = DESCUBRIMIENTOS.findIndex((x) => x.id === id);
      for (let a = 0; a < sim.agents.count; a++) sb.darSaber(sim.agents.nameId[a], d);
    }
    sa.pararFila(true); // que no cambien nada todavía
    expect(sa.confort(com, false).tramo).toBe(Tramo.Cuidado);
    run(sim, TICKS_PER_DAY);
    expect(barra.filter((l) => /El comedor ya no es digno/.test(l)).length).toBe(1);
    run(sim, TICKS_PER_DAY);
    expect(barra.filter((l) => /El comedor ya no es digno/.test(l)).length).toBe(1);
    expect(sa.confort(com, false).tramo).toBe(Tramo.Cuidado);
    // La primera sala digna va una sola vez.
    expect(hechos.filter((h) => h.s === "sala:digna").length).toBe(1);
    void molestias;
  }, 180_000);
});
