/**
 * Muros de verdad, parte 5 (2026-12-26; decisión 2 de David en la propuesta "Muros y casas": "los enanos renuevan solos
 * las casas viejas al cambiar de era, una por una, cuando sobran piedra y manos"). Reemplaza lo decidido en "Salas
 * equipadas, parte 3" para los muros (allí los muros no se reemplazaban solos); hogueras y máquinas siguen igual.
 * Decisión "Muros de verdad, parte 5" en docs/decisiones.md.
 *
 *  - LA ERA DE CADA OBRA la guarda `Construir.eraDe` (la de la colonia al levantarla o renovarla). Una obra es vieja si
 *    su dibujo (`dibujoMuro`/`dibujoLosa` de content/construir.ts) queda antes del de la era de la colonia: de la
 *    Pólvora en adelante no hay dibujo nuevo, así que no se renueva por renovar; los suelos, solo al pasar al
 *    Asentamiento (losas) y al Hierro (adoquín). Nunca se "renueva" hacia atrás (el retroceso de era no toca nada).
 *  - UNA POR UNA: el grupo de ahora (`grupo`) son los muros viejos unidos (8 vecinas, mismo nivel, hasta GRUPO_MAX) del
 *    muro viejo de menor índice: una casa entera, o un tramo de muralla. Cuando no quedan muros viejos, un tramo de
 *    suelo (4 vecinas). Hasta terminar el grupo no se empieza otro: se ve la obra pasar de una era a la otra casilla a
 *    casilla, y el techo nuevo (la vista) cuando la casa entera ya es nueva.
 *  - CUANDO SOBRAN PIEDRA Y MANOS: cada casilla lleva RENOVAR_COSTO de piedra y solo si la reserva queda sobre
 *    `PIEDRA_RESERVA` (lo de la autonomía); los trabajos sin tomar nunca son más que los libres del momento
 *    (`Quehaceres.libres`, con tope RENOVAR_MAX) y comparten su cupo (`esQuehacer`); con hambre, fuego, heridos o un
 *    ataque, o la comida bajo la meta (el freno de los quehaceres, `Salas.frenada`), no se ponen nuevos.
 *  - POR MODO: lo que hacen solos, desde "Hacen mucho" (como los quehaceres y los cuidados); por debajo no renuevan,
 *    no guardan nada y el `stateHash` no cambia. La dificultad no cambia nada: renovar no daña ni cuesta vidas.
 *
 * Sin azar; orden fijo y empates por índice. Costo: una pasada cada RENOVAR_PERIODO ticks sobre los muros y losas de
 * la colonia (cientos, nunca el mapa) solo cuando hay que elegir grupo; si no, solo el grupo. Bloque "renovar" (JSON,
 * FORMAT 1) solo desde el primer grupo. `registerSystems(sim, { renovar: false })` no lo instala.
 */
import { Mark, Tile } from "../map";
import type { Sim } from "../sim";
import type { SystemsState } from "./state";
import { obrasOf } from "./obras";
import { construirOf, type Construir } from "./construir";
import { quehaceresOf, esQuehacer } from "./quehaceres";
import { salasOf } from "./salas";
import { puestosOf } from "./puestos";
import { obrasGrandesOf } from "./obras-grandes";
import { PIEDRA_RESERVA } from "./autonomia";
import { cancelJob } from "./jobs";
import { JOB_RENOVAR } from "./worktypes";
import { MURO_TICKS } from "./tuning";
import { erasOf } from "../eras";
import { Autonomia } from "../../content/obras";
import { RENOVAR as T, dibujoLosa, dibujoMuro } from "../../content/construir";

export const RENOVAR_BLOB = "renovar";
const FORMAT = 1;
/** Cada cuánto se mira (ticks). */
export const RENOVAR_PERIODO = 50;
/** Piedra por casilla renovada. */
export const RENOVAR_COSTO = 1;
/** Trabajos de renovar sin tomar a la vez, como mucho. */
export const RENOVAR_MAX = 2;
/** Casillas de un grupo, como mucho (una casa son 15; un tramo de muralla, hasta esto). */
export const GRUPO_MAX = 40;
/** Ticks de trabajo de una casilla (como levantar un muro). */
export const RENOVAR_TICKS = MURO_TICKS;

const enum Clase { Muro = 0, Losa = 1 }

const modules = new WeakMap<Sim, Renovar>();

export function renovarOf(sim: Sim): Renovar | undefined {
  return modules.get(sim);
}

export class Renovar {
  /** Las casillas del grupo de ahora que faltan (orden fijo, de menor a mayor). */
  grupo: number[] = [];
  /** Qué se renueva: muros o losas. */
  clase: Clase = Clase.Muro;
  /** La era a la que se renueva el grupo (la de la colonia al empezarlo). */
  meta = 0;
  /** Casillas del grupo ya renovadas (para el aviso al terminar) y si el grupo es una casa. */
  hechas = 0;
  private casa = false;
  private registrado = false;
  /**
   * ¿Puede haber trabajos de renovar en el tablero? (sin guardar: al cargar vale true y la primera pasada lo pone al
   * día). Así, por debajo de "Hacen mucho" la pasada no recorre el tablero.
   */
  private hayTrabajos = true;
  /**
   * Solo para `?demo=casas&renovar=1` (no se guarda): la era de la colonia que se usa, y sin el freno de la comida ni
   * el cupo de los libres (la demo abre una partida recién empezada).
   */
  demo: { era: number } | null = null;

  constructor(private readonly sim: Sim, private readonly st: SystemsState) {}

  activo(): boolean {
    return !!this.demo || (obrasOf(this.sim)?.autonomia ?? Autonomia.Basico) >= Autonomia.Mucho;
  }

  eraColonia(): number {
    return this.demo ? this.demo.era : (erasOf(this.sim)?.st.era ?? 0);
  }

  /** ¿La casilla `i` es una obra de la clase `k` vieja para la era `e`? */
  vieja(c: Construir, i: number, k: Clase, e: number): boolean {
    if (k === Clase.Muro) return c.esMuro(i) && dibujoMuro(c.eraObra(i)) < dibujoMuro(e);
    return c.losa(i) && dibujoLosa(c.eraObra(i)) < dibujoLosa(e);
  }

  private registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(RENOVAR_BLOB, () => this.serialize());
  }

  private frenado(): boolean {
    if (this.demo) return false;
    const sim = this.sim;
    const sa = salasOf(sim);
    if (sa) return sa.frenada();
    return this.st.forageUrgent || !!puestosOf(sim)?.hayCorte() || !!obrasGrandesOf(sim)?.frenada();
  }

  /** ¿Se puede trabajar la casilla ahora? (sin marca ni otro trabajo; un muro, con una vecina donde pararse) */
  private trabajable(i: number): boolean {
    const m = this.sim.map;
    if (m.marks[i] !== Mark.None || this.st.jobs.jobAt[i] >= 0) return false;
    if (this.clase === Clase.Losa) return m.walkable(i);
    const x = m.xOf(i), y = m.yOf(i);
    return (x > 0 && m.walkable(i - 1)) || (x < m.w - 1 && m.walkable(i + 1)) || (y > 0 && m.walkable(i - m.w)) || (y < m.h - 1 && m.walkable(i + m.w));
  }

  /** El grupo nuevo: las obras viejas unidas a la de menor índice (primero muros, después suelos). */
  private elegir(c: Construir, e: number): void {
    const m = this.sim.map;
    for (const k of [Clase.Muro, Clase.Losa]) {
      let i0 = -1;
      const lista: Iterable<number> = k === Clase.Muro ? c.muros : c.losas.keys();
      for (const i of lista) if ((i0 < 0 || i < i0) && this.vieja(c, i, k, e)) i0 = i;
      if (i0 < 0) continue;
      const visto = new Set<number>([i0]);
      const cola = [i0];
      for (let q = 0; q < cola.length && visto.size < GRUPO_MAX; q++) {
        const i = cola[q], x = m.xOf(i), y = m.yOf(i);
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if ((!dx && !dy) || (k === Clase.Losa && dx && dy)) continue;
            const xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= m.w || yy >= m.h) continue;
            const j = i + dy * m.w + dx;
            if (visto.has(j) || visto.size >= GRUPO_MAX || !this.vieja(c, j, k, e)) continue;
            visto.add(j);
            cola.push(j);
          }
      }
      this.grupo = [...visto].sort((a, b) => a - b);
      this.clase = k;
      this.meta = e;
      this.hechas = 0;
      // ¿Una casa? 15 o 16 muros en un cuadro de 5 × 5.
      let x0 = m.w, x1 = -1, y0 = m.h, y1 = -1;
      for (const i of this.grupo) { const x = m.xOf(i), y = m.yOf(i); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      this.casa = k === Clase.Muro && x1 - x0 === 4 && y1 - y0 === 4 && this.grupo.length >= 12;
      this.registrar();
      return;
    }
  }

  run(): void {
    const sim = this.sim;
    const c = construirOf(sim);
    if (!c) return;
    const jobs = this.st.jobs;
    const activo = this.activo();
    const e = this.eraColonia();
    let sueltos = 0;
    if (activo || this.hayTrabajos) {
      let quedan = 0;
      for (let id = 0; id < jobs.high; id++) {
        const t = jobs.target[id];
        if (t < 0 || jobs.kind[id] !== JOB_RENOVAR) continue;
        if (!activo || !this.grupo.includes(t) || !this.vieja(c, t, this.clase, this.meta)) {
          cancelJob(sim, this.st, id);
          continue;
        }
        quedan++;
        if (jobs.claim[id] < 0) sueltos++;
      }
      this.hayTrabajos = quedan > 0;
    }
    if (!activo) return;
    // Lo que ya no está, o ya no es viejo (lo demolieron, se cayó), sale del grupo.
    if (this.grupo.length) {
      const antes = this.grupo.length;
      this.grupo = this.grupo.filter((i) => this.vieja(c, i, this.clase, this.meta));
      if (this.grupo.length !== antes) this.registrar();
    }
    if (!this.grupo.length) {
      if (this.hechas > 0) {
        sim.say(T.hecha(this.clase === Clase.Losa ? T.cosa.camino : this.casa ? T.cosa.casa : T.cosa.muro, T.estilo[this.clase === Clase.Losa ? dibujoLosa(this.meta) : dibujoMuro(this.meta)]));
        this.hechas = 0;
      }
      if (this.frenado() || sim.stock.stone < PIEDRA_RESERVA + RENOVAR_COSTO) return;
      this.elegir(c, e);
      if (!this.grupo.length) return;
    }
    if (this.frenado() || sim.stock.stone < PIEDRA_RESERVA + RENOVAR_COSTO * (sueltos + 1)) return;
    const q = quehaceresOf(sim);
    let cupo = this.demo ? RENOVAR_MAX - sueltos : Math.min(RENOVAR_MAX, q ? q.libres() - this.quehaceresSueltos() : 0) - sueltos;
    for (const t of this.grupo) {
      if (cupo <= 0) break;
      if (!this.trabajable(t)) continue;
      jobs.create(t, JOB_RENOVAR);
      this.hayTrabajos = true;
      cupo--;
    }
  }

  /** Los otros quehaceres sin tomar (el cupo de los libres es uno solo). */
  private quehaceresSueltos(): number {
    const jobs = this.st.jobs;
    let n = 0;
    for (let id = 0; id < jobs.high; id++) {
      const k = jobs.kind[id];
      if (jobs.target[id] >= 0 && k !== JOB_RENOVAR && esQuehacer(k) && jobs.claim[id] < 0) n++;
    }
    return n;
  }

  /** Terminó de renovar la casilla `t`. */
  renovada(t: number): void {
    const sim = this.sim;
    const c = construirOf(sim);
    if (!c || !this.grupo.includes(t) || !this.vieja(c, t, this.clase, this.meta)) return;
    if (sim.stock.stone < RENOVAR_COSTO) return; // se gastó la piedra mientras tanto: queda para la próxima
    sim.stock.stone -= RENOVAR_COSTO;
    c.ponerEra(t, this.meta);
    c.version++;
    this.grupo = this.grupo.filter((i) => i !== t);
    this.hechas++;
    this.registrar();
  }

  etiqueta(w: boolean, t: number): string {
    return T.label(w, this.sim.map.tiles[t] === Tile.Open);
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const o = { v: FORMAT, g: this.grupo, k: this.clase, e: this.meta, n: this.hechas, c: this.casa ? 1 : 0 };
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Record<string, unknown>;
    if (!o || typeof o !== "object" || o.v !== FORMAT) throw new Error("bloque renovar inválido");
    const size = this.sim.map.size;
    this.grupo = Array.isArray(o.g) ? (o.g as unknown[]).filter((i): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < size) : [];
    this.clase = o.k === 1 ? Clase.Losa : Clase.Muro;
    this.meta = Number.isInteger(o.e) ? (o.e as number) : 0;
    this.hechas = Number.isInteger(o.n) ? (o.n as number) : 0;
    this.casa = o.c === 1;
    this.registrar();
  }
}

/** Instala la renovación (después de construir, los quehaceres y las salas). */
export function installRenovar(sim: Sim, st: SystemsState): Renovar {
  const r = new Renovar(sim, st);
  modules.set(sim, r);
  const blob = sim.restoreBlobs?.[RENOVAR_BLOB];
  if (blob) {
    r.restore(blob);
    delete sim.restoreBlobs![RENOVAR_BLOB];
  }
  st.jobs.custom[JOB_RENOVAR] = {
    ticks: RENOVAR_TICKS,
    complete: (_id, t) => r.renovada(t),
    label: (w) => T.label(w, false),
    labelAt: (w, t) => r.etiqueta(w, t),
  };
  sim.addSystem({ name: "renovar", period: RENOVAR_PERIODO, offset: 21, run: () => r.run() });
  return r;
}
