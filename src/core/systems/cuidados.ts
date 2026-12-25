/**
 * Los cuidados: obras sin piedra (decisión "Obras sin piedra: caminos, salas y lo gastado" en docs/decisiones.md;
 * David, 2026-12-25: "Las tres"). Lo que se usa se gasta y alguien libre lo repone, sin piedra, como la reparación de
 * RimWorld (los constructores reponen lo dañado sin material) y el desgaste por uso de la ropa de Dwarf Fortress. Solo
 * desde "Hacen mucho", y siempre con lo que sobra de manos:
 *
 *  - SUELOS QUE SE GASTAN: las losas (caminos, plaza, salas enlosadas), los pasillos cavados (suelo abierto bajo tierra)
 *    y el suelo de las salas de vivir se gastan con el paso (cada CUIDADOS_PERIODO ticks, quien está despierto en una
 *    casilla le deja GASTE_PASO). Desde GASTE_PIDE pide que la asienten (losa) o la apisonen (tierra): `JOB_ASENTAR`,
 *    parado sobre ella. Desde GASTE_FLOJO quien pasa tropieza (un pensamiento chico) y, en una sala, si un tercio de su
 *    suelo está así, la sala se ve descuidada (una molestia del confort de `salas.ts`, `Salas.gastadoHook`).
 *  - LAS PIEZAS DE LAS SALAS (`systems/salas.ts`) se gastan con la gente que pasa el día en su sala: cada mirada, cada
 *    persona despierta en la sala le deja USO_PIEZA a cada pieza. Desde PIEZA_PIDE, un repaso (`JOB_REPASAR`; la
 *    lámpara se limpia de hollín); desde PIEZA_GASTADA la sala se ve descuidada.
 *  - LOS JERGONES (y nichos) se aplastan de dormir: cada mirada a quien duerme en una cama le suma uno. Desde
 *    JERGON_PIDE se mullen (`JOB_MULLIR`); aplastados (JERGON_APLASTADO), el dormitorio se ve descuidado.
 *  - LAS HERRAMIENTAS en el tramo "gastado" (de la elaboración) se repasan: quien está libre afila la suya donde está
 *    (`JOB_AFILAR`, mandado a esa persona): vuelve a FILO_VUELVE % y lo que dura como máximo baja (FILO_MAX %), como
 *    mucho FILO_VECES veces. Atar lo que está por romperse sigue siendo de quien talla (elaboración).
 *  - PRIMERO LA COMIDA: los cuidados comparten con los quehaceres el cupo de quien está libre (`Quehaceres.libres`,
 *    `esQuehacer`) y el mismo freno (`Salas.frenada()`: hambre, fuego, heridos, ataque o la comida bajo la meta). El
 *    desgaste sigue mientras tanto: lo que no se cuida en el hambre se ve después, con su causa.
 *
 * Sin azar; orden fijo y empates por índice. Costo: una mirada a los N0 cada CUIDADOS_PERIODO ticks (mapas por
 * casilla, nada recorre el mapa) y una pasada de trabajos cada dos. Bloque "cuidados" (JSON, FORMAT 1) solo desde lo
 * primero que guarda; por debajo de "Hacen mucho" no hace nada ni cambia el `stateHash`. Las casillas van en
 * `marco/remapeo-bloques.ts`. `registerSystems(sim, { cuidados: false })` no lo instala.
 */
import { Activity, Tier } from "../agents";
import { Mark, Tile } from "../map";
import type { Sim } from "../sim";
import type { SystemsState } from "./state";
import { obrasOf, ObraEstado } from "./obras";
import { cavaOf } from "./cava";
import { construirOf } from "./construir";
import { vistaOf } from "./vista";
import { huertosOf } from "./huertos";
import { puestosOf } from "./puestos";
import { obrasGrandesOf } from "./obras-grandes";
import { salasOf } from "./salas";
import { quehaceresOf, esQuehacer, QUEHACERES_PERIODO } from "./quehaceres";
import { zonasOf } from "../zonas";
import { cancelJob } from "./jobs";
import { refreshSpeed } from "./control";
import { JOB_AFILAR, JOB_ASENTAR, JOB_MULLIR, JOB_REPASAR } from "./worktypes";
import { elaboracionOf } from "../elaboracion";
import { Autonomia, ObraTipo } from "../../content/obras";
import { SalaTipo, SALA_EL } from "../../content/cava";
import { FORMA_LAMPARA } from "../../content/formas";
import { QUEHACERES_MAX } from "../../content/quehaceres";
import {
  AFILAR_TICKS, ASENTAR_TICKS, CUIDADOS, FILO_MAX, FILO_VECES, FILO_VUELVE, GASTE_FLOJO, GASTE_MAX, GASTE_PASO, GASTE_PIDE,
  JERGON_APLASTADO, JERGON_MAX, JERGON_PIDE, MULLIR_TICKS, PIEZA_GASTADA, PIEZA_MAX, PIEZA_PIDE, REPASAR_TICKS, SUELOS_MAX,
  Suelo, USO_PIEZA,
} from "../../content/cuidados";

export const CUIDADOS_BLOB = "cuidados";
const FORMAT = 1;
/** Las salas cuyo suelo y piezas se cuidan (las de vivir, como el barrido). */
const SE_CUIDAN: readonly SalaTipo[] = [SalaTipo.Dormir, SalaTipo.Despensa, SalaTipo.Taller, SalaTipo.Curar, SalaTipo.Comedor, SalaTipo.GranSala, SalaTipo.Templo];
/** Tramos de la herramienta (elaboración): "gastado" es el 2. */
const TRAMO_GASTADO = 2;

const modules = new WeakMap<Sim, Cuidados>();

export function cuidadosOf(sim: Sim): Cuidados | undefined {
  return modules.get(sim);
}

export class Cuidados {
  /** Desgaste por casilla de suelo (solo las que tienen). */
  suelo = new Map<number, number>();
  /** Uso por pieza de sala (id de la pieza en salas.ts). */
  pieza = new Map<number, number>();
  /** Uso por casilla de cama (jergón o nicho hecho). */
  cama = new Map<number, number>();
  /** Repasos del filo por herramienta (índice de la elaboración; se olvida si la ranura se libera o cambia de forma). */
  filo = new Map<number, [number, number]>();
  /** Salas que ya se avisaron como descuidadas (id; sin guardar el aviso más que esto). */
  avisadas = new Set<number>();
  private salaDe = new Map<number, { id: number; t: SalaTipo }>();
  private salasVersion = -1;
  private registrado = false;

  constructor(
    private readonly sim: Sim,
    private readonly st: SystemsState,
  ) {}

  activo(): boolean {
    return (obrasOf(this.sim)?.autonomia ?? Autonomia.Basico) >= Autonomia.Mucho;
  }

  // ---------------------------------------------------------------- lectura

  private salas(): void {
    const cv = cavaOf(this.sim);
    if (!cv || cv.version === this.salasVersion) return;
    this.salasVersion = cv.version;
    this.salaDe.clear();
    for (const t of SE_CUIDAN) for (const s of cv.hechas(t)) for (const c of s.celdas) this.salaDe.set(c, { id: s.id, t });
  }

  /** La sala de la casilla (de las que se cuidan), o undefined. */
  salaEn(i: number): { id: number; t: SalaTipo } | undefined {
    this.salas();
    return this.salaDe.get(i);
  }

  /** Qué suelo es la casilla, o null si no se gasta (solo suelo abierto: losa, sala o pasillo bajo tierra). */
  tipoSuelo(i: number): Suelo | null {
    const m = this.sim.map;
    if (i < 0 || i >= m.size || m.tiles[i] !== Tile.Open) return null;
    if (construirOf(this.sim)?.losa(i)) return Suelo.Losa;
    if (this.salaEn(i)) return Suelo.Sala;
    return i >= m.w * m.h ? Suelo.Pasillo : null;
  }

  /** ¿La casilla tiene el suelo flojo (se tropieza)? Para la tarjeta y las pruebas. */
  flojo(i: number): boolean {
    return (this.suelo.get(i) ?? 0) >= GASTE_FLOJO;
  }

  /**
   * ¿La sala se ve descuidada? Alguna pieza gastada, un tercio del suelo flojo o, en un dormitorio, un jergón
   * aplastado. Lo lee `Salas.gastadoHook` (una molestia del confort).
   */
  descuidada(salaId: number, tiles: readonly number[]): boolean {
    if (!this.activo()) return false;
    const sa = salasOf(this.sim);
    if (sa) for (const p of sa.piezasDe(salaId)) if ((this.pieza.get(p.id) ?? 0) >= PIEZA_GASTADA) return true;
    let flojas = 0;
    for (const c of tiles) {
      if (this.flojo(c)) flojas++;
      if ((this.cama.get(c) ?? 0) >= JERGON_APLASTADO) return true;
    }
    return tiles.length > 0 && flojas * 3 >= tiles.length;
  }

  // ---------------------------------------------------------------- el desgaste

  private registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(CUIDADOS_BLOB, () => this.serialize());
  }

  /** La camita de la casilla `i`: un jergón o nicho hecho que tiene allí una cama. */
  private esCama(i: number): boolean {
    const o = obrasOf(this.sim)?.obraAt(i);
    return !!o && (o.tipo === ObraTipo.Jergon || o.tipo === ObraTipo.Nicho) && o.estado === ObraEstado.Hecha && o.camas.includes(i);
  }

  /** La mirada: pasos que gastan el suelo, gente que gasta las piezas de su sala, camas que se aplastan. */
  mirar(): void {
    const sim = this.sim;
    const ag = sim.agents;
    const sa = salasOf(sim);
    const enSala = new Map<number, number>();
    ag.tierLists();
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      const act = ag.activity[a];
      if (act === Activity.Dead || ag.tier[a] !== Tier.Detailed) continue;
      const i = ag.pos[a];
      if (act === Activity.Sleeping) {
        if (this.esCama(i)) {
          this.cama.set(i, Math.min(JERGON_MAX, (this.cama.get(i) ?? 0) + 1));
          this.registrar();
        }
        continue;
      }
      const s = this.salaEn(i);
      if (s) enSala.set(s.id, (enSala.get(s.id) ?? 0) + 1);
      if (this.tipoSuelo(i) === null || this.esCama(i)) continue;
      const v = this.suelo.get(i);
      if (v === undefined && this.suelo.size >= SUELOS_MAX) continue;
      const n = Math.min(GASTE_MAX, (v ?? 0) + GASTE_PASO);
      this.suelo.set(i, n);
      this.registrar();
      // Tropezar en lo flojo (fuera de las salas: allí lo dice la sala), un pensamiento chico.
      if (n >= GASTE_FLOJO && !s) sim.people?.addThought(ag.nameId[a], "tropezo_en_lo_gastado");
    }
    if (sa)
      for (const [id, n] of enSala)
        for (const p of sa.piezasDe(id)) {
          this.pieza.set(p.id, Math.min(PIEZA_MAX, (this.pieza.get(p.id) ?? 0) + n * USO_PIEZA));
          this.registrar();
        }
  }

  // ---------------------------------------------------------------- los trabajos

  /** ¿Se puede trabajar parado en la casilla? (sin marca, caminable, nada tuyo ni vedado, sin otro trabajo) */
  private libre(i: number): boolean {
    const sim = this.sim;
    const m = sim.map;
    if (m.marks[i] !== Mark.None || !m.walkable(i) || this.st.jobs.jobAt[i] >= 0) return false;
    if (obrasOf(sim)?.zonaProhibida(i)) return false;
    const zk = zonasOf(sim)?.zonaEn(i) ?? null;
    return zk !== "noaqui" && zk !== "nopasar";
  }

  /** ¿El suelo de la casilla se puede asentar ahora? (ni huerto, ni cama, ni objeto encima) */
  private asentable(i: number): boolean {
    if (this.tipoSuelo(i) === null || this.esCama(i) || vistaOf(this.sim)?.ocupa(i)) return false;
    if ((huertosOf(this.sim)?.bancalAt(i) ?? -1) >= 0) return false;
    return true;
  }

  private frenado(): boolean {
    const sim = this.sim;
    const sa = salasOf(sim);
    if (sa) return sa.frenada();
    return this.st.forageUrgent || !!puestosOf(sim)?.hayCorte() || !!obrasGrandesOf(sim)?.frenada();
  }

  /** La pasada: suelta lo que ya no vale y pone cuidados para quien está libre, sin pasar el cupo de los quehaceres. */
  trabajos(): void {
    const sim = this.sim;
    const jobs = this.st.jobs;
    const activo = this.activo();
    let sueltos = 0;
    for (let id = 0; id < jobs.high; id++) {
      const t = jobs.target[id];
      if (t < 0) continue;
      const k = jobs.kind[id];
      if (!esQuehacer(k)) continue;
      if (k === JOB_ASENTAR || k === JOB_REPASAR || k === JOB_MULLIR || k === JOB_AFILAR) {
        const vale =
          activo &&
          (k === JOB_ASENTAR ? this.suelo.has(t) && this.asentable(t) && sim.map.marks[t] === Mark.None
          : k === JOB_REPASAR ? this.piezaEn(t) >= 0
          : k === JOB_MULLIR ? this.cama.has(t) && this.esCama(t)
          : jobs.claim[id] >= 0);
        if (!vale) {
          cancelJob(sim, this.st, id);
          continue;
        }
      }
      if (jobs.claim[id] < 0) sueltos++;
    }
    if (!activo) return;
    this.olvidar();
    this.avisar();
    if (this.frenado()) return;
    const q = quehaceresOf(sim);
    let cupo = Math.min(QUEHACERES_MAX, q ? q.libres() : 0) - sueltos;
    if (cupo <= 0) return;
    // 1. Las herramientas gastadas de quien está libre (se le manda a esa persona: es la suya).
    cupo -= this.afilar(cupo);
    if (cupo <= 0) return;
    // 2. Lo de las salas y las camas (lo que más se nota), lo más gastado primero; 3. los suelos.
    const cand: [number, number, number][] = [];
    const sa = salasOf(sim);
    if (sa)
      for (const [id, v] of this.pieza) {
        if (v < PIEZA_PIDE) continue;
        const p = sa.piezaPorId(id);
        if (p && this.libre(p.pos)) cand.push([v * 2, p.pos, JOB_REPASAR]);
      }
    for (const [i, v] of this.cama) if (v >= JERGON_PIDE && this.esCama(i) && this.libre(i)) cand.push([v * 2, i, JOB_MULLIR]);
    for (const [i, v] of this.suelo) if (v >= GASTE_PIDE && this.asentable(i) && this.libre(i)) cand.push([v, i, JOB_ASENTAR]);
    cand.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (let k = 0; k < cand.length && cupo > 0; k++) {
      if (jobs.jobAt[cand[k][1]] >= 0) continue;
      jobs.create(cand[k][1], cand[k][2]);
      cupo--;
    }
  }

  /** La pieza puesta en la casilla (id) o −1. */
  private piezaEn(t: number): number {
    const sa = salasOf(this.sim);
    if (!sa) return -1;
    for (const id of this.pieza.keys()) if (sa.piezaPorId(id)?.pos === t) return id;
    return -1;
  }

  /** Manda a afilar a los libres con la herramienta gastada (hasta `cupo`); devuelve cuántos. */
  private afilar(cupo: number): number {
    const sim = this.sim;
    const e = elaboracionOf(sim);
    if (!e) return 0;
    const ag = sim.agents;
    const ex = this.st.extra;
    const pu = puestosOf(sim);
    let n = 0;
    for (let q = 0; q < ag.n0Count && n < cupo; q++) {
      const a = ag.n0[q];
      if (ag.activity[a] !== Activity.Idle || ag.tier[a] !== Tier.Detailed || ag.job[a] >= 0) continue;
      if ((a < ex.capacity && ex.drafted[a] === 1) || sim.people?.lifeStage?.(ag.nameId[a]) === 0 || sim.people?.inBreak(ag.nameId[a]) || pu?.enLibre(a)) continue;
      const k = e.piezaDe(a);
      if (k < 0 || e.tramo(k) !== TRAMO_GASTADO || (this.filo.get(k)?.[1] ?? 0) >= FILO_VECES) continue;
      const t = ag.pos[a];
      if (this.st.jobs.jobAt[t] >= 0 || !sim.map.walkable(t)) continue;
      const id = this.st.jobs.create(t, JOB_AFILAR);
      this.st.jobs.setClaim(id, a);
      ag.job[a] = id;
      ag.progress[a] = 0;
      ex.clearPath(a);
      refreshSpeed(sim, this.st, a);
      n++;
    }
    return n;
  }

  /** Lo que ya no está (la pieza se desarmó, la cama se quitó, la losa se demolió, la herramienta se rompió) se olvida. */
  private olvidar(): void {
    const sa = salasOf(this.sim);
    for (const id of [...this.pieza.keys()]) if (!sa?.piezaPorId(id)) this.pieza.delete(id);
    for (const i of [...this.cama.keys()]) if (!this.esCama(i)) this.cama.delete(i);
    for (const i of [...this.suelo.keys()]) if (this.tipoSuelo(i) === null) this.suelo.delete(i);
    const e = elaboracionOf(this.sim);
    for (const [k, [f]] of [...this.filo]) if (!e || k >= e.n || e.forma[k] !== f || e.flags[k] & 128) this.filo.delete(k);
  }

  /** Una línea en la barra cuando una sala pasa a verse descuidada (una vez hasta que se repone). */
  private avisar(): void {
    const cv = cavaOf(this.sim);
    if (!cv) return;
    for (const t of SE_CUIDAN)
      for (const s of cv.hechas(t)) {
        const d = this.descuidada(s.id, s.celdas);
        if (d && !this.avisadas.has(s.id)) {
          this.avisadas.add(s.id);
          this.sim.say(CUIDADOS.descuidada(SALA_EL[t] ?? "la sala"));
        } else if (!d) this.avisadas.delete(s.id);
      }
  }

  // ---------------------------------------------------------------- al terminar

  asentado(t: number): void {
    this.suelo.delete(t);
  }

  repasado(t: number): void {
    const id = this.piezaEn(t);
    if (id >= 0) this.pieza.delete(id);
  }

  mullido(t: number): void {
    this.cama.delete(t);
  }

  afilado(a: number): void {
    const e = elaboracionOf(this.sim);
    if (!e || a < 0) return;
    const k = e.piezaDe(a);
    if (k < 0 || e.tramo(k) !== TRAMO_GASTADO) return;
    e.max[k] = Math.max(1, Math.floor((e.max[k] * FILO_MAX) / 100));
    e.dur[k] = Math.max(e.dur[k], Math.floor((e.max[k] * FILO_VUELVE) / 100));
    e.version++;
    const prev = this.filo.get(k);
    this.filo.set(k, [e.forma[k], (prev && prev[0] === e.forma[k] ? prev[1] : 0) + 1]);
    this.registrar();
  }

  etiquetaSuelo(t: number, w: boolean): string {
    return CUIDADOS.suelo(this.tipoSuelo(t) ?? Suelo.Pasillo, this.salaEn(t)?.t ?? -1, w);
  }

  etiquetaPieza(t: number, w: boolean): string {
    const id = this.piezaEn(t);
    const p = id >= 0 ? salasOf(this.sim)?.piezaPorId(id) : undefined;
    return CUIDADOS.pieza(p?.f === FORMA_LAMPARA, this.salaEn(t)?.t ?? -1, w);
  }

  run(): void {
    if (!this.activo()) {
      if (this.registrado && this.st.jobs.count > 0 && this.toca()) this.trabajos();
      return;
    }
    this.mirar();
    if (this.toca()) this.trabajos();
  }

  private toca(): boolean {
    return Math.floor(this.sim.tick / QUEHACERES_PERIODO) % 2 === 0;
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const pares = (m: Map<number, number>) => [...m].map(([k, v]) => [k, v]);
    const o = {
      v: FORMAT,
      s: pares(this.suelo),
      p: pares(this.pieza),
      c: pares(this.cama),
      f: [...this.filo].map(([k, [f, n]]) => [k, f, n]),
      a: [...this.avisadas],
    };
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Record<string, unknown>;
    if (!o || typeof o !== "object" || o.v !== FORMAT) throw new Error("bloque de los cuidados inválido");
    const ent = (f: unknown, n: number): f is number[] => Array.isArray(f) && f.length === n && f.every((v) => Number.isInteger(v));
    const leer = (src: unknown, m: Map<number, number>, max: number) => {
      m.clear();
      if (Array.isArray(src)) for (const f of src) if (ent(f, 2) && f[0] >= 0 && f[1] > 0) m.set(f[0], Math.min(max, f[1]));
    };
    leer(o.s, this.suelo, GASTE_MAX);
    leer(o.p, this.pieza, PIEZA_MAX);
    leer(o.c, this.cama, JERGON_MAX);
    this.filo.clear();
    if (Array.isArray(o.f)) for (const f of o.f) if (ent(f, 3) && f[0] >= 0) this.filo.set(f[0], [f[1], f[2]]);
    this.avisadas = new Set(Array.isArray(o.a) ? (o.a as unknown[]).filter((v): v is number => Number.isInteger(v)) : []);
    this.registrar();
  }
}

/** Instala los cuidados (después de las salas y los quehaceres; engancha la molestia "gastado" de las salas). */
export function installCuidados(sim: Sim, st: SystemsState): Cuidados {
  const c = new Cuidados(sim, st);
  modules.set(sim, c);
  const blob = sim.restoreBlobs?.[CUIDADOS_BLOB];
  if (blob) {
    c.restore(blob);
    delete sim.restoreBlobs![CUIDADOS_BLOB];
  }
  st.jobs.custom[JOB_ASENTAR] = {
    ticks: ASENTAR_TICKS,
    complete: (_id, t) => c.asentado(t),
    label: (w) => CUIDADOS.suelo(Suelo.Pasillo, -1, w),
    labelAt: (w, t) => c.etiquetaSuelo(t, w),
  };
  st.jobs.custom[JOB_REPASAR] = {
    ticks: REPASAR_TICKS,
    complete: (_id, t) => c.repasado(t),
    label: (w) => CUIDADOS.pieza(false, -1, w),
    labelAt: (w, t) => c.etiquetaPieza(t, w),
  };
  st.jobs.custom[JOB_MULLIR] = { ticks: MULLIR_TICKS, complete: (_id, t) => c.mullido(t), label: (w) => CUIDADOS.mullir(w) };
  st.jobs.custom[JOB_AFILAR] = { ticks: AFILAR_TICKS, complete: (_id, _t, a) => c.afilado(a), label: (w) => CUIDADOS.afilar(w) };
  const sa = salasOf(sim);
  if (sa) sa.gastadoHook = (s, tiles) => c.descuidada(s.id, tiles);
  sim.addSystem({ name: "cuidados", period: QUEHACERES_PERIODO, offset: 9, run: () => c.run() });
  return c;
}
