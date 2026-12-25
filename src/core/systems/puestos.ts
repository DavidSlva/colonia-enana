/**
 * Enanos que trabajan solos, tramo 5: "Puesto del día y rato libre" (diseño "Enanos que trabajan solos (autonomía)" de
 * docs/diseno.md; decisión "Autonomía, tramo 5 …" en docs/decisiones.md).
 *
 *  - EL PUESTO DEL DÍA: una vez por día cada adulto N0 sin reclutar recibe un oficio (un byte por colono). Cupos según
 *    los trabajos abiertos de cada oficio (al menos uno por oficio con trabajo, nunca más que sus trabajos); en cada cupo,
 *    el que mejor calza por su nivel, su carácter y (si es terco) el puesto de ayer. Quien no entra en un cupo queda con
 *    su mejor oficio. Nunca un oficio apagado (prioridad 0) ni uno que su edad no deja. En `Assigner.setMask` el oficio
 *    del puesto vale como prioridad 1 (como `forageUrgent`); si el jugador le puso un 1 a algún oficio, sus unos ganan y
 *    el puesto vale 2.
 *  - EL RATO LIBRE: desde un cansancio de 130 (perezoso) a 180 (laborioso) no toma trabajo nuevo y camina al lugar de
 *    reunión (el comedor cavado, si no la hoguera encendida más cerca del núcleo, si no el núcleo del plano); se duerme a
 *    los 200, como siempre. Sin estado por colono: sale del cansancio y del carácter. Lo cortan hambre (`forageUrgent`, o
 *    la comida bajo la mitad de la meta del modo, o el invierno que no alcanza),
 *    fuego (un incendio), heridos (la fila de la enfermería) o un ataque (una hueste en el mapa). Los niños no tienen.
 *
 * Solo desde "Hacen mucho" (como el tramo 3). Sin azar; nada del tamaño del mapa. Bloque "puestos" (JSON, FORMAT 1) solo
 * desde que actúa la primera vez: una partida en "Lo básico solos" tiene el mismo `stateHash` que sin el módulo.
 * `registerSystems(sim, { puestos: false })` (o `{ autonomia: false }`) no lo instala.
 */
import { Activity, Tier } from "../agents";
import { Tile } from "../map";
import type { Sim } from "../sim";
import type { PathFinder } from "../path";
import type { SystemsState } from "./state";
import { TICKS_PER_DAY } from "../calendar";
import { obrasOf } from "./obras";
import { winterShortNow } from "./seasons";
import { autonomiaOf } from "./autonomia";
import { cavaOf } from "./cava";
import { planoOf } from "./plano";
import { stoneAgeOf } from "./stoneage";
import { caosOf } from "../caos";
import { enfermeriaOf } from "../enfermeria";
import { defensaOf, FaseHostil } from "../defensa";
import { People } from "../people/people";
import { F, NUM_FACETS } from "../people/data";
import { SKILLS } from "../people/api";
import { FATIGUE_SLEEP } from "./tuning";
import {
  NUM_SKILLS,
  ACTIVE_SKILLS,
  SKILL_MINERIA,
  SKILL_CONSTRUCCION,
  SKILL_ARTESANIA,
  SKILL_COMBATE,
  SKILL_MEDICINA,
} from "./worktypes";
import { Autonomia } from "../../content/obras";
import { SalaTipo } from "../../content/cava";
import { PUESTO_NOMBRE, PUESTOS, LugarReunion } from "../../content/puestos";

export const PUESTOS_BLOB = "puestos";
const FORMAT = 1;
/** Sin puesto. */
const NINGUNO = 255;
/** Cada cuánto mira el corte y el lugar de reunión (ticks). */
export const PUESTOS_PERIODO = 50;
/** El rato libre empieza en LIBRE_BASE + laboriosidad / 2 de cansancio (130 a 180) y termina al dormir (200). */
export const LIBRE_BASE = 130;
/** A esta distancia (Chebyshev, mismo nivel) del lugar de reunión ya llegó (la de las charlas, SOCIAL_RANGE). */
const LLEGO = 3;
/** Radio alrededor del lugar donde se reparten los que llegan. */
const RONDA = 2;
/** Nodos del camino hasta el lugar de reunión como mucho. */
const NODOS = 4000;
/** Espera antes de volver a mirar (ya llegó, o no hay lugar) y tras un camino que falló. */
const ESPERA = 100;
const ESPERA_FALLO = 300;

const modules = new WeakMap<Sim, Puestos>();

export function puestosOf(sim: Sim): Puestos | undefined {
  return modules.get(sim);
}

/** Entero de a/b redondeado hacia abajo, también con negativos. */
const idiv = (a: number, b: number): number => Math.floor(a / b);

export class Puestos {
  /** Puesto de cada colono por índice (oficio de SKILLS o NINGUNO). */
  puesto = new Uint8Array(0);
  /** Día del último reparto (−1: ninguno todavía). */
  dia = -1;
  /** ¿Hay algo que corta el rato libre (hambre, fuego, heridos, ataque)? */
  corte = false;
  /** El lugar de reunión (casilla, −1 si no hay) y qué es. */
  reunion = -1;
  lugar: LugarReunion = LugarReunion.Ninguno;
  private guardado = false;

  constructor(
    private readonly sim: Sim,
    private readonly st: SystemsState,
    private readonly pf: PathFinder,
  ) {}

  /** ¿Lo hacen solos? Desde "Hacen mucho". */
  activo(): boolean {
    return (obrasOf(this.sim)?.autonomia ?? Autonomia.Basico) >= Autonomia.Mucho;
  }

  private faceta(pid: number, f: number): number {
    const pe = this.sim.people;
    return pe instanceof People ? pe.facet[pid * NUM_FACETS + f] : 50;
  }

  /** Cansancio desde el que empieza su rato libre (130 a 180 según la laboriosidad). */
  umbral(a: number): number {
    return LIBRE_BASE + idiv(this.faceta(this.sim.agents.nameId[a], F.laboriosidad), 2);
  }

  /** ¿Está en su rato libre? (adulto o mayor N0 despierto, cansado, sin corte; con el módulo activo) */
  enLibre(a: number): boolean {
    if (this.corte || !this.activo()) return false;
    const sim = this.sim;
    const ag = sim.agents;
    if (a < 0 || a >= ag.count || ag.tier[a] !== Tier.Detailed) return false;
    const act = ag.activity[a];
    if (act === Activity.Dead || act === Activity.Sleeping) return false;
    const f = ag.fatigue[a];
    if (f >= FATIGUE_SLEEP || f < this.umbral(a)) return false;
    if (a < this.st.extra.capacity && this.st.extra.drafted[a] === 1) return false;
    return (sim.people?.lifeStage?.(ag.nameId[a]) ?? 1) !== 0;
  }

  /** El oficio del puesto de hoy del colono, o −1. */
  puestoDe(a: number): number {
    if (a < 0 || a >= this.puesto.length || !this.activo()) return -1;
    const s = this.puesto[a];
    return s < NUM_SKILLS ? s : -1;
  }

  /** El nombre del puesto ("obras"), o null. */
  nombrePuesto(a: number): string | null {
    const s = this.puestoDe(a);
    return s >= 0 ? (PUESTO_NOMBRE[SKILLS[s]] ?? null) : null;
  }

  // ------------------------------------------------------------------ el sistema

  run(): void {
    if (!this.activo()) return;
    this.registrarGuardado();
    const dia = Math.floor(this.sim.tick / TICKS_PER_DAY);
    if (dia !== this.dia) {
      this.repartir();
      this.dia = dia;
    }
    this.corte = this.hayCorte();
    this.buscarReunion();
  }

  /** Hambre, fuego, heridos o un ataque. */
  hayCorte(): boolean {
    const sim = this.sim;
    if (this.st.forageUrgent) return true;
    // Hambre: la comida guardada bajo la mitad de la meta del modo (calmo 5 días, clásico 3, Desquiciado 1,5), el mismo
    // umbral con el que la autonomía manda al huerto hasta la piedra de la próxima hoguera.
    const vivos = sim.agents.livingDetailed();
    const au = autonomiaOf(sim);
    if (au && vivos > 0 && sim.stock.food * 2 < au.metaDias() * vivos) return true;
    // …o el invierno que no alcanza (el mismo pronóstico de la carta "Se acerca el invierno", desde el verano).
    if (winterShortNow(sim, this.st)) return true;
    if (caosOf(sim)?.inc) return true;
    const en = enfermeriaOf(sim);
    if (en && en.act && en.fila().length > 0) return true;
    const de = defensaOf(sim);
    if (de) for (const h of de.hostiles) if (h.fase !== FaseHostil.Fuera) return true;
    return false;
  }

  /** El comedor cavado, si no la hoguera encendida más cerca del núcleo, si no el núcleo del plano. */
  private buscarReunion(): void {
    const sim = this.sim;
    const m = sim.map;
    const comedores = cavaOf(sim)?.hechas(SalaTipo.Comedor) ?? [];
    if (comedores.length) {
      const c = comedores[0].celdas;
      this.reunion = c[c.length >> 1];
      this.lugar = LugarReunion.Comedor;
      return;
    }
    const nuc = planoOf(sim)?.nucleo ?? -1;
    const sa = stoneAgeOf(sim);
    let best = -1,
      bd = Infinity;
    if (sa)
      for (let h = 0; h < sa.hearthPos.length; h++) {
        if (!(sa.hearthFuel[h] > 0)) continue;
        const i = sa.hearthPos[h];
        if (m.tiles[i] !== Tile.Hearth) continue;
        const d = nuc < 0 ? 0 : Math.abs(m.xOf(i) - m.xOf(nuc)) + Math.abs(m.yOf(i) - m.yOf(nuc)) + 8 * Math.abs(m.zOf(i) - m.zOf(nuc));
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
    if (best >= 0) {
      this.reunion = best;
      this.lugar = LugarReunion.Fuego;
      return;
    }
    this.reunion = nuc;
    this.lugar = nuc >= 0 ? LugarReunion.Centro : LugarReunion.Ninguno;
  }

  /** Lo que su carácter suma a cada oficio (−10 a 10 más o menos). */
  private caracter(pid: number, s: number): number {
    const fa = (f: number) => this.faceta(pid, f);
    if (s === SKILL_MINERIA) return idiv(fa(F.curiosidad) + fa(F.aventura) - 100, 10);
    if (s === SKILL_COMBATE) return idiv(fa(F.aventura) - 50, 5) + idiv(fa(F.valentia) - 50, 10);
    if (s === SKILL_ARTESANIA) return idiv(fa(F.imaginacion) + fa(F.estetica) - 100, 10);
    if (s === SKILL_CONSTRUCCION) return idiv(fa(F.orden) - 50, 5);
    if (s === SKILL_MEDICINA) return idiv(fa(F.empatia) - 50, 10);
    return 0;
  }

  /** El reparto del día. */
  repartir(): void {
    const sim = this.sim;
    const ag = sim.agents;
    const people = sim.people;
    const ex = this.st.extra;
    const prio = ex.prio;
    if (this.puesto.length < ag.count) {
      const p = new Uint8Array(ag.count).fill(NINGUNO);
      p.set(this.puesto);
      this.puesto = p;
    }
    const ayer = this.puesto.slice();
    this.puesto.fill(NINGUNO);
    ag.tierLists();
    const adultos: number[] = [];
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead) continue;
      if (a < ex.capacity && ex.drafted[a] === 1) continue;
      const pid = ag.nameId[a];
      if ((people?.lifeStage?.(pid) ?? 1) === 0) continue;
      if (people?.inBreak(pid)) continue;
      adultos.push(a);
    }
    if (!adultos.length) return;
    const puede = (a: number, s: number) =>
      a < ex.capacity && prio[a * NUM_SKILLS + s] > 0 && (!people?.canWork || people.canWork(ag.nameId[a], s));
    const nota = (a: number, s: number) => {
      const pid = ag.nameId[a];
      let v = (people ? people.skillLevel(pid, s) : 0) * 10 + this.caracter(pid, s);
      if (ayer[a] === s) v += idiv(this.faceta(pid, F.terquedad), 4);
      return v;
    };
    // Cupos según los trabajos abiertos.
    const open = this.st.jobs.openBySkill;
    let total = 0;
    for (const s of ACTIVE_SKILLS) total += open[s];
    const cupo = new Int32Array(NUM_SKILLS);
    if (total > 0)
      for (const s of ACTIVE_SKILLS) if (open[s] > 0) cupo[s] = Math.min(open[s], Math.max(1, idiv(open[s] * adultos.length, total)));
    const cand: [number, number, number][] = [];
    for (const a of adultos) for (const s of ACTIVE_SKILLS) if (cupo[s] > 0 && puede(a, s)) cand.push([nota(a, s), a, s]);
    cand.sort((x, y) => y[0] - x[0] || x[1] - y[1] || x[2] - y[2]);
    for (const [, a, s] of cand) {
      if (this.puesto[a] !== NINGUNO || cupo[s] <= 0) continue;
      this.puesto[a] = s;
      cupo[s]--;
    }
    // Los demás, su mejor oficio.
    for (const a of adultos) {
      if (this.puesto[a] !== NINGUNO) continue;
      let bs = -1,
        bv = -Infinity;
      for (const s of ACTIVE_SKILLS) {
        if (!puede(a, s)) continue;
        const v = nota(a, s);
        if (v > bv) {
          bv = v;
          bs = s;
        }
      }
      if (bs >= 0) this.puesto[a] = bs;
    }
  }

  // ------------------------------------------------------------------ el gancho de la asignación

  /**
   * Lo pregunta `Assigner.run` antes de buscarle trabajo: true si está en su rato libre (no toma trabajo); si está lejos
   * del lugar de reunión, le pone el camino hasta él.
   */
  libre(a: number): boolean {
    if (!this.enLibre(a)) return false;
    const sim = this.sim;
    const ag = sim.agents;
    const ex = this.st.extra;
    if (ex.hasPath(a) || sim.tick < ex.nextSearch[a]) return true;
    const spot = this.reunion;
    const m = sim.map;
    const pos = ag.pos[a];
    if (spot < 0 || (m.zOf(pos) === m.zOf(spot) && Math.max(Math.abs(m.xOf(pos) - m.xOf(spot)), Math.abs(m.yOf(pos) - m.yOf(spot))) <= LLEGO)) {
      ex.nextSearch[a] = sim.tick + ESPERA;
      return true;
    }
    const to = this.destino(a, spot);
    const p = to >= 0 && this.pf.reachable(pos, to) ? this.pf.path(pos, to, NODOS) : null;
    if (!p || p.length === 0) {
      ex.nextSearch[a] = sim.tick + ESPERA_FALLO;
      return true;
    }
    ex.setPath(a, p, to);
    ag.activity[a] = Activity.Walking;
    return true;
  }

  /** Una casilla caminable alrededor del lugar, distinta según el colono (para que no se apilen). */
  private destino(a: number, spot: number): number {
    const m = this.sim.map;
    const x0 = m.xOf(spot),
      y0 = m.yOf(spot),
      z = m.zOf(spot);
    const c: number[] = [];
    for (let y = Math.max(0, y0 - RONDA); y <= Math.min(m.h - 1, y0 + RONDA); y++)
      for (let x = Math.max(0, x0 - RONDA); x <= Math.min(m.w - 1, x0 + RONDA); x++) {
        const i = m.idx(x, y, z);
        if (m.walkable(i)) c.push(i);
      }
    return c.length ? c[(a * 7) % c.length] : -1;
  }

  /** Lo que dice la ficha en el rato libre: "Rato libre: va al fuego" caminando; al llegar, null (manda `ocio`). */
  etiquetaLibre(a: number, caminando: boolean): string | null {
    if (!this.enLibre(a)) return null;
    return caminando ? PUESTOS.vaA(this.lugar) : PUESTOS.descansa(this.lugar);
  }

  // ---------------------------------------------------------------- guardado

  private registrarGuardado(): void {
    if (this.guardado) return;
    this.guardado = true;
    this.sim.saveHooks.set(PUESTOS_BLOB, () => this.serialize());
  }

  serialize(): ArrayBuffer {
    const o = { v: FORMAT, d: this.dia, p: Array.from(this.puesto), c: this.corte ? 1 : 0, r: this.reunion, l: this.lugar };
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = JSON.parse(new TextDecoder().decode(buf)) as { v?: unknown; d?: unknown; p?: unknown; c?: unknown; r?: unknown; l?: unknown };
    if (typeof o !== "object" || o === null || typeof o.v !== "number" || o.v > FORMAT) throw new Error("puestos: bloque dañado");
    this.dia = Number.isInteger(o.d) ? (o.d as number) : -1;
    const p = Array.isArray(o.p) ? (o.p as unknown[]) : [];
    this.puesto = Uint8Array.from(p.map((x) => (Number.isInteger(x) && (x as number) >= 0 && (x as number) < NUM_SKILLS ? (x as number) : NINGUNO)));
    this.corte = o.c === 1;
    this.reunion = Number.isInteger(o.r) ? (o.r as number) : -1;
    this.lugar = (Number.isInteger(o.l) ? o.l : LugarReunion.Ninguno) as LugarReunion;
    this.registrarGuardado();
  }
}

/** Instala el tramo 5 después de la autonomía (le pone sus ganchos a la asignación y a la ficha). */
export function installPuestos(sim: Sim, st: SystemsState, pf: PathFinder): Puestos {
  const pu = new Puestos(sim, st, pf);
  modules.set(sim, pu);
  const blob = sim.restoreBlobs?.[PUESTOS_BLOB];
  if (blob) {
    pu.restore(blob);
    delete sim.restoreBlobs![PUESTOS_BLOB];
  }
  st.puestoHook = (a) => pu.puestoDe(a);
  st.libreHook = (a) => pu.libre(a);
  st.libreLabelHook = (a, caminando) => pu.etiquetaLibre(a, caminando);
  st.puestoNombreHook = (a) => pu.nombrePuesto(a);
  sim.addSystem({ name: "puestos", period: PUESTOS_PERIODO, offset: 41, run: () => pu.run() });
  return pu;
}
