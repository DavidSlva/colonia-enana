/**
 * Ciudades vecinas, partes 2 a 4, solo con `?demo=ciudad&era=0..3&estado=viva|crisis|ruina|rota&honda=1&nuestros=1&caravana=1` (sin consola; `caravana=1` con `estado=ruina`: una caravana nuestra en sus ruinas, cabo de las ruinas).
 * El recuerdo: `recuerdo=1` anota que la vimos ANTES de aplicar el estado y abre el recuerdo (quieto y apagado), por
 * ejemplo `?demo=ciudad&era=2&estado=rota&recuerdo=1`: el recuerdo está entera y hoy está rota.
 * Parte 4: `nuestros=1` pone a uno de los nuestros allá en prenda, a uno de ellos con nosotros y un oficio ya mirado. Parte 3:
 * `rota` = una guerra de fuera acaba de pasar (muralla con brecha, la puerta rota, casas quemadas: lo mismo que
 * `Vecinos.romper`); `honda=1` entra mirando la sala honda (la barra de niveles sube y baja; desde el Hierro, `era=3`,
 * hay un nivel más). En una partida con
 * mundo (si no la hay, una de demo en un lugar del mapa, que no se autoguarda) la ficha del clan vivo más cercano pasa
 * a la era pedida y al estado pedido (viva: llena y con muralla desde el Bronce; crisis: una quiebra de este año con la
 * mitad de las casas vacías; ruina: cae), y el worker entra a mirarla sin caravana. Al recargar vuelve tu partida.
 */
import type { Sim } from "../core/sim";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../core/calendar";
import { caravanasOf } from "../core/comercio/caravana";
import { DESCUBRIMIENTOS } from "../content/saber";
import { Tier } from "../core/agents";
import { worldOf } from "../core/world";
import { vecinosOf } from "../core/vecinos";
import { gentePorCasa } from "../core/vecinos/levantar";
import { Hito } from "../content/vecinos";
import { guerraOf } from "../core/guerra";
import { sacarDelMapa } from "../core/eras";
import { saberOf } from "../core/saber";
import { People } from "../core/people";

export function demoCiudad(sim: Sim, era?: number, estado?: string, honda?: boolean, nuestros?: boolean, recuerdo?: boolean, caravana?: boolean): { texto: string; clan: number; caravana?: boolean } {
  const v = vecinosOf(sim);
  const w = worldOf(sim);
  if (!v || !w) return { texto: "Sin mundo no hay ciudades vecinas: funda una colonia en un lugar del mapa.", clan: -1 };
  const vivos = w.world.clans.filter((c) => !w.gone[c.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id);
  const c = vivos[0];
  if (!c) return { texto: "No queda ningún clan vivo.", clan: -1 };
  v.verTodo = true;
  const f = v.fichas[c.id];
  const e = Math.max(0, Math.min(3, Number.isInteger(era) ? era! : 1));
  f.e = e;
  if (e > 0 && !f.h.some((x) => x[1] === Hito.SubeEra)) v.hito(c.id, Hito.SubeEra);
  const gente = w.total(c.id);
  const casas = Math.floor(gente / gentePorCasa(e));
  if ((e >= 2 || estado === "rota") && !f.m) {
    f.m = [Math.max(0, sim.tick - 3 * TICKS_PER_YEAR), Math.max(4, casas - 4)];
    v.hito(c.id, Hito.Muralla);
  }
  // El recuerdo (`recuerdo=1`): la vimos así, antes de lo que pide `estado` (rota, crisis o ruina la cambian después).
  if (recuerdo) {
    f.p = Math.max(f.p, gente);
    v.vimos(c.id);
  }
  if (estado === "crisis") {
    f.q = sim.tick;
    f.p = Math.max(f.p, gente * 2);
    f.c = 55;
    v.hito(c.id, Hito.Quiebra);
  } else if (estado === "ruina") {
    f.p = Math.max(f.p, gente);
    v.caer(c.id);
  } else if (estado === "rota") {
    f.p = Math.max(f.p, gente);
    v.romper(c.id, 1, true);
  } else f.p = Math.max(f.p, gente);
  v.version++;
  // Parte 4 (`nuestros=1`): un joven nuestro vive allá en prenda desde hace un año (puede haberse casado), uno de ellos
  // vive con nosotros (su pariente está allá) y uno de los oficios que no sabemos ya lo miramos.
  if (nuestros) {
    const g = guerraOf(sim);
    const p = g?.prendaPosible() ?? -1;
    if (g && p >= 0 && g.enviarPrenda(p, c.id, 3)) {
      const pr = g.prendas[g.prendas.length - 1];
      pr.desde = Math.max(0, sim.tick - TICKS_PER_YEAR);
    } else if (g) {
      // Nadie joven y suelto: va uno cualquiera (solo la demo).
      const a = sim.agents.count - 1;
      const q = a >= 0 ? sim.agents.nameId[a] : -1;
      if (q >= 0 && sacarDelMapa(sim, a, -1, 1)) g.prendas.push({ persona: q, c: c.id, hasta: sim.tick + 2 * TICKS_PER_YEAR, nuestra: true, desde: Math.max(0, sim.tick - TICKS_PER_YEAR) });
    }
    g?.recibirPrenda(c.id, 3);
    const sa = saberOf(sim);
    const otro = v.saberesDe(c.id).find((id) => !sa?.has(id));
    if (otro) (f.ap ??= []).push([otro, sim.tick]);
  }
  // Cabo de las ruinas (`estado=ruina&caravana=1`): una caravana nuestra de verdad acaba de llegar a las ruinas (con uno
  // de los nuestros que vivía allá en prenda), así que se ve lo que hallan, «Que se queden un día más» y la vuelta.
  if (caravana && estado === "ruina" && caravanaEnRuinas(sim, c.id))
    return { texto: `Demo: los nuestros llegaron a las ruinas de los ${c.name}. Toca las casas caídas y baja a la sala honda; «Volver» te lleva a casa.`, clan: c.id, caravana: true };
  const texto = recuerdo
    ? `Demo: el recuerdo de los ${c.name}, como los vimos el año ${Math.floor((f.v?.[0] ?? 0) / TICKS_PER_YEAR) + 1}. «Volver» te lleva a casa; en el mapa del mundo, su ficha tiene «Ver el recuerdo».`
    : nuestros
    ? `Demo: los nuestros entre los ${c.name}. Toca la gente y la casa de los forasteros; «Volver» te lleva a casa.`
    : honda
    ? `Demo: la sala honda de los ${c.name}. Sube y baja con la barra de niveles; «Volver» te lleva a casa.`
    : `Demo: la ciudad de los ${c.name}. Toca una casa o a alguien; «Volver» te lleva a casa.`;
  return { texto, clan: c.id };
}

/** La demo de las ruinas: la caravana sale de verdad (carta y plan de siempre) y se adelanta hasta el día en que llega. */
function caravanaEnRuinas(sim: Sim, c: number): boolean {
  const car = caravanasOf(sim);
  const sab = saberOf(sim);
  if (!car || !car.ruinaHook?.(c)) return false;
  // En una partida recién fundada (tick 0) la gente todavía no tiene su colono anotado (`People.sync` corre en el paso).
  sim.step();
  // Que en casa queden bastantes (`QUEDAN_MIN`) aunque el camino pida uno más de guardia: llegan tres.
  const pe = sim.people instanceof People ? sim.people : null;
  if (pe) for (const pos of sim.freeSpotsNear(sim.map.w >> 1, sim.map.h >> 1, 0, 3).slice(0, 3)) pe.newcomer(pos);
  sim.step();
  // Saben armar caravanas y hay comida para el camino; lo que sabe uno solo lo saben todos (si no, nadie puede salir
  // en una partida recién empezada: cada uno es el único que sabe algo). Solo la demo, que no se guarda.
  const d = DESCUBRIMIENTOS.findIndex((x) => x.id === "los_que_van");
  if (sab && d >= 0) {
    const ps: number[] = [];
    for (let a = 0; a < sim.agents.count; a++) if (sim.agents.tier[a] === Tier.Detailed) ps.push(sim.agents.nameId[a]);
    for (let k = 0; k < DESCUBRIMIENTOS.length; k++)
      if (k === d || ps.some((p) => sab.knows(p, k))) for (const p of ps) if (!sab.knows(p, k)) sab.darSaber(p, k);
    sab.recount();
  }
  sim.stock.food = Math.max(sim.stock.food, 400);
  sim.apply({ type: "trato", act: "ir", clan: c });
  const card = sim.cards.find((k) => k.source === "comercio:caravana" && k.options.length === 2);
  if (!card) return false;
  sim.apply({ type: "choose", card: card.id, option: 1 });
  const v = car.viajes.find((x) => x.d === c && x.ru);
  if (!v) return false;
  // Uno de los nuestros vivía allá en prenda cuando cayeron (después de que salga la caravana:
  // con uno menos en casa no saldría nadie).
  const g = guerraOf(sim);
  const a = sim.agents.count - 1;
  const q = a >= 0 ? sim.agents.nameId[a] : -1;
  if (g && q >= 0 && sacarDelMapa(sim, a, -1, 1)) g.prendas.push({ persona: q, c, hasta: sim.tick + 2 * TICKS_PER_YEAR, nuestra: true, desde: Math.max(0, sim.tick - TICKS_PER_YEAR) });
  v.sale = sim.tick - v.dias * TICKS_PER_DAY;
  v.hecho = v.dias + 1;
  car.llegaHook?.(v);
  return true;
}
