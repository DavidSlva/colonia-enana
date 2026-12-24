/**
 * Fase 8e, tramo C2 (vista de la crianza), solo con `?demo=crianza` (demoCrianza() en la consola, después de fundar):
 * arma en el worker una crianza DE VERDAD con la API del núcleo (`crianzaOf(sim)`) para revisar el 3D y la tarjeta:
 * se sabe Amansar y Velario (sin guardar); junto al fuego, un corral con un garrón y un riscón criados (cada uno de su dueño),
 * una rumiapiedra arisca (el garrón, con dos días sin comer), un cornamusgo en doma (día 2 de 3), un bramador y un riscón sueltos (uno no se
 * deja, el otro sí); abajo del corral, una galería con una brasilla criada, una velatriz y el velario con cuatro madejas. Con
 * `caso = "sin_velario"` la velatriz espera sin velario (la tarjeta ofrece "Armar velario aquí"). No es parte del juego:
 * cambia la partida. Devuelve dónde mirar.
 */
import type { Sim } from "../core/sim";
import { Tile } from "../core/map";
import { Activity } from "../core/agents";
import { TICKS_PER_DAY } from "../core/calendar";
import { saberOf } from "../core/saber";
import { stoneAgeOf } from "../core/systems";
import { FAUNA_GROWN_TICKS } from "../core/systems/tuning";
import { SP_GARRON, SP_RISCON, SP_RUMIAPIEDRA, SP_CORNAMUSGO, SP_BRAMADOR, SP_BRASILLA, SP_VELATRIZ } from "../core/systems/fauna";
import { crianzaOf } from "../core/criaturas/crianza";

export function demoCrianza(sim: Sim, caso = ""): { look: [number, number, number] | null; dice: string } {
  const cr = crianzaOf(sim);
  const st = stoneAgeOf(sim);
  if (!cr || !st) return { look: null, dice: "Sin crianza: funda una colonia primero." };
  const m = sim.map, f = st.fauna, ag = sim.agents;
  // Como `?demo=vista`: lo concedido no se guarda (darSaber a mitad del día se perdería al cerrar las cuentas).
  const s = saberOf(sim);
  if (s) {
    const was = s.unlocked.bind(s);
    s.unlocked = (k: string) => k === "amansar" || k === "velario" || was(k);
  }
  sim.stock.food = Math.max(sim.stock.food, 200);
  const centro = st.hearthPos.find((h) => m.zOf(h) === 0) ?? ag.pos[0];
  const cx = m.xOf(centro), cy = m.yOf(centro);
  const usadas = new Set<number>();
  /** Casilla abierta y pisable del nivel z a distancia r..r+6 del centro (en espiral). */
  const hueco = (z: number, r: number): number => {
    for (let d = r; d < r + 7; d++)
      for (let dy = -d; dy <= d; dy++)
        for (let dx = -d; dx <= d; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== d || !m.inBounds(cx + dx, cy + dy, z)) continue;
          const i = m.idx(cx + dx, cy + dy, z);
          if (usadas.has(i) || m.tiles[i] !== Tile.Open || !m.walkable(i)) continue;
          usadas.add(i);
          return i;
        }
    return -1;
  };
  const vivos: number[] = [];
  for (let a = 0; a < ag.count && vivos.length < 6; a++) if (ag.activity[a] !== Activity.Dead) vivos.push(a);
  const poner = (sp: number, z: number, r: number, joven: boolean) => {
    const p = hueco(z, r);
    return p < 0 ? -1 : f.add(sp, p, joven ? sim.tick : sim.tick - FAUNA_GROWN_TICKS);
  };
  const criar = (sp: number, quien: number, joven = false) => {
    const k = poner(sp, 0, 3, joven);
    if (k < 0) return null;
    const a = vivos[quien % Math.max(1, vivos.length)] ?? -1;
    return cr.criar(k, -1, -1, a >= 0 ? ag.nameId[a] : -1);
  };
  const ga = criar(SP_GARRON, 0, true);
  criar(SP_RISCON, 1);
  const ru = criar(SP_RUMIAPIEDRA, 2);
  if (ru) ru.arisco = true;
  const co = poner(SP_CORNAMUSGO, 0, 4, false);
  if (co >= 0) {
    sim.apply({ type: "criatura", act: "criar", id: co });
    const d = cr.domas.find((x) => x.k === co);
    if (d) d.dias = 1;
  }
  poner(SP_BRAMADOR, 0, 6, false);
  poner(SP_RISCON, 0, 6, false);
  // Abajo, bajo el corral: una galería de 9 × 5 con la brasilla criada y el velario.
  const z1 = 1;
  const co0 = cr.corrales.length ? cr.corrales[1] : centro;
  const gx = m.xOf(co0), gy = m.yOf(co0);
  if (m.inBounds(gx, gy, z1)) {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -4; dx <= 4; dx++) if (m.inBounds(gx + dx, gy + dy, z1)) m.setTile(m.idx(gx + dx, gy + dy, z1), Tile.Open);
    const b = f.add(SP_BRASILLA, m.idx(gx - 2, gy, z1), sim.tick - FAUNA_GROWN_TICKS);
    if (b >= 0) cr.criar(b, -1, m.idx(gx - 2, gy, z1), vivos[3] !== undefined ? ag.nameId[vivos[3]] : -1);
    f.add(SP_VELATRIZ, m.idx(gx + 2, gy + 1, z1), sim.tick - FAUNA_GROWN_TICKS);
    if (caso !== "sin_velario") {
      sim.apply({ type: "criatura", act: "velario", pos: m.idx(gx + 1, gy, z1) });
      // La velatriz llega sola al velario (una por día); las madejas que esperan, ya.
      cr.velario[1] = 4;
    }
  }
  for (let t = 0; t < 30; t++) sim.step();
  // El garrón lleva dos días sin comer (el comedero vacío y la tarjeta lo dicen).
  if (ga) ga.comio = Math.floor(sim.tick / TICKS_PER_DAY) - 2;
  const corral = cr.corrales.length ? cr.corrales[1] : centro;
  return { look: [m.xOf(corral), m.yOf(corral), 0], dice: `${cr.criados.length} criados, ${cr.domas.length} en doma${cr.velario[0] >= 0 ? ", velario" : ""}` };
}
