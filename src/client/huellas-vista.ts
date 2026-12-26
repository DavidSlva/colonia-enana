/**
 * Peleas y monstruos, parte 7: "Huellas y fama" (2026-12-26; decisión en docs/decisiones.md). En el worker: arma
 * `Snapshot.huellas3d`, lo que queda después de una pelea para que la vista 3D lo dibuje:
 *  - EL CUERPO: la Grande que la colonia mató en el mapa (`criaturasOf(sim).lugares`, con su casilla y su tick) queda
 *    tendida unos días y después se va con sentido, según lo que se eligió en la carta de los restos (la crónica lo
 *    anota): si nadie la toca, se vuelve huesos que la tierra se lleva; si se hizo reliquia, los huesos quedan a la
 *    vista; si se hicieron piezas, quedan restos chicos un par de días; si se apartaron para el trato, se los llevan.
 *  - EL LUGAR: cada choque en la ciudad (`huellasOf(sim)`, src/core/defensa/huellas.ts) y la gran cacería que tumbó a
 *    la Grande en el mapa dejan pasto revuelto, armas rotas y una marca que se borra con los días.
 * SOLO LEE: no guarda nada, no pide azar y no cambia el `stateHash` (lo prueba huellas-vista.test.ts). Barato: unas
 * pocas filas por foto, nada si no hubo peleas.
 *
 * El tipo va aquí y se suma a `Snapshot` con una ampliación del módulo.
 */
import type { Sim } from "../core/sim";
import { TICKS_PER_DAY } from "../core/calendar";
import { criaturasOf } from "../core/criaturas/grandes";
import { nombreCompleto } from "../core/criaturas/grandes-gen";
import type { Arma, Cuerpo, Piel, Tamano } from "../core/criaturas/api";
import { PREFIJO_BESTIA } from "../core/criaturas/api";
import { huellasOf, HUELLA_DIAS, DONDE_HUELLA } from "../core/defensa/huellas";
import { cronicaOf } from "../core/cronica";
import { HechoTipo } from "../core/cronica/api";
import { GRANDE } from "../content/grandes-cartas";

/** Días que la Grande queda tendida si nadie la toca; después, huesos hasta `HUESOS_DIAS`. */
export const TENDIDA_DIAS = 3, HUESOS_DIAS = 15;
/** Si se hizo reliquia, los huesos quedan a la vista hasta aquí; si se hicieron piezas, restos chicos estos días. */
export const RELIQUIA_DIAS = 60, PIEZAS_DIAS = 2;

/** Lo que se eligió con los restos (la carta "Los restos de…"), o nada todavía. */
export type RestosDe = "nada" | "reliquia" | "pieza" | "venta" | "nunca";

/** La Grande muerta en el mapa: dónde (el centro de su lado), cómo era y en qué tick empieza y termina cada fase. */
export interface CuerpoTres {
  g: number;
  x: number;
  y: number;
  z: number;
  cuerpo: Cuerpo;
  piel?: Piel;
  arma?: Arma;
  tamano: Tamano;
  herido: number;
  /** Tick en que cayó; en que empiezan los huesos (o los restos chicos); en que ya no queda nada. */
  t: number;
  huesos: number;
  fin: number;
  /** Solo restos chicos (se hicieron piezas): unos huesos sueltos y el cuero cortado. */
  chicos: boolean;
}
/** Dónde hubo pelea: la casilla, el tick y cuánto se peleó (0 campo, 1 boca, 2 puerta; cede 0 parejo, 1 nosotros, 2 ellos). */
export interface HuellaTres {
  x: number;
  y: number;
  z: number;
  t: number;
  donde: 0 | 1 | 2;
  golpes: number;
  caidos: number;
  bajas: number;
  cede: 0 | 1 | 2;
  /** La de la gran cacería contra una Grande (sin armas de ellos tiradas: rodelas de ellos, no). */
  bestia: boolean;
}
export interface HuellasTres {
  cuerpos: CuerpoTres[];
  huellas: HuellaTres[];
  /** Ticks que dura una huella (la marca se borra del todo al final). */
  dura: number;
}

declare module "../core/protocol" {
  interface Snapshot {
    /** Peleas, parte 7 (src/client/huellas-vista.ts): la Grande tendida, sus huesos y las huellas de las peleas. Solo vista. */
    huellas3d?: HuellasTres;
  }
}

/** Lo que se eligió con los restos de la Grande `n` (nombre completo), por el hecho de la crónica desde el tick `t0`. */
function restosDe(sim: Sim, n: string, t0: number): { que: RestosDe; t: number } {
  const st = cronicaOf(sim)?.store;
  if (!st) return { que: "nada", t: -1 };
  const s = `${PREFIJO_BESTIA}restos`;
  for (let r = st.len - 1; r >= 0 && st.t[r] >= t0; r--) {
    if (st.k[r] !== HechoTipo.Otro || st.getStr(st.s[r]) !== s) continue;
    const x = st.getStr(st.x[r]) ?? "";
    const que: RestosDe =
      x === GRANDE.restos.reliquia(n) ? "reliquia" : x === GRANDE.restos.venta(n) ? "venta" : x === GRANDE.restos.nunca(n) ? "nunca" : x.startsWith(`De ${n} salen`) ? "pieza" : "nada";
    if (que !== "nada") return { que, t: st.t[r] };
  }
  return { que: "nada", t: -1 };
}

/** Las fases del cuerpo (en ticks) según lo que se eligió con los restos. Pura: la prueba la mira. */
export function fasesCuerpo(t: number, restos: RestosDe, tr: number): { huesos: number; fin: number; chicos: boolean } {
  const D = TICKS_PER_DAY;
  const tendida = t + TENDIDA_DIAS * D;
  const desde = tr >= t ? Math.min(tendida, tr) : tendida;
  switch (restos) {
    case "reliquia": return { huesos: desde, fin: t + RELIQUIA_DIAS * D, chicos: false };
    case "pieza": return { huesos: desde, fin: desde + PIEZAS_DIAS * D, chicos: true };
    case "venta": return { huesos: desde, fin: desde, chicos: false };
    default: return { huesos: tendida, fin: t + HUESOS_DIAS * D, chicos: false };
  }
}

export function huellasTres(sim: Sim): HuellasTres | undefined {
  const now = sim.tick;
  const m = sim.map;
  const P = m.w * m.h;
  const out: HuellasTres = { cuerpos: [], huellas: [], dura: HUELLA_DIAS * TICKS_PER_DAY };
  const gr = criaturasOf(sim);
  if (gr) {
    for (const { g, l } of gr.lugares) {
      if (l.ciudad !== 0 || l.casilla < 0 || l.casilla >= m.size || l.por < 0 || now < l.t) continue;
      if (now - l.t >= RELIQUIA_DIAS * TICKS_PER_DAY) continue;
      const d = gr.defs[g];
      if (!d) continue;
      const r = restosDe(sim, nombreCompleto(d), l.t);
      const f = fasesCuerpo(l.t, r.que, r.t);
      const x = m.xOf(l.casilla), y = m.yOf(l.casilla), z = Math.floor(l.casilla / P);
      if (now < f.fin)
        out.cuerpos.push({
          g, x, y, z, cuerpo: d.cuerpo, piel: d.piel, arma: d.arma, tamano: d.tamano,
          herido: d.herida?.lado === "izquierda" ? 1 : d.herida?.lado === "derecha" ? -1 : 0, t: l.t, ...f,
        });
      // La gran cacería también deja su huella alrededor del cuerpo.
      if (now - l.t < out.dura) out.huellas.push({ x, y, z, t: l.t, donde: 0, golpes: 8, caidos: 0, bajas: 0, cede: 2, bestia: true });
    }
  }
  const hu = huellasOf(sim);
  if (hu)
    for (const h of hu.vivas(now))
      out.huellas.push({ x: m.xOf(h.pos), y: m.yOf(h.pos), z: Math.floor(h.pos / P), t: h.t, donde: DONDE_HUELLA.indexOf(h.donde) as 0 | 1 | 2, golpes: h.golpes, caidos: h.caidos, bajas: h.bajas, cede: h.cede, bestia: false });
  return out.cuerpos.length || out.huellas.length ? out : undefined;
}
