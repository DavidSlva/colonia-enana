/**
 * La guerra, parte 5 ("Batalla en su tierra"), solo con `?demo=batalla&caso=asalto` (sin consola, por enlace): una
 * partida de demo nueva (no se autoguarda: al recargar sin `?demo` vuelve la tuya) en guerra con el clan más cercano,
 * cuya ciudad tiene muralla de la era del Bronce y la puerta trancada. Los que marchan ya llegaron: el asalto empieza
 * en el tick siguiente y el worker entra a mirarlo (la colonia sigue corriendo; «Volver» vuelve a casa). Todo pasa de
 * verdad (batalla/afuera.ts sobre la ciudad de `levantarCiudad`): la cámara no se mueve sola.
 */
import type { Sim } from "../core/sim";
import { worldOf } from "../core/world";
import { erasOf } from "../core/eras";
import { campanaOf } from "../core/campana";
import { guerraOf } from "../core/guerra";
import { vecinosOf } from "../core/vecinos";

/** Arma el asalto; devuelve el clan (−1 si no se pudo) y lo que se dice en la barra. */
export function demoAsalto(sim: Sim): { clan: number; texto: string } {
  const w = worldOf(sim);
  const ca = campanaOf(sim);
  const v = vecinosOf(sim);
  if (!w || !ca || !v) return { clan: -1, texto: "Sin mundo y sin ciudades vecinas no hay ciudad que asaltar." };
  const er = erasOf(sim);
  if (er && er.st.era < 1) er.st.era = 1;
  sim.stock.food = Math.max(sim.stock.food, 800);
  const vivos = w.world.clans.filter((c) => !w.gone[c.id] && v.ficha(c.id)).sort((p, q) => w.distance(p) - w.distance(q) || p.id - q.id);
  const enemigo = vivos[0];
  if (!enemigo) return { clan: -1, texto: "No hay clanes vecinos." };
  // Su ciudad: muralla del Bronce con sus puertas trancadas, y tantos adultos como para que salgan unos pocos.
  const f = v.ficha(enemigo.id)!;
  f.e = Math.max(2, f.e);
  f.m = [0, 12];
  w.pop[enemigo.id * 3 + 1] = Math.max(12, Math.min(w.pop[enemigo.id * 3 + 1], 30));
  const rel = guerraOf(sim);
  let guerra = 1;
  if (rel) guerra = (rel.guerraCon(enemigo.id) ?? rel.abrir(enemigo.id, { k: "agravio", frase: "Por la demo", t: sim.tick, peso: 40 }, "cobrar", true, true)).id;
  else ca.enlace = { guerraCon: (b) => (b.k === "clan" && b.clan === enemigo.id ? 1 : -1) };
  // La colonia de la demo recién fundada es chica: llegan unos más (adultos), para que marchen 12 y queden los demás.
  const ag = sim.agents, m0 = sim.map;
  let a0 = -1;
  for (let a = 0; a < ag.count && a0 < 0; a++) if (ag.pos[a] < m0.w * m0.h) a0 = a;
  if (a0 >= 0) for (const p of sim.freeSpotsNear(m0.xOf(ag.pos[a0]), m0.yOf(ag.pos[a0]), 0, 24)) sim.spawn(p);
  const { aptos } = ca.aptos();
  if (aptos.length < 8) return { clan: -1, texto: "Somos muy pocos para marchar." };
  const m = ca.enviar(guerra, { k: "colonia", ciudad: 0 }, { k: "clan", clan: enemigo.id }, "cobrar", aptos.slice(0, Math.min(12, aptos.length - 5)), 30);
  if (!m) return { clan: -1, texto: "No salieron." };
  // Ya llegaron: el asalto empieza en el tick siguiente.
  m.hecho = m.dias;
  m.e = 1;
  m.ap = 1;
  sim.step();
  if (!m.as) return { clan: -1, texto: "No hubo asalto." };
  return { clan: enemigo.id, texto: `Los ${m.gente.length} que marcharon acampan frente a ${enemigo.name}: su puerta está trancada.` };
}
