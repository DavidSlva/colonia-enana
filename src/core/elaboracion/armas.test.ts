/**
 * Fase 9, tramo 9c: armas y armaduras (src/core/elaboracion/armas.ts). Fichas W1, W2, W3 y W17 de "Fase 9" en
 * docs/diseno.md: cada forma con material, grado y desgaste; se reparan; la guardia lleva lo mejor del estante; la
 * reserva de tres niveles; "Armar a todos" con su tensión; la rodela que salvó; ArmasHook; en paz nada cambia; guardar
 * y seguir igual a no guardar.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems, systemsState } from "../systems";
import { Activity } from "../agents";
import { stoneAgeOf } from "../systems/stoneage";
import { vistaOf, OBJ_ARMERO } from "../systems/vista";
import { TICKS_PER_DAY } from "../calendar";
import { NUM_SKILLS, SKILL_ARTESANIA, SKILL_COMBATE } from "../systems/worktypes";
import { elaboracionOf, parseElabBlob, ELAB_BLOB } from ".";
import { armasOf, ARMERO } from "./armas";
import { ganchosDe, armasDe } from "../guerra/api";
import { Arma, ARMAS, ARMAS_DESDE, FORMAS, MATERIALES } from "../../content/formas";
import { DESCUBRIMIENTOS, SABER_FUTURO } from "../../content/saber";
import { saveSim, loadSim } from "../save";
import { stateHash } from "../hash";
import { checkSaveResume, diffParts } from "../testing/guardado";
import { gearArma, escudoDeGear, cascoDeGear, MANO_ARMA } from "../protocol";

function chica(seed = 5, colonists = 6, todo = true): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 4, seed, colonists });
  registerSystems(sim, { events: false });
  sim.step();
  if (todo) {
    const sab = sim.saber as unknown as { unlocked: (k: string) => boolean } | null;
    if (sab) sab.unlocked = () => true;
  }
  sim.stock.stone = 120;
  const sa = stoneAgeOf(sim)!;
  sa.fuel = 80;
  sa.hide = 14;
  sa.bone = 6;
  sim.apply({ type: "hearth", x: 20, y: 20, z: 0 });
  sim.step();
  return sim;
}

const dias = (sim: Sim, n: number) => {
  for (let t = 0; t < n * TICKS_PER_DAY; t++) sim.step();
};

const vivos = (sim: Sim) => {
  const out: number[] = [];
  for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] !== Activity.Dead) out.push(a);
  return out;
};

const armasHechas = (sim: Sim) => {
  const e = elaboracionOf(sim)!;
  const out: number[] = [];
  for (let k = 0; k < e.n; k++) if (!(e.flags[k] & 128) && e.forma[k] >= ARMAS_DESDE) out.push(k);
  return out;
};

describe("9c · formas, saberes y datos", () => {
  it("cada arma es una forma con material y su saber; las de eras siguientes son datos sin abrir", () => {
    for (const d of ARMAS) {
      const f = FORMAS[d.f];
      expect(f, `forma ${d.f}`).toBeTruthy();
      expect(f.clave.length).toBeGreaterThan(0);
      expect(d.dura).toBeGreaterThan(0);
    }
    expect(FORMAS[Arma.Escudo].nombre).toBe("rodela");
    expect(MATERIALES.some((m) => m.nombre === "acero de forja")).toBe(true);
    // Los saberes nuevos de esta fase, al final del catálogo.
    const ids = DESCUBRIMIENTOS.map((d) => d.id);
    expect(ids).toContain("mano_que_para");
    expect(ids).toContain("brazo_largo");
    // La pólvora es dato de la era 6, no un saber que se aprende hoy.
    expect(ids).not.toContain("polvo_que_truena");
    expect(SABER_FUTURO.some((s) => s.id === "polvo_que_truena")).toBe(true);
  });

  it("A_GEAR de un arma lleva mano, rodela y casco y se leen de vuelta", () => {
    const g = gearArma(MANO_ARMA.lanzaGuerra, 3, 2, 3, true);
    expect(g & 63).toBe(MANO_ARMA.lanzaGuerra);
    expect(escudoDeGear(g)).toBe(2);
    expect(cascoDeGear(g)).toBe(3);
  });
});

describe("9c · en paz nada cambia", () => {
  it("sin guardia ni reclutados ni 'Armar a todos' no se hace ningún arma y no hay estante", () => {
    const sim = chica(7);
    dias(sim, 4);
    expect(armasHechas(sim)).toEqual([]);
    expect(vistaOf(sim)!.objeto(OBJ_ARMERO)).toBeFalsy();
    expect(armasOf(sim)!.pide().every((x) => x === 0)).toBe(true);
    // El bloque no lleva el campo de las armas.
    const blob = JSON.parse(new TextDecoder().decode(sim.saveHooks.get(ELAB_BLOB)!()));
    expect(blob.arm).toBeUndefined();
  });
});

describe("9c · la reserva y el estante", () => {
  it("la guardia pide armas; se hacen con material, grado, autor y van al estante; la guardia lleva lo mejor", () => {
    const sim = chica(11);
    const ar = armasOf(sim)!;
    const pp = sim.people as unknown as { skill: Uint8Array };
    for (const a of vivos(sim)) pp.skill[sim.agents.nameId[a] * NUM_SKILLS + SKILL_ARTESANIA] = 8;
    const guardia = vivos(sim).slice(0, 2);
    ar.guardia = () => guardia;
    const pide = ar.pide();
    expect(pide.reduce((s, x) => s + x, 0)).toBeGreaterThanOrEqual(4);
    dias(sim, 8);
    const e = elaboracionOf(sim)!;
    const hechas = armasHechas(sim);
    expect(hechas.length).toBeGreaterThan(0);
    for (const k of hechas) {
      expect(e.autor[k]).toBeGreaterThanOrEqual(0);
      expect(e.dur[k]).toBeGreaterThan(0);
      expect(e.holder[k] === ARMERO || guardia.includes(e.holder[k])).toBe(true);
    }
    // El estante se ve en el mapa y su tarjeta tiene el ajuste de tres niveles y "Armar a todos".
    const o = vistaOf(sim)!.objeto(OBJ_ARMERO);
    expect(o).toBeTruthy();
    const t = e.tarjeta(o!)!;
    expect(t.reserva?.fam).toBe(2);
    expect(t.armar?.on).toBe(false);
    // Cada uno de la guardia va armado; nadie más.
    for (const a of guardia) {
      const f = ar.fuerza(a);
      expect(f.arma).toBeGreaterThan(0);
      expect(f.causa).not.toBe("sin armas");
    }
    for (const a of vivos(sim)) if (!guardia.includes(a)) expect(ar.llevaDe(a)).toBeNull();
    // Lo mejor: ninguna arma del estante tiene más puntos que la que lleva el primero de la guardia.
    const l = ar.llevaDe(guardia[0])!;
    for (const k of hechas)
      if (e.holder[k] === ARMERO && FORMAS[e.forma[k]] && ARMAS.find((d) => d.f === e.forma[k])!.hueco === "arma") expect(ar.puntos(k)).toBeLessThanOrEqual(ar.puntos(l.arma));
    // ArmasHook registrado y leído por armasDe.
    expect(ganchosDe(sim).armas).toBe(ar);
    expect(armasDe(ganchosDe(sim), guardia[0]).arma).toBe(ar.fuerza(guardia[0]).arma);
    // La ficha dice lo que lleva.
    expect(ar.ficha(guardia[0])).toMatch(/Lleva/);
  });

  it("los tres niveles cambian lo que pide; 'Poco' no pide rodela ni casco", () => {
    const sim = chica(3);
    const ar = armasOf(sim)!;
    ar.guardia = () => vivos(sim).slice(0, 4);
    const e = elaboracionOf(sim)!;
    e.command(2, 0);
    const p0 = ar.pide().reduce((s, x) => s + x, 0);
    expect(ar.pide()[Arma.Escudo - ARMAS_DESDE]).toBe(0);
    e.command(2, 1);
    const p1 = ar.pide().reduce((s, x) => s + x, 0);
    e.command(2, 2);
    const p2 = ar.pide().reduce((s, x) => s + x, 0);
    expect(p0).toBeLessThan(p1);
    expect(p1).toBeLessThan(p2);
  });

  it("se gastan al llevarlas y se reparan (las ata de nuevo la colonia)", () => {
    const sim = chica(13);
    const ar = armasOf(sim)!;
    const pp = sim.people as unknown as { skill: Uint8Array };
    for (const a of vivos(sim)) pp.skill[sim.agents.nameId[a] * NUM_SKILLS + SKILL_ARTESANIA] = 6;
    const g = vivos(sim).slice(0, 1);
    ar.guardia = () => g;
    dias(sim, 6);
    const e = elaboracionOf(sim)!;
    const l = ar.llevaDe(g[0])!;
    expect(l).toBeTruthy();
    const k = l.arma >= 0 ? l.arma : l.escudo;
    const antes = e.dur[k];
    ar.gastar(g[0], 5);
    expect(e.dur[k]).toBeLessThan(antes);
    // Al borde de romperse ("por romperse"), la colonia la ata de nuevo como toda herramienta.
    const at0 = e.atadas[k];
    while (e.tramo(k) < 3) ar.gastar(g[0], 1);
    const bajo = e.dur[k];
    dias(sim, 4);
    expect(e.atadas[k]).toBeGreaterThan(at0);
    expect(e.dur[k]).toBeGreaterThan(bajo);
  });
});

describe("9c · Armar a todos y la rodela que salvó", () => {
  it("la orden arma a todos los adultos, trae tensión y se guarda en el bloque", () => {
    const sim = chica(17);
    const ar = armasOf(sim)!;
    const pp = sim.people as unknown as { skill: Uint8Array };
    for (const a of vivos(sim)) pp.skill[sim.agents.nameId[a] * NUM_SKILLS + SKILL_ARTESANIA] = 8;
    sim.apply({ type: "armar", on: true });
    expect(elaboracionOf(sim)!.armarTodos).toBe(true);
    expect(ar.pide().reduce((s, x) => s + x, 0)).toBeGreaterThan(0);
    dias(sim, 8);
    expect(ar.portadores().length).toBeGreaterThan(0);
    const blob = parseElabBlob(sim.saveHooks.get(ELAB_BLOB)!());
    expect(blob?.arm).toEqual([1, 1]);
    const b = loadSim(saveSim(sim));
    registerSystems(b, { events: false });
    expect(elaboracionOf(b)!.armarTodos).toBe(true);
    expect(diffParts(sim, b)).toEqual([]);
    expect(stateHash(b)).toBe(stateHash(sim));
    sim.apply({ type: "armar", on: false });
    sim.step();
    expect(ar.portadores().length).toBe(0);
  });

  it("los reclutados también se arman; la rodela que para un golpe de muerte toma nombre", () => {
    const sim = chica(19);
    const ar = armasOf(sim)!;
    const pp = sim.people as unknown as { skill: Uint8Array };
    for (const a of vivos(sim)) pp.skill[sim.agents.nameId[a] * NUM_SKILLS + SKILL_ARTESANIA] = 8;
    const a0 = vivos(sim)[0];
    pp.skill[sim.agents.nameId[a0] * NUM_SKILLS + SKILL_COMBATE] = 5;
    sim.apply({ type: "draft", agent: a0, on: true });
    dias(sim, 8);
    expect(systemsState(sim)!.extra.drafted[a0]).toBe(1);
    const l = ar.llevaDe(a0);
    expect(l).toBeTruthy();
    if (l!.escudo >= 0) {
      ar.salvo(a0);
      const e = elaboracionOf(sim)!;
      expect(e.nid[l!.escudo]).toBeGreaterThan(0);
      expect(e.nombres.get(e.nid[l!.escudo])!.g).toMatch(/salvó/);
    }
  });
});

describe("9c · guardar y seguir", () => {
  it("con guardia armada y 'Armar a todos', guardar y seguir es igual a no guardar", () => {
    const r = checkSaveResume({
      sim: { w: 40, h: 40, d: 4, seed: 23, colonists: 6 },
      register: { events: false },
      setup: (s) => {
        s.step();
        s.stock.stone = 120;
        const sa = stoneAgeOf(s)!;
        sa.fuel = 80;
        sa.hide = 14;
        s.apply({ type: "hearth", x: 20, y: 20, z: 0 });
        s.apply({ type: "armar", on: true });
      },
      ticks: 5 * TICKS_PER_DAY,
      saves: [2 * TICKS_PER_DAY + 37, 4 * TICKS_PER_DAY + 5],
      every: 97,
    });
    expect(r.diverged).toBeNull();
  });
});
