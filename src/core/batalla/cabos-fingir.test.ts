/**
 * Cabo suelto de la parte 7: nuestros cabos aprenden a no seguir la huida fingida. El que ya la vio (o uno de los suyos,
 * o se contaba en la colonia), el de oficio y el que practicó con la milicia la reconocen a veces; la orden de perseguir
 * pesa (no suma, sí resta y la sigue sin romper la fila); nunca es infalible y la primera vez casi nunca sale; lo dicen
 * en la barra en pasado y con su causa; el jefe que ve que no lo siguen lo anota; la colonia recuerda a los que lo
 * vieron (campos opcionales del bloque "defensa": el formato viejo carga); guardar y seguir da lo mismo.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "../sim";
import { Tile } from "../map";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { saveSim, loadSim } from "../save";
import { defensaOf, FaseHostil } from "../defensa";
import type { DificultadId } from "../../content/dificultad";
import { CABOS_FINGE, Caracter, Modo, PlanE } from "../../content/batalla";
import type { Hostil } from "../defensa/hostiles";
import { NUM_SKILLS } from "../people/people";
import { SKILL_COMBATE } from "../systems/worktypes";
import { nuevaBatalla, agregar, asegurar, Plan, Est } from "./motor";
import { cabosAnteFingir, DecCabo, CausaCabo, type CaboAnte } from "./escuadras";
import { GameMap } from "../map";
import { aprender } from "./jefes";

const DAY = TICKS_PER_DAY;
const OPTS = (dif?: DificultadId) => ({ events: { director: false, goals: false }, eras: false, ...(dif ? { dificultad: dif } : {}) }) as Parameters<typeof registerSystems>[1];

function valle(seed: number, dif: DificultadId): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 3, seed, colonists: 16 });
  const m = sim.map;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.tiles[m.idx(x, y, z)] = z === 0 ? Tile.Open : Tile.Rock;
  for (let y = 17; y <= 23; y++) for (let x = 16; x <= 24; x++) m.tiles[m.idx(x, y, 1)] = Tile.Open;
  m.tiles[m.idx(20, 20, 0)] = Tile.Stair;
  m.tiles[m.idx(20, 20, 1)] = Tile.Stair;
  m.version++;
  registerSystems(sim, OPTS(dif));
  defensaOf(sim)!.dif = dif;
  sim.stock.food = 2000;
  sim.stock.stone = 200;
  return sim;
}
function recargar(sim: Sim): Sim {
  const s = loadSim(saveSim(sim));
  registerSystems(s, OPTS());
  return s;
}
/** Veteranos (Combate `nivel`) y, con `vieron`, todos en la memoria de la colonia. */
function veteranos(sim: Sim, nivel: number, vieron: boolean): void {
  const pp = sim.people as unknown as { skill: Uint8Array; count: number };
  for (let p = 0; p < pp.count; p++) pp.skill[p * NUM_SKILLS + SKILL_COMBATE] = nivel;
  if (vieron) {
    const d = defensaOf(sim)!;
    d.fv = [];
    for (let a = 0; a < sim.agents.count; a++) if (sim.agents.nameId[a] >= 0) d.fv.push(sim.agents.nameId[a]);
    d.fc = 1;
  }
}
/** Una hueste del clan 2 con jefe astuto que sabe que salimos (Desquiciado: finge). Corre hasta que se van. */
function guerra(sim: Sim, dias = 6, guardar?: (s: Sim, h: Hostil) => boolean) {
  const dichos: string[] = [];
  const oir = (s: Sim) => {
    const say = s.say.bind(s);
    s.say = (t: string) => (dichos.push(t), say(t));
  };
  oir(sim);
  let d = defensaOf(sim)!;
  sim.apply({ type: "defensa", act: "armar", on: true });
  const id = d.llega({ k: "clan", clan: 2 }, 1, 14, { nombre: "los Rok", razon: "Por el grano", piedra: 20, mineral: 0, borde: 0 });
  let h = d.hostiles.find((x) => x.id === id)!;
  if (h.jf) {
    h.jf.car = Caracter.Astuto;
    h.jf.r = [40, 40, 85, 50, 50];
    h.cr!.hab[1] = 100;
  }
  for (let k = 0; k < 2 * DAY && h.card < 0; k++) sim.step();
  sim.apply({ type: "choose", card: h.card, option: d.opciones(h).indexOf("salir") });
  let guardado = false;
  for (let k = 0; k < dias * DAY; k++) {
    if (guardar && !guardado && guardar(sim, h)) {
      guardado = true;
      sim = recargar(sim);
      oir(sim);
      d = defensaOf(sim)!;
    }
    h = d.hostiles.find((x) => x.id === id) ?? h;
    if (!d.hostiles.some((x) => x.id === id) || h.fase === FaseHostil.Fuera) break;
    sim.step();
  }
  return { sim, dichos, h, guardado };
}

/** Una batalla chica de prueba con `E` escuadras nuestras que empujan y el ardid empezado. */
function batallaPura(id: number, E: number) {
  const m = new GameMap(20, 20, 1);
  m.tiles.fill(Tile.Open);
  const b = nuevaBatalla(id, 0, Plan.Campo, m, m.idx(10, 10, 0), m.idx(10, 10, 0), m.idx(18, 10, 0), -1);
  for (let e = 0; e < E; e++) agregar(b, { lado: 0, pos: m.idx(5 + e, 5, 0), ag: -1, la: -1, lp: e, fz: 10, arma: 0, arm: 0, st: Est.Pelea }, -1, 60);
  agregar(b, { lado: 1, pos: m.idx(15, 15, 0), ag: -1, la: -1, lp: -1, fz: 10, arma: 0, arm: 0, st: Est.Pelea }, -1, 60);
  const bp = asegurar(b);
  for (let e = 0; e < E; e++) bp.eModo[e] = Modo.Empujar;
  b.fg = { p: m.idx(18, 18, 0), t: 50, h: 0, s: 0, e: -1, c: -1, v: -1 };
  return b;
}
const nada: CaboAnte = { vio: false, suyo: false, oyo: false, oficio: 0, per: -1 };

describe("cabo suelto de la parte 7: la decisión del cabo (pura)", () => {
  it("sin saber nada siguen todos; lo que vio pesa más que todo; nunca es infalible; la orden de perseguir pesa", () => {
    const tira = (a: CaboAnte, n = 400) => {
      let fr = 0, cu = 0;
      for (let i = 0; i < n; i++) {
        const b = batallaPura(1000 + i, 1);
        const r = cabosAnteFingir(b, [a], 77);
        if (r.length) {
          expect(r[0].e).toBe(0);
          expect(b.fgC![0]).toBe(r[0].d);
          if (r[0].d === DecCabo.Frena) fr++;
          else cu++;
        } else expect(b.fgC![0]).toBe(DecCabo.Sigue);
      }
      return { fr: fr / n, cu: cu / n };
    };
    // Sin memoria, sin oficio, sin práctica: nadie frena (la primera vez el astuto es un peligro).
    expect(tira(nada).fr).toBe(0);
    // Un veterano (Combate 12) que nunca lo vio: a veces, pocas.
    const vet = tira({ ...nada, oficio: 12 });
    expect(vet.fr).toBeGreaterThan(0.08);
    expect(vet.fr).toBeLessThan(0.3);
    // El que ya lo vio, con todo el oficio: casi siempre, pero no siempre (tope).
    const vio = tira({ ...nada, vio: true, oficio: 20 });
    expect(vio.fr).toBeGreaterThan(0.75);
    expect(vio.fr).toBeLessThan(0.95);
    // Lo vio uno de los suyos, o se contaba en la colonia: menos que verlo él.
    expect(tira({ ...nada, suyo: true }).fr).toBeLessThan(vio.fr);
    expect(tira({ ...nada, oyo: true }).fr).toBeLessThan(tira({ ...nada, suyo: true }).fr);
    // La orden: "no perseguir" suma; "perseguir" resta y, si la reconocen, la siguen sin romper la fila.
    expect(tira({ ...nada, oficio: 12, per: 0 }).fr).toBeGreaterThan(vet.fr);
    const si = tira({ ...nada, vio: true, oficio: 20, per: 1 });
    expect(si.fr).toBe(0);
    expect(si.cu).toBeGreaterThan(0.4);
    expect(si.cu).toBeLessThan(vio.fr);
  });

  it("la causa es la que más pesó; solo las escuadras nuestras que empujan deciden; es determinista", () => {
    const b = batallaPura(5, 3);
    asegurar(b).eModo[2] = Modo.Aguantar;
    const info = [
      { ...nada, vio: true, oficio: 20 },
      { ...nada, oficio: 20, per: 0 },
      { ...nada, vio: true, oficio: 20 },
    ];
    const causas = new Map<number, number>();
    for (let i = 0; i < 60; i++) {
      const bi = batallaPura(2000 + i, 3);
      asegurar(bi).eModo[2] = Modo.Aguantar;
      for (const r of cabosAnteFingir(bi, info, 3)) {
        expect(r.e).not.toBe(2);
        causas.set(r.e, r.c);
      }
    }
    expect(causas.get(0)).toBe(CausaCabo.Vio);
    expect(causas.get(1)).toBe(CausaCabo.Oficio); // 30 de oficio pesan más que los 25 de la orden
    const r1 = cabosAnteFingir(b, info, 9);
    const b2 = batallaPura(5, 3);
    asegurar(b2).eModo[2] = Modo.Aguantar;
    expect(cabosAnteFingir(b2, info, 9)).toEqual(r1);
    expect(b2.fgC).toEqual(b.fgC);
    expect(CABOS_FINGE.tope).toBeLessThan(100);
  });

  it("el jefe que vio que nuestros cabos lo conocían aprende dos lecciones de una", () => {
    expect(aprender(undefined, [PlanE.Fingir], true, true, PlanE.Fingir, 2)![PlanE.Fingir]).toBe(2);
    expect(aprender(undefined, [PlanE.Fingir], true, true, PlanE.Fingir)![PlanE.Fingir]).toBe(1);
  });
});

describe("cabo suelto de la parte 7: en la partida", () => {
  it("los que ya lo vieron frenan y lo dicen; el jefe grita que los conocen y lo anota; la colonia recuerda a los testigos", () => {
    let frenan = 0, conocen = 0, explica = 0, aprende = 0;
    for (const seed of [300, 301, 302, 303, 304, 305]) {
      const sim = valle(seed, "caotico");
      veteranos(sim, 14, true);
      const r = guerra(sim);
      const fr = r.dichos.filter((t) => /^No los siguieron: /.test(t));
      if (!fr.length) continue;
      frenan++;
      // En pasado y con su causa (la más fuerte aquí: ya lo había visto).
      expect(fr.some((t) => /ya había visto ese ardid\.$/.test(t))).toBe(true);
      // Se dice después de que empiezan a retroceder.
      const atras = r.dichos.findIndex((t) => /«¡Atrás, atrás!»/.test(t));
      expect(atras).toBeGreaterThanOrEqual(0);
      expect(r.dichos.indexOf(fr[0])).toBeGreaterThan(atras);
      if (r.dichos.some((t) => /«¡Nos conocen!/.test(t))) {
        conocen++;
        if (r.dichos.some((t) => /nuestros cabos ya conocían el ardid/.test(t))) explica++;
        const j = defensaOf(r.sim)!.mem.j["clan:2"];
        if (j?.f && (j.f[PlanE.Fingir] ?? 0) >= 2) aprende++;
      }
    }
    expect(frenan).toBeGreaterThanOrEqual(3);
    expect(conocen).toBeGreaterThan(0);
    expect(explica).toBe(conocen);
    expect(aprende).toBeGreaterThan(0);
  }, 180_000);

  it("la primera vez, sin veteranos ni memoria, el astuto sigue siendo un peligro (se dan vuelta encima); después la colonia recuerda", () => {
    let vuelta = 0, frenan = 0;
    for (const seed of [300, 301, 302, 303]) {
      const r = guerra(valle(seed, "caotico"));
      if (r.dichos.some((t) => /Media vuelta/.test(t))) vuelta++;
      frenan += r.dichos.filter((t) => /^No los siguieron: /.test(t)).length;
      const d = defensaOf(r.sim)!;
      if (r.dichos.some((t) => /«¡Atrás, atrás!»/.test(t))) {
        expect(d.fc).toBe(1);
        expect(d.fv.length).toBeGreaterThan(0);
        expect(d.fv.length).toBeLessThanOrEqual(CABOS_FINGE.testigos);
        const blob = JSON.parse(new TextDecoder().decode(d.serialize()));
        expect(blob.fc).toBe(1);
        expect(blob.fv).toEqual(d.fv);
      }
    }
    expect(vuelta).toBeGreaterThanOrEqual(2);
    expect(frenan).toBeLessThanOrEqual(1);
  }, 180_000);

  it("sin ardid el bloque no lleva campos nuevos; el bloque sin ellos carga; guardar con el cabo ya decidido da lo mismo", () => {
    // Clásico, sin fingir: nada nuevo en el bloque.
    const c = guerra(valle(300, "clasico"), 3);
    const bc = JSON.parse(new TextDecoder().decode(defensaOf(c.sim)!.serialize()));
    expect("fv" in bc || "fc" in bc).toBe(false);
    expect(c.dichos.some((t) => /No los siguieron/.test(t))).toBe(false);
    const c2 = recargar(c.sim);
    expect(defensaOf(c2)!.fv).toEqual([]);
    expect(defensaOf(c2)!.fc).toBe(0);
    // Desquiciado con memoria: guardar justo después de que los cabos decidieron.
    const decidio = (s: Sim) => !!defensaOf(s)!.choqueVivo?.bat?.fgC;
    const mk = () => {
      const s = valle(302, "caotico");
      veteranos(s, 14, true);
      return s;
    };
    const a = guerra(mk(), 3);
    const b = guerra(mk(), 3, (s) => decidio(s));
    expect(b.guardado).toBe(true);
    expect(stateHash(b.sim)).toBe(stateHash(a.sim));
    expect(b.dichos).toEqual(a.dichos);
  }, 180_000);
});
