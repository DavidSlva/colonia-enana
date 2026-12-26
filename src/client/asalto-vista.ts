/**
 * Peleas y monstruos, parte 4: "Asaltos y trampas" (2026-12-26; decisión en docs/decisiones.md). En el worker: arma
 * `Snapshot.asalto3d`, lo que la vista 3D necesita para que se vea lo que la defensa ya decide sin mostrarlo:
 *  - LA PUERTA (o la barricada) de la boca cerrada en el lance del asalto: el aguante al empezar el lance y al
 *    terminarlo, y si cedió. La vista reparte los golpes del ariete en el lance y la deja caer en el último.
 *  - LAS TRAMPAS que saltaron (la zanja, el humo, el techo suelto), dónde y en qué lance. El techo suelto se borra de las
 *    obras al caer: se recuerda dónde estaba desde la foto anterior.
 *  - LA HUIDA: las huestes que se retiran, desde cuándo y si se van porque cedieron en el choque (corren y sueltan las
 *    armas) o por otra cosa (se llevan lo saqueado, se les acabó la comida, se les pagó: caminan).
 * SOLO LEE lo que la defensa ya guarda (el choque en curso, las bocas cerradas, las obras, las huestes): no guarda nada,
 * no pide azar y no cambia el `stateHash` (lo prueba asalto-vista.test.ts). Lo que recuerda entre fotos (el aguante al
 * empezar el lance, dónde estaba el techo) vive en el worker, nunca en la partida. Sin huestes, sale al instante.
 *
 * El tipo va aquí y se suma a `Snapshot` con una ampliación del módulo (no se toca src/core). Cubre cualquier hueste
 * que use la defensa (la guerra de la 9a, la hueste de la 8c, las bestias y los asaltos que vengan por otros caminos).
 */
import type { Sim } from "../core/sim";
import { defensaOf } from "../core/defensa";
import { FaseHostil } from "../core/defensa/hostiles";
import { TICKS_POR_HORA, LANCES } from "../core/guerra/api";
import { cede } from "../core/guerra/formula";
import { OBRA_DEF } from "../content/defensa";
import { inicioLance, PELEA_FIN } from "./guerra-vista";

export type TrampaK = "zanja" | "humo" | "techo";

/** La boca cerrada que golpean en este lance (casilla, hacia dónde queda su campamento y el aguante en %). */
export interface AsaltoPuerta {
  x: number;
  y: number;
  z: number;
  /** Hacia afuera (hacia el campamento), un vector de largo 1 en el plano. */
  afuera: [number, number];
  /** Sin puerta hecha en esa boca: una barricada de piedras y troncos. */
  barricada: boolean;
  /** Aguante al empezar y al terminar el lance (0..100). */
  antes: number;
  ahora: number;
  /** Cedió en este lance. */
  rota: boolean;
  /** Tick en que empezó el lance. */
  inicio: number;
}
/** Una trampa que saltó: tipo, casilla, el tick del lance en que saltó y si la conocían (la rodean: rinde menos). */
export interface TrampaTres {
  k: TrampaK;
  x: number;
  y: number;
  z: number;
  inicio: number;
  recordada: boolean;
  /** Cuántos de ellos estaban de pie (el techo cae sobre unos pocos de ellos). */
  n: number;
  /** Hacia afuera (hacia la boca o el campamento), largo 1. */
  afuera: [number, number];
}
/** Una hueste que se retira. */
export interface HuidaTres {
  /** Clan (0..7, el color; 7 sin clan) y si es una bestia. */
  clan: number;
  bestia: boolean;
  /** Tick en que empezó a irse. */
  desde: number;
  /** Se va porque cedió en el choque: corre y suelta las armas. */
  perdieron: boolean;
}
export interface AsaltoTres {
  puerta: AsaltoPuerta | null;
  trampas: TrampaTres[];
  huyen: HuidaTres[];
}

declare module "../core/protocol" {
  interface Snapshot {
    /** Peleas, parte 4 (src/client/asalto-vista.ts): el ariete en la puerta, las trampas y la huida. Solo vista. */
    asalto3d?: AsaltoTres;
  }
}

/** Ticks que se sigue mandando una trampa después de su lance (el humo tarda en irse). */
export const TRAMPA_DURA = 2 * TICKS_POR_HORA;

type Def = NonNullable<ReturnType<typeof defensaOf>>;
type CV = NonNullable<Def["choqueVivo"]>;
interface ChoqueMem {
  cv: CV;
  h: number;
  lance: number;
  inicio: number;
  /** Aguante (absoluto) de la boca al terminar el lance anterior y ahora, y su máximo. */
  hpAntes: number;
  hp: number;
  max: number;
  barricada: boolean;
  /** Cuántas de `cv.saltaron` ya se miraron. */
  salt: number;
  terminado: boolean;
}
interface Mem {
  ch: ChoqueMem | null;
  /** Las trampas que saltaron (de este choque o de uno que acaba de terminar). */
  trampas: TrampaTres[];
  /** Dónde está cada trampa hecha (id → tipo y casilla), para el techo, que se borra al caer. */
  obras: Map<number, { k: TrampaK; pos: number }>;
  /** Las huestes (id) que cedieron en un choque. */
  cedieron: Set<number>;
}
const memoria = new WeakMap<Sim, Mem>();

const unit = (dx: number, dy: number): [number, number] => {
  const L = Math.hypot(dx, dy);
  return L > 0 ? [dx / L, dy / L] : [0, 1];
};
const pct = (hp: number, max: number) => (max > 0 ? Math.max(0, Math.min(100, Math.round((100 * hp) / max))) : 0);

export function asaltoTres(sim: Sim): AsaltoTres | undefined {
  const def = defensaOf(sim);
  if (!def) return undefined;
  let mem = memoria.get(sim);
  if (!def.hostiles.length && !mem) return undefined;
  if (!mem) memoria.set(sim, (mem = { ch: null, trampas: [], obras: new Map(), cedieron: new Set() }));
  const m = sim.map;
  const P = m.w * m.h;
  const now = sim.tick;
  // Dónde está cada trampa (el techo se borra de las obras al caer).
  for (const o of def.obras) if (o.k === "zanja" || o.k === "humo" || o.k === "techo") mem.obras.set(o.id, { k: o.k, pos: o.pos });
  const cv = def.choqueVivo;
  if (cv && (!mem.ch || mem.ch.cv !== cv)) {
    const c = def.cerradas.find((x) => x.pos === cv.boca);
    const hp = c ? c.hp : 0;
    mem.ch = { cv, h: cv.h, lance: cv.lance, inicio: inicioLance(now), hpAntes: hp, hp, max: c ? c.max : 0, barricada: !def.obras.some((o) => o.k === "puerta" && o.pos === cv.boca), salt: 0, terminado: false };
    mem.trampas = mem.trampas.filter((t) => now < t.inicio + TRAMPA_DURA);
  }
  const ch = mem.ch;
  if (ch && ch.lance !== ch.cv.lance) {
    // Un lance nuevo (también el último: el núcleo cambia el objeto en su lugar antes de soltarlo).
    const c = def.cerradas.find((x) => x.pos === ch.cv.boca);
    ch.hpAntes = ch.hp;
    ch.hp = c ? c.hp : 0;
    if (c) ch.max = c.max;
    ch.inicio = inicioLance(now);
    ch.lance = ch.cv.lance;
  }
  if (ch) {
    // Las trampas que saltaron desde la última foto.
    const h = def.hostiles.find((x) => x.id === ch.h);
    for (; ch.salt < ch.cv.saltaron.length; ch.salt++) {
      const o = mem.obras.get(ch.cv.saltaron[ch.salt]);
      if (!o) continue;
      const x = m.xOf(o.pos), y = m.yOf(o.pos);
      const ref = o.k === "techo" ? ch.cv.boca : (h?.camp ?? ch.cv.boca);
      const rx = m.xOf(ref % P), ry = m.yOf(ref % P);
      // La conocían: su causa del primer lance dice que la rodearon (rinde un tercio).
      const nombre = OBRA_DEF[o.k].nombre;
      const recordada = ch.cv.causas.some((s) => s.startsWith(nombre) && s.includes("la conocían"));
      mem.trampas.push({ k: o.k, x, y, z: m.zOf(o.pos), inicio: ch.inicio, recordada, n: h?.grupo.n ?? 0, afuera: unit(rx - x, ry - y) });
    }
    if (!cv && !ch.terminado) {
      ch.terminado = true;
      // ¿Cedieron ellos? (lo mismo que la huida de la parte 1: quien cedió con el último lance).
      const caeA = cede(ch.cv.ag[0]) || ch.cv.nos.every((a) => ch.cv.caidos.includes(a));
      const caeB = cede(ch.cv.ag[1]) || (h ? h.grupo.n <= 0 : false);
      if (ch.cv.lance >= LANCES.min && caeB && (!caeA || ch.cv.ag[1] <= ch.cv.ag[0])) mem.cedieron.add(ch.h);
    }
  }
  const out: AsaltoTres = { puerta: null, trampas: [], huyen: [] };
  if (ch) {
    const vivo = !ch.terminado || now < ch.inicio + TICKS_POR_HORA + PELEA_FIN;
    if (vivo && ch.hpAntes > 0 && ch.cv.donde !== "campo") {
      const b = ch.cv.boca;
      const h = def.hostiles.find((x) => x.id === ch.h);
      const camp = h ? h.camp % P : b % P;
      out.puerta = {
        x: m.xOf(b), y: m.yOf(b), z: m.zOf(b), afuera: unit(m.xOf(camp) - m.xOf(b), m.yOf(camp) - m.yOf(b)), barricada: ch.barricada,
        antes: pct(ch.hpAntes, ch.max), ahora: pct(ch.hp, ch.max), rota: ch.hp <= 0, inicio: ch.inicio,
      };
    }
    if (ch.terminado && !vivo) mem.ch = null;
  }
  mem.trampas = mem.trampas.filter((t) => now >= t.inicio - 1 && now < t.inicio + TRAMPA_DURA);
  out.trampas = mem.trampas.slice();
  for (const h of def.hostiles) {
    if (h.fase !== FaseHostil.Retiran) continue;
    out.huyen.push({ clan: h.bando.k === "clan" ? h.bando.clan & 7 : 7, bestia: h.bestia, desde: h.tFase, perdieron: mem.cedieron.has(h.id) });
  }
  if (!def.hostiles.length && !mem.ch && !mem.trampas.length) memoria.delete(sim);
  return out.puerta || out.trampas.length || out.huyen.length ? out : undefined;
}
