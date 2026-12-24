/**
 * Fase 10, tramo 10a, solo con `?demo=metal` (demoMetal() en la consola, después de fundar): pone a mano la era del
 * Bronce (el paso de era espera su revisión), da a todos lo que hace falta para la carbonera y la fundición, enciende
 * una carbonera (gris; "azul": lista para abrir; "negro": sin cuidar) y levanta el horno con su fuelle. Sin estaño:
 * el bronce sale en el saber como "no sirve todavía". No es parte del juego: cambia la partida. Devuelve dónde mirar.
 */
import type { Sim } from "../core/sim";
import { Tile } from "../core/map";
import { Mat } from "../core/materials";
import { Activity, Tier } from "../core/agents";
import { erasOf } from "../core/eras";
import { saberOf } from "../core/saber";
import { stoneAgeOf } from "../core/systems/stoneage";
import { vistaOf } from "../core/systems/vista";
import { metalOf } from "../core/metal";
import { carboneraDia, carboneraHora } from "../core/metal/carbonera";
import { fundirElegir } from "../core/metal/fundir";
import { DESCUBRIMIENTOS } from "../content/saber";

const DAR = ["fuego", "galeria", "brasa_dormida", "piedra_pulida", "corral", "horno", "carbon_lena", "fuego_roca", "cobre_frio", "fuelle", "fundicion", "bronce"];

export function demoMetal(sim: Sim, caso = ""): { look: [number, number, number] | null; dice: string } {
  const mo = metalOf(sim);
  const s = saberOf(sim);
  const sa = stoneAgeOf(sim);
  const vi = vistaOf(sim);
  if (!mo || !s || !sa || !vi) return { look: null, dice: "Sin metal: funda una colonia primero." };
  const e = erasOf(sim);
  if (e) e.st.era = 2;
  const ag = sim.agents;
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
    for (const id of DAR) {
      const d = DESCUBRIMIENTOS.findIndex((x) => x.id === id);
      if (d >= 0) s.darSaber(ag.nameId[a], d);
    }
  }
  s.run(); // una vuelta entera: lo dado cuenta con sus portadores (si no, el cierre del día lo da por perdido)
  sa.fuel = Math.max(sa.fuel, 60);
  sim.mined[Mat.Cobre] += 10;
  if (vi.hogueraVieja() < 0) {
    const i = ag.pos[0];
    sim.map.setTile(i, Tile.Hearth);
    sa.hearthPos.push(i);
    sa.hearthFuel.push(100_000);
  }
  mo.activar();
  if (!mo.carb.length) carboneraDia(mo);
  const c = mo.carb[0];
  const now = sim.tick;
  if (c) {
    c.inicio = now - (caso === "azul" ? 73 : 30) * 50;
    if (caso === "negro") c.cuidadaHasta = now - 13 * 50;
    carboneraHora(mo);
  }
  if (mo.horno < 0) fundirElegir(mo, 0);
  const m = sim.map;
  const at = (i: number) => (i >= 0 ? `(${m.xOf(i)}, ${m.yOf(i)}, ${m.zOf(i)})` : "—");
  const look: [number, number, number] | null = c ? [m.xOf(c.i), m.yOf(c.i), m.zOf(c.i)] : null;
  return { look, dice: `Bronce a mano: carbonera ${at(c?.i ?? -1)}, horno ${at(mo.horno)}.` };
}
