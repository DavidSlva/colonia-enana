/**
 * La pesca por su cuenta (25 de diciembre de 2026; decisión "La pesca por su cuenta" en docs/decisiones.md; cimientos
 * 10, 13 (h) y 16). Pescar es un oficio propio (`SKILL_PESCA` de worktypes.ts, con su columna en la tabla de
 * prioridades); este módulo hace que, desde "Hacen mucho" (como plantar para comer, tramo 3), la colonia elija sola
 * dónde pescar:
 *
 *  - CUÁNDO: la fila Comer de "Lo que falta" está bajo su meta (`Autonomia3.comer().falta`) y no está parada, y la
 *    colonia sabe cazar ("Rastro y lanza", lo que pide la pesca de siempre). En "Hacen mucho" los puestos (suyos y tuyos)
 *    se pescan hasta la meta de comida del modo, no solo con menos de 5 días.
 *  - DÓNDE: una orilla de agua viva con peces (`Agua.pescable`: más de la mitad, no seca, helada ni sucia) a
 *    RADIO casillas o menos del núcleo (dos niveles arriba o abajo), a la que se llega caminando, sin peligro (sin fieras
 *    a PELIGRO_RADIO, fuera de la vega cubierta por la crecida, de tus zonas Aquí no / No pasar y de lo vedado con
 *    No aquí; con una hueste anunciada, nunca en la superficie), lejos de otro puesto. Gana la más cerca; a igual
 *    distancia, la cuenca con más peces. Una por cuenca, hasta 1 + 1 cada 6 adultos (tope 3).
 *  - CÓMO SE VE: un día de fantasma (la estaca a medias) con su causa en la barra y en la tarjeta del agua, y ✕ Quitar
 *    y ⊘ No aquí (Permitir lo deshace), como las demás obras solas. Después, un puesto como los tuyos.
 *  - LA ORILLA SE CANSA: cada pesca en un puesto suma CANSA y cada día resta DESCANSO; con lo sumado el viaje trae
 *    menos ("Pican menos: pescaron aquí N veces hace poco") y en CANSADA la orilla descansa hasta bajar de VUELVE (no
 *    se pesca ahí, con su causa en la tarjeta). Un puesto suyo cansado se muda a otra orilla con la causa; uno tuyo solo
 *    descansa. Es lo de las zonas de pesca de Dwarf Fortress que se vacían; la cuenca entera ya se vacía y se repone
 *    (agua.ts, como RimWorld).
 *
 * Por debajo de "Hacen mucho" no hace nada y el gancho del agua devuelve lo de siempre: la partida es la misma que sin
 * el módulo. Sin azar; nada del tamaño del mapa (una ventana de (2·RADIO+1)² × 5 casillas, solo cuando hace falta un
 * puesto). Bloque "pesca-sola" (JSON, FORMAT 1) solo desde la primera vez que hace algo. `registerSystems(sim,
 * { pescaSola: false })` no lo instala.
 */
import { Activity } from "../agents";
import { Tile } from "../map";
import type { Sim, Command } from "../sim";
import type { PathFinder } from "../path";
import { TICKS_PER_DAY } from "../calendar";
import { aguaOf, fishWords, FISH_TARGET_DAYS, MAX_POSTS, type Agua, type PuestoSoloInfo } from "./agua";
import { obrasOf } from "./obras";
import { autonomiaOf } from "./autonomia";
import { planoOf } from "./plano";
import { stoneAgeOf } from "./stoneage";
import { SPECIES, NO_SPECIES } from "./fauna";
import { zonasOf } from "../zonas";
import { defensaOf } from "../defensa";
import { Autonomia } from "../../content/obras";
import { PESCA } from "../../content/pesca";

export const PESCA_SOLA_BLOB = "pesca-sola";
const FORMAT = 1;

/** Cada cuánto se mira (ticks). */
export const PESCA_SOLA_PERIODO = 100;
/** Ventana: casillas alrededor del núcleo y niveles arriba y abajo. */
export const RADIO = 24;
const DZ = 2;
/** Fieras a esta distancia (mismo nivel): ahí no se pesca solo. */
export const PELIGRO_RADIO = 6;
/** "No aquí" veda esta distancia alrededor (mismo nivel). */
export const VETO_RADIO = 6;
/** Un puesto nuevo, a más de esto de otro (y de una orilla que descansa o de uno quitado). */
const APARTE = 4;
/** La orilla: lo que suma cada pesca, lo que descansa por día, cuándo para y cuándo vuelve. */
export const CANSA = 20;
export const DESCANSO = 10;
export const CANSADA = 100;
export const VUELVE = 40;
/** Cada tanto de cansancio, un pez menos por viaje (nunca menos de uno). */
const MENOS_CADA = 40;
/** Días que no vuelven a un sitio que les quitaste. */
const QUITADO_DIAS = 10;
/** Puestos suyos: 1 + 1 cada ADULTOS_POR_PUESTO adultos, hasta TOPE. */
const ADULTOS_POR_PUESTO = 6;
const TOPE = 3;

interface Fantasma {
  p: number;
  t: number;
  c: string;
}

interface Bloque {
  v: number;
  /** Fantasmas: [casilla, tick, causa]. */
  f: [number, number, string][];
  /** Puestos suyos: [casilla, causa]. */
  s: [number, string][];
  /** Orillas: [casilla, cansancio, descansa 0/1]. */
  o: [number, number, number][];
  /** Centros vedados con No aquí. */
  n: number[];
  /** Quitados: [casilla, hasta el día]. */
  q: [number, number][];
  /** Día del último descanso de las orillas. */
  d: number;
}

const modules = new WeakMap<Sim, PescaSola>();

export function pescaSolaOf(sim: Sim): PescaSola | undefined {
  return modules.get(sim);
}

export class PescaSola {
  fantasmasL: Fantasma[] = [];
  suyos = new Map<number, string>();
  orilla = new Map<number, number>();
  descansa = new Set<number>();
  vetos: number[] = [];
  quitados: [number, number][] = [];
  dia = -1;
  private guardado = false;
  /** La orilla del puesto que se cansó en esta pasada (para la causa del siguiente). */
  private mudan = "";

  constructor(
    private readonly sim: Sim,
    private readonly pf: PathFinder,
    private readonly aq: Agua,
  ) {}

  /** Desde "Hacen mucho" (como plantar para comer: tramo 3). */
  activo(): boolean {
    return (obrasOf(this.sim)?.autonomia ?? Autonomia.Basico) >= Autonomia.Mucho;
  }

  // ---------------------------------------------------------------- el gancho del agua

  metaDias(): number {
    if (!this.activo()) return FISH_TARGET_DAYS;
    return Math.max(FISH_TARGET_DAYS, autonomiaOf(this.sim)?.metaDias() ?? FISH_TARGET_DAYS);
  }

  puede(p: number): boolean {
    return !this.activo() || !this.descansa.has(p);
  }

  pesco(p: number, lote: number): number {
    if (!this.activo()) return lote;
    const hoy = Math.floor(this.sim.tick / TICKS_PER_DAY);
    if (this.orilla.size === 0) this.dia = hoy;
    const v = this.orilla.get(p) ?? 0;
    const sale = Math.max(1, lote - Math.floor(v / MENOS_CADA));
    const nv = v + CANSA;
    this.orilla.set(p, nv);
    if (nv >= CANSADA && !this.descansa.has(p)) {
      this.descansa.add(p);
      this.aq.version++;
    }
    this.registrarGuardado();
    return sale;
  }

  info(i: number): PuestoSoloInfo | null {
    const g = this.fantasmasL.find((f) => f.p === i);
    if (g) return { suyo: true, fantasma: true, causa: g.c, cansada: "" };
    const causa = this.suyos.get(i);
    const v = this.orilla.get(i) ?? 0;
    const cansada = this.descansa.has(i)
      ? PESCA.cansada.descansa(Math.max(1, Math.ceil((v - VUELVE + 1) / DESCANSO)))
      : v >= MENOS_CADA
        ? PESCA.cansada.poco(Math.ceil(v / CANSA))
        : "";
    const vedada = this.vedada(i);
    if (causa === undefined && !cansada && !vedada) return null;
    return { suyo: causa !== undefined, fantasma: false, causa: causa ?? "", cansada, ...(vedada ? { vedada } : {}) };
  }

  estado(p: number): number {
    return this.descansa.has(p) ? 2 : 0;
  }

  fantasmas(): readonly number[] {
    return this.fantasmasL.map((f) => f.p);
  }

  /** "Lo que falta", fila Comer: dónde pescan solos (o pescarán mañana). */
  hoja(): { texto: string; pos: number } | null {
    for (const p of this.suyos.keys()) {
      const b = this.aq.basinAt(p);
      if (b >= 0) return { texto: PESCA.hoja.pescan(this.aq.nombre(b)), pos: p };
    }
    const g = this.fantasmasL[0];
    if (g) {
      const b = this.aq.basinAt(g.p);
      if (b >= 0) return { texto: PESCA.hoja.manana(this.aq.nombre(b)), pos: g.p };
    }
    return null;
  }

  // ---------------------------------------------------------------- la pasada

  run(): void {
    const sim = this.sim;
    const aq = this.aq;
    if (!this.activo()) {
      if (this.fantasmasL.length) {
        this.fantasmasL = [];
        aq.version++;
      }
      return;
    }
    const hoy = Math.floor(sim.tick / TICKS_PER_DAY);
    this.descansar(hoy);
    // Lo que el jugador quitó con "Dejar de pescar aquí" (o el agua al secarse) deja de ser suyo.
    for (const p of [...this.suyos.keys()]) if (!aq.posts.includes(p)) this.suyos.delete(p);
    if (this.quitados.length && this.quitados.some((q) => q[1] < hoy)) this.quitados = this.quitados.filter((q) => q[1] >= hoy);
    const desde = this.desde();
    this.mudan = "";
    // Los suyos que ya no sirven se dejan (con su causa); los cansados se mudan.
    for (const p of [...this.suyos.keys()]) {
      const por = this.porQueNo(p, desde);
      if (por) {
        this.quitarPuesto(p);
        sim.say(PESCA.toast.dejan(this.nombreDe(p), por));
      } else if (this.descansa.has(p)) {
        this.mudan = this.nombreDe(p);
        this.quitarPuesto(p);
      }
    }
    const au = autonomiaOf(sim);
    const parada = au?.paradas.has("comer") ?? false;
    if (parada && this.fantasmasL.length) {
      this.fantasmasL = [];
      aq.version++;
    }
    // Los fantasmas de ayer pasan a ser puestos.
    for (const g of [...this.fantasmasL]) {
      if (sim.tick - g.t < TICKS_PER_DAY) continue;
      this.fantasmasL.splice(this.fantasmasL.indexOf(g), 1);
      aq.version++;
      if (this.porQueNo(g.p, desde) || aq.posts.length >= MAX_POSTS || aq.posts.includes(g.p)) continue;
      aq.posts.push(g.p);
      this.suyos.set(g.p, g.c);
      sim.say(PESCA.toast.empiezan(this.nombreDe(g.p)));
    }
    // Uno nuevo, si la comida está bajo su meta.
    if (!au || parada || desde < 0 || !(sim.saber?.unlocked("caza") ?? true)) return;
    const c = au.comer();
    if (!c.falta && !this.mudan) return;
    if (this.suyos.size + this.fantasmasL.length >= this.cupo() || aq.posts.length + this.fantasmasL.length >= MAX_POSTS) return;
    const p = this.elegir(desde);
    if (p < 0) return;
    const b = aq.basinAt(p);
    const causa = this.mudan ? PESCA.causa.mudan(this.mudan) : PESCA.causa.comida(c.dias, au.metaDias(), fishWords(aq.fish[b], aq.fishMax[b]));
    this.fantasmasL.push({ p, t: sim.tick, c: causa });
    aq.version++;
    this.registrarGuardado();
    sim.say(PESCA.toast.ponen(aq.nombre(b), causa));
  }

  private cupo(): number {
    const au = autonomiaOf(this.sim);
    return Math.min(TOPE, 1 + Math.floor((au?.adultos() ?? 0) / ADULTOS_POR_PUESTO));
  }

  private descansar(hoy: number): void {
    if (this.orilla.size === 0) {
      this.dia = hoy;
      return;
    }
    if (hoy <= this.dia) return;
    const menos = DESCANSO * (hoy - this.dia);
    this.dia = hoy;
    for (const [p, v] of [...this.orilla]) {
      const nv = v - menos;
      if (nv <= 0) this.orilla.delete(p);
      else this.orilla.set(p, nv);
      if (this.descansa.has(p) && nv < VUELVE) {
        this.descansa.delete(p);
        this.aq.version++;
      }
    }
  }

  private quitarPuesto(p: number): void {
    const m = this.sim.map;
    this.suyos.delete(p);
    this.aq.setPost(m.xOf(p), m.yOf(p), m.zOf(p), false);
    this.registrarGuardado();
  }

  private nombreDe(p: number): string {
    const b = this.aq.basinAt(p);
    return b >= 0 ? this.aq.nombre(b) : "el agua";
  }

  /** De dónde se camina: un enano N0 vivo (la casilla para `reachable`), o −1. */
  private desde(): number {
    const ag = this.sim.agents;
    ag.tierLists();
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] !== Activity.Dead) return ag.pos[a];
    }
    return -1;
  }

  /** El centro de la ventana: el núcleo del plano o, sin él, donde está el primero. */
  private centro(desde: number): number {
    const n = planoOf(this.sim)?.nucleo ?? -1;
    return n >= 0 ? n : desde;
  }

  /** La primera vecina caminable del nivel a la que se llega (la orilla de pie), o −1. */
  private orillaDe(p: number, desde: number): number {
    const m = this.sim.map;
    const x = m.xOf(p),
      y = m.yOf(p);
    const vs = [x > 0 ? p - 1 : -1, x < m.w - 1 ? p + 1 : -1, y > 0 ? p - m.w : -1, y < m.h - 1 ? p + m.w : -1];
    for (const s of vs) if (s >= 0 && m.walkable(s) && desde >= 0 && this.pf.reachable(desde, s)) return s;
    return -1;
  }

  private cerca(a: number, b: number, r: number): boolean {
    const m = this.sim.map;
    return m.zOf(a) === m.zOf(b) && Math.abs(m.xOf(a) - m.xOf(b)) <= r && Math.abs(m.yOf(a) - m.yOf(b)) <= r;
  }

  /** "" si se puede pescar solo en la casilla de agua p; si no, la causa corta ("se secó", "ahí es peligroso"…). */
  private porQueNo(p: number, desde: number): string {
    const sim = this.sim;
    const m = sim.map;
    const aq = this.aq;
    if (m.tiles[p] !== Tile.Water) return PESCA.por.seca;
    const b = aq.basinAt(p);
    if (b < 0 || aq.dry[b]) return PESCA.por.seca;
    if (!aq.pescable(b)) return aq.fish[b] * 2 <= aq.fishMax[b] ? PESCA.por.sinPeces : PESCA.por.helada;
    const s = this.orillaDe(p, desde);
    if (s < 0) return PESCA.por.lejos;
    if (this.peligro(p, s)) return PESCA.por.peligro;
    return "";
  }

  private peligro(p: number, s: number): boolean {
    const sim = this.sim;
    const m = sim.map;
    if (this.vetos.some((v) => this.cerca(v, p, VETO_RADIO))) return true;
    const zk = zonasOf(sim)?.zonaEn(s) ?? null;
    if (zk === "noaqui" || zk === "nopasar") return true;
    if (obrasOf(sim)?.zonaProhibida(s)) return true;
    if (m.zOf(p) === 0 && (defensaOf(sim)?.amenaza() ?? null) !== null) return true;
    const cr = this.aq.obras.crecida;
    if (cr.state === 2 && (cr.tiles.includes(s) || cr.tiles.includes(p))) return true;
    const f = stoneAgeOf(sim)?.fauna;
    if (f)
      for (let k = 0; k < f.cap; k++) {
        const sp = f.species[k];
        if (sp === NO_SPECIES || !SPECIES[sp]?.dangerous) continue;
        if (this.cerca(f.pos[k], p, PELIGRO_RADIO)) return true;
      }
    return false;
  }

  /** La mejor orilla para un puesto nuevo (−1 si no hay). */
  elegir(desde: number): number {
    const sim = this.sim;
    const m = sim.map;
    const aq = this.aq;
    const c = this.centro(desde);
    if (c < 0) return -1;
    const cx = m.xOf(c),
      cy = m.yOf(c),
      cz = m.zOf(c);
    const ocupadas = new Set<number>();
    for (const p of this.suyos.keys()) ocupadas.add(aq.basinAt(p));
    for (const g of this.fantasmasL) ocupadas.add(aq.basinAt(g.p));
    const lejos = [...aq.posts, ...this.fantasmasL.map((g) => g.p), ...this.orilla.keys(), ...this.quitados.map((q) => q[0])];
    const malas = new Set<number>();
    let mejor = -1,
      puntos = Infinity;
    for (let z = Math.max(0, cz - DZ); z <= Math.min(m.d - 1, cz + DZ); z++)
      for (let y = Math.max(0, cy - RADIO); y <= Math.min(m.h - 1, cy + RADIO); y++)
        for (let x = Math.max(0, cx - RADIO); x <= Math.min(m.w - 1, cx + RADIO); x++) {
          const p = m.idx(x, y, z);
          if (m.tiles[p] !== Tile.Water || !aq.tieneOrilla(p)) continue;
          const b = aq.basinAt(p);
          if (b < 0 || ocupadas.has(b) || malas.has(b)) continue;
          if (!aq.pescable(b)) {
            malas.add(b);
            continue;
          }
          const d = Math.max(Math.abs(x - cx), Math.abs(y - cy)) + 6 * Math.abs(z - cz);
          const pts = d * 20 - Math.floor((aq.fish[b] * 100) / Math.max(1, aq.fishMax[b]));
          if (pts >= puntos) continue;
          if (lejos.some((q) => this.cerca(q, p, APARTE))) continue;
          if (this.porQueNo(p, desde)) continue;
          mejor = p;
          puntos = pts;
        }
    return mejor;
  }

  // ---------------------------------------------------------------- órdenes

  orden(act: "quitar" | "noaqui" | "permitir", p: number): void {
    const sim = this.sim;
    const hoy = Math.floor(sim.tick / TICKS_PER_DAY);
    if (act === "permitir") {
      const antes = this.vetos.length;
      this.vetos = this.vetos.filter((v) => !this.cerca(v, p, VETO_RADIO));
      if (this.vetos.length !== antes) {
        this.registrarGuardado();
        sim.say(PESCA.toast.permitir);
      }
      return;
    }
    const g = this.fantasmasL.findIndex((f) => f.p === p);
    const suyo = this.suyos.has(p);
    if (g < 0 && !suyo && act === "quitar") return;
    if (g >= 0) {
      this.fantasmasL.splice(g, 1);
      this.aq.version++;
    }
    if (suyo) this.quitarPuesto(p);
    if (act === "noaqui") {
      // Lo vedado también deja a los demás puestos suyos de alrededor.
      for (const q of [...this.suyos.keys()]) if (this.cerca(q, p, VETO_RADIO)) this.quitarPuesto(q);
      this.fantasmasL = this.fantasmasL.filter((f) => !this.cerca(f.p, p, VETO_RADIO));
      if (!this.vetos.includes(p)) this.vetos.push(p);
      sim.say(PESCA.toast.noaqui);
    } else {
      this.quitados.push([p, hoy + QUITADO_DIAS]);
      sim.say(PESCA.toast.quitar);
    }
    this.registrarGuardado();
  }

  /** ¿La casilla está vedada con No aquí? (la tarjeta muestra Permitir) */
  vedada(p: number): boolean {
    return this.vetos.some((v) => this.cerca(v, p, VETO_RADIO));
  }

  // ---------------------------------------------------------------- guardado

  private registrarGuardado(): void {
    if (this.guardado) return;
    this.guardado = true;
    this.sim.saveHooks.set(PESCA_SOLA_BLOB, () => this.serialize());
  }

  serialize(): ArrayBuffer {
    const o: Bloque = {
      v: FORMAT,
      f: this.fantasmasL.map((g) => [g.p, g.t, g.c]),
      s: [...this.suyos],
      o: [...this.orilla].map(([p, v]) => [p, v, this.descansa.has(p) ? 1 : 0]),
      n: this.vetos.slice(),
      q: this.quitados.map((q) => [q[0], q[1]]),
      d: this.dia,
    };
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = JSON.parse(new TextDecoder().decode(buf)) as Partial<Bloque>;
    if (typeof o !== "object" || o === null || typeof o.v !== "number" || o.v > FORMAT) throw new Error("pesca-sola: bloque dañado");
    const ent = (x: unknown) => Number.isInteger(x);
    this.fantasmasL = (o.f ?? []).filter((g) => ent(g[0]) && ent(g[1])).map((g) => ({ p: g[0], t: g[1], c: String(g[2] ?? "") }));
    this.suyos = new Map((o.s ?? []).filter((e) => ent(e[0])).map((e) => [e[0], String(e[1] ?? "")]));
    this.orilla = new Map();
    this.descansa = new Set();
    for (const e of o.o ?? []) {
      if (!ent(e[0]) || !ent(e[1])) continue;
      this.orilla.set(e[0], e[1]);
      if (e[2]) this.descansa.add(e[0]);
    }
    this.vetos = (o.n ?? []).filter(ent);
    this.quitados = (o.q ?? []).filter((q) => ent(q[0]) && ent(q[1])).map((q) => [q[0], q[1]]);
    this.dia = ent(o.d) ? (o.d as number) : -1;
    this.registrarGuardado();
  }
}

/** Instala la pesca por su cuenta después de la autonomía (le pone al agua su gancho). */
export function installPescaSola(sim: Sim, pf: PathFinder): PescaSola | null {
  const aq = aguaOf(sim);
  if (!aq) return null;
  const ps = new PescaSola(sim, pf, aq);
  modules.set(sim, ps);
  const blob = sim.restoreBlobs?.[PESCA_SOLA_BLOB];
  if (blob) {
    ps.restore(blob);
    delete sim.restoreBlobs![PESCA_SOLA_BLOB];
  }
  aq.pescaHook = ps;
  const au = autonomiaOf(sim);
  if (au) au.pescaHoja = () => (ps.activo() ? ps.hoja() : null);
  sim.onCommand("fish", (_s, c: Command) => {
    if (c.type !== "fish" || !c.act || !sim.map.inBounds(c.x, c.y, c.z)) return;
    ps.orden(c.act, sim.map.idx(c.x, c.y, c.z));
  });
  sim.addSystem({ name: "pesca-sola", period: PESCA_SOLA_PERIODO, offset: 41, run: () => ps.run() });
  return ps;
}
