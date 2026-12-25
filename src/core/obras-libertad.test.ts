/**
 * Autonomía, tramo 7: "Máxima libertad en las dos primeras eras" (docs/diseno.md, "Enanos que trabajan solos
 * (autonomía)"; decisiones "Autonomía, tramo 7" y "Lo bonito desde Hacen mucho" del 2026-12-25 en docs/decisiones.md).
 * Lo que se comprueba, en partidas cortas y deterministas:
 *  - el ajuste acepta el valor 3 (Máxima libertad), se guarda y carga; los de antes cargan igual;
 *  - en Máxima libertad no hay carta: la obra se elige sola y, la grande, con un día de aviso y su fantasma;
 *  - lo que embellece (caminos, plaza, casas) sale desde Hacen mucho; el muro, solo en Máxima libertad;
 *  - ningún muro de una obra encierra a nadie (`cortaria`, mapa armado) ni marca sobre lo tuyo;
 *  - guardar y seguir es igual a no guardar, con muros y aviso en el bloque.
 */
import { describe, it, expect } from "vitest";
import { Sim } from "./sim";
import { registerSystems } from "./systems";
import { obrasOf } from "./systems/obras";
import { partidaNueva } from "./systems/autonomia";
import { obrasGrandesOf } from "./systems/obras-grandes";
import { stateHash } from "./hash";
import { saveSim, loadSim } from "./save";
import { TICKS_PER_DAY } from "./calendar";
import { newWorldChoice, siteAt } from "./world";
import { historiaDe, conRuinas } from "./historia";
import { REAL_SITE } from "./testing/estrategia";
import { Autonomia } from "../content/obras";
import { Tile, Mark } from "./map";
import { ocurrenciasOf } from "./systems/ocurrencias";

const dias = (sim: Sim, n: number) => {
  for (let i = 0; i < n * TICKS_PER_DAY; i++) sim.step();
};

function partida(seed: number, nivel: number): Sim {
  const ch = newWorldChoice(seed);
  const sg = ch.suggestions[seed % ch.suggestions.length];
  const sim = new Sim({ ...REAL_SITE, seed, site: conRuinas(siteAt(ch.world, sg.x, sg.y), historiaDe(ch.world)) });
  registerSystems(sim, { dificultad: "clasico" });
  partidaNueva(sim);
  obrasOf(sim)!.setAutonomia(nivel);
  return sim;
}

describe("autonomía, tramo 7: Máxima libertad", () => {
  it("el ajuste acepta Máxima libertad y lo guarda; nada pasa de 3", () => {
    const sim = partida(4, Autonomia.Libertad);
    expect(obrasOf(sim)!.autonomia).toBe(Autonomia.Libertad);
    obrasOf(sim)!.setAutonomia(4);
    expect(obrasOf(sim)!.autonomia).toBe(Autonomia.Libertad);
    dias(sim, 1);
    const b = loadSim(saveSim(sim));
    registerSystems(b, { dificultad: "clasico" });
    expect(obrasOf(b)!.autonomia).toBe(Autonomia.Libertad);
    expect(stateHash(b)).toBe(stateHash(sim));
  }, 60_000);

  it("sin carta: eligen solos, la grande con un día de aviso y su fantasma; nunca sobre lo tuyo", () => {
    const sim = partida(4, Autonomia.Libertad);
    const og = obrasGrandesOf(sim)!;
    let aviso = false,
      fantasma = false,
      grande = false,
      delJugador = 0,
      carta = false;
    const out: number[] = [];
    // Hasta ver todo (el primer año como mucho): la grande espera a que haya piedra y manos.
    for (let d = 0; d < 60 && !(aviso && fantasma && grande); d++) {
      dias(sim, 1);
      if (sim.cards.some((c) => c.source === "obra-larga:carta")) carta = true;
      for (const o of og.obras) {
        if (o.aviso > sim.tick) aviso = true;
        if (o.def === "muro_piedra" || o.def === "templo") grande = true;
        for (const i of o.marcadas) if (sim.map.marcaDelJugador(i)) delJugador++;
      }
      for (let z = 0; z < 3 && !fantasma; z++) {
        out.length = 0;
        og.fantasma(z, out);
        if (out.length) fantasma = true;
      }
    }
    expect(carta).toBe(false);
    expect(aviso).toBe(true);
    expect(fantasma).toBe(true);
    expect(grande).toBe(true);
    expect(delJugador).toBe(0);
    // Lo que embellece salió sin tocar nada.
    expect([...og.cuantas.keys()].some((k) => k === "caminos" || k === "plaza" || k === "casa")).toBe(true);
  }, 120_000);

  it("en Hacen mucho nunca abren el muro, la muralla ni el templo", () => {
    const sim = partida(4, Autonomia.Mucho);
    const og = obrasGrandesOf(sim)!;
    for (let d = 0; d < 40; d++) {
      dias(sim, 1);
      for (const o of og.obras) expect(["muro_piedra", "muralla", "templo"]).not.toContain(o.def);
    }
  }, 120_000);

  it("la torre y el monumento: los pide alguien con carácter (ocurrencias, tramo 8), solo en Máxima libertad", () => {
    const sim = partida(4, Autonomia.Libertad);
    const og = obrasGrandesOf(sim)!;
    const oc = ocurrenciasOf(sim)!;
    expect(oc.motorObras).not.toBeNull();
    expect(oc.motorPuede).not.toBeNull();
    // El motor la toma cuando hay manos (sin hambre ni sed, con lugar en el cupo) y sitio arriba.
    const p = og.adultos()[0];
    let tomo = false;
    for (let d = 0; d < 60 && !tomo; d++) {
      dias(sim, 1);
      tomo = og.puedePedir("torre") && oc.motorObras!({ id: "torre", p, motivo: "miedo" });
    }
    expect(tomo).toBe(true);
    const o = og.obras.find((x) => x.def === "torre")!;
    expect(o.quien).toBe(p);
    expect(o.muros.length).toBe(4);
    // Ya abierta, no se pide otra; nunca desde la estación (solo pedida).
    expect(og.puedePedir("torre")).toBe(false);
    const mucho = partida(4, Autonomia.Mucho);
    dias(mucho, 20);
    expect(obrasGrandesOf(mucho)!.puedePedir("monumento")).toBe(false);
    expect(obrasGrandesOf(mucho)!.pedirObra("monumento", obrasGrandesOf(mucho)!.adultos()[0], "orgullo")).toBe(false);
  }, 120_000);

  it("cortaria: un muro que cerraría un bolsón chico no se levanta; en campo abierto, sí", () => {
    const sim = partida(4, Autonomia.Libertad);
    const og = obrasGrandesOf(sim)!;
    const m = sim.map;
    // Un rincón de 3 × 3 libre rodeado de roca, salvo una boca: tapar la boca lo cerraría.
    const z = 0;
    const cx = 20,
      cy = 20;
    for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) m.setTile(m.idx(x, y, z), Tile.Rock);
    for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) m.setTile(m.idx(x, y, z), Tile.Open);
    const boca = m.idx(cx + 2, cy, z);
    m.setTile(boca, Tile.Open);
    m.setTile(m.idx(cx + 3, cy, z), Tile.Open);
    expect(og.cortaria(boca)).toBe(true);
    // Abierto a los dos lados de un claro: tapar una casilla no aparta a nadie.
    m.setTile(m.idx(cx + 3, cy - 1, z), Tile.Open);
    m.setTile(m.idx(cx + 3, cy + 1, z), Tile.Open);
    m.setTile(m.idx(cx + 4, cy - 1, z), Tile.Open);
    m.setTile(m.idx(cx + 4, cy + 1, z), Tile.Open);
    m.setTile(m.idx(cx + 4, cy, z), Tile.Open);
    expect(og.cortaria(m.idx(cx + 4, cy - 1, z))).toBe(false);
    // Una casilla ya marcada para muro entre dos rocas: si el muro de al lado la deja sin vecina libre, no va (quien
    // esté parado ahí quedaría encerrado; la prueba de 20 partidas lo vio).
    const qx = 40,
      qy = 40;
    for (let y = qy - 3; y <= qy + 3; y++) for (let x = qx - 2; x <= qx + 2; x++) m.setTile(m.idx(x, y, z), Tile.Rock);
    for (let y = qy - 3; y <= qy + 3; y++) m.setTile(m.idx(qx, y, z), Tile.Open);
    m.setTile(m.idx(qx, qy + 1, z), Tile.Rock);
    m.setMark(m.idx(qx, qy, z), Mark.Muro);
    expect(og.cortaria(m.idx(qx, qy - 1, z))).toBe(true);
  }, 60_000);

  it("guardar y seguir es igual a no guardar, con muros y aviso en el bloque", () => {
    const a = partida(4, Autonomia.Libertad);
    const og = obrasGrandesOf(a)!;
    let d = 0;
    while (d < 60 && !og.obras.some((o) => o.muros.length > 0)) {
      dias(a, 1);
      d++;
    }
    expect(og.obras.some((o) => o.muros.length > 0)).toBe(true);
    for (let i = 0; i < 377; i++) a.step();
    const b = loadSim(saveSim(a));
    registerSystems(b, { dificultad: "clasico" });
    expect(stateHash(b)).toBe(stateHash(a));
    dias(a, 2);
    dias(b, 2);
    expect(stateHash(b)).toBe(stateHash(a));
  }, 120_000);
});
