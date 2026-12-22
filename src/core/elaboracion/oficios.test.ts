/**
 * Fase 6g, tramo 3 (E5 a E8): la tina de curtir, el huso, el telar con sus mantas, los muebles que suben la calidad
 * del cuarto, la carta de piedra buena, el nicho de la pieza de prueba y el guardado (FORMAT 4, con el 3 que carga).
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { Activity } from "../agents";
import { stoneAgeOf } from "../systems/stoneage";
import { obrasOf, ObraEstado, NOCHES_SUELO } from "../systems/obras";
import { vistaOf, OBJ_TINA, OBJ_TELAR, OBJ_MUEBLE, OBJ_NICHO } from "../systems/vista";
import { TICKS_PER_DAY } from "../calendar";
import { NUM_SKILLS, SKILL_ARTESANIA } from "../systems/worktypes";
import { elaboracionOf, ELAB_BLOB, ELAB_FORMAT, MUEBLE, parseElabBlob } from ".";
import { hacerMueble, TINA_DIAS, TELA_REPUESTO, oficiosNivel, OFI_MANTA } from "./oficios";
import { Forma, Grado, MAT_CUERO, MAT_PIEDRA, MATERIALES } from "../../content/formas";
import { checkSaveResume } from "../testing/guardado";
import { saberOf } from "../saber";
import { DESCUBRIMIENTOS } from "../../content/saber";

function chica(seed = 5, colonists = 4): Sim {
  const sim = new Sim({ w: 40, h: 40, d: 4, seed, colonists });
  registerSystems(sim, { events: false });
  sim.step();
  const sab = sim.saber as unknown as { unlocked: (k: string) => boolean } | null;
  if (sab) sab.unlocked = () => true;
  sim.stock.stone = 80;
  const sa = stoneAgeOf(sim)!;
  sa.fuel = 60;
  sa.hide = 10;
  sa.bone = 6;
  sim.apply({ type: "hearth", x: 20, y: 20, z: 0 });
  sim.step();
  return sim;
}

const dias = (sim: Sim, n: number) => {
  for (let t = 0; t < n * TICKS_PER_DAY; t++) sim.step();
};

function nivel(sim: Sim, pid: number, n: number): void {
  (sim.people as unknown as { skill: Uint8Array }).skill[pid * NUM_SKILLS + SKILL_ARTESANIA] = n;
}

describe("E5 · la tina de curtir", () => {
  it("se pone lejos de la hoguera, curte las pieles que sobran en días y el odre sale de cuero curtido", () => {
    const sim = chica();
    const e = elaboracionOf(sim)!;
    stoneAgeOf(sim)!.hide = 10;
    dias(sim, 1);
    const tina = vistaOf(sim)!.objeto(OBJ_TINA);
    expect(tina).toBeTruthy();
    const m = sim.map;
    const h = stoneAgeOf(sim)!.hearthPos[0];
    expect(Math.max(Math.abs(m.xOf(tina!.pos) - m.xOf(h)), Math.abs(m.yOf(tina!.pos) - m.yOf(h)))).toBeGreaterThanOrEqual(6);
    expect(e.of.tinaN).toBeGreaterThan(0);
    expect(e.tarjeta(tina!)!.lineas.join(" ")).toMatch(/en la tina/);
    dias(sim, TINA_DIAS + 1);
    expect(e.of.cuero).toBeGreaterThan(0);
    // El odre con cuero curtido.
    e.vaciar();
    const antes = e.of.cuero;
    const k = e.dar(0, Forma.Percutor, MAT_PIEDRA, Grado.Comun);
    expect(k).toBeGreaterThanOrEqual(0);
    (e as unknown as { completeCarve(a: number, pos: number, que?: number): void }).completeCarve(0, sim.agents.pos[0], 4);
    let odre = -1;
    for (let j = 0; j < e.n; j++) if (e.forma[j] === Forma.Odre) odre = j;
    if (odre >= 0) {
      expect(e.mat[odre]).toBe(MAT_CUERO);
      expect(e.of.cuero).toBe(antes - 1);
      expect(e.piezaVista(odre)!.porque).toContain(MATERIALES[MAT_CUERO].causa);
    }
  }, 60_000);
});

describe("E6 y E7 · huso, telar y mantas", () => {
  it("con leña de sobra se hila en los ratos libres; cuatro ovillos hacen una tela", () => {
    const sim = chica(6);
    const e = elaboracionOf(sim)!;
    e.of.hilo = 8;
    dias(sim, 3);
    expect(vistaOf(sim)!.objeto(OBJ_TELAR)).toBeTruthy();
    expect(e.of.tela + e.of.mantas).toBeGreaterThanOrEqual(2);
    const telar = vistaOf(sim)!.objeto(OBJ_TELAR)!;
    expect(e.tarjeta(telar)!.lineas.join(" ")).toMatch(/Ovillos/);
  }, 60_000);

  it("arreglos f7: quitar una cama devuelve su manta a la pila y el telar no teje de más", () => {
    const sim = chica(7);
    const e = elaboracionOf(sim)!;
    const ob = obrasOf(sim)!;
    for (let a = 0; a < sim.agents.count; a++) {
      (ob as unknown as { fresh(a: number): void }).fresh(a);
      ob.suelo[a] = NOCHES_SUELO;
    }
    ob.planificar();
    for (const o of ob.obras) o.estado = ObraEstado.Hecha;
    const camas = ob.lugaresDormir();
    expect(camas).toBeGreaterThanOrEqual(2);
    e.of.mantas = camas;
    e.of.tela = 0;
    const cama = ob.obras.find((o) => o.estado === ObraEstado.Hecha)!.pos;
    sim.apply({ type: "obra", pos: cama, act: "quitar" });
    expect(ob.lugaresDormir()).toBe(camas - 1);
    expect(e.of.mantas).toBe(camas - 1);
    expect(e.of.tela).toBe(1);
    // El dibujo (ficha G31): una manta por cama que la tiene, ninguna en la casilla de la cama quitada.
    let dibujadas = 0;
    for (let z = 0; z < sim.map.d; z++) {
      const v = oficiosNivel(e, z);
      for (let k = 0; k + 2 < v.length; k += 3)
        if (v[k + 2] === OFI_MANTA) {
          dibujadas++;
          expect(sim.map.idx(v[k], v[k + 1], z)).not.toBe(cama);
        }
    }
    expect(dibujadas).toBe(camas - 1);
    // Con ovillos de sobra, el telar solo llega a una manta por cama y el repuesto.
    e.of.hilo = 40;
    dias(sim, 6);
    expect(e.of.mantas).toBeLessThanOrEqual(ob.lugaresDormir());
    expect(e.of.tela + e.of.mantas).toBeLessThanOrEqual(ob.lugaresDormir() + TELA_REPUESTO);
  }, 60_000);

  it("con mantas para todas las camas, el cuarto suma un punto que se nombra", () => {
    const sim = chica(7);
    const e = elaboracionOf(sim)!;
    const ob = obrasOf(sim)!;
    ob.lugaresDormir = () => 2;
    e.of.mantas = 2;
    const r = ob.mueblesHook!(new Int32Array([sim.agents.pos[0]]), 2);
    expect(r).toEqual([[1, "mantas de tela en las camas"]]);
    e.of.mantas = 1;
    expect(ob.mueblesHook!(new Int32Array([sim.agents.pos[0]]), 2)).toBeNull();
  });
});

describe("E8 · muebles en los cuartos", () => {
  it("el carpintero hace una mesa junto a la cama; la calidad del cuarto la nombra; la mesa tiene autor y porqué", () => {
    const sim = chica(8);
    const e = elaboracionOf(sim)!;
    const ob = obrasOf(sim)!;
    const cama = sim.agents.pos[1];
    ob.camaDe = (a: number) => (a === 1 ? cama : -1);
    sim.agents.activity[0] = Activity.Idle;
    nivel(sim, sim.agents.nameId[0], 6);
    const lena = stoneAgeOf(sim)!.fuel;
    hacerMueble(e, [0, 1], 0);
    let k = -1;
    for (let j = 0; j < e.n; j++) if (e.forma[j] === Forma.Mesa) k = j;
    expect(k).toBeGreaterThanOrEqual(0);
    expect(e.holder[k]).toBe(MUEBLE);
    expect(e.autor[k]).toBe(sim.agents.nameId[0]);
    expect(stoneAgeOf(sim)!.fuel).toBe(lena - 3);
    const o = vistaOf(sim)!.objetoEn(e.sitio[k])!;
    expect(o.t).toBe(OBJ_MUEBLE);
    expect(o.n >> 3).toBe(Forma.Mesa);
    const t = e.tarjeta(o)!;
    expect(t.titulo).toBe("Mesa");
    expect(t.lineas.join(" ")).toMatch(/Hecho por/);
    const r = ob.mueblesHook!(new Int32Array([e.sitio[k]]), 1);
    expect(r?.[0][0]).toBe(1);
    expect(r?.[0][1]).toContain("mesa");
    // La misma cama ya tiene su mueble: el siguiente espera otro cuarto.
    hacerMueble(e, [0, 1], 0);
    let n = 0;
    for (let j = 0; j < e.n; j++) if (e.holder[j] === MUEBLE && e.forma[j] >= Forma.Mesa) n++;
    expect(n).toBe(1);
    // No se encargan muebles por la repisa.
    expect(e.encargar(Forma.Mesa, -1, -1, false)).toBe("");
  });
});

describe("cartas de los artesanos y la pieza de prueba en su nicho", () => {
  it("quien tiene oficio pide piedra buena cuando sale; con Sí queda un encargo para él; una vez por año", () => {
    const sim = chica(9);
    const e = elaboracionOf(sim)!;
    for (let a = 0; a < sim.agents.count; a++) nivel(sim, sim.agents.nameId[a], a === 0 ? 9 : 1);
    sim.mined[MATERIALES[1].mat] = 2;
    let card = -1;
    for (let t = 0; t < 2 * TICKS_PER_DAY && card < 0; t++) {
      sim.step();
      card = sim.cards.find((c) => c.source === "elab:material")?.id ?? -1;
    }
    expect(card).toBeGreaterThanOrEqual(0);
    sim.apply({ type: "choose", card, option: 0 });
    const enc = (e as unknown as { encargos: { para: number; mejor: boolean }[] }).encargos;
    expect(enc.some((x) => x.para === sim.agents.nameId[0] && x.mejor)).toBe(true);
    dias(sim, 2);
    expect(sim.cards.filter((c) => c.source === "elab:material").length).toBe(0);
  }, 60_000);

  it("la pieza de prueba aprobada queda en un nicho que se ve y se toca", () => {
    const sim = chica(10);
    const e = elaboracionOf(sim)!;
    e.vaciar();
    const pid = sim.agents.nameId[0];
    nivel(sim, pid, 20);
    e.dar(0, Forma.Percutor, MAT_PIEDRA, Grado.Maestro);
    e.pedirPrueba(pid);
    (e as unknown as { completeCarve(a: number, pos: number): void }).completeCarve(0, sim.agents.pos[0]);
    if (!e.maestros.has(pid)) return; // salió menos que fina (la prueba del veredicto está en tramo3.test.ts)
    const o = vistaOf(sim)!.objeto(OBJ_NICHO);
    expect(o).toBeTruthy();
    expect(e.tarjeta(o!)!.titulo).toBe("Pieza de prueba");
  });
});

describe("guardado de los oficios", () => {
  it("un bloque FORMAT 3 carga con los oficios en cero", () => {
    const sim = chica(11);
    const e = elaboracionOf(sim)!;
    const blob = sim.saveHooks.get(ELAB_BLOB)!();
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(blob)));
    expect(o.v).toBe(ELAB_FORMAT);
    o.v = 3;
    delete o.of;
    delete o.ofNo;
    const s = parseElabBlob(new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer);
    e.of.cuero = 5;
    e.restore(s);
    expect(e.of.cuero).toBe(0);
  });

  it("guardar y seguir es igual a no guardar con tina, huso, telar y muebles", () => {
    const r = checkSaveResume({
      sim: { w: 40, h: 40, d: 4, seed: 23, colonists: 6 },
      register: { events: false as const },
      setup: (sim: Sim) => {
        sim.stock.stone = 80;
        const sa = stoneAgeOf(sim)!;
        sa.fuel = 60;
        sa.hide = 8;
        sim.apply({ type: "hearth", x: 20, y: 20, z: 0 });
        // Todos saben los cuatro oficios (darSaber: se guarda con el saber, a diferencia de un reemplazo de `unlocked`).
        for (const id of ["curtido", "huso", "telar", "carpinteria"]) {
          const d = DESCUBRIMIENTOS.findIndex((x) => x.id === id);
          for (let a = 0; a < sim.agents.count; a++) saberOf(sim)!.darSaber(sim.agents.nameId[a], d);
        }
        const e = elaboracionOf(sim)!;
        e.of.hilo = 6;
        e.of.cuero = 2;
        e.of.tinaN = 2;
        e.of.tinaHasta = TICKS_PER_DAY * 2;
      },
      ticks: 4 * TICKS_PER_DAY,
      saves: [TICKS_PER_DAY / 2 + 37, 2 * TICKS_PER_DAY + 11],
      every: 50,
    });
    expect(r.diverged).toBeNull();
  }, 120_000);
});

describe("la pestaña Hecho a mano y la tarjeta del taller", () => {
  it("cuenta por familia con sus calidades, la reserva y las piezas con nombre; dice lo de los oficios", () => {
    const sim = chica(12);
    const e = elaboracionOf(sim)!;
    e.vaciar();
    e.dar(0, Forma.Pico, MAT_PIEDRA, Grado.Fino);
    e.dar(1, Forma.Pico, MAT_PIEDRA, Grado.Comun);
    e.dar(2, Forma.Abrigo, MATERIALES.findIndex((m) => m.id === "piel"), Grado.Bueno, 0);
    e.of.hilo = 4;
    const h = e.hechoVista();
    expect(h.familias[0].n).toBe(2);
    expect(h.familias[0].grados[3]).toBe(1);
    expect(h.familias[0].reserva).toBeDefined();
    expect(h.familias[2].n).toBe(1);
    expect(h.oficios.join(" ")).toMatch(/Ovillos de hilo: 4/);
    expect(h.estilo).toBeTruthy();
    expect(e.estiloIdx()).toBeGreaterThanOrEqual(0);
  });

  it("la tarjeta del taller dice quién trabaja y qué, la repisa y deja encargar", () => {
    const sim = chica(13);
    const e = elaboracionOf(sim)!;
    const p = sim.agents.pos[0];
    sim.agents.activity[0] = Activity.Working;
    const t = e.tarjetaTaller(p)!;
    expect(t.lineas[0]).toMatch(/^Ahora: /);
    expect(t.lineas[0]).not.toMatch(/nadie/);
    expect(t.reserva?.fam).toBe(0);
    expect(t.encargar).toBeDefined();
  });
});
