/**
 * Fase 10, tramo 10a: el Bronce en el núcleo. Partidas armadas con la era del Bronce puesta a mano (el paso de era
 * está pendiente de su revisión) y los saberes dados con `darSaber`: carbonera y su humo, la carta y la tanda de la
 * fundición, el bronce que "no sirve todavía" sin estaño, el pico de bronce con su causa, la carbonera sin cuidar
 * que arde con su cadena, guardar y seguir, y el costo.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { Mat } from "../materials";
import { erasOf } from "../eras";
import { saberOf } from "../saber";
import { stoneAgeOf } from "../systems/stoneage";
import { vistaOf, OBJ_CARBONERA, OBJ_HORNO_FUNDIR, OBJ_ESCORIAL } from "../systems/vista";
import { elaboracionOf } from "../elaboracion";
import { oirEdades, type EventoEdad, METAL_BLOB, ganchosEdades } from "../edades/api";
import { metalOf } from "./index";
import { JOB_CARBONERA } from "../systems/worktypes";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { MATERIALES, MAT_BRONCE, Forma } from "../../content/formas";
import { checkSaveResume, type ResumeCase } from "../testing/guardado";
import { perfLimit } from "../testing/perf";
import { Activity, Tier } from "../agents";
import { Tile } from "../map";

const IDX = new Map(DESCUBRIMIENTOS.map((d, i) => [d.id, i]));
const BASE = ["fuego", "galeria", "brasa_dormida", "piedra_pulida", "corral", "horno"];
const BRONCE = ["carbon_lena", "fuego_roca", "cobre_frio", "fuelle", "fundicion"];

/** La era del Bronce a mano y lo que hace falta sabido por todos (los saberes dados no son de taller: se dan). */
function armar(sim: Sim, ids: string[], cobre = 20): void {
  const e = erasOf(sim);
  if (e) e.st.era = 2;
  const s = saberOf(sim)!;
  const ag = sim.agents;
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
    for (const id of ids) {
      const d = IDX.get(id);
      if (d !== undefined) s.darSaber(ag.nameId[a], d);
    }
  }
  // Una vuelta entera del saber ya: lo dado cuenta con sus portadores (si no, el cierre del día lo da por perdido).
  s.run();
  const sa = stoneAgeOf(sim)!;
  sa.fuel = Math.max(sa.fuel, 60);
  // Una hoguera encendida (la carbonera y el horno se ponen a unos pasos del fuego más viejo).
  if (vistaOf(sim)!.hogueraVieja() < 0) {
    const i = sim.agents.pos[0];
    sim.map.setTile(i, Tile.Hearth);
    sa.hearthPos.push(i);
    sa.hearthFuel.push(1_000_000);
  }
  sim.mined[Mat.Cobre] += cobre;
}

function nueva(seed = 2026, dificultad?: "calmo" | "clasico" | "caotico"): Sim {
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10 });
  registerSystems(sim, { dificultad });
  return sim;
}

/** Corre `dias` días; cada hora acepta la carta de la fundición y deja la leña de la hoguera en 60. */
function correr(sim: Sim, dias: number, cada?: (sim: Sim) => void): void {
  const fin = sim.tick + dias * TICKS_PER_DAY;
  while (sim.tick < fin) {
    if (sim.tick % 50 === 0) {
      cada?.(sim);
      for (const c of sim.cards) if (c.source === "metal:fundicion") sim.apply({ type: "choose", card: c.id, option: 0 });
      const sa = stoneAgeOf(sim);
      if (sa && sa.fuel < 30) sa.fuel = 60;
    }
    sim.step();
  }
}

describe("10a · el Bronce en el núcleo", () => {
  it("una partida sin el Bronce no activa el metal ni cambia el bloque del saber", () => {
    const sim = nueva();
    correr(sim, 3);
    expect(sim.saveHooks.has(METAL_BLOB)).toBe(false);
    expect([...sim.rngs.keys()]).not.toContain("carbonera");
    const b = JSON.parse(new TextDecoder().decode(new Uint8Array(sim.saveHooks.get("saber")!())));
    const legado = DESCUBRIMIENTOS.findIndex((d) => d.id === "carbon_lena"); // los del 10c (antes) sí se guardan, como en main
    expect(legado).toBeGreaterThan(0);
    expect(b.state.length).toBe(legado);
    // Los saberes del Bronce no se indagan fuera de su era.
    expect(saberOf(sim)!.posibles().some((id) => BRONCE.includes(id))).toBe(false);
  });

  it("la carbonera humea blanco, gris y azulado, y da leña dormida", () => {
    const sim = nueva();
    armar(sim, [...BASE, "carbon_lena"]);
    const humos = new Set<number>();
    correr(sim, 6, (s) => {
      const o = vistaOf(s)!.objeto(OBJ_CARBONERA);
      if (o) humos.add(o.n);
    });
    const mo = metalOf(sim)!;
    expect(mo.activo).toBe(true);
    expect(humos.has(0)).toBe(true);
    expect(humos.has(1)).toBe(true);
    expect(humos.has(2) || mo.lenaDormida > 0).toBe(true);
    expect(mo.lenaDormida).toBeGreaterThan(0);
    // La tarjeta dice el humo y el porqué.
    const o = vistaOf(sim)!.objeto(OBJ_CARBONERA)!;
    const t = vistaOf(sim)!.tarjetaEn(o.pos)!;
    expect(t.titulo).toBe("Carbonera");
    expect(t.texto.length).toBeGreaterThan(10);
  }, 120_000);

  it("la carbonera sin cuidar echa humo negro y arde entera, con su causa", () => {
    const sim = nueva(2026, "caotico");
    armar(sim, [...BASE, "carbon_lena"]);
    const mo = metalOf(sim)!;
    // Nadie la cuida: el trabajo no hace nada.
    const job = mo.st.jobs.custom[JOB_CARBONERA]!;
    mo.st.jobs.custom[JOB_CARBONERA] = { ...job, complete: () => {} };
    const oidos: EventoEdad[] = [];
    oirEdades(sim, (e) => oidos.push(e));
    correr(sim, 8);
    const negro = oidos.find((e) => e.k === "carbonera:sin_cuidar");
    const ardio = oidos.find((e) => e.k === "carbonera:ardio");
    expect(negro).toBeDefined();
    expect(ardio).toBeDefined();
    expect(ardio!.tick).toBeGreaterThan(negro!.tick);
    expect(ardio!.causa).toMatch(/horas/);
  }, 120_000);

  it("funde cobre con su carta y su humo; sin estaño el bronce no sirve todavía; con estaño sale el pico de bronce", () => {
    const sim = nueva();
    armar(sim, [...BASE, ...BRONCE, "bronce"]);
    const mo = metalOf(sim)!;
    mo.lenaDormida = 20;
    const s = saberOf(sim)!;
    // Sin estaño: "no sirve todavía", con la causa en su vista y una carta.
    const v = s.views().known.find((k) => k.id === "bronce")!;
    expect(v.noSirve).toMatch(/estaño/);
    expect(sim.cards.some((c) => c.source === "saber:nosirve:bronce" && /estaño/.test(c.cause ?? ""))).toBe(true);
    expect(v.taller).toBeUndefined(); // el bronce es de oficio
    expect(s.views().known.find((k) => k.id === "carbon_lena")!.taller).toBe(true);
    let cartaVista = false;
    correr(sim, 3, (x) => {
      if (x.cards.some((c) => c.source === "metal:fundicion")) cartaVista = true;
    });
    expect(cartaVista).toBe(true);
    expect(vistaOf(sim)!.objeto(OBJ_HORNO_FUNDIR)).toBeDefined();
    expect(mo.tandas).toBeGreaterThan(0);
    expect(vistaOf(sim)!.objeto(OBJ_ESCORIAL)).toBeDefined();
    // Llega estaño: la próxima tanda es de bronce y la herramienta sale de bronce.
    sim.apply({ type: "metal", op: "estano", n: 4 });
    mo.lingotes.cobre = 0;
    // Con estaño sirve: se mira justo después de la primera tanda de bronce, mientras queda estaño (si la fundición lo
    // gasta todo en los tres días, sin estaño el bronce vuelve a decir lo que falta; eso es otra pregunta).
    let conEstano: { estano: number; noSirve: string | undefined } | null = null;
    correr(sim, 3, () => {
      mo.lenaDormida = Math.max(mo.lenaDormida, 4);
      if (!conEstano && mo.estanoUsado > 0) conEstano = { estano: mo.estano(), noSirve: s.views().known.find((k) => k.id === "bronce")!.noSirve };
    });
    expect(conEstano).not.toBeNull();
    expect(conEstano!.estano).toBeGreaterThanOrEqual(1);
    expect(conEstano!.noSirve).toBeUndefined();
    expect(mo.lingotes.bronce + (elaboracionOf(sim)!.n > 0 ? 1 : 0)).toBeGreaterThan(0);
    const el = elaboracionOf(sim)!;
    mo.lingotes.bronce = Math.max(1, mo.lingotes.bronce);
    const mat = el.metal!.tomar(Forma.Pico);
    expect(mat).toBe(MAT_BRONCE);
    const k = el.nueva(Forma.Pico, mat, 1, null, 0, 0, -1);
    const kp = el.nueva(Forma.Pico, 0, 1, null, 0, 0, -1);
    expect(el.max[k]).toBeGreaterThan(el.max[kp]);
    const pv = el.piezaVista(k)!;
    expect(pv.extra).toMatch(/bronce/);
    expect(pv.extra).toMatch(/dura más que la piedra/);
    expect(MATERIALES[MAT_BRONCE].dura).toBeGreaterThan(MATERIALES[0].dura);
    // Sin estaño y con lingotes de bronce, lo que diga que falta va en palabras de pantalla ("estaño", no la clave).
    mo.estanoUsado = mo.estanoTraido + (sim.mined[Mat.Estano] ?? 0);
    mo.lingotes.bronce = 1;
    expect(mo.estano()).toBe(0);
    const causa = s.sirveCausa("bronce");
    expect(causa ?? "").not.toMatch(/estano/);
  }, 180_000);

  it("guardar y seguir es igual a no guardar con el metal andando", () => {
    const c: ResumeCase = {
      sim: { w: 64, h: 64, d: 4, seed: 7, colonists: 10 },
      setup: (sim) => {
        // El primer día corre sin nada; el metal se arma en el tick 0 para que la copia lo herede al cargar.
        armar(sim, [...BASE, ...BRONCE]);
      },
      daily: (sim) => {
        for (const card of sim.cards) if (card.source === "metal:fundicion") sim.apply({ type: "choose", card: card.id, option: 0 });
        const sa = stoneAgeOf(sim);
        if (sa && sa.fuel < 30) sa.fuel = 60;
      },
      ticks: 5 * TICKS_PER_DAY,
      saves: [TICKS_PER_DAY + 7, 3 * TICKS_PER_DAY + 333],
      every: 25,
    };
    const r = checkSaveResume(c);
    expect(r.diverged).toBeNull();
    expect(r.reference.saveHooks.has(METAL_BLOB)).toBe(true);
  }, 240_000);

  it("la carbonera se aprende ayudando (taller), no de maestro y aprendiz", () => {
    const sim = nueva(11);
    armar(sim, BASE);
    const s = saberOf(sim)!;
    const ag = sim.agents;
    const p0 = ag.nameId[0];
    s.darSaber(p0, IDX.get("carbon_lena")!);
    s.run();
    const mo = metalOf(sim)!;
    let ayudas = 0;
    correr(sim, 10, () => {
      for (let a = 0; a < ag.count; a++) ayudas = Math.max(ayudas, s.ayudasDe(ag.nameId[a], "carbon_lena"));
    });
    const ps = mo.portadores("carbon_lena");
    expect(ayudas > 0 || ps.length > 1).toBe(true);
    // Nadie lo aprende como aprendiz de una línea de enseñanza.
    expect(s.views().known.find((k) => k.id === "carbon_lena")!.learners.length).toBe(0);
  }, 120_000);

  it("cuesta poco por tick", () => {
    const sim = nueva(99);
    armar(sim, [...BASE, ...BRONCE]);
    const mo = metalOf(sim)!;
    let ms = 0;
    const h = mo.hora.bind(mo);
    const d = mo.dia.bind(mo);
    mo.hora = () => {
      const t0 = performance.now();
      h();
      ms += performance.now() - t0;
    };
    mo.dia = () => {
      const t0 = performance.now();
      d();
      ms += performance.now() - t0;
    };
    const ticks = 4 * TICKS_PER_DAY;
    correr(sim, 4);
    expect(ms / ticks).toBeLessThan(perfLimit(0.02, 5));
  }, 120_000);
  it("con 10c, lo escrito que se pierde queda dormido: la carta no dice «a mitad de esfuerzo» y la ficha lo nombra", () => {
    const sim = nueva(5);
    armar(sim, [...BASE, ...BRONCE, "bronce"]);
    const s = saberOf(sim)!;
    // El gancho de 10c tal como lo registra (aquí, solo para el bronce).
    ganchosEdades(sim).saber.push({ sirve: () => null, dormido: (id) => id === "bronce" });
    const d = IDX.get("bronce")!;
    s.lose(d, false);
    const carta = sim.cards.find((c) => c.source === "saber:perdido:bronce")!;
    expect(carta.text).toMatch(/dormido en su tablilla/);
    expect(carta.text).not.toMatch(/mitad de esfuerzo/);
    expect(s.views().known.find((k) => k.id === "bronce")?.riskText).toMatch(/^Dormido en su tablilla/);
    // Sin el gancho, como siempre.
    const d2 = IDX.get("cobre_frio")!;
    s.lose(d2, false);
    expect(sim.cards.find((c) => c.source === "saber:perdido:cobre_frio")!.text).toMatch(/mitad de esfuerzo|recordarlo costará menos/);
  });
});
