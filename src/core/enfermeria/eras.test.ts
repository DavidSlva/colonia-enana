/**
 * Tramo E6 de "Enfermería y zonas": la enfermería por era (enfermeria/eras.ts). Cuchillo limpio (sacar la punta y la
 * carta de cortar para salvar, E9), la sangría y su desmentida, la pata de roble; y, con sus saberes dados mientras su
 * era no exista, la mano de bronce, la casa de curar y el libro del que cura. Guardar y seguir, determinismo y que sin
 * E6 en juego nada cambia.
 */
import { obrasOf } from "../systems/obras";
import { describe, expect, it } from "vitest";
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { eventsOf } from "../events";
import { injure } from "../events/effects";
import { TICKS_PER_DAY } from "../calendar";
import { stateHash } from "../hash";
import { checkSaveResume, type ResumeCase } from "../testing/guardado";
import { SKILL_MEDICINA, SKILL_ARTESANIA } from "../systems/worktypes";
import { stoneAgeOf } from "../systems/stoneage";
import { People } from "../people";
import { saberOf } from "../saber";
import { erasOf } from "../eras";
import { metalOf } from "../metal";
import { DANGER_SOURCES } from "../autopause";
import { dificultadDe } from "../../content/dificultad";
import { DESCUBRIMIENTOS, FUERA_DE_HISTORIA, SABER_FUTURO } from "../../content/saber";
import { IDS_SABER_ERAS } from "../../content/saber-eras";
import { E6, SABER_CURAR_BRONCE } from "../../content/enfermeria";
import { enfermeriaOf, parseEnfermeriaBlob } from ".";
import { PUNTOS } from "./api";
import { amputarRiesgo, conCuchillo, enPierna, secuelasConProtesis, SEC_PATA, SEC_MANO_BRONCE } from "./tratar";
import { darE6, erasE6Of } from "./eras";

const DIA = TICKS_PER_DAY;
const DIAS_RED = 7;
const idx = (id: string) => DESCUBRIMIENTOS.findIndex((d) => d.id === id);

function partida(seed = 2026, opts?: Parameters<typeof registerSystems>[1]): Sim {
  const sim = new Sim({ w: 32, h: 32, d: 3, seed, colonists: 6 });
  registerSystems(sim, opts);
  return sim;
}
const correr = (sim: Sim, ticks: number) => {
  for (let t = 0; t < ticks; t++) sim.step();
};
/** Curandero (medicina alta) en el colono `a`, que sabe los saberes `ids`. */
function curandero(sim: Sim, a: number, ids: string[], xp = 20000): number {
  const p = sim.agents.nameId[a];
  (sim.people as People).addXp(p, SKILL_MEDICINA, xp);
  for (const id of ids) saberOf(sim)!.darSaber(p, idx(id));
  saberOf(sim)!.recount(); // que la cuenta del día lo vea (si no, al cerrar el día se olvida)
  return p;
}
/** Hiere a `p` y le adelanta la fiebre (la herida se complica en la próxima vuelta de las heridas). */
function conFiebre(sim: Sim, p: number, origen: string, clase?: Parameters<typeof injure>[4]): void {
  const ev = eventsOf(sim)!;
  injure(ev.ctx, p, true, origen, clase);
  ev.state.injuries.get(p)!.w = sim.tick + 1;
}
function hastaFiebre(sim: Sim, p: number): void {
  const inj = eventsOf(sim)!.state.injuries;
  for (let t = 0; t < DIA && inj.get(p)?.f === undefined; t++) sim.step();
  expect(inj.get(p)?.f).toBeDefined();
}

describe("E6 · contenido", () => {
  it("los de curar del Bronce salieron de SABER_FUTURO al final de DESCUBRIMIENTOS; los de las eras 4 a 6 siguen allí", () => {
    for (const d of SABER_CURAR_BRONCE) {
      const k = idx(d.id);
      expect(k, d.id).toBeGreaterThan(0);
      expect(DESCUBRIMIENTOS[k].era).toBe("bronce_runas");
      expect(DESCUBRIMIENTOS[k].ensena).toBe("oficio");
      expect(SABER_FUTURO.some((s) => s.id === d.id), d.id).toBe(false);
      expect(FUERA_DE_HISTORIA.has(d.id)).toBe(true);
    }
    // Eras jugables (2026-12-25): después de ellos van los de las eras 4 a 9 (content/saber-eras.ts).
    const fin = DESCUBRIMIENTOS.length - IDS_SABER_ERAS.length;
    expect(DESCUBRIMIENTOS.slice(fin - SABER_CURAR_BRONCE.length, fin).map((d) => d.id)).toEqual(SABER_CURAR_BRONCE.map((d) => d.id));
    expect(DESCUBRIMIENTOS[idx("sangria")].rare).toBe(true);
    for (const id of ["mano_bronce", "casa_curar", "libro_cura"]) {
      expect(SABER_FUTURO.some((s) => s.id === id), id).toBe(true);
      expect(idx(id), id).toBe(-1);
    }
    expect(DANGER_SOURCES.has("enfermeria:amputar")).toBe(true);
  });

  it("se indagan solo en el Bronce (en el Asentamiento no, aunque se sepa lo de antes)", () => {
    const sim = partida();
    const s = saberOf(sim)!;
    const p = sim.agents.nameId[0];
    for (const id of ["agua_hervida", "fundicion", "hierba_herida", "rito", "carpinteria", "barro", "piedra_tallada"]) s.darSaber(p, idx(id));
    const eras = erasOf(sim)!;
    eras.st.era = 1;
    for (const id of ["cuchillo_limpio", "sangria", "pata_roble"]) expect(s.available(idx(id)), id).toBe(false);
    eras.st.era = 2;
    for (const id of ["cuchillo_limpio", "sangria", "pata_roble"]) expect(s.available(idx(id)), id).toBe(true);
    // La desmentida pide además tres sangrados muertos.
    s.darSaber(p, idx("sangria"));
    expect(s.available(idx("sangre_no_se_saca"))).toBe(false);
  });

  it("las cuentas puras: sacar, pierna o brazo, el riesgo del corte y las prótesis en la vista", () => {
    const el = conCuchillo({ saber: PUNTOS.saberSolo, remedio: 0, trat: ["lavar", "apretar"], noSupo: "faltó quien supiera sacarla" });
    expect(el.saber).toBe(PUNTOS.saber);
    expect(el.trat).toContain("sacar");
    expect(el.noSupo).toBe("");
    expect(enPierna("mordida", 3)).toBe(1);
    expect(enPierna("golpe", 3)).toBe(-1);
    expect(enPierna(null, 3)).toBe(-1);
    expect(enPierna("corte", 3)).toBe(0);
    expect([0, 1]).toContain(enPierna("hueso", 3));
    expect(amputarRiesgo(0)).toBe(E6.ampBase);
    expect(amputarRiesgo(80)).toBe(E6.ampBase - Math.floor((80 * E6.ampAtencion) / 100));
    expect(amputarRiesgo(100)).toBeGreaterThanOrEqual(E6.ampPiso);
    expect(secuelasConProtesis([4, 0, 7, 3], new Map([[4, SEC_PATA], [9, SEC_MANO_BRONCE]]))).toEqual([4, SEC_PATA, 7, 3, 9, SEC_MANO_BRONCE]);
  });
});

describe("E6 · cuchillo limpio", () => {
  it("quien lo sabe saca la punta clavada: los 15 de saber y \"sacó la punta\"", () => {
    const sim = partida();
    correr(sim, DIAS_RED * DIA);
    const c = curandero(sim, 1, ["agua_hervida", "cuchillo_limpio"]);
    const e = enfermeriaOf(sim)!;
    const p = sim.agents.nameId[0];
    injure(eventsOf(sim)!.ctx, p, true, "Le clavaron una flecha.", "punta");
    for (let t = 0; t < 2 * DIA && !e.atencion(p); t++) sim.step();
    const a = e.atencion(p)!;
    expect(a.quien).toBe(c);
    expect(a.trat).toContain("sacar");
    expect(a.hecho).toContain("sacó la punta");
    expect(a.falto).not.toContain("sacar");
  }, 60_000);

  it("fiebre en una pierna que no cede: la carta de dos caminos; cortar quita la fiebre y deja la cojera (calmo: riesgo 0)", () => {
    const sim = partida();
    correr(sim, DIAS_RED * DIA);
    const c = curandero(sim, 1, ["agua_hervida", "cuchillo_limpio"]);
    const e = enfermeriaOf(sim)!;
    e.muerte.dif = () => dificultadDe("calmo");
    const p = sim.agents.nameId[0];
    conFiebre(sim, p, "Fue el ataque de un garrón.", "mordida");
    hastaFiebre(sim, p);
    const f0 = eventsOf(sim)!.state.injuries.get(p)!.f!;
    for (let t = 0; t < E6.ampEsperaHoras * (DIA / 24) + 120 && !sim.cards.some((k) => k.source === "enfermeria:amputar"); t++) sim.step();
    const card = sim.cards.find((k) => k.source === "enfermeria:amputar")!;
    expect(card, "llega la carta").toBeTruthy();
    expect(sim.tick - f0).toBeGreaterThanOrEqual(E6.ampEsperaHoras * (DIA / 24));
    expect(card.title).toContain("pierna");
    expect(card.text).toContain("0 de cada 100");
    expect(card.options).toEqual(["Cortar", "No cortar"]);
    sim.apply({ type: "choose", card: card.id, option: 0 });
    const i = eventsOf(sim)!.state.injuries.get(p)!;
    expect(i.f).toBeUndefined();
    expect(e.e2.secuelaDePersona(p)?.k).toBe("cojera");
    expect(erasE6Of(sim)!.cortes[0]).toMatchObject({ p, pierna: 1, quien: c });
    expect(sim.cronica?.facts({ prefijo: "enfermeria:amputar" }).length ?? 0).toBeGreaterThan(0);
    // No vuelve a preguntar por la misma herida.
    correr(sim, DIA);
    expect(sim.cards.some((k) => k.source === "enfermeria:amputar")).toBe(false);
  }, 60_000);

  it("donde la desatención mata, la carta dice el riesgo de cada camino; \"No cortar\" deja la fiebre; si la fiebre pasa, la carta se va", () => {
    const sim = partida(7);
    correr(sim, DIAS_RED * DIA);
    curandero(sim, 1, ["agua_hervida", "cuchillo_limpio"]);
    const e = enfermeriaOf(sim)!;
    e.muerte.dif = () => ({ ...dificultadDe("clasico"), muerteDesatencion: true });
    const ev = eventsOf(sim)!;
    const p = sim.agents.nameId[0];
    const q = sim.agents.nameId[2];
    conFiebre(sim, p, "Fue el ataque de un garrón.", "mordida");
    conFiebre(sim, q, "Fue el ataque de un garrón.", "mordida");
    hastaFiebre(sim, p);
    hastaFiebre(sim, q);
    for (let t = 0; t < DIA && sim.cards.filter((k) => k.source === "enfermeria:amputar").length < 2; t++) sim.step();
    const cartas = sim.cards.filter((k) => k.source === "enfermeria:amputar");
    expect(cartas.length).toBe(2);
    for (const k of cartas) expect(k.text).toMatch(/Si se corta: [1-9]\d* de cada 100/);
    const kp = cartas.find((k) => k.personId === p)!;
    sim.apply({ type: "choose", card: kp.id, option: 1 });
    expect(ev.state.injuries.get(p)!.f).toBeDefined();
    expect(erasE6Of(sim)!.amp.find((a) => a.p === p)!.dec).toBe(2);
    // La fiebre de q termina sin respuesta: la carta ya no tiene sentido y se va.
    const iq = ev.state.injuries.get(q)!;
    delete iq.f;
    delete iq.w;
    correr(sim, 120);
    expect(sim.cards.some((k) => k.source === "enfermeria:amputar" && k.personId === q)).toBe(false);
  }, 60_000);

  it("un golpe en la cabeza nunca trae la carta; sin el saber tampoco", () => {
    const sim = partida();
    correr(sim, DIAS_RED * DIA);
    curandero(sim, 1, ["agua_hervida"]);
    const p = sim.agents.nameId[0];
    const q = sim.agents.nameId[2];
    conFiebre(sim, p, "Le cayó una piedra.", "golpe");
    conFiebre(sim, q, "Fue el ataque de un garrón.", "mordida");
    correr(sim, DIA + DIA / 2);
    expect(sim.cards.some((k) => k.source === "enfermeria:amputar")).toBe(false);
    saberOf(sim)!.darSaber(sim.agents.nameId[1], idx("cuchillo_limpio"));
    saberOf(sim)!.recount();
    correr(sim, 120);
    expect(sim.cards.filter((k) => k.source === "enfermeria:amputar").map((k) => k.personId)).not.toContain(p);
  }, 60_000);
});

describe("E6 · la sangría y su desmentida", () => {
  it("quien cree en la sangría sangra al febril: un grado menos de atención; tres sangrados muertos abren la desmentida", () => {
    const sim = partida();
    correr(sim, DIAS_RED * DIA);
    erasOf(sim)!.st.era = 2;
    const c = curandero(sim, 1, ["hierba_herida", "rito", "sangria"]);
    const e = enfermeriaOf(sim)!;
    const e6 = erasE6Of(sim)!;
    const p = sim.agents.nameId[0];
    conFiebre(sim, p, "Lo hirió un hacha.", "corte");
    hastaFiebre(sim, p);
    const ev = eventsOf(sim)!;
    for (let t = 0; t < DIA && !e.atencion(p)?.trat?.includes("sangrar"); t++) sim.step();
    const a = e.atencion(p)!;
    expect(a.quien).toBe(c);
    expect(a.trat).toContain("sangrar");
    expect(a.hecho).toContain("sangró");
    expect(e.rec.get(p)!.qf).toBe(a.puntos);
    expect(e6.sang.has(p)).toBe(true);
    // Muere un sangrado: entra en la cuenta.
    const ap = (sim.people as People).agentOf[p];
    ev.state.injuries.delete(p);
    ev.ctx.hooks.kill!(ap, "sus heridas", "La fiebre no cedió.");
    correr(sim, 120);
    expect(e6.muertos).toEqual([p]);
    expect(e6.sang.has(p)).toBe(false);
    // Con tres y un curandero de mano larga (medicina 6), se abre "La sangre no se saca".
    e6.muertos.push(sim.agents.nameId[4], sim.agents.nameId[5]);
    expect((sim.people as People).skillLevel(c, SKILL_MEDICINA)).toBeGreaterThanOrEqual(E6.desmentidaMedicina);
    correr(sim, 120);
    expect(e6.abierta).toBe(1);
    expect(saberOf(sim)!.exponer("sangre_no_se_saca", 0, "")).toBe("adelanta"); // su línea ya está abierta
    // Sabida: la crónica dice quién la desmintió y nadie vuelve a sangrar.
    saberOf(sim)!.darSaber(c, idx("sangre_no_se_saca"));
    saberOf(sim)!.recount();
    correr(sim, 120);
    expect(e6.des).toBe(c);
    expect(sim.cards.some((k) => k.source === "enfermeria:desmentida")).toBe(true);
    expect(sim.cronica?.facts({ prefijo: "enfermeria:desmentida" }).length ?? 0).toBe(1);
    const q = sim.agents.nameId[2];
    conFiebre(sim, q, "Lo hirió un hacha.", "corte");
    hastaFiebre(sim, q);
    for (let t = 0; t < DIA && !e.atencion(q); t++) sim.step();
    expect(e.atencion(q)!.trat).not.toContain("sangrar");
  }, 120_000);
});

describe("E6 · prótesis, casa de curar y libro", () => {
  it("el cojo recibe su pata de roble y anda sin muleta (se ve)", () => {
    const sim = partida();
    // Caos en tres (2026-12-25): la colonia pide sola la primera hoguera. Esta prueba es de antes y su partida no tenía
    // fuego: el jugador le dice No (como el No de la carta, sin vencer en la prueba). Ni topes ni semilla cambian.
    obrasOf(sim)!.hogNo = 2_000_000_000;
    correr(sim, DIAS_RED * DIA);
    const e = enfermeriaOf(sim)!;
    const p = sim.agents.nameId[0];
    e.e2.secs.push({ p, k: "cojera", dia: 1, mu: -1 });
    const t = sim.agents.nameId[1];
    (sim.people as People).addXp(t, SKILL_ARTESANIA, 5000);
    saberOf(sim)!.darSaber(t, idx("pata_roble"));
    saberOf(sim)!.recount();
    stoneAgeOf(sim)!.fuel += 10;
    correr(sim, DIA + 10);
    const e6 = erasE6Of(sim)!;
    expect(e6.patas.get(p)?.autor).toBe(t);
    const ap = (sim.people as People).agentOf[p];
    expect(e.vista().secuelas).toEqual([ap, SEC_PATA]);
    expect(sim.cronica?.facts({ prefijo: "enfermeria:pata" }).length ?? 0).toBe(1);
  }, 60_000);

  it("la mano de bronce (Hierro, dada): la cuela quien sabe fundir, de un lingote de bronce", () => {
    const sim = partida();
    // Caos en tres (2026-12-25): la colonia pide sola la primera hoguera. Esta prueba es de antes y su partida no tenía
    // fuego: el jugador le dice No (como el No de la carta, sin vencer en la prueba). Ni topes ni semilla cambian.
    obrasOf(sim)!.hogNo = 2_000_000_000;
    correr(sim, DIAS_RED * DIA);
    const e = enfermeriaOf(sim)!;
    const p = sim.agents.nameId[0];
    e.e2.secs.push({ p, k: "mano", dia: 1, mu: -1 });
    saberOf(sim)!.darSaber(sim.agents.nameId[1], idx("fundicion"));
    saberOf(sim)!.recount();
    const mo = metalOf(sim)!;
    correr(sim, DIA + 10);
    expect(erasE6Of(sim)!.manos.size).toBe(0); // sin el saber, nada
    darE6(sim, ["mano_bronce"]);
    correr(sim, DIA + 10);
    expect(erasE6Of(sim)!.manos.size).toBe(0); // sin bronce guardado, tampoco
    mo.lingotes.bronce = 2;
    correr(sim, DIA + 10);
    expect(erasE6Of(sim)!.manos.get(p)?.autor).toBe(sim.agents.nameId[1]);
    expect(mo.lingotes.bronce).toBe(1);
    expect(e.vista().secuelas).toEqual([(sim.people as People).agentOf[p], SEC_MANO_BRONCE]);
  }, 60_000);

  it("la casa de curar (Gremios, dada): jabón de ceniza y grasa, +5 de remedio y más camas", () => {
    const sim = partida();
    correr(sim, DIAS_RED * DIA);
    const sa = stoneAgeOf(sim)!;
    sa.fuel += 10;
    sa.cooked += 10;
    const e6 = darE6(sim, ["casa_curar"]);
    expect(e6.enanosPorCama(15)).toBe(E6.enanosPorCama);
    correr(sim, 2 * DIA);
    expect(e6.jabon).toBeGreaterThan(0);
    const el = e6.tratar(sim.agents.nameId[1], "corte", { saber: 5, remedio: 0, trat: ["lavar"], noSupo: "" });
    expect(el.remedio).toBe(E6.jabonRemedio);
  }, 60_000);

  it("el libro del que cura (Pólvora, dado): alguien de medicina aprende un saber de curar sin maestro", () => {
    const sim = partida();
    correr(sim, DIAS_RED * DIA);
    curandero(sim, 1, ["hueso_derecho"]);
    const q = sim.agents.nameId[2];
    (sim.people as People).addXp(q, SKILL_MEDICINA, 400);
    expect((sim.people as People).skillLevel(q, SKILL_MEDICINA)).toBeGreaterThanOrEqual(1);
    const curar = ["hierba_herida", "hueso_derecho", "hilo_carne", "agua_hervida", "mirar_antes"].map(idx);
    const s = saberOf(sim)!;
    const cuenta = () => {
      let n = 0;
      for (let a = 0; a < 6; a++) for (const d of curar) if (s.has(DESCUBRIMIENTOS[d].id) && s.knows(sim.agents.nameId[a], d)) n++;
      return n;
    };
    const antes = cuenta();
    darE6(sim, ["libro_cura"]);
    // La barra guarda solo las últimas 8 líneas: se mira lo que se dijo en cada tick (con las salas equipadas hay más
    // que decir en esos días y la línea del libro puede salir antes del final; se pide lo mismo: que se dijo).
    const dicho = new Set<string>();
    for (let t = 0; t < DIA + 10; t++) {
      sim.step();
      for (const l of sim.log) dicho.add(l);
    }
    expect(cuenta()).toBe(antes + 1); // uno por cada vuelta del libro, sin maestro
    expect([...dicho].some((l) => l.includes("libro"))).toBe(true);
    expect(sim.cronica?.facts({ prefijo: "enfermeria:libro" }).length ?? 0).toBe(1);
  }, 60_000);
});

describe("E6 · guardado, determinismo y lo de antes", () => {
  it("sin E6 en juego el bloque no lleva la clave e6", () => {
    const sim = partida();
    correr(sim, DIAS_RED * DIA);
    injure(eventsOf(sim)!.ctx, sim.agents.nameId[0], true, "Lo hirió un hacha.");
    correr(sim, DIA);
    const blob = parseEnfermeriaBlob(sim.saveHooks.get("enfermeria")!());
    expect(blob.e6).toBeUndefined();
  }, 60_000);

  const caso = (ticks: number, saves: number[]): ResumeCase => ({
    sim: { w: 32, h: 32, d: 3, seed: 2026, colonists: 6 },
    setup: (sim) => {
      stoneAgeOf(sim)!.fuel += 20;
    },
    daily: (sim) => {
      const day = Math.floor(sim.tick / DIA);
      for (const c of sim.cards) if (c.source === "enfermeria:amputar") sim.apply({ type: "choose", card: c.id, option: 0 });
      if (day === DIAS_RED) {
        curandero(sim, 1, ["agua_hervida", "cuchillo_limpio", "hierba_herida", "rito", "sangria"]);
        saberOf(sim)!.darSaber(sim.agents.nameId[3], idx("pata_roble"));
        saberOf(sim)!.recount();
        darE6(sim, ["casa_curar"]);
        conFiebre(sim, sim.agents.nameId[0], "Fue el ataque de un garrón.", "mordida");
        conFiebre(sim, sim.agents.nameId[2], "Lo hirió un hacha.", "corte");
      }
    },
    ticks,
    saves,
    every: 25,
  });

  it("guardar a mitad y seguir = no guardar, con la carta, la sangría, la pata y la casa de curar", () => {
    const r = checkSaveResume(caso(13 * DIA, [DIAS_RED * DIA + 200, 8 * DIA + 333, 10 * DIA + 7]));
    expect(r.diverged).toBeNull();
    const blob = parseEnfermeriaBlob(r.reference.saveHooks.get("enfermeria")!());
    expect(blob.e6).toBeTruthy();
    expect(blob.e6!.dados).toEqual(["casa_curar"]);
  }, 240_000);

  it("determinista", () => {
    const corre = () => {
      const sim = partida(11);
      correr(sim, DIAS_RED * DIA);
      curandero(sim, 1, ["agua_hervida", "cuchillo_limpio", "hierba_herida", "rito", "sangria"]);
      conFiebre(sim, sim.agents.nameId[0], "Fue el ataque de un garrón.", "mordida");
      conFiebre(sim, sim.agents.nameId[2], "Lo hirió un hacha.", "corte");
      for (let t = 0; t < 4 * DIA; t++) {
        if (t % 60 === 0) for (const c of sim.cards) if (c.source === "enfermeria:amputar") sim.apply({ type: "choose", card: c.id, option: 0 });
        sim.step();
      }
      return sim;
    };
    expect(stateHash(corre())).toBe(stateHash(corre()));
  }, 60_000);
});
