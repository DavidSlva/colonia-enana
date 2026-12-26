/**
 * Peleas y monstruos, parte 5: "Caza, fieras chicas y riñas" (2026-12-26; decisión en docs/decisiones.md). En el worker:
 * arma `Snapshot.caza3d`, lo que la vista 3D necesita para que se vea lo que la partida ya decide sin mostrarlo:
 *  - LA CAZA: quién acecha a qué presa (el trabajo de caza del tablero: va hacia ella o ya la tiene a tiro y apunta) y
 *    cuántos ticks le faltan para tirar (su avance en el trabajo); y cada tiro que ya pasó, con lo que pasó: la presa
 *    cae (y el cazador la carga: la partida ya la anota en `cargan`), queda herida o el tiro falla (las dos, huye).
 *  - LAS FIERAS CHICAS: cada ataque de un animal a un enano (el enfriamiento `cd` que la fiera pone al atacar), a quién
 *    y cómo terminó: la crónica anota la herida (leve o grave) en el mismo tick; sin herida, la esquivó.
 *  - LAS RIÑAS: los golpes entre enanos que la crónica anota (la rabieta que pega a quien tiene cerca, la furia que
 *    alcanza a quien odia), quién pegó, a quién y cómo quedó (leve, grave o muerto).
 * SOLO LEE lo que la partida ya guarda (la fauna, el tablero de trabajos, la crónica): no guarda nada, no pide azar y
 * no cambia el `stateHash` (lo prueba caza-vista.test.ts). Lo que recuerda entre fotos (quién cazaba qué, el `cd` de
 * cada animal, hasta qué tick leyó la crónica) vive en el worker, nunca en la partida.
 *
 * El tipo va aquí y se suma a `Snapshot` con una ampliación del módulo (no se toca src/core).
 */
import type { Sim } from "../core/sim";
import { Activity } from "../core/agents";
import { stoneAgeOf } from "../core/systems/stoneage";
import { systemsState } from "../core/systems";
import { NO_SPECIES } from "../core/systems/fauna";
import { JOB_HUNT, HUNT_RANGE } from "../core/systems/worktypes";
import { FAUNA_ATTACK_COOLDOWN, FAUNA_GROWN_TICKS, WORK_UNIT } from "../core/systems/tuning";
import { cronicaOf } from "../core/cronica";
import { HechoTipo } from "../core/cronica/api";

export type ResTiro = "cae" | "herida" | "falla";
export type ResAtaque = "esquiva" | "leve" | "grave";
export type ResRina = "leve" | "grave" | "muerte";

/** Un cazador con su presa: la casilla de la presa, si ya la tiene a tiro y cuántos ticks le faltan para tirar. */
export interface AcechoTres {
  a: number;
  k: number;
  apunta: boolean;
  /** Ticks que le faltan para tirar (solo si apunta; −1 si no). */
  faltan: number;
  x: number;
  y: number;
  z: number;
}
/** Un tiro que ya pasó (en el tick `t`): la presa donde estaba, su especie y lo que pasó. */
export interface TiroTres {
  a: number;
  k: number;
  sp: number;
  joven: boolean;
  t: number;
  res: ResTiro;
  x: number;
  y: number;
  z: number;
  /** La partida le puso la presa a cuestas (va hacia el fuego); si no, la dejó allí mismo en el almacén. */
  lleva: boolean;
}
/** Una fiera que atacó a un enano (en el tick `t`), desde dónde y cómo terminó. */
export interface AtaqueTres {
  k: number;
  sp: number;
  a: number;
  t: number;
  res: ResAtaque;
  x: number;
  y: number;
  z: number;
}
/** Una riña: `a` le pegó a `b` en el tick `t` (la furia: lo buscó y lo alcanzó). */
export interface RinaTres {
  a: number;
  b: number;
  t: number;
  res: ResRina;
  furia: boolean;
}
export interface CazaTres {
  acechan: AcechoTres[];
  tiros: TiroTres[];
  ataques: AtaqueTres[];
  rinas: RinaTres[];
}

declare module "../core/protocol" {
  interface Snapshot {
    /** Peleas, parte 5 (src/client/caza-vista.ts): la caza, las fieras chicas y las riñas. Solo vista. */
    caza3d?: CazaTres;
  }
}

/** Ticks que se sigue mandando cada cosa después de pasar (lo que tarda la vista en contarla). */
export const TIRO_DURA = 60, ATAQUE_DURA = 30, RINA_DURA = 80;
/** Fracción del trabajo de caza desde la que un trabajo que desaparece cuenta como tiro (no como caza que se suelta). */
const TIRO_DESDE = 0.4;

interface Presa {
  sp: number;
  born: number;
  job: number;
  a: number;
  hp: number;
  pos: number;
  /** Avance del cazador en el trabajo (0..1) en la foto anterior, y si la tenía a tiro. */
  prog: number;
  apunta: boolean;
}
interface Mem {
  presas: Map<number, Presa>;
  cd: Int32Array;
  /** Hasta qué fila se leyó la crónica (su largo en la foto anterior; si se fundieron filas viejas y es más corta,
   *  se sigue desde el largo nuevo). */
  leido: number;
  tiros: TiroTres[];
  ataques: AtaqueTres[];
  rinas: RinaTres[];
}
const memoria = new WeakMap<Sim, Mem>();

/** El agente vivo de una persona (−1 si no hay). */
function agenteDe(sim: Sim, p: number): number {
  const ag = sim.agents;
  for (let a = 0; a < ag.count; a++) if (ag.nameId[a] === p && ag.activity[a] !== Activity.Dead) return a;
  for (let a = 0; a < ag.count; a++) if (ag.nameId[a] === p) return a;
  return -1;
}

export function cazaTres(sim: Sim): CazaTres | undefined {
  const s = stoneAgeOf(sim);
  const st = systemsState(sim);
  if (!s || !st) return undefined;
  const f = s.fauna;
  const m = sim.map;
  const P = m.w * m.h;
  const ag = sim.agents;
  const jobs = st.jobs;
  const now = sim.tick;
  let mem = memoria.get(sim);
  if (!mem || mem.cd.length !== f.cap) {
    mem = { presas: new Map(), cd: Int32Array.from(f.cd), leido: cronicaOf(sim)?.store.len ?? 0, tiros: [], ataques: [], rinas: [] };
    memoria.set(sim, mem);
  }
  const out: CazaTres = { acechan: [], tiros: [], ataques: [], rinas: [] };
  const cheb = (i: number, j: number) => Math.max(Math.abs(m.xOf(i) - m.xOf(j)), Math.abs(m.yOf(i) - m.yOf(j)));

  // ---------------------------------------------------------------- la caza: lo que pasó desde la foto anterior
  for (const [k, pr] of mem.presas) {
    const viva = f.species[k] === pr.sp && f.born[k] === pr.born;
    const sigue = viva && f.job[k] === pr.job && jobs.target[pr.job] >= 0 && jobs.claim[pr.job] === pr.a;
    if (sigue) continue;
    mem.presas.delete(k);
    if (!pr.apunta || pr.prog < TIRO_DESDE || pr.a < 0) continue;
    // El trabajo terminó con el cazador apuntando: tiró. Si la presa ya no está, cayó.
    let lleva = false;
    for (let j = 0; j + 6 < s.cargan.length; j += 7) if (s.cargan[j] === pr.a && s.cargan[j + 6] >= now - 30) lleva = true;
    const res: ResTiro = !viva ? "cae" : f.hp[k] < pr.hp ? "herida" : "falla";
    mem.tiros.push({ a: pr.a, k, sp: pr.sp, joven: now - pr.born < FAUNA_GROWN_TICKS, t: now, res, x: m.xOf(pr.pos), y: m.yOf(pr.pos), z: Math.floor(pr.pos / P), lleva });
  }
  // Las presas con su cazador ahora.
  for (let k = 0; k < f.cap; k++) {
    const sp = f.species[k];
    if (sp === NO_SPECIES) continue;
    const id = f.job[k];
    if (id < 0 || jobs.target[id] < 0 || jobs.kind[id] !== JOB_HUNT) continue;
    const a = jobs.claim[id];
    if (a < 0 || ag.job[a] !== id || ag.activity[a] === Activity.Dead) continue;
    const pos = f.pos[k];
    const ap = ag.pos[a];
    const apunta = Math.floor(ap / P) === Math.floor(pos / P) && cheb(ap, pos) <= HUNT_RANGE && ag.activity[a] === Activity.Working;
    const need = Math.max(1, jobs.workTime(id) * WORK_UNIT);
    const prog = ag.progress[a] / need;
    const vel = Math.max(1, st.extra.speed[a] || WORK_UNIT);
    mem.presas.set(k, { sp, born: f.born[k], job: id, a, hp: f.hp[k], pos, prog, apunta });
    out.acechan.push({ a, k, apunta, faltan: apunta ? Math.max(0, Math.ceil((need - ag.progress[a]) / vel)) : -1, x: m.xOf(pos), y: m.yOf(pos), z: Math.floor(pos / P) });
  }

  // ---------------------------------------------------------------- las fieras: cada ataque pone su enfriamiento
  const cr = cronicaOf(sim);
  const store = cr?.store;
  for (let k = 0; k < f.cap; k++) {
    const cd = f.cd[k];
    if (cd === mem.cd[k]) continue;
    mem.cd[k] = cd;
    const sp = f.species[k];
    const t = cd - FAUNA_ATTACK_COOLDOWN;
    if (sp === NO_SPECIES || t > now || t < now - ATAQUE_DURA) continue;
    const pos = f.pos[k];
    // A quién: la crónica anota la herida en ese tick; si no hay herida, lo esquivó el más cercano.
    let a = -1;
    let res: ResAtaque = "esquiva";
    if (store)
      for (let r = store.len - 1; r >= 0 && store.t[r] >= t; r--) {
        if (store.t[r] !== t || store.k[r] !== HechoTipo.Ataque || store.a[r] < 0) continue;
        const b = agenteDe(sim, store.a[r]);
        if (b < 0 || Math.floor(ag.pos[b] / P) !== Math.floor(pos / P) || cheb(ag.pos[b], pos) > 2) continue;
        a = b;
        res = store.n[r] ? "grave" : "leve";
        break;
      }
    if (a < 0) {
      let mejor = 3;
      for (let b = 0; b < ag.count; b++) {
        if (ag.activity[b] === Activity.Dead || Math.floor(ag.pos[b] / P) !== Math.floor(pos / P)) continue;
        const d = cheb(ag.pos[b], pos);
        if (d < mejor) (mejor = d), (a = b);
      }
    }
    if (a >= 0) mem.ataques.push({ k, sp, a, t, res, x: m.xOf(pos), y: m.yOf(pos), z: Math.floor(pos / P) });
  }

  // ---------------------------------------------------------------- las riñas: lo que la crónica anota
  if (store) {
    if (store.len < mem.leido) mem.leido = store.len;
    for (let r = store.len - 1; r >= mem.leido; r--) {
      if (store.k[r] !== HechoTipo.Otro || store.t[r] < now - RINA_DURA || store.b[r] < 0 || store.a[r] < 0) continue;
      const que = store.getStr(store.s[r]);
      const furia = que === "caos:furia";
      if (!furia && que !== "caos:rabieta") continue;
      const a = agenteDe(sim, store.a[r]), b = agenteDe(sim, store.b[r]);
      if (a < 0 || b < 0 || a === b) continue;
      const res: ResRina = ag.activity[b] === Activity.Dead ? "muerte" : furia || store.i[r] >= 2 ? "grave" : "leve";
      mem.rinas.push({ a, b, t: store.t[r], res, furia });
    }
  }
  mem.leido = store ? store.len : 0;

  mem.tiros = mem.tiros.filter((x) => now - x.t < TIRO_DURA);
  mem.ataques = mem.ataques.filter((x) => now - x.t < ATAQUE_DURA);
  mem.rinas = mem.rinas.filter((x) => now - x.t < RINA_DURA);
  out.tiros = mem.tiros.slice();
  out.ataques = mem.ataques.slice();
  out.rinas = mem.rinas.slice();
  return out.acechan.length || out.tiros.length || out.ataques.length || out.rinas.length ? out : undefined;
}
