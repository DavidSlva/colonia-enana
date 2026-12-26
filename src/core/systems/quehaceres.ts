/**
 * Los quehaceres de todos los días (decisión "Trabajo diario: dos canteras y los quehaceres" en docs/decisiones.md;
 * David, 2026-12-25: "me interesa que hayan cosas cotidianas que hacer", barrer, ordenar y cuidar los caminos).
 * Trabajos sin piedra y con causa, que llenan el rato en que no hay obra (como "Cleaning" y "Hauling" de RimWorld o la
 * limpieza y el acarreo de Dwarf Fortress), solo desde "Hacen mucho":
 *
 *  - EL POLVO, POR CASILLA: las casillas de suelo de las salas hechas de la cava (dormitorio, despensa, taller, curar,
 *    comedor, Gran Sala, templo) y las losas (caminos, plaza, salas enlosadas) juntan polvo. Lo traen los pies (cada
 *    QUEHACERES_PERIODO ticks, quien está despierto en una de esas casillas deja POLVO_PISADA; en una losa de arriba,
 *    POLVO_AFUERA: la tierra de afuera) y lo echa la cava (cavar una casilla deja POLVO_CAVA en ella y sus vecinas que
 *    cuentan). Desde POLVO_SUCIA la casilla pide que la barran (JOB_BARRER, obras, parado sobre ella): queda limpia y sus
 *    vecinas con la mitad. La ficha dice dónde y por qué ("Barriendo el dormitorio: el polvo de la cava").
 *  - ORDENAR EL ALMACÉN: lo que entra al almacén (piedra y comida) queda sin acomodar; cada ORDENA cosas, una pasada de
 *    ordenar (JOB_ORDENAR, obras) junto a la despensa o los estantes.
 *  - NO LE QUITAN MANOS A NADA: los quehaceres sin tomar nunca son más que los adultos que están libres en ese momento
 *    (despiertos, sin trabajo, fuera del rato libre), con un tope de QUEHACERES_MAX. Son el trabajo de quien no tiene
 *    otro, como el "idle-crafting" de DFHack: el rato libre del tramo 5 se respeta. Con hambre, fuego, heridos o un
 *    ataque (el corte del rato libre), o con la comida bajo la meta de la recolección (lo que espera la obra larga), no
 *    se ponen nuevos.
 *  - PARA EL CONFORT POR SALA (más adelante; requiere su propia investigación): `limpieza(celdas)` dice qué tan limpia
 *    está una sala (0 a 100). Este módulo no decide nada de muebles ni de confort: solo guarda el polvo por casilla.
 *
 * Sin azar; orden fijo y empates por índice. Costo: una mirada a los N0 cada QUEHACERES_PERIODO ticks, y cada
 * 2 × QUEHACERES_PERIODO los trabajos propios y el polvo guardado (solo las casillas que tienen). Nada recorre el mapa.
 * Bloque "quehaceres" (JSON, FORMAT 1: el polvo [casilla, polvo, causa], el desorden y lo último visto del almacén) solo
 * desde lo primero que guarda; por debajo de "Hacen mucho" no hace nada, no guarda nada y el `stateHash` no cambia.
 * Las casillas van en `marco/remapeo-bloques.ts`. `registerSystems(sim, { quehaceres: false })` (o `{ autonomia: false }`)
 * no lo instala.
 */
import { Activity, Tier } from "../agents";
import { Mark, Tile } from "../map";
import type { Sim } from "../sim";
import type { SystemsState } from "./state";
import { obrasOf } from "./obras";
import { cavaOf } from "./cava";
import { construirOf } from "./construir";
import { vistaOf, OBJ_ESTANTES } from "./vista";
import { puestosOf } from "./puestos";
import { obrasGrandesOf } from "./obras-grandes";
import { zonasOf } from "../zonas";
import { cancelJob } from "./jobs";
import { JOB_AFILAR, JOB_ASENTAR, JOB_BARRER, JOB_MULLIR, JOB_ORDENAR, JOB_RENOVAR, JOB_REPASAR } from "./worktypes";
import { Autonomia } from "../../content/obras";
import { SalaTipo } from "../../content/cava";
import {
  BARRER_TICKS,
  CAMINO,
  DESORDEN_MAX,
  ORDENA,
  ORDENAR_TICKS,
  POLVO_AFUERA,
  POLVO_CAVA,
  POLVO_MAX,
  POLVO_PISADA,
  POLVO_SUCIA,
  Polvo,
  QUEHACERES,
  QUEHACERES_MAX,
} from "../../content/quehaceres";

export const QUEHACERES_BLOB = "quehaceres";
const FORMAT = 1;
/** Cada cuánto se miran las pisadas (ticks); los trabajos, cada dos veces esto. */
export const QUEHACERES_PERIODO = 25;
/** Las salas que se barren (las de vivir). */
const SE_BARREN: readonly SalaTipo[] = [SalaTipo.Dormir, SalaTipo.Despensa, SalaTipo.Taller, SalaTipo.Curar, SalaTipo.Comedor, SalaTipo.GranSala, SalaTipo.Templo];

const modules = new WeakMap<Sim, Quehaceres>();

/**
 * ¿Es un quehacer (de quien está libre)? Barrer y ordenar, los cuidados de `cuidados.ts` (obras sin piedra) y renovar
 * lo viejo (`renovar.ts`): todos comparten el cupo de quien está libre.
 */
export function esQuehacer(k: number): boolean {
  return k === JOB_BARRER || k === JOB_ORDENAR || k === JOB_ASENTAR || k === JOB_REPASAR || k === JOB_MULLIR || k === JOB_AFILAR || k === JOB_RENOVAR;
}

export function quehaceresOf(sim: Sim): Quehaceres | undefined {
  return modules.get(sim);
}

export class Quehaceres {
  /** Polvo por casilla (solo las que tienen) y de dónde vino el último que la ensució. */
  polvo = new Map<number, number>();
  causa = new Map<number, Polvo>();
  /** Cosas que entraron al almacén sin acomodar, y lo último visto del almacén (-1: todavía no). */
  desorden = 0;
  vistoPiedra = -1;
  vistoComida = -1;
  /** Las casillas de las salas que se barren → su tipo (sin guardar; se rearma con la cava). */
  private salaDe = new Map<number, SalaTipo>();
  private salasVersion = -1;
  private registrado = false;

  constructor(
    private readonly sim: Sim,
    private readonly st: SystemsState,
  ) {}

  /** ¿Lo hacen solos? Desde "Hacen mucho". */
  activo(): boolean {
    return (obrasOf(this.sim)?.autonomia ?? Autonomia.Basico) >= Autonomia.Mucho;
  }

  // ---------------------------------------------------------------- lectura

  /** El lugar que se barre en la casilla: el tipo de su sala, CAMINO si es una losa fuera de ellas, o null. */
  lugar(i: number): number | null {
    const m = this.sim.map;
    if (i < 0 || i >= m.size || m.tiles[i] !== Tile.Open) return null;
    this.salas();
    const t = this.salaDe.get(i);
    if (t !== undefined) return t;
    return construirOf(this.sim)?.losa(i) ? CAMINO : null;
  }

  /** Qué tan limpia está una sala (100: sin polvo; 0: toda sucia). Para el confort por sala, más adelante. */
  limpieza(celdas: readonly number[]): number {
    let n = 0,
      suc = 0;
    for (const c of celdas) {
      if (this.lugar(c) === null) continue;
      n++;
      suc += Math.min(POLVO_SUCIA, this.polvo.get(c) ?? 0);
    }
    return n ? Math.round(100 - (100 * suc) / (n * POLVO_SUCIA)) : 100;
  }

  private salas(): void {
    const cv = cavaOf(this.sim);
    if (!cv || cv.version === this.salasVersion) return;
    this.salasVersion = cv.version;
    this.salaDe.clear();
    for (const t of SE_BARREN) for (const s of cv.hechas(t)) for (const c of s.celdas) this.salaDe.set(c, t);
  }

  // ---------------------------------------------------------------- el polvo

  private ensuciar(i: number, n: number, c: Polvo): void {
    const v = Math.min(POLVO_MAX, (this.polvo.get(i) ?? 0) + n);
    this.polvo.set(i, v);
    // La cava manda en la causa (se ve más); los pies y la tierra de afuera, si no hubo cava.
    if (c === Polvo.Cava || this.causa.get(i) !== Polvo.Cava) this.causa.set(i, c);
    this.registrar();
  }

  /** digHook: cavar una casilla echa polvo en ella y en sus vecinas del mismo nivel que se barren. */
  cavada(t: number, i: number): void {
    if (t !== Tile.Rock && t !== Tile.Soil && t !== Tile.Ore) return;
    if (!this.activo()) return;
    const m = this.sim.map;
    const W = m.w,
      plane = W * m.h;
    const x0 = i % W,
      y0 = Math.floor((i % plane) / W);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = x0 + dx,
          y = y0 + dy;
        if (x < 0 || y < 0 || x >= W || y >= m.h) continue;
        const j = i + dx + dy * W;
        if (this.lugar(j) !== null) this.ensuciar(j, POLVO_CAVA, Polvo.Cava);
      }
  }

  /** Las pisadas: quien está despierto en una casilla que se barre deja polvo. */
  pisadas(): void {
    const sim = this.sim;
    const ag = sim.agents;
    const m = sim.map;
    const plane = m.w * m.h;
    ag.tierLists();
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      const act = ag.activity[a];
      if (act === Activity.Dead || act === Activity.Sleeping || ag.tier[a] !== Tier.Detailed) continue;
      const i = ag.pos[a];
      const l = this.lugar(i);
      if (l === null) continue;
      if (l === CAMINO && i < plane) this.ensuciar(i, POLVO_AFUERA, Polvo.Afuera);
      else this.ensuciar(i, POLVO_PISADA, Polvo.Pies);
    }
  }

  /** Lo que entró al almacén desde la última mirada (piedra y comida). */
  private entradas(): void {
    const s = this.sim.stock;
    const p = Math.floor(s.stone),
      c = Math.floor(s.food);
    if (this.vistoPiedra >= 0 && this.despensa() >= 0) {
      const n = Math.max(0, p - this.vistoPiedra) + Math.max(0, c - this.vistoComida);
      if (n > 0) {
        this.desorden = Math.min(DESORDEN_MAX, this.desorden + n);
        this.registrar();
      }
    }
    this.vistoPiedra = p;
    this.vistoComida = c;
  }

  /** Dónde se ordena: una casilla libre de la despensa o junto a los estantes (-1: no hay almacén). */
  private despensa(): number {
    const sim = this.sim;
    const m = sim.map;
    const jobs = this.st.jobs;
    const cv = cavaOf(sim);
    if (cv)
      for (const s of cv.hechas(SalaTipo.Despensa))
        for (const c of s.celdas) if (m.tiles[c] === Tile.Open && jobs.jobAt[c] < 0 && m.marks[c] === Mark.None) return c;
    const es = vistaOf(sim)?.objeto(OBJ_ESTANTES);
    if (es) {
      const W = m.w;
      for (const j of [es.pos, es.pos + 1, es.pos - 1, es.pos + W, es.pos - W])
        if (j >= 0 && j < m.size && m.tiles[j] === Tile.Open && jobs.jobAt[j] < 0 && m.marks[j] === Mark.None) return j;
    }
    return -1;
  }

  // ---------------------------------------------------------------- los trabajos

  /** ¿Se puede barrer la casilla? (se barre, sin marca, sin otro trabajo, nada tuyo ni vedado) */
  private barrible(i: number): boolean {
    const sim = this.sim;
    const m = sim.map;
    if (this.lugar(i) === null || m.marks[i] !== Mark.None || !m.walkable(i)) return false;
    if (obrasOf(sim)?.zonaProhibida(i)) return false;
    const zk = zonasOf(sim)?.zonaEn(i) ?? null;
    return zk !== "noaqui" && zk !== "nopasar";
  }

  /** Adultos N0 que están libres ahora (despiertos, sin trabajo, sin comer, fuera del rato libre, sin reclutar). */
  libres(): number {
    const sim = this.sim;
    const ag = sim.agents;
    const ex = this.st.extra;
    const pu = puestosOf(sim);
    let n = 0;
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      const act = ag.activity[a];
      if (act === Activity.Dead || act === Activity.Sleeping || act === Activity.Eating || ag.tier[a] !== Tier.Detailed) continue;
      if (ag.job[a] >= 0 || (a < ex.capacity && ex.drafted[a] === 1)) continue;
      if (sim.people?.lifeStage?.(ag.nameId[a]) === 0 || sim.people?.inBreak(ag.nameId[a])) continue;
      if (pu?.enLibre(a)) continue;
      n++;
    }
    return n;
  }

  /** La pasada de los trabajos: suelta lo que ya no vale y pone quehaceres para quien está libre. */
  trabajos(): void {
    const sim = this.sim;
    const jobs = this.st.jobs;
    const activo = this.activo();
    let sueltos = 0,
      ordenar = 0;
    for (let id = 0; id < jobs.high; id++) {
      const t = jobs.target[id];
      if (t < 0) continue;
      const k = jobs.kind[id];
      if (!esQuehacer(k)) continue;
      // Los cuidados (cuidados.ts) los valida su módulo; aquí solo cuentan para el cupo.
      if (k !== JOB_BARRER && k !== JOB_ORDENAR) {
        if (jobs.claim[id] < 0) sueltos++;
        continue;
      }
      // Bajaron de "Hacen mucho", o la casilla dejó de servir (la marcaste, la vedaste, se llenó): se suelta.
      if (!activo || (k === JOB_BARRER && !this.barrible(t)) || (k === JOB_ORDENAR && (sim.map.marks[t] !== Mark.None || !sim.map.walkable(t)))) {
        cancelJob(sim, this.st, id);
        continue;
      }
      if (k === JOB_ORDENAR) ordenar++;
      if (jobs.claim[id] < 0) sueltos++;
    }
    if (!activo) return;
    this.entradas();
    // Con hambre, fuego, heridos o un ataque (el mismo corte del rato libre) no se ponen quehaceres nuevos: primero eso.
    // Y mientras la comida no llega a la meta de la recolección (lo mismo que espera la obra larga): las manos, al huerto.
    if (this.st.forageUrgent || puestosOf(sim)?.hayCorte() || obrasGrandesOf(sim)?.frenada()) return;
    let cupo = Math.min(QUEHACERES_MAX, this.libres()) - sueltos;
    if (cupo <= 0) return;
    // Ordenar: una pasada a la vez, si entró algo que acomodar.
    if (ordenar === 0 && this.desorden >= ORDENA) {
      const d = this.despensa();
      if (d >= 0) {
        jobs.create(d, JOB_ORDENAR);
        cupo--;
      }
    }
    if (cupo <= 0) return;
    // Barrer: lo más sucio primero (empates por casilla).
    const cand: [number, number][] = [];
    for (const [i, v] of this.polvo) if (v >= POLVO_SUCIA && jobs.jobAt[i] < 0 && this.barrible(i)) cand.push([v, i]);
    cand.sort((p, q) => q[0] - p[0] || p[1] - q[1]);
    for (let k = 0; k < cand.length && k < cupo; k++) jobs.create(cand[k][1], JOB_BARRER);
    // Lo que dejó de contar (la sala se quitó, la losa se demolió) se olvida.
    for (const i of [...this.polvo.keys()])
      if (this.lugar(i) === null) {
        this.polvo.delete(i);
        this.causa.delete(i);
      }
  }

  /** Barrió la casilla `t`: queda limpia y sus vecinas con la mitad. */
  barrida(t: number): void {
    this.polvo.delete(t);
    this.causa.delete(t);
    const m = this.sim.map;
    const W = m.w;
    for (const j of [t - W - 1, t - W, t - W + 1, t - 1, t + 1, t + W - 1, t + W, t + W + 1]) {
      const v = this.polvo.get(j);
      if (v === undefined) continue;
      if (v >> 1 > 0) this.polvo.set(j, v >> 1);
      else {
        this.polvo.delete(j);
        this.causa.delete(j);
      }
    }
  }

  ordenada(): void {
    this.desorden = Math.max(0, this.desorden - ORDENA);
  }

  etiquetaBarrer(t: number, trabajando: boolean): string {
    return QUEHACERES.barrer(this.lugar(t) ?? CAMINO, this.causa.get(t) ?? Polvo.Pies, trabajando);
  }

  etiquetaOrdenar(trabajando: boolean): string {
    return QUEHACERES.ordenar(Math.max(ORDENA, this.desorden), trabajando);
  }

  run(): void {
    if (!this.activo()) {
      // Bajaron de nivel: lo que quedó en el tablero se suelta (una vez).
      if (this.registrado && this.st.jobs.count > 0 && this.toca()) this.trabajos();
      return;
    }
    this.pisadas();
    if (this.toca()) this.trabajos();
  }

  /** Una de cada dos pasadas mira los trabajos. */
  private toca(): boolean {
    return Math.floor(this.sim.tick / QUEHACERES_PERIODO) % 2 === 0;
  }

  // ---------------------------------------------------------------- guardado

  private registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(QUEHACERES_BLOB, () => this.serialize());
  }

  serialize(): ArrayBuffer {
    const p: number[][] = [];
    for (const [i, v] of this.polvo) p.push([i, v, this.causa.get(i) ?? Polvo.Pies]);
    const o = { v: FORMAT, p, d: this.desorden, s: this.vistoPiedra, f: this.vistoComida };
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as { v?: unknown; p?: unknown; d?: unknown; s?: unknown; f?: unknown };
    if (!o || typeof o !== "object" || o.v !== FORMAT) throw new Error("bloque de los quehaceres inválido");
    this.polvo.clear();
    this.causa.clear();
    if (Array.isArray(o.p))
      for (const f of o.p)
        if (Array.isArray(f) && f.length === 3 && f.every((v) => Number.isInteger(v)) && f[0] >= 0 && f[1] > 0) {
          this.polvo.set(f[0], Math.min(POLVO_MAX, f[1]));
          this.causa.set(f[0], f[2] as Polvo);
        }
    const ent = (v: unknown, def: number) => (Number.isInteger(v) ? (v as number) : def);
    this.desorden = Math.max(0, Math.min(DESORDEN_MAX, ent(o.d, 0)));
    this.vistoPiedra = ent(o.s, -1);
    this.vistoComida = ent(o.f, -1);
    this.registrar();
  }
}

/** Instala los quehaceres (después de la cava, construir y los puestos; envuelve el digHook al final de la cadena). */
export function installQuehaceres(sim: Sim, st: SystemsState): Quehaceres {
  const q = new Quehaceres(sim, st);
  modules.set(sim, q);
  const blob = sim.restoreBlobs?.[QUEHACERES_BLOB];
  if (blob) {
    q.restore(blob);
    delete sim.restoreBlobs![QUEHACERES_BLOB];
  }
  st.jobs.custom[JOB_BARRER] = {
    ticks: BARRER_TICKS,
    complete: (_id, t) => q.barrida(t),
    label: (w) => QUEHACERES.barrer(CAMINO, Polvo.Pies, w),
    labelAt: (w, t) => q.etiquetaBarrer(t, w),
  };
  st.jobs.custom[JOB_ORDENAR] = {
    ticks: ORDENAR_TICKS,
    complete: () => q.ordenada(),
    label: (w) => q.etiquetaOrdenar(w),
  };
  const prev = st.digHook;
  st.digHook = (t, a, i, mat) => {
    prev?.(t, a, i, mat);
    q.cavada(t, i);
  };
  sim.addSystem({
    name: "quehaceres",
    period: QUEHACERES_PERIODO,
    offset: 7,
    run: () => q.run(),
  });
  return q;
}
