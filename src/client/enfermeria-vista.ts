/**
 * Enfermería E5 (worker): arma `Snapshot.enfermeria3d`, lo que la vista 3D dibuja de la enfermería en cada foto (ficha
 * E5 y E-V1 a E-V5 de "Enfermería y zonas" en docs/diseno.md). Solo lee el estado de src/core/enfermeria (E1):
 *  - LAS CAMAS DE CURAR con su mancha (0 a 3), si alguien está en ella y si la lavaron hoy (la manta tendida al lado: el
 *    lavado se deduce aquí, cuando la mancha vuelve a 0, porque el núcleo no lo guarda; es solo vista).
 *  - EL CUIDADO de cada colono (bits CUI_* de protocol.ts): quien atiende, arrodillado con el cuenco, el hilo o las dos
 *    varas; quien lleva al herido al hombro y el llevado; el herido grave quieto, acostado (derecho en la cama de curar);
 *    la venda donde está la herida, la tablilla con su cabestrillo y la fiebre.
 * La clase de la herida (`Injury.k`) y lo que se hizo (`Atencion.trat`) los da E2; sin ellos, la venda va en la cabeza y
 * quien atiende lava. Barato: una pasada por los heridos (≤ 30) y las camas; nada si la enfermería no empezó.
 */
import type { Sim } from "../core/sim";
import type { EnfermeriaTres } from "../core/protocol";
import {
  CUI_ARRODILLA, CUI_CARGA, CUI_ACOSTADO, CUI_CARGADO, CUI_MANO_SHIFT, CUI_MANO_CUENCO, CUI_MANO_HILO, CUI_MANO_VARAS,
  CUI_VENDA_CABEZA, CUI_VENDA_BRAZO, CUI_VENDA_PIERNA, CUI_TABLILLA_BRAZO, CUI_TABLILLA_PIERNA, CUI_CABESTRILLO, CUI_FIEBRE, CUI_EN_CAMA,
  CUI_TOS, CUI_MANTA,
} from "../core/protocol";
import { enfermeriaOf } from "../core/enfermeria";
import { eventsOf } from "../core/events";
import { People } from "../core/people";
import { TICKS_PER_DAY } from "../core/calendar";
import type { ClaseHerida } from "../core/enfermeria/api";

const WALKING = 1, WORKING = 2, DEAD = 5;
/** Cuánto queda tendida la manta después de lavarla (ticks). */
const TENDIDA = TICKS_PER_DAY / 2;
/** Hasta qué distancia (casillas) se dibuja al herido al hombro de quien lo lleva. */
const AL_HOMBRO = 2.5;

/** Casilla de cada cama → [mancha anterior, tick hasta el que queda tendida]. Solo vista: vive en el worker. */
const lavado = new Map<number, [number, number]>();
let simDe: Sim | null = null;

/** ¿En el brazo o en la pierna? (sin clase que lo diga, por la persona: siempre lo mismo para la misma herida) */
const enBrazo = (p: number) => ((p * 2654435761) >>> 0) % 2 === 0;

function marcas(clase: ClaseHerida | undefined, p: number, entablillada: boolean): number {
  switch (clase) {
    case "hueso":
      return entablillada ? (enBrazo(p) ? CUI_TABLILLA_BRAZO | CUI_CABESTRILLO : CUI_TABLILLA_PIERNA) : enBrazo(p) ? CUI_VENDA_BRAZO : CUI_VENDA_PIERNA;
    case "corte":
    case "quemadura":
    case "punta":
      return CUI_VENDA_BRAZO;
    case "mordida":
      return CUI_VENDA_PIERNA;
    default:
      return CUI_VENDA_CABEZA;
  }
}

export function enfermeriaTres(sim: Sim): EnfermeriaTres | undefined {
  const e = enfermeriaOf(sim);
  if (!e || !e.act) return undefined;
  if (simDe !== sim) {
    simDe = sim;
    lavado.clear();
  }
  const ev = eventsOf(sim);
  const people = sim.people instanceof People ? sim.people : null;
  if (!ev || !people) return undefined;
  const m = sim.map;
  const ag = sim.agents;
  const now = sim.tick;
  const agente = (p: number) => {
    const a = people.agentOf[p] ?? -1;
    return a >= 0 && a < ag.count && ag.nameId[a] === p && ag.activity[a] !== DEAD ? a : -1;
  };
  const out: EnfermeriaTres = { camas: [], cuidado: [], musgo: sim.saber?.unlocked("hierba_herida") === true ? 1 : 0 };
  if (!e.rec.size && !e.camas.length && !e.males.e.size) return out;
  // Las camas, con su mancha y la manta tendida el día que la lavan.
  const vistas = new Set<number>();
  for (const c of e.camas) {
    vistas.add(c.pos);
    const prev = lavado.get(c.pos);
    let hasta = prev ? prev[1] : -1;
    if (prev && prev[0] > 0 && c.mancha === 0) hasta = now + TENDIDA;
    lavado.set(c.pos, [c.mancha, hasta]);
    const h = c.ocupa >= 0 ? agente(c.ocupa) : -1;
    out.camas.push(m.xOf(c.pos), m.yOf(c.pos), m.zOf(c.pos), c.mancha, h >= 0 && ag.pos[h] === c.pos ? 1 : 0, now < hasta ? 1 : 0);
  }
  for (const k of [...lavado.keys()]) if (!vistas.has(k)) lavado.delete(k);
  // El cuidado de cada colono.
  const bits = new Map<number, number>();
  const otro = new Map<number, number>();
  const poner = (a: number, b: number, o = -1) => {
    bits.set(a, (bits.get(a) ?? 0) | b);
    if (o >= 0) otro.set(a, o);
  };
  const inj = ev.state.injuries;
  // Quien atiende: arrodillado mientras trabaja en eso, con lo que hace en la mano.
  for (const x of e.env) {
    if (x.k === 1 || ag.activity[x.a] !== WORKING) continue;
    const i = x.k === 2 ? undefined : inj.get(x.p);
    const mano = i?.k === "hueso" ? CUI_MANO_VARAS : i?.k === "corte" ? CUI_MANO_HILO : CUI_MANO_CUENCO;
    poner(x.a, CUI_ARRODILLA | (mano << CUI_MANO_SHIFT));
  }
  for (const [p, r] of e.rec) {
    const i = inj.get(p);
    const h = agente(p);
    if (!i || i.u <= now || h < 0) continue;
    let b = 0;
    if (i.f !== undefined) b |= CUI_FIEBRE;
    if (r.a) b |= marcas(i.k, p, !!r.a.trat?.includes("entablillar"));
    // Llevado al hombro: va camino a la cama de curar y quien lo lleva está cerca.
    const lleva = e.lleva.get(p) ?? -1;
    const camino = r.cama >= 0 && ag.pos[h] !== r.cama && now - r.lt < TICKS_PER_DAY / 4;
    if (camino && lleva >= 0 && lleva < ag.count && ag.activity[lleva] !== DEAD && !bits.has(lleva)) {
      const dx = m.xOf(ag.pos[lleva]) - m.xOf(ag.pos[h]), dy = m.yOf(ag.pos[lleva]) - m.yOf(ag.pos[h]);
      if (m.zOf(ag.pos[lleva]) === m.zOf(ag.pos[h]) && dx * dx + dy * dy <= AL_HOMBRO * AL_HOMBRO) {
        poner(lleva, CUI_CARGA, h);
        poner(h, b | CUI_CARGADO, lleva);
        continue;
      }
    }
    // El grave que no camina, acostado (derecho y con la manta en la cama de curar).
    if (i.g >= 1 && ag.activity[h] !== WALKING) b |= CUI_ACOSTADO | (r.cama >= 0 && ag.pos[h] === r.cama ? CUI_EN_CAMA : 0);
    if (b) poner(h, b);
  }
  // E4: los enfermos. La manta parda sobre los hombros mientras no sana; la tos se ve en los soplos; el agravado, acostado
  // (en su cama si está aislado en una); la fiebre de charca, pálido y con sudor (el bit de la fiebre de E5).
  if (e.males.e.size) {
    const cort: number[] = [];
    for (const [p, x] of e.males.e) {
      const h = agente(p);
      if (h < 0 || x.fase === 2) continue;
      let b = CUI_MANTA;
      if (x.mal === "tos") b |= CUI_TOS;
      if (x.mal === "charca") b |= CUI_FIEBRE;
      if (x.fase === 1 && ag.activity[h] !== WALKING) b |= CUI_ACOSTADO | (x.ais >= 0 && ag.pos[h] === x.ais && e.camas.some((c) => c.pos === x.ais) ? CUI_EN_CAMA : 0);
      if (!(bits.get(h)! & (CUI_CARGA | CUI_CARGADO))) poner(h, b);
      if (x.ais >= 0) cort.push(m.xOf(x.ais), m.yOf(x.ais), m.zOf(x.ais));
    }
    if (cort.length) out.cortinas = cort;
  }
  for (const [a, b] of bits) out.cuidado.push(a, b, otro.get(a) ?? -1);
  return out;
}
